const { before, test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const mode = require("../js/dev-mode.js");
const adapter = require("../js/boss-rain-cropped-adapter.js");
const crab = require("../js/boss-tide-crab-motion.js");
const princess = require("../js/boss-shipwreck-princess-motion.js");
const { rainCroppedAssets } = require("./fixtures/rain-cropped-assets.cjs");
const approvedFeet = require("./fixtures/rain-foot-anchors.json");

const ROOT = path.join(__dirname, "..");
const url = (search, origin = "http://127.0.0.1:8973") => new URL(origin + "/" + search);
const sha = p => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
const BOSSES = [
  ["tide-crab", crab, 450.75, [208]],
  ["shipwreck-princess", princess, 409.0, [155, 232]] // 155 = A16 roster height callers pass; 232 = module default
];
let croppedManifests, originalManifests, entries, readCrop;
before(async () => {
  const dev = path.join(ROOT, "art/dev-runtime");
  if (!fs.existsSync(dev)) {
    const fixture = await rainCroppedAssets(ROOT, BOSSES);
    ({ croppedManifests, originalManifests, entries } = fixture);
    readCrop = (boss, file) => fixture.cropBytes.get(`${boss}/${file}`);
    return;
  }
  const read = file => JSON.parse(fs.readFileSync(file, "utf8"));
  ({ entries } = read(path.join(ROOT, "scratch/muse-night-20261214/A15-orca-texture-optimization/31-rain-port-lossless-crop/manifest31.json")));
  originalManifests = {};
  croppedManifests = {};
  for (const [id] of BOSSES) {
    originalManifests[id] = read(path.join(ROOT, "assets/img/stages/rain-port/bosses", id, "motion-manifest.json"));
    croppedManifests[id] = read(path.join(dev, "img/enemies", id, "cropped/motion-cropped-manifest.json"));
  }
  readCrop = (boss, file) => fs.readFileSync(path.join(dev, "img/enemies", boss, "cropped", file));
});

test("rainCrop is an exact loopback DEV opt-in, tolerated by Boss Lab, and changes no save key", () => {
  assert.equal(mode.rainCropMotion(url("?dev=1&rainCrop=1")), true);
  assert.equal(mode.rainCropMotion(url("?dev=1&bossLab=configure&tideCrab=1&rainCrop=1")), true);
  assert.equal(mode.isUniversalBossLab(url("?dev=1&bossLab=configure&tideCrab=1&rainCrop=1")), true);
  assert.equal(mode.isUniversalBossLab(url("?dev=1&bossLab=configure&tideCrab=1&rainCrop=0")), true); // tolerated as off
  assert.equal(mode.rainCropMotion(url("?dev=1&bossLab=configure&tideCrab=1&rainCrop=0")), false);
  assert.equal(mode.isUniversalBossLab(url("?dev=1&bossLab=configure&tideCrab=1&rainCrop=2")), false);
  for (const loc of [
    url("?dev=1"), url("?rainCrop=1"), url("?dev=1&rainCrop=0"), url("?dev=1&rainCrop=1&rainCrop=1"),
    url("?dev=1&rainCrop=1", "http://192.168.1.5:8973"), url("?dev=0&rainCrop=1"),
    url("?dev=1&rainCrop=1", "https://example.com")
  ]) assert.equal(mode.rainCropMotion(loc), false, loc.href);
  // Same isolated DEV save as the original (uncropped) DEV link; no new key.
  assert.equal(mode.sessionKey(url("?dev=1&tideCrab=1&rainCrop=1")), mode.DEV_KEY);
  assert.equal(mode.sessionKey(url("?dev=1&tideCrab=1")), mode.DEV_KEY);
});

test("adapter validates cropped manifests strictly (SHA fields, crop bounds, anchor, reference height)", () => {
  for (const [id, , ref] of BOSSES) {
    const good = adapter.validateManifest(croppedManifests[id], id, ref);
    assert.ok(good && good.size === 51, id);
    const tamper = fn => { const m = JSON.parse(JSON.stringify(croppedManifests[id])); fn(m); return m; };
    assert.equal(adapter.validateManifest(tamper(m => { m.boss = "other"; }), id, ref), null, "wrong boss");
    assert.equal(adapter.validateManifest(tamper(m => { m.referenceVisibleHeight += 1; }), id, ref), null, "ref height");
    assert.equal(adapter.validateManifest(tamper(m => { m.frames[0].candidate.sha256 = "zz"; }), id, ref), null, "sha format");
    assert.equal(adapter.validateManifest(tamper(m => { m.frames[0].crop.x = 9999; }), id, ref), null, "crop bounds");
    assert.equal(adapter.validateManifest(tamper(m => { m.frames[0].anchorInCrop.x += 1; }), id, ref), null, "anchorInCrop");
    assert.equal(adapter.validateManifest(tamper(m => { m.frames[0].candidate.width += 1; }), id, ref), null, "candidate dims");
    assert.equal(adapter.validateManifest(tamper(m => { m.frames.pop(); }), id, ref) !== null, true); // shorter set still well-formed; completeness pinned by SHA test below
  }
});

test("all 102 crops match their candidate SHA and originals are untouched (except slice19 wide rainVortex)", () => {
  assert.equal(entries.length, 102);
  // Slice19 widened tide-crab rainVortex originals 768->1024 (symmetric pad);
  // the A15 cropped sub-rects themselves are unchanged (candidate SHA below).
  const wideFiles = new Set(["windup00", "windup01", "windup02", "active00", "active01", "active02", "recovery00", "recovery01"]
    .map(s => `tide-crab__rainVortex__${s}.webp`));
  const wideManifestSha = new Map();
  for (const frames of Object.values(originalManifests["tide-crab"].clips.rainVortex.phases))
    for (const f of frames) wideManifestSha.set(f.file, f.sha256);
  assert.equal(wideManifestSha.size, wideFiles.size);
  assert.equal(new Set(entries.map(e => `${e.boss}/${e.file}`)).size, 102);
  for (const e of entries) {
    assert.equal(crypto.createHash("sha256").update(readCrop(e.boss, e.file)).digest("hex"), e.candidate.sha256, `cropped ${e.file}`);
    if (e.boss === "tide-crab" && wideFiles.has(e.file)) {
      assert.equal(sha(path.join(ROOT, e.sourcePath.replace("art/dev-runtime/img/enemies/", "assets/img/stages/rain-port/bosses/"))), wideManifestSha.get(e.file), `slice19 wide original ${e.file}`);
      assert.notEqual(wideManifestSha.get(e.file), e.original.sha256, `slice19 wide original differs from A15 ${e.file}`);
    } else {
      assert.equal(sha(path.join(ROOT, e.sourcePath.replace("art/dev-runtime/img/enemies/", "assets/img/stages/rain-port/bosses/"))), e.original.sha256, `original untouched ${e.file}`);
    }
    const f = croppedManifests[e.boss].frames.find(x => x.file === e.file);
    assert.equal(f.candidate.sha256, e.candidate.sha256, e.file);
    assert.equal(f.bottom_y, e.anchor.bottom_y, e.file);
    assert.deepEqual(f.crop, { x: e.crop.x, y: e.crop.y, width: e.crop.width, height: e.crop.height }, e.file);
  }
});

test("geometry: cropped box preserves original logical anchor/scale for every frame, both facings", () => {
  // Pin the selected public frame anchors independently of the input manifests
  // and of the fixture generator, including the eight widened tide-crab frames.
  const publicFeet = {};
  for (const [id] of BOSSES) {
    const source = JSON.parse(fs.readFileSync(path.join(ROOT, "assets/img/stages/rain-port/bosses", id, "motion-manifest.json"), "utf8"));
    for (const clip of Object.values(source.clips)) {
      for (const frame of clip.frames ?? Object.values(clip.phases).flat()) publicFeet[frame.file] = frame.bottom_y;
    }
  }
  assert.deepEqual(publicFeet, approvedFeet, "public rain-port foot anchors");
  for (const [id, motion, ref, heights] of BOSSES) {
    const entries = [...adapter.validateManifest(croppedManifests[id], id, ref).values()];
    assert.equal(entries.length, 51, id);
    for (const height of heights) for (const foot of [0, 44]) for (const entry of entries) {
      assert.equal(entry.bottom_y, approvedFeet[entry.file], entry.file);
      const orig = adapter.originalBox(entry.bottom_y, height, foot, ref);
      const crop = adapter.croppedBox(entry, height, foot);
      assert.equal(crop.scale, height / ref, `${id} scale from original ref height`);
      assert.equal(crop.scale, orig.scale);
      assert.deepEqual([crop.sx, crop.sy, crop.sw, crop.sh], [0, 0, entry.crop.width, entry.crop.height]);
      assert.equal(crop.cropped, true);
      for (const mirrored of [false, true]) {
        const a = adapter.anchorPoint(entry, orig, mirrored);
        const b = adapter.anchorPoint(entry, crop, mirrored);
        assert.ok(Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9,
          `${id} ${entry.file} mirrored=${mirrored} anchor ${JSON.stringify(b)} vs ${JSON.stringify(a)}`);
        assert.equal(b.y, foot);
      }
      // Crop corners land on the same world rect as the same sub-rect of the original.
      const tlOrig = { x: orig.dx + entry.crop.x * orig.scale, y: orig.dy + entry.crop.y * orig.scale };
      assert.ok(Math.abs(tlOrig.x - crop.dx) < 1e-9 && Math.abs(tlOrig.y - crop.dy) < 1e-9, entry.file);
      const brOrig = { x: orig.dx + (entry.crop.x + entry.crop.width) * orig.scale, y: orig.dy + (entry.crop.y + entry.crop.height) * orig.scale };
      assert.ok(Math.abs(brOrig.x - (crop.dx + crop.dw)) < 1e-9 && Math.abs(brOrig.y - (crop.dy + crop.dh)) < 1e-9, entry.file);
      // Module box() without a crop entry stays the original full-frame box (A16 behaviour).
      const mb = motion.box({ bottom_y: entry.bottom_y }, height, foot);
      assert.deepEqual([mb.sx, mb.sy, mb.sw, mb.sh], [0, 0, 768, 576]);
    }
  }
});

test("wiring: adapter loads before motion load, serve gates cropped paths, renderers unchanged consumers", () => {
  const game = fs.readFileSync(path.join(ROOT, "js/game.js"), "utf8");
  const serve = fs.readFileSync(path.join(ROOT, "tools/serve-tilt.cjs"), "utf8");
  const renderer = fs.readFileSync(path.join(ROOT, "js/renderer.js"), "utf8");
  assert.match(game, /boss-rain-cropped-adapter\.js\?v=20261215-rain-cropped-2/);
  assert.ok(game.indexOf("boss-rain-cropped-adapter") < game.indexOf("window.TIDE_CRAB_MOTION.load()"));
  assert.match(serve, /tideCrabCroppedArt/);
  assert.match(serve, /shipwreckPrincessCroppedArt/);
  assert.equal((serve.match(/devGate\.rainCropMotion\?\.\(ref\)/g) || []).length, 2);
  assert.match(renderer, /drawImage\(tidePose\.img,box\.dx,box\.dy-foot,box\.dw,box\.dh\)/);
  assert.match(renderer, /drawImage\(princessPose\.img,box\.dx,box\.dy-foot,box\.dw,box\.dh\)/);
  assert.match(game, /spatial\.sprite\(e,e\.x,e\.y,actor\.y,tidePose\.img/);
  assert.match(game, /spatial\.sprite\(e,e\.x,e\.y,actor\.y,princessPose\.img/);
});

test("frame() swaps to cropped only with its entry; missing/mismatched crop falls back to original image+box", async () => {
  const prevLoc = globalThis.location, prevFetch = globalThis.fetch, prevImage = globalThis.Image;
  globalThis.location = url("?dev=1&bossLab=configure&tideCrab=1&shipwreckPrincess=1&rainCrop=1");
  globalThis.Image = class FakeImage {
    constructor() { this.naturalWidth = 0; this.naturalHeight = 0; }
    set src(v) { this._src = v; } get src() { return this._src; }
    async decode() {
      const file = this._src.split("/").pop().split("?")[0];
      if (this._src.includes("/cropped/")) {
        const boss = this._src.includes("shipwreck-princess") ? "shipwreck-princess" : "tide-crab";
        const e = croppedManifests[boss].frames.find(f => f.file === file);
        this.naturalWidth = e.candidate.width; this.naturalHeight = e.candidate.height;
      } else if (file.includes("rainVortex") && this._src.includes("tide-crab")) { this.naturalWidth = 1024; this.naturalHeight = 576; } // slice19: only tide-crab rainVortex widens (princess stays 768)
      else { this.naturalWidth = 768; this.naturalHeight = 576; }
    }
  };
  globalThis.fetch = async (u) => {
    const s = String(u);
    const boss = s.includes("shipwreck-princess") ? "shipwreck-princess" : "tide-crab";
    if (s.includes("cropped/motion-cropped-manifest")) return { status: 200, json: async () => croppedManifests[boss] };
    if (s.includes("motion-manifest.json")) return { status: 200, json: async () => originalManifests[boss] };
    return { status: 404, json: async () => null };
  };
  try {
    assert.equal(await crab.load(), 8);
    assert.equal(await princess.load(), 8);
    for (const [id] of BOSSES) for (const f of croppedManifests[id].frames)
      assert.ok(adapter.croppedFor(id, f.file), `${id} ${f.file} registered`);
    // Sealed princess at the A16 height (155): sharp cropped idle, same scale/pivot.
    const sealed = { type: "boss", hp: 300, shield: true, trialBoss: { id: "shipwreck-princess", height: 155 } };
    const p1 = princess.frame(sealed, 0);
    assert.equal(p1.move, "idle"); assert.equal(p1.cropped, true);
    assert.match(p1.img.src, /shipwreck-princess\/cropped\//);
    const pb = princess.box(p1, 155, 44);
    assert.equal(pb.scale, 155 / 409);
    assert.deepEqual([pb.sw, pb.sh], [p1.cropEntry.crop.width, p1.cropEntry.crop.height]);
    const pa = adapter.anchorPoint(p1.cropEntry, pb, false);
    assert.ok(Math.abs(pa.x) < 1e-9 && Math.abs(pa.y - 44) < 1e-9);
    // Released: telegraph/rainVortex also cropped.
    const released = { ...sealed, shield: false, hazard: { kind: "rainVortex", phase: "telegraph", t: 0, duration: 1 } };
    const p2 = princess.frame(released, 0);
    assert.equal(p2.move, "rainVortex"); assert.equal(p2.phase, "windup"); assert.equal(p2.cropped, true);
    // Crab sealed walking loco at its height.
    const c1 = crab.frame({ type: "boss", hp: 300, shield: true, walking: true, trialBoss: { id: "tide-crab", height: 208 } }, 0);
    assert.equal(c1.move, "walk"); assert.equal(c1.cropped, true);
    // Fallback: forget one cropped frame -> original image AND original box together.
    adapter.forget("shipwreck-princess", p1.file);
    const p3 = princess.frame(sealed, 0);
    assert.equal(p3.cropped, undefined);
    assert.doesNotMatch(p3.img.src, /\/cropped\//);
    const p3b = princess.box(p3, 155, 44);
    assert.deepEqual([p3b.sx, p3b.sy, p3b.sw, p3b.sh], [0, 0, 768, 576]);
    // Mismatch guard: a registered entry whose bottom_y differs is ignored.
    const entry = adapter.validateManifest(croppedManifests["shipwreck-princess"], "shipwreck-princess", 409).get(p1.file);
    adapter.register("shipwreck-princess", p1.file, { ...entry, bottom_y: entry.bottom_y + 1 }, { src: "fake-mismatch" });
    const p4 = princess.frame(sealed, 0);
    assert.equal(p4.cropped, undefined);
    assert.notEqual(p4.img.src, "fake-mismatch");
  } finally {
    globalThis.location = prevLoc; globalThis.fetch = prevFetch; globalThis.Image = prevImage;
  }
});
