'use strict';
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {createHash} = require('node:crypto');
const {test} = require('node:test');
const {loadGame, ROOT} = require('./helpers/game-runtime.cjs');
const path = require('node:path');
const read = name => readFileSync(path.join(ROOT, name), 'utf8');
const source = read('js/game.js');
const probe = `
  window.r2Probe = {
    duel(seed) {
      const boss = {x:P.x+130, y:P.y, type:"boss", stageId:STAGE.id, bossIndex:3, max:9999, hp:9999,
        final:true, officialWaveBoss:true, quizzed:true, trialBoss:{id:"night-town-oni"}};
      enemies = [boss];
      beginOniDuel(boss);
      oilDropSeed = seed;
      return boss;
    },
    enemy(type="ghost") {
      const e = {x:P.x, y:P.y, type, hp:1, max:1, oniSpectator:{}};
      enemies.push(e);
      return e;
    },
    bossKill(e) { strikeOniSpectators({},100,target=>target===e?{x:e.x-2,y:e.y}:null,0,true); },
    drops() { return oilDrops; },
    tidePreload() { return {loop:harborWaveLoop?.src,still:harborTsunamiArt?.src}; },
    tideArtReady() {
      harborWaveLoop.naturalWidth=1536;harborWaveLoop.naturalHeight=2048;
      harborTsunamiArt.naturalWidth=768;harborTsunamiArt.naturalHeight=512;
    },
    tideArt(h) { return usesHarborTideArt(h); },
    paintTide(h,owner) { drawBossHazard(h,owner); },
    nativeWave(h,picture,sink) { return publishHarborWave(sink,h,picture); },
    wavePicture(h) { return harborWavePicture(h); },
    harborDuel() { return oniDuel && {harbor:oniDuel.harbor,armor:oniDuel.armor,move:oniDuel.boss.harborMove,motion:oniDuel.boss.harborMotion}; },
    resetDrops() { oilDrops.length=0; },
    seedOil(seed) { oilDropSeed = seed; },
    finisherReady() { finisherImage={complete:true,naturalWidth:1670,naturalHeight:942}; },
    finisherRoute(stage) { return finisherArtPath(stage); },
    loadFinisherRoute(stage) { loadFinisher(stage); return finisherImagePath; },
    startFinisher() { return beginFinisher(); },
    finisherStatus() { return {remaining:finisherRemaining, victoryT:victorySeq?.t??null, pending:finisherDeathCuePending}; },
    finisherKill(all=true) { if(all)jumpToBossWave(BOSS_TIMES.length-1);const boss=this.duel(97);boss.hp=1;hurt(boss,100,false,false,'','katana');return boss; },
    step(dt) { updateOniOilDrops(dt); },
    move(x) { P.x+=x; },
    hitPlayer(amount) { hurtPlayer(amount); return lanternHitStrength; },
    lantern() {return {duration:lanternHitDuration,remaining:lanternHitT};},
    sealed(oni) {
      const e={x:P.x+150,y:P.y-44/tiltK(),type:"boss",stageId:STAGE.id,bossIndex:oni?3:0,final:oni,officialWaveBoss:true,word:ALL[0],shield:true, hp:9999,max:9999,speed:70,attackCd:1.2,flash:0,wob:0,...(oni?{trialBoss:{id:"night-town-oni"}}:{})};
      enemies=[e];bossQ=mkQ(e);job=null;orders=[];for(const k of Object.keys(WL)) WL[k]=0;return e;
    },
    gap(e) {return Math.hypot(P.x-e.x,P.y-e.y-44/tiltK());},
    knock() { return P.knockQueue?.[0] || null; },
    contact(type) { enemies=[{x:P.x+10,y:P.y,type,stageId:STAGE.id,hp:999,max:999,speed:0,shield:false,attackCd:99,flash:0,wob:0}]; },
    shot() { enemies=[]; enemyBullets.push({x:P.x,y:P.y,vx:10,vy:0,life:2,nightTownBossShot:true}); },
    status() { return {oil,maxOil,xp,gems:gems.length,lastText:texts.at(-1)?.v}; },
    howl() { shikigamiCue("howlWave"); },
    prepare() { prepareApprovedSkillArt("shikigami",5); }
  };
`;
const gameSource = source.slice(0, source.lastIndexOf('})();')) + probe + '})();';
const setup = (hostname='127.0.0.1', stage='night-town', search='') => {
  const game = loadGame({gameSource, location:{hostname,search}});
  game.start(stage);
  game.clearSolids();
  return {game, p:game.env.r2Probe};
};

test('正式大妖鬼決戰觀戰普通敵依觀戰率抽取燈油，仍保有既有靈玉', () => {
  for (const attacker of ['player','boss']) {
    const {game,p} = setup();
    p.duel(8155);
    let drops = 0;
    for (let i=0;i<4000;i++) {
      const enemy = p.enemy();
      if (attacker === 'player') game.hurt(enemy,10,false,false,'','shikigami');
      else p.bossKill(enemy);
      const count = p.drops().length;
      game.hurt(enemy,10,false,false,'','katana');
      p.bossKill(enemy);
      assert.equal(p.drops().length,count);
      drops+=count;
      p.resetDrops();
    }
    const expected = .08;
    assert.ok(Math.abs(drops/4000-expected)<.018,`${attacker}: ${drops}/4000`);
    assert.ok(p.status().gems>0);
  }
});

test('燈油上限、滿血保留、距離、實得量、到期與離關', () => {
  const {game,p}=setup();
  p.duel(97);
  for (let i=0;i<90;i++) p.bossKill(p.enemy());
  assert.equal(p.drops().length,5);
  p.step(1);
  assert.equal(p.drops().length,5);
  game.setOil(97);p.move(55);p.step(1);
  assert.equal(p.status().oil,97);
  assert.equal(game.audioCalls.filter(k=>k==='oilRecover').length,0);
  p.move(-55);p.step(1);
  assert.equal(p.status().oil,100);
  assert.equal(p.status().xp,0);
  assert.equal(p.drops().length,4);
  assert.equal(p.status().lastText,'續命燈油 ＋3');
  game.setOil(95);p.step(0);
  assert.equal(p.status().oil,100);
  assert.equal(p.status().lastText,'續命燈油 ＋5');
  assert.equal(game.audioCalls.filter(k=>k==='oilRecover').length,2);
  p.step(22);
  assert.equal(p.drops().length,0);
  for (let i=0;i<90;i++) p.bossKill(p.enemy());
  game.leaveStage();
  assert.equal(p.drops().length,0);
});

test('受傷燈籠以實際傷害比例、首關 Boss 接觸及妖火彈擊退', () => {
  const {game,p}=setup();
  game.setOil(100); game.setInvulnerability(0);
  const a=p.hitPlayer(4);
  game.setInvulnerability(0);
  const b=p.hitPlayer(10);
  assert.ok(a>0 && Math.abs(b/a-2.5)<1e-9);
  game.clearOrders(); game.stopSpawns(); game.setInvulnerability(0);
  p.contact('boss'); game.update(.05);
  assert.ok(p.knock()?.remaining>=90);
  const fresh=setup(); fresh.game.clearOrders();fresh.game.stopSpawns();fresh.game.setInvulnerability(0);
  fresh.p.contact('ghost');fresh.game.update(.05);assert.equal(fresh.p.knock(),null);
  const projectile=setup();projectile.game.clearOrders();projectile.game.stopSpawns();projectile.game.setInvulnerability(0);
  projectile.p.shot();projectile.game.update(.05);assert.ok(projectile.p.knock()?.remaining>=90);
});

test("封印中大小王保持距離、普攻命中且不發特殊招式，燈籠重傷恢復較慢",()=>{
  for(const oni of [false,true]) {
    const {game,p}=setup();game.clearOrders();game.stopSpawns();game.setOil(100);game.setInvulnerability(0);
    const boss=p.sealed(oni);let attacked=false,minGap=Infinity;
    for(let i=0;i<90;i++){game.update(.05);assert.ok(!boss.hazard||boss.hazard.kind==="oniBasic");assert.equal(boss.oniPillar,undefined);minGap=Math.min(minGap,p.gap(boss));if(boss.sealedBasicT>0||boss.hazard?.kind==="oniBasic")attacked=true;}
    assert.ok(attacked,"sealed basic windup "+oni);assert.ok(minGap>=40,"stand-off "+oni+" "+minGap);assert.ok(p.status().oil<95,"real hit "+oni+" "+p.status().oil);
  }
  const {game,p}=setup();game.setInvulnerability(0);p.hitPlayer(4);const low=p.lantern();game.setInvulnerability(0);p.hitPlayer(20);const high=p.lantern();assert.ok(high.duration>=1.75&&high.duration>low.duration);
});

test('共通補油：決戰外普通敵低率掉落，誤配妖與特殊單位不掉落', () => {
  const {game,p}=setup();
  p.seedOil(12345);
  let drops = 0;
  for (let i=0;i<4000;i++) {
    game.hurt(p.enemy(),10,false,false,'','katana');
    drops += p.drops().length;
    p.resetDrops();
  }
  assert.ok(Math.abs(drops/4000-.015)<.01,`field rate ${drops}/4000`);
  p.duel(97);
  for (let i=0;i<30;i++) p.bossKill(p.enemy('mis'));
  assert.equal(p.drops().length,0, 'mis never drops');
  for (const type of ['boss','mis']) {
    p.seedOil(0);
    for (let i=0;i<50;i++) {
      const e = p.enemy(type); e.word = {jp:'test',zh:'test'}; e.w = e.word;
      game.hurt(e,10,false,false,'','katana');
    }
    assert.equal(p.drops().length,0, `${type} never drops`);
  }
  for (const flag of ['clone','isClone','summon','isSummon']) {
    p.seedOil(0);
    for (let i=0;i<50;i++) {
      const e = p.enemy(); e[flag] = true;
      game.hurt(e,10,false,false,'','katana');
    }
    assert.equal(p.drops().length,0, `${flag} never drops`);
    p.resetDrops();
  }
  // shiome is an ordinary shooter type outside the harbor duel too.
  let shiomeDrops = 0;
  for (let seed = 0; seed < 20000 && !shiomeDrops; seed++) {
    p.seedOil(seed);
    game.hurt(p.enemy('shiome'),10,false,false,'','katana');
    shiomeDrops += p.drops().length;
    p.resetDrops();
  }
  assert.ok(shiomeDrops > 0, 'shiome can drop');
  // Restart clears loose cans; full oil leaves a can untouched.
  p.seedOil(97);
  for (let seed = 0; seed < 20000 && !p.drops().length; seed++) {
    p.seedOil(seed);
    game.hurt(p.enemy(),10,false,false,'','katana');
  }
  assert.ok(p.drops().length > 0, 'forced drop exists');
  game.setOil(100);
  p.step(1);
  assert.equal(p.status().oil, 100, 'full oil does not consume');
  assert.ok(p.drops().length > 0, 'full oil keeps the can');
  game.start('night-town');
  assert.equal(p.drops().length, 0, 'restart clears cans');
});

test('正式 hurt 入口的原傷 100 在完整柱、倒地與起身各扣 20、65、50', () => {
  const {game,p}=setup(), boss=p.duel(97);
  for(const [broken,t,expected] of [[false,0,20],[true,0,65],[true,7,50]]) {
    boss.oniPillar={broken,hits:broken?3:0};
    boss.hazard=broken?{kind:"oniDown",t,duration:7,damageMultiplier:1.3}:null;
    const hp=boss.hp;
    game.hurt(boss,100,false,false,'','katana');
    assert.equal(hp-boss.hp,expected);
  }
});

test('石柱完整與已破都能正常擊殺大妖鬼，收尾清空續命燈油', () => {
  for (const broken of [false,true]) {
    const {game,p}=setup();
    const boss=p.duel(97);
    assert.ok(boss);
    boss.oniPillar={broken,hits:broken?3:0};
    for (let i=0;i<90;i++) p.bossKill(p.enemy());
    assert.equal(p.drops().length,5);
    boss.hp=10;
    game.hurt(boss,100,false,false,'','katana');
    assert.ok(boss.hp<=0);
    assert.equal(p.drops().length,0);
  }
});

test('Stage 2 finisher is public, stage switching never reuses Stage 1, and absent art falls back',()=>{
  const formal=setup('game.example.com','rain-port','?dev=1&finisherStage=rain-port');
  assert.equal(formal.p.finisherRoute('rain-port'),'assets/img/stages/rain-port/scenery/terrain/rain-port__finisher.webp');
  const local=setup('127.0.0.1','rain-port','?dev=1&finisherStage=rain-port');
  assert.equal(local.p.finisherRoute('rain-port'),'assets/img/stages/rain-port/scenery/terrain/rain-port__finisher.webp');
  assert.equal(local.p.loadFinisherRoute('night-town'),'assets/img/stages/night-town/scenery/terrain/night-town__finisher.webp');
  local.p.finisherReady();
  assert.equal(local.p.loadFinisherRoute('rain-port'),'assets/img/stages/rain-port/scenery/terrain/rain-port__finisher.webp');
  assert.equal(local.p.startFinisher(),false);
  local.p.finisherReady();
  assert.equal(local.p.startFinisher(),true);
  assert.equal(local.p.finisherStatus().remaining,2);
  assert.equal(local.p.loadFinisherRoute('sakura-pass'),null);
  assert.equal(local.p.startFinisher(),false);
});
test('rain-port waves 1-4 preload and render the same animated tide without changing hit geometry',()=>{
  const {game,p}=setup('classroom.example','rain-port');
  const urls=p.tidePreload();
  assert.equal(urls.loop,'assets/img/stages/rain-port/bosses/ikari-umibozu/vfx/ikari-umibozu__tsunami-loop.webp');
  assert.equal(urls.still,'assets/img/stages/rain-port/bosses/ikari-umibozu/vfx/ikari-umibozu__four-way-tsunami.webp');
  const h={kind:'tide',phase:'active',x:900,y:600,angle:0,safeOffset:100,safeWidth:130,progress:0,t:.125,duration:1,hit:false};
  assert.equal(p.tideArt(h),false,'failed/unready images retain the old safety fallback');
  p.tideArtReady();
  game.env.HARBOR_TSUNAMI=require('../js/boss-harbor-tsunami.js');
  let draws=[];
  game.ctx.drawImage=(img,...args)=>draws.push({src:img.src,args});
  game.ctx.globalAlpha=1;
  for(let i=0;i<4;i++){
    const owner={type:'boss',stageId:'rain-port',bossIndex:i,final:i===3,hp:100};
    if(i===3)p.duel(97);
    draws=[];const before=JSON.stringify(h);p.paintTide(h,owner);
    assert.equal(JSON.stringify(h),before);
    assert.equal(p.tideArt(h),true);
    assert.equal(draws.length,5,'five disjoint feather bands');
    assert.ok(draws.every(d=>d.src===urls.loop&&d.args[0]===768&&d.args[1]===0));
    const recovery={...h,phase:'recovery',progress:280,t:.4,duration:.82};
    draws=[];p.paintTide(recovery,owner);
    assert.ok(draws.length>0&&draws.every(d=>d.src===urls.loop));
    assert.equal(draws[0].args[4],280+60+140-780);
    draws=[];p.paintTide({...recovery,t:.8},owner);
    assert.equal(draws.length,0,'fade completes before hazard ends');
    assert.equal(p.tideArt({...h,phase:'telegraph'}),false,'original warning path');
  }
  game.start('night-town');
  assert.equal(p.tideArt(h),false,'other stages do not inherit the rain-port renderer');
});
test('V0.7.1 native atlas wave uses bounded crops and unchanged hazard state',()=>{
 const {game,p}=setup('classroom.example','rain-port');
 p.tideArtReady();
 const wave=game.env.HARBOR_TSUNAMI=require('../js/boss-harbor-tsunami.js');
 const rows=[];const c={translate(){},rotate(){},globalAlpha:1,drawImage(img,...args){rows.push({img,args,alpha:this.globalAlpha});}};
 const sink={Pass:{warning:2},drawImages(kind,pass,depth,draw){assert.equal(kind,'port-wave');assert.equal(pass,2);draw(c);}};
 const tide={kind:'tide',phase:'active',x:900,y:600,angle:.4,safeOffset:100,safeWidth:130,progress:0,t:.125,duration:1};
 for(const direction of wave.DIRECTIONS){
  const h=wave.create(direction,{x0:0,x1:1400,y0:0,y1:900},[{x0:600,x1:700,y0:300,y1:400}]);
  h.phase='active';h.t=.125;h.front=h.to-200;
  const before=JSON.stringify(h);rows.length=0;
  assert.ok(p.nativeWave(h,p.wavePicture(h),sink));
  assert.ok(rows.length>0&&rows.length<=256);assert.equal(JSON.stringify(h),before);
  for(const row of rows){const [sx,sy,sw,sh]=row.args;assert.ok(sx>=768-1e-7&&sx+sw<=1536+1e-7&&sy>=-1e-7&&sy+sh<=512+1e-7&&sw>0&&sh>0);}
 }
 rows.length=0;assert.ok(p.nativeWave(tide,undefined,sink));assert.ok(rows.length>1);
 for(const row of rows){const [, , , , ,y,,height]=row.args;assert.ok(y+height<=35+1e-7||y>=165-1e-7);}
 rows.length=0;assert.ok(p.nativeWave({...tide,phase:'recovery',t:.8},undefined,sink));assert.equal(rows.length,0);
});
test('public rain-port final kill triggers the selected two-second cut-in',()=>{
  const {game,p}=setup('classroom.example','rain-port');game.stepFrame(16.7);p.finisherReady();p.finisherKill();
  assert.equal(game.snapshot().state,'victory');assert.equal(p.finisherStatus().remaining,2);
  assert.equal(game.audioCalls.filter(k=>k==='finisherCue').length,1);
});
test('public rain-port final activates approved duel and ignores forced-move query',()=>{
  const {p}=setup('classroom.example','rain-port','?harborMove=pillars');
  p.duel(97);assert.deepEqual(JSON.parse(JSON.stringify(p.harborDuel())),{harbor:true,armor:50,move:'',motion:true});
});
test('尾王 Cut-in 先凍結原勝利時計、兩秒後才播放死亡音並續接；缺圖不阻塞', () => {
  const {game,p}=setup();game.stepFrame(16.7);p.finisherReady();p.finisherKill();
  assert.equal(game.snapshot().state,'victory');
  assert.equal(p.finisherStatus().remaining,2);
  assert.equal(game.audioCalls.filter(k=>k==='finisherCue').length,1);
  assert.equal(game.audioCalls.filter(k=>k==='finalBossDeath').length,0);
  for(let i=0;i<19;i++)game.stepFrame(100);
  assert.ok(p.finisherStatus().remaining>0);assert.equal(p.finisherStatus().victoryT,0);
  game.stepFrame(100);
  assert.equal(p.finisherStatus().remaining,0);assert.equal(game.audioCalls.filter(k=>k==='finalBossDeath').length,1);
  game.stepFrame(50);assert.ok(p.finisherStatus().victoryT>0);
  const missing=setup();missing.p.finisherKill();assert.equal(missing.p.finisherStatus().remaining,0);assert.ok(missing.game.audioCalls.includes('finalBossDeath'));
});

test('正式 Canvas 把圖片及文字畫在各自地墊，繪序先於角色', () => {
  const floor=source.indexOf('if(job && deliveryPadsReady() && dist(P,job.to)<330) {');
  const actors=source.indexOf('const actors = renderActors;',floor);
  assert.ok(floor>0 && actors>floor);
  const answer=source.slice(floor,source.indexOf('// 6. 手繪封印靈玉',floor));
  assert.match(answer,/ansPos\(job\.to\)\.slice\(0,deliveryPadCount\(\)\)/);
  assert.match(answer,/drawPicture\(ctx, picture, p\.x, p\.y - 10, 70\)/);
  assert.match(answer,/UI\.fitText\(ctx, text, p\.x, y/);
});

test('狼嚎 canonical 原檔與正式、區網、本機共同播放路徑', () => {
  const clip = 'assets/audio/sfx/skills/shikigami/shikigami__howl__lv05.mp3';
  assert.equal(createHash('sha256').update(readFileSync(path.join(ROOT,clip))).digest('hex'),
    'f158b5a046f935b005eb45f20cd3866e9c19847dce88e55ef9593b2ce1e29405');
  const privateCue=read('tools/serve-tilt.cjs').split('\n').find(line=>line.includes('const privateCue='));
  assert.doesNotMatch(privateCue,/shikigami/);
  assert.match(privateCue,/hamaya/);
  for (const host of ['127.0.0.1','192.168.50.107','school.example']) {
    const {game,p}=setup(host);
    const events = [];
    game.env.AUDIO = {preloadOptionalCue: path=>events.push(path),playOptionalCue:(name,path)=>events.push([name,path])};
    p.prepare();p.howl();
    assert.deepEqual(events,[clip,['shikigami_howlWave',clip]]);
  }
});
