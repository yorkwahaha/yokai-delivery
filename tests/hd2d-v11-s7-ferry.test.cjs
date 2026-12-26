'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');

test('V0.11 S7 adapter enables spirit-ferry (yomi enabled separately in V0.12 S8)',()=>{
  const gate=require('../js/dev-mode.js');
  const adapters=gate.HD2D_LATE_STAGE_ADAPTERS;
  assert.deepEqual(Object.keys(adapters),['hyakki-kyoto','snow-temple','spirit-ferry','yomi']);
  assert.equal(adapters['spirit-ferry'].enabled,true);
  assert.equal(adapters['hyakki-kyoto'].enabled,true);
  assert.equal(adapters['snow-temple'].enabled,true);
  assert.equal(adapters.yomi.enabled,true); // enabled separately in V0.12 S8
  assert.equal(new Set(Object.values(adapters).map(a=>a.version)).size,4);
  assert.equal(new Set(Object.values(adapters).map(a=>a.port)).size,4);
  assert.equal(new Set(Object.values(adapters).map(a=>a.storageKey)).size,4);
  assert.equal(adapters['spirit-ferry'].storageKey,'yokai-hd2d-v11-spirit-ferry-v1');
  assert.equal(adapters['spirit-ferry'].port,'8863');
});

test('M6-NIGHT-DEVICE P1: spirit-ferry exact perf=1 combo keeps adapter key; wrong port/LAN/duplicate/extra params rejected',async()=>{
  const gate=require('../js/dev-mode.js'),{shouldUseHD2D}=await import('../js/hd2d-entry.mjs');
  const perf={hostname:'127.0.0.1',port:'8863',search:'?dev=1&hd2d=v11&perf=1',pathname:'/'};
  assert.equal(gate.hd2dLabVersion(perf),'v11');
  assert.equal(gate.hd2dLateStage(perf).stage,'spirit-ferry');
  assert.equal(shouldUseHD2D(perf,gate),true);
  assert.equal(gate.sessionKey(perf),'yokai-hd2d-v11-spirit-ferry-v1');
  assert.notEqual(gate.sessionKey(perf),gate.OFFICIAL_KEY);
  assert.notEqual(gate.sessionKey(perf),gate.DEV_KEY);
  const negatives=[
    {hostname:'127.0.0.1',port:'8862',search:'?dev=1&hd2d=v11&perf=1',pathname:'/'},
    {hostname:'192.168.50.107',port:'8863',search:'?dev=1&hd2d=v11&perf=1',pathname:'/'},
    {hostname:'127.0.0.1',port:'8863',search:'?dev=1&hd2d=v11&perf=0',pathname:'/'},
    {hostname:'127.0.0.1',port:'8863',search:'?dev=1&hd2d=v11&perf=1&perf=1',pathname:'/'},
    {hostname:'127.0.0.1',port:'8863',search:'?dev=1&hd2d=v11&perf=1&x=1',pathname:'/'},
    {hostname:'127.0.0.1',port:'8863',search:'?dev=1&dev=1&hd2d=v11&perf=1',pathname:'/'},
  ];
  for(const loc of negatives){
    assert.equal(gate.hd2dLabVersion(loc),null,JSON.stringify(loc));
    assert.equal(gate.hd2dLateStage(loc),null,JSON.stringify(loc));
  }
});

test('V0.11 spirit-ferry gate is exact loopback DEV on 8863 and never public or S1/S2 batch',async()=>{
  const gate=require('../js/dev-mode.js'),{shouldUseHD2D}=await import('../js/hd2d-entry.mjs');
  const nodes=[{id:'spirit-ferry',type:'stage'},{id:'snow-temple',type:'stage'},{id:'night-town',type:'stage'}];
  const enabled={hostname:'127.0.0.1',port:'8863',search:'?dev=1&hd2d=v11',pathname:'/'};
  assert.equal(gate.hd2dLabVersion(enabled),'v11');
  assert.equal(gate.hd2dLateStage(enabled).stage,'spirit-ferry');
  assert.equal(shouldUseHD2D(enabled,gate),true);
  assert.equal(gate.isPublicHD2D(enabled),false);
  assert.equal(gate.sessionKey(enabled),'yokai-hd2d-v11-spirit-ferry-v1');
  assert.notEqual(gate.sessionKey(enabled),gate.OFFICIAL_KEY);
  assert.notEqual(gate.sessionKey(enabled),gate.DEV_KEY);
  assert.equal(gate.requestedStage(enabled,nodes),'spirit-ferry');
  assert.equal(gate.isDevMode(enabled),true);
  const negatives=[
    {hostname:'127.0.0.1',port:'8861',search:'?dev=1&hd2d=v11',pathname:'/'},
    {hostname:'127.0.0.1',port:'8862',search:'?dev=1&hd2d=v11',pathname:'/'},
    {hostname:'127.0.0.1',port:'8857',search:'?dev=1&hd2d=v11',pathname:'/'},
    {hostname:'127.0.0.1',port:'8858',search:'?dev=1&hd2d=v11',pathname:'/'},
    {hostname:'127.0.0.1',port:'8863',search:'?dev=1&hd2d=v11&x=1',pathname:'/'},
    {hostname:'127.0.0.1',port:'8863',search:'?dev=1&hd2d=v11&dev=1',pathname:'/'},
    {hostname:'127.0.0.1',port:'8863',search:'?dev=1&hd2d=v11&stage=spirit-ferry',pathname:'/'},
    {hostname:'127.0.0.1',port:'8863',search:'?hd2d=v11',pathname:'/'},
    {hostname:'127.0.0.1',port:'8863',search:'?dev=1&hd2d=v11&batchC=1',pathname:'/'},
    {hostname:'192.168.50.107',port:'8863',search:'?dev=1&hd2d=v11',pathname:'/'},
    {hostname:'school.example',port:'8863',search:'?dev=1&hd2d=v11',pathname:'/'},
    {hostname:'127.0.0.1',port:'8863',search:'?dev=1&hd2d=v09',pathname:'/'},
    {hostname:'127.0.0.1',port:'8863',search:'?dev=1&hd2d=v10',pathname:'/'},
    {hostname:'127.0.0.1',port:'8861',search:'?dev=1&hd2d=v12',pathname:'/'},
    {hostname:'127.0.0.1',port:'8863',search:'?dev=1&hd2d=v12',pathname:'/'}
  ];
  for(const loc of negatives){
    assert.equal(gate.hd2dLabVersion(loc),null,JSON.stringify(loc));
    assert.equal(gate.hd2dLateStage(loc),null,JSON.stringify(loc));
    assert.equal(shouldUseHD2D(loc,gate),gate.isPublicHD2D(loc),JSON.stringify(loc));
  }
  assert.equal(gate.isBatchCCandidate({hostname:'127.0.0.1',port:'8863',search:'?dev=1&hd2d=v11&batchC=1'}),false);
  assert.equal(gate.isBatchBCandidate({hostname:'127.0.0.1',port:'8863',search:'?dev=1&hd2d=v11&batchB=1'}),false);
  assert.equal(gate.isBatchECandidate({hostname:'127.0.0.1',port:'8863',search:'?dev=1&hd2d=v11&batchE=1'}),false);
  // S1/S2/S3/S5/S6 gates unchanged
  assert.equal(gate.hd2dLabVersion({hostname:'127.0.0.1',port:'8857',search:'?dev=1&hd2d=v07',pathname:'/'}),'v07');
  assert.equal(gate.hd2dLabVersion({hostname:'127.0.0.1',port:'8858',search:'?dev=1&hd2d=v08',pathname:'/'}),'v08');
  assert.equal(gate.hd2dLabVersion({hostname:'127.0.0.1',port:'8861',search:'?dev=1&hd2d=v09',pathname:'/'}),'v09');
  assert.equal(gate.hd2dLabVersion({hostname:'127.0.0.1',port:'8862',search:'?dev=1&hd2d=v10',pathname:'/'}),'v10');
  assert.equal(gate.sessionKey({hostname:'127.0.0.1',port:'8862',search:'?dev=1&hd2d=v10',pathname:'/'}),'yokai-hd2d-v10-snow-temple-v1');
  assert.equal(gate.sessionKey({hostname:'127.0.0.1',port:'8858',search:'?dev=1&hd2d=v08',pathname:'/'}),'yokai-hd2d-v08-sakura-pass-v1');
});

test('V0.11 ferry lighting profile is ghost-mist distinct with warm spirit-lantern gain and falls back safely',async()=>{
  const c=await import('../js/hd2d/contract.mjs');
  assert.equal(c.visualStyleId('ferry'),'ferry');
  const ferry=c.visualProfile('ferry'),ink=c.visualProfile('ink'),original=c.visualProfile('original'),
    kyoto=c.visualProfile('kyoto'),snow=c.visualProfile('snow');
  assert.notDeepEqual(ferry,ink);assert.notDeepEqual(ferry,original);
  assert.notDeepEqual(ferry,kyoto);assert.notDeepEqual(ferry,snow);
  assert.ok(ferry.lampGain>ink.lampGain);
  assert.notEqual(ferry.mist,ink.mist);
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

function ferryArt(env){
  const img={naturalWidth:512,naturalHeight:512,src:'ferry.webp'};
  let stamp=0;
  const houses={ferry_ticket:["ticket-pavilion",172],ferry_mail:["postal-shop",169],
    ferry_shelter:["river-shrine",151],ferry_boathouse:["boathouse",165],ferry_inn:["dockside-inn",174]};
  const art={image:()=>img,terrain:()=>img,terrainStamp:()=>stamp,house:type=>houses[type]};
  env.LATE_STAGE_ART={forStage:stage=>stage==="spirit-ferry"?art:null};
  return {art,setStamp:v=>{stamp=v;},houses};
}

test('V0.11 ferry floor publishes 512 tiles from LATE_STAGE_ART only and waits silently while loading',()=>{
  const {env}=labelRenderer(),r=env.RENDERER;
  const {setStamp}=ferryArt(env);
  const chunk={x:0,y:0,w:900,h:600,routeTerrain:2,routeGroundProps:[]};
  const tiles=[];
  const sink={unsupported(reason){assert.fail(reason);},
    tile(key,x,z,size,image,draw,pad){tiles.push({key,x,z,size,pad});draw(env.document.createElement('canvas').getContext('2d'));}};
  r.publishFerryFloor(sink,{left:0,top:0,right:1000,bottom:700},'ground',[chunk]);
  assert.equal(tiles.length,0,'loading art publishes nothing');
  setStamp(42);
  r.publishFerryFloor(sink,{left:0,top:0,right:1000,bottom:700},'ground',[chunk]);
  assert.ok(tiles.length>=4);
  assert.ok(tiles.every(t=>t.key.startsWith('ferry-floor:')&&t.size===512&&t.pad===12));
});

test('V0.11 ferry house and prop publishers keep foot anchors, kinds and occlusion alpha parity',()=>{
  const {env}=labelRenderer(),r=env.RENDERER;
  env.VIEWPORT.setTiltScale(.60);
  const {art}=ferryArt(env);
  const houseImg={naturalWidth:200,naturalHeight:300};
  let houseReady=true;
  art.image=role=>houseReady?houseImg:null;
  const sprites=[],shadows=[];
  const sink={shadow(...a){shadows.push(a);},sprite(...a){sprites.push(a);},unsupported(){}};
  const placed=r.publishFerryHouse(sink,{bType:'ferry_ticket',x:400,y:200});
  assert.equal(placed.title,'渡船券亭');
  assert.equal(placed.foot,248);
  assert.equal(placed.bw,172);
  assert.equal(Math.round(placed.bh),258); // 172 * 300/200 = 258
  const row=sprites.at(-1);
  assert.equal(row[1],400);assert.equal(row[2],248);assert.equal(row[3],248);
  assert.equal(row[4],houseImg);
  assert.equal(row[6].kind,'building');
  assert.equal(row[6].key.startsWith('ticket-pavilion:'),true);
  assert.equal(shadows.length,1);
  assert.equal(r.publishFerryHouse(sink,{bType:'unknown_house',x:0,y:0}),null);
  houseReady=false;
  const pending=r.publishFerryHouse(sink,{bType:'ferry_inn',x:400,y:200});
  assert.equal(pending.pending,true);
  assert.equal(pending.title,'渡口旅籠');
  houseReady=true;
  // lantern kinds feed the shared prop_lantern glow hook
  for(const kind of ['ferry-lantern-post','ferry-spirit-lantern','ferry-caged-lamp']){
    assert.equal(r.ferryLanternProp({kind}),true,kind);
    assert.equal(r.publishFerryProp(sink,{kind,x:300,y:500,width:51},null,null),true);
    const lrow=sprites.at(-1);
    assert.equal(lrow[6].kind,'scenery');
    assert.ok(lrow[6].key.startsWith('prop_lantern:'));
    assert.equal(lrow[6].alpha,1);
    assert.equal(lrow[5].dw,51);
  }
  assert.equal(r.ferryLanternProp({kind:'ferry-bollards'}),false);
  // tall ferry prop (width>=100, like covered-ferry) occludes viewer behind -> .36, answer pad -> .16
  art.image=()=>({naturalWidth:200,naturalHeight:600});
  const covered={kind:'ferry-covered-ferry',x:600,y:800,width:144};
  assert.equal(r.publishFerryProp(sink,covered,{x:610,y:700},null),true);
  assert.equal(sprites.at(-1)[6].alpha,.36);
  assert.equal(r.publishFerryProp(sink,covered,{x:610,y:700},null,[{x:600,y:760}]),true);
  assert.equal(sprites.at(-1)[6].alpha,.16);
  // narrow short prop never occludes even with a viewer behind it
  art.image=()=>({naturalWidth:200,naturalHeight:200});
  assert.equal(r.publishFerryProp(sink,{kind:'ferry-bollards',x:600,y:800,width:69},{x:610,y:700},null),true);
  assert.equal(sprites.at(-1)[6].alpha,1);
  assert.equal(r.publishFerryProp(sink,{kind:'snow-stone-lantern',x:0,y:0,width:50},null,null),false);
  assert.equal(r.publishFerryProp(sink,{kind:'kyoto-three-tier-pagoda',x:0,y:0,width:197},null,null),false);
});

test('V0.11 game and runtime wire the spirit-ferry branch without rain-port machinery or touching S1/S2/S3/S5/S6 branches',()=>{
  const game=fs.readFileSync('js/game.js','utf8');
  assert.match(game,/hdLab==="v11" \? "spirit-ferry"/);
  assert.match(game,/STAGE\.id==='spirit-ferry'\) RENDERER\.publishFerryFloor/);
  assert.match(game,/STAGE\.id==='spirit-ferry' && actor\.house/);
  assert.match(game,/ferry-sign:/);
  assert.match(game,/STAGE\.id==='spirit-ferry' && actor\.routeProp/);
  assert.match(game,/ferryLanterns/);
  // S7 reuses the Canvas terrain painter path, never the rain-port sea/wave floor
  assert.doesNotMatch(game,/STAGE\.id==='spirit-ferry'\) RENDERER\.publishPortFloor/);
  assert.match(game,/publishSnowFloor/);
  assert.match(game,/publishKyotoFloor/);
  assert.match(game,/publishSakuraFloor/);
  assert.match(game,/publishPortFloor/);
  const runtime=fs.readFileSync('js/hd2d/runtime.mjs','utf8');
  assert.match(runtime,/ferryReview\?stage==='spirit-ferry'/);
  assert.match(runtime,/v11-s7-ferry/);
  assert.match(runtime,/meta\.visualStyle='ferry'/);
  const entry=fs.readFileSync('js/hd2d-entry.mjs','utf8');
  assert.match(entry,/lab==='v11'/);
});

test('S7 R2 candidate is opt-in only: ferry-r2 profile, house localFade, boat grounding shadow, lateStage ground warning, thinner mist',async()=>{
  const c=await import('../js/hd2d/contract.mjs');
  const ferry=c.visualProfile('ferry'),r2=c.visualProfile('ferry-r2');
  assert.equal(c.visualStyleId('ferry-r2'),'ferry-r2');
  assert.notDeepEqual(r2,ferry);
  assert.ok(r2.key<ferry.key && r2.ambient<ferry.ambient && r2.lampGain<ferry.lampGain, 'R2 dims vivid teal water toward Canvas navy');
  assert.ok(r2.lampGain>1, 'warm spirit-lantern pools remain');
  assert.notEqual(r2.ground,ferry.ground,'R2 ground tint moves blue-grey');
  assert.notEqual(r2.mist,ferry.mist);
  assert.equal(c.visualProfile('ferry'),ferry,'original ferry profile untouched');
  assert.equal(c.K,.60);
  const {env}=labelRenderer(),r=env.RENDERER;
  env.VIEWPORT.setTiltScale(.60);
  const {art}=ferryArt(env);
  const sprites=[],shadows=[];
  const sink={shadow(...a){shadows.push(a);},sprite(...a){sprites.push(a);},unsupported(){}};
  art.image=()=>({naturalWidth:200,naturalHeight:300});
  // default: no viewer/candidate -> single shadow, no localFade (original v11)
  const base=r.publishFerryHouse(sink,{bType:'ferry_mail',x:400,y:200});
  assert.equal(base.localFade,undefined);
  assert.equal(base.title,'渡口郵便屋');
  assert.equal(shadows.length,1);
  assert.equal(sprites.at(-1)[6].localFade,undefined);
  // candidate + viewer behind the house (north of foot) -> localFade punch + double shadow
  const behind={x:400,y:200}; // foot=248, behind distance 48*.6=28.8 within house height
  const cand=r.publishFerryHouse(sink,{bType:'ferry_mail',x:400,y:200},behind,{candidate:true});
  assert.ok(cand.localFade && cand.localFade.strength>0, 'localFade strength > 0');
  assert.equal(shadows.length,3, 'candidate adds grounding shadow');
  assert.equal(sprites.at(-1)[6].localFade,cand.localFade);
  // candidate but viewer far south (not behind) -> no fade
  const front=r.publishFerryHouse(sink,{bType:'ferry_mail',x:400,y:200},{x:400,y:600},{candidate:true});
  assert.equal(front.localFade,null);
  // boat: default no added shadow (Canvas parity .36 tall fade kept); candidate adds grounding shadow
  art.image=()=>({naturalWidth:200,naturalHeight:300});
  const boat={kind:'ferry-covered-ferry',x:600,y:800,width:144};
  let shadowCount=shadows.length;
  assert.equal(r.publishFerryProp(sink,boat,{x:610,y:760},null),true);
  assert.equal(sprites.at(-1)[6].alpha,.36,'boat tall fade parity unchanged by default');
  assert.equal(shadows.length,shadowCount,'default boat has no added shadow');
  assert.equal(r.publishFerryProp(sink,boat,{x:610,y:760},null,null,{candidate:true}),true);
  assert.equal(sprites.at(-1)[6].alpha,.36);
  assert.equal(shadows.length,shadowCount+1,'candidate boat grounding shadow');
  const emptyBoat={kind:'ferry-empty-boat',x:300,y:500,width:103};
  assert.equal(r.publishFerryProp(sink,emptyBoat,null,null,null,{candidate:true}),true);
  assert.equal(shadows.length,shadowCount+2,'candidate empty-boat grounding shadow');
  // R3 candidate only: bank plank stack gets the same grounding shadow;
  // default publishes none (baked deck-band terrain unchanged either way)
  const plankStack={kind:'ferry-plank-stack',x:300,y:500,width:70};
  assert.equal(r.publishFerryProp(sink,plankStack,null,null),true);
  assert.equal(shadows.length,shadowCount+2,'default plank stack has no added shadow');
  assert.equal(r.publishFerryProp(sink,plankStack,null,null,null,{candidate:true}),true);
  assert.equal(shadows.length,shadowCount+3,'candidate plank-stack grounding shadow');
  // non-boat ferry prop: candidate adds no shadow
  shadowCount=shadows.length;
  assert.equal(r.publishFerryProp(sink,{kind:'ferry-bollards',x:300,y:500,width:69},null,null,null,{candidate:true}),true);
  assert.equal(shadows.length,shadowCount,'candidate non-boat prop has no added shadow');
  // wiring: panel select (ferryReview only), sink getter, meta style + thinner mist, summary field, game passes + ground pass
  const runtime=fs.readFileSync('js/hd2d/runtime.mjs','utf8');
  assert.match(runtime,/id="hd2d-ferry-candidate"/);
  assert.match(runtime,/get ferryR2Candidate/);
  assert.match(runtime,/ferryCandidate:ferryCandidateInput/);
  assert.match(runtime,/meta\.visualStyle='ferry-r2'/);
  assert.match(runtime,/meta\.fog\*=\.55/);
  assert.match(runtime,/if\(ferryReview\)meta\.visualStyle='ferry';/);
  const game=fs.readFileSync('js/game.js','utf8');
  assert.match(game,/publishFerryHouse\(spatial, actor\.house, P,/);
  assert.match(game,/ferryR2Candidate === true/);
  assert.match(game,/spatial\.ferryR2Candidate === true && h\.kind==="lateStage"\) drawBossHazard\(h,e,"ground"\)/);
  // default spatial warning call retained byte-for-byte (S5/S6/S8 oracle preserved)
  assert.match(game,/else drawBossHazard\(h,e,h\.kind==="slam"\?"spatial-ground":undefined\);/);
  assert.doesNotMatch(game,/STAGE\.id==='spirit-ferry'\) RENDERER\.publishPortFloor/);
});
