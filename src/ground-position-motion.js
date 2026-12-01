import {add,body,BONE_LENGTHS,limb,mul,sub,unit} from './throw-motion.js';

export const POSITION_DURATION=4;
export const POSITION_VIEWS={
 angle:{yaw:.48,pitch:.73},
 top:{yaw:0,pitch:Math.PI/2},
 side:{yaw:-.44,pitch:.30},
};

const STARTS={
 'juji-gatame':{pelvis:[.84,.13,-.27],yaw:Math.PI/2,feet:[[.28,.065,-.04],[.18,.065,-.55]]},
};
const KNEELING={
 'yoko-shiho-gatame':{
  pelvis:[.26,.345,-.28],yaw:Math.PI/2,feet:[[.83,.065,.10],[.83,.065,-.64]],
  support:[.06,.045,-.64],kneeBias:[[0,0,1],[0,0,-1]],partnerFeet:.78,finalLean:1.46,
 },
 'tate-shiho-gatame':{
  pelvis:[-.49,.491,.24],yaw:Math.PI-.055,feet:[[-1.04,.065,.59],[.06,.065,.59]],
  support:[0,.040,-.32],kneeBias:[[-1,0,-.4],[1,0,-.4]],partnerFeet:.97,hipWidth:.19,finalLean:1.55,
 },
};

// Reviewed against the kneeling, extension, and seated silhouettes in the Kesa videos.
const KESA_SUPPORT_KNEE=[-.5615801740721266,.087,.0374098693132574];
const KESA_SUPPORT_FOOT=[-.9774469421867351,.065,.20791157363878723];
const KESA_POSES=[
 {at:0,pelvis:[-.83,.485,-.045],lean:.12,
  kneeHeights:[.087,.087],
  feet:[[-1.09912,.065,-.16023],KESA_SUPPORT_FOOT],footYaw:[1.25,1.25]},
 {at:.55,pelvis:[-.83,.485,-.045],lean:.19,
  kneeHeights:[.087,.087],
  feet:[[-1.09912,.065,-.16023],KESA_SUPPORT_FOOT],footYaw:[1.25,1.25]},
 {at:1.1,pelvis:[-.828,.489,-.104],lean:.57,
  kneeHeights:[.195,.087],
  feet:[[-.96,.145,-.58],KESA_SUPPORT_FOOT],footYaw:[2.04,1.25]},
 {at:1.68,pelvis:[-.82,.490,-.14],lean:1.02,
  kneeHeights:[.19,.087],
  feet:[[-.86,.065,-1.045],KESA_SUPPORT_FOOT],footYaw:[2.96,1.25]},
 {at:2.10,pelvis:[-.71,.405,-.17],lean:1.28,
  kneeHeights:[.158,.17],
  feet:[[-.86,.065,-1.045],[-.97,.135,.36]],footYaw:[2.96,.70]},
 {at:2.62,pelvis:[-.65,.36,-.18],lean:1.39,
  kneeHeights:[.15,.087],
  feet:[[-.86,.065,-1.045],[-.90,.065,.52]],footYaw:[2.96,.23]},
];

export function positionCamera(id,view,aspect){
 if(id==='tate-shiho-gatame')return {...POSITION_VIEWS[view],center:[-.49,.275,.12],extent:Math.max(2.46,2.85/aspect),gold:true};
 if(id==='kuzure-kesa-gatame')return {...POSITION_VIEWS[view],center:[-.01,.26,.03],extent:Math.max(2.53,3.2/aspect),gold:true};
 if(id==='kesa-gatame')return {...POSITION_VIEWS[view],center:[-.38,.28,-.11],extent:Math.max(2.60,3.2/aspect),gold:true};
 if(id==='yoko-shiho-gatame')return {...POSITION_VIEWS[view],center:[-.06,.24,.04],extent:Math.max(2.4,3.1/aspect),gold:true};
 return {...POSITION_VIEWS[view],center:[.06,.24,.04],extent:Math.max(2.4,3.1/aspect),gold:true};
}

function restingUke(x=-.49,feet=.93,{headwardArms=false,wideArm=null}={}){
 const uke=body({p:[x,.151,.08],yaw:0,lean:-Math.PI/2,
  l:[x+.18,.065,feet],r:[x-.18,.065,feet]});
 const {upperArm,forearm}=BONE_LENGTHS;
 for(const [side,direction] of [['left',-1],['right',1]]){
  const root=uke.shoulders[side];
  let upper=[-direction*.16,-.029,.287];
  let lower=[direction*.08,-.034,.297];
  if(headwardArms){
   upper=[-direction*.85,-.14,-.49];
   lower=[direction*.23,-.13,-.96];
  }
  if(side===wideArm){
   upper=[-direction*.96,-.235,-.09];
   lower=[-direction*.63,-.10,-.77];
  }
  const joint=add(root,mul(unit(upper),upperArm));
  const end=add(joint,mul(unit(lower),forearm));
  uke.arms[side]={root,joint,end,reachError:0};
 }
 return uke;
}

const mix=(a,b,progress)=>add(a,mul(sub(b,a),progress));
const reflectX=([x,y,z])=>[-x,y,z];
const exchangeSides=(pair,map)=>({left:map(pair.right),right:map(pair.left)});
function reflectLimb(limb){
 return {...limb,root:reflectX(limb.root),joint:reflectX(limb.joint),end:reflectX(limb.end)};
}
function reflectRig(rig){
 // +X and -X change places, together with the names of the visible limbs.
 return {...rig,pelvis:reflectX(rig.pelvis),yaw:-rig.yaw,
  right:mul(reflectX(rig.right),-1),up:reflectX(rig.up),forward:reflectX(rig.forward),
  at:(x,y,z)=>reflectX(rig.at(-x,y,z)),head:reflectX(rig.head),neck:reflectX(rig.neck),
  shoulders:exchangeSides(rig.shoulders,reflectX),
  arms:exchangeSides(rig.arms,reflectLimb),legs:exchangeSides(rig.legs,reflectLimb)};
}
function reflectPose(pose){
 return {...pose,tori:reflectRig(pose.tori),uke:reflectRig(pose.uke)};
}
function ease(value){
 const t=Math.max(0,Math.min(1,value));
 return t*t*(3-2*t);
}

function aboveSleeve(start,end,fraction,height){
 return add(mix(start,end,fraction),[0,height,0]);
}

function reachFromAbove(start,target,progress,height=.16){
 return add(mix(start,target,progress),[0,height*progress*(1-progress),0]);
}

function legAtKneeHeight(hip,foot,height,pole){
 const {thigh,shin}=BONE_LENGTHS;
 const upper=Math.sqrt(thigh**2-(hip[1]-height)**2);
 const lower=Math.sqrt(shin**2-(foot[1]-height)**2);
 const profile=limb([hip[0],height,hip[2]],[foot[0],height,foot[2]],upper,lower,pole);
 return {root:hip,joint:profile.joint,end:foot,reachError:profile.reachError};
}

function sampleKneeling(id,time){
 const {pelvis,yaw,feet,support,kneeBias,partnerFeet,finalLean,hipWidth=.135}=KNEELING[id];
 const lower=ease((time-.45)/2.15);
 const tate=id==='tate-shiho-gatame';
 const uke=restingUke(-.49,partnerFeet,{headwardArms:tate});
 const sleeve=uke.arms[tate?'right':'left'];
 const contact=tate?aboveSleeve(sleeve.root,sleeve.joint,.60,.120):
  aboveSleeve(sleeve.joint,sleeve.end,.46,.104);
 const tori=body({p:pelvis,yaw,lean:.06+(finalLean-.06)*lower,l:feet[0],r:feet[1]});
 for(const [side,i,sign] of [['left',0,-1],['right',1,1]]){
  tori.legs[side]=legAtKneeHeight(tori.at(sign*hipWidth,0),feet[i],.087,kneeBias[i]);
  const start=tori.at(sign*.32,.20,.13);
  const hand=side==='left'?
   reachFromAbove(start,contact,ease((time-1.08)/1.54)):
   mix(start,support,lower);
  const pole=side==='left'?(tate?[-.9,.31,-.12]:[.58,.84,.18]):
   add(mul(tori.right,sign*.88),[.28,.04,0]);
  tori.arms[side]=limb(tori.shoulders[side],hand,BONE_LENGTHS.upperArm,BONE_LENGTHS.forearm,pole);
 }
 return {id,time,ground:true,tori,uke};
}

function sampleKesa(time){
 const {thigh,upperArm,forearm}=BONE_LENGTHS;
 const yaw=-1.89;
 const lower=ease((time-.45)/2.17);
 const next=KESA_POSES.findIndex(pose=>pose.at>time);
 const index=next<0?KESA_POSES.length-2:next-1;
 const start=KESA_POSES[index],end=KESA_POSES[index+1];
 const phase=ease((time-start.at)/(end.at-start.at));
 const feet=start.feet.map((foot,i)=>mix(foot,end.feet[i],phase));
 const pelvis=mix(start.pelvis,end.pelvis,phase);
 const planted=time<=KESA_POSES[3].at;
 if(planted){
  const x=pelvis[0]-.135*Math.cos(yaw)-KESA_SUPPORT_KNEE[0];
  const z=pelvis[2]-.135*Math.sin(yaw)-KESA_SUPPORT_KNEE[2];
  pelvis[1]=KESA_SUPPORT_KNEE[1]+Math.sqrt(thigh**2-x*x-z*z);
 }
 const tori=body({p:pelvis,yaw,
  lean:start.lean+(end.lean-start.lean)*phase,l:feet[0],r:feet[1]});
 const uke=restingUke(0,.73,{wideArm:'left'});
 const sleeve=uke.arms.right;
 const contact=aboveSleeve(sleeve.root,sleeve.joint,.61,.116);
 // The authored knee positions select the bend while preserving bone lengths.
 for(const [side,i,sign] of [['left',0,-1],['right',1,1]]){
  const root=tori.legs[side].root;
  const height=start.kneeHeights[i]+(end.kneeHeights[i]-start.kneeHeights[i])*phase;
  const [x,,z]=sub(feet[i],root);
  tori.legs[side]=planted&&side==='right'?{root,joint:KESA_SUPPORT_KNEE,end:feet[i],reachError:0}:
   legAtKneeHeight(root,feet[i],height,[sign*z,0,-sign*x]);
  tori.legs[side].footYaw=start.footYaw[i]+(end.footYaw[i]-start.footYaw[i])*phase;
  const wristStart=tori.at(sign*.31,.18,.15);
  const hand=side==='right'?
   reachFromAbove(wristStart,contact,ease((time-.91)/1.71),.21):
   mix(wristStart,[-.48,.0415,-.66],lower);
  const pole=side==='right'?[-.78,.64,.26]:[-.84,.16,-.40];
  tori.arms[side]=limb(tori.shoulders[side],hand,upperArm,forearm,pole);
 }
 tori.trousers=uke.trousers=true;
 return {id:'kesa-gatame',time,ground:true,tori,uke};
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
 const supportKnee=[.66,.087,.08];
 const hipAngle=1.04-.78*lower;
 const leftHip=add(supportKnee,mul([-.96*Math.cos(hipAngle),Math.sin(hipAngle),.28*Math.cos(hipAngle)],thigh));
 const pelvis=add(leftHip,mul(right,.135));
 const leftFoot=add(supportKnee,mul(unit([.09,-.049,.995]),shin));
 const wideFoot=mix([.73,.065,-.55],[1.09,.065,-.46],spread);
 const rightFoot=add(mix(wideFoot,[.95,.065,-.35],gather),[0,.10*spreadLift+.055*gatherLift,0]);
 const tori=body({p:pelvis,yaw,lean,l:leftFoot,r:rightFoot});
 tori.legs.left={root:tori.legs.left.root,joint:supportKnee,end:leftFoot,reachError:0};

 tori.legs.right=legAtKneeHeight(tori.legs.right.root,rightFoot,.087+.14*spreadLift+.09*gatherLift,[.15,0,-1]);

 const uke=restingUke(-.49,.77,{wideArm:'right'});
 const sleeve=uke.arms.left;
 const contact=aboveSleeve(sleeve.root,sleeve.joint,.63,.115);
 const handProgress=ease((time-.84)/1.58);
 const leftHand=reachFromAbove(tori.at(-.27,.16,.12),contact,handProgress);
 const rightHand=mix(tori.at(.27,.16,.12),[.15,.050,-.235],lower);
 tori.arms.left=limb(tori.shoulders.left,leftHand,upperArm,forearm,[.55,.88,-.08]);
 tori.arms.right=limb(tori.shoulders.right,rightHand,upperArm,forearm,[.8,-.13,-.6]);
 return {id:'kuzure-kesa-gatame',time,ground:true,tori,uke};
}

export function sampleGroundPosition(id,seconds){
 const time=Math.max(0,Math.min(POSITION_DURATION,seconds));
 if(id==='kuzure-kesa-gatame')return reflectPose(sampleKuzure(time));
 if(id==='kesa-gatame')return sampleKesa(time);
 if(id==='yoko-shiho-gatame')return reflectPose(sampleKneeling(id,time));
 if(KNEELING[id])return sampleKneeling(id,time);
 const shift=(1-Math.cos(2*Math.PI*time/POSITION_DURATION))/2;
 const {thigh,shin,upperArm,forearm}=BONE_LENGTHS;
 const {pelvis,yaw,feet}=STARTS[id];
 const lean=.06+.17*shift;
 const hip=feet?[pelvis[0],.12*Math.cos(lean)+.15*Math.sin(lean)+.002,pelvis[2]]:pelvis;
 const uke=restingUke();
 const tori=body({p:hip,yaw,lean,l:feet?.[0]??hip,r:feet?.[1]??hip});

 for(const [side,direction] of [['left',-1],['right',1]]){
  const leg=tori.legs[side];
  tori.legs[side]=limb(leg.root,leg.end,thigh,shin,[0,1,0]);
  const supportedLeg=tori.legs[side];
  const thighPoint=add(supportedLeg.root,mul(sub(supportedLeg.joint,supportedLeg.root),.74));
  const forward=[-Math.sin(yaw),0,Math.cos(yaw)];
  const wrist=add(thighPoint,add([0,.10,0],add(mul(forward,.075+.015*shift),mul(tori.right,direction*.035))));
  const elbowPole=add([0,-.85,0],add(mul(forward,-.78),mul(tori.right,direction*.50)));
  tori.arms[side]=limb(tori.shoulders[side],wrist,upperArm,forearm,elbowPole);
 }

 return {id,time,ground:true,tori,uke};
}
