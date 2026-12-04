// Bamboo Maze combat state lives on each enemy so a fresh run has no timers
// or hit flags from the previous wave.
window.BAMBOO_COMBAT = (() => {
  const isBamboo = (e, options) => !!e && (e.stageId || options.stageId) === "bamboo-maze";
  const cueFiles = Object.freeze({
    bambooCutWarn: "assets/audio/sfx/enemies/bamboo-warden/bamboo-warden__cut-warning.mp3",
    bambooCutImpact: "assets/audio/sfx/enemies/bamboo-warden/bamboo-warden__cut-impact.mp3",
    bambooShootsWarn: "assets/audio/sfx/enemies/bamboo-warden/bamboo-warden__shoots-warning.mp3",
    bambooShootsImpact: "assets/audio/sfx/enemies/bamboo-warden/bamboo-warden__shoots-impact.mp3"
  });
  function mobMotion(mob, aim, dt, speed, blocked) {
    let rush = mob.bambooRush;
    if (rush && rush.target !== aim) { delete mob.bambooRush; rush = null; }
    if (!rush) {
      mob.bambooRushCd = Math.max(0, (mob.bambooRushCd || 0) - dt);
      const d = Math.hypot(aim.x - mob.x, aim.y - mob.y);
      if (d < 78 || d > 210 || mob.bambooRushCd > 0 || speed <= 0) return { aim, speed };
      const dx = (aim.x - mob.x) / d, dy = (aim.y - mob.y) / d;
      let reach = 0;
      while (reach < 176 && !blocked?.(mob.x + dx * (reach + 8), mob.y + dy * (reach + 8), 16)) reach += 8;
      if (reach < 48) return { aim, speed };
      mob.bambooRush = { target: aim, point: { x: mob.x + dx * reach, y: mob.y + dy * reach },
        phase: "telegraph", remaining: .68 };
      mob.bambooRushCd = 2.8;
      return { aim, speed: 0 };
    }
    rush.remaining -= dt;
    if (rush.phase === "recovery") {
      mob.bambooRushCd = Math.max(0, mob.bambooRushCd - dt);
      if (rush.remaining <= 0) delete mob.bambooRush;
      return { aim, speed };
    }
    if (rush.phase === "telegraph") {
      if (rush.remaining <= 0) { rush.phase = "active"; rush.remaining = .46; }
      return { aim, speed: 0 };
    }
    if (rush.remaining <= 0 || Math.hypot(rush.point.x - mob.x, rush.point.y - mob.y) < 12) {
      rush.phase = "recovery"; rush.remaining = .24;
      return { aim, speed };
    }
    return { aim: rush.point, speed: Math.min(speed * 2.35, 190), rush: true };
  }

  const SHOOTS_STRIKES = 5;
  const shootsTiming = Object.freeze({ telegraph: .34, active: .22 });
  const cutTiming = Object.freeze({ telegraph: 1.05, active: .28, recovery: .72 });
  const c3aShootsWarning = .44, c3aShootsMaxWarning = .60, c3aCutMaxWarning = 1.20;
  const walkStep = 8, playerRadius = 18, reactionTime = .14, escapeMargin = 4, lockReach = 40;
  const directions = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  function contains(hazard, zone, point, margin = 0) {
    const x = Math.abs(point.x - zone.x), y = Math.abs(point.y - zone.y);
    return hazard.kind === "bambooCut"
      ? x <= zone.rx + margin && y <= zone.ry + margin
      : Math.hypot(x, y) <= zone.rx + margin;
  }

  function lockEscapable(hazard, player, zones, layoutsAt, warning, maxWarning, options) {
    const blocked = options.escapeBlocked;
    if (!blocked || blocked(player.x, player.y, playerRadius)) return null;
    // Reserve reaction time and never assume a dash or a speed upgrade.
    const speed = Math.min(230, options.playerWalkSpeed ?? 230);
    const stepsFor = seconds => Math.floor(Math.max(0, seconds - reactionTime) * speed / walkStep);
    const normalSteps = stepsFor(warning), maxSteps = stepsFor(maxWarning);
    const origin = { x: player.x, y: player.y, col: 0, row: 0, steps: 0 };
    const points = [origin], visited = new Set(["0,0"]);
    const outside = (layout, point) => !layout.some(zone => contains(hazard, zone, point, escapeMargin));
    let canExtendOriginal = false;
    for (let i = 0; i < points.length; ++i) {
      const from = points[i];
      if (outside(zones, from)) {
        if (from.steps <= normalSteps) return { zones, warning };
        canExtendOriginal = true;
        break;
      }
      if (from.steps >= maxSteps) continue;
      for (const [dx, dy] of directions) {
        const col = from.col + dx, row = from.row + dy, key = col + "," + row;
        if (visited.has(key)) continue;
        const x = origin.x + col * walkStep, y = origin.y + row * walkStep;
        // This is an axis sweep against the same solids and bounds as player movement.
        if (blocked(x, y, playerRadius, from.x, from.y)) continue;
        visited.add(key);
        points.push({ x, y, col, row, steps: from.steps + 1 });
      }
    }
    if (canExtendOriginal) return { zones, warning: maxWarning };

    // Only consider locks on connected floor near the original aim. Keep the
    // stationary player inside a marked zone so camping alone cannot dodge.
    for (const center of points) {
      if (center.steps * walkStep > lockReach) break;
      for (const layout of layoutsAt(center)) {
        if (!layout.some(zone => contains(hazard, zone, player))) continue;
        const exit = points.find(point => outside(layout, point));
        if (exit) return { zones: layout, warning: exit.steps <= normalSteps ? warning : maxWarning };
      }
    }
    return null;
  }

  function applyLock(hazard, lock, gap) {
    hazard.phase = lock ? "telegraph" : "gap";
    hazard.remaining = lock ? lock.warning : gap;
    hazard.zones = lock ? lock.zones : [];
    hazard.hit = false;
    if (lock) {
      hazard.x = lock.zones[0].x;
      hazard.y = lock.zones[0].y;
      hazard.warningDuration = lock.warning;
    }
    return !!lock;
  }

  function markShoots(hazard, player, options) {
    hazard.strike++;
    const at = ({ x, y }) => [{ x, y, rx: hazard.radius, ry: hazard.radius }];
    const zones = at(player);
    const lock = hazard.c3a
      ? lockEscapable(hazard, player, zones, center => [at(center)], c3aShootsWarning, c3aShootsMaxWarning, options)
      : { zones, warning: shootsTiming.telegraph };
    return applyLock(hazard, lock, c3aShootsWarning + shootsTiming.active);
  }

  function start(e, player, options = {}) {
    const step = e.bambooAttack || 0;
    const attacks = e.trialBoss?.attacks;
    const cut = attacks ? attacks[step % attacks.length] === "bambooCut" : step % 2 === 0;
    const intense = e.final && e.hp <= e.max * .5;
    const kind = cut ? "bambooCut" : "bambooShoots";
    const c3a = !!(options.bambooC3a && intense && e.stageId === "bamboo-maze" &&
      e.officialWaveBoss === true && e.bossIndex === 3 && window.GAME_COMBAT_MATH?.isOfficialWaveBoss(e));
    const hazard = { kind, c3a, x: player.x, y: player.y };
    if (cut) {
      const vertical = Math.abs(player.x - e.x) < Math.abs(player.y - e.y);
      const side = step % 4 === 0 ? 1 : -1;
      const at = ({ x, y }, axis, flank) => {
        const zones = [{ x, y, rx: axis ? 46.8 : 145, ry: axis ? 145 : 46.8 }];
        if (intense) zones.push({ x: x + (axis ? 105 * flank : 0), y: y + (axis ? 0 : 105 * flank),
          rx: axis ? 39 : 115, ry: axis ? 115 : 39 });
        return zones;
      };
      const zones = at(player, vertical, side);
      const layoutsAt = center => [at(center, vertical, side), at(center, vertical, -side),
        at(center, !vertical, side), at(center, !vertical, -side)];
      const lock = c3a
        ? lockEscapable(hazard, player, zones, layoutsAt, cutTiming.telegraph, c3aCutMaxWarning, options)
        : { zones, warning: cutTiming.telegraph };
      const axis = lock ? lock.zones[0].ry > lock.zones[0].rx : vertical;
      applyLock(hazard, lock, cutTiming.telegraph + cutTiming.active);
      hazard.direction = Math.sign(axis ? hazard.y - e.y : hazard.x - e.x) || 1;
    } else {
      hazard.strike = 0;
      hazard.radius = intense ? 58 : 50;
      markShoots(hazard, player, options);
    }
    e.hazard = hazard;
    e.bambooAttack = step + 1;
    return e.hazard;
  }

  function step(e, player, dt, options = {}) {
    const result = { hit: null, started: false, finished: false };
    if (e.shield || e.dying || e.done || e.hp <= 0) { delete e.hazard; return result; }
    if (options.paused || !(dt > 0)) return result;
    const h = e.hazard, gate=options.earlyGate;
    if (!h) {
      e.attackCd = Math.max(0, (e.attackCd || 0) - dt);
      if (e.attackCd === 0 && Math.hypot(player.x - e.x, player.y - e.y) < 320 && (!gate || gate.ready(options,e,'telegraph'))) {
        const cast = start(e, player, options);
        result.started = cast.phase === "telegraph";
        if (result.started) gate?.record(options,e,'telegraph');
      }
      return result;
    }
    if (h.staggerNextShoot) {
      if (gate && !gate.ready(options,e,'telegraph')) return result;
      delete h.staggerNextShoot;
      result.started = markShoots(h, player, options);
      if (result.started) gate?.record(options,e,'telegraph');
      return result;
    }
    h.remaining -= dt;
    if (h.phase === "telegraph") {
      if (h.remaining <= 0) {
        if (gate && !gate.ready(options,e,'active')) {h.remaining=0;return result;}
        gate?.record(options,e,'active');
        h.phase = "active"; h.remaining = h.kind === "bambooShoots" ? shootsTiming.active : cutTiming.active;
      }
    } else if (h.phase === "active" || h.phase === "gap") {
      if (h.phase === "active" && !h.hit && h.zones.some(zone => contains(h, zone, player))) {
        h.hit = true;
        result.hit = { kind: h.kind, damage: h.kind === "bambooCut" ? 16 : 18, x: player.x, y: player.y };
      }
      if (h.remaining <= 0) {
        if (h.kind === "bambooShoots" && h.strike < SHOOTS_STRIKES) {
          if (gate && !gate.ready(options,e,'telegraph')) {
            h.staggerNextShoot=true; h.phase='recovery'; h.remaining=0; return result;
          }
          result.started = markShoots(h, player, options);
          if (result.started) gate?.record(options,e,'telegraph');
        } else {
          h.phase = "recovery";
          h.remaining = h.c3a && h.kind === "bambooShoots" ? 1.20 : cutTiming.recovery;
        }
      }
    } else if (h.remaining <= 0) {
      delete e.hazard;
      e.attackCd = e.final ? 1.1 : 1.75;
      result.finished = true;
    }
    return result;
  }

  return Object.freeze({ isBamboo, mobMotion, start, step, cueFiles, shootsTiming, cutTiming });
})();
