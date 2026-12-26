'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');

test('trim retains one-alpha texels, linear gutter and mirrored atlas frame coordinates', async () => {
  const {alphaWindow,windowUV,placeSprite,Pass}=await import('../js/hd2d/contract.mjs');
  const rgba=new Uint8ClampedArray(8*8*4);
  assert.equal(alphaWindow(rgba,8,8),null);
  rgba[(2*8+3)*4+3]=1;rgba[(6*8+7)*4+3]=255;
  assert.deepEqual(alphaWindow(rgba,8,8),{x:2,y:1,w:6,h:7});
  for(const scaleX of [1,-1])for(const scaleY of [1,-1]){
    const row={x:5,z:6,height:0,pass:Pass.actor,scaleX,scaleY,angle:.6,
      box:{dx:-20,dy:-30,dw:40,dh:32,u:.5,v:.25,uw:.5,vh:.25}};
    const p=placeSprite(row,{}), before={...p};
    const crop={u:.625,v:.5,uw:.375,vh:.21875};
    windowUV(p,crop);
    assert.equal(p.x,before.x);assert.equal(p.z,before.z);
    for(const t of [0,.5,1]){
      assert.ok(Math.abs(crop.u+(p.u+p.uw*t)*crop.uw-before.u-before.uw*t)<1e-7);
      assert.ok(Math.abs(crop.v+(p.v+p.vh*t)*crop.vh-before.v-before.vh*t)<1e-7);
    }
  }
});

test('sparse strip atlas preserves every nonzero texel once and carries adjacent filter rows', async () => {
  const {alphaWindow,stripAtlas}=await import('../js/hd2d/contract.mjs');
  const w=420,h=97,pixels=new Uint8ClampedArray(w*h*4);
  for(let y=0;y<h;y++)for(const x of [0,10+y,415,419]){
    pixels.set([x%256,y,99,1],(y*w+x)*4);
  }
  const atlas=stripAtlas(pixels,w,h,alphaWindow(pixels,w,h));
  assert.ok(atlas.data.length<pixels.length/2);
  const seen=new Uint8Array(w*h);
  for(const s of atlas.strips){
    assert.ok(s.left+s.width<=atlas.width && s.base+s.bottom-s.top<=atlas.height);
    for(let y=s.top;y<s.bottom;y++)for(let x=s.x;x<s.x+s.width;x++){
      const i=(y*w+x)*4,j=((s.base+y-s.top)*atlas.width+s.left+x-s.x)*4;
      assert.deepEqual(atlas.data.subarray(j,j+4),pixels.subarray(i,i+4));
      if(y>=s.y && y<s.end)seen[i/4]++;
    }
  }
  for(let i=0;i<w*h;i++)if(pixels[i*4+3])assert.equal(seen[i],1);
  pixels.fill(255);
  assert.equal(stripAtlas(pixels,w,h,alphaWindow(pixels,w,h)),null);
});

test('mixed particle blend shares batches without crossing texture limits or portrait order', async () => {
  const {hintSpriteBatches}=await import('../js/hd2d/contract.mjs');
  const rows=['a','b','a','c','portrait','a'].map((image,i)=>({image,blend:i%2?'lighter':null}));
  hintSpriteBatches(rows,r=>r.image==='portrait'?2:1,r=>r.image,2,32,true);
  assert.deepEqual([rows[0].batchCapacityHint,rows[3].batchCapacityHint,rows[5].batchCapacityHint],[3,1,1]);
});

test('delivery ring keeps the clockwise remainder and a full ring', async () => {
  const {deliveryRingKeeps} = await import('../js/hd2d/contract.mjs');
  const aspect = 2;
  const at = (u, v, cut) => deliveryRingKeeps(u, v, cut, aspect, aspect);
  assert.equal(at(1, 0.5, 1), true);
  assert.equal(at(1, 0.5, 0), false);
  // East is the first quadrant clockwise from the top, so half-time has erased it.
  assert.equal(at(1, 0.5, 0.5), false);
  // v=1 is the canvas top for this decal; west stays inside the remaining half.
  assert.equal(at(0.5, 1, 0.5), true);
  assert.equal(at(0, 0.5, 0.5), true);
});

test('decal billboards stand up without changing flat decals', async () => {
  const {Pass, placeSprite, makePresentation} = await import('../js/hd2d/contract.mjs');
  const box = {dx:-5, dy:-4, dw:10, dh:8};
  const base = {x:10, z:20, pass:Pass.decal, scaleX:1, scaleY:1, angle:0, height:0, box};
  const flat = placeSprite({...base}, {});
  const stood = placeSprite({...base, billboard:true}, {});
  assert.equal(flat.byY, 0);
  assert.ok(stood.byY > 1);
  const presentation = makePresentation();
  presentation.begin({});
  const row = presentation.add(Pass.decal, null, 0, 0, 0);
  row.billboard = true;
  presentation.finish();
  presentation.begin({});
  presentation.begin({});
  const reused = presentation.add(Pass.decal, null, 1, 1, 1);
  assert.equal(reused, row);
  assert.equal(reused.billboard, false);
});

test('perf stress loads use real spawn, patrol, boss and cleanup paths only under diagnostics', () => {
  const game = read('js/game.js');
  for (const name of ['early','mid','late','extreme','boss'])
    assert.ok(game.includes(`\n    ${name}:{`), name);
  assert.match(game, /addSpawnEnemy\(preset\.tier, pos, false\)/);
  assert.match(game, /e\.perfStress = true; e\.hp = e\.max = 99999; e\.speed = Math\.max\(e\.speed \|\| 0, 165\)/);
  assert.match(game, /function spawnPerfStressBoss\(\)/);
  assert.match(game, /bossBlueprint\(waveIndex\)/);
  assert.match(game, /perfStressRoute = pickPerfStressRoute\(\)/);
  assert.match(game, /keys\.add\(a\)/);
  assert.match(game, /enemies = enemies\.filter\(e => !e\.perfStress\)/);
  assert.match(game, /enemies = enemies\.filter\(e => e\.perfStress \|\| e\.type === "boss"\)/);
  assert.match(game, /Object\.assign\(WL, perfStressSavedWL\)/);
  assert.match(game, /applyPerfStress\(config\)/);
  assert.match(game, /if \(portPerf\) tickPerfStress\(wallDt\)/);
  assert.match(game, /oil = Math\.max\(oil, maxOil\*\.75\)/);
  // R3: deferred init makes pre-run and in-run activation converge, and
  // lab-only guards keep level-up/quiz/death/natural spawns from
  // interrupting a stress run.
  assert.match(game, /perfStressRunId = perfRun/);
  assert.match(game, /if \(!perfStressReady \|\| perfStressRunId !== perfRun\) initPerfStress/);
  assert.match(game, /skillSet === "katana1"/);
  assert.match(game, /!perfStressActive && xp >= xpNeed\(\)/);
  assert.match(game, /if \(perfStressActive\) \{ oil = Math\.max\(oil, maxOil\*\.75\); return; \}/);
  assert.match(game, /const pressure = perfStressActive \|\|/);
  assert.match(game, /while \(!perfStressActive && !expansionLabRound/);
  assert.match(game, /bossCurseRemaining <= 0 && !perfStressActive\)/);
  const skillfx = read('js/skillfx.js');
  assert.match(skillfx, /PORT_PERF\?\.skill\?\.\(id,event\)/);
  const world = read('js/hd2d/world.mjs');
  assert.match(world, /textureRequests\+\+/);
  assert.match(world, /textureCreations\+\+/);
  assert.match(world, /textureCreations,textureRequests,spriteCropEligibleCreations,spriteCropExtendedCreations,textureCount/);
  assert.match(world, /reuploadByKind\[kind\]/);
  assert.match(world, /setPlayerHalfRes\(value\)\{/);
  assert.match(world, /switchPending\.add\(key\)/);
  assert.match(world, /textureSwitchCreations\+\+/);
  assert.match(world, /textureFirstCreations\+\+/);
  assert.match(world, /const half = playerHalfResEnabled && kind==='player'/);
  assert.match(world, /gpuTimerSupported:!!extension/);
  assert.match(game, /Math\.round\(\(h\.t\|\|0\)\*30\)/);
  assert.match(game, /hitsTile/);
  assert.match(game, /Math\.round\(visualElapsed\*30\)/);
  assert.match(world, /evictionBytesByKind\[entry\.kind\]/);
  assert.match(world, /textureClassBytes\(\)/);
  assert.match(world, /cls === 'boss' \? 3 : 4/);
  assert.match(world, /entry\.kind==='boss'\) && frame-entry\.seen<=1200/);
});

test('layered delivery barrier does not key the ring on animation time', () => {
  const game = read('js/game.js');
  const perf = read('js/port-performance.js');
  assert.match(game, /drawDeliverySanctuaryMist\(job, timerFraction\)/);
  assert.match(game, /\[job\.barrierTimer,animElapsed,tiltK\(\),liveMotion\(\)\]\.join\(":"\)/);
  assert.match(game, /const ringKey = "ring:" \+ Math\.round\(k \* 1000\)/);
  assert.doesNotMatch(game.slice(game.indexOf('function paintLayeredDeliveryBarrier'), game.indexOf('function paintDeliveryReadingBarrier')), /animElapsed/);
  assert.match(perf, /deliveryBarrier: \["配送結界","layered","original","off"\]/);
  const {createDiagnostics} = require('../js/port-performance.js');
  const diagnostics = createDiagnostics();
  assert.equal(diagnostics.configure({deliveryReading:true, deliveryBarrier:'original'}).deliveryBarrier, 'original');
  assert.equal(diagnostics.report().config.deliveryReading, true);
  assert.throws(() => diagnostics.configure({deliveryBarrier:'hidden'}), RangeError);
});
