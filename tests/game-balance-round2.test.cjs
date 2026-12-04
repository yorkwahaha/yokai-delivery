'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {loadGame,ROOT}=require('./helpers/game-runtime.cjs');
const marker='  if (expansionLab && window.DEV_ACTIVE_SKILL_LAB) {';
const gameSource=fs.readFileSync(path.join(ROOT,'js/game.js'),'utf8').replace(marker,`
  window.balanceTest={enabled:()=>balanceReview, player:()=>P, enemies:()=>enemies, leave:()=>enterOverworld(),
    home:()=>returnHome(), seedObjects(){
      dropGem(P.x+360,P.y,1);proj.push({});winds.push({});ghosts.push({});dragonShots.push({});
      dragonScorches.push({});crosscuts.push({});barrierPulses.push({});splitblasts.push({});enemyBullets.push({});
    },objects:()=>[gems,proj,winds,ghosts,dragonShots,dragonScorches,crosscuts,barrierPulses,splitblasts,enemyBullets].map(list=>list.length)};
  window.DEV_ACTIVE_SKILL_LAB={mount(_api,actions,catalog){window.balanceTest.actions=actions;window.balanceTest.catalog=catalog;}};
`+marker);
const url='?dev=1&stageLab=1&skillLab=expansion&review=balance';
function trial(hostname='localhost',search=url){return loadGame({seed:1201,gameSource,location:{hostname,search}});}
function start(game, id, rank, mode, more={}) {
 return game.env.balanceTest.actions.start({scene:'empty',seed:1201,tilt:.6,
   loadout:[{id,rank,mutations:[]}],modes:{[id]:mode},...more});
}
test('balance review exposes all thirteen skills only in isolated loopback',()=>{
 for(const [host,query] of [['example.com',url],['localhost','?review=balance'],['localhost',url+'&deliveryTrial=1']]){
  assert.equal(!!trial(host,query).env.balanceTest.enabled(),false);
 }
 const game=trial();assert.equal(game.env.balanceTest.catalog.ids.length,13);
 start(game,'seal_nail',5,'a');
 assert.equal(game.env.balanceTest.actions.snapshot().balanceModes.seal_nail,'a');
 game.env.balanceTest.leave();
 assert.equal(game.env.balanceTest.actions.snapshot().balanceModes,undefined);
});
test('seal nail candidates preserve early ranks and keep the center trigger while changing distinct later behavior',()=>{
 const game=trial(),module=game.env.GAME_SEAL_NAIL;
 for(const rank of [1,2]) for(const mode of ['a','b']){
  assert.equal(JSON.stringify(module.spec(rank,1,[],{staged:true,refinement:mode})),JSON.stringify(module.spec(rank,1,[],{staged:true})));
 }
 const first=module.spec(5,1,[],{staged:true,refinement:'a'});
 const second=module.spec(5,1,[],{staged:true,refinement:'b'});
 assert.equal(first.secondDelay,.32);assert.equal(first.triggerRefund,.24);
 assert.equal(second.secondDelay,.42);assert.equal(second.secondOffset,76);
 assert.equal(module.spec(3,1,[],{staged:true,refinement:'b'}).maxPins,3);
 for(const refinement of ['a','b']){
  const runtime=module.create({staged:true}),hit=[];
  const enemy={x:37,y:0,hp:100,type:'ghost'};
  const tick=(start,end)=>runtime.tick({dt:.017,level:5,start,end,refinement,enemies:[enemy],hit:(_enemy,damage)=>hit.push(damage)});
  tick({x:0,y:0},{x:10,y:0});tick({x:10,y:0},{x:10,y:0});assert.deepEqual(hit,[]);
  enemy.x=36;tick({x:10,y:0},{x:10,y:0});assert.deepEqual(hit,[14]);
  for(let i=0;i<30;i++)tick();assert.deepEqual(hit,[14,8.4]);
 }
});
test('balance profiles alter designed fields from Lv3 and keep official rules intact',()=>{
 const game=trial();
 const fields={wind_hole:['power','life'],fire:['attackCount','rx'],barrier:['knockback','damage'],
  thunder:['radius','cooldown'],boom:['fuse','spread'],ink_trail:['radius','distance'],
  hamaya:['charge','range'],spider_silk:['slow','bindDamage'],ice_ball:['bounce','speed']};
 for(const [id,choices] of Object.entries(fields))for(const [index,flag] of ['a','b'].entries()){
  for(const rank of [1,2,3,5]){
   start(game,id,rank,'');const baseline=game.lateDraftForTest.spec(id,rank);
   start(game,id,rank,flag);const choice=game.lateDraftForTest.spec(id,rank);
   if(rank<3)assert.equal(JSON.stringify(choice),JSON.stringify(baseline),id+rank);
   else if(!(id==='fire'&&flag==='a'&&rank===5))assert.notEqual(choice[choices[index]],baseline[choices[index]],id+rank+flag);
   for(const [key,value] of Object.entries(choice))if(typeof value==='number'&&!Number.isFinite(value))assert.equal(value,baseline[key],id+rank+flag+key);
  }
 }
});
test('leaving the battlefield releases carried projectiles, effects and gems',()=>{
 for(const direction of ['leave','home']){
  const game=trial(),probe=game.env.balanceTest;
  start(game,'needle',5,'b3');probe.seedObjects();
  assert.ok(probe.objects().every(count=>count===1));
  probe[direction]();
  assert.ok(probe.objects().every(count=>count===0),direction+' '+probe.objects());
 }
});
test('balance builds retain official wolf and katana, isolate the modes, and reset telemetry with the run',()=>{
 const game=trial();
 const api=game.env.balanceTest.actions,loadout=['katana','shikigami','needle','seal_nail'].map(id=>({id,rank:5,mutations:[]}));
 const fields={scene:'normal',seed:1201,tilt:.6,loadout,modes:{needle:'b3',seal_nail:'bogus',thunder:'a'}};
 api.start(fields);
 const snapshot=api.snapshot();
 assert.equal(snapshot.balanceModes.needle,'b3');assert.equal(Object.keys(snapshot.balanceModes).length,1);
 assert.equal(game.lateDraftForTest.spec('katana',5).nearSlash.reach,193);
 assert.equal(game.lateDraftForTest.spec('needle',5).refinement.focusScale,.72);
 for(let frame=0;frame<180;frame++)game.update(1/60);
 const playing=api.snapshot();assert.equal(playing.shikigami.wolves.length,2);assert.ok(playing.balanceStats.hits>0);
 api.pause();game.update(1/60);assert.equal(api.snapshot().balanceStats.damage,playing.balanceStats.damage);
 api.start({...fields,stage:'snow-temple',scene:'empty',modes:{}});
 const reset=api.snapshot();assert.equal(reset.stage,'snow-temple');assert.equal(reset.balanceStats.damage,0);
 assert.equal(game.lateDraftForTest.spec('needle',5).refinement,undefined);
});
