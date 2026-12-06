// Rain Port's wreck leaves a dry passage toward the caster. The native rain
// column renderer and impact clock read these same fixed points in order.
window.C3A_V2_RAIN_PORT = (() => {
  function lock(enemy, player, options) {
    if (options.c3aBossVersion !== "v2" || options.c3aCandidate !== true ||
        !window.BOSS_AI.officialCandidate(enemy, options, "rain-port") ||
        enemy.bossIndex !== 1 || enemy.final || enemy.gatekeeper) return undefined;
    const angle = Math.atan2(enemy.y - player.y, enemy.x - player.x);
    const forwardX = Math.cos(angle), forwardY = Math.sin(angle);
    const vortexes = [[0, 0], [66, -88], [66, 88], [145, -88], [145, 88]].map(([forward, side]) => ({
      x: player.x + forward * forwardX - side * forwardY,
      y: player.y + forward * forwardY + side * forwardX,
      r: 32, hit: false
    }));
    const clear = point => vortexes.every(v => Math.hypot(v.x - point.x, v.y - point.y) > v.r + 24);
    const inPassage = point => clear(point) &&
      (point.x - player.x) * forwardX + (point.y - player.y) * forwardY >= 64 &&
      Math.abs((point.y - player.y) * forwardX - (point.x - player.x) * forwardY) < 24;
    const exit = window.BOSS_AI.walkingExit(player, options, 1.08, 1.28, [inPassage]);
    if (!exit) return null;
    return { kind: "rainVortex", c3aV2Art: "c3a-v2-wreck-princess",
      phase: "telegraph", t: 0, duration: exit.warning,
      x: enemy.x, y: enemy.y, angle, vortexes, hit: false, escapePoint: exit };
  }
  return Object.freeze({ lock });
})();
