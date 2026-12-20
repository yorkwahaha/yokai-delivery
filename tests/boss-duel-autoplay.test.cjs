"use strict";
// Deterministic unit tests for tools/lab/boss-duel-core.cjs (integrated runner).
// No browser, no network. Telemetry contract vs canonical js/game.js lives in
// boss-duel-telemetry.test.cjs.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const core = require("../tools/lab/boss-duel-core.cjs");

const baseArgs = overrides => ({
  stage: "sakura-pass", wave: "4", hp: "100", build: "no-shoes",
  seed: "20261214", runs: "1", jobs: "1", seconds: "45",
  "timeout-seconds": "600", strategy: "orbit", port: "8963", ...overrides
});

test("expandPlan: single S3 wave4 preserved task", () => {
  const { tasks, options } = core.expandPlan(baseArgs({ "boss-move": "tenguSweep" }));
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].stage, "sakura-pass");
  assert.equal(tasks[0].wave, 4);
  assert.equal(tasks[0].boss, "櫻鬼·花天狗");
  assert.equal(tasks[0].preset, "noShoes");
  assert.equal(tasks[0].bossMove, "tenguSweep");
  assert.equal(options.port, 8963);
});

test("expandPlan: boss-move ignored off wave4 / non-candidate stages", () => {
  const { tasks } = core.expandPlan(baseArgs({ stage: "night-town", wave: "1", "boss-move": "tenguSweep" }));
  assert.equal(tasks[0].bossMove, null);
});

test("expandPlan: all stages/waves = 32, hp/build cross product, seed increments", () => {
  const { tasks } = core.expandPlan(baseArgs({ stage: "all", wave: "all", hp: "100,50", build: "no-shoes,realistic", runs: "2" }));
  assert.equal(tasks.length, 32 * 2 * 2 * 2);
  const first = tasks[0];
  assert.equal(first.seed, 20261214);
  assert.equal(tasks[tasks.length - 1].seed, 20261215);
  assert.equal(new Set(tasks.map(core.runKey)).size, tasks.length, "runKeys unique");
});

test("expandPlan: boss token filters by title", () => {
  const { tasks } = core.expandPlan(baseArgs({ stage: "all", wave: "all", boss: "酒吞" }));
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].stage, "hyakki-kyoto");
  assert.throws(() => core.expandPlan(baseArgs({ boss: "不存在的王" })), /matches no/);
});

test("expandPlan: rejects bad inputs and non-8963 ports", () => {
  assert.throws(() => core.expandPlan(baseArgs({ port: "8961" })), /restricted to port 8963/);
  assert.throws(() => core.expandPlan(baseArgs({ stage: "nope" })), /Invalid or duplicate/);
  assert.throws(() => core.expandPlan(baseArgs({ wave: "5" })), /Invalid --wave/);
  assert.throws(() => core.expandPlan(baseArgs({ hp: "0" })), /Invalid --hp/);
  assert.throws(() => core.expandPlan(baseArgs({ jobs: "5" })), /Invalid --jobs/);
  assert.throws(() => core.expandPlan(baseArgs({ build: "warp-drive" })), /Invalid --build/);
  assert.throws(() => core.expandPlan(baseArgs({ strategy: "yolo" })), /Invalid --strategy/);
});

// --- coverage classification --------------------------------------------------
const seen = (casts, extra = {}) => core.aggregateSeen(
  casts ? [{ candidate: "bambooDemon", kind: "bambooDemonDraft", move: "bambooPrison", casts, contacts: 1, hits: 0, oilDamage: 0, ...extra }] : []);

test("classifyCoverage: verified candidate cast requires seen casts > 0", () => {
  const c = core.classifyCoverage({ entered: true, entryVerified: true, seenTotals: seen(3),
    hazardKindsObserved: ["bambooDemonDraft"], candidateCurrentObserved: true, fightWallSeconds: 40 });
  assert.equal(c.classification, "verified-candidate-cast");
  assert.equal(c.candidateCasts, 3);
});

test("classifyCoverage: preserved S3 hazard observed is NOT a verified cast", () => {
  const c = core.classifyCoverage({ entered: true, entryVerified: true, seenTotals: seen(0),
    hazardKindsObserved: ["tenguSweep"], candidateCurrentObserved: false, fightWallSeconds: 40 });
  assert.equal(c.classification, "preserved-hazard-observed");
  assert.deepEqual(c.preservedKindsObserved, ["tenguSweep"]);
  assert.equal(c.candidateCasts, 0);
});

test("classifyCoverage: entry-only vs short vs candidate-zone-without-cast vs no-entry", () => {
  const base = { entered: true, entryVerified: true, seenTotals: seen(0), hazardKindsObserved: [], candidateCurrentObserved: false };
  assert.equal(core.classifyCoverage({ ...base, fightWallSeconds: 40 }).classification, "entry-only-no-cast");
  assert.equal(core.classifyCoverage({ ...base, fightWallSeconds: 4 }).classification, "short-entry-only");
  assert.equal(core.classifyCoverage({ ...base, candidateCurrentObserved: true, fightWallSeconds: 40 }).classification,
    "candidate-hazard-observed-no-cast-count");
  assert.equal(core.classifyCoverage({ ...base, entered: false, entryVerified: false, fightWallSeconds: 40 }).classification, "no-entry");
  assert.equal(core.classifyCoverage({ ...base, entryVerified: false, fightWallSeconds: 40 }).classification, "entered-invariant-failed");
  assert.equal(core.classifyCoverage({ ...base, hazardKindsObserved: ["slam"], fightWallSeconds: 40 }).classification,
    "shipped-hazard-observed-no-candidate");
});

// --- outcome classification -----------------------------------------------------
test("classifyOutcome: death beats boss-empty; won needs terminal evidence; infra beats all", () => {
  assert.equal(core.classifyOutcome({ sawLostOrLampout: true, bossDefeatedObserved: true, entered: true }), "died");
  // B v2: boss disappearing alone is NOT victory (dying/seam frames, non-final waves).
  assert.equal(core.classifyOutcome({ entered: true, bossDefeatedObserved: true }), "timeout");
  assert.equal(core.classifyOutcome({ entered: true, bossGoneObserved: true, encounterComplete: true }), "won");
  assert.equal(core.classifyOutcome({ entered: true, bossDefeatedObserved: true, encounterComplete: true }), "won");
  assert.equal(core.classifyOutcome({ entered: true, sawVictoryOrWon: true }), "won");
  assert.equal(core.classifyOutcome({ entered: false, bossDefeatedObserved: true, wallLimitReached: true }), "timeout");
  assert.equal(core.classifyOutcome({ entered: false, sawVictoryOrWon: true }), "timeout");
  assert.equal(core.classifyOutcome({ stopped: true }), "stopped");
  assert.equal(core.classifyOutcome({ infraError: true, sawLostOrLampout: true }), "infra-error");
  // Telemetry loseRun terminal is death evidence even if lampout poll was missed.
  assert.equal(core.classifyOutcome({ entered: true, telemetryTerminal: { reason: "damage" } }), "died");
});

// --- seen aggregation: contacts vs oil/shield/invulnerable stay separate -------
test("aggregateSeen: separates contacts, oil hits, shield/invuln blocks", () => {
  const t = core.aggregateSeen([
    { candidate: "shuten", kind: "shutenDraft", move: "oniWineFlame", casts: 4, contacts: 9, hits: 2,
      shieldBlocked: 3, invulnerableBlocked: 1, blockedNoDamage: 1, oilDamage: 27.5 },
    { candidate: "shuten", kind: "shutenDraft", move: "drunkenDance", casts: 1, contacts: 2, hits: 0,
      shieldBlocked: 0, invulnerableBlocked: 0, blockedNoDamage: 0, oilDamage: 0 }
  ]);
  assert.equal(t.casts, 5);
  assert.equal(t.contacts, 11);
  assert.equal(t.oilHits, 2);
  assert.equal(t.shieldBlocked, 3);
  assert.equal(t.invulnerableBlocked, 1);
  assert.equal(t.blockedNoDamage, 1);
  assert.equal(t.oilDamage, 27.5);
  assert.equal(core.aggregateSeen(null).casts, 0);
});

// --- hazard risk ------------------------------------------------------------------
test("hazardRisk: safe/preview/decoy zones are zero; disc/capsule/sector geometry works", () => {
  const p = { x: 100, y: 0 };
  assert.equal(core.hazardRisk(p, { x: 0, y: 0, paintShape: "disc", paintR: 200, safe: true }), 0);
  assert.equal(core.hazardRisk(p, { x: 0, y: 0, paintShape: "disc", paintR: 200, preview: true }), 0);
  assert.equal(core.hazardRisk(p, { x: 0, y: 0, paintShape: "disc", paintR: 200, visual: "decoy" }), 0);
  assert.ok(core.hazardRisk(p, { x: 0, y: 0, paintShape: "disc", paintR: 200 }) > 0.8);
  assert.equal(core.hazardRisk({ x: 500, y: 0 }, { x: 0, y: 0, paintShape: "disc", paintR: 200 }), 0);
  // Capsule lane from (0,0) to (300,0), r=40: point on the segment at x=150 is danger; beside it is not.
  const lane = { x: 0, y: 0, endX: 300, endY: 0, type: "lane", r: 40 };
  assert.ok(core.hazardRisk({ x: 150, y: 10 }, lane) > 0.9);
  assert.equal(core.hazardRisk({ x: 150, y: 200 }, lane), 0);
  // Sector: outside half-angle is safe.
  const sector = { x: 0, y: 0, type: "sector", r: 300, inner: 50, angle: 0, half: 0.5 };
  assert.ok(core.hazardRisk({ x: 150, y: 0 }, sector) > 0.8);
  assert.equal(core.hazardRisk({ x: -150, y: 0 }, sector), 0);
  // Unknown shape fallback: inside extent is danger, far away is zero.
  assert.ok(core.hazardRisk({ x: 10, y: 0 }, { x: 0, y: 0, r: 100 }) > 0.8);
  assert.equal(core.hazardRisk({ x: 900, y: 0 }, { x: 0, y: 0, r: 100 }), 0);
});

test("chooseAction: approaches from far, orbits at range, dashes out of hazard", () => {
  const state = { orbitDir: 1, lastKeys: "" };
  const far = core.chooseAction({ player: { x: 1000, y: 0 }, boss: { x: 0, y: 0 }, zones: [], bossHazardKind: null }, "orbit", state);
  assert.ok(far.keys.length > 0);
  assert.ok(Math.abs(far.target.x) < 300);

  // Standing inside a disc hazard with an exit dir available -> dash recommended.
  const zones = [{ x: 0, y: 0, paintShape: "disc", paintR: 160 }];
  const danger = core.chooseAction({ player: { x: 150, y: 0 }, boss: { x: 150, y: 300 }, zones, bossHazardKind: "x" }, "orbit", state);
  assert.equal(danger.dash, true);

  const none = core.chooseAction({ player: null, boss: null, zones: [] }, "orbit", state);
  assert.deepEqual(none.keys, []);
});

// --- resume decisions ---------------------------------------------------------------
const { tasks } = core.expandPlan(baseArgs({}));
const task = tasks[0];
const planSources = { "js/game.js": "abc" };
function fakeResult(overrides = {}) {
  return {
    schema: 1, runKey: core.runKey(task), attempt: 1,
    task: { stage: task.stage, wave: task.wave, hp: task.hp, build: task.build,
      seed: task.seed, strategy: task.strategy, bossMove: task.bossMove },
    outcome: "timeout", coverage: { classification: "entry-only-no-cast" },
    gate: { allPassed: true }, officialKeyDetected: false, errors: [],
    sourceHashes: planSources, ...overrides
  };
}

test("decideResume: valid skip, missing run, invalid once retries with archive, twice keeps", () => {
  assert.equal(core.decideResume({ existing: fakeResult(), task, planSources, currentHashesMatch: true }).action, "skip-valid");
  assert.equal(core.decideResume({ existing: null, task, planSources, currentHashesMatch: true }).action, "run");
  const badOnce = fakeResult({ outcome: "infra-error", errors: ["boom"] });
  const retry = core.decideResume({ existing: badOnce, task, planSources, currentHashesMatch: true });
  assert.equal(retry.action, "run");
  assert.equal(retry.attempt, 2);
  assert.equal(retry.archive, true);
  const badTwice = fakeResult({ attempt: 2, outcome: "infra-error", errors: ["boom"] });
  assert.equal(core.decideResume({ existing: badTwice, task, planSources, currentHashesMatch: true }).action, "keep-invalid");
  // Stopped (interrupted) is not valid -> retried once.
  assert.equal(core.decideResume({ existing: fakeResult({ outcome: "stopped" }), task, planSources, currentHashesMatch: true }).action, "run");
  // Died/won are valid game outcomes even with entry-only coverage.
  assert.equal(core.decideResume({ existing: fakeResult({ outcome: "died" }), task, planSources, currentHashesMatch: true }).action, "skip-valid");
});

test("decideResume: source-hash mismatch is a global stop, never a rerun", () => {
  const d = core.decideResume({ existing: fakeResult(), task, planSources, currentHashesMatch: false });
  assert.equal(d.action, "global-stop");
});

test("isValidResult: rejects errored, gate-failed, hash-drifted, wrong-task receipts", () => {
  assert.equal(core.isValidResult(fakeResult(), task, planSources), true);
  assert.equal(core.isValidResult(fakeResult({ errors: ["x"] }), task, planSources), false);
  assert.equal(core.isValidResult(fakeResult({ gate: { allPassed: false } }), task, planSources), false);
  assert.equal(core.isValidResult(fakeResult({ sourceHashes: { "js/game.js": "zzz" } }), task, planSources), false);
  assert.equal(core.isValidResult(fakeResult({ outcome: "gate-mismatch" }), task, planSources), false);
  assert.equal(core.isValidResult(null, task, planSources), false);
});

test("summarize: counts outcomes/coverages and aggregates seen totals without merging classes", () => {
  const rows = [
    { outcome: "died", coverage: { classification: "entry-only-no-cast" }, telemetry: { seenTotals: core.aggregateSeen(null) } },
    { outcome: "timeout", coverage: { classification: "verified-candidate-cast" },
      telemetry: { seenTotals: core.aggregateSeen([{ casts: 2, contacts: 3, hits: 1, oilDamage: 12 }]) } }
  ];
  const s = core.summarize(rows);
  assert.equal(s.total, 2);
  assert.equal(s.byOutcome.died, 1);
  assert.equal(s.byCoverage["verified-candidate-cast"], 1);
  assert.equal(s.seenTotals.casts, 2);
  assert.equal(s.seenTotals.oilDamage, 12);
});

// --- B v2: swept collision, walls, actual dash cooldown, skill range -----------
test("segmentBlocked: swept path catches thin walls endpoint checks miss; bounds enforced", () => {
  const wall = [{ x0: 100, y0: -50, x1: 120, y1: 50 }];
  // Endpoint (200,0) is clear of the wall, but the segment crosses it.
  assert.equal(core.segmentBlocked({ x: 0, y: 0 }, { x: 200, y: 0 }, wall, null), true);
  assert.equal(core.segmentBlocked({ x: 0, y: 0 }, { x: 80, y: 0 }, wall, null), false);
  assert.equal(core.segmentBlocked({ x: 0, y: -200 }, { x: 200, y: -200 }, wall, null), false);
  const bounds = { minX: 0, minY: 0, maxX: 300, maxY: 300 };
  assert.equal(core.segmentBlocked({ x: 20, y: 20 }, { x: 280, y: 20 }, [], bounds), false);
  assert.equal(core.segmentBlocked({ x: 20, y: 20 }, { x: 290, y: 20 }, [], bounds), true);
  assert.equal(core.clearanceAt({ x: 150, y: 50 }, wall, bounds), 30);
});

test("chooseAction: does not walk east into a swept wall between player and boss", () => {
  const state = { orbitDir: 1, lastKeys: "" };
  const action = core.chooseAction({
    player: { x: 0, y: 0 }, boss: { x: 500, y: 0 }, zones: [],
    bossHazardKind: null,
    solidsNear: [{ x0: 60, y0: -60, x1: 140, y1: 60 }], bounds: null
  }, "orbit", state);
  assert.notDeepEqual(action.keys, ["d"]);
  assert.equal(action.dash, false);
});

test("chooseAction: actual dashCd blocks dash-from-hazard; dashCd 0 allows it", () => {
  const state = { orbitDir: 1, lastKeys: "" };
  const zones = [{ x: 0, y: 0, paintShape: "disc", paintR: 160 }];
  const base = { boss: { x: 150, y: 300 }, zones, bossHazardKind: "x" };
  const cooling = core.chooseAction(
    { player: { x: 150, y: 0, dashCd: 1.2, dashReady: false }, ...base }, "orbit", state);
  assert.equal(cooling.dash, false);
  assert.equal(cooling.dashReady, false);
  const ready = core.chooseAction(
    { player: { x: 150, y: 0, dashCd: 0, dashReady: true }, ...base }, "orbit", state);
  assert.equal(ready.dash, true);
});

test("chooseAction: dash landing is swept-checked against walls", () => {
  const state = { orbitDir: 1, lastKeys: "" };
  const zones = [{ x: 0, y: 0, paintShape: "disc", paintR: 160 }];
  const action = core.chooseAction({
    player: { x: 150, y: 0, dashCd: 0 },
    boss: { x: 150, y: 300 }, zones, bossHazardKind: "x",
    solidsNear: [{ x0: 200, y0: -80, x1: 260, y1: 80 }], bounds: null
  }, "orbit", state);
  // East dash crosses the wall; any dash chosen must use another direction.
  assert.notDeepEqual(action.keys, ["d"]);
});

test("effectiveRange: katana reach pulls orbit in, low oil pushes it out, defaults unchanged", () => {
  const orbit = core.STRATEGIES.orbit;
  assert.equal(core.effectiveRange(orbit, {}), 190);
  assert.equal(core.effectiveRange(orbit, { katana: { reach: 140 } }), 119);
  assert.equal(core.effectiveRange({ range: 270 }, { katana: { reach: 140 } }), 119);
  assert.equal(core.effectiveRange(orbit, { player: { oil: 10, maxOil: 100 } }), 230);
  const state = { orbitDir: 1, lastKeys: "" };
  const a = core.chooseAction({ player: { x: 1000, y: 0 }, boss: { x: 0, y: 0 }, zones: [], katana: { reach: 140 } }, "orbit", state);
  assert.equal(a.rangeUsed, 119);
});

test("mergedZones: shipped telemetry shapes fill gaps; candidate shapes do not double-count", () => {
  const shipped = [{ hazard: { owner: "shipped", shapesKnown: true, shapes: [{ x: 1, y: 2, r: 50 }] } }];
  assert.equal(core.mergedZones({ zones: [], bossHazards: shipped }).length, 1);
  const cand = [{ hazard: { owner: "shuten", shapesKnown: true, shapes: [{ x: 1, y: 2, r: 50 }] } }];
  assert.equal(core.mergedZones({ zones: [{ x: 9, y: 9 }], bossHazards: cand }).length, 1);
  assert.equal(core.mergedZones({ zones: [], bossHazards: cand }).length, 1);
  assert.equal(core.mergedZones({}).length, 0);
});

test("chooseAction: speed-exposed step and invulnerable discount do not panic-dash", () => {
  const state = { orbitDir: 1, lastKeys: "" };
  const zones = [{ x: 0, y: 0, paintShape: "disc", paintR: 160 }];
  // Invulnerable time remaining discounts risk: no dash needed while inv > 0.5
  // at the disc edge (risk 0.9 * 0.35 = 0.315 < dash threshold).
  const calm = core.chooseAction(
    { player: { x: 150, y: 0, inv: 0.9, dashCd: 0 }, boss: { x: 150, y: 300 }, zones, bossHazardKind: "x" },
    "orbit", state);
  assert.equal(calm.dash, false);
});

test("expandPlan: telemetry is integrated (legacy --overlay alias, always on)", () => {
  assert.equal(core.expandPlan(baseArgs({ overlay: true })).options.overlayGame, true);
  assert.equal(core.expandPlan(baseArgs({})).options.overlayGame, true);
  assert.equal(core.expandPlan(baseArgs({})).options.telemetryMode, "integrated");
});

test("summarize: aggregates duel telemetry oil-by-source without merging seen totals", () => {
  const rows = [{
    outcome: "died", coverage: { classification: "entry-only-no-cast" },
    telemetry: {
      seenTotals: core.aggregateSeen(null),
      duelHitSummary: { oilDamageTotal: 30, bySourceOil: { ghost: 20, unknown: 10 } }
    }
  }];
  const s = core.summarize(rows);
  assert.equal(s.duelTelemetry.oilDamageTotal, 30);
  assert.deepEqual(s.duelTelemetry.bySourceOil, { ghost: 20, unknown: 10 });
});

// Overlay-contract coverage moved to boss-duel-telemetry.test.cjs (canonical js/game.js).

test("runKey: stable and sanitized", () => {
  assert.equal(core.runKey(task), core.runKey({ ...task }));
  assert.match(core.runKey(task), /^sakura-pass-w4-hp100-no-shoes-rotate-s20261214-orbit$/);
});

test("atomic write + lock: live lock blocks, stale lock reclaimed", async () => {
  const dir = await fs.mkdtemp(path.join(require("node:os").tmpdir(), "boss-duel-test-"));
  try {
    const file = path.join(dir, "result.json");
    await core.atomicWriteJson(file, { ok: 1 });
    assert.deepEqual(JSON.parse(await fs.readFile(file, "utf8")), { ok: 1 });
    const release = await core.acquireLock(dir);
    await assert.rejects(core.acquireLock(dir), /Another writer/);
    await release();
    // Stale lock from a dead pid is reclaimed.
    await fs.writeFile(path.join(dir, ".writer.lock"), JSON.stringify({ pid: 2147483646, startedAt: "x" }));
    const release2 = await core.acquireLock(dir);
    await release2();
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("hashFiles: deterministic sha256 over integrated core file", async () => {
  const lab = path.join(__dirname, "..", "tools", "lab");
  const a = await core.hashFiles(lab, ["boss-duel-core.cjs"]);
  const b = await core.hashFiles(lab, ["boss-duel-core.cjs"]);
  assert.deepEqual(a, b);
  assert.match(a["boss-duel-core.cjs"], /^[0-9a-f]{64}$/);
});
