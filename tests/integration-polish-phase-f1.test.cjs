"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const api = require("../js/game-skill-expansion.js");
const {loadGame} = require("./helpers/game-runtime.cjs");

function fight(levels, enemies, mutations = []) {
  const runtime = api.create();
  const hits = [];
  const env = {
    player: {x: 0, y: 0}, enemies, levels, running: () => true, blocked: () => false,
    resolve: id => api.spec(id, levels[id], {mutations}),
    hit(enemy, amount, critical, feedback) {
      hits.push({enemy, amount, critical, feedback});
      enemy.hp -= amount;
    }
  };
  return {hits, step(seconds) {
    for (let i = 0; i < Math.round(seconds * 100); i++) runtime.tick(.01, env);
  }};
}
const foe = (x, y = 0, type = "ghost") => ({x, y, type, hp: 500});
const deliveryStages=["night-town","rain-port","sakura-pass","bamboo-maze","hyakki-kyoto",
  "snow-temple","spirit-ferry","yomi"];

test("wind applies no periodic damage and preserves both burst caps with 16 and 32 enemies", () => {
  for (const count of [16, 32]) {
    const enemies = Array.from({length: count}, (_, i) => foe(180 + i));
    // The original single-field/twin contract is unchanged through Lv4.
    const run = fight({wind_hole: 4}, enemies, ["mut_wind_hole_twin"]);
    run.step(2.29);
    assert.equal(run.hits.length, 0);
    run.step(.03);
    assert.equal(run.hits.length, Math.min(15, count));
    run.step(.86);
    assert.equal(run.hits.length, Math.min(15, count) + 7);
    assert.deepEqual(run.hits.map(h => h.feedback), Array(run.hits.length).fill("burst"));
    const total = run.hits.reduce((sum, h) => sum + h.amount, 0);
    assert.ok(Math.abs(total - (Math.min(15, count) + 3.5) * 7.1) < 1e-8);
  }
});

test("silk crossing and direct arrow hits use different feedback categories", () => {
  const crossing = foe(320);
  const silk = fight({spider_silk: 1}, [foe(100,-55), foe(100,55), crossing]);
  silk.step(.2);
  crossing.x = -80;
  silk.step(.12);
  assert.deepEqual(silk.hits.filter(h=>h.enemy===crossing).map(h=>h.feedback), ["periodic"]);
  const arrow = fight({hamaya: 1}, [foe(180)]);
  arrow.step(1.2);
  assert.deepEqual(arrow.hits.map(h => h.feedback), ["direct"]);
});

test("delivery barrier ejects crowded mobs without damage and releases them on exit or expiry", () => {
  for (const stage of deliveryStages) {
    const g=loadGame({stage});
    g.start(stage);
    g.stopSpawns();
    g.setWeaponRank("katana",0);
    assert.ok(g.prepareOrder(),stage);
    const job=g.snapshot().job, center={x:job.to.x,y:job.to.y+70};
    const mobs=Array.from({length:96},(_,i)=>g.addMob({
      x:center.x+Math.cos(i)*i*2,y:center.y+Math.sin(i)*i*2,r:16+i%21
    }));
    const boss=g.addMob({...center,type:"boss",shield:false});
    const before=g.snapshot();
    g.atDestination();
    g.update(.016);
    const active=g.snapshot();
    assert.ok(active.job.reading,stage);
    const tilt=g.env.VIEWPORT?.tiltScale?.() || 1;
    const out=e=>{
      const norm=Math.hypot((e.x-center.x)/245,(e.y-center.y)/(165/tilt));
      assert.ok((norm-1)*Math.min(245,165/tilt)>e.r,stage+" "+JSON.stringify(e));
      assert.ok(!g.blocked(e.x,e.y,e.r),stage);
    };
    mobs.forEach(out);
    assert.deepEqual([boss.x,boss.y],[center.x,center.y],stage);
    assert.ok(mobs.every(e=>e.hp===500 && e.slowT===0));
    assert.deepEqual([active.score,active.gems.length],[before.score,before.gems.length]);
    const steady=mobs.map(e=>[e.x,e.y]);
    for(let i=0;i<30;i++)g.update(.016);
    assert.deepEqual(mobs.map(e=>[e.x,e.y]),steady,stage);
    Object.assign(mobs[0],center);
    g.update(.016);
    out(mobs[0]);
    boss.hp=0;
    if (stage==="yomi") {
      job.barrierTimer=.005;
    } else {
      g.placeAt(center.x+480,center.y);
    }
    g.update(.016);
    assert.ok(!g.snapshot().job?.reading,stage);
    const e=mobs.find(mob=>!g.blocked(mob.x,mob.y,16));
    e.speed=80;
    const prior=[e.x,e.y];
    g.update(.08);
    assert.notDeepEqual([e.x,e.y],prior,stage);
  }
});

test("all eight stages activate the same barrier after listening media is ready or falls back", () => {
  for (const stage of deliveryStages) {
    for (const fallback of [false,true]) {
      const g=loadGame({stage,deliveryListening:true});
      g.start(stage);
      g.stopSpawns();
      g.setWeaponRank("katana",0);
      assert.ok(g.prepareOrder(),stage);
      const job=g.snapshot().job;
      job.parcel={mode:"listening",audioHeard:false};
      g.atDestination();
      const center={x:job.to.x,y:job.to.y+70};
      const mob=g.addMob({...center,r:18});
      g.update(.016);
      assert.ok(!job.reading && job.barrierTimer==null,stage);
      assert.deepEqual([mob.x,mob.y],[center.x,center.y],stage);
      if (fallback) g.env.DELIVERY_LISTENING.downgrade(job.parcel,job.word,"audio");
      else Object.assign(job.parcel,{audioHeard:true,options:job.ans.map(word=>({word}))});
      g.update(.016);
      assert.ok(job.reading && job.barrierTimer>9.98,stage);
      assert.ok(!g.env.GAME_GEOMETRY.deliveryBarrierContains(mob,job.to,g.env.VIEWPORT.tiltScale(),18),stage);
      const before=g.snapshot();
      job.barrierTimer=.005;
      g.update(.016);
      const after=g.snapshot();
      assert.equal(after.job,null,stage);
      assert.equal(after.failed,before.failed+1,stage);
      assert.ok(before.oil-after.oil>=3,stage);
    }
  }
});

test("delivery repulsion clears enemy bodies on current collision tiles in both views", () => {
  for (const stage of deliveryStages) {
    const g=loadGame({stage});
    g.start(stage);
    g.stopSpawns();
    g.setWeaponRank("katana",0);
    assert.ok(g.prepareOrder(),stage);
    const job=g.snapshot().job, houses=g.housesNow().filter(house=>house.word);
    for (const tilt of [.6,1]) {
      g.env.VIEWPORT.setTiltScale(tilt);
      for (const to of houses) {
        Object.assign(job,{to,reading:false,barrierTimer:null,readClosed:false});
        g.atDestination();
        g.snapshot().enemies.length=0;
        const rx=245, ry=165/tilt, centerY=to.y+70;
        const enemies=Array.from({length:48},(_,i)=>{
          const angle=i*Math.PI/12, scale=i<24 ? .5 : 1;
          return g.addMob({x:to.x+Math.cos(angle)*rx*scale,y:centerY+Math.sin(angle)*ry*scale,r:16+i%21});
        });
        g.update(.016);
        assert.ok(job.reading,to.id);
        for (const {x,y,r} of enemies) {
          const scale=Math.hypot((x-to.x)/rx,(y-centerY)/ry);
          assert.ok((scale-1)*Math.min(rx,ry)>r && !g.blocked(x,y,r),to.id);
        }
      }
    }
  }
});

test("a mixed 32-target batch shares one contact budget and reserves a kill label", () => {
  const game=loadGame();
  game.startRun();
  const labels=[], particles=[], deaths=[];
  game.env.RENDERER.spawnDamageNumber=amount=>labels.push(amount);
  game.env.FX.burst=(x,y,color,count)=>particles.push(count);
  game.env.FX.death=(...args)=>deaths.push(args);
  game.setElapsed(.1);
  const crowd=Array.from({length:32},(_,i)=>foe(200+i));
  for (const [i,enemy] of crowd.entries()) {
    game.hurt(enemy,2,false,false,i%2 ? "expansion_periodic" : "expansion_burst");
    assert.equal(enemy.hp,498);
  }
  assert.deepEqual(labels,[2,2,2]);
  assert.deepEqual(particles,[4]);
  const doomed={...foe(235),hp:1};
  game.hurt(doomed,2,false,false,"expansion_periodic");
  assert.equal(doomed.hp,-1);
  assert.equal(deaths.length,1);
  assert.deepEqual(labels,[2,2,2,2]);
  assert.deepEqual(particles,[4]);
  game.startRun();
  game.setElapsed(.1);
  const afterRestart=foe(230);
  game.hurt(afterRestart,2,false,false,"expansion_periodic");
  assert.equal(labels.length,5);
  assert.deepEqual(particles,[4,4]);
});

test("actual Lv5 arrow knocks every damaged surviving mob despite shared contact feedback throttle",()=>{
  const g=loadGame({seed:123,location:{hostname:"game.example.com",search:""}});
  g.startRun();g.stopSpawns();g.clearOrders();
  g.combatScene("hamaya",Array.from({length:20},(_,i)=>({
    id:"m"+i,dx:260+i*7,dy:i%2?30:-30,speed:0,hp:5000,max:5000
  })),[],5);
  const foes=Array.from(g.snapshot().enemies);
  const before=foes.map(e=>({x:e.x,y:e.y,hp:e.hp}));
  for(let i=0;i<160;i++)g.update(.01);
  assert.equal(g.snapshot().state,"play");
  assert.equal(foes.filter((e,i)=>e.hp<before[i].hp).length,20);
  assert.equal(foes.filter((e,i)=>Math.hypot(e.x-before[i].x,e.y-before[i].y)>250).length,20);
  assert.ok(foes.every(e=>e.hp>0&&!e.knockQueue?.length));
});

test("silk collapse hits near and far live endpoints once, with Boss resistance", () => {
  for (const [level, distance, variants, scale] of [
    [5, 90, [], 1.75],
    [5, 240, [], 1.75],
    [5, 300, ["mut_spider_silk_range"], 1.75],
    [4, 105, ["mut_spider_silk_return"], .55],
    [4, 280, ["mut_spider_silk_range", "mut_spider_silk_return"], .55],
    [5, 300, ["mut_spider_silk_range", "mut_spider_silk_return"], 2.30]
  ]) {
    const left = foe(140, -distance / 2, "boss"), right = foe(140, distance / 2);
    const collapse = fight({spider_silk: level}, [left, right], variants);
    collapse.step(.01);
    collapse.step(api.spec("spider_silk",level).life);
    const bursts=collapse.hits.slice(2).filter(h=>h.feedback==="burst");
    assert.equal(bursts.length, 2);
    assert.equal(new Set(bursts.map(h => h.enemy)).size, 2);
    assert.ok(Math.abs(bursts.find(h=>h.enemy===right).amount-api.spec("spider_silk",level).damage*scale) < 1e-8);
    assert.ok(Math.abs(left.hp - 500 - (right.hp - 500) * .85) < 1e-8);
  }
  const overlap = [foe(120), foe(120), foe(120), foe(120)];
  const run = fight({spider_silk: 5}, overlap);
  run.step(.02);
  overlap[0].hp = 0;
  run.step(3.2);
  const collapseHits = run.hits.slice(1).filter(h => h.feedback === "burst").map(h => h.enemy);
  assert.equal(collapseHits.length, 3);
  assert.equal(new Set(collapseHits).size, 3);
  assert.ok(!collapseHits.includes(overlap[0]));
});

test("silk reserves the 20-hit collapse budget for live endpoints even if they separate", () => {
  const nodes=[foe(145,-150),foe(145,150),foe(146,0)];
  const enemies=[...nodes];
  const run=fight({spider_silk:5},enemies,["mut_spider_silk_range"]);
  run.step(.01);
  nodes[2].x=900;
  const crowd=Array.from({length:25},()=>foe(145,30));
  const justOutside=foe(400,410);
  enemies.push(...crowd,justOutside);
  run.step(3.2);
  const hits=run.hits.slice(3).filter(h=>h.feedback==="burst").map(h=>h.enemy);
  assert.equal(hits.length,20);
  assert.equal(new Set(hits).size,20);
  assert.ok(hits.includes(nodes[0]) && hits.includes(nodes[1]));
  assert.ok(hits.includes(nodes[2]) && !hits.includes(justOutside));
});

test("expansion culling uses raster size and thread endpoints, with stable zero spin on ice", async () => {
  const assets = Object.fromEntries([
    ["wind_hole:field","field"], ["spider_silk:thread","thread"], ["ice_ball:ball","ball"]
  ].map(([key,name]) => [key,{path:`art/skill-expansion-10-13/${name}.webp`,labUse:true}]));
  const window = {};
  vm.runInNewContext(fs.readFileSync(require.resolve("../js/game-skill-expansion.js"),"utf8"),
    {window,fetch: async()=>({ok:true,json:()=>({assets})}),Image:class {
      complete=true; naturalWidth=200; naturalHeight=200;
    }});
  const renderer=window.GAME_SKILL_EXPANSION;
  await renderer.loadArt();
  const draws=[], turns=[];
  const ctx = {globalAlpha:1, save(){}, restore(){}, translate(){}, scale(){},
    rotate(angle){turns.push(angle);},
    drawImage(art){draws.push(art.src.split("/").at(-1));}};
  const view = {left:0,right:100,top:0,bottom:100};
  const field = {id:"wind_hole",event:"field",ground:true,x:-160,y:50,radius:182};
  renderer.paint(ctx,field,false,view);
  renderer.paint(ctx,{...field,x:-210},false,view);
  const thread = {id:"spider_silk",event:"thread",ground:true,x:250,y:45,length:175,angle:Math.PI};
  renderer.paint(ctx,thread,false,view);
  renderer.paint(ctx,{...thread,length:135},false,view);
  renderer.paint(ctx,{id:"ice_ball",event:"ball",x:45,y:65,angle:2.3,spin:0},false,view);
  // Both endpoints sit offscreen, but the raised segment crosses the viewport.
  const raised={...thread,ground:false,foreground:true,y:95,lift:30,length:270};
  renderer.paint(ctx,raised,false,view,.6);
  renderer.paint(ctx,{...raised,event:"launch"},false,view,.6);
  renderer.paint(ctx,{...raised,length:135},false,view,.6);
  renderer.paint(ctx,{...raised,y:190},false,view,.6);
  renderer.paint(ctx,{...raised,x:45,y:180,length:200,angle:-Math.PI/2},false,view,.6);
  assert.deepEqual(draws,["field.webp","thread.webp","ball.webp","thread.webp","thread.webp","thread.webp"]);
  assert.deepEqual(turns,[0,Math.PI,0,Math.PI,Math.PI,-Math.PI/2]);
});
