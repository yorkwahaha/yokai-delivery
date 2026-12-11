// Phase 14: deterministic Boss blueprint and critical probability only.
// Combat random roll, damage application, and enemy state stay in game.js.
window.GAME_COMBAT_MATH = (() => {
  // Phase 14: legacy export kept for backward-compatible unit tests; live scheduling
  // now uses createBossSchedule() with no timeout-skipping of earlier waves.
  function shouldForceFinalBoss(index, times, elapsed, maxWait) {
    return Array.isArray(times) && times.length > 0 && index < times.length - 1 &&
      Number.isFinite(times[times.length - 1]) &&
      elapsed >= times[times.length - 1] + maxWait;
  }

  // Unified four-boss wave scheduler shared by all standard stages.
  // Excludes clones/summons from official wave counts and exposes optional
  // policy hooks for future stages with non-standard boss flows.
  function isOfficialWaveBoss(entity, totalWaves) {
    if (!entity || entity.type !== "boss" || entity.dying) return false;
    if (entity.isClone || entity.clone || entity.isSummon || entity.summon || entity.officialWaveBoss === false) return false;
    if (typeof totalWaves === "number") {
      return Number.isInteger(entity.bossIndex) && entity.bossIndex >= 0 && entity.bossIndex < totalWaves;
    }
    return Number.isInteger(entity.bossIndex) && entity.bossIndex >= 0;
  }

  function createBossSchedule(initialOptions = {}) {
    let times = [];
    let maxConcurrent = 3;
    let finalRequiresPriorDefeats = 1;
    let mode = "standard-four-boss";
    let stageId = "";
    let policy = null;
    const spawned = new Set();
    const defeated = new Set();

    function reset(nextTimes, nextOptions = {}) {
      const merged = { ...initialOptions, ...nextOptions };
      times = Array.isArray(nextTimes) ? nextTimes.slice() : (Array.isArray(merged.times) ? merged.times.slice() : []);
      maxConcurrent = Number.isInteger(merged.maxConcurrent) && merged.maxConcurrent > 0 ? merged.maxConcurrent : 3;
      finalRequiresPriorDefeats = Number.isInteger(merged.finalRequiresPriorDefeats) && merged.finalRequiresPriorDefeats >= 0
        ? merged.finalRequiresPriorDefeats : 1;
      mode = typeof merged.mode === "string" && merged.mode ? merged.mode : "standard-four-boss";
      stageId = typeof merged.stageId === "string" ? merged.stageId : "";
      policy = merged.policy && typeof merged.policy === "object" ? merged.policy : null;
      spawned.clear();
      defeated.clear();
    }

    reset(initialOptions.times, initialOptions);

    const totalWaves = () => times.length;
    const isFinalWave = index => index === times.length - 1;
    const isOfficialBoss = entity => isOfficialWaveBoss(entity, times.length);
    const liveOfficialBosses = enemies => Array.isArray(enemies)
      ? enemies.filter(e => e && e.hp > 0 && isOfficialBoss(e)) : [];

    const priorDefeatedCount = finalIndex => {
      let count = 0;
      for (const idx of defeated) if (idx < finalIndex) count++;
      return count;
    };

    const nextWaveIndex = () => {
      for (let i = 0; i < times.length; i++) if (!spawned.has(i)) return i;
      return times.length;
    };

    const nextSpawnRemaining = elapsed => {
      const idx = nextWaveIndex();
      if (idx >= times.length || !Number.isFinite(times[idx])) return Number.POSITIVE_INFINITY;
      return Math.max(0, times[idx] - elapsed);
    };

    function evaluateWave(index, elapsed, enemies) {
      if (index < 0 || index >= times.length) return { eligible: false, reason: "out-of-range" };
      if (spawned.has(index)) return { eligible: false, reason: "already-spawned" };
      if (!Number.isFinite(times[index]) || elapsed < times[index]) return { eligible: false, reason: "not-due" };
      const alive = liveOfficialBosses(enemies);
      const finalWave = isFinalWave(index);
      const priorDefeated = priorDefeatedCount(index);
      if (policy && typeof policy.canSpawnWave === "function") {
        const custom = policy.canSpawnWave({
          index, elapsed, alive, spawned, defeated, times, stageId, mode,
          maxConcurrent, finalWave, priorDefeated, finalRequiresPriorDefeats
        });
        if (custom && typeof custom === "object") return custom;
        return { eligible: !!custom, reason: custom ? "ready" : "policy-wait" };
      }
      if (alive.length >= maxConcurrent) {
        return { eligible: false, reason: finalWave && priorDefeated < finalRequiresPriorDefeats ? "wait-prior-defeat" : "cap-full" };
      }
      if (finalWave && priorDefeated < finalRequiresPriorDefeats) {
        return { eligible: false, reason: "wait-prior-defeat" };
      }
      return { eligible: true, reason: "ready" };
    }

    function nextSpawnCandidate(elapsed, enemies) {
      for (let i = 0; i < times.length; i++) {
        if (spawned.has(i)) continue;
        const res = evaluateWave(i, elapsed, enemies);
        if (res.eligible) return { index: i, eligible: true, reason: res.reason };
        if (res.reason !== "not-due") return { index: i, eligible: false, reason: res.reason };
      }
      return null;
    }

    function markSpawned(index) {
      if (!Number.isInteger(index) || index < 0 || index >= times.length || spawned.has(index)) return false;
      spawned.add(index);
      return true;
    }

    function recordDefeat(entity) {
      if (!isOfficialBoss(entity)) return false;
      const idx = entity.bossIndex;
      if (defeated.has(idx)) return false;
      defeated.add(idx);
      return true;
    }

    function isComplete() {
      if (policy && typeof policy.isComplete === "function") {
        return !!policy.isComplete({ spawned, defeated, times, stageId, mode });
      }
      return times.length > 0 && defeated.size === times.length;
    }

    function jumpToWave(index, jumpOptions = {}) {
      const target = Math.max(0, Math.min(times.length, Math.floor(index || 0)));
      spawned.clear();
      for (let i = 0; i < target; i++) spawned.add(i);
      if (jumpOptions.markPriorDefeated && target > 0 && defeated.size === 0) {
        defeated.add(0);
      }
      return nextWaveIndex();
    }

    function snapshot() {
      return {
        mode,
        stageId,
        total: times.length,
        times: times.slice(),
        maxConcurrent,
        finalRequiresPriorDefeats,
        spawned: [...spawned].sort((a, b) => a - b),
        defeated: [...defeated].sort((a, b) => a - b),
        nextIndex: nextWaveIndex(),
        complete: isComplete()
      };
    }

    return {
      reset,
      totalWaves,
      isFinalWave,
      isOfficialBoss,
      liveOfficialBosses,
      nextWaveIndex,
      nextSpawnRemaining,
      evaluateWave,
      nextSpawnCandidate,
      markSpawned,
      recordDefeat,
      defeatedCount: () => defeated.size,
      hasSpawned: idx => spawned.has(idx),
      hasDefeated: idx => defeated.has(idx),
      isComplete,
      jumpToWave,
      snapshot
    };
  }
  function bossBlueprint(index, bossHpBase, bossOilReward, stage) {
    const role = ["mid", "mid", "gate", "final"][index] || "mid";
    let hp = bossHpBase[index];
    if (stage && stage.id === "night-town" && typeof hp === "number") {
      // Third Boss keeps historical HP scaling but requires its reading seal.
      hp = Math.round(hp * (role === "final" ? 0.65 : role === "gate" ? 0.75 : 0.5));
    }
    return {
      hp,
      oil: bossOilReward[index],
      quiz: true,
      role
    };
  }

  function critChance(base, step, critLvl, defaultCrit) {
    let chance;
    if (typeof base === "object" && base !== null) {
      if (typeof base.critChance === "number") {
        chance = base.critChance;
      } else {
        const lvl = typeof base.critLvl === "number" ? base.critLvl : (defaultCrit || 0);
        const bVal = typeof step === "number" ? step : 0.2;
        const sVal = typeof critLvl === "number" ? critLvl : 0.15;
        chance = Math.min(0.5, bVal + lvl * sVal);
      }
    } else if (typeof step === "undefined") {
      chance = Math.min(0.5, base || 0);
    } else {
      chance = Math.min(0.5, base + (critLvl || 0) * step);
    }
    return chance;
  }
  // Phase24: original Katana distance + facing-cone test shared by
  // the cast gate and the actual damage loop. Pure: no RNG, no mutations.
  function bladeArcContains(player, enemy, reach, faceAng, arc) {
    if (!(Math.hypot(player.x - enemy.x, player.y - enemy.y) <= reach)) return false;
    const eang = Math.atan2(enemy.y - player.y, enemy.x - player.x);
    let diff = Math.abs(eang - faceAng);
    // Normal facing comes from atan2; reject abnormal angles that could make
    // this original subtraction loop non-terminating or prohibitively long.
    if (!Number.isFinite(diff) || diff > Math.PI * 128) return false;
    while (diff > Math.PI) diff = Math.abs(diff - 2 * Math.PI);
    return diff <= arc;
  }
  // Phase25: preserve thunder's exact filter, native stable-sort comparator
  // and slice semantics. Damage, crit rolls and effect order remain in game.js.
  const ringRank = (a,b) => Number(!!a.oniSpectator)-Number(!!b?.oniSpectator);
  // Submerged harbor boss: selectors must not lock or spend a hit on it.
  function cannotStrike(e) {
    return !!(e && (e.invulnerable || e.untargetable));
  }
  function thunderTargetSelection(enemies, player, spec) {
    const radius = spec.radius;
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const candidates = enemies.filter(e => e.hp > 0 && !e.shield && !e.vanish && !e.done && !cannotStrike(e) && dist(player, e) <= radius);
    if (candidates.length) {
      const threat = e => spec.hasFocus
        ? (e.type === "boss" ? 0 : e.type === "tank" ? 1 : 2)
        : (e.type === "boss" ? 0 : (e.type === "shooter" || e.type === "shiome") ? 1 : e.type === "tank" ? 2 : 3);
      candidates.sort((a, b) => ringRank(a,b) || ((spec.level >= 4 || spec.hasFocus) ?
        threat(a) - threat(b) || dist(player, a) - dist(player, b) : dist(player, a) - dist(player, b)));
    }
    return { candidates, primaryTargets: candidates.slice(0, spec.targetCount) };
  }
  // Phase26: first struck primary with any eligible nearby target wins.
  // Preserve native sort tie behavior and source identity; no combat mutation.
  function thunderBranchTarget(enemies, primaryTargets, struck, branchRadius) {
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    let branchTarget = null;
    for (const pt of primaryTargets) {
      const subCandidates = enemies.filter(e => e.hp > 0 && !e.shield && !e.vanish && !e.done && !cannotStrike(e) && !struck.has(e) && dist(pt, e) <= branchRadius);
      if (subCandidates.length > 0) {
        subCandidates.sort((a, b) => dist(pt, a) - dist(pt, b));
        branchTarget = subCandidates[0];
        break;
      }
    }
    return branchTarget;
  }
  // Phase27: both delayed AoE queues select the first three eligible enemies
  // in source array order, not the three closest enemies.
  function unsortedAreaTargets(enemies, area) {
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    return enemies
      .filter(e => e.hp > 0 && !e.shield && !e.vanish && !e.done && !cannotStrike(e) && dist(area, e) <= area.radius)
      .slice(0, 3);
  }
  // Phase28: preserve cinder's cooldown, living dragon-ground exclusion,
  // and original first-three enemy order. Damage remains in game.js.
  function cinderScorchTargets(enemies, scorch, dragonScorches, elapsed) {
    return enemies
      .filter(e => {
        if (e.hp <= 0 || e.shield || e.vanish || e.done || cannotStrike(e)) return false;
        if (e.scorchReady > elapsed) return false;
        const coveredByDragon = dragonScorches.some(s => !s.isCinder && s.life > 0 && Math.hypot(e.x - s.x, e.y - s.y) <= s.r);
        if (coveredByDragon) return false;
        return Math.hypot(e.x - scorch.x, e.y - scorch.y) <= scorch.r;
      })
      .slice(0, 3);
  }
  // Phase29: Lv5 dragon favors the forward cone, then picks the first
  // densest cluster, preserving strict fallback bounds and enemy order.
  function dragonFireTarget(enemies, player) {
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const face = player.faceAng || 0;
    const ahead = enemies.filter(e => {
      if (e.hp <= 0 || e.shield || e.vanish || e.done || cannotStrike(e)) return false;
      const d = dist(player, e);
      if (d < 90 || d > 560) return false;
      let diff = Math.abs(Math.atan2(e.y - player.y, e.x - player.x) - face);
      if (!Number.isFinite(diff) || diff > Math.PI * 128) return false;
      while (diff > Math.PI) diff = Math.abs(diff - 2 * Math.PI);
      return diff <= 1.15;
    });
    const pool = ahead.length ? ahead : enemies.filter(e => e.hp > 0 && !e.shield && !e.vanish && !e.done && !cannotStrike(e) && dist(player, e) > 90 && dist(player, e) < 560);
    let target = null, bestN = -1;
    for (const e of pool) {
      let n = 0;
      for (const o of pool) if (dist(o, e) < 140) n++;
      if (!target || ringRank(e,target)<0 || (ringRank(e,target)===0 && n>bestN)) { target = e; bestN = n; }
    }
    return target;
  }
  // Phase30: needle's tracking mutation picks the nearest unhit living foe.
  // The original strict < threshold gives the first enemy priority on ties.
  // Do not waste tracking time on shielded or departing enemies.
  // Retarget cooldown, homing turn, projectile state and damage stay in game.
  function needleSeekTarget(enemies, needle) {
    const range = needle.seekRange || 480;
    let nearest = range;
    let chosen = null;
    for (const e of enemies) {
      if (e.hp > 0 && !e.shield && !e.vanish && !e.done && !cannotStrike(e) && !needle.hits?.has(e)) {
        const d = Math.hypot(needle.x - e.x, needle.y - e.y);
        if (d < range && (!chosen || ringRank(e,chosen)<0 || (ringRank(e,chosen)===0 && d<nearest))) {
          nearest = d;
          chosen = e;
        }
      }
    }
    return chosen;
  }
  // Phase31: only Katana Lv5 flying-wave geometry. Pierce budget, shielding,
  // crit/damage and contact state remain in the weapons() caller.
  function katanaWaveContains(enemy, wave) {
    const along = Math.abs((enemy.x - wave.x) * Math.cos(wave.ang) + (enemy.y - wave.y) * Math.sin(wave.ang));
    const side = Math.abs(-(enemy.x - wave.x) * Math.sin(wave.ang) + (enemy.y - wave.y) * Math.cos(wave.ang));
    if (along >= (enemy.type === 'boss' ? 95 : 75) || side >= 180 + (enemy.type === 'boss' ? 40 : 22)) return false;
    const ox = enemy.x - wave.originX, oy = enemy.y - wave.originY;
    if (Math.hypot(ox, oy) > (wave.maxTravel || 720)) return false;
    let ad = Math.abs(Math.atan2(oy, ox) - wave.ang);
    // Infinity never shrinks when subtracting 2π; reject extreme angles before
    // folding. NaN intentionally falls through to the original !(ad > 1.22).
    if (ad > Math.PI * 128) return false;
    while (ad > Math.PI) ad = Math.abs(ad - 2 * Math.PI);
    // Preserve original `if (ad > 1.22) continue` semantics, including NaN.
    return !(ad > 1.22);
  }
  // Phase32: delayed crosscut's radial cone. The caller remains responsible
  // for hp, hit-set, critical rolls and damage. Preserve <= boundary and
  // the exact original folded-angle arithmetic for finite gameplay angles.
  function crosscutContains(enemy, crosscut) {
    const ed = Math.hypot(enemy.x - crosscut.x, enemy.y - crosscut.y);
    if (!(ed <= crosscut.reach)) return false;
    let diff = Math.abs(Math.atan2(enemy.y - crosscut.y, enemy.x - crosscut.x) - crosscut.crossAng);
    // Prevent non-terminating Infinity subtraction without changing normal
    // finite angles or crosscut's original NaN -> false comparison.
    if (diff > Math.PI * 128) return false;
    while (diff > Math.PI) diff = Math.abs(diff - 2 * Math.PI);
    return diff <= crosscut.arc;
  }
  // Phase33: boom projectile attaches to the first overlapping living enemy
  // in existing source order, not the closest. The caller applies all state.
  function boomStickTarget(enemies, projectile) {
    for (const e of enemies) {
      if (e.hp > 0 && !e.shield && !e.vanish && !e.done && !cannotStrike(e) &&
          Math.hypot(e.x - projectile.x, e.y - projectile.y) < (e.type === "boss" ? 54 : 32)) return e;
    }
    return null;
  }
  // Phase34: foxfire orbital contact and Lv4 detachment eligibility only.
  // Cooldown, contact damage, burn/slow flags, RNG and movement remain in game.
  function foxfireOrbitContact(enemy, x, y, elapsed) {
    return enemy.hp > 0 && !cannotStrike(enemy) && !(enemy.ifr > elapsed)
      && Math.hypot(enemy.x - x, enemy.y - y) < (enemy.type === "boss" ? 54 : 30);
  }
  function foxfireLaunchTargets(enemies, player) {
    return enemies.filter(e => e.hp > 0 && !e.shield && !e.vanish && !e.done && !cannotStrike(e)
      && Math.hypot(player.x - e.x, player.y - e.y) < 520);
  }
  // Phase35: source-order nearest target for needle's idle auto-aim and
  // boom's launch check. Strict < retains the FIRST target on equal distance.
  // Shielded/retiring targets cannot receive launch damage.
  function nearestLaunchTarget(enemies, player, maxRange) {
    let nearest = maxRange, chosen = null;
    for (const e of enemies) {
      const d = Math.hypot(player.x - e.x, player.y - e.y);
      if (e.hp > 0 && !e.shield && !e.vanish && !e.done && !cannotStrike(e) && d < maxRange &&
          (!chosen || ringRank(e,chosen)<0 || (ringRank(e,chosen)===0 && d<nearest))) {
        chosen = e;
        nearest = d;
      }
    }
    return chosen;
  }
  // Phase36: boom homing reacquisition uses <=, intentionally letting the
  // LAST equal-distance enemy win (unlike the strict launch/needle helpers).
  function boomHomingTarget(enemies, projectile) {
    let nearest = projectile.seekRange, chosen = null;
    for (const e of enemies) {
      if (e.hp > 0 && !e.shield && !e.vanish && !e.done && !cannotStrike(e)) {
        const d = Math.hypot(projectile.x - e.x, projectile.y - e.y);
        if (d <= projectile.seekRange && (!chosen || ringRank(e,chosen)<0 || (ringRank(e,chosen)===0 && d<=nearest))) {
          nearest = d;
          chosen = e;
        }
      }
    }
    return chosen;
  }
  return Object.freeze({ bossBlueprint, shouldForceFinalBoss, isOfficialWaveBoss, createBossSchedule, critChance, bladeArcContains, cannotStrike, thunderTargetSelection, thunderBranchTarget, unsortedAreaTargets, cinderScorchTargets, dragonFireTarget, needleSeekTarget, katanaWaveContains, crosscutContains, boomStickTarget, foxfireOrbitContact, foxfireLaunchTargets, nearestLaunchTarget, boomHomingTarget });
})();
