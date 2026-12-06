'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const world = { URLSearchParams };
world.window = world;
vm.createContext(world);
for (const name of ['dev-mode', 'game-combat-math','boss-roster-trial', 'kyoto-scene-art', 'snow-temple-art', 'late-stage-art',
  'bamboo-combat', 'kyoto-procession', 'snow-temple-combat', 'late-stage-combat', 'c3a-v2-rain-port', 'boss-ai']) {
  vm.runInContext(fs.readFileSync(require.resolve('../js/' + name + '.js'), 'utf8'), world, {filename: name});
}
const featured = { 'rain-port':1, 'bamboo-maze':1, 'hyakki-kyoto':0, 'snow-temple':1, 'spirit-ferry':3, yomi:2 };
function fight(stage, index, options = {}, fields = {}) {
  const roster = world.BOSS_ROSTER_TRIAL.wave(stage, index) ||
    (stage === 'hyakki-kyoto' ? world.KYOTO_SCENE_ART : stage === 'snow-temple' ? world.SNOW_TEMPLE_ART :
      world.LATE_STAGE_ART.forStage(stage)).bossWave(index);
  const boss = {type:'boss', stageId:stage, bossIndex:index, trialBoss:roster, officialWaveBoss:true,
    final:index === 3, gatekeeper:index === 2, x:0, y:0, hp:50, max:100, ...fields};
  const p = {x:160, y:0};
  const opts = {stageId:stage, c3aCandidate:true, c3aBossVersion:'v2', bambooC3a:true,
    blocked:()=>false, escapeBlocked:()=>false, playerWalkSpeed:230, ...options};
  const tick = (dt=.025) => world.BOSS_AI.step(boss, p, dt, opts);
  const until = predicate => {
    for (let frame=0;frame<420;frame++) {
      const result = tick();
      if (predicate(result)) return result;
    }
    assert.fail('Phase timeout: ' + JSON.stringify(boss.hazard));
  };
  return {boss, p, opts, tick, until};
}
function castTrace(f) {
  const trace = [];
  f.until(result => {
    const h = f.boss.hazard;
    if (h) {
      const state = JSON.stringify([h.kind,h.phase,h.index,h.strike,h.nightTownBeat,h.sweepPass,
        h.zones,h.lanes?.[h.index],h.vortexes?.length,h.remaining,h.duration,h.length,
        f.boss.x,f.boss.y,result.hit]);
      trace.push(state);
    }
    return result.finished;
  });
  assert.ok(trace.length > 1);
  return trace;
}
for (const [stage,index] of Object.entries(featured)) {
  test(stage + ' native module changes only its selected V2 encounter', () => {
    const v1 = {c3aBossVersion:'1'};
    const baseline = {c3aCandidate:false, c3aBossVersion:'baseline'};
    assert.notDeepEqual(castTrace(fight(stage,index)), castTrace(fight(stage,index,v1)));
    assert.deepEqual(castTrace(fight(stage,index,{c3aCandidate:false})), castTrace(fight(stage,index,baseline)));
    assert.deepEqual(castTrace(fight(stage,index,{}, {isClone:true})), castTrace(fight(stage,index,v1,{isClone:true})));
    for (let wave=0;wave<4;wave++) {
      const sealed = fight(stage,wave,{}, {shield:true});
      assert.equal(sealed.tick().started,false);
      assert.equal(sealed.boss.hazard,undefined);
      if (wave !== index) assert.deepEqual(castTrace(fight(stage,wave)),castTrace(fight(stage,wave,v1)));
    }
  });
}
test('S2 fixed paired columns keep a continuous inward path through both ranks', () => {
  const f = fight('rain-port',1);
  f.tick();
  const h = f.boss.hazard;
  assert.deepEqual(Array.from(h.vortexes,v=>[Math.round(v.x),Math.round(v.y)]),
    [[160,0],[94,88],[94,-88],[15,88],[15,-88]]);
  Object.assign(f.p,{x:85,y:0});
  const points = h.vortexes.map(v=>[v.x,v.y]);
  f.until(result=>{ assert.equal(result.hit,null); return result.finished; });
  assert.deepEqual(h.vortexes.map(v=>[v.x,v.y]),points);
  assert.equal(fight('rain-port',1,{escapeBlocked:()=>true}).tick().started,false);
});
test('S4 ink gate closes the original safe seam after a fresh warning', () => {
  const f = fight('bamboo-maze',1);
  f.tick();
  const h = f.boss.hazard;
  assert.equal(h.zones.length,2);
  f.p.y=h.seam.y;
  f.until(result=>{ assert.equal(result.hit,null); return h.zones.length===1; });
  assert.equal(h.phase,'telegraph');
  assert.equal(h.zones[0].y,f.p.y);
  f.until(r=>r.hit?.damage===16);
  f.until(r=>{ assert.equal(r.hit,null); return r.finished; });
  const boxed = fight('bamboo-maze',1,{escapeBlocked:()=>true});
  assert.equal(boxed.tick().started,false);
});
test('S4 approved final casts at both HP levels preserve cut and five-shoot traces', () => {
  for (const hp of [50,100]) for (const bambooAttack of [0,1]) {
    const fields={hp,bambooAttack};
    assert.deepEqual(castTrace(fight('bamboo-maze',3,{},fields)),
      castTrace(fight('bamboo-maze',3,{c3aBossVersion:'1'},fields)));
  }
});
test('S5 four drum echoes let the player return to the first lock', () => {
  const f = fight('hyakki-kyoto',0);
  f.tick();
  const h = f.boss.hazard;
  f.p.x+=90;
  f.until(r=>{ assert.equal(r.hit,null); return h.index===1; });
  assert.equal(h.lanes[1].zones.length,4);
  f.p.x-=90;
  f.until(r=>{ assert.equal(r.hit,null); return h.phase==='active'; });
  assert.equal(f.tick().hit,null);
  f.p.y+=134;
  assert.equal(f.tick().hit.damage,15);
  assert.equal(f.tick().hit,null);
});
test('S5 half-final retains its terrain check and counter window at both V2 entrances', () => {
  try {
    for (const entry of ['bossLab=1','c3aRun=1']) {
      world.location = {hostname:'127.0.0.1',search:'?stage=hyakki-kyoto&stageLab=1&dev=1&c3a=v2&'+entry};
      const f=fight('hyakki-kyoto',3);
      f.tick();
      const h=f.boss.hazard;
      f.until(()=>h.index===2);
      assert.equal(h.lanes[2].extraRecovery,.70);
      const trapped=fight('hyakki-kyoto',3,{blocked:()=>true});
      trapped.tick();
      trapped.until(r=>{assert.ok((trapped.boss.hazard?.index || 0)<2);return r.finished;});
    }
  } finally { delete world.location; }
});
test('S6 calm eye has an actual safe interior; moving across the wind locks a perpendicular lane', () => {
  const still = fight('snow-temple',1);
  still.tick();
  const h=still.boss.hazard;
  still.until(()=>h.phase==='active');
  still.p.x+=45;
  assert.equal(still.tick().hit,null);
  still.p.x++;
  assert.equal(still.tick().hit.damage,16);
  const moving = fight('snow-temple',1,{}, {_prevPX:158,_prevPY:0});
  moving.tick();
  const lane=moving.boss.hazard.lanes[0];
  assert.ok(lane.x>moving.p.x && lane.ry>lane.rx);
  moving.p.y+=52;
  assert.equal(lane.y,0);
});
test('S7 half HP moves the ford to the opposite bank; attempts recheck terrain at each warning', () => {
  const f=fight('spirit-ferry',3);
  f.tick();
  const h=f.boss.hazard;
  assert.deepEqual(Array.from(h.lanes.slice(1),l=>l.fordY),[64,-64]);
  f.until(()=>h.index===1);
  f.p.y=64;
  f.until(r=>{ assert.equal(r.hit,null); return h.index===2; });
  f.p.y=-64;
  f.until(r=>{ assert.equal(r.hit,null); return r.finished; });
  const boxed=fight('spirit-ferry',3);
  boxed.tick(); boxed.opts.escapeBlocked=()=>true;
  boxed.until(r=>{ assert.equal(boxed.boss.hazard?.index || 0,0); return r.finished; });
  const full=fight('spirit-ferry',3,{}, {hp:100});
  full.tick();
  assert.equal(full.boss.hazard.lanes.length,2);
});
test('S8 two half coils leave the center safe, then one stationary bite resolves there', () => {
  for (const version of ['baseline','1']) {
    const old = fight('yomi',2,{c3aBossVersion:version,c3aCandidate:version==='1'});
    old.tick();
    assert.deepEqual(Array.from(old.boss.hazard.lanes,l=>l.x),[160,246,332,418]);
  }
  const f=fight('yomi',2);
  f.tick();
  const h=f.boss.hazard;
  assert.deepEqual(Array.from(h.lanes,l=>l.zones?.length || 1),[3,3,1]);
  f.until(r=>{ assert.equal(r.hit,null); return h.index===2; });
  assert.equal(h.phase,'telegraph');
  assert.equal(h.lanes[2].x,f.p.x);
  f.until(r=>r.hit?.damage===16);
  f.until(r=>{assert.equal(r.hit,null);return r.finished;});
});
test('combined BOSS_AI dispatches six native casts, seventeen signatures, and the approved Bamboo final', () => {
  const file = require.resolve('../js/c3a-v2-signature.js');
  vm.runInContext(fs.readFileSync(file,'utf8'),world,{filename:file});
  try {
    for (const [stage,index] of Object.entries(featured)) for (let wave=0;wave<4;wave++) {
      const f = fight(stage,wave);
      assert.equal(f.tick().started,true,stage+' W'+(wave+1));
      const h=f.boss.hazard;
      const approved=stage==='bamboo-maze' && wave===3;
      assert.equal(h.kind==='c3aSignature',wave!==index && !approved);
      assert.equal(h.c3aV2Art || null,world.C3A_V2_SIGNATURE.mediaForStage(stage)[wave]);
      assert.equal(fight(stage,wave,{}, {shield:true}).tick().started,false);
    }
  } finally { delete world.C3A_V2_SIGNATURE; }
});
