"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const anim = require("../js/player-v3-anim.js");
const dev = require("../js/dev-mode.js");

const allReady = Object.fromEntries(Object.keys(anim.ACTIONS).filter(k => anim.ACTIONS[k].frames > 0).map(k => [k, true]));
const noneReady = {};
const loc = (over) => Object.assign({ hostname: "127.0.0.1", port: "19000", pathname: "/", search: "?dev=1&playerV3=1" }, over || {});

test("gate: exact loopback DEV opt-in only, isolated save key", () => {
  assert.equal(dev.playerV3Motion(loc()), true);
  assert.equal(dev.playerV3Motion(loc({ hostname: "example.com" })), false);
  assert.equal(dev.playerV3Motion(loc({ search: "?playerV3=1" })), false);
  assert.equal(dev.playerV3Motion(loc({ search: "?dev=1&playerV3=2" })), false);
  assert.equal(dev.playerV3Motion(loc({ search: "?dev=1&playerV3=1&playerV3=1" })), false);
  assert.equal(dev.sessionKey(loc()), "yokai-delivery-dev-playerv3-v1");
  assert.notEqual(dev.sessionKey(loc({ search: "?dev=1" })), "yokai-delivery-dev-playerv3-v1");
});

test("idle when still, V2 fallback when candidate not ready", () => {
  const a = anim.createPlayerV3Anim({ ready: allReady });
  assert.equal(a.update({ now: 0, moving: false, moveSpeed: 0 }).action, "idle");
  const b = anim.createPlayerV3Anim({ ready: noneReady });
  assert.equal(b.update({ now: 0, moving: false, moveSpeed: 0 }).fallback, "player_idle_v2");
});

test("walk/run hysteresis on existing moveSpeed signal (no speed change)", () => {
  const a = anim.createPlayerV3Anim({ ready: allReady });
  assert.equal(a.update({ now: 0, moving: true, moveSpeed: 270 }).action, "walk");
  assert.equal(a.update({ now: 0.1, moving: true, moveSpeed: 310 }).action, "run-r1");
  assert.equal(a.update({ now: 0.2, moving: true, moveSpeed: 270 }).action, "run-r1"); // band keeps run
  assert.equal(a.update({ now: 0.3, moving: true, moveSpeed: 240 }).action, "walk");
  assert.equal(a.update({ now: 0.4, moving: false, moveSpeed: 0 }).action, "idle");
});

test("hurt/dash one-shot locks outrank locomotion and expire", () => {
  const a = anim.createPlayerV3Anim({ ready: allReady });
  assert.equal(a.update({ now: 1, moving: true, moveSpeed: 100, hurt: 1 }).action, "hurt-light");
  assert.equal(a.update({ now: 1.2, moving: true, moveSpeed: 100, hurt: 0 }).action, "hurt-light"); // locked
  assert.equal(a.update({ now: 1.5, moving: true, moveSpeed: 100, hurt: 0 }).action, "walk");        // 0.44s elapsed
  assert.equal(a.update({ now: 2, moving: true, moveSpeed: 100, dashing: true }).action, "dash");
  assert.equal(a.update({ now: 2.1, moving: true, moveSpeed: 100, hurt: 2 }).action, "dash");        // lock not preempted mid-dash
});

test("attack is edge-triggered: sustained auto pose does not flicker/restart", () => {
  const a = anim.createPlayerV3Anim({ ready: allReady });
  assert.equal(a.update({ now: 0, moving: false, moveSpeed: 0, attackPose: true }).action, "attack");
  const mid = a.update({ now: 0.3, moving: false, moveSpeed: 0, attackPose: true });
  assert.equal(mid.action, "attack"); assert.ok(mid.frame >= 3); // same clip advancing, not frame 0
  assert.equal(a.update({ now: 0.6, moving: false, moveSpeed: 0, attackPose: true }).action, "idle"); // expired, still held -> no retrigger
  a.update({ now: 0.7, moving: false, moveSpeed: 0, attackPose: false });
  assert.equal(a.update({ now: 0.8, moving: false, moveSpeed: 0, attackPose: true }).action, "attack"); // new edge fires
});

test("dead/won suppress candidates (existing performances authoritative)", () => {
  const a = anim.createPlayerV3Anim({ ready: allReady });
  assert.equal(a.update({ now: 0, dead: true, hurt: 2 }).fallback, "current-performance");
  assert.equal(a.update({ now: 0, won: true }).fallback, "current-performance");
});

test("no-gameplay-event actions only via DEV trigger(), never from update()", () => {
  const a = anim.createPlayerV3Anim({ ready: allReady });
  for (const t of [0, 0.5, 1, 2, 3])
    assert.notEqual(a.update({ now: t, moving: true, moveSpeed: 100 }).action, "takeoff");
  assert.equal(a.trigger("takeoff", 5).action, "takeoff");
  assert.equal(a.update({ now: 5.1, moving: true, moveSpeed: 100 }).action, "takeoff");
  assert.equal(a.trigger("knockdown", 10).action, "knockdown");
  assert.equal(a.update({ now: 99, moving: false, moveSpeed: 0 }).action, "knockdown"); // holdLast lyings still
});

test("future cast/ultimate interfaces exist but fall back to V2 without frames", () => {
  const a = anim.createPlayerV3Anim({ ready: allReady });
  assert.equal(a.update({ now: 0, castActive: true }).fallback, "player_idle_v2");
  assert.equal(a.update({ now: 1, ultimateActive: true }).fallback, "player_idle_v2");
});

test("frameBoxV3: same px-per-world for 832 and wide1280; anchor exact; mirror has no dx jump", () => {
  const up = anim.frameBoxV3("idle", 100, 200, 114);
  const kd = anim.frameBoxV3("knockdown", 100, 200, 114);
  assert.equal(up.scale, kd.scale); // identical magnification, canvas widened only
  assert.ok(Math.abs((up.dx + (416) * up.scale) - 100) < 1e-9); // anchor maps to x
  assert.ok(Math.abs((kd.dx + 640 * kd.scale) - 100) < 1e-9);
  assert.ok(Math.abs((up.dy + 989 * up.scale) - 200) < 1e-9);
  assert.ok(Math.abs((kd.dy + 989 * kd.scale) - 200) < 1e-9);
  // Mirroring in both renderers is scaleX=-1 about (x,y): dx term unchanged.
  assert.equal(anim.frameBoxV3("idle", 100, 200, 114).dx, up.dx);
});

test("validateSet rejects clipped 832 knockdown, accepts wide1280 and upright sets", () => {
  const kdFrames = (w) => Array.from({ length: 8 }, () => ({ w, h: 1024, bottomY: 989 }));
  assert.equal(anim.validateSet("knockdown", kdFrames(832)).ok, false);
  assert.equal(anim.validateSet("knockdown", kdFrames(1280)).ok, true);
  assert.equal(anim.validateSet("idle", Array.from({ length: 9 }, () => ({ w: 832, h: 1024, bottomY: 989 }))).ok, true);
  assert.equal(anim.validateSet("idle", Array.from({ length: 9 }, () => ({ w: 832, h: 1024, bottomY: 900 }))).ok, false);
});

test("loop frame index wraps; one-shot clamps/holds last", () => {
  const a = anim.createPlayerV3Anim({ ready: allReady });
  assert.equal(a.frameIndex("idle", 1.5), 0);      // 6fps * 1.5s = 9 % 9
  assert.equal(a.frameIndex("victory", 99), 7);    // held last frame
});
