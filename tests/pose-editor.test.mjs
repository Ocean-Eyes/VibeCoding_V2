import test from 'node:test';
import assert from 'node:assert/strict';
import {add,BONE_LENGTHS,dot,mul,sub,unit} from '../src/throw-motion.js';
import {footGeometry} from '../src/throw-body.js';
import {actorFloor} from '../src/throw-render.js';
import {applyPosePreset,createMotion,editorCamera,fitToMat,lieOnBack,mirrorMotion,movePelvis,movePoint,moveTarget,moveTorso,parseMotion,projectPoint,reachWithTorso,sampleMotion,setCorrectionKey,setKey,solveActor,solvedPoints,targetPoint,translateActor} from '../tools/pose-motion.js';
import {actorDragOffset,actorDragRotation,bodyPoints,openPoseDocument,pickActor,rotateJoint} from '../tools/pose-geometry.js';
import {exportPoseGlb} from '../tools/pose-glb.js';

const distance=(a,b)=>Math.hypot(...sub(a,b));
const close=(a,b)=>assert(Math.abs(a-b)<1e-8,`${a} differs from ${b}`);
const flex=limb=>Math.acos(dot(unit(sub(limb.joint,limb.root)),unit(sub(limb.end,limb.joint))))*180/Math.PI;

test('translations preserve the relative positions of the rig targets',()=>{
 const {tori}=createMotion().frames[0].actors;
 const original=structuredClone(tori);
 const moved=movePoint(tori,'pelvis',[.2,.78,.3]);
 for(const name of Object.keys(tori.joints)){
  assert(distance(sub(tori.joints[name],tori.joints.pelvis),sub(moved.joints[name],moved.joints.pelvis))<1e-8);
 }
 assert.deepEqual(tori,original);
});

test('moving the entire actor remains rigid at the coordinate limits',()=>{
 const {uke}=createMotion().frames[0].actors;
 const moved=translateActor(uke,[12,0,-12]);
 assert.deepEqual(moved.rotation,uke.rotation);
 const source=solvedPoints(solveActor(uke)),result=solvedPoints(solveActor(moved));
 const delta=sub(result.pelvis,source.pelvis);
 for(const name of Object.keys(source)){
  close(result[name][1],source[name][1]);
  assert(distance(sub(result[name],source[name]),delta)<1e-8,name);
 }
 for(const point of Object.values(moved.joints))assert(point.every(value=>Math.abs(value)<=8));
});

test('viewport dragging follows the mat and can also lift or rotate independently',()=>{
 const camera=editorCamera(.63,.61,1.6),height=500,width=800;
 const start=[.3,.12,-.5],offset=actorDragOffset(camera,38,-23,height);
 assert.equal(offset[1],0);
 const a=projectPoint(start,camera,width,height),b=projectPoint(add(start,offset),camera,width,height);
 close(b[0]-a[0],38);
 close(b[1]-a[1],-23);
 const lift=actorDragOffset(camera,44,-35,height,true);
 assert.deepEqual([lift[0],lift[2]],[0,0]);
 assert(lift[1]>.12);
 assert.deepEqual(actorDragRotation([0,0,0],125,0,height),[Math.PI/4,0,0]);
 assert.deepEqual(actorDragRotation([0,0,0],125,0,height,true),[0,0,Math.PI/4]);
});

test('picking selects the visible figure and ignores the empty mat',()=>{
 const actors=createMotion().frames[0].actors,rigs={tori:solveActor(actors.tori),uke:solveActor(actors.uke)};
 const camera=editorCamera(0,Math.PI/2,1.6),width=800,height=500;
 for(const name of ['tori','uke']){
  const point=projectPoint(rigs[name].head,camera,width,height);
  assert.equal(pickActor(rigs,camera,width,height,...point),name);
 }
 assert.equal(pickActor(rigs,camera,width,height,15,15),null);
});

test('keyframes can be inserted, replaced and sampled through the shortest yaw arc',()=>{
 let motion=createMotion();
 const start=motion.frames[0].actors;
 const rad=deg=>deg*Math.PI/180;
 motion=setKey(motion,0,{...start,tori:{...start.tori,yaw:rad(170)}});
 motion=setKey(motion,2,{...start,tori:{...movePoint(start.tori,'pelvis',[.6,.88,0]),yaw:rad(-170)}});
 motion=setKey(motion,2.004,motion.frames[1].actors);
 assert.deepEqual(motion.frames.map(frame=>frame.time),[0,2]);
 const middle=sampleMotion(motion,1).tori;
 close(middle.yaw,Math.PI);
 close(middle.joints.pelvis[0],0);
 close(sampleMotion(motion,.5).tori.joints.pelvis[0],-.4125);
 assert.deepEqual(sampleMotion(motion,-1),motion.frames[0].actors);
 assert.deepEqual(sampleMotion(motion,3),motion.frames[1].actors);
});

test('IK keeps limb lengths for a target at its root or beyond its reach',()=>{
 const {tori}=createMotion().frames[0].actors;
 const {thigh,shin,upperArm,forearm}=BONE_LENGTHS;
 const standing=solveActor(tori);
 for(const [wrist,ankle] of [[standing.shoulders.left,standing.legs.right.root],[[8,8,8],[3,.065,0]]]){
  const edited=moveTarget(moveTarget(tori,'leftWrist',wrist),'rightAnkle',ankle);
  const rig=solveActor(edited);
  assert(rig.arms.left.reachError>0);
  assert(rig.legs.right.reachError>0);
  for(const side of ['left','right']){
   const arm=rig.arms[side],leg=rig.legs[side];
   close(distance(arm.root,arm.joint),upperArm);
   close(distance(arm.joint,arm.end),forearm);
   close(distance(leg.root,leg.joint),thigh);
   close(distance(leg.joint,leg.end),shin);
   assert(flex(arm)<=150.0001);
   assert(flex(leg)<=145.0001);
  }
 }
});

test('mirroring swaps anatomical sides and reflects the solved joints at every time',()=>{
 const motion=createMotion(),start=motion.frames[0].actors;
 const end=movePoint({...start.tori,yaw:.55,lean:.3,sideLean:.13,roll:.25,rotation:[.65,.38,-.29],footPitch:[.2,.1]},'rightWrist',[-.85,1.15,.28]);
 const edited=setKey(motion,1.7,{...start,tori:end});
 const mirrored=mirrorMotion(edited);
 for(const time of [0,.6,1.7]){
  const before=solvedPoints(solveActor(sampleMotion(edited,time).tori));
  const after=solvedPoints(solveActor(sampleMotion(mirrored,time).tori));
  for(const [left,right] of [['leftWrist','rightWrist'],['leftElbow','rightElbow'],['leftKnee','rightKnee'],['leftAnkle','rightAnkle']]){
   const [x,y,z]=before[left];
   assert(distance(after[right],[-x,y,z])<1e-8,left);
  }
 }
 assert.deepEqual(mirrorMotion(mirrored),edited);
});

test('JSON restores a motion and rejects invalid axes, key order and version',()=>{
 const motion=createMotion();
 assert.deepEqual(parseMotion(JSON.stringify(motion)),motion);
 const old=structuredClone(motion);
 delete old.frames[0].actors.tori.rotation;
 delete old.frames[0].actors.uke.rotation;
 delete old.frames[0].actors.uke.sideLean;
 delete old.frames[0].actors.uke.footPitch;
 assert.deepEqual(parseMotion(JSON.stringify(old)).frames[0].actors.uke.rotation,[0,0,0]);
 assert.deepEqual(parseMotion(JSON.stringify(old)).frames[0].actors.uke.footPitch,[0,0]);
 motion.frames[0].actors.uke.rotation=[0,null,0];
 assert.throws(()=>parseMotion(JSON.stringify(motion)),/회전값/);
 motion.frames[0].actors.uke.rotation=[0,-Math.PI/2,0];
 assert.throws(()=>parseMotion('{'));
 assert.throws(()=>parseMotion(JSON.stringify({...motion,version:2})));
 assert.throws(()=>parseMotion(JSON.stringify({...motion,frames:[{...motion.frames[0],time:-.1}]})));
 assert.throws(()=>parseMotion(JSON.stringify({...motion,frames:[...motion.frames,...motion.frames]})));
 motion.frames[0].actors.uke.joints.leftWrist[2]=null;
 assert.throws(()=>parseMotion(JSON.stringify(motion)));
});

test('the partner starts face-up on the mat and either actor can be placed there',()=>{
 const {tori,uke}=createMotion().frames[0].actors;
 assert(solveActor(tori).up[1]>.99);
 for(const pose of [uke,lieOnBack(tori)]){
  const rig=solveActor(pose);
  assert(rig.forward[1]>.999);
  assert(Math.abs(rig.up[1])<1e-8);
  assert(dot(sub(rig.head,rig.pelvis),rig.up)>.6);
  assert(dot(sub(rig.legs.left.end,rig.pelvis),rig.up)<-.7);
  close(actorFloor(rig),.002);
 }
 const turned={...uke,rotation:[.72,.6,.12]};
 const fitted=fitToMat(turned);
 close(actorFloor(solveActor(fitted)),.002);
 assert.deepEqual(fitted.rotation,turned.rotation);
});

test('kneeling presets place the selected knees on the mat with fixed bone lengths',()=>{
 const {tori,uke}=createMotion().frames[0].actors;
 assert(distance(tori.joints.pelvis,uke.joints.pelvis)<1.5);
 assert(solveActor(tori).forward[0]>.999);
 for(const preset of ['stand','kneel','left','right','sit']){
  const pose=applyPosePreset(uke,preset),rig=solveActor(pose);
  assert(rig.up[1]>.999);
  close(actorFloor(rig),.002);
  for(const side of ['left','right']){
   const leg=rig.legs[side];
   assert(leg.reachError<1e-8);
   close(distance(leg.root,leg.joint),BONE_LENGTHS.thigh);
   close(distance(leg.joint,leg.end),BONE_LENGTHS.shin);
   if(preset==='kneel'||preset===side){
    assert(leg.joint[1]>.078&&leg.joint[1]<.10);
    assert(leg.end[2]<leg.joint[2]-.4);
   }else assert(leg.joint[1]>.3);
  }
 }
});

test('chest and wrist controls move the torso while preserving both lower limbs',()=>{
 const {tori}=createMotion().frames[0].actors;
 const target=add(targetPoint(tori,'leftWrist'),[.11,.03,.08]);
 const guided=reachWithTorso(tori,'leftWrist',target);
 assert(distance(targetPoint(guided,'chest'),targetPoint(tori,'chest'))>.03);
 assert(distance(solveActor(guided).arms.left.end,target)<1e-8);
 assert.deepEqual(solveActor(guided).legs,solveActor(tori).legs);
 const direct=moveTorso(tori,add(targetPoint(tori,'chest'),mul(solveActor(tori).right,.16)));
 assert(Math.abs(direct.sideLean)>.3);
 assert.deepEqual(solveActor(direct).legs,solveActor(tori).legs);
});

test('planted pelvis motion preserves both world-space ankles at and beyond its reach',()=>{
 const {tori}=createMotion().frames[0].actors;
 for(const target of [add(tori.joints.pelvis,[0,.035,.04]),[0,2,0]]){
  const prior=solvedPoints(solveActor(tori));
  const next=solvedPoints(solveActor(movePelvis(tori,target,true)));
  assert(distance(next.pelvis,prior.pelvis)>.01);
  for(const name of ['leftAnkle','rightAnkle'])assert(distance(next[name],prior[name])<2e-6);
 }
});

test('whole-body yaw rotates head, limbs, and foot surfaces rigidly around the pelvis',()=>{
 const {uke}=createMotion().frames[0].actors;
 const pivot=uke.joints.pelvis;
 const old=solveActor(uke);
 const turn={...uke,rotation:[Math.PI/2,uke.rotation[1],0]};
 const rig=solveActor(turn);
 assert.deepEqual(rig.pelvis,old.pelvis);
 const rotated=point=>{
  const [x,y,z]=sub(point,pivot);
  return [pivot[0]+z,pivot[1]+y,pivot[2]-x];
 };
 const points=solvedPoints(old),turned=solvedPoints(rig);
 for(const name of Object.keys(points))assert(distance(turned[name],rotated(points[name]))<1e-8,name);
 assert(distance(rig.head,rotated(old.head))<1e-8);
 assert(distance(footGeometry(rig,rig.legs.left).center,rotated(footGeometry(old,old.legs.left).center))<1e-8);
});

test('world-space dragging and keyframe sampling work after a body rotation',()=>{
 let motion=createMotion();
 const actors=motion.frames[0].actors;
 const turn={...actors.uke,rotation:[Math.PI/2,-Math.PI/2,.12]};
 const target=targetPoint(turn,'leftWrist').map((value,i)=>value+[.04,.03,-.01][i]);
 const edited=moveTarget(turn,'leftWrist',target);
 assert(distance(targetPoint(edited,'leftWrist'),target)<1e-8);
 assert(distance(solveActor(edited).arms.left.end,target)<1e-8);
 motion=setKey(motion,2,{...actors,uke:edited});
 const mid=sampleMotion(motion,1).uke;
 close(mid.rotation[0],Math.PI/4);
 close(mid.rotation[1],-Math.PI/2);
 assert.deepEqual(parseMotion(JSON.stringify(motion)),motion);
});

test('the top-view camera drags along mat depth instead of raising a joint',()=>{
 const camera=editorCamera(0,Math.PI/2,1.6);
 const [x,y]=projectPoint([0,.5,0],camera,800,500);
 const [x2,y2]=projectPoint([0,.5,.5],camera,800,500);
 close(x,x2);
 assert(y2>y);
});

test('per-key easing preserves hold poses and linear samples',()=>{
 let motion=createMotion();
 const actors=motion.frames[0].actors;
 const end={...actors,tori:movePoint(actors.tori,'pelvis',[.6,.4,0])};
 motion=setKey(setKey(motion,0,actors,'hold'),2,end);
 assert.deepEqual(sampleMotion(motion,1.99),actors);
 motion=setKey(motion,0,actors,'linear');
 close(sampleMotion(motion,.5).tori.joints.pelvis[0],-.3);
 assert.deepEqual(parseMotion(JSON.stringify(motion)),motion);
});

test('the correction layer is additive, weighted and leaves the original track intact',()=>{
 let motion=createMotion();
 const start=motion.frames[0].actors;
 const end={...start,uke:movePoint(start.uke,'pelvis',[.1,.15,.40])};
 motion=setKey(motion,2,end);
 const original=sampleMotion(motion,1);
 const updated={...original,tori:moveTarget(original.tori,'leftWrist',add(targetPoint(original.tori,'leftWrist'),[.14,.05,0]))};
 const layered=setCorrectionKey(motion,1,updated);
 assert.deepEqual(layered.frames,motion.frames);
 close(targetPoint(sampleMotion(layered,1,{weight:.5}).tori,'leftWrist')[0],targetPoint(original.tori,'leftWrist')[0]+.07);
 assert.deepEqual(sampleMotion(layered,1,{correction:false}),original);
 assert.deepEqual(sampleMotion(layered,0),start);
 for(const key of Object.keys(end.uke.joints)){
  assert(distance(sampleMotion(layered,2).uke.joints[key],end.uke.joints[key])<1e-8);
 }
 assert.deepEqual(parseMotion(JSON.stringify(layered)),layered);
});

test('local FK rotation preserves bone lengths and BODY_25 exports the projected right wrist',()=>{
 const {tori,uke}=createMotion().frames[0].actors;
 const original=solveActor(tori);
 const edited=solveActor(rotateJoint(tori,'rightWrist','lower',[1,0,0],.1));
 assert(distance(edited.arms.right.end,original.arms.right.end)>.005);
 close(distance(edited.arms.right.joint,original.arms.right.joint),0);
 close(distance(edited.arms.right.root,edited.arms.right.joint),BONE_LENGTHS.upperArm);
 close(distance(edited.arms.right.joint,edited.arms.right.end),BONE_LENGTHS.forearm);
 const camera=editorCamera(0,.4,1.6),points=bodyPoints(edited);
 const result=openPoseDocument([edited,solveActor(uke)],camera,800,500);
 assert.deepEqual(points[4],edited.arms.right.end);
 assert.equal(result.people.length,2);
 assert.equal(result.people[0].pose_keypoints_2d.length,75);
 const pixels=projectPoint(points[4],camera,800,500);
 assert.deepEqual(result.people[0].pose_keypoints_2d.slice(12,15),[...pixels.map(value=>+value.toFixed(3)),1]);
});

test('GLB packages both actors and animated translation, rotation and scale tracks',()=>{
 let motion=createMotion();
 const {tori,uke}=motion.frames[0].actors;
 motion=setKey(motion,1,{tori:movePoint(tori,'pelvis',[-.45,.4,0]),uke});
 const bytes=exportPoseGlb(motion),header=new DataView(bytes.buffer);
 assert.equal(header.getUint32(0,true),0x46546c67);
 assert.equal(header.getUint32(8,true),bytes.length);
 const json=new TextDecoder().decode(bytes.slice(20,20+header.getUint32(12,true)));
 const data=JSON.parse(json);
 assert.deepEqual(data.scenes[0].nodes,[0,1]);
 assert.equal(data.nodes[0].children.length,14);
 assert.equal(data.animations[0].channels.length,84);
 for(const channel of data.animations[0].channels){
  const {input,output}=data.animations[0].samplers[channel.sampler];
  assert.equal(data.accessors[input].count,data.accessors[output].count);
 }
});
