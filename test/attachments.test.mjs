import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PetEngine,composeAttachments,blendFrames,defineAttachment} from '@mofli/core';
import {bloubRig} from '@mofli/grove/rigs/bloub';
import {bloubSkin} from '@mofli/grove/skins/bloub';
import {doughSkin} from '@mofli/grove/skins/mofli-dough';
import {hat,bow,cat_ears} from '@mofli/grove/accessories';
test('independent attachments share skins, disappear on symbols, and isolate instances',()=>{
 for(const skin of [bloubSkin,doughSkin]){
  const engine=new PetEngine(bloubRig,skin,{pose:{state:0}}),frame=engine.sample(1);
  const mounted=composeAttachments(frame,[{id:'ears',attachment:cat_ears},{id:'hat',attachment:hat},{id:'bow',attachment:bow}]);
  assert.ok(mounted.shapes.length>frame.shapes.length+10);
  assert.ok(mounted.shapes.slice(-5).every(s=>s.id.startsWith('attachment-')));
  assert.equal(composeAttachments(frame,[]),frame);
  assert.throws(()=>composeAttachments(frame,[{id:'a',attachment:hat},{id:'b',attachment:hat}]),/occupied/);
  assert.throws(()=>composeAttachments({...frame,mounts:{}},[{id:'a',attachment:hat}]),/Incompatible/);
  engine.setPose({state:6},1);
  const end=engine.sample(3);
  assert.equal(end.mounts['head.crown'].visibility,0);
  assert.equal(end.mounts['head.sides'].visibility,0);
  const symbolHat=composeAttachments(end,[{id:'a',attachment:hat}]).shapes.filter(s=>s.id.startsWith('attachment-a-'));
  assert.ok(symbolHat.length>0&&symbolHat.every(s=>s.attrs.opacity===0));
  const mixed=blendFrames(frame,end,.5);
  assert.ok(mixed.mounts['head.crown'].visibility>0&&mixed.mounts['head.crown'].visibility<1);
 }
});

test('mounts project yaw and pitch even on a circular head, and blending preserves shear',async()=>{
 const {contourMounts}=await import('@mofli/core');
 const {blendMountFrames}=await import('../packages/core/dist/attachments.js');
 const points=Array.from({length:64},(_,i)=>({x:100*Math.cos(i*Math.PI/32),y:100*Math.sin(i*Math.PI/32)}));
 const front=contourMounts(points,1,{yaw:0,pitch:0,roll:0});
 const left=contourMounts(points,1,{yaw:-.6,pitch:.4,roll:0});
 const right=contourMounts(points,1,{yaw:.6,pitch:.4,roll:0});
 for(const id of Object.keys(front)){
  assert.ok(left[id].matrix[4]<right[id].matrix[4]);
  assert.ok(right[id].matrix[0]<front[id].matrix[0]);
  assert.ok(right[id].matrix[3]<front[id].matrix[3]);
  assert.notEqual(right[id].matrix[1],0);
  for(const [t,expected] of [[0,front],[1,right]]){
   const actual=blendMountFrames(front,right,t)[id].matrix;
   actual.forEach((v,i)=>assert.ok(Math.abs(v-expected[id].matrix[i])<1e-8));
  }
 }
});

test('crown and lower-front mount share the face basis and project their positions',async()=>{
 const {headMounts}=await import('@mofli/core');
 const {headBasis}=await import('@mofli/core/spherical-face');
 for(const yaw of [-38,0,38])for(const pitch of [-28,0,28]){
  const gaze={yaw,pitch,roll:13},basis=headBasis(gaze);
  const mounts=headMounts({center:{x:3,y:5},radius:100,top:95,bottom:105,visibility:1,gaze});
  assert.deepEqual(mounts['head.crown'].volume.right,basis.right);
  assert.deepEqual(mounts['head.crown'].volume.down,basis.down);
  assert.deepEqual(mounts['head.crown'].volume.forward,basis.f);
  const expected=[100*basis.right[0],100*basis.right[1],100*basis.down[0],100*basis.down[1],3+85*basis.down[0]+55*basis.f[0],5+85*basis.down[1]+55*basis.f[1]];
  mounts['head.lower.front'].matrix.forEach((v,i)=>assert.ok(Math.abs(v-expected[i])<1e-9));
 }
});

test('wearing accessories preserves host viewBox and body scale without shrinking the subject',()=>{
 for(const skin of [bloubSkin,doughSkin]){
  const engine=new PetEngine(bloubRig,skin,{pose:{state:0}}),bare=engine.sample(1);
  const dressed=composeAttachments(bare,[{id:'ears',attachment:cat_ears},{id:'hat',attachment:hat},{id:'bow',attachment:bow}]);
  assert.deepEqual(dressed.viewBox,bare.viewBox);
  assert.deepEqual(dressed.bounds,bare.bounds);
 }
});

test('volumetric mesh attachments retain self-culling without host-depth layers',()=>{
 const meshHat=defineAttachment({
  id:'mesh-hat',mount:'head.crown',slot:'head.overlay',
  scene:{version:1,nodes:[{kind:'mesh',id:'surface-',cull:'negative',faces:[{kind:'lathe',offset:[0,-0.45,0],profile:[[0.01,-0.35],[0.3,-0.35],[0.3,-0.02]],colors:['ink','ink']},{kind:'disc',offset:[0,-0.44,0],radius:0.42,fill:'ink'}]}]},
 });
 const engine=new PetEngine(bloubRig,bloubSkin,{pose:{state:0}}),frame=engine.sample(1);
 const mounted=composeAttachments(frame,[{id:'hat',attachment:meshHat}]);
 const body=mounted.shapes.findIndex(s=>s.id==='paper-body');
 assert.ok(body>=0);
 assert.ok(!mounted.shapes.slice(0,body).some(s=>s.id.startsWith('attachment-hat-')));
 const parts=mounted.shapes.filter(s=>s.id.startsWith('attachment-hat-'));
 assert.ok(parts.some(s=>s.attrs.opacity===0),'back-facing surfaces hidden');
 assert.ok(parts.some(s=>s.attrs.opacity>0),'front-facing surfaces visible');
});

 test('lower-front mounting position follows left/right turns before clearance',async()=>{
 const {headMounts}=await import('@mofli/core');
 const at=yaw=>headMounts({center:{x:0,y:0},radius:100,top:100,bottom:100,visibility:1,gaze:{yaw,pitch:0,roll:0}})['head.lower.front'].matrix;
 assert.ok(at(-30)[4]<at(0)[4]);assert.ok(at(30)[4]>at(0)[4]);
 assert.ok(Math.abs(at(30)[4]+at(-30)[4])<1e-8);
 });

test('composer preserves flat mount matrix and projects volumetric bow with opacity',()=>{
 const engine=new PetEngine(bloubRig,bloubSkin,{pose:{state:0}}),frame=engine.sample(1);
 const flatBadge=defineAttachment({
  id:'badge',mount:'head.lower.front',slot:'head.overlay',space:'flat',
  scene:{version:1,nodes:[{id:'dot',geometry:{kind:'ellipse',cx:0,cy:0,rx:0.1,ry:0.1},attrs:{fill:'ink'}}]},
 });
 const flatResult=composeAttachments(frame,[{id:'badge',attachment:flatBadge}]);
 for(const shape of flatResult.shapes.filter(s=>s.id.startsWith('attachment-badge-'))){
  assert.deepEqual(shape.transform,frame.mounts['head.lower.front'].matrix);
  assert.equal(shape.attrs.opacity,frame.mounts['head.lower.front'].visibility);
 }
 const bowResult=composeAttachments(frame,[{id:'bow',attachment:bow}]);
 const bowShapes=bowResult.shapes.filter(s=>s.id.startsWith('attachment-bow-'));
 assert.equal(bowShapes.length,8);
 for(const shape of bowShapes){
  assert.deepEqual(shape.transform,[1,0,0,1,0,0]);
  assert.equal(shape.attrs.opacity,frame.mounts['head.lower.front'].visibility);
 }
});
