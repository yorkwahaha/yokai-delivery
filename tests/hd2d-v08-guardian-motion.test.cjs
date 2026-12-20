const {test} = require("node:test");
const assert = require("node:assert/strict");
const mode = require("../js/dev-mode.js");
require("../js/boss-sakura-guardian.js");
const motion = require("../js/boss-sakura-guardian-motion.js");

const query = "?dev=1&hd2d=v08&sakuraBoss=";
const url = (search,origin="http://127.0.0.1:8858",path="/") => new URL(origin+path+search);
const guardian = {stageId:"sakura-pass",type:"boss",officialWaveBoss:true,bossIndex:0,hp:300};

test("Guardian motion is an exact opt-in for all three loopback candidates and uses their saves",()=>{
  for (const id of ["c1","c2","c3a"]) for (const lab of ["","&bossLab=configure"]) {
    const baseline = url(query+id+lab);
    assert.equal(mode.sakuraGuardianMotion(baseline),false);
    for (const origin of ["http://127.0.0.1:8858","http://localhost:8858","http://[::1]:8858"]) {
      const motionURL = url(query+id+lab+"&sakuraMotion=1",origin,"/index.html");
      assert.equal(mode.sakuraBossTrial(motionURL),id);
      assert.equal(mode.sakuraGuardianMotion(motionURL),true);
      assert.equal(mode.isUniversalBossLab(motionURL),!!lab);
      assert.equal(mode.sessionKey(motionURL),mode.sessionKey(baseline));
      assert.notEqual(mode.sessionKey(motionURL),mode.OFFICIAL_KEY);
    }
  }
});

test("Guardian motion gate rejects ambiguous params, other ports and unauthorized entries",()=>{
  const base = query+"c1&sakuraMotion=1";
  for (const loc of [
    url(base,"http://192.168.1.5:8858"),url(base,"http://127.0.0.1:8857"),
    url(base,undefined,"/docs/"),url(base+"&sakuraMotion=1"),url(base+"&dev=1"),
    url(base+"&sakuraBoss=c1"),url(base+"&hd2d=v08"),url(base+"&bossLab=1"),url(base+"&tilt=.60"),
    url(query+"c1&sakuraMotion=0"),url("?dev=1&hd2d=v08&sakuraMotion=1"),url("?sakuraMotion=1")
  ]) assert.equal(mode.sakuraGuardianMotion(loc),false,loc.href);
});

const atlas = {
  schema:1,status:"IN_GAME_TRIAL_PENDING_USER_REVIEW",openingHeight:525,sourceScale:.4,
  layout:{cell:320,columns:2,atlas:[640,1280],anchor:[160,244]}
};
const timing = {
  idle:[0,.5,1,1.5,2.25,2.75,3.25,3.75],
  walk:[0,.5,.75,1.25,2,2.5,3,3.75],
  "root-burst":[0,.5,.75,1,1.25,1.75,2,2.5],
  "root-spread":[0,.75,1,1.25,1.75,2.25,2.75,3.25],
  "wood-slam":[0,1.75,2.417,2.917,3.083,3.25,4,4.5]
};
function row(move) {
  return {
    move,path:`art/dev-runtime/img/enemies/ancient-sakura-guardian/ancient-sakura-guardian__motion__${move}.webp`,
    sourceDuration:["walk","idle"].includes(move)?4.041667:5.041667,frameTimes:timing[move],sha256:"1".repeat(64),
    impactFrame:{"root-burst":3,"root-spread":4,"wood-slam":5,idle:3,walk:2}[move],
    recoveryFrame:move==="wood-slam"?6:7,excludedFrames:move==="wood-slam"?[6]:[]
  };
}

test("only living official Guardians have a selection, with casting taking priority over locomotion",()=>{
  assert.equal(motion.select(guardian,0).move,"idle");
  assert.equal(motion.select({...guardian,bossIndex:2,walking:true},1).move,"walk");
  // A16 slice36: sealed keeps candidate locomotion only
  assert.equal(motion.select({...guardian,shield:true,walking:true},1).move,"walk");
  assert.equal(motion.select({...guardian,shield:true},0).move,"idle");
  assert.equal(motion.select({...guardian,shield:true,freezeT:.1},0),null);
  const h={guardian:true,kind:"guardianRoots",phase:"active",beat:1,t:0,duration:.24};
  assert.deepEqual(motion.select({...guardian,walking:true,hazard:h},2),{move:"root-burst",phase:"active",beat:1,u:0});
  for (const extra of [
    {bossIndex:1},{bossIndex:3},{stageId:"rain-port"},{clone:true},{summon:true},{officialWaveBoss:false},{final:true},
    {dying:true},{hp:0},{revealT:.1},{freezeT:.1},{hazard:{...h,guardian:false}}
  ]) assert.equal(motion.select({...guardian,...extra},0),null);
  assert.equal(motion.frame(guardian,0),null);
});

test("clip validation rejects unordered source frames, bad geometry and unexpected filenames",()=>{
  const slam = row("wood-slam");
  assert.ok(motion.validate(atlas,slam));
  for (const invalid of [
    {...slam,frameTimes:[0,1,2,3,4,4,5,6]},{...slam,excludedFrames:[]},
    {...slam,path:"https://example.test/outside.webp"},{...slam,sha256:""},{...slam,sourceDuration:4.5}
  ]) assert.equal(motion.validate(atlas,invalid),null);
  assert.equal(motion.validate({...atlas,layout:{...atlas.layout,anchor:[320,244]}},slam),null);
});

test("samples nonuniform film time, synchronizes each impact and skips the smoky recovery frame",()=>{
  const expected = {
    "root-burst":[[[0,3,7],[4,6,7],[0,3,7]],[[0,1,2],[4,5],[0,1,2]]],
    "root-spread":[[[0,4,7]],[[0,1,2,3]]],
    "wood-slam":[[[0,5,7]],[[0,1,2,3,4]]]
  };
  for (const [move,[beats,anticipation]] of Object.entries(expected)) {
    const clip = motion.validate(atlas,row(move));
    for (const [beat,frames] of beats.entries()) {
      const phases = ["telegraph","active","recovery"];
      assert.deepEqual(phases.map(phase=>motion.sample(clip,{move,phase,beat,u:0})),frames);
      const sequence = Array.from({length:101},(_,i)=>motion.sample(clip,{move,phase:"telegraph",beat,u:i/100}));
      assert.deepEqual([...new Set(sequence)],anticipation[beat]);
      if (move==="wood-slam")
        for (const phase of phases) for (let i=0;i<=100;i++)
          assert.notEqual(motion.sample(clip,{move,phase,beat,u:i/100}),6);
    }
  }
  const spread = motion.validate(atlas,row("root-spread"));
  assert.equal(motion.sample(spread,{move:"root-spread",phase:"telegraph",u:.4}),0);
  assert.equal(motion.sample(spread,{move:"root-spread",phase:"telegraph",u:.5}),1);
});

test("gait loops start and wrap in source order and every frame shares a centered foot",()=>{
  for (const [move,period] of [["idle",3.2],["walk",1.55]]) {
    const clip = motion.validate(atlas,row(move));
    const sample = time=>motion.sample(clip,{move,time});
    assert.deepEqual([...new Set(Array.from({length:100},(_,i)=>sample(i/100*period)))],[0,1,2,3,4,5,6,7]);
    assert.equal(sample(period),0);
    for (let index=0;index<8;index++) {
      const {sx,sy,sw,sh,dx,dy,dw,dh} = motion.box({index,clip},125,44);
      assert.deepEqual([sx,sy,sw,sh],[index%2*320,Math.floor(index/2)*320,320,320]);
      assert.equal(dx+dw/2,0);
      assert.ok(Math.abs(dy+dh*244/320-44)<1e-12);
    }
  }
});
