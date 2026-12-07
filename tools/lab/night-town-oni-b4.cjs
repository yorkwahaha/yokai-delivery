"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const {chromium} = require("playwright");

const origin = process.env.YOKAI_C3A_ORIGIN || "http://127.0.0.1:8849";
const formal = process.argv.includes("--formal");
const out = path.resolve(__dirname,"../../scratch/balance-round2");
const base = "/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1" +
  "&bossLab=1&bossWave=4&bossHp=full&oniR4=1&oniR41=1&oniRefill=3&oniB3=all";

// Attach this only to the Playwright response. Keep the real W4 scheduler,
// seal, combat, player movement and HUD, while stepping short fixtures at 60 Hz.
function installProbe() {
  const check = (ok,detail,value) => { if (!ok) throw Error(detail+" "+JSON.stringify(value)); };
  const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  const tick = () => update(1/60);
  const offset = () => 44/tiltK();
  const bossForRun = () => enemies.find(e => e.officialWaveBoss && e.bossIndex === 3);
  const combat = () => window.NIGHT_TOWN_ONI_COMBAT;
  const foot = e => ({x:e.x,y:e.y+offset()});
  const actors = () => ({boss:foot(boss),player:{x:P.x,y:P.y}});
  const near = (a,b) => Math.abs(a-b)<.01;
  let boss, radarCalls = [], frameDraw, plans, crateOrigin, otherMarks;

  function spawn() {
    boss = undefined;
    for (let i=0; i<70 && !boss; i++) { tick(); boss=bossForRun(); }
    check(boss?.shield,"W4 seal missing",boss?.hp);
    return {marker:!!hudExtra(elapsed).oniPillar,health:boss.hp};
  }

  function unseal() {
    const spot = [150,-150,110,-110,185,-185].map(dx=>({x:P.x+dx,y:P.y-offset()}))
      .find(q=>!blocked(q.x,q.y,16) && !blocked(P.x,P.y,6,q.x,q.y+offset()));
    check(spot,"No open point from which to answer the seal");
    Object.assign(boss,spot,{revealT:0});
    for (let i=0; i<90 && (!bossQ?.reading || bossQ.lock>0); i++) tick();
    check(bossQ?.reading && bossQ.lock<=0,"Seal question did not open");
    answerBoss(bossQ.ans.indexOf(bossQ.word));
    for (const id of Object.keys(WL)) WL[id]=0;
    P.inv=30;
    check(oniDuel?.boss===boss,"Duel did not start");
    if (oniB4 !== "chase" && oniTest !== "chase") check(boss.oniPillar,"Duel did not place a live pillar",{boss:foot(boss),player:P.x});
    return {pillar:boss.oniPillar && {...boss.oniPillar},mode:oniB4,formal:formalOni,
      d3:oniDuel.crowd?.refill,orderCount:orders.length,pursuit:oniVersionFor(boss)};
  }

  function watch() {
    const create = window.BOSS_PURSUIT?.create;
    if (create) window.BOSS_PURSUIT.create = () => {
      const route = create(), next = route.next;
      route.next = (...args) => {
        const result = next(...args);
        if (result.planned) plans++;
        return result;
      };
      return route;
    };
    const marker = combat().drawPillarMarker;
    combat().drawPillarMarker = (context,x,y,time,edge) => {
      const m = context.getTransform();
      radarCalls.push({x,y,edge,screenX:m.a*x+m.e,screenY:m.d*y+m.f});
      return marker(context,x,y,time,edge);
    };
    const draw = ctx.drawImage;
    ctx.drawImage = function(img,...args) {
      if (img === window.ART?.hud_radar_frame) frameDraw = args;
      return draw.call(ctx,img,...args);
    };
    const arc = ctx.arc, moveTo = ctx.moveTo, translate = ctx.translate, rotate = ctx.rotate;
    ctx.arc = function(x,y,r,...args) {
      if (otherMarks && r===5 && ctx.fillStyle==="#ff3b4f") otherMarks.boss.push({x,y});
      return arc.call(ctx,x,y,r,...args);
    };
    ctx.moveTo = function(x,y) {
      if (otherMarks && x===11 && y===0 && ctx.fillStyle==="#ffd478") otherMarks.arrows.push(otherMarks.angle);
      return moveTo.call(ctx,x,y);
    };
    ctx.translate = function(x,y) {
      otherMarks?.translations.push({x,y});
      return translate.call(ctx,x,y);
    };
    ctx.rotate = function(angle) {
      if (otherMarks) otherMarks.angle=angle;
      return rotate.call(ctx,angle);
    };
  }

  function record(seconds,target,terrain) {
    const start = distance(P,foot(boss));
    let maxStep = 0, maxIdle = 0, idle = 0, reverse = 0, heading;
    let closest = start;
    plans = 0;
    for (let i=0; i<seconds*60; i++) {
      if (target) Object.assign(P,target(i));
      if (terrain) replaceList(solids,terrain);
      const before = {x:boss.x,y:boss.y};
      tick();
      const dx = boss.x-before.x, dy = boss.y-before.y, step = Math.hypot(dx,dy);
      maxStep = Math.max(maxStep,step);
      check(step <= 3.501,"Normal chase moved more than 210 units/s",{before,dx,dy});
      for (const f of [0,.25,.5,.75,1]) {
        check(!blocked(before.x+dx*f,before.y+dy*f,16),"Pursuit crossed solid terrain",{before,dx,dy,f});
      }
      const gap = distance(P,foot(boss));
      closest = Math.min(closest,gap);
      if (step>.1) {
        if (heading && heading.x*dx+heading.y*dy < -5) reverse++;
        heading = {x:dx,y:dy};
      }
      idle = gap > 103 && step < .05 ? idle+1 : 0;
      maxIdle = Math.max(maxIdle,idle);
    }
    return {start,end:distance(P,foot(boss)),closest,maxStep,maxIdle,reverse,plans};
  }

  function setup(from,to,terrain) {
    const pos = p => ({x:crateOrigin.x+p[0],y:crateOrigin.y+p[1]});
    const a = pos(from), p = pos(to);
    Object.assign(P,{x:p.x,y:p.y+offset(),inv:30,knockQueue:[]});
    syncWorld(true);
    Object.assign(boss,a,{attackCd:60,oniBasic:{holding:false,next:0,cooldown:60},
      freezeT:0,revealT:0,slowT:0});
    delete boss.hazard;
    replaceList(solids,terrain);
  }

  function verifyRadar(trace=false) {
    radarCalls = [];
    frameDraw = null;
    otherMarks = trace ? {boss:[],translations:[],arrows:[]} : null;
    runFrame(performance.now());
    const marks=otherMarks;
    otherMarks=null;
    return {marks:radarCalls,frame:frameDraw,player:{x:P.x,y:P.y},pillar:{...boss.oniPillar},otherMarks:marks,
      mode:inputMode,scale:VIEWPORT.get().scale};
  }

  window.b4Probe = {
    ready:()=> !artPending(),
    visualReady:()=>fadeT===0 && lastScreen==="run",
    spawn,unseal,watch,verifyRadar,
    chase() {
      const crossHouse = blocked(P.x,P.y-offset(),16,boss.x,boss.y);
      boss.attackCd = 60;
      boss.oniBasic = {holding:false,next:0,cooldown:60};
      const actual = {crossHouse,actors:actors(),...record(4)};
      check(crossHouse && actual.end < actual.start-100 && actual.end<=103 && actual.maxIdle<24,
        "Real house opening did not show a complete detour",actual);
      crateOrigin = {x:P.x,y:P.y-offset()};
      const rect = (x0,y0,x1,y1) => ({x0:x0+crateOrigin.x,y0:y0+crateOrigin.y,x1:x1+crateOrigin.x,y1:y1+crateOrigin.y});
      const wall = rect(0,-95,175,95);
      const tests = {};
      for (const [label,from,to,terrain] of [
        ["open",[-175,0],[-5,0],[]],
        ["corner",[-20,-55],[270,30],[wall,rect(-160,-108,-33,-75)]],
        ["multiple",[-80,0],[440,0],[wall,rect(200,-160,350,40),rect(15,125,250,220)]],
        ["narrow",[-80,-5],[250,-75],[rect(0,-230,170,-25),rect(0,9,170,235)]],
        ["moving",[-100,0],[260,-75],[wall]]
      ]) {
        setup(from,to,terrain);
        const moving = i => {
          const t=i/60;
          const p = t<.8 ? [260,-75+220*t] : t<2.3 ? [260-205*(t-.8),101] : [-48,101-115*Math.min(1,t-2.3)];
          return {x:crateOrigin.x+p[0],y:crateOrigin.y+p[1]+offset()};
        };
        const result = record(7,label==="moving" ? moving : null,terrain);
        check(result.end<=103 && result.maxIdle<30 && result.reverse<6 && result.plans<15,
          "Pursuit did not settle "+label,result);
        if (label==="open") check(near(result.end,78) && near(result.maxStep,3.5) && !result.plans,
          "Direct speed, gap or planning changed",result);
        tests[label]=result;
      }
      const random=Math.random;
      let spectator;
      try {
        Math.random=()=>.9;
        spectator=addSpawnEnemy(1,{x:P.x+75,y:P.y},false);
      } finally { Math.random=random; }
      combat().joinCrowd(spectator,()=>.5,true,1.5);
      const xpOnGround=()=>gems.reduce((sum,g)=>sum+g.v,0);
      const beforeXp=xpOnGround();
      strikeOniSpectators({angle:0},spectator.max,e=>e===spectator?{x:e.x-30,y:e.y}:null,0,true);
      const collateral={killed:spectator.hp<=0,xp:xpOnGround()-beforeXp};
      check(collateral.killed && collateral.xp===2,"Spectator did not drop normal XP",{...collateral,state});
      return {actual,tests,collateral};
    },
    nativeChase() {
      boss.attackCd=60;
      boss.oniBasic={holding:false,next:0,cooldown:60};
      placeOniChaseReview(boss,offset());
      check(blocked(P.x,P.y-offset(),16,boss.x,boss.y),"No B3 comparison house");
      return {actors:actors(),...record(4)};
    },
    radarOffsets() {
      const anchor = {x:P.x,y:P.y};
      const p = boss.oniPillar;
      const at = (dx,dy,trace=false) => { Object.assign(p,{x:anchor.x+dx,y:anchor.y+dy}); return verifyRadar(trace); };
      const near = at(320,-160);
      const mid = at(-850,220);
      const edge = [at(2500,900,true),at(-2500,-900,true),at(40,-2600,true),at(0,2400,true)];
      window.UI_THEME = "classic";
      const classic = {near:at(320,-160),edge:at(2500,900)};
      delete window.UI_THEME;
      const art=ART.hud_radar_frame;
      ART.hud_radar_frame = null;
      const fallback = {near:at(320,-160),edge:at(2500,900)};
      ART.hud_radar_frame = art;
      const orderPoint = {x:P.x-240,y:P.y-140}, sealPoint = {x:P.x+430,y:P.y+180};
      const draw = UI.drawHud;
      const word={zh:"米",jp:"こめ",cue:"text"};
      UI.drawHud = (...args) => {
        args[12] = {to:sealPoint,word,reading:false};
        args[14] = [{from:orderPoint,word,life:50}];
        return draw(...args);
      };
      const {otherMarks:{boss:bossMarks,translations},frame} = at(660,-330,true);
      UI.drawHud = draw;
      const [x,y,size]=frame, k=(size*.365-7)/1300;
      const projected = p => ({x:x+.499*size+(p.x-P.x)*k,y:y+.481*size+(p.y-P.y)*k});
      const stamped = p => {
        const m=projected(p);
        return translations.some(t=>Math.hypot(t.x-m.x,t.y-m.y)<.01);
      };
      return {near,mid,edge,classic,fallback,coexistence:{order:stamped(orderPoint),seal:stamped(sealPoint),boss:bossMarks.length}};
    },
    playPillar() {
      const p=boss.oniPillar, startHits=p.hits;
      check(startHits===2 && combat().pillarArmor(boss)===.5,"Wrong radar quick-test setup",p);
      const startHp=boss.hp;
      for(let i=0;i<12;i++) tick();
      check(boss.hp>startHp,"The intact stone did not heal");
      // Put the existing stone under the player for a real phase-2 smash impact.
      // Leave all break and attack resolution in the game.
      Object.assign(p,{x:P.x,y:P.y});
      delete boss.hazard;
      boss.attackCd=0;
      boss.oniSmash={unlocked:2,phase:1,chain:null,ordinary:0,retryAt:0};
      let frames=0;
      for (; frames<240 && !p.broken; frames++) tick();
      check(p.broken && p.hits===3 && boss.hazard?.kind==="oniDown" && boss.hazard.duration===7,
        "Real third smash did not break the stone",{p,h:boss.hazard,frames});
      check(combat().vulnerability(boss)===2 && combat().regenerationRate(boss)===0,"Break state changed");
      return {frames,healthGain:boss.hp-startHp,punish:boss.hazard.duration,marks:verifyRadar().marks};
    },
    drawAtRest(isolate=false) {
      const pillar = boss.oniPillar, location={x:pillar.x,y:pillar.y};
      if (isolate) Object.assign(pillar,{x:P.x+520,y:P.y-400});
      const result = verifyRadar();
      Object.assign(pillar,location);
      const mark = result.marks[0];
      if (!mark) return result;
      const au = cv.width/(cv.getBoundingClientRect().width || cv.width);
      const size = Math.max(3,Math.round(7*au));
      const pixels = ctx.getImageData(Math.round(mark.screenX)-size,Math.round(mark.screenY)-size,size*2,size*2).data;
      let gold = 0;
      for (let i=0;i<pixels.length;i+=4) {
        if (pixels[i]>130 && pixels[i+1]>85 && pixels[i]-pixels[i+2]>45) gold++;
      }
      return {...result,gold};
    }
  };
}

async function exercise(browser,mode,viewport,{touch=false,measure=true,previewOrigin=origin}={}) {
  const context = await browser.newContext({viewport,hasTouch:touch,deviceScaleFactor:touch?2:1,serviceWorkers:"block"});
  try {
    const page = await context.newPage(), errors = [], denied = [];
    page.on("pageerror",e=>errors.push(e.message));
    page.on("console",m=>{if (m.text().includes("遊戲迴圈發生錯誤")) errors.push(m.text());});
    page.on("response",r=>{if (r.status()===403 && r.url().includes("/art/dev-runtime/")) denied.push(new URL(r.url()).pathname);});
    await page.addInitScript(() => {
      let seed = 1206;
      Math.random = () => { seed^=seed<<13; seed^=seed>>>17; seed^=seed<<5; return (seed>>>0)/4294967296; };
      localStorage.setItem("yokai-delivery-v1",'{"best":417}');
      localStorage.setItem("yokai-delivery-dev-v1:tutorial-v1",'"skip"');
    });
    await page.route(/\/js\/game\.js(?:\?|$)/,async route => {
      const response=await route.fetch(), source=await response.text();
      const mount="  initFusionBridge();", tick="        update(stepDt, hitStopped && stepIndex === 0);";
      assert.ok(source.includes(mount) && source.includes(tick));
      await route.fulfill({response,body:source.replace(mount,"("+installProbe.toString()+")();\n"+mount).replace(tick,"")});
    });
    const suffix=mode==="radar" ? "&oniPhase=2&oniPillarQuick=1" : "";
    const officialEntry = {all:"boss",chase:"chase",radar:"pillar"};
    const route = formal && officialEntry[mode] ? "/?dev=1&oniTest="+officialEntry[mode] :
      base+(mode==="b3" ? "" : "&oniB4="+mode)+suffix;
    await page.goto(previewOrigin+route,{waitUntil:"domcontentloaded"});
    const button=page.getByRole("button",{name:"開始／重置 Boss"});
    const panel=page.locator("#c3a-boss-review");
    await button.click();
    await page.waitForFunction(()=>window.b4Probe?.ready() && window.NIGHT_TOWN_ONI_COMBAT);
    await page.waitForFunction(()=>performance.getEntriesByType("resource").some(x=>x.name.endsWith("__seal-pillar.webp")));
    assert.equal((await page.evaluate(()=>b4Probe.spawn())).marker,false);
    await page.waitForFunction(()=>Object.values(NIGHT_TOWN_BOSS_MOTION.b3PreviewStatus()).filter(x=>x==="ready").length===4);
    await page.evaluate(()=>b4Probe.watch());
    const duel=await page.evaluate(()=>b4Probe.unseal());
    if (formal && mode!=="b3") assert.deepEqual([duel.formal,duel.d3,duel.orderCount,duel.pursuit],[true,3,0,"v2"]);
    const result={duel};
    if (mode==="chase") {
      result.chase=await page.evaluate(()=>b4Probe.chase());
      if (!formal) assert.equal((await page.evaluate(()=>b4Probe.verifyRadar())).marks.length,0);
    }
    if (mode==="b3") {
      assert.equal((await page.evaluate(()=>b4Probe.verifyRadar())).marks.length,0);
      result.original=await page.evaluate(()=>b4Probe.nativeChase());
      assert.ok(result.original.end>103);
    }
    if (mode==="radar" || mode==="all") {
      await page.waitForFunction(()=>b4Probe.visualReady());
      result.raster=await page.evaluate(formal=>b4Probe.drawAtRest(formal),formal);
      assert.ok(result.raster.gold>=6,JSON.stringify(result.raster));
      assert.equal(result.raster.marks.length,1);
      if (measure) {
        result.radar=await page.evaluate(()=>b4Probe.radarOffsets());
        for (const sample of [result.radar.near,result.radar.mid,...result.radar.edge]) {
          const [x,y,size]=sample.frame, [mark]=sample.marks;
          const cx=x+.499*size, cy=y+.481*size, max=size*.365-7;
          const dx=sample.pillar.x-sample.player.x, dy=sample.pillar.y-sample.player.y;
          const len=Math.hypot(dx,dy);
          const projected=Math.min(1,1300/len)*max/1300-(len>1300?11/len:0);
          assert.equal(mark.edge,len>1300);
          assert.ok(Math.abs(mark.x-(cx+dx*projected))<.01 && Math.abs(mark.y-(cy+dy*projected))<.01);
          if (mark.edge) {
            assert.equal(sample.otherMarks.arrows.length,1);
            assert.ok(Math.abs(sample.otherMarks.arrows[0]-Math.atan2(mark.y-cy,mark.x-cx))<.001);
          }
        }
        assert.deepEqual(result.radar.coexistence,{order:true,seal:true,boss:1});
        for (const radar of [result.radar.classic,result.radar.fallback]) {
          assert.equal(radar.near.marks[0].edge,false);
          assert.equal(radar.edge.marks[0].edge,true);
        }
      }
      if (touch) {
        await page.evaluate(()=> {
          const pad={connected:true,axes:[.75,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
          Object.defineProperty(navigator,"getGamepads",{configurable:true,value:()=>[pad]});
        });
        await page.waitForFunction(()=>b4Probe.verifyRadar().mode==="gamepad");
        result.gamepadMarks=(await page.evaluate(()=>b4Probe.verifyRadar())).marks.length;
        assert.equal(result.gamepadMarks,1);
      }
      if (mode==="radar") {
        await page.screenshot({path:path.join(out,(formal?"c3b5":"c3b4")+"-radar-"+viewport.width+".png")});
        result.break=await page.evaluate(()=>b4Probe.playPillar());
        assert.deepEqual(result.break.marks,[]);
        if (formal) await panel.locator("summary").first().click();
        await button.click();
        assert.equal((await page.evaluate(()=>b4Probe.spawn())).marker,false);
        assert.equal((await page.evaluate(()=>b4Probe.unseal())).pillar.broken,false);
        assert.equal((await page.evaluate(()=>b4Probe.verifyRadar())).marks.length,1);
        result.restart=true;
      }
    }
    assert.equal(await page.evaluate(()=>localStorage.getItem("yokai-delivery-v1")),'{"best":417}');
    assert.deepEqual(errors,[]);
    assert.deepEqual(denied,[]);
    return result;
  } finally { await context.close(); }
}

(async()=>{
  const browser=await chromium.launch({channel:"chrome"});
  try {
    const result={version:browser.version(),seed:1206};
    for (const [name,mode,viewport,options] of [
      ["chase","chase",{width:1170,height:720}],
      ["baseline","b3",{width:1170,height:720}],
      ["desktop","radar",{width:1366,height:768}],
      ["tablet","radar",{width:1180,height:820},{touch:true}],
      ["compact","all",{width:844,height:390},{measure:false}]
    ]) {
      result[name]=await exercise(browser,mode,viewport,options);
      console.log(name,JSON.stringify(result[name].chase ?? result[name].break ?? result[name].original ?? result[name].raster.marks));
    }
    if (process.env.YOKAI_B4_LAN_ORIGIN) {
      result.lan=await exercise(browser,"all",{width:1024,height:768},
        {touch:true,measure:false,previewOrigin:process.env.YOKAI_B4_LAN_ORIGIN});
      console.log("lan",JSON.stringify(result.lan.raster.marks));
    }
    assert.deepEqual(result.chase.chase.actual.actors,result.baseline.original.actors);
    await fs.writeFile(path.join(out,formal?"c3b5-chrome.json":"c3b4-chrome.json"),JSON.stringify(result,null,2)+"\n");
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
