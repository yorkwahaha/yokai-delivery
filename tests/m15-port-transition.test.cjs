'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto');

const RETIRED_URL = 'assets/img/rain-port/ground_stone_wood_transition_v2.webp';
const URL = 'assets/img/stages/rain-port/scenery/terrain/rain-port__t-stone-wood.webp';
const SOURCE = 'art/stage2-rain-port/scenery/terrain/G_stone_wood_transition_v2.webp';
const SHA = '8ba771c198b48fb601cfc3893d702c8e9540c11b3bf3b11e02def9ea91648215';
const SY = 253;
const SH = 72;
const CENTER = 271;
const NORTH = CENTER - SY;
const SOUTH = SH - NORTH;

function sha(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function loadRenderer(width = 1280, height = 800) {
  const images = [];
  const scales = [];
  const gradient = { addColorStop() {} };
  const canvases = [];
  function canvas() {
    const fills = [];
    const ctx = new Proxy({
      getImageData: (x,y,w,h) => ({data:new Uint8ClampedArray(w*h*4)}),
      getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
      fillRect: (...args) => fills.push(args),
      scale: (...args) => scales.push(args),
      drawImage: (...args) => images.push(args),
      createLinearGradient: () => gradient,
      createRadialGradient: () => gradient,
      measureText: () => ({ width: 40 })
    }, { get: (target, key) => target[key] ?? (() => {}) });
    const c = { width: 0, height: 0, getContext: () => ctx, fills };
    canvases.push(c);
    return c;
  }
  const env = {
    innerWidth: width,
    innerHeight: height,
    devicePixelRatio: 1,
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    document: { createElement: canvas },
    ART: {},
    UI: { readableFont: () => '20px sans-serif' }
  };
  env.window = env;
  const context = vm.createContext(env);
  vm.runInContext(fs.readFileSync('js/viewport.js', 'utf8'), context);
  vm.runInContext(fs.readFileSync('js/renderer.js', 'utf8'), context);
  context.RENDERER.init(canvas());

  return { env: context, canvases, images, scales };
}

function tile() {
  return { complete: true, naturalWidth: 512, naturalHeight: 512, currentSrc: 'fixture' };
}

function arm(r, ready = true) {
  const transition = {
    complete: ready,
    naturalWidth: ready ? 512 : 0,
    naturalHeight: ready ? 512 : 0,
    currentSrc: URL
  };
  r.env.ART.ground_dirt = tile();
  r.env.PORT_ART = { stone: tile(), dock: tile(), stoneVar1: tile(), woodVar1: tile(), stoneWoodV2: transition };
  return transition;
}

function shore(x, y = 0, h = 720) {
  return { x, y, w: 900, h, decor: { port: { shore: true } } };
}

function transitionDraws(r, transition) {
  return r.images.filter(args => args[0] === transition);
}

test('runtime bytes match the approved v2 and the service worker revision', () => {
  const inventory=JSON.parse(fs.readFileSync('docs/ASSET_INVENTORY.json','utf8'));
  const retired=inventory.retired.find(x=>x.path===RETIRED_URL);
  assert.equal(retired?.sha256,SHA);
  assert.ok(!fs.existsSync(RETIRED_URL));
  if(fs.existsSync(retired.archive))assert.equal(sha(retired.archive),SHA);
  const canonical=inventory.files.find(x=>x.path===URL);
  assert.equal(sha(URL),canonical.sha256);
  // SOURCE is an optional ignored review master, not a required checkout
  // asset. The shipping runtime byte hash is the canonical contract.
  const productionStatements=fs.readFileSync('js/assets.js','utf8')
    .split(/\r?\n/).filter(line=>!line.trimStart().startsWith('//')).join('\n');
  assert.ok(!productionStatements.includes(SOURCE),
    'release loader must never fetch ignored authoring masters');
  const sw = fs.readFileSync('service-worker.js', 'utf8');
  assert.match(sw, new RegExp('"' + URL + '"\\s*:\\s*"' + canonical.sha256.slice(0, 24) + '"'));
});

test('bounded HD port seam crops the approved blend band on world coordinates', () => {
  const r=loadRenderer(), transition=arm(r);
  const render=(top,maxY)=>r.env.RENDERER.paintPortBoundedTerrain(r.env.RENDERER.getCtx(),
    {left:0,top,width:1330,height:512},[shore(0),shore(900)],r.env.PORT_ART.stoneVar1,{minY:0,maxY});
  render(240,720);
  render(512,1440);
  const draws=transitionDraws(r,transition);
  assert.ok(draws.length>0);
  for(const args of draws){
    assert.deepEqual(args.slice(1,5),[0,SY,512,SH]);
    assert.equal(Math.abs(args[5]%512),0);
    assert.equal(args[7],512);assert.equal(args[8],SH);
  }
  assert.ok(draws.some(args=>args[5]===512&&args[6]===504-NORTH));
});
function portFloor(r,chunks) {
  r.env.S2_ART_PROD_CACHE={finished:true,loaded:true,tiles:{stoneVariants:[],woodVariants:[],transitions:{h:[],v:[]}}};
  chunks[0].decor.port.bounds={minY:0,maxY:720};
  const p=require('./helpers/hd-floor.cjs').floorProbe(r.env);
  return {p,draw:top=>p.draw('rain-port',chunks,{left:0,top,right:510,bottom:top+500})};
}

test('scrolling publishes the seam only on intersecting tiles and reuses it',()=>{
  const r=loadRenderer(),transition=arm(r),{p,draw}=portFloor(r,[shore(0)]);
  draw(-512);assert.equal(transitionDraws(r,transition).length,0);
  draw(0);const count=transitionDraws(r,transition).length;
  assert.ok(count>0);draw(0);
  assert.equal(transitionDraws(r,transition).length,count);
  assert.equal(p.rows.at(-1)[6].revision,1);
});
test('late image refreshes the terrain cache once', () => {
  const r = loadRenderer();
  const transition = arm(r, false);
  const chunks = [shore(0), { x: 0, y: 720, w: 900, h: 720, decor: { port: { shore: false } } }];
  const {p,draw}=portFloor(r,chunks);
  draw(0);
  assert.equal(p.rows.at(-1)[6].revision,1);
  assert.equal(transitionDraws(r,transition).length,0);
  transition.naturalWidth = 512;
  transition.naturalHeight = 512;
  transition.complete = true;
  draw(0);assert.equal(p.rows.at(-1)[6].revision,2);
  assert.ok(transitionDraws(r,transition).length>0);
  draw(0);assert.equal(p.rows.at(-1)[6].revision,2);
});

test('a missing transition leaves the stone and wood hard edge', () => {
  const r = loadRenderer();
  const transition = arm(r, false);
  const stone = r.env.PORT_ART.stoneVar1;
  const wood = r.env.PORT_ART.woodVar1;
  r.env.RENDERER.setCam(0, 250);
  r.env.RENDERER.paintPortBoundedTerrain(r.env.RENDERER.getCtx(),{left:0,top:240,width:900,height:480},[shore(0)],stone,{minY:0,maxY:720});
  assert.equal(transitionDraws(r, transition).length, 0);
  assert.ok(r.images.some(args => args[0] === stone));
  assert.ok(r.images.some(args => args[0] === wood));
});

for (const stage of ['night-town', 'sakura-pass']) {
  test(stage + ' does not paint the port transition', () => {
    const r = loadRenderer();
    const transition = arm(r);
    r.env.RENDERER.setCam(0, 250);
  require('./helpers/hd-floor.cjs').floorProbe(r.env).draw(stage,[shore(0)]);
    assert.equal(transitionDraws(r, transition).length, 0);
  });
}
