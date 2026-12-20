"use strict";
// M3 slice 01 regression: F2 shared-ground anchor for every V3 action and
// F3 attack events overlapping a hurt/dash visual lock. Event policy
// under test (see player-v3-live.js restartAttack): a real skill event
// during a hurt/dash lock does not preempt the lock and is not replayed
// at frame 0 on unlock; it is stamped at event time (latest wins) and,
// if the pose is still live at unlock, shown at its age-synced frame.
// A pose that already ended behind the lock is discarded — never an
// invented late attack. Attack tail still holds the S last frame.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const anim = require("../js/player-v3-anim.js");
const liveApi = require("../js/player-v3-live.js");

class FakeImage {
  constructor() { this.naturalWidth = 832; this.naturalHeight = 1024; FakeImage.created.push(this); }
  set src(v) { this._src = v; FakeImage.pending.push(this); }
  get src() { return this._src; }
  static flush() {
    const pending = FakeImage.pending.splice(0);
    for (const img of pending) {
      const wide = /(__attack__|__hurt-light__|__hurt-heavy__|__stop__|__knockdown__)/.test(img._src || "");
      img.naturalWidth = wide ? 1280 : 832; img.naturalHeight = 1024;
      img.onload && img.onload();
    }
    return pending.length;
  }
}
FakeImage.created = []; FakeImage.pending = [];

function freshPreloaded(actions) {
  FakeImage.created = []; FakeImage.pending = [];
  const live = liveApi.createPlayerV3Live({ anim, Image: FakeImage });
  for (const a of actions || Object.keys(liveApi.SETS)) live.ensure(a);
  FakeImage.flush();
  return live;
}
const groundOf = (p) => p.box.dy + 989 * (p.box.dh / 1024);
const ATTACK_DUR = anim.ACTIONS.attack.duration; // 0.56
const attackFrameAtAge = (age) =>
  Math.max(0, Math.min(liveApi.SETS.attack.frames - 1, Math.floor((age / ATTACK_DUR) * liveApi.SETS.attack.frames)));

test("F2: every production V3 action sits on the shared ground line, body size unchanged", () => {
  const check = (p) => {
    assert.ok(p, "candidate served");
    assert.equal(p.box.dh, 114, p.action + " height unchanged");
    assert.equal(p.box.dw, (p.box.dh / 1024) * liveApi.SETS[p.action].w, p.action + " width scale unchanged");
    assert.ok(Math.abs(groundOf(p)) < 1e-9, p.action + " bottom anchor maps to ground y=0, got " + groundOf(p));
    assert.ok(Math.abs(p.box.dx + liveApi.SETS[p.action].cx * (p.box.dh / 1024)) < 1e-9, p.action + " center anchor");
  };
  let live = freshPreloaded();
  check(live.pick({ now: 0 })); // idle
  check(live.pick({ now: 0.9, moving: true, moveSpeed: 230 })); // takeoff
  check(live.pick({ now: 1.6, moving: true, moveSpeed: 230 })); // walk/run locomotion after takeoff window
  const moving = live.pick({ now: 1.7, moving: true, moveSpeed: 230, runOnly: true });
  check(moving); // run-r1
  check(live.pick({ now: 2.6, moving: false, moveSpeed: 0 })); // stop (moving dwell + cooldown met)
  live.resetRun();
  check(live.pick({ now: 3, attackPose: true })); // attack S
  live.resetRun();
  live.pick({ now: 4, hurt: true, hurtStrength: 0.4 });
  check(live.pick({ now: 4.05, hurt: true, hurtStrength: 0.4 })); // hurt-light
  live.resetRun();
  live.pick({ now: 5, hurt: true, hurtStrength: 1 });
  check(live.pick({ now: 5.05, hurt: true, hurtStrength: 1 })); // hurt-heavy-r1
  live.resetRun();
  live.pick({ now: 6, dashing: true });
  check(live.pick({ now: 6.05, dashing: true })); // dash
  check(live.pick({ now: 7, knockdownT: 0 })); // finale knockdown
  check(live.pick({ now: 7, victoryT: 0, suppress: true })); // finale victory
});

test("F3: skill event at 0.30 under hurt-heavy lock shows age-synced frame at unlock, not frame 0", () => {
  const live = freshPreloaded();
  assert.equal(live.pick({ now: 0, hurt: true, hurtStrength: 1 }).action, "hurt-heavy-r1");
  assert.equal(live.pick({ now: 0.3, hurt: true, hurtStrength: 1 }).action, "hurt-heavy-r1"); // draw before event
  live.restartAttack(); // real event at 0.30 (pose live until 0.86)
  assert.equal(live.pick({ now: 0.3, hurt: true, hurtStrength: 1, attackPose: true }).action, "hurt-heavy-r1", "lock not preempted");
  assert.equal(live.pick({ now: 0.55, hurt: true, hurtStrength: 1, attackPose: true }).action, "hurt-heavy-r1");
  const unlock = live.pick({ now: 0.605, attackPose: true });
  assert.equal(unlock.action, "attack");
  assert.equal(unlock.frame, attackFrameAtAge(0.605 - 0.3), "frame synced to event age, never a late frame-0 replay");
  assert.notEqual(unlock.frame, 0);
  const later = live.pick({ now: 0.71, attackPose: true });
  assert.equal(later.action, "attack");
  assert.equal(later.frame, attackFrameAtAge(0.71 - 0.3), "same clip keeps advancing from the event time");
  assert.equal(live.pick({ now: 0.9, attackPose: false }).action, "idle", "no invented attack past the pose window");
});

test("F3: repeated events under the lock — latest event time wins", () => {
  const live = freshPreloaded();
  live.pick({ now: 0, hurt: true, hurtStrength: 1 });
  live.pick({ now: 0.1, hurt: true, hurtStrength: 1 });
  live.restartAttack(); // event 1 at 0.10
  live.pick({ now: 0.1, hurt: true, hurtStrength: 1, attackPose: true });
  live.pick({ now: 0.3, hurt: true, hurtStrength: 1, attackPose: true });
  live.restartAttack(); // event 2 at 0.30 restamps the pending time
  assert.equal(live.pick({ now: 0.3, hurt: true, hurtStrength: 1, attackPose: true }).action, "hurt-heavy-r1");
  const unlock = live.pick({ now: 0.605, attackPose: true });
  assert.equal(unlock.action, "attack");
  assert.equal(unlock.frame, attackFrameAtAge(0.605 - 0.3), "synced to the latest event, not the first");
});

test("F3: bare rising pose edge under the lock (no restartAttack call) is not swallowed", () => {
  const live = freshPreloaded();
  live.pick({ now: 0, hurt: true, hurtStrength: 1 });
  assert.equal(live.pick({ now: 0.3, hurt: true, hurtStrength: 1, attackPose: true }).action, "hurt-heavy-r1");
  const unlock = live.pick({ now: 0.605, attackPose: true });
  assert.equal(unlock.action, "attack");
  assert.equal(unlock.frame, attackFrameAtAge(0.605 - 0.3));
});

test("F3: event whose pose ends behind the lock is discarded, never invented at unlock", () => {
  const live = freshPreloaded();
  live.pick({ now: 0, hurt: true, hurtStrength: 1 });
  live.restartAttack(); // event at ~0.00, pose would end ~0.56 < lock end 0.60
  assert.equal(live.pick({ now: 0.05, hurt: true, hurtStrength: 1, attackPose: true }).action, "hurt-heavy-r1");
  assert.equal(live.pick({ now: 0.58, hurt: true, hurtStrength: 1, attackPose: false }).action, "hurt-heavy-r1");
  const unlock = live.pick({ now: 0.605, attackPose: false });
  assert.notEqual(unlock && unlock.action, "attack", "expired pending must not become a late attack");
  assert.equal(unlock.action, "idle");
});

test("F3: dash lock overlap resolves the same way (event at 0.10, dash ends 0.22)", () => {
  const live = freshPreloaded();
  live.pick({ now: 0, dashing: true });
  live.pick({ now: 0.1, dashing: true });
  live.restartAttack(); // event at 0.10
  assert.equal(live.pick({ now: 0.1, dashing: true, attackPose: true }).action, "dash", "dash lock not preempted");
  const unlock = live.pick({ now: 0.23, attackPose: true });
  assert.equal(unlock.action, "attack");
  assert.equal(unlock.frame, attackFrameAtAge(0.23 - 0.1));
});

test("F3: restart during an attack lock restarts at frame 0; sustained pose then holds S last frame", () => {
  const live = freshPreloaded();
  assert.equal(live.pick({ now: 0, attackPose: true }).frame, 0);
  live.restartAttack();
  const restarted = live.pick({ now: 0.2, attackPose: true });
  assert.equal(restarted.action, "attack");
  assert.equal(restarted.frame, 0, "fresh event during attack lock restarts its own clip");
  const tail = live.pick({ now: 0.85, attackPose: true }); // clip ended 0.76, pose still high
  assert.equal(tail.action, "attack");
  assert.equal(tail.frame, liveApi.SETS.attack.frames - 1, "S last frame held, never the legacy sword atlas");
  assert.equal(live.pick({ now: 0.9, attackPose: false }).action, "idle");
});

test("F3: attack still loading at unlock stays closed (null) and syncs once decoded", () => {
  FakeImage.created = []; FakeImage.pending = [];
  const live = liveApi.createPlayerV3Live({ anim, Image: FakeImage });
  live.ensure("hurt-heavy-r1"); live.ensure("idle"); FakeImage.flush();
  live.pick({ now: 0, hurt: true, hurtStrength: 1 });
  live.pick({ now: 0.3, hurt: true, hurtStrength: 1 });
  live.restartAttack(); // stamps pending and starts loading attack
  assert.equal(live.pick({ now: 0.605, attackPose: true }), null, "not decoded yet: no candidate, no legacy fallback in live pick");
  FakeImage.flush();
  const p = live.pick({ now: 0.65, attackPose: true });
  assert.equal(p.action, "attack");
  assert.equal(p.frame, attackFrameAtAge(0.65 - 0.3), "decoded mid-window keeps event-synced frame");
});

test("F3: suppress clears a pending attack; the next real edge fires fresh at frame 0", () => {
  const live = freshPreloaded();
  live.pick({ now: 0, hurt: true, hurtStrength: 1 });
  live.pick({ now: 0.3, hurt: true, hurtStrength: 1 });
  live.restartAttack();
  assert.equal(live.pick({ now: 0.35, attackPose: true, suppress: true }), null);
  assert.equal(live.pick({ now: 0.4, attackPose: false }).action, "idle", "pending cleared by suppress, not replayed");
  const fresh = live.pick({ now: 0.45, attackPose: true });
  assert.equal(fresh.action, "attack");
  assert.equal(fresh.frame, 0, "a genuinely new edge starts its own clip");
});
