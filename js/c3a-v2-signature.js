// Local C3-A V2 encounters for Night Town and Sakura Pass.
(function (root) {
  "use strict";

  const TAU = 2 * Math.PI;
  const oniLeap = ["oni-leap", "飛鬼墜地", .56, .20, 20];
  const oniSpin = ["oni-spin", "狼牙旋狩", .42, 1.90, 14];
  const oniAirTime = .42;
  const oniLeapRadius = 148;
  const oniSpinRadius = 132;
  const oniRushRadius = 192;
  const oniBodyRadius = 45;
  // M6-02-R2: oni body-rush only. A recognisable 0.20s windup precedes the
  // ground warning; the locked lane is the exact dash path (speed 1240).
  const oniRushPrep = .20, oniRushWarn = .65, oniRushSpeed = 1240;
  const oniRushMinLength = 520, oniRushMaxLength = 1050, oniRushMinActual = 480;
  const party = {
    "night-town": [
      ["stone-lion", ["cracks", "獅爪裂地", 1.10, .96, 17]],
      ["lantern-monk", ["ghost-lantern", "鬼燈巡狩", 1.05, 1.52, 14]],
      ["gate-statue", ["pound", "雙拍鎮門", 1.05, .19, 18], ["pound", "回身重擊", .86, .19, 16],
        ["cracks", "裂門餘震", .85, .76, 17]],
      ["oni", ["body-rush", "鬼神踏進", .95, .55, 20], ["pound", "震地鬼拳", .86, .20, 20],
        ["blade", "鬼神三連・爪裂", .94, .74, 18]]
    ],
    "sakura-pass": [
      ["ancient-cherry", ["roots", "老櫻蔓根", 1.10, 1.03, 16]],
      ["night-princess", ["petal-orbit", "旋櫻殺陣", 1.18, 1.42, 17]],
      ["gate-cherry", ["feint", "假鎖", .64, 0, 0], ["root-field", "真根結界", 1.00, 1.06, 18]],
      ["flower-tengu", ["fan", "大扇擊", 1.02, .78, 19], ["crosswind", "交錯風刃", .88, .87, 17],
        ["blade", "半血連斬", .88, .80, 18]]
    ],
    "rain-port": [
      ["tide-crab", ["pincer", "潮甲雙鉗", 1.14, .86, 16]],
      null,
      ["tide-crab", ["pincer", "埠口鉗潮", 1.14, .88, 17], ["crosswind", "斷潮交擊", .94, .78, 17]],
      ["harbor-ogre", ["inward-ring", "港眼沉潮", 1.12, 1.16, 19],
        ["crosswind", "深潮回捲", .94, .89, 18]]
    ],
    "bamboo-maze": [
      ["bamboo-boar", ["body-rush", "踏竹破陣", 1.05, .58, 18], ["root-field", "蹄印爆筍", 1.03, .95, 15]],
      null,
      ["bamboo-boar", ["pincer", "竹牆側合", 1.08, .88, 17], ["body-rush", "破縫衝撞", .96, .55, 18]],
      null
    ],
    "hyakki-kyoto": [
      null,
      ["brocade-dancer", ["shifting-rail", "錦幡過街", 1.12, 1.08, 16]],
      ["crossroads-oni", ["crosswind", "對街返煞", 1.16, .88, 17], ["cracks", "街角裂印", .93, .80, 18]],
      ["shuten-doji", ["outward-ring", "酒焰巡街", 1.16, 1.08, 18],
        ["pincer", "酒吞・雙火夾街", .96, .94, 19]]
    ],
    "snow-temple": [
      ["frost-bell", ["outward-ring", "霜鐘雪輪", 1.14, 1.15, 16]],
      null,
      ["ice-monk", ["pincer", "冰柱夾殿", 1.12, .98, 17], ["root-field", "折冰連崩", 1.05, .99, 16]],
      ["snow-lion", ["body-rush", "雪獅踏崖", 1.02, .60, 18],
        ["shifting-rail", "雪崩橫刃", 1.03, 1.10, 18]]
    ],
    "spirit-ferry": [
      ["river-lion", ["river-sweep", "鎮岸驅浪", 1.12, 1.43, 16]],
      ["mirror-priestess", ["ghost-lantern", "三鏡魂引", 1.10, 1.50, 15],
        ["crosswind", "鏡面反潮", 1.03, .83, 15]],
      ["sunken-bell", ["inward-ring", "沉鐘回聲", 1.16, 1.12, 17], ["pound", "回聲墜泥", .95, .21, 18]],
      null
    ],
    "yomi": [
      ["skeleton-samurai", ["shifting-rail", "冥門迴刃", 1.08, 1.00, 17], ["blade", "骸刃返斬", .90, .79, 16]],
      ["ash-priestess", ["petal-orbit", "旋灰業火", 1.17, 1.43, 17], ["pincer", "兩翼燃灰", 1.04, .99, 17]],
      null,
      ["language-core", ["inward-ring", "赤月墜輪", 1.18, 1.14, 19],
        ["outward-ring", "赤月往生", 1.06, 1.14, 19], ["crosswind", "言靈交錯", .99, .93, 20]]
    ]
  };

  const artId = name => "c3a-v2-" + name;
  const otherBosses = {
    "rain-port": ["tide-crab", "wreck-princess", "tide-crab", "harbor-ogre"],
    "bamboo-maze": ["bamboo-boar", "bamboo-princess", "bamboo-boar", null],
    "hyakki-kyoto": ["drum-warden", "brocade-dancer", "crossroads-oni", "shuten-doji"],
    "snow-temple": ["frost-bell", "snow-maiden", "ice-monk", "snow-lion"],
    "spirit-ferry": ["river-lion", "mirror-priestess", "sunken-bell", "ghost-ferryman"],
    "yomi": ["skeleton-samurai", "ash-priestess", "tomb-serpent", "language-core"]
  };
  const mediaForStage = stage => (otherBosses[stage] || (party[stage] || []).map(([id]) => id))
    .map(name => name && artId(name));
  const point = (x, y, r) => ({ x, y, r });
  const along = (from, angle, d, r) => point(from.x + Math.cos(angle) * d, from.y + Math.sin(angle) * d, r);
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const heading = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
  const blend = (a, b, u) => point(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, a.r);
  const noWall = () => false;
  const result = (started = false, hit = null, finished = false) => ({ started, hit, finished });

  function lane(from, angle, length, radius, blocked, bodyOffset = 0, includeEnd = false) {
    let end = from;
    const steps = includeEnd ? Math.ceil(length / 8) : Math.floor(length / 8);
    for (let i = 1; i <= steps; i++) {
      const next = along(from, angle, Math.min(length, i*8), radius);
      if (blocked(next.x, next.y - bodyOffset, radius, end.x, end.y - bodyOffset)) break;
      end = next;
    }
    if (end === from) return null;
    return { ...from, r: radius, endX: end.x, endY: end.y, angle };
  }

  function onLane(p, strip) {
    const end = { x: strip.endX, y: strip.endY };
    const length = distance(strip, end);
    const d = Math.cos(strip.angle) * (p.x - strip.x) + Math.sin(strip.angle) * (p.y - strip.y);
    return length > 0 && distance(p, blend(strip, end, Math.max(0, Math.min(1, d / length)))) <= strip.r;
  }

  function orbitLocations(h, u, expanding) {
    const r = expanding ? 21 + 229 * u : 248 - 229 * u;
    return Array.from({ length: 7 }, (_, i) =>
      along(h.target, h.angle + i * TAU / 7 + u * .82, r, 30));
  }

  function loadBeat(h, e, p, options) {
    const move = h.moves[h.index];
    const blocked = options.escapeBlocked || options.blocked || noWall;
    const foot = point(e.x, e.y + h.offset, 0);
    const angle = heading(foot, p);
    const strips = (angles, from, radius, length) => angles
      .map(a => lane(from, a, length, radius, blocked)).filter(Boolean);
    const usable = spots => spots.filter(q => !blocked(q.x, q.y, 20));
    Object.assign(h, { title: move.title, phase: "telegraph", t: 0, duration: move.warning,
      source: foot, target: point(p.x, p.y, 0), angle, lanes: [], trails: [], marks: [], shapes: [], hit: false, dash: null, rushDuration: null, rushPrep: null, rushWarn: null });
    switch (move.type) {
      case "cracks":
        h.lanes = strips([angle, angle - .82, angle + .82, angle + Math.PI], foot, 25, 336);
        break;
      case "ghost-lantern":
      case "petal-orbit": {
        const ghost = move.type === "ghost-lantern";
        const count = ghost ? 3 : 5;
        const radii = ghost ? [76, 110, 140] : [107, 152, 107, 152, 107];
        h.shapes = usable(Array.from({ length: count }, (_, i) => {
          const angle = h.angle + (i + .4) * TAU / count;
          const orbit = radii[i];
          return { ...along(foot, angle, orbit, ghost ? 28 : 30), angle, orbit };
        }));
        break;
      }
      case "pound":
      case "feint":
        h.marks = [point(p.x, p.y, move.type === "feint" ? 88 : h.index === 0 ? 104 : 76)];
        break;
      case "oni-leap": {
        const reach = Math.min(distance(foot, p), options.oniLeapRange || 480);
        const steps = Math.max(1, Math.ceil(reach / 8));
        let end = foot;
        for (let i = 1; i <= steps; i++) {
          const next = along(foot, angle, reach * i / steps, oniLeapRadius);
          if (blocked(next.x, next.y - h.offset, oniBodyRadius, end.x, end.y - h.offset)) break;
          end = next;
        }
        if (distance(foot, end) < 24 && distance(end, p) > oniLeapRadius) return false;
        const outside = q => distance(end, q) > oniLeapRadius + 16;
        const dodgeTime = move.warning + oniAirTime;
        if ((h.finaleBeat || h.smashBeat) && distance(end,p) > oniLeapRadius) return false;
        if (!h.finaleBeat && !h.smashBeat && !outside(p) && !root.BOSS_AI.walkingExit(p, { ...options, escapeBlocked: blocked },
          dodgeTime, dodgeTime, [outside])) return false;
        h.marks = [point(end.x, end.y, oniLeapRadius)];
        if (!h.finaleBeat || h.smashBeat) return true;
        break;
      }
      case "oni-spin":
        h.spin = { heading: angle, turn: 0, nextHit: 0 };
        h.shapes = [point(foot.x, foot.y, oniSpinRadius)];
        return true;
      case "body-rush": {
        if (h.oni) {
          // M6-02-R2: requested length is clamped to 520..1050; lane() still
          // clips at walls, and a lane clipped below 480 is not a rush at
          // all (caller retries / approaches instead of a short dash).
          const requested = Math.max(oniRushMinLength, Math.min(oniRushMaxLength, distance(foot,p)+80));
          h.dash = lane(foot, angle, requested, oniBodyRadius, blocked, h.offset, true);
          if (!h.dash) break;
          const actual = Math.hypot(h.dash.endX - h.dash.x, h.dash.endY - h.dash.y);
          if (actual < oniRushMinActual) { h.dash = null; break; }
          h.dash.r = oniRushRadius;
          h.lanes = [h.dash];
          h.rushPrep = oniRushPrep; h.rushWarn = oniRushWarn;
          h.duration = h.rushPrep + h.rushWarn;
          h.rushDuration = Math.max(.22, actual / oniRushSpeed);
        } else {
          h.dash = lane(foot, angle, 288, oniBodyRadius, blocked, h.offset, false);
          if (h.dash) h.lanes = [h.dash];
        }
        break;
      }
      case "roots": {
        const growth = lane(foot, angle, Math.max(224, distance(foot, p) + 72), 20, blocked);
        if (growth) {
          const length = distance(foot, { x: growth.endX, y: growth.endY });
          h.marks = usable([.27, .59, .93].map(u => along(foot, angle, length * u, 49)));
          h.lanes = [growth];
        }
        break;
      }
      case "root-field":
        h.marks = usable([point(p.x, p.y, 62), along(p, angle - 1.63, 97, 53),
          along(p, angle + 1.63, 97, 53), along(p, angle, 96, 48)]);
        break;
      case "fan":
        h.lanes = strips([-.94, -.49, 0, .49, .94].map(a => a + angle), foot, 31, 288);
        break;
      case "crosswind":
        h.lanes = [angle - .82, angle + .82].flatMap(a =>
          strips([a], along(p, a + Math.PI, 136, 26), 26, 288));
        break;
      case "blade":
        h.lanes = strips([angle - .38, angle, angle + .38], foot, 28, 296);
        break;
      case "oni-final-slash":
        h.lanes = strips([angle], foot, 28, 296);
        break;
      case "pincer":
        h.lanes = [-1, 1].flatMap(side => {
          const flank = along(p, angle + side * Math.PI / 2, 153, 34);
          return usable([flank]).flatMap(origin => strips([heading(origin, p) - side * .17], origin, 34, 220));
        });
        break;
      case "shifting-rail":
        h.lanes = [-1, 1].flatMap(side => {
          const outer = along(p, angle + side * Math.PI / 2, 118, 32);
          const origin = along(outer, angle + Math.PI, 124, 32);
          return usable([origin]).flatMap(start => strips([heading(start, p) + side * .37], start, 32, 326));
        });
        break;
      case "river-sweep":
        h.lanes = [-1, 1].flatMap(side => {
          const bank = along(p, angle + side * Math.PI / 2, 174, 37);
          return usable([bank]).flatMap(start => strips([heading(start, p)], start, 37, 244));
        });
        break;
      case "outward-ring":
      case "inward-ring": {
        const expanding = move.type === "outward-ring";
        h.shapes = usable(orbitLocations(h, 0, expanding)).map(spot => ({ ...spot, startedAt: heading(h.target, spot) }));
        h.trails = h.shapes.map(spot => {
          const end = along(h.target, spot.startedAt + .82, expanding ? 250 : 19, 30);
          return lane(spot, heading(spot, end), distance(spot, end), 30, blocked);
        }).filter(Boolean);
        break;
      }
    }
    if (move.type === "feint") return true;
    if (!h.lanes.length && !h.marks.length && !h.shapes.length) return false;
    if (h.finaleBeat) return true;
    const outside = q => !h.marks.some(m => distance(m, q) <= m.r + 12) &&
      ![...h.lanes, ...(h.trails || [])].some(strip => onLane(q, { ...strip, r: strip.r + 12 })) &&
      !h.shapes.some(m => distance(m, q) <= m.r + 12);
    if (outside(p)) return true;
    // For the oni rush the prep stays fixed at 0.20s; any walking-exit
    // extension lengthens only the ground-warning portion.
    const isOniRush = h.oni && move.type === "body-rush" && h.dash;
    const baseWarning = isOniRush ? h.rushPrep + h.rushWarn : move.warning;
    const exit = root.BOSS_AI.walkingExit(p, { ...options, escapeBlocked: blocked }, baseWarning,
      baseWarning + .25, [outside]);
    if (!exit) return false;
    h.duration = exit.warning;
    if (isOniRush) h.rushWarn = h.duration - h.rushPrep;
    return true;
  }

  function moveOrbits(h, p, blocked, dt, chase) {
    for (const shape of h.shapes) {
      const angle = shape.angle + dt * (chase ? 0 : h.moves[h.index].type === "petal-orbit" ? 1.95 : 1.12);
      let next = along(h.source, angle, shape.orbit, shape.r);
      if (chase) {
        const aim = heading(shape, p);
        next = along(shape, aim, Math.min(distance(shape, p), 133 * dt), shape.r);
      }
      shape.angle = angle;
      if (!blocked(next.x, next.y, 20, shape.x, shape.y)) Object.assign(shape, next);
    }
  }

  function travellingHeads(h, u) {
    const { type } = h.moves[h.index];
    return h.lanes.map((strip, i) => {
      let progress = u;
      if (type === "blade") progress = Math.max(0, Math.min(1, (u - i * .16) / .68));
      if (type === "river-sweep") {
        const time = Math.max(0, Math.min(1, (u - i * .18) / .82));
        progress = 1 - Math.abs(2 * time - 1);
      }
      return blend(strip, { x: strip.endX, y: strip.endY }, progress);
    });
  }

  function poundHit(h, p, blocked, move, hitSpectators) {
    const mark = h.marks[0];
    const contact = target => distance(mark,target) <= mark.r &&
      !blocked(target.x,target.y,6,mark.x,mark.y) ? mark : null;
    hitSpectators?.(h,move.damage,contact,90,true);
    if (h.hit || !contact(p)) return null;
    h.hit = true;
    return { damage: move.damage, kind: move.type, x: mark.x, y: mark.y };
  }

  function sweptContact(from, to, p, blocked) {
    const dx = to.x-from.x, dy = to.y-from.y;
    const lengthSquared = dx*dx+dy*dy;
    const t = lengthSquared ? Math.max(0,Math.min(1,((p.x-from.x)*dx+(p.y-from.y)*dy)/lengthSquared)) : 0;
    const nearest = blend(from,to,t);
    return distance(nearest,p) <= to.r && !blocked(p.x,p.y,6,nearest.x,nearest.y) ? nearest : null;
  }

  function startFinaleBeat(e, p, options, escapeBlocked, finale) {
    const moves = [party["night-town"][3][1], oniLeap, ["oni-final-slash", "狼牙終斬", .94, .20, 18]];
    const recovery = [.36,.58,.28];
    while (finale.next < moves.length) {
      const beat = finale.next++;
      const [type,title,warning,active,damage] = moves[beat];
      const h = {kind:"c3aSignature",x:e.x,y:e.y,index:0,oni:true,finaleBeat:beat+1,c3aV2Art:artId("oni"),
        offset:options.bossVisualFootOffsetY,moves:[{type,title,warning,active,damage,recovery:recovery[beat]}]};
      const loaded = loadBeat(h,e,p,options);
      const lane = h.lanes[0], mark = h.marks[0];
      if (!loaded || (lane && !onLane(p,lane))) {
        // The pursuit footprint is smaller than the rush body and can leave
        // the boss against a wall. Take one short step before locking.
        if (beat !== 1 && finale.adjustedBeat !== beat) {
          const adjusted = finaleApproach(e,p,options,h);
          if (adjusted) {
            e.hazard = adjusted;
            finale.adjustedBeat = beat;
            finale.next = beat;
            return true;
          }
        }
        (finale.skipped ??= []).push({beat:beat+1,reason:loaded?"out of reach":"blocked trajectory"});
        continue;
      }
      const outside = mark ? q => distance(mark,q) > mark.r+16 : q => !onLane(q,{...lane,r:lane.r+12});
      const airTime = mark ? oniAirTime : 0;
      // M6-02-R2: rush beats keep the fixed 0.20s prep; extension is warning only.
      const baseWarning = h.rushPrep != null ? h.rushPrep + h.rushWarn : warning;
      const exit = root.BOSS_AI.walkingExit(p,{...options,escapeBlocked},baseWarning+airTime,
        baseWarning+airTime+(mark ? 0 : .25),[outside]);
      if (!exit) {
        (finale.skipped ??= []).push({beat:beat+1,reason:"no walking exit"});
        continue;
      }
      h.duration = exit.warning-airTime;
      if (h.rushPrep != null) h.rushWarn = h.duration - h.rushPrep;
      e.hazard = h;
      e.slamT = h.duration;
      return true;
    }
    return false;
  }

  function startSmashBeat(e, p, options, escapeBlocked, beat, count) {
    const [type,title,warning,active,damage] = oniLeap;
    const h = {kind:"c3aSignature",x:e.x,y:e.y,index:0,oni:true,smashBeat:beat,smashCount:count,
      c3aV2Art:artId("oni"),offset:options.bossVisualFootOffsetY,
      moves:[{type,title,warning,active,damage,recovery:.38}]};
    if (!loadBeat(h,e,p,options)) return false;
    const mark = h.marks[0];
    const outside = q => distance(mark,q) > mark.r+16;
    const escape = root.BOSS_AI.walkingExit(p,{...options,escapeBlocked},warning+oniAirTime,warning+oniAirTime+.24,[outside]);
    if (!escape) return false;
    h.duration = escape.warning-oniAirTime;
    e.hazard = h;
    e.slamT = h.duration;
    return true;
  }

  function finaleApproach(e, p, options, h) {
    const blocked = options.escapeBlocked;
    for (const distance of [32,64,96]) {
      for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const x = e.x+dx*distance, y = e.y+dy*distance;
        if (Math.hypot(p.x-x,p.y-y-h.offset) < 72 || blocked(x,y,16,e.x,e.y)) continue;
        const trial = {...h,x,y};
        if (!loadBeat(trial,{x,y},p,options) || !onLane(p,trial.lanes[0])) continue;
        return {kind:"oniAdvance",phase:"approach",t:0,duration:distance/210,
          x:e.x,y:e.y+h.offset,fromX:e.x,fromY:e.y,endX:x,endY:y,angle:Math.atan2(dy,dx),distance};
      }
    }
    return null;
  }

  function knockAlong(angle, remaining, duration) {
    return {dx:Math.cos(angle),dy:Math.sin(angle),remaining,duration};
  }

  function advanceSpin(h, e, p, dt, blocked, hitSpectators) {
    const spin = h.spin;
    const active = h.phase === "active";
    if (active) {
      const angle = Math.atan2(p.y - e.y - h.offset, p.x - e.x);
      const delta = Math.atan2(Math.sin(angle - spin.heading), Math.cos(angle - spin.heading));
      spin.heading += Math.max(-1.86 * dt, Math.min(1.86 * dt, delta));
      spin.turn += dt * 3.0;
    } else {
      spin.turn += dt * 2.1 * Math.max(0, 1 - h.t / .34);
    }
    const speed = active ? 254 * Math.min(1, .45 + h.t / .24) : 86 * Math.max(0, 1 - h.t / .26);
    const previous = point(e.x,e.y+h.offset,oniSpinRadius);
    const step = along(e, spin.heading, speed * dt, oniBodyRadius);
    if (speed && !blocked(step.x, step.y, oniBodyRadius, e.x, e.y)) {
      e.x = step.x;
      e.y = step.y;
    }
    const spot = h.shapes[0];
    spot.x = e.x;
    spot.y = e.y + h.offset;
    h.x = e.x;
    h.y = e.y;
    if (!active) return null;
    const contact = target => sweptContact(previous,spot,target,blocked);
    hitSpectators?.(h,h.moves[h.index].damage,contact,110,false);
    if (h.t < spin.nextHit || !contact(p)) return null;
    spin.nextHit = h.t + .52;
    const away = distance(spot,p) > .001 ? heading(spot,p) : spin.heading;
    return { damage: h.moves[h.index].damage, kind: "oni-spin", x: spot.x, y: spot.y, knock:knockAlong(away,220,.29) };
  }

  function advance(e, p, dt, options) {
    const h = e.hazard;
    const move = h.moves[h.index];
    const blocked = options.escapeBlocked || options.blocked || noWall;
    const hitSpectators = h.oni ? options.hitSpectators : null;
    h.t = Math.min(h.duration, h.t + dt);
    const u = h.t / Math.max(.001, h.duration);
    const ghost = move.type === "ghost-lantern";
    const movingOrbs = ghost || move.type === "petal-orbit";

    if (movingOrbs && h.phase !== "recovery") moveOrbits(h, p, blocked, dt, ghost && h.phase === "active");
    if (h.phase === "telegraph") {
      e.slamT = h.duration - h.t;
      if (h.t >= h.duration) {
        h.phase = move.type === "oni-leap" ? "air" : move.type === "feint" ? "recovery" : "active";
        h.t = 0;
        h.duration = h.phase === "air" ? oniAirTime
          : h.rushDuration || move.active || .15;
        if (!movingOrbs && h.lanes.length && !h.marks.length) h.shapes = travellingHeads(h, 0);
      }
      return result();
    }

    if (h.phase === "air") {
      const mark = h.marks[0];
      const travel = u * u * (3 - 2 * u);
      e.x = h.source.x + (mark.x - h.source.x) * travel;
      e.y = h.source.y + (mark.y - h.source.y) * travel - h.offset;
      if (u < 1) return result();
      h.phase = "active";
      h.t = 0;
      h.duration = move.active;
      mark.active = true;
      return { ...result(false, poundHit(h, p, blocked, move, hitSpectators)), landed: true };
    }

    if (h.phase === "active") {
      const spinHit = move.type === "oni-spin" ? advanceSpin(h, e, p, dt, blocked, hitSpectators) : null;
      let rushHit = null;
      let rushSweep = null;
      const slash = move.type === "oni-final-slash" && h.lanes[0];
      const slashEnd = slash && point(slash.endX,slash.endY,slash.r);
      const slashHitPillar = slash && !h.slashLanded && e.oniPillar && !e.oniPillar.broken &&
        !!sweptContact(slash,slashEnd,e.oniPillar,blocked);
      if (slash) h.slashLanded = true;
      if (h.dash) {
        const previous = point(e.x,e.y+h.offset,h.dash.r);
        const step = blend(h.dash, { x: h.dash.endX, y: h.dash.endY }, u);
        if (!blocked(step.x, step.y - h.offset, h.oni ? oniBodyRadius : h.dash.r, e.x, e.y)) {
          e.x = step.x;
          e.y = step.y - h.offset;
        }
        h.shapes = [point(e.x, e.y + h.offset, h.dash.r)];
        if (h.oni) {
          const end = h.shapes[0];
          if (hitSpectators) rushSweep = (stop = end) =>
            hitSpectators(h,move.damage,target=>sweptContact(previous,stop,target,blocked),140,true);
          if (!h.hit) rushHit = sweptContact(previous,end,p,blocked);
        }
      } else if (h.lanes.length && !h.marks.length) {
        h.shapes = travellingHeads(h, u);
      } else if (move.type === "outward-ring" || move.type === "inward-ring") {
        const expanding = move.type === "outward-ring";
        for (const spot of h.shapes) {
          const next = along(h.target, spot.startedAt + u * .82, expanding ? 21 + 229 * u : 248 - 229 * u, spot.r);
          if (!blocked(next.x, next.y, 20, spot.x, spot.y)) Object.assign(spot, next);
        }
      }
      for (const [i, mark] of h.marks.entries()) {
        const at = i * .57 / Math.max(1, h.marks.length - 1);
        mark.active = u >= at && u <= at + (h.marks.length === 1 ? 1 : .42);
      }
      const contact = h.oni && h.dash ? rushHit :
        slash ? !h.hit && sweptContact(slash,slashEnd,p,blocked) :
        move.type !== "oni-spin" && move.type !== "oni-leap" && !h.hit && [...h.shapes, ...h.marks.filter(mark => mark.active)]
        .find(q => distance(q, p) <= q.r && !blocked(p.x, p.y, 6, q.x, q.y));
      const leapHit = move.type === "oni-leap" ? poundHit(h, p, blocked, move, hitSpectators) : null;
      let rushStopped = false;
      if (h.t >= h.duration) {
        h.phase = "recovery";
        h.t = 0;
        h.duration = move.recovery ?? (move.type === "oni-leap" || move.type === "oni-spin" ? .90 :
          h.index + 1 < h.moves.length ? .20 : 1.35);
        e.slamRecoverT = h.duration;
        // One-shot stop instant for the game layer's dust/shake feedback.
        rushStopped = !!(h.oni && h.dash && move.type === "body-rush");
      }
      if (!contact) return {...result(false, spinHit || leapHit), ...(slashHitPillar && {slashHitPillar}), ...(rushSweep && {rushSweep}), ...(rushStopped && {rushStopped:true})};
      h.hit = true;
      const hit = { damage: move.damage, kind: move.type, x: contact.x, y: contact.y };
      if (h.oni && h.dash) hit.knock = knockAlong(h.dash.angle,280,.33);
      return {...result(false, hit), ...(slashHitPillar && {slashHitPillar}), ...(rushSweep && {rushSweep}), ...(rushStopped && {rushStopped:true})};
    }

    if (move.type === "oni-spin") advanceSpin(h, e, p, dt, blocked);
    e.slamRecoverT = h.duration - h.t;
    if (h.t < h.duration) return result();
    h.index++;
    if (h.index < h.moves.length && loadBeat(h, e, p, options)) return result();
    delete e.hazard;
    e.slamT = e.slamRecoverT = 0;
    e.attackCd = 2.3;
    return result(false, null, true);
  }

  function step(e, player, dt, options) {
    const active = e?.hazard?.kind === "c3aSignature";
    const specs = party[options.stageId]?.[e?.bossIndex];
    if (!active && (options.c3aBossVersion !== "v2" || !specs ||
        !root.BOSS_AI.officialCandidate(e, options, options.stageId))) return null;
    if (e.hp <= 0) {
      delete e.hazard;
      return result();
    }
    if (e.shield || e.revealT > 0 || options.paused || dt <= 0 || !player) return result();
    if (active) return advance(e, player, dt, options);
    if (e.hazard) return null;
    if (e.attackCd > 0) e.attackCd = Math.max(0, e.attackCd - dt);
    const [id, ...patterns] = specs;
    const oni = id === "oni" && e.final && options.nightTownOniMoves === true;
    const half = !(oni && (options.oniBreach || options.oniSmash)) && e.hp <= e.max * .5;
    const cast = (e.oniCast || 0) % (half ? 2 : 3);
    const opensWithLeap = oni && !half && cast === 0;
    if (e.attackCd > 0 || distance(e, player) >= (opensWithLeap ? (options.oniLeapRange || 480) + 88 : 365)) return result();
    const halfCombos = { oni: 1, "flower-tengu": 2, "harbor-ogre": 1, "shuten-doji": 1, "snow-lion": 1, "language-core": 1 };
    const available = oni ? (cast === 1 ? [oniSpin] : half ? [patterns[0], oniLeap, patterns[2]] :
      opensWithLeap ? [oniLeap] : [patterns[0]]) :
      !half && halfCombos[id] ? patterns.slice(0, halfCombos[id]) : patterns;
    const moves = available.map(([type, title, warning, active, damage]) => ({ type, title, warning, active, damage }));
    const h = { kind: "c3aSignature", x: e.x, y: e.y, index: 0, moves, oni, c3aV2Art: artId(id),
      offset: options.bossVisualFootOffsetY || 0 };
    if (!loadBeat(h, e, player, options)) {
      if (oni) e.oniCast = (e.oniCast || 0) + 1;
      e.attackCd = 1.25;
      return result();
    }
    if (oni) e.oniCast = (e.oniCast || 0) + 1;
    e.hazard = h;
    e.slamT = h.duration;
    return result(true);
  }

  const api = { step, mediaForStage, startFinaleBeat, startSmashBeat };
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.C3A_V2_SIGNATURE = api;
})(typeof window !== "undefined" ? window : globalThis);
