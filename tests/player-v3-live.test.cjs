"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const ROOT = path.resolve(__dirname, "..");
const anim = require("../js/player-v3-anim.js");
const liveApi = require("../js/player-v3-live.js");

class FakeImage {
  static created = [];
  static mode = "ok"; // ok | error | wrongsize
  constructor() { this.naturalWidth = 832; this.naturalHeight = 1024; FakeImage.created.push(this); }
  set src(v) {
    this._src = v;
    FakeImage.pending.push(this);
  }
  get src() { return this._src; }
  static flush() {
    const pending = FakeImage.pending.splice(0);
    for (const img of pending) {
      if (FakeImage.mode === "error") { img.onerror && img.onerror(new Error("load")); continue; }
      const wide = /(__attack__|__hurt-light__|__hurt-heavy__|__stop__)/.test(img._src || "");
      img.naturalWidth = wide ? 1280 : 832; img.naturalHeight = 1024;
      if (FakeImage.mode === "wrongsize") img.naturalHeight = 512;
      img.onload && img.onload();
    }
    return pending.length;
  }
}
FakeImage.pending = [];

function freshLive(mode) {
  FakeImage.created = []; FakeImage.pending = []; FakeImage.mode = mode || "ok";
  return liveApi.createPlayerV3Live({ anim, Image: FakeImage });
}
const createdSrcs = () => FakeImage.created.map((i) => i.src);

test("production set: locomotion + attack/hurt/dash/takeoff/stop wired; knockdown/victory/cast/ultimate fallback", () => {
  assert.deepEqual(Object.keys(liveApi.SETS).sort(),
    ["attack", "dash", "hurt-heavy-r1", "hurt-light", "idle", "run-r1", "stop", "takeoff", "walk"]);
  assert.deepEqual([...liveApi.FALLBACK_ACTIONS], ["knockdown", "victory", "cast", "ultimate"]);
});

test("on-demand: first walk pick loads only walk frames, then serves anchored frames", () => {
  const live = freshLive();
  assert.equal(live.pick({ now: 0, moving: true, moveSpeed: 230 }), null); // not loaded yet -> V2
  assert.equal(FakeImage.created.length, 8);
  assert.ok(FakeImage.created.every((i) => i.src.includes("/player__sprite__walk__")));
  assert.equal(FakeImage.flush(), 8);
  assert.equal(live.isReady("walk"), true);
  assert.equal(live.isReady("idle"), false);
  assert.equal(live.isReady("run-r1"), false);
  const p = live.pick({ now: 0, moving: true, moveSpeed: 230 });
  assert.equal(p.action, "walk");
  assert.equal(p.image.naturalWidth, 832);
  // Anchor (416,989) of the logical canvas maps exactly to (0,20) at poseHeight 114.
  const scale = p.box.dw / 832;
  assert.ok(Math.abs(p.box.dx + 416 * scale) < 1e-9);
  assert.ok(Math.abs(p.box.dy + 989 * scale - 20) < 1e-9);
  assert.deepEqual([p.box.sx, p.box.sy, p.box.sw, p.box.sh], [0, 0, 832, 1024]);
});

test("walk/run hysteresis on real speed signal; release triggers stop transition then idle", () => {
  const live = freshLive();
  live.pick({ now: 0, moving: true, moveSpeed: 230 }); FakeImage.flush();
  assert.equal(live.pick({ now: 0.1, moving: true, moveSpeed: 230 }).action, "walk");
  assert.equal(live.pick({ now: 0.2, moving: true, moveSpeed: 310 }), null); // run loading -> V2 meanwhile
  assert.ok(createdSrcs().some((s) => s.includes("__run__f01")));
  FakeImage.flush();
  assert.equal(live.pick({ now: 0.3, moving: true, moveSpeed: 310 }).action, "run-r1");
  assert.equal(live.pick({ now: 0.4, moving: true, moveSpeed: 270 }).action, "run-r1"); // hysteresis band
  assert.equal(live.pick({ now: 0.5, moving: true, moveSpeed: 230 }).action, "walk");
  // Release after >=0.5s moving: stop transition loads alongside idle.
  assert.equal(live.pick({ now: 0.6, moving: false, moveSpeed: 0 }), null);
  assert.ok(createdSrcs().some((s) => s.includes("__stop__f01")), "stop loads on release edge");
  FakeImage.flush();
  const stop = live.pick({ now: 0.7, moving: false, moveSpeed: 0 });
  assert.equal(stop.action, "stop");
  assert.equal(stop.image.naturalWidth, 1280); // wide set, same height scale
  assert.equal(live.pick({ now: 1.05, moving: false, moveSpeed: 0 }).action, "idle"); // window expired
});

test("hurt light: rising edge loads wide set, 0.44s visual lock outlasts signal, then locomotion", () => {
  const live = freshLive();
  assert.equal(live.pick({ now: 1, moving: true, moveSpeed: 230, hurt: true, hurtStrength: 0.4 }), null);
  assert.ok(createdSrcs().every((s) => s.includes("__hurt-light__")));
  assert.equal(FakeImage.flush(), 8);
  const a = live.pick({ now: 1.1, moving: true, moveSpeed: 230, hurt: true, hurtStrength: 0.4 });
  assert.equal(a.action, "hurt-light"); assert.equal(a.frame, 1);
  assert.equal(a.image.naturalWidth, 1280);
  const b = live.pick({ now: 1.2, moving: true, moveSpeed: 230, hurt: false });
  assert.equal(b.action, "hurt-light"); assert.equal(b.frame, 3); // locked past signal end
  assert.equal(live.pick({ now: 1.5, moving: true, moveSpeed: 230 }), null); // expired -> walk loads
  assert.ok(createdSrcs().some((s) => s.includes("__walk__")));
});

test("hurt heavy only via real strength >= 0.75 (actualDamage/20); 0.74 stays light", () => {
  const heavy = freshLive();
  assert.equal(heavy.pick({ now: 2, moving: true, moveSpeed: 230, hurt: true, hurtStrength: 1 }), null);
  assert.ok(createdSrcs().every((s) => s.includes("__hurt-heavy__")));
  FakeImage.flush();
  assert.equal(heavy.pick({ now: 2.1, moving: true, moveSpeed: 230, hurt: true, hurtStrength: 1 }).action, "hurt-heavy-r1");
  assert.equal(heavy.pick({ now: 2.5, moving: true, moveSpeed: 230, hurt: false }).action, "hurt-heavy-r1"); // 0.5<0.6 lock
  const edge = freshLive();
  edge.pick({ now: 0, moving: true, moveSpeed: 230, hurt: true, hurtStrength: 0.75 });
  assert.ok(createdSrcs().every((s) => s.includes("__hurt-heavy__")), "0.75 -> heavy");
  const light = freshLive();
  light.pick({ now: 0, moving: true, moveSpeed: 230, hurt: true, hurtStrength: 0.74 });
  assert.ok(createdSrcs().every((s) => s.includes("__hurt-light__")), "0.74 -> light");
});

test("dash: rising edge plays 4-frame subset inside existing 0.22s window; sustained signal cannot retrigger", () => {
  const live = freshLive();
  assert.equal(live.pick({ now: 3, moving: true, moveSpeed: 230, dashing: true }), null);
  assert.equal(FakeImage.created.length, 4);
  assert.ok(FakeImage.created.every((i) => i.src.includes("/player__sprite__dash__")));
  FakeImage.flush();
  const a = live.pick({ now: 3.05, moving: true, moveSpeed: 230, dashing: true });
  assert.equal(a.action, "dash"); assert.equal(a.frame, 0);
  const b = live.pick({ now: 3.15, moving: true, moveSpeed: 230, dashing: true });
  assert.equal(b.action, "dash"); assert.equal(b.frame, 2); // advancing, subset mapped over 0.22s
  assert.equal(live.pick({ now: 3.25, moving: true, moveSpeed: 230, dashing: false }), null); // expired -> walk loads
  const c = live.pick({ now: 3.3, moving: true, moveSpeed: 230, dashing: true });
  assert.equal(c.action, "dash"); assert.equal(c.frame, 0); // new edge refires
});

test("attack: existing pose rising edge only, wide set, sustained auto pose cannot retrigger", () => {
  const live = freshLive();
  assert.equal(live.pick({ now: 4, moving: false, moveSpeed: 0, attackPose: true }), null);
  assert.ok(createdSrcs().every((s) => s.includes("__attack__")));
  FakeImage.flush();
  const a = live.pick({ now: 4.1, moving: false, moveSpeed: 0, attackPose: true });
  assert.equal(a.action, "attack"); assert.equal(a.frame, 1);
  assert.equal(a.image.naturalWidth, 1280);
  assert.equal(live.pick({ now: 4.7, moving: false, moveSpeed: 0, attackPose: true }), null); // expired, still held
  live.pick({ now: 4.8, moving: false, moveSpeed: 0, attackPose: false });
  const c = live.pick({ now: 4.9, moving: false, moveSpeed: 0, attackPose: true });
  assert.equal(c.action, "attack"); assert.equal(c.frame, 0); // new edge fires
});

test("takeoff: idle dwell + cooldown gates the edge; direction hold does not restart it", () => {
  const live = freshLive();
  live.pick({ now: 0, moving: false, moveSpeed: 0 }); FakeImage.flush();
  assert.equal(live.pick({ now: 0.8, moving: false, moveSpeed: 0 }).action, "idle");
  assert.equal(live.pick({ now: 0.9, moving: true, moveSpeed: 230 }), null); // takeoff+walk load
  assert.ok(createdSrcs().some((s) => s.includes("__takeoff__f01")));
  FakeImage.flush();
  const a = live.pick({ now: 1.0, moving: true, moveSpeed: 230 });
  assert.equal(a.action, "takeoff"); assert.equal(a.frame, 1);
  const b = live.pick({ now: 1.1, moving: true, moveSpeed: 230 }); // still moving (e.g. just flipped)
  assert.equal(b.action, "takeoff"); assert.equal(b.frame, 2); // same clip advancing, not restarted
  assert.equal(live.pick({ now: 1.5, moving: true, moveSpeed: 230 }).action, "walk"); // window expired
  // Release 0.7s later is inside the 1.0s transition cooldown -> no stop clip.
  const stopLoadsBefore = createdSrcs().filter((s) => s.includes("__stop__")).length;
  assert.equal(live.pick({ now: 1.6, moving: false, moveSpeed: 0 }).action, "idle");
  assert.equal(createdSrcs().filter((s) => s.includes("__stop__")).length, stopLoadsBefore);
  // Quick tap: idle dwell below minimum never triggers takeoff.
  const tap = freshLive();
  tap.pick({ now: 0, moving: false, moveSpeed: 0 }); FakeImage.flush();
  tap.pick({ now: 0.2, moving: true, moveSpeed: 230 });
  assert.ok(!createdSrcs().some((s) => s.includes("__takeoff__")), "short idle must not takeoff");
});

test("dead/won/suppress never serve candidates and never start loads", () => {
  const live = freshLive();
  for (const sig of [
    { now: 0, moving: true, moveSpeed: 230, dead: true },
    { now: 0, moving: true, moveSpeed: 230, won: true },
    { now: 0, moving: true, moveSpeed: 230, suppress: true }
  ]) assert.equal(live.pick(sig), null);
  assert.equal(FakeImage.created.length, 0);
});

test("failed or wrong-size preload fails the action closed to V2 without retry", () => {
  for (const mode of ["error", "wrongsize"]) {
    const live = freshLive(mode);
    assert.equal(live.pick({ now: 0, moving: false, moveSpeed: 0 }), null);
    FakeImage.flush();
    assert.equal(live.isFailed("idle"), true, mode);
    const count = FakeImage.created.length;
    assert.equal(live.pick({ now: 1, moving: false, moveSpeed: 0 }), null);
    assert.equal(FakeImage.created.length, count, mode + " must not retry");
  }
  // Wide sets validate against their own 1280 canvas, not 832.
  const wide = freshLive("wrongsize");
  assert.equal(wide.pick({ now: 0, moving: false, moveSpeed: 0, attackPose: true }), null);
  FakeImage.flush();
  assert.equal(wide.isFailed("attack"), true);
});

test("disabled live module makes zero requests and always falls back", () => {
  FakeImage.created = []; FakeImage.pending = [];
  const live = liveApi.createPlayerV3Live({ anim, Image: FakeImage, enabled: false });
  assert.equal(live.pick({ now: 0, moving: true, moveSpeed: 230 }), null);
  assert.equal(live.pick({ now: 0, moving: true, moveSpeed: 230, hurt: true, hurtStrength: 1 }), null);
  assert.equal(FakeImage.created.length, 0);
});

test("canonical manifest matches disk bytes for all 60 production frames", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "assets/img/characters/player/manifest.json"), "utf8"));
  assert.equal(manifest.frames.length, 60);
  assert.deepEqual(manifest.production_actions,
    ["idle", "walk", "run-r1", "attack", "hurt-light", "hurt-heavy-r1", "dash", "takeoff", "stop"]);
  assert.equal(manifest.fallback_actions.knockdown.mode, "fallback-current-performance");
  assert.equal(manifest.fallback_actions.victory.mode, "fallback-current-performance");
  assert.ok(!("attack" in manifest.fallback_actions), "attack is wired, not fallback");
  for (const f of manifest.frames) {
    const bytes = fs.readFileSync(path.join(ROOT, f.path));
    assert.equal(crypto.createHash("sha256").update(bytes).digest("hex"), f.sha256, f.path);
    assert.equal(bytes.length, f.bytes, f.path);
    const set = liveApi.SETS[f.action];
    assert.ok(set, f.action);
    assert.deepEqual(f.size, [set.w, set.h], f.path);
    // No-edge-touch is asserted for the V3-I 09 sets only; pre-existing
    // locomotion frames (incl. player-approved run-r1 f06 touching x=831
    // by 1px at alpha>10, shipped in V3-H 07) are not re-gated here.
    if (["attack", "hurt-light", "hurt-heavy-r1", "dash", "takeoff", "stop"].includes(f.action))
      assert.ok(f.alpha_bbox_gt10[0] > 0 && f.alpha_bbox_gt10[2] < set.w - 1, "no edge touch: " + f.path);
  }
});

test("anim+live load together in one browser-like context without lexical collisions", () => {
  const vm = require("node:vm");
  const sandbox = { console };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  for (const f of ["js/player-v3-anim.js", "js/player-v3-live.js"])
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), sandbox, { filename: f });
  assert.equal(typeof sandbox.PLAYER_V3_ANIM.createPlayerV3Anim, "function");
  assert.equal(typeof sandbox.PLAYER_V3_LIVE.pick, "function");
  assert.equal(typeof sandbox.PLAYER_V3_LIVE_API.createPlayerV3Live, "function");
});

test("both render backends consume the shared pick; game suppresses finales and forwards hurt strength", () => {
  const renderer = fs.readFileSync(path.join(ROOT, "js/renderer.js"), "utf8");
  assert.ok(renderer.includes("window.PLAYER_V3_LIVE.pick"));
  assert.ok(renderer.includes("v3Pick.box"), "HD present.sprite box");
  assert.ok(renderer.includes("player-v3-${v3Pick.action}"), "HD phase telemetry");
  assert.ok(renderer.includes("drawImage(v3Pick.image, v3Pick.box.sx"), "Canvas box");
  assert.ok(renderer.includes("dashing: isDashing"), "dash signal forwarded");
  assert.ok(renderer.includes("hurtStrength:"), "hurt strength forwarded");
  const game = fs.readFileSync(path.join(ROOT, "js/game.js"), "utf8");
  assert.ok(game.includes('{suppress: afterVictory'));
  assert.ok(game.includes("hurtStrength: lanternHitStrength"), "real damage strength plumbed");
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  assert.ok(html.indexOf("player-v3-anim.js") < html.indexOf("renderer.js"));
  assert.ok(html.indexOf("player-v3-live.js") < html.indexOf("renderer.js"));
});
