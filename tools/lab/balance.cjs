"use strict";

const { randomFor } = require("../../js/game-skill-expansion.js");
const { chooseDeliveryWord } = require("../../js/card-delivery-bridge.js");
require("../../js/delivery-lexicon.js");
require("../../js/words.js");
const stagePaths = require("../../docs/STAGE_PATHS.json");

const [seedArg = "1201", samplesArg = "256", ...extra] = process.argv.slice(2);
const seed = Number(seedArg);
const samples = Number(samplesArg);
if (extra.length || !/^\d+$/.test(seedArg) || seed > 0xffffffff ||
    !/^\d+$/.test(samplesArg) || samples < 1 || samples > 10_000) {
  console.error("Usage: npm run lab:balance -- [uint32-seed] [samples-per-stage (1–10000)]");
  process.exitCode = 1;
} else {
  const stages = Object.keys(stagePaths.public_stages).map(stage => {
    const words = globalThis.CONTENT.getStageWords(stage);
    if (!words.length) throw new Error("Missing delivery vocabulary for " + stage);
    const marks = Object.fromEntries(words.map(({ jp }, index) => [jp, index % 5]));
    const random = randomFor(seed);
    const countsByMark = [0, 0, 0, 0, 0];
    const countsByWord = Object.fromEntries(words.map(({ jp }) => [jp, 0]));
    for (let i = 0; i < samples; i++) {
      const choice = chooseDeliveryWord(words, marks, [], random);
      if (!choice.word) throw new Error("Dispatch returned no word for " + stage);
      countsByWord[choice.word.jp]++;
      countsByMark[choice.marksAtDispatch]++;
    }
    return { stage, words: words.length, countsByMark, countsByWord };
  });
  console.log(JSON.stringify({
    schema: 1, scope: "delivery-dispatch-only", policy: "fixed-marks-0-to-4-by-word-order",
    seed, samplesPerStage: samples, stages
  }, null, 2));
}
