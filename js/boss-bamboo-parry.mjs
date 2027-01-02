// 竹筍彈刀 | isolated Boss Lab experiment. No imports, globals, timers or writes
// to game objects. One controller per unsealed W4. An absent controller means
// NO override. The host must dispatch A to BAMBOO_COMBAT, not the
// bossMechanics=1 draft rotation. Never register this as a random bossMove.
export const id = 'bambooParry';
export const STONE_MAX_HP = 14.4; // 12 non-crit hits of baseline Lv1 katana (1.2 dmg)
export const ZONE_RADIUS = 230;
export const SEAL_INTRO_DUR = 2.4;
export const UNSEAL_OUTRO_DUR = 2.2;
export const V6_GUARD_WINDOW = .145; // 145ms active counter-input window (120-150ms spec)
export const V6_GUARD_CONE = 35 * Math.PI / 180; // +-35 deg active directional cone
export const V6_IMPACT_HOLD = .30; // ~0.30s in-place impact brace & tremble before explosive knockback
const V6_FLICK_ANGLE = 38 * Math.PI / 180; // sharp directional redirect threshold from sidestep/retreat
const V6_LAUNCH_DUR = .24;
const V6_WALL_SLAM_DUR = .48;
const CRUMBLE_DUR = 1.15;
const guardWindow=.18, guardCone=Math.PI/4, impactTime=.135;

function hash01(a, b, c) {
  const h = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453123;
  return h - Math.floor(h);
}

// Fixed circular radar search zone: stone is strictly inside (margin >= 28u)
// and intentionally offset from the circle center (>= 30u).
function buildSearchZone(stone, start, bounds, idx) {
  const r = ZONE_RADIUS;
  const baseAng = hash01(stone.x + idx * 97, stone.y - idx * 53, start.x * .37 + start.y * .71) * Math.PI * 2;
  const rawOff = r * (.28 + .40 * hash01(stone.y + idx * 31, stone.x + idx * 71, start.y * .53 - start.x * .29));
  const minX = bounds ? bounds.minX + 40 : -Infinity, maxX = bounds ? bounds.maxX - 40 : Infinity;
  const minY = bounds ? bounds.minY + 40 : -Infinity, maxY = bounds ? bounds.maxY - 40 : Infinity;
  const clampB = (v, lo, hi) => lo < hi ? Math.max(lo, Math.min(hi, v)) : v;
  let best = null;
  for (const delta of [0, Math.PI, Math.PI / 2, -Math.PI / 2, Math.PI / 4, -Math.PI / 4]) {
    const a = baseAng + delta;
    const cx = clampB(stone.x + Math.cos(a) * rawOff, minX, maxX);
    const cy = clampB(stone.y + Math.sin(a) * rawOff, minY, maxY);
    const d = Math.hypot(cx - stone.x, cy - stone.y);
    if (d >= 30 && d <= r - 28) { best = { cx: Math.round(cx), cy: Math.round(cy), r }; break; }
  }
  if (!best) {
    const cx = stone.x + Math.cos(baseAng) * Math.min(rawOff, r - 32);
    const cy = stone.y + Math.sin(baseAng) * Math.min(rawOff, r - 32);
    best = { cx: Math.round(cx), cy: Math.round(cy), r };
  }
  return best;
}

// Each candidate has a walkable, swept path from the unsealing point.
// Spread the three across different exits, including bends in narrow lanes.
function placeSeals(start,boss,walk,grid=64) {
  const open=[point(start)], seen=new Set(['0,0']), candidates=[];
  const dirs=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
  for(let i=0;i<open.length && i<360;i++){
    const p=open[i];
    for(const [u,v] of dirs){
      const dx=Math.round(p.x-start.x)+grid*u,dy=Math.round(p.y-start.y)+grid*v;
      const q={x:start.x+dx,y:start.y+dy}, key=dx+','+dy;
      if(seen.has(key) || dist(start,q)>544 || !walk(p,q,playerRadius)) continue;
      seen.add(key);
      open.push(q);
      if(dist(start,q)>=192 && dist(boss,q)>100 && walk(q,q,26)) candidates.push(q);
    }
  }
  if(candidates.length<3 && grid===64) return placeSeals(start,boss,walk,24);
  const stones=[];
  while(stones.length<3 && candidates.length) {
    const score=q=>Math.min(470,...stones.map(s=>dist(q,s)))-Math.abs(dist(start,q)-400);
    const best=candidates.reduce((a,b)=>score(b)>score(a)?b:a);
    stones.push({...best,hp:2,flash:0});
    candidates.splice(candidates.indexOf(best),1);
  }
  return stones;
}

// V5 robust multi-pass placement across diverse unseal points & narrow bamboo corridors.
// Every stone is proven reachable via swept walk(p, q, playerRadius) from start,
// carries real HP (STONE_MAX_HP) and an independent fixed circular radar search zone.
function placeSealsV5(start, boss, walk, bounds) {
  const dirs = [[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
  const passes = [
    { grid: 64, maxDist: 580, minDist: 192, bossGap: 100, pad: 26, maxNodes: 480 },
    { grid: 32, maxDist: 780, minDist: 160, bossGap: 88,  pad: 24, maxNodes: 1500 },
    { grid: 20, maxDist: 980, minDist: 112, bossGap: 64,  pad: playerRadius, maxNodes: 2600 }
  ];
  let bestOpen = [], candidates = [];
  for (const cfg of passes) {
    const open = [point(start)], seen = new Set(['0,0']), found = [];
    for (let i = 0; i < open.length && open.length < cfg.maxNodes; i++) {
      const p = open[i];
      for (const [u, v] of dirs) {
        const dx = Math.round(p.x - start.x) + cfg.grid * u;
        const dy = Math.round(p.y - start.y) + cfg.grid * v;
        const q = { x: start.x + dx, y: start.y + dy }, key = dx + ',' + dy;
        if (seen.has(key) || dist(start, q) > cfg.maxDist || !walk(p, q, playerRadius)) continue;
        seen.add(key);
        open.push(q);
        if (dist(start, q) >= cfg.minDist && dist(boss, q) > cfg.bossGap && walk(q, q, cfg.pad)) {
          found.push(q);
        }
      }
    }
    if (open.length > bestOpen.length) bestOpen = open;
    if (found.length >= 3) { candidates = found; break; }
    if (found.length > candidates.length) candidates = found;
  }
  if (candidates.length < 3) {
    const fallback = bestOpen.filter(q => dist(start, q) >= 64 &&
      !candidates.some(c => dist(c, q) < 40));
    candidates = [...candidates, ...fallback];
  }
  const stones = [];
  while (stones.length < 3 && candidates.length) {
    const score = q => {
      const minGap = stones.length ? Math.min(500, ...stones.map(s => dist(q, s))) : 420;
      let angBonus = 0;
      if (stones.length) {
        const qa = Math.atan2(q.y - start.y, q.x - start.x);
        const minAng = Math.min(...stones.map(s => angDiff(qa, Math.atan2(s.y - start.y, s.x - start.x))));
        angBonus = minAng * 70;
      }
      return minGap + angBonus - Math.abs(dist(start, q) - 400) * .75;
    };
    const best = candidates.reduce((a, b) => score(b) > score(a) ? b : a);
    const idx = stones.length;
    stones.push({
      id: idx + 1,
      ...best,
      hp: STONE_MAX_HP,
      maxHp: STONE_MAX_HP,
      hits: 0,
      stage: 0,
      flash: 0,
      shake: 0,
      shakeAmp: 1,
      lastHitDir: 0,
      zone: buildSearchZone(best, start, bounds, idx)
    });
    candidates.splice(candidates.indexOf(best), 1);
  }
  return stones;
}

// V6 full-map dispersed walkable placement: explores the entire reachable bamboo-maze
// trail graph (no 580u / 400u player-proximity bias) and spreads the three stones across
// distinct map regions with wide pairwise spacing while guaranteeing swept reachability.
function placeSealsV6(start, boss, walk, bounds) {
  const dirs = [[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
  const spanX = bounds ? Math.max(0, bounds.maxX - bounds.minX) : 1200;
  const spanY = bounds ? Math.max(0, bounds.maxY - bounds.minY) : 1200;
  const largeMap = spanX >= 1800 || spanY >= 1400;
  const passes = largeMap ? [
    { grid: 96, pad: 26, bossGap: 130, maxNodes: 2600 },
    { grid: 48, pad: 24, bossGap: 100, maxNodes: 3600 },
    { grid: 24, pad: playerRadius, bossGap: 64, maxNodes: 3200 }
  ] : [
    { grid: 64, pad: 26, bossGap: 100, maxNodes: 600 },
    { grid: 32, pad: 24, bossGap: 88,  maxNodes: 1600 },
    { grid: 20, pad: playerRadius, bossGap: 64, maxNodes: 2600 }
  ];

  let bestOpen = [], candidates = [];
  for (const cfg of passes) {
    const open = [{ x: start.x, y: start.y, steps: 0 }];
    const seen = new Set(['0,0']);
    const found = [];
    for (let i = 0; i < open.length && open.length < cfg.maxNodes; i++) {
      const p = open[i];
      for (const [u, v] of dirs) {
        const dx = Math.round(p.x - start.x) + cfg.grid * u;
        const dy = Math.round(p.y - start.y) + cfg.grid * v;
        const q = { x: start.x + dx, y: start.y + dy, steps: p.steps + Math.hypot(u, v) * cfg.grid };
        const key = dx + ',' + dy;
        if (seen.has(key) || !walk(p, q, playerRadius)) continue;
        seen.add(key);
        open.push(q);
        if (dist(boss, q) > cfg.bossGap && walk(q, q, cfg.pad)) {
          found.push(q);
        }
      }
    }
    if (open.length > bestOpen.length) bestOpen = open;
    if (found.length >= 3) { candidates = found; break; }
    if (found.length > candidates.length) candidates = found;
  }
  if (candidates.length < 3) {
    const fallback = bestOpen.filter(q => dist(start, q) >= 64 &&
      !candidates.some(c => dist(c, q) < 40));
    candidates = [...candidates, ...fallback];
  }
  if (!candidates.length) return [];

  // Measure actual reachable extent to define balanced map regions.
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, maxStartDist = 0;
  for (const q of candidates) {
    if (q.x < minX) minX = q.x;
    if (q.x > maxX) maxX = q.x;
    if (q.y < minY) minY = q.y;
    if (q.y > maxY) maxY = q.y;
    const ds = dist(start, q);
    if (ds > maxStartDist) maxStartDist = ds;
  }
  const reachW = Math.max(1, maxX - minX);
  const reachH = Math.max(1, maxY - minY);
  const reachDiag = Math.hypot(reachW, reachH);
  const minFromStart = largeMap ? Math.min(620, reachDiag * .16) : Math.min(180, maxStartDist * .32);
  const edgePad = largeMap ? 200 : 0;
  const inInterior = q => !bounds || !edgePad || (
    q.x >= bounds.minX + edgePad && q.x <= bounds.maxX - edgePad &&
    q.y >= bounds.minY + edgePad && q.y <= bounds.maxY - edgePad
  );
  const pool = candidates.filter(q => dist(start, q) >= minFromStart && inInterior(q));
  const fallbackPool = candidates.filter(q => dist(start, q) >= minFromStart);
  const activePool = pool.length >= 3 ? pool : fallbackPool.length >= 3 ? fallbackPool : candidates;

  // Partition reachable map into 3x2 regions (NW/N/NE/SW/S/SE).
  const regionOf = q => {
    const rx = Math.min(2, Math.floor(((q.x - minX) / reachW) * 3));
    const ry = Math.min(1, Math.floor(((q.y - minY) / reachH) * 2));
    return `${rx},${ry}`;
  };
  const startRegion = regionOf(start);
  const mapCenter = { x: (minX + maxX) * .5, y: (minY + maxY) * .5 };

  const stones = [];
  const usedRegions = new Set();
  // Seeded first stone in a distinct outer/mid-far region away from start.
  const seedShift = hash01(start.x * .13, start.y * .17, boss.x * .11 + boss.y * .07);
  const targetFirst = largeMap ? Math.min(maxStartDist * (.42 + .24 * seedShift), reachDiag * .48) : maxStartDist * .7;
  const gapCap = largeMap ? 1900 : 600;
  const pickNext = list => {
    let best = null, bestScore = -Infinity;
    for (const q of list) {
      const reg = regionOf(q);
      const fromStart = dist(start, q);
      const minStoneGap = stones.length ? Math.min(...stones.map(s => dist(q, s))) : fromStart;
      const newRegBonus = (!usedRegions.has(reg) ? (largeMap ? 720 : 120) : 0) +
        (reg !== startRegion ? (largeMap ? 280 : 40) : 0);
      const openBonus = largeMap && walk(q, q, 44) ? 140 : 0;
      let angBonus = 0;
      if (stones.length) {
        const qa = Math.atan2(q.y - mapCenter.y, q.x - mapCenter.x);
        const minAng = Math.min(...stones.map(s => angDiff(qa, Math.atan2(s.y - mapCenter.y, s.x - mapCenter.x))));
        angBonus = minAng * (largeMap ? 260 : 60);
      }
      const jitter = hash01(q.x * .07, q.y * .09, start.x + stones.length * 41) * (largeMap ? 110 : 12);
      const sc = stones.length === 0
        ? newRegBonus + openBonus + (largeMap ? 900 - Math.abs(fromStart - targetFirst) * .75 : fromStart) + jitter
        : Math.min(minStoneGap, gapCap) + newRegBonus + openBonus + angBonus + Math.min(fromStart, 1650) * .18 + jitter;
      if (sc > bestScore) { bestScore = sc; best = q; }
    }
    return best;
  };

  const remaining = [...activePool];
  while (stones.length < 3 && remaining.length) {
    const chosen = pickNext(remaining);
    if (!chosen) break;
    const idx = stones.length;
    const reg = regionOf(chosen);
    usedRegions.add(reg);
    stones.push({
      id: idx + 1,
      x: chosen.x,
      y: chosen.y,
      region: reg,
      hp: STONE_MAX_HP,
      maxHp: STONE_MAX_HP,
      hits: 0,
      stage: 0,
      flash: 0,
      shake: 0,
      shakeAmp: 1,
      lastHitDir: 0,
      zone: buildSearchZone(chosen, start, bounds, idx)
    });
    const minCut = largeMap ? Math.min(520, reachDiag * .14) : 64;
    for (let i = remaining.length - 1; i >= 0; i--) {
      if (dist(remaining[i], chosen) < minCut) remaining.splice(i, 1);
    }
    if (!remaining.length && stones.length < 3) {
      for (const q of candidates) {
        if (!stones.some(s => dist(s, q) < 40)) remaining.push(q);
      }
    }
  }
  return stones;
}

function stoneStage(s) {
  if (!(s.maxHp > 0)) return 0;
  const dmgFrac = 1 - s.hp / s.maxHp;
  return dmgFrac >= .80 ? 3 : dmgFrac >= .55 ? 2 : dmgFrac >= .25 ? 1 : 0;
}
const stage = 'bamboo-maze';
const playerRadius = 18, bossRadius = 52, shotRadius = 16;
const chargeTime = .72, restTime = 1.38, recoverTime = .38;
const shotSpeed = 1152, returnSpeed = 1840;
const engageMin = 96, engageMax = 332, spawnPad = 58;
const gap = [.14, .17], staggerTime = .46, releaseTime = .09;
const lerp=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
// Earliest relative-motion disk contact, including grazing and moving actors.
function contact(a,b,from,to,radius) {
  const x=a.x-from.x, y=a.y-from.y;
  const dx=b.x-a.x-(to.x-from.x), dy=b.y-a.y-(to.y-from.y);
  const c=x*x+y*y-radius*radius, v2=dx*dx+dy*dy, dot=x*dx+y*dy;
  if (c<=0) return 0;
  const disc=dot*dot-v2*c;
  if (!v2 || dot>=0 || disc<0) return null;
  const t=(-dot-Math.sqrt(disc))/v2;
  return t<=1 ? t : null;
}
const point = ({x,y}) => ({x,y});
const dist = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const unit = (a,b) => {
  const d = dist(a,b);
  return d ? {x:(b.x-a.x)/d,y:(b.y-a.y)/d} : {x:1,y:0};
};
function validBody(e) {
  return e?.type==='boss' && e.stageId===stage && e.bossIndex===3 && e.final===true &&
    (!e.trialBoss || e.trialBoss.id==='bamboo-warden') && e.hp>0 && !e.dying && !e.done &&
    !e.clone && !e.isClone && !e.summon && !e.isSummon && !e.shield;
}
function angDiff(a,b) {
  let d = Math.abs(a-b);
  if (!Number.isFinite(d) || d > Math.PI*128) return Infinity;
  while (d > Math.PI) d = Math.abs(d-2*Math.PI);
  return d;
}

export function create({config,boss,solids,bounds,clear,blocked,player}) {
  const v6=config?.trial?.id==='bambooParryV6';
  const v5=v6 || config?.trial?.id==='bambooParryV5';
  const v4=v5 || config?.trial?.id==='bambooParryV4';
  if (!v6 || config?.stage!==stage ||
      config.wave!==4 || (!v4 && config.trial?.id!==id) || config.bossMove || !validBody(boss) ||
      !Array.isArray(solids) || !bounds || typeof clear!=='function') return null;
  const hitWall = typeof blocked==='function'
    ? blocked
    : (x,y,r=shotRadius) => !clear({x,y},{x,y},r,solids,bounds);
  let impact=0, impactHold=0, wallSlam=0, impactDir=null, guardCd=0;
  // V6 active directional counter-input tracker (never auto-parries while standing or holding).
  let activeGuard=null, inputTime=0, wasNeutral=true;
  const inputHist=[];
  const walk=(a,b,r)=>clear(a,b,r,solids,bounds) && !hitWall(b.x,b.y,r);
  const stones=v6 && player ? placeSealsV6(player,boss,walk,bounds)
    : v5 && player ? placeSealsV5(player,boss,walk,bounds)
    : v4 && player ? placeSeals(player,boss,walk) : [];
  const crumbling=[], chips=[];
  let sealIntro=v5 && stones.length ? SEAL_INTRO_DUR : 0;
  let unsealOutro=0;
  let chipSeq=1;
  function spawnChips(s, count, broken=false) {
    for (let i = 0; i < count; i++) {
      const k = chipSeq++;
      const a = hash01(s.x, k * 13.7, s.y) * Math.PI * 2;
      const spd = (broken ? 95 : 58) + hash01(k * 7.3, s.y, s.x) * (broken ? 125 : 88);
      const life = (broken ? .72 : .52) + hash01(s.y, s.x, k * 19.1) * .36;
      chips.push({
        id: k,
        x: s.x + Math.cos(a) * (8 + hash01(k, s.x, 3) * 14),
        y: s.y - 2,
        z: 28 + hash01(s.x, k, 9) * (broken ? 76 : 62),
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * .42,
        vz: (broken ? 130 : 80) + hash01(k, 5, s.y) * (broken ? 130 : 85),
        rot: hash01(k, 11, s.x) * Math.PI * 2,
        vrot: (hash01(s.y, k, 17) - .5) * 16,
        scale: (broken ? .65 : .48) + hash01(k, s.y, 23) * (broken ? .62 : .42),
        life, maxLife: life
      });
    }
    while (chips.length > 48) chips.shift();
  }
  function sealTargets(p,face,reach,arc) {
    return stones.filter(s=>dist(p,s)<=reach && (dist(p,s)<24 ||
      angDiff(Math.atan2(s.y-p.y,s.x-p.x),face)<=arc) && clear(p,s,1,solids,bounds));
  }
  function sealTarget(p,face,reach,arc) {
    return sealTargets(p,face,reach,arc)[0];
  }
  function cutSeal(s) {
    if(!stones.includes(s)) return;
    s.flash=.16;
    if(--s.hp===0) stones.splice(stones.indexOf(s),1);
    note(s.hp?'seal-hit':'seal-break',{...point(s),remaining:stones.length});
  }
  function damageSeal(s, amount, info={}) {
    if(!stones.includes(s) || !(amount>0)) return null;
    if(!v5) { cutSeal(s); return {broken:!stones.includes(s),dealt:1,crit:!!info.crit,remaining:stones.length}; }
    const before=s.hp;
    const dealt=Math.min(before, amount);
    s.hp=before-dealt;
    if(s.hp<=1e-5) s.hp=0;
    s.hits=(s.hits||0)+1;
    const prevStage=s.stage;
    s.stage=stoneStage(s);
    const cracked=s.stage>prevStage;
    s.flash=info.crit ? .22 : .16;
    s.shake=info.crit ? .34 : cracked ? .30 : .24;
    s.shakeAmp=info.crit ? 1.45 : cracked ? 1.25 : 1.0;
    s.lastHitDir=info.angle ?? 0;
    if(s.hp<=0) {
      stones.splice(stones.indexOf(s),1);
      spawnChips(s, 12, true);
      crumbling.push({id:s.id, x:s.x, y:s.y, age:0, duration:CRUMBLE_DUR, dir:s.lastHitDir});
      const allBroken=stones.length===0;
      if(allBroken) unsealOutro=UNSEAL_OUTRO_DUR;
      note('seal-break',{id:s.id,...point(s),damage:dealt,crit:!!info.crit,hp:0,maxHp:s.maxHp,
        hits:s.hits,remaining:stones.length,allBroken});
      return {broken:true,dealt,crit:!!info.crit,hp:0,remaining:stones.length,allBroken};
    }
    spawnChips(s, (info.crit || cracked) ? 5 : 3, false);
    note('seal-hit',{id:s.id,...point(s),damage:dealt,crit:!!info.crit,hp:s.hp,maxHp:s.maxHp,
      hits:s.hits,stage:s.stage,cracked,remaining:stones.length});
    return {broken:false,dealt,crit:!!info.crit,hp:s.hp,stage:s.stage,cracked,remaining:stones.length};
  }
  let phase='ready', left=0, closed=false, nextId=1, returns=0, lock=null, origin=null;
  const shots=[];
  let round=0, volley=1, duration=chargeTime, launch=0, stagger=0;
  let lastPlayer=null, lastBoss=point(boss), recoil=null;
  const events=[];
  if (boss.attackCd>0) { phase='rest'; left=boss.attackCd; }
  if (sealIntro>0) { phase='rest'; left=Math.max(left, sealIntro+.45); }
  const note = (event, extra={}) => { events.push({event,...extra}); };
  const takeEvents = () => events.splice(0, events.length);
  const intense = () => boss.hp<=boss.max*.5;
  function canDodge(p, dir, speed) {
    const side = {x:-dir.y, y:dir.x};
    const reach = (chargeTime-.24)*Math.min(230, speed);
    const exit=intense()?56:40; // radius sum 34, plus the locked 16-unit flank
    if (reach<exit) return false;
    for (const sign of [1,-1]) {
      const q = {x:p.x+side.x*sign*exit, y:p.y+side.y*sign*exit};
      if (clear(p,q,playerRadius,solids,bounds) && !hitWall(q.x,q.y,playerRadius)) return true;
    }
    return false;
  }
  function aim() {
    if (!round) return point(lock);
    const dir=unit(origin,lock), offset=round===1 ? -16 : 16;
    return {x:lock.x-dir.y*offset,y:lock.y+dir.x*offset};
  }
  function fire(p) {
    const dir=unit(boss,aim());
    const start={x:boss.x+dir.x*spawnPad,y:boss.y+dir.y*spawnPad};
    if (!clear(boss,start,shotRadius,solids,bounds) || hitWall(start.x,start.y,shotRadius)) {
      phase='rest'; left=.7; lock=null; note('blocked-spawn');
      return 'blocked-spawn';
    }
    // Never spawn beyond a player who rushed inside the muzzle.
    const u=contact(boss,start,p,p,shotRadius+playerRadius);
    if (u!=null) {
      start.x=boss.x+dir.x*spawnPad*u;
      start.y=boss.y+dir.y*spawnPad*u;
    }
    const id=nextId++;
    shots.push({id,owner:'boss',...start,vx:dir.x*shotSpeed,vy:dir.y*shotSpeed,
      r:shotRadius,life:400/shotSpeed,born:0,damage:volley===3?16:14});
    round++; launch=releaseTime;
    note('fire',{id,round,volley,...start});
    if (round<volley) {
      duration=gap[round-1];
      left+=duration;
    } else { phase='recover'; left=recoverTime; }
    return 'fire';
  }
  // V6: active directional counter-input edge detector.
  // Standing still (mag < 0.25) or holding a steady/slow-drifting direction NEVER
  // auto-arms a parry; only a timed fresh tap from neutral OR a sharp >=38 deg
  // directional snap within <=120ms arms a finite 145ms (±35 deg) guard window.
  function feedInput(p, moveVec, dt, reach = 145, arc = Math.PI * .7) {
    if (!v6 || closed || !(dt > 0)) return false;
    inputTime += dt;
    const mx = moveVec?.x || 0, my = moveVec?.y || 0;
    const mag = Math.hypot(mx, my);
    if (mag < .25) {
      wasNeutral = true;
      inputHist.length = 0;
      return false;
    }
    const ang = Math.atan2(my, mx);
    let freshEdge = wasNeutral;
    if (!freshEdge && inputHist.length) {
      for (let i = inputHist.length - 1; i >= 0; i--) {
        const h = inputHist[i];
        if (inputTime - h.t > .12) break;
        if (angDiff(ang, h.ang) >= V6_FLICK_ANGLE) { freshEdge = true; break; }
      }
    }
    wasNeutral = false;
    if (freshEdge) {
      inputHist.length = 0;
      inputHist.push({ t: inputTime, ang });
    } else {
      inputHist.push({ t: inputTime, ang });
      while (inputHist.length > 10 && inputTime - inputHist[0].t > .15) inputHist.shift();
    }
    if (!freshEdge || rider || guardCd > 0) return false;
    // Only treat a flick roughly toward an incoming shoot (or imminent release) as a parry attempt;
    // sidestepping (±90 deg) or backing away (180 deg) to dodge must never waste guardCd!
    const aimGate = 55 * Math.PI / 180;
    const towardShot = shots.some(s => s.owner === 'boss' && s.life > 0 &&
      (s.x - p.x) * s.vx + (s.y - p.y) * s.vy < 0 &&
      angDiff(Math.atan2(s.y - p.y, s.x - p.x), ang) <= aimGate);
    const towardCharge = phase === 'charge' && left <= .22 &&
      angDiff(Math.atan2(boss.y - p.y, boss.x - p.x), ang) <= aimGate;
    if (!towardShot && !towardCharge) return false;
    activeGuard = { ang, left: V6_GUARD_WINDOW, maxLeft: V6_GUARD_WINDOW, reach, arc };
    guardCd = .26;
    // Check immediate contact if a shoot is already inside the blade edge this frame.
    const immediate = shots.find(s => canStrike(s, p, ang, reach, arc));
    if (immediate) {
      reflect(immediate, ang);
      activeGuard = null;
      guardCd = .36;
      return true;
    }
    note('guard-arm', { ang, x: p.x, y: p.y, window: V6_GUARD_WINDOW });
    return true;
  }
  // A real slash has a brief live edge. Freeze the cast direction; never
  // steer it with the next input. A sweep spends that swing at first contact.
  function bladeContact(s,end,prev,to,t) {
    if (rider || s.owner !== 'boss') return null;
    if (v6) {
      if (!activeGuard || activeGuard.left <= 0) return null;
      const edge = Math.min(102, activeGuard.reach);
      const u = contact(s, end, prev, to, edge);
      if (u == null || u > 1 || u * t > activeGuard.left) return null;
      const p = lerp(prev, to, u), sample = { ...s, ...lerp(s, end, u), born: s.born + u * t };
      return canStrike(sample, p, activeGuard.ang, activeGuard.reach, activeGuard.arc) ? u : null;
    }
    if(!blade) return null;
    const u=contact(s,end,prev,to,Math.min(102,blade.reach));
    if(u==null) return null;
    const f=v4 ? u : Math.max(u,(18/shotSpeed-s.born)/t);
    if(f>1 || f*t>blade.left) return null;
    const p=lerp(prev,to,f), sample={...s,...lerp(s,end,f),born:s.born+f*t};
    return canStrike(sample,p,blade.faceAng,blade.reach,blade.arc) ? f : null;
  }
  function stepShots(p,dt,inv) {
    let playerHit=null, bossHit=null;
    for (const s of shots) {
      const t=Math.min(s.life,dt), returning=s.owner==='player';
      const end={x:s.x+s.vx*t,y:s.y+s.vy*t};
      const target=returning?boss:p, prev=returning?lastBoss:lastPlayer||p;
      const to=lerp(prev,target,t/dt);
      // A point-blank deflection may begin inside the edge of the
      // boss disk. A return travelling out of it is not a new strike.
      const leaving=returning && (s.x-prev.x)*s.vx+(s.y-prev.y)*s.vy>=0;
      const u=leaving?null:contact(s,end,prev,to,s.r+(returning?bossRadius:playerRadius));
      const cut=bladeContact(s,end,prev,to,t);
      const parry=cut!=null && (u==null || cut<u);
      const at=parry?lerp(s,end,cut):u==null?end:lerp(s,end,u);
      if (!clear(s,at,s.r,solids,bounds) || hitWall(at.x,at.y,s.r) ||
          (!parry && u!=null && !clear(at,lerp(prev,to,u),1,solids,bounds))) {
        note(returning?'return-wall':'shot-wall',{id:s.id,...point(s)});
        s.life=0; continue;
      }
      s.x=at.x; s.y=at.y; s.life-=t; s.born+=t;
      if (parry) {
        if (v6) {
          reflect(s, activeGuard.ang);
          activeGuard = null;
          guardCd = .36;
        } else {
          reflect(s, blade.faceAng);
          blade = null;
        }
        continue;
      }
      if (u==null) {
        if (s.life<=0) note(returning?'return-expire':'shot-expire',{id:s.id,...at});
        continue;
      }
      s.life=0;
      if (!returning) {
        if (!rider && !(inv>0)) playerHit={kind:'bambooParryShot',damage:s.damage,...point(p),
          direction:{x:s.vx/shotSpeed,y:s.vy/shotSpeed}};
        note(playerHit?'player-hit':'guard',{id:s.id,damage:playerHit?.damage||0});
      } else if (!boss.invulnerable && !boss.untargetable) {
        returns++;
        const dir = {x:s.vx/returnSpeed,y:s.vy/returnSpeed};
        if (v6) {
          impactDir = dir;
          impactHold = V6_IMPACT_HOLD;
          impact = V6_IMPACT_HOLD;
          wallSlam = 0;
          stagger = V6_IMPACT_HOLD + V6_LAUNCH_DUR + .36;
          if (phase==='charge') { phase='recover'; left=recoverTime; }
          recoil = launchBody(dir, 360, V6_LAUNCH_DUR, 2.4);
          bossHit = {id:s.id,damage:boss.max*.08,stagger:true,returns,impactHold:V6_IMPACT_HOLD,dir,...at};
          note('boss-hit',bossHit);
        } else {
          impact=v4?impactTime:0;
          stagger=staggerTime+impact+(v4 ? .15 : 0);
          // A hit interrupts the unfinished volley, never rounds in flight.
          if (phase==='charge') { phase='recover'; left=recoverTime; }
          recoil=launchBody(dir,360,.36);
          bossHit={id:s.id,damage:boss.max*.08,stagger:true,returns,...at};
          note('boss-hit',bossHit);
        }
      }
    }
    for (let i=shots.length-1;i>=0;i--) if (!(shots[i].life>0)) shots.splice(i,1);
    return {playerHit,bossHit};
  }
  // Use one swept body solver for both recoil paths. Test the whole
  // segment, then bisect only the blocked step to stop at first contact.
  function launchBody(dir,distance,duration,power=2) {
    return {...dir,distance,duration,power,age:0,launched:false};
  }
  function push(body,motion,r,dt) {
    const a=motion.age/motion.duration;
    motion.age=Math.min(motion.duration,motion.age+dt);
    const b=motion.age/motion.duration;
    const pwr=motion.power || 2;
    const length=motion.distance*((1-a)**pwr-(1-b)**pwr);
    const at=f=>({x:body.x+motion.x*length*f,y:body.y+motion.y*length*f});
    const fits=q=>clear(body,q,r,solids,bounds) && !hitWall(q.x,q.y,r);
    if (fits(at(1))) return {position:at(1),wall:false,done:b===1};
    let lo=0,hi=1;
    for(let i=0;i<12;i++){
      const mid=(lo+hi)/2;
      if(fits(at(mid))) lo=mid; else hi=mid;
    }
    return {position:at(lo),wall:true,done:true};
  }
  function pushback(dt) {
    if (!recoil || impact>0 || impactHold>0) return null;
    if (v6 && !recoil.launched) {
      recoil.launched = true;
      note('boss-launch', { ...point(boss), dir: impactDir || {x:recoil.x,y:recoil.y} });
    }
    const q=push(boss,recoil,bossRadius,dt);
    if(q.done) recoil=null;
    if(q.wall) {
      if(v6) { wallSlam = V6_WALL_SLAM_DUR; stagger = Math.max(stagger, V6_WALL_SLAM_DUR + .06); }
      else if(v4) stagger=Math.max(stagger,.42);
      note('boss-wall',{...q.position, ...(v6 && impactDir ? {dir:impactDir} : {})});
    }
    return q.position;
  }
  // Only an actual nonlethal oil loss arms this state. No control over
  // HP, game state, lamp-out, resurrection or save data lives here.
  let rider=null, blade=null;
  function receive(hit) {
    if (closed || rider || hit?.kind!=='bambooParryShot' || !hit.direction) return false;
    blade=null; activeGuard=null;
    rider={phase:'launch',motion:launchBody(hit.direction,304,.32)};
    return true;
  }
  function playerStep(p,dt) {
    if(!rider || closed || !(dt>0)) return null;
    if(rider.phase==='launch') {
      const q=push(p,rider.motion,playerRadius,dt);
      if(q.wall) {
        rider={phase:'down',age:0};
        note('player-wall',q.position);
      } else if(q.done) rider=null;
      return {position:q.position,wall:q.wall,release:!rider};
    }
    rider.age+=dt;
    if(rider.age>=3.65) {
      rider=null;
      note('stand');
      return {release:true};
    }
    if(rider.age>=3) rider.phase='rise';
    return {};
  }
  function canStrike(s,player,faceAng,reach,arc) {
    if(closed || rider || s.owner!=='boss' || s.life<=0 || (!v4 && s.born*shotSpeed<18-1e-7)) return false;
    const x=s.x-player.x,y=s.y-player.y,d=Math.hypot(x,y);
    // One real swing at the cutting edge. Neither the flying art nor
    // the shot radius extends the near blade's contact band.
    const cone = v6 ? V6_GUARD_CONE : v4 ? guardCone : Math.min(arc, .34);
    return (v4 ? d>34 : d>=48) && d<=Math.min(102,reach)+1e-7 && x*s.vx+y*s.vy<0 &&
      angDiff(Math.atan2(y,x),faceAng)<=cone+1e-9 &&
      clear(player,s,1,solids,bounds);
  }
  function step(p, dt, {playerWalkSpeed=179, paused=false, reading=false, frozen=false,
                        interrupted=false, inv=0, moveInput=null, katanaReach=145, katanaArc=Math.PI*.7}={}) {
    if (closed) return null;
    if (!validBody(boss)) { reset(); return {event:'reset', events:takeEvents()}; }
    if (reading || frozen || interrupted || dt>.1 || !Number.isFinite(p.x+p.y)) {
      phase='rest'; left=.8; lock=null; shots.length=0; recoil=null;
      impact=impactHold=wallSlam=guardCd=stagger=launch=0; impactDir=null;
      lastPlayer=blade=activeGuard=null; wasNeutral=true; inputHist.length=0; note('disengage');
      return {event:'disengage',events:takeEvents(),shots};
    }
    if (paused || !(dt>0)) return {shots,events:[]};
    if (sealIntro>0) {
      sealIntro=Math.max(0,sealIntro-dt);
      if (phase==='rest') left=Math.max(left, sealIntro+.45);
    }
    if (unsealOutro>0) unsealOutro=Math.max(0,unsealOutro-dt);
    for(const stone of stones) {
      stone.flash=Math.max(0,stone.flash-dt);
      if(stone.shake>0) stone.shake=Math.max(0,stone.shake-dt);
    }
    for(let i=crumbling.length-1;i>=0;i--) {
      crumbling[i].age+=dt;
      if(crumbling[i].age>=crumbling[i].duration) crumbling.splice(i,1);
    }
    for(let i=chips.length-1;i>=0;i--) {
      const c=chips[i];
      c.life-=dt;
      if(c.life<=0) { chips.splice(i,1); continue; }
      c.x+=c.vx*dt; c.y+=c.vy*dt;
      c.vz-=460*dt; c.z+=c.vz*dt;
      if(c.z<0) { c.z=0; c.vz*=-.32; c.vx*=.68; c.vy*=.68; }
      c.rot+=c.vrot*dt;
    }
    guardCd=Math.max(0,guardCd-dt);
    if (v6 && moveInput !== null) feedInput(p, moveInput, dt, katanaReach, katanaArc);
    impact=Math.max(0,impact-dt);
    impactHold=Math.max(0,impactHold-dt);
    wallSlam=Math.max(0,wallSlam-dt);
    launch=Math.max(0,launch-dt);
    stagger=Math.max(0,stagger-dt);
    const flown=stepShots(p,dt,inv);
    if (blade && (blade.left-=dt)<=0) blade=null;
    if (activeGuard && (activeGuard.left-=dt)<=0) activeGuard=null;
    lastPlayer=point(p); lastBoss=point(boss);
    const result={hit:flown.playerHit,bossHit:flown.bossHit,push:pushback(dt),started:false,finished:false,shots};
    if (phase==='recover' || phase==='flight') {
      left=Math.max(0,left-dt);
      if (!left && !shots.length && !stagger && !recoil) {
        phase='rest'; left=restTime; result.finished=true; note('volley-end');
      } else if (!left) phase='flight';
      result.events=takeEvents();
      return result;
    }
    if (phase==='rest') {
      if (v4 || !rider) left -= dt;
      if (left<=0) phase='ready';
      result.events = takeEvents();
      return result;
    }
    if (phase==='ready') {
      if (sealIntro>0) { result.events=takeEvents(); return result; }
      const d = dist(boss,p);
      if (d<engageMin || d>engageMax || boss.hazard && boss.hazard.kind!=='bambooShoots') {
        result.events = takeEvents();
        return result;
      }
      if (!clear(boss,p,14,solids,bounds)) { result.events=takeEvents(); return result; }
      const dir = unit(boss,p);
      if (!canDodge(p, dir, playerWalkSpeed)) {
        phase='rest'; left=.55; note('no-exit');
        result.event='no-exit'; result.events=takeEvents();
        return result;
      }
      round=0; volley=intense()?3:1; duration=chargeTime;
      lock = point(p); origin = point(boss); phase='charge'; left=chargeTime;
      result.started=true; result.event='charge'; note('charge', {x:lock.x,y:lock.y});
      result.events=takeEvents();
      return result;
    }
    if (phase==='charge') {
      if (!round && dist(origin,boss)>6) { phase='rest'; left=.7; lock=null; note('displaced'); result.events=takeEvents(); return result; }
      left -= dt;
      if (left>0) { result.events=takeEvents(); return result; }
      result.event=fire(p);
      result.events=takeEvents();
      return result;
    }
    result.events = takeEvents();
    return result;
  }
  function reflect(s,faceAng) {
    // Slight steering towards the incoming axis. A poor angle can still miss.
    if(v4) {
      const axis=Math.atan2(-s.vy,-s.vx);
      faceAng=axis+.30*Math.atan2(Math.sin(faceAng-axis),Math.cos(faceAng-axis));
    }
    s.owner='player';
    s.vx=Math.cos(faceAng)*returnSpeed;
    s.vy=Math.sin(faceAng)*returnSpeed;
    s.life=460/returnSpeed;
    s.born=0;
    note('deflect',{id:s.id,faceAng,x:s.x,y:s.y});
  }
  // The blade is automatic in V4/V5; V6 requires timed active directional input via feedInput.
  function intercept(p,face,reach,arc) {
    if(v6 || !v4 || rider || closed || guardCd>0 || !Number.isFinite(face)) return false;
    const edge=Math.min(102,reach);
    for(const s of shots) {
      if(s.owner!=='boss' || s.life<=0) continue;
      const x=s.x-p.x,y=s.y-p.y,d=Math.hypot(x,y);
      if(d<34 || d>edge+guardWindow*shotSpeed || x*s.vx+y*s.vy>=0 ||
         angDiff(Math.atan2(y,x),face)>guardCone+1e-9 || !clear(p,s,1,solids,bounds)) continue;
      const end={x:s.x+s.vx*guardWindow,y:s.y+s.vy*guardWindow};
      if(contact(s,end,p,p,edge)==null) continue;
      guardCd=.38;
      deflect({player:p,faceAng:face,reach,arc});
      return true;
    }
    return false;
  }
  function deflect({player,faceAng,reach,arc}) {
    if (closed || rider || !Number.isFinite(faceAng) || !(reach>0) || !(arc>0)) return [];
    const s=shots.find(s=>canStrike(s,player,faceAng,reach,arc));
    blade=s ? null : {faceAng,reach,arc,left:v4?guardWindow:.055};
    if(!s)return [];
    reflect(s,faceAng);
    return [s.id];
  }
  function reset() {
    closed=true; stones.length=0; crumbling.length=0; chips.length=0; sealIntro=unsealOutro=0;
    impact=impactHold=wallSlam=guardCd=stagger=launch=0; impactDir=null;
    rider=blade=activeGuard=null; wasNeutral=true; inputHist.length=0;
    recoil=null; shots.length=0; lock=null; origin=null; phase='closed'; left=0;
    note('reset');
  }
  return {
    step, reset, deflect, receive, playerStep, v4, v5, v6, intercept, feedInput, stones, crumbling, chips,
    sealTarget, sealTargets, cutSeal, damageSeal,
    get sealIntro(){ return sealIntro; },
    get sealIntroDuration(){ return SEAL_INTRO_DUR; },
    get unsealOutro(){ return unsealOutro; },
    get unsealOutroDuration(){ return UNSEAL_OUTRO_DUR; },
    bladeReady:(p,face,reach,arc)=>shots.some(s=>canStrike(s,p,face,reach,arc)),
    get playerPhase(){return rider?.phase||null;},
    get knockdownT(){
      if(!rider || rider.phase==='launch') return null;
      return rider.age<3 ? Math.min(1,rider.age/.42) : Math.max(0,1-(rider.age-3)/.65);
    },
    get shots(){ return shots; },
    get windup(){
      if (phase!=="charge" || launch || stagger) return null;
      const dir=unit(boss,aim()), load=Math.max(0,Math.min(1,(1-left/duration)*1.25));
      const offset=spawnPad+14*(1-load);
      return {x:boss.x+dir.x*offset,y:boss.y+dir.y*offset,dir,load};
    },
    get state(){
      const impactPhase = v6 ? (impactHold > 0 ? 'hold' : recoil ? 'launch' : wallSlam > 0 ? 'wall' : null) : null;
      return {phase,left,lock:phase==='charge'?aim():null,origin,returns,
        duration,snap:launch/releaseTime,
        impact:v6 ? impactHold/V6_IMPACT_HOLD : impact/impactTime,
        recoil:Math.min(1,stagger/staggerTime),
        round,volley,shots:shots.map(s=>({...s})),
        ...(v5 ? {sealIntro,unsealOutro} : {}),
        ...(v6 ? {
          impactPhase, impactHold, impactHoldMax: V6_IMPACT_HOLD,
          wallSlam, wallSlamMax: V6_WALL_SLAM_DUR,
          impactDir: impactDir ? {...impactDir} : null,
          guardActive: activeGuard ? activeGuard.left : 0,
          guardAng: activeGuard ? activeGuard.ang : null
        } : {})};
    }
  };
}
