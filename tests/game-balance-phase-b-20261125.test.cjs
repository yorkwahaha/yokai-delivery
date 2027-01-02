'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {loadGame,runTrial,layouts} = require('../tools/measure-first-four-phase-b.cjs');

function measure(game,id,rank,layout,mutations=[]){
  return runTrial(game,id,rank,layouts.find(value=>value.id===layout),117,{mutations});
}

test('Lv5 needles recover close and middle boss damage with eight radial and two focused shots',()=>{
  const game=loadGame();
  for(const layout of ['boss-100','boss-100-side','boss-100-rear','boss-100-moving','boss-220-moving']){
    const before=measure(game,'needle',4,layout);
    const after=measure(game,'needle',5,layout);
    assert.ok(after.dps>=before.dps,layout);
    assert.equal(after.projectiles,10,layout);
    assert.ok(after.events.fire >= 10 && after.events.fire % 10 <= 9,layout);
  }
  assert.ok(measure(game,'needle',5,'crowd-80').dps>185);
  assert.ok(measure(game,'needle',5,'boss-390').dps>0);
});

test('Lv5 return needles keep the original two-leg per-target damage budget',()=>{
  const game=loadGame();
  // Preserve this pre-HD unit-coordinate benchmark, and check the live .60 projection too.
  game.env.VIEWPORT.tiltScale=()=>1;
  assert.equal(measure(loadGame(),'needle',5,'boss-100',['mut_return']).dps,12.883);
  const result=measure(game,'needle',5,'boss-100',['mut_return']);
  assert.equal(result.dps,14.563);
});

test('Lv5 ofuda recovers short-range direct boss damage without multiplying splash or secondary blasts',()=>{
  const game=loadGame();
  const near=measure(game,'boom',5,'boss-100');
  assert.ok(near.dps>=measure(game,'boom',4,'boss-100').dps);
  assert.equal(near.attachments,14);
  assert.equal(near.projectiles,2);
  assert.equal(measure(game,'boom',5,'boss-220').dps,5.6);
  assert.equal(measure(game,'boom',5,'crowd-80').dps,228.7);
  const crowd=measure(game,'boom',5,'boss-crowd-80');
  assert.ok(Math.abs(crowd.dps-crowd.firstTargetDps-126)<1e-9);
  const split=measure(game,'boom',5,'boss-100',['mut_splitblast']);
  assert.ok(Math.abs((split.dps-near.dps)-2.8)<1e-9);
});
