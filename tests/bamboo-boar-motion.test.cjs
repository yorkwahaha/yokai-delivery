const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const mode = require("../js/dev-mode.js");
const motion = require("../js/boss-bamboo-boar-motion.js");

const { bossMotionDirectories } = require("./helpers/boss-motion-assets.cjs");
const ROOT = path.join(__dirname, "..");
const url = (search, origin = "http://127.0.0.1:8975") => new URL(origin + "/" + search);
const boar = { type: "boss", stageId: "bamboo-maze", bossIndex: 0, hp: 300, trialBoss: { id: "bamboo-boar", height: 206 } };
const hazard = (kind, phase, extra = {}) => ({ kind, phase, t: 0, duration: 1, ...extra });

test("bamboo-boar motion is an exact loopback DEV opt-in and Boss Lab tolerates it", () => {
  assert.equal(mode.bambooBoarMotion(url("?dev=1&bambooBoar=1")), true);
  assert.equal(mode.bambooBoarMotion(url("?dev=1&bossLab=configure&bambooBoar=1")), true);
  assert.equal(mode.isUniversalBossLab(url("?dev=1&bossLab=configure&bambooBoar=1")), true);
  assert.equal(mode.isUniversalBossLab(url("?dev=1&bossLab=configure&bambooBoar=0")), true);
  assert.equal(mode.bambooBoarMotion(url("?dev=1&bossLab=configure&bambooBoar=0")), false);
  for (const loc of [
    url("?dev=1"), url("?bambooBoar=1"), url("?dev=1&bambooBoar=0"), url("?dev=1&bambooBoar=1&bambooBoar=1"),
    url("?dev=1&bambooBoar=1", "http://192.168.1.5:8975"), url("?dev=0&bambooBoar=1")
  ]) assert.equal(mode.bambooBoarMotion(loc), false, loc.href);
});

test("M6-S4-PERF-01: s4br HD entries admit the motion gate without a motion parameter", () => {
  // 8857 LAN acceptance (loopback or private IPv4) and 8860 loopback HD,
  // including the perf and Boss Lab variants.
  for (const loc of [
    url("?dev=1&hd2d=s4br", "http://127.0.0.1:8857"),
    url("?dev=1&hd2d=s4br&perf=1", "http://127.0.0.1:8857"),
    url("?dev=1&hd2d=s4br", "http://192.168.50.107:8857"),
    url("?dev=1&hd2d=s4br&perf=1", "http://192.168.50.107:8857"),
    url("?dev=1&hd2d=s4br", "http://127.0.0.1:8860"),
    url("?dev=1&hd2d=s4br&bossLab=configure&bossMechanics=1", "http://127.0.0.1:8860"),
    url("?dev=1&hd2d=s4br&bossLab=configure&bossMechanics=1&bambooBoar=1", "http://127.0.0.1:8960"),
  ]) assert.equal(mode.bambooBoarMotion(loc), true, loc.href);
  // Exactness: wrong port, extra parameter, Canvas s4br entry, public
  // entry and non-8857 LAN all stay off.
  for (const loc of [
    url("?dev=1&hd2d=s4br", "http://127.0.0.1:8960"),
    url("?dev=1&hd2d=s4br&x=1", "http://192.168.50.107:8857"),
    url("?dev=1&hd2d=s4br", "http://8.8.8.8:8857"),
    url("?dev=1&stage=bamboo-maze&s4br=1", "http://127.0.0.1:8860"),
    url("", "http://127.0.0.1:8857"),
  ]) assert.equal(mode.bambooBoarMotion(loc), false, loc.href);
});

test("selection follows hazard phases, hurt and death; sealed-locomotion/clone/other boss fail closed", () => {
  assert.deepEqual(motion.select(boar, 0), { move: "idle", phase: "loop", time: 0 });
  assert.equal(motion.select({ ...boar, walking: true }, 0).move, "walk");
  // A16 slice36: sealed keeps sharp candidate locomotion only (no attack/hurt clips)
  assert.deepEqual(motion.select({ ...boar, shield: true }, 0), { move: "idle", phase: "loop", time: 0 });
  assert.equal(motion.select({ ...boar, shield: true, walking: true }, 0).move, "walk");
  assert.equal(motion.select({ ...boar, shield: true, hazard: { kind: "slam", phase: "active" } }, 0).move, "idle");
  assert.equal(motion.select({ ...boar, shield: true, freezeT: .1 }, 0), null);
  assert.deepEqual(motion.select({ ...boar, hazard: hazard("bambooCut", "telegraph") }, 0),
    { move: "bambooCut", phase: "windup", u: 0 });
  assert.equal(motion.select({ ...boar, hazard: hazard("bambooCut", "active") }, 0).move, "bambooCut");
  assert.equal(motion.select({ ...boar, hazard: hazard("bambooShoots", "active") }, 0).move, "bambooShoots");
  assert.deepEqual(motion.select({ ...boar, hazard: hazard("bambooShoots", "recovery") }, 0),
    { move: "bambooShoots", phase: "recovery", u: 0 });
  // Shipped BAMBOO_COMBAT hazards are remaining-based with no t/duration
  // (js/bamboo-combat.js applyLock/step): telegraph warningDuration,
  // active cut .28 / shoots .22, recovery .72 (boarCut .32, c3a shoots 1.20).
  const shipped = (kind, phase, remaining, extra = {}) => ({ kind, phase, remaining, ...extra });
  assert.deepEqual(motion.select({ ...boar, hazard: shipped("bambooCut", "telegraph", 1.05) }, 0),
    { move: "bambooCut", phase: "windup", u: 0 });
  assert.equal(motion.select({ ...boar, hazard: shipped("bambooCut", "telegraph", 0.525) }, 0).u, 0.5);
  assert.equal(motion.select({ ...boar, hazard: shipped("bambooCut", "active", 0.14) }, 0).u, 0.5);
  assert.equal(motion.select({ ...boar, hazard: shipped("bambooCut", "recovery", 0.36) }, 0).u, 0.5);
  assert.equal(motion.select({ ...boar, hazard: shipped("bambooCut", "recovery", 0.16, { boarCut: true }) }, 0).u, 0.5);
  assert.deepEqual(motion.select({ ...boar, hazard: shipped("bambooShoots", "telegraph", 0.34) }, 0),
    { move: "bambooShoots", phase: "windup", u: 0 });
  assert.equal(motion.select({ ...boar, hazard: shipped("bambooShoots", "active", 0.11) }, 0).u, 0.5);
  assert.equal(motion.select({ ...boar, hazard: shipped("bambooShoots", "telegraph", 0.25, { warningDuration: 0.5 }) }, 0).u, 0.5);
  assert.equal(motion.select({ ...boar, hazard: shipped("bambooShoots", "recovery", 0.6, { c3a: true }) }, 0).u, 0.5);
  assert.equal(motion.select({ ...boar, hazard: shipped("bambooCut", "gap", 0.2) }, 0), null);
  assert.equal(motion.select({ ...boar, flash: .22 }, 0).move, "hurt");
  assert.equal(motion.select({ ...boar, dying: true, vanish: .25 }, 0).move, "death");
  for (const extra of [
    { hp: 0 }, { revealT: .1 }, { freezeT: .1 }, { clone: true }, { isSummon: true },
    { hazard: hazard("slam", "active") }, { trialBoss: { id: "tide-crab" } }, { type: "mis" }
  ]) assert.equal(motion.select({ ...boar, ...extra }, 0), null, JSON.stringify(extra));
  assert.equal(motion.frame(boar, 0), null);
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
  const a = motion.box({ bottom_y: 529 }, 206, 44);
  const b = motion.box({ bottom_y: 530 }, 206, 44);
  assert.ok(Math.abs(a.dw / a.dh - 768 / 576) < 1e-9);
  assert.equal(a.scale, b.scale);
  assert.equal(a.dy + 529 * a.scale, 44);
  assert.equal(b.dy + 530 * b.scale, 44);
  assert.equal(a.dx + 384 * a.scale, 0);
});

test("staged flat manifest on disk matches the plan and pinned hashes; bambooCut v3 active included; unused neutral/recovery excluded by plan", () => {
  for (const dir of bossMotionDirectories(ROOT, "bamboo-boar")) assertMotionAssets(dir);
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
  assert.equal(planned, 34); // 37 staged minus 2 neutral (idle covers) minus 1 hurt recovery
  assert.deepEqual(manifest.missing_states, []);
  assert.deepEqual(manifest.excluded_frames, []);
  assert.equal(manifest.clips.bambooCut.master_sha256.length, 64);
  assert.equal(clips.bambooCut.active.length, 4);
}

test("Canvas, HD-2D spatial and serve gates are wired to the same DEV gate", () => {
  const renderer = fs.readFileSync(path.join(ROOT, "js/renderer.js"), "utf8");
  const game = fs.readFileSync(path.join(ROOT, "js/game.js"), "utf8");
  const serve = fs.readFileSync(path.join(ROOT, "tools/serve-tilt.cjs"), "utf8");
  assert.match(renderer, /BAMBOO_BOAR_MOTION\?\.frame\(e,elapsed\)/);
  assert.match(game, /boss-bamboo-boar-motion\.js\?v=20261222-bamboo-boar-motion-6/);
  assert.match(game, /spatial\.sprite\(e,e\.x[^,]*,e\.y,actor\.y,boarPose\.img/);
  assert.match(serve, /bambooBoarMotionArt/);
  assert.match(serve, /devGate\.bambooBoarMotion\?\.\(ref\)/);
});
