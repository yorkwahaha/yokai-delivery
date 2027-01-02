'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const ROOT=path.join(__dirname,'..');
const read=rel=>fs.readFileSync(path.join(ROOT,rel),'utf8');
const gate=require('../js/dev-mode.js');
const loc=(port,search,hostname='127.0.0.1')=>({hostname,port,search,pathname:'/'});
const STAGES=[['v09','hyakki-kyoto','8861','yokai-hd2d-v09-hyakki-kyoto-v1'],
  ['v10','snow-temple','8862','yokai-hd2d-v10-snow-temple-v1'],
  ['v11','spirit-ferry','8863','yokai-hd2d-v11-spirit-ferry-v1'],
  ['v12','yomi','8864','yokai-hd2d-v12-yomi-v1']];
const nodes=STAGES.map(([,stage])=>({id:stage,type:'stage'}));

test('M7-HD58: 8873 review=A/B entries resolve per stage with isolated keys',async()=>{
  const {requestsHD2D}=require('./helpers/hd2d-entry.cjs');
  const keys=new Set();
  for(const [version,stage,oldPort,oldKey] of STAGES){
    for(const review of ['A','B']){
      const l=loc('8873',`?dev=1&hd2d=${version}&review=${review}`);
      assert.equal(gate.hd2dLabVersion(l),version,l.search);
      assert.equal(requestsHD2D(l,gate),true,l.search);
      assert.equal(gate.isDevMode(l),true,l.search);
      assert.equal(gate.isPublicHD2D(l),false,l.search);
      const resolved=gate.lateStageReview(l);
      assert.equal(resolved.stage,stage,l.search);
      assert.equal(resolved.version,version,l.search);
      assert.equal(resolved.review,review,l.search);
      assert.equal(resolved.storageKey,`yokai-hd2d-${version}-${stage}-review-${review.toLowerCase()}-v1`,l.search);
      assert.equal(gate.sessionKey(l),resolved.storageKey,l.search);
      assert.equal(gate.requestedStage(l,nodes),stage,l.search);
      assert.notEqual(resolved.storageKey,oldKey,l.search);
      keys.add(resolved.storageKey);
      assert.ok(gate.sessionKey(l)!==gate.OFFICIAL_KEY&&gate.sessionKey(l)!==gate.DEV_KEY,l.search);
    }
    // exact perf=1 tolerated like the other lab lanes; old gate untouched
    const perf=loc('8873',`?dev=1&hd2d=${version}&review=B&perf=1`);
    assert.equal(gate.hd2dLabVersion(perf),version,perf.search);
    assert.equal(gate.sessionKey(perf),gate.lateStageReview(perf).storageKey,perf.search);
    assert.equal(gate.hd2dLateStage(perf),null,'old 8861-8864 gate must not widen to 8873');
    // old exact entries keep their keys byte-for-byte
    const old=loc(oldPort,`?dev=1&hd2d=${version}`);
    assert.equal(gate.hd2dLabVersion(old),version,old.search);
    assert.equal(gate.sessionKey(old),oldKey,old.search);
    assert.equal(gate.lateStageReview(old),null,old.search);
  }
  assert.equal(keys.size,8,'A/B x S5-S8 keys all distinct');
});

test('M7-HD58: wrong port/host, duplicates and mixed switches all fail closed',()=>{
  const exact=loc('8873','?dev=1&hd2d=v09&review=A');
  const negatives=[
    {...exact,pathname:'/fixed-lab.html'}, {...exact,hash:'#gpuOpt=1'}, {...exact,protocol:'https:'},
    loc('8861','?dev=1&hd2d=v09&review=A'),
    loc('8874','?dev=1&hd2d=v09&review=A'),
    loc('8873','?dev=1&hd2d=v09&review=A','192.168.50.107'),
    loc('8873','?dev=1&hd2d=v09&review=A','school.example'),
    loc('8873','?dev=1&hd2d=v09&review=A&review=B'),
    loc('8873','?dev=1&hd2d=v09&review=C'),
    loc('8873','?dev=1&hd2d=v09&review=a'),
    loc('8873','?dev=1&hd2d=v09&hd2d=v10&review=A'),
    loc('8873','?dev=1&hd2d=v09&review=A&bossMechanics=1'),
    loc('8873','?dev=1&hd2d=v09&review=A&bossLab=configure'),
    loc('8873','?dev=1&hd2d=v09&review=A&stage=snow-temple'),
    loc('8873','?dev=1&hd2d=v09&review=A&x=1'),
    loc('8873','?dev=1&hd2d=v09&review=A&perf=0'),
    loc('8873','?dev=1&hd2d=v09&review=A&perf=1&perf=1'),
    loc('8873','?dev=1&hd2d=v08&review=A'),
    loc('8873','?dev=1&hd2d=v09'),
    loc('8873','?hd2d=v09&review=A'),
  ];
  for(const l of negatives){
    assert.equal(gate.lateStageReview(l),null,JSON.stringify(l));
    assert.equal(gate.hd2dLabVersion(l),null,JSON.stringify(l));
    assert.notEqual(gate.sessionKey(l),gate.OFFICIAL_KEY,JSON.stringify(l));
  }
});

test('M7-HD58: boss motion gates and card key follow the review entry',()=>{
  const byStage={v09:'kyotoCrossroadsMotion',v10:'snowBearMotion',v11:'ferryLionMotion',v12:'yomiLanternMotion'};
  for(const [version,fn] of Object.entries(byStage)){
    assert.equal(gate[fn](loc('8873',`?dev=1&hd2d=${version}&review=A`)),true,fn);
    assert.equal(gate[fn](loc('8873',`?dev=1&hd2d=${version}&review=B`)),true,fn);
  }
  assert.equal(gate.yomiFinalLordMotion(loc('8873','?dev=1&hd2d=v12&review=B')),true);
  assert.equal(gate.kyotoCrossroadsMotion(loc('8873','?dev=1&hd2d=v10&review=A')),false);
  assert.equal(gate.snowBearMotion(loc('8873','?dev=1&hd2d=v09&review=A')),false);
  const cards=require('../js/card-delivery-bridge.js');
  const a=cards.cardKey(loc('8873','?dev=1&hd2d=v09&review=A'));
  const b=cards.cardKey(loc('8873','?dev=1&hd2d=v09&review=B'));
  assert.notEqual(a,b);
  assert.ok(a.startsWith('yokai-delivery-dev-cards-v1:hd58-v09-a'),a);
  assert.ok(b.startsWith('yokai-delivery-dev-cards-v1:hd58-v09-b'),b);
});

test('M7-HD58: runtime defaults B to R2, reports actual lighting, mist off on both',()=>{
  const runtime=read('js/hd2d/runtime.mjs');
  assert.match(runtime,/lateStageReview\?\.\(location\)/);
  assert.match(runtime,/lateReview\?\.review==='B'[\s\S]*?input\.value='on'/);
  assert.match(runtime,/movingMist:false/);
  assert.match(runtime,/const renderedStyle=lastCounters\?\.visualStyle/);
  assert.match(runtime,/visualStyle:renderedStyle\|\|/);
  assert.match(runtime,/hd58Review:lateReview\.review,hd58Stage:lateReview\.stage,mistLayers:/);
  // existing R2 meta wiring and candidate fields preserved
  assert.match(runtime,/meta\.visualStyle=kyotoCandidateInput\?\.value==='on'\?'kyoto-r2':'kyoto'/);
  assert.match(runtime,/meta\.visualStyle='snow-r2'/);
  assert.match(runtime,/meta\.visualStyle='ferry-r2'/);
  assert.match(runtime,/meta\.visualStyle='yomi-r2'/);
  assert.match(runtime,/kyotoCandidate:kyotoCandidateInput/);
});

test('M7-HD58: A paints ground warnings in HD; A and B share ground bounds and pass',()=>{
  const game=read('js/game.js');
  assert.match(game,/const groundWarning = isStageLabRasterHazard\(h\) && !h\.bossMechanicsCandidate/);
  assert.match(game,/groundWarning \? RENDERER.stageLabWarningBounds\(h\) : null/);
  assert.match(game,/drawBossHazard\(h,e,groundWarning \? "ground" : h.kind==="slam"\?"spatial-ground":undefined\)/);
});

test('M7-HD58: bound the rendered beat, with rotation, simultaneous zones and stroke margin',()=>{
  const window={};
  require('node:vm').runInNewContext(read('js/renderer.js'),{window});
  const bounds=window.RENDERER.stageLabWarningBounds;
  const zone=(rx,ry,extra={})=>({x:1100,y:900,rx,ry,...extra});
  const box=(lane,index=0)=>bounds({x:1100,y:900,lanes:[lane,zone(90,90)],index});
  const near=(got,want)=>assert.ok(got.every((v,i)=>Math.abs(v-want[i])<1e-6),got.join(','));
  near(box(zone(218,60)),[-226,-68,452,136]);
  near(box(zone(52,174)),[-60,-182,120,364]);
  near(box(zone(194,46)),[-202,-54,404,108]);
  near(box({zones:[zone(218,34),zone(218,34,{y:1022})]}),[-226,-42,452,206]);
  near(box({zones:[zone(215,36),zone(36,215)]}),[-223,-223,446,446]);
  const d=255/Math.sqrt(2)+8;
  near(box(zone(215,40,{angle:Math.PI/4})),[-d,-d,2*d,2*d]);
  near(box(zone(218,34),1),[-98,-98,196,196]);
  assert.equal(box(null),null);
  assert.match(read('js/game.js'),/isStageLabRasterHazard\(h\) && !h\.bossMechanicsCandidate[\s\S]*?RENDERER\.stageLabWarningBounds\(h\)[\s\S]*?local\(h\.kind,pass\.warning,e,h\.x,h\.y,h\.y,lateBounds \|\|/);
});

test('M7-HD58: empty review galleries never migrate official learning data',()=>{
  const cards=require('../js/card-delivery-bridge.js');
  for(const search of ['?dev=1&hd2d=v09&review=A','?dev=1&hd2d=v12&review=B','?hd2d=v09&review=B']){
    const l=loc('8873',search), reads=[];
    const gallery=cards.openCards({getItem(k){reads.push(k);return null}},l,[]);
    gallery.snapshot();
    assert.notEqual(gallery.key,cards.OFFICIAL_KEY);
    assert.ok(reads.length>0 && reads.every(k=>k===gallery.key),reads.join(','));
  }
  const unrelated=loc('443','?hd2d=off&review=1','school.example');
  assert.equal(gate.sessionKey(unrelated),gate.OFFICIAL_KEY);
  assert.equal(cards.cardKey(unrelated),cards.OFFICIAL_KEY);
});

test('M7-R2: S5-S8 shipped boss-hazard revision ignores elapsed in telegraph/active and tracks recovery/image/lane',()=>{
  const game=read('js/game.js');
  const start=game.indexOf('else if(!hazardRevision && isStageLabRasterHazard(h) && !h.bossMechanicsCandidate)');
  const end=game.indexOf('else if(!hazardRevision)',start+1);
  assert.ok(start>0&&end>start,'dedicated isStageLabRasterHazard revision branch must exist');
  const block=game.slice(start,end);
  const codeOnly=block.replace(/\/\/[^\n]*/g,'');
  assert.doesNotMatch(codeOnly,/\belapsed\b/,'must not depend on global elapsed clock');
  assert.match(codeOnly,/recovery\?Math\.round\(Math\.max\(0,h\.remaining\?\?0\)\*30\):"s"/);
  assert.match(codeOnly,/stageArt\?\.naturalWidth/);
  assert.match(codeOnly,/z\.x-h\.x/);
  // serve-tilt LAN parity: unified 8857 LAN DEV entry serves the same S2/S4-S8 boss motions admitted by dev-mode.js
  const serve=read('tools/serve-tilt.cjs');
  for(const fn of ['tideCrabMotion','shipwreckPrincessMotion','bambooBoarMotion','inkBambooWitchMotion','kyotoCrossroadsMotion','snowBearMotion','ferryLionMotion','yomiLanternMotion','yomiFinalLordMotion']){
    assert.match(serve,new RegExp(`\\(localRequest \\|\\| hd2dLanDev\\) && ref && devGate\\.${fn}`),fn);
  }
});
