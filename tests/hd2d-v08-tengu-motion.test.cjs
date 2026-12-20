const {test} = require("node:test");
const assert = require("node:assert/strict");
const mode = require("../js/dev-mode.js");
require("../js/boss-ai.js");
const tengu = require("../js/boss-sakura-tengu.js");
const motion = require("../js/boss-sakura-tengu-motion.js");
const {box} = require("../js/boss-sakura-guardian-motion.js");
const source = {
  idle:[[0,.5,1.5,2,2.25,2.75,3.25,3.75],[]],
  chase:[[0,.75,1,1.25,1.75,2.25,3,3.75],[4,5]],
  fan:[[0,.75,1.25,1.75,2.25,2.75,3,3.75],[3,5]]
};
const manifest = {
  schema:1,status:"IN_GAME_TRIAL_PENDING_USER_REVIEW",openingHeight:211,
  layout:{cell:320,columns:2,atlas:[640,1280],anchor:[160,252]},
  clips:Object.entries(source).map(([move,[frameTimes,excludedFrames]])=>({
    move,frameTimes,excludedFrames,sourceDuration:4.041667,sourceImpactFrame:6,sourceRecoveryFrame:7,
    path:`art/dev-runtime/img/enemies/sakura-tengu/sakura-tengu__motion__${move}.webp`,sha256:"1".repeat(64)
  }))
};
const clip = move => motion.validate(manifest,manifest.clips.find(row=>row.move===move));
const boss = {x:0,y:0,stageId:"sakura-pass",type:"boss",officialWaveBoss:true,bossIndex:3,final:true,hp:1400,max:1400};
const player = {x:105,y:0};
const params = {stageId:"sakura-pass",sakuraTengu:true,escapeBlocked:()=>false,
  strikeClear:()=>true,playerSpeed:200,runBounds:{x0:-800,y0:-800,x1:800,y1:800}};

test("Tengu motion requires the exact C3A loopback route and keeps its save",()=>{
  const query = "?dev=1&hd2d=v08&sakuraBoss=c3a";
  const at = (search,host="[::1]:8858",path="/") => new URL("http://"+host+path+search);
  const entry = query+"&sakuraMotion=1";
  assert.equal(mode.sakuraTenguMotion(at(entry)),true);
  assert.equal(mode.sakuraTenguMotion(at(entry+"&bossLab=configure","127.0.0.1:8858","/index.html")),true);
  assert.equal(mode.sessionKey(at(entry)),mode.sessionKey(at(query)));
  for (const loc of [at(query),at(entry.replace("c3a","c1")),at(entry.replace("c3a","c2")),
    at(entry.replace("&sakuraBoss=c3a","")),at(entry+"&sakuraMotion=1"),at(entry.replace("Motion=1","Motion=0")),
    at(entry+"&stage=sakura-pass"),at(entry,"[::1]:8857"),at(entry,"192.168.0.3:8858"),at(entry,undefined,"/docs/")])
    assert.equal(mode.sakuraTenguMotion(loc),false,loc.href);
});

test("Tengu art only selects for the revealed living final wave, with the shared B3R2 sole",()=>{
  assert.equal(motion.select(boss,0).move,"idle");
  assert.equal(motion.select({...boss,walking:true},0).move,"chase");
  // A16 slice36: sealed keeps candidate locomotion only
  assert.equal(motion.select({...boss,shield:true,walking:true},0).move,"chase");
  assert.equal(motion.select({...boss,shield:true},0).move,"idle");
  assert.equal(motion.select({...boss,shield:true,freezeT:.2},0),null);
  for (const fields of [{stageId:"rain-port"},{bossIndex:2},{officialWaveBoss:false},{final:false},{clone:true},
    {summon:true},{revealT:.2},{freezeT:.2},{dying:true},{hp:0},{hazard:{kind:"sakuraRush"}}])
    assert.equal(motion.select({...boss,...fields},0),null);
  assert.equal(motion.frame(boss,0),null);
  for (const [move,period,want] of [["idle",3.2,[0,1,2,3,4,5,6,7]],["chase",1.55,[0,1,2,3,6,7]]]) {
    const c = clip(move);
    const indexes = [...new Set(Array.from({length:160},(_,i)=>motion.sample(c,{time:i/160*period})))];
    assert.deepEqual(indexes,want);
    assert.equal(motion.sample(c,{time:period}),0);
    const {dx,dy,dw,dh} = box({index:0,clip:c},125,44);
    assert.equal(dx+dw/2,0);
    assert.ok(Math.abs(dy+dh*c.anchor[1]/320-44)<1e-10);
    assert.ok(Math.abs(dh*c.openingHeight/320-125)<1e-10);
  }
});

test("Sweep goes from the .18 second warning-free windup to the launch pose on impact",()=>{
  const e = {...boss};
  const options = {...params,tenguMove:"tenguSweep"};
  const c = clip("fan");
  const seen = [];
  assert.deepEqual(tengu.step(e,player,.01,options),{hit:null,started:true,finished:false,warning:false,impact:false});
  for (let i=0;i<18;i++) {
    seen.push(motion.sample(c,motion.select(e,0)));
    const result = tengu.step(e,player,.01,options);
    assert.equal(result.impact,i===17);
    if (result.impact) assert.equal(result.hit.damage,10);
  }
  assert.deepEqual([...new Set(seen)],[0,1,2,4]);
  assert.equal(motion.sample(c,motion.select(e,0)),6);
  tengu.step(e,player,.16,options);
  assert.equal(motion.sample(c,motion.select(e,0)),7);
});

for (const count of [3,5]) test(`Combo aligns ${count} launch poses with real beats and holds the last until recovery`,()=>{
  const e = {...boss,hp:count===3?1400:700};
  const options = {...params,tenguMove:"tenguCombo"};
  const c = clip("fan");
  const launches = [], pending = [];
  let warnings = 0, overlap = false;
  for (let i=0;i<420;i++) {
    const result = tengu.step(e,player,.01,options);
    warnings += Number(result.warning);
    if (e.hazard?.phase === "recovery") break;
    const h = e.hazard;
    const index = motion.sample(c,motion.select(e,i/100));
    if (result.impact) {
      assert.equal(index,6);
      assert.equal(h.shots.at(-1).beat,launches.length);
      launches.push(i);
      overlap ||= h.shots.length>1;
    } else if (h.phase==="active" && h.nextBeat < count && index!==6) {
      pending.push(h.nextBeat);
    } else if (h.phase==="active" && h.nextBeat===count) {
      assert.ok(h.shots.length);
      assert.equal(index,6);
    }
  }
  assert.equal(warnings,1);
  assert.equal(launches.length,count);
  assert.deepEqual(launches.slice(1).map((t,i)=>t-launches[i]),Array(count-1).fill(40));
  assert.deepEqual([...new Set(pending)],Array.from({length:count-1},(_,i)=>i+1));
  assert.ok(overlap);
  assert.equal(e.hazard.phase,"recovery");
  assert.deepEqual(e.hazard.shots,[]);
  assert.equal(motion.sample(c,motion.select(e,0)),7);
});

test("Tengu atlas validation rejects broken geometry, frame lists and routes",()=>{
  const fan = manifest.clips.find(row=>row.move==="fan");
  assert.ok(clip("fan"));
  for (const row of [{...fan,excludedFrames:[]},{...fan,sourceDuration:3},
    {...fan,sourceImpactFrame:4},{...fan,frameTimes:[0,1,1,2,3,4,5,6]},
    {...fan,path:"assets/img/fan.webp"},{...fan,sha256:"abc"}])
    assert.equal(motion.validate(manifest,row),null);
  assert.equal(motion.validate({...manifest,openingHeight:319},fan),null);
});
