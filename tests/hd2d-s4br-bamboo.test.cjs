'use strict';
const test = require('node:test'), assert = require('node:assert/strict'),
  fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), crypto = require('node:crypto');
const sharp = require('sharp');

const L = (hostname, port, search) => ({ hostname, port, search, pathname: '/' });
const HD = L('127.0.0.1', '8860', '?dev=1&hd2d=s4br');
const CV = L('127.0.0.1', '8860', '?dev=1&stage=bamboo-maze&s4br=1');
const NODES = [{ id: 'bamboo-maze', type: 'stage' }];
const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const sha = p => digest(fs.readFileSync(p));
const STAGE = 'stages/bamboo-maze';
const DEV_STAGE = `art/dev-runtime/img/${STAGE}`;

async function bambooAssets() {
  const formal = JSON.parse(fs.readFileSync(`assets/img/${STAGE}/manifest.json`, 'utf8'));
  const dims = new Map(formal.assets.map(a => [a.path, a.size]));
  if (fs.existsSync('art/dev-runtime')) {
    const [ab, br] = ['manifest-s4ab.json', 'manifest-s4br.json'].map(name =>
      JSON.parse(fs.readFileSync(path.join(DEV_STAGE, name), 'utf8')));
    for (const item of [...ab.items, ...br.items]) dims.set(item.candidate, item.size);
    return { dims, items: br.items, readBytes: file => fs.readFileSync(file) };
  }

  // AB non-buildings use the public files. BR-only building URLs use fixture
  // rasters with distinct ratios and the same 640px resize contract.
  const files = new Map();
  const layers = {
    'scenery/terrain': ['forest-duff', 'earth-track'],
    'scenery/objects': ['bamboo-column', 'bamboo-thicket', 'bamboo-fork', 'bamboo-fence', 'stone-lantern', 'shoot-baskets', 'moss-rocks']
  };
  const devFolder = { 'scenery/terrain': 'tiles', 'scenery/objects': 'props' };
  for (const [folder, roles] of Object.entries(layers)) for (const role of roles) {
    const name = `${folder}/bamboo-maze__${role}.webp`;
    const row = formal.assets.find(a => a.path === `assets/img/${STAGE}/${name}`);
    assert.ok(row, name);
    assert.equal(sha(row.path), row.sha256, row.path);
    dims.set(`${DEV_STAGE}/${devFolder[folder]}/bamboo-maze__${role}.webp`, row.size);
  }
  const items = [];
  for (const [i, role] of ['tea-house', 'wagashi-shop', 'bamboo-craft-workshop', 'mountain-shrine', 'bamboo-inn'].entries()) {
    const name = `bamboo-maze__${role}.webp`;
    const source = `${DEV_STAGE}/objects/${name}`;
    const candidate = `${DEV_STAGE}/objects/br/${name}`;
    const source_size = [1440, 1080 + 24 * i];
    const original = await sharp({ create: {
      width: source_size[0], height: source_size[1], channels: 3,
      background: { r: 64 + 32 * i, g: 96, b: 128 }
    }}).webp({ lossless: true }).toBuffer();
    const reduced = await sharp(original).resize({ width: 640 }).webp({ lossless: true }).toBuffer();
    const { width, height } = await sharp(reduced).metadata();
    const size = [width, height];
    files.set(source, original);
    files.set(candidate, reduced);
    dims.set(source, source_size);
    dims.set(candidate, size);
    items.push({ role, source, candidate, source_size, size,
      source_sha256: digest(original), candidate_sha256: digest(reduced) });
  }
  return { dims, items, readBytes: file => files.get(file) };
}

test('S4BR gate is exact loopback DEV on 8860, isolated saves, AB entry untouched', async () => {
  const gate = require('../js/dev-mode.js');
  const { shouldUseHD2D } = await import('../js/hd2d-entry.mjs');
  assert.equal(gate.hd2dLabVersion(HD), 's4br');
  assert.equal(gate.isBambooBRHD2D(HD), true);
  assert.equal(gate.isBambooBRCDE(HD), true);
  assert.equal(gate.bambooBRCDECandidate(CV), true);
  assert.equal(gate.isBambooBRCDE(CV), true);
  assert.equal(gate.isBambooAB(HD), true, 'candidate family includes brcde');
  assert.equal(gate.bambooRevision(HD), 'brcde');
  assert.equal(gate.bambooRevision(CV), 'brcde');
  assert.equal(gate.bambooRevision(L('127.0.0.1', '8860', '?dev=1&hd2d=s4ab')), 'ab');
  assert.equal(shouldUseHD2D(HD, gate), true);
  assert.equal(shouldUseHD2D(CV, gate), false);
  assert.equal(gate.isPublicHD2D(HD), false);
  assert.equal(gate.sessionKey(HD), 'yokai-hd2d-s4br-bamboo-maze-v1');
  assert.equal(gate.sessionKey(CV), 'yokai-delivery-dev-s4br-v1');
  assert.notEqual(gate.sessionKey(HD), gate.sessionKey(L('127.0.0.1', '8860', '?dev=1&hd2d=s4ab')));
  assert.equal(gate.requestedStage(HD, NODES), 'bamboo-maze');
  assert.equal(gate.requestedStage(CV, NODES), 'bamboo-maze');
  assert.equal(gate.usesStandardRules(HD), true);
  assert.equal(gate.usesStandardRules(CV), true);
  const negatives = [
    L('127.0.0.1', '8861', '?dev=1&hd2d=s4br'),
    L('127.0.0.1', '8860', '?dev=1&hd2d=s4br&x=1'),
    L('127.0.0.1', '8860', '?dev=1&stage=bamboo-maze&s4br=1&s4ab=1'),
    L('192.168.50.107', '8860', '?dev=1&hd2d=s4br'),
    L('127.0.0.1', '8860', '?dev=1&stage=bamboo-maze&s4br=0'),
    L('127.0.0.1', '8860', '?dev=1&stage=bamboo-maze&s4br=1&s4br=1'),
  ];
  for (const loc of negatives) assert.equal(gate.isBambooBRCDE(loc), false, JSON.stringify(loc));
  // combined Canvas params fall back to the AB revision, never brcde
  assert.equal(gate.bambooRevision(L('127.0.0.1', '8860', '?dev=1&stage=bamboo-maze&s4br=1&s4ab=1')), 'ab');
});

function loadBambooBR(dims = new Map()) {
  const loaded = [];
  class Image {
    set src(p) {
      const d = dims.get(p);
      assert.ok(d, 'known image path: ' + p);
      [this.naturalWidth, this.naturalHeight] = d;
      this.path = p;
      loaded.push(p);
    }
    get src() { return this.path; }
  }
  const env = {
    Image,
    DEV_MODE: { isBambooAB: () => true, bambooRevision: () => 'brcde', isStageLab: () => false },
    location: L('127.0.0.1', '8860', '?dev=1&stage=bamboo-maze&s4br=1'),
  };
  env.window = env;
  vm.createContext(env);
  for (const name of ['stage-route-layouts', 'bamboo-art'])
    vm.runInContext(fs.readFileSync(`js/${name}.js`, 'utf8'), env);
  return { env, loaded };
}

test('S4BR loads downscaled objects/br buildings (equal ratio, sources intact) + 9 unchanged tiles/props', async () => {
  const { dims, items, readBytes } = await bambooAssets();
  const { env, loaded } = loadBambooBR(dims);
  env.BAMBOO_ART.load();
  assert.equal(items.length, 5);
  for (const item of items) {
    assert.ok(loaded.includes(item.candidate), item.candidate);
    const reduced = readBytes(item.candidate), original = readBytes(item.source);
    assert.equal(digest(reduced), item.candidate_sha256, item.candidate);
    assert.equal(digest(original), item.source_sha256, item.source);
    const [sw, sh] = item.source_size, [dw, dh] = item.size;
    const sourceMeta = await sharp(original).metadata(), candidateMeta = await sharp(reduced).metadata();
    assert.deepEqual([sourceMeta.width, sourceMeta.height], [sw, sh], item.source);
    assert.deepEqual([candidateMeta.width, candidateMeta.height], [dw, dh], item.candidate);
    assert.equal(dw, 640);
    assert.ok(Math.abs(sw / sh - dw / dh) < 0.01, `${item.role} aspect preserved`);
    assert.ok(dw * dh < sw * sh * 0.25, item.role + ' texels reduced');
  }
  // non-building candidates still resolve to the AB dev-runtime files
  for (const p of ['tiles/bamboo-maze__forest-duff.webp', 'props/bamboo-maze__bamboo-column.webp'])
    assert.ok(loaded.includes('art/dev-runtime/img/stages/bamboo-maze/' + p), p);
  assert.equal(loaded.length, 42, '38 formal (M6-04B six-building pool) + 4 extra BR buildings');
  // station mapping/widths identical to AB
  const stations = env.STAGE_ROUTE_LAYOUTS['bamboo-maze'].stations;
  stations.forEach(([x, y], i) => {
    const bType = i % 2 === 0 ? 'bamboo_tea_house' : 'bamboo_produce_house';
    const layout = env.BAMBOO_ART.houseLayout({ bType, x, y: y * 1.2 });
    assert.ok(layout, 'station ' + i);
    assert.equal(layout.role, ['tea-house', 'wagashi-shop', 'bamboo-craft-workshop', 'mountain-shrine', 'bamboo-inn'][i % 5]);
    assert.equal(layout.image?.src, `${DEV_STAGE}/objects/br/bamboo-maze__${layout.role}.webp`, 'station image for ' + layout.role);
    assert.equal(layout.width, i % 2 === 0 ? 178 : 170);
  });
});

test('S4BR modes: default full, panel override ab/br/brc, invalid ignored; AB revision forced ab', () => {
  const { env } = loadBambooBR();
  const art = env.BAMBOO_ART;
  assert.equal(art.mode(), 'full');
  assert.deepEqual({ ...art.modeFeatures() }, { grounding: true, forest: true, light: true, depth: true });
  env.__YOKAI_S4_MODE__ = 'br';
  assert.equal(art.mode(), 'br');
  assert.equal(art.modeFeatures().grounding, true);
  assert.equal(art.modeFeatures().forest, false);
  env.__YOKAI_S4_MODE__ = 'brc';
  assert.equal(art.modeFeatures().forest, true);
  assert.equal(art.modeFeatures().light, false);
  env.__YOKAI_S4_MODE__ = 'bogus';
  assert.equal(art.mode(), 'full');
  env.__YOKAI_S4_MODE__ = 'ab';
  assert.equal(art.groundingActive(), false);
  assert.equal(art.forestActive(), false);
});

test('S4-C background clusters: deterministic, bounded, clear of trails/stations, no collider fields', () => {
  const { env } = loadBambooBR();
  const art = env.BAMBOO_ART;
  const layout = env.STAGE_ROUTE_LAYOUTS['bamboo-maze'];
  const kinds = new Set(['bamboo-column', 'bamboo-thicket', 'bamboo-fork', 'moss-rocks']);
  let total = 0;
  for (let cy = 0; cy < 5; cy++) for (let cx = 0; cx < 5; cx++) {
    const chunk = { cx, cy, x: cx * 900, y: cy * 600, w: 900, h: 600 };
    const props = art.backgroundForChunk(cx, cy, chunk);
    assert.deepEqual(art.backgroundForChunk(cx, cy, chunk), props, 'deterministic');
    assert.ok(props.length <= 7, `chunk ${cx},${cy} R2 bounded`);
    for (const p of props) {
      total++;
      assert.ok(kinds.has(p.kind), p.kind);
      assert.equal(p.background, true);
      assert.ok(!('collidable' in p) && !('obstacle' in p));
      const lx = p.x, ly = p.y;
      for (const { points, width } of layout.trails)
        for (const [px, py] of points)
          assert.ok(Math.hypot(lx - px, ly - py) >= width / 2 + 40, `trail clearance ${p.kind}@${lx},${ly}`);
      for (const [sx, sy] of layout.stations)
        assert.ok(!(Math.abs(lx - sx) < 200 && ly > sy - 90 && ly < sy + 280), 'station clearance');
    }
  }
  assert.ok(total >= 93, `R2 denser forest belts populated across grove (got ${total})`);
});

function labelRendererBR(grounding) {
  const canvas = () => {
    const ctx = new Proxy({ globalAlpha: 1, drawImage() {}, createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }), createPattern: () => ({}), measureText: () => ({ width: 40 }) },
      { get: (o, k) => k === 'isContextLost' ? o[k] : o[k] ?? (() => {}) });
    return { width: 0, height: 0, getContext: () => ctx, addEventListener() {}, ctx };
  };
  const main = canvas(), env = { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, ART: {},
    UI: { readableFont: () => '21px serif' }, document: { createElement: canvas, addEventListener() {} },
    matchMedia: () => ({ matches: false, addEventListener() {} }) };
  env.window = env; vm.createContext(env);
  for (const name of ['viewport', 'stage-route-layouts', 'renderer']) vm.runInContext(fs.readFileSync('js/' + name + '.js', 'utf8'), env);
  env.RENDERER.init(main);
  const fake = (w, h, src) => ({ naturalWidth: w, naturalHeight: h, src });
  const houseImg = fake(640, 493, 'wagashi-br.webp');
  const groundImg = fake(768, 768, 'forest-duff.webp');
  const trackImg = fake(768, 768, 'earth-track.webp');
  env.BAMBOO_ART = {
    image: role => ({ 'forest-duff': groundImg, 'earth-track': trackImg }[role] || null),
    houseLayout: () => ({ image: houseImg, role: 'wagashi-shop', width: 170, dx: 5, anchorY: .9858 }),
    propLayout: () => null,
    groundingActive: () => grounding,
    mode: () => grounding ? 'full' : 'ab',
  };
  return { env, houseImg, groundImg };
}

test('S4-BR R2 HD house: no artificial contact shadow, centerX retained; floor stamp carries mode', () => {
  const { env } = labelRendererBR(true);
  env.VIEWPORT.setTiltScale(.60);
  const r = env.RENDERER;
  const sprites = [], shadows = [], tiles = [];
  const sink = {
    shadow(...a) { shadows.push(a); }, sprite(...a) { sprites.push(a); }, unsupported() {},
    tile(key, x, z, size, image, draw, pad) { tiles.push({ key, x, z, size, pad, image }); },
  };
  const placed = r.publishBambooHouse(sink, { bType: 'bamboo_produce_house', x: 400, y: 200 });
  assert.equal(placed.title, '山菜屋');
  assert.equal(placed.centerX, 405);
  assert.equal(shadows.length, 0, 'R2 must not draw any artificial building contact shadow');
  // BR floor tiles paint without throwing and the cache stamp carries the mode
  r.publishBambooFloor(sink, { left: 0, top: 0, right: 1000, bottom: 700 }, 'ground',
    [{ x: 0, y: 0, w: 900, h: 600, routeProps: [] }]);
  assert.ok(tiles.length >= 4 && tiles.every(t => t.image.includes('|full|')), 'mode in floor stamp');
  // AB behaviour preserved when grounding is off
  const ab = labelRendererBR(false);
  ab.env.VIEWPORT.setTiltScale(.60);
  const s2 = [], sh2 = [];
  const sink2 = { shadow(...a) { sh2.push(a); }, sprite(...a) { s2.push(a); }, unsupported() {} };
  const placedAb = ab.env.RENDERER.publishBambooHouse(sink2, { bType: 'bamboo_produce_house', x: 400, y: 200 });
  assert.equal(sh2.length, 1);
  assert.equal(sh2[0][0], 400);
  assert.equal(placedAb.centerX, undefined);
});

test('S4BR wiring: contract profiles, runtime panel, server gate, game hooks; formal assets untouched', async () => {
  const c = await import('../js/hd2d/contract.mjs');
  assert.equal(c.visualStyleId('bamboo-r2'), 'bamboo-r2');
  assert.notDeepEqual(c.visualProfile('bamboo-r2'), c.visualProfile('bamboo'));
  assert.equal(c.depthProfile('bamboo-lite').far, .32);
  assert.equal(c.depthProfile('c-lite').far, .72, 'sakura profile unchanged');
  const runtime = fs.readFileSync('js/hd2d/runtime.mjs', 'utf8');
  assert.match(runtime, /hd2d-bamboo-mode/);
  assert.match(runtime, /__YOKAI_S4_MODE__/);
  assert.match(runtime, /bamboo-r2/);
  assert.match(runtime, /s4br-bamboo/);
  const entry = fs.readFileSync('js/hd2d-entry.mjs', 'utf8');
  assert.match(entry, /lab==='s4br'/);
  const serve = fs.readFileSync('tools/serve-tilt.cjs', 'utf8');
  assert.match(serve, /scene-br/);
  assert.match(serve, /isBambooBRCDE/);
  const game = fs.readFileSync('js/game.js', 'utf8');
  assert.match(game, /backgroundForChunk/);
  assert.match(game, /placed\.centerX/);
  const renderer = fs.readFileSync('js/renderer.js', 'utf8');
  assert.match(renderer, /homestead plots/);
  assert.match(renderer, /bambooMode/);
  const formal = JSON.parse(fs.readFileSync('assets/img/stages/bamboo-maze/manifest.json', 'utf8'));
  for (const suffix of ['scenery/terrain/bamboo-maze__forest-duff.webp', 'scenery/houses/bamboo-maze__tea-house.webp', 'scenery/objects/bamboo-maze__bamboo-column.webp']) {
    const row = formal.assets.find(a => a.path.endsWith(suffix));
    assert.equal(sha(row.path), row.sha256, suffix);
  }
});
