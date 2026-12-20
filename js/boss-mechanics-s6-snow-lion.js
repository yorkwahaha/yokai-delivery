// Integrated 2026-12-14 from scratch/boss-mechanics-night-20261214/stage-6 candidate (verbatim; DEV gate bossMechanics=1 only).
// S6 雪燈山寺・雪嶺獅王 bossMechanics 候選原型（stage 6）
// CommonJS 可測、亦可當 browser 全域腳本載入（window.SNOW_LION_BOSS_MECHANICS）。
// 只在 DEV gate bossMechanics=1 且敵人是雪燈山寺尾王（雪嶺獅王）時啟用；
// gate 關閉時 isCandidate 為 false，呼叫端必須落回既有 C3A_V2 signature /
// SNOW_TEMPLE_COMBAT 路徑，正常入口行為完全不變（見 handoff.md 接線）。
(function (root) {
  'use strict';

  const TAG = 'snow-lion-mechanics-v1';
  const PLAYER_RADIUS = 18;
  const ESCAPE_MARGIN = 4;
  const CLEARANCE = PLAYER_RADIUS + ESCAPE_MARGIN; // 22，與 boss-ai.js lockWalkingRect 相同
  const STAGGER_GAP = 0.75;       // 沿用 snow-temple-combat.js
  const IMPACT_SEPARATION = 0.35; // 沿用 snow-temple-combat.js
  const AUTO_RANGE = 356;         // 沿用 snow-temple-combat.js 自動起招距離
  const RETRY_CD = 1.42;          // 沿用 snow-temple-combat.js 起招失敗冷卻
  const ACTIVE_DURATION = 0.32;   // 沿用 snow-temple-combat.js 每 lane active 時長
  const DEFAULT_RECOVERY = 0.50;  // 沿用 snow-temple-combat.js 每 lane 收招時長

  const MOVES = Object.freeze({
    'ice-claw': Object.freeze({ id: 'ice-claw', title: '冰爪', phases: Object.freeze([1, 2]) }),
    'frost-bell-ring': Object.freeze({ id: 'frost-bell-ring', title: '霜鐘冰環', phases: Object.freeze([1, 2]) }),
    'ice-pillar-crumble': Object.freeze({ id: 'ice-pillar-crumble', title: '冰柱崩裂', phases: Object.freeze([1, 2]) }),
    'white-night-storm': Object.freeze({ id: 'white-night-storm', title: '白夜風暴', phases: Object.freeze([1, 2]) }),
    'avalanche': Object.freeze({ id: 'avalanche', title: '雪崩', phases: Object.freeze([2]) }),
    'ice-hell-stomp': Object.freeze({ id: 'ice-hell-stomp', title: '冰獄踏破', phases: Object.freeze([2]) })
  });
  // 半血前四招循環；半血後六招循環（雪崩／冰獄踏破為半血新增）。
  const PHASE1_POOL = Object.freeze(['ice-claw', 'frost-bell-ring', 'ice-pillar-crumble', 'white-night-storm']);
  const PHASE2_POOL = Object.freeze(['ice-claw', 'avalanche', 'frost-bell-ring', 'white-night-storm', 'ice-pillar-crumble', 'ice-hell-stomp']);

  const zeroForcing = () => ({ vx: 0, vy: 0, slip: false, wind: false });

  function rectTouchesDisk(rect, point, radius) {
    const dx = Math.max(0, Math.abs(point.x - rect.x) - rect.rx);
    const dy = Math.max(0, Math.abs(point.y - rect.y) - rect.ry);
    return Math.hypot(dx, dy) <= radius;
  }

  // 與 snow-temple-combat.js zoneHit 完全相同：預警形狀即實際 hitbox。
  function zoneHit(z, player) {
    if (z.playerRadius && !z.round) return rectTouchesDisk(z, player, z.playerRadius);
    const dx = Math.abs(z.x - player.x), dy = Math.abs(z.y - player.y);
    if (z.round) {
      const dist = Math.hypot(dx, dy);
      const radius = z.playerRadius || 0;
      return dist <= z.rx + radius && dist + radius >= (z.inner || 0);
    }
    return dx <= z.rx && dy <= z.ry;
  }

  // 起招驗證用的判定：命中範圍再外加玩家半徑＋逃逸邊距（22）。
  function clearanceHit(z, q, clearance = CLEARANCE) {
    if (z.playerRadius && !z.round) return rectTouchesDisk(z, q, clearance);
    if (z.round) {
      const d = Math.hypot(z.x - q.x, z.y - q.y);
      return d <= z.rx + clearance && d >= (z.inner || 0) - clearance;
    }
    return Math.abs(z.x - q.x) <= z.rx + clearance && Math.abs(z.y - q.y) <= z.ry + clearance;
  }

  const laneZones = lane => (Array.isArray(lane.zones) && lane.zones.length ? lane.zones : [lane]);

  // HD-2D spatial ground-sheet 裁切用點集：hazard、每條 lane 與 lane.zones 子中心全納入，
  // 每點半徑取 max(110, r, rx, ry)，避免環帶（rx=238）／四方位 zone（中心 ±150＋r58）
  // 在舊組裝（只含 lanes 且半徑 (r||110)*1.7/1.8）下被裁掉 raster 邊緣。判定不受此影響。
  function spatialBoundsPoints(hazard) {
    const points = [];
    const push = (pt) => {
      if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return;
      points.push({ x: pt.x, y: pt.y, r: Math.max(110, pt.r || 0, pt.rx || 0, pt.ry || 0) });
      for (const z of laneZones(pt)) {
        if (z === pt) continue;
        if (Number.isFinite(z.x) && Number.isFinite(z.y))
          points.push({ x: z.x, y: z.y, r: Math.max(110, z.r || 0, z.rx || 0, z.ry || 0) });
      }
    };
    if (!hazard) return points;
    push(hazard);
    for (const lane of (hazard.lanes || [])) push(lane);
    return points;
  }

  function clampLead(vx, vy, maxLead = 84) { // 沿用 snow-temple-combat.js clampLead
    const mag = Math.hypot(vx, vy);
    if (!(mag > 1)) return { x: 0, y: 0 };
    const scale = Math.min(maxLead, mag * 0.45) / mag;
    return { x: vx * scale, y: vy * scale };
  }

  function bossAIOf(options) {
    try {
      const ai = (options && options.bossAI) || (root && root.BOSS_AI) || null;
      return ai && typeof ai.walkingExit === 'function' ? ai : null;
    } catch { return null; }
  }

  // 無任何 collision 函式時回 null：驗證一律 fail-closed（與官方 walkingExit 對齊），
  // 不得用 () => false 冒充空野遮蔽官方「無 blocked 回 null」的語意。
  function blockedOf(options) {
    if (typeof options?.escapeBlocked === 'function') return options.escapeBlocked;
    if (typeof options?.blocked === 'function') return options.blocked;
    return null;
  }
  const hasCollision = (options) => blockedOf(options) !== null;

  // boss-ai.js walkingExit 的同語意備援（未載入 BOSS_AI 的獨立單測／原型使用；
  // 已載入 BOSS_AI 時一律優先用官方 walkingExit，見 findExit）。
  function fallbackWalkingExit(p, options, warning, extended, exits) {
    const blocked = blockedOf(options);
    if (!blocked) return null;
    const speed = Math.min(230, Math.max(0, options.playerWalkSpeed ?? 230));
    if (!Number.isFinite(speed) || blocked(p.x, p.y, PLAYER_RADIUS)) return null;
    const step = 8, reaction = 0.14;
    const normal = Math.floor((warning - reaction) * speed / step);
    const max = Math.floor((extended - reaction) * speed / step);
    const points = [{ col: 0, row: 0, x: p.x, y: p.y, steps: 0 }], seen = new Set(['0,0']);
    let alternate = null;
    for (let i = 0; i < points.length; i++) {
      const from = points[i];
      const index = exits.findIndex(exit => exit(from));
      if (index === 0 || (index > 0 && !alternate)) {
        const result = { index, x: from.x, y: from.y, distance: from.steps * step, warning: from.steps <= normal ? warning : extended };
        if (index === 0) return result;
        alternate = result;
      }
      if (from.steps >= max) continue;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const col = from.col + dc, row = from.row + dr, key = col + ',' + row;
        if (seen.has(key)) continue;
        const x = p.x + col * step, y = p.y + row * step;
        if (blocked(x, y, PLAYER_RADIUS, from.x, from.y)) continue;
        seen.add(key); points.push({ col, row, x, y, steps: from.steps + 1 });
      }
    }
    return alternate;
  }

  function findExit(player, warning, extended, safePred, options) {
    if (!blockedOf(options)) return null; // 無碰撞資料無法證明合法退路 → 整招跳過（fail-closed）
    const ai = bossAIOf(options);
    if (ai) {
      try {
        return ai.walkingExit(player,
          { ...options, escapeBlocked: blockedOf(options) }, warning, extended, [safePred]) || null;
      } catch { return null; }
    }
    return fallbackWalkingExit(player, options, warning, extended, [safePred]);
  }

  // 驗證單一 lane：必須存在步行可達（無衝刺）在場安全點；回傳調整後 warning 的 lane，否則 null。
  function verifyLane(lane, player, options, extended) {
    const exit = findExit(player, lane.warning, extended ?? lane.warning + 0.30,
      q => !laneZones(lane).some(z => clearanceHit(z, q)), options);
    if (!exit) return null;
    lane.warning = exit.warning;
    lane.escapePoint = { x: exit.x, y: exit.y, index: exit.index, distance: exit.distance };
    return lane;
  }

  function isGateEnabled(input) {
    if (input === true || input === 1) return true;
    if (typeof input === 'string') {
      if (input === '1') return true;
      if (!input.includes('=')) return false;
      try {
        const q = input.startsWith('?') ? input : '?' + input;
        return new URLSearchParams(q).get('bossMechanics') === '1';
      } catch { return false; }
    }
    if (input && typeof input === 'object') {
      if (input.bossMechanics !== undefined) return isGateEnabled(input.bossMechanics);
      if (typeof input.search === 'string') return isGateEnabled(input.search);
      if (typeof input.location?.search === 'string') return isGateEnabled(input.location.search);
      if (typeof input.location === 'string') return isGateEnabled(input.location);
    }
    return false;
  }

  function isCandidate(enemy, options = {}) {
    if (!enemy || enemy.isClone || enemy.clone || enemy.isSummon || enemy.summon) return false;
    if (enemy.type && enemy.type !== 'boss') return false;
    if (!isGateEnabled(options)) return false;
    if ((enemy.stageId || options.stageId) !== 'snow-temple') return false;
    if (!(enemy.final === true || enemy.bossIndex === 3)) return false;
    const trial = enemy.trialBoss;
    if (trial && trial.id !== 'snow-mountain-lion' && trial.attack !== 'blizzard-claws') return false;
    return true;
  }

  function observeHalf(enemy) {
    if (!enemy._snowLionPhase2 && (enemy.hp || 0) <= (enemy.max || 1) * 0.5) enemy._snowLionPhase2 = true;
    return !!enemy._snowLionPhase2;
  }

  function recordTelegraph(options) {
    const st = options?.stagger, now = options?.now;
    if (st && Number.isFinite(now)) st.lastTelegraphAt = now;
  }
  function recordActualActive(options) {
    const st = options?.stagger, now = options?.now;
    if (st && Number.isFinite(now)) st.lastActiveAt = now;
  }
  function impactDelayRemaining(options) {
    const st = options?.stagger, now = options?.now;
    if (!st || !Number.isFinite(now)) return 0;
    const sinceActive = now - (st.lastActiveAt ?? -99);
    return sinceActive < IMPACT_SEPARATION ? Math.max(0.01, IMPACT_SEPARATION - sinceActive) : 0;
  }

  const centerFree = (options, x, y) => { const b = blockedOf(options); return b ? !b(x, y, 20) : false; };

  // ---- 招式建構：數字直接沿用現役 snow-temple-combat 的已核准值（見 handoff 對照表） ----
  function buildIceClaw(e, p, options, ctx) {
    const lanes = [{ x: p.x, y: p.y, rx: 116, ry: 116, round: true, warning: 1.19, damage: 18, recovery: DEFAULT_RECOVERY }];
    let chainThirdClaw = false;
    if (ctx.half) {
      const sign = ctx.cast % 4 >= 2 ? -1 : 1;
      lanes.push({
        x: p.x + (ctx.vertical ? 0 : sign * 148), y: p.y + (ctx.vertical ? sign * 148 : 0),
        rx: 96, ry: 96, round: true, warning: 0.91, damage: 18, recovery: DEFAULT_RECOVERY
      });
      chainThirdClaw = true; // 半血動態追加第 3 步（鎖點在追加當刻，見 step）
    }
    // 沿用現役 pendingAvalanche：半血冰爪鏈在第 3 步後接雪崩 lane（gate 為本候選時）。
    return { lanes, chainThirdClaw, pendingAvalanche: ctx.half };
  }

  function buildFrostBellRing(e, p) {
    return { lanes: [
      { x: p.x, y: p.y, rx: 96, ry: 96, round: true, warning: 1.06, damage: 15, recovery: DEFAULT_RECOVERY },
      { x: p.x, y: p.y, rx: 176, ry: 176, inner: 92, round: true, warning: 0.92, damage: 16, recovery: 0.65 }
    ] };
  }

  function buildIcePillarCrumble(e, p, options) {
    const dx = p.x - (e.x || 0), dy = p.y - (e.y || 0);
    const d = Math.hypot(dx, dy) || 1;
    const ux = dx / d, uy = dy / d;
    const lanes = [
      { x: p.x, y: p.y, rx: 78, ry: 78, round: true, warning: 0.98, damage: 15, recovery: DEFAULT_RECOVERY },
      { x: p.x + ux * 92, y: p.y + uy * 92, rx: 76, ry: 76, round: true, warning: 0.74, damage: 15, recovery: DEFAULT_RECOVERY },
      { x: p.x + ux * 184, y: p.y + uy * 184, rx: 74, ry: 74, round: true, warning: 0.74, damage: 16, recovery: DEFAULT_RECOVERY }
    ].filter((lane, i) => i === 0 || centerFree(options, lane.x, lane.y));
    return { lanes, optionalFrom: 1 };
  }

  function buildWhiteNightStorm(e, p, options, ctx) {
    const lead = clampLead(e._lastPVx || 0, e._lastPVy || 0, 84); // 沿用 W2 ice-gale 上限 84
    const cx = p.x + lead.x, cy = p.y + lead.y;
    // 矩形巷不帶 playerRadius：zoneHit 用中心點入矩形判定，與渲染的 rx/ry 本體一致（預警即 hitbox）。
    const lane = ctx.vertical
      ? { x: cx, y: cy, rx: 52, ry: 182, warning: 1.14, damage: 16, recovery: 1.05 }
      : { x: cx, y: cy, rx: 182, ry: 52, warning: 1.14, damage: 16, recovery: 1.05 };
    const dx = p.x - (e.x || 0), dy = p.y - (e.y || 0);
    const d = Math.hypot(dx, dy) || 1;
    return { lanes: [lane], wind: { x: dx / d, y: dy / d, speed: 150 } };
  }

  function buildAvalancheLane(e, p, options) {
    if (!blockedOf(options)) return null; // 無碰撞資料不得起招（fail-closed）
    const rect = { x: p.x, y: p.y, rx: 180, ry: 42, warning: 0.96, damage: 18, recovery: 1.35, c3aArt: 'c3a-snow-avalanche' };
    const ai = bossAIOf(options);
    if (ai && typeof ai.lockWalkingRect === 'function') {
      try {
        const locked = ai.lockWalkingRect(rect, p, { ...options, escapeBlocked: blockedOf(options) }, 1.20);
        if (locked) delete locked.playerRadius; // 官方 lane 帶 playerRadius 會讓命中超出預警矩形；escapePoint 已以 22 邊距驗證，刪除仍安全
        return locked;
      } catch { return null; }
    }
    return verifyLane(rect, p, options, 1.20);
  }

  function buildStomp(e, p, options) {
    const foot = { x: e.x || 0, y: (e.y || 0) + (Number(options.bossVisualFootOffsetY) || 0) };
    const cardinals = [[150, 0], [-150, 0], [0, 150], [0, -150]]
      .map(([dx, dy]) => ({ x: p.x + dx, y: p.y + dy, rx: 58, ry: 58, round: true }))
      .filter(z => centerFree(options, z.x, z.y));
    if (!cardinals.length) return null;
    return { lanes: [
      { x: p.x, y: p.y, rx: 104, ry: 104, round: true, warning: 1.02, damage: 17, recovery: DEFAULT_RECOVERY,
        zones: [
          { x: foot.x, y: foot.y, rx: 104, ry: 104, round: true },
          { x: p.x, y: p.y, rx: 72, ry: 72, round: true }
        ] },
      { x: foot.x, y: foot.y, rx: 238, ry: 238, inner: 128, round: true, warning: 0.92, damage: 17, recovery: DEFAULT_RECOVERY },
      { x: p.x, y: p.y, rx: 58, ry: 58, round: true, warning: 0.86, damage: 15, recovery: 1.35, zones: cardinals }
    ] };
  }

  const BUILDERS = Object.freeze({
    'ice-claw': buildIceClaw,
    'frost-bell-ring': buildFrostBellRing,
    'ice-pillar-crumble': buildIcePillarCrumble,
    'white-night-storm': buildWhiteNightStorm,
    'ice-hell-stomp': buildStomp
  });

  function tryBuild(moveId, e, p, options, ctx) {
    if (moveId === 'avalanche') {
      const lane = buildAvalancheLane(e, p, options);
      return lane ? { lanes: [lane], preverified: true } : null;
    }
    const built = BUILDERS[moveId](e, p, options, ctx);
    if (!built || !built.lanes.length) return null;
    const kept = [];
    let chainFrom = null, prevLane = null;
    for (let i = 0; i < built.lanes.length; i++) {
      const lane = built.lanes[i];
      const mandatory = i < (built.optionalFrom || built.lanes.length);
      if (!verifyLane(lane, p, options)) {
        if (mandatory) return null; // 必備 lane 無步行出口 → 整招跳過
        continue; // 冰柱第 2/3 段為可選追加，中心入牆或無出口時只略過該段
      }
      // 鏈式驗證：後段須在前段收招結束時的前段逃逸點起步、於 recovery＋本段 warning
      // 窗內（保守不計 active 期）步行可達本段安全點，證明連續路徑存在、非逐段孤點。
      if (prevLane && chainFrom) {
        const windowSec = (prevLane.recovery ?? DEFAULT_RECOVERY) + lane.warning;
        const chained = findExit(chainFrom, windowSec, windowSec,
          q => !laneZones(lane).some(z => clearanceHit(z, q)), options);
        if (!chained) {
          if (mandatory) return null;
          continue;
        }
      }
      kept.push(lane);
      if (lane.escapePoint) chainFrom = { x: lane.escapePoint.x, y: lane.escapePoint.y };
      prevLane = lane;
    }
    return kept.length ? { ...built, lanes: kept } : null;
  }

  function start(enemy, player, options = {}) {
    if (!enemy || !player || (enemy.hp || 0) <= 0 || enemy.hazard || enemy.shield || enemy.dying || enemy.done) return null;
    if (!isCandidate(enemy, options)) return null;
    const half = observeHalf(enemy);
    const cast = enemy._snowLionCast || 0;
    const explicit = options.moveId || options.lionMove || null;
    if (explicit && !MOVES[explicit]) {
      enemy._snowLionLastSkip = { moveId: explicit, reason: 'unknown-move' };
      enemy._snowLionSkips = (enemy._snowLionSkips || 0) + 1;
      return null;
    }
    const pool = explicit ? [explicit] : (half ? PHASE2_POOL : PHASE1_POOL);
    const ctx = { cast, half, vertical: cast % 2 === 1 };
    for (let k = 0; k < pool.length; k++) {
      const moveId = explicit ? explicit : pool[(cast + k) % pool.length];
      const built = tryBuild(moveId, enemy, player, options, ctx);
      if (!built) continue;
      const lane0 = built.lanes[0];
      const hazard = {
        kind: 'snowTemple', // 沿用現役渲染／音效路徑（hazardImage 以 trialBoss.attack 取圖）
        attack: enemy.trialBoss?.attack || 'blizzard-claws',
        candidate: TAG, source: 'snow-lion-mechanics', moveId, title: MOVES[moveId].title,
        lanes: built.lanes, index: 0, x: lane0.x, y: lane0.y, phase: 'telegraph', t: 0,
        remaining: lane0.warning, hit: false,
        chainThirdClaw: !!built.chainThirdClaw, pendingAvalanche: !!built.pendingAvalanche,
        wind: built.wind || null, cast
      };
      enemy.hazard = hazard;
      enemy.slamT = lane0.warning;
      enemy.slamRecoverT = 0;
      enemy._snowLionCast = cast + k + 1; // 只在成功起招時推進輪轉（含被略過而改選的招）
      recordTelegraph(options);
      return hazard;
    }
    enemy._snowLionLastSkip = { moveId: explicit || pool[cast % pool.length], reason: hasCollision(options) ? 'no-walking-exit' : 'no-collision' };
    enemy._snowLionSkips = (enemy._snowLionSkips || 0) + 1;
    return null; // 無任何合法步行出口：安全跳過，不扣血、不鎖位
  }

  // 白夜風暴吹風＋滑行尾巴；只在候選 hazard／其滑行尾巴範圍內非零，不改全域移動。
  function computeForcing(player, hazard, dt, options = {}) {
    const f = zeroForcing();
    if (!player || !(dt > 0) || options.paused) return f;
    const vel = (() => {
      let vx = Number.isFinite(options.playerVx) ? options.playerVx : (player._snowLionPlayerVx || 0);
      let vy = Number.isFinite(options.playerVy) ? options.playerVy : (player._snowLionPlayerVy || 0);
      const m = Math.hypot(vx, vy), cap = 400;
      if (m > cap) { vx *= cap / m; vy *= cap / m; }
      return { x: vx, y: vy };
    })();
    const mom = player._snowLionMomentum || (player._snowLionMomentum = { x: 0, y: 0 });
    // 滑行尾巴綁定產生它的敵人：換一隻全新敵人（跨局／跨遭遇）step 時不得把上一局的
    // 推力帶進新局；整合端同時須在每局呼叫 reset(null, P)（見 handoff，雙重保險）。
    if (options.enemy && player._snowLionSlipEnemy && player._snowLionSlipEnemy !== options.enemy) {
      player._snowLionSlipT = 0; player._snowLionSlipDir = null; player._snowLionSlipEnemy = null;
      mom.x = 0; mom.y = 0;
      return f;
    }
    const inSlipTail = (player._snowLionSlipT || 0) > 0;
    if (inSlipTail) player._snowLionSlipT = Math.max(0, player._snowLionSlipT - dt);

    const lane = hazard?.lanes?.[hazard.index];
    const inLane = !!(lane && laneZones(lane).some(z => clearanceHit(z, player, PLAYER_RADIUS)));
    const isStorm = hazard?.moveId === 'white-night-storm' && hazard.wind;

    if (isStorm && inLane) {
      const factor = hazard.phase === 'telegraph' ? 0.35 : 1; // 預警期先給輕推，爆發期全推
      const approach = Math.min(1, dt * 6);
      mom.x += (vel.x * 0.35 - mom.x) * approach;
      mom.y += (vel.y * 0.35 - mom.y) * approach;
      return { vx: hazard.wind.x * hazard.wind.speed * factor + mom.x,
               vy: hazard.wind.y * hazard.wind.speed * factor + mom.y, slip: true, wind: true };
    }
    if (inSlipTail && player._snowLionSlipDir) {
      const decay = Math.exp(-2.2 * dt);
      mom.x *= decay; mom.y *= decay;
      if (player._snowLionSlipT <= 0) { player._snowLionSlipDir = null; player._snowLionSlipEnemy = null; mom.x = 0; mom.y = 0; return f; }
      return { vx: player._snowLionSlipDir.x * 60 + mom.x, vy: player._snowLionSlipDir.y * 60 + mom.y, slip: true, wind: true };
    }
    mom.x *= Math.exp(-6 * dt); mom.y *= Math.exp(-6 * dt);
    if (Math.hypot(mom.x, mom.y) < 1) { mom.x = 0; mom.y = 0; }
    return f;
  }

  // 整合端只可在當幀 step 實際執行（回非 null）且未暫停後呼叫一次：把上一幀存好的
  // forcing 以分軸碰撞套用並消費（重呼無效）。paused 時不套用、不消費。
  function applyPlayerForcing(player, dt, options = {}) {
    const f = player?._snowLionForcing;
    // Same freeze condition as step(): reading/frozen frames neither apply
    // nor consume forcing (the frozen step already zeroed it this frame).
    if (options.paused || options.reading || options.frozen) return { applied: false, movedX: 0, movedY: 0 };
    if (!f || !(dt > 0) || (f.vx === 0 && f.vy === 0)) return { applied: false, movedX: 0, movedY: 0 };
    const blocked = blockedOf(options) || (() => false);
    const r = Number.isFinite(options.playerRadius) ? options.playerRadius : PLAYER_RADIUS;
    const oldX = player.x, oldY = player.y;
    const nx = player.x + f.vx * dt;
    if (!blocked(nx, player.y, r, player.x, player.y)) player.x = nx;
    const ny = player.y + f.vy * dt;
    if (!blocked(player.x, ny, r, player.x, player.y)) player.y = ny;
    player._snowLionForcing = null;
    return { applied: true, movedX: player.x - oldX, movedY: player.y - oldY };
  }

  function storeForcing(player, hazard, dt, options, enemy) {
    const f = computeForcing(player, hazard, dt, {
      ...options, enemy,
      playerVx: enemy?._lastPVx, playerVy: enemy?._lastPVy
    });
    if (player) player._snowLionForcing = f;
    if (hazard) hazard.forcing = f;
    return f;
  }

  function finishCast(enemy, player, options) {
    const h = enemy.hazard;
    if (h?.moveId === 'white-night-storm' && player && h.lanes[h.index] &&
        laneZones(h.lanes[h.index]).some(z => clearanceHit(z, player, PLAYER_RADIUS))) {
      player._snowLionSlipT = 0.9; // 收招後短時滑行尾巴（局部，非全域；綁定本敵人，不得跨遭遇殘留）
      player._snowLionSlipDir = h.wind ? { x: h.wind.x, y: h.wind.y } : { x: 1, y: 0 };
      player._snowLionSlipEnemy = enemy || null;
    }
    delete enemy.hazard;
    enemy.attackCd = RETRY_CD;
    enemy.slamT = 0; enemy.slamRecoverT = 0;
    return storeForcing(player, null, Math.min(0.016, 1 / 60), options, enemy);
  }

  function step(enemy, player, dt, options = {}) {
    const result = { hit: null, started: false, finished: false, forcing: zeroForcing() };
    if (!enemy) return null;
    const h = enemy.hazard;
    const own = h?.candidate === TAG;

    if (h && !own) return null; // 既有 snowTemple hazard（同場不可切換 gate）：交回既有路徑處理（含死亡清除）
    if ((enemy.hp || 0) <= 0 || enemy.dying || enemy.done || enemy.shield) {
      if (own) delete enemy.hazard;
      if (player) { player._snowLionForcing = zeroForcing(); player._snowLionMomentum = { x: 0, y: 0 }; player._snowLionSlipT = 0; player._snowLionSlipDir = null; player._snowLionSlipEnemy = null; }
      return own || isCandidate(enemy, options) ? result : null;
    }
    if (!own && !isCandidate(enemy, options)) return null; // gate 關／非尾王獅王：完全不碰，落回既有路徑

    if (options.paused || options.reading || options.frozen || enemy.revealT > 0 || enemy.freezeT > 0 || !(dt > 0)) {
      if (h) h.forcing = zeroForcing();
      if (player) player._snowLionForcing = zeroForcing();
      return result; // 讀題／暫停／凍結：時鐘與 forcing 全凍結
    }

    observeHalf(enemy);
    if (player && Number.isFinite(enemy._prevPX) && Number.isFinite(enemy._prevPY)) {
      enemy._lastPVx = (player.x - enemy._prevPX) / dt;
      enemy._lastPVy = (player.y - enemy._prevPY) / dt;
    }
    if (player) { enemy._prevPX = player.x; enemy._prevPY = player.y; }

    if (!h) {
      enemy.attackCd = Math.max(0, (enemy.attackCd || 0) - dt);
      result.forcing = storeForcing(player, null, dt, options, enemy);
      if (enemy.attackCd === 0 && player && Math.hypot(enemy.x - player.x, enemy.y - player.y || 0) < AUTO_RANGE) {
        const st = options.stagger, now = options.now;
        if (st && Number.isFinite(now)) {
          const sinceTel = now - (st.lastTelegraphAt ?? -99);
          if (sinceTel < STAGGER_GAP) {
            enemy.attackCd = Math.min(0.42, Math.max(0.15, STAGGER_GAP - sinceTel));
            return result;
          }
        }
        const started = start(enemy, player, options);
        if (started) {
          result.started = true;
          result.forcing = storeForcing(player, started, dt, options, enemy);
        } else {
          enemy.attackCd = RETRY_CD;
        }
      }
      return result;
    }

    const lane = h.lanes[h.index];
    h.t = (h.t || 0) + dt;
    h.remaining -= dt;
    const syncForcing = () => {
      result.forcing = storeForcing(player, enemy.hazard, dt, options, enemy);
      enemy.slamT = h.phase === 'telegraph' ? Math.max(0, h.remaining) : 0;
      enemy.slamRecoverT = h.phase === 'recovery' ? Math.max(0, h.remaining) : 0;
    };

    if (h.phase === 'telegraph') {
      if (h.remaining <= 0) {
        const delay = impactDelayRemaining(options);
        if (delay > 0) { h.remaining = delay; syncForcing(); return result; }
        recordActualActive(options);
        h.phase = 'active'; h.t = 0; h.remaining = ACTIVE_DURATION;
      }
      syncForcing();
      return result;
    }

    if (h.phase === 'active') {
      if (!h.hit && laneZones(lane).some(z => zoneHit(z, player))) {
        h.hit = true; // 每 lane 只判一次命中
        result.hit = { kind: h.kind, damage: lane.damage, x: lane.x, y: lane.y, moveId: h.moveId };
      }
      if (h.remaining <= 0) { h.phase = 'recovery'; h.t = 0; h.remaining = lane.recovery ?? DEFAULT_RECOVERY; }
      syncForcing();
      return result;
    }

    // recovery：不動態重鎖既有 lane；僅沿用既役的兩段追加（冰爪第 3 步、其後雪崩）。
    if (h.remaining > 0) { syncForcing(); return result; }
    const advance = () => {
      const next = h.lanes[h.index + 1];
      if (!next) return false;
      h.index += 1;
      recordTelegraph(options);
      h.x = next.x; h.y = next.y; h.phase = 'telegraph'; h.t = 0;
      h.remaining = next.warning; h.hit = false;
      return true;
    };
    if (h.index + 1 >= h.lanes.length && h.chainThirdClaw) {
      h.chainThirdClaw = false;
      const third = { x: player.x, y: player.y, rx: 84, ry: 84, round: true, warning: 0.84, damage: 18, recovery: DEFAULT_RECOVERY };
      if (verifyLane(third, player, options)) {
        h.lanes.push(third); h.pendingAvalanche = true; // 第 3 步後沿用既役雪崩追加
        advance(); syncForcing(); return result;
      }
      result.forcing = finishCast(enemy, player, options); result.finished = true; return result;
    }
    if (h.pendingAvalanche && h.index === 2) {
      h.pendingAvalanche = false;
      const avalanche = buildAvalancheLane(enemy, player, options);
      if (avalanche) {
        h.lanes.push(avalanche);
        advance(); syncForcing(); return result;
      }
      h.remaining = 0.85; // 沿用既役：雪崩無出口時以原收招預算就地收束
      syncForcing(); return result;
    }
    if (advance()) { syncForcing(); return result; }
    const f = finishCast(enemy, player, options);
    result.forcing = f; result.finished = true;
    return result;
  }

  function reset(enemy, player) {
    let cleared = false;
    if (enemy?.hazard?.candidate === TAG) { delete enemy.hazard; cleared = true; }
    if (enemy) {
      delete enemy._snowLionCast; delete enemy._snowLionPhase2;
      delete enemy._snowLionLastSkip; delete enemy._snowLionSkips;
      delete enemy._prevPX; delete enemy._prevPY; delete enemy._lastPVx; delete enemy._lastPVy;
    }
    if (player) {
      player._snowLionForcing = null;
      player._snowLionMomentum = { x: 0, y: 0 };
      player._snowLionSlipT = 0; player._snowLionSlipDir = null; player._snowLionSlipEnemy = null;
    }
    return cleared;
  }

  const api = Object.freeze({
    TAG, MOVES, PHASE1_POOL, PHASE2_POOL,
    STAGGER_GAP, IMPACT_SEPARATION, AUTO_RANGE, PLAYER_RADIUS, ESCAPE_MARGIN, CLEARANCE,
    isGateEnabled, isCandidate, start, step, computeForcing, applyPlayerForcing, reset,
    zoneHit, clearanceHit, verifyLane, findExit, hasCollision, spatialBoundsPoints
  });
  root.SNOW_LION_BOSS_MECHANICS = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  return api;
})(typeof window !== 'undefined' ? window : globalThis);
