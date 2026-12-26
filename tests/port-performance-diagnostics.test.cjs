'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const walkPanel = node => {
  const out = [];
  const visit = n => {
    if (!n || typeof n !== 'object') return;
    out.push(n);
    for (const child of n.children || []) visit(child);
  };
  visit(node);
  return out;
};
const retiredOf = panel => Object.values(panel?.retiredButtons || {});
const {createDiagnostics, allowedHost, monitorResources, mountPanel, registerParticleSource,
  BASELINE_DRIFT_THRESHOLD, LONG_RUN_DURATION_MS, LONG_RUN_BUCKET_MS, summarizeLongRun,
  BARRIER_ABA_SEQUENCE, summarizeBarrierPhase, compareBarrierABA,
  STRESS_PRESETS, STRESS_ISOLATIONS, summarizeStressPhase, summarizeSustainedStress, assignTimingDrain, compareSkillPhases, buildSkillLedger, gpuTimingStats,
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
  const children = walkPanel(doc.body.children[0]);
  const download = children.find(n => n.textContent === '下載診斷 JSON');
  const abaButton = children.find(n => n.textContent === '一鍵結界 A/B/A 測試');
  const abaStatus = children.find(n => String(n.textContent || '').startsWith('結界 A/B/A'));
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

test('sustained buckets carry per-bucket timing, row percentiles, shadow refresh and player bounds', () => {
  const samples = Array.from({length:30}, (_,i) => ({tSec:i*2, fps:40, enemies:81, boss:true,
    player:[1000+i*10, 2000-i*5]}));
  const rows = Array.from({length:600}, (_,i) => {
    const bucket = Math.min(5, Math.floor(i/100));
    return {wallAt:i*100, dt:25, worldMs:12, uploadBytes:1000, updateMs:3,
      prepareMs:bucket < 2 ? 6 : 9, submitMs:bucket < 2 ? 3 : 4,
      calls:bucket < 2 ? 130 : 140, batches:33, shadowRefresh:i % 10 === 0, textureBytes:90000000};
  });
  const timingBuckets = Array.from({length:6}, (_,b) => b < 2
    ? {callback:Array(50).fill(16), outside:Array(50).fill(6), entryLag:Array(50).fill(0)}
    : {callback:Array(50).fill(16), outside:Array(50).fill(11), entryLag:Array(50).fill(0)});
  const out = summarizeSustainedStress({samples, rows, startedAtMs:0, timingBuckets});
  assert.deepEqual(out.buckets[0].outsideCallbackMs, {p50:6, p95:6});
  assert.deepEqual(out.buckets[2].outsideCallbackMs, {p50:11, p95:11});
  assert.deepEqual(out.buckets[0].callbackMs, {p50:16, p95:16});
  assert.deepEqual(out.buckets[0].rafEntryLagMs, {p50:0, p95:0});
  assert.deepEqual(out.buckets[0].updateMs, {p50:3, p95:3});
  assert.deepEqual(out.buckets[0].prepareMs, {p50:6, p95:6});
  assert.deepEqual(out.buckets[2].prepareMs, {p50:9, p95:9});
  assert.deepEqual(out.buckets[2].submitMs, {p50:4, p95:4});
  assert.equal(out.buckets[0].callsMean, 130);
  assert.equal(out.buckets[2].callsMean, 140);
  assert.equal(out.buckets[0].batchesMean, 33);
  assert.equal(out.buckets[0].shadowRefreshFrames, 10);
  assert.equal(out.buckets[0].shadowRefreshRate, 0.1);
  assert.deepEqual(out.buckets[0].playerBounds, {minX:1000, maxX:1040, minY:1980, maxY:2000});
  const bare = summarizeSustainedStress({samples, rows, startedAtMs:0});
  assert.equal(bare.buckets[0].callbackMs, null);
  assert.equal(bare.buckets[0].outsideCallbackMs, null);
  assert.equal(bare.buckets[0].rafEntryLagMs, null);
  const noPlayer = summarizeSustainedStress({
    samples:samples.map(({player, ...rest}) => rest), rows, startedAtMs:0});
  assert.equal(noPlayer.buckets[0].playerBounds, null);
});

test('long-run timing drain carries callback, outside and rAF entry lag', () => {
  const p = createDiagnostics();
  p.startLongRunTiming();
  const step = (t, work = 5) => { p.begin(t, t + 2); p.end(t + 2 + work, 'play', true); };
  step(100); step(120); step(140);
  const drained = p.drainLongRunTiming();
  assert.deepEqual(drained.callback, [5, 5]);
  assert.deepEqual(drained.outside, [15, 15]);
  assert.deepEqual(drained.entryLag, [2, 2]);
  assert.deepEqual(drained.at, [102, 122]);
  assert.deepEqual(p.drainLongRunTiming(), {callback:[], outside:[], entryLag:[], at:[]});
  p.stopLongRunTiming();
  assert.deepEqual(p.drainLongRunTiming(), {callback:[], outside:[], entryLag:[], at:[]});
});

test('timing drains assign by sample timestamp across a 10s boundary, trim the tail and skip empty buckets', () => {
  const rows = Array.from({length:3000}, (_,i) => ({wallAt:i*10, dt:20, worldMs:12, uploadBytes:1000, shadowRefresh:true}));
  const samples = [{tSec:0, fps:50, enemies:81, boss:true}];
  const drive = (diag, from, to, workAt) => {
    for (let t = from; t <= to; t += 20) { diag.begin(t, t + 2); diag.end(t + 2 + workAt(t), 'play', true); }
  };
  // Actual path: real diagnostics frames -> drain -> per-sample assignment ->
  // sustained summarizer. outside is 5 before 10s and 15 after (dt=20).
  const p = createDiagnostics();
  p.startLongRunTiming();
  drive(p, 0, 30400, t => t < 10000 ? 15 : 5);
  const drained = p.drainLongRunTiming();
  assert.equal(drained.at.length, drained.callback.length);
  const timingBuckets = Array.from({length:6}, () => ({callback:[], outside:[], entryLag:[]}));
  const assigned = assignTimingDrain(timingBuckets, drained, 0, 30000, 6, 31000);
  assert.equal(assigned, 1500);
  assert.deepEqual(timingBuckets.map(b => b.outside.length), [500, 500, 500, 0, 0, 0]);
  const out = summarizeSustainedStress({samples, rows, startedAtMs:0, timingBuckets});
  assert.deepEqual(out.buckets[0].outsideCallbackMs, {p50:5, p95:5});
  assert.deepEqual(out.buckets[1].outsideCallbackMs, {p50:15, p95:15});
  assert.deepEqual(out.buckets[2].outsideCallbackMs, {p50:15, p95:15});
  assert.equal(out.buckets[3].outsideCallbackMs, null);
  // Skipped bucket: no frames between 10s and 20s; invalidate breaks the
  // crossing pair exactly like a hidden/mode-change gap in the real loop.
  const q = createDiagnostics();
  q.startLongRunTiming();
  drive(q, 0, 9980, () => 15);
  q.invalidate();
  drive(q, 20000, 29980, () => 5);
  const tb2 = Array.from({length:6}, () => ({callback:[], outside:[], entryLag:[]}));
  assignTimingDrain(tb2, q.drainLongRunTiming(), 0, 30000, 6, 31000);
  assert.equal(tb2[1].outside.length, 0);
  assert.ok(tb2[0].outside.length > 0 && tb2[0].outside.every(v => v === 5));
  assert.ok(tb2[2].outside.length > 0 && tb2[2].outside.every(v => v === 15));
  const out2 = summarizeSustainedStress({samples, rows, startedAtMs:0, timingBuckets:tb2});
  assert.equal(out2.buckets[1].outsideCallbackMs, null);
  assert.deepEqual(out2.buckets[0].outsideCallbackMs, {p50:5, p95:5});
  assert.deepEqual(out2.buckets[2].outsideCallbackMs, {p50:15, p95:15});
});

test('sustained shadow refresh only counts boolean reads and is null without them', () => {
  const samples = [{tSec:0, fps:50, enemies:81, boss:true}];
  const mkRows = shadow => Array.from({length:10}, (_,i) => ({wallAt:i*100, dt:20, worldMs:12, uploadBytes:1000,
    ...(shadow[i] === undefined ? {} : {shadowRefresh:shadow[i]})}));
  const mixed = summarizeSustainedStress({samples, startedAtMs:0,
    rows:mkRows([true,true,true,true,false,false,false,undefined,undefined,undefined])});
  assert.equal(mixed.buckets[0].shadowRefreshFrames, 4);
  assert.equal(mixed.buckets[0].shadowRefreshRate, 0.5714);
  const missing = summarizeSustainedStress({samples, rows:mkRows(Array(10).fill(undefined)), startedAtMs:0});
  assert.equal(missing.buckets[0].shadowRefreshFrames, null);
  assert.equal(missing.buckets[0].shadowRefreshRate, null);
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
  // Locate by textContent + adjacency: the panel gained buttons (m6s4three/
  // m6scen), so index-based lookups would silently target the wrong element.
  const panelChildren = walkPanel(doc.body.children[0]);
  const byText = text => panelChildren.find(n => n.textContent === text);
  const download = byText('下載診斷 JSON');
  const stressButton = byText('一鍵壓力測試');
  const stressStatus = panelChildren.find(n => String(n.textContent || '').startsWith('壓力測試'));
  assert.ok(download && stressButton && stressStatus);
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

test('general stress button stops timing collection and unlocks when resetMetrics throws, then a rerun completes', async () => {
  const diag = createDiagnostics();
  let samples = 0, config = {resolution:0.75}, captured = '', clicked = null;
  let levels = {katana:5, barrier:5, thunder:3, fire:3, needle:2};
  const casts = {}, fxEvents = {};
  let resetCalls = 0, starts = 0, stops = 0;
  const api = {
    resetSamples() { samples = 0; },
    configure(options) {
      config = {...options}; samples = 0;
      levels = options.skillSet === 'katana1' ? {katana:1} : {katana:5, barrier:5, thunder:3, fire:3, needle:2};
    },
    armDeliveryBarrier() {},
    startLongRunTiming() { starts++; diag.startLongRunTiming(); },
    drainLongRunTiming() { return diag.drainLongRunTiming(); },
    stopLongRunTiming() { stops++; diag.stopLongRunTiming(); },
    report() {
      samples += 100;
      for (const id of ['katana','barrier','thunder','needle']) casts[id] = (casts[id] || 0) + 5;
      for (const id of Object.keys(levels)) fxEvents[id] = (fxEvents[id] || 0) + 7;
      return {config, frame:{samples, fps:40, intervalMs:{p95:26}, worldMs:{p95:8}},
        state:{gameState:'play', stage:'night-town', enemies:22, projectiles:17, enemyBullets:3, player:[1350,1080],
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
    HD2D_V04R:{resetMetrics() { if (++resetCalls === 1) throw new Error('injected resetMetrics'); },
      setPlayerTextureScale() {}, summary:() => ({backend:'HD-2D', losses:0, releases:0, worldFrames:10, canvasFrames:0, frameTime:{fps:40}, fallbacks:{},
      lastCounters:{textureBytes:1000, textureEvictions:1, reuploads:1, reuploadBytes:100, uploaded:10, textureRequests:100, textureCreations:10, textureFirstCreations:9, textureSwitchCreations:0, reuploadByKind:{player:0}},
      rows:Array.from({length:240}, (_,i) => ({worldMs:8, uploadBytes:1000, textureBytes:1000,
        uploadByKind:{'skill-art':500}, wallAt:performance.now()-(239-i)*16, shadowRefresh:true}))})}};
  mountPanel(doc, api, platform);
  const panelChildren = walkPanel(doc.body.children[0]);
  const stressButton = panelChildren.find(n => n.textContent === '一鍵壓力測試');
  const stressStatus = panelChildren.find(n => String(n.textContent || '').startsWith('壓力測試'));
  assert.ok(stressButton && stressStatus);
  await assert.rejects(stressButton.events.click(), /injected resetMetrics/);
  assert.equal(stressButton.disabled, false);
  assert.equal(starts, 1);
  assert.equal(stops, 1);
  for (const t of [0, 20, 40]) { diag.begin(t, t); diag.end(t + 5, 'play', true); }
  assert.deepEqual(diag.drainLongRunTiming(), {callback:[], outside:[], entryLag:[], at:[]});
  const rerun = stressButton.events.click();
  for (let i = 0; i < 400 && !stressStatus.textContent.includes('完成'); i++)
    await new Promise(resolve => setImmediate(resolve));
  await rerun;
  assert.match(stressStatus.textContent, /完成/);
  assert.equal(stressButton.disabled, false);
  assert.equal(starts, 2);
  assert.equal(stops, 2);
  panelChildren.find(n => n.textContent === '下載診斷 JSON').events.click();
  const data = JSON.parse(captured);
  assert.equal(data.stressTest.valid, true);
});

test('iso run stops timing collection and unlocks when resetMetrics throws, then a rerun completes', async () => {
  let resetCalls = 0, starts = 0, stops = 0;
  const diag = createDiagnostics();
  const fake = mountIsoPanelFake({setup(platform, api) {
    api.startLongRunTiming = () => { starts++; diag.startLongRunTiming(); };
    api.drainLongRunTiming = () => diag.drainLongRunTiming();
    api.stopLongRunTiming = () => { stops++; diag.stopLongRunTiming(); };
    const hd = platform.HD2D_V04R, reset = hd.resetMetrics;
    hd.resetMetrics = (...args) => { if (++resetCalls === 1) throw new Error('injected resetMetrics'); return reset(...args); };
  }});
  await fake.isoRun.events.click();
  assert.equal(starts, 1);
  assert.equal(stops, 1);
  assert.ok(!fake.isoRun.disabled);
  for (const t of [0, 20, 40]) { diag.begin(t, t); diag.end(t + 5, 'play', true); }
  assert.deepEqual(diag.drainLongRunTiming(), {callback:[], outside:[], entryLag:[], at:[]});
  await fake.isoRun.events.click();
  fake.download.events.click();
  assert.equal(fake.captured.isoTest.complete, true);
  assert.equal(fake.captured.isoTest.runs[0].valid, true);
  assert.equal(starts, 2);
  assert.equal(stops, 2);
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
  const controls=walkPanel(doc.body.children[0]);
  const retired=retiredOf(doc.body.children[0]);
  const download=controls.find(node=>node.textContent==='下載診斷 JSON');
  assert.equal(controls.some(node=>/M5-62 GPU 因果/.test(node.textContent||'')),false);
  const quick=retired.find(node=>/快速比較/.test(node.textContent||''));
  const full=retired.find(node=>/完整測試/.test(node.textContent||''));
  const groups=retired.find(node=>node.children?.some?.(option=>option.value==='A'));
  const button=retired.find(node=>/M5-45 單組壓測/.test(node.textContent||''));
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

function mountIsoPanelFake({seedRuns=null,hideOnRun=0,logicHudOffset=false,search='?v06Export=1&perf=1',setup=null}={}) {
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
          glAttrs:{antialias:!msaaOff,samples:msaaOff?0:4,sampleBuffers:msaaOff?0:1,msaaOff,backing:[1600,1200],playerHalfRes:true}},
        rows:raw?Array.from({length:count},(_,i)=>({wallAt:origin+step*(i+1),dt:20,backend:'HD-2D',isoCase:iso,
          calls:logic?0:5,instances:logic?0:100,textureBytes:999,publishMs:2,prepareMs:1,submitMs:.5,
          mistLayers:(iso==='mist'||logic)?0:3,shadowRefresh:iso==='shadow'?false:true,shadowWouldRefresh:true,
          spriteShaderIso:iso==='shader',
          spritesDrawn:iso!=='overdraw'&&!logic,sortSkipped:iso==='sort',bufferFrozen:iso==='buffer',
          rasterFrozen:iso==='raster',rasterBytes:iso==='raster'?0:1000,bufferBytes:iso==='buffer'?10:1000,
          spriteOpt:diag.config.spriteOpt,
          spriteCoverage:2,floorCalls:0,uploadBytes:100,worldMs:3})):[]};
    }}};
  setup?.(platform,api,()=>now);
  mod.exports.mountPanel(doc,api,platform);
  const kids=walkPanel(doc.body.children[0]);
  const retired=retiredOf(doc.body.children[0]);
  const find=text=>kids.find(node=>String(node.textContent).includes(text))
    || retired.find(node=>String(node.textContent||'').includes(text));
  return {doc,kids,find,panel:doc.body.children[0],download:find('下載診斷 JSON'),isoFull:find('M5-51 完整隔離'),
    isoResume:find('續測未完成'),isoRun:find('M5-51 單組壓測'),m562:doc.body.children[0].retiredButtons?.m562,
    m563:find('M5-63 一鍵 10 分鐘'),
    msaaBar:{children:[kids.find(node=>String(node.textContent||'').startsWith('MSAA 畫質對比：'))]},msaaSwitches,uploads,
    get run(){return run;},get captured(){return captured;},get invalidations(){return invalidations;},storage};
}

test('S4 compact main button runs the 180s overrun preset only on the exact HD LAN entry', async () => {
  const entry='http://192.168.50.107:8857/?dev=1&hd2d=s4br&perf=1';
  const caption='極限80怪+Boss（180秒）';
  const mount=({url=entry,stage='bamboo-maze',state='play',backend='HD-2D',samples=0,drop=false}={})=>{
    const location=new URL(url), configs=[];
    const fake=mountIsoPanelFake({search:location.search,setup(platform,api,now){
      platform.location=location;
      platform.DEV_MODE=require('../js/dev-mode.js');
      const report=api.report, configure=api.configure, hd=platform.HD2D_V04R, summary=hd.summary;
      api.configure=opts=>{const config=configure(opts); configs.push({...config}); return config;};
      api.report=()=>{
        const r=report();
        Object.assign(r.state,{stage,gameState:state});
        if (drop && now()>1000) r.state.perfStress.tagged=80;
        return r;
      };
      hd.summary=raw=>{
        const s=summary(raw);
        s.backend=backend;
        s.lastCounters.glAttrs.samples=samples;
        return s;
      };
    }});
    const button=fake.kids.find(n=>n.textContent===caption || n.textContent==='一鍵壓力測試');
    assert.ok(button);
    return {button,configs,fake};
  };
  const {button,configs,fake}=mount();
  assert.equal(button.textContent,caption);
  button.events.click();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(fake.run,0); // General stress must not restart the game.
  assert.equal(configs[0].stressLoad,'overrun');
  assert.equal(configs[0].skillSet,'preset');
  assert.equal(configs[0].gems,512);
  assert.equal(configs[0].rank,5);
  const result=fake.uploads[0].body.stressTest;
  assert.equal(result.preset,'overrun');
  assert.equal(result.sustainedMs,180000);
  assert.equal(result.sustained.buckets.length,18);
  assert.equal(result.loadVerification.enemiesMax,81);
  assert.equal(result.loadVerification.bossSeen,true);
  assert.equal(result.loadVerification.fixtureGems,512);
  assert.equal(result.complete,true);
  for (const options of [{url:'https://example.org/'},{url:entry.replace('8857','8858')},
    {url:entry.replace('&perf=1','')},{url:entry+'&perf=1'},{url:entry+'&bossMechanics=1'},
    {stage:'night-town'},{state:'pause'},{backend:'Canvas'},{samples:4},{samples:null}]) {
    const denied=mount(options);
    if (options.url) assert.ok(!denied.fake.find('S4 主窗關鍵路徑探針'));
    denied.button.events.click();
    assert.equal(denied.configs.length,0,JSON.stringify(options));
    assert.equal(denied.fake.uploads.length,0);
  }
  const drift=mount({drop:true});
  drift.button.events.click();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(drift.fake.uploads[0].body.stressTest.complete,false);
});

test('S4 general 180s proves the selected V1 state during warmup and every bucket, pinned across export', async () => {
  for (const scenario of ['default','on','warmup','flag','layers','missing','c1','budget','gap','restart']) {
    let off=true, fake, sustained=false, runChanged=false;
    fake=mountIsoPanelFake({search:'?dev=1&hd2d=s4br&perf=1',setup(platform,api,now){
      platform.location=new URL('http://127.0.0.1:8857/?dev=1&hd2d=s4br&perf=1');
      platform.DEV_MODE=require('../js/dev-mode.js');
      const hd=platform.HD2D_V04R, {summary,resetMetrics}=hd, report=api.report;
      api.report=()=>{
        const r=report();
        r.state.stage='bamboo-maze';
        if (r.config.skillSet==='katana1') r.state.levels={katana:1};
        if (runChanged) r.state.run++;
        return r;
      };
      const timer=platform.setTimeout;
      platform.setTimeout=(fn,ms)=>{
        if (sustained && now()===50200) {
          fake.find('S4 V1 世界霧面').events.click();
          if (scenario==='restart') runChanged=true;
        }
        timer(fn,ms);
      };
      Object.assign(hd,{
        v1MistEvidence:()=>({gate:true,off}),setV1MistOff:on=>{off=on;return {ok:true,off};},
        sceneryIsoEvidence:()=>({shadow:false,solid:false}),
        c2ComboEvidence:()=>({haze:false,front:false,protect:false}),
        resetMetrics(ms){sustained=ms===180000;resetMetrics();},
        summary(raw){
          const s=summary(raw);
          if (!raw) return s;
          if (!sustained) s.rows=s.rows.slice(0,now()===200?120:600);
          for (const r of s.rows) Object.assign(r,{mistLayers:off?0:3,v1MistOff:off,c1aOn:false,c1bOn:false,
            c2On:false,culledSolids:0,textureBudget:100663296,glAttrs:{samples:0}});
          if (!sustained && scenario==='warmup') s.rows[2].mistLayers=3;
          if (sustained) {
            const row=s.rows[4200];
            if (scenario==='flag') row.v1MistOff=false;
            if (scenario==='layers') row.mistLayers=3;
            if (scenario==='missing') delete row.mistLayers;
            if (scenario==='c1') row.c1aOn=true;
            if (scenario==='budget') row.textureBytes=100663297;
            if (scenario==='gap') s.rows.splice(4100,100);
          }
          return s;
        }
      });
    }});
    const toggle=fake.find('S4 V1 世界霧面'), main=fake.find('極限80怪+Boss');
    assert.match(toggle.textContent,/目前關（預設）/);
    const selected=scenario!=='on';
    if (!selected) toggle.events.click();
    await main.events.click();
    assert.equal(off,selected,scenario);
    assert.equal(fake.run,0);
    const result=fake.uploads[0].body.stressTest, proof=result.v1LongRun;
    assert.equal(proof.requestedOff,selected);
    assert.equal(proof.restartUsed,false);
    assert.equal(result.sustained.buckets.length,18);
    if (scenario==='default'||scenario==='on') {
      assert.equal(proof.valid,true);
      assert.equal(result.valid,true,JSON.stringify(result.invalidReasons));
      assert.equal(proof.lossDelta,0);
      assert.equal(proof.releaseDelta,0);
      assert.equal(proof.warmup.ok,true);
      assert.ok(result.sustained.buckets.every(b=>b.mist.ok && b.mist.rows===b.hdRows &&
        b.mist.mistLayers===(selected?0:3) && b.mist.v1MistOff===selected && b.shadowRefreshRate===1));
      toggle.events.click();
      assert.equal(off,!selected);
      fake.download.events.click();
      assert.deepEqual(fake.captured.stressTest,result);
    } else {
      assert.equal(proof.valid,false,scenario);
      assert.equal(result.valid,false);
      assert.ok(result.invalidReasons.includes('s4-v1-evidence'));
    }
  }
});

test('S4 critical probe is opt-in, main-window only and rejects missing or mismatched evidence',async()=>{
  const name='S4 主窗關鍵路徑探針';
  assert.ok(!mountIsoPanelFake().find(name));
  for(const mode of ['off','valid','bad-tick','bad-time','bad-grid','bad-collect','unsupported','drift','overhead','unavailable','abort']){
    let starts=0,stops=0,at,main=false,select,observe;
    const fake=mountIsoPanelFake({search:'?dev=1&hd2d=s4br&perf=1',setup(platform,api,now){
      platform.location=new URL('http://127.0.0.1:8857/?dev=1&hd2d=s4br&perf=1');
      platform.DEV_MODE=require('../js/dev-mode.js');
      const hd=platform.HD2D_V04R,{summary,resetMetrics}=hd,report=api.report;
      api.report=()=>{const r=report();r.state.stage='bamboo-maze';
        if(r.config.skillSet==='katana1')r.state.levels={katana:1};return r;};
      api.startLongRunTiming=fn=>{observe=fn;};
      api.startCriticalPath=(start,gate)=>{
        select=gate;
        starts++;assert.ok(main);at=start;
        if(mode==='abort')fake.find('停止').events.click();
        return mode!=='unavailable';
      };
      api.stopCriticalPath=()=>{
        stops++;assert.ok(main);
        if(mode==='abort'){assert.equal(now()-at,500);return {rows:[]};}
        assert.equal(now()-at,180000);
        const rows=[];
        const order='ACBCBABACBCACABABC';
        let attempts=0;
        for(let seq=1;seq<=9000;seq++){
          const t=at+seq*20-10,ms=t-at,arm=order[Math.floor(ms/1000)%18];
          const cb=(mode==='drift'&&arm==='C'||mode==='overhead'&&arm==='B')?14:13;
          const sampled=seq%12===5 && select(seq,t);
          observe(t,cb,20);
          if(seq%12!==5)continue;
          attempts++;
          assert.equal(sampled,arm==='B' && ms%1000<900);
          if(!sampled)continue;
          rows.push({seq,run:0,tick:seq,worldFrame:seq+10,raf:t,nextRaf:t+20,entry:t,nextEntry:t+20,
            updateEnd:t+1,worldStart:t+2,collectStart:t+2,gemsStart:t+2,gemsEnd:t+2,
            actorsStart:t+2,actorsEnd:t+3,collectEnd:t+3,prepareStart:t+3,sortStart:t+4,sortEnd:t+5,hintEnd:t+6,
            traversalEnd:t+7,ready:t+8,submitEnd:t+9,worldEnd:t+11,hudEnd:t+12,callbackEnd:t+cb,
            diagnosticEnd:t+14,...(mode==='unsupported'?{queue:null,fenceAt:null,pollEnd:null}:
              {queue:'signaled',fenceAt:t+9,pollEnd:t+20}),passes:[1,0,0,1,1,2,1],objects:6,
            camX:0,camY:0,x:450,z:500,width:900,height:600,tileX:512,tileZ:512,refresh:true,
            visibleSolids:1,outsideSolids:0,visibleSprites:4,portraits:0,calls:5,batches:2,instances:6,
            textureBytes:999,uploadBytes:100});
        }
        assert.equal(attempts,750);
        if(mode==='bad-collect')rows[9].actorsEnd+=2;
        if(mode==='bad-tick')rows[9].tick++;
        if(mode==='bad-time')rows[9].nextRaf++;
        if(mode==='bad-grid')rows[9].x=0;
        const issued=mode==='unsupported'?0:rows.length;
        return {startAt:at,rows,fenceSupported:!!issued,issued,deleted:issued,lost:0};
      };
      Object.assign(hd,{
        v1MistEvidence:()=>({gate:true,off:true}),sceneryIsoEvidence:()=>({shadow:false,solid:false}),
        c2ComboEvidence:()=>({haze:false,front:false,protect:false}),
        resetMetrics(ms){main=ms===180000;resetMetrics();},
        summary(raw){
          const s=summary(raw);if(!raw)return s;
          if(!main)s.rows=s.rows.slice(0,now()===200?120:600);
          for(const r of s.rows)Object.assign(r,{now:r.wallAt-10,batches:2,shadowTile:[512,512],
            mistLayers:0,v1MistOff:true,c1aOn:false,c1bOn:false,c2On:false,culledSolids:0,
            textureBudget:100663296,glAttrs:{samples:0}});
          return s;
        }
      });
    }});
    const button=fake.find(name);assert.match(button.textContent,/預設/);
    if(mode!=='off')button.events.click();
    await fake.find('極限80怪+Boss').events.click();
    const s=fake.uploads[0].body.stressTest;
    assert.equal(starts,+(mode!=='off'));assert.equal(stops,+(mode!=='off'&&mode!=='unavailable'));
    assert.equal(s.valid,['off','valid'].includes(mode),mode+JSON.stringify(s.invalidReasons));
    if(mode==='off')assert.ok(!s.criticalPath);
    else if(['valid','unsupported','drift','overhead'].includes(mode)){
      const p=s.criticalPath,c=p.calibration;
      assert.equal(p.valid,true);
      assert.equal(c.accepted,mode==='valid');
      assert.equal(c.seconds.length,180);
      assert.equal(c.changes.length,46);
      assert.equal(c.hits.filter(Boolean).length,60);
      assert.equal(c.hits.reduce((a,b)=>a+b),p.rows.length);
      assert.equal(p.buckets.length,18);
      assert.ok(p.rows.every(r=>r.wallAt===r.raf+10));
      if(mode==='unsupported')assert.ok(c.reasons.includes('fence')&&p.rows.every(r=>r.queue===null));
      if(mode==='drift')assert.ok(c.reasons.includes('callback-all-C/A'));
      if(mode==='overhead')assert.ok(c.reasons.includes('callback-all-B/off'));
      if(mode!=='valid')assert.ok(s.invalidReasons.includes('s4-critical-control'));
    }else assert.ok(s.invalidReasons.includes('s4-critical-path'));
  }
});

test('S4 V1 long button pairs fresh seeded runs, exports all raw chunks and fails closed', async () => {
  for(const scenario of ['ok','split','drift','roster','bucket','stop','export','timing','loss','reset','backing']){
    const priorOff=scenario!=='split' && scenario!=='stop';
    let off=priorOff, run=0, active=false, origin=0, last=0, stops=0, fake;
    fake=mountIsoPanelFake({search:'?dev=1&hd2d=s4br&perf=1',setup(platform,api,now){
      platform.location=new URL('http://127.0.0.1:8857/?dev=1&hd2d=s4br&perf=1');
      platform.DEV_MODE=require('../js/dev-mode.js');
      platform.localStorage={getItem:()=>null};
      const hd=platform.HD2D_V04R, {summary}=hd, {report,restartOverrun}=api;
      api.report=()=>{
        const r=report();
        Object.assign(r.state,{stage:'bamboo-maze',player:[10,20]});
        r.state.perfStress.initialSpawns=80;
        return r;
      };
      api.restartV1Overrun=cfg=>{
        const before=run++;
        restartOverrun();
        api.configure(cfg);
        return {before,run,seed:scenario==='reset'&&run===2?42:543,elapsed:0,simulationCarry:0,
          player:[10,20],routeIndex:0,roster:Array.from({length:81},(_,i)=>
            [i===80?'boss':'grunt',i,10,99999,165,scenario==='roster'&&run===2?3:2,true])};
      };
      api.startLongRunTiming=()=>{last=now();};
      api.stopLongRunTiming=()=>{stops++;};
      api.drainLongRunTiming=()=>{
        const d={callback:[],at:[],outside:[],entryLag:[]};
        for(;last+20<=now();){
          last+=20;
          if(scenario==='timing'&&last-origin>=40000&&last-origin<50000)continue;
          d.at.push(last);d.callback.push(6);d.outside.push(14);d.entryLag.push(1);
        }
        return d;
      };
      const timer=platform.setTimeout;
      platform.setTimeout=(fn,ms)=>{
        if(run===2&&active&&scenario==='stop')fake.find('停止').events.click();
        timer(fn,ms);
      };
      if(scenario==='export')platform.fetch=async()=>({ok:false,status:413});
      if(scenario==='split'){
        const BlobBase=platform.Blob;
        platform.Blob=class extends BlobBase {get size(){return 8*1024*1024+1;}};
      }
      Object.assign(hd,{
        v1MistEvidence:()=>({gate:true,off}),setV1MistOff:on=>{off=on;return {ok:true};},
        c1aEvidence:()=>({on:false}),c1bEvidence:()=>({on:false}),
        sceneryIsoEvidence:()=>({shadow:false,solid:false}),c2ComboEvidence:()=>({haze:false,front:false,protect:false}),
        resetMetrics(ms){origin=now();active=ms===180000;},
        summary(raw){
          const s=summary(false);
          s.dpr=2;s.css=[800,600];s.lastCounters.textureBudget=100663296;
          if(scenario==='loss'&&run===2&&active)s.losses=1;
          if(scenario==='backing'&&run===2&&active)s.worldBacking=[1200,900];
          if(raw){
            const n=active?(run===2?10000:scenario==='drift'&&run===3?8000:9000):120;
            const dt=active?180000/n:20;
            s.rows=Array.from({length:n},(_,i)=>({wallAt:origin+dt*(i+1),dt,backend:'HD-2D',calls:100,
              batches:32,textureBytes:82000000,textureBudget:100663296,updateMs:3,prepareMs:6,submitMs:3,
              uploadBytes:0,worldMs:9,shadowRefresh:i%2===0,glAttrs:s.lastCounters.glAttrs,culledSolids:0,
              c1aOn:false,c1bOn:false,c2On:false,mistLayers:off?0:3,v1MistOff:off}));
            if(active&&run===2&&scenario==='bucket')s.rows.splice(2000,1000);
          }
          return s;
        }
      });
    }});
    const btn=fake.find('S4 V1 三層世界霧面');
    assert.match(btn.textContent,/180s×3/);
    await btn.events.click();
    assert.equal(off,priorOff,scenario);
    assert.ok(!btn.disabled,scenario);
    fake.download.events.click();
    const r=fake.captured.hd.v1Mist;
    assert.ok(r.restored,scenario);
    assert.equal(r.restoredMistOff,priorOff);
    assert.equal(r.credible,['ok','split','export'].includes(scenario),scenario+' '+r.error);
    assert.equal(r.approved,false);
    if(scenario==='ok'){
      assert.equal(stops,3);
      assert.equal(fake.invalidations,3);
      assert.deepEqual(r.arms.map(a=>[a.id,a.reset.run,a.warmup.mistLayers,a.sustained.buckets.length]),
        [['A',1,3,18],['B',2,0,18],['A2',3,3,18]]);
      assert.ok(r.improved && r.arms[1].targetPass && !r.arms[0].targetPass);
      assert.equal(fake.uploads.length,1);
      assert.deepEqual(fake.uploads[0].body,r);
    }
    if(scenario==='split'){
      const index=fake.uploads.at(-1).body;
      assert.equal(index.credible,true);
      assert.equal(fake.uploads.length,7);
      for(const a of index.arms)assert.equal(a.parts.length,2);
      assert.deepEqual(fake.uploads.slice(2,4).flatMap(p=>p.body.frames),r.arms[1].raw.frames);
      assert.deepEqual(fake.uploads.slice(2,4).flatMap(p=>p.body.timing),r.arms[1].raw.timing);
    }
    if(scenario==='drift')assert.equal(r.error,'drift');
    if(scenario==='stop')assert.equal(run,2);
    if(scenario==='export')assert.equal(r.arms[2].raw.frames.length,9000);
  }
});

test('S4 V1+C1a first mount, three windows, missing evidence and mid-run stop', async () => {
  assert.ok(!mountIsoPanelFake().find('V1+C1a'));
  for (const scenario of ['ok','missing','budget','restore','stop']) {
    const priorOff=scenario!=='missing';
    let mistOff=priorOff, c1a=false, polls=0, fake;
    fake=mountIsoPanelFake({search:'?dev=1&hd2d=s4br&perf=1',setup(platform,api,now){
      platform.DEV_MODE={isBambooLanHd:()=>true,sessionKey:()=>'yokai-hd2d-s4br-bamboo-maze-lan-v1'};
      platform.localStorage={getItem:()=>null};
      const report=api.report;
      api.report=()=>{const r=report(); r.state.stage='bamboo-maze'; return r;};
      Object.assign(platform.HD2D_V04R,{
        v1MistEvidence:()=>({gate:true,off:mistOff}),setV1MistOff:on=>{mistOff=on;},
        c1aEvidence:()=>scenario==='restore'?null:{gate:true,on:c1a},setC1aSkip:on=>{c1a=on;},
        pollRows(){
          if (c1a && ++polls===10 && scenario==='stop') fake.find('停止').events.click();
          const rows=[-125,0].map(offset=>({wallAt:now()+offset,dt:25,
            textureBytes:90000000,textureBudget:100663296,shadowRefresh:false,
            c1aOn:c1a,c1bOn:false,c2On:false,v1MistOff:mistOff,mistLayers:mistOff?0:3,
            offscreenBatchBreaks:c1a?0:4}));
          if (c1a && polls===10 && scenario==='missing') delete rows[0].offscreenBatchBreaks;
          if (c1a && polls===10 && scenario==='budget') delete rows[0].textureBudget;
          return {rows,cursor:{epoch:1,nextIndex:now()},dropped:0,reset:false};
        }
      });
    }});
    const button=fake.find('S4 V1+C1a 合併 A/B/A');
    assert.equal(button?.type,'button');
    button.events.click();
    await new Promise(resolve=>setImmediate(resolve));
    const result=fake.uploads[0]?.body.hd?.v1c1a;
    assert.equal(result?.revision,'m6v1c1a-v1');
    assert.equal(result.credible,scenario==='ok');
    assert.equal(mistOff,priorOff);
    assert.equal(result.restoredMistOn,!priorOff);
    assert.equal(c1a,false);
    assert.equal(button.disabled,false);
    if (scenario==='stop') {
      assert.equal(result.error,'aborted');
      assert.equal(polls,10);
    } else {
      assert.deepEqual(result.windows.slice(1).map(w=>w.mistLayersMean),[3,0,3]);
      assert.equal(result.correctness[2].ok,scenario==='ok'||scenario==='restore');
    }
  }
});

test('S4 dirty rect only on exact perf entry, requires both uploads and restores A', async () => {
  const caption='竹斬／竹筍局部上傳';
  assert.ok(!mountIsoPanelFake().find(caption));
  const mount=(extra='',fault='')=>mountIsoPanelFake({search:'?dev=1&hd2d=s4br&perf=1'+extra,setup(platform,api){
    platform.DEV_MODE={isBambooLanHd:()=>true,sessionKey:()=>'yokai-hd2d-s4br-bamboo-maze-lan-v1'};
    const report=api.report, summary=platform.HD2D_V04R.summary;
    api.report=()=>{const r=report();r.state.stage='bamboo-maze';return r;};
    platform.HD2D_V04R.summary=raw=>{
      const hd=summary(raw);
      if (raw && hd.rows[0]?.isoCase==='bamboosub') for (const row of hd.rows) {
        row.bambooSub={bambooCut:1,bambooShoots:fault==='missing'?0:1,saved:200,errors:fault==='gl'?1:0,
          paintMs:0,submitMs:0,checkMs:0};
      }
      return hd;
    };
  }});
  assert.ok(!mount('&bossMechanics=1').find(caption));
  for (const fault of ['','missing','gl']) {
    const fake=mount('',fault);
    fake.find(caption).events.click();
    await new Promise(resolve=>setImmediate(resolve));
    fake.download.events.click();
    const suite=fake.captured.isoTest;
    assert.equal(suite.revision,'m6s4dirty-r1');
    assert.deepEqual(suite.runs.map(r=>r.id),['baseline','bamboosub','baseline-final']);
    assert.equal(suite.complete,!fault);
    assert.equal(suite.comparison.performanceCredible,!fault);
    assert.equal(suite.runs[1].invalidReasons.includes('bamboo-sub-unverified'),!!fault);
    assert.equal(suite.runs[1].bambooSub.saved,suite.runs[1].samples*200);
    assert.equal(suite.restored.config.isoCase,'');
    assert.equal(suite.runs[2].bambooSub,undefined);
  }
});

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
  assert.equal(manual.find('效能實驗').textContent,'效能實驗');
  assert.equal(manual.kids.some(node=>/M5-62 GPU 因果/.test(node.textContent||'')),false);
  assert.match(manual.m562.textContent,/M5-62 GPU 因果（MSAA=0）/);
  assert.equal(manual.run,0);
  assert.equal(manual.panel.open,false);

  const msaa1=mountIsoPanelFake({search:'?v06Export=1&perf=1&msaa=1'});
  assert.match(msaa1.find('效能實驗').textContent,/MSAA=1/);
  assert.match(msaa1.m562.textContent,/M5-62 GPU 因果（MSAA=1）/);

  const fake=mountIsoPanelFake({search:'?v06Export=1&perf=1&msaa=0&autorun=m562'});
  assert.equal(fake.find('效能實驗').textContent,'效能實驗');
  assert.equal(fake.panel.open,true,'autorun=m562 opens panel so status is visible');
  for (let i=0;i<30 && fake.uploads.length===0;i++) await new Promise(r=>setImmediate(r));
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

test('S4-PERF-02 short A/B/A ranks overdraw/shader/foreground/logic against a bracketed baseline', async () => {
  const fake=mountIsoPanelFake({search:'?v06Export=1&perf=1'});
  const button=fake.panel.retiredButtons.m6s4;
  assert.ok(button,'S4 short A/B/A runner remains callable after the expired button left the visible panel');
  assert.match(button.textContent,/overdraw→shader→foreground→logic/);
  assert.equal(fake.run,0);
  await button.events.click();
  assert.equal(fake.run,6);
  fake.download.events.click();
  const iso=fake.captured.isoTest;
  assert.equal(iso.revision,'m6s4p2-v1');
  assert.equal(iso.durationMs,45000);
  assert.deepEqual([...iso.sequence],['baseline','overdraw','shader','foreground','logic','baseline-final']);
  assert.deepEqual(iso.runs.map(row=>row.id),iso.sequence);
  assert.ok(iso.runs.every(row=>row.valid));
  assert.equal(iso.complete,true);
  assert.equal(iso.glAttrs.playerHalfRes,true,'effective player texture scale is exported');
  assert.equal(iso.restored.config.playerTexture,'auto','post-run config restored and recorded');
  assert.equal(iso.restored.config.terrainCache,'original');
  assert.equal(iso.comparison.driftThresholdPct,5);
  assert.equal(fake.uploads.length,1);
  assert.match(fake.uploads[0].url,/m6s4p2-v1-iso/);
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
  assert.equal(cmp.find('效能實驗').textContent, '效能實驗');
  const [msaaToggle] = cmp.msaaBar.children;
  msaaToggle.events.click();
  assert.deepEqual(cmp.msaaSwitches, [true]);
  assert.match(cmp.find('效能實驗').textContent, /MSAA=1/);
  msaaToggle.events.click();
  assert.deepEqual(cmp.msaaSwitches, [true, false]);
  assert.equal(cmp.find('效能實驗').textContent, '效能實驗');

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
  const nodes = walkPanel(doc.body.children[0]);
  const retired = retiredOf(doc.body.children[0]);
  const select = retired.find(n => n.children?.some?.(c => String(c.textContent||'').startsWith('H 實玩')))
    || nodes.find(n => n.children?.some?.(c => String(c.textContent||'').startsWith('H 實玩')));
  const label = retired.find(n => n.children?.some?.(c => c && c.type === 'checkbox'))
    || nodes.find(n => n.children?.some?.(c => c && c.type === 'checkbox'));
  const download = nodes.find(n => n.textContent === '下載診斷 JSON');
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
    const kids=walkPanel(doc.body.children[0]);
    const find=text=>kids.find(n=>String(n.textContent).includes(text));
    return {kids,panel:doc.body.children[0],m566:doc.body.children[0].retiredButtons?.m566Quick,m563:find('M5-63 一鍵 10 分鐘'),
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

test('M6-NIGHT-GPU-P0 drift gate uses the unrounded value; complete is separate from performanceCredible', () => {
  const pair = (baseline, final) => compareIsoRuns([
    {id: 'baseline', valid: true, avgFps: baseline},
    {id: 'baseline-final', valid: true, avgFps: final}]);
  const exactPlus = pair(100, 105);
  assert.equal(exactPlus.within5PctDrift, true);
  assert.equal(exactPlus.performanceCredible, true);
  assert.equal(exactPlus.complete, true);
  const overPlus = pair(100, 105.001);
  assert.equal(overPlus.within5PctDrift, false, '+5.001% must fail even though it rounds to 5.00');
  assert.equal(overPlus.performanceCredible, false);
  assert.equal(overPlus.complete, true, 'process completed, but not comparable performance');
  assert.ok(overPlus.notes.includes('baseline-drift'));
  assert.ok(overPlus.baselineDriftPctRaw > 5);
  const overMinus = pair(100, 94.999);
  assert.equal(overMinus.within5PctDrift, false);
  assert.equal(overMinus.performanceCredible, false);
  // The real S4-PERF-02 report: 38.6 -> 42.41 = 9.87% drift.
  const s4 = pair(38.6, 42.41);
  assert.equal(s4.baselineDriftPct, 9.87);
  assert.equal(s4.within5PctDrift, false);
  assert.equal(s4.complete, true);
  assert.equal(s4.performanceCredible, false);
  // Sprite mode mismatch keeps valid false and is never credible.
  const mixed = compareIsoRuns([
    {id: 'baseline', valid: true, avgFps: 40, requestedSpriteOpt: 'original', effectiveSpriteOpt: 'original'},
    {id: 'baseline-final', valid: true, avgFps: 40, requestedSpriteOpt: 'optimized', effectiveSpriteOpt: 'optimized'}]);
  assert.equal(mixed.valid, false);
  assert.equal(mixed.performanceCredible, false);
});

test('M6-S4-CULL-OFF cull trio pairs baseline/baseline-final, never the cull-on middle', () => {
  const trio = (a1, b, a2) => compareIsoRuns([
    {id: 'baseline', valid: true, avgFps: a1},
    {id: 'cull-on', valid: true, avgFps: b},
    {id: 'baseline-final', valid: true, avgFps: a2}],
    ['baseline', 'cull-on', 'baseline-final']);
  // Exact counter-example: A1 40 / B 50 / A2 40 -> drift 0, B +25% vs A1.
  const flat = trio(40, 50, 40);
  assert.equal(flat.baselineId, 'baseline');
  assert.equal(flat.finalId, 'baseline-final');
  assert.equal(flat.baseline.avgFps, 40, 'A1 must be the baseline, never the cull-on middle segment');
  assert.equal(flat.baselineDriftPct, 0);
  assert.equal(flat.within5PctDrift, true);
  assert.equal(flat.complete, true);
  assert.equal(flat.performanceCredible, true);
  const bRow = flat.cases.find(row => row.id === 'cull-on');
  assert.equal(bRow.deltaFpsVsBaseline, 10);
  assert.equal(bRow.deltaPctVsBaseline, 25, 'B is the treatment: +25% vs the effective A1 baseline');
  // Raw gate: A2 42.001 vs A1 40 = 5.0025% must fail the unrounded 5% gate.
  const over = trio(40, 50, 42.001);
  assert.equal(over.baselineDriftPct, 5);
  assert.ok(over.baselineDriftPctRaw > 5);
  assert.equal(over.within5PctDrift, false);
  assert.equal(over.performanceCredible, false);
  assert.ok(over.notes.includes('baseline-drift'));
  // Real desktop report recompute: A 59.93 / B 60 / A2 60 -> ~0.1168% drift.
  const real = trio(59.93, 60, 60);
  assert.ok(real.baselineDriftPctRaw > 0.116 && real.baselineDriftPctRaw < 0.118);
  assert.equal(real.baselineDriftPct, 0.12);
  assert.equal(real.within5PctDrift, true);
  assert.equal(real.performanceCredible, true);
});

test('M6-S4-CULL-OFF missing/invalid A or B never reads as causal evidence', () => {
  const seq = ['baseline', 'cull-on', 'baseline-final'];
  // A1 invalid: the cull-on middle segment must NOT be grabbed as baseline.
  const noA1 = compareIsoRuns([
    {id: 'baseline', valid: false, avgFps: 40},
    {id: 'cull-on', valid: true, avgFps: 50},
    {id: 'baseline-final', valid: true, avgFps: 40}], seq);
  assert.equal(noA1.baselineId, null, 'A1 missing -> no baseline pair, never B');
  assert.equal(noA1.baseline, null);
  assert.ok(noA1.notes.includes('missing-baseline-pair'));
  assert.equal(noA1.complete, false);
  assert.equal(noA1.performanceCredible, false);
  // B invalid: pair drift may pass, but the trio is not causal evidence.
  const badB = compareIsoRuns([
    {id: 'baseline', valid: true, avgFps: 40},
    {id: 'cull-on', valid: false, avgFps: 50},
    {id: 'baseline-final', valid: true, avgFps: 40}], seq);
  assert.equal(badB.complete, false);
  assert.equal(badB.performanceCredible, false);
  // Legacy no-sequence callers keep the M5 baseline/baseline-final semantics.
  const legacy = compareIsoRuns([
    {id: 'baseline', valid: true, avgFps: 40},
    {id: 'baseline-final', valid: true, avgFps: 40}]);
  assert.equal(legacy.baselineId, 'baseline');
  assert.equal(legacy.finalId, 'baseline-final');
  assert.equal(legacy.within5PctDrift, true);
  // Texcache trio with sequence still pairs texcache-off/texcache-off-final.
  const tex = compareIsoRuns([
    {id: 'texcache-off', valid: true, avgFps: 40},
    {id: 'texcache-on', valid: true, avgFps: 44},
    {id: 'texcache-off-final', valid: true, avgFps: 40}],
    ['texcache-off', 'texcache-on', 'texcache-off-final']);
  assert.equal(tex.baselineId, 'texcache-off');
  assert.equal(tex.finalId, 'texcache-off-final');
  assert.equal(tex.baselineDriftPct, 0);
  assert.equal(tex.cases.find(row => row.id === 'texcache-on').deltaPctVsBaseline, 10);
});

test('M6-S4-CULL-COUNTERBALANCE B/A/B anchors on ON endpoints, reports sequence order and state contrast', () => {
  const seq = ['cull-on', 'baseline', 'cull-on-final'];
  const buckets = vals => ({sustained:{buckets: vals.map((fpsMean,index)=>({index,fpsMean}))}});
  const bab = (on1, off, on2) => compareIsoRuns([
    {id:'cull-on', valid:true, avgFps:on1, backend:'HD-2D', textureBudget:100663296, reuploadBytesDelta:0,
     culledSolidsMean:35.2, culledSolidsFrames:1900, glAttrs:{msaaOff:true,antialias:false,samples:0}, ...buckets([on1,on1,on1,on1,on1])},
    {id:'baseline', valid:true, avgFps:off, backend:'HD-2D', textureBudget:100663296, reuploadBytesDelta:0,
     culledSolidsMean:0, culledSolidsFrames:0, glAttrs:{msaaOff:true}, ...buckets([off,off,off,off,off])},
    {id:'cull-on-final', valid:true, avgFps:on2, backend:'HD-2D', textureBudget:100663296, reuploadBytesDelta:0,
     culledSolidsMean:35.1, culledSolidsFrames:1900, glAttrs:{msaaOff:true}, ...buckets([40,42,44,46,48])}], seq);
  const flat = bab(40, 50, 40);
  assert.equal(flat.baselineId, 'cull-on', 'anchor follows the first segment actual ON state');
  assert.equal(flat.finalId, 'cull-on-final');
  assert.equal(flat.baseline.avgFps, 40);
  assert.equal(flat.baselineDriftPct, 0, 'ON endpoint drift, never the OFF midpoint');
  assert.equal(flat.within5PctDrift, true);
  assert.equal(flat.complete, true);
  assert.equal(flat.performanceCredible, true);
  assert.deepEqual(flat.cases.map(row=>row.id), seq, 'cases follow executed sequence order');
  assert.deepEqual(flat.cases.map(row=>row.state), ['on','off','on']);
  assert.equal(flat.cases[0].backend, 'HD-2D');
  assert.equal(flat.cases[0].msaaOff, true);
  assert.equal(flat.cases[0].textureBudget, 100663296);
  assert.equal(flat.cases[0].reuploadBytesDelta, 0);
  assert.equal(flat.cases[0].culledSolidsMean, 35.2);
  assert.equal(flat.cases[2].fps0to20, 41);
  assert.equal(flat.cases[2].fps20to45, 46);
  assert.equal(flat.cullStateGroups.on.meanAvgFps, 40);
  assert.equal(flat.cullStateGroups.off.meanAvgFps, 50);
  assert.deepEqual(flat.cullStateGroups.on.ids, ['cull-on','cull-on-final']);
  assert.equal(flat.cullContrast.onMinusOffFps, -10);
  assert.equal(flat.cullContrast.onMinusOffPctVsOff, -20);
  // ON endpoints 40 -> 42.001 = +5.0025% must fail the unrounded gate even
  // though the OFF midpoint (99) is unrelated to the anchor drift.
  const over = bab(40, 99, 42.001);
  assert.ok(over.baselineDriftPctRaw > 5);
  assert.equal(over.within5PctDrift, false);
  assert.equal(over.performanceCredible, false);
  assert.ok(over.notes.includes('baseline-drift'));
  // Missing ON endpoint: never credible, never grab the OFF midpoint as pair.
  const noEnd = compareIsoRuns([
    {id:'cull-on', valid:true, avgFps:40},
    {id:'baseline', valid:true, avgFps:50},
    {id:'cull-on-final', valid:false, avgFps:40}], seq);
  assert.equal(noEnd.baselineId, 'cull-on');
  assert.equal(noEnd.finalId, null);
  assert.equal(noEnd.complete, false);
  assert.equal(noEnd.performanceCredible, false);
  assert.ok(noEnd.notes.includes('missing-baseline-pair'));
  // A/B/A regression: same contrast field, OFF endpoints stay the anchor.
  const aba = compareIsoRuns([
    {id:'baseline', valid:true, avgFps:40},
    {id:'cull-on', valid:true, avgFps:50},
    {id:'baseline-final', valid:true, avgFps:40}],
    ['baseline','cull-on','baseline-final']);
  assert.equal(aba.baselineId, 'baseline');
  assert.deepEqual(aba.cases.map(row=>row.id), ['baseline','cull-on','baseline-final']);
  assert.equal(aba.cullContrast.onMinusOffPctVsOff, 25);
  // Legacy no-sequence callers: no cull contrast, legacy order untouched.
  const legacy = compareIsoRuns([
    {id:'baseline', valid:true, avgFps:40},
    {id:'baseline-final', valid:true, avgFps:40}]);
  assert.equal(legacy.cullContrast, null);
  assert.deepEqual(legacy.cases.map(row=>row.id), ['baseline','baseline-final']);
});

test('M6-NIGHT-GPU-P0 culledSolids is a per-row mean, never the last frame', () => {
  const frame = {fps: 50, updateMs: {p50: 1, p95: 2, p99: 3}, worldMs: {p50: 2, p95: 3, p99: 4},
    uiMs: {p50: .5, p95: 1, p99: 1}, callbackMs: {p50: 4, p95: 5, p99: 6}, outsideCallbackMs: {p50: 16, p95: 17, p99: 18}};
  const hd = {backend: 'HD-2D', backing: [1600, 1200], worldBacking: [1600, 1200],
    lastCounters: {textureBudget: 1024, culledSolids: 999}, gpu: {gpu: [1], gpuTimerSupported: true, disjoint: 0}};
  const baseline = {texture: {reuploadBytesDelta: 0}};
  // First half culls 10/frame, second half culls nothing; last frame is 0.
  const rows = Array.from({length: 9000}, (_, i) => ({
    wallAt: (i + 1) * 20, dt: 20, backend: 'HD-2D', isoCase: 'baseline', calls: 5, instances: 100,
    textureBytes: 999, publishMs: 2, prepareMs: 1, submitMs: .5, spriteCoverage: 2, mistLayers: 3,
    shadowRefresh: true, shadowWouldRefresh: true, spritesDrawn: true, sortSkipped: false,
    bufferFrozen: false, rasterFrozen: false, rasterBytes: 1000, bufferBytes: 1000,
    culledSolids: i < 4500 ? 10 : 0}));
  const run = isoMetrics('baseline', hd, rows, 0, frame, baseline, [1600, 1200], 180000,
    {requestedSpriteOpt: 'optimized', spriteCropEligibleDelta: 10, spriteCropExtendedDelta: 10});
  assert.equal(run.culledSolidsMean, 5, 'mean over measured rows, not lastCounters 999 or last row 0');
  assert.equal(run.culledSolidsFrames, 4500);
  const phase = summarizeStressPhase({id: 'sustained-baseline', hdRows: rows.slice(0, 100),
    hdBackend: 'HD-2D', load: {enemies: 81, boss: true}, collectFrames: 1});
  assert.equal(phase.backend, 'HD-2D');
  assert.equal(phase.culledSolidsMean, 10);
});

test('M6-CROSS-STAGE-GATE-ATTRIBUTION stage2: hazardAttribution is a default-off panel toggle and the game observation is config-gated', () => {
  const perf = fs.readFileSync('js/port-performance.js', 'utf8');
  // DEV opt-in via the perf panel comparisons (no URL param, no gate change);
  // default (initial) value is off.
  assert.match(perf, /hazardAttribution: \["port-hazard 歸因","off","on"\]/);
  const game = fs.readFileSync('js/game.js', 'utf8');
  // The observation runs only when the panel toggle is on; when off the
  // formal path touches nothing beyond this single config read.
  const worldSrc = fs.readFileSync('js/hd2d/world.mjs', 'utf8');
  const runtimeSrc = fs.readFileSync('js/hd2d/runtime.mjs', 'utf8');
  // 驗收修正: instance-scoped lifecycle — the maps/ledger live inside
  // createWorld (die with the world, no cross-world/toggle retention), stop
  // counting when tags stop flowing, dispose clears; per-reason
  // matched/unmatched reconcile with uploadReasons; unknown painters are
  // pulse-dependent by default.
  assert.match(worldSrc, /const hazardTags = new Map\(\); \/\/ canvas ->/);
  assert.doesNotMatch(worldSrc, /export function registerHazardTag/);
  assert.match(worldSrc, /if \(hazardTags\.size && frame - hazardTagFrame > 60\) \{ hazardTags\.clear\(\); hazardAttrActive = false; \}/);
  assert.match(worldSrc, /if \(!hazardAttrActive\) return; \/\/ toggle off \/ idle: 停計/);
  assert.match(worldSrc, /if \(!hazardAttrActive\) \{ hazardAttrActive = true; resetHazardLedger\(\); \}/);
  assert.match(worldSrc, /hazardTags\.clear\(\); hazardLedger\.byHitSet\.clear\(\); hazardAttrActive = false; \/\/ 無留存/);
  assert.match(worldSrc, /const bucket = tag \? hazardLedger\.matched : hazardLedger\.unmatched;/);
  assert.match(worldSrc, /matched: \{ updates: 0, updateBytes: 0, cold: 0, coldBytes: 0, resize: 0, resizeBytes: 0, reupload: 0, reuploadBytes: 0 \}/);
  assert.match(game, /attrTag\.pulseDep = tileHit\.some/);
  assert.match(runtimeSrc, /world\?\.registerHazardTag\?\.\(sheet\.canvas, \{ tag: attrTag, sheetRevision: sheet\.revision \}\)/);
  assert.doesNotMatch(runtimeSrc, /import \{ createWorld, registerHazardTag \}/);
  assert.match(game, /const hazardAttributionOn = portPerf\?\.config\?\.hazardAttribution === 'on';/);
  // 驗收修正: the OFF path keeps the original early-stop batch.some (zero
  // allocation); the per-tile filter runs only under the DEV opt-in.
  assert.match(game, /else if \(!batch\.some\(p=>hitsTile\(p,x,y,tw,th\)\)\) continue;/);
  assert.doesNotMatch(game, /const tileHit=batch\.filter/);
  // Rect/row/signature figures are estimates: rect position changes are not
  // GPU resize causes; actual upload causes live in uploadReasons.
  assert.match(worldSrc, /estimated: true, \/\/ rect\/row\/signature 推估/);
  assert.match(worldSrc, /rectChangedEstimated\+\+/);
  assert.match(worldSrc, /estimatedWastedBytes/);
  // Conservative pulse dependence: unknown → 可能pulse; only verified
  // no-elapsed branches (tide non-telegraph, ink-ready telegraph) estimate.
  assert.match(game, /attrTag\.pulseDep = tileHit\.some\(\(\{h\}\)=>h\.phase==='telegraph'/);
  assert.match(game, /\? !inkReady\(h\.kind\) : h\.kind!=='tide'\);/);
  // Bounded history: clearing only undercounts wasted bytes (conservative).
  // ROOT-CAUSE-HIGH wiring: the tag travels through local() → spatial.paint →
  // registerHazardTag (actual canvas+revision) → world attributes the REAL
  // bytes at the existing upload point; uploadReasons stays untouched.
  const world = worldSrc;
  const runtime = runtimeSrc;
  assert.match(world, /if \(hazardTags\.size > 64\) hazardTags\.clear\(\); \/\/ bounded; clearing only produces unmatched rows \(conservative\)/);
  assert.match(world, /function registerHazardTag\(canvas, entry\) \{/);
  assert.match(world, /if \(kind === 'port-hazard'\) attributeHazardUpload\(image, revision, reason, bytes\);/);
  assert.match(world, /const tag = entry && entry\.sheetRevision === revision \? entry : null;/);
  assert.match(world, /hazardAttributionTelemetry\(\)/);
  assert.match(runtime, /world\?\.registerHazardTag\?\.\(sheet\.canvas, \{ tag: attrTag, sheetRevision: sheet\.revision \}\)/);
  assert.match(runtime, /if \(name==='port-hazard' && attrTag && contentRevision!==null\)\r?\n\s*world\?\.registerHazardTag\?\.\(sheet\.canvas, \{ tag: attrTag, sheetRevision: sheet\.revision \}\);/);
  assert.match(runtime, /hazardAttribution: world\?\.hazardAttributionTelemetry\?\.\(\) \?\? null/);
  assert.match(game, /,'combined',null,revision,null,attrTag\);/);
  assert.match(game, /let attrTag = null; \/\/ per-tile tag, bound to the actual canvas\+revision by runtime\.mjs/);
});

test('M6-FILL-RASTER 三段交付: S4 s4br three-segment button has its own revision/label and MSAA fail-closed, six-segment untouched', () => {
  const source = fs.readFileSync('js/port-performance.js', 'utf8');
  // The precise DEV three-segment sequence constant and button handler.
  assert.match(source, /const S4_THREE_SEQUENCE = Object\.freeze\(\["baseline","overdraw","baseline-final"\]\);/);
  // Handler guard order: s4br lane → bamboo-maze stage → MSAA off → start.
  assert.match(source, /m6s4three\.addEventListener\("click",\(\)=>\{/);
  assert.match(source, /if \(!bambooLanPerf\) \{ stressStatus\.textContent="S4 三段：僅限 \?dev=1&hd2d=s4br&perf=1（8857 嚴格 DEV 入口）"; return; \}/);
  assert.match(source, /if \(currentState\?\.stage !== "bamboo-maze"\) \{ stressStatus\.textContent="S4 三段：請先進入第四關（bamboo-maze）"; return; \}/);
  assert.match(source, /if \(currentMsaaOn\) \{ stressStatus\.textContent="S4 三段：MSAA 必須為關（0x 預設）才能輸出可比較 HD 成績"; return; \}/);
  assert.match(source, /startIso\(\[\.\.\.S4_THREE_SEQUENCE\],m6s4three,"fresh",45000\);/);
  // Independent revision/label detection.
  assert.match(source, /const isS4Three = sequence\.length===S4_THREE_SEQUENCE\.length &&/);
  assert.match(source, /: isS4Three \? "m6s4p3-v1"/);
  assert.match(source, /: isS4Three \? "S4-PERF-03"/);
  // 驗收修正: the button is only appended on the strict s4br DEV lane and
  // the handler refuses non-s4br lanes and non-bamboo stages (fail closed);
  // the existing startIso HD-2D gate re-checks behind this.
  assert.match(source, /panel\.retiredButtons = \{ m562, m6s4, m6s4three/);
  assert.match(source, /isoFull, isoResume, isoGroups, isoRun/);
  assert.match(source, /quick, full, groups, run, select, label, controls/);
  assert.doesNotMatch(source, /panelBody\.append\([^)]*m6s4three/);
  assert.match(source, /if \(!bambooLanPerf\) \{ stressStatus\.textContent="S4 三段：僅限 \?dev=1&hd2d=s4br&perf=1（8857 嚴格 DEV 入口）"; return; \}/);
  assert.match(source, /if \(currentState\?\.stage !== "bamboo-maze"\) \{ stressStatus\.textContent="S4 三段：請先進入第四關（bamboo-maze）"; return; \}/);
  // The existing six-segment suite and its revision stay untouched.
  assert.match(source, /const S4_SHORT_SEQUENCE = Object\.freeze\(\["baseline","overdraw","shader","foreground","logic","baseline-final"\]\);/);
  assert.match(source, /: isS4Short \? "m6s4p2-v1"/);
  assert.match(source, /m6s4\.addEventListener\("click",\(\)=>startIso\(\[\.\.\.S4_SHORT_SEQUENCE\],m6s4,"fresh",S4_SHORT_MS\)\);/);
});

test('M6-NIGHT-GPU-P0 gates distinguish restart/iso lanes from general stress and state backend explicitly', () => {
  const source = fs.readFileSync('js/port-performance.js', 'utf8');
  // M6-CROSS-STAGE-GATE-ATTRIBUTION: the general stress also admits the
  // per-stage DEV HD lab entries (v08=8858, v09=8861, v10=8862, v11=8863,
  // v12=8864) for their OWN stage only — hd2dLabVersion fails closed on
  // port/param mismatches; perfStageAllowed (restart/iso/renderCase lanes)
  // stays S1 + the strict bamboo LAN lane.
  assert.match(source, /const devLabStageFor = \(\) => \(\{\r?\n\s*v08: "sakura-pass", v09: "hyakki-kyoto", v10: "snow-temple", v11: "spirit-ferry", v12: "yomi",\r?\n\s*\}\)\[platform\.DEV_MODE\?\.hd2dLabVersion\?\.\(platform\.location\)\] \|\| null;/);
  assert.match(source, /const generalStressStageAllowed = stage => perfStageAllowed\(stage\) \|\| stage === "rain-port" \|\|\r?\n\s*\(\(\) => \{ const labStage = devLabStageFor\(\); return labStage !== null && stage === labStage; \}\)\(\);/);
  assert.match(source, /const stageAllowed = \(renderCase \|\| isoCase\) \? perfStageAllowed : generalStressStageAllowed;/);
  assert.match(source, /if \(warmupBackendBad\) reasons\.push\("backend-not-hd2d"\)/);
  assert.match(source, /warmupBackendBad = startSummary\?\.backend !== "HD-2D"/);
  assert.match(source, /entry:bambooLanPerf \? "s4br-lan-8857"/);
  const runtime = fs.readFileSync('js/hd2d/runtime.mjs', 'utf8');
  assert.match(runtime, /culledSolids:lastCounters\?\.culledSolids/);
});

test('M6-S4-SAMPLING-FIX m6scen drives the real pollRows cursor contract: cursor identity, per-frame uniqueness, window coverage, unrounded drift, honest shadow fields', async () => {
  // Fake clock + timer queue: the runner schedules 250ms polls over 15s
  // windows and stamps nothing itself, so rows must be stamped in fake time.
  const realNow = performance.now.bind(performance);
  let fakeNow = 0;
  performance.now = () => fakeNow;
  const timers = [];
  try {
    // pollRows mock faithful to runtime.mjs pollRows: cursor {epoch,nextIndex},
    // rowBase splice, reset (epoch change) and dropped accounting, empty reads.
    const epoch = { value: 1 };
    const buf = { rows: [], rowBase: 0 };
    const returned = [], received = [];
    let isoCalls = 0;             // setSceneryIso calls (1 warmup … 8 restore)
    let currentIso = { shadow: false, solid: false };
    let epochBumped = false;
    const reportCalls = { n: 0 };
    const makeRow = offset => ({ wallAt: performance.now() + offset,
      // isoCalls: 1 warmup, 2 baseline (dt 200 → fps exactly 5),
      // 5 baseline-2 (dt 190.5 → fps 5.2493…, raw drift 4.9868…%),
      // isolation windows run faster.
      dt: isoCalls === 5 ? 190.5 : (currentIso.shadow || currentIso.solid) ? 16 : 200,
      calls: 190, batches: 36, uploadBytes: 1000 });
    const pollRows = cursor => {
      received.push(cursor);
      if (isoCalls === 8 && !epochBumped && received.length % 9 === 0) { epoch.value = 2; epochBumped = true; } // force one reset
      if (received.length % 5 !== 0) { buf.rows.push(makeRow(8), makeRow(16)); } // every 5th poll: empty catch-up
      if (buf.rows.length > 600) { buf.rows.splice(0, 300); buf.rowBase += 300; }
      let start = 0, reset = false, dropped = 0;
      if (cursor && cursor.epoch === epoch.value && Number.isFinite(cursor.nextIndex)) {
        const rel = cursor.nextIndex - buf.rowBase;
        if (rel < 0) { start = 0; dropped = -rel; }
        else if (rel > buf.rows.length) { start = 0; reset = true; }
        else start = rel;
      } else if (cursor) { start = 0; reset = true; }
      const ret = { rows: start < buf.rows.length ? buf.rows.slice(start) : [], rowsLength: buf.rows.length,
        cursor: { epoch: epoch.value, nextIndex: buf.rowBase + buf.rows.length }, reset, dropped };
      returned.push(ret.cursor);
      return ret;
    };
    const node = () => ({
      children: [], events: {}, style: {}, setAttribute() {}, disabled: false,
      append(...children) { this.children.push(...children); },
      addEventListener(name, fn) { this.events[name] = fn; },
      click() {}, remove() {}
    });
    class CaptureBlob extends Blob { constructor(parts) { super(parts); CaptureBlob.last = parts.join(''); } }
    const configureCalls = [];
    const api = {
      resetSamples() {}, armDeliveryBarrier() {},
      restartOverrun() {},
      configure(options) { configureCalls.push({ ...options }); },
      report() {
        reportCalls.n++;
        return { config: {}, frame: { samples: 100, fps: 40 },
          state: { gameState: 'play', stage: 'bamboo-maze', enemies: 81,
            boss: [{ phase: reportCalls.n % 2 ? 'active' : 'telegraph' }] } };
      }
    };
    const summary = () => ({ backend: 'HD-2D', losses: 0,
      lastCounters: { glAttrs: { samples: 0, msaaOff: true, backing: [1762, 1177] } } });
    const hd = {
      summary, pollRows,
      setSceneryIso(iso) {
        currentIso = { shadow: iso?.shadow === true, solid: iso?.solid === true };
        isoCalls++;
        return { ok: true };
      },
      sceneryIsoEvidence: () => ({ gate: true, shadow: currentIso.shadow, solid: currentIso.solid,
        scenery: 148, casters: currentIso.shadow ? 0 : 148, visible: currentIso.solid ? 0 : 118,
        castersOff: currentIso.shadow ? 148 : 0, meshesHidden: currentIso.solid ? 118 : 0,
        scenerySeen: 118, forcedRefreshes: isoCalls, lastShadowRefreshFrame: 100 + isoCalls }),
      solidComposition: () => ({ kinds: { terrain: 9, scenery: 148, building: 5 },
        visible: { terrain: 9, scenery: currentIso.solid ? 0 : 118, building: 3 },
        casters: 151, total: 162 }),
    };
    const doc = { body: node(), createElement: node, hidden: false,
      addEventListener() {}, removeEventListener() {} };
    const platform = { Blob: CaptureBlob, URL, navigator: { userAgent: 'test-ipad' },
      innerWidth: 1194, innerHeight: 834, devicePixelRatio: 2, HD2D_V04R: hd,
      DEV_MODE: { isBambooLanHd: () => true },
      location: { search: '?dev=1&hd2d=s4br&perf=1', protocol: 'http:' },
      setTimeout: (cb, ms) => { timers.push({ cb, at: fakeNow + (ms || 0) }); return timers.length; } };
    mountPanel(doc, api, platform);
    const panelChildren = walkPanel(doc.body.children[0]);
    const m6scen = doc.body.children[0].retiredButtons.m6scen;
    assert.ok(m6scen, 'm6scen runner remains callable after the expired button left the visible panel');
    assert.equal(panelChildren.some(n => String(n.textContent || '').startsWith('S4 scenery 隔離（')), false);
    m6scen.events.click();
    // Drain the timer queue until the runner reports completion.
    for (let i = 0; i < 30000; i++) {
      const status = walkPanel(doc.body.children[0]).map(n => String(n.textContent || '')).find(t => t.includes('S4 scenery 隔離完成'));
      if (status) break;
      timers.sort((a, b) => a.at - b.at);
      const timer = timers.shift();
      if (!timer) break;
      fakeNow = Math.max(fakeNow, timer.at);
      timer.cb();
      await new Promise(resolve => setImmediate(resolve));
    }
    const status = walkPanel(doc.body.children[0]).map(n => String(n.textContent || '')).find(t => t.includes('S4 scenery 隔離完成'));
    assert.ok(status, 'runner completed');
    assert.match(status, /兩基準漂移 4\.99%・正確性全過/);
    // Cursor contract proof: every cursor the runner passed back (after the
    // initial null) IS the mock-returned cursor object — the pre-fix bug
    // stored the whole pollRows response and full-reread every poll.
    assert.equal(received[0], null);
    assert.ok(received.length > 10, 'multiple polls happened');
    // Contract: each window's first poll passes null (legal), and every other
    // poll passes back the EXACT cursor object the immediately preceding
    // pollRows call returned. The pre-fix bug stored the whole response, so
    // identity would fail here and rows would full-reread every poll.
    for (let k = 1; k < received.length; k++) {
      if (received[k] === null) continue; // window first
      assert.equal(received[k], returned[k - 1], `cursor identity at call #${k}`);
      assert.deepEqual(Object.keys(received[k]).sort(), ['epoch', 'nextIndex']);
    }
    // Full payload via the panel's own download path.
    const download = walkPanel(doc.body.children[0]).find(n => n.textContent === '下載診斷 JSON');
    download.events.click();
    const payload = JSON.parse(CaptureBlob.last);
    const iso = payload.hd.sceneryIsolation;
    assert.equal(iso.revision, 'm6scen-v3');
    assert.equal(iso.baselinesCredible, true);
    assert.ok(iso.correctness.every(c => c.ok), JSON.stringify(iso.correctness));
    // Unrounded drift: baseline all dt=200 → fps exactly 5; baseline-2 all
    // dt=190.5 → fps 5.249343829…; raw drift 4.986876…% must be stored
    // unrounded (the 2-decimal rounding would read 4.99).
    const b1 = iso.windows.find(w => w.label === 'baseline');
    const b2 = iso.windows.find(w => w.label === 'baseline-2');
    assert.equal(b1.fpsMeanRaw, 5);
    assert.ok(Math.abs(b2.fpsMeanRaw - 1000 / 190.5) < 1e-9);
    const expected = (1000 / 190.5 - 5) / 5 * 100;
    assert.ok(Math.abs(iso.baselineDriftRawPct - expected) < 1e-6, `${iso.baselineDriftRawPct} vs ${expected}`);
    assert.notEqual(iso.baselineDriftRawPct, Math.round(iso.baselineDriftRawPct * 100) / 100);
    // Warmup discards rows; sampled windows keep rows with provenance.
    const warmup = iso.windows.find(w => w.label === 'warmup');
    assert.equal(warmup.sampled, false);
    assert.equal(warmup.rows, undefined);
    // Coverage: ≤2 kept rows per poll (mock adds ≤2/poll) proves no
    // full-reread duplication — the pre-fix bug produced quadratic blowups
    // (13k–18k rows in a 15s window on the real machine).
    assert.ok(b1.sampling.rowsKept > 0 && b1.sampling.rowsKept <= 2 * b1.sampling.polls,
      `rowsKept ${b1.sampling.rowsKept} vs polls ${b1.sampling.polls}`);
    assert.ok(b1.sampling.emptyReads > 0, 'empty catch-up reads recorded');
    // Forced reset (epoch bump) during restore is recorded and duplicates are
    // not re-kept (lastSeenWallAt guard).
    const restore = iso.windows.find(w => w.label === 'restore');
    assert.ok(restore.sampling.resets >= 1, 'reset recorded');
    assert.ok(restore.sampled && restore.sampling.rowsKept > 0);
    // Boss phase distribution over the whole window (sampled every poll).
    assert.ok(b1.bossPhaseDist.active > 0 && b1.bossPhaseDist.telegraph > 0, JSON.stringify(b1.bossPhaseDist));
    // Shadow honesty: caster flags real, actual shadow-pass draws marked
    // unavailable (formal-path rows carry no shadowRefresh field).
    assert.equal(b1.sampling.shadow.casterFlagsOff, 0);
    assert.equal(b2.sampling.shadow.casterFlagsOff, 0);
    const shadowWin = iso.windows.find(w => w.label === 'no-scenery-shadow');
    assert.equal(shadowWin.sampling.shadow.casterFlagsOff, 148);
    assert.equal(shadowWin.sampling.shadow.actualShadowDrawCalls, null);
    assert.equal(shadowWin.sampling.shadow.perFrameShadowRefresh, null);
    assert.ok(shadowWin.sampling.shadow.unavailable);
    assert.equal(configureCalls.some(c => c.stressLoad === 'overrun' && c.skillSet === 'preset'), true, 'fixture recipe applied after restart');
  } finally {
    performance.now = realNow;
  }
});

test('S1-S3 main acceptance entries unify on 180s overrun button while S5-S8 keep legacy selector', async () => {
  const caption = '極限80怪+Boss（180秒）';
  const devMode = require('../js/dev-mode.js');
  for (const { url, stage, hasRestart } of [
    { url: 'http://192.168.50.107:8857/?v06Export=1&perf=1', stage: 'night-town', hasRestart: true },
    { url: 'http://192.168.50.107:8857/?v06Export=1&perf=1&stage=rain-port', stage: 'rain-port', hasRestart: true },
    { url: 'http://192.168.50.107:8858/?dev=1&hd2d=v08&sakuraLan=1&perf=1', stage: 'sakura-pass', hasRestart: false },
  ]) {
    const location = new URL(url), configs = [];
    const fake = mountIsoPanelFake({ search: location.search, setup(platform, api) {
      platform.location = location;
      platform.DEV_MODE = devMode;
      if (!hasRestart) delete api.restartOverrun;
      const report = api.report, configure = api.configure;
      api.configure = opts => { const cfg = configure(opts); configs.push({ ...cfg }); return cfg; };
      api.report = () => { const r = report(); Object.assign(r.state, { stage, gameState: 'play' }); if (r.config.skillSet === 'katana1') r.state.levels = { katana: 1 }; return r; };
    } });
    const panelBody = fake.panel.children[1];
    const directBtns = panelBody.children.filter(n => typeof n.textContent === 'string');
    assert.ok(directBtns.some(n => n.textContent === caption), `${stage} main button unified`);
    assert.equal(directBtns.some(n => n.textContent === '一鍵結界 A/B/A 測試'), false, `${stage} barrier A/B/A folded under advanced`);
    const adv = panelBody.children.find(n => n.className === 'yokai-perf-advanced');
    assert.ok(adv && adv.open === false, `${stage} has collapsed advanced section`);
    const btn = directBtns.find(n => n.textContent === caption);
    btn.events.click();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(fake.run, 0, `${stage} general stress must not restart`);
    assert.equal(configs[0].stressLoad, 'overrun', `${stage} runs overrun preset`);
    assert.equal(configs[0].skillSet, 'preset', `${stage} uses preset skills`);
    assert.equal(configs[0].gems, 512);
    assert.equal(configs[0].rank, 5);
    const result = fake.uploads[0].body.stressTest;
    assert.equal(result.stage, stage);
    assert.equal(result.preset, 'overrun');
    assert.equal(result.sustainedMs, 180000);
    assert.equal(result.sustained.buckets.length, 18);
    assert.equal(result.complete, true);
    assert.equal(result.valid, true);
    assert.match(fake.uploads[0].url, /stress-overrun-msaa0-optimized/);
  }
  // S5-S8 loopback lab contract stays untouched for tools/lab/hd2d-stress.cjs.
  for (const [port, ver, stage] of [['8861', 'v09', 'hyakki-kyoto'], ['8862', 'v10', 'snow-temple'], ['8863', 'v11', 'spirit-ferry'], ['8864', 'v12', 'yomi']]) {
    const location = new URL(`http://127.0.0.1:${port}/?dev=1&hd2d=${ver}&perf=1`);
    const fake = mountIsoPanelFake({ search: location.search, setup(platform, api) {
      platform.location = location;
      platform.DEV_MODE = devMode;
      delete api.restartOverrun;
      const report = api.report;
      api.report = () => { const r = report(); Object.assign(r.state, { stage, gameState: 'play' }); return r; };
    } });
    const panelBody = fake.panel.children[1];
    assert.ok(panelBody.children.some(n => n.textContent === '一鍵壓力測試'), `${stage} keeps legacy stress button`);
    assert.equal(panelBody.children.some(n => n.textContent === caption), false, `${stage} does not relabel legacy button`);
  }
});

test('Unified HD-2D LAN DEV entry (?dev=1&hd2d=lan&perf=1) gates cleanly, isolates saves, shares STAGE_RENDER_PROFILES and 180s overrun across S1-S8', async () => {
  const devMode = require('../js/dev-mode.js');
  const cardBridge = require('../js/card-delivery-bridge.js');
  const { shouldUseHD2D } = await import('../js/hd2d-entry.mjs');
  const { STAGE_RENDER_PROFILES, stageRenderProfile } = await import('../js/hd2d/contract.mjs');
  const nodes = Object.keys(STAGE_RENDER_PROFILES).map(id => ({ id, type: 'stage' }));
  assert.deepEqual(Object.keys(STAGE_RENDER_PROFILES), [
    'night-town', 'rain-port', 'sakura-pass', 'bamboo-maze',
    'hyakki-kyoto', 'snow-temple', 'spirit-ferry', 'yomi'
  ]);
  assert.equal(stageRenderProfile('rain-port').portLab, true);
  assert.equal(stageRenderProfile('sakura-pass').sakuraAir, true);
  assert.equal(stageRenderProfile('bamboo-maze').depth, 'bamboo-lite');
  assert.equal(stageRenderProfile('bamboo-maze').visualStyle, 'bamboo-r2');

  for (const raw of [
    'http://192.168.50.107:8857/?dev=1&hd2d=lan',
    'http://192.168.50.107:8857/?dev=1&hd2d=lan&perf=1',
    'http://127.0.0.1:8857/?dev=1&hd2d=lan&perf=1',
    'http://192.168.50.107:8857/index.html?dev=1&hd2d=lan&perf=1',
  ]) {
    const loc = new URL(raw);
    assert.equal(devMode.isHd2dLanDev(loc), true, raw);
    assert.equal(devMode.hd2dLabVersion(loc), 'lan', raw);
    assert.equal(devMode.isDevMode(loc), true, raw);
    assert.equal(devMode.isPublicHD2D(loc), false, raw);
    assert.equal(shouldUseHD2D(loc, devMode), true, raw);
    assert.equal(devMode.usesStandardRules(loc), true, raw);
    assert.equal(devMode.usesStandardSkillPool(loc), true, raw);
    assert.equal(devMode.sessionKey(loc), 'yokai-hd2d-lan-dev-v1', raw);
    assert.notEqual(devMode.sessionKey(loc), devMode.OFFICIAL_KEY, raw);
    assert.equal(devMode.requestedStage(loc, nodes), null, 'stays on home screen + dev-stage-picker');
    for (const fn of ['tideCrabMotion', 'shipwreckPrincessMotion', 'sakuraGuardianMotion',
        'sakuraPrincessMotion', 'sakuraTenguMotion', 'bambooBoarMotion', 'inkBambooWitchMotion',
        'kyotoCrossroadsMotion', 'snowBearMotion', 'ferryLionMotion', 'yomiLanternMotion', 'yomiFinalLordMotion']) {
      assert.equal(devMode[fn](loc), true, `${fn} admitted on unified LAN DEV`);
    }
    const prevDev = globalThis.DEV_MODE;
    globalThis.DEV_MODE = devMode;
    try { assert.equal(cardBridge.cardKey(loc), 'yokai-delivery-dev-cards-v1:hd2d-lan'); }
    finally { globalThis.DEV_MODE = prevDev; }
  }
  for (const bad of [
    'https://192.168.50.107:8857/?dev=1&hd2d=lan&perf=1',
    'http://192.168.50.107:8858/?dev=1&hd2d=lan&perf=1',
    'http://8.8.8.8:8857/?dev=1&hd2d=lan&perf=1',
    'http://192.168.50.107:8857/?dev=1&hd2d=lan&perf=2',
    'http://192.168.50.107:8857/?dev=1&hd2d=lan&extra=1',
    'http://192.168.50.107:8857/?dev=1&hd2d=lan#hash',
    'http://192.168.50.107:8857/?hd2d=lan',
  ]) {
    const loc = new URL(bad);
    assert.equal(devMode.isHd2dLanDev(loc), false, bad);
    assert.notEqual(devMode.hd2dLabVersion(loc), 'lan', bad);
  }

  // Unified 180s overrun main button works identically across S1-S8 on ?dev=1&hd2d=lan&perf=1.
  const caption = '極限80怪+Boss（180秒）';
  const lanUrl = new URL('http://192.168.50.107:8857/?dev=1&hd2d=lan&perf=1');
  for (const stage of ['night-town', 'rain-port', 'sakura-pass', 'bamboo-maze', 'hyakki-kyoto', 'yomi']) {
    const configs = [];
    const fake = mountIsoPanelFake({ search: lanUrl.search, setup(platform, api) {
      platform.location = lanUrl;
      platform.DEV_MODE = devMode;
      delete api.restartOverrun;
      const report = api.report, configure = api.configure;
      api.configure = opts => { const cfg = configure(opts); configs.push({ ...cfg }); return cfg; };
      api.report = () => {
        const r = report();
        Object.assign(r.state, { stage, gameState: 'play' });
        if (r.config.skillSet === 'katana1') r.state.levels = { katana: 1 };
        return r;
      };
    } });
    const panelBody = fake.panel.children[1];
    const btn = panelBody.children.find(n => n.textContent === caption);
    assert.ok(btn, `${stage} unified main button present`);
    const adv = panelBody.children.find(n => n.className === 'yokai-perf-advanced');
    assert.ok(adv && adv.open === false, `${stage} compact advanced folded`);
    btn.events.click();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(configs[0].stressLoad, 'overrun', `${stage} runs overrun`);
    const result = fake.uploads[0].body.stressTest;
    assert.equal(result.stage, stage);
    assert.equal(result.preset, 'overrun');
    assert.equal(result.sustainedMs, 180000);
    assert.equal(result.sustained.buckets.length, 18);
    assert.equal(result.complete, true);
    assert.equal(result.valid, true);
  }
});
