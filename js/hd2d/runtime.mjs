import { visualRandom } from './random.mjs';
import { cameraFrame, makePresentation, Pass, K, brokenPillarRevision, pillarGlowSample, cropIceTrailTile, bossRasterCrop, Visual, visualMask, visualConfiguration, groundingShadow, Candidate, candidateMask, depthProfile } from './contract.mjs';
import { createWorld } from './world.mjs';

// Production renderer: no fixed fixtures, debug visual presets or DEV save keys.
export function mountHD2D() {
  if(window.HD2D_V04R)return;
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
    '<label>渲染 <select id="hd2d-mode"><option value="three">水墨 HD-2D（第一關）</option><option value="canvas">Canvas 2D</option></select></label>'+
    '<button type="button">匯出效能 JSON</button><p id="hd2d-status" aria-live="off"></p></div>';
  document.body.append(panel);
  panel.addEventListener('keydown',e=>e.stopPropagation());
  const mode=panel.querySelector('#hd2d-mode'),status=panel.querySelector('#hd2d-status');
  const fog={value:'light'},style={value:'space'};
  const effects=Visual.approved,candidate=Candidate.all,depth='c-lite';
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
    try {world=createWorld(worldCanvas);world.profile(profiling);}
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
    unsupported(reason) {unsupported ||= reason;},
    shadow(x,z,rx,rz,alpha=.34) {
      if(effects&Visual.grounding)({rx,rz,alpha}=groundingShadow(rx,rz,alpha));
      sprite(null,x,z,0,shadow,{dx:-rx,dy:-rz,dw:rx*2,dh:rz*2},{pass:Pass.shadow,alpha,kind:'shadow'});
    },
    tile(key,x,z,size,image,draw) {
      let sheet=terrain.get(key);
      if (!sheet) {sheet=newSheet();terrain.set(key,sheet);}
      if (sheet.image!==image) {
        const g=context(sheet,512,512);
        g.setTransform(512/size,0,0,512/size,-x*512/size,-z*512/size);
        draw(g);
        sheet.revision++;
        sheet.image=image;
      }
      sheet.seen=frameId;
      sprite(null,x+size/2,z+size/2,0,sheet.canvas,{dw:size,dh:size},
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
    return {revision:'v06-b',backend,phase,requested:mode.value,visualStyle:style.value,visualMask:effects,candidateMask:candidate,spaceMask:0,depthProfile:depth,preloadState,losses,releases,worldFrames,canvasFrames,
      css:[innerWidth,innerHeight],backing:[ui.width,ui.height],dpr:devicePixelRatio,userAgent:navigator.userAgent,
      frameTime:quantile(rows.map(row=>row.dt)),lastCounters,frameReason,rasterLimitHit,fallbacks:{...fallbacks},
      marks:[...marks],longFrames:[...longFrames],gpu:world?.diagnostics(),retired,
      ...(raw&&{rows:[...rows],imageLoads:[...imageLoads]})};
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
    phase=nextPhase;
  }
  mode.addEventListener('change',()=>{
    marks.push({type:'mode',at:performance.now(),mode:mode.value});
    clearTimeout(releaseTimeout);
    if (mode.value==='canvas') {fallback();release();}
  });
  panel.querySelector('button').onclick=()=>{
    const href=URL.createObjectURL(new Blob([JSON.stringify(summary(true),null,2)],{type:'application/json'}));
    const link=document.createElement('a');link.href=href;link.download='yokai-hd2d-v06.json';link.click();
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
      setPhase(state);
      frameReason=mode.value==='canvas'?'Canvas selected':stage!=='night-town'?'stage: '+stage:
        Math.abs(k-K)>=.00001?'tilt':preloadState==='preparing'?'preparing':null;
      clear();
      if (mode.value==='three' && stage==='night-town' && Math.abs(k-K)<.00001) {
        create();
        if (world && preloadState!=='preparing') {
          const transform=ctx.getTransform();
          try {
            frameId++;rasterIndex=rasterBytes=rasterPixels=0;unsupported=null;lanternCount=0;
            const camera=cameraFrame(cam,shake,view,VIEWPORT.worldZoom());
            pauseRasterKey=['levelup','charmswap','won','lost','pause'].includes(state)
              ? [state,camera.x,camera.z,camera.width,camera.height,ui.width,ui.height,imageRevision,fontRevision].join(':') : null;
            if(pauseRasterKey!==previousPauseKey) pauseEpoch++;
            previousPauseKey=pauseRasterKey;
            const meta={stage,camera,fog:fogs[fog.value],visualMask:effects,candidateMask:candidate,spaceMask:0,depthProfile:depth,visualStyle:effects&Visual.lantern?'ink':'original'};
            publisher.begin(meta);
            Object.assign(meta,collect(sink));
            if (unsupported) throw new Error(unsupported);
            const presentation=publisher.finish();
            const publishMs=performance.now()-started;
            lastCounters={...world.render(presentation,ui.width,ui.height),publishMs,rasterBytes,rasterIndex,tick:presentation.tick,
              player:[meta.playerX,meta.playerZ],camera,chunks:meta.chunks};
            worldCanvas.hidden=false;
            backend='HD-2D';frameReason=null;worldFrames++;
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
            if (!unsupported) {console.warn('[HD2D]',error); mode.value='canvas';}
            frameReason=switching=String(error.message);
            fallback(switching);
            ctx.setTransform(transform);
            clear();
          }
        }
      }
      previousPauseKey=null;
      if(stage!=='night-town'||mode.value==='canvas'||Math.abs(k-K)>=.00001)release();
      fallback();lastCounters=null;canvasFrames++;
      drawCanvas();
      record(performance.now()-started);
    }
  });
  window.GAME_SKILL_EXPANSION?.loadArt();
  // A WebGL context is created only by the first supported stage draw.
}
