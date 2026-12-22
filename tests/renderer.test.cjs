const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function loadRenderer(width, height, dpr = 1, CanvasContext, coarse = false) {
  const canvases = [], texts = [], images = [], documentEvents = {};
  const gradient = { addColorStop() {} };
  function canvas() {
    const transforms = [], fills = [];
    const ctx = new Proxy({
      setTransform: (...args) => transforms.push(args),
      fillRect: (...args) => fills.push(args),
      fillText: text => texts.push(text), drawImage: (...args) => images.push(args),
      createLinearGradient: () => gradient, createRadialGradient: () => gradient,
      measureText: () => ({width:40})
    }, {get: (o,k) => k === 'isContextLost' ? o[k] : o[k] ?? (() => {})});
    const events = {};
    const c = {width:0, height:0, getContext: (...args) => { c.contextOptions = args[1] || null; return ctx; }, transforms, fills, ctx,
      events, addEventListener: (type, handler) => { events[type] = handler; }};
    canvases.push(c); return c;
  }
  const main = canvas();
  const env = {innerWidth:width, innerHeight:height, devicePixelRatio:dpr,
    matchMedia:query=>({matches:coarse && query==='(pointer: coarse)',addEventListener:(type,fn)=>{if(query.includes('reduced-motion'))env.motionChange=fn;}}), document:{createElement:canvas,addEventListener:(type,handler)=>{documentEvents[type]=handler;}}, ART:{}, UI:{readableFont: () => '20px sans-serif'}, CanvasRenderingContext2D:CanvasContext};
  env.window=env;
  const context=vm.createContext(env);
  for (const name of ['viewport','renderer']) vm.runInContext(fs.readFileSync(`js/${name}.js`,'utf8'),context);
  context.RENDERER.init(main);
  return {env:context, main, canvases, texts, images, documentEvents};
}
test('dense damage text limits per-hit clutter while preserving Boss and status feedback', () => {
  const r=loadRenderer(900,600);
  const draw=r.env.RENDERER;
  for(let i=0;i<33;i++)draw.spawnDamageNumber(i,200,100,i%2===0);
  draw.spawnDamageNumber(99,200,100,false,null,true);
  draw.spawnDamageNumber('結界',200,100);
  draw.drawDamageNumbers();
  assert.ok(r.texts.length<=18);
  assert.ok(r.texts.includes('99'));
  assert.ok(r.texts.includes('結界'));
});
test('a foreground roof lets the courier show through only in the overlapping footprint', () => {
  const r=loadRenderer(900,600);
  const drawn=[], stack=[], roof={naturalWidth:180,naturalHeight:160};
  const c=r.main.ctx;
  c.globalAlpha=1;
  c.save=()=>stack.push(c.globalAlpha);
  c.restore=()=>{c.globalAlpha=stack.pop();};
  c.drawImage=img=>{if(img===roof)drawn.push(c.globalAlpha);};
  r.env.ART.house_shop=roof;
  for(const tilt of [.6,1]){
    r.env.VIEWPORT.setTiltScale(tilt);
    const house={x:200,y:300,bType:'house_shop'};
    r.env.RENDERER.drawHouse(house,292,200);
    r.env.RENDERER.drawHouse(house,292,400);
    r.env.RENDERER.drawHouse(house,365,200);
    assert.ok(drawn.at(-3)<.65);
    assert.deepEqual(drawn.slice(-2),[1,1]);
    assert.equal(c.globalAlpha,1);
  }
});
test('torii and sakura stay in the same live actor pass at 2D, mid-tilt and 2.5D',()=>{
  const r=loadRenderer(900,600);
  const torii={complete:true,naturalWidth:400,naturalHeight:480};
  const sakura={complete:true,naturalWidth:250,naturalHeight:450};
  r.env.ART.prop_torii=torii;r.env.ART.prop_sakura=sakura;
  const tree={x:270,y:335};
  const chunk={x:0,y:0,w:900,h:600,name:'夜行町',sub:'商街',decor:{torii:true,sakuraTrees:[tree]}};
  const actor={torii:chunk,y:336};
  const renderAt=(tilt)=>{
    const prev= r.images.length;
    r.env.VIEWPORT.setTiltScale(1);
    if(tilt===0.8){r.env.VIEWPORT.animateTiltScale(.6,.8);r.env.VIEWPORT.advanceTilt(.4);}
    else r.env.VIEWPORT.setTiltScale(tilt);
    r.env.RENDERER.drawGround(0,600,[chunk],'ground_dirt');
    assert.equal(r.images.slice(prev).filter(call=>call[0]===torii||call[0]===sakura).length,0,
      'no static cached torii/tree at any angle');
    const before=r.images.length;
    r.env.RENDERER.drawDecorActor(actor);
    r.env.RENDERER.drawDecorActor({tree,y:tree.y});
    const calls=r.images.slice(before).filter(call=>call[0]===torii||call[0]===sakura);
    assert.deepEqual(calls.map(call=>call[0]),[torii,sakura],
      'both sprites have a live image pass in every view');
  };
  for(const k of [1,.8,.6,1,.8,.6])renderAt(k);
});

test('actor shadows are world-space floor marks, never warped with upright sprites',()=>{
  const r=loadRenderer(900,600),events=[],ellipses=[];
  r.env.VIEWPORT.setTiltScale(.6);
  r.main.ctx.ellipse=(...args)=>{events.push('shadow');ellipses.push(args);};
  r.main.ctx.scale=(...args)=>events.push('upright');
  r.env.ART.prop_torii={naturalWidth:350,naturalHeight:380};
  const chunk={x:0,y:0,w:900,h:600,decor:{torii:true}};
  r.env.RENDERER.drawDecorActor({torii:chunk});
  assert.deepEqual(ellipses.map(p=>p.slice(0,4)),[[400,338,23,8],[500,338,23,8]]);
  assert.ok(events.indexOf('shadow')<events.indexOf('upright'),
    'torii contact shadows are drawn before vertical inverse-scale');
  ellipses.length=0;events.length=0;
  r.env.RENDERER.drawPlayerShadow({x:460,y:240},0,{x:0,y:0});
  assert.deepEqual(ellipses[0].slice(0,4),[460,262,28,11]);
  r.env.RENDERER.drawPlayer({x:460,y:240,faceX:1},false,0,0,{x:0,y:0});
  assert.equal(ellipses.length,1,'upright courier sprite does not repaint floor shadow');
  ellipses.length=0;
  r.env.RENDERER.drawHouseShadow({x:400,y:240,bType:"house_shop"});
  assert.deepEqual(ellipses[0].slice(0,4),[400,288,70,12],
    'approved larger building contact shadow remains on the ground pass');
  ellipses.length=0;
  r.env.RENDERER.drawMonsterShadow({type:'ghost',x:100,y:200});
  assert.deepEqual(ellipses[0].slice(0,4),[100,200+19/.6,22,8.8],
    'floor shadow reaches the existing upright foot offset');
});


test('SpriteCook developer flag cannot override the production player contact shadow',()=>{
  const r=loadRenderer(900,600),ellipses=[];
  const P={x:460,y:240};
  r.main.ctx.ellipse=(...args)=>ellipses.push(args);
  r.env.RENDERER.drawPlayerShadow(P,0,{x:0,y:0});
  assert.equal(ellipses.at(-1)[1],262);
  r.env.SPRITECOOK_DEV={enabled:true};
  r.env.RENDERER.drawPlayerShadow(P,0,{x:0,y:0});
  assert.equal(ellipses.at(-1)[1],262);
  assert.equal(ellipses.at(-1)[2],28);
  assert.equal(ellipses.at(-1)[3],11);
});

test('finale V3 knockdown/victory beat a ready legacy atlas in Canvas and HD present',()=>{
  const r=loadRenderer(900,600);
  const atlasImg={naturalWidth:3840,naturalHeight:640};
  const kdImg={naturalWidth:1280,naturalHeight:1024};
  const vicImg={naturalWidth:832,naturalHeight:1024};
  const boxFor=(img)=>({sx:0,sy:0,sw:img.naturalWidth,sh:1024,dx:-(img.naturalWidth/2)*(114/1024),dy:-989*(114/1024),dw:img.naturalWidth*(114/1024),dh:114});
  let atlasCalls=0;
  r.env.SPRITECOOK_DEV={
    enabled:true,
    ready:(kind)=>kind==="idle"||kind==="run",
    frame:()=>{atlasCalls++;return{image:atlasImg,index:3,footPad:20};},
    drawSlash:()=>{throw new Error('legacy atlas blade must not draw over V3 finale');}
  };
  r.env.PLAYER_V3_LIVE={
    enabled:true,
    isReady:(a)=>a==="idle",
    pick:(sig)=>{
      if(sig.knockdownT!=null)return{action:"knockdown",frame:3,image:kdImg,box:boxFor(kdImg)};
      if(sig.victoryT!=null)return{action:"victory",frame:2,image:vicImg,box:boxFor(vicImg)};
      return null;
    }
  };
  r.env.ART.player_idle_v2={naturalWidth:832,naturalHeight:1024};
  const P={x:460,y:300,faceX:1};
  for(const [opts,img,action] of [[{knockdownT:0.2},kdImg,"knockdown"],[{victoryT:0.2,suppress:true},vicImg,"victory"]]){
    const before=r.images.length;
    r.env.RENDERER.drawPlayer({...P},false,0,5,{x:0,y:0},0,false,false,230,null,opts);
    const calls=r.images.slice(before);
    assert.ok(calls.some(c=>c[0]===img),`Canvas draws V3 ${action} over ready atlas`);
    assert.ok(!calls.some(c=>c[0]===atlasImg),`Canvas never draws legacy atlas for ${action}`);
    const sprites=[];
    const present={Pass:{actor:1},sprite:(...args)=>sprites.push(args),
      drawImages:()=>{throw new Error('no legacy blade pass over V3 finale');},
      unsupported:(m)=>{throw new Error(m);}};
    r.env.RENDERER.drawPlayer({...P},false,0,5,{x:0,y:0},0,false,false,230,present,opts);
    assert.equal(sprites.length,1,`HD present draws one sprite for ${action}`);
    assert.equal(sprites[0][4],img,`HD present uses V3 ${action} image`);
    assert.ok(sprites[0][6].phase.includes(`player-v3-${action}`),`HD phase telemetry names ${action}`);
    const b=boxFor(img);
    assert.ok(Math.abs(b.dy+989*(b.dh/1024))<1e-9,`${action} box bottom on shared ground`);
  }
  assert.equal(atlasCalls,0,'legacy atlas frame supplier never consulted when a V3 candidate wins');
  const ellipses=[];
  r.main.ctx.ellipse=(...a)=>ellipses.push(a);
  r.env.RENDERER.drawPlayerShadow({x:460,y:300},0,{x:0,y:0});
  assert.equal(ellipses.at(-1)[1],302,'V3-ready contact shadow at ground+2, under the grounded feet');
});

test('Boss world sprite keeps its seal ring but does not draw a duplicate local HP bar', () => {
  const r = loadRenderer(900,600);
  const localBars = [], rings = [];
  r.main.ctx.roundRect = (...args) => localBars.push(args);
  r.main.ctx.arc = (...args) => rings.push(args);
  r.env.RENDERER.drawMonster(
    {type:'boss',x:400,y:300,hp:150,max:300,shield:true,flash:0,wob:0},
    {x:200,y:300},1
  );
  assert.ok(rings.some(a=>a[2]===68), 'boss seal ring remains visible while shielded');
  assert.equal(localBars.length,0,'boss sprite draws no foot HP strip; HUD owns the only HP bar');
});

test('roundRect fallback supports scalar and numeric corner lists, scales radii, and preserves native implementations',()=>{
  const calls=[];
  class Legacy {moveTo(...a){calls.push(['move',...a]);}arcTo(...a){calls.push(['arc',...a]);}closePath(){calls.push(['close']);}}
  loadRenderer(900,600,1,Legacy);const ctx=new Legacy();
  assert.equal(typeof ctx.roundRect,'function');
  assert.equal(ctx.roundRect(0,0,100,40,[10,20]),undefined);
  assert.deepEqual(calls.filter(c=>c[0]==='arc').map(c=>c.at(-1)),[20,10,20,10]);
  calls.length=0;ctx.roundRect(0,0,20,10,20);assert.ok(calls.filter(c=>c[0]==='arc').every(c=>c.at(-1)===5));
  calls.length=0;ctx.roundRect(100,0,-100,40,[1,2,3,4]);assert.deepEqual(calls.filter(c=>c[0]==='arc').map(c=>c.at(-1)),[1,4,3,2]);
  assert.throws(()=>ctx.roundRect(0,0,10,10,[]),{name:'RangeError'});
  assert.throws(()=>ctx.roundRect(0,0,10,10,-1),{name:'RangeError'});
  class Native extends Legacy {roundRect(){return 'native';}}const native=Native.prototype.roundRect;
  loadRenderer(900,600,1,Native);assert.equal(Native.prototype.roundRect,native);
});

test('enemy movement alternates a second drawing; attacks override walking and reduced motion keeps walking static',()=>{
  const r=loadRenderer(900,600),base={naturalWidth:184,naturalHeight:208},atlas={naturalWidth:1774,naturalHeight:887};
  r.env.ART.ghost=base;r.env.ART.ghost_motion_v1=atlas;
  const e={type:'ghost',x:450,y:300,walking:true,wob:0};
  r.env.RENDERER.drawMonster(e,{x:600},0);assert.equal(r.images.at(-1)[0],base);
  r.env.RENDERER.drawMonster(e,{x:600},0.2);assert.equal(r.images.at(-1)[0],atlas);
  e.attackT=0.2;r.env.RENDERER.drawMonster(e,{x:600},0);assert.ok(r.images.at(-1)[1]>=atlas.naturalWidth/2);
  r.env.motionChange({matches:true});e.attackT=0;r.env.RENDERER.drawMonster(e,{x:600},0.2);assert.equal(r.images.at(-1)[0],base);
});

test('dash uses its dedicated drawing and absent new art falls back to existing sprites',()=>{
  const r=loadRenderer(900,600),base={naturalWidth:216,naturalHeight:352},dash={naturalWidth:1024,naturalHeight:1024};
  r.env.ART.player_idle_v2=base;r.env.ART.player_dash_v2=dash;
  r.env.RENDERER.drawPlayer({x:450,y:300},true,0,0,{x:0,y:0});assert.equal(r.images.at(-1)[0],dash);
  delete r.env.ART.player_dash_v2;r.env.RENDERER.drawPlayer({x:450,y:300},true,0,0,{x:0,y:0});assert.equal(r.images.at(-1)[0],base);
});

test('approved courier action sprites switch by walking, slashing, dashing and genuine damage',()=>{
  const r=loadRenderer(900,600);
  const keys=['player_walk_left_v2','player_walk_right_v2','player_dash_v2','player_hurt_v2','player_attack_v2'];
  const art=Object.fromEntries(keys.map(key=>[key,{naturalWidth:832,naturalHeight:1024}]));
  Object.assign(r.env.ART,art);
  const P={x:450,y:300,faceX:1},move={x:1,y:0};
  const shown=(dash,inv,time,motion,slash=false,hurt=false)=>{
    r.env.RENDERER.drawPlayer(P,dash,inv,time,motion,0,slash,hurt);
    return r.images.at(-1);
  };
  assert.equal(shown(false,0,0,move)[0],art.player_walk_left_v2);
  assert.equal(shown(false,0,0.2,move)[0],art.player_walk_right_v2);
  assert.equal(shown(false,0,0,{x:0,y:0})[0],art.player_walk_left_v2,'idle retains new character');
  assert.equal(shown(false,0,0,move,true)[0],art.player_attack_v2,'slash overrides gait');
  assert.equal(shown(true,0.4,0,move)[0],art.player_dash_v2,'dash invulnerability is not hurt');
  assert.equal(shown(false,1,0,move)[0],art.player_walk_left_v2,'other invincibility is not hurt');
  assert.equal(shown(true,1,0,move,true,true)[0],art.player_hurt_v2,'real damage pose takes priority');
  assert.equal(shown(false,0,0,move,true)[4],1024,'full art is uncropped');
  assert.equal(shown(false,0,0,move,true)[8],114,'new full-body sprites use same display height');
});

test('missing action art falls back to the current idle sprite',()=>{
  const r=loadRenderer(900,600),old={naturalWidth:216,naturalHeight:352};
  r.env.ART.player_idle_v2=old;
  r.env.RENDERER.drawPlayer({x:450,y:300},false,0,0,{x:0,y:0});
  assert.equal(r.images.at(-1)[0],old);
  r.env.RENDERER.drawPlayer({x:450,y:300},false,0,0,{x:1,y:0},0,true,true);
  assert.equal(r.images.at(-1)[0],old,'no missing transparent sprite or blank player');
});

test('missing specialized enemy art uses the fallback image crop rather than an incompatible atlas rectangle',()=>{
  const r=loadRenderer(900,600),ghost={naturalWidth:149,naturalHeight:208};r.env.ART.ghost=ghost;
  r.env.RENDERER.drawMonster({type:'runner',x:450,y:300},{x:600},0);
  const a=r.images.at(-1);assert.equal(a[0],ghost);assert.ok(a[1]+a[3]<=ghost.naturalWidth);
});

test('misdelivery monster word badge stays above the face',()=>{
  const src=fs.readFileSync('js/renderer.js','utf8');
  assert.match(src,/const badgeY = e\.y - 108/);
  assert.doesNotMatch(src,/roundRect\(e\.x - bw \/ 2, e\.y - 72/);
});

test('atlas crops stay inside shipped images and every frame shares its requested ground anchor',()=>{
  const r=loadRenderer(900,600);
  const names=['ghost','runner','boss','mis','tank','shooter'].map(k=>k+'_motion_v1').concat(['player_win_v1','player_kneel_v1','map_night_town_v1','map_rain_port_v1']);
  for(const name of names){
    const mob=/^(ghost|runner|mis|tank|shooter)_motion_v1$/.exec(name);
    let image;
    if(mob||/^(player_|map_)/.test(name)){
      // Validate current WebP pixels instead of retired PNG masters.
      const webpPath=mob?`assets/img/enemies/${mob[1]}/${mob[1]}__motion-sheet.webp`
        :name==='player_win_v1'?'assets/img/player/player__win-legacy.webp'
        :name==='player_kneel_v1'?'assets/img/player/player__kneel-legacy.webp'
        :name==='map_night_town_v1'?'assets/img/stages/night-town/scenery/terrain/map__night-town.webp'
        :name==='map_rain_port_v1'?'assets/img/stages/rain-port/scenery/terrain/map__rain-port.webp'
        :`assets/img/${name}.webp`;
      const webp=fs.readFileSync(webpPath);
      assert.equal(webp.toString('ascii',0,4),'RIFF');
      assert.equal(webp.toString('ascii',8,12),'WEBP');
      const kind=webp.toString('ascii',12,16);
      if(kind==='VP8X')image={naturalWidth:1+webp.readUIntLE(24,3),naturalHeight:1+webp.readUIntLE(27,3)};
      else if(kind==='VP8L'){
        assert.equal(webp[20],0x2f);
        const bits=webp.readUInt32LE(21);
        image={naturalWidth:1+(bits&0x3fff),naturalHeight:1+((bits>>>14)&0x3fff)};
      }else{
        assert.equal(kind,'VP8 ');
        assert.equal(webp.readUIntLE(23,3),0x2a019d);
        image={naturalWidth:webp.readUInt16LE(26)&0x3fff,naturalHeight:webp.readUInt16LE(28)&0x3fff};
      }
    }else{
      const png=fs.readFileSync(name==='boss_motion_v1'?'assets/img/stages/night-town/bosses/night-town-boss/boss__motion-sheet-root.png':`assets/img/${name}.png`);
      image={naturalWidth:png.readUInt32BE(16),naturalHeight:png.readUInt32BE(20)};
    }
    for(const i of [0,1]){
      const b=r.env.RENDERER.drawFrame(r.main.ctx,image,name,i,50,80,100);
      assert.ok(b.sx>=0&&b.sy>=0&&b.sx+b.sw<=image.naturalWidth&&b.sy+b.sh<=image.naturalHeight,name);
      assert.ok(Math.abs(b.dy+b.dh-80)<1e-8,name);
    }
  }
});

test('half-size movement atlases preserve layout and crop within their actual pixels',()=>{
  const r=loadRenderer(900,600),full={naturalWidth:1774,naturalHeight:887},small={naturalWidth:887,naturalHeight:444};
  for(const key of ['ghost_motion_v1','boss_motion_v1','map_night_town_v1','map_rain_port_v1']) for(const i of [0,1]){
    const a=r.env.RENDERER.drawFrame(r.main.ctx,full,key,i,50,80,100),b=r.env.RENDERER.drawFrame(r.main.ctx,small,key,i,50,80,100);
    assert.ok(b.sx+b.sw<=small.naturalWidth&&b.sy+b.sh<=small.naturalHeight,key);
    for(const k of ['dx','dy','dw','dh']) assert.equal(b[k],a[k],key+' '+k);
  }
});

test('shield labels remain text and effects expire even during hit stop', () => {
  const r=loadRenderer(900,600);
  r.env.RENDERER.spawnDamageNumber('結界',100,100);
  r.env.RENDERER.drawDamageNumbers();
  assert.ok(r.texts.includes('結界'));
  r.env.RENDERER.triggerShake(14);r.env.RENDERER.triggerHitStop(1);
  r.env.RENDERER.updateEffects(0.8);r.texts.length=0;r.env.RENDERER.drawDamageNumbers();
  assert.equal(r.texts.length,0);
  assert.deepEqual({...r.env.RENDERER.getShakeOffset()},{x:0,y:0});
});

test('50-enemy AoE storms bound damage-label drawing without hiding crit/status feedback',()=>{
  const r=loadRenderer(900,600);
  for(let i=0;i<700;i++)r.env.RENDERER.spawnDamageNumber(9,100,120);
  r.env.RENDERER.spawnDamageNumber('結界',100,120);
  r.env.RENDERER.spawnDamageNumber(14.4,100,120,true);
  r.env.RENDERER.drawDamageNumbers();
  assert.ok(r.texts.length<=96,'no unbounded strokeText/fillText work each frame');
  assert.ok(r.texts.includes('結界'),'non-numeric status feedback is not discarded');
  assert.ok(r.texts.includes('14.4'),'critical-hit feedback remains legible');
});

test('same-size resize keeps both Canvas backings intact',()=>{
  const r = loadRenderer(900,600,2);
  const before = r.env.RENDERER.performanceStats();
  r.env.RENDERER.resize();
  const after = r.env.RENDERER.performanceStats();
  assert.equal(after.mainResets,before.mainResets);
  assert.equal(after.lightResets,before.lightResets);
  assert.equal(after.stores.main.pixels,before.stores.main.pixels);
});

test('terrain context loss allows native restoration and redraws with the original render state',()=>{
  const r=loadRenderer(900,600);
  const ground={complete:true,naturalWidth:512,naturalHeight:512};
  r.env.ART.ground=ground;
  const draw=()=>r.env.RENDERER.drawGround(0,600,[],'ground','night-town');
  draw();
  const terrain=r.canvases.at(-1);
  assert.ok(terrain,'offscreen terrain registers recovery handlers');
  const transform=terrain.transforms.at(-1);
  const n=r.env.RENDERER.groundCacheStats().builds;
  const loss=new Event('contextlost',{cancelable:true});
  terrain.events.contextlost(loss);
  assert.equal(loss.defaultPrevented,false);
  r.images.length=0;
  draw();
  assert.equal(r.env.RENDERER.groundCacheStats().builds,n,'no rebuild during native loss');
  assert.ok(r.images.some(([image])=>image===ground),'draws real tiles from the main canvas in the meantime');
  assert.ok(r.images.every(([image])=>image!==terrain),'never submits the lost backing');

  Object.assign(terrain.ctx,{imageSmoothingEnabled:true,globalAlpha:.5,globalCompositeOperation:'copy'});
  terrain.transforms.length=0;
  terrain.events.contextrestored();
  draw();
  assert.equal(r.env.RENDERER.groundCacheStats().builds,n+1);
  assert.equal(r.images.at(-1)[0],terrain);
  assert.deepEqual(terrain.transforms.at(-1),transform);
  assert.equal(terrain.ctx.imageSmoothingEnabled,false);
  assert.equal(terrain.ctx.globalAlpha,1);
  assert.equal(terrain.ctx.globalCompositeOperation,'source-over');
  draw();
  assert.equal(r.env.RENDERER.groundCacheStats().builds,n+1,'restored terrain stays cached');
});

test('terrain detects a lost cached context without a contextlost event',()=>{
  const r=loadRenderer(900,600);
  const draw=()=>r.env.RENDERER.drawGround(0,600,[],'ground','night-town');
  let now=10000;
  r.env.Date={now:()=>now};
  draw();
  const terrain=r.canvases.at(-1);
  terrain.ctx.isContextLost=()=>true;
  r.images.length=0;
  draw();
  assert.ok(r.images.every(([image])=>image!==terrain),'valid cache metadata does not hide context failure');
  assert.equal(r.main.fills.length,1);
  terrain.ctx.isContextLost=()=>false;
  now+=1000;
  draw();
  assert.equal(r.images.at(-1)[0],terrain);
});

test('terrain retries with capped backoff and can recover on foreground without Canvas events',()=>{
  const r=loadRenderer(900,600);
  const draw=()=>r.env.RENDERER.drawGround(0,600,[],'ground','night-town');
  const create=r.env.document.createElement;
  let now=10000, getCalls=0, unavailable=true;
  r.env.Date={now:()=>now};
  r.env.document.createElement=()=>{
    const canvas=create(), get=canvas.getContext;
    canvas.getContext=(...args)=>{getCalls++; return unavailable ? null : get(...args);};
    return canvas;
  };
  for(let frame=0;frame<600;frame++){
    draw();
    now+=17;
  }
  assert.equal(r.main.fills.length,600,'fallback continues to cover the viewport');
  assert.equal(getCalls,3,'retry attempts back off over several seconds');
  assert.equal(r.env.RENDERER.performanceStats().terrainResets,0,'unavailable context never grows a large backing');
  assert.equal(r.env.RENDERER.groundCacheStats().builds,0);

  unavailable=false;
  r.env.document.hidden=false;
  r.documentEvents.visibilitychange();
  draw();
  assert.equal(r.images.at(-1)[0],r.canvases.at(-1));
  assert.equal(r.env.RENDERER.groundCacheStats().builds,1);
});

test('terrain that loses its context during backing resize falls back without publishing a blank cache',()=>{
  const r=loadRenderer(900,600);
  const create=r.env.document.createElement;
  r.env.document.createElement=()=>{
    const canvas=create(), get=canvas.getContext;
    canvas.getContext=(...args)=>canvas.width > 300 ? null : get(...args);
    return canvas;
  };
  r.env.RENDERER.drawGround(0,600,[],'ground','night-town');
  assert.equal(r.images.length,0);
  assert.equal(r.main.fills.length,1);
  assert.equal(r.env.RENDERER.performanceStats().terrainFallbacks,1);
  assert.equal(r.env.RENDERER.groundCacheStats().builds,0);
});

test('projected terrain reduces the backing height and repaint mode avoids self copies',()=>{
  const r=loadRenderer(900,600);
  r.env.VIEWPORT.setTiltScale(.6);
  const draw=()=>r.env.RENDERER.drawGround(0,600,[],'ground','night-town');
  draw();
  const original = r.env.RENDERER.performanceStats().stores.terrain;
  r.env.PORT_PERF={config:{terrainCache:'repaint'}};
  draw();
  const projected = r.env.RENDERER.performanceStats().stores.terrain;
  assert.equal(projected.width,original.width);
  assert.ok(Math.abs(projected.height-original.height*.6)<=1);
  r.env.RENDERER.setCam(160,0);
  draw();
  assert.equal(r.env.RENDERER.performanceStats().terrainScrollCopies,0);
  assert.equal(r.env.RENDERER.performanceStats().terrainPaints,3);
  r.env.PORT_PERF.config.terrainCache='original';
  draw();
  assert.equal(r.env.RENDERER.performanceStats().stores.terrain.height,original.height);
});

test('an undrawable terrain backing is replaced after a delay and releases the old backing',()=>{
  const r=loadRenderer(900,600);
  const draw=()=>r.env.RENDERER.drawGround(0,600,[],'ground','night-town');
  let now=10000;
  r.env.Date={now:()=>now};
  draw();
  const terrain=r.canvases.at(-1), drawImage=r.main.ctx.drawImage;
  r.main.ctx.drawImage=(image,...args)=>{
    if(image===terrain) throw new DOMException('unavailable','InvalidStateError');
    drawImage(image,...args);
  };
  draw();
  draw();
  assert.equal(r.main.fills.length,2);
  assert.equal(r.canvases.at(-1),terrain,'replacement does not allocate on the failing frames');
  now+=1000;
  draw();
  const replacement=r.canvases.at(-1);
  assert.notEqual(replacement,terrain);
  assert.equal(terrain.width,1);
  assert.equal(terrain.height,1);
  assert.equal(r.images.at(-1)[0],replacement);
  terrain.events.contextrestored();
  draw();
  assert.equal(r.env.RENDERER.groundCacheStats().builds,2,'a late event from a released canvas cannot invalidate the replacement');
});

test('reduced motion disables shake and hit stop', () => {
  const r=loadRenderer(900,600);r.env.motionChange({matches:true});
  r.env.RENDERER.triggerShake(14);r.env.RENDERER.triggerHitStop(1);
  assert.deepEqual({...r.env.RENDERER.getShakeOffset()},{x:0,y:0});
  assert.equal(r.env.RENDERER.updateEffects(0.01),false);
});

test('first katana slash never uses the legacy raster while the correct Lv1 image is loading',()=>{
  const r=loadRenderer(900,600),legacy={naturalWidth:261,naturalHeight:300};
  r.env.ART.katana_wave_ukiyoe=legacy;
  const requests=[];let ranked=null,arcs=0;
  r.env.skillVfxArt=(id,rank)=>{requests.push([id,rank]);return ranked;};
  r.main.ctx.arc=()=>arcs++;
  r.env.RENDERER.addSlashArc(0,0,120,0,2.2,1);
  r.env.RENDERER.drawSlashArcs();
  assert.equal(requests[0][0],'katana');assert.equal(requests[0][1],1);
  assert.equal(r.images.length,0,'never draw katana.webp on the first slash');
  assert.ok(arcs>0,'show the Canvas crescent instead of the wrong raster on a slow connection');

  ranked={naturalWidth:512,naturalHeight:512};r.images.length=0;
  const before=arcs;r.env.RENDERER.drawSlashArcs();
  assert.ok(r.images.some(args=>args[0]===ranked),'once loaded, use katana_l1.webp on that same attack');
  assert.ok(!r.images.some(args=>args[0]===legacy));
  assert.equal(arcs,before,'ranked art replaces the Canvas fallback');
});

test('katana renderer uses the correct ranked raster without mirroring it',()=>{
  const r=loadRenderer(900,600),legacy={naturalWidth:261,naturalHeight:300},rank4={naturalWidth:300,naturalHeight:220},scales=[];
  r.main.ctx.scale=(...args)=>scales.push(args);
  r.env.ART.katana_wave_ukiyoe=legacy;r.env.ART.katana_l4=rank4;
  r.env.skillVfxArt=(id,rank)=>id==='katana'?r.env.ART['katana_l'+rank]:null;
  r.env.RENDERER.addSlashArc(0,0,120,0,2.2,4);r.env.RENDERER.drawSlashArcs();
  assert.ok(r.images.some(a=>a[0]===rank4));
  assert.ok(!r.images.some(a=>a[0]===legacy));
  assert.ok(!scales.some(([x,y])=>x===-1&&y===1),'five-rank katana art already faces the intended direction and must not be mirrored');
});

test('katana Lv1-Lv4 ranked slashes stay close to the courier instead of floating far forward',()=>{
  const r=loadRenderer(900,600),art={naturalWidth:1254,naturalHeight:1254},translates=[];
  r.main.ctx.translate=(...args)=>translates.push(args);
  r.env.ART.katana_l4=art;
  r.env.skillVfxArt=(id,rank)=>id==='katana'&&rank===4?art:null;
  r.env.RENDERER.addSlashArc(0,0,120,0,2.2,4);
  r.env.RENDERER.drawSlashArcs();
  const forwardTranslations=translates.filter(([x,y])=>x>0&&y===0).map(([x])=>x);
  assert.ok(forwardTranslations.length>0);
  assert.ok(Math.max(...forwardTranslations)<45,'Lv4 local slash should remain attached to the player-side attack origin');
});

test('Canvas backings preserve viewport mapping within bounded raster budgets', () => {
  for (const [width,height,dpr] of [[1920,1080,1],[844,390,3],[1280,800,1.25]]) {
    const r=loadRenderer(width,height,dpr), light=r.canvases[1];
    const density=r.env.RENDERER.getDpr(), v=r.env.VIEWPORT.get();
    assert.ok(density<=Math.min(dpr,2));assert.ok(density>=0.45);
    assert.ok(r.main.width*r.main.height<=(Math.min(width,height)<600?1280000:2073600)+5000);
    assert.deepEqual([r.main.width,r.main.height],[Math.round(width*density),Math.round(height*density)]);
    assert.ok(light.width*light.height<=282000);
    assert.ok(light.width<=width && light.height<=height);
    const transform=light.transforms.at(-1);
    assert.ok(Math.abs(transform[0]/v.scale-light.width/width)<1/width);
    assert.equal(transform[4],v.offsetX*transform[0]);
    assert.equal(r.main.ctx.imageSmoothingQuality,'medium');
    assert.equal(r.main.contextOptions.alpha,false);
    assert.equal(light.contextOptions,null);
    r.env.RENDERER.renderLighting({x:450,y:300},[],95,0,600);
    const overlay=r.images.find(args=>args[0]===light);
    assert.ok(overlay);
    assert.deepEqual(overlay.slice(1),[-v.offsetX,-v.offsetY,v.width,v.height]);
  }
});

test('large high-DPR windows do not multiply the scene into over six million pixels',()=>{
  const r=loadRenderer(1680,949,2);
  assert.ok(r.main.width*r.main.height<=2073600+5000);
  assert.ok(r.env.RENDERER.getDpr()<2);
});

test('soft lighting raster stays bounded while the final layer covers the full viewport',()=>{
  const r=loadRenderer(1680,949,2),light=r.canvases[1],v=r.env.VIEWPORT.get();
  assert.ok(light.width*light.height<=502000);
  r.env.RENDERER.renderLighting({x:450,y:300},[],100,0,600);
  assert.deepEqual(r.images.find(args=>args[0]===light).slice(1),[-v.offsetX,-v.offsetY,v.width,v.height]);
});

test('static terrain reuses one buffered canvas and refreshes for camera bounds and late assets',()=>{
  const r=loadRenderer(900,600),count=r.canvases.length;
  const chunks=[{x:0,y:0,w:900,h:600,cx:0,theme:'market',name:'街',sub:''}];
  r.env.RENDERER.drawGround(0,600,chunks,'ground_dirt');
  assert.equal(r.canvases.length,count+1);const cached=r.canvases.at(-1),fills=cached.fills.length;
  r.env.RENDERER.setCam(40,40);r.env.RENDERER.drawGround(1,600,chunks,'ground_dirt');
  assert.equal(cached.fills.length,fills);assert.equal(r.images.at(-1)[0],cached);
  r.env.RENDERER.setCam(250,0);r.env.RENDERER.drawGround(2,600,chunks,'ground_dirt');
  assert.ok(cached.fills.length>fills);const shifted=cached.fills.length;
  r.env.ART.ground_dirt={complete:true,naturalWidth:512};r.env.RENDERER.drawGround(3,600,chunks,'ground_dirt');
  assert.ok(cached.fills.length>shifted);const loaded=cached.fills.length;
  r.env.RENDERER.drawGround(4,600,[{...chunks[0],theme:'mystic'}],'ground_dirt');assert.ok(cached.fills.length>loaded);
  assert.equal(r.canvases.length,count+1);
});

test('scrolling terrain reuses the already-painted overlap and repaints only the newly exposed strip',()=>{
  const r=loadRenderer(900,600);
  const chunks=[{x:0,y:0,w:900,h:600,cx:0,theme:'market',name:'街',sub:''}];
  r.env.RENDERER.drawGround(0,600,chunks,'ground_dirt');
  const cache=r.canvases.at(-1), beforeDraws=r.images.length, beforeFills=cache.fills.length;
  r.env.RENDERER.setCam(250,0);
  r.env.RENDERER.drawGround(1,600,chunks,'ground_dirt');
  const draws=r.images.slice(beforeDraws);
  assert.ok(draws.some(args=>args[0]===cache && args.length===3),'buffer must scroll-copy the overlap, not redraw everything');
  const fills=cache.fills.slice(beforeFills).filter(args=>args.length===4);
  assert.ok(fills.length>0 && fills.every(args=>args[2]<500),
    'new terrain fill should be limited to a narrow exposed strip');
  assert.equal(r.canvases.at(-1),cache,'no extra full-size raster buffer is allocated');
});

test('streaming unrelated offscreen chunks does not invalidate visible terrain',()=>{
  const r=loadRenderer(900,600);
  const near={x:0,y:0,w:900,h:600,cx:0,theme:'market',name:'街',sub:''};
  const far={x:9000,y:9000,w:900,h:600,cx:9000,theme:'harbor',name:'港',sub:''};
  r.env.RENDERER.drawGround(0,600,[near],'ground_dirt');
  const cache=r.canvases.at(-1),fills=cache.fills.length;
  r.env.RENDERER.drawGround(1,600,[near,far],'ground_dirt');
  assert.equal(cache.fills.length,fills,'new chunks outside the terrain cache are not relevant');
  r.env.RENDERER.drawGround(2,600,[{...near,theme:'sakura'},far],'ground_dirt');
  assert.ok(cache.fills.length>fills,'genuinely changed visible terrain still refreshes');
});

test('courtyard paving arriving late refreshes the cached terrain only once',()=>{
  const r=loadRenderer(900,600),chunks=[{x:0,y:0,w:900,h:600,theme:'water',name:'港',houses:[{x:210,y:175}]}];
  r.env.RENDERER.drawGround(0,600,chunks,'ground_dirt');const cached=r.canvases.at(-1),before=cached.fills.length;
  r.env.ART.ground={complete:true,naturalWidth:512};r.env.RENDERER.drawGround(1,600,chunks,'ground_dirt');
  assert.ok(cached.fills.length>before);const after=cached.fills.length;
  r.env.RENDERER.drawGround(2,600,chunks,'ground_dirt');assert.equal(cached.fills.length,after);
});

test('terrain uses the actual float32 transform for a one-to-one buffered blit',()=>{
  const r=loadRenderer(1080,720),scale=1.2000000476837158;
  r.main.ctx.getTransform=()=>({a:scale,d:scale});
  r.env.RENDERER.drawGround(0,600,[]);
  const blit=r.images.find(args=>args.length===5&&r.canvases.includes(args[0])&&args[0]!==r.main&&args[0].width>1000);
  assert.ok(blit);assert.ok(Math.abs(blit[3]*scale-blit[0].width)<1e-8);assert.ok(Math.abs(blit[4]*scale-blit[0].height)<1e-8);
  let boundsCalls=0;const bounds=r.env.VIEWPORT.bounds;r.env.VIEWPORT.bounds=()=>{boundsCalls++;return bounds();};
  r.env.RENDERER.updateEffects(0.016);assert.equal(boundsCalls,1);
});

test('stone roads do not paint pale curb stripes or a dark road cross',()=>{
  const src=fs.readFileSync('js/renderer.js','utf8');
  assert.equal(src.includes('#333d52'),false);
  assert.equal(src.includes('ROAD_W'),false);
  assert.equal(src.includes('rgba(8, 10, 18, 0.28)'),false);
});

test('water districts do not paint breathing stripes and terrain still refreshes on resize',()=>{
  const r=loadRenderer(844,390,2),waves=[],chunks=[{x:0,y:0,w:900,h:600,cx:0,theme:'water',name:'海邊',sub:''}];
  r.main.ctx.roundRect=(x,y,w,h)=>{if(h===28)waves.push(y);};
  r.env.RENDERER.drawGround(0,600,chunks);
  r.env.RENDERER.drawGround(3.1,600,chunks);
  assert.equal(waves.length,0);
  const src=fs.readFileSync('js/renderer.js','utf8');
  assert.equal(src.includes('rgba(100, 210, 255, 0.06)'),false);
  const cached=r.canvases.at(-1),fills=cached.fills.length;
  r.env.innerWidth=1280;r.env.innerHeight=720;r.env.RENDERER.resize();r.env.RENDERER.drawGround(2,600,chunks);
  assert.ok(cached.fills.length>fills);
});

test('resize refreshes DPR and backing resolution when moving between displays', () => {
  const r=loadRenderer(1920,1080);
  r.env.innerWidth=844; r.env.innerHeight=390; r.env.devicePixelRatio=2;
  r.env.RENDERER.resize();
  const density=r.env.RENDERER.getDpr();
  assert.deepEqual([r.main.width,r.main.height],[Math.round(844*density),Math.round(390*density)]);
  assert.ok(density>1 && density<2);
  assert.ok(r.main.width*r.main.height<=1280000+5000);
});

test('full upgraded oil capacity keeps the same lantern radius as full base capacity',()=>{
  const r=loadRenderer(900,600),radii=[];
  r.canvases[1].ctx.createRadialGradient=(...args)=>{radii.push(args[5]);return {addColorStop(){}};};
  r.env.RENDERER.renderLighting({x:450,y:300},[],100,0,600,100);
  r.env.RENDERER.renderLighting({x:450,y:300},[],160,0,600,160);
  assert.equal(radii[0],radii[1]);
});

test('oil injury warnings appear as stamped paper notices rather than plain floating text',()=>{
  const r=loadRenderer(900,600);
  let strokes=0,edges=0;
  r.main.ctx.stroke=()=>strokes++;
  r.main.ctx.lineTo=()=>edges++;
  r.env.RENDERER.spawnDamageNumber('受創・燈油 −10',100,100,'#cb6e60');
  r.env.RENDERER.drawDamageNumbers();
  assert.ok(r.texts.includes('受創・燈油 −10'));
  assert.ok(edges>=5,'paper notice has angular silhouette');
  assert.ok(strokes>=2,'ink edging and vermilion seal accents are painted');
});

test('monster hit flashes use a cached white silhouette without Canvas filter',()=>{
  const r=loadRenderer(900,600),sprite={naturalWidth:80,naturalHeight:100};r.env.ART.ghost=sprite;
  let filters=0;Object.defineProperty(r.main.ctx,'filter',{set(){filters++;}});
  const initial=r.canvases.length,e={type:'ghost',x:100,y:100,hp:1,flash:0.1};
  r.env.RENDERER.drawMonster(e,{x:200,y:100},0);const count=r.canvases.length;
  r.env.RENDERER.drawMonster(e,{x:200,y:100},0);
  assert.equal(filters,0);assert.equal(r.canvases.length,count);assert.equal(count,initial+1);
});

test('spirit gems render as inked faceted talismans and honor reduced motion',()=>{
  const r=loadRenderer(900,600), c=r.main.ctx, colors=[];
  let fill='';
  Object.defineProperty(c,'fillStyle',{configurable:true,get(){return fill;},set(v){fill=v;colors.push(v);}});
  assert.doesNotThrow(()=>r.env.RENDERER.drawSpiritGem({x:120,y:180,v:6},1));
  assert.ok(colors.includes('#81dce2'),'bright turquoise jade body is visible');
  assert.ok(colors.includes('#e9ffff'),'pale glass reflection is visible');
  assert.ok(colors.includes('rgba(255,255,242,.88)'),'small highlight attracts pickup');
  r.env.motionChange({matches:true});
  assert.doesNotThrow(()=>r.env.RENDERER.drawSpiritGem({x:120,y:180,v:2},1));
});

test('touch renderer paints 120 gems using four cached tiny raster tiles, not vector outlines',()=>{
  const r=loadRenderer(900,600,2,undefined,true);
  const before=r.canvases.length, imagesBefore=r.images.length;
  for(let i=0;i<120;i++){
    const g={x:110+i,y:150,v:i%2===0?3:2};
    r.env.RENDERER.drawGemShadow(g);
    r.env.RENDERER.drawSpiritGem(g,i*.05);
  }
  assert.equal(r.canvases.length,before+4,
    'one body/shadow raster pair per tier, with no per-gem canvas allocations');
  const draws=r.images.slice(imagesBefore);
  assert.equal(draws.length,240);
  assert.ok(draws.every(d=>r.canvases.includes(d[0])));
  assert.deepEqual(draws.slice(0,2).map(d=>[d[3],d[4],d[7],d[8]]), [[48,26,24,13],[76,68,38,34]]);
  assert.ok(draws.every(d=>d[3]===d[7]*2&&d[4]===d[8]*2),'retains original 2× texel scale');
});

test('night midtones stay readable and warm light stays on the lamps', () => {
  const r = loadRenderer(900, 600), light = r.canvases[1], styles = [];
  let fill = '';
  Object.defineProperty(light.ctx, 'fillStyle', { configurable: true, get() { return fill; }, set(v) { fill = v; styles.push(String(v)); } });
  let warm = 0;
  r.main.ctx.createRadialGradient = () => { warm++; return { addColorStop() {} }; };
  const canvases = r.canvases.length;
  r.env.RENDERER.renderLighting({ x: 450, y: 300 }, [{ x: 520, y: 340 }], 100, 0, 600);
  assert.equal(r.images.filter(args => args[0] === light).length, 1);
  assert.ok(styles.some(v => v.startsWith('rgba(28, 32, 58,')));
  assert.ok(!styles.some(v => v.startsWith('rgba(7, 10, 26,')));
  assert.ok(warm >= 2);
  assert.equal(r.canvases.length, canvases);
});

test('reduced motion drops drifting petals and fireflies', () => {
  const r = loadRenderer(900, 600);
  r.env.motionChange({matches:true});
  let marks = 0;
  r.main.ctx.arc = () => { marks++; };
  r.main.ctx.ellipse = () => { marks++; };
  r.env.RENDERER.drawAtmosphere(1, 17, 30);
  assert.equal(marks, 0);
});

test('house signs identify shops and never expose unrelated vocabulary or hint translations', () => {
  const r=loadRenderer(900,600);
  for (const [i, bType] of ['house_shop','house_tavern','house_shrine'].entries()) {
    r.env.RENDERER.drawHouse({x:450,y:300,bType,id:i * 7 + 1,color:'#4f7a5b',word:{jp:'ひみつ',zh:'不應顯示的答案'}},4);
  }
  assert.deepEqual(r.texts,['夜行商店','宵待酒屋','稻荷社']);
  assert.doesNotThrow(() => r.env.RENDERER.drawHouse({x:450,y:300,bType:'unknown'}));
});

test('phase-two houses keep separate visual widths and the original depth foot anchor', () => {
  const r=loadRenderer(900,600);
  for(const [bType,width] of [['house_shop',166],['house_tavern',175],['house_shrine',158]]) {
    const image={naturalWidth:320,naturalHeight:400};
    r.env.ART[bType]=image;
    r.env.RENDERER.drawHouse({x:450,y:300,bType});
    const draw=r.images.findLast(call=>call[0]===image);
    assert.ok(draw,bType);
    assert.equal(draw[3],width,bType);
    assert.equal(draw[2]+draw[4],348,bType);
  }
});

test('retired 1024px ground atlas is not regenerated on each scene draw', () => {
  const r=loadRenderer(900,600);
  const source=new Uint8ClampedArray(1024*1024*4);
  for(let y=0;y<1024;y++)for(let x=0;x<1024;x++){
    const i=(y*1024+x)*4;
    source[i]=x/4;source[i+1]=y/4;source[i+2]=(x*7+y*3)%256;source[i+3]=255;
  }
  let atlas;
  const originalCreate=r.env.document.createElement;
  r.env.document.createElement=()=>{
    const canvas=originalCreate();
    canvas.ctx.getImageData=()=>({data:source});
    canvas.ctx.createImageData=(w,h)=>({data:new Uint8ClampedArray(w*h*4)});
    canvas.ctx.putImageData=image=>{atlas=image.data;};
    canvas.ctx.createPattern=()=>({setTransform(){}});
    return canvas;
  };
  r.env.ART.ground_dirt={naturalWidth:1024,naturalHeight:1024,complete:true};
  r.env.RENDERER.drawGround(0,600,[],'ground_dirt');
  assert.equal(atlas,undefined,
    'modern stage-specific terrain uses the approved WebP kit instead of the obsolete 1024px crop atlas');
});

test('quiet ground removes dark rectangular courtyards and wide ink-road borders', () => {
  const r=loadRenderer(900,600);
  r.env.RENDERER.drawGround(0,600,[],'ground_dirt');
  const c=r.canvases.at(-1).ctx, rectangles=[], strokes=[];
  c.roundRect=(...args)=>rectangles.push(args);
  c.stroke=()=>strokes.push({color:c.strokeStyle,width:c.lineWidth});
  const chunks=[{x:0,y:0,w:900,h:600,theme:'market',name:'街',sub:'',houses:[{x:220,y:160}]}];
  r.env.RENDERER.drawGround(1,600,chunks,'ground_dirt');
  assert.deepEqual(rectangles,[],'ground should not draw courtyard rectangles');
  assert.ok(strokes.every(s=>!String(s.color).includes('18,16,19')),'no near-black road borders');
  assert.ok(strokes.every(s=>s.width<=72),'no oversized stroke outlines');
  // One faint road pass plus up to twelve tiny, scattered paving/moss marks.
  // These are not the formerly repeating wide dry-brush grid.
  assert.ok(strokes.length<=13,'no repeating dry-brush grid');
  assert.ok(strokes.slice(1).every(s=>s.width<=3),'details stay narrow and unobtrusive');
});
