'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const {loadGame,ROOT}=require('./helpers/game-runtime.cjs');
const marker='  if (expansionLab && window.DEV_ACTIVE_SKILL_LAB) {';
const raw=fs.readFileSync(path.join(ROOT,'js/game.js'),'utf8');
const source=raw.replace(marker,`
  window.needleProbe={
    seen:new Set(), shots:[], hits:[], casts:[], freezes:[],
    queue:()=>needleQueued.map(q=>({wait:q.wait,level:q.spec.level,dmg:q.spec.damage})),
    spec:()=>resolveAttackSpec("needle",WL.needle,getBuildState()),
    mode:()=>needleReview, baseline:()=>({wolf:wolfGrowth(),near:resolveAttackSpec("katana",5,combatBuildState()).nearSlash?.reach}),
    shotsNow:()=>needles.length, player:()=>P, enemies:()=>enemies, projectile:()=>needles,
    lose:()=>loseRun(), charms:values=>{for(const [key,value] of Object.entries(values)){buildCharms.push(key);charmLevels[key]=value;}buildRevision++;},
    passives:values=>{Object.assign(b,values);buildRevision++;}
  };
  window.DEV_ACTIVE_SKILL_LAB={mount(_api,actions){window.needleActions=actions;}};
`+marker)
.replace('      nd.visualAge = (nd.visualAge || 0) + dt;',`      if(!needleProbe.seen.has(nd)){needleProbe.seen.add(nd);needleProbe.shots.push({t:elapsed,angle:nd.launchAng,dmg:nd.dmg,level:nd.level,returning:nd.hasReturn});}
      nd.visualAge = (nd.visualAge || 0) + dt;`)
.replace('          hurt(e, dmg, false, false, "", "needle");',`          needleProbe.hits.push({t:elapsed,enemy:e,shot:nd,returnBonusHit,dmg});hurt(e, dmg, false, false, "", "needle");`)
.replace('    return EVOLUTIONS.freeze(e, now, volley);',`    const applied=EVOLUTIONS.freeze(e, now, volley);
    if(applied)needleProbe.freezes.push({enemy:e,t:now,duration:e.freezeT,ends:e.freezeEnds,ready:e.freezeReady});
    return applied;`)
.replace('      if (wT.needle <= 0 && needleQueued.length === 0) {',`      if (wT.needle <= 0 && needleQueued.length === 0) {needleProbe.casts.push(elapsed);`);
const url='?dev=1&stageLab=1&skillLab=expansion&review=c2c';
function fixture(mode,rank,mutations=[],scene='empty'){
 const g=loadGame({seed:1201,gameSource:source,location:{hostname:'localhost',search:url}});
 const a=g.env.needleActions,p=g.env.needleProbe;
 a.start({scene,seed:1201,needleMode:mode,stationary:true,tilt:.6,diagnostics:false,loadout:[{id:'needle',rank,mutations}]});
 g.setFacingAngle(0);g.armWeapons();
 let frame=0;
 return {g,a,p,step(n){for(let i=0;i<n;i++){g.setElapsed(frame++/60);g.weapons(1/60);}}};
}
const near=(a,b,eps=1e-8)=>assert.ok(Math.abs(a-b)<eps,a+' != '+b);
test('C2-C comparison gate requires isolated loopback and never activates without DEV or inside delivery',()=>{
 for(const [host,search] of [['example.com',url],['localhost','?review=c2c'],['localhost',url+'&deliveryTrial=1']]){
  const g=loadGame({gameSource:source,location:{hostname:host,search}});
  assert.equal(!!g.env.needleProbe.mode(),false);
 }
 const {p}=fixture('b',5);assert.equal(p.mode(),true);assert.equal(p.baseline().wolf,true);assert.equal(p.baseline().near,193);
});
test('C2-C A leaves ranks 1–4 untouched; B leaves ranks 1–2 untouched',()=>{
 for(const rank of [1,2,3,4]){
  const c=fixture('current',rank),a=fixture('a',rank);c.step(120);a.step(120);
  assert.equal(JSON.stringify(a.p.shots),JSON.stringify(c.p.shots));
  if(rank<3){const b=fixture('b',rank);b.step(120);assert.equal(JSON.stringify(b.p.shots),JSON.stringify(c.p.shots));}
 }
});
test('C2-C B lower split preserves total count, angular spread and base cast period',()=>{
 for(const [rank,first,count,cycle] of [[3,5,7,.77],[4,7,8,.61]]){
  const f=fixture('b',rank);f.step(1);assert.equal(f.p.shots.length,first);assert.equal(f.p.queue().length,count-first);
  f.step(14);assert.equal(f.p.shots.length,count);assert.equal(f.p.queue().length,0);
  near(f.p.shots.at(-1).t-f.p.shots[0].t,.24,1/60+.00001);
  f.step(60);near(f.p.casts[1]-f.p.casts[0],cycle,1/60+.00001);
 }
});
test('C2-C B rank5 sends 8 radial and 2 snapshot-scaled directed needles, including return mutation',()=>{
 for(const mutation of [[],['mut_return']]){
  const f=fixture('b',5,mutation);f.step(32);
  assert.equal(f.p.shots.length,10);const base=f.p.spec().damage;
  const radial=f.p.shots.filter(x=>Math.abs(x.dmg-base)<1e-8),focus=f.p.shots.filter(x=>Math.abs(x.dmg-base*.85)<1e-8);
  assert.equal(radial.length,8);assert.equal(focus.length,2);
  assert.equal(new Set(radial.map(x=>x.angle)).size,8);near(focus[0].angle,focus[1].angle);
  near(focus[1].t-focus[0].t,.24,1/60+.00001);
  assert.equal(f.p.shots.every(x=>x.returning===!!mutation.length),true);
 }
});
test('C2-C B, B2 and B3 queued shots keep cast snapshot across a rank upgrade and damage changes',()=>{
 for(const [mode,scale] of [['b',1],['b2-35',.35],['b3',.35]]){
  const f=fixture(mode,3);f.step(1);const original=f.p.shots[0].dmg;
  f.g.setWeaponRank('needle',4);f.g.lateDraftForTest.setLateBonuses({dmg:2});
  f.step(14);assert.equal(f.p.shots.length,7);
  assert.equal(f.p.shots.every(x=>x.level===3),true);
  f.p.shots.forEach((shot,index)=>near(shot.dmg,original*(index<5?1:scale)));
 }
});
test('C2-C B, B2 and B3 ordinary hits honor shared 0.2 second gate in near boss fixture',()=>{
 for(const mode of ['b','b2-35','b3']){
  const f=fixture(mode,5,[],'closeBoss');f.step(360);
  const times=f.p.hits.filter(x=>!x.returnBonusHit).map(x=>x.t);
  assert.ok(times.length>2);
  for(let i=1;i<times.length;i++)assert.ok(times[i]-times[i-1]>=.2-1e-8);
 }
});
test('C2-C B2 compares both split scales and keeps ranks 1–2 identical',()=>{
 for(const [mode,scale] of [['b2-35',.35],['b2-50',.50]]){
  for(const rank of [1,2]){
   const current=fixture('current',rank),candidate=fixture(mode,rank);
   current.step(120);candidate.step(120);
   assert.equal(JSON.stringify(candidate.p.shots),JSON.stringify(current.p.shots));
  }
  for(const [rank,first] of [[3,5],[4,7]]){
   const candidate=fixture(mode,rank);candidate.step(15);
   assert.equal(candidate.a.snapshot().needleMode,mode);
   assert.equal(candidate.p.shots.length,rank===3?7:8);
   for(const shot of candidate.p.shots.slice(first))near(shot.dmg,candidate.p.spec().damage*scale);
  }
 }
});
test('C2-C B2 gathers at release from its actual origin and starts a straight flight',()=>{
 const f=fixture('b2-35',5,[],'closeBoss');
 f.step(15);
 const target=f.p.enemies()[0];
 target.x+=60;target.y+=140;
 f.step(2);
 const focused=f.p.shots.find(shot=>Math.abs(shot.dmg-f.p.spec().damage*.85)<1e-8);
 assert.ok(focused);
 const courier=f.p.player();
 near(focused.angle,Math.atan2(target.y-courier.y,target.x-(courier.x-16)));
 const shot=f.p.projectile().find(nd=>nd.launchAng===focused.angle);
 assert.equal(shot.tracking,false);
 target.shield=true;
 f.step(17);
 const second=f.p.shots.filter(shot=>Math.abs(shot.dmg-f.p.spec().damage*.85)<1e-8).at(-1);
 near(second.angle,0);
});
test('C2-C B3 keeps B2 mid-rank splits and varies awakened cadence and focused damage',()=>{
 const b2=fixture('b2-35',4),b3=fixture('b3',4);
 b2.step(120);b3.step(120);assert.equal(JSON.stringify(b2.p.shots),JSON.stringify(b3.p.shots));
 const awakened=fixture('b3',5);awakened.step(67);
 near(awakened.p.casts[1]-awakened.p.casts[0],1.10,1/60+.00001);
 const first=awakened.p.shots.slice(0,10),base=awakened.p.spec().damage;
 assert.equal(first.filter(shot=>Math.abs(shot.dmg-base)<1e-8).length,8);
 assert.equal(first.filter(shot=>Math.abs(shot.dmg-base*.72)<1e-8).length,2);
});
test('C2-C B3 plays one release burst for ten Lv5 projectiles, while current still cues each shot',()=>{
 for(const [mode,shots,bursts,singles] of [['b3',10,1,0],['current',8,0,8]]){
  const f=fixture(mode,5);f.step(32);
  assert.equal(f.p.shots.length,shots);
  assert.equal(f.g.audioCalls.filter(cue=>cue==='needleBurst').length,bursts);
  assert.equal(f.g.audioCalls.filter(cue=>cue==='needle').length,singles);
 }
 const fast=fixture('b3',5);
 fast.p.passives({rate:4});fast.g.lateDraftForTest.setLateBonuses({rate:2});fast.step(360);
 near(fast.p.spec().cooldown,.45);
 assert.ok(fast.p.casts.length>=6);
 assert.equal(fast.g.audioCalls.filter(cue=>cue==='needleBurst').length,fast.p.casts.length);
 for(let i=1;i<fast.p.casts.length;i++)near(fast.p.casts[i]-fast.p.casts[i-1],.52+.45,1/60+.00001);
});
test('C2-C official launch ignores candidate query and uses the standard needle and thunder specs',()=>{
 const g=loadGame({seed:1201,gameSource:source,location:{hostname:'example.com',search:url+'&needleMode=b3'}});
 g.start();g.stopSpawns();g.setWeaponRank('needle',5);g.armWeapons();
 const p=g.env.needleProbe,thunder=g.lateDraftForTest.spec('thunder',5);
 assert.equal(!!p.mode(),false);assert.equal(p.spec().refinement,undefined);near(p.spec().cooldown,1);
 for(let frame=0;frame<32;frame++){g.setElapsed(frame/60);g.weapons(1/60);}
 assert.equal(p.shots.length,8);
 const current=fixture('current',5);
 assert.equal(JSON.stringify(current.g.lateDraftForTest.spec('thunder',5)),JSON.stringify(thunder));
});
test('C2-C C4 frost uses normal 0.5s and Boss 0.15s windows, with three Boss hits and two seconds of immunity',()=>{
 const f=fixture('b2-35',5,['mut_frost'],'closeBoss');
 const boss=f.p.enemies()[0];boss.hp=boss.max=100000;
 const courier=f.p.player();const mob=f.g.addMob({x:courier.x-90,y:courier.y,hp:100000,max:100000});
 f.step(720);
 const bossFreezes=f.p.freezes.filter(x=>x.enemy===boss),mobFreezes=f.p.freezes.filter(x=>x.enemy===mob);
 assert.ok(bossFreezes.length>=2);assert.ok(mobFreezes.length>=2);
 for(const events of [bossFreezes,mobFreezes])for(const [index,event] of events.entries()){
  near(event.duration,event.enemy===boss?.15:.5);near(event.ends-event.t,event.duration);near(event.ready-event.t,2);
  if(index)assert.ok(event.t>=events[index-1].ready-1e-8);
  if(event.enemy===boss){
   const eligible=f.p.hits.filter(hit=>hit.enemy===boss&&!hit.returnBonusHit&&hit.t>=(events[index-1]?.ready??0)&&hit.t<=event.t);
   assert.equal(eligible.length,3);
  }
 }
});
test('C2-C C4 pierce budget counts distinct unshielded targets and adds at most 30% per needle',()=>{
 const f=fixture('b2-35',5,['mut_pierce']);const {x,y}=f.p.player();
 f.g.addMob({x:x+24,y,shield:true});
 const targets=[55,115,175,235,295].map(offset=>f.g.addMob({x:x+offset,y}));
 f.step(41);
 const first=f.p.hits.find(hit=>hit.enemy===targets[0]).shot;
 const hits=f.p.hits.filter(hit=>hit.shot===first&&targets.includes(hit.enemy));
 assert.equal(new Set(hits.map(hit=>hit.enemy)).size,5);
 hits.forEach((hit,index)=>near(hit.dmg,first.dmg*(index===1||index===2?1.15:1)));
 assert.equal(first.pierceBonusCount,2);near(first.pierceBonusScaleTotal,.30);
});
test('C2-C C4 seek turns outbound and gives way to the return arc; each needle deals one 35% same-target return hit',()=>{
 const f=fixture('b2-35',5,['mut_seek','mut_return']);const {x,y}=f.p.player();
 f.step(3);
 const shot=f.p.projectile().find(nd=>nd.launchAng===0);
 const target=f.g.addMob({x:x+160,y:y+50,hp:100000,max:100000});
 f.step(12);
 assert.ok(shot.tracking);assert.notEqual(shot.ang,shot.launchAng);
 for(let frames=0;!shot.returning&&shot.life>0&&frames<120;frames++)f.step(1);
 assert.ok(shot.returning);assert.equal(shot.tracking,false);
 assert.ok(f.p.hits.some(hit=>hit.shot===shot&&hit.enemy===target&&!hit.returnBonusHit));
 target.x=shot.x;target.y=shot.y;
 f.step(3);
 const hits=f.p.hits.filter(hit=>hit.shot===shot&&hit.enemy===target);
 assert.equal(hits.length,2);assert.equal(hits[1].returnBonusHit,true);near(hits[1].dmg,shot.dmg*.35);
});
test('C2-C C4 cadence floor, charms and late bonuses preserve the queued attack snapshot',()=>{
 const f=fixture('b2-35',5,['mut_seek']);const spec=f.p.spec();
 f.p.passives({rate:4,dmg:2.4});f.p.charms({charm_cadence:2,charm_power:2,charm_reach:2});
 f.g.lateDraftForTest.setLateBonuses({rate:2,dmg:.12,reach:.09});
 const boosted=f.p.spec();
 near(boosted.cooldown,.45);near(boosted.damage,4.8*(2.4+.4+.12));
 assert.ok(boosted.life>spec.life);assert.equal(boosted.seekRange,Math.round(480*1.29));
 f.step(16);f.g.setWeaponRank('needle',4);f.g.lateDraftForTest.setLateBonuses({dmg:2,reach:0});
 f.step(16);
 assert.equal(f.p.shots.length,10);assert.equal(f.p.queue().length,0);
 assert.ok(f.p.projectile().every(shot=>shot.range===boosted.range&&shot.seekRange===boosted.seekRange));
 assert.ok(f.p.shots.every(shot=>shot.level===5));
 assert.equal(f.p.shots.filter(shot=>Math.abs(shot.dmg-boosted.damage*.85)<1e-8).length,2);
 const fastest=fixture('b2-35',5);fastest.p.passives({rate:4});fastest.g.lateDraftForTest.setLateBonuses({rate:2});fastest.step(240);
 assert.ok(fastest.p.casts.length>=4);
 for(let i=1;i<fastest.p.casts.length;i++)near(fastest.p.casts[i]-fastest.p.casts[i-1],.52+.45,1/60+.00001);
});
test('C2-C C4 pause retains queued timers and resume releases them once',()=>{
 const f=fixture('b2-35',5);f.step(1);
 const before=JSON.stringify(f.p.queue());
 f.a.pause();for(let i=0;i<120;i++)f.g.update(1/60);
 assert.equal(f.a.snapshot().state,'pause');assert.equal(JSON.stringify(f.p.queue()),before);
 assert.equal(f.p.shots.length,0);
 f.a.pause();for(let i=0;i<31;i++)f.g.update(1/60);
 assert.equal(f.a.snapshot().state,'play');assert.equal(f.p.queue().length,0);assert.equal(f.p.shots.length,10);
});
test('C2-C C4 loss, win, leave, home and a stage switch dispose the previous volley',()=>{
 for(const transition of [f=>f.p.lose(),f=>f.g.winStage(),f=>f.g.leaveStage(),f=>f.g.lateDraftForTest.quit(),
  f=>f.a.start({scene:'kyoto',seed:2524,needleMode:'current',tilt:.6,stationary:true,loadout:[{id:'needle',rank:1,mutations:[]}]})]){
  const f=fixture('b2-35',5);f.step(6);assert.ok(f.p.queue().length);assert.ok(f.p.shotsNow());
  transition(f);
  assert.equal(f.p.queue().length,0);assert.equal(f.p.shotsNow(),0);
 }
});
