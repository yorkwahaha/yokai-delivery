const test = require('node:test');
const assert = require('node:assert/strict');
const wave = require('../js/boss-harbor-tsunami.js');
const ai = require('../js/boss-ai.js');
const view = {x0:0,x1:800,y0:0,y1:600};
const building = {x0:200,x1:320,y0:200,y1:340};

test('V0.7.1 atlas crop partition preserves dry shelters, feather alpha and continuous coverage',()=>{
 const strip={x0:-100,x1:400,y0:-200,y1:400};
 for(const cuts of [[],[{x0:-148,x1:448,y0:50,y1:180}],[{x0:40,x1:120,y0:50,y1:180},{x0:90,x1:280,y0:100,y1:240}]]){
  const rows=wave.cropBands(strip,cuts);assert.ok(rows&&rows.length<=256);
  for(let x=-97.5;x<400;x+=5)for(let y=-197.5;y<400;y+=5){
   const d=Math.min(Infinity,...cuts.map(r=>Math.max(r.x0-x,x-r.x1,r.y0-y,y-r.y1,0)));
   const wanted=d===0?0:d<=6?.18:d<=12?.42:d<=18?.67:d<=24?.87:1;
   const at=rows.filter(r=>x>=r.x0&&x<r.x1&&y>=r.y0&&y<r.y1);
   assert.equal(at.length,wanted?1:0,'no gaps or overlaps');
   if(wanted)assert.equal(at[0].alpha,wanted);
  }
 }
 assert.equal(wave.cropBands(strip,Array.from({length:13},()=>({x0:0,x1:1,y0:0,y1:1}))),null);
});
test('all four directions protect only the downstream side',()=>{
  const downstream={right:{x:360,y:270},left:{x:160,y:270},down:{x:260,y:380},up:{x:260,y:160}};
  const opposite={right:'left',left:'right',up:'down',down:'up'};
  for(const dir of wave.DIRECTIONS){
    assert.equal(wave.shelter(dir,downstream[dir],18,[building]),true);
    assert.equal(wave.shelter(dir,downstream[opposite[dir]],18,[building]),false);
  }
});
test('full disk must fit in wake; downstream lane extends without a distance cap',()=>{
  assert.equal(wave.shelter('right',{x:350,y:205},18,[building]),false);
  assert.equal(wave.shelter('right',{x:325,y:270},18,[building]),false);
  assert.equal(wave.shelter('right',{x:610,y:270},18,[building]),true);
  assert.equal(wave.shelter('right',{x:610,y:270},18,[building],260),false);
  assert.equal(wave.shelter('right',{x:360,y:270},18,[{x0:1}]),false);
});
test('cast snapshots terrain and world-space view',()=>{
  const r={...building}, v={...view};
  const h=wave.create('right',v,[r]);
  r.x1=700;v.x0=1000;
  assert.equal(h.buildings[0].x1,320);
  assert.equal(h.from,-120);
});
test('telegraph harmless, exposed player hit once across a large frame',()=>{
  const h=wave.create('right',view,[building]);
  const p={x:500,y:80};
  let sweeps=0;
  assert.equal(wave.advance(h,2.7,p,()=>sweeps++).hit,false);
  assert.equal(sweeps,0);
  assert.equal(wave.advance(h,1.2,p,()=>sweeps++).hit,true);
  assert.equal(wave.advance(h,10,p,()=>sweeps++).hit,false);
  assert.equal(h.phase,'done');
  assert.ok(sweeps>0);
});
test('sheltered player survives complete sweep; exposed gem callback sees contact',()=>{
  const h=wave.create('right',view,[building]);
  const p={x:360,y:270}, gem={x:450,y:80};
  let swept=false;
  const r=wave.advance(h,10,p,s=>{swept ||= wave.contact(s,gem);});
  assert.equal(r.hit,false);
  assert.equal(r.finished,true);
  assert.equal(swept,true);
});
test('sweep works in every direction even at low FPS',()=>{
  for(const d of wave.DIRECTIONS){
    const h=wave.create(d,view,[]);
    assert.equal(wave.advance(h,10,{x:400,y:300}).hit,true);
  }
});
test('reachable shelter required; blocked or empty layouts skip cast',()=>{
  const blocked=(x,y,r=18,fx=x,fy=y)=>{
    if(x-r<0||x+r>800||y-r<0||y+r>600)return true;
    const dx=Math.max(building.x0-Math.max(x,fx),Math.min(x,fx)-building.x1,0);
    const dy=Math.max(building.y0-Math.max(y,fy),Math.min(y,fy)-building.y1,0);
    return Math.hypot(dx,dy)<r;
  };
  const p={x:400,y:270};
  const options={escapeBlocked:blocked,playerWalkSpeed:230};
  const h=wave.plan(p,view,[building],options,ai.walkingExit,()=>0);
  assert.equal(h.direction,'right');
  assert.ok(h.escapePoint);
  assert.equal(wave.plan(p,view,[building],{...options,escapeBlocked:()=>true},ai.walkingExit,()=>0),null);
  assert.equal(wave.plan(p,view,[],options,ai.walkingExit,()=>0),null);
});
test('sweep contacts only exposed ordinary mobs and XP once, preserving bosses and shelter',()=>{
  const h=wave.create('right',view,[building]);
  const exposed={type:'ghost',hp:40,x:500,y:80};
  const boss={type:'boss',hp:500,x:500,y:80};
  const hidden={type:'runner',hp:30,x:360,y:270};
  const dead={type:'ghost',hp:0,x:500,y:80};
  const gem={x:500,y:80,v:3};
  const hiddenGem={x:360,y:270,v:2};
  const washed=[],losses=[];
  const handlers={onMob:(m,d)=>washed.push([m,d]),onGem:(g,d)=>losses.push([g,d])};
  wave.advance(h,10,{x:360,y:270},s=>{
    wave.sweepEntities(s,[exposed,boss,hidden,dead],[gem,hiddenGem],handlers);
    wave.sweepEntities(s,[exposed,boss,hidden,dead],[gem,hiddenGem],handlers);
  });
  assert.deepEqual(washed,[[exposed,{x:1,y:0}]]);
  assert.deepEqual(losses,[[gem,{x:1,y:0}]]);
});
test('painted wake matches the collision wake in all four directions',()=>{
  for(const d of wave.DIRECTIONS){
    const h=wave.create(d,view,[building]);
    const r=wave.shadowRects(h)[0];
    assert.equal(wave.shelter(d,{x:(r.x0+r.x1)/2,y:(r.y0+r.y1)/2},18,[building]),true);
  }
});
test('safe hint matches player center and warning beeps at most three times',()=>{
  for(const d of wave.DIRECTIONS){
    const h=wave.create(d,view,[building]);const r=wave.safeRects(h)[0];
    for(const p of [{x:r.x0,y:r.y0},{x:r.x1,y:r.y1}])assert.equal(wave.shelter(d,p,18,[building]),true);
    assert.equal(wave.warningPulse(h),0);assert.equal(wave.warningPulse(h),null);
    h.t=.9;assert.equal(wave.warningPulse(h),1);h.t=1.8;assert.equal(wave.warningPulse(h),2);
    h.phase='active';assert.equal(wave.warningPulse(h),null);
  }
});
test('full-span cast covers lateral camera motion and paints downstream to the sweep boundary',()=>{
  for(const d of wave.DIRECTIONS){
    const h=wave.create(d,view,[building],{fullSpan:true});
    const r=wave.shadowRects(h)[0];
    const p=d==='right'?{x:r.x1-22,y:270}:d==='left'?{x:r.x0+22,y:270}:d==='down'?{x:260,y:r.y1-22}:{x:260,y:r.y0+22};
    assert.equal(wave.shelter(d,p,18,[building]),true);
    const exposed=d==='right'||d==='left'?{x:400,y:1500}:{x:1500,y:300};
    assert.equal(wave.advance(h,10,exposed).hit,true);
  }
});
test('horizontal wake compensates for tilt without changing the building footprint',()=>{
  const h=wave.create('right',view,[building],{shadowTilt:.6});
  assert.deepEqual(h.buildings[0],building);
  assert.ok(h.wakeBuildings[0].y0<building.y0);
  assert.ok(h.wakeBuildings[0].y1>building.y1);
  assert.equal(wave.shelter('right',{x:430,y:190},18,h.wakeBuildings),true);
  assert.equal(wave.advance(h,10,{x:430,y:190}).hit,false);
  const vertical=wave.create('down',view,[building],{shadowTilt:.6});
  assert.deepEqual(vertical.wakeBuildings,vertical.buildings);
});
test('offscreen buildings cannot shelter or carve phantom lanes in any direction',()=>{
  const outside={right:{x0:-110,x1:-10,y0:40,y1:140},left:{x0:810,x1:910,y0:40,y1:140},
    down:{x0:40,x1:140,y0:-110,y1:-10},up:{x0:40,x1:140,y0:610,y1:710}};
  for(const d of wave.DIRECTIONS){
    const h=wave.create(d,view,[building,outside[d]],{margin:500,fullSpan:true,shadowTilt:.6});
    assert.deepEqual(h.buildings,[building]);
    assert.equal(wave.shadowRects(h).length,1);
    const p=d==='left'||d==='right'?{x:400,y:90}:{x:90,y:400};
    assert.equal(wave.advance(h,10,p).hit,true);
  }
});
test('partially visible footprint remains eligible; fully offscreen layout cannot start a cast',()=>{
  const edge={x0:-40,x1:40,y0:40,y1:140},outside={x0:-100,x1:-1,y0:40,y1:140};
  const h=wave.create('right',view,[edge,outside]);
  assert.deepEqual(h.buildings,[edge]);
  let searches=0;
  assert.equal(wave.plan({x:400,y:90},view,[outside],{config:{margin:500}},()=>{searches++;return {x:400,y:90};},()=>0),null);
  assert.equal(searches,0);
});
test('safe-lane tide moves continuously through fade without modifying collision progress',()=>{
  for(const duration of [.32,.82,1.65]){
    const h={phase:'active',progress:280,t:1,duration:1};
    const start=wave.tidePresentation(h);
    h.phase='recovery';h.t=0;h.duration=duration;
    assert.equal(wave.tidePresentation(h).front,start.front);
    const samples=[0,.25,.5,.75,1].map(u=>{h.t=u*Math.min(.8,duration);return wave.tidePresentation(h);});
    for(let i=1;i<samples.length;i++){
      assert.ok(samples[i].front>samples[i-1].front);
      assert.ok(samples[i].alpha<samples[i-1].alpha);
    }
    assert.equal(samples[4].front,start.front+280);
    assert.equal(samples[4].alpha,0);
    assert.equal(h.progress,280);
  }
});
test('chase starts outside the viewport, extends 1.25 widths beyond launch player, no house wake (M6-03-R3)',()=>{
  const p={x:400,y:270}, road={minY:0,maxY:600}, opts={escapeBlocked:()=>false,playerWalkSpeed:230};
  for(const [random,dir] of [[()=>0,'right'],[()=>.99,'left']]){
    const h=wave.planChase(p,view,road,opts,ai.walkingExit,random);
    assert.equal(h.kind,'harborChase');assert.equal(h.direction,dir);
    assert.equal(h.distance,1000);assert.ok(Math.abs(h.speed-299)<1e-8); // 800-wide view x1.25; 230x1.30
    assert.equal(h.from,dir==='right'?-48:-848);assert.equal(h.fullSpan,true);
    assert.equal(h.warning,1.8);assert.deepEqual(wave.shadowRects(h),[]);
    assert.equal(wave.advance(h,1,p).hit,false);
    assert.equal(wave.advance(h,10,p).hit,true);
    assert.equal(wave.advance(h,10,p).hit,false);
  }
});
test('chase scales to current speed, gives early runners a lead and skips if no legal exit',()=>{
  const p={x:400,y:270},road={minY:0,maxY:600};
  const h=wave.planChase(p,view,road,{escapeBlocked:(x,y,r,from=x)=>x>from,playerWalkSpeed:230},ai.walkingExit,()=>0);
  assert.equal(h.direction,'left');
  assert.equal(wave.planChase(p,view,road,{escapeBlocked:()=>true},ai.walkingExit,()=>0),null);
  const q={...p};let hit=false;
  for(let t=0;t<12;t+=.025){q.x-=230*.025;hit=wave.advance(h,.025,q).hit||hit;}
  assert.equal(hit,false);assert.equal(h.phase,'done'); // early running from offscreen earns a lead
  const fast=wave.planChase(p,view,road,{escapeBlocked:()=>false,playerWalkSpeed:310},ai.walkingExit,()=>0);
  assert.ok(Math.abs(fast.speed-403)<1e-8); // 310 x 1.30
  const runner={...p};let struck=false;
  for(let t=0;t<12;t+=.025){
    const sp=fast.phase==='active'&&fast.t<.22?780:310;
    runner.x+=sp*.025;struck=wave.advance(fast,.025,runner).hit||struck;
  }
  assert.equal(struck,false);assert.equal(fast.phase,'done');
});
test('chase uses release viewport and permits at most two spaced contacts, even outside road Y',()=>{
  const p={x:400,y:270},road={minY:0,maxY:600},opts={escapeBlocked:()=>false,playerWalkSpeed:230};
  for(const [rng,dir] of [[()=>0,1],[()=>.99,-1]]){
    const h=wave.planChase(p,view,road,opts,ai.walkingExit,rng);
    const shifted={x0:100,x1:900,y0:0,y1:600};
    wave.advance(h,1.8,p,()=>{},shifted);
    assert.equal(h.front,dir===1?52:-948);
    const hits=[];
    for(let i=0;i<160&&h.phase==='active';i++){
      const q={x:dir*(h.front+3),y:900,inv:i<4?1:0};
      if(wave.advance(h,.025,q).hit)hits.push(h.t);
    }
    assert.equal(hits.length,2);assert.ok(hits[1]-hits[0]>=1.05-1e-8);
    assert.equal(h.hitCount,2);
  }
});
test('harbor attacks reuse first-stage knock magnitude and wave travel direction',()=>{
  const boss={x:0,y:0,faceAng:0},p={x:30,y:40};
  assert.deepEqual(wave.harborKnock(null,boss,p,10),{dx:.6,dy:.8,remaining:90,duration:.22});
  assert.equal(wave.harborKnock({kind:'rainVortex',x:30,y:20},boss,p,16).dy,1);
  assert.ok(wave.harborKnock({kind:'tide'},boss,p,18,{angle:Math.PI}).dx<-.99);
  assert.equal(wave.harborKnock({knock:{dx:1,dy:0,remaining:180,duration:.25}},boss,p,24).remaining,180);
});
test('invalid geometry or timing rejected',()=>{
  assert.equal(wave.create('diagonal',view,[]),null);
  assert.equal(wave.create('right',{...view,x1:0},[]),null);
  assert.equal(wave.create('right',view,[],{speed:0}),null);
});
