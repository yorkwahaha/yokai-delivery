const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const AI=fs.existsSync('js/boss-ai.js')?require('../js/boss-ai.js'):{};
function fresh(index=0,final=false) {
  assert.equal(typeof AI.start,'function','new boss attack controller is missing');
  assert.equal(typeof AI.step,'function');
  return {x:0,y:0,hp:final?1400:300,max:final?1400:300,bossIndex:index,final,shield:false};
}
const player=()=>({x:180,y:0});
function run(e,p,seconds,options={}) {
  const events=[];
  for(let left=seconds;left>1e-9;){const dt=Math.min(.01,left);events.push(AI.step(e,p,dt,options));left-=dt;}
  return events;
}
test('V3 Boss AI: slam locks the original target during its warning',()=>{
  const e=fresh(),p=player();AI.start(e,p,'night-town');const {x,y,angle}=e.hazard;
  p.x=-180;p.y=180;run(e,p,.8);
  assert.equal(e.hazard.kind,'slam');assert.equal(e.hazard.phase,'telegraph');
  assert.equal(e.hazard.x,x);assert.equal(e.hazard.y,y);assert.equal(e.hazard.angle,angle);
});
test('V3 Boss AI: locked slam hits once and opens a recovery window',()=>{
  const e=fresh(),p=player();AI.start(e,p,'night-town');const hits=run(e,p,1.3).filter(r=>r.hit);
  assert.equal(hits.length,1);assert.equal(hits[0].hit.damage,20);assert.equal(e.hazard.phase,'recovery');
  assert.ok(e.hazard.duration>=1.2&&e.hazard.duration<=1.5);assert.equal(run(e,p,.9).filter(r=>r.hit).length,0);
});
test('V3 Boss AI: moving away from a locked ground strike avoids the hit',()=>{
  const e=fresh(),p=player();AI.start(e,p,'night-town');p.x=500;
  assert.equal(run(e,p,1.3).filter(r=>r.hit).length,0);
});
test('V3 Boss AI: shielding and reading pause stop attacks and timers',()=>{
  const e=fresh(),p=player();e.shield=true;run(e,p,2);assert.ok(!e.hazard);
  e.shield=false;AI.start(e,p,'night-town');const before=JSON.stringify(e);
  run(e,p,2,{paused:true});assert.equal(JSON.stringify(e),before);
  AI.step(e,p,0);assert.equal(JSON.stringify(e),before);
});
test('V3 Boss AI: second boss alternates ground strike and straight charge',()=>{
  const e=fresh(1),p=player();AI.start(e,p,'night-town');assert.equal(e.hazard.kind,'slam');
  run(e,{x:1000,y:1000},3);AI.start(e,p,'night-town');assert.equal(e.hazard.kind,'charge');
  const locked=e.hazard.angle;p.y=500;run(e,p,.9);assert.equal(e.hazard.angle,locked);
});
test('V3 Boss AI: charge uses swept wall collision and cannot cross a thin building',()=>{
  const e=fresh(1),p=player();AI.start(e,p,'night-town');run(e,{x:1000,y:1000},3);
  AI.start(e,p,'night-town');run(e,p,1.8,{blocked:(x,y)=>x>=65&&x<=75});
  assert.ok(e.x<65,`charge crossed wall at ${e.x}`);assert.equal(e.hazard.phase,'recovery');
});
test('V3 Boss AI: charge always covers the previewed warning length at coarse frame rates',()=>{
  const opts={stageId:'night-town',blocked:()=>false};
  const e=fresh(1),p=player();AI.start(e,p,opts);run(e,{x:1000,y:1000},3,opts);
  AI.start(e,p,opts);assert.equal(e.hazard.kind,'charge');
  assert.equal(e.hazard.speed,1240,'night-town charge pace');
  const previewed=e.hazard.length,startX=e.hazard.x,startY=e.hazard.y;
  assert.ok(previewed>800,'full-length night-town preview');
  // 30 fps steps previously ended the dash one frame short of the warning end.
  let left=previewed/1240+1.2,guard=0;
  while(left>1e-9&&guard++<600){const dt=Math.min(1/30,left);AI.step(e,p,dt,opts);left-=dt;}
  const covered=Math.hypot(e.x-startX,e.y-startY);
  assert.ok(Math.abs(covered-previewed)<1,`dash must reach the warning endpoint (moved ${covered.toFixed(1)} of ${previewed})`);
  assert.equal(e.hazard.phase,'recovery');
});
test('V3 Boss AI: full-health final boss has no ring and half-health unlocks one',()=>{
  const p=player(),e=fresh(3,true);const before=[];
  for(let i=0;i<4;i++){AI.start(e,p,'night-town');before.push(e.hazard.kind);run(e,{x:1000,y:1000},3);}
  assert.ok(!before.includes('ring'));
  e.hp=650;const after=[];
  for(let i=0;i<4;i++){AI.start(e,p,'night-town');after.push(e.hazard.kind);run(e,{x:1000,y:1000},3);}
  assert.ok(after.includes('ring'));
});
function ring() {
  const e=fresh(3,true);e.hp=650;const p=player();
  for(let i=0;i<5;i++){AI.start(e,p,'night-town');if(e.hazard.kind==='ring')return e;run(e,{x:1000,y:1000},3);}
  assert.fail('half-health final boss never offered a ring');
}
test('V3 Boss AI: ring has a real gap and hits an unsafe swept annulus only once',()=>{
  const safe=ring(),a=safe.hazard.gapAngle,c={x:safe.hazard.x,y:safe.hazard.y};
  const p={x:c.x+Math.cos(a)*220,y:c.y+Math.sin(a)*220};
  assert.equal(run(safe,p,2).filter(r=>r.hit).length,0);
  const unsafe=ring(),b=unsafe.hazard.gapAngle+Math.PI;
  const q={x:unsafe.hazard.x+Math.cos(b)*220,y:unsafe.hazard.y+Math.sin(b)*220};
  const hits=run(unsafe,q,2).filter(r=>r.hit);assert.equal(hits.length,1);
});
test('V3 Boss AI: tide is exclusive to the port and keeps a safe lane',()=>{
  const e=fresh(3,true),p=player();e.stageId='rain-port';const kinds=[];let tide;
  for(let i=0;i<6;i++){AI.start(e,p);kinds.push(e.hazard.kind);if(e.hazard.kind==='tide'){tide=e;break;}run(e,{x:1000,y:1000},3);}
  assert.ok(tide,'port boss must offer a tide');const h=tide.hazard;
  assert.ok(h.safeWidth>=90);const a=h.angle;
  const safe={x:h.x-Math.sin(a)*h.safeOffset,y:h.y+Math.cos(a)*h.safeOffset};
  assert.equal(run(tide,safe,2.2,{stageId:'rain-port'}).filter(r=>r.hit).length,0);
});
test('V3 Boss AI: warning, impact and recovery never overlap a second main attack',()=>{
  const e=fresh(1),p=player();AI.start(e,p,'night-town');const original=e.hazard;
  for(let i=0;i<10;i++){AI.start(e,p,'night-town');assert.equal(e.hazard,original);AI.step(e,p,.05);}
  assert.equal(e.hazard.kind,'slam');
});
const townOpts = {stageId:'night-town',nightTownC3a:true,playerWalkSpeed:230,escapeBlocked:()=>false};
function townBoss(index, extra={}) {
  return {...fresh(index,index===3),type:'boss',stageId:'night-town',officialWaveBoss:true,
    gatekeeper:index===2,trialBoss:index===2?{attacks:['slam']}:undefined,attackCd:0,...extra};
}
function untilPhase(e,p,options,dt,predicate) {
  for(let i=0;i<1500;i++) {
    const result=AI.step(e,p,dt,options);
    if(predicate(result)) return result;
  }
  assert.fail('Night Town pilot phase not reached');
}
for(const dt of [.008,.016,.030]) {
  test('C3-A gate two separately locked slams and harmless recovery '+dt,()=>{
    const e=townBoss(2),p=player();
    AI.start(e,p,townOpts);const h=e.hazard;
    assert.equal(h.nightTownBeat,1);assert.equal(h.duration,1.1);
    untilPhase(e,p,townOpts,dt,()=>h.phase==='active');
    assert.equal(AI.step(e,p,dt,townOpts).hit.damage,20);
    untilPhase(e,p,townOpts,dt,()=>h.phase==='recovery');
    assert.equal(h.duration,.35);p.x=220;p.y=60;
    untilPhase(e,p,townOpts,dt,()=>h.nightTownBeat===2);
    assert.deepEqual([h.x,h.y,h.duration,h.phase,h.hit],[220,60,1.1,'telegraph',false]);
    p.x=400;
    untilPhase(e,p,townOpts,dt,()=>h.phase==='active');
    assert.equal(AI.step(e,p,dt,townOpts).hit,null);
    p.x=220;
    assert.equal(AI.step(e,p,dt,townOpts).hit.damage,20);
    assert.equal(AI.step(e,p,dt,townOpts).hit,null);
    untilPhase(e,p,townOpts,dt,()=>h.phase==='recovery');
    assert.equal(h.duration,1.65);
    assert.equal(run(e,p,1.5,townOpts).filter(r=>r.hit).length,0);
  });
}
test('C3-A gate extends a real walking exit but skips a sealed second strike',()=>{
  for(const [speed,blocked,expected] of [[150,()=>false,1.3],[230,(x,y,r)=>Math.abs(x-180)+r>50||Math.abs(y)+r>50,null]]) {
    const e=townBoss(2),p=player(),opts={...townOpts,playerWalkSpeed:speed,escapeBlocked:blocked};
    AI.start(e,p,opts);const h=e.hazard;
    untilPhase(e,p,opts,.016,()=>h.nightTownBeat===2);
    if(expected===null) {
      assert.equal(h.phase,'recovery');assert.equal(h.nightTownBeatSkipped,true);
      assert.equal(h.duration,1.3);assert.equal(run(e,p,1.2,opts).filter(r=>r.hit).length,0);
    } else {assert.equal(h.phase,'telegraph');assert.equal(h.duration,expected);}
  }
});
test('C3-A final charge stops at wall, then turns once without moving or hitting',()=>{
  const e=townBoss(3,{_attackStep:1,hp:700}),p=player();
  const opts={...townOpts,blocked:x=>x>=100,bossVisualFootOffsetY:0};
  AI.start(e,p,opts);const h=e.hazard;
  assert.equal(h.kind,'charge');assert.equal(h.length,96);
  p.x=250;p.y=250;
  untilPhase(e,p,opts,.016,()=>h.phase==='recovery');
  assert.equal(h.duration,1.8);assert.ok(e.x<100);
  const x=e.x,y=e.y; p.x=-120;p.y=0;
  assert.equal(run(e,p,.65,opts).filter(r=>r.hit).length,0);
  assert.equal(h.nightTownTurned,true);assert.ok(Math.cos(e.faceAng)<0);
  const angle=e.faceAng;p.x=300;p.y=200;
  assert.equal(run(e,p,.7,opts).filter(r=>r.hit).length,0);
  assert.deepEqual([e.x,e.y,e.faceAng],[x,y,angle]);
});
test('C3-A pilot excludes regular play, other waves, clones, summons and other stages',()=>{
  const cases=[[2,{},false],[0,{},true],[1,{},true],[2,{isClone:true},true],[2,{summon:true},true],[2,{officialWaveBoss:false},true],[2,{stageId:'rain-port'},true]];
  for(const [index,fields,flag] of cases) {
    const e=townBoss(index,fields);
    AI.start(e,player(),{...townOpts,nightTownC3a:flag});
    assert.ok(!e.hazard.nightTownC3a);
  }
});
test('C3-A gate reading pause freezes the inter-beat interval',()=>{
  const e=townBoss(2),p=player();AI.start(e,p,townOpts);
  untilPhase(e,p,townOpts,.016,()=>e.hazard.phase==='recovery');
  const before=JSON.stringify(e);
  assert.equal(run(e,p,1,{...townOpts,paused:true}).filter(r=>r.hit).length,0);
  assert.equal(JSON.stringify(e),before);
});
test('V3 Boss AI: a defeated boss cannot start or finish an attack',()=>{
  const e=fresh(),p=player();e.hp=0;
  AI.step(e,p,.05);assert.ok(!e.hazard);
  e.hp=300;AI.start(e,p);e.hp=0;
  assert.equal(run(e,p,2).filter(r=>r.hit).length,0);
});
