const {test} = require("node:test");
const assert = require("node:assert/strict");
const mode = require("../js/dev-mode.js");
const ai = require("../js/boss-ai.js");
const guardian = require("../js/boss-sakura-guardian.js");

const stage = "sakura-pass";
const player = (x=105,y=0) => ({x,y});
const boss = (bossIndex=0,extra={}) => ({
  x:0,y:0,stageId:stage,type:"boss",officialWaveBoss:true,bossIndex,
  hp:300,max:300,final:bossIndex===3,...extra
});
const options = (guardianMove,extra={}) => ({
  stageId:stage,sakuraGuardian:true,guardianMove,escapeBlocked:()=>false,
  playerWalkSpeed:230,...extra
});
const tick = (e,p,o,dt=1/60) => ai.step(e,p,dt,o);
function until(e,p,o,where,dt=1/60) {
  const hits = [];
  let time=0;
  while (!where() && time<8) {
    const result = tick(e,p,o,dt);
    if (result.hit) hits.push(result.hit);
    time+=dt;
  }
  assert.ok(where(),"phase transition took more than 8 seconds");
  return {time,hits};
}

test("C1 gate admits only exact loopback v08 URLs and retains the v08 progress namespace",()=>{
  const loc = (query,host="127.0.0.1:8858") => new URL(`http://${host}/?${query}`);
  const run = "dev=1&hd2d=v08&sakuraBoss=c1";
  for (const host of ["127.0.0.1:8858","localhost:8858","[::1]:8858"]) {
    for (const lab of ["","&bossLab=configure"]) {
      const url = loc(run+lab,host);
      assert.ok(mode.sakuraGuardianTrial(url));
      assert.equal(mode.hd2dLabVersion(url),"v08");
      assert.equal(mode.isUniversalBossLab(url),!!lab);
      assert.equal(mode.sessionKey(url),"yokai-hd2d-v08-sakura-pass-v1");
      assert.ok(mode.usesStandardRules(url));
    }
  }
  const baseline = "dev=1&hd2d=v08";
  assert.equal(mode.hd2dLabVersion(loc(baseline)),"v08");
  assert.equal(mode.isUniversalBossLab(loc(baseline+"&bossLab=configure")),true);
  for (const url of [
    loc(run,"192.168.1.2:8858"),loc(run,"127.0.0.1:8857"),loc(run,"example.com:8858"),
    loc(run+"&dev=1"),loc(run+"&sakuraBoss=c1"),loc(run+"&bossLab=configure&bossLab=configure"),
    loc(run+"&hd2d=v08"),loc(run+"&stage=rain-port"),loc(run+"&bossLab=1"),loc(run+"&tilt=.60"),
    loc("hd2d=v08&sakuraBoss=c1"),loc(baseline+"&sakuraBoss=c2"),loc(baseline)
  ]) assert.equal(mode.sakuraGuardianTrial(url),false,url.href);
});

test("only official guardian waves rotate C1 moves even at 1 HP; legacy move pools keep their order",()=>{
  const p=player();
  for (const index of [0,2]) {
    const e=boss(index,{hp:1});
    for (const kind of [...Object.keys(guardian.moves),...Object.keys(guardian.moves)]) {
      assert.ok(ai.start(e,p,options()));
      assert.equal(e.hazard.kind,kind);
      assert.equal(e.hazard.returning,index===2);
      assert.equal(e.hazard.rage,undefined);
      delete e.hazard;
    }
  }
  for (const [index,kinds] of [
    [0,["sakuraRush","sakuraFan","sakuraBloom"]],[1,["sakuraFan","sakuraBloom","sakuraRush"]],
    [2,["sakuraRush","sakuraBloom","sakuraFan"]],[3,["sakuraRush","sakuraBloom","sakuraFan"]]
  ]) {
    const e=boss(index);
    for (const kind of kinds) {
      assert.ok(ai.start(e,p,options("guardianSweep",{sakuraGuardian:index===1 || index===3})));
      assert.equal(e.hazard.kind,kind);
      delete e.hazard;
    }
  }
  for (const extra of [{stageId:"rain-port"},{officialWaveBoss:false},{clone:true},{summon:true},{final:true}])
    assert.equal(guardian.enabled(boss(0,extra),options()),false);
  const tail=boss(3,{hp:1});
  assert.ok(ai.start(tail,p,options("guardianSweep")));
  assert.equal(tail.hazard.rage,true);
  assert.equal(tail.hazard.speed,940);
});

for (const index of [0,2]) test(`ground roots lock sequential footprints at wave ${index+1} and hit once per cast`,()=>{
  const e=boss(index), p=player(), o=options("guardianRoots");
  assert.ok(ai.start(e,p,o));
  const h=e.hazard, planned=index===0?2:3;
  const original=h.shapes[0];
  p.x+=76;
  assert.equal(h.shapes[0].x,105);
  assert.deepEqual(until(e,p,o,()=>h.phase==="active").hits,[]);
  const firstFollow = until(e,p,o,()=>h.beat===1);
  assert.deepEqual(firstFollow.hits,[]);
  assert.equal(h.shapes[0].x,p.x);
  assert.equal(original.x,105);
  const hits=until(e,p,o,()=>h.phase==="recovery").hits;
  assert.equal(h.beat,planned-1);
  assert.deepEqual(hits,[{kind:"guardianRoots",damage:16}]);
  assert.equal(h.duration,1.45);
  assert.deepEqual(until(e,p,o,()=>!e.hazard).hits,[]);
});

test("root escape is swept through terrain and impossible locks or out-of-range chains recover safely",()=>{
  const p=player(), e=boss(), boxed=(x,y)=>Math.hypot(x-p.x,y-p.y)>18;
  assert.equal(ai.start(e,p,options("guardianRoots",{escapeBlocked:boxed})),false);
  assert.equal(e.hazard,undefined);
  const o=options("guardianRoots");
  assert.ok(ai.start(e,p,o));
  const h=e.hazard;
  p.x=450;
  assert.deepEqual(until(e,p,o,()=>h.phase==="recovery").hits,[]);
  assert.equal(h.beat,0);
});

test("radial paths leave a reachable wedge and share their entire warned hit footprint",()=>{
  for (const [index,count] of [[0,5],[2,7]]) {
    const p=player(177), e=boss(index), o=options("guardianSpread");
    assert.ok(ai.start(e,p,o));
    const h=e.hazard;
    assert.equal(h.shapes.length,count);
    assert.ok(h.shapes.some(s=>guardian.covers(s,p)),"initial aimed lane");
    assert.ok(h.escapePoint.distance>0 && h.escapePoint.distance<=230*(h.duration-.14)+1);
    assert.ok(h.shapes.every(s=>!guardian.covers(s,h.escapePoint)));
    assert.deepEqual(until(e,h.escapePoint,o,()=>h.phase==="active").hits,[]);
    const danger=h.shapes[0];
    assert.deepEqual(tick(e,danger,o).hit,{kind:"guardianSpread",damage:16});
    assert.deepEqual(until(e,h.shapes[2],o,()=>h.phase==="recovery").hits,[]);
    assert.equal(h.duration,1.60);
  }
});

test("radial capsules terminate before buildings and cannot hit beyond the painted ends",()=>{
  const p=player(100), e=boss(2);
  const wall=(x,y,r,fromX=x)=>Math.max(x,fromX)+r>174 && Math.min(x,fromX)-r<188;
  const o=options("guardianSpread",{escapeBlocked:wall});
  assert.ok(ai.start(e,p,o));
  const h=e.hazard;
  const front=h.shapes.find(s=>Math.abs(Math.sin(s.angle))<1e-6 && Math.cos(s.angle)>.9);
  assert.ok(front.length<288);
  assert.ok(front.x+front.length+front.r<=174);
  const behind=player(210);
  assert.ok(h.shapes.every(s=>!guardian.covers(s,behind)));
  assert.deepEqual(until(e,behind,o,()=>h.phase==="recovery").hits,[]);
});

test("sweep doubles diameter to 576 with a locked circular footprint, terrain occlusion, stable recovery and one radial knock",()=>{
  const p=player(), o=options("guardianSweep"), e=boss();
  assert.equal(ai.start(e,player(125),o),false);
  const wall=(x,y,r,fromX=x)=>Math.max(x,fromX)>48 && Math.min(x,fromX)<55;
  assert.equal(ai.start(e,p,{...o,escapeBlocked:wall}),false);
  assert.ok(ai.start(e,p,o));
  const h=e.hazard;
  assert.deepEqual(h.shapes,[{x:0,y:0,type:"circle",r:288}]);
  assert.equal(h.reach,288);
  assert.ok(h.escapePoint.distance<=230*(h.duration-.14)+1);
  assert.ok(!guardian.covers(h.shapes[0],h.escapePoint,8));
  for(const [x,y] of [[288,0],[-288,0],[0,288],[0,-288]]) assert.ok(guardian.covers(h.shapes[0],{x,y}));
  assert.ok(!guardian.covers(h.shapes[0],player(289)));
  assert.deepEqual(until(e,h.escapePoint,o,()=>h.phase==="active").hits,[]);
  assert.equal(tick(e,p,{...o,escapeBlocked:wall}).hit,null);
  assert.deepEqual(tick(e,player(-280),o).hit,{kind:"guardianSweep",damage:18,knock:{dx:-1,dy:Math.sin(Math.PI),remaining:96,duration:.24}});
  assert.deepEqual(until(e,p,o,()=>h.phase==="recovery").hits,[]);
  assert.deepEqual([e.x,e.y,h.duration],[0,0,1.65]);
  assert.deepEqual(until(e,p,o,()=>!e.hazard).hits,[]);
  assert.equal(e.attackCd,.70);
});

test("doubled sweep has a reachable exit even near the boss center at normal walk speed",()=>{
  for(const index of [0,2]){
    const e=boss(index),p=player(0),o=options("guardianSweep");
    assert.ok(ai.start(e,p,o));
    assert.ok(e.hazard.duration>=1.35 && e.hazard.duration<=1.59+1e-9);
    assert.ok(!guardian.covers(e.hazard.shapes[0],e.hazard.escapePoint,8));
    assert.deepEqual(until(e,e.hazard.escapePoint,o,()=>e.hazard.phase==="active").hits,[]);
  }
});

for (const kind of Object.keys(guardian.moves)) test(`${kind} respects pause, quiz seal and frame rate`,()=>{
  const frames=[];
  for (const hz of [30,60,120]) {
    const e=boss(2,{shield:true}), p=player(), o=options(kind);
    assert.equal(ai.start(e,p,o),false);
    assert.equal(tick(e,p,o).hit,null);
    assert.equal(e.hazard,undefined);
    e.shield=false;
    assert.equal(tick(e,p,{...o,playerForcedMove:true}).started,false);
    assert.ok(ai.start(e,p,o));
    const h=e.hazard;
    assert.equal(tick(e,p,{...o,paused:true},4).hit,null);
    assert.deepEqual([h.t,h.phase],[0,"telegraph"]);
    const run=until(e,p,o,()=>!e.hazard,1/hz);
    assert.deepEqual(run.hits.map(hit=>hit.damage),[kind==="guardianSweep"?18:16]);
    frames.push(run.time);
  }
  assert.ok(Math.max(...frames)-Math.min(...frames)<.20,frames.join(", "));
});
