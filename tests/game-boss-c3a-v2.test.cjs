"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const ai = require("../js/boss-ai.js");
globalThis.BOSS_AI = ai;
globalThis.C3A_V2_SIGNATURE = require("../js/c3a-v2-signature.js");

function fight(stageId, bossIndex, overrides = {}, version = "v2") {
  const boss = { type: "boss", officialWaveBoss: true, stageId, bossIndex, x: 0, y: 0,
    hp: 100, max: 100, final: bossIndex === 3, attackCd: 0, ...overrides };
  const player = { x: 145, y: 0 };
  const opts = { stageId, c3aBossVersion: version, blocked: () => false, escapeBlocked: () => false };
  const step = (dt = .025, extra = {}) => ai.step(boss, player, dt, { ...opts, ...extra });
  return { boss, player, step };
}

test("eight priority Bosses cast different attack forms through the live AI dispatcher", () => {
  const names = new Set();
  const forms = [];
  for (const stage of ["night-town", "sakura-pass"]) {
    for (let wave = 0; wave < 4; wave++) {
      const { boss, step } = fight(stage, wave, { hp: 45 });
      assert.equal(step().started, true);
      assert.equal(boss.hazard.kind, "c3aSignature");
      names.add(boss.hazard.c3aV2Art);
      const phases = new Set();
      for (let i = 0; i < 340 && boss.hazard; i++) {
        phases.add(boss.hazard.moves[boss.hazard.index].type);
        step();
      }
      assert.equal(boss.hazard, undefined);
      forms.push([...phases].join(","));
    }
  }
  assert.equal(names.size, 8);
  assert.equal(new Set(forms).size, 8);
});

test("the half-HP breach pilot keeps all three specials separate at low HP", () => {
  const moves = [];
  for (let oniCast = 0; oniCast < 3; oniCast++) {
    const { boss, step } = fight("night-town",3,{hp:20,oniCast});
    assert.equal(step(.025,{ nightTownOniMoves:true, oniBreach:true }).started,true);
    moves.push(boss.hazard.moves.map(move => move.type));
  }
  assert.deepEqual(moves,[["oni-leap"],["oni-spin"],["body-rush"]]);
  const previous = fight("night-town",3,{hp:20});
  assert.equal(previous.step(.025,{nightTownOniMoves:true}).started,true);
  assert.deepEqual(previous.boss.hazard.moves.map(move => move.type),["body-rush","oni-leap","blade"]);
});

test("M6-02-R2: oni body-rush has 0.20s prep + 0.65s warning, 520-1050 lane at 1240, reaches previewed end", () => {
  const { boss, step } = fight("night-town", 3, { hp: 20, oniCast: 2 });
  assert.equal(step(.025, { nightTownOniMoves: true, oniBreach: true }).started, true);
  const rush = boss.hazard;
  assert.equal(rush.moves.map(move => move.type)[0], "body-rush");
  assert.equal(rush.phase, "telegraph");
  assert.equal(rush.rushPrep, .20);
  assert.ok(Math.abs(rush.duration - .85) < 1e-9 || Math.abs(rush.duration - 1.10) < 1e-9,
    `telegraph is prep+warning, optionally extended by walking exit (got ${rush.duration})`);
  assert.ok(Math.abs(rush.rushWarn - (rush.duration - .20)) < 1e-9,
    "only the warning portion extends; prep stays 0.20s");
  assert.equal(rush.damage ?? rush.moves[0].damage, 20, "damage unchanged");
  const length = Math.hypot(rush.dash.endX - rush.dash.x, rush.dash.endY - rush.dash.y);
  assert.ok(length >= 520 && length <= 1050, `rush length 520-1050 (got ${length})`);
  assert.ok(Math.abs(rush.rushDuration - length / 1240) < 1e-9, "rush pace equals the 1240 charge speed");
  // Prep must elapse before active begins.
  step(.19, { nightTownOniMoves: true, oniBreach: true });
  assert.equal(rush.phase, "telegraph");
  const endX = rush.dash.endX, endY = rush.dash.endY;
  let ticks = 0, stops = 0;
  while (boss.hazard === rush && ticks++ < 400) {
    const event = step();
    if (event?.rushStopped) stops++;
  }
  assert.equal(stops, 1, "the stop-impact flag fires exactly once, at the previewed endpoint");
  assert.ok(Math.hypot(boss.x - endX, boss.y - endY) < 1, `rush must reach the previewed endpoint (at ${boss.x.toFixed(1)} of ${endX.toFixed(1)})`);
});

test("M6-02-R2: wall-clipped rush below 480 is not cast (min length is 520 when open)", () => {
  const wallFight = fight("night-town", 3, { hp: 20, oniCast: 2 });
  wallFight.player.x = 300;
  const walled = wallFight.step(.025, {
    nightTownOniMoves: true, oniBreach: true,
    blocked: (x) => x > 340, escapeBlocked: (x) => x > 340,
  });
  assert.equal(walled.started, false);
  assert.equal(wallFight.boss.hazard, undefined);
  // Open ground: even a 145px-away player gets the 520px minimum lane.
  const open = fight("night-town", 3, { hp: 20, oniCast: 2 });
  assert.equal(open.step(.025, { nightTownOniMoves: true, oniBreach: true }).started, true);
  assert.equal(Math.hypot(open.boss.hazard.dash.endX, open.boss.hazard.dash.endY), 520);
});

test("floating lantern patrol transitions to moving contact, and pause stops both motion and damage", () => {
  const { boss, player, step } = fight("night-town", 1);
  step();
  const h = boss.hazard;
  const from = JSON.stringify(h.shapes);
  step(.15);
  assert.notEqual(JSON.stringify(h.shapes), from);
  const paused = JSON.stringify(h.shapes);
  assert.equal(step(1, { paused: true }).hit, null);
  assert.equal(JSON.stringify(h.shapes), paused);
  for (let i = 0; i < 60 && h.phase !== "active"; i++) step();
  assert.equal(h.phase, "active");
  Object.assign(player, h.shapes[0]);
  assert.equal(step().hit?.kind, "ghost-lantern");
  assert.equal(step().hit, null);
});

test("seal, preview opponents and baseline can't cast a signature", () => {
  for (const boss of [{ shield: true }, { officialWaveBoss: false }, { isClone: true }, { revealT: .3 }]) {
    const { step, boss: e } = fight("night-town", 0, boss);
    step();
    assert.notEqual(e.hazard?.kind, "c3aSignature");
  }
  const baseline = fight("night-town", 0, {}, "baseline");
  assert.equal(baseline.step().started, true);
  assert.equal(baseline.boss.hazard.kind, "slam");
});

test("remaining waves have distinct spatial forms or keep the stage AI entry", () => {
  const native = {
    "rain-port": [1], "bamboo-maze": [1, 3], "hyakki-kyoto": [0],
    "snow-temple": [1], "spirit-ferry": [3], "yomi": [2]
  };
  for (const [stage, delegated] of Object.entries(native)) {
    for (let wave = 0; wave < 4; wave++) {
      const { boss, step } = fight(stage, wave, { hp: 45 });
      const result = step();
      assert.equal(boss.hazard?.kind === "c3aSignature", !delegated.includes(wave), stage + " wave " + wave);
      if (!delegated.includes(wave)) {
        assert.equal(result.started, true);
        assert.ok(boss.hazard.lanes.length + boss.hazard.shapes.length + boss.hazard.marks.length > 0);
      }
    }
  }
});

test("the ferry shore lion sends its two wave fronts out and back with a spatial offset", () => {
  const { boss, step } = fight("spirit-ferry", 0);
  step();
  const h = boss.hazard;
  assert.equal(h.moves[0].type, "river-sweep");
  while (h.phase === "telegraph") step();
  const origin = { ...h.shapes[0] };
  for (let i = 0; i < 18; i++) step();
  assert.ok(Math.hypot(h.shapes[0].x - origin.x, h.shapes[0].y - origin.y) > 100);
  while (h.phase === "active") step();
  assert.deepEqual(h.shapes[0], origin);
});
