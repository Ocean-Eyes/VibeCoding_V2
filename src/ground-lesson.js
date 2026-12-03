import {throwText as t} from './throw-lessons.js';
import {createThrowRenderer} from './throw-render.js';
import {createPracticeTracker} from './practice-tracking.js';
import {createCameraPlayback} from './camera-playback.js';
import {connectPhoneCamera,cancelPhoneCamera,releaseCamera,onCameraEnded} from './phone-camera-host.js';
import {HandIdentityTracker,palmFacing} from './live-hands.js';
import {drawLiveGlove} from './live-glove.js';
import {HAND_BONES} from './pose.js';
import {tr} from './i18n.js';
import {groundPartner,groundHandTargets,groundPracticeCamera,groundScreenHand,groundScreenPoint,groundHandMatch,kesaForearms,groundScreenArms,groundArmMatch,GROUND_HAND_HOLD} from './ground-hand-practice.js';

function text(el,value){if(el.textContent!==value)el.textContent=value;}
function armLine(ctx,points,color,width){
 ctx.save();
 ctx.strokeStyle=color;
 ctx.lineWidth=width;
 ctx.lineCap='round';
 ctx.lineJoin='round';
 ctx.beginPath();
 ctx.moveTo(points[0].x,points[0].y);
 for(const p of points.slice(1))ctx.lineTo(p.x,p.y);
 ctx.stroke();
 ctx.restore();
}
function marker(ctx,p,r,name,matched,labelBelow=false){
 const color=matched?'#b7edca':'#f3c86d';
 ctx.beginPath();
 ctx.arc(p.x,p.y,r,0,Math.PI*2);
 ctx.strokeStyle='#182932';
 ctx.lineWidth=4;
 ctx.stroke();
 ctx.strokeStyle=color;
 ctx.lineWidth=2;
 ctx.stroke();
 if(!name)return;
 ctx.textAlign='center';
 ctx.textBaseline='middle';
 ctx.font='bold 11px sans-serif';
 const labelX=labelBelow?p.x:p.x+r+8,labelY=labelBelow?p.y+r+9:p.y;
 ctx.strokeStyle='#182932';
 ctx.strokeText(name,labelX,labelY);
 ctx.fillStyle=color;
 ctx.fillText(name,labelX,labelY);
}

export function openGroundLesson(lesson){
 const root=document.getElementById('throw-screen');
 const partner=groundPartner(lesson.id),sites=groundHandTargets(lesson.id,partner.uke);
 const forearms=lesson.id==='kesa-gatame'?kesaForearms(partner.uke):null;
 const names=forearms?[t('왼팔','Left arm'),t('오른팔','Right arm')]:[t('왼손','Left hand'),t('오른손','Right hand')];
 const instructions=forearms?[
  t('상대 오른쪽 위팔 소매를 잡으세요.','Hold the opponent’s right upper sleeve.'),
  t('상대 왼쪽 겨드랑이로 팔을 넣어 몸을 감으세요.','Reach through the opponent’s left armpit and wrap around their torso.'),
 ]:sites.map(s=>t(s.ko,s.en));
 const waiting=forearms?t('양쪽 팔꿈치와 손목을 카메라에 보여 주세요.','Show both elbows and wrists to the camera.'):
  t('양손과 팔이 카메라에 보이도록 해 주세요.','Show both hands and forearms to the camera.');
 const guide=forearms?t('금색 경로에 전완을 맞추세요.','Line up your forearms with the gold guides.'):
  t('금색 표시에 양손의 위치를 맞추세요.','Match both hands to the gold markers.');
 const holdLabel=forearms?t('자세 유지','Hold the position'):t('손 위치 유지','Hold hand positions');
 const guideMode=forearms?t('팔 위치 가이드','Arm placement guide'):tr('손 위치 가이드');
 const identity=new HandIdentityTracker();
 const restart=tr('현재 동작 다시 시작');
 root.innerHTML=`
 <header class="heading"><div><div class="eyebrow">${lesson.roman}</div><h1>${lesson.name}</h1><p>${guide}</p></div>
  <div class="session-label"><strong>${forearms?t('양팔 위치 맞추기','Match both arms'):t('양손 위치 맞추기','Match both hands')}</strong><span>${t('지정 위치 · 1.2초 유지','Target positions · Hold for 1.2 s')}</span></div>
 </header>
 <div class="workspace ground-workspace">
  <section class="studio" aria-label="${tr('실시간 연습 화면')}">
   <div class="studio-bar"><span><i class="practice-status-dot" id="ground-status-dot"></i><span id="ground-camera-state"></span></span></div>
   <div class="viewport">
    <video id="ground-video" class="practice-video" aria-label="${t('내 카메라','My camera')}" muted playsinline hidden></video>
    <canvas id="ground-scene" class="practice-partner" aria-label="${t('3D 상대 캐릭터','3D practice partner')}"></canvas>
    <canvas id="ground-hands" class="practice-overlay" aria-hidden="true"></canvas>
    <div class="stage-top"><span class="live-pill" id="ground-mode"></span></div>
    <div class="countdown" id="ground-countdown" hidden></div>
    <div class="stage-bottom"><div class="legend"><span><i class="target-dot"></i>${forearms?t('금색 팔 경로','Gold arm guide'):t('금색 목표 위치','Gold target')}</span><span><i class="user-dot"></i>${forearms?t('파란색 내 팔','Blue tracked arms'):tr('파란색 내 손')}</span></div></div>
   </div>
   <div id="ground-result" class="live-score" data-level="waiting"><span>${forearms?t('맞춘 팔','Matched arms'):t('맞춘 손','Matched hands')}</span><strong id="ground-score">—</strong><span id="ground-meter"></span><p id="ground-feedback"></p></div>
   <div id="ground-welcome" class="welcome">${forearms?'':`<p>${t('손 위치 가이드를 확인한 뒤 시작하세요.','Check the hand placement guide before starting.')}</p>`}<button id="ground-start" class="primary">${tr('카메라 켜고 연습')} <span>↗</span></button></div>
   <div class="transport"><div>
    <button id="ground-practice" class="primary small"></button>
    <button id="ground-reset" class="icon-button" title="${restart}" aria-label="${restart}" disabled>↺</button><span class="practice-timer" id="ground-timer">00:00</span>
   </div><div>
    <label class="toggle"><input id="ground-skeleton" type="checkbox" /><span></span>${tr('관절 표시')}</label>
    <label class="toggle"><input id="ground-mirror" type="checkbox" checked /><span></span>${tr('거울 모드')}</label>
    <button id="ground-stop" class="quiet" disabled>${tr('카메라 끄기')}</button>
   </div></div>
   <p id="ground-status" class="notice" role="status" hidden></p>
   <button id="ground-phone" class="outline retry-tracking">${tr('스마트폰 카메라 연결')}</button>
   <button id="ground-resume" class="quiet retry-tracking" hidden>${tr('카메라 영상 시작')}</button>
   <button id="ground-retry" class="quiet retry-tracking" hidden>${tr('영상은 유지하고 자세 추적 다시 연결 ↻')}</button>
  </section>
  <aside class="panel">
   <section class="target-panel" id="ground-target-panel">
    <div class="section-title"><h2>${tr('지금 따라 할 동작')}</h2></div>
    <ol id="ground-targets" class="practice-steps">${instructions.map((instruction,i)=>`<li><strong>${names[i]}</strong> · ${instruction}</li>`).join('')}</ol>
    <div class="hold-row"><span>${holdLabel}</span><strong id="ground-hold-text"></strong></div>
    <progress id="ground-hold" class="progress practice-progress" max="1" value="0" aria-label="${holdLabel}"></progress>
   </section>
  </aside>
 </div>`;
 const $=id=>root.querySelector('#'+id),video=$('ground-video'),scene=$('ground-scene'),overlay=$('ground-hands');
 const ctx=overlay.getContext('2d'),events=new AbortController();
 const on=(el,event,fn)=>el.addEventListener(event,fn,{signal:events.signal});
 const status=(message,error=false)=>{
  const notice=$('ground-status');
  text(notice,message);notice.hidden=!message;notice.classList.toggle('error',error);
 };
 let renderer;
 try{renderer=createThrowRenderer(scene);}
 catch{status(t('3D 화면을 열 수 없습니다.','Could not open the 3D display.'),true);$('ground-start').disabled=$('ground-practice').disabled=$('ground-phone').disabled=true;return;}
 let renderedWidth,renderedHeight,renderedRatio;
 let lastTick=0,raf=0,disposed=false;
 let running=false,countdown=0,elapsed=0;
 let stream=null,tracker=null,ready=false,busy=false,observed=null,received=-Infinity,generation=0;
 let pending=false,lastVideo=-1,sent=-Infinity,initTimer,frameTimer,hold=0,done=false;
 const targetItems=[...$('ground-targets').children];
 const controls=$('ground-practice'),score=$('ground-result'),meter=$('ground-meter');
 const progress=$('ground-hold'),count=$('ground-countdown'),mirror=$('ground-mirror');
 video.style.transform='scaleX(-1)';
 const playback=createCameraPlayback(video,$('ground-resume'),{
  onBlocked:()=>status(t('카메라 영상 시작을 눌러 주세요.','Tap Start camera video.')),
  onRetryFailed:()=>status(t('영상이 차단됐습니다. 브라우저 설정을 확인해 주세요.','Video playback is blocked. Check your browser settings.'),true),
 });
 function resetHands(){
  identity.reset();observed=null;hold=0;done=false;
 }
 function stopTracking(){
  clearTimeout(initTimer);clearTimeout(frameTimer);tracker?.terminate();tracker=null;
  pending=ready=busy=running=false;countdown=0;lastVideo=-1;sent=received=-Infinity;resetHands();
 }
 function stop(){
  generation++;stopTracking();cancelPhoneCamera();playback.cancel();
  releaseCamera(stream);stream=null;video.srcObject=null;video.hidden=true;
  elapsed=0;
 }
 function fail(message){stop();status(message,true);}
 function trackingFailed(message){stopTracking();status(message,true);}
 function begin(){running=true;countdown=3;hold=0;done=false;}
 function connectTracker(){
  stopTracking();pending=true;
  status(tr('카메라가 연결되었습니다. 자세 추적 모델을 준비하고 있습니다.'));
  const trackingError=()=>trackingFailed(t('손 추적을 시작하지 못했습니다. 다시 연결해 주세요.','Hand tracking failed. Reconnect tracking.'));
  try{
   const worker=createPracticeTracker({trackHands:!forearms});tracker=worker;
   const current=()=>tracker===worker;
   worker.onerror=()=>{if(current())trackingError();};
   worker.onmessage=({data})=>{
    if(!current())return;
    if(data.type==='ready'){clearTimeout(initTimer);pending=false;ready=true;begin();status('');}
    if(data.type==='error')trackingError();
    if(data.type==='result'){
     clearTimeout(frameTimer);busy=false;received=performance.now();
     const hands=data.hands??[];
     observed=forearms?{points:data.points}:{hands,identified:identity.update(hands,data.points,received)};
    }
   };
   initTimer=setTimeout(()=>{if(current())trackingError();},90000);
   worker.postMessage({type:'init'});
  }catch{trackingError();}
 }
 async function start(phone=false){
  stop();pending=true;
  const session=generation;
  const current=()=>session===generation&&!disposed;
  status(t('카메라 연결 중…','Connecting camera…'));
  try{
   const acquired=phone?await connectPhoneCamera({orientation:'landscape',autoRotate:true,isCurrent:current}):
    await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:1280},height:{ideal:720}},audio:false});
   if(!current()){releaseCamera(acquired);return;}
   if(!acquired){stop();status('');return;}
   stream=acquired;video.srcObject=stream;
   onCameraEnded(stream,()=>{if(current())fail(t('카메라 연결이 끊겼습니다.','The camera disconnected.'));});
   if(!await playback.start(current)||!current())return;
   connectTracker();
  }catch(error){
   if(current())fail(error.name==='PhoneCameraError'?error.message:error.name==='NotAllowedError'?
    t('카메라 권한을 허용한 뒤 다시 시도해 주세요.','Allow camera access and try again.'):
    t('카메라를 연결하지 못했습니다.','Could not connect the camera.'));
  }
 }
 async function infer(now){
  if(!ready||busy||document.hidden||video.readyState<2||video.currentTime===lastVideo||now-sent<65)return;
  const worker=tracker;
  busy=true;sent=now;lastVideo=video.currentTime;
  try{
   const bitmap=await createImageBitmap(video);
   if(worker!==tracker){bitmap.close();return;}
   frameTimer=setTimeout(()=>{if(worker===tracker)trackingFailed(t('손 추적 응답이 지연되었습니다.','Hand tracking timed out.'));},15000);
   worker.postMessage({type:'frame',bitmap,time:now},[bitmap]);
  }catch{if(worker===tracker)trackingFailed(t('카메라 프레임을 읽지 못했습니다.','Could not read the camera frame.'));}
 }
 function cameraControls(){
  $('ground-welcome').hidden=pending||!!stream;
  $('ground-start').disabled=pending||!!stream;
  $('ground-phone').disabled=pending||!!stream;
  $('ground-stop').disabled=!pending&&!stream;
  $('ground-reset').disabled=!ready;
  $('ground-retry').hidden=!stream||ready||pending;
  $('ground-status-dot').classList.toggle('active',!!stream);
  text($('ground-camera-state'),ready?tr('카메라 연결됨'):pending?tr('자세 추적 준비 중'):stream?
   tr('카메라 켜짐 · 자세 추적 중단'):tr('카메라 대기 중'));
  text($('ground-mode'),ready?t('실시간 연습','Live practice'):guideMode);
  controls.disabled=pending||!!stream&&!ready;
  text(controls,running?t('일시 정지 Ⅱ','Pause Ⅱ'):t('내 동작 연습 ▶','Practice my movement ▶'));
  count.hidden=countdown<=0;
  if(!count.hidden)text(count,String(Math.ceil(countdown)));
  const seconds=Math.floor(elapsed);
  text($('ground-timer'),`${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`);
 }
 function practice(now,dt,w,h,aspect){
  const camera=groundPracticeCamera(lesson.id,partner.uke,aspect);
  const ratio=Math.min(2,devicePixelRatio||1),width=Math.round(w*ratio),height=Math.round(h*ratio);
  if(overlay.width!==width||overlay.height!==height){overlay.width=width;overlay.height=height;}
  ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);
  const fresh=ready&&now-received<250&&!document.hidden?observed:null;
  const mirrored=mirror.checked;
  const raw=fresh?.hands??[],hands=raw.map(hand=>groundScreenHand(hand,w,h,mirrored));
  const radius=Math.max(9,Math.min(22,h*.045));
  const project=point=>groundScreenPoint(point,camera,w,h);
  const targets=sites.map(site=>project(site.point));
  const armGuides=forearms?.map(({elbow,wrist,through})=>({elbow:project(elbow),wrist:project(wrist),through:through?project(through):null}));
  const arms=armGuides?groundScreenArms(fresh?.points,w,h,mirrored):[];
  const matched=armGuides?groundArmMatch(arms,armGuides,h/camera.extent*.115):
   groundHandMatch((fresh?.identified??[]).map(hand=>groundScreenHand(hand,w,h,mirrored)),targets,radius*1.4);
  const matches=matched.filter(item=>item.matched).length;
  const visible=(armGuides?arms:hands).filter(Boolean).length;
  if(running&&!countdown&&!done)hold=matches===2?Math.min(1,hold+dt/GROUND_HAND_HOLD):0;
  done ||= hold>=1;
  const missing=matched.findIndex(item=>!item.matched);
  const feedback=!ready?'':done?(armGuides?t('팔 위치 맞추기 완료','Arm placement complete'):t('손 위치 맞추기 완료','Hand placement complete')):
   !running?t('연습 일시 정지','Practice paused'):countdown?t('잠시 후 시작합니다','Starting shortly'):
   !visible?waiting:missing<0?t('그 위치를 잠깐 유지하세요.','Hold the positions briefly.'):
   matched[missing].center?`${names[missing]} · ${instructions[missing]}`:waiting;
  if(w!==renderedWidth||h!==renderedHeight||ratio!==renderedRatio){
   renderer.draw(partner,camera);
   renderedWidth=w;renderedHeight=h;renderedRatio=ratio;
  }
  if(armGuides){
   armGuides.forEach(({elbow,wrist},i)=>{
    armLine(ctx,[elbow,wrist],matched[i].matched?'#b7edca':'#f3c86d',4);
   });
   for(const arm of arms){
    if(!arm)continue;
    const {shoulder,elbow,wrist}=arm;
    armLine(ctx,shoulder?[shoulder,elbow,wrist]:[elbow,wrist],'#80baff',6);
    if($('ground-skeleton').checked){
     ctx.fillStyle='#e0efff';
     for(const p of [shoulder,elbow,wrist].filter(Boolean)){
      ctx.beginPath();ctx.arc(p.x,p.y,3,0,Math.PI*2);ctx.fill();
     }
    }
   }
   overlay.dataset.armGuides=JSON.stringify(armGuides);
   overlay.dataset.liveArms=String(visible);
  }
  for(const [i,hand] of hands.entries()){
   if(!hand)continue;
   const left=fresh?.identified?.[0]===raw[i];
   drawLiveGlove(ctx,hand,palmFacing(raw[i],left,mirrored));
   if($('ground-skeleton').checked){
    ctx.beginPath();
    for(const [a,b] of HAND_BONES){ctx.moveTo(hand[a].x,hand[a].y);ctx.lineTo(hand[b].x,hand[b].y);}
    ctx.strokeStyle='#b6d9fb';ctx.lineWidth=1;ctx.stroke();
   }
  }
  targets.forEach((p,i)=>marker(ctx,p,armGuides?radius*.63:radius,i?'R':'L',matched[i].matched,!!armGuides));
  targetItems.forEach((item,i)=>item.classList.toggle('complete',matched[i].matched));
  text($('ground-feedback'),feedback);
  text($('ground-score'),ready?`${matches}/2`:'—');
  text(meter,!ready?'':armGuides?t(`${visible}개 팔 인식`,`${visible} arms detected`):t(`${visible}개 손 인식`,`${visible} hands detected`));
  score.dataset.level=!ready?'waiting':matches===2?'good':matches===1?'near':'adjust';
  const seconds=(hold*GROUND_HAND_HOLD).toFixed(1);
  text($('ground-hold-text'),t(`${seconds} / ${GROUND_HAND_HOLD}초`,`${seconds} / ${GROUND_HAND_HOLD} s`));
  progress.value=hold;
  overlay.dataset.targets=JSON.stringify(targets);
  overlay.dataset.liveHands=String(hands.filter(Boolean).length);
  overlay.dataset.matched=String(matches);
 }
 function tick(now){
  if(disposed)return;
  void infer(now);
  const dt=lastTick?Math.min(.1,(now-lastTick)/1000):0;lastTick=now;
  if(running&&!document.hidden){
   if(countdown)countdown=Math.max(0,countdown-dt);
   else if(!done)elapsed+=dt;
  }
  cameraControls();
  const {width:w,height:h}=scene.getBoundingClientRect();
  if(w&&h)practice(now,dt,w,h,w/h);
  raf=requestAnimationFrame(tick);
 }
 on($('ground-start'),'click',()=>void start());
 on($('ground-phone'),'click',()=>void start(true));
 on($('ground-stop'),'click',()=>{stop();status('');});
 on($('ground-retry'),'click',connectTracker);
 on(controls,'click',()=>{
  if(!stream){void start();return;}
  if(running){running=false;countdown=0;if(!done)hold=0;}
  else begin();
 });
 on($('ground-reset'),'click',()=>{elapsed=0;resetHands();if(running)begin();});
 on(mirror,'change',()=>{video.style.transform=mirror.checked?'scaleX(-1)':'none';resetHands();});
 on(document,'visibilitychange',()=>{
  if(!document.hidden)return;
  resetHands();running=false;countdown=0;lastTick=0;
 });
 function cleanup(){if(disposed)return;disposed=true;stop();cancelAnimationFrame(raf);renderer.dispose();events.abort();}
 on(document,'judo-exit',cleanup);on(window,'pagehide',cleanup);
 raf=requestAnimationFrame(tick);
 return cleanup;
}
