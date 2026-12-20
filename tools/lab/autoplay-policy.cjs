"use strict";

const { randomFor } = require("../../js/game-skill-expansion.js");

const presets = {
  beginner: { accuracy: .66, learnedBonus: .12, reactionMs: 190, caution: .72, deliveryOil: .58, reserveDash: true },
  normal: { accuracy: .85, learnedBonus: .1, reactionMs: 115, caution: 1, deliveryOil: .72, reserveDash: true },
  expert: { accuracy: 1, learnedBonus: 0, reactionMs: 75, caution: 1.22, deliveryOil: .77, reserveDash: false }
};
const moves = [
  [[], 0, 0], [["d"], 1, 0], [["d", "s"], 1, 1], [["s"], 0, 1], [["a", "s"], -1, 1],
  [["a"], -1, 0], [["a", "w"], -1, -1], [["w"], 0, -1], [["d", "w"], 1, -1]
].map(([keys, x, y]) => ({ keys, x: x / (Math.hypot(x, y) || 1), y: y / (Math.hypot(x, y) || 1) }));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const at = (p, x, y, scale) => ({ x: p.x + x * scale, y: p.y + y * scale });
const angleDiff = a => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));

function walkable(scene, p) {
  const { minX = -Infinity, maxX = Infinity, minY = -Infinity, maxY = Infinity } = scene.bounds || {};
  const radius = 19;
  return p.x >= minX + radius && p.x <= maxX - radius && p.y >= minY + radius && p.y <= maxY - radius &&
    !scene.solids.some(s => Math.hypot(
      Math.max(s.x0 - p.x, p.x - s.x1, 0), Math.max(s.y0 - p.y, p.y - s.y1, 0)) < radius);
}

function clearLine(scene, a, b) {
  const n = Math.ceil(distance(a, b) / 17);
  for (let i = 1; i <= n; i++) {
    if (!walkable(scene, at(a, b.x - a.x, b.y - a.y, i / n))) return false;
  }
  return true;
}

// Search just the visible collision map. Use the closest reachable point when
// an order is beyond the loaded chunks or the destination sits inside a house.
function route(scene, goal) {
  const start = scene.player;
  const radius = 510;
  const delta = distance(start, goal);
  if (delta > radius) goal = at(start, goal.x - start.x, goal.y - start.y, radius / delta);
  if (clearLine(scene, start, goal)) return goal;
  const size = 36;
  const nodes = [{ x: start.x, y: start.y, gx: 0, gy: 0, cost: 0, score: distance(start, goal) }];
  const visited = new Map([["0,0", 0]]);
  let best = nodes[0];
  for (let count = 0; nodes.length && count < 220; count++) {
    nodes.sort((a, b) => b.score - a.score);
    const current = nodes.pop();
    if (distance(current, goal) < distance(best, goal)) best = current;
    if (current.first && distance(current, goal) < size * 2 && clearLine(scene, current, goal)) {
      return clearLine(scene, start, current) ? current : current.first;
    }
    for (const move of moves.slice(1)) {
      const dx = Math.sign(move.x), dy = Math.sign(move.y);
      const gx = current.gx + dx, gy = current.gy + dy;
      if (Math.abs(gx) > 15 || Math.abs(gy) > 15) continue;
      const id = gx + "," + gy;
      const cost = current.cost + Math.hypot(dx, dy) * size;
      if ((visited.get(id) ?? Infinity) <= cost) continue;
      const next = { x: start.x + gx * size, y: start.y + gy * size, gx, gy, cost };
      if (!clearLine(scene, current, next)) continue;
      visited.set(id, cost);
      next.score = cost + 1.15 * distance(next, goal);
      next.first = current.first || next;
      nodes.push(next);
    }
  }
  return best.first || goal;
}

function hazardRisk(p, h) {
  const x = p.x - h.x, y = p.y - h.y;
  const radial = Math.hypot(x, y);
  const angle = h.angle || 0;
  const ahead = x * Math.cos(angle) + y * Math.sin(angle);
  const side = y * Math.cos(angle) - x * Math.sin(angle);
  // Candidate zones (snapshot dangerZones) carry the exact render/judgement
  // shape: safe/preview/visual-only/decoy annotations are never danger,
  // capsules use both endpoints + paint radius, and paint extents already
  // include the player radius where the module defines them.
  if (h.candidate) {
    if (h.safe === true || h.preview === true || h.visualOnly === true ||
        h.visual === "decoy" || h.phantom === true) return 0;
    if ((h.type === "lane" || h.type === "strip" || h.type === "capsule" ||
         h.paintShape === "capsule" || h.shape === "capsule") &&
        Number.isFinite(h.endX) && Number.isFinite(h.endY)) {
      const r = h.paintR || h.r || 18;
      const dx = h.endX - h.x, dy = h.endY - h.y;
      const len2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, (x * dx + y * dy) / len2));
      const d = Math.hypot(x - dx * t, y - dy * t);
      return d <= r ? .95 : Math.max(0, 1 - (d - r) / 70) * .5;
    }
    if (h.type === "sector" && Number.isFinite(h.r)) {
      const inner = Number.isFinite(h.inner) ? h.inner : 0;
      if (radial < inner || radial > h.r) return 0;
      const diff = Math.abs(Math.atan2(Math.sin(Math.atan2(y, x) - angle), Math.cos(Math.atan2(y, x) - angle)));
      return diff <= (h.half || Math.PI) ? .85 : 0;
    }
    if (h.type === "storm") {
      if (radial <= (h.inner || 0) || radial > (h.reach || Infinity)) return 0;
      const diff = Math.abs(Math.atan2(Math.sin(Math.atan2(y, x) - (h.gapAngle || 0)), Math.cos(Math.atan2(y, x) - (h.gapAngle || 0))));
      return diff < (h.gapHalf || 0) ? 0 : .75;
    }
    if (h.paintShape === "roundedRect" && Number.isFinite(h.paintRx) && Number.isFinite(h.paintRy)) {
      const cr = Math.min(h.paintCornerR || 18, h.paintRx, h.paintRy);
      const qx = Math.max(0, Math.abs(x) - (h.paintRx - cr));
      const qy = Math.max(0, Math.abs(y) - (h.paintRy - cr));
      const d = Math.hypot(qx, qy) - cr;
      return d <= 0 ? .9 : Math.max(0, 1 - d / 50) * .45;
    }
    if (h.paintShape === "disc" && Number.isFinite(h.paintR)) {
      return radial <= h.paintR ? .9 : Math.max(0, 1 - (radial - h.paintR) / 50) * .45;
    }
    if (h.type === "circle" && Number.isFinite(h.r)) {
      const r = h.r + 18;
      return radial <= r ? .9 : Math.max(0, 1 - (radial - r) / 50) * .45;
    }
    if (h.type === "rect" && Number.isFinite(h.rx) && Number.isFinite(h.ry)) {
      const d = Math.hypot(Math.max(0, Math.abs(x) - h.rx), Math.max(0, Math.abs(y) - h.ry));
      return d <= 18 ? .9 : Math.max(0, 1 - (d - 18) / 50) * .45;
    }
  }
  if (h.kind === "charge") return (ahead > -48 && ahead < (h.length || 400) + 45) ? Math.max(0, 1 - Math.abs(side) / ((h.r || 70) + 32)) : 0;
  if (h.kind === "ring") {
    if (angleDiff(Math.atan2(y, x) - (h.gapAngle || 0)) < (h.gapWidth || 1.5) * .43) return 0;
    return radial < 405 ? .38 : 0;
  }
  if (h.kind === "tidalFan") return radial < (h.r || 490) + 37 && angleDiff(Math.atan2(y, x) - angle) < 1.14 ? .73 : 0;
  if (h.kind === "tide") return Math.abs(ahead) < 350 && Math.abs(side - h.safeOffset) > h.safeWidth * .42 ? .52 : 0;
  const dx = h.rx && h.angle !== undefined ? ahead : x;
  const dy = h.ry && h.angle !== undefined ? side : y;
  const normalized = Math.hypot(dx / ((h.rx || h.r || 95) + 28), dy / ((h.ry || h.r || 95) + 28));
  return Math.max(0, 1 - normalized * .72) * (normalized < 1 ? 1 : .4);
}

function danger(scene, p, seconds, caution) {
  let score = 0;
  for (const e of scene.enemies) {
    const startDistance = distance(scene.player, e);
    if (startDistance > 250 || e.shield) continue;
    const advance = Math.min(startDistance, seconds * (e.speed ?? (e.type === "boss" ? 72 : 95))) / (startDistance || 1);
    const future = at(e, scene.player.x - e.x, scene.player.y - e.y, advance);
    const minimum = e.type === "boss" ? 72 : e.type === "tank" ? 55 : 43;
    score += Math.max(0, 1 - distance(p, future) / minimum) * (e.type === "boss" ? 145 : 80);
  }
  for (const bullet of scene.bullets) {
    const future = at(bullet, bullet.vx, bullet.vy, seconds);
    score += 88 * Math.max(0, 1 - distance(p, future) / 46);
  }
  for (const h of scene.hazards) {
    score += hazardRisk(p, h) * (h.phase === "active" || h.remaining < .35 ? 145 : 104);
  }
  return score * caution;
}

const weaponPriority = { katana: 20, thunder: 18, barrier: 16, fire: 13, hamaya: 12, needle: 10,
  seal_nail: 7, shikigami: 9, wind_hole: 10, ice_ball: 9, boom: 10, spider_silk: 8, ink_trail: 9 };
function chooseCard(scene) {
  const power = Object.values(scene.weaponLevels).reduce((total, rank) => total + rank, 0);
  const ratio = scene.oil / scene.maxOil;
  const score = ({ id }) => {
    const [type, skill, rank] = id.split(":");
    if (type === "weapon") return 35 + (weaponPriority[skill] || 0) + Number(rank) * 4 + (Number(rank) === 5 ? 17 : 0);
    if (type === "mutation") return 60 + (weaponPriority[skill] || 0) / 3;
    if (skill === "oil_heal") return ratio < .42 ? 105 : 4;
    if (skill === "oil_max") return ratio < .83 ? 88 : type === "late" ? 40 : 68;
    if (skill === "shield") return scene.passives?.shield ? 40 : ratio < .65 ? 80 : 52;
    if (skill === "dmg" || skill === "rate") return power >= 8 || type === "late" ? 85 : 48;
    if (skill === "mag") return power < 8 ? 31 : 64;
    if (skill === "spd" || skill === "reach" || skill === "crit") return power < 8 ? 42 : 66;
    return type === "late" ? 41 : type === "coins" ? 0 : 30;
  };
  return scene.choices.reduce((best, card, index) => score(card) > score(scene.choices[best]) ? index : best, 0);
}

function createPolicy(seed, config, tactics, experiment) {
  const random = randomFor(seed ^ 0x82957731);
  const learned = new Map();
  let parcelWord = null, parcelIndex = null, bossWord = null, bossIndex = null;
  let lastKeys = "", orbit = seed % 2 ? 1 : -1;
  // Last valid unit heading for the degenerate coincident case (d < 1):
  // the orbit target must not collapse onto the enemy. Only exact-overlap
  // frames take this path; every d >= 1 decision is bit-identical to
  // before, so same-seed V1/V2 comparisons stay valid.
  let lastUnit = null;
  const unitFrom = (p, e) => {
    const d = distance(p, e);
    if (d >= 1) { lastUnit = { x: (p.x - e.x) / d, y: (p.y - e.y) / d }; return lastUnit; }
    return lastUnit || { x: 1, y: 0 };
  };
  const idle = reason => ({ keys: [], reason });
  const press = (key, reason) => ({ ...idle(reason), press: key });
  function guess(word, correct, available) {
    const wrong = available.filter(index => index !== correct);
    if (!wrong.length || correct < 0 || random() < Math.min(1, config.accuracy + (learned.get(word) || 0) * config.learnedBonus)) return correct;
    return wrong[Math.floor(random() * wrong.length)];
  }
  function movement(scene, target, reason, avoidPads = []) {
    if (!target) return idle(reason);
    const goal = route(scene, target);
    const planned = tactics?.movement?.(scene, goal, target, reason, avoidPads);
    if (planned) return planned;
    const p = scene.player;
    let best = null;
    const safeReading = scene.job?.reading;
    const risk = (point, t) => (safeReading ? 0 : danger(scene, point, t, config.caution)) +
      avoidPads.reduce((sum, pad) => sum + (distance(pad, point) < 42 ? 100 : 0), 0);
    for (const move of moves) {
      const step = Math.min(scene.speed * .29, Math.max(22, distance(p, goal)));
      const point = at(p, move.x, move.y, step);
      if (!clearLine(scene, p, point)) continue;
      const score = distance(p, goal) - distance(point, goal) -
        risk(point, .29) - .45 * risk(at(p, move.x, move.y, step * .55), .15) +
        (move.keys.join("") === lastKeys && move.keys.length ? 3 : 0);
      if (!best || score > best.score) best = { ...move, point, score };
    }
    if (!best) return idle("route-blocked");
    lastKeys = best.keys.join("");
    const urgent = risk(p, .23) > 34 && risk(best.point, .29) + 16 < risk(p, .23);
    const travel = !config.reserveDash && reason === "pickup" && distance(p, target) > 350 && risk(best.point, .29) < 16;
    const dash = scene.dashCd <= 0 && !safeReading && best.keys.length > 0 && (urgent || travel) &&
      clearLine(scene, p, at(p, best.x, best.y, 145));
    return { keys: best.keys, dash, reason, target };
  }
  function faceAttack(scene, enemy) {
    const sword = scene.sword;
    if (!sword || sword.cooldown > .19 || enemy.shield || tactics?.avoidMelee?.(scene, enemy)) return null;
    const point = scene.player;
    const d = distance(point, enemy);
    const bearing = Math.atan2(enemy.y - point.y, enemy.x - point.x);
    const precision = sword.awakened ? Math.min(.68, Math.atan2(150, d)) : .88;
    const minRange = enemy.type === "boss" ? 78 : 55;
    const maxRange = sword.awakened ? Math.min(455, sword.reach * .89) : sword.reach * .95;
    const seconds = Math.max(.10, config.reactionMs / 1000);
    if (d < minRange || d > maxRange + 26) return null;
    if (d <= maxRange && angleDiff(scene.face - bearing) < precision &&
        danger(scene, point, seconds, config.caution) < 33) return idle("face-attack");
    const step = scene.speed * seconds;
    const aim = moves.slice(1).reduce((best, move) => {
      const next = at(point, move.x, move.y, step);
      const error = angleDiff(Math.atan2(move.y, move.x) - bearing);
      if (error >= precision || !clearLine(scene, point, next) || distance(next, enemy) < minRange) return best;
      const risk = danger(scene, next, seconds, config.caution);
      if (risk > 33) return best;
      const score = error * 40 + risk;
      return !best || score < best.score ? { keys: move.keys, score } : best;
    }, null);
    return aim && { keys: aim.keys, reason: "aim-katana", target: enemy };
  }
  function decide(scene) {
    if (!scene.ready && scene.ready !== undefined) return idle("art-loading");
    if (scene.tutorial) return press("Escape", "dismiss-tutorial");
    if (scene.state === "levelup") {
      if (scene.choiceReady === false || scene.choices.length === 0) return idle("card-cooldown");
      const index = experiment?.card?.(scene) ?? (tactics ? tactics.card(scene) : chooseCard(scene));
      return press(String(index + 1), scene.choices[index].id);
    }
    if (scene.state === "charmswap") return press("Escape", "keep-charms");
    if (scene.state === "pause") return press("Escape", "resume");
    if (scene.state !== "play") return idle(scene.state);
    if (scene.dashT > 0) return idle("dashing");
    const { player: p, job, bossQuiz, oil, maxOil } = scene;
    if (!job) parcelWord = null;
    if (!bossQuiz) bossWord = null;
    if (bossQuiz?.ready) {
      if (bossWord !== bossQuiz.word || !bossQuiz.available.includes(bossIndex)) {
        bossWord = bossQuiz.word;
        bossIndex = guess(bossQuiz.word, bossQuiz.correct, bossQuiz.available);
      }
      if (bossIndex >= 0) return press(String(bossIndex + 1), "boss-answer-" + (bossIndex + 1));
    }
    if (job) {
      if (parcelWord !== job.word || parcelIndex === null) {
        parcelWord = job.word;
        parcelIndex = null;
        if (job.correct >= 0) {
          parcelIndex = guess(job.word, job.correct, job.pads.filter(pad => pad.available).map(pad => pad.index));
          learned.set(job.word, (learned.get(job.word) || 0) + 1);
        }
      }
      const pad = job.pads.find(row => row.index === parcelIndex && row.available);
      if (pad && distance(p, pad) < 24) return idle("hold-answer-" + (pad.index + 1));
      return movement(scene, pad || at(job.to, 0, 1, 115), pad ? "delivery-answer" : "delivery-reading",
        job.pads.filter(row => row !== pad));
    }
    const escape = experiment?.escape?.(scene) ?? tactics?.escape(scene);
    if (escape) return escape;
    const bosses = scene.enemies.filter(e => e.type === "boss" && (tactics?.acceptBoss?.(e) ?? true));
    const nearest = (list, score) => list.reduce((best, x) => !best || score(x) < score(best) ? x : best, null);
    const boss = nearest(bosses, e => tactics ? tactics.bossScore(scene, e) : distance(e, p) * .42 + e.hp * .2 - (e.final ? 950 : 0));
    const pickup = nearest(scene.orders.filter(o => o.life > Math.max(.3, distance(o.pickup, p) / scene.speed + 1)),
      o => distance(o.pickup, p) + .27 * distance(o.pickup, o.to) + (tactics?.pickupCost?.(scene, o) ?? 0));
    const deliveryOil = tactics?.deliveryOil(scene, boss) ?? config.deliveryOil;
    const bossOil = tactics ? deliveryOil : Math.min(config.deliveryOil, .49);
    const wantsDelivery = scene.delivered < scene.goal || oil < deliveryOil * maxOil;
    const safeGem = !boss && experiment?.gem?.(scene);
    if (safeGem) return movement(scene, safeGem, "safe-gem");
    if (wantsDelivery && (!boss || oil < bossOil * maxOil || scene.delivered < scene.goal && !boss.final)) {
      if (scene.interact) return press("e", "pickup");
      if (pickup) return movement(scene, pickup.pickup, "pickup");
    }
    if (boss) {
      const swing = faceAttack(scene, boss);
      if (swing) return swing;
      const d = distance(p, boss);
      const x = (p.x - boss.x) / (d || 1), y = (p.y - boss.y) / (d || 1);
      if (d >= 1) lastUnit = { x, y };
      const experimentRange = !boss.shield && experiment?.bossRange?.(scene);
      const range = boss.shield ? 140 : experimentRange || (tactics?.combatRange?.(scene, boss) ?? (scene.sword?.awakened ? 283 : (scene.sword?.reach || 145) * .76));
      if (d > range + (experimentRange ? 25 : 70)) return movement(scene, boss, "approach-boss");
      if (scene.bounds && !walkable(scene, at(p, -y, x, orbit * 100))) orbit *= -1;
      if (d < 1) { const u = unitFrom(p, boss); return movement(scene,
        { x: boss.x + range * u.x - u.y * orbit * 56, y: boss.y + range * u.y + u.x * orbit * 56 }, "orbit-boss"); }
      return movement(scene, { x: boss.x + range * x - y * orbit * 56, y: boss.y + range * y + x * orbit * 56 }, "orbit-boss");
    }
    const enemy = nearest(scene.enemies, e => distance(e, p));
    const gem = nearest(scene.gems.filter(g => walkable(scene, g)), g => distance(g, p) / Math.min(3, Math.sqrt(g.v || 1)));
    if (gem && distance(p, gem) < 380) return movement(scene, gem, "gems");
    if (scene.interact && oil < maxOil * .93) return press("e", "pickup");
    if (gem) return movement(scene, gem, "gems");
    if (enemy) {
      const swing = faceAttack(scene, enemy);
      if (swing) return swing;
      const d = distance(p, enemy);
      const range = tactics?.combatRange?.(scene, enemy) ?? 101;
      if (d > (tactics?.combatRange ? range + 45 : 130)) return movement(scene, enemy, "engage");
      if (d >= 1) lastUnit = { x: (p.x - enemy.x) / d, y: (p.y - enemy.y) / d };
      if (d < 1) { const u = unitFrom(p, enemy); return movement(scene,
        { x: enemy.x + range * u.x - u.y * 68 * orbit, y: enemy.y + range * u.y + u.x * 68 * orbit }, "kite"); }
      const x = (p.x - enemy.x) / (d || 1), y = (p.y - enemy.y) / (d || 1);
      return movement(scene, { x: enemy.x + range * x - y * 68 * orbit, y: enemy.y + range * y + x * 68 * orbit }, "kite");
    }
    return idle("await-spawn");
  }
  return { decide };
}

module.exports = { createPolicy, chooseCard, presets, moves, distance, at, walkable, clearLine, hazardRisk, danger };
