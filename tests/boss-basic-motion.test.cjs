const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const basic = require("../js/boss-basic-attack.js");

const ROOT = path.join(__dirname, "..");
// Slice 45 per-boss decisions (visually verified 2026-12-15), completed
// by V3-I slice10 (2026-12-15):
// WIRED to an existing clean physical clip:
//   bamboo-boar -> bambooCut (tusk-lowered strike), kyoto-crossroads-boss
//   -> crossing (lunge claw), yomi-grave-samurai -> heavySlash (staff
//   slash; glassy windup02 f52 replaced by clean f51 in slice46), tide-crab /
//   shipwreck-princess -> tidalFan body clip (claw/fan gesture; frames
//   carry no water VFX, hazard art is separate).
// WIRED in V3-I slice10:
//   snow-mountain-lion -> blizzardClaws (active01 repaired same-master
//   f64 smeared -> f66 clean down-press), ferry-shore-lion -> soulSplash
//   body clip (raised paw -> pressed paw; no water VFX in body frames),
//   ink-bamboo-witch -> basicSlash (new dedicated clip: cocked sleeve ->
//   one horizontal claw-sleeve sweep), yomi-word-soul-core -> basicSwipe
//   (new dedicated clip: cocked claw -> one downward claw swipe, no ring).
// Bosses without a candidate motion module keep the shipped
// pose="attack" sprite from slice 44.
const WIRED = [
  ["boss-bamboo-boar-motion.js", "bamboo-boar", "bambooCut"],
  ["boss-kyoto-crossroads-motion.js", "kyoto-crossroads-boss", "crossing"],
  ["boss-yomi-grave-samurai-motion.js", "yomi-grave-samurai", "heavySlash"],
  ["boss-tide-crab-motion.js", "tide-crab", "tidalFan"],
  ["boss-shipwreck-princess-motion.js", "shipwreck-princess", "tidalFan"],
  ["boss-snow-bear-motion.js", "snow-mountain-lion", "blizzardClaws"],
  ["boss-ink-bamboo-witch-motion.js", "ink-bamboo-witch", "basicSlash"],
  ["boss-ferry-lion-motion.js", "ferry-shore-lion", "soulSplash"],
  ["boss-yomi-word-soul-core-motion.js", "yomi-word-soul-core", "basicSwipe"],
];
const PENDING = [];
const bossE = (id, extra = {}) => ({ type: "boss", x: 0, y: 0, hp: 100, trialBoss: { id, height: 190 }, ...extra });

test("visualFor: windup progress, active only in the first .12s of recovery, then recovery, null outside", () => {
  const e = bossE("bamboo-boar");
  assert.equal(basic.visualFor(e), null);                       // no state yet
  basic.step(e, { x: 70, y: 0 }, 1 / 60, {});                    // enters windup
  assert.equal(e.genericBasic.phase, "windup");
  const w0 = basic.visualFor(e);
  assert.equal(w0.phase, "windup");
  assert.ok(w0.u >= 0 && w0.u < .2);
  for (let i = 0; i < 17; i++) basic.step(e, { x: 70, y: 0 }, 1 / 60, {});
  const w1 = basic.visualFor(e);
  if (w1) { assert.equal(w1.phase, "windup"); assert.ok(w1.u > w0.u && w1.u <= 1); }
  for (let i = 0; i < 40 && e.genericBasic.phase !== "recovery"; i++) basic.step(e, { x: 70, y: 0 }, 1 / 60, {});
  assert.equal(e.genericBasic.phase, "recovery");
  const early = basic.visualFor(e);
  assert.ok(early && early.phase === "active", `expected active just after strike, got ${JSON.stringify(early)}`);
  for (let i = 0; i < 20; i++) basic.step(e, { x: 70, y: 0 }, 1 / 60, {}); // past active window
  if (e.genericBasic.phase === "recovery") assert.equal(basic.visualFor(e).phase, "recovery");
  for (let i = 0; i < 90 && e.genericBasic.phase !== "cooldown"; i++) basic.step(e, { x: 70, y: 0 }, 1 / 60, {});
  if (e.genericBasic.phase === "cooldown") assert.equal(basic.visualFor(e), null);
});

test("wired bosses: genericBasicVisual selects the physical clip with phase/u passthrough", () => {
  for (const [file, id, move] of WIRED) {
    const mod = require(path.join(ROOT, "js", file));
    for (const phase of ["windup", "active", "recovery"]) {
      const e = bossE(id, { genericBasicVisual: { phase, u: .5 } });
      const pose = mod.select(e, 1.25);
      assert.ok(pose, `${id} ${phase}: expected pose`);
      assert.equal(pose.move, move, `${id} ${phase}`);
      assert.equal(pose.phase, phase, `${id} ${phase}`);
      assert.equal(pose.u, .5, `${id} ${phase}`);
      assert.equal(pose.basic, true, `${id} ${phase}`);
    }
  }
});

test("pending bosses: visual state falls back to idle/walk loops (documented gap, no fake strike)", () => {
  for (const [file, id] of PENDING) {
    const mod = require(path.join(ROOT, "js", file));
    const e = bossE(id, { genericBasicVisual: { phase: "active", u: .5 } });
    const pose = mod.select(e, 1.25);
    assert.ok(pose, `${id}: expected fallback pose`);
    assert.equal(pose.phase, "loop", `${id} must not claim strike phases`);
    assert.ok(["idle", "walk"].includes(pose.move), `${id} fallback move ${pose.move}`);
  }
});

test("A16 seal + hazard priority preserved: shield shows locomotion, foreign/matching hazard wins over basic visual", () => {
  for (const [file, id] of WIRED) {
    const mod = require(path.join(ROOT, "js", file));
    const sealed = bossE(id, { shield: true, genericBasicVisual: { phase: "active", u: .5 } });
    const sp = mod.select(sealed, 1.25);
    assert.equal(sp.phase, "loop", `${id} sealed must stay locomotion`);
    const foreign = bossE(id, { hazard: { kind: "unrelated-hazard" }, genericBasicVisual: { phase: "active", u: .5 } });
    assert.equal(mod.select(foreign, 1.25), null, `${id} foreign hazard must fail closed`);
  }
});

test("game wiring: visual published only on the generic route, cleared by hazard/knockback/rush", () => {
  const game = fs.readFileSync(path.join(ROOT, "js/game.js"), "utf8");
  assert.match(game, /e\.genericBasicVisual = \(!e\.hazard && !bambooMotion\?\.rush && !knocked\)\s*\n\s*\? window\.BOSS_BASIC_ATTACK\.visualFor\(e\) : null;/);
  assert.match(game, /if \(knocked \|\| e\.hazard\) e\.genericBasicVisual = null;/);
  assert.match(game, /genericBasicEligible && !knocked[\s\S]{0,2000}e\.genericBasicVisual =/);
});
