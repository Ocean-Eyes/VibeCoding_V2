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
function jacket(out,rig,color){
 const rows=JACKET_ROWS,rings=rows.map(([y,rx,rz])=>circle.map(([c,s])=>rig.at(rx*c,y,rz*s))),normals=rows.map(([,rx,rz])=>circle.map(([c,s])=>unit(add(mul(rig.right,c/rx),mul(rig.forward,s/rz)))));
 for(let i=1;i<rows.length;i++)for(let j=0;j<16;j++){const k=(j+1)%16;triangle(out,rings[i-1][j],rings[i][j],rings[i][k],color,[normals[i-1][j],normals[i][j],normals[i][k]]);triangle(out,rings[i-1][j],rings[i][k],rings[i-1][k],color,[normals[i-1][j],normals[i][k],normals[i-1][k]]);}
 for(let j=0;j<16;j++){const k=(j+1)%16;triangle(out,rig.at(0,.49),rings[3][j],rings[3][k],color);}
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
function drawRings(out,rings,color,closed=true){
 for(let i=1;i<rings.length;i++)for(let j=0;j<rings[i].length-Number(!closed);j++){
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

// Keep the editor's plain head and joint profile under the judogi.
const FIGURE_PROFILE=[
 [-.145,0,0,-.005],[-.12,.133,.083,-.009],[-.075,.176,.112,-.016],
 [0,.199,.126,-.012],[.045,.191,.117,-.010],[.100,.180,.108,-.008],[.175,.167,.100,-.004],
 [.285,.190,.124,.001],[.375,.218,.134,.004],[.445,.226,.121,.001],
 [.487,.201,.100,-.006],[.518,.135,.076,-.005],[.548,.071,.058,.005],
 [.581,.051,.052,.011],[.607,.048,.054,.017],[.633,.061,.073,.022],
 [.660,.077,.087,.013],[.704,.081,.093,.002],[.749,.076,.088,-.007],
 [.781,.057,.069,-.010],[.798,.029,.037,-.010],[.804,0,0,-.010],
];

function editorTorso(out,rig,color){
 const rings=FIGURE_PROFILE.map(([height,width,depth,offset],i)=>{
  const before=FIGURE_PROFILE[Math.max(0,i-1)],after=FIGURE_PROFILE[Math.min(i+1,FIGURE_PROFILE.length-1)];
  const span=after[0]-before[0];
  return circle.map(([x,z])=>{
   const side=x*depth,front=z*width;
   const slope=(side*x*(after[1]-before[1])+front*(z*(after[2]-before[2])+after[3]-before[3]))/span;
   const normal=width?unit(add(add(mul(rig.right,side),mul(rig.forward,front)),mul(rig.up,-slope))):
    mul(rig.up,i===0?-1:1);
   return {point:rig.at(x*width,height,z*depth+offset),normal};
  });
 });
 for(let i=1;i<rings.length;i++){
  const height=FIGURE_PROFILE[i][0];
  const material=height>.548?SKIN:height>.045&&height<=.1?BELT:color;
  drawRings(out,[rings[i-1],rings[i]],material);
 }

 const opening=[[.33,0],[.375,.030],[.445,.061],[.487,.066],[.518,.060],[.548,.047]];
 const front=(x,height,lift)=>{
  const upper=FIGURE_PROFILE.findIndex(row=>row[0]>=height);
  const [y0,w0,d0,z0]=FIGURE_PROFILE[upper-1], [y1,w1,d1,z1]=FIGURE_PROFILE[upper];
  const t=(height-y0)/(y1-y0),width=w0+(w1-w0)*t,depth=d0+(d1-d0)*t;
  const z=(z0+(z1-z0)*t)+depth*Math.sqrt(Math.max(0,1-(x/width)**2));
  return rig.at(x,height,z+lift);
 };
 const normal=rig.forward;
 const panel=(path,material,lift)=>drawRings(out,path.map(([height,left,right])=>
  Array.from({length:7},(_,i)=>({point:front(left+(right-left)*i/6,height,lift),normal}))),material,false);
 panel(opening.map(([height,width])=>[height,-width,width]),SKIN,.003);
 const trim=color.map(value=>Math.min(1,value*1.08+.035));
 const underlap=opening.map(([height,width])=>[height,width-.003,width+.027]);
 const overlap=opening.map(([height,width])=>[height,-width-.027,-width+.003]);
 overlap.unshift([.100,.076,.106],[.175,.050,.080],[.285,-.002,.028]);
 panel(underlap,trim,.008);
 panel(overlap,trim,.010);
 const knot=front(0,.075,.022);
 ellipsoid(out,knot,[.036,.025,.016],[rig.right,rig.up,rig.forward],BELT);
 for(const side of [-1,1]){
  ribbon(out,[knot,front(side*.046,.014,.020),front(side*.081,-.061,.015)],.034,normal,BELT);
 }
}

function editorArm(out,rig,arm,side,color){
 const upper=unit(sub(arm.joint,arm.root)),lower=unit(sub(arm.end,arm.joint));
 const shoulder=rig.at(side==='left'?-.146:.146,.463);
 const across=cross(upper,lower);
 const reference=Math.abs(dot(upper,rig.forward))<.9?rig.forward:rig.right;
 const lateral=unit(Math.hypot(...across)>.001?across:cross(upper,reference));
 const before=sub(arm.joint,mul(upper,.092)),after=add(arm.joint,mul(lower,.092));
 const nodes=[
  [shoulder,upper,0],[sub(arm.root,mul(upper,.033)),upper,.043],
  [arm.root,upper,.065],[add(arm.root,mul(upper,.057)),upper,.075],
  [add(arm.root,mul(upper,.134)),upper,.069],
  [before,upper,.053],
 ];
 for(const t of [.25,.5,.75]){
  const q=1-t;
  const point=add(add(mul(before,q*q),mul(arm.joint,2*q*t)),mul(after,t*t));
  nodes.push([point,unit(add(mul(upper,q),mul(lower,t))),.050]);
 }
 nodes.push([after,lower,.050],[add(arm.joint,mul(lower,.17)),lower,.048],
  [sub(arm.end,mul(lower,.039)),lower,.043],[sub(arm.end,mul(lower,.031)),lower,.034],[arm.end,lower,.031]);
 const rings=nodes.map(([center,axis,radius])=>{
  const radial=cross(axis,lateral);
  return circle.map(([x,z])=>{
   const normal=add(mul(lateral,x),mul(radial,z));
   return {point:add(center,mul(normal,radius)),normal};
  });
 });
 drawRings(out,rings.slice(0,-2),color);
 drawRings(out,rings.slice(-3,-1),color.map(value=>value*.85));
 drawRings(out,rings.slice(-2),SKIN);
 ellipsoid(out,add(arm.end,mul(lower,.025)),[.034,.058,.027],[lateral,lower,cross(lower,lateral)],SKIN);
}

function editorPerson(out,rig,color){
 editorTorso(out,rig,color);
 for(const [side,leg] of Object.entries(rig.legs)){
  trousers(out,leg,color,rig.at(side==='left'?-.113:.113,.025,-.009));
  const foot=footGeometry(rig,leg);
  ellipsoid(out,foot.center,BODY_SIZE.foot,foot.basis,SKIN);
 }
 for(const [side,arm] of Object.entries(rig.arms))editorArm(out,rig,arm,side,color);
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
export function actorFloor(rig){
 const vertices=[];
 editorPerson(vertices,rig,WHITE);
 let floor=Infinity;
 for(let i=1;i<vertices.length;i+=9)floor=Math.min(floor,vertices[i]);
 return floor;
}
function disk(out,center,rx,rz,color){for(let i=0;i<16;i++){const j=(i+1)%16;triangle(out,center,add(center,[circle[i][0]*rx,0,circle[i][1]*rz]),add(center,[circle[j][0]*rx,0,circle[j][1]*rz]),color);}}
function drawMat(out){
 const mat=[.25,.33,.32];out.part='mat';
 triangle(out,[-2.8,-.006,-2.8],[2.8,-.006,-2.8],[2.8,-.006,2.8],mat);triangle(out,[-2.8,-.006,-2.8],[2.8,-.006,2.8],[-2.8,-.006,2.8],mat);
 for(let x=-2.5;x<=2.5;x+=.5){tube(out,[x,-.002,-2.5],[x,-.002,2.5],.002,.002,[.36,.43,.40],4);tube(out,[-2.5,-.002,x],[2.5,-.002,x],.002,.002,[.36,.43,.40],4);}
}
function scene(pose,solo,performerColor=WHITE,shapes=null,only=null,groundActor=null){
 const out=[];out.shapes=shapes;out.only=only;drawMat(out);
 if(pose.ground){
  if(groundActor!=='tori')person(out,pose.uke,BLUE,false,pose.ukeGrips,'uke');
  if(groundActor==='uke'||pose.resting)return new Float32Array(out);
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
export function createThrowRenderer(canvas,{editor=false}={}){
 const gl=canvas.getContext('webgl',{alpha:false,antialias:true,preserveDrawingBuffer:true});
 if(!gl)throw Error('WebGL unavailable');
 const program=gl.createProgram(),vs=shader(gl,gl.VERTEX_SHADER,`
 attribute vec3 position;attribute vec3 normal;attribute vec3 color;
 uniform vec3 center;uniform vec3 cameraRight;uniform vec3 cameraUp;uniform vec3 cameraDepth;uniform vec2 scale;
 varying vec3 litColor;
 void main(){vec3 p=position-center;gl_Position=vec4(dot(p,cameraRight)*scale.x,dot(p,cameraUp)*scale.y,-dot(p,cameraDepth)/8.,1.);
 float light=.63+.37*max(0.,dot(normalize(normal),normalize(vec3(-.4,.85,.6))));litColor=color*light;}`),fs=shader(gl,gl.FRAGMENT_SHADER,`precision mediump float;varying vec3 litColor;void main(){gl_FragColor=vec4(litColor,1.);}`);
 gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 const buffer=editor?null:gl.createBuffer();
 const locations=['position','normal','color'].map(name=>gl.getAttribLocation(program,name));
 gl.useProgram(program);
 for(const loc of locations)gl.enableVertexAttribArray(loc);
 function bind(vertices){
  gl.bindBuffer(gl.ARRAY_BUFFER,vertices);
  locations.forEach((loc,i)=>gl.vertexAttribPointer(loc,3,gl.FLOAT,false,36,i*12));
 }
 if(buffer)bind(buffer);
 const actors=editor?Object.fromEntries(['mat','tori','uke'].map(id=>[id,{buffer:gl.createBuffer(),rig:null,count:0}])):null;
 function prepare(part,vertices,usage){
  bind(part.buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),usage);
  part.count=vertices.length/9;
 }
 if(actors){const mat=[];drawMat(mat);prepare(actors.mat,mat,gl.STATIC_DRAW);}
 const uniforms=Object.fromEntries(['cameraRight','cameraUp','cameraDepth','scale','center'].map(n=>[n,gl.getUniformLocation(program,n)]));
 gl.enable(gl.DEPTH_TEST);gl.clearColor(.105,.15,.175,1);
 let current=null,data=null;
 return {
  draw(pose,{yaw=1.05,pitch=.22,solo=false,gold=false,groundActor=null,center=[0,.84,0],extent:customExtent=null,preview=false,size=null}={}){
   const {width,height}=size??canvas.getBoundingClientRect();
   const ratio=Math.min(window.devicePixelRatio||1,preview?1:1.5),w=Math.max(1,Math.round(width*ratio)),h=Math.max(1,Math.round(height*ratio));
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h);}
   if(!actors){
    const key=pose.id+':'+pose.time+':'+solo+':'+gold+':'+groundActor+':'+!!pose.resting;
    if(current!==key){data=scene(pose,solo,gold?GOLD:WHITE,null,null,groundActor);gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);current=key;}
   }
   const depth=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)],right=[Math.cos(yaw),0,-Math.sin(yaw)],up=cross(depth,right);
   gl.uniform3fv(uniforms.center,center);gl.uniform3fv(uniforms.cameraRight,right);gl.uniform3fv(uniforms.cameraUp,up);gl.uniform3fv(uniforms.cameraDepth,depth);
   const extent=customExtent??Math.max(2.75,3.7*h/w);gl.uniform2f(uniforms.scale,2/(extent*w/h),2/extent);
   gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   if(actors){
    const mat=actors.mat;
    bind(mat.buffer);gl.drawArrays(gl.TRIANGLES,0,mat.count);
    for(const id of ['uke','tori']){
     if(groundActor&&groundActor!==id)continue;
     const part=actors[id],rig=pose[id];
     if(part.rig!==rig){
      const vertices=[];
      editorPerson(vertices,rig,id==='tori'?GOLD:[.32,.57,.72]);
      prepare(part,vertices,gl.DYNAMIC_DRAW);
      part.rig=rig;
     }else bind(part.buffer);
     gl.drawArrays(gl.TRIANGLES,0,part.count);
    }
   }else gl.drawArrays(gl.TRIANGLES,0,data.length/9);
   canvas.dataset.time=pose.time.toFixed(4);canvas.dataset.technique=pose.id;canvas.dataset.solo=String(solo);canvas.dataset.resting=String(!!pose.resting);
  },
  dispose(){
   if(actors)for(const part of Object.values(actors))gl.deleteBuffer(part.buffer);
   else gl.deleteBuffer(buffer);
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
