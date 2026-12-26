'use strict';
// M5-52 lock-in: extended alpha cropping applies only to immutable
// full-frame sprite sources; solid/portrait/warm kinds and repainted
// sheets (revision >= 1 canvases) are never cropped. Gem subrects use the
// cell path. Source-contract + pure predicate tests; iPad FPS is not
// claimed from desktop runs.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const world = read('js/hd2d/world.mjs');
const perf = read('js/port-performance.js');
const runtime = read('js/hd2d/runtime.mjs');
const game = read('js/game.js');

test('M5-52 extended crop eligibility excludes solids, portraits and warm entries', async () => {
  const {spriteCropEligible, subrectCropEligible, SPRITE_CROP_EXCLUDED_KINDS} = await import('../js/hd2d/contract.mjs');
  const big = 512 * 512;
  assert.equal(spriteCropEligible('skill-art', true, true, big), true);
  assert.equal(spriteCropEligible('needle', true, true, 176 * 176), true);
  assert.equal(spriteCropEligible('sanctuary-canopy', true, true, 600 * 400), true);
  assert.equal(spriteCropEligible('enemy', true, true, big), true);
  for (const kind of ['terrain','building','shop','shrine','scenery','boss','cargo',
      'player-detail','actor-detail','port-house-art','delivery-ring','preload','warm/katana','warm/boss-gait'])
    assert.equal(spriteCropEligible(kind, true, true, big), false, kind);
  assert.equal(spriteCropEligible('skill-art', false, true, big), false, 'subrect is not full-frame');
  assert.equal(spriteCropEligible('skill-art', true, false, big), false, 'repainted source stays uncropped');
  assert.equal(spriteCropEligible('skill-art', true, true, 64 * 64), false, 'below size floor');
  assert.equal(spriteCropEligible('skill-art', true, true, 8192 * 1024), false, 'above size ceiling');
  for (const kind of SPRITE_CROP_EXCLUDED_KINDS)
    assert.equal(spriteCropEligible(kind, true, true, big), false, kind);
});

test('M5-52 gem subrect cell eligibility is revision-0 and area-bounded', async () => {
  const {subrectCropEligible} = await import('../js/hd2d/contract.mjs');
  const gemBox = {u: 10 / 96, v: 14 / 96, uw: 76 / 96, vh: 68 / 96};
  const shadowBox = {u: .25, v: 14 / 96, uw: .5, vh: 26 / 96};
  assert.equal(subrectCropEligible('gem', gemBox, 96 * 96, 0), true);
  assert.equal(subrectCropEligible('gem-shadow', shadowBox, 96 * 96, 0), true);
  assert.equal(subrectCropEligible('gem', gemBox, 96 * 96, 1), false, 'repainted tile stays uncropped');
  assert.equal(subrectCropEligible('enemy', gemBox, 96 * 96, 0), false, 'only gem tiles take the cell path');
  assert.equal(subrectCropEligible('gem', {uw: 1, vh: 1}, 96 * 96, 0), false, 'full-frame is not a cell');
  assert.equal(subrectCropEligible('gem', gemBox, 32 * 32, 0), false, 'below size floor');
});

test('M5-52 world gates extended cropping behind spriteOpt and keeps boss cell conditions', () => {
  assert.match(world, /window\.PORT_PERF\?\.config\?\.spriteOpt !== 'original'/,
    'optimized is the formal default, panel can force original for A/B/A');
  assert.match(world, /const bossCell = kind==='boss' && typeof key==='string' && w\*h>=1024\*1024/,
    'pre-existing boss cell conditions unchanged');
  assert.match(world, /subrectCropEligible\(kind,box,w\*h,revision\)/, 'gem cell path uses the predicate');
  assert.match(world, /spriteCropEligible\(kind,full,staticSource,w\*h\)/, 'extended crop uses the predicate');
  assert.match(world, /image instanceof HTMLImageElement \|\|\s*\n?\s*\(revision===0/,
    'canvas sources require revision 0 (never repainted)');
  assert.match(world, /compactArt \|\| extendedCrop/, 'strip packing covers extended crops on touch');
  assert.match(world, /dynamic:entryDynamic/, 'cell entries keep the source dynamic classification');
  assert.match(perf, /spriteOpt: \["Sprite 優化","optimized","original"\]/, 'panel A/B/A switch exists');
});

test('M5-52 spriteOpt toggle invalidates resident textures through runtime and game configure', () => {
  assert.match(world, /invalidateTextures\(\)\{[\s\S]*?textures\.clear\(\)/, 'world retires resident entries');
  assert.match(world, /textureBytes = floorBytes;/, 'floor target accounting survives invalidation');
  assert.match(world, /invalidateTextures\(\)\{[\s\S]*?switchPending\.add\(key\)/, 'recreation after invalidation counts as switch, never reupload');
  assert.match(runtime, /invalidateTextures\(\)\{world\?\.invalidateTextures\?\.\(\);\}/, 'runtime delegation');
  assert.match(game, /previous\.spriteOpt !== config\.spriteOpt/, 'game configure detects the switch');
  assert.match(game, /window\.HD2D_V04R\?\.invalidateTextures\?\.\(\)/, 'game configure invalidates on switch');
});

test('M5-52 panel default is optimized and original remains selectable', () => {
  const {createDiagnostics} = require('../js/port-performance.js');
  const p = createDiagnostics();
  assert.equal(p.configure({}).spriteOpt, 'optimized');
  assert.equal(p.configure({spriteOpt: 'original'}).spriteOpt, 'original');
  assert.throws(() => p.configure({spriteOpt: 'off'}), RangeError);
});

test('Shared Wave1: staticSubrectCropEligible covers static subrect sprites and excludes solids/warm/full/repainted', async () => {
  const {staticSubrectCropEligible, SPRITE_CROP_EXCLUDED_KINDS} = await import('../js/hd2d/contract.mjs');
  const sakuraBox = {u: 24/768, v: 24/717, uw: 720/768, vh: 669/717};
  const enemyBox = {u: 0, v: 0, uw: 1, vh: 472/512};
  assert.equal(staticSubrectCropEligible('sakura-forest', sakuraBox, true, 768*717, 0), true);
  assert.equal(staticSubrectCropEligible('sakura-ancient', sakuraBox, true, 768*732, 0), true);
  assert.equal(staticSubrectCropEligible('sakura-prop', sakuraBox, true, 487*512, 0), true);
  assert.equal(staticSubrectCropEligible('enemy', enemyBox, true, 512*512, 0), true);
  assert.equal(staticSubrectCropEligible('enemy', {u: 0, v: 0, uw: 1, vh: 1}, true, 512*512, 0), false, 'full-frame uses spriteCropEligible');
  assert.equal(staticSubrectCropEligible('enemy', enemyBox, false, 512*512, 0), false, 'non-static source');
  assert.equal(staticSubrectCropEligible('enemy', enemyBox, true, 512*512, 1), false, 'repainted canvas');
  assert.equal(staticSubrectCropEligible('enemy', enemyBox, true, 64*64, 0), false, 'below size floor');
  assert.equal(staticSubrectCropEligible('warm/enemy', enemyBox, true, 512*512, 0), false, 'warm entry excluded');
  for (const kind of SPRITE_CROP_EXCLUDED_KINDS)
    assert.equal(staticSubrectCropEligible(kind, enemyBox, true, 512*512, 0), false, kind);
});

test('Shared Wave1: layered pipeline is shared default, S4-only shading stays stage-scoped, meshTexture restores terrain gutter UV', () => {
  assert.match(runtime, /let layered=true;/);
  assert.match(runtime, /sessionStorage\.getItem\('yokai\.s4\.renderer'\)==='reference'/);
  assert.match(world, /if \(meta\.stage === 'bamboo-maze'\) mesh\.receiveShadow = false;/);
  assert.match(world, /const isBambooStage = meta\.stage === 'bamboo-maze';/);
  assert.match(world, /const isInstancedGrove = row => fastScenery && isBambooStage/);
  assert.match(world, /function meshTexture\(entry,row\)[\s\S]{0,260}row\.kind==='terrain'&&row\.box\?\.u!=null/);
  assert.match(world, /if\(strips\)[\s\S]{0,650}sakuraSceneryKinds\.has\(row\.kind\)/);
  assert.match(world, /staticSubrectCropEligible\(kind,box,staticSource,w\*h,revision\)/);
});
