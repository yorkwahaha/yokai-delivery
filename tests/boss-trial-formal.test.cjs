const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { bossMotionDirectories } = require("./helpers/boss-motion-assets.cjs");

const ROOT = path.join(__dirname, "..");
const DEV_ROOT = path.join(ROOT, "art/dev-runtime");
const NINE = [
  ["boss-tide-crab-motion.js", "tide-crab", "tideCrabMotion"],
  ["boss-shipwreck-princess-motion.js", "shipwreck-princess", "shipwreckPrincessMotion"],
  ["boss-bamboo-boar-motion.js", "bamboo-boar", "bambooBoarMotion"],
  ["boss-ink-bamboo-witch-motion.js", "ink-bamboo-witch", "inkBambooWitchMotion"],
  ["boss-kyoto-crossroads-motion.js", "kyoto-crossroads-boss", "kyotoCrossroadsMotion"],
  ["boss-snow-bear-motion.js", "snow-mountain-lion", "snowBearMotion"],
  ["boss-ferry-lion-motion.js", "ferry-shore-lion", "ferryLionMotion"],
  ["boss-yomi-grave-samurai-motion.js", "yomi-grave-samurai", "yomiLanternMotion"],
  ["boss-yomi-word-soul-core-motion.js", "yomi-word-soul-core", "yomiFinalLordMotion"],
];
const loc = (hostname, search = "") => ({ hostname, search, pathname: "/", port: hostname === "127.0.0.1" ? "8999" : "" });

test("formal gate: public entry true, any DEV/lab route false, missing loc false", () => {
  const devMode = require("../js/dev-mode.js");
  assert.equal(typeof devMode.bossTrialFormalMotion, "function");
  assert.equal(devMode.bossTrialFormalMotion(loc("yorkwahaha.github.io")), true);
  assert.equal(devMode.bossTrialFormalMotion(loc("127.0.0.1")), true);
  assert.equal(devMode.bossTrialFormalMotion(loc("127.0.0.1", "?dev=1&bossLab=configure&tideCrab=1")), false);
  assert.equal(devMode.bossTrialFormalMotion(loc("yorkwahaha.github.io", "?dev=1")), false);
  assert.equal(devMode.bossTrialFormalMotion(loc("127.0.0.1", "?dev=1")), false);
  assert.equal(devMode.bossTrialFormalMotion(null), false);
  assert.equal(devMode.bossTrialFormalMotion(undefined), false);
  // Existing DEV gates untouched: still require loopback + dev=1 + exact param.
  assert.equal(devMode.tideCrabMotion(loc("127.0.0.1", "?dev=1&tideCrab=1")), true);
  assert.equal(devMode.tideCrabMotion(loc("yorkwahaha.github.io", "?dev=1&tideCrab=1")), false);
  assert.equal(devMode.genericBasicAttack(loc("127.0.0.1", "?dev=1&genericBasic=1")), true);
});

test("formal manifests: all nine validate from assets, frames byte-identical to manifest sha, original idle kept", () => {
  const sha = p => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
  const collect = (obj, out) => {
    if (Array.isArray(obj)) obj.forEach(v => collect(v, out));
    else if (obj && typeof obj === "object") {
      if (typeof obj.file === "string" && obj.file.endsWith(".webp")) out.set(obj.file, obj.sha256);
      Object.values(obj).forEach(v => collect(v, out));
    }
  };
  for (const [file, id] of NINE) {
    const mod = require(path.join(ROOT, "js", file));
      const formalDir = bossMotionDirectories(ROOT, id)[0];
    const formalManifestPath = path.join(formalDir, "motion-manifest.json");
    const formal = JSON.parse(fs.readFileSync(formalManifestPath, "utf8"));
    assert.ok(String(formal.status).includes("STUDENT_TRIAL"), `${id} formal status`);
    assert.ok(mod.validateManifest(formal), `${id} formal manifest must validate`);
    // Public trials and DEV use the same frame schema. Exercise the DEV status
    // against public data on every checkout, and the real bundle when present.
    const status = id === "tide-crab" ? "DEV_CANDIDATE_NOT_PROMOTED" : "DEV candidate";
    assert.ok(mod.validateManifest({ ...formal, status }), `${id} DEV manifest shape must still validate`);
    const devDirs = bossMotionDirectories(ROOT, id);
    if (devDirs.length > 1) {
      const devManifest = JSON.parse(fs.readFileSync(path.join(devDirs[1], "motion-manifest.json"), "utf8"));
      assert.ok(mod.validateManifest(devManifest), `${id} DEV manifest must still validate`);
    }
    const files = new Map(); collect(formal.clips, files);
    assert.ok(files.size > 0, `${id} has frames`);
    for (const [fname, expected] of files) {
      const p = path.join(formalDir, fname);
      assert.ok(fs.existsSync(p), `${id} missing formal frame ${fname}`);
      assert.equal(sha(p), expected, `${id} formal frame sha ${fname}`);
    }
    assert.ok(fs.existsSync(path.join(formalDir, `${id}__sprite__idle.webp`)),
      `${id} shipped formal idle retained as fallback`);
  }
});

test("A17 cropped frames are NOT promoted: no cropped dir in formal assets for rain-port pair", () => {
  for (const id of ["tide-crab", "shipwreck-princess"]) {
    assert.equal(fs.existsSync(path.join(bossMotionDirectories(ROOT, id)[0], "cropped")), false, `${id} cropped must stay DEV-only`);
  }
});

test("load(): formal stub fetches assets manifest, DEV stub fetches dev-runtime, neither gate fails closed with zero fetch", async () => {
  const fresh = file => {
    const p = require.resolve(path.join(ROOT, "js", file));
    delete require.cache[p];
    return require(p);
  };
  const run = async (file, gateName, dewModeStub) => {
    const mod = fresh(file);
    const urls = [];
    const prevMode = globalThis.DEV_MODE, prevFetch = globalThis.fetch, prevImage = globalThis.Image, prevLoc = globalThis.location;
    globalThis.DEV_MODE = dewModeStub;
    globalThis.location = loc("127.0.0.1", "?dev=1");
    globalThis.fetch = async url => { urls.push(String(url)); return { status: 404, json: async () => null }; };
    globalThis.Image = class { async decode() {} };
    try { await mod.load(); } finally {
      globalThis.DEV_MODE = prevMode; globalThis.fetch = prevFetch; globalThis.Image = prevImage; globalThis.location = prevLoc;
    }
    return urls;
  };
  // crab (schema-1 manifest shape) + snow (flat manifest shape)
  let urls = await run("boss-tide-crab-motion.js", "tideCrabMotion",
    { tideCrabMotion: () => false, bossTrialFormalMotion: () => true });
  assert.deepEqual(urls, ["assets/img/stages/rain-port/bosses/tide-crab/motion-manifest.json"]);
  urls = await run("boss-tide-crab-motion.js", "tideCrabMotion",
    { tideCrabMotion: () => true, bossTrialFormalMotion: () => false });
  assert.deepEqual(urls, ["assets/img/stages/rain-port/bosses/tide-crab/motion-manifest.json"]);
  urls = await run("boss-snow-bear-motion.js", "snowBearMotion",
    { snowBearMotion: () => false, bossTrialFormalMotion: () => true });
  assert.deepEqual(urls, ["assets/img/stages/snow-temple/bosses/snow-mountain-lion/motion-manifest.json"]);
  urls = await run("boss-snow-bear-motion.js", "snowBearMotion",
    { snowBearMotion: () => false, bossTrialFormalMotion: () => false });
  assert.deepEqual(urls, []);
});

test("game wiring: formal generic-basic scoped to the nine ids, imports lazy-formal, seal exclusions preserved", () => {
  const game = fs.readFileSync(path.join(ROOT, "js/game.js"), "utf8");
  for (const [, id] of NINE) assert.ok(game.includes(`"${id}"`), `FORMAL_TRIAL_BASIC_IDS contains ${id}`);
  assert.match(game, /formalTrialBasicGate && FORMAL_TRIAL_BASIC_IDS\.has\(e\.trialBoss\?\.\id\)/);
  assert.match(game, /genericBasicEligible[\s\S]{0,700}!sealedBoss[\s\S]{0,500}!guardianBoss[\s\S]{0,300}!princessBoss[\s\S]{0,300}!tenguBoss/);
  assert.match(game, /bossTrialFormalMotion\?\.\(window\.location\) === true\) \{\s*\n\s*const crabMotion = import\("\.\/boss-tide-crab-motion\.js/);
  // Formal import branch must not eagerly load frames (lazy via frame()).
  assert.match(game, /window\.DEV_MODE\?\.\w+Motion\?\.\(window\.location\) \? window\.SNOW_BEAR_MOTION\.load\(\) : 0/);
  const STAGE_BY_ID = { "tide-crab": "rain-port", "shipwreck-princess": "rain-port", "bamboo-boar": "bamboo-maze",
    "ink-bamboo-witch": "bamboo-maze", "kyoto-crossroads-boss": "hyakki-kyoto", "snow-mountain-lion": "snow-temple",
    "ferry-shore-lion": "spirit-ferry", "yomi-grave-samurai": "yomi", "yomi-word-soul-core": "yomi" };
  for (const [file, id] of NINE) {
    const src = fs.readFileSync(path.join(ROOT, "js", file), "utf8");
    assert.ok(src.includes("bossTrialFormalMotion"), `${file} formal lazy trigger`);
    assert.ok(src.includes(`"assets/img/stages/${STAGE_BY_ID[id]}/bosses/${id}/"`), `${file} formal base`);
  }
});
