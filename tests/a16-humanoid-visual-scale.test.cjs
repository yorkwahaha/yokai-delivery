const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ROOT = path.join(__dirname, "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");

// A16 slice 37: player-requested humanoid boss visual scale. Roster height is
// the single source: motion box() (Canvas + HD) and static sprite height tags
// (rosterBossHeight / stageSpriteHeight / kyotoHeight) both derive from it, so
// idle/walk/seal/attack/hurt/death and both backends scale together exactly
// once. Old -> new is round(old * 2/3). Beasts and documented exceptions are
// unchanged. Collision/combat geometry does not read these values.
const SCALED = [ // [file, matcher(id)->height, id, old, new]
  ["js/boss-roster-trial.js", "obj", "lantern-monk", 222, 148],
  ["js/boss-roster-trial.js", "obj", "shipwreck-princess", 232, 155],
  ["js/boss-roster-trial.js", "obj", "ink-bamboo-witch", 220, 147],
  ["js/kyoto-scene-art.js", "obj", "kyoto-taiko-warden", 219, 146],
  ["js/kyoto-scene-art.js", "obj", "kyoto-brocade-puppeteer", 230, 153],
  ["js/kyoto-scene-art.js", "obj", "kyoto-procession-marshal", 252, 168],
  ["js/snow-temple-art.js", "obj", "snow-frost-bell-guardian", 226, 151],
  ["js/snow-temple-art.js", "obj", "snow-white-kimono", 232, 155],
  ["js/snow-temple-art.js", "obj", "snow-ice-pillar-boss", 226, 151],
  ["js/late-stage-art.js", "arr", "drowned-maiden", 234, 156],
  ["js/late-stage-art.js", "arr", "ferryman", 258, 172],
  ["js/late-stage-art.js", "arr", "grave-samurai", 231, 154],
  ["js/late-stage-art.js", "arr", "cinder-priestess", 235, 157],
  ["js/late-stage-art.js", "arr", "word-soul-core", 276, 184],
];
const UNCHANGED = [ // beasts + documented exceptions (see slice receipt)
  ["js/boss-roster-trial.js", "obj", "stone-lion", 208],
  ["js/boss-roster-trial.js", "obj", "night-town-oni", 240], // pilot fixed-256-cell path; roster-only change would desync sealed/released
  ["js/boss-roster-trial.js", "obj", "tide-crab", 208],
  ["js/boss-roster-trial.js", "obj", "harbor-umibozu", 248], // wave creature art, not clearly humanoid
  ["js/boss-roster-trial.js", "obj", "bamboo-boar", 206],
  ["js/kyoto-scene-art.js", "obj", "kyoto-crossroads-boss", 219], // spider beast
  ["js/snow-temple-art.js", "obj", "snow-mountain-lion", 259], // bipedal lion beast
  ["js/late-stage-art.js", "arr", "shore-lion", 213],
  ["js/late-stage-art.js", "arr", "bell-oni", 236], // bell creature; visible alpha already ~103
  ["js/late-stage-art.js", "arr", "grave-serpent", 239],
];

function heightOf(file, kind, id) {
  const src = read(file);
  if (kind === "obj") {
    const m = src.match(new RegExp(`id: "${id}"[^}]*?height: (\\d+)`));
    assert.ok(m, `${file} ${id} height entry`);
    return Number(m[1]);
  }
  const m = src.match(new RegExp(`\\["${id}", "[^"]*", (\\d+),`));
  assert.ok(m, `${file} ${id} height entry`);
  return Number(m[1]);
}

test("clearly humanoid roster bosses are scaled to round(old*2/3)", () => {
  for (const [file, kind, id, oldH, newH] of SCALED) {
    assert.equal(newH, Math.round(oldH * 2 / 3), `${id} expected pair`);
    assert.equal(heightOf(file, kind, id), newH, `${id} in ${file}`);
  }
});

test("beasts and documented exceptions keep their former heights", () => {
  for (const [file, kind, id, oldH] of UNCHANGED)
    assert.equal(heightOf(file, kind, id), oldH, `${id} in ${file}`);
  // Bamboo warden final: already 154 visible (enemies.boss), near post-shrink peer scale.
  assert.match(read("js/bamboo-art.js"), /boss: \["bamboo-warden", 154, 290/, "bamboo-warden unchanged");
  // Sakura trio: drawn at sw=125 nominal in motion and native paths, already near player (114).
  assert.match(read("js/renderer.js"), /SAKURA_GUARDIAN_MOTION\.box\(sakuraPose,sw,footY\)/, "sakura 125 path unchanged");
});

test("Canvas and HD motion fallbacks match the new roster heights (no resurrection, no double scale)", () => {
  const pairs = [
    ["SHIPWRECK_PRINCESS_MOTION", 155], ["INK_BAMBOO_WITCH_MOTION", 147],
    ["YOMI_GRAVE_SAMURAI_MOTION", 154], ["YOMI_WORD_SOUL_CORE_MOTION", 184],
  ];
  for (const file of ["js/renderer.js", "js/game.js"]) {
    const src = read(file);
    for (const [mod, h] of pairs)
      assert.ok(src.includes(`${mod}.box(`) && src.match(new RegExp(`\\.${"box"}\\([^)]*\\|\\|${h},foot\\)`)) ||
        src.includes(`||${h},foot)`), `${file} ${mod} fallback ${h}`);
    for (const oldH of [232, 220, 231, 276])
      assert.doesNotMatch(src, new RegExp(`height\\|\\|${oldH},foot`), `${file} stale fallback ${oldH} gone`);
  }
  // Motion box() itself is untouched: it scales the passed height against the
  // measured reference alpha height exactly once.
  for (const rel of ["js/boss-shipwreck-princess-motion.js", "js/boss-ink-bamboo-witch-motion.js",
                     "js/boss-yomi-grave-samurai-motion.js", "js/boss-yomi-word-soul-core-motion.js"])
    assert.match(read(rel), /const scale = height \/ REF_VISIBLE_H;/, rel);
});
