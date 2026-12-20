const {test} = require("node:test");
const assert = require("node:assert/strict");
const mode = require("../js/dev-mode.js");
require("../js/boss-sakura-princess.js");
const motion = require("../js/boss-sakura-princess-motion.js");
const {box} = require("../js/boss-sakura-guardian-motion.js");

const gate = "?dev=1&hd2d=v08&bossLab=configure&sakuraBoss=";
const location = (query,origin="http://[::1]:8858",path="/") => new URL(origin+path+query);
const boss = {stageId:"sakura-pass",type:"boss",officialWaveBoss:true,bossIndex:1,hp:650};
const manifest = {
  schema:1,status:"IN_GAME_TRIAL_PENDING_USER_REVIEW",openingHeight:455,sourceScale:.44,
  layout:{cell:320,columns:2,atlas:[640,1280],anchor:[160,268]}
};
const source = {
  idle:[[0,.5,.75,1,1.5,2.5,3,3.75],4.041667,[]],
  drift:[[0,.5,1,1.5,2.25,2.5,3,3.75],4.041667,[2,3,4]],
  fan:[[0,.5,.75,1.75,2.75,3.25,3.75,4.5],5.041667,[]],
  blink:[[0,.75,1.25,2.5,3.25,3.75,4.25,4.75],5.041667,[1,2,5,6]]
};
function row(move) {
  const [frameTimes,sourceDuration,excludedFrames] = source[move];
  return {move,frameTimes,sourceDuration,excludedFrames,sha256:"1".repeat(64),
    path:`art/dev-runtime/img/enemies/night-sakura-princess/night-sakura-princess__motion__${move}.webp`};
}
function pose(kind,phase,extra={}) {
  const hazard = {princess:true,kind,phase,t:0,duration:1,...extra};
  return motion.select({...boss,hazard,walking:true},0);
}
function sequence(move, fields) {
  const clip = motion.validate(manifest,row(move));
  return [...new Set(Array.from({length:101},(_,i)=>motion.sample(clip,fields(i/100))))];
}

test("Princess accepts only exact C2 and C3A animation entries and reuses their DEV saves",()=>{
  for (const trial of ["c2","c3a"]) {
    const baseline = location(gate+trial);
    const animated = location(gate+trial+"&sakuraMotion=1");
    assert.equal(mode.sakuraPrincessMotion(animated),true);
    assert.equal(mode.sakuraPrincessMotion(baseline),false);
    assert.equal(mode.sessionKey(animated),mode.sessionKey(baseline));
    assert.notEqual(mode.sessionKey(animated),mode.OFFICIAL_KEY);
    assert.equal(mode.sakuraPrincessMotion(location(`?dev=1&hd2d=v08&sakuraBoss=${trial}&sakuraMotion=1`,
      "http://127.0.0.1:8858","/index.html")),true);
  }
  const c1 = location(gate+"c1&sakuraMotion=1");
  const valid = gate+"c2&sakuraMotion=1";
  assert.equal(mode.sakuraGuardianMotion(c1),true);
  for (const loc of [c1,location(valid+"&dev=1"),location(valid+"&tilt=.6"),location(valid+"&sakuraMotion=1"),
    location(valid,"http://[::1]:8857"),location(valid,"http://[::1]:8858","/docs"),location(valid,"http://192.168.1.2:8858"),
    location(gate+"c3a&sakuraMotion=0"),location("?dev=1&hd2d=v08&sakuraMotion=1")])
    assert.equal(mode.sakuraPrincessMotion(loc),false,loc.href);
});

test("Only a live revealed wave-two Princess selects motion; casting supersedes walking",()=>{
  assert.equal(motion.select(boss,0).move,"idle");
  assert.equal(motion.select({...boss,walking:true},0).move,"drift");
  // A16 slice36: sealed keeps candidate locomotion only
  assert.equal(motion.select({...boss,shield:true,walking:true},0).move,"drift");
  assert.equal(motion.select({...boss,shield:true},0).move,"idle");
  assert.equal(motion.select({...boss,shield:true,freezeT:.1},0),null);
  assert.deepEqual(pose("princessFan","telegraph"),{move:"fan",phase:"telegraph",u:0});
  for (const extra of [{bossIndex:0},{bossIndex:2},{bossIndex:3},{stageId:"rain-port"},{type:"tank"},
    {officialWaveBoss:false},{clone:true},{summon:true},{final:true},{dying:true},{hp:0},
    {revealT:.1},{freezeT:.1},{hazard:{phase:"active"}},{hazard:{princess:true,kind:"princessFan",duration:0}}])
    assert.equal(motion.select({...boss,...extra},0),null);
  assert.equal(motion.frame(boss,0),null);
});

test("Fan and Return share one launch; the immediate return holds follow-through",()=>{
  for (const kind of ["princessFan","princessReturn"]) {
    for (const [phase,want] of [["telegraph",[0,1,2,3,4]],["active",[5,6]],["recovery",[7]]])
      assert.deepEqual(sequence("fan",t=>pose(kind,phase,{t,leg:"out"})),want);
  }
  assert.deepEqual(sequence("fan",t=>pose("princessReturn","active",{t,leg:"return"})),[6]);
});

test("Blink has no body during vanish and only casts after a legal arrival",()=>{
  assert.equal(pose("princessBlink","vanish"),null);
  assert.equal(pose("princessBlink","telegraph"),null);
  assert.deepEqual(pose("princessBlink","recovery"),{move:"idle",time:0});
  for (const [phase,want] of [["telegraph",[0,3]],["active",[4]],["recovery",[7]]])
    assert.deepEqual(sequence("blink",t=>pose("princessBlink",phase,{t,arrived:true})),want);
});

test("Idle and directional drift loop, and every selected glyph keeps the common sole",()=>{
  for (const [move,period,want] of [["idle",3.2,[0,1,2,3,4,5,6,7]],["drift",1.65,[0,1,5,6,7]]]) {
    assert.deepEqual(sequence(move,t=>({time:t*period})),want);
    const clip = motion.validate(manifest,row(move));
    assert.equal(motion.sample(clip,{time:period}),0);
    for (const index of want) {
      const {sx,sy,dx,dy,dw,dh} = box({index,clip},125,44);
      assert.deepEqual([sx,sy],[index%2*320,Math.floor(index/2)*320]);
      assert.equal(dx+dw/2,0);
      assert.ok(Math.abs(dy+dh*268/320-44)<1e-10);
      if (index===0) assert.ok(Math.abs(dh*clip.openingHeight/320-125)<1e-10);
    }
  }
});

test("Atlas validation fails closed on invalid geometry, source timing and clip routes",()=>{
  const blink = row("blink");
  for (const invalid of [{...blink,excludedFrames:[]},{...blink,sourceDuration:4},
    {...blink,frameTimes:[0,1,2,3,3,5,6,7]},{...blink,move:"walk"},{...blink,path:"/assets/blink.webp"},
    {...blink,sha256:"abc"}])
    assert.equal(motion.validate(manifest,invalid),null);
  assert.equal(motion.validate({...manifest,layout:{...manifest.layout,anchor:[160,200]}},blink),null);
});
