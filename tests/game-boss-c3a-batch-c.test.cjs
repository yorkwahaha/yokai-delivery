'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const { loadGame } = require('./helpers/game-runtime.cjs');

const env = {};
env.window = env;
vm.createContext(env);
for (const name of ['kyoto-procession','snow-temple-combat','boss-ai']) {
  vm.runInContext(fs.readFileSync(require.resolve('../js/'+name+'.js'),'utf8'),env,{filename:name});
}
const kyoto='hyakki-kyoto', snow='snow-temple';
function fight(stageId, fields={}, options={}) {
  const gate=stageId===kyoto;
  const e={type:'boss',stageId,bossIndex:gate?2:3,gatekeeper:gate,final:!gate,officialWaveBoss:true,
    x:0,y:0,hp:50,max:100,trialBoss:gate?{id:'kyoto-crossroads-boss'}:{attack:'blizzard-claws'},...fields};
  const p={x:140,y:10};
  const opts={stageId,c3aCandidate:true,playerWalkSpeed:230,escapeBlocked:()=>false,...options};
  const tick=(dt=.016)=>env.BOSS_AI.step(e,p,dt,opts);
  const until=predicate=>{
    for(let i=0;i<600;i++) {
      const event=tick();
      if(predicate(event)) return event;
    }
    assert.fail('phase deadline '+JSON.stringify(e.hazard));
  };
  return {e,p,opts,tick,until};
}

test('Kyoto guard separately warns, locks and hits on each perpendicular street',()=>{
  const {e,p,tick,until}=fight(kyoto);
  assert.equal(tick().cue,'crossingWarning');
  const h=e.hazard, a=h.lanes[0];
  assert.deepEqual([a.rx,a.ry,a.c3aArt,h.lanes.length],[150,34,undefined,1]);
  p.y+=a.ry+18;
  until(r=>r.cue==='crossingImpact');
  assert.equal(tick().hit.damage,16);
  assert.equal(tick().hit,null);
  until(()=>h.phase==='recovery');
  p.x+=80;
  until(r=>r.cue==='crossingWarning');
  const b=h.lanes[h.index];
  assert.deepEqual([h.index,h.x,h.y,b.x,b.y,b.rx,b.ry,b.c3aArt],
    [1,p.x,p.y,p.x,p.y,34,150,'c3a-kyoto-crossing']);
  assert.deepEqual([a.x,a.y],[140,10]);
  p.x=b.escapePoint.x; p.y=b.escapePoint.y;
  until(r=>r.cue==='crossingImpact');
  assert.equal(tick().hit,null);
  p.x=b.x+b.rx+12; p.y=b.y+b.ry+15; // outside the rounded disk/rectangle corner
  assert.equal(tick().hit,null);
  p.y=b.y+b.ry+12;
  assert.equal(tick().hit.damage,16);
  assert.equal(tick().hit,null);
  until(r=>r.finished);
  assert.equal(h.lanes.length,2);
});

test('Snow lion keeps its two circles and chasing claw, then locks a damaging fourth band and recovers',()=>{
  const {e,p,tick,until,opts}=fight(snow);
  tick();
  const h=e.hazard;
  assert.deepEqual(Array.from(h.lanes,l=>l.rx),[116,96]);
  p.y+=90;
  until(()=>h.index===2);
  assert.deepEqual([h.lanes[2].x,h.lanes[2].y,h.lanes[2].rx],[p.x,p.y,84]);
  assert.ok(h.lanes.every(l=>l.round && !l.c3aArt));
  p.x+=30;
  opts.playerWalkSpeed=70; // First safe grid point is 72 units away.
  until(()=>h.index===3);
  const lane=h.lanes[h.index];
  assert.deepEqual([h.phase,h.x,h.y,lane.rx,lane.ry,lane.warning,lane.c3aArt],
    ['telegraph',p.x,p.y,180,42,1.20,'c3a-snow-avalanche']);
  p.x=lane.escapePoint.x; p.y=lane.escapePoint.y;
  until(()=>h.phase==='active');
  assert.equal(tick().hit,null);
  p.x=lane.x; p.y=lane.y+60;
  assert.equal(tick().hit.damage,18);
  assert.equal(tick().hit,null);
  until(()=>h.phase==='recovery');
  assert.equal(h.remaining,1.35);
  assert.equal(tick(1.25).hit,null);
  assert.equal(e.hazard,h);
  until(r=>r.finished);
  assert.equal(e.attackCd,1.42);
});

test('Sealed floor omits the new beat without emitting its art, warning, impact or damage',()=>{
  for(const stage of [kyoto,snow]) {
    const {e,p,opts,tick,until}=fight(stage);
    tick();
    const h=e.hazard;
    until(()=>h.phase==='recovery' && h.index===(stage===kyoto?0:2));
    let edges=0;
    opts.escapeBlocked=(x,y,r,fromX=x,fromY=y)=>{
      assert.equal(r,18);
      if(x!==fromX || y!==fromY) edges++;
      return Math.abs(x-p.x)+r>40 || Math.abs(y-p.y)+r>40;
    };
    until(r=>{
      assert.equal(r.hit,null); assert.equal(r.cue??null,null);
      assert.equal(h.phase,'recovery');
      return r.finished;
    });
    assert.ok(edges>0);
    assert.ok(h.lanes.every(l=>!l.c3aArt));
    assert.equal(h.lanes.length,stage===kyoto?1:3);
  }
  const closed=fight(kyoto,{}, {escapeBlocked:()=>true});
  assert.equal(closed.tick().started,false);
  assert.equal(closed.e.hazard,undefined);
  assert.ok(closed.e.attackCd>0);
});

test('Only the candidate, matching stage, official wave and half-HP lion can add lanes',()=>{
  for (const stage of [kyoto,snow]) {
    for (const [fields,options] of [[{},{c3aCandidate:false}],[{},{stageId:'other'}],
      [{officialWaveBoss:false},{}],[{isSummon:true},{}],[{isClone:true},{}],[{bossIndex:1},{}]]) {
      const {e,tick,until}=fight(stage,fields,options);
      tick(); const h=e.hazard; until(r=>r.finished);
      assert.ok(h.lanes.every(l=>!l.c3aArt && !l.playerRadius));
      if(stage===kyoto) assert.deepEqual([h.lanes.length,h.lanes[0].zones.length],[1,2]);
      else assert.equal(h.lanes.length,3);
    }
  }
  const healthy=fight(snow,{hp:51});
  healthy.tick(); const h=healthy.e.hazard; healthy.until(r=>r.finished);
  assert.equal(h.lanes.length,1);
});

test('Delivery reading freezes the marked lane in both game loops; sealing cancels it',()=>{
  for(const stage of [kyoto,snow]) {
    const g=loadGame({stage,location:{hostname:'localhost',search:'?dev=1&stageLab=1&stage='+stage}});
    g.start(stage); g.stopSpawns();
    const {x,y}=g.snapshot(), f=fight(stage);
    const word=g.env.CONTENT.getStageWords(g.env.CONTENT.getStage(stage))[0];
    g.combatScene('katana',[{...f.e,x:x+165,y,word,hp:500,max:1000}],[],1);
    g.setWeaponRank('katana',1); g.setInvulnerability(12);
    const boss=g.snapshot().enemies[0], ai=g.env.BOSS_AI, step=ai.step;
    ai.step=(e,p,dt,opts)=>step(e,p,dt,{...opts,c3aCandidate:true});
    for(let i=0;i<600 && !boss.hazard?.lanes[boss.hazard.index].c3aArt;i++) g.update(.016);
    const h=boss.hazard;
    assert.ok(h?.lanes[h.index].c3aArt);
    assert.equal(g.prepareOrder(),true); g.atDestination(); g.update(.016);
    assert.equal(g.snapshot().job.reading,true);
    const before=JSON.stringify(h);
    g.update(.15);
    assert.equal(JSON.stringify(boss.hazard),before);
    // Leave both reading areas so the next combat tick processes the seal.
    g.clearOrders(); boss.shield=true; boss.x=x+700;
    g.placeAt(x,y); g.update(.016);
    assert.equal(boss.hazard,undefined);
  }
});
