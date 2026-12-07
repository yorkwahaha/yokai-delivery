'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const window={};
runInNewContext(readFileSync(require.resolve('../js/game-shikigami.js'),'utf8'),{window});
const skill=window.GAME_SHIKIGAMI;
const mob=(x,y,type='grunt')=>({x,y,type,hp:200,max:200,r:10});
function arena(extra={}){
  const pack=skill.create({species:'hound',random:()=>0});
  const events=[], hits=[];
  const input={player:{x:0,y:0},enemies:[],dt:.005,level:5,meteor:true,
    onEvent:event=>events.push(event),hit:(e,dmg)=>{hits.push([e,dmg]);e.hp-=dmg;},...extra};
  return {pack,input,events,hits,step:(n=1)=>{for(let i=0;i<n;i++)pack.tick(input);}};
}

test('C2-A V3.2 has three waves, one fear application and a 2.65 s black-wolf lock',()=>{
  const near=mob(124,28), tank=mob(144,28,'tank'), far=mob(310,28);
  near.hp=tank.hp=far.hp=10000;
  const a=arena({meteor:3.2,enemies:[near,tank,far],hit:()=>{}});
  a.step();
  const black=a.pack.bodies()[1], origin=[black.x,black.y];
  const echoOnly=mob(137,28);
  const pulses=[], phases=new Set();
  let firstFear, firstTankFear, endFear, endTankFear, voiceAt;
  for(let frame=1;frame<=530;frame++){
    const state=a.pack.snapshot();
    if(state.howlPulse && !pulses.some(p=>p.pulse===state.howlPulse.pulse))pulses.push(state.howlPulse);
    phases.add(state.wolves[1].phase);
    assert.deepEqual([black.x,black.y],origin,'voluntary movement locked');
    assert.equal(black.biteRemaining,0,'bite pose locked');
    const t=(frame-1)*a.input.dt;
    if(a.events.includes('howlWave'))voiceAt??=t;
    if(frame===180)a.input.enemies.push(echoOnly);
    assert.equal(a.pack.isFeared(echoOnly),false,'late arrival in echoes is never feared');
    if(a.pack.isFeared(near)) firstFear??=t;
    else if(firstFear!==undefined) endFear??=t;
    if(a.pack.isFeared(tank)) firstTankFear??=t;
    else if(firstTankFear!==undefined) endTankFear??=t;
    a.step();
  }
  assert.deepEqual([...phases],['howl-windup','howl','howl-recovery']);
  assert.deepEqual(pulses.map(p=>[p.pulse,p.controls]),[[1,true],[2,false],[3,false]]);
  assert.deepEqual(pulses.map(p=>p.at),[.30,1.05,1.80]);
  assert.equal(voiceAt,.25);
  assert.ok(firstFear>=.30 && firstFear<.50);
  assert.ok(Math.abs(endFear-firstFear-2)<.006);
  assert.ok(Math.abs(endTankFear-firstTankFear-1)<.006);
  assert.equal(a.events.filter(e=>e==='howlWave').length,1);
  assert.ok(a.pack.snapshot().wolves[0].dashes>0,'white wolf keeps fighting');
  assert.notEqual(black.phase,'howl-recovery');
  a.step(15);
  assert.ok(black.biteRemaining>0,'black wolf attacks again after recovery');
});

test('C2-A V3.2 pauses its timeline, retains the seven-second cooldown and can die while howling',()=>{
  const enemies=[mob(123,28),mob(143,28),mob(163,28)];
  const a=arena({meteor:3.2,enemies,hit:()=>{}});
  a.step(101);
  const lockedAge=a.pack.snapshot().howlAge;
  a.pack.suspend();
  a.step(600);
  assert.equal(a.pack.snapshot().howlAge,lockedAge);
  a.pack.resume();
  a.step(1299); // From .5 to 6.995 seconds after start, excluding the pause.
  assert.equal(a.pack.snapshot().howlAge,undefined);
  assert.equal(a.events.filter(e=>e==='howlWave').length,1);
  a.step(200);
  assert.ok(a.pack.snapshot().howlAge<1);
  assert.equal(a.events.filter(e=>e==='howlWave').length,2);
  const black=a.pack.bodies()[1];
  assert.equal(a.pack.receiveEnemyAttack(enemies[0],black.hp,a.input.onEvent,{projectile:true,target:black}),true);
  assert.equal(a.pack.snapshot().wolves.some(w=>w.coat==='black'),false);
  assert.ok(a.events.includes('death'));
});

test('C2-A V3.2 all three ink waves remain legible late in their fade',()=>{
  const a=arena({meteor:3.2,enemies:[mob(123,28),mob(143,28),mob(163,28)],hit:()=>{}});
  const image={naturalWidth:512};
  const ctx={globalAlpha:1,save(){this.before=this.globalAlpha;},restore(){this.globalAlpha=this.before;},
    beginPath(){},rect(){},moveTo(){},arc(){},clip(){},drawImage(){this.alpha=this.globalAlpha;}};
  const art={roles:{},v31:{wave:Array(6).fill(image)}};
  a.step();
  const peak=[], tail=[];
  for(const pulse of [.30,1.05,1.80]){
    for(const [age,samples] of [[.26,peak],[.50,tail]]){
      while(a.pack.snapshot().howlAge<pulse+age-1e-8)a.step();
      ctx.alpha=0;
      a.pack.paintHowlWave(ctx,art);
      samples.push(ctx.alpha);
    }
  }
  assert.ok(peak[0]>.90 && peak[0]>peak[1] && peak[1]>peak[2] && peak[2]>.65);
  assert.ok(tail.every((alpha,i)=>alpha>=peak[i]*.55));
});

test('C2-A expanded artwork grows and fades together while the control wave caps at 280',()=>{
  const far=mob(391,28);
  const a=arena({meteor:3.2,enemies:[mob(123,28),mob(143,28),mob(163,28),far],hit:()=>{}});
  const ctx={globalAlpha:1,save(){this.before=this.globalAlpha;},restore(){this.globalAlpha=this.before;},
    beginPath(){},rect(){},moveTo(){},arc(){},clip(){},
    drawImage(_image,x,y,w){this.draw={x,y,r:w/2,alpha:this.globalAlpha};}};
  const art={roles:{wave:{naturalWidth:512}}};
  a.step();
  for(const pulse of [.30,1.05,1.80]){
    const frames=[];
    for(const age of [.10,.20,.35,.40,.50,.57,.60]){
      while(a.pack.snapshot().howlAge<pulse+age-1e-8)a.step();
      ctx.draw=null;
      a.pack.paintHowlWave(ctx,art,true);
      frames.push(ctx.draw);
      assert.equal(a.pack.isFeared(far),false);
      if(pulse===.30 && age>=.40)assert.equal(a.pack.snapshot().howlWave.radius,280);
    }
    assert.ok(frames.every((f,i)=>f && (!i || f.r>frames[i-1].r && f.alpha<frames[i-1].alpha)));
    assert.ok(frames.at(-2).r>=350 && frames.at(-2).alpha>.19);
  }
});

test('C2-A growth uses independent single-target bites before awakening',()=>{
  for(const level of [3,4]){
    const foes=[mob(-81,28),mob(81,28),mob(91,28,'tank')];
    const a=arena({level,growth:true,meteor:3.2,enemies:foes});
    a.step();
    const [white,black]=a.pack.bodies();
    assert.ok(white && black);
    assert.notEqual(white,black);
    assert.notEqual(white.target,black.target);
    a.step(50);
    assert.equal(a.hits.length,2);
    assert.equal(new Set(a.hits.map(([e])=>e)).size,2);
    assert.ok(a.hits.every(([,damage])=>damage>0 && damage<8));
    assert.ok(foes.every(e=>!a.pack.isFeared(e) && a.pack.armorMultiplier(e)===1));
    assert.ok(a.pack.bodies().every(wolf=>!wolf.flight && !wolf.blackBite));
  }
  for(const level of [1,2,3,4]){
    const a=arena({level,growth:false});
    a.step();
    assert.equal(a.pack.activeCount(),1);
  }
});

test('C2-A growth keeps per-wolf health, aggro caps, roam, and resummon independent',()=>{
  const enemies=Array.from({length:7},(_,i)=>mob(-60+i*27,40));
  const boss=mob(80,28,'boss');
  const a=arena({level:2,growth:true,meteor:3.2,enemies:[...enemies,boss],hit:()=>{}});
  a.step();
  const white=a.pack.body();
  assert.equal(a.pack.snapshot().aggroCount,3);
  a.input.level=3;
  a.step();
  const black=a.pack.bodies()[1];
  assert.equal(a.pack.body(),white);
  assert.deepEqual(Array.from(a.pack.snapshot().wolves,w=>w.aggroCount),[2,1]);
  assert.equal(a.pack.targetForEnemy(boss,a.input.player),a.input.player);
  a.pack.receiveEnemyAttack(boss,300,a.input.onEvent,{projectile:true,target:black});
  assert.equal(black.hp,black.maxHp,'boss cannot be redirected');
  a.pack.receiveEnemyAttack(enemies[0],300,a.input.onEvent,{projectile:true,target:black});
  assert.equal(a.pack.activeCount(),1);
  assert.ok(enemies.every(e=>a.pack.targetForEnemy(e,a.input.player)!==black));
  a.input.enemies=[];
  const oldWhite=[white.x,white.y];
  a.step(1200);
  assert.notDeepEqual([white.x,white.y],oldWhite,'white roams when there are no targets');
  assert.equal(a.pack.activeCount(),1);
  a.step(1801);
  assert.equal(a.pack.activeCount(),2);
  const replacement=a.pack.bodies()[1], oldBlack=[replacement.x,replacement.y];
  assert.notEqual(replacement,black);
  a.step(1200);
  assert.notDeepEqual([replacement.x,replacement.y],oldBlack,'black roams after resummon');
  a.step(2801);
  assert.ok(a.events.includes('expire'));
  assert.equal(a.pack.activeCount(),2);
});

test('C2-A every mutation and pair affects both pre-awakening wolves without unlocking V3.2',()=>{
  const ids=['guard','life','quick','fang'].map(x=>'mut_shikigami_'+x);
  const combinations=ids.flatMap((id,i)=>[[id],...ids.slice(i+1).map(other=>[id,other])]);
  for(const level of [3,4])for(const mutations of combinations){
    const base=skill.spec(level,2,[],false,true);
    const spec=skill.spec(level,2,mutations,false,true);
    const [guard,life,quick,fang]=ids.map(id=>mutations.includes(id));
    const enemies=[mob(-81,28,'tank'),mob(81,28,'tank'),mob(91,28,'tank')];
    const a=arena({level,growth:true,meteor:3.2,mutations,effectiveDamage:2,enemies});
    a.step();
    const wolves=a.pack.bodies();
    assert.equal(wolves.length,2);
    for(const [i,wolf] of wolves.entries()){
      const old=i===0?base:base.black, stats=i===0?spec:spec.black;
      assert.equal(wolf.maxHp,Math.round(old.maxHp*(guard?1.30:1)));
      assert.equal(wolf.maxLife,base.life+(life?3:0));
      assert.equal(stats.attackInterval,old.attackInterval*(quick?.82:1));
      assert.ok(Math.abs(stats.bossFactor-old.bossFactor*(fang?1.25:1))<1e-10);
    }
    a.step(50);
    assert.equal(a.hits.length,2);
    for(const [i,[,damage]] of a.hits.entries())
      assert.ok(Math.abs(damage-(i===0?base.damage:base.black.damage)*(fang?1.25:1))<1e-10);
  }
  assert.deepEqual(skill.spec(5,2,ids,3.2,true),skill.spec(5,2,ids,3.2));
});

test('C2-A Lv4 to Lv5 awakens the existing wolves in place',()=>{
  const a=arena({level:4,growth:true,meteor:3.2});
  a.step();
  const wolves=a.pack.bodies();
  const [white,black]=wolves;
  a.pack.receiveEnemyAttack(mob(0,0),10,null,{projectile:true,target:black});
  a.input.level=5;
  a.input.enemies=[mob(-10,28),mob(101,28),mob(130,28,'tank')];
  a.step();
  assert.deepEqual(a.pack.bodies(),wolves);
  assert.equal(white.hp,300);
  assert.equal(black.hp,290);
  a.step(220);
  assert.ok(white.dashes>0);
  assert.ok(black.howls>0);
  assert.equal(a.events.filter(event=>event==='summon').length,2);
});

test('C2-A V3.1 白狼按最大血量向上取整，黑狼與 Boss 基礎傷維持',()=>{
  for(const [type,max,expected] of [['grunt',48,12],['grunt',49,13],['tank',125,16],['boss',620,2.25]]){
    const e=mob(-20,28,type);e.max=max;e.hp=max-5;
    const a=arena({meteor:3.1,enemies:[e]});
    for(let i=0;i<70 && !a.hits.length;i++)a.step();
    assert.equal(a.hits[0]?.[1],expected,type);
  }
  const e=mob(80,28,'tank');e.max=125;
  const damage=[];
  const a=arena({meteor:3.1,enemies:[e],hit:(_,amount,attack)=>{if(attack==='bite')damage.push(amount);}});
  a.step(100);assert.deepEqual(damage,[42]);
});

test('C2-A V3.1 前搖無恐懼，發聲一次，遠近敵人依波前逐一生效',()=>{
  const near=mob(145,28),middle=mob(230,28,'tank'), far=mob(345,28);
  const boss=mob(165,28,'boss'),shielded=Object.assign(mob(152,28),{shield:true}),out=mob(370,28);
  const a=arena({meteor:3.1,enemies:[near,middle,far,boss,shielded,out],hit:()=>{}});
  a.step(40);
  assert.equal(a.pack.bodies()[1].phase,'howl-windup');
  assert.ok([near,middle,far,boss].every(e=>!a.pack.isFeared(e)));
  assert.equal(a.events.filter(v=>v==='howlWave').length,0);
  for(let i=0;i<20 && !a.events.includes('howlWave');i++)a.step();
  assert.ok(a.events.includes('howlWave'));
  const hitAt=new Map();
  for(let i=0;i<75;i++){
    a.step();
    for(const e of [near,middle,far])if(a.pack.isFeared(e)&&!hitAt.has(e)){
      const front=a.pack.snapshot().howlWave;
      const distance=Math.hypot(e.x-front.x,e.y-front.y);
      assert.ok(front.radius>=distance && front.radius-distance<4.01);
      hitAt.set(e,i);
    }
  }
  assert.ok(hitAt.get(near)<hitAt.get(middle) && hitAt.get(middle)<hitAt.get(far));
  assert.ok([boss,shielded,out].every(e=>!a.pack.isFeared(e)));
  assert.equal(a.events.filter(v=>v==='howlWave').length,1);
  assert.equal(a.pack.snapshot().howlWave.radius,280);
  a.step(210);assert.equal(a.pack.isFeared(middle),false);assert.equal(a.pack.isFeared(far),true);
  a.pack.reset();assert.equal(a.pack.snapshot().howlWave,undefined);
});

test('C2-A V3 白狼群攻、黑狼優先咬王並刷新破甲',()=>{
  const boss=mob(100,28,'boss'), tank=mob(73,28,'tank'), normal=mob(49,28);
  const a=arena({meteor:3,enemies:[tank,normal,boss]});
  a.step(400);
  const [white,black]=a.pack.bodies();
  assert.ok(white.dashes>0 && black.dashes===0);
  assert.equal(black.target,boss);
  assert.ok(a.hits.filter(([e,d])=>e===boss && d===3).length>=2);
  assert.equal(a.pack.armorMultiplier(boss),1.1);
  a.input.enemies=[];a.step(610);
  assert.equal(a.pack.armorMultiplier(boss),1);
});

test('C2-A V3 三個合法敵人觸發狼嚎，分種族計時且不被迅牙加速',()=>{
  const tank=mob(120,28,'tank'), ghost=mob(122,32), locked=Object.assign(mob(130,28),{shield:true});
  const boss=mob(133,28,'boss'), third=mob(146,28);
  const a=arena({meteor:3,enemies:[tank,ghost,locked,boss],mutations:['mut_shikigami_quick']});
  a.step(10);assert.equal(a.pack.isFeared(ghost),false);
  a.input.enemies.push(third);
  for(let i=0;i<50 && !a.pack.isFeared(ghost);i++)a.step();
  assert.deepEqual([tank,ghost,third,locked,boss].map(e=>a.pack.isFeared(e)),[true,true,true,false,false]);
  const black=a.pack.bodies()[1];assert.equal(black.phase,'howl');
  assert.equal(black.biteRemaining,0);
  a.step(205);assert.equal(a.pack.isFeared(tank),false);assert.equal(a.pack.isFeared(ghost),true);
  a.step(205);assert.equal(a.pack.isFeared(ghost),false);
  assert.equal(a.events.filter(e=>e==='howl').length,1);
  a.step(910);assert.equal(a.events.filter(e=>e==='howl').length,1);
});

test('C2-A V3 四張變異保留白狼與黑狼各自週期，狼嚎至少間隔 7 秒',()=>{
  const variants=['guard','life','quick','fang'];
  const combos=[[],...variants.map(v=>[v]),...variants.flatMap((v,i)=>variants.slice(i+1).map(other=>[v,other]))];
  for(const combo of combos){
    const boss=mob(80,28,'boss'), bits={howl:[],bite:[]};
    const enemies=[boss,mob(80,50,'tank'),mob(95,60),mob(114,80)];
    let time=0;
    const a=arena({meteor:3,enemies,mutations:combo.map(v=>'mut_shikigami_'+v),
      onEvent:event=>{if(event==='howl')bits.howl.push(time);},
      hit:(e,d,attack)=>{if(attack==='bite')bits.bite.push([time,d]);e.hp-=d;}});
    for(;time<9;time+=a.input.dt){for(const e of enemies)e.hp=e.max;a.step();}
    const [white,black]=a.pack.bodies();
    for(const w of [white,black]){
      assert.equal(w.maxHp,combo.includes('guard')?390:300);
      assert.equal(w.maxLife,combo.includes('life')?33:30);
    }
    assert.equal(bits.howl.length,2);
    assert.ok(bits.howl[1]-bits.howl[0]>=7-1e-8);
    assert.ok(bits.bite.every(([,d])=>d===3*(combo.includes('fang')?1.25:1)));
    const bitePeriod=combo.includes('quick')?.82:1;
    assert.ok(bits.bite.slice(1).some(([t],i)=>Math.abs(t-bits.bite[i][0]-bitePeriod)<.0051));
    assert.equal(skill.spec(5,1,a.input.mutations,3).attackInterval,.85*(combo.includes('quick')?.82:1));
  }
});

test('C2-A V3 各狼獨立遊蕩，可重現且新敵出現當幀立即切換職責',()=>{
  const run=()=>{
    const a=arena({meteor:3,roamSeed:1201});
    const tracks=[[],[]], starts=[[],[]], prior=['',''];let changedSide=false;
    for(let i=0;i<2400;i++){
      a.step();
      a.pack.bodies().forEach((w,j)=>{
        if(w.phase==='roam' && prior[j]!=='roam')starts[j].push(i);
        prior[j]=w.phase;
        if(i%60===0)tracks[j].push([w.x,w.y,w.facing,w.phase]);
      });
      const [white,black]=a.pack.bodies();
      changedSide ||= white.x>0 || black.x<0;
      assert.ok(Math.hypot(white.x-black.x,white.y-black.y)>=30-1e-6);
    }
    assert.ok(starts[0].length>=3 && starts[1].length>=2);
    assert.notDeepEqual(starts[0],starts[1]);
    assert.ok(changedSide);
    const [white,black]=a.pack.bodies();
    a.input.enemies=[mob(85,0),mob(105,0),mob(125,0)];
    a.step();
    assert.equal(white.phase,'windup');assert.equal(black.phase,'howl');
    return tracks;
  };
  assert.deepEqual(run(),run());
});

test('C2-A V3 窄巷停走、折返與衝刺時持續守碰撞與追趕遲滯',()=>{
  const blocked=(x,y,r)=>Math.abs(x)+r>47;
  const a=arena({meteor:3,blocked,roamSeed:2524});
  let caught=false, idle=false, roamed=false;
  for(let i=0;i<4600;i++){
    const speed=i<600?65:i<1150?290:i<1250?650:i<2650?-116:0;
    a.input.player.y+=speed*a.input.dt;
    const old=a.pack.bodies().map(w=>[w.x,w.y]);
    a.step();
    a.pack.bodies().forEach((w,j)=>{
      assert.ok(!blocked(w.x,w.y,15));
      if(old[j])assert.ok(Math.hypot(w.x-old[j][0],w.y-old[j][1])<=380*a.input.dt+1e-7);
      const gap=Math.hypot(w.x-a.input.player.x,w.y-a.input.player.y);
      if(old[j] && gap>450)assert.ok(gap<=Math.hypot(old[j][0]-a.input.player.x,old[j][1]-a.input.player.y));
      if(i>3250)assert.ok(gap<=300);
      caught ||= w.phase==='catch-up';
      idle ||= w.phase==='idle';
      roamed ||= w.phase==='roam';
    });
  }
  assert.ok(caught && idle && roamed);
});

function wolfGame(){
  const {loadGame}=require('./helpers/game-runtime.cjs');
  const marker='  if (expansionLab && window.DEV_ACTIVE_SKILL_LAB) {';
  const source=readFileSync(require.resolve('../js/game.js'),'utf8');
  const game=loadGame({
    location:{hostname:'localhost',search:'?dev=1&skillLab=expansion&review=c2a-v3'},
    gameSource:source.replace(marker,`
      window.DEV_ACTIVE_SKILL_LAB={mount(api,actions){window.wolfLab=actions;}};
      window.wolfTest={pack:shikigami, hurt, player:P, bullets:()=>enemyBullets.length,
        curse:value=>{bossCurseRemaining=value;}, enableShots:()=>{STAGE_ENEMY={...STAGE_ENEMY,shots:true};}};
    `+marker)
  });
  game.env.wolfLab.start({scene:'empty',seed:1201,tilt:.6,candidate:true,wolfVersion:3,
    loadout:[{id:'shikigami',rank:5,mutations:[]}]});
  game.clearSolids();
  return game;
}

test('Official wolves without DEV grow from one to two and use the V3.2 control clock',()=>{
  const {loadGame}=require('./helpers/game-runtime.cjs');
  const source=readFileSync(require.resolve('../js/game.js'),'utf8');
  const marker='  if (expansionLab && window.DEV_ACTIVE_SKILL_LAB) {';
  const game=loadGame({location:{hostname:'example.test',search:''},gameSource:source.replace(marker,
    '  window.officialWolves = {pack:shikigami, player:P};\n'+marker)});
  const {pack,player}=game.env.officialWolves;
  const audio=[];
  game.env.AUDIO=new Proxy(game.env.AUDIO,{get:(target,key)=>
    key==='playOptionalCue' ? (...args)=>audio.push(args) : target[key]});
  for(const [level,maxHp] of [[1,[60]],[2,[90]],[3,[120,75]],[4,[170,120]]]){
    game.startRun('night-town');
    game.combatScene('shikigami',[],[],level);
    game.weapons(1/60);
    assert.deepEqual(Array.from(pack.bodies(),wolf=>wolf.maxHp),maxHp);
    assert.ok(pack.bodies().every(wolf=>!wolf.longHowl));
  }
  game.startRun('night-town');
  game.combatScene('shikigami',[],[],5);
  const near=game.addMob({x:player.x+96,y:player.y,type:'ghost'});
  game.addMob({x:player.x+116,y:player.y+35,type:'tank'});
  game.addMob({x:player.x+143,y:player.y-24,type:'ghost'});
  const pulses=new Set();
  let feared=false;
  for(let frame=0;frame<180;frame++){
    game.setElapsed(frame/60);
    game.weapons(1/60);
    const state=pack.snapshot();
    if(state.howlPulse)pulses.add(state.howlPulse.pulse);
    feared ||= pack.isFeared(near);
  }
  assert.deepEqual([...pulses],[1,2,3]);
  assert.ok(feared);
  assert.deepEqual(audio.filter(([cue])=>cue==='shikigami_howlWave'),[
    ['shikigami_howlWave','assets/audio/sfx/skills/shikigami/shikigami__howl__lv05.mp3',.3]
  ]);
});

test('C2-A V3 共用傷害入口只乘一次，比例傷害、護盾及反噬有各自限制',()=>{
  const game=wolfGame(), {pack,hurt,player,curse}=game.env.wolfTest;
  const boss=game.addMob({x:player.x+80,y:player.y+28,type:'boss',skillLabBoss:true});
  const loss=(e,type='barrier',fixed=false)=>{
    const hp=e.hp;hurt(e,10,false,false,type,type,fixed);return hp-e.hp;
  };
  assert.equal(loss(boss),10);
  for(let i=0;i<60 && pack.armorMultiplier(boss)===1;i++)game.update(.01);
  assert.equal(loss(boss),11);
  assert.equal(loss(boss,'shikigami',true),10);
  assert.equal(loss(boss,'ink_confusion'),10);
  boss.shield=true;assert.equal(loss(boss),0);boss.shield=false;
  boss.invulnerable=true;assert.equal(loss(boss),0);boss.invulnerable=false;
  curse(1);assert.equal(loss(boss),0);curse(0);
  pack.reset();
  assert.equal(pack.armorMultiplier(boss),1);
  assert.equal(loss(boss),10);
});

test('C2-A V3 遊戲迴圈恐懼期間停走、停射但保留既有擊退及狀態計時',()=>{
  const game=wolfGame(), {pack,player,bullets,enableShots}=game.env.wolfTest;
  enableShots();
  const add=(dx,extra)=>game.addMob({x:player.x+dx,y:player.y+35,max:9000,hp:9000,speed:90,...extra});
  const shooter=add(105,{type:'shooter',shootCd:.03,slowT:1.1,confusedT:.7});
  const tank=add(119,{type:'tank',freezeT:.60});
  add(141,{invulnerable:true});
  add(135,{type:'runner'});
  for(let i=0;i<90 && !(pack.isFeared(shooter) && pack.isFeared(tank));i++) game.update(.01);
  assert.ok(pack.isFeared(shooter) && pack.isFeared(tank));
  const white=pack.body();
  Object.assign(white,{flight:null,phase:'idle',attackTimer:.85});
  const at=[shooter.x,shooter.y], cd=shooter.shootCd, priorBullets=bullets();
  for(let i=0;i<50;i++)game.update(.01);
  assert.deepEqual([shooter.x,shooter.y],at);
  assert.equal(shooter.walking,false);assert.equal(shooter.shootCd,cd);assert.equal(bullets(),priorBullets);
  assert.ok(shooter.slowT<1.1 && shooter.confusedT<.7 && tank.freezeT<.60);
  shooter.knockQueue=[{dx:1,dy:0,remaining:10}];
  game.update(.01);assert.ok(shooter.x>at[0]);
  for(let i=0;i<165;i++)game.update(.01);
  assert.equal(pack.isFeared(shooter),false);
  assert.ok(shooter.shootCd!==cd || bullets()>0);
});

test('C2-A V2 48 HP 三擊、最大血量取值及重甲取整',()=>{
  for(const [type,max,hp,expected] of [['grunt',48,48,[16,16,16]],['grunt',49,40,[17,17,17]],
    ['tank',125,125,[21,21,21]]]){
    const e={x:0,y:28,type,maxHp:max,hp,r:10};
    const a=arena({meteor:2,enemies:[e]});
    a.step(320);
    assert.deepEqual(a.hits.slice(0,3).map(([,d])=>d),expected);
    if(type==='grunt')assert.ok(e.hp<=0);
  }
});

test('C2-A V2 雙狼共享擊退間隔，每趟最多一聲群命中',()=>{
  for(const type of ['grunt','tank']){
    const e=mob(0,28,type);
    const times=[];let now=0;
    const a=arena({meteor:2,enemies:[e],mutations:['mut_shikigami_quick'],knock:()=>times.push(now)});
    for(;now<5;now+=a.input.dt){
      e.hp=e.max; // Keep one repeatedly struck target alive to exercise steady state.
      a.step();
    }
    assert.ok(times.length>=4 && times.length<a.hits.length,JSON.stringify({type,times,hits:a.hits.length}));
    assert.ok(times.slice(1).every((t,i)=>t-times[i]>=.65-1e-8));
    assert.equal(a.hits.length,a.events.filter(e=>e==='meteorHit').length);
  }
});

test('C2-A V2 停步後進入待機且固定護衛位置與朝向',()=>{
  const a=arena({meteor:2});
  a.step(220);
  function still(){
    const wolves=a.pack.bodies();
    const before=wolves.map(w=>[w.x,w.y,w.facing]);
    a.step(600);
    assert.deepEqual(wolves.map(w=>[w.x,w.y,w.facing]),before);
    for(const w of wolves){
      assert.equal(w.phase,'idle');assert.equal(w.walkTime,0);
      assert.ok(Math.abs(Math.abs(w.x-a.input.player.x)-120)<=12);
    }
  }
  still();
  for(let i=0;i<3450;i++){
    const speed=i<1000?85:i<2000?-65:i<2050?650:0;
    a.input.player.x+=speed*a.input.dt;
    a.input.player.y+=i>1000&&i<2000?50*a.input.dt:0;
    a.step();
  }
  still();
});

test('C2-A V2 窄巷以縱向護衛，停步維持位置且沒有穿牆或跳位',()=>{
  const corridor=(x,y,r)=>Math.abs(x)+r>47;
  const a=arena({meteor:2,blocked:corridor});
  for(let i=0;i<4700;i++){
    const speed=i<850?105:i<950?530:i<1350?0:i<2800?-95:0;
    a.input.player.y+=speed*a.input.dt;
    const old=a.pack.bodies().map(w=>[w.x,w.y,w.facing]);
    a.step();
    if(i>1)for(const [index,w] of a.pack.bodies().entries()){
      assert.equal(corridor(w.x,w.y,15),false);
      assert.ok(Math.hypot(w.x-old[index][0],w.y-old[index][1])<=380*a.input.dt+1e-7);
      if(i>3450)assert.deepEqual([w.x,w.y,w.facing],old[index]);
    }
  }
  const wolves=a.pack.bodies();
  assert.ok(wolves.every(w=>w.phase==='idle' && w.walkTime===0));
  assert.ok(Math.abs(wolves[0].y-wolves[1].y)>200);
});

test('C2-A V2 超過索敵上限的 180 個目標均受傷，各自有局部閃光',()=>{
  const targets=Array.from({length:180},()=>mob(0,28));
  const a=arena({meteor:2,enemies:targets});
  for(let i=0;i<60 && a.hits.length<180;i++)a.step();
  assert.equal(a.hits.length,180);
  assert.equal(a.pack.body().flashes.length,180);
  assert.ok(targets.every(e=>e.hp===133));
  assert.equal(a.events.filter(e=>e==='meteorHit').length,1);
});

test('C2-A V2 對每個命中繪局部閃光，縮小後本體維持全不透明',()=>{
  const targets=[-10,0,10].map(y=>mob(0,28+y));
  const a=arena({meteor:2,enemies:targets});
  a.step();
  const w=a.pack.body();
  for(let i=0;i<60 && w.flashes.length<3;i++)a.step();
  assert.equal(w.flashes.length,3);
  assert.equal(a.events.filter(e=>e==='meteorHit').length,1);
  const frame=id=>({id,naturalWidth:512,naturalHeight:352});
  const body=frame('body'), aura=frame('aura'),tail=frame('tail'),flash=frame('flash');
  const draws=[],stack=[];
  const ctx={globalAlpha:1,save(){stack.push(this.globalAlpha);},restore(){this.globalAlpha=stack.pop();},
    translate(){},scale(){},rotate(){},drawImage(img,x,y,width,height){draws.push({img,width,height,alpha:this.globalAlpha});}};
  a.pack.paint(ctx,{hound:body,run:[body],bite:[body],meteor:{white:{aura,tail},flash}},.2,w);
  assert.ok(draws.some(d=>d.img===body && d.width===168 && d.height===115.5 && d.alpha===1));
  assert.ok(draws.some(d=>d.img===tail && Math.abs(d.width-220)<1e-8 && d.alpha<.2));
  assert.equal(draws.filter(d=>d.img===flash).length,3);
});

test('C2-A 每幀掃過實路，兩端及側緣、移入移出、索敵樣本外、同趟去重',()=>{
  const a=arena(),guide=mob(110,28,'boss');
  a.input.enemies=[guide];a.step();
  const wolf=a.pack.body(), f=wolf.flight;
  assert.equal(wolf.phase,'windup');
  const at=(along,side=0,type)=>mob(wolf.x+f.dx*along-f.dy*side,wolf.y+f.dy*along+f.dx*side,type);
  const late=at(210),away=at(70),tank=at(90,0,'tank'),edge=at(65,54),outside=at(65,56);
  const incoming=at(220,150), regularBody=at(80,60);delete regularBody.r;
  const crowd=Array.from({length:180},()=>at(90));
  const protectedTargets=['shield','dying','invulnerable','done','untargetable','vanish','revealT'].map(key=>Object.assign(at(80),{[key]:1}));
  const corpse=Object.assign(at(80),{hp:0});
  a.input.enemies.push(...crowd,late,away,tank,edge,outside,incoming,regularBody,...protectedTargets,corpse);
  a.step(23);assert.equal(a.hits.length,0);
  away.y+=500;
  a.step(12);
  assert.equal(late.hp,200);assert.ok(wolf.x!==-80);assert.equal(tank.hp,100);
  Object.assign(incoming,late);
  a.step(30);
  assert.equal(wolf.phase,'recovery');
  assert.equal(crowd.filter(e=>e.hp===0).length,180);
  assert.deepEqual([edge.hp,outside.hp,away.hp,late.hp,incoming.hp,tank.hp],[0,200,200,0,0,100]);
  assert.equal(regularBody.hp,0);assert.ok(protectedTargets.every(e=>e.hp===200));
  assert.ok(!a.hits.some(([e])=>e===corpse));
  assert.equal(a.events.filter(k=>k==='meteorHit').length,1);
  assert.equal(a.events.filter(k=>k==='meteorDash').length,1);
});

test('C2-A 窄巷與動態封路只走合法短程，膠囊不隔牆傷人',()=>{
  const a=arena();
  // The near player summon point is clear, the alley then narrows and ends.
  let end=34;
  a.input.blocked=(x,y,r)=>x+r>end || x-r< -110 || y-r< -17 || y+r>52;
  const bait=mob(-26,28,'boss'), across=mob(48,28);
  a.input.enemies=[bait,across];a.step();
  const wolf=a.pack.body();assert.ok(wolf.flight.len<180);
  a.step(25);end=wolf.x+24;
  for(let n=0;n<52;n++){
    a.step();assert.equal(a.input.blocked(wolf.x,wolf.y,15),false);
  }
  assert.equal(across.hp,200);assert.ok(bait.hp<200);
});

test('C2-A 暫停、攻擊中死亡、過期重召及命中同步切場清理',()=>{
  const a=arena({enemies:[mob(14,28,'boss')]});a.step(27);
  const w=a.pack.body(), frozen=[w.x,w.y,w.flight.age,w.life];
  a.pack.suspend();a.step(100);
  assert.deepEqual([w.x,w.y,w.flight.age,w.life],frozen);a.pack.resume();
  assert.ok(a.pack.receiveEnemyAttack(mob(0,0),999,null,{projectile:true,target:w}));
  assert.ok(!a.pack.bodies().includes(w));
  a.input.enemies=[];a.step(2500);const next=a.pack.body();
  assert.notEqual(next,w);assert.ok(next.flight==null);
  assert.equal(next.trail.length,0);assert.equal(next.contacts,0);
  next.life=.001;a.step();assert.ok(!a.pack.bodies().includes(next));
  a.pack.reset();a.input.enemies=[mob(-74,28),mob(-69,28)];
  let calls=0;a.input.hit=()=>{calls++;a.pack.reset();};
  for(let i=0;i<40 && !calls;i++)a.step();
  assert.equal(calls,1);assert.equal(a.pack.activeCount(),0);assert.equal(a.pack.effects().length,0);

});

test('C2-A 同一王各狼獨立，起手錯峰與攻擊週期；強軀、長契、迅牙、重牙與六種雙變異',()=>{
  const cards=['guard','life','quick','fang'];
  const combos=[[],...cards.map(c=>[c]),...cards.flatMap((a,i)=>cards.slice(i+1).map(b=>[a,b]))];
  for(const meteor of [true,2])for(const combo of combos){
    const mutations=combo.map(c=>'mut_shikigami_'+c);
    const boss=mob(0,28,'boss');boss.hp=boss.max=10000;
    const a=arena({meteor,mutations,enemies:[boss]});
    const starts=[[],[]];let last=[0,0];
    for(let n=0;n<600;n++){
      a.step();
      a.pack.bodies().forEach((wolf,i)=>{
        if(wolf.windups!==last[i])starts[i].push(n*a.input.dt);
        last[i]=wolf.windups;
        assert.equal(wolf.maxHp,combo.includes('guard')?390:300);
        assert.equal(wolf.maxLife,combo.includes('life')?33:30);
      });
    }
    assert.ok(Math.abs(starts[1][0]-starts[0][0]-.425)<=.0051);
    const interval=.85*(combo.includes('quick')?.82:1);
    for(const times of starts)for(let i=1;i<times.length;i++)assert.ok(Math.abs(times[i]-times[i-1]-interval)<.0051);
    assert.ok(a.hits.length>0 && a.hits.every(([,d])=>d===(meteor===2?.75:2.25)*(combo.includes('fang')?1.25:1)));
    assert.equal(a.hits.length,a.events.filter(x=>x==='meteorHit').length);
    assert.equal(a.pack.targetForEnemy(boss,a.input.player),a.input.player);
  }
});

test('C2-A 穿梭命中接正式擊退佇列，重甲分段停在牆前，王不入列',()=>{
  const {loadGame}=require('./helpers/game-runtime.cjs');
  const source=readFileSync(require.resolve('../js/game.js'),'utf8');
  const end=source.lastIndexOf('})();');
  const fixture=loadGame({gameSource:source.slice(0,end)+`
    window.wolfWallTest={blocked,knockback,moveKnockback,
      wall(x){runBounds=null;solids.splice(0,solids.length,{x0:x,x1:x+20,y0:-800,y1:800});}};
  `+source.slice(end)});
  const world=fixture.env.wolfWallTest;
  const tank=mob(-10,28,'tank'),boss=mob(-16,28,'boss');
  world.wall(tank.x+21);
  const a=arena({enemies:[tank,boss],blocked:world.blocked,knock:world.knockback});
  a.step(66);
  assert.equal(tank.hp,100);assert.equal(tank.knockQueue[0].remaining,28);
  assert.ok(boss.hp<boss.max);assert.equal(boss.knockQueue,undefined);
  for(let n=0;n<30;n++){
    world.moveKnockback(tank,.005);
    assert.ok(tank.x<=-5);assert.equal(world.blocked(tank.x,tank.y,16),false);
  }
  assert.ok(tank.x> -10);assert.equal(tank.knockQueue.length,0);
});

test('C2-A 無敵時返回護衛點，分流至多八隻，Lv4 沿用單狼',()=>{
  const a=arena({enemies:Array.from({length:25},(_,i)=>mob(i*3,28,'tank'))});a.step();
  assert.equal(a.pack.snapshot().aggroCount,8);
  a.input.enemies=[];a.input.player.x=530;
  a.step(900);
  assert.ok(a.pack.bodies().every(w=>w.phase==='idle' && Math.abs(w.x-530)<95));
  a.pack.reset();a.input.level=4;a.input.enemies=[mob(500,23)];a.step(120);
  assert.equal(a.pack.activeCount(),1);assert.equal(a.pack.body().phase,undefined);
});

test('victory preserves the original wolves through pending attacks and 60 seconds of roaming',()=>{
  const a=arena({meteor:3.2,enemies:[mob(124,28),mob(144,28),mob(155,28)]});
  const wall=(x,y,r)=>x+r>73 && x-r<110 && y+r>-100 && y-r<0;
  let blockedSteps=0;
  const blocked=(x,y,r)=>{
    const intersects=wall(x,y,r);
    if(intersects)blockedSteps++;
    return intersects;
  };
  a.step();
  const wolves=Array.from(a.pack.bodies());
  const positions=wolves.map(w=>[w.x,w.y]);
  const events=a.events.length;
  const hp=a.input.enemies.map(e=>e.hp);
  const tracks=[[],[]];
  assert.equal(wolves.length,2);
  assert.ok(wolves.some(w=>w.flight || w.longHowl));
  a.pack.beginPeace();
  assert.deepEqual(wolves.map(w=>[w.x,w.y]),positions);
  assert.ok(wolves.every(wolf=>!wolf.flight && !wolf.longHowl && !wolf.howlT && !wolf.biteRemaining));
  for(let tick=0;tick<1200;tick++){
    const moving=tick>=300 && tick<600;
    if(moving){
      const [dx,dy]=[[1,0],[0,1],[-1,0],[0,-1]][Math.floor((tick-300)/75)];
      a.input.player.x+=8*dx;
      a.input.player.y+=8*dy;
    }
    a.pack.stepPeace({dt:.05,player:a.input.player,blocked});
    a.pack.tick(a.input);
    wolves.forEach((wolf,i)=>{
      assert.ok(!wall(wolf.x,wolf.y,15));
      const prior=tracks[i].at(-1);
      if(prior)assert.ok(Math.hypot(wolf.x-prior.x,wolf.y-prior.y)<=380*.05+1e-7);
      tracks[i].push({x:wolf.x,y:wolf.y,rx:wolf.x-a.input.player.x,ry:wolf.y-a.input.player.y,
        phase:wolf.phase,facing:wolf.facing});
    });
    assert.ok(Math.hypot(wolves[0].x-wolves[1].x,wolves[0].y-wolves[1].y)>=30-1e-6);
  }
  a.pack.bodies().forEach((wolf,i)=>{
    assert.equal(wolf,wolves[i]);
    assert.ok(Math.hypot(wolf.x-a.input.player.x,wolf.y-a.input.player.y)<=300);
    const stationary=tracks[i].slice(0,300), walking=tracks[i].slice(300,600);
    assert.ok(stationary.some(row=>row.phase==='roam'));
    assert.ok(stationary.some(row=>row.phase==='idle'));
    assert.equal(new Set(stationary.map(row=>row.facing)).size,2);
    assert.ok(Math.max(...walking.map(row=>row.rx))-Math.min(...walking.map(row=>row.rx))>100);
  });
  assert.notDeepEqual(tracks[0].slice(0,300).map(row=>row.phase),tracks[1].slice(0,300).map(row=>row.phase));
  assert.ok(blockedSteps>0,'peaceful wolves must exercise obstacle rejection');
  assert.equal(a.pack.activeCount(),2);
  assert.equal(a.events.length,events);
  assert.deepEqual(a.input.enemies.map(e=>e.hp),hp);
  a.pack.reset();
  assert.equal(a.pack.activeCount(),0);
  a.step();
  assert.equal(a.pack.activeCount(),2);
});
