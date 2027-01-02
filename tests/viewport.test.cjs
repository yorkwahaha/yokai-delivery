const test = require('node:test');
const assert = require('node:assert/strict');
const viewport = require('../js/viewport.js');
test('every entry uses the same reversible oblique camera and world spacing',()=>{
  const old=global.location;
  try {
    const k=.6, spacing=1.2;
    for(const query of ['', '?dev=1&tilt=0.85','?tilt=0.70','?tilt=0.60','?tilt=0.60&spacing=1','?tilt=1','?tilt=off','?tilt=0.01']) {
      global.location={search:query};
      assert.equal(viewport.tiltScale(),k);
      assert.equal(viewport.spacingScaleY(),spacing);
      const cam={x:500,y:290},shake={x:4,y:-2};
      const s=viewport.worldToScreen(703,444,cam,shake);
      assert.equal(s.x,207);
      assert.ok(Math.abs(s.y-152*k)<1e-8);
      const w=viewport.screenToWorld(s.x,s.y,cam,shake);
      assert.ok(Math.abs(w.x-703)<1e-8&&Math.abs(w.y-444)<1e-8);
      const a=viewport.bounds(),b=viewport.worldBounds();
      assert.equal(b.width,a.width);
      assert.ok(Math.abs(b.height-a.height/k)<1e-8);
      const events=[],ctx={save(){events.push('save')},restore(){events.push('restore')},translate(x,y){events.push(['translate',x,y])},scale(x,y){events.push(['scale',x,y])}};
      viewport.upright(ctx,20,40,()=>events.push('draw'));
      assert.deepEqual(events,k===1?['draw']:['save',['translate',20,40],['scale',1,1/k],['translate',-20,-40],'draw','restore']);
    }
  }finally{global.location=old;}
});


test('viewport and bounds reuse their objects until window dimensions change',()=>{
  const oldW=global.innerWidth,oldH=global.innerHeight;
  try{
    global.innerWidth=568;global.innerHeight=320;
    const v=viewport.get(),b=viewport.bounds(),h=viewport.hudBounds();
    for(let i=0;i<100;i++){assert.equal(viewport.get(),v);assert.equal(viewport.bounds(),b);assert.equal(viewport.hudBounds(),h);}
    global.innerWidth=844;assert.notEqual(viewport.get(),v);assert.notEqual(viewport.bounds(),b);assert.notEqual(viewport.hudBounds(),h);
  }finally{global.innerWidth=oldW;global.innerHeight=oldH;}
});
test('fullscreen preserves uniform scale and keeps the complete interface visible', () => {
  for (const [w, h] of [[844,390], [1280,800], [1920,1080], [1024,768], [390,844]]) {
    const v = viewport.calculate(w,h);
    assert.ok(Math.abs(v.width * v.scale - w) < 0.001);
    assert.ok(Math.abs(v.height * v.scale - h) < 0.001);
    assert.ok(v.width >= 900 && v.height >= 600);
    assert.ok(Math.abs((450 + v.offsetX) * v.scale - w/2) < 0.001);
    assert.ok(Math.abs((300 + v.offsetY) * v.scale - h/2) < 0.001);
  }
});

test('each HUD edge adds exactly 20 CSS pixels across screen scales', () => {
  const oldW = global.innerWidth, oldH = global.innerHeight;
  try {
    for (const [w, h] of [[844,390], [1024,768], [1920,1080]]) {
      global.innerWidth = w; global.innerHeight = h;
      const b = viewport.bounds(), hud = viewport.hudBounds(), { scale } = viewport.get();
      for (const distance of [hud.left-b.left, hud.top-b.top, b.right-hud.right, b.bottom-hud.bottom]) {
        assert.ok(Math.abs(distance * scale - 20) < 0.001);
      }
    }
  } finally { global.innerWidth = oldW; global.innerHeight = oldH; }
});

test('public routes lock tilt and spacing, including legacy URLs and invalid DEV requests',()=>{
  const vm=require('node:vm'), src=require('node:fs').readFileSync('js/viewport.js','utf8');
  for(const hostname of ['localhost','school.example'])for(const search of ['', '?tilt=1&spacing=1','?tilt=off','?tilt=0.85','?dev=0&tilt=2d','?dev=1&tilt=off','?renderer=canvas&tilt=1']){
    const env={location:{hostname,search},DEV_MODE:require('../js/dev-mode.js')};
    vm.runInNewContext(src,env);
    const v=env.VIEWPORT;
    assert.equal(v.tiltScale(),.6);
    for (const method of ['setTiltScale','animateTiltScale','advanceTilt','tiltTargetScale'])
      assert.equal(v[method], undefined);
    assert.equal(v.spacingScaleY(),1.2);
  }
});
