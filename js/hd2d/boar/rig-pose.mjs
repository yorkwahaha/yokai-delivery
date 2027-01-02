// Data-driven skeletal kinematics & 2-bone leg IK contract for `bamboo-boar` (M7-ART-07).
// Motion-design agents author channel curves on top of `poseFromChannels(rig, channels)`
// without modifying `rig.json`, `atlas.webp`, or `gpu.mjs`.
// Coordinates are source canvas pixels (1088x874, y down); affines are global rest -> posed [a, b, c, d, tx, ty].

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

// 2-bone analytical IK for strictly two-segment quadruped legs (upper + lower/greave/hoof).
// Never introduces a third hinge; excess target reach is absorbed smoothly as uniform foreshortening.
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
  const byId = Object.fromEntries(rig.parts.map(p => [p.id, p]));
  const bl = rig.bodyLimits || { dxPx: [-95, 110], dyPx: [-75, 55], rollRad: [-0.38, 0.34] };
  const out = {
    dx: clamp(ch.dx ?? 0, bl.dxPx[0], bl.dxPx[1]),
    dy: clamp(ch.dy ?? 0, bl.dyPx[0], bl.dyPx[1]),
    body: clamp(ch.body ?? 0, bl.rollRad[0], bl.rollRad[1]),
    feet: ch.feet ? { ...ch.feet } : {},
  };
  for (const p of rig.parts) {
    if (p.id === 'body' || p.channel.startsWith('leg:')) continue;
    const [lo, hi] = p.limits || [-0.5, 0.5];
    out[p.id] = clamp(ch[p.id] ?? 0, lo, hi);
  }
  return out;
}

// Compute global affine matrices `m[partId]` and world joint diagnostics from rest-relative channels.
export function poseFromChannels(rig, rawChannels = {}, opts = {}) {
  const ch = opts.clamp === false ? rawChannels : clampChannels(rig, rawChannels);
  const bodyPart = rig.parts.find(p => p.id === 'body');
  const bp = bodyPart.pivot;
  const m = {};
  const joints = {};

  m.body = joint(bp, [bp[0] + (ch.dx || 0), bp[1] + (ch.dy || 0)], ch.body || 0, 1);
  joints.body = apply(m.body, bp);

  // Resolve non-leg hierarchy in ascending topological order
  for (const p of rig.parts) {
    if (p.id === 'body' || p.channel.startsWith('leg:')) continue;
    const par = m[p.parent];
    const parRot = Math.atan2(par[1], par[0]);
    const pivWorld = apply(par, p.pivot);
    const localRot = ch[p.id] || 0;
    m[p.id] = joint(p.pivot, pivWorld, parRot + localRot, 1);
    joints[p.id] = pivWorld;
  }

  // Solve 4 quadruped legs via 2-bone IK (hip follows posed body, toe hits ground/lift target)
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

// Neutral rest pose (0 drift; per player animation principle, idle stays neutral + smooth return transition).
export function neutralPose(rig) {
  return poseFromChannels(rig, {}, { action: 'neutral', phase: 'rest' });
}

// Minimal verification-only demo curves (NOT final combat choreography — for seam, joint-limit, and ground-IK QA).
export function sampleVerificationDemo(rig, mode, phase01) {
  const u = ((phase01 % 1) + 1) % 1;
  const s = Math.sin(u * TAU);
  const c = Math.cos(u * TAU);

  if (mode === 'neutral') {
    return neutralPose(rig);
  }

  if (mode === 'joint-extremes') {
    // Sweeps every non-leg joint through its safe limit range to verify occlusion inpainting & zero seams
    return poseFromChannels(rig, {
      dx: s * 36,
      dy: -Math.abs(s) * 16 + 8,
      body: s * 0.16,
      head: s * 0.48,
      armor: -s * 0.08,
      armorTassel: -c * 0.38,
      bib: -s * 0.28,
      tail: c * 0.48,
      sprig: -s * 0.22,
    }, { action: 'verify-extremes', phase: 'sweep' });
  }

  if (mode === 'ground-continuity') {
    // Diagonal-pair quadruped foot-ground continuity verification (duty = 0.62, zero vertical slip during stance)
    const duty = rig.duty || 0.62;
    const stridePx = 115;
    const liftPx = 46;
    const feet = {};
    for (const leg of rig.legs) {
      const p = ((u + leg.shift) % 1 + 1) % 1;
      if (p < duty) {
        // Stance: strictly locked on ground (dy = 0), linear backward sweep
        const f = p / duty;
        feet[leg.id] = [(0.5 - f) * stridePx, 0];
      } else {
        // Swing: smooth parabolic lift forward
        const f = (p - duty) / (1 - duty);
        const x = (-0.5 + 0.5 * (1 - Math.cos(Math.PI * f))) * stridePx;
        const y = -Math.sin(Math.PI * f) * liftPx;
        feet[leg.id] = [x, y];
      }
    }
    return poseFromChannels(rig, {
      dx: Math.sin(u * TAU * 2) * 8,
      dy: -Math.abs(Math.sin(u * TAU)) * 12,
      body: Math.sin(u * TAU * 2) * 0.05,
      head: -Math.sin(u * TAU * 2) * 0.08,
      armor: Math.cos(u * TAU * 2) * 0.04,
      armorTassel: -Math.cos(u * TAU * 2) * 0.22,
      bib: Math.sin(u * TAU * 2) * 0.16,
      tail: Math.sin(u * TAU) * 0.28,
      sprig: -Math.sin(u * TAU * 2) * 0.14,
      feet,
    }, { action: 'verify-ground-ik', phase: 'loop' });
  }

  if (mode === 'rearing-test') {
    // Minimal bambooShoots rear-up -> slam envelope test (checks shoulder & chest inpaint reachability)
    const rear = Math.max(0, Math.sin(u * TAU));
    const slam = Math.max(0, -Math.sin(u * TAU));
    return poseFromChannels(rig, {
      dx: -24 * rear + 10 * slam,
      dy: -46 * rear + 28 * slam,
      body: -0.28 * rear + 0.16 * slam,
      head: -0.20 * rear + 0.32 * slam,
      armor: 0.08 * rear - 0.06 * slam,
      armorTassel: 0.36 * rear - 0.28 * slam,
      bib: 0.30 * rear - 0.20 * slam,
      tail: 0.42 * rear - 0.30 * slam,
      sprig: 0.18 * rear - 0.16 * slam,
      feet: {
        FL: [-16 * rear, -108 * rear],
        FR: [-24 * rear, -84 * rear],
        RL: [0, 0],
        RR: [0, 0],
      },
    }, { action: 'verify-rear-slam', phase: rear > 0 ? 'windup' : 'active' });
  }

  if (mode === 'head-gore-test') {
    // Minimal bambooCut low-gore -> upward-toss envelope test (checks neck inpaint coverage at extremes)
    const down = Math.max(0, Math.sin(u * TAU));
    const up = Math.max(0, -Math.sin(u * TAU));
    return poseFromChannels(rig, {
      dx: -32 * down + 54 * up,
      dy: 32 * down - 18 * up,
      body: 0.16 * down - 0.14 * up,
      head: 0.46 * down - 0.44 * up,
      armor: -0.05 * down + 0.06 * up,
      armorTassel: -0.30 * down + 0.34 * up,
      bib: -0.22 * down + 0.28 * up,
      tail: -0.34 * down + 0.40 * up,
      sprig: -0.18 * down + 0.22 * up,
      feet: {
        FL: [44 * up, -16 * up],
        FR: [34 * up, -12 * up],
        RL: [-12 * down, 0],
        RR: [-10 * down, 0],
      },
    }, { action: 'verify-head-gore', phase: down > 0 ? 'active' : 'recovery' });
  }

  return neutralPose(rig);
}
