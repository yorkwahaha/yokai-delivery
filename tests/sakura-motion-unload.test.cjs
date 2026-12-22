const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
// [module file, manifest id, DEV gate name, valid boss, window global]
const THREE = [
  ["boss-sakura-guardian-motion.js", "ancient-sakura-guardian", "sakuraGuardianMotion",
    { stageId: "sakura-pass", type: "boss", officialWaveBoss: true, bossIndex: 0, hp: 300 }, "SAKURA_GUARDIAN_MOTION"],
  ["boss-sakura-princess-motion.js", "night-sakura-princess", "sakuraPrincessMotion",
    { stageId: "sakura-pass", type: "boss", officialWaveBoss: true, bossIndex: 1, hp: 650 }, "SAKURA_PRINCESS_MOTION"],
  ["boss-sakura-tengu-motion.js", "sakura-tengu", "sakuraTenguMotion",
    { x: 0, y: 0, stageId: "sakura-pass", type: "boss", officialWaveBoss: true, bossIndex: 3, final: true, hp: 1400, max: 1400 }, "SAKURA_TENGU_MOTION"],
];
// supports() lives in the boss modules; load them once (they register globals).
require("../js/boss-sakura-guardian.js");
require("../js/boss-sakura-princess.js");
require("../js/boss-ai.js");
require("../js/boss-sakura-tengu.js");

function fresh(file) {
  const p = require.resolve(path.join(ROOT, "js", file));
  delete require.cache[p];
  return require(p);
}

function imageStub(hold) {
  return class {
    constructor() { this.naturalWidth = 0; this.naturalHeight = 0; }
    async decode() {
      if (hold) await hold.promise;
      this.naturalWidth = 640; // cell 320 x 2 columns
      this.naturalHeight = 1280; // cell 320 x 4 rows
    }
  };
}

async function withStubs(gateName, gateOn, fn) {
  const prev = { DEV_MODE: globalThis.DEV_MODE, fetch: globalThis.fetch, Image: globalThis.Image };
  const dev = {};
  dev[gateName] = () => gateOn;
  globalThis.DEV_MODE = dev;
  globalThis.fetch = async url => {
    const m = /enemies\/([^/]+)\/motion-manifest\.json/.exec(String(url));
    const id = m && m[1];
    const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "art/dev-runtime/img/enemies", id, "motion-manifest.json"), "utf8"));
    return { status: 200, json: async () => manifest };
  };
  try { return await fn(dev); } finally {
    if (prev.DEV_MODE === undefined) delete globalThis.DEV_MODE; else globalThis.DEV_MODE = prev.DEV_MODE;
    globalThis.fetch = prev.fetch; globalThis.Image = prev.Image;
  }
}

const tick = () => new Promise(r => setImmediate(r));

test("F4: sakura three kings expose unload/release, unload releases atlases, re-entry reloads", async () => {
  for (const [file, , gateName, boss] of THREE) {
    const mod = fresh(file);
    assert.equal(typeof mod.unload, "function", `${file} unload`);
    assert.equal(mod.release, mod.unload, `${file} release alias`);
    await withStubs(gateName, true, async dev => {
      globalThis.Image = imageStub();
      const n = await mod.load();
      assert.ok(n > 0, `${file} loaded clips=${n}`);
      assert.ok(mod.frame(boss, 0)?.img, `${file} frame served while loaded`);
      mod.unload();
      dev[gateName] = () => false; // stage exited: gate off, frames must stay released
      assert.equal(mod.frame(boss, 0), null, `${file} frames released on stage exit`);
      // Re-entry: frame() lazy trigger restarts the gated load.
      dev[gateName] = () => true;
      assert.equal(mod.frame(boss, 0), null, `${file} first frame after unload kicks reload but serves nothing yet`);
      assert.ok(await mod.load() > 0, `${file} reload completes on re-entry`);
      assert.ok(mod.frame(boss, 0)?.img, `${file} frame served after reload`);
      mod.unload();
    });
  }
});

test("F4: late decode completing after unload does not resurrect the cache (generation fencing)", async () => {
  for (const [file, , gateName, boss] of THREE) {
    const mod = fresh(file);
    await withStubs(gateName, true, async dev => {
      let release;
      const hold = { promise: new Promise(r => { release = r; }) };
      globalThis.Image = imageStub(hold);
      const pending = mod.load();
      for (let i = 0; i < 5; i++) await tick(); // manifest in, decodes started and held
      mod.unload(); // true stage exit mid-load
      release();
      assert.equal(await pending, 0, `${file} stale load resolves 0`);
      dev[gateName] = () => false;
      assert.equal(mod.frame(boss, 0), null, `${file} late decodes did not repopulate cache`);
      // A fresh load after the stale completion works normally.
      globalThis.Image = imageStub();
      dev[gateName] = () => true;
      assert.ok(await mod.load() > 0, `${file} fresh load after stale completion`);
      assert.ok(mod.frame(boss, 0)?.img, `${file} frame after fresh load`);
      mod.unload();
    });
  }
});

test("F4: game wiring releases sakura-pass subset on true exit, not on boss kill", () => {
  const game = fs.readFileSync(path.join(ROOT, "js/game.js"), "utf8");
  assert.match(game, /function releaseTrialBossMotion\(stageId\)/);
  for (const [, , , , global] of THREE) assert.ok(game.includes(global), `global ${global}`);
  const table = game.slice(game.indexOf("function releaseTrialBossMotion"), game.indexOf("function releaseStageLabArt"));
  assert.match(table, /"sakura-pass":\s*\["SAKURA_GUARDIAN_MOTION",\s*"SAKURA_PRINCESS_MOTION",\s*"SAKURA_TENGU_MOTION"\]/);
  // True exits route through releaseStageLabArt -> releaseTrialBossMotion.
  assert.match(game, /function releaseStageLabArt\(stageId\) \{\s*\n\s*releaseTrialBossMotion\(stageId\);/);
  assert.match(game, /function recoverFrameError\(\) \{[\s\S]{0,300}releaseTrialBossMotion\(STAGE\.id\)/);
  assert.match(game, /if \(stageId !== STAGE\.id\) releaseStageLabArt\(STAGE\.id\);/);
  // Victory/death path must keep frames for the death clone.
  const victory = game.slice(game.indexOf("function startVictorySequence"), game.indexOf("function startVictorySequence") + 3000);
  assert.ok(!victory.includes("releaseTrialBossMotion"), "victory sequence keeps death frames");
});

test("M6-11B: wave release is kind-gated, grace-delayed, live-guarded, and shared with the world cache", () => {
  const game = fs.readFileSync(path.join(ROOT, "js/game.js"), "utf8");
  // Guardian serves W1+W3: indices [0,2]; Princess W2, Tengu W4.
  assert.match(game, /guardian: \{ global: "SAKURA_GUARDIAN_MOTION", id: "ancient-sakura-guardian", indices: \[0, 2\]/);
  assert.match(game, /princess: \{ global: "SAKURA_PRINCESS_MOTION", id: "night-sakura-princess", indices: \[1\]/);
  assert.match(game, /tengu: \{ global: "SAKURA_TENGU_MOTION", id: "sakura-tengu", indices: \[3\]/);
  // Queue only after every wave using the kind is defeated; grace 1.2s.
  assert.match(game, /indices\.every\(i => sakuraMotionDefeatedWaves\.has\(i\)\)/);
  assert.match(game, /pendingSakuraMotionReleases\.set\(kind, elapsed \+ 1\.2\)/);
  // Death hook after recordDefeat, only official bosses.
  assert.match(game, /bossSchedule\.recordDefeat\(e\);\s*\n\s*queueSakuraMotionRelease\(e\);/);
  assert.match(game, /function queueSakuraMotionRelease\(e\) \{[\s\S]{0,200}e\.officialWaveBoss !== true/);
  // Fire-time guards: play only, no live supported boss or same-kind hazard.
  assert.match(game, /function processSakuraMotionReleases\(\) \{\s*\n\s*if \(state !== "play"/);
  assert.match(game, /cfg\.supports\(e\) \|\| \(e\.hazard && hazardKinds\.includes\(e\.hazard\.kind\)\)/);
  // Release reuses unload() plus the shared world discard by motion stem.
  assert.match(game, /window\[cfg\.global\]\?\.unload\?\.\(\);/);
  assert.match(game, /releaseTexturesForSourceSubstring\?\.\(`\$\{cfg\.id\}__motion__/);
  assert.match(game, /function update\(dt, hitStopped = false\) \{\s*\n\s*if \(state !== "play" \|\| artPending\(\)\) return;\s*\n\s*processSakuraMotionReleases\(\);/);
  assert.match(game, /function discardBattleObjects\(\) \{[\s\S]{0,400}resetSakuraMotionLifecycle\(\)/);
  const world = fs.readFileSync(path.join(ROOT, "js/hd2d/world.mjs"), "utf8");
  assert.match(world, /function releaseTexturesForSourceSubstring\(needle\) \{/);
  assert.match(world, /entry\.seen >= frame\) continue;/);
  assert.match(world, /evictedKeys\(key\)\.add\(key\);[\s\S]{0,120}textureEvictions\+\+/);
  assert.match(world, /return \{render,preload,dispose,warm,releaseTexturesForSourceSubstring,/);
  const runtime = fs.readFileSync(path.join(ROOT, "js/hd2d/runtime.mjs"), "utf8");
  assert.match(runtime, /releaseTexturesForSourceSubstring\(needle\)\{return world\?\.releaseTexturesForSourceSubstring\?\.\(needle\) \?\? 0;\}/);
});
