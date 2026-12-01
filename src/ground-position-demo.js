import {createThrowRenderer} from './throw-render.js';
import {POSITION_DURATION,positionCamera,sampleGroundPosition} from './ground-position-motion.js';
import {throwText as t} from './throw-lessons.js';

export function openGroundPositionDemo(root,lesson){
 root.insertAdjacentHTML('beforeend',`
  <div class="throw-toolbar"><span>${t('준비 자세 시연','Starting position')}</span>
   <div role="group" aria-label="${t('시점','View')}">
    <button data-position-view="angle" aria-pressed="true">${t('사선','Oblique')}</button>
    <button data-position-view="top" aria-pressed="false">${t('위에서','Top')}</button>
    <button data-position-view="side" aria-pressed="false">${t('측면','Side')}</button>
   </div>
  </div>
  <div class="ground-stage"><canvas id="ground-position-canvas" role="img" aria-label="${lesson.name} · ${t('준비 자세 시연','Starting position')}"></canvas></div>
  <div class="throw-controls"><button id="ground-position-play" class="outline" type="button"></button></div>`);

 const canvas=root.querySelector('#ground-position-canvas');
 const play=root.querySelector('#ground-position-play');
 const views=root.querySelectorAll('[data-position-view]');
 let renderer;
 try{renderer=createThrowRenderer(canvas)}
 catch{
  for(const selector of ['.ground-stage','.throw-toolbar','.throw-controls'])root.querySelector(selector).remove();
  const status=document.createElement('p');status.setAttribute('role','status');
  status.textContent=t('이 브라우저에서 3D 시연을 표시할 수 없습니다.','This browser cannot display the 3D demonstration.');
  root.append(status);
  return;
 }

 let elapsed=0,previous=null,frame=0,view='angle';
 let playing=!matchMedia('(prefers-reduced-motion: reduce)').matches;
 const events=new AbortController();
 const on=(target,type,callback)=>target.addEventListener(type,callback,{signal:events.signal});

 function draw(){
  const aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight);
  renderer.draw(sampleGroundPosition(lesson.id,elapsed),positionCamera(lesson.id,view,Math.max(.1,aspect)));
 }
 function schedule(){
  cancelAnimationFrame(frame);
  previous=null;
  play.textContent=playing?t('시연 일시정지','Pause demo'):elapsed>=POSITION_DURATION?t('다시 재생','Replay'):t('시연 재생','Play demo');
  draw();
  if(playing&&!document.hidden)frame=requestAnimationFrame(tick);
 }
 function tick(now){
  if(previous!==null)elapsed=Math.min(POSITION_DURATION,elapsed+Math.min(.1,(now-previous)/1000));
  previous=now;
  if(elapsed>=POSITION_DURATION){playing=false;schedule();return;}
  draw();
  frame=requestAnimationFrame(tick);
 }

 on(play,'click',()=>{
  if(elapsed>=POSITION_DURATION)elapsed=0;
  playing=!playing;
  schedule();
 });
 for(const button of views)on(button,'click',()=>{
  view=button.dataset.positionView;
  for(const option of views)option.setAttribute('aria-pressed',String(option===button));
  draw();
 });
 const resize=new ResizeObserver(draw);
 resize.observe(canvas);
 on(document,'visibilitychange',schedule);
 function close(){
  cancelAnimationFrame(frame);
  resize.disconnect();
  events.abort();
  renderer.dispose();
 }
 on(document,'judo-exit',close);
 on(window,'pagehide',event=>{if(!event.persisted)close();});
 schedule();
}
