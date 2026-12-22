// V0.8 C3-A. Only the fourth official Sakura Pass boss uses these casts.
(() => {
  const root = typeof window !== "undefined" ? window : globalThis;
  const moves = Object.freeze({tenguSweep:"羽扇橫掃",tenguCombo:"妖風連斬"});
  const order = Object.keys(moves);
  const pursuit = Object.freeze({speed:138,engage:96,resume:126});
  const sweep = {range:132,r:148,half:1.02,windup:.18,active:.16,damage:10,recovery:1.15};
  const combo = {
    range:180, warning:1.02, extended:1.26, recovery:1.55,
    interval:.40, speed:760, inner:42, depth:28,
    angles:[45,60,90,120,150], reaches:[400,440,475,510,550]
  };
  // M6-10B DEV personalization candidate (options.sakuraPersonal): compact
  // cadence — shorter tells and recoveries only. windup/interval stay on
  // the base values because the motion pass normalizes on those absolute
  // timings; damage, ranges, reaches and speeds are inherited unchanged.
  const PERSONAL_SWEEP = {recovery: 1.0};
  const PERSONAL_COMBO = {warning: .95, extended: 1.18, recovery: 1.35};
  const tuning = options => options?.sakuraPersonal
    ? {sweep: {...sweep, ...PERSONAL_SWEEP}, combo: {...combo, ...PERSONAL_COMBO}}
    : {sweep, combo};
  const eps = 1e-9;
  const supports = e => e?.type === "boss" && e.stageId === "sakura-pass" &&
    e.officialWaveBoss === true && e.bossIndex === 3 && e.final === true &&
    !e.dying && !e.clone && !e.isClone && !e.summon && !e.isSummon;
  const enabled = (e,options) => options.sakuraTengu === true && options.stageId === "sakura-pass" && supports(e);
  const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  const aim = (a,b) => Math.atan2(b.y-a.y,b.x-a.x);

  function covers(shape,p) {
    const gap=distance(shape,p);
    const a = aim(shape,p)-shape.angle;
    return gap <= shape.r && (gap === 0 || Math.abs(Math.atan2(Math.sin(a),Math.cos(a))) <= shape.half);
  }

  function clearStrike(from,to,options,r=4) {
    if (options.strikeClear) return options.strikeClear(from,to,r);
    // Standalone AI callers may only have the swept terrain collision callback.
    const count = Math.max(1,Math.ceil(distance(from,to)/8));
    let prior = from;
    for (let i=1;i<=count;i++) {
      const x = from.x+(to.x-from.x)*i/count, y = from.y+(to.y-from.y)*i/count;
      if (options.escapeBlocked(x,y,r,prior.x,prior.y)) return false;
      prior = {x,y};
    }
    return true;
  }

  function start(e,p,options) {
    if (!enabled(e,options) || !p || e.hp <= 0 || e.shield || e.hazard || options.paused ||
        options.playerForcedMove || typeof options.escapeBlocked !== "function") return false;
    const forced = Object.hasOwn(moves,options.tenguMove);
    const turn = e.tenguTurn || 0;
    const kind = forced ? options.tenguMove : order[turn % order.length];
    const basic = kind === "tenguSweep";
    const tuned = tuning(options);
    const h = {x:e.x,y:e.y+(options.bossVisualFootOffsetY || 0),kind,sakura:true,tengu:true,
      count:basic ? 1 : e.hp <= e.max*.5 ? 5 : 3,t:0};
    if (distance(h,p) > (basic ? tuned.sweep : tuned.combo).range || !clearStrike(h,p,options)) return false;
    if (!forced) e.tenguTurn = turn+1;
    const angle = aim(h,p);
    if (basic) {
      Object.assign(h,{phase:"windup",duration:tuned.sweep.windup,reach:tuned.sweep.r,
        shapes:[{type:"sector",x:h.x,y:h.y,r:tuned.sweep.r,half:tuned.sweep.half,angle}]});
    } else {
      // The tell marks the cast, and either the close pocket or terrain cover
      // has to be reachable before the first live-aimed blade leaves the fan.
      const safe = root.BOSS_AI.walkingExit(p,options,tuned.combo.warning,tuned.combo.extended,[
        q => distance(h,q) <= combo.inner-8 || !clearStrike(h,q,options,2)
      ]);
      if (!safe) {
        e.attackCd = .65;
        return false;
      }
      Object.assign(h,{phase:"telegraph",duration:safe.warning,escapePoint:safe,
        reach:combo.reaches[h.count-1],inner:combo.inner,depth:combo.depth,shots:[],
        shapes:[{type:"circle",x:h.x,y:h.y,r:112}],nextBeat:0});
    }
    e.faceAng = angle;
    e.slamT = h.duration;
    e.hazard = h;
    return true;
  }

  function clear(e) {
    delete e.hazard;
    e.slamT = e.slamRecoverT = 0;
  }

  function recover(e,h,duration) {
    Object.assign(h,{phase:"recovery",t:0,duration});
    e.slamRecoverT = duration;
  }

  function clipReach(h,angle,half,reach,options) {
    const dx=Math.cos(angle), dy=Math.sin(angle), spread=Math.sin(half);
    // The swept disk encloses the whole angular slice. A corner between
    // sampled directions therefore cannot leave an open blade behind a wall.
    const open = d => clearStrike(h,{x:h.x+d*dx,y:h.y+d*dy},options,4+d*spread);
    if (open(reach)) return reach;
    let lo=0, hi=reach;
    while (hi-lo > 1) {
      const mid=(lo+hi)/2;
      if (open(mid)) lo=mid;
      else hi=mid;
    }
    return lo;
  }

  function launch(e,h,p,options) {
    const beat=h.nextBeat++, angle=aim(h,p), reach=tuning(options).combo.reaches[beat];
    const degrees=tuning(options).combo.angles[beat], half=degrees*Math.PI/360;
    const n=Math.ceil(degrees/5), width=2*half/n;
    const sections=Array.from({length:n},(_,i)=>{
      const start=angle-half+i*width;
      return {start,end:start+width,limit:clipReach(h,start+width/2,width/2,reach,options)};
    });
    const last=beat===h.count-1;
    h.shots.push({beat,angle,half,reach,last,sections,front:h.inner,hit:false,
      end:Math.max(...sections.map(s=>s.limit))+h.depth});
    Object.assign(h,{beat,last});
    e.faceAng=angle;
    e.attackT=.16;
  }

  // Intersect the player's frame segment with an angular slice and its
  // travelling annulus. All radial boundaries are linear in frame time.
  function contactTime(h,shot,a,b,front,delta) {
    const x=a.x-h.x, y=a.y-h.y, dx=b.x-a.x, dy=b.y-a.y;
    const aa=dx*dx+dy*dy, bb=2*(x*dx+y*dy), cc=x*x+y*y;
    let first=Infinity;
    for (const section of shot.sections) {
      if (section.limit < h.inner || front-h.depth > section.limit+eps) continue;
      let lo=0, hi=Math.min(1,first);
      for (const [angle,sign] of [[section.start,1],[section.end,-1]]) {
        const c=Math.cos(angle)*sign, s=Math.sin(angle)*sign;
        const origin=c*y-s*x, slope=c*dy-s*dx;
        if (Math.abs(slope)<eps) {
          if (origin < -eps) hi=-1;
        } else if (slope>0) lo=Math.max(lo,-origin/slope);
        else hi=Math.min(hi,-origin/slope);
      }
      if (lo>hi+eps) continue;
      const times=[lo,hi];
      for (const [r,v] of [[h.inner,0],[section.limit,0],[front,delta],[front-h.depth,delta]]) {
        if (r<0 && r+v<0) continue;
        const A=aa-v*v, B=bb-2*r*v, C=cc-r*r;
        if (Math.abs(A)<eps) {
          if (Math.abs(B)>eps && -C/B>lo && -C/B<hi) times.push(-C/B);
        } else {
          const discriminant=B*B-4*A*C;
          if (discriminant<0) continue;
          const D=Math.sqrt(discriminant);
          for (const t of [(-B-D)/(2*A),(-B+D)/(2*A)]) if (t>lo && t<hi) times.push(t);
        }
      }
      times.sort((a,b)=>a-b);
      const inside = t => {
        const r2 = (x+dx*t)**2+(y+dy*t)**2;
        const inner = Math.max(h.inner,front+delta*t-h.depth);
        const outer = Math.min(section.limit,front+delta*t);
        return r2 >= inner*inner-eps && r2 <= outer*outer+eps;
      };
      for (let i=0;i<times.length;i++) {
        const t=times[i];
        if (inside(t) || (i+1<times.length && inside((t+times[i+1])/2))) {
          first=Math.min(first,t);
          break;
        }
      }
    }
    return first;
  }

  function moveBlades(h,a,b,dt,options,result) {
    const delta=tuning(options).combo.speed*dt;
    let first=result.hit ? 0 : Infinity;
    for (const shot of h.shots) {
      if (!shot.hit) {
        const t=contactTime(h,shot,a,b,shot.front,delta);
        if (Number.isFinite(t)) {
          const point={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};
          if (clearStrike(h,point,options)) {
            shot.hit=true;
            if (t<first) {
              first=t;
              const hit={kind:h.kind,beat:shot.beat,damage:shot.last ? 13 : 8};
              if (shot.last) {
                const angle=aim(h,point);
                hit.knock={dx:Math.cos(angle),dy:Math.sin(angle),remaining:104,duration:.25,stopAtWall:true};
              }
              result.hit=hit;
            }
          }
        }
      }
      shot.front+=delta;
    }
    h.shots=h.shots.filter(shot=>shot.front < shot.end-eps);
  }

  function flight(e,h,p,dt,options,result) {
    const from=options.tenguPlayerFrom || p;
    const point = t => ({x:from.x+(p.x-from.x)*t/dt,y:from.y+(p.y-from.y)*t/dt});
    let advanced=0;
    while (h.nextBeat<h.count && h.nextBeat*tuning(options).combo.interval <= h.t+dt+eps) {
      const next=Math.max(advanced,h.nextBeat*combo.interval-h.t);
      if (next>advanced) moveBlades(h,point(advanced),point(next),next-advanced,options,result);
      launch(e,h,p,options);
      result.impact=true;
      advanced=next;
    }
    moveBlades(h,point(advanced),p,Math.max(0,dt-advanced),options,result);
    h.t+=dt;
    if (h.nextBeat===h.count && !h.shots.length) recover(e,h,tuning(options).combo.recovery);
  }

  function step(e,p,dt,options) {
    const result = {hit:null,started:false,finished:false,warning:false,impact:false};
    if (e.hp <= 0 || e.dying || e.shield || e.hazard?.tengu && !enabled(e,options)) {
      clear(e);
      return result;
    }
    if (!p || !(dt > 0) || options.paused) return result;
    if (!e.hazard) {
      e.attackCd = Math.max(0,(e.attackCd || 0)-dt);
      if (!e.attackCd && start(e,p,options)) {
        result.started = true;
        result.warning = e.hazard.phase === "telegraph";
      }
      return result;
    }
    const h = e.hazard;
    if (h.kind === "tenguCombo" && h.phase === "active") {
      flight(e,h,p,dt,options,result);
      return result;
    }
    h.t = Math.min(h.t+dt,h.duration);
    if (h.phase === "telegraph" || h.phase === "windup") e.slamT = h.duration-h.t;
    if (h.phase === "recovery") e.slamRecoverT = h.duration-h.t;
    if (h.t < h.duration-eps) return result;

    if (h.phase === "telegraph") {
      Object.assign(h,{phase:"active",t:0,shapes:[]});
      e.slamT=0;
      launch(e,h,p,options);
      result.impact=true;
    } else if (h.phase === "windup") {
      Object.assign(h,{phase:"active",t:0,duration:tuning(options).sweep.active});
      e.slamT=0;
      result.impact=true;
      if (covers(h.shapes[0],p) && clearStrike(h,p,options))
        result.hit={kind:h.kind,beat:0,damage:tuning(options).sweep.damage};
    } else if (h.phase === "active") {
      recover(e,h,tuning(options).sweep.recovery);
    } else {
      clear(e);
      e.attackCd = options?.sakuraPersonal ? .60 : .72;
      result.finished = true;
    }
    return result;
  }

  const motionTiming = Object.freeze({windup:sweep.windup,interval:combo.interval});
  const api = Object.freeze({moves,pursuit,supports,enabled,start,step,clear,motionTiming});
  root.SAKURA_TENGU = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
