"use strict";

const { createPolicy, chooseCard, danger, distance, clearLine, at, moves } = require("./autoplay-policy.cjs");
const crowdSkills = new Set(["barrier", "fire", "thunder", "ink_trail", "wind_hole", "ice_ball", "spider_silk"]);

function bossRange(scene) {
  const sword = scene.sword?.awakened ? Math.min(390, scene.sword.reach * .83) : (scene.sword?.reach || 145) * .76;
  const ranges = scene.weaponRanges || {};
  return Math.max(sword, (ranges.thunder?.radius || 0) * .68, (ranges.hamaya?.range || 0) * .55);
}

function createA6(seed, config, variant) {
  const pressure = (scene, p, t) => danger(scene, p, t, config.caution);
  const experiments = {
    "v1-gems": { gem(scene) {
      if (scene.oil / scene.maxOil < .66 || scene.gems.length === 0) return null;
      const p = scene.player;
      const radius = scene.magnet || 110;
      let best = null, score = 0;
      for (const gem of scene.gems) {
        const d = distance(p, gem);
        if (d < radius * .55 || d > Math.min(235, radius + 110)) continue;
        if (scene.mud?.some(zone => distance(gem, zone) < zone.r)) continue;
        if (!clearLine(scene, p, gem) || pressure(scene, gem, .32) > 19 ||
            pressure(scene, at(p, gem.x - p.x, gem.y - p.y, .5), .24) > 20) continue;
        const value = gem.v / (42 + d);
        if (value > score) { best = gem; score = value; }
      }
      return best;
    }},
    "v1-range": { bossRange },
    "v1-retreat": { escape(scene) {
      if (scene.stage !== "hyakki-kyoto" || scene.inv > .45) return null;
      const p = scene.player;
      const sectors = new Set(scene.enemies.filter(e => e.type !== "boss" && distance(p, e) < 132).map(e =>
        Math.round(Math.atan2(e.y - p.y, e.x - p.x) / (Math.PI / 4)) & 7));
      const initial = pressure(scene, p, .23);
      if (sectors.size < 3 || initial < 49) return null;
      let best = null, bestRisk = initial - 15;
      for (const move of moves.slice(1)) {
        for (const dash of scene.dashCd <= 0 ? [false, true] : [false]) {
          const length = dash ? 172 : scene.speed * .28;
          const end = at(p, move.x, move.y, length);
          const beyond = at(p, move.x, move.y, length + 44);
          if (!clearLine(scene, p, beyond)) continue;
          const risk = pressure(scene, end, .28) + .4 * pressure(scene, beyond, .4) + (dash ? 5 : 0);
          if (risk < bestRisk) { bestRisk = risk; best = { keys: move.keys, dash, reason: "street-retreat" }; }
        }
      }
      return best;
    }},
    // Rain-port-only build experiment; no game-rule or offer changes.
    "v1-port-core": { card(scene) {
      const original = chooseCard(scene);
      if (scene.stage !== "rain-port" || scene.oil / scene.maxOil < .55) return original;
      const levels = scene.weaponLevels;
      const upgrades = scene.choices.map(({id},index) => {
        const [kind,skill,rank] = id.split(":");
        return {index,rank:Number(rank),owned:levels[skill] || 0,kind};
      }).filter(c => c.kind === "weapon" && c.owned > 0 && c.rank > c.owned && c.rank <= 5);
      upgrades.sort((a,b) => b.rank-a.rank || b.owned-a.owned || a.index-b.index);
      if (upgrades.length) return upgrades[0].index;
      if (Object.values(levels).some(rank => rank >= 2 && rank < 5)) {
        const support = scene.choices.findIndex(({id}) => id === "passive:rate" || id === "passive:dmg");
        if (support >= 0) return support;
      }
      return original;
    }},
    "v1-core": { card(scene) {
      const original = chooseCard(scene);
      if (scene.stage !== "hyakki-kyoto" || scene.oil / scene.maxOil < .55 ||
          Object.values(scene.weaponLevels).some(rank => rank >= 5)) return original;
      const ranked = Object.entries(scene.weaponLevels).filter(([, rank]) => rank > 0).sort((a, b) =>
        b[1] - a[1] || Number(crowdSkills.has(b[0])) - Number(crowdSkills.has(a[0])));
      const core = ranked[0]?.[0];
      const improve = scene.choices.findIndex(({ id }) => id.startsWith("weapon:" + core + ":"));
      if (improve >= 0) return improve;
      if (ranked[0]?.[1] >= 2 && /^weapon:[^:]+:[2-4]$/.test(scene.choices[original]?.id)) {
        const passive = scene.choices.findIndex(({id}) => id === "passive:rate" || id === "passive:dmg" || id === "passive:shield");
        if (passive >= 0) return passive;
      }
      return experiments["v1-build"].card(scene);
    }},
    "v1-build": { card(scene) {
      const original = chooseCard(scene);
      if (scene.stage !== "hyakki-kyoto" || scene.oil / scene.maxOil < .56) return original;
      const owned = [...crowdSkills].filter(id => scene.weaponLevels[id] > 0);
      const options = scene.choices.map(({ id }, index) => {
        const [kind, skill, rank] = id.split(":");
        return { index, value: kind === "weapon" && crowdSkills.has(skill) &&
          (owned.length < 2 || Number(rank) > 1) ? Number(rank) * 10 + (skill === "wind_hole" || skill === "ink_trail" ? 3 : 0) : 0 };
      });
      const first = options.sort((a, b) => b.value - a.value)[0];
      return first?.value ? first.index : original;
    }}
  };
  if (!Object.hasOwn(experiments, variant)) throw new Error("Unknown A6 variant " + variant);
  return createPolicy(seed, config, undefined, experiments[variant]);
}

module.exports = { createA6, bossRange };
