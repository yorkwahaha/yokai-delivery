const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const mode = require("../js/dev-mode.js");
const motion = require("../js/boss-yomi-grave-samurai-motion.js");

const { bossMotionDirectories } = require("./helpers/boss-motion-assets.cjs");
const ROOT = path.join(__dirname, "..");
const url = (search, origin = "http://127.0.0.1:8981") => new URL(origin + "/" + search);
const samurai = { type: "boss", stageId: "yomi", bossIndex: 0, hp: 300, trialBoss: { id: "yomi-grave-samurai", height: 231 } };
// Shipped S8 W1 heavy-slash hazard is remaining-based (js/late-stage-combat.js):
// telegraph remaining starts at lane.warning (1.04), active=.32,
// recovery=lane.recovery ?? .54, single non-round lane (round === false,
// rx !== ry). Round cinder-burst zones and candidate hazards (moveId)
// must fail closed here (no shipped-phase claim for bossMechanics moves).
const SLASH_LANE = { warning: 1.04, round: false, rx: 184, ry: 48 };
const slash = (phase, remaining, lanes = [SLASH_LANE], index = 0, extra = {}) =>
  ({ kind: "lateStage", attack: "cinder-burst", phase, remaining, lanes, index, hit: false, ...extra });

test("yomi-lantern motion is an exact loopback DEV opt-in and Boss Lab tolerates it", () => {
  assert.equal(mode.yomiLanternMotion(url("?dev=1&yomiLantern=1")), true);
  assert.equal(mode.yomiLanternMotion(url("?dev=1&bossLab=configure&yomiLantern=1")), true);
  assert.equal(mode.isUniversalBossLab(url("?dev=1&bossLab=configure&yomiLantern=1")), true);
  assert.equal(mode.isUniversalBossLab(url("?dev=1&bossLab=configure&yomiLantern=0")), true);
  assert.equal(mode.yomiLanternMotion(url("?dev=1&bossLab=configure&yomiLantern=0")), false);
  for (const loc of [
    url("?dev=1"), url("?yomiLantern=1"), url("?dev=1&yomiLantern=0"), url("?dev=1&yomiLantern=1&yomiLantern=1"),
    url("?dev=1&yomiLantern=1", "http://192.168.1.5:8981"), url("?dev=0&yomiLantern=1")
  ]) assert.equal(mode.yomiLanternMotion(loc), false, loc.href);
});

test("selection adapts shipped heavy-slash remaining phases; candidate moveId/round zone/sealed-locomotion/clone/gatekeeper/serpent fail closed", () => {
  assert.deepEqual(motion.select(samurai, 0), { move: "idle", phase: "loop", time: 0 });
  assert.equal(motion.select({ ...samurai, walking: true }, 0).move, "walk");
  // A16 slice36: sealed keeps sharp candidate locomotion only (no attack/hurt clips)
  assert.deepEqual(motion.select({ ...samurai, shield: true }, 0), { move: "idle", phase: "loop", time: 0 });
  assert.equal(motion.select({ ...samurai, shield: true, walking: true }, 0).move, "walk");
  assert.equal(motion.select({ ...samurai, shield: true, hazard: { kind: "slam", phase: "active" } }, 0).move, "idle");
  assert.equal(motion.select({ ...samurai, shield: true, freezeT: .1 }, 0), null);
  // telegraph -> windup over lane.warning (1.04), vertical slash lane (rx 48 / ry 184) also maps
  assert.deepEqual(motion.select({ ...samurai, hazard: slash("telegraph", 1.04) }, 0),
    { move: "heavySlash", phase: "windup", u: 0 });
  assert.equal(motion.select({ ...samurai, hazard: slash("telegraph", 0.52) }, 0).u, 0.5);
  assert.deepEqual(motion.select({ ...samurai, hazard: slash("telegraph", 0.52, [{ warning: 1.04, round: false, rx: 48, ry: 184 }]) }, 0),
    { move: "heavySlash", phase: "windup", u: 0.5 });
  // active total .32, recovery total .54 (+lane.recovery when present)
  assert.deepEqual(motion.select({ ...samurai, hazard: slash("active", 0.32) }, 0),
    { move: "heavySlash", phase: "active", u: 0 });
  assert.equal(motion.select({ ...samurai, hazard: slash("active", 0.16) }, 0).u, 0.5);
  assert.deepEqual(motion.select({ ...samurai, hazard: slash("recovery", 0.54) }, 0),
    { move: "heavySlash", phase: "recovery", u: 0 });
  assert.equal(motion.select({ ...samurai, hazard: slash("recovery", 0.675, [{ ...SLASH_LANE, recovery: 1.35 }]) }, 0).u, 0.5);
  assert.equal(motion.select({ ...samurai, flash: .22 }, 0).move, "hurt");
  assert.equal(motion.select({ ...samurai, dying: true, vanish: .25 }, 0).move, "death");
  for (const extra of [
    { hp: 0 }, { revealT: .1 }, { freezeT: .1 }, { clone: true }, { isSummon: true },
    { gatekeeper: true },
    { hazard: { kind: "slam", phase: "active", remaining: 0 } },
    { hazard: slash("active", 0.16, [SLASH_LANE], 0, { moveId: "grave-slash", candidate: "yomi-mechanics-v1" }) },
    { hazard: slash("active", 0.16, [{ warning: 1.07, round: true, rx: 108, ry: 108 }]) },
    { hazard: slash("active", 0.16, [{ warning: 1.04, rx: 184, ry: 48 }]) },
    { hazard: { ...slash("active", 0.16), attack: "fault-line" } },
    { trialBoss: { id: "yomi-grave-serpent" } }, { trialBoss: { id: "yomi-cinder-priestess" } },
    { type: "tank", trialBoss: null }
  ]) assert.equal(motion.select({ ...samurai, ...extra }, 0), null, JSON.stringify(extra));
  assert.equal(motion.frame(samurai, 0), null);
});

test("sampling stays inside planned counts and box keeps global scale with per-frame foot alignment", () => {
  for (const [move, plan] of Object.entries(motion.FRAME_PLAN)) {
    for (const [phase, count] of Object.entries(plan)) {
      const seen = new Set();
      for (let i = 0; i <= 100; i++) seen.add(motion.sampleIndex(move, phase, { u: i / 100 }));
      assert.deepEqual([...seen].sort((a, b) => a - b), Array.from({ length: count }, (_, n) => n), `${move}/${phase}`);
      assert.equal(motion.sampleIndex(move, phase, { u: 99 }), count - 1);
    }
  }
  const a = motion.box({ bottom_y: 532 }, 231, 44);
  const b = motion.box({ bottom_y: 519 }, 231, 44);
  assert.ok(Math.abs(a.scale - 231 / motion.REF_VISIBLE_H) < 1e-12); // 231 display / REF_VISIBLE_H
  assert.ok(Math.abs(a.dw / a.dh - 768 / 576) < 1e-9);
  assert.equal(a.dy + 532 * a.scale, 44);
  assert.equal(b.dy + 519 * b.scale, 44);
  assert.equal(a.dx + 384 * a.scale, 0);
});

test("staged flat manifest on disk matches the plan and pinned hashes", () => {
  for (const dir of bossMotionDirectories(ROOT, "yomi-grave-samurai")) assertMotionAssets(dir);
});

function assertMotionAssets(dir) {
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, "motion-manifest.json"), "utf8"));
  const clips = motion.validateManifest(manifest);
  assert.ok(clips);
  let planned = 0;
  for (const [move, plan] of Object.entries(motion.FRAME_PLAN)) {
    for (const [phase, count] of Object.entries(plan)) {
      const frames = clips[move][phase];
      assert.equal(frames.length, count);
      for (const f of frames) {
        planned++;
        const bytes = fs.readFileSync(path.join(dir, f.file));
        assert.equal(crypto.createHash("sha256").update(bytes).digest("hex"), f.sha256, f.file);
        assert.equal(bytes.subarray(0, 4).toString(), "RIFF");
        assert.equal(bytes.subarray(8, 12).toString(), "WEBP");
      }
    }
  }
  assert.equal(planned, 25);
  // A18 slice46: glassy windup02 frame52 rejected; clean frame51 (same master/canvas/bottom_y) staged instead.
  const windup = clips.heavySlash.windup;
  assert.deepEqual(windup.map(f => f.frame), [24, 36, 51]);
  assert.equal(windup[2].sha256, "af74f76f5c4387cdd0a4db63f1e4bdd5228b88837a2b00812f48a28f4dbdeea4");
  assert.equal(windup[2].bottom_y, 537);
  assert.deepEqual(windup[2].alpha_bbox, [104, 91, 537, 537]);
  const stagedShas = Object.values(clips).flatMap(phases => Object.values(phases).flatMap(fs2 => fs2.map(f => f.sha256)));
  assert.ok(!stagedShas.includes("8f19e6755ef7d4ff5556ad4a81b652f0ce445452caaac8a278362b6852b66a4e"), "rejected f52 must not be staged");
  assert.ok(manifest.excluded_frames.some(x => /slice46/.test(x.reason) && /frame52/.test(x.file)), "slice46 rejection recorded");
  assert.equal(manifest.total_bytes, Object.values(clips).flatMap(phases => Object.values(phases).flat()).reduce((s, f) => s + f.bytes, 0));
  assert.deepEqual(manifest.missing_states, []);
  for (const clip of Object.values(manifest.clips)) assert.equal(clip.master_sha256.length, 64);
  assert.equal(clips.death.collapse.length, 5);
  assert.equal(manifest.height_world, 231);
}

test("Canvas, HD-2D spatial and serve gates are wired to the same DEV gate", () => {
  const renderer = fs.readFileSync(path.join(ROOT, "js/renderer.js"), "utf8");
  const game = fs.readFileSync(path.join(ROOT, "js/game.js"), "utf8");
  const serve = fs.readFileSync(path.join(ROOT, "tools/serve-tilt.cjs"), "utf8");
  assert.match(renderer, /YOMI_GRAVE_SAMURAI_MOTION\?\.frame\(e,elapsed\)/);
  assert.match(game, /boss-yomi-grave-samurai-motion\.js\?v=20261215-yomi-grave-samurai-motion-5/);
  assert.match(game, /spatial\.sprite\(e,e\.x,e\.y,actor\.y,samuraiPose\.img/);
  assert.match(serve, /yomiLanternMotionArt/);
  assert.match(serve, /devGate\.yomiLanternMotion\?\.\(ref\)/);
});
