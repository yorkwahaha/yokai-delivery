// Integrated 2026-12-14 from scratch/boss-mechanics-night-20261214/stage-5 candidate (verbatim; DEV gate bossMechanics=1 only).
// S5 百鬼京都・酒吞 Boss mechanics lab prototype (DEV candidate, diagnostic only).
// CommonJS-testable and browser-globals compatible. Does not replace any shipped
// module: the integrator dispatches here only under the bossMechanics=1 DEV gate.
(function (root) {
  "use strict";

  const PLAYER_RADIUS = 18;
  const ESCAPE_MARGIN = 4;
  const REACTION = 0.14;
  const WALK_STEP = 8;
  const STAGGER_GAP = 0.75;
  const IMPACT_SEPARATION = 0.35;
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const SHIFT_CANDIDATES = [[0, 0], [48, 0], [-48, 0], [0, 48], [0, -48],
    [96, 0], [-96, 0], [0, 96], [0, -96], [48, 48], [-48, -48], [48, -48], [-48, 48]];
  const RELOCK_MIN_MOVE = 16;
  const RELOCK_MIN_INTERVAL = 0.10;

  const TUNING = Object.freeze({
    flame:   { warning: 1.05, extended: 1.28, active: 0.38, recovery: 0.55, r: 86, damage: 16, cd: 1.45 },
    drum:    { warning: 0.78, extended: 1.00, active: 0.30, recovery: 0.22, r: 62, damage: 14, offset: 134, cd: 1.45 },
    cross:   { warning: 1.12, extended: 1.30, active: 0.32, recovery: 0.60, arm: 150, thick: 34, damage: 17, cd: 1.50 },
    dance:   { warning: 0.62, extended: 0.90, active: 0.45, recovery: 0.34, r: 54, speed: 620, damage: 18, cd: 1.50, swipes: Object.freeze([-0.42, 0, 0.42]) },
    parade:  { warning: 1.25, extended: 1.45, active: 0.40, recovery: 0.60, r: 62, spacing: 120, count: 5, damage: 16, cd: 1.55 },
    festival:{ cd: 1.70, finalRecovery: 1.40, betweenRecovery: 0.70 }
  });

  const MOVES = Object.freeze({
    oniWineFlame: "鬼酒烈焰",
    hyakkiDrum: "百鬼太鼓",
    oniFestivalCross: "鬼祭十字",
    drunkenDance: "醉鬼亂舞",
    hyakkiParade: "百鬼夜行",
    ommaGreatFestival: "逢魔大祭"
  });
  const PRE_HALF = Object.freeze(["oniWineFlame", "hyakkiDrum", "oniFestivalCross", "drunkenDance", "hyakkiParade"]);
  const POST_HALF = Object.freeze(["oniFestivalCross", "drunkenDance", "hyakkiParade", "ommaGreatFestival", "oniWineFlame", "hyakkiDrum"]);
  const GAP_SEQ = Object.freeze([2, 1, 3, 0, 4]);

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function mergeTuning(override) {
    const out = {};
    for (const k of Object.keys(TUNING)) out[k] = { ...TUNING[k], ...(override && override[k]) };
    return out;
  }

  function gateEnabled(input) {
    if (!input) return false;
    if (input === true) return false; // the DEV gate is a query flag, not a bare boolean
    if (typeof input === "string") {
      const q = input.includes("?") ? input.slice(input.indexOf("?") + 1) : input;
      return new URLSearchParams(q).get("bossMechanics") === "1";
    }
    if (typeof input.search === "string") return gateEnabled(input.search);
    if (typeof input.bossMechanics !== "undefined") return input.bossMechanics === true || input.bossMechanics === "1";
    return false;
  }

  function isShuten(e, options = {}) {
    if (!e) return false;
    const stageId = e.stageId || options.stageId;
    if (stageId !== "hyakki-kyoto") return false;
    if (options.forceShuten === true) return true;
    // Match BOSS_AI.officialCandidate: a real boss body, never a clone/summon.
    if (e.type !== "boss" || e.isClone || e.clone || e.isSummon || e.summon) return false;
    return e.final === true || e.bossIndex === 3 || e.trialBoss?.id === "shuten-doji";
  }

  function ensureState(e) {
    if (!e.shutenDraft) {
      e.shutenDraft = {
        casts: 0, skips: 0, lastSkip: null, lastMove: null,
        halfLatched: false, halfTransitions: 0, aboveHalf: null, festivalIntroDone: false
      };
    }
    return e.shutenDraft;
  }

  function updateHalf(e, st) {
    const max = Math.max(1, e.max || e.hp || 1);
    const frac = (e.hp || 0) / max;
    if (!st.halfLatched && frac <= 0.5) { st.halfLatched = true; st.halfTransitions += 1; }
    st.aboveHalf = frac > 0.5;
    return st.halfLatched;
  }

  function moveForCast(st, options = {}) {
    if (options.forceMove && MOVES[options.forceMove]) return options.forceMove;
    updateHalfStateOnly(st);
    // Do not consume the festival intro here: start() sets festivalIntroDone
    // only after planMove succeeds, so a skipped festival is re-queued.
    if (st.halfLatched && !st.festivalIntroDone) return "ommaGreatFestival";
    const seq = st.halfLatched ? POST_HALF : PRE_HALF;
    return seq[st.casts % seq.length];
  }
  function updateHalfStateOnly(st) { /* half latch is maintained by step/start via updateHalf(e, st) */ }

  // ---- world geometry (single source for both telegraph paint and hit tests) ----
  function rectTouchesDisk(rect, point, radius) {
    const dx = Math.max(0, Math.abs(point.x - rect.x) - rect.rx);
    const dy = Math.max(0, Math.abs(point.y - rect.y) - rect.ry);
    return Math.hypot(dx, dy) <= radius;
  }
  function segmentDistance(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? clamp(((px - x1) * dx + (py - y1) * dy) / len2, 0, 1) : 0;
    return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
  }
  function zoneHit(z, p) {
    const rad = z.playerRadius || 0;
    if (z.shape === "capsule") return segmentDistance(p.x, p.y, z.x, z.y, z.endX, z.endY) <= z.r + rad;
    if (z.round) {
      const d = Math.hypot(z.x - p.x, z.y - p.y);
      return d <= z.rx + rad && d + rad >= (z.inner || 0);
    }
    return rectTouchesDisk(z, p, rad);
  }
  function outsideZone(z, p, margin) {
    const rad = (z.playerRadius || 0) + margin;
    if (z.shape === "capsule") return segmentDistance(p.x, p.y, z.x, z.y, z.endX, z.endY) > z.r + rad;
    if (z.round) {
      const d = Math.hypot(z.x - p.x, z.y - p.y);
      return d > z.rx + rad || (z.inner > 0 && d < z.inner - rad);
    }
    return !rectTouchesDisk(z, p, rad);
  }

  function blockedFn(options) {
    if (typeof options.escapeBlocked === "function") return options.escapeBlocked;
    if (typeof options.blocked === "function") return options.blocked;
    return null;
  }
  function walkSpeed(options) {
    const s = options.playerWalkSpeed ?? 230;
    return Number.isFinite(s) ? clamp(s, 0, 230) : 230;
  }
  // BFS over the same 8px street grid and reaction reserve as BOSS_AI.walkingExit.
  function findWalkingExit(p, zones, options = {}, warning = 1.0, extended = warning) {
    const blocked = blockedFn(options) || (() => false);
    const speed = walkSpeed(options);
    if (blocked(p.x, p.y, PLAYER_RADIUS)) return null;
    const normal = Math.floor(Math.max(0, (warning - REACTION) * speed / WALK_STEP));
    const max = Math.max(normal, Math.floor(Math.max(0, (extended - REACTION) * speed / WALK_STEP)));
    const points = [{ col: 0, row: 0, x: p.x, y: p.y, steps: 0 }];
    const seen = new Set(["0,0"]);
    for (let i = 0; i < points.length; i++) {
      const from = points[i];
      if (zones.every(z => outsideZone(z, from, ESCAPE_MARGIN))) {
        return { x: from.x, y: from.y, distance: from.steps * WALK_STEP, steps: from.steps,
          warning: from.steps <= normal ? warning : extended };
      }
      if (from.steps >= max) continue;
      for (const [dx, dy] of DIRS) {
        const col = from.col + dx, row = from.row + dy, key = col + "," + row;
        if (seen.has(key)) continue;
        const x = p.x + col * WALK_STEP, y = p.y + row * WALK_STEP;
        if (blocked(x, y, PLAYER_RADIUS, from.x, from.y)) continue;
        seen.add(key);
        points.push({ col, row, x, y, steps: from.steps + 1 });
      }
    }
    return null;
  }
  function reachableWithin(p, target, options = {}, warning = 1.0) {
    const blocked = blockedFn(options) || (() => false);
    const speed = walkSpeed(options);
    if (blocked(p.x, p.y, PLAYER_RADIUS)) return false;
    const max = Math.floor(Math.max(0, (warning - REACTION) * speed / WALK_STEP));
    const points = [{ col: 0, row: 0, x: p.x, y: p.y, steps: 0 }];
    const seen = new Set(["0,0"]);
    for (let i = 0; i < points.length; i++) {
      const from = points[i];
      if (Math.hypot(from.x - target.x, from.y - target.y) <= 12) return true;
      if (from.steps >= max) continue;
      for (const [dx, dy] of DIRS) {
        const col = from.col + dx, row = from.row + dy, key = col + "," + row;
        if (seen.has(key)) continue;
        const x = p.x + col * WALK_STEP, y = p.y + row * WALK_STEP;
        if (blocked(x, y, PLAYER_RADIUS, from.x, from.y)) continue;
        seen.add(key);
        points.push({ col, row, x, y, steps: from.steps + 1 });
      }
    }
    return false;
  }
  function clipTravel(x, y, angle, maxLen, options = {}, radius = 52) {
    const blocked = blockedFn(options);
    if (!blocked || !(maxLen > 0)) return Math.max(0, maxLen);
    const dx = Math.cos(angle), dy = Math.sin(angle);
    let len = 0;
    while (len < maxLen) {
      const next = Math.min(maxLen, len + WALK_STEP);
      if (blocked(x + dx * next, y + dy * next, radius, x + dx * len, y + dy * len)) break;
      len = next;
    }
    return len;
  }

  // ---- multi-boss stagger (same semantics as kyoto-procession.js) ----
  function recordTelegraph(options) {
    const st = options?.stagger, now = options?.now;
    if (st && Number.isFinite(now)) st.lastTelegraphAt = now;
  }
  function recordActive(options) {
    const st = options?.stagger, now = options?.now;
    if (st && Number.isFinite(now)) st.lastActiveAt = now;
  }
  function impactDelay(options) {
    const st = options?.stagger, now = options?.now;
    if (!st || !Number.isFinite(now)) return 0;
    const since = now - (st.lastActiveAt ?? -99);
    return since < IMPACT_SEPARATION ? Math.max(0.01, IMPACT_SEPARATION - since) : 0;
  }
  function telegraphDelay(options) {
    const st = options?.stagger, now = options?.now;
    if (!st || !Number.isFinite(now)) return 0;
    const since = now - (st.lastTelegraphAt ?? -99);
    return since < STAGGER_GAP ? Math.min(0.42, Math.max(0.15, STAGGER_GAP - since)) : 0;
  }

  // ---- lane builders. Every lane is escapable-checked before it may exist. ----
  function shiftedAnchor(p, shift, options) {
    const a = { x: p.x + shift[0], y: p.y + shift[1] };
    const blocked = blockedFn(options);
    if (blocked && blocked(a.x, a.y, PLAYER_RADIUS)) return null;
    return a;
  }
  function flameZones(anchor, t) {
    return [{ x: anchor.x, y: anchor.y, rx: t.r, ry: t.r, round: true, playerRadius: PLAYER_RADIUS, shape: "disc" }];
  }
  function crossZones(anchor, t) {
    return [
      { x: anchor.x, y: anchor.y, rx: t.arm, ry: t.thick, playerRadius: PLAYER_RADIUS, shape: "rect" },
      { x: anchor.x, y: anchor.y, rx: t.thick, ry: t.arm, playerRadius: PLAYER_RADIUS, shape: "rect" }
    ];
  }
  function paradeLayout(anchor, t, casts, gapIndex) {
    const verticalBand = casts % 2 === 1; // street memory: band orientation alternates per cast
    const discs = [];
    for (let i = 0; i < t.count; i++) {
      if (i === gapIndex) continue;
      const off = (i - (t.count - 1) / 2) * t.spacing;
      discs.push({
        x: anchor.x + (verticalBand ? 0 : off),
        y: anchor.y + (verticalBand ? off : 0),
        rx: t.r, ry: t.r, round: true, playerRadius: PLAYER_RADIUS, shape: "disc"
      });
    }
    const gapOff = (gapIndex - (t.count - 1) / 2) * t.spacing;
    const gapPoint = { x: anchor.x + (verticalBand ? 0 : gapOff), y: anchor.y + (verticalBand ? gapOff : 0) };
    return { discs, gapPoint, gapIndex, verticalBand };
  }
  function budgetsFor(t, budgets) {
    const warning = budgets?.warning ?? t.warning;
    const extended = budgets?.extended ?? t.extended ?? warning;
    return { warning, extended: Math.max(warning, extended) };
  }
  function laneBase(sub, anchor, zones, t, extra = {}, exitWarning) {
    return {
      sub, x: anchor.x, y: anchor.y, zones,
      // Mirror BOSS_AI.lockWalkingRect: if the verified walking exit only
      // fits the extended budget, the telegraph lasts that long.
      warning: exitWarning ?? t.warning,
      baseWarning: t.warning, extendedWarning: t.extended ?? t.warning,
      active: t.active, recovery: t.recovery, damage: t.damage,
      elapsed: 0, relockable: true, ...extra
    };
  }
  function buildFlame(p, options, t, budgets) {
    const b = budgetsFor(t, budgets);
    for (const shift of SHIFT_CANDIDATES) {
      const a = shiftedAnchor(p, shift, options); if (!a) continue;
      const zones = flameZones(a, t);
      const exit = findWalkingExit(p, zones, options, b.warning, b.extended);
      if (exit) return laneBase("oniWineFlame", a, zones, t, { escapePoint: exit }, exit.warning);
    }
    return null;
  }
  function buildCross(p, options, t, budgets) {
    const b = budgetsFor(t, budgets);
    for (const shift of SHIFT_CANDIDATES) {
      const a = shiftedAnchor(p, shift, options); if (!a) continue;
      const zones = crossZones(a, t);
      const exit = findWalkingExit(p, zones, options, b.warning, b.extended);
      if (exit) return laneBase("oniFestivalCross", a, zones, t, { escapePoint: exit, sync: true }, exit.warning);
    }
    return null;
  }
  function drumZone(a, t) {
    return { x: a.x, y: a.y, rx: t.r, ry: t.r, round: true, playerRadius: PLAYER_RADIUS, shape: "disc" };
  }
  function buildDrumBeat(p, options, t, offset, budgets) {
    const b = budgetsFor(t, budgets);
    for (const shift of SHIFT_CANDIDATES) {
      const a = shiftedAnchor(p, [offset[0] + shift[0], offset[1] + shift[1]], options); if (!a) continue;
      const zones = [drumZone(a, t)];
      const exit = findWalkingExit(p, zones, options, b.warning, b.extended);
      if (exit) return laneBase("hyakkiDrum", a, zones, t, { escapePoint: exit, offset: { x: offset[0], y: offset[1] } }, exit.warning);
    }
    return null;
  }
  // Later drum beats stay anchored to the locked heart centre: a shifted
  // candidate is accepted only if its disc cannot hit the heart centre or
  // any earlier beat centre, its anchor is unblocked, and an exit exists.
  function buildDrumBeatAnchored(p, options, t, offset, heartAnchor, priorAnchors, budgets) {
    const b = budgetsFor(t, budgets);
    const blocked = blockedFn(options);
    for (const shift of SHIFT_CANDIDATES) {
      const a = { x: heartAnchor.x + offset[0] + shift[0], y: heartAnchor.y + offset[1] + shift[1] };
      if (blocked && blocked(a.x, a.y, PLAYER_RADIUS)) continue;
      const zones = [drumZone(a, t)];
      if (zoneHit(zones[0], heartAnchor)) continue;
      if ((priorAnchors || []).some(pa => zoneHit(zones[0], pa))) continue;
      const exit = findWalkingExit(p, zones, options, b.warning, b.extended);
      if (!exit) continue;
      return laneBase("hyakkiDrum", a, zones, t,
        { escapePoint: exit, offset: { x: offset[0], y: offset[1] } }, exit.warning);
    }
    return null;
  }
  function buildDrum(p, options, t, casts, budgets) {
    const D = t.offset;
    const dirs = [[0, -D], [D, 0], [0, D], [-D, 0]];
    const rot = ((casts % 4) + 4) % 4;
    const heart = buildDrumBeat(p, options, t, [0, 0], budgets);
    if (!heart) return null;
    const lanes = [heart];
    const prior = [{ x: heart.x, y: heart.y }];
    for (const off of [...dirs.slice(rot), ...dirs.slice(0, rot)]) {
      const lane = buildDrumBeatAnchored(p, options, t, off, { x: heart.x, y: heart.y }, prior, budgets);
      if (lane) { lanes.push(lane); prior.push({ x: lane.x, y: lane.y }); }
    }
    if (lanes.length < 3) return null; // a drum that cannot sound at least 3 beats is skipped whole
    // Only the heart beat relocks; later beats stay anchored to its locked centre.
    lanes.forEach((lane, i) => { if (i > 0) lane.relockable = false; });
    return lanes;
  }
  function buildDanceBeat(e, p, options, t, angleOffset, budgets) {
    const b = budgetsFor(t, budgets);
    const boss = { x: e.x || 0, y: e.y || 0 };
    const angle = Math.atan2(p.y - boss.y, p.x - boss.x) + angleOffset;
    const maxTravel = t.speed * t.active;
    const wanted = Math.min(maxTravel, dist(boss, p) + 72);
    const length = clipTravel(boss.x, boss.y, angle, wanted, options, 52);
    if (length < 32) return null;
    const endX = boss.x + Math.cos(angle) * length, endY = boss.y + Math.sin(angle) * length;
    const zones = [{ x: boss.x, y: boss.y, endX, endY, angle, length, r: t.r, playerRadius: PLAYER_RADIUS, shape: "capsule" }];
    const exit = findWalkingExit(p, zones, options, b.warning, b.extended);
    if (!exit) return null;
    return laneBase("drunkenDance", boss, zones, t,
      { escapePoint: exit, angle, angleOffset, travelled: 0, speed: t.speed }, exit.warning);
  }
  function buildParade(p, options, t, casts, budgets) {
    const b = budgetsFor(t, budgets);
    const preferred = GAP_SEQ[((casts % GAP_SEQ.length) + GAP_SEQ.length) % GAP_SEQ.length];
    const gapOrder = [preferred, ...Array.from({ length: t.count }, (_, i) => i).filter(i => i !== preferred)
      .sort((a, b) => Math.abs(a - preferred) - Math.abs(b - preferred))];
    for (const shift of SHIFT_CANDIDATES) {
      const a = shiftedAnchor(p, shift, options); if (!a) continue;
      for (const gapIndex of gapOrder) {
        const layout = paradeLayout(a, t, casts, gapIndex);
        const gapReachable = reachableWithin(p, layout.gapPoint, options, b.warning);
        const exit = gapReachable ? gapReachable : findWalkingExit(p, layout.discs, options, b.warning, b.extended);
        if (exit) {
          return laneBase("hyakkiParade", a, layout.discs, t, {
            // Street memory: the queue and its gap stay where telegraphed; no relock.
            relockable: false,
            escapePoint: exit === true ? { x: layout.gapPoint.x, y: layout.gapPoint.y } : exit,
            gapIndex, gapPoint: layout.gapPoint, verticalBand: layout.verticalBand
          }, exit === true ? undefined : exit.warning);
        }
      }
    }
    return null;
  }
  function planMove(e, p, options = {}, moveId) {
    const T = mergeTuning(options.tuning);
    const st = ensureState(e);
    let lanes = null;
    if (moveId === "oniWineFlame") { const l = buildFlame(p, options, T.flame); lanes = l ? [l] : null; }
    else if (moveId === "hyakkiDrum") lanes = buildDrum(p, options, T.drum, st.casts);
    else if (moveId === "oniFestivalCross") { const l = buildCross(p, options, T.cross); lanes = l ? [l] : null; }
    else if (moveId === "drunkenDance") {
      lanes = T.dance.swipes.map(off => buildDanceBeat(e, p, options, T.dance, off)).filter(Boolean);
      if (!lanes.length) lanes = null;
    } else if (moveId === "hyakkiParade") { const l = buildParade(p, options, T.parade, st.casts); lanes = l ? [l] : null; }
    else if (moveId === "ommaGreatFestival") {
      // Sequential festival: cross, then drum heart, then wine flame, then the
      // parade queue. Beats never overlap in time, so streets always reopen.
      const parts = [];
      const cross = buildCross(p, options, T.cross); if (cross) parts.push(cross);
      const heart = buildDrumBeat(p, options, T.drum, [0, 0]);
      if (heart) parts.push(heart); // keep exit.warning (may be the extended budget)
      const flame = buildFlame(p, options, T.flame); if (flame) parts.push(flame);
      const parade = buildParade(p, options, T.parade, st.casts); if (parade) parts.push(parade);
      if (parts.length) {
        for (const lane of parts) lane.recovery = T.festival.betweenRecovery;
        parts[parts.length - 1].recovery = T.festival.finalRecovery; // counter window
        lanes = parts;
      }
    }
    if (!lanes || !lanes.length) { st.lastSkip = "no-legal-exit:" + moveId; return null; }
    const cdByMove = { oniWineFlame: T.flame.cd, hyakkiDrum: T.drum.cd, oniFestivalCross: T.cross.cd,
      drunkenDance: T.dance.cd, hyakkiParade: T.parade.cd, ommaGreatFestival: T.festival.cd };
    lanes[lanes.length - 1].cdAfter = cdByMove[moveId];
    return { move: moveId, lanes,
      finalRecovery: moveId === "ommaGreatFestival" ? T.festival.finalRecovery : undefined };
  }

  function start(e, p, options = {}) {
    if (!e || !p || e.hazard || (e.hp || 0) <= 0 || e.dying || e.done || e.shield) return null;
    const st = ensureState(e);
    updateHalf(e, st);
    const moveId = moveForCast(st, options);
    const plan = planMove(e, p, options, moveId);
    if (!plan) { st.skips += 1; e.attackCd = Math.max(e.attackCd || 0, 1.6); return null; }
    st.casts += 1;
    st.lastMove = moveId;
    st.lastSkip = null;
    if (moveId === "ommaGreatFestival") st.festivalIntroDone = true;
    const first = plan.lanes[0];
    e.hazard = {
      kind: "shutenDraft", move: moveId, name: MOVES[moveId],
      lanes: plan.lanes, index: 0, phase: "telegraph",
      remaining: first.warning, hit: false, exploded: [],
      x: first.x, y: first.y, diagnostic: true, tilt: 0.60,
      counterWindow: false,
      finalRecovery: plan.finalRecovery
    };
    recordTelegraph(options);
    return e.hazard;
  }

  function frozen(options) {
    return !!(options.paused || options.frozen || options.reading || options.questionOpen);
  }

  function rebuildLaneForRelock(e, p, lane, options, T) {
    // Verify against the time actually remaining, not the full budgets:
    // remaining normal = baseWarning - elapsed, remaining extended likewise.
    const base = lane.baseWarning ?? lane.warning;
    const ext = lane.extendedWarning ?? base;
    const elapsed = lane.elapsed || 0;
    const budgets = { warning: Math.max(0, base - elapsed),
      extended: Math.max(Math.max(0, base - elapsed), ext - elapsed) };
    let rebuilt = null;
    if (lane.sub === "oniWineFlame") rebuilt = buildFlame(p, options, T.flame, budgets);
    else if (lane.sub === "oniFestivalCross") rebuilt = buildCross(p, options, T.cross, budgets);
    else if (lane.sub === "hyakkiDrum") rebuilt = buildDrumBeat(p, options, T.drum, [lane.offset?.x || 0, lane.offset?.y || 0], budgets);
    else if (lane.sub === "hyakkiParade") rebuilt = buildParade(p, options, T.parade, ensureState(e).casts, budgets);
    else if (lane.sub === "drunkenDance") {
      // Re-aim at the player, keep the swipe offset. Accepted only when
      // buildDanceBeat verifies a walking exit inside the remaining
      // budgets; on failure the relock is declined and the originally
      // telegraphed (already exit-verified) lane is retained. An
      // unverified fallback capsule must never become a live hitbox.
      rebuilt = buildDanceBeat(e, p, options, T.dance, lane.angleOffset || 0, budgets);
    }
    if (!rebuilt) return false;
    lane.x = rebuilt.x; lane.y = rebuilt.y; lane.zones = rebuilt.zones;
    if (rebuilt.angle !== undefined) lane.angle = rebuilt.angle;
    if (rebuilt.gapIndex !== undefined) lane.gapIndex = rebuilt.gapIndex;
    if (rebuilt.gapPoint) lane.gapPoint = rebuilt.gapPoint;
    if (rebuilt.escapePoint) lane.escapePoint = rebuilt.escapePoint;
    // Remaining-budget exit length: step() extends h.remaining to cover it
    // and derives lane.warning = elapsed + remaining.
    lane._relockRemainingWarning =
      rebuilt.escapePoint?.warning !== undefined
        ? rebuilt.escapePoint.warning : undefined;
    return true;
  }

  // After the drum heart relocks, re-anchor every later beat to the new heart
  // centre and revalidate (unblocked anchor, cannot hit the new heart or any
  // earlier beat centre, walking exit exists). A beat that cannot be
  // revalidated at its new anchor keeps its old geometry only if that still
  // validates against the new heart; otherwise it is dropped.
  function propagateDrumHeart(h, prevX, prevY, p, options, T) {
    const heartLane = h.lanes[0];
    const newHeart = { x: heartLane.x, y: heartLane.y };
    const oldHeart = { x: prevX, y: prevY };
    const accepted = [newHeart];
    const drop = [];
    for (let i = 1; i < h.lanes.length; i++) {
      const later = h.lanes[i];
      const off = [later.x - oldHeart.x, later.y - oldHeart.y];
      const rebuilt = buildDrumBeatAnchored(p, options, T.drum, off, newHeart, accepted);
      if (rebuilt) {
        later.x = rebuilt.x; later.y = rebuilt.y; later.zones = rebuilt.zones;
        later.escapePoint = rebuilt.escapePoint; later.warning = rebuilt.warning;
        accepted.push({ x: later.x, y: later.y });
        continue;
      }
      const zones = later.zones || [];
      const blocked = blockedFn(options);
      const anchorBlocked = !!(blocked && blocked(later.x, later.y, PLAYER_RADIUS));
      const hitsAccepted = accepted.some(pa => zones.some(z => zoneHit(z, pa)));
      const exit = (!anchorBlocked && zones.length)
        ? findWalkingExit(p, zones, options, T.drum.warning, T.drum.extended) : null;
      if (!anchorBlocked && !hitsAccepted && exit) {
        later.escapePoint = exit; later.warning = exit.warning;
        accepted.push({ x: later.x, y: later.y });
      } else drop.push(i);
    }
    for (const i of drop.reverse()) h.lanes.splice(i, 1);
  }

  function advanceDance(e, lane, slice, options) {
    const zone = lane.zones[0];
    if (!zone || !(slice > 0)) return;
    const speed = lane.speed || TUNING.dance.speed;
    const remainingTravel = Math.max(0, (zone.length || 0) - (lane.travelled || 0));
    const stepLen = Math.min(speed * slice, remainingTravel);
    if (!(stepLen > 0)) return;
    const dx = Math.cos(lane.angle), dy = Math.sin(lane.angle);
    const nx = e.x + dx * stepLen, ny = e.y + dy * stepLen;
    const blocked = blockedFn(options);
    if (blocked && blocked(nx, ny, 52, e.x, e.y)) { lane.travelled = zone.length; return; }
    e.x = nx; e.y = ny;
    lane.travelled = (lane.travelled || 0) + stepLen;
    // Keep zone.endX/endY at the telegraphed capsule end: paint and hitbox
    // stay the warned capsule even if the boss body stops a step short.
  }

  function step(e, p, dt, options = {}) {
    // `hit`/`cue` keep the latest value for compatibility; `hits`/`cues`
    // accumulate every beat crossed by a hitch-scale dt in this call.
    const result = { hit: null, hits: [], started: false, finished: false, cue: null, cues: [], skipped: null, move: null };
    const setCue = c => { result.cue = c; result.cues.push(c); };
    const pushHit = lane => {
      const hit = { kind: "shutenDraft", move: e.hazard?.move, sub: lane.sub,
        damage: lane.damage, x: lane.x, y: lane.y, beat: e.hazard?.index };
      result.hit = hit; result.hits.push(hit); e.hazard.hit = true;
    };
    if (!e || !p) return result;
    if ((e.hp || 0) <= 0 || e.dying || e.done || e.shield) {
      delete e.hazard; e.shutenCounterT = 0; return result;
    }
    if (frozen(options) || e.freezeT > 0 || e.revealT > 0 || !(dt > 0)) return result;
    const st = ensureState(e);
    updateHalf(e, st);
    if (e.shutenCounterT > 0) e.shutenCounterT = Math.max(0, e.shutenCounterT - dt);
    const T = mergeTuning(options.tuning);

    if (!e.hazard) {
      if ((e.attackCd || 0) > 0) { e.attackCd = Math.max(0, e.attackCd - dt); return result; }
      if (dist(e, p) >= (options.activeRange ?? 340)) return result;
      const telDelay = telegraphDelay(options);
      if (telDelay > 0) { e.attackCd = telDelay; return result; }
      const h = start(e, p, options);
      if (h) { result.started = true; setCue("shuten-warning"); result.move = h.move; }
      else result.skipped = st.lastSkip || "no-move";
      return result;
    }

    let remain = dt, guard = 0;
    while (remain > 1e-9 && e.hazard && guard++ < 256) {
      const h = e.hazard, lane = h.lanes[h.index];
      if (h.phase === "telegraph" && lane.relockable &&
          (lane.elapsed || 0) < (lane.baseWarning ?? lane.warning) * 0.4) {
        // Throttle rebuilds: at most one per RELOCK_MIN_MOVE of travel, or
        // per RELOCK_MIN_INTERVAL while moving at all (attempts included).
        const movedDist = lane._relockX === undefined ? Infinity
          : Math.hypot(p.x - lane._relockX, p.y - lane._relockY);
        const sinceLast = lane._relockElapsed === undefined ? Infinity
          : (lane.elapsed || 0) - lane._relockElapsed;
        const shouldAttempt = lane._relockX === undefined || movedDist > RELOCK_MIN_MOVE ||
          (movedDist > 1 && sinceLast >= RELOCK_MIN_INTERVAL);
        if (shouldAttempt) {
          lane._relockX = p.x; lane._relockY = p.y; lane._relockElapsed = lane.elapsed || 0;
          const prevX = lane.x, prevY = lane.y;
          if (rebuildLaneForRelock(e, p, lane, options, T)) {
            if (lane._relockRemainingWarning !== undefined) {
              h.remaining = Math.max(h.remaining, lane._relockRemainingWarning);
              lane.warning = (lane.elapsed || 0) + h.remaining;
              lane._relockRemainingWarning = undefined;
            }
            if (h.move === "hyakkiDrum" && h.index === 0 && (lane.x !== prevX || lane.y !== prevY)) {
              propagateDrumHeart(h, prevX, prevY, p, options, T);
            }
          }
        }
      }
      // Cap telegraph slices so the relock deadline holds even after a frame hitch.
      const slice = Math.min(remain, Math.max(0, h.remaining), h.phase === "telegraph" ? 1 / 60 : Infinity);
      h.remaining -= slice; remain -= slice;
      lane.elapsed = (lane.elapsed || 0) + slice;

      if (h.phase === "active") {
        if (lane.sub === "drunkenDance") advanceDance(e, lane, slice, options);
        if (!h.hit && lane.zones.some(z => zoneHit(z, p))) {
          pushHit(lane);
          setCue("shuten-impact");
        }
      }
      if (h.remaining > 1e-9) continue; // phase not done: keep consuming this frame's dt

      if (h.phase === "telegraph") {
        const delay = impactDelay(options);
        if (delay > 0) { h.remaining = delay; break; }
        recordActive(options);
        h.phase = "active"; h.remaining = lane.active; h.hit = false;
        if (lane.sub === "drunkenDance") lane.travelled = 0;
        setCue("shuten-impact");
        if (lane.zones.some(z => zoneHit(z, p))) pushHit(lane);
      } else if (h.phase === "active") {
        for (const z of lane.zones) h.exploded.push({ ...z, beat: h.index, sub: lane.sub });
        h.phase = "recovery"; h.remaining = lane.recovery;
        if (h.move === "ommaGreatFestival" && h.index === h.lanes.length - 1) h.counterWindow = true;
      } else if (h.index + 1 < h.lanes.length) {
        h.index += 1; h.hit = false;
        const next = h.lanes[h.index];
        h.phase = "telegraph"; h.remaining = next.warning; h.x = next.x; h.y = next.y;
        recordTelegraph(options);
        setCue("shuten-warning");
      } else {
        const wasFestival = h.move === "ommaGreatFestival";
        e.attackCd = lane.cdAfter ?? 1.45;
        const plannedFinalRecovery = h.finalRecovery;
        delete e.hazard;
        if (wasFestival) {
          e.shutenCounterT = plannedFinalRecovery ?? TUNING.festival.finalRecovery;
          setCue("counter-window");
        }
        result.finished = true;
        break;
      }
    }
    return result;
  }

  function reset(e) {
    if (!e) return;
    delete e.hazard;
    delete e.shutenDraft;
    e.shutenCounterT = 0;
  }

  // Paint-exact render data: both Canvas and HD-2D project these world zones
  // through the shared tilt=.60 foot-point projection. paintR* already includes
  // the player radius, so the diagnostic shape coincides with zoneHit().
  function getRenderZones(h) {
    if (!h || !h.lanes || !h.lanes[h.index]) return [];
    if (h.phase === "recovery") return []; // burst is over: nothing is dangerous
    const lane = h.lanes[h.index];
    const total = h.phase === "telegraph" ? lane.warning : lane.active;
    const progress = total > 0 ? clamp(1 - h.remaining / total, 0, 1) : 1;
    return (lane.zones || [lane]).map(z => {
      const rad = z.playerRadius || 0;
      const out = {
        ...z, phase: h.phase, progress, move: h.move, sub: lane.sub, beat: h.index,
        damage: lane.damage, diagnostic: true, tilt: 0.60
      };
      if (z.shape === "capsule") {
        // Explicit paint capsule: paint from (x,y) to (endX,endY) with paintR.
        // No paintRx/paintRy: a disc at the start point would truncate it.
        out.paintShape = "capsule";
        out.paintR = (z.r || 0) + rad;
      } else if (z.round) {
        out.paintShape = "disc";
        out.paintR = (z.rx || 0) + rad;
        out.paintRx = out.paintR;
        out.paintRy = (z.ry || 0) + rad;
      } else {
        // Exact paint of rectTouchesDisk is a rounded rect: half-extents
        // expanded by the player radius, corner radius = player radius.
        out.paintShape = "roundedRect";
        out.paintRx = (z.rx || 0) + rad;
        out.paintRy = (z.ry || 0) + rad;
        out.paintCornerR = rad;
      }
      return out;
    });
  }

  const api = Object.freeze({
    isShuten, gateEnabled, start, step, reset,
    planMove, moveForCast, getRenderZones,
    zoneHit, findWalkingExit, reachableWithin, clipTravel,
    MOVES, TUNING, PRE_HALF, POST_HALF,
    PLAYER_RADIUS, STAGGER_GAP, IMPACT_SEPARATION, RELOCK_MIN_MOVE, RELOCK_MIN_INTERVAL
  });

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.SHUTEN_BOSS_DRAFT = api;
  return api;
})(typeof window !== "undefined" ? window : globalThis);
