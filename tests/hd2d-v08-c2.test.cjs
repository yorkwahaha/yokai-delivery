const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const mode = require("../js/dev-mode.js");
const ai = require("../js/boss-ai.js");
const princess = require("../js/boss-sakura-princess.js");

const stage = "sakura-pass";
const p = {x:188,y:0};
const boss = (extra={})=>({x:0,y:0,type:"boss",stageId:stage,bossIndex:1,officialWaveBoss:true,
  hp:650,max:650,faceAng:0,...extra});
const options = (princessMove,extra={})=>({stageId:stage,sakuraPrincess:true,princessMove,
  escapeBlocked:()=>false,playerWalkSpeed:230,...extra});
const loc = (q,host="127.0.0.1:8858",path="/")=>new URL(`http://${host}${path}?${q}`);
const trial = "dev=1&hd2d=v08&sakuraBoss=c2";
const wall = (x,y,r,px=x)=>Math.min(x,px)-r<122 && Math.max(x,px)+r>112;

function until(e,o,where,position=p,dt=1/60) {
  const hits=[];
  let seconds=0;
  while (!where() && seconds<8) {
    const event=ai.step(e,position,dt,o);
    if (event.hit) hits.push([event.hit.leg,event.hit.damage]);
    seconds+=dt;
  }
  assert.ok(where(),"fixture did not reach the requested phase");
  return {hits,seconds};
}

test("C2 exact loopback gate, isolated save, Lab and media cache policy",()=>{
  for (const host of ["127.0.0.1:8858","localhost:8858","[::1]:8858"]) {
    for (const lab of ["","&bossLab=configure"]) {
      const url=loc(trial+lab,host);
      assert.equal(mode.sakuraBossTrial(url),"c2");
      assert.equal(mode.hd2dLabVersion(url),"v08");
      assert.equal(mode.isUniversalBossLab(url),!!lab);
      assert.equal(mode.sessionKey(url),"yokai-hd2d-v08-sakura-pass-c2-v1");
      assert.equal(mode.usesStandardRules(url),true);
      assert.equal(mode.requestedStage(url,[{stageId:stage}]),stage);
    }
  }
  for (const url of [
    loc(trial,"192.168.1.9:8858"),loc(trial,"127.0.0.1:8857"),loc(trial,"example.org:8858"),
    loc(trial,"127.0.0.1:8858","/other"),loc(trial+"&dev=1"),loc(trial+"&hd2d=v08"),
    loc(trial+"&sakuraBoss=c1"),loc(trial+"&bossLab=configure&bossLab=configure"),
    loc(trial+"&stage=sakura-pass"),loc(trial+"&bossLab=1"),loc(trial+"&tilt=.60"),
    loc("hd2d=v08&sakuraBoss=c2"),loc("dev=1&hd2d=v08&sakuraBoss=c3")
  ]) {
    assert.equal(mode.sakuraBossTrial(url),null,url.href);
    assert.equal(mode.hd2dLabVersion(url),null,url.href);
    assert.equal(mode.isUniversalBossLab(url),false,url.href);
    assert.notEqual(mode.sessionKey(url),"yokai-hd2d-v08-sakura-pass-c2-v1",url.href);
  }
  for (const query of ["dev=1&hd2d=v08",trial.replace("=c2","=c1")]) {
    assert.equal(mode.sessionKey(loc(query)),"yokai-hd2d-v08-sakura-pass-v1");
  }
  const entries=new Map([[mode.OFFICIAL_KEY,'{"probe":"public"}'],[mode.sessionKey(loc("dev=1&hd2d=v08")),'{"probe":"v08"}']]);
  const storage={getItem:key=>entries.get(key),setItem:(key,value)=>entries.set(key,value)};
  mode.writeProgress(storage,loc(trial),{probe:"c2"});
  assert.deepEqual(mode.readProgress(storage,loc(trial+"&bossLab=configure")),{probe:"c2"});
  assert.deepEqual(mode.readProgress(storage,loc(trial.replace("=c2","=c1"))),{probe:"v08"});
  assert.deepEqual(mode.readProgress(storage,loc("","example.org")),{probe:"public"});
  const sw=fs.readFileSync(require.resolve("../service-worker.js"),"utf8");
  assert.doesNotMatch(sw,/art\/dev-runtime\/img\/(?:enemies\/night-sakura-princess|stages\/sakura-pass\/props\/sakura-pass__petal)/);
  const html=fs.readFileSync(require.resolve("../index.html"),"utf8");
  // Cache versions have advanced with later cumulative work (C3A/princess
  // motion, R4 readability); pin the exact current version per file instead
  // of reverting index.html to the stale C2-era stamp.
  const versions={"dev-mode":"20261215-hd-shipped-review",renderer:"20261215-player-v3-live","boss-sakura-princess":"20261212-v08-c2r1","boss-sakura":"20261212-v08-c2-c3a","dev-boss-lab":"20261212-v08-c2-c3a",game:"20261215-k20-finale"};
  for (const [js,version] of Object.entries(versions)) {
    assert.ok(html.includes(`js/${js}.js?v=${version}`),js);
  }
});

test("only the unsealed official 6-minute wave uses C2; C1R1 coexists with the original tail",()=>{
  for (const overrides of [
    {bossIndex:0},{bossIndex:2},{bossIndex:3,final:true},{stageId:"night-town"},{officialWaveBoss:false},
    {clone:true},{isClone:true},{summon:true},{isSummon:true}
  ]) assert.equal(princess.enabled(boss(overrides),options("princessFan")),false);
  for (const hp of [650,1]) {
    const e=boss({hp});
    assert.ok(ai.start(e,p,options("princessReturn")));
    assert.equal(e.hazard.kind,"princessReturn");
    assert.equal(e.c3aPhaseEntered,undefined);
  }
  for (const index of [0,2]) {
    const e=boss({bossIndex:index});
    assert.ok(ai.start(e,{x:105,y:0},options("princessFan",{sakuraGuardian:true,guardianMove:"guardianSweep"})));
    assert.deepEqual(e.hazard.shapes,[{type:"circle",x:0,y:0,r:288}]);
    assert.ok(e.hazard.duration>=1.35 && e.hazard.duration<=1.59);
  }
  const old=boss(), tail=boss({bossIndex:3,final:true});
  assert.ok(ai.start(old,p,options("princessBlink",{sakuraPrincess:false})));
  assert.ok(ai.start(tail,p,options("princessBlink")));
  assert.deepEqual([old.hazard.kind,tail.hazard.kind],["sakuraFan","sakuraRush"]);
});

test("C2R1 all outgoing blades fly at exactly double speed and warn .15 seconds less",()=>{
  for(const [kind,speed,warning] of [["princessFan",1020,.85],["princessReturn",950,.81],["princessBlink",1240,.77]]){
    const e=boss(),o=options(kind);
    assert.ok(ai.start(e,p,o));
    const h=e.hazard;
    if(kind==="princessBlink") until(e,o,()=>h.phase==="telegraph");
    assert.ok(h.duration>=warning-1e-9 && h.duration<=warning+.24+1e-9);
    until(e,o,()=>h.phase==="active");
    assert.equal(h.duration,Math.max(...h.shots.map(s=>s.length))/speed);
    if(kind==="princessReturn"){
      let transition;
      while(h.leg==="out") transition=ai.step(e,p,1/60,o);
      assert.equal(transition.warning,false);
      assert.equal(h.phase,"active");
      assert.equal(h.duration,h.shots[0].length/860);
    }
  }
});

test("fan locks five lanes, the player can leave them, and overlapping blades count once",()=>{
  const o=options("princessFan"), e=boss();
  assert.ok(ai.start(e,p,o));
  const h=e.hazard;
  assert.deepEqual(h.shapes.map(l=>l.angle),[-.64,-.32,0,.32,.64]);
  assert.equal(h.shapes[2].length,424);
  assert.ok(h.escapePoint.distance<=230*(h.duration-.14));
  assert.ok(!h.shapes.some(l=>princess.covers(l,h.escapePoint,8)));
  assert.deepEqual(until(e,o,()=>h.phase==="active").hits,[]);
  assert.deepEqual(until(e,o,()=>h.phase==="recovery",{x:7,y:0}).hits,[["out",14]]);
  const dodge=boss();
  assert.ok(ai.start(dodge,p,o));
  assert.deepEqual(until(dodge,o,()=>!dodge.hazard,dodge.hazard.escapePoint).hits,[]);
});

test("fan uses the same wall boundary when painted and when flying",()=>{
  const e=boss(),o=options("princessFan",{escapeBlocked:wall});
  assert.ok(ai.start(e,p,o));
  assert.ok(e.hazard.shapes.every(l=>l.x+Math.cos(l.angle)*l.length+l.r<=112+1e-9));
  assert.deepEqual(until(e,o,()=>!e.hazard).hits,[]);
  const changing=boss(),clear=options("princessFan");
  assert.ok(ai.start(changing,p,clear));
  until(changing,clear,()=>changing.hazard.phase==="active");
  assert.deepEqual(until(changing,o,()=>!changing.hazard).hits,[]);
});

test("return immediately retraces the true endpoint at doubled speed without another warning",()=>{
  const e=boss(),o=options("princessReturn");
  assert.ok(ai.start(e,p,o));
  const h=e.hazard, forward=h.shapes[0];
  assert.deepEqual(until(e,o,()=>h.leg==="return").hits,[["out",12]]);
  const back=h.shapes[0];
  assert.ok(Math.abs(back.x-(forward.x+forward.length))<1e-6);
  assert.equal(back.angle,Math.PI);
  assert.ok(Math.abs(back.length-forward.length)<1e-6);
  assert.equal(h.phase,"active");
  assert.equal(h.t,0);
  assert.equal(h.duration,back.length/860);
  assert.deepEqual(until(e,o,()=>!e.hazard).hits,[["return",13]]);
  for (const safeLeg of ["out","return","both"]) {
    const dodge=boss();
    assert.ok(ai.start(dodge,p,o));
    const move=dodge.hazard, exit=move.escapePoint;
    const out=until(dodge,o,()=>move.leg==="return",safeLeg==="return"?p:exit);
    assert.equal(move.phase,"active");
    const incoming=until(dodge,o,()=>!dodge.hazard,safeLeg==="out"?p:exit);
    assert.deepEqual([...out.hits,...incoming.hits],safeLeg==="both"?[]:safeLeg==="out"?[["return",13]]:[["out",12]]);
  }
  const cut=boss(), behind={x:72,y:0};
  assert.ok(ai.start(cut,behind,options("princessReturn",{escapeBlocked:wall})));
  until(cut,options("princessReturn",{escapeBlocked:wall}),()=>cut.hazard.leg==="return",behind);
  assert.ok(cut.hazard.shapes[0].x+cut.hazard.shapes[0].r<=112);
});

test("blink tracks a legal side, revalidates both feet and body, and gives a new escape route",()=>{
  const o=options("princessBlink",{bossVisualFootOffsetY:73}), e=boss({y:-73,hp:1});
  assert.ok(ai.start(e,p,o));
  const h=e.hazard;
  assert.equal(h.phase,"vanish");
  assert.equal(h.duration,.24);
  assert.ok(Math.abs(Math.hypot(p.x-h.landing.x,p.y-h.landing.y)-176)<1e-9);
  assert.equal(e.untargetable,undefined);
  assert.deepEqual(until(e,o,()=>h.phase==="telegraph").hits,[]);
  assert.deepEqual([e.x,e.y+73],[h.landing.x,h.landing.y]);
  assert.equal(h.shapes.length,3);
  assert.ok(h.duration>=.77 && h.duration<=1.01+1e-9);
  assert.ok(h.escapePoint.distance<=230*(h.duration-.14));
  assert.deepEqual(until(e,o,()=>h.phase==="active").hits,[]);
  assert.deepEqual(until(e,o,()=>h.phase==="recovery").hits,[["out",16]]);
  assert.equal(h.duration,1.65);
  const edge=boss({y:-73});
  assert.ok(ai.start(edge,{x:305,y:0},o));
  assert.ok(Math.abs(edge.hazard.landing.y)>150);
  const blocked=boss({y:-73});
  assert.equal(ai.start(blocked,p,{...o,escapeBlocked:wall}),false);
  assert.ok(ai.start(blocked,p,o));
  assert.deepEqual(until(blocked,{...o,escapeBlocked:wall},()=>blocked.hazard.phase==="recovery").hits,[]);
  assert.deepEqual([blocked.x,blocked.y],[0,-73]);
  const close=boss({y:-73});
  assert.ok(ai.start(close,p,o));
  assert.deepEqual(until(close,o,()=>close.hazard.phase==="recovery",close.hazard.landing).hits,[]);
  assert.deepEqual([close.x,close.y],[0,-73]);
  const trapped=boss({y:-73});
  assert.equal(ai.start(trapped,p,{...o,playerWalkSpeed:0}),false);
  const dodge=boss({y:-73});
  assert.ok(ai.start(dodge,p,o));
  until(dodge,o,()=>dodge.hazard.phase==="telegraph");
  assert.deepEqual(until(dodge,o,()=>!dodge.hazard,dodge.hazard.escapePoint).hits,[]);
});

for (const [move,expected] of Object.entries({
  princessFan:[["out",14]],princessReturn:[["out",12],["return",13]],princessBlink:[["out",16]]
})) test(`${move} freezes on pause, clears on death or seal, and resolves at 30/60/120 Hz`,()=>{
  const times=[];
  for (const hz of [30,60,120]) {
    const e=boss({shield:true}), o=options(move);
    assert.equal(ai.start(e,p,o),false);
    e.shield=false;
    assert.equal(ai.start(e,p,{...o,playerForcedMove:true}),false);
    assert.ok(ai.start(e,p,o));
    const prior=structuredClone(e);
    assert.equal(ai.step(e,p,5,{...o,paused:true}).hit,null);
    assert.deepEqual(e,prior);
    const trial=until(e,o,()=>!e.hazard,p,1/hz);
    assert.deepEqual(trial.hits,expected);
    assert.equal(e.attackCd,.78);
    times.push(trial.seconds);
  }
  assert.ok(Math.max(...times)-Math.min(...times)<.18,times);
  for (const stop of [{hp:0},{dying:true},{shield:true}]) {
    const e=boss(), o=options(move);
    assert.ok(ai.start(e,p,o));
    Object.assign(e,stop);
    assert.equal(ai.step(e,p,1,o).hit,null);
    assert.deepEqual([e.hazard,e.slamT,e.slamRecoverT],[undefined,0,0]);
  }
});

test("the wheel rotates through C2 and short retreat respects target gap and terrain",()=>{
  const e=boss(), o=options(undefined);
  for (const move of Object.keys(princess.moves)) {
    assert.ok(ai.start(e,p,o));
    assert.equal(e.hazard.kind,move);
    until(e,o,()=>!e.hazard);
    Object.assign(e,{x:0,y:0});
  }
  const near=boss(), target={x:100,y:0}, motion={...o,speed:140};
  assert.ok(princess.retreat(near,target,.05,motion));
  assert.ok(Math.abs(near.x+3.9)<1e-9);
  assert.equal(princess.retreat(near,target,.05,{...motion,escapeBlocked:()=>true}),false);
  for (let i=0;i<120;i++) princess.retreat(near,target,1/60,motion);
  assert.ok(Math.abs(Math.hypot(near.x-target.x,near.y)-188)<.01);
  assert.equal(princess.retreat(near,target,.05,motion),false);
});
