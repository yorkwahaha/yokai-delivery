// V0.8-C2R1. Fixed initial warning; the returning blade immediately retraces its actual path.
(() => {
  const root = typeof window !== "undefined" ? window : globalThis;
  const moves = Object.freeze({
    princessFan: "落櫻飛扇", princessReturn: "返魂之舞", princessBlink: "幻櫻瞬身"
  });
  const order = Object.keys(moves);
  const stats = {
    princessFan: {range:336, length:424, r:24, angles:[-.64,-.32,0,.32,.64],
      warning:.85, speed:1020, damage:14, recovery:1.35},
    princessReturn: {range:340, length:412, r:26, angles:[0],
      warning:.81, speed:950, damage:12, recovery:1.50},
    princessBlink: {range:308, length:224, r:24, angles:[-.31,0,.31],
      warning:.77, speed:1240, damage:16, recovery:1.65}
  };
  // M6-10B DEV personalization candidate (options.sakuraPersonal): fast and
  // dense — shorter warnings/recoveries and a six-lane fan. Damage, length,
  // radius and speeds are inherited from stats unchanged.
  const PERSONAL = {
    princessFan: {warning: .78, recovery: 1.20, angles: [-.70, -.42, -.14, .14, .42, .70]},
    princessReturn: {warning: .75, recovery: 1.35},
    princessBlink: {warning: .70, recovery: 1.50}
  };
  const stat = (kind, options) => options?.sakuraPersonal ? {...stats[kind], ...PERSONAL[kind]} : stats[kind];
  const returnSpeed = 860, returnDamage = 13;
  const vanishDuration = .24, minLandingGap = 120, maxBlinkTravel = 338, bodyRadius = 24;
  const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  const aim = (a,b) => Math.atan2(b.y-a.y,b.x-a.x);
  const at = (p,angle,d) => ({x:p.x+Math.cos(angle)*d,y:p.y+Math.sin(angle)*d});
  const offsetY = options => options.bossVisualFootOffsetY || 0;
  const foot = (e,options) => ({x:e.x,y:e.y+offsetY(options)});
  const supports = e => e?.stageId === "sakura-pass" && e.type === "boss" &&
    e.officialWaveBoss === true && e.bossIndex === 1 && !e.final &&
    !e.clone && !e.isClone && !e.summon && !e.isSummon;
  const enabled = (e,options) => options.sakuraPrincess === true && options.stageId === "sakura-pass" && supports(e);

  function nearest(p, a, angle, length) {
    const along = (p.x-a.x)*Math.cos(angle)+(p.y-a.y)*Math.sin(angle);
    return at(a,angle,Math.max(0,Math.min(length,along)));
  }

  function covers(lane,p,pad=0) {
    return distance(p,nearest(p,lane,lane.angle,lane.length)) <= lane.r+pad;
  }

  function clearLength(from,angle,length,r,blocked) {
    if (blocked(from.x,from.y,r)) return 0;
    let d = 0, prior = from;
    while (d < length) {
      const next = Math.min(length,d+8), to = at(from,angle,next);
      if (blocked(to.x,to.y,r,prior.x,prior.y)) break;
      d = next;
      prior = to;
    }
    return d;
  }

  function makeLane(from,angle,length,r,blocked) {
    return {...from,angle,r,type:"lane",length:clearLength(from,angle,length,r,blocked)};
  }

  function warned(h,p,options,shapes,warning) {
    if (!shapes.length || options.playerForcedMove) return false;
    const exit = root.BOSS_AI.walkingExit(p,options,warning,warning+.24,[
      q => !shapes.some(s=>covers(s,q,8))
    ]);
    if (!exit) return false;
    Object.assign(h,{shapes,escapePoint:exit,phase:"telegraph",duration:exit.warning,t:0,hit:false});
    return true;
  }

  function warnFan(h,p,options) {
    const s = stat(h.kind, options);
    h.angle = aim(h,p);
    const shapes = s.angles.map(turn=>makeLane({x:h.x,y:h.y},h.angle+turn,s.length,s.r,options.escapeBlocked));
    if (h.kind !== "princessFan" && !covers(shapes[Math.floor(shapes.length/2)],p)) return false;
    return warned(h,p,options,shapes.filter(lane=>lane.length>=48),s.warning);
  }

  function legalLanding(e, target, p, options) {
    const from = foot(e,options), length = distance(from,target), gap = distance(p,target);
    if (gap < minLandingGap || gap > stats.princessBlink.length || length > maxBlinkTravel || length < 48) return false;
    const angle = aim(from,target), blocked = options.escapeBlocked;
    // The ground footprint and the simulation anchor must both clear the route.
    return clearLength(from,angle,length,bodyRadius,blocked) === length &&
      clearLength(e,angle,length,bodyRadius,blocked) === length;
  }

  function chooseLanding(e,h,p,options) {
    const facing = aim(h,p);
    const side = (e.princessBlinkSide || 1);
    for (const turn of [side*Math.PI/2,-side*Math.PI/2,side*1.97,-side*1.97]) {
      const target = at(p,facing+turn,176);
      if (!legalLanding(e,target,p,options)) continue;
      const cast = {...h,...target};
      if (warnFan(cast,p,options)) return target;
    }
    return null;
  }

  function start(e,p,options) {
    if (!enabled(e,options) || !p || e.hp <= 0 || e.dying || e.shield || e.hazard ||
        options.paused || options.playerForcedMove || typeof options.escapeBlocked !== "function") return false;
    const origin = foot(e,options);
    const turn = e.princessTurn || 0;
    const forced = Object.hasOwn(moves,options.princessMove);
    const kind = forced ? options.princessMove : order[turn % order.length];
    const gap = distance(origin,p);
    if (gap > stat(kind, options).range) {
      // At the edge of the preferred distance let the next move try to acquire.
      if (!forced && gap <= stat("princessReturn", options).range) e.princessTurn = turn+1;
      return false;
    }
    if (!forced) e.princessTurn = turn+1;
    const h = {...origin,kind,sakura:true,princess:true,leg:"out",angle:aim(origin,p),reach:424};
    if (kind === "princessBlink") {
      h.landing = chooseLanding(e,h,p,options);
      if (h.landing) Object.assign(h,{phase:"vanish",duration:vanishDuration,t:0,departure:origin});
    } else warnFan(h,p,options);
    if (!h.phase) {e.attackCd = .70;return false;}
    e.hazard = h;
    e.faceAng = h.angle;
    e.slamT = h.duration;
    e.slamRecoverT = 0;
    return true;
  }

  function recover(e,h,options) {
    Object.assign(h,{phase:"recovery",t:0,duration:stat(h.kind, options).recovery});
    e.slamT = 0;
    e.slamRecoverT = h.duration;
  }

  function returnFlight(e,h,options) {
    const shot = h.shots[0], from = {x:shot.x,y:shot.y};
    const lane = makeLane(from,shot.angle+Math.PI,shot.travelled,shot.r,options.escapeBlocked);
    if (lane.length <= 1e-6) {
      recover(e,h,options);
      return;
    }
    Object.assign(h,{leg:"return",shapes:[lane],hit:false});
    launch(h, options);
    e.slamT = 0;
  }

  function reappear(e,h,p,options) {
    const target = h.landing;
    const cast = {...h,...target};
    if (!legalLanding(e,target,p,options) || !warnFan(cast,p,options)) {
      recover(e,h,options);
      return false;
    }
    Object.assign(h,cast,{arrived:true});
    Object.assign(e,{x:target.x,y:target.y-offsetY(options),faceAng:h.angle,slamT:h.duration,
      princessBlinkSide:-(e.princessBlinkSide || 1)});
    return true;
  }

  function launch(h, options) {
    h.shots = h.shapes.map(s=>({...s,travelled:0,done:false}));
    h.phase = "active";
    h.t = 0;
    h.duration = Math.max(...h.shots.map(s=>s.length))/(h.leg === "return" ? returnSpeed : stat(h.kind, options).speed);
  }

  function fly(h,p,dt,blocked,options) {
    const s = stat(h.kind, options), returning = h.leg === "return";
    let hit = null;
    for (const shot of h.shots) {
      if (shot.done) continue;
      const stride = Math.min(shot.length-shot.travelled,(returning ? returnSpeed : s.speed)*dt);
      const clear = clearLength(shot,shot.angle,stride,shot.r,blocked);
      const point = nearest(p,shot,shot.angle,clear);
      if (clear > 0 && !h.hit && distance(p,point) <= shot.r && !blocked(p.x,p.y,2,point.x,point.y)) {
        h.hit = true;
        hit = {kind:h.kind,leg:h.leg,damage:returning ? returnDamage : s.damage};
      }
      Object.assign(shot,at(shot,shot.angle,clear));
      shot.travelled += clear;
      shot.done = clear < stride || shot.travelled >= shot.length-1e-6;
    }
    return hit;
  }

  function clear(e) {
    delete e.hazard;
    e.slamT = e.slamRecoverT = 0;
  }

  function step(e,p,dt,options) {
    const result = {hit:null,started:false,finished:false,warning:false,impact:false};
    if (!enabled(e,options) || e.hp <= 0 || e.dying || e.shield) {
      clear(e);
      return result;
    }
    if (!p || !(dt > 0) || options.paused) return result;
    const h = e.hazard;
    if (!h) {
      e.attackCd = Math.max(0,(e.attackCd || 0)-dt);
      if (!e.attackCd) result.started = start(e,p,options);
      result.warning = result.started && e.hazard.phase === "telegraph";
      return result;
    }
    const prior = h.t;
    h.t += dt;
    if (h.phase === "active") {
      result.hit = fly(h,p,Math.min(dt,h.duration-prior),options.escapeBlocked,options);
      if (h.t >= h.duration || h.shots.every(shot=>shot.done)) {
        if (h.kind === "princessReturn" && h.leg === "out") returnFlight(e,h,options);
        else recover(e,h,options);
      }
    } else if (h.phase === "recovery") {
      e.slamRecoverT = Math.max(0,h.duration-h.t);
      if (h.t >= h.duration) {
        clear(e);
        e.attackCd = options?.sakuraPersonal ? .62 : .78;
        result.finished = true;
      }
    } else {
      e.slamT = Math.max(0,h.duration-h.t);
      if (h.t >= h.duration) {
        if (h.phase === "vanish") result.warning = reappear(e,h,p,options);
        else {
          launch(h, options);
          result.impact = true;
        }
      }
    }
    return result;
  }

  function retreat(e,p,dt,options) {
    const from = foot(e,options), gap = distance(from,p);
    e.princessRetreating = gap < (e.princessRetreating ? 188 : 146);
    if (!e.princessRetreating || options.paused || options.speed <= 0 || dt <= 0) return false;
    const angle = gap > 1 ? aim(p,from) : e.faceAng+Math.PI || Math.PI;
    const length = Math.min(188-gap,Math.min(78,options.speed)*dt);
    for (const turn of [0,.58,-.58]) {
      const to = at(from,angle+turn,length), y = to.y-offsetY(options);
      if (options.escapeBlocked(to.x,y,bodyRadius,e.x,e.y) ||
          options.escapeBlocked(to.x,to.y,bodyRadius,from.x,from.y)) continue;
      Object.assign(e,{x:to.x,y,faceAng:aim(to,p)});
      return true;
    }
    return false;
  }

  const api = Object.freeze({moves,supports,enabled,start,step,retreat,covers});
  root.SAKURA_PRINCESS = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
