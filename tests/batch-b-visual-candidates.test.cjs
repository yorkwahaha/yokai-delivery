'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function loadUiAndViewport(innerWidth, innerHeight) {
  const ctxMock = new Proxy(
    {
      font: '16px sans-serif',
      measureText: (txt) => ({ width: String(txt || '').length * 8 })
    },
    { get: (o, k) => (k in o ? o[k] : () => {}) }
  );
  const env = {
    innerWidth,
    innerHeight,
    devicePixelRatio: 1,
    ART: {},
    UI_THEME: 'diegetic',
    document: {
      getElementById: () => null,
      createElement: () => ({ width: 0, height: 0, getContext: () => ctxMock })
    },
    matchMedia: () => ({ matches: innerWidth <= 900, addEventListener() {} }),
    performance: { now: () => 0 }
  };
  env.window = env;
  env.globalThis = env;
  vm.createContext(env);
  for (const file of ['js/viewport.js', 'js/ui.js']) {
    vm.runInContext(fs.readFileSync(file, 'utf8'), env);
  }
  return { env, ctxMock };
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

test('Batch B candidate flag is strictly loopback DEV, limited to Stage 1-2, and never leaks to Stage 3 or public', async () => {
  const gate = require('../js/dev-mode.js');
  const { shouldUseHD2D } = await import('../js/hd2d-entry.mjs');

  for (const host of ['127.0.0.1', 'localhost', '[::1]']) {
    const port = '8857';
    const ok1 = { hostname: host, port, search: '?dev=1&bossLab=configure&batchB=1', pathname: '/' };
    assert.equal(gate.isBatchBCandidate(ok1, 'night-town'), true);
    assert.equal(gate.isBatchBCandidate(ok1, 'rain-port'), true);
    assert.equal(gate.isBatchBCandidate(ok1, 'sakura-pass'), false);
    assert.equal(gate.isUniversalBossLab(ok1), true);

    const off = { hostname: host, port, search: '?dev=1&bossLab=configure&batchB=0', pathname: '/' };
    assert.equal(gate.isBatchBCandidate(off, 'night-town'), false);
    assert.equal(gate.isBatchBCandidate(off, 'rain-port'), false);
    assert.equal(gate.isUniversalBossLab(off), true);
  }

  const hd2dPortOn = { hostname: '127.0.0.1', port: '8857', search: '?dev=1&bossLab=configure&hd2d=v07&harborMove=tsunami&batchB=1', pathname: '/' };
  assert.equal(gate.isBatchBCandidate(hd2dPortOn, 'rain-port'), true);
  assert.equal(gate.isUniversalBossLab(hd2dPortOn), true);
  assert.equal(gate.hd2dLabVersion(hd2dPortOn), 'v07');
  assert.equal(shouldUseHD2D(hd2dPortOn, gate), true);

  const oniPillarOn = { hostname: '127.0.0.1', port: '8857', search: '?dev=1&oniTest=pillar&batchB=1', pathname: '/' };
  assert.equal(gate.nightTownOniTest(oniPillarOn), 'pillar');
  assert.equal(gate.isBatchBCandidate(oniPillarOn, 'night-town'), true);

  // Reject non-loopback, public, duplicate, or Stage 3 routes
  for (const loc of [
    { hostname: 'school.example', port: '443', search: '?dev=1&batchB=1', pathname: '/' },
    { hostname: '192.168.50.107', port: '8857', search: '?dev=1&bossLab=configure&batchB=1', pathname: '/' },
    { hostname: '127.0.0.1', port: '8857', search: '?renderer=hd2d&batchB=1', pathname: '/' },
    { hostname: '127.0.0.1', port: '8857', search: '?dev=1&bossLab=configure&batchB=1&batchB=1', pathname: '/' },
    { hostname: '127.0.0.1', port: '8858', search: '?dev=1&hd2d=v08&batchB=1', pathname: '/' },
    { hostname: '127.0.0.1', port: '8858', search: '?dev=1&hd2d=v08&sakuraBoss=c3a&batchB=1', pathname: '/' },
    { hostname: '127.0.0.1', port: '8857', search: '?dev=1&stageLab=1&stage=sakura-pass&batchB=1', pathname: '/' }
  ]) {
    assert.equal(gate.isBatchBCandidate(loc, 'night-town'), false, JSON.stringify(loc));
    assert.equal(gate.isBatchBCandidate(loc, 'rain-port'), false, JSON.stringify(loc));
    assert.equal(gate.isBatchBCandidate(loc, 'sakura-pass'), false, JSON.stringify(loc));
  }
});

test('Tsunami warning arrows avoid lantern, radar, dash button and boss HP bar across 4 directions and touch sizes', () => {
  const viewports = [
    [1280, 720],
    [900, 600],
    [1024, 768],
    [844, 390]
  ];
  const expectedRot = { right: 0, left: Math.PI, down: Math.PI / 2, up: -Math.PI / 2 };

  for (const [w, h] of viewports) {
    const { env, ctxMock } = loadUiAndViewport(w, h);
    const bounds = env.VIEWPORT.hudBounds();
    const btnD = { x: bounds.right - 46 * 3, y: bounds.bottom - 46 - 24, r: 46 };
    const btnE = { x: Math.min(bounds.right - 46 - 8, btnD.x + 22), y: btnD.y - 110, r: 46 };

    for (const hasInteract of [false, true]) {
      for (const bossCount of [1, 2]) {
        for (const direction of ['right', 'left', 'down', 'up']) {
          for (const t of [0, 0.225, 0.45, 0.675, 0.89]) {
            const layout = env.UI.tsunamiWarningLayout({
              bounds,
              direction,
              t,
              btnD,
              btnE,
              hasInteract,
              hasBoss: true,
              bossCount,
              quizCount: 3,
              ctx: ctxMock
            });
            assert.ok(layout.size >= 52, `${w}x${h} ${direction}: size ${layout.size} too small`);
            assert.ok(layout.arrows.length >= 3, `${w}x${h} ${direction}: expected >= 3 arrows, got ${layout.arrows.length}`);
            const { lanternRect, radarRect, dashRect, bossBarRect, weaponRect, pickupRect } = layout.avoidRects;
            const checks = [
              ['lantern', lanternRect],
              ['radar', radarRect],
              ['dash', dashRect],
              ['bossBar', bossBarRect],
              ['weapon', weaponRect],
              ...(pickupRect ? [['pickup', pickupRect]] : [])
            ];
            for (const arrow of layout.arrows) {
              assert.equal(arrow.rotation, expectedRot[direction]);
              const box = {
                x: arrow.x - layout.size / 2,
                y: arrow.y - layout.size / 2,
                w: layout.size,
                h: layout.size
              };
              for (const [name, rect] of checks) {
                assert.equal(
                  rectsOverlap(box, rect),
                  false,
                  `${w}x${h} dir=${direction} t=${t} inter=${hasInteract} bosses=${bossCount} arrow ${JSON.stringify(box)} overlaps ${name} ${JSON.stringify(rect)}`
                );
              }
            }
          }
        }
      }
    }
  }
});

test('Tsunami timing and HARBOR_TSUNAMI collision/shelter checks remain identical', () => {
  const wave = require('../js/boss-harbor-tsunami.js');
  const building = { houseId: 'h1', x0: 480, y0: 360, x1: 640, y1: 450 };
  const view = { x0: 0, y0: 0, x1: 1280, y1: 720 };
  const h = wave.create('up', view, [building]);
  assert.equal(h.phase, 'telegraph');
  assert.ok(h.warning > 0);
  const pulse0 = wave.warningPulse({ ...h, t: 0, warningBeeps: 0 });
  assert.equal(pulse0, 0);
  const safe = wave.safeRects(h);
  assert.ok(safe.length >= 1);
});

test('Stage 1 purification spirit circle softens center via once-cached canvas, preserves outer ink and fallback', () => {
  const createdCanvases = [];
  const gradientStops = [];
  const ops = [];
  const makeCtx = () => ({
    globalCompositeOperation: 'source-over',
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    shadowColor: '',
    shadowBlur: 0,
    save() {},
    restore() {},
    translate() {},
    scale() {},
    beginPath() {},
    moveTo() {},
    bezierCurveTo() {},
    ellipse() {},
    closePath() {},
    fill() {},
    stroke() {},
    drawImage() { ops.push(['drawImage', this.globalCompositeOperation]); },
    fillRect() { ops.push(['fillRect', this.globalCompositeOperation]); },
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() {
      return {
        addColorStop(offset, color) { gradientStops.push([offset, color]); }
      };
    }
  });
  const env = {
    ART: {},
    FX: { count: (n) => n, rnd: () => 0, allowsMotion: () => true, emit() {} },
    VIEWPORT: { tiltScale: () => 0.6 },
    document: {
      createElement() {
        const c = { width: 0, height: 0, getContext: () => makeCtx() };
        createdCanvases.push(c);
        return c;
      }
    }
  };
  env.window = env;
  env.globalThis = env;
  vm.createContext(env);
  vm.runInContext(fs.readFileSync('js/skillfx.js', 'utf8'), env);
  vm.runInContext(fs.readFileSync('js/game-sanctuary-arc.js', 'utf8'), env);

  const img = { naturalWidth: 1024, naturalHeight: 1024 };
  const c1 = env.SKILLFX.softBarrierArt(img);
  const c2 = env.SKILLFX.softBarrierArt(img);
  assert.equal(c1, c2, 'softBarrierArt must reuse the same cached canvas across frames');
  assert.equal(createdCanvases.length, 1, 'must allocate at most one offscreen canvas per source image');
  assert.equal(c1.width, 1024);
  assert.equal(c1.height, 1024);
  assert.deepEqual(ops, [
    ['drawImage', 'source-over'],
    ['fillRect', 'destination-out']
  ]);
  // Outer ring (r >= 0.56) receives zero destination-out attenuation
  assert.equal(gradientStops[0][0], 0);
  assert.ok(gradientStops[0][1].includes('0.74'));
  const outerStops = gradientStops.filter(([offset]) => offset >= 0.56);
  assert.ok(outerStops.length >= 2);
  for (const [, color] of outerStops) assert.equal(color, 'rgba(0,0,0,0)');

  // Canopy arc caches soft and default separately without recreating per frame
  const targetCtx = makeCtx();
  env.YOKAI_SANCTUARY_ARC.paintLayers(targetCtx, { x: 0, y: 0, r: 290, level: 5, life: 1, maxLife: 1.8, softCenter: true }, 0.2);
  const afterFirstPaint = createdCanvases.length;
  env.YOKAI_SANCTUARY_ARC.paintLayers(targetCtx, { x: 0, y: 0, r: 290, level: 5, life: 0.9, maxLife: 1.8, softCenter: true }, 0.3);
  assert.equal(createdCanvases.length, afterFirstPaint, 'paintLayers must not allocate canvases per frame');

  // Fallback when document.createElement is unavailable
  env.document.createElement = undefined;
  const img2 = { naturalWidth: 512, naturalHeight: 512 };
  assert.equal(env.SKILLFX.softBarrierArt(img2), img2);
});

test('Stage 1 stone pillar grounded shadow uses shared Canvas/HD2D shadow architecture and keeps collision intact', () => {
  const ellipses = [];
  const ctxMock = new Proxy(
    {
      fillStyle: '',
      save() {},
      restore() {},
      beginPath() {},
      ellipse(x, y, rx, ry) { ellipses.push({ x, y, rx, ry, fillStyle: this.fillStyle }); },
      fill() {}
    },
    { get: (o, k) => (k === 'isContextLost' ? () => false : k in o ? o[k] : () => {}) }
  );
  const env = {
    innerWidth: 1280,
    innerHeight: 720,
    devicePixelRatio: 1,
    ART: {},
    document: {
      createElement: () => ({ width: 0, height: 0, getContext: () => ctxMock, addEventListener() {} }),
      addEventListener() {}
    },
    matchMedia: () => ({ matches: false, addEventListener() {} })
  };
  env.window = env;
  env.globalThis = env;
  vm.createContext(env);
  vm.runInContext(fs.readFileSync('js/viewport.js', 'utf8'), env);
  vm.runInContext(fs.readFileSync('js/renderer.js', 'utf8'), env);
  env.RENDERER.init({ width: 0, height: 0, getContext: () => ctxMock, addEventListener() {} });

  // Canvas 2D intact + broken at tilt 0.6 and 1.0
  env.VIEWPORT.setTiltScale(0.6);
  env.RENDERER.drawPillarShadow({ x: 320, y: 400, broken: false });
  assert.equal(ellipses.length, 2);
  assert.deepEqual([ellipses[0].x, ellipses[0].y, ellipses[0].rx], [320, 405, 36]);
  assert.deepEqual([ellipses[1].x, ellipses[1].y, ellipses[1].rx], [320, 405, 27]);

  env.VIEWPORT.setTiltScale(1);
  ellipses.length = 0;
  env.RENDERER.drawPillarShadow({ x: 320, y: 400, broken: true });
  assert.equal(ellipses.length, 2);
  assert.deepEqual([ellipses[0].x, ellipses[0].y, ellipses[0].rx], [320, 403, 34]);
  assert.deepEqual([ellipses[1].x, ellipses[1].y, ellipses[1].rx], [320, 403, 26]);

  // HD-2D spatial.shadow path
  env.VIEWPORT.setTiltScale(0.6);
  const spatialShadows = [];
  env.RENDERER.drawPillarShadow({ x: 500, y: 600, broken: false }, {
    shadow(x, z, rx, rz, alpha) { spatialShadows.push({ x, z, rx, rz, alpha }); }
  });
  assert.equal(spatialShadows.length, 2);
  assert.deepEqual(spatialShadows[0], { x: 500, z: 605, rx: 36, rz: 13, alpha: 0.34 });
  assert.deepEqual(spatialShadows[1], { x: 500, z: 605, rx: 27, rz: 7.5, alpha: 0.44 });

  // Invalid pillar fallback
  ellipses.length = 0;
  env.RENDERER.drawPillarShadow(null);
  env.RENDERER.drawPillarShadow({ x: NaN, y: 100 });
  assert.equal(ellipses.length, 0);

  // Pillar collision untouched
  const oniEnv = { location: { hostname: '127.0.0.1', search: '' } };
  oniEnv.window = oniEnv;
  vm.createContext(oniEnv);
  vm.runInContext(fs.readFileSync('js/night-town-oni-combat.js', 'utf8'), oniEnv);
  const boss = { x: 0, y: 0, oniPillar: { x: 200, y: 200, broken: false } };
  assert.equal(oniEnv.NIGHT_TOWN_ONI_COMBAT.blocksPlayer(boss, { x: 245, y: 200 }, 230, 200, 0), true);
  boss.oniPillar.broken = true;
  assert.equal(oniEnv.NIGHT_TOWN_ONI_COMBAT.blocksPlayer(boss, { x: 245, y: 200 }, 230, 200, 0), false);
});

test('Game wiring preserves default fallback and excludes Stage 3 sakura-pass', () => {
  const game = fs.readFileSync('js/game.js', 'utf8');
  assert.match(game, /const isBatchBCandidate = \(\) => window\.DEV_MODE\?\.isBatchBCandidate\?\.\(window\.location, STAGE\?\.id\) === true;/);
  assert.match(game, /else if\(isBatchBCandidate\(\) && typeof UI\.tsunamiWarningLayout==="function"\)/);
  assert.match(game, /const softSanctuaryCenter = STAGE\.id === "night-town" && isBatchBCandidate\(\);/);
  assert.match(game, /if\(actor\.oniPillar && STAGE\.id==="night-town" && isBatchBCandidate\(\)\) RENDERER\.drawPillarShadow\?\.\(e,spatial\);/);
  assert.match(game, /if \(STAGE\.id === "night-town" && isBatchBCandidate\(\)\) RENDERER\.drawPillarShadow\?\.\(pillar\);/);
});
