// Bamboo Maze combat state lives on each enemy so a fresh run has no timers
// or hit flags from the previous wave.
window.BAMBOO_COMBAT = (() => {
  const isBamboo = (e, options) => !!e && (e.stageId || options.stageId) === "bamboo-maze";
  const cueFiles = Object.freeze({
    bambooCutWarn: "assets/audio/sfx/enemies/bamboo-warden/bamboo-warden__cut-warning.mp3",
    bambooCutImpact: "assets/audio/sfx/enemies/bamboo-warden/bamboo-warden__cut-impact.mp3",
    bambooChargeWarn: "assets/audio/sfx/enemies/bamboo-warden/bamboo-warden__cut-warning.mp3",
    bambooChargeImpact: "assets/audio/sfx/enemies/bamboo-warden/bamboo-warden__cut-impact.mp3",
    bambooShootsWarn: "assets/audio/sfx/enemies/bamboo-warden/bamboo-warden__shoots-warning.mp3",
    bambooShootsImpact: "assets/audio/sfx/enemies/bamboo-warden/bamboo-warden__shoots-impact.mp3"
  });
  function mobMotion(mob, aim, dt, speed, blocked) {
    let rush = mob.bambooRush;
    if (rush && rush.target !== aim) { delete mob.bambooRush; rush = null; }
    if (!rush) {
      mob.bambooRushCd = Math.max(0, (mob.bambooRushCd || 0) - dt);
      const d = Math.hypot(aim.x - mob.x, aim.y - mob.y);
      if (d < 78 || d > 210 || mob.bambooRushCd > 0 || speed <= 0) return { aim, speed };
      const dx = (aim.x - mob.x) / d, dy = (aim.y - mob.y) / d;
      let reach = 0;
      while (reach < 176 && !blocked?.(mob.x + dx * (reach + 8), mob.y + dy * (reach + 8), 16)) reach += 8;
      if (reach < 48) return { aim, speed };
      mob.bambooRush = { target: aim, point: { x: mob.x + dx * reach, y: mob.y + dy * reach },
        phase: "telegraph", remaining: .68 };
      mob.bambooRushCd = 2.8;
      return { aim, speed: 0 };
    }
    rush.remaining -= dt;
    if (rush.phase === "recovery") {
      mob.bambooRushCd = Math.max(0, mob.bambooRushCd - dt);
      if (rush.remaining <= 0) delete mob.bambooRush;
      return { aim, speed };
    }
    if (rush.phase === "telegraph") {
      if (rush.remaining <= 0) { rush.phase = "active"; rush.remaining = .46; }
      return { aim, speed: 0 };
    }
    if (rush.remaining <= 0 || Math.hypot(rush.point.x - mob.x, rush.point.y - mob.y) < 12) {
      rush.phase = "recovery"; rush.remaining = .24;
      return { aim, speed };
    }
    return { aim: rush.point, speed: Math.min(speed * 2.35, 190), rush: true };
  }

  const kitCBoar = e => globalThis.M7?.index === 4 && globalThis.M7_BOAR?.kit === "C" && e?.trialBoss?.id === "bamboo-boar" &&
    (e.bossIndex === 0 || (e.bossIndex === 2 && e.gatekeeper));
  const SHOOTS_STRIKES = 5;
  const shootsTiming = Object.freeze({ telegraph: .34, active: .22 });
  const cutTiming = Object.freeze({ telegraph: 1.05, active: .28, recovery: .72 });
  const c3aShootsWarning = .44, c3aShootsMaxWarning = .60, c3aCutMaxWarning = 1.20;
  const walkStep = 8, playerRadius = 18, reactionTime = .14, escapeMargin = 4, lockReach = 40;
  const directions = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  function contains(hazard, zone, point, margin = 0) {
    const x = Math.abs(point.x - zone.x), y = Math.abs(point.y - zone.y);
    if (hazard.boarCut || hazard.inkGate) {
      return Math.hypot(Math.max(0,x-zone.rx),Math.max(0,y-zone.ry)) <= playerRadius+margin;
    }
    return hazard.kind === "bambooCut"
      ? x <= zone.rx + margin && y <= zone.ry + margin
      : Math.hypot(x, y) <= zone.rx + margin;
  }

  function lockEscapable(hazard, player, zones, layoutsAt, warning, maxWarning, options) {
    const blocked = options.escapeBlocked;
    if (!blocked || blocked(player.x, player.y, playerRadius)) return null;
    // Reserve reaction time and never assume a dash or a speed upgrade.
    const speed = Math.min(230, options.playerWalkSpeed ?? 230);
    const stepsFor = seconds => Math.floor(Math.max(0, seconds - reactionTime) * speed / walkStep);
    const normalSteps = stepsFor(warning), maxSteps = stepsFor(maxWarning);
    const origin = { x: player.x, y: player.y, col: 0, row: 0, steps: 0 };
    const points = [origin], visited = new Set(["0,0"]);
    const outside = (layout, point) => !layout.some(zone => contains(hazard, zone, point, escapeMargin));
    let canExtendOriginal = false;
    for (let i = 0; i < points.length; ++i) {
      const from = points[i];
      if (outside(zones, from)) {
        if (from.steps <= normalSteps) return { zones, warning };
        canExtendOriginal = true;
        break;
      }
      if (from.steps >= maxSteps) continue;
      for (const [dx, dy] of directions) {
        const col = from.col + dx, row = from.row + dy, key = col + "," + row;
        if (visited.has(key)) continue;
        const x = origin.x + col * walkStep, y = origin.y + row * walkStep;
        // This is an axis sweep against the same solids and bounds as player movement.
        if (blocked(x, y, playerRadius, from.x, from.y)) continue;
        visited.add(key);
        points.push({ x, y, col, row, steps: from.steps + 1 });
      }
    }
    if (canExtendOriginal) return { zones, warning: maxWarning };

    // Only consider locks on connected floor near the original aim. Keep the
    // stationary player inside a marked zone so camping alone cannot dodge.
    for (const center of points) {
      if (center.steps * walkStep > lockReach) break;
      for (const layout of layoutsAt(center)) {
        if (!layout.some(zone => contains(hazard, zone, player))) continue;
        const exit = points.find(point => outside(layout, point));
        if (exit) return { zones: layout, warning: exit.steps <= normalSteps ? warning : maxWarning };
      }
    }
    return null;
  }

  function applyLock(hazard, lock, gap) {
    hazard.phase = lock ? "telegraph" : "gap";
    hazard.remaining = lock ? lock.warning : gap;
    hazard.zones = lock ? lock.zones : [];
    hazard.hit = false;
    if (lock) {
      hazard.x = lock.zones[0].x;
      hazard.y = lock.zones[0].y;
      hazard.warningDuration = lock.warning;
    }
    return !!lock;
  }

  function markShoots(hazard, player, options) {
    hazard.strike++;
    const at = ({ x, y }) => [{ x, y, rx: hazard.radius, ry: hazard.radius }];
    const zones = at(player);
    const lock = hazard.c3a
      ? lockEscapable(hazard, player, zones, center => [at(center)], c3aShootsWarning, c3aShootsMaxWarning, options)
      : { zones, warning: shootsTiming.telegraph };
    return applyLock(hazard, lock, c3aShootsWarning + shootsTiming.active);
  }

  const boarBodyRadius=52; // Same clearance as route Boss movement in game.js.
  function boarCharge(e,p,options) {
    const distance=Math.hypot(p.x-e.x,p.y-e.y);
    const h={kind:"bambooCharge",c3aArt:"c3a-bamboo-charge",x:e.x,y:e.y,
      angle:Math.atan2(p.y-e.y,p.x-e.x),r:32,length:globalThis.M7_BOAR?.r4 && kitCBoar(e) ? distance+64 : Math.min(360,distance+64),travelled:0,hit:false};
    if (!window.BOSS_AI.lockCandidateLane(h,p,options,boarBodyRadius,.86,1.16)) return null;
    h.phase="telegraph"; h.remaining=h.warningDuration=h.duration;
    // The existing bamboo renderer can show its native centerline until the
    // shared raster is ready. Only e.hazard drives movement and damage.
    h.point={x:h.endX,y:h.endY};
    e.bambooRush=h;
    return h;
  }

  function wrapAng(a) {
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a < -Math.PI) a += 2 * Math.PI;
    return a;
  }
  function driveBoar(e,h,p,dt,options) {
  const blocked=options.escapeBlocked, r=boarBodyRadius;
  const scale=e.speed>0 && Number.isFinite(options.speed) ? Math.min(1,Math.max(.2,options.speed/e.speed)) : 1;
  const distance=520*scale*dt, n=Math.ceil(distance/4), step=distance/n;
  const px=h.px,py=h.py,vx=(p.x-px)/n,vy=(p.y-py)/n;
  h.px=p.x; h.py=p.y;
  let contact=false;
  for(let i=0;i<n;i++){
    const x=px+i*vx-e.x,y=py+i*vy-e.y;
    if(!h.locked){
      const a=Math.atan2(y,x)-h.angle, diff=Math.atan2(Math.sin(a),Math.cos(a));
      if(Math.hypot(x,y)<=96 || Math.abs(diff)>=Math.PI/2) h.locked=true;
      else {
        const cap=h.turnRate*dt/n;
        h.turn=Math.max(-h.maxTurn,Math.min(h.maxTurn,h.turn+Math.min(cap,Math.max(-cap,diff))));
        h.angle=h.startAngle+h.turn;
      }
    }
    e.faceAng=h.angle;
    const dx=Math.cos(h.angle),dy=Math.sin(h.angle);
    const wall=d=>blocked(e.x+d*dx,e.y+d*dy,r,e.x,e.y);
    let d=step;
    if(wall(step)){
      let hi=step; d=0;
      for(let j=0;j<10;j++){
        const m=(hi+d)/2;
        if(wall(m)) hi=m; else d=m;
      }
      h.remaining=0; h.wallStopped=true;
    }
    // Sweep the two moving disks in relative space, truncated at time of impact with terrain.
    if(!contact && !h.hit){
      const rx=vx-step*dx,ry=vy-step*dy;
      const t=Math.max(0,Math.min(d/step,-(x*rx+y*ry)/(rx*rx+ry*ry || 1)));
      if(Math.hypot(x+t*rx,y+t*ry)<=h.r+playerRadius){
        h.impact={dx,dy,at:h.travelled+t*step}; contact=h.locked=true;
      }
    }
    e.x+=dx*d; e.y+=dy*d; h.travelled+=d;
    if(!h.remaining) break;
  }
  return contact;
}
  function moveCharge(e,h,p,dt,options) {
    if(h.r4) return driveBoar(e,h,p,dt,options);
    const speedScale=Number.isFinite(options.speed) && e.speed>0
      ? Math.max(0,Math.min(1,options.speed/e.speed)) : 1;
    if (h.kitC) {
      if (!Number.isFinite(h.startAngle)) h.startAngle = h.angle;
      const rate = h.turnRate || (52 * Math.PI / 180), cap = h.maxTurn || (35 * Math.PI / 180);
      const want = Math.atan2(p.y - e.y, p.x - e.x);
      let stepAng = wrapAng(want - h.angle);
      const maxStep = rate * Math.max(0, dt);
      if (stepAng > maxStep) stepAng = maxStep;
      if (stepAng < -maxStep) stepAng = -maxStep;
      let next = wrapAng(h.angle + stepAng - h.startAngle);
      if (next > cap) next = cap;
      if (next < -cap) next = -cap;
      h.turn = next; h.angle = wrapAng(h.startAngle + next);
    }
    const dx=Math.cos(h.angle),dy=Math.sin(h.angle);
    const start=h.travelled, limit=Math.min(h.length,start+520*speedScale*dt);
    while (h.travelled<limit) {
      const next=Math.min(limit,h.travelled+8);
      const step=next-h.travelled;
      const x=h.kitC ? e.x+dx*step : h.x+dx*next, y=h.kitC ? e.y+dy*step : h.y+dy*next;
      if (!options.escapeBlocked || options.escapeBlocked(x,y,boarBodyRadius,e.x,e.y)) { h.remaining=0; break; }
      e.x=x; e.y=y; h.travelled=next;
    }
    e.faceAng=h.angle;
    if (h.travelled>=h.length) h.remaining=0;
    if (h.kitC) return Math.hypot(p.x - e.x, p.y - e.y) <= h.r + playerRadius;
    const along=Math.max(start,Math.min(h.travelled,(p.x-h.x)*dx+(p.y-h.y)*dy));
    return Math.hypot(p.x-h.x-along*dx,p.y-h.y-along*dy)<=h.r+playerRadius;
  }

  function start(e, player, options = {}) {
    const step = e.bambooAttack || 0;
    if (kitCBoar(e) && !e.final && !e.isClone && !e.clone && !e.isSummon && !e.summon) {
      const gap = Math.hypot(player.x - e.x, player.y - e.y);
      if (step % 2 === 0 && gap >= 80) {
        const charge = boarCharge(e, player, options);
        if (charge) {
          charge.kitC = true;
          if(globalThis.M7_BOAR?.r4) { charge.r4=true; delete e.bambooRush; e.faceAng=charge.angle; } charge.startAngle = charge.angle;
          charge.turnRate = 52 * Math.PI / 180; charge.maxTurn = 35 * Math.PI / 180; charge.turn = 0;
          e.bambooAttack = step + 1; return e.hazard = charge;
        }
      }
      const hazard = { kind: "bambooShoots", c3a: false, kitC: true, x: player.x, y: player.y };
      hazard.strike = 0; hazard.radius = 50; markShoots(hazard, player, options);
      e.hazard = hazard; e.bambooAttack = step + 1; return e.hazard;
    }
    const boar = options.c3aCandidate === true && window.BOSS_AI?.officialCandidate(e,options,"bamboo-maze") &&
      !e.final && (e.bossIndex===0 || e.bossIndex===2 && e.gatekeeper);
    if (boar && e.bossIndex===0 && step%3===0) {
      e.bambooAttack=step+1;
      const charge=boarCharge(e,player,options);
      if (!charge) { e.attackCd=1.75; return null; }
      return e.hazard=charge;
    }
    const attacks = e.trialBoss?.attacks;
    const cut = boar ? (e.gatekeeper ? step%2===0 : step%3===2) :
      attacks ? attacks[step % attacks.length] === "bambooCut" : step % 2 === 0;
    const intense = e.final && e.hp <= e.max * .5;
    const kind = cut ? "bambooCut" : "bambooShoots";
    const c3a = !!(options.bambooC3a && intense && e.stageId === "bamboo-maze" &&
      e.officialWaveBoss === true && e.bossIndex === 3 && window.GAME_COMBAT_MATH?.isOfficialWaveBoss(e));
    const hazard = { kind, c3a, x: player.x, y: player.y };
    if (boar && e.gatekeeper && cut) hazard.boarCut=true;
    if (cut && options.c3aBossVersion === "v2" && options.c3aCandidate === true &&
        e.bossIndex === 1 && !e.final && !e.gatekeeper &&
        window.BOSS_AI?.officialCandidate(e, options, "bamboo-maze")) {
      const vertical = Math.abs(player.x - e.x) < Math.abs(player.y - e.y);
      const rx = vertical ? 28 : 136, ry = vertical ? 136 : 28;
      const side = (step % 2 ? -1 : 1);
      const layouts = [side, -side].map(sign => {
        const dx = vertical ? sign * 132 : 0, dy = vertical ? 0 : sign * 132;
        return { zones: [{ x: player.x, y: player.y, rx, ry },
          { x: player.x + dx, y: player.y + dy, rx, ry }],
          seam: { x: player.x + dx / 2, y: player.y + dy / 2, rx, ry } };
      });
      const exit = window.BOSS_AI.walkingExit(player, options, 1.05, 1.25, layouts.map(({seam}) =>
        point => Math.abs(point.x - seam.x) <= (vertical ? 14 : 100) &&
          Math.abs(point.y - seam.y) <= (vertical ? 100 : 14)));
      e.bambooAttack = step + 1;
      if (!exit) { e.attackCd = 1.75; return null; }
      const layout = layouts[exit.index];
      hazard.inkGate = true;
      hazard.c3aV2Art = "c3a-v2-bamboo-princess";
      hazard.seam = layout.seam;
      hazard.direction = 1;
      applyLock(hazard, { zones: layout.zones, warning: exit.warning });
    } else if (cut) {
      const vertical = Math.abs(player.x - e.x) < Math.abs(player.y - e.y);
      const side = step % 4 === 0 ? 1 : -1;
      const at = ({ x, y }, axis, flank) => {
        const zones = [{ x, y, rx: axis ? 46.8 : 145, ry: axis ? 145 : 46.8 }];
        if (intense) zones.push({ x: x + (axis ? 105 * flank : 0), y: y + (axis ? 0 : 105 * flank),
          rx: axis ? 39 : 115, ry: axis ? 115 : 39 });
        return zones;
      };
      const zones = at(player, vertical, side);
      const layoutsAt = center => [at(center, vertical, side), at(center, vertical, -side),
        at(center, !vertical, side), at(center, !vertical, -side)];
      const lock = c3a || hazard.boarCut
        ? lockEscapable(hazard, player, zones, layoutsAt, cutTiming.telegraph, c3aCutMaxWarning, options)
        : { zones, warning: cutTiming.telegraph };
      const axis = lock ? lock.zones[0].ry > lock.zones[0].rx : vertical;
      applyLock(hazard, lock, cutTiming.telegraph + cutTiming.active);
      if (hazard.boarCut && !lock) {
        e.bambooAttack=step+1; e.attackCd=1.75; return null;
      }
      hazard.direction = Math.sign(axis ? hazard.y - e.y : hazard.x - e.x) || 1;
    } else {
      hazard.strike = 0;
      hazard.radius = intense ? 58 : 50;
      markShoots(hazard, player, options);
    }
    e.hazard = hazard;
    e.bambooAttack = step + 1;
    return e.hazard;
  }

  function step(e, player, dt, options = {}) {
    const result = { hit: null, started: false, finished: false };
    if (e.bambooRush?.kind==="bambooCharge" && (e.bambooRush!==e.hazard || e.shield || e.dying || e.done || e.hp<=0))
      delete e.bambooRush;
    if (e.shield || e.dying || e.done || e.hp <= 0) { delete e.hazard; return result; }
    if (options.paused || !(dt > 0)) return result;
    const h = e.hazard, gate=options.earlyGate;
    if (!h) {
      e.attackCd = Math.max(0, (e.attackCd || 0) - dt);
      if (e.attackCd === 0 && Math.hypot(player.x - e.x, player.y - e.y) < 320 && (!gate || gate.ready(options,e,'telegraph'))) {
        const cast = start(e, player, options);
        result.started = cast?.phase === "telegraph";
        if (result.started) gate?.record(options,e,'telegraph');
      }
      return result;
    }
    if (h.staggerNextShoot) {
      if (gate && !gate.ready(options,e,'telegraph')) return result;
      delete h.staggerNextShoot;
      result.started = markShoots(h, player, options);
      if (result.started) gate?.record(options,e,'telegraph');
      return result;
    }
    const driving=h.r4 && h.phase==="active";
    const phaseStep=driving ? dt : Math.min(dt,Math.max(0,h.remaining));
    if(!driving) h.remaining-=dt;
    if (h.phase === "telegraph") {
      if (h.remaining <= 0) {
        if (gate && !gate.ready(options,e,'active')) {h.remaining=0;return result;}
        gate?.record(options,e,'active');
        if (h.kind==="bambooCharge") delete e.bambooRush;
        if(h.r4){ h.px=player.x; h.py=player.y; }
        h.phase = "active"; h.remaining = h.r4 ? 1 : h.kind === "bambooCharge" ? h.length/520 :
          h.kind === "bambooShoots" ? shootsTiming.active : cutTiming.active;
      }
    } else if (h.phase === "active" || h.phase === "gap") {
      const charge=h.kind==="bambooCharge";
      const touching=h.phase==="active" && (charge
        ? moveCharge(e,h,player,phaseStep,options)
        : !h.hit && h.zones.some(zone => contains(h, zone, player)));
      if (touching && !h.hit) {
        h.hit = true;
        result.hit = { kind: h.kind, damage: h.kind === "bambooCut" ? 16 : 18, x: player.x, y: player.y };
      }
      if (h.remaining <= 0) {
        if (h.kind === "bambooShoots" && h.strike < (h.kitC ? 3 : SHOOTS_STRIKES)) {
          if (gate && !gate.ready(options,e,'telegraph')) {
            h.staggerNextShoot=true; h.phase='recovery'; h.remaining=0; return result;
          }
          result.started = markShoots(h, player, options);
          if (result.started) gate?.record(options,e,'telegraph');
        } else {
          h.phase = "recovery";
          h.remaining = charge ? 1.35 : h.boarCut ? .32 :
            h.c3a && h.kind === "bambooShoots" ? 1.20 : cutTiming.recovery;
        }
      }
    } else if (h.remaining <= 0) {
      if (h.seam) {
        if (gate && !gate.ready(options,e,'telegraph')) return result;
        const lane = window.BOSS_AI.lockWalkingRect({ ...h.seam, warning: .86 }, player, options, 1.15);
        delete h.seam;
        if (lane) {
          applyLock(h, { zones: [lane], warning: lane.warning });
          result.started = true;
          gate?.record(options,e,'telegraph');
        } else h.remaining = .60;
        return result;
      }
      if (h.boarCut && !kitCBoar(e)) {
        if (gate && !gate.ready(options,e,'telegraph')) {h.remaining=0;return result;}
        const charge=boarCharge(e,player,options);
        if (charge) {
          e.hazard=charge; result.started=true; gate?.record(options,e,'telegraph');
        } else {
          h.boarCut=false; h.remaining=1.35;
        }
        return result;
      }
      delete e.hazard;
      e.attackCd = e.final ? 1.1 : 1.75;
      result.finished = true;
    }
    return result;
  }

  return Object.freeze({ isBamboo, mobMotion, start, step, cueFiles, shootsTiming, cutTiming });
})();
