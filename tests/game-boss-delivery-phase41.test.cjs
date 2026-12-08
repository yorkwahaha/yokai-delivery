'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./helpers/game-runtime.cjs');

function deliveryScene(stage, withBoss, { oil = 100, curse = 0 } = {}) {
  const g = loadGame({ stage, seed: 481 });
  g.start();
  g.stopSpawns();
  g.clearEnemies();
  assert.equal(g.prepareOrder(), true);
  g.atDestination();
  if (withBoss) { g.prepareBoss(); g.moveBoss(120); }
  g.update(0.05);
  assert.equal(g.snapshot().job.reading, true);
  g.setOil(oil);
  g.setInvulnerability(0);
  g.setCurseSeconds(curse);
  return g;
}

function frozenBullet(g) {
  const s = g.snapshot();
  s.enemyBullets.push({ x: s.x, y: s.y, vx: 0, vy: 0, life: 2 });
}

for (const stage of ['night-town', 'rain-port']) {
  test(`Phase41 ${stage}: delivery expiry with nearby Boss resumes combat but preserves the intro timer`, () => {
    const g = deliveryScene(stage, true);
    const before = g.snapshot();
    const boss = before.enemies.find(e => e.type === 'boss');
    before.job.barrierTimer = 0.025;
    frozenBullet(g);
    const elapsed = before.elapsed, oil = before.oil;
    g.update(0.05);
    const after = g.snapshot();
    assert.equal(after.job, null, 'expired parcel must be settled and removed once');
    assert.equal(after.failed, before.failed + 1);
    assert.equal(after.elapsed, elapsed + .05, 'Boss quiz never protects expiry handoff frame');
    assert.ok(after.oil < oil - 5, 'delivery expiry and hostile damage both apply');
    assert.equal(after.enemyBullets.length, 0, 'hostile bullet advances');
    assert.equal(boss.barrierTimer ?? 10, 10, 'handoff cannot spend Boss countdown');
    g.update(0.05);
    assert.equal(g.snapshot().elapsed, elapsed + .1, 'Boss remains readable during combat');
    assert.ok(boss.barrierTimer < 10 && boss.barrierTimer > 9.9);
  });

  test(`Phase41 ${stage}: low oil can be depleted on expiry even with a nearby Boss`, () => {
    const g = deliveryScene(stage, true, { oil: 10 });
    g.snapshot().job.barrierTimer = 0.025;
    frozenBullet(g);
    g.update(0.05);
    assert.equal(g.snapshot().state, 'lampout');
    assert.equal(g.snapshot().oil, 0);
  });

  test(`Phase41 ${stage}: expiry without Boss resumes combat immediately`, () => {
    const g = deliveryScene(stage, false);
    const before = g.snapshot();
    before.job.barrierTimer = 0.025;
    frozenBullet(g);
    g.update(0.05);
    const after = g.snapshot();
    assert.equal(after.job, null);
    assert.equal(after.elapsed, before.elapsed + 0.05);
    assert.ok(after.oil < before.oil - 5, 'unprotected player takes bullet damage');
    assert.equal(after.enemyBullets.length, 0);
  });

  test(`Phase41 ${stage}: leaving reading barrier near Boss resumes combat without spending intro timer`, () => {
    const g = deliveryScene(stage, true);
    const before = g.snapshot();
    const boss = before.enemies.find(e => e.type === 'boss');
    const elapsed = before.elapsed;
    g.placeAt(before.job.to.x + 450, before.job.to.y + 110);
    g.moveBoss(120);
    g.update(0.05);
    const after = g.snapshot();
    assert.equal(after.job.reading, false);
    assert.equal(after.job.readClosed, true);
    assert.equal(after.elapsed, elapsed + .05);
    assert.equal(boss.barrierTimer ?? 10, 10);
  });

  test(`Phase41 ${stage}: active curse continues after delivery expires`, () => {
    const g = deliveryScene(stage, true, { curse: 1 });
    const before = g.snapshot();
    before.job.barrierTimer = 0.025;
    frozenBullet(g);
    g.update(0.05);
    const after = g.snapshot();
    assert.equal(after.job, null);
    assert.equal(after.elapsed, before.elapsed + 0.05);
    assert.ok(after.oil < before.oil - 5);
    assert.equal(after.enemyBullets.length, 0);
    assert.ok(g.combatPhase().curse < 1);
  });
}
