"use strict";
// M6-AWAY-3H A4: hd2d-stress verdict must fail closed on every confirmed
// A1 false-green (MSAA, exact budget, dropped/losses, enemies/Boss,
// consecutive buckets, heartbeat, completeness) and on occupied ports.
const test = require("node:test");
const assert = require("node:assert/strict");
const net = require("node:net");
const { TEXTURE_BUDGET_EXACT, expectedBucketCount, evaluateChecks, isPortOccupied } =
  require("../tools/lab/hd2d-stress.cjs");

function buckets(n, { emptyAt = -1, skipAt = -1 } = {}) {
  const out = [];
  for (let i = 0; i < n; i++) {
    if (i === skipAt) { out.push({ index: i + 1, fromSec: (i + 1) * 10, toSec: (i + 2) * 10, hdRows: 50, polls: 10 }); continue; }
    out.push({ index: i, fromSec: i * 10, toSec: (i + 1) * 10, hdRows: i === emptyAt ? 0 : 50, polls: i === emptyAt ? 0 : 10 });
  }
  return out;
}

function good(durationMs = 15000) {
  const n = expectedBucketCount(durationMs);
  return {
    stage: "yomi", durationMs,
    stressTest: {
      stage: "yomi", preset: "overrun", sustainedMs: durationMs, backend: "HD-2D",
      valid: true, complete: true,
      loadVerification: { enemiesMax: 81, bossSeen: true },
      sustained: { buckets: buckets(n), heartbeat: { rows: 109, spanSec: durationMs / 1000 + 0.23 } },
    },
    glAttrs: { samples: 0, msaaOff: true },
    precheck: { samples: 0, msaaOff: true },
    pollRows: { dupes: 0, rowsKept: 1000, dropped: 0, losses: 0, peakTextureBytes: TEXTURE_BUDGET_EXACT - 100, textureBudget: TEXTURE_BUDGET_EXACT },
    lastCounters: { textureBudget: TEXTURE_BUDGET_EXACT },
    pageErrors: [], httpBad: [], consoleErrors: [],
  };
}

test("A4 hd2d-stress verdict passes a complete 15s (2 buckets) and 180s (18 buckets) run", () => {
  assert.equal(expectedBucketCount(15000), 2);
  assert.equal(expectedBucketCount(180000), 18);
  for (const ms of [15000, 180000]) {
    const checks = evaluateChecks(good(ms));
    assert.equal(Object.values(checks).every(Boolean), true, JSON.stringify(checks));
  }
});

test("A4 verdict fails closed when MSAA is actually on (precheck or final)", () => {
  const a = good(); a.glAttrs = { samples: 4, msaaOff: false };
  assert.equal(evaluateChecks(a).msaaOffOk, false);
  const b = good(); b.precheck = { samples: 0, msaaOff: null };
  assert.equal(evaluateChecks(b).msaaOffOk, false);
  const c = good(); c.glAttrs = null;
  assert.equal(evaluateChecks(c).samplesOk, false);
});

test("A4 verdict requires the exact 100663296 budget, not a wider reported one", () => {
  const a = good(); a.pollRows.textureBudget = 167772160; a.lastCounters.textureBudget = 167772160;
  const checks = evaluateChecks(a);
  assert.equal(checks.budgetExactOk, false);
  assert.equal(checks.peakWithinBudget, false);
  const b = good(); b.pollRows.peakTextureBytes = TEXTURE_BUDGET_EXACT + 1;
  assert.equal(evaluateChecks(b).peakWithinBudget, false);
  const c = good(); c.lastCounters.textureBudget = null;
  assert.equal(evaluateChecks(c).budgetExactOk, false);
});

test("A4 verdict fails on dropped rows or context losses, including unobserved losses", () => {
  const a = good(); a.pollRows.dropped = 1;
  assert.equal(evaluateChecks(a).droppedOk, false);
  const b = good(); b.pollRows.losses = 1;
  assert.equal(evaluateChecks(b).lossesOk, false);
  const c = good(); c.pollRows.losses = null;
  assert.equal(evaluateChecks(c).lossesOk, false);
  const d = good(); d.pollRows.dupes = 3;
  assert.equal(evaluateChecks(d).pollRowsUnique, false);
});

test("A4 verdict requires enemiesMax 81 and bossSeen", () => {
  const a = good(); a.stressTest.loadVerification.enemiesMax = 80;
  assert.equal(evaluateChecks(a).enemiesBossOk, false);
  const b = good(); b.stressTest.loadVerification.bossSeen = false;
  assert.equal(evaluateChecks(b).enemiesBossOk, false);
  const c = good(); delete c.stressTest.loadVerification;
  assert.equal(evaluateChecks(c).enemiesBossOk, false);
});

test("A4 verdict requires every expected consecutive 10s bucket with rows", () => {
  const missing = good(15000); missing.stressTest.sustained.buckets = buckets(1);
  assert.equal(evaluateChecks(missing).bucketsCovered, false);
  const gap = good(180000); gap.stressTest.sustained.buckets = buckets(18, { skipAt: 7 });
  assert.equal(evaluateChecks(gap).bucketsCovered, false);
  const empty = good(180000); empty.stressTest.sustained.buckets = buckets(18, { emptyAt: 17 });
  assert.equal(evaluateChecks(empty).bucketsCovered, false);
  const none = good(15000); none.stressTest.sustained.buckets = null;
  assert.equal(evaluateChecks(none).bucketsCovered, false);
});

test("A4 verdict requires heartbeat within 1s of the full sustained duration", () => {
  const a = good(180000); a.stressTest.sustained.heartbeat.spanSec = 170;
  assert.equal(evaluateChecks(a).heartbeatOk, false);
  const b = good(15000); b.stressTest.sustained.heartbeat = null;
  assert.equal(evaluateChecks(b).heartbeatOk, false);
  const c = good(180000); c.stressTest.sustained.heartbeat.spanSec = 179.2;
  assert.equal(evaluateChecks(c).heartbeatOk, true);
});

test("A4 verdict detects a non-complete stress even when valid", () => {
  const a = good(); a.stressTest.complete = false;
  const checks = evaluateChecks(a);
  assert.equal(checks.completeOk, false);
  assert.equal(Object.values(checks).every(Boolean), false);
});

test("A4 driver opens the collapsed perf panel before waiting for the stress select", () => {
  const src = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "tools", "lab", "hd2d-stress.cjs"), "utf8");
  assert.match(src, /details\.yokai-perf-panel/);
  assert.match(src, /panel\.open = true/);
  assert.doesNotMatch(src, /getByRole\('button', \{ name: \/效能實驗\//);
});

test("A4 port probe reports an occupied fixed port without touching its owner", async () => {
  const server = net.createServer();
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  try {
    assert.equal(await isPortOccupied(port), true);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
  assert.equal(await isPortOccupied(port), false);
});

test("S4 world-only replay rejects missing evidence, unmatched cold uploads and baseline drift", () => {
  const { verdict } = require("../tools/lab/s4-world-replay.cjs");
  const uploads = [["bambooCut", "update", 350208, 4]];
  const report = {
    seed: 543, msaa: 0, v1MistOff: true, budget: 96 * 1024 * 1024, warm: 10, loops: 24,
    calibration: {clockMs: 0.1, waitFrames: 1, queries: 22, gpuMs: 1.1},
    resident: {frame: 640, entries: [{id: 1, w: 384, h: 228, bytes: 350208, revision: 3,
      first: {frame: 210, kind: "bambooCut", reason: "cold", bytes: 350208, revision: 1}}]},
    css: [1026,685,2,1762,1177,0,0,1026,685,0,0,1026,685], negativePx: 1, timer: true, gpu: "test",
    frames: Array.from({length: 11}, (_, index) => ({
      index, tick: 641 + index, trace: [1,4], hash: String(index).padStart(64, "0"), shadowOrder: "a".repeat(64),
      camera: {x: index, z: 2, width: 900, height: 601}, refresh: !index, shadowDraws: +!index,
      tile: [0,0], sheets: ["1/384/192/0"], calls: 2, batches: 1, instances: 3, triangles: 6,
      buffer: 128, texture: 91342560, uploads, liveUploads: uploads, byKind: {bambooCut: 350208},
      liveDiff: 0, restoreDiff: 0
    })),
    arms: ["A","G","A2"].map(id => {
      const row = {interval: 16, callback: 4, outside: 12, world: 3, prepare: 2, submit: 1, gpu: 100};
      const arm = {id, n: 240, waitFrames: 1, target: id === "G" ? [1322,883] : [1762,1177], hud: [1762,1177], dpr: 2,
        samples: Array.from({length: 240}, (_, i) => ({i: 1 + i % 10, ...row}))};
      for (const [key, mean] of Object.entries(row)) arm[key] = {mean, p50: mean, p95: mean};
      return arm;
    })
  };
  assert.equal(verdict(report).valid, true);
  for (const change of [
    r => delete r.frames[3].camera.z, r => delete r.arms[1].samples[0].gpu,
    r => r.arms[1].samples.reverse(), r => r.arms[1].hud[1]--, r => r.negativePx = 0,
    r => r.frames[0].restoreDiff++, r => delete r.frames[2].shadowOrder,
    r => r.frames[0].trace[0] = 0, r => delete r.resident.entries[0].first.revision,
    r => r.resident.entries[0].first.frame = 641, r => r.calibration.queries--,
    r => r.arms[2].waitFrames = 61, r => r.timer = false, r => r.warm--
  ]) {
    const copy = structuredClone(report);
    change(copy);
    assert.throws(() => verdict(copy));
  }
  report.frames[7].liveUploads = [...uploads, ["glow","cold",16384,0], ["spark","cold",16384,0]];
  assert.deepEqual(verdict(report).invalid, ["not resident:7", "live uploads:7"]);
  report.frames[7].liveUploads = uploads;
  for (const mean of [105, 106]) {
    report.arms[2].gpu = {mean, p50: mean, p95: mean};
    for (const row of report.arms[2].samples) row.gpu = mean;
    assert.equal(verdict(report).valid, mean === 105);
  }
});
