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
const root=path.resolve(__dirname,'../..'),portLab=process.argv.includes('--rain-port-dev'),origin=portLab?'http://127.0.0.1:8857/':'https://classroom.example/yokai-delivery/';
const shipped=new Set(cp.execFileSync('git',['ls-files','-z','--cached','--others','--exclude-standard'],{cwd:root,encoding:'utf8'}).split('\0').filter(Boolean));
const mime={'.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.mp3':'audio/mpeg','.woff2':'font/woff2'};
async function run(browser,{query='',stage='night-town',blockedGL=false,touch=false}){
 const hd=query!=='?renderer=canvas';
 const p=await browser.newPage({viewport:touch?{width:844,height:390}:{width:1280,height:800},hasTouch:touch,isMobile:touch,serviceWorkers:'block'});
 const errors=[],missing=[],requests=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&/Shader Error|VALIDATE_STATUS|THREE.WebGLProgram/i.test(m.text()))errors.push(m.text());});p.on('response',r=>{if(r.url().startsWith(origin)&&r.status()>=400)missing.push([r.status(),r.url().slice(origin.length)]);});
 try{
 await p.route(origin+'**',async route=>{
  const rel=decodeURIComponent(new URL(route.request().url()).pathname.slice(portLab?1:'/yokai-delivery/'.length))||'index.html';
  requests.push(rel);const file=path.resolve(root,rel);
  if(!shipped.has(rel)||!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404,body:'not found'});
  return route.fulfill({path:file,contentType:mime[path.extname(file)]||'application/octet-stream'});
 });
 await p.addInitScript(({stage,blockedGL,portLab})=>{
  localStorage.setItem('yokai.overworld.lastNode',stage);
  localStorage.setItem('yokai-tutorial-v1',JSON.stringify('skip'));
  if(portLab)localStorage.setItem('yokai-hd2d-v07-rain-port-v1:tutorial-v1',JSON.stringify('skip'));
  localStorage.setItem('yokai-delivery-v1',JSON.stringify({best:1234,coins:19,progress:{unlocked:{'night-town':true,'rain-port':true},completed:{'night-town':true},stages:{'night-town':{clears:1}}}}));
  window.glAttempts=0;const get=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(kind,...args){if(/^webgl/i.test(kind)){glAttempts++;if(blockedGL)return null;}return get.call(this,kind,...args);};
 },{stage,blockedGL,portLab});
 await p.goto(origin+query);
 await p.waitForFunction(()=>window.DEV_MODE&&window.RENDERER&&document.body.dataset.gameScreen==='menu');
 if(hd)await p.waitForFunction(()=>!!window.HD2D_V04R,null,{timeout:15000});
 const pre=await p.evaluate(()=>({dev:DEV_MODE.isDevMode(location),key:DEV_MODE.sessionKey(location),gl:glAttempts,hd:!!window.HD2D_V04R,fixture:!!window.a2Proof||!!window.v04Audit,links:[...document.querySelectorAll('#hd2d-panel a')].length}));
 assert.equal(await p.evaluate(()=>RENDERER.getCtx().getContextAttributes().alpha),hd,'HUD alpha chosen at initial context creation');
 assert.equal(pre.dev,portLab);assert.equal(pre.key,portLab?'yokai-hd2d-v07-rain-port-v1':'yokai-delivery-v1');assert.equal(pre.gl,0);assert.equal(pre.fixture,false);assert.equal(pre.links,0);
 if(!hd){assert.equal(pre.hd,false);assert.ok(!requests.some(s=>s.startsWith('js/hd2d/')));}
 const tapBox=async code=>{const pt=await p.evaluate(code);await p.touchscreen.tap(pt.x,pt.y);};
 if(portLab){
  await p.getByRole('button',{name:'開發選關',exact:true}).click();
  await p.locator('#dev-stage-picker select').selectOption('rain-port');
  await p.getByRole('button',{name:'直接進關',exact:true}).click();
 }else{
 if(touch)await tapBox(()=>{const b=UI.MENU_BTNS[0],v=VIEWPORT.get();return{x:(b.x+b.w/2+v.offsetX)*v.scale,y:(b.y+b.h/2+v.offsetY)*v.scale};});
 else{await p.locator('#game').focus();await p.keyboard.press('Enter');}
 await p.waitForFunction(()=>document.body.dataset.gameScreen==='map');
 await p.waitForFunction(()=>window.MAP_ART_READY!==false,null,{timeout:20000});
 assert.equal(await p.evaluate(()=>glAttempts),0);
 if(touch)await tapBox(()=>{const b=OVERWORLD.enterButton(),v=VIEWPORT.get();return{x:(b.x+b.w/2+v.offsetX)*v.scale,y:(b.y+b.h/2+v.offsetY)*v.scale};});
 else await p.keyboard.press('Enter');
 }
 await p.waitForFunction(()=>document.body.dataset.gameScreen==='other',null,{timeout:20000});
 await p.waitForFunction(id=>window.__ACTIVE_STAGE===id,stage);
 let movement=null,pixels={},fixture=null;
 const capture=async name=>{if(portLab&&process.argv.includes('--capture')){
  const dir=path.join(root,'scratch','hd2d-v07-b0');fs.mkdirSync(dir,{recursive:true});
  await p.screenshot({path:path.join(dir,(touch?'touch-':'pc-')+name+'.png'),scale:'css'});
 }};
 if(hd&&['night-town','rain-port'].includes(stage)&&!blockedGL){
  // House comparison is a fixed presentation fixture from the first play frame.
  if(portLab&&process.argv.includes('--house-review'))await p.locator('#hd2d-port-scene').selectOption('still');
  try {await p.waitForFunction(()=>HD2D_V04R.summary().worldFrames>=20,null,{timeout:45000});} catch(e){console.error('world failed',JSON.stringify(await p.evaluate(()=>({summary:HD2D_V04R.summary(),art:window.S2_ART_PROD_CACHE?.loadError,screen:document.body.dataset.gameScreen}))),errors,missing);throw e;}
  await p.waitForTimeout(2500);
  pixels.hd=await visibleWorld(p,'HD-2D');await capture('opening-hd2d');
  if(portLab&&process.argv.includes('--house-review')){
   await p.locator('#hd2d-port-scene').selectOption('still');
   const select=p.locator('#hd2d-port-houses'),input=p.locator('#hd2d-port-house-files');
   assert.equal(await select.inputValue(),'original');
   assert.equal(await select.locator('option[value=trial]').evaluate(option=>option.disabled),true);
   const dir=path.join(root,'assets/img/stages/rain-port/objects');
   const names=['rain-port__building-port-teahouse.webp','rain-port__building-port-tavern.webp'];
   // Existing approved rasters with exchanged fixture filenames test only
   // the browser's local file path and cache invalidation, not new artwork.
   const fixtures=names.map((name,i)=>({name,mimeType:'image/webp',buffer:fs.readFileSync(path.join(dir,names[1-i]))}));
   await input.setInputFiles([fixtures[0]]);
   await p.waitForFunction(()=>document.querySelector('#hd2d-port-house-status').textContent.includes('同時'));
   assert.equal(await select.inputValue(),'original');
   const frame=async()=>{
    const n=await p.evaluate(()=>HD2D_V04R.summary().worldFrames+20);
    await p.waitForFunction(v=>HD2D_V04R.summary().worldFrames>=v,n,{timeout:15000});
    return p.evaluate(()=>HD2D_V04R.summary());
   };
   const before=await frame();
   await input.setInputFiles(fixtures);
   await p.waitForFunction(()=>HD2D_V04R.summary().portHouseLoaded.length===2);
   const after=await frame();assert.equal(after.portHouseMode,'trial');
   assert.equal(after.backend,'HD-2D');assert.deepEqual(before.lastCounters.player,after.lastCounters.player);
   assert.deepEqual(before.lastCounters.camera,after.lastCounters.camera);
   await visibleWorld(p,'B2.5 local trial');
   assert.ok(after.portHouseSources.every(s=>/^[a-f0-9]{64}$/.test(s.sha256)));
   const finish=p.locator('#hd2d-port-house-finish');
   assert.equal(await finish.inputValue(),'off');
   await finish.selectOption('on');const integrated=await frame();
   assert.equal(integrated.backend,'HD-2D');assert.equal(integrated.portHouseFinish,true);
   assert.ok(integrated.lastCounters.placement['port-house-art']?.count>0,'native building body submitted');
   assert.equal(integrated.lastCounters.placement['port-house-art'].count,integrated.lastCounters.placement['port-house-sign'].count);
   assert.deepEqual(integrated.lastCounters.camera,after.lastCounters.camera);
   assert.ok(integrated.lastCounters.textureBytes<=integrated.lastCounters.textureBudget);
   await visibleWorld(p,'B2.5R1 integrated');await capture('house-r1-b');
   await finish.selectOption('off');const plain=await frame();
   assert.equal(plain.portHouseFinish,false);assert.equal(plain.lastCounters.placement['port-house-art'],undefined);
   assert.deepEqual(plain.lastCounters.camera,after.lastCounters.camera);
   await capture('house-r1-a');
   console.log('B2.5R1 integrated',JSON.stringify({touch,body:integrated.lastCounters.placement['port-house-art'].count,bytes:integrated.lastCounters.textureBytes,uploadBytes:integrated.lastCounters.uploadBytes,frameTime:integrated.frameTime}));
   const extraNames=['rain-port__building-fish-workshop.webp','rain-port__building-port-warehouse.webp','rain-port__building-wharf-shop.webp'];
   const extra=extraNames.map((name,i)=>({name,mimeType:'image/webp',buffer:fs.readFileSync(path.join(dir,extraNames[(i+1)%3]))}));
   await input.setInputFiles([...fixtures,extra[0]]);
   await p.waitForFunction(()=>document.querySelector('#hd2d-port-house-status').textContent.includes('同時'));
   assert.equal(await p.evaluate(()=>HD2D_V04R.summary().portHouseLoaded.length),2);
   await input.setInputFiles([...fixtures,...extra]);
   await p.waitForFunction(()=>HD2D_V04R.summary().portHouseLoaded.length===5);
   await finish.selectOption('on');const five=await frame();
   assert.equal(five.portHouseMode,'trial');assert.equal(five.portHouseFinish,true);
   assert.equal(five.portHouseSources.length,5);
   assert.deepEqual(five.portHouseSources.slice(0,2),after.portHouseSources);
   assert.ok(five.portHouseSources.every(s=>/^[a-f0-9]{64}$/.test(s.sha256)));
   assert.ok(five.lastCounters.placement['port-house-art']?.count>0);
   assert.equal(five.lastCounters.placement['port-house-art'].count,five.lastCounters.placement['port-house-sign'].count);
   assert.deepEqual(five.lastCounters.camera,before.lastCounters.camera);
   assert.ok(five.lastCounters.textureBytes<=five.lastCounters.textureBudget);
   await visibleWorld(p,'B2.5R2 five file fixture');
   console.log('B2.5R2 five file fixture',JSON.stringify({touch,loaded:five.portHouseLoaded,body:five.lastCounters.placement['port-house-art'].count,bytes:five.lastCounters.textureBytes}));
   await finish.selectOption('off');
   await select.selectOption('original');const restored=await frame();
   assert.equal(restored.portHouseMode,'original');assert.equal(restored.backend,'HD-2D');
   assert.deepEqual(restored.lastCounters.camera,before.lastCounters.camera);
   assert.deepEqual(errors,[]);
   console.log('B2.5 local file A/B',JSON.stringify({touch,loaded:after.portHouseLoaded,restored:restored.portHouseMode,backend:restored.backend,errors}));
   return;
  }
  if(portLab&&process.argv.includes('--left-seam')){
   if(!touch){
    await p.setViewportSize({width:1649,height:949});
    await p.locator('#game').focus();await p.keyboard.down('a');await p.keyboard.down('w');await p.waitForTimeout(1090);await p.keyboard.up('w');await p.waitForTimeout(1190);await p.keyboard.up('a');
   }
   await p.locator('#hd2d-port-scene').selectOption('still');
   await p.locator('#hd2d-port-wet').selectOption('on');
   await p.waitForTimeout(400);
   const before=await p.evaluate(()=>HD2D_V04R.summary().lastCounters);
   // The reported straight edge is a legacy weather rectangle on the
   // transparent HUD, not a texture boundary. Measure its actual alpha.
   const hudAlpha=await p.evaluate(()=>{
    const c=document.querySelector('#game'),g=c.getContext('2d');
    const data=g.getImageData(Math.floor(c.width*.26),Math.floor(c.height*.29),Math.floor(c.width*.20),Math.floor(c.height*.32)).data;
    let covered=0,alpha=0;for(let i=3;i<data.length;i+=4){covered+=+(data[i]>3);alpha+=data[i];}
    return {covered:covered/(data.length/4),mean:alpha/(data.length/4)};
   });
   console.log('left HUD alpha',JSON.stringify({touch,player:before.player,camera:before.camera,...hudAlpha}));
   const image=await p.locator('#hd2d-world').screenshot({scale:'css'});
   await capture('left-cached');
   await p.evaluate(()=>document.querySelector('#game').style.visibility='hidden');
   await capture('left-world-only');
   await p.evaluate(()=>{document.querySelector('#game').style.visibility='';document.querySelector('#hd2d-world').style.visibility='hidden';});
   await capture('left-hud-only');
   await p.evaluate(()=>document.querySelector('#hd2d-world').style.visibility='');
   await p.locator('#hd2d-mode').selectOption('canvas');
   await p.waitForFunction(()=>HD2D_V04R.summary().backend==='Canvas');
   await capture('left-canvas');
   await p.locator('#hd2d-mode').selectOption('three');
   await p.waitForFunction(()=>HD2D_V04R.summary().backend==='HD-2D',null,{timeout:45000});
   await p.waitForTimeout(400);
   const after=await p.evaluate(()=>HD2D_V04R.summary().lastCounters);
   const rebuilt=await p.locator('#hd2d-world').screenshot({scale:'css'});
   await capture('left-rebuilt');
   const a=await sharp(image).removeAlpha().raw().toBuffer(),b=await sharp(rebuilt).removeAlpha().raw().toBuffer();
   let diff=0;for(let i=0;i<a.length;i++)diff+=Math.abs(a[i]-b[i]);
   console.log('left cached vs rebuilt',JSON.stringify({touch,camera:before.camera,player:before.player,after:after.camera,mean:diff/a.length,errors}));
   assert.deepEqual(before.camera,after.camera);assert.deepEqual(before.player,after.player);
   assert.ok(hudAlpha.covered<.06,'legacy weather rectangle covers HUD: '+JSON.stringify(hudAlpha));
   return;
  }
  if(portLab&&process.argv.includes('--north-seam')){
   await p.evaluate(()=>{
    const orig=RENDERER.publishPortFloor;
    RENDERER.publishPortFloor=function(sink,view,key,chunks,...rest){
     if(window.__northCapture){
      window.__northCapture=false;const tiles=[];
      const wrapped=Object.create(sink);
      // Frozen sink has non-writable inherited methods; define own explicitly.
      Object.defineProperty(wrapped,'tile',{value:(key,x,z,size,revision,draw,pad)=>{
       const c=document.createElement('canvas');c.width=c.height=size+pad*2;
       const g=c.getContext('2d',{willReadFrequently:true});g.translate(pad-x,pad-z);draw(g);
       tiles.push({x,z,size,pad,data:g.getImageData(0,0,c.width,c.height).data});
       return sink.tile(key,x,z,size,revision,draw,pad);
      }});
      orig.call(this,wrapped,view,key,chunks,...rest);
      const differences=[];
      for(const a of tiles)for(const b of tiles)if(a.z===b.z&&a.x+a.size===b.x){
       const w=a.size+2*a.pad;let sum=0,top=0,land=0,max=0;
       for(let y=0;y<w;y++)for(let x=0;x<2*a.pad;x++)for(let k=0;k<3;k++){
        const d=Math.abs(a.data[(y*w+x+a.size)*4+k]-b.data[(y*w+x)*4+k]);sum+=d;max=Math.max(max,d);
        if(a.z+y-a.pad<180)top+=d;else land+=d;
       }
       differences.push({x:b.x,z:a.z,mean:sum/(w*2*a.pad*3),top,land,max});
      }
      window.__northResult={view,differences,tiles:tiles.map(t=>[t.x,t.z])};
     }else return orig.call(this,sink,view,key,chunks,...rest);
    };
   });
   if(!touch){await p.locator('#game').focus();await p.keyboard.down('w');await p.waitForTimeout(2000);await p.keyboard.up('w');}
   for(let i=0;i<3;i++){
    await p.locator('#hd2d-port-scene').selectOption('still');
    await p.evaluate(()=>{window.__northResult=null;window.__northCapture=true;});
    await p.waitForFunction(()=>window.__northResult!==null,null,{timeout:10000});
    const result=await p.evaluate(()=>({camera:HD2D_V04R.summary().lastCounters.camera,player:HD2D_V04R.summary().lastCounters.player,...window.__northResult}));
    console.log('north real tile continuity',JSON.stringify({touch,i,...result}));
    await capture('north-'+i);
    if(i<2){await p.locator('#hd2d-port-scene').selectOption('live');if(!touch){await p.locator('#game').focus();await p.keyboard.down('d');await p.waitForTimeout(1700);await p.keyboard.up('d');}}
   }
   return;
  }
  if(!touch){
   const first=await p.evaluate(()=>HD2D_V04R.summary().lastCounters.player);
   await p.locator('#game').focus();await p.keyboard.down('d');await p.waitForTimeout(550);await p.keyboard.up('d');
   const after=await p.evaluate(()=>HD2D_V04R.summary().lastCounters.player);
   movement={first,after};assert.ok(after[0]>first[0]+5,'WASD actual position '+JSON.stringify(movement));
  }
  if(portLab){
   const seam=await p.evaluate(()=>{
    const bounds={minY:180,maxY:780},stone=window.portGroundPick('stone')();
    const width=stone.naturalWidth,span=Math.round(width*(width<=600?1:.5));
    const paint=(left,top,w,h,seamless)=>{
     const c=document.createElement('canvas');c.width=w;c.height=h;
     const g=c.getContext('2d',{willReadFrequently:true});g.translate(-left,-top);
     RENDERER.paintPortBoundedTerrain(g,{left,top,width:w,height:h},[],stone,bounds,seamless);
     return g;
    };
    const seamJump=g=>{
     const a=g.getImageData(0,0,g.canvas.width,g.canvas.height).data;let sum=0;
     for(let y=0;y<g.canvas.height;y++)for(let k=0;k<3;k++){
      const i=(y*g.canvas.width+span)*4+k;sum+=Math.abs(a[i]-a[i-4]);
     }
     return sum/(g.canvas.height*3);
    };
    const original=paint(0,225,span+32,180,false),fixed=paint(0,225,span+32,180,true);
    const originalJump=seamJump(original),fixedJump=seamJump(fixed);
    // Independently painted 512-world tiles overlap by eight texels.
    // Compare their common region, including the stone/wood transition.
    const a=paint(508,508,520,520,true),b=paint(1020,508,520,520,true);
    const l=a.getImageData(512,0,8,520).data,r=b.getImageData(0,0,8,520).data;
    let sum=0;for(let i=0;i<l.length;i++)sum+=Math.abs(l[i]-r[i]);
    const sea=window.getS2Environment().find(e=>e.id==='surface_sea_canonical')._img;
    const seaJump=seamless=>{
     const w=sea.naturalWidth,c=document.createElement('canvas');c.width=w+16;c.height=200;
     const g=c.getContext('2d',{willReadFrequently:true});g.translate(0,600);
     RENDERER.paintPortBoundedTerrain(g,{left:0,top:-600,width:w+16,height:200},[],stone,bounds,seamless,true);
     const data=g.getImageData(0,0,w+16,200).data;let sum=0;
     for(let y=0;y<200;y++)for(let k=0;k<3;k++){const i=(y*(w+16)+w)*4+k;sum+=Math.abs(data[i]-data[i-4]);}
     return sum/600;
    };
    return {width,span,originalJump,fixedJump,gutterDifference:sum/l.length,seaOriginal:seaJump(false),seaFixed:seaJump(true)};
   });
   assert.ok(seam.originalJump>1,'test captures original source seam');
   assert.ok(seam.fixedJump<seam.originalJump*.5,'source edge improvement '+JSON.stringify(seam));
   assert.ok(seam.gutterDifference<.5,'world overlap continuity '+JSON.stringify(seam));
   assert.ok(seam.seaOriginal>1&&seam.seaFixed<seam.seaOriginal*.5,'sea source seam improves: '+JSON.stringify(seam));
   console.log('B1R1 and B2 seam',JSON.stringify({touch,...seam}));
   const gpuSeam=await p.evaluate(async()=>{
    const {createWorld}=await import('/js/hd2d/world.mjs');
    const canvas=document.createElement('canvas'),world=createWorld(canvas,{portReview:true});
    const bounds={minY:180,maxY:780},stone=window.portGroundPick('stone')();
    const meta={stage:'rain-port',camera:{x:1024,z:512,width:1024,height:614.4},playerX:940,playerZ:400,bossX:940,bossZ:400,dawn:0,oil:1,lampOut:0,lamps:[],time:0,visualMask:0,candidateMask:0,depthProfile:'off',visualStyle:'original',fog:0,portBank:bounds,portWet:true};
    const sample=(split,flat,water=false,time=0,separate=false)=>{
     const n=split?512:1024,rows=[];
     for(let z=0;z<1024;z+=n)for(let x=512;x<1536;x+=n){
      const pad=12,img=document.createElement('canvas');img.width=img.height=n+2*pad;
      const c=img.getContext('2d',{willReadFrequently:true});c.translate(pad-x,pad-z);
      if(flat){c.fillStyle='#808080';c.fillRect(x-pad,z-pad,n+2*pad,n+2*pad);}
      else RENDERER.paintPortBoundedTerrain(c,{left:x-pad,top:z-pad,width:n+2*pad,height:n+2*pad},[],stone,bounds,true,separate);
      rows.push({key:'seam:'+n+':'+x+':'+z,x:x+n/2,z:z+n/2,depth:0,pass:0,kind:'terrain',image:img,revision:1,alpha:1,order:rows.length,box:{dw:n,dh:n,u:pad/(n+2*pad),v:pad/(n+2*pad),uw:n/(n+2*pad),vh:n/(n+2*pad)}});
     }
     world.render({meta:{...meta,portWater:water,time},rows,count:rows.length},1024,614);
     const c=document.createElement('canvas');c.width=1024;c.height=614;
     const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(canvas,0,0);
     return g.getImageData(0,0,1024,614).data;
    };
    try{
     const result={};
     for(const flat of [true,false]){
      const a=sample(false,flat),b=sample(true,flat);let full=0,edge=0,near=0,count=0;
      for(let y=16;y<598;y++)for(let x=16;x<1008;x++)for(let k=0;k<3;k++){
       const diff=Math.abs(a[(y*1024+x)*4+k]-b[(y*1024+x)*4+k]);full+=diff;
       if(Math.abs(x-512)<3){edge+=diff;count++;}
       if(x>=520&&x<525)near+=diff;
      }
      result[flat?'flat':'art']={mean:full/(582*992*3),edge:edge/count,near:near/count};
     }
     const dry=sample(true,false,false,0,true),wet=sample(true,false,true,0,true),moving=sample(true,false,true,1.6,true),single=sample(false,false,true,0,true);
     const compare=(a,b,lo,hi,x0=16,x1=1008)=>{
      let sum=0;for(let y=lo;y<hi;y++)for(let x=x0;x<x1;x++)for(let k=0;k<3;k++)sum+=Math.abs(a[(y*1024+x)*4+k]-b[(y*1024+x)*4+k]);
      return sum/((hi-lo)*(x1-x0)*3);
     };
     result.water={change:compare(dry,wet,16,85),motion:compare(wet,moving,16,85),land:compare(dry,wet,220,400),seam:compare(single,wet,16,85,509,515)};
     return result;
    }finally{world.dispose();}
   });
   assert.ok(gpuSeam.water.change>.5&&gpuSeam.water.motion>.25,'water visible and moving: '+JSON.stringify(gpuSeam.water));
   assert.ok(gpuSeam.water.land<.1&&gpuSeam.water.seam<.5,'land and GPU seam protected: '+JSON.stringify(gpuSeam.water));
   console.log('B2 GPU split vs single',JSON.stringify(gpuSeam));
   await p.locator('#hd2d-port-scene').selectOption('still');
   const wetFrame=async value=>{
    await p.locator('#hd2d-port-wet').selectOption(value);
    const target=await p.evaluate(()=>HD2D_V04R.summary().worldFrames+20);
    await p.waitForFunction(n=>HD2D_V04R.summary().worldFrames>=n,target,{timeout:15000});
    const s=await p.evaluate(()=>HD2D_V04R.summary().lastCounters);
    assert.equal(s.portWet,value==='on'?1:0);assert.deepEqual(s.portBank,[180,780,600]);
    const vp=p.viewportSize(),shot=await p.screenshot({scale:'css'});
    const data=await sharp(shot).extract({left:Math.floor(vp.width*.24),top:Math.floor(vp.height*.42),width:Math.floor(vp.width*.48),height:Math.floor(vp.height*.28)}).removeAlpha().raw().toBuffer();
    await capture('wet-'+value);return {s,data};
   };
   const dry=await wetFrame('off'),wet=await wetFrame('on'),restoredDry=await wetFrame('off');
   assert.deepEqual(wet.s.camera,dry.s.camera);assert.deepEqual(restoredDry.s.player,dry.s.player);
   const difference=(a,b)=>a.reduce((sum,v,i)=>sum+Math.abs(v-b[i]),0)/a.length;
   const change=difference(dry.data,wet.data),restore=difference(dry.data,restoredDry.data);
   assert.ok(change>.5,'wet effect visible: '+change);
   assert.ok(restore<change*.65,'wet effect reversible: '+restore+' vs '+change);
   console.log('B1 wet A/B',JSON.stringify({touch,change,restore,dryBytes:dry.s.textureBytes,wetBytes:wet.s.textureBytes,uploadBytes:wet.s.uploadBytes,bank:wet.s.portBank}));
   await p.locator('#hd2d-port-wet').selectOption('on');
   const waterFrame=async value=>{
    await p.locator('#hd2d-port-water').selectOption(value);
    const target=await p.evaluate(()=>HD2D_V04R.summary().worldFrames+30);
    await p.waitForFunction(n=>HD2D_V04R.summary().worldFrames>=n,target,{timeout:15000});
    const s=await p.evaluate(()=>HD2D_V04R.summary().lastCounters);
    assert.equal(s.portWater,value==='on'?1:0);
    assert.equal(s.portWet,1);
    assert.equal(!!s.placement['port-coast-rock'],value==='on');
    await capture('water-'+value);
    const shot=await p.locator('#hd2d-world').screenshot({scale:'css'});
    const data=await sharp(shot).removeAlpha().raw().toBuffer();
    return {s,data};
   };
   const originalWater=await waterFrame('off'),newWater=await waterFrame('on'),restoredWater=await waterFrame('off');
   const waterChange=difference(originalWater.data,newWater.data),waterRestore=difference(originalWater.data,restoredWater.data);
   assert.deepEqual(newWater.s.camera,originalWater.s.camera);
   assert.ok(waterChange>.3&&waterRestore<waterChange*.65,'water A/B restore '+waterChange+'/'+waterRestore);
   assert.equal(newWater.s.uploadBytes,0);
   console.log('B2 live water A/B',JSON.stringify({touch,waterChange,waterRestore,rocks:newWater.s.placement['port-coast-rock'].count,bytes:newWater.s.textureBytes,upload:newWater.s.uploadBytes}));
   await p.locator('#hd2d-port-water').selectOption('on');
   if(!touch){
    // The natural opening camera is not necessarily at the quay. Move south
    // briefly, then freeze with the boats fully on screen.
    await p.locator('#hd2d-port-scene').selectOption('live');
    await p.locator('#game').focus();await p.keyboard.down('s');await p.waitForTimeout(1400);await p.keyboard.up('s');
    await p.locator('#hd2d-port-scene').selectOption('still');
    const target=await p.evaluate(()=>HD2D_V04R.summary().worldFrames+20);
    await p.waitForFunction(n=>HD2D_V04R.summary().worldFrames>=n,target,{timeout:15000});
    const boats=await p.evaluate(()=>HD2D_V04R.summary().lastCounters.placement['port-water-boat']);
    assert.ok(boats?.count>=2,'visible waterfront boats');
    console.log('B2R1 waterfront boats',JSON.stringify(boats));
    await capture('waterfront-boats');
   }
   await p.locator('#hd2d-port-scene').selectOption('barrier');
   const before=await p.evaluate(()=>HD2D_V04R.summary().worldFrames);
   await p.waitForFunction(n=>HD2D_V04R.summary().worldFrames>=n+40,before,{timeout:15000});
   fixture=await p.evaluate(()=>{const h=HD2D_V04R.summary(),p=YOKAI_PERF.report();return {player:h.lastCounters.player,camera:h.lastCounters.camera,config:p.config,state:p.state,counters:h.lastCounters,frameTime:h.frameTime};});
   assert.equal(fixture.state.fixtureGems,512);assert.equal(fixture.config.rank,5);assert.equal(fixture.config.hold,true);
   assert.ok(fixture.counters.textureBytes<=fixture.counters.textureBudget,'fixture texture budget');
   assert.equal(await p.evaluate(()=>HD2D_V04R.summary().backend),'HD-2D');
   pixels.fixture=await visibleWorld(p,'HD-2D fixed fixture');await capture('fixed-hd2d');
   await p.locator('#hd2d-mode').selectOption('canvas');
   await p.waitForFunction(()=>HD2D_V04R.summary().backend==='Canvas'&&HD2D_V04R.summary().releases>=1);
   pixels.fixtureCanvas=await visibleWorld(p,'Canvas fixed fixture');await capture('fixed-canvas');
   const frozen=await p.evaluate(()=>YOKAI_PERF.report().state);assert.equal(frozen.elapsed,fixture.state.elapsed);
   await p.locator('#hd2d-mode').selectOption('three');
   await p.waitForFunction(()=>HD2D_V04R.summary().backend==='HD-2D',null,{timeout:45000});
   const restored=await p.evaluate(()=>HD2D_V04R.summary().lastCounters);assert.deepEqual(restored.player,fixture.player);assert.deepEqual(restored.camera,fixture.camera);
   await p.locator('#hd2d-port-wet').selectOption('on');
   await p.waitForFunction(()=>['tide','tidalFan','rainVortex'].every(k=>window.BOSS_HAZARD_ART_IMG?.[k]?.naturalWidth>0),null,{timeout:15000});
   const realEnemies=await p.evaluate(()=>YOKAI_PERF.report().state.enemies);
   for(const phase of ['telegraph','active']){
    await p.locator('#hd2d-port-scene').selectOption(phase);
    const target=await p.evaluate(()=>HD2D_V04R.summary().worldFrames+30);
    await p.waitForFunction(n=>HD2D_V04R.summary().worldFrames>=n,target,{timeout:20000});
    const s=await p.evaluate(()=>HD2D_V04R.summary());
    assert.equal(s.backend,'HD-2D');assert.equal(s.lastCounters.portWet,1);
    assert.ok(s.lastCounters.placement['port-hazard']?.count>0&&s.lastCounters.placement['port-hazard'].count<=4);
    assert.ok(s.lastCounters.textureBytes<=s.lastCounters.textureBudget);
    assert.equal(await p.evaluate(()=>YOKAI_PERF.report().state.enemies),realEnemies,'presentation fixtures do not add real enemies');
    assert.deepEqual(s.lastCounters.player,fixture.player);assert.deepEqual(s.lastCounters.camera,fixture.camera);
    const visible=await visibleWorld(p,'combined '+phase);await capture('hazard-'+phase);
    console.log('B0 combined hazards',JSON.stringify({touch,phase,visible,rows:s.lastCounters.placement['port-hazard'].count,bytes:s.lastCounters.rasterBytes,uploadBytes:s.lastCounters.uploadBytes,textureBytes:s.lastCounters.textureBytes,frameTime:s.frameTime}));
   }
   await p.locator('#hd2d-port-scene').selectOption('live');
   if(!touch){
    const before=await p.evaluate(()=>HD2D_V04R.summary().lastCounters);
    await p.locator('#game').focus();await p.keyboard.down('d');await p.waitForTimeout(7000);await p.keyboard.up('d');
    const after=await p.evaluate(()=>HD2D_V04R.summary().lastCounters);
    assert.ok(after.player[0]-before.player[0]>1000,'streaming travel');
    assert.notEqual(after.worldRevision,before.worldRevision);
    assert.ok(after.textureBytes<=after.textureBudget);
    await visibleWorld(p,'streamed wet terrain');
    console.log('B0 streaming',JSON.stringify({distance:after.player[0]-before.player[0],from:before.worldRevision,to:after.worldRevision,textureBytes:after.textureBytes}));
   }
   await p.locator('#hd2d-port-wet').selectOption('off');
  }
  assert.equal(await p.locator('#hd2d-panel').count(),portLab?1:0,'panel mounts only on exact DEV lab routes (runtime.mjs J1 hardening)');
  if(!touch&&await p.locator('#hd2d-panel').count()){
   if(!await p.locator('#hd2d-panel').evaluate(el=>el.open))await p.locator('#hd2d-panel summary').click();await p.locator('#hd2d-mode').selectOption('canvas');
   await p.waitForFunction(()=>HD2D_V04R.summary().backend==='Canvas'&&HD2D_V04R.summary().releases>=1);
   pixels.canvas=await visibleWorld(p,'Canvas fallback');
   await p.locator('#hd2d-mode').selectOption('three');await p.waitForFunction(()=>HD2D_V04R.summary().backend==='HD-2D',null,{timeout:45000});
   await p.evaluate(()=>document.querySelector('#hd2d-world').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
   try{await p.waitForFunction(()=>HD2D_V04R.summary().losses===1&&HD2D_V04R.summary().backend==='Canvas',null,{timeout:6000});}catch(e){console.error('loss diagnostics',JSON.stringify(await p.evaluate(()=>{const x=HD2D_V04R.summary();return {losses:x.losses,backend:x.backend,releases:x.releases,requested:x.requested,reason:x.frameReason,fallbacks:x.fallbacks,glAttempts,visible:!document.querySelector('#hd2d-world').hidden};})));throw e;}
   await p.locator('#hd2d-mode').selectOption('three');await p.waitForFunction(()=>HD2D_V04R.summary().backend==='HD-2D',null,{timeout:45000});
  }
  if(stage==='night-town'&&!touch&&!await p.locator('#hd2d-panel').count()){
   // Public routes mount no mode panel (J1 hardening); trigger the same
   // context-loss fallback directly so loss recovery stays covered.
   // (Rain-port public asserts the HD backend at the end; its loss cycle
   // remains covered by the panel-driven portLab runs.)
   await p.evaluate(()=>document.querySelector('#hd2d-world').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
   try{await p.waitForFunction(()=>HD2D_V04R.summary().losses===1&&HD2D_V04R.summary().backend==='Canvas',null,{timeout:6000});}catch(e){console.error('loss diagnostics',JSON.stringify(await p.evaluate(()=>{const x=HD2D_V04R.summary();return {losses:x.losses,backend:x.backend,reason:x.frameReason,fallbacks:x.fallbacks,glAttempts};})));throw e;}
  }
 }else if(hd)await p.waitForFunction(()=>HD2D_V04R.summary().canvasFrames>=15,null,{timeout:25000});
 else await p.waitForTimeout(350);
 // Public rain-port is now HD-2D by default; explicit Canvas remains supported.
 if(stage==='rain-port'&&!hd)pixels.canvas=await visibleWorld(p,'rain-port Canvas baseline');
 const x=await p.evaluate(()=>{const s=window.HD2D_V04R?.summary();return {gl:glAttempts,backend:s?.backend??'Canvas',world:s?.worldFrames??0,canvas:s?.canvasFrames??0,losses:s?.losses??0,releases:s?.releases??0,reason:s?.frameReason,requested:s?.requested,mask:s?.visualMask,depth:s?.depthProfile,key:DEV_MODE.sessionKey(location),best:JSON.parse(localStorage.getItem('yokai-delivery-v1')).best,unlocked:STORE.isStageUnlocked('rain-port')};});
 const hdMissing=missing.filter(m=>m[1].startsWith('js/hd2d/')||m[1].includes('player__hd2d'));
 assert.deepEqual(errors,[]);assert.deepEqual(hdMissing,[]);assert.equal(x.best,1234);if(!portLab)assert.equal(x.unlocked,true);
 if(!hd||!['night-town','rain-port'].includes(stage)){assert.equal(x.gl,0);assert.equal(x.world,0);}
 if(hd&&stage==='rain-port'&&!blockedGL){assert.equal(x.backend,'HD-2D');assert.ok(x.world>=20);assert.equal(x.mask,0);assert.equal(x.depth,'off');assert.ok(!missing.some(m=>/rain-port|ikari-umibozu/.test(m[1])),JSON.stringify(missing));if(!portLab)assert.ok(!requests.some(s=>s.startsWith('art/')));}
 if(blockedGL){assert.equal(x.backend,'Canvas');assert.equal(x.world,0);}
 if(portLab&&!blockedGL){assert.ok(x.world>=20);assert.equal(x.backend,'HD-2D');assert.equal(x.mask,0);assert.equal(x.depth,'off');console.log('rain-port counters',JSON.stringify(await p.evaluate(()=>{const {lastCounters,frameTime,fallbacks}=HD2D_V04R.summary();return {lastCounters,frameTime,fallbacks};})));}
 if(hd&&stage==='night-town'&&!blockedGL){assert.ok(x.world>=20);assert.equal(x.losses,touch?0:1);assert.equal(x.mask,11);assert.equal(x.depth,'c-lite');}
 console.log(JSON.stringify({query,stage,blockedGL,touch,pre,x,movement,pixels,fixture:fixture&&{player:fixture.player,camera:fixture.camera,gems:fixture.state.fixtureGems,rank:fixture.config.rank,textureBytes:fixture.counters.textureBytes,textureBudget:fixture.counters.textureBudget,placement:fixture.counters.placement,frameTime:fixture.frameTime},errors,missing,hdRequests:requests.filter(s=>s.startsWith('js/hd2d/')).length}));
 }finally{await p.close();}
}
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});try{
 for(const options of (process.argv.includes('--rain-port-public')?[{stage:'rain-port'},{query:'?renderer=canvas',stage:'rain-port'},{stage:'rain-port',touch:true}]:portLab?[{query:'?dev=1&hd2d=v07',stage:'rain-port'},{query:'?dev=1&hd2d=v07',stage:'rain-port',touch:true}]:[{query:'?renderer=canvas'},{},{query:'?renderer=hd2d&utm_source=class'},{query:'?v=64abcfa',stage:'rain-port'},{blockedGL:true},{touch:true}]))await run(b,options);
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
