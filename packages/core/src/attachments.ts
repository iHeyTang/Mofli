import type {AudioSignal,EyeRigConfig,FaceTelemetry,Frame,HandPoseGuide,InputActivityState,Point,PropStateSnapshot,PropStateSpec,Shape,SvgResource} from './index.js';
import {compose2D,type Affine2D,type SurfacePose} from './bindings.js';
import {ZERO_DYNAMICS,type MountDynamics,type MountDynamicsMap} from './springs.js';
export interface VolumeMount {originDepth?:number;origin:Point;scale:number;right:readonly number[];down:readonly number[];forward:readonly number[]}
export interface AttachmentPalette {ink:string;paper:string;body?:string;accent?:string}
export type AttachmentGradientResource =
  | {
      kind: "linearGradient";
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      units?: "userSpaceOnUse" | "objectBoundingBox";
      stops: readonly { offset: number; color: string; opacity?: number }[];
    }
  | {
      kind: "radialGradient";
      cx: number;
      cy: number;
      r: number;
      fx?: number;
      fy?: number;
      units?: "userSpaceOnUse" | "objectBoundingBox";
      stops: readonly { offset: number; color: string; opacity?: number }[];
    };

export interface AttachmentContext {
  project(point: readonly [number, number, number], member?: string): Point & { depth: number };
  surface(point: readonly [number, number], member?: string): Point & { depth: number };
  dynamics?(member?: string): Readonly<MountDynamics>;
  /** Register an instance-scoped clipPath resource (flat shapes only, no nested resources) and return its resolved id. */
  defineClipPath?(id: string, shapes: readonly Shape[]): string;
  /** Register an instance-scoped linearGradient or radialGradient paint resource and return its resolved id. */
  defineGradient?(id: string, gradient: AttachmentGradientResource): string;
  input?: Readonly<InputActivityState>;
  audio?: Readonly<AudioSignal>;
  propState?: Readonly<PropStateSnapshot>;
  face?: Readonly<FaceTelemetry>;
  /** Optional host-injected custom numeric signal channels (`custom.<name>`). */
  customSignals?: Readonly<Record<string, number>>;
  time: number;
  palette?: AttachmentPalette;
  slots?: readonly string[];
}
export interface MountFrame {members?:MountFrames;surface?:readonly [number,number];volume?:VolumeMount;kind:'frame';version:1;matrix:Affine2D;visibility:number}
export type MountFrames=Record<string,MountFrame>;
export type AttachmentHitBox =
  | { x?: number; y?: number; width: number; height: number }
  | { x?: number; y?: number; radius: number };

export interface AttachmentHitTarget {
  id: string;
  type: string;
  mount: string;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

export interface Attachment {parameters?:Record<string,{min:number;max:number;default:number}>;id:string;mount:string;slot:string;volume?:boolean;/** Optional fallback color for semantic `"accent"` tokens when no per-instance color override is provided. */ defaultColor?:string;/** When true (default for mount "face.eyes"), cleanly suppresses the rig's native eyes while worn. */ replacesEyes?:boolean;/** Optional eye-rigging metadata for custom eye attachments. */ eyeRig?:EyeRigConfig;/** Optional declarative hand placement & interaction zones for rigs with articulated hands. */ handGuide?:HandPoseGuide;/** Optional declarative interactive states supported by this prop (discoverable by downstream hosts & Studio). */ states?:readonly PropStateSpec[];/** Optional mount-local interactive hit region so hosts can click props or accessories directly. */ hitArea?:AttachmentHitBox;sample(context:AttachmentContext,parameters:Readonly<Record<string,number>>):(Shape & {slot?:string})[]}
export interface AttachmentInstance {id:string;attachment:Attachment;parameters?:Record<string,number>;color?:string}

/** Extract the active declarative HandPoseGuide (scaled by instance size) from worn attachments. */
export function resolveHandGuide(instances:readonly AttachmentInstance[]):HandPoseGuide | undefined {
 for(let i=instances.length-1;i>=0;i--){
  const inst=instances[i]!;
  const guide=inst.attachment.handGuide;
  if(!guide)continue;
  const sizeParam=inst.parameters?.size??inst.attachment.parameters?.size?.default;
  const scale=typeof sizeParam==='number'&&Number.isFinite(sizeParam)?sizeParam:(guide.scale??1);
  return {...guide,mount:guide.mount??inst.attachment.mount,scale};
 }
 return undefined;
}
const defaultPalette:AttachmentPalette={ink:'#181a17',paper:'#f9f9f6'};
const hexColorRe=/^#[0-9a-fA-F]{6}$/;

type Rgb=[number,number,number];
const clamp01=(v:number)=>Math.max(0,Math.min(1,v));
const smooth=(e0:number,e1:number,x:number)=>{const t=clamp01((x-e0)/(e1-e0));return t*t*(3-2*t)};
const hexToLin=(hex:string):Rgb=>{const n=parseInt(hex.slice(1),16);return [(((n>>16)&255)/255)**2.2,(((n>>8)&255)/255)**2.2,((n&255)/255)**2.2]};
const srgbToLin=(r:number,g:number,b:number):Rgb=>[r**2.2,g**2.2,b**2.2];
const linToHex=(c:Rgb):string=>'#'+c.map(v=>Math.round(clamp01(v)**(1/2.2)*255).toString(16).padStart(2,'0')).join('');
const mixLin=(a:Rgb,b:Rgb,t:number):Rgb=>{const k=clamp01(t);return [a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k]};

/** Resolve semantic attachment color tokens against host body/paper palette and optional per-instance accent. */
export function resolveAttachmentColor(value:string|number|undefined,palette:AttachmentPalette):string|number|undefined {
 if(typeof value!=='string')return value;
 if(value==='ink')return palette.ink;
 if(value==='paper')return palette.paper;
 if(value==='body')return palette.body??palette.ink;
 if(value==='accent')return palette.accent??palette.paper;
 if(!value.startsWith('surface-'))return value;
 const bodyHex=palette.body??palette.ink;
 const base=hexColorRe.test(bodyHex)?hexToLin(bodyHex):srgbToLin(0.12,0.12,0.12);
 const luma=base[0]*0.2126+base[1]*0.7152+base[2]*0.0722;
 const darkGuard=smooth(0.015,0.16,luma);
 const warmCream=srgbToLin(0.955,0.922,0.872);
 const accent=palette.accent;
 if(value==='surface-light')return accent??linToHex(mixLin(warmCream,mixLin(base,warmCream,0.74),darkGuard));
 if(value==='surface-cream')return linToHex(mixLin(warmCream,mixLin(base,warmCream,0.84),darkGuard));
 if(value==='surface-deep'){
  if(accent)return accent;
  const dark:Rgb=[Math.max(base[0],0.002)**1.55*0.24,Math.max(base[1],0.002)**1.55*0.24,Math.max(base[2],0.002)**1.55*0.24];
  return linToHex(mixLin(base,dark,darkGuard));
 }
 if(value==='surface-stripe'){
  if(accent)return accent;
  const smoke=mixLin(base,srgbToLin(0.56,0.57,0.60),0.60);
  const dark:Rgb=[Math.max(base[0],0.002)**1.38*0.38,Math.max(base[1],0.002)**1.38*0.38,Math.max(base[2],0.002)**1.38*0.38];
  return linToHex(mixLin(smoke,dark,darkGuard));
 }
 if(value==='surface-accent'||value==='surface-secondary'||value==='surface-tertiary'){
  const ginger=srgbToLin(0.86,0.53,0.27);
  const espresso=srgbToLin(0.18,0.14,0.13);
  const isWarmBright=smooth(0.14,0.32,base[0]-base[2])*darkGuard;
  if(value==='surface-accent')return accent??linToHex(mixLin(ginger,espresso,isWarmBright*0.85));
  if(value==='surface-secondary')return linToHex(mixLin(warmCream,espresso,darkGuard*0.85));
  return linToHex(mixLin(warmCream,mixLin(warmCream,ginger,isWarmBright),0.75));
 }
 if(value==='surface-blush'){
  if(accent)return accent;
  const isPink=smooth(0.10,0.30,base[0]-base[1])*smooth(0.05,0.22,base[2]);
  return linToHex(mixLin(srgbToLin(0.95,0.47,0.57),srgbToLin(0.90,0.32,0.44),isPink*0.65));
 }
 if(value==='surface-gold'){
  if(accent)return accent;
  const isGold=smooth(0.18,0.42,base[0])*smooth(0.10,0.30,base[1])*(1-smooth(0.10,0.25,base[2]));
  return linToHex(mixLin(srgbToLin(0.97,0.85,0.54),srgbToLin(0.99,0.97,0.91),isGold));
 }
 if(value==='surface-ombre'){
  if(accent)return accent;
  const darkBottom=srgbToLin(0.48,0.51,0.57);
  const lightBottom=mixLin([base[0]*1.15+0.05,base[1]*1.15+0.05,base[2]*1.15+0.05],warmCream,0.56);
  return linToHex(mixLin(darkBottom,lightBottom,darkGuard));
 }
 return value;
}

/** Shared projection for attachments and mount diagnostics. */
export function createMountContext(
  m: MountFrame,
  time = 0,
  palette?: AttachmentPalette,
  slots?: readonly string[],
  dynamics?: (member?: string) => Readonly<MountDynamics>,
  input?: Readonly<InputActivityState>,
  audio?: Readonly<AudioSignal>,
  propState?: Readonly<PropStateSnapshot>,
  face?: Readonly<FaceTelemetry>,
  defineClipPath?: (id: string, shapes: readonly Shape[]) => string,
  defineGradient?: (id: string, gradient: AttachmentGradientResource) => string,
  customSignals?: Readonly<Record<string, number>>,
): AttachmentContext {
  const target=(member?:string)=>{
   const target=member?m.members?.[member]:m;
   if(!target)throw new Error(`Unknown mount member: ${member}`);
   return target;
  };
  const project=(point:readonly [number,number,number],member?:string)=>{
   const v=target(member).volume;if(!v)throw new Error('Missing volume mount');
   const [x,y,z]=point;
   return {x:v.origin.x+v.scale*(x*v.right[0]!+y*v.down[0]!+z*v.forward[0]!),y:v.origin.y+v.scale*(x*v.right[1]!+y*v.down[1]!+z*v.forward[1]!),depth:(v.originDepth??0)+x*v.right[2]!+y*v.down[2]!+z*v.forward[2]!};
  };
  return {time,palette:palette??defaultPalette,...(slots?{slots}:{}),...(dynamics?{dynamics}:{}),...(defineClipPath?{defineClipPath}:{}),...(defineGradient?{defineGradient}:{}),...(input?{input}:{}),...(audio?{audio}:{}),...(propState?{propState}:{}),...(face?{face}:{}),...(customSignals?{customSignals}:{}),project,surface:([u,v],member)=>{
   const region=target(member).surface;if(!region)throw new Error('Missing surface region');
   const [x,y]=region;
   const z=Math.sqrt(Math.max(0,1-(x+u)**2-(y+v)**2))-Math.sqrt(Math.max(0,1-x*x-y*y));
   return project([u,v,z],member);
  }};

}
/** A small first protocol: rigid mounts and flat shapes; no arbitrary SVG/resources. */
export function composeAttachments(frame:Frame,instances:readonly AttachmentInstance[],time=0,dynamics?:MountDynamicsMap):Frame {
 if(!instances.length)return frame;
 const palette=frame.palette??defaultPalette;
 const slotRank=new Map(Object.keys(frame.slots??{}).map((k,i)=>[k,i]));
 const ids=new Set<string>(),occupied=new Set<string>(),insertions=new Map<number,{rank:number;subRank:number;shape:Shape}[]>(),attachmentHits:AttachmentHitTarget[]=[];
 const extraResources:SvgResource[]=[];
 let suppressNativeEyes=false;
 for(const {id,attachment:a,parameters={},color} of instances){
  if(!/^[\w-]+$/.test(id)||ids.has(id))throw new Error('Invalid or duplicate attachment instance');ids.add(id);
  if(color!==undefined&&(typeof color!=='string'||!hexColorRe.test(color)))throw new Error(`Invalid attachment color: ${id}`);
  const m=frame.mounts?.[a.mount],slot=frame.slots?.[a.slot];
  if(!m||m.kind!=='frame'||m.version!==1||slot===undefined)throw new Error(`Incompatible attachment: ${a.id}`);
  if(occupied.has(a.mount))throw new Error(`Mount occupied: ${a.mount}`);occupied.add(a.mount);
  if(!m.matrix.every(Number.isFinite)||!Number.isFinite(m.visibility)||m.visibility<0||m.visibility>1||!Number.isInteger(slot)||slot<0||slot>frame.shapes.length)throw new Error('Invalid mount frame');
  if(a.volume&&!m.volume)throw new Error(`Attachment requires volume mount: ${a.id}`);
  if(a.replacesEyes??a.mount==='face.eyes')suppressNativeEyes=true;
  const basePalette:AttachmentPalette={ink:palette.ink,paper:palette.paper,body:palette.ink};
  const defaultAccent=a.defaultColor?String(resolveAttachmentColor(a.defaultColor,basePalette)):undefined;
  const instancePalette:AttachmentPalette=color?{ink:color,paper:palette.paper,body:palette.ink,accent:color}:{...basePalette,...(defaultAccent?{accent:defaultAccent}:{})};
  const resolveColor=(v:string|number|undefined)=>resolveAttachmentColor(v,instancePalette);
  const dynLookup=dynamics?(member?:string)=>dynamics[member?`${a.mount}/${member}`:a.mount]??dynamics[a.mount]??ZERO_DYNAMICS:undefined;
  const allowedClips=new Set<string>();
  const allowedGradients=new Set<string>();
  const defineClipPath=(clipId:string,clipShapes:readonly Shape[]):string=>{
   if(!/^[\w-]+$/.test(clipId))throw new Error(`Invalid clipPath id: ${clipId}`);
   if(!clipShapes.length)throw new Error(`Empty clipPath: ${clipId}`);
   const fullId=`attachment-${id}-clip-${clipId}`;
   if(allowedClips.has(fullId))return fullId;
   const sanitized=clipShapes.map((cs,idx)=>{
    if(cs.mask||cs.clipPath||cs.paint)throw new Error('Nested resources inside attachment clipPath are not supported');
    const mat=compose2D(a.volume?[1,0,0,1,0,0]:m.matrix,cs.transform??[1,0,0,1,0,0]);
    const isIdentity=mat[0]===1&&mat[1]===0&&mat[2]===0&&mat[3]===1&&mat[4]===0&&mat[5]===0;
    return {...cs,id:`${fullId}-s${idx}`,...(!isIdentity?{transform:mat}:{}),attrs:{...cs.attrs,fill:'#ffffff',stroke:'none',opacity:1}};
   });
   allowedClips.add(fullId);
   extraResources.push({id:fullId,kind:'clipPath',shapes:sanitized});
   return fullId;
  };
  const defineGradient=(gradId:string,grad:AttachmentGradientResource):string=>{
   if(!/^[\w-]+$/.test(gradId))throw new Error(`Invalid gradient id: ${gradId}`);
   if(!grad.stops.length||grad.stops.length>6)throw new Error(`Invalid gradient stops: ${gradId}`);
   const fullId=`attachment-${id}-grad-${gradId}`;
   if(allowedGradients.has(fullId))return fullId;
   const stops=grad.stops.map(st=>({
    offset:Math.max(0,Math.min(1,st.offset)),
    color:String(resolveColor(st.color)??st.color),
    ...(st.opacity!==undefined?{opacity:Math.max(0,Math.min(1,st.opacity))}:{}),
   }));
   allowedGradients.add(fullId);
   if(grad.kind==='linearGradient'){
    if(![grad.x1,grad.y1,grad.x2,grad.y2].every(Number.isFinite))throw new Error(`Invalid linearGradient: ${gradId}`);
    extraResources.push({id:fullId,kind:'linearGradient',x1:grad.x1,y1:grad.y1,x2:grad.x2,y2:grad.y2,stops});
   }else{
    if(![grad.cx,grad.cy,grad.r].every(Number.isFinite)||grad.r<=0)throw new Error(`Invalid radialGradient: ${gradId}`);
    const r=Math.max(1e-3,grad.r);
    let fx=grad.fx!==undefined&&Number.isFinite(grad.fx)?grad.fx:grad.cx;
    let fy=grad.fy!==undefined&&Number.isFinite(grad.fy)?grad.fy:grad.cy;
    const dist=Math.hypot(fx-grad.cx,fy-grad.cy);
    if(dist>=r*0.95&&dist>1e-6){
     const s=(r*0.92)/dist;
     fx=grad.cx+(fx-grad.cx)*s;
     fy=grad.cy+(fy-grad.cy)*s;
    }
    extraResources.push({id:fullId,kind:'radialGradient',cx:grad.cx,cy:grad.cy,r,fx,fy,transform:[1,0,0,1,0,0],stops});
   }
   return fullId;
  };
  const context=createMountContext(m,time,instancePalette,Object.keys(frame.slots??{}),dynLookup,frame.input,frame.audio,frame.propState,frame.face,defineClipPath,defineGradient,frame.customSignals);
  if(!parameters||typeof parameters!=='object'||Array.isArray(parameters)||Object.keys(parameters).some(k=>!Object.hasOwn(a.parameters??{},k)))throw new Error('Unknown attachment parameter');
  const resolved:Record<string,number>={};
  for(const [key,rule] of Object.entries(a.parameters??{})){
   const value=parameters[key]??rule.default;
   if(typeof value!=='number'||!Number.isFinite(value)||value<rule.min||value>rule.max)throw new Error(`Invalid attachment parameter: ${key}`);
   resolved[key]=value;
  }
  if(a.hitArea&&m.visibility>0.1){
   const sizeMul=typeof resolved.size==='number'&&Number.isFinite(resolved.size)?resolved.size:1;
   const lx=(a.hitArea.x??0)*sizeMul;
   const ly=(a.hitArea.y??0)*sizeMul;
   const halfW=('radius' in a.hitArea?a.hitArea.radius:a.hitArea.width*0.5)*sizeMul;
   const halfH=('radius' in a.hitArea?a.hitArea.radius:a.hitArea.height*0.5)*sizeMul;
   const ox=m.volume?m.volume.origin.x:m.matrix[4];
   const oy=m.volume?m.volume.origin.y:m.matrix[5];
   const sc=m.volume?m.volume.scale:Math.hypot(m.matrix[0],m.matrix[1]);
   const cx=m.volume?ox+sc*(lx*m.volume.right[0]!+ly*m.volume.down[0]!):m.matrix[0]*lx+m.matrix[2]*ly+ox;
   const cy=m.volume?oy+sc*(lx*m.volume.right[1]!+ly*m.volume.down[1]!):m.matrix[1]*lx+m.matrix[3]*ly+oy;
   const rx=Math.max(8,Math.abs(halfW*sc));
   const ry=Math.max(8,Math.abs(halfH*sc));
   if([cx,cy,rx,ry].every(Number.isFinite)){
    attachmentHits.push({id,type:a.id,mount:a.mount,cx,cy,rx,ry});
   }
  }
  const shapes=a.sample(context,resolved).map(s=>{
   if(s.mask)throw new Error('Attachment resources are not supported in v1');
   if(s.paint){
    if(s.paint.fill&&!allowedGradients.has(s.paint.fill))throw new Error('Attachment resources are not supported in v1');
    if(s.paint.stroke&&!allowedGradients.has(s.paint.stroke))throw new Error('Attachment resources are not supported in v1');
   }
   if(s.clipPath&&!allowedClips.has(s.clipPath))throw new Error(`Unknown attachment clipPath: ${s.clipPath}`);
   const targetSlot=s.slot??a.slot;
   const slotMask=frame.slotMasks?.[targetSlot];
   const attrs:Record<string,string|number>={...s.attrs,opacity:Number(s.attrs.opacity??1)*m.visibility};
   if(attrs.fill!==undefined)attrs.fill=resolveColor(attrs.fill)!;
   if(attrs.stroke!==undefined)attrs.stroke=resolveColor(attrs.stroke)!;
   const mat=compose2D(a.volume?[1,0,0,1,0,0]:m.matrix,s.transform??[1,0,0,1,0,0]);
   const isIdentity=mat[0]===1&&mat[1]===0&&mat[2]===0&&mat[3]===1&&mat[4]===0&&mat[5]===0;
   return {...s,id:`attachment-${id}-${s.id}`,...(slotMask?{mask:slotMask}:{}),...(!isIdentity||!slotMask?{transform:mat}:{}),attrs};
  });
  for(const shape of shapes){
   const targetSlot=shape.slot??a.slot;
   const destination=shape.slot?frame.slots?.[shape.slot]:slot;
   if(destination===undefined||destination<0||destination>frame.shapes.length)throw new Error('Unknown attachment render slot');
   const rank=slotRank.get(targetSlot)??0;
   const subRank=a.mount==='body.pattern'?0:1;
   insertions.set(destination,[...(insertions.get(destination)??[]),{rank,subRank,shape}]);
  }
 }
 const skipShapeIds=suppressNativeEyes&&frame.nativeEyes?.shapeIds?.length?new Set(frame.nativeEyes.shapeIds):null;
 const shapes:Shape[]=[];
 for(let i=0;i<=frame.shapes.length;i++){
  const bucket=insertions.get(i);
  if(bucket?.length){
   bucket.sort((a,b)=>a.rank-b.rank||a.subRank-b.subRank);
   for(const item of bucket)shapes.push(item.shape);
  }
  if(i<frame.shapes.length){
   const baseShape=frame.shapes[i]!;
   if(!skipShapeIds?.has(baseShape.id))shapes.push(baseShape);
  }
 }
 let resources=frame.resources;
 if(suppressNativeEyes&&frame.nativeEyes?.maskId&&frame.nativeEyes.maskShapeIds?.length&&resources?.length){
  const strip=new Set(frame.nativeEyes.maskShapeIds);
  resources=resources.map(r=>r.kind==='mask'&&r.id===frame.nativeEyes!.maskId?{...r,shapes:r.shapes.filter(s=>!strip.has(s.id))}:r);
 }
 if(extraResources.length){
  resources=[...(resources??[]),...extraResources];
 }
 const surface=suppressNativeEyes&&frame.surface?.eyes?.length?{...frame.surface,eyes:[]}:frame.surface;
 return {...frame,...(resources?{resources}:{}),...(surface?{surface}:{}),shapes,...(attachmentHits.length?{attachmentHits}:{})};
}
/** Utility for rigs: sample a deforming closed contour in a head-local direction. */
export function contourMounts(points:readonly Point[],visibility:number,pose:SurfacePose|number=0):MountFrames {
 const {yaw,pitch,roll}=typeof pose==='number'?{yaw:0,pitch:0,roll:pose}:pose;
 const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
 const center=points.reduce((a,p)=>({x:a.x+p.x/points.length,y:a.y+p.y/points.length}),{x:0,y:0});
 const c=Math.cos(roll),s=Math.sin(roll);
 const span=Math.max(1,Math.max(...points.map(p=>p.x))-Math.min(...points.map(p=>p.x)))*.5;
 const mount=(direction:number,depth:number):MountFrame=>{
  const dx=Math.cos(direction+roll),dy=Math.sin(direction+roll);
  let distance=0;
  for(let i=0;i<points.length;i++){
   const a=points[i]!,b=points[(i+1)%points.length]!,ex=b.x-a.x,ey=b.y-a.y;
   const den=dx*ey-dy*ex;if(Math.abs(den)<1e-9)continue;
   const ax=a.x-center.x,ay=a.y-center.y;
   const t=(ax*ey-ay*ex)/den,u=(ax*dy-ay*dx)/den;
   if(t>=0&&u>=0&&u<=1)distance=Math.max(distance,t);
  }
  const p={x:center.x+dx*distance,y:center.y+dy*distance};
  // Project both local basis vectors, not just the attachment's screen position.
  const x=span*depth*sy,y=Math.sin(direction)*distance*(cp-1)+span*depth*cy*sp;
  let px=p.x+x*c-y*s,py=p.y+x*s+y*c;
  // Keep the hat root on the contour after its depth-driven lateral movement.
  if(direction<0){
   const vx=px-center.x,vy=py-center.y,length=Math.hypot(vx,vy)||1,nx=vx/length,ny=vy/length;
   let hit=0;
   for(let i=0;i<points.length;i++){
    const a=points[i]!,b=points[(i+1)%points.length]!,ex=b.x-a.x,ey=b.y-a.y,den=nx*ey-ny*ex;
    if(Math.abs(den)<1e-9)continue;
    const ax=a.x-center.x,ay=a.y-center.y,t=(ax*ey-ay*ex)/den,u=(ax*ny-ay*nx)/den;
    if(t>=0&&u>=0&&u<=1)hit=Math.max(hit,t);
   }
   px=center.x+nx*hit;py=center.y+ny*hit;
  }
  return {kind:'frame',version:1,matrix:[span*(cy*c-sy*sp*s),span*(cy*s+sy*sp*c),-span*cp*s,span*cp*c,px,py],visibility:Math.max(0,Math.min(1,visibility))};
 };
 return {'head.crown':mount(-Math.PI/2,.30),'head.lower.front':mount(Math.PI/2,.65)};
}

/** Rigid mount interpolation uses decomposed rotation, never collapsing matrix axes. */
export function blendMountFrames(a:MountFrames={},b:MountFrames={},t:number):MountFrames {
 const result:MountFrames={};
 for(const id of new Set([...Object.keys(a),...Object.keys(b)])){
  const x=a[id]??{...b[id]!,visibility:0},y=b[id]??{...a[id]!,visibility:0};
  const u=x.matrix,v=y.matrix;
  const angle=Math.atan2(u[1],u[0]),delta=Math.atan2(Math.sin(Math.atan2(v[1],v[0])-angle),Math.cos(Math.atan2(v[1],v[0])-angle));
  const r=angle+delta*t,c=Math.cos(r),s=Math.sin(r),mix=(a:number,b:number)=>a+(b-a)*t;
  const components=(m:Affine2D)=>{
   const sx=Math.max(1e-9,Math.hypot(m[0],m[1]));
   return {sx,shear:(m[0]*m[2]+m[1]*m[3])/sx,sy:(m[0]*m[3]-m[1]*m[2])/sx};
  };
  const du=components(u),dv=components(v),sx=mix(du.sx,dv.sx),sy=mix(du.sy,dv.sy),shear=mix(du.shear,dv.shear);
  let volume:VolumeMount|undefined;
  if(x.volume&&y.volume){
   const a=x.volume,b=y.volume,vector=(u:readonly number[],v:readonly number[])=>u.map((n,i)=>mix(n,v[i]!));
   const normalize=(v:number[])=>{const length=Math.hypot(...v);return length>1e-8?v.map(n=>n/length):[...a.right]};
   const right=normalize(vector(a.right,b.right)),d=vector(a.down,b.down),dot=d.reduce((v,n,i)=>v+n*right[i]!,0);
   const down=normalize(d.map((n,i)=>n-dot*right[i]!));
   const forward=[right[1]!*down[2]!-right[2]!*down[1]!,right[2]!*down[0]!-right[0]!*down[2]!,right[0]!*down[1]!-right[1]!*down[0]!];
   volume={originDepth:mix(a.originDepth??0,b.originDepth??0),origin:{x:mix(a.origin.x,b.origin.x),y:mix(a.origin.y,b.origin.y)},scale:mix(a.scale,b.scale),right,down,forward};
  } else volume=x.volume??y.volume;
  result[id]={...(x.members||y.members?{members:blendMountFrames(x.members,y.members,t)}:{}),...(y.surface?{surface:y.surface}:x.surface?{surface:x.surface}:{}),...(volume?{volume}:{}),kind:'frame',version:1,visibility:mix(x.visibility,y.visibility),matrix:[c*sx,s*sx,c*shear-s*sy,s*shear+c*sy,mix(u[4],v[4]),mix(u[5],v[5])]};
 }
 return result;
}
