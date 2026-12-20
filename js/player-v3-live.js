"use strict";
(function () {
// V3 live wiring for the student-trial basic player animation (V3-H 07
// locomotion + V3-I 09 remaining basic actions). Shared by Canvas
// (drawPlayer, present=null) and HD-2D (present.sprite): both call pick()
// and get the same action/frame/image/box. Visual only.
// Production actions (assets/img/characters/player/manifest.json):
//   idle / walk / run-r1 : locomotion via player-v3-anim hysteresis
//                          (run-r1 wide1280 since slice18 edge repair)
//   attack               : existing attack-pose rising edge only (no new
//                          normal-attack gameplay), wide1280 set
//   hurt-light           : hurt signal, strength < HEAVY_MIN, 0.44s lock
//   hurt-heavy-r1        : hurt signal, real lanternHitStrength
//                          (actualDamage/20, game.js) >= HEAVY_MIN, 0.6s lock
//   dash                 : existing dash window only (0.22s, 4-frame subset)
//   takeoff / stop       : moving-state edges with dwell + cooldown
//                          (direction flips never retrigger: moving bool
//                          is unchanged by a flip)
// Finale actions (K20, real end-of-run events only — no invented combat
// knockdown): game.js forwards read-only finale clocks via liveOpts —
//   knockdown : knockdownT = lampSeq.t while state==="lampout" (0.8s
//               snuff + 2.0s dark). 1.0s clip, then holds the lying last
//               frame until the existing "lost" settlement suppresses.
//               Lampout lighting/darkness stays authoritative on top.
//   victory   : victoryT = victorySeq.t while state==="victory", served
//               once per sequence for victoryT < 1.0s only; afterwards
//               the existing suppress/V2 path (tail katana, chain
//               explosions, dawn, peace-world free roam) is untouched.
// Explicit V2/current-performance fallbacks (never served here):
//   cast / ultimate      : 13-skill cast deferred by player instruction
// Signals are only the pre-existing drawPlayer ones (elapsed clock,
// moving, moveSpeed, dashing, attack pose, hurt pose, hurt strength from
// game.js lanternHitStrength) plus the two finale clocks above. No combat
// rule, speed, damage or cooldown is read for writing or changed; locks
// are visual timers only.
const BASE = "assets/img/characters/player/";
const VERSION = "20261216-player-v3-r3-s-attack-edge";
const SETS = Object.freeze({
  idle: Object.freeze({ frames: 9, prefix: "player__sprite__idle", w: 832, h: 1024, cx: 416 }),
  walk: Object.freeze({ frames: 8, prefix: "player__sprite__walk", w: 832, h: 1024, cx: 416 }),
  "run-r1": Object.freeze({ frames: 23, prefix: "player__sprite__run", w: 832, h: 1024, cx: 416 }),
  attack: Object.freeze({ frames: 14, prefix: "player__sprite__attack", w: 1280, h: 1024, cx: 640 }),
  "hurt-light": Object.freeze({ frames: 8, prefix: "player__sprite__hurt-light", w: 1280, h: 1024, cx: 640 }),
  "hurt-heavy-r1": Object.freeze({ frames: 8, prefix: "player__sprite__hurt-heavy", w: 1280, h: 1024, cx: 640 }),
  dash: Object.freeze({ frames: 4, prefix: "player__sprite__dash", w: 832, h: 1024, cx: 416 }),
  takeoff: Object.freeze({ frames: 7, prefix: "player__sprite__takeoff", w: 832, h: 1024, cx: 416 }),
  stop: Object.freeze({ frames: 7, prefix: "player__sprite__stop", w: 1280, h: 1024, cx: 640 }),
  knockdown: Object.freeze({ frames: 8, prefix: "player__sprite__knockdown", w: 1280, h: 1024, cx: 640 }),
  victory: Object.freeze({ frames: 8, prefix: "player__sprite__victory", w: 832, h: 1024, cx: 416 })
});
const FALLBACK_ACTIONS = Object.freeze(["cast", "ultimate"]);
// Damage-derived intensity split (visual rule only): game.js sets
// lanternHitStrength = clamp(actualDamage/20, 0, 1) at hit time.
const HEAVY_MIN_STRENGTH = 0.75;
// Takeoff/stop anti-flicker: require a real dwell in the prior moving
// state and a cooldown after any transition clip.
const TAKEOFF_MIN_IDLE = 0.7, STOP_MIN_MOVING = 0.5, TRANSITION_COOLDOWN = 1.0;
const LOGICAL_W = 832, LOGICAL_H = 1024;
// Every production set shares the same normalized bottom anchor
// (anim bottomY 989 for all actions), so serve() anchors all of them
// on the same ground line (y=0); no action carries a +20 offset.

function frameUrl(action, index1) {
  const s = SETS[action];
  return BASE + s.prefix + "__f" + String(index1).padStart(2, "0") + ".webp?v=" + VERSION;
}

function createPlayerV3Live(opts) {
  const o = opts || {};
  const enabled = o.enabled !== false;
  const ImageCtor = o.Image || (typeof Image !== "undefined" ? Image : null);
  const anim = o.anim || (typeof globalThis !== "undefined" ? globalThis.PLAYER_V3_ANIM : null);
  const ready = {};
  const cache = {};
  const failed = {};
  const loading = {};
  const newState = () => anim?.createPlayerV3Anim?.({ ready }) || null;
  let state = newState();
  let generation = 0;
  // One-shot locks (hurt/dash/attack) and transition windows (takeoff/stop).
  // Timers use the same sig.now elapsed clock as frame indices.
  let oneShot = null;      // {action, t0, dur}
  let trans = null;        // {kind: takeoff|stop, t0, dur}
  let kdActive = false;    // lampout episode seen (reset when knockdownT null)
  let vicActive = false;   // victory episode seen (reset when victoryT null)
  let prevHurt = false, prevDash = false, prevAtk = false;
  let prevMoving = null, stateSince = 0, lastTransT = -1e9;
  // Fresh attack event that arrived while a hurt/dash lock owned the
  // visual: its event time (latest event wins). Resolved at unlock below
  // so the attack shows the age-synced frame, never a frame-0 replay.
  let pendingAttackT = null;
  let lastNow = 0; // most recent pick clock; restartAttack() carries no clock

  // The game clock starts over on every run, even if the last draw was
  // mid-attack. A retry can reuse art, but cannot inherit locks or edges.
  function resetRun() {
    state = newState();
    oneShot = trans = prevMoving = null;
    kdActive = vicActive = prevHurt = prevDash = prevAtk = false;
    stateSince = 0;
    lastTransT = -1e9;
    pendingAttackT = null;
    lastNow = 0;
  }

  // Called by the existing successful skill attack event, even if the pose
  // timer has not reached zero between consecutive hits. Event policy:
  // during an attack lock it restarts the clip at frame 0 on the next pick;
  // during a hurt/dash lock it does NOT preempt that lock — the event time
  // is stamped pending (latest restart wins) and resolved at unlock;
  // with no lock the cleared edge fires on the next pick.
  function restartAttack() {
    prevAtk = false;
    if (oneShot?.action === "attack") { oneShot = null; pendingAttackT = null; }
    else if (oneShot) { pendingAttackT = lastNow; ensure("attack"); }
  }

  function release() {
    resetRun();
    generation++;
    for (const action of Object.keys(SETS)) {
      delete cache[action];
      delete ready[action];
      delete loading[action];
    }
    // Preserve failed actions: the same broken URL must not retry on exit.
  }

  const durOf = (a) => (anim && anim.ACTIONS && anim.ACTIONS[a] && anim.ACTIONS[a].duration) || 0.5;
  function serve(action, frame, poseHeight) {
    const image = (cache[action] || [])[frame];
    if (!image) return null;
    const vb = anim.frameBoxV3(action, 0, 0, poseHeight || 114);
    if (!vb) return null;
    const set = SETS[action];
    return {
      action, frame, image,
      box: { sx: 0, sy: 0, sw: set.w, sh: set.h, dx: vb.dx, dy: vb.dy, dw: vb.dw, dh: vb.dh }
    };
  }
  function serveOneShot(now, poseHeight) {
    const n = SETS[oneShot.action].frames;
    const idx = Math.max(0, Math.min(n - 1, Math.floor((now - oneShot.t0) / oneShot.dur * n)));
    return serve(oneShot.action, idx, poseHeight);
  }
  function startLock(action, now) {
    oneShot = { action, t0: now, dur: durOf(action) };
    ensure(action);
  }

  // On-demand per-action load. An action becomes ready only when every
  // frame decoded at the set's logical canvas; any error/wrong size
  // fails the whole action closed (V2 from then on, never retried).
  function ensure(action) {
    if (!enabled || !SETS[action] || failed[action] || ready[action]) return !!ready[action];
    if (loading[action]) return false;
    if (!ImageCtor) { failed[action] = true; return false; }
    loading[action] = true;
    const requestGeneration = generation;
    const set = SETS[action];
    const imgs = new Array(set.frames);
    let done = 0, bad = false;
    const fail = () => {
      if (bad || requestGeneration !== generation) return;
      bad = true; failed[action] = true; loading[action] = false;
    };
    for (let i = 0; i < set.frames; i++) {
      const img = new ImageCtor();
      img.onload = () => {
        if (bad || requestGeneration !== generation) return;
        if (img.naturalWidth !== set.w || img.naturalHeight !== set.h) { fail(); return; }
        imgs[i] = img;
        if (++done === set.frames) {
          cache[action] = imgs; ready[action] = true; loading[action] = false;
        }
      };
      img.onerror = fail;
      img.decoding = "async";
      try { img.fetchPriority = "low"; } catch (_) { /* older engines */ }
      img.src = frameUrl(action, i + 1);
    }
    return false;
  }

  // sig: {now, moving, moveSpeed, poseHeight, dashing, attackPose, hurt,
  //       hurtStrength, dead, won, suppress, knockdownT, victoryT}.
  // Returns null (= draw V2/current) or {action, frame, image, box} with a
  // renderer-ready source+dest box.
  function pick(sig) {
    if (!enabled || !state || !anim) return null;
    const s = sig || {};
    const now = Number(s.now) || 0;
    lastNow = now;
    const moving = !!s.moving, poseHeight = s.poseHeight || 114;
    // Finale clocks first (K20): they use the game finale sequences' own
    // timers, not sig.now (animElapsed freezes during lampout).
    const kdT = (s.knockdownT == null || s.knockdownT === "") ? null : Number(s.knockdownT);
    if (kdT != null && Number.isFinite(kdT) && kdT >= 0) {
      if (!kdActive) { kdActive = true; oneShot = null; trans = null; pendingAttackT = null; ensure("knockdown"); }
      if (ready.knockdown) {
        const dur = durOf("knockdown") || 1;
        const idx = Math.min(SETS.knockdown.frames - 1, Math.floor(Math.max(0, kdT) / dur * SETS.knockdown.frames));
        return serve("knockdown", idx, poseHeight);
      }
      ensure("knockdown");
      return null; // loading/failed: current lampout pose, never locomotion
    }
    kdActive = false;
    const vicT = (s.victoryT == null || s.victoryT === "") ? null : Number(s.victoryT);
    if (vicT != null && Number.isFinite(vicT) && vicT >= 0) {
      if (!vicActive) { vicActive = true; pendingAttackT = null; ensure("victory"); }
      const dur = durOf("victory") || 1;
      if (vicT < dur) {
        if (ready.victory) {
          const idx = Math.min(SETS.victory.frames - 1, Math.floor(vicT / dur * SETS.victory.frames));
          return serve("victory", idx, poseHeight);
        }
        ensure("victory");
        return null; // loading/failed: current victory pose
      }
      // Window passed: fall through to suppress below (V2, roam untouched).
    } else vicActive = false;
    if (s.suppress || s.dead || s.won) {
      oneShot = null; trans = null; pendingAttackT = null;
      prevHurt = !!s.hurt; prevDash = !!s.dashing; prevAtk = !!s.attackPose;
      prevMoving = moving; stateSince = now;
      return null;
    }
    // Moving-state edge tracking for takeoff/stop (visual only).
    if (prevMoving === null) { prevMoving = moving; stateSince = now; }
    else if (moving !== prevMoving) {
      const dwell = now - stateSince;
      const clear = !s.hurt && !s.dashing && !s.attackPose && !oneShot && now - lastTransT >= TRANSITION_COOLDOWN;
      if (clear && moving && dwell >= TAKEOFF_MIN_IDLE) { trans = { kind: "takeoff", t0: now, dur: durOf("takeoff") }; lastTransT = now; }
      else if (clear && !moving && dwell >= STOP_MIN_MOVING) { trans = { kind: "stop", t0: now, dur: durOf("stop") }; lastTransT = now; }
      stateSince = now; prevMoving = moving;
    }
    // Active one-shot lock wins (hurt > dash > attack by start order:
    // a higher signal can only start after the current lock expires).
    if (oneShot) {
      if (now - oneShot.t0 < oneShot.dur) {
        // Track a fresh attack arriving under a hurt/dash lock so it is
        // neither swallowed nor replayed late. restartAttack() already
        // stamped pendingAttackT; a bare rising pose edge stamps this
        // first blocked draw (within one frame of the event). If the
        // pose episode ends behind the lock, the pending event is dead.
        if (oneShot.action !== "attack") {
          if (s.attackPose) {
            if (!prevAtk) {
              if (pendingAttackT == null) pendingAttackT = now;
              ensure("attack");
            }
            prevAtk = true;
          } else { prevAtk = false; pendingAttackT = null; }
        }
        if (ready[oneShot.action]) return serveOneShot(now, poseHeight);
        ensure(oneShot.action);
        return null; // loading/failed: V2 pose, never locomotion candidate
      }
      oneShot = null;
    }
    // Pending attack from under a just-expired hurt/dash lock: only a
    // still-live pose resolves, retroactively from the event time
    // (serveOneShot clamps to the last frame; the tail branch below then
    // holds that frame while the pose lasts). An ended pose discards the
    // pending event — no invented late attack.
    if (pendingAttackT != null) {
      const pendingT = pendingAttackT;
      pendingAttackT = null;
      if (s.attackPose) {
        oneShot = { action: "attack", t0: pendingT, dur: durOf("attack") };
        prevAtk = true;
        ensure("attack");
        if (ready.attack) return serveOneShot(now, poseHeight);
        return null; // loading: V2/current pose, never the legacy sword
      }
      prevAtk = false;
    }
    // Hurt: rising edge starts the lock; strength picks light vs heavy.
    if (s.hurt) {
      if (!prevHurt) {
        const heavy = (Number(s.hurtStrength) || 0) >= HEAVY_MIN_STRENGTH;
        startLock(heavy ? "hurt-heavy-r1" : "hurt-light", now);
        // fall through to serve below via the lock check
        if (ready[oneShot.action]) { prevHurt = true; return serveOneShot(now, poseHeight); }
        prevHurt = true;
        return null;
      }
      prevHurt = true;
      return null; // episode ongoing after lock expiry: no retrigger
    }
    prevHurt = false;
    // Dash: rising edge within the existing 0.22s window only.
    if (s.dashing) {
      if (!prevDash) {
        startLock("dash", now);
        if (ready[oneShot.action]) { prevDash = true; return serveOneShot(now, poseHeight); }
        prevDash = true;
        return null;
      }
      prevDash = true;
      return null;
    }
    prevDash = false;
    // Attack: rising edge on the existing skill attack pose only.
    if (s.attackPose) {
      if (!prevAtk) {
        startLock("attack", now);
        if (ready[oneShot.action]) { prevAtk = true; return serveOneShot(now, poseHeight); }
        prevAtk = true;
        return null;
      }
      prevAtk = true;
      // Pose timer can remain high longer than the visual clip. Never expose
      // the old long-sword atlas during that tail; hold the S recovery frame.
      if (ready.attack) return serve("attack", SETS.attack.frames - 1, poseHeight);
      ensure("attack");
      return null;
    }
    prevAtk = false;
    // Takeoff/stop transition window: serve when ready, else locomotion.
    if (trans) {
      if (now - trans.t0 < trans.dur) {
        if (ready[trans.kind]) {
          const n = SETS[trans.kind].frames;
          const idx = Math.max(0, Math.min(n - 1, Math.floor((now - trans.t0) / trans.dur * n)));
          return serve(trans.kind, idx, poseHeight);
        }
        ensure(trans.kind);
      } else trans = null;
    }
    // Locomotion (idle/walk/run-r1) via player-v3-anim hysteresis.
    const r = state.update({ now, moving, moveSpeed: Number(s.moveSpeed) || 0, runOnly: !!s.runOnly });
    if (!r) return null;
    if (r.fallback) {
      const wanted = state._locomotion ? state._locomotion() : null;
      if (wanted && SETS[wanted] && !ready[wanted]) ensure(wanted);
      return null;
    }
    if (!r.action || !SETS[r.action]) return null;
    if (!ready[r.action]) { ensure(r.action); return null; }
    return serve(r.action, r.frame, poseHeight);
  }

  return Object.freeze({
    pick, ensure, enabled, resetRun, release, restartAttack,
    isReady: (a) => !!ready[a],
    isFailed: (a) => !!failed[a],
    readyActions: () => Object.keys(ready).filter((a) => ready[a]),
    _cache: cache
  });
}

const api = { SETS, FALLBACK_ACTIONS, BASE, VERSION, LOGICAL_W, LOGICAL_H, HEAVY_MIN_STRENGTH, TAKEOFF_MIN_IDLE, STOP_MIN_MOVING, TRANSITION_COOLDOWN, frameUrl, createPlayerV3Live };
if (typeof module === "object" && module.exports) module.exports = api;
if (typeof globalThis !== "undefined") {
  globalThis.PLAYER_V3_LIVE_API = api;
  globalThis.PLAYER_V3_LIVE = createPlayerV3Live();
}
})();
