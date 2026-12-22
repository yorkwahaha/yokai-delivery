const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const mode = require("../js/dev-mode.js");
const motion = require("../js/boss-tide-crab-motion.js");

const ROOT = path.join(__dirname, "..");
const formalDir = path.join(ROOT, "assets/img/stages/rain-port/bosses/tide-crab");
const devRoot = path.join(ROOT, "art/dev-runtime");
const devDir = path.join(devRoot, "img/enemies/tide-crab");
const readManifest = dir => JSON.parse(fs.readFileSync(path.join(dir, "motion-manifest.json"), "utf8"));
const url = (search, origin = "http://127.0.0.1:8973") => new URL(origin + "/" + search);
const crab = { type: "boss", stageId: "rain-port", bossIndex: 0, hp: 300, trialBoss: { id: "tide-crab", height: 208 } };
const hazard = (kind, phase, extra = {}) => ({ kind, phase, t: 0, duration: 1, ...extra });

test("tide-crab motion is an exact loopback DEV opt-in and Boss Lab tolerates it", () => {
  assert.equal(mode.tideCrabMotion(url("?dev=1&tideCrab=1")), true);
  assert.equal(mode.tideCrabMotion(url("?dev=1&bossLab=configure&tideCrab=1")), true);
  assert.equal(mode.isUniversalBossLab(url("?dev=1&bossLab=configure&tideCrab=1")), true);
  assert.equal(mode.isUniversalBossLab(url("?dev=1&bossLab=configure&tideCrab=0")), true); // tolerated as off, like batchB/C
  assert.equal(mode.tideCrabMotion(url("?dev=1&bossLab=configure&tideCrab=0")), false);
  for (const loc of [
    url("?dev=1"), url("?tideCrab=1"), url("?dev=1&tideCrab=0"), url("?dev=1&tideCrab=1&tideCrab=1"),
    url("?dev=1&tideCrab=1", "http://192.168.1.5:8973"), url("?dev=0&tideCrab=1")
  ]) assert.equal(mode.tideCrabMotion(loc), false, loc.href);
});

test("selection follows actual hazard phases, double-sweep passes, hurt and death; sealed-locomotion/clone fail closed", () => {
  assert.deepEqual(motion.select(crab, 0), { move: "idle", phase: "loop", time: 0 });
  assert.equal(motion.select({ ...crab, walking: true }, 0).move, "walk");
  // A16 slice36: sealed keeps sharp candidate locomotion only (no attack/hurt clips)
  assert.deepEqual(motion.select({ ...crab, shield: true }, 0), { move: "idle", phase: "loop", time: 0 });
  assert.equal(motion.select({ ...crab, shield: true, walking: true }, 0).move, "walk");
  assert.equal(motion.select({ ...crab, shield: true, hazard: { kind: "slam", phase: "active" } }, 0).move, "idle");
  assert.equal(motion.select({ ...crab, shield: true, freezeT: .1 }, 0), null);
  // tidalFan pass 1 forward, pass 2 / reverse flag reverse; inter-sweep is pass-2 telegraph (.25s in boss-ai)
  assert.deepEqual(motion.select({ ...crab, hazard: hazard("tidalFan", "telegraph", { sweepPass: 1 }) }, 0),
    { move: "tidalFan", phase: "windup", u: 0 });
  assert.equal(motion.select({ ...crab, hazard: hazard("tidalFan", "active", { sweepPass: 1, t: .5, duration: .55 }) }, 0).move, "tidalFan");
  assert.equal(motion.select({ ...crab, hazard: hazard("tidalFan", "telegraph", { sweepPass: 2, sweepReverse: true, duration: .25 }) }, 0).move, "tidalFan-reverse");
  assert.equal(motion.select({ ...crab, hazard: hazard("tidalFan", "recovery", { sweepPass: 2 }) }, 0).phase, "recovery");
  assert.equal(motion.select({ ...crab, hazard: hazard("tide", "active") }, 0).move, "tide");
  assert.equal(motion.select({ ...crab, hazard: hazard("rainVortex", "telegraph") }, 0).move, "rainVortex");
  assert.equal(motion.select({ ...crab, flash: .22 }, 0).move, "hurt");
  assert.equal(motion.select({ ...crab, dying: true, vanish: .25 }, 0).move, "death");
  assert.equal(motion.select({ ...crab, dying: true, vanish: .25 }, 0).u, .75);
  for (const extra of [
    { hp: 0 }, { revealT: .1 }, { freezeT: .1 }, { clone: true }, { isSummon: true },
    { hazard: hazard("slam", "active") }, { trialBoss: { id: "shipwreck-princess" } }, { type: "mis" }
  ]) assert.equal(motion.select({ ...crab, ...extra }, 0), null, JSON.stringify(extra));
  assert.equal(motion.frame(crab, 0), null); // nothing loaded -> fail closed in node/no-fetch context
});

test("sampling stays inside usable frame counts and box keeps a global scale with per-frame foot alignment", () => {
  for (const [move, plan] of Object.entries(motion.FRAME_PLAN)) {
    for (const [phase, count] of Object.entries(plan)) {
      const seen = new Set();
      for (let i = 0; i <= 100; i++) seen.add(motion.sampleIndex(move, phase, { u: i / 100 }));
      assert.deepEqual([...seen].sort((a, b) => a - b), Array.from({ length: count }, (_, n) => n), `${move}/${phase}`);
      assert.equal(motion.sampleIndex(move, phase, { u: 99 }), count - 1);
    }
  }
  const a = motion.box({ bottom_y: 530 }, 208, 44);
  const b = motion.box({ bottom_y: 552 }, 208, 44);
  assert.equal(a.dw / a.dh, 768 / 576);
  assert.equal(a.scale, b.scale); // never resized per frame
  assert.equal(a.dy + 530 * a.scale, 44); // foot planted by translation on its own bottom_y
  assert.equal(b.dy + 552 * b.scale, 44);
  assert.equal(a.dx + 384 * a.scale, 0); // canvas-centre anchor
});

test("slice19: rainVortex alone widens to 1024x576/anchor512; tangent specs fail closed; wide box keeps scale+anchor", () => {
  assert.deepEqual(motion.CLIP_CANVAS.rainVortex, { width: 1024, height: 576, anchorX: 512 });
  assert.deepEqual(motion.CLIP_CANVAS.idle, { width: 768, height: 576, anchorX: 384 });
  const dirs = fs.existsSync(path.join(devDir, "motion-manifest.json")) ? [formalDir, devDir] : [formalDir];
  for (const dir of dirs) {
    const manifest = readManifest(dir);
    assert.ok(motion.validateManifest(manifest));
    for (const bad of [
      m => { delete m.clips.rainVortex.canvas; },
      m => { m.clips.rainVortex.canvas = { width: 768, height: 576, anchorX: 384 }; },
      m => { m.clips.rainVortex.canvas = { width: 1024, height: 576, anchorX: 384 }; },
      m => { m.clips.idle.canvas = { width: 1024, height: 576, anchorX: 512 }; },
    ]) {
      const m = structuredClone(manifest);
      bad(m);
      assert.equal(motion.validateManifest(m), null);
    }
  }
  const wide = motion.box({ bottom_y: 530, canvasWidth: 1024, canvasHeight: 576, anchorX: 512 }, 208, 44);
  const base = motion.box({ bottom_y: 530 }, 208, 44);
  assert.equal(wide.scale, base.scale); // height-driven scale unchanged (no shrink/stretch)
  assert.ok(Math.abs(wide.dy - base.dy) < 1e-9); // bottom_y/top unchanged (float assoc.)
  assert.equal(wide.dx + 512 * wide.scale, 0); // foot anchor at centre offset
  assert.equal(base.dx + 384 * base.scale, 0);
  // Subject pixels sit 128 source-px right of the old anchor-relative spot in
  // both, so world placement of the subject is identical; only the padded
  // transparent margins grow (dw wider by exactly the pad at the same scale).
  assert.ok(Math.abs((wide.dw - base.dw) - 256 * wide.scale) < 1e-9);
  assert.deepEqual([wide.sx, wide.sy, wide.sw, wide.sh], [0, 0, 1024, 576]);
  assert.deepEqual([base.sx, base.sy, base.sw, base.sh], [0, 0, 768, 576]);
});

function assertRuntimeFrames(dir) {
  const manifest = readManifest(dir);
  assert.ok(motion.validateManifest(manifest));
  // Slice-01 peak extractions chopped at the source canvas edge (strong margin 0px).
  // Their slots are filled by recovered neighboring master frames with new hashes.
  const choppedSha = new Set((manifest.excluded_chopped_peak_frames || []).map(r => r.sha256));
  assert.equal(choppedSha.size, 4);
  const unusable = ["tide-crab__hurt__hurt00.webp"];
  let total = 0;
  for (const [move, plan] of Object.entries(motion.FRAME_PLAN)) {
    for (const [phase, count] of Object.entries(plan)) {
      const frames = manifest.clips[move].phases[phase];
      assert.equal(frames.length, count);
      for (const f of frames) {
        assert.ok(!unusable.includes(f.file), f.file);
        assert.ok(!choppedSha.has(f.sha256), f.file);
        const bytes = fs.readFileSync(path.join(dir, f.file));
        assert.equal(crypto.createHash("sha256").update(bytes).digest("hex"), f.sha256, f.file);
        // WebP RIFF header (lossless decode is verified in-browser; sizes pinned here).
        assert.equal(bytes.subarray(0, 4).toString(), "RIFF");
        assert.equal(bytes.subarray(8, 12).toString(), "WEBP");
        total += bytes.length;
      }
    }
  }
  assert.equal(total, 13232506); // slice03: tide active01 replaced (+2032); slice19: rainVortex 8 frames symmetric-padded to 1024x576 (+1726)
  assert.equal(manifest.missing_states.length >= 2, true);
}

test("runtime manifest on disk matches the plan, hashes and decoded-size contract; chopped peak frames are absent by hash", () => {
  assertRuntimeFrames(formalDir);
  if (fs.existsSync(path.join(devDir, "motion-manifest.json"))) assertRuntimeFrames(devDir);
});

test("Canvas, HD-2D spatial and serve gates are wired to the same DEV gate", () => {
  const renderer = fs.readFileSync(path.join(ROOT, "js/renderer.js"), "utf8");
  const game = fs.readFileSync(path.join(ROOT, "js/game.js"), "utf8");
  const serve = fs.readFileSync(path.join(ROOT, "tools/serve-tilt.cjs"), "utf8");
  assert.match(renderer, /TIDE_CRAB_MOTION\?\.frame\(e,elapsed\)/);
  assert.match(game, /boss-tide-crab-motion\.js\?v=20261222-tide-crab-motion-8/);
  assert.match(game, /spatial\.sprite\(e,e\.x,e\.y,actor\.y,tidePose\.img/);
  assert.match(serve, /tideCrabMotionArt/);
  assert.match(serve, /devGate\.tideCrabMotion\(ref\)/);
});
