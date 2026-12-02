import {add,body,BONE_LENGTHS,cross,dot,limb,mul,sub,unit} from '../src/throw-motion.js';
import {horizontalForward} from '../src/throw-body.js';
import {actorFloor} from '../src/throw-render.js';

export const SIDES=['left','right'];
export const ACTORS=['tori','uke'];
export const JOINTS=['pelvis','leftWrist','rightWrist','leftElbow','rightElbow','leftAnkle','rightAnkle','leftKnee','rightKnee'];
export const EDIT_POINTS=['pelvis','chest',...JOINTS.slice(1)];
export const EASINGS=['smooth','linear','hold'];
const ANGLES=['yaw','lean','sideLean','roll'];
const ZERO_ROTATION=Object.freeze([0,0,0]);
const NEUTRAL_FEET=Object.freeze([0,0]);
const COORDINATE_LIMIT=8;
export const MAX_DURATION=120;
export const snapTime=time=>Math.round(time*100)/100;
const clamp=(value,lo,hi)=>Math.max(lo,Math.min(hi,value));
const mix=(a,b,t)=>a+(b-a)*t;
const mixPoint=(a,b,t)=>a.map((n,i)=>mix(n,b[i],t));
const angleBetween=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;

function standingActor(x){
 return {yaw:0,lean:0,sideLean:0,roll:0,rotation:ZERO_ROTATION,footPitch:NEUTRAL_FEET,joints:{
  pelvis:[x,.88,0],leftWrist:[x+.35,.91,.16],rightWrist:[x-.35,.91,.16],
  leftElbow:[x+.49,1.04,-.06],rightElbow:[x-.49,1.04,-.06],
  leftAnkle:[x+.21,.065,.06],rightAnkle:[x-.21,.065,-.06],
  leftKnee:[x+.23,.50,.39],rightKnee:[x-.23,.50,.33],
 }};
}

export function createMotion(){
 const gold=standingActor(-.60);
 const tori=applyPosePreset({...gold,rotation:[Math.PI/2,0,0]},'kneel');
 const uke=lieOnBack(standingActor(.60));
 return {version:1,duration:3,frames:[{time:0,actors:{tori,uke}}]};
}

export function setKey(motion,time,actors,easing){
 const keyTime=clamp(snapTime(time),0,motion.duration);
 const curve=easing??motion.frames.find(key=>key.time===keyTime)?.easing;
 const frames=motion.frames.filter(key=>key.time!==keyTime);
 frames.push({time:keyTime,actors,...(curve?{easing:curve}:{})});
 frames.sort((a,b)=>a.time-b.time);
 return {...motion,frames};
}

function sampleFrames(frames,time,property='actors'){
 const next=frames.findIndex(key=>key.time>time);
 if(next===0)return frames[0][property];
 if(next<0)return frames.at(-1)[property];
 const a=frames[next-1],b=frames[next];
 if(time===a.time)return a[property];
 const raw=(time-a.time)/(b.time-a.time);
 const step=a.easing==='linear'?raw:a.easing==='hold'?0:raw*raw*(3-2*raw);
 return Object.fromEntries(ACTORS.map(who=>{
  const from=a[property][who],to=b[property][who];
  if(from===to)return [who,from];
  return [who,{
   ...Object.fromEntries(ANGLES.map(field=>[field,angleBetween(from[field],to[field],step)])),
   rotation:from.rotation.map((angle,i)=>angleBetween(angle,to.rotation[i],step)),
   footPitch:from.footPitch.map((angle,i)=>angleBetween(angle,to.footPitch[i],step)),
   joints:Object.fromEntries(JOINTS.map(name=>[name,mixPoint(from.joints[name],to.joints[name],step)])),
  }];
 }));
}

export function sampleMotion(motion,time,{correction=true,weight=motion.correction?.weight??1}={}){
 const base=sampleFrames(motion.frames,time),adjustment=motion.correction?.frames;
 if(!correction||!weight||!adjustment?.length)return base;
 const first=adjustment[0].time;
 if(time<first){
  const start=motion.frames.findLast(key=>key.time<first)?.time??0;
  if(time<=start)return base;
  const progress=(time-start)/(first-start);
  weight*=progress*progress*(3-2*progress);
 }
 const authored=sampleFrames(adjustment,time),reference=sampleFrames(adjustment,time,'reference');
 const offsetAngle=(value,original,edited)=>value+angleBetween(original,edited,weight)-original;
 return Object.fromEntries(ACTORS.map(who=>{
  const current=base[who],original=reference[who],updated=authored[who];
  return [who,{
   ...Object.fromEntries(ANGLES.map(name=>[name,offsetAngle(current[name],original[name],updated[name])])),
   rotation:current.rotation.map((value,i)=>offsetAngle(value,original.rotation[i],updated.rotation[i])),
   footPitch:current.footPitch.map((value,i)=>offsetAngle(value,original.footPitch[i],updated.footPitch[i])),
   joints:Object.fromEntries(JOINTS.map(name=>[name,current.joints[name].map((value,i)=>
    clamp(value+(updated.joints[name][i]-original.joints[name][i])*weight,-COORDINATE_LIMIT,COORDINATE_LIMIT))])),
  }];
 }));
}

export function setCorrectionKey(motion,time,actors){
 const correction=motion.correction??{weight:1,frames:[]};
 const keyTime=clamp(snapTime(time),0,motion.duration);
 const reference=sampleFrames(motion.frames,keyTime);
 const easing=correction.frames.find(frame=>frame.time===keyTime)?.easing;
 const frames=correction.frames.filter(frame=>frame.time!==keyTime);
 frames.push({time:keyTime,actors,reference,...(easing?{easing}:{})});
 frames.sort((a,b)=>a.time-b.time);
 return {...motion,correction:{...correction,frames}};
}

export function movePoint(pose,name,target){
 if(name==='pelvis')return translateActor(pose,sub(target,pose.joints.pelvis));
 const point=target.map(value=>clamp(value,-COORDINATE_LIMIT,COORDINATE_LIMIT));
 return {...pose,joints:{...pose.joints,[name]:point}};
}

export function translateActor(pose,delta){
 const points=Object.values(pose.joints);
 const offset=delta.map((value,axis)=>{
  const coordinates=points.map(point=>point[axis]);
  return clamp(value,-COORDINATE_LIMIT-Math.min(...coordinates),COORDINATE_LIMIT-Math.max(...coordinates));
 });
 return {...pose,joints:Object.fromEntries(JOINTS.map(name=>[name,add(pose.joints[name],offset)]))};
}

// World yaw, then pitch and roll about the rotated local axes.
function rotationBasis([yaw,pitch,roll]){
 const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),cr=Math.cos(roll),sr=Math.sin(roll);
 return [
  [cy*cr+sy*sp*sr,cp*sr,-sy*cr+cy*sp*sr],
  [-cy*sr+sy*sp*cr,cp*cr,sy*sr+cy*sp*cr],
  [sy*cp,-sp,cy*cp],
 ];
}

const transform=(point,basis)=>basis.reduce((out,axis,i)=>add(out,mul(axis,point[i])),[0,0,0]);

export function targetPoint(pose,name){
 if(name==='chest')return solveActor(pose).at(0,.36);
 const {pelvis}=pose.joints;
 return add(pelvis,transform(sub(pose.joints[name],pelvis),rotationBasis(pose.rotation)));
}

export function moveTarget(pose,name,target){
 if(name==='pelvis')return movePoint(pose,name,target);
 const {pelvis}=pose.joints;
 const delta=sub(target,pelvis);
 return movePoint(pose,name,add(pelvis,rotationBasis(pose.rotation).map(axis=>dot(delta,axis))));
}

export function moveTorso(pose,target){
 const delta=sub(target,pose.joints.pelvis);
 const local=rotationBasis(pose.rotation).map(axis=>dot(delta,axis));
 const forward=horizontalForward(pose.yaw);
 const front=dot(local,forward),side=dot(local,cross(forward,[0,1,0]));
 if(Math.hypot(...local)<.001)return pose;
 const lean=Math.atan2(front,local[1]);
 const sideLean=Math.atan2(side,Math.hypot(front,local[1]));
 return {...pose,lean:clamp(lean,-1.4,1.4),sideLean:clamp(sideLean,-.9,.9)};
}

export function reachWithTorso(pose,name,target){
 const delta=sub(target,targetPoint(pose,name));
 const chest=targetPoint(pose,'chest');
 const guided=moveTorso(pose,add(chest,mul(delta,.40)));
 // Turning about the pelvis preserves the current leg and foot positions.
 return moveTarget(guided,name,target);
}

export function movePelvis(pose,target,plantFeet){
 if(!plantFeet)return movePoint(pose,'pelvis',target);
 const anchors=SIDES.flatMap(side=>[side+'Ankle',side+'Knee']).map(name=>[name,targetPoint(pose,name)]);
 const start=pose.joints.pelvis;
 const initial=Object.values(solveActor(pose).legs);
 const candidate=fraction=>{
  const shifted=movePoint(pose,'pelvis',mixPoint(start,target,fraction));
  return anchors.reduce((next,[name,point])=>moveTarget(next,name,point),shifted);
 };
 const reachable=next=>Object.values(solveActor(next).legs).every((leg,i)=>
  leg.reachError<=initial[i].reachError+1e-6&&leg.joint[1]>=Math.min(.078,initial[i].joint[1])-.002);
 const destination=candidate(1);
 if(reachable(destination))return destination;
 let low=0,high=1;
 for(let i=0;i<20;i++){
  const mid=(low+high)/2;
  if(reachable(candidate(mid)))low=mid;
  else high=mid;
 }
 return candidate(low);
}

function solveLimb(root,target,pole,upper,lower,maxFlex,fallback,solve){
 const reach=sub(target,root);
 const direction=Math.hypot(...reach)>1e-6?unit(reach):unit(fallback);
 const minimum=Math.sqrt(upper**2+lower**2+2*upper*lower*Math.cos(maxFlex));
 const length=clamp(Math.hypot(...reach),minimum,upper+lower-.003);
 const adjusted=add(root,mul(direction,length));
 let bend=sub(pole,root);
 if(Math.hypot(...cross(direction,bend))<.001)bend=fallback;
 if(Math.hypot(...cross(direction,bend))<.001)bend=Math.abs(direction[1])<.9?[0,1,0]:[0,0,1];
 const solved=solve(root,adjusted,upper,lower,bend);
 return {...solved,reachError:Math.hypot(...sub(target,solved.end))};
}

export function solveActor(pose,solve=limb){
 const {joints,yaw,lean,sideLean,roll}=pose;
 const base=body({p:joints.pelvis,yaw,lean,l:joints.leftAnkle,r:joints.rightAnkle});
 const sideCos=Math.cos(sideLean),sideSin=Math.sin(sideLean);
 const up=add(mul(base.up,sideCos),mul(base.right,sideSin));
 const levelRight=sub(mul(base.right,sideCos),mul(base.up,sideSin));
 const cosine=Math.cos(roll),sine=Math.sin(roll);
 const right=add(mul(levelRight,cosine),mul(base.forward,sine));
 const forward=sub(mul(base.forward,cosine),mul(levelRight,sine));
 const at=(x,y,z=0)=>add(base.pelvis,add(mul(right,x),add(mul(up,y),mul(forward,z))));
 const rig={...base,right,up,forward,at,head:at(0,.70),neck:at(0,.57),shoulders:{left:at(-.205,.49),right:at(.205,.49)},arms:{},trousers:true};
 const rotation=rotationBasis(pose.rotation);
 const vector=value=>transform(value,rotation);
 const point=value=>add(rig.pelvis,vector(sub(value,rig.pelvis)));
 const rotateLimb=limb=>({...limb,root:point(limb.root),joint:point(limb.joint),end:point(limb.end)});
 const feetForward=horizontalForward(yaw),feetUp=[0,1,0];
 const feetRight=cross(feetForward,feetUp);
 const shoulders={};
 for(const [i,side] of SIDES.entries()){
  const sideDirection=mul(right,side==='left'?-1:1);
  const {upperArm,forearm,thigh,shin}=BONE_LENGTHS;
  const shoulder=rig.shoulders[side];
  shoulders[side]=point(shoulder);
  rig.arms[side]=rotateLimb(solveLimb(shoulder,joints[side+'Wrist'],joints[side+'Elbow'],upperArm,forearm,Math.PI*150/180,sideDirection,solve));
  const leg=solveLimb(base.legs[side].root,joints[side+'Ankle'],joints[side+'Knee'],thigh,shin,Math.PI*145/180,feetForward,solve);
  const c=Math.cos(pose.footPitch[i]),s=Math.sin(pose.footPitch[i]);
  const footBasis=[feetRight,add(mul(feetUp,c),mul(feetForward,s)),sub(mul(feetForward,c),mul(feetUp,s))].map(vector);
  rig.legs[side]={...rotateLimb(leg),footBasis};
 }
 return {...rig,right:vector(right),up:vector(rig.up),forward:vector(forward),at:(...args)=>point(at(...args)),head:point(rig.head),neck:point(rig.neck),shoulders};
}

export function fitToMat(pose){
 const floor=actorFloor(solveActor(pose));
 return movePoint(pose,'pelvis',add(pose.joints.pelvis,[0,.002-floor,0]));
}

export function lieOnBack(pose){
 const [x,,z]=pose.joints.pelvis;
 const resting={yaw:0,lean:0,sideLean:0,roll:0,rotation:[pose.rotation[0],-Math.PI/2,0],footPitch:NEUTRAL_FEET,joints:{
  pelvis:[x,.88,z],leftWrist:[x+.34,.81,z+.075],rightWrist:[x-.34,.81,z+.075],
  leftElbow:[x+.40,1.03,z+.012],rightElbow:[x-.40,1.03,z+.012],
  leftAnkle:[x+.17,.029,z+.038],rightAnkle:[x-.17,.035,z+.038],
  leftKnee:[x+.15,.46,z+.16],rightKnee:[x-.15,.46,z+.16],
 }};
 return fitToMat(resting);
}

export function applyPosePreset(pose,preset){
 if(preset==='back')return lieOnBack(pose);
 const [x,,z]=pose.joints.pelvis;
 const standing={...standingActor(x),rotation:[pose.rotation[0],0,0]};
 if(preset==='stand')return fitToMat(movePoint(standing,'pelvis',[x,.88,z]));
 const both=preset==='kneel';
 const seated=preset==='sit';
 const height=seated?.199:both?.395:.50;
 const crouched=movePoint(standing,'pelvis',[x,height,z]);
 const joints={...crouched.joints},footPitch=[0,0];
 for(const [i,side] of SIDES.entries()){
  const footX=x+(i===0?.135:-.135);
  const kneeDown=both||preset===side;
  if(seated){
   joints[side+'Knee']=[footX,.46,z+.40];
   joints[side+'Ankle']=[footX,.065,z+.68];
   continue;
  }
  const kneeY=kneeDown?.086:height-.072;
  const kneeZ=z+Math.sqrt(BONE_LENGTHS.thigh**2-(height-kneeY)**2);
  const ankleY=.065;
  const shinZ=Math.sqrt(BONE_LENGTHS.shin**2-(kneeY-ankleY)**2);
  joints[side+'Knee']=[footX,kneeY,kneeZ];
  joints[side+'Ankle']=[footX,ankleY,kneeZ+(kneeDown?-shinZ:shinZ)];
  if(kneeDown)footPitch[i]=Math.PI*154/180;
 }
 return fitToMat({...crouched,joints,footPitch});
}

export function solvedPoints(rig){
 const points={pelvis:rig.pelvis};
 for(const side of SIDES){
  const arm=rig.arms[side],leg=rig.legs[side];
  points[side+'Wrist']=arm.end;
  points[side+'Elbow']=arm.joint;
  points[side+'Ankle']=leg.end;
  points[side+'Knee']=leg.joint;
 }
 return points;
}

function mirrorActor(pose){
 const joints=Object.fromEntries(JOINTS.map(name=>{
  const source=name.startsWith('left')?'right'+name.slice(4):name.startsWith('right')?'left'+name.slice(5):name;
  const [x,y,z]=pose.joints[source];
  return [name,[-x,y,z]];
 }));
 const [yaw,pitch,roll]=pose.rotation;
 return {yaw:-pose.yaw,lean:pose.lean,sideLean:-pose.sideLean,roll:-pose.roll,rotation:[-yaw,pitch,-roll],footPitch:[...pose.footPitch].reverse(),joints};
}

export function mirrorMotion(motion){
 const mirrorActors=actors=>Object.fromEntries(ACTORS.map(who=>[who,mirrorActor(actors[who])]));
 const frames=motion.frames.map(frame=>({...frame,actors:mirrorActors(frame.actors)}));
 if(!motion.correction)return {...motion,frames};
 const correction={...motion.correction,frames:motion.correction.frames.map(frame=>({...frame,
  actors:mirrorActors(frame.actors),reference:mirrorActors(frame.reference),
 }))};
 return {...motion,frames,correction};
}

export function parseMotion(text){
 return validateMotion(JSON.parse(text));
}

export function validateMotion(motion){
 if(motion?.version!==1||!Number.isFinite(motion.duration)||motion.duration<.1||motion.duration>MAX_DURATION||snapTime(motion.duration)!==motion.duration||!Array.isArray(motion.frames)||!motion.frames.length||motion.frames.length>1000)throw Error('지원하는 포즈 JSON 형식이 아닙니다.');
 function readActors(actors){
  return Object.fromEntries(ACTORS.map(who=>{
   const pose=actors?.[who];
   if(!pose)throw Error('캐릭터 자세가 없습니다.');
   const angles={yaw:pose.yaw,lean:pose.lean,sideLean:pose.sideLean===undefined?0:pose.sideLean,roll:pose.roll};
   if(Object.values(angles).some(angle=>!Number.isFinite(angle)||Math.abs(angle)>Math.PI*4))throw Error('몸통 각도가 올바르지 않습니다.');
   const rotation=pose.rotation===undefined?ZERO_ROTATION:pose.rotation;
   if(!Array.isArray(rotation)||rotation.length!==3||rotation.some(angle=>!Number.isFinite(angle)||Math.abs(angle)>Math.PI*4))throw Error('몸 전체 회전값이 올바르지 않습니다.');
   const footPitch=pose.footPitch===undefined?NEUTRAL_FEET:pose.footPitch;
   if(!Array.isArray(footPitch)||footPitch.length!==2||footPitch.some(angle=>!Number.isFinite(angle)||Math.abs(angle)>Math.PI*4))throw Error('발 각도가 올바르지 않습니다.');
   const joints=Object.fromEntries(JOINTS.map(name=>{
    const point=pose.joints?.[name];
    if(!Array.isArray(point)||point.length!==3||point.some(value=>!Number.isFinite(value)||Math.abs(value)>COORDINATE_LIMIT))throw Error('관절 좌표가 올바르지 않습니다.');
    return [name,[...point]];
   }));
   return [who,{...angles,rotation:[...rotation],footPitch:[...footPitch],joints}];
  }));
 }
 function readFrames(frames,correction=false){
  let previous=-1;
  return frames.map(frame=>{
   if(!Number.isFinite(frame?.time)||frame.time<0||frame.time<=previous||frame.time>motion.duration||snapTime(frame.time)!==frame.time)throw Error('키프레임 시간이 올바르지 않습니다.');
   if(frame.easing!==undefined&&!EASINGS.includes(frame.easing))throw Error('보간 방식이 올바르지 않습니다.');
   previous=frame.time;
   return {time:frame.time,actors:readActors(frame.actors),...(frame.easing?{easing:frame.easing}:{}),
    ...(correction?{reference:readActors(frame.reference)}:{})};
  });
 }
 const result={version:1,duration:motion.duration,frames:readFrames(motion.frames)};
 if(motion.correction!==undefined){
  const layer=motion.correction;
  if(!layer||!Number.isFinite(layer.weight)||layer.weight<0||layer.weight>1||!Array.isArray(layer.frames)||layer.frames.length>1000)throw Error('보정 레이어가 올바르지 않습니다.');
  result.correction={weight:layer.weight,frames:readFrames(layer.frames,true)};
 }
 return result;
}

export function editorCamera(yaw,pitch,aspect){
 const depth=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
 const right=[Math.cos(yaw),0,-Math.sin(yaw)];
 return {right,up:cross(depth,right),center:[0,.88,0],extent:Math.max(2.65,3.25/aspect),yaw,pitch,gold:true};
}

export function projectPoint(point,camera,width,height){
 const relative=sub(point,camera.center),scale=height/camera.extent;
 return [width/2+dot(relative,camera.right)*scale,height/2-dot(relative,camera.up)*scale];
}
