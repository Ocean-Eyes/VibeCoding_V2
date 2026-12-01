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
  hands:[[.12,.045,.08],[.06,.045,-.64]],kneeBias:[[0,0,1],[0,0,-1]],partnerFeet:.78,
 },
 'tate-shiho-gatame':{
  pelvis:[-.49,.491,.24],yaw:Math.PI,feet:[[-1.04,.065,.59],[.06,.065,.59]],
  hands:[[-.98,.0422,-.32],[0,.0422,-.32]],kneeBias:[[-1,0,-.4],[1,0,-.4]],partnerFeet:.97,hipWidth:.19,
 },
};

export function positionCamera(id,view,aspect){
 if(id==='tate-shiho-gatame')return {...POSITION_VIEWS[view],center:[-.49,.275,.12],extent:Math.max(2.46,2.85/aspect),gold:true};
 if(id==='kuzure-kesa-gatame')return {...POSITION_VIEWS[view],center:[.16,.26,.03],extent:Math.max(2.53,3.2/aspect),gold:true};
 if(id==='kesa-gatame')return {...POSITION_VIEWS[view],center:[-.37,.28,.02],extent:Math.max(2.53,3.2/aspect),gold:true};
 return {...POSITION_VIEWS[view],center:[.06,.24,.04],extent:Math.max(2.4,3.1/aspect),gold:true};
}

function restingUke(x=-.49,feet=.93,armsOut=false){
 const uke=body({p:[x,.151,.08],yaw:0,lean:-Math.PI/2,
  l:[x+.18,.065,feet],r:[x-.18,.065,feet]});
 const {upperArm,forearm}=BONE_LENGTHS;
 for(const [side,direction] of [['left',-1],['right',1]]){
  const root=uke.shoulders[side];
  const upper=armsOut?[-direction*.85,-.14,-.49]:[-direction*.16,-.029,.287];
  const lower=armsOut?[direction*.23,-.13,-.96]:[direction*.08,-.034,.297];
  const joint=add(root,mul(unit(upper),upperArm));
  const end=add(joint,mul(unit(lower),forearm));
  uke.arms[side]={root,joint,end,reachError:0};
 }
 return uke;
}

const mix=(a,b,progress)=>add(a,mul(sub(b,a),progress));
function ease(value){
 const t=Math.max(0,Math.min(1,value));
 return t*t*(3-2*t);
}

function kneeOnMat(hip,foot,height,pole){
 const {thigh,shin}=BONE_LENGTHS;
 const upper=Math.sqrt(thigh**2-(hip[1]-height)**2);
 const lower=Math.sqrt(shin**2-(foot[1]-height)**2);
 const profile=limb([hip[0],height,hip[2]],[foot[0],height,foot[2]],upper,lower,pole);
 return {root:hip,joint:profile.joint,end:foot,reachError:profile.reachError};
}

function sampleKneeling(id,time){
 const {pelvis,yaw,feet,hands,kneeBias,partnerFeet,hipWidth=.135}=KNEELING[id];
 const lower=ease((time-.45)/2.15);
 const tori=body({p:pelvis,yaw,lean:.06+1.34*lower,l:feet[0],r:feet[1]});
 for(const [side,i,sign] of [['left',0,-1],['right',1,1]]){
  tori.legs[side]=kneeOnMat(tori.at(sign*hipWidth,0),feet[i],.087,kneeBias[i]);
  const hand=mix(tori.at(sign*.32,.20,.13),hands[i],lower);
  const pole=add(mul(tori.right,sign*.88),[.28,.04,0]);
  tori.arms[side]=limb(tori.shoulders[side],hand,BONE_LENGTHS.upperArm,BONE_LENGTHS.forearm,pole);
 }
 return {id,time,ground:true,tori,uke:restingUke(-.49,partnerFeet,id==='tate-shiho-gatame')};
}

function sampleKesa(time){
 const {thigh,shin,upperArm,forearm}=BONE_LENGTHS;
 const lower=ease((time-.5)/2.05);
 const feet=[[-.95,.065,.47],[-.78,.065,-.74]];
 const tori=body({p:mix([-.74,.35,-.10],[-.65,.36,-.18],lower),yaw:-1.89,lean:.11+1.28*lower,l:feet[0],r:feet[1]});
 // Preserve the asymmetric leg support as the upper body settles diagonally.
 for(const [side,i,sign] of [['left',0,-1],['right',1,1]]){
  tori.legs[side]=limb(tori.legs[side].root,feet[i],thigh,shin,[-.53,1,sign*.30]);
  const hand=mix(tori.at(sign*.31,.18,.15),[[-.42,.19,-.67],[-.56,.0435,.05]][i],lower);
  tori.arms[side]=limb(tori.shoulders[side],hand,upperArm,forearm,[-.84,.16,sign*.40]);
 }
 return {id:'kesa-gatame',time,ground:true,tori,uke:restingUke(0,.73)};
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

 tori.legs.right=kneeOnMat(tori.legs.right.root,rightFoot,.087+.14*spreadLift+.09*gatherLift,[.15,0,-1]);

 const uke=restingUke(-.49,.77);
 const sleeve=uke.arms.left;
 const contact=add(mix(sleeve.root,sleeve.joint,.63),[0,.115,0]);
 const handProgress=ease((time-.75)/1.7);
 const leftHand=add(mix(tori.at(-.27,.16,.12),contact,handProgress),[0,.12*handProgress*(1-handProgress),0]);
 const rightHand=mix(tori.at(.27,.16,.12),[.15,.050,-.235],lower);
 tori.arms.left=limb(tori.shoulders.left,leftHand,upperArm,forearm,[.55,.88,-.08]);
 tori.arms.right=limb(tori.shoulders.right,rightHand,upperArm,forearm,[.8,-.13,-.6]);
 return {id:'kuzure-kesa-gatame',time,ground:true,tori,uke};
}

export function sampleGroundPosition(id,seconds){
 const time=Math.max(0,Math.min(POSITION_DURATION,seconds));
 if(id==='kuzure-kesa-gatame')return sampleKuzure(time);
 if(id==='kesa-gatame')return sampleKesa(time);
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
