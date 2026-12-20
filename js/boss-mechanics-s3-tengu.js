// Integrated 2026-12-14 from scratch/boss-mechanics-night-20261214/stage-3 candidate (verbatim; DEV gate bossMechanics=1 only).
// S3 Boss Lab draft — Sakura Pass tail boss 花天狗 (stage 3).
// DEV candidate only: gated by options.bossMechanics === true (URL bossMechanics=1),
// isolated from the public entry. Preserved moves (羽扇橫掃 tenguSweep / 妖風連斬
// tenguCombo, C3A-R1 numbers) are delegated to the current SAKURA_TENGU module when
// present; this file adds 幻櫻分身 tenguPhantom, 百櫻風暴 tenguStorm, 高速突進 tenguDash.
// CommonJS + browser global SAKURA_TENGU_LAB. World-space footpoint coordinates only;
// Canvas/HD-2D renderers project them once (tilt=.60) — no judgement in screen space.
(() => {
  const root = typeof window !== "undefined" ? window : globalThis;
  const eps = 1e-9;

  // Preserved C3A-R1 values (js/boss-sakura-tengu.js) — must not drift.
  const PRESERVED = Object.freeze({
    sweep: Object.freeze({range:132, r:148, half:1.02, windup:.18, active:.16, damage:10, recovery:1.15}),
    combo: Object.freeze({range:180, warning:1.02, extended:1.26, recovery:1.55,
      interval:.40, speed:760, inner:42, depth:28,
      angles:Object.freeze([45,60,90,120,150]), reaches:Object.freeze([400,440,475,510,550])}),
    pursuit: Object.freeze({speed:138, engage:96, resume:126})
  });
  //electronively tunable candidate numbers (not formal balance, HP untouched).
  const PARAMS = Object.freeze({
    phantom: Object.freeze({range:340, warning:.95, extended:1.20, recovery:1.35, cooldown:.72,
      offset:170, inner:42, depth:28, speed:760, reach:430, half:25*Math.PI/180,
      damage:8, finalDamage:13, secondWaveDelay:.55, playerRadius:18}),
    storm: Object.freeze({range:320, warning:1.05, extended:1.30, recovery:1.30, cooldown:.72,
      inner:64, band:64, speed:340, reach:420, gapHalf:55*Math.PI/180, samples:16,
      wavePause:.35, damage:12, playerRadius:18}),
    dash: Object.freeze({range:440, warning:.55, extended:.80, recovery:1.05, cooldown:.80,
      speed:920, r:40, minLength:120, maxExtra:180, damage:14, playerRadius:18})
  });
  const MOVES = Object.freeze({tenguSweep:"羽扇橫掃", tenguCombo:"妖風連斬",
    tenguPhantom:"幻櫻分身・真假妖斬", tenguStorm:"百櫻風暴", tenguDash:"高速突進"});
  const ORDER = Object.freeze(["tenguSweep","tenguCombo","tenguPhantom","tenguStorm","tenguDash"]);
  const LAB_KINDS = Object.freeze(["tenguPhantom","tenguStorm","tenguDash"]);

  const distance = (a,b) => Math.hypot(a.x-b.x, a.y-b.y);
  const aim = (a,b) => Math.atan2(b.y-a.y, b.x-a.x);
  const angDiff = (a,b) => { const d = a-b; return Math.atan2(Math.sin(d), Math.cos(d)); };
  const inAngle = (angle, center, half) => Math.abs(angDiff(angle, center)) <= half + eps;
  const clamp = (v,lo,hi) => Math.max(lo, Math.min(hi, v));

  const supports = e => e?.type === "boss" && e.stageId === "sakura-pass" &&
    e.officialWaveBoss === true && e.bossIndex === 3 && e.final === true &&
    !e.dying && !e.clone && !e.isClone && !e.summon && !e.isSummon;
  // Exact DEV gate: integrator sets bossMechanics from ?bossMechanics=1 only.
  const bossMechanicsOf = options => {
    if (options?.bossMechanics === true) return true;
    const q = options?.search;
    if (typeof q === "string") return /(?:^|[?&])bossMechanics=1(?:&|$)/.test(q);
    return false;
  };
  const enabled = (e,options) => bossMechanicsOf(options) === true &&
    options.sakuraTengu === true && options.stageId === "sakura-pass" && supports(e);
  // Half-blood transition latches once (contract: 只轉一次), even if later healed.
  const enraged = e => !!e?.final && e._tenguLabEnraged === true;
  function latchEnrage(e) {
    if (e?.final && !e._tenguLabEnraged && e.max > 0 && e.hp <= e.max*.5) {
      e._tenguLabEnraged = true; return true;
    }
    return false;
  }
  const baseTengu = options => options?.baseTengu || root.SAKURA_TENGU || null;

  function clearStrike(from,to,options,r=4) {
    if (typeof options?.strikeClear === "function") return options.strikeClear(from,to,r);
    const blocked = options?.escapeBlocked;
    if (typeof blocked !== "function") return true;
    const count = Math.max(1, Math.ceil(distance(from,to)/8));
    let px = from.x, py = from.y;
    for (let i=1;i<=count;i++) {
      const x = from.x+(to.x-from.x)*i/count, y = from.y+(to.y-from.y)*i/count;
      if (blocked(x,y,r,px,py)) return false;
      px = x; py = y;
    }
    return true;
  }
  function clipReach(origin,angle,reach,options,r=4) {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const open = d => clearStrike(origin,{x:origin.x+d*dx,y:origin.y+d*dy},options,r);
    if (open(reach)) return reach;
    let lo = 0, hi = reach;
    while (hi-lo > 1) { const mid = (lo+hi)/2; if (open(mid)) lo = mid; else hi = mid; }
    return lo;
  }
  // Swept-disc clip, same form as current combo sections (4 + d*sin(halfSection)):
  // a wall corner near a sector edge truncates that section, so the preview
  // sector never draws through a corner the blade could not pass.
  function clipReachSwept(origin,angle,reach,options,spread) {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const open = d => clearStrike(origin,{x:origin.x+d*dx,y:origin.y+d*dy},options,4+d*spread);
    if (open(reach)) return reach;
    let lo = 0, hi = reach;
    while (hi-lo > 1) { const mid = (lo+hi)/2; if (open(mid)) lo = mid; else hi = mid; }
    return lo;
  }
  function sectorClipReach(origin,angle,half,reach,options) {
    const n = Math.max(1, Math.ceil(2*half/(5*Math.PI/180)));
    const width = 2*half/n, spread = Math.sin(width/2);
    let limit = reach;
    for (let i=0;i<n;i++) {
      const a = angle-half+width*(i+.5);
      limit = Math.min(limit, clipReachSwept(origin,a,reach,options,spread));
      if (limit <= 0) break;
    }
    return limit;
  }
  // Same oracle as BOSS_AI.walkingExit (js/boss-ai.js:156): 4-dir BFS, 8u grid,
  // speed<=230, .14 reaction. Prefers exit[0], else first reachable alternative.
  function walkingExitFallback(p,options,warning,extended,exits) {
    const blocked = options?.escapeBlocked;
    const speed = Math.min(230, Math.max(0, options?.playerWalkSpeed ?? 230));
    if (typeof blocked !== "function" || !Number.isFinite(speed) || blocked(p.x,p.y,18)) return null;
    const step = 8, reaction = .14;
    const normal = Math.floor((warning-reaction)*speed/step);
    const max = Math.floor((extended-reaction)*speed/step);
    const points = [{col:0,row:0,x:p.x,y:p.y,steps:0}], seen = new Set(["0,0"]);
    let alternate = null;
    for (let i=0;i<points.length;i++) {
      const from = points[i];
      const index = exits.findIndex(f => f(from));
      if (index === 0 || (index > 0 && !alternate)) {
        const result = {index, x:from.x, y:from.y, distance:from.steps*step,
          warning: from.steps <= normal ? warning : extended};
        if (index === 0) return result;
        alternate = result;
      }
      if (from.steps >= max) continue;
      for (const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const key = (from.col+dc)+","+(from.row+dr);
        if (seen.has(key)) continue;
        const x = p.x+(from.col+dc)*step, y = p.y+(from.row+dr)*step;
        if (blocked(x,y,18,from.x,from.y)) continue;
        seen.add(key);
        points.push({col:from.col+dc,row:from.row+dr,x,y,steps:from.steps+1});
      }
    }
    return alternate;
  }
  function walkingExit(p,options,warning,extended,exits) {
    const f = options?.walkingExit || root.BOSS_AI?.walkingExit;
    return (typeof f === "function" ? f : walkingExitFallback)(p,options,warning,extended,exits);
  }
  function segDist(px,py,ax,ay,bx,by) {
    const dx = bx-ax, dy = by-ay, len2 = dx*dx+dy*dy || 1;
    const t = clamp(((px-ax)*dx+(py-ay)*dy)/len2, 0, 1);
    return Math.hypot(px-ax-dx*t, py-ay-dy*t);
  }
  function clear(e) {
    delete e.hazard;
    e.slamT = e.slamRecoverT = 0;
  }
  // Full lab-state reset for death/stage-change/restart when the integrator
  // reuses the same boss object. finish() must NOT use this (it advances turn);
  // death via step() only calls clear(), so restart wiring calls this once.
  function resetLabState(e) {
    if (!e) return;
    clear(e);
    delete e._tenguLabEnraged;
    delete e._tenguLabPhantomCount;
    e.tenguLabTurn = 0;
    e.tenguTurn = 0;
  }
  function finish(e,h,cooldown,result,enragedNow=false) {
    clear(e);
    e.attackCd = cooldown;
    e.tenguLabTurn = (e.tenguLabTurn || 0) + 1;
    result.finished = true;
    if (enragedNow) result.enragedNow = true;
  }
  function recover(e,h,duration) {
    Object.assign(h,{phase:"recovery", t:0, duration});
    e.slamT = 0; e.slamRecoverT = duration;
  }

  // ---- 幻櫻分身 + 真假妖斬 ----
  function phantomBodies(h,p,options) {
    const a0 = aim(h,p), perpX = -Math.sin(a0), perpY = Math.cos(a0);
    const blocked = options.escapeBlocked;
    const spots = [{x:h.x,y:h.y}];
    const tries = [
      {x:h.x+perpX*PARAMS.phantom.offset, y:h.y+perpY*PARAMS.phantom.offset},
      {x:h.x-perpX*PARAMS.phantom.offset, y:h.y-perpY*PARAMS.phantom.offset},
      {x:h.x-Math.cos(a0)*150, y:h.y-Math.sin(a0)*150},
      {x:h.x+Math.cos(a0)*150, y:h.y+Math.sin(a0)*150}
    ];
    for (const s of tries) {
      if (spots.length >= 3) break;
      if (spots.some(o => distance(o,s) < 60)) continue;
      // Boss-body radius 32 (same as dashLane / current lockCandidateLane),
      // including the boss->spot sweep: a spot the player (r18) could enter
      // but the boss body cannot must never become the real body.
      if (blocked(s.x,s.y,32,h.x,h.y)) continue;
      spots.push(s);
    }
    return spots.length === 3 ? spots : null;
  }
  function phantomExit(h,bodies,p,options,limits) {
    const P = PARAMS.phantom;
    const locked = bodies.map(b => aim(b,p));
    const pred = q => bodies.every((b,i) => {
      const d = distance(b,q);
      if (d < P.inner || d > P.reach) return true;
      // Beyond the wall-clipped limit is safe by construction (hit check uses
      // the same limit), so skip the per-node clearStrike for those points.
      if (limits && d > limits[i]) return true;
      return !inAngle(aim(b,q), locked[i], P.half) || !clearStrike(b,q,options,2);
    });
    return walkingExit(p,options,P.warning,P.extended,[pred]);
  }
  // Renderer cues (never colour alone): real body is the ONLY one with a full
  // shadow, a fan tracking the player, and streamers blown downwind.
  function describeClones(h) {
    if (!h?.clones) return [];
    return h.clones.map((c,i) => ({
      index:i, x:c.x, y:c.y,
      shadowScale: c.isReal ? 1 : (i === 1 ? .55 : .8),
      fanState: c.isReal ? "tracking" : (i === 1 ? "closed" : "fixed"),
      fanAngle: c.isReal ? h.fanTrack : c.lockedAngle + (i === 1 ? Math.PI/2 : 0),
      streamerDir: c.isReal ? h.windDir : h.windDir + Math.PI,
      streamerDownwind: c.isReal,
      footRing: c.isReal ? "solid" : "broken"
    }));
  }
  function phantomLaunch(e,h,p,options,wave) {
    const P = PARAMS.phantom;
    h.shots = h.clones.map((c,i) => {
      // Wave 1 (enraged) reuses wave 0's locked angle and limit: no relock.
      // A point the verified exit proved safe for wave 0 (outside the sector,
      // pocket, beyond reach/limit, or behind cover) therefore stays safe,
      // with no extra reaction window demanded of a walking player.
      const angle = c.lockedAngle;
      const limit = Number.isFinite(c.limit) ? c.limit
        : sectorClipReach(c,angle,P.half,P.reach,options);
      return {origin:{x:c.x,y:c.y}, bodyIndex:i, live:c.isReal, phantom:!c.isReal,
        angle, half:P.half, reach:P.reach, limit, front:P.inner,
        hit:false, wave, damage: wave === 0 ? P.damage : P.finalDamage};
    });
    h.wave = wave; h.waveT = 0;
    h.shapes = h.shots.map(s => ({type:"sector", x:s.origin.x, y:s.origin.y,
      angle:s.angle, half:s.half, inner:P.inner, r:s.limit, live:s.live, phantom:s.phantom}));
  }
  function stepPhantom(e,h,p,dt,options,result) {
    const P = PARAMS.phantom;
    h.t += dt;
    if (h.phase === "telegraph") {
      e.slamT = Math.max(0,h.duration-h.t);
      h.lastPlayer = {x:p.x,y:p.y};
      h.fanTrack = aim(h.clones[h.realIndex], p);
      if (h.t < h.duration-eps) return result;
      // Boss body swaps to the real clone's footpoint; decoys stay put.
      // Re-validate at body radius 32 before swapping: never teleport the
      // boss body into/overlapping a wall (footpoint must stay legal).
      const real = h.clones[h.realIndex];
      const swapBlocked = typeof options.escapeBlocked === "function" &&
        options.escapeBlocked(real.x,real.y,32,h.x,h.y);
      if (!swapBlocked) { e.x = real.x; e.y = real.y - h.footOffsetY; }
      e.faceAng = real.lockedAngle;
      Object.assign(h,{phase:"active", t:0});
      e.slamT = 0;
      phantomLaunch(e,h,p,options,0);
      result.impact = true;
      return result;
    }
    if (h.phase === "active") {
      h.waveT = (h.waveT || 0) + dt;
      const from = h.lastPlayer || p;
      const move = dt;
      // Sub-step at <=8u of blade travel: 30Hz cannot tunnel past the player.
      let travelled = 0, guard = 0;
      while (travelled < move-eps && guard++ < 64) {
        const chunk = Math.min(move-travelled, 8/P.speed);
        const f0 = travelled/move, f1 = (travelled+chunk)/move;
        const interp = f => ({x:from.x+(p.x-from.x)*f, y:from.y+(p.y-from.y)*f});
        for (const s of h.shots) {
          if (s.live && !s.hit) {
            const pt = interp(f1);
            const d = distance(s.origin,pt);
            const zone = Math.max(P.inner, s.front + P.speed*chunk - P.depth);
            if (d >= zone && d <= Math.min(s.limit, s.front + P.speed*chunk) &&
                inAngle(aim(s.origin,pt), s.angle, s.half) && clearStrike(s.origin,pt,options)) {
              s.hit = true;
              result.hit = {kind:h.kind, beat:s.wave, damage:s.damage, fromBody:"real",
                ...(s.wave === 1 ? {knock:{dx:Math.cos(s.angle),dy:Math.sin(s.angle),
                  remaining:104, duration:.25, stopAtWall:true}} : {})};
            }
          }
          s.front += P.speed*chunk;
        }
        travelled += chunk;
      }
      h.lastPlayer = {x:p.x,y:p.y};
      const done = h.shots.every(s => s.front >= Math.min(s.limit,P.reach)+P.depth-eps);
      h.shots = h.shots.filter(s => s.front < Math.min(s.limit,P.reach)+P.depth-eps);
      if (done) {
        if (h.enragedAtStart && h.wave === 0) { phantomLaunch(e,h,p,options,1); result.impact = true; return result; }
        recover(e,h,P.recovery);
      }
      return result;
    }
    e.slamRecoverT = Math.max(0,h.duration-h.t);
    if (h.t >= h.duration-eps) finish(e,h,P.cooldown,result);
    return result;
  }

  // ---- 百櫻風暴 (inner pocket / sector gap / outside / behind wall) ----
  function stormSafe(h,q,options) {
    const S = PARAMS.storm, d = distance(h,q);
    if (d <= S.inner - S.playerRadius) return true;               // close pocket
    if (d > S.reach) return true;                                 // outside
    if (inAngle(aim(h,q), h.gapAngle, S.gapHalf)) return true;    // sector gap
    return !clearStrike(h,q,options,2);                           // terrain cover
  }
  function stormLimits(h,options) {
    const S = PARAMS.storm;
    return Array.from({length:S.samples},(_,i) =>
      clipReach(h, i*2*Math.PI/S.samples, S.reach, options, 4));
  }
  function stormLaunch(h,options) {
    const S = PARAMS.storm;
    // Limits are static for the whole cast (boss and walls do not move):
    // computed once at start, shared by every wave and the preview.
    if (!h.limits) h.limits = stormLimits(h,options);
    h.front = S.inner; h.waveT = 0; h.waiting = false;
    h.shapes = [{type:"storm", x:h.x, y:h.y, inner:S.inner, reach:S.reach,
      gapAngle:h.gapAngle, gapHalf:S.gapHalf, limits:h.limits.slice(), front:h.front,
      samples:S.samples, stepped:true}];
  }
  // Stepped nearest-sample limit: sample i covers the wedge
  // [(i-.5)*step, (i+.5)*step). The renderer MUST draw 16 stepped wedges with
  // exactly these boundaries (shape.stepped) — polygon interpolation between
  // sample points would disagree with the hit limit at the seams.
  function stormLimitAt(limits,angle) {
    const S = PARAMS.storm;
    if (!limits) return S.reach;
    const norm = angle < 0 ? angle + 2*Math.PI : angle;
    const idx = Math.round(norm/(2*Math.PI)*S.samples) % S.samples;
    return limits[idx];
  }
  function stormLimit(h,angle) { return stormLimitAt(h.limits,angle); }
  function stepStorm(e,h,p,dt,options,result) {
    const S = PARAMS.storm;
    h.t += dt;
    if (h.phase === "telegraph") {
      e.slamT = Math.max(0,h.duration-h.t);
      h.lastPlayer = {x:p.x,y:p.y};
      if (h.t < h.duration-eps) return result;
      Object.assign(h,{phase:"active", t:0, hitDone:false});
      e.slamT = 0;
      stormLaunch(h,options);
      result.impact = true;
      return result;
    }
    if (h.phase === "active") {
      if (h.waiting) {
        // Inter-wave pause: front and hit judgement are frozen; the player
        // keeps moving (lastPlayer tracks) but cannot be hit in the gap.
        // Wave increment happens ONLY here / at the relaunch decision below.
        h.waveT += dt;
        h.lastPlayer = {x:p.x,y:p.y};
        if (h.waveT >= S.wavePause-eps) {
          h.wave = (h.wave || 0) + 1;
          stormLaunch(h,options); h.lastPlayer = {x:p.x,y:p.y};
          result.impact = true;
        }
        return result;
      }
      const from = h.lastPlayer || p;
      let travelled = 0, guard = 0;
      while (travelled < dt-eps && guard++ < 64) {
        const chunk = Math.min(dt-travelled, 8/S.speed);
        const f1 = (travelled+chunk)/dt;
        const pt = {x:from.x+(p.x-from.x)*f1, y:from.y+(p.y-from.y)*f1};
        const d = distance(h,pt), a = aim(h,pt);
        h.front += S.speed*chunk;
        if (!h.hitDone && d >= Math.max(S.inner, h.front-S.band) && d <= h.front &&
            d <= stormLimit(h,a) && !inAngle(a,h.gapAngle,S.gapHalf) &&
            clearStrike(h,pt,options)) {
          h.hitDone = true;
          result.hit = {kind:h.kind, damage:S.damage,
            knock:{dx:Math.cos(a),dy:Math.sin(a),remaining:96,duration:.25,stopAtWall:true}};
        }
        travelled += chunk;
        if (h.shapes[0]) h.shapes[0].front = h.front;
      }
      h.lastPlayer = {x:p.x,y:p.y};
      h.waveT += dt;
      const maxLimit = Math.max(...(h.limits || [S.reach]));
      if (h.front >= maxLimit + S.band-eps) {
        const total = h.enragedAtStart ? 3 : 2;
        if ((h.wave || 0) + 1 >= total) { h.hitDone = false; recover(e,h,S.recovery); }
        else if (h.waveT >= S.wavePause-eps) {
          h.wave = (h.wave || 0) + 1;
          stormLaunch(h,options); result.impact = true;
        } else { h.waiting = true; h.front = maxLimit + S.band; if (h.shapes[0]) h.shapes[0].front = h.front; }
      }
      return result;
    }
    e.slamRecoverT = Math.max(0,h.duration-h.t);
    if (h.t >= h.duration-eps) finish(e,h,S.cooldown,result);
    return result;
  }

  // ---- 高速突進 ----
  function dashLane(e,h,p,options) {
    const D = PARAMS.dash, a = aim(h,p);
    const dx = Math.cos(a), dy = Math.sin(a), blocked = options.escapeBlocked;
    const wanted = Math.min(D.speed*0.6, distance(h,p)+D.maxExtra);
    let len = 0;
    while (len < wanted) {
      const next = Math.min(len+8, wanted);
      if (blocked(h.x+next*dx, h.y+next*dy - h.footOffsetY, 32, h.x+len*dx, h.y+len*dy - h.footOffsetY)) break;
      len = next;
    }
    return {angle:a, length:len, endX:h.x+dx*len, endY:h.y+dy*len};
  }
  function stepDash(e,h,p,dt,options,result) {
    const D = PARAMS.dash;
    h.t += dt;
    if (h.phase === "telegraph") {
      e.slamT = Math.max(0,h.duration-h.t);
      h.lastPlayer = {x:p.x,y:p.y};
      if (h.t < h.duration-eps) return result;
      Object.assign(h,{phase:"active", t:0, travelled:0, hitDone:false});
      e.slamT = 0; e.faceAng = h.angle;
      result.impact = true;
      return result;
    }
    if (h.phase === "active") {
      const from = h.lastPlayer || p;
      let travelled = 0, guard = 0;
      while (travelled < dt-eps && guard++ < 128) {
        const chunk = Math.min(dt-travelled, 8/D.speed);
        const stepLen = Math.min(D.speed*chunk, h.length-h.travelled);
        if (stepLen <= 0) break;
        const f1 = (travelled+chunk)/dt;
        const pt = {x:from.x+(p.x-from.x)*f1, y:from.y+(p.y-from.y)*f1};
        const stepEnd = h.travelled + stepLen;
        const nx = h.x + Math.cos(h.angle)*stepEnd, ny = h.y + Math.sin(h.angle)*stepEnd;
        if (typeof options.escapeBlocked === "function" &&
            options.escapeBlocked(nx, ny-h.footOffsetY, 32, e.x, e.y)) break;
        e.x = nx - 0; e.y = ny - h.footOffsetY;
        h.travelled += stepLen; travelled += chunk;
        if (!h.hitDone && segDist(pt.x,pt.y,h.x,h.y,nx,ny) <= D.r + D.playerRadius) {
          h.hitDone = true;
          result.hit = {kind:h.kind, damage:D.damage,
            knock:{dx:Math.cos(h.angle),dy:Math.sin(h.angle),remaining:88,duration:.22,stopAtWall:true}};
        }
        if (h.travelled >= h.length-eps) break;
      }
      h.lastPlayer = {x:p.x,y:p.y};
      if (h.travelled >= h.length-eps) recover(e,h,D.recovery);
      return result;
    }
    e.slamRecoverT = Math.max(0,h.duration-h.t);
    if (h.t >= h.duration-eps) finish(e,h,D.cooldown,result);
    return result;
  }

  function startLab(e,p,options,kind) {
    const footOffsetY = Math.max(0, Number(options.bossVisualFootOffsetY) || 0);
    const origin = {x:e.x, y:e.y+footOffsetY};
    // NOTE: no `tengu:true` on lab hazards — every existing .tengu dispatch
    // point in the base game must never mistake a lab hazard for a base cast.
    // Snapshot enrage at cast start: mid-cast hp crossing 50% (latch may fire
    // later) must not change this cast's wave count or its verified exit.
    const base = {kind, sakura:true, tenguLab:true, phase:"telegraph", t:0,
      enragedAtStart: enraged(e),
      x:origin.x, y:origin.y, footOffsetY, lastPlayer:{x:p.x,y:p.y}, hit:false};
    if (kind === "tenguPhantom") {
      const P = PARAMS.phantom;
      if (distance(origin,p) > P.range || !clearStrike(origin,p,options)) return false;
      const bodies = phantomBodies(origin,p,options);
      if (!bodies) return "unsafe";
      const limits = bodies.map(b => sectorClipReach(b,aim(b,p),P.half,P.reach,options));
      const exit = phantomExit(origin,bodies,p,options,limits);
      if (!exit) return "unsafe";
      const counter = e._tenguLabPhantomCount || 0;
      const rngPick = typeof options.rng === "function" ? Math.floor(options.rng()*3) : counter % 3;
      const realIndex = clamp(Number.isFinite(rngPick) ? rngPick : 0, 0, 2);
      e._tenguLabPhantomCount = counter + 1;
      const a0 = aim(origin,p);
      const h = {...base, duration:exit.warning, escapePoint:exit,
        windDir:a0 + .6, fanTrack:a0, realIndex, wave:0, waveT:0, shots:[],
        clones: bodies.map((b,i) => ({x:b.x, y:b.y, isReal:i === realIndex,
          lockedAngle: aim(b,p), limit:limits[i]})),
        shapes: bodies.map((b,i) => ({type:"sector", x:b.x, y:b.y, angle:aim(b,p),
          half:P.half, inner:P.inner, r:limits[i],
          live:i === realIndex, phantom:i !== realIndex}))};
      e.faceAng = a0; e.slamT = h.duration; e.hazard = h;
      return true;
    }
    if (kind === "tenguStorm") {
      const S = PARAMS.storm;
      if (distance(origin,p) > S.range) return false;
      const h = {...base, x:origin.x, y:origin.y,
        gapAngle: aim(origin,p) + Math.PI/2, wave:0, waveT:0, waiting:false, front:S.inner, limits:null, hitDone:false};
      h.duration = S.warning;
      const exit = walkingExit(p,options,S.warning,S.extended,[
        q => distance(origin,q) <= S.inner - S.playerRadius,
        q => inAngle(aim(origin,q), h.gapAngle, S.gapHalf) && distance(origin,q) <= S.reach,
        q => !clearStrike(origin,q,options,2) || distance(origin,q) > S.reach
      ]);
      if (!exit) return "unsafe";
      h.duration = exit.warning; h.escapePoint = exit;
      h.limits = stormLimits(h,options);
      h.shapes = [{type:"storm", x:h.x, y:h.y, inner:S.inner, reach:S.reach,
        gapAngle:h.gapAngle, gapHalf:S.gapHalf, limits:h.limits.slice(), front:S.inner,
        samples:S.samples, stepped:true}];
      e.faceAng = aim(origin,p); e.slamT = h.duration; e.hazard = h;
      return true;
    }
    // tenguDash
    const D = PARAMS.dash;
    if (distance(origin,p) > D.range || !clearStrike(origin,p,options)) return false;
    const h = {...base, footOffsetY};
    const lane = dashLane(e,{...origin,footOffsetY},p,options);
    if (lane.length < D.minLength) return "unsafe";
    const exit = walkingExit(p,options,D.warning,D.extended,[
      q => segDist(q.x,q.y,origin.x,origin.y,lane.endX,lane.endY) > D.r + D.playerRadius + 4
    ]);
    if (!exit) return "unsafe";
    Object.assign(h,{angle:lane.angle, length:lane.length, endX:lane.endX, endY:lane.endY,
      duration:exit.warning, escapePoint:exit,
      // Preview radius INCLUDES the player radius: shape.r === hit radius.
      shapes:[{type:"lane", x:origin.x, y:origin.y, endX:lane.endX, endY:lane.endY,
        angle:lane.angle, r:D.r + D.playerRadius}]});
    e.faceAng = lane.angle; e.slamT = h.duration; e.hazard = h;
    return true;
  }

  function start(e,p,options={}) {
    if (!enabled(e,options) || !p || e.hp <= 0 || e.shield || e.hazard || options.paused ||
        options.frozen || options.playerForcedMove || typeof options.escapeBlocked !== "function") return false;
    const forced = Object.hasOwn(MOVES, options.tenguLabMove) ? options.tenguLabMove
      : Object.hasOwn(MOVES, options.tenguMove) ? options.tenguMove : null;
    const kind = forced || ORDER[(e.tenguLabTurn || 0) % ORDER.length];
    latchEnrage(e);
    if (kind === "tenguSweep" || kind === "tenguCombo") {
      const base = baseTengu(options);
      if (!base?.start) return false;
      const before = e.tenguTurn || 0;
      const ok = base.start(e,p,{...options, tenguMove:kind});
      if (ok) { /* base owns tenguTurn; lab turn advances on finish */ }
      else {
        if ((e.tenguTurn || 0) !== before) e.tenguTurn = before; // base turn stays base-owned
        // Base is called forced, so it never advances its own turn here.
        // Distinguish its two failure points ourselves, mirroring base order:
        // range/clear failure (before its turn increment) must NOT advance,
        // while a walking-exit failure after range/clear passed MUST advance
        // the lab turn, or a no-exit combo starves all later lab moves.
        const range = kind === "tenguSweep" ? PRESERVED.sweep.range : PRESERVED.combo.range;
        const origin = {x:e.x, y:e.y + Math.max(0,Number(options.bossVisualFootOffsetY) || 0)};
        if (kind === "tenguCombo" && distance(origin,p) <= range && clearStrike(origin,p,options))
          e.tenguLabTurn = (e.tenguLabTurn || 0) + 1;
      }
      return ok;
    }
    // startLab tri-state: true | false (out of range / no line: do not advance,
    // retry after pursuit closes distance, as base) | "unsafe" (in range but
    // no verified exit / no legal lane or bodies: advance, as base safe-skip).
    const ok = startLab(e,p,options,kind);
    if (ok === "unsafe") e.tenguLabTurn = (e.tenguLabTurn || 0) + 1;
    if (ok !== true) e.attackCd = .65;
    return ok === true;
  }

  function step(e,p,dt,options={}) {
    const result = {hit:null, started:false, finished:false, warning:false, impact:false, enragedNow:false};
    if (!e) return result;
    if (e.hp <= 0 || e.dying || e.shield) { clear(e); return result; }
    // Frozen frames (pause/reading) must not latch enrage or mutate anything:
    // death/shield clearing above stays first, latch happens only on live steps.
    if (!p || !(dt > 0) || options.paused || options.frozen) return result;
    result.enragedNow = latchEnrage(e);
    if (!e.hazard) {
      e.attackCd = Math.max(0,(e.attackCd || 0)-dt);
      if (!e.attackCd && start(e,p,options)) {
        result.started = true;
        result.warning = e.hazard.phase === "telegraph";
      }
      return result;
    }
    const h = e.hazard;
    if (h.tenguLab) {
      // Gate turned off mid-cast: clear like base casts do, never keep stepping.
      if (!enabled(e,options)) { clear(e); return result; }
      if (h.kind === "tenguPhantom") stepPhantom(e,h,p,dt,options,result);
      else if (h.kind === "tenguStorm") stepStorm(e,h,p,dt,options,result);
      else if (h.kind === "tenguDash") stepDash(e,h,p,dt,options,result);
      if (result.finished) { /* finish() already cleared */ }
      return result;
    }
    if (h.tengu && (h.kind === "tenguSweep" || h.kind === "tenguCombo")) {
      const base = baseTengu(options);
      if (!base?.step) { clear(e); return result; }
      const beforeTurn = e.tenguLabTurn || 0;
      const r = base.step(e,p,dt,options);
      Object.assign(result,{hit:r.hit||null, started:r.started, finished:r.finished,
        warning:r.warning, impact:r.impact});
      if (r.finished) e.tenguLabTurn = beforeTurn + 1;
      return result;
    }
    return result;
  }

  const api = Object.freeze({MOVES, ORDER, LAB_KINDS, PARAMS, PRESERVED, supports, enabled,
    bossMechanicsOf, enraged, latchEnrage, start, step, clear, resetLabState, describeClones,
    stormSafe, stormLimitAt, walkingExitFallback});
  root.SAKURA_TENGU_LAB = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
