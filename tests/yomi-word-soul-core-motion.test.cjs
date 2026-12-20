const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const mode = require("../js/dev-mode.js");
const motion = require("../js/boss-yomi-word-soul-core-motion.js");

const { bossMotionDirectories } = require("./helpers/boss-motion-assets.cjs");
const ROOT = path.join(__dirname, "..");
const url = (search, origin = "http://127.0.0.1:8982") => new URL(origin + "/" + search);
const lord = { type: "boss", stageId: "yomi", bossIndex: 3, final: true, hp: 300, trialBoss: { id: "yomi-word-soul-core", height: 276 } };
// Shipped S8 final eclipse hazard is remaining-based (js/late-stage-combat.js):
// telegraph remaining starts at lane.warning (1.34 primary ring, .98 second
// half-HP ring), active=.32, recovery=lane.recovery ?? .54, lanes carry
// art:"eclipse". The half-HP fault-line followup lane (art:"fault-line"),
// terrain-fallback lanes and candidate hazards (moveId) must fail closed
// here (no shipped-phase claim for bossMechanics moves).
const ECLIPSE_LANE = { art: "eclipse", warning: 1.34, rx: 154, ry: 154, inner: 71, round: true };
const eclipse = (phase, remaining, lanes = [ECLIPSE_LANE], index = 0, extra = {}) =>
  ({ kind: "lateStage", attack: "eclipse", phase, remaining, lanes, index, hit: false, ...extra });

test("yomi-final-lord motion is an exact loopback DEV opt-in and Boss Lab tolerates it", () => {
  assert.equal(mode.yomiFinalLordMotion(url("?dev=1&yomiFinalLord=1")), true);
  assert.equal(mode.yomiFinalLordMotion(url("?dev=1&bossLab=configure&yomiFinalLord=1")), true);
  assert.equal(mode.isUniversalBossLab(url("?dev=1&bossLab=configure&yomiFinalLord=1")), true);
  assert.equal(mode.isUniversalBossLab(url("?dev=1&bossLab=configure&yomiFinalLord=0")), true);
  assert.equal(mode.yomiFinalLordMotion(url("?dev=1&bossLab=configure&yomiFinalLord=0")), false);
  for (const loc of [
    url("?dev=1"), url("?yomiFinalLord=1"), url("?dev=1&yomiFinalLord=0"), url("?dev=1&yomiFinalLord=1&yomiFinalLord=1"),
    url("?dev=1&yomiFinalLord=1", "http://192.168.1.5:8982"), url("?dev=0&yomiFinalLord=1")
  ]) assert.equal(mode.yomiFinalLordMotion(loc), false, loc.href);
});

test("selection adapts shipped eclipse remaining phases; candidate moveId/fault-fallback/sealed-locomotion/clone fail closed", () => {
  assert.deepEqual(motion.select(lord, 0), { move: "idle", phase: "loop", time: 0 });
  assert.equal(motion.select({ ...lord, walking: true }, 0).move, "walk");
  // A16 slice36: sealed keeps sharp candidate locomotion only (no attack/hurt clips)
  assert.deepEqual(motion.select({ ...lord, shield: true }, 0), { move: "idle", phase: "loop", time: 0 });
  assert.equal(motion.select({ ...lord, shield: true, walking: true }, 0).move, "walk");
  assert.equal(motion.select({ ...lord, shield: true, hazard: { kind: "slam", phase: "active" } }, 0).move, "idle");
  assert.equal(motion.select({ ...lord, shield: true, freezeT: .1 }, 0), null);
  // telegraph -> windup over lane.warning (1.34 primary, .98 second ring)
  assert.deepEqual(motion.select({ ...lord, hazard: eclipse("telegraph", 1.34) }, 0),
    { move: "eclipse", phase: "windup", u: 0 });
  assert.equal(motion.select({ ...lord, hazard: eclipse("telegraph", 0.67) }, 0).u, 0.5);
  assert.equal(motion.select({ ...lord, hazard: eclipse("telegraph", 0.49, [{ ...ECLIPSE_LANE, warning: 0.98, rx: 134, inner: 54 }], 1, {}) }, 0).u, 0.5);
  // active total .32, recovery total .54 (+lane.recovery when present, e.g. 1.35 closing-moon candidate lanes keep their finishers fail-closed via moveId/art)
  assert.deepEqual(motion.select({ ...lord, hazard: eclipse("active", 0.32) }, 0),
    { move: "eclipse", phase: "active", u: 0 });
  assert.equal(motion.select({ ...lord, hazard: eclipse("active", 0.16) }, 0).u, 0.5);
  assert.deepEqual(motion.select({ ...lord, hazard: eclipse("recovery", 0.54) }, 0),
    { move: "eclipse", phase: "recovery", u: 0 });
  assert.equal(motion.select({ ...lord, hazard: eclipse("recovery", 0.675, [{ ...ECLIPSE_LANE, recovery: 1.35 }]) }, 0).u, 0.5);
  assert.equal(motion.select({ ...lord, flash: .22 }, 0).move, "hurt");
  assert.equal(motion.select({ ...lord, dying: true, vanish: .25 }, 0).move, "death");
  for (const extra of [
    { hp: 0 }, { revealT: .1 }, { freezeT: .1 }, { clone: true }, { isSummon: true },
    { gatekeeper: true },
    { hazard: { kind: "slam", phase: "active", remaining: 0 } },
    { hazard: eclipse("active", 0.16, [ECLIPSE_LANE], 0, { moveId: "blood-moon", candidate: "yomi-mechanics-v1" }) },
    { hazard: eclipse("active", 0.16, [{ art: "fault-line", warning: 1.06, rx: 215, ry: 36 }]) },
    { hazard: eclipse("active", 0.16, [{ art: "cinder-burst", warning: 1.12, rx: 64, ry: 64, round: true }]) },
    { hazard: eclipse("active", 0.16, [{ warning: 1.34, rx: 154, ry: 154, inner: 71 }]) },
    { hazard: { ...eclipse("active", 0.16), attack: "cinder-burst" } },
    { trialBoss: { id: "yomi-grave-samurai" } }, { trialBoss: { id: "yomi-grave-serpent" } },
    { type: "tank", trialBoss: null }
  ]) assert.equal(motion.select({ ...lord, ...extra }, 0), null, JSON.stringify(extra));
  assert.equal(motion.frame(lord, 0), null);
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
  const a = motion.box({ bottom_y: 538 }, 276, 44);
  const b = motion.box({ bottom_y: 552 }, 276, 44);
  assert.ok(Math.abs(a.scale - 276 / motion.REF_VISIBLE_H) < 1e-12); // 276 display / REF_VISIBLE_H
  assert.ok(Math.abs(a.dw / a.dh - 768 / 576) < 1e-9);
  assert.equal(a.dy + 538 * a.scale, 44);
  assert.equal(b.dy + 552 * b.scale, 44);
  assert.equal(a.dx + 384 * a.scale, 0);
});

test("staged flat manifest on disk matches the plan and pinned hashes", () => {
  for (const dir of bossMotionDirectories(ROOT, "yomi-word-soul-core")) assertMotionAssets(dir);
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
  assert.equal(planned, 33); // 25 original + V3-I slice10 basicSwipe 8
  assert.deepEqual(manifest.missing_states, []);
  for (const clip of Object.values(manifest.clips)) assert.equal(clip.master_sha256.length, 64);
  assert.equal(clips.death.collapse.length, 5);
  assert.equal(manifest.height_world, 276);
}

test("Canvas, HD-2D spatial and serve gates are wired to the same DEV gate", () => {
  const renderer = fs.readFileSync(path.join(ROOT, "js/renderer.js"), "utf8");
  const game = fs.readFileSync(path.join(ROOT, "js/game.js"), "utf8");
  const serve = fs.readFileSync(path.join(ROOT, "tools/serve-tilt.cjs"), "utf8");
  assert.match(renderer, /YOMI_WORD_SOUL_CORE_MOTION\?\.frame\(e,elapsed\)/);
  assert.match(game, /boss-yomi-word-soul-core-motion\.js\?v=20261215-yomi-word-soul-core-motion-5/);
  assert.match(game, /spatial\.sprite\(e,e\.x,e\.y,actor\.y,lordPose\.img/);
  assert.match(serve, /yomiFinalLordMotionArt/);
  assert.match(serve, /devGate\.yomiFinalLordMotion\?\.\(ref\)/);
});
