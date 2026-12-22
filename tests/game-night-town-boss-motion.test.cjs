'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const gate=require('../js/dev-mode.js');

const base='dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1';
const direct=base+'&bossLab=1&bossWave=4';
const full=base+'&c3aRun=1';
const newMoves=direct+'&oniMoves=1';
const r3=newMoves+'&c3b=2&oniDuel=1&oniR3=1';
const r4=newMoves+'&c3b=2&oniDuel=1&oniR4=1';
const r41=r4+'&oniR41=1';

test('C3-B3 is isolated to R4.1 and dedicated views only load their own art',()=>{
  assert.equal(gate.nightTownOniB3(loc(r41)),null);
  assert.equal(gate.nightTownOniB3(loc(r41+'&oniB3=all','student.invalid')),null);
  assert.equal(gate.nightTownOniB3(loc(r4+'&oniB3=cleave')),null);
  assert.equal(gate.nightTownOniB3(loc(r41+'&oniB3=cleave')),'cleave');
  const s=scene(r41+'&oniB3=cleave');
  s.pilot.sync(s.e,0,'v2');
  assert.equal(s.requests.filter(src=>src.includes('__c3b3-')).length,1);
  const atlas=s.images.find(img=>img.url.endsWith('__c3b3-cleave.webp'));
  Object.assign(atlas,{naturalWidth:2048,naturalHeight:1024});
  s.env.document={createElement:()=>({getContext:()=>({drawImage(){},
    getImageData:()=>({data:new Uint8Array(2048*1024*4).fill(255)})})})};
  atlas.onload();
  const expected={telegraph:[.58,13],active:[.11,16],recovery:[.34,25]};
  for(const [phase,[duration,cell]] of Object.entries(expected)) {
    const hazard={kind:'oniBasic',phase,t:duration,duration,move:{halfAngle:.28}};
    s.e.hazard=hazard;
    const f=s.pilot.frame(s.e,9);
    assert.equal(f.img,atlas);
    assert.equal(f.row*8+f.col,cell);
    assert.equal(s.e.hazard,hazard);
    assert.equal(hazard.duration,duration);
  }
  assert.equal(s.pilot.b3PreviewStatus().cleave,'ready');
});
const loc=(query,host='127.0.0.1')=>({hostname:host,search:'?'+query});
function scene(query=direct,host='127.0.0.1') {
  const requests=[], images=[];
  class Image {constructor(){images.push(this);} set src(v){this.url=v;requests.push(v);} }
  const env={Image,URLSearchParams,location:loc(query,host)};
  env.window=env;
  vm.createContext(env);
  for(const name of ['dev-mode','game-combat-math','c3a-v2-signature','boss-ai','night-town-boss-motion'])
    vm.runInContext(fs.readFileSync(require.resolve('../js/'+name+'.js'),'utf8'),env,{filename:name});
  const e={type:'boss',bossIndex:3,stageId:'night-town',final:true,officialWaveBoss:true,
    trialBoss:{id:'night-town-oni'},x:0,y:0,hp:100,max:100,attackCd:0};
  const opts={stageId:e.stageId,c3aBossVersion:'v2',escapeBlocked:()=>false, bossVisualFootOffsetY:44/.6};
  const p={x:150,y:44/.6}, pilot=env.NIGHT_TOWN_BOSS_MOTION;
  let now=0;
  const tick=(dt=.01)=>{
    now+=dt;
    const event=env.BOSS_AI.step(e,p,dt,opts);
    pilot?.sync(e,now,opts.c3aBossVersion);
    return {event,f:pilot?.pose(e,now),x:e.x,y:e.y,now};
  };
  return {env,e,p,opts,tick,requests,images,pilot};
}
test('motion loads only through the explicit loopback V2 Night Town final or full run',()=>{
  for(const query of [direct,full]) for(const host of ['localhost','127.0.0.1','::1'])
    assert.equal(gate.nightTownBossMotion(loc(query,host)),true);
  for(const query of [direct.replace('dev=1','dev=0'),direct.replace('stageLab=1','stageLab=0'),
    direct.replace('night-town','rain-port'),direct.replace('Wave=4','Wave=3'),base,
    direct.replace('bossMotion=1',''),full.replace('c3a=v2','c3a=1'),full+'&bossLab=1',direct+'&skillLab=1'])
    assert.equal(scene(query).pilot,undefined,query);
  assert.equal(scene(direct,'school.example').pilot,undefined);
  const s=scene(full);
  for(const fields of [{bossIndex:0},{final:false},{isClone:true},{isSummon:true},{stageId:'yomi'},{officialWaveBoss:false}])
    s.pilot.sync({...s.e,...fields},0,'v2');
  s.pilot.sync(s.e,0,'1');
  assert.equal(s.requests.length,0);
  s.e.shield=true;
  const seal=s.tick();
  assert.equal(seal.event.started,false); assert.equal(seal.f,null);
  assert.equal(s.requests.length,1);
  s.e.shield=false;
  s.pilot.sync(s.e,.1,'v2');
  assert.equal(s.pilot.frame(s.e,.1),null);
  Object.assign(s.pilot.image,{naturalWidth:2048,naturalHeight:256});
  assert.equal(s.pilot.frame(s.e,.1),null);
  s.pilot.image.naturalHeight=2048;
  assert.equal(s.pilot.frame(s.e,.1).state,'idle');
  assert.equal(s.requests.length,1);
});

function cast(hp) {
  const s=scene(), control=scene();
  s.e.hp=control.e.hp=hp;
  const frames=[];
  for(let i=0;i<800;i++) {
    const sample=s.tick(), ref=control.env.BOSS_AI.step(control.e,control.p,.01,control.opts);
    const h=s.e.hazard;
    assert.deepEqual([sample.x,sample.y,sample.event.hit?.damage,h?.phase,h?.index,h?.hit],
      [control.e.x,control.e.y,ref.hit?.damage,control.e.hazard?.phase,control.e.hazard?.index,control.e.hazard?.hit]);
    frames.push({state:sample.f?.state,col:sample.f?.col,move:h?.moves[h.index]?.type,
      hit:sample.event.hit?.kind,x:sample.x,y:sample.y,phase:h?.phase,targetX:h?.marks[0]?.x});
    if(sample.event.finished) return frames;
  }
  assert.fail('cast timeout');
}

test('R3 exhausted frames stay in the populated recovery cells for all 2.5 seconds',()=>{
  const s=scene(r3);
  s.pilot.sync(s.e,0,'v2');
  Object.assign(s.pilot.image,{naturalWidth:2048,naturalHeight:2048});
  const cells=new Set();
  for(let i=0;i<150;i++) {
    s.e.hazard={kind:'oniExhausted',phase:'recovery',t:i/60,duration:2.5,angle:0};
    const f=s.pilot.frame(s.e,i/60);
    assert.equal(f.state,'exhausted');
    assert.equal(f.row,3);
    assert.ok(f.col>=0 && f.col<3,`transparent recovery cell at frame ${i}`);
    cells.add(f.col);
  }
  assert.deepEqual([...cells],[0,1,2]);
  s.e.hazard={kind:'oniDown',t:5,duration:7};
  const down=s.pilot.frame(s.e,5);
  assert.deepEqual([down.state,down.row,down.col],['down',6,2]);
});

test('R4 times two real recovery atlases independently, falls back for missing media and prioritizes pillar break',()=>{
  const s=scene(r4);
  s.pilot.sync(s.e,0,'v2');
  Object.assign(s.pilot.image,{naturalWidth:2048,naturalHeight:2048});
  const tired={naturalWidth:2048,naturalHeight:1280}, down={naturalWidth:2048,naturalHeight:1536};
  s.env.ART={night_town_oni_r4_exhausted:tired,night_town_oni_r4_down:down};
  const read=(kind,t,duration)=>{
    s.e.hazard={kind,t,duration,angle:0};
    const f=s.pilot.frame(s.e,999);
    return [f.img,f.row*8+f.col];
  };
  assert.deepEqual(read('oniExhausted',0,2.5),[tired,0]);
  assert.deepEqual(read('oniExhausted',.45,2.5),[tired,8]);
  assert.deepEqual(read('oniExhausted',2.5,2.5),[tired,33]);
  s.e.c3aPhaseEntered=true;
  s.e.flash=.12;
  s.pilot.sync(s.e,4,'v2');
  assert.deepEqual(read('oniDown',0,7),[down,0]);
  assert.deepEqual(read('oniDown',.75,7),[down,16]);
  assert.deepEqual(read('oniDown',7,7),[down,47]);
  assert.equal(s.pilot.phaseAura(s.e,4.3),0);
  down.naturalHeight=0;
  assert.deepEqual(read('oniDown',6,7),[s.pilot.image,50]);
  tired.naturalWidth=0;
  assert.deepEqual(read('oniExhausted',2.49,2.5),[s.pilot.image,26]);
});

test('R4.1 preview atlases are absent on disk: status reports missing and poses fall back',()=>{
  const base=scene(r41);
  base.pilot.sync(base.e,0,'v2');
  assert.ok(base.requests.every(path=>!path.includes('__c3b-')));
  const s=scene(r41+'&oniRecoveryArt=1');
  s.pilot.sync(s.e,0,'v2');
  assert.equal(s.requests.some(path=>path.includes('__c3b-smash-exhausted')||path.includes('__c3b-pillar-break')),false);
  assert.equal(s.pilot.recoveryPreviewStatus().exhausted,'missing');
  assert.equal(s.pilot.recoveryPreviewStatus().down,'missing');
  Object.assign(s.pilot.image,{naturalWidth:2048,naturalHeight:2048});
  s.e.hazard={kind:'oniDown',t:1,duration:7,angle:0};
  const down=s.pilot.frame(s.e,1);
  assert.deepEqual([down.state,down.row,down.col],['down',6,2]);
  assert.deepEqual(s.e.hazard,{kind:'oniDown',t:1,duration:7,angle:0});
  s.e.hazard={kind:'oniExhausted',phase:'recovery',t:1,duration:2.5,angle:0};
  const tired=s.pilot.frame(s.e,1);
  assert.equal(tired.state,'exhausted');
  assert.equal(tired.row,3);
});
test('official and DEV instances request only existing canonical atlases and render leap/down poses',()=>{
  const s=scene(newMoves);
  s.pilot.sync(s.e,0,'v2');
  assert.ok(s.env.createNightTownBossMotion,'factory exposed on window');
  const beforeOfficial=s.images.length;
  const official=s.env.createNightTownBossMotion(true);
  official.sync(s.e,0,'v2');
  const officialImages=s.images.slice(beforeOfficial);
  assert.ok(s.requests.length>=6, s.requests.join(','));
  for(const u of new Set(s.requests)) assert.ok(fs.existsSync(u.split('?')[0]),'missing atlas file: '+u);
  Object.assign(official.image,{naturalWidth:2048,naturalHeight:2048});
  const pursuit=officialImages.find(img=>img.url.endsWith('__pursuit.webp'));
  assert.ok(pursuit,'pursuit atlas requested');
  Object.assign(pursuit,{naturalWidth:1024,naturalHeight:768});
  s.e.hazard={kind:'c3aSignature',moves:[{type:'oni-leap'}],index:0,phase:'air',t:.3,duration:.6,angle:0};
  const leap=official.frame(s.e,.3);
  assert.equal(leap.state,'air_leap');
  assert.equal(leap.img,pursuit);
  const downAtlas=officialImages.find(img=>img.url.endsWith('__c3b3-down.webp'));
  assert.ok(downAtlas,'c3b3 down atlas requested');
  Object.assign(downAtlas,{naturalWidth:2048,naturalHeight:2304});
  s.env.document={createElement:()=>({getContext:()=>({drawImage(){},
    getImageData:()=>({data:new Uint8Array(2048*2304*4).fill(255)})})})};
  downAtlas.onload();
  assert.equal(official.b3PreviewStatus().down,'ready');
  s.e.hazard={kind:'oniDown',t:1,duration:7,angle:0};
  const down=official.frame(s.e,1);
  assert.equal(down.state,'down');
  assert.equal(down.img,downAtlas);
});
test('full HP body rush enters column zero, moves only in the active window and plants its foot on recovery',()=>{
  const frames=cast(100);
  assert.deepEqual([...new Set(frames.map(f=>f.state))],['windup_dash','dash','recover_dash','idle']);
  assert.deepEqual([...new Set(frames.filter(f=>f.state==='windup_dash').map(f=>f.col))],[0,1,2,3]);
  assert.equal(frames.find(f=>f.state==='dash').col,0);
  assert.ok(frames.filter(f=>f.state==='windup_dash').every(f=>f.x===0));
  const stop=frames.find(f=>f.state==='recover_dash');
  assert.ok(stop.x>150); assert.equal(stop.col,0);
  assert.ok(frames.filter(f=>f.state==='recover_dash').every(f=>f.x===stop.x && f.y===stop.y));
  assert.equal(frames.filter(f=>f.hit==='body-rush').length,1);
});
test('half HP uses dash, native locked pound, and original three blades; landing is slam column zero',()=>{
  const frames=cast(50);
  assert.deepEqual([...new Set(frames.map(f=>f.move).filter(Boolean))],['body-rush','pound','blade']);
  assert.equal(frames.filter(f=>f.state==='windup_slam').at(-1).col,3);
  assert.equal(frames.find(f=>f.state==='slam').col,0);
  const hits=frames.filter(f=>f.hit==='pound');
  assert.equal(hits.length,1); assert.equal(hits[0].state,'slam'); assert.equal(hits[0].col,0);
  assert.equal(hits[0].targetX,150);
  assert.equal(frames.find(f=>f.state==='recover_slam').col,0);
  assert.ok(frames.filter(f=>f.move==='blade').every(f=>f.state===undefined));
});
test('phase event shows eight cells once during cooldown; mid-cast threshold keeps attack timing visible',()=>{
  const s=scene();
  s.e.hp=50; s.e.c3aPhaseEntered=true;
  s.tick(); // hp event and cast start in the same update
  assert.equal(s.pilot.pose(s.e,.01).state,'windup_dash');
  assert.ok(s.pilot.phaseAura(s.e,.3)>0);
  let row;
  for(let i=0;i<800;i++) {const t=s.tick(); if(t.event.finished){row=t.f;break;}}
  assert.equal(row?.state,'phase_change');
  const cols=[row.col];
  for(let i=0;i<90;i++){
    const {f,now}=s.tick();
    if(f.state!=='phase_change') continue;
    cols.push(f.col);
    if(f.col===4) assert.ok(s.pilot.phaseAura(s.e,now)>.8,'Delayed roar keeps its aura');
  }
  assert.deepEqual([...new Set(cols)],[0,1,2,3,4,5,6,7]);
  assert.equal(s.pilot.phaseAura(s.e,10),0);
  s.e.attackCd=5;
  assert.equal(s.tick().f.state,'idle');
});

function gaitScene(query=newMoves) {
  const s=scene(query);
  s.e.attackCd=30;
  s.tick();
  return {...s,step(distance,dt=.02,held=false){
    s.e.x+=distance;
    s.pilot.advanceGait(s.e,distance,0,dt,held);
    const f=s.pilot.pose(s.e,1);
    return [f?.state,f?.row,f?.col];
  }};
}

test('ordinary pursuit reads eight starts and all 24 source frames forward and wraps once by distance',()=>{
  const s=gaitScene();
  const seen=Array.from({length:210},()=>s.step(1).join(':'));
  assert.deepEqual([...new Set(seen)],Array.from({length:32},(_,i)=>
    [i<8?'run_start':'run',Math.floor(i/8),i%8].join(':')));
  assert.equal(seen[62],'run:1:0');
  assert.equal(seen[67],'run:1:0');
  assert.equal(seen[68],'run:1:1');
  assert.equal(seen.at(-2),'run:3:7');
  assert.equal(seen.at(-1),'run:1:0');
  const a=gaitScene(), b=gaitScene();
  for(let i=0;i<33;i++) a.step(2,.01);
  for(let i=0;i<11;i++) b.step(6,.09);
  assert.deepEqual(a.step(1,.02),b.step(1,.02));
  assert.equal(s.pilot.frame(s.e,1),null,'No drawing before the original body atlas decodes');
  Object.assign(s.pilot.image,{naturalWidth:2048,naturalHeight:2048});
  assert.equal(s.pilot.frame(s.e,1).state,'idle','Missing gait uses the original idle row');
  assert.equal(s.requests.filter(path=>path.includes('__gait.webp')).length,1);
});

test('at 210 units per second the full gait takes 0.70 seconds and reads all poses at 60 Hz',()=>{
  const s=gaitScene();
  const positions=Array.from({length:60},()=>s.step(210/60,1/60));
  const runCells=positions.filter(([state])=>state==='run').map(([,row,col])=>(row-1)*8+col);
  assert.deepEqual([...new Set(runCells)],Array.from({length:24},(_,i)=>i));
  assert.equal(runCells.length,43);
  assert.equal(runCells.at(-2),23);
  assert.equal(runCells.at(-1),0);
});

test('a wall brakes to idle; quiz hold, casts and phase change override pursuit',()=>{
  const s=gaitScene();
  const moving=s.step(90);
  assert.equal(moving[0],'run');
  assert.deepEqual(s.step(0),['run_brake',...moving.slice(1)],'First blocked update holds the visible pose');
  const stopped=Array.from({length:17},()=>s.step(0));
  assert.ok(stopped.slice(0,-1).every(([state])=>state==='run_brake'||state==='idle'));
  const settle=stopped.filter(([state,row])=>state==='run_brake'&&row===4).map(([, ,col])=>col);
  assert.ok(settle.some((col,i)=>i>0 && col>settle[i-1]));
  assert.ok(settle.every((col,i)=>i===0 || col>=settle[i-1]));
  assert.equal(settle.at(-1),7);
  assert.equal(stopped.at(-1)[0],'idle');
  assert.deepEqual(s.step(-2),['run_start',0,0]);
  assert.equal(s.pilot.pose(s.e,1).angle,Math.PI);
  assert.equal(s.step(0,.02,true)[0],'idle');
  assert.equal(s.step(3)[0],'run_start');
  s.e.attackCd=0;
  assert.equal(s.tick().f.state,'windup_dash');
  assert.equal(s.step(4)[0],'windup_dash');
  delete s.e.hazard;
  s.e.attackCd=30;
  s.e.c3aPhaseEntered=true;
  assert.equal(s.tick().f.state,'phase_change');
  assert.equal(s.step(4)[0],'phase_change');
  const baseline=gaitScene(direct);
  assert.equal(baseline.step(4)[0],'idle');
  assert.ok(!baseline.requests.some(path=>path.includes('__gait.webp')));
});

test('half HP beyond cast range can play the entire phase row with zero attack cooldown',()=>{
  const s=scene(), seen=new Set();
  s.p.x=510;
  s.e.hp=50;
  s.e.c3aPhaseEntered=true;
  for(let i=0;i<90;i++) {
    const {f}=s.tick();
    assert.equal(s.e.hazard,undefined);
    if(f.state==='phase_change') seen.add(f.col);
  }
  assert.deepEqual([...seen],[0,1,2,3,4,5,6,7]);
  assert.equal(s.tick().f.state,'idle');
});

test('leap locks once, lands on the clipped spot, and reuses the 20 damage pound',()=>{
  const s=scene(newMoves);
  Object.assign(s.opts,{nightTownOniMoves:true,oniLeapRange:480});
  Object.assign(s.p,{x:480,y:44/.6});
  assert.equal(s.tick().event.started,true);
  const h=s.e.hazard;
  assert.equal(h.moves[0].type,'oni-leap');
  const mark={...h.marks[0]};
  assert.deepEqual([mark.x,mark.r],[480,148]);
  assert.equal(s.tick(.60).f.state,'air_leap');
  s.p.y+=150;
  let landed=false;
  for(let i=0;i<65;i++){
    const {event}=s.tick();
    assert.equal(event.hit,null,'Moving off the lock must evade');
    if(event.landed){
      assert.equal(s.e.x,mark.x);
      assert.equal(s.e.y+h.offset,mark.y);
      landed=true;
    }
  }
  assert.ok(landed);
  const stationary=scene(newMoves);
  Object.assign(stationary.opts,{nightTownOniMoves:true,oniLeapRange:480});
  stationary.tick();
  const largerRing=stationary.e.hazard.marks[0];
  stationary.p.y=largerRing.y+147;
  const hits=Array.from({length:150},()=>stationary.tick().event.hit).filter(Boolean);
  assert.deepEqual(hits.map(hit=>hit.damage),[20]);
});

test('blocked leaps clip before the wall; spin chases with limited turn, cadence and safe recovery',()=>{
  const wall=(x,y,r)=>x+r>320;
  const s=scene(newMoves);
  Object.assign(s.opts,{nightTownOniMoves:true,oniLeapRange:480,escapeBlocked:wall});
  s.p.x=290;
  s.tick();
  assert.ok(s.e.hazard.marks[0].x<=275);
  const spin=scene(newMoves);
  Object.assign(spin.opts,{nightTownOniMoves:true});
  spin.e.oniCast=1;
  spin.p.x=120;
  spin.tick();
  const h=spin.e.hazard;
  assert.equal(h.moves[0].type,'oni-spin');
  spin.tick(.42);
  spin.tick(.12);
  const initialX=spin.e.x;
  assert.ok(initialX>0);
  spin.p.x=-110;
  spin.tick(.02);
  assert.ok(spin.e.x>initialX,'Cannot snap 180 degrees toward the player');
  const contacts=[];
  for(let i=0;i<250;i++){
    Object.assign(spin.p,{x:spin.e.x+30,y:spin.e.y+h.offset});
    const {event,now}=spin.tick();
    if(event.hit) {
      contacts.push(now);
      assert.equal(event.hit.knock.remaining,220);
    }
    if(h.phase==='recovery' && spin.e.hazard) assert.equal(event.hit,null);
    if(event.finished) break;
  }
  assert.ok(contacts.length>=2);
  assert.ok(contacts.slice(1).every((at,i)=>at-contacts[i]>=.51));
});

test('pursuit only opts in for the isolated W4 routes and keeps the old rush and blades',()=>{
  for(const query of [direct,full,direct.replace('Wave=4','Wave=3')+'&oniMoves=1'])
    assert.equal(gate.nightTownOniMoves(loc(query)),false);
  assert.equal(gate.nightTownOniMoves(loc(newMoves,'students.example')),false);
  assert.equal(gate.nightTownOniMoves(loc(newMoves)),true);
  assert.equal(gate.nightTownOniMoves(loc(full+'&oniMoves=1')),true);
  const s=scene(newMoves);
  s.opts.nightTownOniMoves=true;
  s.e.oniCast=2;
  s.tick();
  assert.equal(s.e.hazard.moves[0].type,'body-rush');
  const half=scene(newMoves);
  half.opts.nightTownOniMoves=true;
  half.e.hp=50;
  half.tick();
  assert.equal(Array.from(half.e.hazard.moves,m=>m.type).join(','),'body-rush,oni-leap,blade');
});

test('spin closes on a late straight retreat at 230, while shoes or early movement escape',()=>{
  function caught(speed,early) {
    const s=scene(newMoves);
    s.e.oniCast=1;
    s.opts.nightTownOniMoves=true;
    s.p.x=153;
    s.tick();
    for(let i=0;i<250;i++) {
      if(early || s.e.hazard.phase==='active') s.p.x+=speed*.01;
      const {event}=s.tick();
      if(event.hit) return true;
      if(event.finished) return false;
    }
    return false;
  }
  assert.equal(caught(230,false),true);
  assert.equal(caught(265,false),false);
  assert.equal(caught(230,true),false);
});

test('spin hits the outer brush ring and pushes radially, with wall occlusion',()=>{
  for (const shieldedByWall of [false,true]) {
    const s=scene(newMoves);
    s.e.oniCast=1;
    s.p.x=120;
    s.opts.nightTownOniMoves=true;
    s.opts.escapeBlocked=(x,y,r,fromX)=>shieldedByWall && x>=110 && fromX<110;
    s.tick();
    assert.equal(s.e.hazard.shapes[0].r,132);
    s.tick(.42);
    const hit=s.tick().event.hit;
    if (shieldedByWall) assert.equal(hit,null);
    else {
      assert.equal(hit.damage,14);
      assert.equal(hit.knock.dx,1);
      assert.equal(hit.knock.dy,0);
      assert.equal(hit.knock.remaining,220);
      assert.equal(hit.knock.duration,.29);
    }
  }
});

test('pursuit rush sweeps the widened locked lane and overshoots, with forward-only knockback',()=>{
  const s=scene(newMoves);
  s.e.oniCast=2;
  s.p.x=300;
  s.opts.nightTownOniMoves=true;
  s.tick();
  const h=s.e.hazard;
  assert.deepEqual([h.dash.r,h.dash.endX,h.duration],[192,520,1.10]);
  s.p.y+=185;
  const hits=[];
  let end=h.dash.endX;
  for(let i=0;i<140;i++){
    const {event}=s.tick(.025);
    if(event.hit) hits.push(event.hit);
    if(h.phase==='recovery') {end=s.e.x;break;}
  }
  assert.equal(end,520);
  assert.equal(hits.length,1);
  assert.equal(hits[0].knock.remaining,280);
  assert.equal(hits[0].knock.duration,.33);
  assert.equal(hits[0].knock.dx,1);
  assert.equal(hits[0].knock.dy,0);
});

test('wide rush clears a side-step beyond 192 and clips the locked route at walls',()=>{
  const open=scene(newMoves);
  open.e.oniCast=2;
  open.p.x=280;
  open.opts.nightTownOniMoves=true;
  open.tick();
  open.p.y+=193;
  for(let i=0;i<78;i++) assert.equal(open.tick(.025).event.hit,null);
  const wall=scene(newMoves);
  wall.e.oniCast=2;
  wall.p.x=230;
  // Wall clips the 520 lane to 488 (still >= the 480 minimum), so the rush
  // is cast and stops at the clipped endpoint rather than crossing the wall.
  Object.assign(wall.opts,{nightTownOniMoves:true,escapeBlocked:(x,y,r)=>x+r>540});
  wall.tick();
  const path=wall.e.hazard.dash;
  assert.ok(path.endX<=533 && path.endX>=480 && path.endX>wall.p.x);
  const hit=Array.from({length:78},()=>wall.tick(.025).event.hit).filter(Boolean);
  assert.equal(hit.length,1);
  assert.equal(wall.e.x,path.endX);
});

test('wide rush skips the locked lane when a street provides no walking exit',()=>{
  const s=scene(newMoves);
  s.e.oniCast=2;
  s.p.x=280;
  Object.assign(s.opts,{
    nightTownOniMoves:true,
    escapeBlocked:(x,y,r)=>x-r<0 || x+r>475 || y-r< -100 || y+r>140
  });
  assert.equal(s.tick().event.started,false);
  assert.equal(s.e.hazard,undefined);
});
