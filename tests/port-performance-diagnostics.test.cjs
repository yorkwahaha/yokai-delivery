'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {createDiagnostics, allowedHost, monitorResources, mountPanel, registerParticleSource,
  BASELINE_DRIFT_THRESHOLD, LONG_RUN_DURATION_MS, LONG_RUN_BUCKET_MS, summarizeLongRun,
  BARRIER_ABA_SEQUENCE, summarizeBarrierPhase, compareBarrierABA,
  STRESS_PRESETS, STRESS_ISOLATIONS, summarizeStressPhase, summarizeSustainedStress, compareSkillPhases, buildSkillLedger, gpuTimingStats,
  ISO_CASES, ISO_CASE_SEQUENCE, isoMetrics, compareIsoRuns, wakeLockSupport, spriteOptVerdict, renderMetrics} = require('../js/port-performance.js');

test('diagnostics are restricted to loopback and private IPv4 hosts', () => {
  for (const host of ['localhost', '127.0.0.1', '[::1]', '192.168.1.2', '10.0.0.2', '172.31.0.2']) assert.ok(allowedHost(host));
  for (const host of ['yorkwahaha.github.io', '192.168.1.999', '172.32.0.2', '192.168.1.2.example.com']) assert.equal(allowedHost(host), false);
});

test('renderer comparisons are independent and resettable', () => {
  const p = createDiagnostics();
  const comparison = {uiShadows:'off', lighting:'direct', damageText:'atlas', fxBatch:'bitmap',
    smoothQuality:'low', gemBatch:'original', terrainCache:'projected', rainBatch:true};
  for (const [key, value] of Object.entries(comparison)) {
    p.configure({[key]:value});
    assert.equal(p.report().config[key],value);
    for (const other of Object.keys(comparison).filter(name => name !== key)) {
      assert.notEqual(p.report().config[other],comparison[other]);
    }
  }
  p.configure({});
  for (const [key,value] of Object.entries(comparison)) assert.notEqual(p.report().config[key],value);
  assert.throws(() => p.configure({fxBatch:'unsupported'}), RangeError);
});

test('rAF percentiles subtract the preceding callback, and exclude hidden gaps and mode changes', () => {
  const p = createDiagnostics();
  const step = (t, work = 5) => { p.begin(t, t + 2); p.end(t + 2 + work, 'play', true); };
  step(100); step(116); step(149); step(169);
  assert.deepEqual(p.report().frame.intervalMs, {p50:20,p95:33,p99:33});
  assert.deepEqual(p.report().frame.outsideCallbackMs, {p50:15,p95:28,p99:28});
  assert.equal(p.report().frame.samples, 3);
  p.invalidate(); step(1000); step(1020);
  assert.equal(p.report().frame.samples, 4);
  p.configure({rain:false}); step(6000); step(6016);
  assert.equal(p.report().frame.samples, 1);
  assert.equal(p.report().config.rain, false);
  assert.throws(()=>p.configure({gems:513}),RangeError);
  assert.throws(()=>p.configure({rank:4}),RangeError);
  assert.throws(()=>p.configure({resolution:.25}),RangeError);
});

test('sampled Canvas images report clipped pixels, effects and largest sources by pass', () => {
  const p = createDiagnostics({sampleEvery:1});
  const calls = [];
  const ctx = {canvas:{width:100,height:100},globalAlpha:.5,globalCompositeOperation:'lighter',shadowBlur:17,
    getTransform:()=>({a:2,b:0,c:0,d:1,e:0,f:0}), drawImage(...args){calls.push(args);}};
  Object.setPrototypeOf(ctx,{filter:'brightness(2)'});
  p.instrument(ctx, 'main');
  p.configure({detail:true});
  p.begin(0, 0);
  p.pass('barrier');
  ctx.drawImage({naturalWidth:1024,naturalHeight:1024,src:'/ring.webp'}, -10, 0, 60, 100);
  ctx.drawImage({naturalWidth:1024,naturalHeight:1024,src:'/ring.webp'}, 100, 0, 10, 10);
  p.end(5, 'play', true);
  assert.equal(calls.length, 2);
  const stats = p.report().draw.passes['main/barrier'];
  assert.equal(stats.drawImage, 2);
  assert.equal(stats.imageBoundsPixels, 10000);
  assert.equal(stats.translucentBoundsPixels, 10000);
  assert.equal(stats.offscreenImages, 1);
  assert.equal(stats.filteredImages, 2);
  assert.equal(stats.shadowedOps, 2);
  const wrapped = ctx.drawImage;
  const replacement = Object.create(ctx);
  p.instrument(replacement,'main');
  assert.notEqual(ctx.drawImage,wrapped);
  assert.ok(Object.hasOwn(replacement,'drawImage'));
  p.configure({});
  assert.ok(!Object.hasOwn(replacement,'drawImage'));
  assert.equal(p.report().drawHistory[0].draw.passes['main/barrier'].filteredImages,2);
});

test('a filter assigned as an own JS property on unsupported Canvas is not a native filter',()=>{
  const p=createDiagnostics({sampleEvery:1});
  const ctx={canvas:{width:100,height:100},filter:'brightness(2)',drawImage(){}};
  p.instrument(ctx,'main');
  p.configure({detail:true,airParticles:false});
  p.begin(0,0);
  ctx.drawImage({width:5,height:5},0,0,5,5);
  p.end(5,'play',true);
  assert.equal(p.report().draw.filterSupport.main,false);
  assert.equal(p.report().draw.passes['main/ui'].filteredImages,0);
});

test('air particle samples group actual draws by shape, backing and blend, and archive on toggle',()=>{
  const p=createDiagnostics({sampleEvery:2});
  const canvas={width:64,height:64}, bitmap={width:48,height:48};
  registerParticleSource(canvas,'glow','canvas');
  registerParticleSource(bitmap,'shard','imageBitmap');
  const ctx={canvas:{width:100,height:100},globalCompositeOperation:'source-over',drawImage(){},
    getTransform:()=>({a:1,b:0,c:0,d:2,e:0,f:0})};
  p.instrument(ctx,'main');
  p.configure({hold:true,detail:true});
  const frame=t=>{
    p.begin(t,t);
    p.pass('particlesAir');
    ctx.globalCompositeOperation='source-over';
    ctx.drawImage(canvas,-10,0,20,20);
    ctx.globalCompositeOperation='lighter';
    ctx.drawImage(bitmap,0,0,30,20);
    ctx.drawImage(bitmap,101,0,30,20);
    ctx.drawImage(canvas,0,0,10,10);
    p.pass('particlesGround');
    ctx.drawImage(canvas,0,0,50,50);
    p.end(t+1,'rain-port/play',true);
  };
  frame(0);
  assert.deepEqual(p.report().draw.airParticleGroups,[]);
  frame(16);
  const groups=p.report().draw.airParticleGroups;
  assert.deepEqual(groups,[
    {kind:'shard',sourceType:'imageBitmap',blend:'lighter',draws:2,boundsPixels:1200,offscreenDraws:1},
    {kind:'glow',sourceType:'canvas',blend:'source-over',draws:1,boundsPixels:400,offscreenDraws:0},
    {kind:'glow',sourceType:'canvas',blend:'lighter',draws:1,boundsPixels:200,offscreenDraws:0}
  ]);
  assert.equal(p.report().draw.sampledFrames,1);
  p.configure({hold:true});
  assert.deepEqual(p.report().draw.airParticleGroups,[]);
  assert.deepEqual(p.report().drawHistory[0].draw.airParticleGroups,groups);
});

test('five-second snapshots stay bounded and include the 5, 10, 15 and 20 minute milestones', () => {
  let snapshots = 0;
  const p = createDiagnostics({snapshot:() => ({calls:++snapshots})});
  for (let t=0;t<=1_200_000;t+=5000) {p.begin(t,t); p.end(t+1,'rain-port/play',true);}
  const history = p.report().history;
  assert.equal(history.length,241);
  assert.deepEqual(history.filter(row=>row.wallSeconds>0&&row.wallSeconds%300===0).map(row=>row.wallSeconds),[300,600,900,1200]);
  for(let t=1_205_000;t<=1_350_000;t+=5000) {p.begin(t,t);p.end(t+1,'rain-port/play',true);}
  assert.equal(p.report().history.length,246);
});

test('barrier A/B/A phases record fps, p95, world time, uploads and sample validity', () => {
  assert.deepEqual(BARRIER_ABA_SEQUENCE, ['original','layered','original']);
  const config = {deliveryBarrier:'original', deliveryReading:true, gems:512, rank:5};
  const frame = {samples:240, fps:44.5, intervalMs:{p95:25}, worldMs:{p95:12}};
  const rows = Array.from({length:240}, () => ({worldMs:10, uploadBytes:1000}));
  const valid = summarizeBarrierPhase({mode:'original', frame, hdRows:rows, hdBackend:'HD-2D', config, stage:'night-town'});
  assert.equal(valid.valid,true);
  assert.deepEqual(valid.invalidReasons,[]);
  assert.equal(valid.fps,44.5);
  assert.equal(valid.p95IntervalMs,25);
  assert.equal(valid.portWorldMsP95,12);
  assert.equal(valid.hdWorldMeanMs,10);
  assert.equal(valid.uploadMeanBytes,1000);
  assert.equal(valid.uploadTotalBytes,240000);
  const invalid = summarizeBarrierPhase({mode:'layered', frame:{samples:100}, hdRows:rows.slice(0,50),
    hdBackend:'Canvas', config:{...config,gems:53}, hidden:true});
  assert.equal(invalid.valid,false);
  assert.ok(invalid.invalidReasons.includes('document-hidden'));
  assert.ok(invalid.invalidReasons.includes('insufficient-samples'));
  assert.ok(invalid.invalidReasons.includes('barrier-mode-mismatch'));
  assert.ok(invalid.invalidReasons.includes('heavy-fixture-missing'));
  assert.ok(invalid.invalidReasons.includes('hd-backend-not-active'));
  assert.ok(invalid.invalidReasons.includes('insufficient-hd-rows'));
  const a1 = {...valid}, a2 = {...valid};
  const b = summarizeBarrierPhase({mode:'layered', frame, hdRows:rows, hdBackend:'HD-2D',
    config:{...config,deliveryBarrier:'layered'}});
  const comparison = compareBarrierABA([a1,b,a2]);
  assert.equal(comparison.valid,true);
  assert.deepEqual(comparison.notes,[]);
  assert.equal(comparison.original.runs,2);
  assert.equal(comparison.layered.runs,1);
  const saturated = compareBarrierABA([{...a1,fps:60},{...b,fps:60}]);
  assert.ok(saturated.notes.includes('fps-saturated-use-world-upload'));
  const missing = compareBarrierABA([a1]);
  assert.equal(missing.valid,false);
  assert.ok(missing.notes.includes('missing-valid-run'));
});

test('panel runs barrier A/B/A on the heavy fixture and exports the result', async () => {
  let samples = 0, mode = null, config = {}, clicked = null;
  const configureCalls = [];
  const api = {
    configure(options) { configureCalls.push({...options}); mode = options.deliveryBarrier; config = {...options}; samples = 0; },
    armDeliveryBarrier() {},
    report() {
      samples += 100;
      return {config, frame:{samples, fps:44, intervalMs:{p95:22}, worldMs:{p95:9}},
        state:{gameState:'play', stage:'night-town'}};
    }
  };
  const node = () => ({
    children:[], events:{}, style:{}, setAttribute(){},
    append(...children) { this.children.push(...children); },
    addEventListener(name,fn) { this.events[name] = fn; },
    click() { clicked = this; }, remove() {}
  });
  const doc = {body:node(), createElement:node, hidden:false};
  let captured = '';
  class CaptureBlob extends Blob { constructor(parts, options) { super(parts, options); captured = parts.join(''); } }
  const platform = {Blob:CaptureBlob, URL, setTimeout:callback => callback(),
    navigator:{userAgent:'test-ipad'}, innerWidth:1194, innerHeight:834, devicePixelRatio:2,
    HD2D_V04R:{resetMetrics() {}, summary:() => ({backend:'HD-2D',
      rows:Array.from({length:240}, () => ({worldMs:10, uploadBytes:mode === 'original' ? 9000 : 1000}))})}};
  mountPanel(doc, api, platform);
  const children = doc.body.children[0].children;
  const download = children[3], abaButton = children[6], abaStatus = children[7];
  assert.equal(abaButton.textContent,'一鍵結界 A/B/A 測試');
  abaButton.events.click();
  for (let i=0;i<100 && !abaStatus.textContent.includes('完成');i++)
    await new Promise(resolve => setImmediate(resolve));
  assert.match(abaStatus.textContent,/完成/);
  assert.deepEqual(configureCalls.filter(call => call.deliveryBarrier).map(call => call.deliveryBarrier),
    ['original','original','layered','layered','original','original']);
  assert.ok(configureCalls.every(call => call.hold === true && call.deliveryReading === true &&
    call.gems === 512 && call.rank === 5));
  download.events.click();
  assert.ok(clicked);
  const data = JSON.parse(captured);
  assert.equal(data.barrierABA.revision,'m537-r1-barrier-aba-v1');
  assert.deepEqual(data.barrierABA.runs.map(run => run.mode),['original','layered','original']);
  assert.ok(data.barrierABA.runs.every(run => run.valid));
  assert.equal(data.barrierABA.comparison.valid,true);
  assert.equal(data.barrierABA.comparison.original.uploadMeanBytes,9000);
  assert.equal(data.barrierABA.comparison.layered.uploadMeanBytes,1000);
});

test('gpu timing stats mark unsupported timer extensions instead of faking times', () => {
  assert.deepEqual(gpuTimingStats([1,3,2,10], true, 2),
    {supported:true, samples:4, p50Ms:2, p95Ms:10, maxMs:10, disjoint:2});
  assert.deepEqual(gpuTimingStats([], false, 0),
    {supported:false, samples:0, p50Ms:null, p95Ms:null, maxMs:null, disjoint:0});
  assert.equal(gpuTimingStats(null, undefined, null).supported,false);
});

test('stress presets expand to a live fixed load and reject unknown loads', () => {
  assert.deepEqual(Object.keys(STRESS_PRESETS), ['early','mid','late','extreme','overrun','boss']);
  assert.equal(STRESS_PRESETS.overrun.minEnemies,60);
  assert.equal(STRESS_PRESETS.overrun.boss,true);
  assert.equal(STRESS_PRESETS.boss.boss,true);
  assert.ok(STRESS_ISOLATIONS.some(iso => iso.patch.array === false));
  assert.ok(STRESS_ISOLATIONS.some(iso => iso.patch.deliveryBarrier === 'original'));
  assert.ok(STRESS_ISOLATIONS.some(iso => iso.patch.fxBatch === 'bitmap'));
  assert.equal(STRESS_ISOLATIONS.at(-1).id,'baseline-layered-tail');
  assert.deepEqual(STRESS_ISOLATIONS.at(-1).patch,STRESS_ISOLATIONS[0].patch);
  const resolutionABA = STRESS_ISOLATIONS.slice(-4,-1);
  assert.deepEqual(resolutionABA.map(iso => iso.id), ['resolution-full-a','resolution-75','resolution-full-b']);
  assert.deepEqual(resolutionABA.map(iso => iso.patch.resolution), [1,0.75,1]);
  const p = createDiagnostics();
  const late = p.configure({stressLoad:'late'});
  assert.equal(late.stressLoad,'late');
  assert.equal(late.gems,512);
  assert.equal(late.rank,5);
  assert.equal(late.hold,false);
  assert.equal(late.deliveryReading,true);
  const overrun = p.configure({stressLoad:'overrun'});
  assert.equal(overrun.gems,512);
  assert.equal(overrun.hold,false);
  assert.equal(overrun.deliveryReading,true);
  const boss = p.configure({stressLoad:'boss'});
  assert.equal(boss.gems,512);
  assert.equal(boss.hold,false);
  const off = p.configure({});
  assert.equal(off.stressLoad,'off');
  assert.equal(off.gems,null);
  assert.equal(off.skillSet,'preset');
  assert.equal(p.configure({stressLoad:'late', skillSet:'katana1'}).skillSet,'katana1');
  assert.throws(() => p.configure({stressLoad:'nightmare'}), RangeError);
  assert.throws(() => p.configure({skillSet:'all'}), RangeError);
});

test('stress phases and sustained buckets separate instant cost from long-run decay', () => {
  const frame = {samples:180, fps:40, intervalMs:{p95:26}, worldMs:{p95:8}};
  const rows = Array.from({length:200}, () => ({worldMs:8, uploadBytes:2000}));
  const load = {enemies:22, projectiles:17, enemyBullets:3, boss:false};
  const valid = summarizeStressPhase({id:'no-array', label:'隔離靈陣', patch:{array:false},
    frame, hdRows:rows, hdBackend:'HD-2D', load});
  assert.equal(valid.valid,true);
  assert.equal(valid.uploadMeanBytes,2000);
  assert.equal(valid.load.enemies,22);
  const b = summarizeStressPhase({frame, hdRows:[0,...Array(18).fill(100),10000,NaN,null].map(bufferBytes=>({bufferBytes})), load});
  assert.deepEqual([b.bufferSamples,b.bufferMeanBytes,b.bufferP95Bytes,b.bufferMaxBytes],[20,590,100,10000]);
  assert.deepEqual([valid.bufferSamples,valid.bufferMeanBytes,valid.bufferP95Bytes,valid.bufferMaxBytes],[0,null,null,null]);
  const invalid = summarizeStressPhase({frame:{samples:50}, hdRows:[], hdBackend:'Canvas', load:{enemies:0}, expectedBoss:true});
  assert.equal(invalid.valid,false);
  for (const reason of ['insufficient-samples','hd-rows-missing','load-missing','boss-missing','hd-backend-not-active'])
    assert.ok(invalid.invalidReasons.includes(reason), reason);
  const samples = [];
  for (let t=0;t<60;t+=2) samples.push({tSec:t, fps:t < 30 ? 50 : 38, p95IntervalMs:25, enemies:22, boss:false});
  const hdRows = Array.from({length:600}, (_,i) => ({wallAt:i*100, worldMs:8, uploadBytes:1000}));
  const sustained = summarizeSustainedStress({samples, rows:hdRows, startedAtMs:0});
  assert.equal(sustained.buckets.length,6);
  assert.equal(sustained.buckets[0].polls,5);
  assert.equal(sustained.buckets[5].uploadMeanBytes,1000);
  assert.equal(sustained.trend.verdict,'degrading');
  assert.equal(sustained.trend.decayPct,-24);
  assert.ok(sustained.heartbeat.spanSec >= 59);
  const kindRows = Array.from({length:600}, (_,i) => ({wallAt:i*100, worldMs:8, uploadBytes:1000,
    textureBytes:5000+i, uploadByKind:{'skill-art':2000}}));
  const withKinds = summarizeSustainedStress({samples, rows:kindRows, startedAtMs:0});
  assert.equal(withKinds.buckets[0].uploadByKindMean['skill-art'],2000);
  assert.ok(withKinds.buckets[5].textureBytesMean > withKinds.buckets[0].textureBytesMean);
  assert.equal(withKinds.trend.topKindGrower.kind,'skill-art');
  const short = summarizeSustainedStress({samples:samples.slice(0,2), rows:[], startedAtMs:0});
  assert.equal(short.trend.verdict,'insufficient');
  // R3: a preset whose declared skills are not actually equipped (the
  // pre-run Lv1-katana bug) or never cast must not validate, and the
  // ledger/texture deltas must be recorded for decay attribution.
  const startLoad = {levels:{katana:1}, skillCasts:{katana:0}, skillFxEvents:{katana:0}, skillObjects:{katana:0}};
  const endLoad = {enemies:22, projectiles:6, boss:false, levels:{katana:1, barrier:5, thunder:3, needle:2},
    skillCasts:{katana:12}, skillFxEvents:{katana:30}, skillObjects:{katana:2}};
  const countersStart = {textureBytes:100, textureEvictions:5, reuploads:2, reuploadBytes:1000, uploaded:100, textureRequests:1000, textureCreations:100, textureFirstCreations:95, textureSwitchCreations:3, reuploadByKind:{player:500}};
  const countersEnd = {textureBytes:200, textureEvictions:9, reuploads:5, reuploadBytes:4000, uploaded:150, textureRequests:1200, textureCreations:150, textureFirstCreations:130, textureSwitchCreations:13, reuploadByKind:{player:2500}};
  const mismatch = summarizeStressPhase({frame, hdRows:rows, hdBackend:'HD-2D', load:endLoad, loadStart:startLoad,
    countersStart, countersEnd, expectedSkills:{katana:5, barrier:5, thunder:3, needle:2}});
  assert.equal(mismatch.valid,false);
  assert.ok(mismatch.invalidReasons.includes('skill-level-mismatch'));
  assert.equal(mismatch.texture.uploadFreeRate,0.75);
  assert.equal(mismatch.texture.requestHitRate,0.75);
  assert.equal(mismatch.texture.playerReuploadBytesDelta,2000);
  assert.equal(mismatch.texture.firstCreationsDelta,35);
  assert.equal(mismatch.texture.switchCreationsDelta,10);
  // R1: the deliberate full-res comparator is exempt from the steady
  // player-reupload gate; the protected half/auto mode is not.
  const gatedLoad = {levels:{katana:5, barrier:5, thunder:3, needle:2}, skillCasts:{katana:5, barrier:5, thunder:5, needle:5}, skillFxEvents:{katana:5, barrier:5, thunder:5, needle:5}, skillObjects:{}};
  const gatedStart = {skillCasts:{katana:0, barrier:0, thunder:0, needle:0}, skillFxEvents:{katana:0, barrier:0, thunder:0, needle:0}, levels:{}};
  const hotCounters = {...countersEnd, reuploadByKind:{player:20000000}};
  const gatedArgs = {frame, hdRows:rows, hdBackend:'HD-2D', load:{...endLoad, ...gatedLoad}, loadStart:gatedStart,
    countersStart, countersEnd:hotCounters, expectedSkills:{katana:5, barrier:5, thunder:3, needle:2}};
  assert.ok(summarizeStressPhase(gatedArgs).invalidReasons.includes('player-reupload-high'));
  assert.equal(summarizeStressPhase({...gatedArgs, expectPlayerCache:false}).valid,true);
  assert.equal(mismatch.texture.evictionsDelta,4);
  assert.equal(mismatch.texture.reuploadBytesDelta,3000);
  const katanaRow = mismatch.skillLedger.find(row => row.skill === 'katana');
  assert.equal(katanaRow.casts,12);
  assert.equal(katanaRow.fxEvents,30);
  assert.equal(katanaRow.activeObjects,2);
  const inactive = summarizeStressPhase({frame, hdRows:rows, hdBackend:'HD-2D',
    load:{...endLoad, levels:{katana:5, barrier:5, thunder:3, needle:2}, skillCasts:{katana:0}, skillFxEvents:{katana:0}},
    loadStart:startLoad, expectedSkills:{katana:5, barrier:5, thunder:3, needle:2}});
  assert.equal(inactive.invalidReasons.includes('skill-level-mismatch'),false);
  assert.ok(inactive.invalidReasons.includes('skill-inactive'));
  assert.equal(buildSkillLedger({start:{skillCasts:{}}, end:{skillCasts:{katana:3}, levels:{}}})
    .find(row => row.skill === 'katana').casts, 3);
  assert.equal(compareSkillPhases({fps:40, uploadMeanBytes:9000, hdWorldMeanMs:9},
    {fps:55, uploadMeanBytes:1000, hdWorldMeanMs:3}).uploadChangePct,-88.89);
});

test('HD interval accounting includes warm uploads and separates repaint, resize, mode and eviction', () => {
  const {summarizeStressPhase} = require('../js/port-performance.js');
  const countersStart={uploaded:7,totalUploads:20,uploadReasons:{player:{cold:100,update:0}}};
  const countersEnd={uploaded:1,totalUploads:26,uploadReasons:{
    player:{cold:120,update:0,switch:15,reupload:8},boss:{resize:4,update:9},'warm/katana':{cold:44}}};
  const result=summarizeStressPhase({countersStart,countersEnd,hdRows:[{dt:20,uploadBytes:0},{dt:30,uploadBytes:56}]});
  assert.equal(result.texture.uploadsDelta,6);
  assert.deepEqual(result.texture.uploadReasons,{player:{cold:20,switch:15,reupload:8},
    boss:{resize:4,update:9},'warm/katana':{cold:44}});
  assert.equal(result.texture.allUploadBytes,100);
  assert.equal(result.hdFps,40);
});

test('panel runs one-click stress test with sustained sampling, isolations and export', async () => {
  let samples = 0, config = {resolution:0.75}, captured = '', clicked = null;
  let levels = {katana:5, barrier:5, thunder:3, fire:3, needle:2};
  const casts = {}, fxEvents = {}, scaleCalls = [];
  const calls = [];
  const warmed = [];
  const api = {
    resetSamples() {warmed.push([config.playerTexture,samples,config.resolution]);samples=0;},
    configure(options) {
      calls.push({...options}); config = {...options}; samples = 0;
      levels = options.skillSet === 'katana1' ? {katana:1} : {katana:5, barrier:5, thunder:3, fire:3, needle:2};
    },
    armDeliveryBarrier() {},
    report() {
      samples += 100;
      for (const id of ['katana','barrier','thunder','needle']) casts[id] = (casts[id] || 0) + 5;
      for (const id of Object.keys(levels)) fxEvents[id] = (fxEvents[id] || 0) + 7;
      return {config, frame:{samples, fps:40, intervalMs:{p95:26}, worldMs:{p95:8}},
        state:{gameState:'play', stage:'night-town', enemies:22, projectiles:17, enemyBullets:3,
          boss:[], fixtureGems:512, levels:{...levels}, skillCasts:{...casts},
          skillFxEvents:{...fxEvents}, skillObjects:{katana:2, needle:3, boom:1, fire:1}}};
    }
  };
  const node = () => ({
    children:[], events:{}, style:{}, setAttribute(){},
    append(...children) { this.children.push(...children); },
    addEventListener(name,fn) { this.events[name] = fn; },
    click() { clicked = this; }, remove() {}
  });
  const doc = {body:node(), createElement:node, hidden:false};
  class CaptureBlob extends Blob { constructor(parts, options) { super(parts, options); captured = parts.join(''); } }
  const platform = {Blob:CaptureBlob, URL, setTimeout:callback => callback(), stressSustainedMs:200,
    navigator:{userAgent:'test-ipad'}, innerWidth:1194, innerHeight:834, devicePixelRatio:2,
    HD2D_V04R:{resetMetrics() {}, setPlayerTextureScale(half) { scaleCalls.push(half); }, summary:() => ({backend:'HD-2D', losses:0, releases:0, worldFrames:10, canvasFrames:0, frameTime:{fps:40}, fallbacks:{},
      lastCounters:{textureBytes:1000, textureEvictions:1, reuploads:1, reuploadBytes:100, uploaded:10, textureRequests:100, textureCreations:10, textureFirstCreations:9, textureSwitchCreations:0, reuploadByKind:{player:0}},
      rows:Array.from({length:240}, (_,i) => ({worldMs:8, uploadBytes:1000, textureBytes:1000,
        uploadByKind:{'skill-art':500}, wallAt:performance.now()-(239-i)*16}))})}};
  mountPanel(doc, api, platform);
  const children = doc.body.children[0].children;
  const download = children[3], stressButton = children[8], stressStatus = children[9];
  assert.equal(stressButton.textContent,'一鍵壓力測試');
  stressButton.events.click();
  for (let i=0;i<200 && !stressStatus.textContent.includes('完成');i++)
    await new Promise(resolve => setImmediate(resolve));
  assert.match(stressStatus.textContent,/完成/);
  assert.ok(calls.every(call => call.stressLoad === 'late'));
  assert.equal(calls[0].resolution,0.75);
  assert.equal(warmed[6][2],0.75);
  for (const patch of [{array:false}, {accents:false}, {airParticles:false},
      {fxBatch:'canvas'}, {fxBatch:'bitmap'}, {rain:false}, {deliveryBarrier:'original'}, {deliveryBarrier:'off'},
      {terrainCache:'projected'}, {terrainCache:'repaint'}, {damageText:'off'}, {lighting:'off'}, {uiShadows:'off'}])
    assert.ok(calls.some(call => Object.entries(patch).every(([key,value]) => call[key] === value)), JSON.stringify(patch));
  download.events.click();
  assert.ok(clicked);
  const data = JSON.parse(captured);
  assert.equal(data.stressTest.revision,'m537-r3-stress-v1');
  assert.equal(data.stressTest.preset,'late');
  assert.equal(data.stressTest.complete,true);
  assert.equal(data.stressTest.valid,true);
  assert.equal(data.stressTest.sustained.buckets.length,6);
  assert.equal(data.stressTest.baseline.valid,true);
  assert.equal(data.stressTest.baseline.load.levels.katana,5);
  assert.equal(data.stressTest.isolations.length,STRESS_ISOLATIONS.length);
  assert.ok(data.stressTest.isolations.every(iso => iso.valid));
  assert.equal(data.stressTest.katana1Baseline.valid,true);
  assert.equal(data.stressTest.katana1Baseline.load.levels.katana,1);
  assert.ok(data.stressTest.skillComparison);
  assert.ok(calls.some(call => call.skillSet === 'katana1'));
  assert.ok(calls.some(call => call.playerTexture === 'full'));
  assert.ok(calls.some(call => call.playerTexture === 'half'));
  assert.deepEqual(warmed.slice(1,3).map(([mode])=>mode),['full','half']);
  assert.deepEqual(warmed.slice(3,6).map(row=>row[2]),[1,0.75,1]);
  assert.equal(warmed.length,7);
  assert.equal(warmed[6][2],calls.at(-1).resolution);
  assert.ok(warmed.every(([,n])=>n>=120));
  for(const iso of data.stressTest.isolations.filter(i=>i.patch.playerTexture))
    assert.ok(iso.samples>=data.stressTest.collectFrames && iso.samples<500);
  assert.ok(scaleCalls.includes(true));
  assert.equal(scaleCalls[scaleCalls.length-1], scaleCalls[0]);
  assert.equal(data.hd.backend,'HD-2D');
  assert.equal(data.hd.losses,0);
  assert.equal(data.stressTest.loadVerification.enemiesMax,22);
  assert.equal(data.stressTest.loadVerification.levels.katana,5);
});

test('M5-45 distinguishes world and HUD sizes, late frames and invalid HD samples', () => {
  const {RENDER_CASES,renderMetrics}=require('../js/port-performance.js');
  assert.deepEqual(RENDER_CASES,{A:1,B:.9,C:.85,D:.8,E:.75,F:1,G:1});
  const p=createDiagnostics();
  for(const [renderCase,resolution] of Object.entries(RENDER_CASES))
    assert.equal(p.configure({renderCase,resolution}).resolution,resolution);
  assert.throws(()=>p.configure({renderCase:'A',resolution:.75}),RangeError);
  const hd={backend:'HD-2D',backing:[1600,1200],worldBacking:[1200,900],lastCounters:{textureBudget:1024}};
  const rows=Array.from({length:8400},(_,i)=>({renderCase:'G',backend:'HD-2D',calls:5,instances:80,
    textureBytes:999,dt:i<6000?20:25,wallAt:i<6000?(i+1)*20:120000+(i-5999)*25}));
  const measure=()=>renderMetrics('G',hd,rows,0,{fps:40},{texture:{reuploadBytesDelta:0}},[1600,1200]);
  const good=measure();
  assert.deepEqual(good.invalidReasons,[]);
  assert.equal(good.avgFps,46.67);
  assert.equal(good.lateFps,40);
  assert.equal(good.intervalMs.p95,25);
  assert.equal(good.gpu.p95Ms,null);
  rows[100].backend='Canvas';
  rows[200].textureBytes=1025;
  hd.worldBacking=hd.backing;
  rows.splice(-600);
  assert.deepEqual(measure().invalidReasons,['backend-or-case-changed','target-size','incomplete-or-stalled','render-counters']);
});

test('M5-45 isolated panel resets each run, exports A/E/A and rejects load drift', async () => {
  let now=0, run=0, origin=0, captured, drift=false, spriteEligible=0, spriteExtended=0;
  const box={x:0,y:0,width:800,height:600};
  const node=()=>({children:[],events:{},style:{},selectedIndex:0,setAttribute(){},
    append(...items){this.children.push(...items);},click(){},remove(){},
    addEventListener(k,fn){this.events[k]=fn;},removeEventListener(k){delete this.events[k];}});
  const doc={...node(),body:node(),createElement:node,getElementById:()=>({getBoundingClientRect:()=>box})};
  const mod={exports:{}};
  vm.runInNewContext(fs.readFileSync('js/port-performance.js','utf8'),{module:mod,URLSearchParams,performance:{now:()=>now}});
  const diag=createDiagnostics(), preset=STRESS_PRESETS.overrun;
  const api={restartOverrun(){run++;},configure:opts=>diag.configure(opts),
    report:()=>({config:diag.config,frame:{samples:600,fps:60},state:{stage:'night-town',run,gameState:'play',
      perfStress:{route:[[1,2],[3,4],[5,6],[7,8]],tagged:81},enemies:drift?80:81,boss:[{}],projectiles:5,
      levels:preset.skills,skillFxEvents:Object.fromEntries(Object.keys(preset.skills).map(k=>[k,now])),fixtureGems:512}})};
  const platform={...node(),Blob:class extends Blob{constructor(parts,opts){super(parts,opts);captured=JSON.parse(parts[0]);}},
    URL,setTimeout(fn,ms){now+=ms;fn();},HD2D_V04R:{resetMetrics(){origin=now;},invalidateTextures(){},summary(raw){
      spriteEligible+=10; if(diag.config.spriteOpt!=='original') spriteExtended+=10;
      const backing=[1600,1200].map(v=>v*diag.config.resolution);
      return {backend:'HD-2D',backing,worldBacking:diag.config.renderCase==='G'?backing.map(v=>v*.75):backing,canvasFrames:0,losses:0,releases:0,
        lastCounters:{reuploadBytes:0,textureBudget:1024,spriteCropEligibleCreations:spriteEligible,spriteCropExtendedCreations:spriteExtended,floorTarget:diag.config.renderCase==='F'?backing.map(v=>v*.75):undefined},rows:raw?Array.from({length:9000},(_,i)=>({
          wallAt:origin+20*(i+1),dt:20,backend:'HD-2D',renderCase:diag.config.renderCase,
          calls:5,instances:100,textureBytes:999,spriteOpt:diag.config.spriteOpt,
          floorCalls:diag.config.renderCase==='F'?1:0})):[]};
    }}};
  mod.exports.mountPanel(doc,api,platform);
  const controls=doc.body.children[0].children;
  const download=controls.find(node=>node.textContent==='下載診斷 JSON');
  assert.match(controls[1].textContent,/M5-62 GPU 因果/);
  const [quick,full,groups,button]=controls.slice(-4);
  assert.match(quick.textContent,/快速比較/);
  assert.match(full.textContent,/完整測試/);
  assert.deepEqual(groups.children.map(option=>option.value),['A','B','C','D','E','F','G']);
  await quick.events.click();
  download.events.click();
  assert.equal(run,3);
  assert.equal(captured.renderTest.complete,true);
  assert.deepEqual(captured.renderTest.runs.map(r=>[r.id,r.world[0],r.avgFps,r.sustained.buckets.length]),
    [['A',1600,50,18],['E',1200,50,18],['A',1600,50,18]]);
  assert.equal(captured.renderTest.runs[1].goals.avg51,false);
  await full.events.click();
  download.events.click();
  assert.equal(run,11);
  assert.equal(captured.renderTest.complete,true);
  assert.equal(captured.renderTest.runs.map(r=>r.id).join(''),'ABCDEFGA');
  groups.value='C';
  await button.events.click();
  download.events.click();
  assert.equal(run,12);
  assert.equal(captured.renderTest.complete,true);
  assert.equal(captured.renderTest.sequence,'C');
  drift=true;
  await quick.events.click();
  download.events.click();
  assert.equal(run,13);
  assert.equal(captured.renderTest.complete,false);
  assert.ok(captured.renderTest.runs[0].invalidReasons.includes('load-changed'));
  assert.equal(diag.config.stressLoad,'off');
  assert.equal(diag.config.resolution,1);
  assert.equal(groups.disabled,false);
});

test('M5-51 defines ten isolation cases with disjoint disabled features and wake-lock support states', () => {
  assert.deepEqual([...ISO_CASE_SEQUENCE],['baseline','overdraw','mist','buffer','sort','foreground','raster','shadow','logic','baseline-final']);
  assert.equal(ISO_CASE_SEQUENCE.length,10);
  for (const id of ISO_CASE_SEQUENCE) {
    const def=ISO_CASES[id];
    assert.ok(def.label,id);
    assert.ok(Array.isArray(def.disabled) && Array.isArray(def.enabled),id);
    assert.equal(def.disabled.filter(feature=>def.enabled.includes(feature)).length,0,id);
  }
  assert.deepEqual(ISO_CASES.baseline.disabled,[]);
  assert.deepEqual(ISO_CASES['baseline-final'].disabled,[]);
  assert.deepEqual(ISO_CASES.mist.disabled,['mistLayers']);
  assert.deepEqual(ISO_CASES.overdraw.disabled,['transparentSprites']);
  assert.deepEqual(ISO_CASES.shadow.disabled,['shadowUpdates']);
  assert.ok(ISO_CASES.logic.disabled.includes('worldRender'));
  assert.ok(ISO_CASES.logic.disabled.includes('canvasForegroundHud'));
  assert.ok(ISO_CASES.sort.disabled.includes('presentationSort'));
  assert.ok(ISO_CASES.sort.enabled.includes('mistLayers'));
  const p=createDiagnostics();
  assert.equal(p.configure({isoCase:'mist'}).isoCase,'mist');
  assert.equal(p.configure({}).isoCase,'');
  assert.throws(()=>p.configure({isoCase:'resolution-off'}),RangeError);
  assert.equal(wakeLockSupport(null,false).available,false);
  assert.match(wakeLockSupport(null,false).reason,/LAN HTTP/);
  assert.equal(wakeLockSupport({wakeLock:{request(){}}},false).supported,true);
  assert.equal(wakeLockSupport({wakeLock:{request(){}}},false).available,false);
  assert.deepEqual(wakeLockSupport({wakeLock:{request(){}}},true),
    {supported:true,secureContext:true,available:true,reason:null});
});

test('M5-51 metrics prove each feature was actually off and never equate outside-callback with GPU', () => {
  const frame={fps:50,updateMs:{p50:1,p95:2,p99:3},worldMs:{p50:2,p95:3,p99:4},
    uiMs:{p50:.5,p95:1,p99:1},callbackMs:{p50:4,p95:5,p99:6},outsideCallbackMs:{p50:16,p95:17,p99:18}};
  const hd={backend:'HD-2D',backing:[1600,1200],worldBacking:[1600,1200],
    lastCounters:{textureBudget:1024},gpu:{gpu:[1,2,3],gpuTimerSupported:true,disjoint:0}};
  const baseline={texture:{reuploadBytesDelta:0}};
  const rowsFor=(isoCase,overrides={})=>Array.from({length:9000},(_,i)=>({
    wallAt:(i+1)*20,dt:20,backend:'HD-2D',isoCase,calls:5,instances:100,textureBytes:999,
    publishMs:2,prepareMs:1,submitMs:.5,spriteCoverage:2,mistLayers:3,shadowRefresh:true,
    shadowWouldRefresh:true,spritesDrawn:true,sortSkipped:false,bufferFrozen:false,rasterFrozen:false,
    rasterBytes:1000,bufferBytes:1000,...overrides}));
  const measure=(id,overrides,aux)=>isoMetrics(id,hd,rowsFor(id,overrides),0,frame,baseline,[1600,1200],180000,aux);
  const mist=measure('mist',{mistLayers:0});
  assert.deepEqual(mist.invalidReasons,[]);
  assert.equal(mist.avgFps,50);
  assert.equal(mist.lateFps,50);
  assert.equal(mist.onePercentLow,50);
  assert.deepEqual(mist.intervalMs,{p50:20,p95:20,p99:20});
  assert.deepEqual(mist.features.disabled,['mistLayers']);
  assert.equal(mist.features.actual.mistLayersMean,0);
  assert.equal(mist.gpu.samples,3);
  assert.match(mist.cpu.outsideCallbackNote,/不得等同 GPU/);
  assert.ok(measure('mist',{}).invalidReasons.includes('feature-not-verified:mistLayers'));
  assert.deepEqual(measure('overdraw',{spritesDrawn:false}).invalidReasons,[]);
  assert.ok(measure('overdraw',{}).invalidReasons.includes('feature-not-verified:transparentSprites'));
  assert.deepEqual(measure('sort',{sortSkipped:true}).invalidReasons,[]);
  assert.ok(measure('sort',{}).invalidReasons.includes('feature-not-verified:presentationSort'));
  assert.deepEqual(measure('shadow',{shadowRefresh:false}).invalidReasons,[]);
  assert.ok(measure('shadow',{}).invalidReasons.includes('feature-not-verified:shadowUpdates'));
  assert.deepEqual(measure('raster',{rasterFrozen:true,rasterBytes:0}).invalidReasons,[]);
  assert.ok(measure('raster',{}).invalidReasons.includes('feature-not-verified:dynamicRasterUpdates'));
  assert.deepEqual(measure('buffer',{bufferFrozen:true,bufferBytes:10},{baselineBufferMeanBytes:1000}).invalidReasons,[]);
  assert.ok(measure('buffer',{bufferFrozen:true,bufferBytes:900},{baselineBufferMeanBytes:1000})
    .invalidReasons.includes('feature-not-verified:bufferBytes'));
  assert.deepEqual(measure('foreground',{},{foregroundSkippedDelta:9000}).invalidReasons,[]);
  assert.ok(measure('foreground',{},{foregroundSkippedDelta:10})
    .invalidReasons.includes('feature-not-verified:canvasForegroundHud'));
  const logicRows={calls:0,instances:0,mistLayers:0,spritesDrawn:false,rasterFrozen:true};
  assert.deepEqual(measure('logic',logicRows,{foregroundSkippedDelta:9000}).invalidReasons,[]);
  assert.ok(measure('logic',logicRows,{}).invalidReasons.includes('feature-not-verified:canvasForegroundHud'));
  assert.ok(measure('baseline',{}).invalidReasons.length===0);
  const drift=compareIsoRuns([
    {id:'baseline',valid:true,avgFps:40,lateFps:39,onePercentLow:30},
    {id:'mist',valid:true,avgFps:44,lateFps:43,onePercentLow:33},
    {id:'shadow',valid:false,avgFps:99,lateFps:99,onePercentLow:99},
    {id:'baseline-final',valid:true,avgFps:39,lateFps:38,onePercentLow:29}]);
  assert.equal(drift.valid,true);
  assert.deepEqual(drift.notes,[]);
  assert.deepEqual(drift.cases.map(row=>row.id),['baseline','mist','baseline-final']);
  assert.equal(drift.cases[1].deltaFpsVsBaseline,4);
  assert.equal(drift.cases[1].deltaPctVsBaseline,10);
  const drifted=compareIsoRuns([
    {id:'baseline',valid:true,avgFps:40},{id:'baseline-final',valid:true,avgFps:34}]);
  assert.ok(drifted.notes.includes('baseline-drift'));
  const partial=compareIsoRuns([{id:'baseline',valid:true,avgFps:40}]);
  assert.equal(partial.valid,false);
  assert.ok(partial.notes.includes('missing-baseline-pair'));
});

function mountIsoPanelFake({seedRuns=null,hideOnRun=0,logicHudOffset=false,search='?v06Export=1&perf=1'}={}) {
  let now=0, run=0, captured=null, fgSkipped=0, reports=0, hideAt=-1, hideDone=false;
  const uploads=[];
  const box={x:0,y:0,width:800,height:600};
  const node=()=>({children:[],events:{},style:{},selectedIndex:0,setAttribute(){},
    append(...items){this.children.push(...items);},click(){},remove(){},
    addEventListener(k,fn){this.events[k]=fn;},removeEventListener(k){delete this.events[k];}});
  const doc={...node(),body:node(),createElement:node,
    getElementById:id=>({getBoundingClientRect:()=>logicHudOffset && diag?.config?.isoCase==='logic' && id==='hd2d-world'
      ? {...box,x:box.x+40} : box}),hidden:false};
  const mod={exports:{}};
  vm.runInNewContext(fs.readFileSync('js/port-performance.js','utf8'),{module:mod,URLSearchParams,performance:{now:()=>now}});
  const diag=createDiagnostics(), preset=STRESS_PRESETS.overrun;
  const storage=new Map();
  if (seedRuns) storage.set('yokai-m551-iso-v1',JSON.stringify({revision:'m551-v1',requestedSpriteOpt:'optimized',reference:[1600,1200],
    route:[[1,2],[3,4],[5,6],[7,8]],runs:seedRuns}));
  let origin=0, spriteEligible=0, spriteExtended=0, invalidations=0;
  const api={restartOverrun(){run++;},configure:opts=>diag.configure(opts),armDeliveryBarrier(){},
    report:()=>{
      reports++; fgSkipped+=50;
      if (hideOnRun && run===hideOnRun && hideAt<0) hideAt=reports+30;
      if (!hideDone && hideAt>=0 && reports>=hideAt) { doc.hidden=true; hideDone=true; }
      return {config:diag.config,
        frame:{samples:600,fps:50,intervalMs:{p95:20,p50:20,p99:20},
          updateMs:{p50:1,p95:2,p99:3},worldMs:{p50:2,p95:3,p99:4},
          uiMs:{p50:1,p95:1,p99:1},callbackMs:{p50:4,p95:5,p99:6},outsideCallbackMs:{p50:16,p95:17,p99:18}},
        state:{stage:'night-town',run,gameState:'play',foregroundSkipped:fgSkipped,
          perfStress:{route:[[1,2],[3,4],[5,6],[7,8]],tagged:81},enemies:81,boss:[{}],projectiles:5,enemyBullets:1,
          levels:preset.skills,
          skillFxEvents:Object.fromEntries(Object.keys(preset.skills).map(key=>[key,now])),
          skillCasts:Object.fromEntries(Object.keys(preset.skills).map(key=>[key,now])),fixtureGems:512}};
    }};
  const msaaSwitches=[];
  let msaaState=new URLSearchParams(search).get('msaa')==='1';
  const platform={...node(),location:{protocol:'http:',search},
    fetch:async (url,opts)=>{uploads.push({url,body:JSON.parse(opts.body)});return {ok:true,status:200,json:async()=>({file:'fake.json'})};},
    Blob:class extends Blob{constructor(parts){super(parts);captured=JSON.parse(parts[0]);}},
    URL,setTimeout(fn,ms){now+=ms;fn();},
    navigator:{userAgent:'test-ipad-safari'},isSecureContext:false,
    sessionStorage:{getItem:key=>storage.has(key)?storage.get(key):null,
      setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)},
    HD2D_V04R:{resetMetrics(){origin=now;},invalidateTextures(){invalidations++;},
      setMsaa(enabled){msaaState=enabled===true;msaaSwitches.push(msaaState);return {antialias:msaaState,recreated:true};},
      summary(raw){
      const iso=diag.config.isoCase||'', logic=iso==='logic';
      if (!logic) { spriteEligible+=10; if(diag.config.spriteOpt!=='original') spriteExtended+=10; }
      const msaaOff=!msaaState;
      const span=Math.max(180000, now-origin);
      const count=Math.min(9000, Math.max(100, Math.floor(span/20)));
      const step=span/count;
      return {backend:'HD-2D',worldFrames:10,backing:[1600,1200],worldBacking:[1600,1200],canvasFrames:0,losses:0,releases:0,
        gpu:{gpu:[1,2,3],gpuTimerSupported:true,disjoint:0},
        lastCounters:{reuploadBytes:0,textureBudget:1024,reuploadByKind:{},spriteCropEligibleCreations:spriteEligible,spriteCropExtendedCreations:spriteExtended,
          glAttrs:{antialias:!msaaOff,samples:msaaOff?0:4,sampleBuffers:msaaOff?0:1,msaaOff,backing:[1600,1200]}},
        rows:raw?Array.from({length:count},(_,i)=>({wallAt:origin+step*(i+1),dt:20,backend:'HD-2D',isoCase:iso,
          calls:logic?0:5,instances:logic?0:100,textureBytes:999,publishMs:2,prepareMs:1,submitMs:.5,
          mistLayers:(iso==='mist'||logic)?0:3,shadowRefresh:iso==='shadow'?false:true,shadowWouldRefresh:true,
          spritesDrawn:iso!=='overdraw'&&!logic,sortSkipped:iso==='sort',bufferFrozen:iso==='buffer',
          rasterFrozen:iso==='raster',rasterBytes:iso==='raster'?0:1000,bufferBytes:iso==='buffer'?10:1000,
          spriteOpt:diag.config.spriteOpt,
          spriteCoverage:2,floorCalls:0,uploadBytes:100,worldMs:3})):[]};
    }}};
  mod.exports.mountPanel(doc,api,platform);
  const kids=doc.body.children[0].children;
  const find=text=>kids.find(node=>String(node.textContent).includes(text));
  return {doc,kids,find,panel:doc.body.children[0],download:find('下載診斷 JSON'),isoFull:find('M5-51 完整隔離'),
    isoResume:find('續測未完成'),isoRun:find('M5-51 單組壓測'),m562:find('M5-62 GPU 因果'),
    m563:find('M5-63 一鍵 10 分鐘'),msaaBar:kids[3],msaaSwitches,uploads,
    get run(){return run;},get captured(){return captured;},get invalidations(){return invalidations;},storage};
}

test('M5-51 panel runs all ten groups, exports features and wake-lock state, then resume skips valid runs', async () => {
  const fake=mountIsoPanelFake();
  assert.match(fake.find('Wake Lock').textContent,/LAN HTTP/);
  await fake.isoFull.events.click();
  assert.equal(fake.run,10);
  fake.download.events.click();
  assert.equal(fake.captured.isoTest.complete,true);
  assert.deepEqual(fake.captured.isoTest.runs.map(row=>row.id),[...ISO_CASE_SEQUENCE]);
  assert.ok(fake.captured.isoTest.runs.every(row=>row.valid));
  const mist=fake.captured.isoTest.runs.find(row=>row.id==='mist');
  assert.deepEqual(mist.features.disabled,['mistLayers']);
  assert.equal(mist.features.actual.mistLayersMean,0);
  const logic=fake.captured.isoTest.runs.find(row=>row.id==='logic');
  assert.ok(logic.features.disabled.includes('worldRender'));
  assert.equal(fake.captured.isoTest.wakeLock.supported,false);
  assert.equal(fake.captured.isoTest.wakeLock.available,false);
  assert.match(fake.captured.isoTest.wakeLock.reason,/LAN HTTP/);
  assert.equal(fake.captured.isoTest.comparison.valid,true);
  assert.ok(fake.storage.has('yokai-m551-iso-v1'));
  await fake.isoResume.events.click();
  assert.equal(fake.run,10);
});

test('M5-51 logic black-frame suppresses HUD alignment oracle but retains backing/feature validation', async () => {
  const fake=mountIsoPanelFake({logicHudOffset:true});
  await fake.isoFull.events.click();
  fake.download.events.click();
  assert.equal(fake.captured.isoTest.runs.length,10);
  assert.equal(fake.captured.isoTest.complete,true);
  const logic=fake.captured.isoTest.runs.find(run=>run.id==='logic');
  assert.equal(logic.valid,true);
  assert.equal(logic.cssAligned,null);
  assert.equal(logic.avgFps,50);
  assert.ok(!logic.invalidReasons.includes('hud-offset'));
  assert.equal(fake.captured.isoTest.runs.at(-1).id,'baseline-final');
  assert.equal(fake.captured.isoTest.runs.at(-1).valid,true);
});

test('M5-51 resume after background interruption and after reload keeps only valid runs', async () => {
  const fake=mountIsoPanelFake({hideOnRun:2});
  await fake.isoFull.events.click();
  assert.equal(fake.run,2);
  fake.download.events.click();
  assert.equal(fake.captured.isoTest.complete,false);
  assert.equal(fake.captured.isoTest.runs[0].valid,true);
  assert.equal(fake.captured.isoTest.runs[1].valid,false);
  assert.ok(fake.captured.isoTest.runs[1].invalidReasons.includes('document-hidden'));
  fake.doc.hidden=false;
  await fake.isoResume.events.click();
  assert.equal(fake.run,11);
  fake.download.events.click();
  assert.equal(fake.captured.isoTest.complete,true);
  assert.equal(fake.captured.isoTest.resumed,true);
  assert.ok(fake.captured.isoTest.runs.filter(row=>row.id==='overdraw' && row.valid).length>=1);
  const seeded=mountIsoPanelFake({seedRuns:[
    {id:'baseline',valid:true,avgFps:50,lateFps:50,onePercentLow:50,bufferMeanBytes:1000,requestedSpriteOpt:'optimized',effectiveSpriteOpt:'optimized'}]});
  await seeded.isoResume.events.click();
  assert.equal(seeded.run,9);
  seeded.download.events.click();
  assert.equal(seeded.captured.isoTest.complete,true);
  assert.equal(seeded.captured.isoTest.runs[0].id,'baseline');
});

test('M5-62 button sits at panel top right after summary, supports msaa=0 and autorun=m562', async () => {
  const manual=mountIsoPanelFake({search:'?v06Export=1&perf=1&msaa=0'});
  assert.equal(manual.kids[0].textContent,'效能實驗');
  assert.equal(manual.kids[1],manual.m562,'M5-62 button must be the first control after <summary>');
  assert.match(manual.m562.textContent,/M5-62 GPU 因果（MSAA=0）/);
  assert.equal(manual.run,0);

  const msaa1=mountIsoPanelFake({search:'?v06Export=1&perf=1&msaa=1'});
  assert.match(msaa1.kids[0].textContent,/MSAA=1/);
  assert.match(msaa1.m562.textContent,/M5-62 GPU 因果（MSAA=1）/);

  const fake=mountIsoPanelFake({search:'?v06Export=1&perf=1&msaa=0&autorun=m562'});
  assert.equal(fake.kids[0].textContent,'效能實驗');
  assert.equal(fake.panel.open,true,'autorun=m562 opens panel so status is visible');
  for (let i=0;i<30 && fake.uploads.length===0;i++) await new Promise(r=>setImmediate(r));
  assert.match(fake.kids[1].textContent,/M5-62 GPU 因果（MSAA=0）/);
  assert.equal(fake.run,5);
  fake.download.events.click();
  assert.equal(fake.captured.isoTest.revision,'m562-v1');
  assert.equal(fake.captured.isoTest.requestedMsaa,0);
  assert.equal(fake.captured.isoTest.autoRun,'m562');
  assert.equal(fake.captured.isoTest.glAttrs.antialias,false);
  assert.equal(fake.captured.isoTest.glAttrs.samples,0);
  assert.equal(fake.captured.isoTest.complete,true);
  assert.deepEqual(fake.captured.isoTest.runs.map(r=>r.id),['baseline','foreground','mist','shadow','baseline-final']);
  assert.equal(fake.uploads.length,1);
  assert.match(fake.uploads[0].url,/m562-v1-iso-msaa0-optimized/);
});

test('M5-63 enforces strict 5% baseline drift threshold, live MSAA compare, and 10-min acceptance summary', async () => {
  assert.equal(BASELINE_DRIFT_THRESHOLD, 0.05);
  assert.equal(LONG_RUN_DURATION_MS, 600000);
  assert.equal(LONG_RUN_BUCKET_MS, 60000);
  // Real iPad M5-62 msaa=0 drift (54.85 -> 51.77 = -5.62%) MUST exceed the 5% gate.
  const drift562 = compareIsoRuns([
    {id:'baseline',valid:true,avgFps:54.85,lateFps:54.85,onePercentLow:26.77},
    {id:'baseline-final',valid:true,avgFps:51.77,lateFps:51.77,onePercentLow:25.36}]);
  assert.equal(drift562.driftThresholdPct, 5);
  assert.equal(drift562.within5PctDrift, false);
  assert.ok(drift562.notes.includes('baseline-drift'));
  const within5 = compareIsoRuns([
    {id:'baseline',valid:true,avgFps:54.85},{id:'baseline-final',valid:true,avgFps:52.5}]);
  assert.equal(within5.within5PctDrift, true);
  assert.deepEqual(within5.notes, []);

  // Summarize 10-minute run with stable vs >5% late decay
  const makeBuckets = fpsList => fpsList.map(fps => ({
    dts: Array.from({length: 60}, () => 1000 / fps), polls: 10, peakTextureBytes: 64 * 1048576, reuploadBytesDelta: 0
  }));
  const stable = summarizeLongRun({
    intervals: Array.from({length: 600}, () => 18.5),
    buckets: makeBuckets([54,54,53.8,53.6,53.5,53.4,53.2,53.1,53.0,52.8]),
    durationMs: 600000, bucketMs: 60000, elapsedMs: 600000,
    countersStart: {reuploadBytes:0,textureBudget:96*1048576}, countersEnd: {reuploadBytes:0,textureBudget:96*1048576},
    requestedMsaa: 0, glAttrs: {antialias:false,samples:0,sampleBuffers:0}
  });
  assert.equal(stable.valid, true);
  assert.equal(stable.buckets.length, 10);
  assert.equal(stable.decay.driftThresholdPct, 5);
  assert.equal(stable.decay.within5PctDrift, true);
  assert.equal(stable.targets.extreme45, true);
  assert.equal(stable.targets.normal51, true);
  assert.equal(stable.targets.late47, true);
  assert.equal(stable.targets.zeroReuploads, true);
  assert.equal(stable.targets.within5PctDrift, true);

  const decayed = summarizeLongRun({
    intervals: Array.from({length: 600}, () => 20),
    buckets: makeBuckets([55,54,52,51,50,49,48,47,46,45]),
    durationMs: 600000, bucketMs: 60000, elapsedMs: 600000,
    countersStart: {reuploadBytes:0}, countersEnd: {reuploadBytes:0}
  });
  assert.equal(decayed.valid, true);
  assert.equal(decayed.decay.within5PctDrift, false);
  assert.ok(decayed.decay.notes.includes('late-vs-early-drift-over-5pct'));
  assert.equal(decayed.targets.within5PctDrift, false);

  // Live MSAA toggle in panel (M5-64 default OFF -> toggle ON -> toggle OFF) + 10-minute autorun=m563 execution
  const cmp = mountIsoPanelFake({search:'?v06Export=1&perf=1&compare=msaa'});
  assert.equal(cmp.panel.open, true);
  assert.equal(cmp.kids[0].textContent, '效能實驗');
  const [msaaToggle] = cmp.msaaBar.children;
  msaaToggle.events.click();
  assert.deepEqual(cmp.msaaSwitches, [true]);
  assert.match(cmp.kids[0].textContent, /MSAA=1/);
  msaaToggle.events.click();
  assert.deepEqual(cmp.msaaSwitches, [true, false]);
  assert.equal(cmp.kids[0].textContent, '效能實驗');

  const auto10m = mountIsoPanelFake({search:'?v06Export=1&perf=1&msaa=0&autorun=m563'});
  for (let i=0;i<30 && auto10m.uploads.length===0;i++) await new Promise(r=>setImmediate(r));
  assert.equal(auto10m.run, 1);
  auto10m.download.events.click();
  assert.equal(auto10m.captured.longRunTest.revision, 'm563-10m-v1');
  assert.equal(auto10m.captured.longRunTest.buckets.length, 10);
  assert.equal(auto10m.captured.longRunTest.requestedMsaa, 0);
  assert.equal(auto10m.captured.longRunTest.glAttrs.samples, 0);
  assert.equal(auto10m.captured.longRunTest.decay.driftThresholdPct, 5);
  assert.equal(auto10m.uploads.length, 1);
  assert.match(auto10m.uploads[0].url, /m563-10m-msaa0-optimized/);
});

test('public loads stay inert and diagnostic controls select reproducible conditions and export a report', () => {
  const source = fs.readFileSync('js/port-performance.js','utf8');
  const observed = {};
  class Observer {
    static supportedEntryTypes = ['resource','longtask'];
    constructor(callback) { this.callback = callback; }
    observe({type}) { observed[type] = this.callback; }
  }
  const testHost = hostname => {
    const window = {location:{hostname,search:'?perf=1'},PerformanceObserver:Observer};
    vm.runInNewContext(source,{window,URLSearchParams, Blob, URL, setTimeout:callback=>callback()});
    return window.PORT_PERF;
  };
  assert.equal(testHost('example.org'),undefined);
  const perf = testHost('127.0.0.1');
  assert.equal(typeof perf.monitorResources,'function');
  assert.equal(monitorResources({}).supported,false);
  const resources = monitorResources({PerformanceObserver:Observer});
  observed.resource({getEntries:()=>[
    {name:'http://localhost/charm.webp?v=2',duration:12,transferSize:0},
    {name:'http://localhost/music.mp3',duration:8,transferSize:200}
  ]},null,{droppedEntriesCount:1});
  observed.longtask({getEntries:()=>[{duration:55}]});
  assert.equal(resources.imageRequests,1);
  assert.equal(resources.zeroTransfer,1);
  assert.equal(resources.dropped,1);
  assert.equal(resources.longTasks.maxMs,55);
  const node = () => ({
    children:[], events:{}, style:{}, setAttribute(){},
    append(...children) { this.children.push(...children); },
    addEventListener(name,fn) { this.events[name] = fn; },
    click() { clicked = this.download; }, remove() {}
  });
  const doc = {body:node(),createElement:node};
  let config, clicked;
  mountPanel(doc,{configure:value=>{config=value;},report:()=>({result:1})},
    {Blob,URL,setTimeout:callback=>callback()});
  const [,select,label,download] = doc.body.children[0].children;
  select.selectedIndex = 6;
  label.children[0].checked = true;
  select.events.change();
  assert.equal(config.gems,53);
  assert.equal(config.detail,true);
  select.selectedIndex = 2;
  select.events.change();
  assert.equal(config.gems,53);
  assert.equal(config.array,false);
  select.selectedIndex = 0;
  select.events.change();
  assert.equal(config.gems,undefined);
  download.events.click();
  assert.equal(clicked,'yokai-port-performance.json');
});


test('M5-52-R1 spriteOpt verdict never validates unverified, mixed or mismatched modes', () => {
  assert.deepEqual(spriteOptVerdict(null,0,0),{effectiveMode:null,ok:true});
  assert.deepEqual(spriteOptVerdict('optimized',10,10),{effectiveMode:'optimized',ok:true});
  assert.deepEqual(spriteOptVerdict('original',10,0),{effectiveMode:'original',ok:true});
  for (const [req,elig,ext] of [['optimized',0,0],['original',0,0],['optimized',null,null],
      ['optimized',10,5],['original',10,5],['optimized',10,0],['original',10,10],
      ['off',10,10],['optimized',10,11],['optimized',-1,0]])
    assert.equal(spriteOptVerdict(req,elig,ext).ok,false,`${req}/${elig}/${ext}`);
  assert.equal(spriteOptVerdict('optimized',10,5).effectiveMode,'mixed');
  assert.equal(spriteOptVerdict('optimized',0,0).effectiveMode,'unverified');
});

test('M5-52-R1 render/iso metrics reject missing samples, mixed and row-mismatched spriteOpt', () => {
  const frame={fps:50};
  const hd={backend:'HD-2D',backing:[1600,1200],worldBacking:[1600,1200],
    lastCounters:{textureBudget:1024},gpu:{gpu:[1],gpuTimerSupported:true,disjoint:0}};
  const baseline={texture:{reuploadBytesDelta:0}};
  const rows=(extra={})=>Array.from({length:9000},(_,i)=>({wallAt:(i+1)*20,dt:20,backend:'HD-2D',
    renderCase:'A',isoCase:'baseline',calls:5,instances:100,textureBytes:999,publishMs:2,prepareMs:1,
    submitMs:.5,spriteCoverage:2,mistLayers:3,shadowRefresh:true,shadowWouldRefresh:true,
    spritesDrawn:true,sortSkipped:false,bufferFrozen:false,rasterFrozen:false,rasterBytes:1000,
    bufferBytes:1000,spriteOpt:'original',...extra}));
  const aux={requestedSpriteOpt:'original',spriteCropEligibleDelta:10,spriteCropExtendedDelta:0};
  assert.deepEqual(renderMetrics('A',hd,rows(),0,frame,baseline,[1600,1200],aux).invalidReasons,[]);
  assert.ok(renderMetrics('A',hd,rows(),0,frame,baseline,[1600,1200],
    {...aux,spriteCropEligibleDelta:0}).invalidReasons.includes('spriteopt-unverified'));
  assert.ok(renderMetrics('A',hd,rows(),0,frame,baseline,[1600,1200],
    {...aux,spriteCropExtendedDelta:5}).invalidReasons.includes('spriteopt-mode-mismatch'));
  assert.ok(renderMetrics('A',hd,rows({spriteOpt:'optimized'}),0,frame,baseline,[1600,1200],aux)
    .invalidReasons.includes('spriteopt-mode-mismatch'));
  assert.ok(renderMetrics('A',hd,rows({spriteOpt:undefined}),0,frame,baseline,[1600,1200],aux)
    .invalidReasons.includes('spriteopt-mode-mismatch'));
  assert.deepEqual(isoMetrics('baseline',hd,rows(),0,frame,baseline,[1600,1200],180000,aux).invalidReasons,[]);
  assert.ok(isoMetrics('baseline',hd,rows(),0,frame,baseline,[1600,1200],180000,
    {...aux,spriteCropEligibleDelta:null,spriteCropExtendedDelta:null})
    .invalidReasons.includes('spriteopt-unverified'));
  // Logic renders no sprites: counters are not applicable, not unverified.
  const logic=isoMetrics('logic',hd,rows({isoCase:'logic',calls:0,instances:0,mistLayers:0,spritesDrawn:false}),
    0,frame,baseline,[1600,1200],180000,
    {requestedSpriteOpt:'original',spriteCropEligibleDelta:0,spriteCropExtendedDelta:0,foregroundSkippedDelta:9000});
  assert.deepEqual(logic.invalidReasons,[]);
  assert.equal(logic.effectiveSpriteOpt,null);
  const mixed=compareIsoRuns([
    {id:'baseline',valid:true,avgFps:40,requestedSpriteOpt:'original',effectiveSpriteOpt:'original'},
    {id:'baseline-final',valid:true,avgFps:40,requestedSpriteOpt:'optimized',effectiveSpriteOpt:'optimized'}]);
  assert.equal(mixed.valid,false);
  assert.ok(mixed.notes.includes('spriteopt-mode-mixed'));
});

test('M5-66 incremental pollRows avoids summary(true) full-copy, handles trim/reset without loss or dupes, records full pollCost, and supports 120s autorun', async () => {
  const source = fs.readFileSync('js/port-performance.js','utf8');
  const runHarness = async ({search='', usePollRows=true, trimAt=320, resetAtPoll=null, reportWorkMs=1.5, durationMsOverride=null, forceProcedural=false, disableAtlas=false}={}) => {
    let now=1000, run=0, captured=null;
    const uploads=[], mod={exports:{}};
    const node=()=>({children:[],events:{},style:{},selectedIndex:0,setAttribute(){},
      append(...items){this.children.push(...items);},click(){},remove(){},
      addEventListener(k,fn){this.events[k]=fn;},removeEventListener(k){delete this.events[k];}});
    vm.runInNewContext(source,{module:mod,exports:mod.exports,URLSearchParams,performance:{now:()=>now}});
    const diag=mod.exports.createDiagnostics();
    const hud=node(); hud.getBoundingClientRect=()=>({x:0,y:0,width:800,height:600});
    const world=node(); world.getBoundingClientRect=()=>({x:0,y:0,width:800,height:600});
    const doc={...node(),body:node(),createElement:node,hidden:false,
      getElementById:id=>id==='game'?hud:id==='hd2d-world'?world:null};
    const rows=[];
    let rowBase=0, rowEpoch=0, lastFrameAt=0, totalGenerated=0;
    let summaryTrueCalls=0, pollRowsCalls=0, maxBatchSize=0, pollTick=0;
    let fullReportCalls=0, lightPolls=0;
    const mistChanges=[];
    let mistMode='texture';
    const glAttrs={antialias:false,samples:0,backing:[1600,1200]};
    const pushFramesUpTo=targetMs=>{
      if (lastFrameAt<=0) lastFrameAt=targetMs;
      while (lastFrameAt+20<=targetMs) {
        lastFrameAt+=20;
        rows.push({wallAt:lastFrameAt,dt:20,backend:'HD-2D',calls:5,instances:100,textureBytes:999,worldMs:3,
          mistMode:forceProcedural?'procedural':mistMode,mistLayers:3,glAttrs});
        totalGenerated++;
        if (trimAt && rows.length>trimAt) { rows.splice(0,100); rowBase+=100; }
      }
    };
    const snapshot=()=>{
        now+=reportWorkMs;
        pushFramesUpTo(now);
        const preset=STRESS_PRESETS.overrun;
        return {config:diag.config,frame:{samples:600,fps:50,intervalMs:{p50:20,p95:20}},
          state:{stage:'night-town',gameState:'play',run,elapsed:120,enemies:81,projectiles:4,enemyBullets:2,boss:[{}],
            perfStress:{tagged:81,route:[[0,0],[1,0],[1,1],[0,1]]},
            levels:preset.skills,
            skillFxEvents:Object.fromEntries(Object.keys(preset.skills).map(k=>[k,now])),
            skillCasts:Object.fromEntries(Object.keys(preset.skills).map(k=>[k,now])),fixtureGems:512}};
    };
    const api={configure:p=>diag.configure(p),restartOverrun(){run++;},resetSamples(){},armDeliveryBarrier(){},
      clearDamageAtlas(){},
      startDamageAudit(){assert.ok(diag.config.damageBenchmark);},
      finishDamageAudit(){
        const atlas=diag.config.damageText==='atlas' && !disableAtlas;
        return {atlas:{atlasDraws:atlas?100:0,originalDraws:20,hits:atlas?80:0,peakEntries:20,capacity:96},
          timing:{samples:2250,overflow:false}};
      },
      report(){fullReportCalls++;return snapshot();},
      ...(usePollRows && {pollLongRun(){
        lightPolls++;
        const {state,...report}=snapshot();
        const {boss,...rest}=state;
        return {...report,state:{...rest,bossCount:boss.length}};
      }})};
    const hdObj={
      getMistMode(){return mistMode;},
      setMistMode(mode){mistChanges.push(mode);mistMode=mode;return true;},
      resetMetrics(){ rows.length=0; rowBase=0; rowEpoch++; lastFrameAt=now; totalGenerated=0; },
      invalidateTextures(){},
      summary(raw){
        if (raw) summaryTrueCalls++;
        if (resetAtPoll && pollTick===resetAtPoll && !usePollRows) { rows.length=0; rowBase=0; rowEpoch++; }
        return {backend:'HD-2D',worldFrames:10,backing:[1600,1200],worldBacking:[1600,1200],canvasFrames:0,losses:0,releases:0,
          lastCounters:{reuploadBytes:0,textureBudget:1024,reuploadByKind:{},glAttrs:{antialias:false,samples:0,sampleBuffers:0,msaaOff:true,backing:[1600,1200]}},
          rows:raw?[...rows]:[]};
      }
    };
    if (usePollRows) {
      hdObj.pollRows=(cursor=null)=>{
        pollRowsCalls++;
        pollTick++;
        if (resetAtPoll && pollTick===resetAtPoll) {
          rows.length=0; rowBase=0; rowEpoch++;
        }
        let start=0, reset=false, dropped=0;
        if (cursor && cursor.epoch===rowEpoch && Number.isFinite(cursor.nextIndex)) {
          const rel=cursor.nextIndex - rowBase;
          if (rel<0) { start=0; dropped=-rel; }
          else if (rel>rows.length) { start=0; reset=true; }
          else start=rel;
        } else if (cursor) { start=0; reset=true; }
        const slice=start<rows.length ? rows.slice(start) : [];
        if (slice.length>maxBatchSize) maxBatchSize=slice.length;
        return {backend:'HD-2D',losses:0,releases:0,canvasFrames:0,
          lastCounters:{reuploadBytes:0,textureBudget:1024,reuploadByKind:{},glAttrs:{antialias:false,samples:0,sampleBuffers:0,msaaOff:true,backing:[1600,1200]}},
          rows:slice, cursor:{epoch:rowEpoch,nextIndex:rowBase+rows.length}, reset, dropped};
      };
    }
    const platform={...node(),location:{protocol:'http:',search},
      ...(durationMsOverride ? {longRunDurationMs:durationMsOverride} : {}),
      fetch:async (url,opts)=>{uploads.push({url,body:JSON.parse(opts.body)});return {ok:true,status:200,json:async()=>({file:'m566.json'})};},
      Blob:class extends Blob{constructor(parts){super(parts);captured=JSON.parse(parts[0]);}},
      URL,setTimeout(fn,ms){now+=ms;pushFramesUpTo(now);fn();},
      navigator:{userAgent:'test-ipad-safari'},isSecureContext:false,
      HD2D_V04R:hdObj};
    mod.exports.mountPanel(doc,api,platform);
    const kids=doc.body.children[0].children;
    const find=text=>kids.find(n=>String(n.textContent).includes(text));
    return {kids,panel:doc.body.children[0],m566:find('M5-66 快速長壓測'),m563:find('M5-63 一鍵 10 分鐘'),
      download:find('下載診斷 JSON'),uploads,mistChanges,
      get captured(){return captured;},get summaryTrueCalls(){return summaryTrueCalls;},
      get pollRowsCalls(){return pollRowsCalls;},get maxBatchSize(){return maxBatchSize;},
      get fullReportCalls(){return fullReportCalls;},get lightPolls(){return lightPolls;},
      get totalGenerated(){return totalGenerated;}};
  };

  // 1) autorun=m566 (120s) with pollRows + trimming (rows trimmed every 100 past 320):
  // zero summary(true) calls, small incremental batches, exact sample count (no loss/dupe), full pollCost > drainTotalMs.
  const quick=await runHarness({search:'?v06Export=1&perf=1&autorun=m566',usePollRows:true,trimAt:320,reportWorkMs:2});
  for (let i=0;i<30 && quick.uploads.length===0;i++) await new Promise(r=>setImmediate(r));
  assert.equal(quick.panel.open,true);
  assert.equal(quick.uploads.length,1);
  assert.match(quick.uploads[0].url,/m566-120s-msaa0-optimized/);
  quick.download.events.click();
  assert.equal(quick.summaryTrueCalls,0,'M5-66 poll loop must never call summary(true)');
  assert.ok(quick.pollRowsCalls>=200,'expected ~240 incremental polls over 120s');
  assert.equal(quick.lightPolls,quick.captured.longRunTest.pollCost.polls-1);
  assert.ok(quick.fullReportCalls<10,'full diagnostics are only needed outside the sampling loop');
  assert.ok(quick.maxBatchSize<=40,`expected small incremental batch, got ${quick.maxBatchSize}`);
  assert.equal(quick.captured.longRunTest.durationMs,120000);
  assert.equal(quick.captured.longRunTest.autoRun,'m566');
  assert.equal(quick.captured.longRunTest.valid,true);
  assert.equal(quick.captured.longRunTest.samples,6000,'exact 120s/20ms=6000 samples across trim boundaries without loss or duplicates');
  assert.ok(quick.captured.longRunTest.pollCost.polls>=200);
  assert.ok(quick.captured.longRunTest.pollCost.totalMs>=quick.captured.longRunTest.pollCost.polls*1.5,
    'pollCost.totalMs must include the snapshot and status update in addition to draining rows');
  assert.ok(quick.captured.longRunTest.pollCost.totalMs>=quick.captured.longRunTest.pollCost.drainTotalMs);

  // 2) Cursor reset mid-run on pollRows: no crash, no duplicate rows, continues collecting after reset.
  const withReset=await runHarness({search:'?v06Export=1&perf=1&autorun=m566',usePollRows:true,trimAt:320,resetAtPoll:50,reportWorkMs:0.5});
  for (let i=0;i<30 && withReset.uploads.length===0;i++) await new Promise(r=>setImmediate(r));
  withReset.download.events.click();
  assert.equal(withReset.captured.longRunTest.valid,true);
  assert.ok(withReset.captured.longRunTest.samples>=5900 && withReset.captured.longRunTest.samples<=6000);

  // 3) Fallback path (legacy mock without pollRows) with trimming: no loss or duplicates.
  const fallback=await runHarness({search:'?v06Export=1&perf=1&autorun=m566',usePollRows:false,trimAt:320,reportWorkMs:0.5});
  for (let i=0;i<30 && fallback.uploads.length===0;i++) await new Promise(r=>setImmediate(r));
  fallback.download.events.click();
  assert.equal(fallback.captured.longRunTest.valid,true);
  assert.equal(fallback.captured.longRunTest.samples,6000);
  assert.ok(fallback.captured.longRunTest.pollCost.polls>=200);

  const long=await runHarness({search:'?v06Export=1&perf=1&autorun=m563'});
  for (let i=0;i<30 && long.uploads.length===0;i++) await new Promise(r=>setImmediate(r));
  assert.equal(long.uploads.length,1);
  assert.match(long.uploads[0].url,/m563-10m-msaa0-optimized/);
  const result=long.uploads[0].body.longRunTest;
  assert.equal(result.autoRun,'m563');
  assert.equal(result.durationMs,600000);
  assert.equal(result.valid,true);
  assert.equal(result.samples,30000);
  assert.equal(result.buckets.length,10);
  assert.equal(long.summaryTrueCalls,0);
  assert.equal(long.lightPolls,result.pollCost.polls-1);

  const mistUrl='?v06Export=1&perf=1&msaa=0&autorun=m567';
  const mist=await runHarness({search:mistUrl});
  for (let i=0;i<30 && mist.uploads.length===0;i++) await new Promise(r=>setImmediate(r));
  assert.equal(mist.uploads.length,1);
  assert.match(mist.uploads[0].url,/m567-mist-aba-msaa0/);
  const aba=mist.uploads[0].body.mistTest;
  assert.equal(aba.valid,true);
  assert.equal(aba.baselineDriftPct,0);
  assert.deepEqual(aba.runs.map(row=>[row.id,row.mode,row.durationMs,row.mistFrames[row.mode]]),
    [['A1','procedural',45000,2250],['B','texture',45000,2250],['A2','procedural',45000,2250]]);
  assert.deepEqual(mist.mistChanges,['procedural','texture','procedural','texture']);
  assert.equal(mist.summaryTrueCalls,0);

  const wrongMist=await runHarness({search:mistUrl,forceProcedural:true});
  for (let i=0;i<30 && wrongMist.uploads.length===0;i++) await new Promise(r=>setImmediate(r));
  const bad=wrongMist.uploads[0].body.mistTest;
  assert.equal(bad.valid,false);
  assert.equal(bad.runs.length,2);
  assert.ok(bad.runs[1].invalidReasons.includes('mist-mode-mismatch'));

  const damageUrl='?v06Export=1&perf=1&msaa=0&autorun=m568';
  for (const disableAtlas of [false,true]) {
    const damage=await runHarness({search:damageUrl,disableAtlas});
    for (let i=0;i<30 && damage.uploads.length===0;i++) await new Promise(r=>setImmediate(r));
    assert.equal(damage.uploads.length,1);
    assert.match(damage.uploads[0].url,/m568-damage-aba-msaa0/);
    const trial=damage.uploads[0].body.damageTest;
    assert.equal(trial.valid,!disableAtlas);
    assert.equal(damage.summaryTrueCalls,0);
    assert.deepEqual(trial.runs.map(row=>[row.mode,row.durationMs,row.mistFrames.texture]),
      (disableAtlas?['original','atlas']:['original','atlas','original']).map(mode=>[mode,45000,2250]));
    if (disableAtlas) assert.ok(trial.runs[1].invalidReasons.includes('damage-path-unverified'));
  }
});

test('M5-67 invalidates an incomplete sequence and a baseline drift above five percent', () => {
  const {compareMistRuns}=require('../js/port-performance.js');
  const a={id:'A1',mode:'procedural',avgFps:40,valid:true};
  const b={id:'B',mode:'texture',avgFps:50,valid:true};
  const c={id:'A2',mode:'procedural',avgFps:42,valid:true};
  assert.equal(compareMistRuns([a,b,c]).valid,true);
  assert.equal(compareMistRuns([a,b,{...c,avgFps:42.01}]).fpsChangePct,null);
  assert.deepEqual(compareMistRuns([a,b,{...c,avgFps:37}]).invalidReasons,['baseline-drift']);
  assert.equal(compareMistRuns([a,b]).valid,false);
  assert.equal(compareMistRuns([a,{...b,mode:'procedural'},c]).valid,false);
});

test('M5-67 wraps the noise smoothly, shares one texture across the layers and disposes it once', async () => {
  const {environment,makeMistNoiseData,MIST_NOISE_SIZE:n,MIST_NOISE_BYTES}=await import('../js/hd2d/environment.mjs');
  const data=makeMistNoiseData();
  assert.equal(data.length,MIST_NOISE_BYTES);
  let seamMax=0;
  for(let i=0;i<n;i++) {
    seamMax=Math.max(seamMax,Math.abs(data[i*n]-data[i*n+n-1]),
      Math.abs(data[i]-data[(n-1)*n+i]));
  }
  assert.ok(seamMax<=10,'adjacent samples across both wrap edges remain smooth');
  for(const offset of [n/8,n/4,n/2]) {
    let xDiff=0,yDiff=0;
    for(let y=0;y<n;y++)for(let x=0;x<n;x++) {
      xDiff+=Math.abs(data[y*n+x]-data[y*n+(x+offset)%n]);
      yDiff+=Math.abs(data[y*n+x]-data[((y+offset)%n)*n+x]);
    }
    assert.ok(Math.min(xDiff,yDiff)/data.length>45,'no matching subtiles along either axis');
  }
  const mist=environment({add(){}},{},null);
  mist.makeMist();
  let uploads=0,disposals=0;
  const upload=map=>{uploads++;map.addEventListener('dispose',()=>disposals++);};
  mist.initMistTexture(upload);
  mist.initMistTexture(upload);
  assert.equal(uploads,1);
  const textures=mist.mistLayers.map(layer=>layer.material.uniforms.noiseTex.value);
  assert.equal(new Set(textures).size,1);
  assert.equal(textures[0].generateMipmaps,false);
  mist.disposeMistTexture();
  mist.disposeMistTexture();
  assert.equal(disposals,1);
  assert.ok(mist.mistLayers.every(layer=>layer.material.uniforms.noiseTex.value===null));
});

test('M5-69F: DEV/LAN whitelist, elapsed=300 300s autorun, all diagnostic fields and initial-state isolation', async () => {
  const path = require('node:path');
  const fs = require('node:fs');
  const vm = require('node:vm');
  // 1) Whitelist check in dev-mode.js
  const DM = require('../js/dev-mode.js');
  const loc = search => ({ protocol:'http:', hostname:'192.168.50.107', port:'8857', pathname:'/', search, hash:'' });
  assert.equal(DM.isV06LanExport(loc('?v06Export=1&perf=1&msaa=0&autorun=m569f')), true);
  assert.equal(DM.isV06LanExport(loc('?v06Export=1&perf=1&autorun=m569f')), true);
  assert.equal(DM.isV06LanExport(loc('?v06Export=1&perf=1&autorun=m566')), true);
  assert.equal(DM.isV06LanExport(loc('?v06Export=1&perf=1&autorun=m563')), true);
  assert.equal(DM.isV06LanExport(loc('?v06Export=1&perf=1&msaa=0&autorun=m569f&extra=1')), false);
  assert.equal(DM.isV06LanExport(loc('?v06Export=1&perf=1&autorun=m569x')), false);
  assert.equal(DM.isDevMode(loc('?v06Export=1&perf=1&msaa=0&autorun=m569f')), false);

  // 2) Full mountPanel autorun=m569f harness with all 11 diagnostic fields + incremental pollRows
  const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'port-performance.js'), 'utf8');
  let now = 1000;
  const mod = { exports: {} };
  vm.runInNewContext(src, { module: mod, exports: mod.exports, performance: { now: () => now },
    Float32Array, Map, Set, WeakMap, URL, URLSearchParams, Blob, Math, Number, String, Object, Array, JSON, Date, RangeError });
  const diag = mod.exports.createDiagnostics();
  const node = () => {
    const events = {};
    return { children:[], style:{}, textContent:'', value:'', selectedIndex:0, disabled:false, open:false,
      append(...xs){this.children.push(...xs);}, setAttribute(){},
      addEventListener(k,fn){events[k]=fn;}, removeEventListener(k){delete events[k];}, events };
  };
  const doc = { hidden:false, body:node(), createElement:()=>node(),
    addEventListener(){}, removeEventListener(){} };
  let cfg = diag.configure({});
  let gameElapsed = 0, topUps = 0, summaryTrueCalls = 0, pollRowsCalls = 0;
  const rows = [];
  let rowBase = 0, rowEpoch = 1, lastFrameAt = now;
  const uploads = [];
  let captured = null;
  const pushFramesUpTo = target => {
    while (lastFrameAt + 20 <= target) {
      lastFrameAt += 20;
      const isSpike = Math.abs((lastFrameAt - 1000) - 185000) < 25;
      const dt = isSpike ? 131 : 20;
      const cb = 12, out = dt - cb;
      diag.begin(lastFrameAt - dt, lastFrameAt - dt);
      diag.end(lastFrameAt - dt + cb, 'night-town/play', true);
      diag.begin(lastFrameAt, lastFrameAt);
      diag.end(lastFrameAt + cb, 'night-town/play', true);
      rows.push({ wallAt:lastFrameAt, dt, worldMs:10, prepareMs:6, submitMs:2,
        calls:52, instances:2000, textureBytes:80000000,
        uploadByKind: rows.length % 500 === 0 ? { 'delivery-label': 24576 } : {} });
      if (rows.length > 350) { rows.splice(0, 100); rowBase += 100; }
      gameElapsed += 0.02;
    }
  };
  const makeState = () => ({
    stage:'night-town', run:1, gameState:'play', elapsed:Math.round(gameElapsed * 100) / 100,
    player:[1350, 1080], enemies:81, enemyTypes:{ghost:80, boss:1}, enemyBullets:0, projectiles:12,
    fixtureGems:512, bossCount:1, boss:[{name:'燈籠法師'}],
    perfStress:{tagged:81, initialSpawns:80, topUpCount:topUps, minTaggedHp:95432,
      route:[[1473,1080],[1473,1171],[1226,1171],[1226,989]]}
  });
  const api = {
    restartOverrun(){ gameElapsed = 0; topUps = 0; },
    configure(next){
      cfg = diag.configure(next);
      if (cfg.stressLoad === 'overrun' && cfg.elapsedStart > 0) gameElapsed = cfg.elapsedStart;
      return cfg;
    },
    resetSamples(){}, armDeliveryBarrier(){},
    startLongRunTiming(){ diag.startLongRunTiming(); },
    drainLongRunTiming(){ return diag.drainLongRunTiming(); },
    stopLongRunTiming(){ diag.stopLongRunTiming(); },
    report(){ return { config:cfg, frame:{samples:600, fps:50}, state:makeState() }; },
    pollLongRun(){ return { config:cfg, frame:{fps:50}, state:makeState() }; }
  };
  const hdObj = {
    resetMetrics(){ rows.length = 0; rowBase = 0; rowEpoch++; lastFrameAt = now; },
    invalidateTextures(){},
    summary(raw){
      if (raw) summaryTrueCalls++;
      return { backend:'HD-2D', worldFrames:10, backing:[1762,1177], worldBacking:[1762,1177],
        canvasFrames:0, losses:0, releases:0,
        lastCounters:{ reuploadBytes:0, textureBudget:100663296, reuploadByKind:{},
          glAttrs:{ antialias:false, samples:0, sampleBuffers:0, msaaOff:true, backing:[1762,1177] } },
        rows: raw ? [...rows] : [] };
    },
    pollRows(cursor = null){
      pollRowsCalls++;
      let start = 0, reset = false, dropped = 0;
      if (cursor && cursor.epoch === rowEpoch && Number.isFinite(cursor.nextIndex)) {
        const rel = cursor.nextIndex - rowBase;
        if (rel < 0) { start = 0; dropped = -rel; }
        else if (rel > rows.length) { start = 0; reset = true; }
        else start = rel;
      } else if (cursor) { start = 0; reset = true; }
      return { backend:'HD-2D', losses:0, releases:0, canvasFrames:0,
        lastCounters:{ reuploadBytes:0, textureBudget:100663296, reuploadByKind:{},
          glAttrs:{ antialias:false, samples:0, sampleBuffers:0, msaaOff:true, backing:[1762,1177] } },
        rows: start < rows.length ? rows.slice(start) : [], rowsLength: rows.length,
        cursor:{ epoch:rowEpoch, nextIndex:rowBase + rows.length }, reset, dropped };
    }
  };
  const platform = { ...node(), location:{ protocol:'http:', search:'?v06Export=1&perf=1&msaa=0&autorun=m569f' },
    fetch:async (url, opts)=>{ uploads.push({ url, body:JSON.parse(opts.body) }); return { ok:true, status:200, json:async()=>({ file:'m569f.json' }) }; },
    Blob:class extends Blob{ constructor(parts){ super(parts); captured = JSON.parse(parts[0]); } },
    URL, setTimeout(fn, ms){ now += ms; pushFramesUpTo(now); fn(); },
    requestAnimationFrame(fn){ now += 20; pushFramesUpTo(now); fn(now); },
    navigator:{ userAgent:'test-ipad-safari' }, isSecureContext:false, HD2D_V04R:hdObj };
  mod.exports.mountPanel(doc, api, platform);
  for (let i = 0; i < 40 && uploads.length === 0; i++) await new Promise(r => setImmediate(r));
  assert.equal(uploads.length, 1);
  assert.match(uploads[0].url, /m569f-300s-e300-msaa0-optimized/);
  assert.equal(summaryTrueCalls, 0);
  assert.ok(pollRowsCalls >= 550);
  assert.equal(cfg.elapsedStart, 0, 'elapsedStart must be restored to 0 after run');
  const lr = uploads[0].body.longRunTest;
  assert.equal(lr.valid, true);
  assert.equal(lr.durationMs, 300000);
  assert.equal(lr.elapsedStart, 300);
  assert.equal(lr.autoRun, 'm569f');
  assert.equal(lr.buckets.length, 10);
  assert.ok(lr.wallSec >= 299 && lr.wallSec <= 301);
  assert.ok(lr.gameElapsed.start >= 300 && lr.gameElapsed.end >= 599 && lr.gameElapsed.delta >= 295);
  assert.deepEqual(lr.diagnostics.enemyTypesStart, { ghost:80, boss:1 });
  assert.deepEqual(lr.diagnostics.enemyTypesEnd, { ghost:80, boss:1 });
  assert.equal(lr.diagnostics.initialSpawns, 80);
  assert.equal(lr.diagnostics.topUpCount, 0);
  assert.equal(lr.diagnostics.minTaggedHp, 95432);
  assert.deepEqual(lr.diagnostics.playerStart, [1350, 1080]);
  assert.deepEqual(lr.diagnostics.playerBounds, { minX:1350, maxX:1350, minY:1080, maxY:1080 });
  assert.ok(lr.callbackMs && Number.isFinite(lr.callbackMs.p50) && Number.isFinite(lr.callbackMs.p95));
  assert.ok(lr.outsideCallbackMs && Number.isFinite(lr.outsideCallbackMs.p50) && Number.isFinite(lr.outsideCallbackMs.p95));
  assert.equal(lr.prepareMs.p50, 6);
  assert.equal(lr.submitMs.p50, 2);
  assert.ok(Number.isFinite(lr.maxIntervalAtSec));
  assert.ok(lr.rowsLength && lr.rowsLength.max > 0);
  assert.ok(lr.uploadByKindDelta['delivery-label'] > 0);
  const b0 = lr.buckets[0];
  assert.deepEqual(b0.enemyTypes, { ghost:80, boss:1 });
  assert.equal(b0.topUpCount, 0);
  assert.equal(b0.topUpDelta, 0);
  assert.equal(b0.minTaggedHp, 95432);
  assert.deepEqual(b0.player, [1350, 1080]);
  assert.ok(b0.callbackMs && b0.outsideCallbackMs && b0.prepareMs && b0.submitMs);
  assert.ok(Number.isFinite(b0.maxIntervalAtSec) && b0.rowsLength.max > 0);
  assert.ok(b0.gameElapsed.start >= 300);

  // 3) Verify game.js ordering and separation invariants for elapsedStart=300 & topUpCount
  const gameSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'game.js'), 'utf8');
  const initIdx = gameSrc.indexOf('topUpPerfStress(preset, true);');
  const bossIdx = gameSrc.indexOf('if (preset.boss) spawnPerfStressBoss();', initIdx);
  const elapIdx = gameSrc.indexOf('elapsed = portPerf.config.elapsedStart;', bossIdx);
  assert.ok(initIdx > 0 && bossIdx > initIdx && elapIdx > bossIdx,
    'elapsedStart must apply AFTER initial topUpPerfStress and spawnPerfStressBoss so initial mobs/Boss stay unpolluted');
  assert.match(gameSrc, /if \(isInitial\) perfStressInitSpawns \+= spawned;\s*else perfStressTopUpCount \+= spawned;/);
  assert.match(gameSrc, /topUpPerfStress\(preset, false\);/);
  assert.match(gameSrc, /enemyTypes:es\.enemyTypes/);
  assert.match(gameSrc, /initialSpawns:perfStressInitSpawns/);
  assert.match(gameSrc, /topUpCount:perfStressTopUpCount/);
  assert.match(gameSrc, /minTaggedHp:es\.minTaggedHp/);
  assert.match(gameSrc, /player:\[Math\.round\(P\.x\), Math\.round\(P\.y\)\]/);
});
