'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');

test('only S4 suppresses the three planes by default, with or without DEV', async () => {
  const {createWorldMistPolicy} = await import('../js/hd2d/world.mjs');
  for (const gate of [false,true]) {
    const p = createWorldMistPolicy(gate);
    for (const stage of ['night-town','rain-port','sakura-pass','hyakki-kyoto','snow-temple','spirit-ferry','yomi']) {
      assert.equal(p.forStage(stage),false);
      assert.equal(p.setOff(true).ok,false);
    }
    assert.equal(p.forStage('bamboo-maze'),true);
    assert.deepEqual(p.setOff(false).ok,gate);
    assert.equal(p.forStage('bamboo-maze'),!gate);
    p.setOff(null);
    assert.equal(p.forStage('bamboo-maze'),true);
    if (gate) {
      for (const prior of [true,false]) {
        p.setOff(prior);
        const saved = p.off;
        assert.deepEqual([false,true,false].map(off=>{
          p.setOff(off);
          return p.forStage('bamboo-maze') ? 0 : 3;
        }),[3,0,3]);
        p.setOff(saved);
        assert.equal(p.off,prior);
      }
      assert.equal(p.forStage('rain-port'),false);
      assert.equal(p.forStage('bamboo-maze'),true);
    }
  }
});

test('S4 default is independent of the DEV override and reuses the 3-layer hide path', () => {
  const world = read('js/hd2d/world.mjs');
  const runtime = read('js/hd2d/runtime.mjs');
  const panel = read('js/port-performance.js');
  assert.match(world, /const v1MistGate = sceneryIsoGate/);
  assert.match(world, /const v1MistOff = worldMist\.forStage\(meta\.stage\)/);
  const game = read('js/game.js');
  assert.match(game, /function start\(stageId = STAGE\.id\)[\s\S]{0,450}if \(bambooLanStorageKey\) window\.HD2D_V04R\?\.setV1MistOff\?\.\(null\)/);
  assert.match(game, /start\(STAGE\.id\);[\s\S]{0,160}if \(compareMist\) hd\.setV1MistOff\?\.\(false\)/);
  assert.match(world, /layer\.visible = isoCase==='mist' \? false : sakuraStage \? sakuraMist && meta\.fog > 0 : meta\.fog > 0;/);
  assert.match(runtime, /movingMist:false/);
  assert.match(world, /const mist=movingMist \? environment\(scene,\{\},null\) : null/);
  assert.match(world, /if \(v1MistOff\) layer\.visible = false;/);
  assert.match(world, /setV1MistOff\(on\)/);
  assert.match(world, /oracleV1Mist\(\)/);
  assert.match(world, /v1MistOff,mistLayers:visibleMistLayers/);
  assert.doesNotMatch(world, /v2BgOn|bamboo-bg/);
  assert.match(runtime, /setV1MistOff\(on\)/);
  assert.match(runtime, /oracleV1Mist\(\)/);
  assert.match(runtime, /v1MistOff:lastCounters\?\.v1MistOff===true,mistLayers:lastCounters\?\.mistLayers\?\?null/);
  assert.match(runtime, /sceneryIsoDev:bambooBrEntry&&window\.DEV_MODE\?\.isBambooLanHd/);
  assert.match(panel, /S4 V1 三層世界霧面 A\/B\/A/);
  assert.match(panel, /S4 V1 世界霧面：目前開/);
  assert.match(panel, /if \(bambooLanPerf\) panelBody\.append\(m6v1Toggle, m6v1, m6v1c1a\)/);
  assert.match(panel, /S4 V1\+C1a 合併 A\/B\/A/);
  assert.match(panel, /m6v1c1a-v1/);
  assert.match(panel, /startV1\(m6v1c1a,m6v1c1aCaption,true\)/);
  assert.match(panel, /panel\.open = false/);
  assert.match(panel, /進階（預設關）/);
  assert.match(panel, /win\("warmup",90000,false,true\)/);
  assert.match(panel, /win\("mist-off",15000,true,false\)/);
  assert.match(panel, /m6v1-v1/);
  assert.match(panel, /kept:\["scene\.fog","bamboo-lite","lights","shadows","combat","gems","occlusion"\]/);
});

test('S4 critical path bounds sync lifetime, fails to null and never flushes or reads back', async () => {
  const {createCriticalPath}=await import('../js/hd2d/world.mjs');
  for(const mode of ['ready','later','busy','failed','throw','null','unsupported','release','lost','hidden']){
    let live=0,peak=0,polled=0,deleted=0,lost=false;
    const calls=[];
    const gl={SYNC_GPU_COMMANDS_COMPLETE:1,ALREADY_SIGNALED:2,CONDITION_SATISFIED:3,TIMEOUT_EXPIRED:4,
      isContextLost:()=>lost,
      fenceSync(type,flags){
        calls.push([type,flags]);if(mode==='null')return null;
        peak=Math.max(peak,++live);return {};
      },
      clientWaitSync(s,flags,timeout){
        calls.push([flags,timeout]);polled++;
        if(mode==='throw')throw Error('unsupported');
        return ({ready:2,later:3,busy:4})[mode]??5;
      },
      deleteSync(){deleted++;live--;},
      flush(){calls.push('flush');},readPixels(){calls.push('read');},finish(){calls.push('finish');}};
    if(mode==='unsupported')delete gl.clientWaitSync;
    let now=0;
    const p=createCriticalPath(gl,0,()=>now);
    for(let i=1;i<=5;i++){
      now=20*i;p.begin(now,now);
      if(p.current){p.submitted();p.submitted();}
    }
    assert.equal(polled,0);
    if(mode==='lost')lost=true;
    if(mode==='release'||mode==='hidden')p.stop(mode);
    p.begin(120,120);
    const r=p.stop();
    assert.equal(p.stop(),r);
    assert.ok(peak<=1);
    assert.equal(live,lost?1:0);
    assert.equal(deleted,r.deleted);
    assert.equal(r.issued,r.deleted+r.lost);
    if(['lost','release','hidden'].includes(mode)){
      assert.equal(r.rows.length,0);assert.equal(r.dropped,1);assert.equal(polled,0);
      assert.equal(r.reason,lost?'context-lost':mode);
    }else{
      assert.equal(r.rows[0].queue,({ready:'signaled',later:'signaled',busy:'pending'})[mode]??null);
      assert.equal(r.fenceFailures,+['failed','throw','null'].includes(mode));
      assert.equal(r.fenceSupported,mode!=='unsupported');
    }
    assert.deepEqual(calls,mode==='unsupported'?[]:polled?[[1,0],[0,0]]:[[1,0]]);
  }
  const p=createCriticalPath(null,0);
  for(let i=1;i<=32000;i++)p.begin(i,i);
  assert.equal(p.stop().rows.length,2048);
  assert.equal(p.stop().reason,'capacity');
  const q=createCriticalPath(null,0);
  for(let i=1;i<=5;i++)q.begin(i,i);
  q.begin(180001,180001);
  assert.equal(q.stop().rows.length,0);
  assert.equal(q.stop().dropped,1);
});

test('R3 balances 180 seconds with real sampling and drained timing at the 5% boundary',async()=>{
  const {createCriticalPath}=await import('../js/hd2d/world.mjs');
  const {createDiagnostics,criticalControl}=require('../js/port-performance.js');
  for (const extra of [0,1,-1,1.01,-1.01]) {
    const control=criticalControl(), diag=createDiagnostics();
    let t=0;
    const probe=createCriticalPath({SYNC_GPU_COMMANDS_COMPLETE:1,ALREADY_SIGNALED:2,CONDITION_SATISFIED:3,
      TIMEOUT_EXPIRED:4,isContextLost:()=>false,fenceSync:()=>({}),clientWaitSync:()=>2,deleteSync(){}},0,()=>t);
    probe.select=control.select;
    control.begin(0);
    diag.startLongRunTiming(control.observe);
    for(t=0;t<=180000;t+=25){
      const arm='ACBCBABACBCACABABC'[Math.floor(t/1000)%18];
      const end=t+20+(arm==='B'?extra:0);
      probe.begin(t,t);
      diag.begin(t,t);
      if(probe.current){
        assert.equal(arm,'B');
        assert.ok(t%1000<900);
        probe.current.callbackEnd=end;
        probe.submitted();
      }
      diag.end(end,'play',true);
      if(t%500===0)diag.drainLongRunTiming();
    }
    diag.stopLongRunTiming();
    const raw=probe.stop();
    assert.equal(raw.issued,raw.deleted);
    const verdict=control.finish({...raw,valid:true});
    assert.equal(verdict.accepted,Math.abs(extra)<=1,JSON.stringify(verdict.reasons));
    assert.ok(verdict.seconds.every(([n,ms])=>n===40&&ms===1000));
    assert.equal(verdict.hits.filter(Boolean).length,60);
    assert.equal(verdict.hits.reduce((a,b)=>a+b),raw.issued);
    assert.equal(verdict.changes.length,46);
    if (Math.abs(extra)>1)assert.ok(verdict.reasons.includes('callback-all-B/off'));
  }
});

test('V1 oracle requires A\/A and restore 0, and treats mist-off as a non-zero visual change', () => {
  const world = read('js/hd2d/world.mjs');
  const start = world.indexOf('oracleV1Mist()');
  const end = world.indexOf('setSceneryIso(iso)', start);
  assert.ok(start > 0 && end > start);
  const oracle = world.slice(start, end);
  assert.match(oracle, /diffPixels\(a1, a2\)/);
  assert.match(oracle, /diffPixels\(a1, b\)/);
  assert.match(oracle, /diffPixels\(a1, a3\)/);
  assert.match(oracle, /sceneryIso\.solid = true/);
  assert.match(oracle, /playerUnchanged/);
  assert.match(oracle, /solidsUnchanged/);
  assert.match(oracle, /sceneFog/);
});
