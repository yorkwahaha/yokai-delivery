(() => {
  "use strict";

  const W = 900, H = 600;
  const CFG = window.GAME_CONFIG;
  // 小怪難度單一來源：CFG.resolveMobDifficultyProfile(stage)（B 線接口）。
  // 保留 MOB_DIFFICULTY_PROFILES 名稱供既有測試探針讀取；預設值與原 inline 表 parity。
  const MOB_DIFFICULTY_PROFILES = CFG.MOB_DIFFICULTY_PROFILES;
  function mobDifficultyForStage(stage) {
    return CFG.resolveMobDifficultyProfile(stage);
  }
  let STAGE = window.CONTENT.getStage("night-town");
  if (typeof window !== "undefined") {
    window.__ACTIVE_STAGE = STAGE.id;
    if (typeof window.STAGE_ART_RESOLVER !== "undefined" && typeof window.STAGE_ART_RESOLVER.setActiveStage === "function") {
      window.STAGE_ART_RESOLVER.setActiveStage(STAGE.id);
    }
  }
  let MOB_DIFFICULTY = mobDifficultyForStage(STAGE);
  // 唯一 Normal 判斷：直接使用 config.js 已解析的關卡難度檔，避免各功能自行猜模式。
  const isRainPortNormalMode = () => STAGE.id === "rain-port" && MOB_DIFFICULTY === CFG.MOB_DIFFICULTY_PROFILES.rainPortNormal;
  const isNightTownNormalMode = () => STAGE.id === "night-town" && MOB_DIFFICULTY === CFG.MOB_DIFFICULTY_PROFILES.normal;
  let STAGE_PACING = STAGE.pacing || {};
  let STAGE_VISUAL = STAGE.visual || {};
  let STAGE_ENEMY = STAGE.enemy || {};
  let START = STAGE.start || { x: 1350, y: 900 };
  let DAWN = STAGE_PACING.runSeconds || CFG.RUN_SECONDS;
  let GOAL_DELIVERIES = Number.isFinite(STAGE_PACING.goalDeliveries) ? STAGE_PACING.goalDeliveries : CFG.GOAL_DELIVERIES;
  let BOSS_TIMES = STAGE_PACING.bossTimes || CFG.BOSS_TIMES;
  let SURGE_FIRST = (STAGE_PACING.surgeFirst || CFG.SURGE_FIRST) * MOB_DIFFICULTY.surgePacingScale;
  let SURGE_INTERVAL = (STAGE_PACING.surgeInterval || CFG.SURGE_INTERVAL) * MOB_DIFFICULTY.surgePacingScale;
  let XP_NEED_SCALE = (STAGE_PACING.xpNeedScale || 1) * MOB_DIFFICULTY.xpNeedScale;
  let SPAWN_INTERVAL_SCALE = STAGE_PACING.spawnIntervalScale || 1;
  let SPAWN_COUNT_BONUS = STAGE_PACING.spawnCountBonus || 0;
  const cv = document.getElementById("game");

  // 初始化高畫質渲染引擎
  RENDERER.init(cv);
  let ctx = RENDERER.getCtx();
  const HAPTICS = window.HAPTICS || { dash(){}, damage(){}, shield(){}, hit(){}, pickup(){}, deliverSuccess(){}, deliverWrong(){}, bossDefeat(){}, levelUp(){}, warning(){} };
  CONTROLS.mount();
  const controlsButton = document.getElementById("controls-open");
  const viewBounds = () => window.VIEWPORT?.bounds() || {left:0,top:0,right:W,bottom:H,width:W,height:H};
  const tiltK = () => window.VIEWPORT?.tiltScale?.() || 1;
  const worldViewBounds = () => window.VIEWPORT?.worldBounds?.() || viewBounds();
  const upright = (x,y,draw) => window.VIEWPORT.upright(ctx,x,y,draw);
  const uprightHere = (x,y) => {
    const k=tiltK();
    if(k!==1){ctx.translate(x,y);ctx.scale(1,1/k);ctx.translate(-x,-y);}
  };
  const tiltWorld = (cam,shake) => {
    const k=tiltK();
    const z=window.VIEWPORT?.worldZoom?.() || 1;
    if(z!==1){
      ctx.translate(W/2,H/2);
      ctx.scale(z,z);
      ctx.translate(-W/2,-H/2);
    }
    ctx.translate(-cam.x+shake.x,(-cam.y+shake.y)*k);
    if(k!==1)ctx.scale(1,k);
  };
  const isPortrait = () => window.innerWidth <= 900 && window.innerHeight >= window.innerWidth;
  addEventListener("resize", () => {
    RENDERER.resize?.(); joy = null;
    if (isPortrait() && state === "play") suspend();
    else wakeAudio();
  });

  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const magnetRadius = rank => 110 + clamp(rank, 0, 3) * 80;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const shuffleWithRandom = (a, random) => {
    a = [...a];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const shuffle = a => shuffleWithRandom(a,Math.random);

  // 屋列距離（已批准口徑）：沿「沿途所有真 chunk」的 houses，以 50px X 列去重、兩端不計。
  // 與 WORLD.update 的 50px X 去重同口徑，不是距離除常數；只數房屋的 X 列，不看高低排。
  // 關鍵：必須先以「房屋 x 嚴格介於兩端」過濾、再做 50px 去重。
  // 若先對整段 span 去重再回頭比對 x，端點房屋自己的 X 列會因 50px 取整而被誤算進去
  // （例如端點 191→200、1610→1600 會被算成兩列），於是 2 屋列被當成 4 屋列。
  function houseColumnsBetween(x1, x2) {
    const lo = Math.min(x1, x2), hi = Math.max(x1, x2);
    const houseXs = [];
    if (!runBounds || !WORLD_STATE) return 0;
    const cx0 = Math.floor(lo / WORLD_STATE.chunkWidth), cx1 = Math.floor(hi / WORLD_STATE.chunkWidth);
    const cy0 = Math.floor(runBounds.minY / WORLD_STATE.chunkHeight), cy1 = Math.floor(runBounds.maxY / WORLD_STATE.chunkHeight);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cy = cy0; cy <= cy1; cy++) {
        const chunk = WORLD_STATE.getChunk(cx, cy);
        if (!chunk || !chunk.houses) continue;
        for (const h of chunk.houses) houseXs.push(h.x);
      }
    }
    // Stage/chunk cache traversal stays in game.js; only interior filtering
    // and 50px quantization/deduplication are delegated to the pure helper.
    return window.GAME_GEOMETRY.countInteriorHouseColumns(houseXs, lo, hi);
  }

  // Rain-port uses one Y row and only five *visible* X chunks. For long
  // deliveries sample the deterministic nearby chunks, even if not rendered.
  // Order endpoints stay pinned by syncWorld() after an order is accepted.
  function portHousesNear(...centers) {
    if (STAGE.id !== "rain-port" || !WORLD_STATE) return houses;
    const found = new Map();
    const width = WORLD_STATE.chunkWidth;
    for (const center of centers) {
      if (!Number.isFinite(center)) continue;
      for (let cx = Math.floor((center - 3600) / width);
           cx <= Math.floor((center + 3600) / width); cx++) {
        for (const h of WORLD_STATE.getChunk(cx, 0).houses) {
          if (Math.abs(h.x - center) <= 3600) found.set(h.id, h);
        }
      }
    }
    return [...found.values()];
  }

  // Choose an entire legal route before committing either endpoint.
  const portRecentHouses = [];
  function rememberPortHouse(h) {
    portRecentHouses.push(h.id);
    if (portRecentHouses.length > 8) portRecentHouses.shift();
  }
  function pickPortRecent(items, house) {
    if (!items.length) return null;
    const weights = items.map(item => 1 / (1 + portRecentHouses.filter(id => id === house(item).id).length * 3));
    let draw = Math.random() * weights.reduce((a,b) => a+b,0);
    for (let i=0;i<items.length;i++) {
      draw -= weights[i];
      if (draw < 0) return items[i];
    }
    return items.at(-1);
  }
  function choosePortRoute(word,openHouses,player) {
    const rules=window.GAME_DELIVERY_RULES;
    const candidates=rules.portPickupPool(openHouses,player).map(from=>({
      from,...rules.portDestinationPools(portHousesNear(from.x),from,player)
    })).filter(r=>r.pool.length);
    const matching=candidates.filter(r=>r.from.word?.jp===word?.jp);
    const chosen=pickPortRecent(matching.length?matching:candidates,r=>r.from);
    if(!chosen)return null;
    const near=Math.random()<.15;
    const pool=near&&chosen.near.length?chosen.near:chosen.far.length?chosen.far:chosen.pool;
    return {from:chosen.from,to:pickPortRecent(pool,h=>h)};
  }
  // Revalidate uncollected orders after delivery, preserving the word,
  // timer and any held/interactive order. No far-distance fallback.
  function refreshPortPickups() {
    if (STAGE.id !== "rain-port") return;
    const heldFrom = new Set();
    if (job?.from?.id != null) heldFrom.add(job.from.id);
    if (inter?.from?.id != null) heldFrom.add(inter.from.id);
    // Reserve every pending pickup BEFORE any reroll. Keep counts so releasing
    // one order never makes another order's original house appear available.
    const reserved = new Map();
    const reserve = id => {
      if (id != null) reserved.set(id, (reserved.get(id) || 0) + 1);
    };
    const release = id => {
      if (id == null) return;
      const remaining = (reserved.get(id) || 0) - 1;
      if (remaining > 0) reserved.set(id, remaining);
      else reserved.delete(id);
    };
    for (const o of orders) reserve(o?.from?.id);
    for (const id of heldFrom) reserve(id);
    for (const o of orders) {
      if (!o?.from || !o.to) continue;
      const oldId=o.from.id;
      if(heldFrom.has(oldId))continue;
      const duplicate=(reserved.get(oldId)||0)>1;
      if(!duplicate && window.GAME_DELIVERY_RULES.portRouteValid(o.from,o.to,P))continue;
      release(oldId);
      const route=choosePortRoute(o.word,portHousesNear(P.x).filter(h=>!(reserved.get(h.id)>0)),P);
      if(route){o.from=route.from;o.to=route.to;}
      // If every nearby pickup is reserved, retain the existing order
      // rather than lose a word or silently rewrite its timer.
      reserve(o.from.id);
    }
  }

  // ---------- Stage / Word Pack / Chunk 世界 ----------
  const worldSpacingScaleY = () => window.VIEWPORT?.spacingScaleY?.() || 1;
  let WORLD_STATE = window.WORLD.createStageWorld(STAGE, window.CONTENT,
    {spacingScaleY:worldSpacingScaleY()});
  const houses = [], solids = [], LAMPS = [], activeChunks = [];
  // rain-port 戰鬥帶共享引用：syncWorld 賦值，blocked/spawnPosition/camera 直接讀取
  let runBounds = null;
  const ALL = window.CONTENT.getStageWords(STAGE);
  const MIS_SPEED = 200;
  function codexWords() {
    const seen = new Set(), words = [];
    for (const stage of Object.values(window.CONTENT.STAGES || {})) {
      if (!stage.implemented || !window.OVERWORLD.isStageAvailable(stage) || !STORE.isStageUnlocked(stage.id)) continue;
      for (const word of window.CONTENT.getStageWords(stage)) {
        if (seen.has(word.jp)) continue;
        seen.add(word.jp);
        words.push(word);
      }
    }
    return words;
  }
  function impactFor(e,hit,prior,p,spent) {
  if(prior || !hit || e.type!=='boss' || !e.officialWaveBoss || e.clone || e.isClone || e.isSummon || e.summon ||
     p.knockQueue?.length || p.inv>0) return;
  const basic=hit.kind==='generic-basic', boar=e.trialBoss?.id==='bamboo-boar';
  // Only the explicit single-hit basic is shared. Other bosses are tested separately.
  const h=e.hazard;
  if(!basic && (!boar || !h || spent.has(h) || !h.kitC || hit.kind!==h.kind)) return;
  const spec=basic ? [46,.16,10] : h.r4 ? [168,.32,36] : h.kind==='bambooShoots' ? [82,.22,18] : null;
  if(!spec) return;
  const a=Math.atan2(p.y-e.y,p.x-e.x);
  const {dx,dy}=h?.r4 && h.impact || {dx:Math.cos(a),dy:Math.sin(a)};
  return {dx,dy,remaining:spec[0],duration:spec[1],lift:spec[2],stopAtWall:true};
}
  const spentR4=new WeakSet();
  const blocked = (x, y, r = 18, fromX = x, fromY = y) => {
    // The bamboo escape check also sweeps axis-aligned segments of this same player disk.
    const left = Math.min(x, fromX), right = Math.max(x, fromX);
    const top = Math.min(y, fromY), bottom = Math.max(y, fromY);
    // rain-port：直接用 runBounds 做半徑判 Y，涵蓋任意 X（真無限 X）
    if (runBounds) {
      if (top - r < runBounds.minY || bottom + r > runBounds.maxY) return true;
      if (left - r < runBounds.minX || right + r > runBounds.maxX) return true;
    }
    for (const s of solids) {
      const dx = Math.max(s.x0 - right, left - s.x1, 0);
      if (dx >= r) continue;
      const dy = Math.max(s.y0 - bottom, top - s.y1, 0);
      if (dy < r && Math.hypot(dx, dy) < r) return true;
    }
    return false;
  };
  // 擊退用逐幀位移，保留碰撞而不是在施放當幀直接跳到終點。
  const KNOCK_SPEED = 520;
  function knockback(e, distance, origin = null) {
    if (e.type === "boss" || e.hp <= 0 || !distance) return;
    const from = origin || P;
    const length = dist(from, e) || 1;
    const sign = Math.sign(distance);
    (e.knockQueue ||= []).push({
      dx: (e.x - from.x) / length * sign,
      dy: (e.y - from.y) / length * sign,
      remaining: Math.abs(distance)
    });
    // 不允許多次快速觸發留下無限長的擊退佇列。
    if (e.knockQueue.length > 3) e.knockQueue.shift();
  }
  function moveKnockback(e, dt) {
    const q = e.knockQueue;
    if (!q?.length) return false;
    const k = q[0];
    let distance = Math.min(k.remaining, KNOCK_SPEED * dt);
    if (k.duration) {
      k.age = Math.min(k.duration, k.age + dt);
      const remainingAfter = k.initial * (1 - k.age / k.duration)**2;
      distance = Math.max(0, k.remaining - remainingAfter);
    }
    const steps = Math.max(1, Math.ceil(distance / 8));
    const player = e === P;
    const radius = player ? 18 : 16;
    const startX = e.x, startY = e.y;
    for (let i = 0; i < steps; i++) {
      const dx = k.dx * distance / steps, dy = k.dy * distance / steps;
      if (k.stopAtWall) {
        if (blocked(e.x+dx,e.y+dy,radius,e.x,e.y) ||
            (player && bambooPlayerWallBlocked(e.x+dx, e.y+dy, radius))) {
          q.shift();
          return true;
        }
        e.x += dx;
        e.y += dy;
        continue;
      }
      // 分軸、分段碰撞：牆壁會擋住推力，不會穿過建築。
      if (!blocked(e.x+dx,e.y,radius,player ? e.x : e.x+dx,e.y) &&
          !(player && bambooPlayerWallBlocked(e.x+dx, e.y, radius))) e.x += dx;
      if (!blocked(e.x,e.y+dy,radius,e.x,player ? e.y : e.y+dy) &&
          !(player && bambooPlayerWallBlocked(e.x, e.y+dy, radius))) e.y += dy;
    }
    k.remaining -= distance;
    if (k.remaining <= 0.001 || player && dt > 0 && e.x===startX && e.y===startY) q.shift();
    return true;
  }
  // S4 candidate prison walls are solid for the courier's own movement
  // (walk, dash and knockback share this check with the exit-proof
  // geometry in BOSS_MECHANICS.wallBlocked).
  function bambooPlayerWallBlocked(x, y, r = 18) {
    const mech = window.BOSS_MECHANICS;
    if (!mech?.wallBlocked) return false;
    return enemies.some(e => (e.hp || 0) > 0 && mech.wallBlocked(e, x, y, r) === true);
  }
  const ansPos = h => window.WORLD.answerPositions(h);
  // Delivery reading is bounded by the same ellipse as the visible blue barrier.
  // Ground coordinates already go through tiltWorld(), so compensate its Y
  // compression exactly once here. Do not compare against the house sprite origin.
  function deliveryBarrierContains(point, house, padding = 0) {
    if (!point || !house) return false;
    return window.GAME_GEOMETRY.deliveryBarrierContains(point, house, tiltK(), padding);
  }

  function deliveryExitPath(enemy, house, radius) {
    const cx = house.x, cy = house.y + 70, rx = 245, ry = 165 / tiltK();
    const edge = 1 + (radius + 4) / Math.min(rx, ry);
    const inside = (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= edge ** 2;
    if (!inside(enemy.x, enemy.y) || blocked(enemy.x, enemy.y, radius)) return null;

    const angle = Math.atan2((enemy.y - cy) / ry, (enemy.x - cx) / rx);
    const scale = edge + 2 / Math.min(rx, ry);
    for (let turn = 0; turn < 24; turn++) {
      const a = angle + Math.ceil(turn / 2) * (turn % 2 ? 1 : -1) * Math.PI / 12;
      const x = cx + Math.cos(a) * rx * scale, y = cy + Math.sin(a) * ry * scale;
      if (blocked(x, y, radius)) continue;
      if (!blocked(x, y, radius, enemy.x, enemy.y)) return [{ x, y }];
      // The swept box is conservative on diagonals. Short segments let a
      // straight exit pass close to the same obstacles as ordinary movement.
      const count = Math.ceil(Math.hypot(x - enemy.x, y - enemy.y) / 8);
      const dx = (x - enemy.x) / count, dy = (y - enemy.y) / count;
      const path = [];
      for (let i = 0; i < count; i++) {
        const fromX = enemy.x + dx * i, fromY = enemy.y + dy * i;
        const nextX = fromX + dx, nextY = fromY + dy;
        if (blocked(nextX, nextY, radius, fromX, fromY)) break;
        path.push({ x: nextX, y: nextY });
      }
      if (path.length === count) return path;
    }

    // Follow connected floor around a building if no tested ray is clear.
    const step = 16, directions = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const points = [{ x: enemy.x, y: enemy.y, col: 0, row: 0, parent: null }];
    const visited = new Set(["0,0"]);
    for (let i = 0; i < points.length && i < 2048; ++i) {
      const point = points[i];
      if (!inside(point.x, point.y)) {
        const path = [];
        for (let p = point; p.parent; p = p.parent) path.push({ x: p.x, y: p.y });
        return path.reverse();
      }
      for (const [dx, dy] of directions) {
        const col = point.col + dx, row = point.row + dy, key = col + "," + row;
        if (visited.has(key)) continue;
        const x = enemy.x + col * step, y = enemy.y + row * step;
        if (blocked(x, y, radius, point.x, point.y)) continue;
        visited.add(key);
        points.push({ x, y, col, row, parent: point });
      }
    }
    return null;
  }

  function repelDeliveryMobs(reading, dt) {
    if (!reading.repulsion) {
      reading.repulsion = [];
      for (const enemy of enemies) {
        if (enemy.type === "boss" || enemy.oniSpectator || enemy.hp <= 0 || enemy.dying || enemy.vanish || enemy.done) continue;
        const radius = Math.max(16, enemy.r || 0);
        const path = deliveryExitPath(enemy, reading.to, radius);
        if (!path?.length) continue;
        const length = path.reduce((sum, point, i) => sum + dist(point, path[i - 1] || enemy), 0);
        reading.repulsion.push({ enemy, radius, path, length, age: 0, index: 0 });
      }
    }
    if (!reading.repulsion.length) return;
    const duration = .42;
    reading.repulsion = reading.repulsion.filter(push => {
      const { enemy, radius, path, length } = push;
      if (enemy.hp <= 0 || enemy.dying || enemy.vanish || enemy.done) return false;
      const before = 1 - push.age / duration;
      push.age = Math.min(duration, push.age + dt);
      const after = 1 - push.age / duration;
      let travel = length * (before ** 2 - after ** 2);
      while (push.index < path.length && travel > 0) {
        const point = path[push.index], distance = dist(enemy, point);
        const fraction = distance > travel ? travel / distance : 1;
        const x = enemy.x + (point.x - enemy.x) * fraction, y = enemy.y + (point.y - enemy.y) * fraction;
        if (blocked(x, y, radius, enemy.x, enemy.y)) return false;
        enemy.x = x;
        enemy.y = y;
        if (fraction === 1) push.index++;
        travel -= distance;
      }
      return push.age < duration && push.index < path.length;
    });
  }

  // 書法字體由 index.html 本地 Yuji Syuku 子集提供；Noto Sans JP
  // 仍是跨平台缺字備援，並讓所有答案假名使用同一字型。
  const sceneAnswerFont = size => UI.floorAnswerFont ? UI.floorAnswerFont(size) : UI.answerFont(size, "400");
  const getWordDistrictWords = word => window.CONTENT.getSiblingWords(word);
  const previousAnswerPairs = new Map();
  function answerChoices(word) {
    const answers = window.GAME_QUIZ_LOGIC.answerChoices(word, {
      districtWords: getWordDistrictWords(word),
      allWords: ALL,
      extraWords: window.CONTENT.getAnswerCandidates?.() || window.CONTENT.getAllWords(),
      shuffle,
      previous: previousAnswerPairs.get(word.jp),
      avoidConsecutiveRepeat: window.DEV_MODE?.isBatchECandidate?.(window.location) === true
    });
    previousAnswerPairs.set(word.jp,answers.filter(choice=>choice!==word).map(choice=>choice.jp));
    return answers;
  }

  // ---------- 遊戲狀態 ----------
  const P = { x: START.x, y: START.y, inv: 0, faceAng: 0, faceX: 1 };
  const b = { dmg: 1.2, rate: 0, mag: 0, dash: 0, shield: 0, shieldPicks: 0, spd: 0 };
  // Repeatable, run-local growth, separate from ordinary passive ranks.
  const lateStats = { dmg:0, spd:0, mag:0, reach:0, rate:0, crit:0, oil_max:0 };
  let latePicks = Object.create(null);
  function resetLateStats() {
    for (const key of Object.keys(lateStats)) lateStats[key] = 0;
    latePicks = Object.create(null);
  }
  const keys = new Set(), heldCodes = new Set();
  let state = "menu";
  const artPending = () => state === 'overworld' ? window.MAP_ART_READY === false
    : ['play','pause','levelup'].includes(state) &&
      (window.ART_READY === false ||
        (STAGE.id === "rain-port" && window.isS2ArtProdEnabled?.() === true
          && window.S2_ART_PROD_CACHE?.finished !== true) ||
        stageLabArtFor(STAGE.id)?.pending?.());
  let quitConfirm = false;
  let menuFocus = 0, menuFocusState = "menu", gpMenuDir = "", pausePage = "main";
  let levelupFocus = 0, gpLevelupDir = "";
  let levelupTouchPreview = -1;
  let levelupRerollHover = false;
  let gpFusionDir = 0;
  let charmSwapIndex = 0, gpCharmDir = 0;
  let pendingMenuActivation = null;
  let quitTarget = "home";
  function activateWithFeedback(id) {
    if (pendingMenuActivation || ((state === "won" || state === "lost") && endCooldown > 0)) return;
    // "world" from an active paused run opens a confirmation dialog first.
    // Do not pre-play MAP_BGM until the user has really confirmed leaving.
    if (id === 'start' || (id === 'world' && state !== 'pause'))
      AUDIO.prepareMusic?.('overworld');
    else if (id === 'restart') AUDIO.prepareMusic?.('play');
    UI.pressButton?.(id);
    pendingMenuActivation = { id, state, quitConfirm, remaining: 0.12 };
  }
  function syncMenuFocus() {
    if (menuFocusState !== state) { menuFocus = 0; menuFocusState = state; }
  }
  function menuButtons() {
    syncMenuFocus();
    if (quitConfirm) return UI.EXIT_BTNS;
    if (state === "menu") return UI.MENU_BTNS;
    if (state === "pause") return UI.pauseButtons(pausePage);
    if (state === "won") {
      const btns = typeof UI.endScreenButtons === "function" ? UI.endScreenButtons(state) : null;
      if (Array.isArray(btns) && btns.length) return btns;
      const worldBtn = UI.END_BTNS ? UI.END_BTNS.find(b => b.id === "world") : null;
      return worldBtn ? [worldBtn] : [];
    }
    if (state === "lost") {
      const base = (typeof UI.endScreenButtons === "function" ? UI.endScreenButtons(state) : null) || UI.END_BTNS || [];
      const review = typeof UI.reviewButtons === "function" ? UI.reviewButtons(misses).slice(0, 3) : [];
      return review.length ? [...base, ...review] : base;
    }
    return null;
  }
  function moveMenu(delta) {
    if (pendingMenuActivation) return;
    UI.setButtonHover?.(null);
    const buttons = menuButtons();
    if (!buttons || !buttons.length) return;
    menuFocus = (menuFocus + delta + buttons.length) % buttons.length;
  }
  function returnHome() {
    cancelDelivery();
    finisherRemaining = 0; finisherDeathCuePending = false;
    window.loadCoverArt?.();
    RENDERER.releaseWorldBackings?.();
    releaseStageLabArt(STAGE.id);
    AUDIO.leaveStageAudio?.();
    inkTrail.reset(); sealNail.reset(); shikigami?.reset(); expansionSkills?.reset();
    bossCastStagger = { lastTelegraphAt: -99, lastActiveAt: -99 };
    mudZones = [];
    bossBanners = [];
    expansionLabRound = expansionLabRandom = null;
    discardBattleObjects();
    resetLateStats();
    if (window.STAGE_ROUTE_LAYOUTS?.[STAGE.id]) {
      enemies = [];
      enemyBullets = [];
    }
    pendingMenuActivation = null;
    pendingDepart = false;
    AUDIO.dropPrepared?.();
    UI.setButtonHover?.(null);
    quitConfirm = false;
    keys.clear(); heldCodes.clear(); joy = null; gpMove = { x: 0, y: 0 };
    state = "menu"; menuFocus = 0; menuFocusState = state;
    window.dispatchEvent(new Event('gamepause'));
  }
  function activateMenu(id) {
    if ((state === "won" || state === "lost") && endCooldown > 0) return;
    if (state === "won" || state === "lost") {
      const allowed = menuButtons() || [];
      if (!allowed.some(b => b && b.id === id)) return;
    }
    if (id === "start") enterOverworld();
    else if (id === "restart") start();
    else if (id === "roam") beginVictoryRoam();
    else if (id === "world" && state === "pause") { quitConfirm = true; quitTarget = "world"; menuFocus = 0; }
    else if (id === "world") enterOverworld(false);
    else if (id === "resume") togglePause();
    else if (id === "settings" || id === "pause-back") {
      pausePage = id === "settings" ? "settings" : "main";
      menuFocus = 0;
    }
    else if (id === "mute") AUDIO.toggleMute();
    else if (id === "controls") controlsButton.click();
    else if (id === "tutorial") showTutorial('pickup', true);
    else if (id === "exit-cancel") {
      // Discard a stale preloaded map track if this menu was entered after a
      // prepared transition. Keep the current level/Boss BGM running.
      AUDIO.dropPrepared?.();
      quitConfirm = false; quitTarget = "home"; menuFocus = 0;
    }
    else if (id === "exit-confirm") {
      const toWorld = quitTarget === "world";
      quitTarget = "home";
      returnHome();
      if (toWorld) enterOverworld(false);
    }
    else if (id === "menu") {
      if (state === "pause") { quitConfirm = true; quitTarget = "home"; menuFocus = 0; }
      else returnHome();
    }
    else if (id === "cards" || id === "codex" || id === "build") openCodex(id === "codex" ? "words" : id);
    else if (typeof id === "string" && id.startsWith("review-")) {
      const button = (menuButtons() || []).find(item => item.id === id);
      if (button?.word?.jp) AUDIO.speak(button.word.jp);
    }
  }
  const lanExportStorageKey = window.DEV_MODE?.isV06LanExport?.(window.location)
    ? window.DEV_MODE.sessionKey(window.location) : null;
  const bambooLanStorageKey = window.DEV_MODE?.isBambooLanHd?.(window.location)
    ? window.DEV_MODE.sessionKey(window.location) : null;
  const hd2dLanDevStorageKey = window.DEV_MODE?.isHd2dLanDev?.(window.location)
    ? window.DEV_MODE.sessionKey(window.location) : null;
  const hdAutoplayStorageKey = window.DEV_MODE?.isHdAutoplay?.(window.location)
    ? window.DEV_MODE.sessionKey(window.location) : null;
  const OVERWORLD_LAST_KEY = lanExportStorageKey ? lanExportStorageKey + ":overworld.lastNode"
    : hdAutoplayStorageKey ? hdAutoplayStorageKey + ":overworld.lastNode"
    : bambooLanStorageKey ? bambooLanStorageKey + ":overworld.lastNode"
    : hd2dLanDevStorageKey ? hd2dLanDevStorageKey + ":overworld.lastNode"
    : window.DEV_MODE?.isDevMode?.(window.location)
    ? ((window.DEV_MODE.hd2dLabVersion?.(window.location)==='v07' || window.DEV_MODE.hd2dLabVersion?.(window.location)==='v08') ? window.DEV_MODE.sessionKey(window.location) : window.DEV_MODE.DEV_KEY) + ":overworld.lastNode" : "yokai.overworld.lastNode";
  function loadOverworldNode() {
    try { return localStorage.getItem(OVERWORLD_LAST_KEY) || "gate"; } catch (_) { return "gate"; }
  }
  function saveOverworldNode() {
    try { if (overworld?.currentId) localStorage.setItem(OVERWORLD_LAST_KEY, overworld.currentId); } catch (_) {}
  }
  let overworld = window.OVERWORLD.createState("gate");
  let overworldExitArmT = 0;
  let pendingDepart = false;
  let overworldNoticeT = 0;
  let gpOverworldDir = "";
  let elapsed = 0, animElapsed = 0, warnDawnT = 0, oil = 100, maxOil = 100, level = 1, xp = 0, score = 0, delivered = 0, failed = 0, runCoins = 0;
  const metaGauge = window.DEV_META?.createGauge();
  let metaPanel;
  function metaCue(event, fallback) {
    if (metaGauge && typeof AUDIO.playExpansionCue === "function") {
      AUDIO.playExpansionCue({key:"meta:"+event,path:"art/dev-runtime/audio/sfx/meta/"+event+".mp3",
        volume:.55,priority:"P0"}, fallback);
    } else fallback?.();
  }
  function earnMetaCharge(points) {
    if (!metaGauge || metaGauge.amount >= 100) return;
    metaGauge.earn(points);
    if (metaGauge.amount >= 100) metaCue("ready");
  }
  function canCastMeta() {
    return state === "play" && !bambooParryLocked() && !bambooSealed() && !tutorial && !isPortrait() && !document.hidden && !artPending()
      && !CONTROLS.isOpen() && !job?.reading && !bossQ?.reading && bossCurseRemaining <= 0;
  }
  function castMeta() {
    if (!metaGauge || !canCastMeta()) return false;
    return metaGauge.cast(id => {
      if (id === "lamp") {
        if (oil >= maxOil) return false;
        const restored = Math.min(maxOil - oil, 30);
        oil += restored;
        say(`續燈印 · 燈油 +${Math.round(restored)}`, P.x, P.y - 64, "#ffe2a2");
        metaCue("cast",()=>AUDIO.pickup?.());
      } else {
        const targets = enemies.filter(e => e.hp > 0 && e.type !== "mis" && !e.dying && !e.shield
          && !e.invulnerable && !e.untargetable && !e.done && !e.vanish && !(e.revealT > 0)
          && Math.hypot(e.x - P.x, e.y - P.y) <= 180);
        if (!targets.length) return false;
        for (const enemy of targets) hurt(enemy, enemy.type === "boss" ? 40 : 80, false, false, "expansion_burst", "", true);
        say("秘傳奧義・破曉斬", P.x, P.y - 64, "#ffe2a2");
        metaCue("cast",()=>AUDIO.impact?.("heavy"));
      }
      return true;
    });
  }
  let lastSakuraDelivery = null;
  let lastLateDelivery = null;
  const listening = window.DELIVERY_LISTENING;
  let listeningLabStorage = null, listeningLab = null;
  let orders = [], job = null, enemies = [], enemyBullets = [], gems = [], texts = [], rings = [], misses = [];
  let deliveryEventSeq = 0;
  // 變異是稀有可選的強化，而非每次升級強塞的選項。
  let lastMutationOfferLevel = -100;
  const GEM_LIMIT = 512, GEM_DISTANCE = 2400;
  function dropGem(x, y, v) {
    if (autoPlay) autoPlay.gems.droppedXP += v;
    if (gems.length < GEM_LIMIT) { gems.push({x,y,v}); return; }
    // 滿池合併到最近一顆，保留經驗總量；只在擊殺時掃描，非每幀搜尋。
    let nearest = gems[0], best = Infinity;
    for (const g of gems) {
      const d = (g.x-x)**2 + (g.y-y)**2;
      if (d < best) { best = d; nearest = g; }
    }
    if (dist(P,nearest) > GEM_DISTANCE) {
      if (autoPlay) autoPlay.gems.expiredXP += nearest.v;
      Object.assign(nearest,{x,y,v,done:false});
    }
    else nearest.v += v;
  }
  // rerolls 是每局可重抽升級選項的次數。
  let rerolls = 2, titleCardT = 0;
  // 畫面切換不再硬切：新畫面從黑幕淡入。
  const FADE_TIME = 0.45;
  let lastScreen = "menu", fadeT = 0, runSummary = null;
  let learningStart = {};
  let seals = 0, sealsEarned = 0, sealsSpent = 0, study = null;
  let recallIndependent = 0, recallAssisted = 0;
  const recallSources = { delivery: { independent: 0, assisted: 0 }, boss: { independent: 0, assisted: 0 } };
  const READ_DWELL = 0.65;
  function learningSummary() {
    return window.GAME_RUN_SUMMARY.learningSummary(
      STORE.data.m, learningStart, recallIndependent, recallAssisted, recallSources
    );
  }
  function noteSuccess(kind, assisted) {
    if (assisted) { recallAssisted++; recallSources[kind].assisted++; }
    else { recallIndependent++; recallSources[kind].independent++; }
  }
  function grantSeal() {
    // Retire delivery-for-seal. Retain counters/data for fusion-only future.
  }
  function awakeningState() {
    return window.GAME_RUN_SUMMARY.awakeningState(
      CFG, seals, sealsEarned, sealsSpent, delivered, WL
    );
  }
  function rememberWord(jp, assisted) {
    if (assisted) STORE.recAssisted(jp);
    else if (typeof STORE.recRecall === "function") STORE.recRecall(jp, elapsed * 1000);
    else STORE.rec(jp, true);
  }
  function bossBlueprint(index) {
    return window.GAME_COMBAT_MATH.bossBlueprint(index, CFG.BOSS_HP_BASE, CFG.BOSS_OIL_REWARD, STAGE);
  }
  function rollCrit(base, step, critLvl = b.crit, random = expansionLabRound?.critRandom || Math.random) {
    // The single RNG call remains here, after calculating the exact chance.
    const chance = window.GAME_COMBAT_MATH.critChance(base, step, critLvl, b.crit);
    const isCrit = random() < chance;
    return { isCrit, mult: isCrit ? 1.8 : 1 };
  }
  const wMax = { katana: 0.72, barrier: 3, needle: 1, boom: 2, thunder: 2.6, fire: 1.1, ink_trail: .95, seal_nail:5.3, fusion_inkblade: 1.8, fusion_foxiai: 1.6, fusion_exorcistblade: 1.7, fusion_foxfirebarrier: 2.5, fusion_exorcistseal: 2.0, fusion_thundercircle: 2.2, fusion_slashwheel: 2.0, fusion_foxthunderlantern: 2.4, fusion_flamefestival: 2.2, fusion_thundertalisman: 2.4 };
  let orderT = 0, spawnT = 0, atkT = 0, dashT = 0, dashCd = 0, hintT = 0, nameT = 0, endCooldown = 0, lanternHitT = 0, lanternHitStrength = 0, lanternHitDuration = 0;
  let playerAttackPoseT = 0, playerHurtPoseT = 0; // 視覺專用計時，不影響武器冷卻／碰撞
  let dashDir = { x: 1, y: 0 };
  let choices = [], levelupCooldown = 0, joy = null, touch = window.matchMedia?.("(pointer: coarse)")?.matches || false, inter = null, cargo = { x: 0, y: 0 }, pTrail = [], last = performance.now();
  let simulationCarry = 0;
  // Opt-in iPad/LAN diagnostics. Never enabled in normal play, and no samples
  // persist across runs or leave the device. Open the local URL with ?perf=1.
  const perfApi = window.PORT_PERF;
  const perfResources = perfApi?.monitorResources();
  const portPerf = perfApi?.createDiagnostics({snapshot:perfSnapshot});
  const PERF_DEBUG = !!portPerf;
  let perfText = "FPS -- | p95 --ms | gap --ms";
  let perfHazardFixture=null, criticalPath=null;
  let perfGemFixture, perfSkillFixture, perfMoving = false, perfEffectStart = 0, perfRainLoad = 1;
  let perfBarrierJob = null, perfBarrierFreeze = null;
  let perfCastUntil = portPerf ? Object.create(null) : null, perfRun = 0;
  // M5-37-R3 stress state lives with the other perf vars so update-path
  // guards (level-up offer, natural spawns, boss schedule, quiz) can read
  // it before the fixture helpers defined further down.
  let perfStressActive = null, perfStressSavedWL = null, perfStressTickT = 0, perfStressTopUpAt = -1, perfPatrolOn = false;
  let perfStressInitSpawns = 0, perfStressTopUpCount = 0;
  let perfStressReady = false, perfStressRunId = -1, perfStressRoute = null, perfStressRouteIdx = 0;
  let perfSkillCasts = Object.create(null), perfSkillFxEvents = Object.create(null);
  // M5-51: frames where Canvas foreground/HUD synthesis was skipped by the
  // perf panel isolation case (0 in normal play).
  let perfForegroundSkipped = 0;
  const btnE = { x: 810, y: 420, r: 38 }, btnD = { x: 810, y: 530, r: 46 };
  const btnFusionHeld = { id: 'fusion-reopen', x: 810, y: 310, r: 36 };
  const btnPause = { x: W - 52, y: 14, w: 38, h: 52 };
  let gpPrevButtons = [], gpMove = { x: 0, y: 0 };

  let bossT = BOSS_TIMES[0], bossStage = 0, finalBossDefeated = false;
  const bossSchedule = window.GAME_COMBAT_MATH.createBossSchedule({
    stageId: STAGE.id,
    times: BOSS_TIMES,
    ...(STAGE_PACING.bossSchedule || {})
  });
  let bossCastStagger = { lastTelegraphAt: -99, lastActiveAt: -99 };
  let mudZones = [];
  let bossBanners = [];
  const oniHud = window.NIGHT_TOWN_BOSS_HUD;
  function pushBossBanner(text, color = "#ffb3ba") {
    if (!text) return;
    bossBanners = bossBanners.filter(item => item.text !== text);
    bossBanners.push({ text, color, life: 2.6, maxLife: 2.6 });
    if (bossBanners.length > 3) bossBanners.shift();
  }
  let bossLabRun = false, c3aBossLabRun = false;
  const c3aFullVersion = window.DEV_MODE?.c3aFullRunVersion?.(window.location);
  let c3aBossVersion = null;
  let c3aHalfHealthWave = -1, c3aDiagnostics = null;
  const c3aMedia = {
    "night-town": "c3a-night-stone",
    "rain-port": "c3a-port-whirlpool",
    "sakura-pass": "c3a-sakura-roots",
    "bamboo-maze": "c3a-bamboo-charge",
    "hyakki-kyoto": "c3a-kyoto-crossing",
    "snow-temple": "c3a-snow-avalanche",
    "spirit-ferry": "c3a-ferry-soulfire",
    "yomi": "c3a-yomi-blood-moon"
  };
  const c3aImages = new Map();
  const oniTest = window.DEV_MODE?.nightTownOniTest?.(window.location);
  const oniArmorTrial = window.DEV_MODE?.nightTownOniArmor?.(window.location);
  const unifiedLabEnabled = window.DEV_MODE?.isUniversalBossLab?.(window.location) === true;
  const allBossDuel = window.DEV_MODE?.isAllBossDuel?.(window.location) === true;
  const miniBossDuel = window.DEV_MODE?.isMiniBossDuel?.(window.location) === true;
  // S3-S8 boss mechanics lab gate (DEV bossMechanics=1 only; public entry
  // never sets it). Seen-cast evidence is exposed for lab/autoplay receipts.
  const bossMechanicsGate = window.DEV_MODE?.bossMechanicsEnabled?.(window.location) === true;
  // Slice 44 generic-boss basic attack: DEV-only opt-in, defaults unchanged.
  const genericBasicGate = window.DEV_MODE?.genericBasicAttack?.(window.location) === true;
  // V3-I slice11: formal student-trial route enables the same A18 contract
  // (hold/no contact damage, one strike at windup expiry, damage 10) only
  // for the nine trial bosses; all other formal bosses keep prior behaviour.
  const FORMAL_TRIAL_BASIC_IDS = new Set(["tide-crab","shipwreck-princess","bamboo-boar","ink-bamboo-witch","kyoto-crossroads-boss","snow-mountain-lion","ferry-shore-lion","yomi-grave-samurai","yomi-word-soul-core"]);
  const formalTrialBasicGate = window.DEV_MODE?.bossTrialFormalMotion?.(window.location) === true;
  const bossMechanicsSeen = new Map();
  let bossMechanicsResets = 0;
  function bossMechanicsRow(e, h) {
    const mech = window.BOSS_MECHANICS;
    if (!mech?.isCandidateHazard(h)) return null;
    const cand = h.bossMechanicsCandidate || mech.inferKey(h);
    const move = h.move || h.moveId || (cand === "sakuraTenguLab" || cand === "ferryman" ? h.kind : null);
    const key = [cand, h.kind, move || ""].join(":");
    let row = bossMechanicsSeen.get(key);
    if (!row) {
      row = {
        candidate: cand, kind: h.kind, move,
        casts: 0, contacts: 0, hits: 0, shieldBlocked: 0,
        invulnerableBlocked: 0, blockedNoDamage: 0, oilDamage: 0,
        half: !!(e.max > 0 && e.hp <= e.max * .5)
      };
      bossMechanicsSeen.set(key, row);
    }
    return row;
  }
  // stepped.hit is only a judgement contact: casts/contacts are counted
  // here, while hits/shieldBlocked/invulnerableBlocked/oilDamage are
  // resolved by bossMechanicsResolveHit after hurtPlayer actually runs.
  function bossMechanicsRecord(e, stepped) {
    if (!bossMechanicsGate || !stepped) return;
    const row = bossMechanicsRow(e, e?.hazard);
    if (!row) return;
    if (stepped.started) row.casts += 1;
    if (stepped.hit) row.contacts += 1;
  }
  function bossMechanicsResolveHit(e, h, before) {
    if (!bossMechanicsGate || !h || !before) return;
    const row = bossMechanicsRow(e, h);
    if (!row) return;
    if (before.inv > 0) row.invulnerableBlocked += 1;
    else if (b.shield < before.shield) row.shieldBlocked += 1;
    else if (oil < before.oil) { row.hits += 1; row.oilDamage += before.oil - oil; }
    else row.blockedNoDamage += 1;
  }
  // B v2 scratch overlay: read-only Boss Duel telemetry, exact allBossDuel
  // gate only (that route itself requires loopback + bossMechanics=1).
  // When gated off this stays null: no window API, no per-frame work, and
  // hurtPlayer/loseRun keep identical semantics (records are side reads).
  let duelTelemetry = null;
  const DUEL_TELEMETRY_HIT_LIMIT = 256;
  function duelTelemetryHit(resolved, detail) {
    if (!duelTelemetry) return;
    if (duelTelemetry.hits.length >= DUEL_TELEMETRY_HIT_LIMIT) {
      duelTelemetry.hits.splice(0, duelTelemetry.hits.length - DUEL_TELEMETRY_HIT_LIMIT + 1);
      duelTelemetry.dropped += 1;
    }
    duelTelemetry.hits.push({
      seq: ++duelTelemetry.seq, elapsed: Number.isFinite(elapsed) ? elapsed : null,
      resolved,
      amountRequested: Number.isFinite(detail.amount) ? detail.amount : null,
      source: typeof detail.source === "string" && detail.source ? detail.source : null,
      sourceKnown: typeof detail.source === "string" && !!detail.source,
      label: typeof detail.label === "string" && detail.label ? detail.label : null,
      oilBefore: Number.isFinite(detail.oilBefore ?? detail.oil) ? (detail.oilBefore ?? detail.oil) : null,
      oilAfter: Number.isFinite(oil) ? oil : null,
      actualOilDamage: resolved === "oil" && Number.isFinite(detail.actual) ? detail.actual : 0,
      shieldBefore: Number.isFinite(detail.shieldBefore ?? detail.shield) ? (detail.shieldBefore ?? detail.shield) : null,
      shieldAfter: Number.isFinite(b.shield) ? b.shield : null,
      invBefore: Number.isFinite(detail.invBefore ?? detail.inv) ? (detail.invBefore ?? detail.inv) : null,
      invAfter: Number.isFinite(P.inv) ? P.inv : null
    });
  }
  function duelTelemetryReset() {
    if (!duelTelemetry) return;
    duelTelemetry.hits.length = 0;
    duelTelemetry.seq = 0;
    duelTelemetry.dropped = 0;
    duelTelemetry.resets += 1;
    duelTelemetry.terminal = null;
  }
  function duelTelemetrySnapshot() {
    const num = v => Number.isFinite(v) ? v : null;
    if (!duelTelemetry) return {
      gate: false, schema: 1, known: false,
      unknown: ["BOSS_DUEL_TELEMETRY is only exposed on the exact allBossDuel route"]
    };
    let speed = null, katana = null, encounterComplete = null, schedule = null;
    try { speed = num(getEffectiveMoveSpeed()); } catch (_) { /* unknown */ }
    try { encounterComplete = !!bossEncounterComplete(); } catch (_) { /* unknown */ }
    // M4-09: exact-duel-route diagnostic only. The schedule snapshot lets
    // the lab tell "target wave defeated" apart from "whole encounter
    // complete" (all waves); formal victory still requires isComplete().
    try { schedule = bossSchedule.snapshot(); } catch (_) { /* unknown */ }
    try {
      if (WL.katana) {
        const s = resolveAttackSpec("katana", effectiveKatanaLevel(), getBuildState());
        if (s) katana = {
          reach: num(s.isAwakened ? s.maxTravel : s.reach), awakened: !!s.isAwakened,
          cooldown: num(wT.katana)
        };
      }
    } catch (_) { katana = null; }
    const nearR = 720;
    const solidsNear = solids
      .filter(s => Number.isFinite(s.x0) && Number.isFinite(s.y0) && Number.isFinite(s.x1) && Number.isFinite(s.y1) &&
        !(s.x1 < P.x - nearR || s.x0 > P.x + nearR || s.y1 < P.y - nearR || s.y0 > P.y + nearR))
      .map(s => {
        const dx = Math.max(s.x0 - P.x, 0, P.x - s.x1), dy = Math.max(s.y0 - P.y, 0, P.y - s.y1);
        return { x0: s.x0, y0: s.y0, x1: s.x1, y1: s.y1, houseId: s.houseId ?? null, d: Math.hypot(dx, dy) };
      })
      .sort((a2, b2) => a2.d - b2.d).slice(0, 32)
      .map(({ d, ...box }) => box);
    const bossHazards = enemies
      .filter(e => e.type === "boss" && (e.hp || 0) > 0 && !e.dying)
      .map(e => {
        const h = e.hazard || null;
        let candidate = null, isCandidate = false;
        try {
          candidate = h ? (h.bossMechanicsCandidate || window.BOSS_MECHANICS?.inferKey(h) || null) : null;
          isCandidate = !!h && !!window.BOSS_MECHANICS?.isCandidateHazard(h);
        } catch (_) { /* unknown */ }
        let shapes = [], shapesKnown = false, shapeSource = "unknown-no-geometry";
        if (isCandidate) {
          try {
            shapes = window.BOSS_MECHANICS.renderZones(h).map(z => ({ ...z }));
            shapesKnown = true; shapeSource = "candidate-renderZones";
          } catch (_) { /* unknown */ }
        } else if (h) {
          const fields = ["x", "y", "r", "rx", "ry", "angle", "half", "inner", "reach",
            "endX", "endY", "paintShape", "paintR", "paintRx", "paintRy", "paintCornerR",
            "type", "shape", "gapAngle", "gapHalf", "safeOffset", "safeWidth", "length"];
          const shape = {};
          for (const f of fields) if (h[f] !== undefined) shape[f] = h[f];
          if (Object.keys(shape).length) {
            shapes = [shape]; shapesKnown = true; shapeSource = "shipped-hazard-fields";
          }
        }
        return {
          title: e.title || null, index: e.bossIndex ?? null, final: !!e.final,
          hp: num(e.hp), max: num(e.max), x: num(e.x), y: num(e.y), shield: !!e.shield,
          hazard: h ? {
            kind: h.kind || null,
            phase: typeof h.phase === "string" ? h.phase : "unknown",
            candidate: isCandidate ? candidate : null,
            owner: isCandidate ? candidate : "shipped",
            move: h.move || h.moveId || h.kind || null,
            remaining: num(h.remaining ?? (Number.isFinite(h.duration - h.t) ? h.duration - h.t : null)),
            shapes, shapesKnown, shapeSource
          } : null
        };
      });
    const hits = duelTelemetry.hits.map(h2 => ({ ...h2 }));
    const byResolved = {}, bySourceOil = {};
    let oilDamageTotal = 0;
    for (const h2 of hits) {
      byResolved[h2.resolved] = (byResolved[h2.resolved] || 0) + 1;
      if (h2.actualOilDamage) {
        oilDamageTotal += h2.actualOilDamage;
        const src = h2.source || "unknown";
        bySourceOil[src] = (bySourceOil[src] || 0) + h2.actualOilDamage;
      }
    }
    return {
      gate: true, schema: 1, stage: STAGE.id, state, elapsed: num(elapsed),
      encounterComplete,
      player: {
        x: num(P.x), y: num(P.y), oil: num(oil), maxOil: num(maxOil),
        inv: num(P.inv), shield: num(b.shield), dashCd: num(dashCd), dashT: num(dashT),
        dashReady: dashCd <= 0 && state === "play", faceAng: num(P.faceAng),
        speed, weaponLevels: { ...WL }, katana
      },
      bounds: runBounds ? Object.fromEntries(Object.entries(runBounds).filter(([, v]) => Number.isFinite(v))) : null,
      boundsKnown: !!runBounds,
      solidsNear, solidsNearRadius: nearR, solidsNearCount: solidsNear.length,
      solidsTotalKnown: solids.length,
      schedule,
      bossHazards, hits,
      hitSummary: { byResolved, oilDamageTotal, bySourceOil, dropped: duelTelemetry.dropped, limit: DUEL_TELEMETRY_HIT_LIMIT },
      terminal: duelTelemetry.terminal
        ? { ...duelTelemetry.terminal, lastHit: duelTelemetry.terminal.lastHit ? { ...duelTelemetry.terminal.lastHit } : null }
        : null,
      resets: duelTelemetry.resets,
      timing: {
        now: performance.now(), elapsed: num(elapsed), fps: null, fpsKnown: false,
        fpsNote: "no FPS is exposed in the duel gate; runner samples snapshot intervals instead"
      }
    };
  }
  if (bossMechanicsGate) {
    window.BOSS_MECHANICS_LAB = Object.freeze({
      gate: true,
      seen: () => [...bossMechanicsSeen.values()].map(row => ({ ...row })),
      current: () => enemies.filter(e => window.BOSS_MECHANICS?.isCandidateHazard(e.hazard)).map(e => {
        const cand = e.hazard.bossMechanicsCandidate || window.BOSS_MECHANICS.inferKey(e.hazard);
        return {
          stage: e.stageId, candidate: cand, kind: e.hazard.kind,
          move: e.hazard.move || e.hazard.moveId || (cand === "sakuraTenguLab" || cand === "ferryman" ? e.hazard.kind : null),
          phase: e.hazard.phase,
          zones: window.BOSS_MECHANICS.renderZones(e.hazard)
        };
      }),
      resets: () => bossMechanicsResets,
      // DEV-only lab diagnostic for controlled browser checks: lets the
      // verifier walk the courier into cast range without touching gameplay.
      world: () => ({
        player: { x: P.x, y: P.y },
        ...(allBossDuel ? { stage: STAGE.id, state, elapsed, frameError, ready:!artPending(), tutorial:!!tutorial, bossStage, bossT, scheduleCandidate:bossSchedule.nextSpawnCandidate(elapsed,enemies), artReady:window.ART_READY, s2Finished:window.S2_ART_PROD_CACHE?.finished, orders: orders.length, deliveryActive: !!job,
          nonBossEnemies: enemies.filter(e=>e.type!=="boss" && e.hp>0 && !e.dying).length } : {}),
        bosses: enemies.filter(e => e.type === "boss" && (e.hp || 0) > 0 && !e.dying)
          .map(e => ({ x: e.x, y: e.y, hp: e.hp, max: e.max, index: e.bossIndex, final: !!e.final,
            ...(allBossDuel ? { title:e.title, shield:!!e.shield, hazard:e.hazard?.kind || null } : {}) }))
      })
    });
    if (allBossDuel) {
      duelTelemetry = { hits: [], seq: 0, dropped: 0, resets: 0, terminal: null };
      window.BOSS_DUEL_TELEMETRY = Object.freeze({
        gate: true,
        snapshot: duelTelemetrySnapshot,
        resets: () => duelTelemetry.resets
      });
    }
  }
  const classroom = !!window.M7 && !window.DEV_MODE?.isDevMode?.(window.location);
  let sakuraCrowdBoss=null;
  const sakuraBossTrial = window.DEV_MODE?.sakuraBossTrial?.(window.location);
  if (window.DEV_MODE?.sakuraGuardianMotion?.(window.location)) {
    import("./boss-sakura-guardian-motion.js?v=20261212-v08-guardian-motion")
      .then(() => window.SAKURA_GUARDIAN_MOTION.load()).catch(() => {});
  }
  if (window.DEV_MODE?.sakuraPrincessMotion?.(window.location)) {
    import("./boss-sakura-princess-motion.js?v=20261212-v08-princess-motion")
      .then(() => window.SAKURA_PRINCESS_MOTION.load()).catch(() => {});
  }
  if (window.DEV_MODE?.sakuraTenguMotion?.(window.location)) {
    import("./boss-sakura-tengu-motion.js?v=20261212-v08-tengu-motion")
      .then(() => window.SAKURA_TENGU_MOTION.load()).catch(() => {});
  }
  if (window.DEV_MODE?.tideCrabMotion?.(window.location) || window.DEV_MODE?.bossTrialFormalMotion?.(window.location) === true) {
    const crabMotion = import("./boss-tide-crab-motion.js?v=20261222-tide-crab-motion-8")
      .then(async () => {
        if(classroom) window.TIDE_CRAB_MOTION=window.M7.wrapCrab(window.TIDE_CRAB_MOTION);
        // Slice40: shared cropped adapter must register before load()
        // attempts the exact rainCrop opt-in; failure keeps originals.
        if (window.DEV_MODE?.rainCropMotion?.(window.location)) {
          try { await import("./boss-rain-cropped-adapter.js?v=20261215-rain-cropped-2"); } catch {}
        }
        return window.DEV_MODE?.tideCrabMotion?.(window.location) ? window.TIDE_CRAB_MOTION.load() : 0; // formal: lazy via frame()
      });
    if(classroom) window.M7.crabMotion=crabMotion;
    crabMotion.catch(()=>{});
  }
  if (window.DEV_MODE?.shipwreckPrincessMotion?.(window.location) || window.DEV_MODE?.bossTrialFormalMotion?.(window.location) === true) {
    import("./boss-shipwreck-princess-motion.js?v=20261222-shipwreck-princess-motion-6")
      .then(async () => {
        if (window.DEV_MODE?.rainCropMotion?.(window.location)) {
          try { await import("./boss-rain-cropped-adapter.js?v=20261215-rain-cropped-2"); } catch {}
        }
        return window.DEV_MODE?.shipwreckPrincessMotion?.(window.location) ? window.SHIPWRECK_PRINCESS_MOTION.load() : 0; // formal: lazy via frame()
      }).catch(() => {});
  }
  if (window.DEV_MODE?.bambooBoarMotion?.(window.location) || window.DEV_MODE?.bossTrialFormalMotion?.(window.location) === true) {
    import("./boss-bamboo-boar-motion.js?v=20261222-bamboo-boar-motion-6")
      .then(() => {
        if(classroom) window.BAMBOO_BOAR_MOTION=window.M7.wrapBoar(window.BAMBOO_BOAR_MOTION);
      })
      .then(() => (window.DEV_MODE?.bambooBoarMotion?.(window.location) ? window.BAMBOO_BOAR_MOTION.load() : 0)).catch(() => {}); // formal: lazy via frame()
  }
  if (window.DEV_MODE?.inkBambooWitchMotion?.(window.location) || window.DEV_MODE?.bossTrialFormalMotion?.(window.location) === true) {
    import("./boss-ink-bamboo-witch-motion.js?v=20261222-ink-bamboo-witch-motion-6")
      .then(() => (window.DEV_MODE?.inkBambooWitchMotion?.(window.location) ? window.INK_BAMBOO_WITCH_MOTION.load() : 0)).catch(() => {}); // formal: lazy via frame()
  }
  if (window.DEV_MODE?.kyotoCrossroadsMotion?.(window.location) || window.DEV_MODE?.bossTrialFormalMotion?.(window.location) === true) {
    import("./boss-kyoto-crossroads-motion.js?v=20261222-kyoto-crossroads-motion-5")
      .then(() => (window.DEV_MODE?.kyotoCrossroadsMotion?.(window.location) ? window.KYOTO_CROSSROADS_MOTION.load() : 0)).catch(() => {}); // formal: lazy via frame()
  }
  if (window.DEV_MODE?.snowBearMotion?.(window.location) || window.DEV_MODE?.bossTrialFormalMotion?.(window.location) === true) {
    import("./boss-snow-bear-motion.js?v=20261222-snow-bear-motion-6")
      .then(() => (window.DEV_MODE?.snowBearMotion?.(window.location) ? window.SNOW_BEAR_MOTION.load() : 0)).catch(() => {}); // formal: lazy via frame()
  }
  if (window.DEV_MODE?.ferryLionMotion?.(window.location) || window.DEV_MODE?.bossTrialFormalMotion?.(window.location) === true) {
    import("./boss-ferry-lion-motion.js?v=20261222-ferry-lion-motion-6")
      .then(() => (window.DEV_MODE?.ferryLionMotion?.(window.location) ? window.FERRY_LION_MOTION.load() : 0)).catch(() => {}); // formal: lazy via frame()
  }
  if (window.DEV_MODE?.yomiLanternMotion?.(window.location) || window.DEV_MODE?.bossTrialFormalMotion?.(window.location) === true) {
    import("./boss-yomi-grave-samurai-motion.js?v=20261222-yomi-grave-samurai-motion-6")
      .then(() => (window.DEV_MODE?.yomiLanternMotion?.(window.location) ? window.YOMI_GRAVE_SAMURAI_MOTION.load() : 0)).catch(() => {}); // formal: lazy via frame()
  }
  if (window.DEV_MODE?.yomiFinalLordMotion?.(window.location) || window.DEV_MODE?.bossTrialFormalMotion?.(window.location) === true) {
    import("./boss-yomi-word-soul-core-motion.js?v=20261222-yomi-word-soul-core-motion-6")
      .then(() => (window.DEV_MODE?.yomiFinalLordMotion?.(window.location) ? window.YOMI_WORD_SOUL_CORE_MOTION.load() : 0)).catch(() => {}); // formal: lazy via frame()
  }
  // Isolated S4 parry prototype: only the exact BR HD Boss Lab gate loads it.
  const bambooParryCtl = new Map();
  let sealArt, sealArtBroken, sealArtStages = null, sealChipArt = null;
  const sealVfx = Object.create(null);
  let sealVfxRequested = false;
  function buildBambooSealStages(img) {
    const w = 144, h = img.naturalHeight || 328;
    const mk = () => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
    const intact = mk();
    intact.getContext("2d").drawImage(img, 0, 0, w, h, 0, 0, w, h);
    const broken = mk();
    broken.getContext("2d").drawImage(img, w, 0, w, h, 0, 0, w, h);
    const drawCracks = (ctx, paths, glowColor, width) => {
      ctx.save();
      ctx.globalCompositeOperation = "source-atop";
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      if (glowColor) {
        ctx.strokeStyle = glowColor; ctx.lineWidth = width + 2.8;
        for (const pts of paths) {
          ctx.beginPath();
          pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
          ctx.stroke();
        }
      }
      ctx.strokeStyle = "#19110d"; ctx.lineWidth = width;
      for (const pts of paths) {
        ctx.beginPath();
        pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
        ctx.stroke();
      }
      ctx.restore();
    };
    const c1 = [
      [[42, 72], [58, 96], [52, 126], [70, 152]],
      [[96, 134], [82, 158], [91, 184]]
    ];
    const c2 = [
      ...c1,
      [[70, 152], [90, 178], [76, 212], [60, 240]],
      [[34, 156], [54, 172], [46, 198]],
      [[102, 76], [84, 108], [94, 134]]
    ];
    const c3 = [
      ...c2,
      [[48, 36], [66, 70], [58, 96]],
      [[76, 212], [104, 232], [96, 266]],
      [[54, 172], [74, 190], [64, 224], [42, 246]],
      [[84, 108], [62, 124], [70, 152]]
    ];
    const s1 = mk(); s1.getContext("2d").drawImage(intact, 0, 0);
    drawCracks(s1.getContext("2d"), c1, "rgba(255,198,108,0.22)", 2.0);
    const s2 = mk(); s2.getContext("2d").drawImage(intact, 0, 0);
    drawCracks(s2.getContext("2d"), c2, "rgba(255,168,78,0.42)", 2.7);
    {
      const g = s2.getContext("2d");
      g.save(); g.globalCompositeOperation = "destination-out";
      g.beginPath(); g.moveTo(106, 52); g.lineTo(126, 62); g.lineTo(114, 84); g.closePath(); g.fill();
      g.restore();
    }
    const s3 = mk(); s3.getContext("2d").drawImage(intact, 0, 0);
    drawCracks(s3.getContext("2d"), c3, "rgba(255,146,66,0.72)", 3.4);
    {
      const g = s3.getContext("2d");
      g.save(); g.globalCompositeOperation = "destination-out";
      g.beginPath(); g.moveTo(100, 44); g.lineTo(132, 58); g.lineTo(116, 92); g.lineTo(96, 72); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(20, 136); g.lineTo(42, 150); g.lineTo(30, 174); g.closePath(); g.fill();
      g.restore();
    }
    const chip = document.createElement("canvas");
    chip.width = chip.height = 32;
    const cg = chip.getContext("2d");
    cg.save();
    cg.beginPath();
    cg.moveTo(6, 12); cg.lineTo(14, 4); cg.lineTo(26, 9); cg.lineTo(24, 23); cg.lineTo(11, 27); cg.lineTo(4, 19);
    cg.closePath(); cg.clip();
    cg.drawImage(intact, 48, 224, 40, 40, 0, 0, 32, 32);
    cg.restore();
    cg.strokeStyle = "#241913"; cg.lineWidth = 2;
    cg.beginPath();
    cg.moveTo(6, 12); cg.lineTo(14, 4); cg.lineTo(26, 9); cg.lineTo(24, 23); cg.lineTo(11, 27); cg.lineTo(4, 19);
    cg.closePath(); cg.stroke();
    sealArt = intact;
    sealArtBroken = broken;
    sealArtStages = [intact, s1, s2, s3];
    sealChipArt = chip;
  }
  function loadBambooSeal() {
    if (typeof Image === "undefined") return;
    if (!sealArt) {
      const img = new Image();
      img.onload = () => buildBambooSealStages(img);
      img.src = "assets/img/stages/night-town/scenery/objects/night-town__seal-pillar.webp";
    }
    if (sealVfxRequested) return;
    sealVfxRequested = true;
    const sources = {
      bind: "assets/img/vfx/skills/spider-silk/spider-silk__bind.webp",
      wardRing: "assets/img/vfx/skills/seal-nail/seal-nail__ward-ring.webp",
      ofuda: "assets/img/vfx/ofuda_projectile.webp",
      sealBreak: "assets/img/stages/night-town/bosses/night-town-boss/vfx/night-town-boss__seal-break-painted.webp",
      burst: "assets/img/vfx/ofuda_hit_burst.webp",
      shockwave: "assets/img/vfx/skills/seal-nail/seal-nail__shockwave.webp",
      shards: "assets/img/vfx/skills/seal-nail/seal-nail__shards.webp",
      fallout: "assets/img/vfx/skills/seal-nail/seal-nail__fallout.webp",
      rockBreak: "assets/img/vfx/skills/seal-nail/seal-nail__break.webp"
    };
    for (const [key, src] of Object.entries(sources)) {
      const im = new Image();
      im.decoding = "async";
      im.onload = () => { sealVfx[key] = im; };
      im.src = src;
    }
  }
  let bambooParryCreateFn = window.BAMBOO_PARRY_LAB?.create || null;
  if (classroom) {
    window.M7.need(4, async () => {
      const m=await import('./boss-bamboo-parry.mjs?v=20270102');
      bambooParryCreateFn=m.create;
    });
  } else if (window.DEV_MODE?.isBambooBRBossLabHD2D?.(window.location) && window.DEV_MODE?.bossMechanicsEnabled?.(window.location)) {
    try {
      // Fetch (page referer passes the server BR gate), then import as a module.
      fetch("/tools/lab/m7-s4-bamboo.mjs")
        .then(r => { if (!r.ok) throw new Error("parry lab unavailable"); return r.text(); })
        .then(async text => {
          const url=URL.createObjectURL(new Blob([text], {type:"text/javascript"}));
          try { return await import(url); } finally { URL.revokeObjectURL(url); }
        })
        .then(m => { bambooParryCreateFn = m.create; window.BAMBOO_PARRY_LAB = m; })
        .catch(() => {});
    } catch { /* vm/lab hosts may preset window.BAMBOO_PARRY_LAB instead */ }
  }
  const sakuraTenguTrial = sakuraBossTrial === "c3a" || allBossDuel;
  const sakuraPrincessTrial = sakuraBossTrial === "c2" || sakuraTenguTrial;
  const isBatchBCandidate = () => window.DEV_MODE?.isBatchBCandidate?.(window.location, STAGE?.id) === true;
  const isBatchCCandidate = () => window.DEV_MODE?.isBatchCCandidate?.(window.location, STAGE?.id) === true;
  const tenguPursuit = window.SAKURA_TENGU?.pursuit;
  const harborFinalPreview = !unifiedLabEnabled && (window.DEV_MODE?.hd2dLabVersion?.(window.location)==='v07' || window.DEV_MODE?.isHd2dLanDev?.(window.location)===true);
  let unifiedLabRun = null, unifiedLabView = null;
  const bossTrials = window.DEV_BOSS_TRIALS;
  const activeTenguCombat = () => unifiedLabEnabled ? unifiedLabRun?.config.trial :
    (!bossMechanicsGate && !allBossDuel && !sakuraBossTrial ? bossTrials?.FORMAL : null);
  let devBattleLedger = null, devStatusUpdate = null;
  const draftAudit = window.DEV_MODE?.isDevMode?.(window.location) ? [] : null;
  let currentDraftAudit = null;
  const oniArmorReduction = oniArmorTrial ?? window.NIGHT_TOWN_ONI_COMBAT?.defaultPillarReduction;
  const formalPillarArmor = window.NIGHT_TOWN_ONI_COMBAT?.formalPillarArmor;
  const selectedOniReduction = () => unifiedLabRun?.config.armor ?? oniArmorTrial ??
    (formalOni ? formalPillarArmor?.intact : oniArmorReduction);
  const brokenOniReduction = () => formalOni ? formalPillarArmor?.broken : undefined;
  const harborLabFinal = boss => (!window.DEV_MODE?.isDevMode?.(window.location) || harborFinalPreview || (unifiedLabEnabled && unifiedLabRun?.config.stage === "rain-port" &&
    unifiedLabRun.config.wave === 4)) && STAGE.id === "rain-port" && boss?.stageId === "rain-port" &&
    boss.officialWaveBoss === true && boss.final && boss.bossIndex === 3;
  const oniArmorMultiplier = boss => oniDuel?.boss === boss && boss
    ? oniDuel.harbor ? (100-oniDuel.armor)/100 :
      window.NIGHT_TOWN_ONI_COMBAT.pillarArmor(boss,selectedOniReduction(),brokenOniReduction()) : 1;
  const actualOniReduction = boss => Math.round((1-oniArmorMultiplier(boss))*100);
  const legacyOni = {
    moves: window.DEV_MODE?.nightTownOniMoves?.(window.location) === true,
    combat: window.DEV_MODE?.nightTownOniCombat?.(window.location),
    r4: window.DEV_MODE?.nightTownOniR4?.(window.location),
    r41: window.DEV_MODE?.nightTownOniR41?.(window.location),
    animation: window.DEV_MODE?.nightTownOniB3?.(window.location),
    duel: window.DEV_MODE?.nightTownOniDuel?.(window.location) === true
  };
  let {moves:nightTownOniMoves,combat:oniCombatVersion,r4:oniR4,r41:oniR41,
    animation:oniB3,duel:oniDuelEnabled} = legacyOni;
  const oniR2 = window.DEV_MODE?.nightTownOniR2?.(window.location);
  const oniR3 = window.DEV_MODE?.nightTownOniR3?.(window.location);
  const oniB4 = window.DEV_MODE?.nightTownOniB4?.(window.location);
  const oniRoutes = new WeakMap();
  let oniPillarRadar = oniB4 === "all" || oniB4 === "radar";
  let oniCrowdMode = oniR4 || oniR3;
  let oniSmashEnabled = !!oniCrowdMode || !!oniR2?.smash;
  let oniBreach = oniCombatVersion === "2" && !oniSmashEnabled;
  let oniPillarEnabled = oniCombatVersion === "1" || oniCombatVersion === "2";
  let oniBreachWall = null;
  const oniFinaleEnabled = !oniSmashEnabled && window.DEV_MODE?.nightTownOniFinale?.(window.location) === true;
  const oniRetreatTime = 2.1, oniShotFadeTime = .32;
  let oniDuel = null;
  // S3 final watch: ordinary mobs spectate like S1/S2 crowd, without oni duel baggage.
  let sakuraWatchBoss = null;
  const oilDrops = [];
  const OIL_DROP_CHANCE = { field: .015, watch: .08 };
  let oilDropSeed = null;
  const ONI_OIL_CAP = 5, ONI_OIL_LIFE = 25, ONI_OIL_RADIUS = 42, ONI_OIL_HEAL = .05;
  const ONI_OIL_ART = "assets/img/stages/night-town/scenery/objects/night-town__life-oil.webp";
  // Existing raster icon for local review until the transparent prop arrives.
  const ONI_OIL_PREVIEW = "assets/img/passive-icons/hud_passive_oil_heal.webp";
  let oniOilArt;

  function loadOniOilArt() {
    if (oniOilArt || typeof Image === "undefined") return;
    oniOilArt = new Image();
    oniOilArt.decoding = "async";
    oniOilArt.onerror = () => {
      oniOilArt.onerror = null;
      oniOilArt.src = ONI_OIL_PREVIEW;
    };
    oniOilArt.src = ONI_OIL_ART;
  }

  function rollCommonOilDrop(e) {
    if (perfStressActive || expansionLabRound || e.oilDropRolled ||
        !(["ghost","runner","tank","shooter","shiome"].includes(e.type)) ||
        e.isClone || e.clone || e.isSummon || e.summon) return;
    e.oilDropRolled = true;
    if (oilDrops.length >= ONI_OIL_CAP) return;
    // Independent LCG stream: never draws from the combat/experience RNG.
    if (oilDropSeed == null)
      oilDropSeed = globalThis.crypto?.getRandomValues(new Uint32Array(1))[0] ?? (Date.now() >>> 0);
    oilDropSeed = (Math.imul(oilDropSeed,1664525)+1013904223) >>> 0;
    const chance = (oniDuel || sakuraWatchActive()) ? OIL_DROP_CHANCE.watch : OIL_DROP_CHANCE.field;
    if (oilDropSeed / 4294967296 < chance) {
      oilDrops.push({ x:e.x, y:e.y, life:ONI_OIL_LIFE });
    }
  }

  function updateOniOilDrops(dt) {
    for (let i=0; i<oilDrops.length;) {
      const drop = oilDrops[i];
      drop.life -= dt;
      if (drop.life <= 0) {
        oilDrops.splice(i,1);
      } else if (oil < maxOil && dist(P,drop) < ONI_OIL_RADIUS) {
        const amount = Math.min(maxOil-oil,maxOil*(oniDuel?.oilHealFraction ?? ONI_OIL_HEAL));
        oil += amount;
        oilDrops.splice(i,1);
        say(`續命燈油 ＋${Number(amount.toFixed(2))}`,P.x,P.y-48,"#ffdf87");
        AUDIO.oilRecover?.();
        HAPTICS.pickup?.();
      } else i++;
    }
  }

  function paintOniOilDrop(target,drop) {
    const size = 48;
    target.save();
    target.globalAlpha *= Math.min(1,drop.life*2);
    target.drawImage(oniOilArt,drop.x-size/2,drop.y-size+3,size,size);
    target.restore();
  }
  let formalOni = false, formalOniMotion;
  const formalOniMedia = new Set(["c3a-v2-oni","c3a-oni-rush","c3a-oni-spin"]);
  // M6 moved the formal oni audio under assets/; the former dev-runtime
  // copies no longer exist and 404ed every DEV cue request.
  const c3aMediaRoot = id => formalOniMedia.has(id) ? "assets" : "art/dev-runtime";
  const c3aAudioPath = (id,role) => `${c3aMediaRoot(id)}/audio/sfx/enemies/${id}/${id}__${role}.mp3`;
  const miniBossStage = stage => ["bamboo-maze","hyakki-kyoto","snow-temple","spirit-ferry","yomi"].includes(stage);
  const isMiniBossCandidate = e => miniBossDuel && allBossDuel && miniBossStage(STAGE.id) &&
    e && e.hp > 0 && !e.final && Number.isInteger(e.bossIndex) && e.bossIndex >= 0 && e.bossIndex < 3 &&
    window.BOSS_AI?.officialCandidate(e, {stageId: STAGE.id}, STAGE.id) === true;
  const oniVersionFor = e => isMiniBossCandidate(e) || formalOni && e && window.NIGHT_TOWN_ONI_COMBAT?.supports(e) ? "v2" : c3aBossVersion;
  function configureOni(stageId) {
    let legacyReview = false;
    if (window.DEV_MODE?.isDevMode(window.location)) {
      const p = new URLSearchParams(window.location.search);
      legacyReview = (p.get("c3aRun") === "1" || p.get("bossLab") === "1") &&
        ["baseline","1","v2"].includes(p.get("c3a"));
    }
    formalOni = stageId === "night-town" && !legacyReview;
    nightTownOniMoves = formalOni || legacyOni.moves;
    oniCombatVersion = formalOni ? "2" : legacyOni.combat;
    oniDuelEnabled = formalOni || legacyOni.duel;
    oniR4 = formalOni ? (oniTest === "pillar" ? {phase:2,pillarQuick:true} : {}) : legacyOni.r4;
    oniR41 = formalOni ? {refill:3} : legacyOni.r41;
    oniB3 = formalOni ? "all" : legacyOni.animation;
    oniCrowdMode = oniR4 || oniR3;
    oniSmashEnabled = !!oniCrowdMode || !!oniR2?.smash;
    oniBreach = oniCombatVersion === "2" && !oniSmashEnabled;
    oniPillarEnabled = oniCombatVersion === "1" || oniCombatVersion === "2";
    oniPillarRadar = formalOni || oniB4 === "all" || oniB4 === "radar";
    if (formalOni) {
      formalOniMotion ??= window.createNightTownBossMotion?.(true);
      window.NIGHT_TOWN_BOSS_MOTION = formalOniMotion;
      window.NIGHT_TOWN_ONI_COMBAT?.loadPillarArt(true);
    }
  }
  function c3aCue(id, role) {
    if (id && (c3aBossVersion === "1" || c3aBossVersion === "v2" || formalOni && formalOniMedia.has(id) ||
        miniBossDuel && miniBossStage(STAGE.id) && window.C3A_V2_SIGNATURE?.mediaForStage(STAGE.id).slice(0,3).includes(id))) {
      AUDIO.playOptionalCue?.(`c3a_${id}_${role}`, c3aAudioPath(id, role),
        role === "warning" ? .40 : role === "phase" ? .48 : .58);
    }
  }
  function c3aAttackMedia(h, owner) {
    if (!h || h.parryRecovery || h.parryCharge || h.kind === "oniBreach" || h.kind === "oniExhausted" || h.kind === "oniAdvance") return null;
    const version = oniVersionFor(owner);
    if (version === "v2" && h.c3aV2Art) return h.c3aV2Art;
    if (version === "v2" && owner?.officialWaveBoss && !owner.isClone && !owner.clone &&
        !owner.isSummon && !owner.summon) {
      return window.C3A_V2_SIGNATURE?.mediaForStage(STAGE.id)[owner.bossIndex] || null;
    }
    if (c3aBossVersion !== "1" && c3aBossVersion !== "v2") return null;
    const id = c3aMedia[STAGE.id];
    if (!id) return null;
    if (STAGE.id === "night-town" && h.kind === "slam" && h.nightTownBeat === 2 && !h.nightTownBeatSkipped) return id;
    if (STAGE.id === "rain-port" && h.c3aMove === "harborLock") return id;
    const stageArt = h.lanes?.[h.index]?.c3aArt ?? h.c3aArt;
    if (stageArt === id && (STAGE.id !== "sakura-pass" || h.kind === "sakuraBloom")) return id;
    return null;
  }
  function preloadC3aMedia(id) {
    if (!id || c3aImages.has(`${id}:warning`) || typeof Image !== "function") return;
    for (const role of ["warning", "impact"]) {
      const image = new Image();
      image.decoding = "async";
      image.src = `${c3aMediaRoot(id)}/img/vfx/enemies/${id}/${id}__${role}.webp`;
      c3aImages.set(`${id}:${role}`, image);
    }
    for (const role of ["warning", "impact", "phase"]) AUDIO.preloadOptionalCue?.(c3aAudioPath(id, role));
  }
  function preloadC3aStage(stageId) {
    if (c3aBossVersion === "1" || c3aBossVersion === "v2") preloadC3aMedia(c3aMedia[stageId]);
    if (c3aBossVersion === "v2") window.C3A_V2_SIGNATURE?.mediaForStage(stageId).forEach(preloadC3aMedia);
    else if (miniBossDuel && miniBossStage(stageId)) window.C3A_V2_SIGNATURE?.mediaForStage(stageId).slice(0,3).forEach(preloadC3aMedia);
    if (bossMechanicsGate) {
      const finalCuePaths = window.BOSS_MECHANICS_CUE_ROUTER?.pathsForStage(stageId);
      if (finalCuePaths) for (const role of ["warning", "impact", "phase"]) {
        if (finalCuePaths[role]) AUDIO.preloadOptionalCue?.(finalCuePaths[role]);
      }
    }
    if (!formalOni && nightTownOniMoves && stageId === "night-town") preloadOniImpactCues();
  }
  function preloadOniImpactCues() {
      for (const id of ["c3a-oni-spin","c3a-oni-rush"]) AUDIO.preloadOptionalCue?.(c3aAudioPath(id,"impact"));
  }
  // Explicit isolated DEV loadout; never grant skills or progress on public hosts.
  const skillLabRank = (() => {
    if (!window.DEV_MODE?.isDevMode?.(window.location) || window.DEV_MODE?.isFusionLab?.(window.location)) return 0;
    const rank = new URLSearchParams(window.location.search).get("skillLab");
    return rank === "1" || rank === "5" ? Number(rank) : 0;
  })();
  const expansionApi = window.GAME_SKILL_EXPANSION;
  const expansionLab = expansionApi?.lab(window);
  const standardRun = window.DEV_MODE?.usesStandardRules?.(window.location) !== false;
  const autoPlay = standardRun && window.DEV_MODE?.isDeliveryTrial?.(window.location) &&
    window.DEV_MODE.isLoopback(window.location) &&
    new URLSearchParams(window.location.search).get("autoplay") === "1" ? {} : null;
  const deliveryDiagnostics = window.DEV_MODE?.isDevMode?.(window.location)
    ? window.DEV_MODE.createDeliveryDiagnostics?.(document) : null;
  let runHighlights = null;
  let pendingPathAssist = null;
  const guidedExpansionDraft = expansionApi?.guidedDraft?.(window);
  const earlyBossStagger = window.DEV_MODE?.isDevMode?.(window.location) === true &&
    new URLSearchParams(window.location.search).get('bossStagger') === '1';
  const expansionIds = expansionApi?.catalogIds(window) || [];
  const expansionSkills = expansionIds.length ? expansionApi.create() : null;
  let expansionLabRound = null, expansionLabRandom = null;
  let officialCombatSeed = 0, officialKatanaNearRandom, officialKatanaWindRandom, officialKatanaArt;
  let publishKatanaHits;
  const wolfMeteorVersion = () => WL.shikigami === 5 ? 3.2 : 0;
  function canKnockKatanaWard(e) {
    return e.type !== "boss" && e.hp > 0 && !e.knockQueue?.length && elapsed >= (e.katanaWardKnockAfter ?? 0);
  }  function knockKatanaWard(e, origin) {
    if (!canKnockKatanaWard(e)) return;
    knockback(e, e.type === "tank" ? 18 : 32, origin);
    e.katanaWardKnockAfter = elapsed + 1.05;
  }
  function releaseKatanaKnocks(wave, releaseAll) {
    if (!wave.wardKnocks?.size) return;
    const origin = { x:wave.originX, y:wave.originY };
    for (const [enemy, along] of wave.wardKnocks) {
      if (releaseAll || wave.hits.has(enemy) || wave.traveled >= along) {
        knockKatanaWard(enemy, origin);
        wave.wardKnocks.delete(enemy);
      }
    }
  }
  const FINAL_BOSS_HINT_EVERY = 12;
  let finalBossHintT = 0;
  let victoryBossPos = null, victoryBossEnt = null, victorySeq = null;
  const FINISHER_SECONDS = 2;
  let finisherImage = null, finisherImagePath = null, finisherRemaining = 0, finisherDeathCuePending = false;
  function finisherArtPath(stageId) {
    if(stageId==="night-town")return "assets/img/stages/night-town/scenery/terrain/night-town__finisher.webp";
    if(stageId==="rain-port")return "assets/img/stages/rain-port/scenery/terrain/rain-port__finisher.webp";
    return null;
  }
  function loadFinisher(stageId) {
    finisherRemaining = 0; finisherDeathCuePending = false;
    const path=finisherArtPath(stageId);
    if (!path || typeof Image !== "function") { finisherImage = null; finisherImagePath=null; return; }
    if (finisherImagePath!==path || !finisherImage || finisherImage.complete && !finisherImage.naturalWidth) {
      finisherImage = new Image();
      finisherImagePath=path;
      finisherImage.src = path;
    }
  }
  function beginFinisher() {
    if (!(finisherImage?.complete && finisherImage.naturalWidth > 0 && finisherImage.naturalHeight > 0)) return false;
    finisherRemaining = FINISHER_SECONDS;
    finisherDeathCuePending = true;
    AUDIO.finisherCue?.();
    return true;
  }
  function stepFinisher(dt) {
    if (finisherRemaining <= 0) return false;
    if (state !== "play" && state !== "victory") {
      if (state === "pause" || state === "levelup" || state === "charmswap") return true;
      finisherRemaining = 0; finisherDeathCuePending = false; return false;
    }
    finisherRemaining = Math.max(0, finisherRemaining - dt);
    if (finisherRemaining <= 1e-6) {
      finisherRemaining = 0;
      if (finisherDeathCuePending && !(hasStage58Audio() && AUDIO.stageDefeatCue?.(true) === true)) AUDIO.finalBossDeath?.();
      finisherDeathCuePending = false;
    }
    return true;
  }
  function drawFinisher(ctx, area) {
    if (finisherRemaining <= 0 || !finisherImage?.naturalWidth) return;
    const t = FINISHER_SECONDS - finisherRemaining;
    const ease = x => 1-Math.pow(1-clamp(x,0,1),3);
    const drift=area.width*.055;
    const shift = t < .25 ? area.width+(drift-area.width)*ease(t/.25) : t > 1.75 ? -drift-(area.width-drift)*Math.pow(clamp((t-1.75)/.25,0,1),2.6) : drift*(1-2*(t-.25)/1.5);
    const fit = Math.min(area.width/finisherImage.naturalWidth,area.height/finisherImage.naturalHeight);
    const iw=finisherImage.naturalWidth*fit, ih=finisherImage.naturalHeight*fit;
    ctx.save();
    ctx.beginPath();ctx.rect(area.left,area.top,area.width,area.height);ctx.clip();
    ctx.fillStyle="#120e10";ctx.fillRect(area.left+shift,area.top,area.width,area.height);
    // Slight overscan hides the uncovered edge during the slow lateral drift.
    const zoom=1.13, dw=iw*zoom,dh=ih*zoom;
    ctx.drawImage(finisherImage,area.left+(area.width-dw)/2+shift,area.top+(area.height-dh)/2,dw,dh);
    // Independent, edge-only animated speed streaks; no modification to the approved raster.
    const rush=t<.25||t>1.75;const band=area.height*.105;
    ctx.globalAlpha=rush?.94:.72;
    for(let side=0;side<2;side++)for(let i=0;i<36;i++){
      const u=(i*37%97)/97, y=side?area.bottom-band*u:area.top+band*u;
      const span=area.width*(.12+(i*13%17)/40), x=area.left+((i*.287-t*(rush?2.8:.35))%1+1)%1*area.width;
      const g=ctx.createLinearGradient(x-span,y,x,y);g.addColorStop(0,"rgba(239,219,178,0)");g.addColorStop(.72,"rgba(239,219,178,.8)");g.addColorStop(1,"rgba(239,219,178,0)");
      ctx.strokeStyle=g;ctx.lineWidth=1+((i*7)%4);ctx.beginPath();ctx.moveTo(x-span,y);ctx.lineTo(x,y);ctx.stroke();
    }
    ctx.restore();
  }

  const bossEncounterComplete = () => bossSchedule.isComplete();
  const checkVictoryCondition = () => bossEncounterComplete();
  const BOSS_READING_RADIUS = 380;
  function isBossBarVisible(e) {
    const fixtureBoss = expansionLabRound && e.skillLabBoss;
    return e.type === "boss" && e.hp > 0 && !e.dying && (e.officialWaveBoss !== false || fixtureBoss) &&
      !e.isClone && !e.clone && !e.isSummon && !e.summon;
  }
  function bossHuntTarget() {
    let target = null;
    for (const e of enemies) {
      if (e.hp <= 0 || !bossSchedule.isOfficialBoss(e)) continue;
      if (e.final) return e;
      if (!target || dist(e, P) < dist(target, P)) target = e;
    }
    return target;
  }
  let ended = false, bossQ = null, bossSealBreak = null, bossCurseRemaining = 0, codexBack = "menu", codexTab = "cards", codexPage = 0;
  let codexFocus = 'cards', codexFilter = { by: "all", id: null };
  let compendium = null, compendiumFixture = null, compendiumStick = "";

  function openCodex(tab = codexTab) {
    codexBack = state;
    if (!compendium) compendium = window.UI_COMPENDIUM?.create();
    if (compendium) {
      keys.clear();
      heldCodes.clear();
      joy = null;
      state = "codex";
      compendium.open(tab, compendiumData());
      if (expansionIds.length && !expansionApi.artReady() && typeof fetch==="function") void expansionApi.loadArt().then(ready=>{
        if (ready && state === "codex") compendium.refreshArt?.();
      });
    } else {
      selectCodex(tab);
      state = "codex";
    }
  }

  function closeCompendium() {
    codexTab = compendium.tab();
    state = codexBack;
    compendiumStick = "";
    compendiumFixture = null;
    compendium.close(cv);
  }

  // Player-facing copy: one sentence for the skill, five short rank changes.
  // Numeric combat contracts remain in the authoritative skill modules.
  const charmPlayerCopy = Object.freeze({
    charm_power:"每級增加技能基礎傷害。",
    charm_step:"每級提高移動速度。",
    charm_gather:"每級擴大靈玉吸取範圍。",
    charm_cadence:"每級加快部分技能的攻擊頻率。",
    charm_reach:"每級增加主要攻擊範圍與射程 10%。",
    charm_guard:"每級減少受傷時的燈油損失 10%，不含答題扣油。"
  });
  const passivePlayerCopy = Object.freeze({
    shield:"立即獲得 2 次護盾抵擋，最多儲存 6 次。",
    oil_heal:"立即恢復 50% 燈油，並震退周圍妖怪。",
    oil_max:"每層增加 30 點燈油上限並補油，減少持續耗油。",
    dmg:"每層提高技能基礎傷害。", rate:"每層加快部分技能的攻擊頻率。",
    crit:"每層提高部分技能的暴擊率。", spd:"每層提高移動速度約 15%。",
    dash:"每層縮短衝刺冷卻。", mag:"每層擴大靈玉吸取範圍。"
  });
  const skillPlayerCopy = Object.freeze({
    katana:["揮刀斬擊前方妖怪。","單刀斬擊","雙刀交斬，增加傷害與範圍","三刀斬擊，強化傷害與範圍","四刀斬擊","覺醒・斷空殘月斬：近身斬擊與穿透風刃"],
    barrier:["展開靈陣，攻擊周圍妖怪。","單層靈陣","擴大範圍與傷害","再強化範圍與傷害","擴大靈陣並震退妖怪","覺醒・金剛退魔曼荼羅：大範圍攻擊並緩速"],
    fire:["狐火環繞身邊，灼傷妖怪。","1 顆狐火","2 顆狐火","3 顆狐火","一顆狐火主動追敵","覺醒・墨焰黑龍：召龍投火，留下焦土"],
    boom:["擲出符咒，黏住妖怪後爆炸。","1 枚符咒","2 枚符咒","3 枚符咒，縮短冷卻","4 枚符咒，擴大爆炸範圍","覺醒・兩儀延爆：雙符大範圍爆炸"],
    thunder:["召喚落雷攻擊附近妖怪。","攻擊 1 隻妖怪","攻擊 2 隻，增加範圍與傷害","攻擊 3 隻，增加範圍與傷害","強化範圍與傷害","覺醒・建御雷神破界天罰：降下三朵雷雲"],
    needle:["射出可穿透妖怪的靈針。","3 枚靈針","5 枚靈針，增加傷害","7 枚靈針，增加傷害","8 枚靈針","覺醒・八方輪射：向八方連續射擊"],
    ink_trail:["移動時留下毒霧，持續傷害妖怪。","留下毒霧，離開後仍短暫中毒","增加毒霧範圍、持續時間與傷害","延長毒霧路徑，提高傷害","延長毒霧時間，提高傷害","覺醒・迷魂藤香：小怪混亂並互相攻擊，Boss 免疫混亂"],
    seal_nail:["移動時埋下封印釘，妖怪踩中中心後爆炸。","上限 1 枚，冷卻 3.6 秒","上限 2 枚，冷卻 3 秒，擴大範圍","上限 2 枚，冷卻 2.5 秒，擴大範圍","上限 3 枚，冷卻 2 秒，擴大範圍","覺醒・二重破封：上限 3 枚，冷卻 1.6 秒，追加第二次爆炸"],
    shikigami:["召喚式神狼，追擊並吸引妖怪。","白狼追敵，存續 14 秒，吸引 2 隻小怪","提高生命與索敵範圍，存續 17 秒，吸引 3 隻小怪","召喚黑狼，雙狼各自追敵，存續 20 秒","強化雙狼，存續 24 秒，吸引 4 隻小怪","覺醒・雙狼：白狼穿梭群攻，黑狼破甲及狼嚎恐懼"],
    hamaya:["蓄力射出破魔箭，優先攻擊 Boss。","蓄力射箭","提高傷害與索敵範圍","優先攻擊高威脅妖怪","縮短蓄力，貫穿 2 隻","覺醒・蒼雷破魔矢：巨箭貫穿並擊飛妖怪"],
    ice_ball:["射出冰晶妖毬，撞擊妖怪。","撞擊最多 2 隻妖怪","撞擊最多 3 隻，提高傷害","穿敵擊飛，遇牆反彈","同時射出 2 顆妖毬","覺醒・紫晶三毬：同時射出 3 顆妖毬"],
    spider_silk:["以妖絲束縛妖怪，切割穿線敵人。","束縛與切割","延長束縛，提高傷害","展開蛛網，減速並持續傷害","擴大蛛網與索敵範圍","覺醒・百絲封界：強化蛛網控場"],
    wind_hole:["打開風穴，吸引並攻擊妖怪。","吸引妖怪，結束時爆發","增加吸引範圍與傷害","入穴妖怪受到連斬","提高吸力與吸引數量","覺醒・冥界吞風：一大兩小風穴旋轉移動"]
  });
  const conciseMutation = (id, text) => text ? String(text)
    .replace(/至少 310 px 的命中傷害/g,"遠距命中傷害")
    .replace(/(\d+) px/g,"$1")
    : "";

  function compendiumData() {
    const review = window.COMPENDIUM_REVIEW;
    const fixture = compendiumFixture ? review.fixture(compendiumFixture) : null;
    const live = codexBack === "pause" || codexBack === "play";
    const showWolfGrowth = !fixture;
    const showWolfV32 = !fixture && wolfMeteorVersion()===3.2;
    const wolfDesc = showWolfGrowth ? shikigamiModule.GROWTH_DESC : showWolfV32
      ? "Lv1–4 白狼單體撲咬。" + shikigamiModule.V32_AWAKENING : null;
    const weapons = wolfDesc ? {...WI, shikigami:{...shikigamiModule.CARD, desc:wolfDesc}}
      : fixture ? {...WI, shikigami: window.GAME_SHIKIGAMI.CARD} : WI;
    const requirements = id => STORE.activeSkillClearStage?.(id);
    const canLearn = id => !id.startsWith("fusion_") && !!weapons[id] &&
      (!requirements(id) || STORE.isActiveSkillUnlocked(id) || expansionLab && expansionIds.includes(id) ||
        !!WL[id] && live || !!fixture?.levels[id]);
    const unlock = id => UI.secretLockStage(id, STORE, canLearn);
    const rawBuild = fixture ? window.GAME_BUILD_RULES.createBuildState(weapons, fixture.levels,
      Object.keys(fixture.charms || {}), fixture.mutations, [], id => fixture.charms[id]) : live ? getBuildState() : null;
    const passives = UP.filter(up => !up.consumable).map(up => ({id:up.id, count:fixture ? fixture.passives?.[up.id] : passiveStackCount(up.id)}))
      .filter(up => up.count > 0);
    const maxRank = WEAPON_UPGRADES.katana.length;
    const build = rawBuild && window.COMPENDIUM_MODEL.projectBuild(rawBuild, {
      weapons, mutations:MUTATION_CONFIG, maxActive:MAX_ACTIVE_WEAPONS, maxRank,
      mutationSlots:MUTATION_SLOTS_PER_SKILL, canLearn, passives,
      canAdd: fixture ? id => window.GAME_BUILD_RULES.canAddMutation(id, fixture.mutations,
        MUTATION_CONFIG, fixture.levels, MUTATION_SLOTS_PER_SKILL) : id => canAddMutation(id)
    });
    const catalog = UI.secretCards();
    let sampleWords;
    const upgradeArt = window.__YOKAI_UPGRADE_PHASE42;
    const charmDetails = id => {
      const charm = CHARM_CONFIG[id];
      if (!charm) return "";
      const short = UI.cardShort(id)?.s;
      return charmPlayerCopy[id] || short || charm.d;
    };
    return {
      secrets:catalog, build,
      get words() {
        if (!fixture) return UI.wordGallery();
        if (!sampleWords) {
          const gallery = UI.wordGallery();
          sampleWords = {...gallery, packLine:"", cards:window.CARD_GALLERY.project(window.CONTENT.getAllWords(),
            {marks:review.marks}, gallery.catalogs).cards};
        }
        return sampleWords;
      },
      art(id, item = false) {
        const candidate = expansionIds.length && expansionApi.artPath(item && expansionIds.includes(id) ? id+":icon" : id);
        if (candidate) return {path:candidate,card:!item || !expansionIds.includes(id)};
        if (expansionIds.length && (expansionApi.cards[id] || expansionApi.mutations[id]))
          return {path:"assets/img/stage-ui/card_dark.webp",card:!item || !!expansionApi.mutations[id]};
        if (id === "shikigami") return {path:window.GAME_SHIKIGAMI.CARD.artPath, card:true};
        const icon = UI.compendiumItemArt(id);
        if (item && icon) return {path:icon};
        if (upgradeArt.sharedCardIds.includes(id)) return {
          path:upgradeArt.centerPath(id), fallback:upgradeArt.centerPath(id, false) !== upgradeArt.centerPath(id)
            ? upgradeArt.centerPath(id, false) : null, card:true
        };
        return icon ? {path:icon} : null;
      },
      locked: id => !!unlock(id),
      status(card) {
        if (unlock(card.emblem)) return "尚未解鎖";
        if (card.status === "lab_only") return "實驗室限定";
        return card.status === "pending_impl" ? "待實裝" : card.status === "pending_tech" ? "技術待驗" : "";
      },
      kind: card => [card.type.split("・")[0], weapons[card.emblem]?.category]
        .filter(Boolean).join(" · "),
      describe(card) {
        const id = card.emblem;
        const stage = unlock(id);
        if (stage) {
          const name = window.CONTENT.getStage(stage)?.name || stage;
          if (id === "shikigami" && !weapons[id]) return "通過" + name + "後，在開放式神的旅路中取得。";
          return UI.secretUnlockText(stage);
        }
        return conciseMutation(id, MUTATION_CONFIG[id]?.d) || charmDetails(id) || passivePlayerCopy[id] || skillPlayerCopy[id]?.[0] || UP.find(up => up.id === id)?.d ||
          weapons[id]?.desc || card.desc;
      },
      levels: id => skillPlayerCopy[id]?.slice(1) || (id === "shikigami" ? (showWolfGrowth ? shikigamiModule.GROWTH_UPGRADES : showWolfV32
        ? [...shikigamiModule.UPGRADES.slice(0,4),shikigamiModule.V32_AWAKENING] : shikigamiModule.UPGRADES) : WEAPON_UPGRADES[id]) || [],
      related: id => Object.keys(MUTATION_CONFIG).filter(key => MUTATION_CONFIG[key].skillId === id),
      shortEffect: card => conciseMutation(card.emblem, MUTATION_CONFIG[card.emblem]?.d) || charmPlayerCopy[card.emblem] || passivePlayerCopy[card.emblem] || skillPlayerCopy[card.emblem]?.[0] || UI.cardShort(card.emblem)?.s || card.desc,
      wordArt: jp => window.DELIVERY_MEDIA?.pathForWord("image", jp),
      speak: jp => { AUDIO.unlockFromInput?.(); AUDIO.speak(jp); },
      mute: () => { if (!AUDIO.toggleMute()) AUDIO.unlockFromInput?.(); },
      keyAction: code => CONTROLS.action(code),
      close: closeCompendium,
      review: fixture ? {
        id:compendiumFixture, labels:review.labels,
        select(id) {
          compendiumFixture = id;
          compendium.open(compendium.tab(), compendiumData(), true);
        }
      } : null
    };
  }
  function wordCodexState() {
    return { filter: codexFilter, page: codexPage };
  }
  function applyWordCodex(action) {
    const pack = UI.wordGallery();
    const next = window.CARD_GALLERY_UI.reduce(pack.cards, wordCodexState(), action, UI.wordGalleryViewport(), pack.catalogs);
    codexFilter = next.filter || { by: "all", id: null };
    codexPage = next.page || 0;
    if (next.close) state = codexBack;
  }
  function selectCodex(id) {
    codexFocus = id;
    if(id==='cards'||id==='words'){
      UI.selectSecretDetail?.(null);
      codexTab=id;
      codexPage=0;
      if(id==='words') codexFilter={by:'all',id:null};
      return;
    }
    if (codexTab==='words' && window.CARD_GALLERY_UI && typeof UI.wordGallery==='function') {
      if(id==='prev'||id==='next') applyWordCodex({type:'page', delta:id==='prev'?-1:1});
      else if(id==='filter-stage'||id==='filter-pack') applyWordCodex({type:'cycle', by:id==='filter-stage'?'stage':'pack'});
      else if(id==='back') state=codexBack;
      return;
    }
    if (codexTab === 'cards' && id.startsWith('secret:')) { UI.selectSecretDetail?.(id.slice(7)); codexFocus = 'secret-back'; return; }
    if (id === 'secret-back') { UI.selectSecretDetail?.(null); codexFocus = 'cards'; return; }
    if(id==='prev'||id==='next')turnCodexPage(id==='prev'?-1:1);
    else if(id==='back')state=codexBack;
  }
  let worldSyncSignature = "";

  // Only operation guidance: never reads the current word or mutates answer assistance.
  const tutorialIds = window.GAME_TUTORIAL_RULES.tutorialIds();
  const tutorialStorageKey = window.DEV_MODE?.isV06LanExport?.(window.location)
    ? window.DEV_MODE.sessionKey(window.location) + ":tutorial-v1"
    : window.DEV_MODE?.isHdAutoplay?.(window.location)
    ? window.DEV_MODE.sessionKey(window.location) + ":tutorial-v1"
    : window.DEV_MODE?.isBambooLanHd?.(window.location)
    ? window.DEV_MODE.sessionKey(window.location) + ":tutorial-v1"
    : window.DEV_MODE?.isHd2dLanDev?.(window.location)
    ? window.DEV_MODE.sessionKey(window.location) + ":tutorial-v1"
    : window.DEV_MODE?.isDevMode?.(window.location)
    ? (window.DEV_MODE.isMetaTrial?.(window.location) || window.DEV_MODE.hd2dLabVersion?.(window.location)==='v07' || window.DEV_MODE.hd2dLabVersion?.(window.location)==='v08' ? window.DEV_MODE.sessionKey(window.location) : window.DEV_MODE.DEV_KEY) + ":tutorial-v1"
    : "yokai-tutorial-v1";
  const tutorialKey = (id, stageId = STAGE.id) =>
    window.GAME_TUTORIAL_RULES.tutorialKey(id, stageId);
  const tutorialKeys = window.GAME_TUTORIAL_RULES.acceptedKeys(
    tutorialIds, window.CONTENT.STAGES, tutorialKey
  );
  let tutorial = null, tutorialSeen = new Set(), tutorialSkipped = false;
  let inputMode = touch ? 'touch' : 'keyboard';
  try {
    const saved = JSON.parse(localStorage.getItem(tutorialStorageKey));
    tutorialSkipped = saved === 'skip';
    // Keep legacy unscoped tutorial records mapped to night-town.
    if (Array.isArray(saved)) tutorialSeen = window.GAME_TUTORIAL_RULES.seenFromSaved(
      saved, tutorialIds, tutorialKeys, tutorialKey
    );
  } catch {}

  function showTutorial(id, replay = false) {
    tutorial = { id, replay, focus: 0 };
    keys.clear(); heldCodes.clear(); joy = null; gpMove = { x: 0, y: 0 };
  }
  function closeTutorial(skip = false) {
    if (!tutorial) return;
    if (tutorial.replay) {
      const next = tutorialIds[tutorialIds.indexOf(tutorial.id) + 1];
      if (!skip && next) { showTutorial(next, true); return; }
    } else {
      tutorialSeen.add(tutorialKey(tutorial.id));
      if (skip) tutorialSkipped = true;
      try { localStorage.setItem(tutorialStorageKey, JSON.stringify(tutorialSkipped ? 'skip' : [...tutorialSeen])); } catch {}
    }
    tutorial = null;
    keys.clear(); heldCodes.clear(); joy = null; gpMove = { x: 0, y: 0 };
  }
  function checkTutorial() {
    // The live Boss quiz is its own non-modal instruction; never open a pausing tutorial over it.
    if (tutorialSkipped || tutorial || bossQ) return;
    const id = job && dist(P, job.to) < 230 && !tutorialSeen.has(tutorialKey('delivery')) ? 'delivery'
      : elapsed >= 12 && !tutorialSeen.has('dash') ? 'dash'
      : !job && !tutorialSeen.has('pickup') ? 'pickup' : null;
    if (id && !tutorialSeen.has(tutorialKey(id))) showTutorial(id);
  }

  function replaceList(target, source) {
    target.splice(0, target.length, ...source);
  }

  function configureStage(stageId = "night-town") {
    STAGE = window.CONTENT.getStage(stageId);
    if (typeof window !== "undefined") {
      window.__ACTIVE_STAGE = STAGE.id;
      if (typeof window.STAGE_ART_RESOLVER !== "undefined" && typeof window.STAGE_ART_RESOLVER.setActiveStage === "function") {
        window.STAGE_ART_RESOLVER.setActiveStage(STAGE.id);
      }
      if (STAGE.id === "rain-port") window.refreshBossHazardArt?.();
    }
    MOB_DIFFICULTY = mobDifficultyForStage(STAGE);
    STAGE_PACING = STAGE.pacing || {};
    STAGE_VISUAL = STAGE.visual || {};
    STAGE_ENEMY = STAGE.enemy || {};
    const sourceStart = STAGE.start || { x: 1350, y: 900 };
    START = {x:sourceStart.x,y:sourceStart.y*worldSpacingScaleY()};
    // Rain-port's original start lies outside its playable 180..780 belt.
    // Keep the in-bounds spawn independent from art-loading flags.
    if (STAGE.id === "rain-port") START.y = 480;
    DAWN = STAGE_PACING.runSeconds || CFG.RUN_SECONDS;
    GOAL_DELIVERIES = Number.isFinite(STAGE_PACING.goalDeliveries) ? STAGE_PACING.goalDeliveries : CFG.GOAL_DELIVERIES;
    BOSS_TIMES = STAGE_PACING.bossTimes || CFG.BOSS_TIMES;
    SURGE_FIRST = (STAGE_PACING.surgeFirst || CFG.SURGE_FIRST) * MOB_DIFFICULTY.surgePacingScale;
    SURGE_INTERVAL = (STAGE_PACING.surgeInterval || CFG.SURGE_INTERVAL) * MOB_DIFFICULTY.surgePacingScale;
    XP_NEED_SCALE = (STAGE_PACING.xpNeedScale || 1) * MOB_DIFFICULTY.xpNeedScale;
    SPAWN_INTERVAL_SCALE = STAGE_PACING.spawnIntervalScale || 1;
    SPAWN_COUNT_BONUS = STAGE_PACING.spawnCountBonus || 0;
    WORLD_STATE = window.WORLD.createStageWorld(STAGE, window.CONTENT,
      {spacingScaleY:worldSpacingScaleY()});
    window.RENDERER?.setDepthStage?.(STAGE.id);
    window.VIEWPORT?.setZoomStage?.(STAGE.id);
    replaceList(ALL, window.CONTENT.getStageWords(STAGE));
  }

  function syncWorld(force = false) {
    const pinned = new Set();
    for (const o of orders) {
      if (o.from?.chunkKey) pinned.add(o.from.chunkKey);
      if (o.to?.chunkKey) pinned.add(o.to.chunkKey);
    }
    if (job?.to?.chunkKey) pinned.add(job.to.chunkKey);

    if(window.M7_BOAR?.r4) for(const enemy of enemies) if(enemy.hazard?.r4) {
      const key=WORLD_STATE.keyAt(enemy.x,enemy.y);
      if(key!==WORLD_STATE.keyAt(P.x,P.y)) pinned.add(key);
    }
    const pinList = [...pinned].sort();
    const signature = `${WORLD_STATE.keyAt(P.x, P.y)}|${pinList.join(";")}`;
    if (!force && signature === worldSyncSignature) return;

    const snapshot = WORLD_STATE.update(P.x, P.y, pinList);
    replaceList(activeChunks, snapshot.chunks);
    replaceList(houses, snapshot.houses);
    replaceList(solids, snapshot.solids);
    replaceList(LAMPS, snapshot.lamps);
    // Shared world limits for collision, spawning and the camera.
    runBounds = snapshot.bounds;
    // 燈籠腳底 solid：腳點在 l.y+8，寬 44，供碰撞/避障/no-spawn 使用
    // 不新增燈籠、不改圖，只用既有 WORLD lamps 列表
    const lampSolids = LAMPS.filter(l => l.collidable !== false).map(l => ({
      x0: l.x - 22,
      x1: l.x + 22,
      y0: l.y + 8 - 22,
      y1: l.y + 8 + 22,
      chunkKey: l.chunkKey || null,
      isLamp: true
    }));
    // 合併到 solids（house 優先，燈籠補足），避免重複位置常數
    solids.push(...lampSolids);
    if (oniBreachWall && oniBreachWall.collapsedAt === undefined) solids.push(oniBreachWall);
    // 不再用巨寬 solid 偽裝無限 X；blocked 直接用 runBounds 做半徑判 Y
    worldSyncSignature = signature;
  }
  const WL = { katana: 1, barrier: 0, fire: 0, boom: 0, thunder: 0, needle: 0, ink_trail: 0, seal_nail:0, fusion_inkblade: 0, fusion_foxiai: 0, fusion_exorcistblade: 0, fusion_foxfirebarrier: 0, fusion_exorcistseal: 0, fusion_thundercircle: 0, fusion_slashwheel: 0, fusion_foxthunderlantern: 0, fusion_flamefestival: 0, fusion_thundertalisman: 0 };
  let buildRevision = 1;
  let buildMutations = [];
  let buildCharms = [];
  let charmLevels = {};
  let charmDrops = [];
  let charmDropSeq = 0;
  let pendingCharmOffer = null;
  let charmSwapHits = [];
  let buildDuos = [];
  let fusionToken = null;
  let fusionFocus = 0;
  let fusionEffects = []; fusionEffects._idCounter = 0;
  let fusionStats = { casts: 0, directDmg: 0, scorchDmg: 0, byKind: {} };
  let pendingFusionCompensation = false;
  let isFreeCompensationChoice = false;
  let fusionOpenedEpoch = 0;
  let fusionOpenedRevision = 0;

  const CHARM_CONFIG = window.GAME_CATALOG.CHARM_CONFIG;

  const MUTATION_CONFIG = window.GAME_CATALOG.MUTATION_CONFIG;

  const DUO_CONFIG = window.GAME_CATALOG.DUO_CONFIG;

  function addDuo(id) {
    const cfg = DUO_CONFIG[id];
    if (!cfg || !cfg.inPool) return false;
    if (buildDuos.includes(id)) return false;
    if (!cfg.skillIds.every(s => (WL[s] || 0) >= 3)) return false;
    buildDuos.push(id);
    buildRevision++;
    return true;
  }

  function removeDuo(id) {
    const idx = buildDuos.indexOf(id);
    if (idx >= 0) {
      buildDuos.splice(idx, 1);
      buildRevision++;
      return true;
    }
    return false;
  }

  // 每個技能只有兩個變異槽；原共享變異以 family 排斥另一種技能的同名效果。
  const MUTATION_SLOTS_PER_SKILL = 2;
  function getSkillMutations(skillId, list = buildMutations) {
    return window.GAME_BUILD_RULES.getSkillMutations(skillId, list, MUTATION_CONFIG);
  }

  function isMutationFamilyTaken(id, list = buildMutations) {
    return window.GAME_BUILD_RULES.isMutationFamilyTaken(id, list, MUTATION_CONFIG);
  }

  function canAddMutation(id, list = buildMutations) {
    return window.GAME_BUILD_RULES.canAddMutation(
      id, list, MUTATION_CONFIG, WL, MUTATION_SLOTS_PER_SKILL
    );
  }

  function addMutation(id) {
    if (!canAddMutation(id)) return false;
    buildMutations.push(id);
    buildRevision++;
    return true;
  }

  function removeMutation(id) {
    const idx = buildMutations.indexOf(id);
    if (idx >= 0) {
      buildMutations.splice(idx, 1);
      buildRevision++;
      return true;
    }
    return false;
  }

  const CHARM_IDS = ["charm_power", "charm_step", "charm_gather", "charm_cadence", "charm_reach", "charm_guard"];
  const CHARM_MAX_LEVEL = 3;
  const CHARM_SLOT_MAX = 3;
  const CHARM_DROP_CAP = 24;
  const CHARM_DROP_LIFE = 45;
  const CHARM_DROP_PICKUP = 42;
  const CHARM_NORMAL_CHANCE = 0.008;
  const CHARM_ELITE_CHANCE = 0.008;
  const CHARM_DROP_ART = "hud_omamori_hint_listen";

  function addCharm(id) {
    if (!CHARM_CONFIG[id]) return false;
    if (buildCharms.includes(id)) return false;
    if (buildCharms.length >= CHARM_SLOT_MAX) return false;
    buildCharms.push(id);
    charmLevels[id] = 1;
    buildRevision++;
    return true;
  }

  function removeCharm(id) {
    const idx = buildCharms.indexOf(id);
    if (idx >= 0) {
      buildCharms.splice(idx, 1);
      delete charmLevels[id];
      buildRevision++;
      return true;
    }
    return false;
  }

  function resetCharmRun() {
    buildCharms = [];
    charmLevels = {};
    charmDrops = [];
    charmDropSeq = 0;
    pendingCharmOffer = null;
    charmSwapIndex = 0;
    gpCharmDir = 0;
    charmSwapHits = [];
    // 重開／重置若發生在換守確認中，pending 已清空，必須把狀態放回 play，
    // 否則 update 不會跑（state !== play early return），整局會卡死在換守畫面。
    if (state === "charmswap") state = "play";
  }

  // Phase 5: keep the live run's charm ownership and level table in game.js.
  // The shared helper only resolves a value, including legacy Lv1 fallback.
  function charmLevelOf(id, buildState = null) {
    return window.GAME_CHARM_MATH.charmLevelOf(
      id, buildState, buildCharms, charmLevels, CHARM_MAX_LEVEL
    );
  }

  function charmDropChance(e) {
    if (!e || e.type === "boss" || e.type === "mis") return 0;
    // DEV-ONLY: 供使用者自行驗證御守拾取與 3-slot 替換流程；正式環境嚴格維持 0.008
    if (typeof window !== "undefined" && window.DEV_MODE?.isDevMode?.(window.location) === true &&
        (window.DEV_FORCE_CHARM || /(?:^|[?&])force_charm=1(?=[&#]|$)/.test(window.location?.search || ""))) {
      return 1.0;
    }
    if (e.elite === true || e.rank === "elite" || e.type === "tank") return CHARM_ELITE_CHANCE;
    return CHARM_NORMAL_CHANCE;
  }

  function charmDropArt() {
    const resolver = typeof window !== "undefined" ? window.STAGE_ART_RESOLVER : null;
    let meta = null;
    if (resolver && typeof resolver.getSharedArt === "function") {
      meta = resolver.getSharedArt("hud", CHARM_DROP_ART);
      if (!meta || meta.status !== "APPROVED") return null;
    }
    const art = window.ART && window.ART[meta?.id || CHARM_DROP_ART];
    if (!art || !art.complete || !(art.naturalWidth > 0) || !(art.naturalHeight > 0)) return null;
    return art;
  }

  function spawnCharmDrop(x, y, charmId) {
    while (charmDrops.length >= CHARM_DROP_CAP) charmDrops.shift();
    const drop = {
      id: ++charmDropSeq,
      charmId,
      x, y,
      life: CHARM_DROP_LIFE
    };
    charmDrops.push(drop);
    return drop;
  }

  function tryRollCharmDrop(e) {
    if (!e || e.charmRolled) return null;
    e.charmRolled = true;
    const chance = charmDropChance(e);
    if (!(chance > 0)) return null;
    if (Math.random() >= chance) return null;
    const charmId = CHARM_IDS[Math.floor(Math.random() * CHARM_IDS.length) % CHARM_IDS.length];
    return spawnCharmDrop(e.x, e.y, charmId);
  }

  // Floor pickup = luminous color orb; worn Omamori remains on the HUD.
  const charmOrbSprites = new Map();
  function charmOrbSprite(color) {
    if (charmOrbSprites.has(color)) return charmOrbSprites.get(color);
    if (typeof document === "undefined" || !document.createElement) return null;
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d");
    if (!g) return null;
    const cx = 64, cy = 64, r = 16;
    g.shadowColor = color; g.shadowBlur = 24;
    const halo = g.createRadialGradient(cx, cy, 2, cx, cy, r * 2.6);
    halo.addColorStop(0, "rgba(255,255,255,.95)");
    halo.addColorStop(.18, color);
    halo.addColorStop(.48, color + "99");
    halo.addColorStop(1, "rgba(10,10,25,0)");
    g.fillStyle = halo;
    g.beginPath(); g.arc(cx, cy, r * 2.6, 0, Math.PI * 2); g.fill();
    g.shadowBlur = 8;
    g.fillStyle = "#fff8e7";
    g.beginPath(); g.arc(cx - r * .24, cy - r * .24, r * .27, 0, Math.PI * 2); g.fill();
    charmOrbSprites.set(color, c);
    return c;
  }
  function paintCharmDrop(d) {
    if (!d) return false;
    const colors = {
      charm_power:"#ff604e", charm_step:"#55eac1",
      charm_gather:"#ffdf60", charm_cadence:"#c28aff",
      charm_reach:"#7dafff", charm_guard:"#9de5a9"
    };
    const color = colors[d.charmId] || "#ffe1a0";
    const pulse = 1 + Math.sin(animElapsed * 5 + d.id) * .14;
    const r = 14 * pulse;
    const hover = 35 + Math.sin(animElapsed * 3.2 + d.id) * 6;
    const sprite = charmOrbSprite(color);
    upright(d.x, d.y, () => {
      const cx = d.x, cy = d.y - hover;
      if (sprite) {
        const size = 128 * (r / 16);
        ctx.drawImage(sprite, cx - size / 2, cy - size / 2, size, size);
        return;
      }
      ctx.save();
      ctx.shadowColor = color; ctx.shadowBlur = 24;
      const halo = ctx.createRadialGradient(cx,cy,2,cx,cy,r*2.6);
      halo.addColorStop(0,"rgba(255,255,255,.95)");
      halo.addColorStop(.18,color);
      halo.addColorStop(.48,color+"99");
      halo.addColorStop(1,"rgba(10,10,25,0)");
      ctx.fillStyle=halo;ctx.beginPath();
      ctx.arc(cx,cy,r*2.6,0,Math.PI*2);ctx.fill();
      ctx.shadowBlur=8;
      ctx.fillStyle="#fff8e7";
      ctx.beginPath();ctx.arc(cx-r*.24,cy-r*.24,r*.27,0,Math.PI*2);ctx.fill();
      ctx.restore();
    });
    return true;
  }

  function charmViewList() {
    return buildCharms.slice(0, CHARM_SLOT_MAX).map(id => ({
      id,
      name: CHARM_CONFIG[id]?.n || id,
      level: charmLevelOf(id),
      maxLevel: CHARM_MAX_LEVEL
    }));
  }

  function charmPendingView() {
    if (!pendingCharmOffer) return null;
    const id = pendingCharmOffer.id;
    return { id, name: CHARM_CONFIG[id]?.n || pendingCharmOffer.name || id, level: 1 };
  }

  function openCharmSwap(id) {
    pendingCharmOffer = { id, name: CHARM_CONFIG[id]?.n || id };
    charmSwapIndex = 0;
    gpCharmDir = 0;
    state = "charmswap";
    keys.clear();
    heldCodes.clear();
    joy = null;
  }

  function closeCharmSwap() {
    pendingCharmOffer = null;
    charmSwapIndex = 0;
    gpCharmDir = 0;
    if (state === "charmswap") state = "play";
  }

  function resolveCharmSwap(action) {
    if (state !== "charmswap" || !pendingCharmOffer) return false;
    if (action === "cancel") {
      // 返回：不丟棄，把御守放回腳邊；離開拾取範圍再靠近才會重新詢問。
      const drop = spawnCharmDrop(P.x, P.y, pendingCharmOffer.id);
      drop.holdUntilLeave = true;
      closeCharmSwap();
      return true;
    }
    if (action === "discard") {
      say(`放棄 ${pendingCharmOffer.name}`, P.x, P.y - 45, "#ffe9a0");
      closeCharmSwap();
      return true;
    }
    const index = action === "confirm" ? charmSwapIndex : action;
    if (!Number.isInteger(index) || index < 0 || index >= buildCharms.length || index >= CHARM_SLOT_MAX) return false;
    const incoming = pendingCharmOffer.id;
    const removed = buildCharms[index];
    buildCharms[index] = incoming;
    if (removed && removed !== incoming) delete charmLevels[removed];
    charmLevels[incoming] = 1;
    buildRevision++;
    say(`換上 ${CHARM_CONFIG[incoming]?.n || incoming}`, P.x, P.y - 45, "#ffe9a0");
    closeCharmSwap();
    return true;
  }

  function acceptCharm(id) {
    if (!CHARM_CONFIG[id]) return "invalid";
    if (buildCharms.includes(id)) {
      const lv = charmLevelOf(id);
      if (lv >= CHARM_MAX_LEVEL) return "max";
      charmLevels[id] = lv + 1;
      buildRevision++;
      say(`${CHARM_CONFIG[id].n} Lv${charmLevels[id]}`, P.x, P.y - 45, "#ffe9a0");
      return "upgrade";
    }
    if (buildCharms.length >= CHARM_SLOT_MAX) return "swap";
    buildCharms.push(id);
    charmLevels[id] = 1;
    buildRevision++;
    say(`拾取 ${CHARM_CONFIG[id].n}`, P.x, P.y - 45, "#ffe9a0");
    return "equip";
  }

  function updateCharmDrops(dt) {
    for (const d of charmDrops) {
      d.life -= dt;
      if (d.life <= 0 || dist(P, d) > GEM_DISTANCE) {
        d.done = true;
        continue;
      }
      if (pendingCharmOffer || state !== "play") continue;
      if (d.holdUntilLeave) {
        if (dist(P, d) >= CHARM_DROP_PICKUP * 1.5) d.holdUntilLeave = false;
        continue;
      }
      if (dist(P, d) >= CHARM_DROP_PICKUP) continue;
      const result = acceptCharm(d.charmId);
      if (result === "swap") {
        d.done = true;
        AUDIO.charmPickup?.();
        openCharmSwap(d.charmId);
        continue;
      }
      if (result === "max") {
        d.done = true;
        say(`${CHARM_CONFIG[d.charmId]?.n || d.charmId} 已滿級`, P.x, P.y - 45, "#ffe9a0");
        AUDIO.charmPickup?.();
        HAPTICS.pickup?.();
        continue;
      }
      if (result !== "invalid") {
        d.done = true;
        AUDIO.charmPickup?.();
        HAPTICS.pickup?.();
      }
    }
    if (charmDrops.length > CHARM_DROP_CAP) charmDrops.splice(0, charmDrops.length - CHARM_DROP_CAP);
    charmDrops = charmDrops.filter(d => !d.done);
  }

  function charmGuardOilLoss(amount) {
    return window.GAME_CHARM_MATH.guardOilLoss(amount, charmLevelOf("charm_guard"));
  }

  // Phase 4: keep run/build level lookups here. Only deterministic numeric
  // transformations move into GAME_CHARM_MATH; no timing or balance changes.
  function getEffectiveDmg(buildState = null) {
    const powerLevel = charmLevelOf("charm_power", buildState);
    return window.GAME_CHARM_MATH.effectiveDamage(b.dmg, powerLevel) + lateStats.dmg;
  }

  function getEffectiveMoveSpeed(buildState = null) {
    // 神足草履只計 b.spd×35；風步守只計每級 +28。兩段相加，不把御守乘進草履層數。
    const stepLevel = charmLevelOf("charm_step", buildState);
    return window.GAME_CHARM_MATH.effectiveMoveSpeed(b.spd, stepLevel) + lateStats.spd;
  }

  function getEffectiveMagnetRadius(buildState = null) {
    const gatherLevel = charmLevelOf("charm_gather", buildState);
    // 第二關 Normal 可移動中拾取經驗，不影響第一關或原 Hard。
    const portNormalBonus = isRainPortNormalMode() ? 70 : 0;
    return window.GAME_CHARM_MATH.effectiveMagnetRadius(magnetRadius(b.mag), portNormalBonus, gatherLevel) + lateStats.mag;
  }

  function getEffectiveRate(buildState = null, passiveRate = b.rate) {
    const cadenceLevel = charmLevelOf("charm_cadence", buildState);
    return window.GAME_CHARM_MATH.effectiveRate(passiveRate, cadenceLevel) + lateStats.rate;
  }

  function getEffectiveReachMultiplier(buildState = null) {
    const level = charmLevelOf("charm_reach", buildState);
    return window.GAME_CHARM_MATH.effectiveReachMultiplier(level) + lateStats.reach;
  }

  function applyFrost(e, now, volley = null) {
    if (e.hp <= 0 || e.shield || e.trialClone) return false;
    if (e.freezeReady && e.freezeReady > now) return false;
    if (e.freezeT > 0 && (e.freezeEnds == null || now < e.freezeEnds)) return false;

    const threshold = e.type === "boss" ? 3 : 1;
    e.frostHits = (e.frostHits || 0) + 1;
    if (e.frostHits < threshold) {
      return false;
    }
    e.frostHits = 0;
    return EVOLUTIONS.freeze(e, now, volley);
  }

  function getBuildState() {
    // Only clone and organize the current build. Live state stays in game.js.
    return window.GAME_BUILD_RULES.createBuildState(
      WI, WL, buildCharms, buildMutations, buildDuos, charmLevelOf
    );
  }

  function resolveAttackSpec(skillId, lvl, buildState, options = {}) {
    // Keep all live game state at the call site. The data-only resolver
    // returns the identical skill spec, without casting or changing state.
    const spec = window.GAME_ATTACK_SPECS.resolveAttackSpec(skillId, lvl, buildState, {
      passiveRate:b.rate+lateStats.rate, ...options
    }, {
      WL, W, b, buildMutations, buildDuos,
      getEffectiveRate, getEffectiveDmg, getEffectiveReachMultiplier,
      EVOLUTIONS: window.EVOLUTIONS
    });
    if (spec?.critChance > 0 && lateStats.crit) spec.critChance = Math.min(.5, spec.critChance + lateStats.crit);
    return spec;
  }

  const stageLab = window.DEV_MODE?.isStageLab?.(window.location) === true;
  const hasStage58Audio = () => (stageLab || STAGE.mapReleased === true) && !!window.STAGE58_AUDIO?.byStage?.[STAGE.id];
  const shikigamiModule = window.GAME_SHIKIGAMI;
  const shikigami = shikigamiModule?.create({species:"hound"}) ?? null;
  const WI = shikigami
    ? Object.assign(Object.fromEntries(Object.entries(window.GAME_CATALOG.WI)
      .filter(([id])=>!expansionIds.includes(id))), {shikigami:shikigamiModule.CARD},
      Object.fromEntries(expansionIds.map(id=>[id,expansionApi.cards[id]])))
    : window.GAME_CATALOG.WI;
  const WEAPON_UPGRADES = shikigami
    ? { ...window.GAME_CATALOG.WEAPON_UPGRADES, shikigami: shikigamiModule.UPGRADES }
    : window.GAME_CATALOG.WEAPON_UPGRADES;
  const shikigamiArt = {};
  const shikigamiCue = event => {
    window.HD2D_V04R?.skill("shikigami",event,WL.shikigami);
    const cue = event === "death" || event === "expire" ? "vanish" : event;
    AUDIO.playOptionalCue?.("shikigami_" + cue, shikigamiModule.SFX_PATHS[cue],
      cue === "summon" ? .36 : .30);
  };
  function prepareApprovedSkillArt(id, level) {
    const hd=window.HD2D_V04R;
    if(hd){
      if(id==="ink_trail")for(const image of Object.values(inkTrailArt))hd.decode(image,id);
      const phases={hamaya:["draw","arrow","impact","heavy"],ice_ball:["cast","ball","shard","impact","shatter"],
        wind_hole:["field","collapse","burst"],spider_silk:["thread","bind","cut"]}[id];
      if(phases)expansionApi.loadArt().then(ok=>{
        if(ok)for(const phase of phases)expansionApi.artImage(id+":"+phase);
      });
    }
    if (level !== 5) return;
    if (id === "katana" && !officialKatanaArt && window.GAME_KATANA_WARD_ART) {
      officialKatanaArt = window.GAME_KATANA_WARD_ART.create(true, 1.5);
      window.prepareSkillArt?.("katana", 4);
    }
    if (id === "shikigami" && shikigamiModule) {
      const art = shikigamiArt.hound ??= shikigamiModule.loadArt("hound");
      shikigamiModule.loadBlackArt(art);
      shikigamiModule.loadMeteorArt(art);
      shikigamiModule.loadRoleArt(art, true);
      if(hd)for(const image of [art.hound,art.black.idle[0],...art.whiteBite.slice(0,2),art.v31.whiteAura[0],art.meteor.run[0]])hd.decode(image,"shikigami");
      AUDIO.preloadOptionalCue?.(shikigamiModule.SFX_PATHS.howlWave);
    }
  }
  const bambooCombat = window.BAMBOO_COMBAT;
  const kyotoProcession = window.KYOTO_PROCESSION;
  let proj = [], needles = [], needleQueued = [], winds = [], ghosts = [], dragonShots = [], dragonScorches = [], crosscuts = [], barrierPulses = [], sacredSanctuary = null, splitblasts = [], duoShockwaves = [], inkfireMarks = [], surgeT = SURGE_FIRST, fAng = 0, fireEmitT = 0, fireSfxT = 0, fireAttackT = 0;
  // Stop accepting picture/audio callbacks before stage audio teardown can
  // synchronously report an interrupted recording. Pausing alone keeps the job.
  function cancelDelivery() {
    closeDeliveryDiagnostics("cancelled");
    job = null; orders = []; inter = null;
  }

  function discardBattleObjects() {
    window.PLAYER_V3_LIVE?.release?.();
    proj = []; needles = []; needleQueued = []; winds = []; ghosts = []; dragonShots = []; dragonScorches = [];
    crosscuts = []; barrierPulses = []; splitblasts = []; duoShockwaves = []; inkfireMarks = []; sacredSanctuary = null;
    enemyBullets = []; gems = [];
    oilDrops.length = 0;
    resetSakuraMotionLifecycle();
    oniDuel = null;
    sakuraWatchBoss = null;
    clearBambooParry();
    victorySeq = victoryBossEnt = victoryBossPos = null;
    FX.reset(); SKILLFX.reset();
  }
  const inkTrail = window.GAME_VIOLET_SCENT.create();
  const inkTrailArt = window.GAME_VIOLET_SCENT.loadCandidateArt();
  const sealNailArt = window.GAME_SEAL_NAIL.loadCandidateArt();
  const sealNail = window.GAME_SEAL_NAIL.create({staged:true});
  let runIntroOffered = false;
  let newSkillMisses = Object.create(null);
  // Only accepted choices count: rerolls never bypass the weapon cooldown.
  let recentUpgradePicks = [];
  let boomLv5BurstFx = []; // temporary secondary sparks/smoke around painted Lv5 boom art
  let boomSecondSide = 1; // alternate off-center talismans; preserve a straight shot
  let surgeWarningT = 0, surgePendingCount = 0, surgePendingTier = 1;
  const wT = { boom: 0, thunder: 0, barrier: 0, needle: 0, fire: 0, ink_trail: 0, seal_nail:0, fusion_inkblade: 0, fusion_foxiai: 0, fusion_exorcistblade: 0, fusion_foxfirebarrier: 0, fusion_exorcistseal: 0, fusion_thundercircle: 0, fusion_slashwheel: 0, fusion_foxthunderlantern: 0, fusion_flamefestival: 0, fusion_thundertalisman: 0 };
  if (shikigami) WL.shikigami = 0;
  for (const id of expansionIds) WL[id] = wT[id] = 0;

  const UP = [
    { id: "shield", n: "金剛結界", s: "けっかい", cat: "消耗卡", consumable:true, d: "獲得 2 次護盾抵擋（最多儲存 6 次）", f: () => { b.shield = Math.min(6, (b.shield || 0) + 2); b.shieldPicks = (b.shieldPicks || 0) + 1; }, ok: () => (b.shield || 0) < 6 },
    { id: "oil_max", n: "長明燈油", s: "あぶら", cat: "血厚續航", d: "燈油上限 +30 並補充 30 點，常駐每秒回油 +0.06（上限 3 層）", f: () => { maxOil += 30; oil = Math.min(maxOil, oil + 30); b.oilRegen = Math.min(0.18, (b.oilRegen || 0) + 0.06); }, ok: () => passiveStackCount("oil_max") < 3 },
    { id: "oil_heal", n: "添燈香油", s: "かいふく", cat: "消耗卡", consumable:true, d: "恢復 50% 燈油，並震退周圍妖怪", f: () => {
      b.heals = (b.heals || 0) + 1;
      oil = Math.min(maxOil, oil + maxOil * 0.5);
      rings.push({ x: P.x, y: P.y, r: 210, maxR: 210, life: 0.38, maxL: 0.38, color: "#a5d6a7" });
      for (const e of enemies) {
        if (e.hp <= 0) continue;
        const ed = dist(P, e);
        if (ed > 210) continue;
        hurt(e, 3.2 * getEffectiveDmg(), false, false, "", "passive:oil_heal");
        knockback(e, 90);
      }
      burst(P.x, P.y, "#a5d6a7", 30);
      AUDIO.barrier();
    }, ok: () => passiveHasEffect("oil_heal") },
    { id: "dmg", n: "修羅破軍", s: "こうげき", cat: "攻擊爆發", d: "整體傷害係數 +0.30（最多 3 層）", f: () => { b.dmg += 0.30; b.dmgUp = (b.dmgUp || 0) + 1; }, ok: () => (b.dmgUp || 0) < 3 },
    { id: "rate", n: "神樂疾奏", s: "れんぞく", cat: "攻擊爆發", d: "縮短妖刀、靈陣、靈針、神弓、妖絲、妖毬和風穴的冷卻，各有冷卻下限。", f: () => { b.rate++; }, ok: () => b.rate < 3 },
    { id: "crit", n: "心眼一閃", s: "かいしん", cat: "攻擊爆發", d: "妖刀、天狐雷暴擊率各增 15 個百分點，靈陣、神弓、妖毬各增 10 個百分點。暴擊傷害 1.8 倍，上限 50%。", f: () => { b.crit = (b.crit || 0) + 1; }, ok: () => (b.crit || 0) < 3 },
    { id: "spd", n: "神足草履", s: "いどう", cat: "神速機動", d: "移動速度約 +15%（最多 3 層）", f: () => { b.spd = (b.spd || 0) + 1; }, ok: () => (b.spd || 0) < 3 },
    { id: "dash", n: "縮地瞬步", s: "ダッシュ", cat: "神速機動", d: "衝刺冷卻大幅縮短，衝刺附加無敵突進", f: () => { b.dash++; }, ok: () => b.dash < 3 },
    { id: "mag", n: "招財勾玉", s: "じしゃく", cat: "輔助資源", d: "靈玉吸取範圍 +80", f: () => { b.mag++; }, ok: () => b.mag < 3 }
  ];
  // Explicit stacking specification shared by the upgrade pool and its cards.
  const PASSIVE_MAX_STACKS = Object.freeze({
    shield:Infinity, oil_max:3, oil_heal:Infinity, dmg:3, rate:3,
    crit:3, spd:3, dash:3, mag:3
  });
  const passiveStackCount = id => {
    switch(id) {
      case "shield": return b.shieldPicks || 0;
      case "oil_max": return Math.round((b.oilRegen || 0) / 0.06);
      case "oil_heal": return b.heals || 0;
      case "dmg": return b.dmgUp || 0;
      default: return b[id] || 0;
    }
  };

  function passiveHasEffect(id) {
    if (id === "shield") return b.shield < 6;
    if (id === "oil_heal") return oil < maxOil || (!bossCurseRemaining && enemies.some(e =>
      e.hp > 0 && !e.dying && !e.shield && dist(P,e) <= 210));
    if (id !== "rate" && id !== "crit") return true;
    const build = getBuildState();
    if (build.ownedActiveCount < MAX_ACTIVE_WEAPONS) return true;
    const stat = id === "rate" ? "cooldown" : "critChance";
    const next = id === "rate" ? {effectiveRate:getEffectiveRate(build,b.rate+1),passiveRate:b.rate+lateStats.rate+1} : {critLvl:(b.crit||0)+1};
    const eligible = id === "rate" ? ["katana","barrier","needle",...expansionIds] :
      ["katana","barrier","thunder",...expansionIds.filter(skill=>skill==="hamaya" || skill==="ice_ball")];
    for (const skill of build.activeSkills) {
      if (skill.startsWith("fusion_")) return true;
      if (!eligible.includes(skill)) continue;
      // An invested stack can still pay off when an owned weapon awakens.
      for (let rank = WL[skill]; rank <= 5; rank++) {
        if (resolveAttackSpec(skill,rank,build)[stat] !== resolveAttackSpec(skill,rank,build,next)[stat]) return true;
      }
    }
    return false;
  }

  // Stop concurrent injury warnings becoming two ghosted copies at the same location.
  const say = (v, x, y, c = "#fff") => {
    const injury = typeof v === "string" && /^(受創|妖火灼身)/.test(v);
    if (injury) for (const t of texts) {
      if (!t.injury || Math.abs(t.x - x) > 180 || Math.abs(t.y - y) > 110) continue;
      t.life = Math.min(t.life, 0.12);
      t.y -= 22 / tiltK();
    }
    texts.push({ v, x, y, c, life: injury ? 1.12 : 1.8, injury });
  };
  // 配達資訊整合成一張多行木札，不讓獎勵／故事文字疊在同一水平線。
  const sayDelivery = (lines, x, y, feedback = null) => {
    const content = lines.filter(Boolean).map(String);
    if (!content.length) return;
    const overlapping = texts.filter(t => t.delivery && t.life > 0 && Math.abs(t.x - x) < 240).length;
    texts.push({ delivery: true, lines: content, feedback, x, y: y - overlapping * 82 / tiltK(),
      c: "#fff2c2", life: 4.2, maxLife: 4.2 });
  };
  const burst = (x, y, c, n = 16) => FX.burst(x, y, c, n);

  function nextDeliveryEventId(word) {
    deliveryEventSeq += 1;
    const key = window.CARD_COLLECTION && typeof window.CARD_COLLECTION.wordKey === "function"
      ? window.CARD_COLLECTION.wordKey(word && word.jp)
      : (word && word.jp) || "word";
    return `delivery:${STAGE.id}:${(window.CARD_DELIVERY && window.CARD_DELIVERY.SESSION_ID) || "s"}:${key}:${deliveryEventSeq}`;
  }

  function deliveryOrderDetails(word, marks, source, namespace) {
    const marksAtDispatch = window.CARD_COLLECTION?.clampMark(marks) ?? 0;
    const order = { rev: false, life: 110, marksAtDispatch,
      cardEventId: nextDeliveryEventId(word), mode: listening?.modeFor(marksAtDispatch) || "text" };
    if (deliveryDiagnostics) {
      order.diagnostic = deliveryDiagnostics.dispatch(STAGE.id, word, order, source, namespace, standardRun);
    }
    return order;
  }

  function closeDeliveryDiagnostic(order, outcome, completion = null) {
    const row = order?.diagnostic;
    if (!row || (row.outcome !== "issued" && row.outcome !== "picked-up")) return;
    row.outcome = outcome;
    row.completion = completion;
    row.completedAt = new Date().toISOString();
  }

  function closeDeliveryDiagnostics(outcome) {
    if (!deliveryDiagnostics) return;
    closeDeliveryDiagnostic(job, outcome);
    for (const order of orders) closeDeliveryDiagnostic(order, outcome);
  }

  function noteDeliveryFallback(picked) {
    if (!picked.diagnostic || !picked.parcel?.fallback) return;
    picked.diagnostic.pickupMode = "text";
    picked.diagnostic.fallback = picked.parcel.fallback;
  }

  function stampDeliveryCard(job, pos) {
    const api = window.CARD_DELIVERY;
    if (!api || typeof api.openCards !== "function" || !job || !job.word || !job.cardEventId) {
      closeDeliveryDiagnostic(job, "delivered", { reason: "collection-unavailable" });
      return;
    }
    let before = null;
    try {
      const bag = api.openCards(listeningLabStorage || localStorage, location);
      before = bag.marks(job.word.jp);
      const event = { id: job.cardEventId, jp: job.word.jp, kind: "delivery", ok: true };
      event.qualification = listening?.stampProof(job.parcel) || { mode: "text" };
      const result = bag.record(event);
      if (job.diagnostic) {
        closeDeliveryDiagnostic(job, "delivered", {
          before: result?.marksBefore ?? before, after: bag.marks(job.word.jp),
          awarded: result?.marksAfter > result?.marksBefore,
          reason: result?.reason ?? null,
          persisted: listeningLabStorage ? null : result?.persisted ?? null,
          storageError: result?.storageError?.name ?? null,
          qualification: event.qualification
        });
      }
      if (listeningLabStorage) listeningLab.showResult(`送達・${bag.marks(job.word.jp)}/4`);
      if (result && result.persisted === false && pos) say("印記尚未寫入本機", pos.x, pos.y - 78, "#efe2ff");
      if (result && result.newAwards && result.newAwards.length && pos) {
        const names = result.newAwards.map(id => {
          const pack = window.CONTENT && window.CONTENT.WORD_PACKS && window.CONTENT.WORD_PACKS[id];
          return pack && pack.name || id;
        }).join("、");
        say(`套卡已集齊・${names}${result.persisted === false ? "・尚未寫入本機" : ""}`, pos.x, pos.y - 96, "#efe2ff");
      }
      if (result && result.applied && result.reason === "success" && before < 4 && bag.marks(job.word.jp) >= 4 && pos) {
        say(`${job.word.jp}・言靈齊印 4/4`, pos.x, pos.y - 58, "#efe2ff");
      }
    } catch {
      closeDeliveryDiagnostic(job, "delivered", { before, after: null, reason: "collection-error" });
      // 印記寫不進磁碟時，這一單仍然算送達。
    }
  }

  // Sakura is an infinite one-column route. Sample a bounded number of real
  // chunks beyond the five visible rows, then syncWorld pins chosen endpoints.
  function sakuraHousesNear(player) {
    const row = Math.floor(player.y / WORLD_STATE.chunkHeight);
    const found = [];
    for (let cy = row - 6; cy <= row + 6; cy++)
      found.push(...WORLD_STATE.getChunk(1, cy).houses);
    return found;
  }

  function chooseSakuraRoute(word, reserved, candidates = sakuraHousesNear(P)) {
    const rules = window.GAME_DELIVERY_RULES;
    const height = WORLD_STATE.chunkHeight;
    const reference = lastSakuraDelivery || P;
    const open = candidates.filter(h => !reserved.has(h.id));
    const pickups = rules.sakuraPickupPool(open, P, dist, height, lastSakuraDelivery);
    const routes = pickups.map(from => ({
      from, destinations: rules.sakuraDestinationPool(candidates, from, reference, dist, height)
    })).filter(r => r.destinations.length);
    const matching = routes.filter(r => r.from.word?.jp === word.jp);
    const selected = pick(matching.length ? matching : routes);
    return selected ? {from: selected.from, to: pick(selected.destinations)} : null;
  }

  function refreshSakuraPickups() {
    if (!orders.length) return;
    const rules = window.GAME_DELIVERY_RULES;
    const height = WORLD_STATE.chunkHeight;
    const candidates = sakuraHousesNear(P);
    for (const o of orders) {
      const pickupGap = rules.sakuraRowGap(o.from, P, height);
      const pickupDistance = dist(o.from, P);
      if (rules.sakuraRowGap(o.from, lastSakuraDelivery, height) >= 2 &&
          rules.sakuraRowGap(o.to, lastSakuraDelivery, height) >= 2 &&
          pickupGap >= 2 && pickupGap <= 3 &&
          pickupDistance >= 750 && pickupDistance <= 2450) continue;
      const reserved = new Set(orders.filter(other => other !== o).map(other => other.from.id));
      const route = chooseSakuraRoute(o.word, reserved, candidates);
      if (!route) continue;
      // The parcel, remaining life and card event identity stay unchanged.
      Object.assign(o, route);
      if (inter === o) inter = null;
    }
  }

  // Reserve both endpoints for these stages. In particular Kyoto's narrow
  // street intersections must not display two overlapping order markers.
  function chooseLateRoute(word, excludedOrder = null) {
    const rules = window.GAME_DELIVERY_RULES;
    const reserved = new Set();
    for (const order of orders) {
      if (order === excludedOrder) continue;
      reserved.add(order.from.id);
      reserved.add(order.to.id);
    }
    if (job?.to) reserved.add(job.to.id);
    const routes = rules.lateStageRoutes(STAGE.id, houses, P, lastLateDelivery, reserved, dist);
    const matching = routes.filter(route => route.from.word?.jp === word.jp);
    const route = pick(matching.length ? matching : routes);
    return route ? {from: route.from, to: pick(route.destinations)} : null;
  }

  function refreshLatePickups() {
    const rules = window.GAME_DELIVERY_RULES;
    for (const order of orders) {
      if (rules.lateRouteValid(STAGE.id, order.from, order.to, P, lastLateDelivery, dist)) continue;
      const route = chooseLateRoute(order.word, order);
      if (!route) continue;
      Object.assign(order, route);
      if (inter === order) inter = null;
    }
  }

  function makeOrder() {
    if (oniDuel) return;
    const orderCap = CFG.orderSlots(elapsed, delivered);
    if (orders.length >= orderCap) return;
    const busy = new Set(orders.map(o => o.from.id));
    // Rain-port samples deterministic nearby chunks, then filters complete
    // routes by the current player's 2D distance budget.
    const nearbyHouses = houses.filter(h => dist(P, h) < 1400);
    const candidateHouses = STAGE.id === "rain-port"
      ? portHousesNear(P.x)
      : STAGE.id === "sakura-pass" ? sakuraHousesNear(P)
      : window.GAME_DELIVERY_RULES.lateRoutePolicy[STAGE.id] ? houses
      : nearbyHouses.length >= 4 ? nearbyHouses : houses.filter(h => dist(P, h) < 2200);
    if (!candidateHouses.length) return;

    // 1. 場上活著的誤配妖所代表的詞（妖還在時以戰鬥擊殺複習為主，不發重複委託避免照名牌選答案）
    const {livingMisWords, activeOrderWords} =
      window.GAME_DELIVERY_RULES.excludedWordSets(enemies, orders, job);

    // 配送委託只看言靈圖鑑。Boss、護符聽題與熟練度仍走原來的 Study。
    let chosenWord = null, marksAtDispatch = 0, markSource = "collection-unavailable", namespace = null;
    const cardApi = window.CARD_DELIVERY;
    if (cardApi && typeof cardApi.choose === "function") {
      let picked = null;
      try {
        picked = window.CARD_DELIVERY.choose(ALL, [...livingMisWords, ...activeOrderWords], Math.random);
      } catch {
        return;
      }
      if (!picked || !picked.word) return;
      chosenWord = picked.word;
      marksAtDispatch = picked.marksAtDispatch;
      markSource = picked.source ?? "collection-unreported";
      namespace = picked.namespace ?? cardApi.cardKey?.(location) ?? null;
    } else {
      const priorityMissed = window.GAME_DELIVERY_RULES.priorityMissedWords(
        ALL, jp => STORE.get(jp), livingMisWords, activeOrderWords
      );
      chosenWord = typeof study?.pick === "function" ? study.pick(elapsed, [...livingMisWords, ...activeOrderWords]) : null;
      if (study && typeof study.pick === "function" && !chosenWord) return;
      if (!chosenWord && priorityMissed.length > 0) {
        chosenWord = pick(priorityMissed);
      } else if (!chosenWord) {
        const pool = window.GAME_DELIVERY_RULES.fallbackWordPool(
          ALL, livingMisWords, activeOrderWords
        );
        chosenWord = STORE.pick(pool);
      }
    }

    // 詞先決定，再盡量送到教同一個詞的町屋；沒有對應房子時仍用這個詞。
    const openHouses = candidateHouses.filter(h => !busy.has(h.id));
    const dispatch = route => orders.push({
      ...route, word: chosenWord, ...deliveryOrderDetails(chosenWord, marksAtDispatch, markSource, namespace)
    });

    // Rain-port route budgets are measured from the current player position.
    // Orders retain cross-chunk pinning and reliable follow-up generation.
    const isRainPort = STAGE.id === "rain-port";
    let from = null;

    if (STAGE.id === "sakura-pass") {
      const route = chooseSakuraRoute(chosenWord, busy, candidateHouses);
      if (!route) return;
      dispatch(route);
      return;
    }

    if (window.GAME_DELIVERY_RULES.lateRoutePolicy[STAGE.id]) {
      const route = chooseLateRoute(chosenWord);
      if (!route) return;
      dispatch(route);
      return;
    }

    if (isRainPort) {
      const route=choosePortRoute(chosenWord,openHouses,P);
      if(route)dispatch({ from:route.from,to:route.to });
      return;
    }

    // 非 rain-port：原有邏輯
    const openHouses2 = openHouses;
    const matching2 = openHouses2.filter(h => h.word && h.word.jp === chosenWord.jp);
    const from2 = pick(matching2.length ? matching2 : openHouses2);
    if (!from2) return;

    // 最低合理分隔提升至 580px，合理上限 1250px，確保取件→送達平均路程明顯拉高且不致過度漂移
    const {pool, far, near} = window.GAME_DELIVERY_RULES.townDestinationPools(houses, from2, dist);
    if (!pool.length) return;
    let to = null;
    if (Math.random() < 0.30 && near.length > 0) {
      to = pick(near);
    } else if (far.length > 0) {
      to = pick(far);
    } else {
      to = pick(pool);
    }
    if (!to || !chosenWord) return;
    dispatch({ from: from2, to });
  }

  function togglePause() {
    if (state === "play") {
      state = "pause";
      expansionSkills?.releaseWebArea();
      pausePage = "main";
      AUDIO.stopSpeech();
      RENDERER.clearShake();
      keys.clear(); heldCodes.clear();
      joy = null;
      window.dispatchEvent(new Event('gamepause'));
    } else if (state === "pause" && !isPortrait() && !document.hidden) {
      if (pausePage !== "main") { pausePage = "main"; menuFocus = 0; return; }
      state = "play";
      AUDIO.setSuspended(false);
      last = performance.now();
      simulationCarry = 0;
    }
  }

  function enterOverworld(reset = true) {
    cancelDelivery();
    finisherRemaining = 0; finisherDeathCuePending = false;
    RENDERER.releaseWorldBackings?.();
    releaseStageLabArt(STAGE.id);
    AUDIO.leaveStageAudio?.();
    window.loadCoverArt?.();
    inkTrail.reset(); sealNail.reset(); shikigami?.reset(); expansionSkills?.reset();
    bossCastStagger = { lastTelegraphAt: -99, lastActiveAt: -99 };
    mudZones = [];
    bossBanners = [];
    expansionLabRound = expansionLabRandom = null;
    discardBattleObjects();
    resetLateStats();
    if (window.STAGE_ROUTE_LAYOUTS?.[STAGE.id]) {
      enemies = [];
      enemyBullets = [];
    }
    AUDIO.unlockFromInput?.();
    window.loadMapArt?.();
    // 有進度（曾離開地圖時記下節點）就從上次位置繼續；新玩家仍從起點 gate 開始。
    if (reset) overworld = window.OVERWORLD.createState(loadOverworldNode());
    overworldExitArmT = 0;
    AUDIO.restartMusic();
    overworldNoticeT = 0;
    keys.clear(); heldCodes.clear();
    joy = null;
    gpOverworldDir = "";
    state = "overworld";
    // A journey map is intentionally browsable in portrait. Only active combat requires rotation.
    if (document.body?.dataset) document.body.dataset.gameScreen = "map";
  }

  // 地圖返回主選單需再按一次確認，避免手把 B（戰鬥中是衝刺）誤觸。
  function requestOverworldExit() {
    if (state !== "overworld") return;
    if (overworldExitArmT > 0) { overworldExitArmT = 0; saveOverworldNode(); returnHome(); return; }
    overworldExitArmT = 2.5;
  }
  function moveOverworld(dx, dy) {
    if (state !== "overworld" || artPending()) return false;
    return window.OVERWORLD.move(overworld, dx, dy);
  }

  function confirmOverworld() {
    if (state !== "overworld") return;
    if (artPending()) {
      const selected = window.OVERWORLD.selectedNode(overworld);
      if (selected && window.OVERWORLD.isEnterable(selected) && selected.id === overworld.currentId) {
        AUDIO.prepareMusic?.('play', selected.stageId);
        pendingDepart = true;
      }
      return;
    }
    const selected = window.OVERWORLD.selectedNode(overworld);
    if (selected.id !== overworld.currentId) {
      if (window.OVERWORLD.isEnterable(selected)) {
        if (!window.OVERWORLD.moveTo(overworld, selected.id)) {
          overworldNoticeT = 1.5;
          AUDIO.warningPulse?.(1);
        }
      } else {
        overworldNoticeT = 1.5;
        AUDIO.warningPulse?.(1);
      }
      return;
    }
    saveOverworldNode();
    const result = window.OVERWORLD.confirm(overworld);
    if (result.ok && result.stageId) {
      start(result.stageId);
      return;
    }
    if (result.locked) {
      overworldNoticeT = 1.5;
      AUDIO.warningPulse(1);
    }
  }

  function initFusionBridge() {
    if (!window.FUSION || typeof window.FUSION.bindGame !== "function") return;
    window.FUSION.bindGame({
      getEnv: () => ({
        stageId: STAGE?.id || "night-town",
        isRainPortNormal: isRainPortNormalMode(),
        elapsed: typeof elapsed === "number" ? elapsed : 0,
        gameState: state,
        search: (typeof location !== "undefined" && location.search) || ""
      }),
      getBuildState: () => getBuildState(),
      getSkillMutations: (skillId) => getSkillMutations(skillId),
      commitTransaction: (tx) => {
        if (!tx || !Array.isArray(tx.parents) || !tx.fusionWeaponId) {
          return { ok: false, error: "invalid_payload" };
        }
        for (const p of tx.parents) {
          if ((WL[p] || 0) < 5) return { ok: false, error: `parent_not_lv5:${p}` };
        }

        // 1. 父技能歸零並停止攻擊計時
        for (const p of tx.parents) {
          WL[p] = 0;
          wT[p] = 999999;
        }

        // 2. 裝備融合武器 (Lv1 完成態)
        WL[tx.fusionWeaponId] = 1;
        wT[tx.fusionWeaponId] = 0.32;
        window.prefetchFusionArt?.(tx.fusionWeaponId);
        wMax[tx.fusionWeaponId] = tx.recipe?.cooldown || 1.8;
        buildRevision++;

        // 3. 停用來源父技能共鳴 (Duo)
        buildDuos = buildDuos.filter(d => {
          const cfg = DUO_CONFIG[d];
          if (!cfg) return true;
          return cfg.skillIds.every(s => (WL[s] || 0) > 0);
        });

        // 4. 清理來源父技能既有傷害投射與派生（其他技能投射保留）
        if (tx.parents.includes("katana")) {
          winds = [];
          crosscuts = [];
        }
        if (tx.parents.includes("fire")) {
          // ghosts 內含狐火護身、離體追敵與墨焰黑龍，全屬 fire 來源。
          ghosts = [];
          dragonShots = [];
          dragonScorches = [];
        }
        if (tx.parents.includes("barrier")) {
          barrierPulses = [];
          sacredSanctuary = null;
        }
        if (tx.parents.includes("thunder")) {
          duoShockwaves = [];
        }
        if (tx.parents.includes("boom")) {
          proj = [];
          splitblasts = [];
        }
        if (tx.parents.includes("katana") || tx.parents.includes("fire")) {
          inkfireMarks = [];
        }

        // 5. 變異補償標記
        if (tx.grantCompensation) {
          pendingFusionCompensation = true;
        }

        return { ok: true };
      },
      openUpgradeChoice: (opts) => {
        if (opts?.freeNonMutation) {
          isFreeCompensationChoice = true;
        }
        offerUp();
      },
      spawnGroundToken: (x, y) => {
        fusionToken = {
          x: Number.isFinite(x) ? x : P.x,
          y: Number.isFinite(y) ? y : P.y + 40,
          r: 36
        };
      }
    });
  }

  // L1-04: boss motion modules are stage-scoped (nine formal + three DEV sakura). True stage exit
  // (menu/map/different stage/error recovery) releases that stage's subset;
  // same-stage restart and boss-kill/victory keep frames (death clone needs them).
  function releaseTrialBossMotion(stageId) {
    const mods = {
      "rain-port": ["TIDE_CRAB_MOTION", "SHIPWRECK_PRINCESS_MOTION"],
      "bamboo-maze": ["BAMBOO_BOAR_MOTION", "INK_BAMBOO_WITCH_MOTION"],
      "hyakki-kyoto": ["KYOTO_CROSSROADS_MOTION"],
      "snow-temple": ["SNOW_BEAR_MOTION"],
      "spirit-ferry": ["FERRY_LION_MOTION"],
      "yomi": ["YOMI_GRAVE_SAMURAI_MOTION", "YOMI_WORD_SOUL_CORE_MOTION"],
      "sakura-pass": ["SAKURA_GUARDIAN_MOTION", "SAKURA_PRINCESS_MOTION", "SAKURA_TENGU_MOTION"],
    }[stageId] || [];
    for (const name of mods) window[name]?.unload?.();
    if (stageId === "rain-port") {
      window.RAIN_CROPPED_ADAPTER?.unloadBoss?.("tide-crab");
      window.RAIN_CROPPED_ADAPTER?.unloadBoss?.("shipwreck-princess");
    }
  }

  function releaseStageLabArt(stageId) {
    releaseTrialBossMotion(stageId);
    stageLabArtFor(stageId)?.unload?.();
    if (stageId === "bamboo-maze") window.BAMBOO_ART?.unload?.();
    window.DELIVERY_ICON_ART?.clear?.();
    if (stageId === "rain-port") {
      window.HARBOR_WARNING_ART = null;
      window.resetS2ArtProdCache?.();
    }
  }

  // M6-11B shared Sakura motion lifecycle: a kind's atlases are released only
  // after every wave using them is defeated (Guardian serves W1+W3), a grace
  // period has passed, state is still "play" (victory/death presentation
  // retains frames), and no live supported Boss or same-kind hazard remains.
  // Release clears the CPU clips via the existing unload() and discards the
  // GPU entries through the shared world cache; a later request, if any,
  // counts honestly as reupload. Guardian is never released on a W1 kill.
  const SAKURA_MOTION_KINDS = {
    guardian: { global: "SAKURA_GUARDIAN_MOTION", id: "ancient-sakura-guardian", indices: [0, 2], supports: e => window.SAKURA_GUARDIAN?.supports(e) },
    princess: { global: "SAKURA_PRINCESS_MOTION", id: "night-sakura-princess", indices: [1], supports: e => window.SAKURA_PRINCESS?.supports(e) },
    tengu: { global: "SAKURA_TENGU_MOTION", id: "sakura-tengu", indices: [3], supports: e => window.SAKURA_TENGU?.supports(e) },
  };
  const pendingSakuraMotionReleases = new Map();
  const sakuraMotionDefeatedWaves = new Set();
  function resetSakuraMotionLifecycle() {
    pendingSakuraMotionReleases.clear();
    sakuraMotionDefeatedWaves.clear();
  }
  function sakuraMotionKindForIndex(index) {
    return Object.entries(SAKURA_MOTION_KINDS).find(([, cfg]) => cfg.indices.includes(index))?.[0] || null;
  }
  function queueSakuraMotionRelease(e) {
    if (STAGE.id !== "sakura-pass" || e?.type !== "boss" || e.officialWaveBoss !== true || !Number.isInteger(e.bossIndex)) return;
    const kind = sakuraMotionKindForIndex(e.bossIndex);
    if (!kind) return;
    sakuraMotionDefeatedWaves.add(e.bossIndex);
    if (!SAKURA_MOTION_KINDS[kind].indices.every(i => sakuraMotionDefeatedWaves.has(i))) return;
    if (!pendingSakuraMotionReleases.has(kind)) pendingSakuraMotionReleases.set(kind, elapsed + 1.2);
  }
  function releaseSakuraMotionKind(kind) {
    const cfg = SAKURA_MOTION_KINDS[kind];
    if (!cfg) return;
    window[cfg.global]?.unload?.();
    window.HD2D_V04R?.releaseTexturesForSourceSubstring?.(`${cfg.id}__motion__`);
  }
  function processSakuraMotionReleases() {
    if (state !== "play" || !pendingSakuraMotionReleases.size) return;
    for (const [kind, readyAt] of [...pendingSakuraMotionReleases]) {
      if (elapsed < readyAt) continue;
      const cfg = SAKURA_MOTION_KINDS[kind];
      const hazardKinds = { guardian: ["guardianRoots", "guardianSpread", "guardianSweep"], princess: ["princessFan", "princessReturn", "princessBlink"], tengu: ["tenguSweep", "tenguCombo"] }[kind] || [];
      const inUse = enemies.some(e => e.hp > 0 && !e.dying && (cfg.supports(e) || (e.hazard && hazardKinds.includes(e.hazard.kind))));
      if (inUse) continue;
      pendingSakuraMotionReleases.delete(kind);
      releaseSakuraMotionKind(kind);
    }
  }

  function stageLabArtFor(stageId) {
    if (stageId === "hyakki-kyoto") return window.KYOTO_SCENE_ART;
    if (stageId === "snow-temple") return window.SNOW_TEMPLE_ART;
    return window.LATE_STAGE_ART?.forStage(stageId);
  }

  function bossLabIdentity(stageId,waveIndex,harborBoss = stageId === "rain-port") {
    const story = window.STORY && typeof window.STORY.get === "function" && window.STORY.get(stageId);
    const sakuraBossArt = stageId === "sakura-pass" && window.isSakuraCandidateEnabled?.() !== false
      ? window.SAKURA_ART_DATA?.bossWaves?.[waveIndex] : null;
    const trialBoss = stageLabArtFor(stageId)?.bossWave(waveIndex) ?? window.BOSS_ROSTER_TRIAL?.wave(stageId,waveIndex);
    return {trialBoss,story,title:trialBoss?.title || sakuraBossArt?.title || story?.bossTitle || (harborBoss ? "港霧大妖" : "大妖鬼")};
  }

  function start(stageId = STAGE.id) {
    cancelDelivery();
    if (stageId !== STAGE.id) releaseStageLabArt(STAGE.id);
    AUDIO.unlockFromInput?.();
    AUDIO.warmContactSounds?.();
    AUDIO.prepareMusic?.('play', stageId);
    if (classroom) window.M7.enter(stageId);
    sakuraCrowdBoss=null;
    // A manual S4 restart clears any temporary LAN mist comparison.
    if (bambooLanStorageKey) window.HD2D_V04R?.setV1MistOff?.(null);
    criticalPath?.stop("restart");
    quitConfirm = false;
    previousAnswerPairs.clear();
    loadFinisher(stageId);
    if (unifiedLabRun) completeLabBattle("中止");
    unifiedLabRun = null;
    devBattleLedger = null;
    if (draftAudit) draftAudit.length = 0;
    sealQuiz.hide(bossQ);
    if (metaGauge) {
      let equipped;
      try { equipped = metaPanel?.profile.read().equipped; } catch {}
      metaGauge.reset(equipped);
    }
    if (autoPlay) Object.assign(autoPlay, {
      skills: {}, bosses: [], gems: { pickedUp: 0, xp: 0, droppedXP: 0, expiredXP: 0 },
      combat: { byType: {}, bossByWave: {} }, rally: { calls: 0, boostedMobSeconds: 0, contactHits: 0 },
      xpSpent: 0, inMudTime: 0,
      hits: [], selections: [], offers: [], spawns: [],
      movement: { intended: 0, actual: 0, blockedX: 0, blockedY: 0 },
      answers: { delivery: { correct: 0, wrong: 0, timeout: 0 }, boss: { correct: 0, wrong: 0 } },
      deliveryRoutes: [], distance: 0, death: null, lastHit: null, terminalLate: null
    });
    AUDIO.restartMusic();
    expansionImpactAt = expansionTextAt = -Infinity;
    window.loadGameArt?.();
    window.loadStageMapArt?.(stageId);
    window.BOSS_ROSTER_TRIAL?.load(stageId);
    if (stageId === "bamboo-maze") {
      window.BAMBOO_ART?.resetShootBursts();
      window.BAMBOO_ART?.load();
    }
    stageLabArtFor(stageId)?.load();
    if (expansionIds.some(id=>expansionLab || STORE.isActiveSkillUnlocked(id)) && typeof fetch==="function") void expansionApi.loadArt();
    // Release the S2 terrain backing when starting a different stage directly.
    if (STAGE.id === "rain-port" && stageId !== "rain-port") {
      RENDERER.releaseWorldBackings?.();
    }
    configureStage(stageId);
    configureOni(STAGE.id);
    expansionLabRound = expansionLabRandom = null;
    officialCombatSeed = window.crypto?.getRandomValues?.(new Uint32Array(1))[0] ?? (Date.now() >>> 0);
    officialKatanaNearRandom = officialKatanaWindRandom = officialKatanaArt = undefined;
    bossLabRun = c3aBossLabRun = false;
    c3aBossVersion = c3aFullVersion;
    c3aHalfHealthWave = -1;
    rainCycle.reset();
    weatherClock = 0;
    if (STAGE.id === "rain-port") {
      prepareHarborTsunamiArt();
      window.refreshPortArt?.();
      // Load S2 production art assets if dev flag is enabled
      if (window.loadS2ArtProdAssets) window.loadS2ArtProdAssets();
      // Final S2 art comes from the processed RGBA/seam-locked manifest above,
      // not the model's uncropped RGB/white-matte scene files.
    }
    AUDIO.init();
    if (STAGE.id === "sakura-pass") bossTrials?.getV4Atlas?.();
    preloadC3aStage(STAGE.id);
    // 單字與音效於實際播放時載入，避免與進關必要圖像爭用網路。
    state = "play";
    tutorial = null;
    keys.clear(); heldCodes.clear(); joy = null; gpMove = { x: 0, y: 0 };
    Object.assign(P, { x: START.x, y: START.y, inv: 1.2, faceAng: 0, faceX: 1 });
    Object.assign(b, { dmg: 1.2, rate: 0, mag: 0, dash: 0, shield: 0, shieldPicks: 0, spd: 0, crit: 0, oilRegen: 0, dmgUp: 0, heals: 0 });
    resetLateStats();
    Object.assign(WL, { katana: 1, barrier: 0, fire: 0, boom: 0, thunder: 0, needle: 0, ink_trail: 0, seal_nail:0, fusion_inkblade: 0, fusion_foxiai: 0, fusion_exorcistblade: 0, fusion_foxfirebarrier: 0, fusion_exorcistseal: 0, fusion_thundercircle: 0, fusion_slashwheel: 0, fusion_foxthunderlantern: 0, fusion_flamefestival: 0, fusion_thundertalisman: 0 });
    inkTrail.reset(); sealNail.reset(); shikigami?.reset(); expansionSkills?.reset();
    bossCastStagger = { lastTelegraphAt: -99, lastActiveAt: -99 };
    mudZones = [];
    bossBanners = [];
    if (shikigami) WL.shikigami = wT.shikigami = 0;
    for (const id of expansionIds) WL[id] = wT[id] = 0;
    runIntroOffered = false;
    newSkillMisses = Object.create(null);
    recentUpgradePicks = [];
    buildRevision++;
    buildMutations = [];
    resetCharmRun();
    oilDrops.length = 0;
    loadOniOilArt();
    buildDuos = [];

    // 融合系統重置與橋接更新
    fusionToken = null;
    fusionFocus = 0;
    fusionEffects = []; fusionEffects._idCounter = 0;
    fusionStats = { casts: 0, directDmg: 0, scorchDmg: 0, byKind: {} };
    pendingFusionCompensation = false;
    isFreeCompensationChoice = false;
    fusionOpenedEpoch = 0;
    fusionOpenedRevision = 0;
    if (window.DEV_MODE?.isDevMode?.(location)) {
      window.devSpawnCharm = (charmId = "charm_power") => spawnCharmDrop(P.x + 40, P.y, charmId);
    } else if ("devSpawnCharm" in window) {
      delete window.devSpawnCharm;
    }
    window.FUSION?.reset?.();
    boomLv5BurstFx = [];
    boomSecondSide = 1;
    proj = []; needles = []; needleQueued = []; winds = []; ghosts = []; dragonShots = []; dragonScorches = []; crosscuts = []; barrierPulses = []; sacredSanctuary = null; splitblasts = []; duoShockwaves = []; inkfireMarks = []; enemyBullets = []; surgeT = SURGE_FIRST; surgeWarningT = 0; surgePendingCount = 0; surgePendingTier = 1;
    fAng = 0; fireEmitT = 0; fireSfxT = 0; fireAttackT = 0;
    wT.boom = 0; wT.thunder = 1; wT.barrier = 1.5; wT.needle = 0.5; wT.fire = 0; wT.katana = 0.3; wT.ink_trail = 0; wT.seal_nail = 0;
    for (const id of Object.keys(wT)) if (id.startsWith("fusion_")) wT[id] = 0;
    window.PLAYER_V3_LIVE?.resetRun?.();
    // Warm approved idle/run/attack, so the first move does not jump to the legacy scale.
    window.PLAYER_V3_LIVE?.ensure?.("idle");
    window.PLAYER_V3_LIVE?.ensure?.("attack");
    window.PLAYER_V3_LIVE?.ensure?.("run-r1");
    elapsed = 0; animElapsed = 0; warnDawnT = 0; oil = 100; maxOil = 100; level = 1; xp = 0; score = 0; delivered = 0; failed = 0; runCoins = 0;
    if (portPerf) {
      perfCastUntil = Object.create(null);
      perfHazardFixture=null;
      perfRun++;
      portPerf.invalidate();
    }
    lastMutationOfferLevel = -100;
    listeningLabStorage = null;
    portRecentHouses.length = 0;
    orders = []; job = null; inter = null; enemies = []; gems = []; texts = []; rings = []; misses = [];
    oniDuel = null;
    sakuraWatchBoss = null;
    clearBambooParry();
    // 重新開局／切關：上次送達點不得跨局殘留，否則新一局的第一張取貨會拿舊局的位置當基準。
    lastSakuraDelivery = null;
    lastLateDelivery = null;
    learningStart = Object.fromEntries(Object.entries(STORE.data.m).map(([jp,m])=>[jp,{ok:m.ok,ng:m.ng,box:m.box}]));
    seals = 0; sealsEarned = 0; sealsSpent = 0; recallIndependent = 0; recallAssisted = 0;
    recallSources.delivery.independent = recallSources.delivery.assisted = 0;
    recallSources.boss.independent = recallSources.boss.assisted = 0;
    study = typeof STORE.createStudySession === "function" ? STORE.createStudySession(ALL) : null;
    FX.reset();
    SKILLFX.reset();
    rerolls = 2; titleCardT = 3; runSummary = null;
    runHighlights = standardRun ? { lowestOil:Infinity, firstAwakening:"", bestPierce:0, bestWindPierce:0 } : null;
    pendingPathAssist = null;
    bossSchedule.reset(BOSS_TIMES, { stageId: STAGE.id, ...(STAGE_PACING.bossSchedule || {}) });
    bossStage = bossSchedule.nextWaveIndex();
    bossT = bossSchedule.nextSpawnRemaining(0);
    finalBossDefeated = false; finalBossHintT = 0; victoryBossPos = null; victoryBossEnt = null; victorySeq = null; lampSeq = null;
    ended = false; bossQ = null; bossSealBreak = null; bossCurseRemaining = 0; orderT = 5; spawnT = 8; atkT = 0.3; dashT = 0; dashCd = 0; hintT = 0; nameT = 0; endCooldown = 0; lanternHitT = lanternHitStrength = lanternHitDuration = 0; playerAttackPoseT = playerHurtPoseT = 0;
    delete P.knockQueue;
    // S6 snow-lion slip tail lives on the persistent player object: every
    // new run must clear it before the first boss step (candidate contract).
    if (bossMechanicsGate) { bossMechanicsResets++; duelTelemetryReset(); window.BOSS_MECHANICS?.resetPlayer(P); }
    keys.clear(); heldCodes.clear(); joy = null; gpMove = { x: 0, y: 0 };
    pTrail = [];
    for (let i = 0; i <= 24; i++) {
      pTrail.push({ x: P.x - i * 2, y: P.y + 10 });
    }
    cargo = { x: P.x - 44, y: P.y + 10 };
    if (STORE.startRun) STORE.startRun(STAGE.id);
    WORLD_STATE.reset();
    oniBreachWall = null;
    worldSyncSignature = "";
    syncWorld(true);
    // rain-port：開局將 P.y 夾在戰鬥帶內（安全半徑 18）
    if (runBounds) {
      const safeR = 18;
      if (Number.isFinite(runBounds.minY)) P.y = Math.max(runBounds.minY + safeR, Math.min(runBounds.maxY - safeR, P.y));
      if (Number.isFinite(runBounds.minX)) P.x = Math.max(runBounds.minX + safeR, Math.min(runBounds.maxX - safeR, P.x));
      // 同步 cargo y
      cargo.y = P.y + 10;
    }
    makeOrder();
    RENDERER.setCam(P.x - W / 2, P.y - H / (2 * tiltK()));
    if (skillLabRank && shikigami) {
      for (const id of BAMBOO_STARTER_CHOICES) {
        WL[id] = skillLabRank;
        wT[id] = 0;
        window.useSkillArt?.(id, skillLabRank);
      }
      runIntroOffered = true;
      buildRevision++;
    } else if (!perfStressActive) checkTutorial();
    if (oniTest && oniTest !== "run" && stageId === "night-town") prepareOniQuick();
  }

  function jumpToBossWave(wave) {
    elapsed = BOSS_TIMES[wave]-.5;
    bossStage = bossSchedule.jumpToWave(wave);
    for (let bossIndex=0;bossIndex<wave;bossIndex++)
      bossSchedule.recordDefeat({type:"boss",officialWaveBoss:true,bossIndex});
    bossT = bossSchedule.nextSpawnRemaining(elapsed);
    bossLabRun = true;
    tutorial = null;
    titleCardT = 0;
  }

  function prepareOniQuick() {
    jumpToBossWave(BOSS_TIMES.length-1);
    spawnT = 20;
    WL.katana = oniArmorTrial ? 1 : 3;
    if (!oniArmorTrial) return;
    for (const id of ["needle","barrier","boom"]) {
      WL[id] = 5;
      window.useSkillArt?.(id,5);
    }
    Object.assign(b,{dmg:2.4,dmgUp:4,rate:3,crit:2,spd:2,dash:2});
    const oilUpgrade = UP.find(card=>card.id === "oil_max");
    oilUpgrade.f();
    oilUpgrade.f();
  }

  const newBattleLedger = boss => ({boss,started:boss.shield ? null : elapsed,breakSeconds:null,
    raw:0,damage:0,absorbed:0,vulnerabilityDamage:0,skills:{},lastHit:null,result:null});

  function battleMetrics(ledger) {
    const boss = ledger?.boss, pillar = boss?.oniPillar;
    const hasPillarRules = boss && window.NIGHT_TOWN_ONI_COMBAT?.supports(boss);
    const multiplier = bossTrials?.supports(boss) ? bossTrials.vulnerability(boss)
      : window.NIGHT_TOWN_ONI_COMBAT?.vulnerability(boss) ?? 1;
    return {title:boss?.title, hp:boss && Math.max(0,boss.hp), max:boss?.max,
      armor:actualOniReduction(boss), pillar:pillar ? pillar.broken ? "已破壞" : `${pillar.hits || 0}/3` : "—",
      intactArmor:hasPillarRules ? selectedOniReduction() : null,
      brokenArmor:hasPillarRules ? brokenOniReduction() ?? 0 : null,
      downMultiplier:multiplier, downSeconds:multiplier>1 ? Math.max(0,boss.hazard.duration-boss.hazard.t) : 0,
      healing:(window.NIGHT_TOWN_ONI_COMBAT?.regenerationRate(boss,formalOni && oniDuel?.boss===boss) || 0)>0,
      seconds:ledger?.started != null ? elapsed-ledger.started : 0, breakSeconds:ledger?.breakSeconds,
      raw:ledger?.raw || 0,damage:ledger?.damage || 0,absorbed:ledger?.absorbed || 0,
      healed:boss?.regenRestored || 0,vulnerabilityDamage:ledger?.vulnerabilityDamage || 0,
      ...(unifiedLabRun && boss ? {oil,trial:boss.trialStats,parry:bambooParrySnapshot()} : {}),
      skills:{...ledger?.skills},lastHit:ledger?.lastHit,result:ledger?.result,
      buildMessage:unifiedLabRun?.buildMessage};
  }

  function completeLabBattle(result) {
    if (!devBattleLedger || devBattleLedger.result) return;
    devBattleLedger.result = result;
    devBattleLedger.final = battleMetrics(devBattleLedger);
    if (unifiedLabRun) unifiedLabView?.complete({...devBattleLedger.final,config:unifiedLabRun.config});
  }

  function applyLabPillar(boss) {
    if (!unifiedLabRun || !boss.oniPillar || unifiedLabRun.pillarApplied) return;
    unifiedLabRun.pillarApplied = true;
    boss.oniPillar.hits = unifiedLabRun.config.pillar;
    boss.oniPillar.broken = unifiedLabRun.config.pillar === 3;
  }

  function startUnifiedBossLab(config) {
    if((config.trial?.id==="bambooParryV4" || config.trial?.id==="bambooParryV5" || config.trial?.id==="bambooParryV6") && bambooBrLabGate()) loadBambooSeal();
    // A solo entry cannot be overridden by a stored/imported configuration.
    if (allBossDuel) config = {...config,crowd:false,quiz:false};
    if (bambooBrLabGate() && config.stage === "bamboo-maze" && config.wave === 4) {
      // Fixed seed for the isolated A/B comparison; restore live RNG after setup.
      const previousRandom = Math.random;
      try {
        Math.random = expansionApi?.randomFor ? expansionApi.randomFor(543) : previousRandom;
        start(config.stage);
        officialCombatSeed = 543;
      } finally { Math.random = previousRandom; }
    } else start(config.stage);
    unifiedLabRun = {config,pillarApplied:false};
    jumpToBossWave(config.wave-1);
    for (const order of orders) closeDeliveryDiagnostic(order,"boss-lab");
    orders = [];
    inter = null;
    spawnT = surgeT = orderT = Infinity;
    runIntroOffered = true;
    level = config.level;
    for (const id of Object.keys(WL)) WL[id] = config.skills[id] || 0;
    for (const [id,rank] of Object.entries(config.skills)) {
      window.useSkillArt?.(id,rank);
      prepareApprovedSkillArt(id,rank);
      wT[id] = 0;
    }
    for (const id of config.mutations) addMutation(id);
    for (const card of UP) for (let i=0;i<(config.passives[card.id] || 0);i++) card.f();
    for (const [id,count] of Object.entries(config.late)) {
      for (let i=0;i<count;i++) {
        const card = lateUpgradeCards(buildRevision).find(candidate=>candidate.id==="late_"+id);
        if (!card?.f()) break;
      }
    }
    const incomplete = Object.entries(config.late).filter(([id,count])=>(latePicks[id] || 0)<count);
    if (incomplete.length) unifiedLabRun.buildMessage = "部分精進達上限或對裝備無效，實際套用 " +
      incomplete.map(([id,n])=>`${UP.find(card=>card.id===id)?.n || "遠霞"} ${latePicks[id] || 0}/${n}`).join("、");
    oil = Math.min(config.oil,maxOil);
    cv.focus?.({preventScroll:true});
    devStatusUpdate?.(true);
  }

  const xpNeed = () => Math.round(CFG.xpNeed(level) * XP_NEED_SCALE);
  const MAX_ACTIVE_WEAPONS = 4;
  const BAMBOO_STARTER_CHOICES = ["ink_trail", "seal_nail", "shikigami"];
  const SAKURA_STARTER_CHOICES = BAMBOO_STARTER_CHOICES.slice(0, 2);
  function getEligibleChoices(normalOffer = false) {
    const random = expansionLabRandom || Math.random;
    const shuffle = list => shuffleWithRandom(list, random);
    const scopeRevision = buildRevision;
    const sakuraStage = STAGE.id === "sakura-pass";
    const bambooStage = STAGE.id === "bamboo-maze";
    const stageStarters = sakuraStage ? SAKURA_STARTER_CHOICES : bambooStage ? BAMBOO_STARTER_CHOICES : [];
    const dev = window.DEV_MODE?.isDevMode?.(window.location) === true;
    const trialStarters = bambooStage && stageLab ? BAMBOO_STARTER_CHOICES :
      dev && sakuraStage ? SAKURA_STARTER_CHOICES :
      dev && STAGE.id === "rain-port" ? ["ink_trail"] : [];
    const isUnlocked = id => (expansionLab && expansionIds.includes(id)) ||
      trialStarters.includes(id) || STORE.isActiveSkillUnlocked(id);
    const exclusions = currentDraftAudit ? {} : null;
    const {eligibleWeaponKeys, awakenKeys} = window.GAME_BUILD_RULES.weaponOfferKeys(
      WI, WL, MAX_ACTIVE_WEAPONS, seals, window, isUnlocked, exclusions
    );

    const weaponCard = (k, nextLvl) => {
      let consumed = false;
      const isNew = WL[k] === 0;
      const descList = (k === "shikigami" ? shikigamiModule.GROWTH_UPGRADES : WEAPON_UPGRADES[k]) || [];
      const descText = descList[nextLvl - 1] || WI[k].desc;
      const choiceId = `weapon:${k}:${nextLvl}`;

      const checkWeaponEligibility = () => {
        if (consumed || scopeRevision !== buildRevision) return false;
        if ((BAMBOO_STARTER_CHOICES.includes(k) || expansionApi?.releases[k]) && WL[k] === 0 && !isUnlocked(k)) return false;
        if (nextLvl === 5) return WL[k] === 4;
        if (WL[k] === 0) return Object.keys(WI).filter(key => (WL[key] || 0) > 0).length < MAX_ACTIVE_WEAPONS;
        return (WL[k] || 0) + 1 === nextLvl && nextLvl <= 5;
      };

      const applyWeaponEffect = () => {
        if (!checkWeaponEligibility()) return false;
        consumed = true;
        WL[k] = nextLvl;
        if (runHighlights && nextLvl === 5 && !runHighlights.firstAwakening) runHighlights.firstAwakening=WI[k].zh;
        if (k === "ink_trail") {
          wT.ink_trail = 0;
          wMax.ink_trail = window.GAME_VIOLET_SCENT.spec(nextLvl).interval;
        }
        if (k === "seal_nail") {
          wT.seal_nail = 0;
          wMax.seal_nail = window.GAME_SEAL_NAIL.spec(nextLvl, 1, buildMutations).cooldown;
        }
        if (dev && isNew && (BAMBOO_STARTER_CHOICES.includes(k) || expansionIds.includes(k)))
          STORE.markSkillExperienced?.(k);
        window.useSkillArt?.(k, WL[k]);
        prepareApprovedSkillArt(k, nextLvl);
        if (k === "katana") { wT.katana = 0; atkT = 0; }
        if (k === "boom") wT.boom = 0;
        if (k === "barrier") wT.barrier = 0;
        if (k === "needle") wT.needle = 0;
        if (k === "fire" || k === "thunder") wT[k] = 0;
        if (k === "fire" && WL[k] === 5) AUDIO.preloadDragon?.();
        if (nextLvl === 5 && window.FUSION && typeof window.FUSION.onWeaponLevelUp === "function") {
          window.FUSION.onWeaponLevelUp();
        }
        return true;
      };

      return {
        id: k,
        choiceId,
        type: "weapon",
        n: WI[k].zh,
        s: WI[k].jp,
        cat: `【 ${WI[k].category} 】`,
        levelText: isNew ? "★ 新習得" : nextLvl === 5 ? "Lv5 覺醒" : `◆ 等級 ${WL[k]} ➔ ${nextLvl}`,
        rarity: isNew ? "new" : nextLvl >= 5 ? "max" : "up",
        ...(WI[k].artPath ? { artPath: WI[k].artPath } : {}),
        lv: nextLvl,
        currentStacks: WL[k] || 0,
        maxStacks: 5,
        d: descText,
        revision: scopeRevision,
        ok: checkWeaponEligibility,
        f: applyWeaponEffect
      };
    };
    // Unowned skills lead early picks. Repeated same-skill upgrades taper from
    // Lv2→3 and Lv3→4 onward, then recover as other equipped ranks catch up.
    const draftRules = window.GAME_UPGRADE_CHOICES;
    const weaponKeys = draftRules.weaponsAfterRecentPicks(eligibleWeaponKeys,recentUpgradePicks);
    const trialWeight = guidedExpansionDraft
      ? (id,levels,slots)=>draftRules.weaponOfferWeight(id,levels,slots) *
          (levels[id] === 0 && expansionIds.includes(id) ? 1.25 : levels[id] >= 2 ? .85 : 1)
      : undefined;
    if (currentDraftAudit) {
      const weight = trialWeight ?? draftRules.weaponOfferWeight;
      currentDraftAudit.weapons = Object.keys(WI).filter(id=>!id.startsWith("fusion_")).map(id=>({
        id, current:WL[id], weight:weaponKeys.includes(id) ? weight(id,WL,MAX_ACTIVE_WEAPONS) : 0,
        reason:exclusions[id] ?? (weaponKeys.includes(id) ? null : "recent-pick")
      }));
    }
    const wc = draftRules.orderWeapons(
      weaponKeys, WL, MAX_ACTIVE_WEAPONS, random, trialWeight
    ).map(k => weaponCard(k, WL[k] + 1));
    const awakenCard = awakenKeys.length ? weaponCard(shuffle(awakenKeys)[0], 5) : null;

    // 奧義由獨立融合儀式視窗選擇；一般修行三選一永不塞入融合卡。
    const fc = [];

    // Consumables (oil/shield) have no permanent stack cap: eligibility is
    // effect-only, so a full shield store or a full lantern with no nearby
    // target excludes them, and they stay re-drawable after that.
    const canOfferPassive = u => u.consumable
      ? (!u.ok || u.ok()) && passiveHasEffect(u.id)
      : passiveStackCount(u.id) < PASSIVE_MAX_STACKS[u.id] &&
        (!u.ok || u.ok()) && passiveHasEffect(u.id);
    const pc = shuffle(UP.filter(canOfferPassive)).map(u => {
      let consumed = false;
      const choiceId = `passive:${u.id}`;
      const stacks = passiveStackCount(u.id);
      const maxStacks = PASSIVE_MAX_STACKS[u.id];
      const checkPassiveEligibility = () => {
        if (consumed || scopeRevision !== buildRevision) return false;
        return canOfferPassive(u);
      };
      const applyPassiveEffect = () => {
        if (!checkPassiveEligibility()) return false;
        consumed = true;
        u.f();
        return true;
      };
      return {
        id: u.id,
        choiceId,
        type: "passive",
        n: u.n,
        s: u.s,
        cat: `【 ${u.cat} 】`,
        levelText: u.consumable ? "◆ 一次性消耗" : `◆ 第 ${stacks+1} / ${maxStacks} 層`,
        currentStacks: u.consumable ? 0 : stacks,
        maxStacks: u.consumable ? null : maxStacks,
        consumable: !!u.consumable,
        rarity: "passive",
        d: u.consumable ? u.d : `${u.d}（目前 ${stacks} / ${maxStacks} 層）`,
        revision: scopeRevision,
        ok: checkPassiveEligibility,
        f: applyPassiveEffect
      };
    });

    // 變異每技能最多兩格；同一 family 只給靈針或陰陽符其中一招。
    const eligibleMutationKeys = isFreeCompensationChoice ? [] :
      Object.keys(MUTATION_CONFIG).filter(mutId => canAddMutation(mutId));
    if (currentDraftAudit) {
      currentDraftAudit.passives = UP.map(up=>{
        const eligible = canOfferPassive(up);
        return {id:up.id,weight:eligible ? 1 : 0,
          reason:eligible ? null : passiveStackCount(up.id)>=PASSIVE_MAX_STACKS[up.id] ? "max-rank" : "no-effect"};
      });
    }

    const mutationCard = (mutId) => {
      let consumed = false;
      const meta = MUTATION_CONFIG[mutId];
      const skillId = meta.skillId;
      const choiceId = `mutation:${skillId}:${mutId}`;
      const checkMutationEligibility = () =>
        !consumed && scopeRevision === buildRevision && canAddMutation(mutId);
      return {
        id: mutId,
        choiceId,
        type: "mutation",
        skillId,
        skillIds: [skillId],
        n: meta.n,
        s: meta.s,
        cat: meta.cat,
        levelText: meta.levelText,
        mutationCurrent: getSkillMutations(skillId).length,
        mutationMax: MUTATION_SLOTS_PER_SKILL,
        currentStacks: getSkillMutations(skillId).length,
        maxStacks: MUTATION_SLOTS_PER_SKILL,
        rarity: "mutation",
        d: meta.d,
        requirementText: meta.requirementText,
        limitText: meta.limitText,
        revision: scopeRevision,
        ok: checkMutationEligibility,
        f: () => {
          if (!checkMutationEligibility()) return false;
          consumed = true;
          buildMutations.push(mutId);
          return true;
        }
      };
    };

    // 原共享變異若兩招都持有，選到此類別就同時出現「靈針」和「陰陽符」
    // 兩張專屬卡讓玩家自行選擇歸屬；選一張後另一張整局不可再取得。
    const otherUpgradeAvailable = !!awakenCard || wc.length > 0 || pc.length > 0;
    // If mutations are the sole remaining upgrades, do not apply the usual rarity gate.
    const mutationOfferReady = eligibleMutationKeys.length > 0
      && (!otherUpgradeAvailable || (level - lastMutationOfferLevel >= 3 && random() < 0.25));
    if (currentDraftAudit) currentDraftAudit.mutations = Object.entries(MUTATION_CONFIG).filter(([,meta])=>meta.inPool)
      .map(([id,meta])=>{
        const eligible = eligibleMutationKeys.includes(id);
        return {id,weight:eligible && mutationOfferReady ? 1 : 0,
          reason:eligible ? mutationOfferReady ? null : "mutation-rarity"
            : isFreeCompensationChoice ? "compensation" : !WL[meta.skillId] ? "no-skill"
            : buildMutations.includes(id) ? "owned" : isMutationFamilyTaken(id) ? "family-taken" : "mutation-slots-full"};
      });
    let mc = [];
    if (mutationOfferReady) {
      const chosen = eligibleMutationKeys[Math.floor(random() * eligibleMutationKeys.length)];
      const family = MUTATION_CONFIG[chosen]?.family;
      const choices = family
        ? eligibleMutationKeys.filter(id => MUTATION_CONFIG[id]?.family === family)
        : [chosen];
      mc = choices.slice(0, 2).map(mutationCard);
    }

    // 六種 charm_* 只從地面拾取，升級卡池固定為空。
    const eligibleCharmKeys = [];

    const charmCard = (charmId) => {
      let consumed = false;
      const meta = CHARM_CONFIG[charmId];
      const choiceId = `charm:${charmId}`;

      const checkCharmEligibility = () => {
        if (consumed || scopeRevision !== buildRevision) return false;
        if (!meta || !meta.inPool) return false;
        if (buildCharms.includes(charmId)) return false;
        return buildCharms.length < CHARM_SLOT_MAX;
      };

      const applyCharmEffect = () => {
        if (!checkCharmEligibility()) return false;
        consumed = true;
        buildCharms.push(charmId);
        charmLevels[charmId] = 1;
        return true;
      };

      return {
        id: charmId,
        choiceId,
        type: "charm",
        n: meta.n,
        s: meta.s,
        cat: meta.cat,
        levelText: meta.levelText,
        rarity: "charm",
        d: meta.d,
        requirementText: meta.requirementText,
        limitText: meta.limitText,
        revision: scopeRevision,
        ok: checkCharmEligibility,
        f: applyCharmEffect
      };
    };

    const cc = shuffle(eligibleCharmKeys).map(id => charmCard(id));

    // 共鳴選項：兩技能均持有且至少 Lv3，每組限選一次，其他 Duo 未啟用
    const eligibleDuoKeys = window.GAME_BUILD_RULES.duoOfferKeys(DUO_CONFIG, buildDuos, WL);

    const duoCard = (duoId) => {
      let consumed = false;
      const meta = DUO_CONFIG[duoId];
      const choiceId = `duo:${duoId}`;

      const checkDuoEligibility = () => {
        if (consumed || scopeRevision !== buildRevision) return false;
        if (!meta || !meta.inPool) return false;
        if (buildDuos.includes(duoId)) return false;
        return meta.skillIds.every(s => (WL[s] || 0) >= 3);
      };

      const applyDuoEffect = () => {
        if (!checkDuoEligibility()) return false;
        consumed = true;
        buildDuos.push(duoId);
        return true;
      };

      return {
        id: duoId,
        choiceId,
        type: "duo",
        skillIds: [...meta.skillIds],
        n: meta.n,
        s: meta.s,
        cat: meta.cat,
        levelText: meta.levelText,
        rarity: "duo",
        d: meta.d,
        beforeText: meta.beforeText,
        afterText: meta.afterText,
        requirementText: meta.requirementText,
        limitText: meta.limitText,
        revision: scopeRevision,
        ok: checkDuoEligibility,
        f: applyDuoEffect
      };
    };

    const dc = shuffle(eligibleDuoKeys).map(id => duoCard(id));

    const offered = window.GAME_UPGRADE_CHOICES.assemble(awakenCard, fc, wc, cc, dc, pc, mc, shuffle);
    // Do not touch the original random draws or order for a complete draft.
    // Only when short, exhaust remaining legal ordinary candidates first.
    const completeOffer = cards => {
      if (isFreeCompensationChoice || cards.length === 3) return cards;
      const result = [...cards];
      const add = card => {
        if (result.length < 3 && card.ok() && !result.some(c => c.choiceId === card.choiceId)) result.push(card);
      };
      if (awakenCard) add(awakenCard);
      // Finite growth first. Re-drawable consumables (oil/shield) fill only
      // after late growth below, so their endless presence in the pool can
      // never starve a short draft of 精進 cards.
      for (const card of [...wc,...pc.filter(card => !card.consumable),...cc,...dc]) add(card);
      // Recent-choice protection and mutation rarity shape complete drafts.
      // Relax them only when a slot would otherwise be filled by a late card.
      for (const key of eligibleWeaponKeys) {
        if (result.length === 3) break;
        if (!weaponKeys.includes(key)) add(weaponCard(key,WL[key]+1));
      }
      if (result.length < 3) {
        for (const id of shuffle(eligibleMutationKeys)) {
          add(mutationCard(id));
          if (result.length === 3) break;
        }
      }
      if (result.length === 3) return result;
      for (const card of shuffle(lateUpgradeCards(scopeRevision))) add(card);
      for (const card of pc.filter(card => card.consumable)) add(card);
      return result;
    };
    // Official mode uses only the shared rank-weighted random draft.
    if (!dev || window.DEV_MODE.usesStandardSkillPool(window.location)) return completeOffer(offered);
    if (dev) {
      // Retain legacy introduction/reserve behavior only for isolated DEV tests.
      // Show stage introductions on the first eligible normal upgrade of this run.
      // Rerolling refuses it; a later run may introduce it again.
      const slotFree = Object.keys(WI).filter(k => (WL[k] || 0) > 0).length < MAX_ACTIVE_WEAPONS;
      const canIntroduce = id => wc.some(c => c.id === id && WL[id] === 0);
      const pendingIntro = STORE.pendingSkillIntroduction?.(canIntroduce);
      const trialIntro = guidedExpansionDraft && normalOffer
        ? wc.find(c=>expansionIds.includes(c.id) && WL[c.id] === 0)?.id : null;
      const firstIntro = pendingIntro || trialIntro;
      const introIds = stageStarters.length ? stageStarters : firstIntro ? [firstIntro] : [];
      const introductions = !isFreeCompensationChoice && slotFree && !runIntroOffered
        ? introIds.map(id => wc.find(c => c.id === id && WL[id] === 0)).filter(Boolean) : [];
      // The old Stage-2 "always show one owned upgrade" rule accidentally
      // guaranteed Katana every level when it was the only equipped skill,
      // defeating rank-aware odds. Keep that catch-up guarantee only AFTER all
      // four active slots have been filled; before that, favor introductions.
      const owned = !isFreeCompensationChoice && !slotFree &&
        STORE.isActiveSkillUnlocked("ink_trail")
        ? wc.find(c => (WL[c.id] || 0) > 0) : null;
      if (introductions.length) {
        runIntroOffered = true;
        if (!stageStarters.length && pendingIntro) STORE.rotateSkillIntroduction?.(pendingIntro);
      }
      const guaranteed = window.GAME_UPGRADE_CHOICES.withGuarantees(
        offered, [...introductions, owned], [...wc, ...pc], mc.length === 2
      );
      if (!isFreeCompensationChoice) {
        const unseenRewards = slotFree ? wc.filter(c => WL[c.id] === 0 &&
          (BAMBOO_STARTER_CHOICES.includes(c.id) || expansionIds.includes(c.id))) : [];
        const rules = window.GAME_UPGRADE_CHOICES;
        const visible = rules.withNewSkillVisibility(guaranteed, unseenRewards, newSkillMisses,
          normalOffer, [...introductions, owned, awakenCard]);
        rules.recordNewSkillVisibility(newSkillMisses, unseenRewards, visible, normalOffer);
        return completeOffer(visible);
      } else return guaranteed;
    }
    return completeOffer(offered);
  }

  function lateUpgradeCards(revision) {
    const build = getBuildState();
    const specs = build.activeSkills.map(id => [id,resolveAttackSpec(id,WL[id],build)]);
    const cards = [];
    const gain = (id, limit) => window.GAME_UPGRADE_CHOICES.lateGain(id,latePicks[id],lateStats[id],limit);
    const pct = n => Number((n*100).toFixed(2));
    const add = (id, artId, name, amountText, description, eligible, apply) => {
      let consumed = false;
      const ok = () => !consumed && revision===buildRevision && eligible();
      if (!ok()) return;
      cards.push({id:"late_"+id,artId,choiceId:"late:"+id,type:"late",n:name,
        cat:"【 精進修行 】",levelText:amountText,amountText,rarity:"late",
        d:description+"（僅本局）",revision,ok,f:()=>{
          if (!ok()) return false;
          apply(); consumed=true; latePicks[id]=(latePicks[id]||0)+1; return true;
        }});
    };
    const stat = (id, art, name, delta, label, desc, effect = () => true) =>
      add(id,art,name,label,desc,()=>delta>0 && effect(),
        ()=>{lateStats[id]+=delta;});
    const dmg=gain("dmg"), spd=gain("spd"), mag=gain("mag"), reach=gain("reach");
    stat("dmg","dmg","破軍精進",dmg,"+"+dmg,"傷害係數 +"+dmg,()=>getEffectiveDmg()+dmg>getEffectiveDmg());
    stat("spd","spd","神足精進",spd,"+"+spd,"移動速度 +"+spd+" 單位／秒",()=>getEffectiveMoveSpeed()+spd>getEffectiveMoveSpeed());
    stat("mag","mag","招財精進",mag,"+"+mag,"靈玉吸取半徑 +"+mag,()=>getEffectiveMagnetRadius()+mag>getEffectiveMagnetRadius());
    const changes = (options, fieldsFor) => specs.some(([id,current]) => {
      const keys = fieldsFor(id);
      if (!current || !keys?.length) return false;
      const next = resolveAttackSpec(id,WL[id],build,options);
      return keys.some(key => Number.isFinite(current[key]) && Math.abs(next[key]-current[key])>1e-8);
    });
    // Check collision dimensions/flight life, not the sprite dimensions.
    const reachFields = {katana:[WL.katana===5 ? "maxTravel" : "reach"],barrier:["radius"],
      boom:["radius"],thunder:["radius"],needle:["life"],
      hamaya:["range"],ice_ball:["range"]};
    const reachOptions = {reachMultiplier:getEffectiveReachMultiplier(build)+reach};
    stat("reach","mut_longblade","遠霞精進",reach,"+"+pct(reach)+"%", "適用妖術的基礎射程倍率加 "+pct(reach)+" 個百分點",
      ()=>changes(reachOptions,id=>reachFields[id]));
    const rate=gain("rate");
    const rateOptions = {effectiveRate:getEffectiveRate(build)+rate,passiveRate:b.rate+lateStats.rate+rate};
    stat("rate","rate","疾奏精進",rate,"+"+rate,"冷卻速率係數 +"+rate+"，只縮短仍可加速的適用妖術",
      ()=>changes(rateOptions,()=>["cooldown"]));
    const crit=gain("crit",Math.max(0,...specs.map(([,s])=>s?.critChance>0?.5-s.critChance:0)));
    stat("crit","crit","心眼精進",crit,"+"+pct(crit)+" 點","適用妖術的暴擊率最多加 "+pct(crit)+" 個百分點，上限 50%");
    const capacity=gain("oil_max");
    add("oil_max","oil_max","長明精進","+"+capacity,"燈油上限與現有燈油各 +"+capacity,
      ()=>capacity>0 && Number.isFinite(maxOil+capacity) && maxOil+capacity>maxOil,
      ()=>{lateStats.oil_max+=capacity;maxOil+=capacity;oil=Math.min(maxOil,oil+capacity);});
    const missingOil = Math.floor(Math.min(maxOil-oil,maxOil*.15));
    if (missingOil>0) add("oil_heal","oil_heal","緊急補給","+"+missingOil,"恢復 "+missingOil+" 點燈油",
      ()=>maxOil-oil>=missingOil,()=>{oil+=missingOil;});
    let consumed = false;
    const ok = () => !consumed && revision===buildRevision && typeof STORE.awardCoins==="function";
    if (ok()) cards.push({id:"night_coins",choiceId:"coins:postcap",type:"coins",n:"夜行賞金 +100",s:"夜行金幣",
      cat:"【 夜行賞金 】",levelText:"永久累積",d:"領取 100 夜行金幣。",rarity:"reward",revision,ok,
      f:()=>{if(!ok())return false;const earned=STORE.awardCoins(100);if(earned!==100)return false;consumed=true;runCoins+=earned;return true;}});
    return cards;
  }

  function offerUp() {
    if (state !== "play" && state !== "levelup") return;
    const normalOffer = state === "play" && !isFreeCompensationChoice;
    buildRevision++;
    if (draftAudit) currentDraftAudit = {stage:STAGE.id, level:level+1, normalOffer,
      rerolls, standardPool:window.DEV_MODE.usesStandardSkillPool(location),
      slots:Object.keys(WI).filter(id=>WL[id]>0).length};
    choices = getEligibleChoices(normalOffer);
    if (currentDraftAudit) {
      currentDraftAudit.cards = choices.map(c=>c.choiceId || c.id);
      draftAudit.push(currentDraftAudit);
      if (draftAudit.length>240) draftAudit.shift();
      currentDraftAudit = null;
    }
    if (autoPlay) autoPlay.offers.push({
      time: elapsed, level, cards: choices.map(card => card.choiceId || card.id)
    });

    for (const choice of choices) if (choice.type === 'weapon') {
      window.prepareSkillArt?.(choice.id, choice.lv);
      prepareApprovedSkillArt(choice.id, choice.lv);
    }
    if (!choices.length) {
      if (isFreeCompensationChoice) {
        isFreeCompensationChoice = false;
        pendingFusionCompensation = false;
        state = "play";
        say("靈息充盈・無可選項目", P.x, P.y - 45, "#ffe9a0");
        return;
      }
      const cost = xpNeed();
      if (autoPlay) autoPlay.xpSpent += Math.min(xp, cost);
      xp = Math.max(0, xp - cost);
      level++;
      state = "play";
      say("修行圓滿・繼續夜行", P.x, P.y - 45, "#ffe9a0");
      return;
    }
    if (state !== "levelup") gpLevelupDir = "";
    state = "levelup";
    levelupFocus = UI.upgradeTrialEnabled?.() && choices.length === 3 ? 1 : 0;
    levelupTouchPreview = -1;
    levelupRerollHover = false;
    levelupCooldown = 0.4;
    keys.clear(); heldCodes.clear();
    joy = null;
    AUDIO.levelUp();
    HAPTICS.levelUp();
  }

  function applyChoice(choiceId, revision) {
    if (state !== "levelup") return { ok: false, reason: "not_in_levelup" };
    if (levelupCooldown > 0) return { ok: false, reason: "cooldown_active" };
    if (typeof revision !== "number" || revision !== buildRevision) {
      if (choices[0]?.revision !== buildRevision) offerUp();
      return { ok: false, reason: "stale_revision" };
    }

    let idx = -1;
    if (typeof choiceId === "number") {
      idx = choiceId >= 0 && choiceId < choices.length ? choiceId : -1;
    } else if (typeof choiceId === "string") {
      idx = choices.findIndex(c => c.choiceId === choiceId || c.id === choiceId);
    }
    if (idx < 0 || !choices[idx]) return { ok: false, reason: "invalid_choice_id" };

    const choice = choices[idx];
    if (typeof choice.ok === "function" && !choice.ok()) {
      offerUp();
      return { ok: false, reason: "ineligible" };
    }

    const req = xpNeed();
    const applied = choice.f();
    if (applied === false) {
      return { ok: false, reason: "ineligible" };
    }
    recentUpgradePicks.push(choice.type === "weapon" ? choice.id : null);
    if (recentUpgradePicks.length > 2) recentUpgradePicks.shift();
    // Commit rarity only after selecting from the FINAL offer. Rerolling a
    // mutation offer must not immediately make another offer ineligible.
    if (choices.some(card => card.type === "mutation")) lastMutationOfferLevel = level;
    if (isFreeCompensationChoice) {
      isFreeCompensationChoice = false;
      pendingFusionCompensation = false;
    } else {
      if (autoPlay) autoPlay.xpSpent += Math.min(xp, req);
      xp = Math.max(0, xp - req);
      level++;
    }
    buildRevision++;
    // 融合卡只開確認面板，不能被一般升級收尾立刻蓋回 play。
    if (autoPlay) autoPlay.selections.push({
      time: elapsed, level, chosen: choice.choiceId || choice.id,
      offered: choices.map(card => card.choiceId || card.id),
      weapons: Object.entries(WL).filter(([, rank]) => rank > 0)
    });
    if (state === "fusion") return { ok: true, revision: buildRevision, level, id: choice.id };
    state = "play";
    P.inv = 0.6;
    say(`獲得：${choice.n}`, P.x, P.y - 45, "#ffe9a0");
    if (choice.lv === 5) {
      say(`${choice.n}・覺醒！`, P.x, P.y - 75, "#b8f2df");
      AUDIO.skillLv5?.();
    }
    FX.levelUp(P.x, P.y);
    // A level-up passive can defeat the final Boss before this modal closes.
    // Its death cannot start victory while state is still "levelup".
    if (checkVictoryCondition()) startVictorySequence();
    return { ok: true, revision: buildRevision, level, id: choice.id };
  }

  function pickUp(i) {
    if (state !== "levelup" || levelupCooldown > 0 || !choices[i]) return;
    return applyChoice(i, buildRevision);
  }

  function reroll() {
    if (state !== "levelup" || levelupCooldown > 0) return;
    if (isFreeCompensationChoice) {
      offerUp();
      return;
    }
    if (rerolls <= 0) return;
    rerolls--;
    offerUp();
  }

  function hiddenParcel(target = job) {
    return listening?.hidden(target?.parcel) === true;
  }

  function deliveryPadsReady() {
    return !hiddenParcel() || (listening.ready(job.parcel) && job.barrierTimer > 0);
  }

  function deliveryPadCount() {
    return hiddenParcel() ? (job.parcel.options?.length || 0) : job.ans.length;
  }

  function playDeliveryPrompt(picked) {
    const parcel = picked.parcel;
    AUDIO.speakRecorded(parcel.audioPath, status => {
      if (job !== picked || !hiddenParcel(picked)) return;
      if (status === "heard") parcel.audioHeard = true;
      else {
        listening.downgrade(parcel, picked.word, "audio", [parcel.audioPath]);
        noteDeliveryFallback(picked);
      }
    });
  }

  function revealFromBoss(word) {
    if (hiddenParcel() && job.word.jp === word?.jp) job.parcel.crossRevealed = true;
  }

  const listeningUI = window.UI_DELIVERY_LISTENING?.mount(document);

  function interact() {
    if (bambooParryLocked()) return;
    if (state !== "play" || !inter || job || oniDuel ||
        bossQ?.mode === "listening" && (bossQ.reading || inter.word?.jp === bossQ.word.jp)) return;
    pendingPathAssist = null;
    const o = inter;
    if (STAGE.id === "rain-port") rememberPortHouse(o.from);
    if (autoPlay) { autoPlay.distance = 0; autoPlay.pickupAt = elapsed; }
    orders = orders.filter(x => x !== o);

    // 干擾項優先挑選包裹單字自身所屬區的近義詞（如動物區 ねこ 優先配 いぬ、うさぎ）
    const finalAns = answerChoices(o.word);

    job = {
      word: o.word,
      to: o.to,
      ans: finalAns,
      hold: 0,
      idx: -1,
      lock: 0.6,
      rev: o.rev,
      sanctuaryT: 0,
      sanctuaryTriggered: false,
      hintStage: 0,
      eliminatedIdx: -1,
      showMeaningT: 0,
      cardEventId: o.cardEventId,
      marksAtDispatch: o.marksAtDispatch,
      diagnostic: o.diagnostic,
      parcel: o.mode === "listening" ? {
        mode: o.mode, fault: o.fault, review: o.marksAtDispatch === window.CARD_COLLECTION?.MARK_CAP,
        audioPath: window.DELIVERY_MEDIA?.pathForWord("audio", o.word.jp)
      } : null,
      assisted: enemies.some(e => e.type === "boss" && e.shield && e.word?.jp === o.word.jp && e.wasAssisted)
    };
    if (job.diagnostic) {
      job.diagnostic.outcome = "picked-up";
      job.diagnostic.pickupMode = job.parcel ? "listening" : "text";
    }
    nameT = 4.5;
    cargo = { x: pTrail.length > 0 ? pTrail[pTrail.length - 1].x : P.x - 44, y: pTrail.length > 0 ? pTrail[pTrail.length - 1].y : P.y + 10 };
    say("裝好了", P.x, P.y - 45, "#ffe9a0");
    AUDIO.pickup();
    HAPTICS.pickup();
    if (hiddenParcel()) {
      const picked = job, parcel = job.parcel;
      const media = window.DELIVERY_MEDIA;
      const current = () => job === picked && hiddenParcel(picked);
      const preparation = listening.prepare(parcel, picked.word, ALL, media, current,
        parcel.fault === "image" ? () => Promise.resolve(null) : undefined);
      if (picked.diagnostic) void preparation.then(() => { if (job === picked) noteDeliveryFallback(picked); });
      if (parcel.fault === "audio") parcel.audioPath = null;
      if (hiddenParcel()) playDeliveryPrompt(picked);
      else AUDIO.speak(o.word.jp, { duck: false });
    } else AUDIO.speak(o.word.jp); // 取貨時就念出單字，讓沒學過的玩家先聽到再配送
    study?.seen?.(o.word);
  }

  const nearestPickup = () => orders.reduce((n,o) => !n || dist(P,o.from)<dist(P,n) ? o.from : n,null);
  function openDeliveryPath(assisted) {
    if (oniDuel) return;
    const target=nearestPickup();
    if (!target) {
      // Wait for the ordinary order scheduler so this reward never advances the word draw.
      pendingPathAssist = Boolean(assisted);
      return;
    }
    pendingPathAssist = null;
    const len=dist(P,target);
    if (len<1) return;
    const dx=(target.x-P.x)/len, dy=(target.y-P.y)/len;
    const width=assisted ? 55 : 85, reach=Math.min(len,assisted ? 175 : 290);
    let pushed=0;
    for (const e of enemies) {
      if (e.type==="mis" || !expansionApi?.eligibleForPull(e)) continue;
      const x=e.x-P.x, y=e.y-P.y, along=x*dx+y*dy, side=-x*dy+y*dx;
      if (along<0 || along>reach || Math.abs(side)>width) continue;
      const direction=Math.sign(side) || (pushed%2 ? -1 : 1);
      knockback(e,width+24-Math.abs(side),{x:e.x+dy*direction,y:e.y-dx*direction});
      pushed++;
    }
  }
  function reportPierce(hits,pulled) {
    runHighlights.bestPierce=Math.max(runHighlights.bestPierce,hits);
    if (pulled>=2) runHighlights.bestWindPierce=Math.max(runHighlights.bestWindPierce,hits);
    if (runSummary) { runSummary.highlight=runHighlightText(); return; }
    say((pulled>=2 ? "風穴聚怪・" : "")+"一箭貫穿 "+hits+" 體",P.x,P.y-80,"#d8f7f1");
  }
  function runHighlightText() {
    if (runHighlights.bestWindPierce) return "風穴聚怪・一箭貫穿 "+runHighlights.bestWindPierce+" 體";
    if (runHighlights.bestPierce) return "一箭貫穿 "+runHighlights.bestPierce+" 體";
    if (runHighlights.firstAwakening) return "本局首度覺醒・"+runHighlights.firstAwakening;
    if (runHighlights.lowestOil<=25) return "剩 "+runHighlights.lowestOil+" 燈油時完成配送";
    return "";
  }
  function showListeningFeedback(delivery, pos, outcome) {
    const { word, parcel } = delivery;
    const image = parcel.options?.find(option => option.word === word)?.image;
    const reading = word.kana || word.jp;
    const written = word.kanji && word.kanji !== reading ? `${word.kanji}　${reading}` : reading;
    sayDelivery([written, `${word.zh}・${outcome}`], pos.x, pos.y - 45, { word, image });
    AUDIO.speak(word.jp, { duck: false });
  }

  function resolve(i) {
    const j = job;
    if (!j || !Array.isArray(j.ans)) return;
    const heard = hiddenParcel(j);
    if (heard && !deliveryPadsReady()) return;
    const w = heard ? j.parcel.options[i]?.word : j.ans[i];
    const pos = ansPos(j.to)[i];
    if (w == null || j.wrong?.includes(i)) return;
    if (autoPlay) {
      autoPlay.answers.delivery[w === j.word ? "correct" : "wrong"]++;
      autoPlay.deliveryRoutes.push({ time: elapsed, pickupAt: autoPlay.pickupAt, distance: autoPlay.distance, correct: w === j.word });
    }
    if (j.assisted) markBossAssisted(j.word);

    if (w === j.word) {
      stampDeliveryCard(j, pos);
      job = null;
      nameT = 0;
      delivered++;
      if (metaGauge) {
        earnMetaCharge(30);
        void metaPanel?.profile.earn(10);
      }
      if (runHighlights) runHighlights.lowestOil=Math.min(runHighlights.lowestOil,Math.ceil(oil));
      grantSeal();
      const resultText = j.assisted ? "輔助送達！" : "配達完遂！";
      if (j.assisted) {
        rememberWord(j.word.jp, true);
        noteSuccess("delivery", true);
        oil = Math.min(maxOil, oil + 12);
        score += 25;
      } else {
        rememberWord(j.word.jp, false);
        noteSuccess("delivery", false);
        const gain = 10;
        oil = Math.min(maxOil, oil + 18 + gain);
        score += 50;
      }
      if (!j.parcel) sayDelivery([`${w.jp}＝${w.zh} ${resultText}`], pos.x, pos.y - 45);
      xp += CFG.DELIVERY_XP;
      if (STAGE.id === "rain-port") {
        rememberPortHouse(j.to);
        refreshPortPickups();
      } else if (STAGE.id === "sakura-pass") {
        lastSakuraDelivery = j.to;
        refreshSakuraPickups();
      } else if (window.GAME_DELIVERY_RULES.lateRoutePolicy[STAGE.id]) {
        lastLateDelivery = j.to;
        refreshLatePickups();
      }
      study?.seen?.(j.word);
      if (standardRun) openDeliveryPath(j.assisted);
      FX.deliver(pos.x, pos.y);
      RENDERER.triggerShake(7);
      AUDIO.deliverSuccess();
      if (j.parcel) showListeningFeedback(j, pos, resultText);
      HAPTICS.deliverSuccess();
      if (checkVictoryCondition()) startVictorySequence();
    } else {
      // No retry after a wrong answer. This parcel is lost and receives no
      // delivery credit, oil refill, XP or collection mark.
      closeDeliveryDiagnostic(j, "wrong-answer");
      job = null;
      inter = null;
      nameT = 0;
      failed++;
      misses.push(j.word);
      if (listeningLabStorage) {
        const bag = window.CARD_DELIVERY.openCards(listeningLabStorage, location);
        listeningLab.showResult("誤配・" + bag.marks(j.word.jp) + "/4");
      }
      STORE.rec(j.word.jp, false);
      study?.mistake?.(j.word, elapsed);
      if (oniDuel) {
        say("委託失敗", pos.x, pos.y - 36, "#fff1d5");
      } else {
        // Three nearby normal enemies form an ambush. Boss seal quiz is separate.
        const angle = Math.random() * Math.PI * 2;
        for (let n = 0; n < 3; n++) spawnEnemy(1, 185 + n * 24, angle + n * Math.PI * 2 / 3, false, true);
        say("委託失敗・妖怪來襲！", pos.x, pos.y - 36, "#fff1d5");
      }
      AUDIO.deliverWrong();
      if (j.parcel) showListeningFeedback(j, pos, "正確貨物");
      HAPTICS.deliverWrong();
    }
    if (heard) cv.focus?.({preventScroll:true});
  }

  function hurtPlayer(amount, label, autoPlaySource, ralliedContact, impactShake = 10, knock = null) {
    const duelBefore = { oil, shield: b.shield, inv: P.inv };
    if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) {
      duelTelemetryHit("invalid-amount", { amount, source: autoPlaySource, label, ...duelBefore });
      return false;
    }
    if (state !== "play" || P.inv > 0) {
      duelTelemetryHit(state !== "play" ? "not-play" : "invulnerable-blocked",
        { amount, source: autoPlaySource, label, ...duelBefore });
      return false;
    }
    if (b.shield > 0) {
      b.shield--;
      P.inv = 0.85;
      RENDERER.triggerShieldHit?.();
      RENDERER.triggerShake(6);
      burst(P.x, P.y, "#ffe28b", 22);
      say(`護盾抵擋！剩餘 ${b.shield}`, P.x, P.y - 45, "#ffe28b");
      AUDIO.breakShield();
      HAPTICS.shield();
      duelTelemetryHit("shield-blocked", { amount, source: autoPlaySource, label, ...duelBefore });
      return false;
    }
    // Damage text and accounting report oil actually lost, never overkill.
    const actualDamage = Math.min(Math.max(0,oil),charmGuardOilLoss(amount));
    if(!Number.isFinite(actualDamage)||actualDamage<=0){
      duelTelemetryHit("blocked-no-damage", { amount, source: autoPlaySource, label, ...duelBefore });
      return false;
    }
    const displayDamage = Number(actualDamage.toFixed(2));
    oil = Math.max(0,oil-actualDamage);
    if (expansionLabRound?.balanceStats) expansionLabRound.balanceStats.oilLoss += actualDamage;
    if (autoPlay) {
      if (ralliedContact) autoPlay.rally.contactHits++;
      autoPlay.lastHit = { time: elapsed, amount: actualDamage, source: autoPlaySource || label || "contact",
        x: P.x, y: P.y, oilBefore: oil + actualDamage, oilAfter: Math.max(0, oil) };
      autoPlay.hits.push(autoPlay.lastHit);
    }
    lanternHitStrength = clamp(actualDamage / 20, 0, 1);
    lanternHitDuration = .65 + 1.15 * lanternHitStrength;
    lanternHitT = lanternHitDuration;
    P.inv = 1;
    duelTelemetryHit("oil", { amount, source: autoPlaySource, label, ...duelBefore, actual: actualDamage });
    playerHurtPoseT = 0.44; // +0.2 秒視覺時間，無敵與碰撞不變
    if (knock && oil > 0) {
      P.knockQueue = [{...knock,initial:knock.remaining,age:0}];
      dashT = 0;
      RENDERER.triggerHitStop(.04);
    }
    RENDERER.triggerShake(knock ? Math.max(impactShake,12) : impactShake);
    burst(P.x, P.y, "#ff6b81", 18);
    let hurtText = label;
    if (!hurtText) {
      hurtText = `受創・燈油 −${displayDamage}`;
    } else if (/[−-]\s*\d+(?:\.\d+)?/.test(hurtText)) {
      hurtText = hurtText.replace(/[−-]\s*\d+(?:\.\d+)?/, `−${displayDamage}`);
    } else {
      hurtText = `${hurtText}・燈油 −${displayDamage}`;
    }
    say(hurtText, P.x, P.y + 22 / tiltK(), "#cb6e60");
    const fallbackSeverity = actualDamage >= 15 || (maxOil > 0 && actualDamage / maxOil >= .15) ||
      (knock && ((knock.remaining || 0) >= 90 || (knock.initial || 0) >= 90) && actualDamage >= 12) ? "heavy" : "light";
    const classified = typeof AUDIO.classifyPlayerHurt === "function"
      ? AUDIO.classifyPlayerHurt(actualDamage, maxOil, knock) : null;
    const hurtSeverity = classified === "heavy" || classified === "light" ? classified : fallbackSeverity;
    AUDIO.hurt(hurtSeverity);
    HAPTICS.damage();
    if (oil <= 0) {
      oil = 0;
      if (checkVictoryCondition()) startVictorySequence();
      else loseRun("damage");
      return true;
    }
    return false;
  }

  // Coalesce a full sweep of enemies into one tactile hit cue.
  let lastBladeImpactAt = -Infinity;
  // Shared across all expansion fields and targets in the run.
  let expansionImpactAt = -Infinity, expansionTextAt = -Infinity;
  let expansionLabels = 0, expansionKillLabel = false;

  function expansionHitLabel(e, periodic) {
    if (elapsed - expansionTextAt >= .25) {
      expansionTextAt = elapsed;
      expansionLabels = 0;
      expansionKillLabel = false;
    }
    if (e.hp <= 0 && !expansionKillLabel) {
      expansionKillLabel = true;
      return true;
    }
    if (expansionLabels >= 3 || (periodic && e.expansionTextUntil > elapsed)) return false;
    expansionLabels++;
    if (periodic) e.expansionTextUntil = elapsed + .8;
    return true;
  }

  function hurt(e, dmg, isCrit = false, fromShatter = false, impactType = "", skillId = "", fixedHpDamage = false, bladeSound = null) {
    // Boss 封印反噬期間，即使有延遲傷害也不可造成任何玩家攻擊傷害。
    if ((state !== "play" && state !== "levelup") || e.dying || e.hp <= 0 || bossCurseRemaining > 0) return;
    if (e.invulnerable || e.untargetable) return;
    if (e.trialClone) {
      if (bossTrials?.onCloneWhiff?.(e)) {
        AUDIO.sakuraWhiff?.();
        if (!e._whiffBurstAt || elapsed - e._whiffBurstAt >= .16) {
          e._whiffBurstAt = elapsed;
          burst(e.x, e.y, "#ffd8e4", 5);
        }
      }
      return false;
    }
    if (e.shield) {
      e.flash = 0.08;
      if (!e.shieldFeedbackUntil || elapsed >= e.shieldFeedbackUntil) {
        RENDERER.spawnDamageNumber("結界", e.x, e.y - 20, false, "#9be7ff");
        e.shieldFeedbackUntil = elapsed + 0.6;
      }
      return;
    }
    const hpBeforeHit = e.hp;
    if(wolfMeteorVersion()>=3 && !fixedHpDamage && impactType!=="ink_confusion"){
      const armor=shikigami.armorMultiplier(e);
      if(armor>1 && (e.invulnerable || e.untargetable || e.done || e.vanish || e.revealT>0))return;
      dmg*=armor;
    }
    const oniBreakMultiplier = bossTrials?.supports(e) ? bossTrials.vulnerability(e)
      : oniPillarEnabled ? (window.NIGHT_TOWN_ONI_COMBAT?.vulnerability(e) ?? 1) : 1;

    if(!fixedHpDamage&&e.officialWaveBoss&&e.hazard?.open95){
      dmg*=1.4;
    }

    dmg *= oniBreakMultiplier;
    const beforeArmor = dmg;
    dmg *= oniArmorMultiplier(e);
    e.hp -= dmg;
    if(classroom&&e.type==="boss"&&dmg>0&&e.hp>0&&e.hazard?.kind==="v3PhantomTriad"&&(!e.r6HitAt||elapsed-e.r6HitAt>=.15)){e.r6HitAt=elapsed;e.r6Pending=(e.r6Pending||0)+1;}
    if (devBattleLedger?.boss === e) {
      const dealt = hpBeforeHit-Math.max(0,e.hp);
      const source = skillId || ({blade:"katana",ink_poison:"ink_trail",ink_confusion:"ink_trail",
        seal_nail:"seal_nail",shikigami:"shikigami"})[impactType] || "other";
      devBattleLedger.raw += beforeArmor/oniBreakMultiplier;
      devBattleLedger.damage += dealt;
      devBattleLedger.absorbed += beforeArmor-dmg;
      devBattleLedger.skills[source] = (devBattleLedger.skills[source] || 0)+dealt;
      if (oniBreakMultiplier>1) devBattleLedger.vulnerabilityDamage += dealt;
      devBattleLedger.lastHit = {source, before:hpBeforeHit, after:Math.max(0,e.hp), raw:beforeArmor/oniBreakMultiplier,
        beforeArmor, multiplier:oniBreakMultiplier, dealt,
        armor:actualOniReduction(e),healed:e.regenRestored || 0};
      if (e.hp<=0) completeLabBattle("擊破");
    }
    if (oniBreach && e.type === "boss") window.NIGHT_TOWN_ONI_COMBAT?.queueBreach(e);
    if (oniFinaleEnabled && oniDuel?.boss === e) window.NIGHT_TOWN_ONI_COMBAT.queueFinale(e);
    if (oniSmashEnabled && oniDuel?.boss === e) window.NIGHT_TOWN_ONI_COMBAT.queueSmash(e);
    if (expansionLabRound?.balanceStats) {
      const stats = expansionLabRound.balanceStats;
      stats.damage += Math.min(hpBeforeHit, dmg);
      stats.hits++;
      if (e.hp <= 0) stats.kills++;
    }
    if (autoPlay?.skills) {
      const source = skillId || ({ blade: "katana", ink_poison: "ink_trail", ink_confusion: "ink_trail",
        seal_nail: "seal_nail", shikigami: "shikigami" })[impactType] || "other";
      const record = autoPlay.skills[source] ||= { damage: 0, kills: 0 };
      record.damage += Math.min(hpBeforeHit, dmg);
      if (e.hp <= 0) record.kills++;
      const type = autoPlay.combat.byType[e.type] ||= { damage: 0, hits: 0, kills: 0, hitDistanceSum: 0 };
      type.damage += Math.min(hpBeforeHit, dmg);
      type.hits++;
      type.hitDistanceSum += dist(P, e);
      if (e.hp <= 0) type.kills++;
      if (e.type === "boss") {
        record.bossDamage = (record.bossDamage || 0) + Math.min(hpBeforeHit, dmg);
        if (e.hp <= 0) record.bossKills = (record.bossKills || 0) + 1;
        if (bossSchedule.isOfficialBoss(e)) {
          const wave = autoPlay.combat.bossByWave[e.bossIndex + 1] ||= {};
          const hit = wave[source] ||= { hits: 0, damage: 0, distanceSum: 0 };
          hit.hits++;
          hit.damage += Math.min(hpBeforeHit, dmg);
          hit.distanceSum += dist(P, e);
        }
      }
    }
    if (e.hp <= 0) {
      expansionSkills?.anchorDeath(e);
      if (!expansionLabRound?.review) tryRollCharmDrop(e);
      rollCommonOilDrop(e);
    }
    const cutLabel = impactType === "expansion_slice";
    const periodic = cutLabel || impactType === "expansion_periodic";
    const batched = periodic || impactType === "expansion_burst" || impactType === "shikigami_meteor";
    const contactCue = !batched || elapsed - expansionImpactAt >= .18;
    const showHit = !cutLabel && batched && expansionHitLabel(e, periodic);
    // The per-target cut raster carries the beat; keep the mob silhouette visible.
    if (cutLabel) e.flash = Math.max(e.flash || 0,.055);
    else if (!periodic || showHit || contactCue) e.flash = 0.12;
    const bladeHit = impactType === "blade" && !fromShatter;
    const bladeCue = bladeHit && (elapsed < lastBladeImpactAt || elapsed - lastBladeImpactAt >= 0.105);
    if (bladeHit) {
      // Only the sprite recoils; physics, hitboxes and Boss ground warnings remain fixed.
      if (e.type !== "boss") {
        e.hitReactT = 0.14;
        e.hitReactDir = Math.sign(e.x - P.x) || 1;
      }
      if (bladeCue) {
        lastBladeImpactAt = elapsed;
        const heavy = isCrit || e.type === "boss";
        RENDERER.triggerHitStop(isCrit ? 0.05 : heavy ? 0.042 : 0.025);
        HAPTICS.hit(isCrit);
        const tier = isCrit ? "crit" : heavy ? "heavy" : "normal";
        if (bladeSound) bladeSound(tier);
        else AUDIO.impact?.(tier);
        // Small local contact flash/flecks only; no full-screen whiteout.
        FX.burst(e.x, e.y - 17, isCrit ? "#ffe4a0" : "#e8efff",
          isCrit ? 7 : 4, { speed: 130, life: 0.14, size: 5 });
      }
    } else if(impactType!=="ink_poison" && contactCue) {
      if (batched) expansionImpactAt = elapsed;
      HAPTICS.hit(isCrit);
      burst(e.x, e.y, "#ffe6aa", 4);
      if (isCrit) {
        RENDERER.triggerHitStop(0.05);
      }
    }
    // At 80 enemies, periodic poison must not trigger per-tick vibration,
    // particles and hundreds of floating damage labels on an iPad.
    if (batched ? showHit : impactType!=="ink_poison" || !(e.poisonTextT>elapsed)) {
      RENDERER.spawnDamageNumber(dmg, e.x, e.y - 25, isCrit,
        oniBreakMultiplier > 1 ? "#ff9f43" : impactType==="ink_poison"?"#c99eea":isCrit?"#ffcc00":"#ffffff", e.type==="boss");
      if(impactType==="ink_poison")e.poisonTextT=elapsed+1.0;
    }

    if (e.hp > 0) return contactCue;
    // 必須先保存『死亡當刻仍冰凍』的碎裂資格，不能在後面的碎裂處理前清空。
    const deathShatter = e.shatterVolley;
    const frozenAtDeath = e.freezeT > 0 && (e.freezeEnds == null || elapsed < e.freezeEnds);
    e.freezeT = 0; delete e.shatterVolley; e.frostHits = 0;

    // 怪物擊敗
    const isMis = e.type === "mis";
    score += isMis ? 0 : e.type === "boss" ? 400 : 15;

    if (e.type === "boss") {
      bossTrials?.reset(e, enemies);
      bambooParryReset(e);
      if (window.BOSS_MECHANICS?.isCandidateHazard(e.hazard)) window.BOSS_MECHANICS.resetEnemy(e);
      if (e.hazard?.tengu) window.SAKURA_TENGU.clear(e);
      if (e.hazard?.princess) e.slamT = e.slamRecoverT = 0;
      if (e.hazard?.princess || window.STAGE_ROUTE_LAYOUTS?.[STAGE.id]) delete e.hazard;
      const isOfficialBoss = bossSchedule.isOfficialBoss(e);
      if (isOfficialBoss) {
        if (metaGauge) earnMetaCharge(20);
        bossSchedule.recordDefeat(e);
        queueSakuraMotionRelease(e);
        if (autoPlay) {
          const record = autoPlay.bosses.find(boss => boss.wave === e.bossIndex + 1);
          if (record) record.defeatedAt = elapsed;
        }
        // Final Boss is a dedicated recording supplied by the artist:
        // no WebAudio synthetic explosion fallback under any circumstance.
        const cutIn = e.final && !!finisherArtPath(STAGE.id) && beginFinisher();
        if (!cutIn && !(hasStage58Audio() && AUDIO.stageDefeatCue?.(e.final) === true)) {
          if(e.final)AUDIO.finalBossDeath?.();
          else AUDIO.bossDeath();
        }
      } else {
        AUDIO.bossDeath();
      }
      HAPTICS.bossDefeat();
      if (isOfficialBoss) {
        if (e.final) {
          finalBossDefeated = true;
          if (oniDuel?.boss === e) clearOniBattle(e);
          if (sakuraWatchBoss === e) sakuraWatchBoss = null;
          if (oniBreachWall && oniBreachWall.collapsedAt === undefined) {
            oniBreachWall = null;
            syncWorld(true);
          }
        }
        victoryBossPos = { x: e.x, y: e.y };
        victoryBossEnt = e;
      }
      const reward = isOfficialBoss ? (e.oilReward || 35) : (e.oilReward || 0);
      if (reward > 0) oil = Math.min(maxOil, oil + reward);
      bossT = bossSchedule.nextSpawnRemaining(elapsed);
      const story = window.STORY && typeof window.STORY.get === "function" && window.STORY.get(STAGE.id);
      const bTitle = e.title || story?.bossTitle || "大妖鬼";
      say(isOfficialBoss && e.final ? `夜明けの${bTitle} 撃破！` : reward > 0 ? `${bTitle}擊破！燈油 +${reward}` : `${bTitle}擊破！`, e.x, e.y - 65, "#ffe9a0");
      if (!(isOfficialBoss && e.final)) RENDERER.triggerShake(14); // 最終 Boss 由收尾演出處理，不震動整個畫面
      for (let k = 0; k < 8; k++) {
        dropGem(e.x + (Math.random() - 0.5) * 70, e.y + (Math.random() - 0.5) * 70, 6);
      }
      // 不再誤將擊殺視為單字掌握 STORE.rec
      if (isOfficialBoss && checkVictoryCondition()) startVictorySequence();

      // 融合系統：真 Boss 擊殺檢查繪馬掉落資格（必須 >= 360 秒）
      if (isOfficialBoss && window.FUSION && typeof window.FUSION.onBossDeath === "function") {
        window.FUSION.onBossDeath(e);
      }
    }

    defeatedEnemyDrop(e);

    // 冰晶碎裂：同一 volley 只爆一次，最多再命中 3 隻，不凍結、不遞迴。
    const volley = frozenAtDeath ? deathShatter : null;
    if (!fromShatter && volley && !volley.used) {
      volley.used = true;
      burst(e.x, e.y, "#bdf4ff", 14);
      let extra = 0;
      for (const foe of enemies) {
        if (extra >= 3) break;
        if (foe === e || foe.hp <= 0 || foe.shield || foe.type === "boss") continue;
        if (volley.hits.has(foe) || dist(e, foe) >= 105) continue;
        volley.hits.add(foe);
        extra++;
        hurt(foe, 2.5 * getEffectiveDmg(), false, true, "", "needle");
      }
    }

    if (isMis) {
      // 擊殺誤配妖怪驅散瘴氣，不呼叫 STORE.rec(true) 刷分
      say(`驅散誤配妖怪：${e.w.jp}＝${e.w.zh}`, e.x, e.y - 45, "#f3d9ff");
      RENDERER.triggerShake(7);
      AUDIO.breakShield();
      AUDIO.speak(e.w.jp);
    }
    return contactCue;
  }

  function defeatedEnemyDrop(e) {
    // 第二關 Normal 只有普通小怪改為 3 XP；Boss 與誤配妖仍為原數值。
    const normalXp = isRainPortNormalMode() || (STAGE.id === "sakura-pass" && MOB_DIFFICULTY === CFG.MOB_DIFFICULTY_PROFILES.sakuraNormal);
    const gemValue = normalXp && e.type !== "boss" && e.type !== "mis" ? 3 : 2;
    if (state === "play") dropGem(e.x+(Math.random()-.5)*28,e.y+(Math.random()-.5)*28,gemValue);
    FX.death(e.x,e.y,e.type === "mis" ? "#c98cff" : "#bce9ff",e.type === "boss");
  }

  function strikeOniSpectators(cast,damage,contact,knock,heavy) {
    window.NIGHT_TOWN_ONI_COMBAT.hitSpectators(enemies,cast,damage,contact,knock,heavy,(e,dmg,origin,push) => {
      if (e.x===origin.x && e.y===origin.y) {
        const angle = cast.dash?.angle ?? cast.angle ?? 0;
        origin = {x:e.x-Math.cos(angle),y:e.y-Math.sin(angle)};
      }
      knockback(e,push,origin);
      e.hp -= dmg;
      e.flash = .12;
      e.hitReactT = .14;
      e.hitReactDir = Math.sign(e.x-origin.x) || 1;
      RENDERER.spawnDamageNumber(dmg,e.x,e.y-25,false,"#ffffff");
      if (e.hp<=0) {
        rollCommonOilDrop(e);
        defeatedEnemyDrop(e);
      }
      else burst(e.x,e.y,"#ffe6aa",4);
    });
  }

  function dash() {
    if ((state !== "play" && state !== "victory" && state !== "roam") || dashCd > 0 || P.knockQueue?.length || bambooParryLocked()) return;
    const m = move();
    if (Math.hypot(m.x, m.y) < 0.1) {
      m.x = Math.cos(P.faceAng);
      m.y = Math.sin(P.faceAng);
    }
    dashDir = { x: m.x, y: m.y };
    P.faceAng = Math.atan2(m.y, m.x);
    dashT = 0.22;
    dashCd = Math.max(0.6, 1.8 - b.dash * 0.38);
    P.inv = Math.max(P.inv, 0.35);
    FX.dashTrail(P.x, P.y, dashDir.x, dashDir.y);
    RENDERER.triggerShake(3);
    AUDIO.dash();
    HAPTICS.dash();
  }

  // 燈油耗盡演出（秒）：提燈熄滅、BGM 淡出停止 → 黑暗中停留 2 秒 → 才進入結算。
  const LAMPOUT = { snuff: 0.8, dark: 2.0 };
  let lampSeq = null;
  const lampOutAmount = () => {
    if (!lampSeq) return 0;
    const k = Math.min(1, lampSeq.t / LAMPOUT.snuff);
    return k >= 1 ? 1 : Math.max(0, Math.min(1, k + Math.sin(lampSeq.t * 38) * 0.12 * (1 - k)));
  };

  function dismissCombatModals() {
    if (state === "fusion" && window.FUSION && typeof window.FUSION.cancelFusion === "function") {
      window.FUSION.cancelFusion();
    }
    if (state === "charmswap") {
      pendingCharmOffer = null;
      charmSwapIndex = 0;
      gpCharmDir = 0;
      charmSwapHits = [];
    }
  }

  function stopStageLabHazards() {
    if (!window.STAGE_ROUTE_LAYOUTS?.[STAGE.id]) return;
    if (STAGE.id === "bamboo-maze") window.BAMBOO_ART?.resetShootBursts();
    for (const e of enemies) {
      delete e.hazard;
      delete e.bambooRush;
      delete e.kyotoWarning;
      delete e.kyotoRally;
      delete e.kyotoShotWindup;
    }
  }

  function loseRun(reason = "oil-depleted") {
    if (perfStressActive) { oil = Math.max(oil, maxOil*.75); return; }
    if (unifiedLabRun) completeLabBattle("燈油耗盡");
    if (state === "lampout" || state === "lost") return;
    if (checkVictoryCondition()) {
      startVictorySequence();
      return;
    }
    closeDeliveryDiagnostics("run-lost");
    if (oniDuel) {
      clearOniBattle(oniDuel.boss);
      oniBreachWall = null;
      syncWorld(true);
    }
    oniDuel = null;
    sakuraWatchBoss = null;
    clearBambooParry();
    if (autoPlay) {
      autoPlay.death = { reason, lastHit: autoPlay.lastHit };
      autoPlay.terminalLate = { ...lateStats };
    }
    if (duelTelemetry) {
      const last = duelTelemetry.hits[duelTelemetry.hits.length - 1];
      duelTelemetry.terminal = {
        reason, elapsed: Number.isFinite(elapsed) ? elapsed : null,
        oil: Number.isFinite(oil) ? oil : null,
        lastHit: last ? { ...last } : null
      };
    }
    dismissCombatModals();
    stopStageLabHazards();
    inkTrail.reset(); sealNail.reset(); shikigami?.reset(); expansionSkills?.reset();
    bossCastStagger = { lastTelegraphAt: -99, lastActiveAt: -99 };
    mudZones = [];
    bossBanners = [];
    state = "lampout";
    lampSeq = { t: 0 };
    keys.clear(); heldCodes.clear();
    joy = null;
    bossQ = null;
    job = null;
    inter = null;
    enemyBullets = [];
    winds = []; ghosts = []; proj = []; needles = []; needleQueued = []; crosscuts = []; barrierPulses = []; sacredSanctuary = null; dragonShots = []; dragonScorches = []; splitblasts = []; duoShockwaves = []; inkfireMarks = [];
    fusionEffects = []; fusionEffects._idCounter = 0;
    AUDIO.fadeOutMusic(700);
    window.dispatchEvent(new Event('gamepause'));
  }

  function updateLampSequence(dt) {
    if (!lampSeq) return;
    lampSeq.t += dt;
    FX.update(dt);
    for (const tx of texts) { tx.y -= 32 * dt; tx.life -= dt; }
    texts = texts.filter(tx => tx.life > 0);
    if (lampSeq.t >= LAMPOUT.snuff + LAMPOUT.dark) {
      state = "lost";
      resetLateStats();
      endCooldown = 1.0;
    }
  }

  // 收尾演出時間軸（秒）：小怪定格、Boss 邊抖邊連環爆炸 → 最後大爆 → 小怪原地燃燒消失 → 曙光 → 曙光亮起 2 秒後結算。
  // Boss 先約 5.2 秒連續崩解，殘敵淡出約 1.6 秒，全部消失後再自由喘息 6 秒。
  const VICTORY = { explode: 5.2, ignite: 5.5, burn: 1.6, dawn: 7.1, dawnFade: 1.7, settle: 13.1 };
  const victoryDawn = () => victorySeq ? Math.max(0, Math.min(1, (victorySeq.t - VICTORY.dawn) / VICTORY.dawnFade)) : 0;

  function recordRunResult(won) {
    if (runSummary) return;
    const prevBest = STORE.getStageStats(STAGE.id).bestScore || 0;
    const story = window.STORY?.get?.(STAGE.id);
    runSummary = {
      score, delivered, prevBest, newBest: score > prevBest,
      ...(runHighlights ? {highlight:runHighlightText()} : {}),
      elapsedSeconds: elapsed, coinsEarned: runCoins, coinsHeld: STORE.coinBalance?.() || 0,
      goal: GOAL_DELIVERIES, stageName: STAGE.name, learning: learningSummary(),
      clearText: story?.clear || null, finalChapter: won && STAGE.id === "yomi",
      chapter: stageChapter(), chapterTitle: story?.chapterTitle || null, bossTitle: story?.bossTitle || null
    };
    STORE.finish(STAGE.id, score, delivered, won);
  }

  function startVictorySequence() {
    if (victorySeq || state !== "play") return;
    if (autoPlay) autoPlay.terminalLate = { ...lateStats };
    closeDeliveryDiagnostics("run-won");
    oilDrops.length = 0;
    if (oniDuel) {
      oniBreachWall = null;
      syncWorld(true);
    }
    oniDuel = null;
    sakuraWatchBoss = null;
    clearBambooParry();
    recordRunResult(true);
    stopStageLabHazards();
    const p = victoryBossPos || { x: P.x, y: P.y - 120 };
    // 最後被擊殺的正式 Boss 已死亡並移出戰場；留一個定格的演出分身，演出時讓它抖動並爆炸。
    const boss = victoryBossEnt ? {
      ...victoryBossEnt,
      x: p.x,
      y: p.y,
      hp: 1,
      max: 1,
      shield: false,
      dying: true,
      officialWaveBoss: false,
      isClone: true,
      flash: 0,
      slowT: 0
    } : null;
    enemies = enemies.filter(e => e.type !== "boss");
    if (boss) enemies.push(boss);
    victorySeq = {
      t: 0,
      katanaCoastTime: 0,
      bossX: p.x,
      bossY: p.y,
      boss,
      useFinalBossDeathSfx: !!victoryBossEnt?.final,
      blastT: 0,
      blasts: 0,
      bossGone: !boss,
      ignited: false,
      fireT: 0
    };
    inkTrail.coast(0);
    sealNail.coast(0);
    shikigami?.beginPeace();
    bossCastStagger = { lastTelegraphAt: -99, lastActiveAt: -99 };
    mudZones = [];
    bossBanners = [];
    state = "victory";
    // 停掉尚未出手的排隊攻擊。已經在場上的劍氣、飛行物與技能視覺留給和平步進收招。
    gems = [];
    needleQueued = [];
    bossQ = null;
    job = null;
    orders = [];
    inter = null;
    P.knockQueue = [];
    RENDERER.clearShake(); // 演出期間不震動整個畫面，只有 Boss 自己抖
    // Final-Boss explosions use only the dedicated recording.
  }

  function beginVictoryRoam() {
    if (state !== "won") return;
    state = "roam";
    endCooldown = 0;
    menuFocus = 0;
    keys.clear(); heldCodes.clear(); joy = null; gpMove = { x: 0, y: 0 };
  }

  function returnToSettlement() {
    if (state !== "roam") return;
    state = "won";
    endCooldown = 0;
    keys.clear(); heldCodes.clear(); joy = null; gpMove = { x: 0, y: 0 };
  }

  function coastVelocity(group, dt) {
    const keep = [];
    for (const fx of group) {
      const step = Number.isFinite(fx.life) ? Math.min(dt, Math.max(0, fx.life)) : dt;
      if (Number.isFinite(fx.vx)) fx.x += fx.vx * step;
      if (Number.isFinite(fx.vy)) fx.y += fx.vy * step;
      if (Number.isFinite(fx.age)) fx.age += step;
      if (Number.isFinite(fx.life)) fx.life -= dt;
      if (!(fx.life <= 0) && !fx.done) keep.push(fx);
    }
    return keep;
  }

  function coastKatanaWinds(dt) {
    victorySeq.katanaCoastTime += dt;
    if (!winds.length) return;
    winds = winds.filter(wave => {
      const speed = Math.hypot(wave.vx, wave.vy);
      const remaining = (wave.maxTravel || 720) - (wave.traveled || 0);
      if (!(wave.life > 0 && remaining > 0 && speed > 0)) return false;
      const step = Math.min(dt, wave.life, remaining / speed);
      wave.x += wave.vx * step;
      wave.y += wave.vy * step;
      wave.traveled = (wave.traveled || 0) + speed * step;
      wave.life = Math.max(0, wave.life - dt);
      return wave.life > 0 && step < remaining / speed;
    });
  }

  function coastGhosts(dt) {
    const keep = [];
    for (const spirit of ghosts) {
      if (spirit.dragon) {
        if (EVOLUTIONS.dragonStep(spirit, dt, P, null)) keep.push(spirit);
      } else if (EVOLUTIONS.move(spirit, dt, null, 10)) keep.push(spirit);
    }
    ghosts = keep;
  }

  function coastProj(dt) {
    const keep = [];
    for (const q of proj) {
      q.t += dt;
      if (q.stuck) {
        if (Number.isFinite(q.fuse)) q.fuse -= dt;
        if (q.fuse > 0) keep.push(q);
        continue;
      }
      if (Number.isFinite(q.vx)) q.x += q.vx * dt;
      if (Number.isFinite(q.vy)) q.y += q.vy * dt;
      if (Number.isFinite(q.life)) q.life -= dt;
      if (!(q.life <= 0)) keep.push(q);
    }
    proj = keep;
  }

  function coastDragonShots(dt) {
    const keep = [];
    for (const shot of dragonShots) {
      const impact = EVOLUTIONS.dragonFireballStep(shot, dt, [], null);
      if (!impact.impact && shot.life > 0) keep.push(shot);
    }
    dragonShots = keep;
  }

  function coastFusion(dt) {
    for (const fx of fusionEffects) {
      fx.burnAge = (fx.burnAge || 0) + dt;
      fx.progress = Math.min(1, fx.burnAge / (fx.life || 0.8));
      const warn = Number(fx.warn) || 0;
      fx.phase = fx.burnAge < warn ? "warn" : (fx.progress >= 0.8 ? "fade" : "active");
      if (fx.talismans) {
        for (const talisman of fx.talismans) {
          if (!Number.isFinite(talisman.fromX)) continue;
          const tr = Math.min(1, fx.burnAge / Math.max(0.001, talisman.delay || 0.001));
          talisman.x = talisman.fromX + (talisman.targetX - talisman.fromX) * tr;
          talisman.y = talisman.fromY + (talisman.targetY - talisman.fromY) * tr;
        }
      }
    }
    const kept = fusionEffects.filter(fx => {
      const ttl = fx.kind === "fusion_inkblade" ? (fx.burnDuration || 2.5) : (fx.life || 0.8);
      return (fx.burnAge || 0) < ttl;
    });
    kept._idCounter = fusionEffects._idCounter || 0;
    fusionEffects = kept;
  }

  function coastFoxOrbit(dt) {
    if (!(WL.fire > 0)) return;
    const fireSpec = resolveAttackSpec("fire", WL.fire, combatBuildState());
    fAng += dt * (fireSpec.angularSpeed || 0);
    fireEmitT -= dt;
    if (fireEmitT > 0) return;
    fireEmitT = 0.05;
    const count = fireSpec.count || 0;
    for (let i = 0; i < count; i++) {
      if (ghosts.some(p => p.fireAttack && p.life > 0 && p.slot === i)) continue;
      const a = fAng + (i * 6.283) / count;
      const rx = fireSpec.rx || 0, ry = fireSpec.ry || 0;
      SKILLFX.play("fire", "ember", WL.fire, {
        x: P.x + Math.cos(a) * rx, y: P.y + Math.sin(a) * ry, ang: a,
        vx: -Math.sin(a) * rx * (fireSpec.angularSpeed || 0),
        vy: Math.cos(a) * ry * (fireSpec.angularSpeed || 0)
      });
    }
  }

  function coastPeaceVisuals(dt) {
    coastKatanaWinds(dt);
    coastGhosts(dt);
    coastProj(dt);
    needles = coastVelocity(needles, dt);
    enemyBullets = coastVelocity(enemyBullets, dt);
    coastDragonShots(dt);
    dragonScorches = dragonScorches.filter(scorch => {
      if (scorch.birthFrame) { scorch.birthFrame = false; return true; }
      if (Number.isFinite(scorch.life)) scorch.life -= dt;
      if (Number.isFinite(scorch.delay)) scorch.delay -= dt;
      return scorch.life > 0;
    });
    barrierPulses = barrierPulses.filter(bp => (bp.delay -= dt) > 0);
    crosscuts = crosscuts.filter(cc => (cc.delay -= dt) > 0);
    splitblasts = splitblasts.filter(sb => (sb.delay -= dt) > 0);
    duoShockwaves = duoShockwaves.filter(sw => (sw.delay -= dt) > 0);
    inkfireMarks = inkfireMarks.filter(im => (im.delay -= dt) > 0);
    if (boomLv5BurstFx) boomLv5BurstFx = boomLv5BurstFx.filter(fx => (fx.life -= dt) > 0);
    coastFusion(dt);
    if (sacredSanctuary?.life > 0) {
      sacredSanctuary.life -= dt;
      if (sacredSanctuary.life <= 0) sacredSanctuary = null;
    }
    coastFoxOrbit(dt);
    inkTrail.coast(dt);
    sealNail.coast(dt);
    expansionSkills?.coast(dt, P, blocked);
  }

  function stepPeaceWorld(dt) {
    animElapsed += dt;
    playerAttackPoseT = Math.max(0, playerAttackPoseT - dt);
    playerHurtPoseT = Math.max(0, playerHurtPoseT - dt);
    dashT = Math.max(0, dashT - dt);
    dashCd = Math.max(0, dashCd - dt);
    P.inv = Math.max(0, P.inv - dt);
    const m = dashT > 0 ? dashDir : move();
    if (Math.hypot(m.x, m.y) > 0.05) P.faceAng = Math.atan2(m.y, m.x);
    const sp = dashT > 0 ? 780 : getEffectiveMoveSpeed();
    const steps = Math.max(1, Math.ceil(sp * dt / 9));
    for (let i = 0; i < steps; i++) {
      const nx = P.x + m.x * sp * dt / steps;
      const ny = P.y + m.y * sp * dt / steps;
      if (!blocked(nx, P.y)) P.x = nx;
      if (!blocked(P.x, ny)) P.y = ny;
    }
    syncWorld();
    const targetCamX = P.x - W / 2;
    const targetCamY = P.y - H / (2 * tiltK());
    const cam = RENDERER.getCam();
    RENDERER.setCam(cam.x + (targetCamX - cam.x) * Math.min(1, dt * 9),
      cam.y + (targetCamY - cam.y) * Math.min(1, dt * 9));
    if (keys.has("dash")) dash();
    coastPeaceVisuals(dt);
    shikigami?.stepPeace?.({ dt, player: P, blocked });
    FX.update(dt);
    SKILLFX.update(dt);
    for (const tx of texts) { tx.y -= 32 * dt; tx.life -= dt; }
    texts = texts.filter(tx => tx.life > 0);
    for (const r of rings) r.life -= dt;
    rings = rings.filter(r => r.life > 0);
    for (const bn of bossBanners) bn.life -= dt;
    bossBanners = bossBanners.filter(bn => bn.life > 0);
    mudZones = [];
  }

  function updateVictoryRoam(dt) {
    stepPeaceWorld(dt);
  }

  function updateVictorySequence(dt) {
    const v = victorySeq;
    if (!v) return;
    v.t += dt;
    const t = v.t;
    if (STAGE.id === "yomi" && t >= VICTORY.dawn && !v.endingStarted) {
      v.endingStarted = true;
      AUDIO.startStageEnding?.();
    }
    stepPeaceWorld(dt);

    if (!v.bossGone) {
      if (t < VICTORY.explode) {
        const rupture = Math.min(1, t / VICTORY.explode);
        v.boss.x = v.bossX + (Math.random() - 0.5) * (5 + rupture * 25);
        v.boss.y = v.bossY + (Math.random() - 0.5) * (4 + rupture * 18);
        v.boss.flash = Math.random() < (0.22 + rupture * 0.55) ? 0.14 : 0;
        v.boss.vanish = t > VICTORY.explode - 1.1 ? Math.max(0.04, (VICTORY.explode-t)/1.1) : 1;
        v.blastT -= dt;
        if (v.blastT <= 0) {
          v.blastT = Math.max(0.075, 0.22 - rupture * 0.14);
          const bx = v.bossX + (Math.random() - 0.5) * 90, by = v.bossY - 25 + (Math.random() - 0.5) * 80;
          burst(bx, by, Math.random() < 0.5 ? "#ffb74d" : "#ff5252", 14);
          rings.push({ x: bx, y: by, life: 0.35, maxL: 0.35, maxR: 70, color: "#ffcc80" });
          v.blasts++;
          // One authored burst for every visible rupture when the final Boss
          // is the concluding kill; non-final concluding kills do not replay
          // the dedicated final-boss death recording.
          if (v.useFinalBossDeathSfx && !hasStage58Audio()) AUDIO.finalBossDeath?.(0.38);
        }
      } else {
        v.bossGone = true;
        enemies = enemies.filter(e => e !== v.boss);
        burst(v.bossX, v.bossY, "#fff3b0", 90);
        burst(v.bossX, v.bossY, "#ff5252", 60);
        rings.push({ x: v.bossX, y: v.bossY, life: 0.8, maxL: 0.8, maxR: 240, color: "#fff3b0" });
        rings.push({ x: v.bossX, y: v.bossY, life: 0.55, maxL: 0.55, maxR: 150, color: "#ff8a65" });
        if (!(hasStage58Audio() && AUDIO.stageDefeatCue?.(v.useFinalBossDeathSfx) === true)) {
          if (v.useFinalBossDeathSfx) AUDIO.finalBossDeath?.();
          else AUDIO.bossDeath?.();
        }
      }
    }

    if (t >= VICTORY.ignite && v.bossGone) {
      const k = Math.min(1, (t - VICTORY.ignite) / VICTORY.burn);
      v.fireT -= dt;
      const emit = v.fireT <= 0;
      if (emit) v.fireT = 0.07;
      for (const e of enemies) {
        if (!e.burning) { e.burning = true; burst(e.x, e.y - 10, "#ff6d00", 10); }
        e.vanish = 1 - k;
        if (emit) burst(e.x + (Math.random() - 0.5) * 22, e.y - 8 - Math.random() * 22, Math.random() < 0.5 ? "#ff8a3d" : "#ffd54f", 3);
      }
      if (!v.ignited) {
        v.ignited = true;
        if (STAGE.id === "yomi") say("最後一封言靈已歸還", P.x, P.y - 63, "#ffe3ae");
      }
      if (k >= 1) enemies = [];
    }

    if (t >= VICTORY.settle) {
      state = "won";
      resetLateStats();
      AUDIO.stopBossMusic?.();
      endCooldown = 0.8;
    }
  }

  function pollGamepad() {
    if ((isPortrait() && state !== "overworld" && state !== "menu") || document.hidden) {
      gpMove = { x: 0, y: 0 };
      // 消耗遮罩期間的按鈕狀態，回橫向後需重新按下。
      const gp = navigator.getGamepads?.()?.find(g => g && g.connected);
      gpPrevButtons = gp ? gp.buttons.map(b => b.pressed) : [];
      return;
    }
    if (!navigator.getGamepads) {
      gpMove = { x: 0, y: 0 };
      gpPrevButtons = [];
      gpOverworldDir = "";
      return;
    }
    const gamepads = navigator.getGamepads();
    if (!gamepads) {
      gpMove = { x: 0, y: 0 };
      gpPrevButtons = [];
      gpOverworldDir = "";
      return;
    }
    const gp = Array.from(gamepads).find(g => g && g.connected);
    if (!gp) {
      gpMove = { x: 0, y: 0 };
      gpPrevButtons = [];
      gpOverworldDir = "";
      return;
    }

    // Controller activity can resume a visible page after a transient blur,
    // even if the player keeps moving instead of pressing the confirm button.
    if (gp.buttons.some((button, i) => button.pressed && !gpPrevButtons[i])) {
      AUDIO.unlockFromInput?.();
    }
    if (CONTROLS.isOpen()) {
      CONTROLS.gamepad(gp, gpPrevButtons);
      gpPrevButtons = gp.buttons.map(b => b.pressed);
      gpMove = { x: 0, y: 0 };
      return;
    }
    if (tutorial) {
      if (gp.buttons.some((b, i) => b.pressed && !gpPrevButtons[i]) || gp.axes.some(a => Math.abs(a) > 0.55)) inputMode = 'gamepad';
      const pressed = i => gp.buttons[i]?.pressed && !gpPrevButtons[i];
      if (pressed(12) || pressed(13) || pressed(14) || pressed(15)) tutorial.focus = 1 - tutorial.focus;
      if (pressed(1) || pressed(9)) closeTutorial(true);
      else if (pressed(0)) closeTutorial(tutorial.focus === 1);
      gpPrevButtons = gp.buttons.map(b => b.pressed); gpMove = { x: 0, y: 0 };
      return;
    }
    // 1. 蘑菇頭類比搖桿 (左搖桿 axes 0, 1) + 十字鍵 (buttons 12, 13, 14, 15)
    let ax = gp.axes[0] || 0;
    let ay = gp.axes[1] || 0;
    if (gp.buttons.some((b,i) => b.pressed && !gpPrevButtons[i]) || Math.abs(ax) > 0.55 || Math.abs(ay) > 0.55) inputMode = 'gamepad';
    if (Math.hypot(ax, ay) < 0.18) { ax = 0; ay = 0; }
    if (gp.buttons[14]?.pressed) ax = -1;
    if (gp.buttons[15]?.pressed) ax = 1;
    if (gp.buttons[12]?.pressed) ay = -1;
    if (gp.buttons[13]?.pressed) ay = 1;

    const norm = Math.hypot(ax, ay);
    gpMove = norm > 1 ? { x: ax / norm, y: ay / norm } : { x: ax, y: ay };

    // 2. 按鈕邊緣觸發判定 (Edge Trigger)
    const justPressed = i => gp.buttons[i]?.pressed && !gpPrevButtons[i];
    if (metaPanel && state === "menu" && !CONTROLS.isOpen()) {
      metaPanel.pad(justPressed);
      gpPrevButtons = gp.buttons.map(b => b.pressed);
      return;
    }

    if (state === "codex" && compendium) {
      const dir = Math.abs(ax) > Math.abs(ay)
        ? ax > .55 ? "right" : ax < -.55 ? "left" : ""
        : ay > .55 ? "down" : ay < -.55 ? "up" : "";
      const movement = dir !== compendiumStick ? dir : "";
      compendiumStick = dir;
      compendium.gamepad(justPressed, movement);
      gpPrevButtons = gp.buttons.map(b => b.pressed);
      gpMove = {x:0, y:0};
      return;
    }

    // 升級頁優先於一般遊戲按鍵。Xbox A 確認「焦點紙札」，Y 重抽；
    // B/X 不再錯誤地直接選第 2/3 張。搖桿需回中才可再次移動，防止連跳。
    if (state === "levelup") {
      const axis = Math.abs(ay) >= Math.abs(ax) ? ay : ax;
      const dir = axis > 0.55 ? 1 : axis < -0.55 ? -1 : 0;
      if (dir && dir !== gpLevelupDir) {
        levelupFocus = clamp(levelupFocus + dir, 0, Math.max(0, choices.length - 1));
      }
      gpLevelupDir = dir;
      if (justPressed(0)) { AUDIO.init(); pickUp(levelupFocus); }
      else if (justPressed(3)) reroll();
      gpPrevButtons = gp.buttons.map(b => b.pressed);
      gpMove = { x: 0, y: 0 };
      return;
    }
    gpLevelupDir = "";

    if (state === "fusion") {
      const axis = Math.abs(ax) >= Math.abs(ay) ? ax : ay;
      const dir = axis > 0.55 ? 1 : axis < -0.55 ? -1 : 0;
      if (dir && dir !== gpFusionDir) fusionMoveFocus(dir);
      gpFusionDir = dir;
      if (justPressed(0)) {
        fusionActivateFocused();
      } else if (justPressed(1) || justPressed(9)) {
        fusionCancelPanel();
      }
      gpPrevButtons = gp.buttons.map(b => b.pressed);
      gpMove = { x: 0, y: 0 };
      return;
    }
    gpFusionDir = 0;

    if (state === "charmswap") {
      const dir = ax > 0.55 ? 1 : ax < -0.55 ? -1 : 0;
      if (dir && dir !== gpCharmDir) charmSwapIndex = (charmSwapIndex + dir + CHARM_SLOT_MAX) % CHARM_SLOT_MAX;
      gpCharmDir = dir;
      if (justPressed(0)) resolveCharmSwap("confirm");
      else if (justPressed(1)) resolveCharmSwap("cancel");
      gpPrevButtons = gp.buttons.map(b => b.pressed);
      gpMove = { x: 0, y: 0 };
      return;
    }
    gpCharmDir = 0;

    if (state === "overworld") {
      let dir = "";
      if (Math.abs(ax) > Math.abs(ay) && Math.abs(ax) > 0.55) dir = ax > 0 ? "right" : "left";
      else if (Math.abs(ay) > 0.55) dir = ay > 0 ? "down" : "up";
      if (dir && dir !== gpOverworldDir) {
        if (dir === "left") moveOverworld(-1, 0);
        else if (dir === "right") moveOverworld(1, 0);
        else if (dir === "up") moveOverworld(0, -1);
        else if (dir === "down") moveOverworld(0, 1);
      }
      gpOverworldDir = dir;
    } else {
      gpOverworldDir = "";
    }

    const buttons = menuButtons();
    if (buttons) {
      const dir = Math.abs(ax) > Math.abs(ay) ? (ax > 0.55 ? 1 : ax < -0.55 ? -1 : 0) : (ay > 0.55 ? 1 : ay < -0.55 ? -1 : 0);
      if (dir && dir !== gpMenuDir) moveMenu(dir);
      gpMenuDir = dir;
      if (state === "menu" && justPressed(3)) {
        AUDIO.toggleMute();
        if (!AUDIO.isMuted()) AUDIO.unlockFromInput?.();
      } else if (state === "menu" && justPressed(9)) {
        // Standard controller Menu/Start always enters the journey map.
        AUDIO.unlockFromInput?.();
        activateWithFeedback("start");
      } else if (justPressed(0)) {
        AUDIO.unlockFromInput?.();
        activateWithFeedback(buttons[menuFocus]?.id || "start");
      }
      else if (justPressed(1) || justPressed(9)) { if (quitConfirm) activateMenu('exit-cancel'); else if (state === 'pause') togglePause(); else if (state === 'won') activateMenu('world'); else if (state === 'lost') activateMenu('menu'); }
      else if (justPressed(8) && !quitConfirm) activateMenu('codex');
      gpPrevButtons = gp.buttons.map(b => b.pressed);
      return;
    }
    gpMenuDir = '';

    // A 鍵 (Button 0)：遊戲中互動（升級選卡已在上方獨立處理）
    if (justPressed(0)) {
      AUDIO.unlockFromInput?.();
      if (state === "overworld") confirmOverworld();
      else if (state === "play" && inter) interact();
    }

    // B 鍵 (Button 1): 衝刺
    if (justPressed(1)) {
      if (state === "overworld") requestOverworldExit();
      else if (state === "play" || state === "victory" || state === "roam") dash();
    }


    // 手把重開奧義確認面試：Y 鍵 (Button 3) 或 X 鍵 (Button 2 且無委託提示時)
    if (state === "play" && window.FUSION && typeof window.FUSION.getState === "function") {
      const fState = window.FUSION.getState();
      if (fState.state === "held" && (justPressed(3) || (justPressed(2) && !job))) {
        if (openFusionPanel()) {
          gpPrevButtons = gp.buttons.map(b => b.pressed);
          return;
        }
      }
    }

    // Boss 答題專用：LB / RB / Y；保留 A 取貨、B 衝刺、X 提示。
    if (state === "play" && bossQ && !job?.reading) {
      if (justPressed(4)) answerBoss(0);
      else if (justPressed(5)) answerBoss(1);
      else if (justPressed(3) && bossQ.ans.length > 2) answerBoss(2);
    }
    if (metaGauge && !bossQ && justPressed(3)) castMeta();

    // Start 鍵 (Button 9): 暫停開關
    if (justPressed(9)) {
      if (state === "roam") returnToSettlement();
      else if (state === "play" || state === "pause") togglePause();
    }

    // Select 鍵 (Button 8): 圖鑑開關
    if (justPressed(8)) {
      if (state === "codex") {
        state = codexBack;
      } else if (state === "pause" || state === "menu" || state === "overworld") {
        openCodex();
      }
    }

    // 圖鑑：LB / RB 切換頁籤；十字鍵左右翻單字頁；B 返回。
    if (state === "codex") {
      if (justPressed(4)) {
        selectCodex('cards');
      } else if (justPressed(5)) {
        selectCodex('words');
      }
      if (justPressed(14)) selectCodex('prev');
      else if (justPressed(15)) selectCodex('next');
      if (justPressed(1)) {
        state = codexBack;
      }
    }

    gpPrevButtons = gp.buttons.map(b => b.pressed);
  }

  function move() {
    if (joy) {
      const n = Math.hypot(joy.dx, joy.dy);
      return n < 0.12 ? { x: 0, y: 0 } : { x: joy.dx, y: joy.dy };
    }
    if (Math.hypot(gpMove.x, gpMove.y) > 0.15) {
      return gpMove;
    }
    const x = +keys.has("r") - +keys.has("l");
    const y = +keys.has("d") - +keys.has("u");
    const n = Math.hypot(x, y);
    return n ? { x: x / n, y: y / n } : { x: 0, y: 0 };
  }

  const sealQuiz = window.BOSS_SEAL_QUIZ;
  function mkQ(bs) {
    const needsIntro = bs.introduced === false;
    const level = STORE.data.m[bs.word.jp]?.box || 0;
    const path = window.DELIVERY_MEDIA?.pathForWord("audio",bs.word.jp);
    const quiz = sealQuiz.create(bs.word,answerChoices(bs.word),level,path,needsIntro);
    quiz.wasAssisted = !!bs.wasAssisted;
    quiz.stageId = bs.stageId;
    return quiz;
  }

  function clearOniBattle(boss) {
    oilDrops.length = 0;
    if (oniR4) window.VIEWPORT?.setNightRecoveryZoom?.(1);
    delete boss.hazard;
    delete boss.oniBasic;
    delete boss.oniBreachPending;
    delete boss.oniBreachDone;
    delete boss.oniWallRetryAt;
    delete boss.oniFinalePending;
    delete boss.oniFinale;
    delete boss.oniSmash;
    delete boss.oniDuelFocus;
    delete boss.oniPillar;
    boss.slamT = boss.slamRecoverT = 0;
  }

  function oniRecoveryBoss() {
    const boss = oniR4 && oniDuel?.boss;
    return boss && boss.hp>0 && !boss.dying && ["oniExhausted","oniDown"].includes(boss.hazard?.kind) ? boss : null;
  }

  function placeOniChaseReview(boss,offset) {
    const rows = solids.filter(s => s.houseId &&
      Math.hypot((s.x0+s.x1)/2-P.x,(s.y0+s.y1)/2-P.y) < 540);
    rows.sort((a,b) => Math.hypot(a.x0-P.x,a.y0-P.y)-Math.hypot(b.x0-P.x,b.y0-P.y));
    for (const wall of rows) {
      const y = (wall.y0+wall.y1+offset)/2, left = wall.x0-70, right = wall.x1+70;
      if (blocked(left,y-offset,16) || blocked(right,y,18) ||
          !blocked(right,y-offset,16,left,y-offset)) continue;
      Object.assign(P,{x:right,y});
      Object.assign(boss,{x:left,y:y-offset,attackCd:Math.max(boss.attackCd,8)});
      syncWorld();
      RENDERER.setCam(P.x-W/2,P.y-H/(2*tiltK()));
      return;
    }
  }

  // Approved public wave raster; existing painted tide is the explicit fallback.
  let harborTsunamiArt,harborTideBody,harborWaveLoop,harborWarnRing;
  function prepareHarborTsunamiArt(){
    if(!harborWarnRing){
      harborWarnRing=new Image();harborWarnRing.decoding="async";
      harborWarnRing.src="assets/img/vfx/enemies/ikari-umibozu/ikari-umibozu__warning-ring.webp";
    }
    if(harborTsunamiArt)return;
    harborTsunamiArt=new Image();harborTsunamiArt.decoding="async";
    harborTsunamiArt.src="assets/img/stages/rain-port/bosses/ikari-umibozu/vfx/ikari-umibozu__four-way-tsunami.webp";
    // Grok is the player-selected main wave; AGY remains a comparison.
    const candidate=window.DEV_MODE?.isDevMode?.(location)?new URLSearchParams(location.search).get("harborWaveArt")||"grok":"grok";
    if(candidate==="grok"||candidate==="agy"){
      harborWaveLoop=new Image();harborWaveLoop.decoding="async";
      harborWaveLoop.src=candidate==="agy"?"art/dev-runtime/img/vfx/enemies/ikari-umibozu/ikari-umibozu__tsunami-loop-agy.webp":"assets/img/stages/rain-port/bosses/ikari-umibozu/vfx/ikari-umibozu__tsunami-loop.webp";
    }
  }
  function harborLoopReady(){
    return harborWaveLoop?.naturalWidth===1536&&harborWaveLoop.naturalHeight===2048;
  }
  // All rain-port bosses use the same approved safe-lane wave presentation.
  // Keep the legacy renderer as a genuine load-failure fallback only.
  function usesHarborTideArt(h){
    return STAGE.id==="rain-port"&&h?.kind==="tide"&&
      (h.phase==="active"||h.phase==="recovery")&&
      (harborLoopReady()||harborTsunamiArt?.naturalWidth>0);
  }
  function drawHarborLoop(age,x,y,w,h,c=ctx){
    if(!harborLoopReady())return false;
    const frame=Math.floor(Math.max(0,age)*8)%8;
    c.drawImage(harborWaveLoop,(frame%2)*768,Math.floor(frame/2)*512,768,512,x,y,w,h);
    return true;
  }
  // R4: feather only cut edges, using the original wave pixels. Disjoint
  // opacity bands leave the source crest and true dry lane untouched.
  // No offscreen full-screen texture or foreign shore-wave overlays.
  function paintHarborCutEdges(strip,cutouts,paint){
    const pad=24;
    const cuts=cutouts.filter(r=>r.x1+pad>strip.x0&&r.x0-pad<strip.x1&&r.y1+pad>strip.y0&&r.y0-pad<strip.y1);
    const rect=(r,p=0)=>ctx.rect(r.x0-p,r.y0-p,r.x1-r.x0+2*p,r.y1-r.y0+2*p);
    const exclude=p=>{
      for(const r of cuts){
        ctx.beginPath();rect(strip,1);rect(r,p);ctx.clip("evenodd");
      }
    };
    ctx.save();ctx.beginPath();rect(strip);ctx.clip();
    if(!cuts.length){paint();ctx.restore();return;}
    // Bands partition the wet region: no overlapping paints or extra
    // opacity on the natural breaking edge away from cutouts.
    for(const [inner,outer,alpha] of [[0,6,.18],[6,12,.42],[12,18,.67],[18,24,.87],[24,null,1]]){
      ctx.save();
      if(outer!==null){ctx.beginPath();for(const r of cuts)rect(r,outer);ctx.clip();}
      exclude(inner);
      ctx.globalAlpha*=alpha;paint();ctx.restore();
    }
    ctx.restore();
  }
  function getHarborTideBody(){
    const img=harborTsunamiArt;if(!img?.naturalWidth)return null;
    if(harborTideBody)return harborTideBody;
    const c=document.createElement("canvas");c.width=768;c.height=512;
    const g=c.getContext("2d");
    g.drawImage(img,0,0,c.width,c.height);
    // One cached raster mask, not a per-frame dynamic texture.
    g.globalCompositeOperation="destination-in";
    const grad=g.createLinearGradient(0,0,c.width,0);
    grad.addColorStop(0,"transparent");grad.addColorStop(.19,"rgba(0,0,0,.58)");grad.addColorStop(.39,"black");grad.addColorStop(1,"black");
    g.fillStyle=grad;g.fillRect(0,0,c.width,c.height);
    harborTideBody=c;return c;
  }
  function stepHarborTsunami(boss,dt,options) {
    const wave=window.HARBOR_TSUNAMI;
    const owned=["harborTsunami","harborChase","harborDive"];
    if(!wave || boss.hp<=0 || boss.dying){
      wave?.releaseDive(boss);
      return owned.includes(boss.hazard?.kind)?{}:null;
    }
    if(boss.shield || options.paused){
      if(boss.hazard?.kind==="harborDive")wave.syncDive(boss);
      return owned.includes(boss.hazard?.kind)?{}:null;
    }
    const band=wave.phaseBand(boss);
    if((boss.harborBand||1)<band)pushBossBanner(band===2?"港王・第二階段":"港王・第三階段","#ffe2ac");
    boss.harborBand=band;
    let h=boss.hazard, started=false;
    if(!h && !options.playerForcedMove && (boss.attackCd||0)<=dt){
      const next=wave.dueSpecials(boss,elapsed,P)[0];
      const cam=RENDERER.getCam(),v=worldViewBounds();
      const view={x0:cam.x+v.left,x1:cam.x+v.right,y0:cam.y+v.top,y1:cam.y+v.bottom};
      if(next==="chase"){
        h=wave.planChase(P,view,runBounds,options,window.BOSS_AI.walkingExit);
        if(h){boss.hazard=h;started=true;AUDIO.rainPortTideWarn?.();}
        else boss.harborChaseAt=elapsed+3;
      }else if(next==="tsunami"){
        h=wave.plan(P,view,solids.filter(s=>s.houseId!=null),{...options,config:{thickness:120,margin:500,fullSpan:true,shadowTilt:tiltK()}},window.BOSS_AI.walkingExit);
        if(h){boss.hazard=h;started=true;prepareHarborTsunamiArt();AUDIO.rainPortTideWarn?.();}
        else boss.harborTsunamiAt=elapsed+3;
      }else if(next==="dive"){
        h=wave.planDive(boss,P,options);
        if(h){boss.hazard=h;started=true;prepareHarborTsunamiArt();pushBossBanner("水遁・潛影突襲","#d7f6ff");AUDIO.rainPortVortexWarn?.();}
        else boss.harborDiveAt=elapsed+3;
      }
    }
    if(!owned.includes(h?.kind)){wave.syncDive(boss);return null;}
    if(h.kind==="harborDive"){
      const before=h.phase;
      const result=wave.stepDive(h,boss,P,dt,options);
      wave.syncDive(boss);
      if(before!=="warn"&&h.phase==="warn")pushBossBanner("水遁・離開出水點！","#d7f6ff");
      if(before==="warn"&&h.phase!=="warn")AUDIO.rainPortVortexPillar?.();
      const wind=(h.phase==="submerge"?h.submerge:h.phase==="warn"?h.warn:0);
      boss.slamT=wind?Math.max(0,wind-h.t):0;
      boss.slamRecoverT=h.phase==="recovery"?Math.max(0,h.recover-h.t):0;
      if(result.finished){
        wave.releaseDive(boss);
        boss.attackCd=.35;
        boss.harborDiveAt=elapsed+wave.cadence(boss).dive;
        boss.harborDiveReadyAt=elapsed+4;
      }
      return {started,finished:!!result.finished,hit:result.hit};
    }
    const chase=h.kind==="harborChase";
    const beep=wave.warningPulse(h);
    if(beep!==null)AUDIO.harborTsunamiBeep?.(beep);
    const before=h.phase;
    const cam=RENDERER.getCam(),v=worldViewBounds();
    const liveView={x0:cam.x+v.left,x1:cam.x+v.right,y0:cam.y+v.top,y1:cam.y+v.bottom};
    const result=wave.advance(h,dt,P,s=>{
      if(chase)return; // B1 retains its unique XP-loss mechanic.
      wave.sweepEntities(s,enemies,gems,{
        onMob:(mob,d)=>{
          if(!mob.oniSpectator)return;
          knockback(mob,350,{x:mob.x-d.x,y:mob.y-d.y});
          const damage=mob.type==="tank"?Math.min(200,.65*mob.max):Math.max(200,mob.max);
          mob.hp-=damage;mob.flash=.12;
          if(mob.hp<=0){rollCommonOilDrop(mob);defeatedEnemyDrop(mob);}
        },
        onGem:(gem,d)=>{if(!gem.harborWash){
          gem.harborWash={dx:d.x,dy:d.y,life:1.05};
          h.washedXP=(h.washedXP||0)+gem.v;
        }}
      });
    },liveView);
    if(before==="telegraph"&&h.phase!=="telegraph")AUDIO.rainPortTideImpact?.();
    boss.slamT=h.phase==="telegraph"?Math.max(0,h.warning-h.t):0;
    boss.slamRecoverT=h.phase==="recovery"?Math.max(0,h.recovery-h.t):0;
    if(result.finished){
      const gap=wave.cadence(boss);
      if(h.washedXP>0)pushBossBanner("海嘯沖失靈玉・經驗 −"+h.washedXP,"#b9e8ff");
      delete boss.hazard;boss.attackCd=gap.attackCd;
      if(chase)boss.harborChaseAt=elapsed+gap.chase;
      else boss.harborTsunamiAt=elapsed+gap.tsunami;
    }
    const [dx,dy]=h.direction==="right"?[1,0]:h.direction==="left"?[-1,0]:h.direction==="down"?[0,1]:[0,-1];
    return {started,finished:result.finished,hit:result.hit?{damage:24,kind:h.kind,x:P.x,y:P.y,knock:{dx,dy,remaining:chase?180:150,duration:.25}}:null};
  }

  const isSakuraFinalWatchBoss = boss => STAGE.id === "sakura-pass" && boss?.type === "boss" &&
    boss.stageId === "sakura-pass" && boss.officialWaveBoss === true && boss.final === true &&
    boss.bossIndex === 3 && !boss.isClone && !boss.clone && !boss.isSummon && !boss.summon;
  const sakuraWatchActive = () => !!sakuraWatchBoss && sakuraWatchBoss.hp > 0 &&
    !sakuraWatchBoss.dying && !sakuraWatchBoss.shield && sakuraWatchBoss.quizzed === true || !!(sakuraCrowdBoss?.boss && sakuraCrowdBoss.boss.hp > 0 && !sakuraCrowdBoss.boss.dying && sakuraCrowdBoss.boss.stageId === "sakura-pass");
  function beginSakuraFinalWatch(boss) {
    const combat = window.NIGHT_TOWN_ONI_COMBAT;
    if (!isSakuraFinalWatchBoss(boss) || !combat?.joinCrowd || boss.hp <= 0 || boss.dying ||
        boss.shield || !boss.quizzed || perfStressActive || bossMechanicsGate || allBossDuel ||
        sakuraBossTrial || unifiedLabRun || expansionLabRound) return;
    if (sakuraWatchBoss === boss) return;
    sakuraWatchBoss = boss;
    surgeWarningT = 0;
    surgePendingCount = 0;
    for (const e of enemies) {
      if (e.type === "boss" || e.hp <= 0 || e.dying) continue;
      combat.joinCrowd(e, Math.random, true, 1.5);
    }
    enemyBullets = enemyBullets.filter(eb => eb.bossHazard || eb.shooter?.type === "boss");
  }

  const bambooBrLabGate = () => (classroom && STAGE.id === "bamboo-maze") || !!(window.DEV_MODE?.isBambooBRBossLabHD2D?.(window.location) &&
    window.DEV_MODE?.bossMechanicsEnabled?.(window.location));
  const bambooBrRoute = e => bambooBrLabGate() && STAGE.id === "bamboo-maze" && e?.type === "boss" &&
    e.bossIndex === 3 && e.final === true && e.officialWaveBoss === true &&
    !e.isClone && !e.clone && !e.isSummon && !e.summon && !unifiedLabRun?.config.bossMove;
  const bambooV6 = () => (classroom && STAGE.id === "bamboo-maze" && enemies.some(bambooBrRoute)) || unifiedLabRun?.config.trial?.id==="bambooParryV6";
  const bambooV5 = () => bambooV6() || unifiedLabRun?.config.trial?.id==="bambooParryV5";
  const bambooV4 = () => bambooV5() || unifiedLabRun?.config.trial?.id==="bambooParryV4";
  const bambooParryWanted = e => bambooBrRoute(e) && (classroom || (unifiedLabRun?.config.stage === "bamboo-maze" &&
    unifiedLabRun.config.wave === 4 && (bambooV4() || unifiedLabRun.config.trial?.id === "bambooParry")));
  const bambooParryLive = () => {
    if (!bambooParryCtl.size || !bambooBrLabGate() || (!bambooV4() && unifiedLabRun?.config.trial?.id !== "bambooParry")) return null;
    const boss = enemies.find(e => bambooParryWanted(e));
    return boss ? bambooParryCtl.get(boss) || null : null;
  };
  function bambooSealed() {
    return bambooParryCtl.size>0 && !!bambooParryLive()?.stones.length;
  }
  function bambooKatanaClamped() {
    if (!(WL.katana > 0)) return false;
    const parry = bambooParryLive();
    if (parry?.v5) return parry.stones.length > 0;
    return bambooV5() && unifiedLabRun && !unifiedLabRun.config.quiz && !devBattleLedger;
  }
  function effectiveKatanaLevel() {
    if (!(WL.katana > 0)) return 0;
    return bambooKatanaClamped() ? 1 : WL.katana;
  }
  function bambooParryLocked() {
    return bambooParryCtl.size>0 && !!bambooParryLive()?.playerPhase;
  }
  function clearBambooParry() {
    for(const e of bambooParryCtl.keys()) bambooParryReset(e);
  }
  function bambooParryReset(e) {
    const ctl = bambooParryCtl.get(e);
    if (ctl) {
      if(ctl.v4) AUDIO.bambooParryCue?.("cancel");
      ctl.reset(); bambooParryCtl.delete(e);
      delete e.trialPose;
      if (e.hazard?.parryCharge || e.hazard?.parryRecovery) delete e.hazard;
    }
  }
  function bambooParrySnapshot() {
    const ctl = bambooParryLive();
    if (!ctl) return null;
    const st = ctl.state;
    return { phase: st.recoil>0 ? "stagger" : st.phase, shots: st.shots.length, returns: st.returns,
      playerPhase:ctl.playerPhase, knockdownT:ctl.knockdownT, volley:st.volley, round:st.round, lastDamage:ctl.lastDamage || 0,
      ...(ctl.v5 ? {
        version:ctl.v6 ? 6 : 5, impact:st.impact, katanaLevel:effectiveKatanaLevel(), katanaOriginalLevel:WL.katana,
        sealIntro:ctl.sealIntro, unsealOutro:ctl.unsealOutro, crumbling:ctl.crumbling.length,
        ...(ctl.v6 ? {
          impactPhase:st.impactPhase, impactHold:st.impactHold, wallSlam:st.wallSlam,
          guardActive:st.guardActive
        } : {}),
        stones:ctl.stones.map(({id,x,y,hp,maxHp,stage,hits,zone,region})=>({id,x,y,hp,maxHp,stage,hits,...(region?{region}:{}),zone:{...zone}}))
      } : ctl.v4 ? {version:4,impact:st.impact,stones:ctl.stones.map(({x,y,hp})=>({x,y,hp}))} : {}),
      events: (ctl._events || []).slice(-6) };
  }
  function bambooParryBladeHit(reach, faceAng, arc) {
    return bambooParryLive()?.bladeReady(P,faceAng,reach,arc) || false;
  }
  function syncBambooParryHazard(e, ctl) {
    const st = ctl.state;
    const charge = st.phase === "charge" && st.lock;
    const load = charge ? Math.max(0,1 - st.left / st.duration) : 0;
    const {snap,recoil} = st;
    // Same raster pose channel as Boss Lab. Brace, draw back, then release.
    if (ctl.v6 && st.impactPhase === "hold") {
      // Stage 2: ~0.30s in-place impact brace, deep back-lean & violent high-frequency tremble.
      const u = 1 - Math.max(0, Math.min(1, st.impact));
      const dirX = st.impactDir?.x ?? 1;
      const tremor = Math.sin(elapsed * 110) * (11.5 - 2.5 * u);
      const tremorY = Math.cos(elapsed * 94) * (4.0 - u);
      e.trialPose = {
        lean: -.46 - .06 * Math.sin(u * Math.PI),
        squash: .74 + .05 * Math.sin(u * 26),
        stretchX: 1.15 - .04 * u,
        shakeX: tremor * (dirX >= 0 ? 1 : -1),
        shakeY: tremorY
      };
    } else if (ctl.v6 && st.impactPhase === "launch") {
      // Stage 3: explosive knockback flight posture.
      e.trialPose = { lean: -.38, squash: .90, stretchX: .94, shakeX: 0, shakeY: 0 };
    } else if (ctl.v6 && st.impactPhase === "wall") {
      // Stage 4: wall-slam crunch & damped shock tremor.
      const w = Math.max(0, Math.min(1, (st.wallSlam || 0) / (st.wallSlamMax || .48)));
      e.trialPose = {
        lean: -.50 * w,
        squash: 1 - .26 * w,
        stretchX: 1 + .18 * w,
        shakeX: Math.sin(elapsed * 85) * 9 * w,
        shakeY: Math.cos(elapsed * 78) * 3.5 * w
      };
    } else if (st.impact>0) e.trialPose={lean:-.34, squash:.7+.1*(1-st.impact)};
    else if (recoil > 0) e.trialPose = {lean:-.25*recoil, squash:1-.16*recoil};
    else if (snap > 0) e.trialPose = {lean:.22*snap, squash:1+.12*snap};
    else if (charge) {
      const brace=load<.2 ? Math.sin(Math.PI*load/.2) : 0;
      e.trialPose={lean:.07*brace-.17*load, squash:1-.09*brace-.13*load};
    }
    else delete e.trialPose;
    if (charge) {
      const h = e.hazard?.parryCharge ? e.hazard : {kind:"bambooShoots",phase:"telegraph",parryCharge:true,
        zones:[{rx:28,ry:28}]};
      h.x=h.zones[0].x=st.lock.x;
      h.y=h.zones[0].y=st.lock.y;
      h.remaining=st.left;
      h.warningDuration=st.duration;
      e.hazard=h;
    } else if (st.phase==="recover" || st.phase==="flight" || st.impactPhase || (!ctl.v4 && ctl.playerPhase)) {
      e.hazard={kind:"bambooShoots",phase:"recovery",parryRecovery:true,
        x:e.x,y:e.y,remaining:st.left,zones:[]};
    } else delete e.hazard;
    e.pose = !recoil && (charge || snap>0) ? "attack" : "idle";
  }
  function stepBambooParry(e, ctl, dt, options, flags) {
    const out = ctl.step(P, dt, {
      playerWalkSpeed: options.playerWalkSpeed,
      paused: !!options.paused,
      reading: !!options.reading, frozen: !!options.frozen,
      interrupted: !!(flags.knocked || flags.revealing || bossCurseRemaining>0),
      inv: P.inv
    });
    const result = { hit: null, started: false, finished: false };
    if (!out || out.event==="reset") { bambooParryReset(e); return result; }
    ctl._events = [...(ctl._events || []), ...(out.events || []).map(item => item.event)].slice(-12);
    if (out.hit) result.hit = out.hit;
    if (out.started || out.event === "charge") result.started = true;
    if (ctl.v5 && ctl.sealIntro > 0) P.inv = Math.max(P.inv, 0.25);
    for (const item of out.events || []) {
      if(ctl.v4 && ["disengage","displaced","blocked-spawn"].includes(item.event)) AUDIO.bambooParryCue?.("cancel");
      if(item.event==="seal-hit" || item.event==="seal-break") {
        const broken=item.event==="seal-break";
        if (ctl.v5) {
          if (item.damage > 0) {
            RENDERER.spawnDamageNumber(item.damage, item.x, item.y - 68, !!item.crit,
              item.crit ? "#ffcc00" : "#fff2cc", false);
          }
          if (broken) {
            burst(item.x, item.y - 24, "#ffdf9e", item.allBroken ? 32 : 22);
            RENDERER.triggerShake(item.allBroken ? 8 : 5.5);
            AUDIO.bambooParryCue?.("boss-wall");
            if (item.allBroken) {
              P.inv = Math.max(P.inv, 1.0);
              AUDIO.bambooParryCue?.("unseal");
              AUDIO.breakShield?.();
              HAPTICS.shield?.();
              burst(P.x, P.y - 24, "#ffe7a0", 26);
              pushBossBanner("三重封印破除・全技能恢復", "#ffe8a8");
            } else {
              pushBossBanner("石碑崩解・尚餘 " + item.remaining + " 座", "#ffe2ac");
            }
          } else {
            burst(item.x, item.y - 36, item.crit ? "#ffe49e" : "#d8c8a8", item.crit ? 10 : item.cracked ? 9 : 5);
            RENDERER.triggerShake(item.crit ? 3.5 : item.cracked ? 3 : 1.8);
            if (item.cracked || item.crit) AUDIO.bambooParryCue?.("seal-crack");
          }
        } else {
          burst(item.x,item.y,"#ffdf9e",broken?24:9);
          RENDERER.triggerShake(broken?5:2);
          AUDIO.bambooParryCue?.(broken?"boss-wall":"deflect");
          if(broken) pushBossBanner(item.remaining ? "碎碑・尚餘 "+item.remaining+" 座" : "結界破除・全技能恢復","#ffe2ac");
          else say("再斬一刀",item.x,item.y-102,"#ffe2ac");
        }
      } else if(ctl.v4 && item.event==="charge") {
        AUDIO.bambooParryCue?.("charge");
      } else if (item.event === "fire") {
        AUDIO.bambooParryCue?.(ctl.v4?"burst":item.event);
        e.attackT = .09;
        burst(item.x,item.y,"#d8f9a5",11);
      } else if (item.event === "guard-arm" && ctl.v6) {
        playerAttackPoseT = Math.max(playerAttackPoseT, .14);
      } else if(item.event==="deflect") {
        AUDIO.bambooParryCue?.(item.event);
        if (!bambooParryLocked()) RENDERER.triggerHitStop(.046);
        RENDERER.triggerShake(4);
        burst(item.x,item.y,"#ffe08a",11);
        const effK = effectiveKatanaLevel();
        if (ctl.v6) {
          playerAttackPoseT = Math.max(playerAttackPoseT, .28);
          window.PLAYER_V3_LIVE?.restartAttack?.();
          const kSpec = resolveAttackSpec("katana", effK, combatBuildState(), {faceAng: item.faceAng});
          const edge = kSpec.nearSlash?.reach || kSpec.reach;
          SKILLFX.play("katana", "swing", Math.min(4, effK), {x: P.x, y: P.y, ang: item.faceAng, reach: edge});
          AUDIO.slash(effK);
        }
        SKILLFX.play("katana","hit",effK,{x:item.x,y:item.y,ang:item.faceAng});
      } else if(item.event==="boss-launch" && ctl.v6) {
        // Stage 3: explosive knockback launch burst right after 0.30s in-place impact hold.
        burst(item.x, item.y, "#ffe59e", 28);
        RENDERER.triggerShake(9.5);
        e.flash = Math.max(e.flash || 0, .18);
        AUDIO.bambooParryCue?.("burst");
        window.BAMBOO_ART?.addShootBurst({x: item.x, y: item.y, rx: 58}, elapsed);
      } else if(item.event==="boss-wall") {
        burst(item.x,item.y,"#e2cb95",ctl.v6?36:ctl.v4?30:14);
        RENDERER.triggerShake(ctl.v6?11:ctl.v4?9:3);
        if(ctl.v4) {
          e.flash=ctl.v6?.22:.14;
          AUDIO.bambooParryCue?.("boss-wall");
          window.BAMBOO_ART?.addShootBurst({x:item.x,y:item.y,rx:ctl.v6?74:62},elapsed);
          say("撞壁失衡",item.x,item.y-80,"#ffe2ac");
        }
      } else if (item.event === "boss-hit") {
        const before=e.hp;
        // Fixed damage bypasses wolf armor break. The W4 encounter has no
        // Oni pillar. Keep the normal shield, death, number and ledger path.
        hurt(e, item.damage, false, false, "bambooReturn", "katana", true);
        if (e.hp>=before) continue;
        ctl.lastDamage=before-Math.max(0,e.hp);
        AUDIO.bambooParryCue?.(item.event);
        if (ctl.v6) {
          // Stage 1: brief hitstop (strictly guarded against player knockdown!) before 0.30s in-place brace.
          if (!bambooParryLocked()) RENDERER.triggerHitStop(.055);
          burst(item.x,item.y,"#ffda84",26);
          RENDERER.triggerShake(6.5);
          e.flash=.28;
          window.BAMBOO_ART?.addShootBurst({x:item.x,y:item.y,rx:42},elapsed);
          if (e.hp>0) pushBossBanner("彈刀命中・受力停頓  −"+Math.round(ctl.lastDamage),"#ffe2ac");
        } else {
          if(!ctl.v4) RENDERER.triggerHitStop(.058);
          else burst(item.x,item.y,"#ffda84",22);
          RENDERER.triggerShake(ctl.v4?8:6);
          e.flash=ctl.v4 ? .21 : .15;
          window.BAMBOO_ART?.addShootBurst({x:item.x,y:item.y,rx:36},elapsed);
          if (e.hp>0) pushBossBanner("彈刀命中・失衡  −"+Math.round(ctl.lastDamage),"#ffe2ac");
        }
      } else if (item.event === "return-wall" || item.event === "return-expire") {
        burst(item.x ?? e.x, item.y ?? e.y, "#cbb892", 4);
      }
    }
    if (e.hp<=0 || e.dying) return result;
    if (out.push) { e.x=out.push.x; e.y=out.push.y; }
    result.finished = !!out.finished;
    syncBambooParryHazard(e, ctl);
    return result;
  }
  function armBambooParry(e,create) {
    if(!e || !create || e.shield || e.hp<=0 || e.dying || bambooParryCtl.has(e)) return;
    const ctl=create({gate:window.DEV_MODE,location:window.location,config:classroom ? {stage:STAGE.id,wave:e.bossIndex+1,trial:{id:"bambooParryV6"}} : unifiedLabRun.config,
      player:P,boss:e,solids,bounds:runBounds,clear:window.BOSS_PURSUIT?.clear,blocked});
    if(!ctl) return;
    bambooParryCtl.set(e,ctl);
    window.PLAYER_V3_LIVE?.ensure?.("knockdown");
    AUDIO.bambooParryCue?.("warm");
    if(!ctl.v4) return;
    // Dispel other active objects once. Keep the build, passives, enemy
    // rounds and (for V4) katana winds intact; V5 also clears pre-seal Lv5 winds/crosscuts.
    proj=[]; needles=[]; needleQueued=[]; ghosts=[]; dragonShots=[]; dragonScorches=[];
    barrierPulses=[]; sacredSanctuary=null; splitblasts=[]; duoShockwaves=[];
    fireAttackT=fireEmitT=fireSfxT=0;
    inkTrail.suspend(); sealNail.suspend(); expansionSkills?.suspend();
    shikigami?.reset({preserveCooldown:true});
    boomLv5BurstFx=[];
    enemyBullets=enemyBullets.filter(shot=>!shot.shikigami);
    if (ctl.v5) {
      winds=[]; crosscuts=[]; inkfireMarks=[];
      fusionEffects=[]; fusionEffects._idCounter=0;
      P.inv = Math.max(P.inv, 0.5);
      AUDIO.bambooParryCue?.("seal-cast");
      RENDERER.triggerShake(4);
      pushBossBanner("三重封技・妖刀壓制 Lv1，摧毀三碑解封", "#ffe2ac");
    } else {
      pushBossBanner("三重封技・妖刀近斬碎碑，或直接擊倒魅妖","#ffe2ac");
    }
  }
  function stepBambooBr(e, dt, options, flags) {
    if (bambooParryWanted(e)) {
      const create = bambooParryCreateFn || window.BAMBOO_PARRY_LAB?.create;
      if (create) {
        armBambooParry(e,create);
        const ctl = bambooParryCtl.get(e);
        if (ctl) { bambooParryCreateFn = create; return stepBambooParry(e, ctl, dt, options, flags); }
      }
      return { hit: null, started: false, finished: false };
    }
    // A: shipped BAMBOO_COMBAT only; never the bossMechanics bambooDemonDraft.
    return window.BAMBOO_COMBAT?.step(e, P, dt, { ...options, bossMechanics: false, forceMove: undefined }) ||
      { hit: null, started: false, finished: false };
  }

  function beginOniDuel(boss) {
    const combat = window.NIGHT_TOWN_ONI_COMBAT;
    const harbor = harborLabFinal(boss);
    if (oniDuel || (!harbor && (!oniDuelEnabled || !combat?.supports(boss))) || boss.shield || !boss.quizzed ||
        boss.hp <= 0 || boss.dying) return;
    if (harbor) {
      const distanceScale=1.5, refill=3, cap=Math.min(160,MOB_DIFFICULTY.cap*2);
      const crowdEnabled=unifiedLabRun?.config.crowd ?? true;
      const field=combat.prepareDuel(P,enemies,enemyBullets,blocked,crowdEnabled?{boss,crowd:true,twoWay:true,distanceScale}:null);
      oniDuel={harbor:true,armor:unifiedLabRun?.config.armor ?? 50,boss,audience:field.audience,ring:field.ring,fadingShots:field.fadingShots,age:0,
        crowd:crowdEnabled?{next:combat.crowdRefillInterval(refill),refill,cap,distanceScale}:null};
      loadOniOilArt();
      enemies=[...field.bosses,...(field.crowd||[])]; enemyBullets=field.bossShots;
      surgeWarningT=0;surgePendingCount=0;
      for(const order of orders)closeDeliveryDiagnostic(order,"duel-entered");
      orders=[];inter=null;pendingPathAssist=null;
      prepareHarborTsunamiArt();
      boss.harborMotion=true;
      window.HARBOR_BOSS_MOTION?.load();
      boss.harborTsunamiAt=elapsed+.75;
      boss.harborChaseAt=elapsed+10;
      boss.harborDiveAt=elapsed+10;
      boss.harborDiveReadyAt=elapsed+2;
      boss.harborSeed=0xC4B310;
      boss.harborBand=1;
      const requested=unifiedLabEnabled?new URLSearchParams(location.search).get("harborMove"):null;
      boss.harborMove=["dive","pillars","chase","tsunami"].includes(requested)?requested:"";
      if(boss.harborMove==="dive")boss.harborDiveAt=elapsed+.4;
      if(boss.harborMove==="chase")boss.harborChaseAt=elapsed+.4;
      if(boss.harborMove==="tsunami")boss.harborTsunamiAt=elapsed+.4;
      if(boss.harborMove==="pillars"){
        boss.harborPillarBand=3;
        boss.harborChaseAt=boss.harborTsunamiAt=boss.harborDiveAt=Infinity;
      }
      pushBossBanner("港王決戰・留意四方海潮","#ffe2ac");
      return;
    }
    const offset = 44/tiltK();
    if (oniB4 === "chase" || oniTest === "chase") placeOniChaseReview(boss,offset);
    if (bossLabRun && !oniCrowdMode && oniR2?.ring) {
      const existing = enemies.filter(e=>e.type!=="boss" && e.hp>0).length;
      for (let i=existing;i<oniR2.ring;i++)
        spawnEnemy(1+Number(i%3===0),380+i%3*30,i*Math.PI*2/oniR2.ring,false,true);
    }
    const distanceScale = oniR41 ? 1.5 : 1;
    const ringConfig = unifiedLabRun && !unifiedLabRun.config.crowd ? null
      : oniCrowdMode ? {boss,crowd:true,twoWay:!!oniR4,distanceScale} : oniR2?.ring ? {boss,count:oniR2.ring,offset} : null;
    const field = combat.prepareDuel(P,enemies,enemyBullets,blocked,ringConfig);
    const refill = (oniR41 || oniR4)?.refill;
    // R4.1 has a larger, bounded population budget for this duel only.
    const cap = oniR41 ? Math.min(160,MOB_DIFFICULTY.cap*2) : MOB_DIFFICULTY.cap;
    const crowd = !field.crowd ? null : refill ? {next:combat.crowdRefillInterval(refill),refill,cap,distanceScale} :
      {next:combat.crowdInterval(),followUp:false,cap,distanceScale};
    oniDuel = {boss,audience:field.audience,ring:field.ring,fadingShots:field.fadingShots,age:0,ringPlanAt:0,
      crowd};
    loadOniOilArt();
    enemies = [...field.bosses,...(field.crowd || field.ring || [])];
    enemyBullets = field.bossShots;
    surgeWarningT = 0;
    surgePendingCount = 0;
    for (const order of orders) closeDeliveryDiagnostic(order,"duel-entered");
    orders = [];
    inter = null;
    pendingPathAssist = null;

    combat.ensurePillar(boss,P,{now:elapsed,bossVisualFootOffsetY:offset,escapeBlocked:blocked});
    if (oniR4?.pillarQuick && boss.oniPillar) boss.oniPillar.hits=2;
    applyLabPillar(boss);
    if (oniB3 === "sweep" || oniB3 === "cleave") {
      // Hold the first special briefly so this DEV shortcut opens with the selected normal attack.
      boss.oniBasic = {holding:false,next:oniB3 === "cleave" ? 1 : 0,cooldown:0};
      boss.attackCd = Math.max(8,boss.attackCd);
    }
    const quickPhase = unifiedLabRun?.config.phase || (oniCrowdMode || oniR2)?.phase;
    if (quickPhase) {
      boss.hp = boss.max*(quickPhase===2 ? .5 : .25);
      combat.queueSmash(boss);
      if (quickPhase===3 && boss.oniSmash) boss.oniSmash.phase=2;
    }
    const earlier = enemies.some(e => e !== boss && e.hp > 0 && bossSchedule.isOfficialBoss(e));
    const phase = field.crowd ? "百鬼圍觀" : field.ring ? "百鬼圍陣" : oniFinaleEnabled || oniSmashEnabled ? "大妖鬼降臨" : "尾王決戰";
    pushBossBanner(earlier ? phase+"・前波首領仍在場" : phase+"・引大妖鬼重擊石柱","#ffe2ac");
  }

  function stepOniDuel(dt, reading) {
    const boss = oniDuel.boss;
    const crowd = oniDuel.crowd;
    if (crowd && !reading && boss.hp>0 && !boss.dying) {
      const combat = window.NIGHT_TOWN_ONI_COMBAT;
      const spawn = previous => {
        const {x,y} = RENDERER.getCam(), view = worldViewBounds();
        const position = combat.crowdSpawnPosition(boss,oniDuel.harbor?0:44/tiltK(),P,
          {left:x+view.left,right:x+view.right,top:y+view.top,bottom:y+view.bottom},blocked,enemies,Math.random,previous);
        if (position) combat.joinCrowd(addSpawnEnemy(mobPacing(elapsed,0).tier,position,false),Math.random,!!oniR4||oniDuel.harbor,crowd.distanceScale);
        return position;
      };
      if (oniR4 || oniDuel.harbor) combat.stepCrowdRefills(crowd,dt,enemies.length,crowd.cap,rainLoad>=1.7,spawn);
      else combat.stepCrowdSpawns(crowd,dt,()=>enemies.length>=crowd.cap || rainLoad>=1.7,spawn);
    }
    if (oniDuel.ring && (elapsed >= oniDuel.ringPlanAt || oniDuel.ringDash !== boss.hazard?.dash)) {
      oniDuel.ringDash = boss.hazard?.dash;
      oniDuel.ringPlanAt = elapsed+.20;
      window.NIGHT_TOWN_ONI_COMBAT.planRing(oniDuel.ring,boss,44/tiltK(),blocked);
    }
    if (oniDuel.age >= oniRetreatTime) return;
    oniDuel.age = Math.min(oniRetreatTime,oniDuel.age+dt);
    if (oniDuel.age >= oniShotFadeTime) oniDuel.fadingShots.length = 0;
    const t = oniDuel.age/oniRetreatTime;
    const distance = 1-(1-t)**2;
    for (const e of oniDuel.audience) {
      e.x = e.startX+(e.endX-e.startX)*distance;
      e.y = e.startY+(e.endY-e.startY)*distance;
      if (t >= 1) {
        e.walking = false;
        e.faceAng = e.watchAngle;
      }
    }
  }

  function answerBoss(i) {
    if (state !== "play" || job?.reading) return;
    if (!sealQuiz.canAnswer(bossQ) || bossQ.lock > 0 || bossCurseRemaining > 0) return;
    // Match the submitted quiz to its owning Boss. The word/proximity fallback
    // preserves support for the older isolated quiz fixtures without a .quiz link.
    const bs = enemies.find(e => e.type === "boss" && e.shield && e.hp > 0 && e.quiz === bossQ)
      || enemies.find(e => e.type === "boss" && e.shield && e.hp > 0 && e.word === bossQ.word && dist(P, e) < BOSS_READING_RADIUS);
    if (!bs || dist(P, bs) >= BOSS_READING_RADIUS) return;
    if (i < 0 || i >= bossQ.ans.length) return;
    if (bossQ.wrong.includes(i)) return;
    const ok = bossQ.ans[i] === bs.word;
    if (autoPlay) autoPlay.answers.boss[ok ? "correct" : "wrong"]++;

    if (ok) {
      const answeredQuiz = bossQ;
      const assisted = bs.wasAssisted || bossQ.wasAssisted || (job?.assisted && job.word.jp === bs.word.jp);
      rememberWord(bs.word.jp, assisted);
      noteSuccess("boss", assisted);
      bs.shield = false;
      bs.quizzed = true;
      delete bs.sealedBasicT;delete bs.sealedBasicCd;delete bs.sealedBasicEnabled;
      if(bs.hazard?.kind==="oniBasic")delete bs.hazard;
      bs.attackT=0;bs.pose="idle";
      if (devBattleLedger?.boss === bs) devBattleLedger.started = elapsed;
      bossSealBreak = { boss: bs, at: performance.now() };
      bossQ = null;
      bs.quiz = null;
      revealFromBoss(bs.word);
      sealQuiz.feedback(answeredQuiz,true,AUDIO);
      beginOniDuel(bs);
      beginSakuraFinalWatch(bs);
      if (bs.final) AUDIO.startBossMusic?.();
      say(`${bs.word.jp}＝${bs.word.zh}・結界破除！`, bs.x, bs.y - 75, "#9be7ff");
      burst(bs.x, bs.y, "#9be7ff", 35);
      FX.flash("#9be7ff", 0.18, 0.22);
      FX.emit("ring", "#9be7ff", { x: bs.x, y: bs.y, life: 0.3, s0: 20, s1: 110, a: 0.9, ease: true });
      RENDERER.triggerShake(9);
      AUDIO.breakShield();
      HAPTICS.shield();
    } else {
      // 每次 Boss 封印各自計算答錯次數；首次反噬 10 秒，再錯 30 秒。
      // 詛咒只在能戰鬥的遊戲時間倒數，交貨安全讀題不會消耗懲罰。
      const strike = bossQ.wrong.length + 1;
      const curseSeconds = strike === 1 ? 10 : 30;
      bossCurseRemaining = Math.max(bossCurseRemaining, curseSeconds);
      bs.wrongPaid = true;
      misses.push(bs.word);
      STORE.rec(bs.word.jp, false);
      study?.mistake?.(bs.word, elapsed);
      bossQ.wasAssisted = true;
      bs.wasAssisted = true;
      if (job?.word.jp === bs.word.jp) job.assisted = true;
      // 舊招式立即停止，不讓被詛咒時仍有自動武器、範圍傷害或殘留火球。
      proj = []; needles = []; needleQueued = []; winds = []; ghosts = []; crosscuts = [];
      dragonShots = []; dragonScorches = []; barrierPulses = []; sacredSanctuary = null;
      splitblasts = []; duoShockwaves = []; inkfireMarks = [];
      fusionEffects = []; fusionEffects._idCounter = 0;
      fireAttackT = 0; playerAttackPoseT = 0;
      SKILLFX.reset();
      AUDIO.deliverWrong();
      HAPTICS.deliverWrong();
      say(`封印反噬・禁攻擊 ${curseSeconds} 秒！`, P.x, P.y - 55, "#ffd4ef");
      bossQ.wrong.push(i);
      bossQ.lock = 0.5;
      // Breaking the reading seal lets the 10/30-second curse run in combat.
      bs.quizClosed = true;
    }
  }

  function markBossAssisted(word) {
    for (const e of enemies) {
      if (e.type === "boss" && e.hp > 0 && e.shield && e.word?.jp === word.jp) e.wasAssisted = true;
    }
  }


  // R5 實測候選，尚未定案。延遲另一候選是 2 秒，只改 BOOM_FUSE。
  const BOOM_FUSE = 1.5;
  const BOOM_SPLASH = 0.2;
  const BOOM_KNOCK = 72;
  const BOOM_RADIUS = [78, 92, 108, 122, 153];
  const boomRadius = rank => Math.round(BOOM_RADIUS[Math.max(0, Math.min(4, (rank | 0) - 1))] * getEffectiveReachMultiplier());
  const boomFullDamage = rank => (1.5 + rank * 0.7) * getEffectiveDmg();
  function boomTargetLive(q) {
    const e = q.target;
    return !!(e && e.hp > 0 && !e.invulnerable && !e.untargetable && enemies.includes(e));
  }
  function explodeTalisman(q) {
    if (q.exploded || q.done) return;
    q.exploded = true;
    q.done = true;
    const rank = q.level ?? WL.boom;
    const radius = q.radius ?? boomRadius(rank);
    const full = q.damage ?? boomFullDamage(rank);
    const splash = q.splashDamage ?? Number((full * (rank === 5 ? 1 : BOOM_SPLASH)).toFixed(4));
    const knock = q.knockback ?? BOOM_KNOCK;
    const primary = q.target;
    const primaryLive = !!(primary && primary.hp > 0 && enemies.includes(primary));
    SKILLFX.play("boom", "hit", rank, { x: q.x, y: q.y, r: radius, target: primaryLive ? primary : null, evolved: rank === 5 });
    if (rank === 5) {
      if (boomLv5BurstFx.length >= 16) boomLv5BurstFx.shift();
      boomLv5BurstFx.push({ x:q.x, y:q.y, radius, life:.78, maxLife:.78 });
    }
    if (typeof AUDIO.ofudaBurst === "function") AUDIO.ofudaBurst(rank);
    RENDERER.triggerShake(rank === 5 ? 5 : 3);
    let harmed = false;
    const castState = q.castState || (q.castState = { frostsealUsed: false, cinderUsed: false });
    if (primaryLive) {
      const primaryCold = !primary.shield && !primary.vanish && !primary.done && ((primary.frostHits > 0) || (primary.freezeEnds && primary.freezeEnds > elapsed));
      const primaryBurned = !primary.shield && !primary.vanish && !primary.done && !!(primary.fireBurnEnds && primary.fireBurnEnds > elapsed);
      const before = primary.hp;
      hurt(primary, q.closeBossAttach ? full * 1.55 : full, false, false, "", "boom");
      if (primary.hp < before) {
        harmed = true;
        if (q.hasDuoFrostseal && !castState.frostsealUsed && primaryCold && primary.hp > 0 && !primary.vanish && !primary.done) {
          if (!primary.frostsealImmuneEnds || elapsed >= primary.frostsealImmuneEnds) {
            castState.frostsealUsed = true;
            primary.frostsealImmuneEnds = elapsed + 2.0;
            if (primary.type === "boss") {
              primary.frostsealSlowEnds = elapsed + 0.15;
              primary.frostsealSlowMult = 0.90;
            } else {
              const freezeActive = primary.freezeEnds && primary.freezeEnds > elapsed;
              primary.frostsealSlowEnds = (freezeActive ? primary.freezeEnds : elapsed) + 0.35;
              primary.frostsealSlowMult = 0.65;
            }
            SKILLFX.play("boom", "hit", rank, { x: primary.x, y: primary.y, r: 40, frostseal: true });
          }
        }
        if (q.hasDuoCinderseal && !castState.cinderUsed && primaryBurned) {
          castState.cinderUsed = true;
          if (dragonScorches.length < 3) {
            dragonScorches.push({
              x: primary.x,
              y: primary.y,
              life: 0.8,
              maxLife: 0.8,
              r: 64,
              delay: 0.3,
              birthFrame: true,
              isCinder: true,
              damageBudget: Number((full * 0.15).toFixed(4)),
              ticked: false
            });
            SKILLFX.play("fire", "hit", 5, { x: primary.x, y: primary.y, cinder: true });
          }
        }
        if (q.frost && primary.hp > 0) {
          applyFrost(primary, elapsed, null);
        }
      }
    }
    // Lv1-4 only splash the two closest neighbors of the stuck target.
    // Lv5 is a true large AoE: every enemy inside the painted blast takes
    // its full base splash damage, without a target cap. The primary alone
    // receives the direct-hit bonus and any close-range Boss bonus.
    const splashTargets = enemies
      .filter(e => e !== primary && e.hp > 0 && dist(e, q) <= radius)
      .sort((a, b) => dist(a, q) - dist(b, q));
    if (rank !== 5) splashTargets.length = Math.min(2, splashTargets.length);
    for (const e of splashTargets) {
      const eCold = !e.shield && !e.vanish && !e.done && ((e.frostHits > 0) || (e.freezeEnds && e.freezeEnds > elapsed));
      const eBurned = !e.shield && !e.vanish && !e.done && !!(e.fireBurnEnds && e.fireBurnEnds > elapsed);
      const before = e.hp;
      hurt(e, splash, false, false, "", "boom");
      knockback(e, knock, q);
      if (e.hp < before) {
        harmed = true;
        if (q.hasDuoFrostseal && !castState.frostsealUsed && eCold && e.hp > 0 && !e.vanish && !e.done) {
          if (!e.frostsealImmuneEnds || elapsed >= e.frostsealImmuneEnds) {
            castState.frostsealUsed = true;
            e.frostsealImmuneEnds = elapsed + 2.0;
            if (e.type === "boss") {
              e.frostsealSlowEnds = elapsed + 0.15;
              e.frostsealSlowMult = 0.90;
            } else {
              const freezeActive = e.freezeEnds && e.freezeEnds > elapsed;
              e.frostsealSlowEnds = (freezeActive ? e.freezeEnds : elapsed) + 0.35;
              e.frostsealSlowMult = 0.65;
            }
            SKILLFX.play("boom", "hit", rank, { x: e.x, y: e.y, r: 40, frostseal: true });
          }
        }
        if (q.hasDuoCinderseal && !castState.cinderUsed && eBurned) {
          castState.cinderUsed = true;
          if (dragonScorches.length < 3) {
            dragonScorches.push({
              x: e.x,
              y: e.y,
              life: 0.8,
              maxLife: 0.8,
              r: 64,
              delay: 0.3,
              birthFrame: true,
              isCinder: true,
              damageBudget: Number((full * 0.15).toFixed(4)),
              ticked: false
            });
            SKILLFX.play("fire", "hit", 5, { x: e.x, y: e.y, cinder: true });
          }
        }
        if (q.frost && e.hp > 0) {
          applyFrost(e, elapsed, null);
        }
      }
    }
    if (!harmed) HAPTICS.hit(false);

    if (q.hasSplitblast && splitblasts.length < 32) {
      splitblasts.push({
        x: q.x,
        y: q.y,
        delay: q.splitblastDelay ?? 0.18,
        radius: q.splitblastRadius ?? Math.round(radius * 0.55),
        directDamage: q.splitblastDirectDamage ?? Number((full * 0.25).toFixed(4)),
        splashDamage: q.splitblastSplashDamage ?? Number((splash * 0.25).toFixed(4)),
        primaryTarget: primary,
        level: rank,
        hits: new Set(),
        triggered: false
      });
    }
  }

  // ==========================================================================
  // M2-FUSION runtime helpers：四優先攻擊、目標幾何、統計與選卡輸入
  // ==========================================================================
  const FUSION_FX_MAX = 12;

  function fusionStatsFor(kind) {
    if (!fusionStats.byKind) fusionStats.byKind = {};
    if (!fusionStats.byKind[kind]) fusionStats.byKind[kind] = { casts: 0, damage: 0, hits: 0 };
    return fusionStats.byKind[kind];
  }
  function fusionRecordCast(kind) {
    fusionStats.casts++;
    const s = fusionStatsFor(kind);
    s.casts++;
    return s;
  }
  function fusionRecordDamage(kind, dmg) {
    const n = Number(dmg) || 0;
    fusionStats.directDmg += n;
    const s = fusionStatsFor(kind);
    s.damage += n;
    s.hits++;
  }

  function fusionTargetEligible(e) {
    return !!(e && e.hp > 0 && !e.shield && !e.vanish && !e.done && !e.invulnerable && !e.untargetable);
  }

  function fusionLineTargets(x, y, angle, length, width, maxTargets) {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const found = [];
    for (const e of enemies) {
      if (!fusionTargetEligible(e)) continue;
      const rx = e.x - x, ry = e.y - y;
      const t = rx * dx + ry * dy;
      if (t < 0 || t > length) continue;
      const perp = Math.abs(rx * dy - ry * dx);
      if (perp > width * 0.5 + (Number(e.r) || 0)) continue;
      found.push({ e, t });
    }
    found.sort((a, b) => a.t - b.t || dist({ x, y }, a.e) - dist({ x, y }, b.e));
    return found.slice(0, maxTargets).map(v => v.e);
  }

  function fusionArcTargets(x, y, angle, reach, arc, maxTargets) {
    const found = [];
    for (const e of enemies) {
      if (!fusionTargetEligible(e)) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d > reach) continue;
      let diff = Math.abs(Math.atan2(e.y - y, e.x - x) - angle);
      while (diff > Math.PI) diff = Math.abs(diff - Math.PI * 2);
      if (diff > arc * 0.5) continue;
      found.push({ e, d });
    }
    found.sort((a, b) => a.d - b.d);
    return found.slice(0, maxTargets).map(v => v.e);
  }

  function fusionViewModel() {
    return window.FUSION && typeof window.FUSION.getViewModel === "function"
      ? window.FUSION.getViewModel()
      : {};
  }
  function fusionLayoutButtons() {
    if (!window.FUSION || typeof UI.fusionLayout !== "function") return [];
    const layout = UI.fusionLayout(null, fusionViewModel());
    return layout && Array.isArray(layout.buttons) ? layout.buttons : [];
  }
  function fusionSyncOpen() {
    if (!window.FUSION || typeof window.FUSION.getState !== "function") return;
    const s = window.FUSION.getState();
    fusionOpenedEpoch = s.runEpoch;
    fusionOpenedRevision = s.revision;
  }
  function openFusionPanel(recipeId) {
    if (!window.FUSION || typeof window.FUSION.openFusionConfirm !== "function") return false;
    if (!window.FUSION.openFusionConfirm(recipeId)) return false;
    state = "fusion";
    const buttons = fusionLayoutButtons();
    // 多配方時焦點落在第一張合武卡，避免 Enter/A 永遠直接確認第一張。
    fusionFocus = buttons.length > 2 ? 2 : 0;
    fusionSyncOpen();
    return true;
  }
  function fusionRecipeName(id) {
    const recipe = window.FUSION?.RECIPES?.[id];
    return recipe?.name || "奧義";
  }
  function fusionConfirmSelected() {
    if (!window.FUSION || typeof window.FUSION.executeFusion !== "function") return false;
    const fState = window.FUSION.getState();
    const selected = fState?.selectedRecipeId || null;
    const res = window.FUSION.executeFusion(selected, fusionOpenedEpoch, fusionOpenedRevision);
    if (res && res.ok) {
      state = "play";
      say(`${fusionRecipeName(res.fusedWeapon)}・融合覺醒！`, P.x, P.y - 75, "#ffcc66");
      if (res.grantCompensation && typeof window.FUSION.consumeCompensation === "function") {
        window.FUSION.consumeCompensation();
      }
      return true;
    }
    if (res && (res.reason === "stale_revision" || res.reason === "stale_epoch")) fusionSyncOpen();
    return false;
  }
  function fusionCancelPanel() {
    window.FUSION?.cancelFusion?.();
    state = "play";
    say("稍後再議", P.x, P.y - 45, "#e0d0b0");
  }
  function fusionSelectById(recipeId) {
    if (!window.FUSION || typeof window.FUSION.selectRecipe !== "function") return false;
    const res = window.FUSION.selectRecipe(recipeId, fusionOpenedEpoch, fusionOpenedRevision);
    if (res && res.ok) {
      fusionSyncOpen();
      return true;
    }
    if (res && (res.reason === "stale_revision" || res.reason === "stale_epoch")) fusionSyncOpen();
    return false;
  }
  function fusionMoveFocus(delta) {
    const buttons = fusionLayoutButtons();
    if (!buttons.length) return;
    fusionFocus = ((fusionFocus + delta) % buttons.length + buttons.length) % buttons.length;
  }
  function fusionActivateFocused() {
    const buttons = fusionLayoutButtons();
    if (!buttons.length) return false;
    fusionFocus = clamp(fusionFocus, 0, buttons.length - 1);
    const btn = buttons[fusionFocus];
    if (!btn) return false;
    if (btn.id === "confirm") return fusionConfirmSelected();
    if (btn.id === "later") { fusionCancelPanel(); return true; }
    if (btn.recipeId) {
      // 選卡只更新 selectedRecipeId；焦點回到確認鈕，再由玩家按確認。
      if (fusionSelectById(btn.recipeId)) {
        fusionFocus = 0;
        return true;
      }
    }
    return false;
  }
  function fusionPointerButton(btn, index) {
    if (!btn) return false;
    if (btn.id === "confirm") return fusionConfirmSelected();
    if (btn.id === "later") { fusionCancelPanel(); return true; }
    if (btn.recipeId) {
      fusionFocus = index;
      return fusionSelectById(btn.recipeId);
    }
    return false;
  }

  // An attack tick may resolve many skill specs. Snapshot owned skills/passives
  // lazily once per combat tick instead of rebuilding its arrays for each cast.
  // Never reuse it across ticks: upgrades, mutation choices and test bridges
  // may change the build before the following weapons() call.
  let combatBuildSnapshot = null;
  function combatBuildState() {
    return combatBuildSnapshot || (combatBuildSnapshot = getBuildState());
  }
  let inkAwakenSfxAt = -10;
  function weapons(dt, movement = null) {
    combatBuildSnapshot = null;
    const parry=bambooParryLive(), down=!!parry?.playerPhase;
    if (down && !parry.v4) return;
    // A no-quiz Lab spawns the boss after the first weapons tick.
    const sealed=!!parry?.stones.length || (bambooV4() && unifiedLabRun && !unifiedLabRun.config.quiz && !devBattleLedger);
    if (!sealed && expansionSkills && !movement?.holdExpansion && expansionIds.some(id=>WL[id]>0)) {
      const build = combatBuildState(), specs = {};
      expansionSkills.tick(dt,{player:P,enemies,levels:WL,blocked,solids,bounds:runBounds,random:expansionLabRandom || Math.random,
        resolve:id=>specs[id] ??= resolveAttackSpec(id,WL[id],build),
        hit:(e,damage,critical,feedback,source)=>hurt(e,damage,critical,false,
          feedback === "windSlice" ? "expansion_slice" : feedback === "direct" ? "expansion" : feedback === "burst" ? "expansion_burst" : "expansion_periodic",source) === true,
        crit:()=>rollCrit({critChance:Math.min(.5,window.GAME_COMBAT_MATH.critChance(.10,.10,b.crit)+lateStats.crit)}),
        running:()=>state==="play",
        reportPierce:runHighlights ? reportPierce : null,
        wasWindPulled:e=>elapsed-(e.lastWindPull ?? -Infinity)<=1.5,
        knock:(enemy,distance,origin)=>knockback(enemy,distance,origin),
        cue:(id,event)=>{
          window.HD2D_V04R?.skill(id,event,WL[id]);
          return expansionApi.playCue?.(AUDIO,id,event,elapsed);
        },
        cooldown:(id,left,max)=>{ wT[id]=left; wMax[id]=max; }});
      if (state !== "play") return;
    }
    if (!sealed && WL.ink_trail > 0) {
      inkTrail.tick({dt,level:WL.ink_trail,start:movement?.start,end:movement?.end,
        dashing:movement?.dashing ?? false,enemies,mutations:combatBuildState().mutations,
        effectiveDamage:getEffectiveDmg(combatBuildState()),
        hit:(enemy,damage)=>hurt(enemy,damage,false,false,"ink_poison"),
        onEvent:kind=>{
          window.HD2D_V04R?.skill("ink_trail",kind,WL.ink_trail);
          window.PORT_PERF?.skill?.("ink_trail");
          if(kind==="drop")AUDIO.inkTrailDrop?.();
          else if(kind==="hit")AUDIO.inkTrailHit?.();
          else if(kind==="awaken")AUDIO.inkTrailAwaken?.();
          else if(kind==="echo")AUDIO.inkTrailEcho?.();
          else if(kind==="confuse" && (inkAwakenSfxAt > elapsed || elapsed - inkAwakenSfxAt >= 2.5)){
            inkAwakenSfxAt = elapsed;
            AUDIO.inkTrailAwaken?.();
          }
        }});
      if (state !== "play") return;
      wMax.ink_trail = inkTrail.cooldownMax();
      wT.ink_trail = inkTrail.cooldownRemaining();
    }
    if (!sealed && WL.seal_nail > 0) {
      sealNail.tick({dt,level:WL.seal_nail,start:movement?.start,end:movement?.end,
        dashing:movement?.dashing ?? false,enemies,mutations:buildMutations,
        effectiveDamage:getEffectiveDmg(combatBuildState()),
        hit:(enemy,damage)=>hurt(enemy,damage,false,false,"seal_nail"),
        onEvent:kind=>{
          window.HD2D_V04R?.skill("seal_nail",kind,WL.seal_nail);
          window.PORT_PERF?.skill?.("seal_nail");
          if(kind==="drop")AUDIO.sealNailDrop?.();
          else if(kind==="burst")AUDIO.sealNailBurst?.();
          else if(kind==="second"){
            AUDIO.sealNailAwaken?.();
            RENDERER.triggerShake(4);
          }
        }});
      if (state !== "play") return;
      const status=sealNail.snapshot(WL.seal_nail,buildMutations);
      wMax.seal_nail=status.cooldownMax;
      wT.seal_nail=status.cooldown;
    }
    if (!sealed && shikigami && WL.shikigami > 0) {
      const pair = WL.shikigami >= 3;
      const species = pair ? "hound" : shikigami.species;
      const art = shikigamiArt[species] ??= shikigamiModule.loadArt(species);
      if (pair) shikigamiModule.loadBlackArt(art);
      const meteor=wolfMeteorVersion();
      if(meteor)shikigamiModule.loadMeteorArt(art);
      if(meteor>=3)shikigamiModule.loadRoleArt(art,meteor>=3.1);
      shikigami.tick({ dt, player: P, enemies, level: WL.shikigami, blocked, meteor, growth:true, knock:knockback,
        bossBodyRadius:window.STAGE_ROUTE_LAYOUTS?.[STAGE.id] ? 52 : 16,
        roamSeed:expansionLabRound?.seed ?? officialCombatSeed,
        mutations: buildMutations,
        effectiveDamage: getEffectiveDmg(combatBuildState()),
        hit: (enemy, damage, attack, fixedHp) => hurt(enemy, damage, false, false,
          meteor && attack!=="bite"?"shikigami_meteor":"shikigami","shikigami",fixedHp),
        onEvent: shikigamiCue });
      if (state !== "play") return;
      wT.shikigami = shikigami.cooldownRemaining();
      wMax.shikigami = shikigamiModule.spec(WL.shikigami).cooldown;
    }
    // 0. 墨焰斬延遲墨焰痕佇列（上限 16，延遲 0.12 秒，出生幀 dt 不扣，在妖刀攻擊前推進）
    if (inkfireMarks.length > 0) {
      for (const im of inkfireMarks) {
        im.delay -= dt;
        if (im.delay <= 0) {
          im.triggered = true;
          SKILLFX.play("katana", "hit", 1, { x: im.x, y: im.y, inkfire: true });
          burst(im.x, im.y, "#ff3d00", 8);
          const hitTargets = window.GAME_COMBAT_MATH.unsortedAreaTargets(enemies, im);
          if (hitTargets.length > 0) {
            const damagePerTarget = im.damageBudget / hitTargets.length;
            for (const e of hitTargets) {
              if (e.hp > 0 && !e.shield && !e.vanish && !e.done) {
                hurt(e, damagePerTarget, false, false, "", "katana");
                if (state === "victory") return;
                e.flash = 0.15;
              }
            }
          }
        }
      }
      inkfireMarks = inkfireMarks.filter(im => !im.triggered);
    }

    // 1. 妖刀斬擊 (Katana) - 方向性扇形斬擊 (依玩家面朝方向前方 140 度扇形索敵，不擊中身後)
    const katanaHits = expansionLabRound?.katanaHits;
    wT.katana = (wT.katana ?? atkT) - dt;
    atkT = wT.katana;
    const effKatana = effectiveKatanaLevel();
    const canSwing=!down && effKatana>0;
    const guard=canSwing && parry?.v4 && !parry.v6 && parry.shots.length;
    const v6GuardTrack = canSwing && parry?.v6;
    const katanaSpec=canSwing && (guard || v6GuardTrack || wT.katana<=0)
      ? resolveAttackSpec("katana", effKatana, combatBuildState(), {faceAng:P.faceAng||0}) : null;
    if (v6GuardTrack && katanaSpec) {
      const edge = katanaSpec.nearSlash?.reach || katanaSpec.reach;
      const liveMove = movement?.dashing ? {x:0,y:0} : move();
      parry.feedInput(P, liveMove, dt, edge, katanaSpec.arc);
    }
    if(guard) {
      const edge=katanaSpec.nearSlash?.reach || katanaSpec.reach;
      if(parry.intercept(P,P.faceAng||0,edge,katanaSpec.arc)) {
        playerAttackPoseT=Math.max(playerAttackPoseT,.25);
        window.PLAYER_V3_LIVE?.restartAttack?.();
        SKILLFX.play("katana","swing",Math.min(4,effKatana),{x:P.x,y:P.y,ang:P.faceAng||0,reach:edge});
        AUDIO.slash(effKatana);
      }
    }
    if (katanaSpec && wT.katana<=0) {
      const spec=katanaSpec;
      const faceAng = P.faceAng || 0;
      const aimX = Math.cos(faceAng), aimY = Math.sin(faceAng);
      const wardReach = spec.nearSlash?.reach ?? 0;
      const dualScale = spec.nearSlash?.scale ?? 0;
      const refinedWard = wardReach > 0;
      const reach = wardReach || spec.reach;
      let hasEnemyInArc = false;
      for (const e of enemies) {
        const inWardReach = refinedWard && (dualScale || e.type !== "boss") && dist(P, e) <= wardReach;
        // Lv5 is a straight wind blade. A wide cone may include targets
        // outside its actual horizontal corridor and waste an entire cast.
        if (spec.isAwakened && !inWardReach) {
          const dx=e.x-P.x,dy=e.y-P.y;
          const along=dx*aimX+dy*aimY;
          const side=Math.abs(-dx*aimY+dy*aimX);
          if (along < 0 || along > spec.maxTravel ||
              side >= 180 + (e.type === "boss" ? 40 : 22)) continue;
        }
        if (e.hp > 0 && !e.shield && !e.vanish && !e.done && !e.invulnerable && !e.untargetable && window.GAME_COMBAT_MATH.bladeArcContains(
          P, e, inWardReach ? wardReach : spec.isAwakened ? spec.maxTravel : reach, faceAng, spec.arc
        )) {
          hasEnemyInArc = true;
          break;
        }
      }
      const parryReach = spec.nearSlash?.reach || spec.reach;
      const sealTargetsList = sealed && parry
        ? (parry.v5 ? parry.sealTargets(P, faceAng, reach, spec.arc)
          : [parry.sealTarget(P, faceAng, reach, spec.arc)].filter(Boolean))
        : [];
      if (sealTargetsList.length || (!hasEnemyInArc && !parry?.v4 && bambooParryBladeHit(parryReach, faceAng, spec.arc))) hasEnemyInArc = true;
      if (!hasEnemyInArc) {
        wT.katana = atkT = 0.1;
      } else {
        wT.katana = atkT = wMax.katana = spec.cooldown;
        playerAttackPoseT = Math.max(playerAttackPoseT, 0.56);
          window.SPRITECOOK_DEV?.restartAttack?.();
          window.PLAYER_V3_LIVE?.restartAttack?.();
        const swingReach = spec.swingReach;
        if (!refinedWard) {
          RENDERER.addSlashArc(P.x, P.y, swingReach, faceAng, 2.2, SKILLFX.tier(effKatana));
          SKILLFX.play("katana", "swing", effKatana, { x: P.x, y: P.y, ang: faceAng, reach: swingReach });
        }
        const stoneHitSet = parry?.v5 ? new Set() : null;
        if (parry?.v5) {
          for (const stone of sealTargetsList) {
            const crit = rollCrit(spec);
            const res = parry.damageSeal(stone, spec.slashDmg * crit.mult, { crit: crit.isCrit, angle: faceAng });
            if (res) {
              stoneHitSet.add(stone.id);
              SKILLFX.play("katana", "hit", effKatana, { x: stone.x, y: stone.y - 42, ang: faceAng, crit: crit.isCrit });
              AUDIO.impact?.(crit.isCrit ? "crit" : "normal");
            }
          }
        } else if (sealTargetsList[0]) {
          parry.cutSeal(sealTargetsList[0]);
        }
        if(!parry?.v4) parry?.deflect({player:P,reach:parryReach,faceAng,arc:spec.arc});

        let qualifyingInkfireHit = null;
        const mainHits = new Set();
        const nearHits = dualScale ? new Set() : mainHits;
        const wardKnocks = dualScale && winds.length < 8 ? new Map() : null;
        prepareApprovedSkillArt("katana", effKatana);
        const wardArt = officialKatanaArt;
        const nearRandom = dualScale && (officialKatanaNearRandom ??= expansionApi.randomFor(officialCombatSeed ^ 0x9e3779b9));
        const wardSound = wardArt?.sounds(AUDIO);
        const paintedWard = refinedWard && wardArt?.swing(P.x, P.y, faceAng, wardReach, elapsed);
        if (refinedWard) {
          if (!paintedWard) RENDERER.addSlashArc(P.x, P.y, wardReach * .85, faceAng, 2.2, 4);
          SKILLFX.play("katana", "swing", 4, {x:P.x,y:P.y,ang:faceAng,reach:wardReach});
        }
        // 僅判定面朝方向前方扇形範圍 (角度差 <= spec.arc 弧度，約 140 度角)
        if (!spec.isAwakened || wardReach) for (const e of enemies) {
          if (wardReach && ((!dualScale && e.type === "boss") || e.shield || e.vanish || e.done)) continue;
          if (e.hp > 0 && !e.invulnerable && !e.untargetable &&
              window.GAME_COMBAT_MATH.bladeArcContains(P, e, reach, faceAng, spec.arc)) {
            nearHits.add(e);
            const hpBefore = e.hp;
            if (wardReach) {
              const armor = e.type === "boss" ? spec.bossDamageMultiplier * spec.nearSlash.bossMultiplier :
                e.type === "tank" ? spec.armoredDamageMultiplier : 1;
              const crit = dualScale ? rollCrit(spec, undefined, undefined, nearRandom) : null;
              hurt(e, spec.slashDmg * dualScale * armor * (crit?.mult ?? 1),
                crit?.isCrit ?? false, false, "blade", "", false, wardSound?.near);
              if (state === "victory") return;
              if (dualScale && e.hp >= hpBefore) {
                nearHits.delete(e);
                continue;
              }
              if (katanaHits && e.hp < hpBefore) katanaHits.near++;
              if (refinedWard) {
                if (e.hp < hpBefore) {
                  if (paintedWard) wardArt.contact(e.x, e.y);
                  if (nearHits.size <= 3) SKILLFX.play("katana", "hit", 5, {x:e.x,y:e.y,ang:faceAng,crit:crit?.isCrit});
                }
                // Let the actual projectile spend its own pierce slots before our push moves the target.
                if (wardKnocks && canKnockKatanaWard(e)) wardKnocks.set(e, (e.x-P.x)*aimX + (e.y-P.y)*aimY);
                else if (!wardKnocks) knockKatanaWard(e);
              } else if (e.hp > 0) knockback(e, 38);
              continue;
            }
                const wasBurned = !!(e.fireBurnEnds && e.fireBurnEnds > elapsed);
                const crit = rollCrit(spec);
                hurt(e, spec.slashDmg * (e.type === "boss" ? spec.bossDamageMultiplier : e.type === "tank" ? spec.armoredDamageMultiplier : 1) * crit.mult, crit.isCrit, false, "blade");
                if (state === "victory") return;
                if (katanaHits && e.hp < hpBefore) katanaHits.near++;
                if (!e.trialClone) SKILLFX.play("katana", "hit", effKatana, { x: e.x, y: e.y, ang: faceAng, crit: crit.isCrit });
                if (spec.hasDuoInkfire && !qualifyingInkfireHit && wasBurned && e.hp < hpBefore && !e.shield && !e.vanish && !e.done) {
                  qualifyingInkfireHit = { x: e.x, y: e.y, baseDmg: spec.slashDmg };
                }
          }
        }
        if (qualifyingInkfireHit && inkfireMarks.length < 16) {
          const damageBudget = Number((qualifyingInkfireHit.baseDmg * 0.20).toFixed(4));
          inkfireMarks.push({
            x: qualifyingInkfireHit.x,
            y: qualifyingInkfireHit.y,
            radius: 56,
            delay: 0.12,
            damageBudget,
            triggered: false
          });
        }
        if (spec.isAwakened && winds.length < 8) winds.push({
          x: P.x, y: P.y, originX: P.x, originY: P.y, vx: aimX * 1680, vy: aimY * 1680,
          ang: faceAng, size: 360, life: 1.2, hits: new Set(),
          dmg: spec.windDmg, traveled: 0, maxTravel: spec.maxTravel,
          pierceLimit: spec.pierceLimit, pierceScale: spec.pierceScaleAfterThree,
          attackSnapshot: spec,
          critLvl: spec.critLvl,
          critChance: spec.critChance,
          mainHits,
          nearHits: dualScale ? nearHits : null,
          wardHits: wardReach && !dualScale ? new Set(mainHits) : null,
          wardKnocks,
          bladeSound: wardSound?.wind,
          inkfireUsed: false
        });
        if (spec.hasCrosscut && crosscuts.length < 4) {
          // Two cuts face the same target; the second painted edge flips
          // vertically rather than rotating sideways across the character.
          const crossAng = faceAng;
          crosscuts.push({
            x: P.x,
            y: P.y,
            faceAng,
            crossAng,
            flipY: true,
            delay: spec.crosscutDelay || 0.16,
            reach: spec.crosscutReach,
            arc: spec.crosscutArc || 1.15,
            dmg: spec.crosscutDmg,
            level: effKatana,
            hits: new Set(),
            stoneHits: stoneHitSet,
            mainHits,
            nearHits: dualScale ? nearHits : null,
            bladeSound: wardSound?.wind,
            derivationDepth: (spec.derivationDepth || 0) + 1,
            critLvl: spec.critLvl,
            critChance: spec.critChance,
            attackSnapshot: { ...spec }
          });
        }
        AUDIO.slash(effKatana);
      }
    }

    for (const wave of winds) {
      if (!EVOLUTIONS.move(wave, dt, null, 12)) {
        releaseKatanaKnocks(wave, true);
        continue;
      }
      wave.ang = Math.atan2(wave.vy, wave.vx);
      const stepDist = Math.hypot(wave.vx, wave.vy) * dt;
      const cap = wave.maxTravel || 720;
      const nextTravel = (wave.traveled || 0) + stepDist;
      if (nextTravel >= cap && stepDist > 0) {
        const back = (nextTravel - cap) / stepDist;
        wave.x -= wave.vx * dt * back;
        wave.y -= wave.vy * dt * back;
        wave.traveled = cap;
        // 射程結束即消散，不停在原地等剩餘的生命時間。
        wave.life = 0;
      } else wave.traveled = nextTravel;
      for (const eb of enemyBullets) {
        if (eb.life > 0 && !eb.bossHazard && dist(eb, wave) <= 90) {
          eb.life = 0;
          burst(eb.x, eb.y, "#9bf7ff", 6);
        }
      }
      const pierceCap = wave.pierceLimit || 6;
      for (const e of enemies) {
        if (!(e.hp > 0) || e.shield || e.vanish || e.done || e.invulnerable || e.untargetable || wave.hits.size >= pierceCap ||
            wave.hits.has(e) || wave.wardHits?.has(e)) continue;
        if (!window.GAME_COMBAT_MATH.katanaWaveContains(e, wave)) continue;
        const wasBurned = !!(e.fireBurnEnds && e.fireBurnEnds > elapsed);
        const hpBefore = e.hp;
        const hitIndex = wave.hits.size;
        const alreadyHitByFirst = wave.crosscutSecondary && (wave.mainHits?.has(e) || wave.nearHits?.has(e));
        wave.hits.add(e);
        if (wave.mainHits) wave.mainHits.add(e);
        const pierceScale = hitIndex < 3 ? 1 : (wave.pierceScale || 0.75);
        // Close hits can trigger particles or drops that draw from Math.random.
        const windRandom = (officialKatanaWindRandom ??= expansionApi.randomFor(officialCombatSeed));
        const crit = rollCrit(wave.attackSnapshot || wave, undefined, undefined, windRandom);
        const damage = alreadyHitByFirst
          ? Number(((wave.attackSnapshot?.slashDmg || 0) * 0.40).toFixed(2)) : wave.dmg;
        hurt(e, damage * pierceScale * (e.type === "boss" ? (wave.attackSnapshot?.bossDamageMultiplier || 1) : e.type === "tank" ? (wave.attackSnapshot?.armoredDamageMultiplier || 1) : 1) * crit.mult, crit.isCrit, false, "blade", "", false, wave.bladeSound);
        if (state === "victory") return;
        if (katanaHits && e.hp < hpBefore) {
          if (wave.crosscutSecondary) katanaHits.crosscut++;
          else {
            katanaHits.wind++;
            if (wave.nearHits?.has(e)) katanaHits.both++;
          }
        }        if (!e.trialClone) SKILLFX.play("katana", "hit", 5, { x: e.x, y: e.y, ang: wave.ang, crit: crit.isCrit });
        if (wave.attackSnapshot?.hasDuoInkfire && !wave.inkfireUsed && wasBurned && e.hp < hpBefore && !e.shield && !e.vanish && !e.done) {
          wave.inkfireUsed = true;
          if (inkfireMarks.length < 16) {
            const baseDmg = wave.dmg * pierceScale;
            const damageBudget = Number((baseDmg * 0.20).toFixed(4));
            inkfireMarks.push({
              x: e.x,
              y: e.y,
              radius: 56,
              delay: 0.12,
              damageBudget,
              triggered: false
            });
          }
        }
      }
      // A long-range wind can leave the current camera while still having a
      // valid target in its advertised range. Rendering may cull off-screen
      // pixels, but combat flight must stop only at its world-distance cap.
      if (wave.traveled >= cap) wave.life = 0;
      releaseKatanaKnocks(wave, wave.life <= 0 || wave.hits.size >= pierceCap);
    }
    winds = winds.filter(p => p.life > 0);

    if (crosscuts.length > 0) {
      for (const cc of crosscuts) {
        cc.delay -= dt;
        if (cc.delay <= 0 && !cc.triggered) {
          cc.triggered = true;
          const tier = SKILLFX.tier(cc.level);
          if(cc.level===5 && winds.length<8){
            // Lv5 second cut is a real outgoing projectile, not an idle
            // crescent flashing at the courier's feet.
            const spec=cc.attackSnapshot;
            winds.push({
              x:cc.x,y:cc.y,originX:cc.x,originY:cc.y,
              vx:Math.cos(cc.faceAng)*1680,vy:Math.sin(cc.faceAng)*1680,
              ang:cc.faceAng,flipY:true,size:360,life:1.2,
              hits:new Set(),dmg:cc.dmg,traveled:0,
              maxTravel:spec.maxTravel,pierceLimit:spec.pierceLimit,
              pierceScale:spec.pierceScaleAfterThree,attackSnapshot:spec,
              critLvl:cc.critLvl,critChance:cc.critChance,
              mainHits:cc.mainHits,crosscutSecondary:true,inkfireUsed:false,bladeSound:cc.bladeSound
            });
          }else if(cc.level!==5){
            RENDERER.addSlashArc(cc.x, cc.y, cc.reach, cc.crossAng, 2.0, tier, true);
            SKILLFX.play("katana", "swing", cc.level, { x: cc.x, y: cc.y, ang: cc.crossAng, reach: cc.reach });
          }
          AUDIO.slash(cc.level);
          if (cc.level !== 5 && parry?.v5 && parry.stones.length) {
            for (const stone of parry.sealTargets({ x: cc.x, y: cc.y }, cc.crossAng, cc.reach, cc.arc)) {
              const baseSlash = cc.attackSnapshot ? cc.attackSnapshot.slashDmg : (cc.dmg / 0.60);
              const finalDmg = cc.stoneHits?.has(stone.id) ? Number((baseSlash * 0.40).toFixed(2)) : cc.dmg;
              const crit = rollCrit(cc.attackSnapshot || cc);
              const res = parry.damageSeal(stone, finalDmg * crit.mult, { crit: crit.isCrit, angle: cc.crossAng });
              if (res) SKILLFX.play("katana", "hit", cc.level, { x: stone.x, y: stone.y - 42, ang: cc.crossAng, crit: crit.isCrit });
            }
          }
          if(cc.level!==5)for (const e of enemies) {
            if (e.hp > 0 && !e.shield && !e.vanish && !e.done && !cc.hits.has(e)) {
              if (window.GAME_COMBAT_MATH.crosscutContains(e, cc)) {
                  cc.hits.add(e);
                  const isMainHit = cc.mainHits && cc.mainHits.has(e);
                  const baseSlash = cc.attackSnapshot ? cc.attackSnapshot.slashDmg : (cc.dmg / 0.60);
                  const finalDmg = isMainHit
                    ? Number((baseSlash * 0.40).toFixed(2))
                    : cc.dmg;
                  const crit = rollCrit(cc.attackSnapshot || cc);
                  const hpBefore = e.hp;
                  hurt(e, finalDmg * (e.type === "boss" ? (cc.attackSnapshot?.bossDamageMultiplier || 1) : e.type === "tank" ? (cc.attackSnapshot?.armoredDamageMultiplier || 1) : 1) * crit.mult, crit.isCrit, false, "blade");
                  if (state === "victory") return;
                  if (katanaHits && e.hp < hpBefore) katanaHits.crosscut++;
                  SKILLFX.play("katana", "hit", cc.level, { x: e.x, y: e.y, ang: cc.crossAng, crit: crit.isCrit });
              }
            }
          }
        }
      }
      crosscuts = crosscuts.filter(cc => !cc.triggered);
    }
    if (katanaHits && expansionLabRound.diagnostics) publishKatanaHits?.(katanaHits);

    if(sealed) return;
    // 1-F. 融合武器：奧義・墨焰斬 (fusion_inkblade)
    if (WL.fusion_inkblade > 0) {
      wT.fusion_inkblade = (wT.fusion_inkblade ?? 0) - dt;
      if (wT.fusion_inkblade <= 0) {
        const spec = resolveAttackSpec("fusion_inkblade", WL.fusion_inkblade, combatBuildState(), { faceAng: P.faceAng || 0 });
        const reach = spec.reach || 280;
        const faceAng = P.faceAng || 0;
        let hasEnemyInArc = false;
        for (const e of enemies) {
          if (e.hp > 0 && dist(P, e) <= reach) {
            let diff = Math.abs(Math.atan2(e.y - P.y, e.x - P.x) - faceAng);
            while (diff > Math.PI) diff = Math.abs(diff - 2 * Math.PI);
            if (diff <= (spec.arc || 2.0) / 2) {
              hasEnemyInArc = true;
              break;
            }
          }
        }
        if (!hasEnemyInArc) {
          wT.fusion_inkblade = 0.1;
        } else {
          wT.fusion_inkblade = wMax.fusion_inkblade = spec.cooldown || 1.2;
          fusionRecordCast("fusion_inkblade");
          playerAttackPoseT = Math.max(playerAttackPoseT, 0.56);
          window.SPRITECOOK_DEV?.restartAttack?.();
          window.PLAYER_V3_LIVE?.restartAttack?.();
          const crit = rollCrit(spec);
          let hitCount = 0;
          for (const e of enemies) {
            if (e.hp > 0 && !e.done && !e.vanish && !e.invulnerable && !e.untargetable && hitCount < (spec.maxTargets || 6) && dist(P, e) <= reach) {
              let diff = Math.abs(Math.atan2(e.y - P.y, e.x - P.x) - faceAng);
              while (diff > Math.PI) diff = Math.abs(diff - 2 * Math.PI);
              if (diff <= (spec.arc || 2.0) / 2) {
                hitCount++;
                const hitDmg = spec.slashDmg * crit.mult;
                hurt(e, hitDmg, crit.isCrit, false, "blade");
                if (state === "victory") return;
                fusionRecordDamage("fusion_inkblade", hitDmg);
                SKILLFX.play("katana", "hit", 5, { x: e.x, y: e.y, ang: faceAng, crit: crit.isCrit });
              }
            }
          }
          if (fusionEffects.length < FUSION_FX_MAX) {
            fusionEffects.push({
              kind: "fusion_inkblade",
              phase: "active",
              x: P.x,
              y: P.y,
              angle: faceAng,
              radius: reach,
              spread: spec.arc || 2.0,
              progress: 0,
              seed: Math.random() * 100,
              burnDuration: spec.scorchDuration || 2.5,
              burnAge: 0,
              life: 0.8,
              scorchDmg: Number((spec.slashDmg * 0.12).toFixed(2)),
              tick: 0
            });
          }
          AUDIO.slash(5);
        }
      }
    }

    // 1-G. 融合武器：奧義・雷狐居合 (fusion_foxiai)
    if (WL.fusion_foxiai > 0) {
      wT.fusion_foxiai = (wT.fusion_foxiai ?? 0) - dt;
      if (wT.fusion_foxiai <= 0) {
        const spec = resolveAttackSpec("fusion_foxiai", 1, combatBuildState(), { faceAng: P.faceAng || 0 });
        const faceAng = P.faceAng || 0;
        const preTargets = fusionLineTargets(P.x, P.y, faceAng, spec.reach, spec.hitWidth, spec.maxTargets);
        if (!preTargets.length || fusionEffects.length >= FUSION_FX_MAX) {
          wT.fusion_foxiai = 0.12;
        } else {
          wT.fusion_foxiai = wMax.fusion_foxiai = spec.cooldown;
          playerAttackPoseT = Math.max(playerAttackPoseT, 0.56);
          window.SPRITECOOK_DEV?.restartAttack?.();
          window.PLAYER_V3_LIVE?.restartAttack?.();
          fusionRecordCast("fusion_foxiai");
          fusionEffects.push({
            kind: "fusion_foxiai",
            phase: "warn",
            x: P.x,
            y: P.y,
            angle: faceAng,
            radius: spec.reach,
            spread: 0,
            width: spec.hitWidth,
            progress: 0,
            seed: Math.random() * 100,
            warn: spec.warn,
            life: spec.warn + 0.36,
            burnAge: 0,
            damage: spec.damage,
            maxTargets: spec.maxTargets,
            critChance: spec.critChance,
            critMult: spec.critMult,
            triggered: false,
            hitSet: new Set()
          });
          AUDIO.slash(5);
        }
      }
    }

    // 1-H. 融合武器：奧義・退魔符刃 (fusion_exorcistblade)
    if (WL.fusion_exorcistblade > 0) {
      wT.fusion_exorcistblade = (wT.fusion_exorcistblade ?? 0) - dt;
      if (wT.fusion_exorcistblade <= 0) {
        const spec = resolveAttackSpec("fusion_exorcistblade", 1, combatBuildState(), { faceAng: P.faceAng || 0 });
        const faceAng = P.faceAng || 0;
        const targets = fusionArcTargets(P.x, P.y, faceAng, spec.reach, spec.arc, spec.maxTargets);
        if (!targets.length || fusionEffects.length >= FUSION_FX_MAX) {
          wT.fusion_exorcistblade = 0.12;
        } else {
          wT.fusion_exorcistblade = wMax.fusion_exorcistblade = spec.cooldown;
          playerAttackPoseT = Math.max(playerAttackPoseT, 0.56);
          window.SPRITECOOK_DEV?.restartAttack?.();
          window.PLAYER_V3_LIVE?.restartAttack?.();
          fusionRecordCast("fusion_exorcistblade");
          const crit = rollCrit(spec);
          const marks = [];
          for (const e of targets) {
            const hitDmg = spec.slashDmg * crit.mult;
            hurt(e, hitDmg, crit.isCrit, false, "blade");
            if (state === "victory") return;
            fusionRecordDamage("fusion_exorcistblade", hitDmg);
            SKILLFX.play("katana", "hit", 5, { x: e.x, y: e.y, ang: faceAng, crit: crit.isCrit });
            marks.push({
              target: e,
              delay: spec.markDelay,
              damage: spec.burstDmg,
              radius: spec.burstRadius,
              triggered: false
            });
          }
          fusionEffects.push({
            kind: "fusion_exorcistblade",
            phase: "warn",
            x: P.x,
            y: P.y,
            angle: faceAng,
            radius: spec.reach,
            spread: spec.arc,
            progress: 0,
            seed: Math.random() * 100,
            warn: spec.warn,
            life: 0.85,
            burnAge: 0,
            marks,
            maxBurstTargets: spec.burstMaxTargets,
            critChance: spec.critChance,
            critMult: spec.critMult,
            splashHits: new Set()
          });
          AUDIO.slash(5);
        }
      }
    }

    // 1-I. 融合武器：奧義・妖火結界 (fusion_foxfirebarrier)
    if (WL.fusion_foxfirebarrier > 0) {
      wT.fusion_foxfirebarrier = (wT.fusion_foxfirebarrier ?? 0) - dt;
      if (wT.fusion_foxfirebarrier <= 0) {
        const spec = resolveAttackSpec("fusion_foxfirebarrier", 1, combatBuildState());
        const activeField = fusionEffects.some(fx => fx.kind === "fusion_foxfirebarrier");
        if (activeField || fusionEffects.length >= FUSION_FX_MAX) {
          wT.fusion_foxfirebarrier = 0.15;
        } else {
          wT.fusion_foxfirebarrier = wMax.fusion_foxfirebarrier = spec.cooldown;
          playerAttackPoseT = Math.max(playerAttackPoseT, 0.56);
          window.SPRITECOOK_DEV?.restartAttack?.();
          window.PLAYER_V3_LIVE?.restartAttack?.();
          fusionRecordCast("fusion_foxfirebarrier");
          fusionEffects.push({
            kind: "fusion_foxfirebarrier",
            phase: "warn",
            x: P.x,
            y: P.y,
            angle: 0,
            radius: spec.radius,
            spread: 0,
            progress: 0,
            seed: Math.random() * 100,
            warn: spec.warn,
            life: spec.duration,
            burnAge: 0,
            damage: spec.damage,
            pulses: spec.pulses,
            pulseInterval: spec.pulseInterval,
            nextPulse: spec.firstPulse,
            pulseIndex: 0,
            maxTargets: spec.maxTargets,
            knockback: spec.knockback,
            knocked: new Set(),
            critChance: spec.critChance,
            critMult: spec.critMult
          });
          AUDIO.barrier(5);
        }
      }
    }

    // 1-J. 融合武器：奧義・退魔封陣 (fusion_exorcistseal)
    if (WL.fusion_exorcistseal > 0) {
      wT.fusion_exorcistseal = (wT.fusion_exorcistseal ?? 0) - dt;
      if (wT.fusion_exorcistseal <= 0) {
        const spec = resolveAttackSpec("fusion_exorcistseal", 1, combatBuildState(), { faceAng: P.faceAng || 0 });
        const activeSeals = fusionEffects.filter(fx => fx.kind === "fusion_exorcistseal").length;
        if (activeSeals >= 2 || fusionEffects.length >= FUSION_FX_MAX) {
          wT.fusion_exorcistseal = 0.2;
        } else {
          const faceAng = P.faceAng || 0;
          const tx = P.x + Math.cos(faceAng) * spec.castRange;
          const ty = P.y + Math.sin(faceAng) * spec.castRange;
          wT.fusion_exorcistseal = wMax.fusion_exorcistseal = spec.cooldown;
          playerAttackPoseT = Math.max(playerAttackPoseT, 0.56);
          window.SPRITECOOK_DEV?.restartAttack?.();
          window.PLAYER_V3_LIVE?.restartAttack?.();
          fusionRecordCast("fusion_exorcistseal");
          fusionEffects.push({
            kind: "fusion_exorcistseal",
            phase: "warn",
            x: tx,
            y: ty,
            angle: faceAng,
            radius: spec.radius,
            spread: 0,
            progress: 0,
            seed: Math.random() * 100,
            warn: spec.warn,
            life: spec.duration,
            burnAge: 0,
            damage: spec.damage,
            pulses: spec.pulses,
            pulseInterval: spec.pulseInterval,
            nextPulse: spec.firstPulse,
            pulseIndex: 0,
            maxTargets: spec.maxTargets,
            critChance: spec.critChance,
            critMult: spec.critMult
          });
          AUDIO.thunder(5);
        }
      }
    }

    // 1-K. 融合武器：奧義・斬界輪 (fusion_slashwheel)
    if (WL.fusion_slashwheel > 0) {
      wT.fusion_slashwheel = (wT.fusion_slashwheel ?? 0) - dt;
      if (wT.fusion_slashwheel <= 0) {
        const spec = resolveAttackSpec("fusion_slashwheel", 1, combatBuildState(), { faceAng: P.faceAng || 0 });
        const near = enemies.some(e => e.hp > 0 && !e.vanish && !e.done && dist(P, e) <= spec.radius);
        if (!near || fusionEffects.length >= FUSION_FX_MAX) {
          wT.fusion_slashwheel = 0.12;
        } else {
          wT.fusion_slashwheel = wMax.fusion_slashwheel = spec.cooldown;
          playerAttackPoseT = Math.max(playerAttackPoseT, 0.56);
          window.SPRITECOOK_DEV?.restartAttack?.();
          window.PLAYER_V3_LIVE?.restartAttack?.();
          fusionRecordCast("fusion_slashwheel");
          fusionEffects.push({
            kind: "fusion_slashwheel",
            phase: "warn",
            x: P.x,
            y: P.y,
            angle: P.faceAng || 0,
            radius: spec.radius,
            spread: 0,
            progress: 0,
            seed: Math.random() * 100,
            warn: 0.18,
            life: (spec.expandTime || 0.45) + 0.8,
            burnAge: 0,
            expandTime: spec.expandTime || 0.45,
            currentRadius: 0,
            bands: (spec.bands || []).map(bd => ({ ...bd, hits: new Set(), fired: false })),
            critChance: spec.critChance,
            critMult: spec.critMult
          });
          AUDIO.slash(5);
        }
      }
    }

    // 1-L. 融合武器：奧義・狐雷天燈 (fusion_foxthunderlantern)
    if (WL.fusion_foxthunderlantern > 0) {
      wT.fusion_foxthunderlantern = (wT.fusion_foxthunderlantern ?? 0) - dt;
      if (wT.fusion_foxthunderlantern <= 0) {
        const spec = resolveAttackSpec("fusion_foxthunderlantern", 1, combatBuildState(), { faceAng: P.faceAng || 0 });
        const faceAng = P.faceAng || 0;
        const targets = enemies
          .filter(e => fusionTargetEligible(e) && dist(P, e) <= spec.lockRange)
          .sort((a, b) => dist(P, a) - dist(P, b))
          .slice(0, spec.count || 3);
        if (!targets.length || fusionEffects.length >= FUSION_FX_MAX) {
          wT.fusion_foxthunderlantern = 0.12;
        } else {
          wT.fusion_foxthunderlantern = wMax.fusion_foxthunderlantern = spec.cooldown;
          playerAttackPoseT = Math.max(playerAttackPoseT, 0.56);
          window.SPRITECOOK_DEV?.restartAttack?.();
          window.PLAYER_V3_LIVE?.restartAttack?.();
          fusionRecordCast("fusion_foxthunderlantern");
          const lanterns = [];
          const count = spec.count || 3;
          for (let i = 0; i < count; i++) {
            const t = targets[i] || null;
            const sa = faceAng + (i - (count - 1) / 2) * 0.8;
            const sx = P.x + Math.cos(sa) * 56;
            const sy = P.y + Math.sin(sa) * 56 - 36;
            lanterns.push({
              x: sx,
              y: sy,
              fromX: sx,
              fromY: sy,
              targetX: t ? t.x : P.x + Math.cos(sa) * 200,
              targetY: t ? t.y : P.y + Math.sin(sa) * 200,
              delay: (spec.warn ?? 0.12) + i * 0.06,
              struck: false,
              hitSet: new Set()
            });
          }
          fusionEffects.push({
            kind: "fusion_foxthunderlantern",
            phase: "warn",
            x: P.x,
            y: P.y,
            angle: faceAng,
            radius: spec.lockRange,
            spread: 0,
            progress: 0,
            seed: Math.random() * 100,
            warn: spec.warn ?? 0.12,
            life: (spec.warn ?? 0.12) + 1.05,
            burnAge: 0,
            lanterns,
            strikeRadius: spec.strikeRadius || 64,
            damage: spec.damage,
            maxTargets: spec.maxTargets || 3,
            splashScale: spec.splashScale || 0.5,
            critChance: spec.critChance,
            critMult: spec.critMult
          });
          // Thunder SFX is triggered at the first actual lantern strike, not before the image.
        }
      }
    }

    // 1-M. 融合武器：奧義・炎符祭 (fusion_flamefestival)
    if (WL.fusion_flamefestival > 0) {
      wT.fusion_flamefestival = (wT.fusion_flamefestival ?? 0) - dt;
      if (wT.fusion_flamefestival <= 0) {
        const spec = resolveAttackSpec("fusion_flamefestival", 1, combatBuildState(), { faceAng: P.faceAng || 0 });
        const faceAng = P.faceAng || 0;
        const near = enemies.some(e => e.hp > 0 && !e.vanish && !e.done && dist(P, e) <= spec.range);
        if (!near || fusionEffects.length >= FUSION_FX_MAX) {
          wT.fusion_flamefestival = 0.12;
        } else {
          wT.fusion_flamefestival = wMax.fusion_flamefestival = spec.cooldown;
          playerAttackPoseT = Math.max(playerAttackPoseT, 0.56);
          window.SPRITECOOK_DEV?.restartAttack?.();
          window.PLAYER_V3_LIVE?.restartAttack?.();
          fusionRecordCast("fusion_flamefestival");
          const count = spec.count || 4;
          const talismans = [];
          for (let i = 0; i < count; i++) {
            const sa = faceAng + (i - (count - 1) / 2) * 0.42;
            const travel = 150 + i * 40;
            talismans.push({
              fromX: P.x,
              fromY: P.y,
              x: P.x,
              y: P.y,
              targetX: P.x + Math.cos(sa) * travel,
              targetY: P.y + Math.sin(sa) * travel,
              delay: 0.28 + i * 0.12,
              exploded: false,
              hitSet: new Set()
            });
          }
          fusionEffects.push({
            kind: "fusion_flamefestival",
            phase: "warn",
            x: P.x,
            y: P.y,
            angle: faceAng,
            radius: spec.range,
            spread: 0,
            progress: 0,
            seed: Math.random() * 100,
            warn: spec.warn || 0.18,
            life: 1.75,
            burnAge: 0,
            talismans,
            embers: [],
            landRadius: spec.landRadius || 62,
            damage: spec.damage,
            maxTargets: spec.maxTargets || 3,
            emberTicks: spec.emberTicks || 2,
            emberInterval: spec.emberInterval || 0.35,
            emberRadius: spec.emberRadius || 48,
            emberDamage: spec.emberDamage,
            emberMaxTargets: spec.emberMaxTargets || 2,
            critChance: spec.critChance,
            critMult: spec.critMult
          });
          AUDIO.thunder(5);
        }
      }
    }

    // 1-N. 融合武器：奧義・雷陣封界 (fusion_thundercircle)
    if (WL.fusion_thundercircle > 0) {
      wT.fusion_thundercircle = (wT.fusion_thundercircle ?? 0) - dt;
      if (wT.fusion_thundercircle <= 0) {
        const spec = resolveAttackSpec("fusion_thundercircle", 1, combatBuildState(), { faceAng: P.faceAng || 0 });
        const active = fusionEffects.filter(fx => fx.kind === "fusion_thundercircle").length;
        const near = enemies.some(e => e.hp > 0 && !e.vanish && !e.done && dist(P, e) <= spec.radius);
        if (active >= 1 || !near || fusionEffects.length >= FUSION_FX_MAX) {
          wT.fusion_thundercircle = 0.15;
        } else {
          wT.fusion_thundercircle = wMax.fusion_thundercircle = spec.cooldown;
          playerAttackPoseT = Math.max(playerAttackPoseT, 0.56);
          window.SPRITECOOK_DEV?.restartAttack?.();
          window.PLAYER_V3_LIVE?.restartAttack?.();
          fusionRecordCast("fusion_thundercircle");
          fusionEffects.push({
            kind: "fusion_thundercircle",
            phase: "warn",
            x: P.x,
            y: P.y,
            angle: 0,
            radius: spec.radius,
            spread: 0,
            progress: 0,
            seed: Math.random() * 100,
            warn: 0.12,
            life: 0.12 + (spec.pulseCount - 1) * spec.pulseInterval + spec.pulseWarning + 0.65,
            burnAge: 0,
            pulses: spec.pulseCount,
            pulseInterval: spec.pulseInterval,
            nextPulse: 0.12,
            pulseIndex: 0,
            pulseDamage: spec.pulseDamage,
            pulseRadius: spec.pulseRadius,
            pulseWarning: spec.pulseWarning,
            strikes: [],
            critChance: spec.critChance,
            critMult: spec.critMult
          });
          // Thunder SFX is triggered on the first pulse's impact, after the image appears.
        }
      }
    }

    // 1-O. 融合武器：奧義・雷符神罰 (fusion_thundertalisman)
    if (WL.fusion_thundertalisman > 0) {
      wT.fusion_thundertalisman = (wT.fusion_thundertalisman ?? 0) - dt;
      if (wT.fusion_thundertalisman <= 0) {
        const spec = resolveAttackSpec("fusion_thundertalisman", 1, combatBuildState(), { faceAng: P.faceAng || 0 });
        const faceAng = P.faceAng || 0;
        const near = enemies.some(e => e.hp > 0 && !e.vanish && !e.done && dist(P, e) <= spec.range);
        if (!near || fusionEffects.length >= FUSION_FX_MAX) {
          wT.fusion_thundertalisman = 0.12;
        } else {
          wT.fusion_thundertalisman = wMax.fusion_thundertalisman = spec.cooldown;
          playerAttackPoseT = Math.max(playerAttackPoseT, 0.56);
          window.SPRITECOOK_DEV?.restartAttack?.();
          window.PLAYER_V3_LIVE?.restartAttack?.();
          fusionRecordCast("fusion_thundertalisman");
          const count = spec.count || 5;
          const talismans = [];
          for (let i = 0; i < count; i++) {
            const sa = faceAng + (i - (count - 1) / 2) * 0.26;
            const travel = 140 + (i % 3) * 50;
            talismans.push({
              fromX: P.x,
              fromY: P.y,
              x: P.x,
              y: P.y,
              targetX: P.x + Math.cos(sa) * travel,
              targetY: P.y + Math.sin(sa) * travel,
              delay: 0.32 + i * 0.14,
              struck: false,
              hitSet: new Set()
            });
          }
          fusionEffects.push({
            kind: "fusion_thundertalisman",
            phase: "warn",
            x: P.x,
            y: P.y,
            angle: faceAng,
            radius: spec.range,
            spread: 0,
            progress: 0,
            seed: Math.random() * 100,
            warn: 0.12,
            life: 1.95,
            burnAge: 0,
            talismans,
            arcs: [],
            strikeRadius: spec.strikeRadius || 70,
            warnStrike: spec.warn || 0.36,
            damage: spec.damage,
            maxTargets: spec.maxTargets || 4,
            // 新：天狐雷額外判定參數
            thunderTickDamage: spec.thunderTickDamage,
            thunderTickRadius: spec.thunderTickRadius,
            thunderTickBossScale: spec.thunderTickBossScale,
            // 舊鏈欄位保留為 0（相容 renderer，不再使用）
            chainRadius: 0,
            chainScale: 0,
            chainMax: 0,
            critChance: spec.critChance,
            critMult: spec.critMult
          });
          AUDIO.thunder(5);
        }
      }
    }

    // 2. 淨化靈陣 (Barrier AoE) - 360 度全方位退魔衝擊環（全新卡牌秘術技能）
    if (WL.barrier > 0) {
      wT.barrier -= dt;
      if (wT.barrier <= 0) {
        const spec = resolveAttackSpec("barrier", WL.barrier, combatBuildState());
        wT.barrier = wMax.barrier = spec.cooldown;
        const r = spec.radius;
        if (spec.isAwakened && spec.sanctuary) {
          sacredSanctuary = { x: P.x, y: P.y, r: spec.sanctuary.radius, life: spec.sanctuary.duration, maxLife: spec.sanctuary.duration, level: spec.level };
        }
        SKILLFX.play("barrier", "cast", spec.level, { x: P.x, y: P.y, r });
        let hitAny = false;
        for (const e of enemies) {
            if (e.hp > 0 && !e.shield && !e.vanish && !e.done && dist(P, e) <= r) {
            if (!e.trialClone) hitAny = true;
            const crit = rollCrit(spec);
            hurt(e, spec.damage * crit.mult, crit.isCrit, false, "", "barrier");
            if (state === "victory") return;
            if (e.hp > 0 && e.type !== "boss" && spec.slowDuration > 0) e.slowT = Math.max(e.slowT || 0, spec.slowDuration);
            if (spec.knockback > 0 && e.type !== "boss") knockback(e, spec.knockback);
            if (!e.trialClone) burst(e.x, e.y, "#ffe082", 6);
          }
        }
        if (hitAny) RENDERER.triggerShake(5);
        AUDIO.barrier(spec.level);

        if (spec.hasPulse && barrierPulses.length < 4) {
          barrierPulses.push({
            x: P.x,
            y: P.y,
            delay: spec.pulseDelay || 0.18,
            radius: spec.radius,
            damage: spec.damage,
            knockback: spec.knockback,
            level: spec.level,
            hits: new Set(),
            derivationDepth: (spec.derivationDepth || 0) + 1,
            critLvl: spec.critLvl,
            critChance: spec.critChance,
            attackSnapshot: { ...spec }
          });
        }
      }
    }

    if (barrierPulses.length > 0) {
      for (const bp of barrierPulses) {
        bp.delay -= dt;
        if (bp.delay <= 0 && !bp.triggered) {
          bp.triggered = true;
          SKILLFX.play("barrier", "cast", bp.level, { x: bp.x, y: bp.y, r: bp.radius });
          AUDIO.barrier(bp.level);
          let hitAny = false;
          for (const e of enemies) {
            if (e.hp > 0 && !e.shield && !e.vanish && !e.done && !bp.hits.has(e)) {
              if (Math.hypot(e.x - bp.x, e.y - bp.y) <= bp.radius) {
                bp.hits.add(e);
                if (!e.trialClone) hitAny = true;
                const crit = rollCrit(bp.attackSnapshot || bp);
                hurt(e, bp.damage * crit.mult, crit.isCrit, false, "", "barrier");
                if (state === "victory") return;
                if (e.hp > 0 && e.type !== "boss" && bp.attackSnapshot?.slowDuration > 0) e.slowT = Math.max(e.slowT || 0, bp.attackSnapshot.slowDuration);
                if (bp.knockback > 0 && e.type !== "boss") knockback(e, bp.knockback, bp);
                if (!e.trialClone) burst(e.x, e.y, "#ffe082", 6);
              }
            }
          }
          if (hitAny) RENDERER.triggerShake(3);
        }
      }
      barrierPulses = barrierPulses.filter(bp => !bp.triggered);
    }

    if (sacredSanctuary && sacredSanctuary.life > 0) {
      sacredSanctuary.life -= dt;
    }

    // 2/3 of the visible distance from the character toward the viewport edge
    // along EACH needle heading. Respect world camera zoom and ground tilt.
    const needleReturnTravel = angle => {
      const zoom = Math.max(0.25, window.VIEWPORT?.worldZoom?.() || 1);
      const edgeX = (W * 0.5 / zoom) / Math.max(0.0001, Math.abs(Math.cos(angle)));
      const edgeY = (H * 0.5 / (zoom * tiltK())) / Math.max(0.0001, Math.abs(Math.sin(angle)));
      return Math.max(120, Math.min(1100, Math.min(edgeX, edgeY) * 0.72));
    };

    // 3. 天狐靈針 (Needles) - 面朝方向多發穿甲破魔靈針
    if (WL.needle > 0) {
      if (!needleQueued.length) wT.needle -= dt;
      if (wT.needle <= 0 && needleQueued.length === 0) {
        const spec = resolveAttackSpec("needle", WL.needle, combatBuildState());
        wT.needle = wMax.needle = spec.cooldown;
        const split = spec.refinement && !spec.isAwakened;
        const count = spec.count;
        const moveDir = move();
        let shootAng = 0;
        if (Math.hypot(moveDir.x, moveDir.y) > 0.1) {
          shootAng = Math.atan2(moveDir.y, moveDir.x);
        } else {
          const near = window.GAME_COMBAT_MATH.nearestLaunchTarget(enemies, P, 450);
          shootAng = near ? Math.atan2(near.y - P.y, near.x - P.x) : P.faceAng;
        }

        if (spec.isAwakened) {
          // Delay the focused shot past the target's 0.2s needle hit gate.
          // Return needles keep their original radial paths in both legs.
          const volley = spec.frost ? { used: false, hits: new Set() } : null;
          for (let i = 0; i < count; i++) {
            needleQueued.push({
              wait: (i + 1) * spec.volleyInterval,
              angle: shootAng + i * Math.PI * 2 / count,
              spec, volley, needleBurst: i === 0
            });
          }
          for (const wait of [.28,.52]) needleQueued.push({
            wait, angle:shootAng, spec, volley, damageScale:spec.refinement.focusScale,
            aimAtRelease:true
          });
        } else {
          const spread = spec.spread;
          const volley = spec.frost ? { used: false, hits: new Set() } : null;
          const delayedCount = split ? (spec.level === 3 ? 2 : 1) : 0;
          const firstCount = count - delayedCount;
          if (split) for (let i=0;i<delayedCount;i++) needleQueued.push({
            wait:.24, angle:shootAng+(i-(delayedCount-1)/2)*Math.PI*8/180, spec, volley, ground:true,
            damageScale:spec.refinement?.splitScale
          });
          for (let i = 0; i < firstCount; i++) {
            const a = shootAng + (i - (firstCount - 1) / 2) * (spread / Math.max(1, firstCount - 1));
            needles.push({
              x: P.x, y: P.y,
              originX: P.x, originY: P.y,
              vx: Math.cos(a) * spec.speed, vy: Math.sin(a) * spec.speed,
              life: spec.hasReturn ? Math.max(spec.life, needleReturnTravel(a) / spec.speed * 2.5 + 0.28) : spec.life,
              level: spec.level,
              curve: false, launchAng: a, ang: a, age: 0,
              aimX: P.x + Math.cos(shootAng) * spec.range, aimY: P.y + Math.sin(shootAng) * spec.range,
              dmg: spec.damage, // 快照傷害，飛行途中不回寫
              baseDmg: spec.baseDamage,
              speed: spec.speed,
              range: spec.range,
              hits: new Set(), // 命中同敵去重
              trail: 0,
              ice: spec.frost || false,
              frost: spec.frost || false,
              volley,
              tracking: spec.tracking || false,
              turnRate: spec.turnRate || 4.2,
              seekRange: spec.seekRange || 480,
              target: null,
              attackSnapshot: spec,
              hasPierce: spec.hasPierce || false,
              pierceBonusScale: spec.pierceBonusScale || 0,
              maxPierceBonusHits: spec.maxPierceBonusHits || 0,
              pierceBonusMax: spec.pierceBonusMax || 0,
              pierceHits: 0,
              pierceBonusCount: 0,
              pierceBonusScaleTotal: 0,
              hasReturn: spec.hasReturn || false,
              returnDistance: spec.hasReturn ? needleReturnTravel(a) : 0,
              distanceTraveled: 0,
              returned: false,
              returning: false
            });
          }
        }
        if (!spec.isAwakened) SKILLFX.play("needle", "fire", spec.level, { x: P.x + Math.cos(shootAng) * 28, y: P.y + Math.sin(shootAng) * 28, frost: spec.frost });
        if (!spec.isAwakened) AUDIO.needle(spec.level);
      }
    }

    // Lv5 每枚按順時針排程到點才出針；變異和傷害沿用施放時快照。
    const hadNeedleVolley = needleQueued.length > 0;
    const lastNeedleSpec = needleQueued.at(-1)?.spec;
    for (const queued of needleQueued) {
      queued.wait -= dt;
      // Tolerate floating point slivers (0.15 - 0.05*3) so shots land
      // exactly on each 0.05s boundary, not one frame late.
      if (queued.wait > 0.000001) continue;
      const spec = queued.spec;
      // Back-mounted spirit needles: 60 upright pixels above the feet.
       // Combat stays on the ground plane. The back-mounted visual launch
       // lifts only the artwork, avoiding a 100px miss at tilt=0.6.
       const originX = P.x - (queued.ground ? 0 : Math.cos(P.faceAng || 0) * 16);
       const originY = P.y;
       const visualLift = queued.ground ? 0 : 60 / tiltK();
       const aimed = queued.aimAtRelease && window.GAME_COMBAT_MATH.nearestLaunchTarget(enemies,
         {x:originX,y:originY}, Math.min(spec.range, spec.life * spec.speed));
       const a = aimed ? Math.atan2(aimed.y - originY, aimed.x - originX)
         : queued.aimAtRelease ? P.faceAng || 0 : queued.angle;
       needles.push({
         x: originX, y: originY, originX, originY, visualLift, visualAge:0,
        vx: Math.cos(a) * spec.speed, vy: Math.sin(a) * spec.speed,
        life: spec.hasReturn ? Math.max(spec.life, needleReturnTravel(a) / spec.speed * 2.5 + 0.28) : spec.life,
        level: spec.level, curve: false,
        launchAng: a, ang: a, age: 0,
        aimX: originX + Math.cos(a) * spec.range,
        aimY: originY + Math.sin(a) * spec.range,
        dmg: spec.damage * (queued.damageScale ?? 1), baseDmg: spec.baseDamage, speed: spec.speed,
        range: spec.range, hits: new Set(), trail: 0,
        ice: spec.frost, frost: spec.frost,
        tracking: spec.tracking, turnRate: spec.turnRate || (queued.ground ? 4.2 : 4.8),
        seekRange: spec.seekRange || 480, target: null,
        attackSnapshot: spec, volley: queued.volley,
        hasPierce: spec.hasPierce || false,
        pierceBonusScale: spec.pierceBonusScale || 0,
        maxPierceBonusHits: spec.maxPierceBonusHits || 0,
        pierceBonusMax: spec.pierceBonusMax || 0,
        pierceHits: 0, pierceBonusCount: 0, pierceBonusScaleTotal: 0,
        hasReturn: spec.hasReturn || false,
        returnDistance: spec.hasReturn ? needleReturnTravel(a) : 0,
        distanceTraveled: 0, returned: false, returning: false
      });
      SKILLFX.play("needle", "fire", spec.level, {
         x: originX + Math.cos(a) * 20, y: originY - visualLift + Math.sin(a) * 20, frost: spec.frost
      });
      if (queued.needleBurst) AUDIO.needleBurst();
      else if (!spec.isAwakened) AUDIO.needle(spec.level);
    }
    needleQueued = needleQueued.filter(q => q.wait > 0.000001);
    // The volley itself is never counted as cooldown. The 1s timer begins
    // only once its final (eighth) projectile has actually been emitted.
    if (hadNeedleVolley && needleQueued.length === 0) {
      const spec = resolveAttackSpec("needle", WL.needle, combatBuildState());
      if (lastNeedleSpec?.refinement) {
        wMax.needle = lastNeedleSpec.cooldown;
        wT.needle = lastNeedleSpec.cooldown - (lastNeedleSpec.level < 5 ? .24 : 0);
      } else wT.needle = wMax.needle = spec.cooldown;
    }

    for (const nd of needles) {
      nd.visualAge = (nd.visualAge || 0) + dt;
      // The needle departs from the courier's back and settles into its
      // ground-plane collision path over the first 0.18 seconds of flight.
      nd.visualOffsetY = (nd.visualLift || 0) *
        Math.max(0, 1 - nd.visualAge / 0.18);
      if (!nd.returning) {
        EVOLUTIONS.curve(nd, dt);
        if (nd.tracking && (!nd.curve || nd.curved || nd.curveDone)) {
          if (!nd.target || nd.target.hp <= 0 || nd.target.shield || nd.target.vanish || nd.target.done || nd.target.invulnerable || nd.target.untargetable ||              dist(nd, nd.target) > (nd.seekRange || 480)) {
            nd.target = null;
            nd.retargetT = (nd.retargetT || 0) - dt;
            if (nd.retargetT <= 0) {
              nd.retargetT = 0.12;
              nd.target = window.GAME_COMBAT_MATH.needleSeekTarget(enemies, nd);
            }
          }
          if (nd.target && nd.target.hp > 0 && !nd.target.shield && !nd.target.vanish && !nd.target.done && !nd.target.invulnerable && !nd.target.untargetable) {
            const targetAng = Math.atan2(nd.target.y - nd.y, nd.target.x - nd.x);
            const diff = Math.atan2(Math.sin(targetAng - nd.ang), Math.cos(targetAng - nd.ang));
            const maxTurn = (nd.turnRate || 4.2) * dt;
            const turn = Math.max(-maxTurn, Math.min(maxTurn, diff));
            nd.ang += turn;
            nd.vx = Math.cos(nd.ang) * nd.speed;
            nd.vy = Math.sin(nd.ang) * nd.speed;
          }
        }
      }
      const prevX = nd.x, prevY = nd.y;
      if (nd.returning) {
        // On the boomerang arc the needle tip follows the moving tangent.
        nd.returnElapsed = (nd.returnElapsed || 0) + dt;
        const progress = Math.min(1, nd.returnElapsed / nd.returnDuration);
        const bulge = Math.sin(progress * Math.PI) * nd.returnArc;
        const px = -Math.sin(nd.launchAng), py = Math.cos(nd.launchAng);
        nd.x = nd.returnStartX + (nd.originX - nd.returnStartX) * progress + px * bulge;
        nd.y = nd.returnStartY + (nd.originY - nd.returnStartY) * progress + py * bulge;
        nd.vx = (nd.x - prevX) / Math.max(.001, dt);
        nd.vy = (nd.y - prevY) / Math.max(.001, dt);
        if(Math.hypot(nd.vx,nd.vy)>0.01)nd.ang=Math.atan2(nd.vy,nd.vx);
        nd.life -= dt;
      } else if (!EVOLUTIONS.move(nd, dt, nd.curve ? blocked : null, 6)) continue;
      const stepDist = Math.hypot(nd.x - prevX, nd.y - prevY);

      if (nd.hasReturn && !nd.returned) {
        nd.distanceTraveled = (nd.distanceTraveled || 0) + stepDist;
        if (nd.distanceTraveled >= nd.returnDistance) {
          nd.returned = true;
          nd.returning = true;
          nd.curve = false;
          nd.curved = true;
          nd.curveDone = true;
          nd.tracking = false;
          nd.returnStartX = nd.x;
          nd.returnStartY = nd.y;
          nd.returnElapsed = 0;
          nd.returnDuration = Math.max(0.40, nd.returnDistance * 1.22 / (nd.speed || 640));
          // Handedness alternates with launch angle, not with player facing.
          nd.returnArc = Math.max(54, Math.min(145, nd.returnDistance * 0.27)) * (Math.sin(nd.launchAng * 2.7) >= 0 ? 1 : -1);
        }
      } else if (nd.returning) {
        if (nd.returnElapsed >= nd.returnDuration) nd.life = 0;
      }
      if ((nd.trail -= dt) <= 0) {
        nd.trail = 0.03;
        SKILLFX.play("needle", "trail", nd.level ?? WL.needle, { x: nd.x, y: nd.y - (nd.visualOffsetY || 0), ang: Math.atan2(nd.vy, nd.vx), frost: nd.frost });
      }
      for (const e of enemies) {
        const returnBonusHit = nd.hasReturn && nd.returning && nd.hits?.has(e) && !nd.returnBonusHits?.has(e);
        if (e.hp > 0 && !e.invulnerable && !e.untargetable && (returnBonusHit || (!(e.inb > elapsed) && !nd.hits?.has(e))) && dist(e, nd) < (e.type === "boss" ? 54 : 30)) {
          if (e.trialClone) {
            nd.hits?.add(e);
            if (nd.returning) (nd.returnBonusHits ??= new Set()).add(e);
            hurt(e, 0, false, false, "", "needle");
            continue;
          }
          if (returnBonusHit) {
            (nd.returnBonusHits ??= new Set()).add(e);
          } else {
            e.inb = elapsed + 0.2;
            nd.hits?.add(e);
          }
          let dmg = returnBonusHit ? nd.dmg * 0.35 : nd.dmg;
          if (!returnBonusHit && nd.hasPierce && !e.shield) {
            nd.pierceHits = (nd.pierceHits || 0) + 1;
            if (nd.pierceHits > 1) {
              const maxHits = nd.maxPierceBonusHits ?? 2;
              const bonusCount = nd.pierceBonusCount || 0;
              if (bonusCount < maxHits) {
                const maxBudget = nd.pierceBonusMax ?? 0.30;
                const usedScale = nd.pierceBonusScaleTotal || 0;
                const remainingScale = Math.max(0, maxBudget - usedScale);
                const addScale = Math.min(nd.pierceBonusScale ?? 0.15, remainingScale);
                if (addScale > 0) {
                  dmg = nd.dmg * (1 + addScale);
                  nd.pierceBonusCount = bonusCount + 1;
                  nd.pierceBonusScaleTotal = usedScale + addScale;
                }
              }
            }
          }
          hurt(e, dmg, false, false, "", "needle");
          if (state === "victory") return;
          if (!returnBonusHit && (nd.frost || nd.ice)) applyFrost(e, elapsed, nd.volley || null);
          SKILLFX.play("needle", "hit", nd.level ?? WL.needle, { x: nd.x, y: nd.y, frost: nd.frost });
        }
      }
    }
    needles = needles.filter(nd => nd.life > 0);

    // 4. 陰陽符：單向飛行，命中後黏住，延遲爆炸一次。
    if (WL.boom > 0) {
      wT.boom -= dt;
      if (wT.boom <= 0) {
        const t = window.GAME_COMBAT_MATH.nearestLaunchTarget(enemies, P, 540);
        if (!t) {
          wT.boom = 0.15;
        } else {
          const spec = resolveAttackSpec("boom", WL.boom, combatBuildState());
          wT.boom = wMax.boom = spec.cooldown;
          const count = spec.count;
          const baseAng = Math.atan2(t.y - P.y, t.x - P.x);
          const castState = { frostsealUsed: false, cinderUsed: false };
          const castSide = boomSecondSide;
          if (count % 2 === 0) boomSecondSide = -boomSecondSide;
          for (let i = 0; i < count; i++) {
            // Even volleys used to straddle the aim line. Keep a central
            // talisman; alternate the extra left/right spread each cast.
            const offset = count % 2 === 0
              ? (i - (count - 2) / 2) * castSide
              : i - (count - 1) / 2;
            const a = baseAng + offset * spec.spread;
            proj.push({
              x: P.x, y: P.y,
              vx: Math.cos(a) * spec.speed,
              vy: Math.sin(a) * spec.speed,
              ang: a,
              speed: spec.speed,
              t: 0,
              life: spec.life,
              fuse: 0,
              initialFuse: spec.fuse,
              level: spec.level,
              stuck: false,
              target: null,
              seekTarget: null,
              retargetT: 0,
              searchCount: 0,
              tracking: spec.tracking,
              turnRate: spec.turnRate || 4.2,
              seekRange: spec.seekRange,
              hasSeek: spec.hasSeek,
              frost: spec.frost,
              hasFrost: spec.hasFrost,
              hasDuoFrostseal: spec.hasDuoFrostseal,
              hasDuoCinderseal: spec.hasDuoCinderseal,
              castState: castState,
              exploded: false,
              radius: spec.radius,
              damage: spec.damage,
              splashDamage: spec.splashDamage,
              knockback: spec.knockback,
              hasSplitblast: spec.hasSplitblast,
              splitblastDelay: spec.splitblastDelay,
              splitblastRadius: spec.splitblastRadius,
              splitblastDirectDamage: spec.splitblastDirectDamage,
              splitblastSplashDamage: spec.splitblastSplashDamage,
              mutations: [...spec.mutations]
            });
          }
          if (typeof AUDIO.ofudaLaunch === "function") AUDIO.ofudaLaunch(WL.boom);
          else AUDIO.boomerang(WL.boom);
        }
      }
    }

    if (splitblasts.length > 0) {
      for (const sb of splitblasts) {
        sb.delay -= dt;
        if (sb.delay <= 0) {
          sb.triggered = true;
          SKILLFX.play("boom", "hit", sb.level, { x: sb.x, y: sb.y, r: sb.radius, secondary: true });
          for (const e of enemies) {
            if (e.hp <= 0 || e.shield || e.invulnerable || e.untargetable || sb.hits.has(e)) continue;
            if (dist(e, sb) <= sb.radius) {
              sb.hits.add(e);
              const isPrimary = (e === sb.primaryTarget);
              const dmg = isPrimary ? sb.directDamage : sb.splashDamage;
              hurt(e, dmg, false, false, "", "boom");
              if (state === "victory") return;
            }
          }
        }
      }
      splitblasts = splitblasts.filter(sb => !sb.triggered);
    }

    for (const q of proj) {
      const rank = q.level ?? WL.boom;
      if (q.stuck) {
        if (!boomTargetLive(q)) { explodeTalisman(q); continue; }
        q.x = q.target.x;
        q.y = q.target.y;
        q.fuse -= dt;
        if (q.fuse <= 0) explodeTalisman(q);
        continue;
      }

      if (q.tracking) {
        if (q.seekTarget) {
          if (q.seekTarget.hp <= 0 || q.seekTarget.shield || q.seekTarget.vanish || q.seekTarget.done || q.seekTarget.invulnerable || q.seekTarget.untargetable || !enemies.includes(q.seekTarget) || dist(q, q.seekTarget) > q.seekRange) {
            q.seekTarget = null;
          }
        }
        q.retargetT = (q.retargetT || 0) - dt;
        if (!q.seekTarget && q.retargetT <= 1e-4) {
          q.retargetT = 0.20;
          q.searchCount = (q.searchCount || 0) + 1;
          q.seekTarget = window.GAME_COMBAT_MATH.boomHomingTarget(enemies, q);
        }
        if (q.seekTarget) {
          const curAng = (typeof q.ang === "number") ? q.ang : Math.atan2(q.vy, q.vx);
          const targetAng = Math.atan2(q.seekTarget.y - q.y, q.seekTarget.x - q.x);
          const diff = Math.atan2(Math.sin(targetAng - curAng), Math.cos(targetAng - curAng));
          const maxTurn = (q.turnRate || 4.2) * dt;
          const turn = Math.max(-maxTurn, Math.min(maxTurn, diff));
          const newAng = Math.atan2(Math.sin(curAng + turn), Math.cos(curAng + turn));
          q.ang = newAng;
          const spd = q.speed || 880;
          q.vx = Math.cos(newAng) * spd;
          q.vy = Math.sin(newAng) * spd;
        }
      }

      q.t += dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.life -= dt;
      if ((q.trail = (q.trail || 0) - dt) <= 0) { q.trail = 0.035; SKILLFX.play("boom", "trail", rank, { x: q.x, y: q.y }); }
      const stickTarget = window.GAME_COMBAT_MATH.boomStickTarget(enemies, q);
      if (stickTarget?.trialClone) {
        if (!q.whiffed?.has(stickTarget)) {
          (q.whiffed ||= new Set()).add(stickTarget);
          hurt(stickTarget, 0, false, false, "", "boom");
        }
      } else if (stickTarget) {
          const e = stickTarget;
          q.stuck = true;
          // Only a short-flight attachment to the Boss receives the bonus.
          if (rank === 5 && e.type === "boss" && q.t * q.speed <= 145) q.closeBossAttach = true;
          q.target = e;
          q.seekTarget = null;
          q.fuse = q.initialFuse ?? BOOM_FUSE;
          q.x = e.x;
          q.y = e.y;
          q.vx = 0;
          q.vy = 0;
          continue;
      }
      if (q.life <= 0) q.done = true;
    }
    proj = proj.filter(q => !q.done);
    boomLv5BurstFx = boomLv5BurstFx.filter(fx => (fx.life -= dt) > 0);

    // 5. 狐火環繞 + 脫離追擊
    if (WL.fire > 0) {
      fireSfxT = Math.max(0, fireSfxT - dt);
      let fireHit = false;
      const fireSpec = resolveAttackSpec("fire", WL.fire, combatBuildState());
      fAng += dt * fireSpec.angularSpeed;
      const emitEmber = (fireEmitT -= dt) <= 0;
      if (emitEmber) fireEmitT = 0.05;
      const count = fireSpec.count;
      let awaySlots = null;
      if (ghosts.length) {
        for (let gi = 0; gi < ghosts.length; gi++) {
          const p = ghosts[gi];
          if (p.fireAttack && p.life > 0 && p.level === WL.fire) {
            if (!awaySlots) awaySlots = new Set();
            awaySlots.add(p.slot);
          }
        }
      }
      for (let i = 0; i < count; i++) {
        if (awaySlots && awaySlots.has(i)) continue;
        const a = fAng + (i * 6.283) / count;
        const fx = P.x + Math.cos(a) * fireSpec.rx, fy = P.y + Math.sin(a) * fireSpec.ry;
        if (emitEmber) {
          SKILLFX.play("fire", "ember", WL.fire, { x: fx, y: fy, ang: a, vx:-Math.sin(a)*fireSpec.rx*fireSpec.angularSpeed, vy:Math.cos(a)*fireSpec.ry*fireSpec.angularSpeed });
        }
        for (const e of enemies) {
          if (window.GAME_COMBAT_MATH.foxfireOrbitContact(e, fx, fy, elapsed)) {
            e.ifr = elapsed + fireSpec.hitInterval;
            const hpBefore = e.hp;
            hurt(e, fireSpec.contactDamage, false, false, "", "fire");
            if (state === "victory") return;
            if (e.hp < hpBefore) {
              fireHit = true;
              if (e.hp > 0 && e.type !== "boss" && fireSpec.slowDuration > 0) e.slowT = Math.max(e.slowT || 0, fireSpec.slowDuration);
              if ((fireSpec.hasDuoInkfire || fireSpec.hasDuoCinderseal) && e.hp > 0 && !e.shield && !e.vanish && !e.done) {
                e.fireBurnEnds = elapsed + 1.0;
              }
            }
            SKILLFX.play("fire", "hit", WL.fire, { x: fx, y: fy });
          }
        }
      }
      if (fireHit && fireSfxT <= 0) { AUDIO.fireball(WL.fire); fireSfxT = 0.15; }
      // Lv1–3 僅維持環繞與接觸傷害；Lv4 才准許三顆脫離追擊。
      if(WL.fire===4 || fireSpec.earlyRelease){
        fireAttackT=Math.max(0,fireAttackT-dt);
        const targets=window.GAME_COMBAT_MATH.foxfireLaunchTargets(enemies, P);
        if(fireAttackT<=0 && targets.length && !ghosts.some(p=>p.fireAttack&&p.life>0)){
          const n=Math.min(fireSpec.attackCount,count);
          for(let k=0;k<n;k++){
            const slot=Math.floor(k*count/n),a=fAng+(slot*6.283)/count;
            const spirit = EVOLUTIONS.fireSpirit(P,a,WL.fire,slot);
            spirit.x = P.x + Math.cos(a) * fireSpec.rx;
            spirit.y = P.y + Math.sin(a) * fireSpec.ry;
            spirit.spiritDamage = fireSpec.spiritDamage;
            spirit.hasDuoInkfire = !!fireSpec.hasDuoInkfire;
            spirit.hasDuoCinderseal = !!fireSpec.hasDuoCinderseal;
            ghosts.push(spirit);
          }
          AUDIO.fireball(WL.fire); // Detached foxfire uses the same sound as orbiting flames.
          fireAttackT=fireSpec.spiritCooldown;
        }
      }
    }

    // MAX: 0.35s entry, 1.5s fully visible, 0.35s exit, then 5s offscreen.
    if(WL.fire===5){
      wT.fire=Math.max(0,wT.fire-dt);
      // Group search is quadratic; avoid running it every cooldown frame or
      // while an existing dragon is still alive. Targeting itself is pure.
      const canSummon = wT.fire<=0 && !ghosts.some(g=>g.dragon&&g.life>0);
      const target = canSummon ? window.GAME_COMBAT_MATH.dragonFireTarget(enemies, P) : null;
      if(target){
        const dragonSpec = resolveAttackSpec("fire", 5, combatBuildState());
        wT.fire=wMax.fire=dragonSpec.cooldown;
        const cam=RENDERER.getCam(),view=worldViewBounds();
        const left=cam.x+view.left,right=cam.x+view.right,top=cam.y+view.top,bottom=cam.y+view.bottom;
        // 黑龍在原版尺寸上放大 1.5 倍，仍維持左右側入場。
        const face=target.x>=P.x?1:-1,size=clamp(view.width*0.66,450,1020);
        // Count the visible bounds of the centered dragon raster, not merely
        // its anchor: no more than 22% of the camera width enters the screen.
        const visibleW=Math.min(size*0.4,view.width*0.22);
        const endX=face>0?left-size/2+visibleW:right+size/2-visibleW;
        const startX=face>0?left-size*0.8:right+size*0.8;
        const y=clamp(P.y-90,top+view.height*0.27,bottom-view.height*0.23);
        const summoned=EVOLUTIONS.dragon(P,face>0?0:Math.PI,Math.random()*6.283,{startX,endX,y,size});
        summoned.target=target;
        summoned.dragonDirectDmg = dragonSpec.dragonDirectDmg;
        summoned.dragonSplashDmg = dragonSpec.dragonSplashDmg;
        summoned.dragonScorchDmg = dragonSpec.dragonScorchDmg;
        summoned.scorchDuration = dragonSpec.scorchDuration;
        summoned.scorchRadius = dragonSpec.scorchRadius;
        summoned.hasDuoInkfire = !!dragonSpec.hasDuoInkfire;
        summoned.hasDuoCinderseal = !!dragonSpec.hasDuoCinderseal;
        ghosts.push(summoned);
        AUDIO.fireDragon?.();
      }
    }
    for(const spirit of ghosts){
      if(spirit.dragon){
        // Follow the visible screen edge as the courier and camera move.
        if(spirit.entry){
          const cam=RENDERER.getCam(),view=worldViewBounds(),side=spirit.faceX,size=spirit.size;
          const left=cam.x+view.left,right=cam.x+view.right,top=cam.y+view.top,bottom=cam.y+view.bottom;
          spirit.entry.startX=side>0?left-size*0.8:right+size*0.8;
          const visibleW=Math.min(size*0.4,view.width*0.22);
          spirit.entry.endX=side>0?left-size/2+visibleW:right+size/2-visibleW;
          spirit.entry.y=clamp(P.y-90,top+view.height*0.27,bottom-view.height*0.23);
        }
        if(!EVOLUTIONS.dragonStep(spirit,dt,P,blocked))continue;
      }
      else if(spirit.fireAttack){if(!EVOLUTIONS.fireSpiritStep(spirit,dt,P,enemies,blocked))continue;}
      else {EVOLUTIONS.seek(spirit,dt,enemies);if(!EVOLUTIONS.move(spirit,dt,blocked,10))continue;}
      if(!spirit.dragon&&(spirit.trail-=dt)<=0){spirit.trail=0.05;SKILLFX.play("fire","ghostTrail",spirit.level??5,spirit);}
      if(spirit.dragon){
        if(!spirit.shot && spirit.age>=0.60){
          const target=(spirit.target?.hp>0&&!spirit.target.shield?spirit.target:null)
            || window.COMBAT_TARGETING?.nearest(enemies, spirit, e => e.hp > 0 && !e.shield)
            || enemies.filter(e=>e.hp>0&&!e.shield).sort((a,b)=>dist(spirit,a)-dist(spirit,b))[0] ||
            {x:spirit.x+Math.cos(spirit.ang)*440,y:spirit.y+Math.sin(spirit.ang)*440};
          const cam=RENDERER.getCam(), view=worldViewBounds();
          const left=cam.x+view.left+30,right=cam.x+view.right-30,top=cam.y+view.top+30,bottom=cam.y+view.bottom-30;
          const angle=Math.random()*Math.PI*2,landings=[];
          for(let k=0;k<3;k++){
            let point=null;
            for(let attempt=0;attempt<10;attempt++){
              const a=angle+k*Math.PI*2/3+(Math.random()-.5)*.30+attempt*.41;
              const radius=105+Math.random()*30;
              const x=clamp(target.x+Math.cos(a)*radius,left,right),y=clamp(target.y+Math.sin(a)*radius,top,bottom);
              if(blocked(x,y,30)||landings.some(p=>Math.hypot(p.x-x,p.y-y)<125))continue;
              point={x,y};break;
            }
            // Keep three projectiles even in a crowded village; collision remains authoritative.
            landings.push(point||{x:clamp(target.x+Math.cos(angle+k*Math.PI*2/3)*165,left,right),
              y:clamp(target.y+Math.sin(angle+k*Math.PI*2/3)*165,top,bottom)});
          }
          for(const point of landings) {
            const fireball = EVOLUTIONS.dragonFireball(spirit,point,true);
            fireball.dragonDirectDmg = spirit.dragonDirectDmg;
            fireball.dragonSplashDmg = spirit.dragonSplashDmg;
            fireball.dragonScorchDmg = spirit.dragonScorchDmg;
            fireball.scorchDuration = spirit.scorchDuration;
            fireball.scorchRadius = spirit.scorchRadius;
            fireball.hasDuoInkfire = !!spirit.hasDuoInkfire;
            fireball.hasDuoCinderseal = !!spirit.hasDuoCinderseal;
            dragonShots.push(fireball);
          }
          AUDIO.fireDragonBall?.();
          spirit.shot=true;
        }
        continue;
      }
      if(spirit.fireAttack&&spirit.returning)continue;
      for(const e of enemies)if(e.hp>0&&dist(e,spirit)<(e.type==='boss'?64:42)){
        if(!spirit.hitSet.has(e)){
          spirit.hitSet.add(e);
          const spiritDmg = typeof spirit.spiritDamage === "number" ? spirit.spiritDamage : (2.1+(spirit.level||1)*0.9)*getEffectiveDmg();
          const hpBefore = e.hp;
          hurt(e, spiritDmg, false, false, "", "fire");
          if (state === "victory") return;
          if (e.hp < hpBefore && (spirit.hasDuoInkfire || spirit.hasDuoCinderseal) && e.hp > 0 && !e.shield && !e.vanish && !e.done) {
            e.fireBurnEnds = elapsed + 1.0;
          }
          SKILLFX.play("fire","hit",spirit.level??5,{x:e.x,y:e.y});
          burst(e.x,e.y,"#ff7043",8);
        }
        if(spirit.fireAttack){spirit.returning=true;spirit.target=null;break;}
        spirit.life=0;break;
      }
    }
    ghosts=ghosts.filter(p=>p.life>0);
    for(const shot of dragonShots){
      const impact=EVOLUTIONS.dragonFireballStep(shot,dt,enemies,blocked);
      if(!impact.impact)continue;
      const directDmg = typeof shot.dragonDirectDmg === "number" ? shot.dragonDirectDmg : 12*getEffectiveDmg();
      const splashDmg = typeof shot.dragonSplashDmg === "number" ? shot.dragonSplashDmg : 4*getEffectiveDmg();
      if(impact.target) {
        const hpBefore = impact.target.hp;
        hurt(impact.target, directDmg, false, false, "", "fire");
        if (state === "victory") return;
        if (impact.target.hp < hpBefore && (shot.hasDuoInkfire || shot.hasDuoCinderseal) && impact.target.hp > 0 && !impact.target.shield && !impact.target.vanish && !impact.target.done) {
          impact.target.fireBurnEnds = elapsed + 1.0;
        }
      }
      for(const e of enemies) {
        if(e.hp>0&&e!==impact.target&&!e.shield&&Math.hypot(e.x-impact.x,e.y-impact.y)<140) {
          const hpBefore = e.hp;
          hurt(e, splashDmg, false, false, "", "fire");
          if (state === "victory") return;
          if (e.hp < hpBefore && (shot.hasDuoInkfire || shot.hasDuoCinderseal) && e.hp > 0 && !e.shield && !e.vanish && !e.done) {
            e.fireBurnEnds = elapsed + 1.0;
          }
        }
      }
      if(dragonScorches.length===0)AUDIO.fireGround?.();
      if(dragonScorches.length>=3)dragonScorches.shift();
      const scorchDmg = typeof shot.dragonScorchDmg === "number" ? shot.dragonScorchDmg : 1.8*getEffectiveDmg();
      const scorchDur = typeof shot.scorchDuration === "number" ? shot.scorchDuration : 5;
      const scorchRad = typeof shot.scorchRadius === "number" ? shot.scorchRadius : 140;
      dragonScorches.push({
        x:impact.x,
        y:impact.y,
        life:scorchDur,
        maxLife:scorchDur,
        r:scorchRad,
        tick:0.6,
        scorchDamage:scorchDmg,
        hasDuoInkfire: !!shot.hasDuoInkfire,
        hasDuoCinderseal: !!shot.hasDuoCinderseal
      });
      SKILLFX.play("fire","hit",5,{x:impact.x,y:impact.y});
      burst(impact.x,impact.y,"#ff7a28",12);
    }
    dragonShots=dragonShots.filter(p=>p.life>0);
    for(const scorch of dragonScorches){
      if (scorch.isCinder) {
        if (scorch.birthFrame) {
          scorch.birthFrame = false;
          continue;
        }
        scorch.life -= dt;
        scorch.delay -= dt;
        if (scorch.delay <= 0 && !scorch.ticked) {
          scorch.ticked = true;
          SKILLFX.play("boom", "hit", 1, { x: scorch.x, y: scorch.y, r: scorch.r, cinder: true });
          burst(scorch.x, scorch.y, "#ff5722", 6);
          const hitTargets = window.GAME_COMBAT_MATH.cinderScorchTargets(enemies, scorch, dragonScorches, elapsed);
          if (hitTargets.length > 0) {
            const damagePerTarget = scorch.damageBudget / hitTargets.length;
            for (const e of hitTargets) {
              if (e.hp > 0 && !e.shield && !e.vanish && !e.done) {
                hurt(e, damagePerTarget, false, false, "", "fire");
                if (state === "victory") return;
                e.flash = 0.15;
                e.scorchReady = Math.max(e.scorchReady || 0, elapsed + 0.3);
              }
            }
          }
        }
        continue;
      }
      scorch.life-=dt;
      scorch.tick-=dt;
      while(scorch.tick<=0&&scorch.life>0){
        scorch.tick+=0.6;
        for(const e of enemies)if(e.hp>0&&!e.shield&&!(e.scorchReady>elapsed)&&Math.hypot(e.x-scorch.x,e.y-scorch.y)<scorch.r){
          e.scorchReady = elapsed + 0.6;
          const scorchDmg = typeof scorch.scorchDamage === "number" ? scorch.scorchDamage : 1.8*getEffectiveDmg();
          const hpBefore = e.hp;
          hurt(e, scorchDmg, false, false, "", "fire");
          if (state === "victory") return;
          if (e.hp < hpBefore && (scorch.hasDuoInkfire || scorch.hasDuoCinderseal) && e.hp > 0 && !e.shield && !e.vanish && !e.done) {
            e.fireBurnEnds = elapsed + 1.0;
          }
        }
      }
    }
    dragonScorches=dragonScorches.filter(p=>p.life>0);

    // 5.9 共鳴奧義：雷紋陣延遲衝擊佇列（次級佇列上限 16，延遲 0.12 秒，出生前當幀時間不扣）
    if (duoShockwaves.length > 0) {
      for (const sw of duoShockwaves) {
        sw.delay -= dt;
        if (sw.delay <= 0) {
          sw.triggered = true;
          SKILLFX.play("thunder", "strike", 1, { x: sw.x, y: sw.y, r: sw.radius, shockwave: true });
          const hitTargets = window.GAME_COMBAT_MATH.unsortedAreaTargets(enemies, sw);
          if (hitTargets.length > 0) {
            const damagePerTarget = sw.damageBudget / hitTargets.length;
            for (const e of hitTargets) {
              if (e.hp > 0 && !e.shield && !e.vanish && !e.done) {
                hurt(e, damagePerTarget, false, false, "", "thunder");
                if (state === "victory") return;
                e.flash = 0.15;
              }
            }
          }
        }
      }
      duoShockwaves = duoShockwaves.filter(sw => !sw.triggered);
    }

    // 6. 天狐落雷：固定係數，不依生命秒殺。
    if (WL.thunder > 0) {
      wT.thunder -= dt;
      if (wT.thunder <= 0) {
        const spec = resolveAttackSpec("thunder", WL.thunder, combatBuildState());
        const radius = spec.radius;
        const { candidates, primaryTargets: selectedTargets } = window.GAME_COMBAT_MATH.thunderTargetSelection(enemies, P, spec);
        if (!candidates.length) {
          wT.thunder = 0.2;
        } else {
          wT.thunder = wMax.thunder = spec.cooldown;
          const crit = rollCrit(spec);
          const struck = new Set();
          const primaryTargets = [];

          // Duo 雷紋陣陣內快照
          const currentBuild = combatBuildState();
          const duos = currentBuild.duos;
          const barrierLvl = WL.barrier || (currentBuild.activeSkills?.includes("barrier") ? 3 : 0);
          const hasDuoThundercircle = duos.includes("duo_thundercircle") && barrierLvl >= 1;
          const circleCenter = { x: P.x, y: P.y };
          const barrierRadius = hasDuoThundercircle
            ? resolveAttackSpec("barrier", barrierLvl, currentBuild).radius
            : 0;
          let qualifyingHitPoint = null;

          if (spec.level === 5) {
            const anchors = selectedTargets;
            anchors.forEach(anchor => {
              SKILLFX.play("thunder", "storm", 5, { x: anchor.x, y: anchor.y, r: spec.cloudRadius });
              SKILLFX.play("thunder", "strike", 5, { x: anchor.x, y: anchor.y, r: spec.cloudRadius, stormChild: true, delay: 0 });
              for (const e of enemies) if (e.hp > 0 && !e.shield && !e.vanish && !e.done && !struck.has(e) && dist(e, anchor) <= spec.cloudRadius) {
                struck.add(e);
                primaryTargets.push(e);
                const hpBefore = e.hp;
                hurt(e, spec.damage * crit.mult, crit.isCrit, false, "", "thunder");
                if (state === "victory") return;
                if (e.hp > 0 && spec.hasStun) e.slowT = Math.max(e.slowT || 0, e.type === "boss" ? spec.bossSlowDuration : spec.slowDuration);
                e.flash = 0.22;
                if (!qualifyingHitPoint && hasDuoThundercircle && hpBefore > e.hp && dist(e, circleCenter) <= barrierRadius && !e.vanish && !e.done) {
                  qualifyingHitPoint = { x: e.x, y: e.y };
                }
              }
            });
            RENDERER.triggerShake(8);
          } else {
            for (const e of selectedTargets) {
              struck.add(e);
              primaryTargets.push(e);
              SKILLFX.play("thunder", "strike", spec.level, { x: e.x, y: e.y, r: radius, delay: 0 });
              const hpBefore = e.hp;
              hurt(e, spec.damage * crit.mult, crit.isCrit, false, "", "thunder");
              if (state === "victory") return;
              if (e.hp > 0 && spec.hasStun) e.slowT = Math.max(e.slowT || 0, e.type === "boss" ? spec.bossSlowDuration : spec.slowDuration);
              if (!qualifyingHitPoint && hasDuoThundercircle && hpBefore > e.hp && dist(e, circleCenter) <= barrierRadius && !e.vanish && !e.done) {
                qualifyingHitPoint = { x: e.x, y: e.y };
              }
            }
          }

          if (spec.hasBranch && spec.branchCount > 0 && primaryTargets.length > 0) {
            const branchTarget = window.GAME_COMBAT_MATH.thunderBranchTarget(enemies, primaryTargets, struck, spec.branchRadius);
            if (branchTarget) {
              struck.add(branchTarget);
              SKILLFX.play("thunder", "strike", spec.level, { x: branchTarget.x, y: branchTarget.y, r: spec.branchRadius, branch: true, delay: 0 });
              hurt(branchTarget, spec.branchDamage * crit.mult, crit.isCrit, false, "", "thunder");
              if (state === "victory") return;
              branchTarget.flash = 0.15;
            }
          }

          if (qualifyingHitPoint && duoShockwaves.length < 16) {
            duoShockwaves.push({
              x: qualifyingHitPoint.x,
              y: qualifyingHitPoint.y,
              radius: 64,
              delay: 0.12,
              damageBudget: Number((spec.damage * 0.20).toFixed(4)),
              triggered: false,
              level: spec.level
            });
          }

          AUDIO.thunder(spec.level);
        }
      }
    }
  }

  function spawnRadius(minimum) {
    const area = window.VIEWPORT?.worldBoundsAtZoom?.(Math.min(1, window.VIEWPORT?.worldZoom?.() ?? 1)) || worldViewBounds(), cam = RENDERER.getCam();
    const lag = Math.hypot(P.x - (cam.x + W / 2), P.y - (cam.y + H / (2 * tiltK())));
    return Math.max(minimum, Math.hypot(area.width / 2, area.height / 2) + lag + 64);
  }

  function spawnPosition(rad, angle, collisionRadius, origin = P) {
    const route = window.STAGE_ROUTE_LAYOUTS?.[STAGE.id];
    for (let tries = 0; tries <= 10; tries++) {
      const a = angle + tries * 0.63;
      const x = origin.x + Math.cos(a) * rad, y = origin.y + Math.sin(a) * rad;
      if (route) {
        const key = WORLD_STATE.keyAt(x, y);
        if (!activeChunks.some(c => c.key === key)) continue;
      }
      // blocked 內已含 runBounds 半徑判 Y，無需重複檢查
      if (!blocked(x, y, collisionRadius)) return { x, y };
    }
    return null;
  }

  function updateShiome(e, dt, aim = P, companion = false) {
    if (!e.hazard) {
      e.shiomeCd = Math.max(0, (e.shiomeCd || 0) - dt);
      if (e.pose !== "idle") e.pose = "idle";
      if (aim && e.shiomeCd <= 0 && dist(e, aim) < 210) {
        e.hazard = {
          kind: "shiome",
          phase: "telegraph",
          t: 0,
          x: e.x,
          y: e.y,
          angle: Math.atan2(aim.y - e.y, aim.x - e.x),
          target: aim, companion,
          range: 156,
          traveled: 0,
          r: 26,
          hit: false
        };
        e.pose = "attack";
      }
      return null;
    }
    const h = e.hazard;
    h.t += dt;
    if (h.phase === "telegraph") {
      if (e.pose !== "attack") e.pose = "attack";
      if (h.t >= 0.62) { h.phase = "strike"; h.t = 0; }
      return null;
    }
    if (h.phase === "strike") {
      h.traveled = Math.min(h.range, (h.traveled || 0) + 240 * dt);
      h.x = e.x + Math.cos(h.angle) * h.traveled;
      h.y = e.y + Math.sin(h.angle) * h.traveled;
      let hit = null;
      const waveTarget = h.target || P;
      if (!h.hit && dist(waveTarget, h) <= h.r) {
        h.hit = true;
        if (h.companion) {
          shikigami?.receiveEnemyAttack(e, 8, shikigamiCue, { projectile: true, target: waveTarget });
        } else if (waveTarget !== P) {
          hurt(waveTarget, 5, false, false, "ink_confusion");
        } else {
          hit = { damage: 8, kind: "shiome", x: h.x, y: h.y };
        }
      }
      if (h.traveled >= h.range || h.t >= 0.7) {
        e.hazard = null;
        e.pose = "idle";
        e.shiomeCd = 2.4;
      }
      return hit;
    }
    e.hazard = null;
    if (e.pose !== "idle") e.pose = "idle";
    return null;
  }

  function mobPacing(atElapsed, power) {
    // The stage-specific parameters remain live inputs owned by game.js.
    // No RNG, spawn state or enemy creation is moved into the pure pacing helper.
    return window.GAME_SPAWN_MATH.mobPacing(atElapsed, power, {
      dawn: DAWN, config: CFG, difficulty: MOB_DIFFICULTY,
      spawnIntervalScale: SPAWN_INTERVAL_SCALE,
      spawnCountBonus: SPAWN_COUNT_BONUS,
      nightTownNormal: isNightTownNormalMode(),
      clamp
    });
  }

function spawnEnemy(tier, rad, ang, ring, closeAmbush = false) {
    if (oniDuel || sakuraWatchActive()) return;
    if (STAGE.id === "sakura-pass" && enemies.filter(e => e.hp > 0 && e.type !== "boss").length >= MOB_DIFFICULTY.cap) return;
    const position = spawnPosition(closeAmbush ? rad : spawnRadius(rad), ang ?? Math.random() * 6.283, 26);
    if (autoPlay && STAGE.id === "hyakki-kyoto" && elapsed >= 180 && elapsed <= 360) {
      autoPlay.spawns.push({ time: elapsed, ring: !!ring, close: closeAmbush,
        offset: position && { x: position.x - P.x, y: position.y - P.y } });
    }
    if (!position) return;
    addSpawnEnemy(tier,position,ring);
    if (hasStage58Audio() && Math.hypot(position.x - P.x, position.y - P.y) < 520) AUDIO.stageEncounterCue?.(STAGE.id, "spawn");
  }

  function addSpawnEnemy(tier,position,ring) {
    const r = Math.random();

    // All RNG draws and world spawning stay here, in their original order.
    // Only the deterministic archetype/stats selection is in the shared module.
    const t = window.GAME_SPAWN_MATH.enemySpec(tier, r, {
      elapsed, dawn: DAWN, difficulty: MOB_DIFFICULTY,
      stageEnemy: STAGE_ENEMY, stageId: STAGE.id,
      ring, rainPortNormal: isRainPortNormalMode()
    });

    enemies.push({ ...position, flash: 0, wob: Math.random() * 6, slowT: 0, ...t,
      ...(bambooCombat && STAGE.id === "bamboo-maze" && (t.type === "runner" || (t.type === "grunt" && r < .35))
        ? { bambooSkirmisher: true, stageId: STAGE.id } : {}),
      ...(kyotoProcession && STAGE.id === "hyakki-kyoto" && t.type === "runner"
        ? { processionLeader: true, stageId: STAGE.id } : {}),
      ...(STAGE.id === "sakura-pass" ? { artStatus: "TEMP_FALLBACK", stageId: STAGE.id } : {}),
      hp: Math.ceil(t.hp * CFG.mobHpScaleAt(MOB_DIFFICULTY,elapsed)), max: Math.ceil(t.hp * CFG.mobHpScaleAt(MOB_DIFFICULTY,elapsed)) });
    return enemies.at(-1);
  }

function sakuraFlank(e,p,dt,o,speed){
  const nav=window.BOSS_PURSUIT, foot=o.bossVisualFootOffsetY;
  if(!nav || !speed || e.shield || e.dying || e.hazard || o.paused || !e.officialWaveBoss ||
     e.stageId!=='sakura-pass' || e.clone || e.isClone || e.isSummon || e.summon || e.genericBasic?.phase) return;
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const feet=q=>({x:q.x,y:q.y+foot});
  const clear=(a,b,r)=>nav.clear(a,b,r,solids,runBounds);
  let f=e.s3Flank;
  if(!f){
    // A brief occlusion can still absorb an already committed attack.
    if(distance(e,p)>680 || (clear(e,p,8)&&clear(feet(e),p,8)))return;
    f=e.s3Flank={route:nav.create(),time:0};
  }
  f.time+=dt;
  if(distance(e,p)>800 || f.time>5){delete e.s3Flank;return}
  const radius=e.final?32:24;
  const exposed=q=>clear(q,p,8)&&clear(feet(q),p,8);
  // Keep the original turn order. For a rush the physical origin is above
  // the painted feet. A clear projectile ray alone is insufficient.
  const lane=q=>{
    if(!exposed(q))return false;
    const start=feet(q),d=distance(start,p);
    if(d<105||d>340)return false;
    const k=Math.max(112,d-32)/d;
    return clear(q,{x:q.x+(p.x-start.x)*k,y:q.y+(p.y-start.y)*k},32);
  };
  // The existing planner tests the same rounded rectangles as body motion,
  // follows corners across frames and throttles retries for moving targets.
  const approach=exposed(e) && distance(feet(e),p)>=110 && distance(feet(e),p)<290;
  if(approach){
    if(e.attackCd>dt && f.time<2){e.walking=false;return 'hold'}
    delete e.s3Flank;
    return lane(e)?'ready':'fan';
  }
  const next=f.route.next(e,p,o.now,{radius,footOffset:0,engage:165,solids,bounds:runBounds,
    strikeBlocked:(_x,_y,_r,x,y)=>!exposed({x,y})});
  let q=next.point;
  if(q===undefined)q=p;
  if(!q){
    // No current path. Retain the normal V4.2 local escape and spell logic.
    if(f.time>.86){delete e.s3Flank;return}
    return 'hold';
  }
  const d=distance(e,q);
  if(!d)return 'hold';
  const k=Math.min(1,speed*dt/d);
  const x=e.x+(q.x-e.x)*k,y=e.y+(q.y-e.y)*k;
  if(!clear(e,{x,y},radius)){delete e.s3Flank;return}
  e.faceAng=Math.atan2(y-e.y,x-e.x);
  e.x=x;e.y=y;e.walking=true;
  return 'move';
}
  function update(dt, hitStopped = false) {
    if (state !== "play" || artPending()) return;
    processSakuraMotionReleases();
    if (window.M7) window.M7.time+=dt;
    animElapsed += dt;
    if (isPortrait()) { suspend(); return; }
    if (!perfStressActive && !bossLabRun && !skillLabRank && !expansionLabRound && !listeningLabStorage) checkTutorial();
    if (tutorial) return;

    // Delivery owns the reading controls for this frame, including its entry
    // and expiry frames. Never spend a hidden Boss's safety window at once.
    if (job && !job.readClosed && (!hiddenParcel() || listening.ready(job.parcel)) && deliveryBarrierContains(P, job.to)) {
      if (!job.reading) {
        job.reading = true;
        job.barrierTimer = 10.0; // 10 秒結界倒數
      }
    }
    const deliveryOwnsReadingFrame = !!job?.reading;
    if (job?.reading) {
      if (!deliveryBarrierContains(P, job.to, 14)) {
        job.reading = false;
        job.readClosed = true;
        delete job.repulsion;
        // Leaving drops protection, not the deadline or failure penalty.
        say("離開結界・答題倒數持續", P.x, P.y - 45, "#ffcfb4");
      }
    }
    if (job && (job.reading || job.readClosed) && job.barrierTimer != null) {
      job.barrierTimer -= dt;
      if (job.barrierTimer <= 0) {
        // Expire exactly once, whether still inside the shield or not.
        const expiredJob = job;
        if (autoPlay) {
          autoPlay.answers.delivery.timeout++;
          autoPlay.deliveryRoutes.push({ time: elapsed, pickupAt: autoPlay.pickupAt, distance: autoPlay.distance, correct: false, timeout: true });
        }
        closeDeliveryDiagnostic(expiredJob, "answer-timeout");
        job = null;
        inter = null;
        nameT = 0;
        failed++;
        misses.push(expiredJob.word);
        STORE.rec(expiredJob.word.jp, false);
        study?.mistake?.(expiredJob.word, elapsed);
        const penalty = Math.max(3, Math.round(maxOil * 0.05));
        oil = Math.max(0, oil - penalty);
        say("結界消散・答題逾時", P.x, P.y - 45, "#ff4d4d");
        AUDIO.deliverWrong();
        HAPTICS.deliverWrong();
        if (oil <= 0) { oil = 0; loseRun("delivery-timeout"); return; }
      }
    }
    let quizNear = null;
    let quizNearDistance = BOSS_READING_RADIUS;
    // Boss reading uses the current nearby owner for one-time introduction/audio.
    // It never pauses combat; delivery still has exclusive safe-reading priority.
    // During an active wrong-answer curse, Boss reading stays unavailable.
    if (bossCurseRemaining <= 0 && !job?.reading) {
      for (const e of enemies) {
        if (e.type !== "boss" || !e.shield || e.hp <= 0 || e.quizClosed) continue;
        const d = dist(P, e);
        if (d < quizNearDistance) { quizNear = e; quizNearDistance = d; }
        // Leaving the reading radius preserves unused time. The countdown
        // resumes on re-entry and still closes permanently when exhausted.
      }
      if (quizNear) {
        quizNear.quizEntered = true;
        if (!deliveryOwnsReadingFrame) {
          quizNear.barrierTimer = (quizNear.barrierTimer ?? 10) - dt;
        }
        if ((quizNear.barrierTimer ?? 10) <= 0) {
          quizNear.barrierTimer = 0;
          quizNear.quizClosed = true;
          quizNear = null;
        }
      }
    }
    // Boss quiz presentation never pauses combat; delivery retains its safe reading.
    const safeRead = !!job?.reading;
    const holdExpansion = safeRead || deliveryOwnsReadingFrame || bossCurseRemaining > 0;
    if (metaGauge && !holdExpansion && !document.hidden && !CONTROLS.isOpen()) earnMetaCharge(dt * 8);
    if (holdExpansion) expansionSkills?.suspend();
    // Clear pending traps during reading/curse; none can hit when the modal ends.
    if (safeRead || bossCurseRemaining > 0) { inkTrail.suspend(); sealNail.suspend(); }
    if (safeRead || deliveryOwnsReadingFrame || bossCurseRemaining > 0) shikigami?.suspend();
    else shikigami?.resume();
    // 反噬隨戰鬥時間倒數；只有交貨安全讀題不抵銷反噬。
    if (!safeRead && bossCurseRemaining > 0) bossCurseRemaining = Math.max(0, bossCurseRemaining - dt);
    if (!safeRead) {
      elapsed += dt;
      bossT = bossSchedule.nextSpawnRemaining(elapsed);
      if(formalOni && bossStage===BOSS_TIMES.length-1 && bossT>0 && bossT<=6)formalOniMotion?.prepareOpening();
      oil = Math.min(maxOil, oil - dt * 0.43 + (b.oilRegen || 0) * dt);
      if (oil <= 0) {
        oil = 0;
        if (checkVictoryCondition()) { startVictorySequence(); return; }
        loseRun();
        return;
      }
      if (elapsed >= DAWN && warnDawnT === 0) {
        warnDawnT = -1;
        const story = window.STORY && typeof window.STORY.get === "function" && window.STORY.get(STAGE.id);
        const bTitle = story?.bossTitle || "大妖";
        const targetTitle = bossHuntTarget()?.title || null;
        const prompt = !bossEncounterComplete() ? `擊敗${targetTitle || bTitle}` : "破曉已至";
        say(prompt, P.x, P.y - 75, "#ffb3ba");
      }
    }

    if (warnDawnT > 0 && !safeRead) warnDawnT -= dt;

    // 燈火受擊衝量獨立衰減；即使命中停頓，也讓 HUD 的震盪自然回穩。
    lanternHitT = Math.max(0, lanternHitT - dt);

    // 命中停頓只凍結戰鬥動作；夜行時鐘、Boss 排程與耗油照常前進。
    if (hitStopped && !safeRead && !(bambooV4() && bambooParryLocked())) return;

    // Reading suspends combat time; it must not recharge dash for free or
    // silently consume the player's remaining damage immunity.
    if (!safeRead) P.inv = Math.max(0, P.inv - dt);
    playerAttackPoseT = Math.max(0, playerAttackPoseT - dt);
    playerHurtPoseT = Math.max(0, playerHurtPoseT - dt);
    const dashActiveAtFrameStart = dashT > 0;
    dashT = Math.max(0, dashT - dt);
    if (!safeRead) dashCd = Math.max(0, dashCd - dt);
    hintT = Math.max(0, hintT - dt);
    nameT = Math.max(0, nameT - dt);

    FX.update(dt);
    SKILLFX.update(dt);

    for (const t of texts) {
      t.y -= (t.delivery ? 12 : 32) / tiltK() * dt;
      t.life -= dt;
    }
    texts = texts.filter(t => t.life > 0);

    for (const r of rings) r.life -= dt;
    rings = rings.filter(r => r.life > 0);
    for (const bn of bossBanners) bn.life -= dt;
    bossBanners = bossBanners.filter(bn => bn.life > 0);
    if (!safeRead) {
      for (const mz of mudZones) mz.life -= dt;
      mudZones = mudZones.filter(mz => mz.life > 0);
    }

    if (!safeRead && !oniDuel && !expansionLabRound && !listeningLabStorage && !unifiedLabRun) {
      for (const o of orders) o.life -= dt;
      const oldLength = orders.length;
      orders = orders.filter(o => {
        if (o.life > 0) return true;
        closeDeliveryDiagnostic(o, "pickup-timeout");
        return false;
      });
      const expired = oldLength - orders.length;
      if (expired) say("委託逾期", P.x, P.y - 45, "#ff8f8f");
      orderT -= dt;
      const desiredOrders = CFG.orderSlots(elapsed, delivered);
      // 空欄優先補單，但失敗只每隔約 2.5 秒重試，不要無候選時每幀重算。
      if (orders.length < desiredOrders && orderT > 1) orderT = 1;
      if (orderT <= 0) {
        const beforeCount = orders.length;
        makeOrder();
        orderT = orders.length > beforeCount ? 7 + Math.random() * 3 : 2.5;
      }
      if (pendingPathAssist !== null && orders.length) openDeliveryPath(pendingPathAssist);
    }

    // 玩家位移（基礎速度微調較慢，可藉由卡片提升）
    const oniCombat = oniCombatVersion && window.NIGHT_TOWN_ONI_COMBAT;
    const closeOni = oniCombat && !safeRead ? enemies.find(e=>oniCombat.supports(e)&&e.hp>0&&!e.dying&&!e.revealT) : null;
    const oniFootOffset = closeOni ? 44 / tiltK() : 0;
    const inkMoveStart = { x:P.x, y:P.y };
    const inkWasDashing = dashActiveAtFrameStart;
    // Lab-only forced motion uses combat time. Pause, hitstop and reading
    // cannot advance recovery. Oil and real lamp-out were handled above.
    const parryMove = !safeRead && bambooParryCtl.size && bambooParryLive()?.playerStep(P,dt);
    if (parryMove) {
      if (parryMove.position) Object.assign(P,parryMove.position);
      P.inv = Math.max(P.inv,parryMove.release ? .75 : .15);
      if (parryMove.wall) {
        RENDERER.triggerShake(5);
        if(!bambooV4()) RENDERER.triggerHitStop(.04);
        burst(P.x,P.y,"#ebd3a7",15);
        say("撞擊倒地",P.x,P.y-62,"#ffe2ac");
      }
    }
    const forcedMove = parryMove || (!safeRead && P.knockQueue?.length && moveKnockback(P,dt));
    const m = forcedMove ? {x:0,y:0} : dashT > 0 ? dashDir : move();
    if (Math.hypot(m.x, m.y) > 0.05) {
      P.faceAng = Math.atan2(m.y, m.x);
    }
    const walkSpeed = getEffectiveMoveSpeed();
    const inMud = mudZones.some(z => z.life > 0 && dist(P, z) <= z.r);
    const sp = dashT > 0 ? 780 : walkSpeed * (inMud ? 0.78 : 1);
    const steps = forcedMove ? 0 : Math.max(1, Math.ceil(sp * dt / 9));
    for (let i = 0; i < steps; i++) {
      const nx = P.x + m.x * sp * dt / steps;
      const ny = P.y + m.y * sp * dt / steps;
      if (!blocked(nx, P.y) && !bambooPlayerWallBlocked(nx, P.y, 18) && !oniCombat?.blocksPlayer(closeOni,P,nx,P.y,oniFootOffset)) P.x = nx;
      else if (autoPlay) autoPlay.movement.blockedX += Math.abs(nx - P.x);
      if (!blocked(P.x, ny) && !bambooPlayerWallBlocked(P.x, ny, 18) && !oniCombat?.blocksPlayer(closeOni,P,P.x,ny,oniFootOffset)) P.y = ny;
      else if (autoPlay) autoPlay.movement.blockedY += Math.abs(ny - P.y);
    }
    syncWorld();
    if (autoPlay) {
      const actual = dist(P, inkMoveStart);
      if (inMud && !safeRead) autoPlay.inMudTime += dt;
      autoPlay.movement.intended += Math.hypot(m.x, m.y) * sp * dt;
      autoPlay.movement.actual += actual;
      if (job) autoPlay.distance += actual;
    }
    // Use the current collision tiles before freezing combat for the frame.
    if (job?.reading) repelDeliveryMobs(job, dt);

    if (keys.has("dash")) dash();

    // 歷史運動軌跡記錄（伴行式神式軌跡跟隨，完全跟隨玩家歷史走位，絕不與角色重疊）
    if (!pTrail || pTrail.length === 0) {
      pTrail = [{ x: P.x, y: P.y }];
    }
    const lastTrail = pTrail[0];
    const distFromLast = Math.hypot(P.x - lastTrail.x, P.y - lastTrail.y);
    if (distFromLast >= 4) {
      pTrail.unshift({ x: P.x, y: P.y });
      if (pTrail.length > 70) pTrail.pop();
    }

    // 加大圖案後保留 64px 間距，短軌跡與原地停留也不會藏到角色下方。
    const FOLLOW_DIST = 64;
    let targetPos = { x: P.x - FOLLOW_DIST * (P.faceX || 1), y: P.y + 10 };
    if (pTrail.length > 0) {
      let accum = 0;
      let prevPt = { x: P.x, y: P.y };
      for (let i = 0; i < pTrail.length; i++) {
        const pt = pTrail[i];
        const seg = Math.hypot(pt.x - prevPt.x, pt.y - prevPt.y);
        if (accum + seg >= FOLLOW_DIST) {
          const ratio = seg > 0.001 ? (FOLLOW_DIST - accum) / seg : 0;
          targetPos = {
            x: prevPt.x + (pt.x - prevPt.x) * ratio,
            y: prevPt.y + (pt.y - prevPt.y) * ratio
          };
          break;
        }
        accum += seg;
        prevPt = pt;
      }
    }
    cargo.x += (targetPos.x - cargo.x) * Math.min(1, dt * 10);
    cargo.y += (targetPos.y - cargo.y) * Math.min(1, dt * 10);
    const cargoGap = Math.hypot(cargo.x - P.x, cargo.y - P.y);
    if (cargoGap < FOLLOW_DIST) {
      const angle = cargoGap > 0.01 ? Math.atan2(cargo.y - P.y, cargo.x - P.x) : P.faceAng + Math.PI;
      cargo.x = P.x + Math.cos(angle) * FOLLOW_DIST;
      cargo.y = P.y + Math.sin(angle) * FOLLOW_DIST;
    }

    if (!safeRead) {
    // 詛咒反噬：保留移動、閃避、受敵攻擊；全面封鎖自動攻擊與主動施法。
    // Arm before the first weapon tick after a correct answer, even on
    // the frame before the boss AI gets control.
    if(bambooV4() && !bambooParryCtl.size)
      armBambooParry(enemies.find(bambooParryWanted),bambooParryCreateFn || window.BAMBOO_PARRY_LAB?.create);
    if (bossCurseRemaining <= 0)
      weapons(dt, {start:inkMoveStart,end:{x:P.x,y:P.y},dashing:inkWasDashing,holdExpansion});
    // A finishing hit can switch to victory inside weapons; stop spawns/AI.
    if (state !== "play" || finisherRemaining > 0) return;

    // 敵人生成強度計算：整段 10 分鐘平滑拉升，破曉後加班不再增加難度。
    const cappedElapsed = Math.min(elapsed, DAWN);
    if (oniDuel) stepOniDuel(dt,deliveryOwnsReadingFrame);
    const pressure = perfStressActive || oniDuel || sakuraWatchActive() || allBossDuel && unifiedLabRun ? null : mobPacing(elapsed, Object.values(WL).reduce((x,y)=>x+y,0)+b.dmg+b.rate);

    if (pressure && (spawnT -= dt) <= 0) {
      spawnT = pressure.interval;
      const count = pressure.count;
      for (let k = 0; k < count && enemies.length < MOB_DIFFICULTY.cap; k++) {
        spawnEnemy(pressure.tier, 560);
      }
    }

    // Night-town final Boss: two phases measured from its actual appearance.
    // +0.5%/s after 2 minutes, +0.85%/s after 4 minutes; cumulative actual
    // restoration stops at 200% of starting HP. Health never exceeds maxHP.
    if (STAGE.id === "night-town" && !finalBossDefeated) {
      const liveBoss = enemies.find(e => e.type === "boss" && e.final && e.hp > 0 && !e.dying &&
        !e.isClone && !e.clone && !e.isSummon && !e.summon && e.officialWaveBoss !== false);
      if (liveBoss) {
        const bossAge = elapsed - (liveBoss.appearedAt ?? DAWN);
        const oni = window.NIGHT_TOWN_ONI_COMBAT;
        const regenRate = oniPillarEnabled && oni?.supports(liveBoss)
          ? oni.regenerationRate(liveBoss,formalOni && oniDuel?.boss===liveBoss) :
          bossAge >= 240 ? 0.0085 : bossAge >= 120 ? 0.005 : 0;
        const cap = liveBoss.max * 2;
        const already = liveBoss.regenRestored || 0;
        if (regenRate > 0 && already < cap && liveBoss.hp < liveBoss.max) {
          const healed = Math.min(liveBoss.max * regenRate * dt,
            cap - already, liveBoss.max - liveBoss.hp);
          liveBoss.hp += healed;
          liveBoss.regenRestored = already + healed;
          liveBoss.healPulseT = (liveBoss.healPulseT || 0) + dt;
          if (liveBoss.healPulseT >= 2) {
            liveBoss.healPulseT = 0;
            say("妖力再生", liveBoss.x, liveBoss.y - 70, "#ff9f9f");
          }
        }
      }
    }

    // 百鬼夜行：一次音效，保留 2.4 秒準備時間。
    if (pressure && surgeWarningT > 0) {
      surgeWarningT -= dt;
      if (surgeWarningT <= 0) {
        // 預警結束後生成包圍波，不再追加第二段音效或文字。
        surgeWarningT = 0;
        surgeT = SURGE_INTERVAL;
        RENDERER.triggerShake(14);
        for (let k = 0; k < surgePendingCount && (!MOB_DIFFICULTY.capSurges || enemies.length < MOB_DIFFICULTY.cap); k++) {
          spawnEnemy(surgePendingTier, 450, (k / surgePendingCount) * 6.283, true);
        }
      }
    } else if (pressure) {
      surgeT -= dt;
      if (surgeT <= 0) {
        // 啟動 2.4 秒預警（閃爍 3 次，每 0.8 秒一次）
        surgeWarningT = 2.4;
        AUDIO.warningPulse();
        HAPTICS.warning();
        RENDERER.triggerShake(5);
        surgePendingTier = pressure.tier;
        surgePendingCount = Math.max(1, Math.floor((10 + Math.floor(cappedElapsed / 60)) * MOB_DIFFICULTY.surgeCountScale));
      }
    }
    }

    const oniMotion = nightTownOniMoves ? window.NIGHT_TOWN_BOSS_MOTION : null;
    if (safeRead && oniMotion) {
      for (const e of enemies) if (e.final) oniMotion.advanceGait(e,0,0,dt,true);
    }
    if (!safeRead) {
    // 敵人邏輯與傷害碰撞（衝撞扣燈油；若有護盾則扣護盾）
    const isRainPortNormal = isRainPortNormalMode();
    const routeLayout = window.STAGE_ROUTE_LAYOUTS?.[STAGE.id];
    const inRouteLab = !!routeLayout;
    const separate = !expansionLabRound?.stationary ?
      window.GAME_ENEMY_SPACING?.frame((oniDuel?.ring || oniDuel?.crowd || sakuraWatchActive()) ? enemies.filter(e=>!e.oniSpectator) : enemies) : null;
    for (const e of enemies) {
      if (e.hp <= 0) continue;
      if (e.trialClone) {
        e.flash = 0;
        continue;
      }
      e.flash = Math.max(0, e.flash - dt);
      if (expansionLabRound?.stationary) continue;
      e.hitReactT = Math.max(0, (e.hitReactT || 0) - dt);
      e.attackT = Math.max(0, (e.attackT || 0) - dt);
      const confuseAim=window.GAME_CONFUSION.step(e,dt,enemies,P);
      const confusedWander = confuseAim === e.confuseWander;
      const knocked = moveKnockback(e, dt);
      if (e.freezeT > 0) {
        e.freezeT = Math.max(0, e.freezeEnds == null ? e.freezeT - dt : e.freezeEnds - elapsed);
        if (!(e.freezeT > 0 && (e.freezeEnds == null || elapsed < e.freezeEnds))) {
          e.freezeT = 0;
          delete e.shatterVolley;
        } else {
          e.walking = false;
          if (e.final) oniMotion?.advanceGait(e,0,0,dt,true);
          continue;
        }
      }
      if (e.slowT > 0) e.slowT -= dt;
      if (e.oniSpectator && oniDuel?.crowd) {
        if (knocked || deliveryOwnsReadingFrame || oniDuel.boss.hp<=0) e.walking = false;
        else window.NIGHT_TOWN_ONI_COMBAT.walkCrowd(e,oniDuel.boss,oniDuel.harbor?0:44/tiltK(),dt,blocked,enemies,(oniR4||oniDuel.harbor) ? P : null);
        continue;
      }
      if (e.oniSpectator && sakuraWatchActive()) {
        if (knocked || deliveryOwnsReadingFrame) e.walking = false;
        else {
          e.walking = false;
          window.NIGHT_TOWN_ONI_COMBAT?.walkCrowd?.(e,(sakuraWatchBoss || sakuraCrowdBoss?.boss),44/tiltK(),dt,blocked,enemies,P);
        }
        continue;
      }
      if (e.oniSpectator && oniDuel?.ring) {
        if (knocked) e.walking = false;
        else oniCombat.walkRing(e,oniDuel.boss,44/tiltK(),dt,blocked);
        continue;
      }
      if(wolfMeteorVersion()>=3 && shikigami.isFeared(e)){
        e.walking=false;
        if (e.final) oniMotion?.advanceGait(e,0,0,dt,true);
        e.attackT=0;
        e.kyotoShotWindup=e.snowShotWindup=e.lateShotWindup=false;
        continue;
      }
      if (e.type === "mis") {
        e.speed = MIS_SPEED;
      }
      if (sakuraCrowdBoss && !enemies.includes(sakuraCrowdBoss.boss)) sakuraCrowdBoss = null;
      if (classroom && (!sakuraCrowdBoss || sakuraCrowdBoss.boss.hp <= 0 || sakuraCrowdBoss.boss.dying) && STAGE.id === "sakura-pass" && e.type === "boss" &&
          e.officialWaveBoss && !e.isClone && !e.clone && !e.isSummon && !e.summon && e.hp > 0 && !e.dying && !(e.revealT > 0) &&
          !perfStressActive && !bossMechanicsGate && !sakuraBossTrial && !expansionLabRound) {
        const combat = window.NIGHT_TOWN_ONI_COMBAT;
        if (combat?.joinCrowd) {

          surgeWarningT = 0; surgePendingCount = 0;
          for (const m of enemies) { if (m.type === "boss" || m.hp <= 0 || m.dying) continue; combat.joinCrowd(m, Math.random, true, 1.5); }
          enemyBullets = enemyBullets.filter(eb => eb.bossHazard || eb.shooter?.type === "boss");
          sakuraCrowdBoss = { boss:e };
        }
      }
      const revealing = e.revealT && e.revealT > 0;
      if (revealing) e.revealT = Math.max(0, e.revealT - dt);
      const baseSpd = Number.isFinite(e.speed) ? e.speed : 0;
      const oniChase = nightTownOniMoves && baseSpd > 0 && e.final && e.bossIndex === 3 &&
        e.stageId === "night-town" && e.trialBoss?.id === "night-town-oni" &&
        window.GAME_COMBAT_MATH.isOfficialWaveBoss(e);
      let curSpd = revealing ? 0 : ((e.slowT && e.slowT > 0) ? Math.min(baseSpd, 25) : baseSpd);
      if (confusedWander) curSpd *= window.GAME_CONFUSION.wanderSpeedMultiplier;
      if (sacredSanctuary && sacredSanctuary.life > 0 && e.type !== "boss" && dist(e, sacredSanctuary) <= sacredSanctuary.r) curSpd *= 0.6;
      const frostSlowed = e.frostsealSlowEnds && elapsed < e.frostsealSlowEnds && (!e.freezeEnds || elapsed >= e.freezeEnds);
      if (frostSlowed) {
        curSpd *= (e.frostsealSlowMult || 1.0);
      }
      const silkSpeed = expansionSkills?.slow(e) ?? 1;
      if (silkSpeed < 1) curSpd = Math.min(curSpd, baseSpd * silkSpeed);
      let hazardHit = null, harborHitHazard = null;
      let genericBasicResult = null, genericBasicHit = false;
      let harborSidestep = false;
      let oniFinishingCast = false;
      const sealedBoss = e.type === "boss" && e.shield;
      const sealedGeneric = sealedBoss && e !== closeOni;
      const guardianBoss = (sakuraBossTrial || allBossDuel) && !sealedBoss && window.SAKURA_GUARDIAN?.supports(e);
      const princessBoss = sakuraPrincessTrial && !sealedBoss && window.SAKURA_PRINCESS?.supports(e);
      const tenguBoss = (sakuraTenguTrial || bossMechanicsGate) && !sealedBoss && window.SAKURA_TENGU?.supports(e);
      const trialConfig = activeTenguCombat();
      const trialOwnsCombat = !!bossTrials?.ownsCombat?.(e, trialConfig);
      const princessFoot = princessBoss ? 44/tiltK() : 0;
      // Slice 44: generic (non-specialized) bosses only. Sealed bosses keep
      // sealedBasic, guardian/princess/tengu and the approved oni route keep
      // theirs, bossMechanics final bosses keep the candidate route, and
      // clones/summons/dying never strike. Ordinary mobs are untouched.
      const genericBasicEligible = !e.cat8 && (e.lion95 || genericBasicGate || (formalTrialBasicGate && FORMAL_TRIAL_BASIC_IDS.has(e.trialBoss?.id))) && e.type === "boss" && !sealedBoss &&
        !guardianBoss && !princessBoss && !tenguBoss && !trialOwnsCombat && !(e.umibozu && e.final) &&
        !(oniCombat?.supports(e)) && !(bossMechanicsGate && e.final) &&
        !e.isClone && !e.clone && !e.isSummon && !e.summon && !e.dying && e.hp > 0 &&
        !!window.BOSS_BASIC_ATTACK;
      const genericFoot = (STAGE.id === "night-town" || STAGE.id === "sakura-pass") ? 44/tiltK() : 0;
      const princessGap = princessBoss ? Math.hypot(P.x-e.x,P.y-e.y-princessFoot) : 0;
      if(sealedBoss){
        if(e.hazard && (sealedGeneric || e.hazard.kind!=="oniBasic")){
          if(e.hazard.tengu) window.SAKURA_TENGU.clear(e);
          else if (e.hazard.tenguLab) window.SAKURA_TENGU_LAB?.resetLabState(e);
          else {
            if(e.hazard.princess) e.slamT = e.slamRecoverT = 0;
            delete e.hazard;
          }
        }
        if(e===closeOni)e.sealedBasicEnabled=true;
      }
      if (sealedGeneric && !revealing && !knocked && !surgeWarningT) {
        const foot=STAGE.id==="night-town"||STAGE.id==="sakura-pass"?44/tiltK():0;
        const gap=Math.hypot(P.x-e.x,P.y-e.y-foot);
        e.sealedBasicCd=Math.max(0,(e.sealedBasicCd||0)-dt);
        if (e.sealedBasicT>0) {
          const prior=e.sealedBasicT;e.sealedBasicT=Math.max(0,prior-dt);
          if(prior>.38&&e.sealedBasicT<=.38&&gap<=98&&!blocked(P.x,P.y,6,e.x,e.y+foot)) hazardHit={kind:"sealed-basic",damage:10};
          e.attackT=e.sealedBasicT;e.pose=e.sealedBasicT>0?"attack":"idle";
        } else if(gap>=40&&gap<=80&&e.sealedBasicCd<=0) {
          e.sealedBasicT=.80;e.sealedBasicCd=1.5;e.attackT=.80;e.pose="attack";e.faceAng=Math.atan2(P.y-e.y-foot,P.x-e.x);
        }
      }
      if (e.type === "boss" && window.BOSS_AI?.step) {
        const bossVersion = oniVersionFor(e);
        const miniBossCandidate = isMiniBossCandidate(e);
        if ((c3aBossVersion === "1" || c3aBossVersion === "v2" && STAGE.id !== "bamboo-maze") &&
            e.officialWaveBoss && e.final && !e.shield &&
            e.hp > 0 && e.hp <= e.max * .5 && !e.c3aPhaseEntered && !((oniBreach || oniSmashEnabled) && oniCombat?.supports(e))) {
          e.c3aPhaseEntered = true;
          pushBossBanner(`${e.title}・第二階段`, "#ffe2ac");
          // Preserve the banner/latch even when the DEV candidate owns its phase sound.
          const candidatePhase = bossMechanicsGate && !e.isClone && !e.clone && !e.isSummon && !e.summon &&
            window.BOSS_MECHANICS_CUE_ROUTER?.pathsForStage(STAGE.id)?.phase;
          if (!candidatePhase) c3aCue((c3aBossVersion === "v2" && window.C3A_V2_SIGNATURE?.mediaForStage(STAGE.id)[e.bossIndex]) ||
            c3aMedia[STAGE.id], "phase");
        }
        let ringActiveR = null;
        const h = e.hazard;
        if (h && h.kind === "ring" && h.phase === "active" && dt > 0 && !(surgeWarningT > 0) && !e.shield) {
          ringActiveR = h.r;
          h.prevR = ringActiveR;
        }
        const slamWasWarning = !e.lion95 && h?.kind === "slam" && h.phase === "telegraph";
        const oldPhase=h?.phase,oldFanPass=h?.sweepPass,oldLane=h?.index,oldHazardTime=h?.t;
        const oldPillar = e.oniPillar;
        if (oniBreach && !e.shield && e === closeOni && !h && !oniBreachWall && !e.oniBreachDone &&
            !knocked && !revealing && !deliveryOwnsReadingFrame && surgeWarningT <= 0 &&
            (oldPillar || e.oniBreachPending || e.hp <= e.max*.5) && elapsed >= (e.oniWallRetryAt ?? 0)) {
          e.oniWallRetryAt = elapsed+.8;
          oniBreachWall = oniCombat.placeBreachWall(e,P,blocked,(x,y) =>
            houses.some(h => Math.hypot(x-h.dx,y-h.dy) < 150 ||
              ansPos(h).some(pad => Math.hypot(x-pad.x,y-pad.y) < 150)) ||
            enemies.some(mob => mob.hp > 0 && Math.abs(mob.x-x) < 104 && Math.abs(mob.y-y) < 36));
          if (oniBreachWall) solids.push(oniBreachWall);
        }
        const bossOptions = {
          // S4 prison walls are solid for movement while active (visualOnly
          // for damage); escapeBlocked below stays terrain-only.
          blocked: (x, y, r = 32) => blocked(x, y, r) ||
            (bossMechanicsGate && window.BOSS_MECHANICS?.wallBlocked(e, x, y, r) === true),
          // Approved Bamboo encounter behavior is the default; the old baseline is local-only.
          bambooC3a: STAGE.id === "bamboo-maze" && c3aBossLabRun !== "baseline",
          nightTownC3a: STAGE.id === "night-town" && c3aBossVersion === "1",
          c3aCandidate: bossVersion === "1" || bossVersion === "v2",
          c3aBossVersion: bossVersion,
          bossMiniCandidate: miniBossCandidate,
          nightTownOniMoves,
          oniPillar: oniPillarEnabled && !e.shield,
          oniBreach: oniBreach && !e.shield,
          basicOnly: !!e.shield,
          oniFinale: oniFinaleEnabled && oniDuel?.boss === e,
          oniSmash: oniSmashEnabled && oniDuel?.boss === e,
          playerForcedMove: !!forcedMove,
          playerDashing: dashT > 0,
          enemies: trialOwnsCombat ? enemies : undefined,
          breachWall: oniBreachWall,
          oniLeapRange: nightTownOniMoves ? Math.max(450, Math.min(600, VIEWPORT.bounds().width / 2)) : undefined,
          escapeBlocked: blocked,
          playerWalkSpeed: walkSpeed * (inMud ? .78 : 1),
          playerBaseSpeed: 230 + (b.spd || 0) * 35,
          harborFinale: !!(oniDuel?.harbor && oniDuel.boss === e),
          harborMove: e.harborMove || "",
          random: () => window.HARBOR_TSUNAMI?.nextRandom(e),
          damageZones: [],
          stageId: STAGE.id,
          sakuraPersonal: !!window.DEV_MODE?.sakuraPersonal?.(window.location), // M6-10B DEV-only candidate
          sakuraGuardian: !!guardianBoss,
          guardianMove: guardianBoss ? unifiedLabRun?.config.sakuraMove : undefined,
          sakuraPrincess: !!princessBoss,
          princessMove: princessBoss ? unifiedLabRun?.config.sakuraMove : undefined,
          sakuraTengu: !!tenguBoss,
          tenguMove: tenguBoss ? unifiedLabRun?.config.sakuraMove : undefined,
          // S3-S8 boss mechanics candidates: gate + Boss Lab forced move.
          // applyPull selects the ferry draft's exclusive in-step pull mode;
          // reading/frozen stay undefined unless the gate is on.
          bossMechanics: bossMechanicsGate,
          forceMove: bossMechanicsGate ? unifiedLabRun?.config.bossMove : undefined,
          lionMove: bossMechanicsGate ? unifiedLabRun?.config.bossMove : undefined,
          ferryMove: bossMechanicsGate ? unifiedLabRun?.config.bossMove : undefined,
          yomiMove: bossMechanicsGate ? unifiedLabRun?.config.bossMove : undefined,
          tenguLabMove: bossMechanicsGate ? unifiedLabRun?.config.bossMove : undefined,
          applyPull: bossMechanicsGate,
          reading: bossMechanicsGate ? !!(job?.reading || bossQ) : undefined,
          frozen: bossMechanicsGate ? !!(bossQ || deliveryOwnsReadingFrame) : undefined,
          tenguPlayerFrom: tenguBoss ? inkMoveStart : undefined,
          strikeClear: tenguBoss && window.BOSS_PURSUIT
            ? (from,to,r) => window.BOSS_PURSUIT.clear(from,to,r,solids,runBounds) : undefined,
          // Boss sprite footY=44 is upright screen-space; world Y is tilt-scaled.
          bossVisualFootOffsetY: STAGE.id === 'night-town' || STAGE.id === 'sakura-pass' ? 44 / tiltK() : 0,
          speed: curSpd,
          bounds: runBounds,
          now: elapsed,
          stagger: bossCastStagger,
          earlyStagger: earlyBossStagger,
          paused: surgeWarningT > 0 ||
            ((STAGE.id === 'sakura-pass' || inRouteLab) && (knocked || revealing))
        };
        if (e === closeOni && (knocked || revealing || ((oniBreach || oniSmashEnabled) && deliveryOwnsReadingFrame))) bossOptions.paused = true;
        if (e === closeOni && oniDuel?.boss === e && oniDuel.crowd) bossOptions.hitSpectators = strikeOniSpectators;
        if (classroom && STAGE.id==='sakura-pass' && !sealedBoss && !unifiedLabRun && !sakuraBossTrial && !bossMechanicsGate && !perfStressActive) {
          if(trialOwnsCombat && trialConfig.id==='ensoV4')bossOptions.flank=sakuraFlank;
          else if(!e.final && !guardianBoss && !princessBoss){
            const path=sakuraFlank(e,P,dt,bossOptions,curSpd);
            if(path){
              harborSidestep=true;
              if(path==='move'||path==='hold'){
                bossOptions.paused=true;
                e.attackCd=Math.max(0,(e.attackCd||0)-dt);
              }else if(path==='fan' && e.attackCd<=dt){
                e._sakuraAttackStep=[1,0,0][e.bossIndex];
              }
            }
          }
        }
        const tsunamiStep = oniDuel?.harbor && oniDuel.boss===e ? stepHarborTsunami(e,dt,
          {...bossOptions,paused:bossOptions.paused||knocked||revealing||deliveryOwnsReadingFrame}) : null;

        if(window.M7?.index&&e.officialWaveBoss&&!e.final&&!sealedBoss&&!knocked&&!revealing&&!bossOptions.paused)
          window.M7?.prepare(e,P,bossOptions,dt);

        const stepped = e.cat8 ? window.M7_CAT.step(e,P,dt,{...bossOptions,paused:bossOptions.paused||knocked||revealing||e.freezeT>0}) : tsunamiStep ?? (sealedGeneric ? {} : e === closeOni ? oniCombat.step(e,P,dt,bossOptions,e.shield?()=>({}):window.BOSS_AI.step)
          : trialOwnsCombat
            ? bossTrials.step(e,P,dt,bossOptions,trialConfig,() => window.BOSS_AI.step(e, P, dt, bossOptions))
            : bambooBrRoute(e)
              ? stepBambooBr(e, dt, bossOptions, { knocked, revealing, deliveryOwnsReadingFrame })
              : (window.SAKURA_ENCOUNTERS?.supports?.(e, bossOptions) ? window.SAKURA_ENCOUNTERS.step(e, P, dt, bossOptions, () => window.BOSS_AI.step(e, P, dt, bossOptions)) : window.BOSS_AI.step(e, P, dt, bossOptions)));
        if (e.hazard?.s3Neon && stepped?.events?.length) { for (const ev of stepped.events) { if (ev.shake) RENDERER.triggerShake(ev.shake); } }
        if (trialOwnsCombat) for (const cue of stepped?.events || []) {
          if (cue.banner) pushBossBanner(cue.banner,"#ffe2ac");
          if (cue.sound) AUDIO[cue.sound]?.(cue.soundArg);
          if (cue.shake) RENDERER.triggerShake(cue.shake);
          if (cue.hitStop) RENDERER.triggerHitStop(cue.hitStop);
          if (cue.burst) burst(cue.burst.x,cue.burst.y,cue.burst.color || "#ffd873",cue.burst.n || 18);
        }
        window.NIGHT_TOWN_BOSS_MOTION?.sync(e,elapsed,bossVersion);
        // S6 white-night storm wind/slip forcing is stored by the candidate
        // step on P and consumed exactly once, right after that step.
        if (stepped?.fromSnowLion && bossMechanicsGate)
          window.SNOW_LION_BOSS_MECHANICS?.applyPlayerForcing(P, dt, { escapeBlocked: blocked, blocked,
            reading: bossOptions.reading, frozen: bossOptions.frozen });
        bossMechanicsRecord(e, stepped);
        // R3-C candidate cue router (DEV bossMechanics gate only): plays the
        // final boss's own warning/impact/phase files once per beat/shot and
        // suppresses the legacy candidate-cue mapping below for this frame.
        // handled=false leaves every shipped/mini/signature cue untouched.
        const bossMechanicsCue = bossMechanicsGate ? window.BOSS_MECHANICS_CUE_ROUTER?.observe({
          gate: true, stageId: STAGE.id, enemy: e, hazard: e.hazard, stepped, oldPhase,
          inferKey: window.BOSS_MECHANICS?.inferKey?.(e.hazard) || null,
          isCandidate: window.BOSS_MECHANICS?.isCandidateHazard?.(e.hazard) === true
        }) : null;
        const bossMechanicsCueHandled = bossMechanicsCue?.handled === true;
        if (bossMechanicsCueHandled) for (const cue of bossMechanicsCue.cues)
          AUDIO.playOptionalCue?.(cue.name, cue.path, cue.volume);
        oniFinishingCast = oniChase && !!h && stepped?.finished === true;
        if (stepped?.hit) {hazardHit = stepped.hit;harborHitHazard=e.hazard||h;}

        if(window.M7?.index && e.officialWaveBoss)window.M7.observe(e,stepped,elapsed,P,bossOptions,h,oldPhase);

        if (stepped?.breachStarted) {
          const title = oniFinaleEnabled ? "鬼神破城" : "半血破城";
          const warning = e.hazard.dangerous ? title+"・離開紅圈" :
            oniFinaleEnabled ? title+"・大妖鬼怒吼" : "大妖鬼怒吼・第二階段";
          pushBossBanner(warning,"#ffe2ac");
          c3aCue("c3a-v2-oni","phase");
        }
        if (stepped?.finaleStarted) pushBossBanner("鬼神狂宴・第三階段","#ffe2ac");
        if (stepped?.smashPhase) pushBossBanner(stepped.smashPhase===2 ? oniHud.messages.second : oniHud.messages.third,"#ffe2ac");
        if ((stepped?.started && (e.hazard?.finaleBeat || e.hazard?.smashBeat)) || stepped?.exhausted ||
            (stepped?.pillarBroken && (h?.finaleBeat || h?.smashBeat)))
          bossBanners = bossBanners.filter(banner => !/^[1-5]\/[35]　/.test(banner.text));
        if (stepped?.wallCollapsed) {
          const wall = stepped.wallCollapsed;
          syncWorld(true);
          pushBossBanner("街牆崩落・新路已開！","#ffe2ac");
          AUDIO.bossSlamImpact?.();
          RENDERER.triggerShake(7);
          burst(wall.x,wall.y,"#b09371",16);
        }
        if (stepped?.pillarBroken) {
          const pillar = stepped.pillarBroken;
          if (devBattleLedger?.boss === e && devBattleLedger.started != null)
            devBattleLedger.breakSeconds = elapsed-devBattleLedger.started;
          pushBossBanner(oniHud.messages.pillarBroken, "#ffdf9b");
          AUDIO.bossSlamImpact?.();
          RENDERER.triggerShake(8);
          RENDERER.triggerHitStop(.05);
          burst(pillar.x,pillar.y,"#b09371",20);
        } else if (stepped?.pillarDamaged) {
          const pillar = stepped.pillarDamaged;
          pushBossBanner(`${oniHud.hits(pillar.hits)}・${oniHud.messages.lureAgain}`, "#ffdf9b");
          RENDERER.triggerShake(5);
          AUDIO.bossSlamImpact?.();
          burst(pillar.x,pillar.y,"#b09371",12);
        } else if (!oldPillar && e.oniPillar) {
          if ((oniB4 === "radar" || oniTest === "pillar") && oniR4?.pillarQuick) e.oniPillar.hits = 2;
          applyLabPillar(e);
          pushBossBanner(oniHud.messages.pillarReady, "#ffdf9b");
        }
        const oniMove = nightTownOniMoves && e.hazard?.kind === "c3aSignature" && e.hazard.moves[e.hazard.index]?.type;
        if (stepped?.landed && oniMove === "oni-leap") {
          const mark = e.hazard.marks[0];
          const chainEnd = e.hazard.smashBeat === e.hazard.smashCount && !!e.hazard.smashBeat;
          AUDIO.bossSlamImpact?.();
          RENDERER.triggerShake(chainEnd ? 8 : 5);
          burst(mark.x, mark.y, "#503130", chainEnd ? 18 : 10);
        }
        if (stepped?.rushStopped && oniMove === "body-rush") {
          // M6-02-R2: the 520-1050 lane ends exactly where the warning ends;
          // sell the stop with dust and a short shake at the boss's feet.
          RENDERER.triggerShake(4);
          burst(e.x, e.y + genericFoot, "#b09371", 12);
        }
        if (oniMove === "oni-spin" && e.hazard.phase === "active" &&
            (oldPhase !== "active" || Math.floor(oldHazardTime*3) !== Math.floor(e.hazard.t*3)))
          c3aCue("c3a-oni-spin", "impact");
        if (stepped?.started && e.hazard?.kind === "c3aSignature") {
          const cast = e.hazard;
          const beat=cast.finaleBeat || cast.smashBeat;
          pushBossBanner(beat ? `${beat}/${cast.smashCount || 3}　${cast.title}` : cast.title,"#ffe2ac");
        }
        if (stepped?.started && e === closeOni && e.hazard?.kind === "oniBasic")
          pushBossBanner(e.hazard.title,"#ffe2ac");
        const c3aAttack = c3aAttackMedia(e.hazard, e);
        const dedicatedV2Cue = bossVersion === "v2" && !!c3aAttack;
        if (c3aAttack && !bossMechanicsCueHandled && (e.hazard !== h || e.hazard.phase !== oldPhase || e.hazard.index !== oldLane)) {
          if (e.hazard.phase === "telegraph") c3aCue(c3aAttack, "warning");
          if (e.hazard.phase === "active" && oniMove !== "oni-leap" && oniMove !== "oni-spin")
            c3aCue(oniMove === "body-rush" ? "c3a-oni-rush" : c3aAttack, "impact");
        }
        if (stepped?.mudZone) {
          mudZones.push(stepped.mudZone);
          if (mudZones.length > 3) mudZones.shift();
          AUDIO.stageLabCue?.('mud-pool',true);
        }
        if (!c3aAttack && !bossMechanicsCueHandled && (stepped?.cue === "crossingWarning" || stepped?.cue === "crossingImpact"))
          AUDIO.stageLabCue?.("kyoto-crossing", stepped.cue === "crossingImpact", e.trialBoss?.audioId ?? e.trialBoss?.id);
        // Boss mechanics candidates: map draft cues onto shipped stage-lab
        // sounds (no new audio files; unknown cues stay silent).
        if (bossMechanicsGate && !bossMechanicsCueHandled && e.hazard?.bossMechanicsCandidate === "shuten" && stepped?.cues?.length) {
          for (const cue of stepped.cues)
            AUDIO.stageLabCue?.("kyoto-crossing", cue === "shuten-impact", e.trialBoss?.audioId ?? e.trialBoss?.id);
        }
        if (bossMechanicsGate && !bossMechanicsCueHandled && e.hazard?.kind === "bambooDemonDraft" && stepped?.cues?.length) {
          const files = window.BAMBOO_COMBAT?.cueFiles || {};
          for (const cue of stepped.cues) {
            const file = cue === "bamboo-warning" ? files.bambooCutWarn
              : cue === "bamboo-impact" ? files.bambooShootsImpact
              : cue === "counter-window" ? files.bambooCutWarn : null;
            if (file) AUDIO.playOptionalCue?.(cue, file, cue === "bamboo-impact" ? .65 : .40);
          }
        }
        if (bossMechanicsGate && !bossMechanicsCueHandled && e.hazard?.ferry && oldPhase !== e.hazard.phase && e.hazard.phase !== "recovery") {
          if (e.hazard.kind === "ferrySweep") AUDIO.stageLabCue?.("oar-sweep", e.hazard.phase === "active");
          else if (e.hazard.kind === "ferryRise") AUDIO.stageLabCue?.("spirit-tide", e.hazard.phase === "active");
        }
        if (bossMechanicsGate && stepped?.halfTriggered) pushBossBanner("渡船使・半血", "#ffe2ac");
        if (bossMechanicsGate && !bossMechanicsCueHandled && e.hazard?.kind === "yomiCore" && oldPhase !== e.hazard.phase &&
            e.hazard.phase !== "recovery" && (e.hazard.move === "bloodMoon" || e.hazard.move === "judgment"))
          AUDIO.stageLabCue?.("eclipse", e.hazard.phase === "active");
        if (!c3aAttack && !bossMechanicsCueHandled && e.hazard?.kind === "snowTemple" && (stepped?.started || oldPhase !== e.hazard.phase) &&
            (e.hazard.phase === "telegraph" || e.hazard.phase === "active"))
          AUDIO.stageLabCue?.(e.hazard.attack, e.hazard.phase === "active");
        if (!c3aAttack && e.hazard?.kind === "lateStage" && oldPhase !== e.hazard.phase && e.hazard.phase !== "recovery") {
          const lane=e.hazard.lanes?.[e.hazard.index];
          const heavySlash=e.trialBoss?.id==="yomi-grave-samurai" && e.hazard.art==="cinder-burst" &&
            lane?.round===false && lane.rx!==lane.ry;
          if(heavySlash) AUDIO.stageLabCue?.("heavy-slash",e.hazard.phase==="active");
          else AUDIO.stageLabCue?.(e.hazard.art, e.hazard.phase === "active");
        }
        if (bambooCombat?.isBamboo(e, { stageId: STAGE.id }) && e.hazard && e.hazard.kind !== "bambooDemonDraft") {
          const suffix = stepped?.started ? "Warn" :
            oldPhase === "telegraph" && e.hazard.phase === "active" ? "Impact" : null;
          if (e.hazard?.kind === "bambooCharge" && window.M7_BOAR?.kit === "C" && e.trialBoss?.id === "bamboo-boar" &&
              (e.bossIndex === 0 || (e.bossIndex === 2 && e.gatekeeper)) && e.hazard?.kitC &&
              oldPhase === "active" && e.hazard.phase === "recovery" &&
              (e.hazard.wallStopped || (e.hazard.travelled || 0) < (e.hazard.length || 1) - 8)) {
            window.playBoarCue?.("wallStop"); e.hazard.wallStopped = false;
          }
          if (suffix && !bambooParryCtl.get(e)?.v4) {
            const cue = e.hazard.kind + suffix;
            if (cue === "bambooShootsImpact") window.BAMBOO_ART?.addShootBurst(e.hazard.zones[0], elapsed);
            const boarAudioGate = window.M7_BOAR?.kit === "C" && e.trialBoss?.id === "bamboo-boar" &&
              (e.bossIndex === 0 || (e.bossIndex === 2 && e.gatekeeper)) && !!e.hazard?.kitC;
            const boarSlot = cue === "bambooChargeWarn" ? "chargeWarn" : cue === "bambooChargeImpact" ? "chargeLaunch"
              : cue === "bambooShootsWarn" ? "shootsWarn" : cue === "bambooShootsImpact" ? "shootsImpact" : null;
            const witchShootsGate = (cue === "bambooShootsWarn" || cue === "bambooShootsImpact") &&
              (e.trialBoss?.id === "bamboo-warden" || e.trialBoss?.id === "ink-bamboo-witch") &&
              e.bossIndex === 3 && e.final && (window.M7_BOAR?.r4 || window.M7_BOAR?.kit === "C");
            if (!c3aAttack && !(boarSlot && (boarAudioGate || witchShootsGate) && window.playBoarCue?.(boarSlot)))
              AUDIO.playOptionalCue?.(cue, bambooCombat.cueFiles[cue], suffix === "Warn" ? .40 : .65);
          }
        }
        if(STAGE.id==='sakura-pass'){
          const soundHazard=e.hazard;
          if (soundHazard?.princess) {
            if (stepped.warning || stepped.started && soundHazard.phase === "vanish") AUDIO.sakuraFanWarn?.();
            if (stepped.impact) AUDIO.sakuraFanCast?.();
          }
          if (soundHazard?.guardian) {
            if (stepped.warning) AUDIO.sakuraBloomWarn?.();
            if (stepped.impact) AUDIO.sakuraBloomImpact?.();
          }
          if (soundHazard?.tengu) {
            if (stepped.warning) {
              if (!bossMechanicsCueHandled) AUDIO.sakuraFanWarn?.();
              pushBossBanner("妖風連斬","#ffe2ac");
            }
            if (stepped.impact && !bossMechanicsCueHandled) {
              if (soundHazard.last) AUDIO.sakuraRushCast?.();
              else AUDIO.sakuraFanCast?.();
            }
          }
          if (soundHazard?.tenguLab) {
            if (stepped.warning || stepped.started) {
              if (!bossMechanicsCueHandled) AUDIO.sakuraFanWarn?.();
              pushBossBanner(window.SAKURA_TENGU_LAB?.MOVES?.[soundHazard.kind] || "花天狗","#ffe2ac");
            }
            if (stepped.impact && !bossMechanicsCueHandled) AUDIO.sakuraFanCast?.();
          }
          if(stepped?.started && soundHazard){
            if(soundHazard.kind==='sakuraRush')AUDIO.sakuraRushWarn?.();
            if(soundHazard.kind==='sakuraFan')AUDIO.sakuraFanWarn?.();
            if(soundHazard.kind==='sakuraBloom' && !c3aAttack)AUDIO.sakuraBloomWarn?.();
          }
          if(soundHazard && ((soundHazard===h && oldPhase==='telegraph') || stepped?.started) && soundHazard.phase==='active'){
            if(soundHazard.kind==='sakuraRush')AUDIO.sakuraRushCast?.();
            if(soundHazard.kind==='sakuraFan')AUDIO.sakuraFanCast?.();
          }
          if(soundHazard?.kind==='sakuraBloom' && (soundHazard.phase==='active' || soundHazard.endingFrame)){
            for(const mark of soundHazard.marks || [])if(mark.visibleActive && !mark.soundTriggered){
              mark.soundTriggered=true;if(!c3aAttack)AUDIO.sakuraBloomImpact?.();
            }
          }
        }
        if (STAGE.id === "rain-port" && stepped?.started && e.hazard?.ultimate) {
          // Final half-HP technique, using the existing short in-world
          // calligraphy text layer; no new UI surface or audio asset.
          say("潮界封鎖・逆浪返潮", e.x, e.y - 125, "#b9ebff");
        }
        // One impact cue exactly at the telegraph -> active boundary, not every frame.
        if (STAGE.id === "night-town" && slamWasWarning && !c3aAttack && e.hazard === h && h.phase === "active") {
          AUDIO.bossSlamImpact?.();
        }
        if (STAGE.id === "rain-port" && !dedicatedV2Cue) {
          // Boss AI owns the telegraph/active phases. Only sound on the
          // hazard object being created or changing phase, never per frame.
          // A large frame can start a slam and advance it straight to active
          // before rendering any telegraph frame. The Boss AI started flag
          // preserves both one-shot sound events, even across a long frame.
          const newSlam = stepped?.started && e.hazard?.kind === "slam";
          if (newSlam) AUDIO.rainPortWaterSlamWarn?.();
          if ((slamWasWarning && e.hazard === h && h.phase === "active")
              || (newSlam && e.hazard.phase === "active")) {
            AUDIO.rainPortWaterSlamImpact?.();
          }
          const soundHazard=e.hazard;
          if(stepped?.started && soundHazard){
            if(soundHazard.kind==="tide")AUDIO.rainPortTideWarn?.();
            if(soundHazard.kind==="tidalFan")AUDIO.rainPortFanWarn?.();
            if(soundHazard.kind==="rainVortex" && !c3aAttack)AUDIO.rainPortVortexWarn?.();
          }
          if(soundHazard && soundHazard===h){
            if(oldPhase==="telegraph" && h.phase==="active"){
              if(h.kind==="tide")AUDIO.rainPortTideImpact?.();
              if(h.kind==="tidalFan")AUDIO.rainPortFanSweep?.();
            }
            if(h.kind==="tidalFan" && oldFanPass===1 && h.sweepPass===2)
              AUDIO.rainPortFanWarn?.();
            if(h.kind==="rainVortex" && h.phase==="active"){
              for(const vortex of h.vortexes||[]){
                if(vortex.fallProgress>0 && vortex.fallProgress<1 && !vortex.soundTriggered){
                  vortex.soundTriggered=true;
                  if (!c3aAttack) AUDIO.rainPortVortexPillar?.();
                }
              }
            }
          }
        }
        if (ringActiveR !== null && e.hazard === h && h.kind === "ring" && (h.phase === "active" || h.phase === "recovery")) {
          h.prevR = ringActiveR;
        }
        if (e.umibozu && STAGE.id === "rain-port") {
          const offensiveHazard = e.hazard && ["telegraph", "active"].includes(e.hazard.phase)
            && ["tide", "slam", "charge", "tidalFan", "rainVortex", "harborTsunami","harborChase","harborDive"].includes(e.hazard.kind);
          const nextPose = offensiveHazard ? "attack" : "idle";
          if (e.pose !== nextPose) e.pose = nextPose;
        }
      }
      // Stage-specific footwork between spells; Night Town keeps head-on pursuit.
      if (princessBoss && !e.hazard && !knocked && !revealing && !(surgeWarningT > 0)) {
        harborSidestep = window.SAKURA_PRINCESS.retreat(e,P,dt,{
          escapeBlocked:blocked,bossVisualFootOffsetY:princessFoot,speed:curSpd
        });
      }
      if (e.type === "boss" && (e.umibozu || STAGE.id === "sakura-pass" && !guardianBoss && !princessBoss && !tenguBoss && !trialOwnsCombat && !harborSidestep) && !knocked && !revealing &&
          !e.hazard && !e.shield && !(surgeWarningT > 0)) {
        harborSidestep = (window.SAKURA_ENCOUNTERS?.supports?.(e, { stageId: STAGE.id }) ? window.SAKURA_ENCOUNTERS.footwork(e, P, dt, { blocked: (x, y) => blocked(x, y, 24), speed: curSpd, stageId: STAGE.id }) : window.BOSS_AI?.footwork?.(e, P, dt, {
          blocked: (x, y) => blocked(x, y, 24),
          speed: curSpd
        })) === true;
      }
      const aim = shikigami?.targetForEnemy(e, P, confuseAim) ?? confuseAim;
      const companionAim = aim !== confuseAim;
      if (e.type === "shiome") {
        if (!isRainPortNormal) {
          if (confusedWander && e.hazard?.target === P && e.hazard.phase === "telegraph") delete e.hazard;
          const waveHit = updateShiome(e, dt, confusedWander ? null : aim, companionAim);
          if (waveHit) hazardHit = waveHit;
        } else {
          // Normal 雨港：停原波浪 hazard，避免雙攻擊；姿態由射擊 attackT 控制
          e.pose = (e.attackT > 0) ? "attack" : "idle";
        }
      }
      let rallyBoosted = false;
      if (kyotoProcession && STAGE.id === "hyakki-kyoto") {
        if (e.processionLeader) {
          const cue = kyotoProcession.step(e, P, enemies, dt, ally => ally === e
            ? aim !== P : !!shikigami && shikigami.targetForEnemy(ally, P) !== P);
          if (cue === "warning") say("百鬼報信", e.x, e.y - 52, "#ffdb99");
          if (autoPlay && cue === "rally") autoPlay.rally.calls++;
          if (cue) AUDIO.stageLabCue?.("kyoto-rally", cue === "rally");
        }
        if (e.kyotoRally > 0) {
          e.kyotoRally = Math.max(0, e.kyotoRally - dt);
          if (aim === P && e.type !== "boss" && curSpd === baseSpd && !(e.confusedT > 0)) {
            curSpd *= 1.2;
            rallyBoosted = true;
            if (autoPlay && dist(P, e) <= 220) autoPlay.rally.boostedMobSeconds += dt;
          }
        }
      }
      if (confusedWander && e.bambooRush) delete e.bambooRush;
      const bambooMotion = e.bambooSkirmisher && !revealing && !knocked && !confusedWander
        ? bambooCombat?.mobMotion(e, aim, dt, curSpd, blocked) : null;
      if (bambooMotion?.rush && silkSpeed<1 && expansionSkills?.inWebArea())
        bambooMotion.speed=Math.min(bambooMotion.speed,curSpd);
      const routeBoss = e.type === "boss" && inRouteLab;
      const moveRadius = routeBoss ? 52 : 16;
      const streetAim = routeLayout?.chasePoint?.(e, aim, WORLD_STATE.chunkWidth, WORLD_STATE.chunkHeight, moveRadius);
      const turning = !!streetAim && streetAim !== aim;
      if (princessBoss) e.princessHolding = princessGap <= (e.princessHolding ? 306 : 256);
      if (genericBasicEligible && !knocked) {
        const basicBusy = !!e.hazard || harborSidestep || oniFinishingCast || revealing || knocked ||
          surgeWarningT > 0 || confusedWander || e.freezeT > 0;
        genericBasicResult = window.BOSS_BASIC_ATTACK.step(e, P, dt, {
          footOffset: genericFoot, busy: basicBusy,
          lineBlocked: blocked(P.x, P.y, 6, e.x, e.y + genericFoot)
        });
        if (genericBasicResult.started || genericBasicResult.phase === "windup" || genericBasicResult.phase === "recovery") {
          e.pose = "attack";
          e.attackT = Math.max(e.attackT || 0, e.genericBasic?.t || 0);
          if (genericBasicResult.phase === "windup") e.faceAng = e.genericBasic.lockAng;
        } else if (!e.hazard && e.pose === "attack") e.pose = "idle";
        if (genericBasicResult.hit && aim === P) genericBasicHit = true;

        if(window.M7?.index && e.officialWaveBoss)window.M7.basic(e,genericBasicResult,elapsed);

        if (window.M7_BOAR?.kit === "C" && e.trialBoss?.id === "bamboo-boar" &&
            (e.bossIndex === 0 || (e.bossIndex === 2 && e.gatekeeper))) {
          const bp = window.M7_BOAR;
          if (genericBasicResult.phase === "recovery" && bp._basicPrev !== "recovery") {
            window.playBoarCue?.("basicSwing");
            if (genericBasicResult.hit) window.playBoarCue?.("basicHit");
          }
          bp._basicPrev = genericBasicResult.phase;
        }
        // Slice 45: publish the strike visual phase for candidate motion
        // modules (boss *-motion.js select). Hazard/rush own the pose.
        e.genericBasicVisual = (!e.hazard && !bambooMotion?.rush && !knocked)
          ? window.BOSS_BASIC_ATTACK.visualFor(e) : null;
      }
      if (knocked || e.hazard) e.genericBasicVisual = null;
      const bossBusy = e.type === "boss" && (!!e.hazard || harborSidestep || oniFinishingCast || trialOwnsCombat ||
        (sealedGeneric && e.sealedBasicT>0) || (princessBoss && (e.princessHolding || e.princessRetreating)) ||
        (genericBasicEligible && genericBasicResult?.holding));
      const shiomeHold = e.type === "shiome" && e.hazard && e.hazard.phase !== "recover";

      // 所有怪物逼近玩家（加入建築物碰撞障礙滑移）
      const drawnByWind = !e.hazard?.r4 && !knocked && !revealing && !bambooMotion?.rush &&
        expansionSkills?.pull(e,dt,P,blocked);
      if (drawnByWind && runHighlights) e.lastWindPull=elapsed;
      let pursuitSpeed = princessBoss ? Math.min(92,curSpd) :
        tenguBoss ? Math.min(tenguPursuit.speed,curSpd) : curSpd;
      if (oniChase) {
        // Normal pursuit only. Casts and their recoveries own position in BOSS_AI.step.
        const topSpeed = 210;
        pursuitSpeed = revealing ? 0 : e.slowT > 0 ? 25 : topSpeed;
        if (confusedWander) pursuitSpeed *= window.GAME_CONFUSION.wanderSpeedMultiplier;
        if (frostSlowed) pursuitSpeed *= e.frostsealSlowMult || 1;
        pursuitSpeed = Math.min(pursuitSpeed,topSpeed*silkSpeed);
      }
      let smartChase;
      const pursuit = window.BOSS_PURSUIT;
      const originalOniRoute = (formalOni || oniB4 === "all" || oniB4 === "chase") &&
        e === closeOni && (e.shield || e === oniDuel?.boss) && oniChase;
      // Rain Port's sealed approach keeps its original line until the quiz is answered,
      // except in the isolated V0.7 DEV candidate.
      const sharedBossRoute = e.type === "boss" && !oniChase && !turning &&
        (STAGE.id !== "rain-port" || !sealedGeneric || window.DEV_MODE?.hd2dLabVersion?.(window.location) === "v07");
      if (pursuit && (originalOniRoute || sharedBossRoute) && bossBusy) oniRoutes.delete(e);
      if (pursuit && (originalOniRoute || sharedBossRoute) && aim === P &&
          !bossBusy && !knocked && !drawnByWind && !surgeWarningT && pursuitSpeed > 0) {
        let route = oniRoutes.get(e);
        if (!route) { route = pursuit.create(); oniRoutes.set(e,route); }
        const footOffset=originalOniRoute?oniFootOffset:(genericBasicEligible||e.cat8)?genericFoot:
          (guardianBoss || princessBoss || tenguBoss || sealedGeneric&&(STAGE.id==="night-town"||STAGE.id==="sakura-pass"))?44/tiltK():0;
        const genericProfile = genericBasicEligible ? window.BOSS_BASIC_ATTACK.profile(e) : null;
        const engage=originalOniRoute?oniCombat.engage:guardianBoss?82:princessBoss?256:tenguBoss?tenguPursuit.engage:genericProfile?genericProfile.hold:44;
        smartChase = route.next(e,P,elapsed,{radius:moveRadius,footOffset,
          engage,holdRange:originalOniRoute?oniCombat.resumeChase:guardianBoss?102:tenguBoss?tenguPursuit.resume:genericProfile?genericProfile.resume:engage,
          solids,bounds:runBounds,strikeBlocked:blocked});
      }
      const waypoint = smartChase?.point;
      const chaseAim = waypoint ?? bambooMotion?.aim ?? streetAim ?? aim;
      const guardianDirect = guardianBoss && smartChase && waypoint === undefined;
      const tenguDirect = tenguBoss && smartChase && waypoint === undefined;
      const dx = chaseAim.x - e.x, dy = chaseAim.y - e.y - (e === closeOni && !turning && !waypoint ? oniFootOffset : guardianDirect || tenguDirect || princessBoss && !waypoint || sealedGeneric && !turning && !waypoint && (STAGE.id==="night-town"||STAGE.id==="sakura-pass") ? 44/tiltK():0);
      const d = Math.hypot(dx,dy) || 1;
      const chaseStep = (bossBusy || shiomeHold || knocked || drawnByWind) ? 0 :
        CFG.chaseStep(d, bambooMotion?.speed ?? pursuitSpeed, bambooMotion?.rush ? Math.min(dt, .15) : dt, e.type, !turning && STAGE_ENEMY.shots !== false);
      let step = waypoint === null ? 0 : turning || waypoint ? Math.min(chaseStep,Math.hypot(dx,dy)) : chaseStep;
      if (guardianDirect) {
        e.guardianHolding = d <= (e.guardianHolding ? 102 : 83);
        step = e.guardianHolding ? 0 : Math.min(step,Math.max(0,d-82));
      }
      if (tenguDirect) {
        e.tenguHolding = d <= (e.tenguHolding ? tenguPursuit.resume : tenguPursuit.engage+.01);
        step = e.tenguHolding ? 0 : Math.min(step,Math.max(0,d-tenguPursuit.engage));
      }
      if (waypoint === undefined && e === closeOni && !bossBusy && !knocked && !drawnByWind && !surgeWarningT) {
        const gap = oniCombat.pursuit(e,P,oniFootOffset);
        step = gap < 0 && !turning ? Math.max(gap,-Math.min(110,pursuitSpeed)*dt) : Math.min(step,Math.max(0,gap));
      }
      if(sealedGeneric && waypoint===undefined && !bossBusy && !knocked && !drawnByWind && !turning) step=d<40 ? -Math.min(60*dt,62-d) : Math.min(step,Math.max(0,d-62));
      // Slice 44: generic bosses hold at engage range instead of chasing to
      // the player point (the jitter/overlap source). The clamp caps the
      // step by distance-to-player on every route (direct or waypoint);
      // a wall-blocked line keeps existing waypoint pathing untouched.
      if (genericBasicEligible && genericBasicResult && !knocked && !drawnByWind && !bambooMotion?.rush)
        step = window.BOSS_BASIC_ATTACK.clampStep(e, step, dt, { p: P, footOffset: genericFoot,
          lineBlocked: blocked(P.x, P.y, 6, e.x, e.y + genericFoot) });
      if(e.cat8&&!waypoint&&!e.hazard)step=Math.min(step,Math.max(0,Math.hypot(P.x-e.x,P.y-e.y-genericFoot)-65));

      if(bambooBrRoute(e)&&!sealedBoss&&!bossBusy&&!knocked&&!waypoint){
        const gap=Math.hypot(e.x-P.x,e.y-P.y);
        step=gap<128?-Math.min(92*dt,152-gap):Math.min(step,Math.max(0,gap-188));
      }
      const stepX = ((dx || (d === 1 && !dy ? 1 : 0)) / d) * step;
      const stepY = (dy / d) * step;
      const oldX = e.x, oldY = e.y;
      const canDetour = !bambooMotion?.rush && (routeBoss || e.type !== "boss") && e.type !== "mis" && step > 0;
      if (canDetour && e.detourT > 0) {
        const domY = Math.abs(stepY) >= Math.abs(stepX);
        const opened = domY ? !blocked(e.x, e.y + stepY, moveRadius) : !blocked(e.x + stepX, e.y, moveRadius);
        if (opened) e.detourT = 0;
      }
      if (smartChase) {
        const next = {x:oldX+stepX,y:oldY+stepY};
        if (step && pursuit.clear(e,next,moveRadius,solids,runBounds)) {
          e.x = next.x;
          e.y = next.y;
        }
      } else if (bambooMotion?.rush) {
        const steps = Math.max(1, Math.ceil(step / 8));
        for (let i = 0; i < steps; i++) {
          const x = e.x + stepX / steps, y = e.y + stepY / steps;
          if (blocked(x, y, 16)) { delete e.bambooRush; break; }
          e.x = x; e.y = y;
        }
      } else if (canDetour && e.detourT > 0) {
        e.detourT -= dt;
        const tx = e.detourX * step, ty = e.detourY * step;
        if (!blocked(e.x + tx, e.y, moveRadius)) e.x += tx;
        if (!blocked(e.x, e.y + ty, moveRadius)) e.y += ty;
        if (e.x !== oldX || e.y !== oldY) e.detourMoved = true;
        else e.detourT = 0;
      } else {
        if (stepX && !blocked(e.x + stepX, e.y, moveRadius, oniChase ? oldX : undefined)) e.x += stepX;
        if (stepY && !blocked(e.x, e.y + stepY, moveRadius, e.x, oniChase ? oldY : undefined)) e.y += stepY;
      }
      if (canDetour && e.x === oldX && e.y === oldY) {
        e.stuckT = (e.stuckT || 0) + dt;
        if (e.stuckT >= 0.45) {
          if (e.detourTried && !e.detourMoved) e.detourSign = -(e.detourSign || 1);
          const sign = e.detourSign || 1;
          const hyp = Math.hypot(stepX, stepY) || 1;
          e.detourX = -stepY / hyp * sign;
          e.detourY = stepX / hyp * sign;
          e.detourT = 1.6;
          e.detourMoved = false;
          e.detourTried = true;
          e.stuckT = 0;
        }
      } else if (e.type !== "mis") {
        e.stuckT = 0;
      }
      if (e.final) oniMotion?.advanceGait(e,e.x-oldX,e.y-oldY,dt,
        knocked || revealing || drawnByWind || surgeWarningT > 0);
      if (separate && !e.hazard?.r4 && !e.cat8 && !sealedBoss && !princessBoss && !tenguBoss && !knocked && !revealing && !bambooMotion?.rush && !shiomeHold &&
          !(genericBasicEligible && genericBasicResult?.holding))
        separate(e,P,blocked,dt,(drawnByWind ? .50 : 1)*silkSpeed);
      if (!trialOwnsCombat) {
        e.walking = !knocked && !revealing && (e.x !== oldX || e.y !== oldY || harborSidestep);
        // 真移動方向記錄：移動時更新 faceAng，停止/凍結/暫停/擊退/揭露不轉向
        if(e.hazard?.r4){
          const rush=e.hazard, x=Math.cos(rush.angle);
          const previous=rush.mirror ?? (Math.cos(e.faceAng)<0?-1:1);
          rush.mirror=Math.abs(x)<.055 ? previous : (x<0?-1:1);
          e.faceAng=rush.angle;
        } else if (e.walking && (e.x !== oldX || e.y !== oldY)) {
          e.faceAng = Math.atan2(e.y - oldY, e.x - oldX);
        }
      }
      if (e.type === "mis") {
        e.stuckT = step > 0 && e.x === oldX && e.y === oldY ? (e.stuckT || 0) + dt : 0;
        if (e.stuckT >= 2.5) {
          const safe = spawnPosition(160, Math.atan2(e.y - P.y, e.x - P.x), 34);
          if (safe) { Object.assign(e, safe); e.revealT = 0.9; }
          e.stuckT = 0;
          continue;
        }
      }

      // 射手型妖怪：於中距離發射幽冥妖火彈
      // 雨港 normal 移除真正燈籠怪 (shooter)，由海妖 (shiome) 走 enemyBullets 遠程分支，mis 停發；其他關或 hard 保留原機制 (shooter 與 mis 均可發彈)
      const canShootType = isRainPortNormal
        ? e.type === "shiome"
        : (e.type === "shooter" || (e.type === "mis" && !revealing));
      if (STAGE_ENEMY.shots !== false && canShootType && !confusedWander) {
        const shotX = aim !== P ? aim.x - e.x : dx, shotY = aim !== P ? aim.y - e.y : dy;
        const shotDistance = aim !== P ? Math.hypot(shotX, shotY) : d;
        e.shootCd = (e.shootCd || (2.0 + Math.random())) - dt;
        if (STAGE.id === "hyakki-kyoto" && e.type === "shooter")
          e.kyotoShotWindup = shotDistance > 50 && shotDistance < 460 && e.shootCd > 0 && e.shootCd <= .32;
        if (STAGE.id === "snow-temple" && e.type === "shooter")
          e.snowShotWindup = shotDistance > 50 && shotDistance < 460 && e.shootCd > 0 && e.shootCd <= .32;
        if (inRouteLab && (STAGE.id === "spirit-ferry" || STAGE.id === "yomi") && e.type === "shooter")
          e.lateShotWindup = shotDistance > 50 && shotDistance < 460 && e.shootCd > 0 && e.shootCd <= .32;
        if (e.shootCd <= 0 && shotDistance > 50 && shotDistance < (e.type === "mis" ? 200 : 460)) {
          e.shootCd = 3.2 + Math.random() * 1.2;
          e.attackT = 0.24;
          if (hasStage58Audio()) AUDIO.stageEncounterCue?.(STAGE.id, "shot");
          if (e.type === "shiome") e.pose = "attack";
          const bulletSpeed = 230;
          enemyBullets.push({
            x: e.x, y: e.y,
            vx: (shotX / shotDistance) * bulletSpeed,
            vy: (shotY / shotDistance) * bulletSpeed,
            life: 2.6,
            ...(oniDuelEnabled && e.type === "boss" ? {bossHazard:true} : null),
            ...(STAGE.id === "night-town" && e.type === "boss" ? {nightTownBossShot:true} : null),
            ...(oniDuel?.harbor && oniDuel.boss===e ? {harborBossShot:true} : null),
            ...(companionAim ? { target: aim, shooter: e, shikigami: true } :
              confuseAim !== P ? { target: confuseAim } : null)
          });
        }
      }

      const hitRadius = (e.type === "boss" ? 52 : e.type === "tank" ? 34 : e.type === "mis" ? 32 : 25);
      if (companionAim && !revealing) {
        e.shikigamiStrikeCd = Math.max(0, (e.shikigamiStrikeCd || 0) - dt);
        if (e.shikigamiStrikeCd === 0 && dist(e, aim) < hitRadius + 5 &&
            shikigami.receiveEnemyAttack(e, e.type === "tank" ? 18 : 10, shikigamiCue, { target: aim })) {
          e.shikigamiStrikeCd = .8;
          e.attackT = .24;
        }
      }
      if(confuseAim!==P && !confusedWander && e.type!=="boss" && e.confusedT>0 &&
          Math.hypot(confuseAim.x-e.x,confuseAim.y-e.y)<hitRadius+12 &&
          (e.confuseStrikeCd||0)<=0 && confuseAim.hp>0) {
        e.confuseStrikeCd=.9;
        e.attackT=.24;
        hurt(confuseAim,e.type==="tank"?10:5,false,false,"ink_confusion");
      }
      e.confuseStrikeCd=Math.max(0,(e.confuseStrikeCd||0)-dt);
      // Slice 44: the generic basic strike lands only as the explicit
      // generic-basic hit above; standing contact on this route deals none.
      if (genericBasicHit && !hazardHit) hazardHit = { kind: "generic-basic", damage: 10 };
      if (!revealing && (hazardHit || (aim === P && !bossBusy && Math.hypot(P.x - e.x, P.y - e.y) < hitRadius &&
           !sealedBoss && !guardianBoss && !princessBoss && !tenguBoss && !e.cat8 && STAGE.id!=="sakura-pass" && !bambooBrRoute(e) && !genericBasicEligible && !oniCombat?.supports(e)))) {
        e.attackT = 0.24;
        // Capped +10% applies only to signposted Boss water spells in rain-port.
        const heavyWater=STAGE.id==="rain-port" && e.type==="boss"
          && hazardHit && rainCycle.snapshot().heavy;
        const dmg=hazardHit ? hazardHit.damage*(heavyWater?1.10:1)
          : (e.type==="tank"?18:10);
        const leapImpact = hazardHit?.kind === "oni-leap";
        if (leapImpact && P.inv <= 0)
          RENDERER.triggerHitStop(.042);
        if (hazardHit?.kind === "body-rush" && hazardHit.knock && P.inv <= 0 && b.shield === 0)
          c3aCue("c3a-v2-oni","impact");
        let knock = hazardHit?.knock;
        if (STAGE.id === "night-town" && e.type === "boss") {
          const angle = Math.atan2(P.y-e.y,P.x-e.x);
          knock = knock ? {...knock,remaining:Math.max(90,knock.remaining)}
            : {dx:Math.cos(angle),dy:Math.sin(angle),remaining:Math.max(90,Math.min(180,dmg*8)),duration:.22};
        }
        if(oniDuel?.harbor&&oniDuel.boss===e)
          knock=window.HARBOR_TSUNAMI.harborKnock(hazardHit,e,P,dmg,harborHitHazard);
        const r4Knock=window.M7_BOAR?.r4 && window.M7_BOAR.kit==="C" && e.trialBoss?.id==="bamboo-boar" &&
          impactFor(e,hazardHit,knock,P,spentR4);
        if(r4Knock) knock=r4Knock;
        const mechHitBefore = bossMechanicsGate && hazardHit
          ? { oil, shield: b.shield, inv: P.inv } : null;
        const oilBeforeHit = oil;
        const mechHurt = hurtPlayer(dmg, undefined, autoPlay ? (hazardHit ? hazardHit.kind || e.hazard?.kind || "boss-hazard" : e.title || e.type)
          : (duelTelemetry ? (hazardHit ? hazardHit.kind || e.hazard?.kind || "boss-hazard" : e.title || e.type) : undefined),
          rallyBoosted && !hazardHit, leapImpact ? 5 : undefined, knock);


        if (oil < oilBeforeHit && window.M7_BOAR?.kit === "C" && e.trialBoss?.id === "bamboo-boar" &&
            (e.bossIndex === 0 || (e.bossIndex === 2 && e.gatekeeper)) &&
            (hazardHit?.kind === "bambooCharge" || hazardHit?.kind === "bambooShoots") &&
            (e.hazard?.kitC || harborHitHazard?.kitC))
          window.playBoarCue?.("hitPlayer");
        if(r4Knock && oil<oilBeforeHit && P.knockQueue?.[0]?.lift){
          if(e.hazard && hazardHit.kind!=="generic-basic") spentR4.add(e.hazard);
        }
        if (hazardHit?.kind==="bambooParryShot" && oil>0 && oil<oilBeforeHit &&
            state==="play" && bambooParryCtl.get(e)?.receive(hazardHit)) {
          dashT=playerAttackPoseT=0;
          if(!bambooV4()) RENDERER.triggerHitStop(.038);
        }
        if (bossTrials && e.enso && oil < oilBeforeHit && bossTrials.loseWind(e)) burst(P.x, P.y, "#d8fff6", 12);
        if (mechHitBefore) bossMechanicsResolveHit(e, harborHitHazard || e.hazard, mechHitBefore);
        if (mechHurt) return;
      }
    }

    // 敵人幽冥妖火彈更新
    for (const eb of enemyBullets) {
      // 消彈／到期先於移動與傷害，不能等迴圈結束才移除而多打一次。
      if (eb.life <= 0) continue;
      eb.life -= dt;
      if (eb.life <= 0) continue;
      if (eb.shikigami) {
        // This shot belongs to the original summon, even if its shooter changed targets.
        const previous = { x: eb.x, y: eb.y };
        eb.x += eb.vx * dt;
        eb.y += eb.vy * dt;
        if (shikigami.stepProjectile(eb, previous, blocked, shikigamiCue)) eb.life = 0;
        continue;
      }
      eb.x += eb.vx * dt;
      eb.y += eb.vy * dt;
      if (blocked(eb.x, eb.y, 8)) { eb.life = 0; continue; }
      if(eb.target){
        if(eb.target.hp<=0||eb.target.dying){eb.life=0;continue;}
        if(Math.hypot(eb.target.x-eb.x,eb.target.y-eb.y)<20){
          eb.life=0;
          hurt(eb.target,5,false,false,"ink_confusion");
        }
      } else if (dist(P, eb) < 20) {
        eb.life = 0;
        const shotSpeed = Math.hypot(eb.vx,eb.vy)||1;
        const knock = eb.nightTownBossShot || eb.harborBossShot ? {dx:eb.vx/shotSpeed,dy:eb.vy/shotSpeed,remaining:90,duration:.22} : null;
        if (hurtPlayer(8, "妖火灼身・燈油 −8",undefined,false,undefined,knock)) return;
      }
    }
    enemyBullets = enemyBullets.filter(eb => eb.life > 0);
    const despawnRadius = Math.max(1150, spawnRadius(0) + 300);
    enemies = enemies.filter(e => e.hp > 0 && (e.oniSpectator || e.type === "boss" || (e.type === "mis" && dist(e, P) < 3000) || dist(e, P) < despawnRadius));

    if (checkVictoryCondition() && state === "play") {
      startVictorySequence();
      return;
    }

    // Unified four-boss schedule shared across all standard stages:
    // Waves 1-3 spawn at their scheduled times (up to 3 live official bosses);
    // the final wave waits until its time AND at least one earlier wave boss is defeated.
    // No timeout skipping; unavailable spawn positions retry the same wave.
    while (!perfStressActive && !expansionLabRound && (!unifiedLabRun || !devBattleLedger)) {
      const candidate = bossSchedule.nextSpawnCandidate(elapsed, enemies);
      if (!candidate) break;
      if (!candidate.eligible) {
        if (candidate.reason === "wait-prior-defeat") {
          finalBossHintT -= dt;
          if (finalBossHintT <= 0) {
            finalBossHintT = FINAL_BOSS_HINT_EVERY;
            pushBossBanner("擊敗任一位前王，終王才會現身", "#ffb3ba");
          }
        }
        break;
      }
      const waveIndex = candidate.index;
      const plan = bossBlueprint(waveIndex);
      const alive = bossSchedule.liveOfficialBosses(enemies);
      const position = plan.hp == null ? null : spawnPosition(unifiedLabRun ? 270 : spawnRadius(520), Math.random() * 6.283, 52);
      if (!position) break;
      const livingMisWords = new Set(enemies.filter(e => e.hp > 0 && e.type === "mis" && e.w).map(e => e.w.jp));
      let bossPool = ALL.filter(w => !livingMisWords.has(w.jp));
      if (bossPool.length === 0) bossPool = ALL;
      let word = null;
      let introduced = true;
      const bossHasQuiz = unifiedLabRun?.config.quiz ?? plan.quiz;
      if (bossHasQuiz) {
        const studied = study?.seenWords?.() || [];
        const occupied = new Set(alive.filter(e => e.shield && e.word).map(e => e.word.jp));
        if (studied.length) {
          const alternatives = studied.filter(w => !occupied.has(w.jp));
          word = (alternatives.length ? alternatives : studied).slice(-1)[0];
          // If no distinct studied word exists, replay is assisted.
          if (!alternatives.length && occupied.has(word.jp)) introduced = false;
        } else {
          const alternatives = bossPool.filter(w => !occupied.has(w.jp));
          word = STORE.pick(alternatives.length ? alternatives : bossPool);
          introduced = false;
        }
      }
      const harborBoss = STAGE_ENEMY.bossTheme === "harbor";
      const {trialBoss, story, title:bossTitle} = bossLabIdentity(STAGE.id,waveIndex,harborBoss);
      const isRainPortNormal = isRainPortNormalMode();
      // rain-port Normal：前三王恢復高難度且第三王承接尾王強度；Hard本身完全不變。
      const harborNormalBossHps = [300, 650, 900, 1400];
      const baseBossHp = isRainPortNormal && typeof plan.hp === "number"
        ? (harborNormalBossHps[waveIndex] ?? plan.hp)
        : plan.hp;
      // 敵人設定的 Boss HP 倍率正式接入；目前兩關均為 1，數值不變。
      const bossHp = typeof baseBossHp === "number"
        ? Math.max(1, Math.round(baseBossHp * (STAGE_ENEMY.bossHpScale || 1))) : baseBossHp;
      enemies.push({
        ...position,
        type: "boss",
        officialWaveBoss: true,
        word,
        shield: !!bossHasQuiz,
        ...(unifiedLabRun && !bossHasQuiz ? {quizzed:true} : {}),
        role: plan.role,
        gatekeeper: plan.role === "gate",
        final: plan.role === "final",
        // Harbor footwork and the default portrait remain available for all rain-port bosses.
        umibozu: STAGE.id === "rain-port",
        ...(trialBoss ? {trialBoss} : {}),
        pose: "idle",
        title: bossTitle,
        bossIndex: waveIndex,
        appearedAt: elapsed,
        regenRestored: 0,
        stageId: STAGE.id,
        ...(STAGE.id === "sakura-pass" ? { artStatus: "TEMP_FALLBACK" } : {}),
        bossTheme: STAGE_ENEMY.bossTheme,
        oilReward: isRainPortNormal && waveIndex < 2 ? plan.oil + 10 : plan.oil,
        hp: unifiedLabRun ? Math.max(1,bossHp*unifiedLabRun.config.hp/100)
          : waveIndex === c3aHalfHealthWave ? Math.max(1, Math.floor(bossHp * .5)) : bossHp,
        max: bossHp,
        speed: STAGE.id === "rain-port"
          ? (plan.role === "final" ? 112 : plan.role === "gate" ? 105 : 98)
          : STAGE.id === "sakura-pass" ? (window.SAKURA_BOSS_AI?.walkSpeed(waveIndex) || 130)
          : (plan.role === "gate" ? 70 : plan.role === "final" ? 46 : 58),
        flash: 0,
        wob: 0,
        attackCd: 1.2,
        introduced
      });
      if (unifiedLabRun || oniArmorTrial && plan.role === "final") {
        const boss = enemies.at(-1);
        devBattleLedger = newBattleLedger(boss);
        if (!boss.shield && (unifiedLabRun || harborLabFinal(boss))) {boss.quizzed=true;beginOniDuel(boss);}
      }
      if (plan.role === "final") {
        const spawned = enemies[enemies.length-1];
        if (formalOni && oniVersionFor(spawned) === "v2") {
          preloadC3aMedia("c3a-v2-oni");
          preloadOniImpactCues();
        }
        window.NIGHT_TOWN_BOSS_MOTION?.sync(spawned,elapsed,oniVersionFor(spawned));
        finalBossHintT = 0;
        AUDIO.prepareBossMusic?.();
        if (!spawned.shield) AUDIO.startBossMusic?.();
      }
      if (classroom && waveIndex===1 && STAGE.id==='night-town') {
        const e=enemies.at(-1);
        e.cat8=true;
        e.title='雙燈貓又';
        e.trialBoss={...e.trialBoss,id:'dual-lantern-nekomata',title:e.title};
      }
      if (classroom && STAGE.id==='bamboo-maze' && waveIndex===3) loadBambooSeal();
      if (window.M7?.index) window.M7.roster(enemies.at(-1));
      window.SAKURA_ENCOUNTERS?.roster?.(enemies.at(-1));
      bossSchedule.markSpawned(waveIndex);
      if (autoPlay) autoPlay.bosses.push({ wave: waveIndex + 1, title: bossTitle, final: plan.role === "final", appearedAt: elapsed, defeatedAt: null });
      bossStage = bossSchedule.nextWaveIndex();
      bossT = bossSchedule.nextSpawnRemaining(elapsed);
      const spawnSay = plan.role === "final"
        ? (story?.bossIntro || `${bossTitle}出現！`)
        : `${bossTitle}出現！`;
      pushBossBanner(enemies.at(-1)?.cat8?"雙燈貓又出現！":spawnSay, "#ff8f8f");
      if (hasStage58Audio()) {
        AUDIO.stageEncounterCue?.(STAGE.id, "boss", trialBoss?.audioId ?? trialBoss?.id);
      }
    }
    }

    // Resolve the visible quiz against the nearby Boss, not the first shielded
    // Boss in the entity list (an earlier Boss may still be alive off-screen).
    let bs = quizNear;
    if (!bs) {
      // After a reading barrier expires, answering is still allowed in combat.
      let closest = BOSS_READING_RADIUS;
      for (const e of enemies) {
        if (e.type !== "boss" || !e.shield || e.hp <= 0) continue;
        const d = dist(P, e);
        if (d < closest) { bs = e; closest = d; }
      }
    }
    if (bossQ && (bs?.quiz !== bossQ || job?.reading)) sealQuiz.hide(bossQ);
    if (bs) {
      bs.quiz ??= mkQ(bs);
      bossQ = bs.quiz;
      bossQ.reading = quizNear === bs;
      if (bs.quizClosed && !bossQ.reading) sealQuiz.hide(bossQ,true);
      if (!job?.reading && bossCurseRemaining <= 0 && !perfStressActive) {
        sealQuiz.present(bossQ,bossQ.reading,AUDIO,()=>{
          revealFromBoss(bs.word);
          say(`${bs.word.jp}＝${bs.word.zh}`, bs.x, bs.y - 78, "#9be7ff");
          AUDIO.speak(bs.word.jp);
          study?.seen?.(bs.word);
          bs.wasAssisted = true;
          bs.introduced = true;
          bossQ.introduced = bossQ.wasAssisted = true;
        });
        if (bossQ.mode === "text") revealFromBoss(bs.word);
      }
      bossQ.barrierTimer = bs.barrierTimer;
      bossQ.lock = Math.max(0, bossQ.lock - dt);
    } else {
      bossQ = null;
    }

    if (!safeRead) {
    // 靈玉經驗吸收
    const att = getEffectiveMagnetRadius();
    for (const g of gems) {
      if (g.harborWash) {
        const wash=g.harborWash,step=Math.min(dt,wash.life);
        g.x+=wash.dx*760*step;g.y+=wash.dy*760*step;wash.life-=step;
        if(wash.life<=0){if(autoPlay)autoPlay.gems.expiredXP+=g.v;g.done=true;}
        continue;
      }
      const d = dist(P, g);
      if (d > GEM_DISTANCE) {
        if (autoPlay) autoPlay.gems.expiredXP += g.v;
        g.done = true;
        continue;
      }
      if (d < att && d > 0) {
        const step = Math.min(d, (240 + (att - d) * 3) * dt);
        g.x += (P.x - g.x) * (step / d);
        g.y += (P.y - g.y) * (step / d);
      }
      if (d < 24) {
        xp += g.v;
        if (autoPlay) {
          autoPlay.gems.pickedUp++;
          autoPlay.gems.xp += g.v;
        }
        g.done = true;
        FX.gem(g.x, g.y);
        AUDIO.gem();
      }
    }
    gems = gems.filter(g => !g.done);
    // Read-time suspension must also freeze dropped charms and swap UI.
    updateCharmDrops(dt);
    updateOniOilDrops(dt);
    }
    // Picking up a fourth charm opens a modal. Do not keep running the same
    // combat frame and potentially overwrite that modal with a level-up.
    if (state !== "play") return;

    // Pickup must use the SAME footprint that stops the courier, not the
    // obsolete 96px-wide approximation (rain-port houses reach ±100.5px).
    inter = null;
    if (!job) {
      let nd = 44;
      for (const o of orders) {
        const h = o.from;
        const solid = solids.find(s => s.houseId === h.id);
        // Fallback keeps compatibility with old/stage fixtures without
        // changing the actual collidable rain-port footprint.
        const cx = clamp(P.x, solid?.x0 ?? h.x-48, solid?.x1 ?? h.x+48);
        const cy = clamp(P.y, solid?.y0 ?? h.y-25, solid?.y1 ?? h.y+45);
        const d = Math.hypot(P.x - cx, P.y - cy);
        if (d < nd) { nd = d; inter = o; }
      }
    }

    if (job) {
      job.lock = Math.max(0, job.lock - dt);
      const toDist = dist(P, job.to);

      // Sanctuary burst uses the same center/radius as the blue reading barrier.
      if (deliveryBarrierContains(P, job.to) && !job.sanctuaryTriggered) {
        job.sanctuaryTriggered = true;
        job.sanctuaryT = 2.8;
        AUDIO.sanctuary();
        say("式神結界展開・靜心答題！", job.to.x, job.to.y - 30, "#ffe082");
      }

      if (job.sanctuaryT > 0) {
        job.sanctuaryT -= dt;
        // 保留原本非讀題期間的彈幕清除時機。
        if (!safeRead) {
          for (const eb of enemyBullets) {
            if (dist(job.to, eb) < 240) {
              eb.life = 0;
              burst(eb.x, eb.y, "#ffe082", 4);
            }
          }
        }
      }

      if (job.showMeaningT > 0) {
        job.showMeaningT -= dt;
      }

      let idx = -1;
      if (deliveryPadsReady() && job.lock <= 0 && toDist < 270) {
        const ps = ansPos(job.to);
        let nd = 38;
        ps.slice(0,deliveryPadCount()).forEach((p, i) => {
          if (job.eliminatedIdx === i || job.wrong?.includes(i)) return;
          const d = dist(P, p);
          if (d < nd) { nd = d; idx = i; }
        });
      }
      if (idx !== job.idx) {
        job.idx = idx;
        job.hold = 0;
      } else if (idx >= 0) {
        job.hold += dt;
        if (job.hold >= READ_DWELL) resolve(idx);
      }
    }

    // 鏡頭平滑追蹤
    const targetCamX = P.x - W / 2;
    // The official rain-port camera follows the player.
    // Only explicit loopback art experiments retain the displaced preview.
    const devS2Camera = STAGE.id === "rain-port" &&
      window.DEV_MODE?.isDevMode?.(window.location) === true &&
      /(?:^|[?&])s2artprod=1(?=[&#]|$)/.test(window.location?.search || "");
    const s2Gain = devS2Camera
      ? Math.max(0, Math.min(1, (tiltK() - 0.6) / 0.4)) : 0;
    const camFocusY = P.y + (450 - P.y) * 0.6 * s2Gain;
    const targetCamY = camFocusY - H / (2 * tiltK());
    const curCam = RENDERER.getCam();
    // rain-port：鏡頭 Y 夾在戰鬥帶中心 ± 視野一半
    let clampedCamY = targetCamY;
    if (runBounds && Number.isFinite(runBounds.minY)) {
      const halfViewH = H / (2 * tiltK());
      const minCamY = runBounds.minY - halfViewH;
      const maxCamY = runBounds.maxY - halfViewH;
      clampedCamY = Math.max(minCamY, Math.min(maxCamY, targetCamY));
    }
    const cameraGain = Math.min(1,dt*9);
    let camX = curCam.x+(targetCamX-curCam.x)*cameraGain;
    let camY = curCam.y+(clampedCamY-curCam.y)*cameraGain;
    if (oniR4 && STAGE.id==="night-town") {
      const viewport = window.VIEWPORT;
      const recovery = oniRecoveryBoss();
      const oldZoom = viewport.worldZoom();
      if (recovery) {
        const fit = oniCombat.recoveryFraming(recovery,P,tiltK(),viewport.worldBoundsAtZoom(1));
        viewport.setNightRecoveryZoom(Math.min(fit.zoom,oldZoom+(fit.zoom-oldZoom)*cameraGain));
        const view = worldViewBounds();
        const minX=fit.right-view.right, maxX=fit.left-view.left;
        const minY=fit.bottom-view.bottom, maxY=fit.top-view.top;
        camX=minX<=maxX ? clamp(camX,minX,maxX) : (minX+maxX)/2;
        camY=minY<=maxY ? clamp(camY,minY,maxY) : (minY+maxY)/2;
      } else if (oldZoom<1) {
        viewport.setNightRecoveryZoom(oldZoom>.997 ? 1 : oldZoom+(1-oldZoom)*cameraGain);
      }
    }
    RENDERER.setCam(camX,camY);

    // 融合特效時序推進、命中判定與地面短灼燒傷害
    // 題板／讀題 safeRead 期間與武器、敵人同步凍結，避免合技在答題時繼續扣血。
    for (const fx of fusionEffects) {
      if (safeRead || bossCurseRemaining > 0) break;
      fx.burnAge += dt;
      fx.progress = Math.min(1, fx.burnAge / (fx.life || 0.8));
      const warn = Number(fx.warn) || 0;
      if (fx.burnAge < warn) fx.phase = "warn";
      else if (fx.kind === "fusion_inkblade") fx.phase = fx.progress >= 0.8 ? "fade" : "active";
      else fx.phase = fx.progress >= 0.8 ? "fade" : "active";

      // 地面焦墨短灼燒判定 (短灼燒，同目標 CD，目標上限)
      if (fx.kind === "fusion_inkblade" && fx.burnAge < (fx.burnDuration || 2.5)) {
        fx.tick = (fx.tick ?? 0) - dt;
        if (fx.tick <= 0) {
          fx.tick = 0.5; // 每 0.5 秒結算一次灼燒
          const sDmg = typeof fx.scorchDmg === "number" ? fx.scorchDmg : 9;
          let sHits = 0;
          for (const e of enemies) {
            if (e.hp > 0 && !e.shield && !e.vanish && !e.done && sHits < 4) {
              if (e.fusionBurnUntil && e.fusionBurnUntil > elapsed) continue;
              const d = dist({ x: fx.x, y: fx.y }, e);
              if (d <= (fx.radius || 280) * 0.85) {
                let diff = Math.abs(Math.atan2(e.y - fx.y, e.x - fx.x) - fx.angle);
                while (diff > Math.PI) diff = Math.abs(diff - 2 * Math.PI);
                if (diff <= (fx.spread || 2.0) / 2) {
                  sHits++;
                  e.fusionBurnUntil = elapsed + 0.45;
                  hurt(e, sDmg, false);
                  fusionStats.scorchDmg += sDmg;
                  e.flash = 0.08;
                }
              }
            }
          }
        }
      }

      // 雷狐居合：短預警結束時一次線性結算，每 cast 同敵一次。
      if (fx.kind === "fusion_foxiai" && !fx.triggered && fx.burnAge >= warn) {
        fx.triggered = true;
        const hits = fusionLineTargets(fx.x, fx.y, fx.angle, fx.radius, fx.width || 64, fx.maxTargets || 4);
        const crit = rollCrit({ critChance: fx.critChance, critMult: fx.critMult });
        for (const e of hits) {
          if (!fusionTargetEligible(e) || fx.hitSet.has(e)) continue;
          fx.hitSet.add(e);
          const dmg = fx.damage * crit.mult;
          hurt(e, dmg, crit.isCrit);
          fusionRecordDamage("fusion_foxiai", dmg);
          SKILLFX.play("thunder", "hit", 5, { x: e.x, y: e.y, ang: fx.angle, crit: crit.isCrit });
        }
        if (hits.length) RENDERER.triggerShake(4);
      }

      // 退魔符刃：斬擊瞬傷後，每個符印在自己的短延遲以當前位置引爆。
      if (fx.kind === "fusion_exorcistblade" && Array.isArray(fx.marks)) {
        for (const mark of fx.marks) {
          if (mark.triggered || fx.burnAge < mark.delay) continue;
          mark.triggered = true;
          const primary = mark.target;
          if (!fusionTargetEligible(primary)) continue;
          const crit = rollCrit({ critChance: fx.critChance, critMult: fx.critMult });
          const dmg = mark.damage * crit.mult;
          hurt(primary, dmg, crit.isCrit);
          fusionRecordDamage("fusion_exorcistblade", dmg);
          let extra = 0;
          const maxExtra = Math.max(0, (fx.maxBurstTargets || 3) - 1);
          for (const e of enemies) {
            if (extra >= maxExtra) break;
            if (!fusionTargetEligible(e) || e === primary) continue;
            if (fx.splashHits.has(e) || dist(e, primary) > mark.radius) continue;
            fx.splashHits.add(e);
            const splash = dmg * 0.5;
            hurt(e, splash, false);
            fusionRecordDamage("fusion_exorcistblade", splash);
            extra++;
          }
          SKILLFX.play("boom", "hit", 5, { x: primary.x, y: primary.y, r: mark.radius });
        }
      }

      // 妖火結界：max1 域，固定脈衝次數；首碰擊退尋常妖怪，Boss 不受控。
      if (fx.kind === "fusion_foxfirebarrier") {
        while ((fx.pulseIndex || 0) < (fx.pulses || 0) && fx.burnAge >= (fx.nextPulse || 0)) {
          fx.pulseIndex = (fx.pulseIndex || 0) + 1;
          fx.nextPulse = (fx.nextPulse || 0) + (fx.pulseInterval || 0.35);
          const crit = rollCrit({ critChance: fx.critChance, critMult: fx.critMult });
          const targets = enemies
            .filter(e => fusionTargetEligible(e) && dist(e, fx) <= fx.radius)
            .sort((a, b) => dist(a, fx) - dist(b, fx))
            .slice(0, fx.maxTargets || 6);
          for (const e of targets) {
            const dmg = fx.damage * crit.mult;
            hurt(e, dmg, crit.isCrit);
            fusionRecordDamage("fusion_foxfirebarrier", dmg);
            if (e.type !== "boss" && !fx.knocked.has(e)) {
              fx.knocked.add(e);
              knockback(e, fx.knockback || 70, fx);
            }
          }
          if (targets.length) RENDERER.triggerShake(2);
        }
      }

      // 退魔封陣：固定落點預警後有限多段符爆，不永久控制 Boss。
      if (fx.kind === "fusion_exorcistseal") {
        while ((fx.pulseIndex || 0) < (fx.pulses || 0) && fx.burnAge >= (fx.nextPulse || 0)) {
          fx.pulseIndex = (fx.pulseIndex || 0) + 1;
          fx.nextPulse = (fx.nextPulse || 0) + (fx.pulseInterval || 0.15);
          const crit = rollCrit({ critChance: fx.critChance, critMult: fx.critMult });
          const targets = enemies
            .filter(e => fusionTargetEligible(e) && dist(e, fx) <= fx.radius)
            .sort((a, b) => dist(a, fx) - dist(b, fx))
            .slice(0, fx.maxTargets || 6);
          for (const e of targets) {
            const dmg = fx.damage * crit.mult;
            hurt(e, dmg, crit.isCrit);
            fusionRecordDamage("fusion_exorcistseal", dmg);
          }
          if (targets.length) RENDERER.triggerShake(3);
        }
      }

      // 斬界輪：擴散內外雙環，每環逐敵一次；Boss 只吃傷害，不受控。
      if (fx.kind === "fusion_slashwheel") {
        const t = Math.min(1, (fx.burnAge || 0) / (fx.expandTime || 0.45));
        fx.currentRadius = (fx.radius || 320) * t;
        for (const band of (fx.bands || [])) {
          if (band.fired || fx.currentRadius < band.at) continue;
          band.fired = true;
          const crit = rollCrit({ critChance: fx.critChance, critMult: fx.critMult });
          let hits = 0;
          for (const e of enemies) {
            if (hits >= (band.maxTargets || 5) || !fusionTargetEligible(e) || band.hits.has(e)) continue;
            if (Math.abs(dist({ x: fx.x, y: fx.y }, e) - band.at) > 30) continue;
            band.hits.add(e);
            hits++;
            const dmg = band.damage * crit.mult;
            hurt(e, dmg, crit.isCrit);
            fusionRecordDamage("fusion_slashwheel", dmg);
            SKILLFX.play("katana", "hit", 5, { x: e.x, y: e.y, ang: fx.angle, crit: crit.isCrit });
          }
          if (hits) RENDERER.triggerShake(2);
        }
      }

      // 狐雷天燈：三盞燈籠各自飛向鎖定點，預警後定點落雷；每燈每敵一次。
      if (fx.kind === "fusion_foxthunderlantern" && Array.isArray(fx.lanterns)) {
        for (const ln of fx.lanterns) {
          const tr = Math.min(1, (fx.burnAge || 0) / Math.max(0.001, ln.delay || 0.001));
          ln.x = ln.fromX + (ln.targetX - ln.fromX) * tr;
          ln.y = ln.fromY + (ln.targetY - ln.fromY) * tr;
          if (ln.struck || (fx.burnAge || 0) < ln.delay) continue;
          ln.struck = true;
          ln.struckAt = fx.burnAge;
          if (!fx.audioPlayed) { AUDIO.thunder(5); fx.audioPlayed = true; }
          const crit = rollCrit({ critChance: fx.critChance, critMult: fx.critMult });
          const targets = enemies
            .filter(e => fusionTargetEligible(e) && dist(e, ln) <= (fx.strikeRadius || 64))
            .sort((a, b) => dist(a, ln) - dist(b, ln))
            .slice(0, fx.maxTargets || 3);
          for (let i = 0; i < targets.length; i++) {
            const e = targets[i];
            if (ln.hitSet.has(e)) continue;
            ln.hitSet.add(e);
            const raw = i === 0 ? fx.damage : fx.damage * (fx.splashScale || 0.5);
            const dmg = raw * crit.mult;
            hurt(e, dmg, crit.isCrit);
            fusionRecordDamage("fusion_foxthunderlantern", dmg);
            SKILLFX.play("thunder", "hit", 5, { x: e.x, y: e.y, crit: crit.isCrit });
          }
          RENDERER.triggerShake(2);
        }
      }

      // 炎符祭：火符交錯飛行、依序引爆，每符只留兩次短燼；派生固定上限。
      if (fx.kind === "fusion_flamefestival" && Array.isArray(fx.talismans)) {
        for (const t of fx.talismans) {
          const tr = Math.min(1, (fx.burnAge || 0) / Math.max(0.001, t.delay || 0.001));
          t.x = t.fromX + (t.targetX - t.fromX) * tr;
          t.y = t.fromY + (t.targetY - t.fromY) * tr;
          if (t.exploded || (fx.burnAge || 0) < t.delay) continue;
          t.exploded = true;
          const crit = rollCrit({ critChance: fx.critChance, critMult: fx.critMult });
          const hits = enemies
            .filter(e => fusionTargetEligible(e) && dist(e, t) <= (fx.landRadius || 62))
            .sort((a, b) => dist(a, t) - dist(b, t))
            .slice(0, fx.maxTargets || 3);
          for (const e of hits) {
            if (t.hitSet.has(e)) continue;
            t.hitSet.add(e);
            const dmg = fx.damage * crit.mult;
            hurt(e, dmg, crit.isCrit);
            fusionRecordDamage("fusion_flamefestival", dmg);
            SKILLFX.play("boom", "hit", 5, { x: e.x, y: e.y, r: fx.landRadius });
          }
          if (fx.embers.length < 8) {
            fx.embers.push({
              x: t.x,
              y: t.y,
              ticksLeft: fx.emberTicks || 2,
              nextTick: fx.emberInterval || 0.35,
              hitSet: new Set()
            });
          }
        }
        for (const em of fx.embers) {
          if (em.ticksLeft <= 0) continue;
          em.nextTick -= dt;
          if (em.nextTick > 0) continue;
          em.nextTick = fx.emberInterval || 0.35;
          em.ticksLeft--;
          em.hitSet = new Set();
          const crit = rollCrit({ critChance: fx.critChance, critMult: fx.critMult });
          const hits = enemies
            .filter(e => fusionTargetEligible(e) && dist(e, em) <= (fx.emberRadius || 48))
            .sort((a, b) => dist(a, em) - dist(b, em))
            .slice(0, fx.emberMaxTargets || 2);
          for (const e of hits) {
            if (em.hitSet.has(e)) continue;
            em.hitSet.add(e);
            const dmg = fx.emberDamage * crit.mult;
            hurt(e, dmg, crit.isCrit);
            fusionRecordDamage("fusion_flamefestival", dmg);
          }
          if (hits.length) burst(em.x, em.y, "#ff7043", 4);
        }
      }

      // 雷陣封界：大型陣域每 0.8 秒鎖定最多 3 個威脅，0.6 秒警示後定點落雷。
      if (fx.kind === "fusion_thundercircle") {
        while ((fx.pulseIndex || 0) < (fx.pulses || 0) && (fx.burnAge || 0) >= (fx.nextPulse || 0)) {
          fx.pulseIndex = (fx.pulseIndex || 0) + 1;
          fx.nextPulse = (fx.nextPulse || 0) + (fx.pulseInterval || 0.8);
          const marks = enemies
            .filter(e => fusionTargetEligible(e) && dist(e, fx) <= (fx.radius || 240))
            .sort((a, b) => dist(a, fx) - dist(b, fx))
            .slice(0, 3);
          for (const e of marks) {
            if (fx.strikes.length >= 12) break;
            fx.strikes.push({
              x: e.x,
              y: e.y,
              delay: fx.pulseWarning || 0.6,
              radius: fx.pulseRadius || 90,
              damage: fx.pulseDamage,
              critChance: fx.critChance,
              critMult: fx.critMult,
              triggered: false,
              hitSet: new Set()
            });
          }
        }
        for (const s of fx.strikes) {
          s.delay -= dt;
          if (s.triggered || s.delay > 0) continue;
          s.triggered = true;
          if (!fx.audioPlayed) { AUDIO.thunder(5); fx.audioPlayed = true; }
          const crit = rollCrit({ critChance: s.critChance, critMult: s.critMult });
          let hits = 0;
          for (const e of enemies) {
            if (hits >= 4 || !fusionTargetEligible(e) || s.hitSet.has(e)) continue;
            if (dist(e, s) > (s.radius || 90)) continue;
            s.hitSet.add(e);
            hits++;
            const dmg = s.damage * crit.mult;
            hurt(e, dmg, crit.isCrit);
            fusionRecordDamage("fusion_thundercircle", dmg);
            SKILLFX.play("thunder", "hit", 5, { x: e.x, y: e.y, crit: crit.isCrit });
          }
          if (hits) RENDERER.triggerShake(3);
        }
      }

      // 雷符神罰：單一主範圍爆炸 + 每名真命中敵人一次額外天狐雷（去重、Boss倍率、跨幀去重、真HP）
      // 設計：主爆炸在 fx.firstHitAt 觸發（首個 talisman delay + warnStrike），渲染器依此時間播主圖。
      // hitEvents 記錄每個真命中敵人的世界座標與判定時間，供渲染器在對應時刻畫天狐雷。
      if (fx.kind === "fusion_thundertalisman" && Array.isArray(fx.talismans)) {
        const now = fx.burnAge || 0;
        const firstTalismanDelay = Math.min(...fx.talismans.map(t => t.delay || 0));
        const firstHitAt = firstTalismanDelay + (fx.warnStrike || 0.36); // 首次可能命中時間

        // 初始化 hitEvents 與跨幀去重集合
        if (!fx.hitEvents) fx.hitEvents = [];
        if (!fx.hitEnemyIds) fx.hitEnemyIds = new Set();
        if (!fx.mainExplosionTriggered) fx.mainExplosionTriggered = false;

        // 主爆炸觸發：在 firstHitAt 時刻（只觸發一次）
        if (!fx.mainExplosionTriggered && now >= firstHitAt) {
          fx.mainExplosionTriggered = true;
          fx.firstHitAt = firstHitAt; // 供渲染器讀取

          // 主爆炸中心：施法點（玩家位置），而非符目標平均
          // 符從玩家飛出，主爆炸在施法點產生，覆蓋前方扇形區域
          fx.mainExplosionCenter = { x: fx.x, y: fx.y };

          // 判定主爆炸範圍內的敵人（單次判定，跨幀去重）
          // 半徑放大以覆蓋符飛行扇形區域（符飛行 140-190px）
          const strikeRadius = Math.max(fx.strikeRadius || 70, 200);
          const hits = enemies
            .filter(e => fusionTargetEligible(e) && dist(e, { x: fx.x, y: fx.y }) <= strikeRadius)
            .sort((a, b) => dist(a, { x: fx.x, y: fx.y }) - dist(b, { x: fx.x, y: fx.y }))
            .slice(0, fx.maxTargets || 4);

          const crit = rollCrit({ critChance: fx.critChance, critMult: fx.critMult });
          for (const e of hits) {
            const enemyId = e.id || (e._id = ++fusionEffects._idCounter || 1);
            if (fx.hitEnemyIds.has(enemyId)) continue;
            fx.hitEnemyIds.add(enemyId);

            // 主爆炸傷害
            const dmg = fx.damage * crit.mult;
            hurt(e, dmg, crit.isCrit);
            fusionRecordDamage("fusion_thundertalisman", dmg);
            SKILLFX.play("thunder", "hit", 5, { x: e.x, y: e.y, crit: crit.isCrit });

            // 記錄命中事件：世界座標 + 判定時間（相對 fx 啟動）
            fx.hitEvents.push({
              enemyId,
              x: e.x,
              y: e.y,
              at: now, // 判定時間
              isBoss: e.type === "boss",
              mainDmg: dmg
            });
          }
          if (hits.length) RENDERER.triggerShake(3);
        }

        // 額外天狐雷：對每個 hitEvents 中的敵人，在判定時間點各發一次（跨幀去重已由 hitEnemyIds 保證）
        if (fx.thunderTickDamage && fx.hitEvents.length > 0) {
          for (const evt of fx.hitEvents) {
            // 只在判定幀附近處理一次（避免重複扣血）
            if (evt.processed) continue;
            if (now >= evt.at && now < evt.at + 0.05) { // 50ms 窗口
              evt.processed = true;
              const e = enemies.find(en => (en.id || en._id) === evt.enemyId);
              if (!e || e.hp <= 0) continue;

              const bossScale = e.type === "boss" ? (fx.thunderTickBossScale ?? 0.5) : 1.0;
              const thunderCrit = rollCrit({ critChance: fx.critChance, critMult: fx.critMult });
              const tickDmg = fx.thunderTickDamage * bossScale * thunderCrit.mult;
              hurt(e, tickDmg, thunderCrit.isCrit);
              fusionRecordDamage("fusion_thundertalisman", tickDmg);
              SKILLFX.play("thunder", "hit", 5, { x: e.x, y: e.y, crit: thunderCrit.isCrit });

              // 補充事件資訊供渲染器
              evt.thunderDmg = tickDmg;
              evt.thunderAt = now;
            }
          }
        }

        // 更新 talisman 位置動畫（視覺用，不參與判定）
        for (const t of fx.talismans) {
          const tr = Math.min(1, now / Math.max(0.001, t.delay || 0.001));
          t.x = t.fromX + (t.targetX - t.fromX) * tr;
          t.y = t.fromY + (t.targetY - t.fromY) * tr;
        }
      }
    }
    fusionEffects = fusionEffects.filter(fx => {
      const ttl = fx.kind === "fusion_inkblade" ? (fx.burnDuration || 2.5) : (fx.life || 0.8);
      return fx.burnAge < ttl;
    });
    // 保留 _idCounter 供敵人去重使用（filter 會建立新陣列）
    if (!fusionEffects._idCounter) fusionEffects._idCounter = 0;

    // 融合繪馬地面互動檢查
    if (fusionToken && window.FUSION && typeof window.FUSION.getState === "function") {
      const fState = window.FUSION.getState();
      if (fState.state === "ground" && dist(P, fusionToken) <= 48) {
        window.FUSION.pickupTalisman();
        openFusionPanel();
      }
    }

    if (!safeRead && state === "play" && !expansionLabRound?.review && !perfStressActive && xp >= xpNeed()) offerUp();
  }

  let rainLoad = 1;
  const rainCycle=window.GAME_WEATHER.createRainCycle();
  let weatherClock=0;
  function drawStageWeather(t, world, legacyFog = true) {
    return window.GAME_WEATHER.drawStageWeather(t, {
      ctx, STAGE_VISUAL, STAGE, rainLoad: portPerf?.config.hold ? perfRainLoad : rainLoad, W, H,
      liveMotion, viewBounds, getRipple: () => window.PORT_ART?.ripple,
      rainStrength: STAGE.id==="rain-port"?rainCycle.snapshot().strength:undefined,
      rain: STAGE.id !== "rain-port" || portPerf?.config.rain !== false, world,
      rainBatch: STAGE.id === "rain-port" && portPerf?.config.rainBatch === true, legacyFog
    });
  }

  // ---------- 繪圖主循環 ----------
  function liveMotion() {
    return RENDERER.allowsMotion?.() === false ? 0 : 1;
  }

  // 跟隨角色的貨物圖示（世界座標，需在已平移的 ctx 內呼叫）。
  function drawCargo(movement) {
    if (!job) return;
    if (hiddenParcel()) {
      const facing = Math.abs(movement.x) > 0.05 ? Math.sign(movement.x) : (P.faceX || 1);
      listening.drawCrate(ctx, P.x - 44 * facing, P.y - 70, 42);
      return;
    }
    ctx.save();
    const cyPos = cargo.y + Math.sin(elapsed * 5) * 3 * liveMotion();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    // Cargo must be recognizable while running: double the actual art size
    // (42 -> 84), not its hit area or delivery collision radius.
    // A small soft backing separates narrow silhouettes like pencils from dirt.
    const artCargo = job.word.cue === "art";
    const cargoSize = artCargo ? 84 : (job.word.cue === "text" ? 48 : 70);
    if (artCargo) {
      ctx.save();
      const aura = ctx.createRadialGradient(cargo.x,cyPos,8,cargo.x,cyPos,53);
      aura.addColorStop(0,"rgba(255,247,213,.48)");
      aura.addColorStop(.68,"rgba(255,237,195,.20)");
      aura.addColorStop(1,"rgba(255,237,195,0)");
      ctx.fillStyle=aura;ctx.beginPath();ctx.arc(cargo.x,cyPos,53,0,Math.PI*2);ctx.fill();
      ctx.restore();
    }
    ctx.save();
    ctx.shadowColor="rgba(24,20,15,.88)";
    ctx.shadowBlur=8;
    UI.drawWordCue(ctx, job.word, cargo.x, cyPos + 1, cargoSize);
    ctx.restore();
    ctx.restore();
  }

  function drawShiomeWave(h) {
    if (!h || !Number.isFinite(h.x) || !Number.isFinite(h.y)) return;
    const portSeparated = STAGE.id === "rain-port" && isBatchCCandidate();
    ctx.save();
    ctx.globalAlpha = h.phase === "telegraph" ? (portSeparated ? 0.52 : 0.35) : (portSeparated ? 0.92 : 0.7);
    const len = h.phase === "telegraph" ? 18 : 36;
    const x2 = h.x + Math.cos(h.angle) * len, y2 = h.y + Math.sin(h.angle) * len;
    if (portSeparated) {
      ctx.lineCap = "round";
      ctx.strokeStyle = "rgba(12, 18, 32, 0.85)";
      ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = h.phase === "telegraph" ? "rgba(255, 198, 120, 0.78)" : "rgba(255, 138, 108, 0.96)";
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.lineTo(x2, y2); ctx.stroke();
    } else {
      ctx.strokeStyle = "rgba(186, 230, 240, 0.9)";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.lineTo(x2, y2); ctx.stroke();
    }
    ctx.restore();
  }

  const isRouteLabHazard = h => h.kind === "bambooCut" || h.kind === "bambooShoots" || isStageLabRasterHazard(h);
  const isStageLabRasterHazard = h => h.kind === "kyotoCrossing" || h.kind === "snowTemple" || h.kind === "lateStage";
  const isBambooGroundHazard = h => h.kind === "bambooCut" ||
    (h.kind === "bambooShoots" && h.phase === "telegraph");
  function paintC3aStamp(image, x, y, radius, opacity, inner = 0) {
    if (!image?.naturalWidth || !(radius > 0) || !(opacity > 0)) return;
    ctx.save();
    ctx.globalAlpha *= opacity;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    if (inner > 0) {
      ctx.moveTo(x + inner, y);
      ctx.arc(x, y, inner, 0, Math.PI * 2, true);
    }
    ctx.clip();
    ctx.drawImage(image, x - radius, y - radius, radius * 2, radius * 2);
    ctx.restore();
  }
  function paintHarborDive(h,owner){
    const {x,y,puddleRadius,puddleRadiusY,radius,radiusY}=h;
    const img=window.BOSS_HAZARD_ART_IMG?.rainVortex||window.BOSS_HAZARD_ART_IMG?.tide;
    // M6-03-R2: the warning ring marks the locked hit ellipse during warn
    // only. Burst uses the eruption painter below, whose ground ellipse is
    // the same [radius, radiusY], so Canvas and HD-2D (same painter) agree.
    if(h.phase==="warn"&&harborWarnRing?.naturalWidth){
      ctx.drawImage(harborWarnRing,x-radius,y-radiusY,radius*2,radiusY*2);
    }else if(h.phase==="warn")h.artFallback="warning-ring";
    // Real body frames already include the water base/puddle. Preserve the
    // gameplay warning ring and burst effect, but never draw a second puddle.
    if(!window.HARBOR_BOSS_MOTION?.frame(owner,elapsed)){
      if(!img?.naturalWidth)h.artFallback="vortex-raster";
      else {
        const sy=Math.floor(img.naturalHeight*.55);
        ctx.save();
        ctx.beginPath();ctx.ellipse(x,y,puddleRadius,puddleRadiusY,0,0,Math.PI*2);ctx.clip();
        ctx.drawImage(img,0,sy,img.naturalWidth,img.naturalHeight-sy,
          x-puddleRadius,y-puddleRadiusY,puddleRadius*2,puddleRadiusY*2);
        ctx.restore();
      }
    }
    if(h.phase==="burst"){
      // Presentation only (hit is a single check at h.hitAt in stepDive):
      // surge to full column by hitAt, hold, then subside in the last .35s.
      const burst=h.burst||1.5, hitAt=Number.isFinite(h.hitAt)?h.hitAt:Math.min(burst,.4);
      const t=h.t||0;
      const fallProgress = t<=hitAt ? .2+.7*Math.min(1,hitAt?t/hitAt:1)
        : t<=burst-.35 ? .9 : Math.max(.2,.9-.7*Math.min(1,(t-(burst-.35))/.35));
      RENDERER.drawBossHazard(ctx,{kind:"rainVortex",phase:"active",t,duration:burst,x,y,
        vortexes:[{x,y,r:radius*.65,groundEllipse:[radius,radiusY],fallProgress}]},0);
    }
  }
  function harborWavePicture(h){
    const chase=h.kind==="harborChase",fadeTime=chase?.8:.5;
    if(h.phase!=="active"&&!(h.phase==="recovery"&&h.t<fadeTime))return;
    const front=h.front+(chase&&h.phase==="recovery"?h.speed*h.t:0);
    const angle={right:0,left:Math.PI,down:Math.PI/2,up:-Math.PI/2}[h.direction];
    const [a,b]=window.HARBOR_TSUNAMI.axes(h.direction,h);
    const sign=h.direction==="left"||h.direction==="down"?-1:1;
    const cam=RENDERER.getCam(),v=worldViewBounds(),wave=window.HARBOR_TSUNAMI;
    const corners=[[v.left,v.top],[v.right,v.top],[v.left,v.bottom],[v.right,v.bottom]]
      .map(([x,y])=>wave.axes(h.direction,{x:cam.x+x,y:cam.y+y}));
    const low=Math.min(h.low,...corners.map(p=>p[1]-180)),high=Math.max(h.high,...corners.map(p=>p[1]+180));
    const lateral=[(low-b)*sign,(high-b)*sign].sort((x,y)=>x-y);
    // Camera can move after the cast. Overscan both lateral edges and the
    // entire already-swept body; keep the damaging front in world space.
    const body=Math.max(1500,v.width*1.6,v.height*1.6,front-Math.min(...corners.map(p=>p[0]))+200);
    const along0=front-body,along1=front;
    const strip=h.direction==="right"?{x0:along0,x1:along1,y0:low,y1:high}:
      h.direction==="left"?{x0:-along1,x1:-along0,y0:low,y1:high}:
      h.direction==="down"?{x0:low,x1:high,y0:along0,y1:along1}:
      {x0:low,x1:high,y0:-along1,y1:-along0};
    const fade=h.phase==="recovery"?Math.max(0,1-h.t/fadeTime):1;
    const img=harborTsunamiArt?.naturalWidth?harborTsunamiArt:window.BOSS_HAZARD_ART_IMG?.tide;
    return {strip,cuts:wave.shadowRects(h),img,fade,angle,front:front-a-body,side:lateral[0],body,span:lateral[1]-lateral[0]};
  }

  function paintHarborWaveImage(c,h,p){
    const {img,angle,front,side,body,span,strip}=p;
    if(img?.naturalWidth){
      c.save();c.translate(h.x,h.y);c.rotate(angle);
      if(img===harborTsunamiArt){
        const animAge=h.phase==="active"?h.t:(h.to-h.from)/h.speed+h.t;
        if(!drawHarborLoop(animAge,front,side,body,span,c))c.drawImage(img,front,side,body,span);
      }
      else {
        const sw=Math.floor(img.naturalWidth*.43);
        c.drawImage(img,0,0,sw,img.naturalHeight,front,side,body,span);
      }
      c.restore();
    }else{
      c.fillStyle="rgba(27,104,153,.52)";
      c.fillRect(strip.x0,strip.y0,strip.x1-strip.x0,strip.y1-strip.y0);
    }
  }

  function harborTidePicture(h){
    const angle=h.angle||0,cos=Math.cos(angle),sin=Math.sin(angle);
    const cam=RENDERER.getCam(),v=worldViewBounds();
    const vals=[[v.left,v.top],[v.right,v.top],[v.left,v.bottom],[v.right,v.bottom]]
      .map(([x,y])=>-sin*(cam.x+x-h.x)+cos*(cam.y+y-h.y));
    const low=Math.min(...vals)-180,high=Math.max(...vals)+180;
    const safe=h.safeOffset||0,half=(h.safeWidth||130)/2;
    const {front,alpha:fade,age}=window.HARBOR_TSUNAMI.tidePresentation(h);
    const strip={x0:front-780,x1:front,y0:low,y1:high};
    return {angle,fade,age,strip,cuts:[{x0:strip.x0-48,x1:strip.x1+48,y0:safe-half,y1:safe+half}]};
  }
  // Submit cropped atlas UVs rather than continually uploading a full-screen
  // Canvas raster. Each crop keeps the same source and safety-edge opacity.
  function publishHarborWave(spatial,h,picture){
    if(!harborLoopReady())return false;
    let p;
    if(usesHarborTideArt(h))p=harborTidePicture(h);
    else if(picture&&picture.img===harborTsunamiArt){
      const {angle,front,side,body,span,fade,cuts}=picture;
      const cos=Math.cos(angle),sin=Math.sin(angle);
      const toLocal=r=>{
        const points=[[r.x0,r.y0],[r.x1,r.y0],[r.x0,r.y1],[r.x1,r.y1]]
          .map(([x,y])=>[cos*(x-h.x)+sin*(y-h.y),-sin*(x-h.x)+cos*(y-h.y)]);
        return {x0:Math.min(...points.map(v=>v[0])),x1:Math.max(...points.map(v=>v[0])),
          y0:Math.min(...points.map(v=>v[1])),y1:Math.max(...points.map(v=>v[1]))};
      };
      p={angle,fade,age:h.phase==="active"?h.t:(h.to-h.from)/h.speed+h.t,
        strip:{x0:front,x1:front+body,y0:side,y1:side+span},cuts:cuts.map(toLocal)};
    }else return false;
    if(p.fade<=0)return true;
    const {strip}=p,w=strip.x1-strip.x0,height=strip.y1-strip.y0;
    if(!(w>0&&height>0))return false;
    const bands=window.HARBOR_TSUNAMI.cropBands(strip,p.cuts);
    if(!bands)return false;
    const frame=Math.floor(Math.max(0,p.age)*8)%8,fx=(frame%2)*768,fy=Math.floor(frame/2)*512;
    spatial.drawImages('port-wave',spatial.Pass.warning,0,c=>{
      c.translate(h.x,h.y);c.rotate(p.angle);
      for(const b of bands){
        c.globalAlpha=p.fade*b.alpha;
        c.drawImage(harborWaveLoop,fx+(b.x0-strip.x0)*768/w,fy+(b.y0-strip.y0)*512/height,
          (b.x1-b.x0)*768/w,(b.y1-b.y0)*512/height,
          b.x0,b.y0,b.x1-b.x0,b.y1-b.y0);
      }
    },h.kind);
    return true;
  }
  function drawBossHazard(h, owner, pass, wavePicture, groundWarning = false) {
    if(h?.r4) return;
    if (!h || !Number.isFinite(h.x) || !Number.isFinite(h.y)) return;
    // Boss mechanics lab candidates paint their DEV diagnostic zones through
    // the shared renderer (snow-lion keeps the shipped snowTemple raster).
    if (bossMechanicsGate && !h.tengu && window.BOSS_MECHANICS?.isCandidateHazard(h) &&
        window.BOSS_MECHANICS.inferKey(h) !== "snowLion" &&
        RENDERER?.drawBossMechanicsHazard?.(ctx, h, elapsed, pass)) return;
    if(h.kind==="harborDive"){paintHarborDive(h,owner);return;}
    if(h.kind==="harborTsunami"||h.kind==="harborChase"){
      const picture=wavePicture||harborWavePicture(h);
      if(!picture)return;
      ctx.save();ctx.globalAlpha*=picture.fade;
      paintHarborCutEdges(picture.strip,picture.cuts,()=>paintHarborWaveImage(ctx,h,picture));
      ctx.restore();
      return;
    }
    // Safe-lane tide shares the continuous new crest in every rain-port wave.
    // Its original warning and safeWidth/hitbox are untouched.
    if(usesHarborTideArt(h)){
      const {angle,fade,age,strip,cuts}=harborTidePicture(h);
      if(fade<=0)return;
      const img=harborLoopReady()?null:getHarborTideBody();
      if(!harborLoopReady()&&!img)return;
      const w=strip.x1-strip.x0,height=strip.y1-strip.y0;
      ctx.save();ctx.translate(h.x,h.y);ctx.rotate(angle);ctx.globalAlpha*=fade;
      paintHarborCutEdges(strip,cuts,()=>{
        if(!drawHarborLoop(age,strip.x0,strip.y0,w,height))
          ctx.drawImage(img,strip.x0,strip.y0,w,height);
      });
      ctx.restore();return;
    }
    const c3aId = c3aAttackMedia(h, owner);
    const warning = h.phase === "telegraph" || h.phase === "air";
    const c3aImage = c3aId && c3aImages.get(`${c3aId}:${warning ? "warning" : "impact"}`);
    if (h.kind === "oniDown" || h.kind === "oniExhausted" || h.kind === "oniAdvance") return;
    if (h.kind === "oniBreach") {
      if (!h.wall) return;
      const role = warning ? "warning" : "impact";
      const stamp = c3aImages.get(`c3a-v2-oni:${role}`);
      if (warning && h.dangerous) {
        paintC3aStamp(stamp,h.x,h.y,h.r,.72);
        ctx.save();
        ctx.fillStyle = "rgba(147,36,26,.26)";
        ctx.strokeStyle = "#ffd58c";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(h.x,h.y,h.r,0,Math.PI*2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (!warning && h.t < .48) {
        paintC3aStamp(stamp,h.x,h.y,h.r,1-h.t/.48);
      }
      return;
    }
    if (h.kind === "oniBasic") {
      if (h.phase === "recovery" || !c3aImage?.naturalWidth) return;
      const {reach,halfAngle} = h.move;
      const arcWidth = 2*reach*Math.sin(halfAngle);
      ctx.save();
      ctx.translate(h.x,h.y);
      ctx.rotate(h.angle);
      ctx.beginPath();
      ctx.moveTo(0,0);
      ctx.arc(0,0,reach,-halfAngle,halfAngle);
      ctx.closePath();
      ctx.clip();
      ctx.globalAlpha *= warning ? .58+.32*h.t/h.duration : .85;
      ctx.drawImage(c3aImage,0,-arcWidth/2,reach,arcWidth);
      ctx.restore();
      return;
    }
    if (h.kind === "c3aSignature") {
      const move = h.moves[h.index].type;
      if (h.oni && move === "body-rush") {
        // M6-02-R2: ground warning only after the 0.20s prep; its progress
        // spans the warning portion alone. Canvas and HD-2D both paint here.
        const prep = h.rushPrep || 0;
        if (warning && h.dash && h.t >= prep)
          RENDERER.drawNightTownRushWarning(ctx,h.dash,Math.min(1,(h.t-prep)/Math.max(.001,h.duration-prep)));
        return;
      }
      const leap = move === "oni-leap";
      const spin = move === "oni-spin";
      if (leap || spin) {
        const spot = leap ? h.marks[0] : h.shapes[0];
        if (leap && h.phase === "recovery") return;
        if (h.phase !== "recovery" || h.t < .32) {
          ctx.save();
          ctx.globalAlpha *= h.phase === "recovery" ? 1 - h.t/.32 : 1;
          ctx.fillStyle = warning ? "rgba(149,33,32,.23)" : "rgba(122,37,35,.07)";
          ctx.strokeStyle = warning ? "#ffe1a3" : "rgba(233,141,100,.64)";
          ctx.lineWidth = warning ? 4 : 1.5;
          ctx.beginPath();
          ctx.arc(spot.x,spot.y,spot.r,0,2*Math.PI);
          ctx.fill();
          ctx.stroke();
          if (leap && warning) {
            paintC3aStamp(c3aImage,spot.x,spot.y,spot.r,.81);
            ctx.setLineDash([9,10]);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(h.source.x,h.source.y);
            ctx.lineTo(spot.x,spot.y);
            ctx.stroke();
          }
          ctx.restore();
        }
        return;
      }
      if (move === "pound" && h.phase !== "telegraph" && window.NIGHT_TOWN_BOSS_MOTION?.pose(owner,elapsed)) {
        const lock = h.marks[0];
        RENDERER.drawBossHazard(ctx,{kind:"slam",x:lock.x,y:lock.y,r:lock.r,phase:h.phase,t:h.t,duration:h.duration},elapsed,owner);
      }
      const feint = move === "feint";
      const floating = move === "ghost-lantern";
      const roots = move === "roots";
      const fissure = move === "cracks";
      const progress = h.t / h.duration;
      const fade = h.phase === "recovery" ? Math.max(0, .55 - progress) : 1;
      ctx.save();
      ctx.globalAlpha *= fade;
      if (fissure && h.phase === "active") {
        for (const lane of h.lanes) {
          ctx.lineCap = "round";
          ctx.lineWidth = 5;
          ctx.strokeStyle = "rgba(29,15,14,.74)";
          ctx.beginPath();
          ctx.moveTo(lane.x, lane.y);
          ctx.lineTo(lane.endX, lane.endY);
          ctx.stroke();
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = "rgba(252,177,93,.54)";
          ctx.stroke();
        }
      }
      if (warning || (move === "oni-final-slash" && h.phase === "active")) {
        for (const lane of [...h.lanes, ...h.trails]) {
          ctx.save();
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(lane.x, lane.y);
          ctx.lineTo(lane.endX, lane.endY);
          ctx.strokeStyle = roots ? "rgba(41,15,49,.79)" : "rgba(40,19,21,.72)";
          ctx.lineWidth = lane.r * 2 + 4;
          ctx.stroke();
          ctx.strokeStyle = roots ? "rgba(187,59,129,.46)" : "rgba(184,69,35,.50)";
          ctx.lineWidth = lane.r * 2;
          ctx.stroke();
          ctx.strokeStyle = roots ? "#ffbce8" : "#ffdf9d";
          ctx.lineWidth = 3.5;
          ctx.setLineDash([11, 9]);
          ctx.stroke();
          if (roots && c3aImage?.naturalWidth) {
            ctx.translate(lane.x, lane.y);
            ctx.rotate(lane.angle);
            const length = Math.hypot(lane.endX - lane.x, lane.endY - lane.y);
            ctx.drawImage(c3aImage, 0, -lane.r * 2, length, lane.r * 4);
          }
          ctx.restore();
          const x = (lane.x + lane.endX) / 2, y = (lane.y + lane.endY) / 2;
          if (!roots) paintC3aStamp(c3aImage, x, y, lane.r * 1.25, .92);
        }
      }
      for (const spot of [...h.shapes, ...h.marks]) {
        const pending = warning || spot.active === false;
        if (h.phase === "recovery" && spot.active === false) continue;
        const art = pending ? c3aImages.get(`${c3aId}:warning`) : c3aImage;
        ctx.save();
        ctx.beginPath();
        ctx.arc(spot.x, spot.y, spot.r, 0, 2 * Math.PI);
        if (fissure && !pending) {
          ctx.lineWidth = 7;
          ctx.strokeStyle = "#341b1d";
          ctx.stroke();
        }
        ctx.lineWidth = pending || fissure ? 3 : 2;
        ctx.strokeStyle = pending ? feint ? "#ffe7ad" : "#ffd384" : "#fff1c2";
        ctx.fillStyle = pending ? "rgba(185,63,64,.32)" : "rgba(239,100,50,.35)";
        if (feint) ctx.setLineDash([8, 10]);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        if (floating && art?.naturalWidth) {
          upright(spot.x, spot.y, () => {
            const lift = Math.sin(h.t * 6 + spot.angle) * 4;
            ctx.drawImage(art, spot.x - 35, spot.y - 83 + lift, 70, 70);
          });
        } else {
          paintC3aStamp(art, spot.x, spot.y, spot.r * (fissure && !pending ? 1.46 : 1.12), pending ? .83 : 1);
        }
      }
      if (roots && warning) {
        // Roots can overlap. The labels identify their actual eruption order.
        h.marks.forEach((mark, index) => upright(mark.x, mark.y, () => {
          ctx.save();
          ctx.font = UI.readableFont(18, "900");
          ctx.textAlign = "center";
          ctx.lineWidth = 4;
          ctx.strokeStyle = "#32152d";
          ctx.fillStyle = "#fff0dc";
          ctx.strokeText(String(index + 1), mark.x, mark.y + 5);
          ctx.fillText(String(index + 1), mark.x, mark.y + 5);
          ctx.restore();
        }));
      }
      ctx.restore();
      return;
    }
    if (h.kind === "bambooCharge" && (c3aId || (window.M7_BOAR?.kit === "C" && owner?.trialBoss?.id === "bamboo-boar"))) {
      if (!c3aId && window.M7_BOAR?.paintBoarCharge) { window.M7_BOAR.paintBoarCharge(ctx, h, owner, warning, pass); return; }
      const radius = h.r + 18;
      if (warning) {
        ctx.save();
        ctx.translate(h.x, h.y);
        ctx.rotate(h.angle);
        ctx.lineCap = "round";
        ctx.lineWidth = radius * 2;
        ctx.strokeStyle = "rgba(225,173,88,.25)";
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(h.length, 0);
        ctx.stroke();
        if (c3aImage?.naturalWidth) ctx.drawImage(c3aImage, 0, -radius, h.length, radius * 2);
        ctx.restore();
      } else if (h.phase === "active") {
        paintC3aStamp(c3aImage, owner.x, owner.y, radius, .87);
      }
      return;
    }
    if (isRouteLabHazard(h)) {
      if (isStageLabRasterHazard(h)) {
        const candidateImage = (warning || h.phase === "active" || h.phase === "recovery") && c3aImage?.naturalWidth ? c3aImage : null;
        const lane = h.lanes[h.index];
        if (candidateImage && lane?.round && !lane.zones?.length) {
          const opacity = h.phase === "recovery" ? Math.min(.96, h.remaining * .52) : .96;
          if (pass === "ground") paintC3aStamp(candidateImage, lane.x, lane.y, lane.rx, opacity, lane.inner);
          return;
        }
        const image = candidateImage || stageLabArtFor(STAGE.id)?.hazardImage(owner, h.phase, h);
        if (image) {
          if (pass === "ground") RENDERER.drawStageLabHazard?.(h, image);
          return;
        }
      }
      if (c3aBossVersion === "v2" && c3aImage?.naturalWidth && (h.kind === "bambooCut" || h.kind === "bambooShoots")) {
        if (h.kind === "bambooCut" && pass !== "ground") return;
        for (const zone of h.zones || []) {
          ctx.save();
          if (h.phase === "recovery") ctx.globalAlpha *= Math.min(.55, h.remaining * .55);
          ctx.drawImage(c3aImage, zone.x - zone.rx, zone.y - zone.ry, zone.rx * 2, zone.ry * 2);
          if (warning) {
            ctx.lineWidth = 2;
            ctx.strokeStyle = "#ffde95";
            if (h.kind === "bambooCut") ctx.strokeRect(zone.x - zone.rx, zone.y - zone.ry, zone.rx * 2, zone.ry * 2);
            else {
              ctx.beginPath();
              ctx.arc(zone.x, zone.y, zone.rx, 0, Math.PI * 2);
              ctx.stroke();
            }
          }
          ctx.restore();
        }
        return;
      }
      if (h.phase === "recovery" && !(h.kind === "bambooCut" && pass === "ground")) return;
      if (h.springAim) {
        if (pass !== "ground") {
          const {root, armed} = h.springAim;
          const pulse = armed ? .78 + .22 * Math.sin(elapsed * 12) : .5 + .15 * Math.sin(elapsed * 8);
          ctx.save();
          const ring = window.BAMBOO_ART?.image?.("bambooShoots:warning");
          if (ring) {
            ctx.globalAlpha *= pulse;
            ctx.drawImage(ring, 8, 8, ring.naturalWidth - 16, ring.naturalHeight - 16, root.x - 26, root.y - 26, 52, 52);
            ctx.globalAlpha /= pulse;
          }
          ctx.lineWidth = 2;
          ctx.strokeStyle = armed ? "#ffe9a0" : "#ffdb99";
          ctx.beginPath(); ctx.arc(root.x, root.y, 18, 0, Math.PI * 2); ctx.stroke();
          ctx.restore();
        }
        return;
      }
      if (h.kind === "bambooCut" && h.zones?.[0]?.springLane && window.BAMBOO_ART?.paintHazard) {
        const lane = h.zones[0].springLane;
        ctx.save();
        ctx.translate((lane.a.x + lane.b.x) / 2, (lane.a.y + lane.b.y) / 2);
        ctx.rotate(Math.atan2(lane.b.y - lane.a.y, lane.b.x - lane.a.x));
        const painted = window.BAMBOO_ART.paintHazard(ctx,
          { ...h, zones: [{ x: 0, y: 0, rx: Math.hypot(lane.b.x - lane.a.x, lane.b.y - lane.a.y) / 2 + lane.r, ry: lane.r }] }, pass);
        ctx.restore();
        if (painted) return;
      }
      if (STAGE.id === "bamboo-maze" && window.BAMBOO_ART?.paintHazard(ctx, h, pass)) return;
      // Stage-lab raster telegraphs with no loaded image still get their
      // fallback outline here, in the ground pass below every actor; the
      // active-phase fallback remains the after-actor pass only.
      if (pass === "ground" && !(isStageLabRasterHazard(h) && h.phase === "telegraph")) return;
      ctx.save();
      ctx.lineJoin = "round";
      const activeLane = isStageLabRasterHazard(h) ? h.lanes[h.index] : null;
      const zones = isStageLabRasterHazard(h)
        ? (Array.isArray(activeLane?.zones) && activeLane.zones.length ? activeLane.zones : (activeLane ? [activeLane] : []))
        : h.zones;
      for (const zone of zones) {
        ctx.beginPath();
        if (zone.springLane) {
          const lane = zone.springLane, ang = Math.atan2(lane.b.y - lane.a.y, lane.b.x - lane.a.x);
          ctx.arc(lane.b.x, lane.b.y, lane.r, ang - Math.PI / 2, ang + Math.PI / 2);
          ctx.arc(lane.a.x, lane.a.y, lane.r, ang + Math.PI / 2, ang + Math.PI * 1.5);
          ctx.closePath();
        }
        else if (h.kind === "bambooShoots" || zone.round) ctx.arc(zone.x, zone.y, zone.rx, 0, Math.PI * 2);
        else ctx.rect(zone.x - zone.rx, zone.y - zone.ry, zone.rx * 2, zone.ry * 2);
        if (zone.inner) {
          ctx.moveTo(zone.x + zone.inner, zone.y);
          ctx.arc(zone.x, zone.y, zone.inner, 0, Math.PI * 2);
        }
        ctx.lineWidth = 6;
        ctx.strokeStyle = "#26231f";
        ctx.stroke();
        ctx.lineWidth = 2;
        ctx.strokeStyle = h.phase === "telegraph" ? "#ffdb99" : "#ff816d";
        ctx.stroke();
      }
      ctx.restore();
      return;
    }
    const portDraw = RENDERER && RENDERER.drawBossHazard;
    if (typeof portDraw === "function" && portDraw(ctx, h, elapsed, owner, pass, groundWarning) === true) {
      if (c3aId && h.kind === "sakuraBloom") {
        for (const mark of h.marks || []) {
          if (warning && pass !== "impact" || !warning && pass === "impact" && mark.visibleActive)
            paintC3aStamp(c3aImage, mark.x, mark.y, h.r + 18, warning ? .68 : .84);
        }
        return;
      }
      const fade = h.phase === "recovery" ? Math.max(0, 1 - h.t / .22) : 1;
      if (c3aImage && STAGE.id === "rain-port" && c3aBossVersion === "v2") {
        if (h.kind === "rainVortex") {
          for (const spot of h.vortexes || []) {
            if (warning || spot.fallProgress > 0 && spot.fallProgress < 1)
              paintC3aStamp(c3aImage, spot.x, spot.y, spot.hitRadius ?? spot.r + 16, .90 * fade);
          }
        } else if (h.kind === "tide") {
          const distance = warning ? 0 : h.progress;
          const angle = h.angle;
          if (Number.isFinite(distance))
            for (const side of [-1, 1]) {
              const lateral = h.safeOffset + side * (h.safeWidth * .5 + 60);
              paintC3aStamp(c3aImage, h.x + Math.cos(angle) * distance - Math.sin(angle) * lateral,
                h.y + Math.sin(angle) * distance + Math.cos(angle) * lateral, 64, .9 * fade);
            }
        } else paintC3aStamp(c3aImage, h.x, h.y, (h.r || 68) * .62, .85 * fade);
      } else if (c3aImage) {
        const zone = h.kind === "rainVortex" ? h.vortexes?.[0] : h;
        if (zone) paintC3aStamp(c3aImage, zone.x, zone.y, zone.hitRadius ?? zone.r, (warning ? .88 : .9) * fade);
      }
      return;
    }

    // 專屬水系圖片尚在下載／暫時失敗時也只用潮流色備援，不可再冒出玩家狐火。
    const harborWaterBoss = typeof STAGE !== "undefined" && STAGE?.id === "rain-port";
    ctx.save();
    ctx.globalAlpha = h.phase === "recovery" ? 0.28 : 0.72;
    if (h.kind === "slam") {
      const r = h.r || 150;
      ctx.fillStyle = harborWaterBoss ? "rgba(30,119,179,0.22)" : "rgba(255,65,35,0.18)";
      ctx.strokeStyle = harborWaterBoss ? "#9be7ff" : "#ffbd72";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(h.x, h.y, r, 0, 6.283); ctx.fill(); ctx.stroke();
    } else if (h.kind === "charge") {
      const ang = h.angle || 0;
      const len = Number.isFinite(h.length) ? h.length : 620 * 0.65;
      ctx.strokeStyle = harborWaterBoss ? "rgba(45,158,214,0.55)" : "rgba(255,120,50,0.45)";
      ctx.lineWidth = (h.r || 52) * 2;
      ctx.lineCap = "butt";
      ctx.beginPath();
      ctx.moveTo(h.x, h.y);
      ctx.lineTo(h.x + Math.cos(ang) * len, h.y + Math.sin(ang) * len);
      ctx.stroke();
    } else if (h.kind === "ring") {
      const gap = h.gapAngle || 0;
      const half = (h.gapWidth || Math.PI / 2) / 2;
      ctx.strokeStyle = "rgba(255,80,40,0.85)";
      ctx.lineWidth = 28;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r || 80, gap + half, gap + Math.PI * 2 - half);
      ctx.stroke();
      if (STAGE.id === "sakura-pass" && h.phase === "telegraph") {
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(h.x, h.y, 400, gap + half, gap + Math.PI * 2 - half);
        ctx.stroke();
      }
    } else if (h.kind === "tidalFan") {
      // Safety-only outline when the approved water artwork is unavailable.
      const start = Number.isFinite(h.startAngle) ? h.startAngle : (h.angle || 0) - Math.PI / 3;
      const end = Number.isFinite(h.endAngle) ? h.endAngle : (h.angle || 0) + Math.PI / 3;
      const reach = (h.r || 225) + 30;
      ctx.fillStyle = "rgba(35,119,178,0.16)";
      ctx.strokeStyle = "#a7edff";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(h.x, h.y);
      ctx.arc(h.x, h.y, reach, start, end);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (h.kind === "rainVortex") {
      // Preserve actual collision boundaries while the raster columns load.
      for (const v of h.vortexes || []) {
        if (!Number.isFinite(v.x) || !Number.isFinite(v.y)) continue;
        if (h.phase === "recovery") continue;
        ctx.fillStyle = "rgba(35,119,178,0.16)";
        ctx.strokeStyle = "#a7edff";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(v.x, v.y, (v.r || 32) + 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else if (h.kind === "tide") {
      const ang = h.angle || 0;
      const cos = Math.cos(ang), sin = Math.sin(ang);
      const off = h.safeOffset || 0;
      const lane = h.safeWidth || 130;
      const sx = h.x - sin * off, sy = h.y + cos * off;
      ctx.strokeStyle = "rgba(150,230,255,0.55)";
      ctx.lineWidth = lane;
      ctx.lineCap = "butt";
      ctx.beginPath();
      ctx.moveTo(sx - cos * 300, sy - sin * 300);
      ctx.lineTo(sx + cos * 300, sy + sin * 300);
      ctx.stroke();
      const prog = Number.isFinite(h.progress) ? h.progress : -280;
      const wx = h.x + cos * prog, wy = h.y + sin * prog;
      const gap = lane / 2;
      ctx.strokeStyle = h.phase === "telegraph" ? "rgba(80,150,200,0.4)" : "rgba(30,110,170,0.75)";
      ctx.lineWidth = 120;
      ctx.beginPath();
      // Collision spans the entire lateral band; keep the fallback hazard visible across the viewport.
      const lateralReach = Math.max(2400, Math.hypot(W, H) * 4);
      ctx.moveTo(wx - sin * (off - lateralReach), wy + cos * (off - lateralReach));
      ctx.lineTo(wx - sin * (off - gap), wy + cos * (off - gap));
      ctx.moveTo(wx - sin * (off + gap), wy + cos * (off + gap));
      ctx.lineTo(wx - sin * (off + lateralReach), wy + cos * (off + lateralReach));
      ctx.stroke();
    }
    if (STAGE.id === "sakura-pass" && h.phase === "telegraph") {
      ctx.textAlign = "center";
      ctx.font = UI.readableFont(15, "900");
      ctx.fillStyle = "#ffe4d4";
      ctx.fillText(window.DEV_MODE?.isDevMode?.(location) ? "危險範圍・特效待審" : "危險範圍", h.x, h.y - 24);
    }
    ctx.restore();
  }

  let frameShakeOffset = {x:0,y:0};
  // 配送答題專用結界：固定在送達地面圈，不是「淨化靈陣」的戰鬥技能。
  // 在世界地面層渲染，光霧隨 animElapsed 持續噴湧；妖怪/角色與選項仍在上方。
  let sanctuaryMistSprite = null;
  function getSanctuaryMistSprite() {
    if (sanctuaryMistSprite) return sanctuaryMistSprite;
    if (typeof document === "undefined" || !document.createElement) return null;
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d");
    if (!g) return null;
    const mist = g.createRadialGradient(64, 64, 3, 64, 64, 64);
    mist.addColorStop(0, "rgba(178,247,255,1)");
    mist.addColorStop(.42, "rgba(80,193,247,0.6)");
    mist.addColorStop(1, "rgba(49,145,223,0)");
    g.fillStyle = mist;
    g.fillRect(0, 0, 128, 128);
    sanctuaryMistSprite = c;
    return c;
  }
  let sanctuaryRaySprite = null, sanctuarySparkSprite = null;
  function getSanctuaryRaySprite() {
    if (sanctuaryRaySprite) return sanctuaryRaySprite;
    if (typeof document === "undefined" || !document.createElement) return null;
    const c = document.createElement("canvas");
    c.width = 32; c.height = 128;
    const g = c.getContext("2d");
    if (!g) return null;
    const ray = g.createLinearGradient(16, 0, 16, 128);
    ray.addColorStop(0, "rgba(186,245,255,0)");
    ray.addColorStop(.65, "rgba(112,221,255,0.18)");
    ray.addColorStop(1, "rgba(205,250,255,0.40)");
    g.strokeStyle = ray; g.lineWidth = 6; g.lineCap = "round";
    g.beginPath(); g.moveTo(16, 124); g.quadraticCurveTo(22, 52, 16, 6); g.stroke();
    sanctuaryRaySprite = c;
    return c;
  }
  function getSanctuarySparkSprite() {
    if (sanctuarySparkSprite) return sanctuarySparkSprite;
    if (typeof document === "undefined" || !document.createElement) return null;
    const c = document.createElement("canvas");
    c.width = c.height = 8;
    const g = c.getContext("2d");
    if (!g) return null;
    g.fillStyle = "rgb(145,240,255)";
    g.beginPath(); g.arc(4, 4, 3.2, 0, 6.283); g.fill();
    sanctuarySparkSprite = c;
    return c;
  }
  const deliveryMoteBoxes = Array.from({length:128}, () => ({dx:0,dy:0,dw:0,dh:0}));
  const deliveryMistOpt = {pass:1, kind:"delivery-mist", blend:null, alpha:1, billboard:true};
  const deliveryRayOpt = {pass:1, kind:"delivery-ray", blend:null, alpha:1, billboard:true};
  const deliverySparkOpt = {pass:1, kind:"delivery-spark", blend:null, alpha:1, billboard:true};
  let deliveryMoteBoxCount = 0;
  function deliveryMoteBox(dx, dy, dw, dh) {
    const box = deliveryMoteBoxes[deliveryMoteBoxCount++];
    box.dx = dx; box.dy = dy; box.dw = dw; box.dh = dh;
    return box;
  }
  function deliveryBarrierMode() {
    const mode = portPerf?.config?.deliveryBarrier;
    return mode === "original" || mode === "off" ? mode : "layered";
  }
  // M5-37-R2/R3 perf-only stress loads. Active only while the diagnostics
  // panel selects a stressLoad preset (perf=1 / v07 lab); formal play never
  // enters these helpers. Enemies and the boss use the same spawn/boss
  // paths as natural waves, the player follows a fixed waypoint route
  // through the real keys/move() input, and skills run through the real
  // weapon updates. Selecting a preset before entering a stage only
  // records intent: skills, enemies, gems and route are initialized on
  // the first play tick of each run (perfRun change), so pre-run and
  // in-run activation converge. While active, natural wave/boss spawns
  // and quiz/level-up/death interruptions are suppressed for the lab
  // session only; clearing removes tagged enemies/patrol keys and
  // restores the saved WL.
  const PERF_STRESS_PRESETS = {
    early:{enemies:6, tier:1, skills:{katana:1, barrier:1}},
    mid:{enemies:14, tier:2, skills:{katana:3, barrier:2, thunder:2, fire:1}},
    late:{enemies:22, tier:3, skills:{katana:5, barrier:5, thunder:3, fire:3, needle:2}},
    extreme:{enemies:32, tier:4, skills:{katana:5, barrier:5, thunder:5, fire:5, needle:5, boom:3, ink_trail:2}},
    overrun:{enemies:80, tier:4, boss:true, skills:{katana:5, barrier:5, thunder:5, fire:5, needle:5, boom:3, ink_trail:2}},
    boss:{enemies:8, tier:2, boss:true, skills:{katana:5, barrier:3, thunder:3, needle:3, fire:2}}
  };
  function clearPerfPatrolKeys() {
    if (!perfPatrolOn) return;
    for (const a of ["l","r","u","d"]) keys.delete(a);
    perfPatrolOn = false;
  }
  function clearPerfStress() {
    enemies = enemies.filter(e => !e.perfStress);
    clearPerfPatrolKeys();
    if (perfStressSavedWL) { Object.assign(WL, perfStressSavedWL); buildRevision++; perfStressSavedWL = null; }
    perfStressActive = null;
    perfStressReady = false;
    perfStressRoute = null;
    perfStressInitSpawns = 0;
    perfStressTopUpCount = 0;
  }
  function refreshPerfGemFixture() {
    const count = portPerf?.config.gems;
    perfGemFixture = count == null ? null : Array.from({length:count}, (_,i) => {
      const a = i * 2.39996323, r = 13.5 * Math.sqrt(i);
      return {x:P.x+Math.cos(a)*r, y:P.y+Math.sin(a)*r*.6, v:i%11===0 ? 3 : 1};
    });
  }
  function applyPerfStressSkills(preset) {
    if (portPerf?.config.skillSet === "katana1") {
      for (const id of Object.keys(WL)) WL[id] = 0;
      WL.katana = 1;
    } else {
      for (const [id,rank] of Object.entries(preset.skills)) WL[id] = rank;
    }
    buildRevision++;
  }
  function pickPerfStressRoute() {
    // Fixed rectangle route, shrunk until every waypoint is in open
    // ground so the patrol cannot wedge against a solid all phase.
    for (const s of [1,.65,.4]) {
      const pts = [
        {x:P.x+190*s, y:P.y}, {x:P.x+190*s, y:P.y+140*s},
        {x:P.x-190*s, y:P.y+140*s}, {x:P.x-190*s, y:P.y-140*s}
      ];
      if (pts.every(pt => !blocked(pt.x, pt.y, 26))) return pts;
    }
    return [{x:P.x, y:P.y}];
  }
  function initPerfStress(preset, name) {
    if (state !== "play") return;
    // A first-run prompt pauses combat, but its game state is still "play".
    // Dismiss only for this fixture; do not mark the lesson seen or skipped.
    tutorial = null;
    applyPerfStressSkills(preset);
    enemies = enemies.filter(e => e.perfStress || e.type === "boss");
    perfSkillCasts = Object.create(null);
    perfSkillFxEvents = Object.create(null);
    perfStressRoute = pickPerfStressRoute();
    perfStressRouteIdx = 0;
    perfStressInitSpawns = 0;
    perfStressTopUpCount = 0;
    refreshPerfGemFixture();
    topUpPerfStress(preset, true);
    if (preset.boss) spawnPerfStressBoss();
    // M5-69F DEV: apply elapsedStart only after initial fixture spawn so
    // starting enemies/Boss remain identical to elapsed=0 without polluting
    // initial combat state or triggering extra Boss/natural spawns/upgrades.
    if (perfStressRunId !== perfRun && Number.isFinite(portPerf?.config.elapsedStart) && portPerf.config.elapsedStart > 0) {
      elapsed = portPerf.config.elapsedStart;
      bossT = bossSchedule.nextSpawnRemaining(elapsed);
    }
    perfStressReady = true;
    perfStressRunId = perfRun;
    perfStressActive = name;
  }
  function topUpPerfStress(preset, isInitial = false) {
    const alive = enemies.filter(e => e.perfStress && e.type !== "boss" && e.hp > 0).length;
    let spawned = 0;
    for (let i = alive; i < preset.enemies; i++) {
      const pos = spawnPosition(170+(i%5)*45, (i*2.39996)%6.283, 26);
      if (!pos) break;
      const e = addSpawnEnemy(preset.tier, pos, false);
      // Lab chase floor: patrol speed far exceeds natural mob speed, so
      // without it tagged enemies never reach melee/projectile range and
      // the Lv1-katana baseline would never cast. Lab session only.
      if (e) { e.perfStress = true; e.hp = e.max = 99999; e.speed = Math.max(e.speed || 0, 165); spawned++; }
    }
    if (spawned > 0) {
      if (isInitial) perfStressInitSpawns += spawned;
      else perfStressTopUpCount += spawned;
    }
  }
  function spawnPerfStressBoss() {
    if (enemies.some(e => e.perfStress && e.type === "boss" && e.hp > 0)) return;
    const waveIndex = 1;
    const plan = bossBlueprint(waveIndex);
    const harbor = STAGE_ENEMY.bossTheme === "harbor";
    const {trialBoss, title} = bossLabIdentity(STAGE.id, waveIndex, harbor);
    const pos = spawnPosition(300, -0.6, 52) || {x:P.x+300, y:P.y};
    const hp = typeof plan.hp === "number" ? plan.hp : 1400;
    enemies.push({...pos, type:"boss", officialWaveBoss:true, word:ALL.length ? ALL[0] : null,
      shield:false, quizzed:true, role:plan.role, gatekeeper:plan.role === "gate", final:plan.role === "final",
      umibozu:STAGE.id === "rain-port", ...(trialBoss ? {trialBoss} : {}), pose:"idle", title,
      bossIndex:waveIndex, appearedAt:elapsed, stageId:STAGE.id, bossTheme:STAGE_ENEMY.bossTheme,
      oilReward:plan.oil || 0, hp, max:hp, speed:STAGE.id === "rain-port" ? 105 : 64,
      flash:0, wob:0, attackCd:1.2, introduced:true, perfStress:true});
  }
  function applyPerfStress(config) {
    const name = config?.stressLoad;
    const preset = name ? PERF_STRESS_PRESETS[name] : null;
    if (!preset) { if (perfStressActive) clearPerfStress(); return; }
    if (perfStressActive === name) {
      // Re-assert after run starts reset WL/enemies (pre-run selection,
      // skillSet switches, isolation reconfigures).
      if (state === "play") initPerfStress(preset, name);
      return;
    }
    clearPerfStress();
    if (!perfStressSavedWL) perfStressSavedWL = {...WL};
    perfStressActive = name; perfStressReady = false; perfStressRunId = -1;
    perfStressTickT = 0; perfStressTopUpAt = -1; perfStressRoute = null;
    if (state === "play") initPerfStress(preset, name);
  }
  function tickPerfStress(wallDt) {
    if (!perfStressActive || state !== "play") { clearPerfPatrolKeys(); return; }
    const preset = PERF_STRESS_PRESETS[perfStressActive];
    if (!perfStressReady || perfStressRunId !== perfRun) initPerfStress(preset, perfStressActive);
    oil = Math.max(oil, maxOil*.75);
    if (gems.length > 600) gems.length = 600;
    perfStressTickT += wallDt;
    if (perfStressRoute?.length) {
      let target = perfStressRoute[perfStressRouteIdx % perfStressRoute.length];
      if (Math.hypot(target.x-P.x, target.y-P.y) < 28) {
        perfStressRouteIdx = (perfStressRouteIdx+1) % perfStressRoute.length;
        target = perfStressRoute[perfStressRouteIdx];
      }
      const dx = target.x-P.x, dy = target.y-P.y;
      const wanted = [];
      if (Math.abs(dx) >= Math.abs(dy)) { if (dx > 4) wanted.push("r"); else if (dx < -4) wanted.push("l"); }
      else if (dy > 4) wanted.push("d"); else if (dy < -4) wanted.push("u");
      for (const a of ["l","r","u","d"]) { if (wanted.includes(a)) keys.add(a); else keys.delete(a); }
      perfPatrolOn = true;
    }
    if (perfStressTickT-perfStressTopUpAt > 1) {
      perfStressTopUpAt = perfStressTickT;
      topUpPerfStress(preset, false);
      if (preset.boss) {
        spawnPerfStressBoss();
        for (const e of enemies) if (e.perfStress && e.type === "boss" && e.hp > 0) e.hp = Math.max(e.hp, e.max*.5);
      }
    }
  }
  function tickPerfDeliveryBarrier(dt) {
    const cfg = portPerf?.config;
    if (!cfg || cfg.deliveryReading !== true || state !== "play") return;
    if (!perfBarrierJob) perfBarrierJob = {to:{x:0,y:0}, reading:true, barrierTimer:8};
    perfBarrierJob.to.x = P.x;
    perfBarrierJob.to.y = P.y - 70;
    perfBarrierJob.reading = true;
    if (perfBarrierFreeze != null) {
      perfBarrierJob.barrierTimer = perfBarrierFreeze;
      return;
    }
    if (cfg.hold) animElapsed += dt;
    perfBarrierJob.barrierTimer -= dt;
    if (perfBarrierJob.barrierTimer < 1) perfBarrierJob.barrierTimer = 8;
  }
  function deliveryBarrierSubject() {
    if (portPerf?.config.deliveryReading === true && state === "play" && perfBarrierJob && dist(P, perfBarrierJob.to) < 330)
      return perfBarrierJob;
    if (job?.reading && job.barrierTimer != null && job.to && dist(P, job.to) < 330) return job;
    return null;
  }
  function drawDeliveryBarrierRing(target, deliveryJob, timerFraction) {
    const barrierR = 245, barrierY = deliveryJob.to.y + 70, barrierRy = 165 / tiltK();
    const startA = -Math.PI / 2 + Math.PI * 2 * (1 - timerFraction);
    const endA = -Math.PI / 2 + Math.PI * 2;
    target.save();
    target.globalCompositeOperation = "lighter";
    target.strokeStyle = "rgba(54, 153, 219, 0.48)";
    target.lineWidth = 22;
    target.beginPath(); target.ellipse(deliveryJob.to.x, barrierY, barrierR, barrierRy, 0, startA, endA); target.stroke();
    target.strokeStyle = "rgba(121, 232, 255, 0.94)";
    target.lineWidth = 10;
    target.beginPath(); target.ellipse(deliveryJob.to.x, barrierY, barrierR, barrierRy, 0, startA, endA); target.stroke();
    target.strokeStyle = "rgba(232, 254, 255, 0.92)";
    target.lineWidth = 2.5;
    target.beginPath(); target.ellipse(deliveryJob.to.x, barrierY, barrierR, barrierRy, 0, startA, endA); target.stroke();
    target.restore();
  }
  function drawDeliveryBarrierLabel(target, deliveryJob, secs) {
    const barrierY = deliveryJob.to.y + 70;
    target.save();
    target.textAlign = "center";
    target.font = "600 17px 'Kaisei Decol', 'Noto Serif JP', serif";
    target.strokeStyle = "#112d3a";
    target.lineWidth = 3.5;
    target.strokeText(`結界  ${secs}秒`, deliveryJob.to.x, barrierY - 120);
    target.fillStyle = "#b4f3ff";
    target.fillText(`結界  ${secs}秒`, deliveryJob.to.x, barrierY - 120);
    target.restore();
  }
  function paintDeliveryMotes(spatial, pass, deliveryJob, timerFraction) {
    const mist = getSanctuaryMistSprite(), ray = getSanctuaryRaySprite(), spark = getSanctuarySparkSprite();
    if (!mist || !ray || !spark) return false;
    const k = tiltK();
    const centerX = deliveryJob.to.x, centerY = deliveryJob.to.y + 70, depth = deliveryJob.to.y;
    const motionScale = liveMotion() ? 1 : 0;
    const glow = 0.78 + Math.max(0, Math.min(1, timerFraction)) * 0.22;
    const n = motionScale ? 30 : 22;
    const t = animElapsed;
    const decal = pass?.decal;
    deliveryMistOpt.pass = deliveryRayOpt.pass = deliverySparkOpt.pass = decal;
    for (let i = 0; i < n; i++) {
      const a = i * Math.PI * 2 / n;
      const ringPos = ((a + Math.PI / 2) % (Math.PI * 2)) / (Math.PI * 2);
      if (ringPos < 1 - timerFraction) continue;
      const px = centerX + Math.cos(a) * 240;
      const py = centerY + Math.sin(a) * 161 / k;
      const phase = (t * 0.33 + i * 0.37) % 1;
      const drift = motionScale ? Math.sin(t * 2.1 + i * 1.6) * (8 + phase * 11) : 0;
      const rise = motionScale ? phase * 82 : 28;
      const width = 32 + i % 5 * 5;
      const opacity = glow * (motionScale ? Math.sin(Math.PI * phase) * 0.24 + 0.12 : 0.22);
      const sy = 1.85 + i % 3 * 0.23;
      const dw = width * 2, dh = dw * sy;
      deliveryMistOpt.alpha = opacity;
      spatial.sprite(null, px + drift, py, depth, mist, deliveryMoteBox(-dw / 2, -(rise + 35) - dh / 2, dw, dh), deliveryMistOpt);
      if (i % 3 === 0) {
        const up = motionScale ? 66 + phase * 54 : 76;
        deliveryRayOpt.alpha = glow;
        spatial.sprite(null, px + Math.cos(i) * 6, py, depth, ray, deliveryMoteBox(-9, -up, 18, up), deliveryRayOpt);
      }
    }
    for (let pi = 0; pi < 72 && deliveryMoteBoxCount < 128; pi++) {
      const pAngle = (pi / 72) * 6.283;
      const ringPos = (((pAngle + Math.PI / 2) % 6.283) + 6.283) % 6.283 / 6.283;
      if (ringPos < 1 - timerFraction) continue;
      const age = (t * 0.6 + pi * 0.618) % 1;
      const alpha = Math.sin(age * Math.PI) * (0.55 + 0.45 * Math.sin(t * 9 + pi * 1.7)) * 0.85;
      if (alpha < 0.02) continue;
      const px = centerX + Math.cos(pAngle) * 245;
      const py = centerY + Math.sin(pAngle) * 165 / k;
      const drift = Math.sin(pi * 2.1 + age * 4) * age * 16;
      const rise = age * (42 + pi % 5 * 9);
      const r = 1.5 + pi % 3 * 0.55;
      deliverySparkOpt.alpha = alpha;
      spatial.sprite(null, px + drift, py, depth, spark, deliveryMoteBox(-r, -rise - r, r * 2, r * 2), deliverySparkOpt);
    }
    return true;
  }
  function paintOriginalDeliveryBarrier(spatial, pass, job, local) {
    local("delivery-floor",pass?.decal,job,job.to.x,job.to.y,job.to.y,
      [-320,70-410/tiltK(),640,670/tiltK()],()=>{ // Include the full upright mist rise and feathering above the ring.
      const timerFraction = Math.max(0, Math.min(1, job.barrierTimer / 10.0));
      const barrierR = 245, barrierY = job.to.y + 70, barrierRy = 165 / tiltK();
      ctx.save();
      drawDeliverySanctuaryMist(job, timerFraction);
      for (let pi = 0; pi < 72; pi++) {
        const pAngle = (pi / 72) * 6.283;
        const ringPos = (((pAngle + Math.PI / 2) % 6.283) + 6.283) % 6.283 / 6.283;
        if (ringPos < 1 - timerFraction) continue;
        const age = (animElapsed * 0.6 + pi * 0.618) % 1;
        const px = job.to.x + Math.cos(pAngle) * barrierR;
        const py = barrierY + Math.sin(pAngle) * barrierRy;
        upright(px, py, () => {
          const drift = Math.sin(pi * 2.1 + age * 4) * age * 16;
          const rise = age * (42 + pi % 5 * 9);
          const blink = 0.55 + 0.45 * Math.sin(animElapsed * 9 + pi * 1.7);
          ctx.fillStyle = `rgba(145,240,255,${Math.sin(age * Math.PI) * blink * 0.85})`;
          ctx.beginPath();ctx.arc(px + drift, py - rise, 1.5 + pi % 3 * 0.55, 0, 6.283);ctx.fill();
        });
      }
      ctx.globalCompositeOperation = "lighter";
      const startA = -Math.PI / 2 + Math.PI * 2 * (1 - timerFraction);
      const endA = -Math.PI / 2 + Math.PI * 2;
      ctx.strokeStyle = "rgba(54, 153, 219, 0.48)";
      ctx.lineWidth = 22;
      ctx.beginPath();ctx.ellipse(job.to.x, barrierY, barrierR, barrierRy, 0, startA, endA);ctx.stroke();
      ctx.strokeStyle = "rgba(121, 232, 255, 0.94)";
      ctx.lineWidth = 10;
      ctx.beginPath();ctx.ellipse(job.to.x, barrierY, barrierR, barrierRy, 0, startA, endA);ctx.stroke();
      ctx.strokeStyle = "rgba(232, 254, 255, 0.92)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();ctx.ellipse(job.to.x, barrierY, barrierR, barrierRy, 0, startA, endA);ctx.stroke();
      ctx.globalCompositeOperation = "source-over";
      const secs = Math.ceil(job.barrierTimer);
      ctx.textAlign = "center";
      ctx.font = "600 17px 'Kaisei Decol', 'Noto Serif JP', serif";
      ctx.strokeStyle = "#112d3a";
      ctx.lineWidth = 3.5;
      ctx.strokeText(`結界  ${secs}秒`, job.to.x, barrierY - 120);
      ctx.fillStyle = "#b4f3ff";
      ctx.fillText(`結界  ${secs}秒`, job.to.x, barrierY - 120);
      ctx.restore();
    },null,null,[job.barrierTimer,animElapsed,tiltK(),liveMotion()].join(":"));
  }
  function paintLayeredDeliveryBarrier(spatial, pass, deliveryJob, local) {
    const timerFraction = Math.max(0, Math.min(1, deliveryJob.barrierTimer / 10));
    deliveryMoteBoxCount = 0;
    if (!paintDeliveryMotes(spatial, pass, deliveryJob, timerFraction)) {
      paintOriginalDeliveryBarrier(spatial, pass, deliveryJob, local);
      return;
    }
    const k = tiltK(), pad = 16, barrierR = 245, barrierRy = 165 / k;
    const left = -(barrierR + pad), top = 70 - barrierRy - pad;
    const ringKey = "ring:" + Math.round(k * 1000);
    local("delivery-ring", pass?.decal, deliveryJob, deliveryJob.to.x, deliveryJob.to.y, deliveryJob.to.y,
      [left, top, (barrierR + pad) * 2, (barrierRy + pad) * 2], () => drawDeliveryBarrierRing(ctx, deliveryJob, 1),
      timerFraction, null, ringKey);
    const secs = Math.ceil(deliveryJob.barrierTimer);
    local("delivery-label", pass?.decal, deliveryJob, deliveryJob.to.x, deliveryJob.to.y, deliveryJob.to.y,
      [-78, -78, 156, 44], () => drawDeliveryBarrierLabel(ctx, deliveryJob, secs),
      null, null, secs + ":" + ringKey);
  }
  function paintDeliveryReadingBarrier(spatial, pass, deliveryJob, local) {
    const mode = deliveryBarrierMode();
    if (mode === "off") return;
    if (mode === "layered") paintLayeredDeliveryBarrier(spatial, pass, deliveryJob, local);
    else paintOriginalDeliveryBarrier(spatial, pass, deliveryJob, local);
  }
  function drawDeliverySanctuaryMist(deliveryJob, timerFraction) {
    const k = tiltK();
    const centerX = deliveryJob.to.x, centerY = deliveryJob.to.y + 70;
    const motionScale = liveMotion() ? 1 : 0;
    const glow = 0.78 + Math.max(0, Math.min(1, timerFraction)) * 0.22;
    const n = motionScale ? 30 : 22;
    const t = animElapsed;
    const mistSprite = typeof getSanctuaryMistSprite === "function" ? getSanctuaryMistSprite() : null;
    for (let i = 0; i < n; i++) {
      const a = i * Math.PI * 2 / n;
      // 與倒數環相同的上方起點／順時針熄滅方向。
      const ringPos = ((a + Math.PI / 2) % (Math.PI * 2)) / (Math.PI * 2);
      if (ringPos < 1 - timerFraction) continue;
      const px = centerX + Math.cos(a) * 240;
      const py = centerY + Math.sin(a) * 161 / k;
      const phase = (t * 0.33 + i * 0.37) % 1;
      const drift = motionScale ? Math.sin(t * 2.1 + i * 1.6) * (8 + phase * 11) : 0;
      const rise = motionScale ? phase * 82 : 28;
      const width = 32 + i % 5 * 5;
      const opacity = glow * (motionScale ? Math.sin(Math.PI * phase) * 0.24 + 0.12 : 0.22);
      upright(px,py,()=>{
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        // 羽化煙體而非硬邊三角柱：每股薄霧上下舒展，頂端自然消散。
        const sy = 1.85 + i % 3 * 0.23;
        if (mistSprite) {
          ctx.globalAlpha *= opacity;
          const dw = width * 2, dh = width * 2 * sy;
          ctx.drawImage(mistSprite, px + drift - width, py - rise - 35 - dh / 2, dw, dh);
        } else {
          ctx.translate(px + drift, py - rise - 35);
          ctx.scale(1, sy);
          const mist = ctx.createRadialGradient(0,0,2,0,0,width);
          mist.addColorStop(0, `rgba(178,247,255,${opacity})`);
          mist.addColorStop(.42, `rgba(80,193,247,${opacity * 0.6})`);
          mist.addColorStop(1, "rgba(49,145,223,0)");
          ctx.fillStyle = mist;
          ctx.beginPath();ctx.arc(0,0,width,0,6.283);ctx.fill();
        }
        ctx.restore();
      });
      // 每隔數道霧柱附一縷光絲，向上噴出的速度感比原本亮點明顯。
      if(i % 3 === 0) upright(px,py,()=>{
        const up = (motionScale ? 66 + phase * 54 : 76);
        ctx.save();ctx.globalCompositeOperation = "lighter";
        const ray = ctx.createLinearGradient(px,py-up,px,py);
        ray.addColorStop(0,"rgba(186,245,255,0)");
        ray.addColorStop(.65,`rgba(112,221,255,${glow*.18})`);
        ray.addColorStop(1,`rgba(205,250,255,${glow*.40})`);
        ctx.strokeStyle=ray;ctx.lineWidth=4 + i % 3;
        ctx.beginPath();ctx.moveTo(px,py);
        ctx.quadraticCurveTo(px + Math.sin(t*2+i)*13,py-up*.6,px + Math.cos(i)*12,py-up);ctx.stroke();
        ctx.restore();
      });
    }
  }

  function beginFx(name) {
    portPerf.pass(name);
    perfEffectStart = perfApi.clock();
  }
  function endFx() {
    portPerf.time("effects",perfApi.clock()-perfEffectStart);
    portPerf.pass("world");
  }
  const renderActors = [];
  function drawWorld(spatial) {
    const cp=criticalPath?.current;
    if (cp) cp.collectStart=perfApi.clock();
    const stageLabArt = stageLabArtFor(STAGE.id);
    const cam = RENDERER.getCam();
    const shakeOffset = frameShakeOffset;
    const afterVictory = state === "victory" || state === "roam";
    const holdDawn = elapsed >= DAWN && !afterVictory && state !== "won" && state !== "lost";
    const dawnBlend = afterVictory ? victoryDawn() : 0;
    const visualElapsed = holdDawn
      ? DAWN * 0.92
      : afterVictory
        ? DAWN * (0.92 + 0.08 * dawnBlend)
        : elapsed;
    // Visual dawn time freezes in the victory sequence; weather time does not.
    const rainVisualTime=STAGE.id==="rain-port"?weatherClock:visualElapsed;
    const sakuraStage = STAGE.id === "sakura-pass";
    const guardianMotion = sakuraStage && state === "play" && !surgeWarningT && RENDERER.allowsMotion()
      ? window.SAKURA_GUARDIAN_MOTION : null;
    const princessMotion = guardianMotion && sakuraPrincessTrial ? window.SAKURA_PRINCESS_MOTION : null;
    const tenguMotion = guardianMotion && sakuraTenguTrial ? window.SAKURA_TENGU_MOTION : null;
    const experiment = STAGE.id === "rain-port" ? portPerf?.config : null;
    const sanctuary = experiment?.rank ? perfSkillFixture?.sanctuary : sacredSanctuary;
    const softSanctuaryCenter = STAGE.id === "night-town" && isBatchBCandidate();
    const crowded = enemies.length >= 24;
    const rain = experiment?.rain !== false;
    const drawSanctuaryCanopy = () => {
      if (sanctuary?.life > 0 && experiment?.array !== false && experiment?.accents !== false) {
        if (portPerf) beginFx("sanctuaryCanopy");
        if(window.YOKAI_SANCTUARY_ARC?.paintLayers) {
          spatial.drawImages("sanctuary-canopy",crowded?pass.warning:pass.air,crowded?0:sanctuary.y,target=>
            VIEWPORT.upright(target,sanctuary.x,sanctuary.y,()=>
              window.YOKAI_SANCTUARY_ARC.paintLayers(target,sanctuary,visualElapsed)),sanctuary.level===5 ? "jade5" : null);
        } else centered("sanctuary-canopy",crowded?pass?.warning:pass?.air,sanctuary,sanctuary.x,sanctuary.y,
          sanctuary.r*1.8+100,()=>upright(sanctuary.x, sanctuary.y, () =>
          window.YOKAI_SANCTUARY_ARC?.draw(ctx, sanctuary, visualElapsed, tiltK())));
        if (portPerf) endFx();
      }
    };

    ctx.save();
    tiltWorld(cam,shakeOffset);
    const view = worldViewBounds();
    const portDrawBounds = STAGE.id === "rain-port" ? window.VIEWPORT?.drawBounds?.(cam,shakeOffset,{},2) : null;
    const roofCull = window.VIEWPORT?.drawBounds?.(cam, shakeOffset, { left: 140, right: 140, top: 280, bottom: 90 }, 12);
    const nearView = (x, y, margin = 220) =>
      x >= cam.x + view.left - margin && x <= cam.x + view.right + margin &&
      y >= cam.y + view.top - margin && y <= cam.y + view.bottom + margin;
    const expansionEffects = expansionSkills?.visuals(P);
    const pass = spatial.Pass;
    const portPads=STAGE.id==='rain-port' ? RENDERER.portAnswerPads?.(activeChunks) : null;
    const readingPads=STAGE.id!=='night-town' && job && deliveryPadsReady() && dist(P,job.to)<330 ? ansPos(job.to).slice(0,deliveryPadCount()) : null;
    if (fusionEffects.length) {
      spatial.unsupported("world pass pending: fusion");
      ctx.restore();
      return;
    }
    const local = (name,layer,owner,x,y,depth,rect,paint,phase,cacheKey,contentRevision,rasterPlan,attrTag) => {
      spatial.paint(name,layer,owner,x,y,depth,rect,target=>{
        const previous=ctx;
        ctx=target;
        try {RENDERER.withPresentationContext(target,paint);}
        finally {ctx=previous;}
      },phase,cacheKey,contentRevision,rasterPlan,attrTag);
    };
    const centered = (name,layer,owner,x,y,r,paint,phase,contentRevision) =>
      local(name,layer,owner,x,y,y,[-r,-r,r*2,r*2],paint,phase,null,contentRevision);
    const artFx = ground => ({
      images(p,draw){
        spatial.drawImages("skill-art",ground?pass.decal:pass.air,p.y,draw,p.baseBarrier && p.rank===5 ? "jade5" : p.key);
      },
      raster(p,radius,draw) {
        if (!nearView(p.x,p.y,radius+180)) return;
        const r=Math.min(410,radius*1.5);
        spatial.paint("skill-art",ground?pass.decal:pass.air,p,p.x,p.y,p.y,
          ground?[-r,-r,r*2,r*2]:[-r,-Math.max(330,r),r*2,Math.max(330,r)+r],
          draw,p.thunderRaster||p.onmyo||p.key);
      },
      thunder(p,image,data) {
        if (!nearView(p.x,p.y,360)) return;
        const h=data.h ?? data.w*image.naturalHeight/image.naturalWidth;
        spatial.sprite(p,data.x,p.y,p.y,image,{dx:-data.w/2,dy:data.y-p.y-h/2,dw:data.w,dh:h},
          {pass:ground?pass.decal:pass.air,kind:"thunder",phase:p.thunderRaster,alpha:data.a,angle:data.ang});
      },
      ofuda: (p,image,data) => {
        if (!nearView(p.x,p.y,420)) return;
        const h=data.h ?? data.w*image.naturalHeight/Math.max(1,image.naturalWidth);
        spatial.sprite(p,data.x,p.y,p.y,image,{dx:-data.w/2,dy:data.y-p.y-h/2,dw:data.w,dh:h},
          {pass:ground?pass.decal:pass.air,kind:"ofuda-impact",phase:p.ofudaImpact,alpha:data.a,angle:data.ang});
      }
    });
    let paintedIceTrails=false;
    const wideIceTrail=e=>e.id==="ice_ball" && e.event==="iceTrail" && e.ball?.s.field.wideTrail;
    const paintExpansion = effect => {
      const layer=effect.ground?pass?.decal:effect.foreground?pass?.air:pass?.actor;
      if (wideIceTrail(effect)) {
        if (paintedIceTrails) return;
        paintedIceTrails=true;
        const runs=expansionEffects.filter(wideIceTrail);
        const bounds={left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity};
        for (const run of runs) {
          const pad=run.ball.visualWidth+18;
          bounds.left=Math.min(bounds.left,run.x-pad,run.endX-pad);
          bounds.right=Math.max(bounds.right,run.x+pad,run.endX+pad);
          bounds.top=Math.min(bounds.top,run.y-pad/tiltK(),run.endY-pad/tiltK());
          bounds.bottom=Math.max(bounds.bottom,run.y+pad/tiltK(),run.endY+pad/tiltK());
        }
        const right=Math.min(expansionView.right,bounds.right),bottom=Math.min(expansionView.bottom,bounds.bottom);
        for (let y=Math.max(expansionView.top,bounds.top);y<bottom;y+=640) {
          for (let x=Math.max(expansionView.left,bounds.left);x<right;x+=640) {
            const w=Math.min(640,right-x),h=Math.min(640,bottom-y);
            const crop=spatial.iceTrailCrop(x,y,w,h,runs,tiltK());if(crop===null)continue;
            local("ice-trail",pass.decal,null,crop?.x??x,crop?.y??y,y,[0,0,crop?.w??w,crop?.h??h],()=>{
              for (const run of runs) expansionApi.paint(ctx,run,false,expansionView,1);
            },"iceTrail",null,null,crop);
          }
        }
        return;
      }
      if (effect.event==="webArea") {
        const a=effect.area;
        if (a.layer) spatial.sprite(null,a.x0,a.y0,effect.y,a.layer,{dx:0,dy:0,dw:a.w,dh:a.h},
          {pass:layer,kind:effect.id,phase:effect.event});
        else local(effect.id,layer,null,a.x0,a.y0,effect.y,[0,0,a.w,a.h],
          ()=>expansionApi.paint(ctx,effect,false,expansionView,1),effect.event);
        return;
      }
      if (effect.event!=="cutLabel") {
        return expansionApi.paint(null,effect,false,expansionView,tiltK(),(image,s)=>{
          spatial.sprite(null,s.x,s.y,effect.depth??effect.y,image,s.box,
            {pass:layer,kind:effect.id,phase:effect.event,alpha:s.alpha,angle:s.rotation});
        });
      }
      if (nearView(effect.x,effect.y,(effect.radius||effect.visualWidth||60)*2)) {
        const r=Math.min(510,Math.max(45,(effect.radius||0)*1.6,(effect.visualWidth||60)*1.0));
        local(effect.id,layer,null,effect.x,effect.y,effect.depth??effect.y,[-r,-r,r*2,r*2],
          ()=>expansionApi.paint(ctx,effect,expansionLabRound?.diagnostics,expansionView,effect.ground?1:tiltK()),effect.event);
      }
    };
    const expansionView = expansionEffects?.length ? {
      left: cam.x + view.left - shakeOffset.x, right: cam.x + view.right - shakeOffset.x,
      top: cam.y + view.top - shakeOffset.y, bottom: cam.y + view.bottom - shakeOffset.y
    } : null;
    // The tide spans the harbor sideways. Pillars are centered away from the caster.
    const hazardNearView = (h, margin) => {
      if (h.kind === "tide") {
        const cos = Math.cos(h.angle || 0), sin = Math.sin(h.angle || 0);
        const dx = cam.x + (view.left + view.right) / 2 - h.x;
        const dy = cam.y + (view.top + view.bottom) / 2 - h.y;
        const projectedHalfView = (Math.abs(cos) * view.width + Math.abs(sin) * view.height) / 2;
        return Math.abs(dx * cos + dy * sin) <= projectedHalfView + margin + 280;
      }
      if (h.kind === "rainVortex" && h.vortexes?.length) {
        return h.vortexes.some(v => nearView(v.x, v.y, margin));
      }
      return nearView(h.x, h.y, margin);
    };
    const houseSeen = house => roofCull
      ? house.x >= roofCull.left && house.x <= roofCull.right && house.y >= roofCull.top && house.y <= roofCull.bottom
      : nearView(house.x, house.y);

    // 1. 地面與道路
    portPerf?.pass("map");
    if (STAGE.id==='rain-port') RENDERER.publishPortFloor(spatial,
      {left:cam.x+view.left-shakeOffset.x,top:cam.y+view.top-shakeOffset.y,right:cam.x+view.right-shakeOffset.x,bottom:cam.y+view.bottom-shakeOffset.y},
      STAGE_VISUAL.ground||'ground',activeChunks,rainVisualTime,portDrawBounds);
    else if (STAGE.id==='sakura-pass') RENDERER.publishSakuraFloor(spatial,
      {left:cam.x+view.left-shakeOffset.x,top:cam.y+view.top-shakeOffset.y,right:cam.x+view.right-shakeOffset.x,bottom:cam.y+view.bottom-shakeOffset.y},
      STAGE_VISUAL.ground||'ground',activeChunks);
    else if (STAGE.id==='hyakki-kyoto') RENDERER.publishKyotoFloor(spatial,
      {left:cam.x+view.left-shakeOffset.x,top:cam.y+view.top-shakeOffset.y,
        right:cam.x+view.right-shakeOffset.x,bottom:cam.y+view.bottom-shakeOffset.y},
      STAGE_VISUAL.ground || "ground",activeChunks);
    else if (STAGE.id==='snow-temple') RENDERER.publishSnowFloor(spatial,
      {left:cam.x+view.left-shakeOffset.x,top:cam.y+view.top-shakeOffset.y,
        right:cam.x+view.right-shakeOffset.x,bottom:cam.y+view.bottom-shakeOffset.y},
      STAGE_VISUAL.ground || "ground",activeChunks);
    else if (STAGE.id==='spirit-ferry') RENDERER.publishFerryFloor(spatial,
      {left:cam.x+view.left-shakeOffset.x,top:cam.y+view.top-shakeOffset.y,
        right:cam.x+view.right-shakeOffset.x,bottom:cam.y+view.bottom-shakeOffset.y},
      STAGE_VISUAL.ground || "ground",activeChunks);
    else if (STAGE.id==='yomi') RENDERER.publishYomiFloor(spatial,
      {left:cam.x+view.left-shakeOffset.x,top:cam.y+view.top-shakeOffset.y,
        right:cam.x+view.right-shakeOffset.x,bottom:cam.y+view.bottom-shakeOffset.y},
      STAGE_VISUAL.ground || "ground",activeChunks);
    else if (STAGE.id==='bamboo-maze') RENDERER.publishBambooFloor(spatial,
      {left:cam.x+view.left-shakeOffset.x,top:cam.y+view.top-shakeOffset.y,
        right:cam.x+view.right-shakeOffset.x,bottom:cam.y+view.bottom-shakeOffset.y},
      STAGE_VISUAL.ground || "ground",activeChunks);
    else RENDERER.publishNightFloor(spatial,
      {left:cam.x+view.left-shakeOffset.x,top:cam.y+view.top-shakeOffset.y,
        right:cam.x+view.right-shakeOffset.x,bottom:cam.y+view.bottom-shakeOffset.y},
      STAGE_VISUAL.ground || "ground",activeChunks);
    if (portPerf) beginFx("rain");
    const groundRipple = STAGE.id === "rain-port" && window.PORT_ART?.ripple;
    if (rain && groundRipple?.naturalWidth && STAGE_VISUAL.weather === "rain") {
      const motion = liveMotion();
      ctx.save();
      ctx.lineWidth = 1.2;
      // Phase16 weather hash moved to GAME_WEATHER; do not use its former
      // bare name or the rain-port frame will throw before the first paint.
      const rainUnit = window.GAME_WEATHER.rainUnit;
      const groundRainRipples=Math.round(14*Math.max(.57,
        Math.min(1.8,rainCycle.snapshot().strength)));
      for (let i = 0; i < groundRainRipples; i++) {
        const life = ((rainVisualTime * motion * 0.65 + rainUnit(i, 11)) % 1);
        const x = cam.x + view.left + rainUnit(i, 12) * view.width;
        const y = cam.y + view.top + rainUnit(i, 13) * view.height;
        const s = 14 + life * 20;
        ctx.globalAlpha = (1 - life) * 0.55;
        spatial.sprite(null,x,y,y,groundRipple,{dx:-s/2,dy:-s*.22,dw:s,dh:s*.42},{pass:pass.decal,kind:'port-ripple',alpha:(1-life)*.55});
      }
      ctx.restore();
    }
    if (portPerf) endFx();

    // 天氣效果（雨/雪）畫在地面與視差層之後、燈籠與角色之前，避免遮擋遊戲元素
    if ((STAGE.id==='rain-port' || STAGE.id==='snow-temple') && (STAGE.id !== "rain-port" || window.GAME_WEATHER.isPortWeatherVisible?.(viewBounds(),portDrawBounds) !== false)) {
      if (portPerf) beginFx(rain ? "weather" : "fog");
      drawStageWeather(rainVisualTime,portDrawBounds,false);
      if (portPerf) endFx();
    }

    if (expansionView) for (const effect of expansionEffects) if (effect.ground) paintExpansion(effect);
    if (expansionLabRound?.diagnostics && WL.katana) {
      const angle = P.faceAng || 0;
      const spec = resolveAttackSpec("katana", effectiveKatanaLevel(), combatBuildState());
      const radius = spec.isAwakened ? (spec.nearSlash?.reach ?? 0) : spec.reach;
      ctx.save();
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 5]);
      if (radius) {
        ctx.strokeStyle = "#ffd78c";
        ctx.beginPath();
        ctx.moveTo(P.x, P.y);
        ctx.arc(P.x, P.y, radius, angle - spec.arc, angle + spec.arc);
        ctx.closePath();
        ctx.stroke();
      }
      ctx.strokeStyle = "#90edff";
      for (const wave of winds) {
        ctx.beginPath();
        ctx.moveTo(wave.originX, wave.originY);
        ctx.lineTo(wave.originX + Math.cos(wave.ang) * wave.maxTravel,
          wave.originY + Math.sin(wave.ang) * wave.maxTravel);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(wave.x, wave.y, 8, 0, Math.PI * 2);
        ctx.stroke();
        {
          // World-space ordinary-enemy window before the shared cone and travel limits.
          ctx.save();
          ctx.translate(wave.x,wave.y);
          ctx.rotate(wave.ang);
          ctx.strokeRect(-75,-202,150,404);
          ctx.restore();
        }
      }
      ctx.restore();
    }

    // 4. 委託氣泡移至頂層 (15.5) 繪製，確保永不被建築、角色或陰影遮擋

    // 5. 送達判定圈 (和風結界魔法陣 + 退魔結界視覺)
    // 移除送達點常駐的淡藍雙環，只留下答題時順時針熄滅的藍色主結界。
    const barrierSubject = deliveryBarrierSubject();
    if (barrierSubject) paintDeliveryReadingBarrier(spatial, pass, barrierSubject, local);

    if (job && dist(P, job.to) < 330) {
      // 答題圓墊在地面上，店面、玩家和妖怪都畫在它後面。判定仍是墊心 38px。
      const sealed = hiddenParcel();
      if (deliveryPadsReady()) ansPos(job.to).slice(0,deliveryPadCount()).forEach((p, i) =>
        local("answer-pad",pass?.decal,job,p.x,p.y,p.y,[-51,-56,102,112],()=>{
        const cur = (job.idx === i);
        const isEliminated = !sealed && job.eliminatedIdx === i;

        ctx.save();
        if (isEliminated) {
          const answerText = job.rev ? job.ans[i].zh : job.ans[i].jp;
          ctx.fillStyle = "rgba(100, 100, 110, 0.45)";
          ctx.beginPath();
          ctx.arc(p.x, p.y, 35, 0, 6.28);
          ctx.fill();
          ctx.strokeStyle = "rgba(150, 150, 160, 0.5)";
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.textAlign = "center";
          ctx.fillStyle = "#888899";
          ctx.font = job.rev ? UI.cargoFont(18, "700") : sceneAnswerFont(19);
          upright(p.x,p.y,()=>{
            const maxElimW = 64;
            if (UI.fitText) {
              UI.fitText(ctx, answerText, p.x, p.y + 6, maxElimW, {
                minSize: 11,
                wrap: true,
                y1: p.y + 1,
                y2: p.y + 12
              });
            } else {
              ctx.fillText(answerText, p.x, p.y + 6);
            }
            ctx.strokeStyle = "#e57373";
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(p.x - 16, p.y - 16); ctx.lineTo(p.x + 16, p.y + 16);
            ctx.moveTo(p.x + 16, p.y - 16); ctx.lineTo(p.x - 16, p.y + 16);
            ctx.stroke();
          });
          ctx.restore();
          return;
        }

        ctx.fillStyle = cur ? "rgba(255, 235, 140, 0.98)" : "rgba(255, 255, 255, 0.92)";
        ctx.beginPath();
        ctx.arc(p.x, p.y, 36, 0, 6.28);
        ctx.fill();
        ctx.strokeStyle = cur ? "#ff7700" : "#c29d5b";
        ctx.lineWidth = cur ? 5 : 2.5;
        ctx.stroke();
        if (cur) {
          ctx.strokeStyle = "#ff5500";
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 44, -1.57, -1.57 + 6.283 * Math.min(1, job.hold / READ_DWELL));
          ctx.stroke();
        }
        ctx.restore();
      },null,"answer-pad:"+i+":"+p.x+","+p.y,[i,job.idx,job.hold||0,job.eliminatedIdx,sealed?1:0,job.rev?1:0].join(":")));
    }

    // 答案字面與圖片貼在各自地墊，保留角色與建物的遮蔽。
    if(job && deliveryPadsReady() && dist(P,job.to)<330) {
      const pictures = hiddenParcel() ? job.parcel.options : null;
      ctx.save();ctx.textAlign='center';
      ansPos(job.to).slice(0,deliveryPadCount()).forEach((p,i)=>{
        const paintAnswer=p=>{
        ctx.save();ctx.textAlign="center";uprightHere(p.x,p.y);
        if (pictures) {
          const picture = pictures[i].image;
          listening.drawPicture(ctx, picture, p.x, p.y - 10, 70);
          ctx.restore();
          return;
        }
        const meaning=job.showMeaningT>0 && job.ans[i]===job.word;
        ctx.strokeStyle='#fff4dd';ctx.lineWidth=2.5;
        const text=job.rev?job.ans[i].zh:job.ans[i].jp, y=p.y+(meaning?0:8);
        ctx.font=job.rev?UI.cargoFont(31,'700'):sceneAnswerFont(33);
        const ready=job.rev || UI.answerFontReady(text,31,'700');
        if(ready){
          ctx.fillStyle=job.eliminatedIdx===i || job.wrong?.includes(i)?'#888899':'#161224';
          const maxPadW = 190;
          if (UI.fitText) {
            UI.fitText(ctx, text, p.x, y, maxPadW, {
              minSize: 18,
              wrap: true,
              stroke: true,
              y1: meaning ? p.y - 7 : p.y - 1,
              y2: meaning ? p.y + 7 : p.y + 15
            });
          } else {
            ctx.strokeText(text,p.x,y);
            ctx.fillText(text,p.x,y);
          }
        }
        // 答錯時不標注當題中文釋義以防洩題
        ctx.restore();
        };
        {
          const word=job.ans[i];
          const revision=JSON.stringify(pictures ? [pictures[i].image.src] :
            [job.rev,word?.jp,word?.zh,job.showMeaningT>0 && word===job.word,job.eliminatedIdx===i,job.wrong?.includes(i)]);
          local("answer-face",pass.decal,job,p.x,p.y,p.y,[-110,-92,220,132],()=>paintAnswer(p),null,
            "answer-face:"+p.x+","+p.y,revision);
        }
      });ctx.restore();
    }

    // 6. 手繪封印靈玉：以墨線／和紙亮面取代螢光圓點。
    if (cp) cp.gemsStart=perfApi.clock();
    portPerf?.pass("gems");
    const visibleGems = perfGemFixture ?? gems;
    RENDERER.publishSpiritGems(spatial,visibleGems,elapsed,nearView);
    portPerf?.pass("world");
    if (cp) cp.gemsEnd=perfApi.clock();


    // 技能的貼地圖案（淨化靈陣等）畫在所有角色之前，才會被角色蓋住。
    if (sanctuary && sanctuary.life > 0 && experiment?.array !== false) {
      if (portPerf) beginFx("sanctuaryFloor");
      const paintSeal=ctx=>{
      const lifeNorm = sanctuary.life / (sanctuary.maxLife || 1.8);
      const alpha = Math.min(0.92, lifeNorm * 1.3);
      ctx.save();
      ctx.globalAlpha = alpha;
      const sr = sanctuary.r, sx = sanctuary.x, sy = sanctuary.y;
      const singlePulse = experiment?.sanctuaryPulse === "single" &&
        !!(window.barrierCoreArt?.(5)?.naturalWidth);
      const SQ = 0.6 / tiltK(); // 程序圓的 2D 扁率；螢幕縱向 = k × (0.6/k)
      const mandalaArt = window.ART?.barrier_mandala_ukiyoe;
      const coreArt = window.barrierCoreArt?.(5);
      if (coreArt?.naturalWidth > 0 && coreArt?.naturalHeight > 0) {
        const tier = window.barrierArtTier?.(5) || {scale:1.18,alpha:0.90};
        // Preserve the world-ground transform; only vary painted width/opacity.
        ctx.globalAlpha = tier.alpha * Math.min(1,lifeNorm*1.3);
        const width = sr*2.15*tier.scale;
        const height = width*coreArt.naturalHeight/coreArt.naturalWidth;
        const pulseGain = singlePulse ? Math.max(0,Math.min(1,(lifeNorm-.72)/.28)) : 0;
        const breathe = 1 + Math.sin(elapsed*2.3)*0.016*liveMotion() + .08*pulseGain;
        ctx.globalAlpha += (1-ctx.globalAlpha)*.45*pulseGain;
        ctx.translate(sx,sy);
        ctx.rotate(liveMotion()?elapsed*.10:0);
        ctx.scale(breathe,breathe);
        const paintCore = softSanctuaryCenter && SKILLFX.softBarrierArt ? SKILLFX.softBarrierArt(coreArt) : coreArt;
        ctx.drawImage(paintCore,-width/2,-height/2,width,height);
        ctx.restore();
      } else if (window.ONMYO_VFX?.seal) {
        // Ground-space taiji/bagua diagram. The world camera alone applies perspective.
        window.ONMYO_VFX.seal(ctx,sx,sy,sr,elapsed,5,alpha);
        ctx.restore();
      } else if (mandalaArt?.naturalWidth > 0 && mandalaArt?.naturalHeight > 0) {
        const width = sr * 2.32;
        const height = width * mandalaArt.naturalHeight / mandalaArt.naturalWidth;
        const breathe = 1 + Math.sin(elapsed * 3.2) * 0.015 * liveMotion();
        ctx.translate(sx, sy);
        ctx.scale(breathe, breathe);
        ctx.drawImage(mandalaArt, -width / 2, -height / 2, width, height);
        ctx.restore();
      } else {

      // 1. 曼荼羅外圍三重金輪結界 (Triple Golden Mandala Rings)
      ctx.strokeStyle = '#ffdf7a'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(sx, sy, sr, sr * SQ, 0, 0, 6.283); ctx.stroke();
      ctx.strokeStyle = '#ffd54f'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(sx, sy, sr * 0.94, sr * 0.94 * SQ, 0, 0, 6.283); ctx.stroke();
      ctx.strokeStyle = '#ffb300'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(sx, sy, sr * 0.76, sr * 0.76 * SQ, 0, 0, 6.283); ctx.stroke();

      // 曼荼羅金色神域柔光底色
      ctx.fillStyle = 'rgba(255, 224, 130, 0.2)';
      ctx.beginPath(); ctx.ellipse(sx, sy, sr, sr * SQ, 0, 0, 6.283); ctx.fill();

      // 2. 旋轉金剛法輪輻條 (Rotating Vajra Dharma Wheel Spokes)
      const rot = elapsed * 0.35;
      ctx.strokeStyle = 'rgba(255, 215, 100, 0.65)'; ctx.lineWidth = 1.5;
      for (let i = 0; i < 16; i++) {
        const fa = rot + i * Math.PI / 8;
        const r0 = sr * 0.28, r1 = sr * 0.76;
        ctx.beginPath();
        ctx.moveTo(sx + Math.cos(fa) * r0, sy + Math.sin(fa) * r0 * SQ);
        ctx.lineTo(sx + Math.cos(fa) * r1, sy + Math.sin(fa) * r1 * SQ);
        ctx.stroke();
      }

      // 3. 中心八葉蓮華曼荼羅印 (Center 8-Petal Lotus Mandorla)
      const pulse = 1 + Math.sin(elapsed * 6) * 0.08;
      ctx.fillStyle = 'rgba(255, 235, 160, 0.35)'; ctx.strokeStyle = '#ffe57f'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(sx, sy, sr * 0.28 * pulse, sr * 0.28 * SQ * pulse, 0, 0, 6.283); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#ffab00'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(sx, sy, sr * 0.16, sr * 0.16 * SQ, 0, 0, 6.283); ctx.stroke();

      // 4. 擴散金色退魔衝擊光波 (Expanding Purifying Shockwave Rings)
      const wavePhase = (elapsed * 1.5) % 1;
      const waveR = sr * wavePhase;
      ctx.strokeStyle = `rgba(255, 240, 180, ${(1 - wavePhase) * 0.7})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(sx, sy, waveR, waveR * SQ, 0, 0, 6.283); ctx.stroke();

      // 5. 八方立體神域鳥居與通天神聖金光柱 (8 Radiant Torii Gates & Soaring Holy Light Pillars)
      for (let i = 0; i < 8; i++) {
        const ta = i * Math.PI / 4 + elapsed * 0.08;
        const tx = sx + Math.cos(ta) * sr * 0.88, ty = sy + Math.sin(ta) * sr * 0.88 * SQ;

        // 通天神光柱 (Skyward Celestial Light Pillar)
        const beamH = 110 + Math.sin(elapsed * 3 + i) * 15;
        upright(tx, ty, () => {
        const beamGrad = ctx.createLinearGradient(0, ty - beamH, 0, ty);
        beamGrad.addColorStop(0, 'rgba(255, 245, 180, 0)');
        beamGrad.addColorStop(0.3, 'rgba(255, 220, 100, 0.15)');
        beamGrad.addColorStop(1, 'rgba(255, 235, 140, 0.45)');
        ctx.fillStyle = beamGrad;
        ctx.fillRect(tx - 12, ty - beamH, 24, beamH);

        // 鳥居基座與朱紅柱 (Vermilion Torii Posts with Gold Caps)
        ctx.fillStyle = '#b72818'; ctx.strokeStyle = '#4a0e08'; ctx.lineWidth = 1.2;
        ctx.fillRect(tx - 8, ty - 26, 4, 26); ctx.strokeRect(tx - 8, ty - 26, 4, 26);
        ctx.fillRect(tx + 4, ty - 26, 4, 26); ctx.strokeRect(tx + 4, ty - 26, 4, 26);
        // 金色柱腳
        ctx.fillStyle = '#ffd54f';
        ctx.fillRect(tx - 9, ty - 3, 6, 4); ctx.fillRect(tx + 3, ty - 3, 6, 4);
        // 貫 (Nuki - 中間橫樑)
        ctx.fillStyle = '#9c2014';
        ctx.fillRect(tx - 11, ty - 18, 22, 3);
        // 笠木與島木 (Kasagi/Shimaki - 頂層微翹橫頂)
        ctx.fillStyle = '#b72818'; ctx.strokeStyle = '#ffd700'; ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(tx - 14, ty - 28); ctx.lineTo(tx + 14, ty - 28);
        ctx.lineTo(tx + 12, ty - 24); ctx.lineTo(tx - 12, ty - 24);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        // 懸掛白色注連繩紙垂 (Sacred Shide Talismans)
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(tx - 2, ty - 15, 4, 6);
        });
      }
      ctx.restore();
      }
      };
      if(window.barrierCoreArt?.(5)?.naturalWidth)
        spatial.drawImages("sanctuary",pass.decal,sanctuary.y,paintSeal,sanctuary.level===5 ? "jade5" : null);
      else centered("sanctuary",pass?.decal,sanctuary,sanctuary.x,sanctuary.y,sanctuary.r*1.85+155,()=>paintSeal(ctx));
    }
    if (portPerf && sanctuary?.life > 0 && experiment?.array !== false) endFx();
    if (portPerf) beginFx("particlesGround");
    FX.publishLayer(spatial,nearView,true);
    if (portPerf) endFx();
    if (portPerf) beginFx("skillGround");
    // Draw only approved raster images at ground depth below all danger warnings,
    // pickup labels, delivery text, cargo, and on-screen controls.
    spatial.drawImages("ink_trail",pass.decal,null,g=>inkTrail.paint(g,inkTrailArt,job?.reading ? .12 : 1));
    spatial.drawImages("seal_nail",pass.decal,null,g=>sealNail.paint(g,sealNailArt,job?.reading ? .12 : 1));
    // Lit ground occupies a flattened perspective plane beneath every actor.
    // Animated molten patch: slow breathing, flickering ink strokes and drifting embers.
    const animateGroundHeat=liveMotion()!==0;
    for(const zone of dragonScorches){
      if(!nearView(zone.x,zone.y,zone.r*1.25))continue;
      const age=zone.maxLife-zone.life,fade=Math.max(0,Math.min(0.84,zone.life/1.0,age/0.30));
      const pulse=animateGroundHeat?1+Math.sin(age*7.5)*0.024:1;
      const gy=1/tiltK();
      const w=zone.r*2.1*pulse,h=zone.r*1.23*(animateGroundHeat?1+Math.sin(age*6.2)*0.02:1);
      let art = null;
      const res = typeof window !== "undefined" ? window.STAGE_ART_RESOLVER : null;
      if (res && typeof res.getSharedArt === "function") {
        const meta = res.getSharedArt("skills", "fire", "dragon_burning_ground_l5");
        if (meta && meta.status === "APPROVED") {
          art = window.ART && (window.ART[meta.id] || window.ART.dragon_burning_ground_l5);
        }
      } else {
        art = window.ART?.dragon_burning_ground_l5;
      }
      if(art?.naturalWidth>0){
        const x=zone.x+(animateGroundHeat?Math.sin(age*3.5)*2:0);
        spatial.sprite(zone,x,zone.y,zone.y,art,{dx:-w/2,dy:-h/2,dw:w,dh:h},
          {pass:pass.decal,kind:"dragon-scorch",alpha:fade});

      }
      // Ink-like secondary motion without a costly whole-screen distortion shader.
      for(let i=0;i<(animateGroundHeat?6:0);i++){
        const a=i*2.4,fx=zone.x+Math.cos(a)*zone.r*0.65,fy=zone.y+Math.sin(a)*zone.r*0.29*gy;
        const sway=Math.sin(age*5+i*1.75)*8,rise=(age*21+i*13)%23;
        const radius=1.8+Math.sin(age*8+i)*0.5;
        spatial.ember(fx,fy,zone.y,sway,rise,radius,fade);
      }
    }
    const mergePulse = sanctuary?.life > 0 && experiment?.array && experiment.sanctuaryPulse === "single" &&
      !!window.barrierCoreArt?.(5)?.naturalWidth;
    SKILLFX.drawArtFx?.(ctx, true, experiment,mergePulse,artFx(true));
    if (!mergePulse && perfSkillFixture?.pulse && experiment?.rank && experiment.array && (experiment.rank === 1 || experiment.accents)) {
      spatial.drawImages("port-fixture-barrier",pass.decal,P.y,target=>SKILLFX.drawBarrierRaster(target,perfSkillFixture.pulse,1));
    }
    if (portPerf) endFx();
    // 所有融合主圖先於怪物及 Boss 警示繪製，避免自己的奧義遮住敵人和危險範圍。
    for (const fx of fusionEffects) {
      RENDERER.drawFusionFx?.(ctx, fx, visualElapsed);
    }

    if (sakuraStage || crowded) drawSanctuaryCanopy();
    if (portPerf) beginFx("enemyHazards");
    const arrival = stageLabArt?.image("arrival");
    let bossWarningVisible=false;
    const hazardOwners=STAGE.id==='rain-port'&&perfHazardFixture?enemies.concat(perfHazardFixture):enemies;
    const portHazards=[];
    for (const e of hazardOwners) {

      if(window.M7?.index && e.officialWaveBoss && e.hp>0 && window.M7.warn(e,ctx,spatial))continue;

      if(e.cat8){window.M7_CAT.effects(e,spatial);continue;}
      if(e.type==="boss" && e.hp>0 && e.hazard?.phase==="telegraph")bossWarningVisible=true;
      if (arrival && e.type === "boss" && e.hp > 0) {
        const sinceArrival = elapsed - e.appearedAt;
        if (sinceArrival >= 0 && sinceArrival < 1.05 && nearView(e.x, e.y, 160)) {
          const radius = 64 + 27 * sinceArrival;
          ctx.save();
          ctx.globalAlpha *= Math.min(1, sinceArrival * 12) * (1 - sinceArrival / 1.05);
          ctx.drawImage(arrival, e.x - radius, e.y + 25 - radius, radius * 2, radius * 2);
          ctx.restore();
        }
      }
      const h = e.hazard;
      if (e.type === "boss") bossTrials?.draw(e,ctx,spatial,visualElapsed,P);
      if (h?.trial) continue;
      if(h?.r4) continue;
      const rush = e.bambooRush;
      if (window.STAGE_ROUTE_LAYOUTS?.[STAGE.id] && e.hp > 0 && rush?.phase === "telegraph" && nearView(e.x, e.y)) {
        // Rush lane is a ground cue: stroke it in this pre-actor pass so it
        // never crosses the source runner, the player, or any boss body.
        ctx.save(); ctx.strokeStyle = "#ffdb99"; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(rush.point.x, rush.point.y); ctx.stroke(); ctx.restore();
      }
      if(h?.kind==="harborTsunami"||h?.kind==="harborChase"){
        if(e.hp>0){
          if(h.phase!=="telegraph")portHazards.push({h,e});
        }
        continue;
      } // Paint before house/character depth sorting.
      if (e.hp <= 0 || !h || (isRouteLabHazard(h) && !isBambooGroundHazard(h) && !isStageLabRasterHazard(h)) ||
          !hazardNearView(h, Math.max(480, h.reach || 0, h.length || 0, (h.r || 0) + 110))) continue;
      if (sakuraStage && h.sakura) {
        if (h.phase === "telegraph" || (h.kind === "sakuraBloom" && h.phase === "active")) {
          if (bossTrials?.drawSakuraWarning?.(e, ctx, spatial)) continue;
          {
            const paint = () => drawBossHazard(h,e,"warning",null,true);
            const bloom = h.kind === "sakuraBloom";
            const pending = bloom && h.phase === "active"
              ? h.marks.map(mark=>+(mark.delay > (h.activeTime ?? h.t))).join("") : "";
            const art = bloom || h.guardian || h.princess ? window.SAKURA_ART?.rootWarning : window.SAKURA_ART?.windBlade;
            const c3a = bloom && c3aImages.get(c3aAttackMedia(h,e)+":warning");
            const revision = [h.phase,pending,art?.naturalWidth,c3a?.naturalWidth,h.guardian || h.tengu ? h.beat : null].join(":") +
              (h.princess ? ":"+h.leg+":"+window.SAKURA_ART?.windBlade?.naturalWidth : "");
            local("sakura-warning",pass.warning,h,h.x,h.y,h.y,RENDERER.sakuraWarningBounds(h),paint,h.phase,null,revision);
          }
        }
      } else if (h.kind === "shiome") centered('shiome',pass?.warning,e,h.x,h.y,100,()=>drawShiomeWave(h));
      else if (STAGE.id==='rain-port') {
        portHazards.push({h,e});
      } else {
        const move=h.kind==="c3aSignature" && h.moves[h.index]?.type;
        const recovery=h.phase==="recovery", warning=h.phase==="telegraph" || h.phase==="air";
        if(["oniDown","oniExhausted","oniAdvance"].includes(h.kind) ||
          (move==="body-rush" && h.oni && !(warning && h.dash)) ||
          (move==="oni-leap" && recovery) || (move==="oni-spin" && recovery && h.t>=.32)) continue;
        if(STAGE.id==="night-town" && !h.bossMechanicsCandidate && RENDERER.nightStampReady?.(h.kind) &&
            !c3aAttackMedia(h,e)){
          // Keep clipped C3A overlays and missing-art safety paths on Canvas.
          spatial.drawImages(h.kind,pass.warning,h.y,target=>{
            RENDERER.drawBossHazard(target,h,elapsed,e);
          },h.phase);
          continue;
        }
        const spot=move==="oni-leap"?h.marks[0]:move==="oni-spin"?h.shapes[0]:null;
        let hazardRevision=null;
        if(spot && !recovery) {
          const art=c3aImages.get(c3aAttackMedia(h,e)+":warning");
          hazardRevision=[move,h.phase,spot.x-h.x,spot.y-h.y,spot.r,h.source?.x-h.x,h.source?.y-h.y,
            art?.currentSrc,art?.naturalWidth].join(":");
        }
        // Active charge art is a static oriented image; telegraph still pulses.
        // Slam rocks follow hazard time only. Skip the upload when that input repeats.
        if(!hazardRevision && h.kind==="charge" && h.phase==="active")
          hazardRevision=["charge",h.phase,h.angle,h.length,h.r,h.x,h.y].join(":");
        else if(!hazardRevision && h.kind==="slam")
          hazardRevision=["slam",h.phase,Math.round(h.t*30),h.x,h.y,h.r,h.duration].join(":");
        else if(!hazardRevision && h.kind==="bambooCharge")
          hazardRevision=["bambooCharge",h.phase,Math.round((h.remaining??0)*10),Math.round(h.x/4),Math.round(h.y/4),h.angle,h.length,h.r].join(":");
        else if(!hazardRevision && (h.kind==="bambooCut" || h.kind==="bambooShoots"))
          // M6-S4-PERF-01: bamboo painters are driven by hazard.remaining,
          // never by elapsed. The active sweep keeps 30Hz; telegraph and
          // recovery are alpha ramps only, so 10Hz on remaining suffices
          // and the sheet no longer repaints on the global elapsed clock.
          hazardRevision=[h.kind,h.phase,h.strike||0,
            h.phase==="active"?Math.round((h.remaining??0)*30):Math.round((h.remaining??0)*10),
            (h.zones||[]).map(z=>[Math.round(z.x/4),Math.round(z.y/4),z.rx,z.ry].join(",")).join("|"),
            h.direction||0].join(":");
        else if(!hazardRevision && isStageLabRasterHazard(h) && !h.bossMechanicsCandidate) {
          // M7-R2: drawStageLabHazard and its no-image fallback never read
          // elapsed; telegraph and active are completely static per beat and
          // only recovery fades with h.remaining. Keying by beat geometry,
          // image readiness and recovery alpha eliminates 76–315 MiB/180s of
          // redundant S5–S8 boss-hazard texture re-uploads with 0 px change.
          const activeLane=h.lanes?.[h.index];
          const zones=Array.isArray(activeLane?.zones)&&activeLane.zones.length
            ? activeLane.zones : (activeLane ? [activeLane] : []);
          const c3aId=c3aAttackMedia(h,e);
          const c3aArt=c3aId ? c3aImages.get(c3aId+(warning?":warning":":impact")) : null;
          const stageArt=stageLabArtFor(STAGE.id)?.hazardImage(e,h.phase,h);
          hazardRevision=[h.kind,h.phase,h.index??0,h.art||"",
            recovery?Math.round(Math.max(0,h.remaining??0)*30):"s",
            c3aArt?.naturalWidth||0,c3aArt?.currentSrc||c3aArt?.src||"",
            stageArt?.naturalWidth||0,stageArt?.currentSrc||stageArt?.src||"",
            zones.map(z=>[Math.round((z.x-h.x)*2),Math.round((z.y-h.y)*2),
              z.rx||0,z.ry||0,z.angle?Math.round(z.angle*1000):0,z.inner||0,z.round?1:0].join(",")).join("|")
          ].join(":");
        }
        else if(!hazardRevision)
          // M5-44: quantize animated inputs to 30Hz so the warning sheet
          // repaints at most twice per 60fps second instead of every
          // frame; placement still updates every frame from the sheet.
          hazardRevision=[h.kind,h.phase,Math.round((h.t||0)*30),Math.round((h.angle||0)*30),
            Math.round(h.x/4),Math.round(h.y/4),h.r||0,Math.round(elapsed*30)].join(":");
        const points=[h,...(h.marks||[]),...(h.shapes||[]),...(h.lanes||[]),...(h.trails||[])]
          .filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y));
        // Candidate hazards carry their own complete spatial point set
        // (snow-lion zones / lane sub-centres must not be sheet-clipped).
        if (h.bossMechanicsCandidate) points.push(...(window.BOSS_MECHANICS?.spatialPoints(h) || []));
        if (h.length) points.push({x:h.x+Math.cos(h.angle||0)*h.length,y:h.y+Math.sin(h.angle||0)*h.length,r:h.r});
        if (h.dash && Number.isFinite(h.dash.endX) && Number.isFinite(h.dash.endY))
          points.push({x:h.dash.endX,y:h.dash.endY,r:h.dash.r});
        const radius = Math.max(110,h.r||0,h.reach||0,h.move?.reach||0);
        const x0=Math.min(...points.map(p=>Math.min(p.x,p.endX??p.x)-(p.r||radius)*1.7));
        const x1=Math.max(...points.map(p=>Math.max(p.x,p.endX??p.x)+(p.r||radius)*1.7));
        const y0=Math.min(...points.map(p=>Math.min(p.y,p.endY??p.y)-(p.r||radius)*1.8));
        const y1=Math.max(...points.map(p=>Math.max(p.y,p.endY??p.y)+(p.r||radius)*1.5));
        if (h.kind!=="slam" || !RENDERER.publishNightSlam(spatial,h,e)) {
          // The shipped S5–8 painter uses rx/ry and sub-zones, not the
          // generic radius. Other stages and mechanics own their bounds.
          const groundWarning = isStageLabRasterHazard(h) && !h.bossMechanicsCandidate;
          const lateBounds = groundWarning ? RENDERER.stageLabWarningBounds(h) : null;
          local(h.kind,pass.warning,e,h.x,h.y,h.y,lateBounds || [x0-h.x,y0-h.y,x1-x0,y1-y0],
            ()=>drawBossHazard(h,e,groundWarning ? "ground" : h.kind==="slam"?"spatial-ground":undefined),
            h.phase,null,hazardRevision);
        }
        if(h.kind==="slam" && h.phase!=="telegraph" &&
            !(STAGE.id==="night-town" && RENDERER.publishNightDebris?.(spatial,h)))
          centered("slam-debris",pass.air,e,h.x,h.y,Math.max(100,radius*1.3),
            ()=>RENDERER.drawBossHazard(ctx,h,elapsed,e,"spatial-debris"),h.phase,
            ["slam-debris",h.phase,h.t,h.x,h.y,h.r,h.duration].join(":"));
      }
    }
    if(portHazards.length){
      // Composite all visible water warnings in their original painter order,
      // once per bounded screen region (rather than once per boss per tile).
      const left=cam.x+view.left-shakeOffset.x,right=cam.x+view.right-shakeOffset.x,
        top=cam.y+view.top-shakeOffset.y,bottom=cam.y+view.bottom-shakeOffset.y;
      const intersects=(x0,y0,x1,y1)=>x1>=left&&x0<=right&&y1>=top&&y0<=bottom;
      const painters=portHazards.flatMap(({h,e})=>{
        if(h.kind==='harborChase'||h.kind==='harborTsunami'){
          const picture=harborWavePicture(h);
          if(!picture)return [];
          const {x0,y0,x1,y1}=picture.strip;
          return intersects(x0,y0,x1,y1)?[{h,e,picture}]:[];
        }
        if(h.kind!=='tide')return {h,e};
        const cos=Math.cos(h.angle||0),sin=Math.sin(h.angle||0);
        const values=[[left,top],[right,top],[left,bottom],[right,bottom]].map(([x,y])=>-sin*(x-h.x)+cos*(y-h.y));
        // Same global lateral range across every slice. The game hazard
        // object is untouched; this clone carries presentation-only bounds.
        return {e,h:{...h,presentationLateral:[Math.floor(Math.min(...values))-2,Math.ceil(Math.max(...values))+2]}};
      });
      // Preserve painter order even when atlas waves and raster-only warnings
      // overlap. Consecutive fallback painters still share one bounded raster.
      let pending=[];
      const flush=()=>{
        if(!pending.length)return;
        const batch=pending;pending=[];
        const span=1500;
        // M5-44: quantize animated inputs to 30Hz (sheet repaints at most
        // every other 60fps frame; sprite placement still per-frame) and
        // skip tiles no pending hazard can touch. Tide spans the view.
        const revision=batch.map(({h,picture})=>[h.kind,h.phase,Math.round((h.t||0)*30),
          Math.round(h.x/4),Math.round(h.y/4),Math.round((h.angle||0)*30),
          picture?Math.round((picture.fade||0)*30):''].join(":")).join("|")+"@"+Math.round(visualElapsed*30);
        // M6-CROSS-STAGE-GATE-ATTRIBUTION stage 2: DEV opt-in per-tile
        // attribution (panel toggle, default off). Observation only — when
        // off, the only cost is this one config read per frame.
        const hazardAttributionOn = portPerf?.config?.hazardAttribution === 'on';
        // M6-S2-RASTER-LOSSLESS-R1: DEV portsub candidate (default off).
        // The sheet quad, canvas dims and texel grid stay exactly formal;
        // world.mjs narrows only the UPLOAD to the union of the previous and
        // current painted-content bounds carried on the tag, so every texel
        // is either freshly repainted this revision or alpha-0 margin.
        const portSubOn = portPerf?.config?.isoCase === 'portsub';
        let attrTag = null; // per-tile tag, bound to the actual canvas+revision by runtime.mjs
        const hitsTile=({h,picture},tx,ty,tw,th)=>{
          if(h.kind==='tide')return true;
          const m=64;
          if(picture?.strip){const s=picture.strip;return s.x1>=tx-m&&s.x0<=tx+tw+m&&s.y1>=ty-m&&s.y0<=ty+th+m;}
          // M5-44: rainVortex paints only at its vortexes (visual radius
          // <= max(hitRadius, (r||32)+20) * 1.2 in every painter); test each
          // vortex instead of a fixed 800 radius that hit every tile.
          if(h.kind==='rainVortex' && Array.isArray(h.vortexes) && h.vortexes.length){
            return h.vortexes.some(v=>Number.isFinite(v.x)&&Number.isFinite(v.y)&&
              (()=>{
                const rad=Math.max(Number.isFinite(v.hitRadius)?v.hitRadius:0,(v.r||32)+20)*1.2+m;
                return v.x+rad>=tx&&v.x-rad<=tx+tw&&v.y+rad>=ty&&v.y-rad<=ty+th;
              })());
          }
          const r=(h.kind==='rainVortex'?800:(h.r||h.range||600))+m;
          return h.x+r>=tx&&h.x-r<=tx+tw&&h.y+r>=ty&&h.y-r<=ty+th;
        };
        for(let y=top;y<bottom;y+=span)for(let x=left;x<right;x+=span){
          const tw=Math.min(span,right-x),th=Math.min(span,bottom-y);
          // M6-CROSS-STAGE-GATE-ATTRIBUTION 驗收修正: the OFF path keeps the
          // original early-stop batch.some (zero allocation, pure observation);
          // only the DEV opt-in attribution runs the per-tile filter.
          let tileHit = null;
          if (hazardAttributionOn) {
            tileHit = batch.filter(p=>hitsTile(p,x,y,tw,th));
            if (!tileHit.length) continue;
          } else if (!batch.some(p=>hitsTile(p,x,y,tw,th))) continue;
          // DEV portsub: carry the painted-content bounds on the tag so
          // world.mjs can narrow the upload. bounds===null means nothing
          // paints in this tile — the formal path would draw an invisible
          // empty sheet, so skipping is lossless.
          let contentBounds = null;
          if (portSubOn) {
            contentBounds = window.GAME_GEOMETRY.portHazardContentBounds(batch,{x,y,w:tw,h:th},
              window.PORT_ART?.ripple?.naturalWidth,window.VIEWPORT?.tiltScale?.());
            if (!contentBounds) continue;
          }
          if (hazardAttributionOn || portSubOn) {
            // The tag travels with THIS local() call; runtime.mjs binds it to
            // the actual sheet canvas+revision and world.mjs attributes the
            // real uploaded bytes / narrows the upload at the existing point.
            attrTag = { tileRect: [x,y,tw,th] };
            if (portSubOn) attrTag.contentBounds = contentBounds;
            if (hazardAttributionOn) {
              const inkReady = kind => (window.HARBOR_WARNING_ART?.ring?.naturalWidth > 0)
                && (kind === 'rainVortex' || (kind === 'tidalFan' && window.HARBOR_WARNING_ART?.rail?.naturalWidth > 0));
              attrTag.hitSetKey = tileHit.map(({h})=>[h.kind,h.phase,inkReady(h.kind)?'ink':'noink'].join(':')).sort().join('|');
              attrTag.ownSig = tileHit.map(({h,picture})=>[h.kind,h.phase,Math.round((h.t||0)*30),Math.round(h.x/4),
                Math.round(h.y/4),Math.round((h.angle||0)*30),picture?Math.round((picture.fade||0)*30):''].join(':')).join('|');
              // Conservative pulse dependence (unknown → 可能pulse): only
              // painters verified to read no elapsed may estimate non-pulse —
              // tide non-telegraph (paintTide is progress-driven) and
              // fan/vortex telegraph WITH the static ink art. Everything else
              // (fan/vortex active+recovery pulses, pulsed overlays without
              // ink, harbor wave strips, unknown kinds) counts as pulse.
              attrTag.pulseDep = tileHit.some(({h})=>h.phase==='telegraph'
                ? !inkReady(h.kind) : h.kind!=='tide');
            }
          }
          local('port-hazard',pass.warning,null,x,y,0,[0,0,tw,th],
            ()=>{for(const {h,e,picture} of batch){drawBossHazard(h,e,undefined,picture);
              if(h.phase==="telegraph"&&(h.kind==="tide"||h.kind==="tidalFan"||h.kind==="rainVortex"))
                RENDERER.drawPortBossTelegraphOverlay?.(ctx,h,visualElapsed);}},'combined',null,revision,null,attrTag);
        }
      };
      const directPortHazards = portPerf?.config?.hazardAttribution !== "on" &&
        portPerf?.config?.isoCase !== "portsub";
      for(const {h,e,picture} of painters){
        // These approved warnings are static in world space. Camera motion
        // does not change the ring image or the clipped fan and rails.
        const ink=window.HARBOR_WARNING_ART;
        if(h.phase==="telegraph" && ink?.ring?.naturalWidth && !c3aAttackMedia(h,e)){
          if(h.kind==="rainVortex"){
            flush();
            spatial.drawImages("port-vortex-warning",pass.warning,0,
              target=>RENDERER.drawBossHazard(target,h,elapsed,e),h.phase);
            continue;
          }
          if(h.kind==="tidalFan" && ink.rail?.naturalWidth){
            const r=(h.r||225)+32;
            if(r<=750){
              flush();
              local("port-fan-warning",pass.warning,e,h.x,h.y,0,[-r,-r,2*r,2*r],
                ()=>RENDERER.drawBossHazard(ctx,h,elapsed,e),h.phase,null,
                [h.angle,h.startAngle,h.endAngle,r,ink.ring.src,ink.rail.src].join(":"));
              continue;
            }
          }
        }
        // Direct publication is synchronous. Delay it until older raster
        // painters have been flushed, without allocating a new image.
        const queued=[];
        const probe={Pass:spatial.Pass,drawImages:(...args)=>queued.push(args)};
        if(publishHarborWave(probe,h,picture)){
          flush();for(const args of queued)spatial.drawImages(...args);
        }else if(picture?.img?.naturalWidth&&!picture.cuts.length){
          flush();spatial.drawImages('port-wave',pass.warning,0,c=>{
            c.globalAlpha=picture.fade;
            paintHarborWaveImage(c,h,picture);
          },h.kind);
        }else if(directPortHazards && !c3aAttackMedia(h,e) &&
            !(bossMechanicsGate && window.BOSS_MECHANICS?.isCandidateHazard?.(h)) &&
            RENDERER.publishPortBossHazard?.(spatial,h,visualElapsed,e,flush)){
          continue;
        }else pending.push({h,e,picture});
      }
      flush();
    }
    if (mudZones.length) {
      const mudArt = STAGE.id === "spirit-ferry" ? stageLabArtFor(STAGE.id)?.image("mud-pool") : null;
      for (const mz of mudZones) {
        if (mz.life <= 0 || !nearView(mz.x, mz.y, mz.r + 40)) continue;
        const fade = Math.min(1, mz.life / 0.5);
        if (mudArt) {
          ctx.save();
          ctx.globalAlpha *= 0.86 * fade;
          ctx.drawImage(mudArt, mz.x - mz.r, mz.y - mz.r, mz.r * 2, mz.r * 2);
          ctx.restore();
          continue;
        }
        // Existing DEV diagnostic fallback while the raster is unavailable.
        ctx.save();
        ctx.globalAlpha = 0.56 * fade;
        const grad = ctx.createRadialGradient(mz.x, mz.y, mz.r * 0.15, mz.x, mz.y, mz.r);
        grad.addColorStop(0, "rgba(38, 46, 36, 0.88)");
        grad.addColorStop(0.7, "rgba(56, 62, 46, 0.64)");
        grad.addColorStop(1, "rgba(44, 52, 42, 0.06)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(mz.x, mz.y, mz.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(184, 198, 152, 0.72)";
        ctx.lineWidth = 2.5;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.arc(mz.x, mz.y, mz.r - 2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
    if (portPerf) endFx();
    for (const d of charmDrops) {
      if (nearView(d.x, d.y, 60)) paintCharmDrop(d);
    }

    if (oniOilArt?.naturalWidth) for (const drop of oilDrops) {
      if (!nearView(drop.x,drop.y,60)) continue;
      spatial.drawImages("oni-oil",pass.actor,drop.y,target=>
        VIEWPORT.upright(target,drop.x,drop.y,()=>paintOniOilDrop(target,drop)));
    }

    // 獨立於 safeRead 的角色動畫時鐘，確保世界暫停時角色仍能流暢邁步／衝刺
    const pAnimElapsed = typeof animElapsed === "number" ? animElapsed : elapsed;
    // 7. 依腳底地面接觸點排序；北側角色被屋頂遮住，南側角色在屋前。
    const movement = move();
    if (cp) cp.actorsStart=perfApi.clock();
    const actors = renderActors;
    actors.length = 0;
    if (sakuraStage) for (const actor of RENDERER.sakuraForestActors?.(view,cam) || []) actors.push(actor);
    for (const h of houses) if (houseSeen(h)) actors.push({house:h,y:h.y+48});
    // S4 does not have a late-stage art adapter. Pass the active B boss
    // through the existing tall-bamboo fade as well as the player.
    const parryCtl = bambooParryLive();
    const routeBosses = stageLabArt || parryCtl ? [] : null;
    if (oniBreachWall && nearView(oniBreachWall.x,oniBreachWall.y,160) &&
        (oniBreachWall.collapsedAt === undefined || elapsed-oniBreachWall.collapsedAt < .48))
      actors.push({oniBreachWall,y:oniBreachWall.y});
    if (oniPillarEnabled) {
      const pillar = enemies.find(e => e.hp > 0 && e.oniPillar)?.oniPillar;
      if (pillar && nearView(pillar.x,pillar.y,160)) actors.push({oniPillar:pillar,y:pillar.y});
    }
    if (oniDuel) for (const e of oniDuel.audience) {
      if (nearView(e.x,e.y)) actors.push({spectator:e,y:e.y+19});
    }
    for (const e of enemies) if (nearView(e.x,e.y)) {
      const sakuraPose = guardianMotion?.frame(e,elapsed) || princessMotion?.frame(e,elapsed) ||
        (e.hazard?.r5 || e.v3Clones?.length || e.trialClone ? null : tenguMotion?.frame(e,elapsed));
      const foot = sakuraPose ? 44/tiltK() : e.type==="boss" ? 44 : e.type==="mis" ? 27 : 19;
      actors.push({enemy:e,y:e.y+foot,sakuraPose});
      if (routeBosses && e.type === "boss" && e.hp > 0) routeBosses.push(e);
    }
    const bambooArt = STAGE.id === "bamboo-maze" && window.BAMBOO_ART;
    if (bambooArt) for (const shoot of bambooArt.liveShootBursts(elapsed)) {
      if (nearView(shoot.x, shoot.y, shoot.rx * 3)) actors.push({ bambooShoot: shoot, y: shoot.y });
    }
    for (const l of LAMPS) if (nearView(l.x,l.y)) actors.push({lamp:l,y:l.y+8});
    actors.push({player:P,y:P.y});
    if (shikigami && WL.shikigami > 0) {
      for (const companion of shikigami.bodies())
        if (nearView(companion.x,companion.y)) actors.push({companion,y:companion.y});
      for (const companion of shikigami.effects())
        if (nearView(companion.x,companion.y)) actors.push({companion,y:companion.y+1});
    }
    if (expansionView) for (const effect of expansionEffects) {
      if (effect.ground || effect.foreground) continue;
      if (effect.id === "spider_silk")
        paintExpansion(effect);
      else actors.push({expansionEffect:effect,y:effect.depth ?? effect.y});
    }
    // Insertion order breaks depth ties exactly as before.
    const routePropMargin = STAGE.id === "snow-temple" ? 270 : STAGE.id === "hyakki-kyoto" ? 390 : 650;
    for (const chunk of activeChunks) {
      const decor = chunk.decor;
      if (!sakuraStage) {
        const y = chunk.y+chunk.h/2+36;
        if (decor?.torii && nearView(chunk.x+chunk.w/2,y,140)) actors.push({torii:chunk,y});
        if (decor?.sakuraTrees) for (const tree of decor.sakuraTrees) {
          if (nearView(tree.x,tree.y,140)) actors.push({tree,y:tree.y});
        }
      }
      if (decor?.ancientSakura) for (const tree of decor.ancientSakura) {
        if (houseSeen(tree)) actors.push({ancient:tree,y:tree.y});
      }
      if (sakuraStage && decor?.stage3Props) for (const prop of decor.stage3Props) {
        if (nearView(prop.x,prop.y,160)) actors.push({sakuraProp:prop,y:prop.y});
      }
      if (chunk.routeProps) for (const prop of chunk.routeProps) {
        if (!nearView(prop.x,prop.y,routePropMargin)) continue;
        actors.push({routeProp:prop,y:prop.y});
      }
      // S4 V0.9-C: deterministic no-collision background bamboo (visual
      // routeProps only; never added to chunk.obstacles/colliders).
      if (STAGE.id === "bamboo-maze" && window.BAMBOO_ART?.forestActive?.()) {
        for (const prop of window.BAMBOO_ART.backgroundForChunk(chunk.cx, chunk.cy, chunk)) {
          if (nearView(prop.x, prop.y, routePropMargin)) actors.push({routeProp:prop, y:prop.y});
        }
      }
      if (STAGE.id === "rain-port" && decor?.port?.props) for (const prop of decor.port.props) {
        if (prop.kind==='boat') continue; // spatial waterfront owns boat placement
        if (nearView(prop.x,prop.y,160) && !RENDERER.portPropCoversAnswer?.(prop,portPads)) actors.push({port:prop,y:prop.y});
      }
    }
    actors.sort((a, b) => a.y - b.y);
    const batchCActors = isBatchCCandidate();
    const reviewBoss = oniB3 && oniDuel?.boss;
    const basicClip = reviewBoss?.hazard?.kind === "oniBasic" && (reviewBoss.hazard.move.halfAngle>.5 ? "sweep" : "cleave");
    const recoveryFocus = oniRecoveryBoss() || (basicClip && (oniB3 === "all" || oniB3 === basicClip) ? reviewBoss : null);
    for (const actor of actors) {
      if (actor.enemy?.hazard?.princess && actor.enemy.hazard.phase === "vanish") continue;
      portPerf?.pass(actor.enemy ? "enemies" : "sceneryActors");
      if (STAGE.id==='rain-port' && actor.house) {
        const h=actor.house,foot=h.y+48;
        const shadowWidth=Math.round((h.bType==='port_fishmonger'?201:187)*.42);
        const split=spatial.portHouseFinish && RENDERER.drawHouse(h,P.y,P.x,recoveryFocus,spatial.portHouseArt,(image,w,height,alpha,localFade)=>{
          // Match legacy upright pivot at h.y+46, including its 2px foot offset.
          const z=foot+2*(1/tiltK()-1);
          spatial.sprite(h,h.x,z,actor.y,image,{dx:-w/2,dy:-height,dw:w,dh:height},{kind:'port-house-art',alpha,localFade});
          if (batchCActors) {
            spatial.shadow(h.x,foot-2,w*.46,13,.34);
            spatial.shadow(h.x,foot-2,w*.35,7.5,.44);
          } else {
            spatial.shadow(h.x,foot-2,w*.48,17,.35);
            spatial.shadow(h.x,foot-3,w*.36,8,.32);
          }
        });
        if(!split){
          if (batchCActors) {
            spatial.shadow(h.x,foot,shadowWidth*1.10,13,.34);
            spatial.shadow(h.x,foot,shadowWidth*.83,7.5,.44);
          } else spatial.shadow(h.x,foot,shadowWidth,12,.38);
        }
        const nearRoof=Math.abs(h.x-P.x)<125 && Math.abs(foot-P.y)<500;
        const houseRevision=(window.getS2Buildings?.()||[]).map(b=>b.id+':'+b._img?.naturalWidth).join('|')+'|'+spatial.portHouseRevision;
        const revision=houseRevision+(nearRoof?`:${P.x},${P.y}`:':clear');
        if(split) local('port-house-sign',pass.actor,h,h.x,foot,actor.y,[-90,-40,180,96],()=>upright(h.x,h.y+46,()=>RENDERER.drawHouse(h,P.y,P.x,recoveryFocus,spatial.portHouseArt,'sign')),null,`port-house-sign:${h.x},${h.y}`,houseRevision);
        else local('port-house',pass.actor,h,h.x,foot,actor.y,[-180,-340,360,420],()=>upright(h.x,h.y+46,()=>RENDERER.drawHouse(h,P.y,P.x,recoveryFocus,spatial.portHouseArt)),null,`port-house:${h.x},${h.y}`,revision);
      } else if (STAGE.id==='rain-port' && actor.port) {
        const p=actor.port;
        local('port-prop',pass.actor,p,p.x,p.y,actor.y,[-145,-280,290,320],()=>RENDERER.drawPortProp(p,P.y),null,`port-prop:${p.kind}:${p.x},${p.y}`,`${p.kind}:${window.PORT_ART?.[p.kind]?.naturalWidth||0}`);
      } else if (sakuraStage && actor.house) {
        const placed = RENDERER.publishSakuraHouse(spatial, actor.house);
        if (placed?.title) local("sakura-sign", pass.actor, actor.house, actor.house.x, actor.house.y + 48, actor.y,
          [-96, -48, 192, 96], () => upright(actor.house.x, actor.house.y + 46, () => RENDERER.drawHouse(actor.house, P.y, null, null, null, "sign")),
          null, `sakura-sign:${actor.house.bType}:${actor.house.x},${actor.house.y}`, actor.house.bType);
      } else if (sakuraStage && (actor.forest || actor.ancient || actor.sakuraProp)) {
        RENDERER.publishSakuraScenery(spatial, actor, readingPads);
      } else if (STAGE.id==='spirit-ferry' && actor.routeProp) {
        RENDERER.publishFerryProp(spatial, actor.routeProp, P, routeBosses, readingPads,
          {candidate: spatial.ferryR2Candidate === true});
      } else if (STAGE.id==='spirit-ferry' && actor.house) {
        const placed = RENDERER.publishFerryHouse(spatial, actor.house, P,
          {candidate: spatial.ferryR2Candidate === true});
        if (!placed || placed.pending) spatial.unsupported("ferry house art loading");
        else if (placed.title) local("ferry-sign", pass.actor, actor.house, actor.house.x, placed.foot, actor.y,
          [-96, -48, 192, 96], () => upright(actor.house.x, actor.house.y + 46, () =>
            RENDERER.paintHouseSign(placed.title, actor.house.x, placed.foot + 23 - Math.round(placed.bh * (12 / 174)))),
          null, `ferry-sign:${actor.house.bType}:${actor.house.x},${actor.house.y}`, actor.house.bType);
      } else if (STAGE.id==='yomi' && actor.routeProp) {
        RENDERER.publishYomiProp(spatial, actor.routeProp, P, routeBosses, readingPads,
          actor.routeProp.kind === "yomi-moon" ? 1 - victoryDawn() : 1,
          {candidate: spatial.yomiR2Candidate === true});
      } else if (STAGE.id==='yomi' && actor.house) {
        const placed = RENDERER.publishYomiHouse(spatial, actor.house, P,
          {candidate: spatial.yomiR2Candidate === true});
        if (!placed || placed.pending) spatial.unsupported("yomi house art loading");
        else if (placed.title) local("yomi-sign", pass.actor, actor.house, actor.house.x, placed.foot, actor.y,
          [-96, -48, 192, 96], () => upright(actor.house.x, actor.house.y + 46, () =>
            RENDERER.paintHouseSign(placed.title, actor.house.x, placed.foot + 23 - Math.round(placed.bh * (12 / 174)))),
          null, `yomi-sign:${actor.house.bType}:${actor.house.x},${actor.house.y}`, actor.house.bType);
      } else if (STAGE.id==='snow-temple' && actor.routeProp) {
        RENDERER.publishSnowProp(spatial, actor.routeProp, P, routeBosses, readingPads,
          {wideFade: spatial.snowR2Candidate === true, candidate: spatial.snowR2Candidate === true});
      } else if (STAGE.id==='snow-temple' && actor.house) {
        const placed = RENDERER.publishSnowHouse(spatial, actor.house, P,
          {candidate: spatial.snowR2Candidate === true});
        if (!placed || placed.pending) spatial.unsupported("snow house art loading");
        else if (placed.title) local("snow-sign", pass.actor, actor.house, actor.house.x, placed.foot, actor.y,
          [-96, -48, 192, 96], () => upright(actor.house.x, actor.house.y + 46, () =>
            RENDERER.paintHouseSign(placed.title, actor.house.x, placed.foot + 23 - Math.round(placed.bh * (12 / 174)))),
          null, `snow-sign:${actor.house.bType}:${actor.house.x},${actor.house.y}`, actor.house.bType);
      } else if (STAGE.id==='hyakki-kyoto' && actor.routeProp) {
        RENDERER.publishKyotoProp(spatial, actor.routeProp, P, routeBosses, readingPads,
          {wideFade: spatial.kyotoR2Candidate === true});
      } else if (STAGE.id==='hyakki-kyoto' && actor.house) {
        const placed = RENDERER.publishKyotoHouse(spatial, actor.house, P,
          {candidate: spatial.kyotoR2Candidate === true});
        if (!placed || placed.pending) spatial.unsupported("kyoto house art loading");
        else if (placed.title) local("kyoto-sign", pass.actor, actor.house, actor.house.x, placed.foot, actor.y,
          [-96, -48, 192, 96], () => upright(actor.house.x, actor.house.y + 46, () =>
            RENDERER.paintHouseSign(placed.title, actor.house.x, placed.foot + 23 - Math.round(placed.bh * (12 / 174)))),
          null, `kyoto-sign:${actor.house.bType}:${actor.house.x},${actor.house.y}`, actor.house.bType);
      } else if (STAGE.id==='bamboo-maze' && actor.routeProp) {
        RENDERER.publishBambooProp(spatial, actor.routeProp, P, routeBosses, readingPads);
      } else if (STAGE.id==='bamboo-maze' && actor.house) {
        const placed = RENDERER.publishBambooHouse(spatial, actor.house);
        if (!placed || placed.pending) spatial.unsupported("bamboo house art loading");
        else if (placed.title) {
          const signX = placed.centerX ?? actor.house.x;
          local("bamboo-sign", pass.actor, actor.house, signX, placed.foot, actor.y,
            [-96, -48, 192, 96], () => upright(signX, actor.house.y + 46, () =>
              RENDERER.paintHouseSign(placed.title, signX, placed.foot + 23 - Math.round(placed.bh * (12 / 174)))),
            null, `bamboo-sign:${actor.house.bType}:${actor.house.x},${actor.house.y}`, actor.house.bType);
        }
      } else if (actor.house) {
        const h=actor.house, foot=h.y+48;
        const kind=h.bType==="house_shrine"?"shrine":h.bType==="house_tavern"||h.bType==="house_machiya_tall"?"building":"shop";
        const image=window.ART[h.bType] || window.ART.house_shop;
        if (!image?.naturalWidth) {spatial.unsupported("house art loading");continue;}
        const w=kind==="shrine"?158:kind==="building"?175:166;
        const height=Math.round(w*image.naturalHeight/image.naturalWidth*1.06);
        const behind=(foot-P.y)*tiltK();
        const overlapAmt=clamp(Math.min((w*.5-Math.abs(h.x-P.x))/22,(height+18-behind)/24,behind/12),0,1);
        let alpha=1-.58*overlapAmt;
        let bossBehind=0,bossAmt=0;
        if (recoveryFocus && foot>recoveryFocus.y+44) {
          bossBehind=(foot-recoveryFocus.y)*tiltK();
          const overlap=Math.min((w/2+72-Math.abs(h.x-recoveryFocus.x))/22,
            (height+48-bossBehind)/24);
          bossAmt=clamp(overlap,0,1);
          alpha=Math.min(alpha,1-.77*bossAmt);
        }
        let localFade=null;
        if (batchCActors && (overlapAmt>0 || bossAmt>0)) {
          const useBoss=bossAmt>overlapAmt;
          const fx=useBoss?recoveryFocus.x:P.x, fb=useBoss?bossBehind:behind;
          localFade={u:.5+(fx-h.x)/w,v:(fb+(useBoss?56:40))/height,ru:(useBoss?96:78)/w,aspect:height/w,
            strength:useBoss?.77*bossAmt:.72*overlapAmt};
          alpha=1;
        }
        if (batchCActors) {
          spatial.shadow(h.x,foot,w*.46,13,.34);
          spatial.shadow(h.x,foot,w*.35,7.5,.44);
        }
        spatial.sprite(h,h.x,foot,foot,image,{dw:w,dh:height},{kind,alpha,localFade,key:`${h.bType}:${h.x},${h.y}`});
        local("label",pass.actor,h,h.x,foot+27,foot,[-72,-22,144,64],
          ()=>upright(h.x,foot,()=>RENDERER.paintNightHouseSign(h,height)),null,`sign:${h.bType}:${height}:${h.x},${foot}`);
      } else if ((actor.tree || actor.torii || actor.lamp)) {
        const prop=actor.tree||actor.lamp||actor.torii;
        const x=actor.torii?prop.x+prop.w/2:prop.x, y=actor.y;
        const kind=actor.lamp?"prop_lantern":actor.torii?"prop_torii":"prop_sakura";
        const image=window.ART[kind],w=actor.lamp?44:actor.torii?150:114;
        if (image?.naturalWidth) spatial.sprite(prop,x,y,y,image,{dw:w,dh:w*image.naturalHeight/image.naturalWidth},
          {kind:"scenery",key:`${kind}:${x},${y}`});
      } else if (actor.enemy && actor.enemy.type!=="boss" && (sakuraStage ? (!(actor.enemy.type==="mis" && actor.enemy.w) && !actor.enemy.freezeT) : true)) {
        const e=actor.enemy, r=e.type==="mis"?32:22;
        const eAnchor = e.y+(actor.y-e.y)/tiltK();
        if (batchCActors) {
          spatial.shadow(e.x,eAnchor,r*1.06,r*.40,.34);
          spatial.shadow(e.x,eAnchor,r*.72,r*.24,.44);
        } else spatial.shadow(e.x,eAnchor,r,r*.4,.33);
        const feared=wolfMeteorVersion()>=3 && shikigami.isFeared(e);
        const armored=wolfMeteorVersion()>=3 && shikigami.armorMultiplier(e)>1;
        RENDERER.drawMonster(e,P,elapsed,spatial,null,feared?Math.sin(elapsed*80+(e.wob||0))*2:0);
        if(feared||armored)spatial.drawImages("wolf-marks",pass.actor,actor.y,target=>{
          target.globalAlpha=e.vanish==null?1:clamp(e.vanish,0,1);
          window.VIEWPORT.upright(target,e.x,e.y,()=>
            shikigami.paintMarks(target,shikigamiArt.hound,e,feared,armored,wolfMeteorVersion()>=3.1));
        });
        if(!sakuraStage && e.type==="mis" && e.w) {
          const iconReady = window.DELIVERY_ICON_ART?.imageFor?.(e.w)?.naturalWidth ? 1 : 0;
          local("mis-badge",pass.actor,null,e.x,e.y,actor.y,[-160,-132,320,64],
            ()=>upright(e.x,e.y,()=>RENDERER.drawMisBadge?.(ctx,e)),null,
            "mis-badge:"+e.w.jp+"="+e.w.zh,"v1:"+iconReady);
        }
        if(!sakuraStage && e.freezeT>0) {
          local("ice-overlay",pass.actor,null,e.x,e.y,actor.y,[-64,-108,128,128],
            ()=>upright(e.x,e.y,()=>SKILLFX.paint(ctx,"ice",5,{x:e.x,y:e.y,boss:false})),null,
            "ice-overlay:mob","v1");
        }

      } else if(actor.enemy?.lion95&&!actor.enemy.dying){
        window.M7?.lion(actor.enemy,P,spatial,actor.y,44/tiltK(),elapsed);
        if(actor.enemy.shield)upright(actor.enemy.x,actor.enemy.y,()=>RENDERER.drawBossSeal(actor.enemy,elapsed));

      } else if(actor.enemy?.cat8){
        window.M7_CAT.publish(actor.enemy,P,spatial,actor.y,44/tiltK());
        if(actor.enemy.shield)upright(actor.enemy.x,actor.enemy.y,()=>RENDERER.drawBossSeal(actor.enemy,elapsed));
      } else if (actor.enemy && ["stone-lion","lantern-monk"].includes(actor.enemy.trialBoss?.id)
          && window.BOSS_ROSTER_TRIAL.sprite(actor.enemy)) {
        const e=actor.enemy;
        const bAnchor = e.y+(actor.y-e.y)/tiltK();
        if (batchCActors) {
          spatial.shadow(e.x,bAnchor,52*1.06,52*.40,.34);
          spatial.shadow(e.x,bAnchor,52*.72,52*.24,.44);
        } else spatial.shadow(e.x,bAnchor,52,52*.4,.33);
        RENDERER.drawMonster(e,P,elapsed,spatial,(image,box,pose)=>
          spatial.sprite(e,e.x,e.y+pose.bob/tiltK(),actor.y,image,box,
            {...pose,alpha:pose.alpha*(e.vanish??1),kind:"charge-light",pass:pass.actor,blend:"lighter"}));
        if ((e.shield && !e.dying) || e.freezeT>0 || shikigami.armorMultiplier(e)>1) {
          local("boss-detail",pass.actor,e,e.x,e.y,actor.y,[-145,-186,290,255],()=>upright(e.x,e.y,()=>{
            ctx.globalAlpha*=e.vanish??1;
            if(e.shield && !e.dying) RENDERER.drawBossSeal(e,elapsed);
            if(e.freezeT>0) SKILLFX.paint(ctx,"ice",5,{x:e.x,y:e.y,boss:true});
            if(shikigami.armorMultiplier(e)>1) shikigami.paintMarks(ctx,shikigamiArt.hound,e,false,true,true);
          }));
        }
      } else if (actor.companion) {
        const e=actor.companion, opacity=job?.reading || (e.phase && bossWarningVisible) ? .2
          : e.phase && dist(e,P)<145 ? .42 : 1;
        spatial.shadow(e.x,e.y,28,11,.33);
        if(e.howlT>0) spatial.drawImages("shikigami-howl",pass.decal,actor.y,
          target=>shikigami.paintHowl(target,shikigamiArt[e.species],e,opacity));
        spatial.drawImages("shikigami",pass.actor,actor.y,target=>
          window.VIEWPORT.upright(target,e.x,e.y,()=>shikigami.paint(target,shikigamiArt[e.species],opacity,e)));
      } else if ((actor.enemy || actor.spectator || actor.oniPillar || actor.oniBreachWall)) {
        const e=actor.enemy||actor.spectator||actor.oniPillar||actor.oniBreachWall;
        const boss=e.type==="boss", r=boss?52:28;
        const foot=actor.sakuraPose ? 44 : actor.y-e.y,anchor=e.y+foot/tiltK();
        if(!e.harborHidden){
          if(actor.oniPillar && STAGE.id==="night-town" && isBatchBCandidate()) RENDERER.drawPillarShadow?.(e,spatial);
          else {
            const liftK = e.rainLift > 0 ? Math.min(1, e.rainLift / 440) : 0;
            const sr = r * (1 - 0.62 * liftK), sa = 1 - 0.62 * liftK;
            if (batchCActors) {
              spatial.shadow(e.x,anchor,sr*1.06,sr*.40,.34*sa);
              spatial.shadow(e.x,anchor,sr*.72,sr*.24,.44*sa);
            } else spatial.shadow(e.x,anchor,sr,sr*.4,.33*sa);
          }
        }
        const sealDetail=()=>{ if(e.shield&&!e.dying) local("boss-detail",pass.actor,e,e.x,e.y,actor.y,[-145,-186,290,255],()=>upright(e.x,e.y,()=>{ctx.globalAlpha*=e.vanish??1;RENDERER.drawBossSeal(e,elapsed);})); };
        const harborPose=boss&&window.HARBOR_BOSS_MOTION?.frame(e,elapsed);
        if(harborPose&&!e.freezeT&&!shikigami.isFeared(e)&&shikigami.armorMultiplier(e)<=1){
          const {img,col,row,size,ax,ay}=harborPose;
          const facing=Number.isFinite(e.faceAng)?Math.cos(e.faceAng)>=0:P.x>=e.x;
          const mirror=facing?-1:1;
          const poseFoot=harborPose.move==="stalk"?0:foot;
          spatial.sprite(e,e.x,e.y,actor.y,img,{dx:-ax,dy:poseFoot-ay,dw:size,dh:size,
            u:col*.5,v:row*.25,uw:.5,vh:.25},
            {kind:"boss",phase:harborPose.move,scaleX:mirror,alpha:e.vanish??1,white:e.flash>0?.7:0});
          sealDetail();
          continue;
        }
        const tidePose=boss&&window.TIDE_CRAB_MOTION?.frame(e,elapsed);
        if(tidePose&&!e.freezeT&&!shikigami.isFeared(e)&&shikigami.armorMultiplier(e)<=1){
          // Source faces right; mirror the harbor box convention (UV flip + anchor-exact dx).
          const tbox=window.TIDE_CRAB_MOTION.box(tidePose,e.trialBoss?.height||208,foot);
          const facing=Number.isFinite(e.faceAng)?Math.cos(e.faceAng)>=0:P.x>=e.x;
          const mirror=facing?1:-1;
          spatial.sprite(e,e.x,e.y,actor.y,tidePose.img,
            {dx:tbox.dx,dy:tbox.dy,dw:tbox.dw,dh:tbox.dh,u:0,v:0,uw:1,vh:1},
            {kind:"boss",phase:tidePose.move,scaleX:mirror,alpha:e.vanish??1,white:e.flash>0?.7:0});
          sealDetail();
          continue;
        }
        const princessPose=boss&&window.SHIPWRECK_PRINCESS_MOTION?.frame(e,elapsed);
        if(princessPose&&!e.freezeT&&!shikigami.isFeared(e)&&shikigami.armorMultiplier(e)<=1){
          const pbox=window.SHIPWRECK_PRINCESS_MOTION.box(princessPose,e.trialBoss?.height||155,foot);
          const facing=Number.isFinite(e.faceAng)?Math.cos(e.faceAng)>=0:P.x>=e.x;
          const mirror=facing?1:-1;
          spatial.sprite(e,e.x,e.y,actor.y,princessPose.img,
            {dx:pbox.dx,dy:pbox.dy,dw:pbox.dw,dh:pbox.dh,u:0,v:0,uw:1,vh:1},
            {kind:"boss",phase:princessPose.move,scaleX:mirror,alpha:e.vanish??1,white:e.flash>0?.7:0});
          sealDetail();
          continue;
        }
        const boarPose=boss&&window.BAMBOO_BOAR_MOTION?.frame(e,elapsed);
        if(boarPose&&!e.freezeT){
          const bbox2=window.BAMBOO_BOAR_MOTION.box(boarPose,e.trialBoss?.height||206,foot);
          const facing=Number.isFinite(e.faceAng)?Math.cos(e.faceAng)>=0:P.x>=e.x;
          const mirror=e.hazard?.r4 ? e.hazard.mirror : facing?1:-1;
          const feared=wolfMeteorVersion()>=3 && shikigami.isFeared(e);
          const armored=wolfMeteorVersion()>=3 && shikigami.armorMultiplier(e)>1;
          // Body stays a direct GPU sprite; fear/armor are independent local
          // detail, never a reason to repaint the whole boss raster.
          spatial.sprite(e,e.x+(feared?Math.sin(elapsed*80+(e.wob||0))*2:0),e.y,actor.y,boarPose.img,
            {dx:bbox2.dx,dy:bbox2.dy,dw:bbox2.dw,dh:bbox2.dh,u:0,v:0,uw:1,vh:1},
            {kind:"boss",phase:boarPose.move,scaleX:mirror,alpha:e.vanish??1,white:e.flash>0?.7:0});
          sealDetail();
          if(feared||armored)local("boss-detail",pass.actor,e,e.x,e.y,actor.y,[-145,-186,290,255],()=>upright(e.x,e.y,()=>{ctx.globalAlpha*=e.vanish??1;shikigami.paintMarks(ctx,shikigamiArt.hound,e,feared,armored,wolfMeteorVersion()>=3.1);}));
          continue;
        }
        const witchPose=boss&&window.INK_BAMBOO_WITCH_MOTION?.frame(e,elapsed);
        if(witchPose&&!e.freezeT){
          const wbox=window.INK_BAMBOO_WITCH_MOTION.box(witchPose,e.trialBoss?.height||147,foot);
          const facing=Number.isFinite(e.faceAng)?Math.cos(e.faceAng)>=0:P.x>=e.x;
          const mirror=facing?1:-1;
          const feared=wolfMeteorVersion()>=3 && shikigami.isFeared(e);
          const armored=wolfMeteorVersion()>=3 && shikigami.armorMultiplier(e)>1;
          spatial.sprite(e,e.x+(feared?Math.sin(elapsed*80+(e.wob||0))*2:0),e.y,actor.y,witchPose.img,
            {dx:wbox.dx,dy:wbox.dy,dw:wbox.dw,dh:wbox.dh,u:0,v:0,uw:1,vh:1},
            {kind:"boss",phase:witchPose.move,scaleX:mirror,alpha:e.vanish??1,white:e.flash>0?.7:0});
          sealDetail();
          if(feared||armored)local("boss-detail",pass.actor,e,e.x,e.y,actor.y,[-145,-186,290,255],()=>upright(e.x,e.y,()=>{ctx.globalAlpha*=e.vanish??1;shikigami.paintMarks(ctx,shikigamiArt.hound,e,feared,armored,wolfMeteorVersion()>=3.1);}));
          continue;
        }
        const spiderPose=boss&&window.KYOTO_CROSSROADS_MOTION?.frame(e,elapsed);
        if(spiderPose&&!e.freezeT&&!shikigami.isFeared(e)&&shikigami.armorMultiplier(e)<=1){
          const sbox=window.KYOTO_CROSSROADS_MOTION.box(spiderPose,e.trialBoss?.height||219,foot);
          const facing=Number.isFinite(e.faceAng)?Math.cos(e.faceAng)>=0:P.x>=e.x;
          const mirror=facing?1:-1;
          spatial.sprite(e,e.x,e.y,actor.y,spiderPose.img,
            {dx:sbox.dx,dy:sbox.dy,dw:sbox.dw,dh:sbox.dh,u:0,v:0,uw:1,vh:1},
            {kind:"boss",phase:spiderPose.move,scaleX:mirror,alpha:e.vanish??1,white:e.flash>0?.7:0});
          sealDetail();
          continue;
        }
        const bearPose=boss&&window.SNOW_BEAR_MOTION?.frame(e,elapsed);
        if(bearPose&&!e.freezeT&&!shikigami.isFeared(e)&&shikigami.armorMultiplier(e)<=1){
          const bbox3=window.SNOW_BEAR_MOTION.box(bearPose,e.trialBoss?.height||259,foot);
          const facing=Number.isFinite(e.faceAng)?Math.cos(e.faceAng)>=0:P.x>=e.x;
          const mirror=facing?1:-1;
          spatial.sprite(e,e.x,e.y,actor.y,bearPose.img,
            {dx:bbox3.dx,dy:bbox3.dy,dw:bbox3.dw,dh:bbox3.dh,u:0,v:0,uw:1,vh:1},
            {kind:"boss",phase:bearPose.move,scaleX:mirror,alpha:e.vanish??1,white:e.flash>0?.7:0});
          sealDetail();
          continue;
        }
        const lionPose=boss&&window.FERRY_LION_MOTION?.frame(e,elapsed);
        if(lionPose&&!e.freezeT&&!shikigami.isFeared(e)&&shikigami.armorMultiplier(e)<=1){
          const lbox=window.FERRY_LION_MOTION.box(lionPose,240,foot);
          const facing=Number.isFinite(e.faceAng)?Math.cos(e.faceAng)>=0:P.x>=e.x;
          const mirror=facing?1:-1;
          spatial.sprite(e,e.x,e.y,actor.y,lionPose.img,
            {dx:lbox.dx,dy:lbox.dy,dw:lbox.dw,dh:lbox.dh,u:0,v:0,uw:1,vh:1},
            {kind:"boss",phase:lionPose.move,scaleX:mirror,alpha:e.vanish??1,white:e.flash>0?.7:0});
          sealDetail();
          continue;
        }
        const samuraiPose=boss&&window.YOMI_GRAVE_SAMURAI_MOTION?.frame(e,elapsed);
        if(samuraiPose&&!e.freezeT&&!shikigami.isFeared(e)&&shikigami.armorMultiplier(e)<=1){
          const sabox=window.YOMI_GRAVE_SAMURAI_MOTION.box(samuraiPose,e.trialBoss?.height||154,foot);
          const facing=Number.isFinite(e.faceAng)?Math.cos(e.faceAng)>=0:P.x>=e.x;
          const mirror=facing?1:-1;
          spatial.sprite(e,e.x,e.y,actor.y,samuraiPose.img,
            {dx:sabox.dx,dy:sabox.dy,dw:sabox.dw,dh:sabox.dh,u:0,v:0,uw:1,vh:1},
            {kind:"boss",phase:samuraiPose.move,scaleX:mirror,alpha:e.vanish??1,white:e.flash>0?.7:0});
          sealDetail();
          continue;
        }
        const lordPose=boss&&window.YOMI_WORD_SOUL_CORE_MOTION?.frame(e,elapsed);
        if(lordPose&&!e.freezeT&&!shikigami.isFeared(e)&&shikigami.armorMultiplier(e)<=1){
          const lobox=window.YOMI_WORD_SOUL_CORE_MOTION.box(lordPose,e.trialBoss?.height||184,foot);
          const facing=Number.isFinite(e.faceAng)?Math.cos(e.faceAng)>=0:P.x>=e.x;
          const mirror=facing?1:-1;
          spatial.sprite(e,e.x,e.y,actor.y,lordPose.img,
            {dx:lobox.dx,dy:lobox.dy,dw:lobox.dw,dh:lobox.dh,u:0,v:0,uw:1,vh:1},
            {kind:"boss",phase:lordPose.move,scaleX:mirror,alpha:e.vanish??1,white:e.flash>0?.7:0});
          sealDetail();
          continue;
        }
        if (sakuraStage && boss && actor.enemy) {
          const feared=wolfMeteorVersion()>=3 && shikigami.isFeared(e);
          const armored=wolfMeteorVersion()>=3 && shikigami.armorMultiplier(e)>1;
          if (RENDERER.drawMonster(e,P,elapsed,spatial,null,feared?Math.sin(elapsed*80+(e.wob||0))*2:0,true,actor.sakuraPose)) {
            if (e.shield && !e.dying || feared || armored || e.freezeT>0) {
              local("sakura-boss-detail",pass.actor,e,e.x,e.y,actor.y,[-180,-220,360,310],()=>upright(e.x,e.y,()=>{
                ctx.globalAlpha *= e.vanish==null?1:clamp(e.vanish,0,1);
                if (e.shield && !e.dying) RENDERER.drawBossSeal(e,elapsed);
                if (feared || armored) shikigami.paintMarks(ctx,shikigamiArt.hound,e,feared,armored,wolfMeteorVersion()>=3.1);
                if (e.freezeT>0) SKILLFX.paint(ctx,"ice",5,{x:e.x,y:e.y,boss:true});
              }));
            }
            continue;
          }
        }
        const pilot=window.NIGHT_TOWN_BOSS_MOTION;
        const pose=boss && pilot?.frame(e,elapsed);
        if(pose && !pose.blendFrom && !["dash","recover_dash","spin","recover_spin","windup_spin"].includes(pose.state)
            && !pilot.phaseAura(e,elapsed) && !e.shield && !e.freezeT && e.hazard?.kind!=="charge"
            && shikigami.armorMultiplier(e)<=1) {
          const img=pose.img, size=256, angle=pose.angle??e.faceAng;
          const facing=Number.isFinite(angle)?Math.cos(angle)>=0:P.x>=e.x;
          spatial.sprite(e,e.x,e.y,actor.y,img,{dx:-128,dy:foot-232-(pose.lift||0),dw:size,dh:size,
            u:pose.col*size/img.naturalWidth,v:pose.row*size/img.naturalHeight,
            uw:size/img.naturalWidth,vh:size/img.naturalHeight},
            {kind:"boss",phase:pose.state,scaleX:facing?1:-1,alpha:e.vanish??1,white:e.flash>0?.7:0});
          continue;
        }
        // Frozen bamboo kings: motion select() fail-closes on freezeT, but
        // the roster/bamboo sprite is already a GPU-ready direct sprite.
        // Present-path it and paint ice as an independent local detail
        // instead of repainting the whole boss raster while frozen.
        if (boss && e.freezeT>0 && ["bamboo-boar","ink-bamboo-witch"].includes(e.trialBoss?.id)
            && (window.BOSS_ROSTER_TRIAL?.sprite(e) || window.BAMBOO_ART?.monster(e,elapsed,true))) {
          RENDERER.drawMonster(e,P,elapsed,spatial,null,0);
          sealDetail();
          local("boss-detail",pass.actor,e,e.x,e.y,actor.y,[-145,-186,290,255],()=>upright(e.x,e.y,()=>{ctx.globalAlpha*=e.vanish??1;SKILLFX.paint(ctx,"ice",5,{x:e.x,y:e.y,boss:true});}));
          continue;
        }
        const crop=boss?spatial.bossCrop(e,pose,e.x,anchor,foot,tiltK(),
          e.freezeT>0 || !!shikigami?.isFeared(e)):null;
        local(boss?"boss":"actor-detail",pass.actor,e,e.x,anchor,actor.y,
          crop?[crop.left,crop.top,crop.w,crop.h]:
          boss?[-394,-285-foot,788,370]:[-190,-190-foot,380,255],()=>{
          if (actor.oniBreachWall) upright(e.x,e.y,()=>window.NIGHT_TOWN_ONI_COMBAT.drawBreachWall(ctx,e,elapsed));
          else if (actor.oniPillar) upright(e.x,e.y,()=>window.NIGHT_TOWN_ONI_COMBAT.drawPillar(ctx,e,window.HD2D_V04R.pillarSampleTime(e,elapsed)));
          else {
            ctx.globalAlpha *= actor.spectator?.62:e.vanish==null?1:clamp(e.vanish,0,1);
            upright(e.x,e.y,()=>{
              const feared=wolfMeteorVersion()>=3 && shikigami.isFeared(e);
              const armor=wolfMeteorVersion()>=3 && shikigami.armorMultiplier(e)>1;
              if(feared){ctx.save();ctx.translate(Math.sin(elapsed*80+(e.wob||0))*2,0);}
              RENDERER.drawMonster(e,P,elapsed,null,(image,box,pose)=>
                spatial.sprite(e,e.x,e.y+pose.bob/tiltK(),actor.y,image,box,
                  {...pose,kind:"charge-light",pass:pass.actor,blend:"lighter"}));
              if(feared)ctx.restore();
              if(feared||armor)shikigami.paintMarks(ctx,shikigamiArt.hound,e,feared,armor,wolfMeteorVersion()>=3.1);
              if(e.freezeT>0) SKILLFX.paint(ctx,"ice",5,{x:e.x,y:e.y,boss});
            });
          }
        },e.hazard?.phase,null,actor.oniPillar?window.HD2D_V04R.pillarRevision(e,elapsed):null,crop);
      }
      else if (actor.bambooShoot) { if (spatial && window.M7_BOAR?.sortFix !== false && window.M7_BOAR?.publishShoot) window.M7_BOAR.publishShoot(spatial, actor.bambooShoot, elapsed); else bambooArt.paintShootBurst(ctx, actor.bambooShoot, elapsed); }
      else if (actor.expansionEffect) paintExpansion(actor.expansionEffect);
      else if (actor.player) {
        // Draw player AND its orbit flames at the player's actual ground-contact Y
        // in the actor depth-sort pass. Previously, when fire was equipped,
        // the player was painted AFTER every building, floating in front of roofs.
        const effSpeed = getEffectiveMoveSpeed();
        const frontFireballs = [];
        const paintOrbit = data => {
          const {x,y}=data;
          const paint=target=>window.VIEWPORT.upright(target,x,y,()=>SKILLFX.paint(target,"fire",WL.fire,data));
          if((window.skillVfxVariantArt?.("fire","orbit",WL.fire) ||
              window.skillVfxArt?.("fire",WL.fire) || window.ART.foxfire_ukiyoe?.naturalWidth)) {
            spatial.drawImages("foxfire",pass.actor,P.y,paint);
          } else local("foxfire",pass?.actor,P,x,y,P.y,[-130,-130,260,260],()=>paint(ctx));
        };
        if (batchCActors) {
          spatial.shadow(P.x,P.y+2,24,8.5,.34);
          spatial.shadow(P.x,P.y+2,17,5,.44);
        } else spatial.shadow(P.x,P.y+2,22,7,.32);

        if (WL.fire > 0 && !bambooSealed() && (bossCurseRemaining <= 0 || afterVictory)) {
          const fireSpec = resolveAttackSpec("fire", WL.fire, combatBuildState());
          const count = fireSpec.count;
          const rx = fireSpec.rx, ry = fireSpec.ry;
          let awaySlots = null;
          if (ghosts.length) {
            for (let gi = 0; gi < ghosts.length; gi++) {
              const p = ghosts[gi];
              if (p.fireAttack && p.life > 0 && p.level === WL.fire) {
                if (!awaySlots) awaySlots = new Set();
                awaySlots.add(p.slot);
              }
            }
          }
          for (let i = 0; i < count; i++) {
            if (awaySlots && awaySlots.has(i)) continue;
            const a = fAng + (i * 6.283) / count;
            const fx = P.x + Math.cos(a) * rx;
            const fy = P.y + Math.sin(a) * ry;
            const fireData = { x: fx, y: fy, ang: a, origin: P, orbitR: rx, orbitRy: ry, rx, ry, time: (afterVictory ? animElapsed : elapsed) + i * 0.2, orbit: true };
            // Larger world Y is nearer to the camera (not farther).
            if (fy < P.y) paintOrbit(fireData);
            else frontFireballs.push({ fx, fy, fireData });
          }
        }

        // The barrier preserves combat immunity time while pose animation keeps advancing.
        const combatBlink = job?.reading ? 0 : P.inv;
        if (job) {
          const facing=Math.abs(movement.x)>.05?Math.sign(movement.x):P.faceX||1;
          const crate=hiddenParcel();
          const x=crate?P.x-44*facing:cargo.x;
          const y=P.y+(crate?-70:cargo.y-P.y)/tiltK();
          local("cargo",pass?.actor,job,x,y,P.y,[-80,-84,160,168],
            ()=>upright(P.x,P.y,()=>drawCargo(movement)));
        }
        const poseOptions = {suppress: afterVictory || state === "won" || state === "lost", hurtStrength: lanternHitStrength,
          knockdownT: state === "lampout" && lampSeq ? lampSeq.t : null,
          victoryT: state === "victory" && victorySeq ? victorySeq.t : null};
        // A living Lab fall borrows only the pose clock, never either finale.
        const falling = parryCtl?.playerPhase && (state==="play" || state==="pause");
        if (falling) poseOptions.knockdownT=parryCtl.knockdownT;
        const paintPlayer=(target,combatBlink)=>RENDERER.drawPlayer(P, dashT > 0, combatBlink, pAnimElapsed,
          movement,b.shield||0,playerAttackPoseT>0,playerHurtPoseT>0,effSpeed,target,poseOptions);
        const blink=falling ? 0 : combatBlink;
        if (!RENDERER.spatialPlayerNeedsSheet(dashT>0,b.shield)) paintPlayer(spatial,blink);
        else local("player-detail",pass?.actor,P,P.x,P.y,P.y,[-220,-200,440,260],
          ()=>upright(P.x,P.y,()=>paintPlayer(null,blink)));
        for (const fb of frontFireballs) {
          paintOrbit(fb.fireData);
        }
      }
    }

    if(wolfMeteorVersion()>=3.1)shikigami.paintHowlWave(ctx,shikigamiArt.hound,true);

    if (cp) cp.actorsEnd=perfApi.clock();
    // 8. Weapon projectiles (after depth-sorted actors).
    if (portPerf) beginFx("skillProjectiles");
    if (expansionView) for (const effect of expansionEffects) if (effect.foreground) paintExpansion(effect);
    const reuseSkillSprites = !!spatial;
    const ofudaData=q=>({x:q.x,y:q.y,spin: elapsed * (q.stuck ? 4 : 16), age:q.t, life:q.stuck ? 1 : q.life,exitAlpha:1});
    const paintOfuda=q=>SKILLFX.paint(ctx,"boom",q.level??WL.boom,ofudaData(q));
    for(const q of proj){
      if(!nearView(q.x,q.y,140))continue;
      const p=reuseSkillSprites&&SKILLFX.ofudaProjectileSpec?.(q.level??WL.boom,ofudaData(q));
      if(p){
        // Same approved raster, sway, scale and opacity; no dynamic Canvas upload.
        if(p.a>0)spatial.sprite(null,p.x,q.y+(p.y-q.y)/tiltK(),q.y,p.image,
          {dx:-p.w/2,dy:-p.h/2,dw:p.w,dh:p.h,u:0,v:0,uw:1,vh:1},
          {pass:pass.air,kind:"ofuda",angle:p.ang,scaleX:p.sx,alpha:p.a});
      }else centered("ofuda",pass.air,q,q.x,q.y,102,()=>upright(q.x,q.y,()=>paintOfuda(q)));
    }
    // Lv5 burst art stays the main VFX. These sparks and smoke are only a
    // fleeting secondary motion layer, just like the approved Boss slam.
    for (const fx of boomLv5BurstFx) {
      if(!nearView(fx.x,fx.y,Math.max(160,fx.radius)))continue;
      const atlas=reuseSkillSprites&&SKILLFX.ofudaDebrisAtlas?.();
      if(atlas){
        for(const p of SKILLFX.ofudaDebrisParticles(fx)){
          const w=p.rx*64/30,h=p.ry*64/30;
          spatial.sprite(null,p.x,fx.y+(p.y-fx.y)/tiltK(),fx.y,atlas,
            {dx:-w/2,dy:-h/2,dw:w,dh:h,u:p.color/5,v:0,uw:.2,vh:1},
            {pass:pass.air,kind:"ofuda-debris",angle:p.angle,alpha:p.alpha});
        }
      }else centered("ofuda-debris",pass?.air,fx,fx.x,fx.y,Math.max(120,fx.radius),
        ()=>upright(fx.x,fx.y,()=>SKILLFX.drawOfudaDebris(ctx,fx)));
    }


    // 12.5 破魔靈針彈幕
    for(const p of ghosts)if(!p.dragon)
      centered("foxfire-flight",pass?.air,p,p.x,p.y,120,()=>upright(p.x,p.y,()=>SKILLFX.paint(ctx,"ghost",p.level??5,p)));
    for (const nd of needles) {
      const drawY = nd.y - (nd.visualOffsetY || 0);
      const rank=nd.level??WL.needle;
      const data={x:nd.x,y:drawY,ang:nd.ang ?? Math.atan2(nd.vy,nd.vx),frost:!!nd.frost};
      const {ang,frost}=data;
      const paint=()=>upright(nd.x,drawY,()=>SKILLFX.paint(ctx,"needle",rank,data));
      if (nearView(nd.x,drawY,175)) {
        const art=window.skillVfxArt?.("needle",rank) || window.ART?.[rank===5?"needle_ice_ukiyoe":"needle_hama_ukiyoe"];
        // Keep each rank and frost variant in one reusable texture. Only rotate the instance.
        const needle=reuseSkillSprites&&SKILLFX.needleSprite?.(rank,frost,art);
        if(needle){
          spatial.sprite(null,nd.x,drawY,drawY,needle,{dx:-110,dy:-110,dw:220,dh:220},{pass:pass.air,kind:"needle",angle:ang});
        }else{
          const revision=[rank,ang,frost,art?.currentSrc || art?.src,art?.naturalWidth].join(":");
          local("needle",pass.air,null,nd.x,drawY,drawY,[-110,-110,220,220],paint,null,null,revision);
        }
      }
    }

    // 13. 斬擊弧與結界擊中環 — impact rings belong to the ground plane.
    for (const r of rings) {
      const maxL = r.maxL || 0.32;
      const progress = 1 - (r.life / maxL);
      const curR = r.maxR ? (r.maxR * (0.35 + 0.65 * progress)) : r.r;
      const a = Math.max(0, r.life / maxL);
      centered("impact-ring",pass?.decal,r,r.x,r.y,Math.max(8,curR+6),()=>{
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = r.color || "#ffeb8c";
      ctx.lineWidth = 3 + (1 - progress) * 2;
      ctx.beginPath();
      ctx.arc(r.x, r.y, curR, 0, 6.28);
      ctx.stroke();
      if (r.maxR) {
        ctx.strokeStyle = `rgba(255, 255, 255, ${a * 0.7})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(r.x, r.y, curR * 0.75, 0, 6.28);
        ctx.stroke();
      }
      ctx.restore();
      });
    }

    if (portPerf) endFx();
    // 15.5 委託氣泡與接案標籤（最上層繪製，確保永不被建築、角色、怪物或陰影遮擋）
    for (const o of orders) {
      const h = o.from;
      const floatY = h.y - 128 + Math.sin(elapsed * 3.5 + h.phase) * 4 * liveMotion();
      const isTarget = (inter === o);

      ctx.save();uprightHere(h.x,h.y+46);
      const bw = 156, bh = 58;
      const bx = h.x - bw / 2;
      ctx.fillStyle = isTarget ? "#fffdf5" : "#f7f0df";
      ctx.beginPath();
      ctx.roundRect(bx, floatY, bw, bh, 8);
      ctx.fill();
      ctx.strokeStyle = isTarget ? "#ff8833" : "#8c724b";
      ctx.lineWidth = isTarget ? 3.5 : 2;
      ctx.stroke();

      // 金箔頂飾
      ctx.fillStyle = isTarget ? "#ff8833" : "#c29d5b";
      ctx.fillRect(bx, floatY, bw, 3.5);

      UI.drawPickupOrder(ctx, o, bx, floatY);

      // 剩餘時間條 (金黃至火紅)
      ctx.fillStyle = isTarget ? "#ff8833" : "#ffa726";
      ctx.fillRect(h.x - 63, floatY + 51, (126 * o.life) / 110, 3);
      ctx.restore();

      // 靠近町屋時顯示最短操作標籤；觸控版不出現鍵盤字樣。
      if (isTarget) {
        ctx.save();uprightHere(h.x,h.y+46);
        const tagY = floatY + 65;
        // 連接木札與按鍵標籤的雙金繩
        ctx.strokeStyle = "#d4af37";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(h.x - 26, floatY + 58);
        ctx.lineTo(h.x - 26, tagY);
        ctx.moveTo(h.x + 26, floatY + 58);
        ctx.lineTo(h.x + 26, tagY);
        ctx.stroke();

        // 金標本體
        ctx.fillStyle = "#ffeed4";
        ctx.beginPath();
        ctx.roundRect(h.x - 48, tagY, 96, 24, 6);
        ctx.fill();
        ctx.strokeStyle = "#ff8833";
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.textAlign = "center";
        ctx.fillStyle = "#1a1622";
        ctx.font = UI.readableFont(12, "900");
        ctx.fillText("取貨", h.x, tagY + 18);
        ctx.restore();
      }
    }

    ctx.restore();

    ctx.save();
    tiltWorld(cam,shakeOffset);
    if (portPerf) beginFx("particlesAir");
    FX.publishLayer(spatial,nearView,false);
    if (FX.stats().bolts>0) FX.draw(ctx,cam,view,false);
    if (portPerf) { endFx(); beginFx("skillAir"); }
    SKILLFX.drawArtFx?.(ctx, false,null,false,artFx(false));
    if (portPerf) endFx();
    if (!sakuraStage && !crowded) drawSanctuaryCanopy();
    if (portPerf) beginFx("skillForeground");
    // Purple flames must follow the damaged monster ABOVE the ground,
    // night lighting and the player's sanctuary canopy.
    spatial.drawImages("violet-impact",pass.air,null,g=>
      inkTrail.paintEnemyImpacts(g,inkTrailArt,(x,y,paint)=>window.VIEWPORT.upright(g,x,y,paint)));
    sealNail.paintPillar(ctx, sealNailArt, (x,y,paint)=>upright(x,y,paint), job?.reading ? .12 : 1);
    // 妖刀手繪刀氣屬於自發光前景：夜色遮罩後再合成，保持浮世繪青白與金色筆觸。
    for(const p of winds){
      const paint=()=>SKILLFX.paint(ctx,"wind",5,p,true);
      if (nearView(p.x,p.y,350)) {
        const art=window.skillVfxArt?.("katana",5) || window.ART?.katana_wave_ukiyoe;
        if(art?.naturalWidth && art.naturalHeight){
          spatial.drawImages("katana-wind",pass.air,p.y,target=>SKILLFX.paint(target,"wind",5,p,true),null,true);
          continue;
        }
        const revision=[p.ang,p.size,p.flipY,art?.currentSrc || art?.src,art?.naturalWidth].join(":");
        local("katana-wind",pass.air,null,p.x,p.y,p.y,[-240,-240,480,480],paint,null,null,revision);
      }
    }
    // 黑龍改由 HUD 上層合成，避免再次被羅盤、提燈及任務 UI 蓋住。
    // The projectile floats above the world, separate from the ground fire.
    for(const shot of dragonShots){
      if(!nearView(shot.x,shot.y,120))continue;
      // 飛行火球以核准 raster 為主體，不繪製橘圓、虛線或弧線替身。
      let art = null;
      const res = typeof window !== "undefined" ? window.STAGE_ART_RESOLVER : null;
      if (res && typeof res.getSharedArt === "function") {
        const meta = res.getSharedArt("skills", "fire", "dragon_fireball_l5");
        if (meta && meta.status === "APPROVED") {
          art = window.ART && (window.ART[meta.id] || window.ART.dragon_fireball_l5);
        }
      } else {
        art = window.ART?.dragon_fireball_l5;
      }
      if(art?.naturalWidth>0){
        spatial.sprite(shot,shot.x,shot.y,shot.y,art,{dx:-72,dy:-72,dw:144,dh:144},
          {kind:"dragon-shot",pass:pass.air,angle:shot.ang});
      }
    }
    RENDERER.drawSlashArcs(((s,paint,hasArt)=>{
      if(!nearView(s.x,s.y,s.radius*2.7))return;
      if(hasArt) spatial.drawImages("katana-slash",pass.air,s.y,target=>RENDERER.withPresentationContext(target,paint));
      else centered("katana-slash",pass.air,s,s.x,s.y,Math.min(470,s.radius*2.7),paint);
    }));
    // The remaining near slash uses the same time base as its combat start.
    const katanaVisualTime = elapsed + (victorySeq?.katanaCoastTime ?? 0);
    officialKatanaArt?.paint(ctx, katanaVisualTime, bossWarningVisible, ((image,x,y,angle,size,alpha,width=1,height=1)=>{
      spatial.sprite(null,x,y,y,image,{dx:-size*width/2,dy:-size*height/2,dw:size*width,dh:size*height},
        {pass:pass.decal,kind:"katana-ward",alpha,angle,height:.45});
    }));
    if (portPerf) { endFx(); beginFx("hazardOverlays"); }
    if (nightTownOniMoves) {
      for (const e of enemies) {
        const h = e.hazard;
        if (e.hp <= 0 || h?.kind !== "c3aSignature" || h.moves[h.index]?.type !== "oni-leap" ||
            (h.phase !== "active" && h.phase !== "recovery")) continue;
        const spot = h.marks[0];
        const age = h.t + (h.phase === "recovery" ? h.moves[h.index].active : 0);
        if (age < .50 && nearView(spot.x, spot.y, 240))
          local("oni-leap",pass?.air,e,spot.x,spot.y,spot.y,[-200,-205,400,245],
            ()=>RENDERER.drawNightTownLeapImpact(ctx,spot,age),h.phase);
      }
    }
    // Rain-port telegraph edges paint in the pre-actor ground pass above
    // (Canvas order / HD warning sheet); only the active tide crest and
    // washed gems remain in this after-actor pass, below captions/HUD.
    if (STAGE.id === "rain-port") {
      for (const e of hazardOwners) {
        const h=e.hazard;
        if(e.hp>0&&(h?.kind==="harborTsunami"||h?.kind==="harborChase")){
          if(h.phase!=="telegraph"){
            // Wave already published in the ground hazard layer above.
            // Washed XP remains readable on top of the water, with a short
            // trail made of the original gem raster and a final fade.
            for(const g of gems){
              const wash=g.harborWash;
              if(!wash||g.done||!nearView(g.x,g.y,100))continue;
              ctx.save();ctx.globalAlpha*=Math.min(1,wash.life/.22);
              for(let i=3;i>=1;i--){
                const x=g.x-wash.dx*i*24,y=g.y-wash.dy*i*24;
                ctx.save();ctx.globalAlpha*=.12*(4-i);
                upright(x,y,()=>RENDERER.drawSpiritGem({...g,x,y},elapsed));
                ctx.restore();
              }
              upright(g.x,g.y,()=>RENDERER.drawSpiritGem(g,elapsed));
              ctx.restore();
            }
          }
          continue;
        }
        if (!(e.hp>0 && h) || !hazardNearView(h,Math.max(620,(h.r||0)+110)))continue;
        if(h.phase==="active" && h.kind==="tide" && !usesHarborTideArt(h))
          RENDERER.drawPortTsunamiCrest?.(ctx,h,(x,y,paint)=>upright(x,y,paint));
      }
    }
    if (sakuraStage) {
      for (const e of enemies) {
        const h = e.hazard;
        if (e.type === "boss") bossTrials?.draw(e,ctx,spatial,visualElapsed,P,true);
        if (window.SAKURA_ENCOUNTERS?.drawAir?.(e,ctx,spatial,visualElapsed,P)) continue;
        if (h?.trial) continue;
        if (e.hp <= 0 || !h?.sakura || !nearView(h.x,h.y,Math.max(620,h.reach || 0,h.length || 0))) continue;
        if (h.kind === "tenguCombo") {
          for (const shot of h.shots) {
            const picture=RENDERER.tenguArcPicture(h,shot);
            if (!picture) continue;
            const [x,y,w,height]=picture.bounds;
            const k=tiltK();
            const paint=()=>RENDERER.drawTenguArc(ctx,h,shot,picture);
            local("tengu-arc",pass?.air,shot,h.x,h.y,h.y,[x,y*k,w,height*k],paint,"active",
              [shot.front,window.SAKURA_ART?.windBlade?.naturalWidth].join(":"));
          }
        } else if (h.kind === "tenguSweep" && h.phase === "active") {
          const r=h.reach;
          const ry=r*tiltK();
          local("tengu-sweep",pass?.air,h,h.x,h.y,h.y,[-r,-ry,r*2,ry*2],
            ()=>drawBossHazard(h,e,"impact"),h.phase,[h.t,window.SAKURA_ART?.windBlade?.naturalWidth].join(":"));
        } else if (h.phase === "active" || h.endingFrame || (h.princess && h.phase !== "recovery" && h.phase !== "telegraph")) {
          // Princess telegraph ground capsule + blade stamps already paint
          // in the warning pass below every actor; impact pass is active/vanish only.
          drawBossHazard(h, e, "impact");
        }
      }
    }
    if (window.STAGE_ROUTE_LAYOUTS?.[STAGE.id]) {
      ctx.save();
      for (const e of enemies) {
        const hazard = e.hazard;
        // Active-only foreground: telegraph ground cues (cut rails, stage-lab
        // raster/fallback outlines, DEV diagnostic zones, rush lane) paint in
        // the pre-actor ground pass so no warning art crosses any actor body,
        // including the source boss. The active bamboo-cut sweep and other
        // impact residue stay readable here.
        const mechCandidate = bossMechanicsGate && window.BOSS_MECHANICS?.isCandidateHazard?.(hazard) &&
          window.BOSS_MECHANICS.inferKey?.(hazard) !== "snowLion";
        if (e.hp > 0 && hazard && hazard.phase !== "telegraph" && !mechCandidate && isRouteLabHazard(hazard) &&
            (!isBambooGroundHazard(hazard) || (hazard.kind === "bambooCut" && hazard.phase !== "recovery")) &&
            nearView(hazard.x, hazard.y, 400)) drawBossHazard(hazard, e);
      }
      ctx.restore();
    }
    if (window.STAGE_ROUTE_LAYOUTS?.[STAGE.id]) {
      // Until the raster props are reviewed, show collision boundaries in the local lab.
      ctx.save();
      ctx.setLineDash([7, 6]);
      ctx.strokeStyle = "#b7c9a6"; ctx.lineWidth = 2;
      for (const s of solids) {
        if (!s.kind || !nearView((s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2, 160)) continue;
        if (s.kind === "kyoto-block" && RENDERER.routePropImage?.("kyoto-block-wall")) continue;
        if (s.kind === "ferry-water" && stageLabArt?.terrain(0)) continue;
        if (s.kind === "yomi-torii-foot" && stageLabArt?.image("torii")) continue;
        if (s.artRole && RENDERER.routePropImage?.(s.artRole)) continue;
        ctx.strokeRect(s.x0, s.y0, s.x1 - s.x0, s.y1 - s.y0);
      }
      ctx.restore();
    }
    ctx.restore();
    FX.drawFlash(ctx, viewBounds());
    if (portPerf) endFx();

    // 17. 櫻花雨與夜行幽火
    const motion = liveMotion();
    const sakuraMotionOff = STAGE.id === 'sakura-pass' && window.HD2D_V04R?.sakuraMotion?.() === false;
    const rasterPetals = sakuraStage && !sakuraMotionOff ? window.sakuraRasterPetals?.() : null;
    const petalScale = sakuraStage ? (rasterPetals ? 1.2 : 0) : 0.6;
    const fireflyScale = sakuraStage ? 0 : 0.6;
    RENDERER.setSakuraPetalBoost?.(!!rasterPetals);
    if (portPerf) beginFx("atmosphere");
    RENDERER.drawAtmosphere(visualElapsed, Math.round((STAGE_VISUAL.petals ?? 0) * petalScale * motion * (sakuraMotionOff ? 0 : 1)),
      Math.round((STAGE_VISUAL.fireflies ?? 0) * fireflyScale * motion), rain ? rainVisualTime : null,rasterPetals);
    if (portPerf) endFx();

    // 敵方火彈自發光，放在夜色與雨霧之上，避免遠距離攻擊被壓暗。
    if (portPerf) beginFx("enemyBullets");
    ctx.save();
    tiltWorld(cam,shakeOffset);
    const stageProjectile = stageLabArt?.image("projectile");
    const paintEnemyShot = eb => upright(eb.x,eb.y,()=>{
      if (stageProjectile) {
        ctx.save();
        ctx.translate(eb.x, eb.y);
        ctx.rotate(Math.atan2(eb.vy * tiltK(), eb.vx));
        ctx.drawImage(stageProjectile, -22, -10, 38, 20);
        ctx.restore();
        return;
      }
      if (STAGE.id === "rain-port" && isBatchCCandidate()) {
        ctx.fillStyle = "rgba(16, 10, 26, 0.90)";
        ctx.beginPath();ctx.arc(eb.x, eb.y, 10.5, 0, 6.28);ctx.fill();
        ctx.fillStyle = "#d95be6";
        ctx.beginPath();ctx.arc(eb.x, eb.y, 7.8, 0, 6.28);ctx.fill();
        ctx.fillStyle = "#fff2fa";
        ctx.beginPath();ctx.arc(eb.x, eb.y, 3.2, 0, 6.28);ctx.fill();
        return;
      }
      ctx.fillStyle = "#ba68c8";
      ctx.beginPath();ctx.arc(eb.x, eb.y, 8, 0, 6.28);ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();ctx.arc(eb.x, eb.y, 3.5, 0, 6.28);ctx.fill();
    });
    for (const eb of enemyBullets) centered("enemy-shot",pass?.air,eb,eb.x,eb.y,52,()=>paintEnemyShot(eb));
    if (parryCtl && spatial) {
      if (sealArt) for (const stone of parryCtl.stones) {
        if (parryCtl.v5) {
          const img = (sealArtStages && sealArtStages[stone.stage]) || sealArt;
          const shakeRatio = stone.shake > 0 ? Math.min(1, stone.shake / 0.24) : 0;
          const sx = shakeRatio > 0 ? Math.sin(stone.shake * 78) * 6.5 * shakeRatio * (stone.shakeAmp || 1) : 0;
          const baseTilt = (stone.stage >= 3 ? .085 : stone.stage === 2 ? .035 : 0) * (stone.id % 2 ? 1 : -1);
          const tilt = baseTilt + (shakeRatio > 0 ? Math.sin(stone.shake * 62) * .05 * shakeRatio : 0);
          if (sealVfx.wardRing) {
            const ringS = 84 + Math.sin(elapsed * 2.8 + stone.id) * 4;
            spatial.sprite(stone, stone.x, stone.y, stone.y - 1, sealVfx.wardRing,
              { dx: -ringS / 2, dy: -ringS * .30, dw: ringS, dh: ringS * .60 }, {
                pass: pass.warning, kind: "bamboo-seal-ring",
                angle: elapsed * .45 * (stone.id % 2 ? 1 : -1),
                alpha: .30 + .08 * stone.stage
              });
          }
          spatial.sprite(stone, stone.x + sx, stone.y, stone.y, img, { dx: -26, dy: -108, dw: 52, dh: 118 }, {
            pass: pass.actor, kind: "bamboo-seal", billboard: true,
            white: Math.min(1, stone.flash * 4.5), angle: tilt
          });
        } else {
          spatial.sprite(stone,stone.x,stone.y,stone.y,sealArt,{dx:-26,dy:-108,dw:52,dh:118},{
            pass:pass.actor,kind:"bamboo-seal",billboard:true,white:stone.flash*4,
            angle:stone.hp===1 ? .14 : 0
          });
        }
      }
      if (parryCtl.v5) {
        for (const c of parryCtl.crumbling || []) {
          const u = Math.max(0, Math.min(1, c.age / c.duration));
          if (sealArtBroken) {
            const ba = u < .18 ? u / .18 : u > .65 ? Math.max(0, (1 - u) / .35) : 1;
            spatial.sprite(c, c.x, c.y, c.y, sealArtBroken, { dx: -26, dy: -108, dw: 52, dh: 118 }, {
              pass: pass.actor, kind: "bamboo-seal-broken", billboard: true, alpha: ba
            });
          }
          if (u < .28 && sealArtStages?.[3]) {
            const k = u / .28;
            const sx = Math.sin(u * 95) * 6 * (1 - k);
            spatial.sprite(c, c.x + sx, c.y, c.y + 1, sealArtStages[3],
              { dx: -26, dy: -108 * (1 - k * .48), dw: 52, dh: 118 * (1 - k * .48) }, {
                pass: pass.actor, kind: "bamboo-seal-fall", billboard: true,
                alpha: 1 - k, white: .45 * (1 - k), angle: (c.id % 2 ? 1 : -1) * (.12 + k * .22)
              });
          }
          if (u < .58 && sealVfx.rockBreak) {
            const k = u / .58, sz = 72 + 88 * k;
            spatial.sprite(c, c.x, c.y, c.y + 2, sealVfx.rockBreak,
              { dx: -sz / 2, dy: -sz * .52, dw: sz, dh: sz * .68 }, {
                pass: pass.air, kind: "bamboo-seal-rockbreak", billboard: true, alpha: (1 - k) * .92
              });
          }
          if (u < .68 && sealVfx.shards) {
            const k = u / .68, sz = 58 + 94 * k;
            spatial.sprite(c, c.x, c.y - 26, c.y + 3, sealVfx.shards,
              { dx: -sz / 2, dy: -sz / 2, dw: sz, dh: sz }, {
                pass: pass.air, kind: "bamboo-seal-shards", billboard: true,
                angle: k * .7, alpha: (1 - k) * .95
              });
          }
        }
        if (sealChipArt) for (const chip of parryCtl.chips || []) {
          const sz = 14 * chip.scale;
          const a = Math.min(1, chip.life / .22);
          spatial.sprite(chip, chip.x, chip.y - chip.z * tiltK(), chip.y + 2, sealChipArt,
            { dx: -sz / 2, dy: -sz / 2, dw: sz, dh: sz }, {
              pass: pass.actor, kind: "bamboo-seal-chip", billboard: true,
              angle: chip.rot, alpha: a
            });
        }
        // V5 2.4s Player Sealing Ceremony (static hand-painted rasters, zero per-frame texture updates)
        if (parryCtl.sealIntro > 0) {
          const u = 1 - parryCtl.sealIntro / parryCtl.sealIntroDuration;
          if (sealVfx.wardRing) {
            const rScale = u < .30 ? 2.05 - (u / .30) * .95 : 1.10 - Math.max(0, u - .30) * .12;
            const ringS = 96 * rScale;
            const ra = u < .12 ? (u / .12) * .88 : u > .78 ? .24 + ((1 - u) / .22) * .64 : .88;
            spatial.sprite(P, P.x, P.y, P.y - 1, sealVfx.wardRing,
              { dx: -ringS / 2, dy: -ringS * .30, dw: ringS, dh: ringS * .60 }, {
                pass: pass.warning, kind: "bamboo-seal-intro-ring",
                angle: u * Math.PI * 1.4, alpha: ra
              });
          }
          if (sealVfx.bind && u >= .18 && u <= .96) {
            const bu = (u - .18) / .78;
            const snap = bu < .16 ? 1.48 - (bu / .16) * .50 : 0.98 + Math.sin(bu * Math.PI * 2) * .04;
            const ba = bu < .12 ? bu / .12 : bu > .68 ? Math.max(0, (1 - bu) / .32) : 1;
            const wFlash = (bu >= .12 && bu <= .26) ? .75 * (1 - Math.abs(bu - .19) / .07) : 0;
            const bw = 96 * snap, bh = 104 * snap;
            spatial.sprite(P, P.x, P.y, P.y + 4, sealVfx.bind,
              { dx: -bw / 2, dy: -bh * .74, dw: bw, dh: bh }, {
                pass: pass.air, kind: "bamboo-seal-bind", billboard: true,
                alpha: ba * .92, white: wFlash
              });
          }
          if (sealVfx.ofuda) {
            for (let i = 0; i < 3; i++) {
              const baseA = i * (Math.PI * 2 / 3) - Math.PI / 2;
              const spiral = u < .34 ? u / .34 : 1;
              const rad = 148 * (1 - spiral) + 46 * spiral + (u > .74 ? ((u - .74) / .26) * 28 : 0);
              const ang = baseA + (1 - spiral) * 1.65 + u * 1.25;
              const ox = P.x + Math.cos(ang) * rad;
              const oy = P.y + Math.sin(ang) * rad * .58;
              const oa = u < .10 ? u / .10 : u > .74 ? Math.max(0, (1 - u) / .26) : .95;
              const os = 44 + (u >= .30 && u <= .42 ? 8 : 0);
              // Never mirror calligraphy art (scaleX stays 1).
              spatial.sprite(null, ox, oy, P.y + 6, sealVfx.ofuda,
                { dx: -os / 2, dy: -os * .95, dw: os, dh: os }, {
                  pass: pass.air, kind: "bamboo-seal-ofuda", billboard: true,
                  alpha: oa, white: (u >= .30 && u <= .40) ? .55 : 0
                });
            }
          }
        } else if (parryCtl.stones.length > 0 && sealVfx.wardRing) {
          // Faint persistent ground seal ring while player remains sealed.
          const ringS = 88;
          spatial.sprite(P, P.x, P.y, P.y - 1, sealVfx.wardRing,
            { dx: -ringS / 2, dy: -ringS * .30, dw: ringS, dh: ringS * .60 }, {
              pass: pass.warning, kind: "bamboo-seal-player-aura",
              angle: elapsed * .55, alpha: .24
            });
        }
        // V5 2.2s Unsealing Ceremony (chains shatter, spirit light dissipates, skills restored)
        if (parryCtl.unsealOutro > 0) {
          const u = 1 - parryCtl.unsealOutro / parryCtl.unsealOutroDuration;
          if (u < .32 && sealVfx.bind) {
            const k = u / .32, sc = 1 + k * .68, bw = 96 * sc, bh = 104 * sc;
            spatial.sprite(P, P.x, P.y, P.y + 4, sealVfx.bind,
              { dx: -bw / 2, dy: -bh * .74, dw: bw, dh: bh }, {
                pass: pass.air, kind: "bamboo-unseal-bind", billboard: true,
                alpha: (1 - k) * .95, white: .85 * (1 - k * .5)
              });
          }
          if (u < .46 && sealVfx.sealBreak) {
            const k = u / .46, sc = .72 + k * .58, sw = 180 * sc, sh = 94 * sc;
            spatial.sprite(P, P.x, P.y - 38, P.y + 8, sealVfx.sealBreak,
              { dx: -sw / 2, dy: -sh / 2, dw: sw, dh: sh }, {
                pass: pass.air, kind: "bamboo-unseal-tear", billboard: true,
                alpha: k < .14 ? k / .14 : Math.max(0, 1 - (k - .14) / .86)
              });
          }
          if (u < .44 && sealVfx.burst) {
            const k = u / .44, sz = 92 + 135 * k;
            spatial.sprite(P, P.x, P.y - 26, P.y + 6, sealVfx.burst,
              { dx: -sz / 2, dy: -sz / 2, dw: sz, dh: sz }, {
                pass: pass.air, kind: "bamboo-unseal-burst", billboard: true,
                blend: "lighter", alpha: (1 - k) * .90
              });
          }
          if (u < .56 && sealVfx.shockwave) {
            const k = u / .56, sz = 76 + 150 * k;
            spatial.sprite(P, P.x, P.y - 18, P.y + 5, sealVfx.shockwave,
              { dx: -sz / 2, dy: -sz / 2, dw: sz, dh: sz }, {
                pass: pass.air, kind: "bamboo-unseal-wave", billboard: true,
                blend: "lighter", angle: k * .55, alpha: (1 - k) * .85
              });
          }
          if (u >= .06 && u < .74 && sealVfx.shards) {
            const k = (u - .06) / .68, sz = 80 + 124 * k;
            spatial.sprite(P, P.x, P.y - 24, P.y + 7, sealVfx.shards,
              { dx: -sz / 2, dy: -sz / 2, dw: sz, dh: sz }, {
                pass: pass.air, kind: "bamboo-unseal-shards", billboard: true,
                angle: k * .8, alpha: (1 - k) * .92
              });
          }
          if (u >= .12 && u < .94 && sealVfx.fallout) {
            const k = (u - .12) / .82, sz = 96 + 110 * k;
            spatial.sprite(P, P.x, P.y - 22 + k * 24, P.y + 6, sealVfx.fallout,
              { dx: -sz / 2, dy: -sz / 2, dw: sz, dh: sz }, {
                pass: pass.air, kind: "bamboo-unseal-fallout", billboard: true,
                angle: -k * .45, alpha: (1 - k) * .85
              });
          }
          if (u < .68 && sealVfx.wardRing) {
            const k = u / .68, ringS = 96 + 156 * k;
            spatial.sprite(P, P.x, P.y, P.y - 1, sealVfx.wardRing,
              { dx: -ringS / 2, dy: -ringS * .30, dw: ringS, dh: ringS * .60 }, {
                pass: pass.warning, kind: "bamboo-unseal-ring",
                blend: "lighter", angle: -k * 1.1, alpha: (1 - k) * .78
              });
          }
        }
      }
      const preview=parryCtl.windup;
      const shootArt=window.BAMBOO_ART?.image?.("bambooShoots:impact");
      const held=preview && shootArt;
      if (held) {
        const {x,y,dir,load}=preview;
        const size=32+10*load;
        spatial.sprite(parryCtl,x,y,y,held,{dx:-size/2,dy:-size*.74,dw:size,dh:size*1.55},{
          pass:pass.air,kind:"bamboo-parry-windup",angle:Math.atan2(dir.y*tiltK(),dir.x)+Math.PI/2,
          white:load===1 ? .57 : .17*load
        });
      }
      if (shootArt) for (const shot of parryCtl.shots) {
        const back=shot.owner==="player";
        const angle=Math.atan2(shot.vy*tiltK(),shot.vx)+Math.PI/2;
        // Reuse one raster and its texture. Ghosts end at the actual release
        // point so a new return never leaves a trail through the swordsman.
        const count=RENDERER.allowsMotion() ? (back?7:5) : 0;
        // Anchor the pointed end at the projected leading edge of the
        // unchanged 16-unit disk. The long husk and streaks trail behind.
        const projection=Math.hypot(shot.vx,shot.vy*tiltK())/Math.hypot(shot.vx,shot.vy);
        const box={dx:-21,dy:-shot.r*projection-1,dw:42,dh:(back?86:74)*projection};
        for(let i=count;i>=0;i--){
          const age=i*.010;
          if(age>shot.born) continue;
          spatial.sprite(shot,shot.x-shot.vx*age,shot.y-shot.vy*age,shot.y,shootArt,box,{
            pass:pass.air,kind:"bamboo-parry-shot",angle,
            alpha:i ? .52*(1-i/(count+1)) : 1,white:i ? (back ? .94 : .42) : (back ? .22 : 0),
            scaleX:1-i*.11
          });
        }
      }
    }
    if (oniDuel?.fadingShots.length) {
      ctx.save();
      ctx.globalAlpha *= 1-oniDuel.age/oniShotFadeTime;
      for (const eb of oniDuel.fadingShots) centered("enemy-shot",pass?.air,eb,eb.x,eb.y,52,()=>paintEnemyShot(eb));
      ctx.restore();
    }
    ctx.restore();
    if (portPerf) endFx();

    ctx.save();
    tiltWorld(cam,shakeOffset);
    for (const e of enemies) {
      const h = e.hazard;
      if (!(e.hp > 0 && h) || !nearView(h.x, h.y, 480)) continue;
      if (h.kind === "slam") {
        upright(h.x, h.y, () => {
          ctx.fillStyle = "#fff0cb";
          ctx.font = UI.readableFont(16, "900");
          ctx.textAlign = "center";
          if (h.phase === "telegraph") ctx.fillText("地裂！快閃開！", h.x, h.y + 8);
        });
      } else if (h.kind === "tide" && h.phase === "telegraph") {
        const ang = h.angle || 0, cos = Math.cos(ang), sin = Math.sin(ang);
        const sx = h.x - sin * (h.safeOffset || 0), sy = h.y + cos * (h.safeOffset || 0);
        upright(sx, sy, () => {
          ctx.fillStyle = "#d7f6ff";
          ctx.font = UI.readableFont(16, "900");
          ctx.textAlign = "center";
          ctx.fillText("潮來！站上亮帶", sx, sy);
        });
      }
    }

    // 繪製地面融合繪馬
    if (fusionToken && window.FUSION && typeof window.FUSION.getState === "function") {
      const fState = window.FUSION.getState();
      if (fState.state === "ground") {
        upright(fusionToken.x, fusionToken.y, () => {
          ctx.save();
          ctx.translate(fusionToken.x, fusionToken.y);
          ctx.fillStyle = "rgba(220, 160, 60, 0.95)";
          ctx.beginPath();
          ctx.moveTo(0, -18);
          ctx.lineTo(16, -6);
          ctx.lineTo(16, 16);
          ctx.lineTo(-16, 16);
          ctx.lineTo(-16, -6);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = "#4a2a10";
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = "#3a1505";
          ctx.font = "bold 13px sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("合", 0, 4);
          ctx.restore();
        });
      }
    }

    // 融合圖已在地面層繪製，這裡不重畫，讓怪物／玩家／Boss 警示始終在上方。
    ctx.restore();
    // Keep damage and delivery cues readable above luminous skill art.
    ctx.save();
    const damageStart=portPerf?.config.damageBenchmark ? perfApi.clock() : null;
    tiltWorld(cam,shakeOffset);
    portPerf?.pass("damage");
    if (portPerf?.config.damageText !== "off") RENDERER.drawDamageNumbers();
    if (damageStart!==null) portPerf.time("damage",perfApi.clock()-damageStart);
    portPerf?.pass("world");

    // 受傷、首領出場及送達字幕保留墨邊，避免與亮光混成一片。
    for (const t of texts) {
      if (t.delivery) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, t.life / 0.55);
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        uprightHere(t.x, t.y);
        const lines = t.lines || [];
        const lineH = 25;
        const image = t.feedback && (t.feedback.image || window.DELIVERY_ICON_ART?.imageFor?.(t.feedback.word));
        const cardH = lines.length * lineH + 22 + (image ? 68 : 0);
        let cardW = 180;
        for (let i = 0; i < lines.length; i++) {
          ctx.font = UI.readableFont(i === 0 ? 19 : 16, "900");
          cardW = Math.max(cardW, ctx.measureText(lines[i]).width + 34);
        }
        cardW = Math.min(cardW, 480);
        const topY = t.y - cardH;
        ctx.fillStyle = "rgba(15, 20, 31, 0.88)";
        ctx.beginPath(); ctx.roundRect(t.x - cardW / 2, topY, cardW, cardH, 10); ctx.fill();
        ctx.strokeStyle = "rgba(236, 202, 128, 0.85)"; ctx.lineWidth = 1.5; ctx.stroke();
        if (image) listening.drawPicture(ctx, image, t.x, topY + 36, 60);
        for (let i = 0; i < lines.length; i++) {
          ctx.font = UI.readableFont(i === 0 ? 19 : 16, "900");
          ctx.fillStyle = i === 0 ? "#fff1c5" : i === 1 ? "#ffda83" : "#d0efff";
          ctx.fillText(lines[i], t.x, topY + 22 + i * lineH + (image ? 68 : 0), cardW - 22);
        }
        ctx.restore();
        continue;
      }
      const injury = t.injury;
      const bossLine = !injury && typeof t.v === "string" && /浪潮將吞噬|出現！/.test(t.v);
      ctx.save();
      ctx.globalAlpha = injury ? clamp(t.life * 1.15, 0, 1) : clamp(t.life, 0, 1);
      ctx.textAlign = "center";
      ctx.font = UI.readableFont(17, "bold");
      uprightHere(t.x,t.y);
      if (bossLine) {
        const half = Math.max(18, ctx.measureText(t.v).width) / 2 + 12;
        const top = t.y - 18;
        const bottom = t.y + 7;
        const plate = ctx.createLinearGradient(t.x, top, t.x, bottom);
        plate.addColorStop(0, "rgba(12, 8, 10, 0)");
        plate.addColorStop(0.22, "rgba(12, 8, 10, 0.46)");
        plate.addColorStop(0.78, "rgba(12, 8, 10, 0.46)");
        plate.addColorStop(1, "rgba(12, 8, 10, 0)");
        ctx.fillStyle = plate;
        ctx.fillRect(t.x - half, top, half * 2, bottom - top);
        ctx.lineJoin = "round";
        ctx.strokeStyle = "#140c0e";
        ctx.lineWidth = 3.2;
        ctx.strokeText(t.v, t.x, t.y);
        ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
        ctx.shadowBlur = 1.5;
        ctx.shadowOffsetY = 1;
      } else if (injury) {
        ctx.lineJoin = "round";
        ctx.strokeStyle = "#211719";
        ctx.lineWidth = 2.6;
        ctx.strokeText(t.v, t.x, t.y);
      }
      ctx.fillStyle = injury ? "#fff4d3" : t.c;
      ctx.fillText(t.v, t.x, t.y);
      ctx.restore();
    }

    // 配送導引標記在建築與角色之上，避免被深度排序遮住。
    const h = job?.to;
    // 若為送貨目的地：升起靈光鳥居標記
    if (h && nearView(h.x, h.y)) {
      const floatY = h.y - 80 + Math.sin(elapsed * 4) * 4 * liveMotion();
      ctx.save();uprightHere(h.x,h.y+46);
      ctx.fillStyle = "#40c4ff";
      ctx.beginPath();
      ctx.arc(h.x, floatY, 14, 0, 6.28);
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(h.x - 8, floatY - 6); ctx.lineTo(h.x + 8, floatY - 6);
      ctx.moveTo(h.x - 6, floatY - 2); ctx.lineTo(h.x + 6, floatY - 2);
      ctx.moveTo(h.x - 5, floatY - 2); ctx.lineTo(h.x - 5, floatY + 8);
      ctx.moveTo(h.x + 5, floatY - 2); ctx.lineTo(h.x + 5, floatY + 8);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();

    // After dawn, guide directly toward any remaining undefeated official Boss.
    const bossHunt = elapsed >= DAWN && !bossEncounterComplete();
    const bossTarget = bossHunt ? bossHuntTarget() : null;
    if (bossTarget) {
      const huntScreen = window.VIEWPORT?.worldToScreen
        ? window.VIEWPORT.worldToScreen(bossTarget.x, bossTarget.y, cam, shakeOffset)
        : { x: bossTarget.x - cam.x + shakeOffset.x, y: (bossTarget.y - cam.y + shakeOffset.y) * tiltK() };
      const sx = huntScreen.x;
      const sy = huntScreen.y;
      const onScreen = sx >= viewBounds().left + 70 && sx <= viewBounds().right - 70 && sy >= viewBounds().top + 90 && sy <= viewBounds().bottom - 70;
      ctx.save();
      ctx.strokeStyle = "#ff3b4f";
      ctx.fillStyle = "#ff3b4f";
      ctx.lineWidth = 4;
      if (onScreen) {
        const pulseR = 58 + Math.sin(elapsed * 8) * 7;
        // Already screen-space: no inverse world scale here.
        ctx.beginPath();
        ctx.arc(sx, sy - 30, pulseR, 0, 6.28);
        ctx.stroke();
        ctx.textAlign = "center";
        ctx.font = UI.readableFont(16, "900");
        const story = window.STORY && typeof window.STORY.get === "function" && window.STORY.get(STAGE.id);
        const bMarker = bossTarget.title || story?.bossTitle || "大妖鬼";
        ctx.fillText(bMarker, sx, sy - 100);
      }
      ctx.restore();
    }

    {
      // V0.9 S5: route lantern props carry the market point lights (LAMPS is
      // empty for layout stages); other stages keep the LAMPS-only sources.
      const kyotoLanterns = STAGE.id==='hyakki-kyoto'
        ? activeChunks.flatMap(c=>c.routeProps||[]).filter(p=>RENDERER.kyotoLanternProp?.(p)&&nearView(p.x,p.y,350))
            .map(p=>({x:p.x,y:p.y})) : [];
      const snowLanterns = STAGE.id==='snow-temple'
        ? activeChunks.flatMap(c=>c.routeProps||[]).filter(p=>RENDERER.snowLanternProp?.(p)&&nearView(p.x,p.y,350))
            .map(p=>({x:p.x,y:p.y})) : [];
      const ferryLanterns = STAGE.id==='spirit-ferry'
        ? activeChunks.flatMap(c=>c.routeProps||[]).filter(p=>RENDERER.ferryLanternProp?.(p)&&nearView(p.x,p.y,350))
            .map(p=>({x:p.x,y:p.y})) : [];
      const yomiLanterns = STAGE.id==='yomi'
        ? activeChunks.flatMap(c=>c.routeProps||[]).filter(p=>RENDERER.yomiLanternProp?.(p)&&nearView(p.x,p.y,350))
            .map(p=>({x:p.x,y:p.y,
              // S8 R3 candidate only: braziers burn warm while lantern posts
              // stay cold; default keeps every lamp on the cold palette.
              warm: spatial.yomiR2Candidate === true && p.kind === 'yomi-brazier'})) : [];
      const bambooLanterns = STAGE.id==='bamboo-maze'
        ? activeChunks.flatMap(c=>c.routeProps||[]).filter(p=>RENDERER.bambooLanternProp?.(p)&&nearView(p.x,p.y,350))
            .map(p=>({x:p.x,y:p.y})) : [];
      const lights=[...LAMPS.filter(l=>nearView(l.x,l.y,350)),...kyotoLanterns,...snowLanterns,...ferryLanterns,...yomiLanterns,...bambooLanterns]
        .sort((a,b)=>Math.hypot(a.x-P.x,a.y-P.y)-Math.hypot(b.x-P.x,b.y-P.y)).slice(0,4);
      const boss=enemies.find(e=>e.type==="boss" && e.hp>0);
      let closeFoes=0;
      const shoreQuiet=spatial.portShoreSound && state==="play" && !job?.reading && !bossQ?.reading && !boss &&
        !enemies.some(e=>e.hp>0 && !e.dying && Math.abs(e.x-P.x)<220 && Math.abs(e.y-P.y)<190 && ++closeFoes>=3);
      if (cp) cp.collectEnd=perfApi.clock();
      return {time:visualElapsed,playerX:P.x,playerZ:P.y,bossX:boss?.x,bossZ:boss?.y,
        dawn:clamp(visualElapsed/DAWN,0,1),oil:clamp(oil/maxOil,0,1),lampOut:lampOutAmount(),
        lamps:lights.map(l=>({x:l.x,z:l.y,warm:l.warm===true})),chunks:activeChunks.length,revision:worldSyncSignature,
        ...(STAGE.id==='rain-port'&&runBounds&&{portBank:{minY:runBounds.minY,maxY:runBounds.maxY},portSeaTime:rainVisualTime,shoreQuiet})};
    }
  }

  function drawDragonHudOverlay(shakeOffset = {x:0,y:0}) {
    const cam = RENDERER.getCam();
    ctx.save();
    tiltWorld(cam,shakeOffset);
    for (const dragon of ghosts) if (dragon.dragon && dragon.life>0)
      upright(dragon.x,dragon.y,()=>SKILLFX.paint(ctx,"ghost",5,dragon));
    ctx.restore();
  }

  function turnCodexPage(delta) {
    UI.selectSecretDetail?.(null);
    if (codexTab === 'words' && window.CARD_GALLERY_UI?.reduce) {
      applyWordCodex({type:'page',delta});
      return;
    }
    const next = UI.codexButtons(codexTab,codexPage,codexWords().length).find(b=>b.id==='next');
    if(delta>0&&next?.disabled)return;
    const lastPage = codexTab==='cards'?Math.ceil(UI.CARD_LIST.length/UI.codexRows())-1:Math.max(0,Math.ceil(codexWords().length/15)-1);
    codexPage = clamp(codexPage + delta, 0, lastPage);
  }

  // ---------- 輸入監聽 ----------
  addEventListener("keydown", e => {
    if (frameError) {
      if (!e.repeat && (e.code === "Enter" || e.code === "Escape")) recoverFrameError();
      return;
    }
    if (metaGauge && e.code === "KeyU" && state === "play") {
      if (!e.repeat) castMeta();
      return;
    }
    if (state === "codex" && compendium) {
      if (compendium.key(e, CONTROLS.action(e.code))) e.preventDefault();
      return;
    }
    if ((isPortrait() && state !== "overworld" && state !== "menu") || document.hidden) return;
    if (artPending()) return;
    if (CONTROLS.isOpen()) return;
    if (e.target?.closest?.('button, input, select, textarea, dialog')) {
      // The local Phase42 ZIP import button can retain DOM focus after the
      // file dialog closes. Keep real form fields isolated, but let a movement
      // key reclaim the canvas if that single helper button held the focus.
      if ((e.target?.id === "upgrade-art-picker-trigger" &&
          ["KeyW","KeyA","KeyS","KeyD"].includes(e.code)) ||
          (metaPanel?.ownsCastControl?.(e.target) && !["Enter","Space","Tab"].includes(e.code))) {
        cv.focus?.({preventScroll:true});
      } else return;
    }
    if (!e.repeat) AUDIO.unlockFromInput?.();
    const action = CONTROLS.action(e.code);
    inputMode = 'keyboard';
    if (tutorial) {
      e.preventDefault();
      if (e.repeat) return;
      if (e.code === 'Tab' || e.code.startsWith('Arrow')) tutorial.focus = 1 - tutorial.focus;
      else if (e.code === 'Escape' || action === 'pause') closeTutorial(true);
      else if (e.code === 'Enter' || action === 'interact') closeTutorial(tutorial.focus === 1);
      return;
    }
    if (quitConfirm) {
      e.preventDefault();
      if (e.repeat) return;
      if (e.code === 'Escape' || action === 'pause') activateMenu('exit-cancel');
      else if (e.code === 'Tab' || ['u','d','l','r'].includes(action)) moveMenu(e.code === 'Tab' ? (e.shiftKey ? -1 : 1) : ['u','l'].includes(action) ? -1 : 1);
      else if (e.key === 'Enter' || action === 'interact') {
        const focused = menuButtons()?.[menuFocus];
        if (focused) activateWithFeedback(focused.id);
      }
      return;
    }
    if (state === "levelup" && e.code === 'KeyR') {
      e.preventDefault();
      if (!e.repeat) reroll();
      return;
    }
    if (action) e.preventDefault();
    if (e.repeat && ["pause", "codex", "mute", "interact", "hint"].includes(action)) return;
    if (state === "charmswap") {
      e.preventDefault();
      if (e.repeat) return;
      if (action === "l" || e.code === "ArrowLeft") charmSwapIndex = (charmSwapIndex + CHARM_SLOT_MAX - 1) % CHARM_SLOT_MAX;
      else if (action === "r" || e.code === "ArrowRight") charmSwapIndex = (charmSwapIndex + 1) % CHARM_SLOT_MAX;
      else if (!e.repeat && "123".includes(e.key) && e.key.length === 1) resolveCharmSwap(+e.key - 1);
      else if (e.key === "Enter" || action === "interact") resolveCharmSwap("confirm");
      else if (e.code === "Escape" || action === "pause" || e.key === "Backspace") resolveCharmSwap("cancel");
      return;
    }
    if (action === "pause") {
      if (state === "codex") {
        state = codexBack;
        return;
      }
      if (state === "overworld" && e.key === "Escape") {
        requestOverworldExit();
        return;
      }
      if (state === "roam") { returnToSettlement(); return; }
      if (state === "won") { activateMenu("world"); return; }
      if (state === "lost") { activateMenu("menu"); return; }
      if (state === "play" || state === "pause") {
        togglePause();
        return;
      }
    }
    if (action === "codex") {
      if (state === "codex") {
        state = codexBack;
      } else if (state === "menu" || state === "overworld" || state === "won" || state === "lost" || state === "pause") {
        openCodex();
      }
      return;
    }
    if (action === "mute") {
      const nowMuted = AUDIO.toggleMute();
      // The M key is a user gesture: resume Web Audio/BGM after focus/blur.
      if (!nowMuted) AUDIO.unlockFromInput?.();
      return;
    }
    if (state === "codex") {
      if (e.code === "Tab") {
        e.preventDefault();
        selectCodex(codexTab === "cards" ? "words" : "cards");
      } else if (action === "l" || action === "r") {
        e.preventDefault();
        selectCodex(action === "l" ? 'prev' : 'next');
      } else if(action==='u'||action==='d') {
        e.preventDefault();const buttons=UI.codexButtons(codexTab,codexPage,codexWords().length,wordCodexState());
        if (buttons.length) {
          const index=buttons.findIndex(b=>b.id===codexFocus);
          codexFocus=buttons[(index+(action==='u'?-1:1)+buttons.length)%buttons.length].id;
        }
      } else if(!e.repeat&&(e.code==='Enter'||action==='interact')) {
        e.preventDefault();selectCodex(codexFocus);
      }
      return;
    }
    const buttons = menuButtons();
    if (buttons && buttons.length) {
      if (e.code === 'Tab' || ['u','d','l','r'].includes(action)) {
        e.preventDefault(); moveMenu(e.code === 'Tab' ? (e.shiftKey ? -1 : 1) : ['u','l'].includes(action) ? -1 : 1);
      } else if (!e.repeat && (e.key === 'Enter' || action === 'interact')) {
        e.preventDefault(); AUDIO.init();
        const focused = buttons[menuFocus] || buttons[0];
        if (focused) activateWithFeedback(focused.id);
      }
      return;
    }
    if (state === "levelup") {
      if (e.code === 'Tab' || ['u','d','l','r'].includes(action)) {
        e.preventDefault();
        if (!e.repeat) {
          const dir = e.code === 'Tab' ? (e.shiftKey ? -1 : 1) : ['u','l'].includes(action) ? -1 : 1;
          levelupFocus = clamp(levelupFocus + dir, 0, Math.max(0, choices.length - 1));
        }
      } else if (!e.repeat && "123".includes(e.key) && e.key.length === 1) {
        e.preventDefault();
        const index = Number(e.key) - 1;
        if (index < choices.length) {
          levelupFocus = index;
          pickUp(index);
        }
      } else if (!e.repeat && (e.key === 'Enter' || action === 'interact')) {
        e.preventDefault();
        pickUp(levelupFocus);
      }
      return;
    }
    if (state === "fusion") {
      if (e.code === 'Tab' || ['u','d','l','r'].includes(action) || e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
        e.preventDefault();
        if (!e.repeat) {
          const back = e.code === 'Tab' ? (e.shiftKey ? -1 : 1) : (action === 'u' || action === 'l' || e.code === 'ArrowLeft') ? -1 : 1;
          fusionMoveFocus(back);
        }
      } else if (!e.repeat && (e.key === 'Enter' || action === 'interact' || e.code === 'Space')) {
        e.preventDefault();
        fusionActivateFocused();
      } else if (!e.repeat && (e.code === 'Escape' || e.key === 'Escape')) {
        e.preventDefault();
        fusionCancelPanel();
      }
      return;
    }
    if (state === "overworld") {
      if (action === "l") { e.preventDefault(); moveOverworld(-1, 0); }
      else if (action === "r") { e.preventDefault(); moveOverworld(1, 0); }
      else if (action === "u") { e.preventDefault(); moveOverworld(0, -1); }
      else if (action === "d") { e.preventDefault(); moveOverworld(0, 1); }
      else if (e.key === "Enter" || action === "interact" || action === "dash") { e.preventDefault(); confirmOverworld(); }
      return;
    }
    if (state === "victory" || state === "roam") {
      if (state === "roam" && !e.repeat && (e.code === "Escape" || e.key === "Escape")) {
        e.preventDefault();
        returnToSettlement();
        return;
      }
      if (["u", "d", "l", "r", "dash"].includes(action)) {
        e.preventDefault(); heldCodes.add(e.code); keys.add(action);
      }
      return;
    }
    if (state !== "play") return;
    if (e.code === 'KeyF' && !e.repeat && window.FUSION && typeof window.FUSION.getState === "function") {
      const fState = window.FUSION.getState();
      if (fState.state === "held") {
        e.preventDefault();
        if (openFusionPanel()) return;
      }
    }
    if (action === "interact") interact();
    else if (bossQ && !job?.reading && !e.repeat && e.key.length === 1 && "123".includes(e.key)) {
      const idx = +e.key - 1;
      if (idx >= 0 && idx < bossQ.ans.length) answerBoss(idx);
    }
    else if (["u", "d", "l", "r", "dash"].includes(action)) {
      e.preventDefault();
      heldCodes.add(e.code);
      keys.add(action);
    }
  });

  addEventListener("keyup", e => {
    const action = CONTROLS.action(e.code);
    heldCodes.delete(e.code);
    if (action && ![...heldCodes].some(code => CONTROLS.action(code) === action)) keys.delete(action);
  });
  let pausedByUpgradePicker = false;
  const suspend = () => {
    keys.clear(); heldCodes.clear(); joy = null; gpMove = { x: 0, y: 0 };
    if (state === "play") {
      pausedByUpgradePicker=window.__YOKAI_UPGRADE_PICKER_OPEN===true;
      togglePause();
    }
    AUDIO.setSuspended(true);
  };
  const wakeAudio = () => {
    if (frameError || document.hidden || document.hasFocus?.() === false) return;
    if (isPortrait() && state === "play") return;
    AUDIO.setSuspended(false);
  };
  addEventListener("blur", suspend);
  addEventListener("focus", wakeAudio);
  addEventListener("yokai-upgrade-picker-close",()=>{
    // Only undo the *automatic* pause caused by this file picker; never undo
    // a pause that the player entered intentionally before opening the picker.
    if(pausedByUpgradePicker && state==="pause" && !document.hidden && !isPortrait())
      togglePause();
    pausedByUpgradePicker=false;
    wakeAudio();
  });
  addEventListener("gamepadconnected", () => {
    if (state === "menu") inputMode = "gamepad";
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) suspend(); else wakeAudio(); });

  const pp = e => {
    const r = cv.getBoundingClientRect();
    const v = window.VIEWPORT?.get() || {width:W,height:H,offsetX:0,offsetY:0};
    return window.GAME_GEOMETRY.pointerWorld(e, r, v);
  };
  const hit = (p, bt) => window.GAME_GEOMETRY.hitCircle(p, bt);
  const hitButton = (p, bt) =>
    window.GAME_GEOMETRY.hitButton(p, bt, window.VIEWPORT?.get().scale);

  function noteLoadingGesture(e) {
    if (state !== "overworld") return;
    const p = pp(e);
    const enter = window.OVERWORLD.enterButton?.() || window.OVERWORLD.ENTER_BTN;
    const here = window.OVERWORLD.selectedNode(overworld);
    if (enter && here && window.OVERWORLD.isEnterable(here) && hitButton(p, enter)) confirmOverworld();
  }
  function disabledWordReplay(e) {
    if (state !== "codex" || codexTab !== "words" || typeof UI.codexButtons !== "function") return false;
    const p = pp(e);
    const button = UI.codexButtons("words", codexPage, codexWords().length, wordCodexState()).find(b => hitButton(p, b));
    return !!(button && button.id === "replay" && button.disabled);
  }

  function levelUpLayout() {
    const custom = typeof UI.levelUpLayout === "function" ? UI.levelUpLayout(choices.length) : null;
    const baseCard = { x: 90, y: 176, w: 720, h: 108, gap: 14 };
    const card = custom && custom.card
      ? {
          x: typeof custom.card.x === "number" ? custom.card.x : baseCard.x,
          y: typeof custom.card.y === "number" ? custom.card.y : baseCard.y,
          w: typeof custom.card.w === "number" ? custom.card.w : baseCard.w,
          h: typeof custom.card.h === "number" ? custom.card.h : baseCard.h,
          gap: typeof custom.card.gap === "number" ? custom.card.gap : baseCard.gap
        }
      : baseCard;
    const reroll = custom && custom.reroll && typeof custom.reroll.x === "number" ? custom.reroll : UI.REROLL_BTN;
    return { card, reroll, cards: custom?.cards };
  }

  function hitLevelUpCard(p) {
    if (!p) return -1;
    const { card, cards } = levelUpLayout();
    return window.GAME_GEOMETRY.levelUpCardIndex(p, cards, card, choices.length);
  }

  function hitLevelUpReroll(p) {
    if (!p) return false;
    const { reroll: btn } = levelUpLayout();
    return !!(btn && hitButton(p, btn));
  }

  let mapDrag = null;
  document.getElementById("game-container").addEventListener("pointerdown", e => {
    e.preventDefault();
    if (frameError) { recoverFrameError(); return; }
    if (disabledWordReplay(e)) return;
    AUDIO.unlockFromInput?.();
    if ((isPortrait() && state !== "overworld" && state !== "menu") || document.hidden) return;
    if (state === "overworld" && artPending()) noteLoadingGesture(e);
    if (artPending()) return;
    // The container also receives pointerdown on its letterbox area. Only
    // the canvas hosts game controls; capturing a non-canvas pointer throws
    // on some browsers and can abort the entire input handler.
    if (e.target !== cv) return;
    // preventDefault above suppresses native pointer focus; reclaim keyboard input.
    cv.focus?.({preventScroll:true});
    try { cv.setPointerCapture?.(e.pointerId); } catch {}
    touch = e.pointerType !== "mouse";
    inputMode = touch ? 'touch' : 'keyboard';
    if (touch) levelupRerollHover = false;
    if (tutorial) {
      const p = pp(e);
      UI.TUTORIAL_BTNS.forEach((bt,i) => { if(hitButton(p, bt)) closeTutorial(i===1); });
      return;
    }
    if (e.pointerType === "mouse" && e.button === 2) { dash(); return; }
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const p = pp(e);

    if (quitConfirm) {
      const button = UI.EXIT_BTNS.find(b=>hitButton(p, b));
      if (button) { menuFocus = UI.EXIT_BTNS.indexOf(button); activateWithFeedback(button.id); }
      return;
    }

    // 檢查右上角暫停鈕點擊。漫遊中它回到結算，不開戰鬥暫停。
    if (hitButton(p, btnPause)) {
      if (state === "roam") { returnToSettlement(); return; }
      if (state === "play" || state === "pause") {
        togglePause();
        return;
      }
    }

    if (state === "pause") {
      const btnW = UI.PAUSE_BTN_W || 280, btnH = UI.PAUSE_BTN_H || 44;
      const bx = W / 2 - btnW / 2;
      const buttons = UI.pauseButtons(pausePage);
      const index = buttons.findIndex(btn => hitButton(p, {x:btn.x ?? bx, y:btn.y, w:btn.w ?? btnW, h:btn.h ?? btnH}));
      if (index >= 0) {
        menuFocus = index;
        activateWithFeedback(buttons[index].id);
      }
      return;
    }

    if (state === "codex") {
      const button=UI.codexButtons(codexTab,codexPage,codexWords().length,wordCodexState()).find(b=>hitButton(p,b));
      if(button){if(!button.disabled)selectCodex(button.id);return;}

      // 單字頁的返回鈕已在圖鑑 hitbox 裡，並回到 codexBack。舊的固定返回區只留給秘術頁。
      if (codexTab === "words") return;
      if (hitButton(p, {x:W/2-95,y:548,w:190,h:42})) {
        state = codexBack;
        return;
      }
      // 已移除「點邊緣 30px 即退出」：手機易誤觸，改只用返回鈕（與單字頁一致）。
      return;
    }
    if (state === "overworld") {
      const back = window.OVERWORLD.backButton();
      if (hitButton(p, back)) {
        requestOverworldExit();
        return;
      }

      const enter = window.OVERWORLD.enterButton?.() || window.OVERWORLD.ENTER_BTN;
      const here = window.OVERWORLD.selectedNode(overworld);
      if (window.OVERWORLD.isEnterable(here) && hitButton(p, enter)) {
        confirmOverworld();
        return;
      }

      // 地圖自由拖曳與節點點選分離：pointerdown 僅記錄起始點，不立即觸發節點移動
      mapDrag = {
        id: e.pointerId,
        startX: p.x,
        startY: p.y,
        lastX: p.x,
        lastY: p.y,
        dragged: false
      };
      return;
    }
    if (state === 'menu' || state === 'won' || state === 'lost') {
      const buttons = menuButtons();
      const index = buttons.findIndex(button => hitButton(p, button));
      if (index >= 0) { menuFocus = index; activateWithFeedback(buttons[index].id); }
      return;
    }
    if (state === "charmswap") {
      for (const h of charmSwapHits) {
        if (p.x < h.x || p.x > h.x + h.w || p.y < h.y || p.y > h.y + h.h) continue;
        if (h.id === "swap_discard") resolveCharmSwap("discard");
        else if (h.id === "swap_0") resolveCharmSwap(0);
        else if (h.id === "swap_1") resolveCharmSwap(1);
        else if (h.id === "swap_2") resolveCharmSwap(2);
        return;
      }
      return;
    }
    if (state === "levelup") {
      const hitIndex = hitLevelUpCard(p);
      if (hitIndex >= 0) {
        // Trial touch: first tap previews the choice; second tap selects it.
        if (UI.upgradeTrialEnabled?.() && e.pointerType === "touch" &&
            (levelupTouchPreview !== hitIndex || levelupFocus !== hitIndex)) {
          levelupTouchPreview = hitIndex;
          levelupFocus = hitIndex;
          return;
        }
        levelupFocus = hitIndex;
        pickUp(hitIndex);
        return;
      }
      if (hitLevelUpReroll(p)) reroll();
      return;
    }
    if (state === "fusion" && window.FUSION && typeof UI.fusionLayout === "function") {
      const model = window.FUSION.getViewModel ? window.FUSION.getViewModel() : {};
      const layout = UI.fusionLayout(null, model);
      if (layout && layout.buttons) {
        for (let i = 0; i < layout.buttons.length; i++) {
          const btn = layout.buttons[i];
          if (hitButton(p, btn)) {
            fusionPointerButton(btn, i);
            return;
          }
        }
      }
      return;
    }
    if (state === "victory" || state === "roam") {
      if (hit(p, btnD)) { dash(); return; }
      if (!joy && (e.pointerType !== "mouse" || (p.x < W / 2 && p.y > 80))) {
        joy = { id: e.pointerId, x: p.x, y: p.y, dx: 0, dy: 0 };
      }
      return;
    }
    if (bossQ && !job?.reading) {
      // Use the same Boss count as drawBossQuiz: stacked bars shift the
      // answer board upward, and touch hitboxes must follow exactly.
      const visibleBosses = enemies.filter(isBossBarVisible).length;
      const layout = UI.bossQuizLayout(bossQ.ans.length, visibleBosses);
      for (let i = 0; i < layout.options.length; i++) {
        const option = layout.options[i];
        if (p.x >= option.x && p.x <= option.x+option.w && p.y >= option.y && p.y <= option.y+option.h) {
          answerBoss(i);
          return;
        }
      }
    }
    if (state === "play" && window.FUSION && typeof window.FUSION.getState === "function") {
      const fState = window.FUSION.getState();
      if (fState.state === "held" && hit(p, btnFusionHeld)) {
        if (openFusionPanel()) return;
      }
    }
    if (inter && hit(p, btnE)) {
      interact();
    } else if (hit(p, btnD)) {
      dash();
    } else if ((e.pointerType === "mouse" || (p.x < W / 2 && p.y > 80)) && !joy) {
      joy = { id: e.pointerId, x: p.x, y: p.y, dx: 0, dy: 0 };
    }
  });

  cv.addEventListener("contextmenu", e => e.preventDefault());
  cv.addEventListener("pointermove", e => {
    if (state === "overworld" && mapDrag && mapDrag.id === e.pointerId) {
      const p = pp(e);
      const dx = p.x - mapDrag.lastX, dy = p.y - mapDrag.lastY;
      mapDrag.lastX = p.x;
      mapDrag.lastY = p.y;
      if (Math.hypot(p.x - mapDrag.startX, p.y - mapDrag.startY) > 6) {
        mapDrag.dragged = true;
      }
      if (mapDrag.dragged && window.OVERWORLD?.pan) {
        window.OVERWORLD.pan(overworld, -dx, -dy);
      }
      return;
    }
    if (state === "levelup" && e.pointerType === "mouse") {
      const point = pp(e);
      const hitIndex = hitLevelUpCard(point);
      if (hitIndex >= 0) levelupFocus = hitIndex;
      levelupRerollHover = hitLevelUpReroll(point);
    }
    if(e.pointerType === 'mouse'){
      const available = quitConfirm ? UI.EXIT_BTNS
        : state === "pause" ? UI.pauseButtons(pausePage)
        : ["menu","won","lost"].includes(state) ? menuButtons() : null;
      const point = available?.length ? pp(e) : null;
      const over = point ? available.find(b=>hitButton(point,b)) : null;
      UI.setButtonHover?.(over?.id || null);
      if(over && !pendingMenuActivation) menuFocus = available.findIndex(b=>b.id===over.id);
    }
    if(state==='codex'){
      const p=pp(e),button=UI.codexButtons(codexTab,codexPage,codexWords().length,wordCodexState()).find(b=>hitButton(p,b));
      if(button)codexFocus=button.id;
    }
    if (joy?.id !== e.pointerId) return;
    const p = pp(e);
    const dx = p.x - joy.x, dy = p.y - joy.y;
    const n = Math.hypot(dx, dy);
    const s = n > 60 ? 60 / n : 1;
    joy.dx = (dx * s) / 60;
    joy.dy = (dy * s) / 60;
  });

  cv.addEventListener("pointerleave", () => {
    levelupRerollHover = false;
    UI.setButtonHover?.(null);
  });
  ["pointerup", "pointercancel", "lostpointercapture"].forEach(ev => {
    cv.addEventListener(ev, e => {
      if (disabledWordReplay(e)) return;
      if (joy?.id === e.pointerId) joy = null;
      if (state === "overworld" && mapDrag && mapDrag.id === e.pointerId) {
        const wasDragged = mapDrag.dragged;
        const p = pp(e);
        mapDrag = null;
        if (!wasDragged && ev === "pointerup") {
          // 純點擊（位移 <= 6px）：進行節點點選與移動
          const node = window.OVERWORLD?.hitTest(overworld, p.x, p.y);
          if (node) {
            if (node.id === overworld.currentId) {
              window.OVERWORLD.clearInspect(overworld);
              confirmOverworld();
            } else if (node.type === "stage" && !window.OVERWORLD.isEnterable(node)) {
              window.OVERWORLD.inspect(overworld, node.id);
            } else {
              const ok = window.OVERWORLD.moveTo(overworld, node.id);
              if (!ok && node.type === "stage") window.OVERWORLD.inspect(overworld, node.id);
            }
          }
        }
      }
    });
  });

  // ---------- 遊戲幀迴圈 ----------
  let frameError = false;
  function recoverFrameError() {
    closeDeliveryDiagnostics("frame-error");
    window.PLAYER_V3_LIVE?.release?.();
    releaseTrialBossMotion(STAGE.id);
    oilDrops.length = 0;
    frameError = false;
    inkTrail.reset(); sealNail.reset(); shikigami?.reset(); expansionSkills?.reset();
    bossCastStagger = { lastTelegraphAt: -99, lastActiveAt: -99 };
    mudZones = [];
    bossBanners = [];
    state = "menu";
    menuFocus = 0;
    menuFocusState = "menu";
    quitConfirm = false;
    keys.clear(); heldCodes.clear(); joy = null; gpMove = { x: 0, y: 0 };
    tutorial = null; bossQ = null; job = null; inter = null;
    oniDuel = null;
    sakuraWatchBoss = null;
    clearBambooParry();
    orders = []; enemies = []; gems = []; texts = []; rings = [];
    proj = []; needles = []; needleQueued = []; winds = []; ghosts = []; dragonShots = []; dragonScorches = []; crosscuts = []; barrierPulses = []; sacredSanctuary = null; splitblasts = []; duoShockwaves = []; inkfireMarks = []; enemyBullets = [];
    fusionEffects = []; fusionEffects._idCounter = 0;
    victorySeq = null; lampSeq = null; victoryBossPos = null; victoryBossEnt = null;
    FX.reset(); SKILLFX.reset(); RENDERER.clearShake();
    AUDIO.setSuspended(false);
  }
  function frame(now) {
    const frameStart = portPerf ? perfApi.clock() : 0;
    requestAnimationFrame(frame);
    if(window.M7?.pending){last=now;simulationCarry=0;return;}
    const blocked = window.HD2D_BOOT_STATUS?.blocked;
    if (blocked || window.HD2D_V04R?.waiting) {
      last = now;
      simulationCarry = 0;
      keys.clear(); heldCodes.clear(); joy = null; gpMove = { x: 0, y: 0 };
      if (!blocked) renderScene(window.HD2D_V04R);
      return;
    }
    if (!frameError) {
      try {
        criticalPath?.begin(now,frameStart);
        if (portPerf) portPerf.begin(now,frameStart);
        runFrame(now);
        if (portPerf) {
          const frameEnd = perfApi.clock();
          portPerf.end(frameEnd,perfScene(),!document.hidden,label => { perfText = label; });
          if (criticalPath?.current) {
            criticalPath.current.callbackEnd=frameEnd;
            criticalPath.current.diagnosticEnd=perfApi.clock();
          }
        }
        return;
      }
      catch (error) {
        criticalPath?.stop("frame-error");
        portPerf?.invalidate();
        frameError = true;
        state = "pause";
        keys.clear(); heldCodes.clear(); joy = null; gpMove = { x: 0, y: 0 };
        AUDIO.setSuspended(true);
        console.error("遊戲迴圈發生錯誤", error);
      }
    }
    const density = RENDERER.getDpr() || 1;
    ctx.setTransform(density, 0, 0, density, 0, 0);
    ctx.fillStyle = "#141b2b";
    ctx.fillRect(0, 0, (cv.width || W) / density, (cv.height || H) / density);
    ctx.fillStyle = "#fff1d4";
    ctx.font = "bold 20px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("發生錯誤，請重新整理。", 24, 60);
  }

  const stageChapter = () => {
    const s = window.STORY && typeof window.STORY.get === "function" && window.STORY.get(STAGE.id);
    if (s && typeof s.chapter === "number") return s.chapter;
    const idx = Object.keys(window.CONTENT.STAGES).indexOf(STAGE.id);
    return idx < 3 ? 1 : idx < 6 ? 2 : 3;
  };
  // HUD 需要的即時資料：武器冷卻比例、Boss、連擊與附近委託房屋（小地圖用）。
  function hudExtra(time) {
    const cd = {};
    if (WL.katana > 0) cd.katana = clamp((atkT - 0.1) / Math.max(0.01, wMax.katana - 0.1), 0, 1);
    for (const k of ["barrier", "needle", "boom", "thunder", "ink_trail", "seal_nail", "shikigami", ...(WL.fire===5?["fire"]:[])]) if (WL[k] > 0 && wMax[k] > 0) cd[k] = clamp(wT[k] / wMax[k], 0, 1);
    for (const id of expansionIds) if (WL[id] > 0 && wMax[id] > 0) cd[id] = clamp(wT[id] / wMax[id], 0, 1);
    const guideTarget = job ? job.to : nearestPickup();
    const bossHunting = elapsed >= DAWN && !bossEncounterComplete();
    const huntTarget = bossHunting ? bossHuntTarget() : null;
    const story = window.STORY && typeof window.STORY.get === "function" && window.STORY.get(STAGE.id);
    const bossTitle = huntTarget?.title || story?.bossTitle || "大妖";
    const pillarBoss = oniPillarRadar && oniDuel?.boss;
    const pillar = pillarBoss && pillarBoss.hp > 0 && !pillarBoss.dying ? pillarBoss.oniPillar : null;
    const parryLive = bambooParryLive();
    const parryV5 = !!parryLive?.v5;
    return {
      time, cd, inputMode, houses, cam: RENDERER.getCam(),
      seals:parryLive?.stones, sealArt,
      sealV5: parryV5,
      sealZones: parryV5 ? parryLive.stones.map(s => ({ id: s.id, ...s.zone })) : null,
      katanaEffectiveLevel: effectiveKatanaLevel(),
      katanaOriginalLevel: WL.katana,
      sealIntroRatio: parryV5 && parryLive.sealIntro > 0 ? 1 - parryLive.sealIntro / parryLive.sealIntroDuration : null,
      unsealOutroRatio: parryV5 && parryLive.unsealOutro > 0 ? 1 - parryLive.unsealOutro / parryLive.unsealOutroDuration : null,
      sealTalismanArt: sealVfx.ofuda || null,
      sealWardArt: sealVfx.wardRing || null,
      skillCounts: {seal_nail:sealNail.activeCount(), shikigami:shikigami?.activeCount()},
      curseSeconds: bossCurseRemaining,
      stageId: STAGE.id,
      bossTitle,
      lanternHit: Math.pow(clamp(lanternHitT / (lanternHitDuration || 1), 0, 1),1.45) * lanternHitStrength,
      lanternHitPhase: (lanternHitDuration-lanternHitT)*Math.PI*4.4 + Math.PI/2,
      // 固定在任務區旋轉的方向箭頭：破曉前或無待狩獵大妖時顯示委託方向，破曉後指向剩餘大妖。
      guideAngle: guideTarget ? Math.atan2(guideTarget.y - P.y, guideTarget.x - P.x) : null,
      bossAngle: huntTarget ? Math.atan2(huntTarget.y - P.y, huntTarget.x - P.x) : null,
      boss: bossHuntTarget() || enemies.find(e => e.type === "boss" && e.hp > 0 && !e.dying && !e.isClone && !e.clone && !e.isSummon && !e.summon) || null,
      oniPillar: pillar && !pillar.broken ? pillar : null,
      awakening: null, // hide retired seal HUD
      reading: {
        active: !!job?.reading,
        kind: job?.reading ? "delivery" : "boss",
        progress: job ? Math.min(1, (job.hold || 0) / READ_DWELL) : 0
      }
    };
  }

  function renderScene(spatial) {
    const collect = portPerf?.config?.isoCase === "logic" ? () => {} : drawWorld;
    return spatial.draw(STAGE.id,tiltK(),RENDERER.getCam(),frameShakeOffset,viewBounds(),state,collect);
  }

  function runFrame(now) {
    syncMenuFocus();
    // Render/UI remains clamped; game simulation catches up through bounded
    // <=50ms substeps instead of losing half the time on 10 FPS devices.
    const wallDt = Math.max(0, Math.min((now - last) / 1000, 0.2));
    const dt = Math.min(wallDt, 0.05);
    last = now;
    rainLoad = dt > 0.034 ? Math.min(2.2, rainLoad + 0.35) : Math.max(1, rainLoad - 0.12);
    levelupCooldown = Math.max(0, levelupCooldown - dt);
    if (pendingMenuActivation) {
      const action = pendingMenuActivation;
      if (state !== action.state || quitConfirm !== action.quitConfirm) pendingMenuActivation = null;
      else if ((action.remaining -= dt) <= 0) {
        pendingMenuActivation = null;
        activateMenu(action.id);
      }
    }

    // 不論遊戲處於何種狀態（結算、升級或暫停），每幀精準倒數冷卻時間
    if (endCooldown > 0) {
      endCooldown = Math.max(0, endCooldown - dt);
    }

    // 手把輪詢（包含搖桿蘑菇頭與按鈕）
    pollGamepad();

    const holdPerfScene = portPerf?.config.hold && state === "play";
    const hitStopped = RENDERER.updateEffects(holdPerfScene ? 0 : dt);
    if (state !== 'play' || tutorial) RENDERER.clearShake();

    if (pendingDepart && state === "overworld" && !artPending()) {
      pendingDepart = false;
      confirmOverworld();
    }
    // 面板背後的確認狀態沒了就回 play，避免 update 永遠不跑、整局卡在融合或換守。
    if (state === "charmswap" && !pendingCharmOffer) state = "play";
    if (state === "fusion") {
      const phase = window.FUSION && typeof window.FUSION.getState === "function" ? window.FUSION.getState().state : "";
      if (phase !== "confirming") state = "play";
    }
    // Never transfer accumulated play time across menus, pause or reading panels.
    if (state !== "play") simulationCarry = 0;
    const spatial = window.HD2D_V04R;
    const hd2dUpdateStart = spatial ? performance.now() : 0;
    const perfUpdateStart = portPerf ? perfApi.clock() : 0;
    const perfOldX = portPerf ? P.x : 0, perfOldY = portPerf ? P.y : 0;
    if (stepFinisher(wallDt)) {
      simulationCarry = 0;
    } else if (holdPerfScene) {
      simulationCarry = 0;
      if(window.DEV_MODE?.hd2dLabVersion?.(location)!=="v07")weatherClock += wallDt;
    } else if (state === "play") {
      simulationCarry = Math.min(0.2, simulationCarry + wallDt);
      for (let stepIndex = 0; stepIndex < 4 && simulationCarry > 0.000001; stepIndex++) {
        const stepDt = Math.min(0.05, simulationCarry);
        update(stepDt, hitStopped && stepIndex === 0);
        simulationCarry = Math.max(0, simulationCarry - stepDt);
        if (state !== "play" || finisherRemaining > 0) { simulationCarry = 0; break; }
      }
    } else if (state === "levelup" || state === "fusion") {
      simulationCarry = 0;
      // 升級選卡與融合確認期間凍結燈油消耗與遊戲時間，給予玩家安心閱讀與思考時間
    } else if (state === "lampout") {
      simulationCarry = 0;
      updateLampSequence(dt);
    } else if (state === "victory") {
      simulationCarry = 0;
      updateVictorySequence(dt);
    } else if (state === "roam") {
      simulationCarry = 0;
      updateVictoryRoam(dt);
    } else if (state === "won" && victorySeq) {
      coastKatanaWinds(dt);
    } else if (state === "overworld") {
      simulationCarry = 0;
      window.OVERWORLD.update(overworld, dt);
      if (overworldNoticeT > 0) overworldNoticeT = Math.max(0, overworldNoticeT - dt);
    if (overworldExitArmT > 0) overworldExitArmT = Math.max(0, overworldExitArmT - dt);
    }
    spatial?.updateTiming(now, performance.now() - hd2dUpdateStart);
    const shownParcel = job?.parcel && state === "play" && !tutorial && !artPending() && !isPortrait() && !CONTROLS.isOpen();
    listeningUI?.sync(shownParcel ? job.parcel : null, job?.reading === true);
    metaPanel?.sync(state === "menu" && !tutorial && !CONTROLS.isOpen(),
      state === "play" || state === "pause", metaGauge, canCastMeta(), state === "won" || state === "lost");
    // Noncombat rain carries on after the final Boss dies. It stops only when
    // leaving the run, pausing, or opening a reading/upgrade overlay.
    if (!holdPerfScene && STAGE.id === "rain-port" && (state === "play" || state === "victory" || state === "roam") &&
        !tutorial && !job?.reading) {
      const before=rainCycle.snapshot().level;
      const after=rainCycle.tick(wallDt);
      weatherClock+=wallDt;
      if(state==="play" && after.level!==before && after.heavy){
        AUDIO.rainPortHeavyRain?.();
        say("暴雨・海妖水術增幅 10%",P.x,P.y-100,"#d9f3ff");
      }
    }
    if (portPerf) {
      portPerf.time("update",perfApi.clock()-perfUpdateStart);
      if (criticalPath?.current) criticalPath.current.updateEnd=perfApi.clock();
      perfMoving = perfOldX !== P.x || perfOldY !== P.y;
    }
    // The compendium overlays its origin. A home visit must keep the cover
    // owned by the homepage, rather than entering the gameplay release path.
    const viewState = state === "codex" ? codexBack : state;
    const musicState = tutorial || finisherRemaining > 0 ? "pause" : viewState === "roam" ? "won" : viewState;
    AUDIO.updateBgm(dt, musicState, viewState === "overworld" ? 0 : elapsed, DAWN);

    if ((state === "won" || state === "lost") && !ended) {
      ended = true;
      recordRunResult(state === "won");
      if (state === "won") {
        if (!(hasStage58Audio() && AUDIO.stageEndingActive?.() === true)) AUDIO.fanfare();
      } else {
        AUDIO.leaveStageAudio?.();
        AUDIO.lose();
      }
    }
    if (state === "play") titleCardT = Math.max(0, titleCardT - dt);
    const screen = state === "codex" ? lastScreen : state === "menu" ? "menu" : state === "overworld" ? "map" : state === "won" || state === "lost" ? "end" : "run";
    const uiScreen = state === "overworld" ? "map" : state === "menu" ? "menu" : "other";
    if (document.body?.dataset && document.body.dataset.gameScreen !== uiScreen) document.body.dataset.gameScreen = uiScreen;
    if (screen !== lastScreen) { lastScreen = screen; fadeT = FADE_TIME; }
    fadeT = Math.max(0, fadeT - dt);

    const perfBeforeDraw = portPerf ? perfApi.clock() : 0;
    let worldMs = 0;
    const v = window.VIEWPORT?.get() || {offsetX:0,offsetY:0};
    const pixelScale = (v.scale || 1) * RENDERER.getDpr();
    ctx.setTransform(pixelScale, 0, 0, pixelScale, v.offsetX * pixelScale, v.offsetY * pixelScale);

    const bounds = window.VIEWPORT?.hudBounds() || viewBounds();
    btnPause.x = bounds.right - btnPause.w - Math.max(0, (44 / (window.VIEWPORT?.get().scale || 1) - btnPause.w) / 2);
    btnPause.y = bounds.top + 14;

    btnD.x = bounds.right - btnD.r * 3;
    btnD.y = bounds.bottom - btnD.r - 24;
    btnE.r = btnD.r;
    btnE.x = Math.min(bounds.right - btnE.r - 8, btnD.x + 22);
    btnE.y = btnD.y - 110;
    btnFusionHeld.x = btnE.x;
    btnFusionHeld.y = btnE.y - 85;
    const loading = artPending();
    if (spatial && (loading || viewState === "menu" || viewState === "overworld"))
      spatial.idle(loading ? "loading" : viewState);
    if (loading) {
      ctx.save();
      const area = viewBounds(), cover = window.ART?.cover;
      ctx.fillStyle = '#080c1a'; ctx.fillRect(area.left,area.top,area.width,area.height);
      if (cover) ctx.drawImage(cover,area.left,area.top,area.width,area.height);
      ctx.fillStyle = 'rgba(8,12,26,0.88)'; ctx.fillRect(area.left,area.top,area.width,area.height);
      UI.drawAssetProgress?.(ctx,true);
      if (STAGE.id === "rain-port" && window.S2_ART_PROD_CACHE?.finished !== true) {
        ctx.textAlign="center";ctx.fillStyle="#ffebca";
        ctx.font="bold 18px sans-serif";
        ctx.fillText("正在準備雨港正式場景…", (area.left+area.right)/2, area.bottom-68);
      }
      ctx.restore();
    } else if (viewState === "menu") {
      UI.drawMainMenu(ctx, STORE, now / 1000, menuFocus, {
        muted: AUDIO.isMuted?.(), audioBlocked: AUDIO.needsAudioGesture?.(), gamepad: inputMode === "gamepad"
      });
    } else if (viewState === "overworld") {
      window.OVERWORLD.draw(ctx, overworld, now / 1000, overworldNoticeT);
      if (state === "overworld" && overworldExitArmT > 0) {
        ctx.save();
        const msg = "再按一次返回主選單";
        ctx.font = "bold 18px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const tw = ctx.measureText(msg).width + 36;
        ctx.globalAlpha = Math.min(1, overworldExitArmT / 0.4);
        ctx.fillStyle = "rgba(20, 10, 14, 0.85)";
        ctx.fillRect(W / 2 - tw / 2, H - 120, tw, 36);
        ctx.fillStyle = "#ffe9a0";
        ctx.fillText(msg, W / 2, H - 102);
        ctx.restore();
      }
    } else {
      window.releaseRunCover?.();
      if (!spatial) return;
      frameShakeOffset = RENDERER.getShakeOffset(spatial.visualRandom);
      if (portPerf?.config.deliveryReading) tickPerfDeliveryBarrier(wallDt);
      if (portPerf) tickPerfStress(wallDt);
      const worldStart = portPerf ? perfApi.clock() : 0;
      portPerf?.pass("world");
      if (renderScene(spatial) === false) return;
      if (portPerf) {
        worldMs = perfApi.clock()-worldStart;
        if (criticalPath?.current) {
          const row=criticalPath.current, cam=RENDERER.getCam();
          row.worldStart=worldStart; row.worldEnd=worldStart+worldMs;
          row.camX=cam.x; row.camY=cam.y; row.run=perfRun;
        }
        portPerf.time("world",worldMs);
        portPerf.pass("ui");
      }
      // M5-51 foreground isolation (perf panel only): HD world above is
      // untouched; only the Canvas foreground/HUD synthesis below is skipped.
      const skipForeground = portPerf?.config?.isoCase === "foreground" || portPerf?.config?.isoCase === "logic";
      if (skipForeground) perfForegroundSkipped++;
      if (!skipForeground && (state === "victory" || state === "roam" || state === "lampout")) {
        const dawnP = victoryDawn();
        if (dawnP > 0) {
          const dawnGlow = ctx.createLinearGradient(0, 0, 0, H);
          dawnGlow.addColorStop(0, `rgba(255, 226, 165, ${0.42 * dawnP})`);
          dawnGlow.addColorStop(0.55, `rgba(255, 178, 105, ${0.14 * dawnP})`);
          dawnGlow.addColorStop(1, "rgba(255, 178, 105, 0)");
          ctx.fillStyle = dawnGlow;
          const area = viewBounds();
      ctx.fillRect(area.left, area.top, area.width, area.height);
          FX.glow(ctx, (area.left + area.right) / 2, area.top, 900, "#ffe0a4", 0.6 * dawnP);
        }
      }
      if (!skipForeground && state !== "victory" && state !== "lampout") {
        const dashMax = Math.max(0.6, 1.8 - b.dash * 0.38);
        const bossHunt = elapsed >= DAWN && !bossEncounterComplete();
        UI.drawHud(
          ctx, P, oil, maxOil, elapsed, DAWN, delivered, failed, score, level, xp, xpNeed(),
          job, hintT, orders, inter, bossQ, touch, joy, btnE, btnD, btnPause, WL, WI, b, nameT, GOAL_DELIVERIES,
          bambooParryLocked() ? dashMax : dashCd, dashMax, bossHunt, hudExtra(now / 1000)
        );
        if (state === "roam") {
          ctx.save();
          ctx.textAlign = "right";
          ctx.font = UI.readableFont(16, "700");
          ctx.fillStyle = "#fff2ce";
          ctx.fillText("返回結算", btnPause.x - 8, btnPause.y + btnPause.h / 2 + 6);
          ctx.restore();
        }
        let topBannerY = 68;
        // 反噬狀態常駐醒目提示：不扣油但禁止所有攻擊，明確顯示剩餘秒數。
        if (bossCurseRemaining > 0) {
          ctx.save();
          const label = `封印反噬・禁攻擊  ${Math.ceil(bossCurseRemaining)} 秒`;
          ctx.font = UI.readableFont(19, "900");
          const bw = Math.min(W - 22, Math.max(210, ctx.measureText(label).width + 38));
          const bx = W / 2 - bw / 2, by = 65;
          ctx.fillStyle = "rgba(37, 13, 40, 0.92)";
          ctx.beginPath();ctx.roundRect(bx, by, bw, 41, 9);ctx.fill();
          ctx.strokeStyle = "#e2a6dd";ctx.lineWidth = 1.8;
          ctx.beginPath();ctx.roundRect(bx + 0.8, by + 0.8, bw - 1.6, 39.4, 9);ctx.stroke();
          ctx.textAlign = "center";ctx.textBaseline = "middle";ctx.fillStyle = "#fff0fd";
          ctx.fillText(label, W / 2, by + 21, bw - 22);
          ctx.restore();
          topBannerY = 116;
        }
        const brokenOni = oniPillarEnabled && state === "play" &&
          enemies.find(e => (window.NIGHT_TOWN_ONI_COMBAT?.vulnerability(e) ?? 1) > 1);
        const pillarOni = oniPillarEnabled && state === "play" &&
          enemies.find(e => e.hp > 0 && !e.dying &&
            (e.oniPillar && !e.oniPillar.broken || formalOni && oniDuel?.boss===e));
        if (pillarOni) {
          ctx.save();
          const reduction = actualOniReduction(pillarOni);
          const label = oniHud.armor(pillarOni.oniPillar?.hits,reduction>0,reduction,pillarOni.oniPillar?.broken);
          ctx.font = UI.nightBossFont(17);
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.strokeStyle = "#392015"; ctx.lineWidth = 4;
          ctx.fillStyle = "#ffdf9b";
          ctx.strokeText(label,W/2,topBannerY+15,W-24);
          ctx.fillText(label,W/2,topBannerY+15,W-24);
          ctx.restore();
          topBannerY += 35;
        }
        const exhausted = (oniFinaleEnabled || oniSmashEnabled) && state === "play" && oniDuel?.boss.hazard?.kind === "oniExhausted";
        if (brokenOni || exhausted) {
          ctx.save();
          const h = brokenOni?.hazard ?? oniDuel.boss.hazard;
          const time = Math.max(0,h.duration-h.t).toFixed(1);
          const label = oniHud.recovery(brokenOni && h.damageMultiplier,time);
          ctx.font = UI.nightBossFont(19);
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.strokeStyle = "#392015"; ctx.lineWidth = 5; ctx.lineJoin = "round";
          ctx.fillStyle = brokenOni ? "#ffdf9b" : "#b7e5d7";
          ctx.strokeText(label,W/2,topBannerY+15,W-24);
          ctx.fillText(label,W/2,topBannerY+15,W-24);
          ctx.restore();
          topBannerY += 35;
        }
        if (bossBanners.length && state === "play") {
          ctx.save();
          ctx.font = STAGE.id === "night-town" ? UI.nightBossFont(15) : UI.readableFont(15,"800");
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          for (const bn of bossBanners) {
            const alpha = Math.min(1, bn.life / 0.45);
            const bw = Math.min(W - 36, Math.max(180, ctx.measureText(bn.text).width + 34));
            const bx = W / 2 - bw / 2;
            const by = topBannerY;
            ctx.globalAlpha = 0.92 * alpha;
            ctx.fillStyle = "rgba(22, 16, 28, 0.86)";
            ctx.beginPath();
            ctx.roundRect(bx, by, bw, 27, 8);
            ctx.fill();
            ctx.strokeStyle = bn.color || "#ffb3ba";
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.roundRect(bx + 0.7, by + 0.7, bw - 1.4, 25.6, 8);
            ctx.stroke();
            ctx.fillStyle = "#fff6ee";
            ctx.fillText(bn.text, W / 2, by + 14, bw - 20);
            topBannerY += 32;
          }
          ctx.restore();
        }
        if (STAGE.id === "rain-port" && state === "play" && rainCycle.snapshot().heavy) {
          ctx.save();
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.font = UI.readableFont(17,"900");
          ctx.fillStyle = "#e7f8ff"; ctx.shadowColor = "#103854";
          ctx.shadowBlur = portPerf?.config.uiShadows === "off" ? 0 : 7;
          ctx.fillText("暴雨・海妖水術傷害 +10%", W / 2, Math.max(144, topBannerY + 10), Math.max(160, W - 30));
          ctx.restore();
        }
        if (typeof UI.drawCharmHud === "function") {
          UI.drawCharmHud(ctx, {
            charms: charmViewList(),
            maxSlots: CHARM_SLOT_MAX,
            pendingDrop: charmPendingView(),
            inputMode
          });
        }
        if (state === "play" && window.FUSION?.getState?.().state === "held") {
          const tag = UI.FUSION_REOPEN_BTN;
          if (tag) {
            btnFusionHeld.x = tag.x + tag.w / 2;
            btnFusionHeld.y = tag.y + tag.h / 2;
            btnFusionHeld.r = Math.min(24, tag.h / 2);
          }
          UI.drawFusionReopenButton?.(ctx);
        }
        if (surgeWarningT > 0) UI.drawSurgeWarning(ctx, surgeWarningT);
        if (state === "play") drawDragonHudOverlay(frameShakeOffset);
        if (titleCardT > 0 && state === "play") UI.drawTitleCard(ctx, STAGE, stageChapter(), titleCardT);
        // Preserve official boss spawn order, excluding clones/summons from official HP bars.
        const liveBosses = enemies.filter(isBossBarVisible)
          .sort((a,b) => (a.bossIndex ?? 0) - (b.bossIndex ?? 0));
        const sealFade = bossSealBreak?.boss && liveBosses.includes(bossSealBreak.boss)
          ? Math.max(0,1-(performance.now()-bossSealBreak.at)/850) : 0;
        // During delivery reading only the Boss HP bars remain. Boss quiz
        // answers are intentionally disabled there, so do not draw inert
        // clickable-looking options over the active delivery answer panel.
        const deliveryAvoid = job?.reading ? ansPos(job.to).slice(0,deliveryPadCount()).map(p=>{
          const point=window.VIEWPORT?.worldToScreen?.(p.x,p.y,RENDERER.getCam(),frameShakeOffset);
          const zoom=window.VIEWPORT?.worldZoom?.() || 1;
          return point ? {x:point.x-108*zoom,y:point.y-30*zoom,w:216*zoom,h:66*zoom} : null;
        }).filter(Boolean) : null;
        if (bossQ || liveBosses.length) UI.drawBossQuiz(
          ctx, job?.reading ? null : bossQ, inputMode, liveBosses, sealFade, bossCurseRemaining, deliveryAvoid
        );
        if (state === "levelup") UI.drawLevelUp(ctx, level + 1, choices, WL, WI, rerolls, now / 1000, levelupFocus, inputMode, null, levelupRerollHover);
        if (state === "fusion" && window.FUSION && typeof UI.drawFusion === "function") {
          const model = window.FUSION.getViewModel ? window.FUSION.getViewModel() : {};
          UI.drawFusion(ctx, model, fusionFocus, inputMode);
        }
        if (state === "charmswap" && typeof UI.drawCharmSwap === "function") {
          const swapHits = UI.drawCharmSwap(ctx, {
            charms: charmViewList(),
            pending: charmPendingView(),
            selectedIndex: charmSwapIndex,
            inputMode
          });
          if (Array.isArray(swapHits)) charmSwapHits = swapHits;
        }
        if (state === "pause") {
          UI.drawPauseMenu(ctx, AUDIO.isMuted ? AUDIO.isMuted() : false, quitConfirm ? 0 : menuFocus, pausePage);
          if (quitConfirm) UI.drawExitConfirm(ctx, menuFocus, quitTarget);
        }
        if (state === "won" || state === "lost") UI.drawEndScreen(ctx, state, runSummary.score, runSummary.delivered, failed, misses, menuFocus, { ...runSummary, won: state === "won", time: now / 1000 });
      }
    }

    if (state === "codex" && !compendium) {
      if (codexTab === "words" && window.CARD_GALLERY_UI && typeof UI.wordGallery === "function") {
        applyWordCodex({ type: "page", delta: 0 });
      } else {
        const lastPage=codexTab==='cards'?Math.ceil(UI.CARD_LIST.length/UI.codexRows())-1:Math.ceil(codexWords().length/15)-1;
        codexPage=clamp(codexPage,0,Math.max(0,lastPage));
      }
      UI.drawCodex(ctx, STORE, codexWords(), codexTab, codexPage, codexBack === "play" || codexBack === "pause", codexFocus, wordCodexState());
    }
    if (tutorial) UI.drawTutorial(ctx, tutorial, inputMode);
    if (fadeT > 0) UI.drawFade(ctx, fadeT / FADE_TIME);

    if (STORE.canSave && !STORE.canSave()) {
      const area = viewBounds();
      ctx.save();
      ctx.fillStyle = "#32151d";ctx.fillRect(area.left, area.bottom - 34, area.width, 34);
      ctx.fillStyle = "#ffcfb4";ctx.textAlign = "center";ctx.font = UI.readableFont(14, "bold");
      ctx.fillText("本機無法儲存進度，重新整理會遺失未儲存紀錄。", (area.left + area.right) / 2, area.bottom - 11);
      ctx.restore();
    }
    const tsunamiWarning=state==="play"&&oniDuel?.harbor?oniDuel.boss.hazard:null;
    if(unifiedLabEnabled&&oniDuel?.harbor&&typeof document!=="undefined"&&document.documentElement){
      const boss=oniDuel.boss,h=boss?.hazard;
      document.documentElement.dataset.harborCast=[h?.kind||"",h?.phase||"",boss?.invulnerable?"1":"0",boss?.harborHidden?"1":"0",String(boss?.hp|0)].join("|");
    }
    if(classroom && tsunamiWarning?.phase==="telegraph"){
      window.M7.harborCurrent(ctx,tsunamiWarning,window.VIEWPORT?.hudBounds?.()||viewBounds(),pixelScale,v);
    } else if(["harborTsunami","harborChase"].includes(tsunamiWarning?.kind)&&tsunamiWarning.phase==="telegraph"){
      const area=window.VIEWPORT?.hudBounds?.()||viewBounds(),d=tsunamiWarning.direction;
      const rotation={right:0,left:Math.PI,down:Math.PI/2,up:-Math.PI/2}[d];
      const symbol="\u27A1\uFE0E";
      ctx.save();
      ctx.setTransform(pixelScale,0,0,pixelScale,v.offsetX*pixelScale,v.offsetY*pixelScale);
      const size=Math.min(86,Math.max(64,Math.min(area.width,area.height)*.14));
      ctx.font="900 "+size+"px 'Segoe UI Symbol', sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";
      ctx.fillStyle="#fff0a0";ctx.strokeStyle="#8a260e";ctx.lineJoin="round";ctx.lineWidth=10;
      const beat=(tsunamiWarning.t%0.9)/0.9;
      const push=beat*48;
      ctx.globalAlpha=.58+.42*Math.sin(Math.PI*beat);
      const horizontal=d==="right"||d==="left";
      if(tsunamiWarning.kind==="harborChase"){
        // Chase = a fast moving cyan double-arrow stream across the middle,
        // visually distinct from the amber full-edge tsunami wall.
        const sign=d==="right"?1:-1, travel=(tsunamiWarning.t%0.48)/0.48;
        const y=area.top+area.height*.48;
        ctx.fillStyle="#d0faff";ctx.strokeStyle="#164d78";
        ctx.lineWidth=9;ctx.globalAlpha=.80+.20*Math.sin(travel*Math.PI);
        ctx.font="900 "+Math.round(size*1.22)+"px 'Segoe UI Symbol', sans-serif";
        const span=area.width*.64,spacing=span/4;
        for(let i=0;i<4;i++){
          const x=(area.left+area.right)/2+sign*((i-1.5)*spacing+(travel-.5)*spacing*.52);
          ctx.save();ctx.translate(x,y);ctx.rotate(rotation);
          ctx.strokeText("\u276F", -size*.32,0);ctx.fillText("\u276F",-size*.32,0);
          ctx.strokeText("\u276F", size*.32,0);ctx.fillText("\u276F",size*.32,0);
          ctx.restore();
        }
        ctx.restore();
      }else if(isBatchBCandidate() && typeof UI.tsunamiWarningLayout==="function"){
      const liveBossCount=Math.max(1,enemies.filter(e=>e.type==="boss"&&e.hp>0&&!e.dying&&!e.isClone&&!e.clone&&!e.isSummon&&!e.summon).length);
      const layout=UI.tsunamiWarningLayout({bounds:area,direction:d,t:tsunamiWarning.t,btnD,btnE,
        hasInteract:!!inter,hasBoss:true,bossCount:liveBossCount,quizCount:bossQ?.ans?.length||3,ctx});
      ctx.font="900 "+layout.size+"px 'Segoe UI Symbol', sans-serif";
      ctx.globalAlpha=layout.alpha;
      for(const arrow of layout.arrows){
        ctx.save();ctx.translate(arrow.x,arrow.y);ctx.rotate(arrow.rotation);
        ctx.strokeText(symbol,0,0);ctx.fillText(symbol,0,0);ctx.restore();
      }
      ctx.restore();
      }else{
      const n=Math.max(3,Math.floor((horizontal?area.height:area.width)/(size*1.1)));
      for(let i=0;i<n;i++){
        const x=horizontal?(d==="right"?area.left+size*.6+push:area.right-size*.6-push):area.left+(i+.5)*area.width/n;
        const y=horizontal?area.top+(i+.5)*area.height/n:(d==="down"?area.top+size*.6+push:area.bottom-size*.6-push);
        ctx.save();ctx.translate(x,y);ctx.rotate(rotation);
        ctx.strokeText(symbol,0,0);ctx.fillText(symbol,0,0);ctx.restore();
      }
      ctx.restore();
      }
    }
    if (PERF_DEBUG && screen === "run") {
      // Count is deliberately sampled once at paint time: no extra enemy
      // searches, no browser console logging and no FPS polling timer.
      const area = window.VIEWPORT?.hudBounds?.() || viewBounds();
      // Keep the diagnostics at the top CENTER rather than in the upper-left
      // player's oil/health HUD. Narrow landscapes shrink the panel to leave
      // the same left/right clearance for the HUD and minimap.
      const hudSideClearance = Math.max(282, 30 + 170 / Math.max(0.2, v.scale || 1));
      const perfWidth = Math.max(0, Math.min(324, area.right - area.left - 2 * hudSideClearance));
      const perfX = (area.left + area.right - perfWidth) / 2;
      const perfY = area.top + 6;
      ctx.save();
      ctx.setTransform(pixelScale, 0, 0, pixelScale, v.offsetX * pixelScale, v.offsetY * pixelScale);
      ctx.fillStyle = "rgba(15,24,35,.89)";
      ctx.fillRect(perfX, perfY, perfWidth, 48);
      ctx.fillStyle = "#f1f8ff";
      ctx.font = "bold 14px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      const barrierHud = portPerf?.config.deliveryReading
        ? ` | 結界 ${deliveryBarrierMode()==="original"?"原光柵":deliveryBarrierMode()==="off"?"隔離":"分層"}` : "";
      ctx.fillText(perfText + barrierHud, perfX + perfWidth / 2, perfY + 6, perfWidth - 12);
      ctx.fillText(`enemy ${enemies.length} | XP gems ${gems.length} | time ${Math.round(elapsed)}s`,
        perfX + perfWidth / 2, perfY + 27, perfWidth - 12);
      ctx.restore();
    }
    if (finisherRemaining > 0 && (state === "play" || state === "victory")) {
      ctx.save();
      ctx.setTransform(pixelScale,0,0,pixelScale,v.offsetX*pixelScale,v.offsetY*pixelScale);
      drawFinisher(ctx,viewBounds());
      ctx.restore();
    }
    if (criticalPath?.current) criticalPath.current.hudEnd=perfApi.clock();
    c3aDiagnostics?.();
    devStatusUpdate?.();
    if (portPerf) portPerf.time("ui",Math.max(0,perfApi.clock()-perfBeforeDraw-worldMs));

  }

  function perfScene() {
    if (STAGE.id !== "rain-port" || state !== "play") return `${STAGE.id}/${state}`;
    const boss = enemies.find(e => e.type === "boss" && e.hp > 0 && e.hazard);
    const late = Math.floor(elapsed / 300) * 5;
    const hazard = boss ? `${boss.hazard.kind}:${boss.hazard.phase || "?"}` : "no-boss-cast";
    let active = (perfSkillFixture?.sanctuary || sacredSanctuary)?.life > 0 ? "field" : "";
    for (const name in perfCastUntil) if (perfCastUntil[name] > elapsed) active += `+${name}`;
    return `rain-port/${late}m/${perfMoving ? "moving" : "still"}/${hazard}/${active || "no-recent-cast"}`;
  }

  function perfEnemyStats() {
    const enemyTypes = Object.create(null);
    let bossCount = 0, tagged = 0, minTaggedHp = Infinity;
    for (const e of enemies) {
      const t = e.type || "unknown";
      enemyTypes[t] = (enemyTypes[t] || 0) + 1;
      if (e.perfStress) {
        tagged++;
        if (e.type !== "boss" && Number.isFinite(e.hp) && e.hp < minTaggedHp) minTaggedHp = e.hp;
      }
      if (e.type === "boss" && e.hp > 0) bossCount++;
    }
    return {
      enemyTypes,
      bossCount,
      tagged,
      minTaggedHp: Number.isFinite(minTaggedHp) ? Math.round(minTaggedHp) : null
    };
  }

  function perfSnapshot() {
    const harbor = window.S2_ART_PROD_CACHE;
    const s2Images = [harbor?.buildings,harbor?.props,harbor?.environment,harbor?.tiles?.stoneVariants,
      harbor?.tiles?.woodVariants,harbor?.tiles?.transitions?.h,harbor?.tiles?.transitions?.v]
      .flatMap(entries => entries?.map(entry => entry._img) || []);
    const imageRefs = [...Object.values(window.ART || {}),...Object.values(window.PORT_ART || {}),
      ...Object.values(window.BOSS_HAZARD_ART_IMG || {}),...Object.values(window.PORT_ENEMIES || {}),...s2Images]
      .filter(image => image?.naturalWidth);
    const images = new Set(imageRefs);
    let imagePixels = 0;
    for (const image of images) imagePixels += image.naturalWidth * image.naturalHeight;
    const worldImages = new Set([...Object.values(window.ART || {}),...Object.values(window.PORT_ART || {}),...s2Images]
      .filter(image => image?.naturalWidth));
    let worldImagePixels = 0;
    for (const image of worldImages) worldImagePixels += image.naturalWidth * image.naturalHeight;
    const enemyStats = perfEnemyStats();
    return {stage:STAGE.id, run:perfRun, gameState:state, elapsed:Math.round(elapsed),
      player:[Math.round(P.x), Math.round(P.y)], moving:perfMoving,
      levels:{...WL}, boss:enemies.filter(e => e.type === "boss" && e.hp > 0)
        .map(e => ({name:e.title, hazard:e.hazard?.kind, phase:e.hazard?.phase})),
      sanctuarySeconds:sacredSanctuary?.life > 0 ? sacredSanctuary.life : 0,
      rain:rainCycle.snapshot().level, gems:gems.length, fixtureGems:perfGemFixture?.length ?? null,
      foregroundSkipped:perfForegroundSkipped,
      enemies:enemies.length, enemyTypes:enemyStats.enemyTypes, enemyBullets:enemyBullets.length,
      projectiles:proj.length+needles.length+winds.length+dragonShots.length,
      effects:FX.stats?.(), skillEffects:SKILLFX.stats?.(), fusion:fusionEffects.length,
      skillCasts:{...perfSkillCasts}, skillFxEvents:{...perfSkillFxEvents},
      skillObjects:{katana:winds.length, needle:needles.length+needleQueued.length,
        boom:proj.length, fire:dragonShots.length},
      perfStress:{preset:perfStressActive, ready:perfStressReady,
        route:perfStressRoute?.map(({x,y}) => [x,y]),
        tagged:enemyStats.tagged, initialSpawns:perfStressInitSpawns,
        topUpCount:perfStressTopUpCount, minTaggedHp:enemyStats.minTaggedHp,
        routePoints:perfStressRoute?.length || 0},
      violet:inkTrail.snapshot(), sealNail:sealNail.snapshot(WL.seal_nail,buildMutations), shikigami:shikigami?.snapshot(),
      chunkCache:WORLD_STATE.getCacheSize?.(), activeChunks:activeChunks.length, text:texts.length,
      orders:orders.length, reviewMisses:misses.length,
      images:{ready:images.size,references:imageRefs.length,pixels:imagePixels,
        world:{ready:worldImages.size,pixels:worldImagePixels},
        resources:{...perfResources,longTasks:perfResources.longTasks ? {...perfResources.longTasks} : null},
        upgradeCards:window.__YOKAI_UPGRADE_PHASE42?.cardCacheStats?.()},
      canvases:RENDERER.performanceStats?.(),
      jsHeapBytes:performance.memory?.usedJSHeapSize ?? null,
      viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio,tilt:tiltK(),zoom:window.VIEWPORT?.worldZoom?.()}};
  }

  if (portPerf) {
    Object.defineProperty(perfApi,"config",{get: () => portPerf.config});
    window.PORT_PERF.instrument = portPerf.instrument;
    window.PORT_PERF.skill = (id,event) => {
      perfCastUntil[id] = elapsed + .65;
      perfSkillFxEvents[id] = (perfSkillFxEvents[id] || 0) + 1;
      if (["cast","swing","strike","fire"].includes(event)) perfSkillCasts[id] = (perfSkillCasts[id] || 0) + 1;
    };
    portPerf.instrument(ctx,"main");
    document.addEventListener("visibilitychange",portPerf.invalidate);
    const api = {
      report: () => ({...portPerf.report(), state:perfSnapshot()}),
      startDamageAudit() {
        RENDERER.startDamageAudit();
        portPerf.startDamageTiming();
      },
      finishDamageAudit() {
        return {atlas:RENDERER.finishDamageAudit(),timing:portPerf.finishDamageTiming()};
      },
      clearDamageAtlas:RENDERER.clearDamageAtlas,
      startLongRunTiming: observe => portPerf.startLongRunTiming?.(observe),
      drainLongRunTiming: () => portPerf.drainLongRunTiming?.(),
      stopLongRunTiming: () => portPerf.stopLongRunTiming?.(),
      pollLongRun() {
        const es = perfEnemyStats();
        return {
          config:portPerf.config,
          frame:{fps:portPerf.currentFps()},
          state:{gameState:state, run:perfRun, elapsed:Math.round(elapsed * 100) / 100,
            player:[Math.round(P.x), Math.round(P.y)],
            enemies:enemies.length, enemyTypes:es.enemyTypes,
            enemyBullets:enemyBullets.length, projectiles:proj.length+needles.length+winds.length+dragonShots.length,
            fixtureGems:perfGemFixture?.length ?? null, bossCount:es.bossCount,
            perfStress:{tagged:es.tagged, initialSpawns:perfStressInitSpawns,
              topUpCount:perfStressTopUpCount, minTaggedHp:es.minTaggedHp,
              route:perfStressRoute?.map(({x,y}) => [x,y])}}
        };
      },
      // Only isolated LAN saves may restart a benchmark run: v06 export on
      // night-town, or the strict S4 LAN acceptance entry on bamboo-maze.
      ...((lanExportStorageKey || bambooLanStorageKey) && {
        restartOverrun() {
          const expectedStage = lanExportStorageKey ? "night-town" : "bamboo-maze";
          if (state !== "play" || STAGE.id !== expectedStage) throw new Error("需要對應關卡遊玩中");
          clearPerfStress();
          const hd = bambooLanStorageKey && window.HD2D_V04R;
          const compareMist = hd && hd.v1MistEvidence?.()?.off === false;
          start(STAGE.id);
          // Benchmark restarts preserve the explicit A arm before the next rAF.
          if (compareMist) hd.setV1MistOff?.(false);
          officialCombatSeed = 543;
          simulationCarry = 0;
        }
      }),
      // S4 isolated LAN only. Seed the synchronous reset and fixture separately:
      // asset initialization during start() must not shift enemy archetype draws.
      ...(bambooLanStorageKey && {
        startCriticalPath(at,select) {
          if (criticalPath || state!=="play" || STAGE.id!=="bamboo-maze") return false;
          criticalPath=window.HD2D_V04R?.startCriticalPath?.(at) ?? null;
          if (criticalPath && typeof select==="function") criticalPath.select=select;
          return !!criticalPath;
        },
        stopCriticalPath() {
          if (!criticalPath) return null;
          const result=criticalPath.stop();
          criticalPath=null;
          window.HD2D_V04R?.stopCriticalPath?.();
          return result;
        },
        restartV1Overrun(settings) {
          const previous = Math.random, before = perfRun;
          try {
            Math.random = expansionApi.randomFor(543);
            api.restartOverrun();
            Math.random = expansionApi.randomFor(officialCombatSeed);
            api.configure(settings);
            return {before, run:perfRun, seed:officialCombatSeed, elapsed, simulationCarry,
              player:[P.x,P.y], routeIndex:perfStressRouteIdx,
              roster:enemies.map(e=>[e.type,e.x,e.y,e.hp,e.speed,e.wob,e.perfStress])};
          } finally { Math.random = previous; }
        }
      }),
      resetSamples: () => portPerf.configure(portPerf.config),
      resolution: () => portPerf.config.resolution,
      refreshTerrain() { RENDERER.invalidateGroundCache?.(); },
      configure(options = {}) {
        const previous = portPerf.config;
        const {reviewHazards,...settings}=options;
        const review=window.DEV_MODE?.hd2dLabVersion?.(location)==='v07'&&STAGE.id==='rain-port'&&state==='play'&&['telegraph','active','tide'].includes(reviewHazards);
        const config = portPerf.configure(review?{...settings,hold:true}:settings);
        // M5-52: crop decisions are made at texture creation, so a panel
        // spriteOpt switch must retire resident entries (warmup re-creates).
        if (previous.spriteOpt !== config.spriteOpt) {
          try { window.HD2D_V04R?.invalidateTextures?.(); } catch {}
        }
        perfHazardFixture=null;
        if(review){
          // Pure presentation fixtures: never inserted into enemies, AI,
          // scoring, collision, audio, or student progression.
          const x=P.x,y=P.y,phase=reviewHazards==='tide'?'active':reviewHazards,active=phase==='active';
          const hazard=(kind,extra)=>({type:'boss',hp:1,x,y,stageId:'rain-port',hazard:{kind,phase,x,y,angle:0,t:active?.56:.42,duration:1,...extra}});
          perfHazardFixture=[
            hazard('tide',{safeOffset:100,safeWidth:130,progress:active?34:-280}),
            hazard('tidalFan',{x:x-225,y:y-45,r:480,startAngle:-Math.PI/3,endAngle:Math.PI/3,sweepPass:1,sweepReverse:false}),
            hazard('rainVortex',{x:x+90,y:y+45,vortexes:[[-80,-100],[35,60],[190,-65],[275,125],[-220,145]].map(([dx,dy],i)=>({x:x+dx,y:y+dy,r:35,hitRadius:55,fallProgress:active?[.86,.62,.43,.19,0][i]:0}))})
          ];
          if(reviewHazards==='tide')perfHazardFixture=perfHazardFixture.slice(0,1);
        }
        if (config.hold && !previous.hold) perfRainLoad = rainLoad;
        perfGemFixture = config.gems == null ? null : Array.from({length:config.gems}, (_,i) => {
          // Use a common, evenly distributed prefix for every count.
          const a = i * 2.39996323, r = 13.5 * Math.sqrt(i);
          return {x:P.x+Math.cos(a)*r,y:P.y+Math.sin(a)*r*.6,v:i%11===0 ? 3 : 1};
        });
        perfSkillFixture = null;
        if (config.rank) {
          const spec = resolveAttackSpec("barrier",config.rank,combatBuildState());
          window.barrierCoreArt?.(config.rank);
          perfSkillFixture = {
            pulse:{x:P.x,y:P.y,r:spec.radius,rank:config.rank,life:.60,max:.82},
            sanctuary:spec.sanctuary ? {x:P.x,y:P.y,r:spec.radius,life:1.35,maxLife:1.8,level:5} : null
          };
        }
        applyPerfStress(config);
        if (previous.resolution !== config.resolution || previous.smoothQuality !== config.smoothQuality) RENDERER.resize();
        return config;
      },
      async probeDecode() {
        // Explicit probe only. A warmed decode() may resolve immediately.
        return Promise.all(["barrier_core_main","barrier_core_lv5"].map(async key => {
          const image = window.ART?.[key];
          if (!image?.decode) return {key,status:"unavailable"};
          const started = perfApi.clock();
          try { await image.decode(); return {key,status:"resolved",ms:perfApi.clock()-started}; }
          catch { return {key,status:"rejected",ms:perfApi.clock()-started}; }
        }));
      },
      armDeliveryBarrier() {
        perfBarrierFreeze = null;
        animElapsed = 1;
        if (!perfBarrierJob) perfBarrierJob = {to:{x:P.x,y:P.y-70}, reading:true, barrierTimer:8};
        perfBarrierJob.barrierTimer = 8;
        perfBarrierJob.to.x = P.x;
        perfBarrierJob.to.y = P.y - 70;
      },
      freezeDeliveryBarrier(seconds) {
        perfBarrierFreeze = Number(seconds);
        animElapsed = 2.4;
        if (!perfBarrierJob) perfBarrierJob = {to:{x:P.x,y:P.y-70}, reading:true, barrierTimer:perfBarrierFreeze};
        perfBarrierJob.barrierTimer = perfBarrierFreeze;
        perfBarrierJob.to.x = P.x;
        perfBarrierJob.to.y = P.y - 70;
      }
    };
    window.YOKAI_PERF = api;
    if(window.DEV_MODE?.hd2dLabVersion?.(location)!=="v07")perfApi.mountPanel(document, api);
    const barrierLab = new URLSearchParams(location.search).get("barrier");
    if (barrierLab === "original" || barrierLab === "layered" || barrierLab === "off")
      api.configure({hold:true, deliveryReading:true, deliveryBarrier:barrierLab});
  }

  if (autoPlay) {
    const point = ({ x, y }) => ({ x, y });
    const shape = ({ x, y, r, rx, ry, angle, inner, round }) => ({ x, y, r, rx, ry, angle, inner, round });
    const enemyIds = new WeakMap();
    let enemyId = 0;
    let rangeRevision = -1, weaponRanges = {};
    const nearby = entity => dist(P, entity) < 1350;
    function dangerZones(enemy) {
      const h = enemy.hazard;
      if (!h || h.phase === "recovery" || h.hit) return [];
      // Complete candidate zones (capsule ends, wall flags, paint shapes)
      // instead of the lossy shape() projection below.
      if (h.bossMechanicsCandidate) {
        return window.BOSS_MECHANICS.renderZones(h).map(zone => ({
          ...zone, kind: h.kind, phase: h.phase, candidate: h.bossMechanicsCandidate,
          final: !!enemy.final, bossIndex: enemy.bossIndex ?? null,
          move: h.move || h.moveId || zone.move || zone.moveId || null,
          remaining: h.remaining ?? (Number.isFinite(h.duration - h.t) ? h.duration - h.t : null)
        }));
      }
      const lane = h.lanes?.[h.index];
      return (lane?.zones || (lane ? [lane] : h.vortexes || [h])).map(zone => ({
        ...shape(zone), kind: lane || h.vortexes ? "zone" : h.kind, phase: h.phase,
        final: !!enemy.final, bossIndex: enemy.bossIndex ?? null,
        remaining: h.remaining ?? (h.duration - h.t), length: h.length, gapAngle: h.gapAngle,
        gapWidth: h.gapWidth, safeOffset: h.safeOffset, safeWidth: h.safeWidth
      }));
    }
    const snapshot = (details = true) => {
      const orderHouse = ({ from, to, life }) => {
        const box = solids.find(solid => solid.houseId === from.id);
        return { from: point(from), to: point(to), life,
          pickup: box ? { x: (box.x0 + box.x1) / 2, y: box.y1 + 24 } : { x: from.x, y: from.y + 69 } };
      };
      const live = enemies.filter(e => e.hp > 0 && !e.dying && !e.done);
      const quizReady = sealQuiz.canAnswer(bossQ) && !job?.reading && bossQ.lock <= 0 && bossCurseRemaining <= 0;
      const padsReady = job && deliveryPadsReady();
      const answerOptions = padsReady ? (hiddenParcel() ? job.parcel.options.map(o => o.word) : job.ans) : [];
      const sword = WL.katana && resolveAttackSpec("katana", effectiveKatanaLevel(), getBuildState());
      if (rangeRevision !== buildRevision) {
        rangeRevision = buildRevision;
        weaponRanges = {};
        for (const id of ["thunder", "hamaya"]) {
          if (!WL[id]) continue;
          const { radius, range } = resolveAttackSpec(id, WL[id], getBuildState());
          weaponRanges[id] = { radius, range };
        }
      }
      return {
        stage: STAGE.id, state, standardRun, frameError, tutorial: !!tutorial, ready: !artPending(),
        elapsed, dawn: DAWN, oil, maxOil, level, xp, score, delivered, failed, goal: GOAL_DELIVERIES,
        speed: getEffectiveMoveSpeed(), magnet: getEffectiveMagnetRadius(), weaponRanges: structuredClone(weaponRanges),
        mud: mudZones.map(({x,y,r}) => ({x,y,r})), dashCd, dashT, inv: P.inv, player: point(P), face: P.faceAng,
        sword: sword && { cooldown: wT.katana, reach: sword.isAwakened ? sword.maxTravel : sword.reach, awakened: sword.isAwakened },
        interact: !!inter && !job, weaponLevels: { ...WL }, build: getBuildState(), passives: { ...b },
        late: { ...(autoPlay.terminalLate || lateStats) },
        choices: choices.map(c => ({ id: c.choiceId || c.id, name: c.n })), rerolls, choiceReady: levelupCooldown <= 0,
        orders: orders.map(orderHouse),
        job: job && {
          word: job.word.jp, to: point(job.to), correct: answerOptions.indexOf(job.word),
          pads: ansPos(job.to).slice(0, answerOptions.length).map((p, index) => ({
            ...point(p), index, available: job.eliminatedIdx !== index && !job.wrong?.includes(index)
          })),
          reading: !!job.reading, hold: job.hold, index: job.idx, timeLeft: job.barrierTimer,
          barrier: { x: job.to.x, y: job.to.y + 70, rx: 245, ry: 165 / tiltK() }
        },
        bossQuiz: bossQ && {
          ready: !!quizReady, word: bossQ.word.jp, correct: bossQ.ans.indexOf(bossQ.word),
          available: bossQ.ans.map((_, i) => i).filter(i => !bossQ.wrong.includes(i))
        },
        enemies: live.filter(e => e.type === "boss" || nearby(e)).map(e => {
          if (!enemyIds.has(e)) enemyIds.set(e, ++enemyId);
          return {
            ...point(e), id: enemyIds.get(e), type: e.type, hp: e.hp, max: e.max, speed: e.speed,
            shield: !!e.shield, final: !!e.final, required: bossSchedule.isOfficialBoss(e),
            wave: e.bossIndex == null ? null : e.bossIndex + 1
          };
        }),
        hazards: live.flatMap(dangerZones),
        bullets: enemyBullets.filter(nearby).map(({x,y,vx,vy}) => ({x,y,vx,vy})),
        gems: gems.filter(nearby).map(({x,y,v}) => ({x,y,v})),
        solids: solids.map(({x0,y0,x1,y1}) => ({x0,y0,x1,y1})),
        bounds: runBounds && Object.fromEntries(Object.entries(runBounds).filter(([,value]) => Number.isFinite(value))),
        result: runSummary && { elapsed: runSummary.elapsedSeconds, delivered: runSummary.delivered, score: runSummary.score },
        stats: JSON.parse(JSON.stringify(details ? autoPlay : {
          bosses: autoPlay.bosses, death: autoPlay.death, lastHit: autoPlay.lastHit, movement: autoPlay.movement,
          gems: { ...autoPlay.gems, onGroundXP: gems.reduce((sum, g) => sum + (g.done ? 0 : g.v), 0) },
          combat: autoPlay.combat, rally: autoPlay.rally, xpSpent: autoPlay.xpSpent, inMudTime: autoPlay.inMudTime,
          skills: autoPlay.skills, hitCount: autoPlay.hits?.length
        }))
      };
    };
    Object.defineProperty(window, "YOKAI_AUTOPLAY", { value: Object.freeze({ snapshot }) });
  }

  if (window.DEV_MODE && typeof window.DEV_MODE.isDevMode === "function" && window.DEV_MODE.isDevMode(location)) {
    window.DEV_TOOLS = window.DEV_MODE;
    const nodes = window.OVERWORLD && window.OVERWORLD.STAGE_NODES;
    const params = new URLSearchParams(location.search);
    const hdLab = window.DEV_MODE.hd2dLabVersion?.(location);
    const asked = hdLab==="v06" ? "night-town" : hdLab==="v07" ? "rain-port" : hdLab==="v08" ? "sakura-pass" : hdLab==="v09" ? "hyakki-kyoto" : hdLab==="v10" ? "snow-temple" : hdLab==="v11" ? "spirit-ferry" : hdLab==="v12" ? "yomi" : hdLab==="s4ab" ? "bamboo-maze" : hdLab==="s4br" ? "bamboo-maze" : oniTest ? "night-town" : params.get("stage");
    if (params.get("listenLab") === "1" && window.DEV_MODE.isDeliveryTrial(location) && window.UI_DELIVERY_LISTENING) {
      listeningLab = window.UI_DELIVERY_LISTENING.labSettings(document, params, window.CONTENT.getStageWords, {
        start(id, jp, marks, fault) {
          start(id);
          const word = ALL.find(w => w.jp === jp), route = orders[0];
          if (!word || !route) { listeningLab.showResult("本關目前沒有可用路線"); return; }
          const rows = new Map([[window.CARD_DELIVERY.DEV_KEY,
            JSON.stringify({ v: 1, marks: { [jp]: marks }, events: {}, awards: {} })
          ]]);
          listeningLabStorage = { getItem: key => rows.get(key) ?? null, setItem: (key, value) => rows.set(key, value) };
          tutorial = null;
          titleCardT = 0;
          runIntroOffered = true;
          spawnT = surgeT = orderT = Infinity;
          closeDeliveryDiagnostic(route, "fixture-replaced");
          orders = [{ ...route, word, fault,
            ...deliveryOrderDetails(word, marks, "fixture-memory", window.CARD_DELIVERY.DEV_KEY) }];
          Object.assign(P, { x: route.from.x, y: route.from.y + 64 });
          RENDERER.setCam(P.x - W / 2, P.y - H / (2 * tiltK()));
          listeningLab.showResult(`起始印記 ${marks}/4`);
          cv.focus?.({preventScroll:true});
        },
        pickup() {
          if (!listeningLabStorage || !orders.length || job || artPending()) return;
          AUDIO.unlockFromInput?.();
          inter = orders[0];
          interact();
          cv.focus?.({preventScroll:true});
        },
        arrive() {
          if (!listeningLabStorage || !job || state !== "play") return;
          Object.assign(P, { x: job.to.x, y: job.to.y + 70 });
          RENDERER.setCam(P.x - W / 2, P.y - H / (2 * tiltK()));
          cv.focus?.({preventScroll:true});
        }
      });
    }
    const bossLab = params.get("bossLab") === "1";
    const c3a = params.get("c3a");
    const b4Lan = window.DEV_MODE.isNightTownOniB4Lan?.(location);
    const reviewStage = bossLab && (window.DEV_MODE.isLoopback(location) || b4Lan) &&
      (c3a === "1" || c3a === "baseline" || c3a === "v2") &&
      (window.DEV_MODE.isStageLab(location) || c3a === "1" && asked === "hyakki-kyoto")
      ? window.DEV_MODE.acceptStage(asked, nodes, id => window.CONTENT.getStage(id)) : null;
    const waveParam = params.get("bossWave");
    function enterDevStage(id) {
      start(id);
      cv.focus?.({preventScroll:true});
      if (id === reviewStage && STAGE.id === id) {
        c3aBossLabRun = c3aBossVersion = c3a;
        preloadC3aStage(id);
      }
      const legacyBossLab = !c3a && (bossLab || (STAGE.id === "bamboo-maze" && params.get("bambooBossLab") === "1"));
      if (c3aBossLabRun || legacyBossLab) {
        bossLabRun = true;
        tutorial = null;
        const reviewWave = c3aBossLabRun && /^[1-4]$/.test(waveParam)
          ? Number(waveParam) - 1 : BOSS_TIMES.length - 1;
        elapsed = BOSS_TIMES[reviewWave] - .5;
        if (c3aBossLabRun) {
          const hp = params.get("bossHp");
          if (hp === "half" || hp !== "full" && reviewWave === BOSS_TIMES.length - 1) c3aHalfHealthWave = reviewWave;
          jumpToBossWave(reviewWave);
        }
        bossT = bossSchedule.nextSpawnRemaining(elapsed);
        titleCardT = 0;
        spawnT = 20;
        WL.katana = 3;
      }
      if (document.documentElement?.dataset) document.documentElement.dataset.devStage = STAGE.id;
    }
    // Only the isolated DEV hash exposes this short official-kill review.
    if (location.hash === "#finisher" && typeof document.createElement === "function") {
      const finisherReviewStage=params.get("finisherStage")==="rain-port"?"rain-port":"night-town";
      const panel=document.createElement("div");
      panel.style.cssText="position:fixed;bottom:12px;left:12px;z-index:30;background:#f9f4e9;color:#24180f;padding:8px;border-radius:6px";
      const button=document.createElement("button");button.type="button";button.textContent="準備尾刀演出";
      const status=document.createElement("span");
      button.addEventListener("click",()=>{
        const boss=STAGE.id===finisherReviewStage&&state==="play"&&enemies.find(e=>e.type==="boss"&&e.final&&e.hp>0&&bossSchedule.isOfficialBoss(e));
        if (!boss) {
          start(finisherReviewStage);jumpToBossWave(BOSS_TIMES.length-1);
          orders=[];job=null;spawnT=surgeT=orderT=Infinity;runIntroOffered=true;
          for(const id of Object.keys(WL)) WL[id]=0;
          button.textContent="尾刀試播";status.textContent="　尾王登場後再按一次";return;
        }
        if (!(finisherImage?.complete && finisherImage.naturalWidth>0)) {status.textContent="　尾刀圖尚未載入";return;}
        AUDIO.unlockFromInput?.();boss.shield=false;boss.quizzed=true;boss.revealT=0;
        bossQ=null;bossCurseRemaining=0;hurt(boss,boss.hp*100,false,false,"","katana");
        panel.style.display="none";cv.focus?.({preventScroll:true});
      });
      panel.append(button,status);document.body.appendChild(panel);
    }
    if (!unifiedLabEnabled) window.DEV_MODE.mountDevPanel(document, {
      dev: true,
      nodes,
      preselect: asked || (listeningLab ? "night-town" : ""),
      listeningLab: listeningLab?.mount,
      deliveryDiagnostics,
      getStage: id => window.CONTENT.getStage(id),
      onEnter: enterDevStage
    });
    const fullReviewStage = c3aFullVersion && window.DEV_MODE.acceptStage(asked, nodes, id => window.CONTENT.getStage(id));
    if ((reviewStage || fullReviewStage || oniTest) && typeof document.createElement === "function") {
      const review = document.createElement("details");
      review.id = "c3a-boss-review";
      review.open = oniTest || (reviewStage ? params.get("diagnostics") !== "0" : params.get("diagnostics") === "1");
      review.style.cssText = "position:fixed;bottom:8px;left:8px;z-index:21;max-width:calc(100vw - 16px);padding:8px;background:#f9f4e9;color:#24180f;font:14px/1.4 sans-serif";
      const summary = document.createElement("summary");
      const reviewLabel = oniTest ? "C3-B5" : oniB4 ? "C3-B4" : oniB3 ? "C3-B3" : oniR41 ? "C3-B2-R4.1" : oniR4 ? "C3-B2-R4" : oniR3 ? "C3-B2-R3" : oniR2 ? "C3-B2-R2" : oniFinaleEnabled ? "C3-B2-B" : oniDuelEnabled ? "C3-B2-A.1" : oniBreach ? "C3-B2-A" : oniCombatVersion ? `C3-B${oniCombatVersion}` : "C3-A";
      const fullRun = fullReviewStage || oniTest === "run";
      summary.textContent = fullRun ? `${reviewLabel} 完整跑關` : `${reviewLabel} Boss 診斷`;
      const status = document.createElement("p");
      status.id = "c3a-boss-status";
      const startButton = document.createElement("button");
      startButton.type = "button";
      startButton.textContent = fullRun ? "從 0:00 開始／重置" : "開始／重置 Boss";
      startButton.addEventListener("click", () => {
        enterDevStage(oniTest ? "night-town" : fullReviewStage || reviewStage);
        if (oniTest) review.open = false;
      });
      const cast = document.createElement("button");
      cast.type = "button";
      cast.textContent = "準備下一招";
      const currentBoss = () => enemies.find(e => e.type === "boss" && e.officialWaveBoss && e.hp > 0);
      const directReview = reviewStage || oniTest && oniTest !== "run";
      const readyForCast = boss => (c3aBossLabRun || oniTest && bossLabRun) && state === "play" && boss && !boss.shield &&
        !boss.hazard && !boss.revealT && !job?.reading && !(bossCurseRemaining > 0);
      cast.addEventListener("click", () => {
        const boss = currentBoss();
        if (readyForCast(boss)) boss.attackCd = 0;
        cv.focus?.({ preventScroll: true });
      });
      review.append(summary, status, startButton);
      if (directReview) review.appendChild(cast);
      if (oniDuelEnabled || oniTest) {
        const compare = document.createElement("details");
        const caption = document.createElement("summary");
        caption.textContent = "夜行町試玩入口";
        compare.appendChild(caption);
        const comparisons = window.DEV_MODE.isLoopback(window.location) ? [50,80,90].map(reduction =>
          [`尾王減傷 ${reduction}%`,`?dev=1&oniTest=boss&oniArmor=${reduction}`]) : [];
        for (const [label,href] of [["完整自然跑關","?dev=1&oniTest=run"],["尾王直達","?dev=1&oniTest=boss"], ...comparisons,
          ...(window.DEV_MODE.isLoopback(location) ? [["通用 Boss Lab","?dev=1&bossLab=configure"]] : []),
          ["繞屋快測","?dev=1&oniTest=chase"],["雷達破柱快測","?dev=1&oniTest=pillar"],["字型與 HUD","/c3b5-hud"]]) {
          const link = document.createElement("a");
          link.href = href;
          link.textContent = label;
          compare.append(link,document.createTextNode("　"));
        }
        review.appendChild(compare);
      }
      document.body.appendChild(review);
      c3aDiagnostics = () => {
        if (!review.open) return;
        const boss = c3aBossVersion || oniTest ? currentBoss() : null;
        const phase = boss?.hazard?.phase;
        const hazard = boss?.hazard;
        const attack = hazard?.title || hazard?.c3aMove || hazard?.attack || c3aAttackMedia(hazard, boss) || hazard?.kind;
        const label = boss ? `第 ${boss.bossIndex + 1} 波 ${boss.title} · ${boss.hp}/${boss.max} · ${boss.shield ? "封印" : [attack, phase].filter(Boolean).join(" ") || "待出招"}`
          : c3aBossVersion || oniTest && state === "play" ? "等待 Boss 出場" : "選擇開始進關";
        const art = oniR41?.recoveryArt && window.NIGHT_TOWN_BOSS_MOTION?.recoveryPreviewStatus();
        const artLabel = value => ({loading:"等待載入",ready:"圖集已載入",missing:"待提供圖集",invalid:"圖集未通過檢查"})[value];
        const recovery = art ? ` · 疲憊 ${artLabel(art.exhausted)} · 倒地 ${artLabel(art.down)}` : "";
        const b3Art = oniB3 && window.NIGHT_TOWN_BOSS_MOTION?.b3PreviewStatus();
        const b3ArtLabel = b3Art ? Object.entries(b3Art).map(([key,value])=>
          ` · ${{exhaust:"疲憊",down:"倒地",sweep:"橫掃",cleave:"直劈"}[key]} ${artLabel(value)}`).join("") : "";
        const rulesLabel = oniArmorTrial ? `減傷 ${oniArmorTrial}% · 靈針／靈陣／符咒 Lv5` :
          oniTest ? "正式規則" : c3a === "v2" ? "V2" : c3a === "1" ? "V1" : "原版";
        const description = `${rulesLabel} · ${label}${recovery}${b3ArtLabel}`;
        if (status.textContent !== description) {
          status.textContent = description;
          if (boss) {
            status.dataset.wave = boss.bossIndex + 1;
            status.dataset.sealed = String(boss.shield);
            status.dataset.hp = boss.hp;
            status.dataset.max = boss.max;
          } else {
            for (const name of ["wave", "sealed", "hp", "max"]) delete status.dataset[name];
          }
        }
        cast.disabled = !readyForCast(boss);
      };
      c3aDiagnostics();
    }
  }

  if (draftAudit && typeof document.createElement === "function") {
    const devInfo = document.createElement("details");
    devInfo.id = "dev-build-info";
    devInfo.style.cssText = "position:fixed;top:8px;right:8px;z-index:21;max-width:min(420px,calc(100% - 16px));background:#fff5dd;color:#25150f;padding:5px 8px;border-radius:6px;font:13px/1.4 system-ui";
    const badge = document.createElement("summary");
    const download = document.createElement("button");
    const details = document.createElement("p");
    const labLink = document.createElement("a");
    download.type = "button";
    download.textContent = "下載抽卡診斷 JSON";
    download.addEventListener("click",()=>{
      const url = URL.createObjectURL(new Blob([JSON.stringify(draftAudit,null,2)],{type:"application/json"}));
      const link = document.createElement("a");
      link.href = url;
      link.download = "yokai-draft-audit.json";
      link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    });
    labLink.href = "?dev=1&bossLab=configure";
    labLink.textContent = "通用 Boss Lab";
    for (const item of [badge,details,download]) devInfo.appendChild(item);
    if (window.DEV_MODE.isLoopback(location)) devInfo.appendChild(labLink);
    document.body.appendChild(devInfo);
    const params = new URLSearchParams(location.search);
    const invalidComparison = params.has("oniArmor") && !oniArmorTrial;
    if (invalidComparison) devInfo.open = true;
    const gatedSkills = [...BAMBOO_STARTER_CHOICES,...expansionIds];
    const pool = () => Object.keys(WI).filter(id=>!id.startsWith("fusion_") &&
      (!gatedSkills.includes(id) || STORE.isActiveSkillUnlocked(id)));
    const status = () => {
      const boss = devBattleLedger?.boss ?? oniDuel?.boss ?? enemies.find(e=>e.type==="boss" && e.hp>0 && e.final);
      const info = devBattleLedger?.final || battleMetrics(devBattleLedger);
      return {...info,build:window.DEV_MODE.BUILD_ID,pool:pool(),
        mode:invalidComparison ? "護甲比較參數無效" : unifiedLabEnabled ? "Boss Lab" :
          oniArmorTrial ? `護甲比較 ${oniArmorTrial}%` : oniTest==="run" ? "自然跑關" : oniTest || "DEV",
        stage:STAGE.id,state,armor:actualOniReduction(boss),selectedArmor:selectedOniReduction(),
        wave:boss && boss.bossIndex+1, hp:boss && Math.max(0,boss.hp), max:boss?.max,
        position:boss && {x:boss.x,y:boss.y}, player:{x:P.x,y:P.y},
        shield:boss?.shield, hazard:boss?.hazard && {kind:boss.hazard.kind,phase:boss.hazard.phase,t:boss.hazard.t},
        parry:bambooParrySnapshot(), parryShots:bambooParryLive()?.state.shots || [],
        bossId:boss?.trialBoss?.id, faceAng:boss?.faceAng,
        basicVisual:boss?.genericBasicVisual ?? null, basicPhase:boss?.genericBasic?.phase ?? null,
        basicHits:boss?.genericBasic?.hits ?? 0, basicWhiffs:boss?.genericBasic?.whiffs ?? 0,
        crowd:!!oniDuel?.crowd,weaponLevels:Object.fromEntries(Object.keys(WI).filter(id=>WL[id]>0).map(id=>[id,WL[id]])),
        level,oil,maxOil,mutations:[...buildMutations],latePicks:{...latePicks},
        passives:Object.fromEntries(UP.map(up=>[up.id,passiveStackCount(up.id)]))};
    };
    let statusAt = -Infinity;
    window.YOKAI_DEV_BUILD = {read:status,drafts:()=>structuredClone(draftAudit)};
    devStatusUpdate = (force = false) => {
      const now = performance.now();
      if (!force && now-statusAt<200) return;
      statusAt = now;
      const snapshot = status();
      badge.textContent = `${snapshot.build} · 技能池 ${snapshot.pool.length} · ${snapshot.mode}` +
        (snapshot.wave === 4 && snapshot.stage === "night-town" ? ` · 實際減傷 ${snapshot.armor}%` : "");
      details.textContent = invalidComparison ? "此網址未啟用護甲候選，請從夜行町比較入口重開。" :
        `實際減傷 ${snapshot.armor}% · 完整／破柱 ${snapshot.selectedArmor}%／${brokenOniReduction() ?? 0}% · 已記錄 ${draftAudit.length} 次抽卡`;
      if (unifiedLabRun) unifiedLabView?.refresh(devBattleLedger?.final || battleMetrics(devBattleLedger));
    };
    devStatusUpdate(true);
  }

  if (unifiedLabEnabled && window.DEV_BOSS_LAB) {
    const reviewVersion = window.DEV_MODE?.hd2dLabVersion?.(location);
    const onlyStage = reviewVersion === "v08" ? "sakura-pass" : reviewVersion === "v06" ? "night-town" : null;
    const stages = Object.fromEntries((window.OVERWORLD?.STAGE_NODES || []).filter(node=>
      !onlyStage || (node.stageId || node.id) === onlyStage).map(node=>{
      const id = node.stageId || node.id;
      const data = window.CONTENT.getStage(id);
      const waves = (data.pacing?.bossTimes || CFG.BOSS_TIMES).length;
      return [id,{name:node.label || id,waves,
        ...(allBossDuel ? {bossNames:Array.from({length:waves},(_,i)=>bossLabIdentity(id,i).title)} : {})}];
    }));
    const oilCapacity = config => {
      let lateOil = 0;
      for (let i=0;i<(config.late.oil_max || 0);i++)
        lateOil += window.GAME_UPGRADE_CHOICES.lateGain("oil_max",i,lateOil);
      return 100+30*(config.passives.oil_max || 0)+lateOil;
    };
    unifiedLabView = window.DEV_BOSS_LAB.mount(document,{
      stages,solo:allBossDuel,defaultStage:onlyStage||undefined,slots:MAX_ACTIVE_WEAPONS,oilCapacity,armor:formalPillarArmor,
      guardianMoves:(sakuraBossTrial || allBossDuel) ? window.SAKURA_GUARDIAN?.moves : null,
      princessMoves:sakuraPrincessTrial ? window.SAKURA_PRINCESS?.moves : null,
      tenguMoves:sakuraTenguTrial && !allBossDuel ? window.SAKURA_TENGU?.moves : null,
      // The bossMechanics entries swap the shipped S3 moves, so no honest baseline exists there.
      trials:bossMechanicsGate ? null : bossTrials?.TRIALS || null,
      bambooParryTrial:(window.DEV_MODE?.isBambooBRBossLabHD2D?.(window.location) && bossMechanicsGate) ? "竹筍彈刀 V3" : null,
      bossMechanicsMoves:bossMechanicsGate ? (window.BOSS_MECHANICS?.movesByStage() || null) : null,
      skills:Object.fromEntries(Object.entries(WI).filter(([id])=>!id.startsWith("fusion_")).map(([id,card])=>[id,card.zh])),
      passives:Object.fromEntries(UP.filter(card=>!card.consumable).map(card=>[card.id,{name:card.n,max:PASSIVE_MAX_STACKS[card.id]}])),
      late:Object.fromEntries(Object.keys(lateStats).map(id=>[id,`${UP.find(card=>card.id===id)?.n || "遠霞"}精進`])),
      mutations:Object.fromEntries(Object.entries(MUTATION_CONFIG).filter(([,m])=>m.inPool).map(([id,m])=>[id,{name:m.n,skill:m.skillId}])),
      canMutate:(id,list,levels)=>window.GAME_BUILD_RULES.canAddMutation(id,list,MUTATION_CONFIG,levels,MUTATION_SLOTS_PER_SKILL)
    },{
      start:startUnifiedBossLab,
      leave(){
        completeLabBattle("中止");
        unifiedLabRun = null;
        devBattleLedger = null;
        returnHome();
      }
    });
  }

  if (expansionLab && window.DEV_ACTIVE_SKILL_LAB) {
    const labSkills = ["katana","needle","fire","barrier","thunder","boom","ink_trail","seal_nail","shikigami",...expansionApi.ids];
    function startExpansionLab(settings) {
      const { scene } = settings;
      const stage = Object.hasOwn(window.CONTENT.STAGES, settings.stage) ? settings.stage
        : scene === "kyoto" ? "hyakki-kyoto" : "night-town";
      start(stage);
      officialCombatSeed = settings.seed >>> 0;
      expansionLabRandom = expansionApi.randomFor(officialCombatSeed);
      expansionLabRound = {...settings, review:true, balanceStats:{damage:0,hits:0,kills:0,oilLoss:0},
        katanaHits:{near:0,wind:0,both:0,crosscut:0}};
      publishKatanaHits?.(settings.diagnostics ? expansionLabRound.katanaHits : null);
      tutorial = null;
      titleCardT = 0;
      runIntroOffered = true;
      spawnT = surgeT = orderT = Infinity;
      orders = [];
      WL.katana = 0;
      for (const {id,rank,mutations} of settings.loadout) {
        WL[id] = rank;
        for (const variant of mutations) addMutation(variant);
        window.useSkillArt?.(id,rank);
        prepareApprovedSkillArt(id,rank);
      }
      buildRevision++;
      if (scene === "kyoto" && STAGE.id === "hyakki-kyoto") {
        P.x = 1350;
        P.y = (1 + 287.5/600) * WORLD_STATE.chunkHeight;
        syncWorld(true);
        RENDERER.setCam(P.x - W / 2, P.y - H / (2 * tiltK()));
      }
      const fixtureRandom = expansionApi.randomFor(settings.seed);
      const bossDistance = {closeBoss:100,midBoss:240,farBoss:360}[scene];
      const types = {
        empty:[], normal:["ghost","runner","shooter","ghost","ghost"],
        solo:["ghost"],
        tank:["tank","tank","tank","tank","tank"], boss:["boss"],
        bosses:["boss","boss","boss"], crowd:Array.from({length:96},(_,i)=>i%12===0?"tank":"ghost"),
        kyoto:Array.from({length:36},(_,i)=>i%9===0?"runner":i%6===0?"tank":"ghost")
      }[bossDistance ? "boss" : scene];
      for (const [i,type] of types.entries()) {
        const distance = bossDistance ?? (scene==="crowd" ? 120+fixtureRandom()*204 : scene==="kyoto"
          ? 125+Math.floor(i/4)*25+fixtureRandom()*12 : 154+i*14);
        const startAngle = bossDistance ? 0 : scene==="crowd" ? fixtureRandom()*Math.PI*2 : scene==="kyoto"
          ? i%4*Math.PI/2+(fixtureRandom()-.5)*.36 : i*.57-.36;
        for (let attempt=0; attempt<12; attempt++) {
          const angle=startAngle+attempt*Math.PI/6;
          const x=P.x+Math.cos(angle)*distance,y=P.y+Math.sin(angle)*distance;
          if (blocked(x,y,type==="boss" ? 52 : 16)) continue;
          const hp=type==="boss" ? 620 : type==="tank" ? 125 : 48;
          enemies.push({x,y,type,hp,max:hp,speed:type==="boss"?55:type==="tank"?42:scene==="kyoto"&&type==="runner"?110:76,
            flash:0,slowT:0,wob:i,attackCd:1.2,stageId:STAGE.id,
            processionLeader:scene==="kyoto" && type==="runner",
            bossIndex:i,officialWaveBoss:false,skillLabBoss:type==="boss",
            title:type==="boss"?"演練首領 "+(i+1):undefined});
          if (bossDistance) P.faceAng = angle;
          break;
        }
      }
      cv.focus?.({preventScroll:true});
    }
    publishKatanaHits = window.DEV_ACTIVE_SKILL_LAB.mount(expansionApi,{
      focusGame:()=>cv.focus?.({preventScroll:true}),
      start:startExpansionLab,
      late:seed=>{
        const loadout=["hamaya","wind_hole","ice_ball"].map(id=>({id,rank:5,mutations:[]}));
        startExpansionLab({loadout,scene:"boss",seed,stationary:true,diagnostics:false});
        WL.katana=5;
        for (const id of Object.keys(MUTATION_CONFIG)) addMutation(id);
        // Build the same spent passive ranks without triggering the healing
        // passive's combat effects before the controlled offer.
        Object.assign(b,{shield:6,shieldPicks:3,oilRegen:.18,heals:3,dmgUp:3,dmg:2.1,rate:3,crit:3,spd:3,dash:3,mag:3});
        maxOil=190;
        oil=190;
        level=60;
        xp=Array.from({length:5},(_,i)=>Math.round(CFG.xpNeed(level+i)*XP_NEED_SCALE)).reduce((a,b)=>a+b,0);
        offerUp();
      },
      pause:()=>togglePause(),
      build:()=>{ if (expansionLabRound) openCodex("build"); },
      draw:()=>{ if (expansionLabRound && state==="play") offerUp(); },
      diagnostics:value=>{
        if (expansionLabRound) expansionLabRound.diagnostics=value;
        publishKatanaHits?.(value ? expansionLabRound?.katanaHits : null);
      },
      snapshot:()=>({
        state, elapsed, orderCount:orders.length, stage:STAGE.id, scene:expansionLabRound?.scene,
        seed:expansionLabRound?.seed, oil, balanceStats:expansionLabRound?.balanceStats && {...expansionLabRound.balanceStats},
        needle:{cooldown:wT.needle, active:needles.length, queued:needleQueued.length},
        sword:{cooldown:wT.katana, hits:{...expansionLabRound?.katanaHits},
          waves:winds.map(w=>({travel:w.traveled,cap:w.maxTravel,hits:w.hits.size}))},
        courier:{x:P.x,y:P.y},
        enemies:enemies.filter(e=>e.hp>0).map(e=>({
          x:e.x,y:e.y,hp:e.hp,type:e.type,
          ...(wolfMeteorVersion()>=3 && {feared:shikigami.isFeared(e),armor:shikigami.armorMultiplier(e)})
        })),
        build:getBuildState(), choices:state==="levelup" ? choices.map(c=>c.choiceId) : [],
        level,rerolls,lateStats:{...lateStats},
        effects:expansionSkills.visuals(P).map(({id,event})=>({id,event})),
        violet:inkTrail.snapshot(),sealNail:sealNail.snapshot(WL.seal_nail,buildMutations),
        shikigami:shikigami?.snapshot()
      })
    },{
      ids:labSkills.filter(id=>WI[id]&&WEAPON_UPGRADES[id]),
      stages:Object.values(window.CONTENT.STAGES).map(({id,name})=>({id,name})),
      cards:WI,upgrades:WEAPON_UPGRADES,mutations:MUTATION_CONFIG
    });
  }
  // Fusion Lab — explicitly local dev-only. It never ships a test hook on the public host.
  const fusionLabAvailable = () => window.DEV_MODE?.isFusionLab?.(window.location) === true;

  if (fusionLabAvailable()) {
    const baseSkills = ["katana", "fire", "barrier", "thunder", "boom"];
    const allowedStages = ["night-town", "rain-port"];
    let labStarted = false;

    function labBegin(stageId = STAGE.id) {
      const chosen = allowedStages.includes(stageId) ? stageId : "rain-port";
      if (!labStarted || STAGE.id !== chosen || (state !== "play" && state !== "levelup")) {
        start(chosen);
      }
      labStarted = true;
      state = "play";
      tutorial = null;
      tutorialSkipped = true;
      AUDIO.setSuspended?.(false);
      return chosen;
    }

    function labCleanBuild() {
      // Clear lingering missiles, auras and burn zones before changing loadout.
      for (const id of Object.keys(WL)) WL[id] = 0;
      for (const id of Object.keys(wT)) wT[id] = 0.16;
      buildRevision++;
      buildMutations = [];
      buildDuos = [];
      fusionToken = null;
      fusionFocus = 0;
      fusionEffects = []; fusionEffects._idCounter = 0;
      fusionStats = { casts: 0, directDmg: 0, scorchDmg: 0, byKind: {} };
      pendingFusionCompensation = false;
      winds = []; crosscuts = []; ghosts = []; dragonShots = []; dragonScorches = [];
      barrierPulses = []; sacredSanctuary = null; proj = []; needles = [];
      splitblasts = []; duoShockwaves = []; inkfireMarks = [];
      atkT = 0.16;
      playerAttackPoseT = 0;
      window.FUSION?.reset?.();
    }

    const labSnapshot = () => ({
      stage: STAGE.id,
      state,
      levels: Object.fromEntries([...baseSkills].map(k => [k, WL[k] || 0])),
      fused: Object.keys(WL).filter(k => k.startsWith("fusion_") && WL[k] > 0),
      fusionState: window.FUSION?.getState?.().state || "missing"
    });

    window.DEV_FUSION_LAB = Object.freeze({
      snapshot: labSnapshot,
      start(stageId) {
        if (!fusionLabAvailable()) return { ok: false, reason: "restricted" };
        labBegin(stageId);
        labCleanBuild();
        WL.katana = 1;
        window.useSkillArt?.("katana", 1);
        return { ok: true, ...labSnapshot() };
      },
      reset() {
        if (!fusionLabAvailable()) return { ok: false, reason: "restricted" };
        labBegin();
        labCleanBuild();
        WL.katana = 1;
        window.useSkillArt?.("katana", 1);
        return { ok: true, ...labSnapshot() };
      },
      setBaseLv5(skillId, enabled) {
        if (!fusionLabAvailable()) return { ok: false, reason: "restricted" };
        if (!baseSkills.includes(skillId)) return { ok: false, reason: "invalid_skill" };
        labBegin();
        // A consumed parent cannot be restored atop an existing fusion;
        // start a fresh build instead to avoid mutually invalid active skills.
        if (Object.keys(WL).some(k => k.startsWith("fusion_") && WL[k] > 0)) labCleanBuild();
        WL[skillId] = enabled ? 5 : 0;
        buildRevision++;
        wT[skillId] = 0.1;
        if (enabled) {
          window.useSkillArt?.(skillId, 5);
          if (skillId === "fire") AUDIO.preloadDragon?.();
        }
        // The tester's manual Lv5 toggles do not automatically fuse.
        // When both parents are ready, the normal fusion menu can still be used.
        return { ok: true, ...labSnapshot() };
      },
      equip(recipeId) {
        if (!fusionLabAvailable()) return { ok: false, reason: "restricted" };
        const recipe = window.FUSION?.RECIPES?.[recipeId];
        if (!recipe || !recipe.enabled || !recipe.implemented) return { ok: false, reason: "invalid_recipe" };
        labBegin();
        labCleanBuild();
        for (const id of recipe.parents) {
          WL[id] = 5;
          wT[id] = 0.12;
          window.useSkillArt?.(id, 5);
        }
        buildRevision++;
        // Exercise the actual unlock -> talisman -> confirm -> atomic commit path.
        const eligible = window.FUSION.onWeaponLevelUp();
        if (!eligible) return { ok: false, reason: "eligibility_failed", ...labSnapshot() };
        if (!window.FUSION.pickupTalisman()) return { ok: false, reason: "pickup_failed", ...labSnapshot() };
        if (!window.FUSION.openFusionConfirm(recipeId)) return { ok: false, reason: "confirm_failed", ...labSnapshot() };
        const result = window.FUSION.executeFusion(recipeId);
        if (!result?.ok) {
          window.FUSION.cancelFusion?.();
          return { ok: false, reason: result?.reason || "transaction_failed", ...labSnapshot() };
        }
        fusionToken = null;
        fusionFocus = 0;
        state = "play";
        return { ok: true, ...labSnapshot() };
      }
    });
  }

  window.OMAMORI_CORE = {
    ART_KEY: CHARM_DROP_ART,
    NORMAL_CHANCE: CHARM_NORMAL_CHANCE,
    ELITE_CHANCE: CHARM_ELITE_CHANCE,
    DROP_CAP: CHARM_DROP_CAP,
    build: () => getBuildState(),
    drops: () => charmDrops.map(d => ({ id: d.id, charmId: d.charmId, x: d.x, y: d.y, life: d.life })),
    hudModel: () => ({
      charms: charmViewList(),
      maxSlots: CHARM_SLOT_MAX,
      pendingDrop: charmPendingView(),
      inputMode
    }),
    swapModel: () => ({
      charms: charmViewList(),
      pending: charmPendingView(),
      selectedIndex: charmSwapIndex,
      inputMode
    }),
    resolveSwap: action => resolveCharmSwap(action),
    paintDrops: () => {
      let painted = 0;
      for (const d of charmDrops) if (paintCharmDrop(d)) painted++;
      return painted;
    },
    effects: () => ({
      dmg: getEffectiveDmg(),
      speed: getEffectiveMoveSpeed(),
      waraji: (b.spd || 0) * 35,
      step: charmLevelOf("charm_step") * 28,
      magnet: getEffectiveMagnetRadius(),
      rate: getEffectiveRate(),
      reach: getEffectiveReachMultiplier(),
      guardMul: charmLevelOf("charm_guard") > 0 ? 1 - 0.10 * charmLevelOf("charm_guard") : 1
    }),
    effectsOf: buildState => ({
      dmg: getEffectiveDmg(buildState),
      speed: getEffectiveMoveSpeed(buildState),
      magnet: getEffectiveMagnetRadius(buildState),
      rate: getEffectiveRate(buildState),
      reach: getEffectiveReachMultiplier(buildState),
      step: charmLevelOf("charm_step", buildState) * 28,
      waraji: (b.spd || 0) * 35,
      guardMul: charmLevelOf("charm_guard", buildState) > 0
        ? 1 - 0.10 * charmLevelOf("charm_guard", buildState)
        : 1
    }),
    guardOilLoss: amount => charmGuardOilLoss(amount)
  };

  if (window.COMPENDIUM_REVIEW && window.DEV_MODE?.isStageLab(location)) {
    compendiumFixture = window.COMPENDIUM_REVIEW.initial;
    openCodex(window.COMPENDIUM_REVIEW.tab);
  }
  if (metaGauge) metaPanel = window.DEV_META.mount(document, {
    cast: castMeta,
    focusGame: () => cv.focus?.({preventScroll:true}),
    start() {
      if (state !== "menu" || isPortrait() || CONTROLS.isOpen()) return;
      tutorialSkipped = true;
      start("night-town");
      cv.focus?.({preventScroll:true});
    }
  });
  // M6-S2-DIRECT-LAN-FIX: exact LAN test route (?v06Export=1&perf=1&
  // stage=rain-port, 8857) enters S2 directly on its isolated LAN save;
  // the unchanged S1 entry and every formal/DEV route keep normal flow.
  const lanDirectStage = window.DEV_MODE?.v06LanDirectStage?.(window.location);
  if (lanDirectStage) start(lanDirectStage);
  initFusionBridge();
  requestAnimationFrame(frame);
})();
