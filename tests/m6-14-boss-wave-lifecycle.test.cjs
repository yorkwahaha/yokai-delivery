"use strict";
// M6-14: four-wave boss lifecycle sequence guards. Complements the M6-11B
// structural lock (tests/sakura-motion-unload.test.cjs) with the properties
// the sequential playthrough depends on:
//   1. Real boss deaths queue a release; the lab wave-jump's synthetic
//      recordDefeat must NOT (a jumped-over boss never loaded an atlas).
//   2. The defeated-wave set tracks indices, so Guardian's W1 kill alone
//      never releases, while W3 (both indices defeated) does.
//   3. Victory/death presentation and the lab battle view never release.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const game = fs.readFileSync(path.join(__dirname, "..", "js", "game.js"), "utf8");

test("M6-14: real deaths queue after recordDefeat; the lab wave-jump path stays bypassed", () => {
  // The only queue site sits immediately after the real-death recordDefeat.
  assert.match(game, /bossSchedule\.recordDefeat\(e\);\s*\n\s*queueSakuraMotionRelease\(e\);/);
  // jumpToBossWave replays prior waves with a synthetic record: it must not
  // queue a release (those bosses never loaded an atlas in this session).
  const jump = game.slice(game.indexOf("function jumpToBossWave"),
    game.indexOf("function jumpToBossWave") + 700);
  assert.match(jump, /bossSchedule\.recordDefeat\(\{type:"boss",officialWaveBoss:true,bossIndex\}\);/);
  assert.ok(!jump.includes("queueSakuraMotionRelease"),
    "wave-jump synthetic defeats must not queue motion releases");
  // Exactly one queue call site keeps the single-writer lifecycle honest.
  assert.equal(game.split("queueSakuraMotionRelease(e);").length - 1, 1);
});

test("M6-14: defeated-wave set is index-based, so Guardian W1 kill retains while W3 completes", () => {
  assert.match(game, /sakuraMotionDefeatedWaves\.add\(e\.bossIndex\);/);
  assert.match(game, /SAKURA_MOTION_KINDS\[kind\]\.indices\.every\(i => sakuraMotionDefeatedWaves\.has\(i\)\)/);
  // Guardian indices [0,2]: after a W1-only defeat the pending map must not
  // gain a guardian entry (the every() gate returns before set()).
  const queue = game.slice(game.indexOf("function queueSakuraMotionRelease"),
    game.indexOf("function queueSakuraMotionRelease") + 700);
  const setOrder = [queue.indexOf("sakuraMotionDefeatedWaves.add"),
    queue.indexOf("indices.every"), queue.indexOf("pendingSakuraMotionReleases.set")];
  assert.ok(setOrder.every(pos => pos > 0) && setOrder[0] < setOrder[1] && setOrder[1] < setOrder[2],
    "queue order: record defeat -> all-waves check -> grace set");
});

test("M6-14: victory/ended states and the battle view keep atlases; only play-state releases fire", () => {
  // processSakuraMotionReleases is called from update() whose first line
  // already returns outside play; the processor re-checks defensively.
  assert.match(game, /function processSakuraMotionReleases\(\) \{\s*\n\s*if \(state !== "play"/);
  // The release path itself never runs from the victory sequence: grep the
  // victory/death presentation block for direct release calls.
  const victory = game.slice(game.indexOf("function startVictorySequence"),
    game.indexOf("function startVictorySequence") + 3000);
  assert.ok(!victory.includes("releaseSakuraMotionKind"),
    "victory presentation must not release motion atlases");
  assert.ok(!victory.includes("releaseTrialBossMotion"),
    "victory presentation must not release trial motion (F4 contract)");
});
