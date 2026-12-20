"use strict";
(function () {
// V3 player candidate animation: shared pure state/frame selection for
// Canvas + HD-2D present.sprite. Visual only — never reads/writes combat,
// cooldown, damage, speed, collision or control state. Callers pass the
// signals that already exist in game.js (dashT>0, playerAttackPoseT>0,
// playerHurtPoseT>0, moveSpeed, victory/dead flags). Actions without a
// corresponding gameplay event (takeoff/cast/ultimate/knockdown) are only
// reachable through the explicit DEV trial interface (trigger()), never
// auto-fired from gameplay state here.
const ACTIONS = Object.freeze({
  idle:           { loop: true,  fps: 6,  frames: 9, canvas: [832, 1024],  bottomY: 989, centerX: 416, fallback: "player_idle_v2" },
  walk:           { loop: true,  fps: 8,  frames: 8, canvas: [832, 1024],  bottomY: 989, centerX: 416, fallback: "player_walk_right_v2" },
  "run-r1":       { loop: true,  fps: 12, frames: 23, canvas: [832, 1024], bottomY: 989, centerX: 416, fallback: "player_walk_right_v2" },
  takeoff:        { loop: false, fps: 16, frames: 7, canvas: [832, 1024],  bottomY: 989, centerX: 416, fallback: "player_walk_right_v2", duration: 0.45, devOnly: true },
  stop:           { loop: false, fps: 17.5, frames: 7, canvas: [1280, 1024], bottomY: 989, centerX: 640, fallback: "player_walk_right_v2", duration: 0.4, devTriggerOnly: true },
  dash:           { loop: false, fps: 18, frames: 4, canvas: [832, 1024],  bottomY: 989, centerX: 416, fallback: "player_dash_v2", duration: 0.22 },
  attack:         { loop: false, fps: 25, frames: 14, canvas: [1280, 1024], bottomY: 989, centerX: 640, fallback: "player_attack_v2", duration: 0.56 },
  "hurt-light":   { loop: false, fps: 12, frames: 8, canvas: [1280, 1024], bottomY: 989, centerX: 640, fallback: "player_hurt_v2", duration: 0.44 },
  "hurt-heavy-r1":{ loop: false, fps: 12, frames: 8, canvas: [1280, 1024], bottomY: 989, centerX: 640, fallback: "player_hurt_v2", duration: 0.6 },
  knockdown:      { loop: false, fps: 8,  frames: 8, canvas: [1280, 1024], bottomY: 989, centerX: 640, fallback: "player_hurt_v2", duration: 1.0, holdLast: true },
  victory:        { loop: false, fps: 8,  frames: 8, canvas: [832, 1024],  bottomY: 989, centerX: 416, fallback: "player_idle_v2", duration: 1.0, holdLast: true },
  cast:           { loop: false, fps: 12, frames: 0, canvas: [832, 1024],  bottomY: 989, centerX: 416, fallback: null, duration: 0.5, future: true },
  ultimate:       { loop: false, fps: 12, frames: 0, canvas: [832, 1024],  bottomY: 989, centerX: 416, fallback: null, duration: 0.8, future: true }
});

// Higher wins. Death/victory are not animated here: `dead`/`won` signals
// suppress every candidate action so the existing death/victory
// performances stay authoritative (caller keeps V2/current path).
const PRIORITY = Object.freeze({
  knockdown: 80, "hurt-heavy-r1": 70, "hurt-light": 60, dash: 50,
  ultimate: 45, cast: 40, attack: 30, takeoff: 25, stop: 20,
  "run-r1": 10, walk: 10, idle: 0
});
// Walk/run hysteresis (DEV visual rule on the existing moveSpeed signal
// only; speed itself never changed): above RUN_ON -> run, below RUN_OFF
// -> walk. Between the band the previous locomotion is kept.
const RUN_ON = 300, RUN_OFF = 255;

function createPlayerV3Anim(opts) {
  const o = opts || {};
  const ready = typeof o.ready === "object" && o.ready ? o.ready : {};
  let locomotion = "idle";       // idle | walk | run-r1 (hysteresis memory)
  let active = null;             // {action, t0} one-shot lock
  let lastAttackEdge = false;    // prevents auto-attack pose re-trigger flicker
  const avail = (a) => ready[a] === true && ACTIONS[a].frames > 0;
  function pickLocomotion(sig) {
    const moving = !!sig.moving, sp = Number(sig.moveSpeed) || 0;
    if (!moving) { locomotion = "idle"; return "idle"; }
    if (sig.runOnly) { locomotion = "run-r1"; return locomotion; }
    if (locomotion === "run-r1") locomotion = sp >= RUN_OFF ? "run-r1" : "walk";
    else locomotion = sp >= RUN_ON ? "run-r1" : "walk";
    return locomotion;
  }
  function frameIndex(action, t) {
    const a = ACTIONS[action], n = a.frames;
    if (!n) return -1;
    const i = Math.floor(Math.max(0, t) * a.fps);
    return a.loop ? i % n : (a.holdLast ? Math.min(i, n - 1) : Math.min(i, n - 1));
  }
  // sig: {now, moving, moveSpeed, dashing, attackPose, hurt(0|1|2),
  //       dead, won, castActive, ultimateActive} — all pre-existing signals.
  // Returns {action, frame, fallback} — fallback!=null means draw V2 that
  // frame group (candidate not ready / disqualified / dead / won).
  function update(sig) {
    const s = sig || {}, now = Number(s.now) || 0;
    if (s.dead || s.won) { active = null; return { action: null, frame: -1, fallback: "current-performance" }; }
    if (active) {
      const a = ACTIONS[active.action];
      const held = a.holdLast && active.holdUntil != null && now >= active.holdUntil;
      if (held || now - active.t0 < (a.duration || 0.5)) {
        if (avail(active.action)) return { action: active.action, frame: frameIndex(active.action, now - active.t0), fallback: null };
        active = null; // disqualified mid-lock -> fall through to V2 locomotion below
      } else active = null;
    }
    const start = (action) => {
      if (!ACTIONS[action] || !avail(action)) return null;
      active = { action, t0: now, holdUntil: ACTIONS[action].holdLast ? now + (ACTIONS[action].duration || 1) : null };
      return { action, frame: 0, fallback: null };
    };
    if (s.hurt === 2) return start("hurt-heavy-r1") || v2("hurt-heavy-r1");
    if (s.hurt === 1) return start("hurt-light") || v2("hurt-light");
    if (s.dashing) return start("dash") || v2("dash");
    if (s.ultimateActive) return start("ultimate") || v2("idle");
    if (s.castActive) return start("cast") || v2("idle");
    // attack is edge-triggered on the existing attack-pose signal so a
    // sustained/auto pose does not restart the clip every frame.
    const atk = !!s.attackPose;
    if (atk && !lastAttackEdge) { const r = start("attack"); if (r) { lastAttackEdge = true; return r; } }
    lastAttackEdge = atk;
    const loco = pickLocomotion(s);
    if (avail(loco)) return { action: loco, frame: frameIndex(loco, now), fallback: null };
    return v2(loco);
  }
  function v2(action) { return { action: null, frame: -1, fallback: (ACTIONS[action] || {}).fallback || "player_idle_v2" }; }
  // DEV trial only: actions with no gameplay event (takeoff/stop/
  // knockdown/cast/ultimate). Never called from update().
  function trigger(action, now) {
    if (!ACTIONS[action]) return null;
    const t = Number(now) || 0;
    active = { action, t0: t, holdUntil: ACTIONS[action].holdLast ? t + (ACTIONS[action].duration || 1) : null };
    return avail(action)
      ? { action, frame: 0, fallback: null }
      : { action: null, frame: -1, fallback: ACTIONS[action].fallback };
  }
  return { update, trigger, frameIndex, _locomotion: () => locomotion };
}

// World box for one candidate frame, mirroring renderer.frameBox semantics:
// scale comes from the logical canvas height (1024) only — never from the
// image alpha bbox — so pixels-per-world-unit is identical for every
// action including wide knockdown (1280 canvas: same height, center 640).
// Anchor = (centerX, bottomY) of the logical canvas; mirroring is a flip
// about that center, so dx never jumps (caller applies scaleX=-1 at x).
function frameBoxV3(action, x, y, poseHeight) {
  const a = ACTIONS[action]; if (!a) return null;
  const h = poseHeight || 114, scale = h / a.canvas[1];
  const dw = a.canvas[0] * scale, dh = h;
  return { dx: x - (a.centerX / a.canvas[1]) * h, dy: y - (a.bottomY / a.canvas[1]) * h,
           dw, dh, scale, anchorX: a.centerX, anchorY: a.bottomY };
}
// A candidate set is usable only if every frame decodes to the declared
// logical canvas at the declared bottom anchor (rejects the clipped 832
// knockdown set: max scaled width 1195 > 832). frames: [{w,h,bottomY}]
function validateSet(action, frames) {
  const a = ACTIONS[action];
  if (!a || !Array.isArray(frames) || frames.length !== a.frames) return { ok: false, why: "count" };
  for (const f of frames) {
    if (!f || f.w !== a.canvas[0] || f.h !== a.canvas[1]) return { ok: false, why: "canvas" };
    if (f.bottomY !== a.bottomY) return { ok: false, why: "anchor" };
  }
  return { ok: true };
}
const api = { ACTIONS, PRIORITY, RUN_ON, RUN_OFF, createPlayerV3Anim, frameBoxV3, validateSet };
if (typeof module === "object" && module.exports) module.exports = api;
if (typeof globalThis !== "undefined") globalThis.PLAYER_V3_ANIM = api;
})();
