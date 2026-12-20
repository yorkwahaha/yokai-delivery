"use strict";
// M3 slice 03 regressions (lab tools only):
//  P1-1 orbit bot zero-vector / boss-body hold-position (M2 08 audit,
//       probe-orbit case A), including legitimate blocked hold.
//  P2-1 bossGoneObserved telemetry semantics (gone != defeated) with
//       outcome classification unchanged.
//  P2-2 shared shipped/candidate kind strings (snowTemple) must be
//       attributed by candidate owner, not by kind string alone.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const core = require("../tools/lab/boss-duel-core.cjs");

const onBoss = (extra = {}) => ({
  player: { x: 1000, y: 1000, oil: 50, maxOil: 100, inv: 0, shield: 0, dashCd: 0, dashReady: true, speed: 230 },
  boss: { x: 1000, y: 1000, hp: 600, max: 650, hazard: null },
  zones: [], solidsNear: [], bounds: null,
  katana: { reach: 720 }, bossHazards: [], bossHazardKind: null,
  ...extra
});

test("P1-1: coincident player/boss does not hold-position; dashes out on contact", () => {
  const a = core.chooseAction(onBoss(), "orbit", { orbitDir: 1, lastKeys: "" });
  assert.equal(a.reason, "dash-from-boss-contact");
  assert.equal(a.dash, true);
  assert.ok(a.keys.length > 0);
  assert.equal(a.bossDistance, 0);
  assert.equal(a.contactUrgent, true);
  // Fallback heading (east) + orbit tangent: escape target is not the boss point.
  assert.ok(a.target.x > 1000);
});

test("P1-1: coincident with stored heading reuses it instead of collapsing", () => {
  const a = core.chooseAction(onBoss(), "orbit", { orbitDir: 1, lastKeys: "", lastUx: -1, lastUy: 0 });
  assert.ok(a.keys.length > 0);
  assert.ok(a.target.x < 1000, "target follows stored west heading: " + JSON.stringify(a.target));
});

test("P1-1: coincident with dash on cooldown walks out instead of holding", () => {
  const obs = onBoss();
  obs.player = { ...obs.player, dashCd: 1.2, dashReady: false };
  const a = core.chooseAction(obs, "orbit", { orbitDir: 1, lastKeys: "" });
  assert.equal(a.dash, false);
  assert.ok(a.keys.length > 0);
  assert.equal(a.reason, "orbit-boss");
});

test("P1-1: contact dash triggers inside boss pressure, not at 80u", () => {
  const near = core.chooseAction(
    onBoss({ player: { x: 1050, y: 1000, oil: 50, maxOil: 100, inv: 0, shield: 0, dashCd: 0, dashReady: true, speed: 230 } }),
    "orbit", { orbitDir: 1, lastKeys: "" });
  assert.equal(near.dash, true);
  assert.equal(near.reason, "dash-from-boss-contact");
  const at80 = core.chooseAction(
    onBoss({ player: { x: 1080, y: 1000, oil: 50, maxOil: 100, inv: 0, shield: 0, dashCd: 0, dashReady: true, speed: 230 } }),
    "orbit", { orbitDir: 1, lastKeys: "" });
  assert.equal(at80.contactUrgent, false);
  assert.equal(at80.dash, false);
});

test("P1-1: fully blocked coincident case legitimately holds (no keys, no dash)", () => {
  const solidsNear = [
    { x0: 1040, y0: 940, x1: 1120, y1: 1060 }, { x0: 880, y0: 940, x1: 960, y1: 1060 },
    { x0: 940, y0: 1040, x1: 1060, y1: 1120 }, { x0: 940, y0: 880, x1: 1060, y1: 960 }];
  const obs = onBoss({ solidsNear });
  obs.player = { ...obs.player, speed: 800 }; // step 96: every swept step crosses a wall
  const a = core.chooseAction(obs, "orbit", { orbitDir: 1, lastKeys: "" });
  assert.deepEqual(a.keys, []);
  assert.equal(a.dash, false);
  assert.equal(a.reason, "hold-position");
});

test("P1-1: normal orbit-range behaviour unchanged (probe case D)", () => {
  const obs = onBoss({ player: { x: 1190, y: 1000, oil: 50, maxOil: 100, inv: 0, shield: 0, dashCd: 0, dashReady: true, speed: 230 } });
  const a = core.chooseAction(obs, "orbit", { orbitDir: 1, lastKeys: "" });
  assert.equal(a.reason, "orbit-boss");
  assert.equal(a.dash, false);
  assert.ok(a.keys.length > 0);
});

test("P2-1: deriveBossPresence separates absent from defeated", () => {
  const timeoutLike = core.deriveBossPresence({ entered: true, bossSeenAlive: true, bossPresentAtFinal: false, encounterComplete: false });
  assert.equal(timeoutLike.bossAbsentAtFinal, true);
  assert.equal(timeoutLike.bossGoneObserved, true, "legacy alias kept");
  assert.equal(timeoutLike.bossDefeatedObserved, false);
  const wonLike = core.deriveBossPresence({ entered: true, bossSeenAlive: true, bossPresentAtFinal: false, encounterComplete: true });
  assert.equal(wonLike.bossDefeatedObserved, true);
  const present = core.deriveBossPresence({ entered: true, bossSeenAlive: true, bossPresentAtFinal: true, encounterComplete: true });
  assert.equal(present.bossAbsentAtFinal, false);
  assert.equal(present.bossDefeatedObserved, false);
  const neverSeen = core.deriveBossPresence({ entered: true, bossSeenAlive: false, bossPresentAtFinal: false, encounterComplete: true });
  assert.equal(neverSeen.bossAbsentAtFinal, false);
});

test("P2-1: outcome classification unchanged by the new presence fields", () => {
  // Same inputs as before the telemetry clarification (M2 timeout pattern).
  assert.equal(core.classifyOutcome({ entered: true, bossGoneObserved: true, encounterComplete: false, wallLimitReached: true }), "timeout");
  assert.equal(core.classifyOutcome({ entered: true, bossGoneObserved: true, encounterComplete: true }), "won");
  assert.equal(core.classifyOutcome({ entered: true, bossDefeatedObserved: true }), "timeout");
  assert.equal(core.classifyOutcome({ entered: true, bossDefeatedObserved: true, encounterComplete: true }), "won");
});

test("P2-2: shared snowTemple kind seen only as shipped is not candidate evidence", () => {
  const shippedOnly = core.classifyCoverage({
    entered: true, entryVerified: true, seenTotals: core.aggregateSeen([]),
    hazardKindsObserved: ["snowTemple"], candidateCurrentObserved: false,
    candidateHazardKindsObserved: [], fightWallSeconds: 58 });
  assert.equal(shippedOnly.classification, "shipped-hazard-observed-no-candidate");
  assert.deepEqual(shippedOnly.candidateKindsObserved, []);
  assert.deepEqual(shippedOnly.shippedKindsObserved, ["snowTemple"]);
  assert.equal(shippedOnly.kindObservationSource, "candidate-owner-attributed");

  const candidateOwned = core.classifyCoverage({
    entered: true, entryVerified: true, seenTotals: core.aggregateSeen([]),
    hazardKindsObserved: ["snowTemple"], candidateCurrentObserved: false,
    candidateHazardKindsObserved: ["snowTemple"], fightWallSeconds: 58 });
  assert.equal(candidateOwned.classification, "candidate-kind-observed-no-cast-count");
  assert.deepEqual(candidateOwned.candidateKindsObserved, ["snowTemple"]);
  assert.deepEqual(candidateOwned.shippedKindsObserved, []);
});

test("P2-2: legacy callers without attribution keep kind-string inference (documented gap)", () => {
  const legacy = core.classifyCoverage({
    entered: true, entryVerified: true, seenTotals: core.aggregateSeen([]),
    hazardKindsObserved: ["snowTemple"], candidateCurrentObserved: false, fightWallSeconds: 58 });
  assert.equal(legacy.classification, "candidate-kind-observed-no-cast-count");
  assert.equal(legacy.kindObservationSource, "kind-string-only-legacy");
});

test("runner wires presence derivation, candidate attribution, and contact-hold flip", () => {
  const runner = fs.readFileSync(path.join(__dirname, "..", "tools/lab/boss-duel-autoplay.cjs"), "utf8");
  assert.match(runner, /core\.deriveBossPresence\(\{/);
  assert.match(runner, /bossPresenceSemantics:/);
  assert.match(runner, /bossDefeatedObserved,/);
  assert.match(runner, /candidateHazardKindsObserved/);
  assert.match(runner, /contact-hold-flip-orbit/);
});
