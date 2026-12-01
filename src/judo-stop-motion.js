import {body,limb} from './throw-motion.js';

export const STOP_DEMO_DURATION=4.4;
export const TAP_TIMES=[.8,1.2];
export const STOP_TIME=TAP_TIMES[1];
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const ease=n=>{const x=clamp(n,0,1);return x*x*(3-2*x)};
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const flatPalm={open:true,normal:[-.35,-1,-.12]};
const raisedPalm={open:true,normal:[-1,0,0]};

export function sampleJudoStop(seconds){
 const time=clamp(seconds,0,STOP_DEMO_DURATION);
 const release=ease((time-STOP_TIME)/.62);
 const tap=Math.max(...TAP_TIMES.map(at=>ease(1-Math.abs(time-at)/.16)));

 // Both athletes have independent support on the mat. The blue athlete's
 // hand signals on the mat and the gold athlete withdraws both open hands.
 const uke=body({p:[-.56,.17,.03],yaw:0,lean:-Math.PI/2,
  l:[-.37,.07,.88],r:[-.73,.07,.88]});
 uke.arms.left=limb(uke.shoulders.left,[.105,.135-.094*tap,-.235],.33,.31,[.2,1,0]);
 uke.arms.right=limb(uke.shoulders.right,[-.91,.08,-.11],.33,.31,[-1,-.28,0]);

 const tori=body({p:[.9,.527,-.02],
  yaw:Math.PI/2,lean:.35-.35*release,l:[1.22,.065,.14],r:[1.22,.065,-.18]});
 for(const [side,sign] of [['left',-1],['right',1]]){
  const leg=tori.legs[side];
  tori.legs[side]=limb(leg.root,leg.end,.46,.45,[-1,0,0]);
  const reach=mix([sign*.24,.27,.40],[sign*.27,.45,.23],release);
  tori.arms[side]=limb(tori.shoulders[side],tori.at(...reach),.33,.31,[.1,-1,-sign*.24]);
 }
 return {id:'juji-gatame-stop',time,ground:true,tori,uke,
  toriGrips:{left:raisedPalm,right:raisedPalm},
  ukeGrips:{left:flatPalm}};
}
