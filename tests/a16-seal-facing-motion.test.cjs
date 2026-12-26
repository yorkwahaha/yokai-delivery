const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ROOT = path.join(__dirname, "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");

// A16 slice 36: (1) sealed candidate bosses must keep sharp locomotion art
// (idle/walk by e.walking) with no attack/hurt clips; (2) HD facing flip
// must not move the sprite pivot — placeSprite (js/hd2d/contract.mjs)
// centres at row.x + scaleX*(dx+dw/2), so dx must stay unchanged and the
// single scaleX flip mirrors in place (the old dx+dw shift moved the
// centre by a full frame width when facing left).
const CANDIDATES = [
  ["tide-crab", "js/boss-tide-crab-motion.js", "tide-crab", 208],
  ["shipwreck-princess", "js/boss-shipwreck-princess-motion.js", "shipwreck-princess", 232],
  ["bamboo-boar", "js/boss-bamboo-boar-motion.js", "bamboo-boar", 206],
  ["ink-bamboo-witch", "js/boss-ink-bamboo-witch-motion.js", "ink-bamboo-witch", 220],
  ["kyoto-crossroads-boss", "js/boss-kyoto-crossroads-motion.js", "kyoto-crossroads-boss", 219],
  ["snow-mountain-lion", "js/boss-snow-bear-motion.js", "snow-mountain-lion", 259],
  ["ferry-shore-lion", "js/boss-ferry-lion-motion.js", "ferry-shore-lion", 240],
  ["yomi-grave-samurai", "js/boss-yomi-grave-samurai-motion.js", "yomi-grave-samurai", 231],
  ["yomi-word-soul-core", "js/boss-yomi-word-soul-core-motion.js", "yomi-word-soul-core", 276],
];

test("sealed candidates return idle/walk locomotion only, never attack clips", () => {
  for (const [name, rel, id, h] of CANDIDATES) {
    const m = require(path.join(ROOT, rel));
    const e = { type: "boss", hp: 300, trialBoss: { id, height: h } };
    assert.equal(m.select({ ...e, shield: true }, 0).move, "idle", name);
    assert.equal(m.select({ ...e, shield: true, walking: true }, 0).move, "walk", name);
    const atk = m.select({ ...e, shield: true, walking: true, flash: .2, hazard: { kind: "slam", phase: "active" } }, 0);
    assert.equal(atk.move, "walk", `${name} sealed must not gain attack/hurt clips`);
    assert.equal(m.select({ ...e, shield: true, freezeT: .1 }, 0), null, `${name} sealed+freeze stays fail-closed`);
    assert.equal(m.select({ ...e, shield: true, revealT: .1 }, 0), null, `${name} sealed+reveal stays fail-closed`);
    assert.equal(m.select({ ...e, shield: true, hp: 0 }, 0), null, name);
  }
});

test("candidate boxes are canvas-centre anchored so a scaleX flip preserves the pivot", () => {
  for (const [name, rel, id, h] of CANDIDATES) {
    const m = require(path.join(ROOT, rel));
    const b = m.box({ bottom_y: 530 }, h, 44);
    assert.ok(Math.abs(b.dx + b.dw / 2) < 1e-12, `${name} centre anchor (both facings share e.x)`);
    // HD placeSprite centre under the fixed convention (dx unchanged):
    const right = 1 * (b.dx + b.dw / 2), left = -1 * (b.dx + b.dw / 2);
    assert.ok(Math.abs(left - right) < 1e-12, `${name} left/right centres coincide`);
    // Old convention (dx+dw with scaleX=-1) shifted by exactly dw:
    assert.equal(-1 * (b.dx + b.dw + b.dw / 2) - right, -b.dw, name);
  }
});

test("HD spatial passes dx unchanged with a single scaleX flip and keeps the seal overlay", () => {
  const game = read("js/game.js");
  assert.doesNotMatch(game, /dx:mirror===1\?\w+\.dx:\w+\.dx\+\w+\.dw/, "no double-flip dx shift remains");
  assert.doesNotMatch(game, /dx:mirror===1\?-ax:ax-(size|w)/, "harbor/shiome anchor double-flip removed");
  for (const bv of ["tbox", "pbox", "bbox2", "wbox", "sbox", "bbox3", "lbox", "sabox", "lobox"])
    assert.match(game, new RegExp(`\\{dx:${bv}\\.dx,dy:${bv}\\.dy`), bv);
  assert.match(game, /\{dx:-ax,dy:poseFoot-ay/, "harbor HD anchor-exact dx");
  assert.match(game, /const sealDetail=/, "HD seal overlay helper");
  assert.equal((game.match(/sealDetail\(\);/g) || []).length, 11, "harbor + 9 candidates draw the seal while shielded, plus the frozen-bamboo present path");
  for (const pose of ["harborPose", "tidePose", "princessPose", "boarPose", "witchPose", "spiderPose", "bearPose", "lionPose", "samuraiPose", "lordPose"])
    assert.doesNotMatch(game, new RegExp(`${pose}&&!e\\.shield&&`), `${pose} HD gate no longer excludes sealed`);
});

test("Canvas candidate branches and harbor keep the seal ring after drawing sharp art", () => {
  const renderer = read("js/renderer.js");
  assert.equal((renderer.match(/ctx\.restore\(\);if\(e\.shield&&!e\.dying\)drawBossSeal\(e,elapsed\);return;/g) || []).length, 10,
    "harbor + 9 Canvas candidates redraw the seal while shielded");
  assert.doesNotMatch(renderer, /dx:mirror===1\?-ax:ax-w/, "shiome present sprite uses anchor-exact dx");
});
