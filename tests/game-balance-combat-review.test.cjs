"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const source = name => fs.readFileSync(path.join(__dirname,"../js",name+".js"),"utf8");

function runtime(id, mode, enemies, options = {}) {
  const env = {window:{VIEWPORT:{tiltScale:()=>options.tilt ?? 1}}};
  vm.createContext(env);
  for (const file of ["game-skill-expansion","dev-combat-review","dev-silk-d23","game-attack-specs"]) vm.runInContext(source(file),env);
  const api = env.window.GAME_SKILL_EXPANSION;
  const base = api.spec(id,options.level ?? 5,{mutations:options.mutations});
  const spec = env.window.GAME_ATTACK_SPECS.refine(id,base,mode);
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
  return {api,combat,damage,spec,player,blocked,step};
}

const enemy = (x,y,type="ghost",extra={}) => ({x,y,type,hp:1000,...extra});

for (const count of [40,96,110]) test(`D2.3 wind retains every cut at ${count} residents and keeps labels local`,()=>{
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
  assert.deepEqual(run("combat-d23"),run("combat-d22"));
  const wave=Array.from({length:count},()=>enemy(240,0));
  const r=runtime("wind_hole","combat-d23",wave);
  r.step();
  const labels=r.combat.visuals(r.player).filter(f=>f.event==="cutLabel");
  assert.equal(labels.length,count);
  assert.ok(labels.every((f,i)=>f.local && Math.abs(f.x-wave[i].x)<=7.001));
});

test("wind A preserves its pull budget and B reaches every legal ordinary enemy above the grid query budget",()=>{
  for (const mode of ["combat-a","combat-b","combat-c"]) {
    const wave=Array.from({length:128},(_,i)=>enemy(220+i%8,100+Math.floor(i/8)));
    const boss=enemy(227,115,"boss"), immune=enemy(226,115,"ghost",{displacementImmune:true});
    const heavy=enemy(228,116,"tank");
    const {combat,step,player,blocked}=runtime("wind_hole",mode,[...wave,boss,immune,heavy],{level:4});
    step();
    step();
    // Sample while packed, then put everyone beyond the baseline dead zone.
    for (const e of wave) e.x+=35;
    const controlled=wave.filter(e=>combat.pull(e,1/60,player,blocked)).length;
    if (mode==="combat-a") assert.ok(controlled<=12);
    else assert.ok(controlled>=120,mode);
    assert.equal(combat.pull(boss,1/60,player,blocked),false);
    assert.equal(combat.pull(immune,1/60,player,blocked),false);
  }
});

test("wind C retains a centered ordinary enemy, respects solid terrain and keeps three Lv5 wells",()=>{
  const mob=enemy(240,80);
  const {combat,step,player,blocked}=runtime("wind_hole","combat-c",[mob]);
  step();step();
  const winds=Array.from(combat.visuals(player)).filter(effect=>effect.event==="field");
  assert.deepEqual(winds.map(w=>w.role),["main","small","small"]);
  mob.x=winds[0].x; mob.y=winds[0].y;
  assert.equal(combat.pull(mob,1/60,player,blocked),true);
  mob.x+=31;
  assert.equal(combat.pull(mob,1/60,player,()=>true),false);
  assert.equal(mob.x,winds[0].x+31);
});

test("wind damage tail has its own finite budget and falloff",()=>{
  for (const [mode,count] of [["combat-b",15],["combat-c",15],["combat-c-tail",21]]) {
    const wave=Array.from({length:45},(_,i)=>enemy(205+i%12,80+Math.floor(i/12)));
    const {step,damage,spec}=runtime("wind_hole",mode,wave,{level:4});
    for(let frame=0;frame<145;frame++)step();
    assert.equal(damage.length,count,mode);
    assert.ok(damage.every(({amount},i)=>amount===spec.damage*(i>=15 ? .45 : 1)));
  }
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

test("silk candidates add recognizable Lv3 anchors and cap the Lv5 network",()=>{
  const ring=()=>Array.from({length:8},(_,i)=>enemy(177*Math.cos(i*Math.PI/4),177*Math.sin(i*Math.PI/4)));
  for (const [mode,level,anchors,limit] of [
    ["combat-a",3,3,3],["combat-b",3,4,4],["combat-c",3,4,4],["combat-c",5,6,10],["combat-d",3,4,4],["combat-d",5,6,10]
  ]) {
    const {combat,step,player}=runtime("spider_silk",mode,ring(),{level});
    step();
    const visuals=Array.from(combat.visuals(player));
    assert.equal(visuals.filter(f=>f.event==="bind").length,anchors,mode);
    const edges=visuals.filter(f=>f.event==="thread").length;
    assert.ok(edges>=anchors-1 && edges<=limit);
  }
});

test("silk only brightens the contacted segment on real damage even with a throttled contact cue",()=>{
  for (const blockedDamage of [false,true]) {
    const crossed=enemy(40,0);
    const wave=[enemy(100,-50),enemy(100,50),enemy(210,90)];
    const {combat,step,player}=runtime("spider_silk","combat-c",wave,{level:3,
      reject:e=>e===crossed&&blockedDamage,contactCue:false});
    step();
    wave.push(crossed);
    step();
    crossed.x=145;
    step();
    const lines=Array.from(combat.visuals(player)).filter(f=>f.event==="thread"&&f.cutThread);
    assert.equal(lines.length,blockedDamage?0:1);
  }
});

test("silk solo boss receives either a stronger close or bounded intermediate return beats",()=>{
  for (const mode of ["combat-a","combat-b","combat-c"]) {
    const boss=enemy(155,30,"boss");
    const {damage,step}=runtime("spider_silk",mode,[boss]);
    for(let i=0;i<194;i++)step();
    const dealt=damage.reduce((sum,row)=>sum+row.amount,0);
    if (mode==="combat-a") assert.ok(dealt<26);
    else assert.ok(dealt>35 && dealt<49,mode);
    if (mode==="combat-c") assert.equal(damage.filter(row=>row.feedback==="burst").length,4);
  }
});

test("ice Lv5 keeps three balls and B puts the highest direct damage on a real last rebound",()=>{
  const wave=()=>Array.from({length:12},(_,i)=>enemy(106+(i%6)*67,Math.floor(i/6)*98));
  const measure=mode=>{
    const {combat,damage,step,player}=runtime("ice_ball",mode,wave());
    step();
    assert.equal(Array.from(combat.visuals(player)).filter(f=>f.event==="ball").length,3);
    for (let i=0;i<145;i++) step();
    return damage;
  };
  assert.ok(Math.max(...measure("combat-b").map(hit=>hit.amount))>
    2.5*Math.max(...measure("combat-a").map(hit=>hit.amount)));
  assert.ok(measure("combat-c").some(hit=>hit.feedback==="burst"));
});

test("ice C grants one damage echo only after real boss contact on overlapping launches",()=>{
  for (const rejected of [false,true]) {
    const boss=enemy(106,12,"boss");
    const {combat,damage,step,player}=runtime("ice_ball","combat-c",[boss],{reject:()=>rejected});
    for (let i=0;i<155;i++) {
      step();
      boss.y+=i<18 ? 2 : -.05;
      assert.ok(Array.from(combat.visuals(player)).filter(f=>f.event==="shard").length<=14);
    }
    assert.equal(damage.length,rejected ? 0 : 2);
    if (!rejected) assert.ok(damage[1].amount>damage[0].amount*.7);
  }
});


test("D wind budgets survive re-entry and overlapping wells; real cuts alone share a voice",()=>{
  const mob=enemy(230,10), boss=enemy(230,12,"boss"), cues=[];
  const {step,damage,spec}=runtime("wind_hole","combat-d",[mob,boss],{level:4,cue:(...cue)=>cues.push(cue)});
  step();
  assert.equal(damage.length,2);
  mob.x=800;
  for(let i=0;i<24;i++)step();
  assert.equal(damage.filter(d=>d.e===mob).length,1);
  mob.x=230;
  for(let i=0;i<128;i++)step();
  const cut=damage.filter(d=>d.e===mob);
  assert.ok(cut.length>=7 && cut.length<=8);
  assert.ok(cut.every(d=>d.amount===spec.damage/8));
  const bossCuts=damage.filter(d=>d.e===boss);
  assert.equal(bossCuts.length,8);
  assert.ok(bossCuts.every(d=>d.amount===spec.damage*spec.boss/8));
  assert.ok(cues.filter(c=>c[1]==="cut").length<damage.length);
  assert.ok(!cues.some(c=>c[1]==="burst"));
  const crowd=Array.from({length:140},(_,i)=>enemy(140+i%14*9,-60+Math.floor(i/14)*11));
  const group=runtime("wind_hole","combat-d",crowd);
  for(let i=0;i<170;i++)group.step();
  for(const e of crowd) assert.ok(group.damage.filter(h=>h.e===e).length<=8);
  const full=group.spec;
  assert.ok(group.damage.reduce((a,h)=>a+h.amount,0)<=full.damage*(full.hitCap+Math.floor(full.hitCap/2))+.001);
  const missed=[];
  const rejected=runtime("wind_hole","combat-d",[mob],{reject:()=>true,cue:(_,event)=>missed.push(event)});
  rejected.step();
  assert.ok(!missed.includes("cut"));
});

test("D ordinary orbits spread through distinct radii, obey walls and avoid the core",()=>{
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

test("D fixed silk cuts swept paths, times slow independently, preserves dead knots and releases roots",()=>{
  const a=enemy(100,-55),b=enemy(100,55,"tank"),wave=[a,b];
  const {combat,step,player,damage}=runtime("spider_silk","combat-d",wave);
  step();
  assert.ok(combat.rooted(a) && combat.rooted(b));
  const crossing=enemy(25,0);
  wave.push(crossing);step();crossing.x=180;step();
  assert.equal(damage.filter(h=>h.e===crossing).length,1);
  assert.equal(combat.slow(crossing),.6);
  // Standing on a line refreshes a single slow after the same-enemy interval.
  crossing.x=100;step();
  for(let i=0;i<22;i++)step();
  assert.equal(damage.filter(h=>h.e===crossing).length,1);
  for(let i=0;i<6;i++)step();
  assert.equal(damage.filter(h=>h.e===crossing).length,2);
  assert.equal(combat.slow(crossing),.6);
  crossing.x=180;
  for(let i=0;i<61;i++)step();
  assert.equal(combat.slow(crossing),1);
  const edge=()=>combat.visuals(player).find(f=>f.event==="thread");
  const line=[edge().x,edge().y,edge().length];
  b.x+=180;
  for(let i=0;i<32;i++)step();
  assert.ok(!combat.rooted(b) && combat.rooted(a));
  b.hp=0;combat.anchorDeath(b);
  assert.deepEqual([edge().x,edge().y,edge().length],line);
  for(let i=0;i<76;i++)step();
  assert.equal(combat.rooted(a),false);
  for(const release of ["reset","suspend","releaseFixedWeb"]) {
    combat.reset();step(); assert.ok(combat.rooted(a));combat[release]();
    assert.equal(combat.rooted(a),false);
  }
});

test("D billiards sweeps thin faces and diagonal corners, including multiple rebounds per update",()=>{
  const target=enemy(300,0),solids=[{x0:66,x1:67,y0:-130,y1:130}];
  const {combat,step,player,damage}=runtime("ice_ball","combat-d",[target],{solids,
    bounds:{minX:-76,maxX:700,minY:-200,maxY:200}});
  step();
  const ball=combat.visuals(player).find(f=>f.event==="ball");
  step(.5);
  assert.equal(ball.remaining,5); // x = 52, -62, 52
  assert.ok(ball.x<52 && ball.x>=-62 && ball.vx<0);
  assert.equal(damage.filter(h=>h.e===target).length,0);
  const corner=runtime("ice_ball","combat-d",[enemy(250,250)],{solids:[{x0:65,y0:65,x1:90,y1:90}]});
  corner.step();
  const oblique=corner.combat.visuals(player).find(f=>f.event==="ball");
  corner.step(.22);
  assert.equal(oblique.remaining,7);
  assert.ok(oblique.vx<0 && oblique.vy<0 && Math.abs(Math.hypot(oblique.vx,oblique.vy)-corner.spec.speed)<1e-6);
});

test("D billiards can hit a separated enemy again, obeys cast cap and spends exactly 6 or 8 wall contacts",()=>{
  for(const [mode,limit] of [["combat-d",8],["combat-d-six",6]]) {
    const target=enemy(120,0),push=[];
    const run=runtime("ice_ball",mode,[target],{bounds:{minX:-72,minY:-120,maxX:220,maxY:120},
      knock:(e,d,from)=>push.push([e,d,from])});
    run.step();
    const balls=run.combat.visuals(run.player).filter(f=>f.event==="ball");
    assert.equal(balls.length,3);
    assert.equal(balls[0].remaining,limit);
    for(let i=0;i<144;i++)run.step();
    assert.equal(balls[0].remaining,0);
    assert.ok(run.damage.length>=2 && run.damage.length<=5);
    assert.equal(push.length,run.damage.length);
    assert.ok(push[0][2].x<target.x);

  }
  const overlap=runtime("ice_ball","combat-d",[enemy(0,0,"boss")],{knock:()=>assert.fail("boss knockback")});
  overlap.step();
  const ball=overlap.combat.visuals(overlap.player).find(f=>f.event==="ball");
  for(let i=0;i<5;i++)overlap.step();
  assert.equal(ball.remaining,7);
  assert.equal(overlap.damage.length,1);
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
  assert.equal(events.filter(e=>e==="slice").length,8);
  assert.ok(!events.includes("burst"));
});

test("D2 web fills its fixed octagon in an empty narrow lane, applies residence DPS and releases on exit",()=>{
  const solids=[{x0:-90,x1:-45,y0:-500,y1:500},{x0:45,x1:70,y0:-500,y1:500},
    {x0:-15,x1:15,y0:145,y1:151}];
  for(const level of [3,5]) {
    const wave=[],run=runtime("spider_silk","combat-d2",wave,{level,solids});
    run.step();
    const area=run.combat.visuals(run.player).find(f=>f.event==="webArea").area;
    assert.equal(area.nodes.length,8);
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
  run.step(.18);
  assert.equal(ball.remaining,8);
  assert.ok(ball.vx>0);
  for (const e of targets) assert.ok(run.damage.some(h=>h.e===e) && knocks.some(k=>k.e===e));
  run.step(.85);
  assert.equal(ball.remaining,5);
  assert.ok(ball.vx<0);
  assert.equal(run.damage.filter(h=>h.e===behind).length,0);
  const trail=run.combat.visuals(run.player).filter(f=>f.event==="iceTrail" && f.ball===ball);
  assert.equal(trail.length,4);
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


for (const mode of ["combat-d21","combat-d22"]) for (const count of [1,40]) test(`${mode} small well alone cuts all ${count} residents eight times`,()=>{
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
    if (mode==="combat-d22" && r.damage.length>before) {
      const fx=r.combat.visuals(r.player);
      const marks=fx.filter(f=>f.event==="cutLabel" && f.value===String(Number((r.spec.damage*.75/8).toFixed(2))));
      assert.equal(marks.length,count);
      assert.equal(new Set(marks.map(m=>m.slot)).size,count);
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

for (const mode of ["combat-d21","combat-d22","combat-d23"]) test(mode+" sweeps at 120% speed and retains five drawn diameters along the actual reflected path",()=>{
  const wall={x0:152,x1:153,y0:-300,y1:300},bounds={minX:-90,maxX:500,minY:-370,maxY:370};
  for(const hz of [20,60,144,240]) {
    const group=Array.from({length:15},(_,i)=>enemy(34+i*6,0)),behind=enemy(220,0);
    const r=runtime("ice_ball",mode,[...group,behind],{solids:[wall],bounds});
    r.step();
    const ball=r.combat.visuals(r.player).find(f=>f.event==="ball");
    const speed=runtime("ice_ball","combat-d2",[]).spec.speed*1.2;
    assert.ok(Math.abs(ball.vx-speed)<1e-7);
    for(let i=0;i<hz;i++){
      r.step(1/hz);
      assert.ok(ball.x>=-76.0001 && ball.x<=138.0001);
    }
    // 744 units of travel: first 138, then two full 214-unit returns.
    assert.equal(ball.remaining,5);
    assert.ok(group.every(e=>r.damage.some(h=>h.e===e)));
    assert.ok(!r.damage.some(h=>h.e===behind));
    const runs=r.combat.visuals(r.player).filter(f=>f.ribbon && f.ball===ball);
    assert.ok(runs.length>=2);
    const diameter=ball.visualWidth*(mode==="combat-d23" ? 244/256 : 1);
    assert.ok(Math.abs(runs.reduce((sum,f)=>sum+f.length,0)-5*diameter)<1e-6);
    for (const [i,f] of runs.entries()) {
      assert.ok(f.endX<=138.0001 && f.endX>=-76.0001);
      if (i) assert.ok(Math.hypot(runs[i-1].endX-f.x,runs[i-1].endY-f.y)<1e-6);
    }
    for (let i=0;i<2*hz && ball.life>0;i++) r.step(1/hz);
    assert.equal(ball.remaining,0);
    assert.ok(!r.combat.visuals(r.player).includes(ball));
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

test("D2.2 candidate wind audio uses one voice and a 200 ms gate with an existing fallback",()=>{
  const calls=[];
  const audio={playExpansionCue(spec,fallback){calls.push({spec,fallback}); return true;}};
  const play=runtime("wind_hole","combat-d22",[]).api.playCue;
  for (const time of [0,.05,.19,.20,.21,.40]) play(audio,"wind_hole","slice",time,true);
  assert.equal(calls.length,3);
  assert.ok(calls.every(({spec})=>spec.key==="wind_hole:slice" && spec.path.includes("art/dev-runtime/")));
  calls[0].fallback();
  assert.match(calls.at(-1).spec.path,/spider-silk__cut/);
});

for (const mode of ["combat-d21","combat-d22","combat-d23-e1","combat-d23-e2"]) test(mode+" silk deals 28% residence damage with retained slow, foreground binds and fixed legal anchors",()=>{
  for (const solids of [[],[{x0:65,x1:78,y0:-80,y1:115},{x0:-88,x1:-72,y0:-190,y1:175}]]) {
    const e=enemy(12,10),r=runtime("spider_silk",mode,[e],{solids});
    const other=enemy(12,10),prior=runtime("spider_silk","combat-d2",[other],{solids});
    r.step();prior.step();
    const fx=r.combat.visuals(r.player),area=fx.find(f=>f.event==="webArea").area;
    if (mode==="combat-d22") {
      const cast=fx.find(f=>f.event==="launch");
      assert.ok(cast.foreground && cast.x===0 && cast.y===-25 && cast.threadWidth>=60);
      assert.ok(fx.find(f=>f.event==="bind").visualHeight>=32);
      assert.ok(area.strands.length>115);
      const previous=runtime("spider_silk","combat-d21",[enemy(12,10)],{solids});
      previous.step();
      assert.equal(JSON.stringify(area.nodes),JSON.stringify(previous.combat.visuals(previous.player).find(f=>f.area).area.nodes));
    } else {
      const y=mode.startsWith("combat-d23") ? -25 : 0;
      assert.ok(fx.some(f=>f.event==="launch" && f.foreground && f.x===0 && f.y===y));
    }
    assert.ok(fx.some(f=>f.event==="bind" && f.foreground && f.x===e.x && f.y===e.y));
    assert.ok(area.strands.some(s=>s.width>=(mode.startsWith("combat-d23") ? 13 : 30)));
    assert.equal(area.nodes.some(n=>n.attached),solids.length>0);
    for(const p of area.nodes) assert.ok(solids.every(b=>p.x<b.x0 || p.x>b.x1 || p.y<b.y0 || p.y>b.y1));
    for(let i=0;i<60;i++){r.step();prior.step();}
    assert.equal(r.combat.slow(e),.18);
    assert.ok(Math.abs((1000-e.hp)/(1000-other.hp)-.28)<1e-6);
    e.x=500;
    assert.ok(!r.combat.visuals(r.player).some(f=>f.event==="bind"));
    assert.equal(r.combat.slow(e),1);
    r.combat.suspend();assert.equal(r.combat.visuals(r.player).length,0);
  }
});


for (const mode of ["combat-d22","combat-d23"]) test(mode+" 240 Hz diagonal corner reverses both axes once, sweeping the approaching pack",()=>{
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

for (const mode of ["combat-d21","combat-d22"]) test(mode+" vertical ice ribbon retains five visible ball diameters in the .60 ground projection",()=>{
  const r=runtime("ice_ball",mode,[enemy(0,230)],{tilt:.60});
  r.step();
  const ball=r.combat.visuals(r.player).find(f=>f.event==="ball");
  for(let i=0;i<75;i++)r.step();
  const points=r.combat.visuals(r.player).filter(f=>f.ribbon && f.ball===ball);
  const projected=points.reduce((sum,f)=>sum+Math.hypot(f.endX-f.x,(f.endY-f.y)*.60),0);
  assert.ok(Math.abs(projected-ball.visualWidth*5)<1e-6);
});
