"use strict";
// DEV Boss Lab only: one-mechanic trials layered over the shipped S3 final.
// Removing this file, its script tag and the `bossTrial` hooks in game.js and
// dev-boss-lab.js restores the shipped fight; nothing else reads it.
((root) => {
  const TRIALS = Object.freeze({
    windWrite: "寫風（五模型票選第一）",
    enso: "一筆圓相（Opus 原創）"
  });
  // Shared by both trials so the comparison is about the mechanic, not the prize.
  const BREAK = Object.freeze({duration: 4.5, multiplier: 1.3});
  const WALK = 230, PLAYER_R = 18, BODY_R = 52;

  const ENSO = Object.freeze({
    range: 420, tell: 1, lead: 380, wet: 220, contact: 34, damage: 10, minArc: 320, minArea: 7000,
    minRoundness: .03, reach: 24, sample: 10, bind: .9, miss: 1,
    calm: Object.freeze({from: .55, gain: .2, cap: 1.25, duration: 6.5}),
    rage: Object.freeze({from: .65, gain: .25, cap: 1.4, duration: 5.5})
  });
  const WIND = Object.freeze({
    range: 320, enter: 80, exit: 180, half: 44, slack: .9, minInvite: 2.4, maxInvite: 3.2,
    lock: .85, blow: .32, reach: 430, wide: 1.05, narrow: .6, standoff: 95, damage: 14, miss: 1.2
  });

  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const enraged = e => e.hp <= e.max * .5;
  const supports = e => e?.type === "boss" && e.stageId === "sakura-pass" && e.officialWaveBoss === true &&
    e.final === true && e.bossIndex === 3 && !e.dying && !e.clone && !e.isClone && !e.summon && !e.isSummon;
  const vulnerability = e => e?.hazard?.trial && e.hazard.phase === "recovery" && e.hazard.broken
    ? BREAK.multiplier : 1;
  const walkSpeed = options => clamp(options.playerWalkSpeed ?? WALK, 60, WALK);
  const statsOf = e => e.trialStats ||= {casts: 0, breaks: 0, hits: 0};

  function pathClear(from, to, r, options) {
    const n = Math.max(1, Math.ceil(distance(from, to) / 8));
    let prior = from;
    for (let i = 1; i <= n; i++) {
      const next = {x: from.x + (to.x - from.x) * i / n, y: from.y + (to.y - from.y) * i / n};
      if (options.escapeBlocked(next.x, next.y, r, prior.x, prior.y)) return false;
      prior = next;
    }
    return true;
  }

  function segmentDistance(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
  }
  function segmentsCross(a, b, c, d) {
    const side = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
  }

  const foot = (e, options) => ({x: e.x, y: e.y + (options.bossVisualFootOffsetY || 0)});

  // --- 一筆圓相 -------------------------------------------------------------
  function startEnso(e, p, options) {
    const origin = foot(e, options), gap = distance(origin, p), lead = Math.max(ENSO.lead, gap);
    if (gap > ENSO.range) return false;
    e.hazard = {trial: "enso", kind: "trialEnso", phase: "telegraph", t: 0, duration: ENSO.tell,
      x: origin.x, y: origin.y, reach: 900, rage: enraged(e), from: origin, clear: {x: e.x, y: e.y},
      trail: [{x: p.x, y: p.y, s: 0}], lead, at: -lead, loop: null};
    return true;
  }

  const tail = h => h.trail[h.trail.length - 1];

  function pointAt(h, s) {
    if (s <= 0) {
      const u = clamp(1 + s / h.lead, 0, 1), first = h.trail[0];
      return {x: h.from.x + (first.x - h.from.x) * u, y: h.from.y + (first.y - h.from.y) * u};
    }
    let lo = 0, hi = h.trail.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (h.trail[mid].s <= s) lo = mid; else hi = mid;
    }
    const a = h.trail[lo], b = h.trail[hi], u = clamp((s - a.s) / (b.s - a.s || 1), 0, 1);
    return {x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u};
  }

  // Ink dries a short way behind the tengu, so a wide lap (a whole house) still
  // closes with him inside it.
  const inkStart = h => Math.max(0, h.at - ENSO.wet);

  // A loop counts only while its starting ink is still wet, and only when it is round enough that pacing back and forth never qualifies.
  function closedLoop(h, p) {
    const trail = h.trail, last = tail(h), total = last.s + distance(last, p);
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1], b = trail[i];
      if (total - b.s < ENSO.minArc) break;
      if (a.s < inkStart(h)) continue;
      if (segmentDistance(p, a, b) > ENSO.reach && !segmentsCross(last, p, a, b)) continue;
      const points = trail.slice(i);
      let twice = 0, length = 0;
      points.push({x: p.x, y: p.y});
      for (let j = 0; j < points.length; j++) {
        const m = points[j], n = points[(j + 1) % points.length];
        twice += m.x * n.y - n.x * m.y;
        length += distance(m, n);
      }
      const area = Math.abs(twice) / 2;
      if (area >= ENSO.minArea && area / (length * length) >= ENSO.minRoundness) return {from: b.s, points};
    }
    return null;
  }

  // Drop him where a blade can reach at once: open ground, clear line, one stride away.
  function fallSpot(h, p, options) {
    const points = h.loop.points;
    const centre = {x: points.reduce((n, q) => n + q.x, 0) / points.length,
      y: points.reduce((n, q) => n + q.y, 0) / points.length};
    let best = null, score = Infinity;
    const around = Array.from({length: 8}, (_, i) => ({x: p.x + 90 * Math.cos(i * Math.PI / 4), y: p.y + 90 * Math.sin(i * Math.PI / 4)}));
    for (const q of [centre, ...points, ...around, h.clear]) {
      if (options.escapeBlocked(q.x, q.y, BODY_R) || !pathClear(p, q, PLAYER_R, options)) continue;
      // A building just south would hide him behind its roof.
      const hidden = [60, 120, 180].some(d => options.escapeBlocked(q.x, q.y + d, PLAYER_R));
      const gap = Math.abs(distance(q, p) - 80) - (q === centre ? 25 : 0) + (hidden ? 200 : 0);
      if (gap < score) { best = q; score = gap; }
    }
    return best || h.clear;
  }

  function stepEnso(e, p, dt, options, result) {
    const h = e.hazard;
    if (h.phase === "telegraph" || h.phase === "active") {
      const loop = closedLoop(h, p), gap = distance(tail(h), p);
      if (gap >= ENSO.sample || loop && gap > 0) h.trail.push({x: p.x, y: p.y, s: tail(h).s + gap});
      if (loop) {
        Object.assign(h, {loop, phase: "bind", t: 0, duration: ENSO.bind, bindFrom: h.at});
        result.events.push({banner: "圓相已成・風入圓中！", sound: "sakuraRushWarn", shake: 4});
        return;
      }
    }
    h.t += dt;
    if (h.phase === "telegraph") {
      if (h.t >= h.duration) {
        Object.assign(h, {phase: "active", t: 0, duration: ENSO[h.rage ? "rage" : "calm"].duration});
        result.events.push({sound: "sakuraRushCast"});
      }
    } else if (h.phase === "active") {
      const pace = ENSO[h.rage ? "rage" : "calm"];
      h.at = Math.min(tail(h).s, h.at + walkSpeed(options) * Math.min(pace.cap, pace.from + pace.gain * h.t) * dt);
      place(e, h, pointAt(h, h.at), options);
      // Harmless while he glides in; the ink itself is the only dangerous ground.
      if (h.at >= 0 && distance(h, p) <= ENSO.contact) {
        const angle = Math.atan2(p.y - h.from.y, p.x - h.from.x);
        result.hit = {kind: "trialEnso", damage: ENSO.damage,
          knock: {dx: Math.cos(angle), dy: Math.sin(angle), remaining: 80, duration: .2, stopAtWall: true}};
        rest(e, h, ENSO.miss, false, options);
      } else if (h.t >= h.duration) rest(e, h, ENSO.miss, false, options);
    } else if (h.phase === "bind") {
      const u = clamp(h.t / h.duration, 0, 1);
      h.at = h.bindFrom + (tail(h).s - h.bindFrom) * u * u;
      place(e, h, pointAt(h, h.at), options);
      if (u >= 1) {
        const {x, y} = fallSpot(h, p, options);
        e.x = x; e.y = y;
        breakOpen(e, h, "花天狗落地・反擊！", options, result);
      }
    }
  }

  // The trail is ground; his drawn feet, not his origin, ride it.
  function place(e, h, at, options) {
    if (at.x !== h.x || at.y !== h.y) e.faceAng = Math.atan2(at.y - h.y, at.x - h.x);
    h.x = e.x = at.x; h.y = at.y;
    e.y = at.y - (options.bossVisualFootOffsetY || 0);
    if (!options.escapeBlocked(e.x, e.y, BODY_R)) h.clear = {x: e.x, y: e.y};
  }

  // --- 寫風 -----------------------------------------------------------------
  // Never outward of the exit: he fans back toward the road, so an outer spot would catch the player there.
  function landing(exit, n, u, options) {
    return [[-1, 0], [1, 0], [-.7, -.7], [.7, -.7], [0, -1]].map(([along, out]) => ({
      x: exit.x + (u.x * along + n.x * out) * WIND.standoff,
      y: exit.y + (u.y * along + n.y * out) * WIND.standoff - (options.bossVisualFootOffsetY || 0)
    })).find(q => !options.escapeBlocked(q.x, q.y, BODY_R) && pathClear(exit, q, PLAYER_R, options));
  }

  // false: out of range, keep closing in. null: terrain forbids it, so the shipped move plays.
  function startWind(e, p, options) {
    const origin = foot(e, options), gap = distance(origin, p);
    if (gap > WIND.range || gap < 1) return false;
    // Snap to eight ways so a single key or stick direction walks straight through.
    const facing = Math.round(Math.atan2(p.y - origin.y, p.x - origin.x) / (Math.PI / 4)) * Math.PI / 4;
    const u = {x: Math.cos(facing), y: Math.sin(facing)};
    const gates = [-1, 1].map(side => {
      const n = {x: -u.y * side, y: u.x * side};
      const exit = {x: p.x + n.x * WIND.exit, y: p.y + n.y * WIND.exit};
      return {n, x: p.x + n.x * 130, y: p.y + n.y * 130, inside: false, exit,
        land: landing(exit, n, u, options)};
    });
    // Each choice must be walkable and leave him in open reach of its exit, or the shipped move plays instead.
    if (!gates.every(g => pathClear(p, g.exit, PLAYER_R, options) && g.land)) return null;
    const walk = (WIND.exit + PLAYER_R) / walkSpeed(options);
    e.hazard = {trial: "windWrite", kind: "trialWind", phase: "telegraph", t: 0,
      duration: clamp(walk + WIND.slack, WIND.minInvite, WIND.maxInvite), x: origin.x, y: origin.y, reach: 600,
      home: {x: p.x, y: p.y}, u, gates, choice: null, clear: {x: e.x, y: e.y}};
    return true;
  }

  function throughGate(h, p) {
    return h.gates.find(g => {
      const dx = p.x - h.home.x, dy = p.y - h.home.y;
      const along = dx * g.n.x + dy * g.n.y, across = Math.abs(dx * h.u.x + dy * h.u.y);
      if (across > WIND.half || along < WIND.enter - 20) g.inside = false;
      else if (along <= WIND.enter + 30) g.inside = true;
      return g.inside && along >= WIND.exit;
    });
  }

  const inFan = (h, p, margin = 0) => {
    const turn = Math.atan2(p.y - h.y, p.x - h.x) - h.angle, gap = distance(h, p);
    return gap <= h.r + margin &&
      Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) <= h.half + (margin ? Math.asin(Math.min(1, margin / Math.max(margin, gap))) : 0);
  };

  function lockFan(e, h, p, options, result) {
    Object.assign(h, {phase: "lock", t: 0, duration: WIND.lock, r: WIND.reach});
    if (h.choice) {
      // He flies, so only the landing has to be open; startWind checked it.
      const {n, land: to} = h.choice;
      h.glide = {from: {x: e.x, y: e.y}, to};
      Object.assign(h, {half: WIND.wide, angle: Math.atan2(-n.y, -n.x)});
      h.x = to.x; h.y = to.y + (options.bossVisualFootOffsetY || 0);
      result.events.push({banner: "風向已改・從背後反擊！", sound: "sakuraFanWarn"});
    } else {
      Object.assign(h, {half: WIND.narrow, angle: Math.atan2(p.y - h.y, p.x - h.x)});
      const exit = root.BOSS_AI?.walkingExit(p, options, WIND.lock, 1.35, [q => !inFan(h, q, PLAYER_R + 4)]);
      if (!exit) { rest(e, h, WIND.miss, false, options); return; }
      h.duration = exit.warning; h.escapePoint = {x: exit.x, y: exit.y};
      result.events.push({sound: "sakuraFanWarn"});
    }
    e.faceAng = h.angle;
  }

  function stepWind(e, p, dt, options, result) {
    const h = e.hazard;
    h.t += dt;
    if (h.phase === "telegraph") {
      h.choice = throughGate(h, p) || null;
      if (h.choice || h.t >= h.duration) lockFan(e, h, p, options, result);
    } else if (h.phase === "lock") {
      if (h.glide) {
        const u = clamp(h.t / (h.duration * .7), 0, 1), s = u * u * (3 - 2 * u), {from, to} = h.glide;
        e.x = from.x + (to.x - from.x) * s; e.y = from.y + (to.y - from.y) * s;
      }
      if (h.t < h.duration) return;
      Object.assign(h, {phase: "active", t: 0, duration: WIND.blow});
      result.events.push({sound: "sakuraFanCast", shake: 4});
      if (inFan(h, p) && pathClear(h, p, 4, options)) result.hit = {kind: "trialWind", damage: WIND.damage,
        knock: {dx: Math.cos(h.angle), dy: Math.sin(h.angle), remaining: 80, duration: .2, stopAtWall: true}};
    } else if (h.phase === "active" && h.t >= h.duration) {
      if (h.choice) breakOpen(e, h, "扇勢落空・反擊！", options, result);
      else rest(e, h, WIND.miss, false, options);
    }
  }

  // --- shared ---------------------------------------------------------------
  function rest(e, h, duration, broken, options) {
    if (options.escapeBlocked(e.x, e.y, 32)) { e.x = h.clear.x; e.y = h.clear.y; }
    Object.assign(h, {phase: "recovery", t: 0, duration, broken});
  }
  function breakOpen(e, h, banner, options, result) {
    rest(e, h, BREAK.duration, true, options);
    h.x = e.x; h.y = foot(e, options).y;
    statsOf(e).breaks++;
    result.events.push({banner, sound: "sakuraBloomImpact", shake: 8, hitStop: .06, burst: {x: e.x, y: e.y}});
  }

  const STARTS = {enso: startEnso, windWrite: startWind};
  const TELLS = {enso: "天狗循跡而來・走出一個圓！", windWrite: "穿過一側燈口・改寫風向！"};

  // `base` runs the shipped AI untouched. The trial takes every third cast, or
  // every cast when `only` isolates the mechanic.
  function step(e, p, dt, options, config, base) {
    if (!supports(e) || e.shield || !Object.hasOwn(STARTS, config.id)) return base();
    const result = {hit: null, started: false, finished: false, events: []};
    if (e.hp <= 0) { if (e.hazard?.trial) delete e.hazard; return result; }
    if (!p || !(dt > 0) || options.paused || typeof options.escapeBlocked !== "function") return result;
    const h = e.hazard;
    if (!h) {
      const due = config.only || (e.trialTurn || 0) % 3 === 0;
      const started = due && (e.attackCd || 0) <= dt && !options.playerForcedMove && STARTS[config.id](e, p, options);
      if (started) {
        e.attackCd = 0;
        statsOf(e).casts++;
        result.started = true;
        result.events.push({banner: TELLS[config.id], sound: "sakuraFanWarn"});
        return result;
      }
      if (config.only && started !== null) { e.attackCd = Math.max(0, (e.attackCd || 0) - dt); return result; }
      return base();
    }
    if (!h.trial) {
      const stepped = base();
      // A due trial that terrain or range refused stays due for the next cast.
      if (!e.hazard && (e.trialTurn || 0) % 3) e.trialTurn++;
      return stepped;
    }
    if (h.phase === "recovery") {
      h.t += dt;
      if (h.t >= h.duration) {
        delete e.hazard;
        e.attackCd = .9;
        e.trialTurn = (e.trialTurn || 0) + 1;
        result.finished = true;
      }
    } else (h.trial === "enso" ? stepEnso : stepWind)(e, p, dt, options, result);
    if (result.hit) statsOf(e).hits++;
    return result;
  }

  // --- presentation: static sprites from approved Sakura rasters -------------
  // One stamp list feeds Canvas and the shared HD sink, so neither path uploads
  // a per-frame sheet.
  const baked = new Map();
  function bake(key, w, h, paint) {
    if (baked.has(key)) return baked.get(key);
    const canvas = root.document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    if (paint(canvas.getContext("2d")) === false) return null;
    baked.set(key, canvas);
    return canvas;
  }
  function blade(tint, alpha) {
    const img = root.SAKURA_ART?.windBlade, r = img?.sakuraSourceRect;
    if (!img?.naturalWidth || !r) return null;
    return bake("blade:" + tint, 180, 75, g => {
      g.drawImage(img, r.sx, r.sy, r.sw, r.sh, 0, 0, 180, 75);
      g.globalCompositeOperation = "source-atop"; g.globalAlpha = alpha;
      g.fillStyle = tint; g.fillRect(0, 0, 180, 75);
    });
  }
  const wash = tint => bake("wash:" + tint, 64, 64, g => {
    const glow = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    glow.addColorStop(0, tint); glow.addColorStop(.6, tint); glow.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = glow; g.fillRect(0, 0, 64, 64);
  });
  const seal = tint => {
    const img = root.SAKURA_ART?.rootWarning, r = img?.sakuraSourceRect;
    return img?.naturalWidth && r ? bake("seal:" + tint, 160, 160, g => {
      g.drawImage(img, r.sx, r.sy, r.sw, r.sh, 0, 0, 160, 160);
      g.globalCompositeOperation = "source-atop"; g.globalAlpha = .6;
      g.fillStyle = tint; g.fillRect(0, 0, 160, 160);
    }) : null;
  };
  const words = (text, colour) => bake("text:" + text, 224, 52, g => {
    g.font = root.UI?.readableFont?.(28, "900") || "900 28px sans-serif";
    g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
    g.lineWidth = 8; g.strokeStyle = "#24131a"; g.strokeText(text, 112, 26, 214);
    g.fillStyle = colour; g.fillText(text, 112, 26, 214);
  });
  const fan = (half, danger) => bake(`fan:${half}:${danger}`, 384, 384, g => {
    g.translate(192, 192); g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 188, -half, half); g.closePath();
    g.fillStyle = danger ? "rgba(196,58,58,.62)" : "rgba(168,48,58,.40)"; g.fill();
    g.strokeStyle = "#ffd4b4"; g.lineWidth = 3; g.stroke();
  });

  function stamps(h, elapsed) {
    const out = [];
    const put = (image, x, y, w, extra = {}) => {
      if (image) out.push({image, x, y, w, h: w * image.height / image.width, angle: 0, alpha: 1, upright: false, lift: 0, ...extra});
    };
    const beat = .5 + .5 * Math.sin(elapsed * 9);
    const say = (text, x, y, lift, colour = "#fff3d2") => put(words(text, colour), x, y, 128, {upright: true, lift, label: true});
    if (h.trial === "enso" && h.phase !== "recovery") {
      const bound = h.phase === "bind", total = tail(h).s, from = inkStart(h), ready = total - from >= ENSO.minArc;
      const ink = wash("rgba(20,12,28,.86)"), wind = bound ? blade("#ffc93c", .85) : blade("#fffaf0", .8);
      for (let s = from; s <= total; s += 26) {
        const a = pointAt(h, s), b = pointAt(h, Math.min(total, s + 8));
        const angle = Math.atan2(b.y - a.y, b.x - a.x);
        const wet = s >= h.at ? 1 : .55;
        put(ink, a.x, a.y, 66, {alpha: wet});
        put(wind, a.x, a.y, 74, {angle, alpha: wet, guide: true});
      }
      const first = pointAt(h, from);
      if (!bound) {
        put(seal(ready ? "#ffd873" : "#fff4e0"), first.x, first.y, ready ? 96 + beat * 16 : 76, {alpha: ready ? 1 : .8, guide: true});
        say(ready ? "收筆" : "起筆", first.x, first.y, 34, ready ? "#ffe08a" : "#fff3d2");
      }
      if (h.phase !== "telegraph") for (let i = 0; i < 3; i++)
        put(blade("#fff4e0", .35), h.x, h.y, 118 - i * 18, {angle: elapsed * (bound ? 22 : 12) + i * 2.1, alpha: .75});
    } else if (h.trial === "windWrite" && h.phase !== "recovery") {
      if (h.phase === "telegraph" || h.phase === "lock") for (const g of h.gates) {
        if (h.choice && h.choice !== g) continue;
        const angle = Math.atan2(g.n.y, g.n.x), gold = h.choice === g;
        for (const d of [-60, -20, 20, 60]) put(wash("rgba(20,12,28,.86)"), g.x + g.n.x * d, g.y + g.n.y * d, 96);
        for (const d of [-44, 0, 44])
          put(blade(gold ? "#ffd873" : "#fff4e0", .75), g.x + g.n.x * d, g.y + g.n.y * d, 92, {angle, alpha: gold ? 1 : .75 + beat * .25, guide: true});
        const lantern = root.SAKURA_ART?.stoneLantern, r = lantern?.sakuraSourceRect;
        const post = lantern?.naturalWidth && r && bake("lantern", 96, Math.round(96 * r.sh / r.sw), c =>
          c.drawImage(lantern, r.sx, r.sy, r.sw, r.sh, 0, 0, 96, Math.round(96 * r.sh / r.sw)));
        for (const side of [-1, 1]) put(post, g.x + h.u.x * side * (WIND.half + 16), g.y + h.u.y * side * (WIND.half + 16), 52, {upright: true});
        if (!h.choice) say("穿過改風", g.x, g.y, 58);
      }
      if (h.phase === "lock" || h.phase === "active") {
        const live = h.phase === "active";
        put(fan(h.half, live), h.x, h.y, h.r * 2 * 384 / 376, {angle: h.angle, alpha: live ? 1 : .6 + beat * .4});
        for (let i = -2; i <= 2; i++) {
          const angle = h.angle + h.half * i * .38, d = live ? h.r * (.25 + .65 * h.t / h.duration) : h.r * .45;
          put(blade("#ffe2d8", .3), h.x + Math.cos(angle) * d, h.y + Math.sin(angle) * d, live ? 150 : 84, {angle, alpha: live ? 1 : .55});
        }
      }
    } else if (h.broken) {
      const left = 1 - h.t / h.duration;
      put(seal("#ffd873"), h.x, h.y, 90 + 90 * left, {angle: elapsed * .8, alpha: .5 + .5 * left});
      say("反擊 ×" + BREAK.multiplier, h.x, h.y, 122, "#ffe08a");
    }
    return out;
  }

  // Ground marks paint below actors. Labels and a faint repeat of the walking guides paint after them,
  // so skill effects, roofs and trees never hide where to go.
  function draw(h, ctx, sink, elapsed, labels = false) {
    for (const s of stamps(h, elapsed)) {
      if (labels ? !s.label && !s.guide : s.label) continue;
      const alpha = labels && s.guide ? s.alpha * .6 : s.alpha;
      const box = {dx: -s.w / 2, dy: s.upright ? -s.h - s.lift : -s.h / 2, dw: s.w, dh: s.h};
      if (sink) {
        sink.sprite(null, s.x, s.y, s.y, s.image, box, {kind: "boss-trial", phase: h.phase, alpha, angle: s.angle,
          pass: labels ? sink.Pass.air : s.upright ? sink.Pass.actor : sink.Pass.warning});
        continue;
      }
      const paint = () => {
        ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(s.x, s.y); ctx.rotate(s.angle);
        ctx.drawImage(s.image, box.dx, box.dy, box.dw, box.dh); ctx.restore();
      };
      if (s.upright) root.VIEWPORT.upright(ctx, s.x, s.y, paint); else paint();
    }
  }

  const api = Object.freeze({TRIALS, BREAK, ENSO, WIND, supports, step, vulnerability, stamps, draw});
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.DEV_BOSS_TRIALS = api;
})(globalThis);
