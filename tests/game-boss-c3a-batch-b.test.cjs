'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { loadGame } = require('./helpers/game-runtime.cjs');

const env = {window:null};
env.window=env;
vm.createContext(env);
for (const name of ['game-combat-math','boss-roster-trial','boss-sakura','bamboo-combat','boss-ai']) {
  vm.runInContext(fs.readFileSync(require.resolve('../js/'+name+'.js'),'utf8'),env,{filename:name});
}
const sakura='sakura-pass', bamboo='bamboo-maze';
function scene(stageId,index,extra={},opts={},dt=.016) {
  const e={stageId,type:'boss',bossIndex:index,officialWaveBoss:true,final:index===3,gatekeeper:index===2,
    x:1200,y:480,hp:50,max:100,speed:140,trialBoss:env.BOSS_ROSTER_TRIAL.wave(stageId,index),...extra};
  const p={x:1370,y:480};
  const options={stageId,c3aCandidate:true,bambooC3a:true,playerWalkSpeed:230,
    blocked:()=>false,escapeBlocked:()=>false,...opts};
  const tick=()=>env.BOSS_AI.step(e,p,dt,options);
  const until=(predicate,observe=()=>{})=>{
    for(let i=0;i<Math.ceil(6/dt);i++) {
      const result=tick();
      observe(result);
      if(predicate(result)) return result;
    }
    assert.fail('phase deadline '+JSON.stringify(e.hazard));
  };
  return {e,p,options,tick,until};
}
const harmless=r=>assert.equal(r.hit,null);
const frozen=f=>{
  const before=JSON.stringify(f.e);
  f.options.paused=true;
  for(let i=0;i<30;i++) harmless(f.tick());
  assert.equal(JSON.stringify(f.e),before);
  f.options.paused=false;
};

for (const dt of [.008,.030]) {
  test('S3 feint is harmless, root and separately locked blade each hit once at '+dt,()=>{
    const f=scene(sakura,2,{}, {},dt), {e,p,tick,until}=f;
    e.shield=true; harmless(tick()); assert.equal(e.hazard,undefined); e.shield=false;
    tick();
    const feint=e.hazard;
    assert.equal(feint.c3aBeat,'feint');
    assert.equal(feint.c3aArt,'c3a-sakura-roots');
    p.x+=76;
    until(r=>r.started,harmless);
    const roots=e.hazard;
    assert.equal(roots.c3aBeat,'roots');
    assert.equal(roots.marks[0].x,p.x);
    assert.notEqual(roots.marks[0].x,feint.marks[0].x);
    frozen(f);
    p.x+=roots.r+18;
    const hits=[];
    const collect=r=>{if(r.hit) hits.push([r.hit.kind,r.hit.damage]);};
    until(()=>roots.phase==='recovery',collect);
    p.y+=45;
    until(r=>r.started,harmless);
    const blade=e.hazard;
    assert.equal(blade.c3aArt,'c3a-sakura-roots');
    assert.equal(blade.c3aBeat,'blade');
    assert.equal(blade.shots.length,1);
    const aim=[blade.x,blade.y,blade.endX,blade.endY];
    until(()=>blade.phase==='active',harmless);
    until(()=>blade.phase==='recovery',collect);
    assert.deepEqual([blade.x,blade.y,blade.endX,blade.endY],aim);
    assert.deepEqual(hits,[['sakuraBloom',18],['sakuraFan',16]]);
    assert.equal(blade.duration,1.35);
    until(r=>r.finished,harmless);
    assert.equal(e._sakuraAttackStep,1);
  });

  test('S4 gate cut resolves before it locks a single moving boar, at '+dt,()=>{
    const f=scene(bamboo,2,{}, {},dt), {e,p,tick,until}=f;
    assert.equal(tick().started,true);
    const cut=e.hazard;
    assert.equal(cut.kind,'bambooCut');
    // The player's center is outside the painted cut, but the 18-radius disk overlaps.
    p.y+=cut.zones[0].ry+17;
    const hits=[];
    const collect=r=>{if(r.hit) hits.push(r.hit.damage);};
    until(()=>cut.phase==='recovery',collect);
    frozen(f);
    p.x+=32;
    until(r=>r.started,harmless);
    const rush=e.hazard;
    assert.equal(rush.kind,'bambooCharge');
    assert.equal(rush.c3aArt,'c3a-bamboo-charge');
    assert.ok(Math.abs(rush.angle-Math.atan2(p.y-e.y,p.x-e.x))<1e-8);
    assert.equal(e.bambooRush,rush);
    assert.deepEqual([rush.point.x,rush.point.y],[rush.endX,rush.endY]);
    frozen(f);
    until(()=>rush.phase==='active',harmless);
    assert.equal(e.bambooRush,undefined);
    until(()=>rush.phase==='recovery',collect);
    assert.deepEqual(hits,[16,18]);
    assert.ok(Math.hypot(e.x-rush.endX,e.y-rush.endY)<.001);
    assert.equal(rush.remaining,1.35);
    const stop=[e.x,e.y];
    until(r=>r.finished,harmless);
    assert.deepEqual([e.x,e.y],stop);
    assert.equal(e.bambooAttack,1);
  });
}

test('S3 half opens with spreading roots and follows the new foot lock through a clipped junction',()=>{
  const wall=x=>x>=1430;
  const f=scene(sakura,3,{}, {blocked:wall,escapeBlocked:(x,y,r)=>x+r>=1430,bossVisualFootOffsetY:40});
  f.tick();
  const roots=f.e.hazard;
  assert.ok(roots.marks.length>=2);
  assert.deepEqual(Array.from(roots.marks,m=>m.delay),Array.from(roots.marks,(_,i)=>i*.18));
  f.p.y=520;
  f.until(r=>r.started);
  const rush=f.e.hazard;
  assert.equal(rush.kind,'sakuraRush');
  assert.equal(rush.c3aBeat,'rush');
  assert.equal(rush.y,520);
  assert.ok(rush.endX+32<1430);
  Object.assign(f.p,{x:rush.escapePoint.x,y:rush.escapePoint.y});
  f.until(()=>rush.phase==='recovery',harmless);
  assert.equal(rush.duration,1.35);
  f.until(r=>r.finished,harmless);
  assert.equal(f.e._sakuraFollowup,false);
});

test('S4 boar sees the swept player disk, publishes the exact clipped lane, and honors slow',()=>{
  for (const [side,hit] of [[50,true],[51,false]]) {
    const f=scene(bamboo,0,{}, {escapeBlocked:(x,y,r)=>x+r>=1440,speed:140});
    f.tick();
    const h=f.e.hazard;
    assert.ok(h.endX+52<1440 && h.endX>f.p.x);
    f.p.y+=side;
    let count=0;
    f.until(()=>h.phase==='recovery',r=>{if(r.hit) count++;});
    assert.equal(count,Number(hit));
    assert.ok(Math.abs(h.endX-f.e.x)<.001);
  }
  const slow=scene(bamboo,0,{}, {speed:70});
  slow.tick();
  const h=slow.e.hazard;
  slow.until(()=>h.phase==='recovery');
  assert.ok(Math.abs(h.travelled-h.length*.5)<.01);
});

test('terrain with no walking exit suppresses new strikes, including a blocked second beat',()=>{
  const closed=(x,y,r)=>Math.hypot(x-1370,y-480)+r>43;
  for(const [stage,index] of [[sakura,0],[bamboo,0],[bamboo,2]]) {
    const f=scene(stage,index,{}, {escapeBlocked:closed});
    assert.equal(f.tick().started,false);
    assert.equal(f.e.hazard,undefined);
    assert.ok(f.e.attackCd>0);
  }
  for (const [stage,index] of [[sakura,2],[sakura,3],[bamboo,2]]) {
    const f=scene(stage,index);
    f.tick();
    if(index===2 && stage===sakura) f.until(()=>f.e.hazard.c3aBeat==='roots');
    const h=f.e.hazard;
    f.until(()=>h.phase==='recovery');
    f.options.escapeBlocked=()=>true;
    f.until(r=>r.finished,r=>{harmless(r);assert.equal(r.started,false);});
    assert.equal(f.e.hazard,undefined);
  }
});

test('S4 route solids clip a thin wall and a closed side alley cannot count as an exit',()=>{
  const wall=1301;
  const blocked=(x,y,r,fromX=x)=>Math.min(x,fromX)-r<wall && Math.max(x,fromX)+r>wall;
  const front=scene(bamboo,0,{}, {escapeBlocked:blocked});
  assert.equal(front.tick().started,false);
  // The 52-radius boar fits on this short straight but no 18-radius disk
  // can exit the 50-unit danger capsule at the ends or through the sides.
  const tube=scene(bamboo,0,{}, {escapeBlocked:(x,y,r)=>x-r<1147 || x+r>1453 || Math.abs(y-480)+r>53});
  assert.equal(tube.tick().started,false);
});

test('S3/S4 regular waves, baseline, and the approved bamboo final stay isolated',()=>{
  for (const [stage,index,base] of [[sakura,0,'sakuraRush'],[sakura,2,'sakuraRush'],[bamboo,0,'bambooShoots'],[bamboo,2,'bambooShoots']]) {
    for(const [fields,options] of [[{},{c3aCandidate:false}],[{isClone:true},{}],[{isSummon:true},{}],[{officialWaveBoss:false},{}]]) {
      const f=scene(stage,index,fields,options); f.tick();
      assert.equal(f.e.hazard.kind,base);
      assert.equal(f.e.hazard.c3aArt,undefined);
    }
  }
  for(const [stage,kind] of [[sakura,'sakuraFan'],[bamboo,'bambooCut']]) {
    const f=scene(stage,1);f.tick();assert.equal(f.e.hazard.kind,kind);
  }
  for(const turn of [0,1]) {
    const a=scene(bamboo,3,{bambooAttack:turn}), b=scene(bamboo,3,{bambooAttack:turn},{c3aCandidate:false});
    a.tick(); b.tick();
    assert.equal(JSON.stringify(a.e.hazard),JSON.stringify(b.e.hazard));
    const h=a.e.hazard;
    if(turn===0) assert.equal(h.zones.length,2);
    else {
      a.until(()=>h.strike===5 && h.phase==='recovery');
      assert.equal(h.remaining,1.20);
    }
  }
});

for (const stage of [sakura,bamboo]) {
  test(stage+' delivery freezes the gate finisher and katana can hit during its recovery',()=>{
    const g=loadGame({stage,location:{hostname:'localhost',search:'?dev=1&stageLab=1&stage='+stage}});
    g.start(stage); g.stopSpawns();
    const {x,y}=g.snapshot();
    const template=scene(stage,2).e;
    g.combatScene('katana',[{...template,x:x+170,y,hp:500,max:500}],[],3);
    const boss=g.snapshot().enemies[0], ai=g.env.BOSS_AI, step=ai.step;
    // Supply Sol's DEV switch at the dispatch boundary; the game owns the
    // real delivery state, collision hook, player motion and weapon damage.
    ai.step=(e,p,dt,o)=>step(e,p,dt,{...o,c3aCandidate:true});
    g.setWeaponRank('katana',3); g.setInvulnerability(12);
    const until=condition=>{
      for(let i=0;i<350;i++) { g.update(.016); if(condition()) return; }
      assert.fail('combat deadline '+JSON.stringify(boss.hazard));
    };
    until(()=>boss.hazard?.c3aBeat==='blade' || boss.hazard?.kind==='bambooCharge');
    const h=boss.hazard;
    assert.equal(g.prepareOrder(),true); g.atDestination(); g.update(.016);
    assert.equal(g.snapshot().job.reading,true);
    const before=JSON.stringify(h);
    for(let i=0;i<15;i++) g.update(.016);
    assert.equal(JSON.stringify(h),before);
    g.clearOrders(); g.placeAt(x,y);
    until(()=>h.phase==='recovery');
    const hp=boss.hp, key=boss.x>=x?'r':'l';
    g.armWeapons(); g.setFacingAngle(key==='r'?0:Math.PI); g.tapKey(key);
    until(()=>boss.hp<hp);
    assert.equal(boss.hazard,h);
    assert.equal(h.phase,'recovery');
    assert.ok(g.slashLog.length>0);
  });
}
