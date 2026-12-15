import { visualRandom } from './random.mjs';
import { cameraFrame, makePresentation, Pass, K, brokenPillarRevision, pillarGlowSample, cropIceTrailTile, bossRasterCrop, Visual, visualMask, visualConfiguration, groundingShadow, Candidate, candidateMask, depthProfile } from './contract.mjs';
import { createWorld } from './world.mjs';

// Shared production renderer. Rain-port review controls require the exact V0.7 DEV gate.
export function mountHD2D() {
  if(window.HD2D_V04R)return;
  const portReview=window.DEV_MODE?.hd2dLabVersion?.(location)==='v07';
  const publicMode=window.DEV_MODE?.isPublicHD2D?.(location)===true;
  let portLab=portReview;
  const supportedStage=stage=>portReview?stage==='rain-port':stage==='night-town'||(publicMode&&stage==='rain-port');
  const ui=document.querySelector('#game'), ctx=RENDERER.getCtx();
  if(!ui||!ctx)return;
  if(ctx.getContextAttributes?.().alpha===false)
    throw new Error('HD-2D requires a transparent HUD; reload the updated game');
  const canvas=document.createElement('canvas');
  canvas.id='hd2d-world';canvas.setAttribute('aria-hidden','true');
  canvas.style.cssText='width:100%;height:100%';canvas.hidden=true;
  ui.before(canvas);ui.classList.add('hd2d-ui');
  const panel=document.createElement('details');panel.id='hd2d-panel';
  panel.innerHTML='<summary>畫面模式</summary><div class="options">'+
    '<label>渲染 <select id="hd2d-mode"><option value="three">水墨 HD-2D（'+(portReview?'雨港 B4 DEV':'第一、二關')+'）</option><option value="canvas">Canvas 2D</option></select></label>'+
    ((portReview||publicMode)?'<label>比較場景 <select id="hd2d-port-scene" disabled><option value="live">自然試玩</option><option value="still">定格・當前地點</option><option value="gems">定格・512 靈玉</option><option value="barrier">定格・512 靈玉＋Lv5 靈陣</option><option value="telegraph">港王・三術預警＋靈陣</option><option value="active">港王・三術命中＋靈陣</option></select></label>':'')+
    ((portReview||publicMode)?'<label>濕地材質 <select id="hd2d-port-wet"><option value="off">B0 原始</option><option value="on" selected>B1 濕地反光</option></select></label>':'')+
    ((portReview||publicMode)?'<label>雨夜光影 <select id="hd2d-port-night"><option value="off">B2.6R2 光影</option><option value="on" selected>B3 局部光影</option></select></label>':'')+
    ((portReview||publicMode)?'<label>雨霧與遠景 <select id="hd2d-port-mist"><option value="off">B3 原畫面</option><option value="on" selected>B4 海霧・遠景層次</option></select></label>':'')+
    ((portReview||publicMode)?'<label>水域深度 <select id="hd2d-port-water"><option value="off">B1 原始水域</option><option value="on">B2R1 水域・碼頭</option></select></label>':'')+
    ((portReview||publicMode)?'<label><input id="hd2d-port-shore-sound" type="checkbox" checked> 拍岸浪聲</label>':'')+
    ((portReview||publicMode)?'<label>礁岩變體 <select id="hd2d-port-reefs"><option value="original">A 原礁岩</option><option value="seams" disabled>B 新礁岩・遮接縫</option><option value="mixed" disabled>C 高低混合礁岩</option><option value="trial" disabled>新礁岩・原分布（舊版）</option></select></label><label>載入三張礁岩 WebP <input id="hd2d-port-reef-files" type="file" accept=".webp" multiple></label><small id="hd2d-port-reef-status">尚未載入</small>':'')+
    ((portReview||publicMode)?'<label>建築透視 <select id="hd2d-port-houses"><option value="original">五棟正式定稿</option><option value="trial" disabled>手動候選比較</option></select></label><label>載入兩棟或五棟候選圖 <input id="hd2d-port-house-files" type="file" accept=".webp" multiple></label><small id="hd2d-port-house-status">使用 Canvas 共用正式圖</small>':'')+
    ((portReview||publicMode)?'<label>建築融合 <select id="hd2d-port-house-finish"><option value="off">A 原畫</option><option value="on" selected>B HD-2D 墨光・接地</option></select></label>':'')+
    '<button type="button">匯出效能 JSON</button><p id="hd2d-status" aria-live="off"></p></div>';
  // J1 hardening: mount only for an exact HD-2D lab version — never for
  // public/utm/mobile/pause routes, and never merely because publicMode is
  // false (e.g. an explicit Canvas route must not resurrect the panel).
  // This release tree's only lab version is v07 (other lab versions belong
  // to the unreleased V08 work), so portReview is the exact lab gate here.
  // Internal select/status queries on the detached panel work as before.
  const showPanel=portReview;
  if(showPanel)document.body.append(panel);
  if(!portReview)for(const control of panel.querySelectorAll('[id^="hd2d-port-"]')){
    (control.closest('label')||control).hidden=true;
  }
  panel.addEventListener('keydown',e=>e.stopPropagation());
  const mode=panel.querySelector('#hd2d-mode'),status=panel.querySelector('#hd2d-status');
  const portScene=panel.querySelector('#hd2d-port-scene'),portWet=panel.querySelector('#hd2d-port-wet'),portWater=panel.querySelector('#hd2d-port-water');
  const portNight=panel.querySelector('#hd2d-port-night');
  const portMist=panel.querySelector('#hd2d-port-mist');
  const portShoreSound=panel.querySelector('#hd2d-port-shore-sound');
  const portShoreImpacts=[];
  let portShoreArt=null,shoreAudioAllowed=false,lastShoreCue=null,lastShoreCueAt=-Infinity;
  function stopShoreSound(){
    if(!shoreAudioAllowed)return;
    shoreAudioAllowed=false;window.AUDIO?.stopPortShoreWave?.();
  }
  function updateShoreSound(state,meta){
    if(state!=='play'||!meta.shoreQuiet||document.hidden||
        Math.abs(meta.playerZ-meta.portBank.minY)>=255||!RENDERER.allowsMotion()){
      stopShoreSound();return;
    }
    shoreAudioAllowed=true;
    const time=meta.portSeaTime??meta.time;
    if(time<lastShoreCueAt){lastShoreCueAt=-Infinity;lastShoreCue=null;}
    if(time-lastShoreCueAt<1.35)return;
    let cue=null,distance=315;
    for(const impact of portShoreImpacts){
      const range=Math.hypot(meta.playerX-impact.x,meta.playerZ-impact.z);
      if(impact.id!==lastShoreCue&&range<distance){cue=impact;distance=range;}
    }
    if(!cue)return;
    lastShoreCue=cue.id;lastShoreCueAt=time;
    const deadline=performance.now()+220;
    window.AUDIO?.playPortShoreWave?.(.24*(1-distance/315),()=>
      shoreAudioAllowed&&portShoreSound.checked&&!document.hidden&&performance.now()<deadline);
  }
  const portHouses=panel.querySelector('#hd2d-port-houses'),portHouseFiles=panel.querySelector('#hd2d-port-house-files'),portHouseStatus=panel.querySelector('#hd2d-port-house-status');
  const portHouseFinish=panel.querySelector('#hd2d-port-house-finish');
  const portReefs=panel.querySelector('#hd2d-port-reefs'),portReefFiles=panel.querySelector('#hd2d-port-reef-files'),portReefStatus=panel.querySelector('#hd2d-port-reef-status');
  const reefNames=['rain-port__reef-shelf.webp','rain-port__reef-fault.webp','rain-port__reef-islets.webp'];
  let reefImages=null,reefSources=[],reefLoad=0;
  async function loadReefs(files,automatic=false){
    const seq=++reefLoad;
    try{
      if(files.length!==3||reefNames.some(n=>!files.some(f=>f.name===n)))throw new Error('請同時選擇完整三張礁岩 WebP');
      const loaded=await Promise.all(reefNames.map(async name=>{
        const file=files.find(f=>f.name===name);
        if(file.size>8*1024*1024)throw new Error('礁岩檔案過大');
        const url=URL.createObjectURL(file);
        try{const img=new Image();img.src=url;await img.decode();
          if(!img.naturalWidth||!img.naturalHeight||Math.max(img.naturalWidth,img.naturalHeight)>2048)throw new Error('礁岩尺寸不合規');
          const sha256=globalThis.crypto?.subtle?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),v=>v.toString(16).padStart(2,'0')).join(''):null;
          return [img,{name,width:img.naturalWidth,height:img.naturalHeight,bytes:file.size,sha256}];
        }finally{URL.revokeObjectURL(url);}
      }));
      if(seq!==reefLoad)return;
      reefImages=loaded.map(e=>e[0]);reefSources=loaded.map(e=>e[1]);
      for(const option of portReefs.options)option.disabled=false;
      portReefs.value='mixed';portWater.value='on';
      portReefStatus.textContent=automatic?'三張定稿自動載入':'三張礁岩已載入';
      rows.length=0;previous=0;
    }catch(e){if(seq===reefLoad)portReefStatus.textContent=e.message;}
  }
  portReefFiles?.addEventListener('change',()=>loadReefs(Array.from(portReefFiles.files)));
  portReefs?.addEventListener('change',()=>{rows.length=0;previous=0;});
  let portHouseImages=null,portHouseSources=[],portHouseVersion=0,portHouseLoad=0;
  const portHouseNames=Object.freeze({
    building_port_teahouse:'rain-port__building-port-teahouse.webp',
    building_port_tavern:'rain-port__building-port-tavern.webp',
    building_fish_workshop:'rain-port__building-fish-workshop.webp',
    building_port_warehouse:'rain-port__building-port-warehouse.webp',
    building_wharf_shop:'rain-port__building-wharf-shop.webp'
  });
  async function loadPortHouseFiles(files,automatic=false){
    const seq=++portHouseLoad;
    try{
      if(files.length!==2&&files.length!==5)throw new Error('請同時選擇原兩張或完整五張候選 WebP');
      const expected=Object.entries(portHouseNames).slice(0,files.length);
      if(new Set(files.map(f=>f.name)).size!==files.length||expected.some(([,name])=>!files.some(f=>f.name===name)))throw new Error('候選組檔名不完整：需原兩棟或完整五棟');
      const entries=await Promise.all(expected.map(async([id,name])=>{
        const file=files.find(f=>f.name===name);
        if(!file||file.size>8*1024*1024)throw new Error('檔名不符或檔案過大：'+name);
        const url=URL.createObjectURL(file);
        try{
          const img=new Image();img.src=url;await img.decode();
          if(!img.naturalWidth||!img.naturalHeight||Math.max(img.naturalWidth,img.naturalHeight)>2048)throw new Error('候選尺寸不合規');
          const sha256=globalThis.crypto?.subtle?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),v=>v.toString(16).padStart(2,'0')).join(''):null;
          return [id,img,{id,name,width:img.naturalWidth,height:img.naturalHeight,bytes:file.size,sha256}];
        }finally{URL.revokeObjectURL(url);}
      }));
      if(seq!==portHouseLoad)return;
      portHouseImages=Object.fromEntries(entries.map(([id,img])=>[id,img]));portHouseSources=entries.map(e=>e[2]);portHouseVersion++;
      portHouses.options[1].disabled=false;portHouses.value='trial';
      portHouses.options[1].textContent=entries.length===5?'B2.5R2 五棟候選':'B2.5 兩棟候選';
      if(automatic){portHouseFinish.value='on';portHouses.options[1].textContent='B2.5R3.4 五棟定稿';}
      portHouseStatus.textContent=automatic?'五棟定稿自動載入・HD-2D融合已啟用':entries.length+' 棟已載入・候選待驗收';
      rows.length=0;previous=0;
    }catch(error){
      if(seq===portHouseLoad)portHouseStatus.textContent=error.message;
    }
  }
  portHouseFiles?.addEventListener('change',()=>loadPortHouseFiles(Array.from(portHouseFiles.files)));
  portHouses?.addEventListener('change',()=>{rows.length=0;previous=0;});
  portHouseFinish?.addEventListener('change',()=>{rows.length=0;previous=0;});
  const fog={value:'light'},style={value:'space'};
  let effects=portLab?0:Visual.approved,candidate=portLab?0:Candidate.all,depth=portLab?'off':'c-lite';
  if(portLab){fog.value='off';panel.open=true;}
  let lanternGlow,lanternCount=0;
  const fogs = {off:0,light:.105,standard:.17,dense:.24};
  const publisher = makePresentation(), terrain = new Map(), sheets = new Map();
  let actorSheets=new WeakMap();
  const touchDevice=matchMedia('(any-pointer: coarse)').matches;
  const rows = [], fallbacks = {}, longFrames = [], retired = [];
  const marks = [], imageLoads=[];
  let rasterLimitHit=null;
  let profiling=false,rasterKinds={},worldMs=0,retiredTraffic=null;
  let imageRevision=0, pauseRasterKey=null, previousPauseKey=null, pauseEpoch=0;
  const resourceObserver=window.PerformanceObserver?.supportedEntryTypes?.includes('resource')
    ? new PerformanceObserver(list=>{
      for(const e of list.getEntries())if(/\.(?:webp|png|jpe?g)(?:[?#]|$)/i.test(e.name)) {
        imageLoads.push({url:e.name,start:e.startTime,end:e.responseEnd,bytes:e.transferSize});
        imageRevision++;
      }
      if(imageLoads.length>512)imageLoads.splice(0,imageLoads.length-512);
    }) : null;
  resourceObserver?.observe({type:'resource',buffered:true});
  const skills = new Set();
  const shadow = document.createElement('canvas');
  shadow.width=shadow.height=32;
  const shadowCtx=shadow.getContext('2d');
  const fade=shadowCtx.createRadialGradient(16,16,4,16,16,15.5);
  fade.addColorStop(0,'#100e19');fade.addColorStop(.68,'#100e19');fade.addColorStop(1,'#100e1900');
  shadowCtx.fillStyle=fade;shadowCtx.fillRect(0,0,32,32);
  let world, worldCanvas=canvas, frameId=0, rasterIndex=0, rasterBytes=0, rasterPixels=0;
  let now=0, previous=0, updateMs=0, lastCounters, lastStatus=0, phase='menu', backend='Canvas', frameReason=null;
  let losses=0, releases=0, worldFrames=0, canvasFrames=0, unsupported, switching, preloadState='not requested';
  let releaseTimeout, floorAtlas, fontRevision=0;
  let alphaWorker, alphaId=0, warmScheduled=false;
  const warmQueue=new Map(),firstPoseQueue=new Map(),decoding=new WeakSet(),warmEvents=[];
  let pendingDecodes=0;
  const alphaPending = new Map();
  document.fonts?.ready.then(()=>fontRevision++);
  document.fonts?.addEventListener('loadingdone',()=>fontRevision++);
  function validateThunder(image,clip=null) {
    if (!window.OffscreenCanvas || !window.Worker || !window.createImageBitmap) return null;
    try {
      if (!alphaWorker) {
        alphaWorker=new Worker(new URL('./alpha-worker.js',import.meta.url));
        alphaWorker.onmessage=({data})=>{
          const pending=alphaPending.get(data.id);
          if (!pending) return;
          clearTimeout(pending.timer);alphaPending.delete(data.id);
          marks.push({type:pending.type,accepted:data.accepted??null,at:pending.started,ms:performance.now()-pending.started,error:data.error});
          if (data.error) pending.reject(Error(data.error));
          else pending.resolve(data.accepted);
        };
      }
      const id=++alphaId;
      return new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>{alphaPending.delete(id);reject(Error('worker timeout'));},4000);
        alphaPending.set(id,{resolve,reject,timer,started:performance.now(),type:clip?'boss-atlas':'thunder-alpha'});
        createImageBitmap(image).then(bitmap=>{
          if (!alphaPending.has(id)) {bitmap.close();return;}
          try {alphaWorker.postMessage({id,bitmap,clip},[bitmap]);}
          catch(error){bitmap.close();throw error;}
        }).catch(error=>{
          clearTimeout(timer);alphaPending.delete(id);reject(error);
        });
      });
    } catch {return null;}
  }

  const observer = window.PerformanceObserver?.supportedEntryTypes?.includes('long-animation-frame')
    ? new PerformanceObserver(list=>{
      for (const e of list.getEntries()) {
        longFrames.push({start:e.startTime,duration:e.duration,blocking:e.blockingDuration,
          scripts:e.scripts.map(s=>({duration:s.duration,source:s.sourceURL,name:s.sourceFunctionName}))});
        if (longFrames.length>256) longFrames.shift();
      }
    }) : null;
  observer?.observe({type:'long-animation-frame',buffered:true});

  function create() {
    if (world) return;
    worldCanvas.addEventListener('webglcontextlost',lost);
    try {world=createWorld(worldCanvas,{portReview:portLab});world.profile(profiling);}
    catch (error) {
      worldCanvas.removeEventListener('webglcontextlost',lost);
      preloadState='error';mode.value='canvas';fallback(error.message);
      const next=worldCanvas.cloneNode(false);next.hidden=true;worldCanvas.replaceWith(next);worldCanvas=next;return;
    }
    preloadState='preparing';
    if(window.SPRITECOOK_DEV?.enabled)window.HD2D_V04R.decode(window.SPRITECOOK_DEV.prepareSlash?.(),'player-blade');
    const current=world;
    current.preload().then(atlas=>{
      if(world===current){floorAtlas=atlas;preloadState='ready';}
    },error=>{
      if(world===current){preloadState='original atlases'; marks.push({type:'preload-error',message:error.message});}
    });
  }
  let retiredUploads=0, retiredEvictions=0;
  function release() {
    if (!world) return;
    if(profiling)retiredTraffic=world.readTraffic();
    retiredUploads+=world.uploadedBytes;
    retiredEvictions+=world.evictions;
    retired.push(world.diagnostics());
    if (retired.length>4) retired.shift();
    worldCanvas.removeEventListener('webglcontextlost',lost);
    world.dispose();
    world = null;floorAtlas=null;terrain.clear();sheets.clear();actorSheets=new WeakMap();
    warmQueue.clear();firstPoseQueue.clear();
    releases++;
    const next = worldCanvas.cloneNode(false);
    next.hidden = true;
    worldCanvas.replaceWith(next);
    worldCanvas = next;
  }
  function lost(event) {
    event.preventDefault();
    losses++;
    mode.value='canvas';
    fallback('WebGL context lost');
    release();
  }
  function fallback(reason) {
    if(portLab)stopShoreSound();
    worldCanvas.hidden=true;
    backend='Canvas';
    if (reason) fallbacks[reason]=(fallbacks[reason]||0)+1;
  }
  function clear() {
    ctx.save();ctx.resetTransform();ctx.clearRect(0,0,ui.width,ui.height);ctx.restore();
  }
  const context = (sheet,w,h) => {
    if (sheet.canvas.width!==w) sheet.canvas.width=w;
    if (sheet.canvas.height!==h) sheet.canvas.height=h;
    const g=sheet.ctx;
    g.resetTransform();g.clearRect(0,0,w,h);
    return g;
  };
  function newSheet() {
    const canvas=document.createElement('canvas');
    // CPU-backed tiles avoid a GPU-to-GPU raster readback before WebGL upload.
    return {canvas,ctx:canvas.getContext('2d',{willReadFrequently:true}),revision:0,seen:0};
  }
  const ready = image => !!(image?.naturalWidth || image?.width);
  function sprite(owner,x,z,depth,image,box,options={}) {
    if (!ready(image)) {unsupported ||= 'missing '+(options.kind||'sprite');return;}
    const row=publisher.add(options.pass??Pass.actor,owner,x,z,depth);
    row.image=image;row.box=box;row.alpha=options.alpha??1;row.height=options.height??0;
    row.kind=options.kind||'sprite';row.phase=options.phase||null;
    row.scaleX=options.scaleX??1;row.scaleY=options.scaleY??1;row.angle=options.angle??0;
    row.white=options.white??0;row.revision=options.revision??0;
    row.key=options.key??null;row.blend=options.blend??null;
    if(portLab)row.portHighReef=options.portHighReef===true;
    // Native glow raster reused once; sort directly after its own lamp.
    if((effects&Visual.lantern)&&row.kind==='scenery'&&row.key?.startsWith('prop_lantern:')&&lanternCount<4){
      lanternCount++;
      if(!lanternGlow){
        lanternGlow=document.createElement('canvas');lanternGlow.width=lanternGlow.height=64;
        FX.glow(lanternGlow.getContext('2d'),32,32,62,'#ffe3a0',1);
      }
      sprite(null,x,z,depth,lanternGlow,{dx:-23,dy:-53,dw:46,dh:46},
        {kind:'lantern-glow',blend:'lighter',alpha:.44});
    }
  }
  // These image-only painters already own their crops, transforms and opacity.
  // Keep the native Canvas transform stack while submitting each stamp to the world.
  const stamp=document.createElement('canvas').getContext('2d');
  let stampKind,stampPass,stampDepth,stampK,stampPhase;
  stamp.drawImage=function(image,...args) {
    const w=image.naturalWidth||image.width,h=image.naturalHeight||image.height;
    let sx=0,sy=0,sw=w,sh=h;
    if(args.length===8) [sx,sy,sw,sh]=args.splice(0,4);
    const [x,y,dw=w,dh=h]=args, m=stamp.getTransform();
    const cx=x+dw/2, cy=y+dh/2;
    const px=m.a*cx+m.c*cy+m.e, z=(m.b*cx+m.d*cy+m.f)/stampK;
    const width=Math.hypot(m.a,m.b)*dw,height=Math.hypot(m.c,m.d)*dh;
    const flip=m.a*m.d<m.b*m.c?-1:1;
    sprite(null,px,z,stampDepth??0,image,{
      dx:-width/2,dy:-height/2,dw:width,dh:height,u:sx/w,v:sy/h,uw:sw/w,vh:sh/h
    },{pass:stampPass,kind:stampKind,phase:stampPhase,angle:Math.atan2(m.b,m.a*flip),scaleX:flip,alpha:stamp.globalAlpha,
      blend:stamp.globalCompositeOperation==='lighter'?'lighter':null});
  };
  const sink=Object.freeze({
    Pass,
    sprite,
    drawImages(kind,pass,depth,draw,phase=null) {
      stampKind=kind;stampPass=pass;stampDepth=depth;stampPhase=phase;stampK=pass>=Pass.gem?K:1;
      stamp.save();stamp.setTransform(1,0,0,stampK,0,0);
      try { draw(stamp); } finally { stamp.restore(); }
    },
    get floorAtlas(){return floorAtlas;},
    get portWater(){return portLab&&portWater.value==='on';},
    get portShoreSplash(){return portLab&&portScene.value==='live';},
    get portShoreArt(){return portShoreArt;},
    get portShoreSound(){return portLab&&portShoreSound.checked&&portScene.value==='live'&&portWater.value==='on';},
    portShoreImpact(id,x,z){
      if(sink.portShoreSound)portShoreImpacts.push({id,x,z});
    },
    get portNight(){return portLab&&portNight.value==='on';},
    get portReefArt(){return portLab&&portReefs.value!=='original'?reefImages:null;},
    get portReefSeams(){return portLab&&portReefs.value==='seams';},
    get portReefMixed(){return portLab&&portReefs.value==='mixed';},
    get portHouseFinish(){return portLab&&portHouseFinish.value==='on';},
    get portHouseArt(){return portLab&&portHouses.value==='trial'?portHouseImages:null;},
    get portHouseRevision(){return portLab&&portHouses.value==='trial'?'trial:'+portHouseVersion:'original';},
    unsupported(reason) {unsupported ||= reason;},
    shadow(x,z,rx,rz,alpha=.34) {
      if(effects&Visual.grounding)({rx,rz,alpha}=groundingShadow(rx,rz,alpha));
      sprite(null,x,z,0,shadow,{dx:-rx,dy:-rz,dw:rx*2,dh:rz*2},{pass:Pass.shadow,alpha,kind:'shadow'});
    },
    tile(key,x,z,size,image,draw,pad=0) {
      let sheet=terrain.get(key);
      if (!sheet) {sheet=newSheet();terrain.set(key,sheet);}
      if (sheet.image!==image) {
        const scale=512/size,gutter=Math.round(pad*scale);
        const g=context(sheet,512+2*gutter,512+2*gutter);
        g.setTransform(scale,0,0,scale,-x*scale+gutter,-z*scale+gutter);
        draw(g);
        sheet.revision++;
        sheet.image=image;
      }
      sheet.seen=frameId;
      const uv=pad?{u:pad/(size+2*pad),v:pad/(size+2*pad),uw:size/(size+2*pad),vh:size/(size+2*pad)}:{};
      sprite(null,x+size/2,z+size/2,0,sheet.canvas,{dw:size,dh:size,...uv},
        {pass:Pass.floor,key,kind:'terrain',revision:sheet.revision});
    },
    bossCrop(e,pose,x,z,foot,k,extra) {
      return touchDevice ? bossRasterCrop(e,pose,x,z,foot,k,extra) : null;
    },
    iceTrailCrop(x,y,w,h,runs,k) {
      return touchDevice ? cropIceTrailTile(x,y,w,h,runs,k) : undefined;
    },
    paint(name,pass,owner,x,z,depth,rect,draw,phase=null,cacheKey=null,contentRevision=null,rasterPlan=null) {
      const [left,top,w,h]=rect;
      if (![x,z,left,top,w,h].every(Number.isFinite) || w<=0 || h<=0 || w>1500 || h>1500 || rasterIndex>=128) {
        if(!unsupported) rasterLimitHit={name,limit:rasterIndex>=128?"count":"bounds",w,h,count:rasterIndex};
        unsupported ||= 'raster bounds: '+name;
        return;
      }
      const scale = w*h>200000?.55:pass===Pass.actor?.9:.78;
      const pw=rasterPlan?.pw??Math.ceil(w*scale/16)*16, ph=rasterPlan?.ph??Math.ceil(h*scale/16)*16;
      let sheet;
      if (cacheKey) {
        sheet=terrain.get(cacheKey);
        if (!sheet) {sheet=newSheet();terrain.set(cacheKey,sheet);}
      } else if(owner && (contentRevision!==null||name==='boss'||name==='cargo'||name==='player-detail'||name==='actor-detail')) {
        let roles=actorSheets.get(owner);
        if(!roles){roles=new Map();actorSheets.set(owner,roles);}
        // Keep at most 17 reusable glow rasters per pillar (plus its normal
        // impact raster). Hits invalidate contents, not the role key.
        const role=name==='actor-detail' && typeof contentRevision==='string' && contentRevision.startsWith('pillar-glow:')
          ? name+':'+contentRevision.split(':')[1] : name;
        sheet=roles.get(role);
        if(!sheet){sheet=newSheet();roles.set(role,sheet);}
        rasterIndex++;
      } else {
        let pool=sheets.get(name);
        if (!pool) {pool={rows:[],seen:0,count:0};sheets.set(name,pool);}
        if(pool.seen!==frameId){pool.seen=frameId;pool.count=0;}
        sheet=pool.rows[pool.count++] ||= newSheet();
        rasterIndex++;
      }
      sheet.seen=frameId;
      const sameSize = sheet.canvas.width===pw && sheet.canvas.height===ph;
      const stable = (cacheKey || contentRevision!==null) &&
        sheet.fontRevision===fontRevision && sheet.contentRevision===contentRevision &&
        sheet.left===left && sheet.top===top && sheet.w===w && sheet.h===h;
      // The upgrade menu freezes combat time. Animated HUD and damage text are
      // still drawn normally on the UI canvas.
      const paused = pauseRasterKey!==null && sheet.pauseEpoch===pauseEpoch &&
        sheet.contentRevision===contentRevision && (contentRevision===null || stable) && sheet.pauseOwner===owner && sheet.pauseX===x && sheet.pauseZ===z && sheet.pausePhase===phase;
      if (!sameSize || (!stable && !paused)) {
        if (rasterPixels+pw*ph>1800000) {
          if(!unsupported) rasterLimitHit={name,limit:"pixels",used:rasterPixels,requested:pw*ph,maximum:1800000};
          unsupported ||= 'raster budget: '+name;return;
        }
        rasterPixels+=pw*ph;
        // Small world-local painters share the official art and transforms for this phase.
        const g=context(sheet,pw,ph);
        const upright=pass>=Pass.gem;
        if(rasterPlan)g.setTransform(rasterPlan.sx,0,0,rasterPlan.sy,rasterPlan.tx,rasterPlan.ty);
        else g.setTransform(pw/w,0,0,ph/h*(upright?K:1),-left*pw/w-x*pw/w,-top*ph/h-z*ph/h*(upright?K:1));
        g.save();
        try {draw(g);}
        finally {g.restore();}
        rasterBytes+=pw*ph*4;
        if(profiling){
          const kind=(name==='skill-art'||name==='spider_silk')&&phase?name+'/'+phase:name;
          rasterKinds[kind]=(rasterKinds[kind]||0)+pw*ph;
        }
        sheet.revision++;
        sheet.fontRevision=fontRevision;
        sheet.contentRevision=contentRevision;
        sheet.left=left;sheet.top=top;sheet.w=w;sheet.h=h;
      }
      sheet.pauseEpoch=pauseRasterKey===null?-1:pauseEpoch;
      sheet.pauseOwner=pauseRasterKey===null?null:owner;
      sheet.pauseX=x;sheet.pauseZ=z;sheet.pausePhase=phase;
      sprite(owner,x,z,depth,sheet.canvas,{dx:left,dy:top,dw:w,dh:h},
        {pass,kind:name,phase,revision:sheet.revision});
    }
  });
  const mean=a=>a.reduce((sum,v)=>sum+v,0)/a.length;
  function quantile(array) {
    const a=array.slice().sort((x,y)=>x-y);
    const n=a.length;
    if(!n)return null;
    const p=q=>a[Math.ceil(n*q)-1];
    return {n,p50:p(.5),p95:p(.95),p99:p(.99),max:a.at(-1),fps:1000/mean(a),
      onePercentLow:1000/mean(a.slice(-Math.ceil(n*.01))),
      over25:a.filter(v=>v>25).length,over50:a.filter(v=>v>50).length};
  }
  function summary(raw=false) {
    return {revision:portLab?'v07-b4-device-r1':'v06-b',backend,phase,requested:mode.value,visualStyle:style.value,visualMask:effects,candidateMask:candidate,spaceMask:0,depthProfile:depth,preloadState,losses,releases,worldFrames,canvasFrames,
      css:[innerWidth,innerHeight],backing:[ui.width,ui.height],dpr:devicePixelRatio,userAgent:navigator.userAgent,
      frameTime:quantile(rows.map(row=>row.dt)),lastCounters,frameReason,rasterLimitHit,fallbacks:{...fallbacks},
      marks:[...marks],longFrames:[...longFrames],gpu:world?.diagnostics(),retired,
      ...(portLab&&{reviewScene:portScene.value,portWet:portWet.value==='on',portWater:portWater.value==='on',portNight:portNight.value==='on',portMist:portMist.value==='on',portHouseMode:portHouses.value,portHouseFinish:portHouseFinish.value==='on',portHouseSources,portHouseLoaded:portHouseImages?Object.keys(portHouseImages):[],portReefMode:portReefs.value,portReefSources:reefSources}),
      ...(raw&&{rows:[...rows],imageLoads:[...imageLoads],...(portLab&&{portPerformance:window.YOKAI_PERF?.report?.()})})};
  }
  function record(took) {
    worldMs=took;
    if (!document.hidden && previous && now>previous) {
      rows.push({now,wallAt:performance.now(),dt:now-previous,updateMs,publishMs:lastCounters?.publishMs,prepareMs:lastCounters?.prepareMs,
        reason:frameReason,submitMs:lastCounters?.submitMs,uploadBytes:lastCounters?.uploadBytes,
        uploadByKind:lastCounters?.uploadByKind,textureBytes:lastCounters?.textureBytes,worldMs:took,backend,phase});
      if (rows.length>7200) rows.shift();
    }
    previous=now;
    if(panel.open && now-lastStatus>650) {
      const timing=quantile(rows.slice(-300).map(r=>r.dt));
      status.textContent = backend+(timing?' · '+timing.fps.toFixed(1)+' FPS · 1% low '+timing.onePercentLow.toFixed(1):'')+
        (switching?' · '+switching:backend==='Canvas'&&mode.value==='three'?' · 本幀備援':'');
      switching=null;lastStatus=now;
    }
  }
  function setPhase(nextPhase) {
    const roaming=nextPhase==='roam';
    if(roaming!==(phase==='roam')){
      // Keep the in-game return-to-results button reachable on touch.
      panel.style.left=roaming?'max(8px, env(safe-area-inset-left))':'';
      panel.style.right=roaming?'auto':'';
    }
    if(portScene){
      portScene.disabled=nextPhase!=='play'||window.__ACTIVE_STAGE!=='rain-port';
      if((nextPhase==='menu'||nextPhase==='overworld'||window.__ACTIVE_STAGE!=='rain-port')&&portScene.value!=='live'){
        portScene.value='live';window.YOKAI_PERF?.configure({});
      }
    }
    phase=nextPhase;
  }
  portScene?.addEventListener('change',()=>{
    const value=portScene.value;
    window.YOKAI_PERF?.configure(value==='live'?{}:value==='still'?{hold:true}:value==='gems'?{gems:512}:value==='barrier'?{gems:512,rank:5}:{gems:512,rank:5,reviewHazards:value});
    rows.length=0;previous=0;
    marks.push({type:'port-scene',at:performance.now(),value});
  });
  portWet?.addEventListener('change',()=>{
    rows.length=0;previous=0;marks.push({type:'port-wet',at:performance.now(),value:portWet.value});
  });
  portNight?.addEventListener('change',()=>{
    rows.length=0;previous=0;marks.push({type:'port-night',at:performance.now(),value:portNight.value});
  });
  portMist?.addEventListener('change',()=>{
    rows.length=0;previous=0;marks.push({type:'port-mist',at:performance.now(),value:portMist.value});
  });
  portWater?.addEventListener('change',()=>{
    rows.length=0;previous=0;marks.push({type:'port-water',at:performance.now(),value:portWater.value});
  });
  portShoreSound?.addEventListener('change',()=>{if(!portShoreSound.checked)stopShoreSound();});
  mode.addEventListener('change',()=>{
    marks.push({type:'mode',at:performance.now(),mode:mode.value});
    clearTimeout(releaseTimeout);
    if (mode.value==='canvas') {fallback();release();}
  });
  panel.querySelector('button').onclick=()=>{
    const href=URL.createObjectURL(new Blob([JSON.stringify(summary(true),null,2)],{type:'application/json'}));
    const link=document.createElement('a');link.href=href;link.download=portLab?'yokai-hd2d-v07-b4-device-r1.json':'yokai-hd2d-v06.json';link.click();
    setTimeout(()=>URL.revokeObjectURL(href),1000);
  };
  document.addEventListener('visibilitychange',()=>{previous=0;marks.push({type:'visibility',hidden:document.hidden,at:performance.now()});});
  addEventListener('pagehide',()=>{
    clearTimeout(releaseTimeout);observer?.disconnect();resourceObserver?.disconnect();release();alphaWorker?.terminate();alphaWorker=null;
    for (const entry of alphaPending.values()) clearTimeout(entry.timer);
    alphaPending.clear();
  });
  window.HD2D_V04R = Object.freeze({
    visualRandom, summary, validateThunder, resetMetrics(){rows.length=0;previous=0;},
    pillarSampleTime(pillar,elapsed) {
      return pillarGlowSample(pillar,elapsed)?.sampleTime??elapsed;
    },
    pillarRevision(pillar,elapsed) {
      const glow=pillarGlowSample(pillar,elapsed);
      const revision=glow?.revision??(touchDevice?brokenPillarRevision(pillar,elapsed):null);
      return revision===null?null:revision+':'+imageRevision;
    },
    validateBossAtlas(image,clip){
      if(image.naturalWidth!==2048||image.naturalHeight!==clip.rows*256)return Promise.resolve(false);
      return validateThunder(image,{rows:clip.rows,frames:clip.frames.reduce((a,b)=>a+b,0)});
    },
    notePaint(kind,pixels){if(profiling)rasterKinds[kind]=(rasterKinds[kind]||0)+pixels;},
    skill(id,event,level) {
      if (skills.has(id)) return;
      skills.add(id);marks.push({type:'first-skill',id,event,level,at:performance.now(),now});
    },
    decode(image,kind,upload=true) {
      if(!image?.src || !image.decode || mode.value!=='three' || decoding.has(image))return;
      decoding.add(image);pendingDecodes++;
      const at=performance.now();
      image.decode().then(()=>{
        if(warmEvents.length<384)warmEvents.push({kind,op:'decoded',at,ms:performance.now()-at});
        if(upload)window.HD2D_V04R.warm(image,kind);
      },()=>{decoding.delete(image);}).finally(()=>pendingDecodes--);
    },
    warm(image,kind='asset') {
      if(mode.value!=='three') return;
      if(kind==='boss-gait'||kind==='boss-motion'||kind==='player-blade'||kind==='barrier'||kind.startsWith('thunder/')){
        warmQueue.delete(image);firstPoseQueue.set(image,kind);
      }else if(!firstPoseQueue.has(image))warmQueue.set(image,kind);
      if (warmScheduled) return;
      warmScheduled=true;
      requestAnimationFrame(function warmNext(){
        const queue=firstPoseQueue.size?firstPoseQueue:warmQueue;
        const next=queue.entries().next();
        if (next.done) {warmScheduled=false;return;}
        const [image,kind]=next.value;
        queue.delete(image);
        try {
          const at=performance.now(),bytes=world?.warm(image,'warm/'+kind);
          if(bytes && warmEvents.length<384)warmEvents.push({kind,op:'upload',at,ms:performance.now()-at,bytes});
        }
        catch (error) {marks.push({type:'warm-error',message:error.message});}
        requestAnimationFrame(warmNext);
      });
    },
    updateTiming(at,ms){now=at;updateMs=ms;},
    idle(nextPhase) {
      setPhase(nextPhase);frameReason=nextPhase;previousPauseKey=null;fallback();lastCounters=null;
      if(nextPhase==='menu'||nextPhase==='overworld')release();
      record(0);
    },
    draw(stage,k,cam,shake,view,state,collect,drawCanvas) {
      const started=performance.now();
      if(profiling)rasterKinds={};
      const nextPort=portReview||(publicMode&&stage==='rain-port');
      if(nextPort!==portLab){
        stopShoreSound();release();portLab=nextPort;
        effects=portLab?0:Visual.approved;candidate=portLab?0:Candidate.all;
        depth=portLab?'off':'c-lite';fog.value=portLab?'off':'light';
      }
      if(portLab)loadApprovedPort();
      setPhase(state);
      frameReason=mode.value==='canvas'?'Canvas selected':!supportedStage(stage)?'stage: '+stage:
        Math.abs(k-K)>=.00001?'tilt':preloadState==='preparing'?'preparing':null;
      clear();
      if (mode.value==='three' && supportedStage(stage) && Math.abs(k-K)<.00001) {
        create();
        if (world && preloadState!=='preparing') {
          const transform=ctx.getTransform();
          try {
            frameId++;rasterIndex=rasterBytes=rasterPixels=0;unsupported=null;lanternCount=0;
            if(portLab)portShoreImpacts.length=0;
            const camera=cameraFrame(cam,shake,view,VIEWPORT.worldZoom());
            pauseRasterKey=['levelup','charmswap','won','lost','pause'].includes(state)
              ? [state,camera.x,camera.z,camera.width,camera.height,ui.width,ui.height,imageRevision,fontRevision].join(':') : null;
            if(pauseRasterKey!==previousPauseKey) pauseEpoch++;
            previousPauseKey=pauseRasterKey;
            const meta={stage,camera,...(portLab&&{portWet:portWet.value==='on',portWater:portWater.value==='on',portNight:sink.portNight,
              portMist:portMist.value==='on',portMistMotion:RENDERER.allowsMotion()}),fog:fogs[fog.value],visualMask:effects,candidateMask:candidate,spaceMask:0,depthProfile:depth,visualStyle:effects&Visual.lantern?'ink':'original'};
            publisher.begin(meta);
            Object.assign(meta,collect(sink));
            if (unsupported) throw new Error(unsupported);
            const presentation=publisher.finish();
            const publishMs=performance.now()-started;
            lastCounters={...world.render(presentation,ui.width,ui.height),publishMs,rasterBytes,rasterIndex,tick:presentation.tick,
              player:[meta.playerX,meta.playerZ],camera,chunks:meta.chunks,...(portLab&&{worldRevision:meta.revision})};
            worldCanvas.hidden=false;
            backend='HD-2D';frameReason=null;worldFrames++;
            if(portLab)updateShoreSound(state,meta);
            if (frameId%60===0) {
              for (const [key,sheet] of terrain) if (frameId-sheet.seen>180) terrain.delete(key);
              for (const [name,pool] of sheets) {
                while(pool.rows.length && frameId-pool.rows.at(-1).seen>180) pool.rows.pop();
                if (!pool.rows.length) sheets.delete(name);
              }
            }
            record(performance.now()-started);
            return;
          } catch (error) {
            if (!unsupported) {
              // The render-time check can beat the asynchronous DOM loss event.
              // Release removes the listener; count that same loss here exactly once.
              if(error.message==='WebGL context lost')losses++;
              console.warn('[HD2D]',error); mode.value='canvas';
            }
            frameReason=switching=String(error.message);
            fallback(switching);
            ctx.setTransform(transform);
            clear();
          }
        }
      }
      previousPauseKey=null;
      if(!supportedStage(stage)||mode.value==='canvas'||Math.abs(k-K)>=.00001)release();
      fallback();lastCounters=null;canvasFrames++;
      drawCanvas();
      record(performance.now()-started);
    }
  });
  // Load only the approved public art, lazily on entering rain-port.
  let approvedPortRequested=false;
  function loadApprovedPort(){
    if(approvedPortRequested)return;approvedPortRequested=true;
    const base=new URL('../../assets/img/stages/rain-port/scene/',import.meta.url);
    const paintedWave=new Image();
    paintedWave.src=new URL('rain-port__shore-wave.webp',base).href;
    paintedWave.decode().then(()=>{
      if(paintedWave.naturalWidth===1536&&paintedWave.naturalHeight===144)portShoreArt=paintedWave;
    }).catch(()=>{});
    async function approvedFiles(names){
      return Promise.all(names.map(async name=>{
        const response=await fetch(new URL(name,base),{cache:'no-store'});
        if(!response.ok)throw new Error(name+' HTTP '+response.status);
        return new File([await response.blob()],name,{type:'image/webp'});
      }));
    }
    const reefStart=reefLoad;
    portHouseStatus.textContent='五棟正式定稿・與 Canvas 共用';
    portReefStatus.textContent='正在自動載入三種礁岩…';
    approvedFiles(reefNames).then(files=>{
      if(reefLoad===reefStart)return loadReefs(files,true);
    }).catch(e=>{if(reefLoad===reefStart)portReefStatus.textContent='定稿未齊・保留原礁岩：'+e.message;});
  }
  window.GAME_SKILL_EXPANSION?.loadArt();
  // A WebGL context is created only by the first supported stage draw.
}
