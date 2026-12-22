'use strict';
const test = require('node:test'), assert = require('node:assert/strict'),
  fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), crypto = require('node:crypto');

const L = (hostname, port, search) => ({ hostname, port, search, pathname: '/' });
const HD = L('127.0.0.1', '8860', '?dev=1&hd2d=s4ab');
const CV = L('127.0.0.1', '8860', '?dev=1&stage=bamboo-maze&s4ab=1');
const NODES = [{ id: 'bamboo-maze', type: 'stage' }];

test('S4AB gate is exact loopback DEV on 8860 (Canvas s4ab=1 / HD2D hd2d=s4ab), isolated saves', async () => {
  const gate = require('../js/dev-mode.js');
  const { shouldUseHD2D } = await import('../js/hd2d-entry.mjs');
  assert.equal(gate.hd2dLabVersion(HD), 's4ab');
  assert.equal(gate.isBambooABHD2D(HD), true);
  assert.equal(gate.isBambooAB(HD), true);
  assert.equal(gate.isBambooAB(CV), true);
  assert.equal(gate.bambooABCandidate(CV), true);
  assert.equal(gate.bambooABCandidate(HD), false);
  assert.equal(shouldUseHD2D(HD, gate), true);
  assert.equal(shouldUseHD2D(CV, gate), false);
  assert.equal(gate.isPublicHD2D(HD), false);
  assert.equal(gate.isPublicHD2D(CV), false);
  assert.equal(gate.sessionKey(HD), 'yokai-hd2d-s4ab-bamboo-maze-v1');
  assert.equal(gate.sessionKey(CV), 'yokai-delivery-dev-s4ab-v1');
  assert.notEqual(gate.sessionKey(HD), gate.OFFICIAL_KEY);
  assert.notEqual(gate.sessionKey(CV), gate.OFFICIAL_KEY);
  assert.notEqual(gate.sessionKey(CV), gate.DEV_KEY);
  assert.equal(gate.requestedStage(HD, NODES), 'bamboo-maze');
  assert.equal(gate.requestedStage(CV, NODES), 'bamboo-maze');
  assert.equal(gate.usesStandardRules(HD), true);
  assert.equal(gate.usesStandardRules(CV), true);
  // S5-S8 late adapters untouched
  assert.deepEqual(Object.keys(gate.HD2D_LATE_STAGE_ADAPTERS), ['hyakki-kyoto', 'snow-temple', 'spirit-ferry', 'yomi']);
  const negatives = [
    L('127.0.0.1', '8861', '?dev=1&hd2d=s4ab'),
    L('127.0.0.1', '8860', '?dev=1&hd2d=s4ab&x=1'),
    L('127.0.0.1', '8860', '?dev=1&hd2d=s4ab&dev=1'),
    L('127.0.0.1', '8860', '?hd2d=s4ab'),
    L('127.0.0.1', '8860', '?dev=1&hd2d=v09'),
    L('192.168.50.107', '8860', '?dev=1&hd2d=s4ab'),
    L('192.168.50.107', '8860', '?dev=1&stage=bamboo-maze&s4ab=1'),
    L('school.example', '8860', '?dev=1&hd2d=s4ab'),
    L('127.0.0.1', '8860', '?dev=1&stage=bamboo-maze&s4ab=0'),
    L('127.0.0.1', '8860', '?dev=1&stage=bamboo-maze&s4ab=1&s4ab=1'),
  ];
  for (const loc of negatives) {
    assert.equal(gate.isBambooAB(loc), false, JSON.stringify(loc));
    assert.notEqual(gate.hd2dLabVersion(loc), 's4ab', JSON.stringify(loc));
  }
  assert.equal(gate.hd2dLabVersion(L('127.0.0.1', '8860', '?dev=1&stage=bamboo-maze')), null);
});

function loadBamboo(candidate) {
  const loaded = [];
  const formal = JSON.parse(fs.readFileSync('assets/img/stages/bamboo-maze/manifest.json', 'utf8'));
  const dims = new Map(formal.assets.map(a => [a.path, a.size]));
  const { candManifest, readBytes } = bambooAssets(formal);
  for (const item of candManifest.items) dims.set(item.candidate, item.size);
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
    DEV_MODE: { isBambooAB: () => candidate, isStageLab: () => false },
    location: L('127.0.0.1', '8860', candidate ? '?dev=1&stage=bamboo-maze&s4ab=1' : '?dev=1&stage=bamboo-maze'),
  };
  env.window = env;
  vm.createContext(env);
  for (const name of ['stage-route-layouts', 'bamboo-art'])
    vm.runInContext(fs.readFileSync(`js/${name}.js`, 'utf8'), env);
  return { env, loaded, candManifest, readBytes };
}

function bambooAssets(formal) {
  const devStage = 'art/dev-runtime/img/stages/bamboo-maze';
  if (fs.existsSync('art/dev-runtime')) {
    const candManifest = JSON.parse(fs.readFileSync(`${devStage}/manifest-s4ab.json`, 'utf8'));
    return { candManifest, readBytes: file => fs.readFileSync(file) };
  }

  // The clean-tree Image stub resolves the DEV URLs to public WebP bytes.
  // Four DEV-only buildings get distinct public stand-ins for the route tests.
  const sakura = JSON.parse(fs.readFileSync('assets/img/stages/sakura-pass/manifest.json', 'utf8'));
  const sources = new Map([...formal.assets, ...sakura.assets].map(row => [path.posix.basename(row.path), row]));
  const substitutes = {
    'wagashi-shop': 'sakura-pass__tea-house.webp',
    'bamboo-craft-workshop': 'sakura-pass__storehouse.webp',
    'mountain-shrine': 'sakura-pass__shrine-pavilion.webp',
    'bamboo-inn': 'sakura-pass__mountain-house.webp'
  };
  const roles = {
    tiles: ['forest-duff', 'earth-track'],
    props: ['bamboo-column', 'bamboo-thicket', 'bamboo-fork', 'bamboo-fence', 'stone-lantern', 'shoot-baskets', 'moss-rocks'],
    objects: ['tea-house', 'wagashi-shop', 'bamboo-craft-workshop', 'mountain-shrine', 'bamboo-inn']
  };
  const aliases = new Map();
  const items = Object.entries(roles).flatMap(([dir, roleNames]) => roleNames.map(role => {
    const name = `bamboo-maze__${role}.webp`;
    const source = sources.get(substitutes[role] || name);
    assert.ok(source, role);
    const candidate = `${devStage}/${dir}/${name}`;
    aliases.set(candidate, source.path);
    return { role, candidate, source: source.path, size: source.size,
      source_sha256: source.sha256, candidate_sha256: source.sha256 };
  }));
  return { candManifest: { items }, readBytes: file => fs.readFileSync(aliases.get(file) || file) };
}

test('S4AB loads the 14 candidate files byte-identical to approved sources; formal path loads 38 formal files (M6-04B six-building pool)', () => {
  const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
  const { env, loaded, candManifest, readBytes } = loadBamboo(true);
  env.BAMBOO_ART.load();
  assert.equal(candManifest.items.length, 14);
  for (const item of candManifest.items) {
    assert.ok(loaded.includes(item.candidate), item.candidate);
    const candidate = readBytes(item.candidate), source = readBytes(item.source);
    assert.equal(sha(candidate), item.candidate_sha256, item.candidate);
    assert.equal(sha(source), item.source_sha256, item.source);
    assert.ok(candidate.equals(source), item.candidate);
  }
  assert.ok(loaded.includes('assets/img/stages/bamboo-maze/scenery/houses/bamboo-maze__produce-house.webp'),
    'produce-house keeps the formal fallback file (no candidate copy)');
  assert.equal(loaded.length, 42, '38 formal + 4 candidate-mode copies');
  const plain = loadBamboo(false);
  plain.env.BAMBOO_ART.load();
  assert.equal(plain.loaded.length, 38, '34 original formal + 4 new M6-04B formal buildings');
  assert.ok(plain.loaded.every(p => p.startsWith('assets/img/')));
  const formalLayout = plain.env.BAMBOO_ART.houseLayout({ bType: 'bamboo_tea_house', x: 950, y: 525 });
  assert.equal(formalLayout.role, 'tea-house');
  assert.equal(formalLayout.width, 178);
  assert.equal(formalLayout.anchorY, 1);
  assert.equal(plain.env.BAMBOO_ART.propLayout('bamboo-column', 100), null);
});

test('S4AB five buildings rotate dispersed over the 20 unchanged stations (4 each, neighbours differ)', () => {
  const { env } = loadBamboo(true);
  env.BAMBOO_ART.load();
  const stations = env.STAGE_ROUTE_LAYOUTS['bamboo-maze'].stations;
  assert.equal(stations.length, 20);
  const roles = [];
  stations.forEach(([x, y], i) => {
    const bType = i % 2 === 0 ? 'bamboo_tea_house' : 'bamboo_produce_house';
    const layout = env.BAMBOO_ART.houseLayout({ bType, x, y: y * 1.2 });
    assert.ok(layout, 'station ' + i);
    assert.equal(layout.stationIndex, i);
    assert.equal(layout.width, i % 2 === 0 ? 178 : 170);
    roles.push(layout.role);
  });
  assert.deepEqual(roles, Array.from({ length: 20 }, (_, i) =>
    ['tea-house', 'wagashi-shop', 'bamboo-craft-workshop', 'mountain-shrine', 'bamboo-inn'][i % 5]));
  for (const role of new Set(roles)) assert.equal(roles.filter(r => r === role).length, 4, role);
  for (let i = 1; i < roles.length; i++) assert.notEqual(roles[i], roles[i - 1]);
  assert.equal(env.BAMBOO_ART.houseLayout({ bType: 'bamboo_tea_house', x: 100, y: 100 }), null);
  assert.equal(env.BAMBOO_ART.houseLayout({ bType: 'house_shop', x: 950, y: 525 }), null);
});

test('S4AB prop layout restores bamboo height (width factors) and aligns foot centre, visual only', () => {
  const { env } = loadBamboo(true);
  const art = env.BAMBOO_ART;
  const col = art.propLayout('bamboo-column', 100);
  assert.ok(Math.abs(col.width - 147.6575) < 0.01, String(col.width));
  assert.ok(Math.abs(col.dx - (0.5 - 0.497033) * col.width) < 0.01);
  const thi = art.propLayout('bamboo-thicket', 100);
  assert.ok(Math.abs(thi.width - 131.6017) < 0.01);
  assert.ok(thi.dx > 7 && thi.dx < 8, 'thicket foot centre shifted right to obstacle centre');
  const fork = art.propLayout('bamboo-fork', 100);
  assert.ok(Math.abs(fork.width - 139.7572) < 0.01);
  const fence = art.propLayout('bamboo-fence', 57);
  assert.equal(fence.width, 57);
  assert.ok(Math.abs(fence.dx - (0.5 - 0.252358) * 57) < 0.01);
  assert.equal(art.propLayout('stone-lantern', 34).width, 34);
  assert.equal(art.propLayout('kyoto-maple', 100), null);
  assert.equal(art.propLayout('bamboo-column', 0), null);
});

function labelRenderer() {
  const canvas = () => {
    const ctx = new Proxy({ globalAlpha: 1, drawImage() {}, createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }), measureText: () => ({ width: 40 }) },
      { get: (o, k) => k === 'isContextLost' ? o[k] : o[k] ?? (() => {}) });
    return { width: 0, height: 0, getContext: () => ctx, addEventListener() {}, ctx };
  };
  const main = canvas(), env = { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, ART: {},
    UI: { readableFont: () => '21px serif' }, document: { createElement: canvas, addEventListener() {} },
    matchMedia: () => ({ matches: false, addEventListener() {} }) };
  env.window = env; vm.createContext(env);
  for (const name of ['viewport', 'renderer']) vm.runInContext(fs.readFileSync('js/' + name + '.js', 'utf8'), env);
  env.RENDERER.init(main);
  return { env, main };
}

test('S4AB HD publishers keep foot anchors, station sign names and tall-prop occlusion parity', () => {
  const { env } = labelRenderer(), r = env.RENDERER;
  env.VIEWPORT.setTiltScale(.60);
  const fake = (w, h, src) => ({ naturalWidth: w, naturalHeight: h, src });
  const houseImg = fake(1465, 1129, 'wagashi.webp');
  const colImg = fake(337, 962, 'column.webp');
  const lanternImg = fake(285, 437, 'lantern.webp');
  const groundImg = fake(768, 768, 'forest-duff.webp');
  let houseLayoutResult = { image: houseImg, role: 'wagashi-shop', width: 170, dx: 5, anchorY: .9858 };
  env.BAMBOO_ART = {
    image: role => ({ 'forest-duff': groundImg, 'produce-house': fake(557, 592, 'produce.webp') }[role] || null),
    houseLayout: () => houseLayoutResult,
    propLayout: (kind, w) => kind === 'bamboo-column' ? { width: w * 1.476575, dx: 2, anchorY: .9595 } : null,
  };
  const sprites = [], shadows = [], tiles = [];
  const sink = {
    shadow(...a) { shadows.push(a); }, sprite(...a) { sprites.push(a); }, unsupported() {},
    tile(key, x, z, size, image, draw, pad) { tiles.push({ key, x, z, size, pad }); if (tiles.length === 1) draw(env.document.createElement('canvas').getContext('2d')); },
  };
  const placed = r.publishBambooHouse(sink, { bType: 'bamboo_produce_house', x: 400, y: 200 });
  assert.equal(placed.title, '山菜屋');
  assert.equal(placed.foot, 248);
  assert.equal(placed.bw, 170);
  const row = sprites.at(-1);
  assert.equal(row[1], 405); assert.equal(row[2], 248); assert.equal(row[3], 248);
  assert.equal(row[4], houseImg);
  assert.equal(row[6].kind, 'building');
  assert.ok(row[6].key.startsWith('wagashi-shop:'));
  assert.equal(shadows.length, 1);
  // formal fallback (no candidate layout) keeps tea/produce widths
  houseLayoutResult = null;
  const fb = r.publishBambooHouse(sink, { bType: 'bamboo_produce_house', x: 400, y: 200 });
  assert.equal(fb.bw, 170);
  assert.ok(sprites.at(-1)[6].key.startsWith('produce-house:'));
  // tall bamboo prop behind viewer -> alpha .36, widened equal-ratio
  const prop = { kind: 'bamboo-column', x: 600, y: 800, width: 100 };
  env.BAMBOO_ART.image = role => role === 'bamboo-column' ? colImg : lanternImg;
  assert.equal(r.publishBambooProp(sink, prop, { x: 600, y: 700 }, null, null), true);
  const prow = sprites.at(-1);
  assert.equal(prow[1], 602);
  assert.ok(Math.abs(prow[5].dw - 147.6575) < 0.01);
  assert.equal(prow[6].alpha, .36);
  assert.equal(prow[6].kind, 'scenery');
  // stone lantern reuses the shared prop_lantern glow key
  assert.equal(r.bambooLanternProp({ kind: 'stone-lantern' }), true);
  assert.equal(r.publishBambooProp(sink, { kind: 'stone-lantern', x: 300, y: 500, width: 34 }, null, null, null), true);
  assert.ok(sprites.at(-1)[6].key.startsWith('prop_lantern:'));
  assert.equal(r.publishBambooProp(sink, { kind: 'kyoto-maple', x: 0, y: 0, width: 50 }, null, null, null), false);
  // floor publishes 512 tiles keyed bamboo-floor
  env.BAMBOO_ART.image = role => role === 'forest-duff' ? groundImg : null;
  r.publishBambooFloor(sink, { left: 0, top: 0, right: 1000, bottom: 700 }, 'ground',
    [{ x: 0, y: 0, w: 900, h: 720, routeProps: [] }]);
  assert.ok(tiles.length >= 4);
  assert.ok(tiles.every(t => t.key.startsWith('bamboo-floor:') && t.size === 512 && t.pad === 12));
  // missing ground waits silently (no throw, no tiles)
  env.BAMBOO_ART.image = () => null;
  const before = tiles.length;
  r.publishBambooFloor(sink, { left: 0, top: 0, right: 1000, bottom: 700 }, 'ground', []);
  assert.equal(tiles.length, before);
});

test('S4AB wiring: game/runtime/entry/contract/server gates present; formal S4 assets untouched', async () => {
  const game = fs.readFileSync('js/game.js', 'utf8');
  assert.match(game, /publishBambooFloor/);
  assert.match(game, /publishBambooHouse\(spatial, actor\.house\)/);
  assert.match(game, /publishBambooProp\(spatial, actor\.routeProp/);
  assert.match(game, /bamboo-sign:/);
  assert.match(game, /hdLab==="s4ab" \? "bamboo-maze"/);
  const runtime = fs.readFileSync('js/hd2d/runtime.mjs', 'utf8');
  assert.match(runtime, /bambooReview\?stage==='bamboo-maze'/);
  assert.match(runtime, /meta\.visualStyle='bamboo'/);
  assert.match(runtime, /s4ab-bamboo/);
  const entry = fs.readFileSync('js/hd2d-entry.mjs', 'utf8');
  assert.match(entry, /lab==='s4ab'/);
  const c = await import('../js/hd2d/contract.mjs');
  assert.equal(c.visualStyleId('bamboo'), 'bamboo');
  assert.notDeepEqual(c.visualProfile('bamboo'), c.visualProfile('original'));
  assert.equal(c.K, .60);
  const serve = fs.readFileSync('tools/serve-tilt.cjs', 'utf8');
  assert.match(serve, /bambooABArt/);
  assert.match(serve, /isBambooAB/);
  // formal assets still match their own manifest (not modified by this slice)
  const formal = JSON.parse(fs.readFileSync('assets/img/stages/bamboo-maze/manifest.json', 'utf8'));
  const sha = p => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
  const loadedRoles = ['scenery/terrain/bamboo-maze__forest-duff.webp', 'scenery/terrain/bamboo-maze__earth-track.webp',
    'scenery/houses/bamboo-maze__tea-house.webp', 'scenery/houses/bamboo-maze__produce-house.webp',
    'scenery/objects/bamboo-maze__bamboo-column.webp', 'scenery/objects/bamboo-maze__bamboo-thicket.webp',
    'scenery/objects/bamboo-maze__bamboo-fork.webp', 'scenery/objects/bamboo-maze__bamboo-fence.webp',
    'scenery/objects/bamboo-maze__stone-lantern.webp', 'scenery/objects/bamboo-maze__shoot-baskets.webp',
    'scenery/objects/bamboo-maze__moss-rocks.webp'];
  for (const suffix of loadedRoles) {
    const row = formal.assets.find(a => a.path.endsWith(suffix));
    assert.ok(row, suffix);
    assert.equal(sha(row.path), row.sha256, suffix);
  }
});
