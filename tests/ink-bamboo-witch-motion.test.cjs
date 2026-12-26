const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const mode = require("../js/dev-mode.js");
const motion = require("../js/boss-ink-bamboo-witch-motion.js");

const { bossMotionDirectories } = require("./helpers/boss-motion-assets.cjs");
const ROOT = path.join(__dirname, "..");
const url = (search, origin = "http://127.0.0.1:8976") => new URL(origin + "/" + search);
const witch = { type: "boss", stageId: "bamboo-maze", bossIndex: 1, hp: 300, trialBoss: { id: "ink-bamboo-witch", height: 220 } };
const hazard = (kind, phase, extra = {}) => ({ kind, phase, t: 0, duration: 1, ...extra });

test("ink-bamboo-witch motion is an exact loopback DEV opt-in and Boss Lab tolerates it", () => {
  assert.equal(mode.inkBambooWitchMotion(url("?dev=1&inkBambooWitch=1")), true);
  assert.equal(mode.inkBambooWitchMotion(url("?dev=1&bossLab=configure&inkBambooWitch=1")), true);
  assert.equal(mode.isUniversalBossLab(url("?dev=1&bossLab=configure&inkBambooWitch=1")), true);
  assert.equal(mode.isUniversalBossLab(url("?dev=1&bossLab=configure&inkBambooWitch=0")), true);
  assert.equal(mode.inkBambooWitchMotion(url("?dev=1&bossLab=configure&inkBambooWitch=0")), false);
  for (const loc of [
    url("?dev=1"), url("?inkBambooWitch=1"), url("?dev=1&inkBambooWitch=0"), url("?dev=1&inkBambooWitch=1&inkBambooWitch=1"),
    url("?dev=1&inkBambooWitch=1", "http://192.168.1.5:8976"), url("?dev=0&inkBambooWitch=1")
  ]) assert.equal(mode.inkBambooWitchMotion(loc), false, loc.href);
});

test("M6-S4-PERF-01: s4br HD entries admit the motion gate without a motion parameter", () => {
  for (const loc of [
    url("?dev=1&hd2d=s4br", "http://127.0.0.1:8857"),
    url("?dev=1&hd2d=s4br&perf=1", "http://127.0.0.1:8857"),
    url("?dev=1&hd2d=s4br", "http://192.168.50.107:8857"),
    url("?dev=1&hd2d=s4br&perf=1", "http://192.168.50.107:8857"),
    url("?dev=1&hd2d=s4br", "http://127.0.0.1:8860"),
    url("?dev=1&hd2d=s4br&bossLab=configure&bossMechanics=1", "http://127.0.0.1:8860"),
    url("?dev=1&hd2d=s4br&bossLab=configure&bossMechanics=1&inkBambooWitch=1", "http://127.0.0.1:8960"),
  ]) assert.equal(mode.inkBambooWitchMotion(loc), true, loc.href);
  for (const loc of [
    url("?dev=1&hd2d=s4br", "http://127.0.0.1:8960"),
    url("?dev=1&hd2d=s4br&x=1", "http://192.168.50.107:8857"),
    url("?dev=1&hd2d=s4br", "http://8.8.8.8:8857"),
    url("?dev=1&stage=bamboo-maze&s4br=1", "http://127.0.0.1:8860"),
    url("", "http://127.0.0.1:8857"),
  ]) assert.equal(mode.inkBambooWitchMotion(loc), false, loc.href);
});

test("selection follows hazard phases, hurt and death; sealed-locomotion/clone/other boss fail closed", () => {
  assert.deepEqual(motion.select(witch, 0), { move: "idle", phase: "loop", time: 0 });
  assert.equal(motion.select({ ...witch, walking: true }, 0).move, "walk");
  // A16 slice36: sealed keeps sharp candidate locomotion only (no attack/hurt clips)
  assert.deepEqual(motion.select({ ...witch, shield: true }, 0), { move: "idle", phase: "loop", time: 0 });
  assert.equal(motion.select({ ...witch, shield: true, walking: true }, 0).move, "walk");
  assert.equal(motion.select({ ...witch, shield: true, hazard: { kind: "slam", phase: "active" } }, 0).move, "idle");
  assert.equal(motion.select({ ...witch, shield: true, freezeT: .1 }, 0), null);
  assert.deepEqual(motion.select({ ...witch, hazard: hazard("bambooCut", "telegraph") }, 0),
    { move: "bambooCut", phase: "windup", u: 0 });
  assert.equal(motion.select({ ...witch, hazard: hazard("bambooCut", "active") }, 0).move, "bambooCut");
  assert.equal(motion.select({ ...witch, hazard: hazard("bambooShoots", "active") }, 0).move, "bambooShoots");
  assert.deepEqual(motion.select({ ...witch, hazard: hazard("bambooShoots", "recovery") }, 0),
    { move: "bambooShoots", phase: "recovery", u: 0 });
  // Shipped BAMBOO_COMBAT hazards are remaining-based with no t/duration
  // (js/bamboo-combat.js timings); slice16 HD probe showed the old
  // duration requirement returned null for every official cast.
  const shipped = (kind, phase, remaining, extra = {}) => ({ kind, phase, remaining, ...extra });
  assert.deepEqual(motion.select({ ...witch, hazard: shipped("bambooCut", "telegraph", 1.05) }, 0),
    { move: "bambooCut", phase: "windup", u: 0 });
  assert.equal(motion.select({ ...witch, hazard: shipped("bambooCut", "telegraph", 0.525) }, 0).u, 0.5);
  assert.equal(motion.select({ ...witch, hazard: shipped("bambooCut", "active", 0.14) }, 0).u, 0.5);
  assert.equal(motion.select({ ...witch, hazard: shipped("bambooCut", "recovery", 0.36) }, 0).u, 0.5);
  assert.deepEqual(motion.select({ ...witch, hazard: shipped("bambooShoots", "telegraph", 0.34) }, 0),
    { move: "bambooShoots", phase: "windup", u: 0 });
  assert.equal(motion.select({ ...witch, hazard: shipped("bambooShoots", "active", 0.11) }, 0).u, 0.5);
  assert.equal(motion.select({ ...witch, hazard: shipped("bambooShoots", "telegraph", 0.25, { warningDuration: 0.5 }) }, 0).u, 0.5);
  assert.equal(motion.select({ ...witch, hazard: shipped("bambooShoots", "recovery", 0.6, { c3a: true }) }, 0).u, 0.5);
  assert.equal(motion.select({ ...witch, hazard: shipped("bambooCut", "gap", 0.2) }, 0), null);
  assert.equal(motion.select({ ...witch, flash: .22 }, 0).move, "hurt");
  assert.equal(motion.select({ ...witch, dying: true, vanish: .25 }, 0).move, "death");
  for (const extra of [
    { hp: 0 }, { revealT: .1 }, { freezeT: .1 }, { clone: true }, { isSummon: true },
    { hazard: hazard("slam", "active") }, { trialBoss: { id: "bamboo-boar" } }, { type: "mis" }
  ]) assert.equal(motion.select({ ...witch, ...extra }, 0), null, JSON.stringify(extra));
  assert.equal(motion.frame(witch, 0), null);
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
  const a = motion.box({ bottom_y: 535 }, 220, 44);
  const b = motion.box({ bottom_y: 536 }, 220, 44);
  assert.ok(Math.abs(a.dw / a.dh - 768 / 576) < 1e-9);
  assert.equal(a.scale, b.scale);
  assert.equal(a.dy + 535 * a.scale, 44);
  assert.equal(b.dy + 536 * b.scale, 44);
  assert.equal(a.dx + 384 * a.scale, 0);
});

test("staged flat manifest on disk matches the plan and pinned hashes; neutral/hurt-recovery excluded by plan", () => {
  for (const dir of bossMotionDirectories(ROOT, "ink-bamboo-witch")) assertMotionAssets(dir);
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
  assert.equal(planned, 42); // 45 staged (incl. V3-I slice10 basicSlash 8) minus 2 neutral (idle covers) minus 1 hurt recovery
  assert.deepEqual(manifest.missing_states, []);
  assert.equal(manifest.excluded_frames.length, 3);
  assert.equal(manifest.clips.bambooCut.master_sha256.length, 64);
  assert.equal(manifest.clips.bambooShoots.master_sha256.length, 64);
  assert.equal(clips.bambooCut.active.length, 4);
  assert.equal(clips.bambooShoots.active.length, 3);
  assert.equal(manifest.height_world, 220);
}

test("Canvas, HD-2D spatial and serve gates are wired to the same DEV gate", () => {
  const renderer = fs.readFileSync(path.join(ROOT, "js/renderer.js"), "utf8");
  const game = fs.readFileSync(path.join(ROOT, "js/game.js"), "utf8");
  const serve = fs.readFileSync(path.join(ROOT, "tools/serve-tilt.cjs"), "utf8");
  assert.match(renderer, /INK_BAMBOO_WITCH_MOTION\?\.frame\(e,elapsed\)/);
  assert.match(game, /boss-ink-bamboo-witch-motion\.js\?v=20261222-ink-bamboo-witch-motion-6/);
  assert.match(game, /spatial\.sprite\(e,e\.x[^,]*,e\.y,actor\.y,witchPose\.img/);
  assert.match(serve, /inkBambooWitchMotionArt/);
  assert.match(serve, /devGate\.inkBambooWitchMotion\?\.\(ref\)/);
});
