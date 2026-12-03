const {chromium}=require(process.argv[2]||'playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');

const base=process.env.SITE_URL||'http://127.0.0.1:5173/dist';
const holds='/katame-waza/osaekomi-waza';
const ids=['kesa-gatame','kuzure-kesa-gatame','yoko-shiho-gatame','tate-shiho-gatame'];
const removed='#ground-play,#ground-guide,#ground-demo-controls,#ground-demo-panel,[data-ground-view]';
const out='.test-output/ground-arm-practice';

async function feed(page,targets,swap=false){
 await page.evaluate(({targets,swap})=>{
  const area=document.querySelector('#ground-scene').getBoundingClientRect();
  const hands=targets.map(({x,y})=>{
   const point=(dx,dy)=>({x:1-(x+dx)/area.width,y:(y+dy)/area.height,z:0,visibility:1});
   const size=area.height*.04,hand=[point(0,size)];
   for(let i=1;i<=4;i++)hand.push(point(-size*.28*i,size*.04*i));
   for(let i=0;i<4;i++){
    const offset=(i-1.5)*size*.28;
    hand.push(point(offset,0),point(offset,-size*.55),point(offset,-size*.6),point(offset,-size*.31));
   }
   return hand;
  });
  const points=Array(33).fill(null);
  if(hands.length===2){
   points[15]=hands[swap?1:0][0];
   points[16]=hands[swap?0:1][0];
  }
  window.groundFixture={hands,points};
 },{targets,swap});
}

function waitForHands(page,live,matched){
 return page.waitForFunction(([live,matched])=>{
  const {liveHands,matched:score}=document.querySelector('#ground-hands').dataset;
  return Number(liveHands)===live&&Number(score)===matched;
 },[live,matched]);
}

async function feedForearms(page,mode,mirrored){
 await page.evaluate(({mode,mirrored})=>{
  const area=document.querySelector('#ground-scene').getBoundingClientRect();
  const [left,right]=JSON.parse(document.querySelector('#ground-hands').dataset.armGuides);
  const point=({x,y})=>({x:mirrored?1-x/area.width:x/area.width,y:y/area.height,visibility:1});
  const points=Array(33).fill(null);
  const [a,b]=mode==='swapped'?[right,left]:[left,right];
  if(mode!=='empty'){
   points[11]=point({x:a.elbow.x-15,y:a.elbow.y+25});
   points[12]=point({x:b.elbow.x-15,y:b.elbow.y+25});
   points[13]=point(a.elbow);
   points[14]=point(mode==='backwards'?{x:b.wrist.x+10,y:b.wrist.y}:b.elbow);
   points[15]=point(a.wrist);
   points[16]=point(mode==='shallow'?{x:b.through.x-2,y:b.through.y}:b.wrist);
  }
  window.groundFixture={points,hands:[]};
 },{mode,mirrored});
}

function waitForArms(page,live,matched){
 return page.waitForFunction(([live,matched])=>{
  const {liveArms,matched:score}=document.querySelector('#ground-hands').dataset;
  return Number(liveArms)===live&&Number(score)===matched;
 },[live,matched]);
}

async function checkArmSilhouettes(page,live){
 const parts=await page.locator('#ground-hands').evaluate((canvas,live)=>{
  const {width,height}=canvas.getBoundingClientRect();
  const sx=canvas.width/width,sy=canvas.height/height;
  const ctx=canvas.getContext('2d');
  const guides=JSON.parse(canvas.dataset.armGuides);
  return guides.map(({elbow,wrist})=>{
   const dx=wrist.x-elbow.x,dy=wrist.y-elbow.y,length=Math.hypot(dx,dy);
   const painted=(along,across)=>{
    const x=(elbow.x+dx*along-dy/length*across)*sx;
    const y=(elbow.y+dy*along+dx/length*across)*sy;
    const [r,g,b,a]=ctx.getImageData(Math.round(x),Math.round(y),1,1).data;
    return a>130&&(live?b>r+35&&b>g:r>155&&g>135&&b>115);
   };
   const insideSleeve=width<500?4:7;
   // Sample near the elbow, clear of the contact ring drawn over the wrist.
   return [painted(.28,insideSleeve)&&painted(.28,-insideSleeve),painted(1+7/length,0)];
  });
 },live);
 assert.deepEqual(parts,[[true,true],[true,true]],live?'tracked forearms and palms':'guide forearms and palms');
}

(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:[
  '--use-angle=swiftshader','--enable-unsafe-swiftshader',
  '--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--disable-background-timer-throttling',
 ]});
 try{
  fs.mkdirSync(out,{recursive:true});
  const page=await browser.newPage({viewport:{width:1440,height:960},permissions:['camera'],reducedMotion:'reduce'});
  page.setDefaultTimeout(12000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
   window.groundFixture={hands:[],points:null};
   const NativeWorker=window.Worker;
   window.Worker=class extends NativeWorker{
    postMessage(data,transfer){
     if(data.type==='init')window.groundTrackHands=data.trackHands;
     if(data.type==='frame')data.fixture=window.groundFixture;
     super.postMessage(data,transfer);
    }
   };
  });
  await page.route('**/src/tracker.js*',route=>route.fulfill({contentType:'text/javascript',body:`
   self.onmessage=({data})=>{
    if(data.type==='init')postMessage({type:'ready'});
    if(data.type==='frame'){data.bitmap.close();postMessage({type:'result',time:data.time,...data.fixture});}
   };
  `}));
  await page.goto(base+holds,{waitUntil:'domcontentloaded'});
  await page.locator('[data-group=osaekomi]').click();
  assert.equal(await page.locator('#tech-list [data-lesson]').count(),ids.length);
  await page.locator('#start').click();
  await page.waitForURL('**/'+ids[0]);
  for(const width of [1440,390]){
   await page.setViewportSize({width,height:960});
   for(const id of ids){
    const lang=width===390?'en':'ko';
    assert((await page.goto(base+holds+'/'+id+'?lang='+lang,{waitUntil:'domcontentloaded'})).ok(),id);
    const scene=page.locator('#ground-scene');
    await page.waitForFunction(()=>Boolean(document.querySelector('#ground-hands')?.dataset.targets));
    assert.equal(await page.locator(removed).count(),0,id);
    assert.equal(await scene.getAttribute('data-time'),'0.0000',id);
    assert.equal(await scene.getAttribute('data-resting'),'true',id);
    assert.equal(await page.locator('#ground-targets li').count(),2,id);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),id);
    await page.screenshot({path:`${out}/${id}-${width}.png`,fullPage:true});
    const kesa=id==='kesa-gatame';
    if(kesa)await checkArmSilhouettes(page,false);
    if(width===390&&!kesa)continue;
    const initial=await scene.evaluate(canvas=>canvas.toDataURL());
    const targets=await page.locator('#ground-hands').evaluate(element=>JSON.parse(element.dataset.targets));
    const mirrored=width!==390;
    await page.locator('#ground-mirror').setChecked(mirrored);
    await page.locator('#ground-start').click();
    await page.locator('#ground-countdown').waitFor();
    assert.equal(await page.evaluate(()=>window.groundTrackHands),!kesa,id);
    if(kesa){
     await feed(page,targets);
     await page.locator('#ground-countdown').waitFor({state:'hidden'});
     await waitForArms(page,0,0);
     assert.equal(await page.locator('#ground-hold').evaluate(element=>element.value),0);
     for(const [mode,matched] of [['swapped',0],['backwards',1],['shallow',1],['valid',2],['empty',0]]){
      await feedForearms(page,mode,mirrored);
      await waitForArms(page,mode==='empty'?0:2,matched);
      if(mode==='shallow'&&width===1440)await page.locator('#throw-screen .viewport').screenshot({path:`${out}/${id}-before-contact.png`});
     }
     await page.waitForFunction(()=>document.querySelector('#ground-hold').value===0);
     await feedForearms(page,'valid',mirrored);
     await waitForArms(page,2,2);
     await waitForHands(page,0,2);
    }else{
     await feed(page,targets,true);
     await waitForHands(page,2,0);
     await page.locator('#ground-countdown').waitFor({state:'hidden'});
     assert.equal(await page.locator('#ground-hold').evaluate(element=>element.value),0,id);
     await feed(page,[]);
     await waitForHands(page,0,0);
     await page.locator('#ground-reset').click();
     await feed(page,targets);
     await waitForHands(page,2,2);
    }
    await page.waitForFunction(()=>document.querySelector('#ground-hold').value===1);
    assert.equal(await page.locator('#ground-score').innerText(),'2/2',id);
    const active=await scene.evaluate(canvas=>canvas.toDataURL());
    assert(active===initial,id+': the partner frame changed');
    if(kesa){
     await checkArmSilhouettes(page,true);
     await page.screenshot({path:`${out}/${id}-live-${width}.png`,fullPage:true});
    }
    await page.locator('#ground-stop').click();
    await waitForHands(page,0,0);
    assert(await page.locator('#ground-video').evaluate(element=>element.srcObject===null),id);
    assert.equal(await scene.getAttribute('data-time'),'0.0000',id);
    console.log(`${id} (${width}): static partner, camera hold and stop`);
   }
  }
  assert.deepEqual(errors,[]);
  console.log('Four practice-only lessons verified at desktop and mobile widths');
 }finally{
  await browser.close();
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
