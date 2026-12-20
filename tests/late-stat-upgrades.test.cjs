'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const {loadGame, readAtRevision} = require('./helpers/game-runtime.cjs');

function scene(options = {}) {
  const game = loadGame({seed: 170, location: {hostname:'yorkwahaha.github.io',search:''}, ...options});
  game.start();
  game.stopSpawns();
  game.clearOrders();
  return game;
}
test('a failed permanent coin choice keeps its level, hand and retry entitlement', () => {
  const game = scene();
  game.forcePostCapForTest();
  let card;
  for (let seed=1; seed<=64 && !card; seed++) {
    game.setState('play');
    game.lateDraftForTest.seedDraw(seed);
    game.offerUp();
    card = game.currentChoices().find(c => c.choiceId === 'coins:postcap');
  }
  assert.ok(card);
  game.unlockUpgradeInput();
  const level = game.currentLevel();
  const storage = game.env.localStorage;
  const write = storage.setItem;
  storage.setItem = () => { throw new Error('QuotaExceededError'); };
  const choose = () => game.lateDraftForTest.choose(card.choiceId, card.revision);
  assert.equal(choose().ok, false);
  assert.equal(game.currentLevel(), level);
  assert.equal(game.store().coinBalance(), 0);
  assert.equal(card.ok(), true);
  storage.setItem = write;
  assert.equal(choose().ok, true);
  assert.equal(game.currentLevel(), level+1);
  assert.equal(game.store().coinBalance(), 100);
  assert.equal(choose().ok, false);
});

function assertHand(cards) {
  assert.equal(cards.length,3);
  assert.equal(new Set(Array.from(cards,c=>c.choiceId)).size,3);
  assert.ok(cards.every(c=>c.ok()),'all cards are actionable');
  return cards;
}
function accept(g, id) {
  for (let seed=1;seed<=64;seed++) {
    g.setState('play');
    g.lateDraftForTest.seedDraw(Math.imul(seed,2654435761));
    g.offerUp();
    const card=assertHand(g.currentChoices()).find(c=>c.choiceId===id);
    if (!card) continue;
    g.unlockUpgradeInput();
    assert.ok(g.lateDraftForTest.choose(card.choiceId,card.revision).ok);
    return card;
  }
  assert.fail('never offered '+id);
}

for (const count of [0,1,2,3]) test(`shortage keeps all ${count} ordinary cards and fills to three`, () => {
  const g=scene();
  g.forcePostCapForTest();
  g.lateDraftForTest.passiveTiersLeft(['dmg','spd','mag'].slice(0,count));
  let hand=assertHand(g.eligibleChoices());
  assert.equal(hand.filter(c=>c.type==='passive').length,count);
  assert.ok(hand.every(c=>c.id!=='late_oil_heal'));
  g.setBuildMutations([]);
  hand=assertHand(g.eligibleChoices());
  assert.ok(hand.every(c=>c.type==='passive'||c.type==='mutation'), 'remaining mutations precede stat cards');
});

test('already capped positive pickups and cooldowns cannot appear as no-op cards', () => {
  const g=scene();
  g.forcePostCapForTest();
  g.lateDraftForTest.passiveTiersLeft(['oil_heal']);
  assert.ok(!g.eligibleChoices().some(c=>c.choiceId==='passive:oil_heal'));
  g.setOil(20);
  assert.ok(g.eligibleChoices().some(c=>c.choiceId==='passive:oil_heal'));
});

test('runtime processes a queue through Lv1000 with cooldown, stale selection and run boundaries', () => {
  const g=scene();
  const probe=g.lateDraftForTest;
  g.forcePostCapForTest();
  const save=JSON.stringify(g.store().data);
  g.setXp(probe.xpFor(999));
  g.update(1/60);
  const first=assertHand(g.currentChoices())[0];
  assert.equal(probe.choose(first.choiceId,first.revision).reason,'cooldown_active');
  for (let i=0;i<2;i++) {
    const discarded=assertHand(g.currentChoices())[0];
    g.waitLevelUpCooldown();
    g.rerollUpgradeForTest();
    assert.equal(probe.rerolls(),1-i);
    assert.equal(probe.choose(discarded.choiceId,discarded.revision).reason,'cooldown_active');
    g.waitLevelUpCooldown();
    assert.equal(probe.choose(discarded.choiceId,discarded.revision).reason,'stale_revision');
  }
  for (let level=1;level<1000;level++) {
    assert.equal(g.currentLevel(),level);
    const cards=assertHand(g.currentChoices());
    const card=cards.find(c=>c.id==='late_dmg')||cards.find(c=>c.type==='late');
    assert.ok(card);
    g.waitLevelUpCooldown();
    assert.ok(probe.choose(card.choiceId,card.revision).ok);
    assert.equal(probe.choose(card.choiceId,card.revision).reason,'not_in_levelup');
    g.update(1/60);
    assert.ok([probe.stats().damage,probe.stats().maxOil,probe.stats().speed,probe.stats().magnet].every(Number.isFinite));
  }
  assert.equal(g.currentLevel(),1000);
  assert.equal(g.currentXp(),0);
  assert.equal(JSON.stringify(g.store().data),save);
  probe.quit();
  g.start();
  assert.ok(Object.values(probe.stats().bonus).every(n=>n===0));
  assert.equal(probe.stats().maxOil,100);
});

test('late stat deltas taper, remain finite and respect individual headroom', () => {
  const {lateGain}=scene().env.GAME_UPGRADE_CHOICES;
  for(const id of ['dmg','rate','crit','spd','reach','mag','oil_max']) {
    assert.ok(lateGain(id,0,0)>lateGain(id,100,0),id);
    assert.ok(Number.isFinite(lateGain(id,Number.MAX_SAFE_INTEGER,0)),id);
    assert.equal(lateGain(id,0,Infinity),0,id);
  }
  assert.equal(lateGain('spd',0,42),0);
  assert.equal(lateGain('reach',0,.30),0);
});

test('extreme capped builds still have three rewards with concrete effects', () => {
  const g=scene();
  g.forcePostCapForTest();
  g.lateDraftForTest.setLateBonuses({rate:2,crit:.5,spd:42,reach:.30,mag:480});
  const mayUse=assertHand(g.eligibleChoices());
  assert.deepEqual(Array.from(mayUse,c=>c.choiceId).sort(),['coins:postcap','late:dmg','late:oil_max']);
});

test('stale cards refresh, a full lantern rejects a stale refill and coins award exactly once', () => {
  const g=scene();
  const probe=g.lateDraftForTest;
  g.forcePostCapForTest();
  let refill;
  for (let seed=1;!refill && seed<=64;seed++) {
    g.setState('play');
    g.setOil(40);
    probe.seedDraw(Math.imul(seed,2654435761));
    g.offerUp();
    refill=g.currentChoices().find(c=>c.id==='late_oil_heal');
  }
  assert.ok(refill);
  g.setOil(100);
  g.unlockUpgradeInput();
  assert.equal(probe.choose(refill.choiceId,refill.revision).reason,'ineligible');
  assert.ok(assertHand(g.currentChoices()).every(c=>c.id!=='late_oil_heal'));
  const stale=g.currentChoices()[0];
  g.setBuildMutations([]);
  g.unlockUpgradeInput();
  assert.equal(probe.choose(stale.choiceId,stale.revision).reason,'stale_revision');
  assert.ok(assertHand(g.currentChoices()).every(c=>!c.choiceId.startsWith('late:')));
  g.forcePostCapForTest();
  const balance=g.store().coinBalance();
  const reward=accept(g,'coins:postcap');
  assert.equal(g.store().coinBalance(),balance+100);
  assert.equal(reward.f(),false);
  assert.equal(g.store().coinBalance(),balance+100);
});

test('lantern and pickup enhancements change the live capacity, refill and gem movement', () => {
  const g=scene();
  g.forcePostCapForTest();
  g.setOil(70);
  const capacity=accept(g,'late:oil_max');
  assert.equal(capacity.amountText,'+5');
  assert.equal(g.snapshot().maxOil,105);
  assert.equal(g.snapshot().oil,75);
  assert.equal(accept(g,'late:oil_heal').amountText,'+15');
  assert.equal(g.snapshot().oil,90);
  const radius=g.lateDraftForTest.stats().magnet;
  const {x,y,gems}=g.snapshot();
  const gem={x:x+radius+7,y,v:1};
  gems.push(gem);
  g.update(.01);
  assert.equal(gem.x,x+radius+7);
  assert.equal(accept(g,'late:mag').amountText,'+18');
  g.update(.01);
  assert.ok(gem.x<x+radius+7,'real gem attractor used increased magnet radius');
  g.setOil(0);
  g.update(1/60);
  g.stepFrames(190);
  assert.equal(g.snapshot().state,'lost');
  assert.ok(Object.values(g.lateDraftForTest.stats().bonus).every(n=>n===0));
});

const skills=['katana','barrier','fire','boom','thunder','needle','ink_trail','seal_nail','shikigami','hamaya','spider_silk','ice_ball','wind_hole'];
const reachField={katana:'maxTravel',barrier:'radius',boom:'radius',thunder:'radius',needle:'life',hamaya:'range',ice_ball:'range'};
const rateSkill=new Set(['katana','barrier','needle','hamaya','spider_silk','ice_ball','wind_hole']);
const critSkill=new Set(['katana','barrier','thunder','hamaya','ice_ball']);
test('all thirteen live attack specs respect rate floors, crit caps and actual range dimensions', () => {
  const g=scene();
  g.forcePostCapForTest();
  const specs=()=>Object.fromEntries(skills.map(id=>[id,g.lateDraftForTest.spec(id,5)]));
  g.lateDraftForTest.resetOrdinaryRate();
  const before=specs();
  accept(g,'late:rate');
  accept(g,'late:reach');
  // With three ordinary crit stacks only the 10% +10pp skills have room.
  for (const id of ['hamaya','ice_ball','barrier']) g.setWeaponRank(id,5);
  for (const id of ['boom','fire','needle']) g.setWeaponRank(id,0);
  accept(g,'late:crit');
  const after=specs();
  for (const id of skills) {
    const a=before[id],b=after[id];
    assert.ok(a && b,id);
    if (rateSkill.has(id)) assert.ok(b.cooldown<a.cooldown,id);
    else assert.equal(b.cooldown,a.cooldown,id);
    assert.equal(b.charge,a.charge,id+' charge');
    if (reachField[id]) assert.ok(b[reachField[id]]>a[reachField[id]],id);
    else for(const key of ['range','radius','life','reach','length']) assert.equal(b[key],a[key],id+' '+key);
    if (critSkill.has(id)) assert.ok(b.critChance<=.5,id);
    else assert.equal(b.critChance,a.critChance,id);
  }
  assert.ok(Math.abs(after.hamaya.critChance-.42)<1e-8);
  assert.equal(after.katana.critChance,.5);
});

const offsets={katana:100,barrier:120,fire:98,boom:180,needle:95,ink_trail:52,seal_nail:12,
  shikigami:105,hamaya:210,wind_hole:190};
for (const id of skills) test(`${id} deals more real damage after accepting the damage card`, () => {
  function combat(boosted) {
    const g=scene();
    g.forcePostCapForTest();
    if (boosted) assert.equal(accept(g,'late:dmg').amountText,'+0.12');
    g.setBuildMutations([]);
    g.lateDraftForTest.seedDraw(999);
    const dx=offsets[id] ?? 144;
    const foes=[{dx,dy:0,speed:0}];
    if(id!=='spider_silk') foes.push({dx:dx+50,dy:30,speed:0});
    g.combatScene(id,foes,[],id==='spider_silk'?5:1);
    const enemies=Array.from(g.snapshot().enemies);
    const deploy=['ink_trail','seal_nail'].includes(id);
    const move=event=>g.events[event]({key:'d',code:'KeyD',preventDefault(){}});
    if(deploy) move('keydown');
    for(let i=0;i<240;i++) {
      if(i===45 && deploy) move('keyup');
      g.update(1/60);
    }
    return enemies.reduce((total,e)=>total+e.max-e.hp,0);
  }
  const base=combat(false), improved=combat(true);
  assert.ok(base>0,id+' hit at least one target');
  assert.ok(Math.abs(improved/base-1.1)<1e-6,`${base} → ${improved}`);
});

test('reach crosses a real barrier hit boundary and rate changes the next combat timer', () => {
  const run=(boosted)=>{
    const g=scene();
    g.forcePostCapForTest();
    g.setWeaponRank('barrier',5);
    g.setWeaponRank('fire',0);
    g.lateDraftForTest.resetOrdinaryRate();
    if(boosted) {
      accept(g,'late:reach');
      g.lateDraftForTest.resetOrdinaryRate();
      accept(g,'late:rate');
    }
    g.setBuildMutations([]);
    g.combatScene('barrier',[{dx:171,speed:0}],[],1);
    const enemy=g.snapshot().enemies[0];
    g.update(1/60);
    return {damage:enemy.max-enemy.hp,cooldown:g.barMax().barrier};
  };
  const a=run(false), b=run(true);
  assert.equal(a.damage,0);
  assert.ok(b.damage>0);
  assert.ok(b.cooldown<a.cooldown);
});

test('reach also moves the live hit boundary for blade, thunder, bow and ice ball', () => {
  for(const [id,dx] of Object.entries({katana:147,thunder:193,hamaya:416,ice_ball:341})) {
    const run=(boosted)=>{
      const g=scene();
      g.forcePostCapForTest();
      if(boosted) accept(g,'late:reach');
      g.setBuildMutations([]);
      g.combatScene(id,[{dx,speed:0}],[],1);
      const enemy=g.snapshot().enemies[0];
      for(let i=0;i<120;i++) g.update(1/60);
      return enemy.max-enemy.hp;
    };
    assert.equal(run(false),0,id);
    assert.ok(run(true)>0,id);
  }
});

test('the real cast timers use late cadence without changing fixed-frequency skills', () => {
  for(const id of ['katana','barrier','needle','hamaya','spider_silk','ice_ball','wind_hole','thunder','boom']) {
    const run=(boosted)=>{
      const g=scene();
      g.forcePostCapForTest();
      g.lateDraftForTest.resetOrdinaryRate();
      if(boosted) accept(g,'late:rate');
      g.setBuildMutations([]);
      g.combatScene(id,[{dx:130,speed:0}],[],1);
      g.update(1/60);
      return g.barMax()[id];
    };
    const before=run(false),after=run(true);
    assert.ok(Number.isFinite(before),id);
    if (id==='thunder' || id==='boom') assert.equal(after,before,id);
    else assert.ok(after<before,id);
  }
});

test('the crit card crosses a live critical-roll threshold without changing the multiplier', () => {
  const run=(boosted)=>{
    const g=scene();
    g.forcePostCapForTest();
    g.setWeaponRank('barrier',5);
    g.setWeaponRank('fire',0);
    g.lateDraftForTest.resetOrdinaryRate();
    if(boosted) assert.equal(accept(g,'late:crit').amountText,'+2 點');
    g.setBuildMutations([]);
    g.combatScene('barrier',[{dx:120,speed:0}],[],1);
    g.env.Math.random=()=>.46;
    const enemy=g.snapshot().enemies[0];
    g.update(1/60);
    return enemy.max-enemy.hp;
  };
  assert.ok(Math.abs(run(true)/run(false)-1.8)<1e-8);
});

test('movement bonus increases live movement while preserving collision substeps', () => {
  const run=(boosted,wall)=>{
    const g=scene();
    g.forcePostCapForTest();
    if(boosted) accept(g,'late:spd');
    const start=g.snapshot().x;
    g.combatScene('katana',[],wall?[{x0:42,x1:43,y0:-70,y1:70}]:[]);
    g.events.keydown({key:'d',code:'KeyD',preventDefault(){}});
    g.update(.1);
    return g.snapshot().x-start;
  };
  const base=run(false,false), faster=run(true,false);
  assert.ok(Math.abs(faster-base-.7)<1e-8,`${base} → ${faster}`);
  assert.ok(run(true,true)<42,'could not cross the thin wall in a large step');
});

test('fresh run draft passes through normal upgrades and then keeps growing to level 1000', () => {
  const g=scene();
  const probe=g.lateDraftForTest;
  probe.seedDraw(20261129);
  const sample={};
  let firstLate, count=0;
  const picked=new Map();
  for (let level=1;level<1000;level++) {
    g.setXp(g.snapshot().xpNeed);
    g.update(1/60);
    const hand=assertHand(g.currentChoices());
    if(!firstLate && hand.some(c=>c.type==='late')) firstLate=level+1;
    // Finite growth (weapons, permanent passives, mutations, duos) first,
    // then late growth; re-drawable consumables are a last resort so they
    // cannot starve the run of permanent/late picks.
    const choice=hand.find(c=>c.type==='weapon'||c.type==='mutation'||c.type==='duo'||(c.type==='passive'&&!c.consumable)) ||
      hand.filter(c=>c.type==='late' && c.id!=='late_oil_heal').sort((a,b)=>(picked.get(a.id)||0)-(picked.get(b.id)||0))[0] ||
      hand.find(c=>c.type==='passive'&&c.consumable) ||
      hand.find(c=>c.type==='late') || hand[0];
    assert.ok(choice);
    g.unlockUpgradeInput();
    assert.ok(probe.choose(choice.choiceId,choice.revision).ok);
    if (choice.type==='late') {
      picked.set(choice.id,(picked.get(choice.id)||0)+1);
      count++;
    }
    if([50,100,200,500,1000].includes(level+1)) sample[level+1]={picks:count,...probe.stats()};
  }
  assert.equal(g.currentLevel(),1000);
  assert.ok(firstLate>1 && firstLate<80);
  assert.ok(sample[1000].maxOil>sample[500].maxOil);
  assert.ok(sample[1000].damage>sample[500].damage);
  console.log('Fresh run growth:',JSON.stringify({firstLate,sample}));
});

test('front-loaded eligible draft distribution matches the Git baseline for fixed seeds', () => {
  const old=scene({gameSource:readAtRevision('3102871','game.js')});
  const now=scene();
  const tallies={};
  const builds=[{}, {katana:3,needle:2}, {katana:4,needle:3,fire:2,barrier:1}, {katana:5,needle:4,fire:3,barrier:2}];
  for(const [index,ranks] of builds.entries()) {
    for (const g of [old,now]) {
      g.setOil(75);
      for (const [id,rank] of Object.entries(ranks)) g.setWeaponRank(id,rank);
    }
    for(let seed=0;seed<512;seed++) {
      old.lateDraftForTest.seedDraw(seed);
      now.lateDraftForTest.seedDraw(seed);
      const a=Array.from(assertHand(old.eligibleChoices()),c=>c.choiceId);
      const b=Array.from(assertHand(now.eligibleChoices()),c=>c.choiceId);
      assert.deepEqual(b,a,[index,seed].join('/'));
      for (const choice of b) {
        const type=choice.split(':')[0];
        tallies[type]=(tallies[type]||0)+1;
      }
    }
  }
  console.log('Early draft A/B category counts per side:',JSON.stringify(tallies));
  for (const g of [old,now]) {
    g.start();
    g.setOil(100);
  }
  const fullOilRefills=[old,now].map(g=>{
    let count=0;
    for (let seed=0;seed<512;seed++) {
      g.lateDraftForTest.seedDraw(seed);
      if (assertHand(g.eligibleChoices()).some(c=>c.choiceId==='passive:oil_heal')) count++;
    }
    return count;
  });
  assert.ok(fullOilRefills[0]>0);
  assert.equal(fullOilRefills[1],0);
  console.log('Full oil without targets: old/new refill appearances:',JSON.stringify(fullOilRefills));
});
