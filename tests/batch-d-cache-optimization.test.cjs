'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function loadSkillFx() {
  const calls = [];
  const makeCtx = () => new Proxy({ globalAlpha: 1, globalCompositeOperation: 'source-over', lineWidth: 1, fillStyle: '', strokeStyle: '' }, {
    get(t, p) {
      if (p in t) return t[p];
      if (p === 'drawImage') return (...a) => calls.push({ op: 'drawImage', alpha: t.globalAlpha, args: a });
      return () => {};
    }
  });
  const env = {
    ART: {},
    FX: {
      count: n => n, rnd: (a, b) => (a + b) / 2, allowsMotion: () => true,
      emit() {}, glow() {}
    },
    VIEWPORT: {
      tiltScale: () => 0.6,
      upright: (c, x, y, fn) => fn()
    },
    ofudaRasterArt: kind => kind === 'max' ? { naturalWidth: 256, naturalHeight: 256 } : null,
    document: { createElement: () => ({ width: 0, height: 0, getContext: () => makeCtx() }) }
  };
  env.window = env; env.globalThis = env;
  vm.createContext(env);
  vm.runInContext(fs.readFileSync('js/skillfx.js', 'utf8'), env);
  return { env, ctx: makeCtx(), calls };
}

test('D1: drawArtFx routes ofudaImpact via emit sprite path when present.ofuda is provided and preserves Canvas fallback', () => {
  const { env, ctx, calls } = loadSkillFx();
  env.SKILLFX.play('boom', 'hit', 5, { x: 300, y: 400, r: 150, target: { x: 300, y: 400 } });

  const emitted = [];
  const rasterFallbacks = [];
  env.SKILLFX.drawArtFx(ctx, false, null, false, {
    ofuda(p, img, data) { emitted.push({ p, img, data }); },
    images() {},
    raster(p) { rasterFallbacks.push(p); },
    thunder() {}
  });
  assert.equal(emitted.length, 1, 'ofudaImpact should emit directly as sprite without dynamic raster');
  assert.equal(rasterFallbacks.length, 0, 'must not fall back to spatial.paint("skill-art")');
  assert.equal(emitted[0].img.naturalWidth, 256);
  assert.ok(emitted[0].data.w > 0 && emitted[0].data.a > 0);
  assert.equal(emitted[0].data.y, 400 - 40);

  // Canvas fallback when present=null still draws onto ctx
  calls.length = 0;
  env.SKILLFX.drawArtFx(ctx, false, null, false, null);
  assert.equal(calls.filter(c => c.op === 'drawImage').length, 1);
});

test('D2: spatialPlayerNeedsSheet skips sheet when shield blink is inactive (S1/S2) and preserves Stage 3', () => {
  const env = {
    innerWidth: 900, innerHeight: 600, devicePixelRatio: 1,
    ART: {}, PORT_ART: {}, UI: { readableFont: () => '16px sans-serif', fitText() {} },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    performance: { now: () => 1000 },
    document: { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => new Proxy({}, { get: (o, k) => k in o ? o[k] : () => {} }) }) }
  };
  env.window = env; env.globalThis = env;
  vm.createContext(env);
  for (const file of ['js/viewport.js', 'js/renderer.js']) {
    vm.runInContext(fs.readFileSync(file, 'utf8'), env);
  }
  const c = env.document.createElement('canvas');
  env.RENDERER.init(c, c.getContext('2d'), 900, 600);
  env.RENDERER.setDepthStage('night-town');

  // At t=1000ms, 1000 % 2000 >= 340 -> blink off, no sheet needed
  assert.equal(env.RENDERER.spatialPlayerNeedsSheet(false, 2), false);
  // Dash still needs sheet
  assert.equal(env.RENDERER.spatialPlayerNeedsSheet(true, 2), true);
  // At t=2100ms, 2100 % 2000 = 100 < 340 -> blink on, needs sheet
  env.performance.now = () => 2100;
  assert.equal(env.RENDERER.spatialPlayerNeedsSheet(false, 2), true);
  // Stage 3 sakura-pass keeps original behavior untouched
  env.RENDERER.setDepthStage('sakura-pass');
  env.performance.now = () => 1000;
  assert.equal(env.RENDERER.spatialPlayerNeedsSheet(false, 2), true);
});

test('D1/D2: runtime.mjs bounds mis-badge cache and game.js excludes Stage 3 sakura-pass from D1/D2 optimizations', () => {
  const runtimeSrc = fs.readFileSync('js/hd2d/runtime.mjs', 'utf8');
  assert.match(runtimeSrc, /cacheKey\.startsWith\('mis-badge:'\)[\s\S]*badgeKeys >= 32/);
  const gameSrc = fs.readFileSync('js/game.js', 'utf8');
  // M6-17: ofuda impact now uses the shared GPU-parameter present on every
  // HD-2D stage; only the mis-badge/freeze exclusions above remain sakura-only.
  assert.match(gameSrc, /ofuda: \(p,image,data\) => \{/);
  assert.doesNotMatch(gameSrc, /ofuda:\s*!sakuraStage/);
  assert.match(gameSrc, /!sakuraStage && e\.type==="mis" && e\.w/);
  assert.match(gameSrc, /!sakuraStage && e\.freezeT>0/);
});
