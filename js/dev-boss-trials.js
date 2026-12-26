"use strict";
// DEV Boss Lab only: one trial mechanic wrapped around the shipped S3 final.
((root) => {
  const TRIALS = Object.freeze({enso: "一筆圓相・借風縛鳶（Opus 原創）"});
  const PLAYER_R = 18, BODY_R = 32;

  const ENSO = Object.freeze({
    // Evade a shipped cast without fleeing past `near` and its wind clings to your feet for `wind` seconds.
    near: 320, evade: 28, wind: 7, wet: 1000, sample: 10, reach: 40, minArc: 260, minArea: 6000, minRoundness: .03,
    bind: .45, fall: 1.1, lastFall: 1.9, strain: 1.6, hold: .3, escape: .5,
    // He strains toward a side the player is not on; standing there snaps the ring back.
    pulls: Object.freeze([100, -130]), arc: 50 * Math.PI / 180, stand: 190, post: 105, tether: 24,
    fallen: 1.5, bound: 1.15
  });

  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
  const supports = e => e?.type === "boss" && e.stageId === "sakura-pass" && e.officialWaveBoss === true &&
    e.final === true && e.bossIndex === 3 && !e.dying && !e.clone && !e.isClone && !e.summon && !e.isSummon;
  const vulnerability = e => e?.hazard?.trial !== "enso" ? 1 : e.hazard.phase === "fall" ? ENSO.fallen
    : e.hazard.phase === "strain" ? ENSO.bound : 1;
  const statsOf = e => e.trialStats ||= {casts: 0, breaks: 0, holds: 0, hits: 0};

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

  function inside(points, q) {
    let odd = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const a = points[i], b = points[j];
      if (a.y > q.y !== b.y > q.y && q.x < (b.x - a.x) * (q.y - a.y) / (b.y - a.y) + a.x) odd = !odd;
    }
    return odd;
  }

  // --- the wind he leaves behind ----------------------------------------------
  const tail = w => w.trail[w.trail.length - 1];

  function loseWind(e) {
    if (!e.enso) return;
    delete e.enso;
    statsOf(e).hits++;
    return "中招・妖風散了";
  }

  function lendWind(e, p, from, result) {
    const w = e.enso;
    if (w) { w.left = ENSO.wind; w.wake = {x: from.x, y: from.y, t: 0}; return; }
    e.enso = {left: ENSO.wind, wake: {x: from.x, y: from.y, t: 0}, trail: [{x: p.x, y: p.y, s: 0}], ready: false};
    if (statsOf(e).casts++ < 2) result.events.push({banner: "躲過妖風・拖著它繞住天狗！"});
    result.events.push({sound: "sakuraRushWarn"});
  }

  // The stroke must close around the tengu himself, wherever he has really moved.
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

  // --- the bound tengu ----------------------------------------------------------
  function phase(h, name, duration) { Object.assign(h, {phase: name, t: 0, duration}); }

  // He is caught where he stands, whatever he was doing.
  function seal(e, loop, options, result) {
    const at = foot(e, options);
    delete e.enso;
    e.slamT = e.slamRecoverT = 0; e._sakuraFollowup = false;
    e.hazard = {trial: "enso", kind: "trialEnso", phase: "bind", t: 0, duration: ENSO.bind, x: at.x, y: at.y, reach: 260,
      home: {x: e.x, y: e.y}, loop, pull: null, turn: 0, hold: 0, held: false};
    statsOf(e).breaks++;
    result.events.push({banner: "圓相已成・風繩縛天狗！", sound: "breakShield", shake: 5, hitStop: .05});
  }

  // The label and the collision check must use the same reachable point.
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
        if (open) return {pull:from + offset, post:prior};
      }
    }
    return null;
  }

  // Speed-capped, so terrain that stops one frame never turns into a jump on the next.
  function move(e, h, distanceOut, dt, options) {
    h.out = distanceOut;
    const tx = h.home.x + Math.cos(h.pull ?? 0) * distanceOut, ty = h.home.y + Math.sin(h.pull ?? 0) * distanceOut;
    const part = Math.min(1, 260 * dt / (Math.hypot(tx - e.x, ty - e.y) || 1));
    const x = e.x + (tx - e.x) * part, y = e.y + (ty - e.y) * part;
    if (!options.escapeBlocked(x, y, BODY_R)) { e.x = x; e.y = y; }
  }

  function fall(e, h, result, last) {
    phase(h, "fall", last ? ENSO.lastFall : ENSO.fall);
    h.last = last; h.from = h.out || 0;
    result.events.push({banner: last ? "天狗力竭倒地・全力反擊！" : h.turn ? "拉回來了・天狗失衡！" : "", sound: "sakuraBloomImpact",
      shake: last ? 8 : 5, hitStop: last ? .06 : .03, burst: {x: e.x, y: e.y}});
  }

  function struggle(e, p, dt, options, result) {
    const h = e.hazard;
    h.t += dt;
    if (h.phase === "bind") {
      if (h.t >= h.duration) fall(e, h, result, false);
    } else if (h.phase === "fall") {
      // The ring yanks him back past his footing, then he settles.
      const u = clamp(h.t / .45, 0, 1);
      move(e, h, h.from * (1 - u) ** 2 - 16 * Math.sin(Math.PI * u) * u, dt, options);
      if (h.t < h.duration) return;
      const target = !h.last && choosePull(h, p, options);
      if (!target) { phase(h, "escape", ENSO.escape); return; }
      Object.assign(h, target, {hold:0, held:false});
      e.faceAng = h.pull;
      phase(h, "strain", ENSO.strain);
      result.events.push({banner: h.turn ? "" : "他要掙脫・走到那一側壓住！", sound: "sakuraBloomWarn"});
    } else if (h.phase === "strain") {
      const u = clamp(h.t / h.duration, 0, 1);
      move(e, h, ENSO.tether * u + 3 * Math.sin(h.t * 46), dt, options);
      h.held = distance(p, h) <= ENSO.stand && Math.abs(turnTo(h.pull, Math.atan2(p.y - h.y, p.x - h.x))) <= ENSO.arc;
      h.hold = h.held ? h.hold + dt : 0;
      if (h.hold >= ENSO.hold) {
        statsOf(e).holds++; h.turn++;
        fall(e, h, result, h.turn >= ENSO.pulls.length);
      } else if (h.t >= h.duration) {
        phase(h, "escape", ENSO.escape);
        result.events.push({banner: "天狗掙脫了！", sound: "sakuraRushCast", shake: 4});
      }
    } else if (h.t >= h.duration) {
      delete e.hazard; delete e.trialPose;
      e.attackCd = .6;
      result.finished = true;
    }
  }

  // Lean and squash feed the shared monster painter, so no sprite is re-uploaded.
  function pose(e) {
    const h = e.hazard;
    if (!h?.trial) { delete e.trialPose; return; }
    const side = Math.cos(h.pull ?? e.faceAng ?? 0) < 0 ? -1 : 1, u = clamp(h.t / h.duration, 0, 1);
    if (h.phase === "bind") e.trialPose = {lean: .07 * Math.sin(h.t * 50), squash: 1 - .1 * u};
    else if (h.phase === "fall") {
      const down = Math.min(1, h.t / .16) * (h.last ? 1 : clamp((h.duration - h.t) / .3, 0, 1));
      e.trialPose = {lean: -side * (h.last ? .5 : .34) * down + .03 * Math.sin(h.t * 9), squash: 1 - (h.last ? .24 : .16) * down};
    } else if (h.phase === "strain") e.trialPose = {lean: side * (.12 + .16 * u) + .035 * Math.sin(h.t * 46), squash: 1.03 + .05 * Math.sin(h.t * 23)};
    else e.trialPose = {lean: 0, squash: 1 + .1 * Math.sin(Math.PI * u)};
  }

  // `base` runs the shipped AI untouched; the player's own evasion is what opens the mechanic.
  function step(e, p, dt, options, config, base) {
    if (!supports(e) || e.shield || !Object.hasOwn(TRIALS, config.id)) return base();
    if (e.hp <= 0) { reset(e); return base(); }
    if (!p || !(dt > 0) || typeof options.escapeBlocked !== "function") return base();
    if (e.hazard?.trial) {
      const result = {hit: null, started: false, finished: false, events: []};
      if (options.paused) return result;
      struggle(e, p, dt, options, result);
      pose(e);
      return result;
    }
    statsOf(e);
    const cast = e.hazard, result = base() || {};
    const current = e.hazard;
    if (current && current !== cast && !current.trial) {
      current.ensoStart = distance(foot(e, options), p);
      current.ensoLast = {x: p.x, y: p.y};
      current.ensoWalk = 0;
    }
    if (cast && !cast.trial) {
      if (cast.ensoLast && !options.paused && !options.playerForcedMove && !options.playerDashing)
        cast.ensoWalk = (cast.ensoWalk || 0) + distance(cast.ensoLast, p);
      cast.ensoLast = {x: p.x, y: p.y};
    }
    result.events ||= [];
    if (options.paused) return result;
    if (result.hit) {
      if (cast || current) (cast || current).ensoStruck = true;
      if (e.enso) result.events.push({banner: loseWind(e)});
      return result;
    }
    if (cast && !cast.ensoJudged && (cast.phase === "recovery" || current !== cast)) {
      cast.ensoJudged = true;
      if (!cast.ensoStruck && cast.ensoStart <= ENSO.near && cast.ensoWalk >= ENSO.evade &&
          distance(foot(e, options), p) <= ENSO.near) lendWind(e, p, foot(e, options), result);
    }
    if (e.enso) dragWind(e, p, dt, options, result);
    if (e.hazard?.trial) pose(e);
    return result;
  }

  function reset(e) {
    delete e.enso; delete e.trialPose;
    if (e.hazard?.trial) delete e.hazard;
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
  const sigil = tint => {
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
  function stamps(e, elapsed, player) {
    const out = [], h = e.hazard?.trial ? e.hazard : null, w = e.enso;
    const put = (image, x, y, w, extra = {}) => {
      if (image) out.push({image, x, y, w, h: w * image.height / image.width, angle: 0, alpha: 1, upright: false, lift: 0, ...extra});
    };
    const beat = .5 + .5 * Math.sin(elapsed * 9);
    const say = (text, x, y, lift, colour = "#fff3d2") => put(words(text, colour), x, y, 128, {upright: true, lift, label: true});
    const ink = wash("rgba(20,12,28,.86)");
    if (w) {
      const fade = clamp(w.left / 1.2, 0, 1), gold = !!w.ready, wind = blade(gold ? "#ffd873" : "#fffaf0", .8);
      const line = player ? [...w.trail, player] : w.trail;
      let carry = 0;
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1], b = line[i];
        carry += distance(a, b);
        if (carry < 26) continue;
        carry = 0;
        const angle = Math.atan2(b.y - a.y, b.x - a.x), old = clamp((i + 6) / 14, .3, 1);
        put(ink, b.x, b.y, 62, {alpha: fade * old});
        put(wind, b.x, b.y, 74, {angle, alpha: fade * old, guide: true});
      }
      if (w.ready) {
        put(sigil("#ffd873"), w.ready.x, w.ready.y, 92 + beat * 16, {alpha: fade, guide: true});
        say("收筆", w.ready.x, w.ready.y, 34, "#ffe08a");
      }
      const at = player || tail(w), u = clamp(w.wake.t / .5, 0, 1);
      for (let i = 0; i < 3; i++) {
        const v = clamp(u * 1.4 - i * .2, 0, 1), sway = Math.sin(v * Math.PI) * 40;
        if (u < 1) put(blade("#fff4e0", .35), w.wake.x + (at.x - w.wake.x) * v, w.wake.y + (at.y - w.wake.y) * v - sway, 110 - i * 18,
          {angle: Math.atan2(at.y - w.wake.y, at.x - w.wake.x), alpha: .9, guide: true});
        else put(blade("#fff4e0", .35), at.x, at.y, 74 - i * 10, {angle: elapsed * 9 + i * 2.1, alpha: .6 * fade, guide: true});
      }
      if (!w.ready && tail(w).s < 160) say("繞住天狗", at.x, at.y, 128);
    }
    if (h) {
      const strain = h.phase === "strain", gone = h.phase === "escape" ? 1 - clamp(h.t / h.duration, 0, 1) : 1;
      const shrink = h.phase === "bind" ? clamp(h.t / h.duration, 0, 1) ** 2 : 1, count = 18;
      const rope = blade(strain && !h.held ? "#fff0d0" : "#ffc93c", .85);
      const length = h.loop.length, centre = h.phase === "bind" ? 0 : Math.atan2(h.loop[0].y - h.y, h.loop[0].x - h.x);
      for (let i = 0; i < count; i++) {
        const q = h.loop[Math.floor(i * length / count)];
        const a = h.phase === "bind" ? Math.atan2(q.y - h.y, q.x - h.x) : centre + i * 2 * Math.PI / count;
        // The ring bulges where he pulls: that is the side to stand on.
        const bulge = strain ? Math.max(0, Math.cos(turnTo(h.pull, a))) ** 4 * 34 * clamp(h.t / h.duration, 0, 1) : 0;
        const r = (78 + bulge) * (2 - gone), ring = {x: h.x + r * Math.cos(a), y: h.y + r * Math.sin(a)};
        const x = q.x + (ring.x - q.x) * shrink, y = q.y + (ring.y - q.y) * shrink;
        put(ink, x, y, 46, {alpha: gone * .8});
        put(rope, x, y, 62, {angle: a + Math.PI / 2, alpha: gone, guide: h.phase === "bind"});
      }
      if (strain) {
        const {x, y} = h.post;
        put(sigil(h.held ? "#ffd873" : "#ff9a7a"), x, y, 104 + beat * 14, {alpha: 1, guide: true});
        for (const d of [54, 84]) put(blade("#ffb08c", .6), h.x + d * Math.cos(h.pull), h.y + d * Math.sin(h.pull), 88, {angle: h.pull, alpha: .6 + beat * .4});
        say(h.held ? "壓住！" : "站這裡", x, y, 40, h.held ? "#ffe08a" : "#ffd0bc");
      } else if (h.phase === "fall") say("失衡・反擊", h.x, h.y, 150, "#ffe08a");
    }
    return out;
  }

  // Ground marks paint below actors. Labels and a faint repeat of the walking guides paint after them,
  // so skill effects, roofs and trees never hide where to go.
  function draw(e, ctx, sink, elapsed, player, labels = false) {
    if (!(e.hp > 0) || !e.enso && !e.hazard?.trial) return;
    for (const s of stamps(e, elapsed, player)) {
      if (labels ? !s.label && !s.guide : s.label) continue;
      const alpha = labels && s.guide ? s.alpha * .6 : s.alpha;
      const box = {dx: -s.w / 2, dy: s.upright ? -s.h - s.lift : -s.h / 2, dw: s.w, dh: s.h};
      if (sink) {
        sink.sprite(null, s.x, s.y, s.y, s.image, box, {kind: "boss-trial", phase: e.hazard?.phase || "wind", alpha, angle: s.angle,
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

  const api = Object.freeze({TRIALS, ENSO, supports, step, reset, loseWind, vulnerability, stamps, draw});
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.DEV_BOSS_TRIALS = api;
})(globalThis);
