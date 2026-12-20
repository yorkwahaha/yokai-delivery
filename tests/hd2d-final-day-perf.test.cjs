'use strict';
// Final-day HD candidate integration (canonical files):
//  - S6 snow-r2 deepened one step (candidate profile only; defaults untouched)
//  - S5 kyoto candidate localFade widened + wide-frontage grounding shadow
//  - S8 yomi-r2 warm-brazier split (candidate profile only)
//  - gpuOpt DEV opt-in (v09-v12 lab only): bounded dynamic-texture/sheet
//    retention + blade prewarm gate; default off = canonical behaviour.
// Adapted from scratch A candidate tests against integrated canonical sources;
// visual approval and R2 default promotion remain player decisions.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), { pathToFileURL } = require('node:url');
const ROOT = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('S6 snow-r2 deepened one step; original snow and lamp/actor tone unchanged', async () => {
  const c = await import(pathToFileURL(path.join(ROOT, 'js/hd2d/contract.mjs')).href);
  const snow = c.visualProfile('snow'), r2 = c.visualProfile('snow-r2');
  assert.equal(r2.ground, 0x506482);
  assert.equal(r2.key, .82); assert.equal(r2.ambient, .80);
  assert.ok(r2.key < snow.key && r2.ambient < snow.ambient, 'r2 dims below snow default');
  assert.equal(r2.lampGain, 1.22, 'lantern pools keep R2 gain');
  assert.deepEqual([...r2.actorBase], [.76, .83, .95], 'actor tone unchanged');
  assert.equal(c.visualProfile('snow'), snow, 'original snow profile object untouched');
  assert.equal(c.K, .60, 'formal tilt unchanged');
});

function canonicalRenderer() {
  const canvas = () => {
    const ctx = new Proxy({ globalAlpha: 1, drawImage() {}, fillRect() {}, save() {}, restore() {}, translate() {}, scale() {},
      beginPath() {}, arc() {}, fill() {}, createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }), measureText: () => ({ width: 40 }) },
      { get: (o, k) => k === 'isContextLost' ? o[k] : o[k] ?? (() => {}) });
    return { width: 0, height: 0, getContext: () => ctx, addEventListener() {}, ctx };
  };
  const main = canvas(), env = { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, ART: {},
    UI: { readableFont: () => '21px serif' }, document: { createElement: canvas, addEventListener() {} },
    matchMedia: () => ({ matches: false, addEventListener() {} }) };
  env.window = env; vm.createContext(env);
  vm.runInContext(read('js/viewport.js'), env);
  vm.runInContext(read('js/renderer.js'), env);
  env.RENDERER.init(main);
  return { env, main };
}

test('S5 kyoto candidate localFade widened/strengthened; default parity unchanged', () => {
  const { env } = canonicalRenderer(), r = env.RENDERER;
  env.VIEWPORT.setTiltScale(.60);
  env.KYOTO_SCENE_ART = { image: () => ({ naturalWidth: 200, naturalHeight: 300 }), terrain: () => null, terrainStamp: () => 127 };
  const sprites = [], shadows = [];
  const sink = { shadow(...a) { shadows.push(a); }, sprite(...a) { sprites.push(a); }, unsupported() {} };
  const base = r.publishKyotoHouse(sink, { bType: 'kyoto_tea_house', x: 400, y: 200 });
  assert.equal(base.localFade, undefined); assert.equal(shadows.length, 1);
  const behind = { x: 400, y: 200 };
  const cand = r.publishKyotoHouse(sink, { bType: 'kyoto_tea_house', x: 400, y: 200 }, behind, { candidate: true });
  assert.ok(cand.localFade, 'candidate localFade present');
  assert.equal(cand.localFade.ru, 96 / base.bw, 'ru widened 78->96 over the house width');
  assert.ok(cand.localFade.strength > .72, 'strength above R2 .72 cap: ' + cand.localFade.strength);
  assert.ok(cand.localFade.strength <= .85, 'strength capped at .85 x overlap');
  assert.equal(shadows.length, 3, 'candidate still adds exactly one tighter shadow');
  const front = r.publishKyotoHouse(sink, { bType: 'kyoto_tea_house', x: 400, y: 200 }, { x: 400, y: 600 }, { candidate: true });
  assert.equal(front.localFade, null, 'front viewer still no fade');
});

test('S5 wide frontage gains grounding shadow only under candidate wideFade', () => {
  const { env } = canonicalRenderer(), r = env.RENDERER;
  env.VIEWPORT.setTiltScale(.60);
  env.KYOTO_SCENE_ART = { image: () => ({ naturalWidth: 600, naturalHeight: 200 }), terrain: () => null, terrainStamp: () => 127 };
  env.ROUTE_PROP_IMAGES = undefined;
  const sprites = [], shadows = [];
  const sink = { shadow(...a) { shadows.push(a); }, sprite(...a) { sprites.push(a); }, unsupported() {} };
  const wall = { kind: 'kyoto-block-frontage', x: 600, y: 800, width: 240 };
  const before = shadows.length;
  assert.equal(r.publishKyotoProp(sink, wall, { x: 610, y: 720 }, null), true);
  assert.equal(shadows.length, before, 'default frontage publishes no shadow');
  assert.equal(r.publishKyotoProp(sink, wall, { x: 610, y: 720 }, null, null, { wideFade: true }), true);
  assert.equal(shadows.length, before + 1, 'candidate wideFade adds one grounding shadow');
  assert.equal(sprites.at(-1)[6].alpha, .36, 'wideFade alpha parity kept');
});

test('wiring strings: yomi warm-intensity split only under yomi-r2 candidate', () => {
  const world = read('js/hd2d/world.mjs');
  assert.match(world, /lamp\.color\.setHex\(point\.warm===true \? palette\.courier : palette\.lamp\)/);
  assert.match(world, /if\(styleId==='yomi-r2'&&point\.warm===true\)lamp\.intensity\*=1\.45;/);
  assert.doesNotMatch(world, /lamp\.intensity\*=\s*point\.warm===true\?1\.45:\.78/, 'cold-dim direction dropped after measurement');
});

test('gpuOpt world wiring: opt-in only, budget LRU preserved, setter + counter exposed', () => {
  const world = read('js/hd2d/world.mjs');
  assert.match(world, /gpuOpt=false/);
  assert.match(world, /let gpuOptEnabled=gpuOpt===true;/);
  assert.match(world, /if\(textureBytes<=textureBudget && !\(!gpuOptEnabled && entry\.dynamic && frame-entry\.seen>360\)\) continue;/,
    'default-off keeps canonical dynamic>360 age eviction; opt-in keeps under-budget dynamics');
  assert.match(world, /setGpuOpt\(value\)\{gpuOptEnabled=value===true;\}/);
  assert.match(world, /textureEvictions,reuploads,reuploadBytes,gpuOpt:gpuOptEnabled,/);
  assert.match(world, /if \(frame%120===0 \|\| \(textureBytes>textureBudget && frame%30===0\)\) trimTextures\(\);/);
  assert.match(world, /for \(const entry of textures\.values\(\)\) entry\.map\.dispose\(\);/);
});

test('gpuOpt runtime wiring: DEV-lab gate, bounded sheet retention, blade prewarm gate', () => {
  const rt = read('js/hd2d/runtime.mjs');
  assert.match(rt, /const gpuOptReview=kyotoReview\|\|snowReview\|\|ferryReview\|\|yomiReview;/);
  assert.match(rt, /String\(location\.hash\|\|''\)\.replace\(\/\^#\/,''\)/);
  assert.match(rt, /get\('gpuOpt'\)==='1'/);
  assert.doesNotMatch(rt, /URLSearchParams\(location\.search\)\.get\('gpuOpt'\)/, 'search param would break the exact dev+hd2d gate');
  assert.match(rt, /id="hd2d-gpu-opt"/);
  assert.match(rt, /gpuOpt:gpuOptEnabled\(\)/);
  assert.match(rt, /world\?\.setGpuOpt\?\.\(gpuOptEnabled\(\)\)/);
  assert.match(rt, /frameId-sheet\.seen>1800/);
  assert.match(rt, /while\(terrain\.size>48\)/);
  assert.match(rt, /\}else for \(const \[key,sheet\] of terrain\) if \(frameId-sheet\.seen>180\) terrain\.delete\(key\);/,
    'default branch keeps canonical >180 sheet prune');
  assert.match(rt, /if\(gpuOptEnabled\(\)&&blade\?\.then\)bladeReady=blade\.catch\(\(\)=>\{\}\);/);
  assert.match(rt, /Promise\.race\(\[bladeReady,new Promise\(resolve=>setTimeout\(resolve,2000\)\)\]\)/);
  assert.match(rt, /return image\.decode\(\)\.then\(\(\)=>\{/);
  assert.match(rt, /for\(const waiters of warmWaiters\.values\(\)\)for\(const resolve of waiters\)resolve\(0\);/);
  assert.match(rt, /\.\.\.\(gpuOptReview&&\{gpuOpt:gpuOptEnabled\(\)\}\),/);
  assert.match(read('js/hd2d/contract.mjs'), /export const K\s*=\s*\.60/);
});

// Exercise the runtime's real queues and release path with fake RAF and GPU.
async function lifecycle() {
  const {makePresentation} = await import('../js/hd2d/contract.mjs');
  const rt = read('js/hd2d/runtime.mjs');
  function block(start,end) {
    const i=rt.indexOf(start), j=rt.indexOf(end,i+1);
    assert.ok(i>=0 && j>i, start);
    return rt.slice(i,j);
  }
  const raf=[], uploads=[];
  const env={makePresentation, lost(){}, performance, window:{}, matchMedia:()=>({matches:true}),
    canvas:{removeEventListener(){},cloneNode(){return this;},replaceWith(){}},
    requestAnimationFrame:fn=>raf.push(fn), mode:{value:'three'},
    gpu:{warm(img){uploads.push(img);return 42;},diagnostics(){return {};},dispose(){},uploadedBytes:0,evictions:0}};
  const api=vm.runInNewContext(`
    ${block('let lanternGlow','const resourceObserver')}
    ${block('let world, worldCanvas','const alphaPending')}
    ${block('let retiredUploads','function lost(')}
    window.HD2D_V04R={
      ${block('decode(image,kind,upload=true)', 'updateTiming(at,ms)')}
      release, open(){world=gpu;}, publisher(){return publisher;}
    }`,env);
  return {api,uploads,drain(){while(raf.length)raf.shift()();}};
}

test('HD teardown drops both retained frames, including interrupted collection',async()=>{
  const {api}=await lifecycle();
  api.open();
  const old=api.publisher();
  old.begin({}); old.add(1,{},0,0,0).image={}; old.finish();
  old.begin({}); old.add(1,{},0,0,0).image={};
  api.release();
  assert.notEqual(api.publisher(),old);
});

test('HD teardown fences late decodes, settles pre-world waiters and allows fresh warmup',async()=>{
  const {api,uploads,drain}=await lifecycle();
  let ready;
  const img={src:'old.webp',decode:()=>new Promise(r=>{ready=r;})};
  api.open();
  const pending=api.decode(img,'boss-motion');
  const queued=api.warm({},'boss-motion');
  api.release();
  assert.equal(await queued,0);
  const early=api.warm({},'asset');
  api.release(); // Canvas before any replacement WebGL world
  api.open();
  ready();
  await Promise.resolve();
  drain();
  assert.equal(uploads.length,0,'retired work must not upload to a new world');
  assert.equal(await early,0);
  assert.equal(await pending,0);
  const fresh=api.decode(img,'boss-motion');
  ready();
  await Promise.resolve();
  drain();
  assert.equal(await fresh,42);
  assert.deepEqual(uploads,[img]);
});
