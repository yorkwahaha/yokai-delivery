(() => {
  "use strict";
  const WINDOW_FRAMES = 600;
  const HISTORY_LIMIT = 246;
  const comparisons = {
    uiShadows: ["HUD 陰影","cached","original","off"],
    lighting: ["光照","original","direct","off"],
    damageText: ["傷害數字","original","atlas","off"],
    elapsedStart: ["elapsed 起點",0,300],
    fxBatch: ["粒子來源","original","canvas","image","bitmap"],
    smoothQuality: ["圖片取樣","medium","low","high"],
    gemBatch: ["靈玉繪製","ordered","original"],
    terrainCache: ["地形快取（僅 Canvas）","original","projected","repaint","direct"],
    rainBatch: ["雨絲描線",false,true],
    bossRaster: ["雨港 Boss 貼圖",false,true],
    sanctuaryPulse: ["靈陣地面脈衝","original","single"],
    deliveryBarrier: ["配送結界","layered","original","off"],
    stressLoad: ["壓力場景","off","early","mid","late","extreme","overrun","boss"],
    // M6-CROSS-STAGE-GATE-ATTRIBUTION stage 2: DEV opt-in per-tile
    // port-hazard attribution (default off; observation only, no behavior
    // change). Exposes window.__PORT_HAZARD_ATTR while on.
    hazardAttribution: ["port-hazard 歸因","off","on"],
    skillSet: ["技能組","preset","katana1"],
    playerTexture: ["主角貼圖","auto","half","full"],
    // M5-51: render-cost isolation case. "" = all features on (formal path).
    isoCase: ["M5-51 隔離組","",...["baseline","overdraw","mist","buffer","sort","foreground","raster","shadow","logic","baseline-final","shader","bamboosub","texcache-off","texcache-on","texcache-off-final","cull-on","cull-on-final","portterrain","portsub"]],
    // M5-52: extended alpha-crop A/B/A switch (optimized is formal default).
    spriteOpt: ["Sprite 優化","optimized","original"]
  };
  const defaults = Object.freeze({array:true, rain:true, accents:true, airParticles:true, gems:null, rank:null,
    resolution:1, hold:false, detail:false, deliveryReading:false,
    ...Object.fromEntries(Object.entries(comparisons).map(([key,[,initial]]) => [key,initial]))});
  const particleSources = new WeakMap();
  function registerParticleSource(image, kind, sourceType) {
    particleSources.set(image,{kind,sourceType});
  }
  const round = n => Math.round(n * 100) / 100;
  const clock = () => performance.now();
  const endpoint = /^\d{1,3}(?:\.\d{1,3}){3}$/;
  function allowedHost(host) {
    if (["localhost","127.0.0.1","[::1]","::1"].includes(host)) return true;
    if (!endpoint.test(host)) return false;
    const octets = host.split(".").map(Number);
    const [a,b] = octets;
    return octets.every(n => n <= 255) && (a === 10 || a === 192 && b === 168 || a === 172 && b >= 16 && b <= 31);
  }

  function percentiles(values) {
    if (!values.length) return null;
    values.sort((a,b) => a-b);
    const at = p => round(values[Math.ceil(values.length * p) - 1]);
    return {p50:at(.5), p95:at(.95), p99:at(.99)};
  }

  // M5-37-R1: one-click delivery-barrier A/B/A on the heaviest fixed fixture
  // already in the lab (512 gems + Lv5 sanctuary + reading barrier). The
  // fixture pushes the frame close to the late-game budget so the barrier
  // cost is visible in FPS/P95; world and upload means still discriminate
  // when FPS saturates at 60.
  const BARRIER_ABA_SEQUENCE = Object.freeze(["original","layered","original"]);
  const BARRIER_ABA_FIXTURE = Object.freeze({hold:true, deliveryReading:true, gems:512, rank:5});
  const BARRIER_ABA_WARMUP_FRAMES = 60;
  const BARRIER_ABA_COLLECT_FRAMES = 240;
  const BARRIER_ABA_TIMEOUT_MS = 60000;

  function summarizeBarrierPhase({mode, frame = {}, hdRows = null, hdBackend = null,
      config = {}, stage = null, hidden = false, timedOut = false, interrupted = false} = {}) {
    const rows = Array.isArray(hdRows) ? hdRows : [];
    const finite = values => values.filter(value => Number.isFinite(value));
    const world = finite(rows.map(row => row?.worldMs));
    const upload = finite(rows.map(row => row?.uploadBytes));
    const meanOf = values => values.length ? round(values.reduce((sum,value) => sum+value,0)/values.length) : null;
    const p95Of = values => {
      if (!values.length) return null;
      const sorted = [...values].sort((a,b) => a-b);
      return round(sorted[Math.ceil(sorted.length*.95)-1]);
    };
    const reasons = [];
    if (timedOut) reasons.push("timeout");
    if (hidden) reasons.push("document-hidden");
    if (interrupted) reasons.push("run-interrupted");
    if (!frame.samples || frame.samples < BARRIER_ABA_COLLECT_FRAMES) reasons.push("insufficient-samples");
    if (config.deliveryBarrier !== mode) reasons.push("barrier-mode-mismatch");
    if (config.deliveryReading !== true) reasons.push("delivery-fixture-missing");
    const stressFixture = config.stressLoad && config.stressLoad !== "off" &&
      config.deliveryReading === true && config.hold === false;
    if (!stressFixture && (config.gems !== 512 || config.rank !== 5)) reasons.push("heavy-fixture-missing");
    if (hdBackend !== null && hdBackend !== undefined && hdBackend !== "HD-2D") reasons.push("hd-backend-not-active");
    if (!rows.length) reasons.push("hd-rows-missing");
    else if (rows.length < BARRIER_ABA_COLLECT_FRAMES*.75) reasons.push("insufficient-hd-rows");
    return {mode, stage: stage ?? null, samples: frame.samples || 0,
      fps: frame.fps ?? null, p95IntervalMs: frame.intervalMs?.p95 ?? null,
      portWorldMsP95: frame.worldMs?.p95 ?? null, hdRows: rows.length,
      hdWorldMeanMs: meanOf(world), hdWorldP95Ms: p95Of(world),
      uploadMeanBytes: upload.length ? Math.round(upload.reduce((sum,value) => sum+value,0)/upload.length) : null,
      uploadTotalBytes: upload.length ? upload.reduce((sum,value) => sum+value,0) : null,
      valid: reasons.length === 0, invalidReasons: reasons};
  }

  function compareBarrierABA(runs = []) {
    const meanOf = values => {
      const finite = values.filter(value => Number.isFinite(value));
      return finite.length ? round(finite.reduce((sum,value) => sum+value,0)/finite.length) : null;
    };
    const aggregate = list => list.length ? {runs:list.length,
      fps:meanOf(list.map(run => run.fps)), p95IntervalMs:meanOf(list.map(run => run.p95IntervalMs)),
      hdWorldMeanMs:meanOf(list.map(run => run.hdWorldMeanMs)),
      uploadMeanBytes:meanOf(list.map(run => run.uploadMeanBytes))} : null;
    const validOriginals = runs.filter(run => run.mode === "original" && run.valid);
    const validLayered = runs.filter(run => run.mode === "layered" && run.valid);
    const original = aggregate(validOriginals), layered = aggregate(validLayered);
    const notes = [];
    if (!original || !layered) notes.push("missing-valid-run");
    else if (original.fps >= 59 && layered.fps >= 59) notes.push("fps-saturated-use-world-upload");
    const repeatWorld = validOriginals.map(run => run.hdWorldMeanMs).filter(value => Number.isFinite(value) && value > 0);
    if (repeatWorld.length >= 2 && Math.max(...repeatWorld)/Math.min(...repeatWorld) > 1.25)
      notes.push("original-repeat-drift");
    return {original, layered, valid:!!(original && layered), notes};
  }

  // M5-37-R2: five fixed combat loads. The panel owns labels, fixture sizes
  // and validity thresholds; game.js owns spawning (real enemy/boss paths),
  // patrol movement and skill levels, so the same presets work on any stage.
  const STRESS_PRESETS = Object.freeze({
    early:{label:"前期", gems:50, rank:null, minEnemies:3, tier:1, skills:{katana:1, barrier:1}},
    mid:{label:"中期", gems:200, rank:null, minEnemies:8, tier:2, skills:{katana:3, barrier:2, thunder:2, fire:1}},
    late:{label:"後期", gems:512, rank:5, minEnemies:14, tier:3, skills:{katana:5, barrier:5, thunder:3, fire:3, needle:2}},
    extreme:{label:"極限壓力", gems:512, rank:5, minEnemies:20, tier:4, skills:{katana:5, barrier:5, thunder:5, fire:5, needle:5, boom:3, ink_trail:2}},
    overrun:{label:"極限80怪+Boss", gems:512, rank:5, minEnemies:60, tier:4, boss:true, skills:{katana:5, barrier:5, thunder:5, fire:5, needle:5, boom:3, ink_trail:2}},
    boss:{label:"Boss 戰", gems:512, rank:5, minEnemies:5, boss:true, tier:2, skills:{katana:5, barrier:3, thunder:3, needle:3, fire:2}}
  });
  const STRESS_SKILL_IDS = Object.freeze(["katana","barrier","fire","boom","thunder","needle",
    "ink_trail","seal_nail","hamaya","spider_silk","ice_ball","wind_hole","shikigami"]);
  const STRESS_CAST_GATED = Object.freeze(["katana","barrier","thunder","needle"]);

  function buildSkillLedger({start = null, end = null, uploadByKind = {}} = {}) {
    const delta = (a,b,id) => Number.isFinite(b?.[id]) ? b[id]-(Number.isFinite(a?.[id]) ? a[id] : 0) : null;
    return STRESS_SKILL_IDS.map(id => ({skill:id, level:end?.levels?.[id] ?? 0,
      casts:delta(start?.skillCasts, end?.skillCasts, id),
      fxEvents:delta(start?.skillFxEvents, end?.skillFxEvents, id),
      activeObjects:end?.skillObjects?.[id] ?? null,
      uploadBytes:uploadByKind[id] ?? null}));
  }

  function textureDelta(start = null, end = null) {
    if (!start || !end) return null;
    const diff = key => Number.isFinite(start[key]) && Number.isFinite(end[key]) ? end[key]-start[key] : null;
    const requests = diff("textureRequests"), uploads = diff("totalUploads"), creations = diff("textureCreations");
    // Unlike per-render rows, these cumulative counters include uploads between RAFs.
    const uploadReasons = {};
    let allUploadBytes = start.uploadReasons && end.uploadReasons ? 0 : null;
    if (allUploadBytes !== null) for (const [kind,totals] of Object.entries(end.uploadReasons)) {
      for (const [reason,total] of Object.entries(totals)) {
        const bytes = total - (start.uploadReasons[kind]?.[reason] || 0);
        if (!bytes) continue;
        (uploadReasons[kind] ||= {})[reason] = bytes;
        allUploadBytes += bytes;
      }
    }
    const reuploads = diff("reuploads");
    const byKindDiff = kind => start.reuploadByKind && end.reuploadByKind &&
      Number.isFinite(start.reuploadByKind[kind] || 0) && Number.isFinite(end.reuploadByKind[kind] || 0)
      ? (end.reuploadByKind[kind] || 0) - (start.reuploadByKind[kind] || 0) : null;
    const evictionBytesByKindDelta = start.evictionBytesByKind && end.evictionBytesByKind
      ? Object.fromEntries([...new Set([...Object.keys(start.evictionBytesByKind), ...Object.keys(end.evictionBytesByKind)])]
          .map(kind => [kind, (end.evictionBytesByKind[kind] || 0) - (start.evictionBytesByKind[kind] || 0)])
          .filter(([,bytes]) => bytes > 0)) : null;
    // Cache-miss rate is creations/requests: a miss creates an entry
    // (first upload or post-eviction re-upload). The previous formula
    // used all initTexture uploads, which also count legitimate sheet
    // repaints, so it disagreed with the reupload counter.
    const hitRate = requests > 0 && creations !== null
      ? round(Math.max(0, Math.min(1, 1-creations/requests))) : null;
    return {textureBytesStart:start.textureBytes ?? null, textureBytesEnd:end.textureBytes ?? null,
      evictionsDelta:diff("textureEvictions"), reuploadsDelta:reuploads,
      reuploadBytesDelta:diff("reuploadBytes"), uploadsDelta:uploads, requestsDelta:requests,
      creationsDelta:creations, firstCreationsDelta:diff("textureFirstCreations"),
      switchCreationsDelta:diff("textureSwitchCreations"), requestHitRate:hitRate, uploadFreeRate:hitRate,
      reuploadShare:creations > 0 && reuploads !== null ? round(reuploads/creations) : null,
      spriteCropEligibleDelta:diff("spriteCropEligibleCreations"),
      spriteCropExtendedDelta:diff("spriteCropExtendedCreations"),
      playerReuploadBytesDelta:byKindDiff("player"), bossReuploadBytesDelta:byKindDiff("boss"),
      evictionBytesByKindDelta, uploadReasons, allUploadBytes};
  }

  function compareSkillPhases(full = null, katana1 = null) {
    if (!full || !katana1) return null;
    const pct = (a,b) => Number.isFinite(a) && Number.isFinite(b) && a !== 0 ? round((b-a)/Math.abs(a)*100) : null;
    return {fullFps:full.fps ?? null, katana1Fps:katana1.fps ?? null,
      fpsChangePct:pct(full.fps, katana1.fps),
      fullUploadMeanBytes:full.uploadMeanBytes ?? null, katana1UploadMeanBytes:katana1.uploadMeanBytes ?? null,
      uploadChangePct:pct(full.uploadMeanBytes, katana1.uploadMeanBytes),
      fullHdWorldMeanMs:full.hdWorldMeanMs ?? null, katana1HdWorldMeanMs:katana1.hdWorldMeanMs ?? null,
      worldChangePct:pct(full.hdWorldMeanMs, katana1.hdWorldMeanMs)};
  }
  const STRESS_SUSTAINED_MS = 60000;
  const STRESS_COLLECT_FRAMES = 180;
  const RENDER_CASES = Object.freeze({A:1, B:.9, C:.85, D:.8, E:.75, F:1, G:1});
  const RENDER_RUN_MS = 180000;
  function renderMetrics(id, hd, rows, startedAtMs, frame, baseline, reference, aux = null) {
    const intervals = rows.map(row => row.dt).filter(dt => Number.isFinite(dt) && dt > 0);
    const late = rows.filter(row => row.wallAt > startedAtMs+120000);
    const mean = values => values.length ? values.reduce((a,b)=>a+b,0)/values.length : null;
    const average = key => {
      const n = mean(rows.map(row=>row[key]).filter(Number.isFinite));
      return n === null ? null : round(n);
    };
    const fps = values => values.length ? round(1000/mean(values)) : null;
    const counters = hd?.lastCounters;
    const hud = hd?.backing, world = hd?.worldBacking;
    const scaled = (size,base,scale) => size?.length===2 && base?.length===2 &&
      size.every((v,i)=>v>0 && Math.abs(v-base[i]*scale)<=1);
    const reasons = [];
    if (hd?.backend !== "HD-2D" || rows.some(row => row.backend!=="HD-2D" || row.renderCase!==id))
      reasons.push("backend-or-case-changed");
    if (!scaled(hud,reference,RENDER_CASES[id]) || !scaled(world,reference,id==="G" ? .75 : RENDER_CASES[id]) ||
        (id==="F" && (!scaled(counters?.floorTarget,world,.75) || rows.some(row=>!row.floorCalls)))) reasons.push("target-size");
    if (intervals.length!==rows.length || !rows.length || rows[0].wallAt-startedAtMs>1000 ||
        rows.at(-1).wallAt-startedAtMs<RENDER_RUN_MS-1000 || Math.max(...intervals)>1000)
      reasons.push("incomplete-or-stalled");
    const reuploads=baseline.texture?.reuploadBytesDelta;
    if (!Number.isFinite(reuploads) || reuploads<0 || !counters?.textureBudget ||
        rows.some(row=>!(row.calls>0 && row.instances>0 && row.textureBytes<=counters.textureBudget)))
      reasons.push("render-counters");
    const spriteVerdict = spriteOptVerdict(aux?.requestedSpriteOpt, aux?.spriteCropEligibleDelta, aux?.spriteCropExtendedDelta);
    if (aux?.requestedSpriteOpt != null) {
      const rowMismatch = rows.some(row=>row.spriteOpt!==aux.requestedSpriteOpt);
      if (!spriteVerdict.ok)
        reasons.push(spriteVerdict.effectiveMode==='unverified' ? 'spriteopt-unverified' : 'spriteopt-mode-mismatch');
      else if (rowMismatch) reasons.push('spriteopt-mode-mismatch');
    }
    const avgFps=fps(intervals), lateFps=fps(late.map(row=>row.dt));
    return {id,backend:hd?.backend,hud,world,floor:counters?.floorTarget,floorBytes:counters?.floorBytes,
      samples:rows.length,avgFps,lateFps,intervalMs:percentiles(intervals),over25:intervals.filter(ms=>ms>25).length,
      peakTextureBytes:rows.length ? Math.max(...rows.map(row=>row.textureBytes)) : null,textureBudget:counters?.textureBudget,
      requestedSpriteOpt:aux?.requestedSpriteOpt ?? null, effectiveSpriteOpt:spriteVerdict.effectiveMode,
      spriteCropEligibleDelta:aux?.spriteCropEligibleDelta ?? null,
      spriteCropExtendedDelta:aux?.spriteCropExtendedDelta ?? null,
      deltaFpsVsA:null,invalidReasons:reasons,tail600:frame,
      gpu:gpuTimingStats(hd?.gpu?.gpu,hd?.gpu?.gpuTimerSupported,hd?.gpu?.disjoint),
      instancesMean:average("instances"),culledSolidsMean:average("culledSolids"),spriteQuadScreens:average("spriteCoverage"),mistLayers:average("mistLayers"),
      shadowRefreshes:rows.filter(row=>row.shadowRefresh).length,rasterMeanBytes:average("rasterBytes"),
      updateMs:percentiles(rows.map(row=>row.updateMs).filter(Number.isFinite)),
      publishMs:percentiles(rows.map(row=>row.publishMs).filter(Number.isFinite))};
  }
  // M5-51: ten-group render-cost isolation on the same overrun fixture as
  // M5-45 (seed 543, 81 tagged enemies incl. Boss, 512 gems, 4-point patrol,
  // 180 s per group). Each case disables exactly one render feature via the
  // perf-only `isoCase` config; combat logic and load never change. Sort
  // traversal cannot be skipped without also dropping raster/instance work,
  // so that case disables only the presentation sort and traversal cost is
  // read from publishMs (see `note`) instead of faked as a skipped feature.
  const ISO_CASE_SEQUENCE = Object.freeze(["baseline","overdraw","mist","buffer","sort",
    "foreground","raster","shadow","logic","baseline-final"]);
  const ISO_ALL_FEATURES = Object.freeze(["transparentSprites","mistLayers","instanceBufferWrites",
    "instanceBufferUpload","presentationSort","canvasForegroundHud","dynamicRasterUpdates",
    "shadowUpdates","worldRender","sceneFog","spriteTextureSampling"]);
  const ISO_CASES = Object.freeze({
    bamboosub:{label:"S4 竹斬／竹筍局部上傳",disabled:[],enabled:ISO_ALL_FEATURES,note:"只縮小連續 revision 的貼圖更新區"},
    baseline:{label:"原始完整渲染基準",disabled:[],note:"與 M5-45 A 相同路徑（解析度 100%）"},
    overdraw:{label:"透明 Sprite overdraw 隔離",disabled:["transparentSprites"],note:"仍遍歷、寫入實例並上傳貼圖，只隱藏透明 sprite 批次（solid 地面/建物保留），GPU 片段成本差即 overdraw+sprite draw 成本"},
    mist:{label:"三層環境霧氣隔離",disabled:["mistLayers"],note:"只關環境 3 張 mist 平面；scene.fog 距離霧保留，故差值是霧層平面（overdraw）而非全部霧效"},
    buffer:{label:"Instance Buffer 每幀寫入及上傳隔離",disabled:["instanceBufferWrites","instanceBufferUpload"],note:"首幀照常寫入捕捉後凍結：之後仍遍歷計數與建批、貼圖上傳照常，只停 instanceMatrix/atlasRect/uv/style 寫入與 needsUpdate 上傳；portrait/solid 個別 mesh 不在此列"},
    sort:{label:"每幀排序隔離（遍歷改量測）",disabled:["presentationSort"],note:"遍歷為建構實例/raster 所必需，無法安全跳過；只停 world 的 ordered.sort，遍歷成本以 publishMs 與 logic 組差值判讀，不偽裝成已停用"},
    foreground:{label:"Canvas 前景繪製及 HUD 合成隔離",disabled:["canvasForegroundHud"],note:"HD 世界照常渲染，只跳過世界後的 HUD/橫幅/Boss 血條等 Canvas 前景合成（game.js foregroundSkipped 計數驗證）"},
    raster:{label:"動態離屏 raster 更新隔離",disabled:["dynamicRasterUpdates"],note:"暖機期各 sheet 首繪一次後凍結內容：內容修訂變化不再重繪離屏 Canvas、不再觸發動態貼圖 update 上傳；sprite 提交與尺寸變化重繪保留"},
    shadow:{label:"陰影更新隔離",disabled:["shadowUpdates"],note:"只停 renderer.shadowMap.needsUpdate（1024 shadow map 不再重畫）；shadow 採樣與 castShadow 設定保留，差值是更新成本而非陰影採樣"},
    logic:{label:"純戰鬥邏輯對照",disabled:["transparentSprites","mistLayers","instanceBufferWrites","instanceBufferUpload","presentationSort","canvasForegroundHud","dynamicRasterUpdates","shadowUpdates","worldRender"],note:"更新/巡邏/技能照常，只把 HD collect 換成空 presentation 且 world.render 直接回零計數器、跳過 HUD 前景，量測純邏輯幀率上限"},
    "baseline-final":{label:"原始基準複測",disabled:[],note:"與 baseline 完全相同路徑，用於 drift 判讀（兩基準差 >10% 視為熱/系統漂移）"},
    // M5-54 E1: constant-color sprite fragment. Caveat: discard rarely
    // triggers at alpha~1 and blending input changes, so any gain is
    // sampling+discard+blending combined, never textureGrad alone.
    shader:{label:"Sprite Shader 常數色隔離（E1）",disabled:["spriteTextureSampling"],note:"常數色 fragment 取代 8 sampler+textureGrad；alphaTest/transparent/depthWrite 旗標不變，但 discard 幾乎不觸發、blending 輸入改變，收益不可單獨歸因於取樣"},
    "texcache-off":{label:"Texture 查表快取關（M5-59 A）",disabled:[],note:"每 sprite 完整查表"},
    "texcache-on":{label:"Texture 單幀快取開（M5-59 B）",disabled:[],note:"同幀同簽名重用，註冊表驗證"},
    "texcache-off-final":{label:"Texture 快取關複測（M5-59 A2）",disabled:[],note:"漂移判讀"},
    // M6-NIGHT-GPU-P1 default-off (iPad S4 A/B/A m6cul-v1: cull ON 8.29%
    // below the off-A mean, never device-approved): 'baseline' renders every
    // solid (pre-cull M5 path); 'cull-on' engages the shared solidOutsideView
    // cull via world.mjs isoCase check. No formal gate membership.
    "cull-on":{label:"Solid 視域剔除開（DEV 對照）",disabled:[],note:"啟用共用 solidOutsideView 剔除，其餘與 baseline 完全相同；有效 cull flag 由本組 culledSolids>0 幀且 paired baseline 全 0 證明；無畫外 solid 的負載會判 not-verified"},
    "cull-on-final":{label:"Solid 視域剔除開複測",disabled:[],note:"與 cull-on 完全相同路徑，用於 A/B/A 漂移判讀"},
  });
  for (const id of [...ISO_CASE_SEQUENCE,"shader","texcache-off","texcache-on","texcache-off-final","cull-on","cull-on-final"]) {
    const def = ISO_CASES[id];
    def.enabled = ISO_ALL_FEATURES.filter(feature => !def.disabled.includes(feature));
  }

  function wakeLockSupport(nav = null, secureContext = false) {
    const supported = typeof nav?.wakeLock?.request === "function";
    const secure = secureContext === true;
    return {supported, secureContext:secure, available:supported && secure,
      reason:supported && secure ? null : supported
        ? "Wake Lock 需要安全上下文（HTTPS 或 localhost），LAN HTTP 無法取得螢幕鎖定"
        : "此瀏覽器不支援 Wake Lock API，且 LAN HTTP 非安全上下文"};
  }

  // M5-52-R1: requested vs effective spriteOpt proof. Effective mode is
  // derived from texture-creation counters captured before warmup, never
  // from the requested config alone. No requested mode (legacy callers
  // without aux) skips the check; a requested mode with no eligible
  // creations, mixed creations, or mismatch is unverified/invalid.
  function spriteOptVerdict(requested, eligibleDelta, extendedDelta) {
    if (requested == null) return {effectiveMode:null, ok:true};
    if (requested !== 'optimized' && requested !== 'original')
      return {effectiveMode:'unverified', ok:false};
    if (!Number.isFinite(eligibleDelta) || !Number.isFinite(extendedDelta) ||
        eligibleDelta <= 0 || extendedDelta < 0 || extendedDelta > eligibleDelta)
      return {effectiveMode:'unverified', ok:false};
    const effectiveMode = extendedDelta===eligibleDelta ? 'optimized'
      : extendedDelta===0 ? 'original' : 'mixed';
    return {effectiveMode, ok:effectiveMode===requested};
  }

  function isoMetrics(caseId, hd, rows, startedAtMs, frame, baseline, reference, durationMs = RENDER_RUN_MS, aux = {}) {
    const intervals = rows.map(row => row.dt).filter(dt => Number.isFinite(dt) && dt > 0);
    const late = rows.filter(row => row.wallAt > startedAtMs + Math.max(0,durationMs-60000));
    const mean = values => values.length ? values.reduce((a,b)=>a+b,0)/values.length : null;
    const average = key => {
      const n = mean(rows.map(row=>row[key]).filter(Number.isFinite));
      return n === null ? null : round(n);
    };
    const fps = values => values.length ? round(1000/mean(values)) : null;
    const worst1 = intervals.length
      ? [...intervals].sort((a,b)=>b-a).slice(0,Math.max(1,Math.ceil(intervals.length*.01))) : [];
    const counters = hd?.lastCounters;
    const hud = hd?.backing, world = hd?.worldBacking;
    const sized = (size,base) => size?.length===2 && base?.length===2 &&
      size.every((v,i)=>v>0 && Math.abs(v-base[i])<=1);
    const logic = caseId === "logic";
    const reasons = [];
    if (hd?.backend !== "HD-2D" || rows.some(row => row.backend!=="HD-2D" || row.isoCase!==caseId))
      reasons.push("backend-or-case-changed");
    if (!sized(hud,reference) || !sized(world,reference)) reasons.push("target-size");
    if (intervals.length!==rows.length || !rows.length || rows[0].wallAt-startedAtMs>1000 ||
        rows.at(-1).wallAt-startedAtMs<durationMs-1000 || Math.max(...intervals)>1000)
      reasons.push("incomplete-or-stalled");
    const reuploads = baseline?.texture?.reuploadBytesDelta;
    if (!Number.isFinite(reuploads) || reuploads<0 || !counters?.textureBudget ||
        rows.some(row => !(row.textureBytes<=counters.textureBudget) ||
          (logic ? !(row.calls===0 && row.instances===0) : !(row.calls>0 && row.instances>0))))
      reasons.push("render-counters");
    // Feature-engagement proofs come from per-frame counters, never from the
    // requested config alone: a case only validates when the feature was
    // actually off in (nearly) every measured frame.
    const frac = pred => rows.length ? rows.filter(pred).length/rows.length : 0;
    const bufferMeanBytes = average("bufferBytes");
    const verify = (ok,reason) => { if (!ok) reasons.push(reason); };
    if (caseId==="mist") verify(frac(row=>row.mistLayers===0)===1,"feature-not-verified:mistLayers");
    if (caseId==="overdraw") verify(frac(row=>row.spritesDrawn===false)===1,"feature-not-verified:transparentSprites");
    if (caseId==="buffer") {
      verify(frac(row=>row.bufferFrozen===true)>=.9,"feature-not-verified:bufferFrozen");
      if (Number.isFinite(aux?.baselineBufferMeanBytes) && aux.baselineBufferMeanBytes>0)
        verify(bufferMeanBytes!==null && bufferMeanBytes<aux.baselineBufferMeanBytes*.5,
          "feature-not-verified:bufferBytes");
    }
    if (caseId==="sort") verify(frac(row=>row.sortSkipped===true)===1,"feature-not-verified:presentationSort");
    if (caseId==="shader") verify(frac(row=>row.spriteShaderIso===true)===1,"feature-not-verified:spriteTextureSampling");
    const texModeOf=id=>id==="texcache-on"?"on":id.startsWith("texcache-off")?"off":null;
    if (texModeOf(caseId)) verify(frac(row=>row.texCacheMode===texModeOf(caseId))===1,"feature-not-verified:texCacheMode");
    if (caseId==="shadow") verify(frac(row=>row.shadowRefresh===false)===1,"feature-not-verified:shadowUpdates");
    if (caseId==="raster") verify(frac(row=>row.rasterFrozen===true)===1,"feature-not-verified:dynamicRasterUpdates");
    // M6-NIGHT-GPU-P1 default-off: the formal baseline must prove no solid
    // was culled in any frame (structural while world.mjs gates the cull
    // behind isoCase 'cull-on'); 'cull-on' must prove the cull engages on
    // this fixture (the paired baseline's all-zero culledSolids shows the
    // same fixture renders every solid, so the A/B contrast is single-variable).
    if (caseId==="baseline" || caseId==="baseline-final")
      verify(frac(row=>row.culledSolids>0)===0,"feature-not-verified:solidCullOff");
    if (caseId==="cull-on" || caseId==="cull-on-final")
      verify(frac(row=>row.culledSolids>0)>0,"feature-not-verified:solidCullOn");
    if (caseId==="foreground" || logic)
      verify(Number.isFinite(aux?.foregroundSkippedDelta) && aux.foregroundSkippedDelta>=rows.length*.5,
        "feature-not-verified:canvasForegroundHud");
    if (caseId==="baseline" || caseId==="baseline-final")
      verify(rows.some(row=>row.mistLayers>0),"feature-not-verified:baselineMist");
    // Logic control renders no sprites, so creation counters cannot prove
    // a crop mode there; it is not applicable rather than unverified.
    const spriteVerdict = logic ? {effectiveMode:null, ok:true}
      : spriteOptVerdict(aux?.requestedSpriteOpt, aux?.spriteCropEligibleDelta, aux?.spriteCropExtendedDelta);
    if (!logic && aux?.requestedSpriteOpt != null) {
      const rowMismatch = rows.some(row=>row.spriteOpt!==aux.requestedSpriteOpt);
      if (!spriteVerdict.ok)
        reasons.push(spriteVerdict.effectiveMode==='unverified' ? 'spriteopt-unverified' : 'spriteopt-mode-mismatch');
      else if (rowMismatch) reasons.push('spriteopt-mode-mismatch');
    }
    let bambooSub;
    if (caseId!=="bamboosub" && rows.some(row=>row.bambooSub)) reasons.push("bamboo-sub-not-restored");
    if (caseId==="bamboosub") {
      bambooSub={bambooCut:0,bambooShoots:0,saved:0,errors:0,paintMs:0,submitMs:0,checkMs:0};
      for (const row of rows) if (row.bambooSub) {
        for (const key of Object.keys(bambooSub)) bambooSub[key]+=row.bambooSub[key];
      }
      if (!(bambooSub.bambooCut>0 && bambooSub.bambooShoots>0 && bambooSub.saved>0) ||
          bambooSub.errors!==0 || rows.some(row=>!row.bambooSub)) reasons.push("bamboo-sub-unverified");
    }
    const def = ISO_CASES[caseId] || {label:caseId,disabled:[],enabled:[...ISO_ALL_FEATURES],note:null};
    return {id:caseId, isoCase:caseId, ...(bambooSub && {bambooSub}), label:def.label, backend:hd?.backend, hud, world,
      features:{disabled:[...def.disabled], enabled:[...def.enabled], note:def.note ?? null,
        actual:{mistLayersMean:average("mistLayers"), bufferMeanBytes, rasterMeanBytes:average("rasterBytes"),
          instancesMean:average("instances"), callsMean:average("calls"),
          shadowRefreshes:rows.filter(row=>row.shadowRefresh).length,
          shadowWouldRefreshes:rows.filter(row=>row.shadowWouldRefresh).length,
          foregroundSkippedDelta:aux?.foregroundSkippedDelta ?? null}},
      samples:rows.length, avgFps:fps(intervals), lateFps:fps(late.map(row=>row.dt)),
      intervalMs:percentiles(intervals),
      onePercentLow:worst1.length ? round(1000/mean(worst1)) : null,
      over25:intervals.filter(ms=>ms>25).length,
      peakTextureBytes:rows.length ? Math.max(...rows.map(row=>row.textureBytes)) : null,
      textureBudget:counters?.textureBudget, reuploadBytesDelta:reuploads ?? null,
      requestedSpriteOpt:aux?.requestedSpriteOpt ?? null, effectiveSpriteOpt:spriteVerdict.effectiveMode,
      spriteCropEligibleDelta:aux?.spriteCropEligibleDelta ?? null,
      spriteCropExtendedDelta:aux?.spriteCropExtendedDelta ?? null,
      deltaFpsVsBaseline:null, invalidReasons:reasons, tail600:frame,
      cpu:{update:frame?.updateMs ?? null, world:frame?.worldMs ?? null, ui:frame?.uiMs ?? null,
        callback:frame?.callbackMs ?? null, outsideCallback:frame?.outsideCallbackMs ?? null,
        publish:percentiles(rows.map(row=>row.publishMs).filter(Number.isFinite)),
        prepare:percentiles(rows.map(row=>row.prepareMs).filter(Number.isFinite)),
        submit:percentiles(rows.map(row=>row.submitMs).filter(Number.isFinite)),
        prepareSegments:{sort:percentiles(rows.map(row=>row.prepareSegments?.sortMs).filter(Number.isFinite)),
          hint:percentiles(rows.map(row=>row.prepareSegments?.hintMs).filter(Number.isFinite)),
          traversal:percentiles(rows.map(row=>row.prepareSegments?.traversalMs).filter(Number.isFinite)),
          other:percentiles(rows.map(row=>row.prepareSegments?.otherMs).filter(Number.isFinite)),
          sub:Object.fromEntries(["placementMs","lightMs","textureMs","writeMs","flushMs","staticInstances","dynamicInstances"].map(k=>[k,percentiles(rows.map(row=>row.prepareSegments?.sub?.[k]).filter(Number.isFinite))])),
          samples:rows.filter(row=>row.prepareSegments).length,
          diag:Object.fromEntries(["idCovered","idMissing","indexStable","indexMoved","textureCalls","textureUnique"].map(k=>[k,percentiles(rows.map(row=>row.prepareSegments?.sub?.diag?.[k]).filter(Number.isFinite))]))},
        outsideCallbackNote:"outsideCallbackMs 含 RAF 等待與垂直同步，不得等同 GPU 耗時；GPU 以 gpu 計時（缺擴充時為 null）判讀"},
      gpu:gpuTimingStats(hd?.gpu?.gpu,hd?.gpu?.gpuTimerSupported,hd?.gpu?.disjoint),
      instancesMean:average("instances"), callsMean:average("calls"),
      // Mean over the measured rows, never the last frame: distinguishes a
      // cull that fired through the run from one that never engaged.
      culledSolidsMean:average("culledSolids"),
      culledSolidsFrames:rows.filter(row=>Number.isFinite(row.culledSolids) && row.culledSolids>0).length,
      spriteQuadScreens:average("spriteCoverage"),
      spriteCoverageSamples:rows.filter(row=>Number.isFinite(row.spriteCoverage)).length,
      mistLayersMean:average("mistLayers"),
      shadowRefreshes:rows.filter(row=>row.shadowRefresh).length,
      rasterMeanBytes:average("rasterBytes"), bufferMeanBytes,
      bufferP95Bytes:percentiles(rows.map(row=>row.bufferBytes).filter(Number.isFinite))?.p95 ?? null,
      glAttrs:counters?.glAttrs ?? null};
  }

  const BASELINE_DRIFT_THRESHOLD = 0.05;
  const LONG_RUN_DURATION_MS = 600000;
  const QUICK_LONG_RUN_DURATION_MS = 120000;
  const M569F_DURATION_MS = 300000;
  const M569F_ELAPSED_START = 300;
  const LONG_RUN_BUCKET_MS = 60000;

  // M6-P1-R1: baseline pairs are resolved per sequence family. A trio like
  // [texcache-off, texcache-on, texcache-off-final] must pair its two off
  // segments (first/last in sequence order), never the treatment middle
  // segment, and a missing/invalid A or B can never be reported as causal
  // evidence. The solid-cull trio [baseline, cull-on, baseline-final] uses
  // the standard family: the treatment (cull-on) is the middle segment.
  // M6-S4-CULL-COUNTERBALANCE: the counterbalanced trio
  // [cull-on, baseline, cull-on-final] anchors on its ON endpoints instead;
  // the pair always follows the actual state of the first segment, never a
  // fixed meaning for the id literally named "baseline".
  const ISO_BASELINE_PAIRS = Object.freeze({
    standard: Object.freeze({baseline: "baseline", final: "baseline-final"}),
    texcache: Object.freeze({baseline: "texcache-off", final: "texcache-off-final"}),
    cullflip: Object.freeze({baseline: "cull-on", final: "cull-on-final"}),
  });
  const ISO_CULL_STATE = Object.freeze({baseline: "off", "baseline-final": "off",
    "cull-on": "on", "cull-on-final": "on"});
  function compareIsoRuns(runs = [], sequence = null) {
    const validById = {};
    for (const run of runs) if (run?.valid && ISO_CASES[run.id]) validById[run.id] = run;
    // Family comes from the sequence itself; without a sequence the legacy
    // preference (baseline → texcache-off) is kept unchanged. The solid-cull
    // trio [baseline, cull-on, baseline-final] resolves to the standard family;
    // a sequence opening ON ([cull-on, baseline, cull-on-final]) resolves to
    // the cullflip family so endpoint drift is measured within the ON state.
    const pair = sequence?.length
      ? ISO_CULL_STATE[sequence[0]] === "on" ? ISO_BASELINE_PAIRS.cullflip
        : sequence.includes(ISO_BASELINE_PAIRS.texcache.baseline) ||
            sequence.includes(ISO_BASELINE_PAIRS.texcache.final) ? ISO_BASELINE_PAIRS.texcache
          : ISO_BASELINE_PAIRS.standard
      : null;
    let baseline, final;
    if (pair) {
      for (const id of sequence) if (id === pair.baseline && validById[id]) { baseline ??= validById[id]; }
      for (const id of sequence) if (id === pair.final && validById[id]) { final = validById[id]; }
    } else {
      baseline = validById["baseline"] || validById["texcache-off"] || null;
      final = validById["baseline-final"] || validById["texcache-off-final"] || null;
    }
    const pct = (from,to) => Number.isFinite(from) && Number.isFinite(to) && from!==0
      ? round((to-from)/Math.abs(from)*100) : null;
    const baselineId = baseline?.id ?? null;
    // Report order follows the executed sequence when one is given (the
    // counterbalanced B/A/B must read ON/OFF/ON); valid runs outside the
    // sequence keep the legacy order appended after it. Without a sequence
    // the legacy order is kept unchanged.
    const legacyCaseOrder = [...ISO_CASE_SEQUENCE,"shader","texcache-off","texcache-on","texcache-off-final","cull-on","cull-on-final"];
    const caseIds = sequence?.length
      ? [...new Set(sequence), ...legacyCaseOrder].filter((id,index,all) => all.indexOf(id)===index && validById[id])
      : legacyCaseOrder.filter(id=>validById[id]);
    // Sustained buckets are 10s each: 0-20s = buckets 0-1, 20-45s = buckets
    // 2-4 (bucket 4 is truncated by the 45s run end). Null when unaudited.
    const bucketFps = (run,from,to) => {
      const buckets = run?.sustained?.buckets;
      if (!Array.isArray(buckets)) return null;
      const vals = buckets.filter(b => Number.isFinite(b?.index) && b.index>=from && b.index<to && Number.isFinite(b.fpsMean)).map(b=>b.fpsMean);
      return vals.length ? round(vals.reduce((a,b)=>a+b,0)/vals.length) : null;
    };
    const cases = caseIds.map(id => {
      const run = validById[id];
      return {id, state:ISO_CULL_STATE[id] ?? null, avgFps:run.avgFps ?? null, lateFps:run.lateFps ?? null,
        requestedSpriteOpt:run.requestedSpriteOpt ?? null, effectiveSpriteOpt:run.effectiveSpriteOpt ?? null,
        onePercentLow:run.onePercentLow ?? null,
        backend:run.backend ?? null,
        msaaOff:run.glAttrs?.msaaOff ?? null,
        textureBudget:run.textureBudget ?? null,
        reuploadBytesDelta:run.reuploadBytesDelta ?? null,
        culledSolidsMean:run.culledSolidsMean ?? null,
        culledSolidsFrames:run.culledSolidsFrames ?? null,
        fps0to20:bucketFps(run,0,2), fps20to45:bucketFps(run,2,5),
        deltaFpsVsBaseline:baseline && id!==baselineId && Number.isFinite(run.avgFps) && Number.isFinite(baseline.avgFps)
          ? round(run.avgFps-baseline.avgFps) : null,
        deltaPctVsBaseline:baseline && id!==baselineId ? pct(baseline.avgFps,run.avgFps) : null};
    });
    // Actual-state grouping for the cull trios so A/B/A and B/A/B report the
    // same ON-vs-OFF contrast: group means over valid segments in sequence
    // order, contrast against the OFF mean (null when a state is absent).
    const cullStateGroups = {};
    for (const state of ["off","on"]) {
      const ids = (sequence?.length ? [...new Set(sequence)] : legacyCaseOrder)
        .filter(id => ISO_CULL_STATE[id]===state && validById[id]);
      const vals = ids.map(id=>validById[id].avgFps).filter(Number.isFinite);
      if (!vals.length) continue;
      cullStateGroups[state] = {ids, count:vals.length,
        meanAvgFps:round(vals.reduce((a,b)=>a+b,0)/vals.length),
        firstId:ids[0], lastId:ids.at(-1)};
    }
    const cullContrast = cullStateGroups.off && cullStateGroups.on
      ? {onMeanAvgFps:cullStateGroups.on.meanAvgFps, offMeanAvgFps:cullStateGroups.off.meanAvgFps,
         onMinusOffFps:round(cullStateGroups.on.meanAvgFps-cullStateGroups.off.meanAvgFps),
         onMinusOffPctVsOff:pct(cullStateGroups.off.meanAvgFps,cullStateGroups.on.meanAvgFps)}
      : null;
    const notes = [];
    const spriteModes = new Set(runs.filter(run=>run?.valid && run.effectiveSpriteOpt)
      .map(run=>run.effectiveSpriteOpt));
    if (spriteModes.size > 1) notes.push('spriteopt-mode-mixed');
    // The 5% gate is decided on the unrounded drift: a rounded 5.00% display
    // value must never pass a 5.001% measurement. `valid` only proves the
    // pair ran with consistent modes; `performanceCredible` additionally
    // requires every sequence segment to have a valid measurement and the
    // unrounded drift to pass, so a 9.87% run or a missing/invalid B stays
    // complete-process evidence but is never readable as comparable performance.
    const rawDriftPct = baseline && final && Number.isFinite(baseline.avgFps) && baseline.avgFps>0 && Number.isFinite(final.avgFps)
      ? (final.avgFps-baseline.avgFps)/Math.abs(baseline.avgFps)*100 : null;
    const baselineDriftPct = rawDriftPct === null ? null : round(rawDriftPct);
    const within5PctDrift = rawDriftPct !== null && Math.abs(rawDriftPct) <= BASELINE_DRIFT_THRESHOLD * 100;
    if (!baseline || !final) notes.push("missing-baseline-pair");
    else if (rawDriftPct !== null && Math.abs(rawDriftPct)/100 > BASELINE_DRIFT_THRESHOLD) notes.push("baseline-drift");
    const modeMismatches = runs.filter(run=>run?.requestedSpriteOpt!=null && run?.effectiveSpriteOpt!=null &&
        run.effectiveSpriteOpt!==run.requestedSpriteOpt).map(run=>run.id);
    const valid = !!(baseline && final) && spriteModes.size<=1 &&
        !runs.some(run=>run?.valid && run?.requestedSpriteOpt!=null &&
          run?.effectiveSpriteOpt!=null && run.effectiveSpriteOpt!==run.requestedSpriteOpt);
    const complete = sequence?.length
      ? sequence.every(id => validById[id])
      : !!(baseline && final);
    return {baselineId, finalId: final?.id ?? null,
      baseline:baseline ? {avgFps:baseline.avgFps ?? null, lateFps:baseline.lateFps ?? null,
        onePercentLow:baseline.onePercentLow ?? null} : null,
      baselineFinal:final ? {avgFps:final.avgFps ?? null, lateFps:final.lateFps ?? null,
        onePercentLow:final.onePercentLow ?? null} : null,
      baselineDriftPct, baselineDriftPctRaw:rawDriftPct, driftThresholdPct: BASELINE_DRIFT_THRESHOLD * 100, within5PctDrift,
      complete, performanceCredible:valid && complete && within5PctDrift,
      cases, cullStateGroups:Object.keys(cullStateGroups).length ? cullStateGroups : null, cullContrast,
      notes, modeMismatches, valid};
  }

  // M5-63: 10-minute (600s) sustained full-load acceptance summary. Computes
  // overall FPS, 1% low, frame interval percentiles, 10 one-minute buckets,
  // and late-stage decay against the strict 5% drift threshold.
  function summarizeLongRun({intervals = [], worldSamples = [], prepareSamples = [], submitSamples = [],
      callbackSamples = [], outsideSamples = [], callsSum = 0, callsCount = 0,
      instancesSum = 0, instancesCount = 0, peakTextureBytes = null, textureBudget = null,
      maxIntervalAtSec = null, rowsLengthEnd = null, rowsLengthMax = null,
      uploadByKindDelta = null, elapsedStart = 0, gameElapsedStart = null, gameElapsedEnd = null,
      diagnostics = null,
      buckets = [], durationMs = LONG_RUN_DURATION_MS, bucketMs = LONG_RUN_BUCKET_MS,
      elapsedMs = 0, countersStart = null, countersEnd = null, glAttrs = null,
      requestedMsaa = 1, requestedSpriteOpt = "optimized", autoRun = null,
      device = null, wakeLock = null, loadSummary = null, pollCost = null, invalidReasons = []} = {}) {
    const validIntervals = intervals.filter(dt => Number.isFinite(dt) && dt > 0);
    const mean = arr => arr.length ? arr.reduce((a,b) => a+b, 0) / arr.length : null;
    const fpsOf = arr => arr.length ? round(1000 / mean(arr)) : null;
    const onePctLow = arr => {
      if (!arr.length) return null;
      const sorted = [...arr].sort((a,b) => b-a);
      const worst = sorted.slice(0, Math.max(1, Math.ceil(sorted.length * .01)));
      return round(1000 / mean(worst));
    };
    const pctWithMax = arr => {
      if (!arr.length) return null;
      const sorted = [...arr].sort((a,b) => a-b);
      const at = p => round(sorted[Math.ceil(sorted.length * p) - 1]);
      return {p50:at(.5), p95:at(.95), p99:at(.99), max:round(sorted[sorted.length - 1])};
    };
    const pct5095 = arr => {
      const valid = (arr || []).filter(Number.isFinite);
      if (!valid.length) return null;
      const sorted = [...valid].sort((a,b) => a-b);
      const at = p => round(sorted[Math.ceil(sorted.length * p) - 1]);
      return {p50:at(.5), p95:at(.95)};
    };
    const bucketRows = buckets.map((b, i) => {
      const dts = (b.dts || []).filter(dt => Number.isFinite(dt) && dt > 0);
      const prep = (b.prepares || []).filter(Number.isFinite);
      const sub = (b.submits || []).filter(Number.isFinite);
      const hasUp = b.uploadByKindDelta && Object.keys(b.uploadByKindDelta).length > 0;
      return {minute: i + 1, fromSec: Math.round(i * bucketMs / 1000),
        toSec: Math.round((i + 1) * bucketMs / 1000),
        samples: dts.length, polls: b.polls || 0,
        avgFps: fpsOf(dts), onePercentLow: onePctLow(dts),
        intervalMs: pctWithMax(dts),
        maxIntervalAtSec: b.maxIntervalAtSec ?? null,
        callbackMs: pct5095(b.callbacks),
        outsideCallbackMs: pct5095(b.outsides),
        prepareMs: pctWithMax(prep),
        submitMs: pctWithMax(sub),
        over25: dts.filter(dt => dt > 25).length,
        over50: dts.filter(dt => dt > 50).length,
        rowsLength: b.rowsLengthEnd != null || b.rowsLengthMax != null
          ? {end:b.rowsLengthEnd ?? null, max:b.rowsLengthMax ?? null} : null,
        peakTextureBytes: b.peakTextureBytes ?? null,
        reuploadBytesDelta: Number.isFinite(b.reuploadBytesDelta) ? b.reuploadBytesDelta : null,
        uploadByKindDelta: hasUp ? {...b.uploadByKindDelta} : {},
        enemyTypes: b.enemyTypes ? {...b.enemyTypes} : null,
        topUpCount: b.topUpCount ?? null,
        topUpDelta: b.topUpDelta ?? null,
        minTaggedHp: b.minTaggedHp ?? null,
        player: b.player ? [...b.player] : null,
        playerBounds: b.playerBounds ? {...b.playerBounds} : null,
        gameElapsed: b.gameElapsedStart != null || b.gameElapsedEnd != null
          ? {start:b.gameElapsedStart ?? null, end:b.gameElapsedEnd ?? null} : null};
    });
    const avgFps = fpsOf(validIntervals);
    const onePercentLow = onePctLow(validIntervals);
    const intervalMs = pctWithMax(validIntervals);
    const worldMs = pctWithMax(worldSamples.filter(Number.isFinite));
    const prepareMs = pctWithMax(prepareSamples.filter(Number.isFinite));
    const submitMs = pctWithMax(submitSamples.filter(Number.isFinite));
    const callbackMs = pct5095(callbackSamples);
    const outsideCallbackMs = pct5095(outsideSamples);
    const texture = textureDelta(countersStart, countersEnd);
    const gameElapsed = gameElapsedStart != null || gameElapsedEnd != null ? {
      start: gameElapsedStart ?? null,
      end: gameElapsedEnd ?? null,
      delta: Number.isFinite(gameElapsedStart) && Number.isFinite(gameElapsedEnd)
        ? round(gameElapsedEnd - gameElapsedStart) : null
    } : null;
    const bucketFps = list => {
      const vals = list.map(b => b?.avgFps).filter(Number.isFinite);
      return vals.length ? round(mean(vals)) : null;
    };
    const earlyFps = bucketFps(bucketRows.slice(0, 2));
    const midFps = bucketFps(bucketRows.slice(Math.floor(bucketRows.length / 2) - 1, Math.floor(bucketRows.length / 2) + 1));
    const lateFps = bucketFps(bucketRows.slice(-2));
    const firstMinuteFps = bucketRows[0]?.avgFps ?? null;
    const lastMinuteFps = bucketRows[bucketRows.length - 1]?.avgFps ?? null;
    const driftPct = (from, to) => Number.isFinite(from) && Number.isFinite(to) && from > 0
      ? round(((to - from) / from) * 100) : null;
    const lateVsEarlyDriftPct = driftPct(earlyFps, lateFps);
    const lastVsFirstDriftPct = driftPct(firstMinuteFps, lastMinuteFps);
    const decayNotes = [];
    if (lateVsEarlyDriftPct !== null && Math.abs(lateVsEarlyDriftPct) > BASELINE_DRIFT_THRESHOLD * 100)
      decayNotes.push("late-vs-early-drift-over-5pct");
    if (lastVsFirstDriftPct !== null && Math.abs(lastVsFirstDriftPct) > BASELINE_DRIFT_THRESHOLD * 100)
      decayNotes.push("last-vs-first-drift-over-5pct");
    const within5PctDrift = lateVsEarlyDriftPct !== null && lastVsFirstDriftPct !== null &&
      Math.abs(lateVsEarlyDriftPct) <= BASELINE_DRIFT_THRESHOLD * 100 &&
      Math.abs(lastVsFirstDriftPct) <= BASELINE_DRIFT_THRESHOLD * 100;
    const reasons = [...invalidReasons];
    const reasonsSet = new Set(reasons);
    const addReason = r => { if (!reasonsSet.has(r)) { reasonsSet.add(r); reasons.push(r); } };
    if (!validIntervals.length || elapsedMs < durationMs - 1500) addReason("incomplete-or-stalled");
    if (intervalMs && intervalMs.max > 1000) addReason("frame-stall-over-1s");
    if (bucketRows.some(b => !b.samples || !b.polls)) addReason("bucket-missing");
    const valid = reasons.length === 0;
    return {revision:"m563-10m-v1", createdAt:new Date().toISOString(),
      preset:"overrun", combatSeed:543, durationMs, bucketMs,
      elapsedSec:round(elapsedMs / 1000), wallSec:round(elapsedMs / 1000),
      elapsedStart:Number.isFinite(elapsedStart) ? elapsedStart : 0,
      ...(gameElapsed ? {gameElapsed} : {}),
      requestedMsaa, requestedSpriteOpt, autoRun, glAttrs, device, wakeLock, loadSummary,
      samples:validIntervals.length, avgFps, onePercentLow, intervalMs,
      maxIntervalAtSec:maxIntervalAtSec ?? null,
      over25:validIntervals.filter(dt => dt > 25).length,
      over50:validIntervals.filter(dt => dt > 50).length,
      worldMs, callbackMs, outsideCallbackMs, prepareMs, submitMs,
      rowsLength:rowsLengthEnd != null || rowsLengthMax != null
        ? {end:rowsLengthEnd ?? null, max:rowsLengthMax ?? null} : null,
      uploadByKindDelta:uploadByKindDelta ? {...uploadByKindDelta} : {},
      ...(diagnostics ? {diagnostics} : {}),
      callsMean:callsCount ? round(callsSum / callsCount) : null,
      instancesMean:instancesCount ? round(instancesSum / instancesCount) : null,
      peakTextureBytes, textureBudget,
      reuploadBytesDelta:texture?.reuploadBytesDelta ?? null, texture,
      buckets:bucketRows,
      decay:{earlyFps, midFps, lateFps, firstMinuteFps, lastMinuteFps,
        lateVsEarlyDriftPct, lastVsFirstDriftPct,
        driftThresholdPct:BASELINE_DRIFT_THRESHOLD * 100, within5PctDrift, notes:decayNotes},
      targets:valid ? {extreme45:avgFps >= 45, normal51:avgFps >= 51, late47:lateFps !== null && lateFps >= 47,
        zeroReuploads:texture?.reuploadBytesDelta === 0, within5PctDrift} : null,
      ...(pollCost ? {pollCost} : {}),
      complete:valid, valid, invalidReasons:reasons};
  }

  const STRESS_ISOLATIONS = Object.freeze([
    {id:"baseline-layered", label:"基準（分層結界）", patch:{}},
    {id:"barrier-original", label:"結界原版", patch:{deliveryBarrier:"original"}},
    {id:"barrier-off", label:"結界隔離", patch:{deliveryBarrier:"off"}},
    {id:"no-array", label:"隔離靈陣", patch:{array:false}},
    {id:"no-accents", label:"隔離罩層施法圖", patch:{accents:false}},
    {id:"no-airparticles", label:"隔離空中粒子", patch:{airParticles:false}},
    {id:"fx-canvas", label:"粒子 Canvas 圖集", patch:{fxBatch:"canvas"}},
    {id:"fx-bitmap", label:"粒子 Bitmap 圖集", patch:{fxBatch:"bitmap"}},
    {id:"no-rain", label:"隔離雨絲", patch:{rain:false}},
    {id:"player-full", label:"主角全解析度", patch:{playerTexture:"full"}},
    {id:"player-half", label:"主角半解析度", patch:{playerTexture:"half"}},
    {id:"terrain-projected", label:"地形投影高度候選（僅 Canvas）", patch:{terrainCache:"projected"}},
    {id:"terrain-repaint", label:"地形移動重畫候選（僅 Canvas）", patch:{terrainCache:"repaint"}},
    {id:"no-damage-text", label:"隔離傷害數字", patch:{damageText:"off"}},
    {id:"no-lighting", label:"隔離光照", patch:{lighting:"off"}},
    {id:"no-ui-shadows", label:"隔離 HUD 陰影", patch:{uiShadows:"off"}},
    {id:"resolution-full-a", label:"Resolution 100% A", patch:{resolution:1}},
    {id:"resolution-75", label:"Resolution 75%", patch:{resolution:0.75}},
    {id:"resolution-full-b", label:"Resolution 100% B", patch:{resolution:1}},
    {id:'baseline-layered-tail', label:'收尾基準', patch:{}}
  ]);

  function gpuTimingStats(gpu, supported, disjoint) {
    const times = Array.isArray(gpu) ? gpu.filter(value => Number.isFinite(value)).sort((a,b) => a-b) : [];
    const at = p => times.length ? round(times[Math.min(times.length-1, Math.ceil(times.length*p)-1)]) : null;
    return {supported:supported === true, samples:times.length, p50Ms:at(.5), p95Ms:at(.95),
      maxMs:times.length ? round(times[times.length-1]) : null, disjoint:disjoint ?? null};
  }

  function summarizeStressPhase({id = null, label = null, patch = null, frame = {}, hdRows = null,
      hdBackend = null, config = {}, load = null, loadStart = null, countersStart = null, countersEnd = null,
      expectedSkills = null, expectedBoss = false, collectFrames = STRESS_COLLECT_FRAMES, expectPlayerCache = true,
      hidden = false, timedOut = false, interrupted = false} = {}) {
    const rows = Array.isArray(hdRows) ? hdRows : [];
    const finite = values => values.filter(value => Number.isFinite(value));
    const world = finite(rows.map(row => row?.worldMs));
    const upload = finite(rows.map(row => row?.uploadBytes));
    const buffer = finite(rows.map(row => row?.bufferBytes));
    const meanOf = values => values.length ? round(values.reduce((sum,value) => sum+value,0)/values.length) : null;
    const p95Of = values => {
      if (!values.length) return null;
      const sorted = [...values].sort((a,b) => a-b);
      return round(sorted[Math.ceil(sorted.length*.95)-1]);
    };
    const uploadByKind = {};
    for (const row of rows) for (const [kind,bytes] of Object.entries(row.uploadByKind || {}))
      if (Number.isFinite(bytes)) uploadByKind[kind] = (uploadByKind[kind] || 0) + bytes;
    const skillLedger = buildSkillLedger({start:loadStart, end:load, uploadByKind});
    const reasons = [];
    if (timedOut) reasons.push("timeout");
    if (hidden) reasons.push("document-hidden");
    if (interrupted) reasons.push("run-interrupted");
    if (!frame.samples || frame.samples < collectFrames) reasons.push("insufficient-samples");
    if (hdBackend !== null && hdBackend !== undefined && hdBackend !== "HD-2D") reasons.push("hd-backend-not-active");
    if (!rows.length) reasons.push("hd-rows-missing");
    else if (rows.length < collectFrames*.75) reasons.push("insufficient-hd-rows");
    if (!load || !Number.isFinite(load.enemies) || load.enemies < 1) reasons.push("load-missing");
    if (expectedBoss && load?.boss !== true) reasons.push("boss-missing");
    if (expectedSkills) {
      for (const [skill,rank] of Object.entries(expectedSkills)) {
        if ((load?.levels?.[skill] ?? 0) !== rank) { reasons.push("skill-level-mismatch"); break; }
      }
      for (const skill of STRESS_CAST_GATED) {
        if (!(skill in expectedSkills)) continue;
        const row = skillLedger.find(entry => entry.skill === skill);
        if (!row || !((row.casts || 0) + (row.fxEvents || 0) > 0)) { reasons.push("skill-inactive"); break; }
      }
    }
    const texture = textureDelta(countersStart, countersEnd);
    const intervals = finite(rows.map(row => row.dt)).filter(dt => dt > 0);
    if (rows.some(row => row.backend && row.backend !== "HD-2D")) reasons.push("hd-interrupted");
    if (texture?.allUploadBytes < 0 || texture?.uploadsDelta < 0) reasons.push("counters-reset");
    if (expectPlayerCache && texture && Number.isFinite(texture.playerReuploadBytesDelta) && rows.length > 0 &&
        texture.playerReuploadBytesDelta/rows.length > 98304) reasons.push("player-reupload-high");
    const deduped = [...new Set(reasons)];
    // terrainCache is consumed only by the Canvas 2D ground path; in HD-2D
    // the floor is published per stage, so the isolation measures nothing.
    // Keep the run (counters are real) but say so in the exported JSON.
    const notApplicable = patch?.terrainCache && hdBackend === "HD-2D"
      ? "terrainCache only affects the Canvas 2D ground path (renderer.drawGroundBase); HD-2D uses the per-stage publish*Floor path"
      : null;
    return {id, label, patch:patch || {}, samples:frame.samples || 0, backend:hdBackend ?? null,
      fps:frame.fps ?? null, p95IntervalMs:frame.intervalMs?.p95 ?? null,
      portWorldMsP95:frame.worldMs?.p95 ?? null, hdRows:rows.length,
      hdFps:intervals.length ? round(1000*intervals.length/intervals.reduce((a,b)=>a+b,0)) : null,
      callsMean:meanOf(rows.map(row=>row.calls)), batchesMean:meanOf(rows.map(row=>row.batches)),
      culledSolidsMean:meanOf(finite(rows.map(row=>row.culledSolids))),
      bufferMeanBytes:meanOf(buffer), bufferP95Bytes:p95Of(buffer),
      bufferMaxBytes:buffer.length ? Math.max(...buffer) : null, bufferSamples:buffer.length,
      prepareP95Ms:p95Of(finite(rows.map(row=>row.prepareMs))), submitP95Ms:p95Of(finite(rows.map(row=>row.submitMs))),
      hdWorldMeanMs:meanOf(world), hdWorldP95Ms:p95Of(world),
      uploadMeanBytes:upload.length ? Math.round(upload.reduce((sum,value) => sum+value,0)/upload.length) : null,
      uploadTotalBytes:upload.length ? upload.reduce((sum,value) => sum+value,0) : null,
      uploadByKind,
      load:load ? {enemies:load.enemies ?? null, projectiles:load.projectiles ?? null,
        enemyBullets:load.enemyBullets ?? null, boss:load.boss === true,
        levels:load.levels ?? null, skillCasts:load.skillCasts ?? null,
        skillFxEvents:load.skillFxEvents ?? null, skillObjects:load.skillObjects ?? null} : null,
      skillLedger, texture,
      ...(notApplicable && {notApplicable}),
      valid:deduped.length === 0, invalidReasons:deduped};
  }

  // Assign drained timing pairs to buckets by each pair's own sample time
  // (entry clock, same domain as HD row wallAt), trimming to the sampled
  // window [startedAtMs, startedAtMs+sustainedMs] like iso HD rows. Counts
  // legitimately differ from HD rows/heartbeat: a pair is emitted for the
  // previous frame when the next ends, inspected frames and invalidated
  // (hidden/mode-change) pairs are excluded, and HD rows are trimmed by
  // retention — timing counts are never rescaled to fake equality. Pairs
  // without a timestamp (foreign mocks) fall back to the drain moment.
  function assignTimingDrain(timingBuckets, drained, startedAtMs, sustainedMs, bucketCount, drainNowMs) {
    if (!timingBuckets || !drained || !Number.isFinite(startedAtMs) || !Number.isFinite(sustainedMs)) return 0;
    const callbacks = drained.callback || [], ats = drained.at || [];
    let assigned = 0;
    for (let i = 0; i < callbacks.length; i++) {
      if (!Number.isFinite(callbacks[i])) continue;
      const at = Number.isFinite(ats[i]) ? ats[i] : drainNowMs;
      if (!Number.isFinite(at)) continue;
      const sec = (at - startedAtMs) / 1000;
      if (sec < 0 || sec > sustainedMs / 1000) continue;
      const index = Math.min(bucketCount - 1, Math.max(0, Math.floor(sec / 10)));
      const bucket = timingBuckets[index];
      if (!bucket) continue;
      bucket.callback.push(callbacks[i]);
      if (Number.isFinite(drained.outside?.[i])) bucket.outside.push(drained.outside[i]);
      if (Number.isFinite(drained.entryLag?.[i])) bucket.entryLag.push(drained.entryLag[i]);
      assigned++;
    }
    return assigned;
  }

  // One 180 s main window, ten balanced 18 s cycles. A/C are controls.
  // Use actual callback entry, never the later 500 ms drain time.
  function criticalControl() {
    const order="ACBCBABACBCACABABC", scheduled=[];
    const seconds=Array.from({length:180},()=>[0,0,0]);
    let start=Infinity, prior=0, intact=true, paired=0;
    const arm=i=>order[i%order.length];
    return {
      scheduled,
      begin(at){start=at;},
      select(seq,entry) {
        if (prior ? seq-prior<9 || seq-prior>15 : seq!==5) intact=false;
        prior=seq;
        const ms=entry-start, i=Math.floor(ms/1000);
        // Allow the next-entry poll to finish before returning to control.
        if (i<0 || i>=180 || arm(i)!=="B" || ms%1000>=900) return false;
        scheduled.push({seq,entry,i});
        return true;
      },
      observe(entry,callback,interval) {
        const i=Math.floor((entry-start)/1000), s=seconds[i];
        if (!s) return;
        s[0]++; s[1]+=interval; s[2]+=callback;
        const next=scheduled[paired];
        if (next && entry===next.entry) {
          next.callback=callback; next.interval=interval; paired++;
        }
      },
      finish(probe) {
        const rows=probe.rows, hits=new Array(180).fill(0);
        const reasons=[], changes=[];
        if (!intact || !rows.length || rows.length!==scheduled.length || paired!==rows.length ||
            !rows.every((r,j)=>{
              const t=scheduled[j];
              hits[t.i]++;
              return r.seq===t.seq && r.entry===t.entry &&
                Math.abs(r.nextRaf-r.raf-t.interval)<.001 &&
                Math.abs(r.callbackEnd-r.entry-t.callback)<.001 &&
                Math.floor((r.nextEntry-start)/1000)===t.i;
            })) reasons.push("pair");
        if (seconds.some(([n],i)=>n<3 || (arm(i)==="B" && !hits[i]))) reasons.push("coverage");
        if (!probe.fenceSupported || probe.fenceFailures || probe.issued!==rows.length ||
            rows.some(r=>r.queue==null)) reasons.push("fence");
        const mean=(from,to,arms,k)=>{
          let n=0,total=0;
          for(let i=from;i<to;i++)if(arms.includes(arm(i))){
            n+=seconds[i][0]; total+=seconds[i][k];
          }
          return n ? total/n : null;
        };
        const compare=(name,a,b)=>{
          const pct=a>0 && b>0 ? 100*(a-b)/b : null;
          changes.push([name,pct]);
          if(!Number.isFinite(pct) || Math.abs(pct)>5) reasons.push(name);
        };
        for(const k of [1,2]){
          const metric=k===1?"interval":"callback";
          for(let j=0;j<=10;j++){
            const from=j===10?0:j*18, to=j===10?180:from+18;
            const a=mean(from,to,"A",k), b=mean(from,to,"B",k), c=mean(from,to,"C",k);
            const name=metric+"-"+(j===10?"all":j);
            compare(name+"-C/A",c,a);
            compare(name+"-B/off",b,a&&c?(a+c)/2:null);
          }
          compare(metric+"-late/early",mean(90,180,"AC",k),mean(0,90,"AC",k));
        }
        return {order,seconds,hits,changes,reasons,accepted:probe.valid && !reasons.length};
      }
    };
  }

  // O(frames + samples), after the main window. Match the browser timestamp
  // first, then check the independent HD wall clock and adjacent interval.
  function verifyCriticalPath(probe, frames, run, duration, scheduled=null) {
    if (!probe?.rows?.length || probe.reason || probe.rows.length>2048 || !Number.isFinite(probe.startAt) ||
        !Number.isInteger(run) || !Number.isFinite(duration) || duration<=0 || duration>180000 ||
        probe.issued!==probe.deleted+probe.lost || probe.lost) return false;
    const collection=scheduled ? ["collectStart","gemsStart","gemsEnd","actorsStart","actorsEnd","collectEnd"] : [];
    const times=["entry","updateEnd","worldStart",...collection,"prepareStart","sortStart","sortEnd",
      "hintEnd","traversalEnd","ready","submitEnd","worldEnd","hudEnd","callbackEnd","diagnosticEnd","nextEntry"];
    const buckets=new Array(Math.ceil(duration/10000)).fill(0);
    let i=0, prior=null, index=0;
    for (const r of probe.rows) {
      const planned=scheduled?.[index++];
      while (i<frames.length && frames[i].now<r.raf) i++;
      const f=frames[i], after=frames[i+1];
      if (!f || !after || f.now!==r.raf || after.now!==r.nextRaf || r.nextRaf<=r.raf ||
          after.dt!==r.nextRaf-r.raf || r.run!==run ||
          r.entry<probe.startAt || r.nextEntry>probe.startAt+duration ||
          !(r.submitEnd<=f.wallAt && f.wallAt<=r.worldEnd+.001) ||
          !times.every((key,j)=>Number.isFinite(r[key]) && (!j || r[key]+.001>=r[times[j-1]])) ||
          ![r.tick,r.seq,r.worldFrame,r.camX,r.camY,r.x,r.z,r.width,r.height,r.visibleSprites,
            r.visibleSolids,r.outsideSolids,r.instances,r.portraits,r.batches,r.calls,r.uploadBytes,r.textureBytes].every(Number.isFinite) ||
          r.visibleSprites>r.objects || r.visibleSolids+r.outsideSolids>r.objects ||
          !(r.width>0 && r.height>0 && r.textureBytes>0 && r.textureBytes<=100663296) ||
          (scheduled ? !planned || planned.seq!==r.seq || planned.entry!==r.entry : !prior && r.seq!==5) ||
          (prior && (r.seq-prior.seq<9 || (!scheduled && r.seq-prior.seq>15) ||
            r.tick-prior.tick!==r.seq-prior.seq || r.worldFrame-prior.worldFrame!==r.seq-prior.seq)) ||
          !Array.isArray(r.passes) || r.passes.length!==7 || r.passes.reduce((a,b)=>a+b,0)!==r.objects ||
          r.tileX!==f.shadowTile?.[0] || r.tileZ!==f.shadowTile?.[1] || r.refresh!==f.shadowRefresh ||
          r.tileX!==Math.round(r.x/256)*256 || r.tileZ!==Math.round(r.z/256)*256 ||
          r.calls!==f.calls || r.batches!==f.batches || r.uploadBytes!==f.uploadBytes ||
          r.textureBytes!==f.textureBytes || ![null,"pending","signaled"].includes(r.queue) ||
          (r.queue!==null && !(probe.fenceSupported && Number.isFinite(r.fenceAt) && Number.isFinite(r.pollEnd) &&
            r.fenceAt>=r.submitEnd && r.fenceAt<=r.worldEnd+.001 && r.pollEnd>=r.nextEntry))) return false;
      r.wallAt=f.wallAt;
      buckets[Math.floor((r.entry-probe.startAt)/10000)]++;
      prior=r;
    }
    probe.buckets=buckets;
    return buckets.every(n=>n>0);
  }

  // S4 general stress only. Prove the selected state from rendered frames,
  // never from the toggle caption, a mean layer count or the last frame.
  function mistProof(rows, off) {
    const uniform = key => rows.length && rows.every(r=>r[key]===rows[0][key]) ? rows[0][key] ?? null : null;
    const mistLayers = uniform("mistLayers"), v1MistOff = uniform("v1MistOff");
    const clean = rows.every(r=>r.backend==="HD-2D" && !r.isoCase && !r.renderCase &&
      r.c1aOn===false && r.c1bOn===false && r.c2On===false && r.culledSolids===0 &&
      r.glAttrs?.samples===0 && r.textureBudget===100663296 && r.textureBytes>0 && r.textureBytes<=r.textureBudget);
    return {rows:rows.length, mistLayers, v1MistOff, clean:!!rows.length && clean,
      ok:clean && typeof off==="boolean" && v1MistOff===off && mistLayers===(off ? 0 : 3)};
  }

  function summarizeSustainedStress({samples = [], rows = [], startedAtMs = 0, bucketCount = 6, timingBuckets = null, mistOff} = {}) {
    const meanOf = values => {
      const finite = values.filter(value => Number.isFinite(value));
      return finite.length ? round(finite.reduce((sum,value) => sum+value,0)/finite.length) : null;
    };
    const pct5095 = values => {
      const valid = (values || []).filter(Number.isFinite);
      if (!valid.length) return null;
      const sorted = [...valid].sort((a,b) => a-b);
      const at = p => round(sorted[Math.ceil(sorted.length*p)-1]);
      return {p50:at(.5), p95:at(.95)};
    };
    const playerBoundsOf = list => {
      let bounds = null;
      for (const sample of list) {
        const pos = sample?.player;
        if (!Array.isArray(pos) || !Number.isFinite(pos[0]) || !Number.isFinite(pos[1])) continue;
        bounds ??= {minX:pos[0], maxX:pos[0], minY:pos[1], maxY:pos[1]};
        bounds.minX = Math.min(bounds.minX, pos[0]); bounds.maxX = Math.max(bounds.maxX, pos[0]);
        bounds.minY = Math.min(bounds.minY, pos[1]); bounds.maxY = Math.max(bounds.maxY, pos[1]);
      }
      return bounds;
    };
    const meanBytes = values => {
      const finite = values.filter(value => Number.isFinite(value));
      return finite.length ? Math.round(finite.reduce((sum,value) => sum+value,0)/finite.length) : null;
    };
    const bucketSec = 10;
    const buckets = Array.from({length:bucketCount}, (_,index) => {
      const fromSec = index*bucketSec, toSec = fromSec+bucketSec;
      const inWindow = sec => sec >= fromSec && (index === bucketCount-1 ? sec <= toSec : sec < toSec);
      const ss = samples.filter(sample => Number.isFinite(sample.tSec) && inWindow(sample.tSec));
      const rr = rows.filter(row => Number.isFinite(row.wallAt) && inWindow((row.wallAt-startedAtMs)/1000));
      const kindSums = {};
      for (const row of rr) for (const [kind,bytes] of Object.entries(row.uploadByKind || {}))
        if (Number.isFinite(bytes)) kindSums[kind] = (kindSums[kind] || 0) + bytes;
      const uploadByKindMean = Object.fromEntries(Object.entries(kindSums)
        .map(([kind,bytes]) => [kind, rr.length ? Math.round(bytes/rr.length) : 0]).filter(([,bytes]) => bytes > 0));
      const dt = rr.map(row=>row.dt).filter(v=>Number.isFinite(v) && v>0);
      const shadowReads = rr.filter(row => typeof row.shadowRefresh === 'boolean');
      const shadowTrue = shadowReads.filter(row => row.shadowRefresh).length;
      return {index, fromSec, toSec, polls:ss.length,
        fpsMean:dt.length ? round(1000*dt.length/dt.reduce((a,b)=>a+b,0)) : meanOf(ss.map(sample => sample.fps)),
        p95Mean:meanOf(ss.map(sample => sample.p95IntervalMs)),
        enemiesMean:meanOf(ss.map(sample => sample.enemies)),
        boss:ss.some(sample => sample.boss === true), hdRows:rr.length,
        uploadMeanBytes:meanBytes(rr.map(row => row.uploadBytes)), uploadByKindMean,
        textureBytesMean:meanOf(rr.map(row => row.textureBytes)),
        hdWorldMeanMs:meanOf(rr.map(row => row.worldMs)),
        // M6-S4-FRAME-WAIT-R1: per-bucket timing from already-collected rows/drains.
        // outsideCallbackMs is interval minus the preceding JS callback (includes
        // rAF/vsync wait) — never GPU time; absent drains stay null, not fabricated.
        callbackMs:pct5095(timingBuckets?.[index]?.callback),
        outsideCallbackMs:pct5095(timingBuckets?.[index]?.outside),
        rafEntryLagMs:pct5095(timingBuckets?.[index]?.entryLag),
        updateMs:pct5095(rr.map(row => row.updateMs)),
        prepareMs:pct5095(rr.map(row => row.prepareMs)),
        submitMs:pct5095(rr.map(row => row.submitMs)),
        callsMean:meanOf(rr.map(row => row.calls)),
        batchesMean:meanOf(rr.map(row => row.batches)),
        shadowRefreshFrames:shadowReads.length ? shadowTrue : null,
        shadowRefreshRate:shadowReads.length ? Math.round(shadowTrue/shadowReads.length*10000)/10000 : null,
        ...(mistOff!==undefined && {mist:mistProof(rr,mistOff)}),
        playerBounds:playerBoundsOf(ss)};
    });
    const usable = buckets.filter(bucket => bucket.polls >= 3 && bucket.fpsMean !== null);
    let trend;
    if (usable.length >= 2 && usable[0].fpsMean > 0) {
      const first = usable[0], last = usable[usable.length-1];
      const decayPct = round((last.fpsMean-first.fpsMean)/first.fpsMean*100);
      const pct = (a,b) => Number.isFinite(a) && Number.isFinite(b) && a !== 0 ? round((b-a)/Math.abs(a)*100) : null;
      let topKindGrower = null;
      for (const [kind,firstBytes] of Object.entries(first.uploadByKindMean || {})) {
        const lastBytes = last.uploadByKindMean?.[kind] ?? 0;
        const growth = pct(firstBytes, lastBytes);
        if (growth !== null && (!topKindGrower || growth > topKindGrower.growthPct))
          topKindGrower = {kind, firstMeanBytes:firstBytes, lastMeanBytes:lastBytes, growthPct:growth};
      }
      trend = {firstFps:first.fpsMean, lastFps:last.fpsMean,
        decayPct, verdict:decayPct <= -10 ? "degrading" : "stable",
        uploadChangePct:pct(first.uploadMeanBytes, last.uploadMeanBytes),
        textureBytesChangePct:pct(first.textureBytesMean, last.textureBytesMean),
        topKindGrower};
    } else trend = {firstFps:null, lastFps:null, decayPct:null, verdict:"insufficient",
      uploadChangePct:null, textureBytesChangePct:null, topKindGrower:null};
    const spanSec = rows.length > 1 && Number.isFinite(rows[0].wallAt) && Number.isFinite(rows[rows.length-1].wallAt)
      ? round((rows[rows.length-1].wallAt-rows[0].wallAt)/1000) : 0;
    return {buckets, trend, heartbeat:{rows:rows.length, spanSec}};
  }

  function imageBounds(ctx, args, namedDimensions) {
    const [w,h] = namedDimensions;
    const [x,y,dw = w,dh = h] = args.length === 8 ? args.slice(4) : args;
    const m = ctx.getTransform?.();
    if (!m) return null;
    const x0 = m.a*x + m.c*y + m.e, y0 = m.b*x + m.d*y + m.f;
    const ax = m.a*dw, ay = m.b*dw, bx = m.c*dh, by = m.d*dh;
    const left = x0 + Math.min(0,ax) + Math.min(0,bx);
    const right = x0 + Math.max(0,ax) + Math.max(0,bx);
    const top = y0 + Math.min(0,ay) + Math.min(0,by);
    const bottom = y0 + Math.max(0,ay) + Math.max(0,by);
    return Math.max(0, Math.min(ctx.canvas.width,right) - Math.max(0,left)) *
      Math.max(0, Math.min(ctx.canvas.height,bottom) - Math.max(0,top));
  }

  function createDiagnostics({sampleEvery = 60, snapshot = () => ({})} = {}) {
    const fields = ["interval","callback","outside","entryLag","update","world","ui","effects","other"];
    const series = fields.map(() => new Float32Array(WINDOW_FRAMES));
    const tags = new Array(WINDOW_FRAMES);
    const contexts = new Map();
    const counts = Object.create(null), sources = new Map(), filters = new Map(), airParticleGroups = new Map();
    const history = [], drawHistory = [];
    let config = {...defaults};
    let position = 0, length = 0, last, frame, started, frames = 0, detailedFrames = 0;
    let nextSample = 0, nextHistory = 0, section = "world", inspecting = false, intervalSum = 0;
    let damageTiming=null, longRunTiming=null, timingObserver=null;

    function begin(timestamp, entry) {
      started ??= entry;
      frame = {timestamp, entry, update:0, world:0, ui:0, effects:0};
      section = "ui";
      frames++;
      inspecting = config.detail && frames % sampleEvery === 0;
      if (inspecting) detailedFrames++;
    }
    function invalidate() { last = undefined; }
    function end(exit, tag, visible, hud) {
      if (!frame) return;
      const finished = frame;
      finished.callback = exit - finished.entry;
      finished.tag = tag;
      finished.inspected = inspecting;
      frame = undefined;
      inspecting = false;
      if (!visible) { invalidate(); return; }
      if (damageTiming) {
        if (damageTiming.canvas.length<12000) {
          damageTiming.canvas.push(finished.world+finished.ui);
          damageTiming.foreground.push(finished.ui);
          damageTiming.damage.push(finished.damage??0);
        } else damageTiming.overflow=true;
      }
      const interval = last && finished.timestamp - last.timestamp;
      if (interval > 0 && !last.inspected && !finished.inspected) {
        const {callback, entry, timestamp, update, world, ui, effects} = last;
        const outside = Math.max(0,interval-callback);
        if (longRunTiming) {
          longRunTiming.callback.push(callback);
          longRunTiming.outside.push(outside);
          longRunTiming.entryLag.push(Math.max(0,entry-timestamp));
          // Same monotonic clock as HD row wallAt (performance.now at frame
          // entry), so sustained buckets attribute each pair to its own
          // sample time instead of the later poll/drain time.
          longRunTiming.at.push(entry);
          timingObserver?.(entry,callback,interval);
        }
        intervalSum += interval - series[0][position];
        series[0][position] = interval;
        series[1][position] = callback;
        series[2][position] = outside;
        series[3][position] = Math.max(0,entry-timestamp);
        series[4][position] = update;
        series[5][position] = world;
        series[6][position] = ui;
        series[7][position] = effects;
        series[8][position] = Math.max(0,callback-update-world-ui);
        tags[position] = last.tag;
        position = (position + 1) % WINDOW_FRAMES;
        length = Math.min(length+1, WINDOW_FRAMES);
      }
      last = finished;
      if (exit >= nextSample && length) {
        nextSample = exit + 1000;
        const p95 = percentileAt(0).p95, gap = percentileAt(2).p50;
        const label = `FPS ${Math.round(1000*length/intervalSum)} | p95 ${p95}ms | gap ${gap}ms`;
        hud?.(label);
      }
      if (exit >= nextHistory) {
        nextHistory = exit + 5000;
        history.push({wallSeconds:round((exit-started)/1000), tag, config:{...config}, frame:timing(), state:snapshot()});
        if (history.length > HISTORY_LIMIT) history.shift();
      }
    }

    const percentileAt = i => percentiles(Array.from(series[i].subarray(0,length)));
    function timing() {
      if (!length) return {samples:0};
      const [interval, callback, outside, lag, update, world, ui, effects, other] =
        fields.map((_,i) => percentileAt(i));
      const canvas = percentiles(Array.from({length}, (_,i) => series[5][i]+series[6][i]));
      return {samples:length, fps:round(1000*length/intervalSum), intervalMs:interval, callbackMs:callback,
        outsideCallbackMs:outside, rafEntryLagMs:lag, updateMs:update, worldMs:world,
        uiMs:ui, canvasJsMs:canvas, effectsWithinWorldMs:effects, otherCallbackMs:other};
    }

    function byScene() {
      const groups = new Map();
      for (let i=0;i<length;i++) {
        const tag = tags[i];
        if (!groups.has(tag)) groups.set(tag,[]);
        groups.get(tag).push(series[0][i]);
      }
      return Object.fromEntries(Array.from(groups, ([tag, values]) =>
        [tag,{samples:values.length, intervalMs:percentiles(values)}]));
    }

    function instrument(ctx, surface) {
      const previous = contexts.get(surface);
      if (!ctx || previous?.ctx === ctx) return;
      if (previous) restore(previous);
      // A browser without Canvas filters can still accept ctx.filter as a JS
      // expando. save()/restore() will not track that value on such a browser.
      const prototype = Object.getPrototypeOf(ctx);
      const data = {ctx, surface, original:new Map(), filterSupported:!!prototype && "filter" in prototype};
      contexts.set(surface,data);
      if (config.detail) wrap(data);
    }
    function restore({ctx,original}) {
      for (const [method,native] of original) {
        if (native) ctx[method] = native;
        else delete ctx[method];
      }
      original.clear();
    }
    function wrap({ctx,surface,original,filterSupported}) {
      const stateCalls = new Set(["save","restore","translate","scale","rotate","transform","setTransform"]);
      for (const method of ["drawImage","fill","stroke","fillRect","clearRect","strokeRect","fillText","strokeText",...stateCalls]) {
        const native = ctx[method];
        if (typeof native !== "function") continue;
        original.set(method,Object.hasOwn(ctx,method) ? native : null);
        ctx[method] = function(...args) {
          if (inspecting) {
            const key = `${surface}/${section}`;
            const tally = counts[key] ??= {drawImage:0, imageBoundsPixels:0, translucentBoundsPixels:0,
              offscreenImages:0, filteredImages:0, shadowedOps:0, blendedOps:0};
            tally[method] = (tally[method] || 0) + 1;
            if (this.shadowBlur > 0 && !stateCalls.has(method)) tally.shadowedOps++;
            const blend = this.globalCompositeOperation || "source-over";
            if (blend !== "source-over" && !stateCalls.has(method)) tally.blendedOps++;
            if (method === "drawImage") {
              const source = args[0];
              const w = source.naturalWidth ?? source.width, h = source.naturalHeight ?? source.height;
              const pixels = imageBounds(this, args.slice(1), [w,h]);
              const boundsPixels = Math.round(pixels || 0);
              tally.imageBoundsPixels += boundsPixels;
              // RGBA images and offscreen canvases may have per-pixel alpha at globalAlpha=1.
              if (this.globalAlpha < 1 || source.naturalWidth !== undefined || section !== "map")
                tally.translucentBoundsPixels += boundsPixels;
              if (pixels === 0) tally.offscreenImages++;
              if (section === "particlesAir") {
                const particle = particleSources.get(source);
                if (particle) {
                  const key = `${particle.kind}/${particle.sourceType}/${blend}`;
                  let group = airParticleGroups.get(key);
                  if (!group) {
                    group = {...particle,blend,draws:0,boundsPixels:0,offscreenDraws:0};
                    airParticleGroups.set(key,group);
                  }
                  group.draws++;
                  group.boundsPixels += boundsPixels;
                  if (pixels === 0) group.offscreenDraws++;
                }
              }
              if (filterSupported) {
                const filter = String(this.filter || "none").trim();
                if (filter && filter !== "none") {
                  tally.filteredImages++;
                  const key = `${surface}/${filter}`;
                  if (filters.has(key) || filters.size < 24) filters.set(key,(filters.get(key) || 0)+1);
                }
              }
              const url = source.currentSrc || source.src;
              if (url && (sources.has(url) || sources.size < 192)) {
                const item = sources.get(url) || {width:w,height:h,draws:0, boundsPixels:0, peakBoundsPixels:0};
                item.draws++;
                item.boundsPixels += boundsPixels;
                item.peakBoundsPixels = Math.max(item.peakBoundsPixels, boundsPixels);
                sources.set(url,item);
              }
            }
          }
          return native.apply(this,args);
        };
      }
    }

    function configure(options) {
      const next = {...defaults,...options};
      if (![null,50,53,200,512].includes(next.gems) || ![null,1,5].includes(next.rank) ||
          ![.5,...Object.values(RENDER_CASES)].includes(next.resolution) ||
          (next.renderCase != null && RENDER_CASES[next.renderCase] !== next.resolution))
        throw new RangeError("Unsupported diagnostic fixture");
      for (const [key, [, ...values]] of Object.entries(comparisons)) {
        if (!values.includes(next[key])) throw new RangeError(`Unsupported diagnostic comparison: ${key}`);
      }
      for (const key of ["hold","detail","rain","array","accents","airParticles","deliveryReading"]) next[key] = Boolean(next[key]);
      if (next.gems !== null || next.rank !== null) next.hold = true;
      if (next.stressLoad && next.stressLoad !== "off") {
        const preset = STRESS_PRESETS[next.stressLoad];
        next.gems = preset.gems; next.rank = preset.rank;
        next.hold = false; next.deliveryReading = true;
      }
      if (detailedFrames) {
        drawHistory.push({config:{...config}, tag:last?.tag, frame:timing(), draw:drawReport()});
        if (drawHistory.length > 24) drawHistory.shift();
      }
      if (next.detail !== config.detail) {
        for (const data of contexts.values()) next.detail ? wrap(data) : restore(data);
      }
      config = Object.freeze(next);
      length = position = detailedFrames = 0;
      series[0].fill(0);
      intervalSum = 0;
      for (const key of Object.keys(counts)) delete counts[key];
      sources.clear();
      filters.clear();
      airParticleGroups.clear();
      invalidate();
      return config;
    }

    function drawReport() {
      return {sampledFrames:detailedFrames, passes:{...counts},
        airParticleGroups:[...airParticleGroups.values()].sort((a,b) => b.boundsPixels-a.boundsPixels),
        filterSupport:Object.fromEntries([...contexts].map(([surface,data]) => [surface,data.filterSupported])),
        filters:Object.fromEntries(filters), sources:[...sources].sort((a,b) => b[1].boundsPixels-a[1].boundsPixels).slice(0,25)};
    }

    return {begin,end,invalidate,configure,instrument,
      get config() { return config; },
      currentFps: () => length ? round(1000*length/intervalSum) : null,
      startLongRunTiming(observe){timingObserver=observe;longRunTiming={callback:[],outside:[],entryLag:[],at:[]};},
      drainLongRunTiming(){
        if (!longRunTiming) return {callback:[],outside:[],entryLag:[],at:[]};
        const out=longRunTiming;
        longRunTiming={callback:[],outside:[],entryLag:[],at:[]};
        return out;
      },
      stopLongRunTiming(){longRunTiming=timingObserver=null;},
      startDamageTiming(){damageTiming={canvas:[],foreground:[],damage:[],overflow:false};},
      finishDamageTiming(){
        if (!damageTiming) return null;
        const {canvas,foreground,damage,overflow}=damageTiming;
        damageTiming=null;
        const summarize=values=>values.length ? {
          mean:round(values.reduce((sum,value)=>sum+value,0)/values.length),...percentiles(values)
        } : null;
        return {samples:canvas.length,overflow,canvasJsMs:summarize(canvas),
          foregroundMs:summarize(foreground),damageMs:summarize(damage)};
      },
      pass(name) { section = name; },
      time(name,ms) { if (frame) frame[name] = (frame[name]??0)+ms; },
      report: () => ({config:{...config}, frame:timing(), scenes:byScene(),
        recentIntervalsMs:Array.from({length}, (_,i) => round(series[0][(position-length+i+WINDOW_FRAMES)%WINDOW_FRAMES])),
        draw:drawReport(), drawHistory:[...drawHistory], history:[...history]})
    };
  }

  function monitorResources(root) {
    const totals = {imageRequests:0,responseMs:0,transferredBytes:0,zeroTransfer:0,dropped:0,longTasks:null};
    try {
      const observer = new root.PerformanceObserver((list, _, options) => {
        totals.dropped += options?.droppedEntriesCount || 0;
        for (const e of list.getEntries()) {
          if (!/\.(webp|png|jpe?g|svg|gif|avif)(\?|$)/i.test(e.name)) continue;
          totals.imageRequests++;
          totals.responseMs += e.duration;
          totals.transferredBytes += e.transferSize || 0;
          if (!e.transferSize) totals.zeroTransfer++;
        }
      });
      observer.observe({type:"resource", buffered:true});
      totals.supported = true;
    } catch { totals.supported = false; }
    if (root.PerformanceObserver?.supportedEntryTypes?.includes("longtask")) {
      const tasks = {count:0,totalMs:0,maxMs:0};
      try {
        const observer = new root.PerformanceObserver(list => {
          for (const e of list.getEntries()) {
            tasks.count++;
            tasks.totalMs += e.duration;
            tasks.maxMs = Math.max(tasks.maxMs,e.duration);
          }
        });
        observer.observe({type:"longtask",buffered:true});
        totals.longTasks = tasks;
      } catch { /* support reporting is optional */ }
    }
    return totals;
  }

  function compareMistRuns(runs, modes=["procedural","texture","procedural"]) {
    const invalidReasons=[];
    if (runs.length!==3 || runs.some((run,i)=>!run.valid ||
      run.id!==["A1","B","A2"][i] || run.mode!==modes[i] ||
      !(run.avgFps>0))) invalidReasons.push("incomplete-or-invalid-phase");
    if (invalidReasons.length) return {valid:false,invalidReasons};
    const [a,b,c]=runs.map(run=>run.avgFps);
    const drift=(c-a)/a;
    if (Math.abs(drift)>BASELINE_DRIFT_THRESHOLD) invalidReasons.push("baseline-drift");
    return {valid:invalidReasons.length===0,invalidReasons,baselineDriftPct:round(drift*100),
      fpsChangePct:invalidReasons.length ? null : round((b/((a+c)/2)-1)*100)};
  }

  function mountPanel(doc, api, platform = globalThis) {
    // Shared strict-LAN capability: night-town always; bamboo-maze only on
    // the isolated 8857 dev=1&hd2d=s4br acceptance entry. Long-run and
    // mist/damage A/B/A suites stay night-town-only (S1 suites).
    // Restart/iso suites (renderCase/isoCase) go through restartOverrun,
    // which only supports night-town and the bamboo LAN lane; general
    // stress keeps rain-port (S2) too, since it never restarts a run.
    const bambooLanPerf = platform.DEV_MODE?.isBambooLanHd?.(platform.location) === true;
    const perfStageAllowed = stage => stage === "night-town" || (bambooLanPerf && stage === "bamboo-maze");
    // M6-CROSS-STAGE-GATE-ATTRIBUTION: the per-stage DEV HD lab entries may
    // run the general (never-restarting) stress on their OWN stage only.
    // hd2dLabVersion fails closed on port/param mismatches (v08=8858,
    // v09=8861, v10=8862, v11=8863, v12=8864), so a stage can never be
    // stressed from a foreign route; student/LAN formal, restart and
    // iso/renderCase lanes are untouched (perfStageAllowed stays S1+S4).
    const devLabStageFor = () => ({
      v08: "sakura-pass", v09: "hyakki-kyoto", v10: "snow-temple", v11: "spirit-ferry", v12: "yomi",
    })[platform.DEV_MODE?.hd2dLabVersion?.(platform.location)] || null;
    const generalStressStageAllowed = stage => perfStageAllowed(stage) || stage === "rain-port" ||
      (() => { const labStage = devLabStageFor(); return labStage !== null && stage === labStage; })();
    const perfEntryHint = stage => stage === "bamboo-maze"
      ? "第四關請用 ?dev=1&hd2d=s4br&perf=1（8857 嚴格 LAN 入口）"
      : (stage === "night-town" || stage === "rain-port")
        ? "第一／二關請用 ?v06Export=1&perf=1（8857）"
        : stage === "sakura-pass"
          ? "第三關請用 ?dev=1&hd2d=v08&perf=1（8858）"
          : ({ "hyakki-kyoto": "第五關請用 ?dev=1&hd2d=v09&perf=1（8861）",
            "snow-temple": "第六關請用 ?dev=1&hd2d=v10&perf=1（8862）",
            "spirit-ferry": "第七關請用 ?dev=1&hd2d=v11&perf=1（8863）",
            yomi: "第八關請用 ?dev=1&hd2d=v12&perf=1（8864）" })[stage]
            || "此關沒有共用壓測入口，請用該關既有 HD Lab 入口";
    const perfGateMessage = (stage, backend, label) =>
      `${label}：目前關卡「${stage ?? "?"}」、後端「${backend ?? "?"}」不在共用壓測支援範圍：${perfEntryHint(stage)}。不會輸出可比較的 HD 成績。`;
    const currentBackend = () => { try { return hdOf()?.summary?.()?.backend ?? null; } catch { return null; } };
    const searchParams = new URLSearchParams(String(platform.location?.search || ""));
    // M5-64: MSAA is off by default across all 8 stages; DEV ?msaa=1 enables it.
    let currentMsaaOn = searchParams.get("msaa") === "1";
    const perfParamOn = searchParams.get("perf") === "1";
    // The compact S4 panel has no load selector. Exclude the optional Boss lab flag.
    const bambooOverrunEntry = bambooLanPerf && perfParamOn && searchParams.size === 3;
    // M6-AWAY-PERF-PREP B1: S2 same-run isolation panel is limited to the
    // exact existing v06 LAN diagnostic entry with perf=1 (8857). The button
    // is only appended on that entry and re-checks stage/play/HD/MSAA at
    // click time; default off everywhere else.
    const portLanPerf = platform.DEV_MODE?.isV06LanExport?.(platform.location) === true &&
      searchParams.getAll("perf").length === 1 && perfParamOn;
    const sakuraLanPerf = platform.DEV_MODE?.isSakuraLanHd?.(platform.location) === true &&
      searchParams.getAll("perf").length === 1 && perfParamOn;
    const hd2dLanDevPerf = platform.DEV_MODE?.isHd2dLanDev?.(platform.location) === true &&
      searchParams.getAll("perf").length === 1 && perfParamOn;
    // S1-S4 (and unified multi-stage LAN DEV) share the same 180s overrun primary button.
    // S5-S8 loopback labs keep the legacy selector + "一鍵壓力測試" contract.
    const overrunMainEntry = bambooOverrunEntry || portLanPerf || sakuraLanPerf || hd2dLanDevPerf;
    const autoRunParam = searchParams.get("autorun") || "";
    const compareParam = searchParams.get("compare") || "";
    const panel = doc.createElement("details");
    panel.open = false;
    panel.style.cssText = "position:fixed;z-index:35;left:50%;bottom:env(safe-area-inset-bottom,0px);transform:translateX(-50%);box-sizing:border-box;max-width:min(92vw,720px);max-height:min(72dvh,calc(100dvh - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px) - 8px));overflow:hidden;padding:3px 8px;background:#121d2a;color:#f1f8ff;font:13px system-ui";
    try {
      if (doc.head && !doc.getElementById?.("yokai-perf-panel-style")) {
        const style = doc.createElement("style");
        style.id = "yokai-perf-panel-style";
        style.textContent = "details.yokai-perf-panel:not([open])>:not(summary),details.yokai-perf-advanced:not([open])>:not(summary){display:none!important}";
        doc.head.append(style);
      }
    } catch {}
    panel.className = "yokai-perf-panel";
    const summary = doc.createElement("summary");
    const summaryTitle = doc.createElement("span");
    summaryTitle.textContent = currentMsaaOn ? "效能實驗（MSAA=1）" : "效能實驗";
    const summaryStatus = doc.createElement("span");
    summaryStatus.setAttribute("aria-live", "polite");
    summaryStatus.style.cssText = "display:block;max-width:min(92vw,720px);font-size:12px;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis";
    const collapseBtn = doc.createElement("button");
    const closeBtn = doc.createElement("button");
    const stopBtn = doc.createElement("button");
    for (const [btn, text] of [[collapseBtn, "收合"], [closeBtn, "關閉"], [stopBtn, "停止"]]) {
      btn.type = "button";
      btn.textContent = text;
      btn.style.cssText = "min-height:36px;min-width:56px;margin:0 2px;padding:4px 8px";
    }
    const haltPanelRun = event => {
      event?.preventDefault?.();
      event?.stopPropagation?.();
    };
    collapseBtn.addEventListener("click", event => { haltPanelRun(event); panel.open = false; });
    closeBtn.addEventListener("click", event => { haltPanelRun(event); panel.open = false; panel.style.display = "none"; });
    stopBtn.addEventListener("click", event => {
      haltPanelRun(event);
      stopIso = true; stopRender = true; stopLongRun = true; panelRunAbort = true;
      stressStatus.textContent = "已要求停止；狀態保留，可下載 JSON";
    });
    summary.append(summaryTitle, " ", collapseBtn, closeBtn, stopBtn, summaryStatus);
    const panelBody = doc.createElement("div");
    panelBody.style.cssText = "overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;min-height:0;flex:1 1 auto;max-height:calc(min(72dvh,100dvh - 56px) - 40px)";
    let panelRunAbort = false;
    const select = doc.createElement("select");
    select.setAttribute("aria-label","效能實驗條件");
    const scenarios = [
      ["H 實玩與長期採樣",{}], ["A 定格・完整畫質",{hold:true}],
      ["B 定格・隔離大型靈陣",{hold:true,array:false}],
      ["C 定格・隔離雨滴",{hold:true,rain:false}],
      ["D 定格・隔離靈陣罩層與重疊施法圖",{hold:true,accents:false}],
      ...[50,53,200,512].map(gems => [`E 定格・${gems} 顆靈玉`,{gems}]),
      ...[1,5].map(rank => [`F 定格・靈陣 Lv${rank}`,{rank}]),
      ...[1,.75,.5].map(resolution => [`G 定格・解析度 ${resolution * 100}%`,{hold:true,resolution}]),
      ["P 定格・隔離空中粒子貼圖",{hold:true,airParticles:false}],
      ["Q 定格・配送結界",{hold:true,deliveryReading:true}]
    ];
    for (const [name] of scenarios) {
      const option = doc.createElement("option");
      option.textContent = name;
      select.append(option);
    }
    const toggle = doc.createElement("input");
    toggle.type = "checkbox";
    const label = doc.createElement("label");
    label.append(toggle," 抽樣繪圖指令");
    const download = doc.createElement("button");
    download.type = "button";
    download.textContent = "下載診斷 JSON";
    download.style.cssText = "display:block;width:100%;min-height:40px;margin:4px 0";
    const refreshTerrain = doc.createElement("button");
    refreshTerrain.type = "button";
    refreshTerrain.textContent = "重畫地面";
    refreshTerrain.addEventListener("click", () => api.refreshTerrain?.());
    let fixture = {};
    let barrierABAResult = null, barrierABARunning = false;
    let stressTestResult = null, stressRunning = false;
    // M6-S4-SCENERY-PANEL-DELIVERY: runner result mirrored at mountPanel scope
    // so buildPayload (outside the restartOverrun block) can serialize it.
    let m6scenResultLatest = null;
    let m6portResultLatest = null;
    let m6c1ResultLatest = null;
    let m6c2ResultLatest = null;
    let m6v1ResultLatest = null;
    let m6v1c1aResultLatest = null;
    let renderTest = null, stopRender = false;
    let isoTest = null, stopIso = false, wakeLockHandle = null;
    let longRunTest = null, stopLongRun = false, mistTest = null, damageTest = null;
    const ISO_STORAGE_KEY = "yokai-m551-iso-v1";
    // S4-PERF-02: one-click short A/B/A (45 s/group) to rank the remaining S4
    // presentation cost with a bracketed baseline: overdraw/shader split the
    // world fragment cost, foreground isolates the Canvas HUD composite, and
    // logic gives the pure update ceiling. Reuses the M5-51 engine, validity
    // proofs and 5% baseline-drift gate unchanged.
    const S4_SHORT_SEQUENCE = Object.freeze(["baseline","overdraw","shader","foreground","logic","baseline-final"]);
    const S4_SHORT_MS = 45000;
    // M6-FILL-RASTER-DISCRIMINATION 三段交付: precise DEV three-segment
    // baseline→overdraw→baseline-final (fresh, 45s/segment) with its own
    // revision; the existing six-segment suite and other entries untouched.
    const S4_THREE_SEQUENCE = Object.freeze(["baseline","overdraw","baseline-final"]);
    const controls = doc.createElement("div");
    const inputs = new Map();
    const change = () => {
      barrierABAResult = null;
      stressTestResult = null;
      const options = scenarios[select.selectedIndex][1];
      if (!select.selectedIndex) fixture = {};
      if (options.rank) fixture.rank = options.rank;
      if (options.gems) fixture.gems = options.gems;
      const settings = Object.fromEntries([...inputs].map(([key,input]) =>
        [key,comparisons[key][input.selectedIndex+1]]));
      api.configure({...fixture,...options,...settings,detail:toggle.checked});
    };
    const captions = {cached:"快取",original:"原路徑",off:"隔離",direct:"主畫布",atlas:"圖集",
      canvas:"Canvas 圖集",image:"Image 圖集",bitmap:"ImageBitmap 圖集",ordered:"保序合批",
      projected:"投影高度",repaint:"投影高度・移動重畫",single:"單層脈衝",layered:"分層快取",
      "":"關閉（M5-51 未啟用）",baseline:"基準",overdraw:"Sprite 隔離",mist:"霧氣隔離",buffer:"實例凍結",
      sort:"排序隔離",foreground:"前景隔離",raster:"Raster 凍結",shadow:"陰影隔離",logic:"純邏輯",
      "baseline-final":"基準複測",optimized:"M5-52 優化"};
    for (const [key,[heading,...values]] of Object.entries(comparisons)) {
      const input = doc.createElement("select");
      input.setAttribute("aria-label",heading);
      for (const value of values) {
        const option = doc.createElement("option");
        option.textContent = typeof value === "boolean" ? (value ? "候選" : "原路徑") :
          key === "stressLoad" ? (value === "off" ? "關閉" : STRESS_PRESETS[value]?.label ?? value) :
          key === "skillSet" ? (value === "katana1" ? "Lv1 妖刀基準" : "預設技能組") :
          key === "playerTexture" ? (value === "half" ? "半解析度" : value === "full" ? "全解析度" : "自動") :
          captions[value] ?? value;
        input.append(option);
      }
      const row = doc.createElement("label");
      row.append(heading+" ",input," ");
      controls.append(row);
      inputs.set(key,input);
      input.addEventListener("change",change);
    }
    const barrierPreset = new URLSearchParams(String(platform.location?.search || "")).get("barrier");
    const barrierInput = inputs.get("deliveryBarrier");
    if (barrierInput && ["layered","original","off"].includes(barrierPreset)) {
      barrierInput.selectedIndex = ["layered","original","off"].indexOf(barrierPreset);
      const sceneIndex = scenarios.findIndex(row => row[1].deliveryReading === true);
      if (sceneIndex >= 0) select.selectedIndex = sceneIndex;
    }
    select.addEventListener("change",change);
    toggle.addEventListener("change",change);
    const abaButton = doc.createElement("button");
    abaButton.type = "button";
    abaButton.textContent = "一鍵結界 A/B/A 測試";
    const abaStatus = doc.createElement("span");
    abaStatus.setAttribute("aria-live","polite");
    abaStatus.textContent = "結界 A/B/A：未執行";
    const stressButton = doc.createElement("button");
    stressButton.type = "button";
    stressButton.textContent = overrunMainEntry ? "極限80怪+Boss（180秒）" : "一鍵壓力測試";
    let criticalEnabled=false;
    const criticalButton=bambooOverrunEntry ? doc.createElement("button") : null;
    if (criticalButton) {
      criticalButton.type="button";
      const caption=()=>{
        criticalButton.textContent="S4 主窗關鍵路徑探針："+(criticalEnabled?"開（同局交錯對照）":"關（預設）");
        criticalButton.setAttribute("aria-pressed",String(criticalEnabled));
      };
      caption();
      criticalButton.addEventListener("click",()=>{
        if (stressRunning || barrierABARunning) return;
        criticalEnabled=!criticalEnabled;
        caption();
      });
    }
    const stressStatus = doc.createElement("span");
    stressStatus.setAttribute("aria-live","polite");
    stressStatus.textContent = "壓力測試：未執行";
    summaryStatus.textContent = "狀態：" + stressStatus.textContent;
    try {
      const syncSummaryStatus = () => { summaryStatus.textContent = "狀態：" + stressStatus.textContent; };
      if (typeof MutationObserver === "function") {
        new MutationObserver(syncSummaryStatus).observe(stressStatus, {childList:true, characterData:true, subtree:true});
      }
      const rawSet = Object.getOwnPropertyDescriptor(stressStatus, "textContent") ||
        Object.getOwnPropertyDescriptor(Object.getPrototypeOf(stressStatus) || {}, "textContent");
      if (rawSet?.set) {
        Object.defineProperty(stressStatus, "textContent", {
          configurable: true,
          get() { return rawSet.get.call(this); },
          set(value) { rawSet.set.call(this, value); syncSummaryStatus(); }
        });
      }
    } catch {}
    const hdOf = () => platform.HD2D_V04R || null;
    const reportOf = () => { try { return api.report?.() || {}; } catch { return {}; } };
    const waitMs = ms => new Promise(resolve => platform.setTimeout(resolve,ms));
    const settingsNow = () => Object.fromEntries([...inputs].map(([key,input]) =>
      [key,comparisons[key][input.selectedIndex+1]]));
    const copyCounters = counters => counters ? {...counters, reuploadByKind:{...(counters.reuploadByKind || {})},
      evictionBytesByKind:{...(counters.evictionBytesByKind || {})},
      uploadReasons:counters.uploadReasons && Object.fromEntries(Object.entries(counters.uploadReasons).map(([k,v])=>[k,{...v}])),
      residentKinds:counters.residentKinds && Object.fromEntries(Object.entries(counters.residentKinds).map(([k,v])=>[k,{...v}]))} : null;
    const applyPlayerTextureMode = mode => {
      const half = mode === "half" ||
        (mode !== "full" && platform.matchMedia?.("(any-pointer: coarse)").matches === true);
      try { platform.HD2D_V04R?.setPlayerTextureScale?.(half); } catch {}
    };
    const deviceInfo = () => ({userAgent:platform.navigator?.userAgent || null,
      cssViewport:[platform.innerWidth ?? null, platform.innerHeight ?? null],
      dpr:platform.devicePixelRatio ?? null});
    // M5-51 resume: valid runs survive interruption and reload in this tab's
    // sessionStorage. Invalid runs are never persisted as completed work.
    function persistIsoTest() {
      try {
        if (!isoTest || !platform.sessionStorage?.setItem) return;
        platform.sessionStorage.setItem(ISO_STORAGE_KEY, JSON.stringify({revision:isoTest.revision,
          stage:isoTest.stage ?? null,
          requestedSpriteOpt:isoTest.requestedSpriteOpt ?? null,
          reference:isoTest.reference, route:isoTest.route,
          runs:isoTest.runs.filter(run=>run.valid)}));
      } catch { /* private mode / quota: in-memory runs still exportable */ }
    }
    function loadIsoTest() {
      try {
        const raw = platform.sessionStorage?.getItem?.(ISO_STORAGE_KEY);
        const data = raw ? JSON.parse(raw) : null;
        return data?.revision==="m551-v1" && Array.isArray(data.runs) ? data : null;
      } catch { return null; }
    }
    function clearIsoTestStorage() {
      try { platform.sessionStorage?.removeItem?.(ISO_STORAGE_KEY); } catch {}
    }
    async function waitFrames(target, timeoutMs = BARRIER_ABA_TIMEOUT_MS, observe = null) {
      const startedAt = Date.now();
      for (;;) {
        await waitMs(200);
        if (doc.hidden) return {hidden:true};
        if ((renderTest?.running && stopRender) || (isoTest?.running && stopIso)) return {interrupted:true};
        if (Date.now()-startedAt > timeoutMs) return {timedOut:true};
        const report = reportOf();
        if (report.state?.gameState && report.state.gameState !== "play") return {interrupted:true};
        observe?.(report);
        if ((report.frame?.samples || 0) >= target) return {};
      }
    }
    async function runBarrierABA() {
      if (barrierABARunning || stressRunning) return;
      const hd = hdOf;
      const initial = reportOf();
      if (initial.state?.gameState && initial.state.gameState !== "play") {
        abaStatus.textContent = "結界 A/B/A：請先進關並保持遊玩中";
        return;
      }
      if (!hd()) {
        abaStatus.textContent = "結界 A/B/A：需要 HD-2D 畫面";
        return;
      }
      barrierABARunning = true;
      abaButton.disabled = true;
      const apply = mode => {
        const settings = settingsNow();
        // Under a stress preset the combat load stays live; only the
        // barrier mode changes. With no preset keep the R1 frozen fixture.
        const base = settings.stressLoad && settings.stressLoad !== "off" ? {} : BARRIER_ABA_FIXTURE;
        api.configure({...settings,...base,deliveryReading:true,deliveryBarrier:mode,detail:toggle.checked});
        api.armDeliveryBarrier?.();
        applyPlayerTextureMode(settings.playerTexture);
      };
      const sceneIndex = scenarios.findIndex(row => row[1].deliveryReading === true);
      if (sceneIndex >= 0) select.selectedIndex = sceneIndex;
      const runs = [];
      let aborted = false;
      for (const [index,mode] of BARRIER_ABA_SEQUENCE.entries()) {
        if (barrierInput) barrierInput.selectedIndex = ["layered","original","off"].indexOf(mode);
        const label = `${index+1}/3 ${mode === "original" ? "A 原版" : "B 分層"}`;
        let timedOut = false, hidden = false, interrupted = false;
        apply(mode);
        abaStatus.textContent = `結界 A/B/A ${label}：暖機中`;
        let flags = await waitFrames(BARRIER_ABA_WARMUP_FRAMES);
        ({timedOut = false, hidden = false, interrupted = false} = flags);
        if (!hidden && !timedOut && !interrupted) {
          apply(mode);
          hd()?.resetMetrics?.();
          abaStatus.textContent = `結界 A/B/A ${label}：採樣中`;
          flags = await waitFrames(BARRIER_ABA_COLLECT_FRAMES);
          ({timedOut = false, hidden = false, interrupted = false} = flags);
        }
        const report = reportOf();
        let hdSummary = null;
        try { hdSummary = hd()?.summary?.(true) || null; } catch { hdSummary = null; }
        runs.push(summarizeBarrierPhase({mode, frame:report.frame || {},
          hdRows:hdSummary?.rows || null, hdBackend:hdSummary?.backend ?? null,
          config:report.config || initial.config || {}, stage:report.state?.stage || null,
          hidden, timedOut, interrupted}));
        if (hidden || interrupted) { aborted = true; break; }
      }
      barrierABAResult = {revision:"m537-r1-barrier-aba-v1", createdAt:new Date().toISOString(),
        sequence:[...BARRIER_ABA_SEQUENCE], fixture:{...BARRIER_ABA_FIXTURE},
        stressLoad:initial.config?.stressLoad || "off",
        warmupFrames:BARRIER_ABA_WARMUP_FRAMES, collectFrames:BARRIER_ABA_COLLECT_FRAMES,
        runs, comparison:compareBarrierABA(runs), complete:!aborted && runs.length === BARRIER_ABA_SEQUENCE.length,
        device:deviceInfo()};
      abaStatus.textContent = aborted ? "結界 A/B/A 中斷（樣本無效），可匯出 JSON" : "結界 A/B/A 完成，可按「下載診斷 JSON」匯出";
      void reportUploaded("barrier-aba", abaStatus);
      barrierABARunning = false;
      abaButton.disabled = false;
    }
    async function runStressTest(renderCase = null, isoCase = null, durationOverrideMs = null, v1Arm = null) {
      if (!renderCase && !isoCase && (stressRunning || barrierABARunning)) return;
      const hd = hdOf;
      const initial = reportOf();
      const bambooGeneral = !renderCase && !isoCase && !hd2dLanDevPerf && (bambooLanPerf || initial.state?.stage === "bamboo-maze");
      const unifiedOverrunGeneral = !renderCase && !isoCase && !bambooGeneral && overrunMainEntry;
      const bambooReady = (state,summary) => bambooOverrunEntry && state?.stage === "bamboo-maze" &&
        state.gameState === "play" && summary?.backend === "HD-2D" && !currentMsaaOn &&
        summary.lastCounters?.glAttrs?.samples === 0;
      if (bambooGeneral && !bambooReady(initial.state,hd()?.summary?.())) {
        stressStatus.textContent = "極限壓測：請用 8857 ?dev=1&hd2d=s4br&perf=1 進入第四關遊玩，確認 HD-2D 且 MSAA 關閉";
        return;
      }
      if (initial.state?.gameState && initial.state.gameState !== "play") {
        stressStatus.textContent = "壓力測試：請先進關並保持遊玩中";
        return;
      }
      // Restart/iso suites only run on night-town or the strict bamboo LAN
      // lane; general stress also keeps rain-port. A Canvas backend (e.g.
      // night-town on the s4br URL) must never produce comparable HD data.
      const stageAllowed = (renderCase || isoCase) ? perfStageAllowed : generalStressStageAllowed;
      if (!(stageAllowed(initial.state?.stage) || (!renderCase && !isoCase && hd2dLanDevPerf && !!initial.state?.stage)) || !hd() || hd()?.summary?.()?.backend !== "HD-2D") {
        stressStatus.textContent = perfGateMessage(initial.state?.stage, currentBackend(), "壓力測試");
        return;
      }
      const settings = settingsNow();
      const presetName = renderCase || isoCase || bambooGeneral || unifiedOverrunGeneral ? "overrun" : settings.stressLoad && settings.stressLoad !== "off" ? settings.stressLoad : "late";
      const stressValues = ["off","early","mid","late","extreme","overrun","boss"];
      if (inputs.get("stressLoad")) inputs.get("stressLoad").selectedIndex = stressValues.indexOf(presetName);
      const sceneIndex = scenarios.findIndex(row => row[0].startsWith("H "));
      if (sceneIndex >= 0) select.selectedIndex = sceneIndex;
      const preset = STRESS_PRESETS[presetName];
      // R1: render/iso suites must honor the panel Sprite 優化 selection;
      // spreading {...defaults} here forced 'optimized' for every segment
      // (the A1/B/A2 all-optimized bug). Other settings stay suite-fixed.
      const base = isoCase ? {...defaults,stressLoad:presetName,deliveryReading:true,isoCase,resolution:1,spriteOpt:settings.spriteOpt}
        : renderCase ? {...defaults,stressLoad:presetName,deliveryReading:true,renderCase,resolution:RENDER_CASES[renderCase],spriteOpt:settings.spriteOpt}
        : {...settings,resolution:initial.config?.resolution ?? defaults.resolution,stressLoad:presetName,skillSet:"preset",deliveryReading:true,detail:toggle.checked};
      const sustainedMs = durationOverrideMs ?? (renderCase || isoCase || bambooGeneral ? RENDER_RUN_MS : Number.isFinite(platform.stressSustainedMs) && platform.stressSustainedMs > 0
        ? platform.stressSustainedMs : (unifiedOverrunGeneral || presetName === "overrun") ? RENDER_RUN_MS : STRESS_SUSTAINED_MS);
      const collectFrames = Number.isFinite(platform.stressCollectFrames) && platform.stressCollectFrames > 0
        ? platform.stressCollectFrames : STRESS_COLLECT_FRAMES;
      stressRunning = true;
      stressButton.disabled = true;
      const loadOf = report => ({enemies:report.state?.enemies ?? null,
        projectiles:report.state?.projectiles ?? null, enemyBullets:report.state?.enemyBullets ?? null,
        foregroundSkipped:report.state?.foregroundSkipped ?? null,
        boss:(report.state?.boss || []).length > 0, fixtureGems:report.state?.fixtureGems ?? null,
        levels:report.state?.levels ?? null, skillCasts:report.state?.skillCasts ?? null,
        skillFxEvents:report.state?.skillFxEvents ?? null, skillObjects:report.state?.skillObjects ?? null});
      const countersOf = () => { try { return copyCounters(hd()?.summary?.()?.lastCounters || null); } catch { return null; } };
      let aborted = false;
      if (renderCase || isoCase) api.restartOverrun();
      // The general button intentionally stays in the current run. Reset
      // telemetry only so warmup excludes pre-toggle frames.
      const probeRequested=criticalEnabled && bambooOverrunEntry && bambooGeneral && !v1Arm && sustainedMs===180000;
      const control=probeRequested ? criticalControl() : null;
      if (probeRequested) panelRunAbort=false;
      let probing=false, criticalPath=null;
      const mistEntry = bambooGeneral ? hd()?.v1MistEvidence?.() : null;
      const mistOff = bambooGeneral ? (mistEntry?.gate===true ? mistEntry.off ?? null : null) : undefined;
      const mistStateMatches = () => {
        const v1 = hd()?.v1MistEvidence?.(), c2 = hd()?.c2ComboEvidence?.(), iso = hd()?.sceneryIsoEvidence?.();
        return v1?.gate===true && v1.off===mistOff && c2?.haze===false && c2.protect===false &&
          c2.front===false && iso?.shadow===false && iso.solid===false;
      };
      const mistStart = bambooGeneral ? hd()?.summary?.() : null;
      if (bambooGeneral) {
        stressTestResult = null;
        hd()?.resetMetrics?.();
      }
      // R1: snapshot before configure/invalidate in the same tick, then
      // retire resident textures so warmup re-creates them under the
      // requested mode; creation-counter deltas then prove effective mode
      // even when the panel selection did not change since the last run.
      const spriteCountersStart = countersOf();
      // A paired arm has already configured its fresh seeded fixture.
      // Configuring again would reset the route and the spawn counters.
      if (!v1Arm) api.configure(base);
      if (renderCase || isoCase) { try { hd()?.invalidateTextures?.(); } catch {} }
      api.armDeliveryBarrier?.();
      if (!v1Arm) applyPlayerTextureMode(base.playerTexture);
      const title = v1Arm ? "S4 V1 "+v1Arm.id+"／180s" : isoCase ? `M5-51 ${isoCase}` : renderCase ? `M5-45 ${renderCase}` : `壓力測試 ${preset.label}`;
      stressStatus.textContent = `${title}：暖機中`;
      let flags = await waitFrames(120,undefined,v1Arm?.observe);
      const warmRows = bambooGeneral ? hd()?.summary?.(true)?.rows ?? [] : [];
      const warmMist = bambooGeneral ? mistProof(warmRows,mistOff) : null;
      // clearRows drops the first unpaired frame of the 120-frame warmup.
      const warmMistOk = bambooGeneral && warmMist.ok && warmMist.rows>=119 && mistStateMatches();
      if (v1Arm) {
        v1Arm.evidence.warmup=warmMist;
        v1Arm.checkRows(warmRows);
        if (!warmMistOk || flags.hidden || flags.timedOut || flags.interrupted) throw Error("warmup");
      }
      const samples = [];
      const sustainedBucketCount = Math.max(6, Math.ceil(sustainedMs/10000));
      let timingBuckets = null;
      let timingStarted = false;
      let startedAtMs = 0;
      const drainTimingIntoBuckets = () => {
        if (!timingBuckets || !startedAtMs) return;
        const drained=api.drainLongRunTiming?.();
        v1Arm?.recordTiming(drained,startedAtMs);
        assignTimingDrain(timingBuckets, drained, startedAtMs, sustainedMs,
          sustainedBucketCount, clock());
      };
      let loadMax = {enemies:0, projectiles:0, enemyBullets:0};
      let bossSeen = false;
      let sustainedStartLoad = null, sustainedStartCounters = null, startLosses, startReleases;
      let startSummary, startState, loadMismatch, warmupBackendBad = false;
      try {
      if (!flags.hidden && !flags.timedOut && !flags.interrupted && !((renderCase && stopRender) || (isoCase && stopIso))) {
        api.resetSamples?.();
        api.startLongRunTiming?.(control?.observe);
        timingStarted = true;
        timingBuckets = Array.from({length:sustainedBucketCount}, () => ({callback:[], outside:[], entryLag:[]}));
        hd()?.resetMetrics?.(sustainedMs);
        startSummary = hd()?.summary?.();
        // Re-prove the backend after warmup, not only at entry: a stage
        // switch or fallback during warmup must not be sampled as HD.
        warmupBackendBad = startSummary?.backend !== "HD-2D";
        if (warmupBackendBad) aborted = true;
        startLosses = startSummary?.losses;
        startReleases = startSummary?.releases;
        const startReport = reportOf();
        v1Arm?.observe(startReport);
        startState = startReport.state;
        sustainedStartLoad = loadOf(startReport);
        sustainedStartCounters = copyCounters(startSummary?.lastCounters);
        startedAtMs = clock();
        if (probeRequested && warmMistOk && mistOff===true && !warmupBackendBad) {
          control.begin(startedAtMs);
          probing=api.startCriticalPath?.(startedAtMs,control.select)===true;
        }
        stressStatus.textContent = `${title}：持續採樣中`+(probing?"（關鍵路徑探針開）":"");
        for (;;) {
          await waitMs(renderCase || isoCase || v1Arm ? Math.min(500,Math.max(1,sustainedMs-(clock()-startedAtMs))) : 500);
          if (warmupBackendBad) { aborted = true; break; }
          if ((v1Arm || probeRequested) && panelRunAbort) { aborted=true; break; }
          if (doc.hidden || (renderCase && stopRender) || (isoCase && stopIso)) { aborted = true; break; }
          const report = reportOf();
          v1Arm?.observe(report);
          if (report.state?.gameState && report.state.gameState !== "play") { aborted = true; break; }
          if ((renderCase || isoCase || bambooGeneral) && (report.state?.run!==startState.run ||
              (bambooGeneral && (!bambooReady(report.state,hd()?.summary?.()) ||
                report.config?.stressLoad!=="overrun" || report.config?.skillSet!=="preset")) ||
              (renderCase && report.config?.renderCase!==renderCase) ||
              (isoCase && report.config?.isoCase!==isoCase) ||
              report.state?.perfStress?.tagged!==81 || report.state.enemies!==81 ||
              report.state.fixtureGems!==512 || report.state.boss?.length!==1)) {
            loadMismatch={elapsed:report.state?.elapsed,enemies:report.state?.enemies,tagged:report.state?.perfStress?.tagged,
              gems:report.state?.fixtureGems,bosses:report.state?.boss?.length};
            aborted=true; break;
          }
          const load = loadOf(report);
          samples.push({tSec:round((clock()-startedAtMs)/1000), fps:report.frame?.fps ?? null,
            p95IntervalMs:report.frame?.intervalMs?.p95 ?? null, enemies:load.enemies,
            projectiles:load.projectiles, enemyBullets:load.enemyBullets, boss:load.boss,
            player:Array.isArray(report.state?.player) ? [...report.state.player] : null});
          drainTimingIntoBuckets();
          loadMax.enemies = Number.isFinite(load.enemies) ? Math.max(loadMax.enemies,load.enemies) : loadMax.enemies;
          loadMax.projectiles = Number.isFinite(load.projectiles) ? Math.max(loadMax.projectiles,load.projectiles) : loadMax.projectiles;
          loadMax.enemyBullets = Number.isFinite(load.enemyBullets) ? Math.max(loadMax.enemyBullets,load.enemyBullets) : loadMax.enemyBullets;
          if (load.boss) bossSeen = true;
          if (clock()-startedAtMs >= sustainedMs) break;
        }
      } else aborted = true;
      } finally {
        if (probing) {
          criticalPath=api.stopCriticalPath();
          if (criticalPath && aborted) criticalPath.reason ??= "interrupted";
        }
        // Stop collection even when setup/sampling throws (e.g. an injected
        // resetMetrics failure): flush what arrived in-window, then stop.
        // The original error still propagates — finally does not swallow it.
        if (timingStarted) {
          try { drainTimingIntoBuckets(); }
          finally {
            try { api.stopLongRunTiming?.(); } catch (e) { if (v1Arm) throw e; }
          }
          timingStarted = false;
        }
      }
      let hdSummary = null;
      try { hdSummary = hd()?.summary?.(true) || null; } catch { hdSummary = null; }
      const measuredRows = renderCase || isoCase || bambooGeneral || unifiedOverrunGeneral ? hdSummary?.rows?.filter(row=>row.wallAt>=startedAtMs && row.wallAt<=startedAtMs+sustainedMs) : hdSummary?.rows;
      // Timing was already flushed and stopped in the sustained finally above.
      const sustained = summarizeSustainedStress({samples, rows:measuredRows || [], startedAtMs,
        bucketCount:sustainedBucketCount, timingBuckets, mistOff});
      const finalReport = reportOf();
      if (probeRequested) {
        criticalPath ??= {reason:"probe-unavailable",rows:[]};
        criticalPath.valid=!!(warmMistOk && !aborted && mistStateMatches() &&
          startSummary?.backing?.length===2 && startSummary.backing.every((v,i)=>
            v>0 && v===startSummary.worldBacking?.[i] && v===hdSummary?.backing?.[i] && v===hdSummary?.worldBacking?.[i]) &&
          hdSummary?.losses===startLosses && hdSummary?.releases===startReleases &&
          hdSummary?.canvasFrames===startSummary?.canvasFrames &&
          verifyCriticalPath(criticalPath,hdSummary?.rows || [],startState?.run,sustainedMs,control.scheduled));
      }
      let v1LongRun;
      if (bambooGeneral) {
        const invalid = [];
        if (!warmMistOk) invalid.push("warmup");
        if (!mistStateMatches() || hdSummary?.losses!==mistStart?.losses ||
            hdSummary?.releases!==mistStart?.releases || hdSummary?.canvasFrames!==mistStart?.canvasFrames ||
            initial.state.run!==startState?.run || finalReport.state?.run!==startState?.run) invalid.push("interrupted");
        if (aborted || !measuredRows?.length || measuredRows[0].wallAt-startedAtMs>1000 ||
            startedAtMs+sustainedMs-measuredRows.at(-1).wallAt>1000 ||
            measuredRows.some((r,i)=>!(r.dt>0 && r.dt<=1000) || (i && r.wallAt-measuredRows[i-1].wallAt>1000)))
          invalid.push("coverage");
        if (sustained.buckets.some(b=>!b.mist.ok || !b.polls)) invalid.push("bucket");
        if (criticalPath) {
          if (invalid.length) criticalPath.valid=false;
          criticalPath.calibration=control.finish(criticalPath);
        }
        v1LongRun = {requestedOff:mistOff, restartUsed:!!v1Arm, warmup:warmMist,
          lossDelta:hdSummary?.losses-mistStart?.losses, releaseDelta:hdSummary?.releases-mistStart?.releases,
          valid:!invalid.length, invalidReasons:invalid};
      }
      const baseline = summarizeStressPhase({id:"sustained-baseline", label:"持續基準",
        frame:finalReport.frame || {}, hdRows:measuredRows || null,
        hdBackend:hdSummary?.backend ?? null, config:finalReport.config || {},
        load:loadOf(finalReport), loadStart:sustainedStartLoad,
        countersStart:sustainedStartCounters, countersEnd:copyCounters(hdSummary?.lastCounters || null),
        expectedSkills:preset.skills, expectedBoss:!!preset.boss, collectFrames,
        hidden:aborted && !!doc.hidden, interrupted:aborted && !doc.hidden});
      // Long A/B/A ends at the sustained window. Skip isolation and Lv1.
      if (v1Arm) {
        v1Arm.observe(finalReport);
        return v1Arm.finish({startedAtMs,sustainedMs,sustained,baseline,v1LongRun,
          samples,rows:measuredRows,hdSummary});
      }
      const spriteCountersEnd = copyCounters(hdSummary?.lastCounters || null);
      const spriteDelta = key => Number.isFinite(spriteCountersStart?.[key]) && Number.isFinite(spriteCountersEnd?.[key])
        ? spriteCountersEnd[key]-spriteCountersStart[key] : null;
      const spriteAux = {requestedSpriteOpt:base.spriteOpt,
        spriteCropEligibleDelta:spriteDelta("spriteCropEligibleCreations"),
        spriteCropExtendedDelta:spriteDelta("spriteCropExtendedCreations")};
      if (renderCase) {
        const metrics = renderMetrics(renderCase,hdSummary,measuredRows || [],startedAtMs,finalReport.frame,baseline,renderTest.reference,spriteAux);
        const reasons = metrics.invalidReasons;
        const hud=doc.getElementById("game")?.getBoundingClientRect();
        const world=doc.getElementById("hd2d-world")?.getBoundingClientRect();
        metrics.cssAligned=!!hud && !!world && hud.width>0 && hud.height>0 &&
          ["x","y","width","height"].every(key=>Math.abs(hud[key]-world[key])<.5);
        if (!metrics.cssAligned) reasons.push("hud-offset");
        if (loadMismatch) reasons.push("load-changed");
        if (!baseline.valid) reasons.push(...baseline.invalidReasons);
        if (aborted || stopRender || flags.timedOut) reasons.push("run-aborted");
        if (warmupBackendBad) reasons.push("backend-not-hd2d");
        if (startSummary?.backend!=="HD-2D" || hdSummary?.losses!==startLosses ||
            hdSummary?.releases!==startReleases || hdSummary?.canvasFrames!==startSummary?.canvasFrames)
          reasons.push("hd-interrupted");
        const route = startState?.perfStress?.route;
        if (route?.length!==4 || JSON.stringify(route)!==JSON.stringify(renderTest.route ?? route))
          reasons.push("patrol-changed");
        renderTest.route ??= route;
        if (!samples.length || !loadMax.projectiles || !bossSeen || sustained.buckets.some(b=>!b.hdRows || !b.polls) ||
            baseline.skillLedger.some(s=>s.skill in preset.skills && !(s.casts>0 || s.fxEvents>0)))
          reasons.push("load-or-bucket-missing");
        const valid = !reasons.length;
        const a = renderTest.runs.find(run=>run.id==="A" && run.valid);
        if (valid && a) metrics.deltaFpsVsA=round(metrics.avgFps-a.avgFps);
        const goals = valid ? {avg51:metrics.avgFps>=51,late50:metrics.lateFps>=50,
          zeroReuploads:baseline.texture.reuploadBytesDelta===0} : null;
        const result = {...metrics,valid,goals,loadMismatch,sustained,baseline};
        renderTest.runs.push(result);
        return result;
      }
      if (isoCase) {
        // M5-51 branch: same load/validity discipline as M5-45, plus the
        // per-case feature-engagement proof inside isoMetrics.
        const fgEnd = loadOf(finalReport).foregroundSkipped;
        const fgDelta = Number.isFinite(fgEnd) && Number.isFinite(sustainedStartLoad?.foregroundSkipped)
          ? fgEnd - sustainedStartLoad.foregroundSkipped : null;
        const metrics = isoMetrics(isoCase,hdSummary,measuredRows || [],startedAtMs,finalReport.frame,baseline,
          isoTest?.reference,sustainedMs,{...spriteAux,foregroundSkippedDelta:fgDelta,
            baselineBufferMeanBytes:isoTest?.runs.find(run=>run.id==="baseline" && run.valid)?.bufferMeanBytes});
        const reasons = metrics.invalidReasons;
        const hudBox=doc.getElementById?.("game")?.getBoundingClientRect();
        const worldBox=doc.getElementById?.("hd2d-world")?.getBoundingClientRect();
        // The logic control deliberately suppresses world and foreground presentation.
        // DOM/CSS overlay alignment is not meaningful for that case; backing target
        // sizes and backend continuity are still independently validated by isoMetrics.
        metrics.cssAligned=isoCase==="logic" ? null : !!hudBox && !!worldBox && hudBox.width>0 && hudBox.height>0 &&
          ["x","y","width","height"].every(key=>Math.abs(hudBox[key]-worldBox[key])<.5);
        if (isoCase!=="logic" && !metrics.cssAligned) reasons.push("hud-offset");
        if (loadMismatch) reasons.push("load-changed");
        if (!baseline.valid) reasons.push(...baseline.invalidReasons);
        if (aborted || stopIso || flags.timedOut) reasons.push("run-aborted");
        if (warmupBackendBad) reasons.push("backend-not-hd2d");
        if (startSummary?.backend!=="HD-2D" || hdSummary?.losses!==startLosses ||
            hdSummary?.releases!==startReleases || hdSummary?.canvasFrames!==startSummary?.canvasFrames)
          reasons.push("hd-interrupted");
        const route = startState?.perfStress?.route;
        if (route?.length!==4 || JSON.stringify(route)!==JSON.stringify(isoTest.route ?? route))
          reasons.push("patrol-changed");
        if (isoTest) isoTest.route ??= route;
        if (!samples.length || !loadMax.projectiles || !bossSeen ||
            sustained.buckets.filter(b=>b.fromSec<sustainedMs/1000).some(b=>!b.hdRows || !b.polls) ||
            baseline.skillLedger.some(s=>s.skill in preset.skills && !(s.casts>0 || s.fxEvents>0)))
          reasons.push("load-or-bucket-missing");
        const valid = !reasons.length;
        const firstBaseline = isoTest?.runs.find(run=>run.id==="baseline" && run.valid);
        if (valid && firstBaseline && isoCase!=="baseline" && Number.isFinite(metrics.avgFps))
          metrics.deltaFpsVsBaseline = round(metrics.avgFps-firstBaseline.avgFps);
        const result = {...metrics,valid,loadMismatch,sustained,baseline,foregroundSkippedDelta:fgDelta};
        isoTest?.runs.push(result);
        persistIsoTest();
        return result;
      }
      // Rain isolation is rain-port-only: on bamboo-maze it would be a
      // no-op patch, so exclude it and record it as not applicable instead
      // of reporting a fake isolation result.
      const effectiveIsolations = initial.state?.stage === "bamboo-maze"
        ? STRESS_ISOLATIONS.filter(iso => iso.id !== "no-rain") : STRESS_ISOLATIONS;
      const isolations = [];
      let katana1Baseline = null;
      if (!aborted) {
        for (const iso of effectiveIsolations) {
          stressStatus.textContent = `壓力測試 ${preset.label}：隔離 ${iso.label}`;
          api.configure({...base,...iso.patch});
          api.armDeliveryBarrier?.();
          applyPlayerTextureMode(iso.patch.playerTexture ?? base.playerTexture);
          hd()?.resetMetrics?.();
          // Texture-mode phases flush the player cache at toggle time;
          // warm up a full animation cycle before capturing counters so
          // the collect window measures steady state, not switch cost.
          let isoFlags = {};
          // Resolution changes also settle before collection.
          if (iso.patch.playerTexture !== undefined || iso.patch.resolution !== undefined || iso.id === 'baseline-layered-tail') {
            const warm = await waitFrames(Math.max(collectFrames, 90));
            isoFlags = {...isoFlags, ...warm};
            // Both windows must exclude warmup. Resetting HD rows alone
            // leaves waitFrames() already satisfied by the timing ring.
            api.resetSamples?.();
            hd()?.resetMetrics?.();
          }
          const startLoad = loadOf(reportOf());
          const startCounters = countersOf();
          const phaseCollect = iso.patch.playerTexture !== undefined ? Math.max(collectFrames, 120) : collectFrames;
          if (!isoFlags.hidden && !isoFlags.timedOut && !isoFlags.interrupted)
            isoFlags = await waitFrames(phaseCollect);
          const report = reportOf();
          let sum = null;
          try { sum = hd()?.summary?.(true) || null; } catch { sum = null; }
          isolations.push(summarizeStressPhase({id:iso.id, label:iso.label, patch:iso.patch,
            frame:report.frame || {}, hdRows:sum?.rows || null, hdBackend:sum?.backend ?? null,
            config:report.config || {}, load:loadOf(report), loadStart:startLoad,
            countersStart:startCounters, countersEnd:copyCounters(sum?.lastCounters || null),
            expectedSkills:preset.skills, expectedBoss:!!preset.boss, collectFrames:phaseCollect,
            expectPlayerCache:iso.patch.playerTexture !== "full",
            hidden:!!isoFlags.hidden, timedOut:!!isoFlags.timedOut, interrupted:!!isoFlags.interrupted}));
          if (isoFlags.hidden || isoFlags.interrupted) { aborted = true; break; }
        }
      }
      if (!aborted) {
        stressStatus.textContent = `壓力測試 ${preset.label}：Lv1 妖刀基準`;
        api.configure({...base,skillSet:"katana1"});
        api.armDeliveryBarrier?.();
        applyPlayerTextureMode(base.playerTexture);
        hd()?.resetMetrics?.();
        const startLoad = loadOf(reportOf());
        const startCounters = countersOf();
        // Lv1 katana only swings when an enemy enters its frontal arc, so
        // give the baseline a longer window than the isolation shorts.
        const katana1Frames = Math.max(collectFrames, 120);
        const k1Flags = await waitFrames(katana1Frames);
        const report = reportOf();
        let sum = null;
        try { sum = hd()?.summary?.(true) || null; } catch { sum = null; }
        katana1Baseline = summarizeStressPhase({id:"baseline-katana1", label:"Lv1 妖刀基準",
          patch:{skillSet:"katana1"}, frame:report.frame || {}, hdRows:sum?.rows || null,
          hdBackend:sum?.backend ?? null, config:report.config || {}, load:loadOf(report),
          loadStart:startLoad, countersStart:startCounters, countersEnd:copyCounters(sum?.lastCounters || null),
          expectedSkills:{katana:1}, expectedBoss:!!preset.boss, collectFrames:katana1Frames,
          hidden:!!k1Flags.hidden, timedOut:!!k1Flags.timedOut, interrupted:!!k1Flags.interrupted});
        if (k1Flags.hidden || k1Flags.interrupted) aborted = true;
      }
      try { api.configure(base); applyPlayerTextureMode(base.playerTexture); } catch { /* restoring the preset is best-effort */ }
      const reasons = [];
      if (aborted) reasons.push("run-aborted");
      if (warmupBackendBad) reasons.push("backend-not-hd2d");
      if (v1LongRun && !v1LongRun.valid) reasons.push("s4-v1-evidence");
      if (criticalPath && !criticalPath.valid) reasons.push("s4-critical-path");
      if (criticalPath && !criticalPath.calibration.accepted) reasons.push("s4-critical-control");
      if (hdSummary?.losses > startLosses) reasons.push("context-loss");
      if (hdSummary?.releases > startReleases) reasons.push("world-released");
      if (loadMax.enemies < preset.minEnemies) reasons.push("load-not-reached");
      const expectsProjectiles = ["fire","needle"].some(skill => skill in preset.skills);
      if (expectsProjectiles && loadMax.projectiles <= 0) reasons.push("no-projectiles");
      if (preset.boss && !bossSeen) reasons.push("boss-not-seen");
      if (sustained.heartbeat.spanSec < sustainedMs/1000*.8) reasons.push("world-heartbeat-short");
      if (!baseline.valid) reasons.push("baseline-invalid");
      for(const iso of isolations)if(!iso.valid)reasons.push(`isolation-invalid:${iso.id}`);
      if (!katana1Baseline?.valid) reasons.push("katana1-baseline-invalid");
      stressTestResult = {revision:"m537-r3-stress-v1", createdAt:new Date().toISOString(),
        ...(v1LongRun && {v1LongRun}), ...(criticalPath && {criticalPath}),
        preset:presetName, presetLabel:preset.label, sustainedMs, collectFrames, stage:initial.state?.stage ?? null,
        backend:hdSummary?.backend ?? null, route:startState?.perfStress?.route ?? null,
        notApplicable:effectiveIsolations.length < STRESS_ISOLATIONS.length
          ? STRESS_ISOLATIONS.filter(iso => !effectiveIsolations.includes(iso))
              .map(iso => ({id:iso.id, reason:"rain config only applies to rain-port"})) : [],
        complete:!aborted && isolations.length === effectiveIsolations.length && !!katana1Baseline,
        valid:reasons.length === 0, invalidReasons:reasons,
        loadVerification:{enemiesMax:loadMax.enemies, projectilesMax:loadMax.projectiles,
          enemyBulletsMax:loadMax.enemyBullets, bossSeen, minEnemies:preset.minEnemies,
          expectsProjectiles, fixtureGems:loadOf(finalReport).fixtureGems,
          levels:loadOf(finalReport).levels, skillCasts:loadOf(finalReport).skillCasts},
        sustained, baseline, isolations, katana1Baseline,
        skillComparison:compareSkillPhases(isolations[0] || baseline, katana1Baseline),
        device:deviceInfo()};
      stressStatus.textContent = aborted ? "壓力測試中斷（樣本無效），可匯出 JSON"
        : criticalPath && !criticalPath.valid ? "S4 關鍵路徑探針證據不足，可匯出 JSON"
        : criticalPath && !criticalPath.calibration.accepted ? "S4 關鍵路徑對照未通過，保留原始數據"
        : v1LongRun && !v1LongRun.valid ? "S4 飄霧長測證據不完整（樣本無效），可匯出 JSON"
        : `壓力測試 ${preset.label} 完成，可按「下載診斷 JSON」匯出`;
      void reportUploaded("stress-"+presetName, stressStatus);
      stressRunning = false;
      stressButton.disabled = false;
    }
    stressButton.addEventListener("click", async () => {
      try { await runStressTest(); }
      finally { stressRunning = false; stressButton.disabled = false; }
    });
    abaButton.addEventListener("click",() => { void runBarrierABA(); });
    const buildPayload = (manual=false) => {
      let hd = null;
      try {
        const sum = platform.HD2D_V04R?.summary?.();
        if (sum) {
          hd = {backend:sum.backend, phase:sum.phase, losses:sum.losses, releases:sum.releases,
            worldFrames:sum.worldFrames, canvasFrames:sum.canvasFrames, frameTime:sum.frameTime,
            fallbacks:sum.fallbacks, lastCounters:copyCounters(sum.lastCounters || null),
            gpuTiming:gpuTimingStats(sum.gpu?.gpu, sum.gpu?.gpuTimerSupported, sum.gpu?.disjoint)};
          // M6-CROSS-STAGE-ROOT-CAUSE-HIGH: serializable per-tile attribution
          // (DEV opt-in only; omitted when no diagnostic data exists).
          const attr = sum.hazardAttribution;
          if (attr && (attr.repaints > 0 || attr.pendingTags > 0))
            hd.hazardAttribution = {...attr, byHitSet:[...(attr.byHitSet || [])]};
          // M6-S4-SCENERY-PANEL-DELIVERY: scenery isolation runner results
          // (DEV opt-in only; omitted when the button has not run).
          if (m6scenResultLatest) hd.sceneryIsolation = m6scenResultLatest;
          if (m6portResultLatest) hd.portIsolation = m6portResultLatest;
          if (m6c1ResultLatest) hd.c1Lossless = m6c1ResultLatest;
          if (m6c2ResultLatest) hd.c2Lossless = m6c2ResultLatest;
          if (m6v1ResultLatest && (manual || !m6v1ResultLatest.arms)) hd.v1Mist = m6v1ResultLatest;
          if (m6v1c1aResultLatest) hd.v1c1a = m6v1c1aResultLatest;
        }
      } catch { hd = null; }
      return {...api.report(), ...(barrierABAResult ? {barrierABA:barrierABAResult} : {}),
        ...(renderTest ? {renderTest} : {}), ...(isoTest ? {isoTest} : {}),
        ...(longRunTest ? {longRunTest} : {}),
        ...(mistTest ? {mistTest} : {}),
        ...(damageTest ? {damageTest} : {}),
        ...(stressTestResult ? {stressTest:stressTestResult} : {}), ...(hd ? {hd} : {})};
    };
    // Auto-return results to the preview server (scratch/perf-reports) so
    // iPad runs need no manual download/rename. Failure keeps manual export.
    const uploadReport = async (label, payload = null, msaaOn = currentMsaaOn) => {
      try {
        if (!/^https?:$/.test(platform.location?.protocol || ""))
          return {ok:false,status:"non-http"};
        const mode = settingsNow().spriteOpt || "optimized";
        const msaaTag = msaaOn ? "-msaa1" : "-msaa0";
        const res = await platform.fetch(`/__perf-report?label=${encodeURIComponent(label+msaaTag+"-"+mode)}`,
          {method:"POST", headers:{"content-type":"application/json"},
           body:JSON.stringify(payload ?? buildPayload())});
        let file=null; try { file=(await res.json())?.file ?? null; } catch {}
        return {ok:res.ok,status:res.status,file};
      } catch (error) { return {ok:false,status:String(error?.message||error)}; }
    };
    const reportUploaded = async (label, el, msaaOn = currentMsaaOn) => {
      const result = await uploadReport(label,null,msaaOn);
      el.textContent += result.ok
        ? `；已自動匯回 PC scratch/perf-reports/${result.file||""}`
        : `；自動匯回失敗（${result.status}），請手動下載 JSON`;
      return result;
    };
    download.addEventListener("click",() => {
      const payload = buildPayload(true);
      const url = platform.URL.createObjectURL(new platform.Blob([JSON.stringify(payload,null,2)],{type:"application/json"}));
      const link = doc.createElement("a");
      link.href = url;
      link.download = "yokai-port-performance.json";
      doc.body.append(link);
      link.click();
      link.remove();
      platform.setTimeout(() => platform.URL.revokeObjectURL(url),10000);
    });
  if (api.restartOverrun) {
      const groups = doc.createElement("select"), run = doc.createElement("button");
      const quick = doc.createElement("button"), full = doc.createElement("button");
      const captions = new Map([[quick,"快速比較 A → E → A（約 9 分鐘）"],
        [full,"完整測試 A → B → C → D → E → F → G → A（約 25 分鐘）"],
        [run,"M5-45 單組壓測（180 秒）"]]);
      for (const [button, caption] of captions) {
        button.type="button";
        button.textContent=caption;
        button.style.cssText="display:block;width:100%;min-height:40px;margin:4px 0;white-space:normal";
      }
      groups.setAttribute("aria-label","M5-45 渲染組合");
      for (const id of Object.keys(RENDER_CASES)) {
        const option=doc.createElement("option");
        option.value=id;
        option.textContent=id==="F" ? "F 地板 75%" :
          id==="G" ? "G 世界 75%・HUD 100%" : `${id} ${RENDER_CASES[id]*100}%`;
        groups.append(option);
      }
      // M5-51 isolation suite: full 10-group run, resume, and single group.
      const isoFull=doc.createElement("button"), isoResume=doc.createElement("button");
      const m554=doc.createElement("button");
      const selfCheck=doc.createElement("button");
      const m559=doc.createElement("button");
      const m562=doc.createElement("button");
      const m6s4=doc.createElement("button");
      const bambooSubButton=doc.createElement("button");
      const m6s4three=doc.createElement("button");
      const m6scen=doc.createElement("button");
      let m6scenRunning=false;
      const m6c1a=doc.createElement("button");
      const m6c1b=doc.createElement("button");
      let m6c1Running=false;
      const m6c2=doc.createElement("button");
      let m6c2Running=false;
      const m6v1=doc.createElement("button");
      const m6v1c1a=doc.createElement("button");
      const m6v1Toggle=doc.createElement("button");
      let m6v1Running=false;
      const m6port=doc.createElement("button");
      let m6portRunning=false;
      const m6cul=doc.createElement("button");
      const m6culFlip=doc.createElement("button");
      const m563LongRun=doc.createElement("button");
      const m566Quick=doc.createElement("button");
      const m569fBtn=doc.createElement("button");
      const m567=doc.createElement("button");
      const m568=doc.createElement("button");
      const mistCaption="M5-67 霧氣 A/B/A（45 秒／組）";
      const damageCaption="M5-68 傷害數字 A/B/A（45 秒／組）";
      const msaaCompareBar=doc.createElement("div");
      const msaaToggle=doc.createElement("button");
      const holdCompareBtn=doc.createElement("button");
      const moveCompareBtn=doc.createElement("button");
      const glReadout=doc.createElement("span");
      const isoGroups=doc.createElement("select"), isoRun=doc.createElement("button");
      const wakeStatus=doc.createElement("span");
      const m562Caption=()=>`M5-62 GPU 因果${currentMsaaOn?"（MSAA=1）":"（MSAA=0）"}：baseline→foreground(Canvas)→mist(霧)→shadow(陰影)→baseline-final（30 秒/組）`;
      const m6s4Caption="S4 短隔離 A/B/A（45 秒/組・約 5 分鐘）：baseline→overdraw→shader→foreground→logic→baseline-final";
      const m6s4threeCaption="S4 三段 baseline→overdraw→baseline-final（45 秒/組・約 3 分鐘）";
      const m6scenCaption="S4 scenery 隔離（同局 50s 暖機＋15s×6：baseline/no-scenery-shadow/no-scenery-solid×2・約 3.5 分鐘）";
      const m6c1aCaption="S4 C1a 畫外 solid 不斷批 A/B/A（預設關・同局 90s 暖機＋15s×3・約 2.5 分鐘）";
      const m6c1bCaption="S4 C1b shadowKey 正規化 A/B/A（預設關・同局 90s 暖機＋15s×3・約 2.5 分鐘）";
      const m6c2Caption="S4 C2 scenery shader 無損 A/B/A（預設關・haze+protect+FrontSide・同局 90s 暖機＋15s×3・約 2.5 分鐘）";
      const m6v1Caption="S4 V1 三層世界霧面 A/B/A（重開三局・180s×3・約 10 分鐘）";
      const m6v1c1aCaption="S4 V1+C1a 合併 A/B/A（預設關・同局 90s 暖機＋15s×3・約 2.5 分鐘）";
      const m6v1ToggleCaption=()=>hdOf()?.v1MistEvidence?.()?.off===false
        ?"S4 V1 世界霧面：目前開（3 層比較）→ 點擊恢復預設關閉"
        :"S4 V1 世界霧面：目前關（預設）→ 點擊開啟 3 層比較";
      // Historical isolation baselines require three planes. Keep the
      // original verifier and scope this reference to the diagnostic.
      const useThreeLayerReference=()=>{
        const hd=hdOf(), prior=hd?.v1MistEvidence?.();
        if (prior?.gate!==true || !prior.off) return;
        hd.setV1MistOff(false);
        return ()=>hd.setV1MistOff(true);
      };
      const m6portCaption="S2 雨港隔離（同局 50s 暖機＋15s×10：baseline/raster凍結/濕地shader關/雨關/portsub部分上傳R2×2＋warning診斷・約 4 分鐘）";
      const m6culCaption="M6 solid 剔除 A/B/A（預設關）：baseline→cull-on→baseline-final（45 秒/組・約 2.5 分鐘）";
      const m6culFlipCaption="M6 solid 剔除反序 B/A/B（預設關）：cull-on→baseline→cull-on-final（45 秒/組・約 2.5 分鐘）";
      const m563Caption=()=>`M5-63 一鍵 10 分鐘效能驗收${currentMsaaOn?"（MSAA=1）":"（MSAA=0）"}（600 秒・10 分桶・5% 衰退門檻）`;
      const m566Caption=()=>`M5-66 快速長壓測${currentMsaaOn?"（MSAA=1）":"（MSAA=0）"}（120 秒・10 分桶）`;
      const m569fCaption=()=>`M5-69F elapsed=300 起跑壓測${currentMsaaOn?"（MSAA=1）":"（MSAA=0）"}（300 秒・10 分桶）`;
      const msaaToggleCaption=()=>currentMsaaOn
        ? "MSAA 畫質對比：目前 開（4x DEV 對照）→ 點擊切 關（0x 預設）"
        : "MSAA 畫質對比：目前 關（0x 預設）→ 點擊切 開（4x DEV 對照）";
      const isoCaptions=new Map([[isoFull,"M5-51 完整隔離測試（10 組・約 30 分鐘）"],
        [isoResume,"M5-51 續測未完成組別"],[isoRun,"M5-51 單組壓測（180 秒）"],
        [m554,"M5-54 集中驗收：baseline→shader(E1)→buffer(E4)→baseline-final（4 組・約 12 分鐘，含 E5 分段計時）"],
        [selfCheck,"DEV 快速自檢（15 秒：shader 計數＋分段計時＋自動匯回）"],
        [m559,"M5-59 Texture 快取 A/B/A：關→開→關（30 秒/組・約 1.5 分鐘）"],
        [m562,m562Caption()],
        [m6s4,m6s4Caption],
        [bambooSubButton,"S4 竹斬／竹筍局部上傳 A/B/A（每組 45 秒）"],
        [m6s4three,m6s4threeCaption],
        [m6scen,m6scenCaption],
        [m6c1a,m6c1aCaption],
        [m6c1b,m6c1bCaption],
        [m6c2,m6c2Caption],
        [m6v1,m6v1Caption],
        [m6v1c1a,m6v1c1aCaption],
        [m6port,m6portCaption],
        [m6cul,m6culCaption],
        [m6culFlip,m6culFlipCaption],
        [m563LongRun,m563Caption()],
        [m566Quick,m566Caption()],[m569fBtn,m569fCaption()],[m567,mistCaption],[m568,damageCaption]]);
      for (const [button,caption] of isoCaptions) {
        button.type="button"; button.textContent=caption;
        button.style.cssText="display:block;width:100%;min-height:40px;margin:4px 0;white-space:normal";
      }
      msaaCompareBar.style.cssText="margin:4px 0;padding:4px 6px;border:1px solid #3c5673;border-radius:4px";
      for (const [btn,text] of [[msaaToggle,msaaToggleCaption()],
          [holdCompareBtn,"定格對比：關（建築邊緣／角色／技能／地形）"],
          [moveCompareBtn,"巡邏移動對比：關（觀察移動鋸齒與閃爍）"]]) {
        btn.type="button"; btn.textContent=text;
        btn.style.cssText="display:block;width:100%;min-height:36px;margin:3px 0;white-space:normal";
      }
      glReadout.setAttribute("aria-live","polite");
      glReadout.style.cssText="display:block;font-size:12px;opacity:.9;white-space:normal";
      const refreshGlReadout=()=>{
        const attrs=hdOf()?.summary?.()?.lastCounters?.glAttrs;
        if (attrs) {
          glReadout.textContent=`WebGL：antialias=${attrs.antialias} samples=${attrs.samples} sampleBuffers=${attrs.sampleBuffers} backing=${attrs.backing?.join("×")||"?"} player=${attrs.playerHalfRes===true?"half":attrs.playerHalfRes===false?"full":"?"}`;
        } else {
          glReadout.textContent=`WebGL：尚未進第一關 HD-2D（預定 MSAA=${currentMsaaOn?"開":"關"}）`;
        }
      };
      const syncMsaaUi=()=>{
        summaryTitle.textContent=currentMsaaOn?"效能實驗（MSAA=1）":"效能實驗";
        isoCaptions.set(m562,m562Caption());
        isoCaptions.set(m563LongRun,m563Caption());
        isoCaptions.set(m566Quick,m566Caption());
        isoCaptions.set(m569fBtn,m569fCaption());
        if (!stressRunning) {
          m562.textContent=m562Caption();
          m563LongRun.textContent=m563Caption();
          m566Quick.textContent=m566Caption();
          m569fBtn.textContent=m569fCaption();
        }
        msaaToggle.textContent=msaaToggleCaption();
        refreshGlReadout();
      };
      let holdCompareOn=false, moveCompareOn=false;
      msaaToggle.addEventListener("click",()=>{
        if (stressRunning || barrierABARunning) return;
        const next=!currentMsaaOn;
        const res=hdOf()?.setMsaa?.(next);
        currentMsaaOn=next;
        syncMsaaUi();
        stressStatus.textContent=res
          ? `已即時切換 MSAA=${next?"開（4x）":"關（0x）"}（同畫面重建 WebGL，請對比建築／角色／技能／地形）`
          : `已設預定 MSAA=${next?"開（4x）":"關（0x）"}（進入第一關 HD-2D 後生效）`;
        platform.setTimeout(refreshGlReadout, 300);
        platform.setTimeout(refreshGlReadout, 900);
      });
      holdCompareBtn.addEventListener("click",()=>{
        if (stressRunning || barrierABARunning) return;
        holdCompareOn=!holdCompareOn;
        if (holdCompareOn) moveCompareOn=false;
        moveCompareBtn.textContent=moveCompareOn?"巡邏移動對比：開（點擊停止）":"巡邏移動對比：關（觀察移動鋸齒與閃爍）";
        holdCompareBtn.textContent=holdCompareOn?"定格對比：開（點擊解除定格）":"定格對比：關（建築邊緣／角色／技能／地形）";
        api.configure({...settingsNow(),stressLoad:"off",hold:holdCompareOn,deliveryReading:holdCompareOn});
        if (holdCompareOn) api.armDeliveryBarrier?.();
        stressStatus.textContent=holdCompareOn
          ? "定格對比已開啟：現在可直接點上方「MSAA 畫質對比」於同一畫面切換開／關"
          : "定格對比已關閉";
        refreshGlReadout();
      });
      moveCompareBtn.addEventListener("click",()=>{
        if (stressRunning || barrierABARunning) return;
        moveCompareOn=!moveCompareOn;
        if (moveCompareOn) holdCompareOn=false;
        holdCompareBtn.textContent=holdCompareOn?"定格對比：開（點擊解除定格）":"定格對比：關（建築邊緣／角色／技能／地形）";
        moveCompareBtn.textContent=moveCompareOn?"巡邏移動對比：開（點擊停止）":"巡邏移動對比：關（觀察移動鋸齒與閃爍）";
        api.configure({...settingsNow(),hold:false,stressLoad:moveCompareOn?"late":"off",deliveryReading:moveCompareOn});
        if (moveCompareOn) api.armDeliveryBarrier?.();
        stressStatus.textContent=moveCompareOn
          ? "巡邏移動對比已開啟（後期技能＋建築移動）：點上方「MSAA 畫質對比」觀察移動邊緣閃爍"
          : "巡邏移動對比已關閉";
        refreshGlReadout();
      });
      msaaCompareBar.append(msaaToggle, holdCompareBtn, moveCompareBtn, glReadout);
      refreshGlReadout();
      wakeStatus.setAttribute("aria-live","polite");
      wakeStatus.style.cssText="display:block;white-space:normal";
      const wakeInitial=wakeLockSupport(platform.navigator,platform.isSecureContext);
      wakeStatus.textContent=wakeInitial.available?"Wake Lock：支援（開始 M5-51 時取得）":
        `Wake Lock：不支援（${wakeInitial.reason}）。LAN HTTP 測試請保持前景並接電源。`;
      isoGroups.setAttribute("aria-label","M5-51 隔離組別");
      for (const id of [...ISO_CASE_SEQUENCE,"shader","texcache-off","texcache-on","texcache-off-final","cull-on","cull-on-final"]) {
        const option=doc.createElement("option");
        option.value=id;
        option.textContent=`${id} ${ISO_CASES[id].label}`;
        isoGroups.append(option);
      }
      const startIso=async (sequence,button,mode,durationOverrideMs=null) => {
        if (stressRunning || barrierABARunning) {
          if (button.textContent==="中止 M5-51") stopIso=true;
          return;
        }
        const initial=reportOf();
        if (!perfStageAllowed(initial.state?.stage) || initial.state.gameState!=="play" || hdOf()?.summary?.()?.backend!=="HD-2D") {
          stressStatus.textContent=perfGateMessage(initial.state?.stage, currentBackend(), "隔離套件");
          return;
        }
        const currentBacking=hdOf().summary().backing;
        let restoredRuns=[], restoredRoute=null;
        const wantedSpriteOpt=settingsNow().spriteOpt;
        const modeMatches=run=>run.valid && run.requestedSpriteOpt===wantedSpriteOpt &&
          (run.id==="logic" || run.effectiveSpriteOpt===wantedSpriteOpt);
        if (mode!=="fresh") {
          if (isoTest && !isoTest.running) {
            restoredRuns=isoTest.runs.filter(modeMatches); restoredRoute=isoTest.route||null;
          } else {
            const stored=loadIsoTest();
            if (stored && (stored.stage == null || stored.stage===initial.state?.stage) && stored.requestedSpriteOpt===wantedSpriteOpt &&
                JSON.stringify(stored.reference)===JSON.stringify(currentBacking)) {
              restoredRuns=stored.runs.filter(modeMatches); restoredRoute=stored.route||null;
            }
          }
        } else clearIsoTestStorage();
        stressRunning=true; stopIso=false;
        const locked=[isoGroups,select,toggle,refreshTerrain,stressButton,abaButton,quick,full,groups,run,
          msaaToggle,holdCompareBtn,moveCompareBtn,
          ...inputs.values(),...[isoFull,isoResume,isoRun,m554,selfCheck,m559,m562,m6s4,m6cul,m6culFlip,m563LongRun].filter(other=>other!==button)];
        for (const input of locked) input.disabled=true;
        const previous=inputs.get("stressLoad").selectedIndex, previousScene=select.selectedIndex;
        button.textContent="中止 M5-51";
        const events=[];
        const recordEvent=type=>{ events.push({type,at:new Date().toISOString(),hidden:!!doc.hidden}); };
        const interrupt=()=>{ recordEvent(doc.hidden?"visibility-hidden":"interrupt"); stopIso=true; };
        const onResize=()=>{ recordEvent("resize"); stopIso=true; };
        const onFreeze=()=>{ recordEvent("freeze"); stopIso=true; };
        doc.addEventListener("visibilitychange",interrupt);
        platform.addEventListener?.("resize",onResize);
        platform.addEventListener?.("freeze",onFreeze);
        stressTestResult=barrierABAResult=null;
        const wakeInfo=wakeLockSupport(platform.navigator,platform.isSecureContext);
        const isM562 = sequence.length===5 && sequence[0]==="baseline" && sequence[1]==="foreground" &&
          sequence[2]==="mist" && sequence[3]==="shadow" && sequence[4]==="baseline-final";
        const isS4Short = sequence.length===S4_SHORT_SEQUENCE.length &&
          sequence.every((id,index)=>id===S4_SHORT_SEQUENCE[index]);
        const isS4Three = sequence.length===S4_THREE_SEQUENCE.length &&
          sequence.every((id,index)=>id===S4_THREE_SEQUENCE[index]);
        const suiteRevision = sequence.includes("bamboosub") ? "m6s4dirty-r1" : isM562 ? "m562-v1"
          : isS4Short ? "m6s4p2-v1"
          : isS4Three ? "m6s4p3-v1"
          : sequence[0]==="cull-on" ? "m6cul-v3-bab"
          : sequence.includes("cull-on") ? "m6cul-v2"
          : sequence.includes("texcache-on") ? "m559-v1"
          : sequence.includes("shader") ? "m554-v1" : "m551-v1";
        const suiteLabel = suiteRevision==="m6s4dirty-r1" ? "S4 局部上傳" : isM562 ? "M5-62" : isS4Short ? "S4-PERF-02"
          : isS4Three ? "S4-PERF-03"
          : suiteRevision==="m6cul-v2" || suiteRevision==="m6cul-v3-bab" ? "M6-CULL"
          : suiteRevision==="m554-v1" ? "M5-54" : suiteRevision==="m559-v1" ? "M5-59" : "M5-51";
        isoTest={revision:suiteRevision,createdAt:new Date().toISOString(),device:deviceInfo(),
          stage:initial.state?.stage ?? null,backend:currentBackend(),
          entry:bambooLanPerf ? "s4br-lan-8857" : (platform.DEV_MODE?.isV06LanExport?.(platform.location) ? "v06-lan-8857" : "other"),
          backing:currentBacking,
          requestedSpriteOpt:settingsNow().spriteOpt,requestedMsaa:currentMsaaOn?1:0,
          autoRun:autoRunParam||null,glAttrs:hdOf()?.summary?.()?.lastCounters?.glAttrs??null,
          sequence:[...sequence],preset:"overrun",combatSeed:543,durationMs:durationOverrideMs??RENDER_RUN_MS,
          running:true,runs:[...restoredRuns],route:restoredRoute,events,resumed:mode!=="fresh"&&restoredRuns.length>0,
          wakeLock:{...wakeInfo,attempted:false,state:wakeInfo.available?"supported":"unavailable"}};
        let restoreMist;
        try {
          if (bambooOverrunEntry) restoreMist=useThreeLayerReference();
          api.configure({spriteOpt:settingsNow().spriteOpt});
          isoTest.reference ??= hdOf().summary().backing;
          if (wakeInfo.available) {
            isoTest.wakeLock.attempted=true;
            try {
              wakeLockHandle=await platform.navigator.wakeLock.request("screen");
              isoTest.wakeLock.state="active";
              wakeLockHandle.addEventListener?.("release",()=>{ if (isoTest) isoTest.wakeLock.state="released"; });
              wakeStatus.textContent="Wake Lock：已取得（測試中保持螢幕開啟）";
            } catch (error) {
              isoTest.wakeLock.state="error"; isoTest.wakeLock.reason=String(error?.message||error);
              wakeStatus.textContent=`Wake Lock：取得失敗（${error?.message||error}）。請保持前景並接電源。`;
            }
          }
          for (const id of sequence) {
            if (stopIso) break;
            if (mode==="resume" && isoTest.runs.some(run=>run.id===id && run.valid)) {
              stressStatus.textContent=`${suiteLabel} 續測：${id} 已有有效結果，跳過`;
              continue;
            }
            const result=await runStressTest(null,id,durationOverrideMs);
            if (!isoTest.glAttrs && result?.glAttrs) isoTest.glAttrs=result.glAttrs;
            const validCount=new Set(isoTest.runs.filter(run=>run.valid).map(run=>run.id)).size;
            stressStatus.textContent=`${suiteLabel} ${id} ${result?.valid?`完成 ${result.avgFps} FPS`:"無效（見 JSON）"}；已保留有效 ${validCount}/${sequence.length} 組，可下載 JSON`;
            // A completed but invalid measurement must not suppress the final
            // baseline: keep its evidence and allow only the bad case to be retested.
            // Actual interruption/backend loss remains a hard stop.
            const fatalReasons=new Set(["run-aborted","document-hidden","hd-interrupted","backend-or-case-changed","incomplete-or-stalled"]);
            if (stopIso || !result || result.invalidReasons?.some(reason=>fatalReasons.has(reason))) break;
          }
          isoTest.comparison=compareIsoRuns(isoTest.runs,isoTest.sequence);
          const validIds=new Set(isoTest.runs.filter(run=>run.valid).map(run=>run.id));
          isoTest.complete=sequence.every(id=>validIds.has(id));
        } catch (error) {
          isoTest.error=String(error.message); isoTest.errorStack=String(error.stack||''); stressStatus.textContent=`測試初始化失敗：${isoTest.error}`;
          isoTest.comparison=compareIsoRuns(isoTest.runs,isoTest.sequence);
          isoTest.complete=false;
        } finally {
          restoreMist?.();
          doc.removeEventListener("visibilitychange",interrupt);
          platform.removeEventListener?.("resize",onResize);
          platform.removeEventListener?.("freeze",onFreeze);
          try { await wakeLockHandle?.release?.(); } catch {}
          wakeLockHandle=null;
          if (isoTest?.wakeLock?.state==="active") isoTest.wakeLock.state="released";
          isoTest.running=stressRunning=false;
          for (const input of locked) input.disabled=false;
          button.textContent=isoCaptions.get(button);
          select.selectedIndex=previousScene;
          inputs.get("stressLoad") && (inputs.get("stressLoad").selectedIndex=previous);
          api.configure(initial.config);
          applyPlayerTextureMode(initial.config.playerTexture);
          // Record the post-run config so the exported JSON proves every
          // isolation setting (resolution, player texture, terrain cache)
          // was restored, not just assumed.
          try { isoTest.restored = {config: reportOf().config ?? null}; } catch { isoTest.restored = null; }
          persistIsoTest();
          const scores=isoTest.runs.filter(run=>run.valid).map(run=>`${run.id}:${run.avgFps}`).join(" ");
          const driftWarn=isoTest.comparison?.notes?.includes("baseline-drift")
            ? (Math.abs(isoTest.comparison.baselineDriftPct ?? 0) > 10
              ? "；警告：基準漂移 >10%（超過 5% 門檻），本輪不可作效能證據"
              : `；警告：基準漂移 >5%（${isoTest.comparison.baselineDriftPct}%），本輪不可作效能證據`) : "";
          stressStatus.textContent=`${suiteLabel} ${isoTest.complete?"完成":stopIso?"中斷":"未完成"} ${scores}${driftWarn}，可下載診斷 JSON`;
          void reportUploaded((isoTest.revision||"m5-51")+"-iso", stressStatus);
        }
      };
      const startLongRun=async (durationOverrideMs=null, activeButton=m563LongRun, phase=null, options=null) => {
        const damagePhase=activeButton===m568;
        const isM569f=activeButton===m569fBtn || Number(options?.elapsedStart) > 0;
        const caption=damagePhase ? damageCaption : mistCaption;
        const isQuick=!isM569f && Number.isFinite(durationOverrideMs) && durationOverrideMs > 0 && durationOverrideMs < LONG_RUN_DURATION_MS;
        const suite=damagePhase ? "M5-68" : "M5-67";
        const abortCaption=options?.abortCaption || (phase ? `中止 ${suite}` : isM569f ? "中止 M5-69F" : isQuick ? "中止 M5-66" : "中止 M5-63");
        if (stressRunning || barrierABARunning) {
          if (longRunTest?.running && activeButton.textContent===abortCaption) stopLongRun=true;
          return;
        }
        const runLabel=options?.label || (phase ? `${suite} ${phase.id} ${phase.mode}` :
          isM569f ? "M5-69F elapsed=300 起跑壓測（300 秒）" :
          isQuick ? "M5-66 快速長壓測（120 秒）" : "M5-63 10 分鐘驗收");
        const initial=reportOf();
        if (initial.state?.stage!=="night-town" || initial.state.gameState!=="play" || hdOf()?.summary?.()?.backend!=="HD-2D") {
          stressStatus.textContent=`${runLabel}：目前關卡「${initial.state?.stage ?? "?"}」、後端「${currentBackend() ?? "?"}」；長壓測僅支援第一關 HD-2D，請用 ?v06Export=1&perf=1&autorun=m566（120 秒）等既有 S1 入口。不會輸出可比較的 HD 成績。`;
          return;
        }
        const durationMs = Number.isFinite(platform.longRunDurationMs) && platform.longRunDurationMs > 0
          ? platform.longRunDurationMs
          : (Number.isFinite(durationOverrideMs) && durationOverrideMs > 0 ? durationOverrideMs : LONG_RUN_DURATION_MS);
        const bucketCount = 10;
        const bucketMs = durationMs / bucketCount;
        const elapsedStart = Number.isFinite(options?.elapsedStart) && options.elapsedStart > 0 ? options.elapsedStart : 0;
        stressRunning=true; stopLongRun=false;
        const locked=[isoGroups,select,toggle,refreshTerrain,stressButton,abaButton,quick,full,groups,run,
          msaaToggle,holdCompareBtn,moveCompareBtn,
          ...inputs.values(),isoFull,isoResume,isoRun,m554,selfCheck,m559,m562,
          ...[m563LongRun,m566Quick,m569fBtn,m567,m568].filter(btn=>btn!==activeButton)];
        for (const input of locked) input.disabled=true;
        const previous=inputs.get("stressLoad").selectedIndex, previousScene=select.selectedIndex;
        activeButton.textContent=abortCaption;
        const invalidReasons=[];
        const recordInterrupt=reason=>{ if (!invalidReasons.includes(reason)) invalidReasons.push(reason); stopLongRun=true; };
        const onVis=()=>{ if (doc.hidden) recordInterrupt("document-hidden"); };
        const onResize=()=>recordInterrupt("resize");
        const onFreeze=()=>recordInterrupt("freeze");
        doc.addEventListener("visibilitychange",onVis);
        platform.addEventListener?.("resize",onResize);
        platform.addEventListener?.("freeze",onFreeze);
        const wakeInfo=wakeLockSupport(platform.navigator,platform.isSecureContext);
        const wakeState={...wakeInfo,attempted:false,state:wakeInfo.available?"supported":"unavailable"};
        longRunTest={revision:"m563-10m-v1",running:true,durationMs,elapsedStart,requestedMsaa:currentMsaaOn?1:0};
        const settings=settingsNow();
        const preset=STRESS_PRESETS.overrun;
        const base={...defaults,stressLoad:"overrun",deliveryReading:true,isoCase:"baseline",resolution:1,spriteOpt:settings.spriteOpt,elapsedStart};
        if (damagePhase) Object.assign(base,{damageText:phase.mode,damageBenchmark:true});
        const intervals=[], worldSamples=[], prepareSamples=[], submitSamples=[], callbackSamples=[], outsideSamples=[];
        let callsSum=0, callsCount=0, instancesSum=0, instancesCount=0, peakTextureBytes=0;
        let maxInterval=0, maxIntervalAtSec=null, rowsLengthEnd=null, rowsLengthMax=null;
        const uploadByKindDelta=Object.create(null);
        let pollCount=0, pollMsTotal=0, pollMaxMs=0, drainMsTotal=0;
        const mistFrames={};
        let mistBackingMismatch=false, mistMsaaMismatch=false;
        let damageAudit=null, damageAuditActive=false;
        let gameElapsedStart=null, gameElapsedEnd=null;
        let enemyTypesStart=null, enemyTypesEnd=null, initialSpawns=null, topUpCountEnd=null, minTaggedHpAll=null;
        let playerStart=null, playerEnd=null, playerBoundsAll=null;
        const buckets=Array.from({length:bucketCount},()=>({dts:[],prepares:[],submits:[],callbacks:[],outsides:[],
          polls:0,peakTextureBytes:0,maxInterval:0,maxIntervalAtSec:null,
          rowsLengthEnd:null,rowsLengthMax:null,uploadByKindDelta:Object.create(null),
          reuploadStart:null,reuploadEnd:null,reuploadBytesDelta:null,
          enemyTypes:null,topUpStart:null,topUpCount:null,topUpDelta:null,minTaggedHp:null,
          player:null,playerBounds:null,gameElapsedStart:null,gameElapsedEnd:null}));
        const updateBounds=(bounds, pos)=>{
          if (!Array.isArray(pos) || pos.length<2 || !Number.isFinite(pos[0]) || !Number.isFinite(pos[1])) return bounds;
          if (!bounds) return {minX:pos[0],maxX:pos[0],minY:pos[1],maxY:pos[1]};
          if (pos[0]<bounds.minX) bounds.minX=pos[0];
          if (pos[0]>bounds.maxX) bounds.maxX=pos[0];
          if (pos[1]<bounds.minY) bounds.minY=pos[1];
          if (pos[1]>bounds.maxY) bounds.maxY=pos[1];
          return bounds;
        };
        const recordPollDiag=(bIdx, st)=>{
          if (!st) return;
          const b=buckets[bIdx];
          if (Number.isFinite(st.elapsed)) {
            if (gameElapsedStart===null) gameElapsedStart=st.elapsed;
            gameElapsedEnd=st.elapsed;
            if (b.gameElapsedStart===null) b.gameElapsedStart=st.elapsed;
            b.gameElapsedEnd=st.elapsed;
          }
          if (st.enemyTypes && typeof st.enemyTypes==="object") {
            if (!enemyTypesStart) enemyTypesStart={...st.enemyTypes};
            enemyTypesEnd={...st.enemyTypes};
            b.enemyTypes={...st.enemyTypes};
          }
          const ps=st.perfStress;
          if (ps) {
            if (Number.isFinite(ps.initialSpawns)) initialSpawns=ps.initialSpawns;
            if (Number.isFinite(ps.topUpCount)) {
              topUpCountEnd=ps.topUpCount;
              if (b.topUpStart===null) b.topUpStart=ps.topUpCount;
              b.topUpCount=ps.topUpCount;
              b.topUpDelta=ps.topUpCount - b.topUpStart;
            }
            if (Number.isFinite(ps.minTaggedHp)) {
              if (minTaggedHpAll===null || ps.minTaggedHp<minTaggedHpAll) minTaggedHpAll=ps.minTaggedHp;
              if (b.minTaggedHp===null || ps.minTaggedHp<b.minTaggedHp) b.minTaggedHp=ps.minTaggedHp;
            }
          }
          if (Array.isArray(st.player) && st.player.length>=2) {
            if (!playerStart) playerStart=[st.player[0],st.player[1]];
            playerEnd=[st.player[0],st.player[1]];
            playerBoundsAll=updateBounds(playerBoundsAll, playerEnd);
            b.player=[st.player[0],st.player[1]];
            b.playerBounds=updateBounds(b.playerBounds, b.player);
          }
        };
        let startedAtMs=0, elapsedMs=0, startCounters=null, endCounters=null, startSummary=null, endSummary=null;
        let loadMax={enemies:0,projectiles:0,enemyBullets:0}, bossSeen=false;
        try {
          if (wakeInfo.available) {
            wakeState.attempted=true;
            try {
              wakeLockHandle=await platform.navigator.wakeLock.request("screen");
              wakeState.state="active";
              wakeLockHandle.addEventListener?.("release",()=>{ wakeState.state="released"; });
              wakeStatus.textContent=`Wake Lock：已取得（${runLabel}測試中保持螢幕開啟）`;
            } catch (error) {
              wakeState.state="error"; wakeState.reason=String(error?.message||error);
            }
          }
          api.restartOverrun();
          api.configure(base);
          try { hdOf()?.invalidateTextures?.(); } catch {}
          api.armDeliveryBarrier?.();
          applyPlayerTextureMode(base.playerTexture);
          stressStatus.textContent=`${runLabel}${!currentMsaaOn?"（MSAA=0）":""}：暖機中…`;
          const warm=await waitFrames(120);
          if (warm.hidden) recordInterrupt("document-hidden");
          else if (warm.timedOut || warm.interrupted || stopLongRun) recordInterrupt("run-aborted");
          if (!stopLongRun) {
            api.resetSamples?.();
            api.startLongRunTiming?.();
            hdOf()?.resetMetrics?.(Math.min(durationMs, 180000));
            startSummary=hdOf()?.summary?.();
            startCounters=copyCounters(startSummary?.lastCounters || null);
            const startState=reportOf().state;
            const startRoute=startState?.perfStress?.route;
            recordPollDiag(0, startState);
            if (damagePhase) {
              api.startDamageAudit();
              damageAuditActive=true;
            }
            startedAtMs=clock();
            let lastSeenWallAt=startedAtMs - 1, drainCursor=0, pollCursor=null;
            const recordRow=(row)=>{
              const bIdx=Math.min(bucketCount-1, Math.max(0, Math.floor((row.wallAt - startedAtMs) / bucketMs)));
              const b=buckets[bIdx];
              if (Number.isFinite(row.dt) && row.dt > 0) {
                intervals.push(row.dt);
                b.dts.push(row.dt);
                const atSec=round((row.wallAt - startedAtMs) / 1000);
                if (row.dt > maxInterval) { maxInterval=row.dt; maxIntervalAtSec=atSec; }
                if (row.dt > b.maxInterval) { b.maxInterval=row.dt; b.maxIntervalAtSec=atSec; }
                if (Number.isFinite(row.textureBytes)) {
                  if (row.textureBytes > peakTextureBytes) peakTextureBytes=row.textureBytes;
                  if (row.textureBytes > b.peakTextureBytes) b.peakTextureBytes=row.textureBytes;
                }
              }
              if (Number.isFinite(row.worldMs)) worldSamples.push(row.worldMs);
              if (Number.isFinite(row.prepareMs)) { prepareSamples.push(row.prepareMs); b.prepares.push(row.prepareMs); }
              if (Number.isFinite(row.submitMs)) { submitSamples.push(row.submitMs); b.submits.push(row.submitMs); }
              if (row.uploadByKind && typeof row.uploadByKind==="object") {
                for (const [k, bytes] of Object.entries(row.uploadByKind)) {
                  if (!Number.isFinite(bytes) || bytes <= 0) continue;
                  uploadByKindDelta[k]=(uploadByKindDelta[k]||0)+bytes;
                  b.uploadByKindDelta[k]=(b.uploadByKindDelta[k]||0)+bytes;
                }
              }
              if (Number.isFinite(row.calls)) { callsSum+=row.calls; callsCount++; }
              if (Number.isFinite(row.instances)) { instancesSum+=row.instances; instancesCount++; }
            };
            const drainRows=(nowMs)=>{
              const drainStart=clock();
              const hd=hdOf();
              const usedPollRows=typeof hd?.pollRows==="function";
              const sum=usedPollRows ? hd.pollRows(pollCursor) : hd?.summary?.(true);
              if (usedPollRows && sum?.cursor) pollCursor=sum.cursor;
              endSummary=sum || endSummary;
              const rows=sum?.rows || [];
              const reupNow=sum?.lastCounters?.reuploadBytes;
              const curIdx=Math.min(bucketCount-1, Math.max(0, Math.floor((nowMs - startedAtMs) / bucketMs)));
              const curB=buckets[curIdx];
              curB.polls++;
              const rowLen=Number.isFinite(sum?.rowsLength) ? sum.rowsLength : (!usedPollRows ? rows.length : null);
              if (rowLen !== null) {
                rowsLengthEnd=rowLen;
                if (rowsLengthMax===null || rowLen>rowsLengthMax) rowsLengthMax=rowLen;
                curB.rowsLengthEnd=rowLen;
                if (curB.rowsLengthMax===null || rowLen>curB.rowsLengthMax) curB.rowsLengthMax=rowLen;
              }
              const timingDelta=api.drainLongRunTiming?.();
              if (timingDelta?.callback?.length) {
                for (let ti=0; ti<timingDelta.callback.length; ti++) {
                  const cb=timingDelta.callback[ti], out=timingDelta.outside[ti];
                  if (Number.isFinite(cb)) { callbackSamples.push(cb); curB.callbacks.push(cb); }
                  if (Number.isFinite(out)) { outsideSamples.push(out); curB.outsides.push(out); }
                }
              }
              if (Number.isFinite(reupNow)) {
                if (curB.reuploadStart===null) curB.reuploadStart=reupNow;
                curB.reuploadEnd=reupNow;
                curB.reuploadBytesDelta=reupNow - curB.reuploadStart;
              }
              if (usedPollRows) {
                const guardWallAt=!!(sum?.reset || sum?.dropped);
                for (let ri=0; ri<rows.length; ri++) {
                  const row=rows[ri];
                  if (!Number.isFinite(row?.wallAt) || row.wallAt < startedAtMs || row.wallAt > startedAtMs + durationMs) continue;
                  if (guardWallAt && row.wallAt <= lastSeenWallAt) continue;
                  if (row.wallAt > lastSeenWallAt) lastSeenWallAt=row.wallAt;
                  if (phase) {
                    const mode=row.mistLayers===3 ? row.mistMode ?? "unknown" : "layers-mismatch";
                    mistFrames[mode]=(mistFrames[mode]||0)+1;
                    if (row.glAttrs?.antialias!==false || row.glAttrs?.samples!==0) mistMsaaMismatch=true;
                    if (row.glAttrs?.backing?.join("x")!==phase.worldBacking) mistBackingMismatch=true;
                  }
                  recordRow(row);
                }
              } else {
                // Fallback when HD2D_V04R mock lacks pollRows: advance cursor on wallAt-ordered rows
                // and reset safely if the array was reset or trimmed.
                if (drainCursor>rows.length || (drainCursor>0 && rows[drainCursor-1]?.wallAt>lastSeenWallAt)) drainCursor=0;
                while (drainCursor<rows.length && rows[drainCursor]?.wallAt<=lastSeenWallAt) drainCursor++;
                for (let ri=drainCursor; ri<rows.length; ri++) {
                  const row=rows[ri];
                  if (!Number.isFinite(row?.wallAt) || row.wallAt <= lastSeenWallAt || row.wallAt < startedAtMs || row.wallAt > startedAtMs + durationMs) continue;
                  lastSeenWallAt=row.wallAt;
                  recordRow(row);
                }
                drainCursor=rows.length;
              }
              drainMsTotal+=Math.max(0, clock() - drainStart);
              return sum;
            };
            const fmtTime=sec=>{
              const s=Math.max(0, Math.floor(sec));
              return `${String(Math.floor(s/60)).padStart(2,"0")}:${String(s%60).padStart(2,"0")}`;
            };
            for (;;) {
              const remain=durationMs - (clock() - startedAtMs);
              await waitMs(Math.min(500, Math.max(1, remain)));
              if (doc.hidden) { recordInterrupt("document-hidden"); break; }
              if (stopLongRun) { recordInterrupt("run-aborted"); break; }
              const pollStart=clock();
              let shouldBreak=false;
              try {
                const nowMs=pollStart;
                const rep=api.pollLongRun ? api.pollLongRun() : reportOf();
                const bossCount=rep.state?.bossCount ?? rep.state?.boss?.length ?? 0;
                if (rep.state?.gameState && rep.state.gameState !== "play") { recordInterrupt("run-aborted"); shouldBreak=true; }
                else if (rep.state?.run!==startState?.run || rep.config?.isoCase!=="baseline" ||
                    rep.state?.perfStress?.tagged!==81 || rep.state.enemies!==81 ||
                    rep.state.fixtureGems!==512 || bossCount!==1) {
                  recordInterrupt("load-changed"); shouldBreak=true;
                } else if (startRoute?.length===4 && JSON.stringify(rep.state?.perfStress?.route)!==JSON.stringify(startRoute)) {
                  recordInterrupt("patrol-changed"); shouldBreak=true;
                } else {
                  loadMax.enemies=Math.max(loadMax.enemies, rep.state?.enemies || 0);
                  loadMax.projectiles=Math.max(loadMax.projectiles, rep.state?.projectiles || 0);
                  loadMax.enemyBullets=Math.max(loadMax.enemyBullets, rep.state?.enemyBullets || 0);
                  bossSeen=true;
                  const curIdx=Math.min(bucketCount-1, Math.max(0, Math.floor((nowMs - startedAtMs) / bucketMs)));
                  recordPollDiag(curIdx, rep.state);
                  const sum=drainRows(nowMs);
                  if (sum && (sum.backend!=="HD-2D" || sum.losses!==startSummary?.losses ||
                      sum.releases!==startSummary?.releases || sum.canvasFrames!==startSummary?.canvasFrames)) {
                    recordInterrupt("hd-interrupted"); shouldBreak=true;
                  } else {
                    elapsedMs=nowMs - startedAtMs;
                    const reupDelta=Number.isFinite(sum?.lastCounters?.reuploadBytes) && Number.isFinite(startCounters?.reuploadBytes)
                      ? sum.lastCounters.reuploadBytes - startCounters.reuploadBytes : 0;
                    stressStatus.textContent=`${runLabel}${!currentMsaaOn?"（MSAA=0）":""} ${fmtTime(elapsedMs/1000)} / ${fmtTime(durationMs/1000)}｜即時 ${rep.frame?.fps ?? "?"} FPS｜重傳 ${reupDelta} B`;
                    if (elapsedMs >= durationMs) shouldBreak=true;
                  }
                }
              } finally {
                const pollTook=Math.max(0, clock() - pollStart);
                pollMsTotal+=pollTook;
                if (pollTook > pollMaxMs) pollMaxMs=pollTook;
                pollCount++;
              }
              if (shouldBreak) break;
            }
            const finalPollStart=clock();
            const finalSum=drainRows(finalPollStart);
            const finalPollTook=Math.max(0, clock() - finalPollStart);
            pollMsTotal+=finalPollTook;
            if (finalPollTook > pollMaxMs) pollMaxMs=finalPollTook;
            pollCount++;
            endSummary=finalSum || endSummary;
            endCounters=copyCounters(endSummary?.lastCounters || null);
            if (!loadMax.projectiles || !bossSeen) invalidReasons.push("load-or-bucket-missing");
            if (phase) {
              const expectedMist=damagePhase ? "texture" : phase.mode;
              if (!mistFrames[expectedMist] || Object.keys(mistFrames).length!==1) invalidReasons.push("mist-mode-mismatch");
              if (mistMsaaMismatch) invalidReasons.push("msaa-mismatch");
              if (mistBackingMismatch || startSummary?.backing?.join("x")!==phase.hudBacking)
                invalidReasons.push("backing-mismatch");
            }
          }
        } catch (error) {
          invalidReasons.push("error:"+String(error?.message || error));
        } finally {
          if (damageAuditActive) {
            damageAudit=api.finishDamageAudit();
            const {atlas,timing}=damageAudit || {};
            if (!timing?.samples || timing.overflow) invalidReasons.push("damage-timing-unavailable");
            if (!atlas || (phase.mode==="atlas" ? !(atlas.atlasDraws>0 && atlas.hits>0) :
              !(atlas.originalDraws>0 && atlas.atlasDraws===0))) invalidReasons.push("damage-path-unverified");
            if (atlas && atlas.peakEntries>atlas.capacity) invalidReasons.push("damage-capacity-exceeded");
          }
          api.stopLongRunTiming?.();
          doc.removeEventListener("visibilitychange",onVis);
          platform.removeEventListener?.("resize",onResize);
          platform.removeEventListener?.("freeze",onFreeze);
          try { await wakeLockHandle?.release?.(); } catch {}
          wakeLockHandle=null;
          if (wakeState.state==="active") wakeState.state="released";
          stressRunning=false;
          for (const input of locked) input.disabled=false;
          activeButton.textContent=phase ? caption : activeButton===m569fBtn ? m569fCaption() : activeButton===m566Quick ? m566Caption() : m563Caption();
          select.selectedIndex=previousScene;
          inputs.get("stressLoad") && (inputs.get("stressLoad").selectedIndex=previous);
          api.configure(initial.config);
          applyPlayerTextureMode(initial.config.playerTexture);
          longRunTest=summarizeLongRun({
            intervals, worldSamples, prepareSamples, submitSamples, callbackSamples, outsideSamples,
            callsSum, callsCount, instancesSum, instancesCount,
            peakTextureBytes:peakTextureBytes || null,
            textureBudget:endCounters?.textureBudget ?? startCounters?.textureBudget ?? null,
            maxIntervalAtSec, rowsLengthEnd, rowsLengthMax, uploadByKindDelta,
            elapsedStart, gameElapsedStart, gameElapsedEnd,
            diagnostics:{enemyTypesStart, enemyTypesEnd, initialSpawns, topUpCount:topUpCountEnd,
              minTaggedHp:minTaggedHpAll, playerStart, playerEnd, playerBounds:playerBoundsAll},
            buckets, durationMs, bucketMs, elapsedMs,
            countersStart:startCounters, countersEnd:endCounters,
            glAttrs:endCounters?.glAttrs ?? startCounters?.glAttrs ?? null,
            requestedMsaa:currentMsaaOn?1:0, requestedSpriteOpt:settings.spriteOpt,
            autoRun:autoRunParam||null, device:deviceInfo(), wakeLock:wakeState,
            loadSummary:{...loadMax, bossSeen, expectedSkills:preset.skills},
            pollCost:{polls:pollCount, totalMs:round(pollMsTotal),
              avgMs:pollCount ? round(pollMsTotal / pollCount) : null,
              maxMs:pollCount ? round(pollMaxMs) : null,
              drainTotalMs:round(drainMsTotal)},
            invalidReasons});
          const dec=longRunTest.decay;
          const driftNote=dec.within5PctDrift ? `漂移 ${dec.lateVsEarlyDriftPct}%（≤5% PASS）`
            : `警告：後期衰退/漂移 ${dec.lateVsEarlyDriftPct ?? "?"}%（超過 5% 門檻）`;
          stressStatus.textContent=`${runLabel} ${longRunTest.valid?"完成":"無效"}：平均 ${longRunTest.avgFps ?? "?"} FPS｜1% Low ${longRunTest.onePercentLow ?? "?"}｜P95 ${longRunTest.intervalMs?.p95 ?? "?"} ms｜${driftNote}，可下載 JSON`;
          if (phase) Object.assign(longRunTest,{...phase,mistFrames,
            ...(damagePhase && {damageAudit}),
            mistTextureBytes:endCounters?.mistTextureBytes ?? null,
            mistUploadBytesTotal:endCounters?.uploadReasons?.["mist-noise"]?.cold ?? 0});
          else void reportUploaded(options?.uploadTag || (isM569f ? "m569f-300s-e300" : isQuick ? "m566-120s" : "m563-10m"), stressStatus);
        }
        return longRunTest;
      };
      const M562_SEQUENCE = ["baseline","foreground","mist","shadow","baseline-final"];
      let autoRunTriggered = false;
      const startM562 = () => { autoRunTriggered = true; return startIso(M562_SEQUENCE, m562, "fresh", 30000); };
      const startM563 = () => { autoRunTriggered = true; return startLongRun(null, m563LongRun); };
      const startM566 = () => { autoRunTriggered = true; return startLongRun(QUICK_LONG_RUN_DURATION_MS, m566Quick); };
      const startM569f = () => {
        autoRunTriggered = true;
        return startLongRun(M569F_DURATION_MS, m569fBtn, null, {
          elapsedStart: M569F_ELAPSED_START,
          label: "M5-69F elapsed=300 起跑壓測（300 秒）",
          abortCaption: "中止 M5-69F",
          uploadTag: "m569f-300s-e300"
        });
      };
      const startRenderABA = async (damage=false) => {
        const suite=damage ? "M5-68" : "M5-67";
        const button=damage ? m568 : m567;
        const caption=damage ? damageCaption : mistCaption;
        const modes=damage ? ["original","atlas","original"] : ["procedural","texture","procedural"];
        if ((damage ? damageTest : mistTest)?.running) { stopLongRun=true; return; }
        if (stressRunning || barrierABARunning) return;
        const hd=hdOf(), initial=hd?.summary?.(), priorMode=hd?.getMistMode?.();
        if (!priorMode || initial?.backend!=="HD-2D" || reportOf().state?.stage!=="night-town") {
          stressStatus.textContent=`${suite}：請先進入第一關 HD-2D 遊玩畫面`;
          return;
        }
        autoRunTriggered=true;
        stopLongRun=false;
        const priorMsaa=currentMsaaOn, priorLongRun=longRunTest;
        const restoreMsaa=initial.lastCounters?.glAttrs?.antialias ?? priorMsaa;
        const worldBacking=initial.worldBacking?.join("x"), hudBacking=initial.backing?.join("x");
        const test={running:true,valid:false,autoRun:autoRunParam||null,combatSeed:543,
          enemies:81,gems:512,resolution:1,msaa:0,runs:[],invalidReasons:[]};
        if (damage) damageTest=test;
        else mistTest=test;
        try {
          if (initial.lastCounters?.glAttrs?.antialias!==false) {
            api.resetSamples?.();
            hd.setMsaa(false);
            currentMsaaOn=false;
            stressRunning=true;
            button.textContent=`中止 ${suite}`;
            const ready=await waitFrames(120);
            stressRunning=false;
            if (ready.hidden || ready.timedOut || ready.interrupted || stopLongRun) throw Error("msaa-off-preflight-failed");
          }
          currentMsaaOn=false;
          if (damage) api.clearDamageAtlas();
          for (const [i,id] of ["A1","B","A2"].entries()) {
            const mode=modes[i];
            if (!hd.setMistMode(damage ? "texture" : mode)) throw Error("mist-mode-unavailable");
            const result=await startLongRun(45000,button,{id,mode,worldBacking,hudBacking});
            if (!result) throw Error("phase-did-not-start");
            test.runs.push(result);
            if (!result.valid) break;
          }
          Object.assign(test,compareMistRuns(test.runs,modes));
        } catch (error) {
          test.invalidReasons.push(String(error?.message||error));
        } finally {
          test.running=false;
          stressRunning=false;
          button.textContent=caption;
          if (damage) api.clearDamageAtlas();
          hd.setMistMode(priorMode);
          if (restoreMsaa) hd.setMsaa(true);
          currentMsaaOn=priorMsaa;
          longRunTest=priorLongRun;
          stressStatus.textContent=`${suite} ${test.valid?"完成":"無效"} ${test.runs.map(r=>r.id+" "+r.avgFps+" FPS").join("／")}`;
          await reportUploaded(damage ? "m568-damage-aba" : "m567-mist-aba",stressStatus,false);
        }
      };
      isoFull.addEventListener("click",()=>startIso([...ISO_CASE_SEQUENCE],isoFull,"fresh"));
      isoResume.addEventListener("click",()=>startIso([...ISO_CASE_SEQUENCE],isoResume,"resume"));
      isoRun.addEventListener("click",()=>startIso([isoGroups.value||ISO_CASE_SEQUENCE[0]],isoRun,"single"));
      m554.addEventListener("click",()=>startIso(["baseline","shader","buffer","baseline-final"],m554,"fresh"));
      m559.addEventListener("click",()=>startIso(["texcache-off","texcache-on","texcache-off-final"],m559,"fresh",30000));
      m562.addEventListener("click",startM562);
      m6s4.addEventListener("click",()=>startIso([...S4_SHORT_SEQUENCE],m6s4,"fresh",S4_SHORT_MS));
      // M6-FILL-RASTER 三段交付: precise DEV three-segment suite with its own
      // revision; fails closed on MSAA=1 (the s4br entry cannot enable it via
      // URL, this guards panel toggles too) — stage/Canvas checks are the
      // existing startIso validations.
      bambooSubButton.addEventListener("click",()=>{
        if (stressRunning || barrierABARunning) {
          if (bambooSubButton.textContent==="中止 M5-51") stopIso=true;
          return;
        }
        if (!bambooOverrunEntry || reportOf().state?.stage!=="bamboo-maze" || currentMsaaOn ||
            hdOf()?.summary?.()?.lastCounters?.glAttrs?.samples!==0 ||
            m6scenRunning || m6portRunning || m6c1Running || m6c2Running || m6v1Running) {
          stressStatus.textContent="S4 局部上傳需第四關 HD、MSAA 關閉且無其他測試（測試期間開 3 層霧）";
          return;
        }
        startIso(["baseline","bamboosub","baseline-final"],bambooSubButton,"fresh",45000);
      });
      m6s4three.addEventListener("click",()=>{
        if (stressRunning || barrierABARunning) return;
        // M6-FILL-RASTER 驗收修正: the three-segment entry only exists on the
        // strict s4br DEV lane with the bamboo-maze stage in play; every other
        // entry (S1/LAN formal/foreign stages) is refused here, and the
        // existing startIso HD-2D gate re-checks behind this.
        if (!bambooLanPerf) { stressStatus.textContent="S4 三段：僅限 ?dev=1&hd2d=s4br&perf=1（8857 嚴格 DEV 入口）"; return; }
        const currentState = reportOf().state;
        if (currentState?.stage !== "bamboo-maze") { stressStatus.textContent="S4 三段：請先進入第四關（bamboo-maze）"; return; }
        if (currentMsaaOn) { stressStatus.textContent="S4 三段：MSAA 必須為關（0x 預設）才能輸出可比較 HD 成績"; return; }
        startIso([...S4_THREE_SEQUENCE],m6s4three,"fresh",45000);
      });

      // M6-S4-SCENERY-PANEL-DELIVERY: player button for the per-frame scenery
      // isolation API. Strict fail-closed gate: precise 8857 s4br LAN entry
      // (isBambooLanHd) + perf=1 + bamboo-maze in play + MSAA off + HD-2D +
      // world gate on (the runtime halves: sceneryIsoDev + msaaOff). One legal
      // fixture restart at start; the 50s warmup and 15s×6 windows are
      // same-run (no restart/invalidate inside); first 1.5s per window is the
      // dropped transition. finally always restores isolation and unlocks.
      m6scen.addEventListener("click",()=>{
        if (stressRunning || barrierABARunning || m6scenRunning || m6c1Running || m6c2Running || m6v1Running) return;
        if (!bambooLanPerf || !perfParamOn) { stressStatus.textContent="S4 scenery 隔離：僅限 ?dev=1&hd2d=s4br&perf=1（8857 嚴格 DEV 入口）"; return; }
        const initial=reportOf();
        if (initial.state?.stage!=="bamboo-maze") { stressStatus.textContent="S4 scenery 隔離：請先進入第四關（bamboo-maze）"; return; }
        if (initial.state?.gameState!=="play") { stressStatus.textContent="S4 scenery 隔離：需遊戲進行中（play）"; return; }
        if (currentMsaaOn) { stressStatus.textContent="S4 scenery 隔離：MSAA 必須為關（0x 預設）"; return; }
        if (hdOf()?.summary?.()?.backend!=="HD-2D") { stressStatus.textContent="S4 scenery 隔離：需 HD-2D"; return; }
        if (hdOf()?.sceneryIsoEvidence?.()?.gate!==true) { stressStatus.textContent="S4 scenery 隔離：HD 隔離閘未開（非精確 s4br/perf=1/MSAA 關）"; return; }
        m6scenRunning=true;
        const locked=[isoGroups,select,toggle,refreshTerrain,stressButton,abaButton,quick,full,groups,run,
          msaaToggle,holdCompareBtn,moveCompareBtn,m6s4three,
          ...inputs.values(),...[isoFull,isoResume,isoRun,m554,selfCheck,m559,m562,m6s4,m6cul,m6culFlip,
            m563LongRun,m566Quick,m569fBtn,m567,m568,m6port]];
        for (const b of locked) b.disabled=true;
        m6scen.textContent="S4 scenery 隔離：執行中…";
        const events=[];
        let hiddenDuringRun=false;
        const recordEvent=type=>events.push({type,at:new Date().toISOString(),hidden:!!doc.hidden});
        const onVisChange=()=>{ if (doc.hidden) { hiddenDuringRun=true; recordEvent("visibility-hidden"); } };
        doc.addEventListener("visibilitychange",onVisChange);
        const summarizeRows=rows=>{
          const dt=rows.map(r=>r.dt).filter(v=>Number.isFinite(v)&&v>0);
          const mean=key=>{const vals=rows.map(r=>r[key]).filter(Number.isFinite);
            return vals.length?Math.round(vals.reduce((a,b)=>a+b,0)/vals.length):null;};
          // fpsMeanRaw stays unrounded: the baseline drift gate must use the
          // unrounded means, only the display value is rounded.
          const fpsMeanRaw=dt.length?1000/(dt.reduce((a,b)=>a+b,0)/dt.length):null;
          return {rows:rows.length,
            fpsMean:fpsMeanRaw==null?null:Math.round(fpsMeanRaw*100)/100,
            fpsMeanRaw,
            callsMean:mean("calls"),batchesMean:mean("batches"),uploadBytesMean:mean("uploadBytes")};
        };
        const win=(label,ms,iso,discard)=>new Promise(resolve=>{
          try { hdOf().setSceneryIso(iso); } catch {}
          const t0=performance.now();
          // Real pollRows cursor contract (runtime.mjs pollRows): the return
          // carries cursor:{epoch,nextIndex}; store THAT (not the response),
          // pass it back verbatim; empty reads are normal catch-ups; on
          // reset/dropped the lastSeenWallAt guard drops any re-delivered row.
          let cursor=null, lastSeenWallAt=0;
          const rows=[]; let evLast=null,compLast=null;
          const bossDist={};
          let polls=0, emptyReads=0, resets=0, droppedTotal=0;
          const poll=()=>{
            polls++;
            try{
              const st=reportOf().state;
              for (const b of (st?.boss||[])) if (b?.phase) bossDist[b.phase]=(bossDist[b.phase]||0)+1;
              if (!discard) {
                const got=hdOf()?.pollRows?.(cursor);
                if (got) {
                  if (got.reset) resets++;
                  if (Number.isFinite(got.dropped)) droppedTotal+=got.dropped;
                  const gotRows=got.rows||[];
                  if (!gotRows.length) emptyReads++;
                  for (const row of gotRows) {
                    if (!Number.isFinite(row?.wallAt) || row.wallAt<=lastSeenWallAt) continue; // per-frame uniqueness
                    if (row.wallAt<t0+1500 || row.wallAt>t0+ms || !(row.dt>0)) continue;       // window coverage
                    lastSeenWallAt=row.wallAt;
                    rows.push(row);
                  }
                  if (got.cursor) cursor=got.cursor; else resets++;
                } else emptyReads++;
              }
              evLast=hdOf()?.sceneryIsoEvidence?.()??evLast;
              compLast=hdOf()?.solidComposition?.()??compLast;
            } catch {}
            if (performance.now()-t0<ms) platform.setTimeout(poll,250);
            else {
              const st=reportOf().state;
              const sampled=!discard&&rows.length>0;
              resolve({label,ms,iso:{shadow:!!iso?.shadow,solid:!!iso?.solid},
                sampling:{polls,emptyReads,resets,droppedTotal,rowsKept:rows.length,
                  // Shadow honesty: caster flags and the forced/observed
                  // needsUpdate are real; the actual shadow-pass draw calls and
                  // the per-frame shadowRefresh counter live only in
                  // renderCase/isoCase rows (formal path has neither) — marked
                  // unavailable rather than fabricated.
                  shadow:{casterFlagsOff:evLast?.castersOff??null,castersOn:evLast?.casters??null,
                    forcedNeedsUpdate:evLast?.forcedRefreshes??null,lastRefreshFrame:evLast?.lastShadowRefreshFrame??null,
                    actualShadowDrawCalls:null,perFrameShadowRefresh:null,
                    unavailable:"正式路徑 rows 不含 shadowRefresh 欄位（僅 renderCase/isoCase 記錄）；實際 shadow pass 呼叫數未取得"}},
                ...(discard?{}:sampled?summarizeRows(rows):{rows:0,fpsMean:null,fpsMeanRaw:null,
                  callsMean:null,batchesMean:null,uploadBytesMean:null,noRows:true}),
                ev:evLast?{...evLast}:null, comp:compLast?{...compLast}:null,
                enemies:st?.enemies??null,
                bossPhaseDist:{...bossDist},
                bossPhases:(st?.boss||[]).map(b=>b.phase).filter(Boolean).join(",")||null,
                hiddenAtEnd:!!doc.hidden, sampled});
            }
          };
          platform.setTimeout(poll,250);
        });
        (async()=>{
          let m6scenError=null, restartUsed=false;
          const windows=[];
          try{
            // The single legal fixture restart on this entry (restartOverrun
            // is only available on isolated LAN saves), then wait for the
            // overrun fixture to settle before any sampling.
            recordEvent("fixture-restart");
            api.restartOverrun(); restartUsed=true;
            // Same fixture recipe as the accepted isolation suites (overrun,
            // preset skills, delivery reading) applied after the restart.
            api.configure({stressLoad:"overrun",skillSet:"preset",deliveryReading:true});
            const waitStart=performance.now();
            for(;;){
              await new Promise(resolve=>platform.setTimeout(resolve,500));
              if (doc.hidden) throw new Error("document-hidden");
              if (performance.now()-waitStart>120000) throw new Error("fixture-load-timeout");
              const st=reportOf().state;
              if (st?.stage==="bamboo-maze"&&st?.gameState==="play"&&(st.enemies??0)>=60&&
                  hdOf()?.summary?.()?.backend==="HD-2D") break;
            }
            stressStatus.textContent="S4 scenery 隔離：50s 原樣暖機…";
            windows.push(await win("warmup",50000,{shadow:false,solid:false},true));
            const seq=[["baseline",{shadow:false,solid:false}],["no-scenery-shadow",{shadow:true,solid:false}],
              ["no-scenery-solid",{shadow:false,solid:true}]];
            for(let cycle=0;cycle<2;cycle++){
              for(const [label,iso] of seq){
                const wl=cycle===0?label:label+"-2";
                stressStatus.textContent=`S4 scenery 隔離：${wl} 採樣中…`;
                windows.push(await win(wl,15000,iso,false));
              }
            }
            // short post-run proof that the finally restore returns the scene
            stressStatus.textContent="S4 scenery 隔離：恢復核對…";
            windows.push(await win("restore",3000,{shadow:false,solid:false},false));
          }catch(error){
            m6scenError=String(error?.message||error);
            recordEvent("error:"+m6scenError);
          }finally{
            // Restore isolation and unlock regardless of any failure threshold.
            try { hdOf()?.setSceneryIso?.({shadow:false,solid:false}); } catch {}
            doc.removeEventListener("visibilitychange",onVisChange);
            m6scenRunning=false;
            for (const b of locked) b.disabled=false;
            m6scen.textContent=m6scenCaption;
          }
          const b1=windows.find(w=>w.label==="baseline"), b2=windows.find(w=>w.label==="baseline-2");
          // Unrounded means only: the gate and the stored value both use the
          // raw fraction; the status text alone is rounded for display.
          const rawDrift=(Number.isFinite(b1?.fpsMeanRaw)&&Number.isFinite(b2?.fpsMeanRaw))
            ?(b2.fpsMeanRaw-b1.fpsMeanRaw)/b1.fpsMeanRaw*100:null;
          const correctness=windows.map(w=>{
            if (w.label==="warmup") return {label:w.label,ok:true};
            if (w.hiddenAtEnd) return {label:w.label,ok:false};
            if (w.label.startsWith("baseline")) return {label:w.label,ok:w.sampled&&w.ev?.scenery>0&&w.ev?.casters>0&&w.ev?.visible>0&&w.comp?.visible?.building>0&&w.comp?.visible?.terrain>0};
            if (w.label.startsWith("no-scenery-shadow")) return {label:w.label,ok:w.sampled&&w.iso.shadow===true&&w.ev?.casters===0&&w.ev?.visible>0&&w.ev?.forcedRefreshes>0&&w.comp?.visible?.building>0};
            if (w.label.startsWith("no-scenery-solid")) return {label:w.label,ok:w.sampled&&w.iso.solid===true&&w.ev?.visible===0&&w.ev?.meshesHidden>0&&w.comp?.visible?.building>0&&w.comp?.visible?.terrain>0};
            if (w.label==="restore") return {label:w.label,ok:w.sampled&&w.ev?.scenery>0&&w.ev?.casters>0&&w.ev?.visible>0&&w.ev?.shadow===false&&w.ev?.solid===false};
            return {label:w.label,ok:false};
          });
          const credible=!m6scenError&&rawDrift!=null&&Math.abs(rawDrift)<=5&&correctness.every(c=>c.ok)&&!hiddenDuringRun;
          const hd=hdOf()?.summary?.();
          m6scenResultLatest={revision:"m6scen-v3",createdAt:new Date().toISOString(),
            entry:"s4br-lan-8857",stage:reportOf().state?.stage??null,backend:hd?.backend??null,
            losses:hd?.losses??null,glAttrs:hd?.lastCounters?.glAttrs??null,
            restartUsed,windows,events,
            baselineDriftRawPct:rawDrift, // unrounded — gate and stored value both raw
            baselineDriftPctRounded:rawDrift==null?null:Math.round(rawDrift*100)/100,
            baselinesCredible:credible,correctness,hiddenDuringRun,device:deviceInfo()};
          stressStatus.textContent=credible
            ?`S4 scenery 隔離完成（兩基準漂移 ${Math.round(rawDrift*100)/100}%・正確性全過），可下載診斷 JSON`
            :`S4 scenery 隔離完成但不可信（${m6scenError||`漂移 ${rawDrift==null?"N/A":Math.round(rawDrift*100)/100}% 或正確性未全過`}），見 JSON`;
          void reportUploaded("m6scen-v3",stressStatus).catch(()=>{});
        })();
      });

      // M6-S4-C1-R2: independent C1a/C1b same-run A/B/A. Default OFF.
      // 90s warmup, then baseline → candidate → baseline-final, 15s each.
      // Strict fixture: exact 81 tagged + Boss, preset, HD-2D, MSAA OFF,
      // isolated save, 96 MiB, visibility, sample/arm liveness. FPS gain is
      // never treated as correctness.
      const C1_TOUCH_BUDGET=100663296;
      const startC1=(arm,button,caption)=>{
        if (stressRunning || barrierABARunning || m6scenRunning || m6portRunning || m6c1Running || m6c2Running || m6v1Running) return;
        if (!bambooLanPerf || !perfParamOn) { stressStatus.textContent=`S4 ${arm}：僅限 ?dev=1&hd2d=s4br&perf=1（8857 嚴格 DEV 入口）`; return; }
        const initial=reportOf();
        if (initial.state?.stage!=="bamboo-maze") { stressStatus.textContent=`S4 ${arm}：請先進入第四關（bamboo-maze）`; return; }
        if (initial.state?.gameState!=="play") { stressStatus.textContent=`S4 ${arm}：需遊戲進行中（play）`; return; }
        if (currentMsaaOn) { stressStatus.textContent=`S4 ${arm}：MSAA 必須為關（0x 預設）`; return; }
        if (hdOf()?.summary?.()?.backend!=="HD-2D") { stressStatus.textContent=`S4 ${arm}：需 HD-2D`; return; }
        const gate=arm==="C1a"?hdOf()?.c1aEvidence?.()?.gate:hdOf()?.c1bEvidence?.()?.gate;
        if (gate!==true) { stressStatus.textContent=`S4 ${arm}：HD 閘未開（非精確 s4br/perf=1/MSAA 關）`; return; }
        const otherOn=arm==="C1a"?hdOf()?.c1bEvidence?.()?.on===true:hdOf()?.c1aEvidence?.()?.on===true;
        if (otherOn) { stressStatus.textContent=`S4 ${arm}：C1a／C1b 互斥，請先關閉另一臂`; return; }
        const isolatedNow=(()=>{
          try{
            const key=platform.DEV_MODE?.sessionKey?.(platform.location)??null;
            const official=platform.localStorage?.getItem?.("yokai-delivery-v1");
            if (key==null) return {ok:false,unknown:true,key:null,officialPresent:null};
            return {ok:key==="yokai-hd2d-s4br-bamboo-maze-lan-v1"&&official==null,unknown:false,key,officialPresent:official!=null};
          }catch{ return {ok:false,unknown:true,key:null,officialPresent:null}; }
        })();
        if (!isolatedNow.ok) { stressStatus.textContent=`S4 ${arm}：需隔離存檔（s4br LAN 鍵，正式鍵不可存在）`; return; }
        const restoreMist=useThreeLayerReference();
        m6c1Running=true;
        const locked=[isoGroups,select,toggle,refreshTerrain,stressButton,abaButton,quick,full,groups,run,
          msaaToggle,holdCompareBtn,moveCompareBtn,m6s4three,m6scen,m6port,m6c1a,m6c1b,m6c2,m6v1,m6v1Toggle,
          ...inputs.values(),...[isoFull,isoResume,isoRun,m554,selfCheck,m559,m562,m6s4,m6cul,m6culFlip,
            m563LongRun,m566Quick,m569fBtn,m567,m568]];
        for (const b of locked) if (b) b.disabled=true;
        button.disabled=true;
        button.textContent=`S4 ${arm}：執行中…`;
        const events=[];
        let hiddenDuringRun=false;
        const recordEvent=type=>events.push({type,at:new Date().toISOString(),hidden:!!doc.hidden});
        const onVisChange=()=>{ if (doc.hidden) { hiddenDuringRun=true; recordEvent("visibility-hidden"); } };
        doc.addEventListener("visibilitychange",onVisChange);
        const fixtureOk=(st,cfg,hd)=>{
          const bosses=Array.isArray(st?.boss)?st.boss.length:(st?.bossCount??0);
          return st?.stage==="bamboo-maze"&&st?.gameState==="play"&&st?.enemies===81&&
            st?.perfStress?.tagged===81&&bosses===1&&st?.fixtureGems===512&&
            cfg?.stressLoad==="overrun"&&cfg?.skillSet==="preset"&&cfg?.gems===512&&
            hd?.backend==="HD-2D";
        };
        const readBudget=rows=>{
          const peaks=rows.map(r=>r.textureBytes).filter(Number.isFinite);
          const budgets=rows.map(r=>r.textureBudget).filter(Number.isFinite);
          if (!peaks.length||!budgets.length) return {status:"unknown",peakTextureBytes:peaks.length?Math.max(...peaks):null,
            textureBudget:budgets.length?budgets[0]:null,withinTouch96:null,withinReportedBudget:null};
          const peak=Math.max(...peaks), budget=budgets[0];
          return {status:"ok",peakTextureBytes:peak,textureBudget:budget,
            withinTouch96:peak<=C1_TOUCH_BUDGET,withinReportedBudget:peak<=budget};
        };
        const setArm=on=>{
          if (arm==="C1a") { hdOf()?.setC1bSkip?.(false); hdOf()?.setC1aSkip?.(on); }
          else { hdOf()?.setC1aSkip?.(false); hdOf()?.setC1bSkip?.(on); }
        };
        const win=(label,ms,on,discard)=>new Promise(resolve=>{
          setArm(on);
          const t0=performance.now();
          let cursor=null, lastSeenWallAt=0;
          const rows=[];
          let polls=0, emptyReads=0, resets=0, droppedTotal=0;
          let loadDrift=false, backendBad=false, msaaBad=false, lossesStart=hdOf()?.summary?.()?.losses??null, lossesNow=lossesStart;
          const poll=()=>{
            polls++;
            try{
              const rep=reportOf();
              const hd=hdOf()?.summary?.();
              if (!fixtureOk(rep.state,rep.config,hd)) loadDrift=true;
              if (hd?.backend!=="HD-2D") backendBad=true;
              const samples=hd?.lastCounters?.glAttrs?.samples;
              if (samples!==0) msaaBad=true;
              if (Number.isFinite(hd?.losses)) lossesNow=hd.losses;
              if (doc.hidden) hiddenDuringRun=true;
              if (!discard) {
                const got=hdOf()?.pollRows?.(cursor);
                if (got) {
                  if (got.reset) resets++;
                  if (Number.isFinite(got.dropped)) droppedTotal+=got.dropped;
                  const gotRows=got.rows||[];
                  if (!gotRows.length) emptyReads++;
                  for (const row of gotRows) {
                    if (!Number.isFinite(row?.wallAt) || row.wallAt<=lastSeenWallAt) continue;
                    if (row.wallAt<t0+1500 || row.wallAt>t0+ms || !(row.dt>0)) continue;
                    lastSeenWallAt=row.wallAt;
                    rows.push(row);
                  }
                  if (got.cursor) cursor=got.cursor; else resets++;
                } else emptyReads++;
              }
            }catch{}
            if (performance.now()-t0<ms) platform.setTimeout(poll,250);
            else {
              const dt=rows.map(r=>r.dt).filter(n=>n>0);
              const fpsMeanRaw=dt.length?1000/(dt.reduce((a,b)=>a+b,0)/dt.length):null;
              const mean=key=>{const vals=rows.map(r=>r[key]).filter(Number.isFinite);return vals.length?vals.reduce((a,b)=>a+b,0)/vals.length:null;};
              const flag=arm==="C1a"?"c1aOn":"c1bOn";
              const other=arm==="C1a"?"c1bOn":"c1aOn";
              const sampled=!discard&&rows.length>0;
              const refreshKnown=rows.length>0&&rows.every(r=>typeof r.shadowRefresh==="boolean");
              const shadowRefreshes=refreshKnown?rows.filter(r=>r.shadowRefresh).length:null;
              const st=reportOf().state;
              resolve({label,ms,on,discard:!!discard,
                sampling:{polls,emptyReads,resets,droppedTotal,rowsKept:rows.length},
                ...(discard?{rows:0}:{rows:rows.length,fpsMeanRaw,
                  callsMean:mean("calls"),batchesMean:mean("batches"),
                  flagOn:sampled?rows.every(r=>r[flag]===on):false,
                  otherArmOff:sampled?rows.every(r=>r[other]!==true):false,
                  offscreenBatchBreaksMean:mean("offscreenBatchBreaks"),
                  shadowRefresh:{known:refreshKnown,count:shadowRefreshes,
                    ratio:refreshKnown&&rows.length?shadowRefreshes/rows.length:null,
                    unavailable:refreshKnown?null:"rows missing shadowRefresh"},
                  gpuBudget:readBudget(rows)}),
                enemies:st?.enemies??null,tagged:st?.perfStress?.tagged??null,
                bosses:Array.isArray(st?.boss)?st.boss.length:(st?.bossCount??null),
                fixtureGems:st?.fixtureGems??null,loadDrift,backendBad,msaaBad,
                lossesStart,lossesNow,lossDelta:Number.isFinite(lossesStart)&&Number.isFinite(lossesNow)?lossesNow-lossesStart:null,
                hiddenAtEnd:!!doc.hidden,sampled:discard?false:sampled});
            }
          };
          platform.setTimeout(poll,250);
        });
        (async()=>{
          let error=null, restartUsed=false;
          const windows=[];
          const startLosses=hdOf()?.summary?.()?.losses??null;
          try{
            try{ hdOf()?.setC1aSkip?.(false); hdOf()?.setC1bSkip?.(false); }catch{}
            recordEvent("fixture-restart");
            api.restartOverrun(); restartUsed=true;
            api.configure({stressLoad:"overrun",skillSet:"preset",deliveryReading:true,gems:512,rank:5});
            const waitStart=performance.now();
            for(;;){
              await new Promise(r=>platform.setTimeout(r,500));
              if (doc.hidden) throw new Error("document-hidden");
              if (performance.now()-waitStart>120000) throw new Error("fixture-load-timeout");
              const rep=reportOf();
              if (fixtureOk(rep.state,rep.config,hdOf()?.summary?.())) break;
            }
            stressStatus.textContent=`S4 ${arm}：90s 暖機…`;
            windows.push(await win("warmup",90000,false,true));
            windows.push(await win("baseline",15000,false,false));
            windows.push(await win(arm==="C1a"?"c1a-on":"c1b-on",15000,true,false));
            windows.push(await win("baseline-final",15000,false,false));
          }catch(err){ error=String(err?.message||err); recordEvent("error:"+error); }
          finally{
            try{ hdOf()?.setC1aSkip?.(false); hdOf()?.setC1bSkip?.(false); }catch{}
            doc.removeEventListener("visibilitychange",onVisChange);
            restoreMist?.();
            m6c1Running=false;
            for (const b of locked) if (b) b.disabled=false;
            button.disabled=false;
            button.textContent=caption;
          }
          const b1=windows.find(w=>w.label==="baseline"), b2=windows.find(w=>w.label==="baseline-final");
          const mid=windows.find(w=>w.label===(arm==="C1a"?"c1a-on":"c1b-on"));
          const rawDrift=(Number.isFinite(b1?.fpsMeanRaw)&&Number.isFinite(b2?.fpsMeanRaw))
            ?(b2.fpsMeanRaw-b1.fpsMeanRaw)/b1.fpsMeanRaw*100:null;
          const hd=hdOf()?.summary?.();
          const windowOk=w=>{
            if (!w||w.label==="warmup") return w?.label==="warmup"&&!w.hiddenAtEnd&&!w.loadDrift&&!w.backendBad&&!w.msaaBad;
            const budget=w.gpuBudget;
            // Device budget comes from the renderer (touch 96 MiB / desktop 160 MiB).
            // Unreadable budget stays unknown and cannot pass. Touch 96 is recorded
            // separately so a desktop 160 MiB run is not faked as an iPad receipt.
            const budgetOk=budget?.status==="ok"&&budget.withinReportedBudget===true&&
              (budget.textureBudget!==C1_TOUCH_BUDGET||budget.withinTouch96===true);
            return w.sampled===true&&w.rows>0&&w.flagOn===true&&w.otherArmOff===true&&
              w.enemies===81&&w.tagged===81&&w.bosses===1&&w.fixtureGems===512&&
              !w.loadDrift&&!w.backendBad&&!w.msaaBad&&!w.hiddenAtEnd&&
              w.lossDelta===0&&budgetOk&&
              (arm!=="C1b"||w.shadowRefresh?.known===true);
          };
          const correctness=[
            {label:"warmup",ok:windowOk(windows.find(w=>w.label==="warmup"))},
            {label:"baseline",ok:windowOk(b1)},
            {label:mid?.label,ok:windowOk(mid)&&
              (arm!=="C1a"||(Number.isFinite(mid?.offscreenBatchBreaksMean)&&mid.offscreenBatchBreaksMean===0))},
            {label:"baseline-final",ok:windowOk(b2)}
          ];
          const endLosses=hd?.losses??null;
          const noNewLoss=Number.isFinite(startLosses)&&Number.isFinite(endLosses)&&endLosses===startLosses;
          const samplesOff=hd?.lastCounters?.glAttrs?.samples===0;
          const isolatedEnd=isolatedNow.ok===true;
          const credible=!error&&rawDrift!=null&&Math.abs(rawDrift)<=5&&correctness.every(c=>c.ok)&&
            !hiddenDuringRun&&noNewLoss&&samplesOff&&isolatedEnd&&hd?.backend==="HD-2D";
          const revision=arm==="C1a"?"m6c1a-v2":"m6c1b-v2";
          m6c1ResultLatest={revision,arm,createdAt:new Date().toISOString(),
            entry:"s4br-lan-8857",stage:reportOf().state?.stage??null,backend:hd?.backend??null,
            losses:hd?.losses??null,startLosses,glAttrs:hd?.lastCounters?.glAttrs??null,restartUsed,windows,events,
            isolatedSave:isolatedNow,hiddenDuringRun,baselineDriftRawPct:rawDrift,
            baselineDriftPctRounded:rawDrift==null?null:Math.round(rawDrift*100)/100,
            correctness,credible,error,fpsNotCorrectness:true,device:deviceInfo()};
          stressStatus.textContent=credible
            ?`S4 ${arm} 完成（漂移 ${Math.round(rawDrift*100)/100}%・正確性全過），可下載診斷 JSON`
            :`S4 ${arm} 完成但不可信（${error||`漂移 ${rawDrift==null?"N/A":Math.round(rawDrift*100)/100}% 或正確性未全過`}），見 JSON`;
          void reportUploaded(revision,stressStatus).catch(()=>{});
        })();
      };
      m6c1a.addEventListener("click",()=>startC1("C1a",m6c1a,m6c1aCaption));
      m6c1b.addEventListener("click",()=>startC1("C1b",m6c1b,m6c1bCaption));

      const startC2=(button,caption)=>{
        if (stressRunning || barrierABARunning || m6scenRunning || m6portRunning || m6c1Running || m6c2Running || m6v1Running) return;
        if (!bambooLanPerf || !perfParamOn) { stressStatus.textContent="S4 C2：僅限 ?dev=1&hd2d=s4br&perf=1（8857 嚴格 DEV 入口）"; return; }
        const initial=reportOf();
        if (initial.state?.stage!=="bamboo-maze") { stressStatus.textContent="S4 C2：請先進入第四關（bamboo-maze）"; return; }
        if (initial.state?.gameState!=="play") { stressStatus.textContent="S4 C2：需遊戲進行中（play）"; return; }
        if (currentMsaaOn) { stressStatus.textContent="S4 C2：MSAA 必須為關（0x 預設）"; return; }
        if (hdOf()?.summary?.()?.backend!=="HD-2D") { stressStatus.textContent="S4 C2：需 HD-2D"; return; }
        if (hdOf()?.c2ComboEvidence?.()?.gate!==true) { stressStatus.textContent="S4 C2：HD 閘未開（非精確 s4br/perf=1/MSAA 關）"; return; }
        const isolatedNow=(()=>{
          try{
            const key=platform.DEV_MODE?.sessionKey?.(platform.location)??null;
            const official=platform.localStorage?.getItem?.("yokai-delivery-v1");
            if (key==null) return {ok:false,unknown:true,key:null,officialPresent:null};
            return {ok:key==="yokai-hd2d-s4br-bamboo-maze-lan-v1"&&official==null,unknown:false,key,officialPresent:official!=null};
          }catch{ return {ok:false,unknown:true,key:null,officialPresent:null}; }
        })();
        if (!isolatedNow.ok) { stressStatus.textContent="S4 C2：需隔離存檔（s4br LAN 鍵，正式鍵不可存在）"; return; }
        const restoreMist=useThreeLayerReference();
        m6c2Running=true;
        const locked=[isoGroups,select,toggle,refreshTerrain,stressButton,abaButton,quick,full,groups,run,
          msaaToggle,holdCompareBtn,moveCompareBtn,m6s4three,m6scen,m6port,m6c1a,m6c1b,m6c2,m6v1,m6v1Toggle,
          ...inputs.values(),...[isoFull,isoResume,isoRun,m554,selfCheck,m559,m562,m6s4,m6cul,m6culFlip,
            m563LongRun,m566Quick,m569fBtn,m567,m568]];
        for (const b of locked) if (b) b.disabled=true;
        button.disabled=true;
        button.textContent="S4 C2：執行中…";
        const events=[];
        let hiddenDuringRun=false;
        const recordEvent=type=>events.push({type,at:new Date().toISOString(),hidden:!!doc.hidden});
        const onVisChange=()=>{ if (doc.hidden) { hiddenDuringRun=true; recordEvent("visibility-hidden"); } };
        doc.addEventListener("visibilitychange",onVisChange);
        const fixtureOk=(st,cfg,hd)=>{
          const bosses=Array.isArray(st?.boss)?st.boss.length:(st?.bossCount??0);
          return st?.stage==="bamboo-maze"&&st?.gameState==="play"&&st?.enemies===81&&
            st?.perfStress?.tagged===81&&bosses===1&&st?.fixtureGems===512&&
            cfg?.stressLoad==="overrun"&&cfg?.skillSet==="preset"&&cfg?.gems===512&&
            hd?.backend==="HD-2D";
        };
        const readBudget=rows=>{
          const peaks=rows.map(r=>r.textureBytes).filter(Number.isFinite);
          const budgets=rows.map(r=>r.textureBudget).filter(Number.isFinite);
          if (!peaks.length||!budgets.length) return {status:"unknown",peakTextureBytes:peaks.length?Math.max(...peaks):null,
            textureBudget:budgets.length?budgets[0]:null,withinTouch96:null,withinReportedBudget:null};
          const peak=Math.max(...peaks), budget=budgets[0];
          return {status:"ok",peakTextureBytes:peak,textureBudget:budget,
            withinTouch96:peak<=100663296,withinReportedBudget:peak<=budget};
        };
        const win=(label,ms,on,discard)=>new Promise(resolve=>{
          hdOf()?.setC1aSkip?.(false); hdOf()?.setC1bSkip?.(false); hdOf()?.setC2Combo?.(on);
          const t0=performance.now();
          let cursor=null, lastSeenWallAt=0;
          const rows=[];
          let polls=0, emptyReads=0, resets=0, droppedTotal=0;
          let loadDrift=false, backendBad=false, msaaBad=false, lossesStart=hdOf()?.summary?.()?.losses??null, lossesNow=lossesStart;
          const poll=()=>{
            polls++;
            try{
              const rep=reportOf();
              const hd=hdOf()?.summary?.();
              if (!fixtureOk(rep.state,rep.config,hd)) loadDrift=true;
              if (hd?.backend!=="HD-2D") backendBad=true;
              if (hd?.lastCounters?.glAttrs?.samples!==0) msaaBad=true;
              if (Number.isFinite(hd?.losses)) lossesNow=hd.losses;
              if (doc.hidden) hiddenDuringRun=true;
              if (!discard) {
                const got=hdOf()?.pollRows?.(cursor);
                if (got) {
                  if (got.reset) resets++;
                  if (Number.isFinite(got.dropped)) droppedTotal+=got.dropped;
                  const gotRows=got.rows||[];
                  if (!gotRows.length) emptyReads++;
                  for (const row of gotRows) {
                    if (!Number.isFinite(row?.wallAt) || row.wallAt<=lastSeenWallAt) continue;
                    if (row.wallAt<t0+1500 || row.wallAt>t0+ms || !(row.dt>0)) continue;
                    lastSeenWallAt=row.wallAt;
                    rows.push(row);
                  }
                  if (got.cursor) cursor=got.cursor; else resets++;
                } else emptyReads++;
              }
            }catch{}
            if (performance.now()-t0<ms) platform.setTimeout(poll,250);
            else {
              const dt=rows.map(r=>r.dt).filter(n=>n>0);
              const fpsMeanRaw=dt.length?1000/(dt.reduce((a,b)=>a+b,0)/dt.length):null;
              const mean=key=>{const vals=rows.map(r=>r[key]).filter(Number.isFinite);return vals.length?vals.reduce((a,b)=>a+b,0)/vals.length:null;};
              const sampled=!discard&&rows.length>0;
              const st=reportOf().state;
              const frame=reportOf().frame||{};
              resolve({label,ms,on,discard:!!discard,
                sampling:{polls,emptyReads,resets,droppedTotal,rowsKept:rows.length},
                ...(discard?{rows:0}:{rows:rows.length,fpsMeanRaw,
                  callsMean:mean("calls"),batchesMean:mean("batches"),
                  publishMsMean:mean("publishMs"),prepareMsMean:mean("prepareMs"),submitMsMean:mean("submitMs"),
                  updateMsMean:mean("updateMs"),
                  worldMs:frame.worldMs??null,outsideCallbackMs:frame.outsideCallbackMs??null,
                  flagOn:sampled?rows.every(r=>r.c2On===on):false,
                  c1Off:sampled?rows.every(r=>r.c1aOn!==true&&r.c1bOn!==true):false,
                  gpuBudget:readBudget(rows)}),
                enemies:st?.enemies??null,tagged:st?.perfStress?.tagged??null,
                bosses:Array.isArray(st?.boss)?st.boss.length:(st?.bossCount??null),
                fixtureGems:st?.fixtureGems??null,loadDrift,backendBad,msaaBad,
                lossesStart,lossesNow,lossDelta:Number.isFinite(lossesStart)&&Number.isFinite(lossesNow)?lossesNow-lossesStart:null,
                hiddenAtEnd:!!doc.hidden,sampled:discard?false:sampled});
            }
          };
          platform.setTimeout(poll,250);
        });
        (async()=>{
          let error=null, restartUsed=false;
          const windows=[];
          const startLosses=hdOf()?.summary?.()?.losses??null;
          try{
            try{ hdOf()?.setC1aSkip?.(false); hdOf()?.setC1bSkip?.(false); hdOf()?.setC2Combo?.(false); }catch{}
            recordEvent("fixture-restart");
            api.restartOverrun(); restartUsed=true;
            api.configure({stressLoad:"overrun",skillSet:"preset",deliveryReading:true,gems:512,rank:5});
            const waitStart=performance.now();
            for(;;){
              await new Promise(r=>platform.setTimeout(r,500));
              if (doc.hidden) throw new Error("document-hidden");
              if (performance.now()-waitStart>120000) throw new Error("fixture-load-timeout");
              const rep=reportOf();
              if (fixtureOk(rep.state,rep.config,hdOf()?.summary?.())) break;
            }
            stressStatus.textContent="S4 C2：90s 暖機…";
            windows.push(await win("warmup",90000,false,true));
            windows.push(await win("baseline",15000,false,false));
            windows.push(await win("c2-on",15000,true,false));
            windows.push(await win("baseline-final",15000,false,false));
          }catch(err){ error=String(err?.message||err); recordEvent("error:"+error); }
          finally{
            try{ hdOf()?.setC2Combo?.(false); hdOf()?.setC1aSkip?.(false); hdOf()?.setC1bSkip?.(false); }catch{}
            doc.removeEventListener("visibilitychange",onVisChange);
            restoreMist?.();
            m6c2Running=false;
            for (const b of locked) if (b) b.disabled=false;
            button.disabled=false;
            button.textContent=caption;
          }
          const b1=windows.find(w=>w.label==="baseline"), b2=windows.find(w=>w.label==="baseline-final");
          const mid=windows.find(w=>w.label==="c2-on");
          const rawDrift=(Number.isFinite(b1?.fpsMeanRaw)&&Number.isFinite(b2?.fpsMeanRaw))
            ?(b2.fpsMeanRaw-b1.fpsMeanRaw)/b1.fpsMeanRaw*100:null;
          const hd=hdOf()?.summary?.();
          const windowOk=w=>{
            if (!w||w.label==="warmup") return w?.label==="warmup"&&!w.hiddenAtEnd&&!w.loadDrift&&!w.backendBad&&!w.msaaBad;
            const budget=w.gpuBudget;
            const budgetOk=budget?.status==="ok"&&budget.withinReportedBudget===true&&
              (budget.textureBudget!==100663296||budget.withinTouch96===true);
            return w.sampled===true&&w.rows>0&&w.flagOn===true&&w.c1Off===true&&
              w.enemies===81&&w.tagged===81&&w.bosses===1&&w.fixtureGems===512&&
              !w.loadDrift&&!w.backendBad&&!w.msaaBad&&!w.hiddenAtEnd&&
              w.lossDelta===0&&budgetOk;
          };
          const correctness=[
            {label:"warmup",ok:windowOk(windows.find(w=>w.label==="warmup"))},
            {label:"baseline",ok:windowOk(b1)},
            {label:"c2-on",ok:windowOk(mid)},
            {label:"baseline-final",ok:windowOk(b2)}
          ];
          const endLosses=hd?.losses??null;
          const noNewLoss=Number.isFinite(startLosses)&&Number.isFinite(endLosses)&&endLosses===startLosses;
          const samplesOff=hd?.lastCounters?.glAttrs?.samples===0;
          const credible=!error&&rawDrift!=null&&Math.abs(rawDrift)<=5&&correctness.every(c=>c.ok)&&
            !hiddenDuringRun&&noNewLoss&&samplesOff&&isolatedNow.ok===true&&hd?.backend==="HD-2D";
          m6c2ResultLatest={revision:"m6c2-v1",arm:"C2",createdAt:new Date().toISOString(),
            entry:"s4br-lan-8857",stage:reportOf().state?.stage??null,backend:hd?.backend??null,
            losses:hd?.losses??null,startLosses,glAttrs:hd?.lastCounters?.glAttrs??null,restartUsed,windows,events,
            isolatedSave:isolatedNow,hiddenDuringRun,baselineDriftRawPct:rawDrift,
            baselineDriftPctRounded:rawDrift==null?null:Math.round(rawDrift*100)/100,
            correctness,credible,error,fpsNotCorrectness:true,device:deviceInfo(),
            qualified:["haze-after-alphatest","flat-protect","front-side"],
            excluded:["point-light-skip"]};
          stressStatus.textContent=credible
            ?`S4 C2 完成（漂移 ${Math.round(rawDrift*100)/100}%・正確性全過），可下載診斷 JSON`
            :`S4 C2 完成但不可信（${error||`漂移 ${rawDrift==null?"N/A":Math.round(rawDrift*100)/100}% 或正確性未全過`}），見 JSON`;
          void reportUploaded("m6c2-v1",stressStatus).catch(()=>{});
        })();
      };
      m6c2.addEventListener("click",()=>startC2(m6c2,m6c2Caption));

      const v1GateOk=()=>{
        if (!bambooLanPerf || !perfParamOn) return "S4 V1：僅限 ?dev=1&hd2d=s4br&perf=1（8857 嚴格 DEV 入口）";
        const initial=reportOf();
        if (initial.state?.stage!=="bamboo-maze") return "S4 V1：請先進入第四關（bamboo-maze）";
        if (initial.state?.gameState!=="play") return "S4 V1：需遊戲進行中（play）";
        if (currentMsaaOn) return "S4 V1：MSAA 必須為關（0x 預設）";
        if (hdOf()?.summary?.()?.backend!=="HD-2D") return "S4 V1：需 HD-2D";
        if (hdOf()?.v1MistEvidence?.()?.gate!==true) return "S4 V1：HD 閘未開（非精確 s4br/perf=1/MSAA 關）";
        return null;
      };
      if (bambooLanPerf) panel.addEventListener("toggle",()=>{
        if (panel.open) m6v1Toggle.textContent=m6v1ToggleCaption();
      });
      m6v1Toggle.type="button";
      m6v1Toggle.textContent=m6v1ToggleCaption();
      m6v1Toggle.style.cssText="display:block;width:100%;min-height:40px;margin:4px 0;white-space:normal";
      m6v1Toggle.addEventListener("click",()=>{
        if (stressRunning || barrierABARunning || m6scenRunning || m6portRunning || m6c1Running || m6c2Running || m6v1Running) return;
        const reason=v1GateOk();
        if (reason) { stressStatus.textContent=reason; return; }
        const next=hdOf()?.v1MistEvidence?.()?.off!==true;
        const applied=hdOf()?.setV1MistOff?.(next);
        if (applied?.ok!==true) { stressStatus.textContent="S4 V1：無法切換世界霧面"; return; }
        m6v1Toggle.textContent=m6v1ToggleCaption();
        stressStatus.textContent=next
          ?"S4 V1：3 層世界飄霧已回預設關閉（scene.fog／bamboo-lite／光照／陰影保留）"
          :"S4 V1：3 層世界飄霧已開啟比較";
      });

      // A single seeded synchronous reset per arm. No isolation/Lv1 tail.
      async function runV1Long(interrupted,isolatedSave) {
        const hd=hdOf(), previous=reportOf().config, priorOff=hd.v1MistEvidence().off;
        const index=select.selectedIndex, loadIndex=inputs.get("stressLoad")?.selectedIndex;
        const result={revision:"m6v1-long-aba-v1",createdAt:new Date().toISOString(),device:deviceInfo(),
          isolatedSave,plan:{order:["A","B","A2"],seed:543,warmFrames:120,ms:180000,buckets:18,
            maxDriftPct:5,maxDecayPct:5,targetFps:51},arms:[],credible:false,approved:false,
          requires:["credible-iPad","B-faster-than-A-mean","art-approval"],error:null};
        const requireOk=(ok,why)=>{if(!ok)throw Error(why);};
        const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
        const pair=v=>Array.isArray(v)&&v.length===2&&v.every(Number.isFinite);
        const dimensions=s=>({hud:s.backing,world:s.worldBacking,css:s.css,dpr:s.dpr,
          samples:s.lastCounters?.glAttrs?.samples,playerHalf:s.lastCounters?.glAttrs?.playerHalfRes});
        const entry=hd.summary(), reference=dimensions(entry);
        const clean=()=>hd.c1aEvidence?.()?.on===false && hd.c1bEvidence?.()?.on===false &&
          hd.c2ComboEvidence?.()?.haze===false && hd.c2ComboEvidence()?.protect===false &&
          hd.c2ComboEvidence()?.front===false && hd.sceneryIsoEvidence?.()?.shadow===false &&
          hd.sceneryIsoEvidence()?.solid===false;
        const checkScreen=s=>s.backend==="HD-2D" && s.losses===entry.losses && s.releases===entry.releases &&
          s.canvasFrames===entry.canvasFrames && equal(dimensions(s),reference) &&
          s.lastCounters?.glAttrs?.samples===0 && equal(s.lastCounters.glAttrs.backing,reference.world);
        const priorStress=stressTestResult;
        let changed=false;
        try {
          requireOk(bambooOverrunEntry && typeof api.restartV1Overrun==="function" && clean() &&
            typeof priorOff==="boolean" && pair(reference.hud) && pair(reference.css) &&
            reference.hud.every(v=>v>0) && equal(reference.hud,reference.world) &&
            reference.dpr>0 && typeof reference.playerHalf==="boolean" && checkScreen(entry) &&
            [entry.losses,entry.releases,entry.canvasFrames].every(Number.isInteger),"entry");
          for(const id of result.plan.order){
            const off=id==="B", arm={id,off,valid:false,screen:dimensions(hd.summary())};
            result.arms.push(arm);
            requireOk(!interrupted() && clean() && !v1GateOk(),"interrupted");
            const before=reportOf().state.run;
            changed=true;
            api.configure({...defaults});
            requireOk(hd.setV1MistOff(off)?.ok && hd.v1MistEvidence().off===off,"set-v1");
            hd.invalidateTextures();
            const reset=arm.reset=api.restartV1Overrun({...defaults,stressLoad:"overrun",deliveryReading:true});
            const state=reportOf().state;
            arm.route=state.perfStress?.route;
            arm.config=reportOf().config;
            const expected={...defaults,stressLoad:"overrun",deliveryReading:true,gems:512,rank:STRESS_PRESETS.overrun.rank};
            requireOk(Number.isInteger(before) && reset.before===before && reset.run===before+1 &&
              state.run===reset.run && reset.seed===543 && reset.elapsed===0 && reset.simulationCarry===0 &&
              reset.routeIndex===0 && pair(reset.player) && state.perfStress.initialSpawns===80 &&
              reset.roster.length===81 && reset.roster.every(([type,x,y,hp,speed,wob,tag])=>
                type && [x,y,hp,speed,wob].every(Number.isFinite) && tag===true) &&
              arm.route?.length===4 && arm.route.every(pair) && equal(arm.config,expected),"reset");
            const first=result.arms[0];
            requireOk(equal(reset.roster,first.reset.roster) && equal(reset.player,first.reset.player) &&
              equal(arm.route,first.route) && reset.run===first.reset.run+result.arms.length-1,"unpaired");
            const timing=[];
            arm.load={enemies:state.enemies,tagged:state.perfStress.tagged,bosses:state.boss.length,
              fixtureGems:state.fixtureGems,levels:state.levels,initialSpawns:state.perfStress.initialSpawns};
            requireOk(equal(arm.load,first.load),"load");
            arm.checkedPolls=0;
            const observe=({state:s,config})=>{
              requireOk(!interrupted(),"interrupted");
              requireOk(clean() && checkScreen(hd.summary()) &&
                hd.v1MistEvidence().off===off && equal(config,expected) &&
                s.stage==="bamboo-maze" && s.gameState==="play" && s.run===reset.run &&
                s.enemies===81 && s.perfStress.tagged===81 && s.boss.length===1 && s.fixtureGems===512 &&
                pair(s.player) && equal(s.perfStress.route,arm.route) && equal(s.levels,arm.load.levels),"conditions");
              arm.checkedPolls++;
            };
            observe(reportOf());
            const checkRows=rows=>requireOk(rows.length && rows.every(r=>
              equal(r.glAttrs?.backing,reference.world) && r.glAttrs.playerHalfRes===reference.playerHalf),"backing");
            function recordTiming(d,start){
              requireOk(d?.at && [d.callback,d.outside,d.entryLag].every(a=>a?.length===d.at.length),"timing");
              for(let i=0;i<d.at.length;i++){
                const row=[d.at[i],d.callback[i],d.outside[i],d.entryLag[i]];
                requireOk(row.every(Number.isFinite) && row.slice(1).every(x=>x>=0),"timing-row");
                if(row[0]>=start && row[0]<=start+180000)timing.push(row);
              }
            }
            function finish({startedAtMs,sustainedMs,sustained,baseline,v1LongRun,samples,rows,hdSummary:s}){
              const fields=["wallAt","dt","updateMs","prepareMs","submitMs","worldMs","calls","batches",
                "textureBytes","uploadBytes","shadowRefresh","mistLayers","v1MistOff"];
              Object.assign(arm,{startedAtMs,sustainedMs,sustained,baseline,v1LongRun,samples,
                textureBudget:s.lastCounters.textureBudget,losses:s.losses,releases:s.releases,
                gpuTimer:s.gpu?.gpuTimerSupported??null,
                raw:{fields,frames:rows.map(r=>fields.map(k=>r[k])),
                  timingFields:["at","callback","outside","entryLag"],timing}});
              checkRows(rows);
              requireOk(sustainedMs===180000 && v1LongRun.valid && v1LongRun.requestedOff===off &&
                baseline.valid && arm.textureBudget===100663296 && sustained.buckets.length===18 &&
                rows.every((r,i)=>fields.slice(0,10).every(k=>Number.isFinite(r[k])) &&
                  typeof r.shadowRefresh==="boolean" && (!i || r.wallAt>rows[i-1].wallAt)) &&
                timing.length && timing[0][0]-startedAtMs<=1000 && startedAtMs+180000-timing.at(-1)[0]<=1000 &&
                timing.every(([t],i)=>!i || (t>timing[i-1][0] && t-timing[i-1][0]<=1000)),"coverage");
              for(const [i,b] of sustained.buckets.entries()){
                requireOk(b.index===i && b.hdRows>0 && b.polls>=3 && b.mist.ok &&
                  b.enemiesMean===81 && b.boss && b.playerBounds &&
                  [b.callbackMs,b.outsideCallbackMs,b.updateMs,b.prepareMs,b.submitMs].every(p=>
                    Number.isFinite(p?.p50)&&Number.isFinite(p?.p95)),"bucket-"+i);
                const dt=rows.filter(r=>Math.min(17,Math.floor((r.wallAt-startedAtMs)/10000))===i)
                  .map(r=>r.dt).sort((a,b)=>a-b);
                b.intervalMs={p50:dt[Math.ceil(dt.length*.5)-1],p95:dt[Math.ceil(dt.length*.95)-1]};
                b.fpsRaw=1000*dt.length/dt.reduce((x,y)=>x+y,0);
              }
              arm.fps=1000*rows.length/rows.reduce((n,r)=>n+r.dt,0);
              arm.decayPct=100*(1-sustained.buckets[17].fpsRaw/sustained.buckets[0].fpsRaw);
              arm.decayPass=arm.decayPct<=5;
              arm.targetPass=arm.fps>=51;
              arm.valid=true;
              return arm;
            }
            stressRunning=false;
            const done=await runStressTest(null,null,180000,{id,evidence:arm,observe,checkRows,recordTiming,finish});
            requireOk(done===arm && arm.valid,"incomplete");
          }
          const [a,b,c]=result.arms.map(r=>r.fps), mean=(a+c)/2;
          result.driftPct=100*(c-a)/a;
          result.gainPct=100*(b-mean)/mean;
          result.improved=b>mean;
          requireOk(Math.abs(result.driftPct)<=5,"drift");
        }catch(e){result.error=String(e.message||e);}
        finally{
          stressRunning=false;
          stressTestResult=priorStress;
          select.selectedIndex=index;
          if(inputs.has("stressLoad"))inputs.get("stressLoad").selectedIndex=loadIndex;
          if(changed){
            try{hd.setV1MistOff(priorOff);}catch{result.error="mist-restore";}
            try{api.configure(previous);}catch{result.error="config-restore";}
          }
          result.restored=hd.v1MistEvidence()?.off===priorOff && equal(reportOf().config,previous);
          result.restoredMistOff=hd.v1MistEvidence()?.off;
          result.credible=!result.error && result.restored && !interrupted() && result.arms.length===3 &&
            result.arms.every(a=>a.valid);
        }
        m6v1ResultLatest=result;
        // Keep the complete report for manual export. The LAN server accepts
        // 8 MiB per POST. Split numeric arrays only, then send the file index.
        const payload={...result,arms:[]};
        const save=async(label,data)=>{
          const ack=await uploadReport(label,data,false);
          requireOk(ack.ok && ack.file,"upload");
          return ack.file;
        };
        try{
          const split=new platform.Blob([JSON.stringify(result)]).size>8*1024*1024;
          if(split)for(const arm of result.arms){
            const {raw,...meta}=arm;
            payload.arms.push(meta);
            if(!raw)continue;
            meta.parts=[];
            for(let i=0;i<Math.max(raw.frames.length,raw.timing.length);i+=5000){
              const part={createdAt:result.createdAt,id:arm.id,offset:i,fields:raw.fields,timingFields:raw.timingFields,
                frames:raw.frames.slice(i,i+5000),timing:raw.timing.slice(i,i+5000)};
              meta.parts.push(await save("v1-long-"+arm.id+"-"+i,part));
            }
          }
          const file=await save(result.revision,split?payload:result);
          stressStatus.textContent="S4 V1 "+(result.credible?"長測完成":"拒收 "+(result.error||"restore"))+"，已匯回 "+file;
        }catch{stressStatus.textContent="S4 V1 自動匯回不完整，請下載診斷 JSON";}
      }

      // combo=true adds C1a offscreen-solid batching to the mist-off arm;
      // the two flags are independent in world.mjs and both stay reversible.
      const startV1=(button,caption,combo=false)=>{
        if (stressRunning || barrierABARunning || m6scenRunning || m6portRunning || m6c1Running || m6c2Running || m6v1Running) return;
        const reason=v1GateOk();
        if (reason) { stressStatus.textContent=reason; return; }
        const isolatedNow=(()=>{
          try{
            const key=platform.DEV_MODE?.sessionKey?.(platform.location)??null;
            const official=platform.localStorage?.getItem?.("yokai-delivery-v1");
            if (key==null) return {ok:false,unknown:true,key:null,officialPresent:null};
            return {ok:key==="yokai-hd2d-s4br-bamboo-maze-lan-v1"&&official==null,unknown:false,key,officialPresent:official!=null};
          }catch{ return {ok:false,unknown:true,key:null,officialPresent:null}; }
        })();
        if (!isolatedNow.ok) { stressStatus.textContent="S4 V1：需隔離存檔（s4br LAN 鍵，正式鍵不可存在）"; return; }
        panelRunAbort=false;
        m6v1Running=true;
        const priorOff=hdOf().v1MistEvidence().off;
        const armName=combo?"V1+C1a":"V1";
        const locked=[isoGroups,select,toggle,refreshTerrain,stressButton,abaButton,quick,full,groups,run,
          msaaToggle,holdCompareBtn,moveCompareBtn,m6s4three,m6scen,m6port,m6c1a,m6c1b,m6c2,m6v1,m6v1c1a,m6v1Toggle,
          ...inputs.values(),...[isoFull,isoResume,isoRun,m554,selfCheck,m559,m562,m6s4,m6cul,m6culFlip,
            m563LongRun,m566Quick,m569fBtn,m567,m568]];
        const disabled=locked.map(b=>b?.disabled);
        for (const b of locked) if (b) b.disabled=true;
        button.disabled=true;
        button.textContent=`S4 ${armName}：執行中…`;
        const events=[];
        let hiddenDuringRun=false;
        const recordEvent=type=>events.push({type,at:new Date().toISOString(),hidden:!!doc.hidden});
        const onVisChange=()=>{ if (doc.hidden) { hiddenDuringRun=true; recordEvent("visibility-hidden"); } };
        doc.addEventListener("visibilitychange",onVisChange);
        if(!combo){
          return runV1Long(()=>hiddenDuringRun||doc.hidden||panelRunAbort,isolatedNow)
            .catch(e=>{stressStatus.textContent="S4 V1 中止 "+String(e.message||e);})
            .finally(()=>{
              doc.removeEventListener("visibilitychange",onVisChange);
              m6v1Running=false;
              locked.forEach((b,i)=>{if(b)b.disabled=disabled[i];});
              button.textContent=caption;
              m6v1Toggle.textContent=m6v1ToggleCaption();
            });
        }
        const fixtureOk=(st,cfg,hd)=>{
          const bosses=Array.isArray(st?.boss)?st.boss.length:(st?.bossCount??0);
          return st?.stage==="bamboo-maze"&&st?.gameState==="play"&&st?.enemies===81&&
            st?.perfStress?.tagged===81&&bosses===1&&st?.fixtureGems===512&&
            cfg?.stressLoad==="overrun"&&cfg?.skillSet==="preset"&&cfg?.gems===512&&
            hd?.backend==="HD-2D";
        };
        const readBudget=rows=>{
          const peaks=rows.map(r=>r.textureBytes).filter(Number.isFinite);
          const budgets=rows.map(r=>r.textureBudget).filter(Number.isFinite);
          if (!rows.length||peaks.length!==rows.length||budgets.length!==rows.length||
              !budgets.every(b=>b>0&&b===budgets[0])) return {status:"unknown",peakTextureBytes:peaks.length?Math.max(...peaks):null,
            textureBudget:budgets.length?budgets[0]:null,withinTouch96:null,withinReportedBudget:null};
          const peak=Math.max(...peaks), budget=budgets[0];
          return {status:"ok",peakTextureBytes:peak,textureBudget:budget,
            withinTouch96:peak<=100663296,withinReportedBudget:peak<=budget};
        };
        const win=(label,ms,mistOff,discard)=>new Promise((resolve,reject)=>{
          if (panelRunAbort) return reject(new Error("aborted"));
          hdOf()?.setC1aSkip?.(combo ? mistOff : false); hdOf()?.setC1bSkip?.(false); hdOf()?.setC2Combo?.(false);
          hdOf()?.setV1MistOff?.(mistOff);
          const t0=performance.now();
          let cursor=null, lastSeenWallAt=0;
          const rows=[];
          let polls=0, emptyReads=0, resets=0, droppedTotal=0;
          let loadDrift=false, backendBad=false, msaaBad=false, lossesStart=hdOf()?.summary?.()?.losses??null, lossesNow=lossesStart;
          const poll=()=>{
            if (panelRunAbort) return reject(new Error("aborted"));
            polls++;
            try{
              const rep=reportOf();
              const hd=hdOf()?.summary?.();
              if (!fixtureOk(rep.state,rep.config,hd)) loadDrift=true;
              if (hd?.backend!=="HD-2D") backendBad=true;
              if (hd?.lastCounters?.glAttrs?.samples!==0) msaaBad=true;
              if (Number.isFinite(hd?.losses)) lossesNow=hd.losses;
              if (doc.hidden) hiddenDuringRun=true;
              if (!discard) {
                const got=hdOf()?.pollRows?.(cursor);
                if (got) {
                  if (got.reset) resets++;
                  if (Number.isFinite(got.dropped)) droppedTotal+=got.dropped;
                  const gotRows=got.rows||[];
                  if (!gotRows.length) emptyReads++;
                  for (const row of gotRows) {
                    if (!Number.isFinite(row?.wallAt) || row.wallAt<=lastSeenWallAt) continue;
                    if (row.wallAt<t0+1500 || row.wallAt>t0+ms || !(row.dt>0)) continue;
                    lastSeenWallAt=row.wallAt;
                    rows.push(row);
                  }
                  if (got.cursor) cursor=got.cursor; else resets++;
                } else emptyReads++;
              }
            }catch{}
            if (performance.now()-t0<ms) platform.setTimeout(poll,250);
            else {
              const dt=rows.map(r=>r.dt).filter(n=>n>0);
              const fpsMeanRaw=dt.length?1000/(dt.reduce((a,b)=>a+b,0)/dt.length):null;
              const mean=key=>{const vals=rows.map(r=>r[key]).filter(Number.isFinite);return vals.length?vals.reduce((a,b)=>a+b,0)/vals.length:null;};
              const sampled=!discard&&rows.length>0;
              const st=reportOf().state;
              const frame=reportOf().frame||{};
              const expectLayers=mistOff?0:3;
              const refreshKnown=sampled&&rows.every(r=>typeof r.shadowRefresh==="boolean");
              const shadowRefreshes=refreshKnown?rows.filter(r=>r.shadowRefresh).length:null;
              resolve({label,ms,mistOff,discard:!!discard,
                sampling:{polls,emptyReads,resets,droppedTotal,rowsKept:rows.length},
                ...(discard?{rows:0}:{rows:rows.length,fpsMeanRaw,
                  callsMean:mean("calls"),batchesMean:mean("batches"),
                  publishMsMean:mean("publishMs"),prepareMsMean:mean("prepareMs"),submitMsMean:mean("submitMs"),
                  updateMsMean:mean("updateMs"),
                  worldMsMean:mean("worldMs"),
                  worldMs:frame.worldMs??null,outsideCallbackMs:frame.outsideCallbackMs??null,
                  mistLayersMean:mean("mistLayers"),
                  mistLayersExact:sampled?rows.every(r=>r.mistLayers===expectLayers):false,
                  shadowRefresh:{known:refreshKnown,count:shadowRefreshes,
                    ratio:refreshKnown&&rows.length?shadowRefreshes/rows.length:null},
                  flagOff:sampled?rows.every(r=>r.v1MistOff===mistOff):false,
                  c1aExact:sampled?rows.every(r=>r.c1aOn===(combo?mistOff:false)):false,
                  offscreenBatchBreaksMean:rows.every(r=>Number.isInteger(r.offscreenBatchBreaks)&&r.offscreenBatchBreaks>=0)
                    ?mean("offscreenBatchBreaks"):null,
                  c1bC2Off:sampled&&rows.every(r=>r.c1bOn===false&&r.c2On===false),
                  gpuBudget:readBudget(rows)}),
                enemies:st?.enemies??null,tagged:st?.perfStress?.tagged??null,
                bosses:Array.isArray(st?.boss)?st.boss.length:(st?.bossCount??null),
                fixtureGems:st?.fixtureGems??null,loadDrift,backendBad,msaaBad,
                lossesStart,lossesNow,lossDelta:Number.isFinite(lossesStart)&&Number.isFinite(lossesNow)?lossesNow-lossesStart:null,
                hiddenAtEnd:!!doc.hidden,sampled:discard?false:sampled});
            }
          };
          platform.setTimeout(poll,250);
        });
        (async()=>{
          let error=null, restartUsed=false;
          const windows=[];
          const startLosses=hdOf()?.summary?.()?.losses??null;
          try{
            try{ hdOf()?.setC1aSkip?.(false); hdOf()?.setC1bSkip?.(false); hdOf()?.setC2Combo?.(false); hdOf()?.setV1MistOff?.(false); }catch{}
            recordEvent("fixture-restart");
            api.restartOverrun(); restartUsed=true;
            api.configure({stressLoad:"overrun",skillSet:"preset",deliveryReading:true,gems:512,rank:5});
            const waitStart=performance.now();
            for(;;){
              await new Promise(r=>platform.setTimeout(r,500));
              if (doc.hidden) throw new Error("document-hidden");
              if (panelRunAbort) throw new Error("aborted");
              if (performance.now()-waitStart>120000) throw new Error("fixture-load-timeout");
              const rep=reportOf();
              if (fixtureOk(rep.state,rep.config,hdOf()?.summary?.())) break;
            }
            stressStatus.textContent=`S4 ${armName}：90s 暖機…`;
            windows.push(await win("warmup",90000,false,true));
            windows.push(await win("baseline",15000,false,false));
            windows.push(await win("mist-off",15000,true,false));
            windows.push(await win("baseline-final",15000,false,false));
          }catch(err){ error=String(err?.message||err); recordEvent("error:"+error); }
          finally{
            try{ hdOf()?.setV1MistOff?.(priorOff); hdOf()?.setC2Combo?.(false); hdOf()?.setC1aSkip?.(false); hdOf()?.setC1bSkip?.(false); }catch{}
            doc.removeEventListener("visibilitychange",onVisChange);
            m6v1Running=false;
            for (const b of locked) if (b) b.disabled=false;
            button.disabled=false;
            button.textContent=caption;
            m6v1Toggle.textContent=m6v1ToggleCaption();
          }
          const b1=windows.find(w=>w.label==="baseline"), b2=windows.find(w=>w.label==="baseline-final");
          const mid=windows.find(w=>w.label==="mist-off");
          const rawDrift=(Number.isFinite(b1?.fpsMeanRaw)&&Number.isFinite(b2?.fpsMeanRaw))
            ?(b2.fpsMeanRaw-b1.fpsMeanRaw)/b1.fpsMeanRaw*100:null;
          const hd=hdOf()?.summary?.();
          const windowOk=w=>{
            if (!w||w.label==="warmup") return w?.label==="warmup"&&!w.hiddenAtEnd&&!w.loadDrift&&!w.backendBad&&!w.msaaBad;
            const budget=w.gpuBudget;
            const budgetOk=budget?.status==="ok"&&budget.withinReportedBudget===true&&
              (budget.textureBudget!==100663296||budget.withinTouch96===true);
            return w.sampled===true&&w.rows>=60&&w.flagOff===true&&w.c1aExact===true&&w.c1bC2Off===true&&
              w.mistLayersExact===true&&w.shadowRefresh?.known===true&&
              w.sampling?.droppedTotal===0&&w.sampling?.resets===0&&
              w.enemies===81&&w.tagged===81&&w.bosses===1&&w.fixtureGems===512&&
              !w.loadDrift&&!w.backendBad&&!w.msaaBad&&!w.hiddenAtEnd&&
              w.lossDelta===0&&budgetOk;
          };
          const correctness=[
            {label:"warmup",ok:windowOk(windows.find(w=>w.label==="warmup"))},
            {label:"baseline",ok:windowOk(b1)},
            {label:"mist-off",ok:windowOk(mid)&&(!combo||(Number.isFinite(mid?.offscreenBatchBreaksMean)&&mid.offscreenBatchBreaksMean===0))},
            {label:"baseline-final",ok:windowOk(b2)}
          ];
          const endLosses=hd?.losses??null;
          const noNewLoss=Number.isFinite(startLosses)&&Number.isFinite(endLosses)&&endLosses===startLosses;
          const samplesOff=hd?.lastCounters?.glAttrs?.samples===0;
          const restored=hdOf()?.v1MistEvidence?.()?.off===priorOff&&(!combo||hdOf()?.c1aEvidence?.()?.on===false);
          const credible=!error&&rawDrift!=null&&Math.abs(rawDrift)<=5&&correctness.every(c=>c.ok)&&
            !hiddenDuringRun&&noNewLoss&&samplesOff&&isolatedNow.ok===true&&hd?.backend==="HD-2D"&&restored;
          const v1Result={revision:combo?"m6v1c1a-v1":"m6v1-v1",arm:combo?"V1+C1a":"V1",createdAt:new Date().toISOString(),
            entry:"s4br-lan-8857",stage:reportOf().state?.stage??null,backend:hd?.backend??null,
            losses:hd?.losses??null,startLosses,glAttrs:hd?.lastCounters?.glAttrs??null,restartUsed,windows,events,
            isolatedSave:isolatedNow,hiddenDuringRun,baselineDriftRawPct:rawDrift,
            baselineDriftPctRounded:rawDrift==null?null:Math.round(rawDrift*100)/100,
            correctness,credible,error,fpsNotCorrectness:true,device:deviceInfo(),
            restored,restoredMistOn:hdOf()?.v1MistEvidence?.()?.off===false,kept:["scene.fog","bamboo-lite","lights","shadows","combat","gems","occlusion"]};
          if (combo) m6v1c1aResultLatest=v1Result; else m6v1ResultLatest=v1Result;
          stressStatus.textContent=credible
            ?`S4 ${armName} 完成（漂移 ${Math.round(rawDrift*100)/100}%・正確性全過），可下載診斷 JSON`
            :`S4 ${armName} 完成但不可信（${error||`漂移 ${rawDrift==null?"N/A":Math.round(rawDrift*100)/100}% 或正確性未全過`}），見 JSON`;
          void reportUploaded(v1Result.revision,stressStatus).catch(()=>{});
        })();
      };
      m6v1.addEventListener("click",()=>startV1(m6v1,m6v1Caption));
      m6v1c1a.addEventListener("click",()=>startV1(m6v1c1a,m6v1c1aCaption,true));


      // M6-AWAY-PERF-PREP B1: S2 same-run interleaved isolation panel.
      // Strict fail-closed gate: exact existing v06 LAN entry (8857,
      // ?v06Export=1&perf=1) + rain-port in play + MSAA off + HD-2D. The
      // overrun fixture is applied once via the general-stress configure
      // (rain-port has no restartOverrun and none is called); the 50s
      // warmup and 15s windows are same-run, first 1.5s per window dropped.
      // Arms are single-cause config patches; finally always restores the
      // initial config. Warning art is diagnosis-only (assets are
      // legacy_unmigrated, not approved): no art is loaded or switched.
      m6port.addEventListener("click",()=>{
        if (stressRunning || barrierABARunning || m6portRunning || m6scenRunning || m6c1Running) return;
        if (!portLanPerf) { stressStatus.textContent="S2 雨港隔離：僅限 ?v06Export=1&perf=1（8857 既有 LAN 診斷入口）"; return; }
        const initial=reportOf();
        if (initial.state?.stage!=="rain-port") { stressStatus.textContent="S2 雨港隔離：請先進入第二關（rain-port）"; return; }
        if (initial.state?.gameState!=="play") { stressStatus.textContent="S2 雨港隔離：需遊戲進行中（play）"; return; }
        if (currentMsaaOn) { stressStatus.textContent="S2 雨港隔離：MSAA 必須為關（0x 預設）"; return; }
        if (hdOf()?.summary?.()?.backend!=="HD-2D") { stressStatus.textContent="S2 雨港隔離：需 HD-2D"; return; }
        const initialConfig=initial.config??null;
        m6portRunning=true;
        const locked=[isoGroups,select,toggle,refreshTerrain,stressButton,abaButton,quick,full,groups,run,
          msaaToggle,holdCompareBtn,moveCompareBtn,m6s4three,m6scen,
          ...inputs.values(),...[isoFull,isoResume,isoRun,m554,selfCheck,m559,m562,m6s4,m6cul,m6culFlip,
            m563LongRun,m566Quick,m569fBtn,m567,m568]];
        for (const b of locked) b.disabled=true;
        m6port.textContent="S2 雨港隔離：執行中…";
        const events=[];
        let hiddenDuringRun=false;
        const recordEvent=type=>events.push({type,at:new Date().toISOString(),hidden:!!doc.hidden});
        const onVisChange=()=>{ if (doc.hidden) { hiddenDuringRun=true; recordEvent("visibility-hidden"); } };
        doc.addEventListener("visibilitychange",onVisChange);
        const summarizeRows=rows=>{
          const dt=rows.map(r=>r.dt).filter(v=>Number.isFinite(v)&&v>0);
          const mean=key=>{const vals=rows.map(r=>r[key]).filter(Number.isFinite);
            return vals.length?Math.round(vals.reduce((a,b)=>a+b,0)/vals.length):null;};
          const fpsMeanRaw=dt.length?1000/(dt.reduce((a,b)=>a+b,0)/dt.length):null;
          return {rows:rows.length,
            fpsMean:fpsMeanRaw==null?null:Math.round(fpsMeanRaw*100)/100,
            fpsMeanRaw,
            callsMean:mean("calls"),batchesMean:mean("batches"),uploadBytesMean:mean("uploadBytes")};
        };
        const win=(label,ms,patch,discard)=>new Promise(resolve=>{
          try { api.configure({...fixtureBase,...patch}); } catch {}
          const t0=performance.now();
          const subUploads0=window.__PORT_HAZARD_SUB?.uploads??0;
          let cursor=null, lastSeenWallAt=0;
          const rows=[]; const bossDist={};
          let polls=0, emptyReads=0, resets=0, droppedTotal=0;
          let sawRasterFrozen=false, sawTerrainOff=false, sawSubActive=false, enemiesMax=0, lastCfg=null, attrLast=null;
          const poll=()=>{
            polls++;
            try{
              const rep=reportOf(); const st=rep.state;
              for (const b of (st?.boss||[])) if (b?.phase) bossDist[b.phase]=(bossDist[b.phase]||0)+1;
              if (Number.isFinite(st?.enemies)) enemiesMax=Math.max(enemiesMax,st.enemies);
              if (!discard) {
                const got=hdOf()?.pollRows?.(cursor);
                if (got) {
                  if (got.reset) resets++;
                  if (Number.isFinite(got.dropped)) droppedTotal+=got.dropped;
                  const gotRows=got.rows||[];
                  if (!gotRows.length) emptyReads++;
                  for (const row of gotRows) {
                    if (!Number.isFinite(row?.wallAt) || row.wallAt<=lastSeenWallAt) continue;
                    if (row.wallAt<t0+1500 || row.wallAt>t0+ms || !(row.dt>0)) continue;
                    lastSeenWallAt=row.wallAt;
                    rows.push(row);
                  }
                  if (got.cursor) cursor=got.cursor; else resets++;
                } else emptyReads++;
              }
              if (performance.now()>=t0+1500) {
                const lc=hdOf()?.summary?.()?.lastCounters||{};
                if (lc.rasterFrozen===true) sawRasterFrozen=true;
                if (lc.portWet===0&&lc.portWater===0&&lc.portNight===0&&lc.portMist===0) sawTerrainOff=true;
                if ((window.__PORT_HAZARD_SUB?.uploads??0)>subUploads0) sawSubActive=true;
                lastCfg=rep.config?{rain:rep.config.rain??null,isoCase:rep.config.isoCase??null,hazardAttribution:rep.config.hazardAttribution??null}:lastCfg;
                try { attrLast=hdOf()?.hazardAttributionTelemetry?.()??hdOf()?.summary?.()?.hazardAttribution??attrLast; } catch {}
              }
            } catch {}
            if (performance.now()-t0<ms) platform.setTimeout(poll,250);
            else {
              const st=reportOf().state;
              const sampled=!discard&&rows.length>0;
              resolve({label,ms,patch:{...patch},
                sampling:{polls,emptyReads,resets,droppedTotal,rowsKept:rows.length},
                ...(discard?{}:sampled?summarizeRows(rows):{rows:0,fpsMean:null,fpsMeanRaw:null,
                  callsMean:null,batchesMean:null,uploadBytesMean:null,noRows:true}),
                sawRasterFrozen,sawTerrainOff,sawSubActive,cfg:lastCfg,
                hazardAttribution:attrLast?{...attrLast}:null,
                enemies:st?.enemies??null,enemiesMax,
                bossPhaseDist:{...bossDist},
                hiddenAtEnd:!!doc.hidden, sampled});
            }
          };
          platform.setTimeout(poll,250);
        });
        const fixtureBase={...settingsNow(),stressLoad:"overrun",skillSet:"preset",deliveryReading:true,rain:true,isoCase:"baseline",hazardAttribution:"off"};
        (async()=>{
          let m6portError=null;
          const windows=[];
          try{
            recordEvent("fixture-configure");
            api.configure({...fixtureBase});
            const waitStart=performance.now();
            for(;;){
              await new Promise(resolve=>platform.setTimeout(resolve,500));
              if (doc.hidden) throw new Error("document-hidden");
              if (performance.now()-waitStart>120000) throw new Error("fixture-load-timeout");
              const st=reportOf().state;
              if (st?.stage==="rain-port"&&st?.gameState==="play"&&(st.enemies??0)>=60&&
                  hdOf()?.summary?.()?.backend==="HD-2D") break;
            }
            stressStatus.textContent="S2 雨港隔離：50s 原樣暖機…";
            windows.push(await win("warmup",50000,{},true));
            const seq=[["baseline",{}],["raster-freeze",{isoCase:"raster"}],
              ["port-terrain-off",{isoCase:"portterrain"}],["rain-off",{rain:false}],
              ["portsub",{isoCase:"portsub"}]];
            for(let cycle=0;cycle<2;cycle++){
              for(const [label,patch] of seq){
                const wl=cycle===0?label:label+"-2";
                stressStatus.textContent=`S2 雨港隔離：${wl} 採樣中…`;
                windows.push(await win(wl,15000,patch,false));
              }
            }
            stressStatus.textContent="S2 雨港隔離：warning 診斷（僅觀察，不切美術）…";
            windows.push(await win("warning-diagnosis",15000,{hazardAttribution:"on"},false));
            stressStatus.textContent="S2 雨港隔離：恢復核對…";
            windows.push(await win("restore",3000,{},false));
          }catch(error){
            m6portError=String(error?.message||error);
            recordEvent("error:"+m6portError);
          }finally{
            try { if (initialConfig) api.configure(initialConfig); } catch {}
            doc.removeEventListener("visibilitychange",onVisChange);
            m6portRunning=false;
            for (const b of locked) b.disabled=false;
            m6port.textContent=m6portCaption;
          }
          const b1=windows.find(w=>w.label==="baseline"), b2=windows.find(w=>w.label==="baseline-2");
          const rawDrift=(Number.isFinite(b1?.fpsMeanRaw)&&Number.isFinite(b2?.fpsMeanRaw))
            ?(b2.fpsMeanRaw-b1.fpsMeanRaw)/b1.fpsMeanRaw*100:null;
          const correctness=windows.map(w=>{
            if (w.label==="warmup") return {label:w.label,ok:true};
            if (w.hiddenAtEnd) return {label:w.label,ok:false};
            if (w.label.startsWith("baseline")) return {label:w.label,ok:w.sampled&&w.enemiesMax>=60&&w.cfg?.rain===true};
            if (w.label.startsWith("raster-freeze")) return {label:w.label,ok:w.sampled&&w.sawRasterFrozen===true&&w.cfg?.isoCase==="raster"};
            if (w.label.startsWith("port-terrain-off")) return {label:w.label,ok:w.sampled&&w.sawTerrainOff===true&&w.cfg?.isoCase==="portterrain"};
            if (w.label.startsWith("rain-off")) return {label:w.label,ok:w.sampled&&w.cfg?.rain===false};
            if (w.label.startsWith("portsub")) return {label:w.label,ok:w.sampled&&w.sawSubActive===true&&w.cfg?.isoCase==="portsub"};
            if (w.label==="warning-diagnosis") return {label:w.label,ok:w.sampled&&w.hazardAttribution!=null,diagnosticOnly:true};
            if (w.label==="restore") return {label:w.label,ok:w.sampled&&w.cfg?.rain===true&&w.sawRasterFrozen!==true};
            return {label:w.label,ok:false};
          });
          const fpsCorrectness=correctness.filter(c=>!c.diagnosticOnly);
          const credible=!m6portError&&rawDrift!=null&&Math.abs(rawDrift)<=5&&fpsCorrectness.every(c=>c.ok)&&!hiddenDuringRun;
          const hd=hdOf()?.summary?.();
          const diagWindow=windows.find(w=>w.label==="warning-diagnosis");
          m6portResultLatest={revision:"m6port-v3",createdAt:new Date().toISOString(),
            entry:"v06-lan-8857",stage:reportOf().state?.stage??null,backend:hd?.backend??null,
            losses:hd?.losses??null,glAttrs:hd?.lastCounters?.glAttrs??null,
            restartUsed:false,windows,events,
            baselineDriftRawPct:rawDrift,
            baselineDriftPctRounded:rawDrift==null?null:Math.round(rawDrift*100)/100,
            baselinesCredible:credible,correctness,hiddenDuringRun,device:deviceInfo(),
            warningArt:{arm:"skipped-not-approved",inventoryStatus:"legacy_unmigrated",
              formalArtUnchanged:true,
              diagnosisWindow:diagWindow?{hazardAttribution:diagWindow.hazardAttribution??null,
                bossPhaseDist:diagWindow.bossPhaseDist??null,sampled:diagWindow.sampled??false}:null}};
          stressStatus.textContent=credible
            ?`S2 雨港隔離完成（兩基準漂移 ${Math.round(rawDrift*100)/100}%・正確性全過），可下載診斷 JSON`
            :`S2 雨港隔離完成但不可信（${m6portError||`漂移 ${rawDrift==null?"N/A":Math.round(rawDrift*100)/100}% 或正確性未全過`}），見 JSON`;
          void reportUploaded("m6port-v3",stressStatus).catch(()=>{});
        })();
      });

      m6cul.addEventListener("click",()=>startIso(["baseline","cull-on","baseline-final"],m6cul,"fresh",45000));
      m6culFlip.addEventListener("click",()=>startIso(["cull-on","baseline","cull-on-final"],m6culFlip,"fresh",45000));
      m563LongRun.addEventListener("click",startM563);
      m566Quick.addEventListener("click",startM566);
      m569fBtn.addEventListener("click",startM569f);
      m567.addEventListener("click",()=>startRenderABA());
      m568.addEventListener("click",()=>startRenderABA(true));
      // M5-54-R3 DEV self-check (~15s): prove E1 counter, E5 segments and
      // auto-upload before any long run is trusted.
      selfCheck.addEventListener("click",async () => {
        if (stressRunning || barrierABARunning) return;
        const initial=reportOf();
        if (initial.state?.gameState!=="play" || hdOf()?.summary?.()?.backend!=="HD-2D") {
          stressStatus.textContent="自檢：請先進入第一關 HD-2D 遊玩畫面"; return;
        }
        selfCheck.disabled=true;
        stressStatus.textContent="自檢中（15 秒）…";
        const startedAt=performance.now();
        api.configure({...settingsNow(),isoCase:"shader",stressLoad:"overrun",deliveryReading:true});
        await waitMs(15000);
        const rows=(hdOf()?.summary?.(true)?.rows||[]).filter(row=>row.wallAt>=startedAt);
        const shaderRows=rows.filter(row=>row.spriteShaderIso===true).length;
        const segRows=rows.filter(row=>row.prepareSegments).length;
        api.configure(initial.config);
        const up=await uploadReport("selfcheck",{selfCheck:true,at:new Date().toISOString(),
          rows:rows.length,shaderRows,segRows});
        const pass=rows.length>100 && shaderRows>=rows.length*.9 && segRows>10 && up.ok;
        stressStatus.textContent=`自檢${pass?"通過":"失敗"}：rows=${rows.length} shader=${shaderRows} segments=${segRows} 上傳=${up.ok?up.file:up.status}`+
          (pass?"，可進行正式測試":"，勿跑長測，請手動下載 JSON 回報");
        selfCheck.disabled=false;
      });
      const interrupt=()=>{ stopRender=true; };
      const start=async (sequence, button) => {
        if (stressRunning || barrierABARunning) {
          if (renderTest?.running && button.textContent==="中止 M5-45") interrupt();
          return;
        }
        const initial=reportOf();
        if (!perfStageAllowed(initial.state?.stage) || initial.state.gameState!=="play" || hdOf()?.summary?.()?.backend!=="HD-2D") {
          stressStatus.textContent=perfGateMessage(initial.state?.stage, currentBackend(), "M5-45");
          return;
        }
        stressRunning=true; stopRender=false;
        const locked=[groups,select,toggle,refreshTerrain,stressButton,abaButton,...inputs.values(),
          isoGroups,isoFull,isoResume,isoRun,...[quick,full,run].filter(other=>other!==button)];
        for(const input of locked)input.disabled=true;
        const previous=inputs.get("stressLoad").selectedIndex, previousScene=select.selectedIndex;
        button.textContent="中止 M5-45";
        doc.addEventListener("visibilitychange",interrupt);
        platform.addEventListener("resize",interrupt);
        stressTestResult=barrierABAResult=null;
        renderTest={revision:"m545-v1",createdAt:new Date().toISOString(),device:deviceInfo(),
          requestedSpriteOpt:settingsNow().spriteOpt,
          sequence,preset:"overrun",combatSeed:543,durationMs:RENDER_RUN_MS,running:true,runs:[]};
        try {
          api.configure({spriteOpt:settingsNow().spriteOpt});
          renderTest.reference=hdOf().summary().backing;
          for(const id of renderTest.sequence) {
            const result=await runStressTest(id);
            if(stopRender || !result?.valid)break;
          }
          renderTest.complete=!stopRender && renderTest.runs.length===renderTest.sequence.length &&
            renderTest.runs.every(row=>row.valid);
        } catch(error) {
          renderTest.error=String(error.message);
          renderTest.complete=false;
        } finally {
          doc.removeEventListener("visibilitychange",interrupt);
          platform.removeEventListener("resize",interrupt);
          renderTest.running=stressRunning=false;
          for(const input of locked)input.disabled=false;
          button.textContent=captions.get(button);
          select.selectedIndex=previousScene;
          inputs.get("stressLoad").selectedIndex=previous;
          api.configure(initial.config);
          applyPlayerTextureMode(initial.config.playerTexture);
          const scores=renderTest.runs.map(row=>`${row.id}:${row.valid?row.avgFps:"無效"}`).join(" ");
          stressStatus.textContent=`M5-45 ${renderTest.complete?"完成":"中斷"} ${scores}，可下載診斷 JSON`;
          void reportUploaded("m5-45-render", stressStatus);
        }
      };
      quick.addEventListener("click",()=>start("AEA",quick));
      full.addEventListener("click",()=>start("ABCDEFGA",full));
      run.addEventListener("click",()=>start(groups.value,run));
      const rainPortEntry = portLanPerf && searchParams.get("stage") === "rain-port";
      const s1Entry = !bambooLanPerf && searchParams.get("stage") !== "rain-port";
      const advanced = doc.createElement("details");
      advanced.open = false;
      advanced.className = "yokai-perf-advanced";
      const advancedSummary = doc.createElement("summary");
      advancedSummary.textContent = "進階（預設關）";
      const genericControls = doc.createElement("div");
      for (const key of ["spriteOpt", "playerTexture"]) {
        const input = inputs.get(key);
        if (!input) continue;
        const row = [...controls.children].find(node => node.children?.includes?.(input) ||
          [...(node.children || [])].includes(input));
        if (row) genericControls.append(row);
      }
      advanced.append(advancedSummary, msaaCompareBar, selfCheck, refreshTerrain, genericControls, abaButton, abaStatus);
      panel.retiredButtons = { m562, m6s4, m6s4three, m6scen, m6c1a, m6c1b, m6c2, m6cul, m6culFlip,
        m566Quick, m569fBtn, m567, m568, m554, m559, isoFull, isoResume, isoGroups, isoRun, wakeStatus,
        quick, full, groups, run, select, label, controls };
      panelBody.append(stressStatus, download, stressButton);
      if (bambooLanPerf) panelBody.append(m6v1Toggle, m6v1, m6v1c1a);
      if (criticalButton) panelBody.append(criticalButton);
      if (bambooOverrunEntry) panelBody.append(bambooSubButton);
      if (rainPortEntry) panelBody.append(m6port);
      if (s1Entry) panelBody.append(m563LongRun);
      panelBody.append(advanced);
      panel.append(summary, panelBody);
      if (compareParam === "msaa") {
        panel.style.display = "";
        panel.open = true;
        stressStatus.textContent = `MSAA 畫質對比模式（目前 ${currentMsaaOn?"開 4x":"關 0x"}）：進入第一關後可直接切換開／關或啟用定格／巡邏對比`;
        const pollGl = () => {
          refreshGlReadout();
          if (!hdOf()?.summary?.()?.lastCounters?.glAttrs) platform.setTimeout(pollGl, 500);
        };
        platform.setTimeout(pollGl, 500);
      }
      // M5-62/M5-63/M5-66: DEV-only URL parameter (autorun=m562, m563, or m566)
      // auto-starts the selected test once Stage 1 HD-2D enters play,
      // bypassing panel buttons completely. Fires at most once per page load.
      if (["m562","m563","m566","m567","m568","m569f"].includes(autoRunParam)) {
        panel.style.display = "";
        panel.open = true;
        const autoTitle = autoRunParam === "m569f" ? "M5-69F elapsed=300 起跑壓測（300 秒）" :
          autoRunParam === "m568" ? "M5-68 傷害數字 A/B/A" :
          autoRunParam === "m567" ? "M5-67 霧氣 A/B/A" : autoRunParam === "m563" ? "M5-63 10 分鐘驗收"
          : autoRunParam === "m566" ? "M5-66 快速長壓測（120 秒）" : "M5-62";
        stressStatus.textContent = `${autoTitle} 自動啟動待命${!currentMsaaOn?"（MSAA=0）":""}：進入第一關 HD-2D 遊玩後將自動開始測試`;
        const pollAutoRun = () => {
          if (autoRunTriggered) return;
          const snap = reportOf();
          const hdSum = hdOf()?.summary?.();
          if (!doc.hidden && !stressRunning && !barrierABARunning &&
              snap.state?.stage === "night-town" && snap.state?.gameState === "play" &&
              hdSum?.backend === "HD-2D" && (hdSum.worldFrames ?? 3) >= 3) {
            refreshGlReadout();
            if (autoRunParam === "m569f") void startM569f();
            else if (autoRunParam === "m568") void startRenderABA(true);
            else if (autoRunParam === "m567") void startRenderABA();
            else if (autoRunParam === "m563") void startM563();
            else if (autoRunParam === "m566") void startM566();
            else void startM562();
            return;
          }
          platform.setTimeout(pollAutoRun, 400);
        };
        platform.setTimeout(pollAutoRun, 400);
      }
    } else if (sakuraLanPerf || hd2dLanDevPerf) {
      const advanced = doc.createElement("details");
      advanced.open = false;
      advanced.className = "yokai-perf-advanced";
      const advancedSummary = doc.createElement("summary");
      advancedSummary.textContent = "進階（預設關）";
      advanced.append(advancedSummary, select, label, refreshTerrain, controls, abaButton, abaStatus);
      panelBody.append(stressStatus, download, stressButton, advanced);
      panel.append(summary, panelBody);
    } else {
      panelBody.append(stressStatus, download, stressButton, select, label, refreshTerrain, controls, abaButton, abaStatus);
      panel.append(summary, panelBody);
    }
    doc.body.append(panel);
  }

  const root = typeof window === "object" ? window : null;
  if (typeof module === "object" && module.exports) module.exports = {createDiagnostics,allowedHost,monitorResources,mountPanel,registerParticleSource,compareMistRuns,
    BASELINE_DRIFT_THRESHOLD,LONG_RUN_DURATION_MS,QUICK_LONG_RUN_DURATION_MS,M569F_DURATION_MS,M569F_ELAPSED_START,LONG_RUN_BUCKET_MS,summarizeLongRun,
    RENDER_CASES,renderMetrics,ISO_CASES,ISO_CASE_SEQUENCE,isoMetrics,compareIsoRuns,wakeLockSupport,spriteOptVerdict,
    BARRIER_ABA_SEQUENCE,BARRIER_ABA_FIXTURE,BARRIER_ABA_WARMUP_FRAMES,BARRIER_ABA_COLLECT_FRAMES,summarizeBarrierPhase,compareBarrierABA,
    STRESS_PRESETS,STRESS_SKILL_IDS,STRESS_ISOLATIONS,STRESS_SUSTAINED_MS,STRESS_COLLECT_FRAMES,summarizeStressPhase,summarizeSustainedStress,assignTimingDrain,verifyCriticalPath,criticalControl,buildSkillLedger,compareSkillPhases,gpuTimingStats};
  if (!root || !allowedHost(root.location?.hostname) ||
      (new URLSearchParams(root.location.search).get("perf") !== "1" && root.DEV_MODE?.hd2dLabVersion?.(root.location)!=="v07")) return;
  root.PORT_PERF = {createDiagnostics, monitorResources:()=>monitorResources(root), clock, mountPanel, registerParticleSource,
    BASELINE_DRIFT_THRESHOLD,LONG_RUN_DURATION_MS,QUICK_LONG_RUN_DURATION_MS,M569F_DURATION_MS,M569F_ELAPSED_START,LONG_RUN_BUCKET_MS,summarizeLongRun,
    ISO_CASES,ISO_CASE_SEQUENCE,isoMetrics,compareIsoRuns,wakeLockSupport,
    BARRIER_ABA_SEQUENCE,BARRIER_ABA_FIXTURE,summarizeBarrierPhase,compareBarrierABA,
    STRESS_PRESETS,summarizeStressPhase,summarizeSustainedStress,buildSkillLedger,compareSkillPhases,gpuTimingStats};
})();
