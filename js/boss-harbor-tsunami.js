// C4-B1 DEV mechanics candidate; activation is gated by universal Boss Lab.
(() => {
  const root = typeof window !== 'undefined' ? window : globalThis;
  const DIRECTIONS = Object.freeze(['right', 'left', 'down', 'up']);
  const validRect = r => r && [r.x0,r.x1,r.y0,r.y1].every(Number.isFinite) && r.x0 < r.x1 && r.y0 < r.y1;
  const axes = (direction, p) => direction === 'right' ? [p.x,p.y] :
    direction === 'left' ? [-p.x,p.y] : direction === 'down' ? [p.y,p.x] : [-p.y,p.x];
  function projectRect(direction, r) {
    const [a,b] = axes(direction,{x:r.x0,y:r.y0});
    const [c,d] = axes(direction,{x:r.x1,y:r.y1});
    return {near:Math.min(a,c),far:Math.max(a,c),low:Math.min(b,d),high:Math.max(b,d)};
  }

  // Only caller-supplied building collision footprints can shelter an entity.
  // Require the full disk to fit behind the downstream face, not just its center.
  // R2: the whole downstream lane is sheltered, within this cast's sweep.
  function shelter(direction, point, radius, buildings, depth = Infinity) {
    if (!DIRECTIONS.includes(direction) || !point || !Number.isFinite(radius) || radius < 0) return false;
    const [along,across] = axes(direction,point);
    for (const building of buildings || []) {
      if (!validRect(building)) continue;
      const r = projectRect(direction,building);
      if (along-radius >= r.far && along+radius <= r.far+depth &&
          across-radius >= r.low && across+radius <= r.high) return true;
    }
    return false;
  }

  // Snapshot world-space view and collision footprints at telegraph start.
  // The front is never recentered when a camera pans or zooms.
  function create(direction, view, buildings, config = {}) {
    if (!DIRECTIONS.includes(direction) || !validRect(view)) return null;
    const v = projectRect(direction,view);
    const warning = config.warning ?? 2.8, speed = config.speed ?? 760;
    const thickness = config.thickness ?? 100, recovery = config.recovery ?? 1.5;
    const depth = config.depth ?? Infinity, margin = config.margin ?? 120;
    if (![warning,speed,thickness,recovery,margin].every(Number.isFinite) ||
        !(depth>0) || warning<=0 || speed<=0 || thickness<=0 || recovery<=0 || margin<0) return null;
    const from = v.near-margin, to = v.far+margin+thickness;
    // R5: snapshot only footprints overlapping the unpadded viewport.
    // Overscan is for the wave, never a source of invisible cover.
    const physical=(buildings||[]).filter(r=>validRect(r)&&
      r.x0<view.x1&&r.x1>view.x0&&r.y0<view.y1&&r.y1>view.y0)
      .map(({x0,x1,y0,y1})=>({x0,x1,y0,y1}));
    const tilt=Number.isFinite(config.shadowTilt)?Math.max(.45,Math.min(1,config.shadowTilt)):1;
    // Side-on wakes compensate for the compressed screen Y axis; physical
    // building collision remains untouched. Same expanded wake for all hits.
    const wakeBuildings=physical.map(r=>{
      if(direction!=='right'&&direction!=='left')return r;
      const pad=Math.max(0,(r.y1-r.y0)*(1/tilt-1)/2);
      return {...r,y0:r.y0-pad,y1:r.y1+pad};
    });
    return {kind:'harborTsunami', direction, phase:'telegraph', t:0, warning, speed, thickness,
      recovery, depth, fullSpan:config.fullSpan===true, from, to, front:from, previousFront:from, low:v.low-margin, high:v.high+margin,
      buildings:physical,wakeBuildings,
      x:(view.x0+view.x1)/2, y:(view.y0+view.y1)/2, playerHit:false};
  }

  // Any large frame still checks the entire swept strip. Shelter is evaluated
  // at the entity's actual position when the wave reaches it.
  function contact(h, point, radius = 0) {
    if (!h || !point || !Number.isFinite(radius) || radius < 0 ||
        !Number.isFinite(point.x) || !Number.isFinite(point.y)) return false;
    const [along,across] = axes(h.direction,point);
    if ((!h.fullSpan&&(across+radius<h.low || across-radius>h.high)) ||
        along+radius<h.previousFront-h.thickness || along-radius>h.front) return false;
    return !shelter(h.direction,point,radius,h.wakeBuildings||h.buildings,h.depth);
  }

  // Choose a reachable building wake before committing a warning. Reuse the
  // project's collision-aware walking search instead of teleporting a player.
  function plan(player, view, buildings, options, walkingExit, random = Math.random) {
    if (!player || !options || typeof walkingExit !== 'function' || !(buildings||[]).some(validRect)) return null;
    const offset = Math.min(3,Math.max(0,Math.floor(random()*4)));
    for (let i=0;i<4;i++) {
      const h = create(DIRECTIONS[(offset+i)%4],view,buildings,options.config);
      if (!h || !h.buildings.length) return null;
      const exit = walkingExit(player,options,h.warning,h.warning,
        [q=>shelter(h.direction,q,22,h.wakeBuildings||h.buildings,h.depth)]);
      if (exit) return {...h,escapePoint:exit};
    }
    return null;
  }

  // B2: a directional pursuer, not a second shelter-based tsunami.
  // Select a walkable horizontal escape lane for a whole viewport distance.
  // Direction and length lock at warning start; no homing or last-moment turn.
  function planChase(player,view,road,options,walkingExit,random=Math.random){
    if(!player||!validRect(view)||!road||!Number.isFinite(road.minY)||!Number.isFinite(road.maxY)||
      road.minY>=road.maxY||typeof options?.escapeBlocked!=='function'||typeof walkingExit!=='function')return null;
    const width=view.x1-view.x0,warning=1.8;
    // M6-03-R3: chase candidate — 30% faster than walk speed (was 1.15x) and
    // 25% longer than one screen width. Damage and the two-hit / 1.05s-gap
    // limits in advance() are unchanged.
    const distance=width*1.25;
    const walk=options.playerWalkSpeed??230,speed=walk*1.30;
    if(!(speed>0)||!Number.isFinite(width)||width<240)return null;
    const first=random()<.5?1:-1;
    for(const dx of [first,-first]){
      const direction=dx>0?'right':'left',start=projectRect(direction,view).near-48;
      const exit=walkingExit(player,options,warning,warning,[q=>
        dx*(q.x-player.x)>=-32 &&
        !options.escapeBlocked(q.x+dx*distance,q.y,18,q.x,q.y)]);
      if(!exit)continue;
      return {kind:'harborChase',direction,phase:'telegraph',t:0,warning,speed,thickness:120,
        recovery:.8,depth:Infinity,fullSpan:true,from:start,to:Math.max(projectRect(direction,view).far+48,dx*player.x+distance),front:start,previousFront:start,
        low:road.minY,high:road.maxY,buildings:[],wakeBuildings:[],x:player.x,y:player.y,
        playerHit:false,hitCount:0,nextHitAt:0,escapePoint:exit,distance,launchView:{...view}};
    }
    return null;
  }
  // Existing first-stage knockback magnitude, preserving explicit move direction.
  function harborKnock(hit,boss,player,damage,hazard){
    if(hit?.knock)return {...hit.knock,remaining:Math.max(90,hit.knock.remaining)};
    let dx=player.x-boss.x,dy=player.y-boss.y;
    if(hit?.kind==='tide'&&Number.isFinite(hazard?.angle)){
      dx=Math.cos(hazard.angle);dy=Math.sin(hazard.angle);
    }else if(['slam','rainVortex','charge','harborDive'].includes(hit?.kind)&&Number.isFinite(hit.x)&&Number.isFinite(hit.y)){
      dx=player.x-hit.x;dy=player.y-hit.y;
    }
    if(Math.hypot(dx,dy)<.001){dx=Math.cos(boss.faceAng||0);dy=Math.sin(boss.faceAng||0);}
    const len=Math.hypot(dx,dy)||1;
    return {dx:dx/len,dy:dy/len,remaining:Math.max(90,Math.min(180,damage*8)),duration:.22};
  }
  // Advance one clock, including overshoot across phase boundaries. The
  // callback receives each active swept interval before recovery/cleanup.
  function advance(h, dt, player, onSweep = () => {}, currentView = null) {
    if (!h || !(dt>0) || !Number.isFinite(dt) || h.phase==='done') return {hit:false,finished:h?.phase==='done'};
    let remaining=dt, hit=false;
    while (remaining>0 && h.phase!=='done') {
      if (h.phase==='telegraph') {
        const used=Math.min(remaining,h.warning-h.t);
        h.t+=used;remaining-=used;
        if (h.t>=h.warning-1e-9) {
          // Snapshot the actual viewport at release. The entire wave is
          // initially outside it, then enters without teleporting or homing.
          if(h.kind==='harborChase'&&Number.isFinite(player?.x)){
            const view=validRect(currentView)?currentView:h.launchView;
            const v=projectRect(h.direction,view),[along]=axes(h.direction,player);
            h.from=v.near-48;h.to=Math.max(v.far+48,along+h.distance);
            h.front=h.previousFront=h.from;
          }
          h.phase='active';h.t=0;
        }
      } else if (h.phase==='active') {
        const used=Math.min(remaining,(h.to-h.front)/h.speed);
        h.previousFront=h.front;h.front=Math.min(h.to,h.front+used*h.speed);
        h.t+=used;remaining-=used;
        if (used>0) {
          if(h.kind==='harborChase'){
            // Count at most two eligible contacts, with normal player
            // invulnerability respected and at least 1.05s between them.
            if(!hit&&(h.hitCount||0)<2&&h.t>=(h.nextHitAt||0)&&!(player?.inv>0)&&contact(h,player,18)){
              h.hitCount=(h.hitCount||0)+1;h.nextHitAt=h.t+1.05;hit=true;
            }
          }else if (!h.playerHit && contact(h,player,18)) {h.playerHit=true;hit=true;}
          onSweep(h);
        }
        if (h.front>=h.to-1e-9) {h.phase='recovery';h.t=0;}
      } else {
        const used=Math.min(remaining,h.recovery-h.t);
        h.t+=used;remaining-=used;
        if (h.t>=h.recovery-1e-9) {h.phase='done';h.t=0;}
      }
    }
    return {hit,finished:h.phase==='done'};
  }
  // Use the same wave collision for enemies and XP. The caller owns the
  // real game knockback/death/oil pipeline and the visual wash-out animation.
  // Separate per-cast sets ensure a wide or slow front cannot repeatedly hit.
  const contacts = new WeakMap();
  function sweepEntities(h, enemies, gems, handlers = {}) {
    if (!h || h.phase!=='active') return {mobs:0,gems:0};
    let seen = contacts.get(h);
    if (!seen) {seen={mobs:new WeakSet(),gems:new WeakSet()};contacts.set(h,seen);}
    let mobCount=0,gemCount=0;
    const vector = h.direction==='right'?{x:1,y:0}:h.direction==='left'?{x:-1,y:0}:
      h.direction==='down'?{x:0,y:1}:{x:0,y:-1};
    for (const mob of enemies||[]) {
      if (!mob || mob.type==='boss' || !(mob.hp>0) || mob.dying || mob.done || mob.vanish ||
          mob.shield || mob.revealT>0 || mob.invulnerable || mob.untargetable ||
          seen.mobs.has(mob) || !contact(h,mob,Math.max(0,mob.r||18))) continue;
      seen.mobs.add(mob);mobCount++;
      handlers.onMob?.(mob,vector);
    }
    for (const gem of gems||[]) {
      if (!gem || gem.done || seen.gems.has(gem) || !contact(h,gem,0)) continue;
      seen.gems.add(gem);gemCount++;
      handlers.onGem?.(gem,vector);
    }
    return {mobs:mobCount,gems:gemCount};
  }
  // World-space paint rectangles are the same point-radius wake as contact().
  function shadowRects(h) {
    if (!h || !DIRECTIONS.includes(h.direction)) return [];
    return (h.wakeBuildings||h.buildings).map(r=>h.direction==='right'?{...r,x0:r.x1,x1:Math.min(r.x1+h.depth,h.to)}:
      h.direction==='left'?{...r,x0:Math.max(r.x0-h.depth,-h.to),x1:r.x0}:
      h.direction==='down'?{...r,y0:r.y1,y1:Math.min(r.y1+h.depth,h.to)}:
      {...r,y0:Math.max(r.y0-h.depth,-h.to),y1:r.y0}).filter(validRect);
  }
  // Display only centers whose full player disk is protected.
  function safeRects(h,radius=18) {
    return shadowRects(h).map(r=>({x0:r.x0+radius,x1:r.x1-radius,y0:r.y0+radius,y1:r.y1-radius})).filter(validRect);
  }
  // At most one beep per update. Skip stale pulses after a long frame.
  function warningPulse(h) {
    if(h?.phase!=='telegraph')return null;
    const index=h.t>=1.8?2:h.t>=.9?1:0;
    if(index<=(h.beepIndex??-1))return null;
    h.beepIndex=index;return index;
  }
  // Existing safe-lane tide: presentation only. During recovery the crest
  // travels another 280 units while fading; do not mutate h.progress or
  // extend the collision window. End the fade before the next combo cast.
  function tidePresentation(h) {
    const recovering=h.phase==='recovery';
    const duration=Math.min(.8,h.duration>0?h.duration:.8);
    const u=recovering?Math.max(0,Math.min(1,h.t/duration)):0;
    return {front:(h.progress||0)+60+280*u,alpha:1-u,age:recovering?1+h.t:h.t};
  }
  // C4-B5 bands. 50% and 25% belong to the higher band. B1/B2 repeat
  // cooldowns stay 22/28 in every band; only the new dive and the gap
  // between ordinary casts tighten.
  function phaseBand(boss) {
    const forced = boss?.harborPillarBand;
    if (forced === 1 || forced === 2 || forced === 3) return forced;
    const max = boss?.max > 0 ? boss.max : 1400;
    const ratio = (boss?.hp ?? max) / max;
    if (ratio >= 0.5) return 1;
    if (ratio >= 0.25) return 2;
    return 3;
  }
  function cadence(boss) {
    const band = phaseBand(boss);
    return {
      band,
      chase: 22,
      tsunami: 28,
      dive: band <= 1 ? 12 : band === 2 ? 10 : 8,
      attackCd: band <= 1 ? 1.25 : band === 2 ? 1.05 : 0.9,
      speedMul: band <= 1 ? 1.5 : band === 2 ? 1.65 : 1.8
    };
  }
  function nextRandom(boss) {
    if (typeof boss?._harborRng !== 'function') {
      let s = (boss?.harborSeed ?? 0xC4B310) >>> 0;
      boss._harborRng = () => {
        s = (s + 0x6D2B79F5) >>> 0;
        let n = Math.imul(s ^ (s >>> 15), s | 1);
        n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
        return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
      };
    }
    return boss._harborRng();
  }
  function pillarCount(band, random = Math.random) {
    if (band <= 1) return 5;
    const span = 3;
    const base = band === 2 ? 18 : 21;
    return base + Math.min(span - 1, Math.floor(random() * span));
  }
  // Band 1 is untouched. Dense casts do not reserve an artificial safe
  // lane: one central threat plus dispersed, independently wandering circles.
  // The warning markers are the actual future damage centers.
  function planPillars(player,boss,options,random=Math.random){
    const band=phaseBand(boss);
    if(band<=1)return undefined;
    const blocked=options?.escapeBlocked;
    if(!player||typeof blocked!=='function')return null;
    const requested=pillarCount(band,random),warning=1.8,r=35,hitRadius=r+20;
    const vortexes=[];
    function add(x,y,central=false){
      if(blocked(x,y,8)||vortexes.some(v=>Math.hypot(v.x-x,v.y-y)<50))return;
      const a=random()*Math.PI*2;
      vortexes.push({x,y,anchorX:x,anchorY:y,angle:0,r,hitRadius,hit:false,
        motion:'wander',heading:a,rng:(Math.floor(random()*4294967296)>>>0)||1,
        speed:160+random()*80,turnLeft:.12+random()*.24});
    }
    add(player.x,player.y,true);
    // Interleave inner and outer rings so the initial budget covers a wider
    // region, even when coast or buildings block several candidates.
    const rings=[{radius:105,n:7},{radius:260,n:12},{radius:470,n:19}];
    const angleOffset=random()*Math.PI*2;
    for(let i=0;i<19&&vortexes.length<requested;i++){
      for(const ring of rings){
        if(i>=ring.n||vortexes.length>=requested)continue;
        const a=angleOffset+i*2*Math.PI/ring.n+(random()-.5)*.35+ring.radius*.004;
        const dist=ring.radius+(random()-.5)*55;
        add(player.x+Math.cos(a)*dist,player.y+Math.sin(a)*dist);
      }
    }
    if(vortexes.length<requested){
      for(let i=0;i<180&&vortexes.length<requested;i++){
        const a=angleOffset+i*2.3999632297;
        const radius=80+(i%11)*43;
        add(player.x+Math.cos(a)*radius,player.y+Math.sin(a)*radius);
      }
    }
    if(vortexes.length<5)return null;
    // Roughly one third pursue the live player; choose the closest initial
    // columns so this subset actually pressures the player during windup.
    const trackers=[...vortexes].sort((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)-Math.hypot(b.x-player.x,b.y-player.y));
    const trackCount=Math.round(vortexes.length/3);
    for(const v of trackers.slice(0,trackCount)){
      v.motion='track';v.speed=Math.max(120,(options.playerWalkSpeed??230)*.88);
    }
    return {kind:'rainVortex',harborPillars:true,phase:'telegraph',t:0,duration:warning,motionT:0,trackCount,
      x:boss?.x??player.x,y:boss?.y??player.y,
      angle:Math.atan2(player.y-(boss?.y??player.y),player.x-(boss?.x??player.x)),
      vortexes,hit:false,requested,placed:vortexes.length,reduced:vortexes.length!==requested,band};
  }
  function pillarRandom(v){
    let n=v.rng>>>0;n^=n<<13;n^=n>>>17;n^=n<<5;v.rng=n>>>0;
    return v.rng/4294967296;
  }
  function advancePillars(h,blocked,player){
    if(!h?.harborPillars||h.phase!=='telegraph')return;
    const end=Math.min(h.t,h.duration);
    let left=Math.max(0,end-(h.motionT||0));
    while(left>1e-8){
      const dt=Math.min(.05,left);left-=dt;
      for(const v of h.vortexes){
        let dx,dy,step=v.speed*dt;
        if(v.motion==='track'&&Number.isFinite(player?.x)&&Number.isFinite(player?.y)){
          const len=Math.hypot(player.x-v.x,player.y-v.y);
          if(len<1e-6)continue;
          dx=(player.x-v.x)/len;dy=(player.y-v.y)/len;step=Math.min(step,len);
        }else{
          v.turnLeft-=dt;
          if(v.turnLeft<=0){v.heading=pillarRandom(v)*Math.PI*2;v.turnLeft=.16+pillarRandom(v)*.32;v.speed=160+pillarRandom(v)*80;}
          dx=Math.cos(v.heading);dy=Math.sin(v.heading);
        }
        const x=v.x+dx*step,y=v.y+dy*step;
        const free=(nx,ny)=>typeof blocked!=='function'||!blocked(nx,ny,8,v.x,v.y);
        if(free(x,y)){v.x=x;v.y=y;}
        else if(free(x,v.y)){v.x=x;}
        else if(free(v.x,y)){v.y=y;}
        else if(v.motion==='wander'){v.turnLeft=0;}
      }
    }
    h.motionT=end;
  }
  function planDive(boss, player, options = {}) {
    if (!boss || !player || typeof options.escapeBlocked !== 'function') return null;
    const move = cadence(boss);
    const base = Math.max(1, options.playerBaseSpeed ?? 230);
    // The stalk atlas footprint is about 252 × 76 after projection at tilt .60.
    // M6-03-R3: attack ellipse is twice the ORIGINAL attack footprint
    // (189×94.5 -> radius 378 / radiusY 189), not twice the puddle. The same
    // ellipse drives the warn ring, the burst ground footprint and the hit
    // check. The 1.5s burst is presentation only: damage is a single
    // 20-damage check at hitAt, and the boss is vulnerable from burst start.
    // Dodge space: lock-to-hit is warn .65 + hitAt .4 = 1.05s; the shortest
    // escape (vertical, radiusY 189) needs 189/230 ~= 0.82s at base speed.
    const puddleRadius=126, puddleRadiusY=63;
    const radius=189*2, radiusY=94.5*2;
    return {kind: 'harborDive', phase: 'submerge', t: 0, submerge: 0.6, warn: 0.65, burst: 1.5, hitAt: 0.4,
      recover: 0.5, puddleRadius, puddleRadiusY, radius, radiusY, speed: base * move.speedMul, stalkLimit: 4.5,
      x: boss.x, y: boss.y, puddleX: boss.x, puddleY: boss.y, lockX: null, lockY: null,
      r: radius, hit: false, hitChecked: false, band: move.band, lastLegalX:boss.x,lastLegalY:boss.y};
  }
  function movePuddle(h, player, dt, options) {
    const blocked = options.escapeBlocked || (() => false);
    let remain = h.speed * dt;
    while (remain > 0.01) {
      const dx = player.x - h.puddleX, dy = player.y - h.puddleY;
      const distance = Math.hypot(dx, dy);
      if (distance <= 1 || (distance <= 72 && !blocked(h.puddleX,h.puddleY,18))) break;
      const hop = Math.min(8, remain, distance);
      const nx = h.puddleX + dx / distance * hop, ny = h.puddleY + dy / distance * hop;
      // Submerged water passes under houses; the surfaced body must not.
      const b=options.bounds;
      if(b&&(nx<b.minX+18||nx>b.maxX-18||ny<b.minY+18||ny>b.maxY-18))break;
      h.puddleX=nx;h.puddleY=ny;
      if(!blocked(nx,ny,18)){h.lastLegalX=nx;h.lastLegalY=ny;}
      remain -= hop;
    }
  }
  function stepDive(h, boss, player, dt, options = {}) {
    const out = {hit: null, finished: false, invulnerable: false};
    if (!h || h.kind !== 'harborDive') return out;
    // M6-03-R2: only submerged stalk/warn is invulnerable. The 1.5s burst is
    // an emergence presentation, so the boss can be hit while it rises.
    const hidden = () => ['stalk', 'warn'].includes(h.phase);
    if (!(dt > 0) || options.paused) {
      out.invulnerable = hidden();
      return out;
    }
    let left = dt;
    while (left > 0 && h.phase !== 'done') {
      if (h.phase === 'submerge') {
        const use = Math.min(left, h.submerge - h.t);
        h.t += use; left -= use;
        if (h.t >= h.submerge - 1e-9) { h.phase = 'stalk'; h.t = 0; }
      } else if (h.phase === 'stalk') {
        const use = Math.min(left, 1 / 30);
        movePuddle(h, player, use, options);
        h.t += use; left -= use;
        const blocked=options.escapeBlocked||(()=>false);
        const arrived=Math.hypot(player.x-h.puddleX,player.y-h.puddleY)<=72;
        if((arrived&&!blocked(h.puddleX,h.puddleY,18))||h.t>=h.stalkLimit){
          let x=h.puddleX,y=h.puddleY;
          if(blocked(x,y,18)){
            let best=null;
            for(const r of [24,48,72,96,144,192])for(let i=0;i<16;i++){
              const a=i*Math.PI/8,q={x:x+r*Math.cos(a),y:y+r*Math.sin(a)};
              if(!blocked(q.x,q.y,18)&&(!best||Math.hypot(q.x-player.x,q.y-player.y)<best.d))best={...q,d:Math.hypot(q.x-player.x,q.y-player.y)};
            }
            x=best?.x??h.lastLegalX;y=best?.y??h.lastLegalY;
          }
          h.lockX=x;h.lockY=y;
          h.phase='warn';h.t=0;
        }
      } else if (h.phase === 'warn') {
        const use = Math.min(left, h.warn - h.t);
        h.t += use; left -= use;
        if (h.t >= h.warn - 1e-9) { h.phase = 'burst'; h.t = 0; }
      } else if (h.phase === 'burst') {
        // Split the presentation at hitAt so a large dt cannot skip the
        // single damage instant, and a player who enters after hitAt is safe.
        const hitAt = Number.isFinite(h.hitAt) ? h.hitAt : Math.min(h.burst, 0.4);
        while (left > 0 && h.phase === 'burst') {
          const target = !h.hitChecked && h.t < hitAt ? hitAt : h.burst;
          const use = Math.min(left, Math.max(0, target - h.t));
          if (use <= 0) break;
          h.t += use; left -= use;
          if (!h.hitChecked && h.t >= hitAt - 1e-9) {
            h.hitChecked = true;
            const dx=(player.x-h.lockX)/h.radius, dy=(player.y-h.lockY)/h.radiusY;
            if (dx*dx+dy*dy <= 1) {
              h.hit = true;
              out.hit = {damage: 20, kind: 'harborDive', x: h.lockX, y: h.lockY};
            }
          }
          if (h.t >= h.burst - 1e-9) { h.phase = 'recovery'; h.t = 0; }
        }
      } else {
        const use = Math.min(left, h.recover - h.t);
        h.t += use; left -= use;
        if (h.t >= h.recover - 1e-9) { h.phase = 'done'; h.t = 0; }
      }
    }
    const x = h.lockX ?? h.puddleX, y = h.lockY ?? h.puddleY;
    h.x = x; h.y = y; h.r = h.radius;
    if (boss && h.phase !== 'submerge') { boss.x = x; boss.y = y; }
    out.finished = h.phase === 'done';
    out.invulnerable = hidden();
    return out;
  }
  function syncDive(boss) {
    if (!boss) return;
    const h = boss.hazard;
    const hidden = h?.kind === 'harborDive' && ['stalk', 'warn'].includes(h.phase);
    boss.invulnerable = hidden;
    boss.untargetable = hidden;
    boss.harborHidden = hidden;
    boss.harborSink = h?.kind === 'harborDive' && h.phase === 'submerge' ? Math.min(1, h.t / (h.submerge || 0.6)) : 0;
  }
  function releaseDive(boss) {
    if (!boss) return;
    boss.invulnerable = false;
    boss.untargetable = false;
    boss.harborHidden = false;
    boss.harborSink = 0;
    if (boss.hazard?.kind === 'harborDive') delete boss.hazard;
  }
  // Earliest due special only. Equal timestamps keep tsunami ahead of chase,
  // matching the previous strict chaseAt < tsunamiAt test.
  function dueSpecials(boss, now, player = null) {
    const move = boss?.harborMove || '';
    if (move === 'pillars' || !boss) return [];
    const rows = [];
    if ((!move || move === 'chase') && now >= (boss.harborChaseAt ?? Infinity)) rows.push(['chase', boss.harborChaseAt]);
    if ((!move || move === 'tsunami') && now >= (boss.harborTsunamiAt ?? Infinity)) rows.push(['tsunami', boss.harborTsunamiAt]);
    if ((!move || move === 'dive') && now >= (boss.harborDiveAt ?? Infinity)) rows.push(['dive', boss.harborDiveAt]);
    // A retreat opens an early dive opportunity, but never interrupts a
    // cast or bypasses the short post-dive recovery cooldown.
    if((!move||move==='dive')&&player&&Math.hypot(player.x-boss.x,player.y-boss.y)>=260&&
        now>=(boss.harborDiveReadyAt??Infinity)){
      return ['dive',...rows.filter(r=>r[0]!=='dive').map(r=>r[0])];
    }
    const rank = {tsunami: 0, chase: 1, dive: 2};
    rows.sort((a, b) => a[1] - b[1] || rank[a[0]] - rank[b[0]]);
    return rows.map(row => row[0]);
  }
  // Partition an axis-aligned wave into nonoverlapping UV crops with exactly
  // the Canvas feather bands. Bounded complexity: use the original painter
  // when the number of shelter rectangles becomes unusually large.
  function cropBands(strip,cutouts) {
    const {x0,x1,y0,y1}=strip;
    const cuts=cutouts.filter(r=>r.x1+24>x0&&r.x0-24<x1&&r.y1+24>y0&&r.y0-24<y1);
    if(cuts.length>12)return null;
    const stops=[0,6,12,18,24];
    const breaks=(a,b,lo,hi)=>[...new Set([lo,hi,...cuts.flatMap(r=>stops.flatMap(p=>[r[a]-p,r[b]+p])).filter(v=>v>lo&&v<hi)])].sort((a,b)=>a-b);
    const xs=breaks('x0','x1',x0,x1),ys=breaks('y0','y1',y0,y1);
    if(xs.length*ys.length>4096)return null;
    const result=[];
    for(let j=0;j<ys.length-1;j++){
      const y=(ys[j]+ys[j+1])/2;
      let previous=null;
      for(let i=0;i<xs.length-1;i++){
        const x=(xs[i]+xs[i+1])/2;
        const distance=Math.min(Infinity,...cuts.map(r=>Math.max(r.x0-x,x-r.x1,r.y0-y,y-r.y1,0)));
        const alpha=distance===0?0:distance<=6?.18:distance<=12?.42:distance<=18?.67:distance<=24?.87:1;
        if(!alpha){previous=null;continue;}
        if(previous&&previous.alpha===alpha)previous.x1=xs[i+1];
        else {previous={x0:xs[i],x1:xs[i+1],y0:ys[j],y1:ys[j+1],alpha};result.push(previous);}
      }
    }
    return result.length<=256?result:null;
  }
  const api = {DIRECTIONS,axes,shelter,create,contact,plan,advance,sweepEntities,shadowRects,safeRects,warningPulse,tidePresentation,planChase,harborKnock,cropBands,
    phaseBand,cadence,nextRandom,pillarCount,planPillars,advancePillars,planDive,stepDive,syncDive,releaseDive,dueSpecials};
  root.HARBOR_TSUNAMI = api;
  if (typeof module !== 'undefined' && module.exports) module.exports=api;
})();
