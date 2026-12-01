import {createThrowRenderer} from './throw-render.js';
import {sampleJudoStop,STOP_DEMO_DURATION,STOP_TIME} from './judo-stop-motion.js';
import {throwText as t} from './throw-lessons.js';

export function openJudoStopDemo(lesson){
 const root=document.getElementById('throw-screen');
 root.innerHTML=`<header class="throw-heading"><div><div class="eyebrow">${lesson.roman}</div><h1>${lesson.name}</h1><p>${lesson.description}</p></div><span class="throw-kanji" lang="ja">${lesson.kanji}</span></header>
 <div class="ground-stage"><canvas id="judo-stop-canvas" role="img" aria-label="${t('매트 탭과 동작 중단 시연','Demonstration of tapping the mat and stopping')}"></canvas></div>
 <div class="throw-controls"><button id="judo-stop-play" class="outline"></button><button id="judo-stop-restart" class="outline">${t('처음부터','Restart')}</button><span id="judo-stop-status"></span></div>`;
 const canvas=root.querySelector('#judo-stop-canvas');
 const play=root.querySelector('#judo-stop-play'),restart=root.querySelector('#judo-stop-restart');
 const status=root.querySelector('#judo-stop-status');
 let renderer;
 try{renderer=createThrowRenderer(canvas)}
 catch{
  play.hidden=restart.hidden=true;canvas.closest('.ground-stage').hidden=true;
  status.textContent=t('이 브라우저에서 3D 시연을 표시할 수 없습니다.','This browser cannot display the 3D demonstration.');
  return;
 }

 let elapsed=0,lastTime=null,raf=0;
 let playing=!matchMedia('(prefers-reduced-motion: reduce)').matches;
 let disposed=false;
 const controls=new AbortController(),signal=controls.signal;
 const render=()=>{
  const aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight);
  renderer.draw(sampleJudoStop(elapsed),{yaw:.43,pitch:.68,center:[.14,.26,.0],
   extent:Math.max(1.68,2.65/Math.max(1,aspect)),gold:true});
  const caption=elapsed>=STOP_TIME?t('탭 확인 · 동작 중단','Tap acknowledged · action stops'):t('매트 탭','Tap on the mat');
  if(status.textContent!==caption)status.textContent=caption;
  const label=playing?t('시연 일시정지','Pause demo'):elapsed>=STOP_DEMO_DURATION?t('다시 재생','Replay'):t('시연 재생','Play demo');
  if(play.textContent!==label)play.textContent=label;
 };
 const tick=now=>{
  if(disposed||!playing)return;
  if(lastTime!==null)elapsed=Math.min(STOP_DEMO_DURATION,elapsed+Math.min(.1,(now-lastTime)/1000));
  lastTime=now;
  if(elapsed>=STOP_DEMO_DURATION)playing=false;
  render();
  if(playing)raf=requestAnimationFrame(tick);
 };
 function setPlaying(next){
  playing=next;lastTime=null;cancelAnimationFrame(raf);
  render();
  if(playing)raf=requestAnimationFrame(tick);
 }
 play.addEventListener('click',()=>{
  if(elapsed>=STOP_DEMO_DURATION)elapsed=0;
  setPlaying(!playing);
 },{signal});
 restart.addEventListener('click',()=>{elapsed=0;setPlaying(true)},{signal});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)setPlaying(false)},{signal});
 window.addEventListener('resize',render,{signal});
 function cleanup(){
  if(disposed)return;
  disposed=true;cancelAnimationFrame(raf);controls.abort();renderer.dispose();
 }
 document.addEventListener('judo-exit',cleanup,{signal});
 window.addEventListener('pagehide',cleanup,{signal});
 setPlaying(playing);
}
