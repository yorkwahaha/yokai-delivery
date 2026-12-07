"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const {chromium} = require("playwright");

const origin = process.env.YOKAI_C3A_ORIGIN || "http://127.0.0.1:8849";
const out = path.resolve(__dirname,"../../scratch/balance-round2");
const stages = ["night-town","rain-port","sakura-pass","bamboo-maze","hyakki-kyoto","snow-temple","spirit-ferry","yomi"];

function attach() {
  const tick = () => update(1/60);
  const pos = () => ({x:P.x,y:P.y});
  const check = (success,subject,details) => { if (!success) throw Error(subject+" "+JSON.stringify(details)); };
  const sound = {recorded:AUDIO.speakRecorded,speak:AUDIO.speak};
  let actor, quiz, log, deliverSound;
  let testMode = "stub";
  AUDIO.speakRecorded = (asset,done) => {
    log.push({event:"prompt",asset,mode:bossQ.mode,reading:bossQ.reading,canAnswer:sealQuiz.canAnswer(bossQ)});
    const report = value => { log.push({event:"audio",value}); done(value); };
    if (testMode === "real") return sound.recorded.call(AUDIO,asset,report);
    deliverSound=report;
    return () => report("interrupted");
  };
  AUDIO.speak = (text,opts) => {
    log.push({event:"speech",text,shield:actor?.shield,submitted:!bossQ,opts});
    if (testMode === "real") sound.speak.call(AUDIO,text,opts);
  };

  async function arm(stage,wave,level,mode="stub",intro=false) {
    testMode=mode;
    log=[];
    deliverSound=null;
    start(stage);
    tutorial=null;
    for (let i=0; i<75 && artPending(); i++) await new Promise(done=>setTimeout(done,50));
    check(!artPending(),"Stage artwork did not settle",stage);
    const word=ALL.find(w=>window.DELIVERY_MEDIA.pathForWord("audio",w.jp));
    check(word,"No lesson audio for stage",stage);
    STORE.data.m[word.jp]={box:level,ok:level,ng:0,lastSeen:0,missBoost:1};
    study.seen(word);
    bossStage=bossSchedule.jumpToWave(wave);
    for (let i=0;i<wave;i++) bossSchedule.recordDefeat({type:"boss",officialWaveBoss:true,bossIndex:i});
    elapsed=BOSS_TIMES[wave]-.025;
    actor=null;
    for (let i=0;i<80 && !actor;i++) {
      tick();
      actor=enemies.find(e=>e.officialWaveBoss && e.bossIndex===wave);
    }
    check(actor?.shield && actor.word===word,"Expected actual scheduled Boss and its selected word",
      {stage,wave,actor:actor?.word,state,elapsed,schedule:bossSchedule.snapshot()});
    const opening=log.slice();
    Object.assign(actor,{x:P.x+120,y:P.y,revealT:0});
    if (intro) actor.introduced=false;
    for (let i=0;i<48;i++) tick();
    quiz=bossQ;
    check(quiz?.word===word && quiz.reading && quiz.lock===0,"Seal did not reach a safe reading frame",
      {stage,wave,level,reading:bossQ?.reading,state,artPending:artPending(),quiz:bossQ?.mode});
    const before=log.slice();
    if (quiz.mode==="listening" && quiz.audioState==="playing") {
      answerBoss(quiz.ans.indexOf(word));
      check(actor.shield && bossQ===quiz,"Answer accepted before playback finished");
    }
    return {stage,wave:wave+1,level,mode:quiz.mode,opening,before,
      answerLocked:!sealQuiz.canAnswer(quiz),word:word.jp,choices:quiz.ans.map(w=>w.zh),
      standardRun,formalOni,bossVersion:oniVersionFor(actor)};
  }

  function complete({wrongFirst=false,leave=false}={}) {
    const returnPoint=pos();
    if (leave) {
      P.x+=550;
      tick();
      deliverSound?.("heard");
      Object.assign(P,returnPoint);
      tick();
    } else if (testMode==="stub") deliverSound?.("heard");
    for (let i=0;i<12;i++) tick();
    if (wrongFirst) {
      answerBoss(quiz.ans.findIndex(w=>w!==quiz.word));
      check(actor.shield && bossQ.wrong.length===1,"Wrong submission unexpectedly answered");
      bossCurseRemaining=0;
      for (let i=0;i<35;i++) tick();
    }
    answerBoss(quiz.ans.indexOf(quiz.word));
    check(!actor.shield,"Correct submission did not break the seal",
      {phase:quiz.audioState,lock:quiz.lock,reading:quiz.reading});
    return {log:log.slice(),mode:quiz.mode,shield:actor.shield,duel:oniDuel?.boss===actor,
      pending:!!bossQ,word:quiz.word.jp};
  }

  window.c3b5 = {
    artReady:()=> !artPending(),
    arm,complete,
    startNormal:()=>start("night-town"),
    heard:()=>quiz?.audioState==="heard" || quiz?.mode==="text",
    state:()=>({elapsed,standardRun,formalOni,bossLabRun,wave:bossSchedule.nextWaveIndex(),stage:STAGE.id,
      portrait:isPortrait(),shortcut:oniTest,save:STORE.key,katana:WL.katana,orders:orders.length})
  };
}

async function mount(page) {
  await page.addInitScript(()=>{
    localStorage.setItem("yokai-delivery-v1",'{"best":417}');
    localStorage.setItem("yokai-delivery-dev-v1:tutorial-v1",'"skip"');
    localStorage.setItem("yokai-muted-v1","false");
  });
  await page.route(/\/js\/game\.js(?:\?|$)/,async route=>{
    const response=await route.fetch(),source=await response.text();
    const mount="  initFusionBridge();",step="        update(stepDt, hitStopped && stepIndex === 0);";
    assert.ok(source.includes(mount) && source.includes(step));
    await route.fulfill({response,body:source.replace(mount,"("+attach.toString()+")();\n"+mount).replace(step,"")});
  });
}

async function run() {
  const browser=await chromium.launch({channel:"chrome",args:["--autoplay-policy=no-user-gesture-required"]});
  try {
    const page=await browser.newPage({viewport:{width:1170,height:720},serviceWorkers:"block"});
    const errors=[],clips=new Map();
    page.on("pageerror",e=>errors.push(e.message));
    page.on("response",r=>clips.set(new URL(r.url()).pathname,r.status()));
    await mount(page);
    await page.goto(origin+"/?dev=1&oniTest=run");
    await page.getByRole("button",{name:"從 0:00 開始／重置"}).click();
    await page.waitForFunction(()=>c3b5.artReady());
    const start=await page.evaluate(()=>c3b5.state());
    assert.deepEqual([start.elapsed,start.standardRun,start.formalOni,start.bossLabRun,start.wave,start.katana],[0,true,true,false,0,1]);

    const matrix=[];
    for (const stage of stages) {
      for (let wave=0;wave<4;wave++) {
        await page.waitForFunction(()=>c3b5.artReady());
        const a=await page.evaluate(([stage,wave])=>c3b5.arm(stage,wave,3),[stage,wave]);
        const b=await page.evaluate(()=>c3b5.complete());
        assert.equal(a.mode,"listening");
        assert.deepEqual(a.opening,[]);
        assert.equal(a.before.length,1);
        assert.deepEqual([a.before[0].event,a.before[0].reading,a.before[0].canAnswer],["prompt",true,false]);
        assert.equal(b.log.filter(e=>e.event==="prompt").length,1);
        assert.deepEqual(b.log.at(-1),{event:"speech",text:a.word,shield:false,submitted:true,opts:{duck:false}});
        assert.equal(a.bossVersion,stage==="night-town" && wave===3 ? "v2" : null);
        matrix.push({...a,after:b.log,duel:b.duel});
      }
    }

    const edgeCases={};
    for (const [label,level,opt,intro] of [["fresh",0,{},true],["two",2,{},false],
      ["leave",3,{leave:true},false],["wrong",3,{wrongFirst:true},false]]) {
      const a=await page.evaluate(([level,intro])=>c3b5.arm("night-town",0,level,"stub",intro),[level,intro]);
      const b=await page.evaluate(opt=>c3b5.complete(opt),opt);
      if (level<3) {
        assert.equal(a.mode,"text");
        assert.equal(b.log.filter(e=>e.event==="prompt").length,0);
        assert.equal(b.log.filter(e=>e.event==="speech").length,Number(intro));
      } else if (opt.leave) {
        assert.deepEqual(b.log.map(e=>e.event),["prompt","audio","audio"]);
        assert.equal(b.mode,"text");
      } else assert.deepEqual(b.log.map(e=>e.event),["prompt","audio","speech"]);
      edgeCases[label]={...a,after:b.log};
    }

    const real=[];
    for (const [stage,wave] of [["night-town",0],["night-town",1],["night-town",2],["night-town",3],["rain-port",0]]) {
      const a=await page.evaluate(([stage,wave])=>c3b5.arm(stage,wave,4,"real"),[stage,wave]);
      await page.waitForFunction(()=>c3b5.heard(),null,{timeout:9000});
      const b=await page.evaluate(()=>c3b5.complete());
      assert.deepEqual(b.log.map(e=>e.event),["prompt","audio","speech"]);
      assert.equal(b.log[1].value,"heard");
      assert.equal(b.log[2].submitted,true);
      const status=clips.get("/"+a.before[0].asset);
      assert.ok(status===200 || status===206,JSON.stringify({asset:a.before[0].asset,status}));
      real.push({...a,http:status,after:b.log});
    }
    assert.equal(await page.evaluate(()=>localStorage.getItem("yokai-delivery-v1")),'{"best":417}');

    await page.goto(origin+"/");
    await page.evaluate(()=>c3b5.startNormal());
    const defaults=await page.evaluate(()=>c3b5.state());
    assert.deepEqual([defaults.stage,defaults.standardRun,defaults.formalOni,defaults.bossLabRun,defaults.shortcut],
      ["night-town",true,true,false,null]);

    await page.goto(origin+"/c3b5-hud");
    await page.waitForFunction(()=>window.NIGHT_TOWN_BOSS_HUD?.status()==="ready" && document.querySelectorAll(".sample").length>40);
    const hud=await page.evaluate(()=>({samples:document.querySelectorAll(".sample").length,
      font:document.querySelector(".sample span").style.fontFamily,status:document.querySelector("#status").textContent}));
    assert.equal(hud.font,'"Yokai Night Town Kai"');
    await page.screenshot({path:path.join(out,"c3b5-font-preview.png"),fullPage:true});
    await page.route(/YokaiNightTownKai-Bold\.woff2/,r=>r.abort());
    await page.reload();
    await page.waitForFunction(()=>window.NIGHT_TOWN_BOSS_HUD?.status()==="fallback" && document.querySelectorAll(".sample").length>40);
    hud.failureFont=await page.locator(".sample span").first().evaluate(node=>node.style.fontFamily);
    assert.equal(hud.failureFont,"system-ui");
    assert.deepEqual(errors,[]);
    await fs.writeFile(path.join(out,"c3b5-quiz-audio.json"),JSON.stringify({chrome:browser.version(),start,defaults,matrix,edgeCases,real,hud},null,2)+"\n");
    console.log(matrix.length,"scheduled seals,",real.length,"real recordings,",hud.samples,"HUD samples");
  } finally { await browser.close(); }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
