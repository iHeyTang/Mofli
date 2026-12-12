import {EYE_SPLIT,headBasis} from './spherical-face.js';
import type {MountFrames,VolumeMount} from './attachments.js';
import type {Point} from './index.js';
export interface HeadMountInput {
  center:Point; radius:number; top:number; bottom:number; visibility:number;
 /** Degrees, exactly the same convention as spherical-face.headBasis. */
 gaze:{yaw:number;pitch:number;roll:number};
 /** Optional eye half-separation in degrees (defaults to EYE_SPLIT). */
 eyeSplit?:number;
 /** Optional eye-group offset in scene coordinates for non-circular silhouettes. */
 eyeOffset?:Point;
 /** Optional radial fit factors [left, right] matching the rig's eye projection. */
 eyeFit?:readonly [number,number];
 /** Optional head-local [x, y] anchors (in radius units) for paired side attachments. */
 sideAnchors?:readonly [readonly [number,number],readonly [number,number]];
}
/** Semantic head-local, host-relative, and stage-stable interactive prop mounts. */
export const headMountCapabilities = Object.fromEntries(["body.pattern","face.eyes","head.crown","head.sides","head.forehead","head.eyes","head.cheeks","head.mouth","head.lower.front","head.lower.sides","character.orbit","character.prop"].map(id=>[id,{kind:"frame" as const,version:1 as const}]));
export function headMounts(input:HeadMountInput):MountFrames {
 const {center,radius,top,bottom,gaze}=input;
 const basis=headBasis(gaze),visibility=Math.max(0,Math.min(1,input.visibility));
 // A lower-front location in head space; project its position and basis together.
 const lowerHeight=Math.max(radius*.4,bottom-center.y)*.85,lowerDepth=radius*.55;
 const lower={x:center.x+basis.down[0]*lowerHeight+basis.f[0]*lowerDepth,y:center.y+basis.down[1]*lowerHeight+basis.f[1]*lowerDepth};
 // Semantic origin only; each attachment owns its installation offset.
 const origin={x:center.x-basis.down[0]*top*.91,y:center.y-basis.down[1]*top*.91};
 const volume:VolumeMount={originDepth:-basis.down[2]*top*.91/radius,origin,scale:radius,right:basis.right,down:basis.down,forward:basis.f};
 const at=(x:number,y:number,z:number,surface=false):MountFrames[string]=>{
  const origin={x:center.x+radius*(x*basis.right[0]+y*basis.down[0]+z*basis.f[0]),y:center.y+radius*(x*basis.right[1]+y*basis.down[1]+z*basis.f[1])};
  return {kind:'frame',version:1,visibility,...(surface?{surface:[x,y] as const}:{}),volume:{origin,originDepth:x*basis.right[2]+y*basis.down[2]+z*basis.f[2],scale:radius,right:basis.right,down:basis.down,forward:basis.f},matrix:[radius*basis.right[0],radius*basis.right[1],radius*basis.down[0],radius*basis.down[1],origin.x,origin.y]};
 };
 const pair=(x:number,y:number,z:number,surface=false)=>({...at(0,0,0),members:{left:at(-x,y,z,surface),right:at(x,y,z,surface)}});
 // Paired side attachments sit near the coronal plane on distinct tangent planes.
 const [leftSide,rightSide]=input.sideAnchors??[[-.73,-top/radius*.65] as const,[.73,-top/radius*.65] as const];
 const sides={...at(0,0,0),members:{left:at(leftSide[0],leftSide[1],.06),right:at(rightSide[0],rightSide[1],.06)}};
 for(const [name,angle] of [['left',-.34],['right',.34]] as const){
  const member=sides.members[name],v=member.volume!,c=Math.cos(angle),s=Math.sin(angle);
  const right=basis.right.map((r,i)=>r*c-basis.f[i]!*s);
  const forward=basis.right.map((r,i)=>r*s+basis.f[i]!*c);
  member.volume={...v,right,forward};
  member.matrix=[radius*right[0]!,radius*right[1]!,radius*basis.down[0],radius*basis.down[1],v.origin.x,v.origin.y];
 }
 // Eye mount tracks the exact spherical tangent plane of each eye and their bridge midpoint.
 const splitRad=((input.eyeSplit??EYE_SPLIT)*Math.PI)/180,cs=Math.cos(splitRad),sn=Math.sin(splitRad);
 const eyeOffset=input.eyeOffset??{x:0,y:0};
 const [fitL,fitR]=input.eyeFit??[1,1];
 const eyeMember=(side:-1|1,fit:number):MountFrames[string]=>{
  const s=sn*side;
  const forward=[basis.f[0]*cs+basis.right[0]*s,basis.f[1]*cs+basis.right[1]*s,basis.f[2]*cs+basis.right[2]*s];
  const right=[basis.right[0]*cs-basis.f[0]*s,basis.right[1]*cs-basis.f[1]*s,basis.right[2]*cs-basis.f[2]*s];
  const origin={x:center.x+eyeOffset.x+forward[0]!*radius*fit,y:center.y+eyeOffset.y+forward[1]!*radius*fit};
  const eyeVis=visibility*Math.max(0,Math.min(1,forward[2]!/.12));
  return {kind:'frame',version:1,visibility:eyeVis,volume:{origin,originDepth:forward[2]!*fit,scale:radius,right,down:basis.down,forward},matrix:[radius*right[0]!,radius*right[1]!,radius*basis.down[0],radius*basis.down[1],origin.x,origin.y]};
 };
 const leftEye=eyeMember(-1,fitL),rightEye=eyeMember(1,fitR);
 const bridgeOrigin={x:(leftEye.volume!.origin.x+rightEye.volume!.origin.x)/2,y:(leftEye.volume!.origin.y+rightEye.volume!.origin.y)/2};
 const bridgeDepth=((leftEye.volume!.originDepth??0)+(rightEye.volume!.originDepth??0))/2;
 const eyes:MountFrames[string]={kind:'frame',version:1,visibility,volume:{origin:bridgeOrigin,originDepth:bridgeDepth,scale:radius,right:basis.right,down:basis.down,forward:basis.f},matrix:[radius*basis.right[0],radius*basis.right[1],radius*basis.down[0],radius*basis.down[1],bridgeOrigin.x,bridgeOrigin.y],members:{left:leftEye,right:rightEye}};
 // Lower-face / mouth mount sits below the eye bridge on the same front face surface.
 const avgFit=(fitL+fitR)/2,mouthY=.32,mouthZ=Math.sqrt(1-mouthY*mouthY);
 const mouthOrigin={x:center.x+eyeOffset.x+radius*avgFit*(mouthY*basis.down[0]+mouthZ*basis.f[0]),y:center.y+eyeOffset.y+radius*avgFit*(mouthY*basis.down[1]+mouthZ*basis.f[1])};
 const mouth:MountFrames[string]={kind:'frame',version:1,visibility,surface:[0,mouthY] as const,volume:{origin:mouthOrigin,originDepth:avgFit*(mouthY*basis.down[2]+mouthZ*basis.f[2]),scale:radius,right:basis.right,down:basis.down,forward:basis.f},matrix:[radius*basis.right[0],radius*basis.right[1],radius*basis.down[0],radius*basis.down[1],mouthOrigin.x,mouthOrigin.y]};
 // Stage-stable interactive prop mount anchored to host baseline without rotating wildly with head yaw/pitch.
 const stageY=Math.max(bottom,center.y+radius*.78)+radius*.22;
 const characterProp:MountFrames[string]={
  kind:'frame',
  version:1,
  visibility,
  volume:{origin:{x:center.x,y:stageY},originDepth:.45,scale:radius,right:[1,0,0],down:[0,1,0],forward:[0,0,1]},
  matrix:[radius,0,0,radius,center.x,stageY],
 };
 return {
  'body.pattern':{...at(0,0,1,true),members:{left:leftEye,right:rightEye}},
  'face.eyes':eyes,
  'head.sides':sides,
  'head.forehead':at(0,-Math.min(.62,top/radius*.62),Math.sqrt(1-Math.min(.62,top/radius*.62)**2),true),
  'head.eyes':eyes,
  'head.cheeks':pair(.58,.24,Math.sqrt(1-.58**2-.24**2),true),
  'head.mouth':mouth,
  'head.lower.sides':pair(.83,.65,.15),
  'character.orbit':at(0,0,0),
  'head.crown':{kind:'frame',version:1,visibility,volume,matrix:[radius*basis.right[0],radius*basis.right[1],radius*basis.down[0],radius*basis.down[1],origin.x,origin.y]},
  'head.lower.front':{...at(0,lowerHeight/radius,lowerDepth/radius),matrix:[radius*basis.right[0],radius*basis.right[1],radius*basis.down[0],radius*basis.down[1],lower.x,lower.y]},
  'character.prop':characterProp,
 };
}
