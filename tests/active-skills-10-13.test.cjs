"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

test("F5 expansion artwork bounds touch card retention and retries a transient manifest fault", async () => {
  const assets = Object.fromEntries(Array.from({length: 20}, (_, i) => ["card"+i,
    {path:"art/skill-expansion-10-13/cards/c"+i+".webp",labUse:true}]));
  assets.fx = {path:"art/skill-expansion-10-13/vfx/fx.webp",labUse:true};
  let manifestRequests=0, imageRequests=0;
  const env = {window:{},navigator:{maxTouchPoints:2},Image:class {
    complete=true; naturalWidth=100;
    set src(path) {imageRequests++;}
  },fetch: async()=> (++manifestRequests===1 ? {ok:false} : {ok:true,json:async()=>({assets})})};
  vm.runInNewContext(fs.readFileSync("js/game-skill-expansion.js","utf8"),env);
  const art=env.window.GAME_SKILL_EXPANSION;
  assert.equal(await art.loadArt(),false);
  assert.equal(art.artReady(),false);
  const request=art.loadArt();
  assert.equal(art.loadArt(),request);
  assert.equal(await request,true);
  const fx=art.artImage("fx");
  for (let i=0;i<20;i++) assert.ok(art.artImage("card"+i));
  assert.equal(art.artImage("fx"),fx);
  assert.equal(art.cardCacheStats().pinned,1);
  assert.equal(art.cardCacheStats().retained,10);
  art.artImage("card19");
  assert.equal(imageRequests,21);
  art.artImage("card0");
  assert.equal(imageRequests,22);
});

function makeFight(api, levels, mutations = [], enemies = [], options = {}) {
  const skills = api.create();
  const player = {x:0, y:0};
  const timing = {};
  const hits = [], events = [];
  const env = {
    player, enemies, levels, random:api.randomFor(12345),
    resolve: id => api.spec(id, levels[id], {mutations, ...options}),
    hit(enemy, damage, critical) { hits.push({enemy, damage, critical}); enemy.hp -= damage; },
    cue(id, event) { events.push([id,event]); },
    running: () => true, blocked: () => false,
    cooldown: (id, remaining, maximum) => { timing[id] = {remaining, maximum}; }
  };
  return {skills, env, hits, events, timing, step(seconds) {
    for (let i = 0; i < Math.round(seconds * 100); i++) skills.tick(.01,env);
  }};
}
const target = (x, y, type = "ghost", hp = 500) => ({x,y,type,hp});

test("one awakened arrow reports only damaged targets and those actually pulled, once per shot", () => {
  const api=require("../js/game-skill-expansion.js");
  const enemies=[60,100,145,195,240].map(x=>target(x,0));
  const run=makeFight(api,{hamaya:5},[],enemies);
  const feedback=[];
  run.env.wasWindPulled=e=>e.x===60 || e.x===145;
  run.env.reportPierce=(hits,pulled)=>feedback.push([hits,pulled]);
  run.env.hit=(e,dmg)=>{if(e.x!==145)e.hp-=dmg;return false;};
  run.step(2.5);
  assert.deepEqual(feedback,[[4,1]]);
});

test("the decisive hit counts towards the piercing highlight when it ends combat", () => {
  const api=require("../js/game-skill-expansion.js");
  const enemies=[65,100,135,178,220].map(x=>target(x,0));
  const run=makeFight(api,{hamaya:5},[],enemies), feedback=[];
  let count=0;
  run.env.running=()=>count<4;
  run.env.wasWindPulled=()=>true;
  run.env.reportPierce=(hits,pulled)=>feedback.push([hits,pulled]);
  run.env.hit=(e,dmg)=>{count++;e.hp-=dmg;};
  run.step(2.5);
  assert.deepEqual(feedback,[[4,4]]);
});

test("wind and bow in the game update produce the combo without changing combat damage", () => {
  const {loadGame}=require("./helpers/game-runtime.cjs");
  function encounter(search) {
    const g=loadGame({seed:72,location:{hostname:"localhost",search}});
    g.start();
    g.setState("play");
    g.clearEnemies();
    g.stopSpawns();
    g.clearOrders();
    g.placeAt(550,330);
    const mobs=Array.from({length:10},(_,i)=>g.addMob({
      x:715+i*13,y:330+(i%2?18:-18),hp:5000,max:5000
    }));
    g.setWeaponRank("katana",0);
    g.setWeaponRank("wind_hole",5);
    g.setWeaponRank("hamaya",5);
    for(let step=0;step<150;step++) g.update(.02);
    g.winStage();
    return {hp:mobs.map(e=>e.hp),pulled:mobs.filter(e=>Number.isFinite(e.lastWindPull)).length,
      highlight:g.runSummary().highlight};
  }
  const trial=encounter("?dev=1&deliveryTrial=1"), ordinary=encounter(""), lab=encounter("?dev=1");
  assert.equal(trial.pulled,10);
  assert.equal(trial.highlight,"風穴聚怪・一箭貫穿 10 體");
  assert.ok(trial.hp.every(hp=>hp<5000));
  assert.deepEqual(ordinary,trial);
  assert.deepEqual(ordinary.hp,lab.hp);
  assert.equal(lab.highlight,undefined);
});

test("solo and linked silk emit rear-layer launch and bind before the scheduled collapse", () => {
  const api=require("../js/game-skill-expansion.js");
  for (const count of [1,3]) {
    const enemies=[target(100,0),target(190,-60),target(190,60)].slice(0,count);
    const run=makeFight(api,{spider_silk:5},[],enemies);
    const effects=()=>run.skills.visuals(run.env.player);
    run.step(.01);
    const first=effects().find(e=>e.event==="launch");
    assert.ok(!first.foreground);
    assert.equal(effects().filter(e=>e.event==="bind" && !e.foreground).length,count);
    assert.equal(effects().filter(e=>e.event==="thread" && !e.foreground).length,count===1 ? 0 : 3);
    run.step(.1);
    assert.ok(effects().find(e=>e.event==="launch").length>first.length);
    run.step(.4);
    assert.ok(!effects().some(e=>e.event==="launch" || e.event==="collapse"));
    assert.equal(effects().filter(e=>e.event==="bind").length,count);
    assert.equal(run.hits.length,2*count);
    run.step(2.7);
    assert.deepEqual(effects().filter(e=>!e.collapseThread).map(e=>e.event),["collapse"]);
    assert.equal(effects().filter(e=>e.collapseThread).length,count===1?0:3);
    assert.equal(run.hits.length,8*count);
  }
});

test("projectile specs cover every level and every distinct mutation pair", () => {
  const api = require("../js/game-skill-expansion.js");
  for (const id of ["hamaya", "ice_ball"]) {
    const cards = Object.keys(api.mutations).filter(key => api.mutations[key].skillId === id);
    assert.equal(cards.length,4);
    for (let level = 1; level <= 5; level++) {
      const base = api.spec(id,level);
      for (let i = 0; i < 4; i++) {
        assert.notDeepEqual(api.spec(id,level,{mutations:[cards[i]]}),base);
        for (let j = i + 1; j < 4; j++) {
          const spec = api.spec(id,level,{mutations:[cards[i],cards[j]], damage:2.4, rate:2.25, reach:1.2});
          assert.ok(spec.damage >= base.damage * 2.4);
          assert.ok(spec.cooldown > 0 && spec.cooldown < base.cooldown);
          assert.ok(spec.range >= base.range * 1.2 - 1);
        }
      }
    }
  }
});

test("bow relocks once, bosses take one heavy hit and the follow-up never branches", () => {
  const api = require("../js/game-skill-expansion.js");
  const doomed = target(200,0,"boss");
  const boss = target(365,0,"boss");
  const fight = makeFight(api,{hamaya:5},["mut_hamaya_twin"],[doomed,boss]);
  fight.step(.1);
  doomed.hp = 0;
  fight.step(1.05);
  assert.deepEqual(fight.hits.map(hit => hit.enemy),[boss,boss]);
  assert.ok(Math.abs(fight.hits[0].damage - 12.8 * 1.30 * 1.1) < 1e-8);
  assert.ok(Math.abs(fight.hits[1].damage - 12.8 * .45 * 1.1) < 1e-8);
  assert.equal(fight.events.filter(([,event]) => event === "release" || event === "release_awaken").length,2);
});

test("Lv5 bow gathers energy and sweeps a wide high-speed straight corridor with survivor knockback",()=>{
  const api=require("../js/game-skill-expansion.js");
  const boss=target(400,0,"boss",5000);
  const left=target(160,45),right=target(260,-45),far=target(710,52);
  const dead=target(100,0,"ghost",1),outside=target(320,120),behind=target(-30,0);
  const immune=Object.assign(target(520,-35),{displacementImmune:true});
  const crowd=[boss,left,right,far,dead,outside,behind,immune];
  const run=makeFight(api,{hamaya:5},[],crowd),knocks=[];
  run.env.knock=(enemy,distance,origin)=>knocks.push({enemy,distance,origin});
  run.step(.01);
  const fx=()=>run.skills.visuals(run.env.player);
  const first=fx().find(e=>e.event==="charge");
  assert.ok(first.awakened && first.foreground);
  run.step(.4);
  assert.ok(fx().find(e=>e.event==="charge").visualWidth<first.visualWidth);
  assert.equal(run.hits.length,0);
  run.step(.16);
  const arrow=fx().find(e=>e.event==="awaken");
  assert.equal(arrow.visualWidth,380);
  assert.equal(arrow.s.speed,2200);
  assert.ok(arrow.awakened);
  run.step(.19);
  const trail=fx().find(e=>e.event==="surge");
  assert.ok(trail.length>350);
  run.step(.17);
  assert.equal(run.hits.filter(h=>h.enemy===boss).length,1);
  for(const enemy of [left,right,far,dead,immune])assert.equal(run.hits.filter(h=>h.enemy===enemy).length,1);
  assert.ok(!run.hits.some(h=>h.enemy===outside||h.enemy===behind));
  assert.deepEqual(knocks.map(k=>k.enemy),[left,right,far]);
  assert.ok(knocks.every(k=>k.distance===260));
  assert.ok(left.y-knocks[0].origin.y>0 && right.y-knocks[1].origin.y<0);
  assert.ok(!fx().some(e=>e.event==="rain"));
  const old=makeFight(api,{hamaya:4},[],[boss]);old.step(.4);
  assert.ok(!old.skills.visuals().some(e=>e.event==="charge"||e.event==="surge"));
  run.skills.suspend();
  assert.equal(run.skills.visuals().length,0);
});

test("Lv5 bow hits every valid target in the corridor even beyond the old grid candidate cap",()=>{
  const api=require("../js/game-skill-expansion.js");
  const boss=target(700,0,"boss",5000);
  const enemies=Array.from({length:180},(_,i)=>target(160+(i%6)*10,((i%9)-4)*12,"ghost",5000));
  const outside=target(240,150,"ghost",5000);
  const run=makeFight(api,{hamaya:5},[],[boss,...enemies,outside]),knocks=[];
  run.env.knock=(e,d)=>knocks.push([e,d]);
  run.step(1.2);
  assert.equal(run.hits.length,181);
  assert.equal(new Set(run.hits.map(h=>h.enemy)).size,181);
  assert.equal(knocks.length,180);
  assert.ok(knocks.every(([e,d])=>e!==boss&&d===260));
  assert.ok(!run.hits.some(h=>h.enemy===outside));
});

test("Lv5 silk expands to six spread anchors and retracts the whole network at once",()=>{
  const api=require("../js/game-skill-expansion.js");
  const nodes=Array.from({length:6},(_,i)=>target(140+Math.cos(i*Math.PI/3)*140,Math.sin(i*Math.PI/3)*140,"ghost",5000));
  const run=makeFight(api,{spider_silk:5},[],nodes);
  const fx=()=>run.skills.visuals(run.env.player);
  run.step(.01);
  assert.equal(fx().filter(e=>e.event==="bind").length,6);
  assert.equal(fx().filter(e=>e.event==="launch").length,6);
  assert.equal(fx().filter(e=>e.event==="thread").length,15);
  assert.ok(fx().filter(e=>e.event==="thread").every(e=>!e.foreground&&e.awakened));
  run.step(3.2);
  assert.equal(fx().filter(e=>e.collapseThread).length,15);
  assert.equal(fx().find(e=>e.event==="collapse").radius,200);
  assert.equal(run.hits.length,48);
  assert.equal(new Set(run.hits.map(h=>h.enemy)).size,6);
  const old=makeFight(api,{spider_silk:4},[],nodes);old.step(.01);
  assert.equal(old.skills.visuals().filter(e=>e.event==="bind").length,3);
});

test("ice bounce hits distinct targets and a lone boss receives bounded impact and shatter", () => {
  const api = require("../js/game-skill-expansion.js");
  const crowd = [target(100,0),target(160,60),target(220,0)];
  const ricochet = makeFight(api,{ice_ball:1},[],crowd);
  ricochet.step(1.3);
  assert.equal(ricochet.hits.length,2);
  assert.equal(new Set(ricochet.hits.map(hit => hit.enemy)).size,2);
  for (const [level, mutations] of [[1,["mut_ice_ball_shards"]],[5,[]]]) {
    const boss = target(115,0,"boss");
    const fight = makeFight(api,{ice_ball:level},mutations,[boss]);
    fight.step(.01);
    assert.equal(fight.skills.visuals().filter(effect=>effect.event==="ball").length,level===5 ? 3 : 1);
    fight.step(1.59);
    assert.equal(fight.hits.length,2);
    assert.ok(fight.hits.every(hit => hit.enemy === boss));
    assert.equal(fight.events.filter(([,event]) => event === "shatter").length,1);
  }
});

test("Lv5 three independent violet balls kick 120 degrees apart and chain to five or seven distinct targets", () => {
  const api=require("../js/game-skill-expansion.js");
  for (const chain of [false,true]) {
    const mutations=chain?["mut_ice_ball_chain"]:[];
    const s=api.spec("ice_ball",5,{mutations});
    assert.equal(s.count,3);
    assert.equal(s.hits,chain?7:5);
    assert.equal(s.fieldRadius,650);
    const crowd=[];
    for(let arm=0;arm<3;arm++){
      const angle=arm*Math.PI*2/3;
      for(let i=0;i<8;i++){
        const distance=140+i*55;
        crowd.push(target(Math.cos(angle)*distance,Math.sin(angle)*distance,"ghost",5000));
      }
    }
    const far=target(690,0,"ghost",5000);
    const fight=makeFight(api,{ice_ball:5},mutations,[...crowd,far]);
    fight.step(.01);
    const balls=fight.skills.visuals().filter(fx=>fx.event==="ball");
    assert.equal(balls.length,3);
    assert.equal(new Set(balls.map(ball=>ball.hits)).size,3);
    assert.ok(balls.every(ball=>ball.awakened && ball.visualWidth>43));
    const start=balls.map(ball=>({x:ball.x,y:ball.y,angle:ball.angle}));
    assert.ok(Math.abs(start[1].angle-start[0].angle-2*Math.PI/3)<1e-9);
    assert.ok(Math.abs(start[2].angle-start[1].angle-2*Math.PI/3)<1e-9);
    fight.step(.06);
    for(let i=0;i<3;i++){
      const dx=balls[i].x-start[i].x,dy=balls[i].y-start[i].y;
      assert.ok(Math.hypot(dx,dy)>25);
      assert.ok(Math.abs(dx*Math.sin(start[i].angle)-dy*Math.cos(start[i].angle))<1e-6);
    }
    // Retain references to the actual objects, even after a ball terminates.
    for(let i=0;i<480 && balls.some(ball=>ball.life>0);i++){
      fight.skills.tick(.01,fight.env);
      for(const ball of balls){
        assert.ok(Math.hypot(ball.x,ball.y)<=s.fieldRadius+1e-6);
        assert.ok(ball.hits.size<=s.hits);
      }
    }
    assert.ok(balls.every(ball=>ball.hits.size===s.hits),
      JSON.stringify(balls.map(ball=>ball.hits.size)));
    assert.ok(balls.every(ball=>!ball.hits.has(far)));
    assert.equal(fight.events.filter(([,event])=>event==="cast").length,1);
  }
});

test("lost targets, curse cleanup and reset leave no delayed projectile damage", () => {
  const api = require("../js/game-skill-expansion.js");
  const e = target(350,0,"boss");
  const fight = makeFight(api,{hamaya:5, ice_ball:5},[],[e]);
  fight.step(.07);
  fight.skills.suspend();
  fight.env.enemies = [];
  fight.step(2);
  assert.equal(fight.hits.length,0);
  assert.equal(fight.skills.visuals().length,0);
  fight.skills.reset();
  fight.env.enemies = [e];
  fight.step(.02);
  assert.ok(fight.events.some(([,event]) => event === "draw" || event === "draw_awaken"));
});

test("control skill levels and all mutation pairs have bounded, meaningful effects", () => {
  const api = require("../js/game-skill-expansion.js");
  for (const id of ["spider_silk","wind_hole"]) {
    const cards=Object.keys(api.mutations).filter(key=>api.mutations[key].skillId===id);
    assert.equal(cards.length,4);
    for (let level=1;level<=5;level++) {
      const base=api.spec(id,level);
      for (let i=0;i<4;i++) {
        assert.notDeepEqual(api.spec(id,level,{mutations:[cards[i]]}),base);
        for (let j=i+1;j<4;j++) {
          const spec=api.spec(id,level,{mutations:[cards[i],cards[j]],damage:2.4,rate:99});
          assert.ok(spec.damage>=base.damage*2.4);
          assert.equal(spec.cooldown,id==="spider_silk" ? 3.8 : 4.4);
        }
      }
    }
  }
});

test("silk sweeps a high-speed target and keeps both death positions up to the original expiry", () => {
  const api=require("../js/game-skill-expansion.js");
  const a=target(100,-70),b=target(100,70),e=target(320,0);
  const fight=makeFight(api,{spider_silk:1},["mut_spider_silk_bind"],[a,b,e]);
  fight.step(.12);
  assert.ok(Math.abs(fight.skills.slow(a)-.36)<1e-8);
  e.x=-120;
  fight.step(.01);
  assert.equal(fight.hits.filter(hit=>hit.enemy===e).length,1);
  e.x=320;
  fight.step(.01);
  assert.equal(fight.hits.filter(hit=>hit.enemy===e).length,1);
  b.hp=0; b.x=110;
  fight.skills.anchorDeath(b);
  b.x=500;
  a.x=155;
  fight.step(.03);
  const line=()=>fight.skills.visuals().find(fx=>fx.event==="thread");
  const lineXs=()=>{
    const {x,angle,length}=line();
    return [x,Math.round(x+Math.cos(angle)*length)].sort((a,b)=>a-b);
  };
  assert.deepEqual(lineXs(),[110,155]);
  assert.ok(Math.abs(fight.skills.slow(a)-.36)<1e-8);
  assert.equal(fight.skills.slow(b),1);
  a.hp=0;
  fight.step(.7);
  assert.deepEqual(lineXs(),[110,155]);
  e.x=-120;
  fight.step(.01);
  assert.equal(fight.hits.filter(hit=>hit.enemy===e).length,2);
  e.x=135;
  fight.step(1.28);
  assert.ok(line());
  assert.equal(fight.hits.filter(hit=>hit.enemy===e).length,2);
  fight.step(.1);
  assert.equal(line(),undefined);
  assert.equal(fight.events.filter(([,event])=>event==="cast").length,1);
});

test("silk chooses a transverse link above minimum length and lets equal-speed mobs overtake it", () => {
  const api=require("../js/game-skill-expansion.js");
  const a=target(100,-55), b=target(100,55), near=target(104,-50), rear=target(180,0);
  const run=makeFight(api,{spider_silk:1},[],[a,near,b,rear]);
  run.step(.01);
  assert.deepEqual(new Set(run.hits.map(h=>h.enemy)),new Set([a,b]));
  assert.equal(run.skills.visuals().find(fx=>fx.event==="thread").length,110);
  for (let i=0;i<150;i++) {
    for (const e of run.env.enemies) e.x-=1.2*run.skills.slow(e);
    run.step(.01);
  }
  assert.ok(run.hits.some(h=>h.enemy===rear));

  const tight=makeFight(api,{spider_silk:1},[],[target(100,0),target(112,0)]);
  tight.step(.51);
  assert.equal(tight.skills.visuals().filter(fx=>fx.event==="bind").length,1);
  assert.equal(tight.skills.visuals().filter(fx=>fx.event==="thread").length,0);
  assert.equal(tight.hits.length,2);
});

test("a translating silk segment catches a stationary enemy between frames", () => {
  const api=require("../js/game-skill-expansion.js");
  const a=target(100,-70), b=target(100,70), crossing=target(150,0);
  const run=makeFight(api,{spider_silk:1},[],[a,b]);
  run.step(.01);
  run.env.enemies.push(crossing);
  run.step(.01);
  a.x=b.x=200;
  run.step(.01);
  assert.equal(run.hits.filter(hit=>hit.enemy===crossing).length,1);
});

test("each silk rank applies the scheduled solo damage and four mutations affect their advertised values", () => {
  const api=require("../js/game-skill-expansion.js");
  for (let rank=1;rank<=5;rank++) {
    const base=api.spec("spider_silk",rank);
    const enemy=target(100,0);
    const run=makeFight(api,{spider_silk:rank},[],[enemy]);
    run.step(.01);
    assert.equal(run.hits[0].damage,base.bindDamage);
    assert.ok(Math.abs(run.skills.slow(enemy)-(1-base.slow))<1e-8);
    run.step(base.life-.01);
    assert.ok(!run.hits.slice(1).some(hit=>hit.damage!==base.tickDamage));
    assert.equal(run.hits.length,Math.ceil(base.life/.5));
    run.step(.01);
    assert.equal(run.hits.at(-1).damage,base.damage*(rank===5 ? 1.75 : 1.25));
    assert.equal(run.skills.slow(enemy),1);
    const levels=key=>api.spec("spider_silk",rank,{mutations:["mut_spider_silk_"+key]});
    assert.ok(Math.abs(levels("bind").slow-base.slow-.14)<1e-8);
    assert.equal(levels("range").length,base.length*1.25);
    assert.equal(levels("range").minLength,base.minLength);
    for (const property of ["damage","bindDamage","tickDamage"])
      assert.ok(Math.abs(levels("blade")[property]-base[property]*1.25)<1e-8);
    assert.equal(levels("return").backcut,.55);
  }
});

test("solo silk binds, ticks and folds against a boss with damage resistance and no control", () => {
  const api=require("../js/game-skill-expansion.js");
  const boss=target(125,0,"boss");
  const fight=makeFight(api,{spider_silk:5},["mut_spider_silk_return"],[boss]);
  const s=api.spec("spider_silk",5,{mutations:["mut_spider_silk_return"]});
  fight.step(.3);
  assert.equal(fight.skills.slow(boss),1);
  assert.deepEqual(fight.hits.map(hit=>hit.damage),[s.bindDamage*.85]);
  fight.step(1.2);
  assert.deepEqual(fight.hits.slice(1).map(hit=>hit.damage),Array(2).fill(s.tickDamage*.85));
  fight.step(1.71);
  assert.equal(fight.hits.length,8);
  assert.ok(Math.abs(fight.hits.at(-1).damage-4.8*.85*(1.75+.55))<1e-8);
});

test("F4 visual poses preserve combat anchors and give solo silk a visible boss overlay", () => {
  const api=require("../js/game-skill-expansion.js");
  const boss=Object.assign(target(140,140,"boss"),{r:50});
  const bow=makeFight(api,{hamaya:5},[],[boss]);
  bow.step(.01);
  const draw=bow.skills.visuals(bow.env.player).find(fx=>fx.event==="draw");
  assert.ok(draw.x>20 && draw.y>15 && draw.depth<bow.env.player.y);
  const silk=makeFight(api,{spider_silk:5},[],[boss]);
  silk.step(.03);
  const bind=silk.skills.visuals().find(fx=>fx.event==="bind");
  assert.equal(bind.x,boss.x);
  assert.equal(bind.y,boss.y);
  assert.ok(!bind.ground && bind.visualWidth>=120 && !bind.foreground);
  const ice=makeFight(api,{ice_ball:1},[],[boss]);
  ice.step(.01);
  const ball=ice.skills.visuals().find(fx=>fx.event==="ball");
  assert.equal(ball.spin,ball.angle);
});

test("F4 raster paint normalizes the pre-flattened ground burst and projects air sprites once", async () => {
  const source=fs.readFileSync(path.join(__dirname,"../js/game-skill-expansion.js"),"utf8");
  const root="art/skill-expansion-10-13/vfx/";
  const module={exports:{}};
  const assets={
    "wind_hole:burst":{path:root+"wind-hole__burst__chatgpt.webp",labUse:true},
    "hamaya:arrow":{path:root+"hamaya__arrow__chatgpt.webp",labUse:true}
  };
  class ImageStub {
    complete=true;
    naturalWidth=384;
    naturalHeight=384;
  }
  vm.runInNewContext(source,{module,Image:ImageStub,fetch:async()=>({
    ok:true,json:async()=>({assets})
  })});
  const api=module.exports;
  await api.loadArt();
  const calls=[];
  const ctx={globalAlpha:1,save(){},restore(){},translate(...a){calls.push(["translate",...a]);},
    scale(...a){calls.push(["scale",...a]);},rotate(...a){calls.push(["rotate",...a]);},
    drawImage(_art,...a){calls.push(["image",...a]);}};
  api.paint(ctx,{id:"wind_hole",event:"burst",x:0,y:0,radius:100,ground:true},false,null,.6);
  assert.equal(calls.some(c=>c[0]==="scale"),false);
  const burst=calls.find(c=>c[0]==="image");
  assert.equal(burst[3],200);
  assert.ok(Math.abs(burst[4]*194/384-200)<1e-6);
  calls.length=0;
  api.paint(ctx,{id:"hamaya",event:"arrow",x:0,y:0,angle:Math.PI/4},false,null,.6);
  assert.ok(Math.abs(calls.find(c=>c[0]==="scale")[2]-1/.6)<1e-6);
  assert.ok(Math.abs(calls.find(c=>c[0]==="rotate")[1]-Math.atan(.6))<1e-6);
  calls.length=0;
  api.paint(ctx,{id:"hamaya",event:"arrow",x:4000,y:0,angle:0},false,
    {left:-100,right:100,top:-100,bottom:100},.6);
  assert.equal(calls.length,0);
});

test("Lv5 violet raster is baked once, preserves transparent pixels and does not alter Lv1–4 source art", async()=>{
  const source=fs.readFileSync(path.join(__dirname,"../js/game-skill-expansion.js"),"utf8");
  const module={exports:{}};
  const original=new Uint8ClampedArray([32,180,235,255,12,24,36,0,255,255,255,255]);
  let baked, count=0;
  const document={createElement(){
    count++;
    return {getContext(){return {
      drawImage(){},getImageData(){return {data:new Uint8ClampedArray(original)};},
      putImageData(pixels){baked=Array.from(pixels.data);}
    };}};
  }};
  class ImageStub {complete=true;naturalWidth=3;naturalHeight=1;}
  vm.runInNewContext(source,{module,Image:ImageStub,document,fetch:async()=>({
    ok:true,json:async()=>({assets:{"ice_ball:ball":{path:"art/skill-expansion-10-13/vfx/ice-ball__ball.webp",labUse:true}}})
  })});
  const api=module.exports;
  await api.loadArt();
  const drawn=[],ctx={globalAlpha:1,save(){},restore(){},translate(){},scale(){},rotate(){},drawImage(image){drawn.push(image);}};
  const ball={id:"ice_ball",event:"ball",x:0,y:0};
  api.paint(ctx,ball,false,null,1);
  api.paint(ctx,{...ball,awakened:true},false,null,.6);
  api.paint(ctx,{...ball,awakened:true},false,null,1);
  api.paint(ctx,ball,false,null,1);
  assert.equal(count,1);
  assert.equal(drawn[0],drawn[3]);
  assert.equal(drawn[1],drawn[2]);
  assert.notEqual(drawn[0],drawn[1]);
  assert.ok(baked[0]>baked[1] && baked[2]>baked[0]);
  assert.deepEqual(baked.slice(3),Array.from(original.slice(3)));
});

test("wind displacement respects boss, freeze, walls, player safety and one secondary field", () => {
  const api=require("../js/game-skill-expansion.js");
  const boss=target(155,0,"boss"), normal=target(78,0), free=target(215,0);
  const frozen=Object.assign(target(240,0),{freezeT:1});
  const immune=Object.assign(target(245,10),{displacementImmune:true});
  const fight=makeFight(api,{wind_hole:4},["mut_wind_hole_twin"],[boss,normal,free,frozen,immune]);
  fight.step(.12);
  const field=fight.skills.visuals().find(fx=>fx.event==="field");
  const barrier=(x,y)=>Math.abs(x-free.x)>2 || Math.abs(y-free.y)>2;
  assert.equal(fight.skills.pull(free,.1,fight.env.player,barrier),false);
  assert.equal(fight.skills.pull(boss,.1,fight.env.player,()=>false),false);
  assert.equal(fight.skills.pull(frozen,.1,fight.env.player,()=>false),false);
  assert.equal(fight.skills.pull(immune,.1,fight.env.player,()=>false),false);
  const previous=Math.hypot(free.x-field.x,free.y-field.y);
  assert.equal(fight.skills.pull(free,.10,fight.env.player,()=>false),true);
  assert.ok(Math.hypot(free.x-field.x,free.y-field.y)<previous);
  fight.step(3.4);
  assert.equal(fight.events.filter(([,event])=>event==="open").length,2);
  assert.equal(fight.events.filter(([,event])=>event==="burst").length,2);
  assert.ok(fight.hits.filter(hit=>hit.enemy===boss).length<=2);
  assert.ok(Math.hypot(normal.x,normal.y)>=78);
});

test("wind rotation progresses from Lv3 and Lv4 without changing stationary lower-level fields",()=>{
  const api=require("../js/game-skill-expansion.js");
  const rates=[1.45,1.45,2.4,3.5,6.5];
  for(let level=1;level<=5;level++){
    const fight=makeFight(api,{wind_hole:level},[],[target(230,0,"ghost",5000)]);
    assert.equal(api.spec("wind_hole",level).spinRate,rates[level-1]);
    fight.step(.01);
    const field=()=>fight.skills.visuals().find(fx=>fx.event==="field");
    const initial=field();
    fight.step(.4);
    const current=field();
    assert.ok(Math.abs(initial.angle-current.angle-.4*rates[level-1])<1e-8);
    if(level<5){
      assert.equal(initial.x,current.x);
      assert.equal(initial.y,current.y);
      assert.equal(fight.skills.visuals().filter(fx=>fx.event==="field").length,1);
    }
  }
});

test("Lv5 wind spawns one large and two smaller independently moving, fast-spinning fields",()=>{
  const api=require("../js/game-skill-expansion.js");
  const enemy=target(230,0,"ghost",5000);
  const fight=makeFight(api,{wind_hole:5},["mut_wind_hole_twin"],[enemy]);
  fight.step(.01);
  const fields=()=>fight.skills.visuals().filter(fx=>fx.event==="field");
  const initial=fields();
  assert.equal(initial.length,3);
  assert.deepEqual(initial.map(f=>f.role),["main","small","small"]);
  assert.deepEqual(initial.map(f=>f.radius),[182,182*.58,182*.58]);
  for(let i=0;i<3;i++)for(let j=i+1;j<3;j++)
    assert.ok(Math.hypot(initial[i].x-initial[j].x,initial[i].y-initial[j].y)>=100);
  fight.step(.6);
  const moving=fields();
  for(let i=0;i<3;i++){
    assert.ok(Math.hypot(moving[i].x-initial[i].x,moving[i].y-initial[i].y)>20);
    assert.ok(Math.abs(moving[i].angle-initial[i].angle)>3);
    assert.ok(Math.hypot(moving[i].x,moving[i].y)>=110);
  }
  // An obstacle stops or redirects each center, never lets it tunnel.
  fight.env.blocked=(x,y)=>moving.every(f=>Math.hypot(x-f.x,y-f.y)>10);
  fight.step(.7);
  for(const f of fields()){
    assert.equal(fight.env.blocked(f.x,f.y),false);
  }
  fight.env.blocked=()=>false;
  fight.step(1);
  assert.equal(fight.hits.length,0);
  for(let i=0;i<3;i++)assert.ok(Math.hypot(fields()[i].x-initial[i].x,fields()[i].y-initial[i].y)<=190);
  fight.step(.4);
  assert.equal(fields().length,1);
  assert.equal(fields()[0].role,"secondary");
  assert.equal(fight.events.filter(([,event])=>event==="open").length,2);
  fight.step(.9);
  assert.equal(fields().length,0);
  assert.equal(fight.events.filter(([,event])=>event==="burst").length,2);
  fight.skills.suspend();
  assert.equal(fight.skills.visuals().length,0);
});

test("Lv5 overlapping vortices do not multiply boss damage or pull speed",()=>{
  const api=require("../js/game-skill-expansion.js");
  const enemy=target(210,0,"ghost",5000);
  const fight=makeFight(api,{wind_hole:5},[],[enemy]);
  fight.step(.01);
  const initial=fight.skills.visuals().filter(f=>f.event==="field");
  const main=initial[0];
  const boss=target(main.x,main.y,"boss",5000);
  fight.env.enemies.push(boss);
  fight.env.blocked=()=>true; // freeze centers, not damage sampling
  fight.step(.2);
  const previous={x:enemy.x,y:enemy.y};
  fight.skills.pull(enemy,.1,fight.env.player,()=>false);
  assert.ok(Math.hypot(enemy.x-previous.x,enemy.y-previous.y)<=17+1e-8);
  assert.equal(fight.skills.pull(boss,.1,fight.env.player,()=>false),false);
  fight.step(2.5);
  assert.equal(fight.hits.filter(h=>h.enemy===boss).length,1);
  assert.equal(fight.hits.filter(h=>h.enemy===boss)[0].damage,8.6*.75);
});

test("published and private trial eligibility are independent of legacy clear data", () => {
  const official="yokai-delivery-v1", dev="yokai-delivery-dev-v1";
  function load(hostname, search, initial) {
    const data=new Map(Object.entries(initial));
    const env={location:{hostname,search},URLSearchParams,
      localStorage:{getItem:key=>data.get(key)||null,setItem:(key,value)=>data.set(key,value)}};
    env.window=env;
    vm.createContext(env);
    for (const name of ["dev-mode","game-skill-expansion","store","game-catalog","game-build-rules"])
      vm.runInContext(fs.readFileSync(path.join(__dirname,"../js",name+".js"),"utf8"),env,{filename:name});
    return {env,data};
  }
  const legacy=JSON.stringify({progress:{completed:{"bamboo-maze":true},stages:{"hyakki-kyoto":{clears:1}}}});
  const publicSession=load("example.test","?dev=1&s3play=1&skillLab=expansion",{[official]:legacy});
  const {STORE,GAME_CATALOG,GAME_SKILL_EXPANSION}=publicSession.env;
  assert.equal(STORE.isExpansionSkillQualified("hamaya"),true);
  assert.equal(STORE.isExpansionSkillQualified("spider_silk"),true);
  for (const id of GAME_SKILL_EXPANSION.ids) {
    assert.equal(STORE.isActiveSkillUnlocked(id),true);
    assert.equal(Object.hasOwn(GAME_CATALOG.WI,id),true);
  }
  assert.equal(publicSession.env.DEV_MODE.isDevMode(publicSession.env.location),false);
  assert.equal(GAME_SKILL_EXPANSION.lab(publicSession.env),false);
  assert.equal(GAME_SKILL_EXPANSION.guidedDraft(publicSession.env),false);
  const trial=load("192.168.50.107","?dev=1&s3play=1&skillLab=expansion",{[official]:legacy,[dev]:legacy});
  assert.equal(trial.env.STORE.isExpansionSkillQualified("hamaya"),false);
  assert.equal(trial.data.get(official),legacy);
  const api=trial.env.GAME_SKILL_EXPANSION, rules=trial.env.GAME_BUILD_RULES, catalog=trial.env.GAME_CATALOG;
  const levels=Object.fromEntries(Object.keys(catalog.WI).map(id=>[id,0]));
  Object.assign(levels,{katana:1,hamaya:5,spider_silk:3,ice_ball:2});
  const {eligibleWeaponKeys}=rules.weaponOfferKeys(catalog.WI,levels,4,0,trial.env,id=>api.ids.includes(id));
  assert.equal(eligibleWeaponKeys.includes("hamaya"),false);
  assert.equal(eligibleWeaponKeys.includes("wind_hole"),false);
  assert.equal(eligibleWeaponKeys.includes("spider_silk"),true);
  assert.equal(rules.canAddMutation("mut_hamaya_quick",["mut_hamaya_twin","mut_hamaya_armor"],catalog.MUTATION_CONFIG,levels,2),false);
  assert.equal(rules.canAddMutation("mut_hamaya_twin",["mut_hamaya_twin"],catalog.MUTATION_CONFIG,levels,2),false);
  assert.equal(rules.canAddMutation("mut_wind_hole_twin",[],catalog.MUTATION_CONFIG,levels,2),false);
  assert.equal(catalog.mutationCardNames("mut_hamaya_twin").subtitle,"破魔・神弓");
  const names=Object.keys(catalog.MUTATION_CONFIG).filter(id=>api.mutations[id]);
  assert.deepEqual(names.map(id=>catalog.MUTATION_CONFIG[id].skillId),[...api.ids].flatMap(id=>Array(4).fill(id)));
});

test("shared build resolver applies charm, passive and critical eligibility per skill", () => {
  const api=require("../js/game-skill-expansion.js");
  const env={};
  env.window=env;
  env.GAME_SKILL_EXPANSION=api;
  vm.createContext(env);
  for (const name of ["game-charm-math","game-combat-math","game-attack-specs"])
    vm.runInContext(fs.readFileSync(path.join(__dirname,"../js",name+".js"),"utf8"),env);
  const math=env.GAME_CHARM_MATH;
  const deps={WL:{}, b:{rate:2,crit:1}, buildMutations:[],
    getEffectiveDmg:()=>math.effectiveDamage(2,2),getEffectiveRate:()=>math.effectiveRate(2,2),
    getEffectiveReachMultiplier:()=>math.effectiveReachMultiplier(2)};
  const resolve=id=>env.GAME_ATTACK_SPECS.resolveAttackSpec(id,5,null,{},deps);
  const bow=resolve("hamaya"), wind=resolve("wind_hole");
  assert.ok(Math.abs(bow.damage-12.8*2.4)<1e-8);
  assert.equal(bow.range,912);
  assert.equal(bow.cooldown,2.2);
  assert.equal(bow.critChance,.20);
  assert.equal(wind.critChance,0);
  assert.equal(wind.radius,182);
  assert.equal(wind.cooldown,5.64);
});

test("cue fallback covers every new event without loading an unprovided recording", () => {
  const api=require("../js/game-skill-expansion.js");
  const sounds=[];
  const audio={impact:tier=>sounds.push(tier),boomerang:()=>sounds.push("sweep"),
    playOptionalCue:()=>assert.fail("no audited recording has been provided")};
  for (const [id,events] of Object.entries({
    hamaya:["draw","release","impact","heavy","draw_awaken","release_awaken"],
    spider_silk:["cast","cut","collapse"],
    ice_ball:["cast","impact","shatter"],
    wind_hole:["open","suction","compress","burst"]
  })) for (const event of events) api.playCue(audio,id,event);
  assert.equal(sounds.length,16);
  assert.equal(sounds.filter(s=>s==="heavy").length,4);
  assert.equal(sounds.filter(s=>s==="sweep").length,3);
  assert.doesNotThrow(()=>api.playCue({},"hamaya","release"));
});

test("a crowded cast respects actor, target and secondary-effect caps", () => {
  const api=require("../js/game-skill-expansion.js");
  const crowd=Array.from({length:120},(_,i)=>target(120+(i%12)*16,-75+Math.floor(i/12)*16));
  const levels={hamaya:5,spider_silk:5,ice_ball:5,wind_hole:5};
  const fight=makeFight(api,levels,["mut_hamaya_twin","mut_ice_ball_chain","mut_ice_ball_shards",
    "mut_wind_hole_linger","mut_wind_hole_twin"],crowd,{rate:12});
  for (let frame=0;frame<640;frame++) {
    fight.skills.tick(1/60,fight.env);
    const fx=fight.skills.visuals(fight.env.player);
    const count=(...events)=>fx.filter(effect=>events.includes(effect.event)).length;
    assert.ok(count("arrow","awaken")<=2 && count("surge")<=1 && count("charge")<=1);
    assert.ok(count("ball")<=3 && count("shard")<=14);
    assert.ok(count("thread")<=15 && count("field")<=3);
    assert.ok(fx.filter(effect=>effect.time && effect.event!=="launch" && effect.event!=="surge").length<=16);
    assert.ok(count("launch")<=6);
  }
  assert.ok(fight.hits.length>30);
});

test("real game update suspends candidate combat for pause, both reading owners and curse", () => {
  const {loadGame}=require("./helpers/game-runtime.cjs");
  const game=loadGame({location:{hostname:"127.0.0.1",search:"?dev=1&skillLab=expansion"}});
  const begin=()=>{
    game.start();
    game.combatScene("hamaya",[{dx:220,dy:0,speed:0}],[],5);
    game.update(.016);
    assert.ok(game.expansionEffects().some(effect=>effect.event==="draw"));
  };
  begin();
  game.setState("pause");
  game.update(.25);
  assert.ok(game.expansionEffects().some(effect=>effect.event==="draw"));
  game.setState("play");
  game.setCurseSeconds(.016);
  game.update(.016);
  assert.equal(game.expansionEffects().length,0,"curse expiry frame must not restart combat");
  game.update(.016);
  assert.ok(game.expansionEffects().some(effect=>effect.event==="draw"));
  game.prepareBoss();
  game.moveBoss(140);
  game.update(.016);
  assert.equal(game.expansionEffects().length,0,"boss reading stops all queued candidate casts");
  begin();
  assert.ok(game.prepareOrder());
  game.atAnswer();
  game.update(.016);
  assert.equal(game.expansionEffects().length,0,"delivery reading stops all queued candidate casts");
  game.leaveStage();
  assert.equal(game.expansionEffects().length,0);
  game.start();
  assert.equal(game.weaponLevels().hamaya,0);
});
