// Integrated 2026-12-14 from scratch/boss-mechanics-night-20261214/stage-7 candidate (verbatim; DEV gate bossMechanics=1 only).
// S7 幽世渡口・渡船使（尾王）Boss Mechanics 候選原型。
// DEV gate: integrator maps ?bossMechanics=1 -> options.bossMechanics===true.
// Normal entry unchanged: enabled() is false unless the gate is explicitly on,
// and supports() only matches the unsealed official final boss. When this
// module does not start a cast, the host falls through to LATE_STAGE_COMBAT
// (existing oar-sweep / spirit-tide), which is left untouched by this draft.
//
// Shared world judgement (Canvas + HD-2D): every shape below is in world
// coordinates around the boss footpoint. The renderer projects world -> screen
// once (tilt=.60 handled by the host renderer); collision uses the same shape
// list. Warning shape == hit shape: a player disk (radius 18) touches a shape
// when its center is within shape extent + 18. Exit locking requires a center
// at least extent + 22 away, reachable on foot (no dash) via BOSS_AI.walkingExit.
//
// Retention of approved mechanisms:
// - ferrySweep reuses the existing oar-sweep lane (194x46, warning 1.12, dmg 18).
// - ferryRise reuses the existing v2 two-bank spirit-tide ford (rx202, ry52).
// - Pursuit / normal attacks / charge / recovery / death states stay with the
//   host (BOSS_AI footwork and game loop); this module only owns its casts.
// - Half-HP transition fires once (e.ferryHalf); it never resets, even if a
//   test heals the boss back above half.
(() => {
  const root = typeof window !== "undefined" ? window : globalThis;
  if (!root.BOSS_AI && typeof module !== "undefined" && module.exports) {
    try { root.BOSS_AI = require("./boss-ai.js"); } catch (e) { /* host provides BOSS_AI in browser */ }
  }

  const PLAYER_RADIUS = 18;
  const EXIT_PAD = PLAYER_RADIUS + 4; // existing candidateRadius + exitMargin convention
  const moves = Object.freeze({
    ferrySweep: "冥河橫掃",
    ferryGuide: "幽魂引渡",
    ferryRise: "冥河漲潮",
    ferryLantern: "魂燈指引",
    ferryPull: "黃泉牽引",
    ferryCrossing: "百魂渡河"
  });
  const order = Object.keys(moves);

  // Candidate-tunable numbers. Damages/lane sizes mirror current late-stage
  // values where a mechanic retains an approved lane; formal HP is untouched.
  const stats = Object.freeze({
    ferrySweep:    { range: 400, warning: 1.12, extended: 1.36, active: .32, damage: 18, recovery: 1.35, attackCd: 1.45 },
    ferryGuide:    { range: 430, warning: .85,  extended: 1.10, active: .30, damage: 16, recovery: 1.25, attackCd: 1.20 },
    ferryRise:     { range: 470, warning: 1.16, extended: 1.42, active: .36, damage: 16, recovery: 1.40, attackCd: 1.45 },
    ferryLantern:  { range: 480, warning: 1.05, extended: 1.32, active: .34, damage: 16, recovery: 1.30, attackCd: 1.35 },
    ferryPull:     { range: 350, warning: 1.15, extended: 1.45, active: .30, damage: 15, recovery: 1.50, attackCd: 1.35, pullSpeed: 55, pullUntil: .65, pullMax: 40, r: 130 },
    ferryCrossing: { range: 480, warning: .95,  extended: 1.22, active: .30, damage: 15, recovery: 1.45, attackCd: 1.40 }
  });

  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const finitePt = p => !!p && Number.isFinite(p.x) && Number.isFinite(p.y);
  const supports = e => !!e && e.type === "boss" && e.stageId === "spirit-ferry" &&
    e.officialWaveBoss === true && e.bossIndex === 3 && e.final === true &&
    !e.dying && !e.clone && !e.isClone && !e.summon && !e.isSummon;
  const enabled = (e, options) => !!options && options.bossMechanics === true &&
    options.stageId === "spirit-ferry" && supports(e);
  const originOf = (e, options) => ({ x: e.x, y: e.y + (options.bossVisualFootOffsetY || 0) });

  // One shared cover test for preview, hit and exit predicates.
  function covers(shape, p, pad = 0) {
    if (shape.type === "circle") return distance(p, shape) <= shape.r + pad;
    const dx = Math.max(0, Math.abs(p.x - shape.x) - shape.rx);
    const dy = Math.max(0, Math.abs(p.y - shape.y) - shape.ry);
    return Math.hypot(dx, dy) <= pad;
  }
  const harmful = shapes => shapes.filter(s => !s.safe);
  const hitsPlayer = (shapes, p) =>
    !!p && harmful(shapes).some(s => covers(s, p, PLAYER_RADIUS));

  function segmentBlocked(from, to, blocked, radius) {
    if (typeof blocked !== "function") return false;
    const steps = Math.max(1, Math.ceil(distance(from, to) / 8));
    let prior = from;
    for (let i = 1; i <= steps; i++) {
      const x = from.x + (to.x - from.x) * i / steps;
      const y = from.y + (to.y - from.y) * i / steps;
      if (blocked(x, y, radius, prior.x, prior.y)) return true;
      prior = { x, y };
    }
    return false;
  }

  // Returns true only on the single step/constant where half-HP first becomes
  // true. The flag is sticky: healing above half never re-arms the transition.
  // Beat counts snapshot e.ferryHalf at cast start (buildBeats): crossing
  // half-HP mid-cast upgrades the NEXT cast, never the cast in flight — the
  // same cast-start convention as LATE_STAGE_COMBAT. When start() itself is
  // the crossing step, the transition is parked on e._ferryHalfPending and
  // reported by the next step() call instead of being silently consumed.
  function syncHalf(e) {
    if (e.ferryHalf) return false;
    const max = Number(e.max) || 0;
    if (max > 0 && Number.isFinite(e.hp) && e.hp <= max * .5) {
      e.ferryHalf = true;
      return true;
    }
    return false;
  }

  // Lock one beat: verify a walking exit (no dash) outside every harmful
  // shape. Extra exits (ford strip, next lantern) are preferred in order,
  // matching BOSS_AI.walkingExit index semantics. No exit -> beat skipped.
  // EVERY preferred exit is ANDed with "outside all harmful shapes + EXIT_PAD"
  // (the late-stage lockRoundBeat convention): a preferred predicate alone
  // must never be able to return a point the drawn hitbox covers.
  function lockShapes(h, p, options, shapes, spec = {}) {
    const st = stats[h.kind];
    const AI = root.BOSS_AI;
    if (!AI || typeof AI.walkingExit !== "function") return false;
    const outsideHarmful = q => !harmful(shapes).some(s => covers(s, q, EXIT_PAD));
    const exits = [...(spec.exits || []).map(fn => q => !!fn(q) && outsideHarmful(q)),
      outsideHarmful];
    const from = spec.from || p;
    const exit = AI.walkingExit(from, options, spec.warning ?? st.warning,
      spec.extended ?? st.extended, exits);
    if (!exit) return false;
    h.shapes = shapes;
    h.escapePoint = exit;
    h.phase = "telegraph";
    h.t = 0;
    h.duration = exit.warning;
    h.hit = false;
    if (spec.damage) h.damage = spec.damage;
    return true;
  }

  const circle = (x, y, r, extra = {}) => ({ type: "circle", x, y, r, ...extra });
  const rect = (x, y, rx, ry, extra = {}) => ({ type: "rect", x, y, rx, ry, ...extra });
  const lerpPt = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

  function buildBeats(kind, e, p, options, o, h) {
    const half = !!e.ferryHalf;
    if (kind === "ferrySweep") {
      const flip = e.ferrySweepFlip || 0;
      const vertical = flip % 2 === 1;
      const beats = [(h, opts) => {
        if (segmentBlocked(o, p, opts.escapeBlocked, 4)) return false;
        const s = vertical ? rect(p.x, p.y, 46, 194, { label: "oar-sweep-v" })
          : rect(p.x, p.y, 194, 46, { label: "oar-sweep-h" });
        return lockShapes(h, p, opts, [s]);
      }];
      if (half) beats.push((h, opts) => {
        // Half-HP second sweep is perpendicular and relocks at its own beat.
        const s = vertical ? rect(p.x, p.y, 194, 46, { label: "oar-sweep-h2" })
          : rect(p.x, p.y, 46, 194, { label: "oar-sweep-v2" });
        return lockShapes(h, p, opts, [s], { warning: 1.02, extended: 1.28 });
      });
      return beats;
    }
    if (kind === "ferryGuide") {
      // Soul orbs process from the boss toward a per-beat relock snapshot.
      // Each beat re-aims at the player's position when that beat's warning
      // starts, then stays fixed (warning == hitbox, no tracking mid-cast).
      const fracs = [.45, .72, 1];
      return fracs.map((f, i) => (h, opts) => {
        const c = lerpPt(o, p, f);
        const r = i === fracs.length - 1 ? 62 : 52;
        return lockShapes(h, p, opts, [circle(c.x, c.y, r, { label: "soul-orb" })],
          { warning: .85 + i * .04, extended: 1.14 });
      });
    }
    if (kind === "ferryRise") {
      // Retained v2 mechanic: two banks leave one ford; player may also
      // retreat to either shore beyond the banks (never sealed).
      const side = ((e.ferryRiseFlip || 0) % 2) ? -1 : 1;
      const px = p.x, py = p.y;
      const gaps = half ? [py + side * 64, py - side * 64] : [py + side * 64];
      return gaps.map(gapY => (h, opts) => {
        const shapes = [-1, 1].map(sign => rect(px, gapY + sign * 100, 202, 52, { label: "tide-bank" }));
        shapes.push(rect(px, gapY, 202, 26, { safe: true, next: true, label: "ford", glyph: "汀" }));
        return lockShapes(h, p, opts, shapes, {
          exits: [q => Math.abs(q.x - px) <= 200 && Math.abs(q.y - gapY) <= 24]
        });
      });
    }
    if (kind === "ferryLantern") {
      // Fixed two-gap layout from cast snapshot. Only the CURRENT beat's
      // lantern is a shape (safe:true) of that beat; the future lantern lives
      // exclusively in h.preview (rendered as a non-safe preview, never a
      // safe shape) so pre-standing on the next lantern during this beat
      // hits exactly what the drawn bands say. Bands sit 92px from the gap
      // line with ry40, so the lantern core (r-6) clears band + player disk
      // + EXIT_PAD. Either shore beyond the bands stays safe.
      const px = p.x, py = p.y;
      const lanterns = [
        circle(px, py, 34, { safe: true, current: true, label: "soul-lantern", glyph: "燈" }),
        // 180px Manhattan from lantern 1: inside even the 160u/s extended
        // walking budget, so the previewed next lantern is genuinely
        // reachable on foot (the shore remains the fallback regardless).
        circle(px - 90, py + 90, 34, { safe: true, next: true, label: "soul-lantern-next", glyph: "燈" })
      ];
      if (h) {
        h._lanterns = lanterns.map(s => ({ ...s }));
        // Preview copies are explicitly non-safe: they annotate where a
        // future lantern will stand, they never describe this beat's hitbox.
        h.preview = lanterns.slice(1).map(s => ({ ...s, safe: false }));
      }
      const beat = (gapY, target) => (h, opts) => {
        const shapes = [
          rect(px, gapY - 92, 220, 40, { label: "tide-band" }),
          rect(px, gapY + 92, 220, 40, { label: "tide-band" }),
          { ...target }
        ];
        return lockShapes(h, p, opts, shapes, {
          exits: [q => distance(q, target) <= target.r - 6]
        });
      };
      return [beat(py, lanterns[0]), beat(py + 90, lanterns[1])];
    }
    if (kind === "ferryPull") {
      return [(h, opts) => {
        if (segmentBlocked(o, p, opts.escapeBlocked, 4)) return false;
        const st = stats.ferryPull;
        const d = distance(o, p) || 1;
        const ux = (o.x - p.x) / d, uy = (o.y - p.y) / d;
        // Worst case: the player drifts the full pull toward the boss before
        // the release warning. Walk the drift segment in 8px samples and
        // keep the last unblocked point as the verification origin — never
        // reset to the start (that would overstate the escape budget by up
        // to the whole pull distance when a wall truncates the drift).
        let worst = { x: p.x + ux * st.pullSpeed * st.pullUntil, y: p.y + uy * st.pullSpeed * st.pullUntil };
        if (typeof opts.escapeBlocked === "function") {
          worst = { x: p.x, y: p.y };
          let prior = { x: p.x, y: p.y };
          const samples = Math.max(1, Math.ceil(st.pullSpeed * st.pullUntil / 8));
          for (let i = 1; i <= samples; i++) {
            const t = i / samples;
            const sx = p.x + ux * st.pullSpeed * st.pullUntil * t;
            const sy = p.y + uy * st.pullSpeed * st.pullUntil * t;
            if (opts.escapeBlocked(sx, sy, PLAYER_RADIUS, prior.x, prior.y)) break;
            worst = { x: sx, y: sy };
            prior = worst;
          }
        }
        h.pull = { x: o.x, y: o.y, speed: st.pullSpeed, until: st.pullUntil,
          max: st.pullMax, applied: 0, clock: 0, worst };
        const shape = circle(o.x, o.y, st.r, { label: "yomi-grip" });
        return lockShapes(h, p, opts, [shape], { from: worst });
      }];
    }
    // ferryCrossing: a procession row crosses the river each beat with one
    // gap lantern. Successive gaps stay within one extended walking budget
    // of each other (Manhattan <= 150px/action at walk speed 230, <= the
    // 1.22s extended window and even the 160u/s mud pace), so the previewed
    // sequence is actually followable on foot. h.preview holds only future
    // gaps (non-safe copies); the current gap is the safe shape in h.shapes.
    const beatsN = half ? 5 : 3;
    const gapOffsets = [0, -90, 0, 90, 0];
    const rowOffsets = [0, 30, -30, 30, -30];
    const px = p.x, py = p.y;
    const layouts = Array.from({ length: beatsN }, (_, i) => {
      const gapX = px + gapOffsets[i % gapOffsets.length];
      const rowY = py + rowOffsets[i % rowOffsets.length];
      const souls = [-220, -110, 0, 110, 220]
        .filter(off => Math.abs((px + off) - gapX) >= 80)
        .map(off => circle(px + off, rowY, 36, { label: "crossing-soul" }));
      const lantern = circle(gapX, rowY, 34, { safe: true, next: true, label: "crossing-gap", glyph: "燈" });
      return { souls, lantern, rowY, gapX };
    });
    if (h) {
      h._lanterns = layouts.map(l => ({ ...l.lantern }));
      h.preview = layouts.slice(1).map(l => ({ ...l.lantern, safe: false }));
    }
    return layouts.map(layout => (h, opts) => {
      const shapes = [...layout.souls.map(s => ({ ...s })), { ...layout.lantern }];
      return lockShapes(h, p, opts, shapes, {
        exits: [q => distance(q, layout.lantern) <= layout.lantern.r - 6]
      });
    });
  }

  // Host stagger convention (late-stage recordTelegraph/recordActualActive):
  // when the host supplies options.stagger + options.now, stamp the clocks
  // other casts measure their gaps against. No-op without both fields.
  function recordStagger(options, key) {
    const st = options && options.stagger, now = options && options.now;
    if (st && Number.isFinite(now)) st[key] = now;
  }

  function start(e, p, options = {}) {
    if (!enabled(e, options) || !finitePt(p) || e.hp <= 0 || e.shield || e.hazard ||
        options.paused || options.reading || options.frozen ||
        options.playerForcedMove || typeof options.escapeBlocked !== "function") return false;
    // A half-HP crossing detected on this direct start path would otherwise
    // be consumed silently: park it so the next step() reports it once.
    if (syncHalf(e)) e._ferryHalfPending = true;
    const o = originOf(e, options);
    const forced = Object.hasOwn(moves, options.ferryMove);
    const turn = e.ferryTurn || 0;
    const kind = forced ? options.ferryMove : order[turn % order.length];
    if (distance(o, p) > stats[kind].range) return false;
    const angle = Math.atan2(p.y - o.y, p.x - o.x);
    const h = { x: o.x, y: o.y, angle, kind, ferry: true, beat: 0, t: 0,
      phase: "telegraph", duration: stats[kind].warning, hit: false,
      damage: stats[kind].damage, shapes: [], preview: [] };
    const beats = buildBeats(kind, e, p, options, o, h);
    h._beats = beats;
    if (!beats[0](h, options)) {
      // No legal walking exit (or worst-case pull exit): skip the whole cast,
      // brief cooldown, turn not advanced so no move is silently eaten.
      e.attackCd = .75;
      return false;
    }
    if (!forced) {
      e.ferryTurn = turn + 1;
      if (kind === "ferrySweep") e.ferrySweepFlip = (e.ferrySweepFlip || 0) + 1;
      if (kind === "ferryRise") e.ferryRiseFlip = (e.ferryRiseFlip || 0) + 1;
    }
    e.hazard = h;
    e.faceAng = angle;
    e.slamT = h.duration;
    recordStagger(options, "lastTelegraphAt");
    return true;
  }

  function clear(e) {
    if (!e) return;
    delete e.hazard;
    e.slamT = 0;
    e.slamRecoverT = 0;
  }

  function tryBeat(h, e, p, options) {
    // Advance to the next beat; beats without a legal exit are skipped.
    // h.preview always mirrors the not-yet-played lantern gaps after the
    // beat that actually locked, so a skipped beat drops out of the preview
    // instead of pointing at a gap that will never open.
    for (let i = h.beat + 1; i < h._beats.length; i++) {
      if (h._beats[i](h, options)) {
        h.beat = i;
        e.slamT = h.duration;
        e.slamRecoverT = 0;
        if (Array.isArray(h._lanterns)) {
          h.preview = h._lanterns.slice(i + 1).map(s => ({ ...s, safe: false }));
        }
        recordStagger(options, "lastTelegraphAt");
        return true;
      }
    }
    h.preview = [];
    return false;
  }

  function step(e, p, dt, options = {}) {
    const result = { hit: null, started: false, finished: false, warning: false,
      impact: false, pull: null, halfTriggered: false, skipped: false };
    if (!e) return result;
    if (e.hp <= 0 || e.dying || e.shield || e.done) { clear(e); return result; }
    // Foreign hazard (e.g. kind "lateStage" routed here by a permissive
    // host condition): never touch it — no phase mutation, no shape access.
    // The owning system steps it; this module simply abstains this frame.
    if (e.hazard && (!e.hazard.ferry || !Array.isArray(e.hazard.shapes) ||
        !Array.isArray(e.hazard._beats))) return result;
    result.halfTriggered = syncHalf(e) || !!e._ferryHalfPending;
    if (e._ferryHalfPending) delete e._ferryHalfPending;
    // Reading / pause / reveal freeze: hazard clock, pull and locks all hold.
    if (options.paused || options.reading || options.frozen ||
        e.revealT > 0 || e.freezeT > 0 || !(dt > 0) || !finitePt(p)) return result;

    if (!e.hazard) {
      e.attackCd = Math.max(0, (e.attackCd || 0) - dt);
      if (!e.attackCd) {
        result.started = start(e, p, options);
        result.warning = result.started;
        result.skipped = !result.started && (e.attackCd || 0) > 0;
      }
      return result;
    }

    const h = e.hazard;
    const st = stats[h.kind] || stats.ferrySweep;

    // Pull (telegraph only, bounded, escapable), on its own clock so that
    // player knockback (playerForcedMove) freezes the pending pull exactly
    // like a pause instead of silently compressing the release window.
    // `applied` counts SCHEDULED pull (speed*seconds issued in result.pull)
    // in both application modes, so the cap engages identically whether the
    // host applies result.pull itself or opts into applyPull below. The two
    // modes are exclusive: with applyPull the host must NOT apply result.pull
    // again; without it the host must apply result.pull.seconds (not the
    // whole frame dt) exactly once per step.
    if (h.kind === "ferryPull" && h.pull && h.phase === "telegraph" &&
        h.pull.clock < h.pull.until && options.playerForcedMove) return result;
    if (h.kind === "ferryPull" && h.pull && h.phase === "telegraph" &&
        h.pull.clock < h.pull.until) {
      const seg = Math.min(dt, h.pull.until - h.pull.clock,
        Math.max(0, (h.pull.max - h.pull.applied) / h.pull.speed));
      if (seg > 0) {
        h.pull.applied += h.pull.speed * seg;
        h.pull.clock += seg;
        const d = distance(p, h.pull) || 1;
        const vx = (h.pull.x - p.x) / d * h.pull.speed;
        const vy = (h.pull.y - p.y) / d * h.pull.speed;
        result.pull = { vx, vy, speed: h.pull.speed, seconds: seg };
        if (options.applyPull === true) {
          const nx = p.x + vx * seg, ny = p.y + vy * seg;
          const blocked = typeof options.escapeBlocked === "function" &&
            options.escapeBlocked(nx, ny, PLAYER_RADIUS, p.x, p.y);
          if (!blocked) {
            p.x = nx; p.y = ny;
          }
        }
      }
    }

    h.t += dt;
    if (h.phase === "telegraph") {
      e.slamT = Math.max(0, h.duration - h.t);
      if (h.t >= h.duration) {
        // Carry the overshoot into active: the active window keeps its full
        // stated length instead of silently gaining the transition frame.
        const leftover = Math.max(0, h.t - h.duration);
        h.phase = "active";
        h.t = leftover;
        h.duration = st.active;
        result.impact = true;
        recordStagger(options, "lastActiveAt");
        if (!h.hit && hitsPlayer(h.shapes, p)) {
          h.hit = true;
          result.hit = { kind: h.kind, damage: h.damage ?? st.damage, x: h.x, y: h.y };
        }
      }
    } else if (h.phase === "active") {
      e.slamT = 0;
      // Judge the hit BEFORE the expiry transition (late-stage oracle): a
      // player who enters the lane on the expiry frame is hit by the shape
      // still drawn that frame, at every tick rate.
      if (!h.hit && hitsPlayer(h.shapes, p)) {
        h.hit = true;
        result.hit = { kind: h.kind, damage: h.damage ?? st.damage, x: h.x, y: h.y };
      }
      if (h.t >= h.duration) {
        if (tryBeat(h, e, p, options)) {
          result.warning = true;
        } else {
          h.phase = "recovery";
          h.t = 0;
          h.duration = st.recovery;
          e.slamRecoverT = h.duration;
        }
      }
    } else { // recovery
      e.slamRecoverT = Math.max(0, h.duration - h.t);
      if (h.t >= h.duration) {
        clear(e);
        e.attackCd = st.attackCd;
        result.finished = true;
      }
    }
    return result;
  }

  // Renderer-facing contract (fixed): { kind, phase, beat, shapes, preview }
  // with copies the caller may mutate freely. `shapes` is this beat's drawn
  // == hit world shapes (safe entries are genuinely safe this beat);
  // `preview` holds future lantern gaps as non-safe annotations only.
  // Foreign/empty hazards return empty arrays instead of throwing.
  function diagnosticShapes(h) {
    if (!h || !Array.isArray(h.shapes)) {
      return { kind: null, phase: null, beat: -1, shapes: [], preview: [] };
    }
    // Paint extents share the hit rule covers(shape, p, PLAYER_RADIUS):
    // harmful circles grow by the player radius (disc paintR) and harmful
    // rects become the rounded rect a player disk touches. Safe shapes and
    // preview annotations keep their raw extents (never drawn as danger).
    const paint = s => {
      const c = { ...s };
      if (!s.safe) {
        if (s.type === "circle" && Number.isFinite(s.r)) {
          c.paintShape = "disc"; c.paintR = s.r + PLAYER_RADIUS;
        } else if (s.type === "rect" && Number.isFinite(s.rx) && Number.isFinite(s.ry)) {
          c.paintShape = "roundedRect";
          c.paintRx = s.rx + PLAYER_RADIUS; c.paintRy = s.ry + PLAYER_RADIUS;
          c.paintCornerR = PLAYER_RADIUS;
        }
      }
      return c;
    };
    return {
      kind: h.kind || null,
      phase: h.phase || null,
      beat: Number.isFinite(h.beat) ? h.beat : -1,
      shapes: h.shapes.map(paint),
      preview: (Array.isArray(h.preview) ? h.preview : []).map(s => ({ ...s }))
    };
  }

  const api = Object.freeze({ moves, order, stats, supports, enabled, start, step,
    clear, covers, hitsPlayer, syncHalf, diagnosticShapes, PLAYER_RADIUS });
  root.FERRYMAN_COMBAT = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  return api;
})();
