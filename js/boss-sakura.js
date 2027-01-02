// Sakura Pass only: locked tells, committed wind attacks and staggered roots.
(() => {
  const root = typeof window !== 'undefined' ? window : globalThis;
  const guardian = root.SAKURA_GUARDIAN || (typeof module !== 'undefined' && module.exports ? require('./boss-sakura-guardian.js') : null);
  const princess = root.SAKURA_PRINCESS || (typeof module !== 'undefined' && module.exports ? require('./boss-sakura-princess.js') : null);
  const tengu = root.SAKURA_TENGU || (typeof module !== 'undefined' && module.exports ? require('./boss-sakura-tengu.js') : null);
  const tenguLab = root.SAKURA_TENGU_LAB || (typeof module !== 'undefined' && module.exports ? require('./boss-mechanics-s3-tengu.js') : null);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const enraged = e => !!e.final && e.hp <= e.max * .5;
  const walkSpeed = index => [130, 140, 150, 165][index] || 130;
  function segmentDistance(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy || 1), 0, 1);
    return Math.hypot(p.x-a.x-dx*t, p.y-a.y-dy*t);
  }
  function candidateRoots(h, p, options, spread) {
    const blocked = options.escapeBlocked;
    if (!blocked || blocked(p.x,p.y,18)) return false;
    h.r = 54;
    h.pulseDuration = .24;
    h.marks = [{x:p.x,y:p.y,delay:0}];
    if (spread) {
      for (const side of [-100,100]) {
        const x=p.x-Math.sin(h.angle)*side, y=p.y+Math.cos(h.angle)*side;
        if (!blocked(x,y,18,p.x,p.y)) h.marks.push({x,y,delay:h.marks.length*.18});
      }
    }
    const exit = root.BOSS_AI.walkingExit(p,options,.82,1.10,
      [q => h.marks.every(m=>distance(q,m)>h.r+18+4)]);
    if (!exit) return false;
    h.escapePoint=exit; h.duration=exit.warning;
    h.activeDuration=h.marks[h.marks.length-1].delay+h.pulseDuration;
    h.reach=Math.max(...h.marks.map(m=>distance(h,m)+h.r));
    return true;
  }

  function candidateBlade(h,p,options) {
    const facing=h.angle;
    h.r=17; h.speed=495*1.75;
    // A crosswind cuts across the new lock. At a wall, try its opposite
    // approach, then the longitudinal lane before dropping the beat.
    for (const turn of [Math.PI/2,-Math.PI/2,0,Math.PI]) {
      h.angle=facing+turn;
      h.x=p.x-112*Math.cos(h.angle); h.y=p.y-112*Math.sin(h.angle);
      h.footOffsetY=0; h.length=224;
      if (!root.BOSS_AI.lockCandidateLane(h,p,options,h.r,.66,.94)) continue;
      h.reach=h.length; h.activeDuration=h.length/h.speed;
      h.shots=[{x:h.x,y:h.y,angle:h.angle,limit:h.length,travelled:0,dead:false}];
      return true;
    }
    return false;
  }

  function start(e, p, options = {}, follow = null) {
    if (!e || e.hp <= 0 || e.shield || e.hazard || !p) return false;
    if (guardian?.enabled(e,options)) return guardian.start(e,p,options);
    if (princess?.enabled(e,options)) return princess.start(e,p,options);
    // DEV bossMechanics lab outranks the shipped tengu dispatch (its hazards
    // carry tenguLab, never tengu, so older .tengu checks cannot steal them).
    if (tenguLab?.enabled(e,options)) {
      const started = tenguLab.start(e,p,options);
      if (started && e.hazard && !e.hazard.bossMechanicsCandidate) e.hazard.bossMechanicsCandidate = "sakuraTenguLab";
      return started;
    }
    if (tengu?.enabled(e,options)) return tengu.start(e,p,options);
    const candidate = options.c3aCandidate === true && root.BOSS_AI?.officialCandidate(e,options,'sakura-pass');
    const rage = enraged(e), chain = follow === 'rush' || !!e._sakuraFollowup;
    e._sakuraFollowup = false;
    const teachRoots = candidate && (e.bossIndex===0 || e.bossIndex===2 && e.gatekeeper || rage && e.bossIndex===3);
    const pool = root.M7?.index === 3 ? (e.bossIndex===0 ? ['sakuraRush','sakuraFan'] : e.bossIndex===1 ? ['sakuraFan','sakuraBloom'] : e.bossIndex===2 ? ['sakuraBloom','sakuraRush'] : ['sakuraRush','sakuraBloom','sakuraFan'])
      : teachRoots ? ['sakuraBloom','sakuraRush','sakuraFan']
      : e.bossIndex === 0 ? ['sakuraRush','sakuraFan','sakuraBloom']
      : e.bossIndex === 1 ? ['sakuraFan','sakuraBloom','sakuraRush']
      : ['sakuraRush','sakuraBloom','sakuraFan'];
    const turn = e._sakuraAttackStep || 0;
    const kind = follow==='roots' ? 'sakuraBloom' : follow==='blade' ? 'sakuraFan'
      : chain ? 'sakuraRush' : pool[turn % pool.length];
    if (!chain && !follow) e._sakuraAttackStep = turn + 1;
    const footOffsetY = Math.max(0, Number(options.bossVisualFootOffsetY) || 0);
    const origin = {x:e.x,y:e.y+footOffsetY};
    const angle = Math.atan2(p.y-origin.y, p.x-origin.x);
    const blocked = options.blocked || (() => false);
    const h = {kind,sakura:true,phase:'telegraph',t:0,x:origin.x,y:origin.y,angle,
      footOffsetY,chain,rage,hit:false,duration:rage ? .9 : 1.02,
      recoveryDuration:rage ? .68 : .85};
    if (teachRoots && kind==='sakuraBloom') {
      h.c3aArt='c3a-sakura-roots';
      const gate=e.bossIndex===2;
      if (gate && !follow) {
        h.c3aBeat='feint'; h.c3aNext='roots';
        h.r=54; h.duration=.40; h.marks=[{x:p.x,y:p.y,delay:0}];
      } else {
        if (!candidateRoots(h,p,options,rage)) { e.attackCd=.95; return false; }
        h.c3aBeat='roots'; h.c3aNext=gate ? 'blade' : rage ? 'rush' : null;
        h.recoveryDuration=h.c3aNext ? .30 : 1.25;
      }
    } else if (follow==='blade') {
      if (!candidateBlade(h,p,options)) return false;
      h.c3aArt='c3a-sakura-roots'; h.c3aBeat='blade'; h.recoveryDuration=1.35;
    } else if (kind === 'sakuraRush') {
      h.duration = chain ? .7 : e.bossIndex === 0 ? 1 : .88;
      h.activeDuration = .62;
      h.speed = rage ? 940 : 860;
      h.r = 46;
      h.length = Math.min(h.speed*h.activeDuration, Math.max(180,distance(origin,p)+100));
      h.travelled = 0;
      h.recoveryDuration = chain ? .85 : .72;
      if (follow==='rush') {
        h.c3aBeat='rush'; h.recoveryDuration=1.35;
        if (!root.BOSS_AI.lockCandidateLane(h,p,options,32,.78,1.05)) return false;
      } else for (let d=8;d<=h.length+8;d+=8) {
        const trial = Math.min(d,h.length);
        if (blocked(e.x+Math.cos(angle)*trial,e.y+Math.sin(angle)*trial)) {
          h.length = Math.max(0,trial-8);break;
        }
      }
    } else if (kind === 'sakuraFan') {
      const count = rage ? 7 : 5, spread = rage ? 1 : .9;
      h.r = 17;h.reach = 540;h.speed = (rage ? 555 : 495) * 1.75;
      h.activeDuration = h.reach/h.speed;
      h.shots = Array.from({length:count},(_,i)=>({
        x:h.x,y:h.y,angle:angle-spread+i*spread*2/(count-1),travelled:0,dead:false
      }));
      for (const shot of h.shots) {
        shot.limit=h.reach;
        for(let d=8;d<=h.reach;d+=8) {
          if(blocked(h.x+Math.cos(shot.angle)*d,h.y+Math.sin(shot.angle)*d,8)) {shot.limit=Math.max(0,d-8);break;}
        }
      }
    } else {
      h.r = 74;h.pulseDuration = .34;
      const bounds = options.bounds || {minX:900,maxX:1800};
      const offsets = [[0,0],[35,165],[35,-165],[-160,100],[-160,-100]].slice(0,rage ? 5 : 3);
      h.marks = [];
      for (const [forward,side] of offsets) {
        const mark = {
          x:clamp(p.x+Math.cos(angle)*forward-Math.sin(angle)*side,bounds.minX+h.r+20,bounds.maxX-h.r-20),
          y:p.y+Math.sin(angle)*forward+Math.cos(angle)*side
        };
        if (h.marks.some(a=>distance(a,mark)<h.r*1.7)) continue;
        if ([[0,0],[h.r,0],[-h.r,0],[0,h.r],[0,-h.r]].some(([x,y])=>blocked(mark.x+x,mark.y+y))) continue;
        mark.delay = h.marks.length*.24;
        h.marks.push(mark);
      }
      h.activeDuration = Math.max(.34,(h.marks.length-1)*.24+.34);
      h.reach=Math.max(0,...h.marks.map(mark=>distance(origin,mark)+h.r));
    }
    e.hazard = h;e.slamT = h.duration;e.slamRecoverT = 0;
    return true;
  }

  function advanceBeat(e,p,options,result) {
    const h=e.hazard, gate=options.earlyGate;
    if (gate && !gate.ready(options,e,'telegraph')) { h.t=h.duration; return result; }
    delete e.hazard;
    if (start(e,p,options,h.c3aNext)) {
      result.started=true; gate?.record(options,e,'telegraph');
    } else {
      // No real escape or no clear lane. Keep a harmless punish window.
      h.c3aNext=null; h.phase='recovery'; h.t=0; h.duration=1.35;
      h.endingFrame=false; e.hazard=h; e.slamT=0; e.slamRecoverT=h.duration;
    }
    return result;
  }
  function step(e, p, dt, options = {}) {
    const result = {hit:null,started:false,finished:false};
    if (tenguLab?.enabled(e,options) || e?.hazard?.tenguLab) {
      const stepped = tenguLab.step(e,p,dt,options);
      if (tenguLab.enabled(e,options) && e.hazard &&
          (e.hazard.tenguLab || (e.hazard.tengu && ["tenguSweep","tenguCombo"].includes(e.hazard.kind))) &&
          !e.hazard.bossMechanicsCandidate) e.hazard.bossMechanicsCandidate = "sakuraTenguLab";
      return stepped;
    }
    if (guardian?.enabled(e,options)) return guardian.step(e,p,dt,options);
    if (princess?.enabled(e,options) || e?.hazard?.princess) return princess.step(e,p,dt,options);
    if (tengu?.enabled(e,options) || e?.hazard?.tengu) return tengu.step(e,p,dt,options);
    if (!e || e.hp <= 0) {
      if (e) {delete e.hazard;e._sakuraFollowup=false;e.slamT=0;e.slamRecoverT=0;}
      return result;
    }
    if (!(dt>0) || options.paused || e.shield || !p) return result;
    e.attackCd = Math.max(0,(e.attackCd || 0)-dt);
    const gate=options.earlyGate;
    if (!e.hazard && e.attackCd===0 && distance(e,p)<500 && (!gate || gate.ready(options,e,'telegraph'))) {
      result.started=start(e,p,options);
      if (result.started) gate?.record(options,e,'telegraph');
    }
    const h = e.hazard;
    if (!h) return result;
    const before = h.t;
    h.endingFrame=false;
    h.t += dt;
    if (h.phase==='telegraph') {
      e.slamT=Math.max(0,h.duration-h.t);
      if (h.t>=h.duration) {
        if (h.c3aBeat==='feint') return advanceBeat(e,p,options,result);
        if (gate && !gate.ready(options,e,'active')) {h.t=h.duration;return result;}
        gate?.record(options,e,'active');
        h.phase='active';h.t=0;h.duration=h.activeDuration;e.slamT=0;
      }
      return result;
    }
    if (h.phase==='active') {
      h.activeTime=Math.min(h.t,h.duration);
      const activeDt = Math.min(dt,Math.max(0,h.duration-before));
      const blocked = options.blocked || (() => false);
      if (h.kind==='sakuraRush') {
        const slow = Number.isFinite(options.speed) && e.speed>0 ? clamp(options.speed/e.speed,0,1) : 1;
        const travel = Math.min(h.speed*slow*activeDt,Math.max(0,h.length-h.travelled));
        const steps = Math.max(1,Math.ceil(travel/8)), stride = travel/steps;
        for (let i=0;i<steps;i++) {
          const old = {x:e.x,y:e.y+h.footOffsetY};
          const nx=e.x+Math.cos(h.angle)*stride, ny=e.y+Math.sin(h.angle)*stride;
          if (blocked(nx,ny)) {h.t=h.duration;break;}
          e.x=nx;e.y=ny;h.travelled+=stride;
          if (!h.hit && segmentDistance(p,old,{x:e.x,y:e.y+h.footOffsetY})<=h.r+18) {
            h.hit=true;result.hit={kind:h.kind,damage:20,x:e.x,y:e.y+h.footOffsetY};
          }
        }
        e.faceAng=h.angle;
        if (h.travelled>=h.length-.01) h.t=h.duration;
      } else if (h.kind==='sakuraFan') {
        for (const shot of h.shots) {
          if (shot.dead) continue;
          const travel=Math.min(h.speed*activeDt,shot.limit-shot.travelled);
          const steps=Math.max(1,Math.ceil(travel/10)),stride=travel/steps;
          for(let i=0;i<steps;i++) {
            const old={x:shot.x,y:shot.y};
            const nx=shot.x+Math.cos(shot.angle)*stride,ny=shot.y+Math.sin(shot.angle)*stride;
            if (blocked(nx,ny,8)) {shot.dead=true;break;}
            shot.x=nx;shot.y=ny;shot.travelled+=stride;
            if (!h.hit && segmentDistance(p,old,shot)<=h.r+18) {
              h.hit=true;result.hit={kind:h.kind,damage:16,x:shot.x,y:shot.y};
            }
          }
          if (shot.travelled>=shot.limit-.01) shot.dead=true;
        }
      } else if (h.kind==='sakuraBloom') {
        for (const mark of h.marks) {
          const overlaps=h.t>mark.delay && before<mark.delay+h.pulseDuration;
          mark.visibleActive=overlaps;
          if (overlaps && !h.hit && distance(p,mark)<=h.r+18) {
            h.hit=true;result.hit={kind:h.kind,damage:18,x:mark.x,y:mark.y};
          }
        }
      }
      if (h.t>=h.duration) {h.endingFrame=true;h.phase='recovery';h.t=0;h.duration=h.recoveryDuration;}
      return result;
    }
    e.slamRecoverT=Math.max(0,h.duration-h.t);
    if (h.t>=h.duration) {
      if (h.c3aNext) return advanceBeat(e,p,options,result);
      e._sakuraFollowup=h.kind==='sakuraRush' && h.rage && !h.chain;
      e.attackCd=e._sakuraFollowup ? .35 : e.final ? .65 : .95;
      delete e.hazard;e.slamT=0;e.slamRecoverT=0;result.finished=true;
    }
    return result;
  }
  function footwork(e, p, dt, options = {}) {
    if (!e || !p || e.hp<=0 || e.shield || e.hazard || !(dt>0) || options.paused) return false;
    const d=distance(e,p);
    if (d<60 || d>540) return false;
    const speed=Number.isFinite(options.speed) ? Math.max(0,options.speed) : e.speed || walkSpeed(e.bossIndex);
    if (!speed) return false;
    e._sakuraFootAge=(e._sakuraFootAge || 0)+dt;
    // M6-07A: the old hard distance bands flipped the forward factor
    // (-.55/.28/.86) at 160/310 and the lateral sign every 1.8s even amid
    // melee, which read as left-right shaking next to the player. Anchor
    // points keep the old band centres, lerp between them, and the lateral
    // sign is latched: it may only flip on schedule while d>=170, never
    // while engaged close. Band edges (60/540) and speeds are unchanged.
    const anchors=[[140,-.55],[190,.28],[280,.28],[340,.86]];
    let forward;
    if (d<=anchors[0][0]) forward=anchors[0][1];
    else if (d>=anchors[3][0]) forward=anchors[3][1];
    else {
      forward=anchors[3][1];
      for (let i=0;i<anchors.length-1;i++) {
        const [d0,f0]=anchors[i],[d1,f1]=anchors[i+1];
        if (d>=d0 && d<=d1) { forward=f0+(f1-f0)*((d-d0)/(d1-d0)); break; }
      }
    }
    if (e._sakuraFootSign===undefined) e._sakuraFootSign=(e.bossIndex||0)%2 ? -1 : 1;
    const period=Math.floor(e._sakuraFootAge/1.8);
    if (e._sakuraFootPeriod===undefined) e._sakuraFootPeriod=period;
    else if (period!==e._sakuraFootPeriod) {
      e._sakuraFootPeriod=period;
      if (d>=170) e._sakuraFootSign*=-1;
    }
    const sign=e._sakuraFootSign;
    const fx=(p.x-e.x)/d,fy=(p.y-e.y)/d;
    const side=Math.sqrt(1-forward*forward)*sign;
    const vx=(fx*forward-fy*side)*speed*dt,vy=(fy*forward+fx*side)*speed*dt;
    const blocked=options.blocked || (()=>false),steps=Math.max(1,Math.ceil(Math.hypot(vx,vy)/8));
    const oldX=e.x,oldY=e.y;
    for(let i=0;i<steps;i++) {
      if(!blocked(e.x+vx/steps,e.y))e.x+=vx/steps;
      if(!blocked(e.x,e.y+vy/steps))e.y+=vy/steps;
    }
    if(e.x===oldX && e.y===oldY)return false;
    e.faceAng=Math.atan2(e.y-oldY,e.x-oldX);return true;
  }
  const api=Object.freeze({start,step,footwork,walkSpeed});
  root.SAKURA_BOSS_AI=api;
  if(typeof module!=='undefined' && module.exports)module.exports=api;
})();
