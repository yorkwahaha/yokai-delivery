import { visualRandom } from './random.mjs';
import { cameraFrame, makePresentation, Pass, K, brokenPillarRevision, pillarGlowSample, cropIceTrailTile, bossRasterCrop, Visual, visualMask, visualConfiguration, groundingShadow, Candidate, candidateMask, depthProfile, sakuraOptions, SakuraDefaults, sakuraSignPixels, STAGE_RENDER_PROFILES, stageRenderProfile } from './contract.mjs';
import { createWorld } from './world.mjs?v=20261225-v2-bg';
import { mountV06Export } from './v06-export.mjs';
import { createReefLoader } from './reef-loading.mjs';

// Shared production renderer. Rain-port review controls require the exact V0.7 DEV gate.
export function mountHD2D() {
  if(window.HD2D_V04R)return;
  const portReview=window.DEV_MODE?.hd2dLabVersion?.(location)==='v07';
  const sakuraReview=window.DEV_MODE?.hd2dLabVersion?.(location)==='v08';
  const kyotoReview=window.DEV_MODE?.hd2dLabVersion?.(location)==='v09';
  const snowReview=window.DEV_MODE?.hd2dLabVersion?.(location)==='v10';
  const ferryReview=window.DEV_MODE?.hd2dLabVersion?.(location)==='v11';
  const yomiReview=window.DEV_MODE?.hd2dLabVersion?.(location)==='v12';
  const bambooReview=window.DEV_MODE?.hd2dLabVersion?.(location)==='s4ab'||window.DEV_MODE?.hd2dLabVersion?.(location)==='s4br';
  const bambooBrEntry=window.DEV_MODE?.hd2dLabVersion?.(location)==='s4br';
  const lanDev=window.DEV_MODE?.isHd2dLanDev?.(location)===true;
  const bambooPerfParams=bambooBrEntry ? window.DEV_MODE.searchParams(location) : null;
  const bambooSubAllowed=bambooPerfParams?.size===3 && bambooPerfParams.get('perf')==='1' &&
    window.DEV_MODE?.isBambooLanHd?.(location)===true;
  // Only the loopback 8860 DEV s4br entry loads the DEV scene-br player art;
  // formal and LAN acceptance entries use the shared formal player images.
  const bambooDevBr=bambooBrEntry&&window.DEV_MODE?.isBambooLanHd?.(location)!==true;
  // R2+ DEV GPU opt-in (v09-v12 lab entries only, never public/default):
  // bounded retention of dynamic textures/sheets + blade prewarm gate.
  // Enabled by the panel checkbox or a #gpuOpt=1 URL hash. (A search param
  // cannot be used: the v09-v12 DEV gate admits exactly dev+hd2d params.)
  // Off = canonical behavior.
  const gpuOptReview=kyotoReview||snowReview||ferryReview||yomiReview;
  const gpuOptParam=gpuOptReview&&new URLSearchParams(String(location.hash||'').replace(/^#/,'')).get('gpuOpt')==='1';
  const publicMode=window.DEV_MODE?.isPublicHD2D?.(location)===true;
  // S4 formal HD-2D promotion point (R1): public bamboo-maze stays Canvas
  // until DEV_MODE.isBambooFormalHD flips (real iPad acceptance). The 8857
  // LAN acceptance entry resolves as bambooBrEntry and shares this path
  // with formal assets (bambooSharpPlayer stays 8860 DEV-only).
  const bambooFormal=window.DEV_MODE?.isBambooFormalHD?.(location)===true;
  // Shared lossless HD-2D pipeline across all stages (orderPasses,
  // makeFrameLookup, strip geometry, sun depth batching, offscreen solid layer
  // skip, C2 lossless). A tab-local override restores legacy submissions on
  // reload without altering the save or URL.
  let layered=true;
  try {if(sessionStorage.getItem('yokai.s4.renderer')==='reference')layered=false;}
  catch { /* keep default layered pipeline when storage is unavailable */ }
  let portLab=portReview, sakuraWorld=sakuraReview, activeStage=null;
  const supportedStage=stage=>lanDev?Object.hasOwn(STAGE_RENDER_PROFILES,stage):bambooReview?stage==='bamboo-maze':yomiReview?stage==='yomi':ferryReview?stage==='spirit-ferry':snowReview?stage==='snow-temple':kyotoReview?stage==='hyakki-kyoto':sakuraReview?stage==='sakura-pass':portReview?stage==='rain-port':stage==='night-town'||(publicMode&&stage==='rain-port');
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
    '<label>渲染 <select id="hd2d-mode"><option value="three">水墨 HD-2D（'+(lanDev?'全關卡 DEV':portReview?'雨港 B4 DEV':sakuraReview?'妖櫻山道 DEV':kyotoReview?'百鬼京都 DEV':snowReview?'雪燈山寺 DEV':ferryReview?'幽世渡口 DEV':yomiReview?'黃泉境 DEV':bambooReview?'竹影迷宮 DEV':'第一、二關')+'）</option><option value="canvas">Canvas 2D</option></select></label>'+
    (sakuraReview?'<label><input id="hd2d-sakura-light" type="checkbox"> 光影・月影燈籠</label>'+
      '<label><input id="hd2d-sakura-mist" type="checkbox"> 墨霧・妖櫻薄霧</label>'+
      '<label><input id="hd2d-sakura-motion" type="checkbox" checked> 櫻樹／花瓣動態</label>'+
      '<label><input id="hd2d-sakura-dof" type="checkbox" checked> 局部景深</label>':'')+
    (kyotoReview?'<label>S5 R2 候選 <select id="hd2d-kyoto-candidate"><option value="off" selected>A 原始 v09</option><option value="on">B R2 冷衡＋遮擋淡化</option></select></label>':'')+
    (snowReview?'<label>S6 R2 候選 <select id="hd2d-snow-candidate"><option value="off" selected>A 原始 v10</option><option value="on">B R2 冷衡＋冰預警＋遮擋淡化</option></select></label>':'')+
    (ferryReview?'<label>S7 R2 候選 <select id="hd2d-ferry-candidate"><option value="off" selected>A 原始 v11</option><option value="on">B R2 冷衡＋渡口預警降霧＋接地淡化</option></select></label>':'')+
    (yomiReview?'<label>S8 R2 候選 <select id="hd2d-yomi-candidate"><option value="off" selected>A 原始 v12</option><option value="on">B R2 冷暖衡＋黃泉預警＋遮擋淡化＋血月補光</option></select></label>':'')+
    (gpuOptReview?'<label><input id="hd2d-gpu-opt" type="checkbox"'+(gpuOptParam?' checked':'')+'> GPU 保留（DEV 測量）</label>':'')+
    (bambooReview?'<label>S4 竹影 <select id="hd2d-bamboo-mode"><option value="ab">A AB 原版</option><option value="br">BR 接地宅地</option><option value="brc">BR＋C 林帶景深</option><option value="full">全開 BR＋C＋D</option></select></label>'+
      '<label><input id="hd2d-bamboo-light" type="checkbox"> D 光影提亮</label>'+
      '<label><input id="hd2d-bamboo-depth" type="checkbox"> C/D 景深淡青</label>':'')+
    ((portReview||publicMode||lanDev)?'<label>比較場景 <select id="hd2d-port-scene" disabled><option value="live">自然試玩</option><option value="still">定格・當前地點</option><option value="gems">定格・512 靈玉</option><option value="barrier">定格・512 靈玉＋Lv5 靈陣</option><option value="telegraph">港王・三術預警＋靈陣</option><option value="active">港王・三術命中＋靈陣</option></select></label>':'')+
    ((portReview||publicMode||lanDev)?'<label>濕地材質 <select id="hd2d-port-wet"><option value="off">B0 原始</option><option value="on" selected>B1 濕地反光</option></select></label>':'')+
    ((portReview||publicMode||lanDev)?'<label>雨夜光影 <select id="hd2d-port-night"><option value="off">B2.6R2 光影</option><option value="on" selected>B3 局部光影</option></select></label>':'')+
    ((portReview||publicMode||lanDev)?'<label>雨霧與遠景 <select id="hd2d-port-mist"><option value="off">B3 原畫面</option><option value="on" selected>B4 海霧・遠景層次</option></select></label>':'')+
    ((portReview||publicMode||lanDev)?'<label>水域深度 <select id="hd2d-port-water"><option value="off">B1 原始水域</option><option value="on">B2R1 水域・碼頭</option></select></label>':'')+
    ((portReview||publicMode||lanDev)?'<label><input id="hd2d-port-shore-sound" type="checkbox" checked> 拍岸浪聲</label>':'')+
    ((portReview||publicMode||lanDev)?'<label>礁岩變體 <select id="hd2d-port-reefs"><option value="original">A 原礁岩</option><option value="seams" disabled>B 新礁岩・遮接縫</option><option value="mixed" disabled>C 高低混合礁岩</option><option value="trial" disabled>新礁岩・原分布（舊版）</option></select></label><label>載入三張礁岩 WebP <input id="hd2d-port-reef-files" type="file" accept=".webp" multiple></label><small id="hd2d-port-reef-status">尚未載入</small>':'')+
    ((portReview||publicMode||lanDev)?'<label>建築透視 <select id="hd2d-port-houses"><option value="original">五棟正式定稿</option><option value="trial" disabled>手動候選比較</option></select></label><label>載入兩棟或五棟候選圖 <input id="hd2d-port-house-files" type="file" accept=".webp" multiple></label><small id="hd2d-port-house-status">使用 Canvas 共用正式圖</small>':'')+
    ((portReview||publicMode||lanDev)?'<label>建築融合 <select id="hd2d-port-house-finish"><option value="off">A 原畫</option><option value="on" selected>B HD-2D 墨光・接地</option></select></label>':'')+
    '<button type="button">匯出效能 JSON</button><p id="hd2d-status" aria-live="off"></p></div>';
  // The renderer uses these controls as internal configuration even in public
  // play. Keep them detached on student routes; only explicit DEV labs mount
  // the diagnostics panel. Automatic HD-2D selection and Canvas fallback stay.
  // J1 hardening: mount only for an exact HD-2D lab version — never for
  // public/utm/mobile/pause routes, and never merely because publicMode is
  // false (e.g. an explicit Canvas route must not resurrect the panel).
  const showPanel=portReview||sakuraReview||kyotoReview||snowReview||ferryReview||yomiReview||bambooReview||lanDev||window.DEV_MODE?.hd2dLabVersion?.(location)==='v06';
  if(showPanel)document.body.append(panel);
  const v06ExportAllowed=()=>window.DEV_MODE?.isV06LanExport?.(location)===true;
  const v06Record=v06ExportAllowed()?mountV06Export(document,v06ExportAllowed,quantile,deviceTextureReport):null;
  const deviceTextureEnabled=!!v06Record||portReview;
  if(!portReview)for(const control of panel.querySelectorAll('[id^="hd2d-port-"]')){
    (control.closest('label')||control).hidden=true;
  }
  panel.addEventListener('keydown',e=>e.stopPropagation());
  const mode=panel.querySelector('#hd2d-mode'),status=panel.querySelector('#hd2d-status');
  const sakuraLightInput=panel.querySelector('#hd2d-sakura-light'),sakuraMistInput=panel.querySelector('#hd2d-sakura-mist');
  const sakuraMotionInput=panel.querySelector('#hd2d-sakura-motion'),sakuraDofInput=panel.querySelector('#hd2d-sakura-dof');
  const kyotoCandidateInput=panel.querySelector('#hd2d-kyoto-candidate');
  const snowCandidateInput=panel.querySelector('#hd2d-snow-candidate');
  const ferryCandidateInput=panel.querySelector('#hd2d-ferry-candidate');
  const yomiCandidateInput=panel.querySelector('#hd2d-yomi-candidate');
  const gpuOptInput=panel.querySelector('#hd2d-gpu-opt');
  const gpuOptEnabled=()=>gpuOptReview&&gpuOptInput?.checked===true;
  const bambooModeInput=panel.querySelector('#hd2d-bamboo-mode');
  const bambooLightInput=panel.querySelector('#hd2d-bamboo-light');
  const bambooDepthInput=panel.querySelector('#hd2d-bamboo-depth');
  if(bambooModeInput){
    bambooModeInput.value=bambooBrEntry?'full':'ab';
    if(bambooLightInput)bambooLightInput.checked=bambooBrEntry;
    if(bambooDepthInput)bambooDepthInput.checked=bambooBrEntry;
    window.__YOKAI_S4_MODE__=bambooModeInput.value;
  }
  const currentBambooMode=()=>window.__YOKAI_S4_MODE__||(bambooBrEntry?'full':'ab');
  const currentBambooLightOn=()=>bambooReview&&currentBambooMode()==='full'&&bambooLightInput?.checked===true;
  const currentBambooDepthOn=()=>bambooReview&&(currentBambooMode()==='brc'||currentBambooMode()==='full')&&bambooDepthInput?.checked===true;
  const currentSakura=()=>sakuraOptions({light:sakuraLightInput?.checked,mist:sakuraMistInput?.checked,
    motion:sakuraMotionInput?.checked,dof:sakuraDofInput?.checked});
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
  const portArtBase=new URL('../../assets/img/stages/rain-port/scenery/terrain/',import.meta.url);
  let reefImages=null,reefSources=[],reefStatus='idle';
  const reefNotice=document.createElement('div'),reefMessage=document.createElement('span'),reefRetry=document.createElement('button');
  reefNotice.id='hd2d-reef-notice';reefNotice.hidden=true;
  reefMessage.setAttribute('role','status');
  reefRetry.type='button';reefRetry.textContent='重試礁岩';
  reefNotice.append(reefMessage,reefRetry);
  function showReefNotice(active){
    reefNotice.hidden=!active||reefStatus==='idle'||reefStatus==='ready';
    if(!reefNotice.hidden&&!reefNotice.isConnected)document.body.append(reefNotice);
  }
  async function decodeReefs(files,signal){
    if(files.length!==reefNames.length||reefNames.some(n=>!files.some(f=>f.name===n)))throw new Error('請同時選擇完整三張礁岩 WebP');
    return Promise.all(reefNames.map(async name=>{
      signal.throwIfAborted();
      const file=files.find(f=>f.name===name);
      if(file.size>8*1024*1024)throw new Error('礁岩檔案過大');
      const url=URL.createObjectURL(file),img=new Image();
      const cancel=()=>img.removeAttribute('src');
      signal.addEventListener('abort',cancel,{once:true});
      try{
        img.src=url;await img.decode();
        if(!img.naturalWidth||!img.naturalHeight||Math.max(img.naturalWidth,img.naturalHeight)>2048)throw new Error('礁岩尺寸不合規');
        const sha256=globalThis.crypto?.subtle?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),v=>v.toString(16).padStart(2,'0')).join(''):null;
        return [img,{name,width:img.naturalWidth,height:img.naturalHeight,bytes:file.size,sha256}];
      }finally{
        signal.removeEventListener('abort',cancel);
        URL.revokeObjectURL(url);
      }
    }));
  }
  const reefs=createReefLoader({
    async readApproved(signal){
      return Promise.all(reefNames.map(async name=>{
        const response=await fetch(new URL(name,portArtBase),{cache:'no-store',signal});
        if(!response.ok)throw new Error(name+' HTTP '+response.status);
        return new File([await response.blob()],name,{type:'image/webp'});
      }));
    },
    decode:decodeReefs,
    apply(loaded){
      reefImages=loaded.map(e=>e[0]);reefSources=loaded.map(e=>e[1]);
      for(const option of portReefs.options)option.disabled=false;
      portReefs.value='mixed';portWater.value='on';
      clearRows();
    },
    status(state,automatic,error){
      reefStatus=state;
      const held=reefImages?'保留已載入礁岩':'暫用原礁岩';
      const message={
        loading:'正在載入三種礁岩…',
        retrying:'礁岩尚未載入，正在等候重試',
        failed:`礁岩載入失敗，${held}：${error?.message||''}`,
        ready:automatic?'三張定稿已載入・高低混合':'三張礁岩已載入・高低混合'
      }[state];
      reefMessage.textContent=message;
      reefRetry.hidden=state!=='failed';
      if(portReefStatus)portReefStatus.textContent=message;
      if(state==='ready')reefNotice.hidden=true;
    }
  });
  reefRetry.onclick=()=>reefs.retry();
  portReefFiles?.addEventListener('change',()=>reefs.manual(Array.from(portReefFiles.files)));
  portReefs?.addEventListener('change',()=>{clearRows();});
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
      clearRows();
    }catch(error){
      if(seq===portHouseLoad)portHouseStatus.textContent=error.message;
    }
  }
  portHouseFiles?.addEventListener('change',()=>loadPortHouseFiles(Array.from(portHouseFiles.files)));
  portHouses?.addEventListener('change',()=>{clearRows();});
  portHouseFinish?.addEventListener('change',()=>{clearRows();});
  const fog={value:'light'},style={value:'space'};
  let effects=portLab?0:Visual.approved,candidate=portLab?0:Candidate.all,depth=sakuraReview?'c-lite':bambooReview?(bambooBrEntry?'bamboo-lite':'off'):portLab||kyotoReview||snowReview||ferryReview||yomiReview?'off':'c-lite';
  let sakuraSignRaster=null;
  if(portLab){fog.value='off';panel.open=true;}
  let lanternGlow,lanternCount=0;
  const fogs = {off:0,light:.105,standard:.17,dense:.24};
  let publisher = makePresentation();
  const terrain = new Map(), sheets = new Map();
  let actorSheets=new WeakMap();
  const touchDevice=matchMedia('(any-pointer: coarse)').matches;
  const rows = [], fallbacks = {}, longFrames = [], retired = [];
  let rowLimit=7200, rowBase=0, rowEpoch=0;
  function clearRows() {
    rows.length=0; previous=0; rowBase=0; rowEpoch++;
  }
  const marks = [], imageLoads=[];
  let rasterLimitHit=null;
  let profiling=false,rasterKinds={},worldMs=0,retiredTraffic=null;
  let retiredDeviceTextures=null;
  function deviceTextureReport(){
    return {telemetryVersion:1,backend,manifestVariant:'canonical',losses,releases,fallbacks:{...fallbacks},
      playerArtVersion:window.PLAYER_V3_LIVE_API?.VERSION??null,
      textureTelemetry:world?.textureTelemetry()??retiredDeviceTextures};
  }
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
  // M5-51 isolation case for the frame currently being collected (perf only).
  let currentIsoCase=null;
  let playerHalfResDesired=null;
  let msaaOverride=null;
  const mistControlAllowed=window.DEV_MODE?.isV06LanExport?.(location)===true ||
    window.DEV_MODE?.isDevMode?.(location)===true;
  const mistOptions=mistControlAllowed ? new URLSearchParams(location.search).getAll('misttex') : [];
  let mistMode=mistOptions.length===1 && mistOptions[0]==='0' ? 'procedural' : 'texture';
  let now=0, previous=0, updateMs=0, lastCounters, lastStatus=0, phase='menu', backend='Canvas', frameReason=null;
  let losses=0, releases=0, worldFrames=0, canvasFrames=0, unsupported, switching, preloadState='not requested';
  let releaseTimeout, floorAtlas, fontRevision=0;
  let alphaWorker, alphaId=0, warmScheduled=false;
  const warmQueue=new Map(),firstPoseQueue=new Map(),warmEvents=[],warmWaiters=new Map();
  let decoding=new WeakSet();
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
    try {world=createWorld(worldCanvas,{layered,portReview:portLab,sakuraReview:sakuraWorld,bambooSharpPlayer:bambooDevBr,
      // M6-S4-SCENERY-PANEL-DELIVERY: precise scenery-isolation DEV gate —
      // only the 8857 s4br LAN acceptance entry (isBambooLanHd) with perf=1.
      // s4ab, formal and other DEV lanes are refused here; the world adds the
      // MSAA-off half, and the panel button adds the dynamic stage check.
      sceneryIsoDev:bambooBrEntry&&window.DEV_MODE?.isBambooLanHd?.(location)===true&&new URLSearchParams(location.search).get('perf')==='1',
      gpuOpt:gpuOptEnabled(),playerHalfRes:playerHalfResDesired,msaa:msaaOverride,mistMode});world.profile(profiling||deviceTextureEnabled);}
    catch (error) {
      worldCanvas.removeEventListener('webglcontextlost',lost);
      preloadState='error';mode.value='canvas';fallback(error.message);
      const next=worldCanvas.cloneNode(false);next.hidden=true;worldCanvas.replaceWith(next);worldCanvas=next;return;
    }
    preloadState='preparing';
    let bladeReady=null;
    if(window.SPRITECOOK_DEV?.enabled){
      const blade=window.HD2D_V04R.decode(window.SPRITECOOK_DEV.prepareSlash?.(),'player-blade');
      // Opt-in only: hold the HD ready signal until the 6.29 MB blade upload
      // has been attempted during loading (2 s hard cap), so the first attack
      // frame does not pay it mid-combat. Default path is unchanged.
      if(gpuOptEnabled()&&blade?.then)bladeReady=blade.catch(()=>{});
    }
    const current=world;
    const preloadPromise=current.preload();
    const readyGate=bladeReady?Promise.race([bladeReady,new Promise(resolve=>setTimeout(resolve,2000))]):Promise.resolve();
    Promise.all([preloadPromise,readyGate]).then(([atlas])=>{
      if(world===current){floorAtlas=atlas;preloadState='ready';}
    },error=>{
      if(world===current){preloadState='original atlases'; marks.push({type:'preload-error',message:error.message});}
    });
  }
  let retiredUploads=0, retiredEvictions=0;
  function release() {
    // Warm requests may precede world creation. Retire their promises even
    // on Canvas fallback and fence decodes that finish after a scene change.
    if (world || pendingDecodes || warmWaiters.size) decoding=new WeakSet();
    warmQueue.clear();firstPoseQueue.clear();
    for(const waiters of warmWaiters.values())for(const resolve of waiters)resolve(0);
    warmWaiters.clear();
    if (!world) return;
    // Both presentation buffers retain images, including an interrupted draw.
    publisher=makePresentation();
    retiredDeviceTextures=world.textureTelemetry?.()??null;
    if(profiling)retiredTraffic=world.readTraffic();
    retiredUploads+=world.uploadedBytes;
    retiredEvictions+=world.evictions;
    retired.push(world.diagnostics());
    if (retired.length>4) retired.shift();
    worldCanvas.removeEventListener('webglcontextlost',lost);
    world.dispose();
    world = null;floorAtlas=null;terrain.clear();sheets.clear();actorSheets=new WeakMap();
    releases++;
    const next = worldCanvas.cloneNode(false);
    next.hidden = true;
    worldCanvas.replaceWith(next);
    worldCanvas = next;
  }
  function lost(event) {
    event.preventDefault();
    world?.stopCriticalPath('context-lost');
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
    return {canvas,ctx:canvas.getContext('2d',{willReadFrequently:true}),revision:0,seen:0,painted:false};
  }
  const ready = image => !!(image?.naturalWidth || image?.width);
  function sprite(owner,x,z,depth,image,box,options={}) {
    if (!ready(image)) {unsupported ||= 'missing '+(options.kind||'sprite');return;}
    const row=publisher.add(options.pass??Pass.actor,owner,x,z,depth);
    row.image=image;row.box=box;row.alpha=options.alpha??1;row.height=options.height??0;
    row.kind=options.kind||'sprite';row.phase=options.phase??null;row.billboard=options.billboard===true;
    row.scaleX=options.scaleX??1;row.scaleY=options.scaleY??1;row.angle=options.angle??0;
    row.white=options.white??0;row.revision=options.revision??0;
    row.key=options.key??null;row.blend=options.blend??null;row.localFade=options.localFade??null;
    row.mutedSplash=options.mutedSplash===true;
    row.background=options.background===true;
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
  let stampKind,stampPass,stampDepth,stampK,stampPhase,stampScaleY;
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
    },{pass:stampPass,kind:stampKind,phase:stampPhase,angle:Math.atan2(m.b,m.a*flip),scaleX:flip,scaleY:stampScaleY,alpha:stamp.globalAlpha,
      blend:stamp.globalCompositeOperation==='lighter'?'lighter':null});
  };
  const sink=Object.freeze({
    Pass,
    sprite,
    drawImages(kind,pass,depth,draw,phase=null,worldSpace=false) {
      stampScaleY=worldSpace && pass>=Pass.gem?K:1;
      stampKind=kind;stampPass=pass;stampDepth=depth;stampPhase=phase;stampK=!worldSpace && pass>=Pass.gem?K:1;
      stamp.save();stamp.setTransform(1,0,0,stampK,0,0);
      try { draw(stamp); } finally { stamp.restore(); }
    },
    ember(x,z,depth,sway,rise,radius,alpha) {
      sprite(null,x,z,depth,shadow,{dx:-12,dy:-39,dw:32,dh:48,sway,rise,radius},
        {pass:Pass.decal,billboard:true,kind:'scorch-ember',alpha});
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
    get kyotoR2Candidate(){return kyotoReview && kyotoCandidateInput?.value==='on';},
    get snowR2Candidate(){return snowReview && snowCandidateInput?.value==='on';},
    get ferryR2Candidate(){return ferryReview && ferryCandidateInput?.value==='on';},
    get yomiR2Candidate(){return yomiReview && yomiCandidateInput?.value==='on';},
    unsupported(reason) {unsupported ||= reason;},
    shadow(x,z,rx,rz,alpha=.34) {
      if(effects&Visual.grounding)({rx,rz,alpha}=groundingShadow(rx,rz,alpha));
      sprite(null,x,z,0,shadow,{dx:-rx,dy:-rz,dw:rx*2,dh:rz*2},{pass:Pass.shadow,alpha,kind:'shadow'});
    },
    tile(key,x,z,size,image,draw,pad=0) {
      let sheet=terrain.get(key);
      if (!sheet) {sheet=newSheet();terrain.set(key,sheet);}
      // M5-51 raster freeze: a tile painted once keeps its first canvas.
      if (sheet.image!==image && !(currentIsoCase==='raster' && sheet.painted)) {
        const scale=512/size,gutter=Math.round(pad*scale);
        const g=context(sheet,512+2*gutter,512+2*gutter);
        g.setTransform(scale,0,0,scale,-x*scale+gutter,-z*scale+gutter);
        draw(g);
        sheet.revision++;
        sheet.image=image;
        sheet.painted=true;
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
    paint(name,pass,owner,x,z,depth,rect,draw,phase=null,cacheKey=null,contentRevision=null,rasterPlan=null,attrTag=null) {
      const [left,top,w,h]=rect;
      if (![x,z,left,top,w,h].every(Number.isFinite) || w<=0 || h<=0 || w>1500 || h>1500 || rasterIndex>=128) {
        if(!unsupported) rasterLimitHit={name,limit:rasterIndex>=128?"count":"bounds",w,h,count:rasterIndex};
        unsupported ||= 'raster bounds: '+name;
        return;
      }
      const viewW = window.VIEWPORT?.bounds?.()?.width || 0;
      const sharpSign = ((sakuraReview || lanDev) && name==='sakura-sign') || ((bambooBrEntry || lanDev) && name==='bamboo-sign');
       const sharp = sharpSign && !rasterPlan ? sakuraSignPixels(w, h, ui.width, viewW) : null;
      // S4 actor fallback rasters previously used 0.55x/0.9x then were enlarged.
       // Bound the improvement so the shared 1.8M-pixel safety budget is unchanged.
       const bambooActor = bambooBrEntry || (lanDev && activeStage==='bamboo-maze');
       const actorScale = bambooActor && name==='player-detail' ? 1.25
         : bambooActor && name==='boss' ? .85 : null;
       const scale = sharp ? sharp.scale : actorScale ?? (w*h>200000?.55:pass===Pass.actor?.9:.78);
      const pw=sharp?.pw??rasterPlan?.pw??Math.ceil(w*scale/16)*16, ph=sharp?.ph??rasterPlan?.ph??Math.ceil(h*scale/16)*16;
      if(sharp) sakuraSignRaster={pw,ph,scale:sharp.scale,x,z,filter:'LinearFilter',mipmaps:false,
        backing:[ui.width,ui.height],viewW,dpr:devicePixelRatio||1,
        actorPassPixels:Math.ceil(w*.9/16)*16,actorPassHeight:Math.ceil(h*.9/16)*16};
      let sheet;
      if (cacheKey) {
        sheet=terrain.get(cacheKey);
        if (!sheet) {
          if (cacheKey.startsWith('mis-badge:')) {
            let badgeKeys = 0, oldestKey = null, oldestSeen = Infinity;
            for (const [k, v] of terrain) {
              if (!k.startsWith('mis-badge:')) continue;
              badgeKeys++;
              if (v.seen < oldestSeen) { oldestSeen = v.seen; oldestKey = k; }
            }
            if (badgeKeys >= 32 && oldestKey) terrain.delete(oldestKey);
          }
          sheet=newSheet();terrain.set(cacheKey,sheet);
        }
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
      // M5-51 raster freeze: once painted (warmup), sheets are never
      // repainted for content revisions; size changes still repaint.
      const rasterFrozen = currentIsoCase==='raster' && sheet.painted===true;
      if (!sameSize || (!stable && !paused && !rasterFrozen)) {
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
        try {
          if (currentIsoCase==='bamboosub' && (name==='bambooCut'||name==='bambooShoots') &&
              owner && contentRevision!==null && !cacheKey && !rasterPlan && pass===Pass.warning)
            world.paintBambooSheet(g,draw,owner,sheet.revision+1,name);
          else draw(g);
        } finally {g.restore();}
        rasterBytes+=pw*ph*4;
        if(profiling){
          const kind=(name==='skill-art'||name==='spider_silk')&&phase?name+'/'+phase:name;
          rasterKinds[kind]=(rasterKinds[kind]||0)+pw*ph;
        }
        sheet.revision++;
        sheet.painted=true;
        sheet.fontRevision=fontRevision;
        sheet.contentRevision=contentRevision;
        sheet.left=left;sheet.top=top;sheet.w=w;sheet.h=h;
        // M6-CROSS-STAGE-ROOT-CAUSE-HIGH: register the ACTUAL canvas identity
        // with the game's per-tile tag so world.mjs attributes the real
        // uploaded bytes at the existing upload point (port-hazard, DEV
        // opt-in). Instance-scoped: no world (Canvas fallback) → no-op.
        if (name==='port-hazard' && attrTag && contentRevision!==null)
          world?.registerHazardTag?.(sheet.canvas, { tag: attrTag, sheetRevision: sheet.revision });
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
  function pollRows(cursor=null) {
    let start=0, reset=false, dropped=0;
    if (cursor && cursor.epoch===rowEpoch && Number.isFinite(cursor.nextIndex)) {
      const rel=cursor.nextIndex - rowBase;
      if (rel<0) { start=0; dropped=-rel; }
      else if (rel>rows.length) { start=0; reset=true; }
      else start=rel;
    } else if (cursor) {
      start=0; reset=true;
    }
    const nextRows=start<rows.length ? rows.slice(start) : [];
    return {
      backend,losses,releases,canvasFrames,lastCounters,
      rows:nextRows,rowsLength:rows.length,
      cursor:{epoch:rowEpoch,nextIndex:rowBase+rows.length},
      reset,dropped
    };
  }
  function summary(raw=false) {
    return {revision:lanDev?'hd2d-lan-dev':portLab?'v07-b4-device-r1':sakuraReview?'v08-b3r2':kyotoReview?'v09-s5-kyoto':snowReview?'v10-s6-snow':ferryReview?'v11-s7-ferry':yomiReview?'v12-s8-yomi':bambooBrEntry?'s4br-bamboo':bambooReview?'s4ab-bamboo':'v06-b',backend,phase,requested:mode.value,visualStyle:style.value,visualMask:effects,candidateMask:candidate,spaceMask:0,depthProfile:sakuraReview?currentSakura().dof?'c-lite':'off':depth,preloadState,losses,releases,worldFrames,canvasFrames,
      css:[innerWidth,innerHeight],backing:[ui.width,ui.height],dpr:devicePixelRatio,userAgent:navigator.userAgent,
      worldBacking:[worldCanvas.width,worldCanvas.height],
      frameTime:quantile(rows.map(row=>row.dt)),lastCounters,frameReason,rasterLimitHit,fallbacks:{...fallbacks},
      marks:[...marks],longFrames:[...longFrames],gpu:world?.diagnostics(),textureClasses:world?.textureClassBytes?.(),retired,
      hazardAttribution: world?.hazardAttributionTelemetry?.() ?? null,
      ...(sakuraReview&&{sakura:currentSakura(),...(sakuraSignRaster&&{sakuraSignRaster})}),
      ...(gpuOptReview&&{gpuOpt:gpuOptEnabled()}),
      ...(kyotoReview&&{kyotoCandidate:kyotoCandidateInput?.value==='on'?'r2-on':'off'}),
      ...(snowReview&&{snowCandidate:snowCandidateInput?.value==='on'?'r2-on':'off'}),
      ...(ferryReview&&{ferryCandidate:ferryCandidateInput?.value==='on'?'r2-on':'off'}),
      ...(yomiReview&&{yomiCandidate:yomiCandidateInput?.value==='on'?'r2-on':'off'}),
      ...(bambooReview&&{bambooMode:currentBambooMode(),bambooLight:currentBambooLightOn(),bambooDepth:currentBambooDepthOn(),...(bambooBrEntry&&sakuraSignRaster&&{bambooSignRaster:sakuraSignRaster})}),
      ...(portLab&&{reviewScene:portScene.value,portWet:portWet.value==='on',portWater:portWater.value==='on',portNight:portNight.value==='on',portMist:portMist.value==='on',portHouseMode:portHouses.value,portHouseFinish:portHouseFinish.value==='on',portHouseSources,portHouseLoaded:portHouseImages?Object.keys(portHouseImages):[],portReefMode:portReefs.value,portReefSources:reefSources}),
      ...(raw&&{rows:[...rows],imageLoads:[...imageLoads],
        ...(portReview&&deviceTextureReport()),...(portLab&&{portPerformance:window.YOKAI_PERF?.report?.()})})};
  }
  function record(took, stage) {
    worldMs=took;
    v06Record?.(stage,phase,now,backend,lastCounters);
    if (!document.hidden && previous && now>previous) {
      rows.push({now,wallAt:performance.now(),dt:now-previous,updateMs,publishMs:lastCounters?.publishMs,prepareMs:lastCounters?.prepareMs,
        reason:frameReason,submitMs:lastCounters?.submitMs,uploadBytes:lastCounters?.uploadBytes,
        calls:lastCounters?.calls,batches:lastCounters?.batches,culledSolids:lastCounters?.culledSolids,bufferBytes:lastCounters?.bufferBytes,
        c1aOn:lastCounters?.c1aOn===true,c1bOn:lastCounters?.c1bOn===true,c2On:lastCounters?.c2On===true,
        v1MistOff:lastCounters?.v1MistOff===true,mistLayers:lastCounters?.mistLayers??null,
        offscreenSolids:lastCounters?.offscreenSolids,offscreenBatchBreaks:lastCounters?.offscreenBatchBreaks,
        shadowRefresh:lastCounters?.shadowRefresh===true,shadowWouldRefresh:lastCounters?.shadowWouldRefresh===true,
        shadowKey:lastCounters?.shadowKey??null,shadowKeyOrder:lastCounters?.shadowKeyOrder??null,
        shadowTile:lastCounters?.shadowTile??null,textureBudget:lastCounters?.textureBudget??null,
        glAttrs:lastCounters?.glAttrs??null,
        ...((lastCounters?.renderCase || lastCounters?.isoCase) && {renderCase:lastCounters.renderCase,isoCase:lastCounters.isoCase,spriteOpt:lastCounters.spriteOpt??null,instances:lastCounters.instances,
          ...(lastCounters.bambooSub && {bambooSub:lastCounters.bambooSub}),
          spriteCoverage:lastCounters.spriteCoverage,mistLayers:lastCounters.mistLayers,mistMode:lastCounters.mistMode,
          shadowRefresh:lastCounters.shadowRefresh,shadowWouldRefresh:lastCounters.shadowWouldRefresh,
          spritesDrawn:lastCounters.spritesDrawn,sortSkipped:lastCounters.sortSkipped,
          bufferFrozen:lastCounters.bufferFrozen,rasterFrozen:lastCounters.rasterFrozen,
          spriteShaderIso:lastCounters.spriteShaderIso??null,texCacheMode:lastCounters.texCacheMode??null,glAttrs:lastCounters.glAttrs??null,
          prepareSegments:lastCounters.prepareSegments??null,
          quadSample:lastCounters.quadSample??null,
          rasterBytes:lastCounters.rasterBytes,floorCalls:lastCounters.floorCalls}),
        uploadByKind:lastCounters?.uploadByKind,textureBytes:lastCounters?.textureBytes,worldMs:took,backend,phase});
      if (rows.length>rowLimit) { rows.splice(0,300); rowBase+=300; }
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
    clearRows();
    marks.push({type:'port-scene',at:performance.now(),value});
  });
  portWet?.addEventListener('change',()=>{
    clearRows();marks.push({type:'port-wet',at:performance.now(),value:portWet.value});
  });
  portNight?.addEventListener('change',()=>{
    clearRows();marks.push({type:'port-night',at:performance.now(),value:portNight.value});
  });
  portMist?.addEventListener('change',()=>{
    clearRows();marks.push({type:'port-mist',at:performance.now(),value:portMist.value});
  });
  portWater?.addEventListener('change',()=>{
    clearRows();marks.push({type:'port-water',at:performance.now(),value:portWater.value});
  });
  gpuOptInput?.addEventListener('change',()=>{
    world?.setGpuOpt?.(gpuOptEnabled());
    clearRows();
    marks.push({type:'gpu-opt',value:gpuOptEnabled()});
  });
  kyotoCandidateInput?.addEventListener('change',()=>{
    clearRows();marks.push({type:'kyoto-candidate',at:performance.now(),value:kyotoCandidateInput.value});
  });
  snowCandidateInput?.addEventListener('change',()=>{
    clearRows();marks.push({type:'snow-candidate',at:performance.now(),value:snowCandidateInput.value});
  });
  ferryCandidateInput?.addEventListener('change',()=>{
    clearRows();marks.push({type:'ferry-candidate',at:performance.now(),value:ferryCandidateInput.value});
  });
  yomiCandidateInput?.addEventListener('change',()=>{
    clearRows();marks.push({type:'yomi-candidate',at:performance.now(),value:yomiCandidateInput.value});
  });
  for(const input of [bambooModeInput,bambooLightInput,bambooDepthInput])input?.addEventListener('change',()=>{
    if(bambooModeInput)window.__YOKAI_S4_MODE__=bambooModeInput.value;
    depth=currentBambooDepthOn()?'bamboo-lite':'off';
    clearRows();
    marks.push({type:'bamboo-mode',at:performance.now(),mode:currentBambooMode(),light:bambooLightInput?.checked??null,depth:depthInputValue()});
    function depthInputValue(){return bambooDepthInput?.checked??null;}
  });
  for(const [name,input] of [['light',sakuraLightInput],['mist',sakuraMistInput],['motion',sakuraMotionInput],['dof',sakuraDofInput]])
    input?.addEventListener('change',()=>{
      if(name==='dof')depth=currentSakura().dof?'c-lite':'off';
      clearRows();marks.push({type:'sakura-'+name,at:performance.now(),value:input.checked});
    });
  portShoreSound?.addEventListener('change',()=>{if(!portShoreSound.checked)stopShoreSound();});
  mode.addEventListener('change',()=>{
    marks.push({type:'mode',at:performance.now(),mode:mode.value});
    clearTimeout(releaseTimeout);
    if (mode.value==='canvas') {fallback();release();}
  });
  panel.querySelector('button').onclick=()=>{
    const href=URL.createObjectURL(new Blob([JSON.stringify(summary(true),null,2)],{type:'application/json'}));
    const link=document.createElement('a');link.href=href;link.download=portLab?'yokai-hd2d-v07-b4-device-r1.json':sakuraReview?'yokai-hd2d-v08-b3r2.json':kyotoReview?'yokai-hd2d-v09-s5-kyoto.json':snowReview?'yokai-hd2d-v10-s6-snow.json':ferryReview?'yokai-hd2d-v11-s7-ferry.json':yomiReview?'yokai-hd2d-v12-s8-yomi.json':bambooBrEntry?'yokai-hd2d-s4br-bamboo.json':bambooReview?'yokai-hd2d-s4ab-bamboo.json':'yokai-hd2d-v06.json';link.click();
    setTimeout(()=>URL.revokeObjectURL(href),1000);
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)world?.stopCriticalPath('hidden');previous=0;marks.push({type:'visibility',hidden:document.hidden,at:performance.now()});});
  addEventListener('pagehide',()=>{
    clearTimeout(releaseTimeout);observer?.disconnect();resourceObserver?.disconnect();release();alphaWorker?.terminate();alphaWorker=null;
    for (const entry of alphaPending.values()) clearTimeout(entry.timer);
    alphaPending.clear();
  });
  window.HD2D_V04R = Object.freeze({
    visualRandom, summary, pollRows, validateThunder, resetMetrics(ms=0){
      // Keep the entire sustained run even at 120 Hz, not just the last 7200 frames.
      rowLimit=Math.max(7200,Math.ceil(Math.min(ms,180000)*.12)+300);
      clearRows();
      if (ms && (window.PORT_PERF?.config?.renderCase || window.PORT_PERF?.config?.isoCase)) world?.resetGpuTiming();
    },
    setPlayerTextureScale(half){playerHalfResDesired=half===true;world?.setPlayerHalfRes?.(playerHalfResDesired);},
    // M6-S4-SCENERY-PROOF-GATE: DEV diagnostic — per-kind solid composition.
    solidComposition(){ return world?.solidComposition?.() ?? null; },
    // M6-S4-SCENERY-PROOF: DEV-only scenery isolation toggle (default off).
    setSceneryIso(iso){ world?.setSceneryIso?.(iso); },
    sceneryIsoEvidence(){ return world?.sceneryIsoEvidence?.() ?? null; },
    setC1aSkip(on){ return world?.setC1aSkip?.(on) ?? { ok:false, reason:'no-world', on:false }; },
    c1aEvidence(){ return world?.c1aEvidence?.() ?? null; },
    oracleC1a(){ return world?.oracleC1a?.() ?? { ok:false, reason:'no-world' }; },
    c2Proof(){ return world?.c2Proof?.() ?? { ok:false, reason:'no-world' }; },
    setC2Haze(on){ return world?.setC2Haze?.(on) ?? { ok:false, reason:'no-world', on:false }; },
    c2HazeEvidence(){ return world?.c2HazeEvidence?.() ?? null; },
    oracleC2Haze(){ return world?.oracleC2Haze?.() ?? { ok:false, reason:'no-world' }; },
    setC2Protect(on){ return world?.setC2Protect?.(on) ?? { ok:false, reason:'no-world', on:false }; },
    c2ProtectEvidence(){ return world?.c2ProtectEvidence?.() ?? null; },
    oracleC2Protect(){ return world?.oracleC2Protect?.() ?? { ok:false, reason:'no-world' }; },
    setC2Front(on){ return world?.setC2Front?.(on) ?? { ok:false, reason:'no-world', on:false }; },
    c2FrontEvidence(){ return world?.c2FrontEvidence?.() ?? null; },
    oracleC2Front(){ return world?.oracleC2Front?.() ?? { ok:false, reason:'no-world' }; },
    setC2Combo(on){ return world?.setC2Combo?.(on) ?? { ok:false, reason:'no-world', on:false }; },
    c2ComboEvidence(){ return world?.c2ComboEvidence?.() ?? null; },
    oracleC2Combo(){ return world?.oracleC2Combo?.() ?? { ok:false, reason:'no-world' }; },
    setC1bSkip(on){ return world?.setC1bSkip?.(on) ?? { ok:false, reason:'no-world', on:false }; },
    c1bEvidence(){ return world?.c1bEvidence?.() ?? null; },
    oracleC1b(){ return world?.oracleC1b?.() ?? { ok:false, reason:'no-world' }; },
    startCriticalPath(at){
      const cfg=window.PORT_PERF?.config;
      if(!bambooSubAllowed || document.hidden || backend!=='HD-2D' || phase!=='play' ||
          cfg?.stressLoad!=='overrun' || cfg.skillSet!=='preset' || cfg.renderCase || cfg.isoCase ||
          cfg.detail || cfg.resolution!==1 || lastCounters?.glAttrs?.samples!==0 ||
          lastCounters.mistLayers!==0 || lastCounters.v1MistOff!==true) return null;
      return world?.startCriticalPath(at) ?? null;
    },
    stopCriticalPath(reason){ world?.stopCriticalPath(reason); },
    setV1MistOff(on){ return world?.setV1MistOff?.(on) ?? { ok:false, reason:'no-world', off:false }; },
    v1MistEvidence(){ return world?.v1MistEvidence?.() ?? null; },
    oracleV1Mist(){ return world?.oracleV1Mist?.() ?? { ok:false, reason:'no-world' }; },
    getMistMode(){return mistControlAllowed ? mistMode : null;},
    setMistMode(mode){
      if (!mistControlAllowed || !['procedural','texture'].includes(mode)) return false;
      mistMode=mode;
      world?.setMistMode(mode);
      return true;
    },
    setMsaa(enabled){
      const allowed=window.DEV_MODE?.isV06LanExport?.(location)===true||window.DEV_MODE?.isDevMode?.(location)===true||!!window.PORT_PERF;
      if(!allowed)return null;
      const next=enabled===true;
      const changed=msaaOverride!==next||(lastCounters?.glAttrs&&lastCounters.glAttrs.antialias!==next);
      msaaOverride=next;
      marks.push({type:'msaa-switch',at:performance.now(),antialias:next});
      if(world&&changed){switching=next?'MSAA=4x':'MSAA=0';release();}
      return {antialias:next,recreated:!!changed};
    },
    invalidateTextures(){world?.invalidateTextures?.();},
    releaseTexturesForSourceSubstring(needle){return world?.releaseTexturesForSourceSubstring?.(needle) ?? 0;},
    sakuraMotion(){return currentSakura().motion;},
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
      const batch=decoding;
      batch.add(image);pendingDecodes++;
      const at=performance.now();
      // Additive: resolves after the decode (+ warm upload attempt when
      // requested). Existing callers ignore the return value.
      return image.decode().then(()=>{
        if(batch!==decoding)return 0;
        if(warmEvents.length<384)warmEvents.push({kind,op:'decoded',at,ms:performance.now()-at});
        return upload?window.HD2D_V04R.warm(image,kind):0;
      },()=>{batch.delete(image);return 0;}).finally(()=>pendingDecodes--);
    },
    warm(image,kind='asset') {
      if(mode.value!=='three') return Promise.resolve(0);
      if(kind==='boss-gait'||kind==='boss-motion'||kind==='player-blade'||kind==='barrier'||kind.startsWith('thunder/')){
        warmQueue.delete(image);firstPoseQueue.set(image,kind);
      }else if(!firstPoseQueue.has(image))warmQueue.set(image,kind);
      const waited=new Promise(resolve=>{(warmWaiters.get(image)||warmWaiters.set(image,[]).get(image)).push(resolve);});
      if (!warmScheduled) {
        warmScheduled=true;
        requestAnimationFrame(function warmNext(){
          const queue=firstPoseQueue.size?firstPoseQueue:warmQueue;
          const next=queue.entries().next();
          if (next.done) {warmScheduled=false;return;}
          const [image,kind]=next.value;
          queue.delete(image);
          let bytes=0;
          try {
            const at=performance.now();bytes=world?.warm(image,'warm/'+kind);
            if(bytes && warmEvents.length<384)warmEvents.push({kind,op:'upload',at,ms:performance.now()-at,bytes});
          }
          catch (error) {marks.push({type:'warm-error',message:error.message});}
          const waiters=warmWaiters.get(image);warmWaiters.delete(image);
          if(waiters)for(const resolve of waiters)resolve(bytes||0);
          requestAnimationFrame(warmNext);
        });
      }
      return waited;
    },
    updateTiming(at,ms){now=at;updateMs=ms;},
    idle(nextPhase) {
      showReefNotice(false);
      setPhase(nextPhase);frameReason=nextPhase;previousPauseKey=null;fallback();lastCounters=null;
      if(nextPhase==='menu'||nextPhase==='overworld'){
        release();retiredDeviceTextures=null;activeStage=null;sakuraSignRaster=null;
      }
      record(0);
    },
    draw(stage,k,cam,shake,view,state,collect,drawCanvas) {
      const started=performance.now();
      if(profiling)rasterKinds={};
      const stageProfile=stageRenderProfile(stage);
      const sakura=sakuraReview?currentSakura():(lanDev&&stage==='sakura-pass'?SakuraDefaults:null);
      if(lanDev){
        if(stage!==activeStage){
          if(activeStage!==null){
            stopShoreSound();release();retiredDeviceTextures=null;
            previousPauseKey=null;sakuraSignRaster=null;clearRows();
          }
          activeStage=stage;
          portLab=stageProfile.portLab;
          sakuraWorld=stageProfile.sakuraAir;
          effects=stageProfile.effects;
          candidate=stageProfile.candidate;
          depth=stageProfile.depth;
          fog.value=stageProfile.fog;
        }
      }else{
        const nextPort=portReview||(publicMode&&stage==='rain-port');
        if(nextPort!==portLab){
          stopShoreSound();release();retiredDeviceTextures=null;portLab=nextPort;
          const p=stageRenderProfile(portLab?'rain-port':stage);
          effects=p.effects;candidate=p.candidate;
          depth=sakura?sakura.dof?'c-lite':'off':p.depth;fog.value=p.fog;
        }
        activeStage=stage;
        if(bambooFormal&&stage==='bamboo-maze'&&depth!=='bamboo-lite')depth='bamboo-lite';
      }
      const showReefs=portLab&&stage==='rain-port'&&mode.value==='three';
      if(showReefs){loadApprovedPort();reefs.tick();}
      showReefNotice(showReefs);
      if(deviceTextureEnabled&&state==='play'&&(phase==='won'||phase==='lost'||phase==='roam')){
        world?.profile(true);retiredDeviceTextures=null;
      }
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
              portMist:portMist.value==='on',portMistMotion:RENDERER.allowsMotion()}),...(sakura&&{sakura}),fog:fogs[fog.value],visualMask:effects,candidateMask:candidate,spaceMask:0,
              depthProfile:sakura?sakura.dof?'c-lite':'off':depth,visualStyle:sakura&&sakura.light?'sakura':effects&Visual.lantern?'ink':'original'};
            if(lanDev)meta.visualStyle=stageProfile.visualStyle;
            if(kyotoReview)meta.visualStyle=kyotoCandidateInput?.value==='on'?'kyoto-r2':'kyoto';
            if(snowReview)meta.visualStyle='snow';
            if(snowReview&&snowCandidateInput?.value==='on')meta.visualStyle='snow-r2';
            if(ferryReview)meta.visualStyle='ferry';
            // S7 R2 candidate only: ferry-r2 profile plus a thinner local mist
            // veil, so the restored ground telegraph stays readable over the
            // riverbank/water. Default v11 keeps the original fog/profile.
            if(ferryReview&&ferryCandidateInput?.value==='on'){meta.visualStyle='ferry-r2';meta.fog*=.55;}
            if(yomiReview)meta.visualStyle='yomi';
            // S8 R2 candidate only: yomi-r2 cold/warm profile plus a thinner
            // local mist veil so the restored ground telegraph and blood moon
            // stay readable over dark ink. Default v12 keeps yomi profile/fog.
            if(yomiReview&&yomiCandidateInput?.value==='on'){meta.visualStyle='yomi-r2';meta.fog*=.65;}
            if(bambooReview)meta.visualStyle='bamboo';
            if(currentBambooLightOn())meta.visualStyle='bamboo-r2';
            if(bambooFormal&&stage==='bamboo-maze')meta.visualStyle='bamboo-r2';
            // M5-51 isolation / M5-45 renderCase: night-town, or bamboo-maze
            // on the strict isolated 8857 LAN acceptance entry only.
            const perfStageAllowed=stage==='night-town'||(window.DEV_MODE?.isBambooLanHd?.(location)===true&&stage==='bamboo-maze');
            // M6-AWAY-PERF-PREP B1: S2 same-run isolation arms reach the
            // renderer only on the exact existing v06 LAN diagnostic entry
            // (?v06Export=1&perf=1, 8857) with MSAA off, and only the two
            // panel-owned cases. No restartOverrun is involved or required;
            // every other route keeps isoCase null (formal path unchanged).
            const portIsoAllowed=stage==='rain-port'&&window.DEV_MODE?.isV06LanExport?.(location)===true&&
              new URLSearchParams(location.search).getAll('perf').length===1&&
              new URLSearchParams(location.search).get('perf')==='1'&&
              new URLSearchParams(location.search).get('msaa')!=='1';
            let requestedIsoCase=window.PORT_PERF?.config?.isoCase||null;
            if (requestedIsoCase==='bamboosub' && (stage!=='bamboo-maze' || !bambooSubAllowed)) requestedIsoCase=null;
            const isoCase=(window.YOKAI_PERF?.restartOverrun && perfStageAllowed ? requestedIsoCase : null)||
              (portIsoAllowed&&(requestedIsoCase==='raster'||requestedIsoCase==='portterrain')?requestedIsoCase:null);
            currentIsoCase=isoCase;
            publisher.begin(meta);
            const bambooCollect=((bambooBrEntry && perfStageAllowed) || (lanDev && stage==='bamboo-maze')) && window.BAMBOO_ART?.collectHd;
            Object.assign(meta,bambooCollect ? bambooCollect(collect,sink) : collect(sink));
            if (unsupported) throw new Error(unsupported);
            const presentation=publisher.finish();
            const publishMs=performance.now()-started;
            const renderCase=window.YOKAI_PERF?.restartOverrun && perfStageAllowed ? window.PORT_PERF.config.renderCase : null;
            const scale=renderCase==='G' ? .75 : 1;
            lastCounters={...world.render(presentation,Math.round(ui.width*scale),Math.round(ui.height*scale),renderCase,isoCase),publishMs,rasterBytes,rasterIndex,tick:presentation.tick,
              rasterFrozen:isoCase==='raster',
              player:[meta.playerX,meta.playerZ],camera,chunks:meta.chunks,...(portLab&&{worldRevision:meta.revision})};
            worldCanvas.hidden=isoCase==='logic';
            currentIsoCase=null;
            backend='HD-2D';frameReason=null;worldFrames++;
            if(portLab)updateShoreSound(state,meta);
            if (frameId%60===0) {
              if(gpuOptEnabled()){
                // Opt-in bounded retention: revisit within 1800 frames reuses
                // the painted sheet (no repaint); hard cap 48 sheets, oldest
                // unseen first. GPU side stays under the world byte budget.
                for (const [key,sheet] of terrain) if (frameId-sheet.seen>1800) terrain.delete(key);
                while(terrain.size>48){
                  let oldestKey=null,oldestSeen=Infinity;
                  for(const [key,sheet] of terrain){if(sheet.seen<oldestSeen){oldestSeen=sheet.seen;oldestKey=key;}}
                  if(oldestKey===null||oldestSeen===frameId)break;
                  terrain.delete(oldestKey);
                }
              }else for (const [key,sheet] of terrain) if (frameId-sheet.seen>180) terrain.delete(key);
              for (const [name,pool] of sheets) {
                while(pool.rows.length && frameId-pool.rows.at(-1).seen>180) pool.rows.pop();
                if (!pool.rows.length) sheets.delete(name);
              }
            }
            record(performance.now()-started,stage);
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
      record(performance.now()-started,stage);
    }
  });
  // The shoreline wave is independent of the retryable three-reef bundle.
  let approvedPortRequested=false;
  function loadApprovedPort(){
    if(approvedPortRequested)return;approvedPortRequested=true;
    const paintedWave=new Image();
    paintedWave.src=new URL('rain-port__shore-wave.webp',portArtBase).href;
    paintedWave.decode().then(()=>{
      if(paintedWave.naturalWidth===1536&&paintedWave.naturalHeight===144)portShoreArt=paintedWave;
    }).catch(()=>{});
    portHouseStatus.textContent='五棟正式定稿・與 Canvas 共用';
  }
  window.GAME_SKILL_EXPANSION?.loadArt();
  // A WebGL context is created only by the first supported stage draw.
}
