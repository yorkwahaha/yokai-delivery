'use strict';
const {scriptUrl} = require('./helpers/script-url.cjs');
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const game=fs.readFileSync('js/game.js','utf8');
const {loadGame}=require('./helpers/game-runtime.cjs');
const moduleText=fs.readFileSync('js/game-delivery-rules.js','utf8');
function api(){
 const env={window:{}};vm.runInNewContext(moduleText,env);
 return env.window.GAME_DELIVERY_RULES;
}
const houses=[-1800,-1680,-1500,-1200,-950,-720,-510,-480,-450,-200,0,250,470,480,500,610,700,850,
  1100,1300,1450,1650,1651,1750,1850,2450].map((x,i)=>({id:'h'+i,x,y:(i%3)*40,word:{jp:i%2?'カサ':'ねこ'}}));

test('standard runs and the isolated preview open the next pickup corridor and offer same-stage replay', () => {
  for (const [hostname,search,standard] of [
    ['localhost','',true], ['yorkwahaha.github.io','',true],
    ['localhost','?dev=1&deliveryTrial=1',true],
    ['localhost','?dev=1',false], ['yorkwahaha.github.io','?dev=1&deliveryTrial=1',true],
    ['localhost','?dev=1&deliveryTrial=1&fusionlab=1',false]
  ]) {
    const g=loadGame({seed:72,location:{hostname,search}});
    g.start();
    g.setState('play');
    assert.equal(g.prepareOrder(),true);
    g.atDestination();
    g.update(.02);
    const s=g.snapshot(), j=s.job;
    // Provide the next real order in a known direction; HUD and effect read the same queue.
    s.orders.length=0;
    s.orders.push({from:{id:'next',x:s.x+320,y:s.y},to:j.from,word:j.word,life:100});
    const regular=g.addMob({x:s.x+60,y:s.y+15}), behind=g.addMob({x:s.x-60,y:s.y});
    const boss=g.addMob({type:'boss',x:s.x+70,y:s.y}), immune=g.addMob({knockbackImmune:true,x:s.x+80,y:s.y});
    g.setOil(9);
    g.resolve(j.ans.indexOf(j.word));
    assert.equal(regular.hp,500);
    assert.equal(!!regular.knockQueue?.length,standard);
    if(standard) assert.ok(regular.knockQueue[0].dy>0);
    for (const e of [behind,boss,immune]) assert.ok(!e.knockQueue?.length);
    assert.equal(g.snapshot().delivered,1);
    g.winStage();
    assert.equal(g.runSummary().highlight ?? '',standard?'剩 9 燈油時完成配送':'');
    const buttons=g.env.window.UI.endScreenButtons('won');
    assert.deepEqual(Array.from(buttons,b=>b.id),standard?['world','restart','roam']:['world','roam']);
    const devSave=hostname==='localhost' && search.includes('dev=1');
    const official=g.env.localStorage.getItem('yokai-delivery-v1');
    const isolated=g.env.localStorage.getItem('yokai-delivery-dev-v1');
    assert.equal(JSON.parse(devSave?isolated:official).progress.stages['night-town'].clears,1);
    assert.equal(devSave?official:isolated,null);
    if(standard) {
      assert.equal(g.store().isActiveSkillUnlocked('wind_hole'),true);
      assert.ok(buttons[0].x+buttons[0].w<=buttons[1].x);
      g.start();
      g.setState('play');
      g.winStage();
      assert.equal(g.runSummary().highlight,'');
    }
  }
});
test('public delivery pushes ordinary enemies without damage, with a shorter assisted path and none for a mistake', () => {
  for (const outcome of ['independent','assisted','wrong']) {
    const g=loadGame({seed:72,location:{hostname:'localhost',search:''}});
    g.start();
    g.setState('play');
    g.setWeaponRank('katana',0);
    assert.ok(g.prepareOrder());
    g.placeAt(550,330);
    const s=g.snapshot(), j=s.job;
    j.assisted=outcome==='assisted';
    s.orders.push({from:{id:'next',x:900,y:330},to:j.from,word:j.word,life:100});
    const near=g.addMob({x:640,y:342}), far=g.addMob({x:760,y:342});
    const mistakeMob=g.addMob({type:'mis',x:655,y:342,w:j.word});
    const correct=j.ans.indexOf(j.word);
    g.resolve(outcome==='wrong' ? (correct+1)%j.ans.length : correct);
    assert.equal(!!near.knockQueue?.length,outcome!=='wrong');
    assert.equal(!!far.knockQueue?.length,outcome==='independent');
    assert.ok(!mistakeMob.knockQueue?.length);
    assert.equal(near.hp,500);
    assert.equal(far.hp,500);
    if (outcome!=='wrong') {
      g.setXp(0);
      g.update(.04);
      assert.ok(near.y>342,'the queued knock moves the target on open ground');
    }
  }
});

test('an empty queue waits for the scheduled pickup and opens its corridor exactly once', () => {
  const g=loadGame({seed:72,location:{hostname:'localhost',search:''}});
  g.start();
  g.setState('play');
  assert.ok(g.prepareOrder());
  const {job,orders}=g.snapshot();
  orders.length=0;
  g.resolve(job.ans.indexOf(job.word));
  assert.equal(g.ordersNow().length,0);
  g.setXp(0);
  g.placeAt(550,330);
  const mobs=Array.from({length:8},(_,i)=>g.addMob({
    x:550+60*Math.cos(i*Math.PI/4),y:330+60*Math.sin(i*Math.PI/4),hp:1000,max:1000
  }));
  g.setWeaponRank('katana',0);
  for(let i=0;i<60 && !g.ordersNow().length;i++) g.update(.025);
  assert.ok(g.ordersNow().length);
  assert.ok(mobs.some(e=>e.knockQueue?.length));
  mobs.forEach(e=>{e.knockQueue=[];});
  g.update(.025);
  assert.ok(mobs.every(e=>!e.knockQueue?.length));
});

function oldPickup(list,referenceX,colsBetween){
 const minH=480,maxH=1650;
 const minBetweenHouses=1,targetBetweenHouses=2;
 let reachable=list.filter(h=>colsBetween(h.x,referenceX)>=minBetweenHouses);
 const preferred=reachable.filter(h=>colsBetween(h.x,referenceX)>=targetBetweenHouses&&colsBetween(h.x,referenceX)<=8);
 const pixelFiltered=(preferred.length?preferred:reachable).filter(h=>{
  const dx=Math.abs(h.x-referenceX);return dx>=minH&&dx<=maxH;
 });
 const fallback=list.filter(h=>{
  const dx=Math.abs(h.x-referenceX);
  return dx>=470&&dx<=1750&&colsBetween(h.x,referenceX)>=minBetweenHouses;
 });
 return pixelFiltered.length?pixelFiltered:fallback;
}
function oldDest(list,from,colsBetween) {
 const minH2=480,maxH2=1650,comMinH2=700;
 const reachable2=list.filter(h=>h.id!==from.id&&Math.abs(h.x-from.x)>=minH2&&Math.abs(h.x-from.x)<=maxH2&&colsBetween(h.x,from.x)>=1);
 const pool2=reachable2.length?reachable2:list.filter(h=>h.id!==from.id&&Math.abs(h.x-from.x)>=470&&Math.abs(h.x-from.x)<=1750&&colsBetween(h.x,from.x)>=1);
 const far2=pool2.filter(h=>Math.abs(h.x-from.x)>=comMinH2);
 const near2=pool2.filter(h=>Math.abs(h.x-from.x)<comMinH2);
 return {pool:pool2,far:far2,near:near2};
}
function oldTown(list,from,dist) {
 const reachable=list.filter(h=>h!==from&&dist(h,from)>=580&&dist(h,from)<=1250);
 const pool=reachable.length?reachable:list.filter(h=>h!==from&&dist(h,from)>=420&&dist(h,from)<=1600);
 const far=pool.filter(h=>dist(h,from)>=850),near=pool.filter(h=>dist(h,from)<850);
 return {pool,far,near};
}
const ids=arr=>Array.from(arr,h=>h.id);
function traceFactory(out) {
 return (a,b)=>{out.push([a,b]);return Math.floor(Math.abs(a-b)/400)};
}
function distFactory(out) {
 return (a,b)=>{out.push([a.id,b.id]);return Math.hypot(a.x-b.x,a.y-b.y)};
}
test('V0.7.2: port pickups use two-dimensional distance from current player, preserve order and input',()=>{
 const actual=api().portPickupPool;
 for(const ref of [-1500,-720,0,480,700,1650,2800])for(const y of [0,300,700]){
  for(const count of [0,1,5,16,26]){
   const list=houses.slice(0,count), player={x:ref,y};
   const before=JSON.stringify(list);
   const next=actual(list,player);
   const expected=list.filter(h=>{const d=Math.hypot(h.x-ref,h.y-y);return d>=400&&d<=1400;});
   assert.deepEqual(ids(next),ids(expected));
   assert.equal(JSON.stringify(list),before);
  }
 }
});
test('V0.7.2: destination groups obey 1500 and combined 2600 world-unit caps',()=>{
 const rules=api(), d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 for(const from of houses)for(const offset of [400,500,900,1400])for(const count of [0,1,7,16,26]){
  const player={x:from.x-offset,y:from.y},list=houses.slice(0,count),before=JSON.stringify(list);
  const expected=list.filter(h=>h.id!==from.id&&Math.abs(h.x-from.x)>=470&&d(h,from)<=1500&&offset+d(h,from)<=2600);
  const got=rules.portDestinationPools(list,from,player);
  assert.deepEqual(ids(got.pool),ids(expected));
  assert.deepEqual(ids(got.far),ids(expected.filter(h=>d(h,from)>=850)));
  assert.deepEqual(ids(got.near),ids(expected.filter(h=>d(h,from)<850)));
  for(const h of expected)assert.ok(rules.portRouteValid(from,h,player));
  assert.equal(JSON.stringify(list),before);
 }
});
test('V0.7.2: repeated rain-port deliveries produce legal, reachable orders',()=>{
 let count=0,uniqueTotal=0;
 const rules=api();
 for(let seed=1;seed<=24;seed++){
  const g=loadGame({stage:'rain-port',seed});g.start();g.stopSpawns();
  const visited=new Set();
  for(let turn=0;turn<8;turn++){
   g.setState('play');g.setElapsed(180);g.makeOrder();g.makeOrder();g.makeOrder();
   const p=g.snapshot(),orders=Array.from(g.ordersNow());
   assert.ok(orders.length,'no available delivery '+seed+':'+turn);
   assert.equal(new Set(orders.map(o=>o.from.id)).size,orders.length);
   for(const o of orders){assert.ok(rules.portRouteValid(o.from,o.to,p),JSON.stringify({seed,turn,order:o}));count++;}
   visited.add(orders[0].from.id);visited.add(orders[0].to.id);
   assert.ok(g.prepareOrder());g.atAnswer();
   for(let f=0;f<120&&g.snapshot().job;f++){
    if(g.snapshot().state==='levelup'){g.waitLevelUpCooldown(50);g.resolveLevelUps(40);}
    g.update(1/60);
   }
   assert.equal(g.snapshot().delivered,turn+1);
  }
  uniqueTotal+=visited.size;
 }
 assert.ok(count>=192);
 assert.ok(uniqueTotal>=24*9,`exploration regression: ${uniqueTotal/24} houses`);
});
test('Phase10: town destination pools preserve distance-callback order and original identity exclusion',()=>{
 const select=api().townDestinationPools;
 for(const from of houses.slice(3,9))for(const count of [0,1,4,16,26]){
  const list=houses.slice(0,count),before=[],after=[];
  const old=oldTown(list,from,distFactory(before));
  const got=select(list,from,distFactory(after));
  for(const name of ['pool','far','near'])
   assert.equal(JSON.stringify(ids(got[name])),JSON.stringify(ids(old[name])));
  assert.equal(JSON.stringify(after),JSON.stringify(before));
 }
});
for(const stage of ['bamboo-maze','hyakki-kyoto','snow-temple','spirit-ferry','yomi']){
 test(stage+' keeps three distinct, spaced routes after delivery in both world spacings',()=>{
  const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  let count=0;
  for(const spacing of ['','&spacing=1'])for(let seed=1;seed<=8;seed++){
   const g=loadGame({seed,location:{hostname:'localhost',search:'?dev=1&stageLab=1'+spacing}});
   g.startRun(stage);g.stopSpawns();
   const rules=g.env.GAME_DELIVERY_RULES;
   for(let turn=0;turn<5;turn++){
    g.setState('play');
    assert.ok(g.prepareOrder());
    const job=g.snapshot().job;
    g.atAnswer();g.update(.016);g.setState('play');g.setElapsed(150);
    g.makeOrder();g.makeOrder();g.makeOrder();
    const before=Array.from(g.ordersNow());
    g.resolve(job.ans.indexOf(job.word));
    const after=Array.from(g.ordersNow());
    assert.deepEqual(after.map(o=>[o.word.jp,o.life]),before.map(o=>[o.word.jp,o.life]));
    g.update(.016);g.setState('play');
    g.makeOrder();g.makeOrder();g.makeOrder();
    const orders=Array.from(g.ordersNow());
    assert.equal(orders.length,3);
    assert.equal(new Set(orders.flatMap(o=>[o.from.id,o.to.id])).size,6);
    for(const o of orders){
     assert.ok(rules.lateRouteValid(stage,o.from,o.to,g.snapshot(),job.to,d),stage+': '+o.from.id+' > '+o.to.id);
     assert.notEqual(o.from.id,job.to.id);
     count++;
    }
   }
   g.startRun(stage);
   assert.equal(g.snapshot().delivered,0);
   assert.ok(g.ordersNow().length>0);
  }
  assert.equal(count,240);
 });
}
test('Phase10: all RNG and order mutation remain in game.js; module loaded before main game',()=>{
 const rules=api();
 assert.ok(Object.isFrozen(rules));
 assert.doesNotMatch(moduleText,/Math\.random\s*\(|orders\.push\s*\(|localStorage|WORLD_STATE/);
 assert.match(game,/rules\.portPickupPool\(openHouses,player\)/);
 assert.match(game,/rules\.portDestinationPools\(portHousesNear\(from.x\),from,player\)/);
 assert.match(game,/GAME_DELIVERY_RULES\.townDestinationPools\(houses, from2, dist\)/);
 assert.match(game,/const dispatch = route => orders\.push\(\{\s*\.\.\.route, word: chosenWord/);
 assert.match(game,/dispatch\(\{ from:route.from,to:route.to \}\)/);
 const html=fs.readFileSync('index.html','utf8');
 assert.ok(html.includes(scriptUrl('game-delivery-rules')));
 assert.ok(html.includes(scriptUrl('game')));
 assert.ok(html.indexOf('js/game-delivery-rules.js')<html.indexOf('js/game.js'));
});
