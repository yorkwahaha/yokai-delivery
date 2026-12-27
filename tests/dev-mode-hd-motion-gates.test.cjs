'use strict';
// Slice14 gap-check (A11 continuation): every DEV candidate-motion boss
// must have a reachable HD-2D Boss Lab entry — hd2dLabVersion resolves
// and isUniversalBossLab tolerates the motion opt-in param on the pinned
// port. Before this fix the S4 entries (bambooBoar / inkBambooWitch on
// the exact-size s4br combo) resolved to null, making the HD spatial
// pose branches in js/game.js unreachable.
const test = require('node:test');
const assert = require('node:assert/strict');
const gate = require('../js/dev-mode.js');
const fs = require('node:fs');
const { loadGame } = require('./helpers/game-runtime.cjs');

const L = (hostname, port, search) => ({ hostname, port: String(port), search, pathname: '/' });

test('V06 LAN export recognizes one private origin/query and grants only standard gameplay', async () => {
  const { shouldUseHD2D } = await import('../js/hd2d-entry.mjs');
  const url = new URL('http://192.168.1.2:8857/?v06Export=1');
  assert.equal(gate.isV06LanExport(url), true);
  assert.equal(gate.isV06LanExport(new URL('/index.html?v06Export=1', url)), true);
  // M5-37-R1 single iPad entrance: perf=1 added to the same exact route.
  // M5-62/M5-63/M5-64/M5-66: msaa=0|1, autorun=m562|m563|m566 and compare=msaa are admitted only alongside perf=1 on the LAN 8857 route.
  for (const combined of ['http://192.168.1.2:8857/?v06Export=1&perf=1',
      'http://192.168.1.2:8857/?perf=1&v06Export=1',
      'http://192.168.1.2:8857/?v06Export=1&perf=1&msaa=0',
      'http://192.168.1.2:8857/?v06Export=1&perf=1&msaa=1',
      'http://192.168.1.2:8857/?v06Export=1&perf=1&autorun=m562',
      'http://192.168.1.2:8857/?v06Export=1&perf=1&msaa=0&autorun=m562',
      'http://192.168.1.2:8857/?v06Export=1&perf=1&msaa=1&autorun=m562',
      'http://192.168.1.2:8857/?v06Export=1&perf=1&autorun=m563',
      'http://192.168.1.2:8857/?v06Export=1&perf=1&msaa=0&autorun=m563',
      'http://192.168.1.2:8857/?v06Export=1&perf=1&autorun=m566',
      'http://192.168.1.2:8857/?v06Export=1&perf=1&msaa=0&autorun=m566',
      'http://192.168.1.2:8857/?v06Export=1&perf=1&msaa=1&autorun=m566',
      'http://192.168.1.2:8857/?v06Export=1&perf=1&msaa=0&autorun=m567',
      'http://192.168.1.2:8857/?v06Export=1&perf=1&msaa=0&autorun=m568',
      'http://192.168.1.2:8857/?v06Export=1&perf=1&misttex=0',
      'http://192.168.1.2:8857/?v06Export=1&perf=1&compare=msaa',
      'http://192.168.1.2:8857/?v06Export=1&perf=1&msaa=0&compare=msaa',
      'http://192.168.1.2:8857/?v06Export=1&perf=1&msaa=1&compare=msaa']) {
    const loc = new URL(combined);
    assert.equal(gate.isV06LanExport(loc), true, combined);
    assert.equal(gate.sessionKey(loc), 'yokai-delivery-v06-lan-export-v1', combined);
    assert.equal(gate.isDevMode(loc), false, combined);
    assert.equal(shouldUseHD2D(loc, gate), true, combined);
    assert.equal(gate.isPublicHD2D(loc), true, combined);
    assert.equal(gate.usesStandardSkillPool(loc), true, combined);
  }
  assert.equal(gate.sessionKey(url), 'yokai-delivery-v06-lan-export-v1');
  assert.equal(shouldUseHD2D(url, gate), true);
  assert.equal(gate.usesStandardRules(url), true);
  assert.equal(gate.usesStandardSkillPool(url), true);
  for (const name of ['isDevMode','isHd2dLab','isUniversalBossLab','isStageLab','isDeliveryTrial','isMetaTrial','omamoriB12'])
    assert.equal(gate[name](url), false, name);
  for (const variant of [
    'https://192.168.1.2:8857/?v06Export=1','http://192.168.1.2:8858/?v06Export=1',
    'http://127.0.0.1:8857/?v06Export=1','https://example.org:8857/?v06Export=1',
    '/fixed-lab.html?v06Export=1','/','/?v06Export=0','/?v06Export=1#gpuOpt=1',
    '/?v06Export=1&perf=0','/?v06Export=1&perf=1&perf=1','/?v06Export=1&perf=1&dev=1',
    '/?v06Export=1&msaa=0','/?v06Export=1&msaa=1','/?v06Export=1&autorun=m562','/?v06Export=1&autorun=m563','/?v06Export=1&autorun=m566','/?v06Export=1&compare=msaa',
    '/?v06Export=1&perf=1&msaa=2','/?v06Export=1&perf=1&msaa=0&msaa=0','/?v06Export=1&perf=1&msaa=1&msaa=1',
    '/?v06Export=1&perf=1&autorun=m551','/?v06Export=1&perf=1&autorun=m562&autorun=m562','/?v06Export=1&perf=1&autorun=m566&autorun=m566',
    '/?v06Export=1&perf=1&compare=other','/?v06Export=1&perf=1&compare=msaa&compare=msaa',
    '/?v06Export=1&misttex=0','/?v06Export=1&autorun=m567',
    '/?v06Export=1&autorun=m568','/?v06Export=1&perf=1&autorun=m568&autorun=m568',
    '/?v06Export=1&perf=1&misttex=1','/?v06Export=1&perf=1&misttex=0&misttex=0',
    '/?v06Export=1&perf=1&autorun=m567&extra=1',
    '/?v06Export=1&v06Export=1','/?v06Export=1&dev=1&stage=rain-port',
    '/?v06Export=1&dev=1&bossLab=configure','/?v06Export=1&dev=1&skillLab=expansion',
    '/?v06Export=1&dev=1&omamori=b12','/?v06Export=1&dev=1&s3play=1&stageLab=1'
  ]) {
    const invalid = new URL(variant, url);
    assert.equal(gate.isV06LanExport(invalid), false, variant);
    assert.equal(gate.isDevMode(invalid), false, variant);
    assert.equal(gate.isStageLab(invalid), false, variant);
    assert.equal(gate.isSakuraPlaytest(invalid), false, variant);
    assert.equal(gate.sessionKey(invalid), gate.OFFICIAL_KEY, variant);
  }
});

test('M6-S2-DIRECT-LAN-FIX: exact stage=rain-port selection only on the LAN perf route', () => {
  const base = new URL('http://192.168.1.2:8857/?v06Export=1&perf=1');
  const direct = new URL('http://192.168.1.2:8857/?v06Export=1&perf=1&stage=rain-port');
  assert.equal(gate.isV06LanExport(direct), true);
  assert.equal(gate.v06LanDirectStage(direct), 'rain-port');
  assert.equal(gate.sessionKey(direct), 'yokai-delivery-v06-lan-export-v1');
  assert.equal(gate.isDevMode(direct), false);
  assert.equal(gate.isPublicHD2D(direct), true);
  assert.equal(gate.requestedStage(direct, [{stageId:'night-town'},{stageId:'rain-port'}],
    id => ({id, implemented:true})), 'rain-port');
  for (const ok of ['http://192.168.1.2:8857/?stage=rain-port&perf=1&v06Export=1',
      'http://192.168.1.2:8857/index.html?v06Export=1&perf=1&stage=rain-port',
      'http://192.168.1.2:8857/?v06Export=1&perf=1&msaa=0&stage=rain-port']) {
    const loc = new URL(ok);
    assert.equal(gate.isV06LanExport(loc), true, ok);
    assert.equal(gate.v06LanDirectStage(loc), 'rain-port', ok);
    assert.equal(gate.sessionKey(loc), 'yokai-delivery-v06-lan-export-v1', ok);
    assert.equal(gate.isDevMode(loc), false, ok);
  }
  // The unchanged S1 entry selects nothing directly.
  assert.equal(gate.v06LanDirectStage(base), null);
  assert.equal(gate.requestedStage(base, [{stageId:'rain-port'}], id => ({id, implemented:true})), null);
  for (const bad of [
    '/?v06Export=1&stage=rain-port',
    '/?v06Export=1&perf=1&stage=night-town',
    '/?v06Export=1&perf=1&stage=sakura-pass',
    '/?v06Export=1&perf=1&stage=rain-port&stage=rain-port',
    '/?v06Export=1&perf=1&stage=',
    '/?perf=1&stage=rain-port',
    '/?v06Export=1&perf=1&stage=rain-port&extra=1',
    'http://192.168.1.2:8858/?v06Export=1&perf=1&stage=rain-port',
    'https://192.168.1.2:8857/?v06Export=1&perf=1&stage=rain-port',
    'http://127.0.0.1:8857/?v06Export=1&perf=1&stage=rain-port',
    'http://example.org:8857/?v06Export=1&perf=1&stage=rain-port'
  ]) {
    const loc = new URL(bad, base);
    assert.equal(gate.isV06LanExport(loc), false, bad);
    assert.equal(gate.v06LanDirectStage(loc), null, bad);
    assert.equal(gate.isDevMode(loc), false, bad);
    assert.equal(gate.sessionKey(loc), gate.OFFICIAL_KEY, bad);
  }
});

test('M6-S2-DIRECT-LAN-FIX: direct LAN route auto-starts play, plain LAN route stays at menu', () => {
  const direct = new URL('http://192.168.1.2:8857/?v06Export=1&perf=1&stage=rain-port');
  const game = loadGame({ location: direct });
  assert.equal(game.snapshot().state, 'play');
  const plain = new URL('http://192.168.1.2:8857/?v06Export=1&perf=1');
  assert.equal(loadGame({ location: plain }).snapshot().state, 'menu');
});

test('V06 LAN natural start, progress, map, tutorials and card journal use QA saves', () => {
  const location = new URL('http://192.168.1.2:8857/?v06Export=1');
  const official = new URL('/', location);
  const source = fs.readFileSync(require.resolve('../js/game.js'), 'utf8').replace(
    /\}\)\(\);\s*$/, `window.testExportSave = {
      getMap: loadOverworldNode,
      visit() { overworld.currentId = "night-town"; saveOverworldNode(); },
      acceptTutorial() { showTutorial("pickup"); closeTutorial(); }
    }; })();`);
  const game = loadGame({ location, gameSource: source });
  const storage = game.env.localStorage;
  storage.setItem(gate.OFFICIAL_KEY, '{"m":{"ねこ":4}}');
  storage.setItem('yokai.overworld.lastNode', 'rain-port');
  const key = gate.sessionKey(location);
  assert.equal(game.env.testExportSave.getMap(), 'gate');
  game.startRun('night-town');
  game.store().finish('night-town', 100, 1, true);
  game.env.testExportSave.visit();
  game.env.testExportSave.acceptTutorial();
  assert.ok(storage.getItem(key));
  assert.equal(storage.getItem(key + ':overworld.lastNode'), 'night-town');
  assert.ok(storage.getItem(key + ':tutorial-v1').includes('pickup'));
  assert.equal(storage.getItem('yokai.overworld.lastNode'), 'rain-port');
  assert.equal(storage.getItem('yokai-tutorial-v1'), '"skip"');
  assert.equal(storage.getItem(gate.OFFICIAL_KEY), '{"m":{"ねこ":4}}');

  const api = game.env.CARD_DELIVERY;
  const cardKey = api.cardKey(official);
  const canaries = new Map([[gate.OFFICIAL_KEY,'{"m":{"ねこ":4}}'], [cardKey,'{"v":1,"marks":{"ねこ":4}}'],
    [cardKey+':journal-base','{"v":1,"marks":{"ねこ":4}}'],[cardKey+':journal-event:official','official-event']]);
  const saved = new Map(canaries);
  const cardReads=[];
  const journal = {
    get length() { return saved.size; }, key: i => [...saved.keys()][i],
    getItem: k => {cardReads.push(k);return saved.get(k) ?? null;},
    setItem: (k,v) => saved.set(k,v), removeItem: k => saved.delete(k)
  };
  const qa = api.openCards(journal, location);
  assert.equal(qa.marks('ねこ'),0);
  assert.equal(qa.record({id:'qa-delivery',jp:'ねこ',kind:'delivery',ok:true}).persisted,true);
  assert.equal(api.openCards(journal, location).marks('ねこ'),1);
  assert.ok(saved.has(api.cardKey(location)+':journal-base'));
  assert.ok(saved.has(api.cardKey(location)+':journal-event:qa-delivery'));
  assert.ok([...saved.keys()].filter(k=>!canaries.has(k)).every(k=>k.startsWith(api.cardKey(location))));
  assert.ok(cardReads.every(k=>k.startsWith(api.cardKey(location))), 'QA cards must not read official progress or collection');
  assert.equal(api.openCards(journal, official).marks('ねこ'),4);
  for (const [name,value] of canaries) assert.equal(saved.get(name),value,name);
});

test('V06 LAN full-run mean survives raw ring rollover and ignores suspended time', async () => {
  const {mountV06Export}=await import('../js/hd2d/v06-export.mjs');
  let button,url;
  const doc={body:{append(el){button??=el;}},addEventListener(){},
    createElement(){return {click(){url=this.href;},remove(){}};}};
  const record=mountV06Export(doc,()=>true,rows=>({n:rows.length}));
  for(let i=0;i<=7200;i++)record('night-town','play',i*20,'HD-2D');
  record('night-town','pause',150000,'Canvas');
  record('night-town','play',180000,'HD-2D');
  record('night-town','play',180025,'HD-2D');
  button.onclick();
  const data=await (await fetch(url)).json();
  assert.equal(data.rows.length,7200);
  assert.equal(data.rows.at(-1).dt,25);
  assert.equal(data.fullRun.intervals,7201);
  assert.equal(data.fullRun.playMs,144025);
  assert.equal(data.fullRun.buckets[0].fps,50);
  assert.equal(data.fullRun.buckets.length,15);
});

test('V06 LAN button downloads only the current formal-HD run and counts Canvas fallback', async () => {
  const { mountV06Export } = await import('../js/hd2d/v06-export.mjs');
  const elements = [];
  let download, allowed = true;
  let deviceReads = 0;
  const doc = {
    body:{append: element=>elements.push(element)}, addEventListener() {},
    createElement: tag => ({ tag, click(){download=this;}, remove(){} })
  };
  const frame = mountV06Export(doc,()=>allowed,rows=>({ n: rows.length }),()=>{
    deviceReads++;
    return {manifestVariant:'canonical',textureTelemetry:{textureBudget:100663296}};
  });
  const button = elements[0];
  assert.equal(button.hidden,true);
  frame('sakura-pass','play',0,'HD-2D',{uploadBytes:99});
  assert.equal(button.hidden,true);
  frame('rain-port','play',20,'HD-2D');
  frame('rain-port','play',40,'Canvas',{textureBytes:12});
  frame('rain-port','pause',60,'Canvas');
  assert.equal(button.hidden,false);
  button.onclick();
  const data = await (await fetch(download.href)).json();
  assert.equal(download.download,'yokai-hd2d-v06-ipad.json');
  assert.deepEqual(data,{revision:'v06-lan-export-v1',stage:'rain-port',phase:'pause',
    worldFrames:1,canvasFrames:1,frameTime:{n:1},rows:[{dt:20,backend:'Canvas',textureBytes:12}],
    manifestVariant:'canonical',textureTelemetry:{textureBudget:100663296}});
  // A stage change starts a fresh run log.
  frame('night-town','play',80,'HD-2D');
  frame('night-town','play',100,'HD-2D');
  assert.equal(button.hidden,false);
  download=null;
  button.onclick();
  const nightData = await (await fetch(download.href)).json();
  assert.equal(nightData.stage,'night-town');
  assert.equal(nightData.worldFrames,2);
  assert.deepEqual(nightData.rows,[{dt:20,backend:'HD-2D'}]);
  allowed=false;
  download=null;
  button.onclick();
  assert.equal(download,null);
  assert.equal(deviceReads,2);
  frame('sakura-pass','play',120,'HD-2D');
  assert.equal(button.hidden,true);
  const runtime=fs.readFileSync(require.resolve('../js/hd2d/runtime.mjs'),'utf8');
  assert.match(runtime,/v06ExportAllowed\(\)\?mountV06Export/);
});

test('M1 S1 HD review uses the shipped boss fixture with an isolated save and exact local gate', async () => {
  const loc = L('127.0.0.1', 8961, '?dev=1&oniTest=boss&hd2d=v06');
  const { shouldUseHD2D } = await import('../js/hd2d-entry.mjs');
  assert.equal(gate.hd2dLabVersion(loc), 'v06');
  assert.equal(gate.nightTownOniTest(loc), 'boss');
  assert.equal(gate.isDevMode(loc), true);
  assert.equal(gate.isPublicHD2D(loc), false);
  assert.equal(gate.sessionKey(loc), 'yokai-hd2d-v06-oni-review-v1');
  assert.equal(shouldUseHD2D(loc, gate), true);
  const configure = {...loc, search:'?dev=1&bossLab=configure&hd2d=v06'};
  assert.equal(gate.hd2dLabVersion(configure), 'v06');
  assert.equal(gate.isUniversalBossLab(configure), true);
  assert.equal(gate.nightTownOniTest(configure), null);
  assert.equal(gate.sessionKey(configure), gate.sessionKey(loc));
  assert.equal(shouldUseHD2D(configure, gate), true);
  assert.equal(gate.isUniversalBossLab({...configure,search:configure.search+'&foo=1'}),false);
  for (const bad of [
    L('192.168.1.2', 8961, loc.search),
    L('example.org', 8961, loc.search),
    L('127.0.0.1', 8961, '?dev=1&oniTest=boss&hd2d=v06&foo=1'),
    L('127.0.0.1', 8961, '?dev=1&oniTest=boss&hd2d=v06&hd2d=v06'),
    L('127.0.0.1', 8961, '?dev=1&oniTest=run&hd2d=v06'),
    L('127.0.0.1', 8961, '?oniTest=boss&hd2d=v06'),
    {...loc, pathname:'/fixed-lab.html'}
  ]) {
    assert.equal(gate.hd2dLabVersion(bad), null);
    assert.equal(gate.nightTownOniTest(bad), null);
    assert.equal(shouldUseHD2D(bad, gate), false);
  }
  assert.equal(gate.isPublicHD2D(L('127.0.0.1', 8961, '')), true);
  assert.equal(gate.nightTownOniTest(L('127.0.0.1', 8961, '?dev=1&oniTest=boss')), 'boss');
});
test('R3/S normal player review has an exact loopback HD route and isolated progress', async () => {
  const {shouldUseHD2D} = await import('../js/hd2d-entry.mjs');
  const loc = L('127.0.0.1',8961,'?dev=1&playerV3=1&hd2d=v06');
  assert.equal(gate.hd2dLabVersion(loc),'v06');
  assert.equal(shouldUseHD2D(loc,gate),true);
  assert.equal(gate.isUniversalBossLab(loc),false);
  assert.equal(gate.sessionKey(loc),'yokai-delivery-dev-playerv3-hd-v1');
  assert.equal(gate.usesStandardRules(loc),true);
  for (const bad of [{...loc,hostname:'example.org'},{...loc,hostname:'192.168.1.2'},{...loc,search:loc.search+'&foo=1'},{...loc,search:loc.search+'&playerV3=1'},{...loc,pathname:'/fixed-lab.html'}]) {
    assert.equal(gate.hd2dLabVersion(bad),null);
    assert.equal(shouldUseHD2D(bad,gate),false);
  }
});
const combos = [
  ['tideCrab', 8857, 'v07', '?dev=1&bossLab=configure&hd2d=v07&tideCrab=1'],
  ['shipwreckPrincess', 8857, 'v07', '?dev=1&bossLab=configure&hd2d=v07&shipwreckPrincess=1'],
  ['bambooBoar', 8960, 's4br', '?dev=1&hd2d=s4br&bossLab=configure&bossMechanics=1&bambooBoar=1'],
  ['inkBambooWitch', 8960, 's4br', '?dev=1&hd2d=s4br&bossLab=configure&bossMechanics=1&inkBambooWitch=1'],
  ['kyotoCrossroads', 8861, 'v09', '?dev=1&bossLab=configure&bossMechanics=1&hd2d=v09&kyotoCrossroads=1'],
  ['snowBear', 8862, 'v10', '?dev=1&bossLab=configure&bossMechanics=1&hd2d=v10&snowBear=1'],
  ['ferryLion', 8863, 'v11', '?dev=1&bossLab=configure&bossMechanics=1&hd2d=v11&ferryLion=1'],
  ['yomiLantern', 8864, 'v12', '?dev=1&bossLab=configure&bossMechanics=1&hd2d=v12&yomiLantern=1'],
  ['yomiFinalLord', 8864, 'v12', '?dev=1&bossLab=configure&bossMechanics=1&hd2d=v12&yomiFinalLord=1'],
];

// Slice17: snowBear (S6 final) and yomiFinalLord (S8 final) route to
// candidate mechanics under bossMechanics=1, so their shipped HD attack
// frames fail closed there (browser-verified: candidate moveId hazards
// returned null in HD). The exact hdShippedReview combo runs shipped
// mechanics in the HD Boss Lab instead. Non-finals ferryLion/yomiLantern
// already draw shipped attacks under the bossMechanics entry and get no
// review route (asserted null below).
test('shipped-review HD route resolves for the two finals only, without bossMechanics', () => {
  const snow = L('127.0.0.1', 8862, '?dev=1&bossLab=configure&hd2d=v10&hdShippedReview=1&snowBear=1');
  const lord = L('127.0.0.1', 8864, '?dev=1&bossLab=configure&hd2d=v12&hdShippedReview=1&yomiFinalLord=1');
  assert.equal(gate.hd2dLabVersion(snow), 'v10');
  assert.equal(gate.hd2dLabVersion(lord), 'v12');
  for (const loc of [snow, lord]) {
    assert.equal(gate.isUniversalBossLab(loc), true);
    assert.equal(gate.bossMechanicsEnabled(loc), false, 'shipped mechanics, not candidate');
    assert.equal(gate.isPublicHD2D(loc), false, 'stays DEV-only');
    assert.ok(gate.lateStageShippedReview(loc), 'review helper resolves');
  }
  assert.equal(gate.lateStageShippedReview(snow).stage, 'snow-temple');
  assert.equal(gate.lateStageShippedReview(lord).stage, 'yomi');
  // Isolated DEV save: distinct from formal, bossMechanics and plain adapter keys.
  assert.equal(gate.sessionKey(snow), 'yokai-hd2d-v10-snow-temple-shipped-review-v1');
  assert.equal(gate.sessionKey(lord), 'yokai-hd2d-v12-yomi-shipped-review-v1');
  assert.notEqual(gate.sessionKey(snow), gate.OFFICIAL_KEY);
  assert.notEqual(gate.sessionKey(lord), gate.OFFICIAL_KEY);
  // Non-finals (and kyoto) get no review route.
  assert.equal(gate.lateStageShippedReview(L('127.0.0.1', 8863, '?dev=1&bossLab=configure&hd2d=v11&hdShippedReview=1&ferryLion=1')), null);
  assert.equal(gate.lateStageShippedReview(L('127.0.0.1', 8864, '?dev=1&bossLab=configure&hd2d=v12&hdShippedReview=1&yomiLantern=1')), null);
  assert.equal(gate.lateStageShippedReview(L('127.0.0.1', 8861, '?dev=1&bossLab=configure&hd2d=v09&hdShippedReview=1&kyotoCrossroads=1')), null);
});

test('shipped-review route stays exact: negatives fail closed', () => {
  const bad = [
    L('127.0.0.1', 8862, '?dev=1&bossLab=configure&hd2d=v10&hdShippedReview=2&snowBear=1'),
    L('127.0.0.1', 8862, '?dev=1&bossLab=configure&hd2d=v10&hdShippedReview=1&hdShippedReview=1&snowBear=1'),
    L('127.0.0.1', 8864, '?dev=1&bossLab=configure&hd2d=v10&hdShippedReview=1&snowBear=1'),
    L('127.0.0.1', 8862, '?dev=1&bossLab=configure&hd2d=v12&hdShippedReview=1&yomiFinalLord=1'),
    L('127.0.0.1', 8864, '?dev=1&bossLab=configure&hd2d=v12&hdShippedReview=1&snowBear=1'),
    L('127.0.0.1', 8862, '?dev=1&bossLab=configure&bossMechanics=1&hd2d=v10&hdShippedReview=1&snowBear=1'),
    L('127.0.0.1', 8862, '?dev=1&hd2d=v10&hdShippedReview=1&snowBear=1'),
    L('127.0.0.1', 8862, '?bossLab=configure&hd2d=v10&hdShippedReview=1&snowBear=1'),
    L('127.0.0.1', 8862, '?dev=1&bossLab=configure&hd2d=v10&hdShippedReview=1&snowBear=1&foo=1'),
    L('127.0.0.1', 8862, '?dev=1&bossLab=configure&hd2d=v10&hdShippedReview=1&snowBear=2'),
    L('192.168.50.107', 8862, '?dev=1&bossLab=configure&hd2d=v10&hdShippedReview=1&snowBear=1'),
    { hostname: '127.0.0.1', port: '8862', pathname: '/fixed-lab.html', search: '?dev=1&bossLab=configure&hd2d=v10&hdShippedReview=1&snowBear=1' },
  ];
  for (const loc of bad) {
    assert.equal(gate.lateStageShippedReview(loc), null, JSON.stringify(loc));
    assert.equal(gate.hd2dLabVersion(loc), null, JSON.stringify(loc));
    assert.equal(gate.isUniversalBossLab(loc), false, JSON.stringify(loc));
  }
});

test('all nine candidate-motion bosses have a reachable HD Boss Lab gate', () => {
  for (const [param, port, version, search] of combos) {
    const loc = L('127.0.0.1', port, search);
    assert.equal(gate.hd2dLabVersion(loc), version, `${param} on ${port}`);
    assert.equal(gate.isUniversalBossLab(loc), true, `${param} universal`);
    assert.equal(gate.isPublicHD2D(loc), false, `${param} stays DEV-only`);
  }
  // S4 combo also resolves on the shared 8860 preview port.
  assert.equal(gate.hd2dLabVersion(L('127.0.0.1', 8860, '?dev=1&hd2d=s4br&bossLab=configure&bossMechanics=1&inkBambooWitch=1')), 's4br');
});

test('s4br motion toleration stays exact: one param, value 1, pinned ports only', () => {
  const bad = [
    L('127.0.0.1', 8960, '?dev=1&hd2d=s4br&bossLab=configure&bossMechanics=1&bambooBoar=1&inkBambooWitch=1'),
    L('127.0.0.1', 8960, '?dev=1&hd2d=s4br&bossLab=configure&bossMechanics=1&bambooBoar=2'),
    L('127.0.0.1', 8960, '?dev=1&hd2d=s4br&bossLab=configure&bossMechanics=1&bambooBoar=1&bambooBoar=1'),
    L('127.0.0.1', 8961, '?dev=1&hd2d=s4br&bossLab=configure&bossMechanics=1&bambooBoar=1'),
    L('127.0.0.1', 8857, '?dev=1&hd2d=s4br&bossLab=configure&bossMechanics=1&bambooBoar=1'),
    L('192.168.50.107', 8960, '?dev=1&hd2d=s4br&bossLab=configure&bossMechanics=1&bambooBoar=1'),
  ];
  for (const loc of bad) {
    assert.notEqual(gate.hd2dLabVersion(loc), 's4br', JSON.stringify(loc));
    assert.equal(gate.isUniversalBossLab(loc), false, JSON.stringify(loc));
  }
  // The original exact combo (no motion param) is unchanged.
  const plain = L('127.0.0.1', 8960, '?dev=1&hd2d=s4br&bossLab=configure&bossMechanics=1');
  assert.equal(gate.hd2dLabVersion(plain), 's4br');
  assert.equal(gate.isBambooBRBossLabHD2D(plain), true);
});

test('M6-08B: v08 gates accept one exact perf=1 (loopback 8858) and stay isolated; fuzzy/other-version perf rejected', () => {
  const acc = [
    ['?dev=1&hd2d=v08&perf=1', 'v08'],
    ['?perf=1&dev=1&hd2d=v08', 'v08'],
  ];
  for (const [search, want] of acc) assert.equal(gate.hd2dLabVersion(L('127.0.0.1', 8858, search)), want, search);
  // Isolated DEV save retained with perf (never the formal key) — M5-63 guardrail.
  assert.equal(gate.sessionKey(L('127.0.0.1', 8858, '?dev=1&hd2d=v08&perf=1')), 'yokai-hd2d-v08-sakura-pass-v1');
  assert.equal(gate.sessionKey(L('127.0.0.1', 8858, '?dev=1&hd2d=v08')), 'yokai-hd2d-v08-sakura-pass-v1');
  // Trial gates with the diagnostic opt-in.
  assert.equal(gate.sakuraBossTrial(L('127.0.0.1', 8858, '?dev=1&hd2d=v08&sakuraBoss=c1&sakuraMotion=1&perf=1')), 'c1');
  assert.equal(gate.sakuraBossTrial(L('127.0.0.1', 8858, '?dev=1&hd2d=v08&sakuraBoss=c2&perf=1')), 'c2');
  assert.equal(gate.sakuraBossTrial(L('127.0.0.1', 8858, '?dev=1&hd2d=v08&sakuraBoss=c3a&bossLab=configure&perf=1')), 'c3a');
  // Universal Boss Lab v08 route with perf.
  assert.equal(gate.hd2dLabVersion(L('127.0.0.1', 8858, '?dev=1&hd2d=v08&bossLab=configure&perf=1')), 'v08');
  assert.equal(gate.isUniversalBossLab(L('127.0.0.1', 8858, '?dev=1&hd2d=v08&bossLab=configure&perf=1')), true);
  // Rejections: wrong value, duplicate, extra fuzzy param, wrong port, other version, public host.
  for (const [host, port, search] of [
    ['127.0.0.1', 8858, '?dev=1&hd2d=v08&perf=2'],
    ['127.0.0.1', 8858, '?dev=1&hd2d=v08&perf=1&perf=1'],
    ['127.0.0.1', 8858, '?dev=1&hd2d=v08&perf=1&foo=bar'],
    ['127.0.0.1', 8857, '?dev=1&hd2d=v08&perf=1'],
    ['127.0.0.1', 8857, '?dev=1&hd2d=v07&perf=1'],
    ['example.com', 8858, '?dev=1&hd2d=v08&perf=1'],
    ['127.0.0.1', 8858, '?dev=1&hd2d=v08&sakuraBoss=c1&sakuraMotion=1&perf=0'],
  ]) assert.equal(gate.hd2dLabVersion(L(host, port, search)), null, `${host}:${port} ${search}`);
  assert.equal(gate.sakuraBossTrial(L('127.0.0.1', 8858, '?dev=1&hd2d=v08&sakuraBoss=c1&sakuraMotion=1&perf=0')), null);
  // LAN export exact combo untouched (M5-63): perf there still requires the v06Export route.
  assert.equal(gate.isV06LanExport(new URL('http://192.168.1.2:8857/?v06Export=1&perf=1')), true);
  assert.equal(gate.isV06LanExport(new URL('http://192.168.1.2:8858/?dev=1&hd2d=v08&perf=1')), false);
});

test('M7 local review: attribution parameters do not change HD2D, Boss Lab or isolated save; gameplay gates remain strict', () => {
  const source = '&utm_source=chatgpt.com&utm_medium=referral';
  for (const base of [
    'http://127.0.0.1:8858/?dev=1&bossLab=configure&hd2d=v08',
    'http://127.0.0.1:8857/?dev=1&hd2d=lan&perf=1',
    'http://192.168.50.107:8857/?dev=1&hd2d=lan&perf=1',
    'http://192.168.50.107:8857/?v06Export=1&perf=1'
  ]) {
    const clean = new URL(base), tagged = new URL(base + source);
    assert.equal(gate.hd2dLabVersion(tagged), gate.hd2dLabVersion(clean));
    assert.equal(gate.isUniversalBossLab(tagged), gate.isUniversalBossLab(clean));
    assert.equal(gate.isHd2dLanDev(tagged), gate.isHd2dLanDev(clean));
    assert.equal(gate.isV06LanExport(tagged), gate.isV06LanExport(clean));
    assert.equal(gate.sessionKey(tagged), gate.sessionKey(clean));
    assert.notEqual(gate.sessionKey(tagged), 'yokai-delivery-v1');
  }
  const boss = 'http://127.0.0.1:8858/?dev=1&bossLab=configure&hd2d=v08';
  for (const loc of [boss + '&foo=1', boss + '&dev=1', boss.replace('8858','8857'), boss.replace('127.0.0.1','school.example')]) {
    const tagged = new URL(loc+source);
    assert.equal(gate.hd2dLabVersion(tagged), null);
  }
  const publicLoc = new URL(boss.replace('127.0.0.1','school.example')+source);
  assert.equal(gate.isDevMode(publicLoc), false);
  assert.equal(gate.isUniversalBossLab(publicLoc), false);
});
