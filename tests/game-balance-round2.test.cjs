'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {loadGame,ROOT}=require('./helpers/game-runtime.cjs');
const marker='  if (expansionLab && window.DEV_ACTIVE_SKILL_LAB) {';
const gameSource=fs.readFileSync(path.join(ROOT,'js/game.js'),'utf8').replace(marker,`
  window.balanceTest={enabled:()=>!!expansionLab, player:()=>P, enemies:()=>enemies, leave:()=>enterOverworld(),
    home:()=>returnHome(), seedObjects(){
      dropGem(P.x+360,P.y,1);proj.push({});winds.push({});ghosts.push({});dragonShots.push({});
      dragonScorches.push({});crosscuts.push({});barrierPulses.push({});splitblasts.push({});enemyBullets.push({});
    },objects:()=>[gems,proj,winds,ghosts,dragonShots,dragonScorches,crosscuts,barrierPulses,splitblasts,enemyBullets].map(list=>list.length)};
  window.DEV_ACTIVE_SKILL_LAB={mount(_api,actions,catalog){window.balanceTest.actions=actions;window.balanceTest.catalog=catalog;}};
`+marker);
const url='?dev=1&stageLab=1&skillLab=expansion&review=balance';
function trial(hostname='localhost',search=url){return loadGame({seed:1201,gameSource,location:{hostname,search}});}
function start(game, id, rank, more={}) {
 return game.env.balanceTest.actions.start({scene:'empty',seed:1201,tilt:.6,
   loadout:[{id,rank,mutations:[]}],...more});
}
test('skill lab exposes all thirteen skills only in isolated loopback',()=>{
 for(const [host,query] of [['example.com',url],['localhost','?review=balance'],['localhost',url+'&deliveryTrial=1']]){
  assert.equal(!!trial(host,query).env.balanceTest.enabled(),false);
 }
 const game=trial();assert.equal(game.env.balanceTest.catalog.ids.length,13);
 start(game,'seal_nail',5);
 assert.equal(game.env.balanceTest.actions.snapshot().balanceStats.hits,0);
 game.env.balanceTest.leave();
 assert.equal(game.env.balanceTest.actions.snapshot().balanceStats,undefined);
});
test('seal nail B2 retains the center trigger, stagger, extra mine and Boss offset',()=>{
 const {GAME_SEAL_NAIL:module}=trial().env;
 assert.equal(module.spec(3,1,[],{staged:true}).maxPins,3);
 assert.equal(module.spec(5,1,[],{staged:true}).secondDelay,.42);
 for(const type of ['ghost','boss']){
  const runtime=module.create({staged:true}),hit=[];
  const enemy={x:37,y:0,hp:100,type};
  const tick=(start,end)=>runtime.tick({dt:.017,level:5,start,end,enemies:[enemy],hit:(_enemy,damage)=>hit.push(damage)});
  tick({x:0,y:0},{x:10,y:0});tick({x:10,y:0},{x:10,y:0});assert.deepEqual(hit,[]);
  enemy.x=36;tick({x:10,y:0},{x:10,y:0});assert.equal(hit.length,1);
  for(let i=0;i<24;i++)tick();assert.equal(hit.length,1);
  tick();assert.equal(hit.length,2);
  assert.ok(Math.abs(hit[1]-8.4*(type==='boss'?.8:1))<1e-8);
 }
});
test('all thirteen ranks resolve the same specs with the same build through DEV and formal paths',()=>{
 const dev=trial(),prod=trial('example.com','');
 for(const id of dev.env.balanceTest.catalog.ids)for(let rank=1;rank<=5;rank++){
  start(dev,id,rank);prod.start('night-town');prod.setWeaponRank('katana',0);prod.setWeaponRank(id,rank);
  assert.equal(JSON.stringify(dev.lateDraftForTest.spec(id,rank)),JSON.stringify(prod.lateDraftForTest.spec(id,rank)),id+rank);
 }
});
test('leaving the battlefield releases carried projectiles, effects and gems',()=>{
 for(const direction of ['leave','home']){
  const game=trial(),probe=game.env.balanceTest;
  start(game,'needle',5);probe.seedObjects();
  assert.ok(probe.objects().every(count=>count===1));
  probe[direction]();
  assert.ok(probe.objects().every(count=>count===0),direction+' '+probe.objects());
 }
});
test('four-skill build retains the final specs and clears telemetry on reset',()=>{
 const game=trial();
 const api=game.env.balanceTest.actions,loadout=['katana','shikigami','needle','seal_nail'].map(id=>({id,rank:5,mutations:[]}));
 const fields={scene:'normal',seed:1201,tilt:.6,loadout,modes:{needle:'b3',seal_nail:'bogus',thunder:'a'}};
 api.start(fields);
 const snapshot=api.snapshot();
 assert.equal(snapshot.build.activeSkills.length,4);
 assert.equal(game.lateDraftForTest.spec('katana',5).nearSlash.reach,193);
 assert.equal(game.lateDraftForTest.spec('needle',5).refinement.focusScale,.72);
 for(let frame=0;frame<180;frame++)game.update(1/60);
 const playing=api.snapshot();assert.equal(playing.shikigami.wolves.length,2);assert.ok(playing.balanceStats.hits>0);
 api.pause();game.update(1/60);assert.equal(api.snapshot().balanceStats.damage,playing.balanceStats.damage);
 api.start({...fields,stage:'snow-temple',scene:'empty',modes:{}});
 const reset=api.snapshot();assert.equal(reset.stage,'snow-temple');assert.equal(reset.balanceStats.damage,0);
 assert.equal(game.lateDraftForTest.spec('needle',5).refinement.focusScale,.72);
});
