'use strict';
// M5-44 lock-in: hazard warning sheets must repaint on quantized inputs
// only (30Hz), never on raw per-frame time/position. Source-contract tests
// in the established style of batch-d-cache-optimization.test.cjs; they
// guard the quantization, they do not measure iPad FPS (headless software
// rendering does not represent a device).
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');

const game = read('js/game.js');
const runtime = read('js/hd2d/runtime.mjs');

test('M5-44 generic hazard revision quantizes animated inputs to 30Hz', () => {
  const start = game.indexOf('// M5-44: quantize animated inputs to 30Hz so the warning sheet');
  assert.ok(start > 0, 'generic hazard 30Hz quantization present');
  const snippet = game.slice(start, start + 420);
  assert.match(snippet, /Math\.round\(\(h\.t\|\|0\)\*30\)/, 'h.t quantized to 30Hz');
  assert.match(snippet, /Math\.round\(\(h\.angle\|\|0\)\*30\)/, 'angle quantized to 30Hz');
  assert.match(snippet, /Math\.round\(h\.x\/4\)/, 'x quantized to 4 world units');
  assert.match(snippet, /Math\.round\(h\.y\/4\)/, 'y quantized to 4 world units');
  assert.match(snippet, /Math\.round\(elapsed\*30\)/, 'elapsed quantized to 30Hz (pulse painters need it)');
  assert.doesNotMatch(snippet, /Math\.round\(h\.t\*30\)/, 'fallback branch does not use unguarded h.t');
});

test('M5-44 slam hazard revision also quantizes h.t to 30Hz', () => {
  assert.match(game, /hazardRevision=\["slam",h\.phase,Math\.round\(h\.t\*30\),h\.x,h\.y,h\.r,h\.duration\]\.join\(":"\);/);
});

test('M5-44 port-hazard flush quantizes revision inputs to 30Hz', () => {
  const start = game.indexOf('// M5-44: quantize animated inputs to 30Hz (sheet repaints at most');
  assert.ok(start > 0, 'port-hazard 30Hz quantization present');
  const snippet = game.slice(start, start + 620);
  assert.match(snippet, /Math\.round\(\(h\.t\|\|0\)\*30\)/);
  assert.match(snippet, /Math\.round\(h\.x\/4\)/);
  assert.match(snippet, /Math\.round\(h\.y\/4\)/);
  assert.match(snippet, /Math\.round\(\(h\.angle\|\|0\)\*30\)/);
  assert.match(snippet, /Math\.round\(\(picture\.fade\|\|0\)\*30\)/);
  assert.match(snippet, /Math\.round\(visualElapsed\*30\)/);
});

test('M5-44 port-hazard hitsTile tests rainVortex vortexes, not a fixed 800 radius', () => {
  const start = game.indexOf('const hitsTile=({h,picture},tx,ty,tw,th)=>');
  assert.ok(start > 0, 'hitsTile present');
  const snippet = game.slice(start, start + 1200);
  assert.match(snippet, /h\.kind==='rainVortex' && Array\.isArray\(h\.vortexes\) && h\.vortexes\.length/,
    'vortex-aware branch present');
  assert.match(snippet, /v\.hitRadius/, 'uses per-vortex hitRadius when finite');
  assert.match(snippet, /\(v\.r\|\|32\)\+20\)\*1\.2/, 'covers the 1.2x visual radius of every vortex painter');
  // Fallback for vortex-less hazards must keep the conservative 800 radius.
  assert.match(snippet, /h\.kind==='rainVortex'\?800:/, 'vortex-less fallback unchanged');
});

test('M6-S4-PERF-01 bamboo hazard revision is remaining-driven, not elapsed-driven', () => {
  const start = game.indexOf('M6-S4-PERF-01: bamboo painters are driven by hazard.remaining');
  assert.ok(start > 0, 'bamboo hazard revision present');
  const snippet = game.slice(start - 120, start + 520);
  assert.match(snippet, /h\.phase==="active"\?Math\.round\(\(h\.remaining\?\?0\)\*30\):Math\.round\(\(h\.remaining\?\?0\)\*10\)/,
    'active keeps 30Hz, telegraph/recovery use 10Hz on remaining');
  assert.doesNotMatch(snippet, /Math\.round\(elapsed|elapsed\*30|elapsed\*10/, 'bamboo revision never reads the global elapsed clock');
  assert.match(snippet, /\(h\.zones\|\|\[\]\)\.map\(z=>\[Math\.round\(z\.x\/4\)/, 'zones quantized to 4 world units');
});

test('M5-44 sheet stability still requires contentRevision equality (no bypass)', () => {
  assert.match(runtime, /const stable = \(cacheKey \|\| contentRevision!==null\)[\s\S]*?sheet\.contentRevision===contentRevision/,
    'paint() skips repaint only when the content revision matches');
  // M5-51 perf-only raster freeze is the sole extra gate term, and it is
  // inert unless the panel set isoCase==='raster' for this frame; the
  // normal-play gate (rasterFrozen=false) is byte-identical to M5-44.
  assert.match(runtime, /const rasterFrozen = currentIsoCase==='raster' && sheet\.painted===true;/,
    'perf-only raster freeze definition');
  assert.match(runtime, /if \(!sameSize \|\| \(!stable && !paused && !rasterFrozen\)\)/,
    'repaint gate gains only the perf-only freeze term');
});
