import {add,mul} from '../src/throw-motion.js';
import {createThrowRenderer} from '../src/throw-render.js';
import {actorDragOffset,actorDragRotation,drawSkeleton,openPoseDocument,pickActor,rotateJoint} from './pose-geometry.js';
import {exportPoseGlb} from './pose-glb.js';
import {
 EDIT_POINTS,MAX_DURATION,applyPosePreset,createMotion,editorCamera,fitToMat,mirrorMotion,movePelvis,moveTarget,moveTorso,
 parseMotion,projectPoint,reachWithTorso,sampleMotion,setCorrectionKey,setKey,snapTime,solveActor,solvedPoints,targetPoint,translateActor,validateMotion,
} from './pose-motion.js';

const $=id=>document.getElementById(id);
const labels={
 pelvis:['골반','P'],chest:['가슴','C'],leftWrist:['왼손','LW'],rightWrist:['오른손','RW'],
 leftElbow:['왼팔꿈치','LE'],rightElbow:['오른팔꿈치','RE'],
 leftAnkle:['왼발','LF'],rightAnkle:['오른발','RF'],leftKnee:['왼무릎','LK'],rightKnee:['오른무릎','RK'],
};
const views={angle:[35,28],front:[0,0],side:[90,0],top:[0,90]};
const angles=['yaw','lean','sideLean','roll'];
const bodyAngles=['body-yaw','body-pitch','body-roll'];
const radians=value=>value*Math.PI/180;
const degrees=value=>Math.atan2(Math.sin(value),Math.cos(value))*180/Math.PI;
const clamp=(value,lo,hi)=>Math.max(lo,Math.min(hi,value));
const format=value=>value.toFixed(2);
const query=new URLSearchParams(location.search);
const useOssos=query.get('solver')==='ossos';
const workspaceNames={ekza:'Ekza 리그 편집',animstudio:'AnimStudio 모션 편집',openpose:'OpenPose 자세 편집',stykanimate:'StykAnimate 타임라인'};
const workspace=Object.hasOwn(workspaceNames,query.get('workspace'))?query.get('workspace'):'';
const DRAFT_KEY='just-judo.pose-editor.draft.v1'+(useOssos?'.ossos':workspace?'.'+workspace:'');
const POSE_BANK='just-judo.pose-editor.pose-library.v1';
const past=[],future=[];
const rigCache=new WeakMap(),stage=$('stage'),canvas=$('scene');
const actorHandles=[...$('actor-handles').querySelectorAll('[data-actor-handle]')];
let motion=createMotion(),time=0,selectedKey=0,revision=0,playing=false,speed=1,keySignature,keySelection;
let actor=$('actor').value,joint='pelvis',editMode='joint',isolate=false,pose,rigs,solved,camera,drag,animation,started;
let renderer,solveLimb,track='base',poseBank=[];

function status(message='',error=false){
 $('status').textContent=message;
 $('status').dataset.error=String(error);
}

if(window.parent!==window)document.querySelector('.candidate-link').hidden=true;
if(workspace){
 document.title=workspaceNames[workspace]+' · Just Judo';
 document.querySelector('h1').textContent=workspaceNames[workspace];
 for(const panel of document.querySelectorAll('[data-workspace]'))panel.hidden=!panel.dataset.workspace.split(' ').includes(workspace);
}
if(useOssos){
 document.title='Ossos 포즈 편집기 · Just Judo';
 document.querySelector('h1').textContent='Ossos 포즈 편집기';
 try { ({solveWithOssos:solveLimb}=await import('./pose-ossos.js')); }
 catch { status('로컬 Ossos 모듈을 열 수 없습니다.',true); }
}
if(!useOssos||solveLimb){
 try { renderer=createThrowRenderer(canvas,{editor:true}); }
 catch { status('이 브라우저에서 WebGL을 열 수 없습니다.',true); }
}

const handles=Object.fromEntries(EDIT_POINTS.map(name=>{
 const [label,short]=labels[name];
 const option=new Option(label,name);
 $('joint').add(option);
 const button=document.createElement('button');
 button.type='button';
 button.className='handle';
 button.dataset.joint=name;
 button.textContent=short;
 button.title=label;
 button.setAttribute('aria-label',label);
 $('handles').append(button);
 return [name,button];
}));

const correctionTrack=()=>track==='correction';
const activeFrames=()=>correctionTrack()?motion.correction?.frames??[]:motion.frames;
const sample=(at=time)=>sampleMotion(motion,at,{correction:playing||correctionTrack(),
 weight:!playing&&correctionTrack()?1:motion.correction?.weight??1});
const wrapTrack=frames=>correctionTrack()?{...motion,correction:{weight:motion.correction?.weight??1,frames}}:{...motion,frames};
const selectedFrame=()=>activeFrames().find(frame=>frame.time===selectedKey);

function syncTimeline(){
 $('time').max=$('scrubber').max=motion.duration;
 $('scrubber').value=time;
 if(document.activeElement!==$('time'))$('time').value=format(time);
 if(document.activeElement!==$('duration'))$('duration').value=format(motion.duration);
 $('move-key').disabled=selectedKey===null||selectedKey===snapTime(time);
 const frames=activeFrames(),key=selectedFrame();
 $('remove-key').disabled=(!correctionTrack()&&frames.length<=1)||selectedKey===null;
 $('add-key').disabled=frames.length>=1000&&!frames.some(frame=>frame.time===snapTime(time));
 $('copy-key').disabled=!key||key.time===snapTime(time)||$('add-key').disabled;
 $('key-easing').disabled=!key;
 $('key-easing').value=key?.easing??'smooth';
 $('previous-key').disabled=!frames.some(key=>key.time<snapTime(time));
 $('next-key').disabled=!frames.some(key=>key.time>snapTime(time));
 $('layer-weight').value=Math.round((motion.correction?.weight??1)*100);
}

function drawKeys(){
 const frames=activeFrames();
 const signature=track+':'+frames.map(key=>key.time).join(',');
 if(keySignature!==signature){
  keySignature=signature;
  const keys=frames.map(key=>{
   const button=document.createElement('button');
   button.type='button';
   button.dataset.time=key.time;
   button.textContent=format(key.time)+'초';
   return button;
  });
  $('keys').replaceChildren(...keys);
 }else if(keySelection===selectedKey)return;
 keySelection=selectedKey;
 for(const key of $('keys').children)key.setAttribute('aria-pressed',String(Number(key.dataset.time)===selectedKey));
}

function rigFor(actorPose){
 if(!rigCache.has(actorPose))rigCache.set(actorPose,solveActor(actorPose,solveLimb));
 return rigCache.get(actorPose);
}

function positionHandle(button,point,width,height){
 const [x,y]=projectPoint(point,camera,width,height);
 button.style.left=x+'px';
 button.style.top=y+'px';
}

function draw(){
 const width=canvas.clientWidth,height=canvas.clientHeight;
 if(!width||!height)return;
 camera=editorCamera(radians($('camera-yaw').valueAsNumber),radians($('camera-pitch').valueAsNumber),width/height);
 camera.extent/=$('camera-zoom').valueAsNumber/100;
 pose=sample(time);
 rigs={tori:rigFor(pose.tori),uke:rigFor(pose.uke)};
 const solid=drawOverlay(rigs,width,height);
 const id='pose-editor-'+revision+':'+track+':'+playing;
 if(!solid)renderer?.draw({id,time,...rigs,ground:true},{...camera,groundActor:isolate?actor:null,preview:playing||!!drag,size:{width,height}});
 else{
  canvas.dataset.technique=id;
  canvas.dataset.time=time.toFixed(4);
 }
 $('handles').hidden=playing||editMode!=='joint'||(!renderer&&!solid);
 $('actor-handles').hidden=playing||editMode==='joint'||(!renderer&&!solid);
 if(playing){syncTimeline();return;}
 const rig=rigs[actor];
 solved=solvedPoints(rig);
 solved.chest=rig.at(0,.36);
 $('handles').dataset.actor=actor;
 if(editMode==='joint')for(const name of EDIT_POINTS){
  positionHandle(handles[name],solved[name],width,height);
  handles[name].setAttribute('aria-pressed',String(name===joint));
 }
 else for(const button of actorHandles){
  const id=button.dataset.actorHandle;
  button.hidden=isolate&&id!==actor;
  positionHandle(button,rigs[id].pelvis,width,height);
  button.setAttribute('aria-pressed',String(id===actor));
 }
 $('joint').value=joint;
 $('apply-fk').disabled=joint==='pelvis'||joint==='chest';
 for(const [i,value] of targetPoint(pose[actor],joint).entries())if(document.activeElement!==$('coord-'+i))$('coord-'+i).value=value.toFixed(3);
 for(const name of angles)if(document.activeElement!==$(name))$(name).value=formatAngle(pose[actor][name]);
 for(const [i,name] of bodyAngles.entries())if(document.activeElement!==$(name))$(name).value=formatAngle(pose[actor].rotation[i]);
 $('foot-angle-field').hidden=!joint.endsWith('Ankle');
 if(document.activeElement!==$('foot-angle'))$('foot-angle').value=formatAngle(pose[actor].footPitch[joint.startsWith('left')?0:1]);
 const side=joint.startsWith('left')?'left':'right';
 const limb=joint.endsWith('Wrist')?rig.arms[side]:joint.endsWith('Ankle')?rig.legs[side]:null;
 $('joint-hint').textContent=limb?.reachError>.005?`도달 한계 · 목표와 ${format(limb.reachError)}m 차이`:
  joint.endsWith('Elbow')||joint.endsWith('Knee')?'팔꿈치와 무릎은 굽히는 방향을 조정합니다.':'좌표 단위 m';
 syncTimeline();
}

function drawOverlay(rigs,width,height){
 const overlay=$('skeleton-overlay');
 const showOpenPose=workspace==='openpose'&&($('pose-overlay').checked||$('openpose-only').checked);
 const showStick=workspace==='stykanimate'&&$('stick-only').checked;
 const onion=workspace==='stykanimate'&&$('onion-skin').checked&&!playing;
 const solid=showStick||(showOpenPose&&$('openpose-only').checked);
 overlay.hidden=!(showOpenPose||showStick||onion);
 canvas.style.visibility=solid?'hidden':'visible';
 if(overlay.hidden)return false;
 const who=isolate?[actor]:['tori','uke'];
 const colors={tori:'#efbb63',uke:'#8fcfff'};
 const figures=[];
 if(onion){
  const frames=activeFrames(),previous=frames.findLast(key=>key.time<time),next=frames.find(key=>key.time>time);
  for(const [key,color] of [[previous,'#ce83be'],[next,'#93cbb0']])if(key){
   const ghost=sample(key.time);
   for(const id of who)figures.push({rig:rigFor(ghost[id]),color,alpha:.40});
  }
 }
 if(showOpenPose||showStick)for(const id of who)figures.push({rig:rigs[id],color:colors[id]});
 drawSkeleton(overlay,figures,camera,width,height,{fill:solid,body25:showOpenPose,grid:solid});
 return solid;
}

function pause(){
 if(!playing)return;
 cancelAnimationFrame(animation);
 playing=false;
 time=snapTime(time);
 $('play').textContent='재생';
}

function seek(value){
 pause();
 if(Number.isFinite(value)) time=clamp(snapTime(value),0,motion.duration);
 $('time').value=format(time);
 draw();
}

const snapshot=()=>({motion,time,selectedKey,track});

function syncHistory(){
 $('undo').disabled=!past.length;
 $('redo').disabled=!future.length;
}

function saveDraft(){
 try {
  localStorage.setItem(DRAFT_KEY,JSON.stringify(snapshot()));
  $('draft-status').textContent='';
 } catch {
  $('draft-status').textContent='브라우저에 초안을 저장할 수 없습니다. JSON으로 저장할 수 있습니다.';
 }
}

function remember(previous){
 past.push(previous);
 if(past.length>60)past.shift();
 future.length=0;
 syncHistory();
 saveDraft();
}

function renderState(state){
 ({motion,time,selectedKey}=state);
 if(state.track)track=state.track;
 $('layer-mode').value=track;
 revision++;
 drawKeys();
 draw();
}

function update(next,{at=time,selection=selectedKey,nextTrack=track}={}){
 const previous=snapshot();
 renderState({motion:next,time:clamp(snapTime(at),0,next.duration),selectedKey:selection,track:nextTrack});
 if(!drag)remember(previous);
}

function restoreHistory(from,to){
 if(!from.length||drag)return;
 pause();
 to.push(snapshot());
 status();
 renderState(from.pop());
 syncHistory();
 saveDraft();
}

$('undo').addEventListener('click',()=>restoreHistory(past,future));
$('redo').addEventListener('click',()=>restoreHistory(future,past));

function addKey(actors=sample()){
 pause();
 const keyTime=snapTime(time);
 const frames=activeFrames(),key=frames.find(key=>key.time===keyTime);
 if(frames.length>=1000&&!key){
  status('키프레임은 최대 1,000개까지 추가할 수 있습니다.',true);
  return;
 }
 if(actors===key?.actors){selectedKey=keyTime;drawKeys();draw();return;}
 update(correctionTrack()?setCorrectionKey(motion,keyTime,actors):setKey(motion,keyTime,actors),{selection:keyTime});
}

function edit(value){
 pause();
 if(workspace==='animstudio'&&!$('auto-key').checked&&!activeFrames().some(key=>key.time===time)){
  status('이 시간에 키를 추가한 뒤 자세를 수정하세요.',true);
  draw();
  return;
 }
 const actors=sample();
 status();
 addKey({...actors,[actor]:value(actors[actor])});
}

function tick(now){
 time=Math.min(motion.duration,(now-started)*speed/1000);
 if(time>=motion.duration)pause();
 draw();
 if(playing)animation=requestAnimationFrame(tick);
}

$('play').addEventListener('click',()=>{
 if(playing){pause();draw();return;}
 if(time>=motion.duration)time=0;
 playing=true;
 started=performance.now()-time*1000/speed;
 $('play').textContent='일시정지';
 animation=requestAnimationFrame(tick);
});
$('speed').addEventListener('change',event=>{
 speed=Number(event.target.value);
 if(playing)started=performance.now()-time*1000/speed;
});
$('time').addEventListener('change',event=>seek(event.target.valueAsNumber));
$('scrubber').addEventListener('input',event=>seek(event.target.valueAsNumber));
$('duration').addEventListener('change',event=>{
 pause();
 const duration=snapTime(event.target.valueAsNumber);
 if(!Number.isFinite(duration)||duration<.1||duration>MAX_DURATION||
  duration<Math.max(motion.frames.at(-1).time,motion.correction?.frames.at(-1)?.time??0)){
  status('길이는 0.1~120초이며 마지막 키프레임보다 짧을 수 없습니다.',true);
  event.target.value=format(motion.duration);
  draw();
  return;
 }
 status();
 event.target.value=format(duration);
 if(duration!==motion.duration)update({...motion,duration});
 else draw();
});

$('keys').addEventListener('click',event=>{
 const button=event.target.closest('[data-time]');
 if(!button)return;
 selectedKey=Number(button.dataset.time);
 drawKeys();
 seek(selectedKey);
});
$('add-key').addEventListener('click',()=>{status();addKey();});
$('move-key').addEventListener('click',()=>{
 pause();
 const next=snapTime(time);
 const frames=activeFrames(),key=selectedFrame();
 if(!key)return;
 if(frames.some(key=>key.time===next)){
  status('이 시간에는 이미 키프레임이 있습니다.',true);
  return;
 }
 status();
 const moved=[...frames.filter(frame=>frame!==key),{...key,time:next}].sort((a,b)=>a.time-b.time);
 update(wrapTrack(moved),{selection:next});
});
$('remove-key').addEventListener('click',()=>{
 pause();
 const frames=activeFrames().filter(key=>key.time!==selectedKey);
 status();
 update(wrapTrack(frames),{selection:null});
});

$('layer-mode').addEventListener('change',event=>{
 pause();
 track=event.target.value;
 selectedKey=activeFrames().find(key=>key.time===time)?.time??null;
 drawKeys();draw();
});
$('layer-weight').addEventListener('change',event=>{
 pause();
 update({...motion,correction:{frames:motion.correction?.frames??[],weight:event.target.valueAsNumber/100}});
});
function selectKey(key){
 if(!key)return;
 selectedKey=key.time;
 drawKeys();seek(key.time);
}
$('previous-key').addEventListener('click',()=>selectKey(activeFrames().findLast(key=>key.time<snapTime(time))));
$('next-key').addEventListener('click',()=>selectKey(activeFrames().find(key=>key.time>snapTime(time))));
$('copy-key').addEventListener('click',()=>{
 pause();
 const key=selectedFrame();
 if(!key)return;
 const next=snapTime(time),frames=activeFrames().filter(frame=>frame.time!==next);
 frames.push({...key,time:next});
 update(wrapTrack(frames.sort((a,b)=>a.time-b.time)),{selection:next});
});
$('key-easing').addEventListener('change',event=>{
 pause();
 const frames=activeFrames().map(frame=>frame.time===selectedKey?{...frame,easing:event.target.value}:frame);
 update(wrapTrack(frames));
});

$('actor').addEventListener('change',event=>{endDrag();actor=event.target.value;draw();});
$('isolate').addEventListener('click',event=>{
 isolate=!isolate;
 event.currentTarget.setAttribute('aria-pressed',String(isolate));
 draw();
});
$('joint').addEventListener('change',event=>{joint=event.target.value;draw();});

const modes=document.querySelectorAll('[data-edit-mode]');
function selectEditMode(mode){
 endDrag();
 editMode=mode;
 stage.dataset.editMode=mode;
 for(const button of modes)button.setAttribute('aria-pressed',String(button.dataset.editMode===mode));
 const hint=$('mouse-hint');
 hint.textContent=mode==='move'?'드래그로 매트 위 이동 · Shift를 누른 채 드래그하면 높이 조절':
  mode==='rotate'?'가로로 돌리기 · 세로로 기울이기 · Shift를 누른 채 드래그하면 좌우로 기울이기':'몸을 끌어 이동 · 관절 점을 끌어 자세 조정';
 draw();
}
for(const button of modes)button.addEventListener('click',()=>selectEditMode(button.dataset.editMode));
for(const button of actorHandles)button.addEventListener('click',()=>{
 actor=$('actor').value=button.dataset.actorHandle;
 draw();
});

function moveEditPoint(actorPose,name,target){
 if(name==='pelvis')return movePelvis(actorPose,target,$('plant-feet').checked);
 if(name==='chest')return moveTorso(actorPose,target);
 if(name.endsWith('Wrist')&&$('follow-torso').checked)return reachWithTorso(actorPose,name,target);
 return moveTarget(actorPose,name,target);
}

function endDrag(cancel=false){
 if(!drag)return;
 const {before,id,frame}=drag;
 if(frame)cancelAnimationFrame(frame);
 if(!cancel)applyPendingDrag();
 drag=null;
 stage.dataset.dragging='false';
 if(stage.hasPointerCapture(id))stage.releasePointerCapture(id);
 if(motion!==before.motion){
  if(cancel){renderState(before);return;}
  remember(before);
 }
 draw();
}

for(const [name,button] of Object.entries(handles)){
 button.addEventListener('click',()=>{joint=name;draw();});
}

stage.addEventListener('pointerdown',event=>{
 if(event.button!==0||drag||!rigs)return;
 const {left,top,width,height}=stage.getBoundingClientRect();
 const button=event.target.closest('button');
 const jointDrag=editMode==='joint'&&button?.dataset.joint;
 const mode=jointDrag?'joint':editMode==='rotate'?'rotate':'move';
 if(jointDrag){
  if(!solved)return;
  joint=button.dataset.joint;
 }else{
  const visible=isolate?{[actor]:rigs[actor]}:rigs;
  const picked=button?.dataset.actorHandle??pickActor(visible,camera,width,height,event.clientX-left,event.clientY-top);
  if(!picked)return;
  actor=$('actor').value=picked;
 }
 pause();
 const actorPose=sample()[actor];
 let point;
 if(jointDrag)point=joint.endsWith('Elbow')||joint.endsWith('Knee')?solved[joint]:targetPoint(actorPose,joint);
 drag={id:event.pointerId,x:event.clientX,y:event.clientY,point,camera,height,mode,
  modifier:event.shiftKey,before:snapshot(),actorPose,joint,frame:0,pending:null};
 event.preventDefault();
 button?.focus({preventScroll:true});
 stage.setPointerCapture(event.pointerId);
 stage.dataset.dragging='true';
 draw();
});

function applyPendingDrag(){
 if(!drag?.pending)return;
 const {pending:{dx,dy},camera,height,point,mode,modifier,actorPose,joint}=drag;
 drag.pending=null;
 if(mode==='move'){
  edit(()=>translateActor(actorPose,actorDragOffset(camera,dx,dy,height,modifier)));
 }else if(mode==='rotate'){
  edit(()=>({...actorPose,rotation:actorDragRotation(actorPose.rotation,dx,dy,height,modifier)}));
 }else{
  const scale=camera.extent/height;
  const offset=add(mul(camera.right,dx*scale),mul(camera.up,-dy*scale));
  edit(()=>moveEditPoint(actorPose,joint,add(point,offset)));
 }
}

stage.addEventListener('pointermove',event=>{
 if(drag?.id!==event.pointerId)return;
 const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
 if(!drag.moved&&Math.hypot(dx,dy)<2)return;
 drag.moved=true;
 drag.pending={dx,dy};
 if(!drag.frame)drag.frame=requestAnimationFrame(()=>{
  if(!drag)return;
  drag.frame=0;
  applyPendingDrag();
 });
});
stage.addEventListener('pointerup',event=>{if(drag?.id===event.pointerId)endDrag();});
stage.addEventListener('pointercancel',event=>{if(drag?.id===event.pointerId)endDrag(true);});
stage.addEventListener('lostpointercapture',event=>{if(drag?.id===event.pointerId)endDrag();});
window.addEventListener('pose-lab-deactivate',()=>{endDrag();pause();draw();});

document.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&drag){endDrag(true);event.preventDefault();return;}
 if(event.target.closest('input,select,textarea,[contenteditable]')||!(event.ctrlKey||event.metaKey)||event.altKey)return;
 const key=event.key.toLowerCase();
 if(key!=='z'&&key!=='y')return;
 event.preventDefault();
 const redo=key==='y'||event.shiftKey;
 if(redo)restoreHistory(future,past);
 else restoreHistory(past,future);
});

for(let i=0;i<3;i++)$('coord-'+i).addEventListener('change',event=>{
 const input=event.target,value=input.valueAsNumber;
 const target=targetPoint(pose[actor],joint);
 if(Number.isFinite(value))target[i]=clamp(value,-8,8);
 input.value=target[i].toFixed(3);
 if(Number.isFinite(value))edit(actorPose=>moveEditPoint(actorPose,joint,target));
});

function formatAngle(value){
 return Number(degrees(value).toFixed(1)).toString();
}

function bindAngle(name,read,write){
 $(name).addEventListener('change',event=>{
  const input=event.target,value=input.valueAsNumber;
  const previous=read(pose[actor]);
  const angle=Number.isFinite(value)?radians(clamp(value,-180,180)):previous;
  input.value=formatAngle(angle);
  if(Math.abs(angle-previous)>1e-9)edit(actorPose=>write(actorPose,angle));
 });
}

for(const name of angles)bindAngle(name,pose=>pose[name],(pose,value)=>({...pose,[name]:value}));
for(const [i,name] of bodyAngles.entries()){
 bindAngle(name,pose=>pose.rotation[i],(pose,value)=>({...pose,rotation:pose.rotation.map((angle,axis)=>axis===i?value:angle)}));
}
bindAngle('foot-angle',pose=>pose.footPitch[joint.startsWith('left')?0:1],(pose,value)=>({...pose,footPitch:pose.footPitch.map((angle,i)=>i===(joint.startsWith('left')?0:1)?value:angle)}));
$('pose-preset').addEventListener('change',event=>{
 const preset=event.target.value;
 edit(actorPose=>applyPosePreset(actorPose,preset));
 event.target.value='';
});
$('fit-mat').addEventListener('click',()=>edit(fitToMat));

const viewButtons=document.querySelectorAll('[data-view]');
function syncView(){
 for(const button of viewButtons){
  const [yaw,pitch]=views[button.dataset.view];
  button.setAttribute('aria-pressed',String(yaw===$('camera-yaw').valueAsNumber&&pitch===$('camera-pitch').valueAsNumber));
 }
 draw();
}
for(const button of viewButtons)button.addEventListener('click',()=>{
 const [yaw,pitch]=views[button.dataset.view];
 $('camera-yaw').value=yaw;
 $('camera-pitch').value=pitch;
 syncView();
});
for(const id of ['camera-yaw','camera-pitch','camera-zoom'])$(id).addEventListener('input',syncView);

$('mirror').addEventListener('click',()=>{pause();status('모든 키프레임을 좌우 반전했습니다.');update(mirrorMotion(motion));});
$('new-motion').addEventListener('click',()=>{pause();status();update(createMotion(),{at:0,selection:0,nextTrack:'base'});});

function download(blob,filename){
 const url=URL.createObjectURL(blob);
 const link=document.createElement('a');
 link.href=url;
 link.download=filename;
 link.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
const downloadJSON=(data,filename)=>download(new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'}),filename);

$('export').addEventListener('click',()=>downloadJSON(motion,'pose-motion.json'));
$('export-glb').addEventListener('click',()=>{
 try { download(new Blob([exportPoseGlb(motion)],{type:'model/gltf-binary'}),'pose-skeleton.glb'); }
 catch { status('3D 뼈대 GLB를 저장할 수 없습니다.',true); }
});
$('import').addEventListener('click',()=>$('file').click());
$('file').addEventListener('change',async event=>{
 const file=event.target.files[0];
 event.target.value='';
 if(!file)return;
 try {
  if(file.size>3_000_000)throw Error('JSON 파일 크기가 3MB를 초과합니다.');
  const next=parseMotion(await file.text());
  pause();
  const firstKey=next.frames[0].time;
  update(next,{at:firstKey,selection:firstKey,nextTrack:'base'});
  status(`키프레임 ${next.frames.length}개를 열었습니다.`);
 } catch(error){
  status(error instanceof SyntaxError?'JSON 파일을 읽을 수 없습니다.':error.message,true);
 }
});

for(const id of ['pose-overlay','openpose-only','onion-skin','stick-only'])$(id).addEventListener('change',draw);
function skeletonExportData(){
 const colors={tori:'#efbb63',uke:'#8fcfff'};
 return (isolate?[actor]:['tori','uke']).map(id=>({rig:solveActor(pose[id],solveLimb),color:colors[id]}));
}
$('openpose-json').addEventListener('click',()=>{
 const canvas=$('scene');
 downloadJSON(openPoseDocument(skeletonExportData().map(entry=>entry.rig),camera,canvas.clientWidth,canvas.clientHeight),'pose-body25.json');
});
$('openpose-png').addEventListener('click',()=>{
 const canvas=document.createElement('canvas'),scene=$('scene');
 drawSkeleton(canvas,skeletonExportData(),camera,scene.clientWidth,scene.clientHeight,{fill:true,body25:true,background:'#000'});
 canvas.toBlob(blob=>{if(blob)download(blob,'pose-body25.png');},'image/png');
});

$('apply-fk').addEventListener('click',()=>{
 const angle=$('fk-angle').valueAsNumber;
 if(!Number.isFinite(angle)||joint==='pelvis'||joint==='chest')return;
 const axes={x:[1,0,0],y:[0,1,0],z:[0,0,1]};
 edit(actorPose=>rotateJoint(actorPose,joint,$('fk-segment').value,axes[$('fk-axis').value],radians(clamp(angle,-180,180))));
});

function showPoseBank(){
 $('saved-poses').replaceChildren(...poseBank.map(({name},i)=>new Option(name,String(i))));
 $('load-pose').disabled=$('delete-pose').disabled=!poseBank.length;
}
function savePoseBank(next){
 try {
  localStorage.setItem(POSE_BANK,JSON.stringify(next));
  poseBank=next;
  showPoseBank();
  return true;
 } catch {
  status('브라우저에 포즈를 저장할 수 없습니다.',true);
  return false;
 }
}
$('save-pose').addEventListener('click',()=>{
 const name=$('pose-name').value.trim();
 if(!name){$('pose-name').focus();return;}
 const bank=poseBank.filter(entry=>entry.name!==name);
 if(bank.length>=40){status('포즈는 최대 40개까지 저장할 수 있습니다.',true);return;}
 if(savePoseBank([...bank,{name,actor,pose:sample()}])){
  $('saved-poses').value=String(poseBank.length-1);
  $('pose-name').value='';
  status();
 }
});
$('load-pose').addEventListener('click',()=>{
 const entry=poseBank[Number($('saved-poses').value)];
 if(entry)edit(current=>{
  const saved=entry.pose[entry.actor], [x,,z]=current.joints.pelvis;
  return moveTarget(saved,'pelvis',[x,saved.joints.pelvis[1],z]);
 });
});
$('delete-pose').addEventListener('click',()=>savePoseBank(poseBank.filter((_,i)=>i!==Number($('saved-poses').value))));

if(workspace==='ekza'){
 try {
  const saved=JSON.parse(localStorage.getItem(POSE_BANK)??'[]');
  if(!Array.isArray(saved))throw Error('Invalid pose library');
  poseBank=saved.slice(0,40).map(entry=>{
   if(typeof entry.name!=='string'||!['tori','uke'].includes(entry.actor))throw Error('Invalid saved pose');
   const data=validateMotion({version:1,duration:1,frames:[{time:0,actors:entry.pose}]});
   return {...entry,pose:data.frames[0].actors};
  });
 } catch { status('저장된 포즈를 불러올 수 없습니다.',true); }
 showPoseBank();
}

try {
 const saved=localStorage.getItem(DRAFT_KEY);
 if(saved){
  const draft=JSON.parse(saved);
  motion=validateMotion(draft.motion);
  time=Number.isFinite(draft.time)?clamp(snapTime(draft.time),0,motion.duration):motion.frames[0].time;
  track=workspace==='animstudio'&&draft.track==='correction'?'correction':'base';
  $('layer-mode').value=track;
  selectedKey=activeFrames().some(key=>key.time===draft.selectedKey)?draft.selectedKey:null;
  if(renderer)status('이 브라우저의 초안을 불러왔습니다.');
 }
} catch {
 $('draft-status').textContent='브라우저 초안을 불러올 수 없습니다.';
}

drawKeys();
new ResizeObserver(draw).observe($('scene'));
draw();
