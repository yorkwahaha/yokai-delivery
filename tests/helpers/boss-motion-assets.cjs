"use strict";

const fs = require("node:fs");
const path = require("node:path");

const BOSS_FORMAL_DIRS = {
  "bamboo-boar": "stages/bamboo-maze/bosses", "ink-bamboo-witch": "stages/bamboo-maze/bosses",
  "ferry-shore-lion": "stages/spirit-ferry/bosses",
  "kyoto-crossroads-boss": "stages/hyakki-kyoto/bosses",
  "shipwreck-princess": "stages/rain-port/bosses", "tide-crab": "stages/rain-port/bosses",
  "snow-mountain-lion": "stages/snow-temple/bosses",
  "yomi-grave-samurai": "stages/yomi/bosses", "yomi-word-soul-core": "stages/yomi/bosses"
};
function bossMotionDirectories(root, boss) {
  const formal = path.join(root, "assets/img", BOSS_FORMAL_DIRS[boss] || "enemies", boss);
  const devBoss = path.join(root, "art/dev-runtime/img/enemies", boss);
  // A checkout verifies the shipped student trial. A local DEV bundle for
  // this boss must also pass the same assertions, including missing or
  // stale frame files. Bosses converged onto the formal assets (M6-CLEAN-3G-R2)
  // have no DEV copy and verify against the formal directory only.
  return fs.existsSync(path.join(devBoss, "motion-manifest.json")) ? [formal, devBoss] : [formal];
}

module.exports = { bossMotionDirectories };
