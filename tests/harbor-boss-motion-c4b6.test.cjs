const test=require('node:test');
const assert=require('node:assert/strict');
const m=require('../js/boss-harbor-motion.js');
const row={move:'tsunami',agent:'grok',frames:8,anchor:[256,480],source:'tsunami.mp4',sha256:'a'.repeat(64),impactFrame:3,recoveryFrame:5};
const boss={umibozu:true,final:true,harborMotion:true};
test('rejects invalid atlas metadata, unknown move or unsafe source names',()=>{
  assert.equal(m.validate({...row,move:'../../x'}),null);
  assert.equal(m.validate({...row,frames:5}),null);
  assert.equal(m.validate({...row,anchor:[-1,1]}),null);
  assert.equal(m.validate({...row,sha256:''}),null);
  assert.equal(m.validate(row).file,'ikari-umibozu__motion__tsunami.webp');
});
test('phase clock holds windup before impact, releases active and recovery frames',()=>{
  const c=m.validate(row);
  for(const [phase,lo,hi] of [['telegraph',0,2],['active',3,4],['recovery',5,7]]){
    for(const u of [0,.25,.75,1]){const i=m.sample(c,{phase,u});assert.ok(i>=lo&&i<=hi);}
  }
});
test('dive clips do not show a standing boss under water, scope is isolated',()=>{
  assert.equal(m.select({...boss,harborMotion:false},0),null);
  // A16 slice36: sealed keeps candidate locomotion only; dive poses unchanged when unsealed
  assert.equal(m.select({...boss,shield:true},1).move,'idle');
  assert.equal(m.select({...boss,shield:true,walking:true},1).move,'walk');
  assert.equal(m.select({...boss,shield:true,hazard:{kind:'harborDive',phase:'stalk',t:.05}},1).move,'idle');
  for(const [phase,move] of [['submerge','submerge'],['stalk','stalk'],['warn','stalk'],['burst','emerge'],['recovery','emerge']]){
    assert.equal(m.select({...boss,hazard:{kind:'harborDive',phase,t:.05}},1).move,move);
  }
  assert.equal(m.frame(boss,1),null,'missing actual clips must not be faked');
  // M6-03-R2: warn is 0.65s; the last 0.25s plays emerge telegraph.
  assert.deepEqual(m.select({...boss,hazard:{kind:'harborDive',phase:'warn',t:.5,warn:.65}},1).phase,'telegraph');
  assert.equal(m.select({...boss,hazard:{kind:'harborDive',phase:'warn',t:.3,warn:.65}},1).move,'stalk');
  assert.equal(m.select({...boss,hazard:{kind:'harborDive',phase:'burst',t:0}},1).phase,'active');
  // Burst presentation spans the full 1.5s, not the former 0.12s flash.
  assert.equal(m.select({...boss,hazard:{kind:'harborDive',phase:'burst',t:.75,burst:1.5}},1).u,.5);
  assert.equal(m.select({...boss,hazard:{kind:'harborDive',phase:'burst',t:1.5,burst:1.5}},1).u,1);
  assert.equal(m.select({...boss,slamRecoverT:.3},1).move,'exhausted');
  assert.equal(m.validate({...row,size:343}).size,343);
});
test('6 frame clips do not read transparent padding; idle loops are bounded',()=>{
  const c=m.validate({...row,frames:6});
  for(let i=0;i<100;i++)assert.ok(m.sample(c,{time:i/7})<6);
  assert.equal(m.sample(c,{u:1}),5);
});
