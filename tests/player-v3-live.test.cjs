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
      const wide = /(__attack__|__hurt-light__|__hurt-heavy__|__stop__|__knockdown__)/.test(img._src || "");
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

test("production set: locomotion + attack/hurt/dash/takeoff/stop + finale knockdown/victory wired; cast/ultimate fallback", () => {
  assert.deepEqual(Object.keys(liveApi.SETS).sort(),
    ["attack", "dash", "hurt-heavy-r1", "hurt-light", "idle", "knockdown", "run-r1", "stop", "takeoff", "victory", "walk"]);
  assert.deepEqual([...liveApi.FALLBACK_ACTIONS], ["cast", "ultimate"]);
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
  // Anchor (416,989) of the logical canvas maps exactly to (0,0) at poseHeight 114.
  const scale = p.box.dw / 832;
  assert.ok(Math.abs(p.box.dx + 416 * scale) < 1e-9);
  assert.ok(Math.abs(p.box.dy + 989 * scale) < 1e-9);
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
  assert.equal(a.action, "attack"); assert.equal(a.frame, 2);
  assert.equal(a.image.naturalWidth, 1280);
  const tail = live.pick({ now: 4.7, moving: false, moveSpeed: 0, attackPose: true });
  assert.equal(tail.action, "attack"); assert.equal(tail.frame, 13); // expired, still held; never legacy sword
  live.restartAttack();
  const next = live.pick({ now: 4.71, moving: false, moveSpeed: 0, attackPose: true });
  assert.equal(next.action, "attack"); assert.equal(next.frame, 0); // actual new attack without a falling edge
  live.pick({ now: 5.3, moving: false, moveSpeed: 0, attackPose: false });
  const c = live.pick({ now: 5.4, moving: false, moveSpeed: 0, attackPose: true });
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
  assert.equal(b.action, "takeoff"); assert.equal(b.frame, 3); // same clip advancing, not restarted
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

test("knockdown finale: lampout clock drives wide clip, holds lying last frame, resets next run", () => {
  const live = freshLive();
  // animElapsed (now) is frozen during lampout; finale must follow knockdownT.
  assert.equal(live.pick({ now: 5, moving: false, moveSpeed: 0, knockdownT: 0 }), null); // loading -> V2/current
  assert.ok(FakeImage.created.every((i) => i.src.includes("/player__sprite__knockdown__")));
  assert.equal(FakeImage.flush(), 8);
  const a = live.pick({ now: 5, moving: false, moveSpeed: 0, knockdownT: 0 });
  assert.equal(a.action, "knockdown"); assert.equal(a.frame, 0);
  assert.equal(a.image.naturalWidth, 1280);
  const scale = a.box.dw / 1280;
  assert.ok(Math.abs(a.box.dx + 640 * scale) < 1e-9, "wide center 640 anchor");
  assert.ok(Math.abs(a.box.dy + 989 * scale) < 1e-9, "bottom 989 anchor on shared ground");
  assert.equal(live.pick({ now: 5, moving: false, moveSpeed: 0, knockdownT: 0.5 }).frame, 4);
  assert.equal(live.pick({ now: 5, moving: false, moveSpeed: 0, knockdownT: 2.8 }).frame, 7); // hold through dark
  assert.equal(live.pick({ now: 5, moving: false, moveSpeed: 0, knockdownT: null, suppress: true }), null); // lost
  const again = live.pick({ now: 9, moving: false, moveSpeed: 0, knockdownT: 0 });
  assert.equal(again.action, "knockdown"); assert.equal(again.frame, 0); // next run episode refires
});

test("victory finale: plays once in first 1.0s of victorySeq, then suppress/V2; resets per sequence", () => {
  const live = freshLive();
  assert.equal(live.pick({ now: 3, moving: true, moveSpeed: 230, suppress: true, victoryT: 0 }), null); // loading
  assert.ok(FakeImage.created.every((i) => i.src.includes("/player__sprite__victory__")));
  assert.equal(FakeImage.flush(), 8);
  const a = live.pick({ now: 3, moving: true, moveSpeed: 230, suppress: true, victoryT: 0 });
  assert.equal(a.action, "victory"); assert.equal(a.frame, 0);
  assert.equal(a.image.naturalWidth, 832);
  const scale = a.box.dw / 832;
  assert.ok(Math.abs(a.box.dx + 416 * scale) < 1e-9, "center 416 anchor");
  assert.ok(Math.abs(a.box.dy + 989 * scale) < 1e-9, "bottom 989 anchor on shared ground");
  assert.equal(live.pick({ now: 3.5, moving: true, moveSpeed: 230, suppress: true, victoryT: 0.5 }).frame, 4);
  assert.equal(live.pick({ now: 3.9, moving: true, moveSpeed: 230, suppress: true, victoryT: 0.99 }).frame, 7);
  // Window passed: no retrigger / no hold during explosions, dawn or roam.
  assert.equal(live.pick({ now: 4, moving: true, moveSpeed: 230, suppress: true, victoryT: 1.0 }), null);
  assert.equal(live.pick({ now: 10, moving: true, moveSpeed: 230, suppress: true, victoryT: 7.1 }), null);
  assert.equal(live.pick({ now: 20, moving: true, moveSpeed: 230, suppress: true, victoryT: null }), null); // roam
  const again = live.pick({ now: 30, moving: false, moveSpeed: 0, suppress: true, victoryT: 0 });
  assert.equal(again.action, "victory"); assert.equal(again.frame, 0); // next sequence refires once
});

test("finale load failure fails closed to V2 without retry and never blocks locomotion after", () => {
  for (const mode of ["error", "wrongsize"]) {
    const live = freshLive(mode);
    assert.equal(live.pick({ now: 0, moving: false, moveSpeed: 0, knockdownT: 0 }), null);
    FakeImage.flush();
    assert.equal(live.isFailed("knockdown"), true, mode);
    const count = FakeImage.created.length;
    assert.equal(live.pick({ now: 0, moving: false, moveSpeed: 0, knockdownT: 0.5 }), null);
    assert.equal(FakeImage.created.length, count, mode + " knockdown must not retry");
    const vic = freshLive(mode);
    assert.equal(vic.pick({ now: 0, moving: false, moveSpeed: 0, suppress: true, victoryT: 0 }), null);
    FakeImage.flush();
    assert.equal(vic.isFailed("victory"), true, mode);
  }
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

test("restart clears the previous run's one-shot lock and locomotion history", () => {
  const game = require("./helpers/game-runtime.cjs").loadGame({ seed: 7411 });
  const live = game.env.PLAYER_V3_LIVE = freshLive();
  game.start("night-town");
  for (const a of ["attack","idle","walk","run-r1"]) live.ensure(a);
  FakeImage.flush();
  assert.equal(live.pick({now:180,moving:true,moveSpeed:999}).action, "run-r1");
  assert.equal(live.pick({now:181,attackPose:true}).action, "attack");
  game.start("night-town");
  assert.equal(live.pick({now:0}).action, "idle");
  assert.equal(live.pick({now:0.02,attackPose:true}).action, "attack");
});

test("quitting releases V3 images and an old onload cannot repopulate the next run", () => {
  const game = require("./helpers/game-runtime.cjs").loadGame({ seed: 7411 });
  const live = game.env.PLAYER_V3_LIVE = freshLive();
  game.start("night-town");
  live.ensure("idle");
  FakeImage.flush();
  assert.ok(live.isReady("idle"));
  live.ensure("victory");
  game.lateDraftForTest.quit();
  FakeImage.flush();
  assert.deepEqual(live.readyActions(), []);
  assert.deepEqual(Object.keys(live._cache), []);
  game.start("night-town");
  live.ensure("victory");
  assert.equal(FakeImage.flush(), liveApi.SETS.attack.frames + liveApi.SETS.idle.frames + liveApi.SETS["run-r1"].frames + liveApi.SETS.victory.frames);
  assert.ok(live.isReady("attack"), "new run preloads the new attack clip");
  assert.ok(live.isReady("victory"));
});

test("disabled live module makes zero requests and always falls back", () => {
  FakeImage.created = []; FakeImage.pending = [];
  const live = liveApi.createPlayerV3Live({ anim, Image: FakeImage, enabled: false });
  assert.equal(live.pick({ now: 0, moving: true, moveSpeed: 230 }), null);
  assert.equal(live.pick({ now: 0, moving: true, moveSpeed: 230, hurt: true, hurtStrength: 1 }), null);
  assert.equal(live.pick({ now: 0, moving: false, moveSpeed: 0, knockdownT: 0 }), null);
  assert.equal(live.pick({ now: 0, moving: false, moveSpeed: 0, suppress: true, victoryT: 0 }), null);
  assert.equal(FakeImage.created.length, 0);
});

test("R3/S use the same world ground line and pixel scale, including normal-speed run", () => {
  const live = freshLive();
  for (const a of ["idle","run-r1","takeoff","stop","attack"]) live.ensure(a);
  FakeImage.flush();
  const samples = [live.pick({now:0,runOnly:true}), live.pick({now:1,runOnly:true,moving:true,moveSpeed:230}), live.pick({now:1.5,runOnly:true,moving:true,moveSpeed:230}), live.pick({now:2.1,runOnly:true}), live.pick({now:3,runOnly:true,attackPose:true})];
  assert.deepEqual(samples.map(p=>p.action), ["idle","takeoff","run-r1","stop","attack"]);
  for (const p of samples) {
    const scale = p.box.dh/1024;
    assert.equal(scale,114/1024);
    assert.ok(Math.abs(p.box.dy+989*scale)<1e-9, p.action);
    assert.ok(Math.abs(p.box.dx+liveApi.SETS[p.action].cx*scale)<1e-9,p.action);
  }
});

test("canonical manifest matches disk bytes for all 104 production frames", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "assets/img/characters/player/manifest.json"), "utf8"));
  assert.equal(manifest.frames.length, 104);
  assert.deepEqual(manifest.locomotion_source_review.source_anchor, manifest.attack_source_review.source_anchor);
  assert.equal(manifest.locomotion_source_review.scale, manifest.attack_source_review.scale);
  assert.equal(manifest.attack_source_review.seed, 743433280035605);
  assert.equal(manifest.frames.filter(f => f.action === "attack").length, 14);
  assert.equal(manifest.attack_source_review.playback_duration, anim.ACTIONS.attack.duration);
  assert.equal(anim.ACTIONS.attack.frames, liveApi.SETS.attack.frames);
  assert.deepEqual(manifest.production_actions,
    ["idle", "walk", "run-r1", "attack", "hurt-light", "hurt-heavy-r1", "dash", "takeoff", "stop", "knockdown", "victory"]);
  assert.equal(manifest.fallback_actions.knockdown, undefined);
  assert.equal(manifest.fallback_actions.victory, undefined);
  assert.ok(!("attack" in manifest.fallback_actions), "attack is wired, not fallback");
  // M4-07: capacity totals must equal the frames[] sums (stale totals were
  // corrected 2026-12-16), and the walk/runOnly contract must stay explicit:
  // the production renderer always sends runOnly:true, so normal movement
  // serves run-r1 and walk is a retained dormant set, never preloaded.
  assert.equal(manifest.total_bytes, manifest.frames.reduce((s, f) => s + f.bytes, 0));
  assert.equal(manifest.decoded_bytes_all, manifest.frames.reduce((s, f) => s + f.size[0] * f.size[1] * 4, 0));
  assert.equal(manifest.total_bytes, 36676596);
  assert.equal(manifest.decoded_bytes_all, 436994048);
  assert.equal(manifest.capacity_verification_20261216_m4_07.per_action.walk.bytes, 2477164);
  assert.equal(manifest.capacity_verification_20261216_m4_07.per_action.walk.decoded_bytes, 27262976);
  assert.ok(manifest.locomotion_contract_20261216_m4_07.production_renderer.includes("runOnly:true"));
  const rendererSrc = fs.readFileSync(path.join(ROOT, "js/renderer.js"), "utf8");
  assert.ok(rendererSrc.includes("runOnly: true"), "production renderer always sends runOnly:true");
  const gameSrc = fs.readFileSync(path.join(ROOT, "js/game.js"), "utf8");
  assert.ok(gameSrc.includes('ensure?.("run-r1")'));
  assert.ok(!gameSrc.includes('ensure?.("walk")'), "walk is never preloaded on the production path");
  for (const f of manifest.frames) {
    const bytes = fs.readFileSync(path.join(ROOT, f.path));
    assert.equal(crypto.createHash("sha256").update(bytes).digest("hex"), f.sha256, f.path);
    assert.equal(bytes.length, f.bytes, f.path);
    const set = liveApi.SETS[f.action];
    assert.ok(set, f.action);
    assert.deepEqual(f.size, [set.w, set.h], f.path);
    // No-edge-touch asserted for the V3-I 09 sets and run-r1 (slice18:
    // f06-f08 were alpha>10-clipped at x=831 in the 832 placement and are
    // re-placed wide1280 from the raw cuts; whole set now edge-free).
    if (["attack", "hurt-light", "hurt-heavy-r1", "dash", "takeoff", "stop", "run-r1", "knockdown", "victory"].includes(f.action))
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
  assert.ok(renderer.includes('["idle","walk","run-r1","attack","hurt-light","hurt-heavy-r1","dash","takeoff","stop","knockdown","victory"].includes(v3Candidate.action)'), "every production V3 action, incl. finale knockdown/victory, wins over loaded legacy atlas");
  assert.ok(renderer.includes("useV3 ? null : window.SPRITECOOK_DEV?.frame"), "HD suppresses old atlas and duplicate blade highlight");
  assert.ok(renderer.includes("useV3 ? null : devSprites?.frame"), "Canvas suppresses old atlas and duplicate blade highlight");
  assert.ok(renderer.includes("dashing: isDashing"), "dash signal forwarded");
  assert.ok(renderer.includes("hurtStrength:"), "hurt strength forwarded");
  assert.ok(renderer.includes("knockdownT:"), "lampout clock forwarded");
  assert.ok(renderer.includes("victoryT:"), "victory clock forwarded");
  const game = fs.readFileSync(path.join(ROOT, "js/game.js"), "utf8");
  assert.ok(game.includes('{suppress: afterVictory'));
  assert.ok(game.includes("hurtStrength: lanternHitStrength"), "real damage strength plumbed");
  assert.ok(game.includes('knockdownT: state === "lampout" && lampSeq ? lampSeq.t : null'), "lampSeq read-only");
  assert.ok(game.includes('victoryT: state === "victory" && victorySeq ? victorySeq.t : null'), "victorySeq read-only");
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  assert.ok(html.indexOf("player-v3-anim.js") < html.indexOf("renderer.js"));
  assert.ok(html.indexOf("player-v3-live.js") < html.indexOf("renderer.js"));
});
