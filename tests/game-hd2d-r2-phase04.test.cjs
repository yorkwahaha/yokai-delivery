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
      if (oniDuel) oniDuel.oilDropSeed = seed;
      return boss;
    },
    enemy(type="ghost") {
      const e = {x:P.x, y:P.y, type, hp:1, max:1, oniSpectator:{}};
      enemies.push(e);
      return e;
    },
    bossKill(e) { strikeOniSpectators({},100,target=>target===e?{x:e.x-2,y:e.y}:null,0,true); },
    drops() { return oilDrops; },
    resetDrops() { oilDrops.length=0; },
    step(dt) { updateOniOilDrops(dt); },
    move(x) { P.x+=x; },
    status() { return {oil,maxOil,xp,gems:gems.length,lastText:texts.at(-1)?.v}; },
    howl() { shikigamiCue("howlWave"); },
    prepare() { prepareApprovedSkillArt("shikigami",5); }
  };
`;
const gameSource = source.slice(0, source.lastIndexOf('})();')) + probe + '})();';
const setup = (hostname='127.0.0.1', stage='night-town') => {
  const game = loadGame({gameSource, location:{hostname,search:''}});
  game.start(stage);
  game.clearSolids();
  return {game, p:game.env.r2Probe};
};

test('正式大妖鬼決戰依最後致死來源抽取燈油，仍保有既有靈玉', () => {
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
    const expected = attacker === 'player' ? .10 : .25;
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
  p.move(-55);p.step(1);
  assert.equal(p.status().oil,100);
  assert.equal(p.status().xp,0);
  assert.equal(p.drops().length,4);
  assert.equal(p.status().lastText,'續命燈油 ＋3');
  game.setOil(95);p.step(0);
  assert.equal(p.status().oil,100);
  assert.equal(p.status().lastText,'續命燈油 ＋5');
  p.step(22);
  assert.equal(p.drops().length,0);
  for (let i=0;i<90;i++) p.bossKill(p.enemy());
  game.leaveStage();
  assert.equal(p.drops().length,0);
});

test('續命燈油限定大妖鬼決戰，非普通敵不掉落', () => {
  const {game,p}=setup();
  for (let i=0;i<30;i++) game.hurt(p.enemy(),10,false,false,'','katana');
  assert.equal(p.drops().length,0);
  p.duel(97);
  for (let i=0;i<30;i++) p.bossKill(p.enemy('mis'));
  assert.equal(p.drops().length,0);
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
