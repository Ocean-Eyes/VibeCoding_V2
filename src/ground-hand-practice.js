import {add,body,BONE_LENGTHS,cross,dot,mul,sub,unit} from './throw-motion.js';

const partnerPoses={
 'kesa-gatame':{x:.49,feet:.77,wideArm:true,lean:-1.36,frame:[2.53,3.2]},
 'kuzure-kesa-gatame':{x:.49,feet:.77,wideArm:true,lean:-1.36,frame:[2.53,3.2]},
 'yoko-shiho-gatame':{x:.49,feet:.78,lean:-1.36,yaw:-Math.PI/2,frame:[2.4,3.1]},
 'tate-shiho-gatame':{x:-.49,feet:.97,lean:-1.36,headwardArms:true,frame:[2.46,2.85]},
};

export function groundPartner(id){
 const {x,feet,headwardArms,wideArm,lean=-Math.PI/2}=partnerPoses[id];
 const uke=body({p:[x,.151,.08],yaw:0,lean,
  l:[x+.18,.065,feet],r:[x-.18,.065,feet]});
 const {upperArm,forearm}=BONE_LENGTHS;
 for(const [side,direction] of [['left',-1],['right',1]]){
  const root=uke.shoulders[side];
  let upper=[-direction*.16,-.029,.287],lower=[direction*.08,-.034,.297];
  if(headwardArms){
   upper=[-direction*.85,-.14,-.49];
   lower=[direction*.23,-.13,-.96];
  }else if(wideArm&&side==='left'){
   upper=[.96,-.235,-.09];
   lower=[.63,-.10,-.77];
  }
  const joint=add(root,mul(unit(upper),upperArm));
  const end=add(joint,mul(unit(lower),forearm));
  uke.arms[side]={root,joint,end};
 }
 return {id,ground:true,resting:true,time:0,uke};
}

const rightUpperSleeve=uke=>{
 const {root,joint}=uke.arms.right;
 return add(root,mul(sub(joint,root),.53));
};
const leftArmpit=uke=>[uke.at(-.24,.395,.006),'상대 왼쪽 겨드랑이','Opponent’s left armpit'];
const leftNeck=uke=>[uke.at(-.10,.555),'상대 왼쪽 목','Left side of the opponent’s neck'];
const rightNeck=uke=>[uke.at(.10,.555),'상대 오른쪽 목','Right side of the opponent’s neck'];

function betweenThighs(uke){
 const {left,right}=uke.legs;
 const hips=mul(add(left.root,right.root),.5);
 const knees=mul(add(left.joint,right.joint),.5);
 return add(hips,mul(sub(knees,hips),.6));
}

// Both target points are on the receiver. The indices always identify the
// practitioner's left and right hands, independently of the camera angle.
const sites={
 'kesa-gatame':uke=>[
  [rightUpperSleeve(uke),'상대 오른쪽 위팔 소매','Opponent’s right upper sleeve'],
  leftArmpit(uke),
 ],
 'kuzure-kesa-gatame':uke=>[
  [rightUpperSleeve(uke),'상대 오른쪽 소매','Opponent’s right sleeve'],
  leftNeck(uke),
 ],
 'yoko-shiho-gatame':uke=>[
  rightNeck(uke),
  [betweenThighs(uke),'상대 허벅지 사이','Between the opponent’s thighs'],
 ],
 'tate-shiho-gatame':uke=>[
  rightNeck(uke),
  leftArmpit(uke),
 ],
};

export function groundHandTargets(id,uke){
 return sites[id](uke).map(([point,ko,en])=>({point,ko,en}));
}

export function groundPracticeCamera(id,uke,aspect){
 const {yaw=0,frame:[height,width]}=partnerPoses[id];
 return {yaw,pitch:Math.PI/2,center:uke.at(0,.29),extent:Math.max(height,width/aspect)};
}

export function groundScreenPoint(point,camera,width,height){
 const {yaw,pitch,center,extent}=camera;
 const right=[Math.cos(yaw),0,-Math.sin(yaw)];
 const depth=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
 const up=cross(depth,right),delta=sub(point,center),scale=height/extent;
 return {x:width/2+dot(delta,right)*scale,y:height/2-dot(delta,up)*scale};
}

export function kesaForearms(uke){
 const point=(x,y,z)=>[uke.pelvis[0]+x,y,z];
 const elbow=point(.192,.065,-.42),wrist=point(-.115,.062,-.375);
 return [
  {shoulder:point(-.71,.35,-.07),elbow:point(-.561,.18,-.31),wrist:point(-.288,.078,-.209),palmLift:.62},
  {shoulder:point(.29,.15,-.12),elbow,wrist},
 ];
}

export function kesaUnderarmPose(uke){
 const [armpit]=leftArmpit(uke);
 const wrist=[armpit[0]+.004,.043,armpit[2]+.003];
 const elbowHeight=.058,vertical=elbowHeight-wrist[1],inward=.43;
 const reach=Math.sqrt(BONE_LENGTHS.forearm**2-vertical**2);
 const elbow=[wrist[0]+reach*inward,elbowHeight,wrist[2]+reach*Math.sqrt(1-inward**2)];
 const shoulder=add(elbow,mul(unit([.36,.74,.61]),BONE_LENGTHS.upperArm));
 return {shoulder,elbow,wrist};
}

export function kuzureForearms(uke){
 const point=(x,y,z)=>[uke.pelvis[0]+x,y,z];
 return [
  {shoulder:point(-.659824,.329857,-.144169),elbow:point(-.497605,.166564,-.452575),wrist:point(-.298083,.064605,-.184415),palmLift:.930086},
  {shoulder:point(.074769,.508388,-.337245),elbow:point(.292840,.279594,-.567271),wrist:point(.007028,.166122,-.482499),palmLift:.57938,curl:true},
 ];
}

export function yokoForearms(uke){
 const point=(x,y,z)=>[uke.pelvis[0]+x,y,z];
 return [
  {shoulder:point(-.226323,.077149,-.061028),elbow:point(-.273928,.052393,-.457735),wrist:point(.075256,.035,-.493125),palmLift:.456546,curl:true},
  {shoulder:point(.068323,.059581,.320763),elbow:point(.461998,.187539,.364767),wrist:point(.236265,.331136,.106147),palmLift:-.166909,curl:true},
 ];
}

export function yokoEntryArm(uke){
 const point=(x,y,z)=>[uke.pelvis[0]+x,y,z];
 return {shoulder:yokoForearms(uke)[1].shoulder,elbow:point(0,.21,.65),wrist:point(0,.30,.364)};
}

export const yokoBeltPoint=uke=>uke.at(-.145,.065,.145);

export function tateForearms(uke){
 const point=(x,y,z)=>[uke.pelvis[0]+x,y,z];
 return [
  {shoulder:point(-.212582,.401395,-.585158),elbow:point(-.172056,.056207,-.503044),wrist:point(.103215,.169373,-.478352),palmLift:.939887,palmTurn:-.505950,curl:true},
  {shoulder:point(.275822,.426866,-.415249),elbow:point(.378134,.114157,-.164136),wrist:point(.200128,.134578,-.491638),palmLift:.914397,palmTurn:.174725,curl:true},
 ];
}
