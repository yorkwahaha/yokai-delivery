const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const mode = require("../js/dev-mode.js");
const basic = require("../js/boss-basic-attack.js");

const ROOT = path.join(__dirname, "..");
const url = (search, origin = "http://127.0.0.1:8973") => new URL(origin + "/" + search);
const boss = (extra = {}) => ({ type: "boss", x: 0, y: 0, hp: 100, trialBoss: { id: "yomi-grave-samurai", height: 148 }, ...extra });
const run = (e, p, seconds, opts = {}) => {
  const out = [];
  for (let t = 0; t < seconds; t += 1 / 60) out.push(basic.step(e, p, 1 / 60, opts));
  return out;
};

test("genericBasic is an exact loopback DEV opt-in with its own isolated save", () => {
  assert.equal(mode.genericBasicAttack(url("?dev=1&bossLab=configure&genericBasic=1")), true);
  assert.equal(mode.isUniversalBossLab(url("?dev=1&bossLab=configure&genericBasic=1")), true);
  assert.equal(mode.isUniversalBossLab(url("?dev=1&bossLab=configure&genericBasic=0")), true);
  assert.equal(mode.genericBasicAttack(url("?dev=1&bossLab=configure&genericBasic=0")), false);
  assert.equal(mode.isUniversalBossLab(url("?dev=1&bossLab=configure&genericBasic=2")), false);
  assert.equal(mode.isUniversalBossLab(url("?dev=1&bossLab=configure&x=1")), false); // unknown keys still rejected
  for (const loc of [
    url("?genericBasic=1"), url("?dev=1&genericBasic=1&genericBasic=1"),
    url("?dev=1&genericBasic=1", "http://192.168.1.5:8973"), url("?dev=0&genericBasic=1"),
    url("?dev=1&genericBasic=1", "https://example.com")
  ]) assert.equal(mode.genericBasicAttack(loc), false, loc.href);
  assert.notEqual(mode.sessionKey(url("?dev=1&bossLab=configure&genericBasic=1")), mode.DEV_KEY);
  assert.equal(mode.sessionKey(url("?dev=1&bossLab=configure&genericBasic=1")), "yokai-delivery-dev-genericbasic-v1");
  assert.equal(mode.sessionKey(url("?dev=1&bossLab=configure")), mode.DEV_KEY);
});

test("per-boss profile: hold sits outside the 52px contact radius, resume = hold+34, reach scales with roster height", () => {
  const lantern = basic.profile(boss());
  const crab = basic.profile(boss({ trialBoss: { id: "tide-crab", height: 208 } }));
  const crabFinal = basic.profile(boss({ final: true, trialBoss: { id: "tide-crab", height: 208 } }));
  for (const p of [lantern, crab, crabFinal]) {
    assert.ok(p.hold > 52 && p.bodyGap > 52 && p.reach >= p.hold);
    assert.equal(p.resume - p.hold, 34);
    assert.equal(p.damage, 10);
  }
  assert.ok(crab.hold > lantern.hold && crab.reach > lantern.reach);
  assert.ok(crabFinal.reach > crab.reach);
});

test("hysteresis: holding persists between hold and resume, releases at resume", () => {
  const p = basic.profile(boss());
  let e = boss();
  const at = (x) => basic.step(e, { x, y: 0 }, 1 / 60, {});
  assert.equal(at(p.hold - 1).holding, true);
  assert.equal(at(p.hold + 20).holding, true);   // inside resume band: still holding
  e = boss(); e.genericBasic = { phase: "chase", t: 0, holding: true, struck: true, lockAng: 0 };
  assert.equal(basic.step(e, { x: p.resume, y: 0 }, 1 / 60, {}).holding, false); // at resume: chase again
});

test("one hit per strike at the windup moment; none while standing in contact range", () => {
  const e = boss(); const p = { x: 70, y: 0 };   // inside reach, outside contact radius
  const first = run(e, p, 0.3);
  assert.equal(first.filter(r => r.hit).length, 0, "no hit during the first 0.3s of windup");
  const e2 = boss();
  const seq = run(e2, p, 4.2);
  const hits = seq.filter(r => r.hit).length;
  assert.ok(hits >= 2 && hits <= 3, `expected ~2 strikes in 4.2s, got ${hits}`);
  assert.equal(e2.genericBasic.hits, hits);
  // every hit tick is a phase transition out of windup, never idle/contact
  for (const r of seq) if (r.hit) assert.ok(r.phase === "recovery");
});

test("misses: leaving reach, leaving the locked line, or a blocked line at the strike moment", () => {
  // out of reach by strike moment
  let e = boss();
  basic.step(e, { x: 70, y: 0 }, 1 / 60, {});
  assert.equal(e.genericBasic.phase, "windup");
  const miss = run(e, { x: 400, y: 0 }, 1.0);
  assert.equal(miss.filter(r => r.hit).length, 0);
  assert.ok(e.genericBasic.whiffs >= 1);
  // outside locked half-angle: strike aimed +x, player now far north
  e = boss();
  basic.step(e, { x: 70, y: 0 }, 1 / 60, {});
  const miss2 = run(e, { x: 70, y: -90 }, 1.0);
  assert.equal(miss2.filter(r => r.hit).length, 0);
  // wall between boss and player at windup start: never starts
  e = boss();
  const blocked = basic.step(e, { x: 70, y: 0 }, 1 / 60, { lineBlocked: true });
  assert.equal(blocked.started, false);
  assert.notEqual(e.genericBasic.phase, "windup");
  // busy (special cast) cancels a windup with no hit
  e = boss();
  basic.step(e, { x: 70, y: 0 }, 1 / 60, {});
  const cancelled = run(e, { x: 70, y: 0 }, 1.0, { busy: true });
  assert.equal(cancelled.filter(r => r.hit).length, 0);
});

test("movement clamp stops jitter: boss holds at engage range while the player strafes across its line", () => {
  const e = boss();
  let flips = 0, prevSign = 0, minGap = Infinity;
  for (let i = 0; i < 600; i++) {
    const phase = i / 600;
    // player approaches to ~90px then strafes across the boss line
    const p = i < 180 ? { x: 260 - i, y: 0 } : { x: 88, y: Math.round(38 * Math.sin(phase * Math.PI * 6)) };
    basic.step(e, p, 1 / 60, {});
    const raw = 170 / 60;
    const step = basic.clampStep(e, raw, 1 / 60, { p });
    const dx = step; // movement toward player along +x for this fixture
    e.x += dx;
    const gap = Math.hypot(p.x - e.x, p.y - e.y);
    minGap = Math.min(minGap, gap);
    if (dx > 0) { if (prevSign < 0) flips++; prevSign = 1; }
    else if (dx < 0) { if (prevSign > 0) flips++; prevSign = -1; }
  }
  assert.ok(minGap >= 52, `boss crossed into contact radius, minGap=${minGap}`);
  assert.ok(flips <= 1, `direction flips (jitter) = ${flips}`);
});

test("clampStep: backs off only inside bodyGap, never steps past hold", () => {
  const e = boss(); const p0 = basic.profile(e);
  e.genericBasic = { phase: "chase", t: 0, holding: true, struck: true, lockAng: 0 };
  assert.equal(basic.clampStep(e, 3, 1 / 60, { p: { x: 50, y: 0 } }) < 0, true);
  assert.equal(basic.clampStep(e, 3, 1 / 60, { p: { x: 70, y: 0 } }), 0);
  e.genericBasic.holding = false;
  assert.ok(basic.clampStep(e, 3, 1 / 60, { p: { x: p0.hold + 30, y: 0 } }) <= 30);
  // wall-blocked line in chase: waypoint pathing step passes through untouched
  assert.equal(basic.clampStep(e, 3, 1 / 60, { p: { x: 70, y: 0 }, lineBlocked: true }), 3);
});

test("game wiring preserves specialized routes and removes idle contact damage only on the generic route", () => {
  const game = fs.readFileSync(path.join(ROOT, "js/game.js"), "utf8");
  const index = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  assert.ok(index.includes("js/boss-basic-attack.js"));
  assert.match(game, /genericBasicEligible[\s\S]{0,600}!sealedBoss[\s\S]{0,300}!guardianBoss[\s\S]{0,300}!princessBoss[\s\S]{0,300}!tenguBoss/);
  assert.match(game, /!genericBasicEligible && !oniCombat\?\.supports\(e\)/);
  assert.match(game, /kind: "generic-basic", damage: 10/);
  assert.match(game, /sealedBasicT=\.80/); // sealed route untouched
  assert.match(game, /oniCombat\.engage/); // oni route untouched
});
