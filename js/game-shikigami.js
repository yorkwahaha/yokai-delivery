// Ninth active skill: 式神・召喚 / shikigami. Coordinates use world space.
window.GAME_SHIKIGAMI = (() => {
  "use strict";
  const TIERS = Object.freeze([
    {maxHp:60, life:14, cooldown:18, speed:255, attackInterval:1.30, factor:2.5, seekRange:225, maxFollowDistance:275, aggroRange:155, aggroCap:2, aggroChance:.55},
    {maxHp:90, life:17, cooldown:17, speed:285, attackInterval:1.20, factor:3.2, seekRange:260, maxFollowDistance:315, aggroRange:180, aggroCap:3, aggroChance:.65},
    {maxHp:130,life:20, cooldown:15, speed:310, attackInterval:1.10, factor:4.0, seekRange:300, maxFollowDistance:355, aggroRange:200, aggroCap:3, aggroChance:.72},
    {maxHp:180,life:24, cooldown:14, speed:340, attackInterval:1.05, factor:4.9, seekRange:340, maxFollowDistance:400, aggroRange:225, aggroCap:4, aggroChance:.78},
    {maxHp:300,life:30, cooldown:12, speed:380, attackInterval:1.00, factor:5.4, seekRange:380, maxFollowDistance:450, aggroRange:250, aggroCap:8, aggroChance:.86}
  ]);
  const GROWTH_TIERS = {
    3:{white:{maxHp:120,factor:3.7,attackInterval:1.20,aggroCap:2},black:{maxHp:75,factor:1.82,attackInterval:1.32,aggroCap:1}},
    4:{white:{maxHp:170,factor:4.45,attackInterval:1.08,aggroCap:2},black:{maxHp:120,factor:2.55,attackInterval:1.16,aggroCap:2}}
  };
  const SPECIES = Object.freeze(["fox", "hound", "crow"]);
  const BOSS_DAMAGE_MULTIPLIER = 0.42;
  const AWAKENED_BOSS_FACTOR = 2.25;
  const SCAN_LIMIT = 128;
  const SCAN_INTERVAL = .20, AGGRO_INTERVAL = .55;
  const BODY_RADIUS = 15;
  const MOVE_STEP = 8;
  const BITE_HOLD = .75, FOLLOW_START = 42, FOLLOW_STOP = 12;
  const METEOR = Object.freeze({length:220, radius:45, windup:.12, dash:.20, recovery:.13,
    period:.85, stagger:.425, scale:1.5, lightKnock:75, heavyKnock:28});
  const METEOR_V1_SCALE = 2.25;
  const METEOR_KNOCK_INTERVAL = .65;
  const HOWL = Object.freeze({cooldown:7, radius:280, duration:.45, windup:.25, waveTime:.36, fade:.08, armorTime:3});
  const LONG_HOWL = Object.freeze({
    end:2.65, recovery:2.45, pulses:[.30,1.05,1.80],
    fade:.26, echoOpacity:[.86,.73], echoInnerRim:[.62,.72]
  });
  const EXPANDED_HOWL_RADIUS = 370;
  const ROAM = {
    white:{radius:[90,220],speed:[.35,.60],rest:[.6,1.8],deadline:[1.5,3]},
    black:{radius:[80,180],speed:[.25,.45],rest:[1.2,3],deadline:[2,4]}
  };
  const BLACK_FRAMES = new WeakMap();
  const houndPath = (pose, frame) => `assets/img/characters/shikigami/shikigami__sprite__hound-${pose}__f0${frame}.webp`;
  const houndIdle = houndPath("idle", 1);
  const CARD_ART_PATH = "assets/img/skills/shikigami/cards/shikigami__card.webp";
  const LEGACY_CARD = Object.freeze({ id: "shikigami", jp: "しきがみ・しょうかん",
    zh: "式神・召喚", type: "active", category: "召喚夥伴", artPath: CARD_ART_PATH,
    desc: "白狼主動追擊並吸引小怪。Lv5 喚出黑白雙狼分頭獵殺，一口擊倒普通怪、兩口擊倒坦克。Boss 不受嘲諷，撲咬另計傷害。" });
  const UPGRADES = Object.freeze([
    "白狼主動索敵 225px，生命 60、存續 14 秒，至多吸引 2 隻小怪",
    "生命 90、存續 17 秒。索敵增至 260px，至多吸引 3 隻小怪",
    "生命 130、存續 20 秒。索敵 300px，咬擊間隔 1.1 秒",
    "生命 180、存續 24 秒。索敵 340px，至多吸引 4 隻小怪",
    "覺醒・雙狼。每隻生命 300，存續 30 秒，召喚冷卻 12 秒；每 1 秒可撲咬一次，原地咬擊 .75 秒，合計吸引至多 8 隻小怪"
  ]);
  const GROWTH_DESC = "Lv1–2 白狼單體撲咬。Lv3 召喚黑狼，兩狼各自索敵；Lv4 強化撲咬與生命。Lv5 雙狼覺醒，白狼迅雷穿梭，黑狼冥牙破甲與三波狼嚎。";
  const CARD = Object.freeze({...LEGACY_CARD, desc:GROWTH_DESC});
  const V32_AWAKENING = "覺醒・雙狼。白狼迅雷穿梭群攻；黑狼冥牙重咬、破甲與三波狼嚎，首波恐懼。";
  const GROWTH_UPGRADES = Object.freeze([
    ...UPGRADES.slice(0,2),
    "召喚黑狼。兩狼各自索敵與單體撲咬，存續 20 秒，合計至多吸引 3 隻小怪。",
    "雙狼提高撲咬傷害、生命與攻速，存續 24 秒，合計至多吸引 4 隻小怪。",
    V32_AWAKENING
  ]);
  const ART_PATHS = Object.freeze({
    fox: "assets/img/vfx/skills/shikigami/shikigami__fox.webp",
    hound: houndIdle,
    crow: "assets/img/vfx/skills/shikigami/shikigami__crow.webp",
    attack: "assets/img/vfx/skills/shikigami/shikigami__attack.webp",
    vanish: "assets/img/vfx/skills/shikigami/shikigami__vanish.webp"
  });
  const SFX_PATHS = Object.freeze({
    summon: "assets/audio/sfx/skills/shikigami/shikigami__summon.mp3",
    attack: "assets/audio/sfx/skills/shikigami/shikigami__attack.mp3",
    hurt: "assets/audio/sfx/skills/shikigami/shikigami__hurt.mp3",
    vanish: "assets/audio/sfx/skills/shikigami/shikigami__vanish.mp3",
    meteorDash:"assets/audio/sfx/world/world__dash.mp3",
    meteorHit:"assets/audio/sfx/skills/shikigami/shikigami__attack.mp3",
    howl:"assets/audio/sfx/skills/shikigami/shikigami__summon.mp3",
    howlWave:"assets/audio/sfx/skills/shikigami/shikigami__howl__lv05.mp3"
  });
  const TRIAL_HOWL_PATH = "art/dev-runtime/audio/sfx/skills/shikigami/shikigami__howl__lv05.mp3";
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const distanceSquared = (a,b) => (a.x-b.x)**2+(a.y-b.y)**2;
  const targetable = e => !!e && e.hp > 0 && !e.dying && !e.vanish &&
    !e.done && !e.shield && !e.invulnerable && !e.untargetable && !(e.revealT > 0);
  function pathBlocked(from, to, blocked, radius) {
    if (!blocked) return false;
    const steps = Math.ceil(distance(from, to) / MOVE_STEP);
    for (let i = 1; i <= steps; i++)
      if (blocked(from.x + (to.x - from.x) * i / steps,
          from.y + (to.y - from.y) * i / steps, radius)) return true;
    return false;
  }
  function loadImage(path) {
    const image = new window.Image();
    image.decoding = "async";
    image.src = path;
    return image;
  }
  const wolfFrames = (pose, count = 4) => Array.from({ length: count }, (_, i) =>
    loadImage(`assets/img/characters/shikigami/shikigami__sprite__${pose}__f0${i + 1}.webp`));
  function loadBlackArt(art) {
    if (typeof window.Image !== "function" || art.black) return;
    art.black = { idle: wolfFrames("black-idle", 2), run: wolfFrames("black-run"), bite: wolfFrames("black-bite") };
  }
  function loadArt(species) {
    if (typeof window.Image !== "function") return {};
    if (species === "hound") {
      const frames = pose => [1, 2, 3, 4].map(n => loadImage(houndPath(pose, n)));
      const art = { hound: loadImage(ART_PATHS.hound), run: frames("run"), bite: frames("attack") };
      art.idle=[art.hound,loadImage(houndPath("idle",2))];
      art.whiteBite = wolfFrames("white-bite");
      art.summon = loadImage("assets/img/vfx/skills/shikigami/shikigami__summon.webp");
      art.vanish = loadImage("assets/img/vfx/skills/shikigami/shikigami__departure.webp");
      return art;
    }
    return Object.fromEntries([species, "attack", "vanish"].map(key => [key, loadImage(ART_PATHS[key])]));
  }
  function loadMeteorArt(art, historical = true) {
    if (art.meteor || typeof window.Image !== "function") return;
    const root = historical ? "art/dev-runtime/img/characters/shikigami/shikigami__sprite__black-" :
      "assets/img/characters/shikigami/shikigami__sprite__black-awakened-";
    const frames = pose => [1,2,3,4].map(i=>loadImage(root+pose+"__f0"+i+".webp"));
    const fx = part => loadImage("art/dev-runtime/img/vfx/skills/shikigami/shikigami__"+part+"__lv05.webp");
    art.meteor = {
      bite:frames("bite"),run:frames("run"),
      white:historical ? {aura:fx("white-aura"),tail:fx("white-tail")} : {aura:art.vanish,tail:art.vanish},
      black:historical ? {aura:fx("black-aura"),tail:fx("black-tail")} : {aura:art.vanish},
      flash:loadImage("assets/img/vfx/skills/hamaya/hamaya__impact.webp")
    };
  }
  function loadRoleArt(art,waveHowl=false,historical=true){
    if(typeof window.Image!=="function")return;
    if(!art.roles){
      art.roles={
        howl:loadImage("assets/img/vfx/skills/seal-nail/seal-nail__shockwave.webp"),
        fear:loadImage("assets/img/vfx/skills/violet-scent/violet-scent__bewildered.webp"),
        armor:loadImage("assets/img/vfx/skills/ice-ball/ice-ball__shard.webp"),
        bite:loadImage("assets/img/vfx/skills/ice-ball/ice-ball__impact.webp")
      };
    }
    if(waveHowl && !art.v31){
      art.roles.wave=loadImage("assets/img/vfx/enemies/ikari-umibozu/ikari-umibozu__warning-ring.webp");
      const root=historical?"art/dev-runtime/img/":"assets/img/";
      const frames=(prefix,count)=>Array.from({length:count},(_,i)=>loadImage(root+prefix+"__f0"+(i+1)+".webp"));
      const vfx=(name,count)=>frames("vfx/skills/shikigami/shikigami__"+name+"__lv05",count);
      art.v31={
        whiteAura:vfx("white-lightning-aura",6),
        whiteTail:vfx("white-lightning-tail",5),
        whiteHit:vfx("white-lightning-impact",4),
        blackAura:vfx("black-spirit-aura",5),
        blackHit:vfx("black-bite-impact",4),
        armor:vfx("armor-crack",3),
        howl:frames("characters/shikigami/shikigami__sprite__black-howl",6),
        wave:vfx("ink-howl-ring",6),
        fear:vfx("fear-mark",4)
      };
    }
  }
  function frameIndex(progress,count){
    return Math.max(0,Math.min(count-1,Math.floor(progress*count)));
  }
  function animationFrame(frames,progress){
    const frame=frames?.[frameIndex(progress,frames.length)];
    return frame?.naturalWidth ? frame : null;
  }
  // The painted leading edge is inset by a different amount in each frame.
  const WAVE_RIM_PX=[187,194,207,218,230,224];
  function spec(level, effectiveDamage = 1, mutations = [], meteor = false, growth = false) {
    const lv = Math.max(1, Math.min(5, Math.floor(Number(level) || 1)));
    const tier = TIERS[lv - 1], pair = growth && GROWTH_TIERS[lv];
    const base = pair ? {...tier,...pair.white} : tier;
    const fang = mutations.includes("mut_shikigami_fang") ? 1.25 : 1;
    const factor = base.factor * fang;
    const roles = meteor>=3 && lv===5;
    const meteorV2 = (meteor===2 || roles) && lv===5;
    const bossBase = meteor===2 ? .75 : AWAKENED_BOSS_FACTOR;
    const quick = mutations.includes("mut_shikigami_quick") ? .82 : 1;
    const guard = mutations.includes("mut_shikigami_guard") ? 1.30 : 1;
    return { ...base, level: lv, factor, damage: factor * effectiveDamage,
      maxHp: Math.round(base.maxHp * guard),
      life: base.life + (mutations.includes("mut_shikigami_life") ? 3 : 0),
      attackInterval: (meteor && lv===5 ? METEOR.period : base.attackInterval) * quick,
      ...(roles && {roles, waveHowl:meteor>=3.1, longHowl:meteor===3.2, biteInterval:base.attackInterval*quick}),
      attackRange: lv === 5 ? 48 : 38, followRadius: lv === 5 ? 62 : 48, fang,
      bossFactor: lv === 5 ? bossBase * fang : factor * BOSS_DAMAGE_MULTIPLIER,
      bossMultiplier: lv === 5 ? bossBase / base.factor : BOSS_DAMAGE_MULTIPLIER, maxAllies: lv === 5 || pair ? 2 : 1,
      ...(pair && {aggroCap:tier.aggroCap, whiteAggroCap:pair.white.aggroCap, black:{
        level:lv, maxHp:Math.round(pair.black.maxHp*guard), attackInterval:pair.black.attackInterval*quick,
        damage:pair.black.factor*fang*effectiveDamage, bossFactor:pair.black.factor*fang*BOSS_DAMAGE_MULTIPLIER,
        aggroCap:pair.black.aggroCap
      }}),
      meteorV2,
      maxEnemyScan: SCAN_LIMIT,
      cadenceEligible: false, critEligible: false, reachEligible: false };
  }
  function strikeDamage(target,cfg,effectiveDamage,blackBite=false){
    if(target.type==="boss")return (blackBite?3*cfg.fang:cfg.bossFactor)*effectiveDamage;
    if(cfg.level!==5)return cfg.damage;
    if(cfg.meteorV2){
      const maxHp=target.max ?? target.maxHp;
      if(!(Number.isFinite(maxHp) && maxHp>0))return 0;
      if(blackBite)return target.type==="tank" ? Math.ceil(maxHp/3)*cfg.fang : Math.ceil(maxHp/2);
      if(cfg.waveHowl)return target.type==="tank" ? Math.ceil(maxHp/8)*cfg.fang : Math.ceil(maxHp/4);
      return target.type==="tank" ? Math.ceil(Math.ceil(maxHp/2)/3)*cfg.fang : Math.ceil(maxHp/3);
    }
    return target.type==="tank" ? Math.ceil((target.max||target.hp)/2)*cfg.fang : target.hp;
  }
  function blackSprite(sprite) {
    if (BLACK_FRAMES.has(sprite)) return BLACK_FRAMES.get(sprite);
    const canvas = window.document?.createElement("canvas");
    if (!canvas) return sprite;
    canvas.width = Math.min(256, sprite.naturalWidth);
    canvas.height = Math.max(1, Math.round(sprite.naturalHeight * canvas.width / sprite.naturalWidth));
    const ctx = canvas.getContext("2d");
    if (!ctx) return sprite;
    ctx.drawImage(sprite, 0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = "rgba(21,28,44,.65)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    BLACK_FRAMES.set(sprite, canvas);
    return canvas;
  }

  function create({ species = "fox", random = Math.random } = {}) {
    const kind = SPECIES.includes(species) ? species : "fox";
    const slots = ["white", "black"].map(coat => ({coat, body:null, cooldown:0, effect:null, taunted:new Set()}));
    const candidates = [];
    let meteorTime=0, knockReadyAt=new WeakMap();
    let armorEnds=new WeakMap(), fearEnds=new WeakMap(), howlReadyAt=0, howlScanAt=0, lastEnemyCount=-1;
    let howlWave=null, echoWave=null;
    const isFeared=e => (fearEnds.get(e)??0)>meteorTime;
    const armorMultiplier=e => (armorEnds.get(e)??0)>meteorTime ? (e.type==="boss"?1.10:1.20) : 1;
    let paused = false, peaceful = false, previousSpec = null, scanAt = 0, scanCursor = 0, aggroAt = 0;
    const preferred = () => slots[0].body || slots[1].body;
    const hostile = (enemy,player,ally,cfg) => targetable(enemy) &&
      distanceSquared(enemy,player) <= cfg.maxFollowDistance ** 2 &&
      distanceSquared(enemy,ally) <= cfg.seekRange ** 2;
    const validTaunt = (enemy,player,ally,cfg) => ally && ally.hp > 0 && targetable(enemy) &&
      enemy.type !== "boss" && !(enemy.confusedT > 0) &&
      distanceSquared(ally,player) <= cfg.maxFollowDistance ** 2 &&
      distanceSquared(enemy,ally) <= cfg.aggroRange ** 2 &&
      distanceSquared(enemy,player) <= (cfg.maxFollowDistance + cfg.aggroRange) ** 2;

    function dismiss(slot,event,onEvent) {
      const ally = slot.body;
      if (!ally) return;
      slot.effect = {x:ally.x,y:ally.y,facing:ally.facing,species:ally.species,kind:"vanish",life:.3};
      if(ally.roam)slot.roamSeed=ally.roam.seed;
      slot.body = null;
      slot.taunted.clear();
      scanAt = 0;
      onEvent?.(event, ally.species);
    }
    function reset() {
      for (const slot of slots) {
        slot.body = slot.effect = null;
        slot.cooldown = 0;
        slot.roamSeed = undefined;
        slot.taunted.clear();
      }
      candidates.length = 0;
      meteorTime=0;
      knockReadyAt=new WeakMap();
      armorEnds=new WeakMap();
      fearEnds=new WeakMap();
      howlReadyAt=howlScanAt=0;
      howlWave=echoWave=null;
      lastEnemyCount=-1;
      paused = peaceful = false;
      previousSpec = null;
      scanAt = scanCursor = aggroAt = 0;
    }
    function summon(slot,peer,player,cfg,blocked,onEvent) {
      const side = slot.coat === "black" ? 1 : -1;
      const spacing = cfg.maxAllies === 2 ? 80 : kind === "hound" ? 58 : 30;
      const spots = [[spacing*side,28],[spacing*side,-26],[-spacing*side,28],[-spacing*side,-26],
        [30*side,28],[-30*side,28],[0,0]];
      for (const [dx,dy] of spots) {
        const point = {x:player.x+dx,y:player.y+dy};
        if (blocked?.(point.x,point.y,BODY_RADIUS) || pathBlocked(player,point,blocked,BODY_RADIUS) ||
            (peer && distanceSquared(point,peer) < (BODY_RADIUS*2)**2)) continue;
        const hp=slot.coat==="black" && cfg.black ? cfg.black.maxHp : cfg.maxHp;
        slot.body = {...point, hp, maxHp:hp, life:cfg.life, maxLife:cfg.life,
          coat:slot.coat, species:cfg.maxAllies===2 ? "hound" : kind, scale:cfg.level===5 ? 1.5 : 1,
          facing:1, invulnerable:0, walkTime:0, biteRemaining:0, attackTimer:.25, target:null, following:false};
        if (slot.body.species === "hound")
          slot.effect = {...point, facing:1, species:"hound", kind:"summon", life:.48};
        slot.cooldown = cfg.cooldown;
        scanAt = aggroAt = 0;
        onEvent?.("summon", slot.body.species);
        return;
      }
      // Avoid probing the same blocked summon spots on every simulation substep.
      slot.cooldown = .25;
    }
    function moveTowards(ally,peer,point,dt,speed,blocked,player,leash,guarding=false) {
      const dx=point.x-ally.x, dy=point.y-ally.y, d=Math.hypot(dx,dy);
      if(d<.5)return;
      const step=Math.min(speed*Math.min(dt,.25),d), angle=Math.atan2(dy,dx);
      const side=ally.detourSide || 1;
      const offsets=[0,side*.8,-side*.8,side*1.6,-side*1.6];
      for(let left=step;left>.01;left-=MOVE_STEP){
        const length=Math.min(left,MOVE_STEP);
        const separation=distanceSquared(ally,player);
        const playerFloor=guarding && ally.roam ? Math.min(58**2,separation) : 0;
        const peerLimit=peer ? Math.min((BODY_RADIUS*2)**2,distanceSquared(ally,peer)) : 0;
        let moved=false;
        for(const offset of offsets){
          const vx=Math.cos(angle+offset)*length, vy=Math.sin(angle+offset)*length;
          const x=ally.x+vx, y=ally.y+vy;
          const playerDistance=(x-player.x)**2+(y-player.y)**2;
          if(playerDistance>Math.max(leash**2,separation) || playerDistance<playerFloor-1e-6 ||
              (peer && (x-peer.x)**2+(y-peer.y)**2<peerLimit) || blocked?.(x,y,BODY_RADIUS))continue;
          ally.x=x; ally.y=y;
          if(offset)ally.detourSide=Math.sign(offset);
          if(guarding){
            if(Math.abs(dx)>=18 && vx*dx>0 && Math.abs(vx)>=length*.40)ally.facing=Math.sign(vx);
          }else if(Math.abs(vx)>=.2)ally.facing=Math.sign(vx);
          moved=true;
          break;
        }
        if(!moved)break;
      }
    }
    function moveFlight(ally,player,cfg,blocked) {
      const f=ally.flight;
      const wanted=f.len*Math.min(1,(f.age-METEOR.windup)/METEOR.dash);
      while(wanted-f.moved>1e-7){
        const step=Math.min(MOVE_STEP,wanted-f.moved);
        const x=ally.x+step*f.dx,y=ally.y+step*f.dy;
        if(blocked?.(x,y,BODY_RADIUS) || (x-player.x)**2+(y-player.y)**2>cfg.maxFollowDistance**2)return false;
        ally.x=x;ally.y=y;f.moved+=step;
      }
      return true;
    }
    function beginPeace(){
      if(peaceful)return;
      peaceful=true;
      candidates.length=0;
      howlWave=echoWave=null;
      for(const slot of slots){
        slot.taunted.clear();
        const ally=slot.body;
        if(!ally)continue;
        ally.target=ally.chasing=ally.avoidTarget=null;
        ally.howlReleaseAt=null;
        ally.longHowl=null;
        ally.howlT=0;
        ally.biteRemaining=0;
        ally.flight=null;
        ally.following=false;
        ally.peaceAge=0;
        if(ally.phase && !["idle","roam","catch-up"].includes(ally.phase))
          ally.phase="idle";
      }
    }
    function ensurePeaceRoam(slot,ally,index){
      if(ally.roam)return;
      const profile=ROAM[ally.coat];
      ally.roam={seed:slot.roamSeed ?? (index===0 ? 0x9e3779b9 : 0x85ebca6b)};
      ally.roam.readyAt=meteorTime+roamBetween(ally.roam,profile.rest);
    }
    function stepPeace({dt,player,blocked}){
      const cfg=previousSpec;
      if(!peaceful || !cfg || !(dt>0))return;
      meteorTime+=dt;
      for(const [i,slot] of slots.entries()){
        if(slot.effect && (slot.effect.life-=dt)<=0)slot.effect=null;
        const ally=slot.body;
        if(!ally)continue;
        ally.peaceAge+=dt;
        if(ally.trail?.length)ally.trail=ally.trail.filter(p=>(p.life-=dt)>0);
        if(ally.flashes?.length)ally.flashes=ally.flashes.filter(p=>(p.life-=dt)>0);
        if(ally.flash && (ally.flash.life-=dt)<=0)ally.flash=null;
        ensurePeaceRoam(slot,ally,i);
        roamV3(ally,slots[1-i].body,player,cfg,blocked,dt);
      }
    }
    function chooseTarget(ally,otherTarget,player,cfg) {
      let normal=null, boss=null, normalScore=Infinity, bossScore=Infinity;
      // Keep a reachable lock while the bounded scan samples a different slice.
      for(let i=-1;i<candidates.length;i++){
        const enemy=i<0 ? ally.target : candidates[i];
        if(enemy===ally.avoidTarget || !hostile(enemy,player,ally,cfg))continue;
        const nearWolf=distanceSquared(enemy,ally), nearPlayer=distanceSquared(enemy,player);
        if(enemy.type==="boss"){
          if(nearWolf<bossScore){bossScore=nearWolf;boss=enemy;}
          continue;
        }
        const ranged=enemy.type==="shooter" || enemy.type==="shiome";
        if(cfg.roles && ally.coat==="black"){
          const priority=enemy.type==="tank"?2:ranged||enemy.elite||enemy.rank==="elite"?1:0;
          const score=nearWolf+.30*nearPlayer-priority*cfg.seekRange**2*2;
          if(score<normalScore){normalScore=score;normal=enemy;}
          continue;
        }
        if(enemy===otherTarget)continue;
        const score=ally.coat==="white" ? nearPlayer+.30*nearWolf
          : nearWolf*.42-nearPlayer*.36-(ranged ? 380**2*.38 : 0);
        if(score<normalScore){normalScore=score;normal=enemy;}
      }
      return (cfg.roles && ally.coat==="black") || normal?.oniSpectator ? boss||normal : normal||boss;
    }
    function refreshTargets(enemies,player,cfg) {
      candidates.length=0;
      const count=Math.min(SCAN_LIMIT,enemies.length);
      for(let i=0;i<count;i++){
        const e=enemies[(scanCursor+i)%enemies.length];
        if(targetable(e))candidates.push(e);
      }
      scanCursor=enemies.length ? (scanCursor+count)%enemies.length : 0;
      const white=slots[0].body,black=slots[1].body;
      if(white)white.target=chooseTarget(white,null,player,cfg);
      if(black)black.target=chooseTarget(black,white?.target,player,cfg);
    }
    function refreshAggro(player,cfg,dt) {
      for(const slot of slots){
        const limit=slot.coat==="white" ? cfg.whiteAggroCap : cfg.black?.aggroCap;
        let retained=0;
        for(const e of slot.taunted){
          if(!validTaunt(e,player,slot.body,cfg))slot.taunted.delete(e);
          else if(limit!==undefined && ++retained>limit)slot.taunted.delete(e);
        }
      }
      aggroAt-=dt;
      if(aggroAt>0)return;
      aggroAt=AGGRO_INTERVAL;
      const [white,black]=slots;
      const cap=cfg.aggroCap/cfg.maxAllies;
      const whiteCap=cfg.whiteAggroCap ?? cap, blackCap=cfg.black?.aggroCap ?? cap;
      for(const e of candidates){
        if(white.taunted.has(e)||black.taunted.has(e))continue;
        const a=white.taunted.size<whiteCap && validTaunt(e,player,white.body,cfg);
        const b=black.taunted.size<blackCap && validTaunt(e,player,black.body,cfg);
        if((a||b) && random()<cfg.aggroChance){
          const slot=b && (!a || distanceSquared(e,black.body)<distanceSquared(e,white.body)) ? black : white;
          slot.taunted.add(e);
        }
        if(white.taunted.size>=whiteCap && (!black.body || black.taunted.size>=blackCap))break;
      }
    }
    // Score only the periodically refreshed sample. Actual swept hits use the live enemy list.
    function sweepRadius(e,cfg){
      return METEOR.radius+(e.r ?? (e.type==="boss"?cfg.bossBodyRadius:16));
    }
    function planDash(ally,peer,target,player,cfg,blocked) {
      const base=Math.atan2(target.y-ally.y,target.x-ally.x);
      const nearby=candidates.filter(e=>hostile(e,player,ally,cfg) && distance(e,ally)<=METEOR.length+sweepRadius(e,cfg));
      if (!nearby.includes(target)) nearby.push(target);
      let best=null, bestScore=0;
      for (const offset of [0,.32,-.32,.72,-.72,1.35,-1.35,2.1,-2.1,Math.PI]) {
        const angle=base+offset, dx=Math.cos(angle),dy=Math.sin(angle);
        let len=0;
        for(let next=MOVE_STEP;len<METEOR.length;next+=MOVE_STEP){
          const step=Math.min(next,METEOR.length), x=ally.x+dx*step, y=ally.y+dy*step;
          if ((x-player.x)**2+(y-player.y)**2>cfg.maxFollowDistance**2 || blocked?.(x,y,BODY_RADIUS)) break;
          len=step;
        }
        if(len<12)continue;
        let score=0;
        for(const e of nearby){
          const along=Math.max(0,Math.min(len,(e.x-ally.x)*dx+(e.y-ally.y)*dy));
          const point={x:ally.x+along*dx,y:ally.y+along*dy};
          if(distanceSquared(e,point)>sweepRadius(e,cfg)**2)continue;
          // Visibility to the contact point matters near thin alley walls.
          if(pathBlocked(point,e,blocked,3))continue;
          score+=1+1/(1+distance(e,player)/100);
        }
        if(!score)continue;
        const end={x:ally.x+dx*len,y:ally.y+dy*len};
        score+=.30*len/METEOR.length-.18*distance(end,player)/cfg.maxFollowDistance;
        if(peer)score+=.32*Math.min(1,distance(end,peer.flight?.end||peer)/160);
        if(score>bestScore){bestScore=score;best={dx,dy,len,end};}
      }
      return best;
    }
    function guardV2(ally,peer,player,cfg,blocked,dt){
      const side=ally.coat==="black"?1:-1;
      const spots=[[120*side,28],[0,120*side],[84*side,84*side],[0,-120*side]];
      const open=spots.map(([dx,dy])=>({x:player.x+dx,y:player.y+dy}))
        .find(point=>!pathBlocked(player,point,blocked,BODY_RADIUS));
      const goal=open||player, gap=distance(ally,goal);
      const stop=open?FOLLOW_STOP:65;
      const start=open?FOLLOW_START:90;
      if(gap>start)ally.following=true;
      else if(gap<=stop+1e-6)ally.following=false;
      const oldX=ally.x,oldY=ally.y;
      if(ally.following){
        const speed=Math.min(cfg.speed,Math.max(28,(gap-stop)*5),(gap-stop)/Math.min(dt,.25));
        moveTowards(ally,peer,goal,dt,speed,blocked,player,cfg.maxFollowDistance,true);
      }
      const moving=Math.hypot(ally.x-oldX,ally.y-oldY)>.01;
      ally.walkTime=moving?ally.walkTime+dt:0;
      ally.phase=moving?"follow":"idle";
    }
    function roamBetween(roam,[min,max]){
      roam.seed=Math.imul(roam.seed,1664525)+1013904223>>>0;
      return min+(max-min)*(roam.seed/4294967296);
    }
    function roamV3(ally,peer,player,cfg,blocked,dt){
      const roam=ally.roam, profile=ROAM[ally.coat];
      const gap=distance(ally,player);
      if(gap>300)roam.catchingUp=true;
      if(gap<=210)roam.catchingUp=false;
      let point=roam.point,speed=roam.speed;
      if(roam.catchingUp){
        roam.point=null;
        point=player;
        speed=Math.min(cfg.speed,Math.max(cfg.speed*.55,(gap-200)*2.5));
      }else{
        if(roam.engaged || ally.phase==="seek" || ally.phase==="howl" || ally.phase==="catch-up"){
          roam.engaged=false;
          roam.point=point=null;
          roam.readyAt=meteorTime+roamBetween(roam,profile.rest);
        }
        if(!point && meteorTime>=roam.readyAt){
          const angle=roamBetween(roam,[0,Math.PI*2]);
          for(let i=0;i<10;i++){
            const direction=angle+i*Math.PI/5, radius=roamBetween(roam,profile.radius);
            const candidate={x:player.x+Math.cos(direction)*radius,y:player.y+Math.sin(direction)*radius};
            const move=distance(ally,candidate);
            if(move<38 || move>185 || (peer && distanceSquared(peer,candidate)<52**2))continue;
            const dx=candidate.x-ally.x,dy=candidate.y-ally.y;
            const closest=Math.max(0,Math.min(1,((player.x-ally.x)*dx+(player.y-ally.y)*dy)/(move*move)));
            const nearPlayer=(ally.x+closest*dx-player.x)**2+(ally.y+closest*dy-player.y)**2;
            if(nearPlayer<Math.min(58**2,gap*gap)-1e-6 || pathBlocked(ally,candidate,blocked,BODY_RADIUS))continue;
            point=roam.point=candidate;
            speed=roam.speed=cfg.speed*roamBetween(roam,profile.speed);
            roam.deadline=meteorTime+roamBetween(roam,profile.deadline);
            break;
          }
          if(!point)roam.readyAt=meteorTime+roamBetween(roam,profile.rest);
        }
        if(point && (distance(ally,point)<=FOLLOW_STOP+.01 || distanceSquared(point,player)>300**2 || meteorTime>=roam.deadline)){
          roam.point=point=null;
          roam.readyAt=meteorTime+roamBetween(roam,profile.rest);
        }
        if(point)speed=Math.min(speed,Math.max(26,(distance(ally,point)-FOLLOW_STOP)*5),
          (distance(ally,point)-FOLLOW_STOP)/Math.min(dt,.25));
      }
      const x=ally.x,y=ally.y;
      if(point)moveTowards(ally,peer,point,dt,speed,blocked,player,cfg.maxFollowDistance,true);
      const moving=Math.hypot(ally.x-x,ally.y-y)>.01;
      ally.walkTime=moving?ally.walkTime+dt:0;
      if(cfg.roles)ally.phase=moving?(roam.catchingUp?"catch-up":"roam"):"idle";
      if(moving)roam.looked=false;
      else if(!point && !roam.looked && meteorTime>=roam.readyAt-.4){
        const glance=player.x-ally.x;
        if(Math.abs(glance)>38)ally.facing=Math.sign(glance);
        roam.looked=true;
      }
    }
    function sweep(slot,ally,from,flight,enemies,cfg,effectiveDamage,blocked,hit,knock,onEvent){
      const len=distance(ally,from);
      if(!len)return;
      for(const e of enemies){
        if(!targetable(e)||flight.hit.has(e))continue;
        const r=sweepRadius(e,cfg);
        if(e.x<Math.min(from.x,ally.x)-r || e.x>Math.max(from.x,ally.x)+r ||
           e.y<Math.min(from.y,ally.y)-r || e.y>Math.max(from.y,ally.y)+r)continue;
        const along=Math.max(0,Math.min(len,(e.x-from.x)*flight.dx+(e.y-from.y)*flight.dy));
        const point={x:from.x+flight.dx*along,y:from.y+flight.dy*along};
        if(distanceSquared(point,e)>r*r || pathBlocked(point,e,blocked,3))continue;
        const damage=strikeDamage(e,cfg,effectiveDamage), hpBefore=e.hp;
        if(!damage)continue;
        flight.hit.add(e);
        hit?.(e,damage,"shikigami",cfg.roles && e.type!=="boss");
        if(peaceful || slot.body!==ally)return;
        if(cfg.meteorV2 && e.hp>=hpBefore)continue;
        if(e.hp>0 && e.type!=="boss" && knock &&
          (!cfg.meteorV2 || (!e.knockQueue?.length && meteorTime+1e-9>=(knockReadyAt.get(e)??0)))){
          knock(e,e.type==="tank"?METEOR.heavyKnock:METEOR.lightKnock,from);
          if(cfg.meteorV2)knockReadyAt.set(e,meteorTime+METEOR_KNOCK_INTERVAL);
        }
        const flash={x:e.x,y:e.y,life:.10};
        if(cfg.meteorV2)ally.flashes.push(flash);
        if(!flight.cued){
          flight.cued=true;
          if(!cfg.meteorV2)ally.flash=flash;
          onEvent?.("meteorHit",ally.species);
        }
      }
    }
    function meteorTick(slot,peer,player,enemies,cfg,effectiveDamage,blocked,hit,knock,onEvent,dt){
      const ally=slot.body;
      ally.trail=ally.trail.filter(p=>(p.life-=dt)>0);
      if(ally.flash && (ally.flash.life-=dt)<=0)ally.flash=null;
      if(cfg.meteorV2 && ally.flashes.length)ally.flashes=ally.flashes.filter(p=>(p.life-=dt)>0);
      if(!ally.flight){
        const inRange=distanceSquared(ally,player)<=cfg.maxFollowDistance**2;
        const target=inRange && hostile(ally.target,player,ally,cfg) ? ally.target : null;
        const guard={x:player.x+(ally.coat==="black"?80:-80),y:player.y+28};
        const at=target || (inRange?guard:player);
        // Re-establish alternating entries when a new group appears after an idle window.
        if(target && ally.attackTimer<=1e-9 && peer?.flight && peer.flight.age<=dt+1e-9)
          ally.attackTimer=cfg.attackInterval/2-peer.flight.age;
        if(target && ally.attackTimer<=1e-9){
          const route=planDash(ally,peer,target,player,cfg,blocked);
          if(route){
            ally.flight={...route,age:0,moved:0,hit:new Set(),ghost:0};
            ally.phase="windup"; ally.windups++;
            ally.facing=Math.sign(route.dx)||ally.facing;
            ally.attackTimer=cfg.attackInterval;
          }else ally.attackTimer=.10;
        }
        if(!ally.flight){
          if(cfg.meteorV2 && !target){
            if(cfg.roles)roamV3(ally,peer,player,cfg,blocked,dt);
            else guardV2(ally,peer,player,cfg,blocked,dt);
            return;
          }
          ally.phase=target ? "seek" : distance(ally,at)>FOLLOW_STOP ? "follow" : "idle";
          if(ally.phase!=="idle"){
            const old={x:ally.x,y:ally.y};
            moveTowards(ally,peer,at,dt,cfg.speed,blocked,player,cfg.maxFollowDistance);
            ally.walkTime=distance(old,ally)>.01?ally.walkTime+dt:0;
          }else ally.walkTime=0;
          return;
        }
      }
      const f=ally.flight;
      f.age+=dt;
      if(f.age<METEOR.windup)return;
      if(ally.phase==="windup"){ally.phase="dash";onEvent?.("meteorDash",ally.species);}
      if(ally.phase==="dash"){
        const from={x:ally.x,y:ally.y};
        const stopped=!moveFlight(ally,player,cfg,blocked);
        const ghosts=cfg.meteorV2?3:4;
        if(f.moved>f.ghost*f.len/ghosts && f.ghost<ghosts){
          ally.trail.push({...from,facing:ally.facing,frame:f.ghost++,life:.24});
        }
        sweep(slot,ally,from,f,enemies,cfg,effectiveDamage,blocked,hit,knock,onEvent);
        if(peaceful || slot.body!==ally)return;
        if(stopped || f.age>=METEOR.windup+METEOR.dash-1e-9){
          ally.phase="recovery";ally.dashes++;ally.contacts+=f.hit.size;
          if(!f.hit.size)ally.emptyDashes++;
          f.hit.clear();
          if(stopped)f.age=Math.max(f.age,METEOR.windup+METEOR.dash);
        }
      }
      if(f.age>=METEOR.windup+METEOR.dash+METEOR.recovery-1e-9){
        ally.flight=null;ally.phase="seek";
      }
    }
    function applyFear(enemy){
      fearEnds.set(enemy,meteorTime+(enemy.type==="tank"?1:2));
    }
    function releaseHowl(ally,enemies,onEvent,start=meteorTime){
      ally.howlReleaseAt=null;
      if(!ally.longHowl)ally.howlT=HOWL.waveTime;
      ally.phase="howl";
      ally.howls++;
      const origin={x:ally.x,y:ally.y}, distances=new WeakMap();
      for(const e of enemies)distances.set(e,distance(e,origin));
      howlWave={...origin,start,radius:0,distances,hit:new WeakSet(),long:!!ally.longHowl};
      if(!ally.longHowl)onEvent?.("howlWave",ally.species);
    }
    function advanceLongHowl(ally,enemies,onEvent){
      const howl=ally.longHowl;
      if(!howl)return false;
      const age=meteorTime-howl.start+1e-9;
      if(ally.phase==="howl-windup" && age>=HOWL.windup)onEvent?.("howlWave",ally.species);
      while(howl.pulse<LONG_HOWL.pulses.length && age>=LONG_HOWL.pulses[howl.pulse]){
        const pulse=howl.pulse++, start=howl.start+LONG_HOWL.pulses[pulse];
        if(!pulse){
          releaseHowl(ally,enemies,onEvent,start);
          advanceHowl(enemies);
        }else echoWave={x:ally.x,y:ally.y,start,pulse};
      }
      if(age>=LONG_HOWL.end){
        ally.longHowl=null;
        return false;
      }
      ally.phase=age<HOWL.windup ? "howl-windup" : age<LONG_HOWL.recovery ? "howl" : "howl-recovery";
      return true;
    }
    function advanceHowl(enemies){
      if(!howlWave)return;
      const wave=howlWave, age=meteorTime-wave.start;
      const end=HOWL.waveTime+(wave.long?LONG_HOWL.fade:HOWL.fade);
      if(wave.radius>=HOWL.radius){
        if(age>=end)howlWave=null;
        return;
      }
      const previousRadius=wave.radius;
      wave.radius=HOWL.radius*Math.max(0,Math.min(1,age/HOWL.waveTime));
      for(const e of enemies){
        if(e.type==="boss" || wave.hit.has(e))continue;
        const current=distance(e,wave);
        const previous=wave.distances.get(e)??current;
        wave.distances.set(e,current);
        if(!targetable(e))continue;
        const before=previous-previousRadius, after=current-wave.radius;
        if((before>=0 && after<=0) || (before<0 && after>=0)){
          wave.hit.add(e);
          applyFear(e);
        }
      }
      if(age>=end)howlWave=null;
    }
    function tryHowl(ally,enemies,onEvent,cfg){
      if(meteorTime<Math.max(howlReadyAt,howlScanAt) || enemies.length<3)return false;
      const targets=enemies.filter(e=>targetable(e) && e.type!=="boss" && distanceSquared(e,ally)<=HOWL.radius**2);
      if(targets.length<3){howlScanAt=meteorTime+.20;return false;}
      howlReadyAt=meteorTime+HOWL.cooldown;
      if(cfg.waveHowl){
        if(cfg.longHowl)ally.longHowl={start:meteorTime,pulse:0};
        else ally.howlReleaseAt=meteorTime+HOWL.windup;
        ally.phase="howl-windup";
        return true;
      }
      for(const e of targets)applyFear(e);
      ally.howlT=HOWL.duration;
      ally.phase="howl";
      ally.howls++;
      onEvent?.("howl",ally.species);
      return true;
    }
    function tick({dt,level=0,player,enemies=[],effectiveDamage=1,mutations=[],blocked,hit,knock,onEvent,meteor=false,growth=false,bossBodyRadius=16,roamSeed=0}={}) {
      if(!(dt>0)||!player||paused||peaceful)return;
      for(const slot of slots)if(slot.effect&&(slot.effect.life-=dt)<=0)slot.effect=null;
      if(!(level>0)){
        for(const slot of slots)dismiss(slot,"vanish",onEvent);
        return;
      }
      meteor=level===5 && meteor;
      const cfg=spec(level,effectiveDamage,mutations,meteor,growth);
      if(meteor)cfg.bossBodyRadius=bossBodyRadius;
      if(cfg.meteorV2 || cfg.black)meteorTime+=dt;
      if(cfg.waveHowl)advanceHowl(enemies);
      if(echoWave && meteorTime-echoWave.start>=HOWL.waveTime+LONG_HOWL.fade)echoWave=null;
      for(const [i,slot] of slots.entries()){
        if(i>=cfg.maxAllies){dismiss(slot,"vanish",onEvent);slot.cooldown=0;continue;}
        if(previousSpec && cfg.level>previousSpec.level){
          slot.cooldown=Math.max(0,slot.cooldown-Math.max(0,previousSpec.cooldown-cfg.cooldown));
          scanAt=0;
        }
        slot.cooldown=Math.max(0,slot.cooldown-dt);
        if(!slot.body && slot.cooldown===0)summon(slot,slots[1-i].body,player,cfg,blocked,onEvent);
        const ally=slot.body;
        if(!ally)continue;
        const stats=(i===1 && cfg.black) || cfg;
        if(ally.maxHp!==stats.maxHp || ally.maxLife!==cfg.life){
          ally.hp=Math.max(0,ally.hp+stats.maxHp-ally.maxHp);
          ally.life+=cfg.life-ally.maxLife;
          ally.maxHp=stats.maxHp;
          ally.maxLife=cfg.life;
        }
        ally.species=cfg.maxAllies===2 ? "hound" : kind;
        ally.scale=meteor && !cfg.meteorV2 ? METEOR_V1_SCALE : cfg.level===5 ? METEOR.scale : 1;
        const blackBite=cfg.roles && i===1;
        if(meteor && !ally.phase)Object.assign(ally,{phase:"idle",trail:[],flashes:[],windups:0,dashes:0,emptyDashes:0,contacts:0,
          meteorV2:cfg.meteorV2,blackBite,waveHowl:cfg.waveHowl,howlT:0,howls:0,bites:0,following:cfg.meteorV2,biteRemaining:0,
          attackTimer:blackBite?.25:i===1?METEOR.stagger:0});
        if((cfg.roles || cfg.black) && !ally.roam){
          ally.roam={seed:slot.roamSeed ?? ((roamSeed^(i===0?0x9e3779b9:0x85ebca6b))>>>0)};
          ally.roam.readyAt=meteorTime+roamBetween(ally.roam,ROAM[ally.coat].rest);
        }
        if(!meteor && ally.phase)Object.assign(ally,{phase:null,flight:null,trail:null,flash:null,flashes:null,meteorV2:false});
        ally.life-=dt;
        if(ally.avoidTarget && (ally.avoidTime-=dt)<=0)ally.avoidTarget=null;
        ally.invulnerable=Math.max(0,ally.invulnerable-dt);
        ally.biteRemaining=Math.max(0,ally.biteRemaining-dt);
        ally.attackTimer=Math.max(0,Math.min(ally.attackTimer,blackBite?cfg.biteInterval:stats.attackInterval)-dt);
        if(ally.life<=0 || ally.hp<=0)dismiss(slot,ally.hp<=0?"death":"expire",onEvent);
      }
      previousSpec=cfg;
      if(!preferred())return;
      scanAt-=dt;
      if((cfg.roles || cfg.black) && enemies.length!==lastEnemyCount){lastEnemyCount=enemies.length;scanAt=howlScanAt=0;}
      if(scanAt<=0){
        if(meteor || cfg.black)for(const {body} of slots){
          if(body?.target && !enemies.includes(body.target))body.target=null;
        }
        refreshTargets(enemies,player,cfg);
        if((meteor || cfg.black) && slots[1].body && !slots[1].body.target){
          const shared=slots[0].body?.target;
          if(hostile(shared,player,slots[1].body,cfg))slots[1].body.target=shared;
        }
        scanAt=SCAN_INTERVAL;
      }
      refreshAggro(player,cfg,dt);

      for(const [i,slot] of slots.entries()){
        const ally=slot.body;
        if(!ally)continue;
        const peer=slots[1-i].body;
        if(meteor && !ally.blackBite){
          meteorTick(slot,peer,player,enemies,cfg,effectiveDamage,blocked,hit,knock,onEvent,dt);
          if(peaceful || !slot.body)return;
          continue;
        }
        const separation=distanceSquared(ally,player);
        const target=separation<=cfg.maxFollowDistance**2 && hostile(ally.target,player,ally,cfg) ? ally.target : null;
        if(cfg.black && target)ally.roam.engaged=true;
        const reach=cfg.attackRange+(target?.r||0);
        const canBite=target && distanceSquared(target,ally)<=reach**2 && !pathBlocked(ally,target,blocked,3);
        const oldX=ally.x, oldY=ally.y;
        if(ally.blackBite){
          if(ally.flash && (ally.flash.life-=dt)<=0)ally.flash=null;
          ally.howlT=Math.max(0,ally.howlT-dt);
          if(ally.howlReleaseAt && meteorTime+1e-9>=ally.howlReleaseAt)releaseHowl(ally,enemies,onEvent);
          if(advanceLongHowl(ally,enemies,onEvent) || ally.howlReleaseAt || ally.howlT>1e-9 ||
            (separation<=cfg.maxFollowDistance**2 && ally.biteRemaining<=1e-9 && tryHowl(ally,enemies,onEvent,cfg))){
            ally.walkTime=0;
            if(ally.longHowl)ally.following=false;
            continue;
          }
          if(!target){roamV3(ally,peer,player,cfg,blocked,dt);continue;}
          ally.phase="seek";
        }
        if(ally.biteRemaining>1e-9 && separation<=cfg.maxFollowDistance**2){
          ally.walkTime=0;
          ally.following=false;
          continue; // Finish the bite pose before moving on, even when the victim dies.
        }
        if(separation>cfg.maxFollowDistance**2){
          ally.following=false;
          moveTowards(ally,peer,player,dt,cfg.speed,blocked,player,cfg.maxFollowDistance);
        }else if(target&&!canBite){
          ally.following=false;
          if(ally.chasing!==target){
            ally.chasing=target;
            ally.bestChaseDistance=distance(target,ally);
            ally.stuckTime=0;
          }
          moveTowards(ally,peer,target,dt,cfg.speed,blocked,player,cfg.maxFollowDistance);
          const remaining=distance(target,ally);
          if(remaining<ally.bestChaseDistance-2){
            ally.bestChaseDistance=remaining;
            ally.stuckTime=0;
          }else if((ally.stuckTime+=Math.min(dt,.25))>=.5){
            ally.avoidTarget=target;
            ally.avoidTime=.8;
            ally.target=null;
            scanAt=0;
          }
        }else if(!target && cfg.black){
          roamV3(ally,peer,player,cfg,blocked,dt);
          continue;
        }else if(!target){
          const spacing=cfg.maxAllies===2?80:ally.species==="hound"?58:30;
          const at={x:player.x+(i===1?spacing:-spacing),y:player.y+28};
          const gap=distance(ally,at);
          // Loose formation: hysteresis prevents tiny corrective movements every frame.
          if(gap>FOLLOW_START)ally.following=true;
          else if(gap<=FOLLOW_STOP)ally.following=false;
          if(ally.following){
            const speed=Math.min(cfg.speed,Math.max(95,gap*4),Math.max(0,gap-FOLLOW_STOP)/Math.min(dt,.25));
            moveTowards(ally,peer,at,dt,speed,blocked,player,cfg.maxFollowDistance);
          }
        }else ally.following=false;
        if(!target||canBite||ally.target!==target)ally.chasing=null;
        ally.walkTime=ally.x!==oldX||ally.y!==oldY ? ally.walkTime+dt : 0;
        if(!target||ally.target!==target||ally.attackTimer>1e-9||(!canBite &&
            (distanceSquared(target,ally)>reach**2 || pathBlocked(ally,target,blocked,3))))continue;
        const stats=(i===1 && cfg.black) || cfg;
        ally.attackTimer=ally.blackBite?cfg.biteInterval:stats.attackInterval;
        ally.biteRemaining=BITE_HOLD;
        if(Math.abs(target.x-ally.x)>.2)ally.facing=Math.sign(target.x-ally.x);
        const damage=strikeDamage(target,stats,effectiveDamage,ally.blackBite);
        if(!damage)continue;
        if(ally.species!=="hound")slot.effect={x:target.x,y:target.y,facing:ally.facing,
          species:ally.species,kind:"attack",life:.2};
        const hpBefore=target.hp;
        hit?.(target,damage,ally.blackBite?"bite":"shikigami",ally.blackBite && target.type!=="boss");
        if(peaceful || slot.body!==ally)return; // A finishing bite can synchronously end combat.
        if(ally.blackBite && target.hp<hpBefore){
          if(targetable(target))armorEnds.set(target,meteorTime+HOWL.armorTime);
          ally.bites++;
          ally.flash={x:target.x,y:target.y,life:.10};
        }
        onEvent?.("attack",ally.species);
        if(!targetable(target))scanAt=0;
      }
    }
    function targetForEnemy(enemy,player,existingAim=player) {
      if(paused||peaceful||existingAim!==player||!previousSpec)return existingAim;
      for(const slot of slots)
        if(slot.taunted.has(enemy)&&validTaunt(enemy,player,slot.body,previousSpec))return slot.body;
      return existingAim;
    }
    function receiveEnemyAttack(enemy,damage,onEvent,{projectile=false,target}={}) {
      if(paused||peaceful||enemy?.type==="boss")return false;
      const slot=target ? slots.find(x=>x.body===target) : slots.find(x=>x.body&&x.taunted.has(enemy));
      const ally=slot?.body;
      if(!ally || ally.hp<=0 || (!projectile && (!slot.taunted.has(enemy)||!targetable(enemy)||distanceSquared(enemy,ally)>60**2)))return false;
      if(ally.invulnerable>0)return true;
      ally.hp=Math.max(0,ally.hp-Math.max(0,Number(damage)||0));
      ally.invulnerable=.4;
      onEvent?.("hurt",ally.species);
      if(ally.hp===0)dismiss(slot,"death",onEvent);
      return true;
    }
    function stepProjectile(bullet,previous,blocked,onEvent) {
      if(peaceful)return false;
      const ally=bullet.target;
      if(!ally||!slots.some(slot=>slot.body===ally))return true;
      const steps=Math.max(1,Math.ceil(distance(previous,bullet)/MOVE_STEP));
      for(let i=1;i<=steps;i++){
        const point={x:previous.x+(bullet.x-previous.x)*i/steps,y:previous.y+(bullet.y-previous.y)*i/steps};
        if(blocked?.(point.x,point.y,8))return true;
        if(distanceSquared(ally,point)>=(BODY_RADIUS+5)**2)continue;
        receiveEnemyAttack(bullet.shooter,8,onEvent,{projectile:true,target:ally});
        return true;
      }
      return false;
    }
    function paintMeteor(ctx,art,pose,sprite,width,effectOpacity){
      const f=pose.flight, dashing=pose.phase==="dash", black=pose.coat==="black", v2=pose.meteorV2;
      const fx=art.meteor, flames=fx[pose.coat], finalArt=pose.waveHowl && art.v31;
      const k=window.VIEWPORT?.tiltScale?.()||1;
      const age=pose.maxLife-pose.life+(pose.peaceAge??0);
      const scale=dashing?1.35:pose.phase==="windup"?1.15-.23*Math.min(1,f.age/METEOR.windup):1.15;
      const w=width*scale, h=w*.59, facing=pose.facing<0?-1:1;
      function layer(img,x,y,w,h,alpha,angle=0,mirror=false,anchorX=.5,anchorY=.5){
        if(!img?.naturalWidth)return;
        ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.globalAlpha*=alpha*effectOpacity;
        if(mirror)ctx.scale(-1,1);
        ctx.drawImage(img,-w*anchorX,-h*anchorY,w,h);ctx.restore();
      }
      layer(sprite,0,-2,width*.7,12,.17);
      for(const p of pose.trail){
        const ghost=(black?fx.bite:art.whiteBite)?.[p.frame];
        layer(ghost,(p.x-pose.x)*facing,(p.y-pose.y)*k-width*.28,width,width*352/512,p.life/.24*(v2?.13:.19),0,p.facing!==pose.facing);
      }
      const cy=-width*.29;
      const a=dashing?Math.atan2(f.dy*k,f.dx*facing):0;
      if(dashing){
        const tail=(v2?220:125)*Math.hypot(f.dx,f.dy*k);
        const tailFrame=animationFrame(finalArt?.whiteTail,(f.age-METEOR.windup)/METEOR.dash);
        if(tailFrame){
          const attach=width*.24;
          layer(tailFrame,-Math.cos(a)*attach,cy-Math.sin(a)*attach,tail*384/304,width*.38,.86,a,false,352/384,.5);
        }else layer(flames.tail,-Math.cos(a)*(tail*.5+width*.24),cy-Math.sin(a)*(tail*.5+width*.24),tail,width*.27,.78,a);
      }
      const pulse=Math.sin(age*13);
      const longHowl=pose.longHowl;
      const howlAge=longHowl && meteorTime-longHowl.start;
      const howling=black && pose.waveHowl && (longHowl || pose.howlReleaseAt || pose.howlT>0);
      const aura=animationFrame(black?finalArt?.blackAura:finalArt?.whiteAura,(age/(black?.70:.48))%1);
      if(longHowl && aura){
        layer(aura,0,0,w,w*352/512,.35+.07*Math.sin(howlAge*8),0,false,.5,320/352);
      }else if(!howling && aura){
        layer(aura,0,0,w,w*352/512,black?.63:.67,0,false,.5,320/352);
      }else if(!howling && v2 && dashing){
        const stretch=1.65, noseShift=w*(stretch-1)*.47;
        layer(flames.aura,-Math.cos(a)*noseShift,cy-Math.sin(a)*noseShift,w*stretch,h*.82,.69,a);
      }else if(!howling)layer(flames.aura,-w*.05,cy,w,h,.54,-.13+.07*pulse);
      ctx.save();
      let authoredHowl=null;
      if(howling && finalArt){
        const n=longHowl
          ? howlAge<HOWL.windup ? frameIndex(howlAge/HOWL.windup,2)
            : howlAge<LONG_HOWL.recovery ? 2+Math.min(2,Math.floor((howlAge-HOWL.windup)/.10))
              : howlAge<LONG_HOWL.end-.08 ? 5 : 1
          : pose.howlReleaseAt ? frameIndex(1-(pose.howlReleaseAt-meteorTime)/HOWL.windup,2)
            : 2+frameIndex(1-pose.howlT/HOWL.waveTime,4);
        const frame=finalArt.howl[n];
        if(frame?.naturalWidth)authoredHowl=frame;
      }
      if(!authoredHowl && longHowl){
        ctx.rotate(-.18*Math.max(0,Math.min(1,howlAge/HOWL.windup,(LONG_HOWL.end-howlAge)/.20)));
      }else if(!authoredHowl && pose.howlReleaseAt){
        const lift=1-Math.min(1,(pose.howlReleaseAt-meteorTime)/HOWL.windup);
        ctx.rotate(-.18*lift);
      }else if(!authoredHowl && pose.howlT>0){
        const lift=pose.waveHowl?pose.howlT/HOWL.waveTime:Math.sin(Math.PI*pose.howlT/HOWL.duration);
        ctx.rotate(-.14*lift);
      }
      const breath=longHowl && pose.phase==="howl" ? 1+.009*Math.sin(howlAge*8) : 1;
      ctx.drawImage(authoredHowl||sprite,-width/2,-width*320/512*breath,width,width*352/512*breath);
      ctx.restore();
      if(!howling && !aura && (!v2 || !dashing))layer(flames.aura,pulse*w*.06,cy,w*.93,h*.84,v2?.12:.22,.18-.08*pulse);
      const flashes=v2 && !pose.blackBite ? pose.flashes : pose.flash?[pose.flash]:[];
      for(const p of flashes){
        const impact=animationFrame(black?finalArt?.blackHit:finalArt?.whiteHit,1-p.life/.10);
        const x=(p.x-pose.x)*facing,y=(p.y-pose.y)*k-17;
        if(impact)layer(impact,x,y,black?64:58,black?55:58,.88);
        else layer(pose.blackBite?art.roles?.bite:fx.flash,x,y,v2?37:55,v2?32:47,.75*p.life/.10);
      }
    }
    function paintHowl(ctx,art,pose,opacity){
      const image=art?.roles?.howl;
      if(pose.waveHowl || !(pose.howlT>0) || !image?.naturalWidth)return;
      const progress=1-pose.howlT/HOWL.duration;
      const size=2*(64+(HOWL.radius-64)*progress);
      ctx.save();
      ctx.globalAlpha*=.45*(1-progress)*opacity;
      ctx.drawImage(image,pose.x-size/2,pose.y-size/2,size,size);
      ctx.restore();
    }
    function paintHowlWave(ctx,art,expanded=false){
      const roles=art?.roles, wave=howlWave || echoWave;
      if(!wave || !roles)return;
      const {x,y,pulse}=wave;
      const age=meteorTime-wave.start;
      const long=wave.long || !!pulse;
      const stretch=long && expanded;
      const progress=age/(HOWL.waveTime+LONG_HOWL.fade);
      // The painted front keeps a positive outward speed through the last frame.
      // The fear wave still uses wave.radius and stops at HOWL.radius.
      const radius=stretch ? progress*(EXPANDED_HOWL_RADIUS+290*(1-progress))
        : pulse ? HOWL.radius*Math.min(1,age/HOWL.waveTime) : wave.radius;
      if(!(radius>0))return;
      const index=frameIndex(stretch ? progress : age/HOWL.waveTime,WAVE_RIM_PX.length);
      const frame=art.v31?.wave[index], preview=roles.wave;
      const authored=frame?.naturalWidth>0;
      if(!authored && !preview?.naturalWidth)return;
      if(!authored && !roles.tintedWave){
        const canvas=window.document?.createElement("canvas");
        if(canvas){
          canvas.width=preview.naturalWidth;
          canvas.height=preview.naturalHeight;
          const tint=canvas.getContext("2d");
          tint.drawImage(preview,0,0);
          tint.globalCompositeOperation="source-atop";
          tint.fillStyle="rgba(153,112,255,.67)";
          tint.fillRect(0,0,canvas.width,canvas.height);
          roles.tintedWave=canvas;
        }
      }
      const span=authored ? radius*256/WAVE_RIM_PX[index] : radius;
      const fadeProgress=Math.max(0,age-HOWL.waveTime)/(long?LONG_HOWL.fade:HOWL.fade);
      const fade=stretch ? 1-.14*progress-.86*progress**6 : 1-(long?fadeProgress**2:fadeProgress);
      if(!(fade>0))return;
      ctx.save();
      if(pulse){
        // Discard the inner ink of echoes while keeping the authored expanding edge.
        ctx.beginPath();
        ctx.rect(x-span,y-span,span*2,span*2);
        const inner=radius*LONG_HOWL.echoInnerRim[pulse-1];
        ctx.moveTo(x+inner,y);
        ctx.arc(x,y,inner,0,Math.PI*2);
        ctx.clip("evenodd");
      }
      const opacity=long ? (authored?.96:.84) : (authored?.72:.58);
      ctx.globalAlpha*=opacity*fade*(pulse?LONG_HOWL.echoOpacity[pulse-1]:1);
      ctx.drawImage(authored?frame:roles.tintedWave||preview,x-span,y-span,span*2,span*2);
      ctx.restore();
    }
    function paintMarks(ctx,art,e,feared,armored,useFinalArt){
      const finalArt=useFinalArt && art?.v31;
      if(feared){
        const age=(e.type==="tank"?1:2)-(fearEnds.get(e)-meteorTime);
        const fear=animationFrame(finalArt?.fear,(age/.48)%1);
        if(fear)ctx.drawImage(fear,e.x-15,e.y-35-30*112/128,30,30);
        else if(art?.roles?.fear?.naturalWidth)ctx.drawImage(art.roles.fear,e.x-15,e.y-61,30,26);
      }
      if(armored){
        const age=HOWL.armorTime-(armorEnds.get(e)-meteorTime);
        const armor=animationFrame(finalArt?.armor,age/.18);
        if(armor)ctx.drawImage(armor,e.x-18,e.y-39,36,36);
        else if(art?.roles?.armor?.naturalWidth)ctx.drawImage(art.roles.armor,e.x-16,e.y-34,32,28);
      }
    }
    function paint(ctx,art={},opacity=1,pose=preferred()) {
      if(!pose)return;
      let sprite=art[pose.kind||pose.species];
      const houndBody=pose.species==="hound" && !pose.kind && art.run;
      if(houndBody){
        const meteorBite=pose.phase && pose.flight;
        const biting=meteorBite || pose.biteRemaining>0;
        const index=meteorBite ? (pose.phase==="windup"?0:pose.phase==="recovery"?3:pose.flight.age<.22?1:2)
          : biting ? Math.min(3,Math.max(0,Math.floor((BITE_HOLD-pose.biteRemaining)/(BITE_HOLD/4))))
          : Math.floor(pose.walkTime*11)%4;
        const black=pose.coat==="black" && art.black;
        const idleAge=Math.max(0,(pose.maxLife??pose.life)-pose.life)+(pose.peaceAge??0);
        const idleIndex=Math.floor(idleAge*2+(black ? .25 : 0))%2;
        const realBlack=black && (biting ? black.bite[index] : pose.walkTime>0 ? black.run[index]
          : black.idle[idleIndex]);
        const whiteBite=biting && art.whiteBite?.[index];
        const frame=biting ? (whiteBite?.naturalWidth ? whiteBite : art.bite[index]) : pose.walkTime>0 ? art.run[index] : art.idle?.[idleIndex];
        if(frame?.naturalWidth)sprite=frame;
        const devBlack=black && pose.phase && (biting?art.meteor?.bite[index]:pose.walkTime>0?art.meteor?.run[index]:null);
        if(devBlack?.naturalWidth)sprite=devBlack;
        else if(realBlack?.naturalWidth)sprite=realBlack;
        else if(pose.coat==="black" && sprite?.naturalWidth)sprite=blackSprite(sprite);
      }
      if(!(sprite?.naturalWidth>0 && sprite.naturalHeight>0))return;
      ctx.save();
      ctx.globalAlpha*=(pose.meteorV2?1:opacity)*Math.min(1,pose.life/(pose.kind?.15:.4));
      ctx.translate(pose.x,pose.y);
      ctx.scale(pose.facing<0?-1:1,1);
      if(houndBody){
        const width=112*pose.scale,scale=width/512;
        if(pose.phase && art.meteor){paintMeteor(ctx,art,pose,sprite,width,pose.meteorV2?opacity:1);ctx.restore();return;}
        const bite=pose.biteRemaining>0?Math.sin(Math.PI*Math.max(0,Math.min(1,1-pose.biteRemaining/BITE_HOLD))):0;
        const sx=scale*(1+.26*bite),sy=scale*(1+.12*bite);
        ctx.drawImage(sprite,-256*sx+width*.09*bite,-320*sy,width*(1+.26*bite),352*sy);
      }else if(pose.kind && pose.species==="hound"){
        const width=pose.kind==="summon"?112:82;
        const height=width*sprite.naturalHeight/sprite.naturalWidth;
        ctx.drawImage(sprite,-width/2,-height+12,width,height);
      }else{
        const width=pose.species==="crow"?78:94,height=pose.species==="crow"?68:82;
        ctx.drawImage(sprite,-width/2,-height+18,width,height);
      }
      ctx.restore();
    }
    function cooldownRemaining() {
      const [white,black]=slots;
      if(previousSpec?.maxAllies!==2)return white.cooldown;
      if(!!white.body===!!black.body)return Math.min(white.cooldown,black.cooldown);
      return white.body?black.cooldown:white.cooldown;
    }
    function snapshot() {
      const ally=preferred();
      const longHowl=slots[1].body?.longHowl;
      const pulse=longHowl?.pulse;
      const wolves=slots.filter(slot=>slot.body).map(({body:wolf,taunted})=>({
        coat:wolf.coat,hp:wolf.hp,maxHp:wolf.maxHp,remaining:wolf.life,aggroCount:taunted.size,
        ...(wolf.meteorV2 && {walkTime:wolf.walkTime,facing:wolf.facing}),
        ...(wolf.blackBite && {bites:wolf.bites,howls:wolf.howls}),
        ...(wolf.phase && {phase:wolf.phase,windups:wolf.windups,dashes:wolf.dashes,empty:wolf.emptyDashes,hits:wolf.contacts,
          sharedTarget:!!wolf.target && wolf.target===slots[wolf.coat==="white"?1:0].body?.target}),
        position:[wolf.x,wolf.y]}));
      return {active:!!ally,species:ally?.species||kind,hp:ally?.hp||0,maxHp:ally?.maxHp||0,
        remaining:ally?.life||0,cooldown:cooldownRemaining(),aggroCount:slots[0].taunted.size+slots[1].taunted.size,
        position:ally?[ally.x,ally.y]:null,wolves,
        ...(howlWave && {howlWave:{x:howlWave.x,y:howlWave.y,radius:howlWave.radius}}),
        ...(longHowl && {howlAge:meteorTime-longHowl.start}),
        ...(pulse && {howlPulse:{pulse,at:LONG_HOWL.pulses[pulse-1],controls:pulse===1}})};
    }
    return Object.freeze({tick,beginPeace,stepPeace,targetForEnemy,receiveEnemyAttack,reset,stepProjectile,paint,paintHowl,paintHowlWave,paintMarks,snapshot,cooldownRemaining,isFeared,armorMultiplier,
      activeCount:()=>Number(!!slots[0].body)+Number(!!slots[1].body),
      suspend(){paused=true;},resume(){paused=false;},body:preferred,bodies:()=>slots.map(s=>s.body).filter(Boolean),
      effect:()=>slots[0].effect||slots[1].effect,effects:()=>slots.map(s=>s.effect).filter(Boolean),species:kind});
  }
  return Object.freeze({ spec, create, loadArt, loadBlackArt, loadMeteorArt, loadRoleArt, METEOR, SPECIES, ART_PATHS,
    SFX_PATHS, TRIAL_HOWL_PATH, CARD_ART_PATH, CARD, LEGACY_CARD, UPGRADES, GROWTH_DESC, GROWTH_UPGRADES, V32_AWAKENING });
})();
