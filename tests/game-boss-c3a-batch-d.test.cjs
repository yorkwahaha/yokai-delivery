'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { loadGame } = require('./helpers/game-runtime.cjs');
const ferry='spirit-ferry', yomi='yomi';
const env={};
env.window=env;
vm.createContext(env);
for (const name of ['late-stage-combat','boss-ai']) {
  vm.runInContext(fs.readFileSync(require.resolve('../js/'+name+'.js'),'utf8'),env,{filename:name});
}

function scene(stageId,index=3,fields={},options={}) {
  const attacks=stageId===ferry ? ['soul-splash','spirit-tide','soul-splash','oar-sweep']
    : ['cinder-burst','fault-line','cinder-burst','eclipse'];
  const e={type:'boss',stageId,bossIndex:index,officialWaveBoss:true,gatekeeper:index===2,final:index===3,
    trialBoss:{attack:attacks[index]},x:0,y:0,hp:50,max:100,...fields};
  const p={x:160,y:0};
  const opts={stageId,c3aCandidate:true,blocked:()=>false,escapeBlocked:()=>false,playerWalkSpeed:230,...options};
  const tick=(dt=.016)=>env.BOSS_AI.step(e,p,dt,opts);
  const advance=()=>tick(e.hazard.remaining+.00001);
  const until=predicate=>{
    for(let i=0;i<20;i++) {if(predicate()) return; advance();}
    assert.fail('phase deadline '+JSON.stringify(e.hazard));
  };
  return {e,p,opts,tick,advance,until};
}

for(const stage of [ferry,yomi]) {
  test(stage+' final relocks after its existing half-HP sequence; footprint, one hit and recovery agree',()=>{
    const f=scene(stage),{e,p,tick,until,advance}=f;
    assert.equal(tick().started,true);
    const h=e.hazard;
    assert.deepEqual(Array.from(h.lanes,l=>l.art),stage===ferry ?
      ['oar-sweep','spirit-tide','spirit-tide'] : ['eclipse','eclipse','fault-line']);
    assert.ok(h.lanes.every(l=>!l.c3aArt));
    until(()=>h.index===2 && h.phase==='recovery');
    p.x+=57;
    advance();
    const lane=h.lanes[h.index], lockX=p.x;
    assert.equal(h.index,3); assert.equal(h.phase,'telegraph');
    assert.deepEqual([h.x,h.y,h.art],[lane.x,lane.y,lane.art]);
    assert.equal(lane.c3aArt,stage===ferry?'c3a-ferry-soulfire':'c3a-yomi-blood-moon');
    assert.equal(lane.rx,lane.ry);
    if(stage===ferry) assert.deepEqual([lane.x,lane.y,lane.rx],[lockX,0,62]);
    else assert.deepEqual([lane.x,lane.rx,lane.inner],[lockX-72,108,48]);
    p.x=lane.escapePoint.x; p.y=lane.escapePoint.y;
    assert.equal(advance().hit,null);
    assert.equal(tick().hit,null);
    if(stage===yomi) {
      p.x=lane.x+29; p.y=lane.y;
      assert.equal(tick().hit,null); // inside the safe core including the 18-radius disk
      p.x=lane.x+30; // touches inner edge
    } else {
      p.x=lane.x+81; p.y=lane.y;
      assert.equal(tick().hit,null);
      p.x--;
    }
    assert.equal(tick().hit.damage,stage===ferry?17:18);
    assert.equal(tick().hit,null);
    advance();
    assert.equal(h.remaining,1.35);
    assert.equal(tick(1.22).hit,null);
    assert.equal(e.hazard,h);
    assert.equal(advance().finished,true);
  });
}

test('Ferry buoy leads a full player disk into the two-bank gap, never creates mud, and drops if the gap is blocked',()=>{
  const f=scene(ferry,1); f.tick();
  const h=f.e.hazard, [buoy,wave]=h.lanes;
  assert.equal(buoy.c3aArt,'c3a-ferry-soulfire');
  assert.equal(buoy.rx,34);
  const exit=buoy.escapePoint, [a,b]=wave.zones;
  assert.ok(exit.y-18>a.y+a.ry && exit.y+18<b.y-b.ry);
  Object.assign(f.p,{x:exit.x,y:exit.y});
  while(f.e.hazard) {
    const r=f.advance();
    assert.equal(r.hit,null); assert.equal(r.mudZone,null);
  }
  const blocked=scene(ferry,1,{}, {escapeBlocked:(x,y,r)=>y+r>48});
  blocked.tick();
  assert.deepEqual(Array.from(blocked.e.hazard.lanes,l=>l.art),['spirit-tide']);
  assert.equal(blocked.e.hazard.lanes[0].zones.length,2);
});

test('Ash priestess marks two separate beats at one cross center and can omit the second',()=>{
  for(const closed of [false,true]) {
    const f=scene(yomi,1); f.tick();
    const h=f.e.hazard;
    assert.deepEqual(Array.from(h.lanes,l=>[l.rx,l.ry]),[[215,36],[36,215]]);
    f.until(()=>h.phase==='recovery');
    if(closed) f.opts.escapeBlocked=()=>true;
    else f.p.x+=120;
    const r=f.advance();
    if(closed) assert.equal(r.finished,true);
    else {
      assert.equal(h.index,1); assert.equal(h.phase,'telegraph'); assert.equal(h.x,160);
      f.advance(); assert.equal(f.tick().hit,null);
      f.p.x=h.x+36+18;
      assert.equal(f.tick().hit.damage,17); assert.equal(f.tick().hit,null);
    }
  }
});

test('Sealed floor drops only the finisher, retains a harmless counter window, and never borrows an unreachable exit',()=>{
  for(const stage of [ferry,yomi]) {
    const f=scene(stage); f.tick(); const h=f.e.hazard;
    f.until(()=>h.index===2 && h.phase==='recovery');
    let probes=0;
    f.opts.escapeBlocked=(x,y,r,fromX=x,fromY=y)=>{
      assert.equal(r,18); probes++;
      return Math.max(Math.abs(x-160),Math.abs(fromX-160),Math.abs(y),Math.abs(fromY))+r>44;
    };
    const r=f.advance();
    assert.ok(probes>0); assert.equal(r.hit,null); assert.equal(r.mudZone,null);
    assert.equal(h.phase,'recovery'); assert.equal(h.lanes.length,3);
    assert.ok(Math.abs(h.remaining+.54-1.35)<1e-9);
    assert.equal(f.advance().finished,true);
  }
});

test('Baseline, other stage, non-official bosses, clones, summons, and healthy finals keep their authored lanes',()=>{
  for(const stage of [ferry,yomi]) {
    for(const index of [1,3]) {
      for(const [fields,opts] of [[{},{c3aCandidate:false}],[{},{stageId:'other'}],
        [{officialWaveBoss:false},{}],[{clone:true},{}],[{summon:true},{}],[{bossIndex:0},{}]]) {
        const f=scene(stage,index,fields,opts); f.tick(); const h=f.e.hazard;
        f.until(()=>!f.e.hazard);
        assert.equal(h.lanes.length,index===3?3:1);
        assert.ok(h.lanes.every(l=>!l.playerRadius && !l.c3aArt));
        if(index===1) assert.equal(h.lanes[0].zones.length,2);
      }
    }
    const full=scene(stage,3,{hp:51}); full.tick(); const h=full.e.hazard;
    full.until(()=>!full.e.hazard); assert.equal(h.lanes.length,1);
  }
});

test('Both game loops freeze their final lock for delivery, then accept a katana hit during recovery',()=>{
  for(const stage of [ferry,yomi]) {
    const g=loadGame({stage,location:{hostname:'localhost',search:'?dev=1&stageLab=1&stage='+stage}});
    g.start(stage); g.stopSpawns();
    const {x,y}=g.snapshot();
    g.combatScene('katana',[{...scene(stage).e,x:x+155,y,hp:500,max:1000}],[],3);
    const e=g.snapshot().enemies[0],ai=g.env.BOSS_AI,step=ai.step;
    ai.step=(enemy,p,dt,opts)=>step(enemy,p,dt,{...opts,c3aCandidate:true});
    g.setWeaponRank('katana',3); g.setInvulnerability(14);
    const until=predicate=>{
      for(let i=0;i<550;i++){g.update(.016); if(predicate()) return;}
      assert.fail('game deadline '+JSON.stringify(e.hazard));
    };
    until(()=>e.hazard?.lanes[e.hazard.index].c3aArt);
    assert.equal(g.prepareOrder(),true); g.atDestination(); g.update(.016);
    const before=JSON.stringify(e.hazard);
    assert.equal(g.snapshot().job.reading,true); g.update(.15);
    assert.equal(JSON.stringify(e.hazard),before);
    g.clearOrders(); g.placeAt(x,y);
    const h=e.hazard; until(()=>h.phase==='recovery');
    const hp=e.hp;
    g.armWeapons(); g.setFacingAngle(0); g.tapKey('r');
    until(()=>e.hp<hp);
    assert.equal(e.hazard,h); assert.equal(h.phase,'recovery');
    assert.ok(g.slashLog.length>0);
  }
});
