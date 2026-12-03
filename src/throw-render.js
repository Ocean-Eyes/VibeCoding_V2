import {add,sub,mul,unit,cross,dot} from './throw-motion.js';
import {BODY_SIZE,JACKET_ROWS,TROUSER_SEAT_RADII,footGeometry,tubeBody,ellipsoidBody,trouserRings} from './throw-body.js';

const WHITE=[.88,.91,.91],BLUE=[.23,.48,.62],SKIN=[.78,.61,.46],BELT=[.075,.09,.10],GOLD=[.91,.68,.32];
const circle=Array.from({length:16},(_,i)=>[Math.cos(i*Math.PI/8),Math.sin(i*Math.PI/8)]);
function triangle(out,a,b,c,color,normals){
 if(out.shapes)return;
 const n=unit(cross(sub(b,a),sub(c,a)));
 for(const [i,p] of [a,b,c].entries())out.push(...p,...(normals?.[i]??n),...color);
}
function tube(out,a,b,r1,r2,color,sides=12){
 if(out.shapes){if(!out.only||out.part.startsWith(out.only))out.shapes.push(tubeBody(out.part+'.'+out.shapes.length,a,b,r1,r2,sides));return;}
 const axis=unit(sub(b,a)),u=unit(cross(axis,Math.abs(axis[2])<.9?[0,0,1]:[0,1,0])),v=cross(axis,u);
 const normals=Array.from({length:sides},(_,i)=>add(mul(u,Math.cos(i/sides*2*Math.PI)),mul(v,Math.sin(i/sides*2*Math.PI))));
 const aa=normals.map(n=>add(a,mul(n,r1))),bb=normals.map(n=>add(b,mul(n,r2)));
 for(let i=0;i<sides;i++){const j=(i+1)%sides;triangle(out,aa[i],bb[i],bb[j],color,[normals[i],normals[i],normals[j]]);triangle(out,aa[i],bb[j],aa[j],color,[normals[i],normals[j],normals[j]]);triangle(out,a,aa[j],aa[i],color);triangle(out,b,bb[i],bb[j],color);}
}
function ellipsoid(out,center,radii,basis,color){
 if(out.shapes){if(!out.only||out.part.startsWith(out.only))out.shapes.push(ellipsoidBody(out.part+'.'+out.shapes.length,center,radii,basis));return;}
 const rows=8,sides=12,points=[],normals=[];
 for(let i=0;i<=rows;i++){points[i]=[];normals[i]=[];const phi=i/rows*Math.PI;
  for(let j=0;j<sides;j++){const theta=j/sides*2*Math.PI,raw=[Math.sin(phi)*Math.cos(theta),Math.cos(phi),Math.sin(phi)*Math.sin(theta)];
   points[i][j]=add(center,raw.reduce((p,k,n)=>add(p,mul(basis[n],k*radii[n])),[0,0,0]));
   normals[i][j]=unit(raw.reduce((p,k,n)=>add(p,mul(basis[n],k/radii[n])),[0,0,0]));
  }
 }
 for(let i=1;i<=rows;i++)for(let j=0;j<sides;j++){const k=(j+1)%sides;triangle(out,points[i-1][j],points[i][j],points[i][k],color,[normals[i-1][j],normals[i][j],normals[i][k]]);triangle(out,points[i-1][j],points[i][k],points[i-1][k],color,[normals[i-1][j],normals[i][k],normals[i-1][k]]);}
}
function ribbon(out,points,width,normal,color){
 for(let i=1;i<points.length;i++){const side=mul(unit(cross(sub(points[i],points[i-1]),normal)),width/2),a=sub(points[i-1],side),b=add(points[i-1],side),c=add(points[i],side),d=sub(points[i],side);triangle(out,a,b,c,color,[normal,normal,normal]);triangle(out,a,c,d,color,[normal,normal,normal]);tube(out,a,d,.003,.003,color.map(v=>v*.84),6);tube(out,b,c,.003,.003,color.map(v=>v*.84),6);}
}
function jacket(out,rig,color,rows=JACKET_ROWS){
 const rings=rows.map(([y,rx,rz])=>circle.map(([c,s])=>rig.at(rx*c,y,rz*s))),normals=rows.map(([,rx,rz])=>circle.map(([c,s])=>unit(add(mul(rig.right,c/rx),mul(rig.forward,s/rz)))));
 for(let i=1;i<rows.length;i++)for(let j=0;j<16;j++){const k=(j+1)%16;triangle(out,rings[i-1][j],rings[i][j],rings[i][k],color,[normals[i-1][j],normals[i][j],normals[i][k]]);triangle(out,rings[i-1][j],rings[i][k],rings[i-1][k],color,[normals[i-1][j],normals[i][k],normals[i-1][k]]);}
 const crown=rig.at(0,rows.at(-1)[0]),top=rings.at(-1);
 for(let j=0;j<16;j++)triangle(out,crown,top[j],top[(j+1)%16],color);
 // Lapels follow the same rigid torso frame rather than floating in screen space.
 for(const path of [[[-.10,.55,.09],[-.10,.40,.153],[.02,.22,.153],[.12,.08,.148]],[[.10,.55,.09],[.08,.40,.157],[-.02,.22,.16],[-.12,.08,.15]]])ribbon(out,path.map(p=>rig.at(...p)),.052,rig.forward,color.map(v=>Math.min(1,v+.075)));
 // Connected overlap, hem and seams make the judogi readable as clothing.
 ribbon(out,[[.12,.08,.148],[.13,-.10,.15]].map(p=>rig.at(...p)),.012,rig.forward,color.map(v=>v*.86));
 for(let j=0;j<16;j++)tube(out,rings[0][j],rings[0][(j+1)%16],.003,.003,color.map(v=>v*.82),6);
 const waist=circle.map(([c,s])=>rig.at(.19*c,.055,.145*s));
 for(let j=0;j<16;j++){const k=(j+1)%16;const p=waist[j],q=waist[k],up=mul(rig.up,.045);triangle(out,p,q,add(q,up),BELT);triangle(out,p,add(q,up),add(p,up),BELT);}
 ellipsoid(out,rig.at(0,.075,.16),[.042,.038,.025],[rig.right,rig.up,rig.forward],BELT);
 tube(out,rig.at(0,.06,.16),rig.at(-.09,-.11,.17),.019,.018,BELT,6);tube(out,rig.at(0,.06,.16),rig.at(.10,-.10,.17),.019,.018,BELT,6);
}
function hand(out,arm,rig,grasp,side,color=SKIN,reference=false){
 if(grasp?.offset){
  const end=add(arm.end,mul(unit(sub(arm.end,arm.joint)),grasp.offset));
  tube(out,arm.end,end,.026,.026,color);arm={...arm,end};
 }
 if(grasp?.radius){
  // Build the grip around the outside of the held cylinder. The old fist's
  // fingertips went straight through the forearm even when the palm cleared it.
  let axis=grasp.axis,normal=grasp.normal,tangent=unit(cross(axis,normal));
  if(reference&&grasp.held<1){
   // While the hand is free, orient its fingers away from its own sleeve.
   // Blend only its orientation, without shifting the wrist or arm path.
   const upper=sub(arm.joint,arm.root),wrist=sub(arm.end,arm.root);
   const nearest=add(arm.root,mul(upper,Math.min(1,Math.max(0,dot(wrist,upper)/dot(upper,upper)))));
   const separation=sub(arm.end,nearest),clearance=Math.hypot(...separation);
   const away=unit(separation);
   const finger=mul(normal,-1);
   const turn=cross(finger,away);
   const blend=Math.min(1,Math.max(0,(.14-clearance)/.038));
   const weight=blend*blend*(3-2*blend)*(1-grasp.held);
   const angle=Math.atan2(Math.hypot(...turn),dot(finger,away))*weight;
   if(Math.hypot(...turn)>1e-8){
    const rotation=unit(turn),cos=Math.cos(angle),sin=Math.sin(angle);
    const rotate=v=>add(add(mul(v,cos),mul(cross(rotation,v),sin)),mul(rotation,dot(rotation,v)*(1-cos)));
    axis=rotate(axis);normal=rotate(normal);tangent=rotate(tangent);
   }
  }
  const radius=grasp.radius,centre=sub(arm.end,mul(normal,grasp.palmOffset??radius+.023));
  const at=(x,angle,r=radius+.009)=>add(centre,add(mul(axis,x),add(mul(normal,Math.cos(angle)*r),mul(tangent,Math.sin(angle)*r))));
  ellipsoid(out,arm.end,[.030,.029,.019],[axis,tangent,normal],color);
  for(let i=0;i<4;i++){
   const x=(i-1.5)*.013;let previous=add(arm.end,add(mul(axis,x),add(mul(normal,-.010),mul(tangent,.020))));
   for(let j=0;j<=6;j++){
    const angle=(25+j*(20*grasp.held+5))*Math.PI/180,point=at(x,angle);
    tube(out,previous,point,.007,.0065,color,8);previous=point;
   }
  }
  let previous=add(arm.end,add(mul(axis,-.026),mul(tangent,-.015)));
  for(let j=0;j<3;j++){const point=at(-.023,(-25-j*20)*Math.PI/180);tube(out,previous,point,.009,.008,color,8);previous=point;}
  return;
 }
 const forearm=unit(sub(arm.end,arm.joint));
 // Orient the palm towards the held material, independently of the character's
 // torso and the camera. The same grasp survives a crossed arm or shoulder roll.
 let freeNormal=sub(rig.forward,mul(forearm,dot(rig.forward,forearm)));
 if(Math.hypot(...freeNormal)<.001)freeNormal=sub(rig.up,mul(forearm,dot(rig.up,forearm)));
 freeNormal=unit(freeNormal);
 const gripWeight=grasp?(grasp.orientationWeight??grasp.held??0):0;
 const normal=unit(add(mul(freeNormal,1-gripWeight),mul(grasp?.normal??freeNormal,-gripWeight)));
 let along=unit(sub(forearm,mul(normal,dot(forearm,normal))));
 if(Math.hypot(...along)<.5)along=unit(cross(rig.right,normal));
 const across=unit(cross(along,normal)),basis=[across,along,normal];
 const at=(x,y,z)=>add(arm.end,add(mul(across,x),add(mul(along,y),mul(normal,z))));
 ellipsoid(out,arm.end,[.029,.031,.020],basis,color);
 // Four curled fingers and an opposing thumb surround the grasp, within the
 // conservative .052 m hand envelope used by contact QA.
 for(let i=0;i<4;i++){const x=(i-1.5)*.013,a=at(x,.012,-.006),b=at(x,.030,.008),c=at(x,.024,.030),d=at(x,.006,.041);tube(out,a,b,.008,.0075,color,8);tube(out,b,c,.0075,.007,color,8);tube(out,c,d,.007,.006,color,8);ellipsoid(out,b,[.008,.008,.008],basis,color);}
 const thumb=side==='right'?-1:1;
 tube(out,at(thumb*.026,-.010,0),at(thumb*.033,-.009,.023),.010,.009,color,8);tube(out,at(thumb*.033,-.009,.023),at(thumb*.012,-.008,.040),.009,.007,color,8);
}
function drawRings(out,rings,color){
 for(let i=1;i<rings.length;i++)for(let j=0;j<rings[i].length;j++){
  const k=(j+1)%rings[i].length;
  const [a,b,c,d]=[rings[i-1][j],rings[i][j],rings[i][k],rings[i-1][k]];
  triangle(out,a.point,b.point,c.point,color,[a.normal,b.normal,c.normal]);
  triangle(out,a.point,c.point,d.point,color,[a.normal,c.normal,d.normal]);
 }
}
function trousers(out,leg,color,hip){
 const rings=trouserRings(leg,hip);
 drawRings(out,rings,color);
 const cuff=rings.at(-1);
 for(let j=0;j<cuff.length;j++)triangle(out,leg.end,cuff[j].point,cuff[(j+1)%cuff.length].point,color);
}

function person(out,rig,color,performer=false,grasps=null,prefix='person'){
 out.part=prefix+'.body';
 const basis=[rig.right,rig.up,rig.forward];
 if(rig.trousers)ellipsoid(out,rig.at(0,-.055),TROUSER_SEAT_RADII,basis,color);
 for(const [side,leg] of Object.entries(rig.legs)){
  if(rig.trousers&&!out.shapes)trousers(out,leg,color);
  else{
   tube(out,leg.root,leg.joint,...BODY_SIZE.thigh,color);tube(out,leg.joint,leg.end,...BODY_SIZE.shin,color);ellipsoid(out,leg.joint,[.085,.085,.085],basis,color);
  }
  const foot=footGeometry(rig,leg);
  ellipsoid(out,foot.center,BODY_SIZE.foot,foot.basis,SKIN);
 }
 jacket(out,rig,color);
 tube(out,rig.at(0,.48),rig.neck,.065,.06,SKIN);
 ellipsoid(out,rig.head,BODY_SIZE.head,basis,SKIN);
 ellipsoid(out,add(rig.head,mul(rig.up,.072)),[.108,.075,.103],basis,[.13,.15,.15]);
 const nose=add(rig.head,add(mul(rig.forward,.102),mul(rig.up,-.01)));
 ellipsoid(out,nose,[.022,.026,.025],basis,SKIN);
 for(const side of [-1,1])ellipsoid(out,add(rig.head,add(mul(rig.right,side*.041),add(mul(rig.up,.025),mul(rig.forward,.091)))),[.009,.008,.007],basis,BELT);
 for(const [side,arm] of Object.entries(rig.arms)){
  out.part=prefix+'.'+side+'.arm.upper';
  tube(out,arm.root,arm.joint,...BODY_SIZE.upperArm,color);
  out.part=prefix+'.'+side+'.arm';
  ellipsoid(out,arm.root,[.081,.081,.081],basis,color);ellipsoid(out,arm.joint,[.067,.067,.067],basis,color);
  const cuff=add(arm.joint,mul(sub(arm.end,arm.joint),.82));tube(out,arm.joint,cuff,...BODY_SIZE.sleeve,color);
  tube(out,cuff,arm.end,...BODY_SIZE.wrist,SKIN);
  if(performer)tube(out,add(cuff,mul(unit(sub(arm.joint,cuff)),.012)),cuff,.049,.048,side==='right'?GOLD:[.42,.73,.83]);
  out.part=prefix+'.'+side+'.hand';hand(out,arm,rig,grasps?.[side],side);
 }
}
function disk(out,center,rx,rz,color){for(let i=0;i<16;i++){const j=(i+1)%16;triangle(out,center,add(center,[circle[i][0]*rx,0,circle[i][1]*rz]),add(center,[circle[j][0]*rx,0,circle[j][1]*rz]),color);}}
function drawMat(out){
 const mat=[.25,.33,.32];out.part='mat';
 triangle(out,[-2.8,-.006,-2.8],[2.8,-.006,-2.8],[2.8,-.006,2.8],mat);triangle(out,[-2.8,-.006,-2.8],[2.8,-.006,2.8],[-2.8,-.006,2.8],mat);
 for(let x=-2.5;x<=2.5;x+=.5){tube(out,[x,-.002,-2.5],[x,-.002,2.5],.002,.002,[.36,.43,.40],4);tube(out,[-2.5,-.002,x],[2.5,-.002,x],.002,.002,[.36,.43,.40],4);}
}
const practiceCloth=[.91,.86,.76];
const crossBodyJacket=[...JACKET_ROWS.slice(0,-1),[.42,.235,.145],[.49,.231,.126],[.543,.207,.098],[.575,.153,.065],[.595,.072,.043]];
const mountedJacket=[...JACKET_ROWS,[.54,.161,.095],[.574,.085,.063]];
function practiceGuideArm(out,{shoulder,elbow,wrist,curl,palmLift=0,palmTurn=0},left){
 curl??=left;
 const side=left?'guide.left':'guide.right';
 out.part=side+'.upper';
 const skin=[.96,.81,.63];
 const along=unit(sub(wrist,elbow)),cuff=add(elbow,mul(sub(wrist,elbow),.87));
 const across=unit(cross(along,Math.abs(along[1])>.95?[0,0,1]:[0,1,0]));
 const armNormal=unit(cross(across,along));
 const lifted=add(mul(along,Math.cos(palmLift)),mul(armNormal,Math.sin(palmLift)));
 const palm=add(mul(lifted,Math.cos(palmTurn)),mul(across,Math.sin(palmTurn)));
 const handAcross=unit(sub(across,mul(palm,dot(across,palm))));
 const normal=unit(cross(handAcross,palm)),basis=[handAcross,palm,normal];
 const at=(x,y,z=0)=>add(wrist,add(mul(handAcross,x*(left?-1:1)),add(mul(palm,y),mul(normal,z))));
 tube(out,shoulder,elbow,.060,.048,practiceCloth);
 ellipsoid(out,shoulder,[.061,.053,.057],basis,practiceCloth);
 ellipsoid(out,elbow,[.048,.047,.046],basis,practiceCloth);
 out.part=side+'.forearm';
 tube(out,elbow,cuff,.051,.031,practiceCloth);
 tube(out,cuff,wrist,.031,.023,skin);
 out.part=side+'.hand';
 ellipsoid(out,at(0,.046),[.035,.049,.019],basis,skin);
 for(const [x,length] of [[.026,.060],[.008,.070],[-.010,.063],[-.027,.049]]){
  const base=at(x,.080),knuckle=at(x,.080+length*.46,curl?-.012:0);
  const tip=curl?at(x,.080+length*.23,-.036):at(x*1.12,.080+length,-.005);
  tube(out,base,knuckle,.009,.008,skin,8);tube(out,knuckle,tip,.008,.007,skin,8);
  ellipsoid(out,tip,[.007,.008,.007],basis,skin);
 }
 const thumb=curl?[at(.033,.035),at(.051,.063,-.012),at(.026,.090,-.024)]:
  [at(.028,.030),at(.044,.058),at(.043,.082,-.009)];
 tube(out,thumb[0],thumb[1],.012,.010,skin,8);tube(out,thumb[1],thumb[2],.010,.008,skin,8);
 ellipsoid(out,thumb[2],[.008,.009,.008],basis,skin);
}

function practiceGuideBack(out,arms,pose){
 const abdomen=pose.uke.at(0,.18,.149);
 if(pose.id==='yoko-shiho-gatame'){
  const right=[0,0,1],up=[1,0,0],forward=[0,-1,0];
  const back=[abdomen[0]+.05,abdomen[1]+.15*.55,abdomen[2]];
  const at=(x,y,z=0)=>add(back,add(mul(right,x*1.12),add(mul(up,(y-.49)*.84),mul(forward,z*.55))));
  jacket(out,{right,up,forward,at},practiceCloth,crossBodyJacket);
  return;
 }
 const [left,rightArm]=arms,shoulders=mul(add(left.shoulder,rightArm.shoulder),.5);
 const shoulderLine=sub(rightArm.shoulder,left.shoulder),width=Math.hypot(...shoulderLine);
 const right=unit(shoulderLine),axis=[0,0,-1];
 const up=unit(sub(axis,mul(right,dot(axis,right))));
 if(Math.hypot(...up)<.01||width<.05)return;
 const forward=unit(cross(up,right));
 const lift=Math.max(0,abdomen[1]+.112-shoulders[1]);
 const torsoRecess=Math.min(.204,Math.max(0,-.326-shoulders[2]));
 function at(x,y,z=0){
  const distanceFromShoulders=(y-.49)*.83;
  const upper=1-Math.min(1,Math.max(0,(.49-y)/.31));
  // Keep the shoulder sockets attached while leaving the clasp visible at the neckline.
  const center=1-upper*Math.min(1,(x/.22)**2);
  const armhole=x>0?.23*Math.max(0,1-Math.abs(y-.34)/.15):0;
  return add(shoulders,add(mul(right,x*width/.44*(1-armhole)),add(mul(up,distanceFromShoulders),add(mul(forward,z*.59),[0,lift*center,torsoRecess*center]))));
 }
 jacket(out,{right,up,forward,at},practiceCloth,mountedJacket);
}

export function practiceGuideShapes(arm,left){
 const out=[];
 out.shapes=[];
 practiceGuideArm(out,arm,left);
 return out.shapes;
}

function scene(pose,solo,performerColor=WHITE,shapes=null,only=null,practiceArms=null){
 const out=[];out.shapes=shapes;out.only=only;drawMat(out);
 if(pose.ground){
  person(out,pose.uke,BLUE,false,pose.ukeGrips,'uke');
  if(pose.resting){
   if(practiceArms&&(pose.id==='yoko-shiho-gatame'||pose.id==='tate-shiho-gatame'))practiceGuideBack(out,practiceArms,pose);
   practiceArms?.forEach((arm,i)=>practiceGuideArm(out,arm,i===0));
   return new Float32Array(out);
  }
  if(pose.armsOnly){
   for(const [side,arm]of Object.entries(pose.tori.arms)){
    const color=side==='right'?GOLD:[.80,.43,.33];
    out.part='tori.'+side+'.arm.upper';
    tube(out,arm.root,arm.joint,.055,.05,color);
    out.part='tori.'+side+'.arm';
    tube(out,arm.joint,arm.end,.05,.035,color);
    ellipsoid(out,arm.joint,[.05,.05,.05],[[1,0,0],[0,1,0],[0,0,1]],color);
    out.part='tori.'+side+'.hand';
    const grip=pose.grips?.[side];
    hand(out,arm,pose.tori,grip,side,color.map(value=>Math.min(1,value*1.12)),true);
   }
  }else person(out,pose.tori,performerColor,true,null,'tori');
  return new Float32Array(out);
 }
 for(const who of solo?['tori']:['tori','uke']){const rig=pose[who];disk(out,[rig.pelvis[0],.001,rig.pelvis[2]],.30,.38,[.20,.27,.27]);}
 // A gold sole ring distinguishes the working right foot from the supporting left.
 const r=pose.tori.legs.right.end;disk(out,[r[0],.004,r[2]],.09,.15,GOLD);
 person(out,pose.tori,performerColor,true,pose.grips);if(!solo){person(out,pose.uke,BLUE);
  const grasp=pose.grips?.left;if(grasp){
   const base=add(grasp.centre,mul(grasp.normal,.0585)),half=mul(grasp.axis,.032);
   ribbon(out,[sub(base,half),grasp.surface,add(base,half)],.027,grasp.normal,BLUE.map(v=>v*1.12));
  }
 }
 return new Float32Array(out);
}
// Collision QA consumes the same tube and palm/finger meshes as WebGL.
export function groundContactShapes(pose,prefix=null){const shapes=[];scene(pose,false,WHITE,shapes,prefix);return shapes.filter(p=>/^(tori|uke)\.(left|right)\./.test(p.id));}
function shader(gl,type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
export function createThrowRenderer(canvas){
 const gl=canvas.getContext('webgl',{alpha:false,antialias:true,preserveDrawingBuffer:true});
 if(!gl)throw Error('WebGL unavailable');
 const program=gl.createProgram(),vs=shader(gl,gl.VERTEX_SHADER,`
 attribute vec3 position;attribute vec3 normal;attribute vec3 color;
 uniform vec3 center;uniform vec3 cameraRight;uniform vec3 cameraUp;uniform vec3 cameraDepth;uniform vec2 scale;
 varying vec3 litColor;
 void main(){vec3 p=position-center;gl_Position=vec4(dot(p,cameraRight)*scale.x,dot(p,cameraUp)*scale.y,-dot(p,cameraDepth)/8.,1.);
 float light=.63+.37*max(0.,dot(normalize(normal),normalize(vec3(-.4,.85,.6))));litColor=color*light;}`),fs=shader(gl,gl.FRAGMENT_SHADER,`precision mediump float;varying vec3 litColor;void main(){gl_FragColor=vec4(litColor,1.);}`);
 gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 const buffer=gl.createBuffer();
 const locations=['position','normal','color'].map(name=>gl.getAttribLocation(program,name));
 gl.useProgram(program);
 for(const loc of locations)gl.enableVertexAttribArray(loc);
 gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 locations.forEach((loc,i)=>gl.vertexAttribPointer(loc,3,gl.FLOAT,false,36,i*12));
 const uniforms=Object.fromEntries(['cameraRight','cameraUp','cameraDepth','scale','center'].map(n=>[n,gl.getUniformLocation(program,n)]));
 gl.enable(gl.DEPTH_TEST);gl.clearColor(.105,.15,.175,1);
 let current=null,currentArms=null,data=null;
 return {
  draw(pose,{yaw=1.05,pitch=.22,solo=false,gold=false,center=[0,.84,0],extent:customExtent=null}={},practiceArms=null){
   const {width,height}=canvas.getBoundingClientRect();
   const ratio=Math.min(window.devicePixelRatio||1,1.5),w=Math.max(1,Math.round(width*ratio)),h=Math.max(1,Math.round(height*ratio));
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h);}
   const key=pose.id+':'+pose.time+':'+solo+':'+gold+':'+!!pose.resting;
   if(current!==key||currentArms!==practiceArms){
    data=scene(pose,solo,gold?GOLD:WHITE,null,null,practiceArms);
    gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);current=key;currentArms=practiceArms;
   }
   const depth=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)],right=[Math.cos(yaw),0,-Math.sin(yaw)],up=cross(depth,right);
   gl.uniform3fv(uniforms.center,center);gl.uniform3fv(uniforms.cameraRight,right);gl.uniform3fv(uniforms.cameraUp,up);gl.uniform3fv(uniforms.cameraDepth,depth);
   const extent=customExtent??Math.max(2.75,3.7*h/w);gl.uniform2f(uniforms.scale,2/(extent*w/h),2/extent);
   gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   gl.drawArrays(gl.TRIANGLES,0,data.length/9);
   canvas.dataset.time=pose.time.toFixed(4);canvas.dataset.technique=pose.id;canvas.dataset.solo=String(solo);canvas.dataset.resting=String(!!pose.resting);
  },
  dispose(){
   gl.deleteBuffer(buffer);
   gl.deleteProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);gl.getExtension('WEBGL_lose_context')?.loseContext();
  },
 };
}

// Looking down from +Y with forward (+Z) at the top makes -X screen-right.
export const projectThrowFoot=p=>[150-p[0]*92,145-p[2]*70];
export function drawFootMap(canvas,pose,labels){
 const ctx=canvas.getContext('2d');canvas.width=300;canvas.height=230;ctx.fillStyle='#ecebe1';ctx.fillRect(0,0,300,230);
 const point=projectThrowFoot;
 ctx.strokeStyle='#b8bdb1';ctx.lineWidth=1;ctx.setLineDash([3,4]);ctx.beginPath();ctx.moveTo(150,12);ctx.lineTo(150,218);ctx.stroke();ctx.setLineDash([]);
 for(const [who,color] of [['uke','#4c839e'],['tori','#383f3e']])for(const [side,leg] of Object.entries(pose[who].legs)){
  const [x,y]=point(leg.end);ctx.save();ctx.translate(x,y);ctx.rotate(pose[who].yaw);ctx.fillStyle=who==='tori'&&side==='right'?'#ad7429':color;
  ctx.globalAlpha=leg.end[1]>.12?.48:1;ctx.beginPath();ctx.ellipse(0,0,7,13,0,0,Math.PI*2);ctx.fill();ctx.restore();
  ctx.font='bold 11px sans-serif';ctx.fillStyle=color;ctx.textAlign='center';ctx.fillText(side==='right'?labels.right:labels.left,x+16,y+4);
 }
 ctx.fillStyle='#50594f';ctx.font='11px sans-serif';ctx.textAlign='left';ctx.fillText(labels.top,12,20);
 ctx.fillText(labels.lifted,12,215);
}
