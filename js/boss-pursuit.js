"use strict";

((root) => {
  const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  const replanInterval = .42;
  const targetShift = 110;
  const cornerSlack = 1;
  const cornerBudget = 144;

  function insideBounds(p,r,b) {
    return !b || (p.x >= (b.minX??-Infinity)+r && p.x <= (b.maxX??Infinity)-r &&
      p.y >= (b.minY??-Infinity)+r && p.y <= (b.maxY??Infinity)-r);
  }

  function rectDistanceSquared(p,s) {
    return Math.max(s.x0-p.x,p.x-s.x1,0)**2 + Math.max(s.y0-p.y,p.y-s.y1,0)**2;
  }

  function crossesRect(a,dx,dy,s) {
    let enter = 0, exit = 1;
    for (const [origin,delta,lo,hi] of [[a.x,dx,s.x0,s.x1],[a.y,dy,s.y0,s.y1]]) {
      if (!delta) {
        if (origin < lo || origin > hi) return false;
      } else {
        const t0 = (lo-origin)/delta, t1 = (hi-origin)/delta;
        enter = Math.max(enter,Math.min(t0,t1));
        exit = Math.min(exit,Math.max(t0,t1));
        if (enter > exit) return false;
      }
    }
    return true;
  }

  // Sweep the same round body used by the terrain collision, including diagonals.
  function clear(a,b,r,solids,bounds) {
    if (!insideBounds(a,r,bounds) || !insideBounds(b,r,bounds)) return false;
    const left = Math.min(a.x,b.x), right = Math.max(a.x,b.x);
    const top = Math.min(a.y,b.y), bottom = Math.max(a.y,b.y);
    const dx = b.x-a.x, dy = b.y-a.y, length2 = dx*dx+dy*dy, radius2 = r*r;
    for (const s of solids) {
      if (s.x0-right >= r || left-s.x1 >= r || s.y0-bottom >= r || top-s.y1 >= r) continue;
      if (rectDistanceSquared(a,s) < radius2 || rectDistanceSquared(b,s) < radius2 ||
          crossesRect(a,dx,dy,s)) return false;
      if (!length2) continue;
      for (const x of [s.x0,s.x1]) {
        for (const y of [s.y0,s.y1]) {
          const t = Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/length2));
          if ((x-a.x-t*dx)**2+(y-a.y-t*dy)**2 < radius2) return false;
        }
      }
    }
    return true;
  }

  function corners(from,target,r,solids,legal) {
    const nearby = [];
    const dx = target.x-from.x, dy = target.y-from.y, length2 = dx*dx+dy*dy;
    for (const s of solids) {
      const x = (s.x0+s.x1)/2, y = (s.y0+s.y1)/2;
      const t = length2 ? Math.max(0,Math.min(1,((x-from.x)*dx+(y-from.y)*dy)/length2)) : 0;
      const along = {x:from.x+t*dx,y:from.y+t*dy};
      const gap = rectDistanceSquared(along,s);
      // The budget covers the pursuit corridor plus room for side streets.
      if (gap <= 480**2) nearby.push({s,gap});
    }
    nearby.sort((a,b) => a.gap-b.gap);
    const points = [];
    const margin = r+cornerSlack;
    for (const {s} of nearby.slice(0,cornerBudget/4)) {
      for (const x of [s.x0-margin,s.x1+margin]) {
        for (const y of [s.y0-margin,s.y1+margin]) {
          const p = {x,y};
          if (legal(p,p)) points.push(p);
        }
      }
    }
    return points;
  }

  function plan(from,target,opts,legal,canStrike) {
    const {radius,engage,solids} = opts;
    const nodes = [from];
    const minAngle = Math.atan2(from.y-target.y,from.x-target.x);
    for (let i=0; i<16; i++) {
      const angle = minAngle+i*Math.PI/8;
      const p = {x:target.x+Math.cos(angle)*engage,y:target.y+Math.sin(angle)*engage,goal:true};
      if (legal(p,p) && canStrike(p)) nodes.push(p);
    }
    if (nodes.length === 1) return [];
    nodes.push(...corners(from,target,radius,solids,legal));
    const scores = nodes.map((p,i) => i ? Infinity : 0);
    const estimate = nodes.map(p => Math.max(0,distance(p,target)-engage));
    const visited = new Set(), parents = [];
    for (;;) {
      let next = -1, best = Infinity;
      for (let i=0; i<nodes.length; i++) {
        const score = scores[i]+estimate[i];
        if (score < best && !visited.has(i)) { next = i; best = score; }
      }
      if (next < 0) return [];
      if (nodes[next].goal) {
        const route = [];
        while (next !== 0) { route.push(nodes[next]); next = parents[next]; }
        return route.reverse();
      }
      visited.add(next);
      for (let i=1; i<nodes.length; i++) {
        if (visited.has(i)) continue;
        const score = scores[next]+distance(nodes[next],nodes[i]);
        if (score < scores[i] && legal(nodes[next],nodes[i])) {
          scores[i] = score;
          parents[i] = next;
        }
      }
    }
  }

  function create() {
    let route = [], retryAt = 0, previousTarget = null;
    return {
      next(from,player,now,opts) {
        const {radius,footOffset,engage,holdRange = engage,solids,bounds,strikeBlocked} = opts;
        const target = {x:player.x,y:player.y-footOffset};
        const gap = distance(from,target);
        const directStop = gap > engage ? {x:target.x+(from.x-target.x)*engage/gap,
          y:target.y+(from.y-target.y)*engage/gap} : from;
        const legal = (a,b) => clear(a,b,radius,solids,bounds);
        const canStrike = p => !strikeBlocked?.(player.x,player.y,6,p.x,p.y+footOffset);
        if (legal(from,directStop) && canStrike(directStop) && (gap >= holdRange || canStrike(from))) {
          route = [];
          previousTarget = null;
          return {point:undefined,planned:false};
        }

        while (route.length && distance(from,route[0]) < .05) route.shift();
        if (route.length && !legal(from,route[0])) route = [];
        const moved = previousTarget && distance(previousTarget,target) >= targetShift;
        let planned = false;
        if (now >= retryAt && (!route.length || moved)) {
          retryAt = now+replanInterval;
          previousTarget = target;
          planned = true;
          // Keep a legal first corner as the player moves, unless it leads nowhere.
          const corner = route[0] && !route[0].goal ? route[0] : null;
          const continuation = corner && plan(corner,target,opts,legal,canStrike);
          route = continuation?.length ? [corner,...continuation] : plan(from,target,opts,legal,canStrike);
        }
        return {point:route[0] ?? null,planned};
      }
    };
  }

  const api = {create,clear};
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.BOSS_PURSUIT = api;
})(globalThis);
