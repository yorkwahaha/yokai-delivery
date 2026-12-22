const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const mode = require("../js/dev-mode.js");
const motion = require("../js/boss-snow-bear-motion.js");

const { bossMotionDirectories } = require("./helpers/boss-motion-assets.cjs");
const ROOT = path.join(__dirname, "..");
const url = (search, origin = "http://127.0.0.1:8979") => new URL(origin + "/" + search);
const bear = { type: "boss", stageId: "snow-temple", bossIndex: 3, hp: 300, trialBoss: { id: "snow-mountain-lion", height: 259 } };
// Shipped blizzard-claws hazard is remaining-based (js/snow-temple-combat.js):
// telegraph remaining starts at lane.warning (1.19/.91/.84), active=.32,
// recovery=lane.recovery ?? .50. Candidate hazards carry moveId and must
// fail closed here (no shipped-phase claim for bossMechanics moves).
const claws = (phase, remaining, lanes = [{ warning: 1.19 }], index = 0, extra = {}) =>
  ({ kind: "snowTemple", attack: "blizzard-claws", phase, remaining, lanes, index, hit: false, ...extra });

test("snow-bear motion is an exact loopback DEV opt-in and Boss Lab tolerates it", () => {
  assert.equal(mode.snowBearMotion(url("?dev=1&snowBear=1")), true);
  assert.equal(mode.snowBearMotion(url("?dev=1&bossLab=configure&snowBear=1")), true);
  assert.equal(mode.isUniversalBossLab(url("?dev=1&bossLab=configure&snowBear=1")), true);
  assert.equal(mode.isUniversalBossLab(url("?dev=1&bossLab=configure&snowBear=0")), true);
  assert.equal(mode.snowBearMotion(url("?dev=1&bossLab=configure&snowBear=0")), false);
  for (const loc of [
    url("?dev=1"), url("?snowBear=1"), url("?dev=1&snowBear=0"), url("?dev=1&snowBear=1&snowBear=1"),
    url("?dev=1&snowBear=1", "http://192.168.1.5:8979"), url("?dev=0&snowBear=1")
  ]) assert.equal(mode.snowBearMotion(loc), false, loc.href);
});

test("selection adapts shipped blizzard-claws remaining phases; candidate moveId/sealed-locomotion/clone/other boss fail closed", () => {
  assert.deepEqual(motion.select(bear, 0), { move: "idle", phase: "loop", time: 0 });
  assert.equal(motion.select({ ...bear, walking: true }, 0).move, "walk");
  // A16 slice36: sealed keeps sharp candidate locomotion only (no attack/hurt clips)
  assert.deepEqual(motion.select({ ...bear, shield: true }, 0), { move: "idle", phase: "loop", time: 0 });
  assert.equal(motion.select({ ...bear, shield: true, walking: true }, 0).move, "walk");
  assert.equal(motion.select({ ...bear, shield: true, hazard: { kind: "slam", phase: "active" } }, 0).move, "idle");
  assert.equal(motion.select({ ...bear, shield: true, freezeT: .1 }, 0), null);
  // telegraph -> windup over lane.warning (1.19 first lane), multi-lane uses current lane
  assert.deepEqual(motion.select({ ...bear, hazard: claws("telegraph", 1.19) }, 0),
    { move: "blizzardClaws", phase: "windup", u: 0 });
  assert.equal(motion.select({ ...bear, hazard: claws("telegraph", 0.595) }, 0).u, 0.5);
  assert.deepEqual(motion.select({ ...bear, hazard: claws("telegraph", 0.455, [{ warning: 1.19 }, { warning: 0.91 }], 1) }, 0),
    { move: "blizzardClaws", phase: "windup", u: 0.5 });
  // active total .32, recovery total .50 (+lane.recovery when present, e.g. avalanche lane 1.35)
  assert.deepEqual(motion.select({ ...bear, hazard: claws("active", 0.32) }, 0),
    { move: "blizzardClaws", phase: "active", u: 0 });
  assert.equal(motion.select({ ...bear, hazard: claws("active", 0.16) }, 0).u, 0.5);
  assert.deepEqual(motion.select({ ...bear, hazard: claws("recovery", 0.5) }, 0),
    { move: "blizzardClaws", phase: "recovery", u: 0 });
  assert.equal(motion.select({ ...bear, hazard: claws("recovery", 0.675, [{ warning: 0.96, recovery: 1.35 }]) }, 0).u, 0.5);
  assert.equal(motion.select({ ...bear, flash: .22 }, 0).move, "hurt");
  assert.equal(motion.select({ ...bear, dying: true, vanish: .25 }, 0).move, "death");
  for (const extra of [
    { hp: 0 }, { revealT: .1 }, { freezeT: .1 }, { clone: true }, { isSummon: true },
    { hazard: { kind: "slam", phase: "active", remaining: 0 } },
    { hazard: claws("active", 0.16, [{ warning: 1.19 }], 0, { moveId: "ice-claw", candidate: "snow-lion-mechanics-v1" }) },
    { hazard: { ...claws("active", 0.16), attack: "frost-bell" } },
    { trialBoss: { id: "snow-ice-pillar-boss" } }, { type: "mis" }
  ]) assert.equal(motion.select({ ...bear, ...extra }, 0), null, JSON.stringify(extra));
  assert.equal(motion.frame(bear, 0), null);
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
  const a = motion.box({ bottom_y: 535 }, 259, 44);
  const b = motion.box({ bottom_y: 563 }, 259, 44);
  assert.ok(Math.abs(a.scale - 259 / 402) < 1e-12); // 259 world / 402 REF_VISIBLE_H
  assert.ok(Math.abs(a.dw / a.dh - 768 / 576) < 1e-9);
  assert.equal(a.dy + 535 * a.scale, 44);
  assert.equal(b.dy + 563 * b.scale, 44);
  assert.equal(a.dx + 384 * a.scale, 0);
});

test("staged flat manifest on disk matches the plan and pinned hashes; excluded drift/rejected-v2 frames stay out", () => {
  for (const dir of bossMotionDirectories(ROOT, "snow-mountain-lion")) assertMotionAssets(dir);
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
  assert.deepEqual(manifest.missing_states, []);
  assert.equal(manifest.excluded_frames.length, 7);
  for (const clip of Object.values(manifest.clips)) assert.equal(clip.master_sha256.length, 64);
  // Re-picked active frames (same v1 master) must carry the repick source note.
  for (const f of clips.blizzardClaws.active) assert.match(f.source || "", /blizzardClaws-repick/);
  assert.equal(clips.death.collapse.length, 5);
  assert.equal(manifest.height_world, 259);
  // Re-picked hurt frames (same master) must carry real edge margin, not just touches_edge=false.
  for (const f of clips.hurt.hurt) {
    const [x0, y0, x1, y1] = f.alpha_bbox;
    assert.ok(Math.min(x0, y0, 768 - x1, 576 - y1) >= 25, f.file);
    assert.match(f.source || "", /hurt-repick/);
  }
}

test("Canvas, HD-2D spatial and serve gates are wired to the same DEV gate", () => {
  const renderer = fs.readFileSync(path.join(ROOT, "js/renderer.js"), "utf8");
  const game = fs.readFileSync(path.join(ROOT, "js/game.js"), "utf8");
  const serve = fs.readFileSync(path.join(ROOT, "tools/serve-tilt.cjs"), "utf8");
  assert.match(renderer, /SNOW_BEAR_MOTION\?\.frame\(e,elapsed\)/);
  assert.match(game, /boss-snow-bear-motion\.js\?v=20261222-snow-bear-motion-6/);
  assert.match(game, /spatial\.sprite\(e,e\.x,e\.y,actor\.y,bearPose\.img/);
  assert.match(serve, /snowBearMotionArt/);
  assert.match(serve, /devGate\.snowBearMotion\?\.\(ref\)/);
});
