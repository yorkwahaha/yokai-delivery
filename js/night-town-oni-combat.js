"use strict";

((root) => {
  const engage = 78, attackRange = 102, resumeChase = 120, bodyGap = 58;
  const pillarImpactRadius = 90, knockdownTime = 7;
  const breakDamageMultiplier = 1.3, pillarMaxHits = 3, pillarRegenRate = .003;
  const defaultPillarReduction = 50;
  const formalPillarArmor = Object.freeze({intact:80,broken:50});
  const breachWarning = 1.45, breachRadius = 124;
  const finaleReprieve = 2.5;
  const wallWidth = 164, wallHalfDepth = 16;
  const mode = root.DEV_MODE?.nightTownOniCombat(root.location);
  let pillarArt, wallArt, pillarPath;
  function loadPillarArt(official = false) {
    // Canonical pillar art moved under the stage scenery dir; the former
    // art/dev-runtime copy no longer exists and 404ed every DEV request.
    void official;
    const path = "assets/img/stages/night-town/scenery/objects/night-town__seal-pillar.webp";
    if (path === pillarPath) return;
    pillarPath = path;
    pillarArt = new Image();
    pillarArt.decoding = "async";
    pillarArt.src = path;
  }
  if (mode === "1" || mode === "2") loadPillarArt();
  if (mode === "2" && !root.DEV_MODE?.nightTownOniR2?.(root.location)?.smash &&
      !root.DEV_MODE?.nightTownOniR3?.(root.location) && !root.DEV_MODE?.nightTownOniR4?.(root.location)) {
    wallArt = new Image();
    wallArt.decoding = "async";
    wallArt.src = "assets/img/stages/hyakki-kyoto/scenery/terrain/hyakki-kyoto__block-wall.webp";
  }
  const basics = [
    { title:"狼牙橫掃", windup:.44, active:.12, recovery:.38, reach:118, halfAngle:.82, damage:7, knock:38 },
    { title:"狼牙直劈", windup:.58, active:.11, recovery:.34, reach:138, halfAngle:.28, damage:9, knock:54 }
  ];
  const stateFor = e => e.oniBasic ??= { holding:false, next:0, cooldown:0 };
  const supports = e => e.type === "boss" &&
    e.stageId === "night-town" && e.final && e.bossIndex === 3 && e.officialWaveBoss === true &&
    e.trialBoss?.id === "night-town-oni" && !e.isClone && !e.clone && !e.isSummon && !e.summon;
  const eligible = e => supports(e) && e.hp > 0 && !e.dying && !e.shield && !e.revealT;
  const crowdTypes = new Set(["ghost","runner","tank","shooter","shiome"]);
  const ordinary = e => crowdTypes.has(e.type) &&
    e.hp > 0 && !e.dying && !e.done && !e.clone && !e.isClone && !e.summon && !e.isSummon;

  function joinCrowd(e, random = Math.random, twoWay = false, distanceScale = 1) {
    const delay = .3+1.2*random();
    e.oniSpectator = {distance:(320+200*random())*distanceScale,delay,reactIn:delay,side:random()<.5 ? -1 : 1};
    if (twoWay) e.oniSpectator.playerDistance = (180+100*random())*distanceScale;
    if (distanceScale>1) e.oniSpectator.trackGroundContact = true;
    e.attackT = 0;
    e.walking = false;
    delete e.hazard;
    delete e.vanish;
  }

  function hitSpectators(enemies, cast, damage, contact, knock, heavy, apply) {
    const hit = cast.spectatorHits ??= new WeakSet();
    for (const e of enemies) {
      if (!e.oniSpectator || !ordinary(e) || e.shield || e.revealT > 0 || e.vanish ||
          e.invulnerable || e.untargetable || hit.has(e)) continue;
      const origin = contact(e);
      if (!origin) continue;
      hit.add(e);
      const collateral = e.type === "tank" ? Math.min(damage,.65*e.max) : heavy ? Math.max(damage,e.max) : damage;
      apply(e,collateral,origin,knock);
    }
  }

  function pursuit(e, p, offset) {
    const state = stateFor(e);
    const gap = Math.hypot(p.x-e.x, p.y-e.y-offset);
    if (gap < bodyGap) return gap-engage;
    if (gap <= engage) state.holding = true;
    if (gap >= resumeChase) state.holding = false;
    return state.holding ? 0 : Math.max(0, gap-engage);
  }

  function blocksPlayer(e, p, x, y, offset) {
    if (!e) return false;
    const crossing = (cx,cy,radius) => {
      const next = (x-cx)**2+(y-cy)**2;
      return next < radius**2 && next < (p.x-cx)**2+(p.y-cy)**2;
    };
    const pillar = e.oniPillar;
    return (!!pillar && !pillar.broken && crossing(pillar.x,pillar.y,38)) ||
      (e.hazard?.kind !== "c3aSignature" && crossing(e.x,e.y+offset,bodyGap));
  }

  function placePillar(e, p, opts) {
    const offset = opts.bossVisualFootOffsetY;
    const footY = e.y+offset;
    const toward = Math.atan2(p.y-footY,p.x-e.x);
    const blocked = opts.escapeBlocked;
    for (const distance of [160,216,260]) for (const turn of [0,1,-1,2,-2,3,-3,4]) {
      const angle = toward+turn*Math.PI/4;
      const dx = Math.cos(angle), dy = Math.sin(angle);
      const x = e.x+dx*distance, y = footY+dy*distance;
      const aimX = x+dx*68, aimY = y+dy*68;
      if (Math.hypot(x-p.x,y-p.y) < 58 || Math.hypot(x-p.x,y-p.y)>350 ||
          Math.hypot(aimX-e.x,aimY-e.y)>=365 ||
          blocked(x,y,33) || blocked(x,y-offset,45,e.x,e.y) ||
          blocked(aimX,aimY,18,p.x,p.y)) continue;
      if ([-1,1].some(sign => !blocked(aimX-dy*sign*224,aimY+dx*sign*224,18,aimX,aimY)))
        return { x,y,broken:false,hits:0 };
    }
    return null;
  }

  function ensurePillar(e, p, opts) {
    if (e.oniPillar || pillarArt?.naturalWidth !== 288) return;
    const state = stateFor(e);
    if ((state.pillarRetry ?? 0) > opts.now) return;
    state.pillarRetry = opts.now+.8;
    e.oniPillar = placePillar(e,p,opts);
  }

  function drawPillar(ctx, pillar, now = 0) {
    const width = 144, height = 328, scale = .48;
    const age = now-(pillar.impactAt ?? -99);
    const stamp = () => ctx.drawImage(pillarArt,pillar.broken ? width : 0,0,width,height,
      pillar.x-width*scale/2,pillar.y-height*scale+5,width*scale,height*scale);
    ctx.save();
    if (!pillar.broken) {
      const remaining = pillarMaxHits-(pillar.hits || 0);
      const shake = Math.max(0,1-age/.40);
      ctx.translate(Math.sin(age*76)*8*shake,0);
      // Two light layers on the original painted pillar: wide amber halo and bright gold edge.
      ctx.shadowColor = '#ffbb32';
      ctx.shadowBlur = (24+remaining*12)*(1+.14*Math.sin(now*4));
      stamp();
      ctx.shadowColor = '#ffe68a';
      ctx.shadowBlur = 12+remaining*4;
    }
    stamp();
    ctx.restore();
    drawPillarDebris(ctx,pillar,age);
    if (!pillar.broken) {
      ctx.save();
      const hud = root.NIGHT_TOWN_BOSS_HUD;
      ctx.font = hud?.font(14) || "700 14px system-ui";
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#271f1a';
      ctx.fillStyle = '#ffe2ac';
      for (const [text,y] of [[hud ? hud.hits(pillar.hits) : `石柱受擊 ${pillar.hits || 0}/${pillarMaxHits}`,pillar.y-height*scale-13],
        [hud?.messages.lure || "回血中・誘敵重擊",pillar.y-height*scale+3]]) {
        ctx.strokeText(text,pillar.x,y);
        ctx.fillText(text,pillar.x,y);
      }
      ctx.restore();
    }
  }

  // Local, bounded rock particles; no combat RNG or persistent effects after the impact.
  function drawPillarDebris(ctx,pillar,age) {
    if (!pillar.hits || age < 0 || age >= 1.1) return;
    const count = pillar.broken ? 22 : 14;
    for (let i=0;i<count;i++) {
      const seed = i+pillar.hits*31;
      const rand = n => ((Math.sin(seed*78.233+n*19.19)*43758.5453)%1+1)%1;
      const delay = rand(1)*.10, t = age-delay;
      if (t < 0) continue;
      const life = .78+rand(2)*.32;
      if (t >= life) continue;
      const side = i%2 ? 1 : -1;
      const size = (pillar.broken ? 8 : 6)+rand(3)*(pillar.broken ? 7 : 6);
      const startY = pillar.y-38-rand(4)*96;
      const groundY = pillar.y+rand(5)*12;
      const vx = side*(58+rand(6)*103), vy = -50-rand(7)*85;
      const flightY = startY+vy*t+245*t*t;
      const x = pillar.x+side*(9+rand(8)*22)+vx*Math.min(t,.64);
      const y = Math.min(groundY,flightY);
      ctx.save();
      ctx.globalAlpha *= Math.min(1,(life-t)/.22);
      ctx.translate(x,y);
      ctx.rotate(rand(9)*6.28+side*Math.min(t,.64)*5);
      ctx.fillStyle = i%3===0 ? '#b9a68b' : '#82766a';
      ctx.strokeStyle = '#4b4035';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-size*.60,-size*.22);
      ctx.lineTo(-size*.12,-size*.62);
      ctx.lineTo(size*.53,-size*.29);
      ctx.lineTo(size*.41,size*.40);
      ctx.lineTo(-size*.32,size*.52);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#d8c6a5';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(-size*.45,-size*.20); ctx.lineTo(-size*.10,-size*.43); ctx.lineTo(size*.29,-size*.23); ctx.stroke();
      ctx.restore();
    }
  }

  let radarPillarArt;
  function drawPillarMarker(ctx,x,y,time,edge) {
    if (pillarArt?.naturalWidth !== 288) return;
    if (!radarPillarArt) {
      // Crop the intact stone from the encounter's painted atlas. Cache the gold wash.
      radarPillarArt = document.createElement("canvas");
      radarPillarArt.width = 116;
      radarPillarArt.height = 180;
      const ink = radarPillarArt.getContext("2d");
      ink.drawImage(pillarArt,14,12,116,180,0,0,116,180);
      ink.globalCompositeOperation = "source-atop";
      ink.fillStyle = "rgba(255,184,54,.53)";
      ink.fillRect(0,0,116,180);
    }
    const h = edge ? 16 : 20, w = h*116/180;
    ctx.save();
    ctx.shadowColor = "#edac35";
    ctx.shadowBlur = 4.5+1.4*Math.sin(time*3);
    ctx.drawImage(radarPillarArt,x-w/2,y-h/2,w,h);
    ctx.restore();
  }

  function knockDown(e, offset, angle, hit) {
    const pillar = e.oniPillar;
    pillar.broken = true;
    if (e.oniFinale) e.oniFinale.complete = true;
    if (e.oniSmash) e.oniSmash.chain = null;
    e.hazard = { kind:"oniDown", title:"大妖鬼破防", phase:"recovery", t:0, duration:knockdownTime, damageMultiplier:breakDamageMultiplier,
      x:e.x, y:e.y+offset, angle };
    e.slamT = 0;
    e.slamRecoverT = knockdownTime;
    return { pillarBroken:pillar, hit };
  }

  function registerPillarHit(pillar,cast,now) {
    cast.pillarHitIndex = cast.index;
    pillar.hits = Math.min(pillarMaxHits,(pillar.hits || 0)+1);
    pillar.impactAt = now ?? 0;
    return pillar.hits === pillarMaxHits;
  }

  function breakPillar(e, p, fromX, fromY, offset, rush, event, blocked, now) {
    let hit = event.hit;
    const pillar = e.oniPillar;
    const dx = e.x-fromX, dy = e.y-fromY;
    const rx = fromX-pillar.x, ry = fromY+offset-pillar.y;
    const a = dx*dx+dy*dy, b = rx*dx+ry*dy;
    const c = rx*rx+ry*ry-pillarImpactRadius**2;
    const discriminant = b*b-a*c;
    if (a === 0 || c <= 0 || b >= 0 || discriminant < 0) return null;
    const t = (-b-Math.sqrt(discriminant))/a;
    if (t > 1 || blocked(pillar.x,pillar.y,6,fromX+dx*t,fromY+dy*t+offset)) return null;

    if (!registerPillarHit(pillar,rush,now)) return {...event,pillarDamaged:pillar};
    e.x = fromX+dx*t;
    e.y = fromY+dy*t;
    if (hit) {
      const px = p.x-fromX, py = p.y-fromY-offset;
      const u = Math.max(0,Math.min(t,(px*dx+py*dy)/a));
      const x = fromX+dx*u, y = fromY+offset+dy*u;
      hit = Math.hypot(p.x-x,p.y-y) <= rush.dash.r && !blocked(p.x,p.y,6,x,y) ? { ...hit,x,y } : null;
    }
    return knockDown(e,offset,rush.angle,hit);
  }

  function specialPillarImpact(e, fromX, fromY, offset, cast, phase, type, event, blocked, now) {
    const pillar = e.oniPillar;
    if (event.slashHitPillar) {
      if (!registerPillarHit(pillar,cast,now)) return {...event,pillarDamaged:pillar};
      return knockDown(e,offset,cast.angle,event.hit);
    }
    let spot;
    if (type === 'oni-leap' && event.landed) {
      spot = cast.marks[0];
    } else if (type === 'oni-spin' && phase === 'active' && cast.shapes?.[0]) {
      const dx = e.x-fromX, dy = e.y-fromY;
      const len2 = dx*dx+dy*dy;
      const t = len2 ? Math.max(0,Math.min(1,((pillar.x-fromX)*dx+(pillar.y-fromY-offset)*dy)/len2)) : 0;
      spot = {x:fromX+dx*t,y:fromY+offset+dy*t,r:cast.shapes[0].r};
    }
    if (!spot || Math.hypot(pillar.x-spot.x,pillar.y-spot.y) > spot.r ||
        blocked(pillar.x,pillar.y,6,spot.x,spot.y)) return null;
    if (!registerPillarHit(pillar,cast,now)) return {...event,pillarDamaged:pillar};
    return knockDown(e,offset,cast.angle,event.hit);
  }

  function placeBreachWall(e, p, blocked, protectedSite) {
    if (!wallArt?.naturalWidth) return null;
    const heading = Math.atan2(e.y - p.y,e.x - p.x);
    for (const distance of [220,300,380,460,540]) {
      for (const turn of [0,1,-1,2,-2,3,-3,4]) {
        const angle = heading+turn*Math.PI/4;
        const x = p.x+Math.cos(angle)*distance, y = p.y+Math.sin(angle)*distance;
        if (Math.hypot(x-e.x,y-e.y) < 150 ||
            (e.oniPillar && Math.hypot(x-e.oniPillar.x,y-e.oniPillar.y) < 220) ||
            protectedSite(x,y)) continue;

        // A clear lane through the old footprint plus a walking bypass at each end.
        if (blocked(x+82,y,20,x-82,y) || blocked(x,y+70,45,x,y-70) ||
            [-120,120].some(dx => blocked(x+dx,y+70,18,x+dx,y-70)) ||
            [-70,70].some(dy => blocked(x+120,y+dy,18,x-120,y+dy))) continue;
        return {x,y,x0:x-wallWidth/2,x1:x+wallWidth/2,y0:y-wallHalfDepth,y1:y+wallHalfDepth};
      }
    }
    return null;
  }

  function drawBreachWall(ctx, wall, now) {
    if (!wallArt?.naturalWidth) return;
    const fall = wall.collapsedAt === undefined ? 0 : Math.min(1,(now-wall.collapsedAt)/.48);
    if (fall >= 1) return;
    const height = wallWidth * wallArt.naturalHeight/wallArt.naturalWidth * (1-.8*fall);
    ctx.save();
    ctx.globalAlpha *= 1-fall;
    ctx.drawImage(wallArt,wall.x0,wall.y-height,wallWidth,height);
    ctx.restore();
  }

  function queueBreach(e) {
    if (!e.oniBreachDone && eligible(e) && e.hp <= e.max*.5) e.oniBreachPending = true;
  }

  function queueFinale(e) {
    if (!e.oniFinale && eligible(e) && e.hp <= e.max*.25) e.oniFinalePending = true;
  }

  function queueSmash(e) {
    if (!eligible(e) || e.hp > e.max*.5) return;
    const smash = e.oniSmash ??= {unlocked:1,phase:1,chain:null,ordinary:0,retryAt:0};
    smash.unlocked = Math.max(smash.unlocked,e.hp <= e.max*.25 ? 3 : 2);
  }

  function stepSmash(e, p, opts) {
    const smash = e.oniSmash;
    if (!smash) return null;
    const phase = !smash.chain && smash.phase < smash.unlocked ? smash.phase+1 : smash.phase;
    const nextPhase = phase !== smash.phase;
    const chain = smash.chain ?? {beat:0,count:phase === 2 ? 3 : 5};
    if (!smash.chain && ((!nextPhase && smash.ordinary < 3) || opts.now < smash.retryAt)) return null;
    if (opts.playerForcedMove) return {};

    const offset = opts.bossVisualFootOffsetY;
    const escapeBlocked = (x,y,r,fromX=x,fromY=y) =>
      opts.escapeBlocked(x,y,r,fromX,fromY) || blocksPlayer(e,{x:fromX,y:fromY},x,y,offset);
    if (chain.beat < chain.count && root.C3A_V2_SIGNATURE.startSmashBeat(e,p,opts,escapeBlocked,chain.beat+1,chain.count)) {
      chain.beat++;
      smash.chain = chain;
      smash.phase = phase;
      smash.ordinary = 0;
      return {started:true,smashPhase:nextPhase ? phase : 0};
    }
    smash.chain = null;
    if (!chain.beat) {
      smash.retryAt = opts.now+.8;
      return null;
    }
    e.hazard = {kind:"oniExhausted",phase:"recovery",t:0,duration:finaleReprieve,x:e.x,y:e.y+offset,
      angle:Math.atan2(p.y-e.y-offset,p.x-e.x)};
    e.slamRecoverT = finaleReprieve;
    return {exhausted:true};
  }

  function startFinaleBeat(e, p, opts) {
    const finaleStarted = !e.oniFinale;
    const finale = e.oniFinale ??= {next:0,complete:false};
    delete e.oniFinalePending;
    const offset = opts.bossVisualFootOffsetY;
    const escapeBlocked = (x,y,r,fromX=x,fromY=y) =>
      opts.escapeBlocked(x,y,r,fromX,fromY) || blocksPlayer(e,{x:fromX,y:fromY},x,y,offset);
    if (root.C3A_V2_SIGNATURE.startFinaleBeat(e,p,opts,escapeBlocked,finale))
      return {started:e.hazard.kind === "c3aSignature",finaleStarted};
    finale.complete = true;
    e.hazard = {kind:"oniExhausted",phase:"recovery",t:0,duration:finaleReprieve,
      x:e.x,y:e.y+offset,angle:Math.atan2(p.y-e.y-offset,p.x-e.x)};
    e.slamRecoverT = finaleReprieve;
    return {finaleStarted,exhausted:true};
  }

  function startBreach(e, p, opts) {
    const wall = opts.breachWall;
    const offset = opts.bossVisualFootOffsetY;
    const x = wall?.x ?? e.x, y = wall?.y ?? e.y+offset;
    const r = breachRadius;
    const outside = q => Math.hypot(q.x-x,q.y-y) > r+20;
    const escapeBlocked = (x,y,r,fromX=x,fromY=y) =>
      opts.escapeBlocked(x,y,r,fromX,fromY) || blocksPlayer(e,{x:fromX,y:fromY},x,y,offset);
    const dangerous = !!wall && (outside(p) || !!root.BOSS_AI?.walkingExit(p,
      {...opts,escapeBlocked},breachWarning,breachWarning,[outside]));
    e.oniBreachDone = true;
    delete e.oniBreachPending;
    e.hazard = {kind:"oniBreach",phase:"telegraph",t:0,duration:breachWarning,x,y,r,wall,dangerous,
      angle:Math.atan2(y-e.y-offset,x-e.x)};
    return {breachStarted:true};
  }

  function advanceBreach(e, p, dt, now) {
    const h = e.hazard;
    h.t += dt;
    if (h.t < h.duration) return {};
    if (h.phase === "telegraph") {
      h.phase = "recovery";
      h.t = 0;
      h.duration = .85;
      if (h.wall) h.wall.collapsedAt = now;
      const hit = h.dangerous && Math.hypot(p.x-h.x,p.y-h.y) <= h.r ?
        {kind:"oni-breach",damage:10,x:h.x,y:h.y} : null;
      return {wallCollapsed:h.wall,hit};
    }
    delete e.hazard;
    e.attackCd = Math.max(e.attackCd,.55);
    return {finished:true};
  }

  function advanceFinaleApproach(e, p, dt, opts) {
    const h = e.hazard;
    h.t = Math.min(h.duration,h.t+dt);
    const u = h.t/h.duration;
    const x = h.fromX+(h.endX-h.fromX)*u, y = h.fromY+(h.endY-h.fromY)*u;
    if (!opts.escapeBlocked(x,y,16,e.x,e.y) &&
        Math.hypot(x-p.x,y+opts.bossVisualFootOffsetY-p.y) >= bodyGap) {
      e.x = x;
      e.y = y;
      if (u < 1) return {};
    }
    delete e.hazard;
    return {finished:true};
  }

  function inArc(h, p, padding = 0) {
    const dx = p.x-h.x, dy = p.y-h.y;
    const along = dx*Math.cos(h.angle)+dy*Math.sin(h.angle);
    const side = dy*Math.cos(h.angle)-dx*Math.sin(h.angle);
    return along >= -padding && Math.hypot(dx,dy) <= h.move.reach+padding &&
      Math.abs(side) <= Math.max(0,along)*Math.tan(h.move.halfAngle)+padding;
  }

  function step(e, p, dt, opts, special) {
    if (opts.paused || dt <= 0 || e.hp <= 0 || e.dying) return {};
    const state = stateFor(e);
    state.cooldown = Math.max(0, state.cooldown-dt);
    const old = e.hazard;
    if (opts.oniBreach) queueBreach(e);
    if (opts.oniFinale) queueFinale(e);
    if (opts.oniSmash) queueSmash(e);
    if (old?.kind === "oniBreach") return advanceBreach(e,p,dt,opts.now);
    if (old?.kind === "oniAdvance") return advanceFinaleApproach(e,p,dt,opts);
    if (old?.kind === "oniDown" || old?.kind === "oniExhausted") {
      old.t += dt;
      e.slamRecoverT = Math.max(0,old.duration-old.t);
      if (old.t < old.duration) return {};
      delete e.hazard;
      if (old.kind === "oniDown") e.attackCd = 1.1;
      return { finished:true };
    }
    if (old?.kind === "oniBasic") {
      e.attackCd = Math.max(0, e.attackCd-dt);
      old.t += dt;
      let hit = null;
      const contact = target => inArc(old,target) && !opts.escapeBlocked(target.x,target.y,6,old.x,old.y) ? old : null;
      if (old.phase === "active") opts.hitSpectators?.(old,old.move.damage,contact,old.move.knock,false);
      if (old.phase === "active" && !old.hit && contact(p)) {
        old.hit = true;
        const angle = Math.atan2(p.y-old.y,p.x-old.x);
        hit = { kind:"oni-basic", damage:old.move.damage, x:old.x, y:old.y,
          knock:{ dx:Math.cos(angle),dy:Math.sin(angle),remaining:old.move.knock,duration:.16 } };
      }
      if (old.t < old.duration) return { hit };
      old.t = 0;
      if (old.phase === "telegraph") {
        old.phase = "active";
        old.duration = old.move.active;
        return {};
      }
      if (old.phase === "active") {
        old.phase = "recovery";
        old.duration = old.move.recovery;
        return { hit };
      }
      delete e.hazard;
      state.cooldown = .72;
      return { finished:true };
    }

    if (opts.oniPillar && !old) ensurePillar(e,p,opts);
    if (opts.oniBreach && !old && e.oniBreachPending) return startBreach(e,p,opts);
    if (opts.oniFinale && !old && e.oniBreachDone &&
        (e.oniFinalePending || (e.oniFinale && !e.oniFinale.complete)))
      return opts.playerForcedMove ? {} : startFinaleBeat(e,p,opts);
    if (opts.oniSmash && !old) {
      const event = stepSmash(e,p,opts);
      if (event) return event;
    }
    const cast = opts.oniPillar && e.oniPillar && !e.oniPillar.broken && old?.kind === "c3aSignature" && old.oni && old.pillarHitIndex !== old.index ? old : null;
    const phase = cast?.phase, type = cast?.moves[cast.index]?.type;
    const rush = type === 'body-rush' && phase === 'active' ? cast : null;
    const fromX = e.x, fromY = e.y;
    const event = special(e,p,dt,opts);
    if (rush) {
      const impact = breakPillar(e,p,fromX,fromY,opts.bossVisualFootOffsetY,rush,event,opts.escapeBlocked,opts.now);
      if (impact) {
        if (impact.pillarBroken) event.rushSweep?.({x:e.x,y:e.y+opts.bossVisualFootOffsetY,r:rush.dash.r});
        else event.rushSweep?.();
        return impact;
      }
    }
    event.rushSweep?.();
    if (cast && !rush) {
      const impact = specialPillarImpact(e,fromX,fromY,opts.bossVisualFootOffsetY,cast,phase,type,event,opts.escapeBlocked,opts.now);
      if (impact) return impact;
    }
    if (old || event.started || e.hazard) {
      if (event.finished) {
        state.cooldown = Math.max(state.cooldown,.55);
        if (opts.oniSmash && e.oniSmash && old?.kind === "c3aSignature" && !old.smashBeat) e.oniSmash.ordinary++;
      }
      return event;
    }
    const x = e.x, y = e.y+opts.bossVisualFootOffsetY;
    const dx = p.x-x, dy = p.y-y, gap = Math.hypot(dx,dy);
    const move = basics[state.next];
    if (state.cooldown > 0 || gap > attackRange || gap < bodyGap ||
        (!opts.basicOnly && e.attackCd < move.windup+move.active+move.recovery+.15) ||
        opts.escapeBlocked(p.x,p.y,6,x,y)) return event;
    const h = { kind:"oniBasic", title:move.title, x, y, angle:Math.atan2(dy,dx), move,
      phase:"telegraph", t:0, duration:move.windup };
    if (root.BOSS_AI && !root.BOSS_AI.walkingExit(p,opts,move.windup,move.windup,[q => !inArc(h,q,4)])) {
      state.cooldown = .25;
      return event;
    }
    state.next = (state.next+1)%basics.length;
    state.holding = true;
    e.hazard = h;
    return { started:true };
  }

  function prepareDuel(p, enemies, bullets, blocked, ringConfig) {
    const bosses = [], retreating = [];
    for (const e of enemies) {
      if (e.type === "boss") {
        bosses.push(e);
      } else if (e.hp > 0) {
        retreating.push(e);
        // Expire any targets still held by in-flight player skills without a kill event.
        if (!ringConfig) e.hp = 0;
      }
    }
    const bossShots = [], fadingShots = [];
    for (const eb of bullets) {
      if (eb.bossHazard || eb.shooter?.type === "boss") bossShots.push(eb);
      else if (eb.life > 0 && fadingShots.length < 24) {
        const {x,y,vx,vy} = eb;
        fadingShots.push({x,y,vx,vy});
      }
    }
    if (ringConfig?.crowd) {
      const {boss,random} = ringConfig;
      boss.oniDuelFocus = true;
      const crowd = [];
      for (const e of retreating) {
        if (!ordinary(e)) { e.hp = 0; continue; }
        joinCrowd(e,random,ringConfig.twoWay,ringConfig.distanceScale);
        crowd.push(e);
      }
      return {bosses:[boss,...bosses.filter(e=>e!==boss)],audience:[],crowd,bossShots,fadingShots};
    }
    if (ringConfig) {
      const {boss,count} = ringConfig;
      boss.oniDuelFocus = true;
      const center = {x:boss.x,y:boss.y+(ringConfig.offset || 0)};
      const range = e => (e.x-center.x)**2+(e.y-center.y)**2;
      retreating.sort((a,b)=>range(a)-range(b));
      const ring = retreating.slice(0,count);
      for (const e of retreating.slice(count)) e.hp = 0;
      const step = 2*Math.PI/Math.max(1,ring.length), open = Array.from({length:ring.length},(_,i)=>i);
      for (const e of ring) {
        const angle = Math.atan2(e.y-center.y,e.x-center.x);
        let best=0;
        for (let i=1;i<open.length;i++)
          if (Math.cos(open[i]*step-angle) > Math.cos(open[best]*step-angle)) best=i;
        e.oniSpectator = {angle:open.splice(best,1)[0]*step,arc:step};
        e.attackT = 0;
        delete e.hazard;
        delete e.vanish;
      }
      return {bosses:[boss,...bosses.filter(e=>e!==boss)],audience:[],ring,bossShots,fadingShots};
    }
    const range = e => (e.x-p.x)**2+(e.y-p.y)**2;
    const sectors = 16, sectorAngle = Math.PI*2/sectors;
    const nearest = retreating.sort((a,b)=>range(a)-range(b)).slice(0,sectors);
    const audience = [], occupied = new Set();
    for (const e of nearest) {
      const facing = Math.round(Math.atan2(e.y-p.y,e.x-p.x)/sectorAngle);
      for (let i=0;i<sectors;i++) {
        const turn = Math.ceil(i/2)*(i%2 ? 1 : -1);
        const sector = (facing+turn+sectors)%sectors;
        if (occupied.has(sector)) continue;
        const angle = sector*sectorAngle;
        const dx = Math.cos(angle), dy = Math.sin(angle);
        const radius = [370,430,490].find(r=>!blocked(p.x+dx*r,p.y+dy*r,26));
        if (radius === undefined) continue;
        const endX = p.x+dx*radius, endY = p.y+dy*radius;
        audience.push({type:e.type,x:e.x,y:e.y,wob:e.wob,walking:true,startX:e.x,startY:e.y,endX,endY,
          faceAng:Math.atan2(endY-e.y,endX-e.x),watchAngle:angle+Math.PI});
        occupied.add(sector);
        break;
      }
    }
    return {bosses,audience,bossShots,fadingShots};
  }

  function ringBlocked(boss, blocked, x, y, r, fromX=x, fromY=y) {
    if (blocked(x,y,r,fromX,fromY)) return true;
    const pillar = boss.oniPillar;
    if (!pillar || pillar.broken) return false;
    const gap = Math.hypot(x-pillar.x,y-pillar.y);
    return gap < 38+r && (gap < Math.hypot(fromX-pillar.x,fromY-pillar.y) || x===fromX && y===fromY);
  }

  function planRing(ring, boss, offset, blocked) {
    const y = boss.y+offset;
    const dash = boss.hazard?.dash;
    const occupied = [];
    const clearRoute = (x,y,r) => {
      if (!dash) return true;
      const along = Math.max(0,Math.min(Math.hypot(dash.endX-dash.x,dash.endY-dash.y),
        (x-dash.x)*Math.cos(dash.angle)+(y-dash.y)*Math.sin(dash.angle)));
      return Math.hypot(x-dash.x-along*Math.cos(dash.angle),y-dash.y-along*Math.sin(dash.angle)) > dash.r+r+6;
    };
    for (const e of ring) {
      if (e.hp<=0) continue;
      const watch = e.oniSpectator, r = Math.max(16,Math.min(32,e.r || 16));
      watch.goal = null;
      for (const turn of [0,.35,-.35,.75,-.75,1.25,-1.25]) {
        const angle = watch.angle+watch.arc*turn;
        for (const distance of [416,450,380]) {
          const x = boss.x+Math.cos(angle)*distance, yy = y+Math.sin(angle)*distance;
          if (!ringBlocked(boss,blocked,x,yy,r) && clearRoute(x,yy,r) &&
              !occupied.some(q=>Math.hypot(q.x-x,q.y-yy)<q.r+r+4)) {
            watch.goal = {x,y:yy,r};
            occupied.push(watch.goal);
            break;
          }
        }
        if (watch.goal) break;
      }
    }
  }

  function walkRing(e,boss,offset,dt,blocked) {
    const watch = e.oniSpectator, goal = watch.goal;
    e.walking = false;
    if (goal) {
      const dx=goal.x-e.x, dy=goal.y-e.y, gap=Math.hypot(dx,dy);
      const travel=Math.min(gap,Math.max(0,e.slowT>0 ? Math.min(e.speed,25) : e.speed)*dt);
      if (travel>0 && gap>8) {
        const toward=Math.atan2(dy,dx), side=watch.side || 1;
        for (const turn of [0,side*.75,-side*.75,side*1.55,-side*1.55,side*2.1,-side*2.1]) {
          const angle=toward+turn;
          const x=e.x+Math.cos(angle)*travel, y=e.y+Math.sin(angle)*travel;
          if (ringBlocked(boss,blocked,x,y,goal.r,e.x,e.y)) continue;
          if (turn) watch.side=Math.sign(turn);
          e.x=x; e.y=y; e.faceAng=angle; e.walking=true;
          return;
        }
      }
    }
    e.faceAng = Math.atan2(boss.y+offset-e.y,boss.x-e.x);
  }

  function dashClearance(dash, e) {
    const dx = dash.endX-dash.x, dy = dash.endY-dash.y;
    const u = Math.max(0,Math.min(1,((e.x-dash.x)*dx+(e.y-dash.y)*dy)/(dx*dx+dy*dy || 1)));
    return {x:e.x-dash.x-u*dx,y:e.y-dash.y-u*dy};
  }

  function planCrowdStep(e, boss, offset, enemies) {
    const watch = e.oniSpectator;
    const dx = e.x-boss.x, dy = e.y-boss.y-offset, gap = Math.hypot(dx,dy);
    const direction = gap > 1 ? Math.atan2(dy,dx) : (e.wob || 0);
    const radial = Math.abs(gap-watch.distance) > 48 ? (watch.distance-gap)*.45 : 0;
    let x = Math.cos(direction)*radial, y = Math.sin(direction)*radial;
    const dash = boss.hazard?.phase !== "recovery" && boss.hazard?.dash;
    if (dash) {
      const away = dashClearance(dash,e);
      const distance = Math.hypot(away.x,away.y);
      const clearance = dash.r+32;
      if (distance < clearance) {
        const angle = distance > 1 ? Math.atan2(away.y,away.x) : dash.angle+watch.side*Math.PI/2;
        x = Math.cos(angle)*(clearance-distance);
        y = Math.sin(angle)*(clearance-distance);
      }
    }
    const separation = crowdSeparation(e,enemies);
    x+=separation.x;
    y+=separation.y;
    watch.direction = Math.atan2(y,x);
    watch.travel = Math.hypot(x,y);
  }

  function crowdSeparation(e,enemies) {
    const watch = e.oniSpectator;
    let x = 0, y = 0;
    for (const other of enemies) {
      if (e===other || !other.oniSpectator || other.hp<=0) continue;
      const dx=e.x-other.x, dy=e.y-other.y;
      const separation = e.type === "tank" || other.type === "tank" ? 42 : 32;
      if (Math.abs(dx)>=separation || Math.abs(dy)>=separation) continue;
      const distance=Math.hypot(dx,dy);
      if (distance>=separation) continue;
      const angle=distance>.01 ? Math.atan2(dy,dx) : (e.wob || 0)+watch.side;
      const weight=(separation-distance)*.8;
      x+=Math.cos(angle)*weight;
      y+=Math.sin(angle)*weight;
    }
    return {x,y};
  }

  const crowdTurns = [0,.7,-.7,1.4,-1.4,2,-2];
  const escapeTurns = [0,.45,-.45,.9,-.9,Math.PI/2,-Math.PI/2,2.1,-2.1,Math.PI];
  function planTwoWayCrowd(e,boss,offset,blocked,enemies,player) {
    const watch = e.oniSpectator;
    // On the wider route the crowd reacts to where the Boss last touched the ground.
    const liftOff = watch.trackGroundContact && boss.hazard?.phase==="air" && boss.hazard.source;
    const bx = liftOff ? liftOff.x : boss.x, by = liftOff ? liftOff.y : boss.y+offset;
    const bossGap = Math.hypot(e.x-bx,e.y-by);
    const playerGap = Math.hypot(e.x-player.x,e.y-player.y);
    const bossSafety = watch.distance-48;
    const threats = [];
    if (bossGap<bossSafety) threats.push({x:bx,y:by,gap:bossGap,depth:bossSafety-bossGap});
    if (playerGap<watch.playerDistance) threats.push({x:player.x,y:player.y,gap:playerGap,depth:watch.playerDistance-playerGap});
    const dash = boss.hazard?.dash;
    if (!watch.trackGroundContact && dash && boss.hazard.phase === "active") {
      const away = dashClearance(dash,e), gap=Math.hypot(away.x,away.y);
      if (gap<dash.r+24) threats.push({x:e.x-away.x,y:e.y-away.y,gap,depth:dash.r+24-gap});
    }
    if (threats.length) {
      let x=0, y=0, depth=0;
      for (const t of threats) {
        const angle=t.gap>1 ? Math.atan2(e.y-t.y,e.x-t.x) : (e.wob || 0);
        const weight=Math.min(100,t.depth);
        x+=Math.cos(angle)*weight;
        y+=Math.sin(angle)*weight;
        depth=Math.max(depth,t.depth);
      }
      const preferred = Math.atan2(y,x);
      const radius = e.type === "tank" ? 26 : 16;
      const look = Math.min(26,Math.max(10,e.speed*.22));
      let best = -Infinity;
      watch.travel = 0;
      for (const turn of escapeTurns) {
        const angle=preferred+turn*watch.side;
        const nx=e.x+Math.cos(angle)*look, ny=e.y+Math.sin(angle)*look;
        if (ringBlocked(boss,blocked,nx,ny,radius,e.x,e.y)) continue;
        let minGain=Infinity,totalGain=0;
        for (const t of threats) {
          const gain=Math.hypot(nx-t.x,ny-t.y)-t.gap;
          minGain=Math.min(minGain,gain);
          totalGain+=gain;
        }
        // Prefer a clear step that opens space from both sides, including sideways through a pincer.
        const score=(minGain>=0 ? 100 : 0)+minGain*2+totalGain/threats.length;
        if (score<=best) continue;
        best=score;
        watch.direction=angle;
        watch.travel=Math.min(Math.max(look,depth*.65),e.speed*watch.delay);
      }
      return;
    }
    const separation = crowdSeparation(e,enemies);
    const local = Math.hypot(separation.x,separation.y);
    if (local>3) {
      watch.direction=Math.atan2(separation.y,separation.x);
      watch.travel=local;
    } else {
      watch.direction=Math.atan2(by-e.y,bx-e.x);
      watch.travel=bossGap>watch.distance+48 ? (bossGap-watch.distance)*.45 : 0;
    }
  }

  function walkCrowd(e,boss,offset,dt,blocked,enemies,player) {
    const watch = e.oniSpectator;
    e.walking = false;
    if ((watch.reactIn -= dt) <= 0) {
      watch.reactIn += watch.delay;
      if (player && watch.playerDistance) planTwoWayCrowd(e,boss,offset,blocked,enemies,player);
      else planCrowdStep(e,boss,offset,enemies);
    }
    const speed = e.slowT > 0 ? Math.min(25,e.speed) : e.speed;
    const travel = Math.min(watch.travel || 0,speed*dt);
    if (travel > .01) {
      const r = e.type === "tank" ? 26 : 16;
      for (const turn of crowdTurns) {
        const angle = watch.direction+turn*watch.side;
        const x = e.x+Math.cos(angle)*travel, y = e.y+Math.sin(angle)*travel;
        if (ringBlocked(boss,blocked,x,y,r,e.x,e.y)) continue;
        if (turn < 0) watch.side *= -1;
        watch.travel -= travel;
        e.x=x; e.y=y; e.faceAng=angle; e.walking=true;
        return;
      }
    }
    e.faceAng = Math.atan2(boss.y+offset-e.y,boss.x-e.x);
  }

  const crowdInterval = (random = Math.random) => 4+4*random();
  function stepCrowdSpawns(crowd,dt,atCapacity,spawn,random = Math.random) {
    if ((crowd.next -= dt) > 1e-6) return;
    if (atCapacity()) {
      crowd.followUp = false;
      crowd.next = crowdInterval(random);
      return;
    }
    const spawned = spawn();
    crowd.followUp = spawned && !crowd.followUp && random() < .16;
    crowd.next = crowd.followUp ? .8+.8*random() : crowdInterval(random);
  }

  const crowdRefillInterval = (refill,random = Math.random) =>
    refill===3 ? 2.2+.8*random() : (refill===2 ? 2 : 3)+2*random();
  function stepCrowdRefills(clock,dt,population,cap,highLoad,spawn,random = Math.random) {
    clock.next-=dt;
    clock.gap=(clock.gap || 0)-dt;
    if (clock.next>1e-6 && !(clock.pending>0 && clock.gap<=1e-6)) return;
    const density=population/cap;
    if (density>=1 || highLoad) {
      clock.pending=0;
      clock.next=crowdRefillInterval(clock.refill,random);
      return;
    }
    if (!(clock.pending>0)) {
      const roll=random();
      if (density>=.65) clock.pending=1;
      else if (clock.refill===3) clock.pending=roll<.25 ? 1 : roll<.70 ? 2 : 3;
      else if (clock.refill===2) clock.pending=roll<.50 ? 1 : roll<.82 ? 2 : 3;
      else clock.pending=roll<.70 ? 1 : 2;
      clock.next=crowdRefillInterval(clock.refill,random)*(density>=.85 ? 1.5 : 1);
      clock.previous=null;
    } else if (clock.gap>1e-6) return;
    clock.previous=spawn(clock.previous);
    clock.pending=clock.previous && density<.85 ? clock.pending-1 : 0;
    clock.gap=.65+.38*random();
  }

  function crowdSpawnPosition(boss,offset,p,view,blocked,enemies,random = Math.random,previous = null) {
    const cx = (view.left+view.right)/2, cy = (view.top+view.bottom)/2;
    const halfW = (view.right-view.left)/2+96, halfH = (view.bottom-view.top)/2+96;
    const start = random()*2*Math.PI;
    const h = boss.hazard;
    for (let i=0;i<16;i++) {
      const dx=Math.cos(start+i*2.399963), dy=Math.sin(start+i*2.399963);
      const d=Math.min(halfW/Math.abs(dx),halfH/Math.abs(dy));
      const q={x:cx+dx*d,y:cy+dy*d};
      if (previous && Math.hypot(previous.x-q.x,previous.y-q.y)<250) continue;
      if (Math.hypot(q.x-p.x,q.y-p.y)<300 || Math.hypot(q.x-boss.x,q.y-boss.y-offset)<300 ||
          ringBlocked(boss,blocked,q.x,q.y,30)) continue;
      if (h?.dash) {
        const gap=dashClearance(h.dash,q);
        if (Math.hypot(gap.x,gap.y)<h.dash.r+40) continue;
      }
      if (h?.marks?.some(mark=>Math.hypot(mark.x-q.x,mark.y-q.y)<mark.r+40) ||
          enemies.some(e=>e.hp>0 && Math.abs(e.x-q.x)<54 && Math.abs(e.y-q.y)<54)) continue;
      return q;
    }
    return null;
  }

  function recoveryFraming(boss,player,tilt,view) {
    const left=Math.min(boss.x-142,player.x-58), right=Math.max(boss.x+142,player.x+58);
    const top=Math.min(boss.y-205/tilt,player.y-110/tilt), bottom=Math.max(boss.y+68/tilt,player.y+58/tilt);
    const zoom=Math.max(.58,Math.min(1,view.width/(right-left),view.height/(bottom-top)));
    return {left,right,top,bottom,zoom};
  }

  function pillarArmor(e, reduction = defaultPillarReduction, brokenReduction) {
    // Formal armor starts with the duel, even if terrain or art delays pillar placement.
    if (!e.oniPillar && brokenReduction === undefined) return 1;
    const total = e.oniPillar?.broken ? (brokenReduction ?? 0) : reduction;
    return (100-total)/100;
  }

  function vulnerability(e) {
    const h = e?.hazard;
    return e && eligible(e) && e.oniPillar?.broken && h?.kind === 'oniDown' && h.t < h.duration ? h.damageMultiplier : 1;
  }

  function regenerationRate(e, awaitingPillar = false) {
    return e && eligible(e) && (e.oniPillar || awaitingPillar) && !e.oniPillar?.broken ? pillarRegenRate : 0;
  }

  const api = { supports, eligible, pursuit, engage, resumeChase, blocksPlayer, step, placePillar, drawPillar, drawPillarMarker, loadPillarArt,
    vulnerability, regenerationRate, breakDamageMultiplier, queueBreach, queueFinale, queueSmash, placeBreachWall, drawBreachWall, ensurePillar, prepareDuel,
    planRing, walkRing, joinCrowd, walkCrowd, crowdInterval, stepCrowdSpawns, crowdRefillInterval, stepCrowdRefills,
    crowdSpawnPosition, recoveryFraming, hitSpectators, pillarArmor, defaultPillarReduction, formalPillarArmor };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.NIGHT_TOWN_ONI_COMBAT = api;
})(typeof window !== "undefined" ? window : globalThis);
