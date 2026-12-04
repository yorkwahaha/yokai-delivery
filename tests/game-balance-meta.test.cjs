'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { loadGame, ROOT } = require('./helpers/game-runtime.cjs');
const { createProfile, createGauge, catalog } = require('../js/dev-meta.js');
const dev = require('../js/dev-mode.js');

test('Meta is loopback-only and uses normal rules in a separate save namespace', () => {
  const search = '?dev=1&stageLab=1&meta=1';
  const local = { hostname:'127.0.0.1', search };
  assert.ok(dev.isMetaTrial(local));
  assert.ok(dev.usesStandardRules(local));
  assert.notEqual(dev.sessionKey(local), dev.DEV_KEY);
  const remote = { hostname:'example.test', search };
  assert.equal(dev.isMetaTrial(remote), false);
  assert.equal(dev.sessionKey(remote), dev.OFFICIAL_KEY);
});

function fixture() {
  let raw, fail = false, queued = Promise.resolve();
  const open = () => createProfile({
    read: () => raw,
    write: value => { if (fail) throw Error('quota'); raw = value; },
    lock: action => {
      const next = queued.then(action);
      queued = next.catch(() => {});
      return next;
    }
  });
  return { open, fail: () => { fail = true; } };
}

test('Meta purchases charge once across tabs and equipment survives reopening', async () => {
  const { open } = fixture();
  const a = open(), b = open();
  const [ward, lamp] = Object.keys(catalog);
  assert.equal(await a.equip(ward), false);
  assert.deepEqual(await Promise.all([a.buy(ward), b.buy(ward)]), [true, false]);
  assert.equal(b.read().coins, 100 - catalog[ward].price);
  assert.equal(await b.buy(lamp), false);
  assert.equal(await a.earn(10), true);
  assert.equal(await b.buy(lamp), true);
  assert.equal(await a.equip(lamp), true);
  assert.equal(open().read().equipped, lamp);
  assert.equal(await a.equip(null), true);
  assert.equal(open().read().equipped, null);
});

test('failed save preserves balance and unlocks', async () => {
  const { open, fail } = fixture();
  const shop = open();
  fail();
  assert.equal(await shop.buy(Object.keys(catalog)[0]), false);
  assert.deepEqual(shop.read(), { coins: 100, owned: [], equipped: null, collectionClaimed:false, titleEquipped:false });
});

test('an older DEV profile keeps gold and owned items while repairing invalid equipment', () => {
  const raw = JSON.stringify({ coins:15, owned:['ward','ward','missing'], equipped:'lamp' });
  const shop = createProfile({ read:()=>raw });
  assert.deepEqual(shop.read(), {
    coins:15, owned:['ward'], equipped:null, collectionClaimed:false, titleEquipped:false
  });
});

test('catalog IDs, ownership and prices are enforced during purchase and equip', async () => {
  const shop = fixture().open();
  const [ward, lamp] = Object.keys(catalog);
  assert.equal(await shop.buy('__proto__'), false);
  assert.equal(await shop.equip('missing'), false);
  assert.equal(await shop.buy(ward), true);
  assert.equal(await shop.earn(10), true);
  assert.equal(await shop.buy(lamp), true);
  assert.equal(await shop.buy(ward), false);
  assert.equal(shop.read().coins, 110 - catalog[ward].price - catalog[lamp].price);
  assert.equal(await shop.earn(10), true);
  assert.equal(shop.read().coins, 120 - catalog[ward].price - catalog[lamp].price);
});

test('gauge requires manual cast, saturates, and only spends on a successful effect', () => {
  const meter = createGauge();
  const [id] = Object.keys(catalog);
  meter.reset(id);
  assert.equal(meter.cast(() => true), false);
  meter.earn(120);
  assert.equal(meter.amount, 100);
  assert.equal(meter.cast(() => false), false);
  assert.equal(meter.amount, 100);
  assert.equal(meter.cast(actual => actual === id), true);
  assert.equal(meter.amount, 0);
  assert.equal(meter.cast(() => true), false);
  meter.reset(null);
  meter.earn(100);
  assert.equal(meter.amount, 0);
});

test('the theme reward requires completion and grants gold and the title once', async () => {
  let saved, complete = false;
  const shop = createProfile({
    read: () => saved, write: value => { saved = value; }, lock: action => action(),
    collection: () => ({ complete })
  });
  assert.equal(await shop.chooseTitle(true), false);
  assert.equal(await shop.claimCollection(), false);
  complete = true;
  assert.equal(await shop.claimCollection(), true);
  assert.equal(await shop.claimCollection(), false);
  assert.equal(await shop.chooseTitle(true), true);
  assert.equal(shop.read().coins, 140);
  assert.equal(shop.read().titleEquipped, true);
});

test('game runtime consumes one gauge for real damage, with Boss resistance and state gates', () => {
  const read = file => fs.readFileSync(path.join(ROOT, 'js', file), 'utf8');
  const boot = read('dev-meta.js') + `
    window.metaEarned = 0;
    window.DEV_META.mount = () => ({profile:{
      read:()=>({equipped:"ward"}), earn:amount=>{window.metaEarned+=amount;}
    }});
  `;
  const probe = `
    window.metaProbe = {
      charge: () => metaGauge.earn(100),
      amount: () => metaGauge.amount,
      cast: castMeta,
      setState: value => { state = value; },
      readDelivery: value => { job = value ? {reading:true} : null; },
      readBoss: value => { bossQ = value ? {reading:true} : null; },
      finishDelivery: () => resolve(job.ans.indexOf(job.word)),
      enemy(type, props={}) {
        const e={type,x:P.x+35,y:P.y,hp:120,max:120,...props};
        enemies.push(e); return e;
      }
    };
  `;
  const gameSource = boot + read('game.js').replace('  initFusionBridge();', probe + '\n  initFusionBridge();');
  const g = loadGame({ gameSource });
  const p = g.env.metaProbe;
  g.startRun();
  p.charge();
  const mob = p.enemy('ghost'), boss = p.enemy('boss'), shield = p.enemy('ghost',{shield:true});
  for (const state of ['pause','levelup','won','lost','victory']) {
    p.setState(state);
    assert.equal(p.cast(), false, state);
  }
  p.setState('play');
  for (const toggle of [p.readDelivery,p.readBoss]) {
    toggle(true);
    assert.equal(p.cast(), false);
    toggle(false);
  }
  assert.equal(p.amount(), 100);
  assert.equal(p.cast(), true);
  assert.equal(mob.hp, 40);
  assert.equal(boss.hp, 80);
  assert.equal(shield.hp, 120);
  assert.equal(p.amount(), 0);
  assert.equal(p.cast(), false);
  p.charge();
  g.startRun();
  assert.equal(p.amount(), 0);
  assert.ok(g.prepareOrder());
  p.finishDelivery();
  assert.equal(p.amount(), 30);
  assert.equal(g.env.metaEarned, 10);
  const waveBoss = p.enemy('boss',{officialWaveBoss:true,bossIndex:0});
  g.hurt(waveBoss,120);
  assert.equal(p.amount(), 50);
});
