'use strict';
// M5-54: E1 shader isolation, E4 buffer ABA, E5 prepare segments (DEV only).
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const read=r=>fs.readFileSync(path.join(__dirname,'..',r),'utf8');
test('E1 constant-color shader keeps flags, caveat recorded',()=>{
  const w=read('js/hd2d/world.mjs');
  assert.match(w,/constantColor/);assert.match(w,/m554-sprite-constant/);
  assert.match(w,/discard rarely triggers/);
  assert.match(w,/spriteShaderIso = isoCase==='shader'/);
  const p=read('js/port-performance.js');
  assert.match(p,/shader:\{label:"Sprite Shader/);
  assert.match(p,/feature-not-verified:spriteTextureSampling/);
  assert.match(p,/收益不可單獨歸因於取樣/);
});
test('E5 prepare segments sampled, DEV only',()=>{
  const w=read('js/hd2d/world.mjs');
  assert.match(w,/segSample = !!\(renderCase \|\| isoCase\) && frame % 10 === 0/);
  assert.match(w,/prepareSegments:segSample/);
  assert.match(read('js/port-performance.js'),/prepareSegments:\{sort:/);
});
test('M5-54 concentrated ABA sequence in one panel',()=>{
  assert.match(read('js/port-performance.js'),
    /startIso\(\["baseline","shader","buffer","baseline-final"\],m554,"fresh"\)/);
});

test('R3 row whitelist carries shader flag and segments',()=>{
  const r=read('js/hd2d/runtime.mjs');
  assert.match(r,/spriteShaderIso:lastCounters\.spriteShaderIso/);
  assert.match(r,/prepareSegments:lastCounters\.prepareSegments/);
});
test('R3 sequence/revision/complete follow actual sequence',()=>{
  const p=read('js/port-performance.js');
  assert.match(p,/sequence:\[\.\.\.sequence\]/);
  assert.match(p,/m554-v1/);
  assert.match(p,/isoTest\.complete=sequence\.every/);
  assert.match(p,/基準漂移 >10%/);
  assert.match(p,/DEV 快速自檢（15 秒/);
});

test('M5-55 direct TypedArray writes + short ABA',()=>{
  const w=read('js/hd2d/world.mjs');
  assert.match(w,/direct TypedArray writes/);
  assert.match(w,/subSeg/);
  assert.match(read('js/port-performance.js'),/M5-54 集中驗收/);
});

test('M5-56 short-run buckets, write pair, sub-segments, label',()=>{
  const s=read('js/port-performance.js');
  assert.match(s,/fromSec<sustainedMs\/1000/);
  // M6-NIGHT-GPU-P1: baseline pair selection is sequence-aware (pick([...])).
  assert.match(s,/validById\[id\]/);
  assert.match(s,/revision\|\|"m5-51"\)\+"-iso"/);
  assert.match(read('js/hd2d/world.mjs'),/subSeg/);
  assert.match(s,/placementMs/);
});

test('M5-59 texcache cases registered in isoCase whitelist',()=>{
  const s=read('js/port-performance.js');
  assert.match(s,/isoCase: \[[^\]]*"texcache-off","texcache-on","texcache-off-final"[^\]]*"cull-on","cull-on-final","portterrain","portsub"\]/);
  assert.match(s,/測試初始化失敗/);
});

test('M5-59-R2 texcache enabled features + stack',()=>{
  const s=read('js/port-performance.js');
  // M6-NIGHT-GPU-P1: the cull A/B/A pair joins the same enabled-features loop.
  assert.match(s,/ISO_CASE_SEQUENCE,"shader","texcache-off","texcache-on","texcache-off-final","cull-on","cull-on-final"\]\) \{\r?\n    const def = ISO_CASES\[id\];/);
  assert.match(s,/errorStack/);
});
