'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const vm=require('node:vm');

for(const [stage,style] of Object.entries({
  'night-town':'ink','rain-port':'original','sakura-pass':'ink','bamboo-maze':'bamboo-r2',
  'hyakki-kyoto':'kyoto','snow-temple':'snow','spirit-ferry':'ferry',yomi:'yomi'
})){
  test('shared HD scene profile and fixed projection — '+stage,async()=>{
    const {STAGE_RENDER_PROFILES,stageRenderProfile,K}=await import('../js/hd2d/contract.mjs');
    const profile=stageRenderProfile(stage);
    assert.equal(K,.60);
    assert.equal(profile,STAGE_RENDER_PROFILES[stage]);
    assert.equal(profile.visualStyle,style);
    assert.equal(profile.portLab,stage==='rain-port');
    assert.equal(profile.sakuraAir,stage==='sakura-pass');
    assert.equal(Object.hasOwn(profile,'publicHD'),false);
    assert.equal(profile.depth,stage==='bamboo-maze'?'bamboo-lite':
      ['night-town','sakura-pass'].includes(stage)?'c-lite':'off');
  });
}

test('boot deadline offers a single explicit reload and blocks the simulation until ready',()=>{
  const html=fs.readFileSync('index.html','utf8');
  const boot=html.slice(html.indexOf('// Keep recovery outside'),html.indexOf('</script>',html.indexOf('// Keep recovery outside')));
  const retry={focus(){}},notice={style:{},firstChild:{},querySelector:()=>retry,setAttribute(){},
    showModal(){this.open=true;},close(){this.open=false;}};
  let timeout,reloads=0;
  const window={addEventListener(){}};
  vm.runInNewContext(boot,{window,location:{reload(){reloads++;}},
    document:{createElement:()=>notice,body:{append(){}}},
    setTimeout(fn,ms){assert.equal(ms,20000);timeout=fn;},clearTimeout(){}});
  const status=window.HD2D_BOOT_STATUS;
  assert.ok(notice.open&&status.blocked);
  timeout();
  assert.equal(reloads,0);
  assert.match(notice.firstChild.textContent,/WebGL/);
  assert.ok(!retry.hidden&&status.blocked);
  retry.onclick();
  assert.equal(reloads,1);
  status();
  assert.ok(!notice.open&&!status.blocked);
  assert.equal(retry.onclick,null);
});

function recoveryProbe(){
  const src=fs.readFileSync('js/hd2d/runtime.mjs','utf8');
  const events=[];
  const scope={panel:{addEventListener(){}},performance:{now:()=>scope.now},now:0,portLab:false,worldCanvas:{hidden:false},
    world:{stopCriticalPath:reason=>events.push(reason)},release:()=>events.push('release'),
    window:{HD2D_BOOT_STATUS:(message,action)=>Object.assign(scope,{message,action})},
    losses:0,backend:'HD-2D',fallbacks:{},preloadState:'ready',frameReason:null,events};
  vm.runInNewContext(src.slice(src.indexOf('let waitingSince='),src.indexOf('  function clear()')),scope);
  return scope;
}
test('a lost context releases the surface once and requires a gesture before preparing again',()=>{
  const s=recoveryProbe();
  let prevented=0;
  for(let i=0;i<2;i++)s.lost({preventDefault(){prevented++;}});
  assert.equal(prevented,2);
  assert.equal(s.losses,1);
  assert.deepEqual(s.events,['context-lost','release']);
  assert.ok(s.worldCanvas.hidden);
  assert.match(s.message,/WebGL/);
  assert.equal(s.backend,'stopped');
  s.action();
  assert.equal(s.backend,'waiting');
  assert.equal(s.action,null);
});
test('incomplete scene assets share a finite deadline across frames and reset only on retry',()=>{
  const s=recoveryProbe();
  s.waitForScene('preparing');
  s.now=14999;s.waitForScene('loading');
  assert.equal(s.backend,'waiting');
  s.now=15000;s.waitForScene('missing');
  assert.equal(s.backend,'stopped');
  assert.deepEqual(s.events,['release']);
  assert.equal(s.frameReason,'missing');
  s.action();
  s.now+=14999;s.waitForScene('loading');
  assert.equal(s.backend,'waiting');
});

test('public HD-2D default and exact opt-in never grant DEV authority or change save key',async()=>{
  const {requestsHD2D}=require('./helpers/hd2d-entry.cjs');
  const gate=require('../js/dev-mode.js');
  for(const search of ['?renderer=canvas','?renderer=hd2d&dev=1','?renderer=hd2d&renderer=hd2d','?dev=1&hd2d=v04r','?renderer=HD2D','?renderer=canvas&utm_source=class','?dev=0','?hd2d=v04r']){
    const loc={hostname:'school.example',search,port:'443',pathname:'/yokai-delivery/'};
    assert.equal(requestsHD2D(loc,gate),true);assert.equal(gate.sessionKey(loc),'yokai-delivery-v1');
  }
  const loc={hostname:'school.example',search:'?renderer=hd2d',port:'443',pathname:'/yokai-delivery/'};
  assert.equal(requestsHD2D(loc,gate),true);assert.equal(gate.isDevMode(loc),false);assert.equal(gate.sessionKey(loc),'yokai-delivery-v1');
  assert.equal(requestsHD2D(loc,{isDevMode:()=>true}),true);
  for(const hostname of ['127.0.0.1','192.168.50.107','school.example']){
    for(const search of ['', '?renderer=hd2d','?renderer=canvas','?renderer=hd2d&dev=1','?renderer=hd2d&renderer=hd2d']){
      const l={hostname,search,port:'8856',pathname:'/'};
      assert.equal(gate.isPublicHD2D(l),!(hostname==='127.0.0.1' && search.includes('dev=1')));
      assert.equal(requestsHD2D(l,gate),true);
    }
  }
  for(const search of ['?v=64abcfa','?renderer=hd2d&utm_source=class','?fbclid=share','?utm_source=class&renderer=hd2d']){
    const l={hostname:'school.example',search,port:'443',pathname:'/yokai-delivery/'};
    assert.equal(requestsHD2D(l,gate),true);assert.equal(gate.sessionKey(l),'yokai-delivery-v1');
  }
  const html=fs.readFileSync('index.html','utf8');
  assert.match(html,/hd2d-boot-status/);assert.match(html,/HD2D_BOOT_STATUS/);
  const renderer=fs.readFileSync('js/renderer.js','utf8');
  assert.doesNotMatch(renderer,/HD2D_A2|transparentHUD/);
  assert.match(renderer,/getContext\("2d", \{ alpha: true \}\)/);
});
test('V0.7 rain-port gate is exact and isolated',async()=>{
 const gate=require('../js/dev-mode.js'),{requestsHD2D}=require('./helpers/hd2d-entry.cjs');
 for(const hostname of ['127.0.0.1','192.168.50.107','school.example'])for(const port of ['8857','8856'])for(const search of ['?dev=1&hd2d=v07','?dev=1&hd2d=v07&x=1','?dev=1&hd2d=v07&dev=1']){
  const loc={hostname,port,search,pathname:'/'};
  const enabled=hostname!=='school.example'&&port==='8857'&&search==='?dev=1&hd2d=v07';
  assert.equal(gate.hd2dLabVersion(loc)==='v07',enabled);assert.equal(requestsHD2D(loc,gate),true);
  assert.equal(gate.sessionKey(loc)==='yokai-hd2d-v07-rain-port-v1',enabled);
  if(enabled)assert.equal(gate.requestedStage(loc,[{id:'rain-port',type:'stage'}]),'rain-port');
 }
});
test('rain-port HD-2D Boss Lab accepts only explicit local comparison routes',async()=>{
 const gate=require('../js/dev-mode.js'),{requestsHD2D}=require('./helpers/hd2d-entry.cjs');
 const base='?dev=1&bossLab=configure&hd2d=v07';
 for(const suffix of ['', '&harborWaveArt=grok&utm_source=chatgpt.com','&harborWaveArt=agy']){
  const loc={hostname:'127.0.0.1',port:'8857',search:base+suffix,pathname:'/'};
  assert.equal(gate.isUniversalBossLab(loc),true);
  assert.equal(requestsHD2D(loc,gate),true);
  assert.equal(gate.sessionKey(loc),'yokai-hd2d-v07-rain-port-v1');
  assert.equal(requestsHD2D({...loc,port:'8856'},gate),true);
  assert.equal(requestsHD2D({...loc,hostname:'school.example'},gate),true);
 }
 for(const suffix of ['&x=1','&hd2d=v07','&harborWaveArt=bad','&bossLab=configure','&dev=1']){
  assert.equal(requestsHD2D({hostname:'127.0.0.1',port:'8857',search:base+suffix},gate),true);
 }
});
test('V0.8 sakura-pass gate is exact, isolated, and does not enable public HD-2D',async()=>{
 const gate=require('../js/dev-mode.js'),{requestsHD2D}=require('./helpers/hd2d-entry.cjs');
 const nodes=[{id:'sakura-pass',type:'stage'},{id:'night-town',type:'stage'},{id:'rain-port',type:'stage'}];
 for(const hostname of ['127.0.0.1','192.168.50.107','school.example'])for(const port of ['8858','8857'])for(const search of ['?dev=1&hd2d=v08','?dev=1&hd2d=v08&stage=sakura-pass','?hd2d=v08','?dev=1&stage=sakura-pass']){
  const loc={hostname,port,search,pathname:'/'};
  const enabled=hostname==='127.0.0.1'&&port==='8858'&&search==='?dev=1&hd2d=v08'; // B3: plain v08 loopback-only; LAN requires sakuraLan=1
  assert.equal(gate.hd2dLabVersion(loc)==='v08',enabled);
  assert.equal(requestsHD2D(loc,gate),true);
  assert.equal(gate.isPublicHD2D(loc),!gate.isDevMode(loc));
  assert.equal(gate.sessionKey(loc)==='yokai-hd2d-v08-sakura-pass-v1',enabled);
  if(enabled){
   assert.equal(gate.requestedStage(loc,nodes),'sakura-pass');
   assert.notEqual(gate.sessionKey(loc),gate.OFFICIAL_KEY);
  }
 }
 assert.equal(requestsHD2D({hostname:'school.example',search:'?renderer=hd2d',port:'443',pathname:'/'},gate),true);
 assert.equal(gate.hd2dLabVersion({hostname:'127.0.0.1',port:'8857',search:'?dev=1&hd2d=v07',pathname:'/'}),'v07');
});
function labelRenderer(){
 const vm=require('node:vm'),strokes=[],fills=[],images=[],gradient={addColorStop(){}};
 const canvas=()=>{
  const ctx=new Proxy({globalAlpha:1,strokeText(text,x,y,w){strokes.push([text,this.strokeStyle,this.lineWidth,this.lineJoin,w]);},
   fillText(text,x,y,w){fills.push([text,this.fillStyle,w]);},drawImage(...args){images.push([this.globalAlpha,...args]);},
   createLinearGradient:()=>gradient,createRadialGradient:()=>gradient,measureText:()=>({width:40})},
   {get:(o,k)=>k==='isContextLost'?o[k]:o[k]??(()=>{})});
  return {width:0,height:0,getContext:()=>ctx,addEventListener(){},ctx};
 };
 const main=canvas(),env={innerWidth:900,innerHeight:600,devicePixelRatio:1,ART:{},
  UI:{readableFont:()=> '21px serif'},document:{createElement:canvas,addEventListener(){}},
  matchMedia:()=>({matches:false,addEventListener(){}})};
 env.window=env;vm.createContext(env);
 for(const name of ['viewport','renderer'])vm.runInContext(fs.readFileSync('js/'+name+'.js','utf8'),env);
 env.RENDERER.init(main);
 return {env,main,strokes,fills,images};
}
test('sakura HD-2D floor and actors use stage rasters without mirroring signs or props',()=>{
 const {env}=labelRenderer();
 const tiles=[];
 let missing=null;
 env.SAKURA_ART_STATUS={dirt:'loading'};
 env.RENDERER.publishSakuraFloor({unsupported(r){missing=r;},tile(){throw new Error('early tile');}},
  {left:0,top:0,right:600,bottom:600},'ground',[]);
 assert.equal(missing,null);
 env.SAKURA_ART_STATUS.dirt='candidate_not_imported';
 env.RENDERER.publishSakuraFloor({unsupported(r){missing=r;},tile(){throw new Error('missing tile');}},
  {left:0,top:0,right:600,bottom:600},'ground',[]);
 assert.equal(missing,'sakura-pass floor missing');
 env.SAKURA_ART={dirt:{naturalWidth:1254,naturalHeight:1254,src:'dirt.webp'}};
 env.SAKURA_ART_STATUS.dirt='USER_SELECTED_RUNTIME';
 env.WORLD={sakuraPathCenter:()=>1350};
 env.RENDERER.publishSakuraFloor({
  unsupported(r){throw new Error(r);},
  tile(key,x,z,size,image,draw,pad){
   tiles.push({key,x,z,size,pad});
   draw(env.document.createElement('canvas').getContext('2d'));
  }
 },{left:1000,top:0,right:1600,bottom:700},'ground',[]);
 assert.ok(tiles.length>=1);
 assert.ok(tiles.every(t=>t.key.startsWith('sakura-floor:')&&t.size===512&&t.pad===12));
 const sprites=[];
 const house={naturalWidth:768,naturalHeight:767,sakuraSourceRect:{sx:8,sy:4,sw:700,sh:600}};
 env.SAKURA_ART.pavilion=house;
 const sink={shadow(){},sprite(...args){sprites.push(args);}};
 const placed=env.RENDERER.publishSakuraHouse(sink,{bType:'shrine_pavilion',x:1400,y:400});
 assert.equal(placed.title,'神社');
 assert.equal(sprites[0][2],448);
 assert.equal(sprites[0][6].scaleX,undefined);
 assert.equal(sprites[0][5].u,8/768);
 assert.equal(sprites[0][5].dx,-sprites[0][5].dw/2);
 assert.equal(sprites[0][5].dy,-sprites[0][5].dh);
 env.SAKURA_ART.torii={naturalWidth:100,naturalHeight:80};
 env.RENDERER.publishSakuraScenery(sink,{sakuraProp:{kind:'torii',x:10,y:20}},null);
 assert.equal(sprites.at(-1)[6].scaleX,undefined);
 env.SAKURA_ART.forestLeft={naturalWidth:100,naturalHeight:120};
 env.RENDERER.publishSakuraScenery(sink,{forest:{x:1,y:2,role:'forestLeft',width:200,flip:true,lean:0}},null);
 assert.equal(sprites.at(-1)[6].scaleX,-1);
 assert.equal(sprites.at(-1)[6].kind,'sakura-forest');
});
test('all eight stage house painters share the approved dark outline and cream letters',()=>{
 const {env,strokes,fills}=labelRenderer(),image={naturalWidth:100,naturalHeight:100},r=env.RENDERER;
 env.ART.house_shop=image;env.PORT_ART={fishmonger:image};env.SAKURA_ART={pavilion:image};
 env.BAMBOO_ART={image:()=>image};env.KYOTO_SCENE_ART={image:()=>image};env.SNOW_TEMPLE_ART={image:()=>image};
 env.LATE_STAGE_ART={forStage:stage=>['spirit-ferry','yomi'].includes(stage)?{house:()=>['house',170],image:()=>image}:null};
 const cases=[
  ['night-town','house_shop','夜行商店'],['rain-port','port_fishmonger','魚舖'],['sakura-pass','shrine_pavilion','神社'],
  ['bamboo-maze','bamboo_tea_house','竹林茶屋'],['hyakki-kyoto','kyoto_grocery','京町雜貨屋'],
  ['snow-temple','snow_shrine','雪燈神社'],['spirit-ferry','ferry_ticket','渡船券亭'],['yomi','yomi_palace','黃泉御殿']
 ];
 for(const [stage,bType,title] of cases){
  r.setDepthStage(stage);r.drawHouse({x:200,y:100,bType},400,400);
  assert.deepEqual(strokes.at(-1),[title,'#19130f',3,'round',124]);
  assert.deepEqual(fills.at(-1),[title,'#f4e5c5',124]);
 }
 r.paintNightHouseSign({x:200,y:100,bType:'house_shop'},100);
 assert.deepEqual(strokes.at(-1),['夜行商店','#19130f',3,'round',124]);
});
test('port dock props respect projected answer clearance in both actor and spatial scene paths',()=>{
 const {env}=labelRenderer(),r=env.RENDERER,pads=[{x:105,y:500}],image={naturalWidth:100,naturalHeight:300};
 env.PORT_ART={mooring:image};
 assert.equal(r.coversAnswerPads(pads,105,740,70,210,0,.60),true);
 assert.equal(r.portPropCoversAnswer({kind:'mooring',x:105,y:680},pads),true);
 assert.equal(r.coversAnswerPads(pads,420,740,70,210,0,.60),false);
 assert.equal(r.coversAnswerPads(pads,105,300,70,210,0,.60),false);
 const house={x:105,y:310},chunk={x:-1000,y:0,w:2000,h:900,houses:[house],decor:{port:{bounds:{minY:180,maxY:780}}}};
 env.WORLD={answerPositions:()=>pads};
 env.S2_ART_PROD_CACHE={loaded:true,finished:true,tiles:{stoneVariants:[],woodVariants:[],transitions:{h:[],v:[]}}};
 env.getS2Props=()=>[{id:'mooring',_loaded:true,_img:image,width:76}];
 const props=[],sink={tile(){},shadow(){},sprite(owner,x){props.push(x);},unsupported(reason){assert.fail(reason);}};
 const view={left:-300,right:650,top:0,bottom:900};
 r.publishPortFloor(sink,view,'ground',[chunk],0,null);
 assert.ok(props.length>0);assert.ok(!props.includes(105));assert.ok(props.includes(390));
 assert.equal(r.portAnswerPads([chunk]).length,1);assert.deepEqual(house,{x:105,y:310});
});
test('rain-port trial art changes only the selected house IDs and preserves sign and foot anchor',()=>{
 const {env,images,strokes}=labelRenderer(),r=env.RENDERER;
 const original={naturalWidth:160,naturalHeight:180},trial={naturalWidth:160,naturalHeight:135};
 env.getS2Buildings=()=>[{id:'building_port_teahouse',_img:original,displaySize:{width:160}}];
 env.isS2ArtProdEnabled=()=>true;r.setDepthStage('rain-port');
 const house={x:390,y:185,bType:'port_fishmonger'};
 r.drawHouse(house,400,500);
 const first=images.at(-1);
 r.drawHouse(house,400,500,null,{building_port_teahouse:trial});
 const second=images.at(-1);
 assert.equal(first[1],original);assert.equal(second[1],trial);
 assert.equal(first[2],second[2]);assert.equal(first[4],second[4]);
 assert.equal(first[3]+first[5],second[3]+second[5]);
 assert.equal(strokes.at(-1)[0],'番所茶屋');
 r.drawHouse(house,400,500,null,{building_port_tavern:trial});
 assert.equal(images.at(-1)[1],original);
 r.drawHouse(house,400,500);
 assert.equal(images.at(-1)[1],original);
});
test('rain-port spatial building body and sign keep the original candidate geometry and roof opacity',async()=>{
 const {env,images,strokes}=labelRenderer(),r=env.RENDERER;
 const original={naturalWidth:160,naturalHeight:180},trial={naturalWidth:768,naturalHeight:701};
 env.getS2Buildings=()=>[{id:'building_port_teahouse',_img:original,displaySize:{width:160}}];
 env.isS2ArtProdEnabled=()=>true;r.setDepthStage('rain-port');
 const h={x:390,y:185,bType:'port_fishmonger'},art={building_port_teahouse:trial};
 r.drawHouse(h,190,390,null,art);
 const legacy=images.at(-1),legacySign=strokes.at(-1),n=images.length,s=strokes.length;
 let body;
 assert.equal(r.drawHouse(h,190,390,null,art,(...args)=>{body=args;}),true);
 assert.deepEqual(body,[legacy[1],legacy[4],legacy[5],legacy[0]]);
 assert.equal(images.length,n);assert.equal(strokes.length,s);
 r.drawHouse(h,190,390,null,art,'sign');
 assert.equal(images.length,n);assert.deepEqual(strokes.at(-1),legacySign);
 const {placeSprite,Pass,K,C}=await import('../js/hd2d/contract.mjs');
 const foot=h.y+48,z=foot+2*(1/K-1),height=body[2],w=body[1];
 const p=placeSprite({x:h.x,z,pass:Pass.actor,scaleX:1,scaleY:1,angle:0,height:0,box:{dx:-w/2,dy:-height,dw:w,dh:height}},{});
 assert.ok(Math.abs((p.z-p.byZ/2)*K-(p.y-p.byY/2)*C-(foot*K+2*(1-K)))<1e-6);
 assert.equal(p.x,h.x);
});
test('HD-2D harbor boats have dedicated waterfront slots and their full artwork clears the quay',()=>{
 const {env}=labelRenderer(),r=env.RENDERER;

 const boat={naturalWidth:128,naturalHeight:90},cargo={naturalWidth:100,naturalHeight:80};
 const chunk={x:-1000,y:0,w:5000,h:1000,houses:[],decor:{port:{bounds:{minY:180,maxY:780}}}};
 env.S2_ART_PROD_CACHE={loaded:true,finished:true,tiles:{stoneVariants:[],woodVariants:[],transitions:{h:[],v:[]}}};
 env.getS2Props=()=>[{id:'prop_port_boat',_loaded:true,_img:boat},{id:'cargo',_loaded:true,_img:cargo}];
 const view={left:0,right:1680,top:580,bottom:1120};
 const frames=[];
 for(const time of [0,1.1,2.2]){
  const rows=[],sink={portWater:true,Pass:{actor:5},tile(){},shadow(){},sprite(owner,x,y,depth,img,box,opts){rows.push({x,y,img,box,opts});},unsupported(reason){assert.fail(reason);}};
  r.publishPortFloor(sink,view,'ground',[chunk],time,view);
  const boats=rows.filter(row=>row.opts.kind==='port-water-boat');
  assert.ok(boats.length>=4,'independent boat density');
  assert.ok(rows.filter(row=>row.img===boat).every(row=>row.opts.kind==='port-water-boat'),'no land-boat duplicate');
  for(const row of boats){
   assert.ok(row.y+row.box.dy/.60>780,'whole sprite is below waterline');
  }
  assert.ok(boats.slice(1).every((b,i)=>b.x-boats[i].x<520),'bounded spacing');
  frames.push(boats.map(b=>[b.x,b.y,b.box.dy]));
 }
 assert.deepEqual(frames[0].map(r=>r.slice(0,2)),frames[1].map(r=>r.slice(0,2)));
 assert.notDeepEqual(frames[0],frames[1],'boats bob on the water');
});

test('HD-2D reef variants use distinct art, preserve slots and aspect ratio',()=>{
 const {env}=labelRenderer(),r=env.RENDERER;
 const original={naturalWidth:568,naturalHeight:512};
 const art=[{naturalWidth:768,naturalHeight:101},{naturalWidth:768,naturalHeight:260},{naturalWidth:768,naturalHeight:235}];
 const chunk={x:-2000,y:0,w:7000,h:1000,houses:[],decor:{port:{bounds:{minY:180,maxY:780}}}};
 env.S2_ART_PROD_CACHE={loaded:true,finished:true,tiles:{stoneVariants:[],woodVariants:[],transitions:{h:[],v:[]}}};
 env.getS2Environment=()=>[{id:'cliff_north_rock',_img:original}];
 env.getS2Props=()=>[];
 const view={left:-1600,right:3600,top:-450,bottom:650};
 function capture(portReefArt){const rows=[],sink={portWater:true,portReefArt,Pass:{actor:5},tile(){},shadow(){},sprite(owner,x,y,depth,img,box,opts){if(opts.kind==='port-coast-rock')rows.push({x,y,img,box,opts})},unsupported(reason){assert.fail(reason)}};r.publishPortFloor(sink,view,'ground',[chunk],0,view);return rows}
 const base=capture(null),next=capture(art);
 assert.ok(next.length>=3);
 assert.equal(new Set(next.map(r=>r.img)).size,3);
 assert.deepEqual(next.map(r=>[r.x,r.y,r.box.dw]),base.map(r=>[r.x,r.y,r.box.dw]));
 for(const row of next){assert.equal(row.opts.scaleX,1);assert.ok(Math.abs(row.box.dh/row.box.dw-row.img.naturalHeight/row.img.naturalWidth*.60)<1e-8);assert.ok(row.y<=188);}
 assert.ok(base.every(row=>row.img===original));
 assert.deepEqual(capture(art),next);
});
test('HD-2D seam reefs interrupt real sea joins and remain stable off shore',()=>{
 const {env}=labelRenderer(),r=env.RENDERER;
 const original={naturalWidth:568,naturalHeight:512},sea={naturalWidth:512,naturalHeight:512};
 const art=[{naturalWidth:768,naturalHeight:101},{naturalWidth:768,naturalHeight:260},{naturalWidth:768,naturalHeight:235}];
 const chunk={x:-6000,y:0,w:12000,h:1000,houses:[],decor:{port:{bounds:{minY:180,maxY:780}}}};
 env.S2_ART_PROD_CACHE={loaded:true,finished:true,tiles:{stoneVariants:[],woodVariants:[],transitions:{h:[],v:[]}}};
 env.getS2Environment=()=>[{id:'cliff_north_rock',_img:original},{id:'surface_sea_canonical',_img:sea}];env.getS2Props=()=>[];
 const view={left:-5000,right:5000,top:-450,bottom:650};
 function capture(view,time=0,portReefSeams=true,portReefMixed=false,portReefArt=art){const rows=[],sink={portWater:true,portReefArt,portReefSeams,portReefMixed,Pass:{actor:5},tile(){},shadow(){},sprite(owner,x,y,depth,img,box,opts){if(opts.kind==='port-coast-rock')rows.push({x,y,img,box,opts})},unsupported(reason){assert.fail(reason)}};r.publishPortFloor(sink,view,'ground',[chunk],time,view);return rows}
 const rows=capture(view),near=rows.filter(r=>r.y>90),far=rows.filter(r=>r.y<=90);
 assert.ok(near.length>=10&&far.length>=2&&far.length<near.length);
 assert.equal(new Set(rows.map(r=>r.img)).size,3);
 for(const row of rows){assert.ok(Math.abs(row.x-Math.round(row.x/512)*512)<=24);assert.ok(row.y<=168);assert.equal(row.opts.scaleX,1);assert.ok(Math.abs(row.box.dh/row.box.dw-row.img.naturalHeight/row.img.naturalWidth*.60)<1e-8)}
 for(const row of far)assert.ok(row.y>0&&row.y-row.box.dh/.60<0,'straddles horizontal sea join');
 assert.deepEqual(capture(view,2),rows);
 const shifted={...view,left:-2300,right:2300};
 assert.deepEqual(capture(shifted),rows.filter(r=>r.x+r.box.dw/2>=shifted.left&&r.x-r.box.dw/2<=shifted.right));
 assert.notDeepEqual(capture(view,0,false),rows);
 const mixed=capture(view,0,false,true),high=mixed.filter(r=>r.img===original),low=mixed.filter(r=>r.img!==original);
 const seamDistance=r=>Math.abs(r.x-Math.round(r.x/512)*512);
 assert.ok(high.length>=8&&high.every(r=>seamDistance(r)<60),'high reefs prioritize the north sea joins');
 assert.ok(high.some(r=>r.y>0&&r.y-r.box.dh/.60<0),'high reefs also interrupt an offshore horizontal join');
 assert.equal(new Set(low.map(r=>r.img)).size,3);
 assert.ok(low.some(r=>seamDistance(r)<75)&&low.some(r=>seamDistance(r)>135),'low reefs occupy minor joins and open water');
 assert.ok(new Set(high.map(r=>r.y)).size>5&&mixed.length<=rows.length,'irregular feet within the previous density budget');
 assert.ok(mixed.every(r=>r.y<=168&&r.opts.scaleX===1));
 assert.deepEqual(capture(view,2,false,true),mixed);
 assert.deepEqual(capture(shifted,0,false,true),mixed.filter(r=>r.x+r.box.dw/2>=shifted.left&&r.x-r.box.dw/2<=shifted.right));
 const opening=capture({left:870,right:1830,top:-20,bottom:980},0,false,true);
 assert.ok(opening.some(r=>r.img===original)&&opening.some(r=>r.img!==original),'both reef heights are visible at entry');
 assert.deepEqual(capture(view,0,false,true,art.slice(0,2)),capture(view,0,false,false,null),'incomplete reef pack uses the original layout');
});
test('HD-2D night lighting is cached on land tiles at fixed building anchors',()=>{
 const {env,main}=labelRenderer(),r=env.RENDERER;
 const house={x:500,y:245,bType:'port_fishmonger'};
 const chunk={x:0,y:0,w:1024,h:900,houses:[house],decor:{port:{bounds:{minY:180,maxY:780}}}};
 env.S2_ART_PROD_CACHE={loaded:true,finished:true,tiles:{stoneVariants:[],woodVariants:[],transitions:{h:[],v:[]}}};
 env.getS2Props=()=>[];
 const view={left:30,right:1000,top:-140,bottom:900};
 function capture(view,portNight){
  const tiles=new Map();
  const sink={portWater:true,portNight,tile(key,x,z,size,revision,paint){
   const centers=[];
   main.ctx.translate=(x,y)=>centers.push([x,y]);
   paint(main.ctx);
   tiles.set(key,{revision,centers});
  },shadow(){},sprite(){},unsupported(reason){assert.fail(reason);}};
  r.publishPortFloor(sink,view,'ground',[chunk],0,view);
  return tiles;
 }
 const before=capture(view,false),night=capture(view,true),key='port-floor:0,0';
 assert.notEqual(night.get(key).revision,before.get(key).revision);
 assert.deepEqual(night.get('port-floor:0,-512'),before.get('port-floor:0,-512'),'water tiles stay unchanged');
 assert.ok(night.get(key).centers.some(([x,y])=>x===500&&y===293),'contact shadow follows the building foot');
 assert.ok(night.get(key).centers.some(([x,y])=>Math.abs(x-500)<70&&y>293),'spill extends only near the building');
 const shifted=capture({...view,left:510},true);
 assert.deepEqual(shifted.get(key),night.get(key));
 assert.deepEqual(shifted.get('port-floor:512,0').centers,night.get(key).centers,'a light crossing a tile seam uses the same anchors');
});
test('HD-2D painted shore wave plays six frames at a fixed scale and crosses the waterline',()=>{
 const {env}=labelRenderer(),r=env.RENDERER;
 const cliff={naturalWidth:568,naturalHeight:512};
 const chunk={x:0,y:0,w:4500,h:900,houses:[],decor:{port:{bounds:{minY:180,maxY:780}}}};
 env.S2_ART_PROD_CACHE={loaded:true,finished:true,tiles:{stoneVariants:[],woodVariants:[],transitions:{h:[],v:[]}}};
 env.getS2Environment=()=>[{id:'cliff_north_rock',_img:cliff}];
 env.getS2Props=()=>[];
 const view={left:870,right:1830,top:0,bottom:650};
 const atlas={naturalWidth:1536,naturalHeight:144};
 const impactIDs=new Set();
 function capture(time,view,portShoreSplash=true,portWater=true,portShoreArt=atlas){
  const rows=[],sink={portWater,portShoreSplash,portShoreArt,Pass:{decal:1,actor:5},tile(){},shadow(){},
   portShoreImpact(id){impactIDs.add(id);},
   sprite(owner,x,y,depth,image,box,opts){if(opts.kind==='port-shore-splash')rows.push({x,y,depth,image,box,opts});},
   unsupported(reason){assert.fail(reason);}};
  r.publishPortFloor(sink,view,'ground',[chunk],time,view);
  return rows;
 }
 const frames=Array.from({length:85},(_,i)=>capture(i/10,view));
 const active=frames.findIndex(rows=>rows.some(row=>row.y>180));
 assert.ok(active>=0,'a crest advances onto the land');
 assert.ok(frames.slice(0,active).some(rows=>rows.some(row=>row.y<180)),'the crest approaches from the sea');
 assert.ok(frames.slice(active+1).some(rows=>rows.length===0),'the shoreline returns to rest');
 assert.ok(frames.filter(rows=>rows.length===0).length>frames.length*.6);
 const waves=frames.flat();
 assert.equal(new Set(waves.map(r=>r.box.u+','+r.box.v)).size,6);
 assert.ok(waves.every(r=>r.image===atlas&&r.box.dw>=492&&r.box.dw<=542&&r.box.dh/r.box.dw===72/512));
 assert.equal(new Set(waves.filter(r=>r.x===1053).map(r=>r.box.dw)).size,1);
 assert.ok(waves.every(row=>row.y<=222&&row.opts.alpha<=.85));
 assert.ok(impactIDs.size>=2);
 assert.deepEqual(capture(active/10,{...view,left:860,right:1840}),frames[active]);
 const wash=frames[active][0];
 const edge=wash.x+wash.box.dw/2;
 assert.ok(capture(active/10,{...view,left:edge-2,right:edge+4}).some(row=>row.x===wash.x),'the wide foam stays visible at the side of the camera');
 assert.deepEqual(capture(active/10,{...view,top:300}),[]);
 assert.deepEqual(capture(active/10,view,false),[]);
 assert.deepEqual(capture(active/10,view,true,false),[]);
 assert.deepEqual(capture(active/10,view,true,true,null),[],'missing candidate art is silent');
});
test('rain-port mist leaves the bank and combat anchors clear and separates offshore reefs',async()=>{
 const {rainPortReefMist}=await import('../js/hd2d/contract.mjs');
 const bank={minY:180,maxY:780};
 const courier=[0,550],boss=[450,490];
 const haze=(x,z,p=courier,b=boss)=>rainPortReefMist(x,z,bank,...p,...b);
 assert.equal(haze(0,180),0);
 assert.equal(haze(0,780),0);
 assert.equal(haze(700,169),0);
 const near=haze(700,120),middle=haze(700,70),distant=haze(700,-170);
 assert.ok(near>0&&near<middle&&middle<distant&&distant<=.26);
 assert.equal(haze(700,70,[700,150]),0,'courier keeps a clear shoreline');
 assert.equal(haze(700,70,courier,[700,170]),0,'boss keeps a clear shoreline');
 assert.ok(haze(700,850)>0&&haze(700,1000)>haze(700,850),'south water fades with distance too');
});
test('route prop art is translucent only when it covers an active answer',()=>{
 const {env,main,images}=labelRenderer(),r=env.RENDERER;
 env.KYOTO_SCENE_ART={image:()=>({naturalWidth:100,naturalHeight:300})};
 const prop={kind:'kyoto-stall',x:200,y:700,width:70};
 r.drawRouteProp(prop,null,null,1,[{x:200,y:500}]);assert.equal(images.at(-1)[0],.16);
 main.ctx.globalAlpha=1;r.drawRouteProp(prop,null,null);assert.equal(images.at(-1)[0],1);
});
test('J1 HD panel mounts only in exact DEV labs; public/utm/canvas routes keep it detached',async()=>{
  const gate=require('../js/dev-mode.js'),{requestsHD2D}=require('./helpers/hd2d-entry.cjs');
  const runtime=fs.readFileSync('js/hd2d/runtime.mjs','utf8');
  const entry=fs.readFileSync('js/hd2d-entry.mjs','utf8');
  const html=fs.readFileSync('index.html','utf8');
  assert.match(runtime,/const showPanel=portReview\|\|sakuraReview\|\|kyotoReview\|\|snowReview\|\|ferryReview\|\|yomiReview\|\|bambooReview/);
  assert.match(runtime,/if\(showPanel\)document\.body\.append\(panel\)/);
  assert.doesNotMatch(runtime,/if\(!publicMode\)document\.body\.append\(panel\)/,
    'panel must not mount merely because publicMode is false');
  // Internal configuration stays available on the detached panel in public play.
  assert.doesNotMatch(runtime,/hd2d-mode|drawCanvas|yokai\.s4\.renderer|canvasFrames\+\+/);
  assert.match(entry,/runtime\.mjs\?v=20261215-public-panel/);
  assert.match(html,/hd2d-entry\.mjs\?v=20261215-public-panel/);
  // Public, tracking-parameter and explicit-Canvas routes: no lab version (panel
  // stays detached in public HD; Canvas routes never even mount the runtime).
  for(const search of ['','?renderer=hd2d','?utm_source=class','?utm_source=class&renderer=hd2d','?fbclid=share']){
    const loc={hostname:'school.example',search,port:'443',pathname:'/yokai-delivery/'};
    assert.equal(gate.hd2dLabVersion(loc),null,search);
    assert.equal(gate.isPublicHD2D(loc),true,search);
  }
  assert.equal(requestsHD2D({hostname:'school.example',search:'?renderer=canvas&utm_source=class',port:'443',pathname:'/'},gate),true,
    'obsolete renderer parameter still loads HD');
  // Exact DEV lab routes are the only ones that mount the visible panel.
  for(const [port,search,version] of [['8857','?dev=1&hd2d=v07','v07'],['8858','?dev=1&hd2d=v08','v08']]){
    const loc={hostname:'127.0.0.1',port,search,pathname:'/'};
    assert.equal(gate.hd2dLabVersion(loc),version);
    assert.equal(gate.isPublicHD2D(loc),false);
    assert.equal(requestsHD2D(loc,gate),true);
  }
});
test('static pinned Three build has isolated RNG and license, no lab imports',()=>{
  const pkg=require('../package.json'),lock=require('../package-lock.json');
  assert.equal(pkg.dependencies.three,'0.187.0');assert.equal(lock.packages['node_modules/three'].version,'0.187.0');
  assert.ok(lock.packages['node_modules/three'].integrity.startsWith('sha512-'));
  for(const file of ['three.module.js','three.core.js']){
    const body=fs.readFileSync('js/hd2d/vendor/'+file,'utf8');
    assert.match(body,/import \{ visualRandom \} from '\.\.\/random\.mjs'/);
    assert.match(body,/const Math=Object.create\(globalThis.Math\); Math.random=visualRandom/);
  }
  assert.match(fs.readFileSync('js/hd2d/vendor/LICENSE','utf8'),/MIT License/);
  for(const file of ['runtime.mjs','world.mjs','environment.mjs','batches.mjs']){
    const src=fs.readFileSync('js/hd2d/'+file,'utf8');
    assert.doesNotMatch(src,/\/hd2d-v04r\/|\/hd2d-dev\/|fixed-lab\.html|scratch\//);
  }
  const entry=fs.readFileSync('js/hd2d-entry.mjs','utf8');
  assert.match(entry,/if\(typeof window!==['"]undefined['"]\)/);
  assert.match(entry,/import\('\.\/hd2d\/runtime\.mjs(?:\?v=[a-z0-9-]+)?'\)/);
});
test('approved derived player atlases are registered in inventory and media cache',()=>{
  const inv=require('../docs/ASSET_INVENTORY.json');
  const sw=fs.readFileSync('service-worker.js','utf8');
  for(const kind of ['idle','run','attack']){
    const p='assets/img/player/player__hd2d-'+kind+'.webp',data=fs.readFileSync(p);
    const hash=crypto.createHash('sha256').update(data).digest('hex'),row=inv.files.find(r=>r.path===p);
    assert.equal(row?.status,'canonical');assert.equal(row?.sha256,hash);
    assert.ok(sw.includes(JSON.stringify(p)+': '+JSON.stringify(hash.slice(0,24))));
  }
});
test('formal pillar halo cache has 17 bounded phases and retains native impact window',async()=>{
  const {pillarGlowSample}=await import('../js/hd2d/contract.mjs');
  const p={hits:1,broken:false,impactAt:1};assert.equal(pillarGlowSample(p,2),null);
  const bins=new Set();
  for(let i=0;i<600;i++){const t=3+i/60,s=pillarGlowSample(p,t);bins.add(s.bucket);
    assert.ok(Math.abs(Math.sin(t*4)-Math.sin(s.sampleTime*4))<=1/16+1e-9);
  }
  assert.equal(bins.size,17);
});
test('approved reefs retry transient errors and a stalled load without applying partial or stale art', async () => {
  const { createReefLoader }=await import('../js/hd2d/reef-loading.mjs');
  let time=0, count=0, stalled, stalledSignal;
  const modes=[],applied=[];
  const complete=['shelf','fault','islets'];
  const loader=createReefLoader({
    readApproved(signal){
      count++;
      if(count===1)throw new Error('HTTP 503');
      return complete;
    },
    decode:async (files,signal)=>{
      if(count===2){stalledSignal=signal;return new Promise(resolve=>{stalled=resolve;});}
      return files;
    },
    apply:(images,automatic)=>applied.push([images,automatic]),
    status:mode=>modes.push(mode),now:()=>time,timeoutMs:10,retryMs:12
  });
  await loader.tick();
  assert.deepEqual(modes,['loading','retrying']);
  assert.equal(loader.tick(),undefined);
  time=12;
  const second=loader.tick();
  assert.equal(loader.tick(),undefined);
  await second;
  assert.equal(stalledSignal.aborted,true);
  assert.deepEqual(modes,['loading','retrying','loading','failed']);
  assert.deepEqual(applied,[]);
  await loader.retry();
  stalled(['stale','stale','stale']);
  assert.equal(loader.tick(),undefined);
  assert.deepEqual(applied,[[complete,true]]);
  assert.deepEqual(modes,['loading','retrying','loading','failed','loading','ready']);
});

test('approved reefs recover on their second automatic attempt and a manual set wins over an in-flight load', async () => {
  const { createReefLoader }=await import('../js/hd2d/reef-loading.mjs');
  let requests=0;
  const applied=[],states=[];
  const loader=createReefLoader({
    readApproved(){
      if(++requests===1)return ['incomplete'];
      return ['shelf','fault','islets'];
    },
    decode:async files=>{assert.equal(files.length,3);return files;},
    apply:(files,automatic)=>applied.push([files,automatic]),
    status:state=>states.push(state),retryMs:0
  });
  await loader.tick();
  assert.deepEqual(applied,[]);
  await loader.tick();
  assert.equal(requests,2);
  assert.deepEqual(applied,[[['shelf','fault','islets'],true]]);
  await loader.manual(['incomplete']);
  assert.equal(states.at(-1),'failed');
  assert.equal(applied.length,1);

  const approved=loader.retry();
  const manual=loader.manual(['manual-shelf','manual-fault','manual-islets']);
  await Promise.all([approved,manual]);
  assert.deepEqual(applied.at(-1),[['manual-shelf','manual-fault','manual-islets'],false]);
  assert.equal(applied.length,2);
  assert.equal(states.at(-1),'ready');
});
