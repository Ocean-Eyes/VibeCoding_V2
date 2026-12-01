import test from 'node:test';
import assert from 'node:assert/strict';
import {POSITION_DURATION,POSITION_VIEWS,positionCamera,sampleGroundPosition} from '../src/ground-position-motion.js';
import {GROUND_LESSONS} from '../src/ground-lessons.js';
import {BONE_LENGTHS,cross,dot,sub,unit} from '../src/throw-motion.js';
import {bodyOverlap,bodyShapes} from '../src/throw-body.js';
import {groundContactShapes} from '../src/throw-render.js';

const distance=(a,b)=>Math.hypot(...sub(a,b));
const flex=limb=>Math.acos(dot(unit(sub(limb.joint,limb.root)),unit(sub(limb.end,limb.joint))))*180/Math.PI;

for(const {id} of GROUND_LESSONS.filter(lesson=>lesson.demoOnly)){
 const sample=time=>sampleGroundPosition(id,time);
 const ready=sample(0);
 test(`${id}: the torso shifts and returns to the start`,()=>{
  const middle=sample(POSITION_DURATION/2);
  const end=sample(POSITION_DURATION);
  assert(distance(middle.tori.head,ready.tori.head)>.1);
  assert.deepEqual(end.tori.head,ready.tori.head);
  assert.equal(sample(-1).time,0);
  assert.equal(sample(POSITION_DURATION+1).time,POSITION_DURATION);
 });

for(let i=0;i<=120;i++){
 const time=i/30;
 test(`${id} frame ${i}: fixed limb lengths, mat support, and no penetration`,()=>{
  const pose=sample(time);
  const parts={};
  assert.deepEqual(pose.uke.arms,ready.uke.arms);
  for(const who of ['tori','uke']){
   const rig=pose[who];
   for(const side of ['left','right']){
    const arm=rig.arms[side],leg=rig.legs[side];
    assert.deepEqual(leg.end,ready[who].legs[side].end);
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
  if(id==='kuzure-kesa-gatame'){
   const hand=parts.tori.filter(part=>part.id.startsWith('tori.left.hand'));
   const sleeve=parts.uke.filter(part=>part.id.startsWith('uke.left.arm.upper'));
   assert(!parts.tori.some(a=>parts.uke.some(b=>bodyOverlap(a,b,.0005))),'athlete meshes penetrate');
   const ownBody=parts.tori.filter(part=>/^(leg|torso)/.test(part.id));
   assert(!hand.some(a=>ownBody.some(b=>bodyOverlap(a,b,.0005))),'the reaching hand crosses its own leg or torso');
   const contact=hand.some(a=>sleeve.some(b=>bodyOverlap(a,b,-.002)));
   if(time>=1.75&&time<=2.25)assert(contact,'hand must meet the sleeve during the middle of the animation');
   if(time<=.9||time>=3.1)assert(!contact,'the hand should start and end clear of the sleeve');
  }else{
   const separationAxis=id==='tate-shiho-gatame'?2:0;
   const ukeEdge=Math.max(...parts.uke.map(part=>part.bounds[separationAxis][1]));
   const toriEdge=Math.min(...parts.tori.map(part=>part.bounds[separationAxis][0]));
   assert(toriEdge-ukeEdge>.05,'rendered arms, feet and bodies stay separated');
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
