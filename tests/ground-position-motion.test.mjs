import test from 'node:test';
import assert from 'node:assert/strict';
import {POSITION_DURATION,POSITION_VIEWS,positionCamera,sampleGroundPosition} from '../src/ground-position-motion.js';
import {GROUND_LESSONS} from '../src/ground-lessons.js';
import {BONE_LENGTHS,cross,dot,sub,unit} from '../src/throw-motion.js';
import {bodyOverlap,bodyShapes} from '../src/throw-body.js';
import {groundContactShapes} from '../src/throw-render.js';

const distance=(a,b)=>Math.hypot(...sub(a,b));
const flex=limb=>Math.acos(dot(unit(sub(limb.joint,limb.root)),unit(sub(limb.end,limb.joint))))*180/Math.PI;

for(const {id} of GROUND_LESSONS.filter(lesson=>lesson.demoOnly||lesson.id==='kesa-gatame')){
 const sample=time=>sampleGroundPosition(id,time);
 const ready=sample(0);
 const kuzure=id==='kuzure-kesa-gatame';
 const kesa=id==='kesa-gatame';
 const juji=id==='juji-gatame';
 const end=sample(POSITION_DURATION);
 if(kuzure)test('Kuzure-kesa-gatame lowers the torso after stepping out and holds the settled pose',()=>{
  const step=sample(1.15);
  const wide=sample(1.65);
  const settled=sample(2.65);
  assert(step.tori.legs.left.end[1]>ready.tori.legs.left.end[1]+.07);
  assert(wide.tori.legs.left.end[0]<ready.tori.legs.left.end[0]-.34);
  assert(end.tori.legs.left.end[0]>wide.tori.legs.left.end[0]+.12);
  assert(sample(2.25).tori.legs.left.end[1]>end.tori.legs.left.end[1]+.04);
  assert(Math.abs(end.tori.legs.left.end[1]-ready.tori.legs.left.end[1])<1e-9);
  assert(end.tori.head[1]<ready.tori.head[1]-.7);
  assert(end.tori.lean>1.2);
  assert(end.uke.arms.left.end[0]-end.uke.arms.left.root[0]>.45);
  assert.deepEqual(end.tori.head,settled.tori.head);
  assert.deepEqual(end.tori.arms,settled.tori.arms);
  assert.equal(sample(-1).time,0);
  assert.equal(sample(POSITION_DURATION+1).time,POSITION_DURATION);
 });
 else if(juji)test(`${id}: the torso shifts and returns to the start`,()=>{
  const middle=sample(POSITION_DURATION/2);
  assert(distance(middle.tori.head,ready.tori.head)>.1);
  assert.deepEqual(end.tori.head,ready.tori.head);
  assert.equal(sample(-1).time,0);
  assert.equal(sample(POSITION_DURATION+1).time,POSITION_DURATION);
 });
 else test(`${id}: settles next to the partner with its reference torso orientation`,()=>{
  assert(ready.tori.head[1]-end.tori.head[1]>.35);
  assert.deepEqual(sample(2.7).tori.head,end.tori.head);
  assert(Math.abs(end.tori.head[0]-end.uke.head[0])<.20);
  const axis=rig=>unit([rig.up[0],0,rig.up[2]]);
  const alignment=Math.abs(dot(axis(end.tori),axis(end.uke)));
  if(id==='tate-shiho-gatame'){
   assert(alignment>.97,'the two torsos lie along the same axis');
   assert(end.tori.head[1]<.53);
   assert(dot(sub(end.tori.head,end.uke.head),end.uke.right)>.03);
  }
  if(id==='yoko-shiho-gatame'){
   assert(alignment<.16,'the two torsos lie across one another');
   assert(end.tori.head[1]<.44);
  }
  if(kesa){
   assert(end.uke.arms.left.end[0]-end.uke.arms.left.root[0]>.45);
   assert(Math.abs(ready.tori.legs.left.joint[1]-.087)<1e-8);
   assert(Math.abs(ready.tori.legs.right.joint[1]-.087)<1e-8);
   assert(sample(1.1).tori.legs.left.end[1]>.13);
   assert(sample(2.1).tori.legs.right.end[1]>.12);
   assert(end.tori.legs.left.end[2]<ready.tori.legs.left.end[2]-.70);
   assert(end.tori.legs.right.end[2]>ready.tori.legs.right.end[2]+.25);
   assert.equal(end.tori.legs.right.joint[1],.087);
   let previous=ready;
   for(let i=1;i<=240;i++){
    const current=sample(i/60);
    for(const side of ['left','right'])assert(distance(current.tori.legs[side].joint,previous.tori.legs[side].joint)<.026);
    previous=current;
   }
  }
 });

for(let i=0;i<=120;i++){
 const time=i/30;
 test(`${id} frame ${i}: fixed limb lengths, mat support, and no penetration`,()=>{
  const pose=sample(time);
  const parts={};
  assert.deepEqual(pose.uke.arms,ready.uke.arms);
  if(kesa||kuzure||id==='yoko-shiho-gatame'){
   assert(dot(sub(pose.tori.pelvis,pose.uke.pelvis),pose.uke.right)>.1);
  }
  for(const who of ['tori','uke']){
   const rig=pose[who];
   assert(dot(cross(rig.forward,rig.up),rig.right)>.999);
   for(const side of ['left','right']){
    const arm=rig.arms[side],leg=rig.legs[side];
    if(kuzure&&who==='tori'&&side==='left'){
     if(time<=.35)assert.deepEqual(leg.end,ready.tori.legs.left.end);
     if(time>=2.6)assert.deepEqual(leg.end,end.tori.legs.left.end);
    }else if(kesa&&who==='tori'){
     if(time<=.55)assert.deepEqual(leg.end,ready.tori.legs[side].end);
     if(side==='right'&&time<=1.68){
      assert.deepEqual(leg.joint,ready.tori.legs.right.joint);
      assert.deepEqual(leg.end,ready.tori.legs.right.end);
     }
     if(side==='left'&&time>=1.68)assert.deepEqual(leg.end,end.tori.legs.left.end);
    }else assert.deepEqual(leg.end,ready[who].legs[side].end);
    if(kuzure&&who==='tori'&&side==='right')assert.deepEqual(leg.joint,ready.tori.legs.right.joint);
    assert(arm.reachError<1e-8&&leg.reachError<1e-8);
    for(const [limb,upper,lower] of [[arm,'upperArm','forearm'],[leg,'thigh','shin']]){
     assert(Math.abs(distance(limb.root,limb.joint)-BONE_LENGTHS[upper])<1e-8);
     assert(Math.abs(distance(limb.joint,limb.end)-BONE_LENGTHS[lower])<1e-8);
    }
    assert(flex(arm)>(who==='uke'?25:10)&&flex(arm)<145);
    assert(flex(leg)>15&&flex(leg)<145);
   }
   const body=bodyShapes(rig).filter(part=>!part.id.startsWith('hand.'));
   const renderedArms=groundContactShapes(pose,who+'.');
   assert(renderedArms.some(part=>part.id.startsWith(who+'.left.hand')));
   parts[who]=[...body,...renderedArms];
   for(const part of parts[who])assert(part.bounds[1][0]>=-.001,`${who} ${part.id} crosses the mat`);
  }
  if(!juji)assert(!parts.tori.some(a=>parts.uke.some(b=>bodyOverlap(a,b,.0005))),'athlete meshes penetrate');
  if(kuzure){
   const hand=parts.tori.filter(part=>part.id.startsWith('tori.right.hand'));
   const sleeve=parts.uke.filter(part=>part.id.startsWith('uke.right.arm.upper'));
   const ownBody=parts.tori.filter(part=>/^(leg|torso)/.test(part.id));
   assert(!hand.some(a=>ownBody.some(b=>bodyOverlap(a,b,.0005))),'the reaching hand crosses its own leg or torso');
   const contact=hand.some(a=>sleeve.some(b=>bodyOverlap(a,b,-.002)));
   if(time>=2.5)assert(contact,'hand must meet the sleeve in the settled pose');
   if(time>=2.5){
    const support=parts.tori.filter(part=>part.id.startsWith('tori.left.hand'));
    assert(Math.min(...support.map(part=>part.bounds[1][0]))<=.003,'the free hand supports the settled pose on the mat');
   }
   if(time<=.9)assert(!contact,'the hand should start clear of the sleeve');
  }else if(juji){
   const ukeEdge=Math.max(...parts.uke.map(part=>part.bounds[0][1]));
   const toriEdge=Math.min(...parts.tori.map(part=>part.bounds[0][0]));
   assert(toriEdge-ukeEdge>.05,'rendered arms, feet and bodies stay separated');
  }else if(time>=2.6){
   const support=parts.tori.filter(part=>part.id.startsWith('tori.right.hand'));
   assert(Math.min(...support.map(part=>part.bounds[1][0]))<=.003,'the supporting hand stays on the mat');
  }
  const points=Object.values(parts).flat().flatMap(part=>part.points);
  for(const key of Object.keys(POSITION_VIEWS))for(const aspect of [1.3,1.6,16/9]){
   const {yaw,pitch,extent,center}=positionCamera(id,key,aspect);
   const right=[Math.cos(yaw),0,-Math.sin(yaw)];
   const up=cross([Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)],right);
   assert(points.every(point=>{
    const relative=sub(point,center);
    return Math.abs(dot(relative,right))<extent*aspect*.47&&Math.abs(dot(relative,up))<extent*.47;
   }),`${key} at ${aspect} crops an athlete`);
  }
 });
}
}
