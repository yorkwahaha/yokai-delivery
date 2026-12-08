'use strict';
// Exact static public-file smoke at a Pages-style subpath; no server overlays,
// fixture hooks, real student storage, or complete natural runs.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),cp=require('node:child_process');
const sharp=require('sharp');
// Measure the actual composited world, not just draw counters. No GPU readback
// in the production render loop; screenshot sampling is test-only.
async function visibleWorld(p,label){
 const vp=p.viewportSize();
 const shot=await p.screenshot({scale:'css'});
 const {data,info}=await sharp(shot).extract({left:Math.floor(vp.width*.25),top:Math.floor(vp.height*.35),width:Math.floor(vp.width*.5),height:Math.floor(vp.height*.3)}).removeAlpha().raw().toBuffer({resolveWithObject:true});
 let visible=0;for(let i=0;i<data.length;i+=3)if(Math.max(data[i],data[i+1],data[i+2])>8)visible++;
 const fraction=visible/(info.width*info.height);
 assert.ok(fraction>.65,label+' composed world visible: '+fraction);
 return fraction;
}
const root=path.resolve(__dirname,'../..'),origin='https://classroom.example/yokai-delivery/';
const shipped=new Set(cp.execFileSync('git',['ls-files','-z','--cached','--others','--exclude-standard'],{cwd:root,encoding:'utf8'}).split('\0').filter(Boolean));
const mime={'.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.mp3':'audio/mpeg','.woff2':'font/woff2'};
async function run(browser,{query='',stage='night-town',blockedGL=false,touch=false}){
 const hd=query!=='?renderer=canvas';
 const p=await browser.newPage({viewport:touch?{width:844,height:390}:{width:1280,height:800},hasTouch:touch,isMobile:touch,serviceWorkers:'block'});
 const errors=[],missing=[],requests=[];p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.url().startsWith(origin)&&r.status()>=400)missing.push([r.status(),r.url().slice(origin.length)]);});
 try{
 await p.route(origin+'**',async route=>{
  const rel=decodeURIComponent(new URL(route.request().url()).pathname.slice('/yokai-delivery/'.length))||'index.html';
  requests.push(rel);const file=path.resolve(root,rel);
  if(!shipped.has(rel)||!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404,body:'not found'});
  return route.fulfill({path:file,contentType:mime[path.extname(file)]||'application/octet-stream'});
 });
 await p.addInitScript(({stage,blockedGL})=>{
  localStorage.setItem('yokai.overworld.lastNode',stage);
  localStorage.setItem('yokai-tutorial-v1',JSON.stringify('skip'));
  localStorage.setItem('yokai-delivery-v1',JSON.stringify({best:1234,coins:19,progress:{unlocked:{'night-town':true,'rain-port':true},completed:{'night-town':true},stages:{'night-town':{clears:1}}}}));
  window.glAttempts=0;const get=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(kind,...args){if(/^webgl/i.test(kind)){glAttempts++;if(blockedGL)return null;}return get.call(this,kind,...args);};
 },{stage,blockedGL});
 await p.goto(origin+query);
 await p.waitForFunction(()=>window.DEV_MODE&&window.RENDERER&&document.body.dataset.gameScreen==='menu');
 if(hd)await p.waitForFunction(()=>!!window.HD2D_V04R,null,{timeout:15000});
 const pre=await p.evaluate(()=>({dev:DEV_MODE.isDevMode(location),key:DEV_MODE.sessionKey(location),gl:glAttempts,hd:!!window.HD2D_V04R,fixture:!!window.a2Proof||!!window.v04Audit,links:[...document.querySelectorAll('#hd2d-panel a')].length}));
 assert.equal(await p.evaluate(()=>RENDERER.getCtx().getContextAttributes().alpha),hd,'HUD alpha chosen at initial context creation');
 assert.equal(pre.dev,false);assert.equal(pre.key,'yokai-delivery-v1');assert.equal(pre.gl,0);assert.equal(pre.fixture,false);assert.equal(pre.links,0);
 if(!hd){assert.equal(pre.hd,false);assert.ok(!requests.some(s=>s.startsWith('js/hd2d/')));}
 const tapBox=async code=>{const pt=await p.evaluate(code);await p.touchscreen.tap(pt.x,pt.y);};
 if(touch)await tapBox(()=>{const b=UI.MENU_BTNS[0],v=VIEWPORT.get();return{x:(b.x+b.w/2+v.offsetX)*v.scale,y:(b.y+b.h/2+v.offsetY)*v.scale};});
 else{await p.locator('#game').focus();await p.keyboard.press('Enter');}
 await p.waitForFunction(()=>document.body.dataset.gameScreen==='map');
 await p.waitForFunction(()=>window.MAP_ART_READY!==false,null,{timeout:20000});
 assert.equal(await p.evaluate(()=>glAttempts),0);
 if(touch)await tapBox(()=>{const b=OVERWORLD.enterButton(),v=VIEWPORT.get();return{x:(b.x+b.w/2+v.offsetX)*v.scale,y:(b.y+b.h/2+v.offsetY)*v.scale};});
 else await p.keyboard.press('Enter');
 await p.waitForFunction(()=>document.body.dataset.gameScreen==='other',null,{timeout:20000});
 await p.waitForFunction(id=>window.__ACTIVE_STAGE===id,stage);
 let movement=null,pixels={};
 if(hd&&stage==='night-town'&&!blockedGL){
  await p.waitForFunction(()=>HD2D_V04R.summary().worldFrames>=20,null,{timeout:45000});
  await p.waitForTimeout(2500);
  pixels.hd=await visibleWorld(p,'HD-2D');
  if(!touch){
   const first=await p.evaluate(()=>HD2D_V04R.summary().lastCounters.player);
   await p.locator('#game').focus();await p.keyboard.down('d');await p.waitForTimeout(550);await p.keyboard.up('d');
   const after=await p.evaluate(()=>HD2D_V04R.summary().lastCounters.player);
   movement={first,after};assert.ok(after[0]>first[0]+5,'WASD actual position');
   await p.locator('#hd2d-panel summary').click();await p.locator('#hd2d-mode').selectOption('canvas');
   await p.waitForFunction(()=>HD2D_V04R.summary().backend==='Canvas'&&HD2D_V04R.summary().releases>=1);
   pixels.canvas=await visibleWorld(p,'Canvas fallback');
   await p.locator('#hd2d-mode').selectOption('three');await p.waitForFunction(()=>HD2D_V04R.summary().backend==='HD-2D',null,{timeout:45000});
   await p.evaluate(()=>document.querySelector('#hd2d-world').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
   try{await p.waitForFunction(()=>HD2D_V04R.summary().losses===1&&HD2D_V04R.summary().backend==='Canvas',null,{timeout:6000});}catch(e){console.error('loss diagnostics',JSON.stringify(await p.evaluate(()=>{const x=HD2D_V04R.summary();return {losses:x.losses,backend:x.backend,releases:x.releases,requested:x.requested,reason:x.frameReason,fallbacks:x.fallbacks,glAttempts,visible:!document.querySelector('#hd2d-world').hidden};})));throw e;}
   await p.locator('#hd2d-mode').selectOption('three');await p.waitForFunction(()=>HD2D_V04R.summary().backend==='HD-2D',null,{timeout:45000});
  }
 }else if(hd)await p.waitForFunction(()=>HD2D_V04R.summary().canvasFrames>=15,null,{timeout:25000});
 else await p.waitForTimeout(350);
 const x=await p.evaluate(()=>{const s=window.HD2D_V04R?.summary();return {gl:glAttempts,backend:s?.backend??'Canvas',world:s?.worldFrames??0,canvas:s?.canvasFrames??0,losses:s?.losses??0,releases:s?.releases??0,reason:s?.frameReason,requested:s?.requested,mask:s?.visualMask,depth:s?.depthProfile,key:DEV_MODE.sessionKey(location),best:JSON.parse(localStorage.getItem('yokai-delivery-v1')).best,unlocked:STORE.isStageUnlocked('rain-port')};});
 const hdMissing=missing.filter(m=>m[1].startsWith('js/hd2d/')||m[1].includes('player__hd2d'));
 assert.deepEqual(errors,[]);assert.deepEqual(hdMissing,[]);assert.equal(x.best,1234);assert.equal(x.unlocked,true);
 if(!hd||stage!=='night-town'){assert.equal(x.gl,0);assert.equal(x.world,0);}
 if(blockedGL){assert.equal(x.backend,'Canvas');assert.equal(x.world,0);}
 if(hd&&stage==='night-town'&&!blockedGL){assert.ok(x.world>=20);assert.equal(x.losses,touch?0:1);assert.equal(x.mask,11);assert.equal(x.depth,'c-lite');}
 console.log(JSON.stringify({query,stage,blockedGL,touch,pre,x,movement,pixels,errors,missing,hdRequests:requests.filter(s=>s.startsWith('js/hd2d/')).length}));
 }finally{await p.close();}
}
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});try{
 for(const options of [{query:'?renderer=canvas'},{},{query:'?renderer=hd2d&utm_source=class'},{query:'?v=64abcfa',stage:'rain-port'},{blockedGL:true},{touch:true}])await run(b,options);
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
