const {test} = require("node:test");
const assert = require("node:assert/strict");
const mode = require("../js/dev-mode.js");
const ai = require("../js/boss-ai.js");
const tengu = require("../js/boss-sakura-tengu.js");

const stage = "sakura-pass";
const trial = "dev=1&hd2d=v08&sakuraBoss=c3a";
const loc = (query,host="127.0.0.1:8858",path="/") => new URL(`http://${host}${path}?${query}`);
const boss = (extra={}) => ({x:0,y:0,type:"boss",stageId:stage,bossIndex:3,final:true,
  officialWaveBoss:true,hp:100,max:100,...extra});
const player = {x:105,y:0};
const options = (move="tenguCombo",extra={}) => ({stageId:stage,sakuraTengu:true,tenguMove:move,
  escapeBlocked:()=>false,playerWalkSpeed:230,...extra});

function advance(e,p,opts,hz,until) {
  const events = [];
  for (let i=0;i<3*hz;i++) {
    const event = ai.step(e,p,1/hz,opts);
    if (event.hit) events.push(event.hit);
    if (until(e.hazard,event)) return {events,seconds:(i+1)/hz};
  }
  assert.fail("Boss did not reach the expected phase");
}

test("C3-A allows only the exact v08 loopback entry and uses an independent progress slot",()=>{
  for (const host of ["127.0.0.1:8858","localhost:8858","[::1]:8858"]) {
    for (const path of ["/","/index.html"]) {
      for (const lab of ["","&bossLab=configure"]) {
        const url=loc(trial+lab,host,path);
        assert.equal(mode.sakuraBossTrial(url),"c3a");
        assert.equal(mode.hd2dLabVersion(url),"v08");
        assert.equal(mode.isUniversalBossLab(url),!!lab);
        assert.equal(mode.sessionKey(url),"yokai-hd2d-v08-sakura-pass-c3a-v1");
        assert.equal(mode.c3aFullRunVersion(url),null);
        assert.equal(mode.usesStandardRules(url),true);
      }
    }
  }
  for (const url of [
    loc(trial,"192.168.1.9:8858"),loc(trial,"127.0.0.1:8857"),loc(trial,"example.org:8858"),
    loc(trial,"127.0.0.1:8858","/other"),loc(trial+"&dev=1"),
    loc(trial+"&hd2d=v08"),loc(trial+"&sakuraBoss=c2"),loc(trial+"&bossLab=1"),
    loc(trial+"&bossLab=configure&bossLab=configure"),loc(trial+"&c3a=1"),
    loc("dev=1&sakuraBoss=c3a"),loc("hd2d=v08&sakuraBoss=c3a"),loc("dev=1&hd2d=v08&c3a=1")
  ]) {
    assert.equal(mode.sakuraBossTrial(url),null,url.href);
    assert.equal(mode.hd2dLabVersion(url),null,url.href);
    assert.equal(mode.isUniversalBossLab(url),false,url.href);
    assert.notEqual(mode.sessionKey(url),mode.sessionKey(loc(trial)),url.href);
  }
  assert.equal(mode.sakuraBossTrial(loc(trial.replace("c3a","c1"))),"c1");
  assert.equal(mode.sakuraBossTrial(loc(trial.replace("c3a","c2"))),"c2");
  assert.equal(mode.sakuraBossTrial(loc("dev=1&hd2d=v08")),null);
});

test("only the official fourth wave receives the C3-A moves and the earlier candidates still dispatch",()=>{
  for (const extra of [
    {type:"ghost"},{stageId:"night-town"},{bossIndex:0},{bossIndex:1},{bossIndex:2},
    {final:false},{officialWaveBoss:false},{clone:true},{isClone:true},{summon:true},{isSummon:true},{dying:true}
  ]) assert.equal(tengu.enabled(boss(extra),options()),false);
  const tail=boss();
  assert.ok(ai.start(tail,player,options(undefined,{sakuraTengu:false})));
  assert.equal(tail.hazard.kind,"sakuraRush");
  for (const i of [0,2]) {
    const guardian=boss({bossIndex:i,final:false});
    assert.ok(ai.start(guardian,player,options(undefined,{sakuraGuardian:true,guardianMove:"guardianSweep"})));
    assert.equal(guardian.hazard.kind,"guardianSweep");
    assert.deepEqual(guardian.hazard.shapes,[{x:0,y:0,r:288,type:"circle"}]);
  }
  const princess=boss({bossIndex:1,final:false});
  assert.ok(ai.start(princess,{x:188,y:0},options(undefined,{sakuraPrincess:true,princessMove:"princessReturn"})));
  assert.equal(princess.hazard.kind,"princessReturn");
  const rotating=boss(), rotation=options(undefined,{tenguMove:undefined});
  assert.ok(ai.start(rotating,player,rotation));
  assert.equal(rotating.hazard.kind,"tenguSweep");
  advance(rotating,player,rotation,60,(_,event)=>event.finished);
  assert.ok(ai.start(rotating,player,rotation));
  assert.equal(rotating.hazard.kind,"tenguCombo");
});

for (const hz of [30,60,120]) {
  test(`silent melee at ${hz} Hz keeps its near range, damage and counter window`,()=>{
    for (const [target,damage] of [[{x:148,y:0},[10]],[{x:149,y:0},[]],[{x:0,y:105},[]]]) {
      const e=boss(), opts=options("tenguSweep");
      const opened=ai.step(e,player,1/hz,opts);
      assert.deepEqual([opened.started,opened.warning,opened.hit],[true,false,null]);
      assert.deepEqual([e.hazard.phase,e.hazard.duration],["windup",.18]);
      const active=advance(e,target,opts,hz,(_,event)=>event.impact);
      assert.ok(active.seconds>=.18-1e-9 && active.seconds<.18+1/hz);
      assert.deepEqual(active.events.map(h=>h.damage),damage);
      assert.deepEqual(advance(e,target,opts,hz,h=>h.phase==="recovery").events,[]);
      assert.equal(e.hazard.duration,1.15);
      assert.ok(advance(e,target,opts,hz,(_,event)=>event.finished).seconds>=1.15-1e-9);
      assert.deepEqual([e.hazard,e.slamT,e.slamRecoverT,e.attackCd],[undefined,0,0,.72]);
    }
    assert.ok(ai.start(boss(),{x:132,y:0},options("tenguSweep")));
    assert.equal(ai.start(boss(),{x:133,y:0},options("tenguSweep")),false);
    const center=boss(), opts=options("tenguSweep");
    assert.ok(ai.start(center,{x:-105,y:0},opts));
    assert.equal(advance(center,{x:0,y:0},opts,hz,(_,event)=>event.impact).events[0].damage,10);
  });

  for (const [hp,angles,reaches,damage] of [
    [51,[45,60,90],[400,440,475],[8,8,13]],
    [50,[45,60,90,120,150],[400,440,475,510,550],[8,8,8,8,13]]
  ]) test(`C3-A at ${hz} Hz launches ${angles.length} swept arcs after one warning`,()=>{
    const e=boss({hp}), opts=options();
    const opened=ai.step(e,player,1/hz,opts);
    assert.deepEqual([opened.started,opened.warning,opened.hit],[true,true,null]);
    const h=e.hazard, warnLength=h.duration;
    assert.deepEqual([h.phase,h.count,h.shapes[0].type],["telegraph",angles.length,"circle"]);
    assert.ok(h.escapePoint.distance<=230*(warnLength-.14));
    assert.ok(Math.hypot(h.escapePoint.x,h.escapePoint.y)<=34);
    e.hp=hp>50 ? 20 : 90;
    const launches=[], hits=[];
    let recoveryAt;
    for (let i=1;i<=6*hz;i++) {
      const event=ai.step(e,player,1/hz,opts);
      assert.equal(event.warning,false);
      if (event.impact) {
        const shot=h.shots.at(-1), n=launches.length;
        launches.push(i/hz);
        assert.equal(shot.beat,n);
        assert.ok(Math.abs(shot.half*360/Math.PI-angles[n])<1e-9);
        assert.equal(shot.reach,reaches[n]);
        assert.deepEqual(h.shapes,[]);
        assert.ok(Math.abs(shot.front-42)<1e-9);
        assert.ok(Math.abs(shot.sections[0].start+shot.half)<1e-9);
        assert.ok(Math.abs(shot.sections.at(-1).end-shot.half)<1e-9);
        assert.ok(shot.sections.every(s=>s.limit===shot.reach && s.end-s.start<=5*Math.PI/180+1e-9));
        if (n) {
          assert.ok(Math.abs(launches[n]-launches[n-1]-.40)<1e-9);
          assert.ok(h.shots.length>1);
        }
      }
      if (event.hit) hits.push({t:i/hz,...event.hit});
      if (h.phase==="recovery") { recoveryAt=i/hz; break; }
    }
    assert.ok(launches[0]>=warnLength-1e-9 && launches[0]<warnLength+1/hz);
    assert.deepEqual(hits.map(hit=>hit.beat),angles.map((_,i)=>i));
    assert.deepEqual(hits.map(hit=>hit.damage),damage);
    assert.deepEqual(hits.map(hit=>hit.knock?.remaining),angles.map((_,i)=>i===angles.length-1 ? 104 : undefined));
    assert.deepEqual(hits.at(-1).knock,{dx:1,dy:0,remaining:104,duration:.25,stopAtWall:true});
    for (const hit of hits) {
      const delay=hit.t-launches[hit.beat];
      assert.ok(delay >= (105-42)/760-1e-9 && delay < (105-42)/760+1/hz+1e-9);
    }
    const tail=(reaches.at(-1)+28-42)/760;
    assert.ok(recoveryAt-launches.at(-1)>=tail-1e-9 && recoveryAt-launches.at(-1)<tail+1/hz+1e-9);
    assert.deepEqual([h.shots,h.duration],[[],1.55]);
    assert.ok(advance(e,player,opts,hz,(_,event)=>event.finished).seconds>=1.55-1e-9);
    assert.deepEqual([e.hazard,e.slamT,e.slamRecoverT,e.attackCd],[undefined,0,0,.72]);
  });
}

test("each shot takes the latest direction at release, then keeps it fixed",()=>{
  const e=boss({hp:50}), opts=options();
  assert.ok(ai.start(e,player,opts));
  const h=e.hazard, locked=[];
  for (const angle of [2.6,-2.8,-1.5,.4,1.5]) {
    const target={x:27*Math.cos(angle),y:27*Math.sin(angle)};
    assert.deepEqual(advance(e,target,opts,60,(_,event)=>event.impact).events,[]);
    const shot=h.shots.at(-1);
    assert.ok(Math.abs(shot.angle-angle)<1e-9);
    locked.push({shot,angle});
    for(const entry of locked) assert.ok(Math.abs(entry.shot.angle-entry.angle)<1e-9);
  }
});

test("sweeps the moving band against a crossing player without leaking past its angular edge",()=>{
  const e=boss(), opts=options();
  assert.ok(ai.start(e,player,opts));
  assert.deepEqual(advance(e,player,opts,60,(_,event)=>event.impact).events,[]);
  const outside={x:113,y:52}, inLeft={x:113,y:-52};
  assert.deepEqual(ai.step(e,outside,.20,{...opts,tenguPlayerFrom:inLeft}).hit,
    {kind:"tenguCombo",beat:0,damage:8});
  assert.equal(e.hazard.shots[0].hit,true);
  assert.equal(ai.step(e,{x:204,y:0},.04,opts).hit,null);

  const escape=boss();
  assert.ok(ai.start(escape,player,opts));
  advance(escape,player,opts,60,(_,event)=>event.impact);
  const target={x:105,y:46}; // Just outside the 22.5-degree half-angle.
  assert.deepEqual(advance(escape,target,opts,60,(_,event)=>event.impact).events,[]);
  assert.equal(escape.hazard.shots[0].hit,false);
});

test("terrain clips flight slices while later blades still launch",()=>{
  const wall=(x,y,r,x0=x,y0=y)=>Math.min(x,x0)-r<78 && Math.max(x,x0)+r>70 &&
    Math.min(y,y0)-r<120 && Math.max(y,y0)+r>-120;
  const blocked=options("tenguCombo",{escapeBlocked:wall});
  assert.equal(ai.start(boss(),player,blocked),false);
  const e=boss();
  assert.ok(ai.start(e,player,options()));
  for(let beat=0;beat<3;beat++) {
    assert.deepEqual(advance(e,player,blocked,60,(_,event)=>event.impact).events,[]);
    assert.equal(e.hazard.beat,beat);
    assert.ok(e.hazard.shots.at(-1).sections.some(s=>s.limit<70));
  }
  assert.deepEqual(advance(e,player,blocked,60,h=>h.phase==="recovery").events,[]);
  const pocket=options("tenguCombo",{escapeBlocked:(x,y,r)=>r>=18 && (x!==player.x || y!==player.y)});
  assert.equal(ai.start(boss(),player,pocket),false);
});

test("pause freezes aims and flight; protection and death clear pending attacks",()=>{
  const e=boss(), opts=options();
  assert.equal(ai.start(e,player,{...opts,playerForcedMove:true}),false);
  assert.ok(ai.start(e,player,opts));
  assert.equal(ai.step(e,player,4,{...opts,paused:true}).hit,null);
  assert.deepEqual([e.hazard.t,e.hazard.phase],[0,"telegraph"]);
  advance(e,player,opts,60,(_,event)=>event.impact);
  ai.step(e,player,.05,opts);
  const before=structuredClone(e.hazard);
  assert.deepEqual(ai.step(e,player,3,{...opts,paused:true}),
    {hit:null,started:false,finished:false,warning:false,impact:false});
  assert.deepEqual(e.hazard,before);
  e.shield=true;
  assert.equal(ai.step(e,player,.01,opts).hit,null);
  assert.deepEqual([e.hazard,e.slamT,e.slamRecoverT],[undefined,0,0]);
  e.shield=false;
  assert.ok(ai.start(e,player,opts));
  advance(e,player,opts,60,(_,event)=>event.impact);
  e.hp=0;
  assert.equal(ai.step(e,player,.01,{...opts,paused:true}).hit,null);
  assert.equal(e.hazard,undefined);
});
