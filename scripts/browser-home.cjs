const {chromium}=require(process.argv[2]||'playwright');
const assert=require('node:assert/strict');
const base=process.env.SITE_URL||'http://127.0.0.1:5174/dist/';
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{
 const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const cases=[['katame','shime',0,'katame-waza/shime-waza/nami-juji-jime','#practice-screen'],['katame','shime',1,'katame-waza/shime-waza/kata-juji-jime','#practice-screen'],['katame','shime',2,'katame-waza/shime-waza/gyaku-juji-jime','#practice-screen'],['katame','kansetsu',0,'katame-waza/kansetsu-waza/juji-gatame','#throw-screen'],['katame','osaekomi',0,'katame-waza/osaekomi-waza/kesa-gatame','#throw-screen'],['katame','osaekomi',1,'katame-waza/osaekomi-waza/kuzure-kesa-gatame','#throw-screen'],['katame','osaekomi',2,'katame-waza/osaekomi-waza/yoko-shiho-gatame','#throw-screen'],['katame','osaekomi',3,'katame-waza/osaekomi-waza/tate-shiho-gatame','#throw-screen'],['throws',null,0,'throws/o-soto-gari','#throw-screen'],['throws',null,1,'throws/o-uchi-gari','#throw-screen'],['throws',null,2,'throws/ippon-seoi-nage','#throw-screen'],['basics',null,0,'basics/belt','#belt-screen'],['basics',null,1,'basics/hindu-push-up','#baemilgi-screen']];
 for(const [course,group,lesson,path,screen]of cases){
  console.log('Checking '+path);await page.goto(base);await page.waitForFunction(()=>document.querySelector('.scene')?.dataset.shader==='ready');
  assert.equal(await page.locator('#camera,#motion,dialog').count(),0);
  await page.locator(`[data-course=${course}]`).click();if(group)await page.locator(`[data-group=${group}]`).click();
  await page.locator(`[data-lesson="${lesson}"]`).click();
  if(group==='kansetsu'){
   assert.deepEqual(await page.locator('#tech-list [data-lesson]').evaluateAll(items=>items.map(item=>item.firstChild.textContent)),['팔가로누워꺾기']);
   assert.match(await page.locator('#start').innerText(),/^시연 보기/);
  }
  if(group==='osaekomi'){
   assert.deepEqual(await page.locator('#tech-list [data-lesson]').evaluateAll(items=>items.map(item=>item.firstChild.textContent)),['곁누르기','곁고쳐누르기','가로누르기','세로누르기']);
   assert.match(await page.locator('#start').innerText(),lesson===0?/^수련하기/:/^시연 보기/);
  }
  await page.locator('#start').click();
  await page.waitForURL(base+path);await page.locator(screen).waitFor({state:'visible'});
  if(group==='kansetsu'){
   assert.equal(await page.locator(screen+' h1').innerText(),'팔가로누워꺾기');
   assert.equal(await page.locator('#ground-scene,#ground-start,#ground-phone').count(),0);
  }
  await page.locator(screen+' canvas:visible').first().waitFor({state:'visible'});
  if(screen==='#belt-screen')await page.waitForFunction(()=>document.querySelector('#belt-canvas').dataset.sourceState==='ready');
  await page.waitForFunction(()=>document.querySelector('.lesson-atmosphere')?.dataset.shader==='ready');
  assert.equal(await page.locator('body').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(226, 225, 217)');
  await page.screenshot({path:'.test-output/design/lesson-'+path.split('/').pop()+'.png'});
  await page.locator('#back-menu').click();await page.locator('.scene').waitFor({state:'visible'});
  assert.equal(await page.locator(`[data-course=${course}]`).getAttribute('aria-current'),'true');
  if(group)assert.equal(await page.locator(`[data-group=${group}]`).getAttribute('aria-current'),'true');
 }
 await page.goto(base+'throws/o-soto-gari');await page.locator('#throw-screen canvas:visible').first().waitFor({state:'visible'});
 await page.locator('#brand-home').click();await page.waitForURL(base);await page.locator('.scene').waitFor();
 const t=await page.locator('#ink-fluid').getAttribute('data-time');await page.waitForTimeout(900);assert(Number(await page.locator('#ink-fluid').getAttribute('data-time'))>Number(t));
 await page.screenshot({path:'.test-output/design/main-live.png'});
 await page.locator('[data-course=basics]').click();
 assert.deepEqual(await page.locator('[data-lesson]').evaluateAll(items=>items.map(item=>item.firstChild.textContent)),['띠 매는 법','배밀기','낙법']);
 await page.locator('[data-lesson="2"]').click();assert(await page.locator('#start').isDisabled());
 await page.setViewportSize({width:390,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 const forbiddenRequests=[];
 page.on('request',request=>{
  if(/\/(?:judo-stop-[^/]+|ground-lesson|tracker|phone-camera-host)\.js$/.test(new URL(request.url()).pathname))forbiddenRequests.push(request.url());
 });
 const positionLessons=[
  ['kansetsu','juji-gatame','팔가로누워꺾기','Juji-gatame'],
  ['osaekomi','kuzure-kesa-gatame','곁고쳐누르기','Kuzure-kesa-gatame'],
  ['osaekomi','yoko-shiho-gatame','가로누르기','Yoko-shiho-gatame'],
  ['osaekomi','tate-shiho-gatame','세로누르기','Tate-shiho-gatame'],
 ];
 const canvas=page.locator('#ground-position-canvas');
 const play=page.locator('#ground-position-play');
 const time=()=>canvas.getAttribute('data-time');
 for(const width of [390,768,1440]){
  await page.setViewportSize({width,height:900});
  for(const [group,id,ko,en] of positionLessons)for(const lang of ['ko','en']){
   await page.emulateMedia({reducedMotion:lang==='ko'?'reduce':'no-preference'});
   const category=base+'katame-waza/'+group+'-waza';
   const url=category+'/'+id+'?lang='+lang+'&exclude_visits=1';
   const check=async()=>{
    await canvas.waitFor({state:'visible'});
    assert.equal(await page.locator('#throw-screen h1').innerText(),lang==='ko'?ko:en);
    assert.equal(await canvas.getAttribute('data-technique'),id);
    await page.waitForFunction(()=>Number(document.querySelector('#ground-position-canvas').dataset.time)>.1);
    assert.equal(await page.locator('#throw-screen video,#ground-scene,#ground-start,#ground-phone').count(),0);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   };
   const response=await page.goto(url,{waitUntil:'domcontentloaded'});
   assert.equal(response.status(),200);
   await check();
   if(width===1440&&lang==='ko'){
    await page.reload({waitUntil:'domcontentloaded'});await check();
    await play.click();
    const pixels=new Set();
    for(const view of ['angle','top','side']){
     const button=page.locator('[data-position-view='+view+']');
     await button.click();
     assert.equal(await button.getAttribute('aria-pressed'),'true');
     pixels.add(await canvas.evaluate(c=>c.toDataURL()));
     await canvas.screenshot({path:'.test-output/design/'+id+'-'+view+'.png'});
    }
    assert.equal(pixels.size,3);
    await page.locator('[data-position-view=angle]').click();
    const startPixels=await canvas.evaluate(c=>c.toDataURL());
    const resumeTarget=id==='kuzure-kesa-gatame'?2.65:Math.min(3.8,Number(await time())+.75);
    await play.click();
    await page.waitForFunction(target=>Number(document.querySelector('#ground-position-canvas').dataset.time)>target,resumeTarget);
    await play.click();
    const paused=await time();
    assert.notEqual(await canvas.evaluate(c=>c.toDataURL()),startPixels);
    await canvas.screenshot({path:'.test-output/design/'+id+'-moving.png'});
    await page.waitForTimeout(200);
    assert.equal(await time(),paused);
    await play.click();
    await page.waitForFunction(()=>document.querySelector('#ground-position-canvas').dataset.time==='4.0000',{},{timeout:15000});
    await play.click();
    assert(Number(await time())<1);
   }
   await page.locator('#back-menu').click();
   await page.waitForURL(category+'?lang='+lang+'&exclude_visits=1');
   assert.equal(await page.locator('[data-group='+group+']').getAttribute('aria-current'),'true');
  }
 }
 assert.deepEqual(forbiddenRequests,[],'position demonstrations must not load camera or tap lesson code');
 assert.equal((await page.request.get(base+'katame-waza/kansetsu-waza/ude-garami')).status(),404);
 assert.deepEqual(errors,[]);console.log('PASS: all 13 lesson links and 24 bilingual/responsive demo cases, including autoplay with both motion preferences, pause, replay, view changes and no camera requests.');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
