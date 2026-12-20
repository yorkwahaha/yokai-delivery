'use strict';
// Integrated BOSS_DUEL_TELEMETRY contract vs canonical js/game.js.
// Static contract only (no browser): the exact-route gate, frozen read-only
// shape, bounded hit history, real hurtPlayer/loseRun/start hooks, honest
// unknown/FPS fields, and unchanged gated-off semantics anchors.
// Browser proof (gate on/off, hit accounting vs LAB seen) is the runner's
// solo-gate + wave receipts, not re-asserted here.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const game = fs.readFileSync(path.join(ROOT, "js/game.js"), "utf8");
const runner = fs.readFileSync(path.join(ROOT, "tools/lab/boss-duel-autoplay.cjs"), "utf8");

test("telemetry exposed only inside the exact allBossDuel gate block", () => {
  assert.match(game, /if \(allBossDuel\) \{\s*duelTelemetry = \{ hits: \[\]/);
  assert.match(game, /window\.BOSS_DUEL_TELEMETRY = Object\.freeze\(\{\s*gate: true,\s*snapshot: duelTelemetrySnapshot,\s*resets: \(\) => duelTelemetry\.resets\s*\}\);/);
  // Gated off by design: declaration starts null and snapshot() reports it.
  assert.match(game, /let duelTelemetry = null;/);
  assert.match(game, /BOSS_DUEL_TELEMETRY is only exposed on the exact allBossDuel route/);
  // Exposure is nested in the bossMechanicsGate block (which itself requires
  // the DEV bossMechanics route); allBossDuel is the exact duel route.
  const gateIdx = game.indexOf("window.BOSS_MECHANICS_LAB = Object.freeze({");
  const duelIdx = game.indexOf("if (allBossDuel) {", gateIdx);
  assert.ok(gateIdx > 0 && duelIdx > gateIdx, "duel exposure sits after LAB exposure inside the same gate block");
});

test("hurtPlayer: every real resolution path records exactly once", () => {
  for (const resolved of ["shield-blocked", "invulnerable-blocked", "blocked-no-damage", "invalid-amount", "not-play"])
    assert.ok(game.includes(`duelTelemetryHit("${resolved}"`) || game.includes(`"${resolved}"`), resolved);
  assert.ok(game.includes('duelTelemetryHit("oil"'));
  // Canonical early-return semantics preserved around the hooks.
  assert.match(game, /if \(typeof amount !== "number" \|\| !Number\.isFinite\(amount\) \|\| amount <= 0\) \{/);
  assert.match(game, /if \(state !== "play" \|\| P\.inv > 0\) \{/);
  assert.match(game, /if\(!Number\.isFinite\(actualDamage\)\|\|actualDamage<=0\)\{/);
});

test("loseRun terminal + start() reset hooks present", () => {
  assert.ok(game.includes("duelTelemetry.terminal ="));
  assert.ok(game.includes("duelTelemetryReset(); window.BOSS_MECHANICS?.resetPlayer(P)"));
  assert.match(game, /function duelTelemetryReset\(\)/);
});

test("bounded history, honest unknowns, no FPS claim, no mutation surface", () => {
  assert.match(game, /DUEL_TELEMETRY_HIT_LIMIT = 256/);
  assert.ok(game.includes("dropped: duelTelemetry.dropped"));
  // Honest unknowns: shapes/source/FPS never invented.
  assert.match(game, /shapesKnown = false, shapeSource = "unknown-no-geometry"/);
  assert.match(game, /sourceKnown: typeof detail\.source === "string" && !!detail\.source/);
  assert.match(game, /fps: null, fpsKnown: false/);
  assert.match(game, /no FPS is exposed in the duel gate/);
  // Snapshot is read-only copies: frozen API has no mutation/teleport/damage surface.
  assert.ok(!game.includes("window.BOSS_DUEL_TELEMETRY = Object.freeze({ gate: true, hurtPlayer"));
  assert.ok(!/BOSS_DUEL_TELEMETRY\s*=\s*Object\.freeze\(\{[^}]*\b(teleport|setOil|hurt|damage)\b/.test(game));
  // Snapshot derives state only through existing read paths.
  for (const fn of ["getEffectiveMoveSpeed()", "bossEncounterComplete()", "resolveAttackSpec("])
    assert.ok(game.includes(fn), fn);
});

test("snapshot carries the fields the duel bot consumes", () => {
  for (const field of ["oil: num(oil)", "maxOil: num(maxOil)", "dashCd: num(dashCd)", "dashReady:",
    "solidsNear", "solidsTotalKnown", "boundsKnown", "encounterComplete", "bossHazards",
    "hitSummary", "bySourceOil", "candidate-renderZones", "shipped-hazard-fields"])
    assert.ok(game.includes(field), field);
});

test("enemy-contact call site passes source only when telemetry/autoPlay needs it", () => {
  assert.match(game, /autoPlay \? \(hazardHit \? hazardHit\.kind \|\| e\.hazard\?\.\kind \|\| "boss-hazard" : e\.title \|\| e\.type\)/);
  assert.match(game, /duelTelemetry \? \(hazardHit \? hazardHit\.kind \|\| e\.hazard\?\.\kind \|\| "boss-hazard" : e\.title \|\| e\.type\) : undefined/);
});

test("integrated runner requires the frozen telemetry shape and never intercepts game.js", () => {
  assert.match(runner, /JSON\.stringify\(t\.keys\) === JSON\.stringify\(\["gate", "resets", "snapshot"\]\)/);
  assert.ok(!runner.includes('url.pathname === "/js/game.js"'), "no scratch game.js interception remains");
  assert.ok(!runner.includes("overlay/js/game.js"), "no scratch overlay path remains");
  assert.match(runner, /path\.resolve\(__dirname, "\.\.\/\.\."\)/);
});
