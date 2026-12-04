"use strict";

// Loaded only for the loopback balance lab. A uses the unmodified game spec.
window.DEV_COMBAT_REVIEW = (() => {
  const windB=Object.freeze({hold:false,tail:false});
  const windC=Object.freeze({hold:true,tail:false});
  const reboundProgression=[1,1.20,1.42,1.62];
  const profiles={
    wind_hole:{"combat-d23":Object.freeze({hold:true,cuts:8,beat:.20,cluster:true,cutLabels:true,localLabels:true}),"combat-d22":Object.freeze({hold:true,cuts:8,beat:.20,cluster:true,cutLabels:true}),"combat-d21":Object.freeze({hold:true,cuts:8,beat:.20,cluster:true}),"combat-d2":Object.freeze({hold:true,cuts:8,beat:.20}),"combat-d":Object.freeze({hold:true,cuts:8}),"combat-b":windB,"combat-c":windC,"combat-c-tail":Object.freeze({hold:true,tail:true})},
    spider_silk:{
      "combat-d23-e1":Object.freeze({area:true,redWeb:true,dpsScale:.28,layeredSilk:true,silkArt:"e1"}),
      "combat-d23-e2":Object.freeze({area:true,redWeb:true,dpsScale:.28,layeredSilk:true,silkArt:"e2"}),
      "combat-d22":Object.freeze({area:true,redWeb:true,dpsScale:.28,layeredSilk:true}),"combat-d21":Object.freeze({area:true,redWeb:true,dpsScale:.28}),
      "combat-d2":Object.freeze({area:true}),
      "combat-d":Object.freeze({fixed:true,extraLinks:[1,2,4],interval:.46,cut:.96,solo:2.8,echo:1.25,slow:.40,slowLife:1}),
      "combat-b":Object.freeze({extraLinks:[1,2,3],interval:.64,cut:1.02,close:1.75,solo:5.2,echo:0}),
      "combat-c":Object.freeze({extraLinks:[1,2,4],interval:.46,cut:.96,close:1.75,intersections:.45,solo:2.8,echo:1.25})
    },
    ice_ball:{
      "combat-d23":Object.freeze({billiards:8,pierce:true,ribbon:true,wideTrail:true,inkRibbon:true}),
      "combat-d22":Object.freeze({billiards:8,pierce:true,ribbon:true,wideTrail:true}),"combat-d21":Object.freeze({billiards:8,pierce:true,ribbon:true}),
      "combat-d2":Object.freeze({billiards:8,pierce:true}),
      "combat-d2-six":Object.freeze({billiards:6,pierce:true}),
      "combat-d":Object.freeze({billiards:8}),
      "combat-d-six":Object.freeze({billiards:6}),
      "combat-b":Object.freeze({last:3.65,finish:0,echo:0}),
      "combat-c":Object.freeze({last:1.75,finish:1.65,echo:.92})
    }
  };

  function configure(id,spec,mode) {
    const profile=profiles[id]?.[mode];
    if (spec?.level>=3 && profile) {
      spec.combatReview=profile;
      if (profile.ribbon) spec.speed*=1.2;
      if (id==="spider_silk") spec.count=[4,5,6][spec.level-3];
    }
    return spec;
  }

  function windTargets(grid,field,eligible,resistant) {
    const heavy=[];
    grid.circle(field,field.s.radius,(e,distance)=>{
      if (!eligible(e) || e.type==="mis") return;
      if (resistant(e)) heavy.push({e,distance});
      else field.affected.add(e);
    },Infinity);
    if (field.s.combatReview.hold) heavy.sort((a,b)=>a.distance-b.distance);
    for (let i=0;i<Math.min(field.s.pullCap,heavy.length);i++) field.affected.add(heavy[i].e);
  }

  function windSiteScore(grid,point,radius,winds,eligible,resistant) {
    let score=0;
    grid.circle(point,radius,(enemy,distance)=>{
      if (eligible(enemy) && enemy.type!=="mis" && winds.every(f=>distance<(f.x-enemy.x)**2+(f.y-enemy.y)**2))
        score+=(resistant(enemy) ? .4 : 1)*(1-distance/radius**2);
    });
    return score;
  }

  function smallSite(env,grid,winds,s,safeCenter) {
    let best,score=0;
    const tried=[];
    grid.circle(env.player,s.range,e=>{
      if (!targetable(e) || !safeCenter(e,env) || winds.some(f=>Math.hypot(e.x-f.x,e.y-f.y)<100) ||
          tried.some(p=>Math.hypot(p.x-e.x,p.y-e.y)<s.radius*.5)) return;
      tried.push(e);
      let density=0;
      grid.circle(e,s.radius,(target,d)=>{
        if (!targetable(target)) return;
        const fresh=winds.every(f=>(target.x-f.x)**2+(target.y-f.y)**2>f.s.radius**2);
        density+=(fresh ? 1 : .12)*(1-d/(s.radius*s.radius));
      },Infinity);
      if (density>score) {score=density;best={x:e.x,y:e.y};}
    },Infinity);
    return best;
  }
  function windBurst(grid,field,hit,running) {
    const {s,cast}=field;
    const targets=[];
    grid.circle(field,s.radius,(e,distance)=>targets.push({e,distance}),Infinity);
    targets.sort((a,b)=>a.distance-b.distance);
    let count=0;
    const tail=s.combatReview.tail ? field.role==="main" ? 6 : 3 : 0;
    for (const {e} of targets) {
      if (count>=s.hitCap+tail || !running()) break;
      if (e.type==="boss") {
        if (cast.bossHits.has(e)) continue;
        cast.bossHits.add(e);
      }
      hit(e,count++<s.hitCap ? 1 : .45);
    }
  }

  const targetable=e=>e.hp>0 && e.type!=="mis" && !e.dying && !e.shield && !e.vanish &&
    !e.done && !e.invulnerable && !e.untargetable && !(e.revealT>0);

  function cutWind(grid,field,env,hit) {
    const {s,cast}=field, cuts=s.combatReview.cuts;
    const age=(field.castOffset || 0)+s.life-field.left;
    field.cutCount ??= 0;
    cast.cuts ??= new WeakMap();
    // Release one C-sized group of slices per beat, so a packed first frame
    // cannot spend the entire lifetime budget before an orbit has formed.
    const beat=s.combatReview.beat;
    const available=beat ? Infinity : s.hitCap*Math.min(cuts,1+Math.floor((age+1e-7)*cuts/s.life));
    grid.circle(field,s.radius,e=>{
      if (!env.running() || field.cutCount>=available || e.type==="mis" || beat && !targetable(e)) return;
      if (s.combatReview.cluster && cast.fields) {
        const distance=(e.x-field.x)**2+(e.y-field.y)**2;
        if (cast.fields.some(f=>f!==field && f.left>0 &&
          (e.x-f.x)**2+(e.y-f.y)**2<Math.min(distance,f.s.radius**2))) return;
      }
      const record=cast.cuts.get(e);
      if (record && (record.count>=cuts || age+1e-7<record.next)) return;
      const hp=e.hp;
      const amount=beat && record ? record.amount : s.damage/cuts*(e.type==="boss" ? s.boss : 1);
      hit(e,amount);
      if (e.hp>=hp) return;
      field.cutCount++;
      cast.cuts.set(e,{count:(record?.count || 0)+1,amount,next:age+(beat || s.life/cuts)});
      if (age+(beat ? 1e-7 : 0) >= (cast.nextSound ?? 0)) {
        if (beat) env.cue?.("wind_hole","slice");
        else env.cue?.("spider_silk","cut");
        cast.nextSound=age+(beat || .16);
      }
    },Infinity);
  }

  // Reserve the nearest free screen-space cell for the lifetime of this hit.
  // The number stays at its impact site while the enemy continues to orbit.
  function cutMark(enemy,amount,occupied) {
    const tilt=window.VIEWPORT?.tiltScale?.() || 1;
    const col=Math.round(enemy.x/44),row=Math.round((enemy.y*tilt-31)/21);
    function cell(dx,dy) {
      const i=col+dx,j=row+dy,slot=i+","+j;
      if (!occupied.has(slot)) return {x:i*44,y:j*21/tilt,slot,value:String(Number(amount.toFixed(2)))};
    }
    let mark=cell(0,0);
    for (let r=1;!mark;r++) {
      for (let i=-r;i<=r && !mark;i++) mark=cell(i,-r) || cell(i,r);
      for (let j=1-r;j<r && !mark;j++) mark=cell(-r,j) || cell(r,j);
    }
    return mark;
  }

  function orbit(field,e,dt,player,blocked,heavy) {
    field.orbits ??= new WeakMap();
    let orbit=field.orbits.get(e);
    if (!orbit) {
      const phase=((field.sequence=(field.sequence || 0)+1)*.61803398875)%1;
      orbit={radius:field.s.radius*(heavy ? .16 : .46+.35*phase),phase};
      field.orbits.set(e,orbit);
    }
    const dx=e.x-field.x,dy=e.y-field.y,r=Math.hypot(dx,dy);
    const angle=r ? Math.atan2(dy,dx) : orbit.phase*2*Math.PI;
    const radial=Math.max(-1,Math.min(1,(orbit.radius-r)/30))*(heavy ? .30 : .72);
    const tangent=(heavy ? .26 : .72+.22*orbit.phase)*Math.min(1,r/16);
    const travel=field.s.power*dt;
    const steps=Math.max(1,Math.ceil(travel/6));
    const sx=(radial*Math.cos(angle)-tangent*Math.sin(angle))*travel/steps;
    const sy=(radial*Math.sin(angle)+tangent*Math.cos(angle))*travel/steps;
    let moved=false;
    for (let i=0;i<steps;i++) {
      const x=e.x+sx,y=e.y+sy;
      if ((x-player.x)**2+(y-player.y)**2<Math.min(78**2,(e.x-player.x)**2+(e.y-player.y)**2) || blocked(x,y,16)) break;
      e.x=x; e.y=y; moved=true;
    }
    return moved;
  }

  // Grow an empty rectangle around the courier in each axis order. The second
  // axis checks the whole first-axis span, including solids inside the footprint.
  function webArea(env,s) {
    const {player,solids=[],bounds}=env;
    if (env.blocked(player.x,player.y,3)) return null;
    const reach=[142,182,235][s.level-3], margin=3;
    let best;
    for (const order of [["x","y"],["y","x"]]) {
      const box={x0:player.x,x1:player.x,y0:player.y,y1:player.y};
      for (const axis of order) {
        const side=axis==="x" ? "y" : "x", upper=axis.toUpperCase();
        let lo=Math.max(player[axis]-reach,(bounds?.["min"+upper] ?? -Infinity)+margin);
        let hi=Math.min(player[axis]+reach,(bounds?.["max"+upper] ?? Infinity)-margin);
        for (const wall of solids) {
          if (wall[side+"1"]+margin<=box[side+"0"] || wall[side+"0"]-margin>=box[side+"1"]) continue;
          if (wall[axis+"1"]<=player[axis]) lo=Math.max(lo,wall[axis+"1"]+margin);
          else if (wall[axis+"0"]>=player[axis]) hi=Math.min(hi,wall[axis+"0"]-margin);
          else if (wall[side+"0"]<=box[side+"1"] && wall[side+"1"]>=box[side+"0"]) { hi=lo; break; }
        }
        box[axis+"0"]=lo; box[axis+"1"]=hi;
      }
      const w=box.x1-box.x0,h=box.y1-box.y0;
      if (w<8 || h<8 || best && best.w*best.h>=w*h) continue;
      best={...box,w,h};
    }
    if (!best) return null;
    const {x0,y0,x1,y1,w,h}=best,c=Math.min(w,h)*.23;
    const nodes=[[x0+c,y0],[x1-c,y0],[x1,y0+c],[x1,y1-c],[x1-c,y1],[x0+c,y1],[x0,y1-c],[x0,y0+c]]
      .map(([x,y])=>({x,y}));
    const area={...best,c,nodes,x:(x1+x0)/2,y:(y1+y0)/2};
    if (s.combatReview?.redWeb) spinRedWeb(area,solids,env.blocked,s.combatReview.layeredSilk);
    return area;
  }
  function spinRedWeb(area,solids,blocked,layered) {
    const {x0,y0,x1,y1,w,h,x,y}=area;
    const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
    const angles=[-.13,.48,1.14,1.86,2.38,3.08,3.83,4.43,5.06,5.69];
    // Use only the legal side of actual collision faces. Interior face points
    // also allow a long wall whose corners are both outside the cast footprint.
    const candidates=[];
    for (const wall of solids) {
      if (wall.x1<x0-6 || wall.x0>x1+6 || wall.y1<y0-6 || wall.y0>y1+6) continue;
      for (const [axis,side,center] of [["x","y",y],["y","x",x]]) {
        for (const sign of [-1,1]) for (const along of [wall[side+"0"],clamp(center,wall[side+"0"],wall[side+"1"]),wall[side+"1"]]) {
          const p={[axis]:wall[axis+(sign<0 ? "0":"1")]+sign*3,[side]:along};
          if (p.x<x0 || p.x>x1 || p.y<y0 || p.y>y1 || blocked(p.x,p.y,2)) continue;
          const dx=(p.x-x)/(w/2),dy=(p.y-y)/(h/2);
          if (Math.hypot(dx,dy)>.65) candidates.push({...p,angle:Math.atan2(dy,dx),attached:true});
        }
      }
    }
    area.nodes=angles.map((a,i)=>{
      let anchor,closest=.245;
      for (const p of candidates) {
        const d=Math.abs(Math.atan2(Math.sin(p.angle-a),Math.cos(p.angle-a)));
        if (d<closest) {closest=d;anchor=p;}
      }
      if (anchor) return anchor;
      const dx=Math.cos(a),dy=Math.sin(a);
      const radius=(.94+.055*Math.sin(i*2.17))/Math.max(Math.abs(dx),Math.abs(dy));
      return {x:x+dx*w/2*radius,y:y+dy*h/2*radius};
    });
    const hub={x:x-w*.06,y:y+h*.04},nodes=area.nodes;
    area.strands=[];
    const strand=(a,b,width)=>area.strands.push({a,b,width});
    for (const [i,p] of nodes.entries()) strand(hub,p,layered ? (i%3 ? 35 : 48) : 30);
    // Short forked ribs and a tighter, scalloped hub leave the legal perimeter intact.
    if (layered) for (let i=0;i<nodes.length;i+=2) {
      const a=nodes[i],b=nodes[(i+1)%nodes.length];
      const fork={x:hub.x+(a.x-hub.x)*.40,y:hub.y+(a.y-hub.y)*.40};
      strand(fork,{x:(a.x+b.x)/2,y:(a.y+b.y)/2},24);
    }
    for (const scale of (layered ? [.14,.30,.50,.72,.88,1] : [.24,.46,.69,.88,1])) {
      const ring=nodes.map((p,i)=>{
        const t=scale===1 ? 1 : scale*(1+.075*Math.sin(i*2.3+scale*6));
        return {x:hub.x+(p.x-hub.x)*t,y:hub.y+(p.y-hub.y)*t};
      });
      for (let i=0;i<ring.length;i++) {
        const a=ring[i],b=ring[(i+1)%ring.length];
        const sag=scale===1 ? 0 : layered ? .12+.04*Math.sin(i) : .065;
        const mid={x:(a.x+b.x)*.5*(1-sag)+hub.x*sag,y:(a.y+b.y)*.5*(1-sag)+hub.y*sag};
        const width=layered ? 21+5*scale : 19;
        if (scale===1) strand(a,b,layered ? 44 : 34);
        else {strand(a,mid,width);strand(mid,b,width);}
      }
    }
  }

  function insideWeb(area,e) {
    if (area.strands) {
      if (e.x<area.x0 || e.x>area.x1 || e.y<area.y0 || e.y>area.y1) return false;
      let inside=false;
      for (let i=0,j=area.nodes.length-1;i<area.nodes.length;j=i++) {
        const a=area.nodes[i],b=area.nodes[j];
        if ((a.y>e.y)!==(b.y>e.y) && e.x<(b.x-a.x)*(e.y-a.y)/(b.y-a.y)+a.x) inside=!inside;
      }
      return inside;
    }
    const dx=Math.min(e.x-area.x0,area.x1-e.x),dy=Math.min(e.y-area.y0,area.y1-e.y);
    return dx>=0 && dy>=0 && dx+dy>=area.c;
  }

  function silkLinks(nodes,connects,extras) {
    const links=[], crossLinks=[];
    for (let i=1;i<nodes.length;i++) {
      const b=nodes[i];
      let near,far;
      for (let n=0;n<i;n++) {
        const a=nodes[n];
        if (!connects(a,b)) continue;
        const distance=(a.x-b.x)**2+(a.y-b.y)**2;
        if (!near || distance<near.distance) near={a,b,distance};
        if (!far || distance>=far.distance) far={a,b,distance};
      }
      if (near) links.push(near);
      if (far && far.a!==near.a) crossLinks.push(far);
    }
    crossLinks.sort((a,b)=>b.distance-a.distance);
    return links.concat(crossLinks.slice(0,extras));
  }

  function launchBalls(s,env,grid,first) {
    const {player}=env;
    if (env.blocked(player.x,player.y,s.radius)) return [];
    const second=grid.nearest(player,s.range,e=>e!==first);
    const cast=new WeakMap(), balls=[];
    for (let i=0;i<s.count;i++) {
      const target=i===0 ? first : i===1 ? second : null;
      const aim=target ? Math.atan2(target.y-player.y,target.x-player.x) : (env.random || Math.random)()*2*Math.PI;
      let angle=aim;
      for (let n=0;n<12;n++) {
        angle=aim+n*2.399963;
        if (!env.blocked(player.x+Math.cos(angle)*8,player.y+Math.sin(angle)*8,s.radius)) break;
      }
      balls.push({id:"ice_ball",event:"ball",x:player.x,y:player.y,s,cast,life:s.life,angle,
        vx:Math.cos(angle)*s.speed,vy:Math.sin(angle)*s.speed,spin:angle,remaining:s.combatReview.billiards,
        ...(s.combatReview.wideTrail && {trailSolids:env.solids,trailBounds:env.bounds}),
        touching:new Set(),scale:i ? .55 : 1,awakened:s.awakened,visualWidth:s.awakened ? 58 : 44});
    }
    return balls;
  }

  // Sweep a circle against the four offset faces and four rounded corners of each native solid.
  function firstContact(p,dx,dy,env,grid,circleTime) {
    const r=p.s.radius;
    let t=Infinity,nx=0,ny=0,enemy=null;
    function offer(time,x,y,e=null) {
      if (time< -1e-8 || time>1 || !Number.isFinite(time) || time>t+1e-7 || dx*x+dy*y>=-1e-9) return;
      if (time<t-1e-7) { t=Math.max(0,time); nx=x; ny=y; enemy=e; }
      else if (!e) { nx=enemy ? x : nx+x; ny=enemy ? y : ny+y; enemy=null; }
    }
    const xEnd=p.x+dx,yEnd=p.y+dy;
    const left=Math.min(p.x,xEnd),right=Math.max(p.x,xEnd),top=Math.min(p.y,yEnd),bottom=Math.max(p.y,yEnd);
    const bounds=env.bounds;
    if (bounds) {
      offer((bounds.minX+r-p.x)/dx,1,0); offer((bounds.maxX-r-p.x)/dx,-1,0);
      offer((bounds.minY+r-p.y)/dy,0,1); offer((bounds.maxY-r-p.y)/dy,0,-1);
    }
    for (const {x0,y0,x1,y1} of env.solids || []) {
      if (right<x0-r || left>x1+r || bottom<y0-r || top>y1+r) continue;
      for (const sign of [-1,1]) {
        const tx=((sign<0 ? x0 : x1)+sign*r-p.x)/dx, y=p.y+dy*tx;
        if (y>=y0 && y<=y1) offer(tx,sign,0);
        const ty=((sign<0 ? y0 : y1)+sign*r-p.y)/dy, x=p.x+dx*ty;
        if (x>=x0 && x<=x1) offer(ty,0,sign);
        for (const side of [-1,1]) {
          const cx=sign<0 ? x0 : x1,cy=side<0 ? y0 : y1;
          const time=circleTime(p.x,p.y,xEnd,yEnd,{x:cx,y:cy},r);
          if (!Number.isFinite(time)) continue;
          const a=p.x+dx*time-cx,b=p.y+dy*time-cy;
          if (sign*a>=0 && side*b>=0) offer(time,a/r,b/r);
        }
      }
    }
    if (p.s.combatReview.pierce) return {t,nx,ny,enemy:null};
    // Use the grid's membership query at the largest supported enemy radius.
    grid.visit(left-r-80,top-r-80,right+r+80,bottom+r+80,e=>{
      if (p.touching.has(e)) return;
      const radius=r+enemyRadius(e);
      const time=circleTime(p.x,p.y,xEnd,yEnd,e,radius);
      if (!Number.isFinite(time)) return;
      const x=p.x+dx*time-e.x,y=p.y+dy*time-e.y,length=Math.hypot(x,y);
      if (length<1e-6) offer(time,-p.vx/p.s.speed,-p.vy/p.s.speed,e);
      else offer(time,x/length,y/length,e);
    },Infinity);
    return {t,nx,ny,enemy};
  }

  const enemyRadius=e=>Math.min(80,e.r || (e.type==="boss" ? 33 : 17));
  function crossesSolid(x,y,target,solid) {
    let enter=0,exit=1;
    for (const [start,end,min,max] of [[x,target.x,solid.x0,solid.x1],[y,target.y,solid.y0,solid.y1]]) {
      const delta=end-start;
      if (!delta) {
        if (start<=min || start>=max) return false;
        continue;
      }
      const a=(min-start)/delta,b=(max-start)/delta;
      enter=Math.max(enter,Math.min(a,b));
      exit=Math.min(exit,Math.max(a,b));
      if (enter>=exit) return false;
    }
    return true;
  }
  function pierceSegment(p,dx,dy,grid,circleTime,env,hit,flash,trail,startAge,seconds) {
    if (dx===0 && dy===0) return;
    const endX=p.x+dx,endY=p.y+dy;
    trail(p,endX,endY);
    const margin=p.s.radius+80,contacts=[];
    grid.visit(Math.min(p.x,endX)-margin,Math.min(p.y,endY)-margin,
      Math.max(p.x,endX)+margin,Math.max(p.y,endY)+margin,e=>{
        if (p.touching.has(e) || !targetable(e)) return;
        const t=circleTime(p.x,p.y,endX,endY,e,p.s.radius+enemyRadius(e));
        if (Number.isFinite(t)) contacts.push({e,t});
      },Infinity);
    contacts.sort((a,b)=>a.t-b.t);
    const cast=p.cast,unit=p.s.damage*p.s.impact;
    for (const {e,t} of contacts) {
      if (!env.running()) break;
      // The hit radii can overlap across a thin wall even when the ball sweep stops at it.
      if (p.s.combatReview.wideTrail && env.solids?.some(s=>crossesSolid(p.x+dx*t,p.y+dy*t,e,s))) continue;
      p.touching.add(e);
      const age=startAge+t*seconds,prior=cast.get(e);
      if (prior && age<prior.next) continue;
      const boss=e.type==="boss",base=unit*(boss ? p.s.boss : 1.65);
      const budget=Math.min(unit*320-(cast.spent || 0),base*(boss ? 3 : 6)-(prior?.spent || 0));
      if (budget<=1e-7) continue;
      const amount=hit(e,base*p.scale,{x:e.x-p.vx,y:e.y-p.vy},budget);
      if (!(amount>0)) continue;
      cast.set(e,{spent:(prior?.spent || 0)+amount,next:age+.16});
      cast.spent=(cast.spent || 0)+amount;
      flash(false,p.x+dx*t,p.y+dy*t);
      env.cue?.(p.id,"impact");
    }
  }
  function rollBall(p,dt,env,grid,circleTime,hit,flash,trail) {
    let left=dt;
    for (let n=0;n<8 && left>1e-8 && p.remaining && env.running();n++) {
      for (const e of p.touching) if (Math.hypot(p.x-e.x,p.y-e.y)>p.s.radius+enemyRadius(e)+.01) p.touching.delete(e);
      const dx=p.vx*left,dy=p.vy*left;
      const {t,nx,ny,enemy}=firstContact(p,dx,dy,env,grid,circleTime);
      const travel=Math.min(t,1);
      if (p.s.combatReview.pierce) pierceSegment(p,dx*travel,dy*travel,grid,circleTime,env,hit,flash,trail,
        p.s.life-p.life-left,left*travel);
      p.x+=dx*travel; p.y+=dy*travel;
      p.spin+=Math.sign(Math.abs(p.vx)>1 ? p.vx : p.vy)*left*travel*10;
      if (!Number.isFinite(t)) break;
      p.remaining--;
      let feedback=!enemy;
      if (enemy) {
        p.touching.add(enemy);
        const age=p.s.life-p.life,record=p.cast.get(enemy);
        const boss=enemy.type==="boss";
        const limit=boss ? 3 : 5, base=p.s.damage*p.s.impact*(boss ? p.s.boss : 1);
        const spent=record?.spent || 0,budget=base*limit-spent;
        if (budget>1e-7 && (!record || age>=record.next && record.count<limit)) {
          const dealt=hit(enemy,base*p.scale,{x:enemy.x-p.vx,y:enemy.y-p.vy},budget);
          feedback=dealt>0;
          if (feedback) p.cast.set(enemy,{count:(record?.count || 0)+1,next:age+.16,spent:spent+dealt});
        }
      }
      const projection=2*(p.vx*nx+p.vy*ny)/(nx*nx+ny*ny);
      p.vx-=projection*nx; p.vy-=projection*ny;
      p.angle=Math.atan2(p.vy,p.vx);
      if (feedback) { flash(!enemy); env.cue?.(p.id,"impact"); }
      left*=1-travel;
    }
    if (!p.remaining) p.life=0;
  }

  function iceRebound(ball,terminal) {
    const {s,hits}=ball;
    if (!terminal) return reboundProgression[Math.min(hits.size-1,reboundProgression.length-1)];
    return s.awakened ? s.combatReview.last : 1+(s.combatReview.last-1)*.56;
  }

  function iceBlast(grid,ball,hit,running) {
    const {s,cast}=ball, radius=s.awakened ? 108 : 74;
    const targets=[];
    const strength=s.damage*s.combatReview.finish*ball.scale*(s.awakened ? 1 : .63);
    grid.circle(ball,radius,(e,distance)=>{
      if (e.type!=="boss" && !cast.finishes.has(e)) targets.push({e,distance});
    });
    targets.sort((a,b)=>Number(a.e.hp>strength)-Number(b.e.hp>strength)||a.distance-b.distance);
    let attempts=0,hits=0;
    for (const {e} of targets) {
      if (!running() || attempts===(s.awakened?4:2)) break;
      attempts++;
      if (hit(e,strength)) { cast.finishes.add(e); hits++; }
    }
    return {radius,hits};
  }

  return {configure,smallSite,targetable,webArea,insideWeb,launchBalls,rollBall,cutWind,cutMark,orbit,windTargets,windSiteScore,windBurst,silkLinks,iceRebound,iceBlast};
})();
