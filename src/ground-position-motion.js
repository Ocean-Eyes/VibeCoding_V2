import {add,body,BONE_LENGTHS,limb,mul,sub,unit} from './throw-motion.js';

export const POSITION_DURATION=4;
export const POSITION_VIEWS={
 angle:{yaw:.48,pitch:.73},
 top:{yaw:0,pitch:Math.PI/2},
 side:{yaw:-.44,pitch:.30},
};

const STARTS={
 'juji-gatame':{pelvis:[.84,.13,-.27],yaw:Math.PI/2,feet:[[.28,.065,-.04],[.18,.065,-.55]]},
 'yoko-shiho-gatame':{pelvis:[.52,.46,-.12],yaw:Math.PI/2},
 'tate-shiho-gatame':{pelvis:[-.49,.46,1.53],yaw:Math.PI},
};

export function positionCamera(id,view,aspect){
 if(id==='tate-shiho-gatame')return {...POSITION_VIEWS[view],center:[-.49,.25,.53],extent:Math.max(3.15,3.15/aspect),gold:true};
 if(id==='kuzure-kesa-gatame')return {...POSITION_VIEWS[view],center:[.16,.26,.03],extent:Math.max(2.53,3.2/aspect),gold:true};
 return {...POSITION_VIEWS[view],center:[.06,.24,.04],extent:Math.max(2.4,3.1/aspect),gold:true};
}

function restingUke(){
 const uke=body({p:[-.49,.151,.08],yaw:0,lean:-Math.PI/2,
  l:[-.31,.065,.93],r:[-.67,.065,.93]});
 const {upperArm,forearm}=BONE_LENGTHS;
 for(const [side,direction] of [['left',-1],['right',1]]){
  const root=uke.shoulders[side];
  const joint=add(root,mul(unit([-direction*.16,-.029,.287]),upperArm));
  const end=add(joint,mul(unit([direction*.08,-.034,.297]),forearm));
  uke.arms[side]={root,joint,end,reachError:0};
 }
 return uke;
}

const mix=(a,b,progress)=>add(a,mul(sub(b,a),progress));
function ease(value){
 const t=Math.max(0,Math.min(1,value));
 return t*t*(3-2*t);
}

function sampleKuzure(time){
 const {thigh,shin,upperArm,forearm}=BONE_LENGTHS;
 const spread=ease((time-.35)/1.25);
 const gather=ease((time-1.9)/.7);
 const lower=ease((time-.55)/1.85);
 const spreadLift=Math.sin(Math.PI*spread),gatherLift=Math.sin(Math.PI*gather);
 const yaw=1.58+.48*lower,lean=.10+1.17*lower;
 const right=[-Math.cos(yaw),0,-Math.sin(yaw)];
 // Rotate the hip about the planted knee as the torso descends.
 const supportKnee=[.85,.087,.16];
 const hipAngle=1.04-.78*lower;
 const leftHip=add(supportKnee,mul([-.96*Math.cos(hipAngle),Math.sin(hipAngle),.28*Math.cos(hipAngle)],thigh));
 const pelvis=add(leftHip,mul(right,.135));
 const leftFoot=add(supportKnee,mul(unit([.09,-.049,.995]),shin));
 const wideFoot=mix([.92,.065,-.47],[1.28,.065,-.38],spread);
 const rightFoot=add(mix(wideFoot,[1.14,.065,-.27],gather),[0,.10*spreadLift+.055*gatherLift,0]);
 const tori=body({p:pelvis,yaw,lean,l:leftFoot,r:rightFoot});
 tori.legs.left={root:tori.legs.left.root,joint:supportKnee,end:leftFoot,reachError:0};

 const rightHip=tori.legs.right.root;
 const kneeHeight=.087+.14*spreadLift+.09*gatherLift;
 const thighOnMat=Math.sqrt(thigh**2-(rightHip[1]-kneeHeight)**2);
 const shinOnMat=Math.sqrt(shin**2-(rightFoot[1]-kneeHeight)**2);
 const profile=limb([rightHip[0],kneeHeight,rightHip[2]],[rightFoot[0],kneeHeight,rightFoot[2]],
  thighOnMat,shinOnMat,[.15,0,-1]);
 tori.legs.right={root:rightHip,joint:profile.joint,end:rightFoot,reachError:profile.reachError};

 const uke=restingUke();
 const sleeve=uke.arms.left;
 const contact=add(mix(sleeve.root,sleeve.joint,.63),[0,.117,0]);
 const handProgress=ease((time-.75)/1.7);
 const leftHand=mix(tori.at(-.27,.16,.12),contact,handProgress);
 const rightHand=mix(tori.at(.27,.16,.12),[.15,.050,-.235],lower);
 tori.arms.left=limb(tori.shoulders.left,leftHand,upperArm,forearm,[.55,.88,-.08]);
 tori.arms.right=limb(tori.shoulders.right,rightHand,upperArm,forearm,[.8,-.13,-.6]);
 return {id:'kuzure-kesa-gatame',time,ground:true,tori,uke};
}

export function sampleGroundPosition(id,seconds){
 const time=Math.max(0,Math.min(POSITION_DURATION,seconds));
 if(id==='kuzure-kesa-gatame')return sampleKuzure(time);
 const shift=(1-Math.cos(2*Math.PI*time/POSITION_DURATION))/2;
 const {thigh,shin,upperArm,forearm}=BONE_LENGTHS;
 const {pelvis,yaw,feet}=STARTS[id];
 const lean=.06+.17*shift;
 const hip=feet?[pelvis[0],.12*Math.cos(lean)+.15*Math.sin(lean)+.002,pelvis[2]]:pelvis;
 const uke=restingUke();
 const tori=body({p:hip,yaw,lean,l:feet?.[0]??hip,r:feet?.[1]??hip});
 const forward=[-Math.sin(yaw),0,Math.cos(yaw)];
 const kneeDrop=pelvis[1]-.085;
 const kneeReach=Math.sqrt(thigh**2-kneeDrop**2-.13**2);

 for(const [side,direction] of [['left',-1],['right',1]]){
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

 return {id,time,ground:true,tori,uke};
}
