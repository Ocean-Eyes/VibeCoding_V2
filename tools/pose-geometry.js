import {add,dot,mul,sub,cross} from '../src/throw-motion.js';
import {footGeometry} from '../src/throw-body.js';
import {moveTarget,projectPoint,solveActor} from './pose-motion.js';

export const BODY_LINKS=[
 [1,8],[1,2],[2,3],[3,4],[1,5],[5,6],[6,7],[8,9],[9,10],[10,11],[8,12],[12,13],[13,14],
 [1,0],[0,15],[15,17],[0,16],[16,18],[14,19],[19,20],[14,21],[11,22],[22,23],[11,24],
];

export function actorDragOffset(camera,dx,dy,height,lift=false){
 const scale=camera.extent/height;
 if(lift)return [0,-dy*scale/Math.max(Math.cos(camera.pitch),.35),0];
 const alongMat=[Math.sin(camera.yaw),0,Math.cos(camera.yaw)];
 return add(mul(camera.right,dx*scale),mul(alongMat,dy*scale/Math.max(Math.sin(camera.pitch),.35)));
}

export function actorDragRotation(rotation,dx,dy,height,rollOnly=false){
 const scale=Math.PI/height;
 const delta=rollOnly?[0,0,dx*scale]:[dx*scale,dy*scale,0];
 return rotation.map((value,i)=>{
  const angle=value+delta[i];
  return Math.atan2(Math.sin(angle),Math.cos(angle));
 });
}

export function pickActor(rigs,camera,width,height,x,y){
 const scale=height/camera.extent,depth=cross(camera.right,camera.up);
 let best=null;
 for(const [id,rig] of Object.entries(rigs)){
  const points=bodyPoints(rig);
  const segments=BODY_LINKS.map(([a,b],i)=>[points[a],points[b],i===0?.237:i>=18?.065:i===13?.11:.095]);
  segments.push([rig.head,rig.head,.13]);
  for(const [start,end,radius] of segments){
   const [ax,ay]=projectPoint(start,camera,width,height),[bx,by]=projectPoint(end,camera,width,height);
   const dx=bx-ax,dy=by-ay,squared=dx*dx+dy*dy;
   const t=squared?Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/squared)):0;
   if(Math.hypot(x-ax-dx*t,y-ay-dy*t)>radius*scale+4)continue;
   const layer=dot(add(start,mul(sub(end,start),t)),depth)+radius;
   if(!best||layer>best.layer)best={id,layer};
  }
 }
 return best?.id??null;
}

export function bodyPoints(rig){
 const l=rig.legs.left,r=rig.legs.right,la=rig.arms.left,ra=rig.arms.right;
 const face=add(rig.head,mul(rig.forward,.102));
 const eye=side=>add(rig.head,add(mul(rig.right,.041*side),add(mul(rig.up,.025),mul(rig.forward,.091))));
 const ear=side=>add(rig.head,mul(rig.right,.105*side));
 const foot=(leg,side)=>{
  const {center,basis:[right,,forward]}=footGeometry(rig,leg);
  return [add(center,add(mul(forward,.102),mul(right,-side*.024))),add(center,add(mul(forward,.09),mul(right,side*.035))),add(center,mul(forward,-.10))];
 };
 return [face,rig.neck,ra.root,ra.joint,ra.end,la.root,la.joint,la.end,rig.pelvis,r.root,r.joint,r.end,l.root,l.joint,l.end,
  eye(1),eye(-1),ear(1),ear(-1),...foot(l,-1),...foot(r,1)];
}

export function openPoseDocument(rigs,camera,width,height){
 return {version:1.3,people:rigs.map(rig=>({person_id:[-1],
  pose_keypoints_2d:bodyPoints(rig).flatMap(point=>{
   const [x,y]=projectPoint(point,camera,width,height);
   return x>=0&&x<width&&y>=0&&y<height?[+x.toFixed(3),+y.toFixed(3),1]:[0,0,0];
  }),face_keypoints_2d:[],hand_left_keypoints_2d:[],hand_right_keypoints_2d:[],
  pose_keypoints_3d:[],face_keypoints_3d:[],hand_left_keypoints_3d:[],hand_right_keypoints_3d:[],
 }))};
}

export function drawSkeleton(canvas,actors,camera,width,height,{fill=false,body25=false,grid=false,background='#1b262c'}={}){
 const ctx=canvas.getContext('2d');
 const scale=Math.min(devicePixelRatio||1,2),w=Math.round(width*scale),h=Math.round(height*scale);
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
 ctx.setTransform(scale,0,0,scale,0,0);
 ctx.clearRect(0,0,width,height);
 if(fill){ctx.fillStyle=background;ctx.fillRect(0,0,width,height);}
 if(grid){
  ctx.strokeStyle='#415056';ctx.lineWidth=1;ctx.beginPath();
  for(let p=-2;p<=2;p+=.5){
   ctx.moveTo(...projectPoint([p,0,-2],camera,width,height));ctx.lineTo(...projectPoint([p,0,2],camera,width,height));
   ctx.moveTo(...projectPoint([-2,0,p],camera,width,height));ctx.lineTo(...projectPoint([2,0,p],camera,width,height));
  }
  ctx.stroke();
 }
 ctx.lineCap='round';
 for(const {rig,color,alpha=1} of actors){
  const points=bodyPoints(rig).map(point=>projectPoint(point,camera,width,height));
  ctx.globalAlpha=alpha;
  ctx.strokeStyle=ctx.fillStyle=color;
  ctx.lineWidth=body25?3:5;
  ctx.beginPath();
  for(const [a,b] of (body25?BODY_LINKS:BODY_LINKS.slice(0,14))){ctx.moveTo(...points[a]);ctx.lineTo(...points[b]);}
  ctx.stroke();
  for(const point of (body25?points:points.slice(0,15))){
   ctx.beginPath();ctx.arc(...point,body25?3:5,0,Math.PI*2);ctx.fill();
  }
 }
 ctx.globalAlpha=1;
}

export function rotateJoint(pose,name,segment,axis,angle){
 const side=name.startsWith('left')?'left':'right';
 const arm=name.endsWith('Wrist')||name.endsWith('Elbow');
 const tip=side+(arm?'Wrist':'Ankle'),bend=side+(arm?'Elbow':'Knee');
 const rig=solveActor(pose),limb=(arm?rig.arms:rig.legs)[side];
 const center=segment==='upper'?limb.root:limb.joint;
 const cosine=Math.cos(angle),sine=Math.sin(angle);
 const rotate=point=>{
  const v=sub(point,center);
  return add(center,add(mul(v,cosine),add(mul(cross(axis,v),sine),mul(axis,dot(axis,v)*(1-cosine)))));
 };
 return moveTarget(moveTarget(pose,bend,segment==='upper'?rotate(limb.joint):limb.joint),tip,rotate(limb.end));
}
