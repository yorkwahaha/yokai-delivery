const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const wave = require('../js/boss-harbor-tsunami.js');
const ai = require('../js/boss-ai.js');
const gate = require('../js/dev-mode.js');

const context = {window: {}};
vm.runInNewContext(fs.readFileSync('js/game-combat-math.js', 'utf8'), context);
const math = context.window.GAME_COMBAT_MATH;

function openBlocked(limit = 2000) {
  return (x, y, r = 18) => x - r < 0 || y - r < 0 || x + r > limit || y + r > limit;
}
function bossAt(hp, extra = {}) {
  return {hp, max: 1400, x: 400, y: 400, final: true, stageId: 'rain-port', bossIndex: 3,
    officialWaveBoss: true, type: 'boss', ...extra};
}
function seq(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let n = Math.imul(s ^ (s >>> 15), s | 1);
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

test('HP bands keep 50% and 25% on the higher side', () => {
  assert.equal(wave.phaseBand(bossAt(1400)), 1);
  assert.equal(wave.phaseBand(bossAt(700)), 1);
  assert.equal(wave.phaseBand(bossAt(699)), 2);
  assert.equal(wave.phaseBand(bossAt(350)), 2);
  assert.equal(wave.phaseBand(bossAt(349)), 3);
  assert.equal(wave.pillarCount(1, () => 0), 5);
  assert.deepEqual([0, .34, .67, .999].map(n => wave.pillarCount(2, () => n)), [18, 19, 20, 20]);
  assert.deepEqual([0, .34, .67, .999].map(n => wave.pillarCount(3, () => n)), [21, 22, 23, 23]);
  assert.equal(wave.cadence(bossAt(1400)).chase, 22);
  assert.equal(wave.cadence(bossAt(200)).tsunami, 28);
  assert.ok(wave.cadence(bossAt(200)).attackCd < wave.cadence(bossAt(1400)).attackCd);
});

test('dense pillars threaten stationary player, spread widely and wander only before impact', () => {
  const player={x:750,y:750},options={escapeBlocked:openBlocked()};
  for(let seed=1;seed<=30;seed++){
    const h=wave.planPillars(player,bossAt(400),options,seq(seed));
    const repeat=wave.planPillars(player,bossAt(400),options,seq(seed));
    assert.equal(h.band,2);assert.equal(h.duration,1.8);
    assert.ok(h.placed>=18&&h.placed<=20);
    assert.equal(h.escapePoint,undefined);
    assert.deepEqual(h.vortexes,repeat.vortexes);
    assert.ok(h.vortexes.some(v=>Math.hypot(v.x-player.x,v.y-player.y)>400));
    const initial=h.vortexes.map(v=>[v.x,v.y]);
    assert.equal(h.vortexes.filter(v=>v.motion==='track').length,Math.round(h.placed/3));
    h.t=.9;wave.advancePillars(h,options.escapeBlocked,player);
    assert.ok(h.vortexes.filter((v,i)=>Math.hypot(v.x-initial[i][0],v.y-initial[i][1])>10).length>=12);
    h.t=1.8;wave.advancePillars(h,options.escapeBlocked,player);
    assert.ok(h.vortexes.some(v=>Math.hypot(v.x-player.x,v.y-player.y)<=v.hitRadius));
    const locked=h.vortexes.map(v=>[v.x,v.y]);
    h.phase='active';h.t=.5;wave.advancePillars(h,options.escapeBlocked,player);
    assert.deepEqual(h.vortexes.map(v=>[v.x,v.y]),locked);
  }
  const third=wave.planPillars(player,bossAt(200),options,seq(11));
  assert.ok(third.placed>=21&&third.placed<=23);
  assert.equal(wave.planPillars(player,bossAt(1400),options,()=>0),undefined);
  assert.equal(wave.planPillars(player,bossAt(400),{escapeBlocked:()=>true},()=>0),null);
});

test('tracking subset follows moving player; wander subset ignores player motion',()=>{
  const p={x:750,y:750},options={escapeBlocked:openBlocked()};
  const a=wave.planPillars(p,bossAt(200),options,seq(10)),b=wave.planPillars(p,bossAt(200),options,seq(10));
  const q={x:930,y:750};
  a.t=b.t=.65;wave.advancePillars(a,options.escapeBlocked,q);wave.advancePillars(b,options.escapeBlocked,p);
  assert.equal(a.trackCount,Math.round(a.placed/3));
  for(let i=0;i<a.placed;i++)if(a.vortexes[i].motion==='wander')assert.deepEqual(a.vortexes[i],b.vortexes[i]);
  assert.ok(a.vortexes.some((v,i)=>v.motion==='track'&&v.x>b.vortexes[i].x+20));
  const before=a.vortexes.map(v=>[v.x,v.y]);
  a.t=1.1;wave.advancePillars(a,()=>true,q);assert.deepEqual(a.vortexes.map(v=>[v.x,v.y]),before);
});
test('dive is invulnerable only while submerged, locks, and hits once at hitAt', () => {
  const boss = bossAt(1400, {x: 100, y: 100});
  const player = {x: 420, y: 100};
  const options = {escapeBlocked: openBlocked(), playerBaseSpeed: 230};
  const h = wave.planDive(boss, player, options);
  assert.equal(h.speed, 345);
  assert.deepEqual([h.warn, h.burst, h.hitAt, h.recover], [.65, 1.5, .4, .5]);
  assert.equal(wave.stepDive(h, boss, player, .59, options).invulnerable, false);
  assert.equal(h.phase, 'submerge');
  assert.equal(wave.stepDive(h, boss, player, .02, options).invulnerable, true);
  assert.equal(h.phase, 'stalk');
  const paused = h.t;
  assert.equal(wave.stepDive(h, boss, player, 2, {...options, paused: true}).invulnerable, true);
  assert.equal(h.t, paused);
  wave.stepDive(h, boss, player, .8, options);
  assert.equal(h.phase, 'warn');
  const lock = h.lockX;
  player.x = 900;
  wave.stepDive(h, boss, player, .2, options);
  assert.equal(h.lockX, lock);
  player.x = lock;
  const hit = wave.stepDive(h, boss, player, 5, options);
  assert.equal(hit.hit.kind, 'harborDive');
  assert.equal(hit.hit.damage, 20);
  assert.equal(hit.finished, true);
  assert.equal(wave.stepDive(h, boss, player, 1, options).hit, null);
  wave.syncDive(boss);
  assert.equal(boss.invulnerable, false);
  boss.hazard = h;
  boss.invulnerable = true;
  wave.releaseDive(boss);
  assert.equal(boss.invulnerable, false);
  assert.equal(boss.hazard, undefined);
});

test('M6-03-R2: burst is a 1.5s presentation with a single hitAt instant and no invulnerability', () => {
  const opts = {escapeBlocked: openBlocked()};
  const plan = () => Object.assign(wave.planDive(bossAt(1400), {x: 400, y: 400}, opts),
    {phase: 'burst', t: 0, lockX: 400, lockY: 400});
  // No hit before hitAt, hit at hitAt, no second hit on a long dt.
  const h = plan();
  assert.equal(wave.stepDive(h, null, {x: 400, y: 400}, .39, opts).hit, null);
  assert.equal(wave.stepDive(h, null, {x: 400, y: 400}, .02, opts).hit?.damage, 20);
  assert.equal(wave.stepDive(h, null, {x: 400, y: 400}, 2, opts).hit, null);
  assert.equal(h.phase, 'done');
  // A single large dt still catches the hitAt instant.
  const big = plan();
  assert.equal(wave.stepDive(big, null, {x: 400, y: 400}, 1.5, opts).hit?.damage, 20);
  // Entering the ellipse after hitAt does not hit.
  const late = plan();
  assert.equal(wave.stepDive(late, null, {x: 900, y: 400}, .5, opts).hit, null);
  assert.equal(wave.stepDive(late, null, {x: 400, y: 400}, .5, opts).hit, null);
  // Burst is vulnerable (invulnerable was stalk/warn only).
  const vuln = plan();
  assert.equal(wave.stepDive(vuln, null, {x: 900, y: 400}, .1, opts).invulnerable, false);
  assert.equal(vuln.phase, 'burst');
  // Safe exit (M6-03-R3): from the lock centre, moving vertically past
  // radiusY (189) before hitAt escapes, because warn 0.65 + hitAt 0.4 = 1.05s
  // at base speed 230 allows ~242px. The shortest escape axis fits the time.
  const escape = Object.assign(wave.planDive(bossAt(1400), {x: 400, y: 400}, opts),
    {phase: 'warn', t: 0, lockX: 400, lockY: 400});
  assert.ok(h.radiusY / 230 < h.warn + h.hitAt,
    `vertical escape ${h.radiusY}/230 needs ${(h.radiusY / 230).toFixed(2)}s < ${h.warn + h.hitAt}s`);
  assert.equal(wave.stepDive(escape, null, {x: 400, y: 590}, .65 + .4, opts).hit, null);
});

test('puddle crosses a house but surfaces only on legal ground; burst is 2x the ORIGINAL attack diameter (M6-03-R3)', () => {
  const boss = bossAt(800, {x:40,y:200}),player={x:800,y:200};
  const wall=(x,y,r=18)=>x+r>100&&x-r<300&&y+r>100&&y-r<300;
  const opts={escapeBlocked:wall,playerBaseSpeed:230,bounds:{minX:0,maxX:1200,minY:0,maxY:800}};
  const h=wave.planDive(boss,player,opts);
  assert.equal(h.radius,378); // original attack radius 189 doubled, not puddle-based
  assert.equal(h.radiusY,189); // original attack radiusY 94.5 doubled
  wave.stepDive(h,boss,player,.6,opts);
  wave.stepDive(h,boss,player,1,opts);
  assert.ok(h.puddleX>300);
  wave.stepDive(h,boss,player,2,opts);
  assert.ok(h.lockX!==null&&!wall(h.lockX,h.lockY,18));
  const q={x:180,y:200};
  const stuck=wave.planDive(bossAt(800,{x:40,y:200}),q,opts);
  wave.stepDive(stuck,null,q,5.2,opts);
  assert.ok(stuck.lockX!==null&&!wall(stuck.lockX,stuck.lockY,18));
  const open = wave.planDive(bossAt(800, {x: 20, y: 20}), {x: 2000, y: 20}, {escapeBlocked: () => false, playerBaseSpeed: 230});
  wave.stepDive(open, null, {x: 2000, y: 20}, .6, {escapeBlocked: () => false});
  const before = open.puddleX;
  wave.stepDive(open, null, {x: 2000, y: 20}, 1, {escapeBlocked: () => false});
  assert.ok(open.puddleX - before > 300 && open.puddleX - before < 360);
});

test('dive bursts at the locked world-space ellipse and misses beyond either axis (hit at hitAt)', () => {
  const player = {x:400,y:400};
  const opts = {escapeBlocked: openBlocked()};
  const plan = () => wave.planDive(bossAt(1400),player,opts);
  const h = plan();
  assert.equal(h.radius, 378);
  assert.equal(h.radiusY, 189);
  assert.ok(h.radiusY < h.radius);
  for (const [dx,dy,hit] of [[378,0,true],[379,0,false],[0,189,true],[0,190,false],[300,150,false]]) {
    const cast = Object.assign(plan(),{phase:'burst',t:0,lockX:400,lockY:400});
    assert.equal(!!wave.stepDive(cast,null,{x:400+dx,y:400+dy},.5,opts).hit,hit,`${dx},${dy}`);
  }
});

test('specials stay exclusive and phase 1 keeps the approved repeat gaps', () => {
  const boss = {harborChaseAt: 10, harborTsunamiAt: 10, harborDiveAt: 16};
  assert.equal(wave.dueSpecials(boss, 10)[0], 'tsunami');
  boss.harborTsunamiAt = 30;
  assert.deepEqual(wave.dueSpecials(boss, 12), ['chase']);
  boss.harborMove = 'dive';
  assert.deepEqual(wave.dueSpecials(boss, 20), ['dive']);
  boss.harborMove = 'pillars';
  assert.deepEqual(wave.dueSpecials(boss, 99), []);
  Object.assign(boss,{harborMove:'',x:0,y:0,harborDiveReadyAt:8});
  assert.equal(wave.dueSpecials(boss,9,{x:300,y:0})[0],'dive');
  assert.notEqual(wave.dueSpecials(boss,7,{x:300,y:0})[0],'dive');
  assert.notEqual(wave.dueSpecials(boss,9,{x:100,y:0})[0],'dive');
});

test('submerged boss is not selected or stuck by shared strikes', () => {
  const hidden = {hp: 100, x: 0, y: 0, type: 'boss', untargetable: true, invulnerable: true};
  const mob = {hp: 40, x: 30, y: 0, type: 'ghost'};
  assert.equal(math.cannotStrike(hidden), true);
  assert.equal(math.nearestLaunchTarget([hidden, mob], {x: 0, y: 0}, 540), mob);
  assert.equal(math.needleSeekTarget([hidden, mob], {x: 10, y: 0, seekRange: 480}), mob);
  assert.equal(math.boomStickTarget([hidden, mob], {x: 0, y: 0}), mob);
  assert.equal(math.foxfireOrbitContact(hidden, 0, 0, 0), false);
  assert.deepEqual(math.thunderTargetSelection([hidden, mob], {x: 0, y: 0}, {radius: 200, targetCount: 2, level: 1}).primaryTargets, [mob]);
});

test('harbor lab finale keeps five columns above half and dense columns below', () => {
  const options = {stageId: 'rain-port', harborFinale: true, escapeBlocked: openBlocked(), random: () => 0, damageZones: []};
  const high = bossAt(1400, {x: 200, y: 200});
  assert.equal(ai.start(high, {x: 360, y: 200}, options), true);
  assert.equal(high.hazard.vortexes.length, 5);
  assert.equal(high.hazard.harborPillars, undefined);
  const low = bossAt(400, {x: 200, y: 200, _attackStep: 1});
  assert.equal(ai.start(low, {x: 360, y: 200}, options), true);
  assert.equal(low.hazard.kind, 'rainVortex');
  assert.equal(low.hazard.duration, 1.8);
  assert.ok(low.hazard.placed >= 18 && low.hazard.placed <= 20);
  const boxed = bossAt(400, {x: 200, y: 200, _attackStep: 1});
  assert.equal(ai.start(boxed, {x: 360, y: 200}, {...options, escapeBlocked: () => true}), false);
  assert.equal(boxed.harborPillarLastSkip, 'insufficient-legal-spots');
  assert.equal(boxed.hazard, undefined);
});

test('official rain-port final is unchanged and the lab move query stays isolated', () => {
  const official = bossAt(400, {x: 200, y: 200, _attackStep: 1});
  ai.start(official, {x: 360, y: 200}, {stageId: 'rain-port', escapeBlocked: openBlocked()});
  assert.equal(official.hazard.vortexes.length, 5);
  assert.notEqual(official.hazard.duration, 1.8);
  const local = search => ({hostname: '127.0.0.1', port: '8857', search});
  assert.equal(gate.isUniversalBossLab(local('?dev=1&bossLab=configure&harborMove=dive&hd2d=v07')), true);
  assert.equal(gate.isUniversalBossLab(local('?dev=1&bossLab=configure&harborMove=nope')), false);
  assert.equal(gate.isUniversalBossLab(local('?dev=1&bossLab=configure&harborMove=dive&harborMove=pillars')), false);
});
