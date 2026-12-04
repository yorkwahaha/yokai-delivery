"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {frame}=require("../js/game-enemy-spacing");
const player={x:0,y:0};

test("D2.4 spacing reduces dense overlaps with bounded work and no wall/contact crossing",()=>{
  for (const seed of [1201,2524]) {
    let state=seed;
    const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32);
    const wave=Array.from({length:110},(_,i)=>({x:34+random()*60,y:(random()-.5)*75,
      hp:100,type:i%10===0 ? "tank" : "ghost"}));
    const count=()=>wave.reduce((sum,e,i)=>sum+wave.slice(0,i).filter(other=>Math.hypot(e.x-other.x,e.y-other.y)<12).length,0);
    const before=count(),start=performance.now();
    for(let i=0;i<120;i++){
      const apply=frame(wave);
      for(const e of wave){
        const radius=e.type==="tank" ? 34 : 25;
        const wasNear=Math.hypot(e.x,e.y)<radius;
        apply(e,player,(x)=>x>114,1/60);
        assert.ok(e.x<=114);
        assert.equal(Math.hypot(e.x,e.y)<radius,wasNear);
      }
    }
    const after=count();
    console.log(JSON.stringify({seed,count:110,before,after,msPerFrame:(performance.now()-start)/120}));
    assert.ok(after<before*.35);
  }
});

test("boss remains an obstacle but spacing leaves boss, reveal and immune actors in place",()=>{
  const wave=[{type:"boss"},{type:"ghost",revealT:1},{type:"tank",displacementImmune:true},{type:"ghost"}]
    .map(e=>({hp:100,x:60,y:40,...e}));
  const apply=frame(wave);
  for(const e of wave)apply(e,player,()=>false,1/60);
  assert.ok(wave.slice(0,3).every(e=>e.x===60 && e.y===40));
  assert.notDeepEqual([wave[3].x,wave[3].y],[60,40]);
});
