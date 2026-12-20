"use strict";
// M4 slice 02 (M3 compare P1-1): bounded duel observation series.
// Synthetic inputs only (no browser): boss leaves/returns, HP plateau +
// encounterComplete defeat, long-series cap, no-boss/null + unobservable.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const core = require("../tools/lab/boss-duel-core.cjs");

const ROOT = path.resolve(__dirname, "..");
const runner = fs.readFileSync(path.join(ROOT, "tools/lab/boss-duel-autoplay.cjs"), "utf8");

function worldWith(boss, t = 0) {
  return {
    stage: "hyakki-kyoto", state: "play", elapsed: t,
    player: { x: 100, y: 200 },
    bosses: boss ? [boss] : []
  };
}
function telemetryWith(bossHaz, encounterComplete = false, elapsed = 0) {
  return {
    gate: true, elapsed, encounterComplete,
    player: { x: 100, y: 200, oil: 50 },
    bossHazards: bossHaz,
    timing: { now: elapsed * 1000, elapsed, fps: null, fpsKnown: false },
    terminal: null
  };
}
const labBoss = (hp, x = 300, y = 400) => ({
  x, y, hp, max: 650, index: 1, final: false, title: "錦幡伶", shield: false, hazard: "oniWineFlame"
});
const telBoss = (hp, x = 300, y = 400) => ({
  title: "錦幡伶", index: 1, final: false, hp, max: 650, x, y, shield: false,
  hazard: { kind: "oniWineFlame", phase: "active", candidate: "shuten", owner: "shuten",
    move: "oniWineFlame", shapesKnown: false, shapeSource: "unknown-no-geometry", shapes: [] }
});

test("boss leaves and returns: absent is recorded, never defeated, XY/HP null while absent", () => {
  const rec = core.createObservationRecorder();
  const present = t => ({
    wallSeconds: t, timestamp: "2026-12-16T00:00:00Z",
    world: worldWith(labBoss(100 - t), t), telemetry: telemetryWith([telBoss(100 - t)], false, t),
    expectedBossIndex: 1
  });
  const absent = t => ({
    wallSeconds: t, world: worldWith(null, t), telemetry: telemetryWith([], false, t),
    expectedBossIndex: 1
  });
  rec.push(present(0), { force: true });
  rec.push(absent(0.2));   // raw transition forces a sample inside the 0.5s interval
  rec.push(absent(0.7));
  rec.push(present(1.2));
  const s = rec.summary();
  assert.deepEqual(s.samples.map(x => x.bossState), ["present", "absent", "absent", "present"]);
  assert.equal(s.samples[1].transition, "present->absent");
  assert.equal(s.samples[3].transition, "absent->present");
  assert.equal(s.samples[1].bossHp, null);
  assert.equal(s.samples[1].boss, null);
  assert.equal(s.samples[1].candidateId, null);
  assert.equal(s.samples[1].labBossPresent, false);
  assert.equal(s.samples[1].encounterBossPresent, false);
  assert.equal(s.samples[1].encounterComplete, false);
  assert.deepEqual(s.samples[1].player, { x: 100, y: 200 });
  assert.equal(s.samples[0].candidateId, "shuten");
  assert.deepEqual(s.samples[0].boss, { x: 300, y: 400 });
  assert.equal(s.absentTransitions.length, 1);
  assert.equal(s.firstAbsentAt.wallSeconds, 0.2);
  assert.equal(s.lastAbsentAt.wallSeconds, 0.2);
  // Absent alone is not a defeat and not a win (existing semantics unchanged).
  const pres = core.deriveBossPresence({ entered: true, bossSeenAlive: true,
    bossPresentAtFinal: false, encounterComplete: false });
  assert.equal(pres.bossDefeatedObserved, false);
  assert.equal(core.classifyOutcome({ entered: true, bossGoneObserved: true,
    encounterComplete: false }), "timeout");
});

test("HP plateau then encounterComplete: repeated near-zero HP, then defeated (not merely absent)", () => {
  const rec = core.createObservationRecorder();
  for (let i = 0; i < 3; i++) {
    const t = i * 0.5;
    rec.push({ wallSeconds: t, world: worldWith(labBoss(2.9, 900 + i, 400), 100 + t),
      telemetry: telemetryWith([telBoss(2.9, 900 + i, 400)], false, 100 + t),
      expectedBossIndex: 1 });
  }
  rec.finish({ wallSeconds: 1.5, world: worldWith(null, 101.5),
    telemetry: telemetryWith([], true, 101.5), expectedBossIndex: 1 });
  const s = rec.summary();
  assert.deepEqual(s.samples.slice(0, 3).map(x => x.bossHp), [2.9, 2.9, 2.9]);
  assert.deepEqual(s.samples.slice(0, 3).map(x => x.gameSeconds), [100, 100.5, 101]);
  assert.equal(s.samples[3].bossState, "defeated");
  assert.equal(s.samples[3].transition, "present->defeated");
  assert.equal(s.samples[3].encounterComplete, true);
  assert.equal(s.samples[3].bossHp, null);
  assert.equal(s.minBossHpObserved, 2.9);
  assert.equal(s.lastPresentBossHp, 2.9);
  assert.equal(s.byBossState.defeated, 1);
  assert.equal(s.absentTransitions.length, 0);
});

test("long series: capped at limit, first/last kept, absent transition kept, dropped counted", () => {
  const rec = core.createObservationRecorder({ limit: 400, intervalSeconds: 0.5 });
  for (let i = 0; i < 1000; i++) {
    const t = i * 0.5;
    const gone = i === 500;
    rec.push({
      wallSeconds: t, world: worldWith(gone ? null : labBoss(Math.max(0, 650 - i)), t),
      telemetry: telemetryWith(gone ? [] : [telBoss(Math.max(0, 650 - i))], false, t),
      expectedBossIndex: 1
    });
  }
  rec.finish({
    wallSeconds: 500, world: worldWith(labBoss(1), 500),
    telemetry: telemetryWith([telBoss(1)], false, 500), expectedBossIndex: 1
  });
  const s = rec.summary();
  assert.equal(s.count, 400);
  assert.ok(s.droppedSamples > 0);
  assert.equal(s.samples.length, 400);
  assert.equal(s.samples[0].seq, 0);
  assert.equal(s.samples[0].bossState, "present");
  assert.equal(s.lastSample.bossHp, 1);
  assert.equal(s.lastSample.wallSeconds, 500);
  assert.ok(s.samples.some(x => x.transition === "present->absent"), "absent transition sample retained");
  assert.ok(s.samples.some(x => x.transition === "absent->present"), "return transition sample retained");
  assert.equal(s.firstSample, s.samples[0]);
});

test("no boss / null: observable-empty is absent, missing sources are unobservable with nulls", () => {
  const rec = core.createObservationRecorder();
  const a = rec.push({ wallSeconds: 0, world: worldWith(null, 0),
    telemetry: telemetryWith([], false, 0), expectedBossIndex: 1 }, { force: true });
  assert.equal(a.bossState, "absent");
  assert.equal(a.labBossPresent, false);
  assert.equal(a.encounterBossPresent, false);
  assert.equal(a.bossHp, null);
  assert.equal(a.boss, null);
  assert.equal(a.candidateId, null);
  assert.equal(a.fps, null);

  const none = core.makeObservationSample({ wallSeconds: 1, world: null, telemetry: null, expectedBossIndex: 1 });
  assert.equal(none.bossState, "unobservable");
  assert.equal(none.labBossPresent, null);
  assert.equal(none.encounterBossPresent, null);
  assert.equal(none.player, null);
  assert.equal(none.boss, null);
  assert.equal(none.encounterComplete, null);
  assert.equal(none.terminal, null);
  assert.equal(none.fps, null);

  const gatedOff = core.makeObservationSample({
    wallSeconds: 2, world: null,
    telemetry: { gate: false, unknown: ["only on route"] }, expectedBossIndex: 1
  });
  assert.equal(gatedOff.bossState, "unobservable");
  assert.equal(gatedOff.encounterBossPresent, null);
});

test("interval throttling: same-state polls inside 0.5s are skipped; terminal change forces", () => {
  const rec = core.createObservationRecorder();
  const mk = t => ({ wallSeconds: t, world: worldWith(labBoss(100), t),
    telemetry: telemetryWith([telBoss(100)], false, t), expectedBossIndex: 1 });
  assert.ok(rec.push(mk(0)));
  assert.equal(rec.push(mk(0.1)), null);
  assert.equal(rec.push(mk(0.4)), null);
  assert.ok(rec.push(mk(0.5)));
  const dead = mk(0.6);
  dead.telemetry = { ...telemetryWith([telBoss(100)], false, 0.6),
    terminal: { reason: "damage", elapsed: 0.6, oil: 0 } };
  const termSample = rec.push(dead);
  assert.ok(termSample, "terminal appearance forces a sample");
  assert.deepEqual(termSample.terminal, { reason: "damage", elapsed: 0.6, oil: 0 });
  assert.equal(rec.summary().count, 3);
});

test("fps: null without a source, finite only when supplied by a source", () => {
  const s = core.makeObservationSample({ wallSeconds: 0, world: worldWith(labBoss(5), 0),
    telemetry: telemetryWith([telBoss(5)], false, 0), expectedBossIndex: 1 });
  assert.equal(s.fps, null);
  const withFps = core.makeObservationSample({ wallSeconds: 0, fps: 59.9,
    world: worldWith(labBoss(5), 0), telemetry: telemetryWith([telBoss(5)], false, 0),
    expectedBossIndex: 1 });
  assert.equal(withFps.fps, 59.9);
});

test("compatibility: old results without observationSeries stay valid; runner wiring present", () => {
  const { tasks } = core.expandPlan({ stage: "hyakki-kyoto", wave: "2", hp: "100",
    build: "realistic", seed: "20261214", runs: "1", jobs: "1", seconds: "120",
    "timeout-seconds": "600", strategy: "orbit", port: "8963" });
  const planSources = { "js/game.js": "abc" };
  const legacy = {
    schema: 1, runKey: core.runKey(tasks[0]), attempt: 1,
    task: { stage: tasks[0].stage, wave: tasks[0].wave, hp: tasks[0].hp, build: tasks[0].build,
      seed: tasks[0].seed, strategy: tasks[0].strategy, bossMove: tasks[0].bossMove },
    outcome: "timeout", coverage: { classification: "entry-only-no-cast" },
    gate: { allPassed: true }, officialKeyDetected: false, errors: [],
    sourceHashes: planSources
    // no telemetry.observationSeries: pre-M4 receipt shape
  };
  assert.equal(core.isValidResult(legacy, tasks[0], planSources), true);
  // Runner builds the series in result.telemetry and keeps fps:null at top level.
  assert.match(runner, /observationSeries: observationRecorder\.summary\(\)/);
  assert.match(runner, /fps: null,/);
  assert.match(runner, /observationRecorder\.finish\(/);
  assert.match(runner, /expectedBossIndex: task\.wave - 1/);
});

test("M4-09: target-wave schedule defeat corroborates a lab win without encounterComplete", () => {
  // Single-wave lab jumps fake-defeat prior waves; after the target dies,
  // schedule.defeated holds the target index while encounterComplete
  // (all waves) stays false. Old semantics are unchanged without schedule.
  const noSched = core.deriveBossPresence({ entered: true, bossSeenAlive: true,
    bossPresentAtFinal: false, encounterComplete: false });
  assert.equal(noSched.targetBossDefeatedObserved, false);
  assert.equal(noSched.bossDefeatedObserved, false);
  const pres = core.deriveBossPresence({ entered: true, bossSeenAlive: true,
    bossPresentAtFinal: false, encounterComplete: false,
    scheduleDefeated: [0, 1], expectedBossIndex: 1 });
  assert.equal(pres.targetBossDefeatedObserved, true);
  assert.equal(pres.bossDefeatedObserved, false, "encounterComplete semantics unchanged");
  assert.equal(core.classifyOutcome({ entered: true, bossGoneObserved: true,
    encounterComplete: false, targetBossDefeatedObserved: true }), "won");
  assert.equal(core.classifyOutcome({ entered: true, bossGoneObserved: true,
    encounterComplete: false }), "timeout", "absent alone never wins");
  assert.equal(core.classifyOutcome({ entered: false, bossGoneObserved: true,
    targetBossDefeatedObserved: true }), "timeout", "entry still required");
  // Runner + telemetry wiring: schedule snapshot on the exact duel route.
  assert.match(runner, /targetBossDefeatedObserved/);
  assert.match(runner, /tel\.schedule\?\.defeated/);
  const fs = require("node:fs");
  const path = require("node:path");
  const game = fs.readFileSync(path.join(__dirname, "..", "js", "game.js"), "utf8");
  assert.match(game, /schedule = bossSchedule\.snapshot\(\)/);
});
