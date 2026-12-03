import test from 'node:test';import assert from 'node:assert/strict';
import {GroundProgress} from '../src/ground-practice.js';
import {sampleGround,sampleGroundRest,groundDemoFrame} from '../src/ground-motion.js';
import {groundFixture} from './ground-fixture.mjs';
import {bodyShapes,bodyOverlap} from '../src/throw-body.js';
import {groundContactShapes,practiceGuideShapes} from '../src/throw-render.js';
import {GROUND_CONTACT_RATE} from '../src/ground-contact-data.js';
import {groundHandTargets,groundPartner,groundPracticeCamera,groundScreenPoint,kesaForearms,kesaUnderarmPose,kuzureForearms,yokoForearms,yokoEntryArm,yokoBeltPoint,tateForearms} from '../src/ground-hand-practice.js';
import {add,dot,mul,sub} from '../src/throw-motion.js';
import {bendGroundArm} from '../src/ground-arm-editor.js';

test('ude keeps both reference arms and the blue right arm inside all three views',()=>{
 const aspects=[.9,1,1.55,16/9,2.2];
 const angles={angle:[2.7,.50],top:[0,Math.PI/2],side:[-1.1,.32]};
 for(let frame=-1;frame<=60;frame++){
  const pose=frame===-1?sampleGroundRest():sampleGround('ude-garami',frame/20);
  const meshes=groundContactShapes(pose).filter(m=>!m.id.startsWith('uke.left.'));
  for(const [view,[yaw,pitch]] of Object.entries(angles))for(const aspect of aspects){
   const center=[-.29,.38,-.25],extent=Math.max(1.27,1.55/aspect);
   const horizontal=[Math.cos(yaw),0,-Math.sin(yaw)];
   const vertical=[-Math.sin(yaw)*Math.sin(pitch),Math.cos(pitch),-Math.cos(yaw)*Math.sin(pitch)];
   for(const mesh of meshes)for(const point of mesh.points){
    const projectedX=point.reduce((sum,v,i)=>sum+(v-center[i])*horizontal[i],0)/(extent*aspect/2);
    const projectedY=point.reduce((sum,v,i)=>sum+(v-center[i])*vertical[i],0)/(extent/2);
    assert(Math.abs(projectedX)<.98&&Math.abs(projectedY)<.98,`${view} ${aspect} at ${pose.time}: ${mesh.id} is clipped`);
   }
  }
 }
});

test('ude plays the motion forward and cuts back to the resting shot at near-zero opacity',()=>{
 let previous=groundDemoFrame('ude-garami',0),restarts=0,starts=0;
 for(let i=1;i<=4000;i++){
  const frame=groundDemoFrame('ude-garami',i/100);
  assert(frame.time>=0&&frame.time<=3&&frame.opacity>=0&&frame.opacity<=1);
  if(frame.resting&&!previous.resting){assert(previous.opacity<.01&&frame.opacity<.01);restarts++;}
  else if(previous.resting&&!frame.resting){assert(previous.opacity<.01&&frame.opacity<.01);starts++;}
  else assert(frame.time>=previous.time&&frame.time-previous.time<.004);
  previous=frame;
 }
 assert.equal(starts,3);assert.equal(restarts,3);
});

test('ude resting shot shows a right angle on the mat with fixed bones and no floating forearm',()=>{
 const pose=sampleGroundRest(),arm=pose.uke.arms.right;
 const upper=arm.root.map((v,i)=>v-arm.joint[i]),lower=arm.end.map((v,i)=>v-arm.joint[i]);
 assert(Math.abs(Math.hypot(...upper)-.33)<1e-8);assert(Math.abs(Math.hypot(...lower)-.31)<1e-8);
 assert(Math.abs(upper.reduce((s,v,i)=>s+v*lower[i],0))<1e-8);assert.equal(lower[1],0);
 const meshes=groundContactShapes(pose);
 const right=meshes.filter(m=>m.id.startsWith('uke.right.'));
 const left=meshes.filter(m=>m.id.startsWith('uke.left.'));
 assert(right.length>0&&left.length>0&&meshes.length===right.length+left.length);
 const lowest=Math.min(...right.map(m=>m.bounds[1][0]));
 assert(lowest>=-1e-8&&lowest<.01);
 for(const a of right)for(const b of left)assert.equal(bodyOverlap(a,b,1e-6),null);
});

test('sampled arm, palm and finger meshes clear the mat, other arms, the upper arm and the opponent body',()=>{
 const sampleRate=GROUND_CONTACT_RATE*8;
 const body=bodyShapes(sampleGround('ude-garami',0).uke).filter(s=>!/^arm\.|^hand\./.test(s.id));
 for(let frame=0;frame<=sampleRate*3;frame++){
  const time=frame/sampleRate,pose=sampleGround('ude-garami',time),shapes=groundContactShapes(pose);
  for(const shape of shapes){
   assert(shape.points.every(p=>p.every(Number.isFinite)),shape.id);
   assert(shape.bounds[1][0]>=-1e-6,`${time}: ${shape.id} below mat`);
  }
  const limbIds=shapes.map(m=>m.id.split('.').slice(0,2).join('.'));
  for(let i=0;i<shapes.length;i++)for(let j=i+1;j<shapes.length;j++){
   const a=shapes[i],b=shapes[j];
   // Same-hand segments and the adjoining wrist share a seam. The hand
   // and its own upper arm are separated by the entire forearm.
   if(limbIds[i]===limbIds[j]&&!(a.id.includes('.arm.upper.')&&b.id.includes('.hand.')))continue;
   const hit=bodyOverlap(a,b,.000001);
   assert.equal(hit,null,time+': '+JSON.stringify(hit));
  }
  for(const arm of shapes.filter(s=>s.id.startsWith('tori.')))for(const part of body){
   const hit=bodyOverlap(arm,part,.000001);assert.equal(hit,null,time+': '+JSON.stringify(hit));
  }
 }
});

test('opponent bent arm stays at 90 degrees throughout the connection',()=>{
 for(let t=0;t<=2;t+=.05){const {uke}=sampleGround('ude-garami',t),arm=uke.arms.right;
 assert(arm.joint[0]<arm.root[0],'anatomical right arm extends outwards');
 assert(arm.end[1]>arm.joint[1]+.3,'right forearm is raised upright');
 const a=arm.root.map((v,i)=>v-arm.joint[i]),b=arm.end.map((v,i)=>v-arm.joint[i]);
 assert(Math.abs(a.reduce((sum,v,i)=>sum+v*b[i],0))<1e-8);
 assert(uke.head[1]<.3);assert(uke.legs.left.end[1]<.2);
 }
 const pose=sampleGround('ude-garami',2);
 assert(Math.hypot(...pose.tori.arms.left.end.map((v,i)=>v-pose.gripTargets.ownGrip[i]))<1e-8);
});
test('ude requires right grip, under-arm passage and then a distinct left grip',()=>{
 const game=new GroundProgress('ude-garami');let now=0;
 const feed=(phase,n=24)=>{let result;for(let i=0;i<n;i++){const f=groundFixture('ude-garami',phase);result=game.update(f.points,f.hands,9/16,now+=50);}return result};
 let f=groundFixture('ude-garami');for(let i=0;i<30;i++)game.update(f.points,[],9/16,now+=50);assert.equal(game.stage,0);
 feed(0);assert.equal(game.stage,1);
 feed(2,50);assert.equal(game.done,false,'skipping the underneath movement must not pass');
 feed(1,2);assert.equal(game.under,true);
 f=groundFixture('ude-garami',2);for(let i=0;i<30;i++)game.update(f.points,f.hands.slice(1),9/16,now+=50);assert.equal(game.done,false);
 feed(2,30);assert.equal(game.stage,2);assert.equal(game.done,false);
 feed(2,40);assert.equal(game.done,false,'holding the connection alone cannot finish the lever');
 feed(3,30);assert.equal(game.done,true);
 game.reset();assert.equal(game.under,false);assert.equal(game.stage,0);
});
test('pin practice guides use the receiver’s anatomical sides and requested contact regions',()=>{
 const configs={
  'kesa-gatame':['right upper sleeve','left armpit'],
  'kuzure-kesa-gatame':['right upper sleeve','left neck'],
  'yoko-shiho-gatame':['right neck','between thighs'],
  'tate-shiho-gatame':['right neck','left armpit'],
 };
 for(const [id,regions] of Object.entries(configs)){
  const {uke}=groundPartner(id);
  const distance=(a,b)=>Math.hypot(...sub(a,b));
  groundHandTargets(id,uke).forEach(({point},index)=>{
   const region=regions[index],fromPelvis=sub(point,uke.pelvis);
   const lateral=dot(fromPelvis,uke.right),headward=dot(fromPelvis,uke.up);
   if(region==='right upper sleeve'){
    const {root,joint}=uke.arms.right;
    assert.ok(lateral>0&&distance(root,point)>.1&&distance(joint,point)>.1,id);
    assert.ok(Math.abs(distance(root,point)+distance(point,joint)-distance(root,joint))<1e-8,id);
   }else if(region==='left armpit'){
    assert.ok(lateral<0&&headward<dot(sub(uke.shoulders.left,uke.pelvis),uke.up),id);
    assert.ok(distance(point,uke.shoulders.left)<.15,id);
   }else if(region==='between thighs'){
    const thighAlongBody=side=>dot(sub(uke.legs[side].joint,uke.pelvis),uke.up);
    assert.ok(Math.abs(lateral)<.05&&headward<-.15&&headward>Math.max(thighAlongBody('left'),thighAlongBody('right')),id);
   }else{
    assert.ok(region==='left neck'?lateral<0:lateral>0,id);
    assert.ok(distance(point,uke.neck)<.14,id);
   }
  });
 }
});

test('yoko practice rotates the receiver counterclockwise and keeps both targets in view',()=>{
 const id='yoko-shiho-gatame',{uke}=groundPartner(id);
 for(const [width,height] of [[640,360],[350,450]]){
  const camera=groundPracticeCamera(id,uke,width/height);
  const project=point=>groundScreenPoint(point,camera,width,height);
  assert.ok(project(uke.head).x<project(uke.pelvis).x);
  assert.ok(project(uke.shoulders.right).y>project(uke.shoulders.left).y);
  const [left,right]=groundHandTargets(id,uke).map(({point})=>project(point));
  assert.ok(left.x<project(uke.pelvis).x&&right.x>project(uke.pelvis).x);
  for(const {x,y} of [left,right])assert.ok(x>0&&x<width&&y>0&&y<height);
 }
});

test('each pin projects its contact markers and arm joints inside the guide',()=>{
 const width=640,height=360;
 for(const [id,pose] of [['kesa-gatame',kesaForearms],['kuzure-kesa-gatame',kuzureForearms],['yoko-shiho-gatame',yokoForearms],['tate-shiho-gatame',tateForearms]]){
  const {uke}=groundPartner(id),camera=groundPracticeCamera(id,uke,width/height);
  const locations=[...groundHandTargets(id,uke).map(({point})=>point),
   ...pose(uke).flatMap(({shoulder,elbow,wrist})=>[shoulder,elbow,wrist])];
  for(const point of locations){
   const {x,y}=groundScreenPoint(point,camera,width,height);
   assert.ok(x>0&&x<width&&y>0&&y<height,id);
  }
 }
});

test('the Kesa bend control rotates each forearm around the elbow without changing its length',()=>{
 const length=v=>Math.hypot(...v);
 const {uke}=groundPartner('kesa-gatame');
 for(const [index,arm] of kesaForearms(uke).entries()){
  const upper=sub(arm.elbow,arm.shoulder),before=sub(arm.wrist,arm.elbow);
  const angle=75*Math.PI/180;
  const wrist=bendGroundArm(arm,angle,index===0),after=sub(wrist,arm.elbow);
  assert.ok(Math.abs(length(before)-length(after))<1e-8);
  assert.ok(Math.abs(dot(upper,after)/(length(upper)*length(after))-Math.cos(angle))<1e-8);
  assert.ok(wrist[1]>=.03);
 }
});

test('the Kesa behind-back preset threads the right hand under the left side with no mesh overlap',()=>{
 const id='kesa-gatame',{uke}=groundPartner(id),opponent=bodyShapes(uke),arm=kesaUnderarmPose(uke);
 const shapes=practiceGuideShapes(arm,false);
 for(const part of shapes){
  assert.ok(part.bounds[1][0]>=-1e-6,part.id+' reaches below the mat');
  for(const body of opponent)assert.equal(bodyOverlap(part,body,1e-6),null,part.id+' / '+body.id);
 }
 const point=groundHandTargets(id,uke)[1].point;
 assert.ok(Math.hypot(arm.wrist[0]-point[0],arm.wrist[2]-point[2])<.01);
 assert.ok(Math.abs(Math.hypot(...sub(arm.elbow,arm.wrist))-.31)<1e-8);
 assert.ok(Math.abs(Math.hypot(...sub(arm.shoulder,arm.elbow))-.33)<1e-8);
 const raised=Object.fromEntries(Object.entries(arm).map(([joint,[x,y,z]])=>[joint,[x,y+.14,z]]));
 const torso=opponent.filter(body=>body.id.startsWith('torso.'));
 const raisedHand=practiceGuideShapes(raised,false).filter(part=>part.id.includes('.hand.'));
 assert.ok(raisedHand.some(part=>torso.some(body=>bodyOverlap(part,body,1e-6))),
  'lifting the hand at the same screen position would intersect the back of the jacket');
});

test('the approved Kesa upper arm runs below the marked left armpit',()=>{
 const id='kesa-gatame',{uke}=groundPartner(id),arms=kesaForearms(uke),opponent=bodyShapes(uke);
 const [left,right]=arms,[,target]=groundHandTargets(id,uke);
 const upper=sub(right.elbow,right.shoulder),toSite=sub(target.point,right.shoulder);
 const fraction=(upper[0]*toSite[0]+upper[2]*toSite[2])/(upper[0]**2+upper[2]**2);
 const crossing=add(right.shoulder,mul(upper,fraction));
 assert.ok(fraction>0&&fraction<1);
 assert.ok(Math.hypot(crossing[0]-target.point[0],crossing[2]-target.point[2])<.025);
 assert.ok(crossing[1]<target.point[1]-.09);
 for(const [i,arm] of [left,right].entries())for(const part of practiceGuideShapes(arm,i===0))
  for(const body of opponent)assert.equal(bodyOverlap(part,body,1e-6),null,part.id+' / '+body.id);
});

test('Kuzure guides the right forearm behind the left neck and the left forearm under the upper sleeve',()=>{
 const id='kuzure-kesa-gatame',{uke}=groundPartner(id);
 const [left,right]=kuzureForearms(uke);
 const width=640,height=360,camera=groundPracticeCamera(id,uke,width/height);
 const project=point=>groundScreenPoint(point,camera,width,height);
 const [sleeve,neck]=groundHandTargets(id,uke).map(({point})=>project(point));
 assert.ok(sleeve.x<width/2&&neck.x>width/2);
 assert.ok(project(left.elbow).x<sleeve.x&&project(left.wrist).x>sleeve.x-4);
 assert.ok(project(right.elbow).x>neck.x&&project(right.wrist).x<neck.x);
 const chest=uke.at(0,.38,.15);
 assert.ok(Math.abs(right.shoulder[0]-chest[0])<.12&&right.shoulder[1]>chest[1]+.10,
  'the right arm approaches the neck from above the chest');
 const opponent=bodyShapes(uke);
 for(const [index,arm] of [left,right].entries())for(const part of practiceGuideShapes(arm,index===0))
  for(const body of opponent)assert.equal(bodyOverlap(part,body,1e-6),null,part.id+' / '+body.id);
});

test('Yoko keeps the right neck on the entry side and separates the thigh entry from the belt grip',()=>{
 const id='yoko-shiho-gatame',{uke}=groundPartner(id),[left,right]=yokoForearms(uke),entry=yokoEntryArm(uke);
 const width=640,height=360,camera=groundPracticeCamera(id,uke,width/height);
 const project=point=>groundScreenPoint(point,camera,width,height);
 const [neck,gap]=groundHandTargets(id,uke).map(({point})=>point);
 assert.ok(project(uke.head).x<project(uke.pelvis).x);
 assert.ok(project(neck).y>project(uke.neck).y&&project(left.wrist).y<project(uke.neck).y);
 assert.ok(Math.hypot(entry.wrist[0]-gap[0],entry.wrist[2]-gap[2])<.06);
 assert.ok(right.elbow[0]>uke.legs.left.end[0]+.05);
 assert.ok(project(yokoBeltPoint(uke)).x<project(gap).x);
 for(const [i,arm] of [left,right,entry].entries())for(const part of practiceGuideShapes(arm,i===0))
  for(const body of bodyShapes(uke))assert.equal(bodyOverlap(part,body,1e-6),null,part.id+' / '+body.id);
});

test('Tate threads the left arm behind the neck and the hands meet on the receiver’s left',()=>{
 const id='tate-shiho-gatame',{uke}=groundPartner(id),arms=tateForearms(uke);
 const opponent=bodyShapes(uke),[left,right]=arms.map((arm,i)=>practiceGuideShapes(arm,i===0));
 for(const part of [...left,...right])for(const body of opponent)
  assert.equal(bodyOverlap(part,body,1e-6),null,part.id+' / '+body.id);
 const [threaded]=arms;
 const raised={...threaded,elbow:add(threaded.elbow,[0,.08,0]),wrist:add(threaded.wrist,[0,.08,0])};
 const neck=opponent.find(part=>part.id==='neck');
 assert.ok(practiceGuideShapes(raised,true).some(part=>part.id.includes('.forearm.')&&bodyOverlap(part,neck,1e-6)));
 assert.ok(arms.every(arm=>arm.wrist[0]>uke.pelvis[0]),'the hands emerge on the left side of the receiver’s neck');
 const hands=parts=>parts.filter(part=>part.id.includes('.hand.'));
 assert.ok(hands(left).some(l=>hands(right).some(r=>bodyOverlap(l,r,-.0004))),'the two hands reach each other');
 assert.ok(left.every(l=>right.every(r=>!bodyOverlap(l,r,1e-6))),'the hands and sleeves do not penetrate each other');
});

test('tracking loss and inactive practice cannot complete or preserve a grip',()=>{
 const g=new GroundProgress('ude-garami'),f=groundFixture('ude-garami');
 for(let i=0;i<10;i++)g.update(f.points,f.hands,9/16,i*50);assert(g.hold>0);
 g.update(null,null,9/16,500);assert.equal(g.hold,0);
 for(let i=0;i<30;i++)g.update(f.points,f.hands,9/16,600+i*50,false);
 assert.equal(g.stage,0);
});

test('ude reference arms keep bone lengths and reach both grip targets',()=>{
 const d=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
 let previous;
 for(let time=0;time<=3.001;time+=.02){
  const pose=sampleGround('ude-garami',time);
  for(const arm of Object.values(pose.tori.arms)){
   assert(Math.abs(d(arm.root,arm.joint)-.33)<1e-6);
   assert(Math.abs(d(arm.joint,arm.end)-.31)<1e-6);
   assert(arm.joint[1]>.05);assert(arm.end[1]>.05);
  }
  if(previous)for(const side of ['left','right']){
   assert(d(pose.tori.arms[side].end,previous.tori.arms[side].end)<.04);
   assert(d(pose.tori.arms[side].joint,previous.tori.arms[side].joint)<.04,'elbow cannot jump to the opposite bend');
  }
  previous=pose;
 }
 const pose=sampleGround('ude-garami',2);
 assert(d(pose.tori.arms.left.end,pose.gripTargets.ownGrip)<.001);
 assert(Math.abs(d(pose.tori.arms.left.end,pose.gripTargets.ownForearm)-.080)<1e-6,'palm sits outside the held forearm');
 assert(Math.abs(d(pose.tori.arms.right.end,pose.gripTargets.wristSite)-.080)<1e-6);
});

test('mounted ude hands descend from above with a head-facing shoulder frame',()=>{
 const start=sampleGround('ude-garami',0),grip=sampleGround('ude-garami',1),under=sampleGround('ude-garami',1.35);
 for(let time=0;time<=3;time+=.02){
  const {tori}=sampleGround('ude-garami',time),r=tori.arms.right,l=tori.arms.left;
  assert(r.root[1]>=.45&&l.root[1]>=.45,'shoulders above the supine chest while leaning into the connection');
  assert(Math.abs(Math.hypot(...r.root.map((v,i)=>v-l.root[i]))-.41)<1e-6,'rigid shoulder width while leaning toward the right arm');
  assert(Math.abs(r.root[1]-l.root[1])<1e-6);
  assert(r.reachError<1e-6&&l.reachError<1e-6,'no hidden reach clamping');
 }
 assert(start.tori.arms.right.end[1]>.6);
 assert(start.tori.arms.left.end[0]<start.uke.arms.right.joint[0]-.1,'left hand waits outside the elbow before threading');
 assert(grip.tori.arms.right.end[1]<start.tori.arms.right.end[1]-.13);
 assert.equal(grip.grips.right.held,1);assert.equal(grip.grips.left.held,0);
 assert(under.tori.arms.left.end[1]<under.uke.arms.right.joint[1]-.1);
});

test('final lever raises the left elbow and uke elbow while preserving the pinned wrist and connected grip',()=>{
 const start=sampleGround('ude-garami',2),end=sampleGround('ude-garami',3),d=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
 assert(end.tori.arms.left.joint[1]>start.tori.arms.left.joint[1]+.05);
 // With an upright forearm and pinned wrist, uke's elbow follows an arc
 // around the shoulder-wrist axis rather than a vertical translation.
 assert(end.uke.arms.right.joint[1]>start.uke.arms.right.joint[1]);
 assert(d(end.uke.arms.right.joint,start.uke.arms.right.joint)>.05);
 for(let t=2;t<=3.001;t+=.01){
  const p=sampleGround('ude-garami',t),a=p.uke.arms.right;
  assert(d(a.end,start.uke.arms.right.end)<1e-8);
  assert(Math.abs(d(p.tori.arms.right.end,p.gripTargets.wristSite)-.080)<1e-8);
  assert(Math.abs(d(a.root,a.joint)-.33)<1e-8);
  assert(Math.abs(d(a.joint,a.end)-.31)<1e-8);
  assert(d(p.tori.arms.left.end,p.gripTargets.ownGrip)<1e-8);
  assert.equal(p.grips.left.held,1);assert.equal(p.grips.right.held,1);
 }
});
