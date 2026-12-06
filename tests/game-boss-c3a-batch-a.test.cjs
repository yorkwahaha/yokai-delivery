'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ai = require('../js/boss-ai.js');
const { loadGame } = require('./helpers/game-runtime.cjs');
const env = {window:{}};
vm.runInNewContext(fs.readFileSync(require.resolve('../js/boss-roster-trial.js'),'utf8'),env);

function fight(stageId, index, extra = {}, options = {}, dt = .016) {
  const e = {type:'boss', stageId, bossIndex:index, officialWaveBoss:true, x:0, y:0,
    final:index === 3, gatekeeper:index === 2, hp:500, max:1000,
    trialBoss:env.window.BOSS_ROSTER_TRIAL.wave(stageId,index), ...extra};
  const p = {x:180,y:0};
  const opts = {stageId,c3aCandidate:true,playerWalkSpeed:230,escapeBlocked:()=>false,...options};
  const tick = () => ai.step(e,p,dt,opts);
  const until = (predicate, check = () => {}) => {
    for (let i=0;i<Math.ceil(6/dt);i++) {
      const event = tick();
      check(event);
      if (predicate(event)) return event;
    }
    assert.fail('phase deadline: '+JSON.stringify(e.hazard));
  };
  return {e,p,opts,tick,until};
}
const port = (index, ...args) => fight('rain-port',index,...args);
const town = (index, ...args) => fight('night-town',index,...args);
const harmless = event => assert.equal(event.hit,null);

test('S1 stone lion teaches one locked heavy slam; monk leaves a reachable flank', () => {
  const stone = town(0);
  stone.tick();
  const slab = stone.e.hazard;
  assert.deepEqual([slab.c3aMove,slab.x,slab.y,slab.r,slab.duration],['stoneSlam',180,0,150,1.25]);
  stone.p.x += 160;
  stone.until(()=>slab.phase === 'recovery',harmless);
  assert.equal(slab.duration,1.5);
  stone.until(r=>r.finished, harmless);

  for (const wall of [Infinity,160]) {
    const monk = town(1,{}, {bossVisualFootOffsetY:50,blocked:x=>x>=wall});
    monk.p.y = 50;
    monk.tick();
    const lane = monk.e.hazard;
    assert.deepEqual([lane.c3aMove,lane.x,lane.y,lane.angle,lane.speed,lane.length],
      ['lanternCharge',0,50,0,1240,Math.min(252,wall-8)]);
    monk.p.y += 80;
    monk.until(()=>lane.phase === 'recovery',harmless);
    const endX = monk.e.x;
    assert.ok(Math.abs(endX-lane.length)<1e-6);
    assert.equal(lane.duration,1.65);
    monk.until(()=>lane.t>1.50,harmless);
    assert.equal(monk.e.x,endX);
    assert.equal(lane.nightTownTurned,undefined);
    monk.until(r=>r.finished,harmless);
    ai.start(monk.e,monk.p,monk.opts);
    assert.equal(monk.e.hazard.kind,'slam');
  }
  const gate = town(2);
  gate.tick();
  assert.equal(gate.e.hazard.nightTownBeat,1);
  const ring = town(3,{_attackStep:2});
  ring.tick();
  assert.deepEqual([ring.e.hazard.kind,ring.e.hazard.r,ring.e.hazard.gapWidth],['ring',80,Math.PI/2]);
});

for (const dt of [.008,.016,.030]) {
  test('S2 gate relocks and reverses the tide, with two distinct safe lanes at '+dt, () => {
    const {e,p,tick,until} = port(2,{_attackStep:1},{},dt);
    assert.equal(tick().started,true);
    const rise = e.hazard;
    assert.equal(rise.c3aMove,'harborRise');
    p.y += rise.safeOffset; // center the player's disk in the first lane
    until(()=>rise.phase === 'recovery',harmless);
    const back = until(r=>r.started,harmless);
    assert.equal(back.finished,false);
    const ebb = e.hazard;
    assert.deepEqual([ebb.kind,ebb.c3aMove,ebb.x,ebb.y],['tide','harborReturn',180,100]);
    assert.ok(Math.cos(ebb.angle-rise.angle)<-.999);
    assert.equal(ebb.safeOffset,rise.safeOffset);
    const hits = [];
    until(()=>ebb.phase === 'recovery',r=>{ if(r.hit) hits.push(r.hit); });
    assert.deepEqual(hits,[{damage:18,kind:'tide',x:p.x,y:p.y}]);
    assert.equal(ebb.duration,1.65);
    until(r=>r.finished,harmless);
    assert.equal(e._attackStep,2);
    assert.equal(e.attackCd,1.85);
  });

  test('S2 half boss retains both fan passes then locks one new stationary column at '+dt, () => {
    const {e,p,opts,tick,until} = port(3,{}, {},dt);
    tick();
    const fan = e.hazard;
    assert.equal(fan.c3aMove,'harborFinalFan');
    until(()=>fan.sweepPass === 2);
    assert.equal(fan.sweepReverse,true);
    until(()=>fan.phase === 'recovery');
    p.x=110; p.y=66;
    until(r=>r.started,harmless);
    const lock = e.hazard, v = lock.vortexes[0];
    assert.deepEqual([lock.c3aMove,lock.vortexes.length,v.x,v.y,v.hitRadius],['harborLock',1,110,66,55]);
    assert.equal(e._harborFollowup,undefined);
    p.x += 56;
    until(()=>lock.phase === 'active',harmless);
    harmless(tick());
    assert.deepEqual([v.x,v.y],[110,66]);
    p.x--;
    assert.deepEqual(tick().hit,{kind:'rainVortex',damage:16,x:110,y:66});
    until(()=>lock.phase === 'recovery',harmless);
    assert.equal(lock.duration,1.65);
    p.x=e.x; p.y=e.y;
    until(r=>r.finished,harmless);
    assert.equal(e.attackCd,1.25);
    ai.start(e,p,opts);
    assert.equal(e.hazard.vortexes.length,5); // regular rotating cast still follows the authored pool
    assert.equal(e.hazard.c3aMove,undefined);
  });
}

test('S2 tide checks the full player disk at the safe rail', () => {
  for (const [inside,damage] of [[19,0],[17,18]]) {
    const {e,p,tick,until} = port(2,{_attackStep:1});
    tick();
    const h=e.hazard;
    p.y=h.y+h.safeOffset-h.safeWidth/2+inside;
    let total=0;
    until(()=>h.phase==='recovery',r=>{ total+=r.hit?.damage || 0; });
    assert.equal(total,damage);
  }
});

test('S2 pause, seal, inter-boss stagger and death cannot leak a queued strike', () => {
  const {e,p,opts,tick,until} = port(2,{_attackStep:1});
  e.shield=true;
  assert.equal(tick().started,false);
  e.shield=false;
  tick();
  const h=e.hazard;
  until(()=>h.phase==='recovery');
  for (const mode of ['paused','shield']) {
    if (mode==='paused') opts.paused=true; else e.shield=true;
    const before=JSON.stringify(e);
    harmless(ai.step(e,p,1,opts));
    assert.equal(JSON.stringify(e),before);
    opts.paused=false; e.shield=false;
  }
  opts.earlyStagger=true; opts.now=10; opts.stagger={lastTelegraphAt:10,lastTelegraphOwner:{}};
  harmless(ai.step(e,p,.4,opts));
  assert.equal(e.hazard,h);
  opts.now+=.76;
  assert.equal(tick().started,true);
  assert.equal(e.hazard.c3aMove,'harborReturn');
  e.hp=0;
  harmless(tick());
  assert.equal(e.hazard,undefined);
});

test('S2 unreachable or missing terrain suppresses the added attacks without retrying each frame', () => {
  for (const blocked of [undefined,()=>true, (x,y,r)=>Math.hypot(x-180,y)+r>40]) {
    const {e,tick,opts} = port(2,{_attackStep:1},{escapeBlocked:blocked});
    assert.equal(tick().started,false);
    assert.equal(e.hazard,undefined);
    assert.equal(e.attackCd,1.85);
    tick();
    assert.equal(e._attackStep,2);
    const final=port(3,{},opts);
    final.tick();
    final.until(()=>final.e.hazard.c3aMove==='harborSkipped');
    final.until(r=>r.finished,harmless);
    assert.ok(!final.e._harborFollowup);
  }
  const gate=port(2,{_attackStep:1});
  gate.tick();
  gate.until(()=>gate.e.hazard.phase==='recovery');
  gate.opts.escapeBlocked=()=>true;
  gate.until(()=>gate.e.hazard.c3aMove==='harborSkipped',harmless);
  gate.until(r=>r.finished,harmless);
});

test('S2 checks connected floor and never uses a gap narrower than the disk', () => {
  let sweeps=0;
  const escapeBlocked=(x,y,r,fromX=x,fromY=y)=>{
    assert.equal(r,18);
    assert.ok(x===fromX || y===fromY);
    if (x!==fromX || y!==fromY) sweeps++;
    // Long dock, walled in except along x. No 36-wide player fits the 34-wide opening.
    return Math.abs(y)+r>30 && Math.abs(x-180)+r>17;
  };
  const gate=port(2,{_attackStep:1},{escapeBlocked});
  gate.tick();
  const h=gate.e.hazard;
  assert.ok(sweeps>0);
  assert.ok(Math.abs(Math.sin(h.angle))>.99);
  assert.ok(Math.abs(h.escapePoint.x-180)>50);
  assert.equal(escapeBlocked(h.escapePoint.x,h.escapePoint.y,18),false);
});

test('S2 extends the preferred tide warning for a walk around a thin pier wall', () => {
  const escapeBlocked=(x,y,r,fromX=x,fromY=y)=>{
    const dx=Math.max(24-Math.max(x,fromX),Math.min(x,fromX)-336,0);
    const dy=Math.max(28-Math.max(y,fromY),Math.min(y,fromY)-29,0);
    return Math.hypot(dx,dy)<r;
  };
  const f=port(2,{_attackStep:1},{escapeBlocked});
  f.tick();
  const h=f.e.hazard, exit=h.escapePoint;
  assert.deepEqual([h.angle,h.safeOffset,h.duration],[0,100,1.30]);
  assert.equal(escapeBlocked(180,exit.y,18,180,0),true);
  assert.ok(exit.y>=57 && Math.abs(exit.x-180)>150);
  assert.ok(exit.distance/230+.14>1.10 && exit.distance/230+.14<=h.duration);
  Object.assign(f.p,{x:exit.x,y:exit.y});
  f.until(()=>h.phase==='recovery',harmless);
});

test('S2 real port bounds and house corner use the game movement collision hook', () => {
  const game=loadGame({stage:'rain-port',seed:431});
  game.start(); game.stopSpawns(); game.prepareBoss(); game.moveBoss(220);
  game.snapshot().enemies.find(e=>e.type==='boss').shield=false;
  const runtime=game.env.BOSS_AI, original=runtime.step;
  let terrain;
  runtime.step=(e,p,dt,opts)=>{ terrain=opts; return original(e,p,dt,opts); };
  game.update(.016);
  runtime.step=original;
  const check=terrain.escapeBlocked;
  const house=game.worldSolids().find(s=>s.houseId && s.x0>0 && s.y0>300);
  const sites=[[400,420],[400,198],[400,762],[house.x0-19,house.y1-8]];
  for (const [x,y] of sites) {
    assert.equal(check(x,y,18),false);
    for (const index of [2,3]) {
      const f=port(index,{x:x-150,y,_attackStep:index===2 ? 1 : 0},
        {escapeBlocked:check,playerWalkSpeed:terrain.playerWalkSpeed});
      Object.assign(f.p,{x,y});
      f.tick();
      if (index===2) {
        const exit=f.e.hazard.escapePoint;
        Object.assign(f.p,{x:exit.x,y:exit.y});
      }
      f.until(r=>r.started);
      const h=f.e.hazard, exit=h.escapePoint;
      assert.equal(h.c3aMove,index===2?'harborReturn':'harborLock');
      assert.equal(check(exit.x,exit.y,18),false);
      assert.ok(exit.distance/terrain.playerWalkSpeed+.14<=h.duration);
      Object.assign(f.p,{x:exit.x,y:exit.y});
      f.until(()=>h.phase==='recovery',harmless);
    }
  }
});

test('A candidates protect the official pools, full HP final, clones, summons and baseline', () => {
  for (const [wave,kinds] of [[0,['tidalFan','tide']], [1,['rainVortex','tidalFan','tide']]]) {
    for (const [i,kind] of kinds.entries()) {
      const f=port(wave,{_attackStep:i}); f.tick();
      assert.equal(f.e.hazard.kind,kind);
      assert.equal(f.e.hazard.c3aMove,undefined);
    }
  }
  for (const [fields,opts] of [[{},{c3aCandidate:false}],[{},{stageId:'night-town'}],
    [{isClone:true},{}],[{summon:true},{}],[{officialWaveBoss:false},{}]]) {
    const f=port(2,{_attackStep:1,...fields},opts); f.tick();
    assert.equal(f.e.hazard.kind,'tide');
    assert.equal(f.e.hazard.c3aMove,undefined);
  }
  const healthy=port(3,{hp:501,_attackStep:1});
  healthy.tick();
  assert.equal(healthy.e.hazard.kind,'tidalFan');
  assert.equal(healthy.e.hazard.ultimate,false);
  assert.equal(healthy.e.hazard.c3aMove,undefined);
  const baseline=port(3,{}, {c3aCandidate:false});
  baseline.tick();
  baseline.until(r=>r.finished);
  baseline.until(r=>r.started);
  assert.equal(baseline.e.hazard.vortexes.length,5);
  const stone=town(0,{}, {c3aCandidate:false,nightTownC3a:true}); stone.tick();
  assert.deepEqual([stone.e.hazard.duration,stone.e.hazard.c3aMove],[1.10,undefined]);
  const monk=town(1,{}, {c3aCandidate:false}); monk.tick();
  assert.equal(monk.e.hazard.length,1240*.70);
});

for (const index of [2,3]) {
  test('S2 game loop emits each cue once and accepts a walking katana counter, wave '+(index+1), () => {
    const g=loadGame({stage:'rain-port',seed:431});
    g.start(); g.stopSpawns(); g.placeAt(400,420);
    const {e:template}=port(index,{_attackStep:index===2 ? 1 : 0});
    const content=g.env.CONTENT;
    const word=content.getStageWords(content.getStage('rain-port'))[0];
    g.combatScene('katana',[{...template,x:620,y:420,shield:true,speed:0,word}],[],3);
    const e=g.snapshot().enemies[0];
    const runtime=g.env.BOSS_AI, original=runtime.step;
    // Supply the lab toggle at its public boundary; all terrain, audio,
    // truce, weapons and damage run through the real game update.
    runtime.step=(enemy,p,dt,opts)=>original(enemy,p,dt,{...opts,c3aCandidate:true});
    g.hurt(e,20);
    g.update(.016);
    assert.equal(e.hp,500);
    assert.equal(e.hazard,undefined);
    e.shield=false;
    g.setInvulnerability(12);
    const until=predicate=>{
      for(let i=0;i<400;i++) {
        g.update(.016);
        if(predicate()) return;
      }
      assert.fail('runtime deadline: '+JSON.stringify(e.hazard));
    };
    const lastMove=index===2?'harborReturn':'harborLock';
    until(()=>e.hazard?.c3aMove===lastMove);
    assert.equal(g.prepareOrder(),true);
    g.atDestination();
    g.update(.016);
    assert.equal(g.snapshot().job.reading,true);
    const frozen=JSON.stringify(e.hazard), audioCount=g.audioCalls.length;
    for(let i=0;i<10;i++) g.update(.016);
    assert.equal(JSON.stringify(e.hazard),frozen);
    assert.equal(g.audioCalls.slice(audioCount).filter(c=>c.startsWith('rainPortTide')||c.startsWith('rainPortVortex')).length,0);
    g.clearOrders();
    g.placeAt(400,420);
    until(()=>e.hazard.phase==='recovery');
    assert.equal(e.hazard.duration,1.65);
    const hp=e.hp, beforeX=e.x;
    g.tapKey('r');
    until(()=>e.hp<hp);
    g.tapKey('r',false);
    assert.ok(g.snapshot().x>400);
    assert.equal(e.x,beforeX);
    assert.equal(e.hazard.phase,'recovery');
    assert.ok(e.hazard.t<1.65);
    assert.ok(g.slashLog.length>0);
    const cues=index===2 ? {rainPortTideWarn:2,rainPortTideImpact:2} :
      {rainPortFanWarn:2,rainPortFanSweep:2,rainPortVortexWarn:1,rainPortVortexPillar:1};
    for (const [key,count] of Object.entries(cues)) {
      assert.equal(g.audioCalls.filter(c=>c===key).length,count,key);
    }
  });
}
