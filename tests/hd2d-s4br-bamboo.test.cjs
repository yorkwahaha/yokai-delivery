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
  const { requestsHD2D } = require('./helpers/hd2d-entry.cjs');
  assert.equal(gate.hd2dLabVersion(HD), 's4br');
  assert.equal(gate.isBambooBRHD2D(HD), true);
  assert.equal(gate.isBambooBRCDE(HD), true);
  assert.equal(gate.bambooBRCDECandidate(CV), true);
  assert.equal(gate.isBambooBRCDE(CV), true);
  assert.equal(gate.isBambooAB(HD), true, 'candidate family includes brcde');
  assert.equal(gate.bambooRevision(HD), 'brcde');
  assert.equal(gate.bambooRevision(CV), 'brcde');
  assert.equal(gate.bambooRevision(L('127.0.0.1', '8860', '?dev=1&hd2d=s4ab')), 'ab');
  assert.equal(requestsHD2D(HD, gate), true);
  assert.equal(requestsHD2D(CV, gate), true);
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

test('S4BR loads downscaled objects/br buildings (equal ratio, sources intact) + 9 canonical tiles/props', async () => {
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
  // R2: tiles/props are canonical assets for every entry point.
  for (const p of ['scenery/terrain/bamboo-maze__forest-duff.webp', 'scenery/objects/bamboo-maze__bamboo-column.webp'])
    assert.ok(loaded.includes('assets/img/stages/bamboo-maze/' + p), p);
  assert.ok(!loaded.some(p => p.includes('art/dev-runtime/img/stages/bamboo-maze/tiles/') || p.includes('art/dev-runtime/img/stages/bamboo-maze/props/')));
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
  assert.match(entry,/import\(.*runtime.mjs/);
  const serve = fs.readFileSync('tools/serve-tilt.cjs', 'utf8');
  assert.match(serve, /scene-br/);
  assert.match(serve, /isBambooBRCDE/);
  const game = fs.readFileSync('js/game.js', 'utf8');
  assert.match(game, /backgroundForChunk/);
  assert.match(game, /placed\.centerX/);
  const renderer = fs.readFileSync('js/renderer.js', 'utf8');
  assert.match(renderer, /homestead plots/);
  assert.match(renderer, /BAMBOO_ART\?\.mode\?\.\(\)/);
  const formal = JSON.parse(fs.readFileSync('assets/img/stages/bamboo-maze/manifest.json', 'utf8'));
  for (const suffix of ['scenery/terrain/bamboo-maze__forest-duff.webp', 'scenery/houses/bamboo-maze__tea-house.webp', 'scenery/objects/bamboo-maze__bamboo-column.webp']) {
    const row = formal.assets.find(a => a.path.endsWith(suffix));
    assert.equal(sha(row.path), row.sha256, suffix);
  }
});

test('M7-R: public HD defaults follow the shared profiles, LAN 8857 acceptance is isolated and exact', async () => {
  const gate = require('../js/dev-mode.js');
  const { requestsHD2D } = require('./helpers/hd2d-entry.cjs');
  const withProtocol = loc => ({ protocol: 'http:', ...loc });
  const PUB = withProtocol(L('192.168.50.107', '8857', ''));
  const LAN = withProtocol(L('192.168.50.107', '8857', '?dev=1&hd2d=s4br'));
  const LAN_PERF = withProtocol(L('192.168.50.107', '8857', '?dev=1&hd2d=s4br&perf=1'));
  const { STAGE_RENDER_PROFILES } = await import('../js/hd2d/contract.mjs');
  assert.equal(requestsHD2D(PUB, gate), true);
  assert.equal(gate.isDevMode(PUB), false);
  assert.equal(gate.sessionKey(PUB), gate.OFFICIAL_KEY);
  assert.deepEqual(Object.keys(STAGE_RENDER_PROFILES),
    ['night-town','rain-port','sakura-pass','bamboo-maze','hyakki-kyoto','snow-temple','spirit-ferry','yomi']);
  const runtime = fs.readFileSync('js/hd2d/runtime.mjs', 'utf8');
  assert.match(runtime, /Object\.hasOwn\(STAGE_RENDER_PROFILES,stage\)/);
  assert.doesNotMatch(runtime, /publicMode&&\(stage==='rain-port'\|\|stage==='bamboo-maze'\)/);
  assert.match(runtime, /perfStageAllowed=stage==='night-town'/);
  assert.equal(gate.isBambooLanHd(LAN), true);
  assert.equal(gate.isBambooLanHd(LAN_PERF), true);
  assert.equal(gate.hd2dLabVersion(LAN), 's4br');
  assert.equal(gate.hd2dLabVersion(LAN_PERF), 's4br');
  assert.equal(requestsHD2D(LAN, gate), true);
  assert.equal(gate.isPublicHD2D(LAN), false);
  assert.equal(gate.sessionKey(LAN), 'yokai-hd2d-s4br-bamboo-maze-lan-v1');
  assert.equal(gate.sessionKey(LAN_PERF), 'yokai-hd2d-s4br-bamboo-maze-lan-v1');
  assert.notEqual(gate.sessionKey(LAN), gate.sessionKey(HD));
  assert.equal(gate.requestedStage(LAN, NODES), 'bamboo-maze');
  assert.equal(gate.usesStandardRules(LAN), true);
  assert.equal(gate.bambooRevision(LAN), null, 'LAN acceptance uses formal assets, not the brcde candidate');
  const bad = [
    L('192.168.50.107', '8860', '?dev=1&hd2d=s4br'),
    L('192.168.50.107', '8857', '?dev=1&hd2d=s4br&bossLab=configure'),
    L('192.168.50.107', '8857', '?dev=1&hd2d=s4br&perf=0'),
    L('192.168.50.107', '8857', '?dev=1&hd2d=s4br&perf=1&perf=1'),
    L('192.168.50.107', '8857', '?dev=1&hd2d=s4br&x=1'),
    L('8.8.8.8', '8857', '?dev=1&hd2d=s4br'),
  ].map(withProtocol);
  for (const loc of bad) assert.equal(gate.isBambooLanHd(loc), false, JSON.stringify(loc));
});

function loadFormalHdBamboo(location, dims = new Map()) {
  const loaded = [];
  class Image {
    set src(p) {
      const d = dims.get(p) || [100, 100];
      [this.naturalWidth, this.naturalHeight] = d;
      this.path = p;
      loaded.push(p);
    }
    get src() { return this.path; }
  }
  const env = {
    Image,
    DEV_MODE: {
      isBambooAB: () => false,
      bambooRevision: () => null,
      isStageLab: () => false,
      isPublicHD2D: require('../js/dev-mode.js').isPublicHD2D,
      isBambooLanHd: loc => loc === LAN_FORMAL,
    },
    location,
  };
  env.window = env;
  vm.createContext(env);
  for (const name of ['stage-route-layouts', 'bamboo-art'])
    vm.runInContext(fs.readFileSync(`js/${name}.js`, 'utf8'), env);
  return { env, loaded };
}
const PUBLIC_FORMAL = L('192.168.50.107', '8857', '');
const LAN_FORMAL = L('192.168.50.107', '8857', '?dev=1&hd2d=s4br&perf=1');

test('layered S4 preserves pass/depth/tie order with borrowed rows and frame-local texture identities', async () => {
  const {orderPasses,makeFrameLookup}=await import('../js/hd2d/world.mjs');
  const {Pass}=await import('../js/hd2d/contract.mjs');
  const passes=Object.values(Pass).map(()=>[]), ordered=[];
  const rows=Array.from({length:2048},(_,i)=>({pass:(i*13)%7,depth:(i*19)%31-15,order:i}));
  for(const count of [2048,14,0,1951]){
    ordered.length=0;
    orderPasses({rows,count},passes,ordered);
    const reference=rows.slice(0,count).sort((a,b)=>a.pass-b.pass||a.depth-b.depth||a.order-b.order);
    assert.equal(ordered.length,count);
    assert.ok(reference.every((v,i)=>ordered[i]===v));
    assert.ok(passes.every(p=>!p.length));
  }
  const textures=new Map(), src={}, box={u:0,v:0,uw:.5,vh:.5};
  let loads=0;
  const lookup=makeFrameLookup(textures,(source,rev,kind,phase,b)=>{
    const key=++loads, map={userData:{_texKey:key}};
    textures.set(key,{map});
    return map;
  });
  const at=(frame=1,rev=0,kind='enemy',phase='run')=>lookup(frame,src,rev,kind,phase,box);
  const a=at();
  box.u=.5;
  const b=at();
  assert.notEqual(b,a);
  assert.equal(at(),b);
  box.u=0;
  assert.equal(at(),a);
  assert.notEqual(at(1,1),a);
  assert.notEqual(at(1,0,'player'),a);
  assert.notEqual(at(1,0,'enemy','idle'),a);
  textures.delete(a.userData._texKey);
  const fresh=at();
  assert.notEqual(fresh,a);
  assert.equal(at(),fresh);
  const next=at(2);
  assert.notEqual(next,fresh);
  assert.equal(at(2),next);
  assert.equal(loads,7);
});

test('depth groups use original light matrices, leave overflow and houses alone, release on exit', async () => {
  const {makeDepthGroups}=await import('../js/hd2d/world.mjs');
  const T=await import('../js/hd2d/vendor/three.module.js');
  const scene=new T.Scene(), sun=new T.DirectionalLight(), plane=new T.PlaneGeometry();
  const map=new T.Texture(), material=new T.MeshLambertMaterial({map,side:T.DoubleSide,alphaTest:.12});
  const groups=makeDepthGroups(scene,sun,plane), solids=new Map();
  for(let i=0;i<130;i++){
    const mesh=new T.Mesh(plane,material);
    mesh.position.set(i+.375,12,3);
    mesh.castShadow=true;
    mesh.frustumCulled=false;
    solids.set(i,{mesh,lastKind:i===129?'building':'scenery'});
  }
  const mask=sun.shadow.camera.layers.mask;
  try{
    assert.equal(groups.begin(solids),128);
    const batch=scene.children[0];
    assert.equal(batch.count,128);
    assert.ok(!batch.layers.test(new T.Camera().layers));
    assert.ok(batch.layers.test(sun.shadow.camera.layers));
    const first=solids.get(0).mesh;
    assert.equal(first.castShadow,false);
    assert.equal(solids.get(128).mesh.castShadow,true);
    assert.equal(solids.get(129).mesh.castShadow,true);
    const mv=new T.Matrix4().multiplyMatrices(sun.shadow.camera.matrixWorldInverse,first.matrixWorld);
    assert.deepEqual(batch.instanceMatrix.array.slice(0,16),Float32Array.from(mv.elements));
    batch.modelViewMatrix.copy(mv);
    batch.onBeforeShadow();
    assert.ok(batch.modelViewMatrix.equals(new T.Matrix4()));
  }finally{groups.end();}
  assert.equal(sun.shadow.camera.layers.mask,mask);
  assert.ok([...solids.values()].every(s=>s.mesh.castShadow));
  assert.equal(scene.children[0].visible,false);
  assert.equal(scene.children[0].material,null);
  assert.equal(groups.begin(solids),0);
  groups.end();
  groups.dispose();
  assert.equal(scene.children.length,0);
  material.dispose();plane.dispose();map.dispose();sun.dispose();
});

test('HD bamboo collection shares only a synchronous visual decision and releases it on error', () => {
  const gate = require('../js/dev-mode.js');
  const lan = {...LAN_FORMAL,protocol:'http:'};
  const {env} = loadFormalHdBamboo(lan);
  const art = env.BAMBOO_ART;
  let reads = 0;
  env.DEV_MODE = {...gate, isBambooLanHd(loc) { reads++; return gate.isBambooLanHd(loc); }};
  const chunk = {cx:2,cy:2,x:1800,y:1200,w:900,h:600};
  const sink = {};
  function inspect(target) {
    assert.equal(target,sink);
    const props = art.backgroundForChunk(2,2,chunk);
    return [art.formalHd(), art.mode(), art.groundingActive(), art.forestActive(),
      props, Array.from({length:120},(_,i)=>art.propLayout('bamboo-column',100+i))];
  }
  const old = inspect(sink);
  assert.ok(reads>=120);
  reads=0;
  assert.deepEqual(art.collectHd(inspect,sink),old);
  assert.equal(reads,0);
  assert.equal(art.collectHd(()=>art.collectHd(()=>art.formalHd())),true);
  assert.equal(reads,0);
  assert.throws(()=>art.collectHd(()=>{throw Error('collect');}),/collect/);
  env.location={...PUBLIC_FORMAL,protocol:'http:'};
  assert.equal(art.formalHd(),false);
  assert.deepEqual(art.collectHd(inspect,sink),old);
  assert.throws(()=>art.collectHd(()=>{throw Error('collect');}),/collect/);
  assert.equal(art.formalHd(),false);
  for(const loc of [{...lan,hash:'#x'},
    {...lan,search:LAN_FORMAL.search+'&perf=1'}, {...lan,port:'8858'},
    {...lan,hostname:'example.org'}]) {
    env.location=loc;
    assert.deepEqual(art.collectHd(inspect,sink),old);
    assert.ok(art.collectHd(()=>art.propLayout('bamboo-column',100)).width>0);
  }
  env.location=lan;
  assert.deepEqual(art.collectHd(inspect,sink),old);
  const br=loadBambooBR().env;
  for (const mode of ['full','br','ab','brc','full']) {
    br.__YOKAI_S4_MODE__=mode;
    assert.equal(br.BAMBOO_ART.collectHd(()=>br.BAMBOO_ART.mode()),mode);
  }
});

test('Formal HD bamboo-art: public HD matches LAN with six buildings and no DEV images', () => {
  const pub = loadFormalHdBamboo(PUBLIC_FORMAL);
  assert.equal(pub.env.BAMBOO_ART.formalHd(), false, 'Canvas recovery outside HD collection');
  assert.equal(pub.env.BAMBOO_ART.revision(), null);
  const { env, loaded } = loadFormalHdBamboo(LAN_FORMAL);
  const art = env.BAMBOO_ART;
  assert.equal(art.formalHd(), true);
  assert.equal(art.revision(), 'formal');
  assert.equal(art.mode(), 'full');
  assert.equal(art.groundingActive(), true);
  assert.equal(art.forestActive(), true);
  assert.deepEqual({ ...art.modeFeatures() }, { grounding: true, forest: true, light: true, depth: true });
  art.load();
  assert.ok(loaded.length > 0 && loaded.every(p => p.startsWith('assets/img/')), 'formal assets only');
  const publicArt = pub.env.BAMBOO_ART;
  publicArt.load();
  assert.deepEqual(pub.loaded,loaded);
  assert.deepEqual(publicArt.collectHd(()=>({...publicArt.modeFeatures()})),{...art.modeFeatures()});
  const stations = env.STAGE_ROUTE_LAYOUTS['bamboo-maze'].stations;
  const roles = stations.map(([x, y], i) => {
    const bType = i % 2 === 0 ? 'bamboo_tea_house' : 'bamboo_produce_house';
    const layout = art.houseLayout({ bType, x, y: y * 1.2 });
    assert.ok(layout, 'station ' + i);
    return layout.role;
  });
  assert.deepEqual([...new Set(roles)], ['tea-house', 'shop', 'storehouse', 'pavilion', 'shrine', 'workshop']);
  assert.ok(art.propLayout('bamboo-column', 100), 'formal HD prop layout active');
  assert.ok(art.backgroundForChunk(0, 0, { cx: 0, cy: 0, x: 0, y: 0, w: 900, h: 600 }).length >= 0);
});

test('R2: 9 canonical tiles/props match manifest-s4ab candidate SHA and formal manifest', () => {
  const ab = JSON.parse(fs.readFileSync(path.join(DEV_STAGE, 'manifest-s4ab.json'), 'utf8'));
  const formal = JSON.parse(fs.readFileSync(`assets/img/${STAGE}/manifest.json`, 'utf8'));
  const promoted = ab.items.filter(i => i.folder === 'tiles' || i.folder === 'props');
  assert.equal(promoted.length, 9);
  for (const item of promoted) {
    assert.ok(item.candidate.startsWith('assets/img/'), item.candidate);
    assert.equal(sha(item.candidate), item.candidate_sha256, item.candidate);
    const row = formal.assets.find(a => a.path === item.candidate);
    assert.ok(row, item.candidate);
    assert.equal(row.sha256, item.candidate_sha256, item.candidate);
    assert.deepEqual(row.size, item.size, item.candidate);
    assert.equal(fs.existsSync(`art/dev-runtime/img/stages/bamboo-maze/${item.folder}/bamboo-maze__${item.role}.webp`), false, 'dev-runtime duplicate removed');
  }
});

test('S4 R1 perf wiring: restartOverrun + storage isolation + stage-parameterized gates', () => {
  const game = fs.readFileSync('js/game.js', 'utf8');
  assert.match(game, /const bambooLanStorageKey = window\.DEV_MODE\?\.isBambooLanHd/);
  assert.match(game, /bambooLanStorageKey \? bambooLanStorageKey \+ ":overworld\.lastNode"/);
  assert.match(game, /isBambooLanHd\?\.\(window\.location\)\r?\n    \? window\.DEV_MODE\.sessionKey\(window\.location\) \+ ":tutorial-v1"/);
  assert.match(game, /\(\(lanExportStorageKey \|\| bambooLanStorageKey\) && \{/);
  assert.match(game, /const expectedStage = lanExportStorageKey \? "night-town" : "bamboo-maze"/);
  const perf = fs.readFileSync('js/port-performance.js', 'utf8');
  assert.match(perf, /const bambooLanPerf = platform\.DEV_MODE\?\.isBambooLanHd/);
  assert.match(perf, /const perfStageAllowed = stage => stage === "night-town"/);
  assert.match(perf, /iso\.id !== "no-rain"/);
  assert.match(perf, /notApplicable:effectiveIsolations\.length/);
  assert.match(perf, /stored\.stage == null \|\| stored\.stage===initial\.state\?\.stage/);
});

test('S4 strip geometry: sceneryStripQuads trims transparent margins with 1px gutter and skips dense art', async () => {
  const { sceneryStripQuads } = await import('../js/hd2d/contract.mjs');
  const w = 100, h = 200;
  // Empty image -> null
  assert.equal(sceneryStripQuads(new Uint8ClampedArray(w * h * 4), w, h), null);
  // Dense opaque image (>=85% coverage) -> null
  const dense = new Uint8ClampedArray(w * h * 4);
  for (let i = 3; i < dense.length; i += 4) dense[i] = 255;
  assert.equal(sceneryStripQuads(dense, w, h), null);
  // Sparse bamboo-like stalk in center (x: 40..59, y: 20..179) -> ~20% area, disjoint strips covering all opaque pixels
  const sparse = new Uint8ClampedArray(w * h * 4);
  for (let y = 20; y < 180; y++) {
    for (let x = 40; x < 60; x++) sparse[(y * w + x) * 4 + 3] = 255;
  }
  const res = sceneryStripQuads(sparse, w, h, 48, 16);
  assert.ok(res && res.quads.length >= 3 && res.areaRatio < 0.35);
  for (const q of res.quads) {
    assert.ok(Math.abs(q.x0 - (q.u0 - 0.5)) < 1e-9);
    assert.ok(Math.abs(q.x1 - (q.u1 - 0.5)) < 1e-9);
    assert.ok(Math.abs(q.y0 - (q.v0 - 0.5)) < 1e-9);
    assert.ok(Math.abs(q.y1 - (q.v1 - 0.5)) < 1e-9);
    assert.ok(q.u0 <= 39 / w + 1e-9 && q.u1 >= 61 / w - 1e-9);
  }
});

test('makeDepthGroups batches strip-geometry FrontSide/shadowDoubleSide scenery separately from plane', async () => {
  const { makeDepthGroups } = await import('../js/hd2d/world.mjs');
  const T = await import('../js/hd2d/vendor/three.module.js');
  const scene = new T.Scene(), sun = new T.DirectionalLight(), plane = new T.PlaneGeometry();
  const stripGeo = new T.PlaneGeometry();
  stripGeo.userData.stripQuads = [{ u0: 0, u1: 1, v0: 0, v1: 1, x0: -.5, x1: .5, y0: -.5, y1: .5 }];
  const mapA = new T.Texture(), mapB = new T.Texture();
  const matStrip = new T.MeshLambertMaterial({ map: mapA, side: T.FrontSide, alphaTest: .12 });
  matStrip.shadowSide = T.DoubleSide;
  const matPlane = new T.MeshLambertMaterial({ map: mapB, side: T.DoubleSide, alphaTest: .12 });
  const groups = makeDepthGroups(scene, sun, plane), solids = new Map();
  for (let i = 0; i < 4; i++) {
    const m = new T.Mesh(i < 2 ? stripGeo : plane, i < 2 ? matStrip : matPlane);
    m.castShadow = true; m.frustumCulled = false;
    solids.set(i, { mesh: m, lastKind: 'scenery' });
  }
  try {
    assert.equal(groups.begin(solids), 256);
    assert.equal(groups.count, 4);
    assert.equal(scene.children.length, 2);
    assert.equal(scene.children[0].geometry, stripGeo);
    assert.equal(scene.children[1].geometry, plane);
    assert.ok([...solids.values()].every(s => s.mesh.castShadow === false));
  } finally { groups.end(); }
  assert.ok([...solids.values()].every(s => s.mesh.castShadow === true));
  groups.dispose();
  assert.equal(scene.children.length, 0);
  matStrip.dispose(); matPlane.dispose(); stripGeo.dispose(); plane.dispose(); mapA.dispose(); mapB.dispose(); sun.dispose();
});
