// S1 Dual-Lantern Nekomata minimal 4-action skeletal choreography (NO idle breathing / NO hurt clip).
// Required 4 action slots:
//   1. chase  (追擊步態)        — agile feline diagonal prowl/run with pendulum lanterns & gourd
//   2. claw   (裂爪近身左右爪)   — segmented windup -> right(far) slash -> left(near) cross-slash -> rest
//   3. pounce (伏身飛撲)        — segmented low crouch/coil -> explosive forward-up leap -> land -> rest
//   4. wisp   (雙燈鬼火)        — segmented lantern gather/charge -> twin-tail whip release -> rest

import { neutralPose, poseFromChannels, TAU } from './rig-pose.mjs?v=20270102';

const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const ease = x => (1 - Math.cos(Math.PI * clamp(x))) / 2;
const lerp = (a, b, t) => a + (b - a) * t;

const LEGS = ['RR', 'FR', 'RL', 'FL'];
const CH = ['dx', 'dy', 'body', 'vest', 'gourd', 'head', 'tailL', 'lanternL', 'tailR', 'lanternR'];

export const ACTION_SLOTS = Object.freeze([
  { id: 'chase',  label: '追擊步態',       duration: 0.90, loop: true  },
  { id: 'claw',   label: '裂爪近身左右爪', duration: 1.15, loop: false },
  { id: 'pounce', label: '伏身飛撲',       duration: 1.35, loop: false },
  { id: 'wisp',   label: '雙燈鬼火',       duration: 1.40, loop: false },
]);

const rest = () => ({
  dx: 0, dy: 0, body: 0, vest: 0, gourd: 0, head: 0,
  tailL: 0, lanternL: 0, tailR: 0, lanternR: 0,
  feet: { RR: [0, 0], FR: [0, 0], RL: [0, 0], FL: [0, 0] },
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

// 1. 追擊步態 (chase): nimble feline trot/prowl, grounded stance lock, swinging dual lanterns & gourd
function chaseChannels(rig, u) {
  const duty = rig.duty || 0.58;
  const stridePx = 116;
  const liftPx = 56;
  const feet = {};
  for (const leg of rig.legs) {
    const p = ((u + leg.shift) % 1 + 1) % 1;
    if (p < duty) {
      const f = p / duty;
      feet[leg.id] = [(0.5 - f) * stridePx, 0];
    } else {
      const f = (p - duty) / (1 - duty);
      const x = (-0.5 + 0.5 * (1 - Math.cos(Math.PI * f))) * stridePx;
      const y = -Math.sin(Math.PI * f) * liftPx;
      feet[leg.id] = [x, y];
    }
  }
  const s = Math.sin(u * TAU);
  const c = Math.cos(u * TAU);
  const s2 = Math.sin(u * TAU * 2);
  const c2 = Math.cos(u * TAU * 2);
  return {
    dx: s2 * 10,
    dy: -Math.abs(s) * 20 + 6,
    body: s2 * 0.065 + 0.04,
    vest: -s2 * 0.03,
    gourd: -c2 * 0.24 - 0.08,
    head: -s2 * 0.08 - 0.04,
    tailL: s * 0.22 - 0.06,
    lanternL: -c * 0.36, // realistic pendulum lag behind tailL
    tailR: -s * 0.20 + 0.05,
    lanternR: c * 0.34,  // realistic pendulum lag behind tailR
    feet,
  };
}

// 2. 裂爪近身左右爪 (claw): windup -> right/far paw slash -> left/near paw cross-slash -> recover
const CLAW_WINDUP = {
  dx: -36, dy: 14, body: -0.14, vest: 0.04, gourd: -0.22, head: -0.18,
  tailL: -0.24, lanternL: 0.32, tailR: -0.18, lanternR: 0.26,
  feet: { RR: [-8, 0], RL: [-6, 0], FR: [-48, -110], FL: [-12, -16] },
};
const CLAW_SLASH_R = {
  dx: 54, dy: 8, body: 0.14, vest: -0.05, gourd: 0.32, head: 0.16,
  tailL: 0.26, lanternL: -0.38, tailR: 0.22, lanternR: -0.34,
  feet: { RR: [10, 0], RL: [12, 0], FR: [115, -52], FL: [-42, -96] },
};
const CLAW_SLASH_L = {
  dx: 62, dy: 18, body: 0.18, vest: -0.06, gourd: 0.36, head: 0.22,
  tailL: 0.34, lanternL: -0.44, tailR: 0.30, lanternR: -0.40,
  feet: { RR: [14, 0], RL: [16, 0], FR: [24, 0], FL: [132, -62] },
};
const CLAW_FOLLOW = {
  dx: 24, dy: 10, body: 0.06, vest: -0.02, gourd: 0.16, head: 0.08,
  tailL: 0.12, lanternL: 0.22, tailR: 0.10, lanternR: 0.18,
  feet: { RR: [4, 0], RL: [4, 0], FR: [12, 0], FL: [36, -12] },
};

// 3. 伏身飛撲 (pounce): low coil/crouch -> explosive forward-up leap -> touchdown -> recover
const POUNCE_CROUCH = {
  dx: -56, dy: 58, body: 0.22, vest: -0.06, gourd: -0.28, head: -0.28,
  tailL: -0.34, lanternL: 0.36, tailR: -0.30, lanternR: 0.32,
  feet: { RR: [-14, 0], RL: [-18, 0], FR: [-22, 0], FL: [-24, 0] },
};
const POUNCE_LAUNCH = {
  dx: 26, dy: -88, body: -0.28, vest: 0.08, gourd: 0.44, head: 0.10,
  tailL: 0.36, lanternL: -0.48, tailR: 0.32, lanternR: -0.44,
  feet: { RR: [-64, -22], RL: [-82, -26], FR: [96, -126], FL: [88, -118] },
};
const POUNCE_APEX = {
  dx: 92, dy: -98, body: -0.10, vest: 0.04, gourd: 0.52, head: 0.24,
  tailL: 0.42, lanternL: -0.56, tailR: 0.38, lanternR: -0.52,
  feet: { RR: [-48, -68], RL: [-64, -76], FR: [122, -78], FL: [112, -70] },
};
const POUNCE_LAND = {
  dx: 68, dy: 44, body: 0.24, vest: -0.06, gourd: -0.34, head: 0.28,
  tailL: -0.24, lanternL: 0.48, tailR: -0.20, lanternR: 0.44,
  feet: { RR: [26, 0], RL: [22, 0], FR: [48, 0], FL: [42, 0] },
};

// 4. 雙燈鬼火 (wisp): grounded stance, lift/charge twin tails & lanterns -> twin whip cast -> settle
const WISP_GATHER = {
  dx: -24, dy: 28, body: 0.12, vest: -0.04, gourd: -0.16, head: -0.22,
  tailL: -0.38, lanternL: 0.42, tailR: -0.34, lanternR: 0.38,
  feet: { RR: [-6, 0], RL: [-6, 0], FR: [8, 0], FL: [6, 0] },
};
const WISP_CHARGE = {
  dx: -32, dy: 18, body: 0.06, vest: -0.02, gourd: -0.24, head: -0.30,
  tailL: -0.46, lanternL: -0.34, tailR: -0.44, lanternR: 0.46,
  feet: { RR: [-8, 0], RL: [-8, 0], FR: [10, 0], FL: [8, 0] },
};
const WISP_CAST = {
  dx: 38, dy: -16, body: -0.18, vest: 0.06, gourd: 0.34, head: 0.26,
  tailL: 0.32, lanternL: -0.58, tailR: 0.14, lanternR: -0.54,
  feet: { RR: [6, 0], RL: [8, 0], FR: [24, -18], FL: [18, -14] },
};
const WISP_FOLLOW = {
  dx: 16, dy: 6, body: -0.04, vest: 0.02, gourd: -0.14, head: 0.08,
  tailL: 0.18, lanternL: 0.40, tailR: 0.16, lanternR: 0.36,
  feet: { RR: [2, 0], RL: [2, 0], FR: [8, 0], FL: [6, 0] },
};

export function actionPhase(action, u) {
  if (action === 'chase') return 'loop';
  if (action === 'claw') return u < 0.24 ? 'windup' : u < 0.72 ? 'active' : 'recovery';
  if (action === 'pounce') return u < 0.30 ? 'windup' : u < 0.76 ? 'active' : 'recovery';
  if (action === 'wisp') return u < 0.48 ? 'windup' : u < 0.76 ? 'active' : 'recovery';
  return 'rest';
}

export function previewPose(rig, action, phase01) {
  if (action === 'neutral' || !action) return neutralPose(rig);
  const u = ((phase01 % 1) + 1) % 1;
  const phase = actionPhase(action, u);
  let ch;
  if (action === 'chase') {
    ch = chaseChannels(rig, u);
  } else if (action === 'claw') {
    ch = arc(u, [
      [0.00, rest()],
      [0.24, CLAW_WINDUP],
      [0.44, CLAW_SLASH_R],
      [0.66, CLAW_SLASH_L],
      [0.82, CLAW_FOLLOW],
      [1.00, rest()],
    ]);
  } else if (action === 'pounce') {
    ch = arc(u, [
      [0.00, rest()],
      [0.28, POUNCE_CROUCH],
      [0.48, POUNCE_LAUNCH],
      [0.64, POUNCE_APEX],
      [0.80, POUNCE_LAND],
      [1.00, rest()],
    ]);
  } else if (action === 'wisp') {
    ch = arc(u, [
      [0.00, rest()],
      [0.22, WISP_GATHER],
      [0.46, WISP_CHARGE],
      [0.66, WISP_CAST],
      [0.82, WISP_FOLLOW],
      [1.00, rest()],
    ]);
  } else {
    throw new Error(`Unsupported action slot (no idle/hurt allowed): ${action}`);
  }
  return poseFromChannels(rig, ch, { action, phase });
}
