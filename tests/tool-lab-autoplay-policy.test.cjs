"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createPolicy, presets } = require("../tools/lab/autoplay-policy.cjs");

const position = { x: 0, y: 0 };
const scene = {
  state: "play", player: position, elapsed: 15, oil: 75, maxOil: 100,
  choices: [], orders: [], gems: [], enemies: [], hazards: [], bullets: [], solids: [],
  weaponLevels: { katana: 1 }, speed: 190, dashCd: 1, delivered: 0, goal: 8
};

test("AutoPlay selects visible choices through normal input bindings", () => {
  const bot = createPolicy(1201, presets.expert);
  assert.equal(bot.decide({ ...scene, interact: true }).press, "e");
  assert.equal(bot.decide({ ...scene, tutorial: true }).press, "Escape");
  assert.equal(bot.decide({ ...scene, state: "levelup", choices: [{ id: "passive:mag" }, { id: "weapon:katana:2" }] }).press, "2");
  assert.equal(bot.decide({ ...scene, state: "levelup", choices: [{ id: "coins:postcap" }, { id: "mutation:katana:mut_armorbreak" }] }).press, "2");
  assert.equal(bot.decide({ ...scene, state: "levelup", choices: [{ id: "late:mag" }, { id: "late:dmg" }] }).press, "2");
  assert.equal(bot.decide({ ...scene, bossQuiz: { ready: true, correct: 1, available: [0, 1, 2] } }).press, "2");
});

test("AutoPlay policies choose reproducibly and steer away from a danger zone", () => {
  const scenario = { ...scene, gems: [{ x: 230, y: 0, v: 4 }],
    hazards: [{ x: 72, y: 0, rx: 62, ry: 50, remaining: .3 }] };
  const a = createPolicy(44, presets.expert).decide(scenario);
  const b = createPolicy(44, presets.expert).decide(scenario);
  assert.deepEqual(a, b);
  assert.ok(!a.keys.includes("d") || a.keys.includes("w") || a.keys.includes("s"));
});

test("AutoPlay faces the katana into a reachable Boss, and configurable accuracy can produce a wrong answer", () => {
  const bot = createPolicy(1201, { ...presets.beginner, accuracy: 0, learnedBonus: 0 });
  const boss = { ...scene, player: { x: 0, y: 0 }, face: Math.PI, sword: { cooldown: 0, reach: 145 },
    enemies: [{ x: 125, y: 0, speed: 58, type: "boss", hp: 80 }] };
  assert.deepEqual(bot.decide(boss).keys, ["d"]);
  assert.equal(bot.decide({ ...boss, face: 0 }).reason, "face-attack");
  const action = bot.decide({ ...boss, bossQuiz: { ready: true, word: "町", correct: 1, available: [0, 1, 2] } });
  assert.ok(["1", "3"].includes(action.press));
});
test("V1.1 forms an unranked weapon at healthy oil and targets a required boss", () => {
  const { createV11 } = require("../tools/lab/autoplay-v2.cjs");
  const bot = createV11(1201, presets.expert);
  const choices = [{ id: "passive:oil_max" }, { id: "weapon:katana:2" }];
  assert.equal(bot.decide({ ...scene, state: "levelup", choices }).press, "2");
  assert.equal(bot.decide({ ...scene, oil: 35, state: "levelup", choices }).press, "1");
  const boss = { x: 400, y: 0, hp: 100, type: "boss", required: true, wave: 1 };
  const clone = { x: -180, y: 0, hp: 1, type: "boss", required: false };
  const decision = bot.decide({ ...scene, delivered: scene.goal, enemies: [clone, boss], interact: true });
  assert.equal(decision.reason, "approach-boss");
  assert.equal(decision.target, boss);
  assert.equal(bot.decide({ ...scene, enemies: [clone, boss], interact: true }).reason, "pickup");
  const orders = [200, 300].map(x => ({ pickup: { x, y: 0 }, to: { x: x + 100, y: 0 }, life: 30 }));
  assert.equal(bot.decide({ ...scene, orders }).target, orders[0].pickup);
});
test("V1 coincident boss does not collapse the orbit target onto the boss (M3 P1-1 guard)", () => {
  const bot = createPolicy(1201, presets.expert);
  const boss = { x: 0, y: 0, hp: 100, type: "boss", required: true, wave: 1 };
  const coincident = { ...scene, enemies: [boss] };
  const decision = bot.decide(coincident);
  assert.ok(decision.keys.length > 0, "expected an escape/orbit key, got " + JSON.stringify(decision));
  assert.ok(decision.target && decision.target.x > 0, "orbit target east of boss, got " + JSON.stringify(decision.target));
});

test("V2 default ignores the boss-present gem detour; explicit v2-gems takes it only at healthy oil pre-Lv5", () => {
  const { createV2, createV2Gems } = require("../tools/lab/autoplay-v2.cjs");
  const bossScene = { ...scene, enemies: [{ x: 400, y: 0, hp: 100, type: "boss", required: true }],
    gems: [{ x: 150, y: 0, v: 8 }], sword: { cooldown: 1, reach: 145 } };
  assert.equal(createV2(1201, presets.expert).decide(bossScene).reason, "approach-boss");
  const detour = createV2Gems(1201, presets.expert).decide({ ...bossScene });
  assert.equal(detour.reason, "gem-detour");
  assert.deepEqual(detour.target, { x: 150, y: 0 });
  assert.equal(createV2Gems(1201, presets.expert).decide({ ...bossScene, oil: 40 }).reason, "approach-boss");
  assert.equal(createV2Gems(1201, presets.expert).decide({ ...bossScene, weaponLevels: { katana: 5 } }).reason, "approach-boss");
});

test("A6 safe gem route preserves deliveries when oil is low or path crosses a wall", () => {
  const { createA6 } = require("../tools/lab/autoplay-a6.cjs");
  const bot = createA6(2524, presets.expert, "v1-gems");
  const gem = { x: 98, y: 0, v: 8 };
  const ready = { ...scene, oil: 80, magnet: 110, gems: [gem], interact: true };
  assert.equal(bot.decide(ready).reason, "safe-gem");
  assert.equal(bot.decide({ ...ready, oil: 40 }).reason, "pickup");
  assert.equal(bot.decide({ ...ready, solids: [{x0:41,x1:56,y0:-70,y1:70}] }).reason, "pickup");
});

test("A6 Kyoto build considers only the offered cards and retains emergency oil", () => {
  const { createA6 } = require("../tools/lab/autoplay-a6.cjs");
  const bot = createA6(2524, presets.expert, "v1-build");
  const offer = { ...scene, stage: "hyakki-kyoto", state: "levelup", choices: [
    {id:"weapon:hamaya:1"}, {id:"weapon:wind_hole:1"}, {id:"passive:oil_heal"}
  ] };
  assert.equal(bot.decide(offer).press, "2");
  assert.equal(bot.decide({ ...offer, oil: 30 }).press, "3");
  assert.equal(bot.decide({ ...offer, stage: "night-town" }).press, "1");
});

test("A6 boss range follows current loaded weapons and leaves the default V1 untouched", () => {
  const { bossRange } = require("../tools/lab/autoplay-a6.cjs");
  assert.ok(bossRange({ sword: { reach: 145 }, weaponRanges: { thunder: { radius: 350 } } }) > 150);
  assert.equal(bossRange({ sword:{ reach:145 }, weaponRanges:{} }), 145 * .76);
});
test("Kyoto core policy favors the leading owned weapon and leaves emergency healing available", () => {
  const { createA6 } = require("../tools/lab/autoplay-a6.cjs");
  const bot = createA6(2524, presets.expert, "v1-core");
  const offer = { ...scene, stage:"hyakki-kyoto", state:"levelup",
    weaponLevels:{katana:1, fire:3, wind_hole:1},
    choices:[{id:"weapon:katana:2"},{id:"weapon:fire:4"},{id:"passive:oil_heal"}] };
  assert.equal(bot.decide(offer).press, "2");
  assert.equal(bot.decide({ ...offer, oil:30 }).press, "3");
});
