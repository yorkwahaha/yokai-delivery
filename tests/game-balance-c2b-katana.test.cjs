'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadGame, ROOT } = require('./helpers/game-runtime.cjs');

const marker = '  if (expansionLab && window.DEV_ACTIVE_SKILL_LAB) {';
const source = fs.readFileSync(path.join(ROOT, 'js/game.js'), 'utf8');
assert.ok(source.includes(marker));
const gameSource = source.replace(marker, `
  window.DEV_ACTIVE_SKILL_LAB = { mount(_api, actions) { window.katanaReviewActions = actions; } };
  window.katanaTest = {
    crit(near, wind) {
      expansionLabRound.katanaNearRandom = () => near;
      expansionLabRound.critRandom = () => wind;
    },
    bullet(dx, bossHazard) {
      const bullet = { x:P.x + dx, y:P.y, life:1, bossHazard };
      enemyBullets.push(bullet);
      return bullet;
    }
  };
` + marker);

function fixture(katanaMode, { search = '?dev=1&stageLab=1&skillLab=expansion&review=c2b',
  mutations = [], extra = [], stationary = true } = {}) {
  const game = loadGame({ location: { hostname: 'localhost', search }, gameSource });
  const actions = game.env.katanaReviewActions;
  actions?.start({ scene: 'empty', seed: 1201, tilt: .6, stationary, katanaMode,
    candidate: ['c1', 'ward'].includes(katanaMode), loadout: [
      { id: 'katana', rank: katanaMode === 'lv4' ? 4 : 5, mutations },
      ...extra.map(id => ({ id, rank: 5, mutations: [] }))
    ] });
  function mob(dx, dy = 0, fields = {}) {
    const enemy = game.addMob({ type: 'ghost', ...fields });
    enemy.x += dx;
    enemy.y += dy;
    return enemy;
  }
  function step(frame) {
    game.setElapsed(frame / 60);
    game.weapons(1 / 60);
  }
  return { game, actions, mob, step };
}

function closeTo(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} should equal ${expected}`);
}

test('C2-B selects all seven modes and confines the refined guard to its loopback review', () => {
  for (const mode of ['lv4', 'lv5', 'c1', 'ward', 'v2-82', 'v2-90', 'v2-100']) {
    const { actions } = fixture(mode);
    assert.equal(actions.snapshot().katanaMode, mode);
    assert.equal(actions.snapshot().build.WL.katana, mode === 'lv4' ? 4 : 5);
  }
  assert.equal(fixture('v2-82', { search:'?dev=1&skillLab=expansion&review=c1' }).actions.snapshot().katanaMode, undefined);
  const delivery = fixture('v2-82', { search:'?dev=1&deliveryTrial=1&skillLab=expansion&review=c2b' }).actions.snapshot();
  assert.equal(delivery.katanaMode, undefined);
  assert.equal(delivery.candidateSkill, null);
  assert.equal(fixture('v2-82', { search:'?skillLab=expansion&review=c2b' }).actions, undefined);
});

test('Refined guard strikes the Lv4 cone immediately, lets the distant blade through, and keeps guards and Bosses legal', () => {
  const { game, mob, step } = fixture('ward');
  const inside = mob(168, 40);
  const behind = mob(-80);
  const shielded = mob(70, 0, { shield:true });
  const boss = mob(125, 0, { type:'boss' });
  const far = mob(360);
  game.armWeapons();
  step(0);
  assert.ok(inside.hp < 500);
  const guardedHp = inside.hp;
  assert.ok(inside.knockQueue?.length);
  assert.equal(boss.knockQueue, undefined);
  assert.equal(far.hp, 500);
  assert.ok(game.skillFxLog.some(row => row.id === 'katana' && row.event === 'hit' && row.params.x === inside.x));
  for (let frame = 1; frame < 27; frame++) step(frame);
  assert.equal(inside.hp, guardedHp);
  assert.equal(behind.hp, 500);
  assert.equal(shielded.hp, 500);
  assert.ok(boss.hp < 500);
  assert.ok(far.hp < 500);
});

test('Refined guard can cast on a near-only cone edge and leaves a gap before another knock', () => {
  const { game, mob, step } = fixture('ward');
  const near = mob(74, 172, { type:'tank' });
  game.armWeapons();
  step(0);
  assert.equal(near.knockQueue?.[0]?.remaining, 18);
  near.knockQueue.length = 0;
  game.armWeapons();
  step(44);
  assert.equal(near.knockQueue.length, 0);
  game.armWeapons();
  step(88);
  assert.equal(near.knockQueue[0].remaining, 18);
});

test('C2-B four-skill trials keep V3.1 wolves independent of the Katana mode', () => {
  for (const mode of ['lv4', 'lv5', 'c1', 'ward']) {
    const { actions } = fixture(mode, { extra:['shikigami', 'hamaya', 'barrier'] });
    const snapshot = actions.snapshot();
    assert.equal(snapshot.wolfVersion, 3.1);
    assert.equal(snapshot.build.activeSkills.length, 4);
  }
});

test('Refined guard has its own target set while the primary wind keeps its six-target budget', () => {
  const { game, mob, step } = fixture('ward');
  const near = Array.from({length:12}, (_, i) => mob(104, i * 3));
  const far = Array.from({length:10}, (_, i) => mob(270, i * 3));
  game.armWeapons();
  for (let frame = 0; frame < 27; frame++) step(frame);
  assert.equal(near.filter(e => e.hp < 500).length, 12);
  assert.equal(far.filter(e => e.hp < 500).length, 6);
});

test('C2-B mutations keep the delayed reduced crosscut, bonus damage, and extended wind reach', () => {
  const { actions, game, mob, step } = fixture('ward', {
    mutations:['mut_crosscut', 'mut_iaicharge']
  });
  const near = mob(82);
  game.armWeapons();
  step(0);
  const wardHp = near.hp;
  assert.ok(Math.abs((500 - wardHp) - 4.4 * .82 * 1.24) < 1e-9);
  assert.ok(Math.abs(actions.snapshot().sword.cooldown - .8) < 1e-9);
  for (let frame = 1; frame < 9; frame++) step(frame);
  assert.equal(near.hp, wardHp);
  for (let frame = 9; frame <= 19; frame++) step(frame);
  assert.ok(Math.abs((wardHp - near.hp) - 2.18) < 1e-9);

  for (const mutations of [[], ['mut_armorbreak', 'mut_longblade']]) {
    const { game, mob, step } = fixture('ward', { mutations });
    const tank = mob(76, 0, {type:'tank'});
    const far = mob(810, 0, {type:'boss'});
    game.armWeapons();
    for (let frame = 0; frame < 35; frame++) step(frame);
    assert.ok(Math.abs((500 - tank.hp) - 4.4 * .82 * (mutations.length ? 1.3 : 1)) < 1e-9);
    assert.equal(far.hp < 500, !!mutations.length);
  }
});

test('V2 near damage uses each candidate scale, crit and damage bonuses, and can overlap the full-strength wind', () => {
  for (const scale of [82, 90, 100]) {
    const { game, actions, mob, step } = fixture(`v2-${scale}`);
    game.env.katanaTest.crit(.25, .99);
    game.lateDraftForTest.setLateBonuses({dmg:1, crit:.1});
    const near = mob(76);
    const rear = mob(-76);
    const shield = mob(86, 0, {shield:true});
    game.armWeapons();
    for (let frame = 0; frame < 27; frame++) step(frame);
    closeTo(500 - near.hp, 5.4 * scale / 100 * 1.8 + 5.4 * 1.15);
    assert.equal(rear.hp, 500);
    assert.equal(shield.hp, 500);
    assert.deepEqual({...actions.snapshot().sword.hits}, {near:1, wind:1, both:1, crosscut:0});
  }
});

test('V2 checks the near edge with the moving wind before applying its own 32-unit knockback', () => {
  const { game, actions, mob } = fixture('v2-82', {stationary:false});
  const target = mob(185);
  const startingX = target.x;
  game.env.katanaTest.crit(.99, .99);
  game.armWeapons();
  game.update(1 / 60);
  closeTo(500 - target.hp, 4.4 * .82);
  assert.equal(target.x, startingX);
  assert.equal(target.knockQueue, undefined);
  for (let frame=0; frame<3; frame++) game.update(1 / 60);
  closeTo(500 - target.hp, 4.4 * .82 + 5.06);
  assert.ok(target.x > startingX);
  for (let frame=0; frame<8; frame++) game.update(1 / 60);
  closeTo(target.x - startingX, 32);
  assert.equal(actions.snapshot().sword.hits.both, 1);

  const armor = fixture('v2-82');
  const tank = armor.mob(86, 0, {type:'tank'});
  armor.game.env.katanaTest.crit(.99,.99);
  armor.game.armWeapons();
  armor.step(0);
  assert.equal(tank.knockQueue[0].remaining, 18);
  tank.knockQueue.length = 0;
  armor.game.armWeapons();
  armor.step(44);
  assert.equal(tank.knockQueue.length, 0);
  armor.game.armWeapons();
  armor.step(64);
  assert.equal(tank.knockQueue[0].remaining, 18);
});

test('V2 wind keeps six contacts and ordinary bullet clearing without preallocating slots to the near slash', () => {
  const { game, actions, mob, step } = fixture('v2-90');
  const near = Array.from({length:9}, (_, i) => mob(80, i*4));
  const far = mob(280);
  const ordinaryBullet = game.env.katanaTest.bullet(300, false);
  const bossHazard = game.env.katanaTest.bullet(300, true);
  game.env.katanaTest.crit(.99, .99);
  game.armWeapons();
  for (let frame=0; frame<27; frame++) step(frame);
  closeTo(500-near[0].hp, 4.4*.9+5.06);
  closeTo(500-near[3].hp, 4.4*.9+5.06*.75);
  closeTo(500-near[8].hp, 4.4*.9);
  assert.equal(far.hp, 500);
  assert.equal(ordinaryBullet.life, 0);
  assert.equal(bossHazard.life, 1);
  assert.deepEqual({...actions.snapshot().sword.hits}, {near:9, wind:6, both:6, crosscut:0});
});

test('V2 can deal three distinct Boss hits with crosscut and armor break, with no Boss knockback', () => {
  const { game, actions, mob, step } = fixture('v2-82', {mutations:['mut_crosscut','mut_armorbreak']});
  game.env.katanaTest.crit(.99, .99);
  const boss = mob(90, 0, {type:'boss'});
  game.armWeapons();
  step(0);
  const firstTwo = (4.4*.82*.5+5.06)*1.2;
  closeTo(500-boss.hp, firstTwo);
  for (let frame=1; frame<9; frame++) step(frame);
  closeTo(500-boss.hp, firstTwo);
  for (let frame=9; frame<32; frame++) step(frame);
  closeTo(500-boss.hp, firstTwo+1.76*1.2);
  assert.equal(boss.knockQueue, undefined);
  assert.deepEqual({...actions.snapshot().sword.hits}, {near:1, wind:1, both:1, crosscut:1});
});

test('V2 applies reach passives to the near slash while Longblade extends only the wind', () => {
  for (const boosted of [false,true]) {
    const { game, actions, mob, step } = fixture('v2-82', {mutations:['mut_longblade','mut_iaicharge']});
    game.env.katanaTest.crit(.99, .99);
    if (boosted) game.lateDraftForTest.setLateBonuses({reach:.15});
    const edge = mob(218);
    const distant = mob(810, 0, {type:'boss'});
    game.armWeapons();
    step(0);
    closeTo(500-edge.hp, boosted ? 4.4*.82*1.24 : 0);
    closeTo(actions.snapshot().sword.cooldown, .8);
    for (let frame=1; frame<39; frame++) step(frame);
    closeTo(500-distant.hp, 5.06*1.24);
  }
});

test('Official Katana without DEV applies both independent hits, Boss reduction and crosscut', () => {
  const game = loadGame({ location:{hostname:'example.test',search:''}, gameSource });
  game.env.crypto = { getRandomValues: value => { value[0] = 1201; return value; } };
  game.startRun('night-town');
  game.setWeaponRank('katana', 5);
  game.setBuildMutations(['mut_crosscut']);
  game.setFacingAngle(0);
  const boss = game.addMob({type:'boss'});
  boss.x += 90;
  game.armWeapons();
  const step = frame => { game.setElapsed(frame/60); game.weapons(1/60); };
  step(0);
  const firstTwo = 4.4*.82*.5 + 5.06;
  closeTo(500-boss.hp, firstTwo);
  for (let frame=1; frame<32; frame++) step(frame);
  closeTo(500-boss.hp, firstTwo+1.76);
  assert.equal(boss.knockQueue, undefined);
  assert.equal(game.env.katanaReviewActions, undefined);
});

test('Official wind crit sequence survives extra near rolls and near-hit kills', () => {
  function windHits(addNear) {
    const game = loadGame({ location:{hostname:'example.test',search:''}, gameSource });
    game.env.crypto = { getRandomValues: value => { value[0] = 1201; return value; } };
    game.startRun('night-town');
    game.setWeaponRank('katana', 5);
    game.setFacingAngle(0);
    game.tune('crit').f();
    const far = game.addMob({type:'boss'});
    far.x += 360;
    const damage = [];
    for (let cast=0; cast<10; cast++) {
      if (addNear) {
        const e = game.addMob({type:'ghost',hp:1,max:1});
        e.x += 90;
      }
      game.armWeapons();
      const hp = far.hp;
      for (let frame=0; frame<30; frame++) {
        game.setElapsed(cast+frame/60);
        game.weapons(1/60);
      }
      damage.push(Math.round((hp-far.hp)*10000)/10000);
    }
    return damage;
  }
  const withoutNear = windHits(false);
  assert.equal(new Set(withoutNear).size,2,'expected both normal and critical wind hits');
  assert.deepEqual(windHits(true),withoutNear);
});
