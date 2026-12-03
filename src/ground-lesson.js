import {throwText as t} from './throw-lessons.js';
import {createThrowRenderer} from './throw-render.js';
import {armEditorMarkup,armEditorToolbar,createGroundArmEditor} from './ground-arm-editor.js';
import {add,sub} from './throw-motion.js';
import {groundPartner,groundHandTargets,groundPracticeCamera,groundScreenPoint,kesaForearms,kesaUnderarmPose,kuzureForearms,yokoForearms,yokoEntryArm,yokoBeltPoint,tateForearms} from './ground-hand-practice.js';

function marker(ctx,p,r,name){
 ctx.beginPath();
 ctx.arc(p.x,p.y,r,0,Math.PI*2);
 ctx.strokeStyle='#182932';
 ctx.lineWidth=4;
 ctx.stroke();
 ctx.strokeStyle='#f3c86d';
 ctx.lineWidth=2;
 ctx.stroke();
 ctx.textAlign='center';
 ctx.textBaseline='middle';
 ctx.font='bold 11px sans-serif';
 const labelY=p.y+r+9;
 ctx.strokeStyle='#182932';
 ctx.strokeText(name,p.x,labelY);
 ctx.fillStyle='#f3c86d';
 ctx.fillText(name,p.x,labelY);
}

export function openGroundLesson(lesson){
 const root=document.getElementById('throw-screen');
 const partner=groundPartner(lesson.id),{uke}=partner,sites=groundHandTargets(lesson.id,uke);
 const kesa=lesson.id==='kesa-gatame',kuzure=lesson.id==='kuzure-kesa-gatame',yoko=lesson.id==='yoko-shiho-gatame';
 const forearms=(kesa?kesaForearms:kuzure?kuzureForearms:yoko?yokoForearms:tateForearms)(uke);
 const entryArm=yoko?yokoEntryArm(uke):null,belt=yoko?yokoBeltPoint(uke):null;
 const beltInstruction=t('상대 왼쪽 다리 바깥으로 팔을 빼서 띠를 잡으세요.','Bring your arm around the outside of their left leg and hold the belt.');
 const names=[t('왼팔','Left arm'),t('오른팔','Right arm')];
 const instructions=yoko?[
  t('상대 오른쪽 목 아래로 왼팔을 넣어 왼쪽 깃을 잡으세요.','Reach under the right side of their neck and hold their left collar.'),
  t('상대 허벅지 사이에 오른팔을 넣으세요.','Thread your right arm between their thighs.'),
 ]:kesa||kuzure?[
  kesa?t('상대 오른쪽 위팔 소매를 잡으세요.','Hold the opponent’s right upper sleeve.'):
   t('상대 오른쪽 위팔 아래에 팔을 넣어 소매를 잡으세요.','Pass under the opponent’s right upper arm and hold the sleeve.'),
  kesa?t('상대 왼쪽 겨드랑이로 팔을 넣어 몸을 감으세요.','Reach through the opponent’s left armpit and wrap around their torso.'):
   t('상대 몸 위에서 오른팔을 넣어 왼쪽 목을 감싸세요.','Reach over their torso and wrap around the left side of their neck.'),
 ]:[
  t('상대 오른쪽 어깨와 목선을 따라 왼팔을 넣어 왼쪽 목으로 빼세요.','Reach along their right shoulder and behind the neck to the left.'),
  t('상대 왼쪽 겨드랑이로 팔을 넣어 왼손과 맞잡으세요.','Reach through their left armpit and clasp your left hand.'),
 ];
 const guide=t('팔 위치 가이드','Arm placement guide');
 const phases=yoko?`
   <div class="ground-stance-views" role="group" aria-label="${t('오른팔 자세','Right arm positions')}">
    <button type="button" data-ground-phase="entry" aria-pressed="false">${t('허벅지 사이','Between the thighs')}</button>
    <button type="button" data-ground-phase="belt" aria-pressed="true">${t('띠 잡기','Belt grip')}</button>
   </div>`:'';
 root.innerHTML=`
 <header class="heading"><div><div class="eyebrow">${lesson.roman}</div><h1>${lesson.name}</h1></div></header>
 <div class="workspace ground-workspace">
  <section class="studio" aria-label="${guide}">
   <div class="studio-bar"><span>${guide}</span><button type="button" id="ground-arm-edit" class="quiet" aria-controls="ground-arm-tools" aria-expanded="false">${t('팔 위치 편집','Edit arm positions')}</button></div>
   ${armEditorToolbar()}
   <div class="viewport">
    <canvas id="ground-scene" class="practice-partner" aria-label="${t('누르기 3D 자세','3D hold position')}"></canvas>
    <canvas id="ground-markers" class="practice-overlay" aria-hidden="true"></canvas>
    ${armEditorMarkup()}
    <div class="stage-bottom"><div class="legend"><span><i class="target-dot"></i>${t('접촉 위치','Contact point')}</span></div></div>
   </div>
   <p id="ground-status" class="notice error" role="status" hidden></p>
  </section>
  <aside class="panel">
   <section class="target-panel">
    <div class="section-title"><h2>${t('팔과 손 위치','Arm and hand placement')}</h2></div>
    ${phases}
    <ol id="ground-targets" class="practice-steps">${instructions.map((instruction,i)=>`<li><strong>${names[i]}</strong> · <span>${yoko&&i===1?beltInstruction:instruction}</span></li>`).join('')}</ol>
   </section>
  </aside>
 </div>`;
 const $=id=>root.querySelector('#'+id),scene=$('ground-scene'),overlay=$('ground-markers');
 const phaseButtons=[...root.querySelectorAll('[data-ground-phase]')];
 const rightInstruction=$('ground-targets').lastElementChild.querySelector('span');
 let renderer;
 try{renderer=createThrowRenderer(scene);}
 catch{
  const status=$('ground-status');
  status.textContent=t('3D 화면을 열 수 없습니다.','Could not open the 3D display.');
  status.hidden=false;
  for(const button of [$('ground-arm-edit'),...phaseButtons])button.disabled=true;
  return;
 }
 const ctx=overlay.getContext('2d'),controller=new AbortController(),{signal}=controller;
 let phase='belt',frame=0,entrySource,entryArms;
 const editor=createGroundArmEditor(root,lesson.id,forearms,kesa?kesaUnderarmPose(uke):null,signal,schedule);

 function draw(){
  frame=0;
  const {width:w,height:h}=scene.getBoundingClientRect();
  if(!w||!h)return;
  const camera=groundPracticeCamera(lesson.id,uke,w/h);
  if(editor.oblique){camera.yaw+=.48;camera.pitch=.96;}
  const ratio=Math.min(2,devicePixelRatio||1),width=Math.round(w*ratio),height=Math.round(h*ratio);
  if(overlay.width!==width||overlay.height!==height){overlay.width=width;overlay.height=height;}
  ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);

  const arms=editor.arms,entry=yoko&&phase==='entry'&&!editor.editing;
  if(entry&&entrySource!==arms){
   entryArms=[arms[0],entryArm];
   entrySource=arms;
  }
  const visibleArms=entry?entryArms:arms,project=p=>groundScreenPoint(p,camera,w,h);
  const guides=editor.project(project,h/camera.extent,camera,visibleArms);
  const targets=sites.map(({point},i)=>{
   if(kesa&&i===0)return project(add(point,sub(arms[0].wrist,forearms[0].wrist)));
   return project(yoko&&i===1&&!entry?belt:point);
  });
  renderer.draw(partner,camera,visibleArms);
  targets.forEach((p,i)=>marker(ctx,p,Math.max(9,Math.min(22,h*.045))*.63,i?'R':'L'));
  overlay.dataset.targets=JSON.stringify(targets);
  overlay.dataset.armGuides=JSON.stringify(guides);
  if(yoko){
   const displayed=entry?'entry':'belt';
   overlay.dataset.phase=displayed;
   const instruction=entry?instructions[1]:beltInstruction;
   if(rightInstruction.textContent!==instruction)rightInstruction.textContent=instruction;
   for(const button of phaseButtons){
    button.setAttribute('aria-pressed',String(button.dataset.groundPhase===displayed));
    button.disabled=editor.editing;
   }
  }
 }
 function schedule(){if(!frame&&!signal.aborted)frame=requestAnimationFrame(draw);}
 for(const button of phaseButtons)button.addEventListener('click',()=>{
  phase=button.dataset.groundPhase;
  schedule();
 },{signal});
 const resize=new ResizeObserver(schedule);
 resize.observe(scene);
 window.addEventListener('resize',schedule,{signal});
 function cleanup(){
  if(signal.aborted)return;
  controller.abort();
  resize.disconnect();
  cancelAnimationFrame(frame);
  renderer.dispose();
 }
 document.addEventListener('judo-exit',cleanup,{signal});
 window.addEventListener('pagehide',cleanup,{signal});
 schedule();
 return cleanup;
}
