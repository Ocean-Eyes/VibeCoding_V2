import {graspCenter} from './collar-interaction.js';
import {add,body,BONE_LENGTHS,cross,dot,mul,sub,unit} from './throw-motion.js';

const partnerPoses={
 'kesa-gatame':{x:0,feet:.73,wideArm:true,trousers:true,frame:[2.60,3.2]},
 'kuzure-kesa-gatame':{x:.49,feet:.77,wideArm:true,frame:[2.53,3.2]},
 'yoko-shiho-gatame':{x:.49,feet:.78,yaw:-Math.PI/2,frame:[2.4,3.1]},
 'tate-shiho-gatame':{x:-.49,feet:.97,headwardArms:true,frame:[2.46,2.85]},
};

export function groundPartner(id){
 const {x,feet,headwardArms,wideArm,trousers}=partnerPoses[id];
 const uke=body({p:[x,.151,.08],yaw:0,lean:-Math.PI/2,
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
 uke.trousers=trousers;
 return {id,ground:true,resting:true,time:0,uke};
}

const rightUpperSleeve=uke=>{
 const {root,joint}=uke.arms.right;
 return add(root,mul(sub(joint,root),.53));
};
const leftArmpit=uke=>[uke.at(-.24,.395,.006),'상대 왼쪽 겨드랑이','Opponent’s left armpit'];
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
  [uke.at(-.10,.555),'상대 왼쪽 목','Left side of the opponent’s neck'],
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

export const GROUND_HAND_HOLD=1.2;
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

export function groundScreenHand(hand,width,height,mirrored=true){
 if(hand?.length!==21||hand.some(p=>!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)))return null;
 return hand.map(p=>({x:(mirrored?1-p.x:p.x)*width,y:p.y*height}));
}

export function groundHandMatch(hands,targets,radius){
 return targets.map((target,i)=>{
  const center=hands[i]?graspCenter(hands[i]):null;
  return {center,matched:!!center&&Math.hypot(center.x-target.x,center.y-target.y)<=radius};
 });
}

export function kesaForearms(uke){
 const leftSleeve=rightUpperSleeve(uke),[armpit]=leftArmpit(uke);
 return [
  {shoulder:uke.at(.78,.33),elbow:uke.at(.50,.22),wrist:leftSleeve},
  {shoulder:uke.at(.34,.13),elbow:uke.at(.10,.34),wrist:uke.at(-.34,.41),through:armpit},
 ];
}

export function groundScreenArms(points,width,height,mirrored){
 const project=index=>{
  const p=points?.[index];
  if(!p||(p.visibility??1)<.55||!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.x>1||p.y<0||p.y>1)return null;
  return {x:(mirrored?1-p.x:p.x)*width,y:p.y*height};
 };
 return [0,1].map(i=>{
  const elbow=project(13+i),wrist=project(15+i);
  return elbow&&wrist?{shoulder:project(11+i),elbow,wrist}:null;
 });
}

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

export function groundArmMatch(arms,guides,radius){
 return guides.map((guide,i)=>{
  const arm=arms[i],center=arm?.wrist??null;
  if(!arm)return {center,matched:false};
  const {elbow,wrist}=arm;
  const dx=guide.wrist.x-guide.elbow.x,dy=guide.wrist.y-guide.elbow.y;
  const length=Math.hypot(dx,dy);
  const along=(a,b)=>((a.x-b.x)*dx+(a.y-b.y)*dy)/length;
  const reach=along(wrist,elbow);
  let matched=reach>=length*.55&&reach>=distance(wrist,elbow)*.72&&
   distance(elbow,guide.elbow)<=radius*1.6&&distance(wrist,guide.wrist)<=radius;
  if(matched&&guide.through){
   // The forearm must span the armpit in the guide view.
   const progress=along(guide.through,elbow)/reach;
   const crossing={x:elbow.x+(wrist.x-elbow.x)*progress,y:elbow.y+(wrist.y-elbow.y)*progress};
   matched=progress>=0&&progress<=1&&distance(crossing,guide.through)<=radius*.7;
  }
  return {center,matched};
 });
}
