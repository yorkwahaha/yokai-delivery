// Data-driven 2-bone quadruped IK & dual-tail/dual-lantern pendulum rig for S1 Nekomata.
// Coordinates are canonical 1024x1024 source pixels (y down); affines are global rest -> posed [a, b, c, d, tx, ty].

export const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const len = ([x, y], [a, b]) => Math.hypot(x - a, y - b);
const ang = ([x, y], [a, b]) => Math.atan2(b - y, a - x);

export const apply = ([a, b, c, d, x, y], [u, v]) => [a * u + c * v + x, b * u + d * v + y];

export function joint([x, y], [X, Y], r, k = 1) {
  const a = k * Math.cos(r);
  const b = k * Math.sin(r);
  return [a, b, -b, a, X - a * x + b * y, Y - b * x - a * y];
}

// 2-bone analytical IK for 4 feline limbs (upper + lower paw).
export function solveLegIK(leg, H, T) {
  const { hip: h, knee: k, toe: t } = leg;
  const a = len(h, k);
  const b = len(k, t);
  const d = Math.max(1e-4, len(H, T));
  const cross = (k[0] - h[0]) * (t[1] - h[1]) - (k[1] - h[1]) * (t[0] - h[0]);
  const sign = cross >= 0 ? 1 : -1;
  const stretch = Math.max(1, d / (a + b));
  const u = a * stretch;
  const v = b * stretch;
  const along = (u * u - v * v + d * d) / (2 * d);
  const rise = sign * Math.sqrt(Math.max(0, u * u - along * along));
  const ux = (T[0] - H[0]) / d;
  const uy = (T[1] - H[1]) / d;
  const K = [H[0] + ux * along + uy * rise, H[1] + uy * along - ux * rise];
  const rUp = ang(H, K) - ang(h, k);
  const rLo = ang(K, T) - ang(k, t);
  return {
    upper: joint(h, H, rUp, stretch),
    lower: joint(k, K, rLo, stretch),
    hip: H,
    knee: K,
    toe: T,
    rUp,
    rLo,
    stretch,
  };
}

export function clampChannels(rig, ch = {}) {
  const bl = rig.bodyLimits || { dxPx: [-115, 130], dyPx: [-110, 68], rollRad: [-0.42, 0.36] };
  const out = {
    dx: clamp(ch.dx ?? 0, bl.dxPx[0], bl.dxPx[1]),
    dy: clamp(ch.dy ?? 0, bl.dyPx[0], bl.dyPx[1]),
    body: clamp(ch.body ?? 0, bl.rollRad[0], bl.rollRad[1]),
    feet: ch.feet ? { ...ch.feet } : {},
  };
  for (const p of rig.parts) {
    if (p.id === 'body' || p.channel.startsWith('leg:')) continue;
    const [lo, hi] = p.limits || [-0.6, 0.6];
    out[p.channel] = clamp(ch[p.channel] ?? 0, lo, hi);
  }
  return out;
}

// Resolve global affine matrices `m[partId]` in strict topological parent->child order.
export function poseFromChannels(rig, rawChannels = {}, opts = {}) {
  const ch = opts.clamp === false ? rawChannels : clampChannels(rig, rawChannels);
  const byId = Object.fromEntries(rig.parts.map(p => [p.id, p]));
  const bp = byId.body.pivot;
  const m = {};
  const joints = {};

  m.body = joint(bp, [bp[0] + (ch.dx || 0), bp[1] + (ch.dy || 0)], ch.body || 0, 1);
  joints.body = apply(m.body, bp);

  // Resolve non-leg parts recursively so parent (e.g. tail_R) always precedes child (lantern_R)
  const resolve = (p) => {
    if (m[p.id]) return;
    if (p.parent && !m[p.parent]) resolve(byId[p.parent]);
    const par = m[p.parent];
    const parRot = Math.atan2(par[1], par[0]);
    const pivWorld = apply(par, p.pivot);
    const localRot = ch[p.channel] || 0;
    m[p.id] = joint(p.pivot, pivWorld, parRot + localRot, 1);
    joints[p.id] = pivWorld;
  };
  for (const p of rig.parts) {
    if (p.id === 'body' || p.channel.startsWith('leg:')) continue;
    resolve(p);
  }

  // Solve 4 feline limbs via 2-bone IK
  const legStates = {};
  for (const leg of rig.legs) {
    const H = apply(m.body, leg.hip);
    const off = ch.feet?.[leg.id] || [0, 0];
    const T = [leg.toe[0] + off[0], leg.toe[1] + off[1]];
    const ik = solveLegIK(leg, H, T);
    m[leg.upper] = ik.upper;
    m[leg.lower] = ik.lower;
    legStates[leg.id] = ik;
    joints[leg.upper] = ik.hip;
    joints[leg.lower] = ik.knee;
  }

  return {
    action: opts.action || 'neutral',
    phase: opts.phase || 'rest',
    m,
    joints,
    legs: legStates,
    channels: ch,
  };
}

// Neutral rest pose (0 drift; per design rule, no idle breathing loop or hurt clip).
export function neutralPose(rig) {
  return poseFromChannels(rig, {}, { action: 'neutral', phase: 'rest' });
}

// Optional layer-explosion pose for visual layer-separation inspection in preview only.
export function explodedPose(rig, amount = 0.65) {
  const offsets = {
    lantern_R: [40, -90], tail_R: [-10, -70], tail_L: [-95, -55], lantern_L: [-135, -30],
    leg_RR_up: [25, 45], leg_RR_lo: [40, 85], leg_FR_up: [70, 20], leg_FR_lo: [105, 65],
    leg_RL_up: [-80, 25], leg_RL_lo: [-110, 75], body: [0, 0],
    leg_FL_up: [-20, 45], leg_FL_lo: [-25, 95], vest: [-5, -18], gourd: [-65, 35], head: [75, -55],
  };
  const m = {}, joints = {};
  for (const p of rig.parts) {
    const [ox, oy] = offsets[p.id] || [0, 0];
    m[p.id] = [1, 0, 0, 1, ox * amount, oy * amount];
    joints[p.id] = [p.pivot[0] + ox * amount, p.pivot[1] + oy * amount];
  }
  return { action: 'explode', phase: 'inspect', m, joints, legs: {}, channels: {} };
}
