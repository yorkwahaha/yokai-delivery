"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const source = name => fs.readFileSync(path.join(__dirname,"../js",name+".js"),"utf8");

function runtime(id, _archivedMode, enemies, options = {}) {
  const env = {window:{VIEWPORT:{tiltScale:()=>options.tilt ?? 1},
    DEV_MODE:{isLoopback:()=>options.localAudio===true}}};
  vm.createContext(env);
  for (const file of ["game-skill-fields","game-silk-art","game-skill-expansion"]) vm.runInContext(source(file),env);
  const api = env.window.GAME_SKILL_EXPANSION;
  const spec = api.spec(id,options.level ?? 5,{mutations:options.mutations});
  const combat = api.create(), damage = [];
  const player = {x:0,y:0,faceAng:0};
  const blocked = options.blocked ?? (()=>false);
  const step = (dt=1/60) => combat.tick(dt,{player,enemies,levels:{[id]:spec.level},blocked,
    solids:options.solids,bounds:options.bounds,knock:options.knock,cue:options.cue,random:apiRandom,running:()=>true,resolve:()=>spec,hit(e,amount,_crit,feedback){
      if (options.reject?.(e,feedback)) return false;
      e.hp-=amount;
      damage.push({e,amount,feedback});
      return options.contactCue ?? true;
    }});
  const apiRandom=api.randomFor(1201);
  return {api,combat,damage,spec,player,blocked,step,enemies};
}

const enemy = (x,y,type="ghost",extra={}) => ({x,y,type,hp:1000,...extra});

for (const count of [40,96,110]) test(`Wind retains every cut at ${count} residents and keeps labels local`,()=>{
  function run(mode) {
    const wave=Array.from({length:count},()=>enemy(240,0));
    const r=runtime("wind_hole",mode,wave);
    let peak=0;
    for(let i=0;i<90;i++) {
      for(const e of wave) {e.x=240;e.y=0;}
      r.step();
      peak=Math.max(peak,r.combat.visuals(r.player).length);
    }
    assert.ok(peak<=count*2+32,`visual peak ${peak}`);
    for (const e of wave) assert.equal(r.damage.filter(h=>h.e===e).length,8);
    const total=r.damage.map(h=>[wave.indexOf(h.e),h.amount]);
    r.combat.reset();
    assert.equal(r.combat.visuals(r.player).length,0);
    return total;
  }
  run();
  const wave=Array.from({length:count},()=>enemy(240,0));
  const r=runtime("wind_hole","combat-d23",wave);
  r.step();
  const labels=r.combat.visuals(r.player).filter(f=>f.event==="cutLabel");
  assert.equal(labels.length,count);
  assert.ok(labels.every((f,i)=>f.local && Math.abs(f.x-wave[i].x)<=7.001));
});

test("Wind keeps the cut ledger and uses one decimal",()=>{
  function sample(mode) {
    const wave=Array.from({length:40},()=>enemy(240,0));
    const r=runtime("wind_hole",mode,wave);
    r.step();
    const labels=r.combat.visuals(r.player).filter(e=>e.event==="cutLabel");
    if(mode==="combat-d24") assert.ok(labels.length===40 && labels.every(e=>e.stock && /^\d+(\.\d)?$/.test(e.value)));
    for(let i=0;i<90;i++){
      for(const e of wave){e.x=240;e.y=0;}
      r.step();
    }
    return r.damage.map(h=>[wave.indexOf(h.e),h.amount]);
  }
  assert.equal(sample("combat-d24").length,320);
});

test("Lateral ball uses half the live bow knock distance and keeps both sides in a crowd",()=>{
  const {loadGame}=require("./helpers/game-runtime.cjs");
  const gameSource=source("game").replace("  initFusionBridge();", `
    window.knockProbe={knockback,moveKnockback,wall:rect=>solids.push(rect)};
    initFusionBridge();`);
  const g=loadGame({gameSource}),{knockback,moveKnockback,wall}=g.env.knockProbe;
  g.clearSolids();
  const bowTarget=enemy(150,0),bowHits=[];
  const bow=runtime("hamaya",undefined,[bowTarget],{knock:(...args)=>bowHits.push(args)});
  for(let i=0;i<65;i++) bow.step();
  assert.equal(bowHits.length,1);
  knockback(...bowHits[0]);
  while(bowTarget.knockQueue.length)moveKnockback(bowTarget,1/60);
  const bowTravel=Math.hypot(bowTarget.x-150,bowTarget.y);
  assert.ok(Math.abs(bowTravel-260)<1e-6);

  for(const angle of [0,.48]){
    const ux=Math.cos(angle),uy=Math.sin(angle),normal={x:-uy,y:ux};
    const anchor=enemy(74*ux,74*uy),pack=[];
    const hits=new Map();
    const r=runtime("ice_ball",undefined,[anchor],
      {knock:(e,d,origin)=>{if(!hits.has(e))hits.set(e,[d,origin]);}});
    r.step();
    const [primary,...secondary]=r.combat.visuals(r.player).filter(f=>f.event==="ball");
    for(const ball of secondary)ball.life=0;
    for(let i=0;i<48;i++){
      const side=i%2 ? -1 : 1,along=90+i*.4;
      pack.push({side,e:enemy(ux*along+normal.x*side*12,uy*along+normal.y*side*12)});
    }
    const heavy=enemy(116*ux+normal.x*12,116*uy+normal.y*12,"tank");
    const boss=enemy(132*ux,132*uy,"boss");
    r.enemies.push(...pack.map(p=>p.e),heavy,boss);
    for(let i=0;i<15;i++)r.step();
    assert.equal(primary.remaining,8);
    assert.equal(hits.get(heavy)?.[0],13);
    assert.ok(r.damage.some(h=>h.e===boss) && !hits.has(boss));
    for(const {side,e} of pack){
      const hit=hits.get(e);
      assert.ok(hit);
      const [distance,origin]=hit;
      assert.equal(distance,130);
      const x=e.x,y=e.y;
      knockback(e,distance,origin);
      while(e.knockQueue.length)moveKnockback(e,1/60);
      assert.ok(Math.abs(Math.hypot(e.x-x,e.y-y)-bowTravel*.5)<1e-6);
      assert.ok(Math.abs((e.x-x)*ux+(e.y-y)*uy)<1e-6);
      assert.ok(((e.x-x)*normal.x+(e.y-y)*normal.y)*side>0);
    }
  }
  const stopped=enemy(170,0);
  wall({x0:100,x1:240,y0:65,y1:66});
  knockback(stopped,130,{x:170,y:-1});
  while(stopped.knockQueue.length)moveKnockback(stopped,1/20);
  assert.ok(stopped.y>0 && stopped.y<=49);
});

test("Lateral knock uses the reflected segment's normal",()=>{
  const hits=new Map(),anchor=enemy(60,30);
  const r=runtime("ice_ball",null,[anchor],{
    solids:[{x0:140,x1:141,y0:-300,y1:300}],
    knock:(e,d,origin)=>hits.set(e,{d,origin})
  });
  r.step();
  const [ball,...secondary]=r.combat.visuals(r.player).filter(f=>f.event==="ball");
  for(const other of secondary)other.life=0;
  for(let i=0;i<40 && ball.vx>0;i++)r.step(1/144);
  assert.ok(ball.vx<0 && ball.vy>0);
  assert.equal(ball.remaining,7);
  const ux=ball.vx/r.spec.speed,uy=ball.vy/r.spec.speed;
  const target=enemy(ball.x+46*ux-11*uy,ball.y+46*uy+11*ux);
  r.enemies.push(target);
  for(let i=0;i<8;i++)r.step(1/144);
  const mark=hits.get(target);
  assert.equal(mark?.d,130);
  assert.ok(Math.abs(target.x-mark.origin.x+uy)<1e-7);
  assert.ok(Math.abs(target.y-mark.origin.y-ux)<1e-7);
});

test("overlapping wind wells apply at most one ordinary pull per update",()=>{
  const wave=Array.from({length:150},(_,i)=>enemy(132+Math.floor(i/15)*23,-140+i%15*20));
  const {combat,step,player,blocked,spec}=runtime("wind_hole","combat-c",wave);
  step();step();
  const fields=Array.from(combat.visuals(player)).filter(f=>f.event==="field");
  const shared=wave.find(e=>fields.filter(f=>{
    const d=Math.hypot(e.x-f.x,e.y-f.y);
    return d>30 && d<f.radius;
  }).length>1);
  assert.ok(shared,"fixture must overlap wells");
  const {x,y}=shared;
  assert.equal(combat.pull(shared,1/60,player,blocked),true);
  assert.ok(Math.hypot(shared.x-x,shared.y-y)<=spec.power/60+1e-7);
});

test("Wind orbits spread through distinct radii, obey walls and avoid the core",()=>{
  const wave=Array.from({length:40},(_,i)=>enemy(255+i%8,21+i%5));
  const {combat,player,blocked,step,spec}=runtime("wind_hole","combat-d",wave,{level:4});
  step();
  const field=combat.visuals(player).find(f=>f.event==="field");
  for(let i=0;i<100;i++) {
    step();
    for(const e of wave) combat.pull(e,1/60,player,blocked);
  }
  const radii=wave.map(e=>Math.hypot(e.x-field.x,e.y-field.y)).sort((a,b)=>a-b);
  assert.ok(radii[3]>spec.radius*.40 && radii[36]-radii[3]>spec.radius*.18);
  assert.equal(radii.filter(r=>r<30).length,0);
  const mob=wave[0], before={...mob};
  combat.pull(mob,1/60,player,()=>true);
  assert.deepEqual(mob,before);
});

test("D2 every resident has an independent immediate eight-beat budget across three overlapping fields",()=>{
  const events=[],wave=Array.from({length:110},(_,i)=>enemy(230+i%4,30+i%3));
  const run=runtime("wind_hole","combat-d2",wave,{blocked:(x,y)=>x<140 || x>335 || Math.abs(y)>80,cue:(id,event)=>events.push(event)});
  run.step();
  const fields=run.combat.visuals(run.player).filter(f=>f.event==="field");
  assert.equal(fields.length,3);
  assert.equal(run.damage.length,110);
  let overlap=0;
  for(let frame=0;frame<95;frame++) {
    const active=run.combat.visuals(run.player).filter(f=>f.event==="field");
    const a=active[0],b=active.slice(1).sort((u,v)=>Math.hypot(u.x-a.x,u.y-a.y)-Math.hypot(v.x-a.x,v.y-a.y))[0];
    const d=Math.hypot(b.x-a.x,b.y-a.y),along=Math.min(a.radius-2,d);
    for(const e of wave) {
      e.x=a.x+(b.x-a.x)*along/d;e.y=a.y+(b.y-a.y)*along/d;
    }
    if (Math.hypot(wave[0].x-b.x,wave[0].y-b.y)<b.radius) overlap++;
    run.step();
  }
  assert.ok(overlap>10);
  for(const e of wave) {
    const cuts=run.damage.filter(h=>h.e===e);
    assert.equal(cuts.length,8);
    assert.ok(cuts.every(h=>h.amount===run.spec.damage/8));
  }
  assert.ok(events.filter(e=>e==="slice").length>=8);
  assert.ok(!events.includes("burst"));
});

test("D2 web fills its fixed octagon in an empty narrow lane, applies residence DPS and releases on exit",()=>{
  const solids=[{x0:-90,x1:-45,y0:-500,y1:500},{x0:45,x1:70,y0:-500,y1:500},
    {x0:-15,x1:15,y0:145,y1:151}];
  for(const level of [3,5]) {
    const wave=[],run=runtime("spider_silk","combat-d2",wave,{level,solids});
    run.step();
    for(let i=0;i<35;i++)run.step();
    const area=run.combat.visuals(run.player).find(f=>f.event==="webArea").area;
    assert.ok(area.nodes.length>=8);
    assert.ok(area.x0>=-42 && area.x1<=42 && area.y1<=142);
    const normal=enemy(12,37),heavy=enemy(-14,38,"tank"),boss=enemy(7,35,"boss"),
      immune=enemy(0,40,"ghost",{knockbackImmune:true}),outside=enemy(area.x1-1,area.y1-1);
    wave.push(normal,heavy,boss,immune,outside);
    for (let i=0;i<60;i++) run.step();
    assert.deepEqual(wave.map(e=>run.combat.slow(e)),[.18,.50,1,1,1]);
    for(const e of wave.slice(0,4)) assert.equal(run.damage.filter(h=>h.e===e).length,4);
    assert.equal(run.damage.filter(h=>h.e===outside).length,0);
    normal.x=area.x1+15;
    const hp=normal.hp;
    for(let i=0;i<30;i++)run.step();
    assert.equal(normal.hp,hp);
    assert.equal(run.combat.slow(normal),1);
    normal.x=area.x;
    assert.equal(run.combat.slow(normal),.18);
    normal.hp=0;run.combat.anchorDeath(normal);
    assert.equal(run.combat.slow(normal),1);
    run.combat.suspend();
    assert.equal(run.combat.slow(heavy),1);
    assert.equal(run.combat.visuals(run.player).length,0);
  }
});

test("D2 ice pierces all contacts without spending a wall bounce, turns the raster trail at each thin wall",()=>{
  const wall={x0:152,x1:153,y0:-300,y1:300};
  const targets=Array.from({length:12},(_,i)=>enemy(35+i*6,0));
  const behind=enemy(220,0),knocks=[];
  const run=runtime("ice_ball","combat-d2",[...targets,behind],{solids:[wall],bounds:{minX:-90,maxX:500,minY:-370,maxY:370},
    knock:(e,d,origin)=>knocks.push({e,d,origin})});
  run.step();
  const ball=run.combat.visuals(run.player).find(f=>f.event==="ball");
  // Compare equal travel distances after the approved speed change.
  run.step(.18 * 620 / run.spec.speed);
  assert.equal(ball.remaining,8);
  assert.ok(ball.vx>0);
  for (const e of targets) assert.ok(run.damage.some(h=>h.e===e) && knocks.some(k=>k.e===e));
  run.step(.85 * 620 / run.spec.speed);
  assert.equal(ball.remaining,5);
  assert.ok(ball.vx<0);
  assert.equal(run.damage.filter(h=>h.e===behind).length,0);
  const trail=run.combat.visuals(run.player).filter(f=>f.event==="iceTrail" && f.ball===ball);
  assert.ok(trail.length>=2);
  for (const fx of trail) {
    assert.ok(fx.x>=-76.001 && fx.endX<=138.001 && fx.endX>=-76.001);
    assert.ok(Math.abs(Math.hypot(fx.endX-fx.x,fx.endY-fx.y)-fx.length)<1e-6);
  }
  assert.ok(targets.some(e=>run.damage.filter(h=>h.e===e).length>=2));
  run.combat.reset();
  assert.equal(run.combat.visuals(run.player).length,0);
});


test("D2 re-entry and the twin continuation share a cast ledger; new secondary residents receive eight half-power cuts",()=>{
  const normal=enemy(240,5),boss=enemy(240,5,"boss"),late=enemy(850,0);
  const r=runtime("wind_hole","combat-d2",[normal,boss,late],{level:4,mutations:["mut_wind_hole_twin"]});
  r.step();
  for(let n=0;n<255;n++) {
    if(n===5)normal.x=780;
    if(n===55)normal.x=240;
    if(n===140)late.x=240;
    r.step();
  }
  for(const [e,scale] of [[normal,1],[boss,r.spec.boss],[late,.5]]) {
    const hits=r.damage.filter(h=>h.e===e);
    assert.equal(hits.length,8);
    assert.ok(hits.every(h=>Math.abs(h.amount-r.spec.damage*scale/8)<1e-8));
  }
});


for (const mode of ["runtime"]) for (const count of [1,40]) test(`${mode} small well alone cuts all ${count} residents eight times`,()=>{
  const wave=[enemy(240,0)],r=runtime("wind_hole",mode,wave);
  r.step();
  wave[0].shield=true;
  const residents=Array.from({length:count},()=>enemy(1000,0));
  wave.push(...residents);
  for(let n=0;n<90;n++) {
    const fields=r.combat.visuals(r.player).filter(f=>f.event==="field");
    const main=fields[0],small=fields.reduce((far,f)=>
      Math.hypot(f.x-main.x,f.y-main.y)>Math.hypot(far.x-main.x,far.y-main.y)?f:far);
    const a=Math.atan2(small.y-main.y,small.x-main.x);
    for(const e of residents) {
      e.x=small.x+Math.cos(a)*small.radius*.6;e.y=small.y+Math.sin(a)*small.radius*.6;
      assert.ok(fields.every(f=>f===small || Math.hypot(e.x-f.x,e.y-f.y)>f.radius+2));
    }
    const before=r.damage.length;
    r.step();
    if (r.damage.length>before) {
      const fx=r.combat.visuals(r.player);
      const marks=fx.filter(f=>f.event==="cutLabel" && f.value===String(Math.round(r.spec.damage*.75/8*10)/10));
      assert.equal(marks.length,count);
      assert.ok(marks.every(m=>m.local));
      assert.ok(marks.every(m=>m.foreground));
      assert.equal(fx.filter(f=>f.event==="slice" && f.foreground && f.x===residents[0].x).length,count);
    }
  }
  for(const e of residents){
    const hits=r.damage.filter(row=>row.e===e);
    assert.equal(hits.length,8);
    assert.ok(hits.every(row=>Math.abs(row.amount-r.spec.damage*.75/8)<1e-8));
  }
});

test("D2.2 ice cannot hit an overlapping target on the far side of a thin wall",()=>{
  const front=enemy(50,0), behind=enemy(165,0);
  const r=runtime("ice_ball","combat-d22",[front,behind],{
    solids:[{x0:152,x1:153,y0:-300,y1:300}],
    bounds:{minX:-90,maxX:500,minY:-370,maxY:370}
  });
  for (let i=0;i<40;i++) r.step(1/144);
  assert.ok(r.damage.some(h=>h.e===front));
  assert.ok(!r.damage.some(h=>h.e===behind));
});

for (const mode of ["runtime"]) test(mode+" 240 Hz diagonal corner reverses both axes once, sweeping the approaching pack",()=>{
  const wall={x0:65,y0:65,x1:66,y1:66},wave=[enemy(40,40),enemy(46,46)];
  const behind=enemy(120,120),r=runtime("ice_ball",mode,[...wave,behind],{solids:[wall],tilt:.60});
  r.step();
  const ball=r.combat.visuals(r.player).find(f=>f.event==="ball");
  for (let i=0;i<60;i++) {
    r.step(1/240);
    assert.ok(ball.x<=65-r.spec.radius/Math.SQRT2+1e-6 && ball.y<=65-r.spec.radius/Math.SQRT2+1e-6);
  }
  assert.ok(ball.vx<0 && ball.vy<0);
  assert.equal(ball.remaining,7);
  assert.ok(wave.every(e=>r.damage.some(h=>h.e===e)));
  assert.ok(!r.damage.some(h=>h.e===behind));
  const runs=r.combat.visuals(r.player).filter(f=>f.ribbon && f.ball===ball);
  assert.equal(runs.length,2);
  assert.equal(runs[0].endX,runs[1].x);assert.equal(runs[0].endY,runs[1].y);
});


test("Final cue routing throttles wind cuts and uses distinct local keys",()=>{
  const calls=[], game=runtime("wind_hole",null,[],{localAudio:true}).api;
  const audio={playExpansionCue(spec){calls.push(spec);return true;}};
  for(const t of [0,.03,.09,.20,.21,.40]) game.playCue(audio,"wind_hole","slice",t);
  assert.equal(calls.length,3);
  assert.ok(calls.every(c=>c.path.endsWith("wind-hole__slice.mp3") && c.priority==="P1"));
  for (const [id,event] of [["ice_ball","wall"],["ice_ball","enemy"],["spider_silk","bind"],["spider_silk","tick"]])
    game.playCue(audio,id,event,2);
  assert.deepEqual(calls.slice(3).map(s=>s.path.split("/").at(-1)),
    ["ice-ball__wall-hit.mp3","ice-ball__enemy-hit.mp3","spider-silk__bind.mp3","spider-silk__tick.mp3"]);
});
