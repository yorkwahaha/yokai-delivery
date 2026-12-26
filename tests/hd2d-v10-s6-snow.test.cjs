'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');

test('V0.10 S6 adapter enables snow-temple (ferry in V0.11 S7, yomi in V0.12 S8)',()=>{
  const gate=require('../js/dev-mode.js');
  const adapters=gate.HD2D_LATE_STAGE_ADAPTERS;
  assert.deepEqual(Object.keys(adapters),['hyakki-kyoto','snow-temple','spirit-ferry','yomi']);
  assert.equal(adapters['snow-temple'].enabled,true);
  assert.equal(adapters['hyakki-kyoto'].enabled,true);
  assert.equal(adapters['spirit-ferry'].enabled,true);
  assert.equal(adapters.yomi.enabled,true); // enabled separately in V0.12 S8
  assert.equal(new Set(Object.values(adapters).map(a=>a.version)).size,4);
  assert.equal(new Set(Object.values(adapters).map(a=>a.port)).size,4);
  assert.equal(new Set(Object.values(adapters).map(a=>a.storageKey)).size,4);
  assert.equal(adapters['snow-temple'].storageKey,'yokai-hd2d-v10-snow-temple-v1');
  assert.equal(adapters['snow-temple'].port,'8862');
});

test('M6-NIGHT-DEVICE P1: snow-temple exact perf=1 combo keeps adapter key; wrong port/LAN/duplicate/extra params rejected',async()=>{
  const gate=require('../js/dev-mode.js'),{shouldUseHD2D}=await import('../js/hd2d-entry.mjs');
  const perf={hostname:'127.0.0.1',port:'8862',search:'?dev=1&hd2d=v10&perf=1',pathname:'/'};
  assert.equal(gate.hd2dLabVersion(perf),'v10');
  assert.equal(gate.hd2dLateStage(perf).stage,'snow-temple');
  assert.equal(shouldUseHD2D(perf,gate),true);
  assert.equal(gate.sessionKey(perf),'yokai-hd2d-v10-snow-temple-v1');
  assert.notEqual(gate.sessionKey(perf),gate.OFFICIAL_KEY);
  assert.notEqual(gate.sessionKey(perf),gate.DEV_KEY);
  const negatives=[
    {hostname:'127.0.0.1',port:'8861',search:'?dev=1&hd2d=v10&perf=1',pathname:'/'},
    {hostname:'192.168.50.107',port:'8862',search:'?dev=1&hd2d=v10&perf=1',pathname:'/'},
    {hostname:'127.0.0.1',port:'8862',search:'?dev=1&hd2d=v10&perf=0',pathname:'/'},
    {hostname:'127.0.0.1',port:'8862',search:'?dev=1&hd2d=v10&perf=1&perf=1',pathname:'/'},
    {hostname:'127.0.0.1',port:'8862',search:'?dev=1&hd2d=v10&perf=1&x=1',pathname:'/'},
    {hostname:'127.0.0.1',port:'8862',search:'?dev=1&dev=1&hd2d=v10&perf=1',pathname:'/'},
  ];
  for(const loc of negatives){
    assert.equal(gate.hd2dLabVersion(loc),null,JSON.stringify(loc));
    assert.equal(gate.hd2dLateStage(loc),null,JSON.stringify(loc));
  }
});

test('V0.10 snow-temple gate is exact loopback DEV on 8862 and never public or S1/S2 batch',async()=>{
  const gate=require('../js/dev-mode.js'),{shouldUseHD2D}=await import('../js/hd2d-entry.mjs');
  const nodes=[{id:'snow-temple',type:'stage'},{id:'hyakki-kyoto',type:'stage'},{id:'night-town',type:'stage'}];
  const enabled={hostname:'127.0.0.1',port:'8862',search:'?dev=1&hd2d=v10',pathname:'/'};
  assert.equal(gate.hd2dLabVersion(enabled),'v10');
  assert.equal(gate.hd2dLateStage(enabled).stage,'snow-temple');
  assert.equal(shouldUseHD2D(enabled,gate),true);
  assert.equal(gate.isPublicHD2D(enabled),false);
  assert.equal(gate.sessionKey(enabled),'yokai-hd2d-v10-snow-temple-v1');
  assert.notEqual(gate.sessionKey(enabled),gate.OFFICIAL_KEY);
  assert.notEqual(gate.sessionKey(enabled),gate.DEV_KEY);
  assert.equal(gate.requestedStage(enabled,nodes),'snow-temple');
  assert.equal(gate.isDevMode(enabled),true);
  const negatives=[
    {hostname:'127.0.0.1',port:'8861',search:'?dev=1&hd2d=v10',pathname:'/'},
    {hostname:'127.0.0.1',port:'8857',search:'?dev=1&hd2d=v10',pathname:'/'},
    {hostname:'127.0.0.1',port:'8858',search:'?dev=1&hd2d=v10',pathname:'/'},
    {hostname:'127.0.0.1',port:'8862',search:'?dev=1&hd2d=v10&x=1',pathname:'/'},
    {hostname:'127.0.0.1',port:'8862',search:'?dev=1&hd2d=v10&dev=1',pathname:'/'},
    {hostname:'127.0.0.1',port:'8862',search:'?dev=1&hd2d=v10&stage=snow-temple',pathname:'/'},
    {hostname:'127.0.0.1',port:'8862',search:'?hd2d=v10',pathname:'/'},
    {hostname:'127.0.0.1',port:'8862',search:'?dev=1&hd2d=v10&batchC=1',pathname:'/'},
    {hostname:'192.168.50.107',port:'8862',search:'?dev=1&hd2d=v10',pathname:'/'},
    {hostname:'school.example',port:'8862',search:'?dev=1&hd2d=v10',pathname:'/'},
    {hostname:'127.0.0.1',port:'8862',search:'?dev=1&hd2d=v09',pathname:'/'},
    {hostname:'127.0.0.1',port:'8862',search:'?dev=1&hd2d=v11',pathname:'/'},
    {hostname:'127.0.0.1',port:'8861',search:'?dev=1&hd2d=v12',pathname:'/'}
  ];
  for(const loc of negatives){
    assert.equal(gate.hd2dLabVersion(loc),null,JSON.stringify(loc));
    assert.equal(gate.hd2dLateStage(loc),null,JSON.stringify(loc));
    assert.equal(shouldUseHD2D(loc,gate),gate.isPublicHD2D(loc),JSON.stringify(loc));
  }
  assert.equal(gate.isBatchCCandidate({hostname:'127.0.0.1',port:'8862',search:'?dev=1&hd2d=v10&batchC=1'}),false);
  assert.equal(gate.isBatchBCandidate({hostname:'127.0.0.1',port:'8862',search:'?dev=1&hd2d=v10&batchB=1'}),false);
  // S1/S2/S3/S5 gates unchanged
  assert.equal(gate.hd2dLabVersion({hostname:'127.0.0.1',port:'8857',search:'?dev=1&hd2d=v07',pathname:'/'}),'v07');
  assert.equal(gate.hd2dLabVersion({hostname:'127.0.0.1',port:'8858',search:'?dev=1&hd2d=v08',pathname:'/'}),'v08');
  assert.equal(gate.hd2dLabVersion({hostname:'127.0.0.1',port:'8861',search:'?dev=1&hd2d=v09',pathname:'/'}),'v09');
  assert.equal(gate.sessionKey({hostname:'127.0.0.1',port:'8861',search:'?dev=1&hd2d=v09',pathname:'/'}),'yokai-hd2d-v09-hyakki-kyoto-v1');
  assert.equal(gate.sessionKey({hostname:'127.0.0.1',port:'8858',search:'?dev=1&hd2d=v08',pathname:'/'}),'yokai-hd2d-v08-sakura-pass-v1');
});

test('V0.10 snow lighting profile is cool/daylit with warm lantern gain and falls back safely',async()=>{
  const c=await import('../js/hd2d/contract.mjs');
  assert.equal(c.visualStyleId('snow'),'snow');
  const snow=c.visualProfile('snow'),ink=c.visualProfile('ink'),original=c.visualProfile('original'),kyoto=c.visualProfile('kyoto');
  assert.notDeepEqual(snow,ink);assert.notDeepEqual(snow,original);assert.notDeepEqual(snow,kyoto);
  assert.ok(snow.lampGain>ink.lampGain);
  assert.ok(snow.key<original.key,'dimmer cool key keeps white skills legible on bright snow');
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

test('V0.10 snow floor publishes 512 tiles from snow art only and waits silently while loading',()=>{
  const {env}=labelRenderer(),r=env.RENDERER;
  const img={naturalWidth:512,naturalHeight:512,src:'snow.webp'};
  let stamp=0;
  env.SNOW_TEMPLE_ART={image:()=>img,terrain:()=>img,terrainStamp:()=>stamp};
  const chunk={x:0,y:0,w:900,h:600,routeTerrain:2,routeGroundProps:[]};
  const tiles=[];
  const sink={unsupported(reason){assert.fail(reason);},
    tile(key,x,z,size,image,draw,pad){tiles.push({key,x,z,size,pad});draw(env.document.createElement('canvas').getContext('2d'));}};
  r.publishSnowFloor(sink,{left:0,top:0,right:1000,bottom:700},'ground',[chunk]);
  assert.equal(tiles.length,0,'loading art publishes nothing');
  stamp=127;
  r.publishSnowFloor(sink,{left:0,top:0,right:1000,bottom:700},'ground',[chunk]);
  assert.ok(tiles.length>=4);
  assert.ok(tiles.every(t=>t.key.startsWith('snow-floor:')&&t.size===512&&t.pad===12));
});

test('V0.10 snow house and prop publishers keep foot anchors, kinds and occlusion alpha parity',()=>{
  const {env}=labelRenderer(),r=env.RENDERER;
  env.VIEWPORT.setTiltScale(.60);
  const houseImg={naturalWidth:200,naturalHeight:300};
  let houseReady=true;
  env.SNOW_TEMPLE_ART={image:role=>houseReady?houseImg:null,
    terrain:()=>houseImg,terrainStamp:()=>127};
  const sprites=[],shadows=[];
  const sink={shadow(...a){shadows.push(a);},sprite(...a){sprites.push(a);},unsupported(){}};
  const placed=r.publishSnowHouse(sink,{bType:'snow_temple',x:400,y:200});
  assert.equal(placed.title,'山寺');
  assert.equal(placed.foot,248);
  assert.equal(placed.bw,145);
  assert.equal(Math.round(placed.bh),218); // 145 * 300/200 = 217.5
  const row=sprites.at(-1);
  assert.equal(row[1],400);assert.equal(row[2],248);assert.equal(row[3],248);
  assert.equal(row[4],houseImg);
  assert.equal(row[6].kind,'building');
  assert.equal(row[6].key.startsWith('temple:'),true);
  assert.equal(shadows.length,1);
  houseReady=false;
  const pending=r.publishSnowHouse(sink,{bType:'snow_shrine',x:400,y:200});
  assert.equal(pending.pending,true);
  assert.equal(pending.title,'雪燈神社');
  houseReady=true;
  // both lantern kinds feed the shared prop_lantern glow hook
  for(const kind of ['snow-stone-lantern','snow-paper-lantern']){
    assert.equal(r.snowLanternProp({kind}),true,kind);
    assert.equal(r.publishSnowProp(sink,{kind,x:300,y:500,width:45},null,null),true);
    const lrow=sprites.at(-1);
    assert.equal(lrow[6].kind,'scenery');
    assert.ok(lrow[6].key.startsWith('prop_lantern:'));
    assert.equal(lrow[6].alpha,1);
    assert.equal(lrow[5].dw,45);
  }
  assert.equal(r.snowLanternProp({kind:'snow-pine'}),false);
  // tall octagonal shrine occludes a viewer behind it -> .36, and an answer pad -> .16
  env.SNOW_TEMPLE_ART.image=()=>({naturalWidth:200,naturalHeight:600});
  const shrine={kind:'snow-octagonal-shrine',x:600,y:800,width:94};
  assert.equal(r.publishSnowProp(sink,shrine,{x:610,y:700},null),true);
  assert.equal(sprites.at(-1)[6].alpha,.36);
  assert.equal(r.publishSnowProp(sink,shrine,{x:610,y:700},null,[{x:600,y:760}]),true);
  assert.equal(sprites.at(-1)[6].alpha,.16);
  assert.equal(r.publishSnowProp(sink,{kind:'kyoto-stone-lantern',x:0,y:0,width:50},null,null),false);
});

test('V0.10 game and runtime wire the snow-temple branch without touching S1/S2/S3/S5 branches',()=>{
  const game=fs.readFileSync('js/game.js','utf8');
  assert.match(game,/hdLab==="v10" \? "snow-temple"/);
  assert.match(game,/STAGE\.id==='snow-temple'\) RENDERER\.publishSnowFloor/);
  assert.match(game,/STAGE\.id==='snow-temple' && actor\.house/);
  assert.match(game,/snow-sign:/);
  assert.match(game,/STAGE\.id==='snow-temple' && actor\.routeProp/);
  assert.match(game,/snowLanterns/);
  // existing low-cost Canvas snow weather also runs in spatial mode for this stage only
  assert.match(game,/!spatial \|\| STAGE\.id==='rain-port' \|\| STAGE\.id==='snow-temple'/);
  assert.match(game,/publishKyotoFloor/);
  assert.match(game,/publishSakuraFloor/);
  assert.match(game,/publishPortFloor/);
  const runtime=fs.readFileSync('js/hd2d/runtime.mjs','utf8');
  assert.match(runtime,/snowReview\?stage==='snow-temple'/);
  assert.match(runtime,/v10-s6-snow/);
  assert.match(runtime,/meta\.visualStyle='snow'/);
  const entry=fs.readFileSync('js/hd2d-entry.mjs','utf8');
  assert.match(entry,/lab==='v10'/);
});

test('S6 R2 candidate is opt-in only: snow-r2 profile, house localFade, torii wide fade, lantern shadow, ice ground warning',async()=>{
  const c=await import('../js/hd2d/contract.mjs');
  const snow=c.visualProfile('snow'),r2=c.visualProfile('snow-r2');
  assert.equal(c.visualStyleId('snow-r2'),'snow-r2');
  assert.notDeepEqual(r2,snow);
  assert.ok(r2.key<snow.key && r2.ambient<snow.ambient && r2.lampGain<snow.lampGain, 'R2 dims bright snow toward Canvas');
  assert.ok(r2.lampGain>1, 'warm lantern pools remain');
  assert.equal(c.visualProfile('snow'),snow,'original snow profile untouched');
  assert.equal(c.K,.60);
  const {env}=labelRenderer(),r=env.RENDERER;
  env.VIEWPORT.setTiltScale(.60);
  env.SNOW_TEMPLE_ART={image:()=>({naturalWidth:200,naturalHeight:300}),terrain:()=>null,terrainStamp:()=>127};
  const sprites=[],shadows=[];
  const sink={shadow(...a){shadows.push(a);},sprite(...a){sprites.push(a);},unsupported(){}};
  // default: no viewer/candidate -> single shadow, no localFade (original v10)
  const base=r.publishSnowHouse(sink,{bType:'snow_temple',x:400,y:200});
  assert.equal(base.localFade,undefined);
  assert.equal(shadows.length,1);
  assert.equal(sprites.at(-1)[6].localFade,undefined);
  // candidate + viewer behind temple eaves (north of foot) -> localFade punch + double shadow
  const behind={x:400,y:200}; // foot=248, behind distance 48*.6=28.8 within house height
  const cand=r.publishSnowHouse(sink,{bType:'snow_temple',x:400,y:200},behind,{candidate:true});
  assert.ok(cand.localFade && cand.localFade.strength>0, 'localFade strength > 0');
  assert.equal(shadows.length,3, 'candidate adds grounding shadow');
  assert.equal(sprites.at(-1)[6].localFade,cand.localFade);
  // candidate but viewer far south (not behind) -> no fade
  const front=r.publishSnowHouse(sink,{bType:'snow_temple',x:400,y:200},{x:400,y:600},{candidate:true});
  assert.equal(front.localFade,null);
  // torii gate: default alpha 1 even with viewer behind; wideFade -> .36
  env.SNOW_TEMPLE_ART.image=()=>({naturalWidth:600,naturalHeight:200});
  const torii={kind:'snow-torii',x:600,y:800,width:126};
  assert.equal(r.publishSnowProp(sink,torii,{x:610,y:760},null),true);
  assert.equal(sprites.at(-1)[6].alpha,1);
  assert.equal(r.publishSnowProp(sink,torii,{x:610,y:760},null,null,{wideFade:true}),true);
  assert.equal(sprites.at(-1)[6].alpha,.36);
  // stone lantern: default no shadow; candidate adds tight grounding shadow
  const shadowCount=shadows.length;
  env.SNOW_TEMPLE_ART.image=()=>({naturalWidth:100,naturalHeight:150});
  const lantern={kind:'snow-stone-lantern',x:300,y:500,width:45};
  assert.equal(r.publishSnowProp(sink,lantern,null,null),true);
  assert.equal(shadows.length,shadowCount,'default lantern has no added shadow');
  assert.equal(r.publishSnowProp(sink,lantern,null,null,null,{candidate:true}),true);
  assert.equal(shadows.length,shadowCount+1,'candidate lantern grounding shadow');
  // wiring: panel select (snowReview only), sink getter, meta style, summary field, game passes + ground pass
  const runtime=fs.readFileSync('js/hd2d/runtime.mjs','utf8');
  assert.match(runtime,/id="hd2d-snow-candidate"/);
  assert.match(runtime,/get snowR2Candidate/);
  assert.match(runtime,/snowCandidate:snowCandidateInput/);
  assert.match(runtime,/meta\.visualStyle='snow-r2'/);
  const game=fs.readFileSync('js/game.js','utf8');
  assert.match(game,/publishSnowHouse\(spatial, actor\.house, P,/);
  assert.match(game,/snowR2Candidate === true/);
  assert.match(game,/spatial\.snowR2Candidate === true && h\.kind==="snowTemple"\) drawBossHazard\(h,e,"ground"\)/);
});
