"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const fc = require("fast-check");
const cards = require("../js/card-collection.js");
const { chooseDeliveryWord } = require("../js/card-delivery-bridge.js");

const options = { seed: 1201, numRuns: 160 };
const words = ["ほん", "かばん", "べんとう", "ぎゅうにゅう"].map(jp => ({ jp }));

test("delivery dispatch excludes blocked words and freezes the selected word's marks", () => {
  fc.assert(fc.property(
    fc.subarray(words),
    fc.tuple(...words.map(() => fc.integer({ min: 0, max: 4 }))),
    fc.double({ min: 0, max: 1 - Number.EPSILON, noNaN: true }),
    (blocked, counts, roll) => {
      const marks = Object.fromEntries(words.map(({ jp }, i) => [jp, counts[i]]));
      const eligible = words.filter(word => !blocked.includes(word));
      const duplicates = [...words, ...words.map(({ jp }) => ({ jp: jp.normalize("NFD") + " " }))];
      const choice = chooseDeliveryWord(duplicates, marks, blocked, () => roll);
      assert.deepEqual(choice.pool, eligible);
      if (!eligible.length) {
        assert.equal(choice.word, null);
        assert.equal(choice.reason, "empty");
        return;
      }
      assert.ok(eligible.includes(choice.word));
      assert.equal(choice.marksAtDispatch, marks[choice.word.jp]);
      marks[choice.word.jp] = -1;
      assert.ok(choice.marksAtDispatch >= 0 && choice.marksAtDispatch <= 4);
    }
  ), options);
});

test("delivery learning stamps require qualified success, deduplicate and stop at four", () => {
  const attempt = fc.record({
    id: fc.integer({ min: 1, max: 12 }),
    ok: fc.boolean(),
    mode: fc.constantFrom("text", "listening"),
    heard: fc.boolean(),
    revealed: fc.boolean(),
    fallback: fc.boolean()
  });
  fc.assert(fc.property(fc.integer({ min: 0, max: 4 }), fc.array(attempt, { maxLength: 36 }),
    (initial, attempts) => {
      const jp = "べんとう";
      let state = cards.loadState({ v: 1, marks: { [jp]: initial } });
      let expected = initial;
      const seen = new Set();
      for (const { id, ok, mode, heard, revealed, fallback } of attempts) {
        const qualified = expected < 2 ? mode === "text" : mode === "listening" && heard && !revealed && !fallback;
        if (!seen.has(id) && ok && qualified) expected = Math.min(4, expected + 1);
        seen.add(id);
        state = cards.applyEvent(state, {
          id: String(id), jp, kind: "delivery", ok,
          qualification: { mode, audioHeard: heard, revealed, fallback }
        }).state;
        assert.equal(state.marks[jp], expected);
      }
    }
  ), options);
});
