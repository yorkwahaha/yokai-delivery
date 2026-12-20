// Integrated 2026-12-14 from scratch/boss-mechanics-night-20261214/stage-4 candidate (verbatim; DEV gate bossMechanics=1 only).
// S4 竹影迷宮・竹影魅妖 Boss mechanics lab prototype (DEV candidate, diagnostic only).
// CommonJS-testable and browser-globals compatible. Does not replace any shipped
// module: the integrator dispatches here only under the bossMechanics=1 DEV gate,
// ahead of the shipped BAMBOO_COMBAT path, for the final bamboo demon only.
(function (root) {
  "use strict";

  const PLAYER_RADIUS = 18;
  const ESCAPE_MARGIN = 4;
  const REACTION = 0.14;
  const WALK_STEP = 8;
  const STAGGER_GAP = 0.75;
  const IMPACT_SEPARATION = 0.35;
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  // Shifted lock centres stay near the courier, matching BAMBOO_COMBAT's
  // lockReach rather than teleporting the telegraph across the arena.
  const SHIFT_CANDIDATES = [[0, 0], [32, 0], [-32, 0], [0, 32], [0, -32],
    [48, 0], [-48, 0], [0, 48], [0, -48]];
  const RELOCK_MIN_MOVE = 16;
  const RELOCK_MIN_INTERVAL = 0.10;
  const BOSS_BODY_RADIUS = 52; // boarBodyRadius in bamboo-combat.js / boss-ai.js route movement

  // Preserved shipped numbers (js/bamboo-combat.js) are kept verbatim:
  //   cut:    warning 1.05 (extended 1.20), active .28, recovery .72, damage 16,
  //           main rect 145x46.8, half-HP flank rect 115x39 offset 105 sideways.
  //   shoots: 5 strikes, warning .44 (extended .60) for the final demon,
  //           active .22, damage 18, radius 50 (58 when hp<=half at cast).
  // New moves use candidate numbers in the same currencies, tunable here.
  const TUNING = Object.freeze({
    cut:    { warning: 1.05, extended: 1.20, active: 0.28, recovery: 0.72, damage: 16,
              mainAlong: 145, mainAcross: 46.8, flankAlong: 115, flankAcross: 39,
              flankOffset: 105, cd: 1.10 },
    shoots: { warning: 0.44, extended: 0.60, active: 0.22, recovery: 1.20, damage: 18,
              radius: 50, radiusHalf: 58, strikes: 5, cd: 1.10 },
    prison: { warning: 1.10, extended: 1.30, active: 0.34, recovery: 0.60, damage: 16,
              half: 104, corridor: 30, wallHalf: 12, cd: 1.45 },
    cross:  { warning: 1.05, extended: 1.25, active: 0.30, recovery: 0.60, damage: 17,
              arm: 150, thick: 32, cd: 1.45 },
    pierce: { warning: 0.86, extended: 1.16, active: 0.40, recovery: 1.00, damage: 18,
              r: 32, speed: 520, maxLength: 380, minLength: 96, cd: 1.55 },
    seal:   { cd: 1.70, finalRecovery: 1.40, betweenRecovery: 0.55,
              discR: 72, discWarning: 1.05, discExtended: 1.25, discActive: 0.30, discDamage: 18 }
  });

  const MOVES = Object.freeze({
    bambooCut: "墨竹雙斬",
    bambooShoots: "五連追筍",
    bambooPrison: "竹牢結界",
    bambooCross: "十字竹陣",
    bambooPierce: "穿林突進",
    bambooSeal: "百竹封山"
  });
  const PRE_HALF = Object.freeze(["bambooCut", "bambooShoots", "bambooPrison", "bambooCross", "bambooPierce"]);
  const POST_HALF = Object.freeze(["bambooCross", "bambooPierce", "bambooShoots", "bambooPrison", "bambooCut"]);
  const GAP_ORDER = Object.freeze(["E", "N", "W", "S"]);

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

  function isBambooDemon(e, options = {}) {
    if (!e) return false;
    const stageId = e.stageId || options.stageId;
    if (stageId !== "bamboo-maze") return false;
    if (options.forceBambooDemon === true) return true;
    // Match BOSS_AI.officialCandidate: a real boss body, never a clone/summon.
    // The demon is wave 4 (boss-roster-trial: bamboo-warden, returned as final).
    if (e.type !== "boss" || e.isClone || e.clone || e.isSummon || e.summon) return false;
    return e.final === true || e.bossIndex === 3 || e.trialBoss?.id === "bamboo-warden";
  }

  function ensureState(e) {
    if (!e.bambooDemonDraft) {
      e.bambooDemonDraft = {
        casts: 0, skips: 0, lastSkip: null, lastMove: null,
        halfLatched: false, halfTransitions: 0, aboveHalf: null, sealIntroDone: false
      };
    }
    return e.bambooDemonDraft;
  }

  function updateHalf(e, st) {
    const max = Math.max(1, e.max || e.hp || 1);
    const frac = (e.hp || 0) / max;
    if (!st.halfLatched && frac <= 0.5) { st.halfLatched = true; st.halfTransitions += 1; }
    st.aboveHalf = frac > 0.5;
    return st.halfLatched;
  }
  // Shipped preserved-move intensification (js/bamboo-combat.js start()):
  // `intense` is evaluated per cast from current HP, so healing above half
  // restores the base cut/shoots on the NEXT cast. The half latch above only
  // governs the one-time seal intro and the post-half rotation stage; it
  // does not permanently widen preserved moves.
  function intenseAtCast(e) {
    const max = Math.max(1, e.max || e.hp || 1);
    return (e.hp || 0) <= max * 0.5;
  }

  function moveForCast(st, options = {}) {
    if (options.forceMove && MOVES[options.forceMove]) return options.forceMove;
    // Do not consume the seal intro here: start() sets sealIntroDone only
    // after planMove succeeds, so a skipped seal is re-queued.
    if (st.halfLatched && !st.sealIntroDone) return "bambooSeal";
    const seq = st.halfLatched ? POST_HALF : PRE_HALF;
    return seq[st.casts % seq.length];
  }

  // ---- world geometry (single source for both telegraph paint and hit tests) ----
  // Hit conventions follow the shipped BAMBOO_COMBAT.contains per move family:
  //   rect/disc zones carry playerRadius 0 (centre-point test, exactly the
  //   shipped bambooCut/bambooShoots oracle: |dx|<=rx && |dy|<=ry / hypot<=rx);
  //   the pierce capsule carries playerRadius 18 (the shipped boarCharge
  //   convention: perpendicular distance <= r + playerRadius).
  function segmentDistance(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? clamp(((px - x1) * dx + (py - y1) * dy) / len2, 0, 1) : 0;
    return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
  }
  function zoneHit(z, p) {
    const rad = z.playerRadius || 0;
    if (z.shape === "capsule") return segmentDistance(p.x, p.y, z.x, z.y, z.endX, z.endY) <= z.r + rad;
    if (z.round) return Math.hypot(z.x - p.x, z.y - p.y) <= z.rx + rad;
    return Math.abs(p.x - z.x) <= z.rx + rad && Math.abs(p.y - z.y) <= z.ry + rad;
  }
  function outsideZone(z, p, margin) {
    const rad = (z.playerRadius || 0) + margin;
    if (z.shape === "capsule") return segmentDistance(p.x, p.y, z.x, z.y, z.endX, z.endY) > z.r + rad;
    if (z.round) return Math.hypot(z.x - p.x, z.y - p.y) > z.rx + rad;
    return Math.abs(p.x - z.x) > z.rx + rad || Math.abs(p.y - z.y) > z.ry + rad;
  }

  function blockedFn(options) {
    if (typeof options.escapeBlocked === "function") return options.escapeBlocked;
    if (typeof options.blocked === "function") return options.blocked;
    return null;
  }
  // Per-attempt memo of blocked() probes (review F12): every layout/shift
  // BFS in one cast or relock attempt walks the same 8px grid anchored at
  // the courier, so probe results repeat heavily while the real game
  // blocked() scans every solid. The world cannot change during one
  // synchronous attempt, so caching keyed by point/radius/from-point is
  // exact; a fresh wrapper is built per planMove/rebuild call.
  function withBlockedCache(options = {}) {
    const underlying = blockedFn(options);
    if (!underlying) return options;
    const cache = new Map();
    const fn = (x, y, r, fx, fy) => {
      const key = x + "|" + y + "|" + r + "|" + (fx === undefined ? "" : fx) + "|" + (fy === undefined ? "" : fy);
      if (cache.has(key)) return cache.get(key);
      const v = underlying(x, y, r, fx, fy);
      if (cache.size < 20000) cache.set(key, v);
      return v;
    };
    return { ...options, escapeBlocked: fn, blocked: fn };
  }
  function walkSpeed(options) {
    const s = options.playerWalkSpeed ?? 230;
    return Number.isFinite(s) ? clamp(s, 0, 230) : 230;
  }
  // BFS over the same 8px grid and reaction reserve as BAMBOO_COMBAT.lockEscapable
  // and BOSS_AI.walkingExit: no dash, no speed upgrade, .14s reaction reserved.
  function findWalkingExit(p, zones, options = {}, warning = 1.0, extended = warning, obstacles = []) {
    // Fail-closed (review F3): without a blocked() the shipped contract
    // (BAMBOO_COMBAT.lockEscapable returns null with no escapeBlocked)
    // applies — no exit may be approved against an assumed open world.
    const blocked = blockedFn(options);
    if (!blocked) return null;
    const speed = walkSpeed(options);
    const obs = Array.isArray(obstacles) ? obstacles : [];
    const hitsObstacle = (x, y) => obs.some(z =>
      Math.abs(x - z.x) <= z.rx + PLAYER_RADIUS && Math.abs(y - z.y) <= z.ry + PLAYER_RADIUS);
    if (blocked(p.x, p.y, PLAYER_RADIUS) || hitsObstacle(p.x, p.y)) return null;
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
        if (blocked(x, y, PLAYER_RADIUS, from.x, from.y) || hitsObstacle(x, y)) continue;
        seen.add(key);
        points.push({ col, row, x, y, steps: from.steps + 1 });
      }
    }
    return null;
  }
  function clipTravel(x, y, angle, maxLen, options = {}, radius = BOSS_BODY_RADIUS) {
    const blocked = blockedFn(options);
    if (!blocked) return 0; // fail-closed (F3): no collision source, no travel
    if (!(maxLen > 0)) return 0;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    let len = 0;
    while (len < maxLen) {
      const next = Math.min(maxLen, len + WALK_STEP);
      if (blocked(x + dx * next, y + dy * next, radius, x + dx * len, y + dy * len)) break;
      len = next;
    }
    return len;
  }

  // ---- multi-boss stagger (same semantics as BOSS_AI.earlyGate) ----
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
  function budgetsFor(t, budgets) {
    const warning = budgets?.warning ?? t.warning;
    const extended = budgets?.extended ?? t.extended ?? warning;
    return { warning, extended: Math.max(warning, extended) };
  }
  function rectZone(x, y, rx, ry) {
    return { x, y, rx, ry, playerRadius: 0, shape: "rect" };
  }
  function discZone(x, y, r) {
    return { x, y, rx: r, ry: r, round: true, playerRadius: 0, shape: "disc" };
  }
  function laneBase(sub, anchor, zones, t, extra = {}, exitWarning) {
    return {
      sub, x: anchor.x, y: anchor.y, zones,
      // Mirror lockEscapable/lockWalkingRect: if the verified walking exit
      // only fits the extended budget, the telegraph lasts that long.
      warning: exitWarning ?? t.warning,
      baseWarning: t.warning, extendedWarning: t.extended ?? t.warning,
      active: t.active, recovery: t.recovery, damage: t.damage,
      elapsed: 0, relockable: true, ...extra
    };
  }

  // 墨竹雙斬 (shipped bambooCut): main rect + (half HP only) flank rect shifted
  // sideways by flankOffset. Layout order mirrors layoutsAt in bamboo-combat.js.
  function cutZonesAt(center, vertical, side, t, intense) {
    const zones = [vertical
      ? rectZone(center.x, center.y, t.mainAcross, t.mainAlong)
      : rectZone(center.x, center.y, t.mainAlong, t.mainAcross)];
    if (intense) zones.push(vertical
      ? rectZone(center.x + t.flankOffset * side, center.y, t.flankAcross, t.flankAlong)
      : rectZone(center.x, center.y + t.flankOffset * side, t.flankAlong, t.flankAcross));
    return zones;
  }
  function buildCut(e, p, options, t, budgets, intense) {
    const b = budgetsFor(t, budgets);
    const vertical = Math.abs(p.x - (e.x || 0)) < Math.abs(p.y - (e.y || 0));
    const side = (ensureState(e).casts % 4 === 0) ? 1 : -1;
    const layouts = [[vertical, side], [vertical, -side], [!vertical, side], [!vertical, -side]];
    for (const shift of SHIFT_CANDIDATES) {
      const a = shiftedAnchor(p, shift, options); if (!a) continue;
      for (const [v, s] of layouts) {
        const zones = cutZonesAt(a, v, s, t, intense);
        if (!zones.some(z => zoneHit(z, p))) continue; // stationary courier stays pressured
        const exit = findWalkingExit(p, zones, options, b.warning, b.extended);
        if (exit) {
          const lane = laneBase("bambooCut", a, zones, t, { escapePoint: exit }, exit.warning);
          // Preserved-move semantics (F4): shipped bambooCut locks at cast
          // time. Relocking it during the telegraph would change outcomes
          // for a moving courier, so this lane never relocks.
          lane.relockable = false;
          return lane;
        }
      }
    }
    return null;
  }

  // 十字竹陣: axis cross at the courier; the four quadrants are the exits.
  function buildCross(p, options, t, budgets) {
    const b = budgetsFor(t, budgets);
    for (const shift of SHIFT_CANDIDATES) {
      const a = shiftedAnchor(p, shift, options); if (!a) continue;
      const zones = [
        rectZone(a.x, a.y, t.arm, t.thick),
        rectZone(a.x, a.y, t.thick, t.arm)
      ];
      if (!zones.some(z => zoneHit(z, p))) continue;
      const exit = findWalkingExit(p, zones, options, b.warning, b.extended);
      if (exit) return laneBase("bambooCross", a, zones, t, { escapePoint: exit }, exit.warning);
    }
    return null;
  }

  // 竹牢結界: a square bamboo cage erupts around the courier. The floor inside
  // is dangerous except one corridor strip (width 2*corridor) on the gap side
  // that runs from the centre out through the opening in the visible wall ring.
  // Damage zones are the three rects covering the square minus that strip;
  // walls are visualOnly for DAMAGE (painted, never hit-tested) but solid
  // for movement: exit proof treats them as obstacles (F11) and the
  // integrator must add the risen wallRects to blocked() during active.
  // The corridor/gap stays geometrically open either way.
  function prisonLayout(anchor, t, gapSide) {
    const H = t.half, C = t.corridor, W = t.wallHalf;
    const zones = [];
    const walls = [];
    const wallRect = (x, y, rx, ry) => walls.push({ ...rectZone(x, y, rx, ry), visualOnly: true });
    if (gapSide === "E" || gapSide === "W") {
      const mainCx = gapSide === "E" ? anchor.x - H / 2 : anchor.x + H / 2;
      const sideCx = gapSide === "E" ? anchor.x + H / 2 : anchor.x - H / 2;
      zones.push(rectZone(mainCx, anchor.y, H / 2, H));
      zones.push(rectZone(sideCx, anchor.y - (H + C) / 2, H / 2, (H - C) / 2));
      zones.push(rectZone(sideCx, anchor.y + (H + C) / 2, H / 2, (H - C) / 2));
    } else {
      const mainCy = gapSide === "N" ? anchor.y + H / 2 : anchor.y - H / 2;
      const sideCy = gapSide === "N" ? anchor.y - H / 2 : anchor.y + H / 2;
      zones.push(rectZone(anchor.x, mainCy, H, H / 2));
      zones.push(rectZone(anchor.x - (H + C) / 2, sideCy, (H - C) / 2, H / 2));
      zones.push(rectZone(anchor.x + (H + C) / 2, sideCy, (H - C) / 2, H / 2));
    }
    // Wall ring at offset H+W; the gap side is split so the corridor stays open.
    const seg = (H - C) / 2, off = (H + C) / 2;
    if (gapSide === "N") {
      wallRect(anchor.x - off, anchor.y - H - W, seg, W); wallRect(anchor.x + off, anchor.y - H - W, seg, W);
    } else wallRect(anchor.x, anchor.y - H - W, H + W, W);
    if (gapSide === "S") {
      wallRect(anchor.x - off, anchor.y + H + W, seg, W); wallRect(anchor.x + off, anchor.y + H + W, seg, W);
    } else wallRect(anchor.x, anchor.y + H + W, H + W, W);
    if (gapSide === "W") {
      wallRect(anchor.x - H - W, anchor.y - off, W, seg); wallRect(anchor.x - H - W, anchor.y + off, W, seg);
    } else wallRect(anchor.x - H - W, anchor.y, W, H + W);
    if (gapSide === "E") {
      wallRect(anchor.x + H + W, anchor.y - off, W, seg); wallRect(anchor.x + H + W, anchor.y + off, W, seg);
    } else wallRect(anchor.x + H + W, anchor.y, W, H + W);
    return { zones, walls };
  }
  function buildPrison(p, options, t, budgets, gapSide) {
    const b = budgetsFor(t, budgets);
    for (const shift of SHIFT_CANDIDATES) {
      const a = shiftedAnchor(p, shift, options); if (!a) continue;
      const layout = prisonLayout(a, t, gapSide);
      if (!layout.zones.some(z => zoneHit(z, p))) continue;
      // Walls act as obstacles for exit proof (F11): an approved lane may
      // never rely on walking through a closed wall segment. The corridor
      // plus its gap stays open; outbound routes through walls do not count.
      const exit = findWalkingExit(p, layout.zones, options, b.warning, b.extended, layout.walls);
      if (exit) {
        return laneBase("bambooPrison", a, layout.zones, t,
          { escapePoint: exit, gapSide, walls: layout.walls }, exit.warning);
      }
    }
    return null;
  }

  // 五連追筍 (shipped bambooShoots): five sequential single-disc strikes.
  // Unlike the area moves these do NOT relock during their telegraph; each
  // strike re-anchors to the courier at its own telegraph start (exactly the
  // shipped markShoots behaviour), so a walking courier gets the full warning
  // window for every strike. A strike that cannot be escapably re-anchored
  // becomes an empty gap lane instead of an unavoidable hit.
  function buildShootsLane(p, options, t, intense, strike, budgets) {
    const b = budgetsFor(t, budgets);
    const r = intense ? t.radiusHalf : t.radius;
    for (const shift of SHIFT_CANDIDATES) {
      const a = shiftedAnchor(p, shift, options); if (!a) continue;
      const zones = [discZone(a.x, a.y, r)];
      if (!zoneHit(zones[0], p)) continue;
      const exit = findWalkingExit(p, zones, options, b.warning, b.extended);
      if (exit) {
        return laneBase("bambooShoots", a, zones, t,
          { escapePoint: exit, strike, relockable: false }, exit.warning);
      }
    }
    return null;
  }
  function buildShoots(p, options, t, intense) {
    const first = buildShootsLane(p, options, t, intense, 1);
    if (!first) return null;
    const lanes = [first];
    // Shipped cadence: strikes chain telegraph->active->telegraph with no
    // recovery between them; the recovery tail only follows the last strike.
    first.recovery = t.strikes > 1 ? 0 : t.recovery;
    for (let strike = 2; strike <= t.strikes; strike++) {
      lanes.push({
        ...first, strike,
        recovery: strike < t.strikes ? 0 : t.recovery,
        zones: first.zones.map(z => ({ ...z })),
        elapsed: 0, _relockX: undefined, _relockElapsed: undefined, _progressHigh: 0
      });
    }
    return lanes;
  }
  function reanchorShoots(e, p, lane, options, T) {
    // Radius/intense are fixed at cast time (shipped hazard.radius), not
    // re-evaluated from the half latch on later strikes (F4).
    const intense = e.hazard?.intense ?? intenseAtCast(e);
    const rebuilt = buildShootsLane(p, withBlockedCache(options), T.shoots, intense, lane.strike);
    if (!rebuilt) {
      lane.zones = [];
      lane.walls = [];
      lane._gap = true;
      lane.warning = T.shoots.warning;
      lane.baseWarning = T.shoots.warning;
      lane.extendedWarning = T.shoots.extended ?? T.shoots.warning;
      lane.escapePoint = null;
      return false;
    }
    lane.x = rebuilt.x; lane.y = rebuilt.y; lane.zones = rebuilt.zones;
    lane.warning = rebuilt.warning; lane.baseWarning = rebuilt.baseWarning;
    lane.extendedWarning = rebuilt.extendedWarning; lane.escapePoint = rebuilt.escapePoint;
    lane.active = rebuilt.active; lane.damage = rebuilt.damage; lane._gap = false;
    return true;
  }

  // 穿林突進: the boss body itself charges along a wall-clipped capsule lane
  // (shipped boarCharge conventions: speed 520, r 32, hit = r + playerRadius,
  // warning .86/extended 1.16). Telegraph paints the full capsule; active
  // hit/paint follow only the swept anchor->body segment (F2), and the boss
  // obeys the same blocked() movement tests, stopping at walls.
  function buildPierce(e, p, options, t, budgets) {
    const b = budgetsFor(t, budgets);
    const boss = { x: e.x || 0, y: e.y || 0 };
    const blocked = blockedFn(options);
    if (blocked && blocked(boss.x, boss.y, BOSS_BODY_RADIUS)) return null;
    const angle = Math.atan2(p.y - boss.y, p.x - boss.x);
    const wanted = Math.min(t.maxLength, dist(boss, p) + 72);
    const length = clipTravel(boss.x, boss.y, angle, wanted, options, BOSS_BODY_RADIUS);
    if (length < t.minLength) return null;
    const endX = boss.x + Math.cos(angle) * length, endY = boss.y + Math.sin(angle) * length;
    const zones = [{ x: boss.x, y: boss.y, endX, endY, angle, length, r: t.r,
      playerRadius: PLAYER_RADIUS, shape: "capsule" }];
    const exit = findWalkingExit(p, zones, options, b.warning, b.extended);
    if (!exit) return null;
    const lane = laneBase("bambooPierce", boss, zones, t,
      { escapePoint: exit, angle, travelled: 0, speed: t.speed }, exit.warning);
    lane.active = length / t.speed;
    return lane;
  }
  // No unverified fallback (review F1, major): a pierce lane may only exist
  // after findWalkingExit approves it (buildPierce). Relock failure retains
  // the previous lane only if it still re-verifies from the courier's new
  // position with the remaining budget, otherwise the beat becomes an
  // empty gap lane (see rebuildLaneForRelock).
  // Swept segment for active hits/paint (F2/F5): from the zone anchor to the
  // boss body's current travelled projection — the shipped boarCharge
  // moveCharge semantics. The full capsule is paint-only during telegraph.
  function sweptPierceZone(lane) {
    const zone = lane.zones && lane.zones[0];
    if (!zone) return null;
    const angle = zone.angle !== undefined ? zone.angle : lane.angle;
    const trav = clamp(lane.travelled || 0, 0, zone.length || 0);
    return { ...zone, endX: zone.x + Math.cos(angle) * trav, endY: zone.y + Math.sin(angle) * trav,
      length: trav };
  }
  function advancePierce(e, lane, slice, options) {
    const zone = lane.zones && lane.zones[0];
    if (!zone || lane._gap || !(slice > 0)) return;
    const angle = zone.angle !== undefined ? zone.angle : lane.angle;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const blocked = blockedFn(options);
    let travelled = clamp(lane.travelled || 0, 0, zone.length || 0);
    if (!blocked) {
      // Fail-closed (F3): without collision the body stops where it is;
      // re-anchor to the already-traversed anchor point and go no further.
      lane._pierceStopped = true;
      lane.travelled = travelled;
      e.x = zone.x + dx * travelled; e.y = zone.y + dy * travelled;
      return;
    }
    const speed = lane.speed || TUNING.pierce.speed;
    const target = Math.min(zone.length || 0, travelled + speed * slice);
    // Probe in the same 8px substeps clipTravel approved, always measured
    // from the zone anchor (F5): external knockback during the telegraph
    // cannot skew the body off the painted lane.
    while (travelled < target - 1e-9) {
      const next = Math.min(target, travelled + WALK_STEP);
      const nx = zone.x + dx * next, ny = zone.y + dy * next;
      const px = zone.x + dx * travelled, py = zone.y + dy * travelled;
      if (blocked(nx, ny, BOSS_BODY_RADIUS, px, py)) { lane._pierceStopped = true; break; }
      travelled = next;
    }
    lane.travelled = travelled;
    e.x = zone.x + dx * travelled; e.y = zone.y + dy * travelled;
  }

  // 百竹封山 final disc (the seal combo's closing strike).
  function buildSealDisc(p, options, T, budgets) {
    const fakeT = { warning: T.seal.discWarning, extended: T.seal.discExtended };
    const b = budgetsFor(fakeT, budgets);
    for (const shift of SHIFT_CANDIDATES) {
      const a = shiftedAnchor(p, shift, options); if (!a) continue;
      const zones = [discZone(a.x, a.y, T.seal.discR)];
      if (!zoneHit(zones[0], p)) continue;
      const exit = findWalkingExit(p, zones, options, b.warning, b.extended);
      if (exit) {
        return laneBase("bambooSealDisc", a, zones,
          { warning: T.seal.discWarning, extended: T.seal.discExtended, active: T.seal.discActive,
            recovery: T.seal.finalRecovery, damage: T.seal.discDamage },
          { escapePoint: exit }, exit.warning);
      }
    }
    return null;
  }

  function planMove(e, p, options = {}, moveId) {
    const T = mergeTuning(options.tuning);
    const st = ensureState(e);
    if (!blockedFn(options)) {
      // Fail-closed (F3): no blocked() source means no lane may be approved.
      st.lastSkip = "no-blocked:" + moveId;
      return null;
    }
    options = withBlockedCache(options);
    const intense = intenseAtCast(e);
    let lanes = null;
    if (moveId === "bambooCut") { const l = buildCut(e, p, options, T.cut, undefined, intense); lanes = l ? [l] : null; }
    else if (moveId === "bambooShoots") lanes = buildShoots(p, options, T.shoots, intense);
    else if (moveId === "bambooPrison") {
      const gapSide = GAP_ORDER[((st.casts % 4) + 4) % 4];
      const l = buildPrison(p, options, T.prison, undefined, gapSide); lanes = l ? [l] : null;
    }
    else if (moveId === "bambooCross") { const l = buildCross(p, options, T.cross); lanes = l ? [l] : null; }
    else if (moveId === "bambooPierce") { const l = buildPierce(e, p, options, T.pierce); lanes = l ? [l] : null; }
    else if (moveId === "bambooSeal") {
      // Sequential seal: cross -> prison -> cut -> closing disc. Beats never
      // overlap in time, so the maze always reopens between strikes.
      const parts = [];
      const cross = buildCross(p, options, T.cross); if (cross) parts.push(cross);
      const gapSide = GAP_ORDER[((st.casts % 4) + 4) % 4];
      const prison = buildPrison(p, options, T.prison, undefined, gapSide); if (prison) parts.push(prison);
      const cut = buildCut(e, p, options, T.cut, undefined, intense); if (cut) parts.push(cut);
      const disc = buildSealDisc(p, options, T); if (disc) parts.push(disc);
      if (parts.length) {
        for (const lane of parts) lane.recovery = T.seal.betweenRecovery;
        parts[parts.length - 1].recovery = T.seal.finalRecovery; // counter window
        lanes = parts;
      }
    }
    if (!lanes || !lanes.length) { st.lastSkip = "no-legal-exit:" + moveId; return null; }
    const cdByMove = { bambooCut: T.cut.cd, bambooShoots: T.shoots.cd, bambooPrison: T.prison.cd,
      bambooCross: T.cross.cd, bambooPierce: T.pierce.cd, bambooSeal: T.seal.cd };
    lanes[lanes.length - 1].cdAfter = cdByMove[moveId];
    return { move: moveId, lanes, intense,
      finalRecovery: moveId === "bambooSeal" ? T.seal.finalRecovery : undefined };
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
    if (moveId === "bambooSeal") st.sealIntroDone = true;
    const first = plan.lanes[0];
    e.hazard = {
      kind: "bambooDemonDraft", move: moveId, name: MOVES[moveId],
      lanes: plan.lanes, index: 0, phase: "telegraph",
      remaining: first.warning, hit: false, exploded: [],
      x: first.x, y: first.y, diagnostic: true, tilt: 0.60,
      counterWindow: false, intense: plan.intense === true,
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
    // Never carry a stale escape point across an attempt (F1): it is cleared
    // up front and only a fresh verification in this call may set it again.
    lane.escapePoint = null;
    lane._relockRemainingWarning = undefined;
    const base = lane.baseWarning ?? lane.warning;
    const ext = lane.extendedWarning ?? base;
    const elapsed = lane.elapsed || 0;
    const budgets = { warning: Math.max(0, base - elapsed),
      extended: Math.max(Math.max(0, base - elapsed), ext - elapsed) };
    const opts = withBlockedCache(options);
    const intense = e.hazard?.intense ?? intenseAtCast(e);
    let rebuilt = null;
    if (lane.sub === "bambooCut") rebuilt = buildCut(e, p, opts, T.cut, budgets, intense);
    else if (lane.sub === "bambooCross") rebuilt = buildCross(p, opts, T.cross, budgets);
    else if (lane.sub === "bambooPrison") rebuilt = buildPrison(p, opts, T.prison, budgets, lane.gapSide);
    else if (lane.sub === "bambooSealDisc") rebuilt = buildSealDisc(p, opts, T, budgets);
    else if (lane.sub === "bambooPierce") rebuilt = buildPierce(e, p, opts, T.pierce, budgets);
    if (rebuilt) {
      lane.x = rebuilt.x; lane.y = rebuilt.y; lane.zones = rebuilt.zones;
      if (rebuilt.walls !== undefined) lane.walls = rebuilt.walls;
      if (rebuilt.angle !== undefined) lane.angle = rebuilt.angle;
      // Active duration/speed follow the rebuilt lane (F9): a lengthened or
      // shortened pierce capsule must not keep the cast-time active time.
      if (rebuilt.active !== undefined) lane.active = rebuilt.active;
      if (rebuilt.speed !== undefined) lane.speed = rebuilt.speed;
      if (lane.sub === "bambooPierce") lane.travelled = 0;
      if (rebuilt.damage !== undefined) lane.damage = rebuilt.damage;
      lane.escapePoint = rebuilt.escapePoint ?? null;
      lane._gap = false;
      lane._relockRemainingWarning = rebuilt.escapePoint?.warning;
      return true;
    }
    // Rebuild failed: retain the previous lane ONLY if it still verifies
    // from the courier's current position with the remaining budget.
    // Otherwise degrade to an empty gap beat (never an unverified hit).
    if (!lane.zones || !lane.zones.length) { lane._gap = true; return false; }
    const retainedExit = findWalkingExit(p, lane.zones, opts, budgets.warning, budgets.extended,
      lane.sub === "bambooPrison" ? (lane.walls || []) : []);
    if (!retainedExit) {
      lane.zones = [];
      lane.walls = [];
      lane._gap = true;
      lane.escapePoint = null;
      lane._relockRemainingWarning = undefined;
      return false;
    }
    lane.escapePoint = retainedExit;
    lane._relockRemainingWarning = retainedExit.warning;
    return true;
  }

  function step(e, p, dt, options = {}) {
    // `hit`/`cue` keep the latest value for compatibility; `hits`/`cues`
    // accumulate every beat crossed by a hitch-scale dt in this call.
    const result = { hit: null, hits: [], started: false, finished: false, cue: null, cues: [], skipped: null, move: null };
    const setCue = c => { result.cue = c; result.cues.push(c); };
    const pushHit = lane => {
      const hit = { kind: "bambooDemonDraft", move: e.hazard?.move, sub: lane.sub,
        damage: lane.damage, x: lane.x, y: lane.y, beat: e.hazard?.index };
      result.hit = hit; result.hits.push(hit); e.hazard.hit = true;
    };
    if (!e) return result;
    // No player object (F13): clear like death instead of freezing a
    // drawable hazard the integrator may forget to reset.
    if (!p) { delete e.hazard; e.bambooCounterT = 0; return result; }
    if ((e.hp || 0) <= 0 || e.dying || e.done || e.shield) {
      delete e.hazard; e.bambooCounterT = 0; return result;
    }
    if (frozen(options) || e.freezeT > 0 || e.revealT > 0 || !(dt > 0)) return result;
    const st = ensureState(e);
    updateHalf(e, st);
    if (e.bambooCounterT > 0) e.bambooCounterT = Math.max(0, e.bambooCounterT - dt);
    const T = mergeTuning(options.tuning);

    if (!e.hazard) {
      if ((e.attackCd || 0) > 0) { e.attackCd = Math.max(0, e.attackCd - dt); return result; }
      if (dist(e, p) >= (options.activeRange ?? 320)) return result;
      const telDelay = telegraphDelay(options);
      if (telDelay > 0) { e.attackCd = telDelay; return result; }
      const h = start(e, p, options);
      if (h) { result.started = true; setCue("bamboo-warning"); result.move = h.move; }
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
          if (rebuildLaneForRelock(e, p, lane, options, T)) {
            if (lane._relockRemainingWarning !== undefined) {
              h.remaining = Math.max(h.remaining, lane._relockRemainingWarning);
              lane.warning = (lane.elapsed || 0) + h.remaining;
              lane._relockRemainingWarning = undefined;
            }
          }
        }
      }
      // Cap telegraph slices so the relock deadline holds even after a frame hitch.
      const slice = Math.min(remain, Math.max(0, h.remaining), h.phase === "telegraph" ? 1 / 60 : Infinity);
      h.remaining -= slice; remain -= slice;
      lane.elapsed = (lane.elapsed || 0) + slice;
      if (h.phase === "telegraph") {
        // High-water mark (F8): extending remaining (relock budgets / the
        // impact hold) must never rewind painted telegraph progress.
        const denom = lane.elapsed + h.remaining;
        if (denom > 0) lane._progressHigh = Math.max(lane._progressHigh || 0, clamp(lane.elapsed / denom, 0, 1));
      }

      if (h.phase === "active") {
        if (lane.sub === "bambooPierce") advancePierce(e, lane, slice, options);
        if (!h.hit) {
          // Pierce active hits only on the swept anchor->body segment (F2);
          // every other lane hits on its full warned zones.
          const hitNow = lane.sub === "bambooPierce"
            ? (() => { const sw = sweptPierceZone(lane); return sw ? zoneHit(sw, p) : false; })()
            : lane.zones.some(z => zoneHit(z, p));
          if (hitNow) { pushHit(lane); setCue("bamboo-impact"); }
        }
      }
      if (h.remaining > 1e-9) continue; // phase not done: keep consuming this frame's dt

      if (h.phase === "telegraph") {
        // Impact separation hold (F8): consume the hold from this call's
        // remaining dt and keep counting it as lane-elapsed time, instead
        // of discarding the frame remainder and rewinding paint progress.
        if (!h._impactHold) {
          const delay = impactDelay(options);
          if (delay > 0) { h._impactHold = true; h.remaining = delay; continue; }
        }
        h._impactHold = false;
        recordActive(options);
        h.phase = "active"; h.remaining = lane.active; h.hit = false;
        if (lane.sub === "bambooPierce") {
          lane.travelled = 0;
          const zone0 = lane.zones && lane.zones[0];
          if (zone0) { e.x = zone0.x; e.y = zone0.y; } // re-anchor (F5)
        }
        // Empty gap beats burst nothing: no impact cue without zones (F7).
        if (lane.zones && lane.zones.length) {
          setCue("bamboo-impact");
          const hitNow = lane.sub === "bambooPierce"
            ? (() => { const sw = sweptPierceZone(lane); return sw ? zoneHit(sw, p) : false; })()
            : lane.zones.some(z => zoneHit(z, p));
          if (hitNow) pushHit(lane);
        }
      } else if (h.phase === "active") {
        const spentZones = lane.sub === "bambooPierce"
          ? (() => { const sw = sweptPierceZone(lane); return sw ? [sw] : []; })()
          : lane.zones;
        for (const z of spentZones) h.exploded.push({ ...z, beat: h.index, sub: lane.sub });
        h.phase = "recovery"; h.remaining = lane.recovery;
        if (h.move === "bambooSeal" && h.index === h.lanes.length - 1) h.counterWindow = true;
      } else if (h.index + 1 < h.lanes.length) {
        h.index += 1; h.hit = false; h._impactHold = false;
        const next = h.lanes[h.index];
        next.elapsed = 0; next._relockX = undefined; next._relockElapsed = undefined; next._progressHigh = 0;
        if (next.sub === "bambooShoots") reanchorShoots(e, p, next, options, T);
        h.phase = "telegraph"; h.remaining = next.warning; h.x = next.x; h.y = next.y;
        recordTelegraph(options);
        setCue("bamboo-warning");
      } else {
        const wasSeal = h.move === "bambooSeal";
        e.attackCd = lane.cdAfter ?? 1.45;
        const plannedFinalRecovery = h.finalRecovery;
        delete e.hazard;
        if (wasSeal) {
          // Counter window total is defined as finalRecovery (in-hazard,
          // counterWindow) + this post-hazard window = 2 x finalRecovery
          // (2.80s at tuning defaults), measured by test F10.
          e.bambooCounterT = plannedFinalRecovery ?? TUNING.seal.finalRecovery;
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
    delete e.bambooDemonDraft;
    e.bambooCounterT = 0;
  }

  // Paint-exact render data: both Canvas and HD-2D project these world zones
  // through the shared tilt=.60 foot-point projection. paintR*/paintRx* already
  // match zoneHit() exactly (including playerRadius where the hit test has one),
  // so the diagnostic shape coincides with the hitbox. Prison walls are
  // visual-only bamboo stakes (visualOnly:true, never hit-tested in step()).
  function getRenderZones(h) {
    if (!h || !h.lanes || !h.lanes[h.index]) return [];
    if (h.phase === "recovery") return []; // burst is over: nothing is dangerous
    const lane = h.lanes[h.index];
    const total = h.phase === "telegraph" ? lane.warning : lane.active;
    // Telegraph progress from elapsed/(elapsed+remaining), held at the
    // lane high-water mark (F8): an impact-separation hold or a relock
    // budget extension must never rewind painted progress.
    let progress;
    if (h.phase === "telegraph") {
      const denom = (lane.elapsed || 0) + h.remaining;
      const computed = denom > 0 ? clamp((lane.elapsed || 0) / denom, 0, 1) : 1;
      lane._progressHigh = Math.max(lane._progressHigh || 0, computed);
      progress = clamp(lane._progressHigh, 0, 1);
    } else {
      progress = total > 0 ? clamp(1 - h.remaining / total, 0, 1) : 1;
    }
    const paint = (z, extra) => {
      const rad = z.playerRadius || 0;
      const out = {
        ...z, phase: h.phase, progress, move: h.move, sub: lane.sub, beat: h.index,
        damage: lane.damage, diagnostic: true, tilt: 0.60, ...extra
      };
      if (z.shape === "capsule") {
        // Explicit paint capsule: paint from (x,y) to (endX,endY) with paintR.
        // No paintRx/paintRy: a disc at the start point would truncate it.
        // During active the paint is trimmed to the swept travelled segment
        // (F2) so paint == hit segment at every instant; telegraph paints
        // the full warned capsule.
        out.paintShape = "capsule";
        out.paintR = (z.r || 0) + rad;
        if (h.phase === "active" && lane.sub === "bambooPierce") {
          const sw = sweptPierceZone(lane);
          if (sw) { out.endX = sw.endX; out.endY = sw.endY; }
        }
      } else if (z.round) {
        out.paintShape = "disc";
        out.paintR = (z.rx || 0) + rad;
        out.paintRx = out.paintR;
        out.paintRy = (z.ry || 0) + rad;
      } else {
        out.paintShape = z.visualOnly ? "wallRect" : "rect";
        out.paintRx = (z.rx || 0) + rad;
        out.paintRy = (z.ry || 0) + rad;
      }
      return out;
    };
    const zones = (lane.zones || []).map(z => paint(z, {}));
    const walls = (lane.walls || []).map(z => paint(z, { visualOnly: true }));
    return [...zones, ...walls];
  }

  // Integrator snapshot surface (review F6): the shipped game.js shape()
  // keeps only {x,y,r,rx,ry,angle,inner,round} and would truncate capsule
  // ends / drop wall flags. The integrator MUST feed autoplay snapshots
  // from this function (complete getRenderZones data) for
  // kind==="bambooDemonDraft", never from shape(). Fields are copied, not
  // aliased, so downstream mappers cannot mutate live zones.
  function snapshotZones(h) {
    return getRenderZones(h).map(z => ({ ...z }));
  }

  const api = Object.freeze({
    isBambooDemon, gateEnabled, start, step, reset,
    planMove, moveForCast, getRenderZones, snapshotZones,
    zoneHit, findWalkingExit, clipTravel, intenseAtCast,
    MOVES, TUNING, PRE_HALF, POST_HALF,
    PLAYER_RADIUS, STAGGER_GAP, IMPACT_SEPARATION, RELOCK_MIN_MOVE, RELOCK_MIN_INTERVAL,
    BOSS_BODY_RADIUS
  });

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.BAMBOO_DEMON_DRAFT = api;
  return api;
})(typeof window !== "undefined" ? window : globalThis);
