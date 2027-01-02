'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');

test('V0.12 S8 adapter enables yomi alongside S5/S6/S7 with distinct version/port/storage',()=>{
  const gate=require('../js/dev-mode.js');
  const adapters=gate.HD2D_LATE_STAGE_ADAPTERS;
  assert.deepEqual(Object.keys(adapters),['hyakki-kyoto','snow-temple','spirit-ferry','yomi']);
  assert.equal(adapters.yomi.enabled,true);
  assert.equal(adapters['hyakki-kyoto'].enabled,true);
  assert.equal(adapters['snow-temple'].enabled,true);
  assert.equal(adapters['spirit-ferry'].enabled,true);
  assert.equal(new Set(Object.values(adapters).map(a=>a.version)).size,4);
  assert.equal(new Set(Object.values(adapters).map(a=>a.port)).size,4);
  assert.equal(new Set(Object.values(adapters).map(a=>a.storageKey)).size,4);
  assert.equal(adapters.yomi.storageKey,'yokai-hd2d-v12-yomi-v1');
  assert.equal(adapters.yomi.port,'8864');
});

test('M6-NIGHT-DEVICE P1: yomi exact perf=1 combo keeps adapter key; wrong port/LAN/duplicate/extra params rejected',async()=>{
  const gate=require('../js/dev-mode.js'),{requestsHD2D}=require('./helpers/hd2d-entry.cjs');
  const perf={hostname:'127.0.0.1',port:'8864',search:'?dev=1&hd2d=v12&perf=1',pathname:'/'};
  assert.equal(gate.hd2dLabVersion(perf),'v12');
  assert.equal(gate.hd2dLateStage(perf).stage,'yomi');
  assert.equal(requestsHD2D(perf,gate),true);
  assert.equal(gate.sessionKey(perf),'yokai-hd2d-v12-yomi-v1');
  assert.notEqual(gate.sessionKey(perf),gate.OFFICIAL_KEY);
  assert.notEqual(gate.sessionKey(perf),gate.DEV_KEY);
  const negatives=[
    {hostname:'127.0.0.1',port:'8863',search:'?dev=1&hd2d=v12&perf=1',pathname:'/'},
    {hostname:'192.168.50.107',port:'8864',search:'?dev=1&hd2d=v12&perf=1',pathname:'/'},
    {hostname:'127.0.0.1',port:'8864',search:'?dev=1&hd2d=v12&perf=0',pathname:'/'},
    {hostname:'127.0.0.1',port:'8864',search:'?dev=1&hd2d=v12&perf=1&perf=1',pathname:'/'},
    {hostname:'127.0.0.1',port:'8864',search:'?dev=1&hd2d=v12&perf=1&x=1',pathname:'/'},
    {hostname:'127.0.0.1',port:'8864',search:'?dev=1&dev=1&hd2d=v12&perf=1',pathname:'/'},
  ];
  for(const loc of negatives){
    assert.equal(gate.hd2dLabVersion(loc),null,JSON.stringify(loc));
    assert.equal(gate.hd2dLateStage(loc),null,JSON.stringify(loc));
  }
});

test('V0.12 yomi gate is exact loopback DEV on 8864 and never public or S1/S2 batch',async()=>{
  const gate=require('../js/dev-mode.js'),{requestsHD2D}=require('./helpers/hd2d-entry.cjs');
  const nodes=[{id:'yomi',type:'stage'},{id:'spirit-ferry',type:'stage'},{id:'night-town',type:'stage'}];
  const enabled={hostname:'127.0.0.1',port:'8864',search:'?dev=1&hd2d=v12',pathname:'/'};
  assert.equal(gate.hd2dLabVersion(enabled),'v12');
  assert.equal(gate.hd2dLateStage(enabled).stage,'yomi');
  assert.equal(requestsHD2D(enabled,gate),true);
  assert.equal(gate.isPublicHD2D(enabled),false);
  assert.equal(gate.sessionKey(enabled),'yokai-hd2d-v12-yomi-v1');
  assert.notEqual(gate.sessionKey(enabled),gate.OFFICIAL_KEY);
  assert.notEqual(gate.sessionKey(enabled),gate.DEV_KEY);
  assert.equal(gate.requestedStage(enabled,nodes),'yomi');
  assert.equal(gate.isDevMode(enabled),true);
  const negatives=[
    {hostname:'127.0.0.1',port:'8861',search:'?dev=1&hd2d=v12',pathname:'/'},
    {hostname:'127.0.0.1',port:'8862',search:'?dev=1&hd2d=v12',pathname:'/'},
    {hostname:'127.0.0.1',port:'8863',search:'?dev=1&hd2d=v12',pathname:'/'},
    {hostname:'127.0.0.1',port:'8857',search:'?dev=1&hd2d=v12',pathname:'/'},
    {hostname:'127.0.0.1',port:'8858',search:'?dev=1&hd2d=v12',pathname:'/'},
    {hostname:'127.0.0.1',port:'8864',search:'?dev=1&hd2d=v12&x=1',pathname:'/'},
    {hostname:'127.0.0.1',port:'8864',search:'?dev=1&hd2d=v12&dev=1',pathname:'/'},
    {hostname:'127.0.0.1',port:'8864',search:'?dev=1&hd2d=v12&stage=yomi',pathname:'/'},
    {hostname:'127.0.0.1',port:'8864',search:'?hd2d=v12',pathname:'/'},
    {hostname:'127.0.0.1',port:'8864',search:'?dev=1&hd2d=v12&batchC=1',pathname:'/'},
    {hostname:'192.168.50.107',port:'8864',search:'?dev=1&hd2d=v12',pathname:'/'},
    {hostname:'school.example',port:'8864',search:'?dev=1&hd2d=v12',pathname:'/'},
    {hostname:'127.0.0.1',port:'8864',search:'?dev=1&hd2d=v09',pathname:'/'},
    {hostname:'127.0.0.1',port:'8864',search:'?dev=1&hd2d=v10',pathname:'/'},
    {hostname:'127.0.0.1',port:'8864',search:'?dev=1&hd2d=v11',pathname:'/'}
  ];
  for(const loc of negatives){
    assert.equal(gate.hd2dLabVersion(loc),null,JSON.stringify(loc));
    assert.equal(gate.hd2dLateStage(loc),null,JSON.stringify(loc));
    assert.equal(requestsHD2D(loc,gate),true,JSON.stringify(loc));
  }
  assert.equal(gate.isBatchCCandidate({hostname:'127.0.0.1',port:'8864',search:'?dev=1&hd2d=v12&batchC=1'}),false);
  assert.equal(gate.isBatchBCandidate({hostname:'127.0.0.1',port:'8864',search:'?dev=1&hd2d=v12&batchB=1'}),false);
  assert.equal(gate.isBatchECandidate({hostname:'127.0.0.1',port:'8864',search:'?dev=1&hd2d=v12&batchE=1'}),false);
  // S1/S2/S3/S5/S6/S7 gates unchanged
  assert.equal(gate.hd2dLabVersion({hostname:'127.0.0.1',port:'8857',search:'?dev=1&hd2d=v07',pathname:'/'}),'v07');
  assert.equal(gate.hd2dLabVersion({hostname:'127.0.0.1',port:'8858',search:'?dev=1&hd2d=v08',pathname:'/'}),'v08');
  assert.equal(gate.hd2dLabVersion({hostname:'127.0.0.1',port:'8861',search:'?dev=1&hd2d=v09',pathname:'/'}),'v09');
  assert.equal(gate.hd2dLabVersion({hostname:'127.0.0.1',port:'8862',search:'?dev=1&hd2d=v10',pathname:'/'}),'v10');
  assert.equal(gate.hd2dLabVersion({hostname:'127.0.0.1',port:'8863',search:'?dev=1&hd2d=v11',pathname:'/'}),'v11');
  assert.equal(gate.sessionKey({hostname:'127.0.0.1',port:'8863',search:'?dev=1&hd2d=v11',pathname:'/'}),'yokai-hd2d-v11-spirit-ferry-v1');
  assert.equal(gate.sessionKey({hostname:'127.0.0.1',port:'8858',search:'?dev=1&hd2d=v08',pathname:'/'}),'yokai-hd2d-v08-sakura-pass-v1');
});

test('V0.12 yomi lighting profile is dark-ink cold light, distinct and readability-biased, falls back safely',async()=>{
  const c=await import('../js/hd2d/contract.mjs');
  assert.equal(c.visualStyleId('yomi'),'yomi');
  const yomi=c.visualProfile('yomi'),ink=c.visualProfile('ink'),original=c.visualProfile('original'),
    kyoto=c.visualProfile('kyoto'),snow=c.visualProfile('snow'),ferry=c.visualProfile('ferry');
  assert.notDeepEqual(yomi,ink);assert.notDeepEqual(yomi,original);
  assert.notDeepEqual(yomi,kyoto);assert.notDeepEqual(yomi,snow);assert.notDeepEqual(yomi,ferry);
  assert.ok(yomi.key<original.key,'dimmer key keeps the basalt ground dark ink');
  assert.ok(yomi.ambient<original.ambient);
  assert.ok(yomi.lampGain>ink.lampGain,'cold lantern pools pulled forward for readability');
  assert.notEqual(yomi.mist,ink.mist);assert.notEqual(yomi.mist,ferry.mist);
  const lampR=(yomi.lamp>>16)&255,lampB=yomi.lamp&255;
  assert.ok(lampB>lampR,'lamp light is cold (blue-dominant), not warm amber');
  assert.ok(yomi.actorBase[2]>=yomi.actorBase[0],'actor base leans cold blue so actors/warnings stay readable on dark ground');
  assert.equal(c.visualProfile('missing'),original);
  assert.equal(c.K,.60);
});

function labelRenderer(){
  const canvas=()=>{
    const ctx=new Proxy({globalAlpha:1,drawImage(){},createLinearGradient:()=>({addColorStop(){}}),
      createRadialGradient:()=>({addColorStop(){}}),measureText:()=>({width:40})},
      {get:(o,k)=>k==='isContextLost'?o[k]:o[k]??(()=>{})});
    return {width:0,height:0,getContext:()=>ctx,addEventListener(){},ctx};
  };
  const main=canvas(),env={innerWidth:1280,innerHeight:720,devicePixelRatio:1,ART:{},
    UI:{readableFont:()=> '21px serif'},document:{createElement:canvas,addEventListener(){}},
    matchMedia:()=>({matches:false,addEventListener(){}})};
  env.window=env;vm.createContext(env);
  for(const name of ['viewport','renderer'])vm.runInContext(fs.readFileSync('js/'+name+'.js','utf8'),env);
  env.RENDERER.init(main);
  return {env,main};
}

function yomiArt(env){
  const img={naturalWidth:512,naturalHeight:512,src:'yomi.webp'};
  let stamp=0;
  const houses={yomi_pavilion:["pavilion",163],yomi_palace:["palace",200]};
  const art={image:()=>img,terrain:()=>img,terrainStamp:()=>stamp,house:type=>houses[type]};
  env.LATE_STAGE_ART={forStage:stage=>stage==="yomi"?art:null};
  return {art,setStamp:v=>{stamp=v;},houses};
}

test('V0.12 yomi floor publishes 512 tiles from LATE_STAGE_ART only and waits silently while loading',()=>{
  const {env}=labelRenderer(),r=env.RENDERER;
  const {setStamp}=yomiArt(env);
  const chunk={x:0,y:0,w:900,h:600,routeTerrain:2,routeGroundProps:[]};
  const tiles=[];
  const sink={unsupported(reason){assert.fail(reason);},
    tile(key,x,z,size,image,draw,pad){tiles.push({key,x,z,size,pad});draw(env.document.createElement('canvas').getContext('2d'));}};
  r.publishYomiFloor(sink,{left:0,top:0,right:1000,bottom:700},'ground',[chunk]);
  assert.equal(tiles.length,0,'loading art publishes nothing');
  setStamp(42);
  r.publishYomiFloor(sink,{left:0,top:0,right:1000,bottom:700},'ground',[chunk]);
  assert.ok(tiles.length>=4);
  assert.ok(tiles.every(t=>t.key.startsWith('yomi-floor:')&&t.size===512&&t.pad===12));
});

test('V0.12 yomi house and prop publishers keep foot anchors, kinds, occlusion alpha and blood-moon parity',()=>{
  const {env}=labelRenderer(),r=env.RENDERER;

  const {art}=yomiArt(env);
  const houseImg={naturalWidth:200,naturalHeight:300};
  let houseReady=true;
  art.image=role=>houseReady?houseImg:null;
  const sprites=[],shadows=[];
  const sink={shadow(...a){shadows.push(a);},sprite(...a){sprites.push(a);},unsupported(){}};
  const placed=r.publishYomiHouse(sink,{bType:'yomi_pavilion',x:400,y:200});
  assert.equal(placed.title,'黃泉亭');
  assert.equal(placed.foot,248);
  assert.equal(placed.bw,163);
  assert.equal(Math.round(placed.bh),245); // 163 * 300/200 = 244.5
  const row=sprites.at(-1);
  assert.equal(row[1],400);assert.equal(row[2],248);assert.equal(row[3],248);
  assert.equal(row[4],houseImg);
  assert.equal(row[6].kind,'building');
  assert.equal(row[6].key.startsWith('pavilion:'),true);
  assert.equal(shadows.length,1);
  assert.equal(r.publishYomiHouse(sink,{bType:'unknown_house',x:0,y:0}),null);
  houseReady=false;
  const pending=r.publishYomiHouse(sink,{bType:'yomi_palace',x:400,y:200});
  assert.equal(pending.pending,true);
  assert.equal(pending.title,'黃泉御殿');
  assert.equal(pending.bw,200);
  houseReady=true;
  // lantern post and brazier feed the shared prop_lantern glow hook + point lights
  for(const kind of ['yomi-lantern-post','yomi-brazier']){
    assert.equal(r.yomiLanternProp({kind}),true,kind);
    assert.equal(r.publishYomiProp(sink,{kind,x:300,y:500,width:51},null,null),true);
    const lrow=sprites.at(-1);
    assert.equal(lrow[6].kind,'scenery');
    assert.ok(lrow[6].key.startsWith('prop_lantern:'));
    assert.equal(lrow[6].alpha,1);
    assert.equal(lrow[5].dw,51);
  }
  assert.equal(r.yomiLanternProp({kind:'yomi-boulder'}),false);
  // tall yomi prop (width>=100, like the torii) occludes viewer behind -> .36, answer pad -> .16
  art.image=()=>({naturalWidth:200,naturalHeight:600});
  const torii={kind:'yomi-torii',x:600,y:800,width:282};
  assert.equal(r.publishYomiProp(sink,torii,{x:610,y:700},null),true);
  assert.equal(sprites.at(-1)[6].alpha,.36);
  assert.equal(r.publishYomiProp(sink,torii,{x:610,y:700},null,[{x:600,y:760}]),true);
  assert.equal(sprites.at(-1)[6].alpha,.16);
  // blood moon keeps the Canvas direct-draw rule: .48 * dawn fade, never occluded/dimmed by pads
  const moon={kind:'yomi-moon',x:598,y:900,width:370};
  assert.equal(r.publishYomiProp(sink,moon,{x:610,y:700},null,[{x:598,y:860}]),true);
  assert.equal(sprites.at(-1)[6].alpha,.48);
  assert.equal(sprites.at(-1)[3],moon.y-100000,'moon sorts behind all actors like the Canvas backdrop draw');
  assert.equal(r.publishYomiProp(sink,moon,null,null,null,.5),true);
  assert.equal(sprites.at(-1)[6].alpha,.24);
  const spriteCount=sprites.length;
  assert.equal(r.publishYomiProp(sink,moon,null,null,null,0),true);
  assert.equal(sprites.length,spriteCount,'fully faded moon publishes nothing');
  // narrow short prop never occludes even with a viewer behind it
  art.image=()=>({naturalWidth:200,naturalHeight:200});
  assert.equal(r.publishYomiProp(sink,{kind:'yomi-boulder',x:600,y:800,width:66},{x:610,y:700},null),true);
  assert.equal(sprites.at(-1)[6].alpha,1);
  assert.equal(r.publishYomiProp(sink,{kind:'ferry-bollards',x:0,y:0,width:50},null,null),false);
  assert.equal(r.publishYomiProp(sink,{kind:'snow-stone-lantern',x:0,y:0,width:50},null,null),false);
});

test('V0.12 game and runtime wire the yomi branch without touching S1/S2/S3/S5/S6/S7 or the shared hazard warning path',()=>{
  const game=fs.readFileSync('js/game.js','utf8');
  assert.match(game,/hdLab==="v12" \? "yomi"/);
  assert.match(game,/STAGE\.id==='yomi'\) RENDERER\.publishYomiFloor/);
  assert.match(game,/STAGE\.id==='yomi' && actor\.house/);
  assert.match(game,/yomi-sign:/);
  assert.match(game,/STAGE\.id==='yomi' && actor\.routeProp/);
  assert.match(game,/yomiLanterns/);
  // blood moon: spatial yomi publishes it as an actor; Canvas keeps the direct draw
  assert.match(game,/actor\.routeProp\.kind === "yomi-moon" \? 1 - victoryDawn\(\) : 1/);
  assert.doesNotMatch(game,/if \(prop\.kind === "yomi-moon".*RENDERER\.drawRouteProp/);
  assert.match(game,/1 - victoryDawn\(\)/);
  // prior late-stage branches intact
  assert.match(game,/publishFerryFloor/);
  assert.match(game,/publishSnowFloor/);
  assert.match(game,/publishKyotoFloor/);
  assert.match(game,/publishSakuraFloor/);
  assert.match(game,/publishPortFloor/);
  // danger hints keep the shared spatial warning publication (no yomi special case)
  assert.match(game,/drawBossHazard\(h,e,groundWarning \? "ground" : h.kind==="slam"\?"spatial-ground":undefined\)/);
  const runtime=fs.readFileSync('js/hd2d/runtime.mjs','utf8');
  assert.match(runtime,/stageRenderProfile\(stage\)/);
  assert.match(runtime,/v12-s8-yomi/);
  assert.match(runtime,/meta\.visualStyle='yomi'/);
  const entry=fs.readFileSync('js/hd2d-entry.mjs','utf8');
  assert.match(entry,/import\(.*runtime.mjs/);
});

test('S8 R2 opt-in candidate: yomi-r2 cold/warm profile, default parity, house localFade, moon compensation, warning wiring',async()=>{
  const c=await import('../js/hd2d/contract.mjs');
  const yomi=c.visualProfile('yomi'),r2=c.visualProfile('yomi-r2');
  assert.equal(c.visualStyleId('yomi-r2'),'yomi-r2');
  assert.notDeepEqual(r2,yomi);
  // default yomi profile untouched
  assert.equal(yomi.key,.9);assert.equal(yomi.lampGain,1.35);assert.deepEqual([...yomi.actorBase],[.78,.84,.98]);
  // cold/warm split: lamp posts stay cold (blue-dominant), courier light turns warm (red-dominant)
  assert.ok((r2.lamp&255)>((r2.lamp>>16)&255),'r2 lamp posts remain cold');
  assert.ok(((r2.courier>>16)&255)>(r2.courier&255),'r2 courier light is warm');
  assert.ok(r2.lampGain<yomi.lampGain,'r2 cold pools less washed');
  assert.ok(r2.ground<yomi.ground,'r2 dark-ink ground is deeper');
  assert.ok(r2.actorBase[0]>yomi.actorBase[0]&&r2.actorBase[2]>=yomi.actorBase[2],'r2 actor base brighter for silhouette on dark ground');
  assert.equal(c.K,.60);
  const {env}=labelRenderer(),r=env.RENDERER;

  const {art}=yomiArt(env);
  const houseImg={naturalWidth:200,naturalHeight:300};
  art.image=()=>houseImg;
  const sprites=[],shadows=[];
  const sink={shadow(...a){shadows.push(a);},sprite(...a){sprites.push(a);},unsupported(){}};
  const house={bType:'yomi_pavilion',x:400,y:200};
  // default: single shadow, no localFade options (original v12 parity)
  const placedDefault=r.publishYomiHouse(sink,house,{x:400,y:178});
  assert.equal(placedDefault.localFade,undefined);
  assert.equal(sprites.at(-1)[6].localFade,undefined);
  assert.equal(shadows.length,1);
  // candidate + viewer behind: localFade punch + second grounding shadow
  const placedR2=r.publishYomiHouse(sink,house,{x:400,y:178},{candidate:true});
  assert.equal(shadows.length,3,'candidate adds one tighter grounding shadow');
  assert.ok(placedR2.localFade&&placedR2.localFade.strength>0);
  assert.equal(sprites.at(-1)[6].localFade,placedR2.localFade);
  // blood moon: default .48, candidate .58 (HD dimming compensation), sort depth unchanged
  const moon={kind:'yomi-moon',x:598,y:900,width:370};
  r.publishYomiProp(sink,moon,null,null,null,1);
  assert.equal(sprites.at(-1)[6].alpha,.48);
  assert.equal(sprites.at(-1)[3],moon.y-100000);
  r.publishYomiProp(sink,moon,null,null,null,1,{candidate:true});
  assert.equal(sprites.at(-1)[6].alpha,.58);
  assert.equal(sprites.at(-1)[3],moon.y-100000,'candidate keeps the moon backdrop sort depth');
  r.publishYomiProp(sink,moon,null,null,null,.5,{candidate:true});
  assert.equal(sprites.at(-1)[6].alpha,.29);
  // wiring: opt-in getter/panel/profile + lateStage ground raster, default oracle preserved
  const runtime=fs.readFileSync('js/hd2d/runtime.mjs','utf8');
  assert.match(runtime,/get yomiR2Candidate/);
  assert.match(runtime,/#hd2d-yomi-candidate/);
  assert.match(runtime,/yomiCandidate:yomiCandidateInput/);
  assert.match(runtime,/meta\.visualStyle='yomi-r2'/);
  assert.match(runtime,/meta\.visualStyle='yomi';/);
  const game=fs.readFileSync('js/game.js','utf8');
  assert.match(game,/yomiR2Candidate === true/);
  assert.match(game,/const groundWarning = isStageLabRasterHazard\(h\) && !h\.bossMechanicsCandidate/);
  assert.match(game,/drawBossHazard\(h,e,groundWarning \? "ground" : h.kind==="slam"\?"spatial-ground":undefined\)/);
  assert.match(game,/publishYomiHouse\(spatial, actor\.house, P,/);
  // R3 per-lamp candidate: only yomi braziers flagged warm, only under the
  // R2 candidate; world lamps take the warm courier hue for flagged points
  // and the cold palette lamp color for every other point.
  assert.match(game,/warm: spatial\.yomiR2Candidate === true && p\.kind === 'yomi-brazier'/);
  assert.match(game,/lamps:lights\.map\(l=>\(\{x:l\.x,z:l\.y,warm:l\.warm===true\}\)\)/);
  const world=fs.readFileSync('js/hd2d/world.mjs','utf8');
  assert.match(world,/lamp\.color\.setHex\(point\.warm===true \? palette\.courier : palette\.lamp\)/);
});
