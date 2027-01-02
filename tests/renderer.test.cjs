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
  {
    const house={x:200,y:300,bType:'house_shop'};
    r.env.RENDERER.drawHouse(house,292,200);
    r.env.RENDERER.drawHouse(house,292,400);
    r.env.RENDERER.drawHouse(house,365,200);
    assert.ok(drawn.at(-3)<.65);
    assert.deepEqual(drawn.slice(-2),[1,1]);
    assert.equal(c.globalAlpha,1);
  }
});
test('torii and sakura stay in the live actor pass at fixed tilt',()=>{
  const r=loadRenderer(900,600);
  const torii={complete:true,naturalWidth:400,naturalHeight:480};
  const sakura={complete:true,naturalWidth:250,naturalHeight:450};
  r.env.ART.prop_torii=torii;r.env.ART.prop_sakura=sakura;
  const tree={x:270,y:335};
  const chunk={x:0,y:0,w:900,h:600,name:'夜行町',sub:'商街',decor:{torii:true,sakuraTrees:[tree]}};
  const actor={torii:chunk,y:336};
  const renderAt=()=>{
    const prev=r.images.length;
    r.env.ART.ground_dirt={naturalWidth:512,naturalHeight:512,src:'ground'};
    const probe=require('./helpers/hd-floor.cjs').floorProbe(r.env);
    probe.draw('night-town',[chunk]);
    assert.ok(probe.rows.every(row=>row[4]===r.env.ART.ground_dirt));
    assert.equal(r.images.slice(prev).filter(call=>call[0]===torii||call[0]===sakura).length,0,
      'no static cached torii/tree at any angle');
    const before=r.images.length;
    r.env.RENDERER.drawDecorActor(actor);
    r.env.RENDERER.drawDecorActor({tree,y:tree.y});
    const calls=r.images.slice(before).filter(call=>call[0]===torii||call[0]===sakura);
    assert.deepEqual(calls.map(call=>call[0]),[torii,sakura],
      'both sprites have a live image pass in every view');
  };
  renderAt();
});

test('actor shadows are world-space floor marks, never warped with upright sprites',()=>{
  const r=loadRenderer(900,600),events=[],ellipses=[];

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

test('same-size resize keeps the transparent HUD backing intact',()=>{
  const r = loadRenderer(900,600,2);
  const before = r.env.RENDERER.performanceStats();
  r.env.RENDERER.resize();
  const after = r.env.RENDERER.performanceStats();
  assert.equal(after.mainResets,before.mainResets);
  assert.deepEqual(Object.keys(after.stores),['main']);
  assert.equal(after.stores.main.pixels,before.stores.main.pixels);
});

test('HD floor keeps one texture per tile, paints only new tiles and handles late art',()=>{
  const r=loadRenderer(900,600), env=r.env;
  const p=require('./helpers/hd-floor.cjs').floorProbe(env);
  const view={left:0,top:0,right:1024,bottom:512};
  env.WORLD={sakuraPathCenter:()=>256};
  env.SAKURA_ART={dirt:{naturalWidth:512,naturalHeight:512,src:'dirt'}};
  const draw=()=>p.draw('sakura-pass',[],view);
  draw();draw();
  assert.equal(p.terrain.size,2);
  assert.deepEqual(p.rows.map(row=>row[6].revision),[1,1,1,1]);
  view.left+=512;view.right+=512;draw();
  assert.equal(p.terrain.size,3);
  assert.equal(p.rows[1][4],p.rows[4][4]);
  assert.equal(p.rows[4][5].u,12/536);
  assert.equal(p.rows[4][5].uw,512/536);
  assert.equal(p.rows[4][4].width,536);
  assert.deepEqual(p.rows[4][4].transforms[0],[1,0,0,1,-500,12]);
  env.SAKURA_ART.stoneLeft={naturalWidth:512,naturalHeight:512,src:'stone'};
  draw();draw();
  assert.deepEqual(p.rows.slice(-4).map(row=>row[6].revision),[2,2,2,2]);
});
test('HD rejects an incomplete floor without publishing a blank tile and retries cleanly',()=>{
  const r=loadRenderer(900,600),p=require('./helpers/hd-floor.cjs').floorProbe(r.env);
  p.draw('night-town');
  assert.deepEqual(p.issues,['night-town floor loading']);
  assert.equal(p.rows.length,0);
  assert.throws(()=>p.sink.tile('a',0,0,512,'image',()=>{throw Error('incomplete');}),/incomplete/);
  assert.equal(p.rows.length,0);
  p.sink.tile('a',0,0,512,'image',()=>{});
  assert.equal(p.rows[0][6].revision,1);
});
test('HUD context restoration reinitializes smoothing without allocating scene canvases',()=>{
  const r=loadRenderer(900,600);
  r.main.events.contextlost();r.main.ctx.imageSmoothingQuality='low';r.main.events.contextrestored();
  assert.equal(r.main.ctx.imageSmoothingQuality,'medium');
  const stats=r.env.RENDERER.performanceStats();
  assert.equal(stats.mainLosses,1);assert.equal(stats.mainRestores,1);
  assert.deepEqual(Object.keys(stats.stores),['main']);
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
    const r=loadRenderer(width,height,dpr);
    const density=r.env.RENDERER.getDpr(), v=r.env.VIEWPORT.get();
    assert.ok(density<=Math.min(dpr,2));assert.ok(density>=0.45);
    assert.ok(r.main.width*r.main.height<=(Math.min(width,height)<600?1280000:2073600)+5000);
    assert.deepEqual([r.main.width,r.main.height],[Math.round(width*density),Math.round(height*density)]);
    assert.equal(r.main.ctx.imageSmoothingQuality,'medium');
    assert.equal(r.main.contextOptions.alpha,true);
    assert.deepEqual(Object.keys(r.env.RENDERER.performanceStats().stores),['main']);
    assert.equal(r.env.RENDERER.renderLighting,undefined);
    assert.equal(r.env.RENDERER.drawGround,undefined);
  }
});

test('large high-DPR windows do not multiply the scene into over six million pixels',()=>{
  const r=loadRenderer(1680,949,2);
  assert.ok(r.main.width*r.main.height<=2073600+5000);
  assert.ok(r.env.RENDERER.getDpr()<2);
});

test('no stale world backings or renderer selectors are allocated on resize',()=>{
  const r=loadRenderer(900,600);
  const count=r.canvases.length;
  r.env.innerWidth=1280;r.env.innerHeight=720;r.env.RENDERER.resize();
  assert.equal(r.canvases.length,count);
  assert.equal(r.env.RENDERER.performanceStats().stores.main.width,1280);
});
test('stone roads do not paint pale curb stripes or a dark road cross',()=>{
  const src=fs.readFileSync('js/renderer.js','utf8');
  assert.equal(src.includes('#333d52'),false);
  assert.equal(src.includes('ROAD_W'),false);
  assert.equal(src.includes('rgba(8, 10, 18, 0.28)'),false);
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

test('full oil is normalized before HD lighting, including upgraded lanterns',()=>{
  const game=fs.readFileSync('js/game.js','utf8');
  assert.match(game,/oil:clamp\(oil\/maxOil,0,1\)/);
  const world=fs.readFileSync('js/hd2d/world.mjs','utf8');
  assert.match(world,/courier.intensity = \(12500\+21000\*meta.oil\)\*\(1-meta.lampOut\)\*palette.lampGain/);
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

test('HD lamps keep palette warmth and leave the HUD transparent',()=>{
  const world=fs.readFileSync('js/hd2d/world.mjs','utf8');
  assert.match(world,/lamp.color.setHex\(point.warm===true \? palette.courier : palette.lamp\)/);
  assert.match(world,/lamp.intensity = point .*palette.lampGain/);
  assert.equal(loadRenderer(900,600).main.contextOptions.alpha,true);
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

test('approved floor tile uses the original image with no redundant atlas or scroll backing',()=>{
  const r=loadRenderer(900,600),p=require('./helpers/hd-floor.cjs').floorProbe(r.env);
  const img=r.env.ART.ground_dirt={naturalWidth:512,naturalHeight:512,src:'floor'};
  p.draw('night-town');p.draw('night-town');
  assert.equal(p.surfaces.length,0);
  assert.ok(p.rows.length>0&&p.rows.every(row=>row[4]===img));
});
test('quiet ground removes dark rectangular courtyards and wide ink-road borders', () => {
  const r=loadRenderer(900,600);
  r.env.ART.ground_dirt={naturalWidth:768,naturalHeight:768,src:'floor'};
  const p=require('./helpers/hd-floor.cjs').floorProbe(r.env);
  p.draw('night-town',[],{left:0,top:0,right:512,bottom:512});
  const c=r.canvases.at(-1).ctx, rectangles=[], strokes=[];
  c.roundRect=(...args)=>rectangles.push(args);
  c.stroke=()=>strokes.push({color:c.strokeStyle,width:c.lineWidth});
  const chunks=[{x:0,y:0,w:900,h:600,theme:'market',name:'街',sub:'',houses:[{x:220,y:160}]}];
  for(const tile of p.terrain.values()) tile.image=null;
  p.draw('night-town',chunks,{left:0,top:0,right:512,bottom:512});
  assert.deepEqual(rectangles,[],'ground should not draw courtyard rectangles');
  assert.ok(strokes.every(s=>!String(s.color).includes('18,16,19')),'no near-black road borders');
  assert.ok(strokes.every(s=>s.width<=72),'no oversized stroke outlines');
  // One faint road pass plus up to twelve tiny, scattered paving/moss marks.
  // These are not the formerly repeating wide dry-brush grid.
  assert.ok(strokes.length<=13,'no repeating dry-brush grid');
  assert.ok(strokes.slice(1).every(s=>s.width<=3),'details stay narrow and unobtrusive');
});
