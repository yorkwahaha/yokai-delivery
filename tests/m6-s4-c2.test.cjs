'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');

test('C2 qualified arms stay DEV-gated default OFF and exclude failed light skip', () => {
  const world = read('js/hd2d/world.mjs');
  const runtime = read('js/hd2d/runtime.mjs');
  const panel = read('js/port-performance.js');
  assert.match(world, /let c2HazeOn = false/);
  assert.match(world, /let c2ProtectOn = false/);
  assert.match(world, /let c2FrontOn = false/);
  assert.match(world, /c2HazeAfter===true/);
  assert.match(world, /#include <alphatest_fragment>/);
  assert.match(world, /flat varying float vProtect/);
  assert.match(world, /mat\.shadowSide = T\.DoubleSide/);
  assert.match(world, /row\.kind==='scenery' && c2FrontOn/);
  assert.doesNotMatch(world, /uPointMask/);
  assert.doesNotMatch(world, /c2LightSkip/);
  assert.match(runtime, /setC2Combo\(on\)/);
  assert.match(runtime, /oracleC2Combo\(\)/);
  assert.match(runtime, /c2Proof\(\)/);
  assert.match(panel, /S4 C2 scenery shader 無損 A\/B\/A/);
  assert.match(panel, /win\("warmup",90000,false,true\)/);
  assert.match(panel, /m6c2-v1/);
  assert.match(panel, /excluded:\["point-light-skip"\]/);
});

test('C2 haze keeps localFade before alphatest and only moves RGB mix', () => {
  const world = read('js/hd2d/world.mjs');
  const start = world.indexOf('function sceneryMaterial');
  const end = world.indexOf('function emberMaterial', start);
  const src = world.slice(start, end);
  assert.match(src, /localFade still writes alpha before alphatest/);
  const after = src.slice(src.indexOf('c2HazeAfter===true'));
  assert.ok(after.indexOf('${fade}') < after.indexOf('#include <alphatest_fragment>'));
  assert.ok(after.indexOf('#include <alphatest_fragment>') < after.indexOf('${hazeMix}'));
});
