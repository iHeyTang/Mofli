import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PetEngine, PetRegistry} from '@mofli/core';
import {bloubRig} from '@mofli/grove/rigs/bloub';
import {bloubSkin} from '@mofli/grove/skins/bloub';
import {doughSkin} from '@mofli/grove/skins/mofli-dough';
import {beanSkin} from '@mofli/grove/skins/mofli-bean';
import {stoneSkin} from '@mofli/grove/skins/mofli-stone';

test('authored character faces respond to each exposed rig control',()=>{
 for(const skin of [doughSkin,beanSkin,stoneSkin]) {
  const frame=(rigConfig,expression=-1)=>JSON.stringify(new PetEngine(bloubRig,skin,{rigConfig,pose:{state:0,expression}}).sample(1,true));
  const baseline=frame({});
  for(const key of ['eyeWidth','eyeHeight','eyeSpacing','faceYaw','facePitch','faceRoll']) {
   const rule=bloubRig.parameters[key];
   assert.notEqual(frame({[key]:rule.max}),baseline,`${skin.id}: ${key} must affect rendering`);
  }
  for(const expression of [2,4,17]) assert.notEqual(frame({eyeWidth:.3},expression),frame({},expression),`${skin.id}: expression ${expression} preserves size adjustment`);
 }
});

test('all four base character contours, temperaments, and face poses compose independently across skins',()=>{
 // Switching shape across 0/8/9/10 on Mallow produces 4 distinct body contours (not locked to Mallow's design.contour).
 const bodyOf=(skin,shape)=>new PetEngine(bloubRig,skin,{rigConfig:{shape},pose:{state:0}}).sample(0,true).shapes.find(s=>s.id==='paper-body').attrs.d;
 const contours=new Set([0,8,9,10].map(shape=>bodyOf(doughSkin,shape)));
 assert.equal(contours.size,4);
 // Rebuilding Pip's contour + temperament + face pose on Bloub reproduces Pip's exact silhouette.
 const bloubAsPip=new PetEngine(bloubRig,{...bloubSkin,variants:{temperament:'spry',eyes:'solid'}},{
  rigConfig:{shape:9,faceYaw:-3,facePitch:4,faceRoll:12},pose:{state:0},
 }).sample(0,true).shapes.find(s=>s.id==='paper-body').attrs.d;
 assert.equal(bloubAsPip,bodyOf(beanSkin,9));
 // Rebuilding Pebble's contour + temperament + face pose on Mallow reproduces Pebble's exact silhouette.
 const mallowAsPebble=new PetEngine(bloubRig,{...doughSkin,variants:{temperament:'steady',eyes:'socket'}},{
  rigConfig:{shape:10,faceYaw:0,facePitch:3,faceRoll:0},pose:{state:0},
 }).sample(0,true).shapes.find(s=>s.id==='paper-body').attrs.d;
 assert.equal(mallowAsPebble,bodyOf(stoneSkin,10));

 // Switching temperament across mellow/spry/steady/classic stays finite across expressions and eye modes, and respects eyeWidth/faceRoll.
 for(const skin of [bloubSkin,doughSkin,stoneSkin]){
  for(const temperament of ['classic','mellow','spry','steady']){
   for(const eyes of ['solid','socket']){
    const variantSkin={...skin,variants:{...(skin.variants??{}),temperament,eyes}};
    const rest=new PetEngine(bloubRig,variantSkin,{rigConfig:{eyeWidth:.22,eyeHeight:.32,faceRoll:10},pose:{state:0,expression:-1}}).sample(.6);
    const wide=new PetEngine(bloubRig,variantSkin,{rigConfig:{eyeWidth:.42,eyeHeight:.32,faceRoll:10},pose:{state:0,expression:-1}}).sample(.6);
    const happy=new PetEngine(bloubRig,variantSkin,{pose:{state:0,expression:4}}).sample(.6);
    const love=new PetEngine(bloubRig,variantSkin,{pose:{state:0,expression:17}}).sample(.6);
    for(const frame of [rest,wide,happy,love]) assert.ok(!/NaN|Infinity/.test(JSON.stringify(frame)));
    assert.notEqual(JSON.stringify(rest),JSON.stringify(wide),`${skin.id}/${temperament}/${eyes}: eyeWidth must respond`);
   }
  }
 }

 // Face pose controls work on Bloub directly and full composed customization roundtrips through PetRegistry.
 const bloubRest=JSON.stringify(new PetEngine(bloubRig,bloubSkin,{pose:{state:0,expression:-1}}).sample(.5,true));
 const bloubTilted=JSON.stringify(new PetEngine(bloubRig,bloubSkin,{rigConfig:{faceRoll:12},pose:{state:0,expression:-1}}).sample(.5,true));
 assert.notEqual(bloubTilted,bloubRest);

 const registry=new PetRegistry().registerRig(bloubRig);
 const engine=new PetEngine(bloubRig,{...bloubSkin,variants:{temperament:'spry',eyes:'socket'}},{
  rigConfig:{shape:9,bodyWidth:1.12,eyeWidth:.24,eyeHeight:.44,eyeSpacing:22,faceYaw:-4,facePitch:5,faceRoll:12},
  pose:{state:0,expression:-1},
 });
 const exported=registry.export(engine,[]);
 const restored=registry.resolve(exported);
 assert.equal(restored.config.skin.variants.temperament,'spry');
 assert.equal(restored.config.skin.variants.eyes,'socket');
 assert.equal(restored.config.rigConfig.shape,9);
 assert.equal(restored.config.rigConfig.faceRoll,12);
});
