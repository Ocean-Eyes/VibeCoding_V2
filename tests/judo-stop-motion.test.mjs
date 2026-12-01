import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleJudoStop,STOP_DEMO_DURATION,STOP_TIME,TAP_TIMES} from '../src/judo-stop-motion.js';
import {bodyShapes,bodyOverlap} from '../src/throw-body.js';
import {groundContactShapes} from '../src/throw-render.js';

const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const armMeshes=(meshes,who)=>meshes.filter(mesh=>mesh.id.startsWith(who+'.'));
const minY=meshes=>Math.min(...meshes.map(mesh=>mesh.bounds[1][0]));

test('the open hand contacts the mat twice and lifts off between signals',()=>{
 const palmY=time=>minY(groundContactShapes(sampleJudoStop(time)).filter(mesh=>mesh.id.startsWith('uke.left.hand.')));
 for(const time of TAP_TIMES)assert(Math.abs(palmY(time))<.001);
 for(const time of [0,1,1.45,STOP_DEMO_DURATION])assert(palmY(time)>.04);
});

test('the gold athlete stops at the signal and withdraws both hands without stepping',()=>{
 const start=sampleJudoStop(0).tori,signal=sampleJudoStop(STOP_TIME).tori;
 const end=sampleJudoStop(STOP_TIME+.7).tori;
 for(const side of ['left','right']){
  assert.deepEqual(start.arms[side],signal.arms[side]);
  assert(end.arms[side].end[0]>signal.arms[side].end[0]+.12);
  assert.deepEqual(start.legs[side],end.legs[side]);
 }
 assert.deepEqual(end.arms,sampleJudoStop(STOP_DEMO_DURATION).tori.arms);
});

test('tap and withdrawal preserve bone lengths and keep both people above the mat and apart',()=>{
 for(let i=0;i<=264;i++){
  const time=i/60,pose=sampleJudoStop(time),meshes=groundContactShapes(pose);
  const parts=who=>[...bodyShapes(pose[who]).filter(mesh=>!/^(arm|hand)\./.test(mesh.id)),...armMeshes(meshes,who)];
  const gold=parts('tori'),blue=parts('uke');
  assert(minY(gold)>-1e-6&&minY(blue)>-1e-6,`mat clearance at ${time}s`);
  for(const a of gold)for(const b of blue)assert.equal(bodyOverlap(a,b,1e-6),null,`character overlap at ${time}s`);
  for(const rig of [pose.tori,pose.uke])for(const [limbs,upper,lower] of [[rig.arms,.33,.31],[rig.legs,.46,.45]]){
   for(const arm of Object.values(limbs)){
    assert(Math.abs(distance(arm.root,arm.joint)-upper)<1e-8);
    assert(Math.abs(distance(arm.joint,arm.end)-lower)<1e-8);
    assert(arm.reachError===0);
   }
  }
 }
});
