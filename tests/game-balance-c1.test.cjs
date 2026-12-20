'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadGame, ROOT } = require('./helpers/game-runtime.cjs');

test('Thunder displays the actual impact on the damage frame at every rank', () => {
  for (const rank of [1, 4, 5]) {
    const game = loadGame();
    game.startRun();
    const enemy = game.addMob({ type: 'ghost', hp: 100 });
    enemy.x += 120;
    game.setWeaponRank('katana', 0);
    game.setWeaponRank('thunder', rank);
    game.armWeapons();
    game.weapons(.05);
    const strike = game.skillFxLog.find(row => row.id === 'thunder' && row.event === 'strike');
    assert.ok(enemy.hp < 100, `Lv${rank} deals damage immediately`);
    assert.equal(strike.params.delay, 0, `Lv${rank} shows impact immediately`);
    assert.ok(game.audioCalls.includes('thunder'));
  }
});

test('The needle catalog describes idle aim and the conditional second Boss shot', () => {
  const game = loadGame();
  assert.match(game.env.GAME_CATALOG.WI.needle.desc, /停步.*索敵/);
  assert.match(game.env.GAME_CATALOG.WEAPON_UPGRADES.needle[4], /最近.*Boss/);
});

test('The live Seal Nail spec reports its staged second wave timing', () => {
  const game = loadGame();
  game.startRun();
  const standalone = game.env.GAME_SEAL_NAIL.spec(5);
  assert.equal(standalone.secondDelay,.24);
  assert.equal(game.lateDraftForTest.spec('seal_nail',5).secondDelay,.42);
});

function reviewFixture(id, rank, candidate, review = true) {
  const marker = '  if (expansionLab && window.DEV_ACTIVE_SKILL_LAB) {';
  const source = fs.readFileSync(path.join(ROOT,'js/game.js'),'utf8');
  assert.ok(source.includes(marker));
  const game = loadGame({
    location:{hostname:'localhost',search:'?dev=1&skillLab=expansion' + (review ? '&review=c1' : '')},
    gameSource:source.replace(marker,`
      window.DEV_ACTIVE_SKILL_LAB = { mount(_api,actions) {window.c1Actions=actions;} };
      window.emptyFixtureEnemies = () => { enemies=[]; };
    `+marker)
  });
  game.env.c1Actions.start({scene:'solo',tilt:.6,seed:101,candidate,
    loadout:[{id,rank,mutations:[]}],stationary:false,diagnostics:false});
  game.env.emptyFixtureEnemies();
  return game;
}

test('Katana candidate has close protection and shares a per-cast guard hit ledger with the main wave', () => {
  const game = reviewFixture('katana',5,true);
  const close = game.addMob({type:'ghost'});
  const far = game.addMob({type:'boss'});
  close.x += 70;
  far.x += 210;
  game.armWeapons();
  for (let i=0;i<19;i++) {
    game.setElapsed(i/60);
    game.weapons(1/60);
  }
  assert.equal(close.hp,500-4.4*.65);
  assert.ok(close.knockQueue?.[0]?.remaining > 0);
  assert.ok(far.hp < 500);
});

test('Needle candidate emits eight radial projectiles and an optional ninth aimed follow-up', () => {
  for (const candidate of [false,true]) {
    const game = reviewFixture('needle',5,candidate);
    const boss = game.addMob({type:'boss'});
    boss.x += 120;
    game.armWeapons();
    for (let i=0;i<30;i++) {
      game.setElapsed(i/60);
      game.weapons(1/60);
    }
    assert.equal(game.skillFxLog.filter(row=>row.id==='needle'&&row.event==='fire').length,candidate?9:8);
  }
});

test('Seal Nail real staged consumer emits its second wave earlier only with the candidate', () => {
  for (const quickSecondWave of [false,true]) {
    const game = reviewFixture('seal_nail',5,quickSecondWave);
    const config = game.lateDraftForTest.spec('seal_nail',5);
    const mine = game.env.GAME_SEAL_NAIL.create({staged:true});
    const events = [];
    const tick = (from,to,enemies) => mine.tick({dt:.01,level:5,start:from,end:to,enemies,
      quickSecondWave,onEvent:kind=>events.push(kind)});
    const point = {x:0,y:0};
    tick(point,{x:4,y:0},[]);
    tick(point,point,[{...point,hp:100}]);
    for (let i=0;i<25;i++) tick(point,point,[]);
    assert.equal(events.includes('second'),quickSecondWave);
    assert.equal(config.secondDelay,quickSecondWave?.24:.42);
  }
});

test('Legacy DEV and level four discard the C1 candidate toggle', () => {
  for (const [rank,review] of [[4,true],[5,false]]) {
    const game = reviewFixture('needle',rank,true,review);
    assert.equal(game.env.c1Actions.snapshot().candidateSkill,null);
    assert.equal(game.env.c1Actions.snapshot().build.WL.katana,review?0:1);
  }
});

test('The C1 comparison freezes added damage sources from natural charm pickup', () => {
  for (const review of [false,true]) {
    const game = reviewFixture('needle',4,false,review);
    game.env.DEV_FORCE_CHARM = true;
    game.hurt(game.addMob({type:'ghost',hp:1}),10);
    game.update(1/60);
    assert.equal(game.env.c1Actions.snapshot().build.charms.length,review?0:1);
  }
});
