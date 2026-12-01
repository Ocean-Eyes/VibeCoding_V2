import {add,body,BONE_LENGTHS,limb,mul,sub,unit} from './throw-motion.js';

export const POSITION_DURATION=4;
export const POSITION_VIEWS={
 angle:{yaw:.48,pitch:.73},
 top:{yaw:0,pitch:Math.PI/2},
 side:{yaw:-.44,pitch:.30},
};

const STARTS={
 'juji-gatame':{pelvis:[.84,.13,-.27],yaw:Math.PI/2,feet:[[.28,.065,-.04],[.18,.065,-.55]]},
 'kuzure-kesa-gatame':{pelvis:[.44,.13,-.32],yaw:2.13,feet:[[.16,.065,.07],[.64,.065,-.91]],leanRange:.32},
 'yoko-shiho-gatame':{pelvis:[.52,.46,-.12],yaw:Math.PI/2},
 'tate-shiho-gatame':{pelvis:[-.49,.46,1.53],yaw:Math.PI},
};

export function positionCamera(id,view,aspect){
 if(id==='tate-shiho-gatame')return {...POSITION_VIEWS[view],center:[-.49,.25,.53],extent:Math.max(3.15,3.15/aspect),gold:true};
 return {...POSITION_VIEWS[view],center:[.06,.24,.04],extent:Math.max(2.4,3.1/aspect),gold:true};
}

export function sampleGroundPosition(id,seconds){
 const time=Math.max(0,Math.min(POSITION_DURATION,seconds));
 const shift=(1-Math.cos(2*Math.PI*time/POSITION_DURATION))/2;
 const {thigh,shin,upperArm,forearm}=BONE_LENGTHS;
 const {pelvis,yaw,feet,leanRange=.17}=STARTS[id];
 const lean=.06+leanRange*shift;
 const hip=feet?[pelvis[0],.12*Math.cos(lean)+.15*Math.sin(lean)+.002,pelvis[2]]:pelvis;
 const uke=body({p:[-.49,.151,.08],yaw:0,lean:-Math.PI/2,
  l:[-.31,.065,.93],r:[-.67,.065,.93]});
 const tori=body({p:hip,yaw,lean,l:feet?.[0]??hip,r:feet?.[1]??hip});
 const forward=[-Math.sin(yaw),0,Math.cos(yaw)];
 const kneeDrop=pelvis[1]-.085;
 const kneeReach=Math.sqrt(thigh**2-kneeDrop**2-.13**2);

 for(const [side,direction] of [['left',-1],['right',1]]){
  // The resting athlete's elbows bend in the plane of the mat.
  const root=uke.shoulders[side];
  const joint=add(root,mul(unit([-direction*.16,-.029,.287]),upperArm));
  const end=add(joint,mul(unit([direction*.08,-.034,.297]),forearm));
  uke.arms[side]={root,joint,end,reachError:0};

  // The seated and kneeling poses each retain their own mat support.
  const leg=tori.legs[side];
  if(feet)tori.legs[side]=limb(leg.root,leg.end,thigh,shin,[0,1,0]);
  else{
   const joint=add(leg.root,add([0,-kneeDrop,0],add(mul(forward,kneeReach),mul(tori.right,direction*.13))));
   const end=add(joint,add([0,-.02,0],mul(forward,-Math.sqrt(shin**2-.02**2))));
   tori.legs[side]={root:leg.root,joint,end,reachError:0};
  }
  const supportedLeg=tori.legs[side];
  const thighPoint=add(supportedLeg.root,mul(sub(supportedLeg.joint,supportedLeg.root),.74));
  const wristHeight=feet ? .10 : .22;
  const wristReach=(feet ? .075 : .04)+.015*shift;
  const wrist=add(thighPoint,add([0,wristHeight,0],add(mul(forward,wristReach),mul(tori.right,direction*.035))));
  const elbowPole=add([0,-.85,0],add(mul(forward,-.78),mul(tori.right,direction*.50)));
  tori.arms[side]=limb(tori.shoulders[side],wrist,upperArm,forearm,elbowPole);
 }

 if(id==='kuzure-kesa-gatame'){
  const sleeve=uke.arms.left;
  const contact=add(add(sleeve.root,mul(sub(sleeve.joint,sleeve.root),.63)),[0,.1132,0]);
  const start=[.16,.60,-.40];
  const progress=Math.min(1,shift*1.35);
  const reach=progress*progress*(3-2*progress);
  const arc=Math.sin(reach*Math.PI);
  const wrist=add(add(start,mul(sub(contact,start),reach)),[0,.07*arc,-.06*arc]);
  tori.arms.left=limb(tori.shoulders.left,wrist,upperArm,forearm,[.20,-.70,-.82]);
 }

 return {id,time,ground:true,tori,uke};
}
