// V0.8 C1. World-space cast geometry is shared by collision and the B3R2 warning pass.
(() => {
  const root = typeof window !== "undefined" ? window : globalThis;
  const moves = Object.freeze({
    guardianRoots: "地脈突根",
    guardianSpread: "百根蔓延",
    guardianSweep: "巨木重擊"
  });
  const order = Object.keys(moves);
  const stats = {
    guardianRoots: {range:390, damage:16, warning:.82, active:.24, recovery:1.45},
    guardianSpread: {range:330, damage:16, warning:1.08, active:.32, recovery:1.60},
    guardianSweep: {range:124, damage:18, warning:1.35, active:.26, recovery:1.65}
  };
  // M6-10B DEV personalization candidate (options.sakuraPersonal): slow and
  // heavy — longer warnings, longer recoveries, slower re-engage. Damage,
  // range and active durations are inherited from stats unchanged.
  const PERSONAL = {
    guardianRoots: {warning: .94, recovery: 1.60},
    guardianSpread: {warning: 1.24, recovery: 1.75},
    guardianSweep: {warning: 1.55, recovery: 1.80}
  };
  const stat = (kind, options) => options?.sakuraPersonal ? {...stats[kind], ...PERSONAL[kind]} : stats[kind];
  const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  const project = (p,angle,length) => ({x:p.x+Math.cos(angle)*length,y:p.y+Math.sin(angle)*length});
  const angleGap = (a,b) => Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
  const supports = e => e?.stageId === "sakura-pass" && e.type === "boss" && e.officialWaveBoss === true &&
    !e.dying && !e.final && !e.clone && !e.isClone && !e.summon && !e.isSummon &&
    (e.bossIndex === 0 || e.bossIndex === 2);
  const enabled = (e,options) => options.sakuraGuardian === true && options.stageId === "sakura-pass" && supports(e);
  const origin = (e,options) => ({x:e.x,y:e.y+(options.bossVisualFootOffsetY || 0)});

  function covers(shape,p,pad=0) {
    if (shape.type === "circle") return distance(p,shape) <= shape.r+pad;
    if (shape.type === "sector") {
      return distance(p,shape) <= shape.r+pad &&
        angleGap(Math.atan2(p.y-shape.y,p.x-shape.x),shape.angle) <= shape.half+pad/shape.r;
    }
    const x = p.x-shape.x, y = p.y-shape.y;
    const along = Math.cos(shape.angle)*x+Math.sin(shape.angle)*y;
    const end = project(shape,shape.angle,Math.max(0,Math.min(along,shape.length)));
    return distance(p,end) <= shape.r+pad;
  }

  function laneLength(start,angle,blocked,radius) {
    if (blocked(start.x,start.y,radius)) return 0;
    let from = start;
    for (let n=8; n<=288; n+=8) {
      const to = project(start,angle,n);
      if (blocked(to.x,to.y,radius,from.x,from.y)) return n-8;
      from = to;
    }
    return 288;
  }

  function pathBlocked(from,to,blocked,radius) {
    const steps = Math.max(1,Math.ceil(distance(from,to)/8));
    let prior = from;
    for (let i=1;i<=steps;i++) {
      const x=from.x+(to.x-from.x)*i/steps, y=from.y+(to.y-from.y)*i/steps;
      if (blocked(x,y,radius,prior.x,prior.y)) return true;
      prior = {x,y};
    }
    return false;
  }

  function spread(h,p,options) {
    const count = h.returning ? 7 : 5;
    const blocked = options.escapeBlocked;
    for (const offset of [Math.PI/3,-Math.PI/3,2*Math.PI/3,-2*Math.PI/3,Math.PI,0]) {
      const safeAngle = h.angle+offset;
      const shapes = [];
      for (let i=0;i<count;i++) {
        // Keep a broad open wedge between the first and last root.
        const angle = safeAngle+Math.PI/3+i*(4*Math.PI/3)/(count-1);
        const start = project(h,angle,64), r = 29;
        const length = laneLength(start,angle,blocked,r);
        if (length >= 8 && !pathBlocked(h,start,blocked,4))
          shapes.push({...start,type:"lane",angle,length,r});
      }
      const inWedge = q => angleGap(Math.atan2(q.y-h.y,q.x-h.x),safeAngle) <= Math.PI/3;
      if (shapes.length && lock(h,p,options,shapes,inWedge)) return true;
    }
    return false;
  }

  function lock(h,p,options,shapes,isExit=()=>true) {
    const warning = stat(h.kind, options).warning;
    const exit = root.BOSS_AI.walkingExit(p,options,warning,warning+.24,[
      point => isExit(point) && !shapes.some(shape => covers(shape,point,8))
    ]);
    if (!exit) return false;
    h.shapes = shapes;
    h.reach = Math.max(...shapes.map(s=>distance(h,s)+(s.length || 0)+s.r));
    h.escapePoint = exit;
    h.phase = "telegraph";
    h.duration = exit.warning;
    h.t = 0;
    return true;
  }

  function lockRoots(h,p,options) {
    // Sample the last position actually occupied at the start of each beat.
    // This snapshot stays fixed throughout its warning and eruption.
    return distance(h,p) <= stat("guardianRoots", options).range &&
      lock(h,p,options,[{x:p.x,y:p.y,type:"circle",r:62}]);
  }

  function start(e,p,options) {
    if (!enabled(e,options) || !p || e.hp <= 0 || e.shield || e.hazard || options.paused ||
        options.playerForcedMove || typeof options.escapeBlocked !== "function") return false;
    const o = origin(e,options);
    const step = e.guardianStep || 0;
    const forced = Object.hasOwn(moves,options.guardianMove);
    const kind = forced ? options.guardianMove : order[step % order.length];
    if (distance(o,p) > stat(kind, options).range) return false;
    if (kind === "guardianSweep" && pathBlocked(o,p,options.escapeBlocked,4)) return false;
    const angle = Math.atan2(p.y-o.y,p.x-o.x);
    const h = {...o,angle,kind,sakura:true,guardian:true,beat:0,returning:e.bossIndex===2};
    const placed = kind === "guardianRoots" ? lockRoots(h,p,options)
      : kind === "guardianSpread" ? spread(h,p,options)
      : lock(h,p,options,[{...o,type:"circle",r:288}]);
    if (!forced) e.guardianStep = step+1;
    if (!placed) {
      e.attackCd = .75;
      return false;
    }
    e.hazard = h;
    e.faceAng = angle;
    e.slamT = h.duration;
    return true;
  }

  function recover(e,h,options) {
    h.phase = "recovery";
    h.t = 0;
    h.duration = stat(h.kind, options).recovery;
    e.slamRecoverT = h.duration;
  }

  function hit(h,p,options) {
    if (h.hit || !h.shapes.some(shape => covers(shape,p) &&
        (shape.type === "lane" || !pathBlocked(shape,p,options.escapeBlocked,4)))) return null;
    h.hit = true;
    const result = {kind:h.kind,damage:stats[h.kind].damage};
    if (h.kind === "guardianSweep") {
      const angle = distance(h,p) > 0 ? Math.atan2(p.y-h.y,p.x-h.x) : h.angle;
      result.knock = {dx:Math.cos(angle),dy:Math.sin(angle),remaining:96,duration:.24};
    }
    return result;
  }

  function step(e,p,dt,options) {
    const result = {hit:null,started:false,finished:false,warning:false,impact:false};
    if (e.hp <= 0 || e.dying || e.shield) {
      delete e.hazard;
      e.slamT = e.slamRecoverT = 0;
      return result;
    }
    if (!p || !(dt > 0) || options.paused) return result;
    if (!e.hazard) {
      e.attackCd = Math.max(0,(e.attackCd || 0)-dt);
      if (!e.attackCd) result.warning = result.started = start(e,p,options);
      return result;
    }
    const h = e.hazard;
    h.t += dt;
    if (h.phase === "telegraph") {
      e.slamT = Math.max(0,h.duration-h.t);
      if (h.t >= h.duration) {
        h.phase = "active";
        h.t = 0;
        h.duration = stat(h.kind, options).active;
        result.impact = true;
        result.hit = hit(h,p,options);
      }
    } else if (h.phase === "active") {
      if (h.t < h.duration) result.hit = hit(h,p,options);
      else {
        if (h.kind === "guardianRoots" && h.beat+1 < (h.returning ? 3 : 2) && lockRoots(h,p,options)) {
          h.beat++;
          e.slamT = h.duration;
          result.warning = true;
        } else recover(e,h,options);
      }
    } else {
      e.slamRecoverT = Math.max(0,h.duration-h.t);
      if (h.t >= h.duration) {
        delete e.hazard;
        e.attackCd = options?.sakuraPersonal ? .85 : .70;
        result.finished = true;
      }
    }
    return result;
  }

  const api = Object.freeze({moves,supports,enabled,start,step,covers});
  root.SAKURA_GUARDIAN = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
