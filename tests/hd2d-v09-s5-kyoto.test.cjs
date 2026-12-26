'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');

test('V0.9 S5-S8 late-stage adapters enable hyakki-kyoto (snow in V0.10 S6, ferry in V0.11 S7, yomi in V0.12 S8)',()=>{
  const gate=require('../js/dev-mode.js');
  const adapters=gate.HD2D_LATE_STAGE_ADAPTERS;
  assert.deepEqual(Object.keys(adapters),['hyakki-kyoto','snow-temple','spirit-ferry','yomi']);
  assert.equal(adapters['hyakki-kyoto'].enabled,true);
  assert.equal(adapters['snow-temple'].enabled,true);
  assert.equal(adapters['spirit-ferry'].enabled,true);
  assert.equal(adapters.yomi.enabled,true); // enabled separately in V0.12 S8
  assert.equal(new Set(Object.values(adapters).map(a=>a.version)).size,4);
  assert.equal(new Set(Object.values(adapters).map(a=>a.port)).size,4);
  assert.equal(new Set(Object.values(adapters).map(a=>a.storageKey)).size,4);
  assert.equal(adapters['hyakki-kyoto'].storageKey,'yokai-hd2d-v09-hyakki-kyoto-v1');
});

test('M6-NIGHT-DEVICE P1: hyakki-kyoto exact perf=1 combo keeps adapter key; wrong port/LAN/duplicate/extra params rejected',async()=>{
  const gate=require('../js/dev-mode.js'),{shouldUseHD2D}=await import('../js/hd2d-entry.mjs');
  const perf={hostname:'127.0.0.1',port:'8861',search:'?dev=1&hd2d=v09&perf=1',pathname:'/'};
  assert.equal(gate.hd2dLabVersion(perf),'v09');
  assert.equal(gate.hd2dLateStage(perf).stage,'hyakki-kyoto');
  assert.equal(shouldUseHD2D(perf,gate),true);
  assert.equal(gate.sessionKey(perf),'yokai-hd2d-v09-hyakki-kyoto-v1');
  assert.notEqual(gate.sessionKey(perf),gate.OFFICIAL_KEY);
  assert.notEqual(gate.sessionKey(perf),gate.DEV_KEY);
  const negatives=[
    {hostname:'127.0.0.1',port:'8862',search:'?dev=1&hd2d=v09&perf=1',pathname:'/'},
    {hostname:'192.168.50.107',port:'8861',search:'?dev=1&hd2d=v09&perf=1',pathname:'/'},
    {hostname:'127.0.0.1',port:'8861',search:'?dev=1&hd2d=v09&perf=0',pathname:'/'},
    {hostname:'127.0.0.1',port:'8861',search:'?dev=1&hd2d=v09&perf=1&perf=1',pathname:'/'},
    {hostname:'127.0.0.1',port:'8861',search:'?dev=1&hd2d=v09&perf=1&x=1',pathname:'/'},
    {hostname:'127.0.0.1',port:'8861',search:'?dev=1&dev=1&hd2d=v09&perf=1',pathname:'/'},
  ];
  for(const loc of negatives){
    assert.equal(gate.hd2dLabVersion(loc),null,JSON.stringify(loc));
    assert.equal(gate.hd2dLateStage(loc),null,JSON.stringify(loc));
  }
});

test('V0.9 hyakki-kyoto gate is exact loopback DEV on 8861 and never public or S1/S2 batch',async()=>{
  const gate=require('../js/dev-mode.js'),{shouldUseHD2D}=await import('../js/hd2d-entry.mjs');
  const nodes=[{id:'hyakki-kyoto',type:'stage'},{id:'snow-temple',type:'stage'},{id:'night-town',type:'stage'}];
  const enabled={hostname:'127.0.0.1',port:'8861',search:'?dev=1&hd2d=v09',pathname:'/'};
  assert.equal(gate.hd2dLabVersion(enabled),'v09');
  assert.equal(gate.hd2dLateStage(enabled).stage,'hyakki-kyoto');
  assert.equal(shouldUseHD2D(enabled,gate),true);
  assert.equal(gate.isPublicHD2D(enabled),false);
  assert.equal(gate.sessionKey(enabled),'yokai-hd2d-v09-hyakki-kyoto-v1');
  assert.notEqual(gate.sessionKey(enabled),gate.OFFICIAL_KEY);
  assert.notEqual(gate.sessionKey(enabled),gate.DEV_KEY);
  assert.equal(gate.requestedStage(enabled,nodes),'hyakki-kyoto');
  assert.equal(gate.isDevMode(enabled),true);
  const negatives=[
    {hostname:'127.0.0.1',port:'8860',search:'?dev=1&hd2d=v09',pathname:'/'},
    {hostname:'127.0.0.1',port:'8857',search:'?dev=1&hd2d=v09',pathname:'/'},
    {hostname:'127.0.0.1',port:'8858',search:'?dev=1&hd2d=v09',pathname:'/'},
    {hostname:'127.0.0.1',port:'8861',search:'?dev=1&hd2d=v09&x=1',pathname:'/'},
    {hostname:'127.0.0.1',port:'8861',search:'?dev=1&hd2d=v09&dev=1',pathname:'/'},
    {hostname:'127.0.0.1',port:'8861',search:'?dev=1&hd2d=v09&stage=hyakki-kyoto',pathname:'/'},
    {hostname:'127.0.0.1',port:'8861',search:'?hd2d=v09',pathname:'/'},
    {hostname:'127.0.0.1',port:'8861',search:'?dev=1&hd2d=v09&batchC=1',pathname:'/'},
    {hostname:'192.168.50.107',port:'8861',search:'?dev=1&hd2d=v09',pathname:'/'},
    {hostname:'school.example',port:'8861',search:'?dev=1&hd2d=v09',pathname:'/'},
    {hostname:'127.0.0.1',port:'8861',search:'?dev=1&hd2d=v11',pathname:'/'},
    {hostname:'127.0.0.1',port:'8863',search:'?dev=1&hd2d=v12',pathname:'/'},
    {hostname:'127.0.0.1',port:'8861',search:'?dev=1&hd2d=v10',pathname:'/'}
  ];
  for(const loc of negatives){
    assert.equal(gate.hd2dLabVersion(loc),null,JSON.stringify(loc));
    assert.equal(gate.hd2dLateStage(loc),null,JSON.stringify(loc));
    assert.equal(shouldUseHD2D(loc,gate),gate.isPublicHD2D(loc),JSON.stringify(loc));
  }
  assert.equal(gate.isBatchCCandidate({hostname:'127.0.0.1',port:'8861',search:'?dev=1&hd2d=v09&batchC=1'}),false);
  assert.equal(gate.isBatchBCandidate({hostname:'127.0.0.1',port:'8861',search:'?dev=1&hd2d=v09&batchB=1'}),false);
  // S1/S2/S3 gates unchanged
  assert.equal(gate.hd2dLabVersion({hostname:'127.0.0.1',port:'8857',search:'?dev=1&hd2d=v07',pathname:'/'}),'v07');
  assert.equal(gate.hd2dLabVersion({hostname:'127.0.0.1',port:'8858',search:'?dev=1&hd2d=v08',pathname:'/'}),'v08');
  assert.equal(gate.sessionKey({hostname:'127.0.0.1',port:'8858',search:'?dev=1&hd2d=v08',pathname:'/'}),'yokai-hd2d-v08-sakura-pass-v1');
});

test('V0.9 kyoto lighting profile is distinct from ink/original and falls back safely',async()=>{
  const c=await import('../js/hd2d/contract.mjs');
  assert.equal(c.visualStyleId('kyoto'),'kyoto');
  const kyoto=c.visualProfile('kyoto'),ink=c.visualProfile('ink'),original=c.visualProfile('original');
  assert.notDeepEqual(kyoto,ink);assert.notDeepEqual(kyoto,original);
  assert.ok(kyoto.lampGain>ink.lampGain);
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

test('V0.9 kyoto floor publishes 512 tiles from kyoto art only and waits silently while loading',()=>{
  const {env}=labelRenderer(),r=env.RENDERER;
  const img={naturalWidth:512,naturalHeight:512,src:'kyoto.webp'};
  let stamp=0;
  env.KYOTO_SCENE_ART={image:()=>img,terrain:()=>img,terrainStamp:()=>stamp};
  const chunk={x:0,y:0,w:900,h:600,routeTerrain:2,routeGroundProps:[]};
  const tiles=[];
  const sink={unsupported(reason){assert.fail(reason);},
    tile(key,x,z,size,image,draw,pad){tiles.push({key,x,z,size,pad});draw(env.document.createElement('canvas').getContext('2d'));}};
  r.publishKyotoFloor(sink,{left:0,top:0,right:1000,bottom:700},'ground',[chunk]);
  assert.equal(tiles.length,0,'loading art publishes nothing');
  stamp=127;
  r.publishKyotoFloor(sink,{left:0,top:0,right:1000,bottom:700},'ground',[chunk]);
  assert.ok(tiles.length>=4);
  assert.ok(tiles.every(t=>t.key.startsWith('kyoto-floor:')&&t.size===512&&t.pad===12));
});

test('V0.9 kyoto house and prop publishers keep foot anchors, kinds and occlusion alpha parity',()=>{
  const {env}=labelRenderer(),r=env.RENDERER;
  env.VIEWPORT.setTiltScale(.60);
  const houseImg={naturalWidth:200,naturalHeight:300};
  let houseReady=true;
  env.KYOTO_SCENE_ART={image:role=>houseReady?houseImg:null,
    terrain:()=>houseImg,terrainStamp:()=>127};
  const sprites=[],shadows=[];
  const sink={shadow(...a){shadows.push(a);},sprite(...a){sprites.push(a);},unsupported(){}};
  const placed=r.publishKyotoHouse(sink,{bType:'kyoto_tea_house',x:400,y:200});
  assert.equal(placed.title,'京町茶屋');
  assert.equal(placed.foot,248);
  assert.equal(placed.bw,153);
  assert.equal(Math.round(placed.bh),230); // 153 * 300/200 = 229.5
  const row=sprites.at(-1);
  assert.equal(row[1],400);assert.equal(row[2],248);assert.equal(row[3],248);
  assert.equal(row[4],houseImg);
  assert.equal(row[6].kind,'building');
  assert.equal(row[6].key.startsWith('tea-house:'),true);
  assert.equal(shadows.length,1);
  houseReady=false;
  const pending=r.publishKyotoHouse(sink,{bType:'kyoto_tea_house',x:400,y:200});
  assert.equal(pending.pending,true);
  assert.equal(pending.title,'京町茶屋');
  houseReady=true;
  // lantern prop: scenery kind with the shared prop_lantern glow key
  const lantern={kind:'kyoto-stone-lantern',x:300,y:500,width:36};
  assert.equal(r.kyotoLanternProp(lantern),true);
  assert.equal(r.publishKyotoProp(sink,lantern,null,null),true);
  const lrow=sprites.at(-1);
  assert.equal(lrow[6].kind,'scenery');
  assert.ok(lrow[6].key.startsWith('prop_lantern:'));
  assert.equal(lrow[6].alpha,1);
  assert.equal(lrow[5].dw,36);
  // tall pagoda occludes a viewer behind it -> .36, and an answer pad -> .16
  env.KYOTO_SCENE_ART.image=()=>({naturalWidth:200,naturalHeight:600});
  const pagoda={kind:'kyoto-three-tier-pagoda',x:600,y:800,width:197};
  assert.equal(r.publishKyotoProp(sink,pagoda,{x:610,y:700},null),true);
  assert.equal(sprites.at(-1)[6].alpha,.36);
  assert.equal(r.publishKyotoProp(sink,pagoda,{x:610,y:700},null,[{x:600,y:760}]),true);
  assert.equal(sprites.at(-1)[6].alpha,.16);
  assert.equal(r.publishKyotoProp(sink,{kind:'snow-shrine',x:0,y:0,width:50},null,null),false);
});

test('V0.9 game and runtime wire the hyakki-kyoto branch without touching S1/S2/S3 branches',()=>{
  const game=fs.readFileSync('js/game.js','utf8');
  assert.match(game,/hdLab==="v09" \? "hyakki-kyoto"/);
  assert.match(game,/STAGE\.id==='hyakki-kyoto'\) RENDERER\.publishKyotoFloor/);
  assert.match(game,/STAGE\.id==='hyakki-kyoto' && actor\.house/);
  assert.match(game,/kyoto-sign:/);
  assert.match(game,/STAGE\.id==='hyakki-kyoto' && actor\.routeProp/);
  assert.match(game,/kyotoLanterns/);
  assert.match(game,/publishSakuraFloor/);
  assert.match(game,/publishPortFloor/);
  const runtime=fs.readFileSync('js/hd2d/runtime.mjs','utf8');
  assert.match(runtime,/kyotoReview\?stage==='hyakki-kyoto'/);
  assert.match(runtime,/v09-s5-kyoto/);
  const entry=fs.readFileSync('js/hd2d-entry.mjs','utf8');
  assert.match(entry,/lab==='v09'/);
});

test('S5 R2 candidate is opt-in only: dimmer profile, house localFade, wide-frontage fade, ground warning raster',async()=>{
  const c=await import('../js/hd2d/contract.mjs');
  const kyoto=c.visualProfile('kyoto'),r2=c.visualProfile('kyoto-r2');
  assert.equal(c.visualStyleId('kyoto-r2'),'kyoto-r2');
  assert.notDeepEqual(r2,kyoto);
  assert.ok(r2.key<kyoto.key && r2.ambient<kyoto.ambient && r2.lampGain<kyoto.lampGain, 'R2 moves toward Canvas luminance');
  assert.ok(r2.lampGain>1, 'lantern pools remain');
  assert.equal(c.visualProfile('kyoto'),kyoto,'original kyoto profile untouched');
  assert.equal(c.K,.60);
  const {env}=labelRenderer(),r=env.RENDERER;
  env.VIEWPORT.setTiltScale(.60);
  env.KYOTO_SCENE_ART={image:()=>({naturalWidth:200,naturalHeight:300}),terrain:()=>null,terrainStamp:()=>127};
  const sprites=[],shadows=[];
  const sink={shadow(...a){shadows.push(a);},sprite(...a){sprites.push(a);},unsupported(){}};
  // default: no viewer/candidate -> single shadow, no localFade (original v09)
  const base=r.publishKyotoHouse(sink,{bType:'kyoto_tea_house',x:400,y:200});
  assert.equal(base.localFade,undefined);
  assert.equal(shadows.length,1);
  assert.equal(sprites.at(-1)[6].localFade,undefined);
  // candidate + viewer behind house (north of foot) -> localFade punch + double shadow
  const behind={x:400,y:200}; // foot=248, behind distance 48*.6=28.8 within house height
  const cand=r.publishKyotoHouse(sink,{bType:'kyoto_tea_house',x:400,y:200},behind,{candidate:true});
  assert.ok(cand.localFade && cand.localFade.strength>0, 'localFade strength > 0');
  assert.equal(shadows.length,3, 'candidate adds grounding shadow');
  assert.equal(sprites.at(-1)[6].localFade,cand.localFade);
  // candidate but viewer far south (not behind) -> no fade
  const front=r.publishKyotoHouse(sink,{bType:'kyoto_tea_house',x:400,y:200},{x:400,y:600},{candidate:true});
  assert.equal(front.localFade,null);
  // wide frontage prop: default alpha 1 even with viewer behind; wideFade -> .36
  env.KYOTO_SCENE_ART.image=()=>({naturalWidth:600,naturalHeight:200});
  const wall={kind:'kyoto-block-frontage',x:600,y:800,width:240};
  assert.equal(r.publishKyotoProp(sink,wall,{x:610,y:720},null),true);
  assert.equal(sprites.at(-1)[6].alpha,1);
  assert.equal(r.publishKyotoProp(sink,wall,{x:610,y:720},null,null,{wideFade:true}),true);
  assert.equal(sprites.at(-1)[6].alpha,.36);
  // wiring: panel select (kyotoReview only), sink getter, meta style, summary field, game passes + ground pass
  const runtime=fs.readFileSync('js/hd2d/runtime.mjs','utf8');
  assert.match(runtime,/id="hd2d-kyoto-candidate"/);
  assert.match(runtime,/get kyotoR2Candidate/);
  assert.match(runtime,/'kyoto-r2':'kyoto'/);
  assert.match(runtime,/kyotoCandidate:kyotoCandidateInput/);
  const game=fs.readFileSync('js/game.js','utf8');
  assert.match(game,/publishKyotoHouse\(spatial, actor\.house, P,/);
  assert.match(game,/kyotoR2Candidate === true/);
  assert.match(game,/isStageLabRasterHazard\(h\)\) drawBossHazard\(h,e,"ground"\)/);
});
