'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const cam = { x: 1000, z: 1000, width: 900, height: 600 };
const row = (over = {}) => ({ x: 1000, z: 1000, pass: 5, kind: 'scenery',
  box: { dw: 100, dh: 100 }, ...over });

test('solidOutsideMainView uses full dh and a conservative 2-unit pad', async () => {
  const { solidOutsideMainView, SOLID_MAIN_VIEW_PAD, spriteOutsideView, C, K, FLOOR_CLEARANCE } = await import('../js/hd2d/contract.mjs');
  assert.equal(SOLID_MAIN_VIEW_PAD, 2);
  assert.equal(solidOutsideMainView(row(), cam), false, 'centred solid');
  // Far right: fully outside even with the 2-unit pad.
  assert.equal(solidOutsideMainView(row({ x: 1000 + 450 + 80 }), cam), true);
  // Tall bamboo whose foot is below the view but whose crown still enters:
  // must stay inside. dh is required; a foot-only test would drop it.
  const tall = row({ z: 1000 + 520, box: { dw: 198, dh: 645 } });
  assert.equal(solidOutsideMainView(tall, cam), false, 'bottom-edge tall bamboo crown');
  const dh = 645;
  const footOnly = spriteOutsideView(tall.x, FLOOR_CLEARANCE, tall.z,
    198, 0, 0, 0, 0, 0, { ...cam, width: cam.width + 4, height: cam.height + 4 });
  assert.equal(footOnly, true, 'foot-only test would wrongly drop the tall bamboo');
  // Left/right edges with pad: just inside stays, far outside goes.
  assert.equal(solidOutsideMainView(row({ x: 1000 - 450 + 10, box: { dw: 40, dh: 80 } }), cam), false);
  assert.equal(solidOutsideMainView(row({ x: 1000 + 450 + 40, box: { dw: 40, dh: 80 } }), cam), true);
  void C; void K;
});

test('solidOutsideMainView never skips terrain or malformed rows', async () => {
  const { solidOutsideMainView } = await import('../js/hd2d/contract.mjs');
  const far = { x: 10000, z: 10000 };
  assert.equal(solidOutsideMainView(row({ ...far, pass: 0, kind: 'terrain' }), cam), false);
  assert.equal(solidOutsideMainView(row({ ...far, box: { dw: 0, dh: 100 } }), cam), false);
  assert.equal(solidOutsideMainView(row({ ...far, box: null }), cam), false);
  assert.equal(solidOutsideMainView(null, cam), false);
});

test('C1a skip is DEV-gated default OFF and is not cull/instancing/routePropMargin', () => {
  const world = read('js/hd2d/world.mjs');
  const runtime = read('js/hd2d/runtime.mjs');
  const game = read('js/game.js');
  assert.match(world, /solidOutsideMainView/);
  assert.match(world, /let c1aOn = false/);
  assert.match(world, /const skipMain = c1aOn && outsideMain/);
  assert.match(world, /mesh\.layers\.set\(C1A_SHADOW_LAYER\)/);
  assert.match(world, /if \(!skipMain\)/);
  assert.match(world, /sun\.shadow\.camera\.layers\.enable\(C1A_SHADOW_LAYER\)/);
  assert.doesNotMatch(world, /InstancedMesh/);
  assert.match(runtime, /setC1aSkip\(on\)/);
  assert.match(runtime, /oracleC1a\(\)/);
  assert.match(runtime, /sceneryIsoDev:bambooBrEntry&&window\.DEV_MODE\?\.isBambooLanHd/);
  assert.match(game, /routePropMargin = STAGE\.id === "snow-temple" \? 270 : STAGE\.id === "hyakki-kyoto" \? 390 : 650/);
});

test('C1b canonical shadowKey is DEV-gated default OFF and independent of C1a', () => {
  const world = read('js/hd2d/world.mjs');
  const runtime = read('js/hd2d/runtime.mjs');
  assert.match(world, /let c1bOn = false/);
  assert.match(world, /if \(c1bOn\) shadowKeys\.push\(row\.key\)/);
  assert.match(world, /shadowKeys\.sort\(\)/);
  assert.match(runtime, /setC1bSkip\(on\)/);
  assert.match(runtime, /oracleC1b\(\)/);
  const panel = read('js/port-performance.js');
  assert.match(panel, /S4 C1a 畫外 solid 不斷批 A\/B\/A/);
  assert.match(panel, /S4 C1b shadowKey 正規化 A\/B\/A/);
  assert.match(panel, /win\("warmup",90000,false,true\)/);
  assert.match(panel, /if \(bambooLanPerf\) panelBody\.append\(m6v1Toggle, m6v1, m6v1c1a\)/);
  assert.doesNotMatch(panel, /panelBody\.append\([^)]*m6c1b/);
  assert.doesNotMatch(panel, /panelBody\.append\([^)]*m6c2/);
});

test('C1b oracle takes a natural cache hit before forcing a same-frame refresh', () => {
  const world = read('js/hd2d/world.mjs');
  const start = world.indexOf('oracleC1b()');
  const end = world.indexOf('setC1aSkip(on)', start);
  assert.ok(start > 0 && end > start);
  const oracle = world.slice(start, end);
  assert.match(oracle, /c1b-not-on/);
  assert.match(oracle, /do not[\s\S]*flush the shadow map first|Do not[\s\S]*flush the shadow map/);
  const hitAt = oracle.indexOf('const hitCounters = draw()');
  const forceAt = oracle.indexOf('renderer.shadowMap.needsUpdate = true');
  assert.ok(hitAt > 0 && forceAt > hitAt, 'natural cache-hit redraw happens before forced refresh');
  assert.doesNotMatch(oracle.slice(0, hitAt), /needsUpdate = true/);
  assert.match(oracle, /oracleSuppressShadowRefresh = true/);
  assert.match(oracle, /oracleReverseShadowOrder = true/);
  assert.match(oracle, /cacheVsForced/);
  assert.match(oracle, /stale/);
  assert.match(oracle, /orderChange/);
});

test('C1 panel records strict fixture gates, C1b shadowRefresh, and mutex reset', () => {
  const panel = read('js/port-performance.js');
  const start = panel.indexOf('const startC1=(arm,button,caption)=>');
  const end = panel.indexOf('m6c1a.addEventListener("click"', start);
  assert.ok(start > 0 && end > start);
  const src = panel.slice(start, end);
  assert.match(src, /st\?\.enemies===81/);
  assert.match(src, /st\?\.perfStress\?\.tagged===81/);
  assert.match(src, /bosses===1/);
  assert.match(src, /fixtureGems===512/);
  assert.match(src, /cfg\?\.skillSet==="preset"/);
  assert.match(src, /gems:512,rank:5/);
  assert.match(src, /samples!==0/);
  assert.match(src, /lossDelta===0/);
  assert.match(src, /yokai-hd2d-s4br-bamboo-maze-lan-v1/);
  assert.match(panel, /C1_TOUCH_BUDGET=100663296/);
  assert.match(src, /status:"unknown"/);
  assert.match(src, /withinReportedBudget/);
  assert.match(src, /withinTouch96/);
  assert.match(src, /shadowRefresh/);
  assert.match(src, /fpsNotCorrectness:true/);
  assert.match(src, /C1a／C1b 互斥/);
  assert.match(src, /setC1aSkip\?\.\(false\); hdOf\(\)\?\.setC1bSkip\?\.\(false\)/);
  assert.match(src, /m6c1a-v2/);
  assert.match(src, /m6c1b-v2/);
  assert.match(src, /visibilitychange/);
  const runtime = read('js/hd2d/runtime.mjs');
  assert.match(runtime, /shadowRefresh:lastCounters\?\.shadowRefresh===true/);
  assert.match(runtime, /textureBudget:lastCounters\?\.textureBudget\?\?null/);
});

test('m6-s4-c1a is registered in the current regression lane', () => {
  const runner = read('tools/run-tests.cjs');
  assert.match(runner, /'m6-s4-c1a\.test\.cjs',/);
});
