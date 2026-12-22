const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
// [module file, boss id, DEV gate name, stage id, window global]
const NINE = [
  ["boss-tide-crab-motion.js", "tide-crab", "tideCrabMotion", "rain-port", "TIDE_CRAB_MOTION"],
  ["boss-shipwreck-princess-motion.js", "shipwreck-princess", "shipwreckPrincessMotion", "rain-port", "SHIPWRECK_PRINCESS_MOTION"],
  ["boss-bamboo-boar-motion.js", "bamboo-boar", "bambooBoarMotion", "bamboo-maze", "BAMBOO_BOAR_MOTION"],
  ["boss-ink-bamboo-witch-motion.js", "ink-bamboo-witch", "inkBambooWitchMotion", "bamboo-maze", "INK_BAMBOO_WITCH_MOTION"],
  ["boss-kyoto-crossroads-motion.js", "kyoto-crossroads-boss", "kyotoCrossroadsMotion", "hyakki-kyoto", "KYOTO_CROSSROADS_MOTION"],
  ["boss-snow-bear-motion.js", "snow-mountain-lion", "snowBearMotion", "snow-temple", "SNOW_BEAR_MOTION"],
  ["boss-ferry-lion-motion.js", "ferry-shore-lion", "ferryLionMotion", "spirit-ferry", "FERRY_LION_MOTION"],
  ["boss-yomi-grave-samurai-motion.js", "yomi-grave-samurai", "yomiLanternMotion", "yomi", "YOMI_GRAVE_SAMURAI_MOTION"],
  ["boss-yomi-word-soul-core-motion.js", "yomi-word-soul-core", "yomiFinalLordMotion", "yomi", "YOMI_WORD_SOUL_CORE_MOTION"],
];
const loc = { hostname: "127.0.0.1", search: "?dev=1", pathname: "/", port: "8999" };
const dying = id => ({ type: "boss", trialBoss: { id }, dying: true, isClone: true, hp: 1, vanish: 0 });

function fresh(file) {
  const p = require.resolve(path.join(ROOT, "js", file));
  delete require.cache[p];
  return require(p);
}

// Image stub: every formal frame is 768x576 except tide-crab rainVortex (1024x576, slice19).
function imageStub(id, hold) {
  return class {
    constructor() { this.naturalWidth = 0; this.naturalHeight = 0; }
    async decode() {
      if (hold) await hold.promise;
      const wide = id === "tide-crab" && String(this.src).includes("__rainVortex__");
      this.naturalWidth = wide ? 1024 : 768;
      this.naturalHeight = 576;
    }
  };
}

async function withStubs(fn) {
  const prev = { DEV_MODE: globalThis.DEV_MODE, fetch: globalThis.fetch, Image: globalThis.Image, location: globalThis.location };
  globalThis.location = loc;
  try { return await fn(); } finally {
    if (prev.DEV_MODE === undefined) delete globalThis.DEV_MODE; else globalThis.DEV_MODE = prev.DEV_MODE;
    globalThis.fetch = prev.fetch; globalThis.Image = prev.Image; globalThis.location = prev.location;
  }
}

function installFetch() {
  globalThis.fetch = async url => {
    const m = /(?:enemies|bosses)\/([^/]+)\/motion-manifest\.json/.exec(String(url));
    const id = m && m[1];
    const { bossMotionDirectories } = require("./helpers/boss-motion-assets.cjs");
    const manifest = JSON.parse(fs.readFileSync(path.join(bossMotionDirectories(ROOT, id)[0], "motion-manifest.json"), "utf8"));
    return { status: 200, json: async () => manifest };
  };
}

test("L1-04: all nine modules expose unload/release, load->unload releases frames, re-entry reloads", async () => {
  for (const [file, id, gate] of NINE) {
    const mod = fresh(file);
    assert.equal(typeof mod.unload, "function", `${id} unload`);
    assert.equal(mod.release, mod.unload, `${id} release alias`);
    await withStubs(async () => {
      installFetch();
      globalThis.Image = imageStub(id);
      globalThis.DEV_MODE = { bossTrialFormalMotion: () => true, rainCropMotion: () => false };
      const n = await mod.load();
      assert.ok(n > 0, `${id} loaded clips=${n}`);
      assert.ok(mod.frame(dying(id), 0)?.img, `${id} dying frame served while loaded`);
      mod.unload();
      globalThis.DEV_MODE = { bossTrialFormalMotion: () => false, rainCropMotion: () => false };
      assert.equal(mod.frame(dying(id), 0), null, `${id} frames released on stage exit`);
      // Re-entry: formal gate back on, load() must fetch again and serve frames.
      globalThis.DEV_MODE = { bossTrialFormalMotion: () => true, rainCropMotion: () => false };
      const n2 = await mod.load();
      assert.equal(n2, n, `${id} reload on re-entry`);
      assert.ok(mod.frame(dying(id), 0)?.img, `${id} dying frame served after reload`);
      mod.unload();
    });
  }
});

test("L1-04: late decode results after unload are isolated by generation (snow + crab)", async () => {
  for (const [file, id] of [NINE[5], NINE[0]]) {
    const mod = fresh(file);
    await withStubs(async () => {
      installFetch();
      let release;
      const hold = { promise: new Promise(r => { release = r; }) };
      globalThis.Image = imageStub(id, hold);
      globalThis.DEV_MODE = { bossTrialFormalMotion: () => true, rainCropMotion: () => false };
      const pending = mod.load();
      // Let manifest fetch + first decodes start, then leave the stage mid-load.
      await new Promise(r => setImmediate(r));
      mod.unload();
      release();
      assert.equal(await pending, 0, `${id} stale load resolves 0`);
      globalThis.DEV_MODE = { bossTrialFormalMotion: () => false, rainCropMotion: () => false };
      assert.equal(mod.frame(dying(id), 0), null, `${id} late decodes did not repopulate cache`);
      // New load after the stale one completes works normally.
      globalThis.Image = imageStub(id);
      globalThis.DEV_MODE = { bossTrialFormalMotion: () => true, rainCropMotion: () => false };
      assert.ok(await mod.load() > 0, `${id} fresh load after stale completion`);
      assert.ok(mod.frame(dying(id), 0)?.img, `${id} frame after fresh load`);
      mod.unload();
    });
  }
});

test("L1-04: DEV re-entry after unload reloads via frame() lazy trigger (loadGateSeen)", async () => {
  const mod = fresh("boss-snow-bear-motion.js");
  const id = "snow-mountain-lion";
  await withStubs(async () => {
    installFetch();
    globalThis.Image = imageStub(id);
    // DEV gate only (formal false, as in Boss Lab routes).
    globalThis.DEV_MODE = { snowBearMotion: () => true, bossTrialFormalMotion: () => false, rainCropMotion: () => false };
    assert.ok(await mod.load() > 0);
    mod.unload();
    // frame() must kick a reload even though the formal gate is false,
    // because this module was gated at load time (DEV lab re-entry).
    assert.equal(mod.frame(dying(id), 0), null);
    assert.ok(await mod.load() > 0, "reload started by frame() lazy trigger");
    assert.ok(mod.frame(dying(id), 0)?.img);
    mod.unload();
  });
});

test("L1-04: rain cropped adapter unloadBoss clears registered cropped frames", async () => {
  const p = require.resolve(path.join(ROOT, "js/boss-rain-cropped-adapter.js"));
  delete require.cache[p];
  const adapter = require(p);
  assert.equal(typeof adapter.unloadBoss, "function");
  adapter.register("tide-crab", "tide-crab__idle__loop00.webp", { bottom_y: 500 }, { fake: true });
  assert.ok(adapter.croppedFor("tide-crab", "tide-crab__idle__loop00.webp"));
  adapter.unloadBoss("tide-crab");
  assert.equal(adapter.croppedFor("tide-crab", "tide-crab__idle__loop00.webp"), null);
});

test("L1-04: game wiring releases the stage subset on true exit, not on boss kill", () => {
  const game = fs.readFileSync(path.join(ROOT, "js/game.js"), "utf8");
  assert.match(game, /function releaseTrialBossMotion\(stageId\)/);
  assert.match(game, /releaseTrialBossMotion\(stageId\);[\s\S]{0,400}releaseStageLabArt|function releaseStageLabArt\(stageId\) \{\s*\n\s*releaseTrialBossMotion\(stageId\);/);
  for (const [, , , stage, global] of NINE) {
    assert.ok(game.includes(`"${stage}"`), `stage mapping ${stage}`);
    assert.ok(game.includes(global), `global ${global}`);
  }
  // Error recovery to menu is also a true exit.
  assert.match(game, /function recoverFrameError\(\) \{[\s\S]{0,300}releaseTrialBossMotion\(STAGE\.id\)/);
  // No unload call inside the victory/death path: startVictorySequence must not release.
  const victory = game.slice(game.indexOf("function startVictorySequence"), game.indexOf("function startVictorySequence") + 3000);
  assert.ok(!victory.includes("releaseTrialBossMotion"), "victory sequence keeps death frames");
});
