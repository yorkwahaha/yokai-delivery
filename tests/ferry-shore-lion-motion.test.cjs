const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const mode = require("../js/dev-mode.js");
const motion = require("../js/boss-ferry-lion-motion.js");

const { bossMotionDirectories } = require("./helpers/boss-motion-assets.cjs");
const ROOT = path.join(__dirname, "..");
const url = (search, origin = "http://127.0.0.1:8980") => new URL(origin + "/" + search);
const lion = { type: "boss", stageId: "spirit-ferry", bossIndex: 0, hp: 300, trialBoss: { id: "ferry-shore-lion", height: 213 } };
// Shipped soul-splash hazard is remaining-based (js/late-stage-combat.js):
// telegraph remaining starts at lane.warning (1.04/.76/.76), active=.32,
// recovery=lane.recovery ?? .54. Candidate hazards carry moveId and must
// fail closed here (no shipped-phase claim for bossMechanics moves).
const splash = (phase, remaining, lanes = [{ warning: 1.04 }], index = 0, extra = {}) =>
  ({ kind: "lateStage", attack: "soul-splash", phase, remaining, lanes, index, hit: false, ...extra });

test("ferry-lion motion is an exact loopback DEV opt-in and Boss Lab tolerates it", () => {
  assert.equal(mode.ferryLionMotion(url("?dev=1&ferryLion=1")), true);
  assert.equal(mode.ferryLionMotion(url("?dev=1&bossLab=configure&ferryLion=1")), true);
  assert.equal(mode.isUniversalBossLab(url("?dev=1&bossLab=configure&ferryLion=1")), true);
  assert.equal(mode.isUniversalBossLab(url("?dev=1&bossLab=configure&ferryLion=0")), true);
  assert.equal(mode.ferryLionMotion(url("?dev=1&bossLab=configure&ferryLion=0")), false);
  for (const loc of [
    url("?dev=1"), url("?ferryLion=1"), url("?dev=1&ferryLion=0"), url("?dev=1&ferryLion=1&ferryLion=1"),
    url("?dev=1&ferryLion=1", "http://192.168.1.5:8980"), url("?dev=0&ferryLion=1")
  ]) assert.equal(mode.ferryLionMotion(loc), false, loc.href);
});

test("selection adapts shipped soul-splash remaining phases; candidate moveId/sealed-locomotion/clone/gatekeeper/drowned-turtle mob fail closed", () => {
  assert.deepEqual(motion.select(lion, 0), { move: "idle", phase: "loop", time: 0 });
  assert.equal(motion.select({ ...lion, walking: true }, 0).move, "walk");
  // A16 slice36: sealed keeps sharp candidate locomotion only (no attack/hurt clips)
  assert.deepEqual(motion.select({ ...lion, shield: true }, 0), { move: "idle", phase: "loop", time: 0 });
  assert.equal(motion.select({ ...lion, shield: true, walking: true }, 0).move, "walk");
  assert.equal(motion.select({ ...lion, shield: true, hazard: { kind: "slam", phase: "active" } }, 0).move, "idle");
  assert.equal(motion.select({ ...lion, shield: true, freezeT: .1 }, 0), null);
  // telegraph -> windup over lane.warning (1.04 first lane, .76 later lanes), multi-lane uses current lane
  assert.deepEqual(motion.select({ ...lion, hazard: splash("telegraph", 1.04) }, 0),
    { move: "soulSplash", phase: "windup", u: 0 });
  assert.equal(motion.select({ ...lion, hazard: splash("telegraph", 0.52) }, 0).u, 0.5);
  assert.deepEqual(motion.select({ ...lion, hazard: splash("telegraph", 0.38, [{ warning: 1.04 }, { warning: 0.76 }], 1) }, 0),
    { move: "soulSplash", phase: "windup", u: 0.5 });
  // active total .32, recovery total .54 (+lane.recovery when present)
  assert.deepEqual(motion.select({ ...lion, hazard: splash("active", 0.32) }, 0),
    { move: "soulSplash", phase: "active", u: 0 });
  assert.equal(motion.select({ ...lion, hazard: splash("active", 0.16) }, 0).u, 0.5);
  assert.deepEqual(motion.select({ ...lion, hazard: splash("recovery", 0.54) }, 0),
    { move: "soulSplash", phase: "recovery", u: 0 });
  assert.equal(motion.select({ ...lion, hazard: splash("recovery", 0.675, [{ warning: 1.04, recovery: 1.35 }]) }, 0).u, 0.5);
  assert.equal(motion.select({ ...lion, flash: .22 }, 0).move, "hurt");
  assert.equal(motion.select({ ...lion, dying: true, vanish: .25 }, 0).move, "death");
  for (const extra of [
    { hp: 0 }, { revealT: .1 }, { freezeT: .1 }, { clone: true }, { isSummon: true },
    { gatekeeper: true },
    { hazard: { kind: "slam", phase: "active", remaining: 0 } },
    { hazard: splash("active", 0.16, [{ warning: 1.04 }], 0, { moveId: "river-slam", candidate: "ferry-mechanics-v1" }) },
    { hazard: { ...splash("active", 0.16), attack: "spirit-tide" } },
    { trialBoss: { id: "ferry-bell-oni" } }, { trialBoss: { id: "ferry-drowned-turtle" } },
    { type: "tank", trialBoss: null }
  ]) assert.equal(motion.select({ ...lion, ...extra }, 0), null, JSON.stringify(extra));
  assert.equal(motion.frame(lion, 0), null);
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
  const a = motion.box({ bottom_y: 532 }, 240, 44);
  const b = motion.box({ bottom_y: 519 }, 240, 44);
  assert.ok(Math.abs(a.scale - 240 / 350) < 1e-12); // 240 display / 350 REF_VISIBLE_H
  assert.ok(Math.abs(a.dw / a.dh - 768 / 576) < 1e-9);
  assert.equal(a.dy + 532 * a.scale, 44);
  assert.equal(b.dy + 519 * b.scale, 44);
  assert.equal(a.dx + 384 * a.scale, 0);
});

test("staged flat manifest on disk matches the plan and pinned hashes; excluded v1 drift frames stay out", () => {
  for (const dir of bossMotionDirectories(ROOT, "ferry-shore-lion")) assertMotionAssets(dir);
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
  assert.equal(manifest.excluded_frames.length, 5);
  for (const clip of Object.values(manifest.clips)) assert.equal(clip.master_sha256.length, 64);
  // Adopted retries / repicks must carry their source notes (same-master repicks, V2 retries).
  for (const f of clips.soulSplash.windup) assert.match(f.source || "", /soulSplash-repick/);
  for (const f of clips.soulSplash.active) assert.match(f.source || "", /soulSplash-repick/);
  for (const f of clips.idle.loop) assert.match(f.source || "", /idleV2/);
  for (const f of clips.hurt.hurt) assert.match(f.source || "", /hurtV2/);
  assert.equal(clips.death.collapse.length, 5);
  assert.equal(manifest.height_world, 240);
  // Adopted retry frames must carry real edge margin, not just touches_edge=false.
  for (const f of [...clips.idle.loop, ...clips.hurt.hurt]) {
    const [x0, y0, x1, y1] = f.alpha_bbox;
    assert.ok(Math.min(x0, y0, 768 - x1, 576 - y1) >= 25, f.file);
  }
}

test("Canvas, HD-2D spatial and serve gates are wired to the same DEV gate", () => {
  const renderer = fs.readFileSync(path.join(ROOT, "js/renderer.js"), "utf8");
  const game = fs.readFileSync(path.join(ROOT, "js/game.js"), "utf8");
  const serve = fs.readFileSync(path.join(ROOT, "tools/serve-tilt.cjs"), "utf8");
  assert.match(renderer, /FERRY_LION_MOTION\?\.frame\(e,elapsed\)/);
  assert.match(game, /boss-ferry-lion-motion\.js\?v=20261222-ferry-lion-motion-6/);
  assert.match(game, /spatial\.sprite\(e,e\.x,e\.y,actor\.y,lionPose\.img/);
  assert.match(serve, /ferryLionMotionArt/);
  assert.match(serve, /devGate\.ferryLionMotion\?\.\(ref\)/);
});
