const {test} = require("node:test");
const assert = require("node:assert/strict");

// Slice20 (A13): the only genuine dying state in js/game.js is the
// victory-sequence clone in startVictorySequence ({...ent, hp:1,
// shield:false, dying:true, isClone:true, officialWaveBoss:false}).
// All nine candidate motions used to reject isClone in supports() before
// the dying branch, so their death/collapse clips could never draw in a
// genuine encounter. supports() now admits the dying victory pose while
// alive clones/summons (and gatekeeper minis where applicable) still fail
// closed. Browser evidence: scratch/muse-night-20261214/A13-orca-boss-audio/20-boar-and-collapse/
const CASES = [
  ["boss-tide-crab-motion.js", "tide-crab"],
  ["boss-shipwreck-princess-motion.js", "shipwreck-princess"],
  ["boss-bamboo-boar-motion.js", "bamboo-boar"],
  ["boss-ink-bamboo-witch-motion.js", "ink-bamboo-witch"],
  ["boss-kyoto-crossroads-motion.js", "kyoto-crossroads-boss"],
  ["boss-snow-bear-motion.js", "snow-mountain-lion"],
  ["boss-ferry-lion-motion.js", "ferry-shore-lion"],
  ["boss-yomi-grave-samurai-motion.js", "yomi-grave-samurai"],
  ["boss-yomi-word-soul-core-motion.js", "yomi-word-soul-core"],
];

for (const [file, id] of CASES) {
  test(`${id}: victory-clone dying pose selects death/collapse; alive clone/summon still fail closed`, () => {
    const motion = require(`../js/${file}`);
    const base = { type: "boss", trialBoss: { id, height: 200 }, hp: 300 };
    const victory = { ...base, hp: 1, shield: false, dying: true, isClone: true, officialWaveBoss: false, flash: 0 };
    assert.deepEqual(
      motion.select({ ...victory, vanish: 0.5 }, 0),
      { move: "death", phase: "collapse", u: 0.5 },
      `${id} victory clone at vanish .5`,
    );
    assert.equal(motion.select({ ...victory }, 0).u, 0, `${id} vanish defaults to collapse start`);
    assert.equal(motion.select({ ...victory, vanish: 0 }, 0).u, 1, `${id} vanish 0 reaches collapse end`);
    // Fail-closed behaviour for non-dying clones/summons is unchanged.
    for (const extra of [{ isClone: true }, { clone: true }, { isSummon: true }, { summon: true }]) {
      assert.equal(motion.select({ ...base, ...extra, hazard: null }, 0), null, `${id} ${JSON.stringify(extra)}`);
    }
    // Sampling covers the collapse range without leaving the plan.
    const count = motion.FRAME_PLAN.death.collapse;
    const seen = new Set();
    for (let i = 0; i <= 100; i++) seen.add(motion.sampleIndex("death", "collapse", { u: i / 100 }));
    assert.deepEqual([...seen].sort((a, b) => a - b), Array.from({ length: count }, (_, n) => n), `${id} collapse sampling`);
  });
}
