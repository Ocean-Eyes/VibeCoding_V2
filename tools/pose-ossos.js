import {Armature,IKChain,LimbSolver} from './vendor/ossos/ossos.mjs';
import {add,sub} from '../src/throw-motion.js';

const chains=new Map();

export function solveWithOssos(root,target,upper,lower,pole){
 const key=upper+':'+lower;
 if(!chains.has(key)){
  const armature=new Armature();
  armature.addBone('root',null,null,[0,0,0]);
  armature.addBone('joint',0,null,[0,upper,0]);
  armature.addBone('tip',1,null,[0,lower,0]);
  armature.bind(null,0);
  const solver=new LimbSolver();
  const chain=new IKChain(['root','joint'],armature).setSolver(solver);
  chains.set(key,{solver,chain,pose:armature.newPose(true)});
 }
 const {solver,chain,pose}=chains.get(key);
 // Solve in a local frame to avoid error when the same chain is reused for both characters.
 solver.setTargetPos(sub(target,root),pole);
 chain.resolveToPose(pose);
 pose.updateWorld();
 return {root,joint:add(root,pose.bones[1].world.pos),end:add(root,pose.bones[2].world.pos)};
}
