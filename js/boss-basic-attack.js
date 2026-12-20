"use strict";

// Generic-boss basic strike (DEV-only candidate, slice 44). Pure state
// machine: chase -> hold (engage/resume hysteresis) -> windup -> one
// strike moment -> recovery -> cooldown. No idle/contact damage: a hit
// is returned exactly once, when windup expires, only if the player is
// still inside reach, inside the locked line of strike, and the line
// from boss to player is not wall-blocked at that moment.
// Reach derives from the boss's actual collision radius (52 in game.js)
// scaled by its roster visual height when present, with a longer reach
// for the large-beast roster ids; final-wave bosses reach a little
// farther. Oni reference design: engage 78 / attack 102 / resume 120 /
// body gap 58 (night-town-oni-combat.js) -- scaled, not copied blindly.
((root) => {
  const LARGE = new Set(["tide-crab","bamboo-boar","snow-mountain-lion","ferry-shore-lion","harbor-umibozu","stone-lion"]);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const angDiff = (a, b) => {
    let d = a - b;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return Math.abs(d);
  };

  function profile(e) {
    const r = Number.isFinite(e?.hitRadius) ? e.hitRadius : 52;
    const h = Number.isFinite(e?.trialBoss?.height) ? e.trialBoss.height
      : Number.isFinite(e?.height) ? e.height : 190;
    const scale = clamp(h / 190, .85, 1.3);
    const large = LARGE.has(e?.trialBoss?.id || "");
    const reach = Math.round(r * 2.15 * scale + (large ? 18 : 0) + (e?.final ? 8 : 0));
    const hold = Math.round(r * 1.62 * scale + (large ? 8 : 0));
    return {
      hold,                                   // stop chasing at/below this gap
      resume: hold + 34,                      // hysteresis: resume only beyond this
      reach,                                  // windup may start / strike may land
      bodyGap: 58,                            // never step closer than this centre gap
      halfAngle: .95,                         // locked line-of-strike half-angle (rad)
      damage: 10,                             // preserves prior generic contact damage
      windup: .38, recovery: .45, cooldown: 1.10
    };
  }

  function stateFor(e) {
    return e.genericBasic ??= { phase: "chase", t: 0, holding: false, struck: true, lockAng: 0, hits: 0, whiffs: 0 };
  }

  // Slice 45: visual phase for candidate motion clips. The state machine
  // has no separate active timer: the strike moment is windup expiry, so
  // the first ACTIVE_LEN of recovery carries the active (contact) pose,
  // the rest is recovery. Returns null outside windup/recovery.
  const ACTIVE_LEN = .12;
  function visualFor(e) {
    const s = e?.genericBasic;
    if (!s) return null;
    const prof = profile(e);
    if (s.phase === "windup")
      return { phase: "windup", u: clamp(1 - s.t / prof.windup, 0, 1) };
    if (s.phase === "recovery") {
      const elapsed = prof.recovery - s.t;
      if (elapsed < ACTIVE_LEN) return { phase: "active", u: clamp(elapsed / ACTIVE_LEN, 0, 1) };
      return { phase: "recovery", u: clamp((elapsed - ACTIVE_LEN) / (prof.recovery - ACTIVE_LEN), 0, 1) };
    }
    return null;
  }

  // opts: {footOffset=0, busy=false, lineBlocked=false}
  // Returns {hit, started, holding, phase, gap, profile}.
  function step(e, p, dt, opts = {}) {
    const prof = profile(e);
    const s = stateFor(e);
    const foot = opts.footOffset || 0;
    const gap = Math.hypot(p.x - e.x, p.y - e.y - foot);
    const ang = Math.atan2(p.y - e.y - foot, p.x - e.x);
    let hit = false, started = false;

    if (opts.busy || !(dt > 0)) {           // special cast / seal / reveal / knockback own the boss
      s.phase = "chase"; s.t = 0; s.holding = false; s.struck = true;
      return { hit, started, holding: false, phase: s.phase, gap, profile: prof };
    }

    if (s.phase === "windup") {
      s.t -= dt; s.holding = true;
      if (s.t <= 0) {                        // the strike moment: judged once, now
        s.phase = "recovery"; s.t = prof.recovery; s.struck = true;
        const inReach = gap <= prof.reach;
        const inLine = angDiff(ang, s.lockAng) <= prof.halfAngle;
        if (inReach && inLine && !opts.lineBlocked) { hit = true; s.hits++; }
        else s.whiffs++;
      }
    } else if (s.phase === "recovery") {
      s.holding = true; s.t -= dt;
      if (s.t <= 0) { s.phase = "cooldown"; s.t = prof.cooldown; }
    } else if (s.phase === "cooldown") {
      s.holding = gap < prof.resume; s.t -= dt;
      if (s.t <= 0) s.phase = "chase";
    } else {                                 // chase
      if (gap <= prof.hold) s.holding = true;
      else if (gap >= prof.resume) s.holding = false;
      if (s.holding && gap <= prof.reach && gap >= 40 && !opts.lineBlocked) {
        s.phase = "windup"; s.t = prof.windup; s.lockAng = ang; s.struck = false;
        started = true;
      }
    }
    return { hit, started, holding: s.holding, phase: s.phase, gap, profile: prof };
  }

  // Movement clamp replacing the old chaseStep-to-zero behaviour for
  // generic bosses on this route: hold still inside the hold band (no
  // left/right jitter at the player point), chase only outside resume,
  // and back off slowly only when closer than bodyGap.
  function clampStep(e, rawStep, dt, opts = {}) {
    const prof = profile(e);
    const s = stateFor(e);
    const foot = opts.footOffset || 0;
    const gap = Math.hypot(opts.p.x - e.x, opts.p.y - e.y - foot);
    // Body-gap backoff wins even mid-strike: the player walking into the
    // boss must not recreate overlap just because a windup is running.
    if (gap < prof.bodyGap) return -Math.min(60 * dt, prof.bodyGap - gap) || 0;
    if (s.phase === "windup" || s.phase === "recovery") return 0;
    // Wall between boss and player: keep the existing waypoint pathing
    // (step() will not start a windup through it); terrain collision
    // still gates the actual movement in game.js.
    if (opts.lineBlocked && s.phase === "chase") return Math.max(rawStep, 0);
    if (s.holding || gap <= prof.hold) return 0;
    if (gap < prof.resume && s.holding) return 0;
    return Math.min(Math.max(rawStep, 0), Math.max(0, gap - prof.hold));
  }

  const api = { profile, stateFor, step, clampStep, visualFor, ACTIVE_LEN };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.BOSS_BASIC_ATTACK = api;
})(globalThis);
