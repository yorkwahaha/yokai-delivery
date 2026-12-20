"use strict";
// M4 slice 03 (M3 P1-2 / P2-3): LAB-only v2-gems variant.
// Boss present + pre-Lv5 + healthy oil + nearby safe gem -> short detour.
// Base V2 (createV2 default) must ignore the detour; low oil / danger /
// already-Lv5 / no target must fall back to the base V2 decision.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { presets } = require("../tools/lab/autoplay-policy.cjs");
const { createV2, createV2Gems, GEM_DETOUR } = require("../tools/lab/autoplay-v2.cjs");

const boss = () => ({ x: 400, y: 0, hp: 100, type: "boss", required: true });
function scene(overrides = {}) {
  return {
    state: "play", player: { x: 0, y: 0 }, elapsed: 15, oil: 80, maxOil: 100,
    choices: [], orders: [], gems: [{ x: 150, y: 0, v: 8 }], enemies: [boss()],
    hazards: [], bullets: [], solids: [], weaponLevels: { katana: 1 },
    speed: 190, dashCd: 1, delivered: 0, goal: 8, magnet: 110, face: 0,
    sword: { cooldown: 1, reach: 145 }, interact: false,
    ...overrides
  };
}
const gemsBot = () => createV2Gems(1201, presets.expert);
const baseBot = () => createV2(1201, presets.expert);

test("v2-gems detours to a nearby safe gem while a boss is present; base V2 does not", () => {
  const base = baseBot().decide(scene());
  assert.equal(base.reason, "approach-boss");
  assert.equal(base.target.x, 400);
  const detour = gemsBot().decide(scene());
  assert.equal(detour.reason, "gem-detour");
  assert.deepEqual(detour.target, { x: 150, y: 0 });
  assert.deepEqual(detour.keys, ["d"]);
  // createV2 default stays the base policy even on the eligible scene.
  assert.equal(createV2(1201, presets.expert, {}).decide(scene()).reason, "approach-boss");
});

test("v2-gems falls back at low oil, with no gems, at Lv5, and without a boss", () => {
  assert.equal(gemsBot().decide(scene({ oil: 40 })).reason, "approach-boss", "low oil");
  assert.equal(gemsBot().decide(scene({ gems: [] })).reason, "approach-boss", "no gems");
  assert.equal(gemsBot().decide(scene({ weaponLevels: { katana: 5 } })).reason, "approach-boss", "Lv5 reached");
  const noBoss = gemsBot().decide(scene({ enemies: [] }));
  assert.equal(noBoss.reason, "gems", "no boss -> shared gem branch, not a detour");
  assert.deepEqual(noBoss.keys, baseBot().decide(scene({ enemies: [] })).keys);
});

test("danger at the gem, a hazard on the gem, and a wall across the path all block the detour", () => {
  const guarded = scene({ enemies: [boss(), { x: 150, y: 0, hp: 10, type: "grunt" }] });
  assert.equal(gemsBot().decide(guarded).reason, "approach-boss", "enemy sitting on the gem");
  const hazard = scene({ hazards: [{ x: 150, y: 0, rx: 62, ry: 50, remaining: 5 }] });
  assert.equal(gemsBot().decide(hazard).reason, "approach-boss", "hazard covering the gem");
  const wall = scene({ solids: [{ x0: 60, x1: 75, y0: -70, y1: 70 }] });
  assert.equal(gemsBot().decide(wall).reason, "approach-boss", "solid between player and gem");
  const far = scene({ gems: [{ x: GEM_DETOUR.maxDistance + 65, y: 0, v: 8 }] });
  assert.equal(gemsBot().decide(far).reason, "approach-boss", "gem beyond the detour distance cap");
});

test("reading protection and urgent-oil pickup outrank the detour", () => {
  const reading = scene({ job: { reading: true, correct: -1, pads: [], to: { x: 300, y: 0 } } });
  assert.equal(gemsBot().decide(reading).reason, "delivery-reading");
  assert.equal(baseBot().decide(reading).reason, "delivery-reading");
  const urgent = scene({
    oil: 40,
    orders: [{ pickup: { x: 200, y: 0 }, to: { x: 300, y: 0 }, life: 30 }]
  });
  assert.equal(gemsBot().decide(urgent).reason, "pickup", "low oil goes to the delivery pickup");
});

test("crowd escape outranks the detour and matches base V2", () => {
  const crowded = scene({ enemies: [boss(),
    { x: 35, y: 0, hp: 10, type: "grunt", speed: 90 },
    { x: -35, y: 0, hp: 10, type: "grunt", speed: 90 }] });
  const a = gemsBot().decide(crowded);
  const b = baseBot().decide(crowded);
  assert.equal(a.reason, "evade-crowd");
  assert.deepEqual(a.keys, b.keys);
});

test("detour is time-boxed and cooled down: no gem loop, no delivery loop", () => {
  const bot = gemsBot();
  assert.equal(bot.decide(scene()).reason, "gem-detour", "t=15 starts");
  assert.equal(bot.decide(scene({ elapsed: 16 })).reason, "gem-detour", "t=16 continues");
  assert.equal(bot.decide(scene({ elapsed: 15 + GEM_DETOUR.maxSeconds + .2 })).reason, "approach-boss",
    "past the time cap the detour ends");
  assert.equal(bot.decide(scene({ elapsed: 20 })).reason, "approach-boss",
    "cooldown blocks an immediate re-detour to the same static gem");
  assert.equal(bot.decide(scene({ elapsed: 15 + GEM_DETOUR.maxSeconds + GEM_DETOUR.cooldownSeconds + 2, player: { x: 60, y: 0 } })).reason,
    "gem-detour", "after cooldown a fresh safe gem may detour again");
});

test("arriving at the detour point ends the detour (gem collected/magnetized)", () => {
  const bot = gemsBot();
  assert.equal(bot.decide(scene()).reason, "gem-detour");
  const arrived = bot.decide(scene({ elapsed: 16, player: { x: 120, y: 0 }, gems: [] }));
  assert.equal(arrived.reason, "approach-boss");
});

test("CLI wiring: v2-gems in plan validation, policy map, help, replay sources; summary carries firstLv5/cause", () => {
  const cli = fs.readFileSync(path.join(__dirname, "..", "tools/lab/autoplay.cjs"), "utf8");
  assert.match(cli, /"v2-gems": createV2Gems/, "policy map");
  assert.match(cli, /\["v1","v1\.1","v2"[^\]]*"v2-gems"/, "plan validation allow-list");
  assert.match(cli, /--variant v1\|v1\.1\|v2\|v2-gems/, "help text");
  assert.match(cli, /"tools\/lab\/autoplay-v2\.cjs"/, "replay source hash covers the v2 policy file");
  assert.match(cli, /firstLv5: firstLv5 \?\? null/, "summary.runs firstLv5 passthrough");
  assert.match(cli, /cause: cause \?\? null/, "summary.runs cause passthrough");
});
