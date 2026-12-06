const test = require('node:test');
const assert = require('node:assert/strict');
const { nearest, squaredDistance } = require('../js/combat-targeting.js');

test('nearest targeting matches stable distance ordering without sorting the source', () => {
  const enemies = [{ x: 11, y: 0, hp: 10 }, { x: 3, y: 4, hp: 0 },
    { x: -5, y: 0, hp: 10 }, { x: 5, y: 0, hp: 10 }];
  const before = [...enemies];
  assert.equal(squaredDistance({x:0,y:0},enemies[1]),25);
  assert.strictEqual(nearest(enemies,{x:0,y:0},e=>e.hp>0),enemies[2]);
  assert.deepEqual(enemies,before);
  assert.equal(nearest(enemies,{x:0,y:0},()=>false),null);
});

test('eligible fight targets take priority over living spectators and spectators remain fallback targets', () => {
  const player={x:0,y:0};
  const watcher={x:25,y:0,oniSpectator:{},hp:10}, boss={x:120,y:0,type:"boss",hp:100};
  assert.equal(nearest([watcher,boss],player,e=>e.hp>0),boss);
  assert.equal(nearest([watcher,boss],player,e=>e.hp>0 && e.x<80),watcher);
  boss.hp=0;
  assert.equal(nearest([watcher,boss],player,e=>e.hp>0),watcher);
});
