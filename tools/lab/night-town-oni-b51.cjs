'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');

const origin = process.env.YOKAI_C3A_ORIGIN || 'http://127.0.0.1:8849';
const out = path.resolve(__dirname, '../../scratch/balance-round2');
const stages = require('../../docs/STAGE_PATHS.json').stages.map(({ id }) => id);
const skills = ['katana','needle','fire','barrier','thunder','boom','ink_trail','seal_nail',
  'shikigami','hamaya','spider_silk','ice_ball','wind_hole'];

function mount() {
  const dt = 1/60;
  const check = (condition, message, details) => {
    if (!condition) throw new Error(`${message} ${JSON.stringify(details ?? '')}`);
  };
  const round = value => Number(value.toFixed(3));
  let ledger = null;
  window.b51Hit = (e, raw, damage, source, impact, fixed, before) => {
    if (ledger && e === ledger.actor) ledger.hit(raw, damage, source, impact, fixed, before);
  };
  window.b51Oil = (amount, source) => {
    if (ledger?.oil) ledger.oil(amount, source);
  };
  function resetRandom(seed) {
    Math.random = expansionApi.randomFor(seed);
  }
  function draftSetup(seed) {
    resetRandom(seed);
    tutorial = null;
    spawnT = 1e6;
    xp = xpNeed();
    update(dt);
    check(state === 'levelup','XP did not reach normal offerUp',{stage:STAGE.id,state,tutorial:!!tutorial,artPending:artPending()});
  }
  function cards() {
    check(state === 'levelup' && choices.length === 3 && new Set(choices.map(c=>c.choiceId)).size === 3 &&
      choices.every(c=>c.ok() && c.type !== 'fusion'),'Invalid natural draft',{level,ids:choices.map(c=>c.choiceId)});
    return choices.map(({ id, choiceId, type, lv }) => ({ id, choiceId, type, lv }));
  }
  function choose(i) {
    levelupCooldown = 0;
    const result = applyChoice(i, buildRevision);
    check(result.ok,'Offer selection failed',result);
    return result;
  }
  function nextOffer() {
    xp = xpNeed();
    offerUp();
    return cards();
  }
  function clearCasts() {
    inkTrail.reset(); sealNail.reset(); shikigami.reset(); expansionSkills.reset();
    proj=[]; needles=[]; needleQueued=[]; winds=[]; ghosts=[]; crosscuts=[];
    barrierPulses=[]; sacredSanctuary=null; dragonShots=[]; dragonScorches=[]; splitblasts=[]; inkfireMarks=[];
    for (const id of Object.keys(wT)) wT[id] = 0;
    atkT = fireAttackT = 0;
  }
  function castProbe(id) {
    const rank = WL[id], before = { ...WL };
    const oldP = { ...P }, previousEnemies = enemies, oldTime = elapsed, oldSolids = solids.slice();
    for (const key of Object.keys(WL)) if (key !== id) WL[key] = 0;
    clearCasts();
    const target = {type:'boss',x:P.x+70,y:P.y,hp:1e6,max:1e6,r:36,speed:0};
    const crowd = Array.from({length:4},(_,i)=>({type:'ghost',x:target.x+48,y:target.y+(i-1.5)*37,
      hp:1e5,max:1e5,r:18,speed:0}));
    const impacts = new Set(), effects = new Set();
    let hits = 0;
    enemies = id==='shikigami' ? [target] : [target,...crowd];
    solids.length=0;
    Object.assign(P,{faceAng:0,faceX:1});
    ledger = {actor:target,hit(_raw,_dmg,source,impact) { hits++; impacts.add(source || impact || 'shared'); }};
    try {
      const movement = {start:{x:P.x,y:P.y},end:{x:P.x+12,y:P.y}};
      for (let i=0;i<720;i++) {
        elapsed += dt;
        if (id === 'seal_nail' || id === 'ink_trail') target.x = P.x+(i < 2 ? 70 : 0);
        weapons(dt,movement);
        if (expansionIds.includes(id)) {
          for (const fx of expansionSkills.visuals(P)) if (fx.id===id) effects.add(fx.event);
        }
        if (i===90 || i===180 || i===390) drawWorld();
      }
      check(hits>0 && target.hp<target.max,'Acquired skill did not damage a legal target',{id,rank,hits});
      const result = {rank,hits,damage:round(target.max-target.hp),impacts:[...impacts],effects:[...effects]};
      if (id==='shikigami') result.wolves = shikigami.bodies().length;
      if (id==='katana') result.nearScale = resolveAttackSpec(id,rank,getBuildState()).nearSlash?.scale ?? null;
      return result;
    } finally {
      ledger = null;
      clearCasts();
      Object.assign(WL,before); Object.assign(P,oldP);
      enemies = previousEnemies; elapsed = oldTime; replaceList(solids,oldSolids);
    }
  }

  const makeTarget = (actor, x, y, gap) => ({x:actor.x+x*gap,y:actor.y+y*gap+44/tiltK()});
  const gap = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  const dpsBuilds = {
    player: {ids:['katana','needle','barrier','boom'],range:106},
    blade: {ids:['katana'],range:92},
    bow: {ids:['katana','hamaya'],range:335},
    wolf: {ids:['katana','shikigami'],range:155},
    poison: {ids:['katana','ink_trail'],range:78,orbit:true},
    control: {ids:['katana','spider_silk','ice_ball','wind_hole'],range:155},
    mixed: {ids:['katana','fire','thunder','seal_nail'],range:90}
  };
  function setBuild(name, rank) {
    const build = dpsBuilds[name];
    clearCasts();
    if (name==='player' && rank===5) {
      check(WL.katana===1 && build.ids.slice(1).every(id=>WL[id]===5) && b.dmg===2.4 && b.oilRegen===.12,
        'Comparison entry did not load the matched fixed build',{WL,b});
      return build;
    }
    for (const id of Object.keys(WL)) WL[id] = 0;
    for (const id of build.ids) WL[id] = id==='katana' && name!=='blade' ? 1 : rank;
    Object.assign(b,{dmg:rank===5 ? 2.4 : 1.8,dmgUp:rank===5 ? 4 : 2,
      rate:rank===5 ? 3 : 1,crit:rank===5 ? 2 : 1,spd:rank===5 ? 2 : 1,dash:rank===5 ? 2 : 1});
    if (rank===3) { maxOil-=30; oil-=30; b.oilRegen=.06; }
    if (rank===5) for (const id of build.ids) {
      const variant = Object.keys(MUTATION_CONFIG).find(key=>MUTATION_CONFIG[key].skillId===id && canAddMutation(key));
      if (variant) buildMutations.push(variant);
      prepareApprovedSkillArt(id,WL[id]);
    }
    return build;
  }
  function pickPoint(actor, pillar, {range,orbit}, induce) {
    const foot = makeTarget(actor,0,0,0);
    const hazard = actor.hazard;
    const offset = 44/tiltK();
    const mark = hazard?.marks?.[0];
    const dx = P.x-foot.x, dy = P.y-foot.y;
    const nowAngle = Math.atan2(dy,dx);
    const risk = q => {
      if (!hazard || hazard.phase === 'recovery') return false;
      if (hazard.kind==='oniBasic') {
        const x=q.x-hazard.x, y=q.y-hazard.y;
        const side=Math.atan2(Math.sin(Math.atan2(y,x)-hazard.angle),Math.cos(Math.atan2(y,x)-hazard.angle));
        return Math.hypot(x,y)<hazard.move.reach+20 && Math.abs(side)<hazard.move.halfAngle+.18;
      }
      if (mark) return gap(q,mark)<mark.r+23;
      if (hazard.moves?.[hazard.index]?.type==='oni-spin') return gap(q,foot)<158;
      if (hazard.dash) {
        const x=q.x-foot.x, y=q.y-foot.y, a=hazard.dash.angle;
        return x*Math.cos(a)+y*Math.sin(a)>-20 && Math.abs(-x*Math.sin(a)+y*Math.cos(a))<hazard.dash.r+30;
      }
      return false;
    };
    const lure = induce && !pillar.broken;
    const desired = lure ? pillar : orbit ? actor : foot;
    const radius = lure ? 53 : range;
    const base = lure ? Math.atan2(pillar.y-foot.y,pillar.x-foot.x) : nowAngle+(orbit ? .65 : 0);
    let best = P, score = Infinity;
    for (const step of [0,1,-1,2,-2,3,-3,4,-4,5,-5,6,-6,7,-7,8]) {
      const angle = base+step*Math.PI/8;
      for (const extra of [0,68,143]) {
        const r = radius+extra;
        const q = {x:desired.x+Math.cos(angle)*r,y:desired.y+Math.sin(angle)*r};
        const maxStep=Math.min(50,gap(P,q))/Math.max(1,gap(P,q));
        const sample={x:P.x+(q.x-P.x)*maxStep,y:P.y+(q.y-P.y)*maxStep};
        if (blocked(sample.x,sample.y,18,P.x,P.y) || gap(q,foot)<59 ||
            (!pillar.broken && (gap(sample,pillar)<42 || gap(q,pillar)<42))) continue;
        const pillarPenalty=!induce && !pillar.broken ? Math.max(0,200-gap(q,pillar))*5 : 0;
        const scoreQ = gap(P,q)*.55 + extra*.63 + Math.abs(step)*(lure ? 8 : orbit ? 20 : 3)
          + (risk(q) ? 800 : 0) + pillarPenalty
          + (Math.abs(q.y-offset-START.y)>620 ? 100 : 0);
        if (scoreQ<score) { best=q; score=scoreQ; }
      }
    }
    return {point:best,escape:risk(P) && !risk(best)};
  }

  async function duel({seed,name,rank,induce,hitAudit=false}) {
    resetRandom(seed);
    document.querySelector('#c3a-boss-status').nextElementSibling.click();
    for (let i=0;i<140 && artPending();i++) await new Promise(resolve=>setTimeout(resolve,30));
    const build = setBuild(name,rank);
    officialCombatSeed = seed;
    let actor;
    for (let n=0;n<90 && !actor;n++) { update(dt); actor=enemies.find(e=>e.officialWaveBoss && e.final); }
    check(actor?.shield,'No scheduled sealed final Boss',{state,elapsed,shortcut:oniTest});
    // Fix starting separation. The stock duel still locates the pillar, runs the quiz,
    // moves, attacks, spawns the audience and computes damage/healing at 60 Hz.
    Object.assign(actor,{x:P.x+180,y:P.y-44/tiltK(),revealT:0,introduced:true});
    STORE.get(actor.word.jp).box=0;
    for (let i=0;i<80 && !(bossQ?.reading && bossQ.lock<=0);i++) update(dt);
    check(bossQ?.reading && bossQ.mode==='text','No readable native seal',{quiz:bossQ?.mode,elapsed});
    answerBoss(bossQ.ans.indexOf(bossQ.word));
    check(oniDuel?.boss===actor && actor.hp===actor.max && actor.oniPillar?.hits===0,'Duel/initial pillar unavailable',
      {shield:actor.shield,hp:actor.hp,pillar:actor.oniPillar,art:formalOniMotion});
    const pillar=actor.oniPillar;
    const start=elapsed, initialOil=oil, initialHp=actor.hp;
    let hits=0, downDamage=0, healthDamage=0, playerDamage=0, oilHits=0, breachStart=null, armorChecks=0;
    const hitTimes=[], attackTypes=new Set(), playerSources=new Set(), bySource={};
    ledger={actor,hit(raw,damage,source,impact,fixed,before) {
      const down=actor.hazard?.kind==='oniDown';
      const ratio=pillar.broken ? (down ? 1 : .5) : (100-selectedOniReduction())/100;
      check(Math.abs(damage-raw*ratio)<1e-6,'Damage bypassed armor',{raw,damage,source,impact,fixed,ratio});
      armorChecks++;
      const applied=Math.min(before,damage);
      healthDamage+=applied;
      const key=source || impact || 'shared';
      bySource[key]=(bySource[key]||0)+applied;
      if (down) downDamage+=applied;
    },oil(amount,source){playerDamage+=amount;oilHits++;playerSources.add(source ?? 'contact');}};
    try {
      if (hitAudit) return checkDamageSources(actor, pillar);
      let intent;
      for (let i=0;i<60*150 && state==='play' && actor.hp>0;i++) {
        if (i%5===0) intent=pickPoint(actor,pillar,build,induce);
        const x=intent.point.x-P.x, y=intent.point.y-P.y, distance=Math.hypot(x,y);
        joy=distance>7 ? {dx:x/distance,dy:y/distance} : null;
        if (intent.escape && distance>60 && actor.hazard?.t>.15 && dashCd<=0 && i%5===0) dash();
        if (name!=='poison' && distance<=7) {
          P.faceAng=Math.atan2(actor.y-P.y,actor.x-P.x);
          P.faceX=Math.sign(actor.x-P.x)||1;
        }
        const hazard = actor.hazard;
        if (hazard?.smashCount) attackTypes.add(`${hazard.smashCount}-slam`);
        if (hazard?.title) attackTypes.add(hazard.title);
        update(dt);
        if (pillar.hits!==hits) { hits=pillar.hits; hitTimes.push(round(elapsed-start)); }
        if (pillar.broken && breachStart===null) breachStart=elapsed;
      }
      const end=actor.hp<=0 ? 'kill' : state==='lost' ? 'death' : state!=='play' ? state : 'timeout';
      return {seed,name,rank,induce,reduction:selectedOniReduction(),end,time:round(elapsed-start),
        hp:initialHp,hpLeft:round(Math.max(0,actor.hp)),hitTimes,brokenAt:breachStart===null ? null : round(breachStart-start),
        healed:round(actor.regenRestored || 0),downDamage:round(downDamage),damage:round(healthDamage),
        playerDamage:round(playerDamage),oilHits,oilStart:initialOil,oilLeft:round(oil),playerSources:[...playerSources],
        attackTypes:[...attackTypes],armorChecks,bySource,variants:[...buildMutations]};
    } finally { ledger=null; joy=null; }
  }

  function checkDamageSources(actor,pillar) {
    const results=[];
    const oldP={...P}, oldTime=elapsed, oldFull=actor.max;
    const states=[
      {phase:'armored',broken:false,down:false,factor:(100-(oniArmorTrial ?? 80))/100},
      {phase:'vulnerable',broken:true,down:true,factor:1},
      {phase:'recovered',broken:true,down:false,factor:.5}
    ];
    for (const id of Object.keys(WI).filter(id=>!id.startsWith('fusion_'))) {
      for (const {phase,broken,down,factor} of states) {
        clearCasts();
        for (const key of Object.keys(WL)) WL[key]=0;
        WL[id]=5;
        buildMutations=[];
        for (const variant of Object.keys(MUTATION_CONFIG).filter(key=>MUTATION_CONFIG[key].skillId===id).slice(0,2)) {
          if (canAddMutation(variant)) buildMutations.push(variant);
        }
        lateStats.dmg=.04;
        pillar.broken=broken;
        pillar.hits=broken ? 3 : 0;
        actor.hazard=down ? {kind:'oniDown',t:0,duration:7,damageMultiplier:2} : null;
        const targetHp=1e6;
        Object.assign(P,{...oldP,faceAng:0,faceX:1});
        Object.assign(actor,{hp:targetHp,max:targetHp,x:P.x+70,y:P.y,freezeT:0,slowT:0,inb:0});
        const sources={}, hits=[];
        ledger.hit=(raw,damage,source,impact,fixed)=>{
          const key=[source,impact,fixed ? 'fixed' : ''].filter(Boolean).join('/') || 'shared';
          check(Math.abs(raw*factor-damage)<1e-6,'Damage bypassed armor',{id,phase,key,raw,damage,factor});
          sources[key]=(sources[key]||0)+1;
          hits.push(damage);
        };
        const move={start:{x:P.x,y:P.y},end:{x:P.x+12,y:P.y}};
        const spectators=Array.from({length:5},(_,i)=>({type:'ghost',x:P.x+110,y:P.y+(i-2)*36,
          hp:1e5,max:1e5,r:18,speed:0}));
        enemies=[actor,...spectators];
        for (let i=0;i<720;i++) {
          elapsed+=dt;
          if (id==='seal_nail' || id==='ink_trail') actor.x=P.x+(i<2 ? 70 : 0);
          weapons(dt,move);
        }
        check(hits.length>0 && Math.abs(targetHp-actor.hp-hits.reduce((sum,n)=>sum+n,0))<.001,
          'Boss HP changes did not match shared hit events',{id,phase,hits:hits.length,hp:actor.hp});
        results.push({id,phase,hits:hits.length,damage:round(targetHp-actor.hp),sources,variants:[...buildMutations]});
        elapsed=oldTime;
      }
    }
    delete actor.hazard;
    actor.hp=actor.max=oldFull;
    const fixedChecks=[];
    const passiveChecks=[];
    for (const {phase,broken,down,factor} of states) {
      pillar.broken=broken;
      actor.hazard=down ? {kind:'oniDown',t:0,duration:7,damageMultiplier:2} : null;
      actor.hp=oldFull;
      let fixedHit=0;
      ledger.hit=(_raw,damage,_source,_impact,fixed)=>{ if(fixed) fixedHit=damage; };
      hurt(actor,100,false,false,'fixed-audit','audit-percent',true);
      check(Math.abs(fixedHit-100*factor)<1e-7 && Math.abs(oldFull-actor.hp-fixedHit)<1e-7,
        'Fixed HP damage got wrong factor',{fixedHit,factor});
      fixedChecks.push({phase,raw:100,before:oldFull,after:round(actor.hp),damage:round(fixedHit)});
      let passiveHit=0;
      ledger.hit=(_raw,damage,source)=>{ if(source==='passive:oil_heal') passiveHit=damage; };
      UP.find(card=>card.id==='oil_heal').f();
      check(Math.abs(passiveHit-3.2*getEffectiveDmg()*factor)<1e-7,'Oil heal pulse got wrong factor',{passiveHit,factor});
      passiveChecks.push({phase,damage:round(passiveHit)});
    }
    return {sources:results,fixedChecks,passiveChecks};
  }

  window.b51 = {
    start: stage=>start(stage), ready:()=>!artPending(),
    state:()=>({state,stage:STAGE.id,level,save:DEV_MODE.sessionKey(location),standardSkillPool:DEV_MODE.usesStandardSkillPool(location),
      formalOni,shortcut:oniTest,armor:oniArmorReduction,skillLab:!!expansionLab,artReady:expansionApi.artReady(),
      canStart: Object.keys(CONTENT.STAGES).filter(STORE.isStageUnlocked),best:STORE.data.best}),
    opened(seed) {
      draftSetup(seed);
      return {cards:cards(),legal:GAME_BUILD_RULES.weaponOfferKeys(WI,WL,MAX_ACTIVE_WEAPONS,seals,window).eligibleWeaponKeys};
    },
    train(id,seed) {
      draftSetup(seed);
      const acquired=[], mutations=[], ranks=[];
      if (WL[id]===1) ranks.push(castProbe(id));
      for (let steps=0;steps<145;steps++) {
        const offered=cards();
        let i=offered.findIndex(c=>c.type==='weapon' && c.id===id);
        if (i<0) i=offered.findIndex(c=>c.choiceId.startsWith(`mutation:${id}:`) && mutations.length<2);
        if (i<0) i=offered.findIndex(c=>c.type!=='weapon' && c.type!=='mutation');
        if (i<0) i=offered.findIndex(c=>c.type==='weapon' && WL[c.id]>0);
        if (i<0) i=0;
        const chosen=offered[i];
        choose(i);
        if (chosen.type==='weapon' && chosen.id===id) {
          check(WL[id]===chosen.lv,'Weapon copy did not level up',chosen);
          acquired.push({level,offered:offered.map(c=>c.choiceId),choice:chosen.choiceId});
          if (chosen.lv===1 || chosen.lv===5) ranks.push(castProbe(id));
        }
        if (chosen.choiceId.startsWith(`mutation:${id}:`)) {
          check(buildMutations.includes(chosen.id) && !mutations.includes(chosen.id),'Mutation did not apply once',chosen);
          mutations.push(chosen.id);
        }
        if (WL[id]===5 && mutations.length===2) break;
        nextOffer();
      }
      check(WL[id]===5 && mutations.length===2,'Could not naturally complete build',{id,seed,level,WL,mutations});
      return {id,seed,acquired,mutations,ranks,mutated:castProbe(id)};
    },
    late(seed) {
      draftSetup(seed);
      const samples={}, selected={};
      let rerolled=0;
      while(level<1000) {
        let offered=cards();
        if (rerolls>0 && [1,8,30].includes(level)) {
          const before=rerolls;
          levelupCooldown=0; reroll();
          check(rerolls===before-1,'Native reroll was not spent',level);
          rerolled++;
          offered=cards();
        }
        if ([1,30,100,500,999].includes(level)) samples[level]=offered.map(c=>c.choiceId);
        let idx=offered.findIndex(c=>c.type==='weapon' || c.type==='mutation');
        if (idx<0) idx=0;
        selected[offered[idx].type]=(selected[offered[idx].type]||0)+1;
        choose(idx);
        nextOffer();
      }
      samples[level]=cards().map(c=>c.choiceId);
      return {seed,checkedLevels:level,rerolled,samples,selected,lateStats:{...lateStats},slots:getBuildState().activeSkills};
    },
    duel
  };
}

async function pageAt(browser, suffix, legacy = false) {
  const page=await browser.newPage({viewport:{width:1170,height:720},serviceWorkers:'block'});
  const errors=[], media=new Map();
  page.on('pageerror',error=>errors.push(error.message));
  page.on('response',response=>{const pathname=new URL(response.url()).pathname;
    if (pathname.includes('/assets/') || pathname.includes('/art/')) media.set(pathname,response.status());
  });
  await page.addInitScript(({ legacy, stages })=>{
    // Each browser context is isolated from the player's real browser/profile.
    if (legacy) localStorage.setItem('yokai-delivery-v1',JSON.stringify({best:417,coins:60,m:{},
      progress:{unlocked:Object.fromEntries(stages.map(id=>[id,true])),
        completed:Object.fromEntries(stages.slice(0,-1).map(id=>[id,true])),stages:{}}}));
    for(const key of ['yokai-tutorial-v1','yokai-delivery-dev-v1:tutorial-v1']) localStorage.setItem(key,'"skip"');
    localStorage.setItem('yokai-muted-v1','false');
  },{legacy,stages});
  await page.route(/\/js\/game\.js(?:\?|$)/,async route=>{
    const response=await route.fetch();
    let source=await response.text();
    for (const [needle,patch] of [
      ['  initFusionBridge();',`(${mount.toString()})();\n  initFusionBridge();`],
      ['        update(stepDt, hitStopped && stepIndex === 0);',''],
      ['    const oniBreakMultiplier =','    const incoming = dmg;\n    const oniBreakMultiplier ='],
      ['    e.hp -= dmg;','    e.hp -= dmg;\n    window.b51Hit(e,incoming,dmg,skillId,impactType,fixedHpDamage,hpBeforeHit);'],
      ['    oil -= actualDamage;','    oil -= actualDamage;\n    window.b51Oil(actualDamage,autoPlaySource || label);']
    ]) {
      assert.ok(source.includes(needle),needle);
      source=source.replace(needle,patch);
    }
    await route.fulfill({response,body:source});
  });
  await page.goto(origin+'/'+suffix);
  await page.waitForFunction(()=>window.b51?.ready());
  return {page,errors,media};
}

async function auditDraft(browser) {
  const receipt=[];
  for (const [suffix,legacy,stageIds] of [['',false,stages.slice(0,1)],['',true,stages],
    ['?dev=1',false,stages.slice(0,1)],['?dev=1&oniTest=run',false,stages.slice(0,1)]]) {
    const {page,errors,media}=await pageAt(browser,suffix,legacy);
    const starts=[],training=[];
    const entry=await page.evaluate(()=>b51.state());
    assert.ok(entry.standardSkillPool && !entry.skillLab && entry.canStart.length===(legacy ? 8 : 1),JSON.stringify(entry));
    assert.equal(entry.best,legacy ? 417 : 0);
    for (const stage of stageIds) {
      const seedOf=new Map();
      for (let index=0;index<90 && seedOf.size<skills.length;index++) {
        await page.evaluate(stage=>b51.start(stage),stage);
        if (index===0) await page.waitForFunction(()=>b51.ready());
        const seed=1206+index*7919;
        const sample=await page.evaluate(seed=>b51.opened(seed),seed);
        assert.deepEqual([...sample.legal].sort(),[...skills].sort(),stage);
        for (const card of sample.cards.filter(c=>c.type==='weapon')) if(!seedOf.has(card.id)) seedOf.set(card.id,seed);
      }
      assert.deepEqual([...seedOf.keys()].sort(),[...skills].sort(),stage);
      starts.push({stage,actualFirstOffers:Object.fromEntries(seedOf)});
    }
    let late=null;
    if (!suffix) {
      for (const id of skills) {
        await page.evaluate(()=>b51.start('night-town'));
        await page.waitForFunction(()=>b51.ready());
        const seed=starts[0].actualFirstOffers[id];
        training.push(await page.evaluate(([id,seed])=>b51.train(id,seed),[id,seed]));
      }
      await page.evaluate(()=>b51.start('night-town'));
      await page.waitForFunction(()=>b51.ready());
      late=await page.evaluate(()=>b51.late(45147));
    }
    assert.deepEqual(errors,[]);
    receipt.push({suffix,legacy,entry,starts,training,late,mediaOk:[...media.values()].filter(code=>code===200||code===206).length,
      mediaFailures:[...media].filter(([,code])=>code>=400)});
    await page.close();
  }
  return receipt;
}

async function auditEntry(browser) {
  const page=await browser.newPage({viewport:{width:1170,height:720},serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  try {
    await page.goto(origin+'/');
    await page.waitForFunction(()=>document.body.dataset.gameScreen==='menu');
    await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.body.dataset.gameScreen==='map');
    await page.keyboard.press('ArrowRight');
    for (let i=0;i<8 && await page.locator('body').getAttribute('data-game-screen')==='map';i++) {
      await page.waitForTimeout(250);
      await page.keyboard.press('Enter');
    }
    await page.waitForFunction(()=>document.body.dataset.gameScreen==='other' &&
      localStorage.getItem('yokai.overworld.lastNode')==='night-town');
    const receipt=await page.evaluate(()=>({search:location.search,screen:document.body.dataset.gameScreen,
      node:localStorage.getItem('yokai.overworld.lastNode'),standardSkillPool:DEV_MODE.usesStandardSkillPool(location),
      sessionKey:DEV_MODE.sessionKey(location),shikigami:!!window.GAME_SHIKIGAMI,
      expansion:window.GAME_SKILL_EXPANSION.catalogIds(window),skillLab:!!window.DEV_ACTIVE_SKILL_LAB}));
    await page.goto(origin+'/c3b5-hud');
    await page.waitForFunction(()=>window.NIGHT_TOWN_BOSS_HUD?.status()==='ready');
    const labels=await page.locator('#samples .sample').allTextContents();
    const armorLabels=labels.filter(label=>label.startsWith('妖力護甲'));
    assert.deepEqual(armorLabels.map(label=>Number(label.match(/(\d+)%/)[1])),[50,80,90]);
    for (const reduction of [50,80,90]) {
      const href=await page.getByRole('link',{name:`尾王減傷 ${reduction}%`}).getAttribute('href');
      assert.equal(new URL(href,origin).searchParams.get('oniArmor'),String(reduction));
    }
    assert.deepEqual(errors,[]);
    return {...receipt,armorLabels};
  } finally { await page.close(); }
}

async function auditBalance(browser) {
  const matrix=[],coverage=[];
  for (const reduction of [50,80,90]) {
    const {page,errors}=await pageAt(browser,`?dev=1&oniTest=boss&oniArmor=${reduction}`);
    const entry=await page.evaluate(()=>b51.state());
    assert.equal(entry.armor,reduction);
    assert.equal(entry.shortcut,'boss');
    assert.equal(entry.save,'yokai-delivery-dev-v1');
    const args={seed:1206,name:'player',rank:5,induce:false,hitAudit:true};
    coverage.push({reduction,...await page.evaluate(args=>b51.duel(args),args)});
    for (const name of ['player','blade','bow','wolf','poison','control','mixed']) {
      for (const rank of [3,5]) for (const seed of [1206,45147]) for (const induce of [false,true]) {
        const row=await page.evaluate(args=>b51.duel(args),{name,rank,seed,induce});
        assert.equal(row.hitTimes.length,induce ? 3 : 0,JSON.stringify(row));
        matrix.push(row);
        console.log(reduction,name,rank,seed,induce,row.end,row.time,row.brokenAt,row.hpLeft);
      }
    }
    assert.deepEqual(errors,[]);
    await page.close();
  }
  return {matrix,coverage};
}

async function main() {
  await fs.mkdir(out,{recursive:true});
  const browser=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']});
  try {
    const mode=process.argv[2];
    if (mode==='armor') {
      const {page,errors}=await pageAt(browser,'?dev=1&oniTest=boss');
      const coverage=await page.evaluate(()=>b51.duel({seed:1206,name:'blade',rank:5,induce:false,hitAudit:true}));
      assert.deepEqual(errors,[]);
      assert.equal(coverage.sources.length,39);
      assert.deepEqual(coverage.fixedChecks.map(row=>row.damage),[20,100,50]);
      await fs.writeFile(path.join(out,'c3b6-armor-sources.json'),
        JSON.stringify({chrome:browser.version(),...coverage},null,2)+'\n');
      await page.close();
    }
    if (mode==='entry' || !mode) await fs.writeFile(path.join(out,'c3b51-entry.json'),
      JSON.stringify({chrome:browser.version(),...await auditEntry(browser)},null,2)+'\n');
    if (mode==='draft' || !mode) await fs.writeFile(path.join(out,'c3b51-draft.json'),
      JSON.stringify({chrome:browser.version(),receipt:await auditDraft(browser)},null,2)+'\n');
    if (mode==='balance' || !mode) await fs.writeFile(path.join(out,'c3b51-balance.json'),
      JSON.stringify({chrome:browser.version(),...await auditBalance(browser)},null,2)+'\n');
  } finally { await browser.close(); }
}

main().catch(error=>{console.error(error);process.exitCode=1;});
