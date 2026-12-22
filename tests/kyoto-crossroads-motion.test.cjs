const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const mode = require("../js/dev-mode.js");
const motion = require("../js/boss-kyoto-crossroads-motion.js");

const { bossMotionDirectories } = require("./helpers/boss-motion-assets.cjs");
const ROOT = path.join(__dirname, "..");
const url = (search, origin = "http://127.0.0.1:8977") => new URL(origin + "/" + search);
const spider = { type: "boss", stageId: "hyakki-kyoto", bossIndex: 2, hp: 300, trialBoss: { id: "kyoto-crossroads-boss", height: 219 } };
// Shipped kyotoCrossing hazard is remaining-based (js/kyoto-procession.js):
// telegraph remaining starts at lane.warning, active=.32, recovery=.50.
const crossing = (phase, remaining, lanes = [{ warning: 1.12 }], index = 0) =>
  ({ kind: "kyotoCrossing", phase, remaining, lanes, index, hit: false });

test("kyoto-crossroads motion is an exact loopback DEV opt-in and Boss Lab tolerates it", () => {
  assert.equal(mode.kyotoCrossroadsMotion(url("?dev=1&kyotoCrossroads=1")), true);
  assert.equal(mode.kyotoCrossroadsMotion(url("?dev=1&bossLab=configure&kyotoCrossroads=1")), true);
  assert.equal(mode.isUniversalBossLab(url("?dev=1&bossLab=configure&kyotoCrossroads=1")), true);
  assert.equal(mode.isUniversalBossLab(url("?dev=1&bossLab=configure&kyotoCrossroads=0")), true);
  assert.equal(mode.kyotoCrossroadsMotion(url("?dev=1&bossLab=configure&kyotoCrossroads=0")), false);
  for (const loc of [
    url("?dev=1"), url("?kyotoCrossroads=1"), url("?dev=1&kyotoCrossroads=0"), url("?dev=1&kyotoCrossroads=1&kyotoCrossroads=1"),
    url("?dev=1&kyotoCrossroads=1", "http://192.168.1.5:8977"), url("?dev=0&kyotoCrossroads=1")
  ]) assert.equal(mode.kyotoCrossroadsMotion(loc), false, loc.href);
});

test("selection adapts kyotoCrossing remaining phases; sealed-locomotion/clone/other boss fail closed", () => {
  assert.deepEqual(motion.select(spider, 0), { move: "idle", phase: "loop", time: 0 });
  assert.equal(motion.select({ ...spider, walking: true }, 0).move, "walk");
  // A16 slice36: sealed keeps sharp candidate locomotion only (no attack/hurt clips)
  assert.deepEqual(motion.select({ ...spider, shield: true }, 0), { move: "idle", phase: "loop", time: 0 });
  assert.equal(motion.select({ ...spider, shield: true, walking: true }, 0).move, "walk");
  assert.equal(motion.select({ ...spider, shield: true, hazard: { kind: "slam", phase: "active" } }, 0).move, "idle");
  assert.equal(motion.select({ ...spider, shield: true, freezeT: .1 }, 0), null);
  // telegraph -> windup over lane.warning (1.12s gatekeeper), multi-lane uses current lane
  assert.deepEqual(motion.select({ ...spider, hazard: crossing("telegraph", 1.12) }, 0),
    { move: "crossing", phase: "windup", u: 0 });
  assert.equal(motion.select({ ...spider, hazard: crossing("telegraph", 0.56) }, 0).u, 0.5);
  assert.deepEqual(motion.select({ ...spider, hazard: crossing("telegraph", 0.43, [{ warning: 1.12 }, { warning: 0.86 }], 1) }, 0),
    { move: "crossing", phase: "windup", u: 0.5 });
  // active total .32, recovery total .50 (+lane.extraRecovery)
  assert.deepEqual(motion.select({ ...spider, hazard: crossing("active", 0.32) }, 0),
    { move: "crossing", phase: "active", u: 0 });
  assert.equal(motion.select({ ...spider, hazard: crossing("active", 0.16) }, 0).u, 0.5);
  assert.deepEqual(motion.select({ ...spider, hazard: crossing("recovery", 0.5) }, 0),
    { move: "crossing", phase: "recovery", u: 0 });
  assert.equal(motion.select({ ...spider, hazard: crossing("recovery", 0.375, [{ warning: 1.12, extraRecovery: 0.25 }]) }, 0).u, 0.5);
  assert.equal(motion.select({ ...spider, flash: .22 }, 0).move, "hurt");
  assert.equal(motion.select({ ...spider, dying: true, vanish: .25 }, 0).move, "death");
  for (const extra of [
    { hp: 0 }, { revealT: .1 }, { freezeT: .1 }, { clone: true }, { isSummon: true },
    { hazard: { kind: "slam", phase: "active", remaining: 0 } }, { trialBoss: { id: "kyoto-brocade-puppeteer" } }, { type: "mis" }
  ]) assert.equal(motion.select({ ...spider, ...extra }, 0), null, JSON.stringify(extra));
  assert.equal(motion.frame(spider, 0), null);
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
  const a = motion.box({ bottom_y: 530 }, 219, 44);
  const b = motion.box({ bottom_y: 531 }, 219, 44);
  assert.equal(a.scale, 0.5); // 219 world / 438 REF_VISIBLE_H
  assert.ok(Math.abs(a.dw / a.dh - 768 / 576) < 1e-9);
  assert.equal(a.dy + 530 * a.scale, 44);
  assert.equal(b.dy + 531 * b.scale, 44);
  assert.equal(a.dx + 384 * a.scale, 0);
});

test("staged flat manifest on disk matches the plan and pinned hashes; excluded drift/edge frames stay out", () => {
  for (const dir of bossMotionDirectories(ROOT, "kyoto-crossroads-boss")) assertMotionAssets(dir);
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
  assert.equal(planned, 22);
  assert.deepEqual(manifest.missing_states, []);
  assert.equal(manifest.excluded_frames.length, 7);
  for (const clip of Object.values(manifest.clips)) assert.equal(clip.master_sha256.length, 64);
  assert.deepEqual(clips.crossing.active.map(f => f.seq), [0, 2]); // active01 top-down drift excluded
  assert.equal(clips.death.collapse.length, 3); // collapse03/04 touching excluded
  assert.equal(manifest.height_world, 219);
  // Re-picked hurt frames (same master) must carry real edge margin, not just touches_edge=false.
  for (const f of clips.hurt.hurt) {
    const [x0, y0, x1, y1] = f.alpha_bbox;
    assert.ok(Math.min(x0, y0, 768 - x1, 576 - y1) >= 25, f.file);
    assert.match(f.source, /hurt-repick/);
  }
}

test("Canvas, HD-2D spatial and serve gates are wired to the same DEV gate", () => {
  const renderer = fs.readFileSync(path.join(ROOT, "js/renderer.js"), "utf8");
  const game = fs.readFileSync(path.join(ROOT, "js/game.js"), "utf8");
  const serve = fs.readFileSync(path.join(ROOT, "tools/serve-tilt.cjs"), "utf8");
  assert.match(renderer, /KYOTO_CROSSROADS_MOTION\?\.frame\(e,elapsed\)/);
  assert.match(game, /boss-kyoto-crossroads-motion\.js\?v=20261222-kyoto-crossroads-motion-5/);
  assert.match(game, /spatial\.sprite\(e,e\.x,e\.y,actor\.y,spiderPose\.img/);
  assert.match(serve, /kyotoCrossroadsMotionArt/);
  assert.match(serve, /devGate\.kyotoCrossroadsMotion\?\.\(ref\)/);
});
