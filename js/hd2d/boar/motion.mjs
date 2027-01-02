// M7-ART-07-R2 bamboo-boar B2 choreography. Same atlas/rig as R1; only basic strike is rebuilt.
// Channels are rest-relative; poseFromChannels is the only bind.
import { poseFromChannels, TAU } from './rig-pose.mjs?v=20270102';

const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const ease = x => (1 - Math.cos(Math.PI * clamp(x))) / 2;
const lerp = (a, b, t) => a + (b - a) * t;
const LEGS = ['FL', 'FR', 'RL', 'RR'];
const CH = ['dx', 'dy', 'body', 'head', 'armor', 'armorTassel', 'bib', 'tail', 'sprig'];

const rest = () => ({
  dx: 0, dy: 0, body: 0, head: 0, armor: 0, armorTassel: 0, bib: 0, tail: 0, sprig: 0,
  feet: { FL: [0, 0], FR: [0, 0], RL: [0, 0], RR: [0, 0] },
});

function mix(a, b, t) {
  const o = rest();
  for (const k of CH) o[k] = lerp(a[k] || 0, b[k] || 0, t);
  for (const id of LEGS) {
    const fa = a.feet?.[id] || [0, 0], fb = b.feet?.[id] || [0, 0];
    o.feet[id] = [lerp(fa[0], fb[0], t), lerp(fa[1], fb[1], t)];
  }
  return o;
}

function arc(u, keys) {
  for (let i = 1; i < keys.length; i++) {
    const [t0, a] = keys[i - 1], [t1, b] = keys[i];
    if (u <= t1) return mix(a, b, ease((u - t0) / Math.max(1e-6, t1 - t0)));
  }
  return keys.at(-1)[1];
}

export function track(r, s, e, t, mirror) {
  if (s.time === t) return s;
  const dt = t - s.time, valid = dt > 0 && dt < 0.25;
  const dx = e.x - s.x, dy = e.y - s.y;
  const dist = valid ? Math.hypot(dx, dy) : 0;
  const step = dist < Math.max(12, dt * 350) ? dist : 0;
  s.phase = ((s.phase || 0) + step / r.stride) % 1;
  const blend = valid ? 1 - Math.exp(-dt * 18) : 1;
  s.speed = (s.speed || 0) + (Math.min(1, step / (dt * 46 || 1)) - (s.speed || 0)) * blend;
  if (step > 0.01) { s.dx = dx / step * mirror; s.dy = dy / step; }
  s.dt = valid ? dt : 0;
  s.x = e.x; s.y = e.y; s.time = t;
  return s;
}

function gaitFeet(r, s, amp = 1) {
  const stridePx = r.stride * r.visible / r.world;
  const duty = r.duty || 0.62;
  const w = (s.speed || 0) * amp;
  const feet = {};
  for (const leg of r.legs) {
    const f = ((s.phase + leg.shift) % 1 + 1) % 1;
    const z = (f - duty) / (1 - duty);
    const q = (duty / 2 - f + (z > 0 ? z * z * (3 - 2 * z) : 0)) * w * stridePx;
    const lift = z > 0 ? Math.sin(z * Math.PI) ** 2 * 44 * w : 0;
    feet[leg.id] = [q * (s.dx ?? 1), q * (s.dy ?? 0) * 0.43 - lift];
  }
  return feet;
}

function walkChannels(r, s) {
  const w = s.speed || 0;
  const step = (s.phase || 0) * TAU;
  const bob = -Math.abs(Math.sin(step)) * 13 * w;
  return {
    dx: Math.sin(step) * 7 * w,
    dy: bob,
    body: Math.sin(step) * 0.045 * w,
    head: -Math.sin(step) * 0.07 * w,
    armor: Math.cos(step) * 0.035 * w,
    armorTassel: -Math.cos(step * 2) * 0.22 * w,
    bib: Math.sin(step * 2) * 0.14 * w,
    tail: Math.sin(step - 0.7) * 0.28 * w,
    sprig: -Math.sin(step * 2) * 0.12 * w,
    feet: gaitFeet(r, s, 1),
  };
}

const CUT_PREP = {
  dx: -46, dy: 24, body: 0.15, head: 0.40, armor: -0.05, armorTassel: -0.24, bib: -0.18, tail: -0.30, sprig: -0.14,
  feet: { FL: [-8, 0], FR: [-6, 0], RL: [10, 0], RR: [8, 0] },
};
const CUT_THRUST = {
  dx: 52, dy: 30, body: 0.18, head: 0.52, armor: 0.04, armorTassel: 0.18, bib: 0.16, tail: 0.22, sprig: 0.10,
  feet: { FL: [16, 0], FR: [12, 0], RL: [-10, 0], RR: [-8, 0] },
};
const CUT_TOSS = {
  dx: 64, dy: -18, body: -0.16, head: -0.48, armor: 0.06, armorTassel: 0.32, bib: 0.24, tail: 0.36, sprig: 0.16,
  feet: { FL: [22, -34], FR: [16, -26], RL: [-6, 0], RR: [-4, 0] },
};

const SHOOT_REAR = {
  dx: -20, dy: -50, body: -0.30, head: -0.22, armor: 0.08, armorTassel: 0.34, bib: 0.28, tail: 0.40, sprig: 0.16,
  feet: { FL: [-14, -102], FR: [-20, -82], RL: [4, 0], RR: [2, 0] },
};
const SHOOT_SLAM = {
  dx: 18, dy: 38, body: 0.22, head: 0.44, armor: -0.06, armorTassel: -0.26, bib: -0.18, tail: -0.28, sprig: -0.14,
  feet: { FL: [10, 0], FR: [8, 0], RL: [-4, 0], RR: [-2, 0] },
};

const BASIC_PREP = {
  dx: -48, dy: 36, body: 0.24, head: 0.18, armor: -0.07, armorTassel: -0.24, bib: -0.18, tail: -0.30, sprig: -0.14,
  feet: { FL: [-14, 0], FR: [-10, 0], RL: [18, 0], RR: [15, 0] },
};
const BASIC_DRIVE = {
  dx: 14, dy: 40, body: 0.24, head: 0.12, armor: -0.03, armorTassel: -0.10, bib: -0.08, tail: -0.12, sprig: -0.06,
  feet: { FL: [10, -8], FR: [6, -5], RL: [-12, 0], RR: [-10, 0] },
};
const BASIC_THRUST = {
  dx: 64, dy: 34, body: 0.16, head: 0.06, armor: 0.05, armorTassel: 0.18, bib: 0.16, tail: 0.20, sprig: 0.10,
  feet: { FL: [28, 0], FR: [20, 0], RL: [-18, 0], RR: [-15, 0] },
};
const BASIC_TOSS = {
  dx: 48, dy: -12, body: -0.12, head: -0.34, armor: 0.05, armorTassel: 0.26, bib: 0.20, tail: 0.28, sprig: 0.12,
  feet: { FL: [18, -24], FR: [12, -18], RL: [-8, 0], RR: [-6, 0] },
};

const CHARGE_STOMP = {
  dx: -22, dy: 18, body: 0.10, head: 0.28, armor: -0.03, armorTassel: -0.16, bib: -0.12, tail: -0.18, sprig: -0.10,
  feet: { FL: [6, -28], FR: [2, -22], RL: [8, 0], RR: [6, 0] },
};
const SECOND_STAMP = {
  ...CHARGE_STOMP, dx: -35, dy: 24, head: .4,
  feet: { FL: [-12, 0], FR: [12, -40], RL: [12, 0], RR: [10, 0] },
};
const CHARGE_CROUCH = {
  dx: -46, dy: 34, body: 0.22, head: 0.48, armor: -0.06, armorTassel: -0.24, bib: -0.18, tail: -0.30, sprig: -0.14,
  feet: { FL: [-14, 0], FR: [-10, 0], RL: [16, 0], RR: [14, 0] },
};
const CHARGE_DRIVE = {
  dx: 36, dy: 22, body: 0.16, head: 0.42, armor: 0.04, armorTassel: 0.18, bib: 0.14, tail: 0.22, sprig: 0.10,
  feet: { FL: [0, 0], FR: [0, 0], RL: [0, 0], RR: [0, 0] },
};
const CHARGE_SETTLE = {
  dx: 18, dy: 8, body: 0.06, head: 0.10, armor: 0.02, armorTassel: 0.10, bib: 0.08, tail: 0.12, sprig: 0.06,
  feet: { FL: [8, 0], FR: [6, 0], RL: [-4, 0], RR: [-2, 0] },
};

export function attackChannels(p) {
  const u = clamp(p.u || 0);
  const wind = p.phase === 'windup' || p.phase === 'telegraph';
  const active = p.phase === 'active';
  const R = rest();
  if (p.basic) {
    if (wind) return arc(u, [[0, R], [0.42, mix(R, BASIC_PREP, 0.62)], [1, BASIC_PREP]]);
    if (active) return arc(u, [[0, BASIC_PREP], [0.38, BASIC_DRIVE], [1, BASIC_THRUST]]);
    return arc(u, [[0, BASIC_THRUST], [0.40, BASIC_TOSS], [1, R]]);
  }
  if (p.move === 'bambooCut') {
    if (wind) return arc(u, [[0, R], [0.45, mix(R, CUT_PREP, 0.55)], [1, CUT_PREP]]);
    if (active) return arc(u, [[0, CUT_PREP], [0.38, CUT_THRUST], [1, CUT_THRUST]]);
    return arc(u, [[0, CUT_THRUST], [0.42, CUT_TOSS], [1, R]]);
  }
  if (p.move === 'bambooShoots') {
    if (wind) return arc(u, [[0, R], [0.40, mix(R, SHOOT_REAR, 0.55)], [1, SHOOT_REAR]]);
    if (active) return arc(u, [[0, SHOOT_REAR], [0.34, SHOOT_SLAM], [1, SHOOT_SLAM]]);
    return mix(SHOOT_SLAM, R, ease(u));
  }
  if (p.move === 'bambooCharge') {
    if (wind && p.r4) return arc(u, [[0, R], [.24, CHARGE_STOMP], [.4, CHARGE_CROUCH],
      [.58, SECOND_STAMP], [.74, CHARGE_CROUCH], [1, CHARGE_CROUCH]]);
    if (wind) return arc(u, [[0, R], [0.38, CHARGE_STOMP], [0.72, CHARGE_CROUCH], [1, CHARGE_CROUCH]]);
    if (active) return CHARGE_DRIVE;
    return arc(u, [[0, CHARGE_DRIVE], [0.45, CHARGE_SETTLE], [1, R]]);
  }
  return R;
}

export function classify(e) {
  if (!e || e.dying) return { move: 'death', phase: 'collapse', u: 0 };
  if (e.revealT > 0 || e.freezeT > 0 || e.hp <= 0) return null;
  const h = e.hazard;
  if (h && ['bambooCut', 'bambooShoots', 'bambooCharge'].includes(h.kind) &&
      ['telegraph', 'windup', 'active', 'recovery'].includes(h.phase)) {
    const phase = h.phase === 'telegraph' ? 'windup' : h.phase;
    let total = h.kind === 'bambooCut' ? { windup: 1.05, active: 0.28, recovery: h.boarCut ? 0.32 : 0.72 }[phase]
      : h.kind === 'bambooShoots' ? { windup: 0.34, active: 0.22, recovery: h.c3a ? 1.20 : 0.72 }[phase]
      : { windup: h.warningDuration || 1.0, active: (h.length || 360) / 520, recovery: 1.35 }[phase];
    if (phase === 'windup' && Number.isFinite(h.warningDuration) && h.warningDuration > 0) total = h.warningDuration;
    const u = Number.isFinite(h.remaining) && total > 0 ? clamp(1 - h.remaining / total)
      : h.duration > 0 ? clamp((h.t || 0) / h.duration) : 0;
    return { move: h.kind, phase, u, r4: !!h.r4 };
  }
  if (h) return null;
  if (e.genericBasicVisual) {
    return { move: 'basic', phase: e.genericBasicVisual.phase, u: e.genericBasicVisual.u, basic: true };
  }
  if (e.walking) return { move: 'walk', phase: 'loop', time: 0 };
  return { move: 'idle', phase: 'rest', u: 1 };
}

export function livePose(rig, state, pose) {
  const targetMove = pose?.move === 'hurt' ? (state.speed > 0.05 ? 'walk' : 'idle') : (pose?.move || 'idle');
  let goal;
  if (targetMove === 'walk' || (targetMove === 'bambooCharge' && pose.phase === 'active')) {
    goal = walkChannels(rig, state);
    if (targetMove === 'bambooCharge') {
      const drive = CHARGE_DRIVE;
      goal = mix(goal, { ...drive, feet: goal.feet }, 0.72);
      goal.feet = gaitFeet(rig, state, 1.15);
    }
  } else if (['bambooCut', 'bambooShoots', 'bambooCharge', 'basic'].includes(targetMove) || pose?.basic) {
    goal = attackChannels({ ...pose, move: pose.basic ? 'basic' : targetMove });
  } else {
    goal = rest();
  }
  const mixT = state.dt ? 1 - Math.exp(-state.dt * (targetMove === 'idle' ? 10 : 22)) : 1;
  state.channels = state.channels ? mix(state.channels, goal, mixT) : goal;
  if (targetMove === 'walk' || (targetMove === 'bambooCharge' && pose?.phase === 'active')) {
    const duty = rig.duty || 0.62;
    for (const leg of rig.legs) {
      const f = ((state.phase + leg.shift) % 1 + 1) % 1;
      if (f < duty) state.channels.feet[leg.id][1] = 0;
    }
  }
  const action = targetMove === 'idle' ? 'idle' : targetMove;
  return poseFromChannels(rig, state.channels, { action, phase: pose?.phase || 'rest' });
}

export function previewPose(rig, state, kind, t, period) {
  const u = clamp(t / period);
  if (kind === 'walk') {
    state.phase = (t / 1.6) % 1;
    state.speed = 1;
    state.dx = 1; state.dy = 0;
    return livePose(rig, { ...state, dt: 1 / 60 }, { move: 'walk', phase: 'loop' });
  }
  if (kind === 'idle') return livePose(rig, { ...state, dt: 1 / 60, speed: 0 }, { move: 'idle', phase: 'rest' });
  const phases = kind === 'basic'
    ? [['windup', 0.38], ['active', 0.12], ['recovery', 0.33]]
    : kind === 'bambooCut' ? [['windup', 1.05], ['active', 0.28], ['recovery', 0.72]]
    : kind === 'bambooShoots' ? [['windup', 0.34], ['active', 0.22], ['recovery', 0.72]]
    : [['windup', 1.00], ['active', 0.69], ['recovery', 1.35]];
  let acc = 0;
  const total = phases.reduce((s, x) => s + x[1], 0);
  const now = u * total;
  for (const [phase, dur] of phases) {
    if (now <= acc + dur) {
      return livePose(rig, { ...state, dt: 1 / 60, speed: kind === 'bambooCharge' && phase === 'active' ? 1 : 0 }, {
        move: kind, phase, u: (now - acc) / dur, basic: kind === 'basic',
      });
    }
    acc += dur;
  }
  return livePose(rig, { ...state, dt: 1 / 60, speed: 0 }, { move: 'idle', phase: 'rest' });
}
