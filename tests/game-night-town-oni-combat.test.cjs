"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { loadGame } = require("./helpers/game-runtime.cjs");
const dev = require("../js/dev-mode.js");
const combat = require("../js/night-town-oni-combat.js");
const bossAI = require("../js/boss-ai.js");
require("../js/c3a-v2-signature.js");

const offset = 44 / .6;
const boss = () => ({ type:"boss", stageId:"night-town", bossIndex:3, officialWaveBoss:true,
  final:true, trialBoss:{id:"night-town-oni"}, x:0, y:0, hp:100, attackCd:10 });
const player = (x, y = offset) => ({ x, y });
const options = { bossVisualFootOffsetY:offset, escapeBlocked:() => false };
const special = (e, p, dt) => { e.attackCd -= dt; return {}; };
const advance = (e, p, dt = .02, opts = options, tick = special) => combat.step(e, p, dt, opts, tick);

test("R4 gates both refill options and the pillar shortcut without changing R3", () => {
  const search="?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1";
  const route=(suffix,hostname="127.0.0.1")=>dev.nightTownOniR4({hostname,search:search+suffix});
  assert.deepEqual(route("&bossLab=1&bossWave=4&oniR4=1&oniPhase=3"),{phase:3,refill:1,pillarQuick:false});
  assert.deepEqual(route("&bossLab=1&bossWave=4&oniR4=1&oniRefill=2&oniPillarQuick=1"),{phase:0,refill:2,pillarQuick:true});
  assert.deepEqual(route("&c3aRun=1&oniR4=1&oniPhase=2&oniPillarQuick=1"),{phase:0,refill:1,pillarQuick:false});
  assert.equal(route("&bossLab=1&bossWave=4&oniR3=1"),null);
  assert.equal(route("&bossLab=1&bossWave=4&oniR4=1","classroom.invalid"),null);
});

test("R4.1 selects the wider crowd and higher refill only inside the opt-in Night Town candidate", () => {
  const base="?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&oniR4=1";
  const route=(suffix,hostname="127.0.0.1")=>dev.nightTownOniR41({hostname,search:base+suffix});
  assert.equal(route("&oniRefill=3"),null);
  assert.deepEqual(route("&oniR41=1"),{refill:2,recoveryArt:false});
  assert.deepEqual(route("&oniR41=1&oniRefill=3&oniRecoveryArt=1"),{refill:3,recoveryArt:true});
  assert.equal(route("&oniR41=1","school.example"),null);
  for(const value of [0,.999999]) {
    const actor={type:"ghost",hp:1,speed:55};
    combat.joinCrowd(actor,()=>value,true,1.5);
    const watch=actor.oniSpectator;
    assert.ok(watch.distance>=480 && watch.distance<=780);
    assert.ok(watch.playerDistance>=270 && watch.playerDistance<=420);
    assert.ok(watch.delay>=.3 && watch.delay<=1.5);
    assert.equal(actor.speed,55);
  }
});

test("R4.1 D3 remains staggered and defers at the resource budget or on slow frames", () => {
  const clock={next:0,refill:3};
  const positions=[];
  const spawn=previous=>{
    positions.push(previous);
    return {x:positions.length*500,y:0};
  };
  combat.stepCrowdRefills(clock,0,40,160,false,spawn,()=>.9);
  assert.equal(positions.length,1);
  assert.ok(clock.next>=2.2 && clock.next<3);
  combat.stepCrowdRefills(clock,.25,41,160,false,spawn,()=>.9);
  assert.equal(positions.length,1);
  combat.stepCrowdRefills(clock,.8,41,160,false,spawn,()=>.9);
  assert.deepEqual(positions,[null,{x:500,y:0}]);
  combat.stepCrowdRefills(clock,1.05,160,160,false,spawn,()=>.9);
  assert.equal(positions.length,2);
  combat.stepCrowdRefills(clock,5,120,160,true,spawn,()=>.9);
  assert.equal(positions.length,2);
});

test("R4 moves away from player and boss at original speed, even from the middle", () => {
  for(const [bx,px,dx] of [[-430,78,-1],[-138,420,1],[-125,125,0]]) {
    const e={type:"ghost",x:0,y:offset,hp:10,speed:60,wob:1};
    const b={...boss(),x:bx}, p=player(px);
    combat.joinCrowd(e,()=>.4,true);
    assert.ok(e.oniSpectator.playerDistance>=180 && e.oniSpectator.playerDistance<=280);
    for(let i=0;i<14;i++) combat.walkCrowd(e,b,offset,.05,()=>false,[e],p);
    assert.deepEqual([e.x,e.y],[0,offset]);
    for(let i=0;i<10;i++) {
      const before={...e};combat.walkCrowd(e,b,offset,.05,()=>false,[e],p);
      assert.ok(Math.hypot(e.x-before.x,e.y-before.y)<=3.000000001);
    }
    if(dx) assert.equal(Math.sign(e.x),dx);
    else {
      assert.ok(Math.hypot(e.x-bx,e.y-offset)>125);
      assert.ok(Math.hypot(e.x-px,e.y-offset)>125);
    }
  }
});

test("R4 faster refill waves stagger members, obey load and reduce to one at high density", () => {
  for(const refill of [1,2]) {
    const clock={next:0,refill};
    const spawned=[];
    let t=0;
    const spawn=last=>{spawned.push({t,last});return {x:t,y:0};};
    const run=(dt,total=0,hot=false)=>{t+=dt;combat.stepCrowdRefills(clock,dt,total,80,hot,spawn,()=>.99);};
    run(0);run(.4);assert.equal(spawned.length,1);
    run(.8);assert.equal(spawned.length,2);assert.deepEqual(spawned[1].last,{x:0,y:0});
    run(1.2);assert.equal(spawned.length,refill+1);
    run(7,79);const count=spawned.length;
    run(1.2,79);assert.equal(spawned.length,count);
    run(50,80);run(50,0,true);assert.equal(spawned.length,count);
  }
});

test("R4 recovery framing includes the courier and the Boss raster at retreat distance", () => {
  const b=boss(), p={x:740,y:200}, view={width:900,height:1000};
  const fit=combat.recoveryFraming(b,p,.6,view);
  assert.ok(fit.zoom<1 && fit.zoom>.6);
  assert.ok(fit.right>=p.x+54 && fit.left<=b.x-128 && fit.top<=b.y-188/.6);
  assert.ok((fit.right-fit.left)*fit.zoom<=view.width+1e-8);
});

test("R3 is an independent W4 candidate and keeps phase shortcuts local to direct mode", () => {
  const base="?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1";
  const route=(suffix,hostname="127.0.0.1")=>dev.nightTownOniR3({hostname,search:base+suffix});
  assert.deepEqual(route("&bossLab=1&bossWave=4&oniR3=1&oniPhase=3"),{phase:3});
  assert.deepEqual(route("&c3aRun=1&oniR3=1&oniPhase=2"),{phase:0});
  assert.equal(route("&bossLab=1&bossWave=3&oniR3=1"),null);
  assert.equal(route("&bossLab=1&bossWave=4&oniR3=1","school.example"),null);
  assert.equal(route("&bossLab=1&bossWave=4&oniRing=24&oniSmash=1"),null);
});

test("R3 keeps all ordinary actors with individual watch distances and reaction times", () => {
  const center=boss(), p=player(160), prior={...center,final:false};
  const mobs=Array.from({length:31},(_,i)=>({type:"ghost",x:180+i,y:offset,hp:10,max:10,speed:55+i,attackT:2}));
  const mis={type:"mis",hp:10};
  let seed=11;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/2**32;
  const field=combat.prepareDuel(p,[...mobs,prior,center,mis],[],()=>false,{boss:center,crowd:true,random});
  assert.deepEqual(field.bosses,[center,prior]);
  assert.deepEqual(field.crowd,mobs);
  assert.equal(mis.hp,0);
  for (const [i,e] of mobs.entries()) {
    assert.equal(e.speed,55+i);
    assert.equal(e.attackT,0);
    const {distance,delay}=e.oniSpectator;
    assert.ok(distance>=320 && distance<=520 && delay>=.3 && delay<=1.5);
    assert.equal(e.oniSpectator.angle,undefined);
  }
  assert.equal(new Set(mobs.map(e=>e.oniSpectator.delay)).size,31);
});

test("R3 spectators move at native speed after their own delay and steer clear of terrain and rushes", () => {
  const center=boss();
  const early={type:"ghost",x:160,y:offset,hp:9,speed:60,wob:1};
  const late={type:"runner",x:140,y:offset-18,hp:9,speed:110,wob:2};
  const idle={type:"ghost",x:-360,y:offset,hp:9,speed:80,wob:3};
  combat.joinCrowd(early,()=>0);
  combat.joinCrowd(late,()=>.8);
  combat.joinCrowd(idle,()=>.2);
  const group=[early,late,idle];
  const wall=(x,y,r)=>Math.abs(y-offset)<30+r && x+r>185 && x-r<205;
  for (let i=0;i<20;i++) for (const e of group) {
    const {x,y}=e;
    combat.walkCrowd(e,center,offset,.03,wall,group);
    assert.ok(Math.hypot(e.x-x,e.y-y)<=e.speed*.03+1e-8);
    assert.equal(wall(e.x,e.y,16),false);
  }
  assert.ok(Math.hypot(early.x-160,early.y-offset)>0);
  assert.deepEqual([late.x,late.y,idle.x,idle.y],[140,offset-18,-360,offset]);
  center.hazard={phase:"telegraph",dash:{x:0,y:offset,endX:-420,endY:offset,r:192,angle:Math.PI}};
  for (let i=0;i<40;i++) combat.walkCrowd(idle,center,offset,.03,wall,group);
  assert.ok(Math.abs(idle.y-offset)>15);
});

test("R3 reinforcement defers at capacity, spaces a second spawn and skips blocked view exits", () => {
  const center=boss(), p=player(0), clock={next:combat.crowdInterval(()=>.5),followUp:false};
  let spawns=0;
  const spawn=()=>{spawns++;return true;};
  combat.stepCrowdSpawns(clock,5.99,()=>false,spawn,()=>0);
  assert.equal(spawns,0);
  combat.stepCrowdSpawns(clock,.01,()=>true,spawn,()=>0);
  assert.equal(spawns,0);
  assert.equal(clock.next,4);
  combat.stepCrowdSpawns(clock,4,()=>false,spawn,()=>0);
  assert.equal(spawns,1);
  assert.equal(clock.next,.8);
  combat.stepCrowdSpawns(clock,.8,()=>false,spawn,()=>0);
  assert.equal(spawns,2);
  assert.equal(clock.next,4);
  const view={left:-500,right:500,top:-400,bottom:400};
  center.hazard={dash:{x:0,y:0,endX:720,endY:0,r:192}};
  const q=combat.crowdSpawnPosition(center,offset,p,view,()=>false,[],()=>0);
  assert.ok(Math.abs(q.x)>500 || Math.abs(q.y)>400);
  assert.notDeepEqual(q,{x:596,y:0});
  assert.equal(combat.crowdSpawnPosition(center,offset,p,view,()=>true,[],()=>0),null);
});

test("R3 collateral uses per-cast target identity and keeps heavy armor, earlier bosses and summons distinct", () => {
  const mk=(type,extra={})=>({type,x:60,y:offset,hp:10,max:10,oniSpectator:{},...extra});
  const ghost=mk("ghost"), tank=mk("tank"), prior=mk("boss"), summon=mk("ghost",{isSummon:true});
  const hidden=mk("ghost",{invulnerable:true}), shielded=mk("ghost",{shield:true}), miss=mk("ghost",{x:500});
  const group=[ghost,tank,prior,summon,hidden,shielded,miss];
  const cast={};
  const strike=h=>combat.hitSpectators(group,h,20,e=>e.x<100 ? player(0) : null,90,true,(e,dmg)=>{e.hp-=dmg;});
  strike(cast);
  assert.deepEqual(group.map(e=>e.hp),[-10,3.5,10,10,10,10,10]);
  strike(cast);
  assert.equal(tank.hp,3.5);
  strike({});
  assert.equal(tank.hp,-3);
});

test("R2 ring and smash are separate loopback W4 options and phase shortcuts are direct-only", () => {
  const base="?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1";
  const route=(suffix,hostname="127.0.0.1")=>dev.nightTownOniR2({hostname,search:base+suffix});
  assert.deepEqual(route("&bossLab=1&bossWave=4&oniRing=32"),{ring:32,smash:false,phase:0});
  assert.deepEqual(route("&bossLab=1&bossWave=4&oniSmash=1&oniPhase=3"),{ring:0,smash:true,phase:3});
  assert.deepEqual(route("&c3aRun=1&oniRing=24&oniSmash=1&oniPhase=2"),{ring:24,smash:true,phase:0});
  assert.equal(route("&bossLab=1&bossWave=4&oniRing=24&oniSmash=1","school.example"),null);
});

test("R2 retains the actual living actors, assigns distinct ring slots, and retires excess without rewards", () => {
  const center = boss(), p=player(50), earlier={...center,final:false};
  const mobs=Array.from({length:35},(_,i)=>({type:"shooter",x:200+i*4,y:0,hp:20,speed:40+i}));
  const field=combat.prepareDuel(p,[...mobs,earlier,center],[],()=>false,{boss:center,count:24});
  assert.deepEqual(field.bosses,[center,earlier]);
  assert.equal(field.audience.length,0);
  assert.equal(field.ring.length,24);
  assert.equal(new Set(field.ring.map(e=>e.oniSpectator.angle)).size,24);
  assert.ok(field.ring.every(e=>mobs.includes(e) && e.hp===20 && e.speed===40+mobs.indexOf(e)));
  assert.equal(mobs.filter(e=>e.hp===0).length,11);
});

test("R2 threshold specials wait in order and use real independent 3/5 leap locks", () => {
  const e={...boss(),max:100,hp:25};
  const p=player(65);
  const opts={...options,oniSmash:true,playerWalkSpeed:230,now:8,stageId:"night-town",nightTownOniMoves:true};
  const tick=(dt=.02, config=opts)=>advance(e,p,dt,config,bossAI.step);
  combat.queueSmash(e);
  e.hp=60;
  assert.equal(tick(.15,{...opts,paused:true}).started,undefined);
  for (const count of [3,5]) {
    for(let beat=1;beat<=count;beat++){
      p.x+=25;
      assert.equal(tick().started,true);
      const h=e.hazard;
      assert.equal(h.smashBeat,beat);
      assert.equal(h.smashCount,count);
      assert.equal(h.marks[0].x,p.x);
      const locked={...h.marks[0]};
      p.x+=30;
      for(let i=0;i<28;i++) tick();
      assert.equal(h.marks[0].x,locked.x);
      let landings=0;
      for(let i=0;e.hazard && i<150;i++) if(tick().landed) landings++;
      assert.equal(landings,1);
    }
    assert.equal(tick().exhausted,true);
    assert.equal(e.hazard.duration,2.5);
    assert.equal(combat.vulnerability(e),1);
    tick(2.51);
  }
});

test("R2 ring uses each actor's original speed, clears rush lanes, and recomputes around the boss", () => {
  const e={...boss(),oniPillar:{x:415,y:offset,broken:false}};
  const p=player(0), mob={x:50,y:offset,hp:20,type:"shooter",speed:67};
  const blocked=(x,y,r,fromX=x)=>x>290 && x<320 && Math.abs(y-offset)<40 ||
    Math.min(x,fromX)<310 && Math.max(x,fromX)>290 && Math.abs(y-offset)<r;
  const {ring}=combat.prepareDuel(p,[e,mob],[],blocked,{boss:e,count:16,offset});
  combat.planRing(ring,e,offset,blocked);
  assert.ok(Math.hypot(mob.oniSpectator.goal.x-415,mob.oniSpectator.goal.y-offset) >= 54);
  const target={...mob.oniSpectator.goal};
  for(let i=0;i<350;i++){
    const before={x:mob.x,y:mob.y};
    combat.walkRing(mob,e,offset,.01,blocked);
    assert.ok(Math.hypot(mob.x-before.x,mob.y-before.y) <= .670000001);
    assert.equal(blocked(mob.x,mob.y,16,before.x),false);
  }
  e.x+=150;
  e.hazard={dash:{x:e.x,y:offset,endX:e.x+424,endY:offset,angle:0,r:192}};
  combat.planRing(ring,e,offset,blocked);
  const next=mob.oniSpectator.goal;
  assert.ok(!next || (Math.abs(next.y-offset)>214 && next.x!==target.x));
});

test("R2 third leap pillar contact immediately cancels the remaining five-chain beats", () => {
  const e={...boss(),hp:25,max:100,oniPillar:{x:180,y:offset,broken:false,hits:0}};
  const p=player(220);
  const opts={...options,oniSmash:true,oniPillar:true,playerWalkSpeed:230,now:8,stageId:"night-town"};
  combat.queueSmash(e);
  e.oniSmash.phase=2;
  let broken=false, landings=0;
  for(let i=0;i<400 && !broken;i++){
    const event=advance(e,p,.02,opts,bossAI.step);
    if (event.landed) landings++;
    broken=!!event.pillarBroken;
  }
  assert.equal(landings,2);
  assert.equal(broken,true);
  assert.equal(e.hazard.kind,"oniDown");
  assert.equal(e.hazard.duration,7);
  assert.equal(e.oniPillar.hits,3);
  assert.equal(e.oniSmash.chain,null);
  assert.equal(combat.vulnerability(e),1.3);
  assert.equal(combat.regenerationRate(e),0);
  advance(e,p,7,opts,bossAI.step);
  assert.equal(advance(e,p,.02,opts,bossAI.step).exhausted,undefined);
});

test("C3-B modes only enable in the existing isolated wave 4 and full-run routes", () => {
  const base = "?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1";
  const mode = (suffix, hostname = "127.0.0.1") => dev.nightTownOniCombat({ hostname, search:base+suffix });
  assert.equal(mode("&bossLab=1&bossWave=4&c3b=0"), "0");
  assert.equal(mode("&c3aRun=1&c3b=1"), "1");
  assert.equal(mode("&bossLab=1&bossWave=4&c3b=2"), "2");
  assert.equal(mode("&c3aRun=1&c3b=2"), "2");
  assert.equal(mode("&c3aRun=1&c3b=2", "school.example"), null);
  assert.equal(mode("&bossLab=1&bossWave=3&c3b=2"), null);
  assert.equal(mode("&bossLab=1&bossWave=3&c3b=1"), null);
  assert.equal(mode("&c3aRun=1&c3b=1", "school.example"), null);
  assert.equal(mode("&c3aRun=1"), null);
  for (const extra of [{ shield:true }, { revealT:.1 }, { isClone:true }, { bossIndex:2 }, { hp:0 }])
    assert.equal(combat.eligible({ ...boss(), ...extra }), false);
});

test("A.1 requires the exact loopback B2-A direct or full-run route", () => {
  const base = "?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1";
  const active = (suffix, hostname = "127.0.0.1") => dev.nightTownOniDuel({hostname,search:base+suffix});
  assert.equal(active("&c3aRun=1&c3b=2&oniDuel=1"),true);
  assert.equal(active("&bossLab=1&bossWave=4&c3b=2&oniDuel=1"),true);
  assert.equal(active("&bossLab=1&bossWave=3&c3b=2&oniDuel=1"),false);
  assert.equal(active("&c3aRun=1&c3b=2"),false);
  assert.equal(active("&c3aRun=1&c3b=1&oniDuel=1"),false);
  assert.equal(active("&c3aRun=1&c3b=2&oniDuel=1","school.example"),false);
});

test("B2-B needs its own local opt-in on top of A.1", () => {
  const base = "?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2";
  const enabled = (suffix, hostname = "127.0.0.1") => dev.nightTownOniFinale({hostname,search:base+suffix});
  assert.equal(enabled("&c3aRun=1&oniDuel=1&oniFinale=1"),true);
  assert.equal(enabled("&bossLab=1&bossWave=4&oniDuel=1&oniFinale=1"),true);
  assert.equal(enabled("&c3aRun=1&oniDuel=1"),false);
  assert.equal(enabled("&c3aRun=1&oniFinale=1"),false);
  assert.equal(enabled("&bossLab=1&bossWave=3&oniDuel=1&oniFinale=1"),false);
  assert.equal(enabled("&c3aRun=1&oniDuel=1&oniFinale=1", "school.example"),false);
});

test("a 50% + 25% crossing waits for the current move, full break, reading and breach recovery", () => {
  const e = {...boss(),hp:25,max:100};
  const p = player(105);
  const opts = {...options,oniBreach:true,oniFinale:true,playerWalkSpeed:230,now:10};
  combat.queueBreach(e);
  combat.queueFinale(e);
  e.hp = 52;
  e.hazard = {kind:"oniBasic",phase:"recovery",duration:.34,t:0};
  const tick = (dt, config = opts) => advance(e,p,dt,config,bossAI.step);
  assert.equal(tick(.20).finaleStarted,undefined);
  assert.equal(tick(.15).finished,true);
  e.oniPillar = {hits:3,broken:true};
  e.hazard = {kind:"oniDown",phase:"recovery",duration:7,t:0,damageMultiplier:1.3};
  assert.equal(tick(10,{...opts,paused:true}).finaleStarted,undefined);
  assert.equal(e.hazard.t,0);
  assert.equal(tick(6.99).finaleStarted,undefined);
  assert.equal(combat.vulnerability(e),1.3);
  assert.equal(tick(.02).finished,true);
  assert.equal(tick(.02).breachStarted,true);
  assert.equal(tick(2).finaleStarted,undefined);
  assert.equal(e.hazard.kind,"oniBreach");
  assert.equal(tick(.40).finaleStarted,undefined);
  assert.equal(tick(.50).finished,true);
  assert.equal(tick(.02).finaleStarted,true);
  assert.equal(e.hazard.moves[0].type,"body-rush");
  assert.equal(e.oniPillar.broken,true);
});

test("finale casts three independently locked damaging beats, then rests for 2.5 seconds", () => {
  const e = {...boss(),hp:25,max:100,oniBreachDone:true};
  const p = player(145);
  const opts = {...options,oniBreach:true,oniFinale:true,playerWalkSpeed:230,now:10};
  const hits = [];
  for (const [beat,type,damage] of [[1,"body-rush",20],[2,"oni-leap",20],[3,"oni-final-slash",18]]) {
    const started = advance(e,p,.01,opts,bossAI.step);
    const h = e.hazard;
    assert.equal(started.started,true);
    assert.equal(h.finaleBeat,beat);
    assert.equal(h.moves[0].type,type);
    assert.equal(h.phase,"telegraph");
    const lock = {...h.target};
    p.y += 24;
    advance(e,p,.01,{...opts,paused:true},bossAI.step);
    assert.deepEqual(h.target,lock);
    assert.equal(h.t,0);
    let hitCount=0;
    for (let i=0;e.hazard && i<300;i++) {
      const event = advance(e,p,.01,opts,bossAI.step);
      if (event.hit) {
        assert.equal(event.hit.damage,damage);
        assert.equal(event.hit.kind,type);
        hitCount++;
      }
    }
    hits.push(hitCount);
  }
  assert.deepEqual(hits,[1,1,1]);
  assert.equal(advance(e,p,.01,opts,bossAI.step).exhausted,true);
  assert.equal(e.hazard.kind,"oniExhausted");
  assert.equal(combat.vulnerability(e),1);
  assert.equal(advance(e,p,2.49,opts,bossAI.step).finished,undefined);
  assert.equal(advance(e,p,.02,opts,bossAI.step).finished,true);
  assert.equal(advance(e,p,.01,opts,bossAI.step).finaleStarted,undefined);
});

test("the finale skips closed walking routes and keeps the entire pillar punish when interrupted", () => {
  const opts = {...options,oniBreach:true,oniFinale:true,playerWalkSpeed:230,now:10};
  const closed = {...boss(),hp:20,max:100,oniBreachDone:true};
  const p = player(240);
  assert.equal(advance(closed,p,.01,{...opts,playerWalkSpeed:0},bossAI.step).exhausted,true);
  assert.equal(closed.hazard.kind,"oniExhausted");
  for (const [next,x] of [[0,150],[1,240],[2,150]]) {
    const e = {...boss(),hp:20,max:100,oniBreachDone:true,
      oniFinale:{next,complete:false},oniPillar:{x,y:offset,hits:2,broken:false}};
    const setup = {...opts,oniPillar:true};
    assert.equal(advance(e,p,.01,setup,bossAI.step).started,true);
    assert.equal(e.hazard.finaleBeat,next+1);
    for (let i=0;i<170 && !e.oniPillar.broken;i++) advance(e,p,.01,setup,bossAI.step);
    assert.equal(e.hazard.kind,"oniDown");
    assert.equal(e.oniFinale.complete,true);
    assert.equal(e.oniPillar.hits,3);
    assert.equal(combat.vulnerability(e),1.3);
    assert.equal(combat.pillarArmor(e),1);
    assert.equal(combat.regenerationRate(e),0);
    assert.equal(advance(e,p,6.99,setup,bossAI.step).finished,undefined);
    assert.equal(advance(e,p,.02,setup,bossAI.step).finished,true);
    assert.equal(advance(e,p,.01,setup,bossAI.step).exhausted,undefined);
  }
});

test("a blocked rush origin may approach once, then lock from the new walkable spot", () => {
  const e = {...boss(),hp:20,max:100,oniBreachDone:true};
  const p = player(200,offset+32);
  const escapeBlocked = (_x,y,r,_fromX,fromY=y) => r >= 40 && Math.min(y,fromY) < 20;
  const opts = {...options,escapeBlocked,oniBreach:true,oniFinale:true,playerWalkSpeed:230,now:10};
  const tick = dt => advance(e,p,dt,opts,bossAI.step);
  assert.equal(tick(.01).finaleStarted,true);
  assert.equal(e.hazard.kind,"oniAdvance");
  assert.equal(e.hazard.endY,32);
  assert.equal(tick(.05).hit,undefined);
  assert.ok(e.y > 0 && e.y < 32);
  assert.equal(tick(.20).finished,true);
  assert.equal(e.y,32);
  assert.equal(tick(.01).started,true);
  assert.equal(e.hazard.finaleBeat,1);
  assert.equal(e.hazard.target.y,p.y);
});

test("victory condition no longer defers for a carried parcel in the duel", () => {
  const game = fs.readFileSync(path.join(__dirname, "../js/game.js"), "utf8");
  const check = /const checkVictoryCondition = \(\) => ([^;]+);/.exec(game)[1];
  const victory = Function("bossEncounterComplete", "return " + check);
  assert.equal(victory(() => true), true);
  assert.equal(victory(() => false), false);
  assert.doesNotMatch(game, /送達最後一單/);
  assert.doesNotMatch(game, /oniDuel && job && bossEncounterComplete/);
  assert.match(game, /closeDeliveryDiagnostics\("run-won"\)/);
  const hud = require("../js/night-town-boss-hud.js");
  assert.doesNotMatch(JSON.stringify(hud.groups), /送達最後一單/);
});

const j2SourceText = fs.readFileSync(path.join(__dirname, "../js/game.js"), "utf8");
const j2Probe = `
  window.j2Probe = {
    pickListening() {
      if (!orders.length) makeOrder();
      inter = orders[0];
      inter.mode = "listening";
      inter.marksAtDispatch = 2;
      interact();
      return job;
    },
    quitToMenu() { activateMenu("menu"); activateMenu("exit-confirm"); },
    sequence: () => victorySeq,
    roam() { beginVictoryRoam(); },
    settle() { returnToSettlement(); },
    jumpFinal() { jumpToBossWave(BOSS_TIMES.length - 1); },
    duelBoss(hp = 10) {
      const boss = { x: P.x + 130, y: P.y, type: "boss", stageId: STAGE.id, bossIndex: 3,
        max: hp, hp, final: true, officialWaveBoss: true, quizzed: true, shield: false,
        trialBoss: { id: "night-town-oni" } };
      enemies = [boss];
      beginOniDuel(boss);
      return boss;
    },
    cloneBoss(hp = 10) {
      const boss = { x: P.x + 80, y: P.y, type: "boss", stageId: STAGE.id, bossIndex: 3,
        max: hp, hp, final: true, isClone: true, quizzed: true, shield: false };
      enemies.push(boss);
      return boss;
    },
    oniDuel: () => !!oniDuel,
    setReading() { if (job) { job.reading = true; job.barrierTimer = 10; } },
    finisherReady() { finisherImage = { complete: true, naturalWidth: 1670, naturalHeight: 942 }; },
    finisherRemaining: () => finisherRemaining,
    schedule: () => bossSchedule.snapshot(),
    cardRaw: () => { try { return localStorage.getItem(window.CARD_DELIVERY.cardKey(location)); } catch (_) { return null; } }
  };
`;
const j2GameSource = j2SourceText.slice(0, j2SourceText.lastIndexOf("})();")) + j2Probe + "})();";

for (const timing of ["late","during audio teardown"]) test("pause exit revokes listening callbacks " + timing, async () => {
  const game = loadGame({ gameSource: j2GameSource, deliveryListening: true, seed: 7411,
    location: {hostname:"127.0.0.1",search:"?dev=1&s3play=1&stage=night-town"} });
  game.start("night-town");
  let report, current;
  const audio = game.env.AUDIO;
  game.env.AUDIO = new Proxy(audio, {get: (target, name) =>
    name === "speakRecorded" ? (_, callback) => { report = callback; } :
    name === "leaveStageAudio" && timing !== "late" ? () => report("interrupted") : target[name]});
  game.env.DELIVERY_LISTENING.prepare = (_p,_w,_pool,_media,valid) => {
    current = valid;
    return Promise.resolve();
  };
  const picked = game.env.j2Probe.pickListening();
  const before = game.snapshot(), cards = game.env.j2Probe.cardRaw();
  assert.ok(current());
  game.setState("pause");
  game.env.j2Probe.quitToMenu();
  if (timing === "late") report("heard");
  await Promise.resolve();
  const after = game.snapshot();
  assert.equal(after.state, "menu");
  assert.equal(current(), false, "stale image results must be ignored");
  assert.ok(!picked.parcel.audioHeard, "stale audio must be ignored");
  assert.ok(!picked.parcel.fallback, "audio teardown must not downgrade the cancelled order");
  assert.equal(after.job, null);
  assert.equal(after.orders.length, 0);
  assert.equal(game.pendingPickup(), null);
  for (const key of ["failed","delivered","xp","score"]) assert.equal(after[key],before[key]);
  assert.equal(game.env.j2Probe.cardRaw(),cards);
});

function j2Boot(carry) {
  const game = loadGame({
    gameSource: j2GameSource, seed: 7411,
    location: { hostname: "127.0.0.1", search: "?dev=1&s3play=1&stage=night-town" }
  });
  game.start("night-town");
  game.stopSpawns();
  let jobWord = null;
  if (carry) {
    assert.equal(game.prepareOrder(), true, "fixture creates a carried parcel");
    jobWord = game.snapshot().job.word.jp;
    assert.ok(game.env.j2Probe.schedule());
  }
  game.env.j2Probe.jumpFinal();
  const boss = game.env.j2Probe.duelBoss(10);
  assert.equal(game.env.j2Probe.oniDuel(), true, "fixture enters the formal Oni duel");
  assert.equal(boss.bossIndex, 3);
  return { game, boss, jobWord };
}

test("runtime: carried parcel is cancelled when the last formal boss dies in the duel", () => {
  const { game, boss, jobWord } = j2Boot(true);
  const before = game.snapshot();
  assert.ok(before.job, "player carries cargo into the duel kill");
  assert.equal(before.job.word.jp, jobWord);
  const cardBefore = game.env.j2Probe.cardRaw();
  const speakBefore = game.audioCalls.filter(c => c === "speak").length;
  game.hurt(boss, 999);
  const after = game.snapshot();
  assert.equal(after.state, "victory");
  assert.ok(after.victorySeq && after.victorySeq.boss, "victory sequence starts on the final kill");
  assert.equal(after.victorySeq.boss.final, true);
  assert.equal(after.victorySeq.boss.bossIndex, 3);
  assert.equal(after.job, null, "carried parcel is cancelled, not delivered");
  assert.deepEqual([...after.orders], []);
  assert.equal(after.delivered, before.delivered, "no delivery credit");
  assert.equal(after.failed, before.failed, "cancelled parcel is not a failure");
  assert.equal(after.xp, before.xp, "no delivery XP");
  assert.equal(after.score, before.score + 400, "only the ordinary boss-kill score remains");
  assert.equal(game.audioCalls.filter(c => c === "speak").length, speakBefore,
    "final kill does not replay the delivery word");
  assert.equal(game.env.j2Probe.cardRaw(), cardBefore, "no card-mark stamp is written");
  assert.deepEqual([...game.env.j2Probe.schedule().defeated].sort(), [0, 1, 2, 3]);

  // Same-frame re-entry / repeated hurt cannot start a second sequence or re-score.
  const clone = after.enemies.find(e => e.dying);
  assert.ok(clone);
  game.hurt(boss, 999);
  game.hurt(clone, 999);
  const again = game.snapshot();
  assert.equal(again.state, "victory");
  assert.equal(again.score, after.score);
  assert.equal(again.delivered, after.delivered);
  assert.equal(again.victorySeq.boss, after.victorySeq.boss);

  for (let f = 0; game.snapshot().state === "victory" && f < 400; f++) game.stepFrame(50);
  assert.equal(game.snapshot().state, "won");
  assert.equal(game.snapshot().runSummary.delivered, before.delivered);
  const {runSummary} = game.snapshot(), victorySeq = game.env.j2Probe.sequence();
  assert.ok(victorySeq.blasts > 1 && victorySeq.bossGone && victorySeq.ignited);
  game.env.j2Probe.roam();
  game.stepFrame(50);
  assert.equal(game.snapshot().state, "roam");
  game.env.j2Probe.settle();
  assert.equal(game.snapshot().state, "won");
  assert.equal(game.snapshot().runSummary, runSummary);
  assert.equal(game.env.j2Probe.sequence(), victorySeq);
});

test("runtime: no-cargo final kill enters the same victory sequence", () => {
  const { game, boss } = j2Boot(false);
  const before = game.snapshot();
  assert.equal(before.job, null);
  game.hurt(boss, 999);
  const after = game.snapshot();
  assert.equal(after.state, "victory");
  assert.ok(after.victorySeq && after.victorySeq.boss.final);
  assert.equal(after.delivered, before.delivered);
  assert.equal(after.score, before.score + 400);
});

test("runtime: reading parcel and finisher cut-in still start victory once, in order", () => {
  const { game, boss } = j2Boot(true);
  game.env.j2Probe.setReading();
  game.env.j2Probe.finisherReady();
  const before = game.snapshot();
  assert.equal(before.job.reading, true);
  const finalDeathBefore = game.audioCalls.filter(c => c === "finalBossDeath").length;
  game.hurt(boss, 999);
  const after = game.snapshot();
  assert.equal(after.state, "victory", "reading does not defer victory for the parcel");
  assert.ok(after.victorySeq, "victory sequence is created behind the finisher");
  assert.equal(after.job, null);
  assert.equal(after.delivered, before.delivered);
  assert.ok(game.env.j2Probe.finisherRemaining() > 0, "finisher cut-in keeps its existing lead-in");
  assert.equal(game.audioCalls.filter(c => c === "finalBossDeath").length, finalDeathBefore,
    "dedicated final-boss sound waits for the finisher, as before");
  for (let f = 0; f < 80 && game.env.j2Probe.finisherRemaining() > 0; f++) game.stepFrame(50);
  assert.equal(game.env.j2Probe.finisherRemaining(), 0);
  assert.equal(game.env.j2Probe.sequence().t, 0, "cut-in cannot consume the V3 victory window");
  assert.equal(game.env.j2Probe.sequence().blasts, 0, "no rupture before the cut-in ends");
  assert.equal(game.audioCalls.filter(c => c === "finalBossDeath").length, finalDeathBefore + 1);
  game.hurt(boss, 999);
  assert.equal(game.snapshot().delivered, before.delivered);
});

test("runtime: non-final wave and clone kills with cargo do not win early", () => {
  // Non-final official wave.
  {
    const game = loadGame({
      gameSource: j2GameSource, seed: 7412,
      location: { hostname: "127.0.0.1", search: "?dev=1&s3play=1&stage=night-town" }
    });
    game.start("night-town");
    game.stopSpawns();
    assert.equal(game.prepareOrder(), true);
    game.setElapsed(180 - 0.025);
    for (let tries = 0; tries < 24 && !game.env.j2Probe.schedule().spawned.includes(0); tries++) game.update(0.05);
    const wave1 = game.snapshot().enemies.find(e => e.type === "boss" && e.bossIndex === 0 && e.hp > 0);
    assert.ok(wave1, "wave 1 spawns on schedule");
    wave1.shield = false;
    game.hurt(wave1, 9999);
    const snap = game.snapshot();
    assert.equal(snap.state, "play");
    assert.equal(snap.victorySeq, null);
    assert.ok(snap.job, "parcel is retained after a non-final kill");
    assert.deepEqual([...game.env.j2Probe.schedule().defeated], [0]);
  }
  // Final-wave clone is not an official defeat.
  {
    const { game } = j2Boot(true);
    const beforeDelivered = game.snapshot().delivered;
    const clone = game.env.j2Probe.cloneBoss(10);
    game.hurt(clone, 999);
    const snap = game.snapshot();
    assert.equal(snap.state, "play");
    assert.equal(snap.victorySeq, null);
    assert.ok(snap.job, "parcel is retained after a clone kill");
    assert.equal(snap.delivered, beforeDelivered);
    assert.deepEqual([...game.env.j2Probe.schedule().defeated].sort(), [0, 1, 2]);
  }
});

test("the duel moves ordinary enemies and bullets out of combat, preserving prior Bosses and hazards", () => {
  const final = boss();
  const earlier = {...boss(),bossIndex:1,final:false,shield:true};
  const normal = Array.from({length:32},(_,idx)=>({type:idx===0?"mis":"ghost",x:idx*9,y:1,hp:100}));
  const ordinary = {x:1,y:2,vx:0,vy:1,life:.3};
  const owned = {bossHazard:true,life:.4};
  const earlierShot = {shooter:earlier,life:.5};
  const field = combat.prepareDuel(player(0),[earlier,...normal,final],[ordinary,owned,earlierShot],()=>false);
  assert.deepEqual(field.bosses,[earlier,final]);
  assert.ok(normal.every(e=>e.hp===0));
  assert.equal(field.audience.length,16);
  assert.ok(field.audience.every(e=>!normal.includes(e) && e.walking && Math.hypot(e.endX,e.endY-offset)>=350));
  assert.equal(new Set(field.audience.map(e=>[e.endX,e.endY].join(","))).size,16);
  assert.deepEqual(field.bossShots,[owned,earlierShot]);
  assert.deepEqual(field.fadingShots,[{x:1,y:2,vx:0,vy:1}]);
});

test("intact pillar halves player damage in A.1 and broken pillar ends armor permanently", () => {
  const e = boss();
  assert.equal(combat.pillarArmor(e),1);
  e.oniPillar={hits:0,broken:false};
  assert.equal(combat.pillarArmor(e),.5);
  assert.equal(combat.regenerationRate(e),.003);
  e.oniPillar.hits=2;
  assert.equal(combat.pillarArmor(e),.5);
  e.oniPillar.hits=3;
  e.oniPillar.broken=true;
  e.hazard={kind:"oniDown",t:0,duration:7,damageMultiplier:1.3};
  assert.equal(combat.pillarArmor(e),1);
  assert.equal(combat.vulnerability(e),1.3);
  assert.equal(combat.regenerationRate(e),0);
  delete e.hazard;
  assert.equal(combat.pillarArmor(e),1);
  assert.equal(combat.vulnerability(e),1);
});

test("armor comparisons are isolated to the local full Boss shortcut and show their live reduction", () => {
  const dev = require('../js/dev-mode.js');
  const hud = require('../js/night-town-boss-hud.js');
  const loc = (hostname, armor, test = 'boss') => ({hostname, search:`?dev=1&oniTest=${test}&oniArmor=${armor}`});
  const actor = {...boss(),oniPillar:{hits:0,broken:false}};
  for (const reduction of [50,80,90]) {
    const route = loc('127.0.0.1',reduction);
    assert.equal(dev.nightTownOniTest(route),'boss');
    assert.equal(dev.nightTownOniArmor(route),reduction);
    assert.equal(combat.pillarArmor(actor,reduction),(100-reduction)/100);
    assert.match(hud.armor(0,true,reduction),new RegExp(`${reduction}%`));
  }
  assert.equal(dev.nightTownOniTest(loc('192.168.50.107',90)),null);
  assert.equal(dev.nightTownOniTest(loc('example.com',90)),null);
  assert.equal(dev.nightTownOniTest(loc('127.0.0.1',90,'run')),null);
  assert.equal(dev.nightTownOniTest(loc('127.0.0.1',100)),null);
});

test("formal Oni applies one armor state before, during and after the seven-second break", () => {
  const e = boss();
  const {intact,broken} = combat.formalPillarArmor;
  const damage = () => 100*combat.pillarArmor(e,intact,broken)*combat.vulnerability(e);
  assert.deepEqual([intact,broken],[80,50]);
  assert.equal(damage(),20); // Terrain and art can defer physical pillar placement.
  e.oniPillar = {hits:2,broken:false};
  assert.equal(damage(),20);
  assert.equal(combat.regenerationRate(e),.003);
  e.oniPillar = {hits:3,broken:true};
  e.hazard = {kind:"oniDown",t:0,duration:7,damageMultiplier:1.3};
  assert.equal(damage(),65);
  assert.equal(combat.regenerationRate(e),0);
  e.hazard.t = 6.999;
  assert.equal(damage(),65);
  e.hazard.t = 7;
  assert.equal(damage(),50);
  delete e.hazard;
  assert.equal(damage(),50);
  assert.equal(combat.regenerationRate(e),0);
  const hud = require('../js/night-town-boss-hud.js');
  assert.equal(hud.armorText(intact),"妖力護甲・減傷 80%・回血中");
  assert.equal(hud.armor(3,true,broken,true),"妖力護甲・減傷 50%");
});

test("half-HP crossing survives healing and waits for the full downed and paused windows", () => {
  const e = {...boss(),hp:50,max:100,oniPillar:{x:10,y:offset,broken:true,hits:3}};
  e.hazard = {kind:"oniDown",t:0,duration:7,damageMultiplier:1.3};
  const pillar = e.oniPillar;
  const wall = {x:240,y:offset};
  const opts = {...options,oniBreach:true,breachWall:wall,now:10};
  const p = player(380);
  combat.queueBreach(e);
  e.hp = 55;
  assert.equal(combat.vulnerability(e), 1.3);
  assert.equal(advance(e,p,12,{...opts,paused:true}).breachStarted,undefined);
  assert.equal(e.hazard.t,0);
  assert.equal(advance(e,p,6.99,opts).breachStarted,undefined);
  assert.equal(combat.vulnerability(e),1.3);
  assert.equal(advance(e,p,.02,opts).finished,true);
  assert.equal(advance(e,p,.02,opts).breachStarted,true);
  assert.equal(e.hazard.kind,"oniBreach");
  assert.equal(advance(e,p,3,{...opts,paused:true}).wallCollapsed,undefined);
  assert.equal(wall.collapsedAt,undefined);
  assert.equal(advance(e,p,2,opts).wallCollapsed,wall);
  assert.equal(wall.collapsedAt,10);
  assert.equal(advance(e,p,1,opts).finished,true);
  e.hp = 49;
  combat.queueBreach(e);
  assert.equal(advance(e,p,.02,opts).breachStarted,undefined);
  assert.equal(e.oniPillar,pillar);
  assert.equal(combat.regenerationRate(e),0);
});

test("street collapse only hits inside the warning once and preserves an intact pillar", () => {
  const prior = globalThis.BOSS_AI;
  try {
    globalThis.BOSS_AI = { walkingExit: (_p, opts, _time, _extended, [outside]) => {
      assert.equal(opts.playerWalkSpeed,230);
      return outside(player(397)) ? {x:397} : null;
    }};
    const e = {...boss(),hp:49,max:100,oniPillar:{x:-200,y:offset,broken:false,hits:1}};
    const wall = {x:240,y:offset};
    const opts = {...options,oniBreach:true,breachWall:wall,playerWalkSpeed:230,now:20};
    const p = player(250);
    assert.equal(advance(e,p,.02,opts).breachStarted,true);
    assert.equal(advance(e,p,2,opts).hit?.damage,10);
    assert.equal(advance(e,p,.05,opts).hit,undefined);
    assert.equal(e.oniPillar.hits,1);
    assert.equal(combat.regenerationRate(e),.003);
    globalThis.BOSS_AI = {walkingExit:()=>null};
    const blocked = {...boss(),hp:49,max:100};
    const secondWall = {x:240,y:offset};
    assert.equal(advance(blocked,p,.02,{...opts,breachWall:secondWall}).breachStarted,true);
    const result = advance(blocked,p,2,{...opts,breachWall:secondWall});
    assert.equal(result.wallCollapsed,secondWall);
    assert.equal(result.hit,null);
  } finally {
    globalThis.BOSS_AI = prior;
  }
});

test("foot-point pursuit stops before the body and has a separate re-engagement threshold", () => {
  const e = boss(), p = player(200);
  assert.equal(combat.pursuit(e, p, offset), 122);
  p.x = 78;
  assert.equal(combat.pursuit(e, p, offset), 0);
  p.x = 119;
  assert.equal(combat.pursuit(e, p, offset), 0);
  p.x = 121;
  assert.equal(combat.pursuit(e, p, offset), 43);
  p.x = 45;
  assert.equal(combat.pursuit(e, p, offset), -33);
  assert.equal(combat.blocksPlayer(e, player(60), 54, offset, offset), true);
  assert.equal(combat.blocksPlayer(e, player(40), 49, offset, offset), false);
});

test("basic swing locks facing, hits once, and the next attack uses the straight strike", () => {
  const e = boss(), p = player(90);
  assert.equal(advance(e,p).started, true);
  assert.equal(e.hazard.title, "狼牙橫掃");
  assert.equal(e.hazard.angle, 0);
  assert.equal(e.hazard.phase, "telegraph");
  const hits = [];
  for (let i=0; i<50; i++) {
    const result = advance(e,p);
    if (result.hit) hits.push(result.hit);
  }
  assert.deepEqual(hits.map(hit => [hit.damage,hit.knock.remaining]), [[7,38]]);
  assert.ok(!e.hazard && e.oniBasic.cooldown > 0);
  for (let i=0; i<80 && !e.hazard; i++) advance(e,p);
  assert.equal(e.hazard.title, "狼牙直劈");
  const strike = [];
  for (let i=0; i<53; i++) {
    const result = advance(e,p);
    if (result.hit) strike.push(result.hit);
  }
  assert.deepEqual(strike.map(hit => [hit.damage,hit.knock.remaining]), [[9,54]]);
});

test("leaving the locked arc or stepping behind a wall causes a clean miss", () => {
  for (const [escape, wall] of [[player(0,offset+100),false],[player(170),false],[player(90),true]]) {
    const e = boss();
    advance(e,player(90));
    for (let i=0; i<55; i++)
      assert.equal(advance(e,escape,.02,{...options,escapeBlocked:() => wall}).hit ?? null,null);
    assert.equal(e.hazard,undefined);
  }
});

test("specials own their cast and recovery, and normal attacks fit between special timings", () => {
  const e = boss(), p = player(90);
  e.hazard = { kind:"c3aSignature", phase:"recovery" };
  const finish = () => { delete e.hazard; e.attackCd = 2.3; return { finished:true }; };
  assert.equal(advance(e,p,.02,options,finish).finished,true);
  assert.equal(advance(e,p,.02,{...options,paused:true}).started,undefined);
  for (let i=0; i<22; i++) assert.equal(advance(e,p).started,undefined);
  for (let i=0; i<10 && !e.hazard; i++) advance(e,p);
  assert.equal(e.hazard?.kind,"oniBasic");
  const before = e.hazard.t;
  advance(e,p,.2,{...options,paused:true});
  assert.equal(e.hazard.t,before);
  const ready = boss();
  ready.attackCd = .02;
  advance(ready,p,.02,options,() => {
    ready.hazard = { kind:"c3aSignature", phase:"telegraph" };
    return { started:true };
  });
  assert.equal(ready.hazard.kind,"c3aSignature");
});

test("pillar placement finds an open approach and a walking exit without shoes", () => {
  const e = boss(), p = player(102);
  const pillar = combat.placePillar(e,p,options);
  assert.ok(pillar.x >= 160 && pillar.y === offset);
  assert.equal(combat.placePillar(e,p,{...options,escapeBlocked:()=>true}),null);
  assert.equal(combat.placePillar(e,p,{...options,escapeBlocked:(x,y,r,fx=x,fy=y) =>
    Math.abs(y-fy)>45 || Math.abs(x-fx)>45
  }),null);
});

test("three independent heavy hits break the pillar once and hold a complete punish window", () => {
  const e = boss(), p = player(120,offset+240);
  e.oniPillar={x:160,y:offset,broken:false};
  e.hazard={kind:"c3aSignature",oni:true,phase:"active",angle:0,dash:{r:192},
    moves:[{type:"body-rush"}],index:0};
  const rush = actor => { actor.x=250; return {}; };
  const opts={...options,oniPillar:true};
  assert.equal(combat.regenerationRate(e),.003);
  for(let i=1;i<=2;i++) {
    const result=advance(e,p,.12,opts,rush);
    assert.equal(result.pillarDamaged,e.oniPillar);
    assert.equal(e.oniPillar.hits,i);
    assert.equal(e.oniPillar.broken,false);
    assert.equal(e.x,250);
    e.x=0;
    advance(e,p,.12,opts,rush);
    assert.equal(e.oniPillar.hits,i,'same cast cannot count twice');
    e.x=0;
    e.hazard={kind:"c3aSignature",oni:true,phase:"active",angle:0,dash:{r:192},moves:[{type:"body-rush"}],index:0};
  }
  const impact=advance(e,p,.12,opts,rush);
  assert.equal(impact.pillarBroken,e.oniPillar);
  assert.equal(combat.regenerationRate(e),0);
  assert.equal(e.x,70);
  assert.equal(e.hazard.kind,"oniDown");
  assert.equal(e.hazard.duration,7);
  assert.equal(combat.vulnerability(e),1.3);
  assert.equal(combat.vulnerability({...e,shield:true}),1);
  assert.equal(combat.vulnerability({...e,bossIndex:2}),1);
  assert.equal(e.oniPillar.broken,true);
  const unexpected=()=>assert.fail("Downed boss started another move");
  for(let i=0;i<58;i++) advance(e,p,.12,opts,unexpected);
  advance(e,p,.30,{...opts,paused:true},unexpected);
  assert.equal(e.hazard.kind,"oniDown");
  assert.equal(advance(e,p,.12,opts,unexpected).finished,true);
  assert.equal(e.hazard,undefined);
  assert.equal(combat.vulnerability(e),1);
  assert.equal(combat.regenerationRate(e),0);
  assert.equal(combat.regenerationRate(boss()),0);
  assert.equal(e.oniPillar.broken,true);
});

test("a miss, wall stop, overlap at cast start, or an unexecuted attack cannot break the pillar", () => {
  const cast = (end, position, type="body-rush", stage="active") => {
    const e=boss();
    e.oniPillar={...position,broken:false,hits:2};
    e.hazard={kind:"c3aSignature",oni:true,phase:stage,dash:{r:192},moves:[{type}],index:0};
    advance(e,player(30),.12,{...options,oniPillar:true},actor=>{actor.x=end; return {};});
    return e.oniPillar.broken;
  };
  assert.equal(cast(250,player(160,offset+94)),false);
  assert.equal(cast(60,player(160)),false);
  assert.equal(cast(250,player(160,offset+80)),true);
  assert.equal(cast(250,player(25)),false);
  assert.equal(cast(250,player(160),"oni-spin"),false);
  assert.equal(cast(250,player(160),"body-rush","telegraph"),false);
});

test("leap landing and active spin can break a pillar within actual attack radius, never through walls", () => {
  const cast = (type, phase, x, y, wall = false) => {
    const e = boss();
    e.oniPillar = {x,y,broken:false,hits:2};
    const mark = {x:160,y:offset,r:148};
    e.hazard = {kind:"c3aSignature",oni:true,phase,angle:0,moves:[{type}],index:0,
      marks:[mark],shapes:[{x:0,y:offset,r:132}]};
    const impact = advance(e,player(400),.12,{...options,oniPillar:true,escapeBlocked:()=>wall},actor=>{
      actor.x=160;
      return {landed:type==="oni-leap" && phase==="air"};
    });
    return [e.oniPillar.broken,impact.pillarBroken ? e.hazard.duration : null];
  };
  assert.deepEqual(cast("oni-leap","air",160,offset+140),[true,7]);
  assert.deepEqual(cast("oni-leap","air",160,offset+149),[false,null]);
  assert.deepEqual(cast("oni-leap","telegraph",160,offset),[false,null]);
  assert.deepEqual(cast("oni-spin","active",80,offset+130),[true,7]);
  assert.deepEqual(cast("oni-spin","active",80,offset+133),[false,null]);
  assert.deepEqual(cast("oni-spin","recovery",80,offset),[false,null]);
  assert.deepEqual(cast("oni-spin","active",80,offset,true),[false,null]);
  assert.deepEqual(cast("oni-leap","air",160,offset,true),[false,null]);
});

test("the intact base blocks approach, and rush damage is clipped at the breaking point", () => {
  for (const [x, expected] of [[350,null],[160,20]]) {
    const e=boss();
    e.oniPillar={ x:160,y:offset,broken:false,hits:2 };
    e.hazard={kind:"c3aSignature",oni:true,phase:"active",angle:0,dash:{r:192},
      moves:[{type:"body-rush"}],index:0};
    assert.equal(combat.blocksPlayer(e,player(204),196,offset,offset),true);
    assert.equal(combat.blocksPlayer(e,player(187),196,offset,offset),false);
    const impact=advance(e,player(x),.12,{...options,oniPillar:true},actor=>{
      actor.x=250;
      return {hit:{damage:20}};
    });
    assert.equal(impact.hit?.damage ?? null,expected);
    assert.equal(combat.blocksPlayer(e,player(204),196,offset,offset),false);
  }
});

test("R3 rush collateral stops at the actual pillar break and respects wall occlusion", () => {
  const e={...boss(),max:100,oniPillar:{x:160,y:offset,hits:2,broken:false}};
  e.hazard={kind:"c3aSignature",oni:true,phase:"active",t:0,duration:.55,offset,angle:0,index:0,
    moves:[{type:"body-rush",damage:20}],dash:{x:0,y:offset,endX:420,endY:offset,r:192,angle:0},lanes:[],marks:[]};
  const mob=(x,y)=>({type:"ghost",x,y,hp:8,max:8,oniSpectator:{}});
  const near=mob(210,offset), far=mob(350,offset), behindWall=mob(140,offset-45);
  const event=advance(e,player(350),.4,{...options,oniPillar:true,
    escapeBlocked:(x,y,r)=>r===6 && y===behindWall.y,
    hitSpectators:(h,dmg,contact,knock,heavy)=>
      combat.hitSpectators([near,far,behindWall],h,dmg,contact,knock,heavy,(target,amount)=>target.hp-=amount)
  },bossAI.step);
  assert.equal(event.pillarBroken,e.oniPillar);
  assert.ok(Math.abs(e.x-70)<1e-9);
  assert.equal(event.hit,null);
  assert.ok(near.hp<=0);
  assert.equal(far.hp,8);
  assert.equal(behindWall.hp,8);
});

test("S3 final unseal shares the S1/S2 crowd watch; wrong answers and mini bosses do not trigger it", () => {
  const boot = () => {
    const game = loadGame({ seed: 7411, location: { hostname: "127.0.0.1", search: "?dev=1&stage=sakura-pass" } });
    game.start("sakura-pass");
    game.stopSpawns();
    return game;
  };
  const placeBoss = (game, bossIndex) => {
    game.prepareBoss();
    const bs = game.snapshot().enemies.at(-1);
    Object.assign(bs, { stageId: "sakura-pass", bossIndex, final: bossIndex === 3,
      officialWaveBoss: true, trialBoss: { id: bossIndex === 3 ? "sakura-tengu" : "sakura-guardian" },
      hp: 9999, max: 9999, speed: 0 });
    game.moveBoss(180);
    game.unlockBoss();
    return bs;
  };
  const mob = (game, fields) => game.addMob({ hp: 5000, max: 5000, ...fields });

  { // Final boss: wrong answer keeps the seal; correct unseal starts the watch.
    const game = boot();
    const bs = placeBoss(game, 3);
    const snap0 = game.snapshot();
    const ghost = mob(game, { type: "ghost", x: snap0.x + 70, y: snap0.y, speed: 120 });
    const shooter = mob(game, { type: "shooter", x: snap0.x + 260, y: snap0.y - 40, speed: 80 });
    const owned = { x: bs.x, y: bs.y, vx: 0, vy: 0, life: 99, bossHazard: true };
    snap0.enemyBullets.push(owned);
    game.addEnemyBullets(2);
    assert.equal(game.snapshot().enemyBullets.length, 3);
    const wrong = game.snapshot().bossQ.ans.findIndex(w => w.jp !== bs.word.jp);
    game.answerBoss(wrong);
    assert.equal(bs.shield, true, "wrong answer must not unseal");
    assert.equal(ghost.oniSpectator, undefined, "wrong answer must not start the watch");
    assert.equal(game.snapshot().enemyBullets.length, 3);
    game.setCurseSeconds(0);
    game.unlockBoss();
    const right = game.snapshot().bossQ.ans.findIndex(w => w.jp === bs.word.jp);
    game.answerBoss(right);
    assert.equal(bs.quizzed, true);
    assert.equal(bs.shield, false);
    assert.ok(ghost.oniSpectator && shooter.oniSpectator, "ordinary mobs become spectators on unseal");
    assert.ok(ghost.oniSpectator.distance >= 480 && ghost.oniSpectator.distance <= 780);
    assert.ok(ghost.oniSpectator.playerDistance >= 270 && ghost.oniSpectator.playerDistance <= 420);
    assert.equal(game.snapshot().enemyBullets.length, 1, "only boss-owned shots survive");
    assert.equal(game.snapshot().enemyBullets[0], owned);
    // Isolate ordinary mobs from the boss's own casts, then run real frames.
    bs.x = snap0.x + 2500;
    const oilBefore = game.snapshot().oil;
    const dist0 = Math.hypot(ghost.x - snap0.x, ghost.y - snap0.y);
    const count0 = game.snapshot().enemies.length;
    game.spawnEnemy(1, 560, 0, false);
    assert.equal(game.snapshot().enemies.length, count0, "spawn is suppressed during the watch");
    for (let i = 0; i < 180; i++) game.update(1 / 60);
    const snap1 = game.snapshot();
    assert.equal(snap1.state, "play");
    assert.ok(snap1.oil > oilBefore - 3, "spectators deal no contact or shooter damage (lamp decay only)");
    assert.ok(Math.hypot(ghost.x - snap1.x, ghost.y - snap1.y) >= dist0 - 1,
      "spectator ghost must not approach the player");
    assert.equal(snap1.enemyBullets.length, 1, "spectator shooter never fires");
    // Boss death ends the watch and restores ordinary spawning.
    game.hurt(bs, 999999);
    for (let i = 0; i < 30; i++) game.update(1 / 60);
    assert.ok(bs.hp <= 0 || bs.dying);
    const countDead = game.snapshot().enemies.length;
    for (let a = 0; a < 8 && game.snapshot().enemies.length === countDead; a++)
      game.spawnEnemy(1, 560, a * Math.PI / 4, false);
    assert.ok(game.snapshot().enemies.length > countDead, "spawn resumes after boss death");
  }

  { // Mini boss (wave 2): unseal must not start the final watch.
    const game = boot();
    const bs = placeBoss(game, 1);
    const snap0 = game.snapshot();
    const ghost = mob(game, { type: "ghost", x: snap0.x + 70, y: snap0.y, speed: 120 });
    game.addEnemyBullets(1);
    const right = game.snapshot().bossQ.ans.findIndex(w => w.jp === bs.word.jp);
    game.answerBoss(right);
    assert.equal(bs.quizzed, true);
    assert.equal(bs.shield, false);
    assert.equal(ghost.oniSpectator, undefined, "mini-boss unseal must not tag spectators");
    assert.equal(game.snapshot().enemyBullets.length, 1, "mini-boss unseal must not clear shots");
  }
});
