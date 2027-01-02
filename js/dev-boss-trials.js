"use strict";
// M7-S3 Hanatengu: approved V4 combat, with V3 and legacy comparison available only in DEV Boss Lab.
((root) => {
  const TRIALS = Object.freeze({
    enso: "疾風花天狗・借風縛鳶（V3）",
    ensoV4: "疾風花天狗・疾風連影（V4）"
  });
  const FORMAL = Object.freeze({id: "ensoV4"});
  const PLAYER_R = 18, BODY_R = 32;
  // Retain the lab baseline. The public roster uses the faster, lower-damage rain balance.
  const rainBalance = !!root.M7 && !root.DEV_MODE?.isDevMode?.(root.location);
  const tune = (baseline, rain) => rainBalance ? rain : baseline;
  const V3 = Object.freeze({
    // Fastest, most agile boss across all 8 stages (~2x formal 165 u/s).
    walkSpeed: tune(330, 350), rageWalkSpeed: tune(360, 380),
    steerAccel: 13, ringMin: 150, ringMax: 265, closeSweep: 130,
    cutMin: .85, cutStep: .045,
    cooldown: tune(.72, .58), rageCooldown: tune(.55, .46),
    // Short Gale Dash: fast burst that leaves a collectible Wind Wake.
    dash: Object.freeze({
      range: 480, minLen: 110, wantMin: 220, wantMax: 330,
      warn: tune(.50, .44), rageWarn: tune(.44, .40), extWarn: tune(.64, .56),
      speed: tune(920, 1020), rageSpeed: tune(980, 1080), r: 38, damage: tune(16, 7),
      recovery: tune(.42, .34), rageRecovery: tune(.36, .30),
      secondWarn: tune(.42, .38), wakeLife: 4.8, wakeRadius: 40, maxWakes: 2
    }),
    // Agile Crosswind Feather Fan + lateral repositioning step.
    fan: Object.freeze({
      range: 460, warn: tune(.68, .60), rageWarn: tune(.60, .54),
      count: 5, rageCount: 7, spread: .84, rageSpread: .96,
      speed: tune(650, 720), rageSpeed: tune(710, 780), r: 15, reach: 470, damage: tune(14, 6),
      sidestepDelay: .18, sidestepDist: 130, sidestepDur: .24,
      recovery: tune(.38, .32)
    }),
    // Phantom Sakura Triad: 3 identical tengus moving ~5s with 2 waves of 3-way blades.
    phantom: Object.freeze({
      splitDur: .45, duration: tune(5.0, 4.6), recovery: tune(.38, .32),
      orbitRadius: 225, moveSpeed: tune(255, 275), rageMoveSpeed: tune(280, 300),
      minSpacing: 135, playerSpacing: 135,
      waveStarts: Object.freeze([tune(.85, .75), tune(2.95, 2.55)]),
      waveWarn: tune(.82, .70), spread: .56,
      bladeSpeed: tune(560, 610), rageBladeSpeed: tune(610, 660), bladeR: 14, bladeReach: 460,
      damage: tune(12, 5)
    }),
    order: Object.freeze(["galeDash", "featherFan", "galeDash", "phantomTriad"])
  });

  const V4 = Object.freeze({
    order: Object.freeze(["galeDash", "featherFan", "phantomChain", "phantomTriad"]),
    feather: Object.freeze({
      life: 7.0, pickupR: 30, settle: .14, maxActive: 2, visualWakeLife: 2.6
    }),
    // Signature move: 疾風連影 (4-chain normal / 6-chain enraged cross-screen blink-dash blitz + punish window).
    chain: Object.freeze({
      range: 680,
      legs: 4, rageLegs: 6,
      prepare: tune(.54, .48), ragePrepare: tune(.48, .44),
      legWarn: tune(.42, .38), rageLegWarn: tune(.38, .36), extLegWarn: tune(.50, .46),
      speed: tune(2350, 2550), rageSpeed: tune(2650, 2850),
      minLen: 140, preferredMin: 380, wantMin: 390, wantMax: 550, overshoot: 265,
      r: 32, damage: tune(15, 7),
      recovery: tune(1.30, 1.05), rageRecovery: tune(1.50, 1.20),
      afterimageLife: .46, maxAfterimages: 22
    })
  });

  const ENSO = Object.freeze({
    wind: 8.0, wet: 1300, sample: 10, reach: 48, minArc: 240, minArea: 5500, minRoundness: .025,
    bind: .38, fall: 1.0, lastFall: 1.95, strain: tune(2.0, 1.8), blastWarnAt: tune(1.15, 1.1),
    hold: .30, escape: .55,
    blastRadius: 205, blastDamage: tune(18, 9), blastKnock: 110,
    pulls: Object.freeze([105, -135]), arc: 52 * Math.PI / 180, stand: 190, post: 105, postRadius: 72, tether: 26,
    fallen: 1.5, bound: 1.2
  });

  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
  const aim = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
  const enraged = e => !!e?.final && e.max > 0 && e.hp <= e.max * .5;
  const supports = e => e?.type === "boss" && e.stageId === "sakura-pass" && e.officialWaveBoss === true &&
    e.final === true && e.bossIndex === 3 && !e.dying && !e.clone && !e.isClone && !e.summon && !e.isSummon;
  const ownsCombat = (e, config) => supports(e) && !e.shield && !!config && Object.hasOwn(TRIALS, config.id);
  const isV4 = (e, config) => (config?.id ?? e?.trialMode) === "ensoV4";
  const vulnerability = e => e?.hazard?.trial !== "enso" || e.hazard.kind !== "trialEnso" ? 1
    : e.hazard.phase === "fall" ? ENSO.fallen : e.hazard.phase === "strain" ? ENSO.bound : 1;
  const statsOf = e => e.trialStats ||= {
    casts: 0, breaks: 0, holds: 0, escapes: 0, clones: 0, whiffs: 0, hits: 0,
    feathersDropped: 0, feathersPicked: 0, chains: 0, chainLegs: 0
  };
  const footOf = (e, footY) => ({x: e.x, y: e.y + (footY || 0)});
  const foot = (e, options) => footOf(e, options?.bossVisualFootOffsetY || 0);

  function pathClear(from, to, r, options) {
    const blocked = options?.escapeBlocked;
    if (typeof blocked !== "function") return true;
    const n = Math.max(1, Math.ceil(distance(from, to) / 8));
    let prior = from;
    for (let i = 1; i <= n; i++) {
      const next = {x: from.x + (to.x - from.x) * i / n, y: from.y + (to.y - from.y) * i / n};
      if (blocked(next.x, next.y, r, prior.x, prior.y)) return false;
      prior = next;
    }
    return true;
  }

  function segmentClosest(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    const x = a.x + dx * t, y = a.y + dy * t;
    return {x, y, d: Math.hypot(p.x - x, p.y - y), t};
  }
  const segmentDistance = (p, a, b) => segmentClosest(p, a, b).d;

  function segmentsCross(a, b, c, d) {
    const side = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
  }

  function inside(points, q) {
    let odd = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const a = points[i], b = points[j];
      if (a.y > q.y !== b.y > q.y && q.x < (b.x - a.x) * (q.y - a.y) / (b.y - a.y) + a.x) odd = !odd;
    }
    return odd;
  }

  function nudgeIfBlocked(ent, options) {
    const blocked = options?.escapeBlocked;
    if (typeof blocked !== "function" || !blocked(ent.x, ent.y, BODY_R)) return false;
    for (const rad of [2, 6, 12, 20, 28]) {
      for (let k = 0; k < 16; k++) {
        const a = k * (Math.PI / 8);
        const nx = ent.x + Math.cos(a) * rad, ny = ent.y + Math.sin(a) * rad;
        if (!blocked(nx, ny, BODY_R)) { ent.x = nx; ent.y = ny; return true; }
      }
    }
    return false;
  }

  function slideEntity(ent, vx, vy, dt, options) {
    const blocked = options?.escapeBlocked;
    const mx = vx * dt, my = vy * dt;
    const total = Math.hypot(mx, my);
    if (!(total > 1e-6)) return false;
    nudgeIfBlocked(ent, options);
    const steps = Math.max(1, Math.ceil(total / 8));
    const sx = mx / steps, sy = my / steps;
    const stepLen = Math.hypot(sx, sy);
    const oldX = ent.x, oldY = ent.y;
    const prefSign = ent.v3Move?.escapeSign || ent.v3Move?.sign || 1;
    for (let i = 0; i < steps; i++) {
      const ix = ent.x, iy = ent.y;
      if (!blocked || !blocked(ix + sx, iy + sy, BODY_R, ix, iy)) {
        ent.x = ix + sx; ent.y = iy + sy;
        continue;
      }
      if (!blocked(ix + sx, iy, BODY_R, ix, iy)) ent.x += sx;
      if (!blocked(ent.x, iy + sy, BODY_R, ent.x, iy)) ent.y += sy;
      if (ent.x === ix && ent.y === iy) {
        const baseAng = Math.atan2(sy, sx);
        for (const off of [0.55, -0.55, 1.05, -1.05, 1.48, -1.48]) {
          const a = baseAng + off * prefSign;
          const nx = ix + Math.cos(a) * stepLen, ny = iy + Math.sin(a) * stepLen;
          if (!blocked(nx, ny, BODY_R, ix, iy)) { ent.x = nx; ent.y = ny; break; }
        }
      }
    }
    return ent.x !== oldX || ent.y !== oldY;
  }

  function clipRay(origin, angle, maxLen, r, options, stepSize = 8) {
    const blocked = options?.escapeBlocked;
    if (typeof blocked !== "function") return maxLen;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    let len = 0;
    while (len < maxLen) {
      const next = Math.min(len + stepSize, maxLen);
      if (blocked(origin.x + next * dx, origin.y + next * dy, r, origin.x + len * dx, origin.y + len * dy)) break;
      len = next;
    }
    return len;
  }

  // --- clone lifecycle (shared single-source tengu sprite/atlas) ---------------
  function clearClones(e, enemies) {
    delete e?.r6Pending; delete e?.r6HitAt;
    const list = e?.v3Clones;
    if (Array.isArray(list)) {
      for (const c of list) { c.hp = 0; c.done = true; }
      if (Array.isArray(enemies)) {
        for (let i = enemies.length - 1; i >= 0; i--) {
          if (enemies[i]?.trialClone && enemies[i].trialOwner === e) enemies.splice(i, 1);
        }
      }
      delete e.v3Clones;
    }
  }

  function makeClone(owner, x, y, idx) {
    return {
      type: "boss",
      stageId: "sakura-pass",
      bossIndex: 3,
      sakuraArtId: owner.sakuraArtId || "sakura-tengu",
      title: owner.title || "櫻鬼·花天狗",
      x, y,
      hp: owner.max || 1000,
      max: owner.max || 1000,
      r: owner.r || 38,
      speed: owner.speed || V3.phantom.moveSpeed,
      faceAng: owner.faceAng || 0,
      walking: true,
      pose: "idle",
      attackT: 0,
      officialWaveBoss: false,
      final: false,
      isClone: true,
      clone: true,
      trialClone: true,
      trialOwner: owner,
      shield: false,
      dying: false,
      flash: 0,
      slowT: 0,
      freezeT: 0,
      hitReactT: 0,
      wob: ((owner.wob || 0) + (idx + 1) * 2.09) % 6.283
    };
  }

  // R6: each effective hit on the REAL body during the triad grows one more
  // fake tengu (2->3->4->5). Cap 5 fakes protects performance; the cap is
  // recorded on the hazard (r6CloneCap) during the encounter.
  const R6_CLONE_CAP = 5;
  function r6SpawnClone(e, h, p, options, result) {
    const enemies = options?.enemies;
    if (!Array.isArray(enemies) || !Array.isArray(e.v3Clones) || !Array.isArray(h.actors)) return false;
    if (e.v3Clones.length >= R6_CLONE_CAP) return false;
    const blocked = options.escapeBlocked;
    const footY = h.footOffsetY || 0;
    const origin = footOf(e, footY);
    const idx = e.v3Clones.length;
    const baseA = aim(origin, p) + idx * 2.4 + .7;
    let spot = null, fallback = null;
    for (const rad of [170, 210, 135, 240]) {
      for (let k = 0; k < 16 && !spot; k++) {
        const a = baseA + k * (Math.PI / 8);
        const fx = origin.x + Math.cos(a) * rad, fy = origin.y + Math.sin(a) * rad;
        const bx = fx, by = fy - footY;
        if (typeof blocked === "function" && blocked(bx, by, BODY_R)) continue;
        const cand = {x: bx, y: by};
        if (!fallback) fallback = cand;
        if (h.actors.every(o => distance({x: o.x, y: o.y + footY}, {x: fx, y: fy}) >= 85)) spot = cand;
      }
      if (spot) break;
    }
    spot = spot || fallback;
    if (!spot) return false;
    const c = makeClone(e, spot.x, spot.y, idx + 2);
    c.v3Move = {
      vx: 0, vy: 0, sign: idx % 2 ? -1 : 1, cutT: .9 + idx * .35, hops: idx,
      escapeAng: null, escapeT: 0, escapeSign: idx % 2 ? -1 : 1, stallT: 0,
      anchorX: c.x, anchorY: c.y, anchorT: 0
    };
    e.v3Clones.push(c);
    enemies.push(c);
    h.actors.push(c);
    h.r6Spawned = (h.r6Spawned || 0) + 1;
    statsOf(e).clones++;
    result.events.push({sound: h.v4 ? "sakuraV4CloneSplit" : "sakuraCloneSplit", burst: {x: c.x, y: c.y + footY, color: "#ffd8e4", n: 14}});
    return true;
  }
  function r6ProcessPending(e, h, p, options, result) {
    if (h.phase !== "active" || !(e.r6Pending > 0)) return;
    if (h.t - (h.r6SpawnT ?? -9) < .2) return;
    if (r6SpawnClone(e, h, p, options, result)) { e.r6Pending--; h.r6SpawnT = h.t; }
    else e.r6Pending = 0;
  }

  // Subtle non-revealing whiff when a player attack passes through a fake clone.
  function onCloneWhiff(clone) {
    if (!clone?.trialClone) return false;
    const owner = clone.trialOwner;
    if (owner) statsOf(owner).whiffs++;
    clone.whiffT = .14;
    return true;
  }

  // --- wind wakes & Enso loop (player actively touches dash wake to borrow) ---
  const tail = w => w.trail[w.trail.length - 1];

  function loseWind(e) {
    if (!e?.enso) return false;
    delete e.enso;
    statsOf(e).hits++;
    return true;
  }

  function addWake(e, ax, ay, bx, by, p, opts = {}) {
    const len = Math.hypot(bx - ax, by - ay);
    if (len < 40) return;
    const wakes = e.v3Wakes ||= [];
    const life = opts.visualOnly ? V4.feather.visualWakeLife : V3.dash.wakeLife;
    wakes.push({
      ax, ay, bx, by, angle: Math.atan2(by - ay, bx - ax), len,
      left: life, maxLeft: life,
      age: 0, lastP: p ? {x: p.x, y: p.y} : null, walked: 0,
      visualOnly: !!opts.visualOnly
    });
    const cap = opts.visualOnly ? 4 : V3.dash.maxWakes;
    while (wakes.length > cap) wakes.shift();
  }

  function safeFeatherSpot(x, y, fromX, fromY, options) {
    const blocked = options?.escapeBlocked;
    if (typeof blocked !== "function" || !blocked(x, y, PLAYER_R)) return {x, y};
    // Walk back along the dash segment toward start to guarantee an unobstructed pickup spot.
    const dx = fromX - x, dy = fromY - y, len = Math.hypot(dx, dy);
    if (len > 4) {
      for (let d = 12; d <= len; d += 12) {
        const qx = x + (dx / len) * d, qy = y + (dy / len) * d;
        if (!blocked(qx, qy, PLAYER_R)) return {x: qx, y: qy};
      }
    }
    for (const r of [24, 42, 64]) {
      for (let k = 0; k < 8; k++) {
        const a = k * (Math.PI / 4);
        const qx = x + Math.cos(a) * r, qy = y + Math.sin(a) * r;
        if (!blocked(qx, qy, PLAYER_R)) return {x: qx, y: qy};
      }
    }
    return {x: fromX, y: fromY};
  }

  // Requirement 4 (V4): exactly ONE fallen feather drops at the end of a complete dash move.
  function dropFeather(e, x, y, fromX, fromY, angle, options, result) {
    const spot = safeFeatherSpot(x, y, fromX, fromY, options);
    const list = e.v4Feathers ||= [];
    list.push({
      x: spot.x, y: spot.y, angle: angle || 0,
      left: V4.feather.life, maxLeft: V4.feather.life, age: 0
    });
    while (list.length > V4.feather.maxActive) list.shift();
    statsOf(e).feathersDropped++;
    result.events.push({burst: {x: spot.x, y: spot.y, color: "#9efae0", n: 10}});
  }

  function stepFeathers(e, p, dt, result) {
    const list = e.v4Feathers;
    if (!list?.length) return;
    for (let i = list.length - 1; i >= 0; i--) {
      const f = list[i];
      f.left -= dt;
      f.age += dt;
      if (f.left <= 0) { list.splice(i, 1); continue; }
      if (f.age < V4.feather.settle) continue;
      if (distance(p, f) <= V4.feather.pickupR + PLAYER_R) {
        list.splice(i, 1);
        statsOf(e).feathersPicked++;
        lendWind(e, p, f, result);
      }
    }
  }

  function stepAfterimages(e, dt) {
    const list = e.v4Afterimages;
    if (!list?.length) return;
    for (let i = list.length - 1; i >= 0; i--) {
      list[i].life -= dt;
      if (list[i].life <= 0) list.splice(i, 1);
    }
  }

  function pushAfterimage(e, x, y, footY, angle, faceAng) {
    const list = e.v4Afterimages ||= [];
    list.push({
      x, y, footY: footY || 0, angle: angle || 0, faceAng: faceAng ?? angle ?? 0,
      life: V4.chain.afterimageLife, maxLife: V4.chain.afterimageLife
    });
    while (list.length > V4.chain.maxAfterimages) list.shift();
  }

  function lendWind(e, p, from, result) {
    const w = e.enso;
    if (w) {
      w.left = ENSO.wind;
      w.wake = {x: from.x, y: from.y, t: 0};
      result.events.push({sound: "sakuraWindCatch", burst: {x: p.x, y: p.y, color: "#9efae0", n: 8}});
      return;
    }
    e.enso = {left: ENSO.wind, wake: {x: from.x, y: from.y, t: 0}, trail: [{x: p.x, y: p.y, s: 0}], ready: false};
    statsOf(e).casts++;
    result.events.push({sound: "sakuraWindCatch", burst: {x: p.x, y: p.y, color: "#9efae0", n: 12}});
  }

  function stepWakes(e, p, dt, result) {
    const wakes = e.v3Wakes;
    if (!wakes?.length) return;
    for (let i = wakes.length - 1; i >= 0; i--) {
      const w = wakes[i];
      w.left -= dt;
      w.age = (w.age || 0) + dt;
      if (w.left <= 0) { wakes.splice(i, 1); continue; }
      if (w.visualOnly) continue;
      if (w.lastP) w.walked = (w.walked || 0) + distance(w.lastP, p);
      w.lastP = {x: p.x, y: p.y};
      if (w.age < .16 || (w.walked || 0) < 14) continue;
      const hit = segmentClosest(p, {x: w.ax, y: w.ay}, {x: w.bx, y: w.by});
      if (hit.d <= V3.dash.wakeRadius) {
        wakes.splice(i, 1);
        lendWind(e, p, {x: hit.x, y: hit.y}, result);
      }
    }
  }

  function closedLoop(w, p, target) {
    const last = tail(w), total = last.s + distance(last, p);
    w.ready = false;
    for (let i = 1; i < w.trail.length; i++) {
      const a = w.trail[i - 1], b = w.trail[i];
      if (total - b.s < ENSO.minArc) break;
      const points = w.trail.slice(i);
      points.push({x: p.x, y: p.y});
      if (!inside(points, target)) continue;
      let twice = 0, length = 0;
      for (let j = 0; j < points.length; j++) {
        const m = points[j], n = points[(j + 1) % points.length];
        twice += m.x * n.y - n.x * m.y;
        length += distance(m, n);
      }
      const area = Math.abs(twice) / 2;
      if (area < ENSO.minArea || area / (length * length) < ENSO.minRoundness) continue;
      if (!w.ready) w.ready = {x: b.x, y: b.y};
      if (segmentDistance(p, a, b) <= ENSO.reach || segmentsCross(last, p, a, b)) return points;
    }
    return null;
  }

  function dragWind(e, p, dt, options, result) {
    const w = e.enso;
    w.left -= dt; w.wake.t += dt;
    if (w.left <= 0) { delete e.enso; return; }
    const loop = closedLoop(w, p, foot(e, options)), gap = distance(tail(w), p);
    if (gap >= ENSO.sample) w.trail.push({x: p.x, y: p.y, s: tail(w).s + gap});
    while (w.trail.length > 2 && tail(w).s - w.trail[0].s > ENSO.wet) w.trail.shift();
    if (loop) seal(e, loop, options, result);
  }

  // --- Enso bind, strain suppression (arrows), and escape AoE blast ------------
  function phase(h, name, duration) { Object.assign(h, {phase: name, t: 0, duration}); }

  function seal(e, loop, options, result) {
    const at = foot(e, options);
    if (e.v3Clones?.length) {
      for (const c of e.v3Clones) result.events.push({burst: {x: c.x, y: c.y, color: "#ffd8e4", n: 10}});
      clearClones(e, options.enemies);
    }
    delete e.enso;
    e.slamT = e.slamRecoverT = 0;
    e.pose = "idle"; e.attackT = 0;
    e.hazard = {
      trial: "enso", v4: isV4(e), kind: "trialEnso", phase: "bind", t: 0, duration: ENSO.bind,
      x: at.x, y: at.y, reach: 260, home: {x: e.x, y: e.y}, loop,
      pull: null, post: null, turn: 0, hold: 0, held: false,
      blastWarned: false, blastRadius: ENSO.blastRadius, blastHit: false
    };
    statsOf(e).breaks++;
    // Requirement 6: taut rope cinch on bind (NOT breakShield).
    result.events.push({sound: "sakuraRopeBind", shake: 4, hitStop: .045, burst: {x: at.x, y: at.y, color: "#ffd873", n: 16}});
  }

  function choosePull(h, p, options) {
    const from = Math.atan2(p.y - h.y, p.x - h.x), want = ENSO.pulls[h.turn] * Math.PI / 180;
    const budget = (ENSO.strain - ENSO.hold) * (options.playerWalkSpeed ?? 230);
    const nearby = Math.min(distance(p, h), ENSO.stand - PLAYER_R);
    for (const radius of [ENSO.post, nearby]) {
      for (const offset of [want, -want, want * .7, -want * .7, 0]) {
        let prior = p, walked = 0, open = true;
        for (let i = 0; i <= 6 && open; i++) {
          const a = from + offset * i / 6, q = {x: h.x + radius * Math.cos(a), y: h.y + radius * Math.sin(a)};
          walked += distance(prior, q);
          open = walked <= budget && pathClear(prior, q, PLAYER_R, options);
          prior = q;
        }
        if (open) return {pull: from + offset, post: prior};
      }
    }
    return null;
  }

  function moveBound(e, h, distanceOut, dt, options) {
    h.out = distanceOut;
    const tx = h.home.x + Math.cos(h.pull ?? 0) * distanceOut, ty = h.home.y + Math.sin(h.pull ?? 0) * distanceOut;
    const part = Math.min(1, 260 * dt / (Math.hypot(tx - e.x, ty - e.y) || 1));
    const x = e.x + (tx - e.x) * part, y = e.y + (ty - e.y) * part;
    if (!options.escapeBlocked(x, y, BODY_R)) { e.x = x; e.y = y; }
  }

  function fall(e, h, result, last) {
    phase(h, "fall", last ? ENSO.lastFall : ENSO.fall);
    h.last = last; h.from = h.out || 0; h.blastWarned = false;
    result.events.push({
      sound: h.turn ? "sakuraRopeBind" : "sakuraBloomImpact",
      shake: last ? 7 : 4, hitStop: last ? .055 : .03,
      burst: {x: e.x, y: e.y, color: "#ffd873", n: last ? 22 : 14}
    });
  }

  function triggerEscapeBlast(e, h, p, options, result) {
    phase(h, "escape", ENSO.escape);
    statsOf(e).escapes++;
    // Requirement 6: breakShield plays ONLY when Hanatengu breaks free.
    result.events.push({sound: "breakShield", shake: 7, hitStop: .04, burst: {x: h.x, y: h.y, color: "#ff7e6b", n: 26}});
    const d = distance(p, h);
    if (!h.blastHit && d <= h.blastRadius + PLAYER_R && pathClear(h, p, 4, options)) {
      h.blastHit = true;
      const a = d > 1e-4 ? Math.atan2(p.y - h.y, p.x - h.x) : 0;
      result.hit = {
        kind: "trialEnsoEscape",
        damage: ENSO.blastDamage,
        x: h.x, y: h.y,
        knock: {dx: Math.cos(a), dy: Math.sin(a), remaining: ENSO.blastKnock, duration: .24, stopAtWall: true}
      };
    }
  }

  function struggle(e, p, dt, options, result) {
    const h = e.hazard;
    h.t += dt;
    if (h.phase === "bind") {
      if (h.t >= h.duration) fall(e, h, result, false);
    } else if (h.phase === "fall") {
      const u = clamp(h.t / .42, 0, 1);
      moveBound(e, h, h.from * (1 - u) ** 2 - 16 * Math.sin(Math.PI * u) * u, dt, options);
      if (h.t < h.duration) return;
      const target = !h.last && choosePull(h, p, options);
      if (!target) {
        if (h.last) {
          delete e.hazard; delete e.trialPose;
          e.attackCd = enraged(e) ? V3.rageCooldown : V3.cooldown;
          result.finished = true;
        } else {
          triggerEscapeBlast(e, h, p, options, result);
        }
        return;
      }
      Object.assign(h, target, {hold: 0, held: false, blastWarned: false, blastHit: false});
      e.faceAng = h.pull;
      phase(h, "strain", ENSO.strain);
      result.events.push({sound: "sakuraRopeStrain"});
    } else if (h.phase === "strain") {
      const u = clamp(h.t / h.duration, 0, 1);
      moveBound(e, h, ENSO.tether * u + 3.5 * Math.sin(h.t * 48), dt, options);
      if (h.t >= ENSO.blastWarnAt && !h.blastWarned) {
        h.blastWarned = true;
        result.events.push({sound: "sakuraEscapeWarn"});
      }
      const inZone = distance(p, h.post) <= ENSO.postRadius ||
        (distance(p, h) <= ENSO.stand && Math.abs(turnTo(h.pull, Math.atan2(p.y - h.y, p.x - h.x))) <= ENSO.arc);
      h.held = inZone;
      h.hold = inZone ? h.hold + dt : Math.max(0, h.hold - dt * 1.5);
      if (h.hold >= ENSO.hold) {
        statsOf(e).holds++; h.turn++;
        fall(e, h, result, h.turn >= ENSO.pulls.length);
      } else if (h.t >= h.duration) {
        triggerEscapeBlast(e, h, p, options, result);
      }
    } else if (h.t >= h.duration) {
      delete e.hazard; delete e.trialPose;
      e.attackCd = enraged(e) ? V3.rageCooldown : V3.cooldown;
      result.finished = true;
    }
  }

  // --- agile movement, local obstacle escape & anti-overlap (V4.2) -------------
  function peerRepulsion(ent, peers, seed = 0) {
    let sepX = 0, sepY = 0;
    if (!peers?.length) return {x: 0, y: 0};
    for (let k = 0; k < peers.length; k++) {
      const other = peers[k];
      if (!other || other === ent) continue;
      let ox = ent.x - other.x, oy = ent.y - other.y;
      let od = Math.hypot(ox, oy);
      if (od >= V3.phantom.minSpacing) continue;
      if (od < 1e-3) {
        const tieAng = (seed - k) * 2.094 + (ent.wob || 0) * .17;
        ox = Math.cos(tieAng); oy = Math.sin(tieAng); od = 1;
      }
      const frac = (V3.phantom.minSpacing - od) / V3.phantom.minSpacing;
      const gain = od < 76 ? 2.5 : 1.5;
      sepX += (ox / od) * frac * gain;
      sepY += (oy / od) * frac * gain;
    }
    return {x: sepX, y: sepY};
  }

  function pickEscapeAngle(ent, p, goalX, goalY, sep, m, options, footY) {
    const blocked = options?.escapeBlocked;
    if (typeof blocked !== "function") return Math.atan2(goalY, goalX);
    const stalled = (m.stallT || 0) >= 0.20;
    const prevAng = Number.isFinite(m.escapeAng) ? m.escapeAng : (Math.hypot(m.vx, m.vy) > 30 ? Math.atan2(m.vy, m.vx) : null);
    const sepMag = Math.hypot(sep.x, sep.y);
    const sepNX = sepMag > 1e-3 ? sep.x / sepMag : 0;
    const sepNY = sepMag > 1e-3 ? sep.y / sepMag : 0;
    let bestAng = Math.atan2(goalY, goalX), bestScore = -1e9;
    const dirs = 16;
    for (let k = 0; k < dirs; k++) {
      const a = k * (Math.PI * 2 / dirs);
      const cl = clipRay(ent, a, 160, BODY_R, options, 16);
      if (cl < 24) continue;
      const ca = Math.cos(a), sa = Math.sin(a);
      const probeDist = Math.min(cl, 112);
      const ex = ent.x + ca * probeDist, ey = ent.y + sa * probeDist;
      // 2-step L-turn lookahead: rewards moving past a shrine/rock corner into an open lane toward the player.
      const toPAng = Math.atan2(p.y - footY - ey, p.x - ex);
      const turnClear = clipRay({x: ex, y: ey}, toPAng, 120, BODY_R, options, 24) / 120;
      const goalDot = ca * goalX + sa * goalY;
      let score = (cl / 160) * 1.15 + turnClear * 1.40 + goalDot * (stalled ? 0.35 : 0.78);
      if (cl < 56) score -= 0.55;
      if (sepMag > 1e-3) score += (ca * sepNX + sa * sepNY) * Math.min(1.6, sepMag * 0.9);
      if (prevAng !== null) score += Math.cos(turnTo(prevAng, a)) * (stalled ? 0.45 : 0.70);
      if (score > bestScore) { bestScore = score; bestAng = a; }
    }
    return bestAng;
  }

  function resolveTriadOverlap(actors, dt, options, minGap = 82) {
    const blocked = options?.escapeBlocked;
    if (!actors || actors.length < 2) return;
    const maxPushSpd = 340;
    for (let i = 0; i < actors.length; i++) {
      for (let j = i + 1; j < actors.length; j++) {
        const a = actors[i], b = actors[j];
        let dx = a.x - b.x, dy = a.y - b.y;
        let d = Math.hypot(dx, dy);
        if (d >= minGap) continue;
        if (d < 1e-3) {
          const tie = (i * 2.094 + j * 1.047);
          dx = Math.cos(tie); dy = Math.sin(tie); d = 1;
        }
        const deficit = (minGap - d) / minGap;
        const pushSpd = maxPushSpd * Math.min(1, 0.45 + deficit * 1.2);
        const awayA = Math.atan2(dy, dx), awayB = awayA + Math.PI;
        const pushOne = (ent, baseAng, sidePref) => {
          const tries = [0, 0.55 * sidePref, -0.55 * sidePref, 1.15 * sidePref, -1.15 * sidePref, (Math.PI / 2) * sidePref, -(Math.PI / 2) * sidePref];
          for (const off of tries) {
            const ang = baseAng + off;
            const stepCheck = Math.min(16, Math.max(6, pushSpd * dt * 1.5));
            if (!blocked || !blocked(ent.x + Math.cos(ang) * stepCheck, ent.y + Math.sin(ang) * stepCheck, BODY_R, ent.x, ent.y)) {
              if (slideEntity(ent, Math.cos(ang) * pushSpd, Math.sin(ang) * pushSpd, dt, options)) return true;
            }
          }
          return false;
        };
        pushOne(a, awayA, 1);
        pushOne(b, awayB, -1);
      }
    }
  }

  function steerAgile(ent, p, dt, options, speed, opts = {}) {
    const m = ent.v3Move ||= {
      vx: 0, vy: 0, sign: (opts.sign ?? 1), cutT: V3.cutMin + (opts.seed || 0) * .25, hops: 0,
      escapeAng: null, escapeT: 0, escapeSign: (opts.sign ?? 1), stallT: 0,
      anchorX: ent.x, anchorY: ent.y, anchorT: 0
    };
    const footY = options?.bossVisualFootOffsetY || 0;
    const f = footOf(ent, footY);
    const dx = p.x - f.x, dy = p.y - f.y, d = Math.hypot(dx, dy) || 1;
    const rx = dx / d, ry = dy / d;
    m.cutT -= dt;
    if (m.cutT <= 0) {
      m.hops++;
      m.cutT = V3.cutMin + ((m.hops * 37 + (opts.seed || 0) * 13) % 10) * V3.cutStep;
      if (d >= 115 && !(m.escapeT > 0)) m.sign = -m.sign;
    }
    const minR = opts.ringMin ?? V3.ringMin, maxR = opts.ringMax ?? V3.ringMax;
    let radial;
    if (d > maxR) radial = .76;
    else if (d >= minR) radial = -.06 + .44 * ((d - minR) / (maxR - minR));
    else if (d < 95) radial = -.96;
    else radial = clamp((d - minR) / 55, -.90, -.06);
    const tangent = Math.sqrt(Math.max(0, 1 - radial * radial));
    let goalX = rx * radial - ry * tangent * m.sign;
    let goalY = ry * radial + rx * tangent * m.sign;

    // Mutual spacing among triad actors (preserved even near obstacles & corners).
    const sep = peerRepulsion(ent, opts.peers, opts.seed || 0);
    if (sep.x || sep.y) {
      goalX += sep.x; goalY += sep.y;
      const mag = Math.hypot(goalX, goalY) || 1;
      goalX /= mag; goalY /= mag;
    }

    const blocked = options?.escapeBlocked;
    const blockedAhead = typeof blocked === "function" && (
      blocked(ent.x + goalX * 22, ent.y + goalY * 22, BODY_R, ent.x, ent.y) ||
      blocked(ent.x + goalX * 44, ent.y + goalY * 44, BODY_R, ent.x, ent.y)
    );

    let dirX = goalX, dirY = goalY;
    if (m.escapeT > 0) m.escapeT = Math.max(0, m.escapeT - dt);

    // Release committed detour early once the direct desired path opens cleanly.
    if (m.escapeT > 0 && !blockedAhead && (m.stallT || 0) < 0.08 &&
        clipRay(ent, Math.atan2(goalY, goalX), 96, BODY_R, options, 16) >= 92) {
      m.escapeT = 0;
      m.escapeAng = null;
    }

    const escaping = blockedAhead || m.escapeT > 0 || (m.stallT || 0) >= 0.14;
    if (escaping && typeof blocked === "function") {
      const needPick = !Number.isFinite(m.escapeAng) || m.escapeT <= 0 ||
        (m.stallT || 0) >= 0.18 ||
        blocked(ent.x + Math.cos(m.escapeAng) * 32, ent.y + Math.sin(m.escapeAng) * 32, BODY_R, ent.x, ent.y);
      if (needPick) {
        const chosen = pickEscapeAngle(ent, p, goalX, goalY, sep, m, options, footY);
        m.escapeAng = chosen;
        m.escapeT = (m.stallT || 0) >= 0.18 ? 0.72 : 0.46;
        const cross = rx * Math.sin(chosen) - ry * Math.cos(chosen);
        if (Math.abs(cross) > 0.20) {
          m.escapeSign = cross >= 0 ? 1 : -1;
          m.sign = m.escapeSign;
        }
      }
      dirX = Math.cos(m.escapeAng);
      dirY = Math.sin(m.escapeAng);
    }

    const accel = escaping ? V3.steerAccel * 1.45 : V3.steerAccel;
    const blend = 1 - Math.exp(-accel * dt);
    m.vx += (dirX * speed - m.vx) * blend;
    m.vy += (dirY * speed - m.vy) * blend;
    const bx = ent.x, by = ent.y;
    const moved = slideEntity(ent, m.vx, m.vy, dt, options);
    const actualDisp = Math.hypot(ent.x - bx, ent.y - by);

    // Progress & micro-jitter stall detection (active only when commanded to move fast).
    if (speed > 40) {
      if (actualDisp < speed * dt * 0.28) m.stallT = Math.min(2.0, (m.stallT || 0) + dt);
      else m.stallT = Math.max(0, (m.stallT || 0) - dt * 1.6);
      m.anchorT = (m.anchorT || 0) + dt;
      if (m.anchorT >= 0.38) {
        const net = Math.hypot(ent.x - (m.anchorX ?? ent.x), ent.y - (m.anchorY ?? ent.y));
        if (net < speed * 0.18) {
          m.stallT = Math.max(m.stallT || 0, 0.35);
          m.escapeAng = null;
          m.escapeT = 0.72;
        }
        m.anchorX = ent.x; m.anchorY = ent.y; m.anchorT = 0;
      }
    }

    ent.walking = moved;
    const curSpd = Math.hypot(m.vx, m.vy);
    if (actualDisp > 0.4) ent.faceAng = Math.atan2(ent.y - by, ent.x - bx);
    else if (curSpd > 25) ent.faceAng = Math.atan2(m.vy, m.vx);
    const now = options?.now || 0;
    ent.trialPose = {
      lean: clamp((m.vx / (speed || 1)) * .16, -.18, .18),
      squash: 1 + .035 * Math.sin(now * 14 + (ent.wob || 0))
    };
    return moved;
  }

  // --- Move 1: Gale Dash (short agile dash + V3 Wind Wake / V4 Single Fallen Feather) ---
  function buildDash(e, p, options, leg = 0, v4 = false) {
    const D = V3.dash, rage = enraged(e), footY = options.bossVisualFootOffsetY || 0;
    const origin = footOf(e, footY);
    const baseAngle = aim(origin, p);
    const want = clamp(distance(origin, p) + 85, D.wantMin, D.wantMax);
    const primary = leg === 0 ? [0, .42, -.42, .85, -.85] : [.18, -.18, 0, .6, -.6];
    let best = null;
    for (const off of primary) {
      const a = baseAngle + off;
      const len = clipRay({x: e.x, y: e.y}, a, want, BODY_R, options);
      if (len >= D.minLen) { best = {angle: a, len}; break; }
    }
    if (!best) {
      for (const off of [1.25, -1.25, Math.PI / 2, -Math.PI / 2, 1.85, -1.85]) {
        const a = baseAngle + off;
        const len = clipRay({x: e.x, y: e.y}, a, want, BODY_R, options);
        if (len >= D.minLen && (!best || len > best.len)) best = {angle: a, len};
      }
    }
    if (!best) return null;
    const endFoot = {x: origin.x + Math.cos(best.angle) * best.len, y: origin.y + Math.sin(best.angle) * best.len};
    const warnBase = leg > 0 ? D.secondWarn : rage ? D.rageWarn : D.warn;
    const onLane = segmentDistance(p, origin, endFoot) <= D.r + PLAYER_R + 8;
    const warn = onLane && (options.playerWalkSpeed ?? 230) < 200 ? D.extWarn : warnBase;
    return {
      trial: "enso", v4: !!v4, kind: "v3GaleDash", phase: "telegraph", t: 0, duration: warn,
      x: origin.x, y: origin.y, endX: endFoot.x, endY: endFoot.y,
      angle: best.angle, length: best.len, travelled: 0,
      speed: rage ? D.rageSpeed : D.speed, r: D.r, damage: D.damage,
      footOffsetY: footY, leg, rage, hit: false, wakeDropped: false
    };
  }

  function stepGaleDash(e, h, p, dt, options, result) {
    const D = V3.dash;
    h.t += dt;
    if (h.phase === "telegraph") {
      e.slamT = Math.max(0, h.duration - h.t);
      e.faceAng = h.angle;
      e.pose = "idle";
      e.walking = false;
      const u = clamp(h.t / h.duration, 0, 1);
      e.trialPose = {lean: -Math.cos(h.angle) * .14 * u, squash: 1 - .14 * u};
      if (h.t < h.duration) return;
      h.phase = "active"; h.t = 0; h.duration = h.length / h.speed; e.slamT = 0;
      e.pose = "attack"; e.attackT = .28;
      result.events.push(h.v4 ? {sound: "sakuraV4DashCast", soundArg: h.leg} : {sound: "sakuraRushCast"});
      return;
    }
    if (h.phase === "active") {
      const slow = Number.isFinite(options.speed) && e.speed > 0 ? clamp(options.speed / e.speed, .35, 1) : 1;
      const move = Math.min(h.speed * slow * dt, Math.max(0, h.length - h.travelled));
      const steps = Math.max(1, Math.ceil(move / 8)), stride = move / steps;
      const dx = Math.cos(h.angle), dy = Math.sin(h.angle);
      let stopped = false;
      for (let i = 0; i < steps; i++) {
        const prevFoot = footOf(e, h.footOffsetY);
        const nx = e.x + dx * stride, ny = e.y + dy * stride;
        if (options.escapeBlocked(nx, ny, BODY_R, e.x, e.y)) { stopped = true; break; }
        e.x = nx; e.y = ny; h.travelled += stride;
        const curFoot = footOf(e, h.footOffsetY);
        if (!h.hit && segmentDistance(p, prevFoot, curFoot) <= h.r + PLAYER_R) {
          h.hit = true;
          result.hit = {kind: h.kind, damage: h.damage, x: curFoot.x, y: curFoot.y};
        }
      }
      e.faceAng = h.angle;
      e.walking = true;
      e.trialPose = {lean: Math.cos(h.angle) * .24, squash: .92};
      if (stopped || h.travelled >= h.length - .5) {
        const endNow = footOf(e, h.footOffsetY);
        if (!h.wakeDropped) {
          h.wakeDropped = true;
          addWake(e, h.x, h.y, endNow.x, endNow.y, p, {visualOnly: !!h.v4});
          result.events.push({burst: {x: endNow.x, y: endNow.y, color: "#d8fff6", n: 8}});
        }
        // Enraged zig-zag second short dash!
        if (h.rage && h.leg === 0) {
          const second = buildDash(e, p, options, 1, h.v4);
          if (second) {
            e.hazard = second; e.slamT = second.duration;
            result.events.push({sound: h.v4 ? "sakuraV4RushWarn" : "sakuraRushWarn"});
            return;
          }
        }
        // Requirement 4 (V4): drop ONE single feather ONLY after the full dash move finishes.
        if (h.v4) dropFeather(e, endNow.x, endNow.y, h.x, h.y, h.angle, options, result);
        h.phase = "recovery"; h.t = 0; h.duration = h.rage ? D.rageRecovery : D.recovery;
        e.pose = "idle"; e.walking = false;
      }
      return;
    }
    e.slamRecoverT = Math.max(0, h.duration - h.t);
    e.trialPose = {lean: 0, squash: 1};
    if (h.t >= h.duration) {
      delete e.hazard; e.slamT = e.slamRecoverT = 0;
      e.attackCd = h.rage ? V3.rageCooldown : V3.cooldown;
      result.finished = true;
    }
  }

  // --- Move 2: Crosswind Feather Fan + quick sidestep --------------------------
  function buildFan(e, p, options, v4 = false) {
    const F = V3.fan, rage = enraged(e), footY = options.bossVisualFootOffsetY || 0;
    const origin = footOf(e, footY);
    const angle = aim(origin, p);
    const count = rage ? F.rageCount : F.count, spread = rage ? F.rageSpread : F.spread;
    const shots = Array.from({length: count}, (_, i) => {
      const a = angle - spread + (spread * 2 * i) / (count - 1);
      return {x: origin.x, y: origin.y, angle: a, limit: clipRay(origin, a, F.reach, 8, options), travelled: 0, dead: false};
    });
    // If every single blade is immediately blocked by a shrine/wall right in front, skip fan to reposition first.
    if (shots.every(s => s.limit < 96)) return null;
    const sideSign = (e.v3Move?.sign || 1);
    let sideDir = angle + sideSign * Math.PI / 2, bestSideClear = -1;
    for (const off of [Math.PI / 2, -Math.PI / 2, Math.PI * 2 / 3, -Math.PI * 2 / 3, Math.PI / 3, -Math.PI / 3, Math.PI]) {
      const cand = angle + sideSign * off;
      const cl = clipRay({x: e.x, y: e.y}, cand, F.sidestepDist, BODY_R, options);
      if (cl >= 64) { sideDir = cand; break; }
      if (cl > bestSideClear) { bestSideClear = cl; sideDir = cand; }
    }
    return {
      trial: "enso", v4: !!v4, kind: "v3FeatherFan", phase: "telegraph", t: 0,
      duration: rage ? F.rageWarn : F.warn,
      x: origin.x, y: origin.y, angle, shots,
      speed: rage ? F.rageSpeed : F.speed, r: F.r, reach: F.reach, damage: F.damage,
      footOffsetY: footY, rage, hit: false,
      sideDir, sideT: 0
    };
  }

  function stepBlades(shots, speed, r, damage, kind, p, dt, options, hitState, result) {
    const blocked = options.escapeBlocked;
    let alive = 0;
    for (const s of shots) {
      if (s.dead) continue;
      const move = Math.min(speed * dt, s.limit - s.travelled);
      const steps = Math.max(1, Math.ceil(move / 10)), stride = move / steps;
      const dx = Math.cos(s.angle), dy = Math.sin(s.angle);
      for (let i = 0; i < steps; i++) {
        const prev = {x: s.x, y: s.y};
        const nx = s.x + dx * stride, ny = s.y + dy * stride;
        if (blocked(nx, ny, 8, s.x, s.y)) { s.dead = true; break; }
        s.x = nx; s.y = ny; s.travelled += stride;
        if (!hitState.hit && segmentDistance(p, prev, s) <= r + PLAYER_R) {
          hitState.hit = true;
          result.hit = {kind, damage, x: s.x, y: s.y};
        }
      }
      if (s.travelled >= s.limit - .5) s.dead = true;
      if (!s.dead) alive++;
    }
    return alive;
  }

  function stepFeatherFan(e, h, p, dt, options, result) {
    const F = V3.fan;
    h.t += dt;
    if (h.phase === "telegraph") {
      e.slamT = Math.max(0, h.duration - h.t);
      e.faceAng = h.angle;
      e.pose = "idle"; e.walking = false;
      e.trialPose = {lean: -Math.cos(h.angle) * .12 * clamp(h.t / h.duration, 0, 1), squash: 1.04};
      if (h.t < h.duration) return;
      h.phase = "active"; h.t = 0; h.duration = h.reach / h.speed; e.slamT = 0;
      e.pose = "attack"; e.attackT = .30;
      result.events.push({sound: h.v4 ? "sakuraV4FeatherCast" : "sakuraFanCast"});
      return;
    }
    if (h.phase === "active") {
      const alive = stepBlades(h.shots, h.speed, h.r, h.damage, h.kind, p, dt, options, h, result);
      // Agile quick sidestep right after casting so Hanatengu never plays like a turret.
      if (h.t >= F.sidestepDelay && h.sideT < F.sidestepDur) {
        const chunk = Math.min(dt, F.sidestepDur - h.sideT);
        h.sideT += chunk;
        const spd = F.sidestepDist / F.sidestepDur;
        const moved = slideEntity(e, Math.cos(h.sideDir) * spd, Math.sin(h.sideDir) * spd, chunk, options);
        e.walking = moved;
        e.trialPose = {lean: Math.cos(h.sideDir) * .2, squash: .96};
      } else {
        e.walking = false;
        e.trialPose = {lean: 0, squash: 1};
      }
      if (alive === 0 && h.sideT >= F.sidestepDur) {
        h.phase = "recovery"; h.t = 0; h.duration = F.recovery; e.pose = "idle";
      }
      return;
    }
    e.slamRecoverT = Math.max(0, h.duration - h.t);
    if (h.t >= h.duration) {
      delete e.hazard; e.slamT = e.slamRecoverT = 0;
      e.attackCd = h.rage ? V3.rageCooldown : V3.cooldown;
      result.finished = true;
    }
  }

  // --- Move 3: Phantom Sakura Triad (Requirements 8 & 9 + V4.2 reachable split) -
  // 3 visually identical tengus move independently for ~5s and fire 2 waves of
  // 3-direction wind blades. All 3 damage the player; only the real body can be
  // damaged by the player (hitting fake clones whiffs cleanly).
  function routeToSpot(origin, target, options) {
    const blocked = options?.escapeBlocked;
    if (typeof blocked === "function" && blocked(target.x, target.y, BODY_R)) return null;
    if (pathClear(origin, target, BODY_R, options)) {
      return {target, waypoint: null, direct: true};
    }
    const dx = target.x - origin.x, dy = target.y - origin.y;
    const len = Math.hypot(dx, dy) || 1;
    const mx = (origin.x + target.x) * .5, my = (origin.y + target.y) * .5;
    const px = -dy / len, py = dx / len;
    for (const off of [125, -125, 195, -195]) {
      const mid = {x: mx + px * off, y: my + py * off};
      if (typeof blocked === "function" && blocked(mid.x, mid.y, BODY_R)) continue;
      if (pathClear(origin, mid, BODY_R, options) && pathClear(mid, target, BODY_R, options)) {
        return {target, waypoint: mid, direct: false};
      }
    }
    return null;
  }

  function phantomSpots(e, p, options) {
    const P = V3.phantom, footY = options.bossVisualFootOffsetY || 0;
    const origin = {x: e.x, y: e.y};
    const baseA = aim(p, footOf(e, footY));
    let detourPick = null;
    for (const rad of [P.orbitRadius, 190, 160, 255]) {
      for (const rot of [0, .35, -.35, .7, -.7, 1.05]) {
        const routed = [];
        let allDirect = true;
        for (let i = 0; i < 3; i++) {
          const a = baseA + rot + i * (Math.PI * 2 / 3);
          const cand = {x: p.x + Math.cos(a) * rad, y: p.y + Math.sin(a) * rad - footY};
          const r = routeToSpot(origin, cand, options);
          if (!r) break;
          if (!r.direct) allDirect = false;
          routed.push(r);
        }
        if (routed.length === 3) {
          if (allDirect) return routed;
          if (!detourPick) detourPick = routed;
        }
      }
    }
    if (detourPick) return detourPick;
    // Fallback when boxed near a shrine/cliff: fan out along 3 well-separated clear rays from Hanatengu.
    const toP = aim(origin, {x: p.x, y: p.y - footY});
    const fan = [];
    const probes = [];
    for (let k = 0; k < 16; k++) {
      const a = toP + k * (Math.PI * 2 / 16);
      const cl = clipRay(origin, a, 220, BODY_R, options, 8);
      if (cl >= 110) {
        const distOut = Math.min(cl, 190);
        const pt = {x: origin.x + Math.cos(a) * distOut, y: origin.y + Math.sin(a) * distOut};
        probes.push({target: pt, waypoint: null, direct: true, score: distOut - distance(pt, p) * .25});
      }
    }
    probes.sort((a, b) => b.score - a.score);
    for (const cand of probes) {
      if (fan.every(f => distance(f.target, cand.target) >= 120)) {
        fan.push(cand);
        if (fan.length === 3) return fan;
      }
    }
    return null;
  }

  function buildPhantomTriad(e, p, options, result, v4 = false) {
    const routed = phantomSpots(e, p, options);
    if (!routed) return null;
    const spots = routed.map(r => r.target);
    const waypoints = routed.map(r => r.waypoint);
    const rage = enraged(e), footY = options.bossVisualFootOffsetY || 0;
    const turn = (e.v3PhantomTurn || 0);
    e.v3PhantomTurn = turn + 1;
    const pick = typeof options.rng === "function" ? Math.floor(options.rng() * 3) : (turn * 2 + statsOf(e).breaks + 1) % 3;
    const realIndex = clamp(Number.isFinite(pick) ? pick : 0, 0, 2);

    const c1 = makeClone(e, e.x, e.y, 0);
    const c2 = makeClone(e, e.x, e.y, 1);
    e.v3Clones = [c1, c2];
    if (Array.isArray(options.enemies)) options.enemies.push(c1, c2);

    const actors = [null, null, null];
    actors[realIndex] = e;
    const fakeSlots = [0, 1, 2].filter(i => i !== realIndex);
    actors[fakeSlots[0]] = c1;
    actors[fakeSlots[1]] = c2;

    const starts = actors.map(a => ({x: a.x, y: a.y}));
    for (let i = 0; i < 3; i++) {
      actors[i].v3Move = {
        vx: 0, vy: 0, sign: i % 2 ? -1 : 1, cutT: .9 + i * .35, hops: i,
        escapeAng: null, escapeT: 0, escapeSign: i % 2 ? -1 : 1, stallT: 0,
        anchorX: actors[i].x, anchorY: actors[i].y, anchorT: 0
      };
    }
    statsOf(e).clones++;
    result.events.push({sound: v4 ? "sakuraV4CloneSplit" : "sakuraCloneSplit", burst: {x: e.x, y: e.y + footY, color: "#ffd8e4", n: 18}});

    return {
      trial: "enso", v4: !!v4, kind: "v3PhantomTriad", phase: "split", t: 0, duration: V3.phantom.splitDur,
      x: e.x, y: e.y + footY, reach: 640, footOffsetY: footY, rage,
      actors, realIndex, starts, targets: spots, waypoints,
      waveIndex: 0, wavePhase: "move", waveT: 0,
      telegraphs: [], shots: [], waveHit: false, r6CloneCap: R6_CLONE_CAP, r6Spawned: 0
    };
  }

  // --- Move 4 (V4 Signature): 疾風連影 (Gale Phantom Chain) -------------------
  // 4 rapid cross-screen locked-corridor blink-dashes (6 at half HP, ~380-550u)
  // with purely visual afterimages, zero mid-leg homing, obstacle clipping,
  // single feather drop & clear punish window.
  function buildChainLeg(e, p, options, legIndex, prevAngle, rage) {
    const C = V4.chain, footY = options.bossVisualFootOffsetY || 0;
    const origin = footOf(e, footY), bodyOrigin = {x: e.x, y: e.y};
    let baseA = aim(origin, p);
    // Avoid sticky 180-deg ping-pong on consecutive legs; weave wide sweeping X-cuts.
    if (legIndex > 0 && Number.isFinite(prevAngle) && Math.abs(turnTo(prevAngle + Math.PI, baseA)) < .30) {
      baseA += (legIndex % 2 ? 1 : -1) * .26;
    }
    const want = clamp(distance(origin, p) + C.overshoot, C.wantMin, C.wantMax);
    const tries = [0, .22, -.22, .44, -.44, .72, -.72, 1.05, -1.05, Math.PI / 2, -Math.PI / 2, 1.85, -1.85, Math.PI];
    let directSweep = null, wideSweep = null, longest = null;
    for (const off of tries) {
      const a = baseA + off;
      const len = clipRay(bodyOrigin, a, want, BODY_R, options);
      if (len < C.minLen) continue;
      const bodyEnd = {x: bodyOrigin.x + Math.cos(a) * len, y: bodyOrigin.y + Math.sin(a) * len};
      if (!pathClear(bodyOrigin, bodyEnd, BODY_R, options)) continue;
      const cand = {angle: a, len};
      if (!directSweep && Math.abs(off) <= .45 && len >= C.preferredMin) { directSweep = cand; break; }
      if (!wideSweep && len >= C.preferredMin) wideSweep = cand;
      if (!longest || len > longest.len) longest = cand;
    }
    const best = directSweep || wideSweep || longest;
    if (!best) return null;
    const endFoot = {x: origin.x + Math.cos(best.angle) * best.len, y: origin.y + Math.sin(best.angle) * best.len};
    const warnBase = legIndex === 0
      ? (rage ? C.ragePrepare : C.prepare)
      : (rage ? C.rageLegWarn : C.legWarn);
    const onLane = segmentDistance(p, origin, endFoot) <= C.r + PLAYER_R + 8;
    const warn = onLane && (options.playerWalkSpeed ?? 230) < 200 ? Math.max(warnBase, C.extLegWarn) : warnBase;
    return {
      index: legIndex,
      startX: origin.x, startY: origin.y, endX: endFoot.x, endY: endFoot.y,
      angle: best.angle, length: best.len, travelled: 0,
      warn, speed: rage ? C.rageSpeed : C.speed, r: C.r, damage: C.damage,
      hit: false, nextGhostAt: best.len * .16
    };
  }

  function buildPhantomChain(e, p, options, result) {
    const C = V4.chain, rage = enraged(e), footY = options.bossVisualFootOffsetY || 0;
    const first = buildChainLeg(e, p, options, 0, null, rage);
    if (!first) return null;
    statsOf(e).chains++;
    result.events.push({sound: "sakuraV4ChainWarn", burst: {x: e.x, y: e.y + footY, color: "#ffd8e4", n: 10}});
    return {
      trial: "enso", v4: true, kind: "v4PhantomChain", phase: "legWarn", t: 0, duration: first.warn,
      x: first.startX, y: first.startY, reach: 640, footOffsetY: footY, rage,
      totalLegs: rage ? C.rageLegs : C.legs,
      legIndex: 0, leg: first, completedLegs: 0, featherDropped: false
    };
  }

  function finishPhantomChain(e, h, p, options, result) {
    const C = V4.chain;
    const endFoot = footOf(e, h.footOffsetY);
    if (!h.featherDropped) {
      h.featherDropped = true;
      const fromX = h.leg?.startX ?? h.x, fromY = h.leg?.startY ?? h.y;
      dropFeather(e, endFoot.x, endFoot.y, fromX, fromY, h.leg?.angle ?? e.faceAng, options, result);
    }
    h.phase = "recovery"; h.t = 0; h.duration = h.rage ? C.rageRecovery : C.recovery;
    h.x = endFoot.x; h.y = endFoot.y;
    e.pose = "idle"; e.walking = false;
    e.slamT = 0; e.slamRecoverT = h.duration;
  }

  function stepPhantomChain(e, h, p, dt, options, result) {
    const leg = h.leg;
    h.t += dt;
    if (h.phase === "legWarn") {
      e.slamT = Math.max(0, h.duration - h.t);
      e.faceAng = leg.angle;
      e.pose = "idle"; e.walking = false;
      const u = clamp(h.t / (h.duration || 1), 0, 1);
      e.trialPose = {lean: -Math.cos(leg.angle) * .18 * u, squash: 1 - .16 * u};
      if (h.t < h.duration) return;
      h.phase = "legDash"; h.t = 0; h.duration = leg.length / leg.speed; e.slamT = 0;
      e.pose = "attack"; e.attackT = .22;
      pushAfterimage(e, e.x, e.y, h.footOffsetY, leg.angle, leg.angle);
      result.events.push({sound: "sakuraV4DashCast", soundArg: h.legIndex});
      return;
    }
    if (h.phase === "legDash") {
      const slow = Number.isFinite(options.speed) && e.speed > 0 ? clamp(options.speed / e.speed, .45, 1) : 1;
      const move = Math.min(leg.speed * slow * dt, Math.max(0, leg.length - leg.travelled));
      const steps = Math.max(1, Math.ceil(move / 10)), stride = move / steps;
      const dx = Math.cos(leg.angle), dy = Math.sin(leg.angle);
      let stopped = false;
      for (let i = 0; i < steps; i++) {
        const prevFoot = footOf(e, h.footOffsetY);
        const nx = e.x + dx * stride, ny = e.y + dy * stride;
        if (options.escapeBlocked(nx, ny, BODY_R, e.x, e.y)) { stopped = true; break; }
        e.x = nx; e.y = ny; leg.travelled += stride;
        if (leg.travelled >= leg.nextGhostAt) {
          pushAfterimage(e, e.x, e.y, h.footOffsetY, leg.angle, leg.angle);
          leg.nextGhostAt += leg.length * .24;
        }
        const curFoot = footOf(e, h.footOffsetY);
        // Single hit per leg; afterimages are purely visual and NEVER damage the player.
        if (!leg.hit && segmentDistance(p, prevFoot, curFoot) <= leg.r + PLAYER_R) {
          leg.hit = true;
          result.hit = {kind: h.kind, damage: leg.damage, x: curFoot.x, y: curFoot.y};
        }
      }
      e.faceAng = leg.angle;
      e.walking = true;
      e.trialPose = {lean: Math.cos(leg.angle) * .28, squash: .88};
      const curFoot = footOf(e, h.footOffsetY);
      h.x = curFoot.x; h.y = curFoot.y;
      if (stopped || leg.travelled >= leg.length - .5) {
        h.completedLegs++;
        statsOf(e).chainLegs++;
        addWake(e, leg.startX, leg.startY, curFoot.x, curFoot.y, p, {visualOnly: true});
        result.events.push({burst: {x: curFoot.x, y: curFoot.y, color: "#ffd8e4", n: 6}});
        h.legIndex++;
        if (h.legIndex < h.totalLegs) {
          const next = buildChainLeg(e, p, options, h.legIndex, leg.angle, h.rage);
          if (next) {
            h.leg = next;
            h.phase = "legWarn"; h.t = 0; h.duration = next.warn;
            h.x = next.startX; h.y = next.startY;
            e.slamT = next.warn;
            return;
          }
        }
        finishPhantomChain(e, h, p, options, result);
      }
      return;
    }
    // Generous post-chain counterattack / punish window!
    e.slamRecoverT = Math.max(0, h.duration - h.t);
    const breath = Math.sin(h.t * 10);
    e.trialPose = {lean: .06 * breath, squash: .92 + .04 * breath};
    if (h.t >= h.duration) {
      delete e.hazard; e.slamT = e.slamRecoverT = 0;
      e.trialPose = {lean: 0, squash: 1};
      e.attackCd = h.rage ? V3.rageCooldown : V3.cooldown;
      result.finished = true;
    }
  }

  function stepPhantomTriad(e, h, p, dt, options, result) {
    const P = V3.phantom;
    h.t += dt;
    r6ProcessPending(e, h, p, options, result);
    // Update whiff shimmer decay on clones (kept subtle & brief).
    for (const a of h.actors) {
      if (a.whiffT > 0) a.whiffT = Math.max(0, a.whiffT - dt);
      if (a.trialClone && a.attackT > 0) {
        a.attackT = Math.max(0, a.attackT - dt);
        if (a.attackT === 0 && a.pose === "attack") a.pose = "idle";
      }
    }
    if (h.phase === "split") {
      const u = clamp(h.t / h.duration, 0, 1);
      const ease = 1 - (1 - u) ** 2;
      for (let i = 0; i < 3; i++) {
        const a = h.actors[i];
        const s = h.starts[i], tPt = h.targets[i], wp = h.waypoints?.[i];
        let tx, ty;
        if (wp) {
          // Two-leg smooth detour around an intervening shrine/rock so clones never slam into the same wall.
          const m = 1 - ease;
          tx = m * m * s.x + 2 * m * ease * wp.x + ease * ease * tPt.x;
          ty = m * m * s.y + 2 * m * ease * wp.y + ease * ease * tPt.y;
        } else {
          tx = s.x + (tPt.x - s.x) * ease;
          ty = s.y + (tPt.y - s.y) * ease;
        }
        const dx = tx - a.x, dy = ty - a.y;
        slideEntity(a, dx / (dt || 1 / 60), dy / (dt || 1 / 60), dt, options);
        a.faceAng = aim(footOf(a, h.footOffsetY), p);
        a.walking = true;
        a.trialPose = {lean: Math.cos(a.faceAng) * .16 * (1 - u), squash: .94 + .06 * u};
      }
      if (u > 0.35) resolveTriadOverlap(h.actors, dt, options, 84);
      if (h.t >= h.duration) {
        h.phase = "active"; h.t = 0; h.duration = P.duration;
      }
      return;
    }
    if (h.phase === "active") {
      // Check wave state machine: 2 waves of 3-direction attacks from all 3 tengus.
      if (h.wavePhase === "move" && h.waveIndex < P.waveStarts.length && h.t >= P.waveStarts[h.waveIndex]) {
        h.wavePhase = "telegraph"; h.waveT = 0; h.telegraphs = [];
        for (const a of h.actors) {
          const origin = footOf(a, h.footOffsetY);
          const center = aim(origin, p);
          a.faceAng = center;
          for (const off of [-P.spread, 0, P.spread]) {
            const ang = center + off;
            h.telegraphs.push({
              actor: a, x: origin.x, y: origin.y, angle: ang,
              limit: clipRay(origin, ang, P.bladeReach, 8, options)
            });
          }
        }
        result.events.push({sound: h.v4 ? "sakuraV4FanWarn" : "sakuraFanWarn"});
      } else if (h.wavePhase === "telegraph") {
        h.waveT += dt;
        // Keep telegraph rays anchored to each tengu's locked start point & angle.
        if (h.waveT >= P.waveWarn) {
          h.wavePhase = "move"; h.waveT = 0; h.waveIndex++;
          h.waveHit = false;
          for (const a of h.actors) { a.pose = "attack"; a.attackT = .28; }
          for (const ray of h.telegraphs) {
            h.shots.push({
              x: ray.x, y: ray.y, angle: ray.angle, limit: ray.limit, travelled: 0, dead: false
            });
          }
          h.telegraphs = [];
          result.events.push({sound: h.v4 ? "sakuraV4FeatherCast" : "sakuraFanCast"});
        }
      }

      // Move all 3 identical tengus independently (slow slightly during telegraph for clear reads).
      const baseSpeed = h.rage ? P.rageMoveSpeed : P.moveSpeed;
      const moveSpeed = h.wavePhase === "telegraph" ? baseSpeed * .24 : baseSpeed;
      for (let i = 0; i < h.actors.length; i++) {
        const a = h.actors[i];
        steerAgile(a, p, dt, options, moveSpeed, {
          ringMin: P.playerSpacing, ringMax: 290, peers: h.actors, seed: i, sign: i % 2 ? -1 : 1
        });
        if (h.wavePhase === "telegraph") a.faceAng = aim(footOf(a, h.footOffsetY), p);
      }
      resolveTriadOverlap(h.actors, dt, options, h.wavePhase === "telegraph" ? 72 : 86);

      // Step all active blades from all 3 tengus (every tengu's blades damage the player!).
      if (h.shots.length) {
        const hitBox = {hit: h.waveHit};
        const spd = h.rage ? P.rageBladeSpeed : P.bladeSpeed;
        stepBlades(h.shots, spd, P.bladeR, P.damage, h.kind, p, dt, options, hitBox, result);
        h.waveHit = hitBox.hit;
        h.shots = h.shots.filter(s => !s.dead);
      }

      // Keep hazard anchor near real boss for view culling.
      h.x = e.x; h.y = e.y + h.footOffsetY;

      if (h.t >= h.duration && !h.shots.length && h.wavePhase !== "telegraph") {
        for (const c of e.v3Clones || []) result.events.push({burst: {x: c.x, y: c.y, color: "#ffd8e4", n: 12}});
        clearClones(e, options.enemies);
        h.phase = "recovery"; h.t = 0; h.duration = P.recovery;
        e.pose = "idle";
      }
      return;
    }
    e.slamRecoverT = Math.max(0, h.duration - h.t);
    if (h.t >= h.duration) {
      delete e.hazard; e.slamT = e.slamRecoverT = 0;
      e.attackCd = h.rage ? V3.rageCooldown : V3.cooldown;
      result.finished = true;
    }
  }

  // --- Enso bound pose helper --------------------------------------------------
  function boundPose(e) {
    const h = e.hazard;
    if (!h || h.kind !== "trialEnso") return;
    const side = Math.cos(h.pull ?? e.faceAng ?? 0) < 0 ? -1 : 1, u = clamp(h.t / (h.duration || 1), 0, 1);
    if (h.phase === "bind") e.trialPose = {lean: .08 * Math.sin(h.t * 54), squash: 1 - .12 * u};
    else if (h.phase === "fall") {
      const down = Math.min(1, h.t / .16) * (h.last ? 1 : clamp((h.duration - h.t) / .28, 0, 1));
      e.trialPose = {lean: -side * (h.last ? .5 : .34) * down + .03 * Math.sin(h.t * 9), squash: 1 - (h.last ? .24 : .16) * down};
    } else if (h.phase === "strain") {
      const warnBoost = h.blastWarned ? .08 * Math.sin(h.t * 68) : 0;
      e.trialPose = {lean: side * (.12 + .18 * u) + .04 * Math.sin(h.t * 48), squash: 1.03 + .05 * Math.sin(h.t * 24) + warnBoost};
    } else {
      e.trialPose = {lean: 0, squash: 1 + .14 * Math.sin(Math.PI * u)};
    }
  }


  function clearRainState(e) {
    if (!e) return;
    delete e.rainLift;
    delete e.rainAlpha;
    delete e.invulnerable;
    delete e.untargetable;
    delete e.trialPose;
    if (e.pose === "attack") e.pose = "idle";
  }

  // --- Start next V3/V4 move ---------------------------------------------------
  const rainOrder = Object.freeze([...V4.order,"rain"]);
  function startNextMove(e, p, options, result, v4) {
    const order = v4 ? (rainBalance && root.TENGU_RAIN ? rainOrder : V4.order) : V3.order;
    if (rainBalance && root.TENGU_RAIN && v4 && e.final && ((e.v3Turn || 0) % order.length === order.length-1) && Math.hypot(e.x - p.x, e.y + (options.bossVisualFootOffsetY || 0) - p.y) <= 560) {
      const rh = root.TENGU_RAIN.build(e, p, options);
      if (rh) {
        e.v3Turn = (e.v3Turn || 0) + 1; e.hazard = rh; e.slamT = rh.crouchDur + rh.ascendDur; e.slamRecoverT = 0;
        e.rainAlpha=0; result.started = true; return true;
      }
    }
    const turn = e.v3Turn || 0;
    const distP = distance(foot(e, options), p);
    for (let tries = 0; tries < order.length; tries++) {
      const kind = order[(turn + tries) % order.length];
      let h = null;
      if (kind === "galeDash" && distP <= V3.dash.range) h = buildDash(e, p, options, 0, v4);
      else if (kind === "featherFan" && distP <= V3.fan.range) h = buildFan(e, p, options, v4);
      else if (kind === "phantomChain" && distP <= V4.chain.range) h = buildPhantomChain(e, p, options, result);
      else if (kind === "phantomTriad") h = buildPhantomTriad(e, p, options, result, v4);
      if (h) {
        e.v3Turn = turn + tries + 1;
        e.hazard = h;
        e.slamT = h.duration;
        e.slamRecoverT = 0;
        if (kind === "galeDash") result.events.push({sound: v4 ? "sakuraV4RushWarn" : "sakuraRushWarn"});
        else if (kind === "featherFan") result.events.push({sound: v4 ? "sakuraV4FanWarn" : "sakuraFanWarn"});
        result.started = true;
        return true;
      }
    }
    return false;
  }

  // --- Main step entry ---------------------------------------------------------
  function step(e, p, dt, options, config, base) {
    if (!ownsCombat(e, config)) return base();
    if (e.hp <= 0) { reset(e, options?.enemies); return {hit: null, started: false, finished: false, events: []}; }
    if (!p || !(dt > 0) || typeof options?.escapeBlocked !== "function") return base();

    const result = {hit: null, started: false, finished: false, events: []};
    if (options.paused) return result;
    const v4 = isV4(e, config);
    e.trialMode = config.id;
    statsOf(e);
    stepAfterimages(e, dt);

    // 1. Bound Enso state owns everything (no wakes or attacks while sealed).
    if (e.hazard?.kind === "trialEnso") {
      struggle(e, p, dt, options, result);
      boundPose(e);
      return result;
    }

    // 2. Step Wind Wakes (V3: collectible; V4: pure visual) & V4 Single Fallen Feathers.
    stepWakes(e, p, dt, result);
    if (v4) stepFeathers(e, p, dt, result);

    // 3. Step active V3/V4 attack OR agile pursuit + launch next move.
    if (e.hazard?.trial === "enso") {
      if (e.hazard.kind === "v3GaleDash") stepGaleDash(e, e.hazard, p, dt, options, result);
      else if (e.hazard.kind === "v3FeatherFan") stepFeatherFan(e, e.hazard, p, dt, options, result);
      else if (e.hazard.kind === "v3PhantomTriad") stepPhantomTriad(e, e.hazard, p, dt, options, result);
      else if (e.hazard.kind === "v4PhantomChain") stepPhantomChain(e, e.hazard, p, dt, options, result);
      else if (e.hazard.kind === "v4FeatherRain") root.TENGU_RAIN.step(e, e.hazard, p, dt, result);
    } else {
      const slow = Number.isFinite(options.speed) && e.speed > 0 ? clamp(options.speed / e.speed, .25, 1) : 1;
      const moveSpd = (enraged(e) ? V3.rageWalkSpeed : V3.walkSpeed) * slow;
      const flank=options.flank?.(e,p,dt,options,moveSpd);
      if(!flank) steerAgile(e, p, dt, options, moveSpd, {seed: 0, sign: e.v3Move?.sign ?? 1});
      e.attackCd = Math.max(0, (e.attackCd || 0) - dt);
      if(e.attackCd===0 && flank!=='move' && flank!=='hold'){
        // If the body cannot fit through the attack lane, use the existing
        // locked, telegraphed crosswind instead of dashing into the wall.
        if(flank==='fan' && V4.order[(e.v3Turn||0)%(V4.order.length+1)]==='galeDash')e.v3Turn=(e.v3Turn||0)+1;
        startNextMove(e,p,options,result,v4);
      }
    }

    // 4. Hit check: taking a hit scatters active Borrowed Wind (silently, no text!).
    if (result.hit) {
      if (loseWind(e)) result.events.push({burst: {x: p.x, y: p.y, color: "#d8fff6", n: 10}});
      return result;
    }

    // 5. Drag Borrowed Wind trail & check Enso loop around the REAL Hanatengu.
    if (e.enso && !(e.hazard?.kind === "v4FeatherRain" && (e.rainLift || 0) > 40)) {
      dragWind(e, p, dt, options, result);
      if (e.hazard?.kind === "trialEnso") boundPose(e);
    }
    return result;
  }

  function reset(e, enemies) {
    if (!e) return;
    clearClones(e, enemies);
    delete e.enso;
    delete e.v3Wakes;
    delete e.v4Feathers;
    delete e.v4Afterimages;
    delete e.v3Move;
    clearRainState(e);
    delete e.trialMode;
    if (e.hazard?.trial) delete e.hazard;
    e.slamT = e.slamRecoverT = 0;
  }

  // --- presentation: shared V4 sumi-e WebP telegraph atlas + V3 static baked sprites ---
  // Single lightweight 1024x512 WebP (2 MiB GPU, zero per-frame uploads, zero text).
  const V4_ATLAS_PATH = "assets/img/stages/sakura-pass/bosses/sakura-tengu/sakura-tengu__telegraph-atlas.webp";
  const V4_CELLS = Object.freeze({
    laneBody:        Object.freeze({sx: 4,   sy: 0,   sw: 248, sh: 256}),
    laneCap:         Object.freeze({sx: 256, sy: 0,   sw: 256, sh: 256}),
    chevron:         Object.freeze({sx: 512, sy: 0,   sw: 256, sh: 256}),
    rayRibbon:       Object.freeze({sx: 768, sy: 0,   sw: 256, sh: 256}),
    aoeRing:         Object.freeze({sx: 0,   sy: 256, sw: 256, sh: 256}),
    aoeCharge:       Object.freeze({sx: 256, sy: 256, sw: 256, sh: 256}),
    fallenFeather:   Object.freeze({sx: 512, sy: 256, sw: 256, sh: 256}),
    afterimageSlash: Object.freeze({sx: 768, sy: 256, sw: 256, sh: 256})
  });
  const LANE_SCALE = 256 / 216, RAY_SCALE = 256 / 192, RING_SCALE = 256 / 216;
  let v4AtlasImg = null, v4AtlasRequested = false;
  function getV4Atlas() {
    if (v4AtlasImg?.naturalWidth) return v4AtlasImg;
    if (!v4AtlasRequested && typeof root.Image === "function") {
      v4AtlasRequested = true;
      const img = new root.Image();
      img.decoding = "async";
      img.src = V4_ATLAS_PATH + "?v=4.1";
      v4AtlasImg = img;
    }
    return v4AtlasImg?.naturalWidth ? v4AtlasImg : null;
  }

  const baked = new Map();
  function bake(key, w, h, paint) {
    if (baked.has(key)) return baked.get(key);
    if (!root.document?.createElement) return null;
    const canvas = root.document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    if (paint(canvas.getContext("2d")) === false) return null;
    baked.set(key, canvas);
    return canvas;
  }

  function v4CellFallback(name) {
    if (name === "laneBody" || name === "rayRibbon") {
      return bake("v4fb:" + name, 128, 128, g => {
        g.fillStyle = "rgba(214,54,48,0.18)"; g.fillRect(0, 10, 128, 108);
        g.strokeStyle = "#1e0c14"; g.lineWidth = 4;
        g.beginPath(); g.moveTo(0, 10); g.lineTo(128, 10); g.moveTo(0, 118); g.lineTo(128, 118); g.stroke();
      });
    }
    if (name === "laneCap") {
      return bake("v4fb:cap", 128, 128, g => {
        g.fillStyle = "rgba(214,54,48,0.18)";
        g.beginPath(); g.arc(64, 64, 54, -Math.PI / 2, Math.PI / 2); g.fill();
        g.strokeStyle = "#1e0c14"; g.lineWidth = 4;
        g.beginPath(); g.arc(64, 64, 54, -Math.PI / 2, Math.PI / 2); g.stroke();
      });
    }
    if (name === "chevron") {
      return bake("v4fb:chev", 96, 96, g => {
        g.strokeStyle = "#1e0c14"; g.lineWidth = 10;
        g.beginPath(); g.moveTo(28, 18); g.lineTo(66, 48); g.lineTo(28, 78); g.stroke();
        g.strokeStyle = "#ffd694"; g.lineWidth = 5;
        g.beginPath(); g.moveTo(28, 18); g.lineTo(66, 48); g.lineTo(28, 78); g.stroke();
      });
    }
    if (name === "aoeRing" || name === "aoeCharge") {
      return bake("v4fb:" + name, 160, 160, g => {
        g.strokeStyle = name === "aoeRing" ? "#1e0c14" : "#ff8a52"; g.lineWidth = 7;
        g.beginPath(); g.arc(80, 80, 68, 0, Math.PI * 2); g.stroke();
      });
    }
    if (name === "fallenFeather") {
      return bake("v4fb:feather", 128, 128, g => {
        g.strokeStyle = "#9efae0"; g.lineWidth = 5;
        g.beginPath(); g.arc(64, 64, 48, 0, Math.PI * 2); g.stroke();
      });
    }
    return bake("v4fb:slash", 128, 128, g => {
      g.strokeStyle = "#ffd8e4"; g.lineWidth = 8;
      g.beginPath(); g.arc(64, 64, 44, -1.1, 1.1); g.stroke();
    });
  }

  function blade(tint, alpha) {
    const img = root.SAKURA_ART?.windBlade, r = img?.sakuraSourceRect;
    if (!img?.naturalWidth || !r) return null;
    return bake(`blade:${tint}:${alpha}`, 180, 75, g => {
      g.drawImage(img, r.sx, r.sy, r.sw, r.sh, 0, 0, 180, 75);
      g.globalCompositeOperation = "source-atop"; g.globalAlpha = alpha;
      g.fillStyle = tint; g.fillRect(0, 0, 180, 75);
    });
  }

  const wash = tint => bake("wash:" + tint, 64, 64, g => {
    const glow = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    glow.addColorStop(0, tint); glow.addColorStop(.58, tint); glow.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = glow; g.fillRect(0, 0, 64, 64);
  });

  const sigil = tint => {
    const img = root.SAKURA_ART?.rootWarning, r = img?.sakuraSourceRect;
    if (img?.naturalWidth && r) {
      return bake("seal:" + tint, 160, 160, g => {
        g.drawImage(img, r.sx, r.sy, r.sw, r.sh, 0, 0, 160, 160);
        g.globalCompositeOperation = "source-atop"; g.globalAlpha = .68;
        g.fillStyle = tint; g.fillRect(0, 0, 160, 160);
      });
    }
    return bake("seal-fb:" + tint, 160, 160, g => {
      g.strokeStyle = "#24131a"; g.lineWidth = 10;
      g.beginPath(); g.arc(80, 80, 64, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = tint; g.lineWidth = 5;
      g.beginPath(); g.arc(80, 80, 64, 0, Math.PI * 2); g.stroke();
    });
  };

  // Bold ink-outlined brush directional arrow (zero text!).
  const arrow = tint => bake("arrow:" + tint, 96, 96, g => {
    g.lineJoin = "round"; g.lineCap = "round";
    g.beginPath();
    g.moveTo(16, 26); g.lineTo(54, 26); g.lineTo(54, 12);
    g.lineTo(86, 48); g.lineTo(54, 84); g.lineTo(54, 70); g.lineTo(16, 70);
    g.closePath();
    g.lineWidth = 11; g.strokeStyle = "#24131a"; g.stroke();
    g.fillStyle = tint; g.fill();
  });

  // V3 exact-radius danger boundary ring & shockwave ring.
  const ring = (stroke, fill, dashed = false) => bake(`ring:${stroke}:${fill}:${dashed ? 1 : 0}`, 192, 192, g => {
    if (fill) {
      g.fillStyle = fill;
      g.beginPath(); g.arc(96, 96, 88, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = "#24131a"; g.lineWidth = 10;
    if (dashed) g.setLineDash([16, 10]);
    g.beginPath(); g.arc(96, 96, 88, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = stroke; g.lineWidth = 5;
    g.beginPath(); g.arc(96, 96, 88, 0, Math.PI * 2); g.stroke();
  });

  const disc = tint => bake("disc:" + tint, 128, 128, g => {
    const gr = g.createRadialGradient(64, 64, 8, 64, 64, 62);
    gr.addColorStop(0, "rgba(255,95,70,0.06)");
    gr.addColorStop(.72, tint);
    gr.addColorStop(1, "rgba(255,70,50,0.52)");
    g.fillStyle = gr;
    g.beginPath(); g.arc(64, 64, 62, 0, Math.PI * 2); g.fill();
  });

  function stamps(e, elapsed, player) {
    const out = [], h = e.hazard?.trial === "enso" ? e.hazard : null, w = e.enso;
    const v4Mode = isV4(e) || !!h?.v4;
    const atlas = v4Mode ? getV4Atlas() : null;
    const put = (image, x, y, width, extra = {}) => {
      if (!image) return;
      const ih = image.naturalHeight || image.height || 1, iw = image.naturalWidth || image.width || 1;
      out.push({
        image, x, y, w: width, h: extra.h ?? (width * ih / iw),
        angle: 0, alpha: 1, upright: false, lift: 0, scaleX: 1, white: 0, ...extra
      });
    };
    const putCell = (cellName, x, y, width, height, extra = {}) => {
      if (atlas) {
        const c = V4_CELLS[cellName];
        out.push({
          image: atlas, sx: c.sx, sy: c.sy, sw: c.sw, sh: c.sh, cell: cellName,
          x, y, w: width, h: height, angle: 0, alpha: 1, upright: false, lift: 0, scaleX: 1, white: 0, ...extra
        });
      } else {
        const fb = v4CellFallback(cellName);
        if (fb) out.push({
          image: fb, cell: cellName, x, y, w: width, h: height,
          angle: 0, alpha: 1, upright: false, lift: 0, scaleX: 1, white: 0, ...extra
        });
      }
    };
    // Exact-hitbox sumi-e capsule corridor (laneBody + caps + charge wave + high-contrast chevrons + late glow).
    const putCorridor = (ax, ay, bx, by, angle, length, r, charge, elapsedT, alphaMul = 1) => {
      const bandH = r * 2 * LANE_SCALE;
      const mx = (ax + bx) * .5, my = (ay + by) * .5;
      const late = clamp((charge - .62) / .38, 0, 1);
      const baseAlpha = clamp((.76 + .24 * charge) * alphaMul, 0, 1);
      putCell("laneBody", mx, my, Math.max(4, length), bandH, {angle, alpha: baseAlpha});
      putCell("laneCap", bx, by, bandH, bandH, {angle, alpha: baseAlpha});
      putCell("laneCap", ax, ay, bandH, bandH, {angle: angle + Math.PI, alpha: baseAlpha});
      // FFXIV/Hades-style progressive charge wave filling along the corridor.
      if (charge > .04) {
        const fillLen = Math.max(4, length * charge);
        const fx = ax + Math.cos(angle) * (fillLen * .5), fy = ay + Math.sin(angle) * (fillLen * .5);
        putCell("laneBody", fx, fy, fillLen, bandH * .94, {angle, alpha: (.28 + .42 * charge) * alphaMul});
      }
      // Late-charge warm-white/vermilion-gold luminosity surge (last 38% of windup).
      if (late > 0) {
        const glowA = (.20 + .46 * late) * alphaMul;
        putCell("laneBody", mx, my, Math.max(4, length), bandH, {angle, alpha: glowA, blend: "lighter", white: .30 * late});
        putCell("laneCap", bx, by, bandH, bandH, {angle, alpha: glowA, blend: "lighter", white: .30 * late});
      }
      // High-contrast marching directional chevrons along the corridor.
      const chevCount = Math.max(3, Math.floor(length / 92));
      const chevSize = r * 1.56;
      const shift = (elapsedT * 3.0) % 1;
      for (let i = 0; i < chevCount; i++) {
        const u = (i + shift) / chevCount;
        const cx = ax + Math.cos(angle) * length * u, cy = ay + Math.sin(angle) * length * u;
        const env = Math.sin(u * Math.PI);
        const ca = (.64 + .36 * env) * (.78 + .22 * charge) * alphaMul;
        putCell("chevron", cx, cy, chevSize, chevSize, {angle, alpha: ca});
        if (late > 0) putCell("chevron", cx, cy, chevSize * 1.06, chevSize * 1.06, {angle, alpha: (.25 + .45 * late) * env * alphaMul, blend: "lighter", white: .35 * late});
      }
      // Terminus focal seal showing exact landing stop point.
      putCell("afterimageSlash", bx, by, r * 2.3, r * 2.3, {angle, alpha: (.42 + .52 * charge) * alphaMul});
    };
    // Exact-hitbox slender calligraphic trajectory ribbon for Feather Fan & Phantom Triad.
    const putRay = (ox, oy, angle, limit, r, charge, elapsedT, alphaMul = 1) => {
      const bandH = r * 2 * RAY_SCALE;
      const cx = ox + Math.cos(angle) * (limit * .5), cy = oy + Math.sin(angle) * (limit * .5);
      const late = clamp((charge - .62) / .38, 0, 1);
      putCell("rayRibbon", cx, cy, Math.max(12, limit), bandH, {angle, alpha: clamp((.72 + .28 * charge) * alphaMul, 0, 1)});
      if (charge > .08) {
        const cLen = Math.max(12, limit * charge);
        putCell("rayRibbon", ox + Math.cos(angle) * (cLen * .5), oy + Math.sin(angle) * (cLen * .5),
          cLen, bandH * .88, {angle, alpha: (.24 + .38 * charge) * alphaMul});
      }
      if (late > 0) {
        putCell("rayRibbon", cx, cy, Math.max(12, limit), bandH, {angle, alpha: (.22 + .44 * late) * alphaMul, blend: "lighter", white: .34 * late});
      }
      // Two marching directional chevrons along each ray for unmistakable direction on bright HD-2D terrain.
      const shift = (elapsedT * 2.2) % 1;
      for (let i = 0; i < 2; i++) {
        const chevU = .14 + ((i * .5 + shift * .5) % 1) * .74;
        const px = ox + Math.cos(angle) * limit * chevU, py = oy + Math.sin(angle) * limit * chevU;
        const env = Math.sin(chevU * Math.PI);
        putCell("chevron", px, py, r * 2.35, r * 2.35, {angle, alpha: (.68 + .32 * charge) * (.7 + .3 * env) * alphaMul});
        if (late > 0) putCell("chevron", px, py, r * 2.45, r * 2.45, {angle, alpha: (.26 + .44 * late) * alphaMul, blend: "lighter", white: .36 * late});
      }
    };

    const beat = .5 + .5 * Math.sin(elapsed * 10);
    const ink = wash("rgba(20,12,28,.82)");

    // 1. Wind Wakes (V3: collectible bright ribbon; V4: softer purely visual motion ribbon).
    for (const wake of e.v3Wakes || []) {
      const fade = clamp(wake.left / (wake.visualOnly ? 1.2 : 1.0), 0, 1);
      const count = Math.max(3, Math.floor(wake.len / (wake.visualOnly ? 58 : 44)));
      const wakeBlade = blade(wake.visualOnly ? "#ffdde6" : "#b8fff0", wake.visualOnly ? .65 : .85);
      const wakeGlow = wake.visualOnly ? null : wash("rgba(90,235,205,.38)");
      for (let i = 0; i <= count; i++) {
        const u = (i / count + (elapsed * .75) % (1 / count)) % 1;
        const x = wake.ax + (wake.bx - wake.ax) * u;
        const y = wake.ay + (wake.by - wake.ay) * u;
        const env = Math.sin(u * Math.PI);
        if (wakeGlow) put(wakeGlow, x, y, 76 + beat * 10, {alpha: fade * (.42 + env * .35)});
        put(wakeBlade || ink, x, y, wake.visualOnly ? 68 : 86, {
          angle: wake.angle,
          alpha: fade * (wake.visualOnly ? (.22 + env * .26) : (.55 + env * .45)),
          guide: !wake.visualOnly
        });
      }
    }

    // 1b. Requirement 4 (V4): Single collectible Fallen Feather (zero text!).
    for (const f of e.v4Feathers || []) {
      const fade = clamp(f.left / 1.4, 0, 1);
      const pop = clamp(f.age / .18, 0, 1);
      const hover = Math.sin(elapsed * 5.2 + f.x * .02) * 5;
      const pulse = 1 + .08 * beat;
      const sz = (V4.feather.pickupR * 2.75) * (.65 + .35 * pop) * pulse;
      putCell("fallenFeather", f.x, f.y + hover * .35, sz, sz, {
        angle: Math.sin(elapsed * 2.4 + f.y * .02) * .12,
        alpha: fade * .96
      });
    }

    // 1c. Requirement 5 (V4): Purely visual fading afterimages from 疾風連影 (0 extra GPU textures!).
    const tenguGhost = v4Mode ? (root.ART?.sakura_tengu_attack || root.ART?.sakura_tengu_idle) : null;
    const ghostFrame = tenguGhost?.sakuraFrame;
    for (const ai of e.v4Afterimages || []) {
      const fade = clamp(ai.life / (ai.maxLife || .42), 0, 1);
      const footPtY = ai.y + (ai.footY || 0);
      putCell("afterimageSlash", ai.x, footPtY, 108, 108, {
        angle: ai.angle, alpha: fade * .58
      });
      if (tenguGhost?.naturalWidth && ghostFrame) {
        const aspect = ghostFrame[3] / (ghostFrame[2] || 1);
        const gw = 112;
        put(tenguGhost, ai.x, footPtY, gw, {
          sx: ghostFrame[0], sy: ghostFrame[1], sw: ghostFrame[2], sh: ghostFrame[3],
          h: gw * aspect, upright: true, lift: 4,
          scaleX: Math.cos(ai.faceAng) < 0 ? -1 : 1,
          angle: Math.cos(ai.faceAng) * .16,
          alpha: fade * .44, white: .42
        });
      }
    }

    // 2. Active Borrowed Wind trail & closing seal (zero text!).
    if (w) {
      const fade = clamp(w.left / 1.2, 0, 1), gold = !!w.ready;
      const wind = blade(gold ? "#ffd873" : "#d8fff6", .85);
      const line = player ? [...w.trail, player] : w.trail;
      let carry = 0;
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1], b = line[i];
        carry += distance(a, b);
        if (carry < 26) continue;
        carry = 0;
        const angle = Math.atan2(b.y - a.y, b.x - a.x), old = clamp((i + 6) / 14, .35, 1);
        put(ink, b.x, b.y, 60, {alpha: fade * old * .85});
        put(wind, b.x, b.y, 76, {angle, alpha: fade * old, guide: true});
      }
      if (w.ready) {
        put(sigil("#ffd873"), w.ready.x, w.ready.y, 96 + beat * 18, {angle: elapsed * 2.2, alpha: fade, guide: true});
      }
      const at = player || tail(w), u = clamp(w.wake.t / .35, 0, 1);
      for (let i = 0; i < 3; i++) {
        const v = clamp(u * 1.4 - i * .2, 0, 1), sway = Math.sin(v * Math.PI) * 34;
        if (u < 1) {
          put(blade("#c8fff3", .55), w.wake.x + (at.x - w.wake.x) * v, w.wake.y + (at.y - w.wake.y) * v - sway, 104 - i * 16,
            {angle: Math.atan2(at.y - w.wake.y, at.x - w.wake.x), alpha: .92, guide: true});
        } else {
          put(blade(gold ? "#ffd873" : "#d8fff6", .55), at.x, at.y, 76 - i * 10,
            {angle: elapsed * 10 + i * 2.1, alpha: .68 * fade, guide: true});
        }
      }
    }

    // 3. Attack telegraphs & active blades (V4: refined sumi-e atlas; V3: preserved baseline).
    if (h && h.kind === "v3GaleDash") {
      if (h.phase === "telegraph") {
        if (h.v4) {
          const charge = clamp(h.t / (h.duration || 1), 0, 1);
          putCorridor(h.x, h.y, h.endX, h.endY, h.angle, h.length, h.r, charge, elapsed, 1);
        } else {
          const warnBlade = blade("#ff8570", .85);
          const count = Math.max(3, Math.ceil(h.length / 64));
          const shift = (elapsed * 3.2) % 1;
          for (let i = 0; i < count; i++) {
            const u = (i + shift) / count;
            const x = h.x + Math.cos(h.angle) * h.length * u;
            const y = h.y + Math.sin(h.angle) * h.length * u;
            put(ink, x, y, 54, {alpha: .55});
            put(warnBlade, x, y, 78, {angle: h.angle, alpha: .75, guide: true});
          }
        }
      } else if (h.phase === "active") {
        const cur = footOf(e, h.footOffsetY);
        if (h.v4) putCell("afterimageSlash", cur.x, cur.y, h.r * 3.1, h.r * 3.1, {angle: h.angle, alpha: .88, above: true});
        const fastBlade = blade("#ffe0c8", .8);
        for (let i = 2; i >= 0; i--) {
          const back = Math.min(h.travelled || 0, i * 34);
          put(fastBlade, cur.x - Math.cos(h.angle) * back, cur.y - Math.sin(h.angle) * back, 118, {angle: h.angle, alpha: 1 - i * .26, above: true});
        }
      }
    } else if (h && h.kind === "v3FeatherFan") {
      const liveBlade = blade("#fff2d6", .45);
      const charge = clamp(h.t / (h.duration || 1), 0, 1);
      if (h.phase === "telegraph" && h.v4) {
        putCell("afterimageSlash", h.x, h.y, 92 + 28 * charge, 92 + 28 * charge, {angle: h.angle, alpha: .42 + .38 * charge});
      }
      for (const s of h.shots || []) {
        if (h.phase === "telegraph") {
          if (h.v4) {
            putRay(h.x, h.y, s.angle, s.limit, h.r, charge, elapsed, .95);
          } else {
            const warnBlade = blade("#ff8570", .8);
            for (const u of [.28, .58, .86]) {
              put(warnBlade, h.x + Math.cos(s.angle) * s.limit * u, h.y + Math.sin(s.angle) * s.limit * u, 60, {angle: s.angle, alpha: .52});
            }
          }
        } else if (h.phase === "active" && !s.dead) {
          put(liveBlade, s.x, s.y, 82, {angle: s.angle, alpha: .95, above: true});
        }
      }
    } else if (h && h.kind === "v3PhantomTriad") {
      const liveBlade = blade("#ffe8f0", .4);
      const charge = clamp((h.waveT || 0) / (V3.phantom.waveWarn || 1), 0, 1);
      for (const ray of h.telegraphs || []) {
        if (h.v4) {
          putRay(ray.x, ray.y, ray.angle, ray.limit, V3.phantom.bladeR, charge, elapsed, .92);
        } else {
          const warnBlade = blade("#ff8570", .8);
          for (const u of [.28, .58, .86]) {
            put(warnBlade, ray.x + Math.cos(ray.angle) * ray.limit * u, ray.y + Math.sin(ray.angle) * ray.limit * u, 54, {angle: ray.angle, alpha: .50});
          }
        }
      }
      for (const s of h.shots || []) {
        if (!s.dead) put(liveBlade, s.x, s.y, 76, {angle: s.angle, alpha: .95, above: true});
      }
    } else if (h && h.kind === "v4PhantomChain") {
      const leg = h.leg;
      if (h.phase === "legWarn" && leg) {
        const charge = clamp(h.t / (h.duration || 1), 0, 1);
        putCorridor(leg.startX, leg.startY, leg.endX, leg.endY, leg.angle, leg.length, leg.r, charge, elapsed, 1);
      } else if (h.phase === "legDash" && leg) {
        const cur = footOf(e, h.footOffsetY);
        putCorridor(leg.startX, leg.startY, leg.endX, leg.endY, leg.angle, leg.length, leg.r, 1, elapsed, .35);
        putCell("afterimageSlash", cur.x, cur.y, leg.r * 3.4, leg.r * 3.4, {angle: leg.angle, alpha: .94, above: true});
        const fastBlade = blade("#ffe8f0", .78);
        put(fastBlade, cur.x, cur.y, 124, {angle: leg.angle, alpha: .92, above: true});
      } else if (h.phase === "recovery") {
        // Subtle punish-window exhaust shimmer at boss feet (zero text!).
        const leftFrac = clamp(1 - h.t / (h.duration || 1), 0, 1);
        put(sigil("#ffd873"), h.x, h.y, 134 + beat * 12, {angle: -elapsed * 1.4, alpha: .46 * leftFrac});
      }
    } else if (h && h.kind === "v4FeatherRain") {if(h.r5)return out;
    }

    // 4. Enso Binding, Suppression Arrows, & Escape Blast Telegraph.
    if (h && h.kind === "trialEnso") {
      const strain = h.phase === "strain";
      const escaping = h.phase === "escape";
      const gone = escaping ? 1 - clamp(h.t / h.duration, 0, 1) : 1;
      const shrink = h.phase === "bind" ? clamp(h.t / h.duration, 0, 1) ** 2 : 1;
      const count = 18;
      const rope = blade(strain && !h.held ? "#fff0d0" : "#ffc93c", .88);
      const length = h.loop.length;
      const centre = h.phase === "bind" ? 0 : Math.atan2(h.loop[0].y - h.y, h.loop[0].x - h.x);
      for (let i = 0; i < count; i++) {
        const q = h.loop[Math.floor(i * length / count)];
        const a = h.phase === "bind" ? Math.atan2(q.y - h.y, q.x - h.x) : centre + i * 2 * Math.PI / count;
        const bulge = strain ? Math.max(0, Math.cos(turnTo(h.pull, a))) ** 4 * 36 * clamp(h.t / h.duration, 0, 1) : 0;
        const r = (78 + bulge) * (2 - gone), ringPt = {x: h.x + r * Math.cos(a), y: h.y + r * Math.sin(a)};
        const x = q.x + (ringPt.x - q.x) * shrink, y = q.y + (ringPt.y - q.y) * shrink;
        put(ink, x, y, 46, {alpha: gone * .8});
        put(rope, x, y, 62, {angle: a + Math.PI / 2, alpha: gone, guide: h.phase === "bind"});
      }

      if (h.phase === "fall") {
        // Golden vulnerability aura (no text!).
        put(sigil("#ffd873"), h.x, h.y, 175 + beat * 16, {angle: -elapsed * 1.6, alpha: .75});
      }

      if (strain) {
        // Escape Blast AoE telegraph in final 0.85s of strain:
        // V4 uses airy exact-radius sumi-e aoeRing + expanding aoeCharge wave (no solid red blob!).
        if (h.blastWarned) {
          const charge = clamp((h.t - ENSO.blastWarnAt) / (ENSO.strain - ENSO.blastWarnAt), 0, 1);
          if (h.v4) {
            const late = clamp((charge - .60) / .40, 0, 1);
            const exactDiam = h.blastRadius * 2 * RING_SCALE;
            putCell("aoeRing", h.x, h.y, exactDiam, exactDiam, {angle: elapsed * .22, alpha: .88 + .12 * beat});
            if (late > 0) putCell("aoeRing", h.x, h.y, exactDiam, exactDiam, {angle: elapsed * .22, alpha: .42 * late, blend: "lighter", white: .30 * late});
            const waveDiam = exactDiam * (.16 + .84 * charge);
            putCell("aoeCharge", h.x, h.y, waveDiam, waveDiam, {angle: -elapsed * .65, alpha: .74 + .26 * charge});
            if (late > 0) putCell("aoeCharge", h.x, h.y, waveDiam, waveDiam, {angle: -elapsed * .65, alpha: .28 + .46 * late, blend: "lighter", white: .36 * late});
          } else {
            const diam = h.blastRadius * 2;
            put(ring("#ff4e3a", "rgba(214,48,36,0.14)", true), h.x, h.y, diam, {alpha: .72 + .28 * beat, guide: true});
            put(disc("rgba(255,84,54,0.34)"), h.x, h.y, diam * (.22 + .78 * charge), {alpha: .65 + .3 * charge});
            put(sigil("#ff5b42"), h.x, h.y, diam * (.45 + .55 * charge), {angle: elapsed * 3.5, alpha: .38 + .35 * charge});
          }
        }

        // Pure directional arrow chain pointing to suppression zone (zero text!).
        const {x, y} = h.post;
        const padTint = h.held ? "#6ef2c4" : "#ffd873";
        put(sigil(h.held ? "#6ef2c4" : "#ff9a7a"), x, y, 114 + beat * 14, {angle: elapsed * (h.held ? 4.5 : 1.5), alpha: 1, guide: true});
        if (h.held) {
          const progress = clamp(h.hold / ENSO.hold, 0, 1);
          put(ring("#6ef2c4", "rgba(110,242,196,0.22)"), x, y, 128 - 44 * progress, {alpha: .95, guide: true});
        }
        const march = (elapsed * 2.6) % 1;
        const arrImg = arrow(padTint);
        for (let i = 0; i < 3; i++) {
          const d = 36 + ((i + march) / 3) * (ENSO.post - 32);
          const ax = h.x + d * Math.cos(h.pull), ay = h.y + d * Math.sin(h.pull);
          put(arrImg, ax, ay, 42 + beat * 4, {angle: h.pull, alpha: .75 + .25 * Math.sin((i + march) / 3 * Math.PI), guide: true});
        }
        const perp = h.pull + Math.PI / 2;
        const bob = 46 + (1 - beat) * 10;
        put(arrImg, x + Math.cos(perp) * bob, y + Math.sin(perp) * bob, 34, {angle: perp + Math.PI, alpha: .9, guide: true});
        put(arrImg, x - Math.cos(perp) * bob, y - Math.sin(perp) * bob, 34, {angle: perp, alpha: .9, guide: true});
      }

      if (escaping) {
        const u = clamp(h.t / h.duration, 0, 1);
        if (h.v4) {
          const exactDiam = h.blastRadius * 2 * RING_SCALE * (.72 + .42 * u);
          putCell("aoeCharge", h.x, h.y, exactDiam, exactDiam, {angle: u * 2.4, alpha: (1 - u) * .95});
          putCell("aoeRing", h.x, h.y, exactDiam * 1.04, exactDiam * 1.04, {alpha: (1 - u) * .72});
        } else {
          const diam = h.blastRadius * 2 * (.55 + .62 * u);
          put(ring("#ff7256", "rgba(255,110,75,0.20)"), h.x, h.y, diam, {alpha: (1 - u) * .95, guide: true});
          put(sigil("#ffd873"), h.x, h.y, diam * .92, {angle: u * 4, alpha: (1 - u) * .75});
        }
      }
    }
    return out;
  }

  function draw(e, ctx, sink, elapsed, player, labels = false) {
    if (!(e.hp > 0) || (!e.enso && !e.v3Wakes?.length && !e.v4Feathers?.length && !e.v4Afterimages?.length && e.hazard?.trial !== "enso")) return;
    paintStamps(stamps(e, elapsed, player), e, ctx, sink, labels);
  }

  function paintStamps(rows, e, ctx, sink, labels, kind = "boss-trial") {
    for (const s of rows) {
      if (labels ? !s.above && !s.guide : s.above) continue;
      const alpha = labels && s.guide && !s.above ? s.alpha * .55 : s.alpha;
      if(s.cell && root.M7?.index){root.M7.inkCell(s);if(!s.alpha)continue;}
      const iw = s.image.naturalWidth || s.image.width || 1;
      const ih = s.image.naturalHeight || s.image.height || 1;
      const box = s.sw > 0
        ? {dx: -s.w / 2, dy: s.upright ? -s.h - s.lift : -s.h / 2, dw: s.w, dh: s.h,
           u: s.sx / iw, v: s.sy / ih, uw: s.sw / iw, vh: s.sh / ih}
        : {dx: -s.w / 2, dy: s.upright ? -s.h - s.lift : -s.h / 2, dw: s.w, dh: s.h};
      if (sink) {
        sink.sprite(null, s.x, s.y, s.y, s.image, box, {
          kind, phase: e.hazard?.phase || "wind", alpha, angle: s.angle,
          height: s.height ?? 0,
          scaleX: s.scaleX ?? 1, white: s.white ?? 0, blend: s.blend || null,
          pass: labels ? sink.Pass.air : s.upright ? sink.Pass.actor : sink.Pass.warning
        });
        continue;
      }
      const paint = () => {
        ctx.save(); ctx.globalAlpha *= alpha;
        if (s.blend) ctx.globalCompositeOperation = s.blend;
        ctx.translate(s.x, s.y - (s.height ? s.height * 0.8 : 0));
        if (s.scaleX && s.scaleX !== 1) ctx.scale(s.scaleX, 1);
        if (s.angle) ctx.rotate(s.angle);
        if (s.sw > 0) ctx.drawImage(s.image, s.sx, s.sy, s.sw, s.sh, box.dx, box.dy, box.dw, box.dh);
        else ctx.drawImage(s.image, box.dx, box.dy, box.dw, box.dh);
        ctx.restore();
      };
      if (s.upright) root.VIEWPORT.upright(ctx, s.x, s.y, paint); else paint();
    }
  }

  // W1–3 use the same source cells and ground projection as the final.
  // No animated canvas sheets. The caller keeps its safety pass until decode.
  function drawSakuraWarning(e, ctx, sink) {
    const h = e.hazard;
    if (!(e.bossIndex >= 0 && e.bossIndex < 3) || !h?.sakura || h.trial ||
        h.tengu || h.tenguLab || h.c3aArt || h.c3aV2Art) return false;
    const shaped = h.guardian || h.princess;
    const bloom = h.kind === "sakuraBloom";
    if (h.phase !== "telegraph" && !(bloom && h.phase === "active")) return false;
    if (shaped ? !h.shapes?.every(s => s.type === "circle" || s.type === "lane")
               : !bloom && h.kind !== "sakuraRush" && h.kind !== "sakuraFan") return false;
    const image = getV4Atlas();
    if (!image) return false;
    const rows = [];
    const cell = (name, x, y, w, height, angle, alpha) => {
      rows.push({image, ...V4_CELLS[name], x, y, w, h:height, angle, alpha});
    };
    const progress = clamp(h.t / h.duration, 0, 1);
    const circle = (x, y, r, u) => {
      const d = 2 * r * RING_SCALE, inner = d * (.16 + .84 * u);
      cell("aoeRing", x, y, d, d, 0, .9 + .1 * u);
      cell("aoeCharge", x, y, inner, inner, 0, .65 + .35 * u);
    };
    const lane = (x, y, angle, length, r) => {
      const dx = Math.cos(angle), dy = Math.sin(angle), d = 2 * r * LANE_SCALE;
      const alpha = .78 + .22 * progress;
      // A zero-travel strike still checks the starting point.
      if (length > 0) cell("laneBody", x + dx*length/2, y + dy*length/2, length, d, angle, alpha);
      cell("laneCap", x, y, d, d, angle + Math.PI, alpha);
      cell("laneCap", x + dx*length, y + dy*length, d, d, angle, alpha);
      const count = Math.ceil(length / 112), size = Math.min(length, r * 1.56);
      for (let i = 0; i < count; i++) {
        const along = length * (i + .3 + .4 * progress) / count;
        cell("chevron", x + dx*along, y + dy*along, size, size, angle, alpha);
      }
    };
    if (shaped) {
      // C1/C2 shape radii already test the player's centre.
      for (const s of h.shapes) {
        if (s.type === "circle") circle(s.x, s.y, s.r, progress);
        else lane(s.x, s.y, s.angle, s.length, s.r);
      }
    } else {
      const r = h.r + 18; // boss-sakura.js sweeps against the player radius.
      if (bloom) {
        for (const mark of h.marks) {
          const left = h.phase === "active" ? mark.delay - (h.activeTime ?? h.t)
            : h.duration - h.t + mark.delay;
          if (h.phase === "active" && left <= 0) continue;
          circle(mark.x, mark.y, r, clamp(1 - left / 1.02, 0, 1));
        }
      } else if (h.kind === "sakuraRush") lane(h.x, h.y, h.angle, h.length, r);
      else for (const shot of h.shots) lane(h.x, h.y, shot.angle, shot.limit ?? h.reach, r);
    }
    paintStamps(rows, e, ctx, sink, false, "sakura-warning");
    return true;
  }

  const api = Object.freeze({
    getV4Atlas, drawSakuraWarning, bake,
    TRIALS, FORMAL, V3, V4, ENSO, V4_ATLAS_PATH, V4_CELLS,
    supports, ownsCombat, step, reset, onCloneWhiff, loseWind, vulnerability, stamps, draw
  });
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.DEV_BOSS_TRIALS = api;
})(globalThis);
