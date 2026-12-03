import {throwText as t} from './throw-lessons.js';
import {add,cross,dot,mul,sub,unit} from './throw-motion.js';

const joints=['shoulder','elbow','wrist'];
const directions={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
const heights={shoulder:7,elbow:5,wrist:3};

function readLayout(key,defaults){
 try{
  const layout=JSON.parse(localStorage.getItem(key));
  if(Array.isArray(layout)&&layout.length===2&&layout.every(arm=>joints.every(joint=>{
   const point=arm?.[joint];
   return Array.isArray(point)&&point.length===3&&point.every(Number.isFinite);
  })))return layout;
 }catch{}
 return structuredClone(defaults);
}

export function armEditorMarkup(){
 const labels=[t('어깨','Shoulder'),t('팔꿈치','Elbow'),t('손목','Wrist')];
 return `
  <div id="ground-arm-handles" class="ground-arm-handles" role="group" aria-label="${t('팔 관절','Arm joints')}" hidden>
   ${joints.map((joint,i)=>`<button type="button" data-arm-joint="${joint}" aria-label="${labels[i]}"><span>${labels[i]}</span></button>`).join('')}
  </div>`;
}

export function armEditorToolbar(){
 return `
  <div id="ground-arm-tools" class="ground-arm-tools" hidden>
   <div class="ground-arm-actions">
    <div role="group" aria-label="${t('편집할 팔','Arm to edit')}">
     <button type="button" data-arm-side="0" aria-pressed="true">${t('왼팔','Left arm')}</button>
     <button type="button" data-arm-side="1" aria-pressed="false">${t('오른팔','Right arm')}</button>
    </div>
    <div>
     <button type="button" id="ground-arm-default">${t('기본값','Reset')}</button>
     <button type="button" id="ground-arm-cancel">${t('취소','Cancel')}</button>
     <button type="button" id="ground-arm-save" class="primary small">${t('저장','Save')}</button>
    </div>
   </div>
   <div class="ground-arm-adjust">
    <div class="ground-arm-views" role="group" aria-label="${t('편집 시점','Edit view')}">
     <button type="button" data-arm-view="top" aria-pressed="true">${t('위에서','Top')}</button>
     <button type="button" data-arm-view="angle" aria-pressed="false">${t('사선','Oblique')}</button>
    </div>
    <label><span id="ground-arm-height-label"></span><input id="ground-arm-height" type="range" min="3" max="80" aria-labelledby="ground-arm-height-label"><output for="ground-arm-height"></output></label>
    <button type="button" id="ground-arm-under" hidden>${t('등 뒤 배치','Place behind back')}</button>
    <label>${t('팔꿈치 굽힘','Elbow bend')}<input id="ground-arm-bend" type="range" min="0" max="165"><output for="ground-arm-bend"></output></label>
   </div>
   <p>${t('관절을 드래그하거나 방향키로 옮기세요.','Drag a joint or move it with the arrow keys.')}</p>
  </div>
  <p id="ground-arm-notice" class="notice" role="status" hidden></p>`;
}

const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const length=point=>Math.hypot(...point);
const bendAngle=({shoulder,elbow,wrist})=>Math.acos(clamp(dot(unit(sub(elbow,shoulder)),unit(sub(wrist,elbow))),-1,1));

export function bendGroundArm({shoulder,elbow,wrist},angle,left){
 const upperArm=sub(elbow,shoulder),lower=sub(wrist,elbow);
 if(length(upperArm)<1e-5||length(lower)<1e-5)return wrist;
 const upper=unit(upperArm);
 const plane=sub(lower,mul(upper,dot(lower,upper)));
 const perpendicular=length(plane)>1e-4?unit(plane):mul(unit(cross(upper,Math.abs(upper[1])>.95?[1,0,0]:[0,1,0])),left?1:-1);
 const next=add(elbow,mul(add(mul(upper,Math.cos(angle)),mul(perpendicular,Math.sin(angle))),length(lower)));
 return next[1]>=heights.wrist/100?next:wrist;
}

export function createGroundArmEditor(root,lessonId,forearms,underarm,signal,redraw){
 const $=id=>root.querySelector('#'+id);
 const toggle=$('ground-arm-edit'),tools=$('ground-arm-tools'),handles=$('ground-arm-handles');
 const save=$('ground-arm-save'),notice=$('ground-arm-notice'),viewport=handles.parentElement;
 const height=$('ground-arm-height'),bend=$('ground-arm-bend'),heightLabel=$('ground-arm-height-label');
 const behind=$('ground-arm-under');
 const hint=tools.querySelector('p'),moveHint=hint.textContent;
 const sides=[...tools.querySelectorAll('[data-arm-side]')],buttons=[...handles.querySelectorAll('[data-arm-joint]')];
 const views=[...tools.querySelectorAll('[data-arm-view]')];
 const heightNames={shoulder:t('어깨 높이','Shoulder height'),elbow:t('팔꿈치 높이','Elbow height'),wrist:t('손목 높이','Wrist height')};
 const on=(el,event,fn)=>el.addEventListener(event,fn,{signal});
 const defaults=forearms.map(({shoulder,elbow,wrist})=>({shoulder,elbow,wrist}));
 const key=lessonId==='kesa-gatame'?'just-judo-kesa-arm-layout-v2':`just-judo-${lessonId}-arm-layout-v2`;
 let stored=readLayout(key,defaults),draft=null,side=0,joint='wrist',view='top',drag=null,frame,world;

 function endDrag(){
  const active=drag;
  drag=null;
  if(active?.button.hasPointerCapture(active.id))active.button.releasePointerCapture(active.id);
 }
 function selectJoint(next){
  joint=next;
  heightLabel.textContent=heightNames[joint];
  height.min=String(heights[joint]);
  buttons.forEach(button=>button.dataset.selected=String(button.dataset.armJoint===joint));
  redraw();
 }
 function selectSide(i){
  endDrag();
  side=i;
  behind.hidden=i===0||!underarm;
  sides.forEach((button,index)=>button.setAttribute('aria-pressed',String(index===i)));
  handles.dataset.side=String(i);
  selectJoint('wrist');
 }
 function selectView(next){
  endDrag();
  view=next;
  views.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.armView===view)));
  redraw();
 }
 function finish(){
  endDrag();
  draft=world=null;
  tools.hidden=handles.hidden=true;
  toggle.hidden=false;
  toggle.setAttribute('aria-expanded','false');
  toggle.focus({preventScroll:true});
  redraw();
 }
 function setPoint(name,point){
  draft[side][name]=point;
  world=null;
  redraw();
 }
 function move(name,x,y){
  if(!draft||!frame)return;
  const {width,height}=viewport.getBoundingClientRect(),point=draft[side][name],current=frame.project(point);
  const dx=(clamp(x,16,width-16)-current.x)/frame.scale,dy=(clamp(y,16,height-16)-current.y)/frame.scale;
  const {yaw,pitch}=frame.camera,c=Math.cos(yaw),s=Math.sin(yaw),down=dy/Math.sin(pitch);
  setPoint(name,[point[0]+c*dx+s*down,point[1],point[2]-s*dx+c*down]);
 }

 on(toggle,'click',()=>{
  draft=structuredClone(stored);
  world=null;
  selectSide(0);
  selectView('top');
  notice.hidden=true;
  tools.hidden=handles.hidden=false;
  toggle.setAttribute('aria-expanded','true');
  toggle.hidden=true;
  sides[0].focus({preventScroll:true});
 });
 for(const [i,button] of sides.entries())on(button,'click',()=>selectSide(i));
 for(const button of views)on(button,'click',()=>selectView(button.dataset.armView));
 on(height,'input',()=>{
  const [x,,z]=draft[side][joint];
  setPoint(joint,[x,Number(height.value)/100,z]);
 });
 on(bend,'input',()=>setPoint('wrist',bendGroundArm(draft[side],Number(bend.value)*Math.PI/180,side===0)));
 on(behind,'click',()=>{
  draft[1]=structuredClone(underarm);
  world=null;
  selectJoint('wrist');
  selectView('angle');
 });
 on($('ground-arm-default'),'click',()=>{draft=structuredClone(defaults);world=null;redraw();});
 on($('ground-arm-cancel'),'click',finish);
 on(save,'click',()=>{
  if(!draft)return;
  stored=draft;
  try{localStorage.setItem(key,JSON.stringify(stored));}
  catch{
   notice.textContent=t('이 화면에 적용했습니다. 브라우저에 저장할 수 없습니다.','Applied for this session. The browser could not save it.');
   notice.hidden=false;
  }
  finish();
 });
 on(root,'keydown',event=>{
  if(draft&&event.key==='Escape'){event.preventDefault();finish();}
 });
 for(const button of buttons){
  const name=button.dataset.armJoint;
  on(button,'focus',()=>selectJoint(name));
  on(button,'pointerdown',event=>{
   if(event.button!==0||drag||!frame)return;
   selectJoint(name);
   const box=viewport.getBoundingClientRect(),p=frame.project(draft[side][name]);
   drag={id:event.pointerId,button,x:event.clientX-box.left-p.x,y:event.clientY-box.top-p.y};
   button.setPointerCapture(event.pointerId);
  });
  on(button,'pointermove',event=>{
   if(drag?.id!==event.pointerId)return;
   const box=viewport.getBoundingClientRect();
   move(name,event.clientX-box.left-drag.x,event.clientY-box.top-drag.y);
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture']){
   on(button,event,e=>{if(drag?.id===e.pointerId)drag=null;});
  }
  on(button,'keydown',event=>{
   const direction=directions[event.key];
   if(!draft||!frame||!direction)return;
   event.preventDefault();
   const p=frame.project(draft[side][name]),step=event.shiftKey?10:1;
   move(name,p.x+direction[0]*step,p.y+direction[1]*step);
  });
 }

 return {
  get editing(){return draft!==null;},
  get oblique(){return draft!==null&&view==='angle';},
  get arms(){
   if(!world)world=(draft??stored).map((arm,i)=>({...forearms[i],...arm}));
   return world;
  },
  project(project,scale,camera,worldArms){
   frame={project,scale,camera};
   const arms=worldArms.map(({shoulder,elbow,wrist})=>({
    shoulder:project(shoulder),elbow:project(elbow),wrist:project(wrist),
   }));
   if(draft){
    for(const button of buttons){
     const p=arms[side][button.dataset.armJoint];
     button.style.left=`${p.x}px`;
     button.style.top=`${p.y}px`;
    }
    const centimeters=Math.round(draft[side][joint][1]*100),degrees=Math.round(bendAngle(draft[side])*180/Math.PI);
    height.value=String(centimeters);
    height.nextElementSibling.value=`${centimeters} cm`;
    bend.value=String(degrees);
    bend.nextElementSibling.value=`${degrees}°`;
    const collapsed=draft.some(({elbow,wrist})=>Math.hypot(elbow[0]-wrist[0],elbow[2]-wrist[2])<.006);
    if(collapsed!==save.disabled){
     save.disabled=collapsed;
     hint.textContent=collapsed?t('팔꿈치와 손목을 떨어뜨려 주세요.','Separate the elbow and wrist.') : moveHint;
    }
   }
   return arms;
  },
 };
}
