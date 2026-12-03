import {tr} from './i18n.js';
import {createCameraPlayback} from './camera-playback.js';
import {connectPhoneCamera,cancelPhoneCamera,releaseCamera,onCameraEnded} from './phone-camera-host.js';
import {BELT_STEPS,sourcePTS,trackedPlacement} from './belt-sequence.js';
import {beltAnchor} from './belt-geometry.js';
import {loadBeltSource} from './belt-source.js';
import {sampleRenderFrame} from './belt-interpolation.js';
import {lessonMotion as paperMotion} from './belt-volume-motion.js';
import {drawPaperMotion} from './paper-scene.js';
import {drawPaperOpeningCue} from './paper-inspection.js';
import {createBeltTimeline} from './belt-timeline.js';
import {createDetailCamera} from './belt-view-camera.js';
import {drawBeltVolume} from './belt-volume-render.js';
import {drawFirstPerson} from './belt-first-person.js';

const $=id=>document.getElementById(id);
const setText=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text};
let open=false,step=0,progress=0,playing=true,raf=0,stream=null,cameraPending=false,generation=0;
let animation=null,animationToken=0,inspecting=false;
let source=null,sourceState='idle',sourceController=null,sourceToken=0,poseCache=null;
let detailView='front';
let perspective='front',touchRotates=false;
const detailCamera=createDetailCamera($('belt-detail'),()=>open&&detailView==='oblique'&&!!poseCache?.volume,()=>touchRotates);
const cameraPlayback=createCameraPlayback($('belt-video'),$('belt-resume-video'),{
 onBlocked:()=>{$('belt-notice').textContent=tr('카메라는 연결됐지만 영상 재생이 대기 중입니다. 카메라 영상 시작을 눌러 주세요.');},
 onRetryFailed:()=>{$('belt-notice').textContent=tr('영상 재생이 차단됐습니다. 브라우저의 미디어 재생 설정을 확인하고 다시 눌러 주세요.');},
});
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
function select(index,animate=false){
 if(!source){step=Math.max(0,Math.min(6,index));update();return}
 animation?.timeline.cancel();const token=++animationToken;step=Math.max(0,Math.min(BELT_STEPS.length-1,index));progress=animate?0:1;playing=animate;inspecting=false;
 animation=createBeltTimeline({step,caption:document.querySelector('.belt-current'),reduced:reduced.matches,
  onUpdate:(value,hold)=>{if(token!==animationToken)return;progress=value;inspecting=hold},
  onComplete:()=>{if(token!==animationToken||!open)return;progress=1;playing=false;inspecting=false;if(step<6)select(step+1,true);else update()}});
 animation.timeline.speed=Number($('belt-speed').value);
 if(animate)animation.timeline.play();else animation.timeline.seek(animation.timeline.duration,true);
 update();
}
function pause(){playing=false;animation?.timeline.pause();update()}

function update(){
 const item=BELT_STEPS[step];$('belt-move').textContent=item.move;
 $('belt-step-number').textContent=`${String(step+1).padStart(2,'0')} / 07`;$('belt-step-title').textContent=item.title;$('belt-cue').textContent=item.cue;$('belt-focus').textContent=(step>=3?tr('매듭 부분 확대 · '):'')+item.focus;
 $('belt-play').textContent=playing?tr('일시 정지 Ⅱ'):tr('이 단계 시연 ▶');$('belt-prev').disabled=step===0;$('belt-next').disabled=step===BELT_STEPS.length-1;
 document.querySelectorAll('[data-belt-step]').forEach((b,i)=>{b.classList.toggle('selected',i===step);b.setAttribute('aria-current',i===step?'step':'false')});
 $('belt-camera').textContent=cameraPending?tr('카메라 연결 중…'):stream?tr('카메라 끄기'):tr('카메라로 따라 하기');$('belt-camera').disabled=cameraPending||sourceState!=='ready';
 $('belt-phone').disabled=cameraPending||sourceState!=='ready';
 $('belt-alignment').hidden=!stream;$('belt-view-label').textContent=stream?'CAMERA · GHOST BELT':'DEMONSTRATION · GHOST BELT';
 $('belt-perspective-controls').hidden=!!stream||cameraPending;
 const unavailable=sourceState!=='ready';
 for(const id of ['belt-play','belt-prev','belt-next','belt-restart','belt-scrub','belt-speed'])if(unavailable)$(id).disabled=true;
 if(!unavailable){for(const id of ['belt-play','belt-restart','belt-scrub','belt-speed'])$(id).disabled=false}
 document.querySelectorAll('[data-belt-step]').forEach(b=>b.disabled=unavailable);
 $('belt-retry').hidden=sourceState!=='error';
}
function stopCamera(){generation++;cancelPhoneCamera();cameraPlayback.cancel();cameraPending=false;releaseCamera(stream);stream=null;$('belt-video').srcObject=null;$('belt-video').hidden=true;update()}
async function toggleCamera(source='local'){
 if(stream||cameraPending){stopCamera();if(source!=='phone')return;}
 const token=++generation;cameraPending=true;update();$('belt-notice').textContent=tr('카메라 권한을 허용해 주세요.');
 try{
  if(source!=='phone'&&!navigator.mediaDevices?.getUserMedia)throw new Error('unavailable');
  const acquired=source==='phone'?await connectPhoneCamera({isCurrent:()=>token===generation&&open}):await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:1280},height:{ideal:720}},audio:false});
  if(token!==generation||!open){releaseCamera(acquired);return;}if(!acquired){stopCamera();return;}
  stream=acquired;cameraPending=false;update();const video=$('belt-video');video.srcObject=stream;
  onCameraEnded(stream,()=>{if(token===generation){stopCamera();$('belt-notice').textContent=tr('카메라 연결이 끝났습니다. 시연은 계속 볼 수 있습니다.')}});
  if(!await cameraPlayback.start(()=>token===generation&&open))return;
  if(token!==generation||!open)return;
  cameraPending=false;
  $('belt-notice').textContent=tr('가이드가 배꼽 높이에 오도록 높이와 크기를 맞추세요. 단계는 직접 넘길 수 있습니다.');update();
 }catch(error){if(token!==generation)return;stopCamera();$('belt-notice').textContent=error.name==='PhoneCameraError'?error.message:error.name==='NotAllowedError'?tr('카메라 권한이 거부됐습니다. 시연을 보거나 권한 허용 후 다시 연결하세요.'):tr('카메라를 연결하지 못했습니다. 연결 상태를 확인한 뒤 다시 시도하세요.')}
}
function surface(canvas){const rect=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);if(canvas.width!==Math.round(rect.width*dpr)||canvas.height!==Math.round(rect.height*dpr)){canvas.width=Math.round(rect.width*dpr);canvas.height=Math.round(rect.height*dpr)}const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,rect.width,rect.height);return {ctx,w:rect.width,h:rect.height}}
// The paper renderer owns body/arm/panel occlusion and mirroring.
// The UI does not mirror a second time or add folds/clearance routes.
function drawCharacter(ctx,anchor,pose,{mirror=false,opacity=1,body=true,occludeBody=body,labels=true,yaw=0}={}){
 ctx.save();ctx.globalAlpha=opacity;drawPaperMotion(ctx,anchor,pose,{body,occludeBody,diagnostic:false,mirror,labels,yaw});ctx.restore();
}
function currentPose(){
 const time=sourcePTS(step,progress);if(poseCache?.requestedPTS===time)return poseCache;
 const sample=sampleRenderFrame(source,time);
 poseCache={...paperMotion(sample.frame),requestedPTS:time,frameIndex:sample.sourceFrame.frameIndex,originalPTS:sample.renderPTS,sourceOriginalPTS:sample.sourceFrame.originalPTS,nextSourcePTS:sample.nextFrame.originalPTS,interpolationAlpha:sample.alpha};return poseCache;
}
function draw(){
 if(!open)return;
 const {ctx,w,h}=surface($('belt-canvas')),detail=surface($('belt-detail'));
 $('belt-canvas').dataset.sourceState=sourceState;
 if(!source){
  setText('belt-film-status',sourceState==='error'?tr('시연 불러오기 실패'):tr('시연 불러오는 중'));
  ctx.fillStyle='#e6e9e7';ctx.font='15px sans-serif';ctx.textAlign='center';ctx.fillText(sourceState==='error'?tr('다시 불러오기를 눌러 주세요.'):tr('띠와 손의 움직임을 불러오고 있습니다.'),w/2,h/2);
  raf=requestAnimationFrame(draw);return;
 }
 setText('belt-film-status',playing?(inspecting?tr('통과 지점 확인'):tr('동작 시연')):progress>=1?tr('단계 완료'):tr('동작 정지'));
 const pose=currentPose(),mirror=!!stream&&$('belt-mirror').checked;let anchor;
 if(stream){anchor=beltAnchor(w,h,Number($('belt-height').value),Number($('belt-width').value));$('belt-video').style.transform=mirror?'scaleX(-1)':'none'}
 else anchor=trackedPlacement(w,h,step,progress);
 const beltTransform=anchor;
 const firstPerson=perspective==='first-person'&&!stream;
 if(firstPerson)anchor=drawFirstPerson(ctx,w,h,pose);else drawCharacter(ctx,beltTransform,pose,{mirror,opacity:stream?.94:1,body:!stream});
 $('belt-canvas').dataset.perspective=firstPerson?'first-person':'front';
 document.querySelectorAll('[data-belt-perspective]').forEach(b=>{b.disabled=!pose.volume;b.setAttribute('aria-pressed',String(b.dataset.beltPerspective===perspective))});
 const canvas=$('belt-canvas');canvas.dataset.phase=String(Math.max(0,step-1)+progress*(step?1:0));canvas.dataset.pts=String(pose.originalPTS);canvas.dataset.frame=String(pose.frameIndex);canvas.dataset.sourcePts=String(pose.sourceOriginalPTS);canvas.dataset.nextSourcePts=String(pose.nextSourcePTS);canvas.dataset.interpolationAlpha=String(pose.interpolationAlpha);canvas.dataset.renderSource=pose.volume?'ribbon-3d':'paper-flat';canvas.dataset.step=String(step);canvas.dataset.mode=stream?'camera':'demo';canvas.dataset.anchor=JSON.stringify(anchor);canvas.dataset.paperStrips=String(pose.strips.length);canvas.dataset.paperPanels=String(pose.strips.reduce((n,s)=>n+s.panels.length,0));canvas.dataset.rigHands=String(pose.rig.hands.length);canvas.dataset.guideEnds=JSON.stringify(pose.guideEnds);
 const orbit=!!pose.volume&&detailView==='oblique';document.querySelector('[data-belt-view="oblique"]').disabled=!pose.volume;$('belt-detail').dataset.view=orbit?'oblique':'front';document.querySelectorAll('[data-belt-view]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.beltView===(orbit?'oblique':'front'))));$('belt-detail').dataset.pts=String(pose.originalPTS);$('belt-detail-tools').hidden=!orbit;
 // Orbit framing belongs to the user, so lesson steps must not auto-fit it.
 const knotCloseup=orbit||step>=3,detailScale=(knotCloseup?Math.min(detail.w/.92,detail.h/.62):Math.min(detail.w/2.3,detail.h/3.8))*(orbit?detailCamera.state.zoom:1);
 const detailAnchor={x:detail.w/2-(knotCloseup?.035:0)*detailScale*(mirror?-1:1),y:knotCloseup?detail.h*.42:detail.h*.22,scale:detailScale};
 if(orbit){detailAnchor.x+=detailCamera.state.panX*detail.w;detailAnchor.y+=detailCamera.state.panY*detail.h}
 $('belt-detail').dataset.anchor=JSON.stringify(detailAnchor);$('belt-detail').dataset.crop=knotCloseup?'knot':'waist-and-ends';
 if(orbit){
  const a=detailAnchor,viewport=[-a.x/a.scale,-a.y/a.scale,(detail.w-a.x)/a.scale,(detail.h-a.y)/a.scale];
  drawBeltVolume(detail.ctx,a,pose.volume,{yaw:detailCamera.state.yaw,pitch:detailCamera.state.pitch,viewport,bodyOcclusion:false});
 }else{drawCharacter(detail.ctx,detailAnchor,pose,{opacity:1,mirror,body:false,occludeBody:true});drawPaperOpeningCue(detail.ctx,detailAnchor,pose,{mirror,step})}
 $('belt-detail').dataset.camera=JSON.stringify(detailCamera.state);
 $('belt-progress').value=Math.min(1,progress);$('belt-scrub').value=String(Math.round((animation?.timeline.progress??1)*100));raf=requestAnimationFrame(draw);
}
async function ensureSource(){
 const token=++sourceToken;sourceController?.abort();sourceController=new AbortController();sourceState='loading';playing=false;update();$('belt-notice').textContent=tr('시연을 불러오고 있습니다.');
 try{
  const loaded=await loadBeltSource({signal:sourceController.signal});if(token!==sourceToken||!open)return;
  source=loaded;sourceState='ready';poseCache=null;select(step,!reduced.matches);$('belt-notice').textContent=tr('매듭은 확대 화면에서 확인하세요.');
 }catch(error){if(token!==sourceToken||!open||error.name==='AbortError')return;sourceState='error';$('belt-notice').textContent=tr('시연을 불러오지 못했습니다. 연결을 확인한 뒤 다시 불러오기를 눌러 주세요.');update()}
}
BELT_STEPS.forEach((item,i)=>{const b=document.createElement('button');b.type='button';b.dataset.beltStep=String(i);b.innerHTML=`<span>${String(i+1).padStart(2,'0')}</span>${item.title}`;b.onclick=()=>select(i);$('belt-steps').append(b)});
$('belt-play').onclick=()=>{if(playing)pause();else if(progress>=1)select(step,true);else{playing=true;animation.timeline.play();update()}};
$('belt-prev').onclick=()=>select(step-1);$('belt-next').onclick=()=>select(step+1);$('belt-restart').onclick=()=>select(0,!reduced.matches);$('belt-camera').onclick=()=>void toggleCamera();$('belt-phone').onclick=()=>void toggleCamera('phone');
$('belt-align-reset').onclick=()=>{$('belt-height').value='36';$('belt-width').value='14'};
$('belt-scrub').oninput=()=>{if(!animation)return;pause();animation.timeline.seek(animation.timeline.duration*Number($('belt-scrub').value)/100,true);progress=animation.head.value;inspecting=false;};
$('belt-retry').onclick=()=>void ensureSource();
$('belt-speed').onchange=()=>{if(animation)animation.timeline.speed=Number($('belt-speed').value)};
document.querySelectorAll('[data-belt-view]').forEach(b=>b.onclick=()=>{detailCamera.cancel();detailView=b.dataset.beltView;document.querySelectorAll('[data-belt-view]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)))});
$('belt-detail-reset').onclick=()=>detailCamera.reset();
$('belt-touch-rotate').onclick=()=>{touchRotates=!touchRotates;$('belt-touch-rotate').setAttribute('aria-pressed',String(touchRotates));detailCamera.cancel()};
document.querySelectorAll('[data-belt-perspective]').forEach(b=>b.onclick=()=>{perspective=b.dataset.beltPerspective;setText('belt-perspective-hint',perspective==='first-person'?tr('내 허리와 손을 내려다보는 시점입니다.'):tr(''))});
export function openBeltLesson(){perspective='front';detailView='front';detailCamera.reset();touchRotates=false;$('belt-touch-rotate').setAttribute('aria-pressed','false');setText('belt-perspective-hint',tr(''));cancelAnimationFrame(raf);open=true;step=0;progress=reduced.matches?1:0;playing=false;poseCache=null;if(source){sourceState='ready';select(0,!reduced.matches);$('belt-notice').textContent=tr('매듭은 확대 화면에서 확인하세요.')}else void ensureSource();update();raf=requestAnimationFrame(draw)}
export function closeBeltLesson(){open=false;detailCamera.cancel();sourceToken++;sourceController?.abort();animationToken++;animation?.timeline.cancel();cancelAnimationFrame(raf);stopCamera()}
document.addEventListener('judo-exit',closeBeltLesson);window.addEventListener('pagehide',closeBeltLesson);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&open)pause()});
