'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { chromium } = require('playwright');
const sharp = require('sharp');

const gait = process.argv.includes('--gait');
const finale = process.argv.includes('--finale');
const r2 = process.argv.includes('--r2');
const abc = process.argv.find(arg=>arg.startsWith('--abc='));
const batchSize = Number(abc?.slice(6) || process.argv.find(arg=>arg.startsWith('--ab='))?.slice(5) || 0);
const duel = r2 || finale || batchSize > 0 || process.argv.includes('--duel');
const c3b = duel ? '2' : process.argv.find(arg=>/^--c3b=[012]$/.test(arg))?.at(-1);
const pursuit = gait || c3b !== undefined || process.argv.includes('--pursuit');
const origin = process.env.YOKAI_C3A_ORIGIN || 'http://127.0.0.1:'+(c3b?8845:gait?8844:pursuit?8843:8842);
const output = process.env.YOKAI_ONI_PROBE_OUT || path.resolve(__dirname, '../../scratch/balance-round2',
  r2 ? 'night-town-oni-c3b2-r2' : abc ? 'night-town-oni-c3b2-r2-abc' : batchSize ? 'night-town-oni-c3b2-ab' :
  finale ? 'night-town-oni-c3b2-b' : duel ? 'night-town-oni-c3b2-a1' :
  c3b === '2' ? 'night-town-oni-c3b2-a' : c3b ? 'night-town-oni-c3b'+c3b : gait?'night-town-boss-pursuit-210':pursuit?'night-town-boss-pursuit-r3':'night-town-boss-motion');
// Canonical atlases moved under the stage boss dir (M6 consolidation); the
// former art/dev-runtime copies no longer exist on disk or on the server.
const atlas = '/assets/img/stages/night-town/bosses/night-town-boss/night-town-boss__motion.webp';
const pursuitAtlas = atlas.replace('__motion','__pursuit');
const gaitAtlas = atlas.replace('__motion','__gait');
const pillarAtlas = '/assets/img/stages/night-town/scenery/objects/night-town__seal-pillar.webp';
const wallAtlas = '/assets/img/stages/hyakki-kyoto/scenery/terrain/hyakki-kyoto__block-wall.webp';
const atlasFile = url => path.resolve(__dirname,'../..','.'+url);
const base = '/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1'+(pursuit?'&oniMoves=1':'')+
  (c3b ? '&c3b='+c3b : '')+(duel?'&oniDuel=1':'');
const routes = {direct:base+'&bossLab=1&bossWave=4&bossHp=full', full:base+'&c3aRun=1'};

// Installed by Playwright inside the game closure. Only the test clock, actor
// starting positions and the first three full-run schedule records are fixtures.
function installProbe() {
  const pilot = () => window.NIGHT_TOWN_BOSS_MOTION;
  let boss, nativeSpeed, openingChecks;
  const tick = (dt=.025) => update(dt);
  const check = (ok, message) => { if (!ok) throw Error(message); };
  const png = () => cv.toDataURL('image/png').split(',')[1];
  window.oniProbe = {
    ready: () => !artPending() && [...c3aImages.values()].every(img => img.complete),
    exerciseClose() {
      answerBoss(bossQ.ans.indexOf(bossQ.word));
      const offset=44/tiltK(), dt=1/60;
      const passive=dt*(.43-(b.oilRegen || 0));
      let lane;
      for (const dy of [0,72,-72,144,-144,220,-220,320,-320,460,-460]) {
        for (const dx of [0,144,-144,290,-290,450,-450]) {
          const x=P.x+dx,y=P.y+dy;
          if (!blocked(x+135,y,18,x-175,y) && !blocked(x-50,y-offset,22,x-175,y-offset) &&
              !blocked(x+30,y,6,x-75,y)) { lane={x,y}; break; }
        }
        if (lane) break;
      }
      check(lane,'No open lane for normal attack');
      const reset=(distance)=>{
        Object.assign(boss,{x:lane.x-75,y:lane.y-offset,speed:nativeSpeed,attackCd:30,freezeT:0,slowT:0});
        Object.assign(P,{x:boss.x+distance,y:lane.y,inv:0,knockQueue:[]});
        b.spd=0;
        b.shield=0;
        syncWorld();
      };
      reset(165);
      boss.oniBasic={holding:false,next:0,cooldown:30};
      const startX=boss.x;
      tick(dt);
      check(Math.abs(boss.x-startX-210*dt)<.001,'Approach speed changed');
      for(let i=0;i<75;i++) tick(dt);
      const stop=boss.x, separation=P.x-stop, stationaryOil=oil;
      check(Math.abs(separation-78)<.001 && !boss.hazard,'Boss failed to hold at approach gap');
      keys.add('l');
      for(let i=0;i<25;i++) tick(dt);
      keys.delete('l');
      check(boss.x===stop && P.x-boss.x>=58 && Math.abs(stationaryOil-oil-25*passive)<.001,
        'Body gap or passive contact damage');
      P.x=stop+110;
      tick(dt);
      check(boss.x===stop,'Chase did not hold in hysteresis band');
      P.x=stop+130;
      tick(dt);
      check(boss.x>stop,'Chase did not resume outside hysteresis band');
      const captures={}, attacks=[];
      for(const dodge of [false,true]) {
        reset(90);
        boss.oniBasic.cooldown=0;
        tick(dt);
        const h=boss.hazard, x=boss.x, oldOil=oil, began=elapsed;
        check(h?.kind==='oniBasic' && h.phase==='telegraph' && h.angle===0,'Basic attack failed to lock');
        for(let i=0;i<12;i++) tick(dt);
        window.oniDraws=[];
        drawWorld();
        const draws=window.oniDraws;
        window.oniDraws=null;
        check(pilot().frame(boss,elapsed)?.state==='telegraph_basic' &&
          draws.some(call=>call.path.endsWith('c3a-v2-oni__warning.webp')),'Missing raster warning or character pose');
        captures[dodge?'cleave-warning':'sweep-warning']=png();
        if(dodge) keys.add('r');
        for(let i=0;h.phase==='telegraph' && i<60;i++) tick(dt);
        keys.delete('r');
        const escaped=P.x-x;
        check(h.phase==='active' && h.angle===0 && Math.abs(oldOil-oil-(elapsed-began)*passive/dt)<.001,
          'Windup hit early or aimed again');
        const early=oil;
        tick(dt);
        const knock=P.knockQueue?.[0]?.remaining || 0, loss=early-oil-passive;
        drawWorld();
        if(!dodge) captures['sweep-impact']=png();
        for(let i=0;boss.hazard && i<70;i++) {
          tick(dt);
          check(boss.x===x,'Boss pursued inside attack or its last recovery tick');
        }
        check(!boss.hazard,'Basic attack did not finish');
        check(dodge ? !h.hit && knock===0 && escaped>h.move.reach && Math.abs(loss)<.01 :
          h.hit && knock===38 && Math.abs(loss-charmGuardOilLoss(7))<.01,'Normal attack hit resolution');
        attacks.push({title:h.title,hit:!!h.hit,knock,gapAtActive:escaped,oilLoss:+loss.toFixed(3)});
      }
      return {captures,separation,attacks,officialSave:localStorage.getItem(DEV_MODE.OFFICIAL_KEY)};
    },
    exerciseBreach(broken) {
      answerBoss(bossQ.ans.indexOf(bossQ.word));
      const dt=1/60, captures={}, offset=44/tiltK();
      boss.attackCd=120;
      b.spd=0;
      b.shield=0;
      check(getEffectiveMoveSpeed()===230,'Expected unbuffed walking speed');
      for(let i=0;i<240 && !oniBreachWall;i++) tick(dt);
      const wall=oniBreachWall, pillar=boss.oniPillar;
      check(wall && pillar && !pillar.broken && solids.includes(wall),
        'W4 did not place an intact wall and an intact pillar');
      const site={x:wall.x,y:wall.y};
      const deliveryShape=()=>JSON.stringify({
        houses:houses.map(h=>[h.id,h.x,h.y,ansPos(h)]),
        solids:solids.filter(s=>s!==wall)
      });
      const center=(x,y)=>{
        Object.assign(P,{x,y,inv:0,knockQueue:[]});
        syncWorld(true);
      };
      const fixedCamera=()=>RENDERER.setCam(wall.x-W/2,wall.y-H/(2*tiltK()));
      const capture=name=>{fixedCamera();drawWorld();captures[name]=png();};
      const walk=(key,frames)=>{
        keys.add(key);
        for(let i=0;i<frames;i++)tick(dt);
        keys.delete(key);
      };
      const startY=wall.y-70;
      center(wall.x,startY);
      const originalDelivery=deliveryShape();
      check(blocked(wall.x,wall.y+70,18,wall.x,startY),'Intact wall did not block crossing');
      capture('wall-intact');
      walk('d',40);
      check(P.y < wall.y-30 && P.y > startY,'Player could cross the intact wall, or never moved');
      const stoppedY=P.y;
      if (broken) {
        pillar.broken=true;
        pillar.hits=3;
        boss.hazard={kind:'oniDown',phase:'recovery',x:boss.x,y:boss.y+offset,t:0,duration:7,
          angle:0,damageMultiplier:2};
      }
      const hpAtCrossing=boss.max*.5;
      hurt(boss,(boss.hp-hpAtCrossing)/(broken?2:1),false,false,'','',true);
      check(boss.oniBreachPending && !boss.oniBreachDone,'Damage entry lost the exact half-HP crossing');
      const house=houses.find(h=>!blocked(h.x+110,h.y+125,18));
      check(house,'No delivery reading fixture');
      const readingPos=ansPos(house)[1];
      function pauseForReading(cast) {
        const before=cast?.t, clock=elapsed, hp=boss.hp;
        center(readingPos.x,readingPos.y);
        job={to:house,word:house.word,reading:true,barrierTimer:10};
        for(let i=0;i<24;i++)tick(dt);
        check(job.reading && elapsed===clock && boss.hp===hp && boss.hazard===cast && cast?.t===before &&
          wall.collapsedAt===undefined,'Combat or collapse clock leaked during real delivery read state');
        job=null;
        center(wall.x,startY);
      }
      const down=broken?boss.hazard:undefined;
      pauseForReading(down);
      check(!boss.oniBreachDone && boss.hp===hpAtCrossing,'Read started or consumed half-phase');
      if (down) {
        for(let i=0;i<410;i++)tick(dt);
        check(boss.hazard===down && down.t>=6.8 && down.t<7 &&
          NIGHT_TOWN_ONI_COMBAT.vulnerability(boss)===2 && !boss.oniBreachDone,
          'Half-phase clipped the 7-second damage window');
        for(let i=0;i<20 && !boss.hazard?.wall;i++)tick(dt);
      } else {
        tick(dt);
      }
      const breach=boss.hazard, healedAboveHalf=boss.hp>hpAtCrossing;
      check(breach?.kind==='oniBreach' && breach.wall===wall && breach.dangerous &&
        boss.oniBreachDone,'Pending transition did not start with a walkable exit');
      if (!broken) check(healedAboveHalf,'Regeneration did not cross back above 50% before transition');
      const roar=pilot().frame(boss,elapsed);
      check(roar?.state==='phase_change','Missing roar pose during transition');
      capture('wall-warning');
      pauseForReading(breach);
      for(let i=0;i<12;i++)tick(dt);
      const began=elapsed, preOil=oil;
      keys.add('u');
      for(let i=0;i<100 && breach.phase==='telegraph';i++)tick(dt);
      keys.delete('u');
      check(breach.phase==='recovery' && wall.collapsedAt!==undefined,'Wall did not collapse');
      const walkClear=Math.hypot(P.x-wall.x,P.y-wall.y);
      check(walkClear>breach.r && !blocked(wall.x,wall.y+70,18,wall.x,startY),'Escape or new path blocked');
      const damage=preOil-oil-(elapsed-began)*(.43-(b.oilRegen||0));
      check(Math.abs(damage)<.001,'No-shoe dodge took damage');
      capture('wall-impact');
      const beforeRegen=boss.regenRestored;
      for(let i=0;i<58;i++)tick(dt);
      check(!boss.hazard && boss.oniPillar===pillar && pillar.broken===broken &&
        (broken ? boss.regenRestored===beforeRegen : boss.regenRestored>beforeRegen),
        'Collapse changed the pillar or its regeneration');
      center(wall.x,startY);
      check(!solids.includes(wall) && deliveryShape()===originalDelivery,
        'Chunk refresh restored the wall or modified delivery geometry');
      walk('d',42);
      const passedY=P.y;
      check(passedY>wall.y+70,'Player did not walk the newly opened route');
      capture('wall-open');
      boss.hp=boss.max*.7;
      tick(dt);
      hurt(boss,boss.max*.3,false,false,'','',true);
      for(let i=0;i<10;i++)tick(dt);
      check(!boss.oniBreachPending && !boss.hazard?.wall && oniBreachWall===wall,
        'Second crossing reopened the half-HP transition');
      return {captures,site,stoppedY:stoppedY-wall.y,passedY:passedY-wall.y,
        walkSpeed:230,walkClear,damage:+damage.toFixed(3),healedAboveHalf,
        readingPaused:true,pillar:broken?'broken':'intact',fullVulnerability:down?.duration ?? null,
        deliveryGeometryUnchanged:true,officialSave:localStorage.getItem('yokai-delivery-v1')};
    },
    exerciseDuel(full) {
      const dt=1/60, captures={};
      check(oniDuelEnabled && !oniDuel && boss.shield && bossQ?.reading,'Showdown leaked before unsealing');
      if (full) {
        check(openingChecks && orders.length,'Ordinary pre-seal run was interrupted');
        inter=orders[0];
        interact();
        check(job && !job.reading,'No valid carried delivery');
        makeOrder();
      }
      const carried=job;
      // Keep the prior seal outside this fixture's separate pillar and delivery routes.
      const earlier=full ? {...boss,final:false,bossIndex:2,x:P.x+2200,y:P.y,hp:40,max:40,quiz:null} : null;
      if (earlier) enemies.push(earlier);
      const mobSamples=Array.from({length:20},(_,i)=>({
        x:P.x+Math.cos(i*.7)*(45+i*4),y:P.y+Math.sin(i*.7)*(45+i*4),
        hp:30,type:i%3===0?'shooter':'ghost',shootCd:0,wob:i
      }));
      enemies.push(...mobSamples);
      const normalShot={x:P.x,y:P.y,vx:0,vy:0,life:2};
      const bossShot={x:P.x+280,y:P.y+270,vx:0,vy:0,life:3,bossHazard:true};
      enemyBullets=[normalShot,bossShot];
      surgeWarningT=.2;
      const noFarm={xp,score,gems:gems.length};
      answerBoss(bossQ.ans.indexOf(bossQ.word));
      check(oniDuel?.boss===boss && !boss.shield && !orders.length && !inter &&
        !surgeWarningT && !surgePendingCount && job===carried,'Unseal did not atomically enter the showdown');
      check(oniDuel.audience.length===16 && mobSamples.every(e=>e.hp===0 && !enemies.includes(e)) &&
        enemies.length===(earlier?2:1) && (!earlier || enemies.includes(earlier)),
        'Audience or earlier Boss classification is wrong');
      check(enemyBullets.length===1 && enemyBullets[0]===bossShot && oniDuel.fadingShots.length===1,
        'Ordinary bullet stayed harmful or Boss projectile was dropped');
      check(xp===noFarm.xp && score===noFarm.score && gems.length===noFarm.gems,'Retreat generated rewards');
      const held=oniDuel.audience[0], initial={x:held.x,y:held.y};
      drawWorld();
      check(renderActors.some(actor=>actor.spectator===held),'Audience was absent from the draw queue');
      captures['duel-retreat']=png();
      togglePause();
      tick(1);
      check(state==='pause' && oniDuel.age===0 && held.x===initial.x && held.y===initial.y &&
        enemyBullets[0]===bossShot,'Pause changed the retreat clock or projectile');
      togglePause();
      check(state==='play','Pause did not return to combat');

      boss.attackCd=90;
      boss.oniBasic.cooldown=90;
      b.shield=0;
      P.inv=0;
      spawnT=surgeT=orderT=0;
      const beforeOil=oil, beforeClock=elapsed;
      for(let i=0;i<25;i++)tick(dt);
      const ordinaryDamage=beforeOil-oil-(elapsed-beforeClock)*(.43-(b.oilRegen||0));
      check(Math.abs(ordinaryDamage)<.001 && !oniDuel.fadingShots.length && enemyBullets.includes(bossShot) &&
        enemies.every(e=>e.type==='boss') && !surgeWarningT && !orders.length &&
        spawnT===0 && surgeT===0 && orderT===0,'A retired shot, mob, wave, or dispatch returned');
      check(Math.hypot(held.x-initial.x,held.y-initial.y)>10,'Audience did not retreat');
      check(boss.oniPillar && oniBreachWall,'The live encounter did not establish its pillar and breach wall');

      const beforeArmor=boss.hp;
      hurt(boss,20,false,false,'','katana',true);
      check(boss.hp===beforeArmor-10,'Intact pillar did not halve player damage');
      WL.thunder=1;
      wT.thunder=0;
      const beforeThunder=boss.hp;
      tick(dt);
      WL.thunder=0;
      check(boss.hp<beforeThunder && mobSamples.every(e=>e.hp===0) &&
        (!earlier || earlier.hp===earlier.max),'Automatic Thunder missed the only unsealed fight target');
      const thunderDamage=beforeThunder-boss.hp;
      const legalSkills=this.auditSkills(boss,mobSamples);
      if (carried) {
        const origin={x:P.x,y:P.y};
        const index=carried.ans.indexOf(carried.word), pad=ansPos(carried.to)[index];
        check(index>=0 && pad,'Carried delivery has no valid answer');
        Object.assign(P,pad);
        carried.lock=0;
        const clock=elapsed, age=oniDuel.age, hp=boss.hp, completed=delivered;
        for(let i=0;i<15;i++)tick(dt);
        check(job===carried && job.reading && elapsed===clock && oniDuel.age===age && boss.hp===hp,
          'Delivery did not stop the fight and the retreat animation');
        for(let i=0;i<55 && job;i++)tick(dt);
        check(job===null && delivered===completed+1 && !orders.length,'Last delivery did not resolve cleanly');
        Object.assign(P,origin);
        syncWorld(true);
      }
      for(let i=0;i<140 && oniDuel.age<oniRetreatTime;i++)tick(dt);
      check(oniDuel.audience.every(e=>!e.walking && e.x===e.endX && e.y===e.endY),
        'Audience did not reach the visual perimeter');
      drawWorld();
      captures['duel-perimeter']=png();

      const pillarResult=this.exercisePillar(true);
      const finaleResult=oniFinaleEnabled ? this.exerciseFinale(captures) : null;
      if (earlier) {
        // The last parcel must still resolve even if every Boss is now dead.
        job=carried;
        Object.assign(carried,{reading:false,readClosed:false,barrierTimer:null});
        const priorDelivered=delivered;
        const hp=boss.hp;
        hurt(boss,boss.max*3,false,false,'','katana',true);
        check(hp>0 && boss.hp<=0 && !boss.hazard,'Boss death retained a cast or locked HP');
        check(state==='play' && earlier.hp>0 && enemies.includes(earlier) && !bossSchedule.isComplete(),
          'Earlier Boss was skipped at victory');
        earlier.shield=false;
        hurt(earlier,earlier.max*3,false,false,'','katana',true);
        check(state==='play' && job===carried && bossSchedule.isComplete(),'Victory discarded the carried parcel');
        Object.assign(P,ansPos(job.to)[job.ans.indexOf(job.word)]);
        job.lock=0;
        for(let i=0;i<60 && job;i++)tick(dt);
        check(state==='victory' && !oniDuel && runSummary?.delivered===priorDelivered+1,
          'The last parcel did not enter the result after all Bosses died');
        for(let i=0;i<150 && state==='victory';i++)updateVictorySequence(.1);
        check(state==='won' && runSummary,'Victory did not reach the result screen');
      } else {
        oil=1;
        P.inv=0;
        hurtPlayer(8,'fixture');
        check(state==='lampout' && !oniDuel && !job && !enemyBullets.length && !oniBreachWall &&
          !boss.hazard && !boss.oniPillar,'Death retained showdown state');
        updateLampSequence(4);
        check(state==='lost','Defeat did not reach the result screen');
      }
      const terminal=state;
      start('night-town');
      check(state==='play' && !oniDuel && !oniBreachWall && !enemyBullets.length && orders.length,
        'Restart did not restore ordinary dispatch and clear the duel');
      return {...pillarResult,captures:{...captures,'duel-pillar-broken':pillarResult.captures['pillar-broken']},
        audience:16,normalDamage:+ordinaryDamage.toFixed(3),thunderDamage,armoredHit:10,
        carriedDelivered:!!carried,priorBossPreserved:!!earlier,opening:openingChecks ?? null,
        terminal,restarted:true,legalSkills,finale:finaleResult};
    },
    auditSkills(target,spectators,living=false) {
      const original={hp:target.hp,x:target.x,y:target.y,flash:target.flash,freezeT:target.freezeT,slowT:target.slowT};
      const playerStart={...P};
      const ranks={katana:1,barrier:1,fire:1,boom:1,thunder:1,needle:1,ink_trail:1,seal_nail:1,shikigami:5,
        hamaya:1,spider_silk:1,ice_ball:1,wind_hole:1};
      const checks={};
      for (const [id,rank] of Object.entries(ranks)) {
        check(Object.hasOwn(WL,id),'Skill unavailable in this entry: '+id);
        for(const key of Object.keys(WL)) WL[key]=0;
        WL[id]=rank;
        wT[id]=0;
        atkT=0;
        inkTrail.reset();sealNail.reset();shikigami?.reset();expansionSkills?.reset();
        proj=[];needles=[];needleQueued=[];barrierPulses=[];dragonShots=[];splitblasts=[];inkfireMarks=[];
        Object.assign(P,{...playerStart,faceAng:0,faceX:1});
        Object.assign(target,original,{x:P.x+(id==='fire'?78:62),y:P.y,hp:original.hp});
        const move={start:{x:P.x,y:P.y},end:{x:P.x+12,y:P.y}};
        if(id==='seal_nail' || id==='ink_trail'){
          weapons(1/60,move);
          Object.assign(target,{x:move.start.x,y:move.start.y});
        }
        for(let i=0;i<360 && target.hp===original.hp;i++) weapons(1/60,move);
        checks[id]=Number((original.hp-target.hp).toFixed(3));
        check(checks[id]>0 && (living || spectators.every(m=>m.hp===0 && !enemies.includes(m))),
          'Skill missed the eligible Boss: '+id);
        WL[id]=0;
      }
      proj=[];needles=[];needleQueued=[];barrierPulses=[];dragonShots=[];splitblasts=[];inkfireMarks=[];
      inkTrail.reset();sealNail.reset();shikigami?.reset();expansionSkills?.reset();
      Object.assign(P,playerStart);
      Object.assign(target,original);
      return checks;
    },
    async exerciseR2({count,phase,full,measure,seed}) {
      const dt=1/60, offset=44/tiltK(), combat=NIGHT_TOWN_ONI_COMBAT, captures={};
      const saved=P.x;
      const destination=full && orders[0];
      if(destination) {inter=destination;interact();}
      const carried=job;
      if(full) for(let i=0;i<count;i++) spawnEnemy(1,380+i%3*30,i*Math.PI*2/count,false,true);
      const mobShot={x:P.x,y:P.y,vx:0,vy:0,life:2};
      const bossShot={x:P.x+320,y:P.y+260,vx:0,vy:0,life:.65,bossHazard:true};
      enemyBullets=[mobShot,bossShot];
      answerBoss(bossQ.ans.indexOf(bossQ.word));
      check(oniDuel?.ring.length===count && !orders.length && job===carried && !oniBreachWall &&
        enemyBullets.length===1 && enemyBullets[0]===bossShot,'R2 unseal/route mismatch');
      if(phase) check(boss.hp===boss.max*(phase===2?.5:.25) && boss.oniSmash.phase===(phase===3?2:1),
        'Quick phase shortcut did not select the requested attack phase');
      const ring=oniDuel.ring;
      boss.attackCd=90;
      boss.oniBasic.cooldown=90;
      const heldSmash=boss.oniSmash;
      if(heldSmash) heldSmash.retryAt=elapsed+90;
      const originalSpeeds=ring.map(e=>e.speed);
      const originalPos=ring.map(e=>({x:e.x,y:e.y}));
      const frames=[], beginOil=oil, begin=elapsed;
      let lastFrame=0;
      let maxSpeedRatio=0;
      for(let i=0;i<180;i++){
        if(measure && i>=84) {
          const frame=await new Promise(requestAnimationFrame);
          if(lastFrame) frames.push(frame-lastFrame);
          lastFrame=frame;
        }
        const before=ring.map(e=>({x:e.x,y:e.y}));
        if(phase && boss.oniSmash) boss.oniSmash.retryAt=elapsed+90;
        tick(dt);
        ring.forEach((e,i)=>{
          const gap=Math.hypot(e.x-before[i].x,e.y-before[i].y);
          maxSpeedRatio=Math.max(maxSpeedRatio,gap/(e.speed*dt));
          check(e.speed===originalSpeeds[i] && gap<=e.speed*dt+.00001,'Spectator exceeded original speed');
          if(gap>.001) check(!blocked(e.x,e.y,16,before[i].x,before[i].y),'Spectator crossed a tile');
        });
      }
      const placed=ring.filter(e=>e.oniSpectator.goal).length;
      const moved=ring.filter((e,i)=>Math.hypot(e.x-originalPos[i].x,e.y-originalPos[i].y)>12).length;
      const sectorCount=new Set(ring.map(e=> {
        let a=Math.atan2(e.y-boss.y-offset,e.x-boss.x);
        if(a<0)a+=Math.PI*2;
        return Math.floor(a/(Math.PI/4));
      })).size;
      check(moved>=count/2 && placed>=count/2 && sectorCount>=5,'Ring did not form around the Boss');
      check(Math.abs(beginOil-oil-(elapsed-begin)*(.43-(b.oilRegen||0)))<.001 && !enemyBullets.length &&
        eRingAlive()===count && P.x===saved,'Spectators, shots or spawns affected play '+
          JSON.stringify({shots:enemyBullets.length,alive:eRingAlive(),deltaX:P.x-saved,drain:beginOil-oil,
            expected:(elapsed-begin)*(.43-(b.oilRegen||0))}));
      const nativeDraw=RENDERER.drawMonster, painted=[];
      RENDERER.drawMonster=function(e,...args){
        if(e.oniSpectator) painted.push({alpha:ctx.globalAlpha,x:e.x,y:e.y});
        return nativeDraw(e,...args);
      };
      try {runFrame(performance.now());captures['ring-'+count]=png();}finally{RENDERER.drawMonster=nativeDraw;}
      check(painted.length>0 && painted.every(e=>e.alpha===1),'R2 spectators were missing or translucent');
      frames.sort((a,b)=>a-b);
      const perf=frames.length ? {frames:frames.length,meanFPS:1000*frames.length/frames.reduce((a,b)=>a+b,0),
        p95:frames[Math.floor(frames.length*.95)]} : null;
      const density={count,placed,moved,sectorCount,visible:painted.length,maxSpeedRatio,perf};
      if(measure && count!==24) return {density,captures,officialSave:localStorage.getItem(DEV_MODE.OFFICIAL_KEY)};
      function eRingAlive(){return enemies.filter(e=>e.oniSpectator && e.hp>0).length;}
      const victim=ring.find(e=>e.type!=='mis'), beforeGems=gems.length, h=victim.hp, beforeScore=score;
      hurt(victim,h*.5,false,false,"blade","katana");
      check(victim.hp>0 && victim.hp<h && victim.hitReactT>0,'Spectator lost normal hit reaction');
      hurt(victim,h);
      const dropped=gems.length-beforeGems;
      check(dropped>0 && eRingAlive()===count-1 && score>beforeScore,'Spectator kill did not award normal drops');
      const xpBefore=xp;
      const gem=gems[beforeGems];
      Object.assign(gem,{x:P.x,y:P.y});
      for(let i=0;i<36 && xp===xpBefore;i++) tick(dt);
      check(xp>xpBefore && eRingAlive()<=count-1,'Spectator gem could not be collected or ring refilled');
      const xpFromDrop=xp-xpBefore;
      if(state==='levelup') applyChoice(choices[0].choiceId,choices[0].revision);
      for(const id of Object.keys(WL)) WL[id]=0;
      const legalSkills=this.auditSkills(boss,ring,true);
      if (carried) {
        const at={x:P.x,y:P.y}, pad=ansPos(carried.to)[carried.ans.indexOf(carried.word)];
        Object.assign(P,pad);
        tick(dt);
        const clock=elapsed;
        const angle=ring.find(e=>e.hp>0);
        const position={x:angle.x,y:angle.y};
        tick(.2);
        check(carried.reading && elapsed===clock && angle.x===position.x && angle.y===position.y,'Reading did not freeze the ring');
        carried.lock=0;
        for(let i=0;i<75 && job;i++) tick(dt);
        check(!job,'Last delivery did not resolve inside the ring');
        Object.assign(P,at);
        syncWorld(true);
      }
      if (heldSmash) heldSmash.retryAt=0;
      // Isolate dodge geometry from the separate real three-hit pillar test.
      boss.oniPillar={...boss.oniPillar,broken:true,hits:3};
      if(!phase) hurt(boss,boss.hp-boss.max*.25,false,false,'','katana',true);
      b.spd=0;
      check(getEffectiveMoveSpeed()===230 && !dashT,'Dodge fixture must use base walking speed');
      const startOil=oil, start=elapsed;
      const results=[], resting=[];
      const ringGoalStart=ring.map(e=>e.oniSpectator.goal);
      const bossStart={x:boss.x,y:boss.y};
      let beat, path, airCount=0;
      const expected=phase===2?3:phase===3?5:8;
      for(let i=0;i<1600 && resting.length<(phase?1:2);i++){
        if(beat && ((beat.phase==='telegraph' && beat.t>=.14) || beat.phase==='air')){
          while(path.length && Math.hypot(P.x-path[0].x,P.y-path[0].y)<.5) path.shift();
          if(path.length) {
            const axis=remaining=>Math.max(-1,Math.min(1,remaining/(230*dt)));
            joy={dx:axis(path[0].x-P.x),dy:axis(path[0].y-P.y)};
          }
        }
        const wasAir=beat?.phase==='air';
        tick(dt);
        joy=null;
        if(wasAir && beat.phase==='active') {
          airCount++;
          check(Math.hypot(boss.x-beat.marks[0].x,boss.y+offset-beat.marks[0].y)<.01,'Air recentered after lock');
        }
        const now=boss.hazard;
        if(now?.smashBeat && now!==beat){
          beat=now;
          path=dodgePath(beat);
          results.push({beat:beat.smashBeat,count:beat.smashCount,warning:beat.duration,path:path.length*8});
          if(beat.smashBeat===beat.smashCount) {
            window.oniDraws=[];
            runFrame(performance.now());
            check(window.oniDraws.some(call=>/c3a-v2-oni.*warning/.test(call.path)),'Leap raster warning missing');
            window.oniDraws=null;
            captures['chain-'+beat.smashCount]=png();
          }
        }
        if(now?.kind==='oniExhausted' && now.t===0){
          resting.push(now.duration);
          if(!captures.fatigue){runFrame(performance.now());captures.fatigue=png();}
        }
      }
      function dodgePath(h){
        const mark=h.marks[0], queue=[{x:P.x,y:P.y,n:0}], seen=new Set([P.x+','+P.y]);
        const limit=Math.floor((h.duration+.42-.14)*230/8);
        for(let i=0;i<queue.length;i++){
          const q=queue[i];
          if(Math.hypot(q.x-mark.x,q.y-mark.y)>mark.r+16){
            const steps=[];for(let item=q;item.from;item=item.from) steps.unshift(item);
            return steps;
          }
          if(q.n>=limit) continue;
          for(const [dx,dy] of seed%2 ? [[-1,0],[1,0],[0,-1],[0,1]] : [[1,0],[-1,0],[0,1],[0,-1]]){
            const x=q.x+dx*8,y=q.y+dy*8,key=x+','+y;
            if(seen.has(key)||blocked(x,y,18,q.x,q.y)) continue;
            seen.add(key);queue.push({x,y,n:q.n+1,from:q});
          }
        }
        throw Error('No independent walking path in rendered warning');
      }
      const damage=startOil-oil-(elapsed-start)*(.43-(b.oilRegen||0));
      check(results.length===expected && airCount===expected && resting.every(t=>t===2.5) &&
        Math.abs(damage)<.001 && !oniBreachWall,
        'R2 dodge or chain count failed '+JSON.stringify({phase,results,airCount,resting,damage,state,oil}));
      const goalChanges=ring.filter((e,i)=>e.hp>0 && e.oniSpectator.goal && ringGoalStart[i] &&
        Math.hypot(e.oniSpectator.goal.x-ringGoalStart[i].x,e.oniSpectator.goal.y-ringGoalStart[i].y)>32).length;
      check(!measure || goalChanges>=count/3,'Live audience did not recenter when the Boss moved');
      const follow={changedGoals:goalChanges,bossDisplacement:Math.hypot(boss.x-bossStart.x,boss.y-bossStart.y)};
      const position={x:P.x,y:P.y};
      // The third pillar impact uses the live landing path and must interrupt immediately.
      delete boss.hazard;
      boss.oniPillar={x:position.x,y:position.y,hits:2,broken:false};
      boss.oniSmash={unlocked:3,phase:2,chain:null,ordinary:0,retryAt:0};
      P.inv=4;
      let brokenAt=null;
      for(let i=0;i<170;i++){
        tick(dt);
        if(boss.hazard?.kind==='oniDown'){brokenAt=boss.hazard;break;}
      }
      check(brokenAt?.duration===7 && boss.oniPillar.hits===3 && boss.oniSmash.chain===null &&
        combat.vulnerability(boss)===2 && combat.regenerationRate(boss)===0,
        'A real chain landing did not interrupt into the pillar punish');
      return {density,legalSkills,death:{dropped,xp:xpFromDrop},results,resting,damage:+damage.toFixed(3),captures,
        follow,livePillarInterruption:true,
        officialSave:localStorage.getItem(DEV_MODE.OFFICIAL_KEY)};
    },
    exerciseFinale(captures) {
      const offset=44/tiltK(), dt=1/60;
      let site;
      for (const dy of [0,240,-240,480,-480,720,-720,960,-960]) {
        for (const dx of [0,240,-240,480,-480,720,-720]) {
          const x=P.x+dx,y=P.y+dy;
          if ([-250,0,240,480,710].every(v=>!blocked(x+180,y+v,32,x-180,y+v)) &&
              [-160,0,120,160].every(v=>!blocked(x+v,y+710,28,x+v,y-250))) {site={x,y};break;}
        }
        if(site) break;
      }
      // The world remains real. Prefer an open area, then find an exit using the live tiles.
      function exitFrom(h) {
        const lane=h.dash ?? h.lanes[0], mark=h.marks[0];
        const safe=(q)=>{
          if(mark) return Math.hypot(q.x-mark.x,q.y-mark.y)>mark.r+16;
          const dx=lane.endX-lane.x,dy=lane.endY-lane.y;
          const u=Math.max(0,Math.min(1,((q.x-lane.x)*dx+(q.y-lane.y)*dy)/(dx*dx+dy*dy)));
          return Math.hypot(q.x-lane.x-dx*u,q.y-lane.y-dy*u)>lane.r+12;
        };
        const path=[{x:P.x,y:P.y,steps:0}], seen=new Set([`${P.x},${P.y}`]);
        const limit=Math.floor((h.duration+(mark?.r===148?.42:0)-.14)*getEffectiveMoveSpeed()/8);
        for(let i=0;i<path.length;i++){
          const q=path[i];
          if(safe(q)){
            const points=[];
            for(let next=q;next.from;next=next.from) points.unshift(next);
            return points;
          }
          if(q.steps>=limit) continue;
          for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
            const x=q.x+8*dx,y=q.y+8*dy,key=`${x},${y}`;
            if(seen.has(key)||blocked(x,y,18,q.x,q.y)) continue;
            seen.add(key);path.push({x,y,steps:q.steps+1,from:q});
          }
        }
        throw Error('Live warning lacks a no-shoes exit');
      }
      if (!site) site={x:P.x,y:P.y};
      Object.assign(P,{...site,inv:0,knockQueue:[]});
      Object.assign(boss,{x:site.x-125,y:site.y-offset,speed:0,attackCd:90,freezeT:0,slowT:0});
      boss.oniBasic.cooldown=90;
      b.spd=0;
      syncWorld(true);
      const startOil=oil, startAt=elapsed;
      hurt(boss,boss.hp-boss.max*.25,false,false,'','katana',true);
      check(boss.oniFinalePending && !boss.oniFinale,'25% was not queued by damage');
      const beats=[];
      let cast, exit, fatigue;
      for(let i=0;i<730 && !fatigue;i++){
        if(cast?.phase==='telegraph' && cast.t>=.14 || cast?.phase==='air'){
          while(exit.length && Math.hypot(P.x-exit[0].x,P.y-exit[0].y)<.5) exit.shift();
          if(exit.length) {
            const axis = remaining=>Math.max(-1,Math.min(1,remaining/(230*dt)));
            joy={dx:axis(exit[0].x-P.x),dy:axis(exit[0].y-P.y)};
          }
        }
        tick(dt);
        joy=null;
        const h=boss.hazard;
        if(h?.kind==='oniExhausted'){
          fatigue=h;
          runFrame(performance.now());captures['finale-exhausted']=png();
        }
        if(!h?.finaleBeat || h===cast) continue;
        cast=h;
        exit=exitFrom(h);
        const snapshot={beat:h.finaleBeat,title:h.title,warning:h.duration,stepDistance:exit.length*8,locked:{...h.target}};
        beats.push(snapshot);
        window.oniDraws=[];
        runFrame(performance.now());
        snapshot.raster=window.oniDraws.some(c=>/night-town-boss__charge|c3a-v2-oni.*warning/.test(c.path));
        window.oniDraws=null;
        check(snapshot.raster,'Finale warning raster did not draw for '+h.title);
        captures['finale-beat-'+h.finaleBeat]=png();
        if(h.finaleBeat===1){
          const before=h.t;
          togglePause();tick(1);togglePause();
          check(h.t===before,'Pause consumed the finale warning');
        }
      }
      check(fatigue?.duration===2.5 && NIGHT_TOWN_ONI_COMBAT.vulnerability(boss)===1,
        'Fatigue window or multiplier wrong: '+JSON.stringify({beats,state,hazard:boss.hazard?.kind,
          finale:boss.oniFinale,pending:boss.oniFinalePending,dying:boss.dying,hp:boss.hp,oil}));
      check(boss.oniPillar.broken && boss.oniPillar.hits===3,'Finale restored the pillar');
      check(beats.map(w=>w.beat).join() === '1,2,3','Open lane skipped a finale beat');
      const damage=startOil-oil-(elapsed-startAt)*(.43-(b.oilRegen||0));
      check(beats.every(w=>w.stepDistance>0) && Math.abs(damage)<.001,'Walking path took a hit: '+damage);
      const nativeHP=boss.hp;
      hurt(boss,5,false,false,'','katana',true);
      check(boss.hp===nativeHP-5,'Fatigue changed actual player damage');
      return {beats,reprieve:fatigue.duration,walkSpeed:getEffectiveMoveSpeed(),dash:false,damage:0,damageMultiplier:1};
    },
    async compareFight(seed, measureFrames) {
      const dt=1/60, offset=44/tiltK(), casts={}, particles=()=>FX.stats().particles;
      const hitsTaken=[];
      const startAt=elapsed;
      const variant=oniR2?.smash?'C':oniFinaleEnabled?'B':'A';
      let breakAt=null, half=false, third=false, finaleRecord=null, exhausted=false, breakOutput=0, lastImpact=null, peak=0, prior;
      let lastPillarHits=0;
      const pillarTimes=[];
      answerBoss(bossQ.ans.indexOf(bossQ.word));
      boss.speed=nativeSpeed;
      b.spd=0;
      b.dmg=1;
      Object.assign(WL,{katana:4,thunder:3,needle:3,barrier:3});
      const originalDamage=hurt, originalPlayerDamage=hurtPlayer;
      hurt=function(e,...args) {
        const windowWasOpen=e===boss && e.hazard?.kind==='oniDown';
        const oldHp=e.hp;
        originalDamage(e,...args);
        if(windowWasOpen) breakOutput+=Math.min(oldHp,oldHp-e.hp);
      };
      hurtPlayer=function(...args) {
        const before=oil;
        const source=boss.hazard;
        const result=originalPlayerDamage(...args);
        if(oil<before){
          if(prior?.hazard===source) prior.contacted=true;
          lastImpact={time:elapsed-startAt,source:args[1],move:prior?.label ?? label(source),damage:before-oil};
          hitsTaken.push(lastImpact);
        }
        return result;
      };
      function label(h) {
        if(!h) return null;
        const type=h.moves?.[h.index]?.type;
        return h.smashBeat ? 'C '+h.smashBeat+'/'+h.smashCount : h.finaleBeat ? 'B'+h.finaleBeat+' '+type : type || h.title || h.kind;
      }
      function nearest(lane) {
        const dx=lane.endX-lane.x,dy=lane.endY-lane.y;
        const u=Math.max(0,Math.min(1,((P.x-lane.x)*dx+(P.y-lane.y)*dy)/(dx*dx+dy*dy)));
        return {x:lane.x+u*dx,y:lane.y+u*dy};
      }
      function steer() {
        const foot={x:boss.x,y:boss.y+offset};
        const h=boss.hazard, type=h?.moves?.[h.index]?.type;
        const gap=Math.hypot(P.x-foot.x,P.y-foot.y);
        const toBoss=Math.atan2(foot.y-P.y,foot.x-P.x);
        const pillar=boss.oniPillar;
        let target;
        const danger=h?.phase==='telegraph'||h?.phase==='active'||h?.phase==='air';
        const mark=danger && (h.marks?.[0] || h.shapes?.[0] || (h.dangerous?h:null));
        const lane=danger && (h.dash || (type==='oni-final-slash' && h.lanes[0]));
        if(lane || mark || danger && h.kind==='oniBasic'){
          const origin=lane ? nearest(lane) : mark || h;
          const dist=Math.hypot(P.x-origin.x,P.y-origin.y);
          const angle=dist>4 ? Math.atan2(P.y-origin.y,P.x-origin.x) :
            lane ? lane.angle+(seed%2?1:-1)*Math.PI/2 : toBoss+Math.PI;
          const wanted=lane?.r ?? mark?.r ?? h.move?.reach ?? 115;
          if(dist>=wanted+26 && type!=='oni-spin') return;
          target={x:P.x+Math.cos(angle)*165,y:P.y+Math.sin(angle)*165};
        } else if(pillar && !pillar.broken && !h){
          const aim=Math.atan2(pillar.y-foot.y,pillar.x-foot.x);
          target={x:pillar.x+Math.cos(aim)*104,y:pillar.y+Math.sin(aim)*104};
        } else {
          if(gap>138) target=foot;
          else if(gap<96 && h?.phase!=='recovery')
            target={x:P.x-Math.cos(toBoss)*105,y:P.y-Math.sin(toBoss)*105};
        }
        if(!target || Math.hypot(target.x-P.x,target.y-P.y)<12) return;
        const dir=Math.atan2(target.y-P.y,target.x-P.x);
        for(const delta of [0,.55,-.55,1.10,-1.10,1.65,-1.65]){
          const dx=Math.cos(dir+delta),dy=Math.sin(dir+delta);
          if(blocked(P.x+dx*18,P.y+dy*18,18,P.x,P.y)) continue;
          if(NIGHT_TOWN_ONI_COMBAT.blocksPlayer(boss,P,P.x+dx*12,P.y+dy*12,offset)) continue;
          joy={dx,dy};
          return;
        }
      }
      function finishCast() {
        if(!prior) return;
        const stat=casts[prior.label] ??= {casts:0,hits:0};
        stat.casts++;
        if(prior.contacted) stat.hits++;
      }
      const frames=[], started=performance.now();
      let frameBefore=0;
      try{
        for(let i=0;i<7200 && state==='play' && boss.hp>0;i++){
          if(measureFrames && frames.length<149 && boss.hp<=boss.max*.25) {
            const frameNow=await new Promise(requestAnimationFrame);
            if(frameBefore)frames.push(frameNow-frameBefore);
            frameBefore=frameNow;
          }
          if(boss.hazard!==prior?.hazard){
            finishCast();
            prior=boss.hazard ? {hazard:boss.hazard,label:label(boss.hazard),contacted:false} : null;
          }
          joy=null;
          steer();
          tick(dt);
          peak=Math.max(peak,particles());
          if(boss.oniPillar?.hits>lastPillarHits){
            lastPillarHits=boss.oniPillar.hits;
            pillarTimes.push(elapsed-startAt);
          }
          if(boss.oniPillar?.broken && breakAt===null) breakAt=elapsed-startAt;
          half ||= !!boss.oniBreachDone || boss.oniSmash?.phase>=2;
          third ||= !!boss.oniFinale || boss.oniSmash?.phase===3;
          finaleRecord ??= boss.oniFinale;
          exhausted ||= boss.hazard?.kind==='oniExhausted';
          if(state==='levelup' && choices.length) applyChoice(choices[0].choiceId,choices[0].revision);
        }
        finishCast();
      }finally{
        joy=null;hurt=originalDamage;hurtPlayer=originalPlayerDamage;
      }
      frames.sort((a,b)=>a-b);
      return {seed,variant,victory:boss.hp<=0,outcome:boss.hp<=0?'won':state==='lampout'?'died':'timeout',
        elapsed:elapsed-startAt,wallMs:performance.now()-started,remainingHP:Math.max(0,boss.hp),remainingOil:oil,
        pillarHits:lastPillarHits,pillarTimes,breakAt,half,third,exhausted,breakOutput,casts,hitsTaken,
        skipped:finaleRecord?.skipped ?? [],
        death:state==='lampout' ? (oil===0 && lastImpact && elapsed-startAt-lastImpact.time<dt*2 ? lastImpact : 'oil-depleted') : null,
        walkSpeed:getEffectiveMoveSpeed(),dash:false,particlePeak:peak,
        perf:frames.length?{frames:frames.length,meanFPS:1000*frames.length/frames.reduce((a,b)=>a+b),
          p50:frames[Math.floor(frames.length*.5)],p95:frames[Math.floor(frames.length*.95)]}:null,
        officialSave:localStorage.getItem(DEV_MODE.OFFICIAL_KEY)};
    },
    exercisePillar(inDuel=false) {
      if (!inDuel) answerBoss(bossQ.ans.indexOf(bossQ.word));
      const offset=44/tiltK(), dt=1/60, combat=window.NIGHT_TOWN_ONI_COMBAT;
      const captures={};
      let lane;
      for(const dy of [0,72,-72,144,-144,216,-216,320,-320,440,-440]) {
        for(const dx of [0,100,-100,200,-200,300,-300,450,-450]) {
          const x=P.x+dx,y=P.y+dy;
          const candidate=combat.placePillar({x,y:y-offset},{x:x+96,y},
            {bossVisualFootOffsetY:offset,escapeBlocked:blocked});
          if(candidate?.x!==x+160 || candidate.y!==y) continue;
          const side=[1,-1].find(s=>!blocked(x+228,y+s*228,18,x+228,y));
          if(!side || blocked(x+330,y-offset,45,x,y-offset) ||
              blocked(x+330,y+side*100-offset,45,x,y+side*100-offset)) continue;
          lane={x,y,side};
          break;
        }
        if(lane)break;
      }
      check(lane,'No test street with a legal bait lane and sidestep');
      const {x,y,side}=lane;
      const arrange=(shift=0)=>{
        Object.assign(boss,{x,y:y+shift-offset,speed:nativeSpeed,attackCd:0,oniCast:2,freezeT:0,slowT:0});
        Object.assign(P,{x:x+228,y:y+shift,inv:0,knockQueue:[]});
        b.spd=0;
        b.shield=0;
        syncWorld();
      };
      arrange();
      P.x=x+96;
      Object.assign(boss,{attackCd:5,oniBasic:{holding:false,next:0,cooldown:.2}});
      if (inDuel) Object.assign(boss.oniPillar,{x:x+160,y});
      tick(dt);
      const pillar=boss.oniPillar;
      check(pillar?.x===x+160 && pillar.y===y && !pillar.broken,'Play did not place an intact pillar');
      const paint=(label,broken)=>{
        window.oniDraws=[];
        drawWorld();
        const calls=window.oniDraws;
        window.oniDraws=null;
        check(calls.some(c=>c.path.endsWith('__seal-pillar.webp') && c.a[0]===(broken?144:0) &&
          Math.abs(c.a[4]+c.a[6]/2-pillar.x)<.001 && Math.abs(c.a[5]+c.a[7]-pillar.y-5)<.001),
          'Pillar raster state or anchoring did not draw');
        captures[label]=png();
      };
      paint('pillar-intact',false);
      arrange(side*100);
      tick(dt);
      const missed=boss.hazard;
      check(missed?.moves?.[0].type==='body-rush','Miss case did not cast the actual rush');
      for(let i=0;boss.hazard && i<210;i++) tick(dt);
      check(!boss.hazard && !pillar.broken && pillar.hits===0,'Off-axis rush: '+JSON.stringify({
        state,oil,bossHp:boss.hp,hazard:boss.hazard?.kind,phase:boss.hazard?.phase,hits:pillar.hits,side,
        boss:[boss.x,boss.y],player:[P.x,P.y],pillar:[pillar.x,pillar.y]
      }));
      boss.hp=boss.max*.90;
      const healStart=boss.regenRestored||0;
      const hpBeforeRegen=boss.hp;
      const otherAttacks=[];
      for(const [cast,type,expected] of [[0,'oni-leap',1],[1,'oni-spin',2]]) {
        arrange();
        boss.oniCast=cast;
        tick(dt);
        const attack=boss.hazard;
        check(attack?.moves?.[0].type===type,'Expected actual '+type+' cast');
        if(type==='oni-leap') {
          const dodge=side>0?'d':'u';
          keys.add(dodge);
          for(let i=0;attack.phase==='telegraph' && i<85;i++)tick(dt);
          for(let i=0;attack.phase==='air' && i<85;i++)tick(dt);
          keys.delete(dodge);
        } else {
          for(let i=0;pillar.hits<expected && boss.hazard && i<160;i++)tick(dt);
        }
        check(pillar.hits===expected && !pillar.broken && boss.hazard?.kind==='c3aSignature',type+' did not damage pillar once');
        paint(type+'-pillar-damaged',false);
        for(let i=0;i<210 && boss.hazard;i++)tick(dt);
        check(pillar.hits===expected && !pillar.broken && !boss.hazard,'Same attack repeated pillar damage');
        otherAttacks.push({type,hits:pillar.hits});
      }
      const healed=(boss.regenRestored||0)-healStart;
      check(healed>0 && boss.hp>hpBeforeRegen,'Intact pillar did not restore actual HP');

      arrange();
      tick(dt);
      const rush=boss.hazard;
      check(rush?.moves?.[0].type==='body-rush' && rush.dash.r===192 && Math.abs(rush.angle)<.001,
        'Aligned rush lost the approved lock');
      paint('pillar-rush-warning',false);
      const key=side>0?'d':'u', oilBefore=oil, began=elapsed;
      keys.add(key);
      for(let i=0;rush.phase==='telegraph' && i<85;i++)tick(dt);
      keys.delete(key);
      const sideStep=Math.abs(P.y-y);
      check(rush.phase==='active' && sideStep>192,'Base-speed sidestep did not clear the rush');
      for(let i=0;!pillar.broken && boss.hazard && i<40;i++)tick(dt);
      check(pillar.broken && boss.hazard?.kind==='oniDown','Aligned body did not hit pillar');
      check(Math.abs(boss.x-(pillar.x-90))<.001 && Math.abs(boss.y+offset-y)<.001,'Rush did not stop at pillars contact');
      const damage=oilBefore-oil-(elapsed-began)*(.43-(b.oilRegen||0));
      check(Math.abs(damage)<.001,'Escaped rush damaged the player');
      const down=boss.hazard, hp=boss.hp, healedAtBreak=boss.regenRestored;
      check(pillar.hits===3 && down.duration===7,'Third hit did not trigger seven-second break');
      for(let i=0;i<15;i++) tick(dt);
      check(pilot().frame(boss,elapsed)?.state==='down','Downed actor pose missing');
      paint('pillar-broken',true);
      hurt(boss,5,false,false,'','katana',true);
      // M6 formal tuning: the break window multiplies damage by 1.3, not x2.
      check(boss.hp===hp-6.5,'Broken boss did not receive the break multiplier '+
        JSON.stringify({hp,bossHp:boss.hp}));
      const bossDamage=hp-boss.hp;
      const beforePause=down.t;
      state='pause';
      tick(.2);
      state='play';
      check(down.t===beforePause,'Knockdown counted through pause');
      if (inDuel) {
        hurt(boss,(boss.hp-boss.max*.5+2)/2,false,false,'','katana',true);
        check(boss.oniBreachPending && !boss.oniBreachDone,'Vulnerable hit did not schedule half-phase');
      }
      for(let i=0;i<450 && boss.hazard===down;i++) tick(dt);
      check(!boss.hazard && boss.x===pillar.x-90 && boss.oniPillar===pillar && pillar.broken,
        'Knockdown never ended or the broken pillar reset');
      check(boss.regenRestored===healedAtBreak,'Regeneration continued after break');
      let breachCompleted=false;
      if (inDuel) {
        tick(dt);
        const breach=boss.hazard;
        check(breach?.kind==='oniBreach' && breach.wall===oniBreachWall && oniBreachWall,
          'Half-phase failed to start after the full break window');
        P.inv=3;
        for(let i=0;i<160 && boss.hazard===breach;i++)tick(dt);
        check(!boss.hazard && oniBreachWall.collapsedAt!==undefined && !solids.includes(oniBreachWall) &&
          boss.oniPillar===pillar && pillar.broken,'Half-phase did not open the wall or restored the pillar');
        const after=boss.hp;
        hurt(boss,8,false,false,'','katana',true);
        check(boss.hp===after-8,'Armor or double damage persisted after recovery');
        breachCompleted=true;
      } else {
        for(let i=0;i<45;i++)tick(dt);
      }
      check(boss.regenRestored===healedAtBreak,'Regeneration resumed after break window');
      return {captures, sideStep, damage:+damage.toFixed(3), retortWindow:down.duration,breachCompleted,
        bossDamage, missed:true, otherAttacks, healed, healStopped:true, hits:pillar.hits, officialSave:localStorage.getItem(DEV_MODE.OFFICIAL_KEY)};    },
    exerciseGait() {
      const captures={}, rows=Array.from({length:5},()=>new Set()), facings=[];
      const stepTime=1/60, speed=210;
      const frame=()=>pilot().frame(boss,elapsed);
      const observe=()=>{
        const f=frame();
        if (!f?.state.startsWith('run')) return f;
        window.oniDraws=[];
        drawWorld();
        const expected=[f.col*256,f.row*256,256,256,-128,44-232,256,256].join();
        const body=window.oniDraws.find(c=>c.path.endsWith('__gait.webp') && c.a.join()===expected);
        window.oniDraws=null;
        check(body,'Gait sprite source or shared foot anchor is incorrect');
        check(Math.sign(body.facing)===(Math.cos(f.angle)<0?-1:1),'Gait is not facing the moving direction');
        rows[f.row].add(f.col);
        const label=f.state==='run_start' && f.col===3 ? f.state :
          f.state==='run' && f.row===1 && f.col===3 ? 'run-first-step' :
          f.state==='run' && f.row===3 && f.col===0 ? 'run-other-step' :
          f.state==='run_brake' && f.row===4 && f.col>=4 ? f.state : null;
        if (label && !captures[label]) captures[label]=png();
        if (Math.sign(body.facing)<0 && f.state==='run' && !captures['run-left']) captures['run-left']=png();
        return f;
      };
      for(let i=0;i<40 && frame()?.state==='phase_change';i++) tick();
      check(boss.speed===nativeSpeed && nativeSpeed===46,'Chase must leave the original Boss speed field intact');
      Object.assign(boss,{attackCd:30,slowT:0,freezeT:0});
      P.inv=30;
      const findLane=()=>{
        for (const dy of [0,72,-72,144,-144,220,-220,320,-320,460,-460]) {
          for (const dx of [0,144,-144,290,-290,450,-450]) {
            const x=P.x+dx,y=P.y+dy;
            if (!blocked(x+185,y,24,x-185,y)) return {x,y};
          }
        }
        throw Error('No straight street for controlled gait');
      };
      const lane=findLane();
      const results=[];
      for (const sign of [1,-1]) {
        Object.assign(P,{x:lane.x+sign*185,y:lane.y});
        syncWorld();
        Object.assign(boss,{x:lane.x-sign*185,y:lane.y});
        const start=boss.x;
        let steps=0, wraps=0, lastRun=-1;
        while (Math.abs(boss.x-start)<(sign===1?214:277)) {
          check(steps++<200,'Native pursuit blocked unexpectedly');
          const before=boss.x;
          tick(stepTime);
          const f=observe();
          check(Math.abs((boss.x-before)*sign-speed*stepTime)<1e-6 && boss.y===lane.y,
            'Ordinary pursuit did not move at 210');
          check(f?.state.startsWith('run'),'Moving boss did not enter gait');
          if (f.state==='run') {
            const pos=(f.row-1)*8+f.col;
            if(lastRun===23 && pos===0) wraps++;
            check(lastRun<0 || pos===lastRun || pos===(lastRun+1)%24,'Source poses skipped or reversed');
            lastRun=pos;
          }
        }
        check(wraps===1,'Full 24-frame ordered loop did not wrap exactly once');
        facings.push(sign);
        const stop=boss.x, edge=stop+sign*16.2;
        const wall={x0:Math.min(edge,edge+sign*3),x1:Math.max(edge,edge+sign*3),y0:lane.y-85,y1:lane.y+85};
        solids.push(wall);
        const brake=[];
        const previous=frame();
        try {
          check(!blocked(stop+sign*42,lane.y,16),'Thin wall fixture needs a clear far endpoint');
          for(let i=0;i<21;i++){
            tick(i===0?.20:stepTime);
            const f=observe();
            check(boss.x===stop && boss.y===lane.y,'Actual wall collision failed to stop pursuit');
            if (i===0) check(f?.row===previous.row && f.col===previous.col,
              'First blocked tick must hold the prior pose');
            brake.push(f?.state);
          }
          check(brake[0]==='run_brake' && brake.at(-1)==='idle' && !brake.includes('run'),
            'Blocked boss kept running or missed brake recovery');
        } finally {solids.splice(solids.indexOf(wall),1);}
        results.push({sign,distance:Math.abs(stop-start),steps,wraps,wallDisplacement:boss.x-stop,wallProbeSeconds:.20});
      }
      const escape=[];
      const originalRank=b.spd;
      try {
        for (const rank of [0,1]) {
          b.spd=rank;
          Object.assign(P,{x:lane.x-95,y:lane.y});
          Object.assign(boss,{x:lane.x-175,y:lane.y,attackCd:30});
          const before=dist(boss,P), bossX=boss.x, playerX=P.x;
          keys.add('r');
          for(let i=0;i<60;i++) tick(stepTime);
          keys.delete('r');
          const player=P.x-playerX, pursuit=boss.x-bossX, gap=dist(boss,P)-before;
          const playerSpeed=rank===0?230:265;
          check(!boss.hazard && Math.abs(player-playerSpeed)<1e-6 && Math.abs(pursuit-210)<1e-6 &&
            Math.abs(gap-(playerSpeed-210))<1e-6,'Actual one-second retreat did not match shoe advantage');
          escape.push({shoeRank:rank,playerSpeed:player,bossSpeed:pursuit,gapIncrease:gap});
        }
      } finally {
        b.spd=originalRank;
        keys.delete('r');
      }
      const beforeFreeze=boss.x;
      boss.freezeT=.10;
      tick();
      check(boss.x===beforeFreeze && frame()?.state==='idle','Freeze should hold position and clear gait');
      boss.freezeT=0;
      tick();
      check(frame()?.state==='run_start','Ordinary pursuit did not restart after a wall');
      const pauseStart={x:boss.x,time:elapsed,col:frame().col};
      state='pause';
      try {
        for(let i=0;i<12;i++) tick();
        check(boss.x===pauseStart.x && elapsed===pauseStart.time && frame()?.col===pauseStart.col,
          'Pause must hold both the boss and its current cell');
      } finally {state='play';}
      const pursuitTarget={x:P.x,y:P.y};
      Object.assign(P,{x:boss.x,y:boss.y+44/tiltK()});
      boss.shield=true;
      boss.quizClosed=false;
      boss.barrierTimer=10;
      const frozen=elapsed;
      tick();
      check(elapsed===frozen && !frame(),'Real reading gate did not suspend gait');
      boss.shield=false;
      Object.assign(P,pursuitTarget);
      tick();
      check(frame()?.state==='run_start','Gait did not resume after the reading hold');
      Object.assign(P,{x:boss.x,y:boss.y+44/tiltK()});
      boss.attackCd=0;
      tick();
      check(boss.hazard && !frame()?.state.startsWith('run'),'Cast did not take priority over gait');
      window.oniDraws=[];
      drawWorld();
      const attackDraws=window.oniDraws;
      window.oniDraws=null;
      check(attackDraws.some(c=>c.path.endsWith('__motion.webp')) &&
        !attackDraws.some(c=>c.path.endsWith('__gait.webp')),'Attack must render its original atlas on handoff');
      captures['gait-to-attack']=png();
      return {captures,speed,originalBossSpeedField:nativeSpeed,rows:rows.map(row=>[...row].sort()),facings,results,
        escape,pause:true,reading:true,attackPriority:true};
    },
    async exercisePursuit() {
      const captures={}, air=new Set(), spin=new Set(), stages=[], rushWarningDraws=[];
      const cues=[], hitStops=[];
      const knockback={}, attackMotion={};
      const cue=AUDIO.playOptionalCue, stop=RENDERER.triggerHitStop;
      AUDIO.playOptionalCue=(...args)=>{cues.push(args[0]);return cue.apply(AUDIO,args);};
      RENDERER.triggerHitStop=(n)=>{hitStops.push(n);return stop(n);};
      const sample=()=>{
        window.oniDraws=[];
        drawWorld();
        const calls=window.oniDraws;
        window.oniDraws=null;
        return calls;
      };
      const finish=()=>{
        for(let i=0;boss.hazard && i<200;i++) {
          const x=boss.x,y=boss.y;
          tick();
          if(!boss.hazard) check(boss.x===x && boss.y===y,'Normal pursuit leaked into the last recovery tick');
        }
        check(!boss.hazard,'Attack did not finish');
      };
      function alignEncounter(distance, tail, lateral=0) {
        const offset = 44/tiltK();
        const anchor = {x:P.x,y:P.y};
        for (const dy of [0,-72,72,-144,144,-220,220,-320,320,-460,460]) {
          for (const dx of [0,-144,144,-290,290,-450,450]) {
            for (const sign of [1,-1]) {
              const x=anchor.x+dx, y=anchor.y+dy, target=x+sign*distance;
              if (blocked(target+sign*(lateral ? 80 : 35),y-offset,45,x,y-offset) ||
                  blocked(target+sign*tail,y+lateral,18,target,y+lateral) ||
                  blocked(target,y+lateral,18,target,y) ||
                  lateral && blocked(target,y+208,18,target,y) && blocked(target,y-208,18,target,y)) continue;
              Object.assign(boss,{x,y:y-offset});
              Object.assign(P,{x:target,y,inv:0});
              return {x,y,sign,target};
            }
          }
        }
        throw Error('No open ground for controlled knockback');
      }
      function trackKnock(kind) {
        const k=P.knockQueue?.[0];
        const current=knockback[kind];
        if (k && !current) {
          const direction={dx:k.dx,dy:k.dy};
          knockback[kind]={start:[P.x,P.y],direction,requested:k.remaining,ticks:0};
        } else if (current && current.distance===undefined) {
          current.ticks++;
          if (!k) {
            const dx=P.x-current.start[0],dy=P.y-current.start[1];
            current.distance=Math.hypot(dx,dy);
            current.forward=dx*current.direction.dx+dy*current.direction.dy;
          }
        }
      }
      try {
        answerBoss(bossQ.ans.indexOf(bossQ.word));
        check(!boss.shield,'Correct answer did not release seal');
        boss.speed=nativeSpeed;
        b.shield=0;
        boss.attackCd=0;
        tick();
        const leap=boss.hazard, target={x:leap.marks[0].x,y:leap.marks[0].y}, x0=boss.x;
        check(leap.moves[0].type==='oni-leap','Expected leap before spin');
        check(leap.marks[0].r===148,'Leap radius must be 148');
        attackMotion.leap={windup:leap.duration};
        for(let i=0;leap.phase==='telegraph' && i<35;i++) {
          tick();
          if(leap.phase==='telegraph' && leap.t>.38 && !captures['leap-windup']) {
            check(sample().some(c=>c.path==='#arc' && c.a[2]===148),'Visible leap ring must match mark');
            captures['leap-windup']=png();
          }
        }
        // Hold at the actual clipped landing marker for the positive hit
        // case. The focused tests displace the player to verify a miss.
        P.x=target.x;P.y=target.y;P.inv=0;
        const oldOil=oil;
        attackMotion.leap.air=leap.duration;
        check(leap.duration===.42,'Leap airtime changed');
        for(let i=0;leap.phase==='air' && i<25;i++) {
          const f=pilot().frame(boss,elapsed), calls=sample();
          const draw=calls.find(c=>c.path.endsWith('__pursuit.webp') && c.a[1]===512);
          check(draw && draw.a[0]===f.col*256 && draw.a[5]===44-232-f.lift,'Air sprite or foot projection');
          air.add(f.col);
          if(f.lift>99 && !captures['leap-air']) captures['leap-air']=png();
          check(leap.marks[0].x===target.x && leap.marks[0].y===target.y,'Air lost fixed lock');
          tick();
        }
        check(leap.phase==='active' && leap.t===0 && Math.abs(boss.x-x0)>35,'Boss must travel then land');
        check(pilot().frame(boss,elapsed).col===0 && Math.abs(boss.x-target.x)<.001 &&
          Math.abs(boss.y+leap.offset-target.y)<.001,'Impact pose or landing anchor');
        check(leap.hit && oldOil-oil>=charmGuardOilLoss(20)-.01 && hitStops.includes(.042),
          'Native hit and hit-stop at touchdown '+JSON.stringify({hit:leap.hit,oilLoss:oldOil-oil,hitStops}));
        const landing=sample();
        const strike=landing.findIndex(c=>c.path.endsWith('__motion.webp') && c.a[1]===512);
        // M6 renamed the raster night-town-boss__slam-earth-impact.webp.
        const rocks=landing.findIndex(c=>c.path.endsWith('slam-earth-impact.webp'));
        check(strike>=0 && rocks>strike && Math.abs(landing[rocks].d/landing[rocks].facing)>.96,
          'Painted landing impact must stand upright in the foreground '+JSON.stringify({
            strike,rocks,ratio:rocks>=0?+Math.abs(landing[rocks].d/landing[rocks].facing).toFixed(3):null,
            paths:landing.map(c=>c.path.replace(/^.*\//,'')).slice(0,24)}));
        captures['leap-landing']=png();
        finish();
        stages.push('oni-leap');

        // Put the player down a clear street so the whole forced move is measurable.
        const spinLane=alignEncounter(151,224);
        boss.attackCd=0;
        tick();
        const chase=boss.hazard, start=[boss.x,boss.y];
        check(chase.moves[0].type==='oni-spin','Expected spin');
        check(chase.shapes[0].r===132,'Spin outer radius must be 132');
        attackMotion.spin={windup:chase.duration,peak:0};
        for(let i=0;chase.phase==='telegraph' && i<25;i++) {
          tick();
          if(chase.t>.25 && !captures['spin-windup']) {
            check(sample().some(c=>c.path==='#arc' && c.a[2]===132),'Visible spin rim must match the sweep');
            captures['spin-windup']=png();
          }
        }
        for(let i=0;chase.phase==='active' && i<90;i++) {
          const f=pilot().frame(boss,elapsed), calls=sample();
          check(calls.some(c=>c.path.endsWith('__pursuit.webp') && c.a[0]===f.col*256 && c.a[1]===f.row*256),'Spin sprite missing');
          const body=calls.findIndex(c=>c.path.endsWith('__pursuit.webp') && c.a[4]===-128 && c.a[5]===44-232);
          const passes=calls.flatMap((c,i)=>c.path.endsWith('katana__ward-slash__lv05__f03.webp') &&
            c.a[2]>260 && c.y<calls[body]?.y-38 ? [i] : []);
          check(body>=0 && passes.some(i=>i<body) && passes.some(i=>i>body),
            'Wide raised brush sweep must cross both sides of the body draw');
          spin.add(f.row*4+f.col);
          if(chase.t>.42 && !captures['spin-chase']) captures['spin-chase']=png();
          const prevX=boss.x,prevY=boss.y;
          tick();
          attackMotion.spin.peak=Math.max(attackMotion.spin.peak,Math.hypot(boss.x-prevX,boss.y-prevY)/.025);
          trackKnock('spin');
        }
        check(chase.phase==='recovery' && chase.duration===.90 &&
          Math.hypot(boss.x-start[0],boss.y-start[1])>24 && Math.abs(attackMotion.spin.peak-254)<1e-6,
          'Spin speed, displacement or recovery changed');
        attackMotion.spin.recovery=chase.duration;
        for(let i=0;i<17;i++) tick();
        const brake=[boss.x,boss.y];
        sample();captures['spin-brake']=png();
        for(let i=0;i<12;i++) tick();
        check(brake[0]===boss.x && brake[1]===boss.y,'Boss still moving in punish window');
        finish();
        stages.push('oni-spin');
        check(knockback.spin?.requested===220 && Math.abs(knockback.spin.distance-220)<.01 &&
          knockback.spin.direction.dx===spinLane.sign && knockback.spin.ticks===12,
          'Spin must push 220 outward in 12 test ticks '+JSON.stringify(knockback.spin));
        check(cues.filter(n=>n==='c3a_c3a-oni-spin_impact').length===6,'Sweep sound cadence');

        const dashLane=alignEncounter(270,284,184);
        boss.attackCd=0;
        tick();
        const rush=boss.hazard;
        check(rush?.moves[0].type==='body-rush','Expected original rush next');
        attackMotion.rush={windup:rush.duration};
        // M6-02-R2: the lane is clamped to 520..1050 and aborts below 480, so
        // it must clear the player target by ≥200 instead of the old exact +80.
        const rushLength=Math.hypot(rush.dash.endX-rush.dash.x,rush.dash.endY-rush.dash.y);
        check(rush.dash.r===192 && (rush.dash.endX-dashLane.target)*dashLane.sign>=200,
          'Rush width or locked overshoot');
        P.y+=184;
        for(let i=0;rush.phase!=='recovery' || P.knockQueue?.length;i++){
          check(i<100,'Rush failed to reach recovery');
          tick();
          trackKnock('rush');
          if (rush.phase==='active') attackMotion.rush.active=rush.duration;
          if(rush.phase==='telegraph' && rush.t>=.20 && !captures['rush-warning']) {
            captures['rush-warning']=png();
          }
          if(rush.phase==='telegraph' && rush.t>=.20) {
            // The spatial warning sheet repaints ~2x/sec, so accumulate the
            // whole telegraph: the painted raster (0,6,w,h-12)→(-r,-r,len+2r,2r)
            // must appear at least once and no vector stroke may replace it.
            rushWarningDraws.push(...sample());
          }
          if(rush.phase==='active' && rush.t>.10 && !captures['rush-wake']) {
            const calls=sample();
            check(calls.some(c=>c.path.endsWith('night-town-boss__charge-aura.webp')) &&
              calls.filter(c=>c.path.endsWith('katana__ward-slash__lv05__f03.webp')).length>=2,
              'Rush aura and raster wind streaks missing');
            captures['rush-wake']=png();
          }
          if(P.knockQueue?.length && !captures['rush-hit']) {sample();captures['rush-hit']=png();}
        }
        attackMotion.rush.recovery=rush.duration;
        // M6-02-R2: active sweeps the measured lane at speed 1240; ordinary
        // casts carry no recovery field, so the 1.35 fallback still applies.
        check(Math.abs(attackMotion.rush.active-Math.max(.22,rushLength/1240))<1e-6 &&
          attackMotion.rush.recovery===1.35,'Rush active or recovery changed');
        const painted=rushWarningDraws.find(c=>c.path.endsWith('night-town-boss__charge-single-b13.webp'));
        // Observed draw args: (-192,-192,rushLength+384,384) at a[4..7].
        check(painted && painted.a[4]===-192 && painted.a[5]===-192 &&
          Math.abs(painted.a[6]-(rushLength+384))<.01 && painted.a[7]===384 &&
          !rushWarningDraws.some(c=>c.path==='#stroke'),
          'Rush warning must use exact-width painted raster '+JSON.stringify({
            rushLength,telegraphDraws:rushWarningDraws.length,
            paths:[...new Set(rushWarningDraws.map(c=>c.path.replace(/^.*\//,'')))],
            painted:painted?painted.a.slice(1).map(v=>typeof v==='number'?+v.toFixed(2):v):null}));
        check(Math.abs(boss.x-rush.dash.endX)<.01,'Rush has not travelled through original lock');
        check(knockback.rush?.requested===280 && Math.abs(knockback.rush.distance-280)<.01 &&
          knockback.rush.direction.dx===dashLane.sign && Math.abs(knockback.rush.direction.dy)<.001 && knockback.rush.ticks===14,
          'Rush must push 280 forward in 14 test ticks '+JSON.stringify(knockback.rush));
        check(cues.filter(n=>n==='c3a_c3a-oni-rush_impact').length===1 &&
          cues.filter(n=>n==='c3a_c3a-v2-oni_impact').length===1,'Rush wind and contact must play separately');
        finish();
        stages.push('body-rush');
        check(hitStops.filter(n=>n===.04).length>=2,'Knockback impact stop missing');

        const beforeGuard=oil, impact={dx:1,dy:0,remaining:280,duration:.33};
        P.inv=0;
        b.shield=1;
        hurtPlayer(20,undefined,undefined,false,10,impact);
        check(b.shield===0 && oil===beforeGuard && !P.knockQueue?.length,'Shield should absorb the push');
        hurtPlayer(20,undefined,undefined,false,10,impact);
        check(oil===beforeGuard && !P.knockQueue?.length,'Invulnerability should block the push');
        const edge=P.x-50*dashLane.sign, fromX=P.x;
        solids.push({x0:edge-1,x1:edge+1,y0:P.y-100,y1:P.y+100});
        try {
          P.inv=0;
          hurtPlayer(1,undefined,undefined,false,10,{...impact,dx:-dashLane.sign});
          for(let i=0;P.knockQueue?.length && i<12;i++) moveKnockback(P,.025);
          const stoppedAt=Math.abs(P.x-fromX);
          check(stoppedAt>=20 && stoppedAt<=32 && !P.knockQueue?.length,'Knockback must stop before the wall disk');
          knockback.wall=stoppedAt;
        } finally {solids.pop();}
        return {captures,stages,air:air.size,spin:spin.size,hitStops,cues,knockback,attackMotion,
          geometry:{leap:148,spin:132,dashHalfWidth:rush.dash.r,dashLength:Math.hypot(rush.dash.endX-rush.dash.x,rush.dash.endY-rush.dash.y)},
          officialSave:localStorage.getItem(DEV_MODE.OFFICIAL_KEY)};
      } finally {
        AUDIO.playOptionalCue=cue;RENDERER.triggerHitStop=stop;
      }
    },
    exerciseDuelOpening() {
      check(standardRun && !bossLabRun && elapsed===0 && WL.katana===1,'Full-run starting state');
      const oilBefore=oil;
      spawnT=surgeT=0;
      tick();
      check(!oniDuel && orders.length && enemies.some(e=>e.type!=='boss') &&
        surgeWarningT>0 && oil<oilBefore,'Early dispatch, spawning, surge, or survival is missing');
      xp=xpNeed();
      for(let i=0;i<10 && state==='play';i++)tick();
      check(state==='levelup' && choices.length,'Pre-seal XP did not open the ordinary upgrade');
      levelupCooldown=0;
      check(applyChoice(choices[0].choiceId,choices[0].revision).ok && level===2 && state==='play',
        'Pre-seal upgrade could not be accepted');
      openingChecks={dispatch:true,spawns:true,surge:true,oilDrain:true,level};
    },
    spawn(full, inDuel=false) {
      check(c3aBossVersion === 'v2' && STAGE.id === 'night-town', 'Wrong game route');
      if (full) {
        check(standardRun && !bossLabRun &&
          (inDuel ? !!openingChecks : elapsed===0 && WL.katana===1), 'Full-run starting state');
        // Advance only the schedule. W4 is still spawned by the ordinary update.
        bossStage = bossSchedule.jumpToWave(3);
        for (let i=0; i<(inDuel?2:3); i++) bossSchedule.recordDefeat({type:'boss',officialWaveBoss:true,bossIndex:i});
        elapsed = BOSS_TIMES[3]-.05;
      } else check(bossLabRun && !standardRun, 'Expected direct Boss Lab');
      for (let i=0; i<40 && !boss; i++) {
        tick();
        boss = enemies.find(e => e.officialWaveBoss && e.bossIndex === 3);
      }
      check(boss?.shield && boss.hp === boss.max, 'Expected sealed full-health fourth wave: '+JSON.stringify({
        full,state,elapsed,artPending:!!artPending(),schedule:bossSchedule.snapshot(),hp:boss?.hp
      }));
      const options = [-1,1].flatMap(sign => [0,32,-32].map(dy => ({x:P.x+sign*150,y:P.y+dy-44/tiltK()})));
      const spot = options.find(q => !blocked(q.x,q.y,52) && !blocked(q.x,q.y,18,P.x,P.y) &&
        !blocked(P.x,P.y,45,q.x,q.y));
      check(spot, 'No clear dash origin');
      nativeSpeed=boss.speed;
      Object.assign(boss,spot,{revealT:0,speed:0});
      enemies = [boss];
      spawnT = 500;
      WL.katana = 0;
      if (inDuel) for(const id of Object.keys(WL)) WL[id]=0;
      for (let i=0; i<60 && (!bossQ?.reading || bossQ.lock>0); i++) tick();
      check(bossQ?.reading && bossQ.lock<=0, 'Quiz did not open');
      const before = elapsed;
      hurt(boss,1,false,false,'','',true);
      tick();
      // Boss quiz reading is real-time combat now (only delivery reading pauses
      // the clock), and the sealed close oni idles through the motion pilot
      // (sealedBasicEnabled). The seal still must block damage, casts and attack poses.
      const sealPose=pilot().pose(boss,elapsed);
      check(bossQ?.reading && boss.hp===boss.max && !boss.hazard &&
        (!sealPose || sealPose.state==='idle'), 'Seal leaked '+JSON.stringify({
          clockFrozen:before===elapsed,hp:boss.hp,max:boss.max,hazard:boss.hazard?.kind ?? null,
          pose:sealPose?[sealPose.state,sealPose.row,sealPose.col]:null,shield:boss.shield,
          sealedBasic:!!boss.sealedBasicEnabled}));
      drawWorld();
    },
    async exercise() {
      const captures = {}, rows = Array.from({length:8},()=>new Set()), moves = [[],[]];
      const bladePhases = new Set(), facings = new Set(), landings = [];
      let dashStart, stop, poundHit=false, trailDrawn=false;
      function observe(part) {
        const f = pilot().frame(boss,elapsed), h = boss.hazard, move = h?.moves[h.index].type;
        if (move && !moves[part].includes(move)) moves[part].push(move);
        const blade = move === 'blade';
        if (!blade) check(f, 'Missing atlas frame for '+(move || 'idle'));
        if (blade) check(!f && h.lanes.length===3, 'Blade must retain three original lanes');
        if (f) rows[f.row].add(f.col);
        const label = blade ? 'blade-'+h.phase : f.state;
        window.oniDraws = [];
        drawWorld();
        const calls = window.oniDraws;
        window.oniDraws = null;
        if (f) {
          const body = calls.find(c => c.path.endsWith('__motion.webp') && c.a[4]===-128 && c.a[5]===44-232);
          check(body && body.a.slice(0,4).join() === [256*f.col,256*f.row,256,256].join(), 'Wrong source or foot '+label);
          facings.add(Math.sign(body.facing));
          if (f.state==='dash' && calls.some(c=>c.path.endsWith('__motion.webp') && c.a[6]===256 &&
              (c.a[4]!==-128 || c.a[5]!==44-232))) trailDrawn=true;
          if (Number.isFinite(f.angle)) check(Math.sign(body.facing)===(Math.cos(f.angle)<0?-1:1), 'Mirrored lock');
          if (f.row===7 && f.col===4) check(calls.some(c=>c.path.endsWith('charge_aura.webp')), 'Phase aura missing');
          if (f.row===2 && f.col===0) {
            check(calls.some(c=>c.path.endsWith('slam_earth_impact.webp')), 'Separate pound raster missing');
            if (h.hit && !poundHit) {
              landings.push({col:f.col,x:h.marks[0].x,y:h.marks[0].y});
              poundHit=true;
            }
          }
          if (f.state==='windup_dash') dashStart=[boss.x,boss.y];
          if (f.state==='dash') stop=null;
          if (f.state==='recover_dash') {
            if (!stop) {
              check(f.col===0 && Math.hypot(boss.x-dashStart[0],boss.y-dashStart[1])>20, 'No dash displacement or stop pose');
              stop=[boss.x,boss.y];
            }
            check(stop[0]===boss.x && stop[1]===boss.y,'Recovery drift');
          }
        } else {
          check(!calls.some(c=>c.path.endsWith('__motion.webp')) &&
            calls.some(c=>c.path.includes('/night-town-oni/')), 'Blade did not draw original actor');
          check(calls.some(c=>c.path.includes('c3a-v2-oni')), 'Blade VFX missing');
          bladePhases.add(h.phase);
        }
        const wanted = {idle:1,windup_slam:3,slam:0,recover_slam:0,windup_dash:3,dash:1,recover_dash:0,phase_change:4};
        if (!captures[label] && (blade ? h.phase==='active' : f.col===wanted[label])) captures[label]=png();
      }
      answerBoss(bossQ.ans.indexOf(bossQ.word));
      check(!boss.shield,'Correct answer did not release seal');
      boss.attackCd = 5;
      for (let i=0;i<40;i++) {tick(); observe(0);}
      function cast(part) {
        boss.attackCd=0;
        let started=false;
        for (let i=0;i<360;i++) {
          tick();
          if (!boss.hazard && started) return;
          if (boss.hazard) {started=true; observe(part);}
        }
        throw Error('Cast timeout '+part);
      }
      cast(0);
      const half=Math.floor(boss.max/2);
      hurt(boss,boss.hp-half-1,false,false,'','',true);
      tick();
      check(boss.hp===half+1 && !boss.c3aPhaseEntered, 'Phase triggered above half');
      hurt(boss,1,false,false,'','',true);
      for (let i=0;i<37;i++) {
        tick(); observe(1);
        await new Promise(requestAnimationFrame);
      }
      check(boss.hp===half && boss.c3aPhaseEntered,'Half HP event did not fire');
      cast(1);
      return {captures,moves,rows:rows.map(s=>[...s].sort()),bladePhases:[...bladePhases],facings:[...facings],
        landings,trailDrawn,officialSave:localStorage.getItem(DEV_MODE.OFFICIAL_KEY)};
    }
  };
}

async function run(browser, route, sample) {
  const ctx=await browser.newContext({viewport:{width:1170,height:720},serviceWorkers:'block'});
  try {
    const page=await ctx.newPage(), errors=[], responses=[], rushAudio=[], gaitResponses=[], pillarResponses=[], wallResponses=[];
    const hasPillar=c3b==='1' || c3b==='2';
    page.on('pageerror', e=>errors.push(e.message));
    page.on('console', m=>{if(m.text().includes('遊戲迴圈發生錯誤')) errors.push(m.text());});
    page.on('response', r=>{
      const pathname=new URL(r.url()).pathname;
      if(pathname===atlas || pathname===pursuitAtlas) responses.push(r.status());
      if(pathname===gaitAtlas) gaitResponses.push(r.status());
      if(pathname===pillarAtlas) pillarResponses.push(r.status());
      if(pathname===wallAtlas) wallResponses.push(r.status());
      if(pathname.endsWith('/c3a-oni-rush__impact.mp3')) rushAudio.push(r.status());
    });
    await page.addInitScript(seed=>{
      if (seed) {
        let value=seed;
        Math.random=()=> {
          value ^= value<<13;
          value ^= value>>>17;
          value ^= value<<5;
          return (value>>>0)/4294967296;
        };
      }
      localStorage.setItem('yokai-delivery-v1','{"best":417}');
      localStorage.setItem('yokai-delivery-dev-v1:tutorial-v1','"skip"');
      const draw=CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage=function(img,...a) {
        if (window.oniDraws && img.src) {
          const {a:facing,d,f:y}=this.getTransform();
          window.oniDraws.push({path:new URL(img.src).pathname,a,facing,d,y});
        }
        return draw.call(this,img,...a);
      };
      const arc=CanvasRenderingContext2D.prototype.arc;
      CanvasRenderingContext2D.prototype.arc=function(...a) {
        if (window.oniDraws && (a[2]===148 || a[2]===132)) window.oniDraws.push({path:'#arc',a});
        return arc.apply(this,a);
      };
      const stroke=CanvasRenderingContext2D.prototype.stroke;
      CanvasRenderingContext2D.prototype.stroke=function(...a) {
        if(window.oniDraws && this.lineWidth>=384) window.oniDraws.push({path:'#stroke',a});
        return stroke.apply(this,a);
      };
    },sample?.seed ?? (duel?1206:0));
    await page.route(/\/js\/game\.js(?:\?|$)/, async route=>{
      const response=await route.fetch(), src=await response.text();
      const mount='  initFusionBridge();', tick='        update(stepDt, hitStopped && stepIndex === 0);';
      assert.ok(src.includes(mount) && src.includes(tick),'Game hook changed');
      await route.fulfill({response,body:src.replace(mount,'('+installProbe.toString()+')();\n'+mount).replace(tick,'')});
    });
    const versionB = sample ? sample.versionB : finale;
    const r2Query=sample?.count ? '&oniRing='+sample.count+'&oniSmash=1'+(sample.phase?'&oniPhase='+sample.phase:'') : '';
    await page.goto(origin+routes[route]+(versionB?'&oniFinale=1':'')+r2Query,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(mode=>window.oniProbe && window.NIGHT_TOWN_BOSS_MOTION &&
      (!mode || window.NIGHT_TOWN_ONI_COMBAT),c3b);
    if (hasPillar) await page.waitForFunction(pillarAtlas=>
      performance.getEntriesByType('resource').some(r=>new URL(r.name).pathname===pillarAtlas),pillarAtlas);
    if (c3b==='2' && !sample?.count) await page.waitForFunction(wallAtlas=>
      performance.getEntriesByType('resource').some(r=>new URL(r.name).pathname===wallAtlas),wallAtlas);
    if (route==='full') {
      await page.getByRole('button',{name:'開發選關',exact:true}).click();
      await page.getByRole('button',{name:'直接進關',exact:true}).click();
    } else await page.getByRole('button',{name:'開始／重置 Boss'}).click();
    await page.waitForFunction(()=>oniProbe.ready());
    assert.deepEqual(responses,[],'Premature atlas load');
    assert.deepEqual(gaitResponses,[],'Premature gait load');
    if (duel && route==='full') {
      await page.evaluate(()=>oniProbe.exerciseDuelOpening());
      await page.waitForFunction(()=>oniProbe.ready());
    }
    await page.evaluate(({full,duel})=>oniProbe.spawn(full,duel),{full:route==='full',duel});
    await page.waitForFunction(()=>NIGHT_TOWN_BOSS_MOTION.image?.naturalWidth===2048,{},{timeout:5000});
    if (sample?.count && !sample.combat) {
      const {captures,...report}=await page.evaluate(config=>oniProbe.exerciseR2(config),{...sample,full:route==='full'});
      assert.equal(report.officialSave,'{"best":417}');
      assert.deepEqual(errors,[]);
      assert.deepEqual(wallResponses,[]);
      assert.deepEqual(pillarResponses,[200]);
      const prefix = sample.measure ? 'density' : sample.phase ? 'phase-'+sample.phase+'-seed-'+sample.seed : route;
      for (const [name,img] of Object.entries(captures))
        await fs.writeFile(path.join(output,prefix+'-'+name+'.png'),Buffer.from(img,'base64'));
      return {route,seed:sample.seed,phase:sample.phase||null,...report};
    }
    if (sample) {
      const report=await page.evaluate(({seed,measureFrames})=>oniProbe.compareFight(seed,measureFrames),sample);
      assert.equal(report.officialSave,'{"best":417}');
      assert.deepEqual(errors,[]);
      return report;
    }
    // Capture the live quiz overlay as well as the world behind it.
    if (route==='direct') {
      await fs.mkdir(output,{recursive:true});
      await page.screenshot({path:path.join(output,'seal.png')});
    }
    const result=await page.evaluate(({c3b,pursuit,full,duel})=>duel?oniProbe.exerciseDuel(full):
      c3b==='2'?oniProbe.exerciseBreach(full):
      c3b==='1'?oniProbe.exercisePillar():c3b?oniProbe.exerciseClose():
      pursuit?oniProbe.exercisePursuit():oniProbe.exercise(),{c3b,pursuit,full:route==='full',duel});
    if (c3b) {
      if(c3b==='0') assert.deepEqual(result.attacks.map(a=>[a.title,a.hit]),[['狼牙橫掃',true],['狼牙直劈',false]]);
      assert.deepEqual(pillarResponses,hasPillar?[200]:[]);
      if(c3b==='2') assert.deepEqual(wallResponses,[200]);
      assert.deepEqual(responses,[200,200]);
      assert.deepEqual(gaitResponses,[200]);
    } else if (pursuit) {
      assert.deepEqual(result.stages,['oni-leap','oni-spin','body-rush']);
      assert.deepEqual([result.air,result.spin],[4,8]);
      assert.deepEqual(responses,[200,200]);
      assert.ok(rushAudio.some(status=>status===200 || status===206),'Rush wind MP3 must load');
    } else {
      assert.deepEqual(result.rows.map(a=>a.length),[5,4,3,3,4,3,3,8]);
      assert.deepEqual(result.moves,[['body-rush'],['body-rush','pound','blade']]);
      assert.deepEqual(result.bladePhases,['telegraph','active','recovery']);
      assert.deepEqual(result.facings.slice().sort(),[-1,1]);
      assert.equal(result.landings.length,1);
      assert.equal(result.trailDrawn,true);
      assert.deepEqual(responses,[200]);
    }
    assert.deepEqual(errors,[]);
    assert.equal(result.officialSave,'{"best":417}');
    const {captures,...stats}=result;
    if (gait) {
      assert.deepEqual(gaitResponses,[200]);
      const {captures: poses,...locomotion}=await page.evaluate(()=>oniProbe.exerciseGait());
      assert.deepEqual(locomotion.rows,Array.from({length:5},()=>[0,1,2,3,4,5,6,7]));
      assert.deepEqual(locomotion.facings,[1,-1]);
      Object.assign(captures,poses);
      stats.locomotion={...locomotion,http:gaitResponses};
    }
    assert.deepEqual(errors,[]);
    if(route==='direct') {
      for (const [name,base64] of Object.entries(captures))
        await fs.writeFile(path.join(output,name+'.png'),Buffer.from(base64,'base64'));
    }
    return {route,...stats,...(pursuit?{rushAudioHTTP:rushAudio}:{})};
  } finally {await ctx.close();}
}

async function writeContactSheet() {
    const names=finale ? ['finale-beat-1','finale-beat-2','finale-beat-3','finale-exhausted','duel-perimeter','duel-pillar-broken'] :
      duel ? ['duel-retreat','duel-perimeter','duel-pillar-broken'] : c3b==='2' ? ['wall-intact','wall-warning','wall-impact','wall-open'] :
      c3b==='1' ? ['pillar-intact','pillar-rush-warning','pillar-broken'] :
      c3b ? ['sweep-warning','sweep-impact','cleave-warning'] :
      gait ? ['run_start','run-first-step','run-other-step','run-left','run_brake','gait-to-attack'] :
    pursuit ? ['leap-windup','leap-air','leap-landing','spin-windup','spin-chase','spin-brake',
    'rush-warning','rush-wake','rush-hit'] :
    ['idle','windup_dash','dash','recover_dash','phase_change',
    'seal','windup_slam','slam','recover_slam','blade-active'];
  const columns=pursuit ? 3 : 5;
  const width=384, height=238, bar=26, layers=[];
  for (const [i,name] of names.entries()) {
    const left=(i%columns)*width, top=Math.floor(i/columns)*(height+bar);
    const label=await sharp({text:{text:'<span foreground="white">'+name+'</span>',font:'Arial 16',rgba:true}}).png().toBuffer();
    const view=await sharp(path.join(output,name+'.png')).resize(width,height,{fit:'contain',background:'#211e1a'}).png().toBuffer();
    layers.push({input:label,left:left+7,top:top+4},{input:view,left,top:top+bar});
  }
  await sharp({create:{width:width*columns,height:Math.ceil(names.length/columns)*(height+bar),channels:3,background:'#211e1a'}})
    .composite(layers).webp({quality:90}).toFile(path.join(output,'contact-sheet.webp'));
}

async function checkStudent(browser) {
  const page=await browser.newPage();
  try {
    const requests=[];
    page.on('request',r=>{if(/night-town-(?:boss-motion|oni-combat)\.js|__(?:motion|pursuit|gait|seal-pillar)\.webp|c3a-oni-(?:spin|rush)|hyakki-kyoto__block-wall/.test(r.url())) requests.push(r.url());});
    await page.goto(origin+'/?stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b='+(c3b==='2'?'2':'1')+
      (duel?'&oniDuel=1':'')+(finale?'&oniFinale=1':'')+(r2?'&oniRing=24&oniSmash=1':''),{waitUntil:'load'});
    // Since M6 the formal oni pilot and its canonical atlases load on the
    // student entry by design. What must stay closed is every DEV gate and
    // any art/dev-runtime fallback request.
    const state=await page.evaluate(()=>({
      devPilotGate:window.DEV_MODE?.nightTownBossMotion?.(window.location) ?? null,
      devMode:window.DEV_MODE?.isDevMode?.(window.location) ?? null,
      pilot:!!window.NIGHT_TOWN_BOSS_MOTION,combat:!!window.NIGHT_TOWN_ONI_COMBAT}));
    assert.equal(state.devPilotGate,false,'DEV pilot gate must stay closed on the student entry');
    assert.equal(state.devMode,false,'DEV mode must stay off on the student entry');
    assert.equal(requests.some(u=>u.includes('art/dev-runtime')),false,'Student entry leaked a DEV-runtime asset');
    return {pilotLoaded:state.pilot,combatLoaded:state.combat,devMode:state.devMode,devPilotGate:state.devPilotGate,requests};
  } finally {await page.close();}
}

(async()=>{
  const bytes=await fs.readFile(atlasFile(atlas));
  const {width,height}=await sharp(bytes).metadata();
  assert.deepEqual([width,height],[2048,2048]);
  const browser=await chromium.launch({channel:'chrome'});
  try {
    if (r2) {
      const cases = [
        ['direct',{count:16,seed:1206,measure:true}],
        ['direct',{count:24,seed:1206,measure:true}],
        ['direct',{count:32,seed:1206,measure:true}],
        ['full',{count:24,seed:1206}],
        ['direct',{count:24,phase:2,seed:1206}],
        ['direct',{count:24,phase:3,seed:1207}]
      ];
      const results=[];
      await fs.mkdir(output,{recursive:true});
      for(const [route,sample] of cases){
        const result=await run(browser,route,sample);
        results.push(result);
        console.log(JSON.stringify({route,seed:sample.seed,phase:sample.phase,density:result.density,beats:result.results?.length}));
        await fs.writeFile(path.join(output,'probe.json'),JSON.stringify({results},null,2)+'\n');
      }
      await fs.writeFile(path.join(output,'probe.json'),JSON.stringify({results,student:await checkStudent(browser)},null,2)+'\n');
      return;
    }
    if (batchSize) {
      assert.ok(Number.isInteger(batchSize) && batchSize>=1 && batchSize<=20,'Choose 1–20 matched seeds');
      const runs=[];
      await fs.mkdir(output,{recursive:true});
      for(let i=0;i<batchSize;i++){
        for(const variant of abc ? ['A','B','C'] : ['A','B']){
          const seed=1206+i;
          const result=await run(browser,'direct',{seed,versionB:variant==='B',measureFrames:i===0,
            ...(variant==='C'?{count:24,combat:true}:null)});
          runs.push(result);
          console.log(result.variant,seed,result.outcome,result.elapsed.toFixed(2),result.pillarHits,result.half,result.third);
        }
        await fs.writeFile(path.join(output,abc?'abc.json':'ab.json'),JSON.stringify({runs},null,2)+'\n');
      }
      return;
    }
    const results=[];
    for(const route of ['direct','full']) results.push(await run(browser,route));
    await writeContactSheet();
    const student=await checkStudent(browser);
    const report={atlas,sha256:createHash('sha256').update(bytes).digest('hex'),width,height,student,results};
    if (pursuit) {
      const moves=await fs.readFile(atlasFile(pursuitAtlas));
      const info=await sharp(moves).metadata();
      assert.deepEqual([info.width,info.height,info.hasAlpha],[1024,768,true]);
      report.pursuitAtlas={path:pursuitAtlas,width:info.width,height:info.height,sha256:createHash('sha256').update(moves).digest('hex')};
    }
    if (gait) {
      const moves=await fs.readFile(atlasFile(gaitAtlas));
      const info=await sharp(moves).metadata();
      assert.deepEqual([info.width,info.height,info.hasAlpha],[2048,1280,true]);
      report.gaitAtlas={path:gaitAtlas,width:info.width,height:info.height,anchor:[128,232],
        sha256:createHash('sha256').update(moves).digest('hex')};
    }
    await fs.writeFile(path.join(output,'probe.json'),JSON.stringify(report,null,2)+'\n');
    console.log('PASS',JSON.stringify(report));
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
