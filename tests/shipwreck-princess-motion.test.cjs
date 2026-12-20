const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const mode = require("../js/dev-mode.js");
const motion = require("../js/boss-shipwreck-princess-motion.js");

const { bossMotionDirectories } = require("./helpers/boss-motion-assets.cjs");
const ROOT = path.join(__dirname, "..");
const url = (search, origin = "http://127.0.0.1:8974") => new URL(origin + "/" + search);
const princess = { type: "boss", stageId: "rain-port", bossIndex: 1, hp: 300, trialBoss: { id: "shipwreck-princess", height: 232 } };
const hazard = (kind, phase, extra = {}) => ({ kind, phase, t: 0, duration: 1, ...extra });

test("shipwreck-princess motion is an exact loopback DEV opt-in and Boss Lab tolerates it", () => {
  assert.equal(mode.shipwreckPrincessMotion(url("?dev=1&shipwreckPrincess=1")), true);
  assert.equal(mode.shipwreckPrincessMotion(url("?dev=1&bossLab=configure&shipwreckPrincess=1")), true);
  assert.equal(mode.isUniversalBossLab(url("?dev=1&bossLab=configure&shipwreckPrincess=1")), true);
  assert.equal(mode.isUniversalBossLab(url("?dev=1&bossLab=configure&shipwreckPrincess=0")), true);
  assert.equal(mode.shipwreckPrincessMotion(url("?dev=1&bossLab=configure&shipwreckPrincess=0")), false);
  for (const loc of [
    url("?dev=1"), url("?shipwreckPrincess=1"), url("?dev=1&shipwreckPrincess=0"), url("?dev=1&shipwreckPrincess=1&shipwreckPrincess=1"),
    url("?dev=1&shipwreckPrincess=1", "http://192.168.1.5:8974"), url("?dev=0&shipwreckPrincess=1")
  ]) assert.equal(mode.shipwreckPrincessMotion(loc), false, loc.href);
});

test("selection follows hazard phases, double-sweep reverse, hurt and death; sealed-locomotion/clone/crab fail closed", () => {
  assert.deepEqual(motion.select(princess, 0), { move: "idle", phase: "loop", time: 0 });
  assert.equal(motion.select({ ...princess, walking: true }, 0).move, "walk");
  // A16 slice36: sealed keeps sharp candidate locomotion only (no attack/hurt clips)
  assert.deepEqual(motion.select({ ...princess, shield: true }, 0), { move: "idle", phase: "loop", time: 0 });
  assert.equal(motion.select({ ...princess, shield: true, walking: true }, 0).move, "walk");
  assert.equal(motion.select({ ...princess, shield: true, hazard: { kind: "slam", phase: "active" } }, 0).move, "idle");
  assert.equal(motion.select({ ...princess, shield: true, freezeT: .1 }, 0), null);
  assert.deepEqual(motion.select({ ...princess, hazard: hazard("tidalFan", "telegraph", { sweepPass: 1 }) }, 0),
    { move: "tidalFan", phase: "windup", u: 0 });
  assert.equal(motion.select({ ...princess, hazard: hazard("tidalFan", "telegraph", { sweepPass: 2, sweepReverse: true, duration: .25 }) }, 0).move, "tidalFan-reverse");
  assert.equal(motion.select({ ...princess, hazard: hazard("tide", "active") }, 0).move, "tide");
  assert.equal(motion.select({ ...princess, hazard: hazard("rainVortex", "telegraph") }, 0).move, "rainVortex");
  assert.equal(motion.select({ ...princess, flash: .22 }, 0).move, "hurt");
  assert.equal(motion.select({ ...princess, dying: true, vanish: .25 }, 0).move, "death");
  for (const extra of [
    { hp: 0 }, { revealT: .1 }, { freezeT: .1 }, { clone: true }, { isSummon: true },
    { hazard: hazard("slam", "active") }, { trialBoss: { id: "tide-crab" } }, { type: "mis" }
  ]) assert.equal(motion.select({ ...princess, ...extra }, 0), null, JSON.stringify(extra));
  assert.equal(motion.frame(princess, 0), null);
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
  const a = motion.box({ bottom_y: 530 }, 232, 44);
  const b = motion.box({ bottom_y: 552 }, 232, 44);
  assert.ok(Math.abs(a.dw / a.dh - 768 / 576) < 1e-9);
  assert.equal(a.scale, b.scale);
  assert.equal(a.dy + 530 * a.scale, 44);
  assert.equal(b.dy + 552 * b.scale, 44);
  assert.equal(a.dx + 384 * a.scale, 0);
});

test("staged flat manifest on disk matches the plan and pinned hashes; unused neutral/recovery frames excluded by plan", () => {
  for (const dir of bossMotionDirectories(ROOT, "shipwreck-princess")) assertMotionAssets(dir);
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
  assert.equal(planned, 51); // 56 staged minus 4 neutral (idle covers) minus 1 hurt recovery
  assert.deepEqual(manifest.missing_states, []);
}

test("Canvas, HD-2D spatial and serve gates are wired to the same DEV gate", () => {
  const renderer = fs.readFileSync(path.join(ROOT, "js/renderer.js"), "utf8");
  const game = fs.readFileSync(path.join(ROOT, "js/game.js"), "utf8");
  const serve = fs.readFileSync(path.join(ROOT, "tools/serve-tilt.cjs"), "utf8");
  assert.match(renderer, /SHIPWRECK_PRINCESS_MOTION\?\.frame\(e,elapsed\)/);
  assert.match(game, /boss-shipwreck-princess-motion\.js\?v=20261215-shipwreck-princess-motion-5/);
  assert.match(game, /spatial\.sprite\(e,e\.x,e\.y,actor\.y,princessPose\.img/);
  assert.match(serve, /shipwreckPrincessMotionArt/);
  assert.match(serve, /devGate\.shipwreckPrincessMotion\?\.\(ref\)/);
});
