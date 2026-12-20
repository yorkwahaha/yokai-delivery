"use strict";

const { createPolicy, chooseCard: chooseV1Card, moves, distance, at, walkable, clearLine, hazardRisk, danger } = require("./autoplay-policy.cjs");
const { randomFor } = require("../../js/game-skill-expansion.js");

const ranged = { thunder: 260, hamaya: 300, needle: 215, ice_ball: 190, boom: 175, shikigami: 170 };
const area = new Set(["barrier", "fire", "wind_hole", "thunder", "ice_ball", "ink_trail", "spider_silk"]);
const tempo = new Set(["katana", "barrier", "needle", "hamaya", "spider_silk", "ice_ball", "wind_hole"]);

// v2-gems thresholds, anchored to the shipped v1-gems gates
// (tools/lab/autoplay-a6.cjs: oil ratio .66, distance cap 235, clear-line
// and mud checks) plus V2's own scales: endpoint pressure stays below the
// crowd-escape limit (65 at expert accuracy) and hazard risk mirrors the
// avoidMelee zone threshold. Time/cooldown bound the detour so neither a
// gem loop nor a delivery loop can form.
const GEM_DETOUR = Object.freeze({
  maxDistance: 235, minOilRatio: .66, maxSeconds: 3, cooldownSeconds: 6,
  arriveRadius: 40, maxEndpointPressure: 45, maxHazardRisk: .5
});

function combatRange(scene, enemy) {
  const levels = scene.weaponLevels || {};
  const sword = scene.sword?.awakened ? 270 : (scene.sword?.reach || 145) * .75;
  const reach = Object.entries(ranged).reduce((max, [id, radius]) =>
    levels[id] >= 2 ? Math.max(max, radius) : max, 0);
  if (enemy.type === "boss") return scene.sword?.awakened || !levels.katana ? Math.max(sword, reach) : sword;
  return Math.min(190, Math.max(101, reach * .68));
}

function exposure(scene, point, seconds, velocities) {
  let pressure = 0, contact = 0, count = 0;
  for (const enemy of scene.enemies) {
    const near = distance(scene.player, enemy);
    if (near > 430 || enemy.shield) continue;
    const observed = velocities.get(enemy.id);
    const speed = enemy.speed ?? 90;
    const fallback = Math.min(speed * seconds, near) / (near || 1);
    const future = observed ? at(enemy, observed.x, observed.y, seconds) :
      at(enemy, scene.player.x - enemy.x, scene.player.y - enemy.y, fallback);
    const d = Math.min(distance(future, point), distance(enemy, point) + 15);
    const radius = enemy.type === "boss" ? 78 : enemy.type === "tank" ? 57 : 48;
    const direct = Math.max(0, 1 - d / radius);
    const nearby = Math.max(0, 1 - d / 126);
    if (nearby) count++;
    contact = Math.max(contact, direct);
    pressure += 91 * direct + 23 * nearby;
  }
  if (count > 2) pressure += (count - 2) * 8;
  for (const b of scene.bullets) pressure += 95 * Math.max(0, 1 - distance(point, at(b, b.vx, b.vy, seconds)) / 54);
  for (const h of scene.hazards) {
    const imminent = h.phase === "active" || (h.remaining ?? 0) <= seconds + .22;
    pressure += hazardRisk(point, h) * (imminent ? 164 : 71);
  }
  return { pressure, contact, count };
}

function walkChoice(scene, goal, config, velocities, { escape = false, avoidPads = [], history = [] } = {}) {
  const p = scene.player;
  const protectedRead = scene.job?.reading === true;
  const barrier = scene.job?.barrier;
  const inBarrier = point => barrier && Math.hypot((point.x - barrier.x) / barrier.rx, (point.y - barrier.y) / barrier.ry) < .94;
  const riskAt = (point, t) => {
    const combat = protectedRead && (!barrier || inBarrier(point)) ? 0 : exposure(scene, point, t, velocities).pressure;
    return combat * config.caution + avoidPads.reduce((sum, row) => sum + (distance(row, point) < 44 ? 105 : 0), 0) +
      (protectedRead && barrier && !inBarrier(point) ? 175 : 0);
  };
  const initialRisk = riskAt(p, .18);
  const step = Math.min(scene.speed * .36, Math.max(20, goal ? distance(p, goal) : 65));
  let best = null;
  for (const move of moves) {
    const end = at(p, move.x, move.y, step);
    if (!clearLine(scene, p, end)) continue;
    const progress = goal ? distance(p, goal) - distance(end, goal) : 0;
    const exposure = riskAt(end, .36) + .68 * riskAt(at(p, move.x, move.y, step * .45), .16);
    const edge = move.keys.length && !walkable(scene, at(p, move.x, move.y, step + 55)) ? (escape ? 27 : 8) : 0;
    const revisit = history.filter(point => distance(end, point) < 52).length * 11;
    const score = progress * (protectedRead ? 2.5 : 1.05) - exposure - revisit - edge - (move.keys.length ? 0 : 5);
    if (!best || score > best.score) best = { ...move, end, score, dash: false };
    if (!move.keys.length || protectedRead || scene.dashCd > 0) continue;
    const landing = at(p, move.x, move.y, 172);
    if (!clearLine(scene, p, landing)) continue;
    const landingRisk = riskAt(landing, .29) + .4 * riskAt(at(p, move.x, move.y, 215), .44);
    const escapeDash = initialRisk > 50 && landingRisk < initialRisk * .62;
    const travelDash = !config.reserveDash && goal && distance(p, goal) > 390 && landingRisk < 18 &&
      distance(p, goal) - distance(landing, goal) > 145;
    if (!escapeDash && !travelDash) continue;
    const dashScore = (goal ? Math.min(90, (distance(p, goal) - distance(landing, goal)) * .78) : 0) -
      landingRisk - (escapeDash ? 5 : 24) - (walkable(scene, at(p, move.x, move.y, 212)) ? 0 : 24);
    if (dashScore > best.score) best = { ...move, score: dashScore, dash: true };
  }
  return { keys: best?.keys || [], dash: !!best?.dash };
}

function crowdEscape(scene, config, velocities) {
  if (scene.job?.reading || scene.inv > .45) return null;
  const danger = exposure(scene, scene.player, .19, velocities);
  const limit = config.accuracy < .8 ? 99 : config.accuracy < .98 ? 78 : 65;
  if (danger.pressure < limit || (danger.contact < .34 && !scene.hazards.length)) return null;
  const action = walkChoice(scene, null, config, velocities, { escape: true });
  return action.keys.length ? { ...action, reason: "evade-crowd" } : null;
}

function chooseCard(scene, config, random) {
  const oil = scene.oil / scene.maxOil;
  const owned = Object.keys(scene.weaponLevels).filter(id => scene.weaponLevels[id] > 0);
  const localCrowd = scene.enemies.filter(e => e.type !== "boss" && distance(e, scene.player) < 170).length;
  const weight = ({ id }) => {
    const [type, skill, value] = id.split(":");
    const rank = Number(value);
    if (type === "weapon") {
      const usefulArea = area.has(skill) ? Math.min(15, localCrowd * 4) + (owned.some(id => area.has(id)) ? 0 : 12) : 0;
      const complementary = rank === 1 && !!ranged[skill] && owned.every(id => !ranged[id]) ? 11 : 0;
      const consolidate = rank > 1 && rank < 5 ? 8 : 0;
      const blade = skill === "katana" ? (config.accuracy >= .85 ? 29 : 17) : 0;
      return 42 + rank * 5 + (rank === 5 ? 28 : 0) + blade + consolidate + usefulArea + complementary;
    }
    if (type === "mutation") return 64 + (scene.weaponLevels[skill] || 0) * 3;
    if (skill === "oil_heal") return oil < .52 ? 122 : oil < .7 ? 70 : 12;
    if (skill === "oil_max") return oil < .8 ? 95 : 61;
    if (skill === "shield") return scene.passives?.shield ? 42 : localCrowd >= 4 || oil < .55 ? 96 : 62;
    if (skill === "spd") return (scene.passives?.spd ?? 0) === 0 && localCrowd >= 2 ? 94 : 57;
    if (skill === "rate") return 49 + owned.filter(id => tempo.has(id)).length * 11;
    if (skill === "dmg") return owned.length >= 2 ? 79 : 58;
    if (skill === "crit") return 49 + owned.filter(id => id === "katana" || !!ranged[id]).length * 8;
    if (skill === "reach") return 62;
    if (skill === "dash" || skill === "mag") return 53 + Math.min(13, localCrowd * 3);
    return type === "coins" ? 0 : type === "late" ? 59 : 40;
  };
  const sorted = scene.choices.map((card, index) => ({ index, score: weight(card) })).sort((a, b) => b.score - a.score);
  const second = sorted[1];
  const margin = config.accuracy < .8 ? 25 : 15;
  return second && sorted[0].score - second.score < margin && random() < (config.accuracy < .8 ? .30 : .16) ?
    second.index : sorted[0].index;
}

function createV2(seed, config, options = {}) {
  let positions = new Map(), velocities = new Map(), priorElapsed = null;
  let trail = [], trailAt = -Infinity, escapeUntil = -Infinity;
  const gemDetourEnabled = options?.gemDetour === true;
  let detour = null, detourCooldownUntil = -Infinity;
  const random = randomFor(seed ^ 0xca4ace21);
  const tactics = {
    card: scene => chooseCard(scene, config, random),
    combatRange,
    avoidMelee: scene => exposure(scene, scene.player, .17, velocities).contact > .46 ||
      scene.hazards.some(h=>h.remaining < .32 && hazardRisk(scene.player,h) > .62),
    escape: scene => crowdEscape(scene, config, velocities),
    pickupCost: (scene, order) => exposure(scene, order.pickup, .42, velocities).pressure * .5,
    bossScore: (scene, boss) => distance(scene.player, boss) * .42 + boss.hp * .23 - (boss.final ? 820 : 0),
    deliveryOil: (scene, boss) => boss ? Math.min(config.deliveryOil, !scene.passives?.shield &&
      exposure(scene, scene.player, .22, velocities).count >= 4 ? .59 : .49) :
      scene.level < 9 ? Math.min(.92, config.deliveryOil + .1) : config.deliveryOil,
    movement(scene, goal, target, reason, avoidPads) {
      if (scene.elapsed - trailAt >= .8) {
        trail.push(scene.player);
        trail = trail.slice(-5);
        trailAt = scene.elapsed;
        if (trail.length >= 5 && distance(scene.player, trail[0]) < 37 && distance(scene.player, target) > 115 &&
            !scene.job?.reading) escapeUntil = scene.elapsed + 1.2;
      }
      const escape = scene.elapsed < escapeUntil;
      const danger = exposure(scene, scene.player, .22, velocities);
      if (!escape && !scene.job?.reading && scene.hazards.length===0 && scene.bullets.length===0 &&
          danger.count<3 && danger.contact<.29) return null;
      const action = walkChoice(scene, escape ? null : goal, config, velocities, { escape, avoidPads, history: escape ? trail : [] });
      return { ...action, reason: escape ? "escape-terrain" : reason, target };
    }
  };
  // v2-gems only (explicit createV2Gems): while a boss is present and no
  // weapon is Lv5 yet, a short detour to a nearby safe gem outranks the
  // boss/delivery branches in createPolicy (escape runs after the job and
  // boss-quiz branches, so reading and answer protection stay ahead).
  // Crowd escape still wins; ending or cancelling starts the cooldown.
  function endDetour(scene) {
    if (detour) detourCooldownUntil = scene.elapsed + GEM_DETOUR.cooldownSeconds;
    detour = null;
  }
  function moveToGem(scene, target) {
    const planned = tactics.movement(scene, target, target, "gem-detour");
    if (planned?.keys?.length) return { ...planned, target };
    // tactics.movement declines in safe scenes (the base policy routes
    // there); mirror its step scoring so the detour still moves.
    const p = scene.player;
    const step = Math.min((scene.speed || 190) * .29, Math.max(22, distance(p, target)));
    let best = null;
    for (const move of moves) {
      const point = at(p, move.x, move.y, step);
      if (!clearLine(scene, p, point)) continue;
      const score = distance(p, target) - distance(point, target) -
        danger(scene, point, .29, config.caution) - .45 * danger(scene, at(p, move.x, move.y, step * .55), .15, config.caution);
      if (!best || score > best.score) best = { ...move, score };
    }
    if (!best?.keys.length) { endDetour(scene); return null; }
    return { keys: best.keys, dash: false, reason: "gem-detour", target };
  }
  function gemDetour(scene) {
    const t = scene.elapsed;
    if (!Number.isFinite(t) || scene.job || scene.interact) { detour = null; return null; }
    const p = scene.player;
    const bossPresent = scene.enemies.some(enemy => enemy.type === "boss");
    const healthyOil = scene.maxOil > 0 && scene.oil / scene.maxOil >= GEM_DETOUR.minOilRatio;
    const preLv5 = !Object.values(scene.weaponLevels || {}).some(rank => rank >= 5);
    const targetSafe = point =>
      !scene.hazards.some(h => hazardRisk(point, h) > GEM_DETOUR.maxHazardRisk) &&
      exposure(scene, point, .42, velocities).pressure <= GEM_DETOUR.maxEndpointPressure;
    if (detour) {
      const target = detour.target;
      const mid = at(p, target.x - p.x, target.y - p.y, .5);
      const stale = t > detour.until || distance(p, target) <= GEM_DETOUR.arriveRadius ||
        !bossPresent || !healthyOil || !preLv5 || !clearLine(scene, p, target) ||
        !scene.gems.some(gem => distance(p, gem) <= GEM_DETOUR.maxDistance) ||
        !targetSafe(target) ||
        exposure(scene, mid, .3, velocities).pressure > GEM_DETOUR.maxEndpointPressure;
      if (stale) { endDetour(scene); return null; }
      return moveToGem(scene, target);
    }
    if (!bossPresent || !healthyOil || !preLv5 || t < detourCooldownUntil) return null;
    let best = null, bestScore = 0;
    for (const gem of scene.gems) {
      const d = distance(p, gem);
      if (d < 1 || d > GEM_DETOUR.maxDistance || !(gem.v > 0)) continue;
      if (scene.mud?.some(zone => distance(gem, zone) < zone.r)) continue;
      if (!walkable(scene, gem) || !clearLine(scene, p, gem)) continue;
      const mid = at(p, gem.x - p.x, gem.y - p.y, .5);
      if (!targetSafe(gem) ||
          exposure(scene, mid, .3, velocities).pressure > GEM_DETOUR.maxEndpointPressure) continue;
      const score = gem.v / (42 + d);
      if (score > bestScore) { bestScore = score; best = gem; }
    }
    if (!best) return null;
    detour = { target: { x: best.x, y: best.y }, until: t + GEM_DETOUR.maxSeconds };
    return moveToGem(scene, detour.target);
  }
  if (gemDetourEnabled) tactics.escape = scene => {
    const crowd = crowdEscape(scene, config, velocities);
    if (crowd) { endDetour(scene); return crowd; }
    return gemDetour(scene);
  };
  const policy = createPolicy(seed, config, tactics);
  return {
    decide(scene) {
      const since = priorElapsed === null ? 0 : scene.elapsed - priorElapsed;
      if (since > .02) {
        velocities = new Map();
        for (const e of scene.enemies.filter(enemy => enemy.id !== undefined)) {
          const old = positions.get(e.id);
          if (!old) continue;
          const delta = distance(e, old);
          if (delta < Math.max(40, (e.speed ?? 100) * since * 2.4)) {
            velocities.set(e.id, { x: (e.x - old.x) / since, y: (e.y - old.y) / since });
          }
        }
      }
      if (since > .02 || priorElapsed === null) {
        positions = new Map(scene.enemies.filter(e => e.id !== undefined).map(e => [e.id, e]));
        priorElapsed = scene.elapsed;
      }
      return policy.decide(scene);
    }
  };
}

function createV11(seed, config) {
  const velocities = new Map();
  return createPolicy(seed, config, {
    card(scene) {
      if (scene.oil / scene.maxOil >= .6 && !Object.values(scene.weaponLevels).some(rank => rank >= 3)) {
        const ranks = scene.choices.map(({ id }) => {
          const [type, skill, rank] = id.split(":");
          return type === "weapon" && Number(rank) > 1 ? Number(rank) * 2 + (skill === "katana" ? 1 : 0) : 0;
        });
        const highest = Math.max(...ranks);
        if (highest) return ranks.indexOf(highest);
      }
      return chooseV1Card(scene);
    },
    acceptBoss: boss => boss.required !== false,
    bossScore: (scene, boss) => distance(scene.player, boss) * .42 + boss.hp * .23 - (boss.final ? 950 : 0),
    deliveryOil: (scene, boss) => boss ? Math.min(config.deliveryOil, .49) : config.deliveryOil,
    escape(scene) {
      const ordinary = scene.enemies.filter(e => e.type !== "boss" && distance(scene.player, e) < 126);
      const sectors = new Set(ordinary.map(e =>
        (Math.round(Math.atan2(e.y - scene.player.y, e.x - scene.player.x) / (Math.PI / 4)) + 8) % 8));
      return sectors.size >= 3 ? crowdEscape(scene, config, velocities) : null;
    }
  });
}

function createV2Gems(seed, config) {
  return createV2(seed, config, { gemDetour: true });
}

module.exports = { createV2, createV2Gems, createV11, crowdEscape, GEM_DETOUR };
