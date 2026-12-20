'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function loadRendererWithLocation(search, stageId = 'night-town') {
  const calls = { createCanvas: 0, drawImage: [], ellipse: [], fill: [], stroke: [], fillStyle: [], strokeStyle: [], shadow: [], sprites: [] };
  const makeCtx = (owner) => {
    const state = { globalAlpha: 1, globalCompositeOperation: 'source-over', filter: 'none', lineWidth: 1, fillStyle: '', strokeStyle: '' };
    return new Proxy(state, {
      get(target, prop) {
        if (prop in target) return target[prop];
        if (prop === 'canvas') return owner;
        if (prop === 'drawImage') return (img, ...args) => { calls.drawImage.push({ owner, img, alpha: target.globalAlpha, args }); };
        if (prop === 'ellipse') return (...args) => { calls.ellipse.push({ owner, fillStyle: target.fillStyle, args }); };
        if (prop === 'fill') return () => { calls.fill.push({ owner, fillStyle: target.fillStyle, op: target.globalCompositeOperation }); };
        if (prop === 'stroke') return () => { calls.stroke.push({ owner, strokeStyle: target.strokeStyle, alpha: target.globalAlpha }); };
        if (prop === 'createRadialGradient') return () => ({ addColorStop() {} });
        if (prop === 'createLinearGradient') return () => ({ addColorStop() {} });
        if (prop === 'getContextAttributes') return () => ({ alpha: true });
        if (prop === 'measureText') return () => ({ width: 40 });
        return () => {};
      },
      set(target, prop, value) {
        target[prop] = value;
        if (prop === 'fillStyle') calls.fillStyle.push(value);
        if (prop === 'strokeStyle') calls.strokeStyle.push(value);
        return true;
      }
    });
  };
  const mainCanvas = { width: 900, height: 600, style: {}, getContext() { return mainCtx; } };
  const mainCtx = makeCtx(mainCanvas);
  const createdCanvases = [];
  const env = {
    innerWidth: 900, innerHeight: 600, devicePixelRatio: 1, URLSearchParams,
    location: { hostname: '127.0.0.1', port: '8857', search, pathname: '/' },
    ART: {}, PORT_ART: {}, PORT_ENEMIES: {}, UI: { readableFont: () => '16px sans-serif', floorAnswerFont: () => '20px sans-serif', answerFontReady: () => true, fitText() {} },
    __ACTIVE_STAGE: stageId,
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    requestAnimationFrame: () => 0,
    performance: { now: () => 0 },
    document: {
      createElement(tag) {
        if (tag === 'canvas') {
          calls.createCanvas++;
          const c = { width: 0, height: 0, style: {} };
          c.getContext = () => makeCtx(c);
          createdCanvases.push(c);
          return c;
        }
        return { style: {} };
      }
    }
  };
  env.window = env;
  env.globalThis = env;
  vm.createContext(env);
  for (const file of ['js/dev-mode.js', 'js/viewport.js', 'js/renderer.js']) {
    vm.runInContext(fs.readFileSync(file, 'utf8'), env);
  }
  env.RENDERER.init(mainCanvas, mainCtx, 900, 600);
  env.RENDERER.setDepthStage(stageId);
  env.VIEWPORT.setTiltScale(0.6);
  return { env, calls, createdCanvases, mainCanvas };
}

test('Batch C candidate flag is strictly loopback DEV, S1/S2 only, and never leaks to Stage 3 or public', async () => {
  const gate = require('../js/dev-mode.js');
  const { shouldUseHD2D } = await import('../js/hd2d-entry.mjs');

  for (const host of ['127.0.0.1', 'localhost', '[::1]']) {
    const ok = { hostname: host, port: '8857', search: '?dev=1&bossLab=configure&batchC=1', pathname: '/' };
    assert.equal(gate.isBatchCCandidate(ok, 'night-town'), true);
    assert.equal(gate.isBatchCCandidate(ok, 'rain-port'), true);
    assert.equal(gate.isBatchCCandidate(ok, 'sakura-pass'), false);
    assert.equal(gate.isUniversalBossLab(ok), true);

    const both = { hostname: host, port: '8857', search: '?dev=1&bossLab=configure&batchB=1&batchC=1&hd2d=v07', pathname: '/' };
    assert.equal(gate.isBatchBCandidate(both, 'rain-port'), true);
    assert.equal(gate.isBatchCCandidate(both, 'rain-port'), true);
    assert.equal(gate.hd2dLabVersion(both), 'v07');
    assert.equal(shouldUseHD2D(both, gate), true);

    const off = { hostname: host, port: '8857', search: '?dev=1&bossLab=configure&batchC=0', pathname: '/' };
    assert.equal(gate.isBatchCCandidate(off, 'night-town'), false);
    assert.equal(gate.isBatchCCandidate(off, 'rain-port'), false);
  }

  for (const bad of [
    { hostname: 'school.example', port: '443', search: '?dev=1&batchC=1', pathname: '/' },
    { hostname: '192.168.50.107', port: '8857', search: '?dev=1&bossLab=configure&batchC=1', pathname: '/' },
    { hostname: '127.0.0.1', port: '8857', search: '?renderer=hd2d&batchC=1', pathname: '/' },
    { hostname: '127.0.0.1', port: '8857', search: '?dev=1&bossLab=configure&batchC=1&batchC=1', pathname: '/' },
    { hostname: '127.0.0.1', port: '8858', search: '?dev=1&hd2d=v08&batchC=1', pathname: '/' },
    { hostname: '127.0.0.1', port: '8858', search: '?dev=1&hd2d=v08&sakuraBoss=c3a&batchC=1', pathname: '/' },
    { hostname: '127.0.0.1', port: '8857', search: '?dev=1&stageLab=1&stage=sakura-pass&batchC=1', pathname: '/' }
  ]) {
    assert.equal(gate.isBatchCCandidate(bad, 'night-town'), false);
    assert.equal(gate.isBatchCCandidate(bad, 'rain-port'), false);
    assert.equal(gate.isBatchCCandidate(bad, 'sakura-pass'), false);
  }
});

test('C1: building occlusion fades locally near player using one reusable scratch canvas (0 per-frame creations) and HD-2D localFade uniform', () => {
  const { env, calls, createdCanvases, mainCanvas } = loadRendererWithLocation('?dev=1&bossLab=configure&batchC=1', 'night-town');
  const roof = { naturalWidth: 180, naturalHeight: 160 };
  env.ART.house_shop = roof;
  const house = { x: 200, y: 300, bType: 'house_shop' };
  const beforeCanvases = createdCanvases.length;

  // Warm up frame 0 (bakes static styled scenery once + allocates single c1OccludeScratch)
  env.RENDERER.drawHouse(house, 292, 200);
  const afterWarmup = createdCanvases.length;
  assert.ok(afterWarmup - beforeCanvases <= 2);

  // Subsequent frames must create 0 new canvases
  for (let frame = 1; frame < 6; frame++) {
    env.RENDERER.drawHouse(house, 292, 200 + frame);
  }
  assert.equal(createdCanvases.length, afterWarmup, 'zero per-frame scratch canvas allocations');
  assert.ok(calls.fill.some(f => f.op === 'destination-out'), 'uses soft radial destination-out around player');
  const mainDraws = calls.drawImage.filter(d => d.owner === mainCanvas);
  assert.ok(mainDraws.length >= 6 && mainDraws.every(d => d.alpha === 1), 'rest of building stays opaque on main canvas');

  // HD-2D portPresentation path receives localFade with UV centered on player without full-building fade
  const portEnv = loadRendererWithLocation('?dev=1&bossLab=configure&hd2d=v07&batchC=1', 'rain-port');
  const s2Img = { naturalWidth: 768, naturalHeight: 701 };
  portEnv.env.isS2ArtProdEnabled = () => true;
  portEnv.env.getS2Buildings = () => [{ id: 'building_port_teahouse', displaySize: { width: 160 }, _img: s2Img }];
  let received = null;
  portEnv.env.RENDERER.drawHouse({ x: 200, y: 300, bType: 'port_warehouse' }, 292, 200, null,
    { building_port_teahouse: s2Img }, (...args) => { received = args; });
  assert.equal(received.length, 5);
  assert.equal(received[3], 1);
  assert.ok(received[4] && received[4].strength > 0.5 && received[4].ru > 0);
});

test('C2: rain-port ambient splashes & Umibozu base water mute luminance under batchC=1 without altering warning telegraphs or safe lanes', () => {
  const off = loadRendererWithLocation('?dev=1&bossLab=configure&batchC=0', 'rain-port');
  const on = loadRendererWithLocation('?dev=1&bossLab=configure&batchC=1', 'rain-port');

  off.env.RENDERER.drawPortAtmosphereRain(off.mainCanvas.getContext('2d'), { left: 0, top: 0, width: 900, height: 600 }, 1.25);
  on.env.RENDERER.drawPortAtmosphereRain(on.mainCanvas.getContext('2d'), { left: 0, top: 0, width: 900, height: 600 }, 1.25);

  const offMaxAlpha = Math.max(...off.calls.stroke.map(s => Number((/rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)/.exec(s.strokeStyle) || [])[1] || 0)));
  const onMaxAlpha = Math.max(...on.calls.stroke.map(s => Number((/rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)/.exec(s.strokeStyle) || [])[1] || 0)));
  assert.ok(onMaxAlpha < offMaxAlpha, `muted rain alpha ${onMaxAlpha} should be < baseline ${offMaxAlpha}`);

  const offSplashCalls = [], onSplashCalls = [];
  const atlas = { naturalWidth: 1536, naturalHeight: 144 };
  off.env.RENDERER.publishPortShoreSplash({ portShoreArt: atlas, Pass: { actor: 3 }, sprite: (...a) => offSplashCalls.push(a) }, { left: -400, right: 400, top: -300, bottom: 300 }, 0, 1.0);
  on.env.RENDERER.publishPortShoreSplash({ portShoreArt: atlas, Pass: { actor: 3 }, sprite: (...a) => onSplashCalls.push(a) }, { left: -400, right: 400, top: -300, bottom: 300 }, 0, 1.0);
  if (offSplashCalls.length && onSplashCalls.length) {
    assert.ok(onSplashCalls[0][6].alpha < offSplashCalls[0][6].alpha);
    assert.equal(onSplashCalls[0][6].mutedSplash, true);
  }

  // Telegraph overlay stays identical
  const offWarn = loadRendererWithLocation('?dev=1&bossLab=configure&batchC=0', 'rain-port');
  const onWarn = loadRendererWithLocation('?dev=1&bossLab=configure&batchC=1', 'rain-port');
  const h = { kind: 'tide', phase: 'telegraph', x: 200, y: 200, angle: 0, safeOffset: 0, safeWidth: 130 };
  offWarn.env.RENDERER.drawPortBossTelegraphOverlay(offWarn.mainCanvas.getContext('2d'), h, 1.0);
  onWarn.env.RENDERER.drawPortBossTelegraphOverlay(onWarn.mainCanvas.getContext('2d'), h, 1.0);
  assert.deepEqual(onWarn.calls.stroke.map(s => s.strokeStyle), offWarn.calls.stroke.map(s => s.strokeStyle));
});

test('C3: player, monster/boss, and house contact shadows unify with B3 two-layer pillar shadow under batchC=1 and preserve defaults when off', () => {
  const off = loadRendererWithLocation('?dev=1&bossLab=configure&batchC=0', 'night-town');
  off.env.RENDERER.drawPlayerShadow({ x: 460, y: 240 }, 0, { x: 0, y: 0 });
  off.env.RENDERER.drawMonsterShadow({ type: 'boss', x: 200, y: 200 });
  off.env.RENDERER.drawHouseShadow({ x: 400, y: 240, bType: 'house_shop' });
  assert.equal(off.calls.ellipse.length, 3, 'baseline keeps single-layer shadow ellipses');

  const on = loadRendererWithLocation('?dev=1&bossLab=configure&batchC=1', 'night-town');
  on.env.RENDERER.drawPillarShadow({ x: 100, y: 100 });
  const pillarStyles = on.calls.ellipse.map(e => e.fillStyle);
  on.calls.ellipse.length = 0;

  on.env.RENDERER.drawPlayerShadow({ x: 460, y: 240 }, 0, { x: 0, y: 0 });
  assert.deepEqual(on.calls.ellipse.map(e => e.fillStyle), pillarStyles, 'player shadow matches B3 pillar shadow palette & 2 layers');
  on.calls.ellipse.length = 0;

  on.env.RENDERER.drawMonsterShadow({ type: 'boss', x: 200, y: 200 });
  assert.deepEqual(on.calls.ellipse.map(e => e.fillStyle), pillarStyles, 'boss shadow matches B3 pillar shadow palette & 2 layers');
  on.calls.ellipse.length = 0;

  on.env.RENDERER.drawHouseShadow({ x: 400, y: 240, bType: 'house_shop' });
  assert.deepEqual(on.calls.ellipse.map(e => e.fillStyle), pillarStyles, 'house shadow matches B3 pillar shadow palette & 2 layers');

  // HD-2D spatial shadow path also emits 2 layers (.34, .44)
  const spatialShadows = [];
  on.env.RENDERER.drawB3ContactShadow(100, 100, 36, 13, 27, 7.5, { shadow: (...args) => spatialShadows.push(args) });
  assert.deepEqual(spatialShadows.map(s => s[4]), [0.34, 0.44]);
});
