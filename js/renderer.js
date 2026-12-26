// 渲染引擎：商業級和風手繪管線、石疊地坪紋理、町屋店鋪建築、動態 2D 多光源與 Game Juice
// 舊版 Canvas 備援：本專案僅使用數字半徑，不覆寫原生 roundRect。
if (typeof CanvasRenderingContext2D !== "undefined" && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function(x, y, w, h, radii = 0) {
    const r = Array.isArray(radii) ? radii : [radii];
    if (!r.length || r.length > 4 || r.some(n => n < 0)) throw new RangeError("Invalid corner radii");
    if (![x,y,w,h,...r].every(Number.isFinite)) return;
    let [tl,tr,br,bl] = [r[0],r[1] ?? r[0],r[2] ?? r[0],r[3] ?? r[1] ?? r[0]];
    if (w < 0) { x += w; w = -w; [tl,tr,br,bl] = [tr,tl,bl,br]; }
    if (h < 0) { y += h; h = -h; [tl,tr,br,bl] = [bl,br,tr,tl]; }
    const scale = Math.min(1,w/(tl+tr || 1),w/(bl+br || 1),h/(tl+bl || 1),h/(tr+br || 1));
    tl *= scale; tr *= scale; br *= scale; bl *= scale;
    this.moveTo(x+tl,y);
    this.arcTo(x+w,y,x+w,y+h,tr);
    this.arcTo(x+w,y+h,x,y+h,br);
    this.arcTo(x,y+h,x,y,bl);
    this.arcTo(x,y,x+w,y,tl);
    this.closePath();
  };
}
window.RENDERER = (() => {
  const W = 900, H = 600;
  // Avoid upscaling a 720p internal canvas on modern desktop displays.
  const SCENE_PIXELS_DESKTOP = 2073600, SCENE_PIXELS_MOBILE = 1280000, LIGHT_PIXELS = 280000;
  const HOUSE_NAMES = { house_shop: "夜行商店", house_tavern: "宵待酒屋", house_shrine: "稻荷社", house_machiya_small: "單層住宅", house_machiya_tall: "二層住宅" };
  let depthStageId = "";
  function currentStageId() { return depthStageId || (typeof window !== "undefined" && window.STAGE?.id) || ""; }

  // 取得當前關卡的怪物/Boss sprite key（從 STAGE_ASSET_SLOTS 解析，缺圖回落通用）
  function getStageSpriteKey(e, spriteType, nativeSakuraBoss = false) {
    // 雨港專用敵人由 PORT_ENEMIES 處理
    if (currentStageId() === "rain-port" && (e.type === "shiome" || e.umibozu)) {
      return null;
    }
    if (currentStageId() === "sakura-pass" && window.isSakuraCandidateEnabled?.()) {
      const bossArt = window.SAKURA_ART_DATA?.bossWaves?.[e.bossIndex]?.id || "sakura-tengu";
      const ids = {runner:"hanakage-fox",tank:"moss-tanuki",shooter:"stone-lantern-kid",mis:"paper-umbrella-spirit",boss:bossArt};
      if (!e.sakuraArtId) e.sakuraArtId = ids[e.type] || (e.wob > Math.PI ? "paper-umbrella-spirit" : "sakura-kodama");
      const key = window.SAKURA_ART_DATA?.characters[e.sakuraArtId]?.[spriteType]?.key;
      if (key && (nativeSakuraBoss && window.sakuraNativeBossImage?.(key)?.naturalWidth || window.ART[key]?.naturalWidth)) {
        e.artStatus = "USER_SELECTED_RUNTIME";
        return key;
      }
    }
    const slots = window.STAGE_ASSET_SLOTS?.[currentStageId()];
    if (!slots?.enemy) return null;
    const enemyType = e.type === "boss" ? "boss" : e.type;
    const arts = slots.enemy[enemyType];
    if (!arts) return null;
    const key = arts[spriteType]; // "idle" 或 "attack"
    if (!key) return null;
    // 檢查 ART 中是否有該圖，否則回落通用
    const img = window.ART[key];
    if (img?.naturalWidth) return key;
    // 回落通用 key
    const fallbackMap = {
      ghost: "ghost", runner: "runner", tank: "tank", shooter: "shooter",
      mis: "mis", boss: "boss", shiome: "ghost"
    };
    return fallbackMap[enemyType] || "ghost";
  }
  // Alpha 邊界只在素材製作時讀取；[sx,sy,w,h,腳底水平錨點]，不在每幀掃描像素。
  const FRAME_BOUNDS = {
    ghost:[[8,11,133,189,74.5]],runner:[[10,11,207,136,113.5]],boss:[[10,10,232,310,126.5]],
    mis:[[10,9,171,311,95.5]],tank:[[11,11,259,307,140]],shooter:[[9,11,182,178,99.5]],
    // Result portraits are now complete WebP images; use their actual dimensions.
    ghost_motion_v1:[[247,50,550,742,443.5],[1032,148,690,660,1330.5]],
    runner_motion_v1:[[26,198,820,492,443.5],[904,239,848,442,1330.5]],
    boss_motion_v1:[[16,42,871,778,443.5],[800,36,969,781,1330.5]],
    mis_motion_v1:[[240,13,526,850,443.5],[1045,35,604,828,1330.5]],
    tank_motion_v1:[[28,30,859,809,443.5],[887,103,863,735,1330.5]],
    shooter_motion_v1:[[161,140,515,627,443.5],[1042,152,625,623,1330.5]],
    map_night_town_v1:[[49,46,823,784,443.5],[924,47,820,787,1330.5]],
    map_rain_port_v1:[[30,17,817,834,443.5],[917,16,815,835,1330.5]]
  };
  // 裁切座標以原稿為基準，發佈版 atlas 可縮圖，PNG 備援仍使用原尺寸。
  const FRAME_SOURCE_SIZE = {
    ...Object.fromEntries(['ghost','runner','boss','mis','tank','shooter'].map(k=>[k+'_motion_v1',[1774,887]])),
    map_night_town_v1:[1774,887],map_rain_port_v1:[1774,887]
  };
  // Published night-town idle canvas sizes. Stage3 uses their visible areas as
  // its size reference; its square padded source canvases are not actor sizes.
  const NIGHT_MONSTER_SOURCE_SIZE = {
    ghost:[149,208], runner:[227,157], tank:[280,328], shooter:[199,199], mis:[191,331]
  };
  const PORT_MOB_FRAME = [[0, 0, 512, 472, 256]];
  function frameBox(image, key, index, x, y, height) {
    const frames = image.portMobHeight ? PORT_MOB_FRAME : image.stageFrame ? [image.stageFrame] : image.sakuraFrame ? [image.sakuraFrame] :
      FRAME_BOUNDS[key] || [[0,0,image.naturalWidth,image.naturalHeight,image.naturalWidth/2]];
    const r = frames[index] || frames[0], scale = height / (image.stageBaseHeight || image.sakuraBaseHeight || frames[0][3]);
    const source = FRAME_SOURCE_SIZE[key], rx = source ? image.naturalWidth/source[0] : 1, ry = source ? image.naturalHeight/source[1] : 1;
    const [sx,sy,sw,sh] = image.sakuraNativeFrame || [r[0]*rx,r[1]*ry,r[2]*rx,r[3]*ry];
    return {sx,sy,sw,sh,dx:x+(r[0]-r[4])*scale,dy:y-(r[5] ?? r[3])*scale,dw:r[2]*scale,dh:r[3]*scale};
  }
  function drawFrame(c, image, key, index, x, y, height) {
    const box = frameBox(image,key,index,x,y,height);
    c.drawImage(image,box.sx,box.sy,box.sw,box.sh,box.dx,box.dy,box.dw,box.dh);
    return box;
  }
  function spriteUV(image,box) {
    return {...box,u:box.sx/image.naturalWidth,v:box.sy/image.naturalHeight,
      uw:box.sw/image.naturalWidth,vh:box.sh/image.naturalHeight};
  }
  let cv, ctx, dpr;
  let lightCv, lightCtx;
  const groundAtlases = new WeakMap();
  const SCENE_TILE = 512;
  // 手繪石徑不是 seamless：四個裁切共用相同的週期邊緣，避免直線、十字接縫。
  // 一張 1024 WebP 在首次出現時才建構一次 2x2 atlas，之後只做快取 canvas drawImage。
  function groundAtlasFor(image) {
    if (!image || image.naturalWidth !== 1024 || image.naturalHeight !== 1024) return null;
    if (groundAtlases.has(image)) return groundAtlases.get(image);
    const sourceCanvas = document.createElement("canvas");
    sourceCanvas.width = sourceCanvas.height = 1024;
    const sourceCtx = sourceCanvas.getContext("2d", {willReadFrequently:true});
    if (!sourceCtx?.getImageData || !sourceCtx?.drawImage) return null;
    sourceCtx.drawImage(image,0,0,1024,1024);
    const src = sourceCtx.getImageData(0,0,1024,1024).data;
    const base = new Uint8ClampedArray(SCENE_TILE*SCENE_TILE*4);
    for (let y=0;y<SCENE_TILE;y++) for (let x=0;x<SCENE_TILE;x++) {
      const from=((y+256)*1024+x+256)*4,to=(y*SCENE_TILE+x)*4;
      for(let c=0;c<4;c++)base[to+c]=src[from+c];
    }
    // 加寬共同週期邊緣的漸變；降低突然中斷的墨線與矩形接縫感。
    const GROUND_FEATHER = 120;
    const blendEnds=(a,b,t)=>{
      for(let c=0;c<3;c++){
        const va=base[a+c],vb=base[b+c],mean=(va+vb)/2;
        base[a+c]=va*(1-t)+mean*t;base[b+c]=vb*(1-t)+mean*t;
      }
    };
    for(let y=0;y<SCENE_TILE;y++)for(let x=0;x<GROUND_FEATHER;x++)
      blendEnds((y*SCENE_TILE+x)*4,(y*SCENE_TILE+511-x)*4,1-x/GROUND_FEATHER);
    for(let x=0;x<SCENE_TILE;x++)for(let y=0;y<GROUND_FEATHER;y++)
      blendEnds((y*SCENE_TILE+x)*4,((511-y)*SCENE_TILE+x)*4,1-y/GROUND_FEATHER);
    const atlas=document.createElement("canvas");
    atlas.width=atlas.height=1024;
    const atlasCtx=atlas.getContext("2d");
    if (!atlasCtx?.createImageData || !atlasCtx?.putImageData) return null;
    const result=atlasCtx.createImageData(1024,1024), out=result.data;
    for(let tile=0;tile<4;tile++) {
      const sx=(tile&1)*512,sy=(tile>>1)*512;
      for(let y=0;y<512;y++)for(let x=0;x<512;x++) {
        const si=((sy+y)*1024+sx+x)*4,bi=(y*512+x)*4;
        const oi=(((tile>>1)*512+y)*1024+(tile&1)*512+x)*4;
        let mix=Math.min(1,Math.min(x,511-x,y,511-y)/128);
        mix=mix*mix*(3-2*mix);
        for(let c=0;c<3;c++)out[oi+c]=base[bi+c]*(1-mix)+src[si+c]*mix;
        out[oi+3]=255;
      }
    }
    atlasCtx.putImageData(result,0,0);
    groundAtlases.set(image,atlas);
    return atlas;
  }
  function groundTileIndex(x,y) {
    let h=Math.imul(x,374761393)^Math.imul(y,668265263);
    h=Math.imul(h^(h>>>13),1274126177);
    return ((h^(h>>>16))>>>0)%4;
  }
  let terrainCv = null, terrainCtx = null, terrainState = null;
  let terrainRetryAt = 0, terrainAttempts = 0, terrainNeedsReplacement = false;
  const TERRAIN_RETRY_MS = 1000, TERRAIN_MAX_ATTEMPTS = 3;
  const surfaceCounts = {mainResets:0,lightResets:0,terrainResets:0,terrainPaints:0,terrainScrollCopies:0,
    mainLosses:0,mainRestores:0,lightLosses:0,lightRestores:0,terrainLosses:0,terrainRestores:0,terrainFallbacks:0};
  const hitSilhouettes = new WeakMap();
  function dropTerrainBacking() {
    const previous = terrainCv;
    terrainCv = terrainCtx = terrainState = null;
    terrainRetryAt = terrainAttempts = 0;
    terrainNeedsReplacement = false;
    if (previous) previous.width = previous.height = 1;
  }

  function releaseWorldBackings() {
    dropTerrainBacking();
    if (tideBank) tideBank.width = tideBank.height = 1;
    tideBank = tideBankSource = undefined;
    if (tideCrestMask) tideCrestMask.canvas.width = tideCrestMask.canvas.height = 1;
    tideCrestMask = undefined;
    for (const mask of crestMasks) if (mask?.ctx) {
      mask.ctx.canvas.width = mask.ctx.canvas.height = 1;
    }
    crestMasks.length = 0;
  }

  function deferTerrainRecovery(replace = false) {
    terrainCtx = null;
    terrainState = null;
    terrainNeedsReplacement = replace;
    terrainRetryAt = Date.now() + TERRAIN_RETRY_MS * 2 ** Math.min(terrainAttempts, TERRAIN_MAX_ATTEMPTS);
  }

  function watchTerrainContext(canvas) {
    canvas.addEventListener?.("contextlost", () => {
      if (canvas !== terrainCv) return;
      // Leave the event uncanceled so Canvas 2D can restore its backing store.
      deferTerrainRecovery(true);
      surfaceCounts.terrainLosses++;
    });
    canvas.addEventListener?.("contextrestored", () => {
      if (canvas !== terrainCv) return;
      terrainCtx = null;
      terrainState = null;
      terrainNeedsReplacement = false;
      terrainRetryAt = terrainAttempts = 0;
      surfaceCounts.terrainRestores++;
    });
  }

  function getTerrainContext() {
    if (terrainCtx?.isContextLost?.()) deferTerrainRecovery();
    if (terrainCtx) return terrainCtx;
    if (terrainRetryAt && Date.now() < terrainRetryAt) return null;
    terrainAttempts = Math.min(terrainAttempts + 1, TERRAIN_MAX_ATTEMPTS);
    if (!terrainCv || terrainNeedsReplacement || terrainAttempts >= TERRAIN_MAX_ATTEMPTS) {
      const previous = terrainCv;
      terrainCv = document.createElement("canvas");
      watchTerrainContext(terrainCv);
      terrainNeedsReplacement = false;
      if (previous) previous.width = previous.height = 1;
    }
    const next = terrainCv.getContext("2d");
    if (!next || next.isContextLost?.()) {
      deferTerrainRecovery();
      return null;
    }
    terrainCtx = next;
    return next;
  }

  function blitTerrain(target, x, y, width, height) {
    try {
      if (width === undefined) target.drawImage(terrainCv, x, y);
      else if (target !== ctx || !window.HD2D_A2?.sink?.ground(terrainCv,x,y,width,height,groundCacheBuilds))
        target.drawImage(terrainCv, x, y, width, height);
      return true;
    } catch (error) {
      if (error.name !== "InvalidStateError") throw error;
      deferTerrainRecovery(true);
      return false;
    }
  }

  // 鏡頭與打擊震動
  let camX = 0, camY = 0;
  let prevCamX = 0, prevCamY = 0;
  let shake = 0;
  let hitStop = 0;

  // 環境粒子：櫻花瓣、夜行幽火、落葉
  const SAKURA = [];
  const FIREFLIES = [];
  let dmgNumbers = [];
  // Bounded visual-only hit labels during high-density AoE fights.
  const MAX_DAMAGE_LABELS = 96;
  let slashArcs = [];
  let ghostTrails = [];

  function bounds() { return window.VIEWPORT?.bounds() || { left:0, top:0, right:W, bottom:H, width:W, height:H }; }
  function tiltK() { return window.VIEWPORT?.tiltScale?.() || 1; }
  function isBatchCStage12() {
    const st = currentStageId();
    return (st === "night-town" || st === "rain-port") &&
      window.DEV_MODE?.isBatchCCandidate?.(window.location, st) === true;
  }
  let c1OccludeScratch = null;
  function getC1OccludeScratch(w, h) {
    if (typeof document === "undefined" || !document.createElement) return null;
    if (!c1OccludeScratch) {
      const canvas = document.createElement("canvas");
      const g = canvas.getContext?.("2d");
      if (!g) return null;
      c1OccludeScratch = { canvas, g };
    }
    const pw = Math.max(1, Math.ceil(w)), ph = Math.max(1, Math.ceil(h));
    if (c1OccludeScratch.canvas.width < pw) c1OccludeScratch.canvas.width = pw;
    if (c1OccludeScratch.canvas.height < ph) c1OccludeScratch.canvas.height = ph;
    return c1OccludeScratch;
  }
  let groundCacheBuilds = 0;
  function depthMode() { return window.VIEWPORT?.depthMode?.() || "default"; }
  function sakuraDepthOn() {
    if (depthStageId !== "sakura-pass") return false;
    if ((tiltK() || 1) > 0.97) return false;
    return depthMode() !== "off";
  }
  function smooth01(t) {
    const x = clamp(t, 0, 1);
    return x * x * (3 - 2 * x);
  }
  // 2D 與非山道維持舊景深。山道 2.5D 預設就分近／中／遠；?depth= 只在 loopback 覆蓋。
  function sceneryDepth(worldY, viewerY) {
    const tilt = tiltK() || 1;
    if (viewerY == null || tilt > 0.97) return { scale: 1, blur: 0, grade: 0 };
    const distance = Math.max(0, viewerY - worldY);
    const legacy = () => {
      const focus = clamp((distance - 290) / 650, 0, 1) * clamp((1 - tilt) / 0.4, 0, 1);
      return { scale: 1, blur: focus * 2.25, grade: focus };
    };
    if (!sakuraDepthOn()) return legacy();
    const mode = depthMode();
    const reach = mode === "enhanced" ? 440 : 520;
    const t = smooth01(distance / reach) * clamp((1 - tilt) / 0.4, 0, 1);
    const blurMax = mode === "enhanced" ? 3.2 : 2.6;
    return { scale: 1, blur: t * t * blurMax, grade: t };
  }
  function worldBounds() { return window.VIEWPORT?.worldBounds?.() || bounds(); }
  function allowsMotion() {
    return motionAllowed;
  }
  const motionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  let motionAllowed = !motionQuery?.matches;
  const motionChanged = e => { motionAllowed = !e.matches; };
  if(motionQuery?.addEventListener)motionQuery.addEventListener('change',motionChanged);
  else motionQuery?.addListener?.(motionChanged);
  function resize() {
    const v = window.VIEWPORT?.get() || {width:W,height:H,offsetX:0,offsetY:0};
    const scale = v.scale || 1;
    const cssPixels = v.width * v.height * scale * scale;
    const budget = Math.min(window.innerWidth, window.innerHeight) < 600 ? SCENE_PIXELS_MOBILE : SCENE_PIXELS_DESKTOP;
    // Higher quality on desktops; bounded mobile backing store protects FPS.
    dpr = Math.min(window.devicePixelRatio || 1, 2, Math.max(0.45, Math.sqrt(budget / Math.max(1, cssPixels)))) *
      (window.YOKAI_PERF?.resolution?.() ?? 1);
    const width = Math.round(v.width * scale * dpr), height = Math.round(v.height * scale * dpr);
    if (cv.width !== width || cv.height !== height) {
      if (cv.width !== width) cv.width = width;
      if (cv.height !== height) cv.height = height;
      surfaceCounts.mainResets++;
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = window.PORT_PERF?.config?.smoothQuality || "medium";
    // 柔和遮罩以較低解析度繪製；合成時仍覆蓋相同的完整視口。
    const lightScale = scale * Math.min(1, Math.sqrt(LIGHT_PIXELS / cssPixels));
    const lightWidth = Math.round(v.width * lightScale), lightHeight = Math.round(v.height * lightScale);
    if (lightCv.width !== lightWidth || lightCv.height !== lightHeight) {
      if (lightCv.width !== lightWidth) lightCv.width = lightWidth;
      if (lightCv.height !== lightHeight) lightCv.height = lightHeight;
      surfaceCounts.lightResets++;
    }
    lightCtx.setTransform(lightScale, 0, 0, lightScale, v.offsetX * lightScale, v.offsetY * lightScale);
  }

  function init(canvas) {
    cv = canvas;
    // Context alpha is immutable after its first creation. The HD-2D world
    // is underneath this HUD canvas, including in the public opt-in mode.
    const transparentHUD = window.DEV_MODE?.isHd2dLab?.(window.location) === true ||
      window.DEV_MODE?.isPublicHD2D?.(window.location) === true;
    ctx = cv.getContext("2d", { alpha: transparentHUD });
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = W * dpr;
    cv.height = H * dpr;

    lightCv = document.createElement("canvas");
    lightCv.width = W;
    lightCv.height = H;
    lightCtx = lightCv.getContext("2d");
    document.addEventListener?.("visibilitychange", () => {
      if (document.hidden || !terrainCv) return;
      // Returning to the page invalidates painted pixels even when there was
      // no context event. Keep a healthy context and repaint its contents.
      terrainState = null;
      terrainRetryAt = terrainAttempts = 0;
    });
    cv.addEventListener?.("contextlost", () => { surfaceCounts.mainLosses++; });
    cv.addEventListener?.("contextrestored", () => {
      surfaceCounts.mainRestores++;
      invalidateGroundCache();
      resize();
    });
    lightCv.addEventListener?.("contextlost", () => { surfaceCounts.lightLosses++; });
    lightCv.addEventListener?.("contextrestored", () => { surfaceCounts.lightRestores++; resize(); });
    resize();
    const area = bounds();

    // 初始化飄落櫻花雨 (50 片)；分層次景深 (遠景 0.65x、中景 1.0x、前景 1.45x)
    for (let i = 0; i < 50; i++) {
      const depth = i < 14 ? 0.65 : i < 38 ? 1.0 : 1.45;
      const baseSize = 5 + Math.random() * 6;
      SAKURA.push({
        x: area.left + Math.random() * area.width,
        y: area.top + Math.random() * area.height,
        vx: (35 + Math.random() * 45) * (depth === 1.45 ? 1.25 : depth === 0.65 ? 0.8 : 1.0),
        vy: (25 + Math.random() * 35) * (depth === 1.45 ? 1.25 : depth === 0.65 ? 0.8 : 1.0),
        size: baseSize * (depth === 1.45 ? 1.75 : depth === 0.65 ? 0.75 : 1.0),
        rot: Math.random() * 6.28,
        vRot: (Math.random() - 0.5) * 3,
        alpha: (0.55 + Math.random() * 0.4) * (depth === 1.45 ? 0.85 : depth === 0.65 ? 0.45 : 1.0),
        depth
      });
    }

    // 初始化夜行螢火蟲 / 靈氣游光 (30 隻)
    for (let i = 0; i < 30; i++) {
      FIREFLIES.push({
        x: area.left + Math.random() * area.width,
        y: area.top + Math.random() * area.height,
        phase: Math.random() * 6.28,
        speed: 10 + Math.random() * 15
      });
    }
  }


  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

  function triggerHitStop(duration = 0.04) {
    if (allowsMotion()) hitStop = Math.max(hitStop, Math.min(0.06, Math.max(0, duration)));
  }

  function triggerShake(intensity = 8) {
    if (allowsMotion()) shake = Math.max(shake, intensity);
  }

  function clearShake() {
    shake = 0;
    hitStop = 0;
  }

  function spawnDamageNumber(val, x, y, isCrit = false, color = null, boss = false) {
    if (dmgNumbers.length >= MAX_DAMAGE_LABELS) {
      if (!isCrit && !boss && typeof val === "number") return;
      dmgNumbers.shift(); // retain crit/status feedback, discard oldest text
    }
    dmgNumbers.push({
      val: typeof val === 'number' ? Math.round(val * 10) / 10 : String(val),
      x: x + (Math.random() - 0.5) * 22,
      y: y - 12,
      vy: -120 - Math.random() * 50,
      vx: (Math.random() - 0.5) * 45,
      life: 0.75,
      maxLife: 0.75,
      scale: isCrit ? 1.5 : 1.0,
      isCrit,
      boss,
      color: color || (isCrit ? "#ffd152" : "#ffffff")
    });
  }

  function addGhostTrail(img, x, y, flipX, scale, alpha = 0.4, key = "player", height = 114) {
    ghostTrails.push({ img, x, y, flipX, scale, key, height, life: 0.22, maxLife: 0.22, alpha });
  }

  // tier 1–3 對應妖刀斬 Lv1–2／Lv3–4／Lv5：刀芒厚度、亮度與火星數量逐級加強。
  function addSlashArc(x, y, radius, angle, spread = 2.2, tier = 3, flipY = false) {
    slashArcs.push({ x, y, radius, angle, spread, tier, flipY, life: 0.2, maxLife: 0.2 });
  }

  function updateEffects(dt) {
    const stopped = allowsMotion() && hitStop > 0;
    hitStop = Math.max(0, hitStop - dt);

    shake = Math.max(0, shake - 32 * dt);

    const area = bounds();
    const camDx = camX - prevCamX, camDy = camY - prevCamY;
    prevCamX = camX; prevCamY = camY;

    for (let i = 0; i < SAKURA.length; i++) {
      const p = SAKURA[i];
      if (allowsMotion()) {
        const depthGain = sakuraDepthOn() ? (depthMode() === "enhanced" ? 2.2 : 1.75) : 1;
        if (sakuraPetalBoost) {
          const speed = 0.82 + (i % 7) * 0.16;
          const spin = 0.7 + (i % 5) * 0.32;
          p.x += p.vx * dt * speed - camDx * ((p.depth || 1) - 1) * depthGain;
          p.y += p.vy * dt * speed - camDy * ((p.depth || 1) - 1) * depthGain;
          p.rot += p.vRot * dt * spin;
        } else {
          p.x += p.vx * dt - camDx * ((p.depth || 1) - 1) * depthGain;
          p.y += p.vy * dt - camDy * ((p.depth || 1) - 1) * depthGain;
          p.rot += p.vRot * dt;
        }
      }
      if (p.x > area.right + 40) p.x = area.left - 40;
      else if (p.x < area.left - 40) p.x = area.right + 40;
      if (p.y > area.bottom + 40) p.y = area.top - 40;
      else if (p.y < area.top - 40) p.y = area.bottom + 40;
    }

    const k = tiltK();
    let activeDamage = 0;
    for (const d of dmgNumbers) {
      d.x += d.vx * dt;
      d.y += d.vy / k * dt;
      d.vy += 220 * dt;
      d.life -= dt;
      if (d.life > 0) dmgNumbers[activeDamage++] = d;
    }
    dmgNumbers.length = activeDamage;

    let activeGhosts = 0;
    for (let i = 0; i < ghostTrails.length; i++) {
      const g = ghostTrails[i];
      g.life -= dt;
      if (g.life > 0) ghostTrails[activeGhosts++] = g;
    }
    ghostTrails.length = activeGhosts;

    let activeArcs = 0;
    for (let i = 0; i < slashArcs.length; i++) {
      const s = slashArcs[i];
      s.life -= dt;
      if (s.life > 0) slashArcs[activeArcs++] = s;
    }
    slashArcs.length = activeArcs;

    return stopped;
  }

  const styledSceneryCache = new WeakMap();
  function bakedStyledScenery(image, baseFilter) {
    if (typeof document === "undefined" || !document.createElement) return null;
    if (!image?.naturalWidth || !image?.naturalHeight) return null;
    let byFilter = styledSceneryCache.get(image);
    if (!byFilter) { byFilter = new Map(); styledSceneryCache.set(image, byFilter); }
    if (byFilter.has(baseFilter)) return byFilter.get(baseFilter);
    const tile = document.createElement("canvas");
    tile.width = image.naturalWidth;
    tile.height = image.naturalHeight;
    const g = tile.getContext("2d");
    if (!g || !("filter" in Object.getPrototypeOf(g))) {
      byFilter.set(baseFilter, null);
      return null;
    }
    g.filter = baseFilter;
    g.drawImage(image, 0, 0);
    byFilter.set(baseFilter, tile);
    return tile;
  }

  function drawStyledSceneryImage(c,image,x,y,w,h,alpha=1,kind="scenery",depthBlur=0,sourceRect=null) {
    if(!image || !image.naturalWidth)return false;
    c.save();
    c.globalAlpha *= alpha;
    const baseFilter = kind === "sakura" ? "saturate(78%) contrast(101%) brightness(92%)" :
      kind === "house_tavern" || kind === "house_shrine" ? "saturate(86%) contrast(101%) sepia(2%) brightness(91%)" :
      "saturate(88%) contrast(102%) sepia(2%) brightness(94%)";
    let drawSource = image;
    // Only distant architectural sprites receive gentle atmospheric DOF.
    // Ground silhouettes, house nameplates, quiz labels and HUD stay crisp.
    if (depthBlur > 0.05) {
      // Quantize blur to 0.25px steps so WebKit doesn't recompile filter shaders per frame.
      const qBlur = Math.round(depthBlur * 4) / 4;
      const depth = Math.min(1, qBlur / 2.25);
      c.filter = `${baseFilter} saturate(${Math.round(100-depth*27)}%) contrast(${Math.round(100-depth*17)}%) brightness(${Math.round(100+depth*7)}%) blur(${qBlur.toFixed(2)}px)`;
    } else {
      const baked = bakedStyledScenery(image, baseFilter);
      if (baked) drawSource = baked;
      else c.filter = baseFilter;
    }
    c.shadowColor = "rgba(18, 15, 18, 0.28)";
    c.shadowBlur = 0;
    c.shadowOffsetX = 1;
    c.shadowOffsetY = 1;
    if (sourceRect) {
      c.drawImage(drawSource, sourceRect.sx, sourceRect.sy, sourceRect.sw, sourceRect.sh, x, y, w, h);
    } else {
      c.drawImage(drawSource, x, y, w, h);
    }
    c.restore();
    return true;
  }

  function drawScenerySprite(image,x,y,w,h,alpha=1) {
    if (currentStageId() === "rain-port" && (
      image === window.ART?.prop_lantern ||
      image === window.ART?.prop_port_lighthouse ||
      image === window.PORT_ART?.beacon ||
      image === window.ART?.stone_lantern ||
      image === window.PORT_ART?.stone_lantern
    )) return false;
    return drawStyledSceneryImage(ctx,image,x,y,w,h,alpha);
  }

  // Visual woodland outside the existing 900..1800 mountain walls. Global rows
  // keep the same trees on return; the physical world and delivery pads stay put.
  function sakuraForestActors(view, cam = { x: camX, y: camY }) {
    if (currentStageId() !== "sakura-pass") return [];
    if (!window.SAKURA_ART?.forestLeft?.naturalWidth || !window.SAKURA_ART?.forestRight?.naturalWidth) return [];
    const spacing = window.VIEWPORT?.spacingScaleY?.() || 1, pitch = 210 * spacing;
    const roles = ["forestLeft", "forestRight", "forestSpreading", "forestSlender"];
    // Independent world-cell channels, including negative rows; never frame RNG.
    const unit = (col, row, salt) => {
      let h = Math.imul(col, 374761393) ^ Math.imul(row, 668265263) ^ Math.imul(salt, 1442695041);
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    };
    const canopyHeight = Math.max(...roles.map(role => {
      const img = window.SAKURA_ART?.[role], rect = img?.sakuraSourceRect;
      return rect ? rect.sh / rect.sw : img?.naturalWidth ? img.naturalHeight / img.naturalWidth : 1;
    })) * 490;
    const left = cam.x + view.left, right = cam.x + view.right;
    const top = cam.y + view.top, bottom = cam.y + view.bottom;
    const actors = [];
    for (let side = 0; side < 2; side++) {
      const edge = side ? 1905 : 795, sign = side ? 1 : -1;
      const columns = Math.max(1, Math.ceil(((side ? right - edge : edge - left) + 320) / 230) + 1);
      for (let col = 0; col < columns; col++) {
        // A foreground crown can enter the screen while its roots are below it.
        for (let row = Math.floor((top - pitch) / pitch); row <= Math.ceil((bottom + canopyHeight / tiltK() + pitch) / pitch); row++) {
          const cell = col + side * 101;
          const width = 350 + unit(cell, row, 1) * 140;
          const rawX = edge + sign * col * 230 + (unit(cell, row, 2) - .5) * 150;
          // Leave doorways/answer pads clear of the inward-most crown edge.
          const x = side ? Math.max(1660 + width / 2, rawX) : Math.min(1040 - width / 2, rawX);
          if (x + 270 < left || x - 270 > right) continue;
          const y = (row + (unit(cell, row, 3) - .5) * .84) * pitch;
          const picked = roles[Math.floor(unit(cell, row, 4) * roles.length)];
          const role = window.SAKURA_ART?.[picked]?.naturalWidth ? picked : side ? "forestRight" : "forestLeft";
          actors.push({ forest: { x, y, role, width, flip: unit(cell, row, 5) < .5,
            lean: (unit(cell, row, 6) - .5) * .07 }, y });
        }
      }
    }
    return actors;
  }

  // Scenery uses one continuous actor path at EVERY angle (including 2D).
  // Contact shadows are painted on the floor before the upright sprites.
  function drawDecorActor(actor, viewerY = null, answerPads = null) {
    const chunk = actor.torii, tree = actor.tree;
    const tilt = tiltK() || 1;
    const tiltFactor = clamp((1 - tilt) / 0.4, 0, 1);
    const atmosphericDepth = y => viewerY == null ? 0 :
      clamp((viewerY-y-290)/650,0,1)*tiltFactor*1.65;
    if (actor.forest) {
      const tree = actor.forest, img = window.SAKURA_ART?.[tree.role];
      if (!img?.naturalWidth) return;
      const rect = img.sakuraSourceRect;
      const w = tree.width, h = w * (rect ? rect.sh / rect.sw : img.naturalHeight / img.naturalWidth);
      if(coversAnswerPads(answerPads,tree.x,tree.y,w+Math.abs(Math.sin(tree.lean||0))*h*2,h,0))return;
      window.VIEWPORT.upright(ctx, tree.x, tree.y, () => {
        ctx.save();ctx.translate(tree.x, tree.y);
        if (tree.flip) ctx.scale(-1, 1);
        ctx.rotate(tree.lean || 0);
        drawStyledSceneryImage(ctx, img, -w / 2, -h, w, h, 1, "forest", 0, rect);
        ctx.restore();
      });
    } else if (chunk) {
      const img=window.ART?.prop_torii;
      if (!img?.naturalWidth) return;
      const cx=chunk.x+chunk.w/2,cy=chunk.y+chunk.h/2,tw=150;
      // 神社鳥居屬直立硬體，不因距離或 2.5D tilt 拉高／壓扁。
      const th=Math.round(tw*(img.naturalHeight/img.naturalWidth));
      if(coversAnswerPads(answerPads,cx,cy+36,tw,th,0))return;
      // Gate feet touch at cx±50, cy+36: use restrained contact shadows,
      // not the old huge 90×24 oval (which looked detached in overhead view).
      ctx.save();
      ctx.fillStyle="rgba(16,14,17,0.28)";
      for(const dx of [-50,50]){
        ctx.beginPath();ctx.ellipse(cx+dx,cy+38,23,8,0,0,6.28);ctx.fill();
      }
      ctx.restore();
      window.VIEWPORT.upright(ctx,cx,cy+36,()=>{
        drawStyledSceneryImage(ctx,img,cx-tw/2,cy-th+36,tw,th,1,"torii",
          atmosphericDepth(cy));
      });
    } else if (tree) {
      const img=window.ART?.prop_sakura;
      if (!img?.naturalWidth) return;
      const factor=[.92,1,1.08][groundTileIndex(Math.floor(tree.x),Math.floor(tree.y))%3];
      const sw=114*factor;
      const depthFactor = viewerY == null ? 1 : (1 + tiltFactor * (0.08 - clamp((viewerY - tree.y) / 700, -0.3, 0.6) * 0.18));
      const sh=Math.round(sw*(img.naturalHeight/img.naturalWidth)*depthFactor);
      if(coversAnswerPads(answerPads,tree.x,tree.y,sw,sh,0))return;
      ctx.save();ctx.fillStyle="rgba(0,0,0,0.28)";
      ctx.beginPath();ctx.ellipse(tree.x,tree.y-4,28,10,0,0,6.28);ctx.fill();
      ctx.restore();
      window.VIEWPORT.upright(ctx,tree.x,tree.y,()=>{
        drawStyledSceneryImage(ctx,img,tree.x-sw/2,tree.y-sh,sw,sh,.89,"sakura",
          atmosphericDepth(tree.y));
      });
    } else if (actor.ancient) {
      const img = window.SAKURA_ART?.ancientSakura;
      const tree = actor.ancient;
      if (!img?.naturalWidth) return;
      const bw = 156;
      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.beginPath();
      ctx.ellipse(tree.x, tree.y, 34, 12, 0, 0, 6.28);
      ctx.fill();
      ctx.restore();
      const depth = sceneryDepth(tree.y, viewerY);
      const dw = bw * depth.scale;
      const rect = img.sakuraSourceRect;
      const dh = dw * (rect ? rect.sh / rect.sw : img.naturalHeight / img.naturalWidth);
      const scaledTop = tree.y - dh;
      if(coversAnswerPads(answerPads,tree.x,tree.y,dw,dh,0))return;
      window.VIEWPORT.upright(ctx, tree.x, tree.y, () => {
        drawStyledSceneryImage(ctx, img, tree.x - dw / 2, scaledTop, dw, dh, 1, "ancient-sakura",
          depth.blur, img.sakuraSourceRect);
      });
    }
  }
  // 鳥居與櫻樹跟底圖一起快取。
  // Paint only this world-space region: leave cached overlapping pixels unchanged.
  // 相鄰磚共用整數像素邊，不重疊、不留縫，也不把邊緣像素拉寬來假裝無縫。
  function tileImage(c, imgOrPick, left, top, right, bottom, scale = 1) {
    const pick = typeof imgOrPick === "function" ? imgOrPick : () => imgOrPick;
    const sample = pick(0, 0);
    // Accept both Image and offscreen Canvas (night-town's seam-locked atlas).
    const sw = sample?.naturalWidth || sample?.width;
    const sh = sample?.naturalHeight || sample?.height;
    if (!sw || !sh || right - left < 1 || bottom - top < 1) return;
    const tw = sw * scale, th = sh * scale;
    const xform = c.getTransform?.() || { a: 1, d: 1, e: 0, f: 0 };
    const sx = xform.a || 1, sy = xform.d || 1;
    const e = xform.e || 0, f = xform.f || 0;
    const x0 = Math.floor(left / tw), x1 = Math.ceil(right / tw);
    const y0 = Math.floor(top / th), y1 = Math.ceil(bottom / th);
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.imageSmoothingEnabled = false;
    for (let ty = y0; ty < y1; ty++) for (let tx = x0; tx < x1; tx++) {
      const img = pick(tx, ty);
      const imgW = img?.naturalWidth || img?.width;
      const imgH = img?.naturalHeight || img?.height;
      if (!imgW || !imgH) continue;
      const dx0 = Math.round(tx * tw * sx + e);
      const dy0 = Math.round(ty * th * sy + f);
      const dx1 = Math.round((tx + 1) * tw * sx + e);
      const dy1 = Math.round((ty + 1) * th * sy + f);
      if (dx1 > dx0 && dy1 > dy0) {
        c.drawImage(img, 0, 0, imgW, imgH, dx0, dy0, dx1 - dx0, dy1 - dy0);
        if (img && img.__s2KitId) kitNoteDraw(img.__s2KitId);   // counted only on a REAL paint
      }
    }
    c.restore();
  }
  // A single illustrated dirt texture fills Stage3; all stone steps are independent
  // transparent image decals, laid out in world coordinates (no geometric VFX art).
  const SAKURA_PATH_ROLES = Object.freeze([
    "stoneStraight", "stoneLeft", "stoneRight", "stoneBroken"
  ]);
  function paintSakuraPathDecals(c, left, top, right, bottom) {
    const arts = window.SAKURA_ART || {};
    if (!SAKURA_PATH_ROLES.some(role => arts[role]?.naturalWidth)) return;
    const spacing = window.VIEWPORT?.spacingScaleY?.() || 1;
    // These are full 1024x1536 single-file paths, not 512px stone clusters.
    // Repeat ONE column of long segments; short 174px spacing stacked whole
    // strips on top of each other and would turn them into a broad stone floor.
    const spanY = 620 * spacing;
    const y0 = Math.floor((top - 700 * spacing) / spanY), y1 = Math.ceil(bottom / spanY);
    for (let row = y0; row <= y1; row++) {
      const role = SAKURA_PATH_ROLES[((row % SAKURA_PATH_ROLES.length) + SAKURA_PATH_ROLES.length) % SAKURA_PATH_ROLES.length];
      const img = arts[role]?.naturalWidth ? arts[role]
        : SAKURA_PATH_ROLES.map(k => arts[k]).find(a => a?.naturalWidth);
      if (!img) continue;
      const y = row * spanY;
      const x = window.WORLD.sakuraPathCenter(y + spanY / 2, spacing);
      const width = 440;
      const height = width * img.naturalHeight / img.naturalWidth * spacing;
      c.drawImage(img, x - width / 2, y, width, height);
    }
  }
  // S2 Production Art tile pickers (for rain-port when s2artprod=1)
  // Priority: new Nano images > manifest usable_runtime_tiles > legacy PORT_ART
  function s2StoneTilePick() {
    // Priority 1: New Nano stone (2048x2048, will be tiled at 512)
    // Use only AGY's 512px edge-locked candidate, not raw 2048px concept-sized output.
    // Priority 2: Manifest usable_runtime_tiles
    const tiles = window.getS2StoneTiles?.();
    if (!tiles?.length) return null;
    const baseTile = tiles.find(t => (t.id === "g_stone_01" || t.id === "tile_stone_canonical" || t.id === "tile_stone_base") && t._loaded && t._img?.naturalWidth);
    if (baseTile) return () => baseTile._img;
    return null;
  }
  function s2WoodTilePick() {
    // Raw Nano wood is retained as evidence, never tiled directly.
    const tiles = window.getS2WoodTiles?.();
    if (!tiles?.length) return null;
    const baseTile = tiles.find(t => (t.id === "g_wood_01" || t.id === "tile_wood_dock_canonical" || t.id === "tile_wood_dock_base") && t._loaded && t._img?.naturalWidth);
    if (baseTile) return () => baseTile._img;
    return null;
  }
  function s2TransitionHPick() {
    // Use true postprocessed shoreline transition only.
    const tiles = window.getS2TransitionsH?.();
    if (!tiles?.length) return null;
    // Actual published manifest names the approved shoreline seam t_stone_wood_v01.
    const approved = tiles.find(t => (t.id === "t_stone_wood_v01" ||
      (t.id === "tile_trans_stone_wood_h_canonical" && t.provenance_type === "NANO_SOURCE"))
      && t._loaded && t._img?.naturalWidth);
    if (approved) return () => approved._img;
    const refined = tiles.find(t => t.id === "tile_trans_stone_wood_h_refined" && t._loaded && t._img?.naturalWidth);
    if (refined) return () => refined._img;
    return null;
  }
  function s2TransitionVPick() {
    // Use true postprocessed canal transition only.
    const tiles = window.getS2TransitionsV?.();
    if (!tiles?.length) return null;
    const refined = tiles.find(t => t.id === "tile_trans_stone_wood_v_canonical" && t.provenance_type === "NANO_SOURCE" && t._loaded && t._img?.naturalWidth);
    if (refined) return () => refined._img;
    return null;
  }
  // ---------------------------------------------------------------------
  // S2 ground kit (DEV gate only: dev=1 & stage=rain-port & s2ground=kit)
  // The 4 stone / 3 wood candidates are mixed deterministically per WORLD TILE CELL,
  // so the same world point always shows the same candidate (no per-frame change, no
  // flicker across the terrain cache or left/right movement).
  // ---------------------------------------------------------------------
  const S2_GROUND_KIT_TILE_WORLD = 512;   // one kit candidate covers 512 world px
  function s2GroundKitEnabled() {
    return typeof window.isS2GroundKitEnabled === "function"
      ? !!window.isS2GroundKitEnabled()
      : !!window.S2_GROUND_KIT_ENABLED;
  }
  function kitHash2(x, y, salt) {
    let h = (Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(salt | 0, 0x9e3779b1)) >>> 0;
    h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b) >>> 0; h ^= h >>> 13;
    return h >>> 0;
  }
  // Real paint-call counter for the kit candidates. It is incremented ONLY right after a
  // successful c.drawImage of a kit image (the image carries __s2KitId). A pick or the
  // size sample inside tileImage() is NOT a paint and must never be counted.
  const S2_GROUND_KIT_DRAW_COUNTS = new Map();
  function kitNoteDraw(id) {
    if (!id) return;
    S2_GROUND_KIT_DRAW_COUNTS.set(id, (S2_GROUND_KIT_DRAW_COUNTS.get(id) || 0) + 1);
  }
  // Returns a tileImage-compatible picker(tx, ty) -> Image, or null when the kit is not usable.
  // The picker only SELECTS; the draw counter lives at the draw site.
  function s2KitVariantPick(list, salt) {
    const usable = (list || []).filter(t => t && t._loaded && t._img && t._img.naturalWidth);
    if (!usable.length) return null;
    return (tx, ty) => usable[kitHash2(tx, ty, salt) % usable.length]._img;
  }
  function s2KitScale() {
    const kit = window.getS2GroundKit?.();
    const img = kit?.stone?.[0]?._img || kit?.wood?.[0]?._img;
    const nat = img?.naturalWidth || 1254;
    return S2_GROUND_KIT_TILE_WORLD / nat;
  }
  // Dev-only readable evidence. NOTE the two lists are different things:
  //   loadedSources = decoded/available candidates (+ their placement decision)
  //   drawnSources  = candidates that were really painted (paint-call counter)
  // A loaded candidate with no legal placement stays in loadedSources only.
  function s2GroundKitDrawEvidence() {
    const kit = window.getS2GroundKit?.();
    const loaded = [];
    const drawn = [];
    const push = (t, group, role) => {
      if (!t || !t._loaded) return;
      const placement = window.S2_GROUND_KIT_PLACEMENT?.[t.id]?.state || null;
      loaded.push({
        id: t.id, group, role: role || null, placement,
        src: t._img?.currentSrc || t._img?.src || t.url,
        w: t.naturalWidth, h: t.naturalHeight
      });
      const count = S2_GROUND_KIT_DRAW_COUNTS.get(t.id) || 0;
      if (count > 0) drawn.push({ id: t.id, group, role: role || null, placement, drawCallCount: count, src: t._img?.currentSrc || t._img?.src || t.url });
    };
    if (kit) {
      for (const t of kit.stone || []) push(t, 'stone');
      for (const t of kit.wood || []) push(t, 'wood');
      for (const role of ['horizontal', 'diagonal', 'vertical']) push(kit.transitions?.[role], 'transition', role);
    }
    return {
      enabled: s2GroundKitEnabled(),
      loaded: !!kit,
      scale: s2KitScale(),
      loadedSources: loaded,
      drawnSources: drawn,
      notDrawn: loaded.filter(l => !drawn.some(d => d.id === l.id)).map(l => ({ id: l.id, placement: l.placement }))
    };
  }
  function invalidateGroundCache() {
    if (terrainState) { terrainState = null; groundCacheBuilds += 1; }
  }
  function resetS2GroundKitDrawCounts() { S2_GROUND_KIT_DRAW_COUNTS.clear(); }

  function portGroundPick(kind) {
    return () => {
      const art = window.PORT_ART || {};
      const surfaceCand = typeof window.isPortSurfaceCandidateEnabled === "function"
        ? window.isPortSurfaceCandidateEnabled()
        : !!window.PORT_SURFACE_CANDIDATE_ENABLED;
      const s2Enabled = typeof window.isS2ArtProdEnabled === "function" ? window.isS2ArtProdEnabled() : !!window.S2_ART_PROD_ENABLED;
      if (kind === "wood") {
        if (s2Enabled) {
          const woodPick = s2WoodTilePick();
          if (woodPick) return woodPick();
        }
        if (s2Enabled) return null; // Approved S2 image still loading: never flash legacy wood.
        if (art.woodVar1?.naturalWidth) return art.woodVar1;
        return art.dock?.naturalWidth ? art.dock : null;
      }
      if (s2Enabled) {
        const stonePick = s2StoneTilePick();
        if (stonePick) return stonePick();
      }
      if (surfaceCand && art.stoneV3?.naturalWidth) {
        return art.stoneV3;
      }
      if (s2Enabled) return null; // Approved S2 image still loading: never flash legacy stone.
      if (art.stoneVar1?.naturalWidth) return art.stoneVar1;
      return art.stone?.naturalWidth ? art.stone : null;
    };
  }
  window.portGroundPick = portGroundPick;
  function paintPortShore(c, chunk, region) {
    const bandTop = chunk.y + chunk.h - 256;
    const left = Math.max(region.left, chunk.x);
    const right = Math.min(region.left + region.width, chunk.x + chunk.w);
    const top = Math.max(region.top, bandTop);
    const bottom = Math.min(region.top + region.height, chunk.y + chunk.h);
    if (right - left < 1 || bottom - top < 1) return;
    const wood = portGroundPick("wood")();
    if (!wood?.naturalWidth) return;
    c.save();
    c.beginPath(); c.rect(left, top, right - left, bottom - top); c.clip();
    tileImage(c, wood, left, top, right, bottom);
    c.restore();
  }
  // 核准 v2 列 0–252 對得上 stoneVar1。混合帶 253–324，冷暖色在列 271 交叉。
  // 只貼這 72 列，列 271 放在縫上。縫 B 繞縫垂直翻轉。缺圖就留硬界。
  const PORT_V2_ROLE = "stoneWoodV2";
  const PORT_SEAM_SY = 253;
  const PORT_SEAM_SH = 72;
  const PORT_SEAM_CENTER = 271;
  function paintPortTransitionSeam(c, img, chunk, region, seamY, flipped) {
    const isCandidate = (img === window.PORT_ART?.stoneWoodTransition);
    const seamSy = isCandidate ? 80 : PORT_SEAM_SY;
    const seamSh = isCandidate ? 340 : PORT_SEAM_SH;
    const seamCenter = isCandidate ? 256 : PORT_SEAM_CENTER;

    const north = seamCenter - seamSy;
    const south = seamSy + seamSh - seamCenter;
    const bandTop = flipped ? seamY - south : seamY - north;
    const bandBottom = flipped ? seamY + north : seamY + south;
    const left = Math.max(region.left, chunk.x);
    const right = Math.min(region.left + region.width, chunk.x + chunk.w);
    const top = Math.max(region.top, bandTop);
    const bottom = Math.min(region.top + region.height, bandBottom);
    if (right - left < 1 || bottom - top < 1 || img.naturalHeight < seamSy + seamSh) return;
    c.save();
    c.beginPath();
    c.rect(left, top, right - left, bottom - top);
    c.clip();
    const xform = c.getTransform?.() || { a: 1, d: 1, e: 0, f: 0 };
    const sx = xform.a || 1, sy = xform.d || 1;
    const e = xform.e || 0, f = xform.f || 0;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.imageSmoothingEnabled = false;
    if (flipped) {
      const seamDev = seamY * sy + f;
      c.translate(0, seamDev);
      c.scale(1, -1);
      c.translate(0, -seamDev);
    }
    const destTop = seamY - north;
    const destBottom = seamY + south;
    const tw = img.naturalWidth;
    const x0 = Math.floor(left / tw), x1 = Math.ceil(right / tw);
    for (let tx = x0; tx < x1; tx++) {
      const dx0 = Math.round(tx * tw * sx + e);
      const dx1 = Math.round((tx + 1) * tw * sx + e);
      const dy0 = Math.round(destTop * sy + f);
      const dy1 = Math.round(destBottom * sy + f);
      if (dx1 > dx0 && dy1 > dy0) c.drawImage(img, 0, seamSy, tw, seamSh, dx0, dy0, dx1 - dx0, dy1 - dy0);
    }
    c.restore();
  }
  function paintPortTransitionSeams(c, chunks, region) {
    if (window.isS2ArtProdEnabled?.()) return; // B15: never mix old seams into approved ground.
    const img = window.PORT_ART?.[PORT_V2_ROLE];
    if (!img?.naturalWidth || !img?.naturalHeight) return;
    const pad = PORT_SEAM_SH;
    for (const chunk of chunks) {
      if (!chunk.decor?.port?.shore) continue;
      if (chunk.x >= region.left + region.width || chunk.x + chunk.w <= region.left) continue;
      if (chunk.y - pad >= region.top + region.height || chunk.y + chunk.h + pad <= region.top) continue;
      paintPortTransitionSeam(c, img, chunk, region, chunk.y + chunk.h - 256, false);
      paintPortTransitionSeam(c, img, chunk, region, chunk.y + chunk.h, true);
    }
  }

  function getPortBounds(chunks) {
    if (Array.isArray(chunks)) {
      const boundedChunk = chunks.find(c => c?.decor?.port?.bounds && typeof c.decor.port.bounds.minY === "number" && typeof c.decor.port.bounds.maxY === "number");
      if (boundedChunk) return boundedChunk.decor.port.bounds;
    }
    if (typeof window !== "undefined" && window.WORLD_STATE?.bounds && typeof window.WORLD_STATE.bounds.minY === "number" && typeof window.WORLD_STATE.bounds.maxY === "number") {
      return window.WORLD_STATE.bounds;
    }
    return null;
  }

  // ---------------------------------------------------------------------
  // Coast backdrop (impassable north / south bands of the rain port).
  // One real sea texture tiles the whole band on BOTH axes, world-anchored, so a band
  // taller than the texture and negative world coordinates stay fully covered
  // (no black strip, no stretching, no fake geometric sea).
  // ---------------------------------------------------------------------
  const S2_COAST_DRAWS = new Map();
  function coastNoteDraw(img) {
    if (!img) return;
    const key = img.currentSrc || img.src || "coast";
    S2_COAST_DRAWS.set(key, (S2_COAST_DRAWS.get(key) || 0) + 1);
  }
  function paintCoastSeaBand(c, img, left, top, right, bottom) {
    if (!img?.naturalWidth || right - left < 1 || bottom - top < 1) return false;
    const w = img.naturalWidth, h = img.naturalHeight;
    const x0 = Math.floor(left / w), x1 = Math.ceil(right / w);
    const y0 = Math.floor(top / h), y1 = Math.ceil(bottom / h);
    for (let ty = y0; ty < y1; ty++) {
      for (let tx = x0; tx < x1; tx++) {
        c.drawImage(img, tx * w, ty * h, w, h);
        coastNoteDraw(img);
      }
    }
    return true;
  }
  function s2CoastArt() {
    const kitOn = s2GroundKitEnabled();
    const art = window.PORT_ART || {};
    return {
      kitOn,
      // Kit gate prefers its own real sea tile; the legacy candidate sea stays the fallback.
      sea: (kitOn && art.coastSea?.naturalWidth) ? art.coastSea : (art.harborSea || null),
      // Bright RGBA rock with wave foam (kit only). The legacy north cliff is a near-black
      // silhouette and is never used as a kit backdrop.
      rock: (kitOn && art.coastCliff?.naturalWidth) ? art.coastCliff : null,
      legacyCliff: art.northCliff || null
    };
  }
  function s2CoastDrawEvidence() {
    const art = s2CoastArt();
    return {
      enabled: !!art.kitOn,
      sea: art.sea ? { src: art.sea.currentSrc || art.sea.src, w: art.sea.naturalWidth, h: art.sea.naturalHeight } : null,
      rock: art.rock ? { src: art.rock.currentSrc || art.rock.src, w: art.rock.naturalWidth, h: art.rock.naturalHeight } : null,
      draws: [...S2_COAST_DRAWS.entries()].map(([src, count]) => ({ src, count }))
    };
  }

  // The approved port tiles are painted, not truly periodic. Keep the original
  // image untouched and cache a world-periodic copy ONLY for HD-2D. The paired
  // edge pixels converge to the same color; the interior is never resampled.
  const portSeamTiles=new WeakMap();
  function portSeamTile(image, horizontalOnly=false, edgeFraction=.085) {
    if(!image?.naturalWidth || !image.naturalHeight)return image;
    let variants=portSeamTiles.get(image);
    if(!variants){variants=new Map();portSeamTiles.set(image,variants);}
    const key=horizontalOnly+':'+edgeFraction;
    if(variants.has(key))return variants.get(key);
    const w=image.naturalWidth,h=image.naturalHeight,canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    const c=canvas.getContext('2d',{willReadFrequently:true});
    if(!c?.getImageData||!c?.putImageData)return image;
    c.drawImage(image,0,0);
    const pixels=c.getImageData(0,0,w,h),data=pixels.data;
    const blend=(a,b,t)=>{
      t=t*t*(3-2*t)*.5;
      for(let k=0;k<3;k++){
        const av=data[a+k],bv=data[b+k];
        data[a+k]=Math.round(av+(bv-av)*t);
        data[b+k]=Math.round(bv+(av-bv)*t);
      }
    };
    const fx=Math.max(1,Math.min(Math.round(w*edgeFraction),128,Math.floor(w/2)));
    const fy=Math.max(1,Math.min(Math.round(h*edgeFraction),128,Math.floor(h/2)));
    for(let y=0;y<h;y++)for(let x=0;x<fx;x++)blend((y*w+x)*4,(y*w+w-1-x)*4,1-x/fx);
    if(!horizontalOnly)for(let x=0;x<w;x++)for(let y=0;y<fy;y++)blend((y*w+x)*4,((h-1-y)*w+x)*4,1-y/fy);
    c.putImageData(pixels,0,0);variants.set(key,canvas);return canvas;
  }
  function forPortCliffs(left,right,minY,cliff,draw) {
    if(!cliff?.naturalWidth)return;
    const stride=520,cw=330,ch=Math.round(cw*cliff.naturalHeight/cliff.naturalWidth);
    for(let slot=Math.floor((left-cw)/stride);slot<=Math.ceil((right+cw)/stride);slot++){
      const hsh=((slot*2654435761)>>>0)%7;
      if(hsh===3)continue;
      draw(cliff,slot*stride+90+hsh*37,minY+8,cw,ch,slot);
    }
  }
  // B2.6R1: align real reef silhouettes to the source sea tile grid, not the camera.
  // One irregular near-shore band and a sparse offshore band interrupt the joins.
  function forPortSeamReefs(view,minY,sea,art,draw) {
    const tw=sea?.naturalWidth,th=sea?.naturalHeight;
    if(!tw||!th||art?.length!==3||art.some(i=>!i?.naturalWidth||!i?.naturalHeight))return false;
    const hash=(slot,salt)=>(((Math.imul(slot,2654435761)^Math.imul(salt,2246822519))>>>0)%997);
    const offshoreY=Math.floor((minY-140)/th)*th;
    for(let slot=Math.floor((view.left-380)/tw);slot<=Math.ceil((view.right+380)/tw);slot++){
      const seamX=slot*tw;
      for(let band=0;band<2;band++){
        const n=hash(slot,band+13);
        // Break up the row: skip a few shore seams and most offshore seams.
        if(band===0?n%7===3:n%3!==0)continue;
        const variant=((slot+band+hash(slot,5)%2)%3+3)%3;
        const img=art[variant],w=(band===0?300:260)+(n%55);
        const worldH=w*img.naturalHeight/img.naturalWidth;
        const x=seamX+(n%49)-24;
        // Offshore rocks straddle the horizontal join; near-shore feet stay in water.
        const foot=band===0?minY-12-(n%39):Math.min(minY-12,offshoreY+worldH*.48);
        if(x+w/2<view.left||x-w/2>view.right||foot<view.top||foot-worldH>view.bottom)continue;
        draw(img,x,foot,w,worldH*(tiltK()||.60));
      }
    }
    return true;
  }
  function forPortMixedReefs(view,minY,sea,cliff,art,draw) {
    const tw=sea?.naturalWidth,th=sea?.naturalHeight;
    if(!tw||!th||!cliff?.naturalWidth||!cliff.naturalHeight||
        art?.length!==3||art.some(img=>!img?.naturalWidth||!img.naturalHeight))return false;
    const offshoreY=Math.floor((minY-140)/th)*th;
    const tilt=tiltK()||.60;
    for(let slot=Math.floor((view.left-430)/tw);slot<=Math.ceil((view.right+430)/tw);slot++){
      for(let band=0;band<2;band++){
        const n=((Math.imul(slot,2654435761)^Math.imul(band+13,2246822519))>>>0)%997;
        if(band===0?n%7===3:n%3!==0)continue;
        const high=band===0?n%5<3:n%5===0;
        const img=high?cliff:art[(n+band)%3];
        const w=(high?224:153)+n%85;
        const h=w*img.naturalHeight/img.naturalWidth;
        const side=n%2===0?-1:1;
        const offset=high?side*(4+n%43):side*(band===0?22+n%46:Math.round(tw*(.30+(n%13)*.009)));
        const x=slot*tw+offset;
        // The high silhouettes cross the main joins. Some low reefs sit
        // well between grid lines, at different distances from shore.
        const foot=band===0?minY-14-n%81:high?Math.min(minY-14,offshoreY+h*.57):
          n%2===0?minY-36-n%81:offshoreY+24-n%138;
        if(x+w/2<view.left||x-w/2>view.right||foot<view.top||foot-h>view.bottom)continue;
        draw(img,x,foot,w,h*tilt,high);
      }
    }
    return true;
  }
  function paintPortBoundedTerrain(c, region, chunks, stoneTile, portBounds, seamless=false, separateCliff=false) {
    const { minY, maxY } = portBounds;
    const { left, top, width, height } = region;
    const woodTile = portGroundPick("wood")();
    const surfaceCand = typeof window.isPortSurfaceCandidateEnabled === "function"
      ? window.isPortSurfaceCandidateEnabled()
      : !!window.PORT_SURFACE_CANDIDATE_ENABLED;
    const s2Enabled = typeof window.isS2ArtProdEnabled === "function" ? window.isS2ArtProdEnabled() : !!window.S2_ART_PROD_ENABLED;
    // S2 ground kit (dev gate) takes over the ground bands when it is enabled and loaded.
    const kitEnabled = s2GroundKitEnabled();
    const kit = kitEnabled ? (window.getS2GroundKit?.() || null) : null;
    const kitStonePick = kit ? s2KitVariantPick(kit.stone, 0x5354) : null;
    const kitWoodPick = kit ? s2KitVariantPick(kit.wood, 0x5744) : null;
    const kitHorizontal = kit?.transitions?.horizontal && kit.transitions.horizontal._loaded
      ? kit.transitions.horizontal : null;
    // S2 Nano 512px 原稿鋪成 256 世界像素：單塊石板約角色半身，不是等身巨石。
    const tScale = kitEnabled ? s2KitScale() : (s2Enabled ? 0.5 : 1);
    // 512px approved mud/slab tile already matches first-stage world scale;
    // only the 1254px harbor docks should be scaled down to half size.
    const stoneScale = (s2Enabled && stoneTile?.naturalWidth <= 600 && !kitEnabled) ? 1 : tScale;
    const seamImg = s2Enabled ? null : ((surfaceCand && window.PORT_ART?.stoneWoodTransition?.naturalWidth)
      ? window.PORT_ART.stoneWoodTransition
      : window.PORT_ART?.[PORT_V2_ROLE]);
    // S2 transitions (horizontal for stone-wood seam, vertical for chunk boundaries)
    // For the ground kit the horizontal seam uses t_stone_wood_v01.png (OBSERVED horizontal:
    // stone top / wood bottom). t_stone_wood_h01 (diagonal) and t_stone_wood_c01 (vertical
    // straight) have no legal place in this world layout and are never drawn.
    const s2TransHPick = kitEnabled
      ? (kitHorizontal ? () => kitHorizontal._img : null)
      : (s2Enabled ? s2TransitionHPick() : null);
    const s2TransVPick = s2Enabled ? s2TransitionVPick() : null;
    const beltHeight = maxY - minY;
    const dockW = Math.min(220, Math.max(120, Math.round(beltHeight * 0.30)));
    const dockSeamY = maxY - dockW;

    // 預先以港口深暗夜色底填滿全區，確保北界 (y < minY) 與南界 (y > maxY) 絕不露舊石板
    c.fillStyle = "#080c1a";
    c.fillRect(left, top, width, height);

    const coast = s2CoastArt();
    // True once a REAL image already covers the north band. The per-chunk dark gradient is
    // only a last-resort fallback and must never repaint over artwork that is already there
    // (that overlay used to turn the north band back into flat #080c1a).
    let northBackdropCovered = false;

    // 0. 北側背景層 (y < minY)：真海面／山壁圖覆蓋整條可見北帶，消除大純黑帶與邊界硬切
    if (minY > top) {
      const nBottom = Math.min(top + height, minY);
      c.save();
      c.beginPath(); c.rect(left, top, width, nBottom - top); c.clip();
      const nGrad = c.createLinearGradient(0, nBottom, 0, top);
      nGrad.addColorStop(0, "#111827");
      nGrad.addColorStop(0.35, "#0b101e");
      nGrad.addColorStop(1, "#050711");
      c.fillStyle = nGrad;
      c.fillRect(left, top, width, nBottom - top);

      if (coast.kitOn) {
        // Kit gate: one real sea texture covers the whole north band (no black, no stretch).
        if (coast.sea?.naturalWidth) {
          northBackdropCovered = paintCoastSeaBand(c, coast.sea, left, top, left + width, nBottom);
        }
      } else if (surfaceCand) {
        // Legacy portsurfacecandidate path keeps its own cliff-first promise.
        const cliffImg = coast.legacyCliff;
        if (cliffImg?.naturalWidth) {
          const cliffW = cliffImg.naturalWidth;
          const cliffH = cliffImg.naturalHeight;
          const cliffY = minY - cliffH;
          const x0 = Math.floor(left / cliffW) * cliffW;
          const x1 = Math.ceil((left + width) / cliffW) * cliffW;
          for (let sx = x0; sx < x1; sx += cliffW) {
            c.drawImage(cliffImg, sx, cliffY, cliffW, cliffH);
          }
          northBackdropCovered = true;
        } else if (coast.sea?.naturalWidth) {
          northBackdropCovered = paintCoastSeaBand(c, coast.sea, left, top, left + width, nBottom);
        }
      }
      c.restore();
    }

    for (const chunk of chunks) {
      if (chunk.x > left + width || chunk.x + chunk.w < left || chunk.y > top + height || chunk.y + chunk.h < top) continue;

      const rl = Math.max(left, chunk.x);
      const rr = Math.min(left + width, chunk.x + chunk.w);
      if (rr <= rl) continue;

      // 1. 北側阻擋地面背景層 (y < minY)：只有真的沒有任何有效背景圖時才畫保底漸層，
      //    絕不可覆蓋已經畫好的海面／山壁圖（否則北帶又變回純黑）
      const nTop = Math.max(top, chunk.y);
      const nBottom = Math.min(top + height, chunk.y + chunk.h, minY);
      if (nBottom > nTop && !northBackdropCovered) {
        c.save();
        c.beginPath(); c.rect(rl, nTop, rr - rl, nBottom - nTop); c.clip();
        const nGrad = c.createLinearGradient(0, nBottom, 0, nTop);
        nGrad.addColorStop(0, "#111827");
        nGrad.addColorStop(0.35, "#0b101e");
        nGrad.addColorStop(1, "#050711");
        c.fillStyle = nGrad;
        c.fillRect(rl, nTop, rr - rl, nBottom - nTop);
        c.restore();
      }

      // 2. 中部石板 / 木棧道戰鬥帶 (minY <= y <= maxY)
      const mTop = Math.max(top, chunk.y, minY);
      const mBottom = Math.min(top + height, chunk.y + chunk.h, maxY);
      if (mBottom > mTop) {
        // 石板鋪面 (minY <= y < dockSeamY)
        const stoneTop = mTop;
        const stoneBottom = Math.min(mBottom, dockSeamY);
        const stoneSrc = kitStonePick || stoneTile;
        if (stoneBottom > stoneTop && stoneSrc) {
          c.save();
          c.beginPath(); c.rect(rl, stoneTop, rr - rl, stoneBottom - stoneTop); c.clip();
          // Painted once globally after the chunk loop to avoid vertical clip seams.

          // 消除地板直線切邊：於石板頂端 (minY) 鋪設柔和暗霧過渡，平滑融入北側山崖基座
// North edge gradient is applied globally below.
          c.restore();

          if (surfaceCand && window.PORT_ART?.stoneReflection?.naturalWidth) {
            // 稀疏局部點綴 (不全區密鋪，以 chunk.x 為基準在特定間隔提供一處微光反射水窪)
            const rx = chunk.x + 480;
            const ry = Math.round((stoneTop + stoneBottom) / 2);
            if (rx >= rl - 60 && rx <= rr + 60) {
              c.save();
              c.beginPath(); c.rect(rl, stoneTop, rr - rl, stoneBottom - stoneTop); c.clip();
              c.globalAlpha = 0.22;
              c.drawImage(window.PORT_ART.stoneReflection, 300, 300, 200, 100, rx - 60, ry - 30, 120, 60);
              c.restore();
            }
          }
        }

        // 木棧道鋪面 (dockSeamY <= y <= maxY)
        const woodTop = Math.max(mTop, dockSeamY);
        const woodBottom = mBottom;
        const woodSrc = kitWoodPick || woodTile;
        if (woodBottom > woodTop && woodSrc) {
          c.save();
          c.beginPath(); c.rect(rl, woodTop, rr - rl, woodBottom - woodTop); c.clip();
          // Painted once globally after the chunk loop to avoid vertical clip seams.
          c.restore();
        }
      }

      // 3. 南側海灣水面 (y > maxY) 且不當走路地板
      // 沿用既有夜色底，缺連續海圖列 WAITING_ART，不造假漸層/幾何波紋/程序木樁
      const sTop = Math.max(top, chunk.y, maxY);
      const sBottom = Math.min(top + height, chunk.y + chunk.h);
      if (sBottom > sTop) {
        c.save();
        c.beginPath(); c.rect(rl, sTop, rr - rl, sBottom - sTop); c.clip();
        c.fillStyle = "#080c1a";
        c.fillRect(rl, sTop, rr - rl, sBottom - sTop);

        const surfaceCand = typeof window.isPortSurfaceCandidateEnabled === "function"
          ? window.isPortSurfaceCandidateEnabled()
          : !!window.PORT_SURFACE_CANDIDATE_ENABLED;
        const seaImg = window.PORT_ART?.harborSea;
        if (surfaceCand && seaImg?.naturalWidth) {
          // 新海圖：只作為南側不可通行海背景，不作中央走地
          // 頂端對齊 maxY（木棧道岸沿），橫向自接延展，底端柔和融入夜色
          const seaW = seaImg.naturalWidth;
          const seaH = seaImg.naturalHeight;
          const x0 = Math.floor(rl / seaW) * seaW;
          const x1 = Math.ceil(rr / seaW) * seaW;
          for (let sx = x0; sx < x1; sx += seaW) {
            c.drawImage(seaImg, sx, maxY, seaW, seaH);
          }
        }
        c.restore();
      }
    }

    // Once, in a single WORLD-ALIGNED pass, paint the two continuous walkable
    // bands. Repeated per-chunk clipping exposed a 1px dark vertical boundary
    // (especially at non-integer camera/tilt scales). Same approved art/picker.
    const groundLeft = left, groundRight = left + width;
    const paintWholeBand = (tile, bandTop, bandBottom, scale = tScale) => {
      const y0 = Math.max(top, bandTop), y1 = Math.min(top + height, bandBottom);
      if (!tile || y1 <= y0) return;
      c.save();
      c.beginPath(); c.rect(groundLeft, y0, width, y1 - y0); c.clip();
      tileImage(c, tile, groundLeft, y0, groundRight, y1, scale);
      c.restore();
    };
    const floorSource=tile=>seamless&&tile&&typeof tile!=='function'?portSeamTile(tile):tile;
    paintWholeBand(floorSource(kitStonePick || stoneTile), minY, dockSeamY, stoneScale);
    paintWholeBand(floorSource(kitWoodPick || woodTile), dockSeamY, maxY);
    // Draw the north edge only once as well; never once per chunk.
    if ((kitStonePick || stoneTile) && minY < top + height && minY + 28 > top) {
      c.save();
      const edgeH = 28;
      const edgeGrad = c.createLinearGradient(0, minY, 0, minY + edgeH);
      edgeGrad.addColorStop(0, "rgba(8, 12, 26, 0.78)");
      edgeGrad.addColorStop(0.4, "rgba(8, 12, 26, 0.35)");
      edgeGrad.addColorStop(1, "rgba(8, 12, 26, 0)");
      c.fillStyle = edgeGrad;
      c.fillRect(left, minY, width, edgeH);
      c.restore();
    }

    // 3b. 南側真海面 (y > maxY)：整條可見南帶以同一張真海圖鋪滿，不留純黑、不壓進中央戰鬥帶
    if (coast.kitOn && coast.sea?.naturalWidth && top + height > maxY) {
      const sStart = Math.max(top, maxY);
      c.save();
      c.beginPath(); c.rect(left, sStart, width, top + height - sStart); c.clip();
      paintCoastSeaBand(c, coast.sea, left, sStart, left + width, top + height);
      c.restore();
    }

    // Paint genuine Nano Banana coastal scenery in world coordinates (dev S2 only).
    if (s2Enabled) {
      const environment = window.getS2Environment?.() || [];
      const cliff = environment.find(e => e.id === "cliff_north_rock")?._img;
      const sea = environment.find(e => e.id === "surface_sea_canonical")?._img;
      if (sea?.naturalWidth && top < minY) {
        // 北側也是海：同一張真海面、同一世界格線連續鋪滿，崖岩作為獨立物件稀疏立在岸線，不平鋪成怪異色帶。
        const northEnd = Math.min(top + height, minY);
        c.save(); c.beginPath(); c.rect(left, top, width, northEnd - top); c.clip();
        tileImage(c, seamless?portSeamTile(sea,false,.006):sea, left, top, left + width, northEnd);
        c.restore();
      }
      if (!separateCliff && cliff?.naturalWidth && top < minY + 40) {
        forPortCliffs(left,left+width,minY,cliff,(img,cx,foot,cw,ch)=>c.drawImage(img,cx-cw/2,foot-ch,cw,ch));
      }
      if (sea?.naturalWidth && top + height > maxY) {
        const southStart = Math.max(top, maxY);
        c.save(); c.beginPath(); c.rect(left, southStart, width, top + height - southStart); c.clip();
        tileImage(c, seamless?portSeamTile(sea,false,.006):sea, left, southStart, left + width, top + height);
        c.restore();
      }
    }

    // 4. 石木接縫 (dockSeamY): 於整個可視區域橫向全域連續鋪設，避免按 chunk 裁切產生縱向斷裂補丁
    // Use S2 horizontal transitions if available, otherwise fall back to legacy seamImg
    if (s2TransHPick) {
      // Tile S2 horizontal transitions across the full visible width at dockSeamY
      const transTiles = kitEnabled
        ? (kitHorizontal ? [{ _img: kitHorizontal._img }] : [])
        : (window.getS2TransitionsH?.() || []);
      if (transTiles.length && dockSeamY >= top - 200 && dockSeamY <= top + height + 200) {
        // Use tileImage with the S2 transition picker
        const sample = transTiles[0]._img;
        if (sample?.naturalWidth) {
          const tw = sample.naturalWidth, th = sample.naturalHeight;
          const x0 = Math.floor((left - 120) / tw), x1 = Math.ceil((left + width + 240) / tw);
          const y0 = Math.floor((dockSeamY - th/2) / th), y1 = Math.ceil((dockSeamY + th/2) / th);
          // Read world-to-cache matrix BEFORE switching to pixel coordinates.
          // Resetting first drew the Nano seam at world x beyond the offscreen canvas.
          const xf = c.getTransform?.() || { a: 1, d: 1, e: 0, f: 0 };
          c.save();
          c.setTransform(1, 0, 0, 1, 0, 0);
          c.imageSmoothingEnabled = false;
          // 北石南木、過渡中心對齊 dockSeamY，8px strips fade at both edges.
          const bandH = 232, fadeH = 56, slice = 8;
          const syBase = Math.round(th / 2 - bandH / tScale / 2), srcSlice = slice / tScale;
          const twW = tw * tScale;
          const x0b = Math.floor((left - 120) / twW), x1b = Math.ceil((left + width + 240) / twW);
          for (let tx = x0b; tx < x1b; tx++) {
            const source = s2TransHPick(tx, 0);
            if (!source?.naturalWidth) continue;
            const img=seamless?portSeamTile(source,true):source;
            const dx0 = Math.round(tx * twW * (xf?.a || 1) + (xf?.e || 0)), dx1 = Math.round((tx + 1) * twW * (xf?.a || 1) + (xf?.e || 0));
            for (let off = 0; off < bandH; off += slice) {
              const edge = Math.min(off + slice, bandH - off);
              const alpha = Math.min(1, edge / fadeH);
              const wy0 = dockSeamY - bandH / 2 + off;
              const dy0 = Math.round(wy0 * (xf?.d || 1) + (xf?.f || 0));
              const dy1 = Math.round((wy0 + slice) * (xf?.d || 1) + (xf?.f || 0));
              if (dx1 > dx0 && dy1 > dy0) {
                c.globalAlpha = alpha;
                c.drawImage(img, 0, syBase + (off / slice) * srcSlice, img.naturalWidth||img.width, srcSlice, dx0, dy0, dx1 - dx0, dy1 - dy0);
                if (img && img.__s2KitId) kitNoteDraw(img.__s2KitId);   // counted only on a REAL paint
              }
            }
          }
          c.globalAlpha = 1;
          c.restore();
        }
      }
    } else if (!s2Enabled && seamImg?.naturalWidth && dockSeamY >= top - 200 && dockSeamY <= top + height + 200) {
      paintPortTransitionSeam(c, seamImg, { x: left - 120, w: width + 240 }, region, dockSeamY, false);
    }
  }

  // S2 Production Art: Render buildings and props from AGY asset manifest
  // Expected manifest structure (v1.3.0-nano):
  // buildings: [{ id, path_webp, width, height, footAnchor: {x, y}, displaySize, status, x: null, y: null, _img, _loaded }]
  // props: [{ id, path_webp, width, height, footAnchor: {x, y}, displaySize, status, x: null, y: null, _img, _loaded }]
  // environment: [{ id, path_webp, width, height, footAnchor?, _img, _loaded }]
  function drawS2BuildingsAndProps(c, chunks, viewLeft, viewRight, minY, maxY, elapsed, motion, world, spatial = null) {
    const buildings = window.getS2Buildings?.() || [];
    const props = window.getS2Props?.() || [];
    const environment = window.getS2Environment?.() || [];
    if (!buildings.length && !props.length) return;

    const tilt = tiltK() || 1;
    const tiltFactor = clamp((1 - tilt) / 0.4, 0, 1);

    // Helper to draw a building with proper upright and shadow
    const drawBuilding = (img, bx, by, displayW, footAnchorY) => {
      if (!img?.naturalWidth) return;
      const aspect = img.naturalHeight / img.naturalWidth;
      const bh = Math.round(displayW * aspect * (1 + tiltFactor * 0.06));
      // Contact shadow
      c.save();
      c.fillStyle = "rgba(12, 16, 22, 0.44)";
      c.beginPath();
      c.ellipse(bx, by, displayW > 100 ? 72 : 22, displayW > 100 ? 15 : 8, 0, 0, 6.283);
      c.fill();
      c.restore();
      const paintBuilding = () => {
        c.drawImage(img, bx - displayW / 2, by - bh, displayW, bh);
      };
      if (window.VIEWPORT?.upright) window.VIEWPORT.upright(c, bx, by, paintBuilding);
      else paintBuilding();
    };

    // Buildings are now drawn by drawHouse (anchored to the world quiz houses, Ysorted with actors),
    // so the free-floating sparse pass is disabled to avoid duplicate/misaligned buildings.
    const visibleWidth = viewRight - viewLeft;
    if (false && buildings.length && visibleWidth > 0) {
      const stride = 440;
      const from = Math.floor((viewLeft - 300) / stride);
      const to = Math.ceil((viewRight + 300) / stride);
      for (let slot = from; slot <= to; slot++) {
        const index = ((slot % buildings.length) + buildings.length) % buildings.length;
        const bld = buildings[index];
        if (!bld?._loaded || !bld._img?.naturalWidth) continue;
        const stagger = ((slot % 3) + 3) % 3;
        const bx = slot * stride + 190 + stagger * 17;
        const by = minY + 150 + stagger * 13;
        const displayW = Math.min(235, Math.max(178, bld.displaySize?.width ?? bld.width ?? 200));
        drawBuilding(bld._img, bx, by, displayW, by);
      }
    }

    // Render props (south side, near maxY and beyond) - distribute along dock/sea edge
    // 過濾掉石燈籠/提燈/灯籠/beacon/stone_lantern/toro/lighthouse 等關鍵字；僅保留碼頭貨堆/船錨/繫船柱/船燈
    const validProps = props.filter(p => !/lantern|lamp|toro|beacon|stone_lantern|lighthouse/i.test(p.id || "") && (!spatial || !/boat/.test(p.id||"")));
    const pads=portAnswerPads(chunks);
    if(spatial){
      // Boats are not part of the cyclic land-prop slots. Keep the whole
      // upright artwork, including its highest point and bob, below the quay.
      const boat=props.find(p=>/boat/.test(p.id||"")&&p._loaded&&p._img?.naturalWidth);
      if(boat){
        const img=boat._img,stride=420;
        for(let slot=Math.floor((viewLeft-150)/stride);slot<=Math.ceil((viewRight+150)/stride);slot++){
          const hash=((slot*2654435761)>>>0)%11;
          const px=slot*stride+110+(hash-5)*9;
          const pw=116+hash%3*6,ph=pw*img.naturalHeight/img.naturalWidth;
          const bob=spatial.portWater&&motion?Math.sin(elapsed*1.65+slot*1.37)*2.8:0;
          const py=maxY+(ph+14)/tilt+hash%3*10;
          if(world&&(px+pw/2<world.left||px-pw/2>world.right||
              py+10<world.top||py+(-ph+bob)/tilt>world.bottom))continue;
          if(coversAnswerPads(pads,px,py,pw,ph,bob,tilt))continue;
          spatial.shadow(px,py+3,pw*.37,7,.24);
          spatial.sprite(null,px,py,py,img,{dx:-pw/2,dy:-ph+bob,dw:pw,dh:ph},{kind:'port-water-boat',scaleX:hash%2?-1:1});
        }
      }
    }
    if (validProps.length > 0) {
      const stride = 285;
      const first = Math.floor((viewLeft - 170) / stride);
      const last = Math.ceil((viewRight + 170) / stride);
      for (let slot = first; slot <= last; slot++) {
        const index = ((slot % validProps.length) + validProps.length) % validProps.length;
        const prop = validProps[index];
        if (!prop?._loaded || !prop._img?.naturalWidth) continue;
        const px = slot * stride + 105;
        const isBoat = /boat/.test(prop.id || "");
        const py = isBoat ? maxY + 5 : maxY - 100 + (((slot % 3) + 3) % 3) * 16;
        const pw = isBoat ? 124 : Math.min(76, Math.max(42, prop.displaySize?.width ?? prop.width ?? 50));
        const img = prop._img;
        const ph = pw * img.naturalHeight / img.naturalWidth;
        if(coversAnswerPads(pads,px,py,pw,ph))continue;
        // Upright image rises by ph/tilt in world coordinates. Include the
        // ground shadow below the sprite and leave room for edge smoothing.
        if (world && (px+pw/2 < world.left || px-pw/2 > world.right ||
            py+Math.max(7,4/tilt) < world.top || Math.min(py-3,py+(4-ph)/tilt) > world.bottom)) continue;

        if (spatial) {
          spatial.shadow(px, py+2, pw*.4, 5, .45);
          spatial.sprite(null,px,py,py,img,{dx:-pw/2,dy:-ph+4,dw:pw,dh:ph},{kind:'port-dock-prop'});
          continue;
        }
        // Contact shadow
        c.save();
        c.fillStyle = "rgba(10, 14, 18, 0.45)";
        c.beginPath();
        c.ellipse(px, py + 2, pw * 0.4, 5, 0, 0, 6.283);
        c.fill();
        c.restore();

        const paintProp = () => {
          c.drawImage(img, px - pw / 2, py - ph + 4, pw, ph);
        };

        if (window.VIEWPORT?.upright) window.VIEWPORT.upright(c, px, py, paintProp);
        else paintProp();
      }
    }
  }

  function drawPortSceneLayers(elapsed, chunks, portBounds, world) {
    if (!portBounds || !Array.isArray(chunks)) return;
    const { minY, maxY } = portBounds;
    const area = window.VIEWPORT?.worldBoundsAtZoom?.(Math.min(1, window.VIEWPORT?.worldZoom?.() ?? 1)) || worldBounds();
    const left = camX + area.left - 240;
    const right = camX + area.left + area.width + 240;
    const motion = allowsMotion();
    const s2Enabled = typeof window.isS2ArtProdEnabled === "function" ? window.isS2ArtProdEnabled() : !!window.S2_ART_PROD_ENABLED;

    // If S2 production art is enabled, render S2 buildings and props instead of legacy hardcoded items
    if (s2Enabled) {
      drawS2BuildingsAndProps(ctx, chunks, left, right, minY, maxY, elapsed, motion, world);
      return;
    }

    const pads=portAnswerPads(chunks);
    // DEV kit gate (dev=1 & stage=rain-port & s2ground=kit): a real RGBA cliff rock with wave
    // foam stands on the north shoreline. Sparse (one per chunk), drawn behind the north props,
    // never a repeating floor and never inside the walkable belt (minY <= y <= maxY).
    const kitCoast = s2CoastArt();
    if (kitCoast.kitOn && kitCoast.rock?.naturalWidth) {
      const rockImg = kitCoast.rock;
      const rw = 300;
      const rh = Math.round(rw * rockImg.naturalHeight / rockImg.naturalWidth);
      for (const chunk of chunks) {
        if (chunk.x + chunk.w < left || chunk.x > right) continue;
        const rx = chunk.x + 700;
        const ry = minY + 12;
        const paintRock = () => {
          ctx.drawImage(rockImg, rx - rw / 2, ry - rh, rw, rh);
          coastNoteDraw(rockImg);
        };
        if (window.VIEWPORT?.upright) window.VIEWPORT.upright(ctx, rx, ry, paintRock);
        else paintRock();
      }
    }

    for (const chunk of chunks) {
      if (chunk.x + chunk.w < left || chunk.x > right) continue;

      // A. 北側阻擋背景層：沿現核准 A/B 與既有港景錯落遠近疏密，消掉整排一字排開與單調重複
      const chunkIdx = Math.floor(chunk.x / 1024);
      const isAltChunk = (chunkIdx % 2 !== 0);
      const northItems = isAltChunk ? [
        { kind: "fishmonger", offset: 120, w: 201, footY: minY + 6 },
        { kind: "crate", offset: 260, w: 60, footY: minY + 2 },
        { kind: "anchor", offset: 315, w: 44, footY: minY },
        { kind: "crate", offset: 460, w: 68, footY: minY - 10 },
        { kind: "warehouse", offset: 640, w: 187, footY: minY - 24 },
        { kind: "crate", offset: 790, w: 56, footY: minY + 2 },
        { kind: "anchor", offset: 870, w: 46, footY: minY + 4 }
      ] : [
        { kind: "warehouse", offset: 130, w: 187, footY: minY - 22 },
        { kind: "crate", offset: 270, w: 64, footY: minY - 6 },
        { kind: "crate", offset: 420, w: 54, footY: minY + 2 },
        { kind: "fishmonger", offset: 590, w: 201, footY: minY + 8 },
        { kind: "anchor", offset: 740, w: 45, footY: minY + 4 },
        { kind: "crate", offset: 850, w: 66, footY: minY + 2 }
      ];

      for (const item of northItems) {
        const itemX = chunk.x + item.offset;
        if (itemX < left - 120 || itemX > right + 120) continue;
        let img = window.PORT_ART?.[item.kind];
        if (item.kind === "warehouse" && window.PORT_ART?.weatheredWarehouse?.naturalWidth) {
          img = window.PORT_ART.weatheredWarehouse;
        } else if (item.kind === "fishmonger" && window.PORT_ART?.fishWorkshop?.naturalWidth) {
          img = window.PORT_ART.fishWorkshop;
        }

        ctx.save();
        ctx.fillStyle = "rgba(12, 16, 22, 0.44)";
        ctx.beginPath();
        const wide = item.kind === "warehouse" || item.kind === "fishmonger";
        ctx.ellipse(itemX, item.footY, wide ? 72 : 22, wide ? 15 : 8, 0, 0, 6.283);
        ctx.fill();
        ctx.restore();

        const paintNorthItem = () => {
          if (img?.naturalWidth) {
            const candidateSourceRect = (img === window.PORT_ART?.weatheredWarehouse)
              ? { sx: 13, sy: 130, sw: 1227, sh: 1019 }
              : (img === window.PORT_ART?.fishWorkshop)
              ? { sx: 17, sy: 181, sw: 1221, sh: 923 }
              : null;
            const aspect = candidateSourceRect
              ? (candidateSourceRect.sh / candidateSourceRect.sw)
              : (img.naturalHeight / img.naturalWidth);
            const tilt = tiltK() || 1;
            const tiltFactor = clamp((1 - tilt) / 0.4, 0, 1);
            const bh = Math.round(item.w * aspect * (1 + tiltFactor * 0.06));
            if (candidateSourceRect) {
              ctx.drawImage(img, candidateSourceRect.sx, candidateSourceRect.sy, candidateSourceRect.sw, candidateSourceRect.sh,
                itemX - item.w / 2, item.footY - bh, item.w, bh);
            } else {
              ctx.drawImage(img, itemX - item.w / 2, item.footY - bh, item.w, bh);
            }
          }
          if (item.glow) {
            ctx.save();
            const beaconGrad = ctx.createRadialGradient(itemX, item.footY - 50, 4, itemX, item.footY - 50, 56);
            beaconGrad.addColorStop(0, "rgba(255, 190, 90, 0.30)");
            beaconGrad.addColorStop(0.5, "rgba(255, 160, 60, 0.12)");
            beaconGrad.addColorStop(1, "rgba(255, 140, 40, 0)");
            ctx.fillStyle = beaconGrad;
            ctx.beginPath();
            ctx.arc(itemX, item.footY - 50, 56, 0, 6.283);
            ctx.fill();
            ctx.restore();
          }
        };

        if (window.VIEWPORT?.upright) window.VIEWPORT.upright(ctx, itemX, item.footY, paintNorthItem);
        else paintNorthItem();
      }

      // B. 南側碼頭護欄、繫船柱與海灣船隻 (y >= maxY)
      // B. 南側碼頭繫船柱、箱網錨具與海灣船隻 (y >= maxY)
      // 使用現有 PORT_ART 真圖（mooring, crate, anchor, boat, ripple），不繪製幾何護欄線條
      const southProps = [
        { kind: "mooring", offset: 70, w: 34, y: maxY },
        { kind: "mooring", offset: 220, w: 34, y: maxY },
        { kind: "crate", offset: 370, w: 68, y: maxY },
        { kind: "mooring", offset: 520, w: 34, y: maxY },
        { kind: "anchor", offset: 670, w: 48, y: maxY },
        { kind: "mooring", offset: 820, w: 34, y: maxY }
      ];

      for (const sp of southProps) {
        const px = chunk.x + sp.offset;
        if (px < left - 40 || px > right + 40) continue;
        const img = window.PORT_ART?.[sp.kind];
        if(img?.naturalWidth && coversAnswerPads(pads,px,sp.y,sp.w,sp.w*img.naturalHeight/img.naturalWidth))continue;

        ctx.save();
        ctx.fillStyle = "rgba(10, 14, 18, 0.45)";
        ctx.beginPath();
        ctx.ellipse(px, sp.y + 2, sp.w * 0.4, 5, 0, 0, 6.283);
        ctx.fill();
        ctx.restore();

        const paintSouthProp = () => {
          if (img?.naturalWidth) {
            const ph = sp.w * img.naturalHeight / img.naturalWidth;
            ctx.drawImage(img, px - sp.w / 2, sp.y - ph + 4, sp.w, ph);
          }
        };
        if (window.VIEWPORT?.upright) window.VIEWPORT.upright(ctx, px, sp.y, paintSouthProp);
        else paintSouthProp();
      }

      const boatImg = window.PORT_ART?.boat;
      const bx = chunk.x + 300;
      const by = maxY + 85;
      if (bx >= left - 120 && bx <= right + 120 && boatImg?.naturalWidth) {
        const bobY = motion ? Math.sin(elapsed * 1.5 + chunk.x * 0.01) * 3.5 : 0;
        const bobRot = motion ? Math.sin(elapsed * 1.2 + chunk.x * 0.01) * 0.025 : 0;

        // 水中船隻柔邊接觸陰影
        ctx.save();
        ctx.fillStyle = "rgba(4, 10, 16, 0.55)";
        ctx.beginPath();
        ctx.ellipse(bx, by + 12 + bobY, 62, 16, 0, 0, 6.283);
        ctx.fill();
        ctx.restore();

        const paintBoat = () => {
          ctx.save();
          ctx.translate(bx, by + bobY);
          ctx.rotate(bobRot);
          const bw = 126;
          const bh = bw * boatImg.naturalHeight / boatImg.naturalWidth;
          ctx.drawImage(boatImg, -bw / 2, -bh * 0.8, bw, bh);
          ctx.restore();
        };
        if (window.VIEWPORT?.upright) window.VIEWPORT.upright(ctx, bx, by, paintBoat);
        else paintBoat();
      }

      const rippleImg = window.PORT_ART?.ripple;
      if (rippleImg?.naturalWidth && motion) {
        const rippleMaxAlpha = isBatchCStage12() ? 0.22 : 0.40;
        ctx.save();
        // 海面特有漣漪（嚴格僅 y > maxY 海面，不侵入陸地石板或碼頭）
        for (let r = 0; r < 4; r++) {
          const rx = chunk.x + 110 + r * 220;
          const ry = maxY + 35 + ((r * 37) % 85);
          const rPhase = ((elapsed * 0.65 + r * 0.28 + chunk.x * 0.003) % 1);
          const rSize = 20 + rPhase * 32;
          ctx.globalAlpha = (1 - rPhase) * rippleMaxAlpha;
          ctx.drawImage(rippleImg, rx - rSize / 2, ry - rSize * 0.24, rSize, rSize * 0.48);
        }
        ctx.restore();
      }
    }
  }

  function paintBambooTrails(c, region, chunks, texture) {
    const layout = window.STAGE_ROUTE_LAYOUTS?.["bamboo-maze"];
    const pattern = texture && c.createPattern(texture, "repeat");
    if (!layout || !pattern || !chunks.length) return;
    const spacing = chunks[0].h / 600;
    c.save();
    c.lineCap = c.lineJoin = "round";
    c.strokeStyle = pattern;
    for (const { points, width } of layout.trails) {
      c.beginPath();
      c.moveTo(points[0][0], points[0][1] * spacing);
      for (let i = 1; i < points.length; i++) c.lineTo(points[i][0], points[i][1] * spacing);
      // Vary opacity across the verge so the worn soil blends into the leaf litter.
      for (const [extra, alpha] of [[46, .08], [30, .14], [16, .22], [4, .32], [-10, .42]]) {
        c.lineWidth = width + extra;
        c.globalAlpha = alpha;
        c.stroke();
      }
    }
    c.restore();

    // V0.9-BR homestead plots (candidate revision only, visual ground only):
    // seven stations sit on a trail centreline, so the road visibly passes
    // under the foundation. Paint a pattern-aligned forest-duff yard over
    // the trail segment under each house (same texture/origin as the floor
    // tiles, so texels match), a packed-earth inner yard, then a short
    // earth-track spur from the yard to the nearest trail point outside
    // the plot. Stations, collision, pads and trail topology never change.
    if (window.BAMBOO_ART?.groundingActive?.()) {
      const duff = window.BAMBOO_ART.image("forest-duff");
      const duffPattern = duff && c.createPattern(duff, "repeat");
      const trackPattern = texture && c.createPattern(texture, "repeat");
      const { left: rLeft, top: rTop, width: rWidth, height: rHeight } = region;
      if (duffPattern && trackPattern) {
        c.save();
        layout.stations.forEach(([sx, sy], index) => {
          const footY = sy * spacing + 48;
          const bType = index % 2 === 0 ? "bamboo_tea_house" : "bamboo_produce_house";
          const placed = window.BAMBOO_ART.houseLayout?.({ bType, x: sx, y: sy * spacing });
          const cx = sx + (placed?.dx || 0), cy = footY - 18, rx = 112, ry = 54;
          if (cx + rx * 1.3 < rLeft || cx - rx * 1.3 > rLeft + rWidth ||
              cy + ry * 1.3 < rTop || cy - ry * 1.3 > rTop + rHeight) return;
          // R2: many low-alpha rings soften the edge; no contrasting circular platform.
          for (const [scale, alpha] of [[1.38,.035],[1.31,.055],[1.24,.08],[1.17,.12],[1.10,.18],[1.03,.28],[.96,.40],[.89,.56],[.82,.78]]) {
            c.globalAlpha = alpha;
            c.fillStyle = duffPattern;
            c.beginPath();
            c.ellipse(cx, cy, rx * scale, ry * scale, 0, 0, 6.283);
            c.fill();
          }
          // The approved building already contains stone and vegetation at its base.
          const door = [cx, footY + 3];
          let target = null, best = Infinity;
          for (const { points } of layout.trails) for (const [px, py] of points) {
            const wy = py * spacing;
            const e = ((px - cx) / (rx * 1.25)) ** 2 + ((wy - cy) / (ry * 1.25)) ** 2;
            if (e < 1) continue;
            const d = (px - door[0]) ** 2 + (wy - door[1]) ** 2;
            if (d < best) { best = d; target = [px, wy]; }
          }
          if (!target) return;
          c.lineCap = c.lineJoin = "round";
          c.strokeStyle = trackPattern;
          c.beginPath();
          c.moveTo(door[0], door[1]);
          c.lineTo(target[0], target[1]);
          for (const [w, alpha] of [[54, .3], [42, .5], [30, .68]]) {
            c.globalAlpha = alpha;
            c.lineWidth = w;
            c.stroke();
          }
        });
        c.restore();
      }
    }

    const { left, top, width, height } = region;
    const { minX, maxX, minY, maxY } = layout.bounds;
    // Ground behind the perimeter can still be seen through the stalks.
    // Shade it outward so that it reads as the deep grove beyond the wall.
    const edges = [
      [minX, true, -1, left], [maxX, true, 1, left + width],
      [minY * spacing, false, -1, top], [maxY * spacing, false, 1, top + height]
    ];
    c.save();
    for (const [edge, alongX, outward, frameEdge] of edges) {
      const inside = edge - outward * 14, outside = edge + outward * 184;
      if ((frameEdge - inside) * outward <= 0) continue;
      const shade = alongX ? c.createLinearGradient(inside, 0, outside, 0)
        : c.createLinearGradient(0, inside, 0, outside);
      shade.addColorStop(0, "rgba(13,23,21,0)");
      shade.addColorStop(1, "rgba(13,23,21,.86)");
      c.fillStyle = shade;
      c.fillRect(left, top, width, height);
    }
    c.restore();
  }

  function paintTerrainRegion(c,region,chunks,groundKey,groundImg,toriiImg,toriiReady,sakuraImg,sakuraReady,stageId,bambooPath,portSeamless=false,portCliffsSeparate=false){
    const {left,top,width,height}=region;
    c.save();c.beginPath();c.rect(left,top,width,height);c.clip();
    // 1024 原稿仍建對齊用 atlas（驗收讀 putImageData）。畫面上只貼原圖，不抽 512 變體。
    if (stageId !== "rain-port") {
      const surface = stageId === "sakura-pass"
        ? window.SAKURA_ART?.dirt
        : groundImg;
      // Night-town's hand-painted source is not edge-periodic. Use the existing
      // feathered atlas for the actual floor draw instead of only caching it.
      const groundSurface = stageId === "night-town" && surface?.naturalWidth === 1024 && surface?.naturalHeight === 1024
        ? (groundAtlasFor(surface) || surface) : surface;
      const routeArt = stageId === "hyakki-kyoto" ? window.KYOTO_SCENE_ART
        : stageId === "snow-temple" ? window.SNOW_TEMPLE_ART : window.LATE_STAGE_ART?.forStage(stageId);
      if (routeArt) {
        const grid = stageId === "hyakki-kyoto" && window.STAGE_ROUTE_LAYOUTS?.[stageId]?.grid;
        if (grid && chunks.length && (left < 0 || top < 0 ||
            left + width > grid.columns * chunks[0].w || top + height > grid.rows * chunks[0].h))
          tileImage(c, routeArt.image("perimeter-ground"), left, top, left + width, top + height);
        for (const chunk of chunks) {
          if (chunk.x >= left + width || chunk.x + chunk.w <= left ||
              chunk.y >= top + height || chunk.y + chunk.h <= top) continue;
          const tile = routeArt.terrain(chunk.routeTerrain);
          if (tile) c.drawImage(tile, chunk.x, chunk.y, chunk.w, chunk.h);
          for (const prop of chunk.routeGroundProps || []) {
            const image = routePropImage(prop.kind);
            if (!image) continue;
            const height = prop.width * image.naturalHeight / image.naturalWidth;
            c.drawImage(image, prop.x - prop.width / 2, prop.y - height / 2, prop.width, height);
          }
        }
      } else {
        tileImage(c, groundSurface, left, top, left + width, top + height);
      }
    }
    if (bambooPath) paintBambooTrails(c, region, chunks, bambooPath);
    if (stageId === "rain-port") {
      const stoneTile = portGroundPick("stone")();
      const portBounds = getPortBounds(chunks);
      if (portBounds) {
        paintPortBoundedTerrain(c, region, chunks, stoneTile, portBounds, portSeamless,portCliffsSeparate);
      } else {
        c.fillStyle = "#080c1a";
        c.fillRect(left, top, width, height);
        for (const chunk of chunks) {
          if (chunk.x > left+width || chunk.x+chunk.w < left || chunk.y > top+height || chunk.y+chunk.h < top) continue;
          if (stoneTile?.naturalWidth) {
            const roadBottom = chunk.decor?.port?.shore ? chunk.y + chunk.h - 256 : chunk.y + chunk.h;
            const rl = Math.max(left, chunk.x), rr = Math.min(left + width, chunk.x + chunk.w);
            const rt = Math.max(top, chunk.y), rb = Math.min(top + height, roadBottom);
            if (rr - rl > 1 && rb - rt > 1) {
              c.save(); c.beginPath(); c.rect(rl, rt, rr - rl, rb - rt); c.clip();
              tileImage(c, stoneTile, rl, rt, rr, rb);
              c.restore();
            }
          }
          if (chunk.decor?.port?.shore) paintPortShore(c, chunk, region);
        }
        paintPortTransitionSeams(c, chunks, region);
      }
    }
    if (stageId === "sakura-pass") {
      paintSakuraPathDecals(c, left, top, left + width, top + height);
      // Keep the safety limit visible only while the real forest art is absent.
      if (!window.SAKURA_ART?.forestLeft?.naturalWidth || !window.SAKURA_ART?.forestRight?.naturalWidth) {
        c.fillStyle = "rgba(8,10,16,0.78)";
        if (left < 900) c.fillRect(left, top, Math.min(width, 900 - left), height);
        if (left + width > 1800) c.fillRect(Math.max(left, 1800), top, left + width - Math.max(left, 1800), height);
      }
    }
    c.restore();
  }

  function drawGroundBase(chunks, groundKey, stageId = "") {
    const v = window.VIEWPORT?.get() || {scale:1};
    const area = window.VIEWPORT?.worldBoundsAtZoom?.(Math.min(1, window.VIEWPORT?.worldZoom?.() ?? 1)) || worldBounds();
    const pixelScale = Math.fround((v.scale || 1) * (dpr || 1)), x = camX + area.left, y = camY + area.top;
    const cacheMode = window.PORT_PERF?.config?.terrainCache || "original";
    const tilt = tiltK();
    const projected = cacheMode !== "original" && tilt === (window.VIEWPORT?.tiltTargetScale?.() ?? tilt);
    const scaleY = projected ? Math.fround(pixelScale * tilt) : pixelScale;
    const bambooArt = stageId === "bamboo-maze" ? window.BAMBOO_ART : null;
    const kyotoGround = stageId === "hyakki-kyoto" ? window.KYOTO_SCENE_ART?.image("ground-grid") : null;
    const groundImg = kyotoGround || bambooArt?.image("forest-duff") || window.ART?.[groundKey];
    const bambooPath = bambooArt?.image("earth-track");
    const courtImg = window.ART?.ground;
    const toriiImg = window.ART && window.ART.prop_torii;
    const sakuraImg = window.ART && window.ART.prop_sakura;
    const toriiReady = !!(toriiImg && toriiImg.complete && toriiImg.naturalWidth);
    const sakuraReady = !!(sakuraImg && sakuraImg.complete && sakuraImg.naturalWidth);
    const routeStamp = stageId === "hyakki-kyoto" ? window.KYOTO_SCENE_ART?.terrainStamp()
      : stageId === "snow-temple" ? window.SNOW_TEMPLE_ART?.terrainStamp() : window.LATE_STAGE_ART?.forStage(stageId)?.terrainStamp();
    const baseColor = stageId === "snow-temple" ? "#c4c3c5" :
      stageId === "night-town" || !stageId ? "#0e111a" : "#111420";
    const paintFallback = () => {
      surfaceCounts.terrainFallbacks++;
      ctx.save();
      try {
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = baseColor;
        ctx.fillRect(x,y,area.width,area.height);
        paintTerrainRegion(ctx,{left:x,top:y,width:area.width,height:area.height},
          chunks,groundKey,groundImg,toriiImg,toriiReady,sakuraImg,sakuraReady,stageId,bambooPath);
      } finally {
        ctx.restore();
      }
    };
    if (cacheMode === "direct") {
      if (terrainCv) dropTerrainBacking();
      return paintFallback();
    }
    let c = getTerrainContext();
    if (!c) return paintFallback();
    const cached = terrainState;
    // Streaming adds/removes entire 900x600 chunks far outside the painted cache.
    // Do not invalidate visible ground for those offscreen bookkeeping changes.
    const chunksInRegion = (list,left,top,width,height) =>
      list.filter(chunk => chunk.x < left + width && chunk.x + chunk.w > left &&
        chunk.y < top + height && chunk.y + chunk.h > top);
    const currentLocalChunks = cached
      ? chunksInRegion(chunks,cached.left,cached.top,cached.width,cached.height) : [];
    const portBounds = stageId === "rain-port" ? getPortBounds(chunks) : null;
    const boundsStamp = portBounds ? `${portBounds.minY},${portBounds.maxY}` : "";
    const surfaceCand = typeof window.isPortSurfaceCandidateEnabled === "function"
      ? window.isPortSurfaceCandidateEnabled()
      : !!window.PORT_SURFACE_CANDIDATE_ENABLED;
    const portCandidateRoles = surfaceCand
      ? ["stoneV3", "harborSea", "stoneWoodTransition", "stoneReflection", "northCliff"]
      : [];
    // Coast kit images arrive async: keep them in the cache signature so the port terrain
    // rebuilds as soon as the real sea / cliff artwork exists (no stale dark bands).
    const kitCoastRoles = window.isS2GroundKitEnabled?.() ? ["coastSea", "coastCliff"] : [];
    const portRoles = ["stone", "dock", "stoneVar1", "woodVar1", "stoneWoodV2", ...portCandidateRoles, ...kitCoastRoles];
    // Async S2 assets arrive after the first ground frame; include their image readiness
    // in the terrain-cache signature so we never keep showing legacy tiles indefinitely.
    const s2Tiles = window.S2_ART_PROD_CACHE?.tiles;
    // S2 ground kit readiness (dev gate): the terrain cache must rebuild once the async kit
    // candidates exist, otherwise the page would keep showing the legacy fallback tiles.
    const kitStamp = window.isS2GroundKitEnabled?.() ? [
      window.S2_GROUND_KIT_CACHE?.loaded ? "loaded" : "pending",
      ...(window.S2_GROUND_KIT_CACHE?.items || []).map(t => `${t?.id}:${t?._img?.currentSrc || t?._img?.src || ""}:${t?._img?.naturalWidth || 0}`)
    ].join("|") : "";
    const s2Stamp = window.isS2ArtProdEnabled?.() ? [
      window.S2_ART_PROD_CACHE?.loaded ? "loaded" : "pending",
      ...(s2Tiles?.stoneVariants || []),
      ...(s2Tiles?.woodVariants || []),
      ...(s2Tiles?.transitions?.h || []),
      ...(s2Tiles?.transitions?.v || [])
    ].map(t => typeof t === "string" ? t : `${t?.id}:${t?._img?.currentSrc || t?._img?.src || ""}:${t?._img?.naturalWidth || 0}`).join("|") : "";
    const portStamp = stageId === "rain-port"
      ? `cand:${surfaceCand ? 1 : 0}|` + portRoles.map(role => {
          const img = window.PORT_ART?.[role];
          return `${role}:${img?.currentSrc || img?.src || ""}:${img?.naturalWidth || 0}x${img?.naturalHeight || 0}`;
        }).join("|") + `|bounds:${boundsStamp}|s2:${s2Stamp}|kit:${kitStamp}`
      : "";
    const sakuraStamp = stageId === "sakura-pass"
      ? ["dirt", ...SAKURA_PATH_ROLES, "forestLeft", "forestRight"].map(role => {
          const img = window.SAKURA_ART?.[role];
          return `${img?.currentSrc || img?.src || ""}:${img?.naturalWidth || 0}`;
        }).join("|")
      : "";
    const bambooMode = stageId === "bamboo-maze" ? (window.BAMBOO_ART?.mode?.() || "") : "";
    const assetsChanged = !cached || cached.key !== groundKey || cached.stageId !== stageId || cached.portStamp !== portStamp || cached.sakuraStamp !== sakuraStamp || cached.routeStamp !== routeStamp || cached.bambooMode !== bambooMode || cached.image !== groundImg || cached.imageWidth !== (groundImg?.naturalWidth || 0) || cached.courtImage !== courtImg || cached.bambooPath !== bambooPath ||
      cached.pixelScale !== pixelScale || cached.scaleY !== scaleY ||
      // Camera transition varies visible world height on every frame.
      // Cache coverage below, not viewport height equality, governs rebuilds.
      cached.chunks.length !== currentLocalChunks.length ||
      currentLocalChunks.some((chunk,i)=>chunk!==cached.chunks[i]);
    const movedBeyondCache = !assetsChanged && (x < cached.left || y < cached.top ||
      x + area.width > cached.left + cached.width || y + area.height > cached.top + cached.height);
    if (assetsChanged || movedBeyondCache) {
      // Snap origins to physical pixels so the blit and newly painted strips share texel boundaries.
      const left = Math.floor((x - 120) * pixelScale) / pixelScale;
      const top = Math.floor((y - 120) * scaleY) / scaleY;
      const pw = Math.ceil((area.width + 240) * pixelScale);
      const ph = Math.ceil((area.height + 240) * scaleY);
      const resized = terrainCv.width !== pw || terrainCv.height !== ph;
      if (resized) {
        surfaceCounts.terrainResets++;
        if (terrainCv.width !== pw) terrainCv.width = pw;
        if (terrainCv.height !== ph) terrainCv.height = ph;
        c = terrainCv.getContext("2d");
        if (!c || c.isContextLost?.()) {
          deferTerrainRecovery(true);
          return paintFallback();
        }
        terrainCtx = c;
      }
      window.PORT_PERF?.instrument?.(c,"terrain");
      c.setTransform(1,0,0,1,0,0);
      c.globalAlpha = 1;
      c.globalCompositeOperation = "source-over";
      const dx = cached ? Math.round((cached.left - left) * pixelScale) : 0;
      const dy = cached ? Math.round((cached.top - top) * scaleY) : 0;
      const scrollReuse = cacheMode !== "repaint" && movedBeyondCache && !assetsChanged && !resized &&
        Math.abs(dx) < pw && Math.abs(dy) < ph;
      if (scrollReuse) {
        // Same-canvas drawImage uses the pre-operation bitmap; retain painted overlap on a scroll.
        if (!blitTerrain(c, dx, dy)) return paintFallback();
        surfaceCounts.terrainScrollCopies++;
      } else {
        c.clearRect(0,0,pw,ph);
      }
      c.setTransform(pixelScale,0,0,scaleY,-left*pixelScale,-top*scaleY);
      c.imageSmoothingEnabled = false;
      const right=left+pw/pixelScale, bottom=top+ph/scaleY;
      const paint=(rl,rt,rr,rb)=>{
        if(rr-rl<=0.00001 || rb-rt<=0.00001)return;
        c.fillStyle = baseColor;
        c.fillRect(rl, rt, rr - rl, rb - rt);
        paintTerrainRegion(c,{left:rl,top:rt,width:rr-rl,height:rb-rt},
          chunks,groundKey,groundImg,toriiImg,toriiReady,sakuraImg,sakuraReady,stageId,bambooPath);
      };
      if (scrollReuse) {
        const oldRight=cached.left+cached.width, oldBottom=cached.top+cached.height;
        // Scroll reuse may round its copied canvas edge by one device pixel.
        // Repaint a tiny shared strip across OLD and NEW cache territory, so
        // no 1px black vertical/horizontal hairline survives at the boundary.
        const seamBleed = 2 / Math.max(0.01, Math.min(pixelScale,scaleY));
        if(left<cached.left)paint(left,top,Math.min(right,cached.left+seamBleed),bottom);
        if(right>oldRight)paint(Math.max(left,oldRight-seamBleed),top,right,bottom);
        const overlapLeft=Math.max(left,cached.left), overlapRight=Math.min(right,oldRight);
        if(top<cached.top)paint(overlapLeft,top,overlapRight,Math.min(bottom,cached.top+seamBleed));
        if(bottom>oldBottom)paint(overlapLeft,Math.max(top,oldBottom-seamBleed),overlapRight,bottom);
      } else {
        paint(left,top,right,bottom);
      }
      if (c.isContextLost?.()) {
        deferTerrainRecovery();
        return paintFallback();
      }
      groundCacheBuilds++;
      surfaceCounts.terrainPaints++;
      terrainState = {left,top,width:pw/pixelScale,height:ph/scaleY,key:groundKey,stageId,portStamp,sakuraStamp,routeStamp,bambooMode,image:groundImg,
        imageWidth:groundImg?.naturalWidth || 0, courtImage:courtImg,bambooPath,pixelScale,scaleY,viewW:area.width,viewH:area.height,
        chunks:chunksInRegion(chunks,left,top,pw/pixelScale,ph/scaleY)};
    }
    const t = terrainState;
    if (!blitTerrain(ctx,t.left,t.top,t.width,t.height)) return paintFallback();
    if (terrainAttempts) terrainRetryAt = terrainAttempts = 0;
  }

  // 海邊與池塘不再鋪會上下游動的水帶。那幾條會蓋在鳥居上，看起來像燈光在呼吸。
  function drawGround(elapsed, dawnTime, chunks = [], groundKey = "ground", stageId = "", world) {
    drawGroundBase(chunks, groundKey, stageId);
    if (stageId === "rain-port") {
      const portBounds = getPortBounds(chunks);
      if (portBounds) {
        drawPortSceneLayers(elapsed, chunks, portBounds, world);
      }
    }
  }
  function publishNightFloor(sink, view, groundKey, chunks) {
    const image = window.ART?.[groundKey];
    if (!image?.naturalWidth) return sink.unsupported("night-town floor loading");
    const warm = sink.floorAtlas;
    const atlas = image.naturalWidth===512 && image.naturalHeight===512 &&
      (warm && image.src.split("?")[0]===warm.src ? warm : image);
    const size = atlas?.naturalWidth || 512;
    for (let z=Math.floor(view.top/size)*size; z<view.bottom; z+=size) {
      for (let x=Math.floor(view.left/size)*size; x<view.right; x+=size) {
        const key=`floor:${size}:${x},${z}`;
        if (atlas) sink.sprite(null,x+size/2,z+size/2,0,atlas,{dw:size,dh:size},
          {pass:sink.Pass.floor,key,kind:"terrain"});
        else sink.tile(key,x,z,size,image,c=>{
          c.fillStyle="#0e111a";c.fillRect(x,z,size,size);
          paintTerrainRegion(c,{left:x,top:z,width:size,height:size},chunks,groundKey,image,
            null,false,null,false,"night-town",null);
        });
      }
    }
  }
  function portBuildingAt(h,list) {
    const slot=Math.round(h.x/390)+Math.round((h.y-185)/400);
    return list[((slot%list.length)+list.length)%list.length];
  }
  // Project each painted doorway/window/lantern onto the ground in front of it.
  const portLightOffsets={
    building_fish_workshop:-.29,building_port_tavern:-.16,building_port_teahouse:-.21,
    building_port_warehouse:-.06,building_wharf_shop:-.30
  };
  function paintPortHouseLight(c,region,bounds,lights) {
    c.save();
    c.beginPath();
    c.rect(region.left,bounds.minY,region.width,bounds.maxY-bounds.minY);
    c.clip();
    const pool=(x,z,rx,rz,rgb,opacity)=>{
      c.save();c.translate(x,z);c.scale(rx,rz);
      const fade=c.createRadialGradient(0,0,0,0,0,1);
      fade.addColorStop(0,`rgba(${rgb},${opacity})`);
      fade.addColorStop(.43,`rgba(${rgb},${opacity*.27})`);
      fade.addColorStop(1,'transparent');
      c.fillStyle=fade;c.fillRect(-1,-1,2,2);c.restore();
    };
    for(const {x,foot,width,sourceX} of lights){
      pool(x,foot,width*.62,28,'7,16,27',.26);
      c.globalCompositeOperation='screen';
      pool(sourceX,foot+11,48,31,'175,85,32',.17);
      pool(sourceX-4,foot+35,28,52,'187,99,43',.14);
      c.globalCompositeOperation='source-over';
    }
    c.restore();
  }
  const portShoreFrameEnds=[.14,.29,.43,.60,.78,1];
  function publishPortShoreSplash(sink,view,shore,elapsed) {
    const atlas=sink.portShoreArt;
    const stride=440,period=8.4,maxHalfWidth=271,aspect=72/512,tilt=tiltK()||.60;
    if(!atlas||view.bottom<shore-43-2*maxHalfWidth*aspect/tilt||view.top>shore+23)return;
    for(let slot=Math.ceil((view.left-182-maxHalfWidth)/stride);slot<=Math.floor((view.right-82+maxHalfWidth)/stride);slot++){
      const seed=(Math.imul(slot,2654435761)>>>0)%997;
      const x=slot*stride+132+seed%101-50;
      const start=.8+((slot%4+4)%4)*1.65+(seed%19)*.04;
      if(elapsed<start)continue;
      const age=(elapsed-start)%period;
      if(age>=1)continue;
      const width=(246+seed%26)*2,height=width*aspect;
      if(x+width/2<view.left||x-width/2>view.right)continue;
      const frame=portShoreFrameEnds.findIndex(end=>age<end);
      const z=shore-43+65*smooth01(age/.68)-10*smooth01((age-.78)/.22);
      if(z<view.top||z-height/tilt>view.bottom)continue;
      const mutedSplash = isBatchCStage12();
      const alpha=(mutedSplash ? .50 : .84)*smooth01(age/.11)*(1-smooth01((age-.77)/.23));
      sink.sprite(null,x,z,shore-18,atlas,{dx:-width/2,dy:-height,dw:width,dh:height,
        u:(frame%3)/3,v:Math.floor(frame/3)/2,uw:1/3,vh:1/2},
        {pass:sink.Pass.actor,kind:'port-shore-splash',alpha,scaleX:seed%2?-1:1,mutedSplash});
      if(age>=.22&&age<.36)sink.portShoreImpact?.(slot+':'+Math.floor((elapsed-start)/period),x,shore);
    }
  }
  // V0.7 uses the existing bounded terrain painter, not night-town's single atlas.
  function publishPortFloor(sink, view, groundKey, chunks, elapsed, world) {
    const bounds=getPortBounds(chunks), cache=window.S2_ART_PROD_CACHE;
    if(!bounds || !cache?.finished || !cache.loaded || cache.loadError) return sink.unsupported('rain-port art loading/error');
    const tiles=cache.tiles;
    const images=[...tiles.stoneVariants,...tiles.woodVariants,...tiles.transitions.h,...tiles.transitions.v,...(cache.environment||[])];
    const stamp=[bounds.minY,bounds.maxY,...images.map(t=>`${t.id}:${t._img?.currentSrc||t._img?.src}:${t._img?.naturalWidth||0}`),
      ...['harborSea','northCliff','stone','dock'].map(key=>`${window.PORT_ART?.[key]?.src}:${window.PORT_ART?.[key]?.naturalWidth||0}`)].join('|');
    const size=512,pad=12,water=sink.portWater===true;
    const night=sink.portNight===true;
    const buildings=night?(window.getS2Buildings?.()||[]):[];
    const lights=night?chunks.flatMap(chunk=>(chunk.houses||[]).map(h=>{
      const building=buildings.length?portBuildingAt(h,buildings):null;
      const width=clamp(building?.displaySize?.width??160,145,165);
      const approved=(sink.portHouseArt?.[building?.id]||building?._img)?.naturalWidth;
      const offset=approved?(portLightOffsets[building.id]??-.12):-.12;
      return {x:h.x,foot:h.y+48,width,sourceX:h.x+offset*width};
    })):[];
    for(let z=Math.floor(view.top/size)*size;z<view.bottom;z+=size)for(let x=Math.floor(view.left/size)*size;x<view.right;x+=size){
      const localChunks=chunks.filter(c=>c.x<x+size+pad&&c.x+c.w>x-pad&&c.y<z+size+pad&&c.y+c.h>z-pad);
      const region={left:x-pad,top:z-pad,width:size+2*pad,height:size+2*pad};
      const localLights=lights.filter(l=>l.x+103>region.left&&l.x-103<x+size+pad&&
        l.foot+87>region.top&&l.foot-28<z+size+pad&&z+size+pad>bounds.minY&&z-pad<bounds.maxY);
      const revision='seam-v4|'+(water?'water|':'static|')+stamp+'|'+localChunks.map(c=>`${c.x},${c.y}`).join(';')+
        localLights.map(({x,foot,width,sourceX})=>`|light:${x},${foot},${width},${sourceX}`).join('');
      sink.tile(`port-floor:${x},${z}`,x,z,size,revision,c=>{
        paintTerrainRegion(c,region,chunks,groundKey,null,null,false,null,false,'rain-port',null,true,water);
        if(localLights.length)paintPortHouseLight(c,region,bounds,localLights);
      },pad);
    }
    if(water && view.top<bounds.minY+40){
      const environment=window.getS2Environment?.()||[];
      const cliff=environment.find(e=>e.id==='cliff_north_rock')?._img;
      const sea=environment.find(e=>e.id==='surface_sea_canonical')?._img;
      const drawReef=(img,x,foot,w,h,high,scaleX=1)=>{
        sink.sprite(null,x,foot,foot,img,{dx:-w/2,dy:-h,dw:w,dh:h},{
          pass:sink.Pass.actor,kind:'port-coast-rock',scaleX,portHighReef:high
        });
      };
      const mixed=sink.portReefMixed&&forPortMixedReefs(view,bounds.minY,sea,cliff,sink.portReefArt,drawReef);
      const seamReefs=sink.portReefSeams&&forPortSeamReefs(view,bounds.minY,sea,sink.portReefArt,(img,x,foot,w,h)=>drawReef(img,x,foot,w,h,false));
      if(!mixed&&!seamReefs)forPortCliffs(view.left,view.right,bounds.minY,cliff,(img,x,foot,w,h,slot)=>{
        const variant=((slot%3)+3)%3,scale=[.86,1,.94][variant];
        const candidate=!sink.portReefMixed&&sink.portReefArt?.[variant];
        const art=candidate?.naturalWidth&&candidate.naturalHeight?candidate:img;
        // Keep B2R1 world slots and foot anchors. New silhouettes use their own aspect ratio.
        const width=w*scale,height=(candidate?.naturalWidth?w*art.naturalHeight/art.naturalWidth:h)*(tiltK()||.60)*scale;
        const anchor=foot-[12,0,20][variant];
        if(x+width/2<view.left||x-width/2>view.right||anchor-height/(tiltK()||.60)>view.bottom)return;
        drawReef(art,x,anchor,width,height,!candidate,candidate?1:variant===1?-1:1);
      });
    }
    if(water&&sink.portShoreSplash&&allowsMotion())publishPortShoreSplash(sink,view,bounds.minY,elapsed);
    drawS2BuildingsAndProps(ctx,chunks,view.left-240,view.right+240,bounds.minY,bounds.maxY,elapsed,allowsMotion(),world,sink);
  }
  // Stage 3 HD-2D floor uses the existing dirt tile and stone-path decals.
  // A missing file falls back; a file still loading waits without locking Canvas.
  function publishSakuraFloor(sink, view, groundKey, chunks) {
    const dirt = window.SAKURA_ART?.dirt;
    if (!dirt?.naturalWidth) {
      const status = window.SAKURA_ART_STATUS?.dirt;
      if (status === "candidate_not_imported" || status === "ASSET_PENDING") sink.unsupported("sakura-pass floor missing");
      return;
    }
    const size = 512, pad = 12;
    const stamp = ["dirt", ...SAKURA_PATH_ROLES].map(role => {
      const img = window.SAKURA_ART?.[role];
      return `${img?.currentSrc || img?.src || ""}:${img?.naturalWidth || 0}`;
    }).join("|");
    for (let z = Math.floor(view.top / size) * size; z < view.bottom; z += size) {
      for (let x = Math.floor(view.left / size) * size; x < view.right; x += size) {
        const region = {left: x - pad, top: z - pad, width: size + 2 * pad, height: size + 2 * pad};
        sink.tile(`sakura-floor:${x},${z}`, x, z, size, `sakura-floor|${stamp}|${x},${z}`, c => {
          c.fillStyle = "#111420";
          c.fillRect(region.left, region.top, region.width, region.height);
          paintTerrainRegion(c, region, chunks, groundKey, null, null, false, null, false, "sakura-pass", null);
        }, pad);
      }
    }
  }
  // V0.9 S5 hyakki-kyoto DEV floor: the bounded 3x3 market reuses the Canvas
  // terrain painter (per-chunk ground tiles, ground props, perimeter ground
  // outside the 3x3 grid). Missing art waits silently like the sakura floor;
  // it never substitutes another stage's floor.
  function publishKyotoFloor(sink, view, groundKey, chunks) {
    const art = window.KYOTO_SCENE_ART;
    const stamp = art?.terrainStamp?.() || 0;
    if (!stamp) return;
    const size = 512, pad = 12;
    const chunkStamp = (chunks || []).map(c => `${c.x},${c.y}:${c.routeTerrain}`).join(';');
    for (let z = Math.floor(view.top / size) * size; z < view.bottom; z += size) {
      for (let x = Math.floor(view.left / size) * size; x < view.right; x += size) {
        const region = {left: x - pad, top: z - pad, width: size + 2 * pad, height: size + 2 * pad};
        sink.tile(`kyoto-floor:${x},${z}`, x, z, size, `kyoto-floor|${stamp}|${chunkStamp}|${x},${z}`, c => {
          c.fillStyle = "#111420";
          c.fillRect(region.left, region.top, region.width, region.height);
          paintTerrainRegion(c, region, chunks, groundKey, null, null, false, null, false, "hyakki-kyoto", null);
        }, pad);
      }
    }
  }
  // V0.10 S6 snow-temple DEV floor: unbounded seeded chunks reuse the same
  // Canvas terrain painter (per-chunk snow variants + steps/ice-patch ground
  // props). Missing art waits silently like the kyoto floor.
  function publishSnowFloor(sink, view, groundKey, chunks) {
    const art = window.SNOW_TEMPLE_ART;
    const stamp = art?.terrainStamp?.() || 0;
    if (!stamp) return;
    const size = 512, pad = 12;
    const chunkStamp = (chunks || []).map(c => `${c.x},${c.y}:${c.routeTerrain}`).join(';');
    for (let z = Math.floor(view.top / size) * size; z < view.bottom; z += size) {
      for (let x = Math.floor(view.left / size) * size; x < view.right; x += size) {
        const region = {left: x - pad, top: z - pad, width: size + 2 * pad, height: size + 2 * pad};
        sink.tile(`snow-floor:${x},${z}`, x, z, size, `snow-floor|${stamp}|${chunkStamp}|${x},${z}`, c => {
          c.fillStyle = "#c4c3c5";
          c.fillRect(region.left, region.top, region.width, region.height);
          paintTerrainRegion(c, region, chunks, groundKey, null, null, false, null, false, "snow-temple", null);
        }, pad);
      }
    }
  }
  // V0.11 S7 spirit-ferry DEV floor: unbounded seeded chunks reuse the same
  // Canvas terrain painter as snow/kyoto (per-chunk ferry ground variants,
  // reeds/shore-ridge/floating-deck ground props, ferry-water corners baked
  // into the terrain tiles). This deliberately does NOT use the rain-port
  // bounded-terrain/sea-band/wave machinery; riverbank shores and the ferry
  // path stay exactly as Canvas paints them. Missing art waits silently.
  function publishFerryFloor(sink, view, groundKey, chunks) {
    const art = window.LATE_STAGE_ART?.forStage("spirit-ferry");
    const stamp = art?.terrainStamp?.() || 0;
    if (!stamp) return;
    const size = 512, pad = 12;
    const chunkStamp = (chunks || []).map(c => `${c.x},${c.y}:${c.routeTerrain}`).join(';');
    for (let z = Math.floor(view.top / size) * size; z < view.bottom; z += size) {
      for (let x = Math.floor(view.left / size) * size; x < view.right; x += size) {
        const region = {left: x - pad, top: z - pad, width: size + 2 * pad, height: size + 2 * pad};
        sink.tile(`ferry-floor:${x},${z}`, x, z, size, `ferry-floor|${stamp}|${chunkStamp}|${x},${z}`, c => {
          c.fillStyle = "#24302c";
          c.fillRect(region.left, region.top, region.width, region.height);
          paintTerrainRegion(c, region, chunks, groundKey, null, null, false, null, false, "spirit-ferry", null);
        }, pad);
      }
    }
  }
  // V0.12 S8 yomi DEV floor: unbounded seeded chunks reuse the same Canvas
  // terrain painter (per-chunk basalt/ash ground variants + stone-bridge /
  // spider-lilies / broken-flagstone ground props baked into the tiles), so
  // the readable dark ground stays pixel-identical to Canvas. The tile base
  // is dark ink so seams never flash bright. Missing art waits silently.
  function publishYomiFloor(sink, view, groundKey, chunks) {
    const art = window.LATE_STAGE_ART?.forStage("yomi");
    const stamp = art?.terrainStamp?.() || 0;
    if (!stamp) return;
    const size = 512, pad = 12;
    const chunkStamp = (chunks || []).map(c => `${c.x},${c.y}:${c.routeTerrain}`).join(';');
    for (let z = Math.floor(view.top / size) * size; z < view.bottom; z += size) {
      for (let x = Math.floor(view.left / size) * size; x < view.right; x += size) {
        const region = {left: x - pad, top: z - pad, width: size + 2 * pad, height: size + 2 * pad};
        sink.tile(`yomi-floor:${x},${z}`, x, z, size, `yomi-floor|${stamp}|${chunkStamp}|${x},${z}`, c => {
          c.fillStyle = "#15161d";
          c.fillRect(region.left, region.top, region.width, region.height);
          paintTerrainRegion(c, region, chunks, groundKey, null, null, false, null, false, "yomi", null);
        }, pad);
      }
    }
  }
  const SAKURA_HOUSE_VARIANTS = Object.freeze({
    shrine_pavilion: ["pavilion", "神社"],
    s3_tea_house: ["teaHouse", "山道茶屋"],
    s3_mountain_house: ["mountainHouse", "山宿"],
    s3_storehouse: ["storehouse", "山倉"],
    s3_worship_hall: ["worshipHall", "拜殿"]
  });
  function sakuraImageBox(img, w, h) {
    const rect = img.sakuraSourceRect;
    const box = {dx: -w / 2, dy: -h, dw: w, dh: h};
    if (rect?.sw > 0 && rect?.sh > 0 && img.naturalWidth && img.naturalHeight) {
      box.u = rect.sx / img.naturalWidth;
      box.v = rect.sy / img.naturalHeight;
      box.uw = rect.sw / img.naturalWidth;
      box.vh = rect.sh / img.naturalHeight;
    }
    return box;
  }
  function sakuraHouseMetrics(img) {
    const rect = img.sakuraSourceRect;
    const aspect = rect?.sw ? rect.sh / rect.sw : img.naturalHeight / img.naturalWidth;
    const tiltFactor = clamp((1 - (tiltK() || 1)) / 0.4, 0, 1);
    const bw = Math.min(166, 175 / aspect);
    const bh = bw * aspect * (1 + tiltFactor * 0.06);
    return {bw, bh};
  }
  function publishSakuraHouse(sink, h) {
    const [role, title] = SAKURA_HOUSE_VARIANTS[h.bType] || SAKURA_HOUSE_VARIANTS.shrine_pavilion;
    const img = window.SAKURA_ART?.[role]?.naturalWidth ? window.SAKURA_ART[role] : window.SAKURA_ART?.pavilion;
    if (!img?.naturalWidth) return {title, pending: true};
    const {bw, bh} = sakuraHouseMetrics(img);
    const foot = h.y + 48;
    sink.shadow(h.x, foot, Math.round(bw * 0.42), 12, .38);
    sink.sprite(h, h.x, foot, foot, img, sakuraImageBox(img, bw, bh), {
      kind: "sakura-house", key: `${h.bType}:${h.x},${h.y}`
    });
    return {title, foot, bw, bh};
  }
  function publishSakuraScenery(sink, actor, pads) {
    if (actor.forest) {
      const tree = actor.forest, img = window.SAKURA_ART?.[tree.role];
      if (!img?.naturalWidth) return;
      const rect = img.sakuraSourceRect;
      const w = tree.width, h = w * (rect?.sw ? rect.sh / rect.sw : img.naturalHeight / img.naturalWidth);
      if (coversAnswerPads(pads, tree.x, tree.y, w + Math.abs(Math.sin(tree.lean || 0)) * h * 2, h, 0)) return;
      sink.shadow(tree.x, tree.y, Math.round(w * 0.22), 10, .28);
      sink.sprite(null, tree.x, tree.y, tree.y, img, sakuraImageBox(img, w, h), {
        kind: "sakura-forest", scaleX: tree.flip ? -1 : 1, angle: tree.lean || 0,
        key: `${tree.role}:${Math.round(tree.x)},${Math.round(tree.y)}`
      });
      return;
    }
    if (actor.ancient) {
      const tree = actor.ancient, img = window.SAKURA_ART?.ancientSakura;
      if (!img?.naturalWidth) return;
      const dw = 156, rect = img.sakuraSourceRect;
      const dh = dw * (rect?.sw ? rect.sh / rect.sw : img.naturalHeight / img.naturalWidth);
      if (coversAnswerPads(pads, tree.x, tree.y, dw, dh, 0)) return;
      sink.shadow(tree.x, tree.y, 34, 12, .28);
      sink.sprite(tree, tree.x, tree.y, tree.y, img, sakuraImageBox(img, dw, dh), {
        kind: "sakura-ancient", key: `ancient:${tree.x},${tree.y}`
      });
      return;
    }
    if (actor.sakuraProp) {
      const prop = actor.sakuraProp, img = window.SAKURA_ART?.[prop.kind];
      if (!img?.naturalWidth) return;
      const widths = {stoneLantern: 55, torii: 142, fence: 118, marker: 60, mossRocks: 98};
      const bw = widths[prop.kind] || 84, rect = img.sakuraSourceRect;
      const height = bw * (rect?.sw ? rect.sh / rect.sw : img.naturalHeight / img.naturalWidth);
      if (coversAnswerPads(pads, prop.x, prop.y, bw, height, 0)) return;
      sink.shadow(prop.x, prop.y, bw * 0.24, 9, .24);
      sink.sprite(prop, prop.x, prop.y, prop.y, img, sakuraImageBox(img, bw, height), {
        kind: "sakura-prop", key: `${prop.kind}:${prop.x},${prop.y}`
      });
    }
  }
  // V0.9 S5: kyoto market houses keep the Canvas foot anchor (h.y+48), the
  // KYOTO_HOUSE_ART widths and the upright sign placement; the body is a lit
  // solid so paper-lantern point lights and the sun shade fall on it.
  function publishKyotoHouse(sink, h, viewer = null, opts = {}) {
    const style = KYOTO_HOUSE_ART[h.bType];
    if (!style) return null;
    const [role, width] = style;
    const foot = h.footY ?? h.y + 48;
    const title = ROUTE_HOUSE_NAMES[h.bType];
    const img = window.KYOTO_SCENE_ART?.image(role);
    if (!img?.naturalWidth) return {title, foot, bw: width, pending: true};
    const bh = width * img.naturalHeight / img.naturalWidth;
    sink.shadow(h.x, foot, Math.round(width * .42), 12, .38);
    // S5 R2 candidate (opt-in): tighter grounding shadow + local fade punch when
    // the viewer stands behind this house, mirroring the generic house logic.
    // Default (no opts.candidate) keeps the original single shadow and alpha 1.
    // Muse A refinement: the R2 punch (ru 78, strength .72) still left the
    // viewer's lower body reading as standing on the eave; widen/strengthen
    // the same candidate-only punch (ru 96, strength .85). Formula otherwise
    // identical, so default and front-viewer rows are unchanged.
    const candidate = opts.candidate === true && viewer && Number.isFinite(viewer.x) && Number.isFinite(viewer.y);
    let alpha = 1, localFade = null;
    if (candidate) {
      sink.shadow(h.x, foot, Math.round(width * .30), 7, .48);
      const behind = (foot - viewer.y) * tiltK();
      const overlapAmt = clamp(Math.min((width * .5 - Math.abs(h.x - viewer.x)) / 22,
        (bh + 18 - behind) / 24, behind / 12), 0, 1);
      if (overlapAmt > 0) localFade = {u: .5 + (viewer.x - h.x) / width, v: (behind + 40) / bh,
        ru: 96 / width, aspect: bh / width, strength: .85 * overlapAmt};
    }
    sink.sprite(h, h.x, foot, foot, img, {dw: width, dh: bh}, candidate
      ? {kind: "building", key: `${role}:${h.x},${h.y}`, alpha, localFade}
      : {kind: "building", key: `${role}:${h.x},${h.y}`});
    return candidate ? {title, foot, bw: width, bh, alpha, localFade} : {title, foot, bw: width, bh};
  }
  const KYOTO_LANTERN_KINDS = new Set(["kyoto-stone-lantern", "kyoto-double-lantern", "kyoto-lantern-stand"]);
  function kyotoLanternProp(prop) {
    return !!prop && KYOTO_LANTERN_KINDS.has(prop.kind);
  }
  // Mirrors drawRouteProp: same raster, foot anchor and translucency when a
  // tall prop covers the viewer/boss or an active answer pad. Lantern props
  // reuse the shared prop_lantern glow hook in the HD-2D runtime.
  const KYOTO_WIDE_FADE_KINDS = new Set(["kyoto-block-frontage", "kyoto-block-wall", "kyoto-rear-townhouses"]);
  function publishKyotoProp(sink, prop, viewer, bosses, answerPads = null, opts = {}) {
    if (!prop?.kind?.startsWith("kyoto-")) return false;
    const image = routePropImage(prop.kind);
    if (!image?.naturalWidth) return false;
    // S5 R2 candidate (opt-in): wide street frontages fade like tall props when
    // the viewer/boss is behind them. Default behaviour is unchanged.
    const tall = prop.kind === "kyoto-three-tier-pagoda" ||
      (opts.wideFade === true && KYOTO_WIDE_FADE_KINDS.has(prop.kind)) ||
      image.naturalHeight > image.naturalWidth * 1.7;
    const projectedHeight = prop.width * image.naturalHeight / image.naturalWidth / tiltK();
    const behind = actor => actor && Math.abs(actor.x - prop.x) < prop.width * .54 &&
      actor.y < prop.y && prop.y - actor.y < projectedHeight;
    let alpha = 1;
    if (coversAnswerPads(answerPads, prop.x, prop.y, prop.width, projectedHeight * tiltK(), projectedHeight * tiltK() * .04)) alpha = .16;
    else if (tall && (behind(viewer) || bosses?.some(behind))) alpha = .36;
    // Muse A candidate refinement: wide street frontages published no
    // grounding shadow at all, so the facade/street seam read as a flat
    // cut-out. Under the existing wideFade opt-in only, add the same tight
    // contact shadow houses/lanterns use. Default publishes none.
    if (opts.wideFade === true && KYOTO_WIDE_FADE_KINDS.has(prop.kind))
      sink.shadow(prop.x, prop.y, Math.round(prop.width * .42), 10, .40);
    const h = prop.width * image.naturalHeight / image.naturalWidth;
    sink.sprite(prop, prop.x, prop.y, prop.y, image, {dw: prop.width, dh: h}, {
      kind: "scenery", alpha,
      key: `${kyotoLanternProp(prop) ? "prop_lantern" : prop.kind}:${prop.x},${prop.y}`
    });
    return true;
  }
  // V0.10 S6: snow-temple shrine/temple keep the Canvas foot anchor (h.y+48)
  // and SNOW_HOUSE_ART widths; lit solid body like kyoto houses.
  function publishSnowHouse(sink, h, viewer = null, opts = {}) {
    const style = SNOW_HOUSE_ART[h.bType];
    if (!style) return null;
    const [role, width] = style;
    const foot = h.footY ?? h.y + 48;
    const title = ROUTE_HOUSE_NAMES[h.bType];
    const img = window.SNOW_TEMPLE_ART?.image(role);
    if (!img?.naturalWidth) return {title, foot, bw: width, pending: true};
    const bh = width * img.naturalHeight / img.naturalWidth;
    sink.shadow(h.x, foot, Math.round(width * .42), 12, .38);
    // S6 R2 candidate (opt-in): tighter grounding shadow + local fade punch when
    // the viewer stands behind this shrine/temple eaves, mirroring the S5 R2
    // kyoto house logic. Default (no opts.candidate) keeps the original v10.
    const candidate = opts.candidate === true && viewer && Number.isFinite(viewer.x) && Number.isFinite(viewer.y);
    let alpha = 1, localFade = null;
    if (candidate) {
      sink.shadow(h.x, foot, Math.round(width * .30), 7, .48);
      const behind = (foot - viewer.y) * tiltK();
      const overlapAmt = clamp(Math.min((width * .5 - Math.abs(h.x - viewer.x)) / 22,
        (bh + 18 - behind) / 24, behind / 12), 0, 1);
      if (overlapAmt > 0) localFade = {u: .5 + (viewer.x - h.x) / width, v: (behind + 40) / bh,
        ru: 78 / width, aspect: bh / width, strength: .72 * overlapAmt};
    }
    sink.sprite(h, h.x, foot, foot, img, {dw: width, dh: bh}, candidate
      ? {kind: "building", key: `${role}:${h.x},${h.y}`, alpha, localFade}
      : {kind: "building", key: `${role}:${h.x},${h.y}`});
    return candidate ? {title, foot, bw: width, bh, alpha, localFade} : {title, foot, bw: width, bh};
  }
  const SNOW_LANTERN_KINDS = new Set(["snow-stone-lantern", "snow-paper-lantern"]);
  function snowLanternProp(prop) {
    return !!prop && SNOW_LANTERN_KINDS.has(prop.kind);
  }
  // Mirrors drawRouteProp for snow- props: same raster, foot anchor and
  // translucency (tall octagonal shrine .36, answer-pad .16). Lantern props
  // reuse the shared prop_lantern glow hook in the HD-2D runtime.
  // S6 R2 candidate (opt-in): wide temple gates/landmarks occlude like tall
  // props, and stone/paper lanterns gain a tight grounding shadow on snow.
  const SNOW_WIDE_FADE_KINDS = new Set(["snow-torii", "snow-bridge", "snow-ice-cliff"]);
  function publishSnowProp(sink, prop, viewer, bosses, answerPads = null, opts = {}) {
    if (!prop?.kind?.startsWith("snow-")) return false;
    const image = routePropImage(prop.kind);
    if (!image?.naturalWidth) return false;
    const tall = prop.kind === "snow-octagonal-shrine" ||
      (opts.wideFade === true && SNOW_WIDE_FADE_KINDS.has(prop.kind)) ||
      image.naturalHeight > image.naturalWidth * 1.7;
    const projectedHeight = prop.width * image.naturalHeight / image.naturalWidth / tiltK();
    const behind = actor => actor && Math.abs(actor.x - prop.x) < prop.width * .54 &&
      actor.y < prop.y && prop.y - actor.y < projectedHeight;
    let alpha = 1;
    if (coversAnswerPads(answerPads, prop.x, prop.y, prop.width, projectedHeight * tiltK(), projectedHeight * tiltK() * .04)) alpha = .16;
    else if (tall && (behind(viewer) || bosses?.some(behind))) alpha = .36;
    if (opts.candidate === true && snowLanternProp(prop))
      sink.shadow(prop.x, prop.y, Math.round(prop.width * .30), 6, .45);
    const h = prop.width * image.naturalHeight / image.naturalWidth;
    sink.sprite(prop, prop.x, prop.y, prop.y, image, {dw: prop.width, dh: h}, {
      kind: "scenery", alpha,
      key: `${snowLanternProp(prop) ? "prop_lantern" : prop.kind}:${prop.x},${prop.y}`
    });
    return true;
  }
  // V0.11 S7: ferry houses (ticket/mail/shelter/boathouse/inn) keep the Canvas
  // foot anchor (h.y+48) and LATE_STAGE_ART house widths; lit solid body.
  function publishFerryHouse(sink, h, viewer = null, opts = {}) {
    const art = window.LATE_STAGE_ART?.forStage("spirit-ferry");
    const style = art?.house?.(h.bType);
    if (!style) return null;
    const [role, width] = style;
    const foot = h.footY ?? h.y + 48;
    const title = ROUTE_HOUSE_NAMES[h.bType];
    const img = art.image(role);
    if (!img?.naturalWidth) return {title, foot, bw: width, pending: true};
    const bh = width * img.naturalHeight / img.naturalWidth;
    sink.shadow(h.x, foot, Math.round(width * .42), 12, .38);
    // S7 R2 candidate (opt-in): tighter grounding shadow + local fade punch when
    // the viewer stands behind this riverbank house, mirroring the S5/S6 R2
    // house logic. Default (no opts.candidate) keeps the original v11.
    const candidate = opts.candidate === true && viewer && Number.isFinite(viewer.x) && Number.isFinite(viewer.y);
    let alpha = 1, localFade = null;
    if (candidate) {
      sink.shadow(h.x, foot, Math.round(width * .30), 7, .48);
      const behind = (foot - viewer.y) * tiltK();
      const overlapAmt = clamp(Math.min((width * .5 - Math.abs(h.x - viewer.x)) / 22,
        (bh + 18 - behind) / 24, behind / 12), 0, 1);
      if (overlapAmt > 0) localFade = {u: .5 + (viewer.x - h.x) / width, v: (behind + 40) / bh,
        ru: 78 / width, aspect: bh / width, strength: .72 * overlapAmt};
    }
    sink.sprite(h, h.x, foot, foot, img, {dw: width, dh: bh}, candidate
      ? {kind: "building", key: `${role}:${h.x},${h.y}`, alpha, localFade}
      : {kind: "building", key: `${role}:${h.x},${h.y}`});
    return candidate ? {title, foot, bw: width, bh, alpha, localFade} : {title, foot, bw: width, bh};
  }
  const FERRY_LANTERN_KINDS = new Set(["ferry-lantern-post", "ferry-spirit-lantern", "ferry-caged-lamp"]);
  function ferryLanternProp(prop) {
    return !!prop && FERRY_LANTERN_KINDS.has(prop.kind);
  }
  // Mirrors drawRouteProp for ferry- props: same raster, foot anchor and
  // translucency (ferry tall props are width>=100 or aspect>1.7 -> .36,
  // answer-pad -> .16). Lantern props reuse the shared prop_lantern glow hook.
  // S7 R2 candidate (opt-in): boats gain a grounding shadow on water/bank so
  // hull and ground separate; default publishes no added shadow (Canvas parity).
  // S7 R3 candidate only: plank stacks on the bank get the same grounding
  // shadow so the wood/bank seam separates; the baked deck-band terrain and
  // floating-deck ground prop stay exactly as Canvas paints them.
  const FERRY_BOAT_KINDS = new Set(["ferry-covered-ferry", "ferry-empty-boat", "ferry-plank-stack"]);
  function publishFerryProp(sink, prop, viewer, bosses, answerPads = null, opts = {}) {
    if (!prop?.kind?.startsWith("ferry-")) return false;
    const image = routePropImage(prop.kind);
    if (!image?.naturalWidth) return false;
    const tall = (/^ferry-/.test(prop.kind) && prop.width >= 100) ||
      image.naturalHeight > image.naturalWidth * 1.7;
    const projectedHeight = prop.width * image.naturalHeight / image.naturalWidth / tiltK();
    const behind = actor => actor && Math.abs(actor.x - prop.x) < prop.width * .54 &&
      actor.y < prop.y && prop.y - actor.y < projectedHeight;
    let alpha = 1;
    if (coversAnswerPads(answerPads, prop.x, prop.y, prop.width, projectedHeight * tiltK(), projectedHeight * tiltK() * .04)) alpha = .16;
    else if (tall && (behind(viewer) || bosses?.some(behind))) alpha = .36;
    if (opts.candidate === true && FERRY_BOAT_KINDS.has(prop.kind))
      sink.shadow(prop.x, prop.y, Math.round(prop.width * .42), 9, .42);
    const h = prop.width * image.naturalHeight / image.naturalWidth;
    sink.sprite(prop, prop.x, prop.y, prop.y, image, {dw: prop.width, dh: h}, {
      kind: "scenery", alpha,
      key: `${ferryLanternProp(prop) ? "prop_lantern" : prop.kind}:${prop.x},${prop.y}`
    });
    return true;
  }
  // V0.12 S8: yomi houses (pavilion/palace) keep the Canvas foot anchor
  // (h.y+48) and LATE_STAGE_ART house widths; lit solid body.
  function publishYomiHouse(sink, h, viewer = null, opts = {}) {
    const art = window.LATE_STAGE_ART?.forStage("yomi");
    const style = art?.house?.(h.bType);
    if (!style) return null;
    const [role, width] = style;
    const foot = h.footY ?? h.y + 48;
    const title = ROUTE_HOUSE_NAMES[h.bType];
    const img = art.image(role);
    if (!img?.naturalWidth) return {title, foot, bw: width, pending: true};
    const bh = width * img.naturalHeight / img.naturalWidth;
    sink.shadow(h.x, foot, Math.round(width * .42), 12, .38);
    // S8 R2 candidate (opt-in): tighter grounding shadow + local fade punch when
    // the viewer stands behind this pavilion/palace, mirroring the S5 R2 house.
    // Default (no opts.candidate) keeps the original lit solid body (no fade).
    const candidate = opts.candidate === true && viewer && Number.isFinite(viewer.x) && Number.isFinite(viewer.y);
    let alpha = 1, localFade = null;
    if (candidate) {
      sink.shadow(h.x, foot, Math.round(width * .30), 7, .48);
      const behind = (foot - viewer.y) * tiltK();
      const overlapAmt = clamp(Math.min((width * .5 - Math.abs(h.x - viewer.x)) / 22,
        (bh + 18 - behind) / 24, behind / 12), 0, 1);
      if (overlapAmt > 0) localFade = {u: .5 + (viewer.x - h.x) / width, v: (behind + 40) / bh,
        ru: 78 / width, aspect: bh / width, strength: .72 * overlapAmt};
    }
    sink.sprite(h, h.x, foot, foot, img, {dw: width, dh: bh}, candidate
      ? {kind: "building", key: `${role}:${h.x},${h.y}`, alpha, localFade}
      : {kind: "building", key: `${role}:${h.x},${h.y}`});
    return candidate ? {title, foot, bw: width, bh, alpha, localFade} : {title, foot, bw: width, bh};
  }
  const YOMI_LANTERN_KINDS = new Set(["yomi-lantern-post", "yomi-brazier"]);
  function yomiLanternProp(prop) {
    return !!prop && YOMI_LANTERN_KINDS.has(prop.kind);
  }
  // Mirrors drawRouteProp for yomi- props: same raster, foot anchor and
  // translucency (yomi tall props are width>=100 or aspect>1.7 -> .36,
  // answer-pad -> .16). The blood moon keeps the Canvas direct-draw rule
  // (.48 * victory-dawn fade, drawn with no viewer/pads so it never
  // occludes or dims for answer pads). Lantern posts and braziers reuse
  // the shared prop_lantern glow hook.
  function publishYomiProp(sink, prop, viewer, bosses, answerPads = null, opacity = 1, opts = {}) {
    if (!prop?.kind?.startsWith("yomi-")) return false;
    const image = routePropImage(prop.kind);
    if (!image?.naturalWidth) return false;
    const h = prop.width * image.naturalHeight / image.naturalWidth;
    if (prop.kind === "yomi-moon") {
      if (opacity <= 0) return true;
      // Canvas draws the moon before every actor (a sky backdrop), so its
      // sort depth sits behind all actors while its footprint stays put.
      // S8 R2 candidate only: .58 compensates the HD lit-sprite dimming that
      // made the disc read paler than Canvas; sort depth/footprint unchanged.
      sink.sprite(prop, prop.x, prop.y, prop.y - 100000, image, {dw: prop.width, dh: h}, {
        kind: "scenery", alpha: (opts.candidate === true ? .58 : .48) * opacity,
        key: `${prop.kind}:${prop.x},${prop.y}`
      });
      return true;
    }
    const tall = prop.width >= 100 || image.naturalHeight > image.naturalWidth * 1.7;
    const projectedHeight = h / tiltK();
    const behind = actor => actor && Math.abs(actor.x - prop.x) < prop.width * .54 &&
      actor.y < prop.y && prop.y - actor.y < projectedHeight;
    let alpha = 1;
    if (coversAnswerPads(answerPads, prop.x, prop.y, prop.width, projectedHeight * tiltK(), projectedHeight * tiltK() * .04)) alpha = .16;
    else if (tall && (behind(viewer) || bosses?.some(behind))) alpha = .36;
    sink.sprite(prop, prop.x, prop.y, prop.y, image, {dw: prop.width, dh: h}, {
      kind: "scenery", alpha,
      key: `${yomiLanternProp(prop) ? "prop_lantern" : prop.kind}:${prop.x},${prop.y}`
    });
    return true;
  }
  // S4 V0.9-AB HD-2D DEV floor: reuse the Canvas terrain painter (forest-duff
  // tiles + earth-track trails via paintTerrainRegion) so the candidate
  // ground stays pixel-identical to Canvas. Missing art waits silently.
  function publishBambooFloor(sink, view, groundKey, chunks) {
    const ground = window.BAMBOO_ART?.image("forest-duff");
    if (!ground?.naturalWidth) return;
    const track = window.BAMBOO_ART?.image("earth-track");
    const stamp = [ground, track].map(img =>
      `${img?.currentSrc || img?.src || ""}:${img?.naturalWidth || 0}`).join("|") +
      `|${window.BAMBOO_ART?.mode?.() || ""}`;
    const size = 512, pad = 12;
    for (let z = Math.floor(view.top / size) * size; z < view.bottom; z += size) {
      for (let x = Math.floor(view.left / size) * size; x < view.right; x += size) {
        const region = {left: x - pad, top: z - pad, width: size + 2 * pad, height: size + 2 * pad};
        sink.tile(`bamboo-floor:${x},${z}`, x, z, size, `bamboo-floor|${stamp}|${x},${z}`, c => {
          c.fillStyle = "#16211a";
          c.fillRect(region.left, region.top, region.width, region.height);
          paintTerrainRegion(c, region, chunks, groundKey, ground, null, false, null, false, "bamboo-maze", track);
        }, pad);
      }
    }
  }
  // S4 houses keep the Canvas foot anchor (h.y+48) and widths (tea 178 /
  // produce 170); the V0.9-AB candidate rotates five equal-ratio buildings
  // over the existing stations (sign text still from bType).
  function publishBambooHouse(sink, h) {
    if (h.bType !== "bamboo_tea_house" && h.bType !== "bamboo_produce_house") return null;
    const foot = h.footY ?? h.y + 48;
    const title = ROUTE_HOUSE_NAMES[h.bType];
    const layout = window.BAMBOO_ART?.houseLayout?.(h);
    let img, width, dx = 0, role;
    if (layout) { img = layout.image; width = layout.width; dx = layout.dx; role = layout.role; }
    else {
      role = h.bType === "bamboo_tea_house" ? "tea-house" : "produce-house";
      width = role === "tea-house" ? 178 : 170;
      img = window.BAMBOO_ART?.image(role);
    }
    if (!img?.naturalWidth) return {title, foot, bw: width, pending: true};
    const bh = width * img.naturalHeight / img.naturalWidth;
    const grounding = !!window.BAMBOO_ART?.groundingActive?.();
    // R2: player rejected the artificial dark oval beneath the house.
    // Candidate uses the painted stone foundation alone; AB remains unchanged.
    if (!grounding) sink.shadow(h.x, foot, Math.round(width * .42), 12, .38);
    sink.sprite(h, h.x + dx, foot, foot, img, {dw: width, dh: bh}, {
      kind: "building", key: `${role}:${h.x},${h.y}`
    });
    return {title, foot, bw: width, bh, ...(grounding ? {centerX: h.x + dx} : {})};
  }
  const BAMBOO_PROP_KINDS = new Set(["bamboo-column", "bamboo-thicket", "bamboo-fork",
    "bamboo-fence", "stone-lantern", "shoot-baskets", "moss-rocks"]);
  function bambooLanternProp(prop) {
    return !!prop && prop.kind === "stone-lantern";
  }
  // Mirrors drawRouteProp for bamboo props: candidate equal-ratio width and
  // foot-centre shift are visual only (collision stays in world.js/layout).
  function publishBambooProp(sink, prop, viewer, bosses, answerPads = null) {
    if (!prop || !BAMBOO_PROP_KINDS.has(prop.kind)) return false;
    const image = routePropImage(prop.kind);
    if (!image?.naturalWidth) return false;
    const layout = window.BAMBOO_ART?.propLayout?.(prop.kind, prop.width);
    const width = layout?.width ?? prop.width;
    const drawX = prop.x + (layout?.dx ?? 0);
    const tall = image.naturalHeight > image.naturalWidth * 1.7;
    const projectedHeight = width * image.naturalHeight / image.naturalWidth / tiltK();
    const behind = actor => actor && Math.abs(actor.x - prop.x) < prop.width * .54 &&
      actor.y < prop.y && prop.y - actor.y < projectedHeight;
    let alpha = 1;
    if (coversAnswerPads(answerPads, drawX, prop.y, width, projectedHeight * tiltK(), projectedHeight * tiltK() * .04)) alpha = .16;
    else if (tall && (behind(viewer) || bosses?.some(behind))) alpha = .36;
    // C background clusters far north of the viewer recede (HD depth profile
    // adds the pale tint; this alpha keeps the Canvas/HD read close).
    if (prop.background && viewer && prop.y < viewer.y - 300) alpha *= .85;
    const h = width * image.naturalHeight / image.naturalWidth;
    sink.sprite(prop, drawX, prop.y, prop.y, image, {dw: width, dh: h}, {
      kind: "scenery", alpha, background: prop.background === true,
      key: `${bambooLanternProp(prop) ? "prop_lantern" : prop.kind}:${prop.x},${prop.y}`
    });
    return true;
  }
  // Identical outlined sign typography in Canvas and the HD-2D raster bridge.
  function paintHouseSign(text,x,y,maxWidth=124) {
    ctx.save();ctx.textAlign="center";
    ctx.font=(window.UI?.readableFont?.(21,"400") || "21px serif").replace(
      "'Yokai Noto JP', 'Noto Sans JP', 'Microsoft JhengHei', sans-serif",
      "'Yuji Syuku', 'Kaisei Decol', 'Yokai Noto JP', 'Noto Sans JP', serif");
    ctx.fillStyle="#f4e5c5";ctx.strokeStyle="#19130f";
    ctx.lineWidth=3;ctx.lineJoin="round";
    ctx.strokeText(text,x,y,maxWidth);
    ctx.fillText(text,x,y,maxWidth);ctx.restore();
  }
  function paintNightHouseSign(h, height) {
    paintHouseSign(HOUSE_NAMES[h.bType] || HOUSE_NAMES.house_shop,h.x,h.y+71-Math.round(height*(12/174)));
  }
  // Project upright sprite bounds into the same units as the upright answer
  // faces (max text width 190). Do not change any collision or pad coordinates.
  function coversAnswerPads(pads,x,y,w,h,bottom=4,k=tiltK()) {
    return !!pads?.some(p=>Math.abs(x-p.x)<w/2+100 &&
      (y-p.y)*k+bottom>-48 && (y-p.y)*k+bottom-h<26);
  }
  function portAnswerPads(chunks) {
    return (chunks||[]).flatMap(chunk=>(chunk.houses||[]).flatMap(h=>window.WORLD?.answerPositions?.(h)||[]));
  }
  function portPropCoversAnswer(p,pads) {
    const img=window.PORT_ART?.[p.kind];
    const w=p.kind==='boat'?118:p.kind==='warehouse'||p.kind==='fishmonger'?210:70;
    const h=img?.naturalWidth?w*img.naturalHeight/img.naturalWidth:0;
    return h>0 && coversAnswerPads(pads,p.x,p.y,w,h,0);
  }
  function drawPortProp(p, viewerY = null) {
    // 雨港嚴禁石燈籠/提燈/灯籠/beacon/stone_lantern/toro 等關鍵字道具；僅保留碼頭貨堆/船錨/繫船柱/船燈
    if (/lantern|lamp|toro|beacon|stone_lantern/i.test(p.kind)) return;
    if (p.kind === "mooring") {
      const portBounds = getPortBounds(window.WORLD_STATE?.chunks);
      if (portBounds && p.y < portBounds.maxY - 40) return;
    }
    let img = window.PORT_ART?.[p.kind];
    if (p.kind === "warehouse" && window.PORT_ART?.weatheredWarehouse?.naturalWidth) {
      img = window.PORT_ART.weatheredWarehouse;
    } else if (p.kind === "fishmonger" && window.PORT_ART?.fishWorkshop?.naturalWidth) {
      img = window.PORT_ART.fishWorkshop;
    }
    const wide = p.kind === "warehouse" || p.kind === "fishmonger" || p.kind === "boat";
    ctx.save();
    ctx.fillStyle = "rgba(10,14,18,0.38)";
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, wide ? 40 : 16, wide ? 11 : 6, 0, 0, 6.28);
    ctx.fill();
    ctx.restore();
    const paint = () => {
      if (!img?.naturalWidth) return;
      const w = p.kind === "warehouse" || p.kind === "fishmonger" ? 210 : p.kind === "boat" ? 118 : 70;
      const candidateSourceRect = (img === window.PORT_ART?.weatheredWarehouse)
        ? { sx: 13, sy: 130, sw: 1227, sh: 1019 }
        : (img === window.PORT_ART?.fishWorkshop)
        ? { sx: 17, sy: 181, sw: 1221, sh: 923 }
        : null;
      const aspect = candidateSourceRect
        ? (candidateSourceRect.sh / candidateSourceRect.sw)
        : (img.naturalHeight / img.naturalWidth);
      const h = Math.round(w * aspect);
      if (candidateSourceRect) {
        ctx.drawImage(img, candidateSourceRect.sx, candidateSourceRect.sy, candidateSourceRect.sw, candidateSourceRect.sh,
          p.x - w / 2, p.y - h, w, h);
      } else {
        ctx.drawImage(img, p.x - w / 2, p.y - h, w, h);
      }
    };
    if (window.VIEWPORT?.upright) window.VIEWPORT.upright(ctx, p.x, p.y, paint);
    else paint();
  }

  // All ground-contact shadows are rendered BEFORE the upright projection.
  // Their height is flattened by the world camera's current tilt, continuously.
  function drawLampShadow(l) {
    // 雨港無石燈籠/提燈/灯籠，直接返回
    if (currentStageId() === "rain-port") return;
    if (window.HD2D_A2?.sink?.shadow(l.x,l.y+8,16,6,17,14,17,.42)) return;
    ctx.save();ctx.fillStyle="rgba(17,14,17,0.42)";
    ctx.beginPath();ctx.ellipse(l.x,l.y+8,16,6,0,0,6.28);ctx.fill();
    ctx.restore();
  }
  function drawB3ContactShadow(x, footZ, wideRx, wideRy, coreRx, coreRy, spatial = null) {
    if (spatial?.shadow) {
      spatial.shadow(x, footZ, wideRx, wideRy, .34);
      spatial.shadow(x, footZ, coreRx, coreRy, .44);
      return;
    }
    if (window.HD2D_A2?.sink?.shadow(x, footZ, wideRx, wideRy, 14, 13, 18, .34)) return;
    ctx.save();
    ctx.fillStyle = "rgba(14, 13, 18, 0.28)";
    ctx.beginPath();
    ctx.ellipse(x, footZ, wideRx, wideRy, 0, 0, 6.283);
    ctx.fill();
    ctx.fillStyle = "rgba(10, 10, 14, 0.44)";
    ctx.beginPath();
    ctx.ellipse(x, footZ, coreRx, coreRy, 0, 0, 6.283);
    ctx.fill();
    ctx.restore();
  }
  function drawHouseShadow(h) {
    // Subtle contact shadow only - no large floating ellipse.
    // Keep material's baked-in shadows; add only a thin grounding line at building base.
    const bw = h.bType === "port_fishmonger" ? 201 : h.bType === "port_warehouse" ? 187 : h.bType === "house_tavern" ? 175 : h.bType === "house_machiya_tall" ? 175 : h.bType === "house_shrine" ? 158 : h.bType === "house_shop" || h.bType === "house_machiya_small" ? 166 : 0;
    if (bw === 0) return;
    if (isBatchCStage12()) {
      return drawB3ContactShadow(h.x, h.y + 48, Math.round(bw * 0.46), 13, Math.round(bw * 0.35), 7.5);
    }
    const rx = Math.round(bw * 0.42);
    const ry = 12;
    if (window.HD2D_A2?.sink?.shadow(h.x,h.y+48,rx,ry,12,15,21,.38)) return;
    ctx.save();
    ctx.fillStyle = "rgba(12, 15, 21, 0.38)";
    ctx.beginPath();
    ctx.ellipse(h.x, h.y + 48, rx, ry, 0, 0, 6.283);
    ctx.fill();
    ctx.restore();
  }
  function drawPillarShadow(pillar, spatial = null) {
    if (!pillar || !Number.isFinite(pillar.x) || !Number.isFinite(pillar.y)) return;
    // Pillar raster (144x328 @ 0.48) plants its stone base at y + 3.08 in upright space,
    // which projects to y + 3 / tiltK() on the floor plane.
    const footZ = pillar.y + 3 / tiltK();
    const wideRx = pillar.broken ? 34 : 36, wideRy = pillar.broken ? 12 : 13;
    const coreRx = pillar.broken ? 26 : 27, coreRy = 7.5;
    drawB3ContactShadow(pillar.x, footZ, wideRx, wideRy, coreRx, coreRy, spatial);
  }
  function drawPlayerShadow(P, elapsed, moveDir = {x:0,y:0}, moveSpeed = 230) {
    const moving=Math.hypot(moveDir.x||0,moveDir.y||0)>0.1 && allowsMotion();
    const speedScale = Math.max(0.8, Math.min(2.0, (moveSpeed || 230) / 230));
    const strideFreq = 12 * speedScale;
    const bob=moving?Math.abs(Math.sin(elapsed*strideFreq))*1.5:0;
    const spritecook = !!(window.PLAYER_V3_LIVE?.isReady?.(moving ? "run-r1" : "idle") || window.SPRITECOOK_DEV?.ready?.(moving ? "run" : "idle"));
    const size=spritecook ? 1 : 1-bob/18;
    if (isBatchCStage12()) {
      const footZ = P.y + (spritecook ? 2 : 22);
      return drawB3ContactShadow(P.x, footZ, spritecook ? 24 : 28 * size, spritecook ? 8.5 : 11 * size,
        spritecook ? 17 : 20 * size, spritecook ? 5 : 6.5 * size);
    }
    if (window.HD2D_A2?.sink?.shadow(P.x,P.y+(spritecook?2:22),spritecook?22:28*size,
        spritecook?7:11*size,0,0,0,spritecook?.32:.39)) return;
    ctx.save();ctx.fillStyle=spritecook ? "rgba(0,0,0,0.32)" : "rgba(0,0,0,0.39)";
    ctx.beginPath();ctx.ellipse(P.x,P.y+(spritecook?2:22),spritecook?22:28*size,spritecook?7:11*size,0,0,6.28);ctx.fill();
    ctx.restore();
  }
  function monsterFootOffset(e) {
    return e.type === "boss" ? 44 : e.type === "mis" ? 27 : 19;
  }
  function drawMonsterShadow(e) {
    if(e.harborHidden)return;
    const radius=e.type==="boss"?52:e.type==="mis"?32:22;
    // Sprites stand upright, so their foot offset is not flattened by tilt.
    // Convert that offset back to floor space; the ellipse itself stays flat.
    const harborSprite = e.umibozu && !window.BOSS_ROSTER_TRIAL?.sprite(e);
    const foot = e.type === "shiome" || harborSprite ? radius * .85 : monsterFootOffset(e) / tiltK();
    if (isBatchCStage12()) {
      return drawB3ContactShadow(e.x, e.y + foot, radius * 1.06, radius * 0.40, radius * 0.72, radius * 0.24);
    }
    if (window.HD2D_A2?.sink?.shadow(e.x,e.y+foot,radius,radius*.4,32,26,31,.33)) return;
    ctx.save();ctx.fillStyle="rgba(32,26,31,0.33)";
    ctx.beginPath();ctx.ellipse(e.x,e.y+foot,radius,radius*0.4,0,0,6.28);ctx.fill();
    ctx.restore();
  }

  // Third-stage optional illustrated props are depth-sorted like actors.
  function drawSakuraProp(prop, viewerY = null, answerPads = null) {
    const img = window.SAKURA_ART?.[prop.kind];
    if (!img?.naturalWidth) return;
    const widths = {stoneLantern: 55, torii: 142, fence: 118, marker: 60, mossRocks: 98};
    const bw = widths[prop.kind] || 84;
    const depth = sceneryDepth(prop.y, viewerY);
    const w = bw * depth.scale;
    const rect = img.sakuraSourceRect;
    const h = w * (rect ? rect.sh / rect.sw : img.naturalHeight / img.naturalWidth);
    if(coversAnswerPads(answerPads,prop.x,prop.y,w,h,0))return;
    ctx.save();
    ctx.fillStyle = "rgba(25,21,18,0.24)";
    ctx.beginPath();ctx.ellipse(prop.x, prop.y, w * 0.24, 9, 0, 0, 6.28);ctx.fill();
    ctx.restore();
    window.VIEWPORT?.upright?.(ctx, prop.x, prop.y, () => {
      drawStyledSceneryImage(ctx, img, prop.x - w / 2, prop.y - h, w, h, 1, prop.kind, depth.blur, img.sakuraSourceRect);
    });
  }

  function drawRouteRaster(image, x, y, width, anchorY = .96) {
    const height = width * image.naturalHeight / image.naturalWidth;
    ctx.drawImage(image, x - width / 2, y - height * anchorY, width, height);
  }

  function drawStageLabHazard(hazard, image) {
    const lane = hazard.lanes[hazard.index];
    if (!lane) return;
    const subZones = lane.zones || [lane];
    const highContrastFerry = hazard.phase === "telegraph" && (hazard.art === "oar-sweep" || hazard.art === "spirit-tide");
    for (const zone of subZones) {
      const vertical = zone.ry > zone.rx;
      const along = vertical ? zone.ry : zone.rx;
      const across = vertical ? zone.rx : zone.ry;
      ctx.save();
      ctx.globalAlpha *= hazard.phase === "recovery" ? Math.max(0, hazard.remaining) * .52 : .96;
      ctx.translate(zone.x, zone.y);
      const angle = zone.angle ?? (vertical ? Math.PI / 2 : 0);
      if (angle) ctx.rotate(angle);
      if (zone.inner) {
        ctx.beginPath();
        ctx.arc(0, 0, zone.rx, 0, Math.PI * 2);
        ctx.moveTo(zone.inner, 0);
        ctx.arc(0, 0, zone.inner, 0, Math.PI * 2, true);
        ctx.clip();
      }
      ctx.drawImage(image, -along, -across, along * 2, across * 2);
      if (zone.inner && hazard.phase === "telegraph") {
        ctx.beginPath();
        ctx.arc(0, 0, zone.inner + 2, 0, Math.PI * 2);
        ctx.lineWidth = 4;
        ctx.strokeStyle = "#ffceab";
        ctx.stroke();
      }
      if (highContrastFerry) {
        ctx.lineJoin = "round";
        ctx.lineWidth = 5;
        ctx.strokeStyle = "rgba(20, 18, 16, 0.85)";
        ctx.strokeRect(-along + 2, -across + 2, along * 2 - 4, across * 2 - 4);
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = "#ffe29a";
        ctx.strokeRect(-along + 2, -across + 2, along * 2 - 4, across * 2 - 4);
      }
      ctx.restore();
    }
  }

  function routePropImage(kind) {
    if (kind?.startsWith("kyoto-")) return window.KYOTO_SCENE_ART?.image(kind.slice(6));
    if (kind?.startsWith("snow-")) return window.SNOW_TEMPLE_ART?.image(kind.slice(5));
    if (kind?.startsWith("ferry-")) return window.LATE_STAGE_ART?.forStage("spirit-ferry")?.image(kind.slice(6));
    if (kind?.startsWith("yomi-")) return window.LATE_STAGE_ART?.forStage("yomi")?.image(kind.slice(5));
    return window.BAMBOO_ART?.image(kind);
  }

  function drawRouteProp(prop, viewer, bosses, opacity = 1, answerPads = null) {
    if (opacity <= 0) return;
    const image = routePropImage(prop.kind);
    if (!image) return;
    const tall = prop.kind === "kyoto-three-tier-pagoda" ||
      prop.kind === "snow-octagonal-shrine" || /^(ferry-|yomi-)/.test(prop.kind) && prop.width >= 100 ||
      image.naturalHeight > image.naturalWidth * 1.7;
    const projectedHeight = prop.width * image.naturalHeight / image.naturalWidth / tiltK();
    const behind = actor => actor && Math.abs(actor.x - prop.x) < prop.width * .54 &&
      actor.y < prop.y && prop.y - actor.y < projectedHeight;
    const obscures = tall && (behind(viewer) || bosses?.some(behind));
    ctx.save();
    if (prop.kind === "yomi-moon") ctx.globalAlpha *= .48 * opacity;
    if (coversAnswerPads(answerPads,prop.x,prop.y,prop.width,projectedHeight*tiltK(),projectedHeight*tiltK()*.04)) ctx.globalAlpha *= .16;
    else if (obscures) ctx.globalAlpha *= .36;
    // S4 V0.9-AB candidate: equal-ratio height restore + foot-centre shift
    // (visual only; prop.x/prop.width collision footprint above is unchanged).
    const bambooLayout = window.BAMBOO_ART?.propLayout?.(prop.kind, prop.width);
    const drawWidth = bambooLayout?.width ?? prop.width;
    const drawX = prop.x + (bambooLayout?.dx ?? 0);
    // C: far background clusters recede; D (full mode): warm stone-lantern
    // glow on Canvas, matching the HD lantern-glow/lamp light at low alpha.
    if (prop.background && viewer && prop.y < viewer.y - 300) ctx.globalAlpha *= .85;
    const bambooLight = prop.kind === "stone-lantern" &&
      window.BAMBOO_ART?.modeFeatures?.()?.light === true;
    if (bambooLight) {
      const lampH = drawWidth * image.naturalHeight / image.naturalWidth;
      const glow = ctx.createRadialGradient(drawX, prop.y - lampH * .48, 2, drawX, prop.y - lampH * .48, drawWidth * 1.1);
      glow.addColorStop(0, "rgba(255,183,94,0.20)");
      glow.addColorStop(1, "rgba(255,183,94,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(drawX, prop.y - lampH * .48, drawWidth * 1.1, 0, 6.283);
      ctx.fill();
    }
    window.VIEWPORT.upright(ctx, drawX, prop.y, () => drawRouteRaster(image, drawX, prop.y, drawWidth, bambooLayout?.anchorY ?? .96));
    ctx.restore();
  }

  const KYOTO_HOUSE_ART = {
    kyoto_grocery: ["grocery", 184], kyoto_sweets_house: ["sweets-house", 169],
    kyoto_noodle_house: ["noodle-house", 105], kyoto_tea_house: ["tea-house", 153]
  };
  const SNOW_HOUSE_ART = { snow_shrine: ["shrine", 130], snow_temple: ["temple", 145] };
  const ROUTE_HOUSE_NAMES=Object.freeze({
    bamboo_tea_house:'竹林茶屋',bamboo_produce_house:'山菜屋',
    kyoto_grocery:'京町雜貨屋',kyoto_sweets_house:'和菓子屋',kyoto_noodle_house:'麵屋',kyoto_tea_house:'京町茶屋',
    snow_shrine:'雪燈神社',snow_temple:'山寺',
    ferry_ticket:'渡船券亭',ferry_mail:'渡口郵便屋',ferry_shelter:'河畔神社',ferry_boathouse:'船屋',ferry_inn:'渡口旅籠',
    yomi_pavilion:'黃泉亭',yomi_palace:'黃泉御殿'
  });
  function drawNamedRouteHouse(image,h,width,opts={}) {
    const foot=h.footY??h.y+48,height=width*image.naturalHeight/image.naturalWidth;
    drawRouteRaster(image,opts.centerX??h.x,foot,width,opts.anchorY??.96);
    const label=ROUTE_HOUSE_NAMES[h.bType];
    if(label)paintHouseSign(label,opts.signX??h.x,foot+23-Math.round(height*(12/174)));
  }

  // 繪製配送屋，依腳底對齊真圖與門口。
  const sampledPortHouses = new Set();
  function drawHouse(h, viewerY = null, viewerX = null, recoveryBoss = null, portHouseArt = null, portPresentation = null) {
    const lateArt = window.LATE_STAGE_ART?.forStage(currentStageId());
    const lateStyle = lateArt?.house(h.bType);
    const lateHouse = lateStyle && lateArt.image(lateStyle[0]);
    if (lateHouse) {
      drawNamedRouteHouse(lateHouse,h,lateStyle[1]);
      return;
    }
    const kyotoStyle = KYOTO_HOUSE_ART[h.bType];
    const kyotoHouse = kyotoStyle && window.KYOTO_SCENE_ART?.image(kyotoStyle[0]);
    if (kyotoHouse) {
      drawNamedRouteHouse(kyotoHouse,h,kyotoStyle[1]);
      return;
    }
    const snowStyle = SNOW_HOUSE_ART[h.bType];
    const snowHouse = snowStyle && window.SNOW_TEMPLE_ART?.image(snowStyle[0]);
    if (snowHouse) {
      drawNamedRouteHouse(snowHouse,h,snowStyle[1]);
      return;
    }
    const bambooRole = h.bType === "bamboo_tea_house" ? "tea-house" :
      h.bType === "bamboo_produce_house" ? "produce-house" : null;
    // S4 V0.9-AB: five candidate buildings rotate over the existing stations
    // (bType, delivery name/id and footprint unchanged; sign stays at h.x).
    const bambooCandidate = bambooRole ? window.BAMBOO_ART?.houseLayout?.(h) : null;
    if (bambooCandidate) {
      const grounding = !!window.BAMBOO_ART?.groundingActive?.();
      // R2: no artificial contact ellipse in the S4 candidate, matching HD-2D.
      drawNamedRouteHouse(bambooCandidate.image,h,bambooCandidate.width,
        {centerX: h.x + bambooCandidate.dx, anchorY: bambooCandidate.anchorY,
          ...(grounding ? {signX: h.x + bambooCandidate.dx} : {})});
      return;
    }
    const bambooHouse = bambooRole && window.BAMBOO_ART?.image(bambooRole);
    if (bambooHouse) {
      drawNamedRouteHouse(bambooHouse,h,bambooRole === "tea-house" ? 178 : 170);
      return;
    }
    ctx.save();
    if (h.bType === "shrine_pavilion" || h.bType?.startsWith("s3_")) {
      const variants = {
        shrine_pavilion: ["pavilion", "神社"],
        s3_tea_house: ["teaHouse", "山道茶屋"],
        s3_mountain_house: ["mountainHouse", "山宿"],
        s3_storehouse: ["storehouse", "山倉"],
        s3_worship_hall: ["worshipHall", "拜殿"]
      };
      const [role, title] = variants[h.bType] || variants.shrine_pavilion;
      const img = window.SAKURA_ART?.[role]?.naturalWidth
        ? window.SAKURA_ART[role] : window.SAKURA_ART?.pavilion;
      const signY = h.y + 36;
      if (img?.naturalWidth) {
        if (portPresentation === "sign") {
          paintHouseSign(title, h.x, signY + 23);
          ctx.restore();
          return;
        }
        const depth = sceneryDepth(h.y, viewerY);
        const rect = img.sakuraSourceRect;
        const aspect = rect ? rect.sh / rect.sw : img.naturalHeight / img.naturalWidth;
        // Night-town shop width 166; its tallest ordinary house is about 175.
        // Fit tall mountain houses too, keeping each illustration's proportions.
        const bw0 = Math.min(166, 175 / aspect);
        const tiltFactor = clamp((1 - tiltK()) / 0.4, 0, 1);
        const bh0 = bw0 * aspect * (1 + tiltFactor * 0.06);
        const bw = bw0 * depth.scale;
        const bh = bh0 * depth.scale;
        const top = (h.y + 48) - bh;
        drawStyledSceneryImage(ctx, img, h.x - bw / 2, top, bw, bh, 1, h.bType, depth.blur, img.sakuraSourceRect);
        paintHouseSign(title,h.x,signY+23);
      } else {
        paintHouseSign(title + "（候選圖待匯入）",h.x,signY+23,180);
      }
      ctx.restore();
      return;
    }

    // 2. 新圖依實際透明裁切後的比例單獨定寬；腳底仍以 h.y+48 作為排序點。
    const portRole = h.bType === "port_fishmonger" ? "fishmonger" : h.bType === "port_warehouse" ? "warehouse" : "";
    let houseSprite = null;
    let isFishWorkshop = false;

    if (portRole) {
      if (h.bType === "port_warehouse" && window.PORT_ART?.weatheredWarehouse?.naturalWidth) {
        houseSprite = window.PORT_ART.weatheredWarehouse;
      } else if (h.bType === "port_fishmonger" && window.PORT_ART?.fishWorkshop?.naturalWidth) {
        houseSprite = window.PORT_ART.fishWorkshop;
        isFishWorkshop = true;
      }
      if (!houseSprite) {
        const img = window.PORT_ART?.[portRole];
        if (img?.naturalWidth) houseSprite = img;
      }
    } else if (h.bType === "house_tavern" && window.ART.house_tavern) {
      houseSprite = window.ART.house_tavern;
    } else if (h.bType === "house_shrine" && window.ART.house_shrine) {
      houseSprite = window.ART.house_shrine;
    } else if (h.bType === "house_machiya_small" && window.ART.house_machiya_small) {
      houseSprite = window.ART.house_machiya_small;
    } else if (h.bType === "house_machiya_tall" && window.ART.house_machiya_tall) {
      houseSprite = window.ART.house_machiya_tall;
    } else if (window.ART.house_shop) {
      houseSprite = window.ART.house_shop;
    }

    // S2 Nano（dev s2artprod=1）：世界房直接換成 production-s2-nano 的透明 RGBA 建築，
    // 不用 legacy 候選/原稿 sourceRect；缺圖只顯示載入中，不回落 legacy 冒充。
    let s2Building = null;
    if (portRole && (typeof window.isS2ArtProdEnabled === "function" ? window.isS2ArtProdEnabled() : !!window.S2_ART_PROD_ENABLED)) {
      const list = window.getS2Buildings?.() || [];
      houseSprite = null; isFishWorkshop = false;
      if (list.length) {
        // Deterministic world-house assignment; cover all five real Nano buildings
        // during horizontal travel instead of collapsing to only two variants.
        s2Building = portBuildingAt(h,list);
        const candidate=portHouseArt?.[s2Building.id];
        houseSprite = candidate?.naturalWidth?candidate:s2Building._img;
        if (window.PORT_PERF?.config?.detail && sampledPortHouses.size < 256) {
          const key = Math.round(h.x)+","+Math.round(h.y);
          if (!sampledPortHouses.has(key)) {
            sampledPortHouses.add(key);
            (window.__s2HouseMap ||= {})[key] = s2Building.id;
          }
        }
      }
    }
    // 第一關店寬 166、玩家立繪高 114。港倉 220／魚舖 236 約比町屋寬三成，候選再收 15%。
    const bw = s2Building ? Math.min(165, Math.max(145, s2Building.displaySize?.width ?? 160))
      : h.bType === "port_fishmonger" ? 201 : h.bType === "port_warehouse" ? 187 : h.bType === "house_tavern" || h.bType === "house_machiya_tall" ? 175 : h.bType === "house_shrine" ? 158 : 166;
    const canonicalPortHouse=houseSprite?.src?.includes("/stages/rain-port/scenery/houses/rain-port__building-");
    const candidateSourceRect = s2Building || canonicalPortHouse ? null : (houseSprite === window.PORT_ART?.weatheredWarehouse)
      ? { sx: 13, sy: 130, sw: 1227, sh: 1019 }
      : (houseSprite === window.PORT_ART?.fishWorkshop)
      ? { sx: 17, sy: 181, sw: 1221, sh: 923 }
      : null;
    const aspect = candidateSourceRect
      ? (candidateSourceRect.sh / candidateSourceRect.sw)
      : (houseSprite && houseSprite.naturalWidth && houseSprite.naturalHeight)
      ? (houseSprite.naturalHeight / houseSprite.naturalWidth)
      : 1.05;
    const tilt = tiltK() || 1;
    const tiltFactor = clamp((1 - tilt) / 0.4, 0, 1);
    // 斜俯視 2.5D 建築立面 upright 與遠近尺度補償：固定 world-depth 比例，不隨 player/cam Y 浮動，僅隨 0.8s mode tween 平滑過渡
    const depthFactor = 1 + tiltFactor * 0.06;
    const bh = Math.round(bw * aspect * depthFactor);

    // DEV spatial body and label share exactly the legacy layout and roof alpha.
    // Missing canonical art must use the original raster path, not a partial split.
    if(portPresentation && (!s2Building || !houseSprite?.naturalWidth)){ctx.restore();return false;}
    if (houseSprite && houseSprite.naturalWidth) {
      // Camera looks north: only buildings far above the courier are distant.
      const distance = viewerY == null ? 0 : Math.max(0,viewerY-h.y);
      const focus = clamp((distance-290)/650,0,1)*tiltFactor;
      const top = (h.y + 48) - bh;
      const behind = (h.y + 48 - viewerY) * tilt;
      const overlap = viewerX === null ? 0 :
        Math.min((bw * .50 - Math.abs(h.x - viewerX)) / 22, (bh + 18 - behind) / 24, behind / 12);
      const overlapAmt = clamp(overlap, 0, 1);
      let roofAlpha = 1 - .58 * overlapAmt;
      let bossBehind = 0, bossAmt = 0;
      if (recoveryBoss && h.y+48>recoveryBoss.y+44) {
        bossBehind=(h.y+48-recoveryBoss.y)*tilt;
        const bossOverlap=Math.min((bw/2+72-Math.abs(h.x-recoveryBoss.x))/22,(bh+48-bossBehind)/24);
        bossAmt = clamp(bossOverlap, 0, 1);
        roofAlpha=Math.min(roofAlpha,1-.77*bossAmt);
      }
      const batchC = isBatchCStage12();
      let localFade = null;
      if (batchC && (overlapAmt > 0 || bossAmt > 0)) {
        const useBoss = bossAmt > overlapAmt;
        const fx = useBoss ? recoveryBoss.x : viewerX;
        const fb = useBoss ? bossBehind : behind;
        localFade = {
          u: 0.5 + (fx - h.x) / bw,
          v: (fb + (useBoss ? 56 : 40)) / bh,
          ru: (useBoss ? 96 : 78) / bw,
          aspect: bh / bw,
          strength: useBoss ? 0.77 * bossAmt : 0.72 * overlapAmt
        };
      }
      if (s2Building && houseSprite?.naturalWidth) {
        // 透明 RGBA 建築原圖直貼：不走遠景模糊／風格暗化，避免整棟發暗。
        if(typeof portPresentation==='function'){
          if (localFade) portPresentation(houseSprite,bw,bh,1,localFade);
          else portPresentation(houseSprite,bw,bh,roofAlpha);
          ctx.restore();return true;
        }
        if(portPresentation!=='sign'){
          const scratch = batchC && (overlapAmt > 0 || bossAmt > 0) ? getC1OccludeScratch(bw, bh) : null;
          if (scratch) {
            const { canvas, g } = scratch;
            const pw = Math.ceil(bw), ph = Math.ceil(bh);
            g.save();
            g.setTransform(1, 0, 0, 1, 0, 0);
            g.globalCompositeOperation = "source-over";
            g.globalAlpha = 1;
            g.clearRect(0, 0, pw, ph);
            g.drawImage(houseSprite, 0, 0, bw, bh);
            g.globalCompositeOperation = "destination-out";
            const punch = (lx, ly, r, str) => {
              const grad = g.createRadialGradient(lx, ly, 0, lx, ly, r);
              grad.addColorStop(0, `rgba(0,0,0,${str})`);
              grad.addColorStop(0.55, `rgba(0,0,0,${str * 0.6})`);
              grad.addColorStop(1, "rgba(0,0,0,0)");
              g.fillStyle = grad;
              g.beginPath(); g.arc(lx, ly, r, 0, 6.283); g.fill();
            };
            if (overlapAmt > 0) punch(bw / 2 + (viewerX - h.x), bh - behind - 40, 78, 0.72 * overlapAmt);
            if (bossAmt > 0) punch(bw / 2 + (recoveryBoss.x - h.x), bh - bossBehind - 56, 96, 0.77 * bossAmt);
            g.restore();
            ctx.drawImage(canvas, 0, 0, pw, ph, h.x - bw / 2, top, bw, bh);
          } else {
            const alpha = ctx.globalAlpha;
            ctx.globalAlpha *= roofAlpha;
            ctx.drawImage(houseSprite, h.x - bw / 2, top, bw, bh);
            ctx.globalAlpha = alpha;
          }
        }
      } else {
        const scratch = batchC && (overlapAmt > 0 || bossAmt > 0) && portPresentation !== 'sign' ? getC1OccludeScratch(bw, bh) : null;
        if (scratch) {
          const { canvas, g } = scratch;
          const pw = Math.ceil(bw), ph = Math.ceil(bh);
          g.save();
          g.setTransform(1, 0, 0, 1, 0, 0);
          g.globalCompositeOperation = "source-over";
          g.globalAlpha = 1;
          g.clearRect(0, 0, pw, ph);
          drawStyledSceneryImage(g, houseSprite, 0, 0, bw, bh, 1, h.bType, focus * 2.25, candidateSourceRect);
          g.globalCompositeOperation = "destination-out";
          const punch = (lx, ly, r, str) => {
            const grad = g.createRadialGradient(lx, ly, 0, lx, ly, r);
            grad.addColorStop(0, `rgba(0,0,0,${str})`);
            grad.addColorStop(0.55, `rgba(0,0,0,${str * 0.6})`);
            grad.addColorStop(1, "rgba(0,0,0,0)");
            g.fillStyle = grad;
            g.beginPath(); g.arc(lx, ly, r, 0, 6.283); g.fill();
          };
          if (overlapAmt > 0) punch(bw / 2 + (viewerX - h.x), bh - behind - 40, 78, 0.72 * overlapAmt);
          if (bossAmt > 0) punch(bw / 2 + (recoveryBoss.x - h.x), bh - bossBehind - 56, 96, 0.77 * bossAmt);
          g.restore();
          ctx.drawImage(canvas, 0, 0, pw, ph, h.x - bw / 2, top, bw, bh);
        } else {
          drawStyledSceneryImage(ctx,houseSprite,h.x-bw/2,top,bw,bh,roofAlpha,h.bType,
            focus*2.25, candidateSourceRect);
        }
      }
    } else {
      // 缺料不畫幾何房子。
    }

    ctx.save();
    const signW = 132;
    const signY = (h.y + 48) - Math.round(bh * (12 / 174));
    // The common painter owns font, stroke and fill for every stage.

    const S2_SIGNS = { building_port_warehouse: "港町倉庫", building_fish_workshop: "魚市工坊", building_port_tavern: "海潮酒肆", building_wharf_shop: "碼頭商屋", building_port_teahouse: "番所茶屋" };
    const signLabel = s2Building ? (S2_SIGNS[s2Building.id] || "港町商屋")
      : isFishWorkshop ? "魚市工坊"
      : h.bType === "port_fishmonger" ? "魚舖"
      : h.bType === "port_warehouse" ? "港町倉庫"
      : (ROUTE_HOUSE_NAMES[h.bType] || HOUSE_NAMES[h.bType] || HOUSE_NAMES.house_shop);
    if (portRole && !houseSprite) {
      paintHouseSign(window.PORT_ART_STATUS?.[portRole] === "error" ? "港圖載入失敗" : "港圖載入中",h.x,signY+23,signW-8);
    } else {
      paintHouseSign(signLabel,h.x,signY+23,signW-8);
    }
    ctx.restore();

    ctx.restore();
  }

  // ComfyUI-generated raster candidates are for LOCAL in-game review only;
  // ordinary published builds retain their previously approved raster art.
  // B15: explicitly reviewed night-town shield and Boss VFX have been published.
  const releasedNightBossArt = () => true;

  // First-party ink-and-ofuda ward: no reused JPAPP / western heraldic shield.
  const shieldArt = { full: null, crack: null };
  let shieldCrackUntil = 0;
  function shieldSprite(kind) {
    if (!shieldArt[kind]) {
      const img = new Image();
      img.src = releasedNightBossArt()
        ? (kind === "crack" ? "assets/img/vfx/shield/ward_bagua_break.webp?v=20261031-b5" : "assets/img/vfx/shield/ward_bagua_full.webp?v=20261031-b5")
        : (kind === "crack" ? "assets/img/vfx/shield/guard_crack.png" : "assets/img/vfx/shield/guard_full.png");
      shieldArt[kind] = img;
    }
    return shieldArt[kind]?.naturalWidth ? shieldArt[kind] : null;
  }
  const shieldClock = () => typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now();
  function triggerShieldHit() { shieldCrackUntil = shieldClock() + 620; }

  // 繪製主角（高解析度 Chibi + 步伐彈跳 + 衝刺殘影）
  function drawPlayer(P, isDashing, inv, elapsed, moveDir, shield = 0, isSlashing = false, isHurt = false, moveSpeed = 230, present = null, liveOpts = null) {
    if (!present) ctx.save();
    const isMoving = Math.hypot(moveDir.x, moveDir.y) > 0.1;
    const motion = allowsMotion();
    if (!motion) ghostTrails = [];
    // 1. 步伐彈跳物理 (Procedural Spring Step Bob)
    const modernAttack = !!window.PLAYER_V3_LIVE?.enabled;
    // If S is not decoded yet, show unarmed locomotion instead of a long sword.
    const atlasKind = isHurt || isDashing ? null : isSlashing && !modernAttack ? "attack" : isMoving ? "run" : "idle";
    const spriteAtlasReady = !!(atlasKind && window.SPRITECOOK_DEV?.ready?.(atlasKind));
    const speedScale = Math.max(0.8, Math.min(2.0, (moveSpeed || 230) / 230));
    const strideFreq = 12 * speedScale;
    let walkBob = spriteAtlasReady ? 0 : isMoving && motion && !isHurt ? Math.abs(Math.sin(elapsed * strideFreq)) * 1.5 : 0;

    // 2. 彈性骨骼與次級動態 (Squash & Stretch, Lean Tilt, Secondary Inertial Shear)
    let squash = 1, stretch = 1, leanAng = 0, shearX = 0;
    if (motion && !isHurt) {
      if (isDashing) {
        // 衝刺時：前衝拉伸與前傾俯衝
        squash = 1.15;
        stretch = 0.88;
        leanAng = 0.16;
        shearX = -0.10;
      } else if (isMoving && !spriteAtlasReady) {
        // 跑步步伐有機彈性：著地與起跳交替起伏
        const stridePhase = Math.sin(elapsed * strideFreq);
        squash = 1.0 + stridePhase * 0.018;
        stretch = 1.0 - stridePhase * 0.015;
        // 跑步身體微前傾
        leanAng = clamp(moveDir.x * (P.faceX || 1) * 0.035, -0.05, 0.05);
        // 背負木箱與手持提燈的次級慣性滯後剪切 (Secondary Pendulum Shear)
        shearX = clamp(-moveDir.x * (P.faceX || 1) * 0.025, -0.04, 0.04);
      }
    }

    // 素材朝右。左右移動才改面向，停下或只上下走時維持最後朝向。
    if (moveDir.x < -0.05) P.faceX = -1;
    else if (moveDir.x > 0.05) P.faceX = 1;
    const flipX = P.faceX < 0 ? -1 : 1;

    // V3-H/I basic player animation shared by Canvas and HD: same pick()
    // for both backends (locomotion + hurt/dash/attack/takeoff/stop);
    // suppress (finales) and every not-yet-loaded/failed action stay on
    // the V2 pose below. hurtStrength is game.js lanternHitStrength
    // (actualDamage/20), forwarded read-only via liveOpts.
    // Every production V3 action shares a fixed body scale and ground
    // line. A ready V3 candidate always wins over the legacy atlas —
    // including finale knockdown/victory, which arrive while the player
    // is stationary (atlasKind idle, atlas ready) — in both backends.
    // Old atlases remain fallback only when V3 has no candidate.
    const v3Candidate = window.PLAYER_V3_LIVE?.pick
      ? window.PLAYER_V3_LIVE.pick({ now: elapsed, moving: isMoving, moveSpeed, poseHeight: 114, dashing: isDashing, attackPose: isSlashing, hurt: isHurt, hurtStrength: (liveOpts && liveOpts.hurtStrength) || 0, runOnly: true, suppress: !!(liveOpts && liveOpts.suppress), knockdownT: (liveOpts && liveOpts.knockdownT != null) ? liveOpts.knockdownT : null, victoryT: (liveOpts && liveOpts.victoryT != null) ? liveOpts.victoryT : null })
      : null;
    const useV3 = !!v3Candidate && ["idle","walk","run-r1","attack","hurt-light","hurt-heavy-r1","dash","takeoff","stop","knockdown","victory"].includes(v3Candidate.action);
    const v3Pick = !spriteAtlasReady || useV3 ? v3Candidate : null;
    if (v3Pick) { walkBob = 0; squash = 1; stretch = 1; leanAng = 0; shearX = 0; }

    // 只採用核准 V2 主角；動作尚未載入時使用同角色待機／步行圖。
    let pKey = window.ART.player_idle_v2 ? "player_idle_v2" : window.ART.player_walk_left_v2 ? "player_walk_left_v2" : "player_walk_right_v2";
    let pImg = window.ART[pKey];
    if (isMoving && motion) {
      const stepIdx = Math.floor(elapsed * 6) % 2;
      const newKey = stepIdx === 0 ? "player_walk_left_v2" : "player_walk_right_v2";
      if (window.ART[newKey]) {
        pImg = window.ART[newKey];
        pKey = newKey;
      }
    }
    if (isSlashing && !modernAttack && window.ART.player_attack_v2) { pKey = "player_attack_v2"; pImg = window.ART[pKey]; }
    if (isDashing && window.ART.player_dash_v2) {
      pKey = "player_dash_v2";
      pImg = window.ART[pKey];
    }
    if (isHurt && window.ART.player_hurt_v2) { pKey = "player_hurt_v2"; pImg = window.ART[pKey]; }
    const poseHeight = 114;
    if (present) {
      const frame = useV3 ? null : window.SPRITECOOK_DEV?.frame(atlasKind, elapsed, motion, moveSpeed);
      const image = frame?.image || v3Pick?.image || pImg;
      if (!image?.naturalWidth) return present.unsupported("player art loading");
      const box = frame
        ? {sx:frame.index*640,sy:0,sw:640,sh:640,dx:-poseHeight/2,
          dy:-poseHeight+frame.footPad*poseHeight/640,dw:poseHeight,dh:poseHeight}
        : v3Pick ? v3Pick.box
        : frameBox(image,pKey,0,0,20,poseHeight);
      present.sprite(P,P.x,P.y-walkBob/tiltK(),P.y,image,spriteUV(image,box),{
        kind:"player",phase:v3Pick && !frame ? `player-v3-${v3Pick.action}` : atlasKind || pKey,alpha:inv>0 && Math.floor(elapsed*24)%2===0?.4:1,
        scaleX:flipX*squash,scaleY:stretch,angle:leanAng
      });
      if (frame && atlasKind==="attack") present.drawImages("player-blade",present.Pass.actor,P.y,target=>{
        target.setTransform(flipX*squash,0,0,stretch,P.x,P.y*tiltK()-walkBob);
        target.rotate(leanAng);
        target.globalAlpha=inv>0 && Math.floor(elapsed*24)%2===0?.4:1;
        window.SPRITECOOK_DEV.drawSlash(target,frame.index);
      });
      return;
    }

    // Foot contact shadow belongs to drawPlayerShadow(), in ground space.
    // 衝刺時加入殘影
    if (isDashing && motion && !v3Pick && (window.HD2D_V04R?.visualRandom || window.HD2D_A2?.visualRandom || Math.random)() < 0.45 && pImg) {
      addGhostTrail(pImg, P.x, P.y - walkBob, flipX, 1.0, 0.45, pKey, poseHeight);
    }

    // 繪製殘影
    for (const g of ghostTrails) {
      const a = (g.life / g.maxLife) * g.alpha;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(g.x, g.y);
      ctx.scale(g.flipX, 1);
      drawFrame(ctx,g.img,g.key,0,0,20,g.height);
      ctx.restore();
    }

    // 主體變換 (結合 步伐起伏 + 前傾角 + 次級剪切 + 擠壓拉伸)
    ctx.translate(P.x, P.y - walkBob);
    ctx.scale(flipX * squash, stretch);
    if (leanAng !== 0) ctx.rotate(leanAng);
    if (shearX !== 0) ctx.transform(1, 0, shearX, 1, 0, 0);

    // 受擊閃爍
    if (inv > 0 && Math.floor(elapsed * 24) % 2 === 0) {
      ctx.globalAlpha = 0.4;
    }

    const devSprites = window.SPRITECOOK_DEV;
    const devKind = atlasKind;
    const devFrame = useV3 ? null : devSprites?.frame(devKind, elapsed, motion, moveSpeed);
    if (devFrame) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(devFrame.image, devFrame.index*640, 0, 640, 640, -poseHeight/2, -poseHeight + devFrame.footPad*poseHeight/640, poseHeight, poseHeight);
      if (devKind === "attack") devSprites.drawSlash(ctx, devFrame.index);
    } else if (v3Pick) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(v3Pick.image, v3Pick.box.sx, v3Pick.box.sy, v3Pick.box.sw, v3Pick.box.sh, v3Pick.box.dx, v3Pick.box.dy, v3Pick.box.dw, v3Pick.box.dh);
    } else if (pImg) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      drawFrame(ctx,pImg,pKey,0,0,20,poseHeight);
    } else {
      ctx.fillStyle = "#e07a3c";
      ctx.beginPath();
      ctx.arc(0, -18, 20, 0, 6.28);
      ctx.fill();
    }

    // 護盾在角色圖像上層：平時每兩秒快速鏡面閃過（最大 80% 不透明度），非長駐。
    // 被盾擋下攻擊時優先呈現破碎圖，即使那次消耗了最後一層盾也會顯示。
    const cracking = shieldClock() < shieldCrackUntil;
    if (shield > 0 || cracking) {
      const blinkT = shieldClock() % 2000;
      const blinkAlpha = blinkT < 340
        ? 0.98 * Math.max(0, Math.min(1, blinkT / 55, (340 - blinkT) / 95))
        : 0;
      const alpha = cracking ? 0.9 : blinkAlpha;
      // 即使這幀不顯示也預載素材，確保下一次提示能立即浮現。
      const image = shieldSprite(cracking ? "crack" : "full");
      if (image && alpha > 0) {
        ctx.save();
        const crackAge = Math.max(0, 1 - (shieldCrackUntil - shieldClock()) / 620);
        ctx.globalAlpha = cracking ? alpha * Math.max(.25, 1 - crackAge*.66) : alpha;
        // Counteract the player's facing flip so the Bagua stays upright.
        ctx.scale(flipX, 1);
        const grow = cracking && allowsMotion() ? 1 + .15 * Math.sin(Math.min(1,crackAge*2)*Math.PI/2) : 1;
        ctx.drawImage(image, -79*grow, -151*grow, 158*grow, 169*grow);
        if (!cracking && blinkT < 340 && allowsMotion()) {
          // A mirror reflection sweeps LEFT to RIGHT across the octagonal
          // force field once on each 2s reveal. It is UI light, not sprite art.
          const sweep = -100 + (blinkT / 340) * 200;
          ctx.save();
          ctx.beginPath();
          const sides=8, cx=0, cy=-69, rx=77, ry=84;
          for(let i=0;i<sides;i++){
            const a=-Math.PI/2+i*2*Math.PI/sides;
            const px=cx+Math.cos(a)*rx,py=cy+Math.sin(a)*ry;
            if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
          }
          ctx.closePath();ctx.clip();
          const sheen=ctx.createLinearGradient(sweep-26,0,sweep+24,0);
          sheen.addColorStop(0,"rgba(255,255,255,0)");
          sheen.addColorStop(.45,"rgba(229,251,255,.34)");
          sheen.addColorStop(.56,"rgba(255,255,255,.80)");
          sheen.addColorStop(1,"rgba(255,255,255,0)");
          ctx.transform(1,0,-.18,1,0,0);
          ctx.fillStyle=sheen;ctx.fillRect(-104,-169,208,190);
          ctx.restore();
        }

        if (cracking && allowsMotion()) {
          // Larger outward-flying glass-like shards emphasize a broken ward.
          for (let i = 0; i < 12; i++) {
            const a = i * Math.PI * 2 / 12 - .6;
            const travel = (14 + i%4*6) + 88*crackAge;
            const x = Math.cos(a)*travel, y = -83 + Math.sin(a)*travel*.85;
            const size = 5 + i%3*3;
            ctx.save();ctx.translate(x,y);ctx.rotate(a + crackAge*2.4);
            ctx.globalAlpha *= Math.max(0,1-crackAge*.88);
            ctx.fillStyle = i%2 ? "#64e6ff" : "#d2f8ff";
            ctx.beginPath();ctx.moveTo(0,-size);ctx.lineTo(size*.65,0);
            ctx.lineTo(0,size*.8);ctx.lineTo(-size*.45,0);ctx.closePath();ctx.fill();
            ctx.restore();
          }
        }
        ctx.restore();
      }
    }

    ctx.restore();
  }

  // 海坊主足底湧浪與潮波基座（依 motion 緩慢擴散的湧浪漣漪，walking 時波紋擴張）
  function drawUmibozuWaterBase(targetCtx, elapsed, scale = 0.55, walking = false) {
    targetCtx.save();
    const waveT = elapsed * (walking ? 3.8 : 2.2);
    const surgePulse = walking ? Math.sin(elapsed * 6.5) * 14 * scale : 0;
    const r1 = (85 * scale + surgePulse * 0.5) * (1 + 0.08 * Math.sin(waveT));
    const r2 = (125 * scale + surgePulse) * (1 + 0.06 * Math.sin(waveT + 1.6));

    const muted = isBatchCStage12();
    // 外環水花虛線
    targetCtx.strokeStyle = muted ? "rgba(96, 152, 186, 0.24)" : "rgba(180, 228, 245, 0.35)";
    targetCtx.lineWidth = 2.2;
    targetCtx.setLineDash([8, 6]);
    targetCtx.beginPath();
    targetCtx.ellipse(0, 0, r2, r2 * 0.44, 0, 0, 6.2831853);
    targetCtx.stroke();
    targetCtx.setLineDash([]);

    // 內圈湧浪薄暈
    targetCtx.fillStyle = muted ? "rgba(24, 62, 98, 0.18)" : "rgba(38, 92, 138, 0.22)";
    targetCtx.beginPath();
    targetCtx.ellipse(0, 0, r1, r1 * 0.44, 0, 0, 6.2831853);
    targetCtx.fill();
    targetCtx.strokeStyle = muted ? "rgba(130, 184, 216, 0.34)" : "rgba(220, 245, 255, 0.55)";
    targetCtx.lineWidth = 1.6;
    targetCtx.stroke();
    targetCtx.restore();
  }

  // 繪製妖怪怪物（修正面向問題！根據各 Sprite 原生朝向計算正確鏡像）
  // Phase2：使用 e.faceAng（真移動方向）與 e.walking，停/凍結維持末方向，初始無方向安全回落
  function drawStage2Actor(e, P, elapsed, present=null, shakeX=0) {
    const spec = e.type === "shiome"
      ? { idle: "shiomeIdle", attack: "shiomeAttack", w: 250, h: 220, ax: 125, ay: 205, scale: 0.48, nativeFacing: -1 }
      : { idle: "bossIdle", attack: "bossAttack", w: 350, h: 330, ax: 175, ay: 320,
          scale: e.final ? 0.67 : 0.60, nativeFacing: -1 };
    const key = ((!e.shield || e.sealedBasicT>0) && e.pose === "attack") ? spec.attack : spec.idle;
    const img = window.PORT_ENEMIES?.[key];
    const motion = allowsMotion();

    // 真移動方向：faceAng 為移動時更新的 atan2(dy,dx)，無移動時保持末值
    // 初始無 faceAng 時，回落玩家相對方向
    const hasFaceAng = typeof e.faceAng === "number" && isFinite(e.faceAng);
    const dir = hasFaceAng ? (Math.cos(e.faceAng) < 0 ? -1 : 1) : (P.x < e.x ? -1 : 1);
    const nativeFacing = spec.nativeFacing ?? 1;

    // Shiome's earlier direct Canvas draw skipped the upright projection
    // in the native HD-2D enemy pass. Submit the original raster as a sprite.
    if(present && e.type==="shiome"){
      if(!img?.naturalWidth)return present.unsupported("shiome art loading");
      const cadence=elapsed*8.5+(e.wob||0);
      const breath=motion?Math.sin(elapsed*2.4+(e.wob||0))*.035:0;
      const stride=motion&&e.walking?Math.sin(cadence):0;
      const hitScale=motion&&e.flash>0?1+e.flash*.15:1;
      const sx=(1+breath+stride*.07)*hitScale,sy=(1-breath*.5-stride*.055)/hitScale;
      const recoil=motion&&e.hitReactT>0?(e.hitReactDir||1)*8*Math.sin(Math.PI*Math.min(1,e.hitReactT/.14)):0;
      const mirror=dir*nativeFacing;
      const w=img.naturalWidth*spec.scale,h=img.naturalHeight*spec.scale;
      const ax=spec.ax/spec.w*w,ay=spec.ay/spec.h*h;
      present.sprite(e,e.x+shakeX+recoil,e.y,e.y+monsterFootOffset(e),img,
        {dx:-ax,dy:-ay,dw:w,dh:h,u:0,v:0,uw:1,vh:1},
        {kind:"enemy",phase:e.pose||"idle",scaleX:mirror*sx,scaleY:sy,alpha:e.vanish??1});
      return;
    }

    ctx.save();
    ctx.translate(e.x, e.y);
    if (e.harborHidden) { ctx.restore(); return; }
    if (e.harborSink > 0) {
      ctx.globalAlpha *= Math.max(0, 1 - e.harborSink);
      ctx.translate(0, 22 * Math.min(1, e.harborSink));
    }

    // 海坊主足底湧浪與潮波基座（依 motion 緩慢擴散的湧浪漣漪）
    if (e.type !== "shiome" && motion) {
      drawUmibozuWaterBase(ctx, elapsed, spec.scale, !!e.walking);
    }

    // Local contact recoil; water base, shadows and telegraphs keep their real position.
    if (motion && e.type !== "boss" && e.hitReactT > 0) {
      const phase = Math.max(0, Math.min(1, e.hitReactT / 0.14));
      ctx.translate((e.hitReactDir || 1) * 8 * Math.sin(Math.PI * phase), 0);
    }
    ctx.scale(dir * nativeFacing, 1);

    // Bounded 軟骨：呼吸/行走時的 squash/stretch/lean/shear（不只全身位移漂浮）
    if (motion) {
      const walking = !!e.walking;
      const time = elapsed + (e.wob || 0);
      if (e.type === "shiome") {
        // 潮目小僧：提燈自然擺動、步態 squash/stretch 與剪切，腳底錨點固定
        const cadence = elapsed * 8.5 + (e.wob || 0);
        const breath = Math.sin(elapsed * 2.4 + (e.wob || 0)) * 0.035;
        const stride = walking ? Math.sin(cadence) : 0;
        const squash = 1 + breath + stride * 0.07;
        const stretch = 1 - breath * 0.5 - stride * 0.055;
        const shearX = walking ? Math.sin(cadence) * 0.06 : 0;
        ctx.scale(squash, stretch);
        if (shearX !== 0) {
          ctx.transform(1, 0, shearX, 1, 0, 0);
        }
        if (e.flash > 0) {
          const hitScale = 1 + e.flash * 0.15;
          ctx.scale(hitScale, 1 / hitScale);
        }
      } else {
        // 怒りの海坊主 (Ikari Umibozu)：深沉巨浪呼吸 + 潮流顫動 + 依 faceAng/walking 湧浪前傾
        const breathT = time * 1.4;
        const breath = Math.sin(breathT) * 0.04;
        // 呼吸體積守恆：Y 展開時 X 微縮，腳底錨點固定在 (0, 0) 不跳動
        ctx.scale(1 - breath * 0.35, 1 + breath);

        // 緩慢水波顫動與行走時的波湧節奏（水平剪切，y=0 處零位移，保持下盤踏實）
        const waveStride = walking ? Math.sin(elapsed * 5.2) * 0.035 : 0;
        const waveTremor = Math.sin(time * 2.8) * 0.022 + waveStride;
        ctx.transform(1, 0, waveTremor, 1, 0, 0);

        if (walking) {
          // 前進時微幅前傾衝浪勢態
          ctx.transform(1, 0, 0.038, 1, 0, 0);
        }

        // 攻擊起手蓄力 (Windup Anticipation)：傾身後撤、緊繃微震
        const isAttacking = e.pose === "attack" || (e.attackWindup && e.attackWindup > 0) || e.hazard?.phase === "telegraph";
        if (isAttacking) {
          const windupT = e.hazard ? Math.min(1, (e.hazard.t || 0) / (e.hazard.duration || 1)) : 0.5;
          const lean = -0.055 * Math.sin(windupT * Math.PI * 0.5);
          ctx.transform(1, 0, lean, 1, 0, 0);
          const tension = 1 + 0.05 * Math.sin(windupT * Math.PI);
          ctx.scale(1 / Math.sqrt(tension), tension);
          if (windupT > 0.6) {
            const jitter = (windupT - 0.6) / 0.4 * 2.5;
            ctx.translate((Math.sin(elapsed * 45) * jitter), 0);
          }
        }

        // 受擊抽搐 (Hit Twitch)：受傷水平抖動與形變
        if (e.flash > 0) {
          const twitchX = Math.sin(e.flash * 38) * (e.flash * 6.5);
          ctx.translate(twitchX, 0);
          const hitScale = 1 + e.flash * 0.16;
          ctx.scale(hitScale, 1 / hitScale);
        }
      }
    }

    // 腳底對齊：ay 為素材腳點，繪製時保持 pivot 與 shadow/排序錨點一致
    if (img?.naturalWidth) {
      const sx = img.naturalWidth / spec.w, sy = img.naturalHeight / spec.h, s = spec.scale;
      ctx.drawImage(img, -spec.ax * sx * s, -spec.ay * sy * s, img.naturalWidth * s, img.naturalHeight * s);
    }
    ctx.restore();
  }

  function drawBossSeal(e, elapsed) {
    ctx.save();
    ctx.translate(e.x, e.y);
    if (e.shield) {
      const ringRot = elapsed * 1.8;
      ctx.strokeStyle = "#cfac6b";
      ctx.lineWidth = 3.5;
      ctx.setLineDash([12, 9]);
      ctx.beginPath();
      ctx.arc(0, -35, 68, ringRot, ringRot + 6.28);
      ctx.stroke();
      ctx.setLineDash([]);

      // 盾牌 Emoji 改為和紙家紋，保留護盾辨識度。
      ctx.fillStyle = "#ead6a9";
      ctx.strokeStyle = "#392a32";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0,-121);ctx.lineTo(11,-112);ctx.lineTo(9,-95);
      ctx.lineTo(0,-88);ctx.lineTo(-9,-95);ctx.lineTo(-11,-112);
      ctx.closePath();ctx.fill();ctx.stroke();
      ctx.strokeStyle = "#a95743";ctx.lineWidth = 2.3;
      ctx.beginPath();ctx.moveTo(-5,-108);ctx.lineTo(0,-98);ctx.lineTo(5,-108);ctx.stroke();
    }
    ctx.restore();
  }

  function drawMonster(e, P, elapsed, present = null, chargeLight = null, shakeX = 0, sakuraBoss = false, sakuraPose = null) {
    // The final harbor boss also has roster trial art. Real B6 motion takes
    // precedence over both legacy branches in Canvas and spatial fallback.
    const harborPose=window.HARBOR_BOSS_MOTION?.frame(e,elapsed);
    if(harborPose){
      const {img,col,row,size,ax,ay}=harborPose;
      const facing=Number.isFinite(e.faceAng)?Math.cos(e.faceAng)>=0:P.x>=e.x;
      const foot=harborPose.move==="stalk"?0:monsterFootOffset(e);
      ctx.save();ctx.translate(e.x,e.y+foot);ctx.scale(facing?-1:1,1);
      ctx.drawImage(img,col*512,row*512,512,512,-ax,-ay,size,size);
      ctx.restore();if(e.shield&&!e.dying)drawBossSeal(e,elapsed);return;
    }
    // DEV tide-crab candidate: real extracted frames only, fail-closed to the
    // approved roster idle above when the gate/module/clip is unavailable.
    const tidePose = !present && window.TIDE_CRAB_MOTION?.frame(e,elapsed);
    if(tidePose){
      const foot=monsterFootOffset(e);
      const box=window.TIDE_CRAB_MOTION.box(tidePose,e.trialBoss?.height||208,foot);
      const facing=Number.isFinite(e.faceAng)?Math.cos(e.faceAng)>=0:P.x>=e.x;
      ctx.save();ctx.translate(e.x,e.y+foot);ctx.scale(facing?1:-1,1);ctx.globalAlpha*=e.vanish??1;
      ctx.drawImage(tidePose.img,box.dx,box.dy-foot,box.dw,box.dh);
      ctx.restore();if(e.shield&&!e.dying)drawBossSeal(e,elapsed);return;
    }
    // DEV shipwreck-princess candidate: same fail-closed pattern as tide-crab.
    const princessPose = !present && window.SHIPWRECK_PRINCESS_MOTION?.frame(e,elapsed);
    if(princessPose){
      const foot=monsterFootOffset(e);
      const box=window.SHIPWRECK_PRINCESS_MOTION.box(princessPose,e.trialBoss?.height||155,foot);
      const facing=Number.isFinite(e.faceAng)?Math.cos(e.faceAng)>=0:P.x>=e.x;
      ctx.save();ctx.translate(e.x,e.y+foot);ctx.scale(facing?1:-1,1);ctx.globalAlpha*=e.vanish??1;
      ctx.drawImage(princessPose.img,box.dx,box.dy-foot,box.dw,box.dh);
      ctx.restore();if(e.shield&&!e.dying)drawBossSeal(e,elapsed);return;
    }
    // DEV bamboo-boar candidate: same fail-closed pattern as tide-crab.
    const boarPose = !present && window.BAMBOO_BOAR_MOTION?.frame(e,elapsed);
    if(boarPose){
      const foot=monsterFootOffset(e);
      const box=window.BAMBOO_BOAR_MOTION.box(boarPose,e.trialBoss?.height||206,foot);
      const facing=Number.isFinite(e.faceAng)?Math.cos(e.faceAng)>=0:P.x>=e.x;
      ctx.save();ctx.translate(e.x,e.y+foot);ctx.scale(facing?1:-1,1);ctx.globalAlpha*=e.vanish??1;
      ctx.drawImage(boarPose.img,box.dx,box.dy-foot,box.dw,box.dh);
      ctx.restore();if(e.shield&&!e.dying)drawBossSeal(e,elapsed);return;
    }
    // DEV ink-bamboo-witch candidate: same fail-closed pattern as tide-crab.
    const witchPose = !present && window.INK_BAMBOO_WITCH_MOTION?.frame(e,elapsed);
    if(witchPose){
      const foot=monsterFootOffset(e);
      const box=window.INK_BAMBOO_WITCH_MOTION.box(witchPose,e.trialBoss?.height||147,foot);
      const facing=Number.isFinite(e.faceAng)?Math.cos(e.faceAng)>=0:P.x>=e.x;
      ctx.save();ctx.translate(e.x,e.y+foot);ctx.scale(facing?1:-1,1);ctx.globalAlpha*=e.vanish??1;
      ctx.drawImage(witchPose.img,box.dx,box.dy-foot,box.dw,box.dh);
      ctx.restore();if(e.shield&&!e.dying)drawBossSeal(e,elapsed);return;
    }
    // DEV kyoto-crossroads-boss candidate: same fail-closed pattern.
    const spiderPose = !present && window.KYOTO_CROSSROADS_MOTION?.frame(e,elapsed);
    if(spiderPose){
      const foot=monsterFootOffset(e);
      const box=window.KYOTO_CROSSROADS_MOTION.box(spiderPose,e.trialBoss?.height||219,foot);
      const facing=Number.isFinite(e.faceAng)?Math.cos(e.faceAng)>=0:P.x>=e.x;
      ctx.save();ctx.translate(e.x,e.y+foot);ctx.scale(facing?1:-1,1);ctx.globalAlpha*=e.vanish??1;
      ctx.drawImage(spiderPose.img,box.dx,box.dy-foot,box.dw,box.dh);
      ctx.restore();if(e.shield&&!e.dying)drawBossSeal(e,elapsed);return;
    }
    // DEV snow-mountain-lion (white biped bear) candidate: same pattern.
    const bearPose = !present && window.SNOW_BEAR_MOTION?.frame(e,elapsed);
    if(bearPose){
      const foot=monsterFootOffset(e);
      const box=window.SNOW_BEAR_MOTION.box(bearPose,e.trialBoss?.height||259,foot);
      const facing=Number.isFinite(e.faceAng)?Math.cos(e.faceAng)>=0:P.x>=e.x;
      ctx.save();ctx.translate(e.x,e.y+foot);ctx.scale(facing?1:-1,1);ctx.globalAlpha*=e.vanish??1;
      ctx.drawImage(bearPose.img,box.dx,box.dy-foot,box.dw,box.dh);
      ctx.restore();if(e.shield&&!e.dying)drawBossSeal(e,elapsed);return;
    }
    // DEV ferry-shore-lion (river turtle-lion) candidate: same pattern.
    // Display height 240 matches the stageSpriteHeight override.
    const lionPose = !present && window.FERRY_LION_MOTION?.frame(e,elapsed);
    if(lionPose){
      const foot=monsterFootOffset(e);
      const box=window.FERRY_LION_MOTION.box(lionPose,240,foot);
      const facing=Number.isFinite(e.faceAng)?Math.cos(e.faceAng)>=0:P.x>=e.x;
      ctx.save();ctx.translate(e.x,e.y+foot);ctx.scale(facing?1:-1,1);ctx.globalAlpha*=e.vanish??1;
      ctx.drawImage(lionPose.img,box.dx,box.dy-foot,box.dw,box.dh);
      ctx.restore();if(e.shield&&!e.dying)drawBossSeal(e,elapsed);return;
    }
    // DEV yomi-grave-samurai (lantern warrior) candidate: same pattern.
    const samuraiPose = !present && window.YOMI_GRAVE_SAMURAI_MOTION?.frame(e,elapsed);
    if(samuraiPose){
      const foot=monsterFootOffset(e);
      const box=window.YOMI_GRAVE_SAMURAI_MOTION.box(samuraiPose,e.trialBoss?.height||154,foot);
      const facing=Number.isFinite(e.faceAng)?Math.cos(e.faceAng)>=0:P.x>=e.x;
      ctx.save();ctx.translate(e.x,e.y+foot);ctx.scale(facing?1:-1,1);ctx.globalAlpha*=e.vanish??1;
      ctx.drawImage(samuraiPose.img,box.dx,box.dy-foot,box.dw,box.dh);
      ctx.restore();if(e.shield&&!e.dying)drawBossSeal(e,elapsed);return;
    }
    // DEV yomi-word-soul-core (underworld final lord) candidate: same pattern.
    const lordPose = !present && window.YOMI_WORD_SOUL_CORE_MOTION?.frame(e,elapsed);
    if(lordPose){
      const foot=monsterFootOffset(e);
      const box=window.YOMI_WORD_SOUL_CORE_MOTION.box(lordPose,e.trialBoss?.height||184,foot);
      const facing=Number.isFinite(e.faceAng)?Math.cos(e.faceAng)>=0:P.x>=e.x;
      ctx.save();ctx.translate(e.x,e.y+foot);ctx.scale(facing?1:-1,1);ctx.globalAlpha*=e.vanish??1;
      ctx.drawImage(lordPose.img,box.dx,box.dy-foot,box.dw,box.dh);
      ctx.restore();if(e.shield&&!e.dying)drawBossSeal(e,elapsed);return;
    }
    if(e.harborHidden)return;
    const rosterSprite = e.trialBoss && window.BOSS_ROSTER_TRIAL?.sprite(e);
    if (e.type === "shiome" || (e.umibozu && !rosterSprite)) {
      drawStage2Actor(e, P, elapsed, present, shakeX);
      // The default Rain Port boss still needs the same quiz shield.
      if (e.umibozu && !e.dying) drawBossSeal(e, elapsed);
      return;
    }
    if (!present) ctx.save();
    const isBoss = e.type === "boss";
    const isMis = e.type === "mis";
    const pilot = isBoss && window.NIGHT_TOWN_BOSS_MOTION;
    const motionFrame = pilot && pilot.frame(e,elapsed);
    const motion = allowsMotion();
    const bob = motion && !sakuraPose ? Math.sin(elapsed * 5 + (e.wob || 0)) * 2 : 0;

    // Phase2：真移動方向 faceAng（game.js 移動時寫入 atan2(dy,dx)，停/凍結/擊退/揭露保持末值）
    // 初始無 faceAng 時，安全回落玩家相對方向
    const hasFaceAng = typeof e.faceAng === "number" && isFinite(e.faceAng);
    const dir = Number.isFinite(motionFrame?.angle) ? (Math.cos(motionFrame.angle) < 0 ? -1 : 1) :
      hasFaceAng ? (Math.cos(e.faceAng) < 0 ? -1 : 1) : (P.x < e.x ? -1 : 1);
    const scaleX = dir === 1 ? 1 : -1;

    // 程序化次級彈性骨骼與果凍軟體物理 —— 依實際 e.walking 與 faceAng 做 bounded 軟骨
    // 不只全身位移漂浮：腳底 pivot 與 shadow/排序錨點保持
    let sX = 1, sY = 1, tilt = 0;
    if (motion && !sakuraPose) {
      const walking = !!e.walking;
      const time = elapsed + (e.wob || 0);
      if (isBoss) {
        // 大妖 Boss：威嚴慢速深呼吸與沉重受傷後座力
        const breath = Math.sin(time * 2.6) * 0.04;
        sX = 1 + breath;
        sY = 1 - breath * 0.6;
        if (e.flash > 0) { sX *= 1.12; sY *= 0.90; }
      } else if (e.type === "runner") {
        // 疾走怪：奔馳起伏拉伸與前傾俯衝 —— 僅走路時
        if (walking) {
          const stride = Math.sin(time * 12);
          sX = 1 + stride * 0.12;
          sY = 1 - stride * 0.10;
          // 前傾方向跟隨 faceAng（移動朝向），非玩家相對
          tilt = 0.12 * (hasFaceAng ? Math.sign(Math.cos(e.faceAng)) : dir);
        }
        if (e.flash > 0) { sX *= 1.20; sY *= 0.80; }
      } else if (e.type === "tank") {
        // 巨盾怪：笨重重踏頓挫 —— 僅走路時
        if (walking) {
          const stomp = Math.abs(Math.sin(time * 4));
          sX = 1 + (1 - stomp) * 0.08;
          sY = 1 - (1 - stomp) * 0.07;
        }
        if (e.flash > 0) { sX *= 1.15; sY *= 0.88; }
      } else {
        // 幽靈怪 (ghost / shooter / mis)：果凍軟體呼吸與受傷劇烈彈動震顫
        // 行走時加入微傾斜跟隨 faceAng
        const jelly = Math.sin(time * 4.5) * 0.08;
        sX = 1 + jelly;
        sY = 1 - jelly;
        if (walking && hasFaceAng) {
          tilt = Math.sin(time * 3) * 0.05 * Math.sign(Math.cos(e.faceAng));
        } else {
          tilt = Math.sin(time * 3) * 0.07;
        }
        if (e.flash > 0) { sX *= 1.28; sY *= 0.74; }
      }
    }

    // DEV Boss Lab trial pose: lean and squash about the sole, never a new sprite upload.
    if (isBoss && e.trialPose && motion) { tilt += e.trialPose.lean * scaleX; sY *= e.trialPose.squash; }

    // Enemy contact shadow is rendered separately in world floor space.
    // Visual-only recoil without moving collisions or world-space sort points.
    const recoilPhase = motion ? Math.max(0, Math.min(1, (e.hitReactT || 0) / 0.14)) : 0;
    const recoilX = isBoss ? 0 : (e.hitReactDir || 1) * 9 * Math.sin(Math.PI * recoilPhase);
    if (!present) {
      ctx.translate(e.x + recoilX, e.y + (motionFrame ? 0 : bob));
      ctx.scale(scaleX * (motionFrame ? 1 : sX), motionFrame ? 1 : sY);
      if (tilt !== 0) ctx.rotate(tilt);
    }

    const phaseInk = pilot && pilot.phaseAura(e,elapsed);
    if (phaseInk > 0) {
      const aura = nightBossSpellImage("charge_aura");
      if (aura) {
        ctx.save();
        ctx.globalAlpha *= .64*phaseInk;
        ctx.drawImage(aura,-125,monsterFootOffset(e)-238-(motion ? 16*phaseInk : 0),250,252);
        ctx.restore();
      }
    }

    // 取得當前關卡對應的 sprite（優先 STAGE_ASSET_SLOTS，缺圖回落通用）
    const idleKey = getStageSpriteKey(e, "idle", sakuraBoss);
    const portMob = currentStageId() === "rain-port" && window.ART[idleKey]?.portMobHeight;
    const useAttack = (!e.shield || e.sealedBasicT>0) && (e.pose === "attack" ||
      (portMob && !e.dying && e.attackT > 0) ||
      (currentStageId() === "sakura-pass" && window.isSakuraCandidateEnabled?.() &&
        (e.attackT > 0 || e.hazard?.phase === "active" && e.hazard.kind !== "tenguCombo" ||
          e.hazard?.tengu && e.hazard.phase === "windup" ||
          e.hazard?.princess && e.hazard.phase === "telegraph" && e.hazard.leg === "out")));
    let spriteKey = idleKey;
    if (useAttack) {
      const attackKey = getStageSpriteKey(e, "attack", sakuraBoss);
      // A stage pose that is still loading keeps the matching idle raster.
      if (attackKey && (!portMob || window.ART[attackKey]?.portMobHeight)) spriteKey = attackKey;
    } else if (portMob && e.type === "runner" && e.walking && motion && !e.dying && !e.revealT && !e.burning) {
      const runKey = getStageSpriteKey(e, Math.floor(elapsed * 8) % 2 === 0 ? "walkA" : "walkB");
      if (runKey && window.ART[runKey]?.portMobHeight) spriteKey = runKey;
    }

    const bambooSprite = currentStageId() === "bamboo-maze" && window.BAMBOO_ART?.monster(e, elapsed, motion);
    const kyotoSprite = currentStageId() === "hyakki-kyoto" && window.KYOTO_SCENE_ART?.monster(e, P, elapsed, motion);
    const snowSprite = currentStageId() === "snow-temple" && window.SNOW_TEMPLE_ART?.monster(e, elapsed, motion);
    const lateSprite = window.LATE_STAGE_ART?.forStage(currentStageId())?.monster(e, elapsed, motion);
    const nativeSakura = sakuraBoss && window.sakuraNativeBossImage?.(spriteKey);
    let sprite = sakuraPose?.img || motionFrame?.img || rosterSprite || bambooSprite || kyotoSprite || snowSprite || lateSprite || nativeSakura ||
      (spriteKey ? window.ART[spriteKey] : null);
    if (present && sakuraBoss && !sakuraPose && !sprite?.sakuraFrame) return false;
    let sw = 50;

    // 依類型決定基礎寬度
    if (isBoss) sw = 125;
    else if (isMis) sw = 76;
    else if (e.type === "runner") sw = 66;
    else if (e.type === "tank") sw = 74;
    else if (e.type === "shooter") sw = 62;
    else sw = 54;

    // 如果 stage-specific sprite 不存在，回落通用 sprite
    if (!sprite || !sprite.naturalWidth) {
      const fallbackKey = isBoss ? "boss" : isMis ? "mis" : e.type;
      sprite = window.ART[fallbackKey] || window.ART.ghost;
      if (fallbackKey !== "ghost" && (!sprite || !sprite.naturalWidth)) {
        sprite = window.ART.ghost;
      }
    }

    // The charge aura is a locally reviewed ComfyUI raster behind the Boss,
    // never a replacement drawn with canvas geometry.
    if (isBoss && currentStageId() === "night-town" && releasedNightBossArt()
        && e.hazard?.kind === "charge" && e.hazard.phase !== "recovery") {
      const aura = nightBossSpellImage("charge_aura");
      if (aura) {
        const charging = e.hazard.phase === "active";
        const pulse = motion ? 1 + Math.sin(elapsed * 25) * 0.075 : 1;
        ctx.save();
        ctx.globalAlpha *= charging ? .86 : .54;
        ctx.globalCompositeOperation = "lighter";
        const stamp=(x,y)=>{
          if(chargeLight)chargeLight(aura,{dx:x,dy:y,dw:220*pulse,dh:224*pulse},{
            alpha:ctx.globalAlpha,angle:tilt,scaleX:scaleX*(motionFrame?1:sX),scaleY:motionFrame?1:sY,
            bob:motionFrame?0:bob
          });
          else ctx.drawImage(aura,x,y,220*pulse,224*pulse);
        };
        stamp(-110*pulse,-194*pulse);
        if (charging && motion) {
          const a = e.hazard.angle || 0;
          for (let i=1;i<=3;i++) {
            ctx.globalAlpha *= .52;
            stamp(-110*pulse-Math.cos(a)*i*23,-194*pulse-Math.sin(a)*i*23);
          }
        }
        ctx.restore();
      }
    }

    let spriteTop = 0;
    if (sprite) {
      const aspect = (sprite.naturalWidth && sprite.naturalHeight) ? (sprite.naturalHeight / sprite.naturalWidth) : 1;
      const kind = isBoss ? "boss" : isMis ? "mis" : ["runner","tank","shooter"].includes(e.type) ? e.type : "ghost";
      let actualH = sprite.rosterBossHeight || sprite.bambooHeight || sprite.kyotoHeight || sprite.stageSpriteHeight || sprite.portMobHeight ||
        (sprite.sakuraNativeFrame ? sw : sw * aspect);
      if (!isBoss && sprite.sakuraFrame && currentStageId() === "sakura-pass") {
        const source = NIGHT_MONSTER_SOURCE_SIZE[kind], reference = FRAME_BOUNDS[kind][0];
        const idle = window.SAKURA_ART_DATA?.characters[e.sakuraArtId]?.idle?.frame || sprite.sakuraFrame;
        const referenceH = sw * source[1] / source[0];
        const referenceArea = referenceH * referenceH * reference[2] / reference[3];
        // Equal visible idle area to the same S1 enemy role; attack frames keep
        // the shared source scale and foot pivot, including weapon extensions.
        actualH = (sprite.sakuraBaseHeight || idle[3]) * Math.sqrt(referenceArea / (idle[2] * idle[3]));
      }
        let artKey = rosterSprite ? null : spriteKey && sprite === window.ART[spriteKey] ? spriteKey : kind, artIndex = 0;
        if (!window.ART[kind] && sprite === window.ART.ghost) artKey = 'ghost';
        // Generic motion atlases must never replace a stage-specific sprite.
        const atlas = sprite === window.ART[kind] ? window.ART[`${kind}_motion_v1`] : null;
      if (atlas && !e.dying && !e.burning && !e.revealT) {
        if (e.attackT > 0) { sprite = atlas; artKey = `${kind}_motion_v1`; artIndex = 1; }
        else if (e.walking && allowsMotion() && Math.floor(elapsed*6+(e.wob||0))%2) { sprite = atlas; artKey = `${kind}_motion_v1`; }
      }
      // 腳底對齊深度排序與接地陰影基準點 (Boss 44, Mis 27, 一般怪 19)，消除素材懸空與遮擋穿透
      const footY = monsterFootOffset(e);
      if (motionFrame) artIndex = motionFrame.row*8+motionFrame.col;
      // Sakura motion packs share the Guardian atlas-to-sole registration.
      const sakuraBox = sakuraPose && window.SAKURA_GUARDIAN_MOTION.box(sakuraPose,sw,footY);
      if (sakuraPose) artIndex = sakuraPose.index;
      if (present) {
        if (!sprite.naturalWidth) return present.unsupported("enemy art loading");
        if (sakuraBox) {
          const groundFoot = e.y+footY/tiltK();
          present.sprite(e,e.x+shakeX,groundFoot,groundFoot,sprite,
            spriteUV(sprite,{...sakuraBox,dy:sakuraBox.dy-footY}),{
              kind:"boss",phase:e.trialPose ? e.hazard?.phase : sakuraPose.clip.move,scaleX,scaleY:sY,angle:tilt,alpha:e.vanish??1,white:e.flash>0?.7:0
            });
          return true;
        }
        const box = frameBox(sprite,artKey,artIndex,0,footY,actualH);
        if (isBoss && rosterSprite) {
          present.sprite(e,e.x,e.y+bob/tiltK(),e.y+footY,sprite,spriteUV(sprite,box),{
            kind:"boss",phase:e.hazard?.phase||"idle",alpha:e.vanish??1,
            scaleX:scaleX*sX,scaleY:sY,angle:tilt,white:e.flash>0?.7:0
          });
          return;
        }
        // The formal painter places the visible sole below its entity origin.
        // Anchor the GPU plane there before applying the pose about that origin.
        present.sprite(e,e.x+shakeX+recoilX-Math.sin(tilt)*footY*scaleX*sX,
          e.y+(bob+Math.cos(tilt)*footY*sY)/tiltK(),e.y+footY,sprite,
          spriteUV(sprite,{...box,dy:box.dy-footY}),{
          kind:sakuraBoss?"boss":"enemy",phase:useAttack?"attack":e.walking?"walk":"idle",
          alpha:e.vanish==null?1:clamp(e.vanish,0,1),scaleX:scaleX*sX,scaleY:sY,angle:tilt,
          white:e.flash>0?.7:0
        });
        return sakuraBoss || undefined;
      }
      const raster = window.HD2D_A2?.sink;
      if (raster) raster.kind = 2;
      if (sakuraBox)
        ctx.drawImage(sprite,sakuraBox.sx,sakuraBox.sy,sakuraBox.sw,sakuraBox.sh,
          sakuraBox.dx,sakuraBox.dy,sakuraBox.dw,sakuraBox.dh);
      const box = sakuraBox || (motionFrame ? pilot.draw(ctx,e,motionFrame,footY,scaleX,tiltK(),elapsed,motion) :
        drawFrame(ctx,sprite,artKey,artIndex,0,footY,actualH));
      spriteTop = box.dy;
      if (e.flash > 0) {
        let masks = hitSilhouettes.get(sprite);
        if (!masks) { masks = new Map(); hitSilhouettes.set(sprite,masks); }
        let mask = masks.get(artIndex);
        if (!mask) {
          mask = document.createElement("canvas");
          mask.width = sprite.sakuraNativeFrame ? box.sw : 128;
          mask.height = Math.max(1, Math.round(mask.width * box.sh/box.sw));
          const mc = mask.getContext("2d");
          mc.drawImage(sprite,box.sx,box.sy,box.sw,box.sh,0,0,mask.width,mask.height);
          mc.globalCompositeOperation = "source-in";
          mc.fillStyle = "#ffffff"; mc.fillRect(0, 0, mask.width, mask.height);
          masks.set(artIndex,mask);
        }
        ctx.globalAlpha *= 0.7;
        ctx.drawImage(mask,box.dx,box.dy,box.dw,box.dh);
      }
      if (raster) raster.kind = 0;
    } else {
      if (present) return present.unsupported("enemy art loading");
      ctx.fillStyle = e.flash > 0 ? "#ffffff" : isBoss ? "#8a2434" : isMis ? "#68399e" : "#80c4ff";
      ctx.beginPath();
      ctx.arc(0, -sw * 0.4, sw * 0.4, 0, 6.28);
      ctx.fill();
    }

    ctx.restore();

    // Boss 身上的結界保留，但血量統一由 UI 中下方王戰血條呈現。
    if (isBoss && !e.dying) drawBossSeal(e, elapsed);

    if (isMis && e.w) drawMisBadge(ctx, e, sprite?.sakuraFrame ? spriteTop : 0);
  }
  function drawMisBadge(targetCtx, e, spriteTop = 0) {
    if (!e?.w) return;
    targetCtx.save();
    targetCtx.textAlign = "center";
    const badgeText = `${e.w.jp}＝${e.w.zh}`;
    targetCtx.font = UI.readableFont(20, "700");
    const bw = targetCtx.measureText(badgeText).width + 46;
    const badgeY = e.y - 108;
    const badgeTop = currentStageId() === "sakura-pass" && spriteTop
      ? Math.min(badgeY, e.y + spriteTop - 40) : badgeY;
    targetCtx.fillStyle = "rgba(35, 14, 52, 0.88)";
    targetCtx.beginPath();
    targetCtx.roundRect(e.x - bw / 2, badgeTop, bw, 32, 6);
    targetCtx.fill();
    targetCtx.strokeStyle = "#e1bee7";
    targetCtx.lineWidth = 1.4;
    targetCtx.stroke();

    if (typeof UI.drawWordCue === "function") UI.drawWordCue(targetCtx, e.w, e.x - bw / 2 + 22, badgeTop + 16, 22);
    targetCtx.fillStyle = "#f5d4ff";
    targetCtx.textAlign = "center";
    targetCtx.fillText(badgeText, e.x + 12, badgeTop + 23);
    targetCtx.restore();
  }

  // 提亮琉璃核心與金邊：小量固定輪廓光代替昂貴的逐珠模糊濾鏡。
  // On touch devices 100s of XP crystals can each incur ~12 vector draws every
  // frame. Bake the *same* hand-authored crystal into two tiny 2x canvases.
  // The world-position, hover, silhouette and pickup radius stay unchanged.
  const GEM_TILE_SIZE = 48;
  function drawGemTile(tile,x,y,left,top,width,height) {
    // Use the same baked art and texel scale. Skip its transparent padding
    // with room for the original antialiasing and texture interpolation.
    ctx.drawImage(tile,GEM_TILE_SIZE+left*2,GEM_TILE_SIZE+top*2,width*2,height*2,
      x+left,y+top,width,height);
  }
  const gemTiles = new Map();
  // Decide once, not on every crystal frame: matchMedia itself can be costly.
  const useGemTiles = !!(window.matchMedia?.("(pointer: coarse)")?.matches ||
    (window.navigator?.maxTouchPoints || 0) > 0);
  function paintGemFace(c, radius, gleam) {
    c.strokeStyle = `rgba(145,239,234,${(0.24 * gleam).toFixed(3)})`;
    c.lineWidth = 4;
    c.beginPath();c.ellipse(0,0,radius+4,(radius+4)*.86,0,0,Math.PI*2);c.stroke();
    c.strokeStyle = `rgba(244,210,139,${(0.72 + 0.2 * gleam).toFixed(3)})`;
    c.lineWidth = 1.9;
    c.beginPath();c.ellipse(0,0,radius+2,(radius+2)*.86,0,0,Math.PI*2);c.stroke();
    c.fillStyle = "#81dce2";
    c.strokeStyle = "#33424a";
    c.lineWidth = 1.6;
    c.lineJoin = "round";
    c.beginPath();c.moveTo(0,-radius);c.lineTo(radius*.72,-radius*.35);
    c.lineTo(radius*.72,radius*.42);c.lineTo(0,radius);
    c.lineTo(-radius*.72,radius*.42);c.lineTo(-radius*.72,-radius*.35);
    c.closePath();c.fill();c.stroke();
    c.fillStyle = "#e9ffff";
    c.beginPath();c.moveTo(0,-radius*.7);c.lineTo(radius*.35,-radius*.18);
    c.lineTo(0,radius*.36);c.lineTo(-radius*.35,-radius*.18);
    c.closePath();c.fill();
    c.fillStyle = "rgba(255,255,242,.88)";
    c.beginPath();c.ellipse(-radius*.3,-radius*.35,1.6,2.7,-.35,0,Math.PI*2);c.fill();
    c.strokeStyle = "#497987";c.lineWidth = 1.1;
    c.beginPath();c.moveTo(0,radius*.36);c.lineTo(0,radius*.79);c.stroke();
  }
  function gemTile(large) {
    if (gemTiles.has(large)) return gemTiles.get(large);
    if (typeof document?.createElement !== "function") return null;
    const radius = large ? 11 : 9;
    const make = () => {
      const tile = document.createElement("canvas");
      tile.width = tile.height = GEM_TILE_SIZE * 2;
      const c = tile.getContext("2d");
      if (!c) return null;
      c.scale(2,2);c.translate(GEM_TILE_SIZE/2,GEM_TILE_SIZE/2);
      return {tile,c};
    };
    const body = make(), shadow = make();
    if (!body || !shadow) return null;
    paintGemFace(body.c,radius,.9);
    shadow.c.fillStyle = "rgba(31,26,32,.34)";
    shadow.c.beginPath();
    shadow.c.ellipse(0,radius*.75,radius*.86,3,0,0,Math.PI*2);
    shadow.c.fill();
    const result = {body:body.tile,shadow:shadow.tile};
    gemTiles.set(large,result);
    return result;
  }
  function drawGemShadow(g) {
    const large = g.v > 2;
    const cached = useGemTiles ? gemTile(large) : null;
    if (cached) {
      drawGemTile(cached.shadow,g.x,g.y,-12,2,24,13);
      return;
    }
    const radius = large ? 11 : 9;
    ctx.save();ctx.fillStyle="rgba(31,26,32,.34)";
    ctx.beginPath();ctx.ellipse(g.x,g.y+radius*.75,radius*.86,3,0,0,Math.PI*2);ctx.fill();
    ctx.restore();
  }
  function drawSpiritGem(g, elapsed) {
    const large = g.v > 2, radius = large ? 11 : 9;
    const rise = allowsMotion() ? Math.sin(elapsed * 4 + g.x * .07) * 1.7 : 0;
    const gleam = allowsMotion() ? 0.78 + 0.22 * Math.sin(elapsed * 3.5 + g.x * .035) : 0.9;
    const cached = useGemTiles ? gemTile(large) : null;
    ctx.save();
    if (cached) {
      ctx.globalAlpha *= 0.92 + 0.08 * gleam;
      drawGemTile(cached.body,g.x,g.y-rise,-19,-17,38,34);
    } else {
      ctx.translate(g.x, g.y - rise);
      paintGemFace(ctx,radius,gleam);
    }
    ctx.restore();
  }

  function drawSpiritGems(gems, elapsed, nearView) {
    if (!useGemTiles && !window.HD2D_A2?.sink) return false;
    if (!gems.length) return true;
    const small = gemTile(false), large = gemTile(true);
    if (!small || !large) return false;
    const tilt = tiltK(), motion = allowsMotion(), alpha = ctx.globalAlpha;
    for (const g of gems) {
      if (!nearView(g.x,g.y,40)) continue;
      const tile = g.v > 2 ? large : small;
      drawGemTile(tile.shadow,g.x,g.y,-12,2,24,13);
      const rise = motion ? Math.sin(elapsed*4+g.x*.07)*1.7 : 0;
      const gleam = motion ? .78+.22*Math.sin(elapsed*3.5+g.x*.035) : .9;
      ctx.globalAlpha = alpha*(.92+.08*gleam);
      ctx.drawImage(tile.body,10,14,76,68,g.x-19,g.y-(rise+17)/tilt,38,34/tilt);
      ctx.globalAlpha = alpha;
    }
    return true;
  }
  function publishSpiritGems(sink,gems,elapsed,nearView) {
    const small=gemTile(false), large=gemTile(true), motion=allowsMotion();
    for (const g of gems) {
      if (!nearView(g.x,g.y,40)) continue;
      const tile=g.v>2?large:small;
      const rise=motion?Math.sin(elapsed*4+g.x*.07)*1.7:0;
      const gleam=motion?.78+.22*Math.sin(elapsed*3.5+g.x*.035):.9;
      sink.sprite(g,g.x,g.y,0,tile.shadow,{u:.25,v:14/96,uw:.5,vh:26/96,dx:-12,dy:2,dw:24,dh:13},
        {pass:sink.Pass.shadow,kind:"gem-shadow"});
      sink.sprite(g,g.x,g.y,g.y,tile.body,{u:10/96,v:14/96,uw:76/96,vh:68/96,dx:-19,dy:-17-rise,dw:38,dh:34},
        {pass:sink.Pass.gem,kind:"gem",alpha:.92+.08*gleam});
    }
  }

  // 繪製立體多光源動態光影（柔和三次樣條光暈 + 街燈光暈池）
  const lightCamObj = { x: 0, y: 0 };
  const LAMP_LIGHT_LIFT = 22; // 與 game.js 的新石燈火袋光心相同
  function renderLighting(P, LAMPS, oil, elapsed, dawnTime, maxOil = 100, lampOut = 0, offset = {x:0,y:0}) {
    window.PORT_PERF?.instrument?.(lightCtx,"light");
    const progress = clamp(elapsed / dawnTime, 0, 1);
    const area = bounds();
    // 夜色中間調：罩上一層靛色，町屋與路面仍讀得出來，再隨黎明退掉。
    const nightR = Math.round(28 + 62 * progress);
    const nightG = Math.round(32 + 40 * progress);
    const nightB = Math.round(58 + 18 * progress);
    const s2NightLift = (currentStageId() === "rain-port" && window.isS2ArtProdEnabled?.()) ? 0.5 : 1; // S2 dev：夜色遮罩減半，建築不被壓成剪影
    const nightAlpha = 0.72 * s2NightLift * Math.pow(1 - progress, 1.05) * (1 - lampOut) + 0.97 * lampOut; // 燈滅時整個夜色壓到近乎全黑

    // 1. 主角提燈核心光照
    const k = tiltK();
    const z = window.VIEWPORT?.worldZoom?.() || 1;
    lightCamObj.x = camX; lightCamObj.y = camY;
    const playerScreen = window.VIEWPORT?.worldToScreen
      ? window.VIEWPORT.worldToScreen(P.x, P.y, lightCamObj, offset)
      : { x: P.x - camX + offset.x, y: (P.y - camY + offset.y) * k };
    const screenPx = playerScreen.x;
    const screenPy = playerScreen.y;
    const flicker = allowsMotion() ? Math.sin(elapsed * 16) * 3 : 0;
    const baseRadius = Math.max(16, (150 + clamp(oil / Math.max(1, maxOil), 0, 1) * 170 + flicker) * (1 - lampOut)) * z;
    const rainPort = currentStageId() === "rain-port";
    if (rainPort && baseRadius > 15 && window.PORT_PERF?.config?.lighting === "direct") {
      ctx.save();
      ctx.translate(screenPx,screenPy);
      ctx.scale(1,k);
      const night = ctx.createRadialGradient(0,0,15,0,0,baseRadius);
      for (const [position, opacity] of [[0,0],[.4,.15],[.8,.65],[1,1]]) {
        night.addColorStop(position,`rgba(${nightR}, ${nightG}, ${nightB}, ${nightAlpha*opacity})`);
      }
      ctx.fillStyle = night;
      ctx.fillRect(area.left-screenPx,(area.top-screenPy)/k,area.width,area.height/k);
      ctx.restore();
      if (lampOut < 1) paintWarmPool(screenPx,screenPy,baseRadius*.62);
      return;
    }

    lightCtx.globalCompositeOperation = "source-over";
    lightCtx.clearRect(area.left, area.top, area.width, area.height);
    lightCtx.fillStyle = `rgba(${nightR}, ${nightG}, ${nightB}, ${nightAlpha})`;
    lightCtx.fillRect(area.left, area.top, area.width, area.height);
    lightCtx.globalCompositeOperation = "destination-out";

    const playerGlow = lightCtx.createRadialGradient(screenPx, screenPy, 15, screenPx, screenPy, baseRadius);
    playerGlow.addColorStop(0, "rgba(0,0,0,1)");
    playerGlow.addColorStop(0.4, "rgba(0,0,0,0.85)");
    playerGlow.addColorStop(0.8, "rgba(0,0,0,0.35)");
    playerGlow.addColorStop(1, "rgba(0,0,0,0)");

    lightCtx.save();
    if(k!==1){lightCtx.translate(screenPx,screenPy);lightCtx.scale(1,k);lightCtx.translate(-screenPx,-screenPy);}
    lightCtx.fillStyle = playerGlow;
    lightCtx.beginPath();
    lightCtx.arc(screenPx, screenPy, baseRadius, 0, 6.28);
    lightCtx.fill();
    lightCtx.restore();

    // 2. 街角提燈 (LAMPS) 暖光池（燈滅時一併退去；雨港不使用第一關提燈）
    if (!rainPort) {
      lightCtx.globalAlpha = 1 - lampOut;
      const lampRadius = 125 * z;
      for (let i = 0; i < LAMPS.length; i++) {
        const l = LAMPS[i];
        const lampScreen = window.VIEWPORT?.worldToScreen
          ? window.VIEWPORT.worldToScreen(l.x, l.y + 8, lightCamObj, offset)
          : { x: l.x - camX + offset.x, y: (l.y + 8 - camY + offset.y) * k };
        const lx = lampScreen.x;
        const ly = lampScreen.y - 30 * z;
        if (lx < area.left - lampRadius || lx > area.right + lampRadius || ly < area.top - lampRadius || ly > area.bottom + lampRadius) continue;
        const g = lightCtx.createRadialGradient(lx, ly, 10, lx, ly, lampRadius);
        g.addColorStop(0, "rgba(0,0,0,0.95)");
        g.addColorStop(0.5, "rgba(0,0,0,0.5)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        lightCtx.save();
        if(k!==1){lightCtx.translate(lx,ly);lightCtx.scale(1,k);lightCtx.translate(-lx,-ly);}
        lightCtx.fillStyle = g;
        lightCtx.beginPath();
        lightCtx.arc(lx, ly, lampRadius, 0, 6.28);
        lightCtx.fill();
        lightCtx.restore();
      }
      lightCtx.globalAlpha = 1;
    }

    // 夜色遮罩只合成一次。暖光是燈暈上的少數徑向漸層，不再鋪第二張全螢幕。
    ctx.drawImage(lightCv, area.left, area.top, area.width, area.height);
    if (lampOut < 1) paintWarmPool(screenPx, screenPy, baseRadius * 0.62);
    if (lampOut < 1 && !rainPort) {
      const warmRadius = 76 * z;
      for (let i = 0; i < LAMPS.length; i++) {
        const l = LAMPS[i];
        const lampScreen = window.VIEWPORT?.worldToScreen
          ? window.VIEWPORT.worldToScreen(l.x, l.y + 8, lightCamObj, offset)
          : { x: l.x - camX + offset.x, y: (l.y + 8 - camY + offset.y) * k };
        const lx = lampScreen.x;
        const ly = lampScreen.y - 30 * z;
        if (lx < area.left - warmRadius || lx > area.right + warmRadius || ly < area.top - warmRadius || ly > area.bottom + warmRadius) continue;
        paintWarmPool(lx, ly, warmRadius);
      }
    }

    function paintWarmPool(x, y, radius) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 1 - lampOut;
      if(k!==1){ctx.translate(x,y);ctx.scale(1,k);ctx.translate(-x,-y);}
      const warm = ctx.createRadialGradient(x, y, radius * 0.05, x, y, radius);
      warm.addColorStop(0, "rgba(255, 186, 96, 0.20)");
      warm.addColorStop(0.55, "rgba(255, 140, 64, 0.07)");
      warm.addColorStop(1, "rgba(255, 120, 40, 0)");
      ctx.fillStyle = warm;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, 6.28);
      ctx.fill();
      ctx.restore();
    }
  }

  const damageFontFamily = "'Zen Maru Gothic', sans-serif";
  const damageCellW = 128, damageCellH = 64, damageTileScale = 2, damageColumns = 8, damageRows = 12;
  const damageTiles = new Map(), damageSlotKeys = [];
  let damageAtlas, damageCursor = 0, damageAudit = null;
  const damageCapacity=damageColumns*damageRows;
  function clearDamageAtlas() {
    if (damageAtlas) damageAtlas.canvas.width=damageAtlas.canvas.height=0;
    damageAtlas=undefined;
    damageTiles.clear();
    damageSlotKeys.length=damageCursor=0;
  }
  window.document?.fonts?.addEventListener?.("loadingdone",() => {
    clearDamageAtlas();
  });

  function drawCachedDamage(d, message, tilt, alpha, fontSize) {
    // Direct stroke and fill each blend at fractional alpha. Keep that path
    // for fades, where blitting a precomposited tile would change the outline.
    if (alpha!==1 || fontSize<=0) return false;
    if (!damageAtlas) {
      const canvas = document.createElement("canvas");
      canvas.width = damageCellW*damageColumns;
      canvas.height = damageCellH*damageRows;
      const context = canvas.getContext("2d");
      if (!context?.measureText) return false;
      damageAtlas = {canvas,context};
    }
    const {canvas,context} = damageAtlas;
    const key = `${fontSize}/${d.color}/${ctx.textBaseline}/${ctx.lineJoin}/${ctx.miterLimit}/${message}`;
    let tile = damageTiles.get(key);
    if (!tile) {
      context.font = `900 ${fontSize*damageTileScale}px ${damageFontFamily}`;
      context.textAlign = "center";
      context.textBaseline = ctx.textBaseline;
      const metrics = context.measureText(message);
      const width = 2*Math.ceil(Math.max(metrics.actualBoundingBoxLeft,metrics.actualBoundingBoxRight)+6);
      const height = Math.ceil(metrics.actualBoundingBoxAscent+metrics.actualBoundingBoxDescent+12);
      if (!(width > 0 && height > 0) || width > damageCellW || height > damageCellH) return false;
      const slot = damageCursor;
      damageCursor=(damageCursor+1)%damageCapacity;
      const evicted=damageTiles.delete(damageSlotKeys[slot]);
      damageSlotKeys[slot] = key;
      const x = slot % damageColumns * damageCellW, y = Math.floor(slot/damageColumns)*damageCellH;
      const baseline = Math.ceil(metrics.actualBoundingBoxAscent)+6;
      context.clearRect(x,y,damageCellW,damageCellH);
      context.textAlign = "center";
      context.strokeStyle = "#211b20";
      context.lineWidth = 3.5*damageTileScale;
      context.lineJoin=ctx.lineJoin;
      context.miterLimit=ctx.miterLimit;
      context.strokeText(message,x+width/2,y+baseline);
      context.fillStyle = d.color;
      context.fillText(message,x+width/2,y+baseline);
      tile = {x,y,width,height,baseline};
      damageTiles.set(key,tile);
      if (damageAudit) {
        damageAudit.builds++;
        damageAudit.evictions+=Number(evicted);
        damageAudit.peakEntries=Math.max(damageAudit.peakEntries,damageTiles.size);
      }
    } else if (damageAudit) damageAudit.hits++;
    ctx.globalAlpha = alpha;
    ctx.drawImage(canvas,tile.x,tile.y,tile.width,tile.height,
      d.x-tile.width/(2*damageTileScale),d.y-tile.baseline/(damageTileScale*tilt),
      tile.width/damageTileScale,tile.height/(damageTileScale*tilt));
    return true;
  }

  function paintNumericDamage(ctx,message,x,y,fontSize,color) {
    ctx.font=`900 ${fontSize}px ${damageFontFamily}`;
    ctx.strokeStyle="#211b20";ctx.lineWidth=3.5;
    ctx.strokeText(message,x,y);ctx.fillStyle=color;ctx.fillText(message,x,y);
  }

  function drawDamageNumbers() {
    ctx.save();
    const k = tiltK();
    const useAtlas = window.PORT_PERF?.config?.damageText === "atlas";
    const dense = dmgNumbers.length > 18;
    let normal = dense ? 10 : Infinity, critical = dense ? 6 : Infinity;
    for (let i = dmgNumbers.length - 1; i >= 0; i--) {
      const d = dmgNumbers[i];
      const ordinary = typeof d.val === "number" && !d.boss && !d.isCrit;
      if (ordinary && normal-- <= 0) continue;
      if (d.isCrit && !d.boss && critical-- <= 0) continue;
      const alpha = clamp(d.life / 0.3, 0, 1) * (dense && ordinary ? .74 : 1);
      const fontSize = Math.round(20*d.scale);
      const message=String(d.val);
      const numeric=(useAtlas || damageAudit) && /^[+-]?\d{1,5}(?:\.\d)?$/.test(message);
      if (useAtlas && numeric && drawCachedDamage(d,message,k,alpha,fontSize)) {
        if (damageAudit) damageAudit.atlasDraws++;
        continue;
      }
      if (numeric && damageAudit) {
        damageAudit.originalDraws++;
        if (useAtlas) damageAudit.fallbacks++;
      }
      ctx.save();
      if(k!==1){ctx.translate(d.x,d.y);ctx.scale(1,1/k);ctx.translate(-d.x,-d.y);}
      ctx.globalAlpha = alpha;
      ctx.textAlign = "center";
      if (message.includes("燈油")) {
        // 貼在畫面上的短御札／朱印警示：仍跟隨原世界座標及生命週期。
        // 不改數值傷害、Boss label 的繪法與更新頻率。
        ctx.save();
        const fontSize=Math.max(15,Math.round(17*d.scale));
        ctx.font=`900 ${fontSize}px 'Yokai Noto JP', 'Noto Sans JP','Zen Maru Gothic',sans-serif`;
        const halfW=clamp(ctx.measureText(message).width/2+17,60,215);
        const cy=d.y-8,h=32,tip=8,px=d.x;
        ctx.fillStyle="rgba(33,24,25,.90)";
        ctx.beginPath();ctx.moveTo(px-halfW+tip,cy-h/2);
        ctx.lineTo(px+halfW-tip,cy-h/2);ctx.lineTo(px+halfW,cy);
        ctx.lineTo(px+halfW-tip,cy+h/2);
        ctx.lineTo(px-halfW+tip,cy+h/2);ctx.lineTo(px-halfW,cy);ctx.closePath();
        ctx.fill();
        ctx.lineWidth=1.7;ctx.strokeStyle="#c79373";ctx.stroke();
        // 封緘朱印與不完全對稱的墨痕。
        ctx.fillStyle="#a94d43";ctx.beginPath();
        ctx.arc(px-halfW+13,cy,6,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle="rgba(230,182,125,.45)";
        ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(px-halfW+26,cy+10);
        ctx.lineTo(px+halfW-10,cy+9);ctx.stroke();
        ctx.fillStyle="#f1d5b6";ctx.fillText(message,px+5,cy+fontSize*.33,halfW*2-33);
        ctx.restore();
      } else {
        paintNumericDamage(ctx,message,d.x,d.y,fontSize,d.color);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function katanaVfxArt(rank = 3) {
    const ranked = window.skillVfxArt?.("katana", rank);
    if (ranked && ranked.naturalWidth > 0 && ranked.naturalHeight > 0) return { img: ranked, mirror: false };
    // 禁止等級圖尚未載入時顯示舊 katana.webp；寧用 Canvas 刀弧作短暫備援。
    return null;
  }

  function drawKatanaSlashArt(s, alpha, tierIdx, progress) {
    const rank = tierIdx + 1;
    const resolved = katanaVfxArt(rank);
    if (!resolved) return false;
    const { img, mirror } = resolved;
    const scale = [0.78, 0.86, 0.94, 1.02, 1.25][tierIdx];
    const h = s.radius * 2.02 * scale;
    const w = h * img.naturalWidth / img.naturalHeight;
    const forward = rank <= 4
      ? s.radius * (0.08 + progress * 0.04)
      : s.radius * 0.82;
    const sweep = (progress - 0.48) * [0.08, 0.1, 0.12, 0.14, 0.18][tierIdx];

    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle + sweep);
    if(s.flipY)ctx.scale(1,-1);
    if (rank >= 3) {
      ctx.save();
      ctx.globalAlpha = alpha * (rank === 5 ? 0.22 : 0.13);
      ctx.translate(-s.radius * 0.1, rank === 4 ? 5 : -7);
      ctx.rotate(rank === 5 ? -0.075 : -0.045);
      ctx.translate(forward + w * (rank <= 4 ? 0.04 : 0.14), 0);
      if (mirror) ctx.scale(-1, 1);
      ctx.drawImage(img, -w * 0.52, -h * 0.5, w * 1.04, h * 1.04);
      ctx.restore();
    }
    ctx.globalAlpha = alpha * [0.82, 0.88, 0.92, 0.96, 1][tierIdx];
    ctx.save();
    ctx.translate(forward + w * (rank <= 4 ? 0.02 : 0.12), 0);
    if (mirror) ctx.scale(-1, 1);
    ctx.drawImage(img, -w * 0.5, -h * 0.5, w, h);
    ctx.restore();

    ctx.restore();
    return true;
  }

  function drawSlashArcs(present) {
    ctx.save();
    for (const s of slashArcs) {
      const paintSlash = () => {
      const progress = 1 - (s.life / s.maxLife);
      const tierIdx = Math.min(5, Math.max(1, s.tier || 3)) - 1;
      const alpha = s.life / s.maxLife * [0.8, 0.85, 0.95, 1, 1][tierIdx];
      if (drawKatanaSlashArt(s, alpha, tierIdx, progress)) return;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      if(s.flipY)ctx.scale(1,-1);

      // 1. 三日月流光刀芒多邊形 (Crescent Blade Polygon - 刀背厚、刀尖刀尾銳利如針)
      const steps = 28;
      const startAng = -s.spread / 2;
      const endAng = s.spread / 2;
      const maxThick = [7, 8, 12, 17, 28][tierIdx] * (0.55 + 0.45 * alpha);

      ctx.beginPath();
      // 外弧線 (Outer cutting edge)
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const ang = startAng + t * (endAng - startAng);
        const th = Math.sin(t * Math.PI) * maxThick;
        const r = s.radius + th * 0.55;
        const px = Math.cos(ang) * r;
        const py = Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      // 內弧線 (Inner cutting edge 回推)
      for (let i = steps; i >= 0; i--) {
        const t = i / steps;
        const ang = startAng + t * (endAng - startAng);
        const th = Math.sin(t * Math.PI) * maxThick;
        const r = s.radius - th * 0.45;
        const px = Math.cos(ang) * r;
        const py = Math.sin(ang) * r;
        ctx.lineTo(px, py);
      }
      ctx.closePath();

      // 單刃 → 雙刃 → 三刃；Lv5 加強實色金光與厚度。
      ctx.fillStyle = tierIdx === 4 ? `rgba(255, 208, 102, ${alpha * 0.9})` : `rgba(226, 192, 128, ${alpha * 0.75})`;
      ctx.fill();

      // 2. 刀尖極限鋒刃白熱光芒 (Razor Sharp Core Line)
      ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.95})`;
      ctx.lineWidth = [1.6, 1.7, 2.2, 2.8, 3.8][tierIdx];
      ctx.beginPath();
      ctx.arc(0, 0, s.radius, startAng + 0.08, endAng - 0.04);
      ctx.stroke();

      // 高階增加獨立刀刃，而不是疊大面積光暈。
      for (let layer = 0; layer < tierIdx; layer++) {
        ctx.strokeStyle = `rgba(217, 177, 102, ${alpha * (0.75 - layer * 0.15)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, s.radius * (0.89 - layer * 0.08), startAng + 0.15 + layer * 0.1, endAng - 0.12);
        ctx.stroke();
      }

      // Lv5 特有：次元裂隙與交錯居合劍芒 (Dimensional Cross-Cutting Blades)
      if (tierIdx === 4) {
        ctx.strokeStyle = `rgba(16, 12, 24, ${alpha * 0.85})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        for (let i = 0; i <= 6; i++) {
          const a = startAng + (i / 6) * (endAng - startAng);
          const r = s.radius + (i % 2 === 0 ? 14 : -12);
          const px = Math.cos(a) * r, py = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();

        ctx.strokeStyle = `rgba(142, 232, 255, ${alpha * 0.9})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        const midA = (startAng + endAng) / 2;
        ctx.moveTo(Math.cos(midA - 0.45) * (s.radius - 32), Math.sin(midA - 0.45) * (s.radius - 32));
        ctx.lineTo(Math.cos(midA + 0.45) * (s.radius + 36), Math.sin(midA + 0.45) * (s.radius + 36));
        ctx.stroke();
      }

      // 4. 刀刃破裂火星 (Flying Sparks along the cutting arc)
      const sparkCount = [3, 6, 9, 12, 24][tierIdx];
      for (let k = 0; k < sparkCount; k++) {
        const st = (k + (s.life * 13) % 1) / sparkCount;
        const sang = startAng + st * (endAng - startAng);
        const sr = s.radius + (Math.sin(k * 7.3) * 16) + progress * 24;
        const sx = Math.cos(sang) * sr;
        const sy = Math.sin(sang) * sr;
        ctx.fillStyle = k % 3 === 0 ? "#ffffff" : k % 3 === 1 ? "#ffe082" : "#98f5ff";
        ctx.fillRect(sx - 1.5, sy - 1.5, 3, 3);
      }

      ctx.restore();
      };
      const paint=()=>{
        if (window.VIEWPORT?.upright) window.VIEWPORT.upright(ctx,s.x,s.y,paintSlash);
        else paintSlash();
      };
      if (present) present(s,paint,!!katanaVfxArt(Math.min(5,Math.max(1,s.tier||3))));
      else paint();
    }
    ctx.restore();
  }

    // 水墨雲影：低透明平塗墨團，不使用現代柔光徑向漸層。
  function drawGroundParallax(elapsed, dawnTime, cam = { x: camX, y: camY }) {
    if (!allowsMotion()) return;
    const area = worldBounds();
    ctx.save();
    const cloudSpeed = elapsed * 15;
    const cloudParallax = sakuraDepthOn() ? (depthMode() === "enhanced" ? 0.55 : 0.42) : 0.20;
    const cx0 = cam.x * (1 - cloudParallax) + cloudSpeed;
    const cy0 = cam.y * (1 - cloudParallax) + cloudSpeed * 0.4;
    const worldLeft = cam.x + area.left - 100;
    const worldTop = cam.y + area.top - 100;
    const worldW = area.width + 200;
    const worldH = area.height + 200;

    for (let c = 0; c < 3; c++) {
      const seed = c * 520;
      const px = worldLeft + ((cx0 + seed) % (worldW + 500)) - 250;
      const py = worldTop + ((cy0 + seed * 0.7) % (worldH + 400)) - 200;
      ctx.fillStyle = c%2 ? "rgba(22, 23, 31, 0.055)" : "rgba(18, 20, 28, 0.075)";
      ctx.beginPath();ctx.ellipse(px,py,270,150,0.2,0,6.28);ctx.fill();
      ctx.fillStyle = "rgba(13, 15, 22, 0.04)";
      ctx.beginPath();ctx.ellipse(px+70,py-18,185,82,-0.08,0,6.28);ctx.fill();
    }
    ctx.restore();
  }

  // 中景夜霧改為薄墨刷痕：以兩層低透明橢圓代替高斯體積霧。
  function drawMistParallax(elapsed, dawnTime, cam = { x: camX, y: camY }) {
    if (!allowsMotion()) return;
    const area = bounds();
    ctx.save();
    const layered = sakuraDepthOn();
    const enhanced = depthMode() === "enhanced";
    const mistYBase = [area.top + area.height * 0.26, area.top + area.height * 0.68];
    for (let m = 0; m < 2; m++) {
      const mSpeed = (m === 0 ? 12 : -9) * elapsed;
      const basePhase = m * 3.1 + elapsed * 0.4;
      const puffs = 4;
      const step = (area.width + 500) / puffs;
      const follow = layered && m === 0 ? (enhanced ? 0.12 : 0.18) : 0.45;
      for (let i = 0; i < puffs; i++) {
        const seed = i * 197 + m * 431;
        const driftX = ((cam.x * follow + mSpeed + i * step) % (area.width + 500)) - 250;
        const px = area.left + driftX;
        const py = mistYBase[m] + Math.sin(basePhase + i * 1.4) * 20 + ((cam.y * 0.15) % 40);
        const rx = 180 + (seed % 60);
        const ry = 46 + (seed % 20);

        const farAlpha = layered ? (enhanced ? 0.06 : 0.048) : 0.018;
        const nearAlpha = layered ? 0.02 : 0.016;
        ctx.fillStyle = m===0 ? `rgba(132, 145, 166, ${farAlpha})` : `rgba(154, 148, 151, ${nearAlpha})`;
        ctx.beginPath();ctx.ellipse(px,py,rx,ry,Math.sin(basePhase+i)*0.04,0,6.28);ctx.fill();
        ctx.fillStyle = "rgba(210, 202, 183, 0.010)";
        ctx.beginPath();ctx.ellipse(px-35,py+7,rx*.72,ry*.48,-0.05,0,6.28);ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawPortAtmosphereRain(targetCtx, area, elapsed) {
    if (!allowsMotion()) return;
    const slant = 0.18; // 保持一致方向斜率
    const spanX = area.width + 160;
    const spanY = area.height + 160;
    const camDriftX = camX * 0.25;
    const camDriftY = camY * 0.25;
    targetCtx.save();
    targetCtx.lineCap = "round";

    const mutedRain = isBatchCStage12();
    // 1. 分層細雨 (front/back 細雨)：總共 46 條，清晰可見且完全在 60 FPS 預算內
    const layers = mutedRain ? [
      { count: 24, speed: 480, len: 16, width: 1.0, alpha: 0.18, color: "112, 148, 178" },
      { count: 22, speed: 700, len: 24, width: 1.3, alpha: 0.26, color: "130, 168, 198" }
    ] : [
      // Back layer (後層較細、較淡)
      { count: 24, speed: 480, len: 16, width: 1.1, alpha: 0.30, color: "172, 214, 238" },
      // Front layer (前層稍長、稍亮)
      { count: 22, speed: 700, len: 26, width: 1.5, alpha: 0.48, color: "195, 235, 255" }
    ];

    let streakIndex = 0;
    const batch = window.PORT_PERF?.config?.rainBatch !== false;
    for (const layer of layers) {
      targetCtx.lineWidth = layer.width;
      targetCtx.strokeStyle = `rgba(${layer.color}, ${layer.alpha})`;
      if (batch) targetCtx.beginPath();
      for (let i = 0; i < layer.count; i++, streakIndex++) {
        const seed = streakIndex * 73 + 17;
        const speed = layer.speed * (0.88 + ((seed % 29) / 29) * 0.24);
        const travelX = speed * slant;
        const baseX = ((seed * 137) % spanX);
        const baseY = ((seed * 223) % spanY);
        // 確保取模運算在負數偏移時依然週期平滑無突變
        const rawX = (baseX + elapsed * travelX + camDriftX) % spanX;
        const rawY = (baseY + elapsed * speed + camDriftY) % spanY;
        const x = area.left + ((rawX + spanX) % spanX) - 40;
        const y = area.top + ((rawY + spanY) % spanY) - 40;
        const len = layer.len;
        if (!batch) targetCtx.beginPath();
        targetCtx.moveTo(x, y);
        targetCtx.lineTo(x + len * slant, y + len);
        if (!batch) targetCtx.stroke();
      }
      if (batch) targetCtx.stroke();
    }

    // 2. 弱地面雨點 (微小水花/雨滴落點)：落在可視陸地石板、碼頭與屋前
    // 總共 18 點，快速生滅，不遮擋人物與 HUD
    targetCtx.lineWidth = 1.0;
    for (let d = 0; d < 18; d++) {
      const dSeed = d * 89 + 31;
      const dCycle = (elapsed * 2.4 + (dSeed % 23) / 23.0) % 1.0;
      if (dCycle > 0.35) continue; // 只在水花觸地瞬間顯示
      const dFrac = dCycle / 0.35; // 0..1
      const dbX = (dSeed * 163) % spanX;
      const dbY = (dSeed * 251) % spanY;
      const dx = area.left + (((dbX + camDriftX * 0.8) % spanX + spanX) % spanX) - 20;
      const dy = area.top + (((dbY + camDriftY * 0.8) % spanY + spanY) % spanY) - 20;
      const dAlpha = (1.0 - dFrac) * (mutedRain ? 0.20 : 0.38);
      targetCtx.strokeStyle = `rgba(${mutedRain ? "122, 160, 190" : "195, 235, 255"}, ${dAlpha})`;
      targetCtx.beginPath();
      // 微小橢圓水波弧 (半徑 1.5 ~ 3.5px)
      const rad = 1.5 + dFrac * 2.2;
      targetCtx.ellipse(dx, dy, rad, rad * 0.45, 0, 0, 6.283);
      targetCtx.stroke();
    }

    targetCtx.restore();
  }

  let sakuraPetalBoost = false;
  let lastAtmosphere = {petals:0, fireflies:0, boost:false, drawn:false};
  function setSakuraPetalBoost(on) { sakuraPetalBoost = on === true; }
  function drawAtmosphere(elapsed, petalCount = 50, fireflyCount = FIREFLIES.length, rainTime = elapsed, rasterPetals = null) {
    lastAtmosphere = {petals:petalCount, fireflies:fireflyCount, boost:sakuraPetalBoost, drawn:allowsMotion()};
    if (!allowsMotion()) return;
    const area = bounds();
    ctx.save();

    // 雨港大氣層：持續細密有方向分層雨絲
    if (currentStageId() === "rain-port" && rainTime !== null) {
      drawPortAtmosphereRain(ctx, area, rainTime);
    }
    // 飄動櫻花雨 (按景深層次繪製，近景帶有柔邊大氣光芒)
    for (let i = 0; i < Math.min(SAKURA.length, petalCount); i++) {
      const p = SAKURA[i];
      const sx = p.x, sy = p.y;
      if (sx < area.left - 30 || sx > area.right + 30 || sy < area.top - 30 || sy > area.bottom + 30) continue;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(p.rot);
      const radius = p.size;
      if (rasterPetals) {
        const art = rasterPetals[i % rasterPetals.length];
        const width = Math.min(23, Math.max(5, radius * (1 + (i % 4) * .08)));
        const height = width * art.naturalHeight / art.naturalWidth;
        ctx.globalAlpha *= Math.min(.9,p.alpha*(.55+p.depth*.2));
        ctx.drawImage(art,-width/2,-height/2,width,height);
        ctx.restore();
        continue;
      }
      if (p.depth > 1.2) {
        ctx.fillStyle = `rgba(192, 151, 166, ${p.alpha * 0.72})`;
      } else if (p.depth < 0.8) {
        ctx.fillStyle = `rgba(154, 119, 136, ${p.alpha * 0.50})`;
      } else {
        ctx.fillStyle = `rgba(181, 137, 155, ${p.alpha * 0.70})`;
      }
      ctx.beginPath();
      ctx.ellipse(0, 0, radius, radius * 0.55, 0, 0, 6.28);
      ctx.fill();
      ctx.restore();
    }

    // 螢火蟲 (夜行幽火 / 浮世繪木版幽火光暈)
    for (let i = 0; i < Math.min(FIREFLIES.length, fireflyCount); i++) {
      const f = FIREFLIES[i];
      const fx = f.x + Math.sin(elapsed * 2 + f.phase) * 30;
      const fy = f.y + Math.cos(elapsed * 1.5 + f.phase) * 20;
      if (fx < area.left - 20 || fx > area.right + 20 || fy < area.top - 20 || fy > area.bottom + 20) continue;
      const pulse = 0.4 + 0.6 * Math.sin(elapsed * 4 + f.phase);
      // 外層和紙水墨幽火光暈 (Soft Ink-Wash Spirit Aura)
      ctx.fillStyle = `rgba(142, 218, 192, ${pulse * 0.32})`;
      ctx.beginPath();
      ctx.arc(fx, fy, 5.5, 0, 6.28);
      ctx.fill();
      // 內層暖玉白芯 (Warm Jade Luminous Core)
      ctx.fillStyle = `rgba(235, 255, 240, ${pulse * 0.85})`;
      ctx.beginPath();
      ctx.arc(fx, fy, 2.2, 0, 6.28);
      ctx.fill();
    }
    ctx.restore();
  }

  let bossHazardPass = "UNHANDLED";

  function bossHazardRipple() {
    const img = typeof window !== "undefined" ? window.PORT_ART?.ripple : null;
    return img && img.naturalWidth > 0 ? img : null;
  }

  // alpha>16 的含端點框：左16 上37 右112 下91。右/下用排除端 113/92，寬97 高55。
  const RIPPLE_BOX = Object.freeze({ l: 16, t: 37, r: 113, b: 92 });

  function drawRippleCircle(c, img, x, y, diameter, alpha) {
    const iw = img.naturalWidth || img.width || 128;
    const ih = img.naturalHeight || img.height || 128;
    const bw = RIPPLE_BOX.r - RIPPLE_BOX.l;
    const bh = RIPPLE_BOX.b - RIPPLE_BOX.t;
    const destW = diameter * iw / bw;
    const destH = diameter * ih / bh;
    const cx = ((RIPPLE_BOX.l + RIPPLE_BOX.r) / 2) / iw;
    const cy = ((RIPPLE_BOX.t + RIPPLE_BOX.b) / 2) / ih;
    c.save();
    c.globalAlpha = alpha;
    c.drawImage(img, x - cx * destW, y - cy * destH, destW, destH);
    c.restore();
  }

  function bossHazardArt(kind) {
    // Older boss AI variants use aliases. Normalize before image lookup.
    const canonical = ({ tidal_surge: "tidalFan", tide_fan: "tidalFan",
      whirlpool_spout: "rainVortex", vortex: "rainVortex" })[kind] || kind;
    if (!["slam","charge","ring","tide","tidalFan","rainVortex"].includes(canonical)) return null;
    if (typeof window === "undefined" || window.isBossHazardArtEnabled?.() !== true) return null;
    const image = window.BOSS_HAZARD_ART_IMG?.[canonical];
    const def = window.BOSS_HAZARD_ART?.[canonical];
    if (!image || !def || !(image.naturalWidth > 0) || !(image.naturalHeight > 0)) {
      // Pending images already have a request. Failed ones use the loader's retry cooldown.
      if (window.BOSS_HAZARD_ART_STATUS?.[canonical] !== "loading") window.refreshBossHazardArt?.();
      return null;
    }
    return { image, bbox: def.bbox, def };
  }

  function bossPhaseAlpha(h, elapsed, motion) {
    const u = Math.max(0, Math.min(1, (Number(h.t) || 0) / (h.duration > 0 ? h.duration : 1)));
    if (h.phase === "recovery") return 0.36 * (1 - u);
    if (h.phase === "active") return 0.9;
    return motion ? 0.58 + 0.1 * Math.sin((Number(elapsed) || 0) * 7) : 0.68;
  }

  // 只裁 alpha bbox；旋轉時繞目標框中心，讓圖案跟著真危險幾何。
  function bossImageBox(c, art, x, y, w, h, angle = 0) {
    const [l, t, r, b] = art.bbox || [];
    const sw = r - l, sh = b - t;
    if (!(sw > 0 && sh > 0 && w > 0 && h > 0)) return 0;
    c.save();
    if (angle) {
      c.translate(x + w / 2, y + h / 2);
      c.rotate(angle);
      c.drawImage(art.image, l, t, sw, sh, -w / 2, -h / 2, w, h);
    } else {
      c.drawImage(art.image, l, t, sw, sh, x, y, w, h);
    }
    c.restore();
    return 1;
  }

  // slam：真危險圓 h.r；圖片只在水紋 bbox 內，不外擴 r+30。
  function paintSlam(c, art, h) {
    const r = h.r > 0 ? h.r : 150;
    c.beginPath();
    c.arc(h.x, h.y, r, 0, Math.PI * 2);
    c.clip();
    return bossImageBox(c, art, h.x - r, h.y - r, r * 2, r * 2);
  }

  // charge：預告 403x104 朝向帶＋端點；active/recovery 只跟真 owner。
  function paintCharge(c, art, h, owner) {
    const r = h.r > 0 ? h.r : 52;
    const angle = Number.isFinite(h.angle) ? h.angle : 0;
    if ((h.phase || "telegraph") !== "telegraph") {
      // 不可用 h.x/h.y 冒充真 Boss；缺 owner 由 handler 回 false。
      if (!owner || !Number.isFinite(owner.x) || !Number.isFinite(owner.y)) return 0;
      c.beginPath();
      c.arc(owner.x, owner.y, r, 0, Math.PI * 2);
      c.clip();
      return bossImageBox(c, art, owner.x - r, owner.y - r, r * 2, r * 2, angle - Math.PI / 4);
    }
    const length = 620 * 0.65; // 403 world units, 與 BOSS_AI active travel 同長
    c.translate(h.x, h.y);
    c.rotate(angle);
    c.beginPath();
    c.moveTo(0, -r);
    c.lineTo(length, -r);
    c.arc(length, 0, r, -Math.PI / 2, Math.PI / 2);
    c.lineTo(0, r);
    c.arc(0, 0, r, Math.PI / 2, Math.PI * 1.5);
    c.closePath();
    c.clip();
    let n = 0;
    for (let x = -r; x < length + r; x += r * 1.75) {
      n += bossImageBox(c, art, x, -r, r * 2, r * 2, -Math.PI / 4);
    }
    // 端點：同一主圖，依 h.angle 對齊，畫在完整 403 路徑尾端。
    n += bossImageBox(c, art, length - r, -r, r * 2, r * 2, -Math.PI / 4);
    return n;
  }

  // ring：精確 prevR-28..h.r+28 帶；gap 與內洞由 clip 留空，不用時間重推半徑。
  function paintRing(c, art, h) {
    const current = h.r > 0 ? h.r : 80;
    const previous = Number.isFinite(h.prevR) && h.prevR > 0 ? h.prevR : current;
    const inner = Math.max(0, previous - 28);
    const outer = current + 28;
    if (!(outer > inner)) return -1;
    const gap = Number.isFinite(h.gapAngle) ? h.gapAngle : 0;
    const gapWidth = Number.isFinite(h.gapWidth) && h.gapWidth > 0
      ? Math.min(h.gapWidth, Math.PI * 2)
      : Math.PI / 2;
    if (gapWidth >= Math.PI * 2 - 1e-6) return -1;
    const a0 = gap + gapWidth / 2;
    const a1 = gap + Math.PI * 2 - gapWidth / 2;
    c.beginPath();
    c.arc(h.x, h.y, outer, a0, a1);
    c.lineTo(h.x + Math.cos(a1) * inner, h.y + Math.sin(a1) * inner);
    c.arc(h.x, h.y, inner, a1, a0, true);
    c.closePath();
    c.clip();
    // 單向月牙不可只貼一張：同圖多方向旋轉，讓危險環周界都有主圖。
    let n = 0;
    for (let i = 0; i < 6; i++) {
      n += bossImageBox(c, art, h.x - outer, h.y - outer, outer * 2, outer * 2, i * Math.PI / 3);
    }
    return n;
  }

  // tide：h.progress 真波前 ±60；lateral 兩段危險區排除 safeOffset±safeWidth/2。
  function bossVisibleLateral(c, h, cos, sin) {
    if (c.canvas && typeof c.getTransform === "function") {
      const m = c.getTransform(), det = m.a * m.d - m.b * m.c;
      if (Number.isFinite(det) && Math.abs(det) > 1e-12) {
        const values = [];
        for (const [px, py] of [[0, 0], [c.canvas.width, 0], [0, c.canvas.height], [c.canvas.width, c.canvas.height]]) {
          const wx = (m.d * (px - m.e) - m.c * (py - m.f)) / det;
          const wy = (-m.b * (px - m.e) + m.a * (py - m.f)) / det;
          values.push(-sin * (wx - h.x) + cos * (wy - h.y));
        }
        return [Math.floor(Math.min(...values)) - 2, Math.ceil(Math.max(...values)) + 2];
      }
    }
    const span = Math.max(1400, c.canvas?.width || 1600, c.canvas?.height || 900);
    return [-span, span];
  }

  let tideBankSource, tideBank;
  function getTideBank(image) {
    if (image === tideBankSource) return tideBank;
    const bank = document.createElement("canvas");
    bank.width = 560; bank.height = 944;
    const texture = bank.getContext("2d");
    texture.drawImage(image, 0, 117, bank.width, bank.height, 0, 0, bank.width, bank.height);
    // The old two-bank sheet has opaque pixels at both cut edges.
    const edge = texture.createLinearGradient(0, 0, bank.width, 0);
    edge.addColorStop(0, "transparent");
    edge.addColorStop(.15, "black");
    edge.addColorStop(.85, "black");
    edge.addColorStop(1, "transparent");
    texture.globalCompositeOperation = "destination-in";
    texture.fillStyle = edge;
    texture.fillRect(0, 0, bank.width, bank.height);
    tideBankSource = image;
    return tideBank = bank;
  }

  function paintTide(c, art, h) {
    const angle = Number.isFinite(h.angle) ? h.angle : 0;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const lateral = h.presentationLateral || bossVisibleLateral(c, h, cos, sin);
    const progress = Number.isFinite(h.progress) ? h.progress : -280;
    const offset = Number.isFinite(h.safeOffset) ? h.safeOffset : 0;
    const half = (h.safeWidth > 0 ? h.safeWidth : 130) / 2; // 65
    const safeLeft = offset - half;
    const safeRight = offset + half;
    
    // 兩側危險帶（世界座標 lateral 軸）
    const strips = [
      [lateral[0], Math.min(lateral[1], safeLeft)],   // 左危險帶
      [Math.max(lateral[0], safeRight), lateral[1]]   // 右危險帶
    ];
    if (!strips.some(([lo, hi]) => hi > lo)) return -1;
    
    const bank = getTideBank(art.image);
    c.translate(h.x, h.y);
    c.rotate(angle);
    
    let n = 0;
    const waveHeight = 120; // 真實命中波前仍是 ±60
    
    for (const [lo, hi] of strips) {
      if (!(hi > lo)) continue;
      const isRightBank = lo >= safeRight;
      c.save();
      if (isRightBank) {
        // Flip along the hitbox lateral axis, so BOTH natural-alpha inner
        // wave edges recede toward the corridor instead of being cut flat.
        c.translate(0, lo + hi);
        c.scale(1, -1);
      }
      c.drawImage(bank, progress - 60, lo, waveHeight, hi - lo);
      c.restore();
      n++;
    }
    return n;
  }

  // Rain-port alert safety overlay. Called from the pre-actor ground pass
  // in game.js (Canvas order / HD warning sheet), after the sanctuary canopy
  // but below every actor body. Hitboxes remain in AI.
  const telegraphRasters = new WeakMap();
  function brightTelegraph(ctx, image, filter) {
    if (window.PORT_PERF?.config?.bossRaster === false || typeof document === "undefined" || !document.createElement || !("filter" in Object.getPrototypeOf(ctx))) return null;
    let variants = telegraphRasters.get(image);
    if (!variants) telegraphRasters.set(image,variants = new Map());
    if (variants.has(filter)) return variants.get(filter);
    const tile = document.createElement("canvas");
    tile.width = image.naturalWidth;
    tile.height = image.naturalHeight;
    const paint = tile.getContext("2d");
    if (!paint || !("filter" in Object.getPrototypeOf(paint))) return null;
    paint.filter = filter;
    paint.drawImage(image,0,0);
    variants.set(filter,tile);
    return tile;
  }

  function harborWarningReady(kind) {
    const { ring, rail } = window.HARBOR_WARNING_ART || {};
    return !!ring?.naturalWidth && (kind === "rainVortex" || kind === "tidalFan" && rail?.naturalWidth > 0);
  }

  function drawHarborWarningInk(c, h, kind) {
    const { ring, rail } = window.HARBOR_WARNING_ART;
    if (kind === "rainVortex") {
      for (const v of h.vortexes || [h]) {
        const r = (v.r || 32) + 20;
        c.drawImage(ring, v.x - r, v.y - r, r * 2, r * 2);
      }
      return;
    }
    const reach = (h.r || 225) + 30, a = h.startAngle ?? (h.angle || 0) - Math.PI / 3;
    const b = h.endAngle ?? (h.angle || 0) + Math.PI / 3;
    c.save();
    c.translate(h.x, h.y);
    c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, reach, a, b); c.closePath(); c.clip();
    c.drawImage(ring, -reach, -reach, reach * 2, reach * 2);
    for (const angle of [a, b]) {
      c.save(); c.rotate(angle);
      c.drawImage(rail, 0, -10, reach, 20);
      c.restore();
    }
    c.restore();
  }

  function drawPortBossTelegraphOverlay(c, h, elapsed = 0) {
    if (currentStageId() !== "rain-port" || h?.phase !== "telegraph") return false;
    const kind=h.kind;
    if (!["tidalFan","rainVortex","tide"].includes(kind)) return false;
    if (harborWarningReady(kind)) return true;
    const pulse=allowsMotion()? .82+.16*Math.sin((Number(elapsed)||0)*10):.95;
    const ripple=bossHazardRipple();
    c.save();
    c.globalCompositeOperation="screen";
    c.shadowColor="#fff0a2";
    c.shadowBlur=14;
    const outline=draw=>{
      c.save();
      c.lineCap="round";c.lineJoin="round";
      c.strokeStyle="rgba(18,12,37,.86)";c.lineWidth=13;draw();
      c.strokeStyle="rgba(255,243,174,"+pulse+")";c.lineWidth=6;draw();
      c.restore();
    };
    if(kind==="tidalFan"){
      const r=(h.r||225)+30;
      const a=h.startAngle??h.angle-Math.PI/3;
      const b=h.endAngle??h.angle+Math.PI/3;
      if(ripple){
        c.save();c.beginPath();c.moveTo(h.x,h.y);c.arc(h.x,h.y,r,a,b);c.closePath();c.clip();
        const filter="brightness(2.1) saturate(1.7)";
        const baked=brightTelegraph(c,ripple,filter);
        if (!baked) c.filter=filter;
        drawRippleCircle(c,baked || ripple,h.x,h.y,r*2,.85);
        c.restore();
      }
      outline(()=>{
        c.beginPath();c.moveTo(h.x,h.y);
        c.lineTo(h.x+Math.cos(a)*r,h.y+Math.sin(a)*r);
        c.arc(h.x,h.y,r,a,b);
        c.closePath();c.stroke();
      });
    }else if(kind==="rainVortex"){
      for(const v of (h.vortexes||[])){
        const r=(v.r||32)+20;
        if(ripple){
          c.save();
          const filter="brightness(2.2)", baked=brightTelegraph(c,ripple,filter);
          if (!baked) c.filter=filter;
          drawRippleCircle(c,baked || ripple,v.x,v.y,r*2.1,.92);c.restore();
        }
        outline(()=>{c.beginPath();c.arc(v.x,v.y,r,0,Math.PI*2);c.stroke();});
      }
    }else if(kind==="tide"){
      const a=Number.isFinite(h.angle)?h.angle:0;
      const safe=h.safeOffset||0,half=(h.safeWidth||130)/2;
      c.translate(h.x,h.y);c.rotate(a);
      // Two very bright boundary rails mark the FAIR safe corridor.
      for(const y of [safe-half,safe+half]){
        outline(()=>{
          c.beginPath();c.moveTo(-280,y);c.lineTo(280,y);c.stroke();
        });
      }
    }
    c.restore();
    return true;
  }

  // The actual tide hit band remains 120 world units wide. The painted wall
  // is a vertical billboard anchored at that hit band (a 4.5x-tall tsunami),
  // never a secretly enlarged collision box. Only render during active tide.
  function drawPortTsunamiCrest(c,h,upright) {
    if (currentStageId()!=="rain-port"||h?.kind!=="tide"||h.phase!=="active"
      ||typeof upright!=="function")return false;
    const img=window.BOSS_HAZARD_ART_IMG?.tide;
    if(!(img?.naturalWidth>0))return false;
    const a=Number.isFinite(h.angle)?h.angle:0,cos=Math.cos(a),sin=Math.sin(a);
    const progress=Number(h.progress)||0,safe=Number(h.safeOffset)||0;
    const half=(Number(h.safeWidth)||130)/2;
    const width=520,height=120*4.5;
    const u=Math.min(1,Math.max(0,(h.t||0)/Math.max(.1,h.duration||1)));
    const emerge=Math.min(1,u/.22);
    if (!emerge) return true;
    const bank=getTideBank(img);
    const tilt=window.VIEWPORT.tiltScale();
    const top=30-height*emerge;
    const feather=84;
    const sideMargin=12, overlap=.90;
    const nearLeft=safe-half-sideMargin-width/2;
    const nearRight=safe+half+sideMargin+width/2;
    const offsets=[nearLeft-width*overlap,nearLeft,
                   nearRight,nearRight+width*overlap];
    for(let i=0;i<offsets.length;i++){
      const lateral=offsets[i],x=h.x+cos*progress-sin*lateral;
      const y=h.y+sin*progress+cos*lateral;
      const side=i<2?-1:1;
      // Convert billboard pixels back to the AI's world-space lateral axis.
      // The alpha ramp reaches zero exactly at the safe edge, even in tilt.
      const nx=-side*sin, ny=side*cos*emerge/tilt;
      const edge=side*(lateral-safe)+nx*(-width/2)+side*cos*top/tilt-half;
      const dx=nx*width, dy=ny*height;
      if (edge+Math.max(0,dx)+Math.max(0,dy)<=0) continue;
      const needsMask=edge+Math.min(0,dx)+Math.min(0,dy)<feather;
      upright(x,y,()=>{
        c.save();
        c.globalAlpha*=.94*emerge;
        c.translate(x,y);
        let texture=bank;
        if(needsMask){
          const cacheGeometry = emerge === 1 && window.PORT_PERF?.config?.bossRaster;
          if (!tideCrestMask) tideCrestMask = makeCrestMask(width,height);
          // Keep at most one steady masked raster per side. Emerging or
          // changing geometry keeps the original one-surface scratch path.
          const slot = i < 2 ? 0 : 1;
          const crest = cacheGeometry ? crestMasks[slot] ??= {ctx:makeCrestMask(width,height)} : null;
          const mask = crest?.ctx || tideCrestMask;
          if (crest?.bank === bank && crest.nx === nx && crest.ny === ny && crest.edge === edge) {
            c.drawImage(mask.canvas,-width/2,top,width,height*emerge);
            c.restore();
            return;
          }
          mask.globalCompositeOperation="source-over";
          mask.clearRect(0,0,width,height);
          if(side>0){ mask.translate(width,0); mask.scale(-1,1); }
          mask.drawImage(bank,0,0,width,height);
          mask.resetTransform();
          const lengthSq=nx*nx+ny*ny;
          const start=-edge/lengthSq, end=(feather-edge)/lengthSq;
          const gradient=mask.createLinearGradient(nx*start,ny*start,nx*end,ny*end);
          gradient.addColorStop(0,"transparent");
          gradient.addColorStop(.25,"rgba(0,0,0,.16)");
          gradient.addColorStop(.75,"rgba(0,0,0,.84)");
          gradient.addColorStop(1,"black");
          mask.globalCompositeOperation="destination-in";
          mask.fillStyle=gradient;
          mask.fillRect(0,0,width,height);
          texture=mask.canvas;
          if (crest) Object.assign(crest,{bank,nx,ny,edge});
        }else if(side>0){
          c.scale(-1,1);
        }
        c.drawImage(texture,-width/2,top,width,height*emerge);
        c.restore();
      });
    }
    return true;
  }
  let tideCrestMask;
  const crestMasks = [];
  function makeCrestMask(width,height) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas.getContext("2d");
  }

  function paintTidalFan(c, artOrImg, h, phase, elapsed, motion) {
    // 支援兩種呼叫：(c, art, h, phase, elapsed, motion) 或 (c, img, h, phase, elapsed, motion)
    const art = artOrImg.image ? artOrImg : { image: artOrImg, bbox: null };
    // 源圖：tidalFan_v01.png 1254x1254，apex(617,1117) reach 971px，源圖跨角 160度
    // Hit sector stays 120 degrees, while the Boss AI now doubles its
    // radial reach. Both painting and warning use the SAME h.r + 30 bound.
    const img = art.image;
    const bbox = art.bbox || [12, 164, 1247, 1118]; // visible bbox from QA
    const sw = bbox[2] - bbox[0];
    const sh = bbox[3] - bbox[1];
    const centerX = h.x;
    const centerY = h.y;
    const coreR = h.r > 0 ? h.r : 225;
    const reach = coreR + 30;
    
    // Fan angle remains 120 degrees; its safe rear arc must remain intact.
    const startAngle = Number.isFinite(h.startAngle) ? h.startAngle : (h.angle || 0) - Math.PI / 3;
    const endAngle = Number.isFinite(h.endAngle) ? h.endAngle : (h.angle || 0) + Math.PI / 3;
    const fanSpan = endAngle - startAngle; // 應為 2*PI/3
    
    // 源圖錨點：apex 在 (617, 1117)，圖片中心約 (627, 627)
    // 繪製時以 apex 為旋轉中心，向外扇展
    const apexX = 617 - bbox[0]; // 相對 bbox 左上角
    const apexY = 1117 - bbox[1];
    const srcCenterX = sw / 2;
    const srcCenterY = sh / 2;
    
    // 源圖內建中心線角度（apex 指向圖片中心）：用於對齊到判定扇區中心線
    const thetaSrc = Math.atan2(srcCenterY - apexY, srcCenterX - apexX);
    // 判定扇區中心線在 startAngle 旋轉後的座標系中的角度
    const hitboxCenterAngle = fanSpan / 2;
    // 對齊旋轉角：讓源圖中心線落在判定扇區中心線
    const alignAngle = hitboxCenterAngle - thetaSrc;
    
    let baseAlpha = motion ? 0.5 + 0.16 * Math.sin((Number(elapsed) || 0) * 7) : 0.66;
    let hotAlpha = baseAlpha;
    let sweepAngle = null;
    
    if (phase === "active") {
      const dur = h.duration > 0 ? h.duration : 0.15;
      const u = Math.min(1, Math.max(0, (Number(h.t) || 0) / dur));
      sweepAngle = tidalFanSweepAngle(h, startAngle, endAngle, u);
      // A readable rising white-water crest instead of the former faint fan.
      baseAlpha = 0.66;
      hotAlpha = u < 0.5 ? 0.90 : 1.0;
    } else if (phase === "recovery") {
      const dur = h.duration > 0 ? h.duration : 1.35;
      baseAlpha = 0.36 * Math.max(0, 1 - (Number(h.t) || 0) / dur);
      hotAlpha = baseAlpha;
    }
    if (!(baseAlpha > 0.02)) return 0;
    
    let n = 0;
    
    // 繪製扇面：將源圖按判定角度裁切並縮放到 reach
    // 關鍵：源圖方向固定（rotate startAngle + alignAngle），裁切區域在 aligned 座標系中變化
    // aligned 座標系 = 世界座標系旋轉 -(startAngle + alignAngle)
    // hitbox 在 aligned 座標系中為 [-alignAngle, fanSpan - alignAngle]
    // sweep 區間 [sweepStart, sweepEnd] 在 aligned 座標系中為 [sweepStart - startAngle - alignAngle, sweepEnd - startAngle - alignAngle]
    const drawSector = (a0, a1, alpha, bright = false) => {
      c.save();
      c.translate(centerX, centerY);
      // 固定旋轉：讓源圖中心線對齊判定扇區中心線（固定為 startAngle + alignAngle）
      c.rotate(startAngle + alignAngle);
      // 裁切路徑：在 aligned 座標系中
      const localStart = a0 - startAngle - alignAngle;
      const localEnd = a1 - startAngle - alignAngle;
      c.beginPath();
      c.moveTo(0, 0);
      c.arc(0, 0, reach, localStart, localEnd);
      c.closePath();
      c.clip();
      
      // 繪製源圖：以 apex 對齊原點，縮放使 reach 對應源圖 reach (971px)
      const scale = reach / 971; // 源圖 reach 971px -> 世界 reach
      const drawW = sw * scale;
      const drawH = sh * scale;
      // apex 在源圖中的位置，繪製時對齊到 (0,0)
      const dx = -apexX * scale;
      const dy = -apexY * scale;
      
      c.globalAlpha = alpha;
      if (bright) c.globalCompositeOperation = "screen";
      c.drawImage(img, bbox[0], bbox[1], sw, sh, dx, dy, drawW, drawH);
      c.restore();
      n++;
    };
    
    // 基礎扇面：完整 hitbox 範圍 [startAngle, endAngle]
    drawSector(startAngle, endAngle, baseAlpha);
    // Active 階段：高亮掃過弧，裁切到 sweep 範圍與 hitbox 的交集
    if (sweepAngle != null) {
      const pad = Math.PI / 12; // 15度 高亮寬度
      const sweepStart = Math.max(startAngle, sweepAngle - pad);
      const sweepEnd = Math.min(endAngle, sweepAngle + pad);
      if (sweepEnd > sweepStart) {
        drawSector(sweepStart, sweepEnd, hotAlpha, true);
      }
    }
    return n;
  }

  function tidalFanSweepAngle(h, startAngle, endAngle, u) {
    return startAngle + (endAngle - startAngle) * (h.sweepReverse ? 1-u : u);
  }

  const bakedWaterColumns = new WeakMap();
  function solidWaterColumn(img,sx,sy,sw,sh) {
    if (!window.PORT_PERF?.config?.bossRaster) return null;
    const old = bakedWaterColumns.get(img);
    if (old?.sx === sx && old.sy === sy && old.sw === sw && old.sh === sh) return old.canvas;
    const canvas = document.createElement("canvas");
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img,sx,sy,sw,sh,0,0,sw,sh);
    ctx.drawImage(img,sx,sy,sw,sh,0,0,sw,sh);
    bakedWaterColumns.set(img,{sx,sy,sw,sh,canvas});
    return canvas;
  }

  function paintRainVortex(c, artOrImg, h, phase, elapsed, motion) {
    // 支援兩種呼叫：(c, art, h, phase, elapsed, motion) 或 (c, img, h, phase, elapsed, motion)
    const art = artOrImg.image ? artOrImg : { image: artOrImg, bbox: null };
    // 源圖：rainVortex_v01.png 1254x1254，整圖包含地面漩渦(下半) + 水柱(上半)
    // 需分層：地面足跡受世界 tilt 投影（由主渲染循環統一處理），水柱 billboard 直立不受透視
    // 中心質心 (632.7, 780.8)，判定半徑 48(active) / 28(telegraph)
    // TECH_LIMITATIONS: 無可靠語義分界將源圖乾淨分層；目前以 sh*0.55 估算，Clip 外仍有不透明像素
    const img = art.image;
    const bbox = art.bbox || [37, 39, 1226, 1227];
    const sw = bbox[2] - bbox[0];
    const sh = bbox[3] - bbox[1];
    
    const list = Array.isArray(h.vortexes) && h.vortexes.length
      ? h.vortexes
      : [{ x: h.x, y: h.y, r: h.r || 32 }];
    const dur = h.duration > 0 ? h.duration : (phase === "recovery" ? 1.35 : 0.15);
    const u = Math.min(1, Math.max(0, (Number(h.t) || 0) / dur));
    let alpha = motion ? 0.62 + 0.08 * Math.sin((Number(elapsed) || 0) * 7) : 0.7;
    if (phase === "active") alpha = 1;
    else if (phase === "recovery") alpha = 0.36 * Math.max(0, 1 - u);
    if (!(alpha > 0.02)) return 0;
    
    // 源圖分層估算：下半部(地面漩渦)約佔 45%，上半部(水柱)約佔 55%
    // 此為近似切分，無保證語義邊界；Clip 外仍有洩漏 → TECH_LIMITATIONS
    const GROUND_SY = Math.floor(sh * 0.55);
    const GROUND_SH = sh - GROUND_SY;
    const COLUMN_SY = 0;
    const COLUMN_SH = GROUND_SY;
    
    let n = 0;
    for (let i = 0; i < list.length; i++) {
      const v = list[i];
      if (!v || !Number.isFinite(v.x) || !Number.isFinite(v.y)) continue;
      const hitR = (Number(v.r) > 0 ? Number(v.r) : 32) + 20;
      const fall = v.fallProgress ?? 0;
      if (phase === "active" && fall >= 1) continue;
      const erupting = phase === "active" && fall > 0;
      const visualR = hitR * 1.2;
      
      c.save();
      c.translate(v.x, v.y);
      
      // === 層 1：地面漩渦足跡 (世界 tilt 由主渲染循環統一處理，此處不再重複 scale) ===
      if (GROUND_SH > 0) {
        c.save();
        c.beginPath();
        const ellipse=v.groundEllipse;
        if (ellipse) c.ellipse(0,0,ellipse[0],ellipse[1],0,0,Math.PI*2);
        else c.arc(0, 0, hitR, 0, Math.PI * 2);
        c.clip();
        c.globalAlpha = alpha;
        const scale = hitR * 2 / sw;
        const drawW = ellipse ? ellipse[0]*2 : sw*scale;
        const drawH = ellipse ? ellipse[1]*2 : GROUND_SH*scale;
        c.drawImage(img, bbox[0], bbox[1] + GROUND_SY, sw, GROUND_SH, -drawW/2, -drawH/2, drawW, drawH);
        c.restore();
        n++;
      }
      
      // === 層 2：水柱 (billboard 直立，反世界 tilt 保持垂直) ===
      if (COLUMN_SH > 0 && erupting) {
        c.save();
        // Solid 3x-height water geyser: the base stays at the actual warning
        // position, and only its upper billboard extends beyond the hitbox.
        // The original small low-alpha pillar looked like a floor fountain.
        const tilt = typeof window !== "undefined" && window.VIEWPORT?.tiltScale ? window.VIEWPORT.tiltScale() : 1;
        if (tilt !== 1) {
          c.scale(1, 1 / tilt);
        }
        const surge = Math.min(1, fall / 0.36);
        const burst = 1 - Math.pow(1 - surge, 3); // explosive ground-up ascent
        const retreat = fall > 0.83 ? 1 - (fall - 0.83) / 0.17 * 0.20 : 1;
        const columnW = visualR * (2.05 + burst * 0.55);
        const columnH = Math.max(350, visualR * 5.7) * (0.12 + 0.88 * burst) * retreat;
        // Fill its pale interior by overpainting the same raster with normal
        // source-over; avoid half-transparent/screen-blended water columns.
        c.globalCompositeOperation = "source-over";
        c.globalAlpha = 1;
        const solid = solidWaterColumn(img,bbox[0],bbox[1]+COLUMN_SY,sw,COLUMN_SH);
        if (solid) c.drawImage(solid,-columnW/2,-columnH,columnW,columnH);
        else {
          c.drawImage(img, bbox[0], bbox[1] + COLUMN_SY, sw, COLUMN_SH,
            -columnW / 2, -columnH, columnW, columnH);
          c.drawImage(img, bbox[0], bbox[1] + COLUMN_SY, sw, COLUMN_SH,
            -columnW / 2, -columnH, columnW, columnH);
        }
        // The lighter spray shoots UP from the crater during the rise,
        // rather than appearing as one static enlarged PNG.
        if (burst > 0.1) {
          const spray = Math.min(1, (fall - 0.05) / 0.45);
          const sprayW = columnW * 0.90;
          const sprayH = columnH * (0.78 + 0.12 * Math.sin((Number(elapsed) || 0) * 12 + i));
          c.globalAlpha = 1;
          c.drawImage(img, bbox[0], bbox[1] + COLUMN_SY, sw, COLUMN_SH,
            -sprayW / 2 + Math.sin(i * 2.4 + fall * 5) * 16 * spray,
            -sprayH - burst * 62, sprayW, sprayH);
        }
        c.restore();
        n++;
      }
      
      // === Telegraph/Active/Recovery 視覺回饋：邊緣高亮圓環 ===
      c.save();
      c.globalAlpha = erupting ? 1 : Math.min(0.8, alpha);
      c.strokeStyle = erupting ? "rgba(210, 244, 255, 0.95)" : "rgba(140, 220, 255, 0.7)";
      c.lineWidth = erupting ? 2.5 : 1.5;
      c.beginPath();
      if (v.groundEllipse) c.ellipse(0,0,v.groundEllipse[0],v.groundEllipse[1],0,0,Math.PI*2);
      else c.arc(0, 0, hitR, 0, Math.PI * 2);
      c.stroke();
      c.restore();
      
      c.restore();
      n++;
    }
    return n;
  }

  const portHazardSprites = new WeakMap();
  function makeBakedCanvas(w, h) {
    if (typeof document === "undefined" || !document.createElement) return null;
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const g = c.getContext("2d");
    return g ? { canvas: c, ctx: g } : null;
  }
  function getPortFanSprites(art, ripple) {
    const img = art.image;
    let cache = portHazardSprites.get(img);
    if (cache && cache.ripple === (ripple || null)) return cache;
    const bbox = art.bbox || [12, 164, 1247, 1118];
    const sw = bbox[2] - bbox[0], sh = bbox[3] - bbox[1];
    const apexX = 617 - bbox[0], apexY = 1117 - bbox[1];
    const thetaSrc = Math.atan2(sh / 2 - apexY, sw / 2 - apexX);
    const fanSpan = (2 * Math.PI) / 3;
    const alignAngle = fanSpan / 2 - thetaSrc;
    const R = 272;
    const bakeSector = (w, h, ox, oy, a0, a1) => {
      const b = makeBakedCanvas(w, h);
      if (!b) return null;
      const g = b.ctx;
      g.save();
      g.translate(ox, oy);
      g.rotate(-Math.PI / 3 + alignAngle);
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, R, a0 + Math.PI / 3 - alignAngle, a1 + Math.PI / 3 - alignAngle);
      g.closePath();
      g.clip();
      const s = R / 971;
      g.drawImage(img, bbox[0], bbox[1], sw, sh, -apexX * s, -apexY * s, sw * s, sh * s);
      g.restore();
      return b.canvas;
    };
    const body = bakeSector(304, 512, 16, 256, -Math.PI / 3, Math.PI / 3);
    const sweep = bakeSector(288, 176, 8, 88, -Math.PI / 12, Math.PI / 12);
    let telegraph = null;
    const tb = makeBakedCanvas(320, 544);
    if (tb) {
      const g = tb.ctx, ox = 24, oy = 272;
      g.save();
      if (ripple) {
        g.save();
        g.beginPath(); g.moveTo(ox, oy); g.arc(ox, oy, R, -Math.PI / 3, Math.PI / 3); g.closePath(); g.clip();
        const filter = "brightness(2.1) saturate(1.7)";
        const baked = brightTelegraph(g, ripple, filter);
        if (!baked) g.filter = filter;
        drawRippleCircle(g, baked || ripple, ox, oy, R * 2, .85);
        g.restore();
      }
      g.shadowColor = "#fff0a2";
      g.shadowBlur = 14;
      g.lineCap = "round"; g.lineJoin = "round";
      const path = () => {
        g.beginPath(); g.moveTo(ox, oy);
        g.lineTo(ox + Math.cos(-Math.PI / 3) * R, oy + Math.sin(-Math.PI / 3) * R);
        g.arc(ox, oy, R, -Math.PI / 3, Math.PI / 3);
        g.closePath(); g.stroke();
      };
      g.strokeStyle = "rgba(18,12,37,.86)"; g.lineWidth = 13; path();
      g.strokeStyle = "rgba(255,243,174,1)"; g.lineWidth = 6; path();
      g.restore();
      telegraph = tb.canvas;
    }
    cache = { ripple: ripple || null, R, body, sweep, telegraph };
    portHazardSprites.set(img, cache);
    return cache;
  }
  function getPortVortexSprites(art, ripple) {
    const img = art.image;
    let cache = portHazardSprites.get(img);
    if (cache && cache.ripple === (ripple || null)) return cache;
    const bbox = art.bbox || [37, 39, 1226, 1227];
    const sw = bbox[2] - bbox[0], sh = bbox[3] - bbox[1];
    const groundSy = Math.floor(sh * 0.55), groundSh = sh - groundSy, colSh = groundSy;
    const bakeGround = (erupting) => {
      const b = makeBakedCanvas(192, 192);
      if (!b) return null;
      const g = b.ctx, R = 88;
      g.save();
      g.translate(96, 96);
      g.save();
      g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.clip();
      const s = (R * 2) / sw;
      g.drawImage(img, bbox[0], bbox[1] + groundSy, sw, groundSh, -R, -(groundSh * s) / 2, R * 2, groundSh * s);
      g.restore();
      g.strokeStyle = erupting ? "rgba(210, 244, 255, 0.95)" : "rgba(140, 220, 255, 0.7)";
      g.lineWidth = erupting ? 3.5 : 2.2;
      g.beginPath(); g.arc(0, 0, R - 1, 0, Math.PI * 2); g.stroke();
      g.restore();
      return b.canvas;
    };
    const bakeCol = (doublePaint) => {
      const b = makeBakedCanvas(256, 256);
      if (!b) return null;
      const g = b.ctx;
      g.drawImage(img, bbox[0], bbox[1], sw, colSh, 0, 0, 256, 256);
      if (doublePaint) g.drawImage(img, bbox[0], bbox[1], sw, colSh, 0, 0, 256, 256);
      return b.canvas;
    };
    let telegraph = null;
    const tR = 55, tb = makeBakedCanvas(160, 160);
    if (tb) {
      const g = tb.ctx;
      g.save();
      if (ripple) {
        g.save();
        const filter = "brightness(2.2)", baked = brightTelegraph(g, ripple, filter);
        if (!baked) g.filter = filter;
        drawRippleCircle(g, baked || ripple, 80, 80, tR * 2.1, .92);
        g.restore();
      }
      g.shadowColor = "#fff0a2";
      g.shadowBlur = 14;
      g.lineCap = "round"; g.lineJoin = "round";
      g.strokeStyle = "rgba(18,12,37,.86)"; g.lineWidth = 13;
      g.beginPath(); g.arc(80, 80, tR, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = "rgba(255,243,174,1)"; g.lineWidth = 6;
      g.beginPath(); g.arc(80, 80, tR, 0, Math.PI * 2); g.stroke();
      g.restore();
      telegraph = tb.canvas;
    }
    cache = {
      ripple: ripple || null, R: 88, tR, tHalf: 80,
      ground: bakeGround(false), groundActive: bakeGround(true),
      column: bakeCol(true), spray: bakeCol(false), telegraph
    };
    portHazardSprites.set(img, cache);
    return cache;
  }
  let portTideRailSprite = null;
  function getPortTideRailSprite() {
    if (portTideRailSprite) return portTideRailSprite;
    const b = makeBakedCanvas(624, 64);
    if (!b) return null;
    const g = b.ctx;
    g.save();
    g.shadowColor = "#fff0a2";
    g.shadowBlur = 14;
    g.lineCap = "round"; g.lineJoin = "round";
    g.strokeStyle = "rgba(18,12,37,.86)"; g.lineWidth = 13;
    g.beginPath(); g.moveTo(32, 32); g.lineTo(592, 32); g.stroke();
    g.strokeStyle = "rgba(255,243,174,1)"; g.lineWidth = 6;
    g.beginPath(); g.moveTo(32, 32); g.lineTo(592, 32); g.stroke();
    g.restore();
    return portTideRailSprite = b.canvas;
  }

  // GPU-native direct publication for rain-port boss hazards (tidalFan,
  // rainVortex, tide:telegraph). Replaces per-frame 1.11 MB port-hazard
  // sheet repaints with static pre-baked sprites in Pass.warning; falls back
  // cleanly (returns false) whenever art is unavailable or geometry is custom.
  function publishPortBossHazard(sink, h, elapsed = 0, owner = null, beforePublish = null) {
    if (!sink?.sprite || !sink?.Pass || currentStageId() !== "rain-port" ||
        !h || !Number.isFinite(h.x) || !Number.isFinite(h.y)) return false;
    const kind = h.kind || "", phase = h.phase || "telegraph";
    if (!["telegraph", "active", "recovery"].includes(phase)) return false;
    const motion = allowsMotion();
    const pulse = motion ? .82 + .16 * Math.sin((Number(elapsed) || 0) * 10) : .95;

    if (kind === "tidalFan" || kind === "tidal_surge" || kind === "tide_fan") {
      if (phase === "telegraph" && harborWarningReady("tidalFan")) return false;
      const art = bossHazardArt("tidalFan");
      if (!art?.image?.naturalWidth) return false;
      const startAngle = Number.isFinite(h.startAngle) ? h.startAngle : (h.angle || 0) - Math.PI / 3;
      const endAngle = Number.isFinite(h.endAngle) ? h.endAngle : (h.angle || 0) + Math.PI / 3;
      if (Math.abs((endAngle - startAngle) - (2 * Math.PI) / 3) > 0.05) return false;
      let baseAlpha = motion ? 0.5 + 0.16 * Math.sin((Number(elapsed) || 0) * 7) : 0.66;
      let hotAlpha = baseAlpha, sweepAngle = null;
      if (phase === "active") {
        const dur = h.duration > 0 ? h.duration : 0.15;
        const u = Math.min(1, Math.max(0, (Number(h.t) || 0) / dur));
        sweepAngle = tidalFanSweepAngle(h, startAngle, endAngle, u);
        baseAlpha = 0.66;
        hotAlpha = u < 0.5 ? 0.90 : 1.0;
      } else if (phase === "recovery") {
        const dur = h.duration > 0 ? h.duration : 1.35;
        baseAlpha = 0.36 * Math.max(0, 1 - (Number(h.t) || 0) / dur);
        hotAlpha = baseAlpha;
      }
      if (!(baseAlpha > 0.02)) { bossHazardPass = "IMAGE_NOT_DRAWN"; return true; }
      const sprites = getPortFanSprites(art, bossHazardRipple());
      if (!sprites?.body) return false;
      beforePublish?.();
      const reach = (h.r > 0 ? h.r : 225) + 30;
      const s = reach / sprites.R;
      const midAngle = (startAngle + endAngle) * 0.5;
      sink.sprite(null, h.x, h.y, 0, sprites.body,
        { dx: -16 * s, dy: -256 * s, dw: 304 * s, dh: 512 * s },
        { pass: sink.Pass.warning, kind: "port-fan-body", angle: midAngle, alpha: baseAlpha });
      if (sweepAngle != null && sprites.sweep) {
        const pad = Math.PI / 12;
        const clamped = Math.max(startAngle + pad, Math.min(endAngle - pad, sweepAngle));
        sink.sprite(null, h.x, h.y, 0, sprites.sweep,
          { dx: -8 * s, dy: -88 * s, dw: 288 * s, dh: 176 * s },
          { pass: sink.Pass.warning, kind: "port-fan-sweep", angle: clamped, alpha: hotAlpha, blend: "lighter" });
      }
      if (phase === "telegraph" && sprites.telegraph) {
        sink.sprite(null, h.x, h.y, 0, sprites.telegraph,
          { dx: -24 * s, dy: -272 * s, dw: 320 * s, dh: 544 * s },
          { pass: sink.Pass.warning, kind: "port-fan-telegraph", angle: midAngle, alpha: pulse });
      }
      bossHazardPass = "IMAGE";
      return true;
    }

    if (kind === "rainVortex" || kind === "whirlpool_spout" || kind === "vortex") {
      if (phase === "telegraph" && harborWarningReady("rainVortex")) return false;
      const art = bossHazardArt("rainVortex");
      if (!art?.image?.naturalWidth) return false;
      const dur = h.duration > 0 ? h.duration : (phase === "recovery" ? 1.35 : 0.15);
      const u = Math.min(1, Math.max(0, (Number(h.t) || 0) / dur));
      let alpha = motion ? 0.62 + 0.08 * Math.sin((Number(elapsed) || 0) * 7) : 0.7;
      if (phase === "active") alpha = 1;
      else if (phase === "recovery") alpha = 0.36 * Math.max(0, 1 - u);
      if (!(alpha > 0.02)) { bossHazardPass = "IMAGE_NOT_DRAWN"; return true; }
      const sprites = getPortVortexSprites(art, bossHazardRipple());
      if (!sprites?.ground) return false;
      beforePublish?.();
      const list = Array.isArray(h.vortexes) && h.vortexes.length ? h.vortexes : [{ x: h.x, y: h.y, r: h.r || 32 }];
      let drew = 0;
      for (let i = 0; i < list.length; i++) {
        const v = list[i];
        if (!v || !Number.isFinite(v.x) || !Number.isFinite(v.y)) continue;
        const hitR = (Number(v.r) > 0 ? Number(v.r) : 32) + 20;
        const fall = v.fallProgress ?? 0;
        if (phase === "active" && fall >= 1) continue;
        const erupting = phase === "active" && fall > 0;
        const ellipse = v.groundEllipse;
        const rx = ellipse ? ellipse[0] : hitR, ry = ellipse ? ellipse[1] : hitR;
        const gScale = 96 / sprites.R;
        sink.sprite(null, v.x, v.y, 0, erupting ? sprites.groundActive : sprites.ground,
          { dx: -rx * gScale, dy: -ry * gScale, dw: rx * 2 * gScale, dh: ry * 2 * gScale },
          { pass: sink.Pass.warning, kind: "port-vortex-ground", alpha });
        if (erupting && sprites.column) {
          const visualR = hitR * 1.2;
          const surge = Math.min(1, fall / 0.36);
          const burst = 1 - Math.pow(1 - surge, 3);
          const retreat = fall > 0.83 ? 1 - (fall - 0.83) / 0.17 * 0.20 : 1;
          const columnW = visualR * (2.05 + burst * 0.55);
          const columnH = Math.max(350, visualR * 5.7) * (0.12 + 0.88 * burst) * retreat;
          sink.sprite(null, v.x, v.y, 0, sprites.column,
            { dx: -columnW / 2, dy: -columnH, dw: columnW, dh: columnH },
            { pass: sink.Pass.warning, billboard: true, kind: "port-vortex-column", alpha: 1 });
          if (burst > 0.1 && sprites.spray) {
            const spray = Math.min(1, (fall - 0.05) / 0.45);
            const sprayW = columnW * 0.90;
            const sprayH = columnH * (0.78 + 0.12 * Math.sin((Number(elapsed) || 0) * 12 + i));
            const offX = Math.sin(i * 2.4 + fall * 5) * 16 * spray;
            sink.sprite(null, v.x, v.y, 0, sprites.spray,
              { dx: -sprayW / 2 + offX, dy: -sprayH - burst * 62, dw: sprayW, dh: sprayH },
              { pass: sink.Pass.warning, billboard: true, kind: "port-vortex-column", alpha: 1 });
          }
        }
        if (phase === "telegraph" && sprites.telegraph) {
          const tScale = sprites.tHalf / sprites.tR;
          sink.sprite(null, v.x, v.y, 0, sprites.telegraph,
            { dx: -hitR * tScale, dy: -hitR * tScale, dw: hitR * 2 * tScale, dh: hitR * 2 * tScale },
            { pass: sink.Pass.warning, kind: "port-vortex-telegraph", alpha: pulse });
        }
        drew++;
      }
      bossHazardPass = drew > 0 ? "IMAGE" : "IMAGE_NOT_DRAWN";
      return true;
    }

    if (kind === "tide" && phase === "telegraph" && Array.isArray(h.presentationLateral)) {
      const art = bossHazardArt("tide");
      if (!art?.image?.naturalWidth) return false;
      const alpha = bossPhaseAlpha(h, elapsed, motion);
      const rail = getPortTideRailSprite();
      const bank = getTideBank(art.image);
      if (!bank) return false;
      beforePublish?.();
      const a = Number.isFinite(h.angle) ? h.angle : 0;
      const cos = Math.cos(a), sin = Math.sin(a);
      const progress = Number.isFinite(h.progress) ? h.progress : -280;
      const safe = Number.isFinite(h.safeOffset) ? h.safeOffset : 0;
      const half = (h.safeWidth > 0 ? h.safeWidth : 130) / 2;
      const safeLeft = safe - half, safeRight = safe + half;
      const lateral = h.presentationLateral;
      const strips = [
        [lateral[0], Math.min(lateral[1], safeLeft)],
        [Math.max(lateral[0], safeRight), lateral[1]]
      ];
      if (alpha > 0.01) {
        for (const [lo, hi] of strips) {
          if (!(hi > lo)) continue;
          const isRight = lo >= safeRight;
          const midY = (lo + hi) * 0.5, spanH = hi - lo;
          const wx = h.x + cos * progress - sin * midY;
          const wy = h.y + sin * progress + cos * midY;
          sink.sprite(null, wx, wy, 0, bank,
            { dx: -60, dy: -spanH / 2, dw: 120, dh: spanH },
            { pass: sink.Pass.warning, kind: "port-tide-warn", angle: a, scaleY: isRight ? -1 : 1, alpha });
        }
      }
      if (rail) {
        for (const ry of [safeLeft, safeRight]) {
          const wx = h.x - sin * ry, wy = h.y + cos * ry;
          sink.sprite(null, wx, wy, 0, rail,
            { dx: -312, dy: -32, dw: 624, dh: 64 },
            { pass: sink.Pass.warning, kind: "port-tide-rail", angle: a, alpha: pulse });
        }
      }
      bossHazardPass = "IMAGE";
      return true;
    }
    return false;
  }

  function paintPortHazardSafety(c, h, fan) {
    if (h.phase === "recovery") return;
    c.save();
    c.lineWidth = 3;
    c.strokeStyle = "#a7edff";
    if (fan) {
      const angle = h.angle || 0;
      let start = h.startAngle ?? angle - Math.PI / 3;
      let end = h.endAngle ?? angle + Math.PI / 3;
      if (h.phase === "active") {
        const u = Math.min(1, Math.max(0, (Number(h.t) || 0) / (h.duration > 0 ? h.duration : 0.15)));
        const sweep = tidalFanSweepAngle(h, start, end, u);
        start = Math.max(start, sweep - Math.PI / 12);
        end = Math.min(end, sweep + Math.PI / 12);
      }
      c.beginPath();
      c.moveTo(h.x, h.y);
      c.arc(h.x, h.y, (h.r || 225) + 30, start, end);
      c.closePath();
      c.stroke();
    } else {
      for (const v of h.vortexes || []) {
        if (!Number.isFinite(v.x) || !Number.isFinite(v.y)) continue;
        const fall = v.fallProgress ?? 0;
        if (h.phase === "active" && fall >= 1) continue;
        c.lineWidth = h.phase === "active" && fall > 0 ? 4 : 2;
        c.beginPath();
        c.arc(v.x, v.y, (v.r || 32) + 20, 0, Math.PI * 2);
        c.stroke();
      }
    }
    c.restore();
  }

  // Boss 專屬妖氣畫法：紫黑鬼瘴／緋紅符痕，完全不消費玩家狐火、妖刀或火球圖。
  // 警示位置與半徑仍採 Boss AI 真實 hazard，保留閃避可讀性。
  // 第一關 Boss 三種攻擊使用各自獨立的 WebP 主美術，絕不再借玩家狐火／妖刀。
  const nightBossSpellImages = Object.create(null);
  const nightBossRetryAt = Object.create(null);
  const nightBossFailures = Object.create(null);
  function nightBossSpellImage(kind) {
    if (!nightBossSpellImages[kind]) {
      if (typeof Image !== "function" || Date.now() < (nightBossRetryAt[kind] || 0)) return null;
      const img = new Image();
      nightBossSpellImages[kind] = img;
      img.decoding = "async";
      img.onload = () => { nightBossFailures[kind] = 0; nightBossRetryAt[kind] = 0; };
      img.onerror = () => {
        if (nightBossSpellImages[kind] !== img) return;
        nightBossSpellImages[kind] = null;
        const fails = (nightBossFailures[kind] || 0) + 1;
        nightBossFailures[kind] = fails;
        nightBossRetryAt[kind] = Date.now() + Math.min(20000, 1000 * Math.pow(2, Math.min(fails, 5)));
      };
      // B13: one ComfyUI-painted single horizontal lane replaces the old
      // charge_aligned image which itself contained DOUBLE competing lanes.
      // Local/LAN art gate only; preserve deployed production baseline.
      const rasterKind=kind==="charge"
        ? (releasedNightBossArt()?"charge_single_b13":"charge_aligned")
        : kind;
      const revision=kind==="charge"&&releasedNightBossArt()?"b13-single1":"20261031-charge-path1";
      img.src="assets/img/stages/night-town/bosses/night-town-boss/vfx/night-town-boss__"+rasterKind.replaceAll("_","-")+".webp?v="+revision;
    }
    return nightBossSpellImages[kind]?.naturalWidth ? nightBossSpellImages[kind] : null;
  }
  // Preload the exact production hazard frames to avoid a one-frame old art flash.
  if (typeof Image === "function") {
    for (const kind of ["slam_earth_warning", "slam_earth_impact", "charge", "ring"]) nightBossSpellImage(kind);
  }
  function drawNightTownRushWarning(c, lane, progress) {
    const art = nightBossSpellImage("charge");
    if (!art) return;
    const r=lane.r, length=Math.hypot(lane.endX-lane.x,lane.endY-lane.y);
    c.save();
    c.translate(lane.x,lane.y);
    c.rotate(lane.angle);
    // Mask the painting to the same swept capsule used by combat. No vector
    // outline or duplicate centerline competes with the painted arrows.
    c.beginPath();
    c.moveTo(0,-r);
    c.arc(length,0,r,-Math.PI/2,Math.PI/2);
    c.arc(0,0,r,Math.PI/2,3*Math.PI/2);
    c.closePath();
    c.clip();
    c.globalAlpha *= .65+.30*progress;
    c.drawImage(art,0,6,art.naturalWidth,art.naturalHeight-12,-r,-r,length+2*r,2*r);
    c.restore();
  }
  function drawNightTownLeapImpact(c, mark, age) {
    const art = nightBossSpellImage("slam_earth_impact");
    if (!art) return;
    const scale = allowsMotion() ? 1 + .10 * smooth01(age / .14) : 1;
    // Warning and damage use the enlarged radius; the upright painting retains its scale.
    const width = 274 * scale;
    const height = 178 * scale;
    // Preserve the painted rock's upright silhouette and pin its base to the strike.
    window.VIEWPORT.upright(c,mark.x,mark.y,() => {
      c.save();
      c.globalAlpha *= .94 * (1 - smooth01((age - .13) / .37));
      c.drawImage(art,mark.x-width/2,mark.y+12-height*.90,width,height);
      c.restore();
    });
  }
  function nightSlamVisual(h) {
    const r=h.r||150,phase=h.phase||"telegraph", warning=phase==="telegraph";
    const trial = releasedNightBossArt() ? nightBossSpellImage(warning?"slam_earth_warning":"slam_earth_impact") : null;
    const raster = releasedNightBossArt() ? trial : nightBossSpellImage("slam");
    const age=phase==="active"?(h.t||0):.15+(h.t||0);
    const popScale=warning||!allowsMotion()?1:.86+.18*Math.sin(Math.min(1,age/.24)*Math.PI/2);
    const fade=phase==="recovery"?Math.max(0,1-(h.t||0)/Math.max(.01,Math.min(.70,h.duration||1))):1;
    const size=r*2.32*popScale;
    // Keep the visible brushwork aligned to the warning ring's foot baseline.
    const groundBottom = h.y + r * 1.16;
    const impactLift=warning?0:r*.15;
    const top=groundBottom-impactLift-size*.92-h.y;
    return {r,warning,trial,image:raster,age,fade,size,top};
  }
  function publishNightSlam(sink,h,owner) {
    const p=nightSlamVisual(h);
    if (!p.image) return false;
    sink.sprite(owner,h.x,h.y,h.y,p.image,{dx:-p.size/2,dy:p.top,dw:p.size,dh:p.size},
      {pass:sink.Pass.warning,kind:"slam-floor",phase:h.phase,alpha:p.fade});
    return true;
  }
  const rockTiles=[];
  function paintRock(c,i,sz) {
    c.fillStyle = i % 3 === 0 ? "#d4b181" : i % 3 === 1 ? "#6e4b35" : "#a5734c";
    c.strokeStyle = "rgba(41,31,29,.65)"; c.lineWidth = 1;
    c.beginPath();c.moveTo(-sz,-sz*.6);c.lineTo(sz*.25,-sz);
    c.lineTo(sz,sz*.45);c.lineTo(-sz*.6,sz);c.closePath();c.fill();c.stroke();
  }
  function rockTile(i) {
    // Four base sizes × three ink colours, sharing one padded particle atlas.
    if(!rockTiles.length){
      const atlas=document.createElement("canvas");
      atlas.width=384;atlas.height=288;
      const g=atlas.getContext("2d");
      for(let n=0;n<12;n++){
        const x=n%4,y=Math.floor(n/4);
        g.setTransform(4,0,0,4,x*96+48,y*96+48);
        paintRock(g,n,3.4+(n%4)*2.1);
        rockTiles.push({atlas,box:{dx:-12,dy:-12,dw:24,dh:24,u:x/4,v:y/3,uw:.25,vh:1/3}});
      }
    }
    return rockTiles[i%12];
  }
  function drawNightBossImage(c,h,elapsed,pass,sink) {
    const kind = h.kind || "";
    if (kind === "slam") {
      const {r,warning,trial,image:raster,age,fade,size,top}=nightSlamVisual(h);
      if (raster) {
        if (!sink) {c.save();c.globalAlpha *= fade;}
        if (pass!=="spatial-debris")
          c.drawImage(raster,h.x-size*.5,h.y+top,size,size);
        if (pass!=="spatial-ground" && !warning && trial && allowsMotion() && age < .72) {
          // Supporting physical rock fragments, never procedural substitute
          // for the actual painted impact image.
          const t = Math.min(1, age / .72);
          for (let i = 0; i < 15; i++) {
            const a = i * 2.39996 + .33;
            const travel = r * (.24 + (i % 5) * .11) * (t * 1.5);
            const arcHeight = r * (.72 + (i % 4) * .13) * 4 * t * (1-t);
            const px = h.x + Math.cos(a) * travel;
            const py = h.y + Math.sin(a) * travel * .52 - arcHeight;
            const sz = (3.4 + (i % 4) * 2.1) * (1 - t*.45);
            if(sink){
              const {atlas,box}=rockTile(i), scale=1-t*.45;
              sink.sprite(null,px,py,h.y,atlas,box,{kind:"slam-debris",pass:sink.Pass.air,
                angle:a+t*2.3,alpha:fade*Math.min(1,(1-t)*2),scaleX:scale,scaleY:scale*tiltK()});
              continue;
            }
            c.save(); c.translate(px, py); c.rotate(a + t * 2.3);
            c.globalAlpha *= Math.min(1, (1-t)*2);
            paintRock(c,i,sz);
            c.restore();
          }
        }
        if (!sink) c.restore();
        bossHazardPass = trial ? "BOSS_NIGHT_COMFY_TRIAL" : "BOSS_NIGHT_APPROVED_RASTER";
        return true;
      }
      // Only while the raster is loading: keep the area visible for safety.
      return pass==="spatial-debris" || drawBossOwnHazard(c,h,elapsed);
    }
    const art = nightBossSpellImage(kind);
    if (!art) {
      // 首次下載前僅以明確預警為臨時備援；圖一就緒即完全切換到正式素材。
      bossHazardPass = "BOSS_NIGHT_ART_LOADING";
      return drawBossOwnHazard(c,h,elapsed);
    }
    const phase=h.phase||"telegraph";
    const fade = phase==="recovery"
      ? Math.max(0,1-Math.max(0,h.t||0)/Math.max(.01,h.duration||.45))
      : 1;
    const pulse = phase==="active" ? .94 : .61 + (allowsMotion()?Math.sin(elapsed*8)*.09:0);
    c.save();c.globalAlpha*=Math.max(0,fade)*pulse;
    if (kind==="ring") {
      const r=h.r||150;
      c.translate(h.x,h.y);c.rotate((h.gapAngle||0)-Math.PI/2);
      c.drawImage(art,-r*1.35,-r*1.11,r*2.7,r*2.22);
    } else if (kind==="charge") {
      // The painted charge_aligned.webp already carries its own directional
      // brush marks and luminous border. Do not overlay Canvas arrows,
      // centerline, or a second rectangle (the former looked like 2 paths).
      // One transform shares the exact AI hazard origin, angle, length, width.
      const len=Number.isFinite(h.length)?Math.max(0,h.length):620*.65;
      const width=Math.max(1,(h.r||52)*2);
      if(len>0){
        c.translate(h.x,h.y);c.rotate(h.angle||0);
        c.drawImage(art,0,-width/2,len,width);
      }
    }
    c.restore();
    bossHazardPass = "BOSS_NIGHT_IMAGE";
    return true;
  }

  function drawBossOwnHazard(c,h,elapsed) {
    const kind=h.kind;
    const phase=h.phase || "telegraph";
    const age=(h.t||0);
    const active=phase==="active";
    const dying=phase==="recovery";
    const fade=dying?Math.max(0,1-age/Math.max(.01,h.duration||.6)):1;
    const pulse=0.85+0.15*Math.sin(elapsed*11);
    c.save();
    c.globalAlpha*=fade*(active?.93:.65)*pulse;
    c.lineCap="round";c.lineJoin="round";
    const vivid=active?"#f391a8":"#c06caa",dark="#231124";
    const ink=(x,y,r,seed,ang,scale=1)=>{
      c.save();c.translate(x,y);c.rotate(ang);c.scale(scale,scale);
      const g=c.createRadialGradient(0,0,2,0,0,r);
      g.addColorStop(0,"rgba(25,9,28,.57)");
      g.addColorStop(.55,"rgba(100,36,80,.34)");
      g.addColorStop(1,"rgba(100,36,80,0)");
      c.fillStyle=g;c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.fill();
      c.strokeStyle=seed%3===0?vivid:dark;c.lineWidth=seed%3===0?3:5;
      c.beginPath();c.moveTo(-r*.7,r*.11);
      c.bezierCurveTo(-r*.3,-r*.28,r*.22,-r*.24,r*.75,-r*.52);
      c.stroke();c.restore();
    };
    if(kind==="slam"){
      const r=h.r||150;
      c.save();c.translate(h.x,h.y);c.scale(1,.72);
      const g=c.createRadialGradient(0,0,0,0,0,r);
      g.addColorStop(0,active?"rgba(91,20,47,.46)":"rgba(56,19,48,.20)");
      g.addColorStop(.82,"rgba(69,21,57,.19)");
      g.addColorStop(1,"rgba(11,6,22,0)");
      c.fillStyle=g;c.beginPath();c.arc(0,0,r,0,6.283);c.fill();
      c.strokeStyle=vivid;c.lineWidth=active?5:3;
      c.beginPath();c.arc(0,0,r,0,6.283);c.stroke();c.restore();
      for(let i=0;i<16;i++){
        const a=i*6.283/16;
        ink(h.x+Math.cos(a)*r*.87,h.y+Math.sin(a)*r*.62,
          active?24:16,i,a+(Math.sin(elapsed*4+i)*.25),.85);
      }
      if(active)for(let i=0;i<8;i++){
        const a=i*6.283/8+elapsed*.35;
        c.strokeStyle=i%2?vivid:"#e2a2c4";c.lineWidth=i%2?3:1.5;
        c.beginPath();c.moveTo(h.x+Math.cos(a)*9,h.y+Math.sin(a)*8);
        c.lineTo(h.x+Math.cos(a+.1)*r*.72,h.y+Math.sin(a+.1)*r*.52);c.stroke();
      }
    }else if(kind==="ring"){
      const r=h.r||80,gap=h.gapAngle||0,half=(h.gapWidth||Math.PI/2)/2;
      const from=gap+half,to=gap+6.283-half;
      c.save();c.translate(h.x,h.y);c.scale(1,.78);
      c.lineWidth=active?27:21;c.strokeStyle=active?"rgba(148,41,83,.52)":"rgba(86,39,84,.36)";
      c.beginPath();c.arc(0,0,r,from,to);c.stroke();
      c.strokeStyle=vivid;c.lineWidth=active?4:2.5;
      c.beginPath();c.arc(0,0,r,from,to);c.stroke();c.restore();
      for(let i=0;i<18;i++){
        const a=from+(to-from)*(i+.5)/18;
        ink(h.x+Math.cos(a)*r,h.y+Math.sin(a)*r*.78,active?20:14,i,a+1.5,.8);
      }
    }else if(kind==="charge"){
      const a=h.angle||0,len=620*.65;
      const ux=Math.cos(a),uy=Math.sin(a),nx=-uy,ny=ux;
      c.save();
      c.strokeStyle=active?"rgba(136,33,92,.61)":"rgba(82,33,80,.35)";
      c.lineWidth=104;c.beginPath();c.moveTo(h.x,h.y);
      c.lineTo(h.x+ux*len,h.y+uy*len);c.stroke();
      for(let j=-3;j<=3;j++){
        c.beginPath();
        for(let i=0;i<=8;i++){
          const t=i/8,off=j*14+Math.sin(i*1.93+j*2.9+elapsed*4)*8;
          const px=h.x+ux*len*t+nx*off,py=h.y+uy*len*t+ny*off;
          if(!i)c.moveTo(px,py);else c.lineTo(px,py);
        }
        c.strokeStyle=j%2===0?vivid:dark;c.lineWidth=j===0?5:2.5;c.stroke();
      }
      c.restore();
      for(let i=1;i<9;i++){
        const t=i/9,off=Math.sin(i*2.7+elapsed*3)*31;
        ink(h.x+ux*len*t+nx*off,h.y+uy*len*t+ny*off,active?22:15,i,a,1);
      }
    }
    c.restore();
    return true;
  }

  // Rain-port circular strike uses the actual sea-vortex sprite for a
  // separate ground-warning phase and a tall foam explosion on impact.
  // Stage-1 purple telegraph art is intentionally not reused here.
  function paintHarborWaterSlam(c, h, elapsed) {
    const r = Math.max(24,h.r || 150);
    const phase=h.phase || "telegraph";
    const recovering=phase==="recovery";
    const progress=Math.max(0,Math.min(1,(h.t||0)/Math.max(.1,h.duration||1)));
    const alpha=recovering ? Math.max(0,1-progress) : 1;
    if(alpha<.02)return true;
    const image=window.BOSS_HAZARD_ART_IMG?.rainVortex;
    const hasArt=image?.naturalWidth>0 && image?.naturalHeight>0;
    c.save();
    if(phase==="telegraph"){
      // The targeting circle stays translucent without washing out the art.
      // Keep each visual's alpha separate; drawing inside this clip must
      // never inherit the warning circle's lower opacity.
      c.beginPath();c.arc(h.x,h.y,r,0,Math.PI*2);c.clip();
      c.fillStyle="rgba(4,55,86,.12)";
      c.beginPath();c.arc(h.x,h.y,r,0,Math.PI*2);c.fill();
      if(hasArt){
        const iy=Math.floor(image.naturalHeight*.55);
        c.save();
        c.globalAlpha=1;
        c.shadowBlur=0;
        c.drawImage(image,0,iy,image.naturalWidth,image.naturalHeight-iy,
          h.x-r,h.y-r*.64,r*2,r*1.28);
        c.restore();
      }
      c.strokeStyle="rgba(154,239,254,.48)";
      c.shadowColor="rgba(59,214,252,.42)";c.shadowBlur=10;
      c.lineWidth=5;c.beginPath();c.arc(h.x,h.y,r-4,0,Math.PI*2);c.stroke();
      c.strokeStyle="rgba(10,92,141,.42)";c.lineWidth=2.5;
      c.beginPath();c.arc(h.x,h.y,r-13,0,Math.PI*2);c.stroke();
    }else{
      // Full-opacity water-column artwork during impact. Only the actual
      // recovery phase fades out after the hit, not the artwork by default.
      if(hasArt){
        const size=r*2.45;
        c.save();
        c.globalAlpha=recovering?alpha:1;
        c.shadowBlur=0;
        c.drawImage(image,h.x-size/2,h.y-size*.81,size,size);
        c.restore();
      }
      c.globalAlpha=recovering?alpha*.50:.50;
      c.strokeStyle="rgba(164,241,255,.82)";c.lineWidth=5;
      c.shadowColor="#5ddaff";c.shadowBlur=12;
      c.beginPath();c.ellipse(h.x,h.y,r*.9,r*.52,0,0,Math.PI*2);c.stroke();
    }
    c.restore();
    bossHazardPass=hasArt?"IMAGE":"WATER_WARNING_FALLBACK";
    return true;
  }

  function sakuraWarningLanes(h) {
    if (h.kind === "sakuraRush") return [{angle:h.angle, length:h.length}];
    return (h.shots || []).map(shot => ({angle:shot.angle, length:shot.limit ?? h.reach}));
  }

  function sakuraWarningBounds(h) {
    // Candidate lab hazards (tenguLab) carry complete world shapes but no
    // h.r/h.tengu: sector r is the clipped limit, storm reach bounds every
    // stepped limit, and lane endpoints come from endX/endY (or length).
    // Bounds are a conservative superset of every shape, never NaN.
    if ((h.guardian || h.princess || h.tengu || h.tenguLab ||
        h.bossMechanicsCandidate === "sakuraTenguLab" ||
        (Array.isArray(h.shapes) && h.shapes.length)) && Array.isArray(h.shapes) && h.shapes.length) {
      const boxes = h.shapes.filter(s=>Number.isFinite(s.x)&&Number.isFinite(s.y)).map(s=>{
        const x2 = Number.isFinite(s.endX) ? s.endX
          : s.x+(s.length ? Math.cos(s.angle||0)*s.length : 0);
        const y2 = Number.isFinite(s.endY) ? s.endY
          : s.y+(s.length ? Math.sin(s.angle||0)*s.length : 0);
        const reach = Number.isFinite(s.r) ? s.r
          : Number.isFinite(s.reach) ? s.reach
          : Number.isFinite(s.length) ? Math.abs(s.length) : 0;
        const r = reach+3;
        return [Math.min(s.x,x2)-r,Math.min(s.y,y2)-r,Math.max(s.x,x2)+r,Math.max(s.y,y2)+r];
      });
      if (boxes.length && boxes.every(b=>b.every(Number.isFinite))) {
        const x=Math.min(...boxes.map(b=>b[0])), y=Math.min(...boxes.map(b=>b[1]));
        return [x-h.x,y-h.y,Math.max(...boxes.map(b=>b[2]))-x,Math.max(...boxes.map(b=>b[3]))-y];
      }
    }
    const points = h.kind === "sakuraBloom" ? h.marks : sakuraWarningLanes(h).filter(lane=>lane.length>0)
      .map(({angle,length})=>({x:h.x+Math.cos(angle)*length,y:h.y+Math.sin(angle)*length}));
    const xs=[h.x,...points.map(point=>point.x)], ys=[h.y,...points.map(point=>point.y)];
    const pad=Math.max(42,(Number.isFinite(h.r)?h.r:0)+22);
    const left=Math.min(...xs)-pad, top=Math.min(...ys)-pad;
    return [left-h.x,top-h.y,Math.max(...xs)+pad-left,Math.max(...ys)+pad-top];
  }

  function fillSakuraWarningAreas(c, h, matchCollision = false) {
    const warning = h.phase === 'telegraph';
    if (!warning && !(h.kind === 'sakuraBloom' && h.phase === 'active')) return;
    // The hit check sweeps the hazard radius against an 18-unit player radius.
    const r = h.r + (matchCollision ? 18 : 0);
    const lane = (angle, length) => {
      if (length <= 0) return;
      c.save();
      c.translate(h.x, h.y);
      c.rotate(angle);
      if (matchCollision) {
        c.moveTo(0,r);
        c.arc(0,0,r,Math.PI/2,Math.PI*1.5);
        c.arc(length,0,r,-Math.PI/2,Math.PI/2);
        c.closePath();
      } else c.rect(0, -r, length, r * 2);
      c.restore();
    };
    c.save();
    c.globalCompositeOperation = 'source-over';
    c.shadowBlur = 0;
    c.fillStyle = 'rgba(187,57,73,.73)';
    c.beginPath();
    if (h.kind !== 'sakuraBloom') {
      for (const {angle,length} of sakuraWarningLanes(h)) lane(angle,length);
    } else {
      for (const mark of h.marks) {
        if (!warning && (h.activeTime ?? h.t) >= mark.delay) continue;
        c.moveTo(mark.x + r, mark.y);
        c.arc(mark.x, mark.y, r, 0, Math.PI * 2);
      }
    }
    c.fill();
    c.restore();
  }

  function traceGuardianShape(c,shape) {
    c.beginPath();
    if (shape.type === "circle") {
      c.arc(shape.x,shape.y,shape.r,0,Math.PI*2);
    } else if (shape.type === "sector") {
      c.moveTo(shape.x,shape.y);
      c.arc(shape.x,shape.y,shape.r,shape.angle-shape.half,shape.angle+shape.half);
    } else {
      c.save();
      c.translate(shape.x,shape.y);
      c.rotate(shape.angle);
      c.arc(0,0,shape.r,Math.PI/2,Math.PI*1.5);
      c.arc(shape.length,0,shape.r,-Math.PI/2,Math.PI/2);
      c.restore();
    }
    c.closePath();
  }

  function drawGuardianHazard(c,h,pass) {
    const warning = h.phase === "telegraph";
    if (h.phase === "recovery" || pass === (warning ? "impact" : "warning")) return true;
    const art = window.SAKURA_ART;
    const stamp = warning ? art?.rootWarning : art?.earthBreak;
    const roots = art?.rootBloom;
    bossHazardPass = stamp?.naturalWidth ? "SAKURA_CANDIDATE_RASTER" : "TECH_SAFETY_ONLY";
    for (const s of h.shapes) {
      const lane = s.type === "lane";
      const sector = s.type === "sector";
      c.save();
      traceGuardianShape(c,s);
      if (warning) {
        // The clipping edge doubles as the safety fallback when the raster is unavailable.
        c.fillStyle = "rgba(171,48,58,.76)";
        c.fill();
      }
      c.save();
      c.clip();
      if (stamp?.naturalWidth) {
        c.save();
        c.translate(s.x,s.y);
        if (lane) c.rotate(s.angle);
        c.globalAlpha *= warning ? .87 : .80*(1-h.t/h.duration*.55);
        if (lane) {
          const n = Math.ceil(s.length/(s.r*2));
          for (let i=0;i<=n;i++) {
            c.drawImage(stamp,s.length*i/n-s.r,-s.r,s.r*2,s.r*2);
          }
        } else c.drawImage(stamp,-s.r,-s.r,s.r*2,s.r*2);
        c.restore();
      }
      if (warning) {
        c.lineWidth=4;
        c.strokeStyle="#ffc17c";
        c.stroke();
      }
      c.restore();
      if (!warning && !sector && h.kind !== "guardianSweep" && roots?.naturalWidth) {
        const fade = Math.min(1,.55+h.t*9)*Math.min(1,(1-h.t/h.duration)*2.3);
        const count = lane ? Math.max(1,Math.ceil(s.length/100)) : 1;
        for (let i=0;i<count;i++) {
          const along = lane ? s.length*(i+.5)/count : 0;
          const x=s.x+Math.cos(s.angle || 0)*along, y=s.y+Math.sin(s.angle || 0)*along;
          const w=lane ? 58 : 124, height=w*roots.naturalHeight/roots.naturalWidth;
          window.VIEWPORT.upright(c,x,y,()=>{
            c.save();
            c.globalAlpha*=fade;
            c.drawImage(roots,x-w/2,y-height,w,height);
            c.restore();
          });
        }
      }
      c.restore();
    }
    return true;
  }

  const princessRasters = new WeakMap();
  function princessBlade(image, returning) {
    if (!image?.naturalWidth) return null;
    if (!princessRasters.has(image)) princessRasters.set(image,[false,true].map(cool=>{
      const bitmap = document.createElement("canvas");
      const r = image.sakuraSourceRect || {sx:0,sy:0,sw:image.naturalWidth,sh:image.naturalHeight};
      bitmap.width = r.sw;
      bitmap.height = r.sh;
      const ink = bitmap.getContext("2d");
      ink.drawImage(image,r.sx,r.sy,r.sw,r.sh,0,0,r.sw,r.sh);
      ink.globalCompositeOperation = "source-atop";
      ink.fillStyle = cool ? "rgba(154,204,255,.63)" : "rgba(255,137,185,.58)";
      ink.fillRect(0,0,r.sw,r.sh);
      return bitmap;
    }));
    return princessRasters.get(image)[+returning];
  }

  function drawPrincessHazard(c,h,pass) {
    const art = window.SAKURA_ART;
    const returning = h.leg === "return";
    const blade = princessBlade(art?.windBlade,returning);
    const stamp = art?.rootWarning;
    const petals = window.sakuraRasterPetals?.();
    const color = returning ? "#c8e8ff" : "#ffd0dc";
    bossHazardPass = (pass === "warning" ? stamp?.naturalWidth || blade : blade || petals?.length)
      ? "SAKURA_CANDIDATE_RASTER" : "TECH_SAFETY_ONLY";
    const raster = (image,x,y,w,angle=0,alpha=1) => {
      if (!image) return;
      const height = w*(image.naturalHeight || image.height)/(image.naturalWidth || image.width);
      c.save();
      c.globalAlpha *= alpha;
      c.translate(x,y);
      c.rotate(angle);
      c.drawImage(image,-w/2,-height/2,w,height);
      c.restore();
    };
    if (pass === "warning" && h.phase === "telegraph") {
      for (const lane of h.shapes) {
        c.save();
        traceGuardianShape(c,lane);
        // The capsule is the ground hit boundary, including when the borrowed art is loading.
        c.fillStyle = returning ? "rgba(61,83,147,.72)" : "rgba(155,46,86,.69)";
        c.fill();
        c.clip();
        const count = Math.max(2,Math.ceil(lane.length/66));
        for (let i=0;i<count;i++) {
          const d = lane.length*(i+.5)/count;
          const x = lane.x+Math.cos(lane.angle)*d, y = lane.y+Math.sin(lane.angle)*d;
          if (stamp?.naturalWidth) raster(stamp,x,y,70,0,.58);
          raster(blade,x,y,46,lane.angle,.90);
        }
        c.strokeStyle = color;
        c.lineWidth = 4;
        if (returning) c.setLineDash([11,7]);
        c.stroke();
        c.restore();
      }
    }
    if (pass === "impact") {
      if (h.phase === "active") {
        for (const shot of h.shots) if (!shot.done) {
          if (blade) raster(blade,shot.x,shot.y,72,shot.angle);
          else {
            c.save();
            c.strokeStyle = color;
            traceGuardianShape(c,{...shot,type:"circle"});
            c.stroke();
            c.restore();
          }
        }
      } else if (returning && h.phase === "telegraph") {
        const lane = h.shapes[0];
        raster(blade,lane.x,lane.y,88,lane.angle,.95);
      }
      if (petals?.length && (h.phase === "vanish" || h.arrived && h.phase === "telegraph" && h.t<.30)) {
        const departing = h.phase === "vanish";
        const progress = h.t / (departing ? h.duration : .30);
        for (let i=0;i<8;i++) {
          const angle = i*Math.PI/4+progress;
          const r = (departing ? 18+progress*55 : 64-progress*42);
          raster(petals[i%petals.length],h.x+Math.cos(angle)*r,h.y+Math.sin(angle)*r,
            19+(i%3)*5,angle,1-progress*.85);
        }
      }
    }
    return true;
  }

  function drawSakuraBossHazard(c, h, owner, pass) {
    if (h.guardian) return drawGuardianHazard(c,h,pass);
    if (h.princess) return drawPrincessHazard(c,h,pass);
    if (h.tengu) return drawTenguHazard(c,h,pass);
    if (!['sakuraRush','sakuraFan','sakuraBloom'].includes(h.kind)) return false;
    const wind = window.SAKURA_ART?.windBlade, roots = window.SAKURA_ART?.rootBloom;
    const ready = (h.kind === 'sakuraBloom' ? roots : wind)?.naturalWidth > 0;
    bossHazardPass = ready ? 'SAKURA_CANDIDATE_RASTER' : 'TECH_SAFETY_ONLY';
    const phase=h.phase==='recovery' && h.endingFrame ? 'active' : h.phase;
    if (phase === 'recovery') return true;
    const warning = phase === 'telegraph';
    const paintWarning = pass !== 'impact';
    const paintImpact = pass !== 'warning' && !warning;
    const raster = (img,x,y,width,angle=0,alpha=1,bottom=false) => {
      if (!img?.naturalWidth) return;
      const rect=img.sakuraSourceRect;
      const height=width*(rect ? rect.sh/rect.sw : img.naturalHeight/img.naturalWidth);
      c.save();c.globalAlpha*=alpha;c.translate(x,y);c.rotate(angle);
      if(rect)c.drawImage(img,rect.sx,rect.sy,rect.sw,rect.sh,-width/2,bottom?-height:-height/2,width,height);
      else c.drawImage(img,-width/2,bottom?-height:-height/2,width,height);
      c.restore();
    };
    if (paintWarning) {
      const groundWarning = window.DEV_MODE?.hd2dLabVersion?.(window.location) === "v08";
      const warningArt = window.SAKURA_ART?.rootWarning;
      if (groundWarning) fillSakuraWarningAreas(c,h,true);
      if (h.kind === 'sakuraBloom' && warningArt?.naturalWidth) {
        for (const mark of h.marks) {
          if (warning || (h.phase === 'active' && (h.activeTime ?? h.t) < mark.delay))
            raster(warningArt, mark.x, mark.y, h.r * 2, 0, .95);
        }
      } else if (!groundWarning) {
        fillSakuraWarningAreas(c, h);
      }
    }
    c.save();
    c.strokeStyle='#ffd4b4';c.lineWidth=2;c.setLineDash([8,6]);
    if (h.kind==='sakuraRush') {
      if(phase==='telegraph') {
        if (paintWarning) for(let d=28;d<h.length;d+=80)raster(wind,h.x+Math.cos(h.angle)*d,h.y+Math.sin(h.angle)*d,68,h.angle,.48);
      } else if(paintImpact && owner) {
        for(let i=2;i>=0;i--) {
          const trail=Math.min(h.travelled || 0,i*32);
          raster(wind,owner.x-Math.cos(h.angle)*trail,owner.y+(h.footOffsetY || 0)-Math.sin(h.angle)*trail,116,h.angle,1-i*.25);
        }
        if(!ready){c.beginPath();c.arc(owner.x,owner.y+(h.footOffsetY || 0),h.r,0,Math.PI*2);c.stroke();}
      }
    } else if(h.kind==='sakuraFan') {
      for(const shot of h.shots || []) {
        if(phase==='telegraph') {
          const reach=shot.limit ?? h.reach;
          if (paintWarning) for(const u of [.35,.72])raster(wind,h.x+Math.cos(shot.angle)*reach*u,h.y+Math.sin(shot.angle)*reach*u,58,shot.angle,.38);
        } else if(paintImpact && !shot.dead) {
          raster(wind,shot.x,shot.y,78,shot.angle);
          // Safety outline remains if a candidate fails to load.
          if(!wind?.naturalWidth){c.beginPath();c.arc(shot.x,shot.y,h.r,0,Math.PI*2);c.stroke();}
        }
      }
    } else if (paintImpact) {
      for(const mark of h.marks || []) {
        const age=((h.activeTime ?? h.t)-mark.delay)/h.pulseDuration;
        if(age<0 || (age>=1 && !mark.visibleActive))continue;
        c.save();
        if (!ready && !window.SAKURA_ART?.earthBreak?.naturalWidth) {
          c.setLineDash([]);
          c.beginPath();c.arc(mark.x,mark.y,h.r,0,Math.PI*2);c.stroke();
        }
        const width=h.r*3.375;
        const pop=Math.min(.85,Math.max(.03,age));
        const fade=Math.min(1,pop*8)*Math.min(1,(1-pop)*5);
        raster(window.SAKURA_ART?.earthBreak,mark.x,mark.y,h.r*3.4*(.55+pop*.65),0,1-pop*.65);
        window.VIEWPORT.upright(c,mark.x,mark.y,()=>raster(roots,mark.x,mark.y+h.r*.30,width,0,fade,true));
        c.restore();
      }
    }
    c.restore();return true;
  }

  function drawTenguHazard(c,h,pass) {
    const warning = pass === "warning" && h.phase === "telegraph";
    const impact = pass === "impact" && h.kind === "tenguSweep" && h.phase === "active";
    if (!warning && !impact) return true;
    const blade = window.SAKURA_ART?.windBlade;
    const ready = blade?.naturalWidth > 0;
    const shape = h.shapes[0];
    bossHazardPass = impact && ready ? "SAKURA_CANDIDATE_RASTER" : "TECH_SAFETY_ONLY";
    c.save();
    if (warning) {
      // A cast tell around the fan, with a clear inner pocket. Aim is set at release.
      c.beginPath();
      c.arc(h.x,h.y,shape.r,0,Math.PI*2);
      c.moveTo(h.x+h.inner,h.y);
      c.arc(h.x,h.y,h.inner,0,Math.PI*2,true);
      c.fillStyle = "rgba(138,71,44,.37)";
      c.fill("evenodd");
      c.strokeStyle = "#ffcc92";
      c.lineWidth = 3;
      c.setLineDash([9,7]);
      c.stroke();
    } else if (ready) {
      traceGuardianShape(c,shape);
      c.clip();
      const {sx,sy,sw,sh} = blade.sakuraSourceRect ||
        {sx:0,sy:0,sw:blade.naturalWidth,sh:blade.naturalHeight};
      const width = shape.r*.58, height = width*sh/sw;
      const distance = shape.r*.78;
      c.globalAlpha *= 1-.58*h.t/h.duration;
      for (const fraction of [-.62,0,.62]) {
        const angle = shape.angle+shape.half*fraction;
        c.save();
        c.translate(shape.x+Math.cos(angle)*distance,shape.y+Math.sin(angle)*distance);
        c.rotate(angle+Math.PI/2);
        c.drawImage(blade,sx,sy,sw,sh,-width/2,-height/2,width,height);
        c.restore();
      }
    }
    c.restore();
    return true;
  }

  function tenguArcPicture(h,shot) {
    const inner=Math.max(h.inner,shot.front-h.depth);
    const bands=[];
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    for (const {start,end,limit} of shot.sections) {
      const outer=Math.min(limit,shot.front);
      if (outer<=inner) continue;
      const band=bands[bands.length-1];
      if (band?.outer===outer && Math.abs(band.end-start)<1e-9) band.end=end;
      else bands.push({start,end,outer});
      const quarter=Math.PI/2, angles=[start,end];
      for(let i=Math.ceil(start/quarter);i*quarter<end;i++) angles.push(i*quarter);
      for (const a of angles) for (const r of [inner,outer]) {
        const x=Math.cos(a)*r,y=Math.sin(a)*r;
        minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
      }
    }
    if (!bands.length) return null;
    const pad=4;
    const bounds=[minX-pad,minY-pad,maxX-minX+pad*2,maxY-minY+pad*2];
    return {inner,bands,bounds};
  }

  function drawTenguArc(c,h,shot,{inner,bands}) {
    const blade=window.SAKURA_ART?.windBlade;
    const ready=blade?.naturalWidth>0;
    bossHazardPass=ready ? "SAKURA_CANDIDATE_RASTER" : "TECH_SAFETY_ONLY";
    c.save();
    c.translate(h.x,h.y);
    c.beginPath();
    for (const {start,end,outer} of bands) {
      c.moveTo(outer*Math.cos(start),outer*Math.sin(start));
      c.arc(0,0,outer,start,end);
      c.arc(0,0,inner,end,start,true);
      c.closePath();
    }
    c.clip();
    if (ready) {
      const {sx,sy,sw,sh}=blade.sakuraSourceRect ||
        {sx:0,sy:0,sw:blade.naturalWidth,sh:blade.naturalHeight};
      for (const {start,end,outer} of bands) {
        const radius=(inner+outer)/2;
        const count=Math.max(1,Math.ceil(radius*(end-start)/24));
        for(let i=0;i<=count;i++) {
          const a=start+(end-start)*i/count;
          c.save();
          c.translate(radius*Math.cos(a),radius*Math.sin(a));
          c.rotate(a+Math.PI/2);
          c.drawImage(blade,sx,sy,sw,sh,-32,-h.depth,64,h.depth*2);
          c.restore();
        }
      }
    } else {
      c.fillStyle=shot.last ? "rgba(255,224,160,.8)" : "rgba(255,204,146,.7)";
      c.fill();
    }
    c.restore();
  }

  // DEV bossMechanics candidate diagnostic shapes (never formal art): paints
  // the exact world zones BOSS_MECHANICS.renderZones reports — the same data
  // the judgement and the autoplay snapshot consume — through the caller's
  // single tilt=.60 projection. Snow-lion candidates keep the shipped
  // snowTemple raster path, so they return false here.
  function drawBossMechanicsHazard(targetCtx, h, elapsed = 0, pass) {
    const mech = window.BOSS_MECHANICS;
    if (!h || !mech?.isCandidateHazard?.(h) || h.bossMechanicsCandidate === "snowLion") {
      bossHazardPass = "UNHANDLED";
      return false;
    }
    const c = targetCtx || ctx;
    if (!c) return false;
    const phase = h.phase || "telegraph";
    if (pass === "impact" && phase === "telegraph") { bossHazardPass = "TECH_SAFETY_ONLY"; return true; }
    if (pass === "warning" && phase !== "telegraph") { bossHazardPass = "TECH_SAFETY_ONLY"; return true; }
    if (phase === "recovery") { bossHazardPass = "TECH_SAFETY_ONLY"; return true; }
    const zones = mech.renderZones(h);
    const active = phase === "active";
    let drew = false;
    const dangerFill = active ? "rgba(214,69,42,.55)" : "rgba(214,69,42,.30)";
    const dangerStroke = active ? "#ffb59d" : "#ffd9a8";
    function paint(pathFn, z, fill, stroke, dashed) {
      c.save();
      c.beginPath();
      pathFn();
      if (fill) { c.fillStyle = fill; c.fill(); }
      if (stroke) {
        c.strokeStyle = stroke;
        c.lineWidth = 2.5;
        if (dashed) c.setLineDash([8, 7]);
        c.stroke();
      }
      c.restore();
      drew = true;
    }
    const capsule = (x, y, ex, ey, r) => {
      c.moveTo(x, y); c.lineTo(ex, ey);
      c.lineWidth = r * 2; c.lineCap = "round";
    };
    for (const z of zones) {
      const decoy = z.preview || z.visual === "decoy" || z.phantom === true;
      const safe = !decoy && z.safe === true;
      const fill = z.paintShape === "wallRect" ? "rgba(116,84,52,.85)"
        : decoy ? null : safe ? "rgba(84,190,140,.16)" : dangerFill;
      const stroke = z.paintShape === "wallRect" ? "#2c1d10"
        : decoy ? "rgba(190,200,220,.75)" : safe ? "#9fe8c0" : dangerStroke;
      const dashed = decoy || safe;
      if (z.type === "storm") {
        const samples = z.samples || 16, stepA = Math.PI * 2 / samples;
        const bandIn = active ? Math.max(z.inner || 0, (z.front || 0) - 64) : (z.inner || 0);
        for (let i = 0; i < samples; i++) {
          const a0 = i * stepA - stepA / 2, a1 = i * stepA + stepA / 2;
          const mid = i * stepA;
          let gapDiff = Math.abs(Math.atan2(Math.sin(mid - (z.gapAngle || 0)), Math.cos(mid - (z.gapAngle || 0))));
          if (gapDiff < (z.gapHalf || 0)) continue;
          const limit = z.limits ? z.limits[i] : z.reach;
          const outer = active ? Math.min(limit, z.front || limit) : limit;
          if (outer <= bandIn) continue;
          paint(() => {
            c.arc(z.x, z.y, outer, a0, a1);
            c.arc(z.x, z.y, bandIn, a1, a0, true);
            c.closePath();
          }, z, dangerFill, dangerStroke, false);
        }
        continue;
      }
      if (z.type === "sector") {
        paint(() => {
          c.arc(z.x, z.y, z.r, z.angle - z.half, z.angle + z.half);
          if (z.inner > 0) c.arc(z.x, z.y, z.inner, z.angle + z.half, z.angle - z.half, true);
          else c.lineTo(z.x, z.y);
          c.closePath();
        }, z, decoy ? null : dangerFill, stroke, decoy);
        continue;
      }
      if (z.type === "ring") {
        paint(() => {
          c.arc(z.x, z.y, z.rOuter, 0, Math.PI * 2);
          c.arc(z.x, z.y, z.rInner, 0, Math.PI * 2, true);
        }, z, decoy ? null : dangerFill, stroke, decoy);
        continue;
      }
      if (z.type === "bar") {
        paint(() => {
          c.save();
          c.translate(z.x, z.y); c.rotate(z.angle);
          c.rect(-(z.halfLengthNeg || 0), -(z.halfWidth || 0),
            (z.halfLengthPos || 0) + (z.halfLengthNeg || 0), (z.halfWidth || 0) * 2);
          c.restore();
        }, z, decoy ? null : dangerFill, stroke, decoy);
        continue;
      }
      if (z.type === "strip" || z.type === "lane") {
        c.save(); c.beginPath(); capsule(z.x, z.y, z.endX, z.endY, z.r || z.paintR || 18);
        c.strokeStyle = decoy ? "rgba(190,200,220,.55)" : (active ? "rgba(214,69,42,.55)" : "rgba(214,69,42,.30)");
        c.lineWidth = (z.r || z.paintR || 18) * 2; c.lineCap = "round";
        if (decoy) c.setLineDash([8, 7]);
        c.stroke(); c.restore(); drew = true;
        continue;
      }
      if (z.paintShape === "capsule" || (z.shape === "capsule" && Number.isFinite(z.endX))) {
        c.save(); c.beginPath(); capsule(z.x, z.y, z.endX, z.endY, z.paintR || z.r || 18);
        c.strokeStyle = dangerFill; c.lineWidth = (z.paintR || z.r || 18) * 2; c.lineCap = "round";
        c.stroke(); c.restore(); drew = true;
        continue;
      }
      if (z.paintShape === "wallRect") {
        const rx = z.paintRx || z.rx || 0, ry = z.paintRy || z.ry || 0;
        paint(() => c.rect(z.x - rx, z.y - ry, rx * 2, ry * 2), z, fill, stroke, false);
        continue;
      }
      const rx = z.paintRx || z.rx || z.r || 0, ry = z.paintRy || z.ry || z.r || rx;
      if (z.paintShape === "roundedRect" || z.shape === "rect" && z.paintCornerR) {
        const cr = Math.min(z.paintCornerR || 18, rx, ry);
        paint(() => {
          c.moveTo(z.x - rx + cr, z.y - ry);
          c.lineTo(z.x + rx - cr, z.y - ry); c.arcTo(z.x + rx, z.y - ry, z.x + rx, z.y - ry + cr, cr);
          c.lineTo(z.x + rx, z.y + ry - cr); c.arcTo(z.x + rx, z.y + ry, z.x + rx - cr, z.y + ry, cr);
          c.lineTo(z.x - rx + cr, z.y + ry); c.arcTo(z.x - rx, z.y + ry, z.x - rx, z.y + ry - cr, cr);
          c.lineTo(z.x - rx, z.y - ry + cr); c.arcTo(z.x - rx, z.y - ry, z.x - rx + cr, z.y - ry, cr);
          c.closePath();
        }, z, fill, stroke, dashed);
      } else if (z.round || z.paintShape === "disc" || z.type === "circle" || rx === ry) {
        const r = z.paintShape === "disc" ? (z.paintR || rx) : rx;
        paint(() => {
          c.arc(z.x, z.y, r, 0, Math.PI * 2);
          if (z.inner > 0) c.arc(z.x, z.y, z.inner, 0, Math.PI * 2, true);
        }, z, fill, stroke, dashed);
      } else {
        paint(() => c.rect(z.x - rx, z.y - ry, rx * 2, ry * 2), z, fill, stroke, dashed);
      }
      if (z.glyph) {
        c.save();
        c.font = "bold 15px system-ui, sans-serif";
        c.textAlign = "center"; c.textBaseline = "middle";
        c.fillStyle = safe ? "#d9ffe9" : "#ffe9d9";
        c.fillText(String(z.glyph), z.x, z.y);
        c.restore();
      }
    }
    // S3 phantom bodies: non-danger clone tells from describeClones cues
    // (real = solid foot ring, decoys = broken ring; never colour alone).
    if (h.tenguLab && Array.isArray(h.clones)) {
      const cues = window.SAKURA_TENGU_LAB?.describeClones?.(h) || [];
      for (const cue of cues) {
        c.save();
        c.beginPath();
        c.arc(cue.x, cue.y, 30, 0, Math.PI * 2);
        c.strokeStyle = cue.footRing === "solid" ? "#ffe9b8" : "rgba(190,200,220,.8)";
        c.lineWidth = 3;
        if (cue.footRing !== "solid") c.setLineDash([6, 8]);
        c.stroke();
        c.restore();
        drew = true;
      }
    }
    bossHazardPass = "TECH_SAFETY_ONLY";
    return drew;
  }

  function drawPortBossHazard(targetCtx, h, elapsed = 0, owner = null, pass) {
    if (!h || !Number.isFinite(h.x) || !Number.isFinite(h.y)) {
      bossHazardPass = "UNHANDLED";
      return false;
    }
    const c = targetCtx || ctx;
    if (!c) {
      bossHazardPass = "UNHANDLED";
      return false;
    }
    const kind = h.kind || "";
    const isStandardKind = kind === "slam" || kind === "charge" || kind === "ring" || kind === "tide";
    const fan = kind === "tidalFan" || kind === "tidal_surge" || kind === "tide_fan";
    const vortex = kind === "rainVortex" || kind === "whirlpool_spout" || kind === "vortex";
    const isWaterFanVortex = fan || vortex;
    // Stage3 has no approved boss VFX. Use the game's explicitly labelled
    // TECH_SAFETY_ONLY collision warning, never player skill/Stage1 art.
    if (currentStageId() === "sakura-pass") {
      bossHazardPass = "TECH_SAFETY_ONLY";
      return drawSakuraBossHazard(c,h,owner,pass);
    }

    // 舊版 slam/charge/ring 重用了玩家狐火、火球及妖刀素材。
    // 第一關改走 Boss 專屬紫黑鬼瘴特效，其餘關保留既有候選圖審核流程。
    if (currentStageId() === "night-town" && (kind === "slam" || kind === "charge" || kind === "ring")) {
      return drawNightBossImage(c,h,elapsed,pass);
    }

    if (currentStageId() === "rain-port" && kind === "slam") {
      return paintHarborWaterSlam(c,h,elapsed);
    }
    // Other standard hazard kinds retain their geometry-matched raster gate.
    if (isStandardKind) {
      const painterMap = { slam: paintSlam, charge: paintCharge, ring: paintRing, tide: paintTide };
      const painter = painterMap[kind];
      const art = bossHazardArt(kind);
      if (!painter || !art) {
        bossHazardPass = "UNHANDLED";
        return false;
      }
      const phase = h.phase || "telegraph";
      if (!["telegraph", "active", "recovery"].includes(phase)
          || (kind === "charge" && phase !== "telegraph"
            && (!owner || !Number.isFinite(owner.x) || !Number.isFinite(owner.y)))) {
        bossHazardPass = "UNHANDLED";
        return false;
      }
      const alpha = bossPhaseAlpha(h, elapsed, allowsMotion());
      // recovery 淡出完成是真 IMAGE_NOT_DRAWN，不可再閃回 game 舊幾何。
      if (phase === "recovery" && alpha <= 0) {
        bossHazardPass = "IMAGE_NOT_DRAWN";
        return true;
      }
      let drew = 0;
      c.save();
      try {
        c.globalAlpha *= alpha;
        if (kind === "charge" && phase !== "telegraph") {
          drew = painter(c, art, h, owner);
        } else {
          drew = painter(c, art, h, phase, elapsed, allowsMotion());
        }
      } finally {
        c.restore();
      }
      bossHazardPass = drew > 0 ? "IMAGE" : drew < 0 ? "IMAGE_NOT_DRAWN" : "UNHANDLED";
      return drew !== 0;
    }

    if (isWaterFanVortex) {
      const warningKind = fan ? "tidalFan" : "rainVortex";
      if (currentStageId() === "rain-port" && h.phase === "telegraph" && harborWarningReady(warningKind)) {
        drawHarborWarningInk(c, h, warningKind);
        bossHazardPass = "IMAGE";
        return true;
      }
      const art = bossHazardArt(kind);
      if (!art) {
        paintPortHazardSafety(c, h, fan);
        bossHazardPass = "TECH_SAFETY_ONLY";
        return true;
      }
      const phase = h.phase || "telegraph";
      const motion = allowsMotion();
      let drew;
      c.save();
      try {
        drew = fan
          ? paintTidalFan(c, art, h, phase, elapsed, motion)
          : paintRainVortex(c, art, h, phase, elapsed, motion);
      } finally {
        c.restore();
      }
      bossHazardPass = drew > 0 ? "IMAGE" : "IMAGE_NOT_DRAWN";
      return true;
    }

    // 未知 kind
    bossHazardPass = "UNHANDLED";
    return false;
  }

  // =========================================================================
  function isOrbitBack(ang) {
    return Math.sin(ang) < 0;
  }

  function shouldDrawOrbitFlame(ang, pass = "all") {
    if (pass === "back") return Math.sin(ang) < 0;
    if (pass === "front") return Math.sin(ang) >= 0;
    return true; // "all" 或未指定
  }

  function getOrbitDepthStyle(ang, rank = 1) {
    const sinA = Math.sin(ang);
    const isBack = sinA < 0;
    const motion = allowsMotion();
    const is2D = typeof window.VIEWPORT?.is2D === "function" ? window.VIEWPORT.is2D() : false;
    if (is2D || !motion) {
      return { pass: isBack ? "back" : "front", depthScale: 1, depthAlpha: 1, zIndex: isBack ? -1 : 1 };
    }
    const depthScale = isBack ? (0.90 + 0.10 * (1 + sinA)) : (1.0 + 0.08 * sinA);
    const depthAlpha = isBack ? 0.82 : 1.0;
    return { pass: isBack ? "back" : "front", depthScale, depthAlpha, zIndex: isBack ? -1 : 1 };
  }

  function drawFoxfireOrbit(targetCtx, P, fAng, fireLevel, fireSpec, elapsed = 0, ghosts = [], pass = "all") {
    if (!fireSpec || typeof fireSpec.count !== "number" || fireSpec.count <= 0 || !fireLevel || fireLevel <= 0 || !P) return;
    const count = fireSpec.count;
    const rx = fireSpec.rx ?? fireSpec.r;
    const ry = fireSpec.ry ?? fireSpec.r;
    if (!Number.isFinite(rx) || !Number.isFinite(ry)) return;

    const c = targetCtx || ctx;
    if (!c) return;
    let awaySlots = null;
    if (ghosts && ghosts.length) {
      for (let gi = 0; gi < ghosts.length; gi++) {
        const p = ghosts[gi];
        if (p.fireAttack && p.life > 0 && p.level === fireLevel) {
          if (!awaySlots) awaySlots = new Set();
          awaySlots.add(p.slot);
        }
      }
    }
    const viewport = window.VIEWPORT;
    const is2D = typeof viewport?.is2D === "function" ? viewport.is2D() : false;

    for (let i = 0; i < count; i++) {
      if (awaySlots && awaySlots.has(i)) continue;
      const a = fAng + (i * 6.2831853) / count;
      const sinA = Math.sin(a);
      const isBack = sinA < 0;

      // Pass 判定：'back' 只畫背後半圈，'front' 只畫前瞻半圈，'all' 全畫
      if (pass === "back" && !isBack) continue;
      if (pass === "front" && isBack) continue;

      const fx = P.x + Math.cos(a) * rx;
      const fy = P.y + sinA * ry;

      const style = getOrbitDepthStyle(a, fireLevel);

      const paintFlame = () => {
        c.save();
        c.globalAlpha *= style.depthAlpha;
        if (style.depthScale !== 1) {
          c.translate(fx, fy);
          c.scale(style.depthScale, style.depthScale);
          c.translate(-fx, -fy);
        }
        if (window.SKILLFX?.paint) {
          window.SKILLFX.paint(c, "fire", fireLevel, {
            x: fx, y: fy, ang: a, origin: P, orbitR: rx, orbitRy: ry, rx, ry,
            time: elapsed + i * 0.2, orbit: true, depthScale: style.depthScale, isBack
          });
        }
        c.restore();
      };

      if (!is2D && viewport?.upright) {
        viewport.upright(c, fx, fy, paintFlame);
      } else {
        paintFlame();
      }
    }
  }

  // =========================================================================
  // M2-FUSION-ART-BIND-R1：十招真圖 phase 綁定層（DEV-ONLY 嚴格模式）
  //
  // 生效門檻（assets.js 唯一真實來源）：window.isFusionArtBindEnabled() === true
  //   ⇔ dev=1 (all stages), except fusionart=legacy/gpt or mismatched explicit candidate flags
  // 正式模式（無 dev）一律不載入未核准候選圖；開發測試不依賴 stageId。
  // 這一層完全不畫、不載，既有程序幾何與正式資產路徑完全不變。
  //
  // phase 位置規則：
  //   main   直立（upright）貼施法點／攻擊方向，隨攻擊角旋轉
  //   hit    直立（upright）貼命中點／爆點
  //   ground 世界座標貼地面位置（素材自帶透視比例，用 upright 保持作者視角）
  //   icon   直立小徽章（僅真的有 icon 檔時才畫）
  //
  // 所有候選圖皆為 ART_CANDIDATE / WAITING_ART，只在 dev 門檻內使用，
  // 不覆蓋 assets/img/ 正式資產、不搬移原檔。
  // =========================================================================
  function fusionBindEnabled(kind = null) {
    return typeof window !== "undefined"
      && typeof window.isFusionArtBindEnabled === "function"
      && window.isFusionArtBindEnabled(kind) === true;
  }

  // 取某招某 phase 的真圖（未就緒回 null，不丟錯、不阻塞）
  function fusionBindArt(kind, phase) {
    if (!fusionBindEnabled(kind)) return null;
    if (typeof window.getFusionPhaseArt !== "function") return null;
    const img = window.getFusionPhaseArt(kind, phase);
    return img && img.naturalWidth > 0 ? img : null;
  }

  function fusionBindDef(kind, phase) {
    if (typeof window === "undefined" || typeof window.getFusionArtBindDef !== "function") return null;
    return window.getFusionArtBindDef(kind, phase);
  }

  // 以來源圖的 alpha 內容框裁切後貼圖，避免 1264x848 透明邊界造成偏移與縮小
  function fusionBindSourceRect(kind, phase, img) {
    const def = fusionBindDef(kind, phase);
    const iw = (img && img.naturalWidth) || (def && def.size && def.size[0]) || 1;
    const ih = (img && img.naturalHeight) || (def && def.size && def.size[1]) || 1;
    const b = def && def.bbox;
    if (b && b.length === 4 && b[2] > b[0] && b[3] > b[1]) {
      return { sx: b[0], sy: b[1], sw: b[2] - b[0], sh: b[3] - b[1] };
    }
    return { sx: 0, sy: 0, sw: iw, sh: ih };
  }

  /**
   * 貼一張 phase 真圖。
   * opt: { kind, phase, x, y, width, alpha, flipX, rotate, centerX, anchorY, line }
   *   centerX=true → 以 x 為中心；false → 由 x 起算向右延伸（前向錨點）
   *   anchorY      → 0=貼地、0.5=垂直置中、1=貼頂
   *   line         → 可選 { angle, length, hilt, tip, anchor }，把裁切弦貼上攻擊線
   */
  function drawFusionBindImage(c, img, opt) {
    const def = fusionBindDef(opt.kind, opt.phase);
    if (!img || !def) return false;
    const src = fusionBindSourceRect(opt.kind, opt.phase, img);
    const targetW = Math.max(1, opt.width || 120);
    const targetH = targetW * (src.sh / src.sw);
    const anchorY = opt.anchorY == null ? 0.5 : opt.anchorY;
    const dx = opt.centerX ? -targetW * 0.5 : 0;
    const dy = -targetH * anchorY;
    c.save();
    c.globalAlpha *= Math.max(0, Math.min(1, opt.alpha == null ? 1 : opt.alpha));
    if (opt.filter) c.filter = opt.filter;
    if (opt.composite) c.globalCompositeOperation = opt.composite;
    c.translate(opt.x, opt.y);
    if (opt.line && opt.line.hilt && opt.line.tip) {
      const sw = src.sw || 1;
      const sh = src.sh || 1;
      const du = opt.line.tip[0] - opt.line.hilt[0];
      const dv = opt.line.tip[1] - opt.line.hilt[1];
      const srcLen = Math.hypot(du, dv) || 1;
      const destLen = Math.max(1, opt.line.length || 1);
      const targetW = destLen * sw / srcLen;
      const targetH = targetW * (sh / sw);
      const hx = (opt.line.hilt[0] / sw) * targetW;
      const hy = (opt.line.hilt[1] / sh) * targetH;
      c.rotate(opt.line.angle || 0);
      if (opt.line.anchor === "center") c.translate(-destLen * 0.5, 0);
      c.rotate(-Math.atan2(dv, du));
      c.translate(-hx, -hy);
      c.drawImage(img, src.sx, src.sy, src.sw, src.sh, 0, 0, targetW, targetH);
      c.restore();
      return true;
    }
    if (opt.rotate) c.rotate(opt.rotate);
    if (opt.flipX) {
      c.translate(opt.centerX ? 0 : targetW, 0);
      c.scale(-1, 1);
    }
    c.drawImage(img, src.sx, src.sy, src.sw, src.sh, dx, dy, targetW, targetH);
    c.restore();
    return true;
  }

  // 直立繪製（抵消 2.5D 的 y 壓縮，讓素材保持原比例）
  function fusionBindUpright(c, x, y, draw) {
    const viewport = typeof window !== "undefined" ? window.VIEWPORT : null;
    if (viewport && typeof viewport.upright === "function") return viewport.upright(c, x, y, draw);
    draw();
    return true;
  }

  // 真圖 phase 綁定層：回傳 true 表示此招的視覺已由真圖接管
  function drawFusionBindLayers(c, effect, is2D, tilt, motion, elapsed) {
    const kind = effect.kind;
    if (!fusionBindEnabled(kind)) return false;
    const phase = effect.phase || "active";
    const progress = Number.isFinite(effect.progress) ? Math.max(0, Math.min(1, effect.progress)) : 0;
    const x = Number.isFinite(effect.x) ? effect.x : 0;
    const y = Number.isFinite(effect.y) ? effect.y : 0;
    const angle = Number.isFinite(effect.angle) ? effect.angle : 0;
    const radius = Number.isFinite(effect.radius) ? effect.radius : 200;
    const burnAge = Number.isFinite(effect.burnAge) ? effect.burnAge : 0;

    // 亮度包絡由招式生命週期決定：預警即顯圖，active 保持明亮，最後 20% 再淡出。
    // 避免 sin(progress*PI) 在施法初期幾乎不可見、進入 fade 又立刻消失。
    const env = phase === "warn"
      ? 0.68 + 0.06 * Math.sin(elapsed * 8)
      : phase === "active"
        ? 0.96
        : Math.max(0, Math.min(0.96, 0.96 * (1 - progress) / 0.2));

    // 距離上一次脈衝的時間（用於 hit phase 的閃光包絡）
    const pulseFlash = (interval) => {
      const idx = Number.isFinite(effect.pulseIndex) ? effect.pulseIndex : 0;
      if (idx <= 0) return 0;
      const next = Number.isFinite(effect.nextPulse) ? effect.nextPulse : 0;
      const last = next - (interval || 0.35);
      const t = burnAge - last;
      if (t < 0 || t > 0.28) return 0;
      return Math.max(0, 1 - t / 0.28);
    };

    const drawIcon = (ix, iy, alpha) => {
      const icon = fusionBindArt(kind, "icon");
      if (!icon) return;
      const def = fusionBindDef(kind, "icon");
      if (!def || def.fallback || def.file === fusionBindDef(kind, "main")?.file) return;
      fusionBindUpright(c, ix, iy, () => {
        drawFusionBindImage(c, icon, {
          kind, phase: "icon", x: ix, y: iy, width: 30, alpha: alpha * 0.9, centerX: true, anchorY: 0.5
        });
      });
    };
    const main = fusionBindArt(kind, "main");
    // A pending/failed main image must NOT silently suppress all existing fallback FX.
    if (!main) return false;
    const mainFile = fusionBindDef(kind, "main")?.file;
    // 主圖裁切不是獨立 hit/ground 圖，不重複蓋三次冒充完整 phase。
    const hit = fusionBindDef(kind, "hit")?.file === mainFile ? null : fusionBindArt(kind, "hit");
    const ground = fusionBindDef(kind, "ground")?.file === mainFile ? null : fusionBindArt(kind, "ground");

    const paintKind = () => {

    // ---- #1 墨焰斬：主體刀光 + 地面焦痕 + 命中爆點 ----
    if (kind === "fusion_inkblade") {
      if (ground && (phase === "active" || phase === "fade")) {
        const burnDuration = Number.isFinite(effect.burnDuration) ? effect.burnDuration : 0.8;
        const scorch = phase === "active"
          ? Math.min(1, progress * 1.8) * Math.max(0, 1 - burnAge / (burnDuration || 0.8))
          : Math.max(0, 1 - progress) * Math.max(0, 1 - burnAge / (burnDuration || 0.8));
        fusionBindUpright(c, x, y, () => {
          drawFusionBindImage(c, ground, {
            kind, phase: "ground", x, y, width: radius * 1.55, alpha: env * scorch * 0.16,
            rotate: angle, centerX: true, anchorY: 0.5
          });
        });
      }
      if (main) {
        fusionBindUpright(c, x, y, () => {
          drawFusionBindImage(c, main, {
            kind, phase: "main", x, y, width: radius * 0.94, alpha: env * (burnAge < 0.22 ? 0.96 : burnAge < 0.42 ? 0.78 : 0.48), filter: "brightness(1.42) saturate(1.20)",
            rotate: angle, flipX: true, anchorY: 0.5
          });
        });
      }
      if (hit && phase !== "warn") {
        const hx = x + Math.cos(angle) * radius * 0.55;
        const hy = y + Math.sin(angle) * radius * 0.55;
        fusionBindUpright(c, hx, hy, () => {
          drawFusionBindImage(c, hit, {
            kind, phase: "hit", x: hx, y: hy, width: radius * 0.54, alpha: env * 0.40, centerX: true, anchorY: 0.5
          });
        });
      }
      drawIcon(x - 96, y - 104, env);
      return true;
    }

    // ---- #2 斬界輪：旋轉輪刃（隨 currentRadius 展開） ----
    if (kind === "fusion_slashwheel") {
      // DEV reuse phases: only existing main-image crops; no new source artwork.
      const reusePoints = [{ x, y, r: Math.max(45, (effect.currentRadius || radius * 0.35)) }];
      for (const pt of reusePoints) {
        if (ground) {
          fusionBindUpright(c, pt.x, pt.y, () => {
            drawFusionBindImage(c, ground, {
              kind, phase: "ground", x: pt.x, y: pt.y, width: pt.r * 1.8,
              alpha: env * 0.70, centerX: true, anchorY: 0.5
            });
          });
        }
        if (hit && phase !== "warn") {
          fusionBindUpright(c, pt.x, pt.y, () => {
            drawFusionBindImage(c, hit, {
              kind, phase: "hit", x: pt.x, y: pt.y, width: pt.r * 1.4,
              alpha: env * 0.9, centerX: true, anchorY: 0.5
            });
          });
        }
      }

      if (main) {
        const cur = Number.isFinite(effect.currentRadius) && effect.currentRadius > 0
          ? effect.currentRadius
          : radius * 0.35;
        fusionBindUpright(c, x, y, () => {
          drawFusionBindImage(c, main, {
            kind, phase: "main", x, y, width: Math.max(90, cur * 2), alpha: env * 0.95,
            rotate: motion ? elapsed * 2.6 : 0, centerX: true, anchorY: 0.5
          });
        });
      }
      drawIcon(x - 96, y - 104, env);
      return true;
    }

    // ---- #3 雷狐居合：主軸對齊 lineTargets 前向射線（t=0..radius），不用 target 覆寫 ----
    // upright 抵消 tilt 後，世界向 (cos θ, sin θ) 的螢幕向是 atan2(k sin θ, cos θ)。
    // 弦長 reach*hypot(cos θ, k sin θ) 時，尖端才落在投影後的攻擊線終點。
    // 端點是 R4 裁切內不透明端點；尖端在圖的 +X。命中只畫 hitSet 上的敵人。
    if (kind === "fusion_foxiai") {
      const kTilt = Number.isFinite(tilt) && tilt > 0 ? tilt : 1;
      const cth = Math.cos(angle);
      const sth = Math.sin(angle);
      const hyp = Math.hypot(cth, kTilt * sth) || 1;
      const screenAngle = Math.atan2(kTilt * sth, cth);
      const reachPx = radius * hyp;
      const chord = {
        main: { hilt: [0, 297], tip: [1115, 10] },
        ground: { hilt: [0, 80], tip: [1097, 72] },
        hit: { hilt: [0, 532.5], tip: [644, 77] }
      };
      const paintLine = (img, phaseName, atX, atY, length, anchor, alpha) => {
        fusionBindUpright(c, atX, atY, () => {
          drawFusionBindImage(c, img, {
            kind, phase: phaseName, x: atX, y: atY, alpha,
            line: {
              angle: screenAngle, length, anchor,
              hilt: chord[phaseName].hilt, tip: chord[phaseName].tip
            }
          });
        });
      };
      if (ground) paintLine(ground, "ground", x, y, reachPx, "hilt", env * 0.85);
      if (main) paintLine(main, "main", x, y, reachPx, "hilt", env);
      if (hit && phase !== "warn" && effect.hitSet && typeof effect.hitSet[Symbol.iterator] === "function") {
        const hitDef = fusionBindDef(kind, "hit");
        const hitSw = hitDef && hitDef.bbox && hitDef.bbox[2] > hitDef.bbox[0] ? hitDef.bbox[2] - hitDef.bbox[0] : 1;
        const hitSrc = Math.hypot(chord.hit.tip[0] - chord.hit.hilt[0], chord.hit.tip[1] - chord.hit.hilt[1]) || 1;
        const hitLen = Math.max(1, radius * 0.8 * hitSrc / hitSw);
        for (const e of effect.hitSet) {
          if (!e || !Number.isFinite(e.x) || !Number.isFinite(e.y)) continue;
          paintLine(hit, "hit", e.x, e.y, hitLen, "center", env * 0.95);
        }
      }
      drawIcon(x - 96, y - 104, env);
      return true;
    }

    // ---- #4 退魔符刃：符刃斬 + 每個符印爆點 + 地面火痕 ----
    if (kind === "fusion_exorcistblade") {
      if (ground) {
        fusionBindUpright(c, x, y, () => {
          drawFusionBindImage(c, ground, {
            kind, phase: "ground", x, y, width: radius * 1.6, alpha: env * 0.85,
            rotate: angle, centerX: true, anchorY: 0.5
          });
        });
      }
      if (main) {
        fusionBindUpright(c, x, y, () => {
          drawFusionBindImage(c, main, {
            kind, phase: "main", x, y, width: radius * 1.1, alpha: env,
            rotate: angle, flipX: true, anchorY: 0.5
          });
        });
      }
      if (hit && phase !== "warn") {
        const marks = Array.isArray(effect.marks) ? effect.marks : [];
        const triggered = marks.filter(m => m && m.triggered && m.target);
        if (triggered.length) {
          for (const m of triggered) {
            const mx = m.target.x, my = m.target.y;
            const mr = Number.isFinite(m.radius) ? m.radius : 90;
            fusionBindUpright(c, mx, my, () => {
              drawFusionBindImage(c, hit, {
                kind, phase: "hit", x: mx, y: my, width: mr * 2.2, alpha: env * 0.95, centerX: true, anchorY: 0.5
              });
            });
          }
        } else {
          fusionBindUpright(c, x, y, () => {
            drawFusionBindImage(c, hit, {
              kind, phase: "hit", x, y, width: radius * 0.8, alpha: env * 0.9, centerX: true, anchorY: 0.5
            });
          });
        }
      }
      drawIcon(x - 96, y - 104, env);
      return true;
    }

    // ---- #5 妖火結界：火地 → 暖封界 → 短脈衝。預警只鋪地，命中不常駐遮人。 ----
    if (kind === "fusion_foxfirebarrier") {
      const flash = pulseFlash(effect.pulseInterval);
      if (ground) {
        const groundAlpha = phase === "active" ? Math.min(env * 0.5, 0.40)
          : phase === "warn" ? Math.min(env * 0.28, 0.16)
          : Math.min(env * 0.22, 0.12);
        fusionBindUpright(c, x, y, () => {
          drawFusionBindImage(c, ground, {
            kind, phase: "ground", x, y, width: radius * (phase === "warn" ? 1.25 : 1.9),
            alpha: groundAlpha, centerX: true, anchorY: 0.5
          });
        });
      }
      if (main && phase !== "warn") {
        const sealAlpha = phase === "active" ? Math.min(env * 0.72, 0.50) : Math.min(env * 0.3, 0.18);
        fusionBindUpright(c, x, y, () => {
          drawFusionBindImage(c, main, {
            kind, phase: "main", x, y, width: radius * 1.7, alpha: sealAlpha, centerX: true, anchorY: 0.5
          });
        });
      }
      if (hit && phase === "active" && flash > 0) {
        fusionBindUpright(c, x, y, () => {
          drawFusionBindImage(c, hit, {
            kind, phase: "hit", x, y, width: radius * 2.0,
            alpha: Math.min(0.35, flash * 0.35), centerX: true, anchorY: 0.5
          });
        });
      }
      drawIcon(x - 96, y - 104, env);
      return true;
    }

    // ---- #6 狐雷天燈：每盞燈籠掛真圖 ----
    if (kind === "fusion_foxthunderlantern") {
      // DEV reuse phases: only existing main-image crops; no new source artwork.
      const reusePoints = (Array.isArray(effect.lanterns) ? effect.lanterns : []).filter(ln => ln && ln.struck).map(ln => ({ x: Number.isFinite(ln.targetX) ? ln.targetX : x, y: Number.isFinite(ln.targetY) ? ln.targetY : y, r: effect.strikeRadius || 64 }));
      for (const pt of reusePoints) {
        if (ground) {
          fusionBindUpright(c, pt.x, pt.y, () => {
            drawFusionBindImage(c, ground, {
              kind, phase: "ground", x: pt.x, y: pt.y, width: pt.r * 1.8,
              alpha: env * 0.70, centerX: true, anchorY: 0.5
            });
          });
        }
        if (hit && phase !== "warn") {
          fusionBindUpright(c, pt.x, pt.y, () => {
            drawFusionBindImage(c, hit, {
              kind, phase: "hit", x: pt.x, y: pt.y, width: pt.r * 1.4,
              alpha: env * 0.9, centerX: true, anchorY: 0.5
            });
          });
        }
      }

      if (main) {
        const lanterns = Array.isArray(effect.lanterns) ? effect.lanterns : [];
        for (const ln of lanterns) {
          if (!ln) continue;
          const lx = Number.isFinite(ln.x) ? ln.x : x;
          const ly = Number.isFinite(ln.y) ? ln.y : y;
          fusionBindUpright(c, lx, ly, () => {
            drawFusionBindImage(c, main, {
              kind, phase: "main", x: lx, y: ly, width: 132,
              alpha: env * (ln.struck ? 0.90 : 1), filter: "brightness(1.3) saturate(1.2)", centerX: true, anchorY: 0.5
            });
          });
        }
      }
      drawIcon(x - 96, y - 104, env);
      return true;
    }

    // ---- #7 炎符祭：施放點火符爆 + 每張符引爆點 ----
    if (kind === "fusion_flamefestival") {
      // DEV reuse phases: only existing main-image crops; no new source artwork.
      const reusePoints = (Array.isArray(effect.talismans) ? effect.talismans : []).filter(t => t && t.exploded).map(t => ({ x: Number.isFinite(t.x) ? t.x : x, y: Number.isFinite(t.y) ? t.y : y, r: effect.landRadius || 62 }));
      for (const pt of reusePoints) {
        if (ground) {
          fusionBindUpright(c, pt.x, pt.y, () => {
            drawFusionBindImage(c, ground, {
              kind, phase: "ground", x: pt.x, y: pt.y, width: pt.r * 1.8,
              alpha: env * 0.70, centerX: true, anchorY: 0.5
            });
          });
        }
        if (hit && phase !== "warn") {
          fusionBindUpright(c, pt.x, pt.y, () => {
            drawFusionBindImage(c, hit, {
              kind, phase: "hit", x: pt.x, y: pt.y, width: pt.r * 1.4,
              alpha: env * 0.9, centerX: true, anchorY: 0.5
            });
          });
        }
      }

      if (main) {
        fusionBindUpright(c, x, y, () => {
          drawFusionBindImage(c, main, {
            kind, phase: "main", x, y, width: radius * 1.2, alpha: env * 0.9, centerX: true, anchorY: 0.5
          });
        });
        const talismans = Array.isArray(effect.talismans) ? effect.talismans : [];
        for (const t of talismans) {
          if (!t || !t.exploded) continue;
          const tx = Number.isFinite(t.x) ? t.x : x;
          const ty = Number.isFinite(t.y) ? t.y : y;
          const land = Number.isFinite(effect.landRadius) ? effect.landRadius : 62;
          fusionBindUpright(c, tx, ty, () => {
            drawFusionBindImage(c, main, {
              kind, phase: "main", x: tx, y: ty, width: land * 2.2, alpha: env * 0.85, centerX: true, anchorY: 0.5
            });
          });
        }
      }
      drawIcon(x - 96, y - 104, env);
      return true;
    }

    // ---- #8 雷陣封界：明亮印紋作主圖，落雷單獨用現有 thunder 真圖。
    // 早期 A/B 值 0.25~0.48 在場景過於模糊，預設改為高對比；legacy 仍可用網址切回。
    if (kind === "fusion_thundercircle") {
      const fieldW = radius * 1.50;

      // 判定可視性強度選項 (全域變數或 URL 參數)：
      // 預設為 Option A (0.48)；支援 Option B (0.58) 與 Baseline (0.25)
      let tcMode = "A";
      if (typeof window !== "undefined") {
        if (window.__thundercircleVisibilityOption === "B" || window.__thundercircleVisibilityOption === "high") {
          tcMode = "B";
        } else if (window.__thundercircleVisibilityOption === "baseline" || window.__thundercircleVisibilityOption === "0.25") {
          tcMode = "baseline";
        } else if (typeof URLSearchParams !== "undefined" && window.location && window.location.search) {
          try {
            const sp = new URLSearchParams(window.location.search);
            const tcParam = sp.get("tc_opt") || sp.get("thundercircle_alpha");
            if (tcParam === "B" || tcParam === "high" || tcParam === "0.58") tcMode = "B";
            else if (tcParam === "baseline" || tcParam === "0.25") tcMode = "baseline";
          } catch {}
        }
      }

      if (ground) {
        const groundAlpha = tcMode === "B"
          ? (phase === "active" ? Math.min(env * 0.55, 0.24)
            : phase === "warn" ? Math.min(env * 0.18, 0.12)
            : Math.min(env * 0.15, 0.08))
          : tcMode === "baseline"
            ? (phase === "active" ? Math.min(env * 0.45, 0.12)
              : phase === "warn" ? Math.min(env * 0.16, 0.08)
              : Math.min(env * 0.12, 0.06))
            : (phase === "active" ? Math.min(env * 0.46, 0.36)
              : phase === "warn" ? Math.min(env * 0.38, 0.26)
              : Math.min(env * 0.42, 0.30));

        fusionBindUpright(c, x, y, () => {
          drawFusionBindImage(c, ground, {
            kind, phase: "ground", x, y, width: phase === "warn" ? radius * 1.05 : fieldW,
            alpha: groundAlpha, centerX: true, anchorY: 0.5
          });
        });
      }
      if (main) {
        const sealAlpha = tcMode === "B"
          ? (phase === "active" ? Math.min(env * 0.95, 0.58)
            : phase === "warn" ? Math.min(env * 0.24, 0.18)
            : Math.min(env * 0.30, 0.22))
          : tcMode === "baseline"
            ? (phase === "active" ? Math.min(env * 0.95, 0.25)
              : phase === "warn" ? Math.min(env * 0.18, 0.10)
              : Math.min(env * 0.25, 0.12))
            : (phase === "active" ? Math.min(env * 0.96, 0.88)
              : phase === "warn" ? Math.min(env * 0.90, 0.56)
              : Math.min(env * 0.90, 0.77));

        fusionBindUpright(c, x, y, () => {
          drawFusionBindImage(c, main, {
            kind, phase: "main", x, y, width: phase === "warn" ? radius * 1.50 : radius * 1.80,
            alpha: sealAlpha, filter: "brightness(1.55) saturate(1.35)", composite: "screen", centerX: true, anchorY: 0.5
          });
        });
      }
      if (hit && phase === "active" && Array.isArray(effect.strikes)) {
        for (const s of effect.strikes) {
          if (!s || s.triggered !== true || !Number.isFinite(s.x) || !Number.isFinite(s.y)) continue;
          const age = -Number(s.delay);
          if (!(age >= 0 && age <= 0.28)) continue;
          const bolt = Math.min(0.35, (1 - age / 0.28) * 0.35);
          const sr = Number.isFinite(s.radius) ? s.radius : 90;
          fusionBindUpright(c, s.x, s.y, () => {
            drawFusionBindImage(c, hit, {
              kind, phase: "hit", x: s.x, y: s.y, width: sr * 1.6,
              alpha: bolt, centerX: true, anchorY: 0.5
            });
          });
        }
      }
      // 命中點用既有天狐雷圖；此圖的保護機制不依賴候選 hit 是否獨立出圖。
      const strikeImg = window.thunderRasterArt?.("strike") || window.skillVfxArt?.("thunder", 3);
      if (strikeImg?.naturalWidth && Array.isArray(effect.strikes)) {
        for (const strike of effect.strikes) {
          if (!strike.triggered || !Number.isFinite(strike.x) || !Number.isFinite(strike.y)) continue;
          const age = -Number(strike.delay);
          if (age < 0 || age > 0.34) continue;
          const w = 132, h = w * strikeImg.naturalHeight / strikeImg.naturalWidth;
          fusionBindUpright(c, strike.x, strike.y, () => {
            c.save();
            c.globalAlpha *= Math.max(0, 1 - age / 0.34);
            c.filter = "brightness(1.35) saturate(1.2)";
            c.drawImage(strikeImg, strike.x - w / 2, strike.y - h * 0.82, w, h);
            c.restore();
          });
        }
      }
      drawIcon(x - 96, y - 104, env);
      return true;
    }

    // ---- #9 退魔封陣：符爆主體 + 落點封陣 + 地面封陣 ----
    if (kind === "fusion_exorcistseal") {
      if (ground) {
        fusionBindUpright(c, x, y, () => {
          drawFusionBindImage(c, ground, {
            kind, phase: "ground", x, y, width: radius * 1.9, alpha: env * 0.8, centerX: true, anchorY: 0.5
          });
        });
      }
      if (hit) {
        const flash = pulseFlash(effect.pulseInterval);
        const a = flash > 0 ? flash : env * 0.6;
        fusionBindUpright(c, x, y, () => {
          drawFusionBindImage(c, hit, {
            kind, phase: "hit", x, y, width: radius * 2.0, alpha: a * 0.95, centerX: true, anchorY: 0.5
          });
        });
      }
      if (main) {
        fusionBindUpright(c, x, y, () => {
          drawFusionBindImage(c, main, {
            kind, phase: "main", x, y, width: radius * 1.4, alpha: env * 0.9, centerX: true, anchorY: 0.5
          });
        });
      }
      drawIcon(x - 96, y - 104, env);
      return true;
    }

    // ---- #10 雷符神罰：單一主爆炸 + 既有雷擊圖逐敵 ----
    if (kind === "fusion_thundertalisman") {
      const burnAge = Number.isFinite(effect.burnAge) ? effect.burnAge : 0;
      const strikeRadius = Number.isFinite(effect.strikeRadius) ? effect.strikeRadius : 70;
      const mainExplosionDuration = 0.30;
      const explosionAge = burnAge - (effect.hitEvents?.[0]?.at ?? effect.firstHitAt ?? 0.36);

      // Main explosion: one controlled burst at center (x, y)
      // 0.15-0.25s: scale overshoot -> subtle jitter -> fade out
      if (main && phase !== "warn" && explosionAge >= 0 && explosionAge <= mainExplosionDuration) {
        const t = explosionAge / mainExplosionDuration;
        let scale = 1;
        let alpha = 1;
        let jitterX = 0;
        let jitterY = 0;
        if (t < 0.5) {
          const u = t / 0.5;
          scale = 0.3 + 1.2 * u * u * (3 - 2 * u);
          alpha = 0.9 * (1 - u * 0.3);
        } else {
          const u = (t - 0.5) / 0.5;
          scale = 1.5 - 0.5 * u;
          alpha = 0.6 * (1 - u);
          const jitterAmount = 4 * (1 - u);
          jitterX = (Math.sin(burnAge * 60) * jitterAmount);
          jitterY = (Math.cos(burnAge * 47) * jitterAmount);
        }
        fusionBindUpright(c, x + jitterX, y + jitterY, () => {
          drawFusionBindImage(c, main, {
            kind, phase: "main", x: x + jitterX, y: y + jitterY,
            width: radius * 1.2 * scale, alpha: env * alpha, centerX: true, anchorY: 0.5
          });
        });
      }

      // Per-hit secondary lightning using existing thunder_strike image
      if (phase !== "warn") {
        const thunderImg = (typeof window !== "undefined" && window.thunderRasterArt)
          ? window.thunderRasterArt("strike")
          : (typeof window !== "undefined" ? window.ART?.thunder_raster_strike : null);
        if (thunderImg && thunderImg.naturalWidth) {
          const events = Array.isArray(effect.hitEvents) ? effect.hitEvents : [];
          for (const t of events) {
            if (!t || !Number.isFinite(t.at)) continue;
            const tx = Number.isFinite(t.x) ? t.x : x;
            const ty = Number.isFinite(t.y) ? t.y : y;
            const hitAge = burnAge - t.at;
            if (hitAge < 0 || hitAge > 0.25) continue;
            const hitAlpha = Math.max(0, 1 - hitAge / 0.25);
            fusionBindUpright(c, tx, ty, () => {
              c.save();
              c.globalAlpha = env * hitAlpha * 0.85;
              const w = strikeRadius * 1.4;
              const h = w * (thunderImg.naturalHeight / thunderImg.naturalWidth);
              c.drawImage(thunderImg, tx - w / 2, ty - h / 2, w, h);
              c.restore();
            });
          }
        }
      }

      drawIcon(x - 96, y - 104, env);
      return true;
    }

    return false;
    };

    const painted = paintKind();
    if (!painted) return false;

    // 詳細載入狀態可在 console 查 window.getFusionArtBindReport()；戰鬥畫布不放診斷字。
    return true;
  }

  // =========================================================================
  // F0/F1-A 合技渲染原型：墨焰斬 (fusion_inkblade) 與雷紋陣 (fusion_thundercircle)
  // 共享入口：RENDERER.drawFusionFx(targetCtx, effect, elapsed)
  // Payload 契約：{ kind, phase: 'warn'|'active'|'fade', x, y, angle, radius, progress, seed, ... }
  // =========================================================================
  function drawFusionInkblade(c, x, y, angle, radius, spread, phase, progress, seed, burnDuration, burnAge, is2D, tilt, motion, elapsed) {
    c.save();

    // M2-FUSION-ART-BIND-R1：bind 模式下真圖 ground phase 取代這段程序焦痕。
    const bindOwnsGround = fusionBindEnabled("fusion_inkblade") && !!fusionBindArt("fusion_inkblade", "main");

    // 1. 地面焦墨與狐火裂隙 (Ground Scorch Layer - 2.5D tilt 扁平投影)
    // warn 階段不畫地面焦痕；active 隨進度刻印；fade 隨 burnAge / progress 淡出
    if (!bindOwnsGround && (phase === "active" || phase === "fade")) {
      const scorchProgress = phase === "active" ? Math.min(1, progress * 1.8) : Math.max(0, 1 - progress);
      const scorchDecay = Math.max(0, 1 - (burnAge / (burnDuration || 0.8)));
      const scorchAlpha = scorchProgress * scorchDecay;

      if (scorchAlpha > 0.01) {
        c.save();
        c.translate(x, y);
        if (!is2D) {
          c.scale(1, tilt); // 2.5D 地面透視扁平化
        }
        c.rotate(angle);

        const halfSpread = spread * 0.5;
        const groundR = radius * 0.92;

        // 1-A. 和紙焦墨染底 (Charcoal Sumi Stain)
        c.fillStyle = `rgba(14, 10, 18, ${0.42 * scorchAlpha})`;
        c.beginPath();
        c.moveTo(0, 0);
        c.arc(0, 0, groundR, -halfSpread, halfSpread);
        c.closePath();
        c.fill();

        // 1-B. 地表粗墨撕裂放射紋 (Radiating Sumi Fissures)
        const crackCount = 7;
        c.lineCap = "round";
        for (let i = 0; i < crackCount; i++) {
          const t = (i / (crackCount - 1)) * 2 - 1; // -1 to 1
          const crackAng = t * halfSpread * 0.92;
          const crackLen = groundR * (0.65 + 0.35 * Math.abs(Math.sin(seed * 3.7 + i * 1.9)));
          const midWiggle = (Math.sin(seed * 7.1 + i * 2.3) * 12);

          // 墨痕深溝
          c.strokeStyle = `rgba(22, 14, 26, ${0.78 * scorchAlpha})`;
          c.lineWidth = 3.6;
          c.beginPath();
          c.moveTo(0, 0);
          const midX = Math.cos(crackAng) * crackLen * 0.5 - Math.sin(crackAng) * midWiggle;
          const midY = Math.sin(crackAng) * crackLen * 0.5 + Math.cos(crackAng) * midWiggle;
          const endX = Math.cos(crackAng) * crackLen;
          const endY = Math.sin(crackAng) * crackLen;
          c.quadraticCurveTo(midX, midY, endX, endY);
          c.stroke();

          // 1-C. 焦縫內嵌狐火微溫 (Inner Foxfire Glowing Crevice)
          c.strokeStyle = `rgba(255, 95, 20, ${0.85 * scorchAlpha})`;
          c.lineWidth = 1.8;
          c.beginPath();
          c.moveTo(0, 0);
          c.quadraticCurveTo(midX, midY, endX * 0.85, endY * 0.85);
          c.stroke();

          // 熾熱白金節點 (Hot Ember Nodes)
          c.fillStyle = `rgba(255, 235, 160, ${0.92 * scorchAlpha})`;
          c.beginPath();
          c.arc(midX * 0.7, midY * 0.7, 2.0, 0, 6.283);
          c.fill();
        }

        // 1-D. 弧外緣焦墨毛邊 (Jagged outer rim)
        c.strokeStyle = `rgba(18, 12, 22, ${0.55 * scorchAlpha})`;
        c.lineWidth = 2.4;
        c.setLineDash([12, 8]);
        c.beginPath();
        c.arc(0, 0, groundR * 0.96, -halfSpread * 0.98, halfSpread * 0.98);
        c.stroke();
        c.setLineDash([]);

        c.restore();
      }
    }

    // 2. 拔刀大型扇形破空墨焰斬 (Airborne Slashing Blade - Upright)
    const paintBlade = () => {
      c.save();
      c.translate(x, y);

      if (phase === "warn") {
        // 蓄勢前搖 (Telegraph & Ink Gather)
        const warnAlpha = 0.35 + 0.35 * Math.sin(elapsed * 12);
        const halfSpread = spread * 0.5;

        // 預警扇面虛線
        c.strokeStyle = `rgba(255, 75, 30, ${warnAlpha * 0.75})`;
        c.lineWidth = 2.0;
        c.setLineDash([8, 6]);
        c.beginPath();
        c.arc(0, 0, radius, angle - halfSpread, angle + halfSpread);
        c.stroke();
        c.setLineDash([]);

        // 刀心向內收束墨流 (Inward gathering ink trails)
        c.strokeStyle = `rgba(16, 12, 22, ${warnAlpha * 0.85})`;
        c.lineWidth = 2.5;
        for (let i = 0; i < 4; i++) {
          const a = angle - halfSpread + (i / 3) * spread;
          const gatherR = radius * (0.4 + 0.5 * ((1 - progress + i * 0.25) % 1));
          c.beginPath();
          c.moveTo(Math.cos(a) * gatherR, Math.sin(a) * gatherR);
          c.lineTo(Math.cos(a) * (gatherR * 0.6), Math.sin(a) * (gatherR * 0.6));
          c.stroke();
        }

        // 刀柄聚集狐火星子
        c.fillStyle = `rgba(255, 180, 60, ${warnAlpha * 0.9})`;
        c.beginPath();
        c.arc(0, 0, 4.5, 0, 6.283);
        c.fill();
        c.restore();
        return;
      }

      // active & fade
      const bladeAlpha = phase === "active"
        ? Math.min(1, Math.sin(progress * Math.PI * 0.85) * 1.4)
        : Math.max(0, (1 - progress) * 0.6);

      // M2-FUSION-ART-BIND-R1：bind 模式下主體刀光改由真圖 main/hit phase 畫
      // （真圖層已先畫，legacy 這段只保留 warn 預警扇與提示，不再重疊程序刀弧）。
      if (bindOwnsGround) {
        c.restore();
        return;
      }

      if (bladeAlpha > 0.01) {
        c.rotate(angle);
        const halfSpread = spread * 0.5;
        const curSpread = phase === "active" ? halfSpread * Math.min(1, 0.4 + progress * 0.9) : halfSpread;
        const startA = -curSpread;
        const endA = curSpread;

        const candidateMode = typeof window !== "undefined" && typeof window.getFusionArtMode === "function"
          ? window.getFusionArtMode()
          : "legacy";
        const artStatus = typeof window !== "undefined" && window.FUSION_ART_STATUS
          ? (window.FUSION_ART_STATUS[candidateMode] || "legacy")
          : "legacy";
        const candidateImg = typeof window !== "undefined" && window.FUSION_ART
          ? window.FUSION_ART[candidateMode]
          : null;
        const isArtReady = candidateMode !== "legacy" && artStatus === "ready" && candidateImg && candidateImg.naturalWidth > 0;

        // ===================================================================
        // F1-A-ORIENTATION: 來源圖方位特徵與局部水平鏡像規格表
        // 來源圖構圖方位特徵 (Source Native Orientation Analysis):
        // - banana (Nano main_v01.png / banana_inkblade_alpha_candidate_v01.webp):
        //   原生 C 形凹開口朝向圖片 +X (右)，凸面銳利弧刃在圖片 -X (左)。
        //   翻轉理由 (Flip Rationale): 局部攻擊座標系 (+X 為 forward 迎向敵方，-X 為持刀玩家核心)。
        //   未翻轉時凸刃反而朝向玩家、凹口朝向敵人，方向顛倒；
        //   必須在局部攻擊座標內執行 X 水平翻轉 (translate(targetW, 0) -> scale(-1, 1))，
        //   使凸面刀刃朝向前鋒 (+forward/敵方)，凹缺口與拖尾墨跡貼向玩家核心 (0)。
        // - gpt (GPT gpt_inkblade_original_v01.png / gpt_inkblade_alpha_candidate_v01.webp):
        //   原生 C 形凹開口同樣朝向圖片 +X (右)，凸面刀芒在圖片 -X (左)。
        //   翻轉理由 (Flip Rationale): 未來去背 Gate 解鎖 ready 後，依相同原圖構圖邏輯鏡像，
        //   凸刃朝敵迎擊。目前 usable=false 門禁維持，僅供規格對齊與受控 reference 測試。
        // ===================================================================
        const CANDIDATE_ORIENTATION_SPEC = Object.freeze({
          banana: Object.freeze({
            sourceFile: "art/fusion/candidates/fusion_inkblade/banana_inkblade_alpha_candidate_v01.webp",
            nativeOpening: "right",
            flipX: true,
            rationale: "C-curve opening faces +X (right); flipX aligns convex blade outward towards enemy (+forward)"
          }),
          gpt: Object.freeze({
            sourceFile: "art/fusion/candidates/fusion_inkblade/gpt_inkblade_alpha_candidate_v01.webp",
            nativeOpening: "right",
            flipX: true,
            rationale: "C-curve opening faces +X (right); flipX aligns convex blade outward towards enemy (+forward)"
          })
        });

        if (isArtReady) {
          // ===================================================================
          // F1-A-ART-COMPARE: 候選圖檔已就緒 (Candidate Image Ready)
          // 繪製主體圖檔，移除會遮蔽主體之粗黑大幾何扇形 (2-A) 與厚重炎芯 (2-C)
          // 保留少量墨滴與狐火星芒 (2-E) 作為和風木刻版畫層次輔助
          // ===================================================================
          c.save();
          c.globalAlpha = bladeAlpha;
          const imgAspect = (candidateImg.naturalWidth && candidateImg.naturalHeight)
            ? (candidateImg.naturalWidth / candidateImg.naturalHeight)
            : 1.5;
          const targetW = radius;
          const targetH = targetW / imgAspect;
          const dy = -targetH * 0.5;

          const orient = CANDIDATE_ORIENTATION_SPEC[candidateMode];
          if (orient && orient.flipX) {
            // 局部水平鏡像：在攻擊朝向 (+X) 空間內翻轉，使凸刃迎敵 (+X)，凹口朝持刀玩家 (0)
            // 座標占用維持 [0, targetW] (不超過 radius)，不更動全域世界座標
            c.translate(targetW, 0);
            c.scale(-1, 1);
            c.drawImage(candidateImg, 0, dy, targetW, targetH);
          } else {
            c.drawImage(candidateImg, 0, dy, targetW, targetH);
          }
          c.restore();

          // 2-E. 飛散墨滴與狐火星芒 (少量粒子輔助)
          const sparkCount = 8;
          for (let k = 0; k < sparkCount; k++) {
            const kt = (k / sparkCount);
            const sang = startA + kt * (endA - startA);
            const scatter = (Math.sin(seed * 5.7 + k * 3.9) * 18);
            const distProgress = (phase === "active" ? progress : 1.0) * 24;
            const sr = radius + scatter + distProgress;
            const sx = Math.cos(sang) * sr;
            const sy = Math.sin(sang) * sr;
            if (k % 2 === 0) {
              c.fillStyle = `rgba(12, 8, 16, ${bladeAlpha * 0.85})`;
              c.beginPath();
              c.arc(sx, sy, 2.0, 0, 6.283);
              c.fill();
            } else {
              c.fillStyle = "#ff5522";
              c.beginPath();
              c.arc(sx, sy, 2.4, 0, 6.283);
              c.fill();
            }
          }

          // 候選狀態標記 (ART_CANDIDATE，清楚標註非正式 ART_PASS)
          c.save();
          c.font = "11px sans-serif";
          c.fillStyle = `rgba(255, 215, 0, ${bladeAlpha * 0.85})`;
          c.textAlign = "center";
          c.fillText(`[FUSION ART: ${candidateMode} (loaded)]`, radius * 0.5, -targetH * 0.5 - 6);
          c.restore();

        } else {
          // ===================================================================
          // 安全 Legacy 回落：完整程序浮世繪木版濃墨大外緣 (2-A ~ 2-E)
          // ===================================================================
          const steps = 18;
          const maxThick = 24 * (phase === "active" ? (0.7 + 0.3 * Math.sin(progress * Math.PI)) : (1 - progress * 0.5));

          // 2-A. 浮世繪木版濃墨大外緣 (Outer Sumi Calligraphy Body)
          c.beginPath();
          for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const a = startA + t * (endA - startA);
            const bristle = motion ? Math.sin(seed * 4.1 + i * 2.8) * 4.5 : 0;
            const th = Math.sin(t * Math.PI) * maxThick;
            const r = radius + th * 0.55 + bristle;
            const px = Math.cos(a) * r, py = Math.sin(a) * r;
            if (i === 0) c.moveTo(px, py);
            else c.lineTo(px, py);
          }
          for (let i = steps; i >= 0; i--) {
            const t = i / steps;
            const a = startA + t * (endA - startA);
            const th = Math.sin(t * Math.PI) * maxThick;
            const r = radius - th * 0.45;
            const px = Math.cos(a) * r, py = Math.sin(a) * r;
            c.lineTo(px, py);
          }
          c.closePath();
          c.fillStyle = `rgba(10, 8, 14, ${bladeAlpha * 0.95})`;
          c.fill();

          // 2-B. 飛白狼毫細線 (Calligraphic Flying White / Feathery Strokes)
          c.strokeStyle = `rgba(24, 18, 30, ${bladeAlpha * 0.85})`;
          c.lineWidth = 1.6;
          for (let f = 1; f <= 2; f++) {
            c.beginPath();
            for (let i = 0; i <= steps; i++) {
              const t = i / steps;
              const a = startA + t * (endA - startA);
              const r = radius + Math.sin(t * Math.PI) * (maxThick * (0.2 + f * 0.18));
              const px = Math.cos(a) * r, py = Math.sin(a) * r;
              if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
            }
            c.stroke();
          }

          // 2-C. 狐火烈焰炎芯 (Blazing Foxfire Flaming Core)
          c.strokeStyle = `rgba(255, 60, 20, ${bladeAlpha * 0.95})`;
          c.lineWidth = maxThick * 0.45;
          c.lineCap = "round";
          c.beginPath();
          c.arc(0, 0, radius, startA + 0.08, endA - 0.08);
          c.stroke();

          // 內層高熱金光 (Golden Hot Core)
          c.strokeStyle = `rgba(255, 190, 50, ${bladeAlpha * 0.92})`;
          c.lineWidth = maxThick * 0.22;
          c.beginPath();
          c.arc(0, 0, radius, startA + 0.14, endA - 0.14);
          c.stroke();

          // 鋒刃極限白熱光芒 (Razor Sharp White Core Line)
          c.strokeStyle = `rgba(255, 255, 240, ${bladeAlpha * 0.98})`;
          c.lineWidth = 2.4;
          c.beginPath();
          c.arc(0, 0, radius, startA + 0.20, endA - 0.20);
          c.stroke();

          // 2-D. 逆向燃燒妖火齒羽 (Flame Tendrils / Barbs)
          const barbCount = 8;
          for (let b = 1; b < barbCount; b++) {
            const t = b / barbCount;
            const a = startA + t * (endA - startA);
            const barbLen = 16 + (Math.sin(seed * 3.3 + b * 2.1) * 7);
            const isFlame = b % 2 === 0;

            c.strokeStyle = isFlame
              ? `rgba(255, 140, 30, ${bladeAlpha * 0.9})`
              : `rgba(12, 10, 16, ${bladeAlpha * 0.85})`;
            c.lineWidth = isFlame ? 2.2 : 3.0;

            const bx0 = Math.cos(a) * radius;
            const by0 = Math.sin(a) * radius;
            const tangA = a - Math.PI * 0.55;
            const bx1 = bx0 + Math.cos(tangA) * barbLen;
            const by1 = by0 + Math.sin(tangA) * barbLen;

            c.beginPath();
            c.moveTo(bx0, by0);
            c.lineTo(bx1, by1);
            c.stroke();
          }

          // 2-E. 飛散墨滴與狐火星芒 (Ejected Ink Drops & Foxfire Embers)
          const sparkCount = 14;
          for (let k = 0; k < sparkCount; k++) {
            const kt = (k / sparkCount);
            const sang = startA + kt * (endA - startA);
            const scatter = (Math.sin(seed * 5.7 + k * 3.9) * 22);
            const distProgress = (phase === "active" ? progress : 1.0) * 28;
            const sr = radius + scatter + distProgress;
            const sx = Math.cos(sang) * sr;
            const sy = Math.sin(sang) * sr;
            const isInk = k % 2 === 0;

            if (isInk) {
              c.fillStyle = `rgba(12, 8, 16, ${bladeAlpha * 0.9})`;
              c.beginPath();
              c.arc(sx, sy, 2.2, 0, 6.283);
              c.fill();
            } else {
              c.fillStyle = k % 4 === 1 ? "#ffe082" : "#ff5522";
              c.beginPath();
              c.arc(sx, sy, 2.8, 0, 6.283);
              c.fill();
            }
          }

          // 候選模式無圖時，清楚標記原因與安全回落 (如 GPT missing 或 Banana waiting alpha)
          if (candidateMode !== "legacy") {
            c.save();
            c.font = "11px sans-serif";
            c.fillStyle = `rgba(255, 100, 100, ${bladeAlpha * 0.9})`;
            c.textAlign = "center";
            const reasonTag = candidateMode === "gpt"
              ? (artStatus === "waiting_alpha" ? "GPT waiting alpha" : (artStatus === "missing" ? "GPT missing" : `GPT ${artStatus}`))
              : (artStatus === "waiting_alpha" ? "banana waiting alpha" : (artStatus === "missing" ? "banana missing" : `${candidateMode} ${artStatus}`));
            c.fillText(`[FUSION ART: ${reasonTag} -> fallback legacy]`, radius * 0.6, -maxThick - 12);
            c.restore();
          }
        }
      }
      c.restore();
    };

    const viewport = typeof window !== "undefined" ? window.VIEWPORT : null;
    if (!is2D && viewport?.upright) {
      viewport.upright(c, x, y, paintBlade);
    } else {
      paintBlade();
    }

    c.restore();
    return true;
  }

  function drawFusionThundercircle(c, x, y, radius, phase, progress, seed, is2D, tilt, motion, elapsed) {
    c.save();
    c.translate(x, y);
    if (!is2D) {
      c.scale(1, tilt); // 地面雷陣扁平透視
    }

    const r = radius || 230;
    const rotSpeed = motion ? elapsed * 1.5 : 0;
    const alpha = phase === "warn"
      ? (0.4 + 0.3 * Math.sin(elapsed * 10))
      : phase === "active"
      ? Math.min(1, Math.sin(progress * Math.PI) * 1.2)
      : Math.max(0, 1 - progress);

    // M2-FUSION-ART-BIND-R1：bind 模式用真圖陣域取代程序雷紋環，
    // 但保留 active 的放射雷芒（機制指示：脈衝落雷）。
    const bindOwnsMain = fusionBindEnabled();

    // 1. 外環雷紋結界圈 (Outer Thunder Trigram Seal Ring)
    if (!bindOwnsMain) {
      c.strokeStyle = phase === "warn"
        ? `rgba(255, 200, 80, ${alpha * 0.65})`
        : `rgba(140, 230, 255, ${alpha * 0.92})`;
      c.lineWidth = 3.2;
      c.beginPath();
      c.arc(0, 0, r, 0, 6.283);
      c.stroke();

      // 2. 8 芒雷紋刻度 (8 Trigram / Tomoe Ticks)
      c.save();
      c.rotate(rotSpeed + seed);
      c.lineWidth = 2.4;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const x0 = Math.cos(a) * (r - 16);
        const y0 = Math.sin(a) * (r - 16);
        const x1 = Math.cos(a) * (r + 8);
        const y1 = Math.sin(a) * (r + 8);
        c.beginPath();
        c.moveTo(x0, y0);
        c.lineTo(x1, y1);
        c.stroke();
      }
      c.restore();
    }

    // 3. 內圈落雷中心與脈衝。綁定真圖時不畫這層，避免幾何圓持續蓋住玩家。
    if (phase === "active" && !bindOwnsMain) {
      c.fillStyle = `rgba(180, 240, 255, ${alpha * 0.35})`;
      c.beginPath();
      c.arc(0, 0, r * 0.45 * progress, 0, 6.283);
      c.fill();

      // 放射雷芒 (Radiating Lightning Arcs)
      c.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.95})`;
      c.lineWidth = 2.0;
      for (let j = 0; j < 6; j++) {
        const ja = (j * Math.PI) / 3 + seed;
        const jlen = r * (0.3 + 0.6 * progress);
        const jmidX = Math.cos(ja) * jlen * 0.5 + (Math.sin(j * 4.7 + elapsed * 20) * 12);
        const jmidY = Math.sin(ja) * jlen * 0.5 + (Math.cos(j * 4.7 + elapsed * 20) * 12);
        c.beginPath();
        c.moveTo(0, 0);
        c.quadraticCurveTo(jmidX, jmidY, Math.cos(ja) * jlen, Math.sin(ja) * jlen);
        c.stroke();
      }
    }

    c.restore();
    return true;
  }

  // M2-FUSION #3: 雷狐居合 (katana + thunder)
  function drawFusionFoxiai(c, x, y, angle, radius, progress, seed, phase, is2D, tilt, motion, elapsed, targetX, targetY) {
    c.save();
    c.translate(x, y);

    const r = radius || 220;
    const finalAngle = (targetX !== null && targetY !== null)
      ? Math.atan2(targetY - y, targetX - x)
      : angle;
    c.rotate(finalAngle);

    // M2-FUSION-ART-BIND-R1：bind 模式改由真圖 phase 層負責（不再走 legacy 候選圖，
    // 也避免同一個檔案被兩條路徑重複請求）。
    const bindOwnsMain = fusionBindEnabled();
    const candidateImg = (!bindOwnsMain && typeof window !== "undefined")
      ? (window.FUSION_ART?.fusion_foxiai || (window.loadFusionKindArt ? window.loadFusionKindArt("fusion_foxiai") : null))
      : null;
    const isArtReady = !bindOwnsMain && !!(candidateImg && candidateImg.naturalWidth > 0);

    const alpha = phase === "warn"
      ? (0.35 + 0.35 * Math.sin(elapsed * 12))
      : phase === "active"
      ? Math.min(1, Math.sin(progress * Math.PI) * 1.3)
      : Math.max(0, 1 - progress);

    if (isArtReady) {
      c.save();
      c.globalAlpha = alpha;
      const imgAspect = candidateImg.naturalWidth / candidateImg.naturalHeight || 1.49;
      const targetW = r;
      const targetH = targetW / imgAspect;
      // Orientation: 來源凸鋒在西(左 x=93)、凹口開口及拖尾在東(右 x=1207)
      // 局部攻擊座標內翻轉：translate(targetW, 0) -> scale(-1, 1)
      // 確保凸鋒迎敵前向(+forward at targetW)、凹口前向投影小於凸鋒(接近角色核心 x=0)
      c.translate(targetW, 0);
      c.scale(-1, 1);
      c.drawImage(candidateImg, 0, -targetH * 0.5, targetW, targetH);
      c.restore();

      // 微量電弧火花粒子（保留主體真圖視覺）
      if (phase === "active") {
        for (let i = 0; i < 4; i++) {
          const px = r * (0.25 + i * 0.22);
          const py = Math.sin(seed * 3.3 + i * 2.1 + elapsed * 10) * 6;
          c.fillStyle = i % 2 === 0 ? "#80e5ff" : "#ffffff";
          c.beginPath();
          c.arc(px, py, 1.8, 0, 6.283);
          c.fill();
        }
      }

      c.save();
      c.font = "11px sans-serif";
      c.fillStyle = `rgba(180, 240, 255, ${alpha * 0.85})`;
      c.textAlign = "center";
      c.fillText("[FUSION ART: 雷狐居合 (loaded)]", targetW * 0.5, -targetH * 0.5 - 6);
      c.restore();
    } else if (!bindOwnsMain) {
      if (phase === "warn") {
        c.strokeStyle = `rgba(180, 220, 255, ${alpha * 0.65})`;
        c.lineWidth = 1.8;
        c.setLineDash([8, 6]);
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(r, 0);
        c.stroke();
        c.setLineDash([]);
      } else {
        c.strokeStyle = `rgba(220, 245, 255, ${alpha * 0.9})`;
        c.lineWidth = 2.4;
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(r * (phase === "active" ? Math.min(1, progress * 1.5) : 1), 0);
        c.stroke();

        for (let i = 0; i < 4; i++) {
          const px = r * (0.2 + i * 0.22);
          const py = Math.sin(seed * 3.3 + i * 2.1 + elapsed * 10) * 8;
          c.fillStyle = i % 2 === 0 ? "#80e5ff" : "#ffffff";
          c.beginPath();
          c.arc(px, py, 1.8, 0, 6.283);
          c.fill();
        }

        c.save();
        c.font = "11px sans-serif";
        c.fillStyle = `rgba(140, 200, 255, ${alpha * 0.85})`;
        c.textAlign = "center";
        c.restore();
      }
    }

    c.restore();
    return true;
  }

  // M2-FUSION #4: 退魔符刃 (katana + boom)
  function drawFusionExorcistblade(c, x, y, angle, radius, spread, progress, seed, phase, is2D, tilt, motion, elapsed) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);

    const r = radius || 200;
    const sp = spread || 1.8;
    // M2-FUSION-ART-BIND-R1：bind 模式改由真圖 phase 層負責。
    const bindOwnsMain = fusionBindEnabled();
    const candidateImg = (!bindOwnsMain && typeof window !== "undefined")
      ? (window.FUSION_ART?.fusion_exorcistblade || (window.loadFusionKindArt ? window.loadFusionKindArt("fusion_exorcistblade") : null))
      : null;
    const isArtReady = !bindOwnsMain && !!(candidateImg && candidateImg.naturalWidth > 0);

    const alpha = phase === "warn"
      ? (0.35 + 0.35 * Math.sin(elapsed * 12))
      : phase === "active"
      ? Math.min(1, Math.sin(progress * Math.PI) * 1.3)
      : Math.max(0, 1 - progress);

    if (isArtReady) {
      c.save();
      c.globalAlpha = alpha;
      const imgAspect = candidateImg.naturalWidth / candidateImg.naturalHeight || 1.49;
      const targetW = r;
      const targetH = targetW / imgAspect;
      // Orientation: 來源凸刃在西(左 x=148)、凹口刀柄及符火拖尾在東(右 x=1161)
      // 局部攻擊座標內翻轉：translate(targetW, 0) -> scale(-1, 1)
      // 確保凸鋒迎敵前向(+forward at targetW)、凹口前向投影小於凸鋒(接近角色核心 x=0)
      c.translate(targetW, 0);
      c.scale(-1, 1);
      c.drawImage(candidateImg, 0, -targetH * 0.5, targetW, targetH);
      c.restore();

      // 微量符文金火餘燼（保留主體真圖視覺）
      if (phase === "active") {
        const halfSp = sp * 0.5;
        for (let i = 0; i < 4; i++) {
          const a = -halfSp + (i / 3) * sp;
          const px = Math.cos(a) * r * 0.95;
          const py = Math.sin(a) * r * 0.95;
          c.fillStyle = i % 2 === 0 ? "#ffd54f" : "#ff7043";
          c.beginPath();
          c.arc(px, py, 2.0, 0, 6.283);
          c.fill();
        }
      }

      c.save();
      c.font = "11px sans-serif";
      c.fillStyle = `rgba(255, 220, 100, ${alpha * 0.85})`;
      c.textAlign = "center";
      c.fillText("[FUSION ART: 退魔符刃 (loaded)]", targetW * 0.5, -targetH * 0.5 - 6);
      c.restore();
    } else if (!bindOwnsMain) {
      const halfSp = sp * 0.5;
      if (phase === "warn") {
        c.strokeStyle = `rgba(255, 180, 50, ${alpha * 0.65})`;
        c.lineWidth = 1.8;
        c.setLineDash([8, 6]);
        c.beginPath();
        c.arc(0, 0, r, -halfSp, halfSp);
        c.stroke();
        c.setLineDash([]);
      } else {
        c.strokeStyle = `rgba(255, 230, 120, ${alpha * 0.9})`;
        c.lineWidth = 2.4;
        c.beginPath();
        c.arc(0, 0, r, -halfSp, halfSp);
        c.stroke();

        for (let i = 0; i < 4; i++) {
          const a = -halfSp + (i / 3) * sp;
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          c.fillStyle = i % 2 === 0 ? "#ffd54f" : "#ff7043";
          c.beginPath();
          c.arc(px, py, 2.2, 0, 6.283);
          c.fill();
        }

        c.save();
        c.font = "11px sans-serif";
        c.fillStyle = `rgba(255, 200, 80, ${alpha * 0.85})`;
        c.textAlign = "center";
        c.restore();
      }
    }

    c.restore();
    return true;
  }

  // M2-FUSION #5: 妖火結界 (fire + barrier)
  function drawFusionFoxfirebarrier(c, x, y, radius, progress, seed, phase, is2D, tilt, motion, elapsed) {
    c.save();
    c.translate(x, y);

    const r = radius || 180;
    // M2-FUSION-ART-BIND-R1：bind 模式改由真圖 phase 層負責。
    const bindOwnsMain = fusionBindEnabled();
    const candidateImg = (!bindOwnsMain && typeof window !== "undefined")
      ? (window.FUSION_ART?.fusion_foxfirebarrier || (window.loadFusionKindArt ? window.loadFusionKindArt("fusion_foxfirebarrier") : null))
      : null;
    const isArtReady = !bindOwnsMain && !!(candidateImg && candidateImg.naturalWidth > 0);

    const alpha = phase === "warn"
      ? (0.35 + 0.35 * Math.sin(elapsed * 10))
      : phase === "active"
      ? Math.min(1, Math.sin(progress * Math.PI) * 1.2)
      : Math.max(0, 1 - progress);

    if (isArtReady) {
      c.save();
      c.globalAlpha = alpha;
      // 地陣 2D / .60 不二次壓得過扁：素材已帶 2.5D 透視 (h/w ~0.67)
      // 在 2.5D tilt.60 下直接維持自然透視寬高，不額外 scale(1, tilt)；在純 2D 下維持均勻圓形
      const targetW = r * 2.0;
      const targetH = is2D ? (r * 2.0) : (targetW * (candidateImg.naturalHeight / candidateImg.naturalWidth || 0.67));
      c.drawImage(candidateImg, -targetW * 0.5, -targetH * 0.5, targetW, targetH);
      c.restore();

      // 環繞狐火微光粒子 (4 顆，不遮蔽主體)
      if (phase === "active") {
        const rot = motion ? elapsed * 1.8 : 0;
        const orbitRx = targetW * 0.48;
        const orbitRy = targetH * 0.48;
        for (let i = 0; i < 4; i++) {
          const a = rot + (i * Math.PI * 0.5);
          const fx = Math.cos(a) * orbitRx;
          const fy = Math.sin(a) * orbitRy;
          c.fillStyle = i % 2 === 0 ? "#ff5722" : "#ffb74d";
          c.beginPath();
          c.arc(fx, fy, 2.2, 0, 6.283);
          c.fill();
        }
      }

      c.save();
      c.font = "11px sans-serif";
      c.fillStyle = `rgba(255, 140, 80, ${alpha * 0.85})`;
      c.textAlign = "center";
      c.fillText("[FUSION ART: 妖火結界 (loaded)]", 0, -targetH * 0.5 - 8);
      c.restore();
    } else if (!bindOwnsMain) {
      if (!is2D) c.scale(1, tilt);
      c.strokeStyle = phase === "warn" ? `rgba(255, 120, 60, ${alpha * 0.6})` : `rgba(255, 90, 40, ${alpha * 0.85})`;
      c.lineWidth = 2.2;
      c.beginPath();
      c.arc(0, 0, r, 0, 6.283);
      c.stroke();

      const rot = motion ? elapsed * 1.8 : 0;
      for (let i = 0; i < 4; i++) {
        const a = rot + (i * Math.PI * 0.5);
        const fx = Math.cos(a) * r;
        const fy = Math.sin(a) * r;
        c.fillStyle = i % 2 === 0 ? "#ff5722" : "#ffb74d";
        c.beginPath();
        c.arc(fx, fy, 2.5, 0, 6.283);
        c.fill();
      }

      c.save();
      c.font = "11px sans-serif";
      c.fillStyle = `rgba(255, 120, 70, ${alpha * 0.85})`;
      c.textAlign = "center";
      c.restore();
    }

    c.restore();
    return true;
  }

  // M2-FUSION #9: 退魔封陣 (barrier + boom)
  function drawFusionExorcistseal(c, x, y, radius, progress, seed, phase, is2D, tilt, motion, elapsed, pulseIndex) {
    c.save();
    c.translate(x, y);

    const r = radius || 210;
    // M2-FUSION-ART-BIND-R1：bind 模式改由真圖 phase 層負責。
    const bindOwnsMain = fusionBindEnabled();
    const candidateImg = (!bindOwnsMain && typeof window !== "undefined")
      ? (window.FUSION_ART?.fusion_exorcistseal || (window.loadFusionKindArt ? window.loadFusionKindArt("fusion_exorcistseal") : null))
      : null;
    const isArtReady = !bindOwnsMain && !!(candidateImg && candidateImg.naturalWidth > 0);

    const alpha = phase === "warn"
      ? (0.35 + 0.35 * Math.sin(elapsed * 10))
      : phase === "active"
      ? Math.min(1, Math.sin(progress * Math.PI) * 1.2)
      : Math.max(0, 1 - progress);

    if (isArtReady) {
      c.save();
      c.globalAlpha = alpha;
      // 地陣 2D / .60 不二次壓得過扁：素材已帶 2.5D 透視 (h/w ~0.67)
      const targetW = r * 2.0;
      const targetH = is2D ? (r * 2.0) : (targetW * (candidateImg.naturalHeight / candidateImg.naturalWidth || 0.67));
      c.drawImage(candidateImg, -targetW * 0.5, -targetH * 0.5, targetW, targetH);
      c.restore();

      // 4 方位微光符文節點 + 震波脈衝 (不覆蓋主體)
      if (phase === "active") {
        const nodeRx = targetW * 0.47;
        const nodeRy = targetH * 0.47;
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI * 0.5) + seed;
          const nx = Math.cos(a) * nodeRx;
          const ny = Math.sin(a) * nodeRy;
          c.fillStyle = "#ffe082";
          c.beginPath();
          c.arc(nx, ny, 2.5, 0, 6.283);
          c.fill();
        }

        const pulseScale = ((progress * 1.2 + pulseIndex * 0.2) % 1.0);
        c.strokeStyle = `rgba(255, 240, 180, ${alpha * 0.45})`;
        c.lineWidth = 1.4;
        c.beginPath();
        if (typeof c.ellipse === "function") {
          c.ellipse(0, 0, targetW * 0.5 * pulseScale, targetH * 0.5 * pulseScale, 0, 0, 6.283);
        } else {
          c.arc(0, 0, r * pulseScale, 0, 6.283);
        }
        c.stroke();
      }

      c.save();
      c.font = "11px sans-serif";
      c.fillStyle = `rgba(255, 215, 0, ${alpha * 0.85})`;
      c.textAlign = "center";
      c.fillText("[FUSION ART: 退魔封陣 (loaded)]", 0, -targetH * 0.5 - 8);
      c.restore();
    } else if (!bindOwnsMain) {
      if (!is2D) c.scale(1, tilt);
      c.strokeStyle = phase === "warn" ? `rgba(255, 200, 50, ${alpha * 0.6})` : `rgba(255, 215, 0, ${alpha * 0.85})`;
      c.lineWidth = 2.2;
      c.beginPath();
      c.arc(0, 0, r, 0, 6.283);
      c.stroke();

      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI * 0.5) + seed;
        const nx = Math.cos(a) * r;
        const ny = Math.sin(a) * r;
        c.fillStyle = "#ffe082";
        c.beginPath();
        c.arc(nx, ny, 3.0, 0, 6.283);
        c.fill();
      }

      if (phase === "active") {
        const pulseR = r * ((progress * 1.2 + pulseIndex * 0.2) % 1.0);
        c.strokeStyle = `rgba(255, 240, 180, ${alpha * 0.5})`;
        c.lineWidth = 1.6;
        c.beginPath();
        c.arc(0, 0, pulseR, 0, 6.283);
        c.stroke();
      }

      c.save();
      c.font = "11px sans-serif";
      c.fillStyle = `rgba(255, 200, 60, ${alpha * 0.85})`;
      c.textAlign = "center";
      c.restore();
    }

    c.restore();
    return true;
  }

  // System-A 新增五組的技術占位 VFX（未接新美術；只用既有輔助線／粒子語言）
  // 不含程序幾何冒充正式藝術；標籤明示 WAITING_ART。
  function drawFusionSystemA(c, effect, is2D, tilt, motion, elapsed) {
    const kind = effect.kind;
    const x = Number.isFinite(effect.x) ? effect.x : 0;
    const y = Number.isFinite(effect.y) ? effect.y : 0;
    const phase = effect.phase || "active";
    const progress = Number.isFinite(effect.progress) ? Math.max(0, Math.min(1, effect.progress)) : 0;
    const seed = Number.isFinite(effect.seed) ? effect.seed : 0;
    const alpha = phase === "warn"
      ? 0.35 + 0.35 * Math.sin(elapsed * 10)
      : phase === "active"
        ? Math.min(1, Math.sin(progress * Math.PI) * 1.2)
        : Math.max(0, 1 - progress);

    c.save();
    c.translate(x, y);

    // M2-FUSION-ART-BIND-R1：bind 模式已接真圖 main phase；
    // 下列標籤改標示「main 已綁真圖、其餘 phase 仍待圖」，不冒稱已有正式美術。
    const bindOn = fusionBindEnabled();
    const bindNote = bindOn ? "main=真圖 / hit・ground・icon WAITING_ART" : "WAITING_ART";

    if (kind === "fusion_slashwheel") {
      const r = Number.isFinite(effect.currentRadius) ? effect.currentRadius : (effect.radius || 320);
      c.strokeStyle = `rgba(140, 230, 220, ${alpha * 0.9})`;
      c.lineWidth = 2.6;
      for (const band of (effect.bands || [])) {
        if (r < band.at - 2) continue;
        c.beginPath();
        c.arc(0, 0, band.at, 0, 6.283);
        c.stroke();
      }
      c.save();
      c.rotate((motion ? elapsed * 5 : 0) + seed);
      c.strokeStyle = `rgba(235, 255, 255, ${alpha * 0.55})`;
      c.lineWidth = 1.4;
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        c.beginPath();
        c.moveTo(Math.cos(a) * 40, Math.sin(a) * 40);
        c.lineTo(Math.cos(a) * Math.max(40, r), Math.sin(a) * Math.max(40, r));
        c.stroke();
      }
      c.restore();
      c.fillStyle = `rgba(255, 240, 180, ${alpha * 0.8})`;
      c.font = "11px sans-serif";
      c.textAlign = "center";
    }

    if (kind === "fusion_foxthunderlantern") {
      for (const ln of (effect.lanterns || [])) {
        const lx = (Number.isFinite(ln.x) ? ln.x : x) - x;
        const ly = (Number.isFinite(ln.y) ? ln.y : y) - y;
        c.strokeStyle = `rgba(255, 205, 90, ${alpha * 0.8})`;
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(lx, ly - 26);
        c.lineTo(lx, ly - 8);
        c.stroke();
        c.fillStyle = `rgba(255, 225, 130, ${alpha * (ln.struck ? 0.35 : 0.85)})`;
        c.beginPath();
        c.arc(lx, ly, ln.struck ? 5 : 8, 0, 6.283);
        c.fill();
        if (ln.struck) {
          c.strokeStyle = `rgba(150, 235, 255, ${alpha * 0.55})`;
          c.lineWidth = 1.4;
          c.beginPath();
          c.arc(lx, ly, effect.strikeRadius || 64, 0, 6.283);
          c.stroke();
        }
      }
      c.fillStyle = `rgba(255, 240, 180, ${alpha * 0.8})`;
      c.font = "11px sans-serif";
      c.textAlign = "center";
    }

    if (kind === "fusion_flamefestival") {
      for (const t of (effect.talismans || [])) {
        const tx = (Number.isFinite(t.x) ? t.x : x) - x;
        const ty = (Number.isFinite(t.y) ? t.y : y) - y;
        c.save();
        c.translate(tx, ty);
        c.rotate(Math.atan2(t.targetY - t.fromY, t.targetX - t.fromX) + Math.PI * 0.5);
        c.fillStyle = `rgba(255, 120, 60, ${alpha * (t.exploded ? 0.2 : 0.85)})`;
        c.fillRect(-4, -9, 8, 18);
        c.restore();
        if (t.exploded) {
          c.strokeStyle = `rgba(255, 150, 80, ${alpha * 0.65})`;
          c.lineWidth = 1.6;
          c.beginPath();
          c.arc(tx, ty, effect.landRadius || 62, 0, 6.283);
          c.stroke();
        }
      }
      for (const em of (effect.embers || [])) {
        if (em.ticksLeft <= 0) continue;
        const ex = (Number.isFinite(em.x) ? em.x : x) - x;
        const ey = (Number.isFinite(em.y) ? em.y : y) - y;
        c.fillStyle = `rgba(255, 110, 60, ${alpha * 0.35 * Math.max(0, em.ticksLeft / (effect.emberTicks || 2))})`;
        c.beginPath();
        c.arc(ex, ey, effect.emberRadius || 48, 0, 6.283);
        c.fill();
      }
      c.fillStyle = `rgba(255, 240, 180, ${alpha * 0.8})`;
      c.font = "11px sans-serif";
      c.textAlign = "center";
    }

    if (kind === "fusion_thundertalisman") {
      c.strokeStyle = `rgba(150, 225, 255, ${alpha * 0.85})`;
      c.lineWidth = 2;
      for (const arc of (effect.arcs || [])) {
        c.beginPath();
        c.moveTo(arc.x1 - x, arc.y1 - y);
        const mx = (arc.x1 + arc.x2) * 0.5 - x + Math.sin((arc.x1 + arc.y1) * 0.05) * 18;
        const my = (arc.y1 + arc.y2) * 0.5 - y + Math.cos((arc.x2 + arc.y2) * 0.05) * 18;
        c.quadraticCurveTo(mx, my, arc.x2 - x, arc.y2 - y);
        c.stroke();
      }
      for (const t of (effect.talismans || [])) {
        const tx = (Number.isFinite(t.x) ? t.x : x) - x;
        const ty = (Number.isFinite(t.y) ? t.y : y) - y;
        c.fillStyle = `rgba(120, 210, 255, ${alpha * (t.struck ? 0.18 : 0.8)})`;
        c.fillRect(tx - 4, ty - 10, 8, 20);
        if (t.struck) {
          c.strokeStyle = `rgba(190, 240, 255, ${alpha * 0.75})`;
          c.lineWidth = 1.6;
          c.beginPath();
          c.arc(tx, ty, effect.strikeRadius || 70, 0, 6.283);
          c.stroke();
        }
      }
      c.fillStyle = `rgba(200, 240, 255, ${alpha * 0.8})`;
      c.font = "11px sans-serif";
      c.textAlign = "center";
    }

    c.restore();
    return true;
  }

  // 既有核准靈陣 + 妖刀真圖重組；專用輪刃圖仍待重繪，不使用正視候選輪。
  function drawFusionSlashwheel(c, effect, motion, elapsed) {
    const base = window.barrierCoreArt?.(3);
    const blade = window.skillVfxArt?.("katana", 5);
    const progress = Math.max(0, Math.min(1, effect.progress || 0));
    const fade = effect.phase === "fade" ? Math.max(0, (1 - progress) / 0.2) : 1;
    const r = 142 * (0.72 + 0.28 * Math.min(1, progress * 5));
    c.save();
    c.translate(effect.x || 0, (effect.y || 0) + 20);
    // 呼叫端是地面投影，保留 tilt=.60，不以 upright 抵消成正面圓環。
    if (base?.naturalWidth) {
      c.save(); c.globalAlpha *= fade * 0.72;
      c.rotate(motion ? elapsed * 0.35 : 0);
      c.drawImage(base, -r, -r, r * 2, r * 2); c.restore();
    }
    if (blade?.naturalWidth) {
      c.save();
      c.beginPath(); c.arc(0, 0, r + 16, 0, Math.PI * 2);
      c.arc(0, 0, r - 15, 0, Math.PI * 2, true); c.clip("evenodd");
      for (let i = 0; i < 6; i++) {
        c.save(); c.rotate((motion ? elapsed * 8 : 0) + i * Math.PI / 3);
        c.globalAlpha *= fade * (0.76 + 0.12 * Math.sin(elapsed * 20 + i));
        c.drawImage(blade, -r - 14, -r - 14, (r + 14) * 2, (r + 14) * 2);
        c.restore();
      }
      c.restore();
    }
    c.restore();
    return true;
  }

  const SUPPORTED_FUSION_KINDS = new Set([
    "fusion_inkblade",
    "fusion_thundercircle",
    "fusion_foxiai",
    "fusion_exorcistblade",
    "fusion_foxfirebarrier",
    "fusion_exorcistseal",
    "fusion_slashwheel",
    "fusion_foxthunderlantern",
    "fusion_flamefestival",
    "fusion_thundertalisman"
  ]);
  function drawFusionFx(targetCtx, effect, elapsed = 0) {
    if (!effect || typeof effect !== "object") return false;
    const kind = effect.kind;
    if (!SUPPORTED_FUSION_KINDS.has(kind)) return false;

    const c = targetCtx || ctx;
    if (!c) return false;

    const viewport = window.VIEWPORT;
    const is2D = typeof viewport?.is2D === "function" ? viewport.is2D() : false;
    const tilt = tiltK();
    const motion = allowsMotion();

    const x = Number.isFinite(effect.x) ? effect.x : 0;
    const y = Number.isFinite(effect.y) ? effect.y : 0;
    const phase = effect.phase || "active";
    const progress = Number.isFinite(effect.progress) ? Math.max(0, Math.min(1, effect.progress)) : 0;
    const seed = Number.isFinite(effect.seed) ? effect.seed : 0;

    // M2-FUSION-ART-BIND-R1：真圖 phase 綁定層（僅嚴格 dev 門檻生效）。
    // 綁定層先畫真圖（ground → hit → main），下面的 legacy 程序幾何只留機制指示。
    if (kind === "fusion_slashwheel") return drawFusionSlashwheel(c, effect, motion, elapsed);
    // 任一 phase 真圖未就緒不影響其他 phase；不得再把 legacy 幾何整套疊回真圖上。
    if (drawFusionBindLayers(c, effect, is2D, tilt, motion, elapsed)) return true;

    if (kind === "fusion_inkblade") {
      const angle = Number.isFinite(effect.angle) ? effect.angle : 0;
      const radius = Number.isFinite(effect.radius) ? effect.radius : 195;
      const spread = Number.isFinite(effect.spread) ? effect.spread : 2.3;
      const burnDuration = Number.isFinite(effect.burnDuration) ? effect.burnDuration : 0.8;
      const burnAge = Number.isFinite(effect.burnAge) ? effect.burnAge : 0;
      return drawFusionInkblade(c, x, y, angle, radius, spread, phase, progress, seed, burnDuration, burnAge, is2D, tilt, motion, elapsed);
    }

    if (kind === "fusion_thundercircle") {
      const radius = Number.isFinite(effect.radius) ? effect.radius : 230;
      return drawFusionThundercircle(c, x, y, radius, phase, progress, seed, is2D, tilt, motion, elapsed);
    }

    if (kind === "fusion_foxiai") {
      const angle = Number.isFinite(effect.angle) ? effect.angle : 0;
      const radius = Number.isFinite(effect.radius) ? effect.radius : 220;
      const targetX = Number.isFinite(effect.targetX) ? effect.targetX : (Number.isFinite(effect.x2) ? effect.x2 : null);
      const targetY = Number.isFinite(effect.targetY) ? effect.targetY : (Number.isFinite(effect.y2) ? effect.y2 : null);
      return drawFusionFoxiai(c, x, y, angle, radius, progress, seed, phase, is2D, tilt, motion, elapsed, targetX, targetY);
    }

    if (kind === "fusion_exorcistblade") {
      const angle = Number.isFinite(effect.angle) ? effect.angle : 0;
      const radius = Number.isFinite(effect.radius) ? effect.radius : 200;
      const spread = Number.isFinite(effect.spread) ? effect.spread : 1.8;
      return drawFusionExorcistblade(c, x, y, angle, radius, spread, progress, seed, phase, is2D, tilt, motion, elapsed);
    }

    if (kind === "fusion_foxfirebarrier") {
      const radius = Number.isFinite(effect.radius) ? effect.radius : 180;
      return drawFusionFoxfirebarrier(c, x, y, radius, progress, seed, phase, is2D, tilt, motion, elapsed);
    }

    if (kind === "fusion_exorcistseal") {
      const radius = Number.isFinite(effect.radius) ? effect.radius : 210;
      const pulseIndex = Number.isFinite(effect.pulseIndex) ? effect.pulseIndex : 0;
      return drawFusionExorcistseal(c, x, y, radius, progress, seed, phase, is2D, tilt, motion, elapsed, pulseIndex);
    }

    if (kind === "fusion_slashwheel" || kind === "fusion_foxthunderlantern"
      || kind === "fusion_flamefestival" || kind === "fusion_thundertalisman") {
      return drawFusionSystemA(c, effect, is2D, tilt, motion, elapsed);
    }

    return false;
  }

  return {
    init, resize,
    W, H,
    WORLD_UNBOUNDED: true,
    getCam: () => ({ x: camX, y: camY }),
    setCam(x, y) { camX = x; camY = y; },
    getDpr: () => dpr,
    getCtx: () => ctx,
    withPresentationContext(target, paint) {
      const previous=ctx;
      ctx=target;
      try {return paint();} finally {ctx=previous;}
    },
    publishNightFloor,
    publishPortFloor,
    publishSakuraFloor,
    publishKyotoFloor,
    publishKyotoHouse,
    publishKyotoProp,
    kyotoLanternProp,
    publishSnowFloor,
    publishSnowHouse,
    publishSnowProp,
    snowLanternProp,
    publishFerryFloor,
    publishFerryHouse,
    publishFerryProp,
    ferryLanternProp,
    publishYomiFloor,
    publishYomiHouse,
    publishYomiProp,
    yomiLanternProp,
    publishBambooFloor,
    publishBambooHouse,
    publishBambooProp,
    bambooLanternProp,
    publishSakuraHouse,
    publishSakuraScenery,
    paintHouseSign,
    paintNightHouseSign,
    coversAnswerPads,portAnswerPads,portPropCoversAnswer,
    publishSpiritGems,
    spatialPlayerNeedsSheet: (dash,shield) => {
      if (dash || ghostTrails.length > 0 || shieldClock() < shieldCrackUntil) return true;
      if (!shield) return false;
      if (currentStageId() === "sakura-pass") return true;
      return (shieldClock() % 2000) < 340;
    },
    getCanvas: () => cv,
    triggerHitStop,
    triggerShake,
    clearShake,
    spawnDamageNumber,paintNumericDamage,
    triggerShieldHit,
    addSlashArc,
    updateEffects,
    drawGround,
    drawGroundParallax,
    drawMistParallax,
    setDepthStage(id) { depthStageId = id || ""; },
    groundCacheStats: () => ({ builds: groundCacheBuilds, pixelScale: terrainState?.pixelScale || 0, width: terrainCv?.width || 0, height: terrainCv?.height || 0 }),
    performanceStats: () => ({
      ...surfaceCounts, dpr,
      stores:Object.fromEntries([["main",cv],["light",lightCv],["terrain",terrainCv]].map(([key,canvas]) =>
        [key,{width:canvas?.width || 0,height:canvas?.height || 0,pixels:(canvas?.width || 0)*(canvas?.height || 0)}])),
      damageLabels:dmgNumbers.length, slashArcs:slashArcs.length, ghostTrails:ghostTrails.length
    }),
    invalidateGroundCache,
    releaseWorldBackings,
    s2CoastDrawEvidence,
    s2GroundKitDrawEvidence,
    resetS2GroundKitDrawCounts,
    sceneryDepth,
    drawHouse,
    drawHouseShadow, drawPillarShadow, drawB3ContactShadow, publishPortShoreSplash, drawRouteProp, routePropImage, drawStageLabHazard,
    drawLampShadow,
    drawPlayerShadow,
    drawBossSeal, drawMonsterShadow,
    drawDecorActor,
    sakuraForestActors,
    drawSakuraProp,
    drawPortProp,
    getPortBounds,
    paintPortBoundedTerrain,
    drawPortSceneLayers,
    drawScenerySprite,
    drawPlayer,
    drawFrame,
    drawMonster,
    drawMisBadge,
    drawStage2Actor,
    drawUmibozuWaterBase,
    drawBossHazard: drawPortBossHazard,
    drawBossMechanicsHazard,
    sakuraWarningBounds,
    tenguArcPicture,
    drawTenguArc,
    publishNightSlam,
    publishNightDebris(sink,h){return drawNightBossImage(null,h,0,"spatial-debris",sink);},
    nightStampReady(kind){return (kind==="charge" || kind==="ring") && !!nightBossSpellImage(kind);},
    drawNightTownRushWarning,
    drawNightTownLeapImpact,
    drawPortBossTelegraphOverlay,
    publishPortBossHazard,
    drawPortTsunamiCrest,
    bossHazardPass: () => bossHazardPass,
    drawPortBossHazard,
    isOrbitBack,
    shouldDrawOrbitFlame,
    getOrbitDepthStyle,
    drawFoxfireOrbit,
    drawFusionFx,
    drawGemShadow,
    drawSpiritGem,
    drawSpiritGems,
    allowsMotion,
    renderLighting,
    drawDamageNumbers,
    startDamageAudit(){
      damageAudit={atlasDraws:0,originalDraws:0,fallbacks:0,hits:0,builds:0,evictions:0,peakEntries:damageTiles.size};
    },
    finishDamageAudit(){
      const result=damageAudit && {...damageAudit,entries:damageTiles.size,capacity:damageCapacity,
        bytes:damageAtlas ? damageAtlas.canvas.width*damageAtlas.canvas.height*4 : 0};
      damageAudit=null;
      return result;
    },
    clearDamageAtlas,
    drawSlashArcs,
    drawAtmosphere,
    setSakuraPetalBoost,
    sakuraAtmosphere: () => lastAtmosphere,
    drawPortAtmosphereRain,
    getShakeOffset(random = Math.random) {
      if (!allowsMotion() || shake === 0) return { x: 0, y: 0 };
      return {
        x: (random() - 0.5) * shake,
        y: (random() - 0.5) * shake
      };
    }
  };
})();
