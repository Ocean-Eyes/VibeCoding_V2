const {chromium}=require(process.argv[2]||'playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');

const base=process.env.SITE_URL||'http://127.0.0.1:5173/dist';
const holds='/katame-waza/osaekomi-waza';
const ids=['kesa-gatame','kuzure-kesa-gatame','yoko-shiho-gatame','tate-shiho-gatame'];
const removed='#ground-play,#ground-guide,#ground-demo-controls,#ground-demo-panel,[data-ground-view]';
const out='.test-output/ground-arm-practice';

async function editArms(page,width,id){
 const toggle=page.locator('#ground-arm-edit'),tools=page.locator('#ground-arm-tools');
 const guides=()=>page.locator('#ground-markers').evaluate(el=>JSON.parse(el.dataset.armGuides));
 const kesa=id==='kesa-gatame';
 const rightTarget=()=>page.locator('#ground-markers').evaluate(el=>JSON.parse(el.dataset.targets)[1]);
 const original=await guides();
 const armpit=await rightTarget();
 await toggle.click();
 await tools.waitFor();
 assert.equal(await page.locator('#ground-arm-under').isVisible(),false);
 await page.locator('[data-arm-side="1"]').click();
 const height=page.locator('#ground-arm-height');
 const heightInput=value=>page.waitForFunction(expected=>Number(document.querySelector('#ground-arm-height').value)===expected,value);
 await heightInput(kesa?6:17);
 const wristHeight=Number(await height.inputValue());
 if(kesa){
  await height.press('ArrowRight');
  await heightInput(7);
  await page.locator('#ground-arm-under').click();
  await page.waitForFunction(()=>document.querySelector('#ground-arm-height').value==='4');
  assert.equal(await page.locator('[data-arm-view=angle]').getAttribute('aria-pressed'),'true');
  if(width===1440)await page.screenshot({path:`${out}/kesa-underarm-${width}.png`,fullPage:true});
  await page.locator('[data-arm-view=top]').click();
  await page.waitForFunction(point=>{
   const targets=JSON.parse(document.querySelector('#ground-markers').dataset.targets);
   return JSON.stringify(targets[1])===point;
  },JSON.stringify(armpit));
  const wrist=(await guides())[1].wrist;
  assert(Math.hypot(wrist.x-armpit.x,wrist.y-armpit.y)<2,'underarm preset reaches the marked armpit');
  await page.locator('#ground-arm-default').click();
 }else assert.equal(await page.locator('#ground-arm-under').isVisible(),false);
 await page.waitForFunction(value=>Number(document.querySelector('#ground-arm-height').value)===value,wristHeight);
 await page.locator('[data-arm-view=angle]').click();
 await page.waitForFunction(expected=>document.querySelector('#ground-markers').dataset.armGuides!==expected,JSON.stringify(original));
 const fromAngle=await guides();
 await height.press('ArrowRight');
 await page.waitForFunction(y=>JSON.parse(document.querySelector('#ground-markers').dataset.armGuides)[1].wrist.y<y,fromAngle[1].wrist.y);
 if(width===1440)await page.screenshot({path:`${out}/${id}-editor-angle.png`,fullPage:true});
 await page.locator('[data-arm-view=top]').click();
 await page.locator('#ground-arm-default').click();
 await page.waitForFunction(value=>Number(document.querySelector('#ground-arm-height').value)===value,wristHeight);
 await page.locator('[data-arm-side="0"]').click();
 const bend=page.locator('#ground-arm-bend'),initialBend=Number(await bend.inputValue());
 await bend.press('ArrowRight');
 await page.waitForFunction(value=>Number(document.querySelector('#ground-arm-bend').value)>value,initialBend);
 await page.locator('[data-arm-side="1"]').click();
 await page.locator('#ground-arm-default').click();
 await page.locator('[data-arm-joint="wrist"]').press('Shift+ArrowUp');
 await page.waitForFunction(y=>JSON.parse(document.querySelector('#ground-markers').dataset.armGuides)[1].wrist.y<y,original[1].wrist.y);
 await page.keyboard.press('Escape');
 await tools.waitFor({state:'hidden'});
 await page.waitForFunction(expected=>document.querySelector('#ground-markers').dataset.armGuides===expected,JSON.stringify(original));
 await toggle.click();
 const wrist=page.locator('[data-arm-joint="wrist"]');
 await wrist.waitFor();
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 const box=await wrist.boundingBox();
 const x=box.x+box.width/2,y=box.y+box.height/2,dx=-18,dy=width===390?14:26;
 if(width===390){
  const touch=await page.context().newCDPSession(page);
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx,y:y+dy}]});
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await touch.detach();
 }else{
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x+dx,y+dy,{steps:8});
  await page.mouse.up();
 }
 await page.waitForFunction(before=>{
  const edited=JSON.parse(document.querySelector('#ground-markers').dataset.armGuides)[0].wrist;
  return Math.abs(edited.x-before.x+18)<1&&edited.y>before.y+10;
 },original[0].wrist);
 await page.screenshot({path:`${out}/${id}-editor-${width}.png`,fullPage:true});
 const changed=await guides();
 assert.deepEqual(changed[1],original[1]);
 assert.deepEqual(changed[0].elbow,original[0].elbow);
 await page.locator('[data-arm-side="1"]').click();
 await heightInput(wristHeight);
 await height.press('ArrowRight');
 await heightInput(wristHeight+1);
 await page.locator('#ground-arm-save').click();
 await page.reload({waitUntil:'domcontentloaded'});
 await page.waitForFunction(expected=>document.querySelector('#ground-markers')?.dataset.armGuides===expected,JSON.stringify(changed));
 assert.equal(await tools.isVisible(),false);
 await toggle.click();
 await page.locator('[data-arm-side="1"]').click();
 await heightInput(wristHeight+1);
 await page.locator('#ground-arm-cancel').click();
 return original;
}

(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  fs.mkdirSync(out,{recursive:true});
  const page=await browser.newPage({viewport:{width:1440,height:960},reducedMotion:'reduce'});
  page.setDefaultTimeout(12000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
   window.cameraRequests=0;
   const media=navigator.mediaDevices;
   if(media)media.getUserMedia=()=>{
    window.cameraRequests++;
    throw Error('Hold lessons must not request camera access');
   };
  });
  await page.goto(base+holds,{waitUntil:'domcontentloaded'});
  await page.locator('[data-group=osaekomi]').click();
  assert.equal(await page.locator('#tech-list [data-lesson]').count(),ids.length);
  assert.match(await page.locator('#start').innerText(),/^자세 보기/);
  await page.locator('#start').click();
  await page.waitForURL('**/'+ids[0]);
  for(const width of [1440,390]){
   await page.setViewportSize({width,height:960});
   for(const id of ids){
    const lang=width===390?'en':'ko';
    assert((await page.goto(base+holds+'/'+id+'?lang='+lang,{waitUntil:'domcontentloaded'})).ok(),id);
    const scene=page.locator('#ground-scene'),overlay=page.locator('#ground-markers');
    await page.waitForFunction(()=>Boolean(document.querySelector('#ground-markers')?.dataset.targets));
    assert.equal(await page.locator(removed).count(),0,id);
    assert.equal(await page.locator('#throw-screen video,#ground-start,#ground-phone,#ground-practice,#ground-result,#ground-countdown').count(),0,id);
    assert.equal(await scene.getAttribute('data-time'),'0.0000',id);
    assert.equal(await scene.getAttribute('data-resting'),'true',id);
    assert.equal(await page.locator('#ground-targets li').count(),2,id);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),id);
    await page.screenshot({path:`${out}/${id}-guide-${width}.png`,fullPage:true});
    const manual=id==='kesa-gatame'||id==='kuzure-kesa-gatame',yoko=id==='yoko-shiho-gatame';
    if(manual){
     const original=await editArms(page,width,id);
     await page.locator('#ground-arm-edit').click();
     await page.locator('#ground-arm-default').click();
     await page.waitForFunction(expected=>document.querySelector('#ground-markers').dataset.armGuides===expected,JSON.stringify(original));
     await page.locator('#ground-arm-save').click();
     await page.reload({waitUntil:'domcontentloaded'});
     await page.waitForFunction(expected=>document.querySelector('#ground-markers')?.dataset.armGuides===expected,JSON.stringify(original));
    }else{
     if(yoko){
      assert.equal(await overlay.getAttribute('data-phase'),'belt');
      assert.equal(await page.locator('[data-ground-phase="belt"]').getAttribute('aria-pressed'),'true');
      const belt=await scene.evaluate(canvas=>canvas.toDataURL());
      await page.locator('#throw-screen .viewport').screenshot({path:`${out}/${id}-belt-${width}.png`});
      await page.locator('[data-ground-phase="entry"]').click();
      await page.waitForFunction(()=>document.querySelector('#ground-markers').dataset.phase==='entry');
      assert.notEqual(await scene.evaluate(canvas=>canvas.toDataURL()),belt);
      await page.reload({waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>document.querySelector('#ground-markers')?.dataset.phase==='belt');
      assert.equal(await scene.evaluate(canvas=>canvas.toDataURL()),belt);
     }else assert.equal(await page.locator('[data-ground-phase]').count(),0,id);
     await page.locator('#ground-arm-edit').click();
     await page.locator('[data-arm-view="angle"]').click();
     await page.locator('[data-arm-joint="wrist"]').waitFor();
     await page.locator('#throw-screen .viewport').screenshot({path:`${out}/${id}-oblique-${width}.png`});
     await page.keyboard.press('Escape');
     await page.locator('#ground-arm-tools').waitFor({state:'hidden'});
     if(yoko)await page.waitForFunction(()=>document.querySelector('#ground-markers').dataset.phase==='belt');
    }
    assert.equal(await page.evaluate(()=>window.cameraRequests),0,id);
    console.log(`${id} (${width}): static guide and editor without camera access`);
   }
  }
  await page.goto(base+'/katame-waza/shime-waza/nami-juji-jime',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>typeof document.querySelector('#practice-screen #start')?.onclick==='function');
  await page.locator('#practice-screen #start').click();
  await page.waitForFunction(()=>window.cameraRequests===1);
  assert.deepEqual(errors,[]);
 }finally{
  await browser.close();
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
