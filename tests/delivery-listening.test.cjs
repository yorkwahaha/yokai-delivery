"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
require("../js/delivery-lexicon.js");
const content = require("../js/words.js");
require("../js/delivery-media.js");
const cards = require("../js/card-collection.js");
const bridge = require("../js/card-delivery-bridge.js");

test("a delivery takes its format from the same marks snapshot as the draw", () => {
  const [word] = content.getStageWords("night-town");
  for (let marks = 0; marks <= 4; marks++) {
    const pick = bridge.chooseDeliveryWord([word], { [word.jp]: marks }, [], () => 0);
    assert.equal(pick.marksAtDispatch, marks);
    assert.equal(require("../js/delivery-listening.js").modeFor(marks), marks < 2 ? "text" : "listening");
  }
});

test("pickup labels separate collected marks from the mark being attempted", () => {
  const { pickupProgress } = require("../js/delivery-listening.js");
  const expected = [
    ["", 1], ["", 2], ["聽辨貨箱・第 3 印", 3],
    ["聽辨貨箱・第 4 印", 4], ["聽辨貨箱・複習", null]
  ];
  expected.forEach(([title, attempt], marks) => {
    assert.deepEqual(pickupProgress(marks), { title, collected: `目前收藏 ${marks}/4`, marks, attempt });
  });
});

test("journal reload preserves four stages, eligibility and event deduplication", () => {
  const rows = new Map();
  const storage = {
    get length() { return rows.size; },
    key: index => [...rows.keys()][index],
    getItem: key => rows.get(key) ?? null,
    setItem: (key, value) => rows.set(key, value)
  };
  const loc = { dev: true };
  rows.set(bridge.DEV_KEY, JSON.stringify({ v: 1, marks: { "ほん": 1 } }));
  const record = (id, qualification, ok = true) => bridge.openCards(storage, loc, []).record({
    id, kind: "delivery", jp: "ほん", ok, qualification
  });
  const stamp = () => bridge.openCards(storage, loc, []).marks("ほん");
  const independent = { mode: "listening", audioHeard: true, revealed: false, fallback: false };
  record("second", { mode: "text", revealed: true });
  assert.equal(stamp(), 2);
  record("stale-text", { mode: "text" });
  record("revealed", { ...independent, revealed: true });
  record("fallback", { ...independent, fallback: true });
  record("silent", { ...independent, audioHeard: false });
  record("wrong", independent, false);
  assert.equal(stamp(), 2);
  assert.equal(record("revealed", independent).reason, "duplicate");
  record("third", independent);
  assert.equal(stamp(), 3);
  record("fourth", independent);
  assert.equal(stamp(), cards.MARK_CAP);
  record("review", independent);
  assert.equal(stamp(), cards.MARK_CAP);
  assert.equal(bridge.openCards(storage, {}, []).marks("ほん"), 0);
});

test("every active word across all eight stages has a distinct playable picture set or a documented exception", () => {
  const listening = require("../js/delivery-listening.js");
  const exceptions = new Set();
  const counts = [];
  const imagePaths = new Set();
  for (const id of [...globalThis.DELIVERY_MEDIA.stageIds, "yomi"]) {
    const words = content.getStageWords(id);
    let playable = 0;
    for (const word of words) {
      const image = globalThis.DELIVERY_MEDIA.pathForWord("image", word.jp);
      assert.ok(image && fs.existsSync(path.join(__dirname, "..", image)), word.jp);
      imagePaths.add(image);
      const question = listening.createQuestion(word, words, globalThis.DELIVERY_MEDIA, () => 0.5);
      const audio = globalThis.DELIVERY_MEDIA.pathForWord("audio", word.jp);
      assert.ok(audio && fs.existsSync(path.join(__dirname, "..", audio)), word.jp);
      if (question.reason) {
        assert.equal(question.reason, "art-review", word.jp);
        exceptions.add(word.jp);
        continue;
      }
      playable++;
      assert.equal(question.options.length, 3);
      assert.equal(question.options.filter(option => option.word === word).length, 1);
      assert.equal(new Set(question.options.map(option => option.path)).size, 3);
      for (const option of question.options) {
        assert.ok(fs.existsSync(path.join(__dirname, "..", option.path)), option.path);
      }
    }
    counts.push(playable);
  }
  assert.deepEqual(counts, [20, 20, 19, 20, 20, 19, 19, 137]);
  assert.equal(imagePaths.size, 140);
  assert.deepEqual(exceptions, new Set(["くすり", "はみがきこ", "おみやげ"]));
});

test("answer positions vary without mixing meanings or including the same image", () => {
  const listening = require("../js/delivery-listening.js");
  const words = content.getStageWords("sakura-pass");
  const flower = words.find(w => w.jp === "はな");
  const positions = new Set();
  for (const roll of [0, 0.4, 0.8]) {
    const { options } = listening.createQuestion(flower, words, globalThis.DELIVERY_MEDIA, () => roll);
    positions.add(options.findIndex(option => option.word === flower));
    assert.ok(!options.some(option => option.word.jp === "さくら"));
  }
  assert.equal(positions.size, 3);
  assert.equal(listening.createQuestion(flower, [flower], globalThis.DELIVERY_MEDIA).reason, "distractor-images");
});

test("failed distractors are replaced, but a missing answer is a text fallback", async () => {
  const listening = require("../js/delivery-listening.js");
  const words = content.getStageWords("night-town");
  const media = globalThis.DELIVERY_MEDIA;
  const [answer] = words;
  const answerPath = media.pathForWord("image", answer.jp);
  const parcel = { mode: "listening" };
  let broken;
  await listening.prepare(parcel, answer, words, media, () => true, imagePath => {
    if (!broken && imagePath !== answerPath) broken = imagePath;
    return Promise.resolve(imagePath === broken ? null : { imagePath });
  });
  assert.ok(parcel.options);
  assert.ok(!parcel.options.some(option => option.path === broken));
  assert.equal(listening.ready(parcel), false);
  parcel.audioHeard = true;
  assert.ok(listening.ready(parcel));
  parcel.crossRevealed = true;
  assert.equal(listening.stampProof(parcel).revealed, true);

  const failed = { mode: "listening" };
  await listening.prepare(failed, answer, words, media, () => true, imagePath =>
    Promise.resolve(imagePath === answerPath ? null : { imagePath }));
  assert.equal(failed.fallback, "answer-image");
  assert.equal(listening.hidden(failed), false);
  assert.equal(listening.stampProof(failed).fallback, true);
});
