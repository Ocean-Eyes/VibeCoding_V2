import {add,dot,mul,sub,unit} from '../src/throw-motion.js';
import {bodyPoints,BODY_LINKS} from './pose-geometry.js';
import {ACTORS,sampleMotion,snapTime,solveActor} from './pose-motion.js';

const bones=BODY_LINKS.slice(0,14);
const radii=[.083,.048,.045,.037,.048,.045,.037,.06,.055,.047,.06,.055,.047,.065];
const colors=[[.91,.68,.32,1],[.23,.48,.62,1]];

function boneTransforms(actors){
 return ACTORS.flatMap(actor=>{
  const points=bodyPoints(solveActor(actors[actor]));
  return bones.map(([a,b],i)=>{
   const direction=sub(points[b],points[a]),[x,y,z]=unit(direction);
   const rotation=y<-.999999?[1,0,0,0]:unit([z,0,-x,1+y]);
   return {translation:mul(add(points[a],points[b]),.5),rotation,scale:[radii[i],Math.hypot(...direction),radii[i]]};
  });
 });
}

export function exportPoseGlb(motion){
 const json={asset:{version:'2.0',generator:'Just Judo Pose Editor'},scene:0,scenes:[{nodes:[0,1]}],
  nodes:[{name:'Gold',children:[]},{name:'Blue',children:[]}],meshes:[],materials:[],bufferViews:[],accessors:[],buffers:[],animations:[]};
 const blocks=[];
 let length=0;
 function accessor(data,type,extents={}){
  const offset=length;
  length+=Math.ceil(data.byteLength/4)*4;
  const view=json.bufferViews.push({buffer:0,byteOffset:offset,byteLength:data.byteLength})-1;
  blocks.push([new Uint8Array(data.buffer),offset]);
  const size={SCALAR:1,VEC3:3,VEC4:4}[type];
  return json.accessors.push({bufferView:view,componentType:data instanceof Uint16Array?5123:5126,type,count:data.length/size,...extents})-1;
 }
 const points=[],triangles=[];
 for(let i=0;i<8;i++){
  const angle=i*Math.PI/4,x=Math.cos(angle),z=Math.sin(angle);
  points.push(x,-.5,z,x,.5,z);
  const a=2*i,b=2*((i+1)%8);
  triangles.push(a,b,b+1,a,b+1,a+1);
 }
 for(let i=1;i<7;i++)triangles.push(0,2*i+2,2*i,1,2*i+1,2*i+3);
 const position=accessor(Float32Array.from(points),'VEC3',{min:[-1,-.5,-1],max:[1,.5,1]});
 const indices=accessor(Uint16Array.from(triangles),'SCALAR');
 for(const color of colors){
  const material=json.materials.push({doubleSided:true,pbrMetallicRoughness:{baseColorFactor:color,metallicFactor:0}})-1;
  json.meshes.push({primitives:[{attributes:{POSITION:position},indices,material}]});
 }

 const times=[...new Set([0,motion.duration,...motion.frames.map(key=>key.time),...(motion.correction?.frames??[]).map(key=>key.time),
  ...Array.from({length:Math.ceil(motion.duration*12)},(_,i)=>snapTime(i/12))])].filter(t=>t<=motion.duration).sort((a,b)=>a-b);
 const frames=times.map(time=>boneTransforms(sampleMotion(motion,time)));
 const timeAccessor=accessor(Float32Array.from(times),'SCALAR',{min:[0],max:[times.at(-1)]});
 const animation={name:'Pose timeline',samplers:[],channels:[]};
 for(const [index,start] of frames[0].entries()){
  const actor=Math.floor(index/bones.length),link=bones[index%bones.length];
  const node=json.nodes.push({name:ACTORS[actor]+'_'+link.join('_'),mesh:actor,...start})-1;
  json.nodes[actor].children.push(node);
  for(const path of ['translation','rotation','scale']){
   let previous;
   const values=frames.flatMap(frame=>{
    let key=frame[index][path];
    if(path==='rotation'&&previous&&dot(previous,key)<0)key=mul(key,-1);
    previous=key;
    return key;
   });
   const output=accessor(Float32Array.from(values),path==='rotation'?'VEC4':'VEC3');
   const sampler=animation.samplers.push({input:timeAccessor,output,interpolation:'LINEAR'})-1;
   animation.channels.push({sampler,target:{node,path}});
  }
 }
 json.animations.push(animation);
 json.buffers.push({byteLength:length});
 const metadata=new TextEncoder().encode(JSON.stringify(json));
 const jsonLength=Math.ceil(metadata.length/4)*4,total=28+jsonLength+length;
 const out=new Uint8Array(total),header=new DataView(out.buffer);
 for(const [offset,value] of [[0,0x46546c67],[4,2],[8,total],[12,jsonLength],[16,0x4e4f534a],
  [20+jsonLength,length],[24+jsonLength,0x004e4942]])header.setUint32(offset,value,true);
 out.fill(0x20,20,20+jsonLength);
 out.set(metadata,20);
 for(const [data,offset] of blocks)out.set(data,28+jsonLength+offset);
 return out;
}
