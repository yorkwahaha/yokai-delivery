'use strict';
// M7-95 Stage 3 (sakura-pass) independent boss personalization module.
// Scope: W1 ancient-sakura-guardian (Root Warden), W2 night-sakura-princess
// (Petal Mirage), W3 ancient-sakura-guardian gatekeeper (Snare & Intercept).
// W4 sakura-tengu (e.final / bossIndex===3) is explicitly preserved untouched.
// Visuals: Stage 1 hand-painted ink assets + approved Stage 3 rasters only.
// Zero new textures, zero per-frame canvas uploads, zero pink warning boxes.
(() => {
  const root = typeof window !== 'undefined' ? window : globalThis;
  const PI = Math.PI, TAU = PI * 2;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const normAng = a => {
    while (a > PI) a -= TAU;
    while (a < -PI) a += TAU;
    return a;
  };
  function segDist(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
  }

  const TOWN_VFX = 'assets/img/stages/night-town/bosses/night-town-boss/vfx/night-town-boss__';
  const INK_SRC = Object.freeze({
    brush: TOWN_VFX + 'charge-single-b13.webp?v=b13-single1',
    rock: TOWN_VFX + 'slam-earth-warning.webp?v=20261031-charge-path1',
  });

  const SFX_MAP = Object.freeze({
    rootWarn: { method: 'sakuraBloomWarn', key: 'M7S3RootWarn', path: 'enemies/sakura-tengu/sakura-tengu__root-warn', vol: 0.46 },
    rootImpact: { method: 'sakuraBloomImpact', key: 'M7S3RootHit', path: 'enemies/sakura-tengu/sakura-tengu__root-impact', vol: 0.62 },
    fanWarn: { method: 'sakuraFanWarn', key: 'M7S3FanWarn', path: 'enemies/sakura-tengu/sakura-tengu__feather-warn', vol: 0.44 },
    fanCast: { method: 'sakuraFanCast', key: 'M7S3FanCast', path: 'enemies/sakura-tengu/sakura-tengu__feather-cast', vol: 0.56 },
    rushWarn: { method: 'sakuraRushWarn', key: 'M7S3RushWarn', path: 'enemies/sakura-tengu/sakura-tengu__rush-warn', vol: 0.46 },
    rushCast: { method: 'sakuraRushCast', key: 'M7S3RushCast', path: 'enemies/sakura-tengu/sakura-tengu__rush-cast', vol: 0.58 },
    slice: { key: 'M7Slice', path: 'skills/boomerang/boomerang__cast', vol: 0.42 },
    bell: { key: 'M7Bell', path: 'enemies/kyoto-crow-bell-courier/kyoto-crow-bell-courier__rally-warning', vol: 0.48 },
    mirage: { key: 'M7S3Mirage', path: 'skills/shikigami/shikigami__vanish', vol: 0.46 },
    scrape: { key: 'M7Scrape', path: 'enemies/yomi-cinder-priestess/yomi-cinder-priestess__fault-line-warning', vol: 0.52 },
    crash: { key: 'M7Crash', path: 'system/system__shield-break', vol: 0.62 },
  });


  const WAVES = Object.freeze({
    0: Object.freeze({
      role: 'w1-root-warden',
      label: '千年櫻守（盤根守衛）',
      strategy: 'grounded-anchor',
      signatures: Object.freeze(['w1RootShockwave', 'w1CanopyDrop']),
      basic: 'w1BasicSweep',
    }),
    1: Object.freeze({
      role: 'w2-petal-mirage',
      label: '夜櫻鬼姬（鏡扇幻步）',
      strategy: 'illusion-boomerang',
      signatures: Object.freeze(['w2BoomerangFans', 'w2MirageStep']),
      basic: 'w2BasicFanFlick',
    }),
    2: Object.freeze({
      role: 'w3-gate-stalker',
      label: '守門櫻守（圍柵截擊）',
      strategy: 'corral-and-intercept',
      signatures: Object.freeze(['w3SnareCorral', 'w3InterceptCharge']),
      basic: 'w3BasicShove',
    }),
    3: Object.freeze({
      role: 'w4-tengu-preserve',
      label: '櫻鬼·花天狗（保留現有核准版與天羽驟雨 R3）',
      strategy: 'preserve-existing',
      preserved: true,
    }),
  });

  const ink = { brush: null, rock: null, promises: null };
  function preload() {
    if (ink.promises) return ink.promises;
    if (typeof Image !== 'function') return (ink.promises = []);
    const loadOne = src => {
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
      const p = typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve();
      return { img, p };
    };
    const b = loadOne(INK_SRC.brush);
    const r = loadOne(INK_SRC.rock);
    ink.brush = b.img;
    ink.rock = r.img;
    ink.promises = [b.p, r.p];
    return ink.promises;
  }

  function playCue(id, volScale = 1, result = null) {
    const spec = SFX_MAP[id];
    if (!spec) return;
    const audio = root.AUDIO;
    if (audio) {
      if (spec.method && typeof audio[spec.method] === 'function') {
        audio[spec.method]();
      } else if (typeof audio.playOptionalCue === 'function') {
        audio.playOptionalCue(spec.key, 'assets/audio/sfx/' + spec.path + '.mp3', spec.vol * volScale);
      }
    }
    if (result) {
      result.cues.push(id);
      result.events.push({ sound: spec.key, s3Cue: id });
    }
  }

  function supports(e, options = {}) {
    if (root.M7?.index !== 3 || !e || !e.officialWaveBoss || e.final) return false;
    if (e.clone || e.isClone || e.summon || e.isSummon || e.trialClone) return false;
    const stageId = e.stageId || options?.stageId;
    if (stageId !== 'sakura-pass') return false;
    return e.bossIndex === 0 || e.bossIndex === 1 || e.bossIndex === 2;
  }

  function roster(e) {
    if (!supports(e)) return false;
    const spec = WAVES[e.bossIndex];
    e.s3NeonRole = spec.role;
    e.s3NeonStrategy = spec.strategy;
    e._s3Neon = { turn: 0, basicCd: 1.0, chainNext: null, escapeAnchor: null, mirageSign: 1, stalkSign: 1, stalkAge: 0, snareMarkers: [] };
    return true;
  }

  function ensureState(e) {
    if (!e._s3Neon) roster(e);
    return e._s3Neon;
  }

  function clearPose(e) {
    if (!e) return;
    delete e.trialPose;
    e.vanish = 1;
    if (e.pose === 'attack' && !(e.attackT > 0)) e.pose = 'idle';
  }

  function reset(e) {
    if (!e) return;
    if (e.hazard?.s3Neon) delete e.hazard;
    clearPose(e);
    e.slamT = 0;
    e.slamRecoverT = 0;
    e.attackT = 0;
    if (e._s3Neon) {
      e._s3Neon.chainNext = null;
      e._s3Neon.snareMarkers = [];
    }
  }

  function getFootOrigin(e, options) {
    const footOffsetY = Math.max(0, Number(options?.bossVisualFootOffsetY) || 0);
    return { x: e.x, y: e.y + footOffsetY, footOffsetY };
  }

  function rayClearLength(x, y, ang, maxLen, radius, blocked) {
    let len = 0;
    const step = 8;
    while (len + step <= maxLen) {
      const nx = x + Math.cos(ang) * (len + step);
      const ny = y + Math.sin(ang) * (len + step);
      if (blocked(nx, ny, radius)) break;
      len += step;
    }
    return len;
  }

  function pickWalkableDropSpots(p, baseAng, offsets, r, blocked) {
    const out = [];
    for (let i = 0; i < offsets.length; i++) {
      const o = offsets[i];
      const cos = Math.cos(baseAng), sin = Math.sin(baseAng);
      const x = p.x + cos * o.fwd - sin * o.side;
      const y = p.y + sin * o.fwd + cos * o.side;
      if (!blocked(x, y, 18)) out.push({ x, y, r, delay: o.delay, active: false, hitDone: false, soundDone: false });
    }
    if (!out.length) out.push({ x: p.x, y: p.y, r, delay: 0, active: false, hitDone: false, soundDone: false });
    return out;
  }

  function pickMirageFlankTarget(e, p, st, blocked) {
    const base = Math.atan2(e.y - p.y, e.x - p.x);
    const sign = st.mirageSign || 1;
    st.mirageSign = -sign;
    const candidates = [
      base + sign * 1.48,
      base - sign * 1.48,
      base + sign * 2.18,
      base - sign * 2.18,
      base + PI * 0.92,
    ];
    for (const ang of candidates) {
      for (const rad of [185, 155, 215]) {
        const tx = p.x + Math.cos(ang) * rad;
        const ty = p.y + Math.sin(ang) * rad;
        if (!blocked(tx, ty, 28) && dist({ x: tx, y: ty }, p) >= 132) {
          return { x: tx, y: ty };
        }
      }
    }
    return { x: e.x, y: e.y };
  }

  function startBasic(e, p, options, origin, angle, result) {
    const kind = WAVES[e.bossIndex].basic;
    const windup = e.bossIndex === 1 ? 0.38 : 0.42;
    const active = 0.14;
    const recovery = 0.34;
    const h = {
      kind,
      s3Neon: true,
      sakura: true,
      basic: true,
      wave: e.bossIndex + 1,
      phase: 'telegraph',
      t: 0,
      duration: windup,
      activeDuration: active,
      recoveryDuration: recovery,
      x: origin.x,
      y: origin.y,
      footOffsetY: origin.footOffsetY,
      angle,
      reach: e.bossIndex === 1 ? 94 : 96,
      arc: e.bossIndex === 1 ? 0.88 : 0.98,
      damage: e.bossIndex === 1 ? 10 : 11,
      hit: false,
      noGroundWarning: true,
    };
    e.hazard = h;
    e.faceAng = angle;
    e._s3Neon.basicCd = 2.0;
    result.started = true;
    playCue(e.bossIndex === 1 ? 'slice' : e.bossIndex === 2 ? 'scrape' : 'rushWarn', 0.65, result);
    return true;
  }

  function startSignature(e, p, options, origin, angle, result) {
    const st = ensureState(e);
    const blocked = options.blocked || (() => false);
    const escBlocked = options.escapeBlocked || blocked;
    const d = dist(origin, p);
    let kind;
    if (e.bossIndex === 0) {
      // W1: Root Warden alternates grounded shockwave & canopy drop; if an obstacle
      // sits directly in front of the trunk, use Canopy Drop instead of slamming a wall.
      const frontBlocked = blocked(origin.x + Math.cos(angle) * 95, origin.y + Math.sin(angle) * 95, 20);
      if ((d > 290 && st.turn % 2 === 0) || frontBlocked) kind = 'w1CanopyDrop';
      else kind = st.turn % 2 === 0 ? 'w1RootShockwave' : 'w1CanopyDrop';
      st.turn++;
    } else if (e.bossIndex === 1) {
      // W2: Night Sakura Princess alternates Boomerang Fans & Mirage Step Slash
      kind = st.turn % 2 === 0 ? 'w2BoomerangFans' : 'w2MirageStep';
      st.turn++;
    } else {
      // W3: Gatekeeper Sakura Warden chains Snare Corral -> Intercept Charge
      if (st.chainNext === 'w3InterceptCharge') {
        kind = 'w3InterceptCharge';
        st.chainNext = null;
      } else {
        kind = st.turn % 2 === 0 ? 'w3SnareCorral' : 'w3InterceptCharge';
        st.turn++;
      }
    }

    let h;
    if (kind === 'w1RootShockwave') {
      const nodes = [];
      for (let i = 0; i < 3; i++) {
        const len = 95 + i * 96;
        const nx = origin.x + Math.cos(angle) * len;
        const ny = origin.y + Math.sin(angle) * len;
        if (blocked(nx, ny, 20)) break;
        nodes.push({ x: nx, y: ny, r: 46, delay: i * 0.14, active: false, soundDone: false });
      }
      if (!nodes.length) nodes.push({ x: origin.x + Math.cos(angle) * 70, y: origin.y + Math.sin(angle) * 70, r: 46, delay: 0, active: false, soundDone: false });
      h = {
        kind, s3Neon: true, sakura: true, wave: 1,
        phase: 'telegraph', t: 0, duration: 0.78,
        activeDuration: nodes[nodes.length - 1].delay + 0.38,
        recoveryDuration: 1.08,
        x: origin.x, y: origin.y, footOffsetY: origin.footOffsetY,
        angle, r: 46, reach: 315, damage: 17, hit: false,
        nodes, bodyFirst: true,
      };
      playCue('rootWarn', 1, result);
    } else if (kind === 'w1CanopyDrop') {
      const spots = pickWalkableDropSpots(p, angle, [
        { fwd: 0, side: 0, delay: 0 },
        { fwd: 62, side: -116, delay: 0.18 },
        { fwd: -52, side: 116, delay: 0.36 },
      ], 50, escBlocked);
      h = {
        kind, s3Neon: true, sakura: true, wave: 1,
        phase: 'telegraph', t: 0, duration: 0.96,
        activeDuration: spots[spots.length - 1].delay + 0.26,
        recoveryDuration: 0.92,
        x: origin.x, y: origin.y, footOffsetY: origin.footOffsetY,
        angle, r: 50, reach: 480, damage: 16, hit: false,
        spots, groundWarn: true,
      };
      playCue('fanWarn', 1, result);
    } else if (kind === 'w2BoomerangFans') {
      const spreads = [-0.42, 0.42];
      const fans = spreads.map(s => {
        const a = angle + s;
        const maxLen = Math.max(150, rayClearLength(origin.x, origin.y, a, 325, 14, blocked));
        return {
          angle: a, maxLen,
          startX: origin.x, startY: origin.y,
          apexX: origin.x + Math.cos(a) * maxLen,
          apexY: origin.y + Math.sin(a) * maxLen,
          x: origin.x, y: origin.y,
          spin: 0,
        };
      });
      h = {
        kind, s3Neon: true, sakura: true, wave: 2,
        phase: 'telegraph', t: 0, duration: 0.72,
        outDur: 0.58, hoverDur: 0.22, retDur: 0.58,
        activeDuration: 1.38,
        recoveryDuration: 1.05,
        x: origin.x, y: origin.y, footOffsetY: origin.footOffsetY,
        angle, r: 26, reach: 360, damage: 15, hit: false,
        fans, hoverCueDone: false, returnCueDone: false,
        returnAnchorX: origin.x, returnAnchorY: origin.y,
        groundWarn: true,
      };
      playCue('fanWarn', 0.9, result);
      playCue('slice', 0.8, result);
    } else if (kind === 'w2MirageStep') {
      const target = pickMirageFlankTarget(e, p, st, blocked);
      h = {
        kind, s3Neon: true, sakura: true, wave: 2,
        phase: 'telegraph', sub: 'step', t: 0,
        stepDur: 0.42, windupDur: 0.68,
        duration: 1.10,
        activeDuration: 0.34,
        recoveryDuration: 1.12,
        fromX: e.x, fromY: e.y,
        toX: target.x, toY: target.y,
        decoyX: e.x, decoyY: e.y,
        decoyFace: angle, decoyAlpha: 0.46,
        x: origin.x, y: origin.y, footOffsetY: origin.footOffsetY,
        angle, dashLen: 150, dashMoved: 0,
        r: 112, arc: 0.94, reach: 240, damage: 15, hit: false,
        windupLocked: false, bodyFirst: true,
      };
      playCue('mirage', 1, result);
    } else if (kind === 'w3SnareCorral') {
      // Open C-arc behind/flanking player leaving clear forward/side escape corridor.
      const away = Math.atan2(p.y - origin.y, p.x - origin.x);
      const spots = pickWalkableDropSpots(p, away, [
        { fwd: 108, side: 0, delay: 0 },
        { fwd: 42, side: -112, delay: 0.08 },
        { fwd: 42, side: 112, delay: 0.08 },
      ], 46, escBlocked);
      st.escapeAnchor = { x: p.x, y: p.y };
      st.chainNext = 'w3InterceptCharge';
      h = {
        kind, s3Neon: true, sakura: true, wave: 3,
        phase: 'telegraph', t: 0, duration: 0.84,
        activeDuration: 0.38,
        recoveryDuration: 0.34,
        x: origin.x, y: origin.y, footOffsetY: origin.footOffsetY,
        angle, r: 46, reach: 460, damage: 15, hit: false,
        spots, groundWarn: true, chainsInto: 'w3InterceptCharge',
      };
      playCue('rootWarn', 1, result);
    } else {
      // w3InterceptCharge: reads player escape from snareCorral once, commits once, never homes.
      let aimX = p.x, aimY = p.y, leadDist = 0;
      if (st.escapeAnchor) {
        const vx = p.x - st.escapeAnchor.x, vy = p.y - st.escapeAnchor.y;
        const vLen = Math.hypot(vx, vy);
        if (vLen > 12) {
          leadDist = Math.min(95, vLen * 0.45);
          const lx = p.x + (vx / vLen) * leadDist;
          const ly = p.y + (vy / vLen) * leadDist;
          if (!blocked(lx, ly, 24)) { aimX = lx; aimY = ly; }
        }
        st.escapeAnchor = null;
      }
      const lockAng = Math.atan2(aimY - origin.y, aimX - origin.x);
      const wantLen = clamp(Math.hypot(aimX - origin.x, aimY - origin.y) + 125, 220, 440);
      const clearLen = Math.max(96, rayClearLength(e.x, e.y, lockAng, wantLen, 32, blocked));
      const wallCrash = clearLen < wantLen - 18;
      const speed = 630;
      h = {
        kind: 'w3InterceptCharge', s3Neon: true, sakura: true, wave: 3,
        phase: 'telegraph', t: 0, duration: 0.80,
        activeDuration: clamp(clearLen / speed, 0.24, 0.72),
        recoveryDuration: wallCrash ? 1.65 : 1.28,
        x: origin.x, y: origin.y, footOffsetY: origin.footOffsetY,
        startEx: e.x, startEy: e.y,
        angle: lockAng, length: clearLen, travelled: 0, speed,
        wallCrash, r: 40, reach: clearLen + 40, damage: 18, hit: false,
        leadDist: Math.round(leadDist), groundWarn: true,
      };
      playCue('scrape', 1, result);
      playCue('rushWarn', 0.85, result);
    }

    e.hazard = h;
    e.faceAng = h.angle;
    result.started = true;
    return true;
  }

  function applyBodyPose(e, h, u) {
    if (!h) { clearPose(e); return; }
    if (h.basic) {
      if (h.phase === 'telegraph') {
        e.trialPose = { lean: -0.14 * u, squash: 1 - 0.08 * u, stretchX: 1 + 0.06 * u, shakeX: 0, shakeY: 0 };
        e.pose = u > 0.72 ? 'attack' : 'idle';
      } else if (h.phase === 'active') {
        e.trialPose = { lean: 0.22, squash: 0.94, stretchX: 1.12, shakeX: 0, shakeY: 0 };
        e.pose = 'attack';
      } else {
        e.trialPose = { lean: 0.08 * (1 - u), squash: 1, stretchX: 1, shakeX: 0, shakeY: 0 };
        e.pose = 'idle';
      }
      return;
    }
    if (h.kind === 'w1RootShockwave') {
      if (h.phase === 'telegraph') {
        const trem = u > 0.35 ? Math.sin(h.t * 48) * 3.5 * u : 0;
        e.trialPose = { lean: -0.18 * u, squash: 1 - 0.24 * u, stretchX: 1 + 0.18 * u, shakeX: trem, shakeY: 0 };
        e.pose = u > 0.68 ? 'attack' : 'idle';
      } else if (h.phase === 'active') {
        e.trialPose = { lean: 0.22 * (1 - 0.4 * u), squash: 0.88 + 0.12 * u, stretchX: 1.10, shakeX: 0, shakeY: 0 };
        e.pose = 'attack';
      } else {
        e.trialPose = { lean: 0.12 * (1 - u), squash: 0.95 + 0.05 * u, stretchX: 1, shakeX: 0, shakeY: 0 };
        e.pose = 'idle';
      }
    } else if (h.kind === 'w1CanopyDrop') {
      if (h.phase === 'telegraph') {
        e.trialPose = { lean: -0.08 * u, squash: 1 + 0.12 * u, stretchX: 1 - 0.08 * u, shakeX: Math.sin(h.t * 32) * 2.4 * u, shakeY: 0 };
        e.pose = u > 0.72 ? 'attack' : 'idle';
      } else if (h.phase === 'active') {
        e.trialPose = { lean: 0.10, squash: 0.94, stretchX: 1.06, shakeX: 0, shakeY: 0 };
        e.pose = 'attack';
      } else {
        clearPose(e);
      }
    } else if (h.kind === 'w2BoomerangFans') {
      if (h.phase === 'telegraph') {
        e.trialPose = { lean: -0.18 * u, squash: 1 - 0.07 * u, stretchX: 1 + 0.07 * u, shakeX: 0, shakeY: 0 };
        e.pose = u > 0.45 ? 'attack' : 'idle';
      } else if (h.phase === 'active') {
        const hover = h.t >= h.outDur && h.t < h.outDur + h.hoverDur;
        e.trialPose = { lean: hover ? -0.10 : 0.14, squash: hover ? 1.04 : 0.95, stretchX: 1.04, shakeX: 0, shakeY: 0 };
        e.pose = 'attack';
      } else {
        e.trialPose = { lean: 0.08 * (1 - u), squash: 0.94 + 0.06 * u, stretchX: 1, shakeX: 0, shakeY: 0 };
        e.pose = 'idle';
      }
    } else if (h.kind === 'w2MirageStep') {
      if (h.phase === 'telegraph') {
        if (h.sub === 'step') {
          const su = clamp(h.t / h.stepDur, 0, 1);
          e.vanish = clamp(1 - 0.78 * Math.sin(su * PI), 0.22, 1);
          e.trialPose = { lean: 0.16, squash: 1.06, stretchX: 0.92, shakeX: 0, shakeY: 0 };
          e.pose = 'idle';
        } else {
          const wu = clamp((h.t - h.stepDur) / h.windupDur, 0, 1);
          e.vanish = clamp(0.35 + 0.65 * Math.min(1, wu * 2.5), 0.35, 1);
          const trem = wu > 0.45 ? Math.sin(h.t * 50) * 2.6 * wu : 0;
          e.trialPose = { lean: 0.18 * wu, squash: 1 - 0.14 * wu, stretchX: 1 + 0.14 * wu, shakeX: trem, shakeY: 0 };
          e.pose = 'attack';
        }
      } else if (h.phase === 'active') {
        e.vanish = 1;
        e.trialPose = { lean: 0.26, squash: 0.90, stretchX: 1.16, shakeX: 0, shakeY: 0 };
        e.pose = 'attack';
      } else {
        e.vanish = 1;
        e.trialPose = { lean: 0.14 * (1 - u), squash: 0.94 + 0.06 * u, stretchX: 1, shakeX: 0, shakeY: 0 };
        e.pose = 'idle';
      }
    } else if (h.kind === 'w3SnareCorral') {
      if (h.phase === 'telegraph') {
        e.trialPose = { lean: 0.14 * u, squash: 1 - 0.14 * u, stretchX: 1 + 0.10 * u, shakeX: Math.sin(h.t * 36) * 2 * u, shakeY: 0 };
        e.pose = u > 0.65 ? 'attack' : 'idle';
      } else if (h.phase === 'active') {
        e.trialPose = { lean: -0.10, squash: 1.06, stretchX: 0.96, shakeX: 0, shakeY: 0 };
        e.pose = 'attack';
      } else {
        clearPose(e);
      }
    } else if (h.kind === 'w3InterceptCharge') {
      if (h.phase === 'telegraph') {
        const trem = u > 0.30 ? Math.sin(h.t * 54) * 4.0 * u : 0;
        e.trialPose = { lean: 0.24 * u, squash: 1 - 0.26 * u, stretchX: 1 + 0.24 * u, shakeX: trem, shakeY: 0 };
        e.pose = u > 0.45 ? 'attack' : 'idle';
      } else if (h.phase === 'active') {
        e.trialPose = { lean: 0.28, squash: 0.84, stretchX: 1.22, shakeX: 0, shakeY: 0 };
        e.pose = 'attack';
      } else {
        const dizzy = h.wallCrash ? Math.sin(h.t * 16) * 3.5 * (1 - u) : 0;
        e.trialPose = { lean: 0.16 * (1 - u), squash: 0.90 + 0.10 * u, stretchX: 1.06 - 0.06 * u, shakeX: dizzy, shakeY: 0 };
        e.pose = 'idle';
      }
    }
  }

  function step(e, p, dt, options = {}, baseStep = null) {
    if (!supports(e, options)) {
      return typeof baseStep === 'function' ? baseStep(e, p, dt, options) : {};
    }
    const result = { events: [], cues: [] };
    if (!p || e.hp <= 0) { reset(e); return result; }
    if (e.shield) {
      if (e.hazard?.s3Neon) reset(e);
      return result;
    }
    const st = ensureState(e);
    if (st.snareMarkers.length) {
      for (const m of st.snareMarkers) m.ttl -= dt;
      st.snareMarkers = st.snareMarkers.filter(m => m.ttl > 0);
    }
    if (options.paused || !(dt > 0)) return result;

    st.basicCd = Math.max(0, (st.basicCd || 0) - dt);
    const origin = getFootOrigin(e, options);
    const blocked = options.blocked || (() => false);

    if (!e.hazard) {
      clearPose(e);
      e.attackCd = Math.max(0, (e.attackCd || 0) - dt);
      const d = dist(origin, p);
      const ang = Math.atan2(p.y - origin.y, p.x - origin.x);
      if (e.attackCd <= 0 && d <= 470) {
        startSignature(e, p, options, origin, ang, result);
        applyBodyPose(e, e.hazard, 0);
      } else if (st.basicCd <= 0 && d <= 94 && !st.chainNext) {
        startBasic(e, p, options, origin, ang, result);
        applyBodyPose(e, e.hazard, 0);
      }
      return result;
    }

    const h = e.hazard;
    if (!h.s3Neon) return typeof baseStep === 'function' ? baseStep(e, p, dt, options) : result;

    const before = h.t;
    h.t += dt;
    h.x = e.x;
    h.y = e.y + h.footOffsetY;

    if (h.phase === 'telegraph') {
      if (h.kind === 'w2MirageStep') {
        if (h.t < h.stepDur) {
          h.sub = 'step';
          const u = clamp(h.t / h.stepDur, 0, 1);
          const ease = u * u * (3 - 2 * u);
          const nx = h.fromX + (h.toX - h.fromX) * ease;
          const ny = h.fromY + (h.toY - h.fromY) * ease;
          if (!blocked(nx, ny, 24)) { e.x = nx; e.y = ny; }
          e.faceAng = Math.atan2(p.y - (e.y + h.footOffsetY), p.x - e.x);
        } else {
          h.sub = 'windup';
          if (!h.windupLocked) {
            h.windupLocked = true;
            h.angle = e.faceAng = Math.atan2(p.y - (e.y + h.footOffsetY), p.x - e.x);
            playCue('rushWarn', 1, result);
          }
          h.decoyAlpha = clamp(0.46 * (1 - (h.t - h.stepDur) / (h.windupDur * 0.72)), 0, 0.46);
        }
        h.x = e.x;
        h.y = e.y + h.footOffsetY;
      }

      if (h.t >= h.duration) {
        h.phase = 'active';
        h.t = 0;
        h.duration = h.activeDuration;
        result.impact = true;
        if (h.basic) {
          playCue(e.bossIndex === 1 ? 'slice' : 'rushCast', 0.75, result);
        } else if (h.kind === 'w1RootShockwave') {
          playCue('rootImpact', 1, result);
          result.events.push({ shake: 4 });
        } else if (h.kind === 'w2BoomerangFans') {
          playCue('fanCast', 1, result);
        } else if (h.kind === 'w2MirageStep') {
          playCue('fanCast', 1, result);
          h.decoyAlpha = 0;
        } else if (h.kind === 'w3InterceptCharge') {
          playCue('rushCast', 1, result);
          result.events.push({ shake: 3 });
        }
      }
      applyBodyPose(e, h, clamp(h.t / Math.max(0.001, h.duration), 0, 1));
      return result;
    }

    if (h.phase === 'active') {
      const activeDt = Math.max(0, Math.min(h.duration, h.t) - before);
      if (h.basic) {
        if (!h.hit && h.t >= 0.03 && dist(h, p) <= h.reach + 16) {
          const da = Math.abs(normAng(Math.atan2(p.y - h.y, p.x - h.x) - h.angle));
          if (da <= h.arc) {
            h.hit = true;
            result.hit = { kind: h.kind, damage: h.damage, x: p.x, y: p.y };
          }
        }
      } else if (h.kind === 'w1RootShockwave') {
        for (const node of h.nodes) {
          const live = h.t >= node.delay && before < node.delay + 0.24;
          node.active = live;
          if (live && !node.soundDone) {
            node.soundDone = true;
            if (node.delay > 0) playCue('rootImpact', 0.8, result);
          }
          if (live && !h.hit && dist(p, node) <= node.r + 16) {
            h.hit = true;
            result.hit = { kind: h.kind, damage: h.damage, x: node.x, y: node.y };
          }
        }
      } else if (h.kind === 'w1CanopyDrop') {
        for (const sp of h.spots) {
          const live = h.t >= sp.delay && before < sp.delay + 0.22;
          sp.active = live;
          if (live && !sp.soundDone) {
            sp.soundDone = true;
            playCue('rootImpact', 0.88, result);
          }
          if (live && !h.hit && dist(p, sp) <= sp.r + 16) {
            h.hit = true;
            result.hit = { kind: h.kind, damage: h.damage, x: sp.x, y: sp.y };
          }
        }
      } else if (h.kind === 'w2BoomerangFans') {
        if (h.t < h.outDur) {
          const u = clamp(h.t / h.outDur, 0, 1);
          const ease = 1 - Math.pow(1 - u, 2);
          for (const f of h.fans) {
            const old = { x: f.x, y: f.y };
            f.x = f.startX + (f.apexX - f.startX) * ease;
            f.y = f.startY + (f.apexY - f.startY) * ease;
            f.spin += dt * 18;
            if (!h.hit && segDist(p, old, f) <= h.r + 16) {
              h.hit = true;
              result.hit = { kind: h.kind, damage: h.damage, x: f.x, y: f.y };
            }
          }
        } else if (h.t < h.outDur + h.hoverDur) {
          if (!h.hoverCueDone) {
            h.hoverCueDone = true;
            h.returnAnchorX = e.x;
            h.returnAnchorY = e.y + h.footOffsetY;
            playCue('bell', 1, result);
          }
          for (const f of h.fans) f.spin += dt * 24;
        } else {
          if (!h.returnCueDone) {
            h.returnCueDone = true;
            playCue('slice', 1, result);
          }
          const ru = clamp((h.t - h.outDur - h.hoverDur) / h.retDur, 0, 1);
          const ease = ru * ru;
          const tx = e.x, ty = e.y + h.footOffsetY;
          h.returnAnchorX = tx;
          h.returnAnchorY = ty;
          for (const f of h.fans) {
            const old = { x: f.x, y: f.y };
            f.x = f.apexX + (tx - f.apexX) * ease;
            f.y = f.apexY + (ty - f.apexY) * ease;
            f.spin -= dt * 22;
            if (!h.hit && segDist(p, old, f) <= h.r + 16) {
              h.hit = true;
              result.hit = { kind: h.kind, damage: h.damage, x: f.x, y: f.y };
            }
          }
        }
      } else if (h.kind === 'w2MirageStep') {
        const move = Math.min(h.dashLen - h.dashMoved, (h.dashLen / Math.max(0.12, h.activeDuration * 0.72)) * activeDt);
        if (move > 0) {
          const steps = Math.max(1, Math.ceil(move / 10));
          for (let i = 0; i < steps; i++) {
            const nx = e.x + Math.cos(h.angle) * (move / steps);
            const ny = e.y + Math.sin(h.angle) * (move / steps);
            if (blocked(nx, ny, 24)) break;
            e.x = nx; e.y = ny; h.dashMoved += move / steps;
          }
        }
        h.x = e.x; h.y = e.y + h.footOffsetY;
        if (!h.hit && h.t >= 0.04 && h.t <= 0.24 && dist(h, p) <= h.r + 16) {
          const da = Math.abs(normAng(Math.atan2(p.y - h.y, p.x - h.x) - h.angle));
          if (da <= h.arc) {
            h.hit = true;
            result.hit = { kind: h.kind, damage: h.damage, x: p.x, y: p.y };
          }
        }
      } else if (h.kind === 'w3SnareCorral') {
        for (const sp of h.spots) {
          const live = h.t >= sp.delay && before < sp.delay + 0.26;
          sp.active = live;
          if (live && !sp.soundDone) {
            sp.soundDone = true;
            playCue('rootImpact', 0.9, result);
          }
          if (live && !h.hit && dist(p, sp) <= sp.r + 16) {
            h.hit = true;
            result.hit = { kind: h.kind, damage: h.damage, x: sp.x, y: sp.y };
          }
        }
      } else if (h.kind === 'w3InterceptCharge') {
        const move = Math.min(h.length - h.travelled, h.speed * activeDt);
        const steps = Math.max(1, Math.ceil(move / 10));
        for (let i = 0; i < steps; i++) {
          const old = { x: e.x, y: e.y + h.footOffsetY };
          const nx = e.x + Math.cos(h.angle) * (move / steps);
          const ny = e.y + Math.sin(h.angle) * (move / steps);
          if (blocked(nx, ny, 30)) { h.travelled = h.length; h.wallCrash = true; break; }
          e.x = nx; e.y = ny; h.travelled += move / steps;
          const cur = { x: e.x, y: e.y + h.footOffsetY };
          if (!h.hit && segDist(p, old, cur) <= h.r + 16) {
            h.hit = true;
            result.hit = { kind: h.kind, damage: h.damage, x: cur.x, y: cur.y };
          }
        }
        h.x = e.x; h.y = e.y + h.footOffsetY;
        if (h.travelled >= h.length - 0.5) h.t = h.duration;
      }

      if (h.t >= h.duration) {
        h.phase = 'recovery';
        h.t = 0;
        h.duration = h.recoveryDuration;
        if (h.kind === 'w3SnareCorral') {
          st.snareMarkers = h.spots.map(sp => ({ x: sp.x, y: sp.y, r: sp.r, ttl: 1.35 }));
          e.follow95 = true;
        }
        if (h.kind === 'w3InterceptCharge' && h.wallCrash) {
          playCue('crash', 1, result);
          result.events.push({ shake: 6 });
        }
        if (!h.basic && !h.chainsInto && !h.hit) {
          h.open95 = true;
        }
      }
      applyBodyPose(e, h, clamp(h.t / Math.max(0.001, h.duration), 0, 1));
      return result;
    }

    // Recovery phase
    e.slamRecoverT = Math.max(0, h.duration - h.t);
    applyBodyPose(e, h, clamp(h.t / Math.max(0.001, h.duration), 0, 1));
    if (h.t >= h.duration) {
      const nextCd = h.chainsInto ? 0.20 : h.basic ? 0.35 : (e.bossIndex === 1 ? 0.82 : 0.96);
      delete e.hazard;
      clearPose(e);
      e.attackCd = nextCd;
      e.slamRecoverT = 0;
      result.finished = true;
    }
    return result;
  }

  function footwork(e, p, dt, options = {}, baseFootwork = null) {
    if (!supports(e, options)) {
      return typeof baseFootwork === 'function' ? baseFootwork(e, p, dt, options) : false;
    }
    if (!p || e.hp <= 0 || e.shield || e.hazard || !(dt > 0) || options.paused) return false;
    const st = ensureState(e);
    const d = dist(e, p);
    if (d < 56 || d > 580) return false;
    const blocked = options.blocked || (() => false);
    const baseSpd = Number.isFinite(options.speed) ? options.speed : (e.speed || [118, 152, 146][e.bossIndex] || 130);
    st.stalkAge = (st.stalkAge || 0) + dt;
    let forward = 0, sideScale = 0, spd = baseSpd;

    if (e.bossIndex === 0) {
      // W1 Root Warden: heavy grounded anchor — advances deliberately, holds stance near mid-close.
      spd = baseSpd * 0.82;
      if (d > 210) { forward = 0.94; sideScale = 0.14; }
      else if (d > 135) { forward = 0.32; sideScale = 0.18; }
      else { forward = -0.18; sideScale = 0.12; }
    } else if (e.bossIndex === 1) {
      // W2 Night Sakura Princess: graceful mid-range lateral glide (200-300u).
      spd = baseSpd * 1.08;
      if (Math.floor(st.stalkAge / 1.9) !== st.stalkPeriod) {
        st.stalkPeriod = Math.floor(st.stalkAge / 1.9);
        if (d >= 160) st.stalkSign = -(st.stalkSign || 1);
      }
      if (d < 175) { forward = -0.58; sideScale = 0.80; }
      else if (d > 305) { forward = 0.72; sideScale = 0.68; }
      else { forward = 0.10; sideScale = 0.98; }
    } else {
      // W3 Gatekeeper Sakura Warden: predatory medium-range stalker cutting angles (215-295u).
      spd = baseSpd * 1.04;
      if (Math.floor(st.stalkAge / 2.3) !== st.stalkPeriod) {
        st.stalkPeriod = Math.floor(st.stalkAge / 2.3);
        st.stalkSign = -(st.stalkSign || 1);
      }
      if (d < 185) { forward = -0.42; sideScale = 0.90; }
      else if (d > 300) { forward = 0.84; sideScale = 0.52; }
      else { forward = 0.24; sideScale = 0.95; }
    }

    const fx = (p.x - e.x) / d, fy = (p.y - e.y) / d;
    const sign = st.stalkSign || 1;
    const vx = (fx * forward - fy * sideScale * sign) * spd * dt;
    const vy = (fy * forward + fx * sideScale * sign) * spd * dt;
    const steps = Math.max(1, Math.ceil(Math.hypot(vx, vy) / 8));
    const oldX = e.x, oldY = e.y;
    for (let i = 0; i < steps; i++) {
      if (!blocked(e.x + vx / steps, e.y)) e.x += vx / steps;
      if (!blocked(e.x, e.y + vy / steps)) e.y += vy / steps;
    }
    if (e.x === oldX && e.y === oldY) return false;
    e.faceAng = Math.atan2(p.y - e.y, p.x - e.x);
    return true;
  }

  function readyImg(img) {
    return img && img.complete !== false && img.naturalWidth > 0 ? img : null;
  }

  function stampSprite(spatial, ctx, img, x, y, w, h, opts = {}) {
    if (!readyImg(img)) return;
    const alpha = clamp(opts.alpha ?? 1, 0, 1);
    if (alpha <= 0.01) return;
    const angle = opts.angle || 0;
    if (spatial) {
      const dy = opts.anchorBottom ? -h : -h / 2;
      spatial.sprite(null, x, y, opts.depth ?? y, img,
        { dx: -w / 2, dy, dw: w, dh: h, u: 0, v: 0, uw: 1, vh: 1 },
        {
          kind: opts.kind || 'ink-warning',
          pass: opts.pass ?? spatial.Pass.warning,
          angle,
          alpha,
          scaleX: opts.scaleX ?? 1,
          height: opts.height || 0,
        });
      return;
    }
    if (!ctx) return;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(x, y - (opts.height || 0));
    if (angle) ctx.rotate(angle);
    if (opts.scaleX && opts.scaleX < 0) ctx.scale(-1, 1);
    ctx.drawImage(img, -w / 2, opts.anchorBottom ? -h : -h / 2, w, h);
    ctx.restore();
  }

  function stampInkDisk(spatial, ctx, x, y, r, u) {
    const img = readyImg(ink.rock);
    const a = 0.56 + 0.36 * clamp(u, 0, 1);
    stampSprite(spatial, ctx, img, x, y, r * 2.26, r * 2.54, {
      kind: 'ink-warning', pass: spatial?.Pass?.warning, alpha: a,
    });
  }

  function stampInkStrip(spatial, ctx, x, y, ang, len, halfW, u, maxAlpha = 0.88) {
    const img = readyImg(ink.brush);
    const a = clamp(0.42 + 0.48 * clamp(u, 0, 1), 0, maxAlpha);
    stampSprite(spatial, ctx, img,
      x + Math.cos(ang) * len * 0.5,
      y + Math.sin(ang) * len * 0.5,
      len + halfW * 1.4,
      halfW * 2.05,
      { kind: 'ink-warning', pass: spatial?.Pass?.warning, angle: ang, alpha: a });
  }

  function drawWarning(e, ctx, spatial, elapsed) {
    const h = e?.hazard;
    if (!h?.s3Neon || e.hp <= 0) return false;
    preload();
    const u = clamp(h.t / Math.max(0.001, h.duration), 0, 1);

    // Body-first melee & mirage moves: NO ground warning circles or pink boxes!
    if (h.basic || h.kind === 'w2MirageStep') return true;

    if (h.kind === 'w1RootShockwave') {
      if (h.phase === 'telegraph') {
        // Subtle dark-ink footing tremor + short root-direction crack (body crouch + facing is primary tell).
        stampInkDisk(spatial, ctx, h.x, h.y, 38 + 10 * u, u * 0.55);
        stampInkStrip(spatial, ctx, h.x, h.y, h.angle, 96 + 34 * u, 16, u * 0.72, 0.52);
      } else if (h.phase === 'active') {
        const last = h.nodes[h.nodes.length - 1];
        const len = dist(h, last);
        stampInkStrip(spatial, ctx, h.x, h.y, h.angle, len, 22, 0.85, 0.62);
      }
      return true;
    }

    if (h.kind === 'w1CanopyDrop' || h.kind === 'w3SnareCorral') {
      if (h.phase === 'telegraph') {
        for (const sp of h.spots) stampInkDisk(spatial, ctx, sp.x, sp.y, sp.r + 12, u);
      } else if (h.phase === 'active') {
        for (const sp of h.spots) {
          if (h.t < sp.delay + 0.04) stampInkDisk(spatial, ctx, sp.x, sp.y, sp.r + 12, 1);
        }
      }
      return true;
    }

    if (h.kind === 'w2BoomerangFans') {
      if (h.phase === 'telegraph') {
        // Thin directional ink streaks showing outbound V-throw lanes (clean center pocket!).
        for (const f of h.fans) stampInkStrip(spatial, ctx, f.startX, f.startY, f.angle, f.maxLen, 14, u, 0.62);
      } else if (h.phase === 'active' && h.t >= h.outDur && h.t < h.outDur + h.hoverDur) {
        // Brief bell-chime return ink thread back toward the princess's hand.
        const hu = clamp((h.t - h.outDur) / h.hoverDur, 0, 1);
        for (const f of h.fans) {
          const rx = h.returnAnchorX - f.apexX, ry = h.returnAnchorY - f.apexY;
          const rLen = Math.hypot(rx, ry), rAng = Math.atan2(ry, rx);
          if (rLen > 24) stampInkStrip(spatial, ctx, f.apexX, f.apexY, rAng, rLen, 11, hu, 0.56);
        }
      }
      return true;
    }

    if (h.kind === 'w3InterceptCharge' && h.phase === 'telegraph') {
      stampInkStrip(spatial, ctx, h.x, h.y, h.angle, h.length, h.r + 10, u, 0.88);
      return true;
    }

    return true;
  }

  function drawAir(e, ctx, spatial, elapsed) {
    if (!e || e.hp <= 0) return false;
    const st = e._s3Neon;
    const art = root.SAKURA_ART || {};
    const petals = typeof root.sakuraRasterPetals === 'function' ? root.sakuraRasterPetals() : null;
    const petalImg = petals && petals.length ? petals[Math.floor((elapsed || 0) * 6) % petals.length] : null;
    const airPass = spatial?.Pass?.air;
    const actorPass = spatial?.Pass?.actor;

    // W3 lingering visual root corral markers (non-damaging spatial context during intercept).
    if (st?.snareMarkers?.length) {
      const rootImg = readyImg(art.rootBloom) || readyImg(art.earthBreak);
      for (const m of st.snareMarkers) {
        const a = clamp(m.ttl / 1.35, 0, 1) * 0.68;
        stampSprite(spatial, ctx, rootImg, m.x, m.y, m.r * 2.1, m.r * 1.9, {
          kind: 's3-corral-post', pass: actorPass, depth: m.y, alpha: a, anchorBottom: true,
        });
      }
    }

    const h = e.hazard;
    if (!h?.s3Neon) return false;
    if (h.basic) {
      if (h.phase === 'active') {
        const blade = readyImg(art.windBlade);
        stampSprite(spatial, ctx, blade,
          h.x + Math.cos(h.angle) * 52, h.y + Math.sin(h.angle) * 52,
          120, 56, { kind: 's3-basic', pass: airPass, angle: h.angle, alpha: 0.78 });
      }
      return true;
    }

    if (h.kind === 'w1RootShockwave' && h.phase === 'active') {
      const burstImg = readyImg(art.rootBloom) || readyImg(art.earthBreak);
      const crackImg = readyImg(art.earthBreak);
      for (let i = 0; i < h.nodes.length; i++) {
        const node = h.nodes[i];
        if (h.t < node.delay) continue;
        const age = clamp((h.t - node.delay) / 0.36, 0, 1);
        const alpha = age < 0.72 ? 0.96 : (1 - age) * 3.4;
        const sc = 0.85 + 0.34 * Math.sin(age * PI);
        stampSprite(spatial, ctx, crackImg, node.x, node.y, node.r * 2.6 * sc, node.r * 1.8 * sc, {
          kind: 's3-root-crack', pass: spatial?.Pass?.warning, angle: h.angle, alpha: alpha * 0.9,
        });
        stampSprite(spatial, ctx, burstImg, node.x, node.y, node.r * 2.6 * sc, node.r * 2.4 * sc, {
          kind: 's3-root-burst', pass: actorPass, depth: node.y + 4, alpha, anchorBottom: true,
        });
        if (petals?.length) {
          stampSprite(spatial, ctx, petals[i % petals.length], node.x, node.y, 32, 32, {
            kind: 's3-root-petal', pass: airPass, angle: age * 6 + i, alpha: alpha * 0.85, height: 24 + age * 52,
          });
        }
      }
      return true;
    }

    if (h.kind === 'w1CanopyDrop' && h.phase === 'active') {
      const crackImg = readyImg(art.earthBreak);
      const rootImg = readyImg(art.rootBloom);
      for (let i = 0; i < h.spots.length; i++) {
        const sp = h.spots[i];
        const pre = sp.delay - h.t;
        if (pre > 0 && pre < 0.26) {
          const dropU = 1 - pre / 0.26;
          for (let k = 0; k < 3; k++) {
            const pImg = petals?.[((i + k) % petals.length)] || petalImg;
            const ox = Math.cos(k * 2.1 + h.t * 9) * (22 * (1 - dropU));
            const oy = Math.sin(k * 2.1 + h.t * 9) * (14 * (1 - dropU));
            stampSprite(spatial, ctx, pImg, sp.x + ox, sp.y + oy, 38, 38, {
              kind: 's3-canopy-fall', pass: airPass, angle: h.t * 8 + k, alpha: 0.92, height: (1 - dropU) * 150,
            });
          }
        } else if (h.t >= sp.delay && h.t < sp.delay + 0.30) {
          const age = clamp((h.t - sp.delay) / 0.30, 0, 1);
          const alpha = 1 - age * 0.85;
          stampSprite(spatial, ctx, crackImg, sp.x, sp.y, sp.r * 2.4, sp.r * 1.75, {
            kind: 's3-canopy-crack', pass: spatial?.Pass?.warning, alpha,
          });
          stampSprite(spatial, ctx, rootImg, sp.x, sp.y, sp.r * 2.2, sp.r * 2.0, {
            kind: 's3-canopy-burst', pass: actorPass, depth: sp.y + 4, alpha: alpha * 0.94, anchorBottom: true,
          });
        }
      }
      return true;
    }

    if (h.kind === 'w2BoomerangFans' && h.phase === 'active') {
      const blade = readyImg(art.windBlade);
      const hover = h.t >= h.outDur && h.t < h.outDur + h.hoverDur;
      for (let i = 0; i < h.fans.length; i++) {
        const f = h.fans[i];
        const sz = hover ? 104 : 92;
        stampSprite(spatial, ctx, blade, f.x, f.y, sz, sz * 0.48, {
          kind: 's3-fan-blade', pass: airPass, angle: f.spin, alpha: 0.94, height: 18,
        });
        if (petalImg) {
          stampSprite(spatial, ctx, petals[(i + 1) % petals.length] || petalImg,
            f.x - Math.cos(f.angle) * 20, f.y - Math.sin(f.angle) * 20, 32, 32, {
              kind: 's3-fan-petal', pass: airPass, angle: -f.spin * 0.6, alpha: 0.72, height: 16,
            });
        }
      }
      return true;
    }

    if (h.kind === 'w2MirageStep') {
      // Translucent petal decoy remains at departure point while real princess glides to flank!
      if (h.phase === 'telegraph' && h.decoyAlpha > 0.02) {
        const decoyImg = readyImg(root.sakuraNativeBossImage?.('night_sakura_princess_idle')) ||
          readyImg(root.ART?.night_sakura_princess_idle);
        const flip = Math.cos(h.decoyFace) < 0 ? -1 : 1;
        if (decoyImg) {
          stampSprite(spatial, ctx, decoyImg, h.decoyX, h.decoyY + h.footOffsetY, 138, 152, {
            kind: 's3-mirage-decoy', pass: actorPass, depth: h.decoyY + h.footOffsetY,
            alpha: h.decoyAlpha, scaleX: flip, anchorBottom: true,
          });
        }
        if (petals?.length) {
          for (let k = 0; k < 4; k++) {
            const a = (elapsed || 0) * 4.5 + k * (PI / 2);
            stampSprite(spatial, ctx, petals[k % petals.length],
              h.decoyX + Math.cos(a) * 34, h.decoyY + Math.sin(a) * 22, 28, 28, {
                kind: 's3-mirage-petal', pass: airPass, angle: a, alpha: h.decoyAlpha * 1.4, height: 22 + k * 8,
              });
          }
        }
      }
      if (h.phase === 'active') {
        const blade = readyImg(art.windBlade);
        const u = clamp(h.t / Math.max(0.01, h.duration), 0, 1);
        stampSprite(spatial, ctx, blade,
          h.x + Math.cos(h.angle) * 64, h.y + Math.sin(h.angle) * 64,
          178, 78, { kind: 's3-mirage-slash', pass: airPass, angle: h.angle + (u - 0.5) * 0.6, alpha: 0.94 * (1 - u * 0.5), height: 14 });
      }
      return true;
    }

    if (h.kind === 'w3SnareCorral' && h.phase === 'active') {
      const rootImg = readyImg(art.rootBloom);
      const crackImg = readyImg(art.earthBreak);
      for (const sp of h.spots) {
        if (h.t < sp.delay) continue;
        const age = clamp((h.t - sp.delay) / 0.32, 0, 1);
        const sc = 0.8 + 0.35 * Math.sin(age * PI);
        stampSprite(spatial, ctx, crackImg, sp.x, sp.y, sp.r * 2.3 * sc, sp.r * 1.6 * sc, {
          kind: 's3-snare-crack', pass: spatial?.Pass?.warning, alpha: 0.85,
        });
        stampSprite(spatial, ctx, rootImg, sp.x, sp.y, sp.r * 2.3 * sc, sp.r * 2.2 * sc, {
          kind: 's3-snare-root', pass: actorPass, depth: sp.y + 4, alpha: 0.95, anchorBottom: true,
        });
      }
      return true;
    }

    if (h.kind === 'w3InterceptCharge' && h.phase === 'active') {
      const blade = readyImg(art.windBlade);
      stampSprite(spatial, ctx, blade,
        h.x - Math.cos(h.angle) * 28, h.y - Math.sin(h.angle) * 28,
        156, 68, { kind: 's3-ram-wake', pass: airPass, angle: h.angle, alpha: 0.78, height: 12 });
      if (petals?.length) {
        for (let k = 0; k < 3; k++) {
          stampSprite(spatial, ctx, petals[k % petals.length],
            h.x - Math.cos(h.angle) * (42 + k * 28) + Math.sin(h.angle) * (k - 1) * 20,
            h.y - Math.sin(h.angle) * (42 + k * 28) - Math.cos(h.angle) * (k - 1) * 20,
            30, 30, { kind: 's3-ram-petal', pass: airPass, angle: h.angle + k, alpha: 0.82, height: 16 });
        }
      }
      return true;
    }

    return true;
  }

  const api = Object.freeze({
    version: 'm795-s3-neon-v1',
    waves: WAVES,
    inkSources: INK_SRC,
    preload,
    supports,
    roster,
    step,
    footwork,
    drawWarning,
    drawAir,
    reset,
  });

  root.SAKURA_ENCOUNTERS = api;
})();
