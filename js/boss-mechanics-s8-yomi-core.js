// Integrated 2026-12-14 from scratch/boss-mechanics-night-20261214/stage-8 candidate (verbatim; DEV gate bossMechanics=1 only).
// S8 黃泉境・言靈之核 Boss mechanic candidate (DEV prototype, not formal art/balance).
// CommonJS + browser global. Mirrors the existing BOSS_AI / LATE_STAGE_COMBAT
// contract: start(enemy, player, options) -> hazard|null,
// step(enemy, player, dt, options) -> {hit, started, finished, deferred},
// enemy.hazard carries phase/t/duration plus world-coordinate `shapes` for a
// diagnostic renderer. Shapes are in feet/world coordinates; the renderer
// applies the single tilt=.60 projection (this module never projects).
(() => {
  "use strict";

  const PLAYER_RADIUS = 18;      // same as BOSS_AI walkingExit
  const ESCAPE_MARGIN = 4;
  const REACTION = 0.14;
  const WALK_SPEED_CAP = 230;    // no-dash walking exit budget, as in boss-ai.js
  const BODY_RADIUS = 20;
  const ATTACK_RANGE = 356;      // same auto-start range as LATE_STAGE_COMBAT.step
  const TRACE_STEP = 8;
  const BAR_HALF_WIDTH = 36;     // fault-line half thickness (trace disc radius)
  const STRIP_R = 34;            // phantom strip radius (trace disc radius)
  const STAGGER_GAP = 0.75;      // mirror LATE_STAGE_COMBAT / snow-temple
  const IMPACT_SEPARATION = 0.35;

  // Candidate move ids (contract names) with display titles preserved from
  // the simplified former-boss representative techniques.
  const MOVES = Object.freeze({
    yinYang:   Object.freeze({ title: "陰陽輪轉" }), // simplified 灰火祭姬 fault-line cross
    crackWorld: Object.freeze({ title: "黃泉裂界" }), // simplified 玄巖墓蛇 sequential bursts
    wordSeal:  Object.freeze({ title: "言靈刻印" }),  // ring seal, safe core
    phantom:   Object.freeze({ title: "百鬼幻影" }),  // 1 real + 2 fake lanes (shape-coded, not colour-only)
    bloodMoon: Object.freeze({ title: "赤月降臨" }),  // existing eclipse ring numbers
    judgment:  Object.freeze({ title: "黃泉審判" }),  // cross -> ring -> seal, long counter window
  });
  const BASE_POOL = Object.freeze(["yinYang", "crackWorld", "wordSeal", "phantom"]);
  const HALF_POOL = Object.freeze(["bloodMoon", "judgment", "yinYang", "phantom", "crackWorld", "wordSeal"]);

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const clamp01 = v => Math.max(0, Math.min(1, v));

  function blockedFnOf(options = {}) {
    if (typeof options.escapeBlocked === "function") return options.escapeBlocked;
    if (typeof options.blocked === "function") return options.blocked;
    return null;
  }
  function isBlocked(fn, x, y, r, fx, fy) { return fn ? !!fn(x, y, r, fx, fy) : false; }

  // Local equivalent of BOSS_AI.walkingExit (same budget/predicate semantics):
  // BFS on an 8-unit grid from the player's feet; returns the first predicate
  // index reachable within the warning (or extended) walking budget, or null.
  function localWalkingExit(p, options, warning, extended, exits) {
    const blocked = blockedFnOf(options);
    const speed = Math.min(WALK_SPEED_CAP, Math.max(0, options.playerWalkSpeed ?? WALK_SPEED_CAP));
    if (!Number.isFinite(speed) || speed <= 0 || !p) return null;
    if (blocked && isBlocked(blocked, p.x, p.y, PLAYER_RADIUS)) return null;
    const step = TRACE_STEP;
    const toSteps = w => Math.max(0, Math.floor((w - REACTION) * speed / step));
    const normal = toSteps(warning), max = toSteps(extended);
    const points = [{ col: 0, row: 0, x: p.x, y: p.y, steps: 0 }];
    const seen = new Set(["0,0"]);
    let alternate = null;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let i = 0; i < points.length; i++) {
      const from = points[i];
      const index = exits.findIndex(pred => pred(from));
      if (index >= 0 && (index === 0 || !alternate)) {
        const result = { index, x: from.x, y: from.y, distance: from.steps * step, warning: from.steps <= normal ? warning : extended };
        if (index === 0) return result;
        alternate = result;
      }
      if (from.steps >= max) continue;
      for (const [dc, dr] of dirs) {
        const key = (from.col + dc) + "," + (from.row + dr);
        if (seen.has(key)) continue;
        const x = p.x + (from.col + dc) * step, y = p.y + (from.row + dr) * step;
        if (blocked && isBlocked(blocked, x, y, PLAYER_RADIUS, from.x, from.y)) continue;
        seen.add(key);
        points.push({ col: from.col + dc, row: from.row + dr, x, y, steps: from.steps + 1 });
      }
    }
    return alternate;
  }

  function walkingExit(p, options, warning, extended, exits) {
    const root = typeof window !== "undefined" ? window : globalThis;
    const blocked = blockedFnOf(options);
    // Prefer the shipped oracle when loaded and a real terrain test exists;
    // otherwise the local equivalent keeps this draft usable standalone.
    if (blocked && root.BOSS_AI && typeof root.BOSS_AI.walkingExit === "function") {
      return root.BOSS_AI.walkingExit(p, { ...options, escapeBlocked: blocked }, warning, extended, exits);
    }
    return localWalkingExit(p, options, warning, extended, exits);
  }

  function shapeContains(shape, point, expand = 0) {
    if (shape.type === "circle") return dist(shape, point) <= shape.r + expand;
    if (shape.type === "ring") {
      const d = dist(shape, point);
      return d <= shape.rOuter + expand && d >= Math.max(0, shape.rInner - expand);
    }
    if (shape.type === "bar") {
      const c = Math.cos(shape.angle), s = Math.sin(shape.angle);
      const dx = point.x - shape.x, dy = point.y - shape.y;
      const along = dx * c + dy * s, across = -dx * s + dy * c;
      return along >= -shape.halfLengthNeg - expand && along <= shape.halfLengthPos + expand &&
        Math.abs(across) <= shape.halfWidth + expand;
    }
    if (shape.type === "strip") {
      const ex = shape.endX - shape.x, ey = shape.endY - shape.y;
      const len2 = ex * ex + ey * ey;
      const t = len2 ? clamp01(((point.x - shape.x) * ex + (point.y - shape.y) * ey) / len2) : 0;
      return Math.hypot(point.x - (shape.x + ex * t), point.y - (shape.y + ey * t)) <= shape.r + expand;
    }
    return false;
  }

  const safePredicate = shapes => q =>
    !shapes.some(s => s.damage > 0 && shapeContains(s, q, PLAYER_RADIUS + ESCAPE_MARGIN));

  // Trace a ray in 8-unit steps; returns reachable length before terrain blocks.
  function traceLength(x, y, angle, maxLen, fn, radius) {
    if (!fn || maxLen <= 0) return Math.max(0, maxLen);
    const c = Math.cos(angle), s = Math.sin(angle);
    let len = 0;
    for (let d = TRACE_STEP; ; d += TRACE_STEP) {
      const t = Math.min(d, maxLen);
      if (isBlocked(fn, x + c * t, y + s * t, radius, x + c * len, y + s * len)) break;
      len = t;
      if (t >= maxLen) break;
    }
    return len;
  }

  function crossBars(ctx) {
    const { p, angle, blocked } = ctx;
    const bar = a => ({
      type: "bar", x: p.x, y: p.y, angle: a,
      halfLengthPos: traceLength(p.x, p.y, a, 215, blocked, BAR_HALF_WIDTH),
      halfLengthNeg: traceLength(p.x, p.y, a + Math.PI, 215, blocked, BAR_HALF_WIDTH),
      halfWidth: BAR_HALF_WIDTH, damage: 17, move: "cross",
    });
    return [bar(angle), bar(angle + Math.PI / 2)];
  }

  function moonRingCandidate(ctx, p) {
    const { e, blocked } = ctx;
    const toBoss = Math.atan2(e.y - p.y, e.x - p.x);
    for (const turn of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
      const a = toBoss + turn;
      const cx = p.x + 72 * Math.cos(a), cy = p.y + 72 * Math.sin(a);
      if (blocked && isBlocked(blocked, cx, cy, PLAYER_RADIUS)) continue;
      const shapes = [{ type: "ring", x: cx, y: cy, rOuter: 154, rInner: 71, damage: 18, move: "bloodMoon" }];
      const exit = walkingExit(p, ctx.options, 1.34, 1.58, [safePredicate(shapes)]);
      if (exit) return { shapes, warning: exit.warning };
    }
    return null;
  }

  // Beat builders. A beat: {id, shapes, warning, active, recovery, relockKind?}
  const BUILDERS = {
    yinYang(ctx) {
      return [{ id: "cross", shapes: crossBars(ctx), warning: 1.14, active: 0.32, recovery: 1.35 }];
    },
    crackWorld(ctx) {
      const { p, angle, blocked } = ctx;
      const ux = Math.cos(angle), uy = Math.sin(angle);
      // Skip any beat whose centre is inside terrain: circles cannot be
      // clipped like bars/strips, so a walled centre is not previewed at all.
      return [0, 1, 2].map(i => ({
        id: "crack" + i,
        shapes: [{ type: "circle", x: p.x + ux * 86 * i, y: p.y + uy * 86 * i, r: [82, 80, 78][i], damage: i === 2 ? 16 : 15, move: "crackWorld" }],
        warning: i === 0 ? 0.96 : 0.68, active: 0.32, recovery: i === 2 ? 1.35 : 0.22,
      })).filter(b => !(blocked && isBlocked(blocked, b.shapes[0].x, b.shapes[0].y, BODY_RADIUS)));
    },
    wordSeal(ctx) {
      const { p } = ctx;
      return [{ id: "seal", shapes: [{ type: "ring", x: p.x, y: p.y, rOuter: 120, rInner: 40, damage: 17, move: "wordSeal" }], warning: 1.12, active: 0.32, recovery: 1.35 }];
    },
    phantom(ctx) {
      const { foot, p, angle, blocked } = ctx;
      const shapes = [];
      [-0.7, 0, 0.7].forEach((off, i) => {
        const a = angle + off;
        const ox = foot.x + 170 * Math.cos(a), oy = foot.y + 170 * Math.sin(a);
        if (blocked && isBlocked(blocked, ox, oy, BODY_RADIUS)) return;
        const real = i === 1;
        shapes.push({ type: "circle", x: ox, y: oy, r: 42, damage: real ? 16 : 0, fake: !real, trueCore: real, visual: real ? "real" : "decoy", move: "phantom" });
        const toward = Math.atan2(p.y - oy, p.x - ox);
        const len = traceLength(ox, oy, toward, Math.hypot(p.x - ox, p.y - oy), blocked, STRIP_R);
        shapes.push({
          type: "strip", x: ox, y: oy, endX: ox + len * Math.cos(toward), endY: oy + len * Math.sin(toward),
          angle: toward, r: STRIP_R, damage: real ? 16 : 0, fake: !real, trueCore: real, visual: real ? "real" : "decoy", move: "phantom",
        });
      });
      if (!shapes.some(s => s.trueCore && s.damage > 0)) return null;
      return [{ id: "phantom", shapes, warning: 0.98, active: 0.45, recovery: 1.35 }];
    },
    bloodMoon(ctx) {
      const cand = moonRingCandidate(ctx, ctx.p);
      if (!cand) return null;
      return [{ id: "moon", shapes: cand.shapes, warning: cand.warning, active: 0.32, recovery: 1.35, exitChecked: true }];
    },
    judgment(ctx) {
      return [
        { id: "judge-cross", shapes: crossBars(ctx), warning: 1.14, active: 0.32, recovery: 0.30 },
        { id: "judge-moon", shapes: [], warning: 1.20, active: 0.32, recovery: 0.30, relockKind: "moonRing" },
        { id: "judge-seal", shapes: [], warning: 1.00, active: 0.32, recovery: 2.20, relockKind: "sealCircle", counterWindow: true },
      ];
    },
  };

  function relockBeat(ctx, beat) {
    if (beat.relockKind === "moonRing") {
      const cand = moonRingCandidate(ctx, ctx.p);
      if (!cand) return false;
      // Candidate already ran its walking-exit BFS at this player position;
      // its warning is final (no second BFS, no +0.25 extension past 1.58).
      beat.shapes = cand.shapes; beat.warning = cand.warning; beat.exitChecked = true; return true;
    }
    if (beat.relockKind === "sealCircle") {
      beat.shapes = [{ type: "circle", x: ctx.p.x, y: ctx.p.y, r: 96, damage: 18, move: "judgment" }];
      beat.exitChecked = false;
      return true;
    }
    return true;
  }

  function supports(enemy, options = {}) {
    if (!enemy) return false;
    const stage = enemy.stageId || options.stageId;
    if (stage !== "yomi") return false;
    if (enemy.type !== undefined && enemy.type !== "boss") return false;
    if (!(enemy.final === true || enemy.bossIndex === 3)) return false;
    // Shipped yomi final boss id is "yomi-word-soul-core" (late-stage-art
    // roster); "language-core" was the candidate fixture id. Accept both.
    if (enemy.trialBoss?.id && enemy.trialBoss.id !== "language-core" && enemy.trialBoss.id !== "yomi-word-soul-core") return false;
    if (enemy.isClone || enemy.clone || enemy.isSummon || enemy.summon) return false;
    return true;
  }
  // DEV candidate gate: integrator maps ?bossMechanics=1 to bossMechanics:true.
  // Gate off => supports() still true but routing falls through to the
  // unchanged LATE_STAGE_COMBAT eclipse path (independent safe route).
  function isCandidate(enemy, options = {}) {
    return supports(enemy, options) &&
      (options.bossMechanics === true || options.bossMechanics === 1 || options.yomiCore === true);
  }

  function halfCheck(e) {
    const max = Number(e.max) || 0;
    if (max > 0 && (e.hp || 0) <= max * 0.5 && !e._yomiHalfShifted) {
      e._yomiHalfShifted = true;      // latched once, never reset by healing
      e._yomiHalfPending = true;
    }
  }

  function makeCtx(e, p, options) {
    const footOffsetY = Math.max(0, Number(options.bossVisualFootOffsetY) || 0);
    const foot = { x: e.x, y: e.y + footOffsetY };
    return {
      e, p, options, foot,
      angle: Math.atan2(p.y - foot.y, p.x - foot.x),
      blocked: blockedFnOf(options),
    };
  }

  function frozen(options, e) {
    return !!options.paused || !!options.frozen || !!e.shield ||
      (e.revealT || 0) > 0 || (e.freezeT || 0) > 0;
  }

  // Cross-boss cast stagger, mirroring LATE_STAGE_COMBAT / snow-temple:
  // record telegraphs, hold a new cast inside STAGGER_GAP (checked in step),
  // and delay a telegraph->active transition inside IMPACT_SEPARATION.
  // No stagger/now supplied (unit tests without a run clock) => no-op.
  function recordTelegraph(options) {
    const st = options?.stagger, now = options?.now;
    if (st && Number.isFinite(now)) st.lastTelegraphAt = now;
  }
  function impactDelayRemaining(options) {
    const st = options?.stagger, now = options?.now;
    if (!st || !Number.isFinite(now)) return 0;
    const sinceActive = now - (st.lastActiveAt ?? -99);
    return sinceActive < IMPACT_SEPARATION ? Math.max(0.01, IMPACT_SEPARATION - sinceActive) : 0;
  }
  function recordActualActive(options) {
    const st = options?.stagger, now = options?.now;
    if (st && Number.isFinite(now)) st.lastActiveAt = now;
  }

  function start(enemy, player, options = {}) {
    if (!enemy || !player || enemy.hazard || (enemy.hp || 0) <= 0 || enemy.dying || enemy.done) return null;
    if (!isCandidate(enemy, options)) return null;   // self-guard: gate off / not final language-core
    if (frozen(options, enemy)) return null;
    halfCheck(enemy);
    // Peek only: _yomiHalfPending (cast reset + reward window) is consumed
    // after shapes and the walking exit succeed, so a failed first cast
    // after crossing half does not permanently eat the halfShift reward.
    const pendingShift = !!enemy._yomiHalfPending;
    const cast = pendingShift ? 0 : (enemy._yomiCoreCast || 0);
    const pool = enemy._yomiHalfShifted ? HALF_POOL : BASE_POOL;
    // DEV Boss Lab forcing: the lab lists every candidate move, including the
    // half-HP pool. A forced move wins unless this cast is the one-time half
    // shift (which must stay the half opening move).
    const forced = !pendingShift && typeof options.yomiMove === "string" && Object.hasOwn(MOVES, options.yomiMove)
      ? options.yomiMove : null;
    const move = forced || pool[cast % pool.length];
    const ctx = makeCtx(enemy, player, options);
    const beats = BUILDERS[move](ctx);
    if (!beats || !beats.length) return null;   // safe-skip: no legal shapes (pending not consumed)
    const first = beats[0];
    if (first.relockKind) { if (!relockBeat(ctx, first)) return null; }
    if (!first.exitChecked) {
      const exit = walkingExit(player, options, first.warning, first.warning + 0.25, [safePredicate(first.shapes)]);
      if (!exit) return null;                      // safe-skip: no walking exit (cast counter / pending not advanced)
      first.warning = exit.warning;
    }
    const halfShift = pendingShift;
    if (pendingShift) enemy._yomiHalfPending = false;
    if (halfShift) beats[beats.length - 1].recovery += 0.30;
    beats.forEach(b => { b.hitDone = false; });
    enemy._yomiCoreCast = cast + 1;
    recordTelegraph(options);
    const hazard = {
      kind: "yomiCore", move, title: MOVES[move].title, halfShift,
      x: enemy.x, y: enemy.y, angle: ctx.angle, footOffsetY: ctx.foot.y - enemy.y,
      phase: "telegraph", t: 0, duration: first.warning,
      beats, index: 0, beat: first, shapes: first.shapes,
      hit: false, counterWindow: false, endCd: 1.45, tilt: 0.60,
    };
    enemy.hazard = hazard;
    enemy.slamT = hazard.duration;
    enemy.slamRecoverT = 0;
    return hazard;
  }

  function findNextBeat(e, p, options, hazard, fromIndex) {
    const ctx = makeCtx(e, p, options);
    for (let i = fromIndex; i < hazard.beats.length; i++) {
      const beat = hazard.beats[i];
      if (beat.relockKind && !relockBeat(ctx, beat)) continue;  // safe-skip this beat
      if (!beat.exitChecked) {
        const exit = walkingExit(p, options, beat.warning, beat.warning + 0.25, [safePredicate(beat.shapes)]);
        if (!exit) continue;                                    // safe-skip this beat
        beat.warning = exit.warning;
      }
      beat.hitDone = false;
      return i;
    }
    return -1;
  }

  function step(enemy, player, dt, options = {}) {
    const result = { hit: null, started: false, finished: false, deferred: false };
    if (!enemy) return result;
    const existing = enemy.hazard;
    // Self-guards: never touch a foreign/malformed hazard, never auto-start
    // or advance when the DEV gate is off or this is not the final core.
    if (existing && existing.kind !== "yomiCore") return result;
    if (existing && (!existing.beat || !Array.isArray(existing.beats) || !Array.isArray(existing.shapes))) return result;
    if ((enemy.hp || 0) <= 0 || enemy.dying || enemy.done) {
      if (existing) { delete enemy.hazard; enemy.slamT = 0; enemy.slamRecoverT = 0; }
      return { ...result, cleared: true };
    }
    if (!isCandidate(enemy, options)) return result;
    halfCheck(enemy);
    if (frozen(options, enemy) || !(dt > 0) || !Number.isFinite(dt) || !player) return result;

    if (!enemy.hazard) {
      enemy.attackCd = Math.max(0, (enemy.attackCd || 0) - dt);
      if (enemy.attackCd > 0) return result;
      if (dist(enemy, player) > ATTACK_RANGE) return result;
      // Start stagger (mirror LATE_STAGE_COMBAT.step): hold inside STAGGER_GAP.
      const st = options.stagger, now = options.now;
      if (st && Number.isFinite(now)) {
        const sinceTel = now - (st.lastTelegraphAt ?? -99);
        if (sinceTel < STAGGER_GAP) {
          enemy.attackCd = Math.min(0.42, Math.max(0.15, STAGGER_GAP - sinceTel));
          return { ...result, deferred: true };
        }
      }
      const created = start(enemy, player, options);
      if (!created) { enemy.attackCd = 0.55; return { ...result, deferred: true }; }
      return { ...result, started: true };
    }

    const hazard = enemy.hazard;
    const beat = hazard.beat;
    hazard.t += dt;

    if (hazard.phase === "telegraph") {
      enemy.slamT = Math.max(0, hazard.duration - hazard.t);
      enemy.slamRecoverT = 0;
      if (hazard.t >= hazard.duration) {
        // Impact separation (mirror LATE): hold the telegraph open until the
        // shared clock is IMPACT_SEPARATION past the last recorded active.
        const delay = impactDelayRemaining(options);
        if (delay > 0) {
          hazard.t = Math.max(0, hazard.duration - delay);
          enemy.slamT = delay;
          return result;
        }
        recordActualActive(options);
        hazard.phase = "active"; hazard.t = 0; hazard.duration = beat.active;
      }
      return result;
    }

    if (hazard.phase === "active") {
      enemy.slamT = 0; enemy.slamRecoverT = 0;
      if (!beat.hitDone) {
        const shape = hazard.shapes.find(s => s.damage > 0 && shapeContains(s, player, 0));
        if (shape) {
          beat.hitDone = true; hazard.hit = true;
          result.hit = { damage: shape.damage, kind: hazard.move, x: shape.x, y: shape.y };
        }
      }
      if (hazard.t >= hazard.duration) {
        hazard.phase = "recovery"; hazard.t = 0; hazard.duration = beat.recovery;
        const isLast = hazard.index === hazard.beats.length - 1;
        hazard.counterWindow = !!(isLast && beat.counterWindow);
        enemy.slamRecoverT = hazard.duration;
      }
      return result;
    }

    // recovery
    enemy.slamRecoverT = Math.max(0, hazard.duration - hazard.t);
    if (hazard.t < hazard.duration) return result;
    const nextIndex = findNextBeat(enemy, player, options, hazard, hazard.index + 1);
    if (nextIndex >= 0) {
      hazard.index = nextIndex;
      hazard.beat = hazard.beats[nextIndex];
      hazard.shapes = hazard.beat.shapes;
      hazard.phase = "telegraph"; hazard.t = 0; hazard.duration = hazard.beat.warning;
      hazard.hit = false; hazard.counterWindow = false;
      recordTelegraph(options);
      enemy.slamT = hazard.duration; enemy.slamRecoverT = 0;
      return result;
    }
    delete enemy.hazard;
    enemy.attackCd = hazard.endCd || 1.45;
    enemy.slamT = 0; enemy.slamRecoverT = 0;
    return { ...result, finished: true };
  }

  const api = Object.freeze({
    supports, isCandidate, start, step,
    MOVES, BASE_POOL, HALF_POOL,
    STAGGER_GAP, IMPACT_SEPARATION,
    PLAYER_RADIUS, ESCAPE_MARGIN, ATTACK_RANGE,
    shapeContains, safePredicate, localWalkingExit, walkingExit,
  });

  const root = typeof window !== "undefined" ? window : globalThis;
  root.YOMI_CORE_COMBAT = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  return api;
})();
