// Codex authors the initial contract gate; Hermes independently reviews and reruns it.
const test = require('node:test');
const assert = require('node:assert/strict');
const {loadGame} = require('./helpers/game-runtime.cjs');
const cfg = require('../js/config.js');
const E = require('../js/evolutions.js');
const fresh = () => {const g=loadGame({seed:7});g.start();g.stopSpawns();return g;};
const deliver = (g, assisted=false) => {
  g.setState('play');g.prepareOrder();if(assisted)g.triggerHint();
  g.resolve(g.snapshot().job.ans.indexOf(g.snapshot().job.word));
};

test('V3 contract: common boss timeline and bounded overtime difficulty', () => {
  assert.deepEqual(cfg.BOSS_TIMES,[180,360,480,540]);
  assert.equal(cfg.enemyTier(600,4),cfg.enemyTier(1200,4));
});
test('V3 contract: independent and assisted deliveries each grant 26 XP', () => {
  for(const assisted of [false,true]) {const g=fresh();deliver(g,assisted);assert.equal(g.currentXp(),26);assert.equal(g.snapshot().delivered,1);}
});
test('current contract: deprecated listening hints do not change oil or answer assistance', () => {
  const g=fresh();g.prepareOrder();g.setOil(80);g.triggerHint();g.triggerHint();
  assert.equal(g.snapshot().oil,80);assert.equal(g.snapshot().job.hintStage ?? 0,0);assert.equal(!!g.snapshot().job.assisted,false);
});
test('current contract: wrong delivery fails immediately, grants no refill, and summons a nearby ambush', () => {
  const g=fresh();g.prepareOrder();g.setOil(80);const job=g.snapshot().job;
  const wrong=job.ans.findIndex(w=>w!==job.word);
  const beforeEnemies=g.snapshot().enemies.length;
  g.resolve(wrong);
  assert.equal(g.snapshot().job,null);
  assert.equal(g.snapshot().oil,80);
  assert.equal(g.snapshot().failed,1);
  assert.equal(g.snapshot().enemies.length,beforeEnemies+3);
  g.resolve(wrong);assert.equal(g.snapshot().failed,1);
  assert.equal(g.snapshot().delivered,0);
  assert.equal(g.currentXp(),0);
  assert.equal(g.env.STORE.get(job.word.jp).box,0);
});
test('current contract: ordinary Lv5 cards need no delivery seals', () => {
  const g=fresh();
  // With four evenly levelled equipped skills, catch-up ranking stops heavily
  // suppressing Lv5. Repeated random UI draws are not an eligibility test.
  for(const id of ['katana','fire','boom','barrier'])g.setWeaponRank(id,4);
  const weight=g.env.GAME_UPGRADE_CHOICES.weaponOfferWeight('katana',g.weaponLevels(),4);
  assert.ok(weight>0,'Lv5 must have nonzero legal offer weight without a seal');
  let max=null;
  for(let tries=0;tries<24&&!max;tries++) {
    g.offerUp();
    max=g.weaponChoices().find(c=>c.id==='katana'&&c.lv===5);
  }
  assert.ok(max,'Lv5 must remain eligible without an awakening seal');
  assert.equal(max.f(),true);
  assert.equal(g.weaponLevels().katana,5);
});
test('V3 contract: damage passive stops at four increments of 0.30', () => {
  const g=fresh(),u=g.tune('dmg');for(let i=0;i<4;i++)u.f();
  assert.equal(u.ok(),false);assert.ok(Math.abs(g.bNow().dmg-2.4)<1e-9);
});
test('V3 contract: destination reading freezes elapsed time, oil and weapon damage', () => {
  const g=fresh();g.prepareOrder();g.atDestination();g.update(.05);const before=g.snapshot();
  g.update(.2);const after=g.snapshot();assert.equal(after.elapsed,before.elapsed);assert.equal(after.oil,before.oil);
  assert.equal(after.job.reading,true);
});
test('V3 contract: thunder Lv3 and Lv4 damage cannot execute a high-HP ordinary enemy', () => {
  for(const rank of [3,4]) {const g=fresh();g.combatScene('thunder',[{dx:90,hp:999,max:999}],[],rank);g.weapons(.01);
    const e=g.snapshot().enemies[0];assert.ok(e.hp>900,`rank ${rank} must use fixed damage`);assert.ok(e.hp<999);}
});
test('V3 contract: MAX barrier fields never restore oil', () => {
  const g=fresh();g.combatScene('barrier',[],[],5);g.setOil(80);
  for(let i=0;i<50;i++)g.weapons(.05);
  assert.equal(g.snapshot().oil,80);
});
test('V3 contract: fire and talisman rank counts match the new specialist behavior', () => {
  assert.deepEqual([1,2,3,4,5].map(E.fireCount),[1,2,3,3,3]);
  assert.deepEqual([1,2,3,4,5].map(E.fireAttackCount),[0,0,0,1,0]);assert.equal(E.boomCount(5),2);
});
test('V3 contract: one ice volley shares its finite shatter budget and new freezes clear old sources', () => {
  const needles=E.iceVolley({x:0,y:0},[]);assert.ok(needles[0].volley);
  assert.ok(needles.every(n=>n.volley===needles[0].volley));
  const enemy={hp:10,type:'ghost'};assert.equal(E.freeze(enemy,0,needles[0].volley),true);
  assert.equal(enemy.shatterVolley,needles[0].volley);E.freeze(enemy,3);assert.ok(!enemy.shatterVolley);
});
test('V3 contract: assisted recall preserves error priority and repeated independent recall cannot farm stars', () => {
  const g=fresh(),s=g.env.STORE;s.rec('ねこ',false);s.recAssisted('ねこ');assert.equal(s.get('ねこ').missBoost,2.5);
  assert.equal(typeof s.recRecall,'function');s.recRecall('ねこ',0);s.recRecall('ねこ',1000);assert.equal(s.get('ねこ').box,1);
  s.recRecall('ねこ',30000);assert.equal(s.get('ねこ').box,2);
  assert.equal(typeof s.createStudySession,'function');const session=s.createStudySession(g.env.CONTENT.getAllWords(),()=>.5);
  assert.equal(typeof session.seenWords,'function');
});
test('V3 contract: first boss starts with fixed HP independent of player power', () => {
  const g=fresh();g.scheduleBoss();g.update(.05);const boss=g.snapshot().enemies.find(e=>e.type==='boss');
  assert.ok(boss);assert.equal(boss.max,150);
  const powered=fresh();powered.tune('dmg').f();powered.scheduleBoss();powered.update(.05);
  const bossP=powered.snapshot().enemies.find(e=>e.type==='boss');
  assert.ok(bossP);assert.equal(bossP.max,150);
});

test('V3 contract: safe reading immediately pauses combat while nearby enemies slide out', () => {
  const g=fresh();g.prepareOrder();g.atDestination();
  g.combatScene('barrier',[{dx:80,hp:200,speed:100}],[],0);
  const enemy=g.snapshot().enemies[0],position={x:enemy.x,y:enemy.y};
  g.update(.05);
  assert.equal(g.snapshot().job.reading,true);
  assert.notDeepEqual({x:enemy.x,y:enemy.y},position);
  assert.ok(g.env.GAME_GEOMETRY.deliveryBarrierContains(enemy,g.snapshot().job.to,g.env.VIEWPORT.tiltScale()));
  for(let i=0;i<9;i++)g.update(.05);
  const outside={x:enemy.x,y:enemy.y};
  assert.ok(!g.env.GAME_GEOMETRY.deliveryBarrierContains(outside,g.snapshot().job.to,g.env.VIEWPORT.tiltScale(),16));
  g.update(.2);
  assert.deepEqual({x:enemy.x,y:enemy.y},outside);
  assert.equal(enemy.hp,200);
});

test('V3 contract: expired freeze cannot cause a delayed shatter explosion', () => {
  const g=fresh();g.combatScene('barrier',[{dx:150,hp:20,speed:0},{dx:175,hp:200,speed:0}],[],0);
  const [victim,neighbor]=g.snapshot().enemies;
  g.env.EVOLUTIONS.freeze(victim,0,{used:false,hits:new Set()});
  for(let i=0;i<12;i++)g.update(.05);
  assert.equal(victim.freezeT,0);
  const before=neighbor.hp;g.hurt(victim,999);
  assert.equal(neighbor.hp,before);
});

test('V3 contract: a scheduled boss reviews a word actually picked up this run', () => {
  for(let seed=1;seed<=12;seed++) {
    const g=loadGame({seed});g.start();g.stopSpawns();g.prepareOrder();
    const word=g.snapshot().job.word;g.resolve(g.snapshot().job.ans.indexOf(word));
    g.scheduleBoss();g.update(.05);
    const boss=g.snapshot().enemies.find(e=>e.type==='boss');
    assert.ok(boss);assert.equal(boss.word.jp,word.jp,`seed ${seed}: posted orders do not count as studied words`);
  }
});

test('current contract: leaving a boss reading radius preserves unused safety time', () => {
  const g=fresh();g.prepareBoss();g.update(.05);
  const frozen=g.snapshot().elapsed;g.update(.1);assert.equal(g.snapshot().elapsed,frozen);
  g.moveBoss(500);g.update(.1);const resumed=g.snapshot().elapsed;
  assert.ok(resumed>frozen);
  g.moveBoss(100);g.update(.1);
  assert.equal(g.snapshot().elapsed,resumed,'reentry resumes the same remaining reading window');
});

test('V3 contract: an awakened blade keeps its rear blind spot and cannot hit beyond 720', () => {
  const g=fresh();g.combatScene('katana',[{dx:300,hp:999},{dx:-10,hp:999},{dx:800,hp:999}],[],5);
  const [front,rear,beyond]=g.snapshot().enemies;
  for(let i=0;i<65;i++)g.weapons(.01);
  assert.ok(front.hp<999);
  assert.equal(rear.hp,999,'the rear blind spot still matters at MAX');
  assert.equal(beyond.hp,999,'movement overshoot must not extend the world range');
});

test('current contract: delivery card selection with no eligible word does not fall back to all vocabulary', () => {
  const g=loadGame({seed:7});
  g.start();g.clearOrders();
  let calls=0;
  g.env.CARD_DELIVERY.choose=()=>{calls++;return null;};
  g.makeOrder();
  assert.equal(calls,1,'the new delivery-card provider decides eligibility');
  assert.equal(g.snapshot().orders.length,0,'no all-vocabulary fallback may bypass cooling or exclusions');
});

test('V3 contract: a first-encounter boss word is introduced once and completion stays assisted', () => {
  const g=fresh();g.scheduleBoss();g.update(.05);g.moveBoss(100);
  const spoken=g.audioCalls.filter(k=>k==='speak').length;
  g.update(.05);const question=g.snapshot().bossQ;
  assert.ok(question);assert.equal(g.audioCalls.filter(k=>k==='speak').length,spoken+1);
  g.update(.05);assert.equal(g.audioCalls.filter(k=>k==='speak').length,spoken+1);
  g.unlockBoss();g.answerBoss(question.ans.indexOf(question.word));
  assert.equal(g.env.STORE.get(question.word.jp).box,0,'an introduced word is not an independent recall');
  assert.equal(g.snapshot().enemies.find(e=>e.type==='boss').shield,false);
});

test('V3 contract: a charging boss stops with its full body outside a building', () => {
  const g=fresh();
  // Let initial posted orders pin their chunks before installing the controlled wall.
  for(let i=0;i<3;i++)g.update(.01);
  g.combatScene('katana',[{dx:-140,hp:999,max:999,type:'boss',bossIndex:1,_attackStep:1,speed:0,attackCd:0}],
    [{x0:100,x1:110,y0:-500,y1:500}],0);
  const wallLeft=g.snapshot().x+100,boss=g.snapshot().enemies[0];
  g.update(.01);assert.equal(boss.hazard.kind,'charge');
  for(let i=0;i<36;i++)g.update(.05);
  assert.ok(boss.x>wallLeft-60,'the charge reaches the wall');
  assert.ok(boss.x<=wallLeft-32,'the body must stay outside, not just its center');
});
