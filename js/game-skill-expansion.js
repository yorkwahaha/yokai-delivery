"use strict";

const YOKAI_SKILL_EXPANSION = (() => {
  const cards = {}, upgrades = {}, mutations = {}, releases = {};
  function define(id, zh, jp, category, stage, levels, variants) {
    cards[id] = {id, zh, jp, category, desc:levels[0], type:"active", ic:zh.slice(-1)};
    upgrades[id] = levels;
    releases[id] = Object.freeze({stage, published:true});
    for (const [key,n,s,d] of variants) {
      const variant = "mut_" + id + "_" + key;
      mutations[variant] = {id:variant, skillId:id, skillIds:[id], n, s, d,
        cat:"【 "+category+"變異 】", levelText:"◆ 變異",
        requirementText:"持有"+zh, limitText:"每種限一次；此技能最多 2 種變異", inPool:true};
    }
  }

  define("hamaya","破魔・神弓","はま・しんきゅう","遠距狙擊","bamboo-maze",[
    "凝出靈弓蓄弦，優先射向可受傷的首領。",
    "破魔箭傷害與索敵距離提高。",
    "沒有首領時，優先瞄準重甲、精英及遠程妖怪。",
    "縮短蓄弦，主箭最多貫穿兩隻。",
    "覺醒・蒼雷破魔矢。聚氣後射出高速巨箭，沿寬幅直線貫穿妖怪，存活小怪震向兩側。"
  ],[
    ["distance","百步穿楊","ひゃっぽせんよう","索敵及射程 +20%。至少 310 px 的命中傷害 +15%。"],
    ["armor","破鎧神矢","はがいしんし","對首領傷害 +20%，對重甲／精英傷害 +30%。"],
    ["twin","雙弦追射","そうげんついしゃ","主箭 0.18 秒後補射一箭，造成 45% 傷害。"],
    ["quick","疾弦速射","しつげんそくしゃ","蓄力縮短 30%，基礎冷卻縮短 16%。"]
  ]);
  define("ice_ball","冰魄・妖毬","ひょうはく・ようきゅう","撞擊彈跳","snow-temple",[
    "發射冰晶妖毬，最多撞擊兩隻不同妖怪。",
    "提高撞擊傷害，每毬最多撞擊三隻。",
    "提高首發射程及下一目標搜尋距離。",
    "同時釋出兩顆妖毬，副毬造成 55% 傷害。",
    "紫晶三毬。三方向同時踢出，每毬最多五撞，終點散射冰晶。"
  ],[
    ["chain","連珠躍擊","れんじゅやくげき","每顆妖毬最多再撞擊兩隻不同妖怪（Lv5 每毬七撞）。"],
    ["weight","寒玉重擊","かんぎょくじゅうげき","妖毬撞擊傷害 +24%。"],
    ["shards","冰華散碎","ひょうかさんさい","Lv1–4 終點散射兩枚小冰晶。Lv5 增至七枚，範圍與傷害提高。"],
    ["speed","疾轉飛毬","しってんひきゅう","妖毬飛行速度 +25%，基礎冷卻縮短 15%。"]
  ]);
  define("spider_silk","絡新婦・妖絲","じょろうぐも・ようし","束縛切割","hyakki-kyoto",[
    "命中即傷害，受縛者每半秒再受傷。小怪減速 50%，有第二端點才結線。穿線受傷，死亡留下殘絲。",
    "延長束縛，提高初次、持續與切割傷害。小怪減速 53%。",
    "最多三個端點，從不同方向切割怪群。小怪減速 56%。",
    "擴大索敵與最大線長。普通端點減速 60%。",
    "百絲封界。最多六端點、十五條絲線，小怪減速 65%。期限到時整網收束切割。"
  ],[
    ["bind","黏絲縛足","ねんしばくそく","普通端點額外減速 14 個百分點。"],
    ["range","千絲延界","せんしえんかい","妖絲最大線長 +25%。"],
    ["blade","鋒絲斷魂","ほうしだんこん","初縛、持續、穿線、收束與回斬傷害 +25%。"],
    ["return","斷絲回斬","だんしかいざん","結束時追加 55% 基礎切割。Lv1–4 回斬也命中有效綁定端點。"]
  ]);
  define("wind_hole","冥風・風穴","めいふう・かざあな","吸引聚怪","spirit-ferry",[
    "在安全位置打開短暫風穴，拉近普通妖怪，結束時爆發。",
    "提高吸引範圍與風壓傷害。",
    "延長風穴存續時間。",
    "提高吸力與可拖動妖怪數量。",
    "冥界吞風。一大兩小風穴高速旋轉、短距離移動，最後壓縮爆發。"
  ],[
    ["range","風界擴張","ふうかいかくちょう","風穴半徑 +20%。"],
    ["linger","冥風長息","めいふうちょうそく","主風穴多維持 0.65 秒。"],
    ["burst","逆風裂體","ぎゃくふうれったい","主穴與次穴的最終爆發傷害 +28%。"],
    ["twin","二重風穴","にじゅうかざあな","主穴結束後在安全終點生成一次小風穴（Lv5 仍只追加一次）。"]
  ]);

  const tables = {
    hamaya: [
      [5.6,2.85,.42,410,1], [7.1,2.75,.42,460,1], [8.7,2.65,.40,490,1],
      [10.4,2.55,.29,520,2], [12.8,2.45,.55,760,Infinity]
    ],
    ice_ball: [
      [3.9,3.2,335,145,2,1], [4.8,3.1,355,158,3,1], [5.8,3,375,200,3,1],
      [6.8,2.9,395,215,3,2], [7.9,2.8,420,300,5,3]
    ],
    spider_silk: [
      [2.1,5.6,2.2,270,175,2,.50,72,.80,.38],
      [2.7,5.4,2.6,290,190,2,.53,72,.84,.40],
      [3.3,5.3,2.8,310,205,3,.56,76,.88,.42],
      [4,5.1,3,335,235,3,.60,80,.92,.44],
      [4.8,5,3.2,500,380,6,.65,88,1,.50]
    ],
    wind_hole: [
      [3.8,6.6,1.4,320,105,80,5,8], [4.8,6.4,1.6,340,125,95,7,10],
      [5.9,6.2,2.1,360,140,110,9,12], [7.1,6,2.3,380,155,145,12,15],
      [8.6,5.8,2.6,405,182,170,16,18]
    ]
  };
  const ids = ["hamaya","spider_silk","ice_ball","wind_hole"];
  function lab(host) {
    return host?.DEV_MODE?.isDevMode?.(host.location) === true &&
      !host.DEV_MODE.isFusionLab?.(host.location) &&
      new URLSearchParams(host.location.search).get("skillLab")==="expansion";
  }
  function catalogIds(host) { return ids.filter(id=>releases[id].published || lab(host)); }
  function guidedDraft(host) {
    return lab(host) && new URLSearchParams(host.location.search).get("draft") === "guided";
  }
  function randomFor(seed) {
    let value=seed>>>0;
    return () => {
      value=(Math.imul(1664525,value)+1013904223)>>>0;
      return value / 4294967296;
    };
  }
  function spec(id, level, {damage = 1, rate = 0, reach = 1, mutations: owned = []} = {}) {
    const row = tables[id]?.[level - 1];
    if (!row) return null;
    const has = key => owned.includes("mut_" + id + "_" + key);
    const awakened = level === 5;
    if (id === "hamaya") {
      const [coefficient, cooldown, charge, range, hits] = row;
      return {level, awakened, damage: coefficient * damage,
        cooldown:Math.max(1.35, cooldown * (has("quick") ? .84 : 1) - rate * .10),
        charge:charge * (has("quick") ? .70 : 1),
        range:Math.round(range * reach * (has("distance") ? 1.20 : 1)),
        hits, speed:awakened?2200:920, radius:awakened?60:10,
        knockDistance:awakened?260:0,
        boss:1.10 * (has("armor") ? 1.20 : 1), armor:has("armor") ? 1.30 : 1,
        distant:has("distance") ? 1.15 : 1, follow:has("twin")};
    }
    if (id==="spider_silk") {
      const [coefficient,cooldown,life,range,length,count,slow,minLength,bind,tick]=row;
      const cutDamage=coefficient*damage*(has("blade") ? 1.25 : 1);
      return {level,awakened,damage:cutDamage,bindDamage:cutDamage*bind,tickDamage:cutDamage*tick,
        cooldown:Math.max(3.8,cooldown-rate*.08), life, range, count, minLength,
        length:length*(has("range") ? 1.25 : 1), slow:slow+(has("bind") ? .14 : 0),
        boss:.85, backcut:has("return") ? .55 : 0};
    }
    if (id==="wind_hole") {
      const [coefficient,cooldown,life,range,radius,power,pullCap,hitCap]=row;
      return {level,awakened,damage:coefficient*damage*(has("burst") ? 1.28 : 1),
        cooldown:Math.max(4.4,cooldown-rate*.08), life:life+(has("linger") ? .65 : 0), range,
        radius:radius*(has("range") ? 1.20 : 1), power,pullCap,hitCap,boss:.75,twin:has("twin"),
        count:awakened?3:1, drift:awakened?52:0, spinRate:[1.45,1.45,2.4,3.5,6.5][level-1]};
    }
    const [coefficient, cooldown, range, bounce, hits, count] = row;
    const shards = has("shards");
    return {level, awakened, damage:coefficient * damage,
      cooldown:Math.max(1.65, cooldown * (has("speed") ? .85 : 1) - rate * .10),
      range:Math.round(range * reach), bounce, hits:hits + (has("chain") ? 2 : 0),
      count, radius:14, speed:(awakened ? 620 : 540) * (has("speed") ? 1.25 : 1),
      life:awakened ? 4.8 : 2.35,
      fieldRadius:awakened ? 650 : 0, launchDistance:awakened ? 105 : 0,
      boss:.90, impact:has("weight") ? 1.24 : 1,
      shards:awakened ? (shards ? 7 : 5) : shards ? 2 : 0,
      shardRange:awakened ? (shards ? 115 : 95) : 70,
      shardDamage:awakened ? (shards ? .42 : .32) : .20};
  }

  const valid = enemy => enemy.hp > 0 && !enemy.dying && !enemy.shield && !enemy.vanish && !enemy.done;
  const armored = e => e.type === "tank" || !!(e.elite || e.isElite);
  const gap = (a,b) => (a.x-b.x)**2 + (a.y-b.y)**2;
  const cellSize = 128;
  const queryLimit = 96;
  function createGrid() {
    const rows = new Map(), members = new Set(), bosses = [];
    function clear() { rows.clear(); members.clear(); bosses.length = 0; }
    function rebuild(enemies) {
      clear();
      for (const e of enemies) {
        if (!valid(e)) continue;
        members.add(e);
        if (e.type === "boss") {
          if (bosses.length < 8) bosses.push(e);
          continue;
        }
        const x = Math.floor(e.x / cellSize), y = Math.floor(e.y / cellSize);
        let columns = rows.get(y);
        if (!columns) rows.set(y, columns = new Map());
        let cell = columns.get(x);
        if (!cell) columns.set(x, cell = []);
        cell.push(e);
      }
    }
    function visit(x0,y0,x1,y1,each, limit = queryLimit) {
      let remaining = limit;
      for (const e of bosses) if (valid(e) && e.x >= x0 && e.x <= x1 && e.y >= y0 && e.y <= y1) {
        each(e);
        if (--remaining === 0) return;
      }
      // Start at the center so a full cell at the edge cannot starve near targets.
      const left = Math.floor(x0 / cellSize), right = Math.floor(x1 / cellSize);
      const top = Math.floor(y0 / cellSize), bottom = Math.floor(y1 / cellSize);
      const cx = Math.floor((x0+x1) / (2*cellSize)), cy = Math.floor((y0+y1) / (2*cellSize));
      const rings = Math.max(right-cx,cx-left,bottom-cy,cy-top);
      for (let r = 0; r <= rings; r++) {
        for (let y = Math.max(top, cy-r); y <= Math.min(bottom, cy+r); y++) {
          const columns = rows.get(y);
          if (!columns) continue;
          for (let x = Math.max(left, cx-r); x <= Math.min(right, cx+r); x++) {
            if (Math.max(Math.abs(x-cx),Math.abs(y-cy)) !== r) continue;
            const cell = columns.get(x);
            if (!cell) continue;
            for (const e of cell) {
              if (valid(e) && e.x >= x0 && e.x <= x1 && e.y >= y0 && e.y <= y1) {
                each(e);
                if (--remaining === 0) return;
              }
            }
          }
        }
      }
    }
    function circle(point,r,each,limit) {
      visit(point.x-r,point.y-r,point.x+r,point.y+r,e=>{
        const distance = gap(point,e);
        if (distance <= r*r) each(e,distance);
      },limit);
    }
    function nearest(point,r,accept = () => true,priority = () => 0) {
      let winner, best = Infinity, bestRank = Infinity;
      circle(point,r,(e,distance)=>{
        if (!accept(e)) return;
        const rank = priority(e,distance);
        if (rank < bestRank || (rank === bestRank && distance < best)) {
          winner=e; best=distance; bestRank=rank;
        }
      });
      return winner;
    }
    return {rebuild,clear,visit,circle,nearest,has:e=>!!e && members.has(e) && valid(e)};
  }

  // First entry into the target's circle, expressed as a fraction of the sweep.
  function contact(ax,ay,bx,by,point,radius) {
    const dx=bx-ax, dy=by-ay, px=ax-point.x, py=ay-point.y;
    const c=px*px+py*py-radius*radius;
    if (c <= 0) return 0;
    const a=dx*dx+dy*dy;
    const b=px*dx+py*dy, discriminant=b*b-a*c;
    if (!a || discriminant < 0) return Infinity;
    const t=(-b-Math.sqrt(discriminant))/a;
    return t >= 0 && t <= 1 ? t : Infinity;
  }

  function closeSegments(a,b,c,d,radius) {
    const bx=b.x-a.x, by=b.y-a.y, dx=d.x-c.x, dy=d.y-c.y;
    const det=bx*dy-by*dx;
    if (det) {
      const x=c.x-a.x, y=c.y-a.y;
      const t=(x*dy-y*dx)/det, u=(x*by-y*bx)/det;
      if (t>=0 && t<=1 && u>=0 && u<=1) return true;
    }
    return contact(a.x,a.y,b.x,b.y,c,radius)!==Infinity ||
      contact(a.x,a.y,b.x,b.y,d,radius)!==Infinity ||
      contact(c.x,c.y,d.x,d.y,a,radius)!==Infinity ||
      contact(c.x,c.y,d.x,d.y,b,radius)!==Infinity;
  }

  const position = ({x,y}) => ({x,y});
  const silkTickInterval = .50;
  const silkCutRadius = 13;
  const silkDamage = (amount, enemy, spec) => amount * (enemy.type==="boss" ? spec.boss : 1);

  function crossesSilk(previous,e,{a,b,lastA,lastB}) {
    if (gap(a,lastA)+gap(b,lastB)===0) return closeSegments(previous,e,a,b,silkCutRadius);
    if (closeSegments(previous,previous,lastA,lastB,silkCutRadius) ||
        closeSegments(e,e,a,b,silkCutRadius)) return true;

    // In the moving frame of endpoint A, both the enemy and the segment
    // direction are linear in time. Their cross product is quadratic.
    const px=previous.x-lastA.x, py=previous.y-lastA.y;
    const dx=e.x-a.x-px, dy=e.y-a.y-py;
    const sx=lastB.x-lastA.x, sy=lastB.y-lastA.y;
    const vx=b.x-a.x-sx, vy=b.y-a.y-sy;
    const quadratic=dx*vy-dy*vx, linear=px*vy-py*vx+dx*sy-dy*sx, constant=px*sy-py*sx;
    function touches(t) {
      if (!(t>=0 && t<=1)) return false;
      const x=px+dx*t, y=py+dy*t, u=sx+vx*t, v=sy+vy*t;
      const along=Math.max(0,Math.min(1,(x*u+y*v)/(u*u+v*v || 1)));
      return (x-along*u)**2+(y-along*v)**2<=silkCutRadius**2;
    }
    if (contact(px,py,px+dx,py+dy,{x:0,y:0},silkCutRadius)!==Infinity ||
        contact(px-sx,py-sy,px+dx-sx-vx,py+dy-sy-vy,{x:0,y:0},silkCutRadius)!==Infinity) return true;
    if (Math.abs(quadratic)<1e-8) return touches(-constant/linear);
    const middle=-linear/(2*quadratic), discriminant=linear*linear-4*quadratic*constant;
    if (discriminant<0) return touches(middle);
    const offset=Math.sqrt(discriminant)/(2*quadratic);
    return touches(middle-offset) || touches(middle+offset) || touches(middle);
  }

  const eligibleForPull = e => valid(e) && e.type!=="boss" && !e.displacementImmune &&
    !e.knockbackImmune && !(e.freezeT>0) && !e.knockQueue?.length && !e.bambooRush &&
    !e.revealT && (!e.hazard || e.hazard.phase==="recover");
  const windResistant = e => armored(e) || e.type==="shiome";

  function create() {
    const grid=createGrid();
    const cooldowns=Object.fromEntries(ids.map(id=>[id,0]));
    let arrows=[], bowTrail=null, balls=[], shards=[], flashes=[], bow=null, follow=null, web=null, winds=[];
    let trails=[], cutSerial=0;
    const ribbons=new Map(), cutMarks=new Map(), labelSlots=new Set();
    let clock=0, webSlowUntil=new WeakMap();
    const clear = () => {
      trails=[]; ribbons.clear(); cutMarks.clear(); labelSlots.clear(); cutSerial=0; clock=0; webSlowUntil=new WeakMap();
      arrows=[]; bowTrail=null; balls=[]; shards=[]; flashes=[]; bow=null; follow=null; web=null; winds=[]; grid.clear();
    };
    function reset() {
      clear();
      for (const id of ids) cooldowns[id]=0;
    }
    function flash(id,event,x,y,extra={}) {
      if (flashes.length >= 16) flashes.shift();
      flashes.push({id,event,x,y,time:.26,...extra});
    }
    function damage(env,enemy,amount,critEligible,feedback,skillId) {
      const crit=critEligible && env.crit?.();
      return env.hit(enemy,amount*(crit ? crit.mult : 1),!!crit?.isCrit,feedback,skillId);
    }
    function bowTarget(origin, s) {
      return grid.nearest(origin,s.range,undefined,(e,d)=>{
        if (e.type === "boss") return 0;
        if (s.level < 3) return 1;
        if (armored(e)) return 1;
        if (d <= 120**2) return 2;
        return ["ranged","thrower","shooter","shiome"].includes(e.type) || e.ranged ? 3 : 4;
      });
    }
    function arrow(env,target,s,secondary) {
      if (arrows.length >= 2) return;
      const origin={x:env.player.x,y:env.player.y};
      const aim=Math.atan2(target.y-origin.y,target.x-origin.x);
      const heavy=!secondary && s.awakened;
      const shot=secondary&&s.awakened?{...s,speed:920,radius:16}:s;
      arrows.push({...origin,id:"hamaya",event:heavy?"awaken":"arrow",
        angle:aim,origin,vx:Math.cos(aim)*shot.speed,vy:Math.sin(aim)*shot.speed,
        travel:heavy?shot.range:shot.range+shot.radius,hits:new Set(),target,s:shot,secondary,
        visualWidth:heavy?380:undefined,foreground:heavy,awakened:heavy});
      if(heavy)bowTrail={id:"hamaya",event:"surge",...origin,angle:aim,length:0,
        time:.26,foreground:true,awakened:true,lift:18};
      env.cue?.("hamaya",heavy?"release_awaken":"release");
    }
    function stepArrows(dt,env) {
      for (const p of arrows) {
        if (!env.running()) break;
        const step=Math.min(dt,p.travel/p.s.speed);
        const x=p.x+p.vx*step, y=p.y+p.vy*step, margin=p.s.radius+34;
        const impacts=[];
        const heavy=!p.secondary && p.s.awakened;
        const collect=e=>{
          if (!valid(e)||p.hits.has(e)) return;
          if (heavy) {
            const along=(e.x-p.origin.x)*Math.cos(p.angle)+(e.y-p.origin.y)*Math.sin(p.angle);
            if(along<0 || along>p.s.range) return;
          }
          const t=contact(p.x,p.y,x,y,e,p.s.radius+(e.type==="boss"?33:17));
          if (t !== Infinity) impacts.push({e,t});
        };
        const left=Math.min(p.x,x)-margin,right=Math.max(p.x,x)+margin;
        const top=Math.min(p.y,y)-margin,bottom=Math.max(p.y,y)+margin;
        // Awakened sweep must never lose contacts to the generic 96-candidate query cap.
        if(heavy){
          for(const e of env.enemies)if(e.x>=left&&e.x<=right&&e.y>=top&&e.y<=bottom)collect(e);
        }else grid.visit(left,top,right,bottom,collect);
        impacts.sort((a,b)=>a.t-b.t);
        const cap=p.secondary ? 1 : p.s.hits;
        for (const {e} of impacts) {
          if (p.hits.size >= cap || !env.running()) break;
          if (heavy && e !== p.target && !p.hits.has(p.target) &&
              p.hits.size === cap-1 && grid.has(p.target) && gap(p.origin,p.target) <= p.s.range**2) continue;
          const primary=heavy && e===p.target;
          const scale=p.secondary ? .45 : primary ? 1.30 : p.hits.size ? .65 : 1;
          const type=e.type==="boss" ? p.s.boss : armored(e) ? p.s.armor : 1;
          const distant=gap(p.origin,e) >= 310**2 ? p.s.distant : 1;
          p.hits.add(e);
          flash(p.id,primary ? "heavy" : "impact",e.x,e.y,heavy?{visualWidth:primary?260:150,foreground:true,lift:16,awakened:true}:{});
          env.cue?.(p.id,heavy ? "heavy" : "impact");
          const hpBefore=e.hp;
          damage(env,e,p.s.damage*scale*type*distant,true,heavy&&!primary?"burst":"direct","hamaya");
          if (heavy && env.reportPierce && e.hp < hpBefore) {
            p.damagedCount=(p.damagedCount || 0)+1;
            if (env.wasWindPulled(e)) p.pulledCount=(p.pulledCount || 0)+1;
          }
          // hurt() returns whether audiovisual contact feedback was emitted,
          // not whether damage landed. Every surviving damaged target must react.
          if(heavy && e.hp<hpBefore && env.running() && eligibleForPull(e)){
            // Push out of the corridor, never through a wall or into a boss animation.
            const ux=Math.cos(p.angle),uy=Math.sin(p.angle);
            const offset=(e.x-p.origin.x)*(-uy)+(e.y-p.origin.y)*ux;
            const side=Math.abs(offset)>1e-6?Math.sign(offset):(p.hits.size%2?1:-1);
            const dx=-uy*side+ux*.28,dy=ux*side+uy*.28;
            env.knock?.(e,p.s.knockDistance,{x:e.x-dx,y:e.y-dy});
          }
        }
        p.x=x; p.y=y;
        if(heavy && bowTrail){
          bowTrail.length=Math.hypot(x-p.origin.x,y-p.origin.y);
          bowTrail.time=.26;
        }
        p.travel=!heavy && p.hits.size >= cap ? 0 : p.travel-p.s.speed*step;
        if (env.reportPierce && !env.running()) p.travel=0;
        if (p.travel<=1e-5 && p.damagedCount>=3) env.reportPierce(p.damagedCount,p.pulledCount || 0);
      }
      arrows=arrows.filter(p=>p.travel>1e-5);
    }
    function bowTick(dt,env,s) {
      const id="hamaya";
      if (follow && (follow.left-=dt) <= 0) {
        const {target,s:shot}=follow; follow=null;
        const aim=grid.has(target) && gap(env.player,target)<=shot.range**2 ? target : bowTarget(env.player,shot);
        if (aim) arrow(env,aim,shot,true);
      }
      if (bow && (bow.left-=dt) <= 0) {
        const {target,s:shot}=bow; bow=null;
        const aim=grid.has(target) && gap(env.player,target)<=shot.range**2 ? target : bowTarget(env.player,shot);
        cooldowns[id]=aim ? shot.cooldown : .20;
        if (aim) {
          arrow(env,aim,shot,false);
          if (shot.follow) follow={left:.18,s:shot,target:aim};
        }
        return;
      }
      if (!bow && cooldowns[id] <= 0) {
        const target=bowTarget(env.player,s);
        if (target) {
          bow={left:s.charge, target, s};
          env.cue?.(id,s.awakened?"draw_awaken":"draw");
        } else cooldowns[id]=.20;
      }
    }

    function throwBalls(env,s) {
      const id="ice_ball";
      const first=grid.nearest(env.player,s.range);
      if (!first) return false;
      const cast={bossImpact:new Set(),bossShatter:new Set()};
      if (s.combatReview?.billiards) {
        const launched=window.DEV_COMBAT_REVIEW.launchBalls(s,env,grid,first);
        balls.push(...launched);
        if (launched.length) env.cue?.(id,"cast");
        return launched.length>0;
      }
      if (s.combatReview) {
        cast.duel=first.type==="boss" && !grid.nearest(first,s.bounce,e=>e!==first);
        if (s.combatReview.finish) cast.finishes=new Set();
      }
      if (s.awakened) {
        const origin=position(env.player);
        const aim=Math.atan2(first.y-origin.y,first.x-origin.x);
        for (let i=0;i<s.count;i++) {
          const angle=aim+i*Math.PI*2/3;
          const x=origin.x+Math.cos(angle)*14, y=origin.y+Math.sin(angle)*14;
          balls.push({x,y,id,event:"ball",target:i===0?first:null,s,cast,origin,
            scale:i===0?1:.55,life:s.life,hits:new Set(),angle,spin:angle,
            launchAngle:angle,launchLeft:i===0 && cast.duel ? Math.min(48,s.launchDistance) : s.launchDistance,
            awakened:true,visualWidth:58});
        }
        flash(id,"cast",origin.x,origin.y,{awakened:true,visualWidth:94});
        env.cue?.(id,"cast");
        return true;
      }
      const second=s.count>1 && grid.nearest(env.player,s.range,e=>e!==first);
      const targets=s.count>1 ? [first,second || first] : [first];
      for (const [i,target] of targets.entries()) {
        const angle=Math.atan2(target.y-env.player.y,target.x-env.player.x);
        // A small offset keeps both trajectories visible even on a shared target.
        const x=env.player.x-i*(Math.sin(angle)*18+Math.cos(angle)*8);
        const y=env.player.y+i*(Math.cos(angle)*18-Math.sin(angle)*8);
        balls.push({x,y,id,event:"ball",target,s,cast,
          scale:i===0 ? 1 : .55, life:s.life, hits:new Set(), angle, spin:angle});
      }
      flash(id,"cast",env.player.x,env.player.y);
      env.cue?.(id,"cast");
      return true;
    }
    const canBounce = (ball,e) => !ball.hits.has(e) &&
      (e.type!=="boss" || !ball.cast.bossImpact.has(e)) &&
      (!ball.origin || gap(ball.origin,e)<=ball.s.fieldRadius**2);
    const inLaunchDirection = (ball,e) =>
      (e.x-ball.origin.x)*Math.cos(ball.launchAngle)+(e.y-ball.origin.y)*Math.sin(ball.launchAngle)>=0;
    function fracture(ball,env) {
      const {s,cast,lastImpact,id}=ball;
      if (!s.shards || !lastImpact || !env.running()) return;
      const {x,y}=lastImpact;
      if (!ball.shatterShown) {
        flash(id,"shatter",x,y,{radius:s.shardRange,awakened:s.awakened});
        env.cue?.(id,"shatter");
      }
      const cap=Math.min(s.shards,14-shards.length);
      const targets=[];
      grid.circle(lastImpact,s.shardRange,(e,d)=>{
        if (e.type==="boss" && cast.bossShatter.has(e)) return;
        targets.push({e,d});
      });
      targets.sort((a,b)=>a.d-b.d);
      for (const {e:target} of targets.slice(0,cap)) {
        if (target.type==="boss") cast.bossShatter.add(target);
        shards.push({x,y,id,event:"shard",target,life:.38,awakened:s.awakened,
          angle:Math.atan2(target.y-y,target.x-x),
          amount:s.damage*s.shardDamage*ball.scale*(target.type==="boss"?s.boss:1)});
      }
    }
    function advance(p,dt,speed) {
      const dx=p.target.x-p.x,dy=p.target.y-p.y;
      const length=Math.hypot(dx,dy);
      if (length) p.angle=Math.atan2(dy,dx);
      const t=Math.min(1,speed*dt/(length || 1));
      return {x:p.x+dx*t,y:p.y+dy*t};
    }
    function iceFollow(ball) {
      const {s,hits}=ball;
      if (hits.size>=s.hits) return null;
      const finishing=s.combatReview && hits.size>=2;
      const threshold=finishing ? s.damage*s.impact*ball.scale*(hits.size===s.hits-1 ? s.combatReview.last : 1.55) : 0;
      return grid.nearest(ball,s.bounce,e=>canBounce(ball,e),
        finishing ? e=>e.type!=="boss" && e.hp<=threshold ? 0 : 1 : undefined);
    }
    function iceEcho(ball,target) {
      const {x,y,s,cast,id}=ball;
      if (!cast.duel || !s.combatReview.echo || cast.bossShatter.has(target) || shards.length>=14 || !grid.has(target)) return;
      cast.bossShatter.add(target);
      shards.push({x,y,id,event:"shard",target,life:.48,delay:.26,echo:true,awakened:s.awakened,
        angle:Math.atan2(target.y-y,target.x-x),amount:s.damage*s.boss*s.combatReview.echo*ball.scale});
    }
    function iceTrail(ball,endX,endY) {
      const {x,y}=ball;
      if (ball.s.combatReview.ribbon) {
        let ribbon=ribbons.get(ball);
        if (!ribbon) {ribbon={runs:[]};ribbons.set(ball,ribbon);}
        const length=Math.hypot(endX-x,endY-y),angle=Math.atan2(endY-y,endX-x);
        if (!length) return;
        const last=ribbon.runs.at(-1);
        if (last && Math.abs(last.angle-angle)<1e-8 && last.endX===x && last.endY===y) {
          last.endX=endX;last.endY=endY;last.length+=length;
        } else ribbon.runs.push({id:"ice_ball",event:"iceTrail",ball,x,y,endX,endY,angle,length,ground:true,ribbon:true});
        ribbon.fade=.14;
        const tilt=window.VIEWPORT?.tiltScale?.() || 1;
        const projected=run=>Math.hypot(run.endX-run.x,(run.endY-run.y)*tilt);
        const diameter=ball.visualWidth*(ball.s.combatReview.inkRibbon ? 244/256 : 1);
        let excess=ribbon.runs.reduce((sum,run)=>sum+projected(run),0)-diameter*5;
        while (excess>1e-7 && ribbon.runs.length) {
          const head=ribbon.runs[0],screenLength=projected(head);
          const cut=Math.min(screenLength,excess),trim=head.length*cut/screenLength;
          head.x+=Math.cos(head.angle)*trim;head.y+=Math.sin(head.angle)*trim;
          head.length-=trim;excess-=cut;
          if (head.length<1e-7) ribbon.runs.shift();
        }
        return;
      }
      if (trails.length>=48) trails.shift();
      trails.push({id:"ice_ball",event:"iceTrail",ball,endX,endY,x,y,ground:true,time:.12,
        angle:Math.atan2(endY-y,endX-x),length:Math.hypot(endX-x,endY-y)});
    }
    function stepBalls(dt,env) {
      for (const p of shards) {
        if (!env.running()) break;
        if (p.delay>0 && (p.delay-=dt)>0) continue;
        p.life-=dt;
        if (p.life<=0 || !grid.has(p.target)) { p.life=0; continue; }
        const end=advance(p,dt,820);
        if (contact(p.x,p.y,end.x,end.y,p.target,11)!==Infinity) {
          p.life=0;
          if (p.echo) {
            const hp=p.target.hp;
            damage(env,p.target,p.amount,false,"burst","ice_ball");
            if (p.target.hp<hp) {
              flash(p.id,"shatter",p.target.x,p.target.y,{radius:46,awakened:p.awakened});
              env.cue?.(p.id,"shatter");
            }
          } else damage(env,p.target,p.amount,true,"direct","ice_ball");
        } else Object.assign(p,end);
      }
      shards=shards.filter(p=>p.life>0);
      for (const p of balls) {
        if (!env.running()) break;
        p.life-=dt;
        if (p.s.combatReview?.billiards) {
          if (p.life>0) window.DEV_COMBAT_REVIEW.rollBall(p,dt,env,grid,contact,(e,amount,origin,budget)=>{
            const hp=e.hp,crit=env.crit?.();
            const requested=Math.min(budget,amount*(crit?.mult ?? 1));
            env.hit(e,requested,!!crit?.isCrit,"direct",p.id);
            if (e.hp>=hp) return false;
            if (e.type!=="boss" && !e.displacementImmune && !e.knockbackImmune)
              env.knock?.(e,windResistant(e) ? 13 : 46,origin);
            return requested;
          },(wall,x=p.x,y=p.y)=>flash(p.id,wall ? "shard" : "impact",x,y,
            {angle:p.angle,visualWidth:wall ? 28 : 42,time:.16}),iceTrail);
          continue;
        }
        p.spin+=dt*8;
        const launching=p.s.awakened && p.launchLeft>0;
        if (p.life>0 && !launching && (!grid.has(p.target) || !canBounce(p,p.target))) {
          const seekingFirst=p.s.awakened && p.hits.size===0;
          p.target=grid.nearest(p,seekingFirst?p.s.range:p.s.bounce,e=>canBounce(p,e),
            seekingFirst?e=>inLaunchDirection(p,e)?0:1:undefined);
        }
        if (p.life<=0 || (!launching && !p.target)) {
          p.life=0;
          fracture(p,env);
          continue;
        }
        let end;
        if (launching) {
          const travel=Math.min(p.launchLeft,p.s.speed*dt);
          p.launchLeft-=travel;
          end={x:p.x+Math.cos(p.launchAngle)*travel,y:p.y+Math.sin(p.launchAngle)*travel};
        } else end=advance(p,dt,p.s.speed);
        const margin=p.s.radius+34;
        let target, time=Infinity;
        grid.visit(Math.min(p.x,end.x)-margin,Math.min(p.y,end.y)-margin,
          Math.max(p.x,end.x)+margin,Math.max(p.y,end.y)+margin,e=>{
            if (!canBounce(p,e) || (launching && !inLaunchDirection(p,e))) return;
            const t=contact(p.x,p.y,end.x,end.y,e,p.s.radius+(e.type==="boss"?33:17));
            if (t<time) { time=t; target=e; }
          });
        if (!target) { Object.assign(p,end); continue; }
        p.x+=(end.x-p.x)*time; p.y+=(end.y-p.y)*time;
        p.lastImpact=position(p);
        p.launchLeft=0;
        p.hits.add(target);
        const boss=target.type==="boss";
        if (boss) p.cast.bossImpact.add(target);
        flash(p.id,"impact",p.x,p.y,{awakened:p.s.awakened});
        env.cue?.(p.id,"impact");
        const review=p.s.combatReview;
        if (review) {
          const next=iceFollow(p);
          const terminal=p.hits.size>=p.s.hits || p.hits.size>=3 && !next;
          const scale=boss ? p.s.boss : window.DEV_COMBAT_REVIEW.iceRebound(p,terminal);
          const hp=target.hp;
          damage(env,target,p.s.damage*p.s.impact*p.scale*scale,true,"direct","ice_ball");
          if (boss && target.hp<hp) iceEcho(p,target);
          if (!boss && target.hp<hp && terminal && review.finish && env.running()) {
            const finish=window.DEV_COMBAT_REVIEW.iceBlast(grid,p,(e,amount)=>{
              const before=e.hp;
              damage(env,e,amount,false,"burst","ice_ball");
              return e.hp<before;
            },env.running);
            if (finish.hits) {
              p.shatterShown=true;
              flash(p.id,"shatter",p.x,p.y,{radius:finish.radius,awakened:p.s.awakened});
              env.cue?.(p.id,"shatter");
            }
          }
          p.target=grid.has(next) ? next : iceFollow(p);
        } else {
          damage(env,target,p.s.damage*p.s.impact*p.scale*(boss?p.s.boss:1),true,"direct","ice_ball");
          p.target=p.hits.size<p.s.hits && grid.nearest(p,p.s.bounce,e=>canBounce(p,e));
        }
        if (!p.target) { p.life=0; fracture(p,env); }
      }
      balls=balls.filter(p=>p.life>0);
    }

    function weave(env,s) {
      const review=s.combatReview;
      if (review?.area) {
        const area=window.DEV_COMBAT_REVIEW.webArea(env,s);
        if (!area) return false;
        web={s,area,age:0,exposure:new WeakMap(),castFrom:position(env.player),actors:env.enemies};
        if (review.silkArt && window.DEV_SILK_D23) {
          web.silkArt=window.DEV_SILK_D23.create({variant:review.silkArt.toUpperCase(),area,
            castFrom:web.castFrom,level:s.level,solids:env.solids,blocked:env.blocked});
        }
        env.cue?.("spider_silk","cast");
        return true;
      }
      const candidates=[];
      grid.circle(env.player,s.range,(enemy,distance)=>{
        if (!review?.fixed || enemy.type==="boss" || enemy.type!=="mis" && !enemy.displacementImmune &&
            !enemy.knockbackImmune && !enemy.bambooRush && !enemy.revealT) candidates.push({enemy,distance});
      },Infinity);
      if (!candidates.length) return false;
      candidates.sort((a,b)=>a.distance-b.distance);
      const nodes=[], edges=[];
      const minGap=s.minLength**2, maxGap=s.length**2;
      const connects=(a,b)=>{
        const distance=gap(a,b);
        return distance>=minGap && distance<=maxGap;
      };
      function bestPeer(active) {
        let best, score=-Infinity;
        for (const {enemy} of candidates) {
          let count=0, alignment=0, closest=Infinity;
          for (const node of active) {
            const distance=gap(node,enemy);
            closest=Math.min(closest,distance);
            if (distance<minGap || distance>maxGap) continue;
            const mx=(enemy.x+node.x)/2-env.player.x, my=(enemy.y+node.y)/2-env.player.y;
            const sideways=Math.abs((enemy.x-node.x)*my-(enemy.y-node.y)*mx) /
              (Math.sqrt(distance)*(Math.hypot(mx,my) || 1));
            alignment=Math.max(alignment,Math.sqrt(distance)/s.length + sideways*.45);
            count++;
          }
          if (!count || closest<minGap) continue;
          const rank=alignment + (s.awakened ? Math.sqrt(closest)/s.length : count*.35);
          if (rank>score) { best=enemy; score=rank; }
        }
        return best;
      }
      function addAnchor(enemy) {
        const anchor={...position(enemy),enemy};
        if (!review) for (const a of nodes) if (connects(a,anchor))
          edges.push({a,b:anchor,lastA:position(a),lastB:position(anchor)});
        nodes.push(anchor);
      }

      // Prefer the nearest target. When it is isolated, skip duplicate
      // positions so a close-packed group cannot consume every search slot.
      let first=candidates[0].enemy, second;
      const seeds=[];
      for (const {enemy:candidate} of candidates) {
        if (seeds.some(seed=>gap(seed,candidate)<minGap)) continue;
        second=bestPeer([candidate]);
        if (second) { first=candidate; break; }
        seeds.push(candidate);
        if (seeds.length===6) break;
      }
      addAnchor(first);
      if (second) addAnchor(second);
      while (nodes.length<s.count && nodes.length>1) {
        const next=bestPeer(nodes);
        if (!next) break;
        addAnchor(next);
      }
      if (review) for (const {a,b} of window.DEV_COMBAT_REVIEW.silkLinks(nodes,connects,review.extraLinks[s.level-3]))
        edges.push({a,b,lastA:position(a),lastB:position(b)});
      const observations=new WeakMap();
      if (edges.length) for (const enemy of env.enemies) if (valid(enemy)) observations.set(enemy,position(enemy));
      web={nodes,edges,s,castFrom:position(env.player),age:0,nextTick:silkTickInterval,count:0,
        observations,lastHits:new WeakMap(),bound:new Map(nodes.map(node=>[node.enemy,node])),echoes:0};
      env.cue?.("spider_silk","cast");
      for (const {enemy} of nodes) {
        if (!env.running()) break;
        if (grid.has(enemy)) damage(env,enemy,silkDamage(s.bindDamage,enemy,s),false,"burst","spider_silk");
      }
      return true;
    }

    function anchorDeath(enemy) {
      const anchor=web?.bound?.get(enemy);
      if (!anchor) return;
      if (!web.s.combatReview?.fixed) Object.assign(anchor,position(enemy));
      anchor.enemy=null;
      web.bound.delete(enemy);
    }

    function silkCollapse(field,env) {
      const {s,nodes,edges,bound}=field, id="spider_silk";
      const review=s.combatReview;
      const solo=nodes.length===1;
      const loneBoss=solo && nodes[0].enemy?.type==="boss";
      const strength=(loneBoss && review ? review.solo : s.awakened ? review?.close ?? 1.75 :
        solo ? 1.25 : review ? .65 : 0)+s.backcut;
      if (review?.fixed) {
        for (const {a,b} of edges) flash(id,"thread",a.x,a.y,{lift:30,awakened:s.awakened,
          collapseThread:true,angle:Math.atan2(b.y-a.y,b.x-a.x),length:Math.sqrt(gap(a,b))});
        if (loneBoss && grid.has(nodes[0].enemy)) damage(env,nodes[0].enemy,
          silkDamage(s.damage*strength,nodes[0].enemy,s),false,"burst",id);
        env.cue?.(id,"collapse");
        return;
      }
      if (!strength) return;
      const center={x:0,y:0};
      for (const node of nodes) { center.x+=node.x/nodes.length; center.y+=node.y/nodes.length; }
      const radius=s.awakened ? 200 : 70;
      if (s.awakened) for (const {a,b} of edges) {
        flash(id,"thread",a.x,a.y,{lift:30,awakened:true,collapseThread:true,
          angle:Math.atan2(b.y-a.y,b.x-a.x),length:Math.sqrt(gap(a,b))});
      }
      flash(id,"collapse",center.x,center.y,{radius,ground:true});
      env.cue?.(id,"collapse");
      let remaining=s.awakened?20:12;
      function cut(e,scale) {
        if (!remaining || !scale || !env.running() || !grid.has(e)) return;
        remaining--;
        damage(env,e,silkDamage(s.damage*scale,e,s),false,"burst","spider_silk");
      }
      for (const e of bound.keys()) cut(e,strength);
      const nearbyScale=!s.awakened && solo ? s.backcut : strength;
      if (!nearbyScale) return;
      if (s.awakened) {
        const minX=Math.min(...nodes.map(n=>n.x))-radius, maxX=Math.max(...nodes.map(n=>n.x))+radius;
        const minY=Math.min(...nodes.map(n=>n.y))-radius, maxY=Math.max(...nodes.map(n=>n.y))+radius;
        grid.visit(minX,minY,maxX,maxY,e=>{
          if (review?.intersections) {
            if (bound.has(e) || !remaining) return;
            let lines=0;
            for (const {a,b} of edges) if (closeSegments(e,e,a,b,58) && ++lines===2) break;
            if (lines || gap(center,e)<=radius**2) cut(e,nearbyScale+(lines===2 ? review.intersections : 0));
            return;
          }
          if (!bound.has(e) && (gap(center,e)<=radius**2 ||
              edges.some(({a,b})=>closeSegments(e,e,a,b,65)))) cut(e,nearbyScale);
        });
      } else grid.circle(center,radius,e=>{ if (!bound.has(e)) cut(e,review ? s.backcut : nearbyScale); });
    }

    function silkCrossings(field,env) {
      const {s,edges,bound,observations,lastHits}=field;
      const review=s.combatReview;
      const hitLimit=s.awakened?48:36;
      if (!edges.length || field.count>=hitLimit) return;
      let minX=Infinity, minY=Infinity, maxX=-Infinity, maxY=-Infinity;
      for (const edge of edges) {
        const {a,b,lastA,lastB}=edge;
        edge.minX=Math.min(a.x,b.x,lastA.x,lastB.x)-silkCutRadius;
        edge.minY=Math.min(a.y,b.y,lastA.y,lastB.y)-silkCutRadius;
        edge.maxX=Math.max(a.x,b.x,lastA.x,lastB.x)+silkCutRadius;
        edge.maxY=Math.max(a.y,b.y,lastA.y,lastB.y)+silkCutRadius;
        minX=Math.min(minX,edge.minX); minY=Math.min(minY,edge.minY);
        maxX=Math.max(maxX,edge.maxX); maxY=Math.max(maxY,edge.maxY);
      }
      // Both ends of a fast movement can be outside the grid query rectangle.
      // Walk the actors once and reject their swept bounds before testing lines.
      for (const e of env.enemies) {
        if (field.count>=hitLimit || !env.running()) break;
        if (!valid(e) || bound.has(e)) continue;
        const previous=observations.get(e);
        const x0=previous?.x ?? e.x, y0=previous?.y ?? e.y;
        if (previous) { previous.x=e.x; previous.y=e.y; }
        else observations.set(e,position(e));
        const left=Math.min(x0,e.x), top=Math.min(y0,e.y), right=Math.max(x0,e.x), bottom=Math.max(y0,e.y);
        if (right<minX || left>maxX || bottom<minY || top>maxY) continue;
        const history=lastHits.get(e);
        if (history && (!review?.fixed && history.count>=2 || field.age-history.age<(review?.interval ?? .60)-1e-7)) continue;
        const start={x:x0,y:y0};
        const crossed=edges.find(edge=>right>=edge.minX && left<=edge.maxX &&
          bottom>=edge.minY && top<=edge.maxY && crossesSilk(start,e,edge));
        if (!crossed) continue;
        if (review) {
          const hp=e.hp;
          const cue=damage(env,e,silkDamage(s.damage*review.cut,e,s),false,"periodic","spider_silk");
          if (!(e.hp<hp)) continue;
          if (review.fixed && e.type!=="boss") webSlowUntil.set(e,{until:clock+review.slowLife,mult:1-review.slow});
          crossed.cutUntil=field.age+.18;
          field.count+=1;
          lastHits.set(e,{age:field.age,count:(history?.count || 0)+1});
          if (cue) {
            flash("spider_silk","cut",e.x,e.y,{lift:30,visualWidth:s.awakened?112:82});
            env.cue?.("spider_silk","cut");
          }
          continue;
        }
        field.count++;
        lastHits.set(e,{age:field.age,count:(history?.count || 0)+1});
        if (damage(env,e,silkDamage(s.damage,e,s),false,"periodic","spider_silk") !== false) {
          flash("spider_silk","cut",e.x,e.y,{lift:30,visualWidth:s.awakened?112:82});
          env.cue?.("spider_silk","cut");
        }
      }
      for (const {a,b,lastA,lastB} of edges) {
        lastA.x=a.x; lastA.y=a.y; lastB.x=b.x; lastB.y=b.y;
      }
    }

    function silkTick(dt,env) {
      const field=web, {s,bound}=field;
      if (field.area) {
        field.actors=env.enemies;
        const lived=Math.min(dt,s.life-field.age),review=window.DEV_COMBAT_REVIEW;
        field.age+=dt;
        let cut=false;
        for (const e of env.enemies) {
          if (!env.running()) break;
          if (!review.targetable(e) || !review.insideWeb(field.area,e)) { field.exposure.delete(e); continue; }
          let exposure=(field.exposure.get(e) || 0)+lived;
          while (exposure+1e-7>=.25 && review.targetable(e) && env.running()) {
            exposure-=.25;
            const hp=e.hp;
            damage(env,e,silkDamage(s.damage*.25*(s.awakened ? 3.2 : 2.4)*(s.combatReview.dpsScale ?? 1),e,s),false,"periodic","spider_silk");
            cut ||= hp>e.hp;
          }
          field.exposure.set(e,Math.max(0,exposure));
        }
        if (cut) env.cue?.("spider_silk","cut");
        if (field.age>=s.life-1e-7) web=null;
        return;
      }
      field.age+=dt;
      for (const [enemy,node] of bound) {
        if (!grid.has(enemy)) anchorDeath(enemy);
        else if (!s.combatReview?.fixed) { node.x=enemy.x; node.y=enemy.y; }
      }
      while (field.nextTick<=field.age+1e-7 && field.nextTick<s.life-1e-7 && env.running()) {
        field.nextTick+=silkTickInterval;
        for (const enemy of bound.keys()) {
          if (!env.running()) break;
          if (grid.has(enemy)) damage(env,enemy,silkDamage(s.tickDamage,enemy,s),false,"periodic","spider_silk");
        }
      }
      const lone=field.nodes.length===1 && field.nodes[0].enemy;
      const echo=s.combatReview?.echo;
      if (echo && lone?.type==="boss" && field.echoes<2 &&
          field.age+1e-7>=.90+field.echoes*.95 && env.running() && grid.has(lone)) {
        field.echoes++;
        const hp=lone.hp;
        damage(env,lone,silkDamage(s.damage*echo,lone,s),false,"burst","spider_silk");
        if (lone.hp<hp) flash("spider_silk","cut",lone.x,lone.y,{lift:42,visualWidth:104});
      }
      silkCrossings(field,env);
      if (field.age>=s.life-1e-7 && env.running()) {
        web=null;
        silkCollapse(field,env);
      }
    }

    const safeCenter = (point,env) => gap(point,env.player)>=110**2 && !env.blocked(point.x,point.y,25);
    function openWind(env,s) {
      const centers=[];
      grid.circle(env.player,s.range,e=>{
        if (centers.length>=8) return;
        const point=position(e);
        if (safeCenter(point,env)) centers.push(point);
      },48);
      if (!centers.length) {
        // A close target can still anchor a blast just beyond the courier's safe radius.
        const target=grid.nearest(env.player,s.range);
        if (!target) return false;
        const direction=Math.atan2(target.y-env.player.y,target.x-env.player.x);
        for (const offset of [0,-.55,.55]) {
          const angle=direction+offset;
          const point={x:env.player.x+Math.cos(angle)*112,y:env.player.y+Math.sin(angle)*112};
          if (gap(point,target)<=s.radius**2 && safeCenter(point,env)) centers.push(point);
        }
      }
      let chosen, best=-1;
      for (const center of centers) {
        let score=0;
        grid.circle(center,s.radius,e=>{ score+=eligibleForPull(e) ? 2 : 1; },24);
        if (score>best) { best=score; chosen=center; }
      }
      if (!chosen) return false;
      const random=env.random || Math.random;
      const cast={bossHits:new Set()};
      const makeField=(point,settings,role)=>({
        ...position(point),origin:position(point),s:settings,role,cast,left:settings.life,
        sample:0,affected:new Set(),heading:settings.drift?random()*Math.PI*2:0,
        spin:settings.drift?random()*Math.PI*2:settings.life*1.45
      });
      if (s.awakened) {
        // Keep the large vortex near the best enemy cluster but vary its
        // center on every cast, within the original targeting range.
        const angle=random()*Math.PI*2, offset=24+random()*36;
        const point={x:chosen.x+Math.cos(angle)*offset,y:chosen.y+Math.sin(angle)*offset};
        if (gap(point,env.player)<=s.range**2 && safeCenter(point,env)) chosen=point;
      }
      winds=[makeField(chosen,s,"main")];
      if (s.awakened) {
        const small={...s,twin:false,damage:s.damage*(s.combatReview?.cluster ? .75 : .50),radius:s.radius*.58,
          power:s.power*.72,pullCap:Math.floor(s.pullCap/2),hitCap:Math.floor(s.hitCap/2),
          drift:70,spinRate:8.5};
        // Randomized safe centers, distributed around the player instead of
        // stacking at the same enemy. Bounded search for narrow streets.
        for (let i=0;i<2;i++) {
          const phase=random()*Math.PI*2, radial=random();
          let point, bestSite=-1, legalSites=0;
          if (s.combatReview?.cluster) point=window.DEV_COMBAT_REVIEW.smallSite(env,grid,winds,small,safeCenter);
          const hasCluster=!!point;
          for (let attempt=0;!hasCluster && attempt<24;attempt++) {
            const angle=phase+attempt*Math.PI*(3-Math.sqrt(5));
            const radius=attempt<12?155+radial*(s.range-155):112+(attempt%3)*45;
            const candidate={x:env.player.x+Math.cos(angle)*radius,y:env.player.y+Math.sin(angle)*radius};
            if (safeCenter(candidate,env) && winds.every(f=>gap(f,candidate)>=100**2)) {
              if (s.combatReview?.hold) {
                const score=window.DEV_COMBAT_REVIEW.windSiteScore(grid,candidate,small.radius,winds,eligibleForPull,windResistant);
                if (score>bestSite) { point=candidate; bestSite=score; }
                if (++legalSites===6) break;
                continue;
              }
              point=candidate;break;
            }
          }
          if (!point) {
            point=centers.find(c=>safeCenter(c,env)&&winds.every(f=>gap(f,c)>=70**2));
          }
          if (!point && s.combatReview?.hold) {
            // A second legal street pocket may be close to another well.
            for (let n=0;n<24;n++) {
              const angle=phase+n*Math.PI/6, radius=n<12 ? 118 : 158;
              const candidate={x:env.player.x+Math.cos(angle)*radius,y:env.player.y+Math.sin(angle)*radius};
              if (safeCenter(candidate,env) && winds.every(f=>gap(f,candidate)>=42**2)) { point=candidate; break; }
            }
          }
          // In a genuinely confined corridor keep only legal fields.
          if (point) winds.push(makeField(point,small,"small"));
        }
      }
      if (s.combatReview?.cluster) cast.fields=winds;
      env.cue?.("wind_hole","open");
      if (s.combatReview?.cuts) for (const field of winds) sliceWind(field,env);
      return true;
    }
    function sliceWind(field,env) {
      window.DEV_COMBAT_REVIEW.cutWind(grid,field,env,(e,amount)=>{
        const hp=e.hp;
        const labels=field.s.combatReview.cutLabels;
        damage(env,e,amount,false,labels ? "windSlice" : "periodic","wind_hole");
        if (e.hp>=hp) return;
        if (labels) {
          if (field.s.combatReview.localLabels) {
            const phase=++cutSerial*2.3999632297;
            cutMarks.set(e,{dx:Math.cos(phase)*7,dy:-22+Math.sin(phase)*6,angle:field.spin,
              value:String(Number(Math.min(hp,hp-e.hp).toFixed(2))),local:true,expires:clock+.15});
            return;
          }
          const previous=cutMarks.get(e);
          if (previous) labelSlots.delete(previous.slot);
          const mark=window.DEV_COMBAT_REVIEW.cutMark(e,Math.min(hp,hp-e.hp),labelSlots);
          labelSlots.add(mark.slot);
          cutMarks.set(e,{...mark,angle:field.spin,expires:clock+.20});
        } else flash("wind_hole","slice",e.x,e.y,{angle:field.spin,visualWidth:40,time:.13});
      });
    }
    function driftWind(field,dt,env) {
      const {s}=field;
      if (!s.drift) return;
      const count=Math.max(1,Math.ceil(s.drift*dt/8));
      const step=s.drift*dt/count;
      field.heading+=dt*.48;
      for(let i=0;i<count;i++) {
        let moved=false;
        for(const turn of [0,Math.PI/2,-Math.PI/2,Math.PI]) {
          const angle=field.heading+turn;
          const next={x:field.x+Math.cos(angle)*step,y:field.y+Math.sin(angle)*step};
          if (gap(next,field.origin)>190**2 || !safeCenter(next,env)) continue;
          field.x=next.x;field.y=next.y;field.heading=angle;moved=true;break;
        }
        if(!moved)break;
      }
    }
    function windTick(dt,env) {
      const id="wind_hole", next=[];
      let burst=false,compress=false,suction=false,opened=false;
      for (const field of winds) {
        if (!env.running()) break;
        const {s}=field;
        field.left-=dt;
        if (field.left<=1e-7) {
          if (!s.combatReview?.cuts) {
            flash(id,"burst",field.x,field.y,{radius:s.radius,ground:true});
            burst=true;
            if (s.combatReview?.hold) {
              window.DEV_COMBAT_REVIEW.windBurst(grid,field,(e,scale)=>{
                damage(env,e,s.damage*scale*(e.type==="boss" ? s.boss : 1),false,"burst",id);
              },env.running);
            } else {
              let remaining=s.hitCap;
              grid.circle(field,s.radius,e=>{
                if (!remaining || !env.running()) return;
                // A boss cannot take stacked simultaneous primary bursts.
                if (e.type==="boss" && field.cast.bossHits.has(e)) return;
                if (e.type==="boss") field.cast.bossHits.add(e);
                remaining--;
                damage(env,e,s.damage*(e.type==="boss" ? s.boss : 1),false,"burst","wind_hole");
              });
            }
          }
          if (s.twin && field.role==="main" && env.running() && safeCenter(field,env)) {
            const secondary={...s,awakened:false,twin:false,damage:s.damage*.50,radius:s.radius*.68,
              power:s.power*.72,life:s.combatReview?.beat ? 1.8 : .85,pullCap:Math.floor(s.pullCap/2),hitCap:Math.floor(s.hitCap/2),
              drift:0,spinRate:1.45,count:1};
            const continuation={...position(field),origin:position(field),s:secondary,left:secondary.life,
              sample:0,affected:new Set(),role:"secondary",cast:{bossHits:new Set()},spin:secondary.life*1.45};
            if (s.combatReview?.beat) {
              continuation.cast=field.cast;
              continuation.castOffset=s.life;
              sliceWind(continuation,env);
            }
            next.push(continuation);
            opened=true;
          }
          continue;
        }
        driftWind(field,dt,env);
        field.spin-=dt*s.spinRate;
        if (s.combatReview?.cuts && !s.combatReview.cluster) sliceWind(field,env);
        if (!s.combatReview?.cuts && s.awakened && field.left<=.35 && !field.compressed) {
          field.compressed=true;compress=true;
        }
        if (!field.suction && s.life-field.left>=.20) {
          field.suction=true;suction=true;
        }
        field.sample-=dt;
        if (field.sample<=0) {
          field.sample+=.12;
          field.affected.clear();
          if (s.combatReview) window.DEV_COMBAT_REVIEW.windTargets(grid,field,eligibleForPull,windResistant);
          else grid.circle(field,s.radius,e=>{
            if (field.affected.size<s.pullCap && eligibleForPull(e)) field.affected.add(e);
          });
        }
        next.push(field);
      }
      winds=next;
      for (const field of winds) if (field.s.combatReview?.cluster) {
        field.cast.fields=winds;
        sliceWind(field,env);
      }
      if (burst) env.cue?.(id,"burst");
      if (opened) env.cue?.(id,"open");
      if (compress) env.cue?.(id,"compress");
      if (suction) env.cue?.(id,"suction");
    }
    function pull(e,dt,player,blocked) {
      if (!eligibleForPull(e) || rooted(e)) return false;
      // One enemy is pulled by at most one vortex per frame. Choose the
      // nearest eligible center, never sum three movement vectors.
      let field,best=Infinity;
      for (const candidate of winds) {
        if (!candidate.affected.has(e) || gap(candidate,player)<110**2) continue;
        const distance=gap(candidate,e);
        if ((distance>14**2 || candidate.s.combatReview?.cuts || candidate.s.combatReview?.hold && !windResistant(e)) &&
            distance<=candidate.s.radius**2 && distance<best) {
          field=candidate;best=distance;
        }
      }
      if (!field) return false;
      const review=field.s.combatReview;
      const resistant=review && windResistant(e);
      if (review?.cuts) return window.DEV_COMBAT_REVIEW.orbit(field,e,dt,player,blocked,resistant);
      const core=review?.hold && !resistant ? 6 : 14;
      if (best<=core**2) return true;
      const dx=field.x-e.x,dy=field.y-e.y;
      const distance=Math.sqrt(best);
      const step=Math.min(distance-core,field.s.power*(resistant ? .55 : 1)*(field.compressed ? 1.45 : 1)*dt);
      const count=Math.max(1,Math.ceil(step/8));
      const sx=dx/distance*step/count,sy=dy/distance*step/count;
      let moved=false;
      for (let i=0;i<count;i++) {
        const next={x:e.x+sx,y:e.y+sy};
        if (gap(next,player)<Math.min(78**2,gap(e,player)) || blocked(next.x,next.y,16)) break;
        Object.assign(e,next);
        moved=true;
      }
      return moved;
    }
    function slow(e) {
      if (web?.area) {
        const review=window.DEV_COMBAT_REVIEW;
        if (e.type==="boss" || e.displacementImmune || e.knockbackImmune ||
            !review.targetable(e) || !review.insideWeb(web.area,e)) return 1;
        return windResistant(e) ? .50 : .18;
      }
      if (rooted(e)) return 0;
      const crossing=webSlowUntil.get(e);
      if (crossing && crossing.until>clock) return crossing.mult;
      if (web?.s.combatReview?.fixed) return 1;
      return web?.bound.has(e) && e.type!=="boss" && valid(e) ? 1-web.s.slow : 1;
    }

    function releaseFixedWeb() {
      if (web?.area || web?.s.combatReview?.fixed) web=null;
      webSlowUntil=new WeakMap();
    }
    function rooted(e) {
      return !!web?.s.combatReview?.fixed && web.bound.has(e) && e.type!=="boss" &&
        valid(e) && web.age<web.s.life*(windResistant(e) ? .55 : 1);
    }
    function tick(dt,env) {
      clock+=dt;
      let due=false;
      for (const id of ids) if (env.levels[id]>0) {
        cooldowns[id]=Math.max(0,cooldowns[id]-dt);
        due ||= cooldowns[id]===0;
      }
      for (const [e,mark] of cutMarks) if (clock>=mark.expires) {
        labelSlots.delete(mark.slot);cutMarks.delete(e);
      }
      for (const fx of flashes) fx.time-=dt;
      flashes=flashes.filter(fx=>fx.time>0);
      for (const [ball,ribbon] of ribbons) if ((ribbon.fade-=dt)<=0) ribbons.delete(ball);
      if (trails.length) trails=trails.filter(fx=>(fx.time-=dt)>0);
      if(bowTrail && (bowTrail.time-=dt)<=0)bowTrail=null;
      if (due || bow || follow || arrows.length || balls.length || shards.length || web || winds.length) {
        grid.rebuild(env.enemies);
        stepArrows(dt,env);
        stepBalls(dt,env);
        if (env.running() && web) silkTick(dt,env);
        if (env.running() && winds.length) windTick(dt,env);
        if (!env.running()) return;
        if (env.levels.hamaya>0) bowTick(dt,env,env.resolve("hamaya"));
        if (env.levels.ice_ball>0 && !cooldowns.ice_ball && balls.length===0) {
          const s=env.resolve("ice_ball");
          cooldowns.ice_ball=throwBalls(env,s) ? s.cooldown : .20;
        }
        if (env.levels.spider_silk>0 && !cooldowns.spider_silk && !web) {
          const s=env.resolve("spider_silk");
          cooldowns.spider_silk=weave(env,s) ? s.cooldown : .20;
        }
        if (env.levels.wind_hole>0 && !cooldowns.wind_hole && !winds.length) {
          const s=env.resolve("wind_hole");
          cooldowns.wind_hole=openWind(env,s) ? s.cooldown : .20;
        }
      }
      for (const id of ids) if (env.levels[id]>0) {
        const max=env.resolve(id).cooldown;
        env.cooldown?.(id,Math.max(cooldowns[id],bow && id==="hamaya" ? bow.left : 0),max);
      }
    }
    function visuals(player) {
      const draw=[];
      if (bow && player) {
        const angle=Math.atan2(bow.target.y-player.y,bow.target.x-player.x);
        const awakened=bow.s.awakened;
        const charge=awakened?Math.max(0,Math.min(1,1-bow.left/bow.s.charge)):0;
        const point={x:player.x+Math.cos(angle)*32,y:player.y+Math.sin(angle)*24};
        if(awakened)draw.push({id:"hamaya",event:"charge",...point,angle:angle+charge*3,
          lift:19,visualWidth:142-charge*42,opacity:.35+charge*.55,foreground:true,awakened:true});
        draw.push({id:"hamaya",event:"draw",...point,angle,lift:19,depth:player.y-.01,
          awakened,foreground:awakened,visualWidth:awakened?94+charge*42:undefined});
      }
      if (web?.silkArt) {
        draw.push(...window.DEV_SILK_D23.visuals(web.silkArt,web.age,web.actors,window.VIEWPORT?.tiltScale?.() || 1));
      } else if (web?.area) {
        const id="spider_silk";
        draw.push({id,event:"webArea",ground:true,area:web.area,x:web.area.x,y:web.area.y});
        if (web.s.combatReview.redWeb) {
          const layered=web.s.combatReview.layeredSilk;
          if (layered && web.age<.53) {
            const tilt=window.VIEWPORT?.tiltScale?.() || 1;
            const a={x:web.castFrom.x,y:web.castFrom.y-25/tilt};
            for (const [i,node] of web.area.nodes.entries()) {
              const t=web.age-(i%3)*.045;
              if (t<0) continue;
              draw.push({id,event:"launch",...a,lift:0,foreground:true,threadWidth:62,
                angle:Math.atan2(node.y-a.y,node.x-a.x),length:Math.sqrt(gap(a,node))*Math.min(1,.06+t/.26),
                time:.53-web.age});
            }
          } else if (!layered && web.age<.36) for (const node of web.area.nodes) {
            const a=web.castFrom;
            draw.push({id,event:"launch",...a,lift:22,awakened:true,foreground:true,
              angle:Math.atan2(node.y-a.y,node.x-a.x),length:Math.sqrt(gap(a,node))*Math.min(1,.1+web.age/.18),
              time:.36-web.age});
          }
          const review=window.DEV_COMBAT_REVIEW;
          for (const e of web.actors) if (review.targetable(e) && review.insideWeb(web.area,e))
            draw.push({id,event:"bind",x:e.x,y:e.y,lift:e.type==="boss" ? 27 : 13,foreground:true,
              visualWidth:Math.max(layered ? 54 : 40,(e.r || 18)*(layered ? 2.65 : 2.1)),
              visualHeight:(e.type==="boss" ? 36 : 22)*(layered ? 1.55 : 1),opacity:layered ? 1 : .84});
        }
      } else if (web) {
        const endpoint=node=>web.s.combatReview?.fixed ? node : node.enemy || node;
        const id="spider_silk", lift=30, awakened=web.s.awakened;
        // The launch is cosmetic. Only web.edges participate in crossing damage.
        if (web.age<.38) {
          const a=web.castFrom;
          for (const node of awakened || web.s.combatReview ? web.nodes : [web.nodes[0]]) {
            const b=endpoint(node);
            draw.push({id,event:"launch",lift,awakened,...a,
              angle:Math.atan2(b.y-a.y,b.x-a.x),
              length:Math.sqrt(gap(a,b))*Math.min(1,.12+web.age/.24),time:.38-web.age});
          }
        }
        for (const {a:anchorA,b:anchorB,cutUntil} of web.edges) {
          const a=endpoint(anchorA), b=endpoint(anchorB);
          const cutThread=cutUntil>web.age;
          draw.push({id,event:"thread",lift,awakened,...position(a),
            ...(web.s.combatReview && {cutThread,opacity:cutThread ? 1 : .55}),
            angle:Math.atan2(b.y-a.y,b.x-a.x),length:Math.sqrt(gap(a,b))});
        }
        if (web.s.combatReview?.fixed) for (const node of web.nodes) {
          draw.push({id,event:"bind",...position(node),visualWidth:awakened?92:64,lift});
        }
        else for (const target of web.bound.keys()) {
          if (!valid(target)) continue;
          const boss=target.type==="boss";
          draw.push({id,event:"bind",...position(target),
            visualWidth:Math.max(boss ? 104 : awakened?92:64,(target.r || (boss ? 42 : 18))*(awakened?2.8:2.4)),
            lift:boss ? 42 : lift});
        }
      }
      for (const wind of winds) draw.push({id:"wind_hole",event:"field",ground:true,x:wind.x,y:wind.y,
        radius:wind.s.radius,angle:wind.spin,opacity:wind.s.combatReview?.cuts ? Math.min(1,wind.left/.30) : 1,compressed:wind.compressed,awakened:wind.s.awakened,role:wind.role});
      for (const field of winds) if (field.s.combatReview?.cuts) {
        const fade=Math.min(1,field.left/.30);
        for (let i=0;i<5;i++) {
          const angle=field.spin+i*Math.PI*2/5;
          const r=field.s.radius*(.48+.08*i);
          draw.push({id:"wind_hole",event:"slice",x:field.x+Math.cos(angle)*r,
            y:field.y+Math.sin(angle)*r,angle:angle+Math.PI/2,visualWidth:r*.7,ground:!!field.s.combatReview.cutLabels,opacity:(field.s.combatReview.cutLabels ? .40 : .7)*fade});
        }
      }
      if(bowTrail?.length>0)draw.push(bowTrail);
      const tilt=globalThis.window?.VIEWPORT?.tiltScale?.() || 1;
      for (const ribbon of ribbons.values()) {
        if (!ribbon.runs[0]?.ball.s.combatReview.inkRibbon) {
          for (const run of ribbon.runs) draw.push({...run,opacity:Math.min(1,ribbon.fade/.12)});
          continue;
        }
        const length=run=>Math.hypot(run.endX-run.x,(run.endY-run.y)*tilt);
        let fromBall=ribbon.runs.reduce((sum,run)=>sum+length(run),0);
        for (let i=0;i<ribbon.runs.length;i++) {
          const run=ribbon.runs[i];
          fromBall-=length(run);
          draw.push({...run,fromBall:Math.max(0,fromBall),join:i>0,opacity:Math.min(1,ribbon.fade/.12)});
        }
      }
      if (trails.length) {
        const last=new Map();
        for (const piece of trails) {
          const run=last.get(piece.ball);
          if (run && run.angle===piece.angle && run.endX===piece.x && run.endY===piece.y) {
            run.length+=piece.length;run.endX=piece.endX;run.endY=piece.endY;run.time=piece.time;
          } else {
            const next={...piece};
            last.set(piece.ball,next); draw.push(next);
          }
        }
      }
      for (const [e,mark] of cutMarks) {
        draw.push({id:"wind_hole",event:"slice",x:e.x,y:e.y,angle:mark.angle,foreground:true,
          lift:16,visualWidth:38,opacity:Math.min(1,(mark.expires-clock)/.11)});
      }
      for (const [enemy,mark] of cutMarks) draw.push({id:"wind_hole",event:"cutLabel",...mark,
        ...(mark.local && {x:enemy.x+mark.dx,y:enemy.y+mark.dy/tilt}),
        foreground:true,life:mark.expires-clock});
      return [...draw,...arrows,...balls,...shards,...flashes];
    }
    return {tick,reset,suspend:clear,visuals,pull,slow,rooted,releaseFixedWeb,anchorDeath,
      inWebArea:()=>!!web?.area};
  }

  const localArt=typeof window==="undefined" || !window.location || lab(window);
  const artRoot=localArt ? "art/skill-expansion-10-13/" : "assets/img/skills/";
  const trialImages=new Map();
  const trialCards=new Map();
  const touchArt=(Number(globalThis.navigator?.maxTouchPoints)||0)>0 ||
    !!globalThis.matchMedia?.("(pointer: coarse)")?.matches;
  const cardLimit=touchArt?10:26;
  let trialArt, artLoad;
  function loadArt() {
    return artLoad ??= fetch(artRoot+(localArt ? "manifest.json" : "expansion-manifest.json"),{cache:"no-cache"})
      .then(response=>{
        if (!response.ok) throw Error("Skill Lab manifest unavailable");
        return response.json();
      })
      .then(manifest=>{
        trialArt=manifest.assets || {};
        // Request the silk sprites before the first, short launch can reach paint().
        for (const event of ["thread","bind","cut"]) artImage("spider_silk:"+event);
        return true;
      })
      .catch(()=>{ artLoad=undefined; return false; });
  }
  function artPath(key) {
    const asset=trialArt?.[key];
    const path=asset?.labUse === true && asset.path;
    return typeof path==="string" && (path.startsWith(artRoot) || !localArt && path.startsWith("assets/img/vfx/skills/")) &&
      /^[a-z0-9/_-]+\.webp$/.test(path) ? path : null;
  }
  function artImage(key) {
    const path=artPath(key);
    if (!path) return null;
    if (!path.includes("/cards/")) return loadTrialImage(trialImages,path);
    const image=loadTrialImage(trialCards,path);
    const recent=trialCards.get(path);
    trialCards.delete(path);
    trialCards.set(path,recent);
    if (trialCards.size>cardLimit) trialCards.delete(trialCards.keys().next().value);
    return image;
  }
  function loadTrialImage(cache,path) {
    let image=cache.get(path);
    if (!image) {
      image=new Image();
      image.decoding="async";
      cache.set(path,image);
      image.src=path;
    }
    return image.complete && image.naturalWidth ? image : null;
  }
  // Bake a violet hue-shift of the existing transparent raster once per image.
  // Safari never needs to run Canvas filters on every projectile/frame.
  const violetRasters=new WeakMap(), jadeRasters=new WeakMap();
  function tintedRaster(art,jade=false) {
    const cache=jade?jadeRasters:violetRasters;
    if (cache.has(art)) return cache.get(art);
    let result=art;
    try {
      if (typeof document!=="undefined") {
        const canvas=document.createElement("canvas");
        canvas.width=art.naturalWidth; canvas.height=art.naturalHeight;
        const context=canvas.getContext("2d",{willReadFrequently:true});
        if (context) {
          context.drawImage(art,0,0);
          const pixels=context.getImageData(0,0,canvas.width,canvas.height);
          const data=pixels.data;
          // Preserve neutral ink lines and white highlights; shift cyan/blue toward purple.
          for (let i=0;i<data.length;i+=4) {
            if (!data[i+3]) continue;
            const r=data[i],g=data[i+1],b=data[i+2];
            if(jade){
              data[i]=-.365*r+.453*g+.912*b;
              data[i+1]=.443*r+.694*g-.137*b;
              data[i+2]=-.362*r+1.692*g-.330*b;
            }else{
              data[i]=.205*r-.268*g+1.063*b;
              data[i+1]=.256*r+.855*g-.111*b;
              data[i+2]=-.606*r+1.011*g+.595*b;
            }
          }
          context.putImageData(pixels,0,0);
          result=canvas;
        }
      }
    } catch {} // If a browser cannot read the raster, retain the original art.
    cache.set(art,result);
    return result;
  }
  const spriteWidths={
    arrow:85,awaken:147,draw:77,impact:62,heavy:150,
    cast:70,ball:43,shard:45,shatter:150,bind:50,cut:62,collapse:176,burst:200
  };
  function insideView(view, x, y, left, width, height, angle, scaleY=1) {
    if (!view) return true;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const center = left + width / 2;
    const cx = x + center * cos, cy = y + center * sin * scaleY;
    const rx = (Math.abs(cos) * width + Math.abs(sin) * height) / 2 + 2;
    const ry = (Math.abs(sin) * width + Math.abs(cos) * height) / 2 * scaleY + 2;
    return cx + rx >= view.left && cx - rx <= view.right &&
      cy + ry >= view.top && cy - ry <= view.bottom;
  }
  const iceBands=new WeakMap();
  function iceBand(art) {
    if (iceBands.has(art)) return iceBands.get(art);
    const canvas=document.createElement("canvas");
    canvas.width=300;canvas.height=201;
    const ctx=canvas.getContext("2d");
    for (let i=0;i<100;i++) {
      const progress=1-i/99,tail=Math.max(0,(progress-.70)/.30);
      const width=201*(1-.85*tail);
      ctx.globalAlpha=.69*(1-tail);
      ctx.drawImage(art,110+i*.36,27,2,201,i*3,(201-width)/2,3,width);
    }
    ctx.globalAlpha=.24;
    ctx.globalCompositeOperation="source-atop";
    ctx.fillStyle="#73d9d6";
    ctx.fillRect(0,0,300,201);
    iceBands.set(art,canvas);
    return canvas;
  }
  function paint(ctx,effect,diagnostics,view,tilt=1) {
    const {x,y,event,radius,angle}=effect;
    if (event==="cutLabel") {
      const lift=effect.local ? (.15-effect.life)*76 : (.20-effect.life)*18;
      if (!insideView(view,x,y-lift/tilt,-21,42,22/tilt,0)) return;
      ctx.save();ctx.translate(x,y-lift/tilt);ctx.scale(1,1/tilt);
      ctx.font=effect.local ? "bold 9.8px sans-serif" : "bold 14px sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";
      ctx.globalAlpha*=Math.min(1,effect.life/(effect.local ? .10 : .04));
      ctx.lineWidth=effect.local ? 2.1 : 3;ctx.strokeStyle="#182622";ctx.fillStyle="#e9ffcd";
      ctx.strokeText(effect.value,0,0);ctx.fillText(effect.value,0,0);ctx.restore();
      return;
    }
    if (event==="webArea") {
      const art=artImage("spider_silk:thread"),{nodes,w,h}=effect.area;
      if (!art || !insideView(view,x,y,-w/2,w,h,0)) return;
      const area=effect.area;
      if (area.strands && area.layer) {ctx.drawImage(area.layer,area.x0,area.y0,area.w,area.h);return;}
      let pen=ctx,layer;
      if (area.strands && typeof document!=="undefined") {
        layer=document.createElement("canvas");
        layer.width=Math.ceil(w);layer.height=Math.ceil(h);
        pen=layer.getContext("2d") || ctx;
      }
      pen.save();
      if (pen!==ctx) {pen.scale(layer.width/w,layer.height/h);pen.translate(-area.x0,-area.y0);}
      pen.beginPath();
      pen.moveTo(nodes[0].x,nodes[0].y);
      for (const node of nodes.slice(1)) pen.lineTo(node.x,node.y);
      pen.closePath();pen.clip();
      function strand(a,b,width) {
        pen.save();pen.translate(a.x,a.y);pen.rotate(Math.atan2(b.y-a.y,b.x-a.x));
        pen.drawImage(art,0,-width/2,Math.hypot(b.x-a.x,b.y-a.y),width);
        pen.restore();
      }
      if (area.strands) {
        for (const {a,b,width} of area.strands) strand(a,b,width);
        if (pen!==ctx) {
          pen.globalCompositeOperation="source-atop";pen.fillStyle="rgba(174,22,36,.34)";
          pen.fillRect(area.x0,area.y0,w,h);
        }
        pen.restore();
        if (pen!==ctx) {area.layer=layer;ctx.drawImage(layer,area.x0,area.y0,w,h);}
        return;
      }
      for (let i=0;i<nodes.length;i++) {
        const a=nodes[i],b=nodes[(i+1)%nodes.length];
        strand({x,y},a,12);
        for (const scale of [.33,.66,1]) strand({x:x+(a.x-x)*scale,y:y+(a.y-y)*scale},
          {x:x+(b.x-x)*scale,y:y+(b.y-y)*scale},scale===1 ? 24 : 12);
      }
      ctx.restore();return;
    }
    const silkLaunch=effect.id==="spider_silk" && event==="launch";
    const silkLine=silkLaunch || event==="thread";
    const surge=effect.id==="hamaya"&&event==="surge", stretched=silkLine||surge||event==="iceTrail";
    const key=event==="iceTrail" ? "ice_ball:shard" : event==="slice" ? "spider_silk:cut" : effect.id+":"+(silkLaunch?"thread":surge?"awaken":event==="charge"?"heavy":event==="field"&&effect.compressed?"compress":event);
    const art=artImage(key) || (effect.compressed ? artImage(effect.id+":"+event) : null);
    if (event==="iceTrail" && effect.ball?.s.combatReview.wideTrail && art) {
      const k=window.VIEWPORT?.tiltScale?.() || 1;
      const dx=effect.endX-x,dy=(effect.endY-y)*k;
      const ink=effect.ball.s.combatReview.inkRibbon && artImage("ice_ball:ball");
      const length=Math.hypot(dx,dy),rotation=Math.atan2(dy,dx);
      const width=effect.ball.visualWidth*(ink ? 244/256 : .92);
      if (!insideView(view,x,y,0,length,width,rotation,1/k)) return;
      ctx.save();
      // Clip the broad ink to the near side of nearby native walls as well as
      // sweeping the narrower physical ball. This also covers a 1-unit wall.
      const pad=width/2+1,worldPad=pad/k;
      let x0=Math.min(x,effect.endX)-pad,x1=Math.max(x,effect.endX)+pad;
      let y0=Math.min(y,effect.endY)-worldPad-(ink ? 10/k : 0);
      let y1=Math.max(y,effect.endY)+worldPad;
      const bounds=effect.ball.trailBounds;
      if (bounds) {
        x0=Math.max(x0,bounds.minX);x1=Math.min(x1,bounds.maxX);
        y0=Math.max(y0,bounds.minY);y1=Math.min(y1,bounds.maxY);
      }
      for (const wall of effect.ball.trailSolids || []) {
        if (x1<=wall.x0 || x0>=wall.x1 || y1<=wall.y0 || y0>=wall.y1) continue;
        let left=wall.x0,right=wall.x1,top=wall.y0,bottom=wall.y1;
        if (Math.max(x,effect.endX)<=left) right=x1;
        else if (Math.min(x,effect.endX)>=right) left=x0;
        else if (Math.max(y,effect.endY)<=top) bottom=y1;
        else if (Math.min(y,effect.endY)>=bottom) top=y0;
        else {
          // A diagonal sweep past a corner may be separated only by the
          // direction perpendicular to the segment, not by either world axis.
          const worldLength=Math.hypot(dx,effect.endY-y);
          const nx=-(effect.endY-y)/worldLength,ny=dx/worldLength;
          const a=nx*((nx>0 ? left : right)-x)+ny*((ny>0 ? top : bottom)-y);
          const b=nx*((nx>0 ? right : left)-x)+ny*((ny>0 ? bottom : top)-y);
          if (a>=0 || b<=0) {
            const edge=a>=0 ? a : b;
            const span=(x1-x0)+(y1-y0)+1;
            const far=a>=0 ? -span : span;
            const point=(u,v)=>[x+nx*u+ny*v,y+ny*u-nx*v];
            ctx.beginPath();ctx.moveTo(...point(edge,-span));ctx.lineTo(...point(edge,span));
            ctx.lineTo(...point(far,span));ctx.lineTo(...point(far,-span));ctx.closePath();ctx.clip();
            continue;
          }
        }
        ctx.beginPath();ctx.rect(x0,y0,x1-x0,y1-y0);
        ctx.rect(left,top,right-left,bottom-top);ctx.clip("evenodd");
      }
      ctx.beginPath();ctx.rect(x0,y0,Math.max(0,x1-x0),Math.max(0,y1-y0));ctx.clip();
      ctx.translate(x,y-(ink ? 10/k : 0));ctx.scale(1,1/k);ctx.rotate(rotation);
      ctx.globalAlpha*=effect.opacity;
      // Crop the registered 256×72 shard to its ink bounds. Width stays in
      // upright ball units even on a vertical run at the official .60 tilt.
      if (ink && length>0) {
        const cap=5*width,near=effect.fromBall || 0;
        const start=Math.max(0,1-(near+length)/cap),end=Math.min(1,1-near/cap);
        if (end>start) {
          ctx.drawImage(iceBand(ink),start*300,0,(end-start)*300,201,0,-width/2,length,width);
          if (effect.join) {
            const taper=Math.max(0,(1-start-.70)/.30);
            const join=width*(1-.85*taper);
            ctx.globalAlpha*=.55*(1-taper);
            ctx.drawImage(ink,6,27,244,201,-join/2,-join/2,join,join);
          }
        }
      } else ctx.drawImage(art,6,9,244,53,0,-width/2,length,width);
      ctx.restore();return;
    }
    if (art && (!stretched || effect.length>0)) {
      const slope=angle ?? 0;
      const scaleY=effect.ground ? 1 : 1/tilt;
      // Project both endpoints, then draw in screen proportions so the raised silk
      // keeps its thickness at every angle. Cull against that same raster rectangle.
      const width=stretched ? effect.length*Math.hypot(Math.cos(slope),Math.sin(slope)/scaleY) :
        radius ? radius*2 : effect.visualWidth || spriteWidths[event] || 60;
      // This burst raster contains a pre-flattened ellipse (194 of 384 rows).
      // Normalize it in world space before applying the single ground projection.
      const preflattened=key==="wind_hole:burst" && /wind-hole__burst(?:__chatgpt)?\.webp$/.test(artPath(key)||"");
      const height=event==="iceTrail"?(effect.ribbon ? 24 : 14):surge?120:silkLine ? effect.threadWidth ?? (effect.awakened ? 38 : 18)*(effect.cutThread ? 1.32 : 1) :
        effect.visualHeight ?? width*art.naturalHeight/art.naturalWidth*(preflattened ? 384/194 : 1);
      const left=stretched?0:event==="arrow" || event==="awaken" || event==="shard"?-width*.85:-width/2;
      // Upright air sprites retain their aspect ratio and projected direction.
      const paintY=y-(effect.ground ? 0 : (effect.lift ?? 10)*scaleY);
      const rotation=effect.spin ?? (effect.ground ? slope : Math.atan2(Math.sin(slope)*tilt,Math.cos(slope)));
      if (insideView(view,x,paintY,left,width,height,rotation,scaleY)) {
        ctx.save();
        ctx.translate(x,paintY);
        if (scaleY!==1) ctx.scale(1,scaleY);
        ctx.rotate(rotation);
        ctx.globalAlpha*=(effect.time ? Math.min(1,effect.time/.17) : event==="field" ? .68 : 1)*(event==="draw" ? .76 : 1)*(surge?.48:effect.opacity??1);
        const image=effect.awakened && (effect.id==="ice_ball" || effect.id==="hamaya") ? tintedRaster(art,effect.id==="hamaya") : art;
        const shrink=effect.collapseThread?Math.max(0,Math.min(1,effect.time/.26)):1;
        if (event==="ball" && effect.s?.combatReview?.inkRibbon) {
          const diameter=width*244/256;
          ctx.drawImage(image,6,27,244,201,-diameter/2,-diameter/2,diameter,diameter);
        } else ctx.drawImage(image,left+width*(1-shrink)/2,-height/2,width*shrink,height);
        ctx.restore();
      }
    }
    if (!diagnostics || event==="iceTrail" || silkLaunch || surge || event==="charge") return;
    const line=event==="arrow" || event==="awaken" || event==="thread";
    const guideRadius=radius || (event==="draw" ? 25 : 11);
    const guideLeft=event==="thread" ? 0 : line ? -36 : -guideRadius;
    const guideRight=line ? effect.length ?? 16 : guideRadius;
    if (!insideView(view,x,y,guideLeft,guideRight-guideLeft,line ? 2 : guideRadius*2,angle || 0)) return;
    ctx.save();
    ctx.translate(x,y);
    if (angle) ctx.rotate(angle);
    ctx.strokeStyle={hamaya:"#ffdf7e",ice_ball:"#91ecff",spider_silk:"#ffa7bf",wind_hole:"#8be9b2"}[effect.id];
    ctx.lineWidth=2;
    ctx.setLineDash([5,4]);
    ctx.beginPath();
    if (line) {
      ctx.moveTo(guideLeft,0);
      ctx.lineTo(guideRight,0);
    } else ctx.arc(0,0,guideRadius,0,Math.PI*2);
    ctx.stroke();
    ctx.restore();
  }
  const sfxRoot="assets/audio/sfx/skills/";
  const sfxCatalog=Object.freeze({
    "hamaya:draw":Object.freeze({id:"hamaya",event:"draw",key:"hamaya:draw",name:"破魔・神弓・蓄弦",when:"蓄弦開始",path:sfxRoot+"hamaya/hamaya__draw.mp3",volume:.56,priority:"P1",throttleMs:160,loop:false}),
    "hamaya:release":Object.freeze({id:"hamaya",event:"release",key:"hamaya:release",name:"破魔・神弓・發射",when:"主箭及追射出膛",path:sfxRoot+"hamaya/hamaya__release.mp3",volume:.68,priority:"P0",throttleMs:110,loop:false}),
    "hamaya:draw_awaken":Object.freeze({id:"hamaya",event:"draw_awaken",key:"hamaya:draw_awaken",name:"蒼雷破魔矢・聚氣",when:"Lv5 蓄氣",path:sfxRoot+"hamaya/hamaya__draw__lv05.mp3",volume:.68,priority:"P1",throttleMs:160,loop:false}),
    "hamaya:release_awaken":Object.freeze({id:"hamaya",event:"release_awaken",key:"hamaya:release_awaken",name:"蒼雷破魔矢・劍氣破空",when:"Lv5 主箭發射",path:sfxRoot+"hamaya/hamaya__release__lv05.mp3",volume:.86,priority:"P0",throttleMs:110,loop:false}),
    "hamaya:impact":Object.freeze({id:"hamaya",event:"impact",key:"hamaya:impact",name:"破魔・神弓・命中",when:"一般箭擊及貫穿",path:sfxRoot+"hamaya/hamaya__impact.mp3",volume:.60,priority:"P1",throttleMs:90,loop:false}),
    "hamaya:heavy":Object.freeze({id:"hamaya",event:"heavy",key:"hamaya:heavy",name:"破魔・神弓・重擊 Lv5",when:"覺醒貫穿震爆（節流）",path:sfxRoot+"hamaya/hamaya__heavy__lv05.mp3",volume:.80,priority:"P0",throttleMs:140,loop:false}),
    "spider_silk:cast":Object.freeze({id:"spider_silk",event:"cast",key:"spider_silk:cast",name:"絡新婦・妖絲・展開",when:"絲線展開或單體纏絲",path:sfxRoot+"spider-silk/spider-silk__cast.mp3",volume:.58,priority:"P1",throttleMs:180,loop:false}),
    "spider_silk:cut":Object.freeze({id:"spider_silk",event:"cut",key:"spider_silk:cut",name:"絡新婦・妖絲・切割",when:"穿線切割（含節流）",path:sfxRoot+"spider-silk/spider-silk__cut.mp3",volume:.48,priority:"P1",throttleMs:180,loop:false}),
    "spider_silk:collapse":Object.freeze({id:"spider_silk",event:"collapse",key:"spider_silk:collapse",name:"絡新婦・妖絲・收束",when:"終切、收束或斷絲回斬",path:sfxRoot+"spider-silk/spider-silk__collapse.mp3",volume:.76,priority:"P0",throttleMs:160,loop:false}),
    "ice_ball:cast":Object.freeze({id:"ice_ball",event:"cast",key:"ice_ball:cast",name:"冰魄・妖毬・發射",when:"冰毬發射（單／雙／三毬共用）",path:sfxRoot+"ice-ball/ice-ball__cast.mp3",volume:.58,priority:"P1",throttleMs:140,loop:false}),
    "ice_ball:impact":Object.freeze({id:"ice_ball",event:"impact",key:"ice_ball:impact",name:"冰魄・妖毬・撞擊",when:"冰毬撞擊與彈跳改向",path:sfxRoot+"ice-ball/ice-ball__impact.mp3",volume:.62,priority:"P1",throttleMs:110,loop:false}),
    "ice_ball:shatter":Object.freeze({id:"ice_ball",event:"shatter",key:"ice_ball:shatter",name:"冰魄・妖毬・碎裂",when:"末次撞擊後碎裂爆發",path:sfxRoot+"ice-ball/ice-ball__shatter.mp3",volume:.76,priority:"P0",throttleMs:160,loop:false}),
    "wind_hole:open":Object.freeze({id:"wind_hole",event:"open",key:"wind_hole:open",name:"冥風・風穴・開啟",when:"主穴或次穴生成",path:sfxRoot+"wind-hole/wind-hole__open.mp3",volume:.64,priority:"P0",throttleMs:180,loop:false}),
    "wind_hole:suction":Object.freeze({id:"wind_hole",event:"suction",key:"wind_hole:suction",name:"冥風・風穴・吸引",when:"風穴持續吸引（單聲道不按怪複製）",path:sfxRoot+"wind-hole/wind-hole__suction.mp3",volume:.42,priority:"P1",throttleMs:700,loop:true}),
    "wind_hole:compress":Object.freeze({id:"wind_hole",event:"compress",key:"wind_hole:compress",name:"冥風・風穴・壓縮 Lv5",when:"Lv5 爆發前 0.35s 壓縮",path:sfxRoot+"wind-hole/wind-hole__compress__lv05.mp3",volume:.68,priority:"P0",throttleMs:220,loop:false}),
    "wind_hole:burst":Object.freeze({id:"wind_hole",event:"burst",key:"wind_hole:burst",name:"冥風・風穴・終爆",when:"風壓終爆（唯一扣血時點）",path:sfxRoot+"wind-hole/wind-hole__burst.mp3",volume:.80,priority:"P0",throttleMs:160,loop:false})
  });
  // D2 uses the existing short recording on a separate mixer voice from live silk.
  const windSliceCue=Object.freeze({...sfxCatalog["spider_silk:cut"],id:"wind_hole",event:"slice",
    key:"wind_hole:slice",name:"冥風・八拍切割"});
  const windSliceTrialCue=Object.freeze({...windSliceCue, throttleMs:200,
    path:"art/dev-runtime/audio/sfx/skills/wind-hole/wind-hole__slice.mp3"});
  const cueLastAt=new WeakMap();
  function playCue(audio,id,event,elapsed,trialSlice=false) {
    if (!audio) return false;
    const key=id+":"+event;
    const trial=trialSlice && key==="wind_hole:slice";
    const spec=key==="wind_hole:slice" ? trial ? windSliceTrialCue : windSliceCue : sfxCatalog[key];
    const now=Number.isFinite(elapsed) ? elapsed : (typeof performance!=="undefined" ? performance.now()/1000 : null);
    if (now!==null && spec?.throttleMs) {
      let table=cueLastAt.get(audio);
      if (!table) { table=new Map(); cueLastAt.set(audio,table); }
      const prev=table.get(key);
      if (prev!==undefined && now>=prev && (now-prev)*1000+1e-6<spec.throttleMs) return false;
      table.set(key,now);
    }
    const fallback=()=>{
      const strong=["heavy","shatter","collapse","burst"].includes(event);
      if ((event==="release" || event==="release_awaken" || event==="open") && audio.boomerang) audio.boomerang();
      else audio.impact?.(strong ? "heavy" : "normal");
    };
    if (spec && typeof audio.playExpansionCue==="function") {
      if (trial) return audio.playExpansionCue(spec,()=>audio.playExpansionCue(windSliceCue,fallback));
      return audio.playExpansionCue(spec,fallback);
    }
    fallback();
    return true;
  }
  return Object.freeze({ids,cards,upgrades,mutations,releases,spec,create,lab,catalogIds,guidedDraft,randomFor,eligibleForPull,
    paint,playCue,sfxCatalog,loadArt,artReady:()=>!!trialArt,artPath,artImage,
    cardCacheStats:()=>({retained:trialCards.size,limit:cardLimit,pinned:trialImages.size})});
})();

if (typeof window !== "undefined") window.GAME_SKILL_EXPANSION=YOKAI_SKILL_EXPANSION;
if (typeof module !== "undefined") module.exports=YOKAI_SKILL_EXPANSION;
