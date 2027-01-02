"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { loadGame } = require("./helpers/game-runtime.cjs");
const dev = require("../js/dev-mode.js");

function runBossMovement(g, boss, ticks) {
  let blockedFrames = 0;
  const trace = [];
  for (let i = 0; i < ticks; i++) {
    g.update(1 / 60);
    if (g.blocked(boss.x, boss.y, 16)) blockedFrames++;
    trace.push({ tick: i, x: boss.x, y: boss.y });
  }
  return { blockedFrames, trace };
}

test("night-town sealed boss ignores visual foot offset on path waypoints and rounds building", () => {
  const g = loadGame({
    stage: "night-town",
    seed: 123,
    location: { hostname: "127.0.0.1", search: "" }
  });
  g.startRun();
  g.stopSpawns();
  g.clearOrders();
  g.clearEnemies();

  g.placeAt(-411, -426.667);
  g.update(1 / 60);

  const house = g.housesNow().find(h => h.id === "night-town:-1,-1:0");
  assert.ok(house, "expected night-town:-1,-1:0 to be loaded");
  assert.equal(g.blocked(house.x, house.y, 16), true, "house solid must block direct path");

  const boss = {
    x: -949,
    y: -500,
    type: "boss",
    hp: 400,
    max: 400,
    speed: 58,
    shield: true,
    quizClosed: true,
    introduced: true,
    word: house.word,
    attackCd: Infinity,
    flash: 0,
    wob: 0,
    stageId: "night-town"
  };
  g.snapshot().enemies.push(boss);

  const { blockedFrames, trace } = runBossMovement(g, boss, 600);
  assert.equal(blockedFrames, 0, "boss must never enter blocked solid terrain");
  assert.ok(trace.some(p => p.y > -495 + 16), "boss must route below wall.y1 + 16");
  assert.ok(trace.some(p => p.x > -661 + 16), "boss must pass beyond wall.x1 + 16");
  assert.ok(
    Math.hypot(boss.x - (-422), boss.y - (-470)) < 2.5,
    `expected sealed boss to reach ~(-422, -470), got (${boss.x.toFixed(2)}, ${boss.y.toFixed(2)})`
  );
  const footGap = Math.hypot(boss.x - (-411), boss.y + 44 / 0.6 - (-426.667));
  assert.ok(footGap <= 64, `expected foot distance <= 64, got ${footGap.toFixed(2)}`);
});

test("night-town sealed boss fixture seed123 clears wall within 420 ticks", () => {
  const g = loadGame({
    stage: "night-town",
    seed: 123,
    location: { hostname: "127.0.0.1", search: "" }
  });
  g.startRun();
  g.stopSpawns();
  g.clearOrders();
  g.clearEnemies();

  const wall = { x0: -757, y0: -565, x1: -661, y1: -495 };
  g.placeAt(wall.x1 + 250, wall.y1 - 5 + 44 / 0.6);
  g.update(1 / 60);

  const house = g.housesNow().find(h => h.id === "night-town:-1,-1:0");
  assert.ok(house, "expected night-town:-1,-1:0");

  const boss = {
    x: wall.x0 - 192,
    y: wall.y1 - 5,
    type: "boss",
    hp: 400,
    max: 400,
    speed: 58,
    shield: true,
    quizClosed: true,
    introduced: true,
    word: house.word,
    attackCd: Infinity,
    flash: 0,
    wob: 0,
    stageId: "night-town"
  };
  g.snapshot().enemies.push(boss);

  const { blockedFrames, trace } = runBossMovement(g, boss, 420);
  assert.equal(blockedFrames, 0);
  assert.ok(trace.some(p => p.y > wall.y1 + 16), "expected boss to pass below y1 + 16");
  assert.ok(trace.some(p => p.x > wall.x1 + 16), "expected boss to pass beyond x1 + 16");
});

test("rain-port sealed boss preserves formal straight approach and detours only in isolated V0.7 DEV candidate", () => {
  const scenarios = [
    {
      name: "formal",
      location: { hostname: "127.0.0.1", search: "" },
      expectDetour: false
    },
    {
      name: "non-v07 dev",
      location: { hostname: "127.0.0.1", port: "8856", search: "?dev=1&stage=rain-port", pathname: "/" },
      expectDetour: false
    },
    {
      name: "v07 isolated candidate",
      location: { hostname: "127.0.0.1", port: "8857", search: "?dev=1&hd2d=v07", pathname: "/" },
      expectDetour: true
    }
  ];

  assert.equal(dev.hd2dLabVersion({ hostname: "127.0.0.1", port: "8858", search: "?dev=1&hd2d=v08", pathname: "/" }), "v08");

  for (const sc of scenarios) {
    const g = loadGame({ stage: "rain-port", seed: 123, location: sc.location });
    g.startRun();
    g.stopSpawns();
    g.clearOrders();
    g.clearEnemies();

    g.placeAt(309.9, 507.5);
    g.update(1 / 60);
    // Dismiss pickup tutorial if opened under v07 isolated tutorial storage key.
    g.events.keydown?.({ key: "Escape", code: "Escape", preventDefault() {} });

    const house = g.housesNow().find(h => h.id === "rain-port:-1,0:1");
    assert.ok(house, sc.name + ": expected rain-port:-1,0:1");

    const boss = {
      x: -333.1,
      y: 507.5,
      type: "boss",
      hp: 400,
      max: 400,
      speed: 90,
      shield: true,
      quizClosed: true,
      introduced: true,
      word: house.word,
      attackCd: Infinity,
      flash: 0,
      wob: 0,
      stageId: "rain-port"
    };
    g.snapshot().enemies.push(boss);

    const { blockedFrames, trace } = runBossMovement(g, boss, 600);
    assert.equal(blockedFrames, 0, sc.name + ": boss must stay out of solids");

    if (!sc.expectDetour) {
      assert.ok(boss.x < -150, `${sc.name}: expected formal sealed boss to stay blocked left of wall, got x=${boss.x}`);
      assert.ok(Math.abs(boss.y - 507.5) < 2, `${sc.name}: expected straight line y, got y=${boss.y}`);
    } else {
      assert.ok(trace.some(p => p.x > 59.9 + 16), "v07: expected boss to bypass wall.x1 + 16");
      assert.ok(
        Math.hypot(boss.x - 250, boss.y - 492) < 5,
        `v07: expected boss to reach ~(250, 492), got (${boss.x.toFixed(2)}, ${boss.y.toFixed(2)})`
      );
      const gap = Math.hypot(boss.x - 309.9, boss.y - 507.5);
      assert.ok(gap <= 64 && gap >= 58, `v07: expected standoff ~62, got ${gap.toFixed(2)}`);
    }
  }
});

test("night-town HD-2D reuses Rain Port sprite caches for ofuda, ofuda-debris and needle across Stage 3 and legacy renderer URLs", () => {
  function mountMockSpatial(g) {
    const sprites = [];
    const paints = [];
    const drawImages = [];
    const canvases = [];
    const noop = () => {};
    const gradient = { addColorStop() {} };
    g.env.document.createElement = tag => {
      assert.equal(tag, "canvas");
      const c = {
        width: 0,
        height: 0,
        getContext() {
          return new Proxy({
            setTransform: noop,
            createLinearGradient: () => gradient,
            createRadialGradient: () => gradient,
            measureText: () => ({ width: 20 })
          }, { get: (o, k) => o[k] || noop });
        }
      };
      canvases.push(c);
      return c;
    };

    const sink = {
      Pass: { floor: 0, decal: 1, shadow: 2, actor: 3, gem: 4, air: 5, warning: 6 },
      sprite(owner, x, z, depth, image, box, opts = {}) {
        sprites.push({ kind: opts.kind, image, box, opts, x, z, depth });
      },
      paint(name, pass, owner, x, z, depth, rect, draw, phase) {
        paints.push({ name, pass, phase, x, z, depth });
      },
      drawImages(kind, pass, depth, draw, phase) {
        drawImages.push({ kind, pass, phase, depth });
      },
      shadow: noop,
      tile: noop,
      bossCrop: () => null,
      iceTrailCrop: () => undefined,
      unsupported: noop
    };

    const frames = [];
    g.env.HD2D_V04R = {
      visualRandom: () => 0.5,
      updateTiming: noop,
      idle: noop,
      skill: noop,
      pillarSampleTime: () => 0,
      pillarRevision: () => null,
      draw(stage, k, cam, shake, view, state, collect) {
        const startSprites = sprites.length;
        const startPaints = paints.length;
        collect(sink);
        frames.push({
          stage,
          sprites: sprites.slice(startSprites),
          paints: paints.slice(startPaints)
        });
      }
    };
    return { sprites, paints, drawImages, frames, canvases };
  }

  function primeArt(g, ready = true) {
    const ofudaImg = ready ? { naturalWidth: 128, naturalHeight: 128, src: "assets/img/ofuda_projectile.webp" } : null;
    const needleIce = ready ? { naturalWidth: 128, naturalHeight: 128, currentSrc: "assets/img/needle_ice.webp", src: "assets/img/needle_ice.webp" } : null;
    const needleHama = ready ? { naturalWidth: 128, naturalHeight: 128, currentSrc: "assets/img/needle_hama.webp", src: "assets/img/needle_hama.webp" } : null;
    g.env.ofudaRasterArt = kind => (kind === "main" ? ofudaImg : null);
    g.env.ART = g.env.ART || {};
    g.env.ART.needle_ice_ukiyoe = needleIce;
    g.env.ART.needle_hama_ukiyoe = needleHama;
    return { ofudaImg, needleIce, needleHama };
  }

  // 1. Stage 1 (night-town) with ready rasters uses spatial.sprite cache path
  {
    const g = loadGame({ stage: "night-town", seed: 7, location: { hostname: "127.0.0.1", search: "" } });
    const mock = mountMockSpatial(g);
    const { ofudaImg } = primeArt(g, true);
    g.startRun();
    g.stopSpawns();
    g.clearOrders();
    g.clearEnemies();
    g.placeAt(1350, 900);
    g.setWeaponRank("boom", 5);
    g.setWeaponRank("needle", 5);
    g.armWeapons();

    const p = g.snapshot();
    g.snapshot().enemies.push({
      x: p.x + 90,
      y: p.y,
      type: "tank",
      hp: 9999,
      max: 9999,
      speed: 0,
      flash: 0,
      wob: 0
    });

    // Step enough frames so boom fires, hits to spawn boomLv5BurstFx, and needles fly across multiple angles.
    let sawOfuda = false, sawDebris = false, sawNeedle = false;
    for (let i = 0; i < 120; i++) {
      g.stepFrame(16.7);
      const last = mock.frames.at(-1);
      if (!last) continue;
      if (last.sprites.some(s => s.kind === "ofuda")) sawOfuda = true;
      if (last.sprites.some(s => s.kind === "ofuda-debris")) sawDebris = true;
      if (last.sprites.some(s => s.kind === "needle")) sawNeedle = true;
    }

    assert.ok(sawOfuda, "Stage 1 HD-2D must emit cached ofuda sprites");
    assert.ok(sawDebris, "Stage 1 HD-2D must emit cached ofuda-debris atlas sprites");
    assert.ok(sawNeedle, "Stage 1 HD-2D must emit cached needle sprites");

    const paintedKinds = new Set(mock.paints.map(x => x.name));
    assert.equal(paintedKinds.has("ofuda"), false, "Stage 1 must not dynamically paint ofuda when raster is ready");
    assert.equal(paintedKinds.has("ofuda-debris"), false, "Stage 1 must not dynamically paint ofuda-debris");
    assert.equal(paintedKinds.has("needle"), false, "Stage 1 must not dynamically paint needle when sprite cache is ready");

    const ofudaSprites = mock.sprites.filter(s => s.kind === "ofuda");
    assert.ok(ofudaSprites.every(s => s.image === ofudaImg), "ofuda sprite reuses loaded main raster");

    const debrisImages = new Set(mock.sprites.filter(s => s.kind === "ofuda-debris").map(s => s.image));
    assert.equal(debrisImages.size, 1, "ofuda-debris must reuse a single cached atlas canvas");

    const needleImages = new Set(mock.sprites.filter(s => s.kind === "needle").map(s => s.image));
    assert.equal(needleImages.size, 1, "Lv5 needle must reuse a single cached sprite canvas across frames/angles");
  }

  // 2. Missing raster art safely falls back to spatial.paint without throwing
  {
    const g = loadGame({ stage: "night-town", seed: 7, location: { hostname: "127.0.0.1", search: "" } });
    const mock = mountMockSpatial(g);
    primeArt(g, false);
    g.startRun();
    g.stopSpawns();
    g.clearOrders();
    g.clearEnemies();
    g.placeAt(1350, 900);
    g.setWeaponRank("boom", 3);
    g.setWeaponRank("needle", 4);
    g.armWeapons();
    const p = g.snapshot();
    g.snapshot().enemies.push({ x: p.x + 90, y: p.y, type: "tank", hp: 9999, max: 9999, speed: 0, flash: 0, wob: 0 });
    for (let i = 0; i < 60; i++) g.stepFrame(16.7);
    const paintedKinds = new Set(mock.paints.map(x => x.name));
    assert.ok(paintedKinds.has("ofuda"), "missing ofuda art falls back to spatial.paint");
    assert.ok(paintedKinds.has("needle"), "missing needle art falls back to spatial.paint");
  }

  // 3. Stage 3 (sakura-pass) keeps its existing path untouched
  {
    const g = loadGame({
      stage: "sakura-pass",
      seed: 7,
      location: { hostname: "127.0.0.1", port: "8858", search: "?dev=1&hd2d=v08", pathname: "/" }
    });
    const mock = mountMockSpatial(g);
    primeArt(g, true);
    g.startRun();
    g.stopSpawns();
    g.clearOrders();
    g.clearEnemies();
    g.events.keydown?.({ key: "Escape", code: "Escape", preventDefault() {} });
    g.placeAt(1350, 900);
    g.setWeaponRank("boom", 5);
    g.setWeaponRank("needle", 5);
    g.armWeapons();
    const p = g.snapshot();
    g.snapshot().enemies.push({ x: p.x + 90, y: p.y, type: "tank", hp: 9999, max: 9999, speed: 0, flash: 0, wob: 0 });
    for (let i = 0; i < 60; i++) g.stepFrame(16.7);
    // M6-09B: sakura-pass now joins the Stage 1/2 reuse path (accepted);
    // this assertion previously expected exclusion and was not synced then.
    assert.equal(mock.sprites.some(s => s.kind === "needle" || s.kind === "ofuda" || s.kind === "ofuda-debris"), true,
      "Stage 3 must use the shared skill sprite cache branch (M6-09B)");
  }

  // 4. The old renderer URL still submits HD projectiles.
  {
    const g = loadGame({ stage: "night-town", seed: 7, location: { hostname: "127.0.0.1", search: "?renderer=canvas" } });
    const mock = mountMockSpatial(g);
    primeArt(g, true);
    g.startRun();
    g.stopSpawns();
    g.clearOrders();
    g.clearEnemies();
    g.placeAt(1350, 900);
    g.setWeaponRank("boom", 5);
    g.setWeaponRank("needle", 5);
    g.armWeapons();
    const p = g.snapshot();
    g.snapshot().enemies.push({ x: p.x + 90, y: p.y, type: "tank", hp: 9999, max: 9999, speed: 0, flash: 0, wob: 0 });
    for (let i = 0; i < 60; i++) g.stepFrame(16.7);
    assert.ok(mock.sprites.some(s=>s.kind==="needle"));
    assert.equal(g.snapshot().state, "play");
  }
});
