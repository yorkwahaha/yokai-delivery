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

test("pickup labels are unified sealed titles with only mark/attempt semantics", () => {
  const { pickupProgress } = require("../js/delivery-listening.js");
  const expected = [
    ["", 1], ["", 2], ["密封貨箱", 3],
    ["密封貨箱", 4], ["密封貨箱", null]
  ];
  expected.forEach(([title, attempt], marks) => {
    const progress = pickupProgress(marks);
    assert.deepEqual(progress, { title, marks, attempt });
    assert.equal("collected" in progress, false);
    for (const value of Object.values(progress)) {
      assert.doesNotMatch(String(value), /複習|目前收藏|第\s*[34]\s*印|\d+\s*\/\s*4/);
    }
  });
  for (const source of ["js/delivery-listening.js", "js/ui.js", "js/ui-delivery-listening.js"]) {
    const text = fs.readFileSync(path.join(__dirname, "..", source), "utf8");
    assert.doesNotMatch(text, /聽辨貨箱|目前收藏|聽辨複習|聽辨配送/);
  }
});

test("listening status uses the sealed label without review wording or numbers", () => {
  require("../js/ui-delivery-listening.js");
  const elements = [];
  const doc = {
    createElement: () => {
      const el = { hidden: false, textContent: "", setAttribute() {} };
      elements.push(el);
      return el;
    },
    body: { appendChild() {} }
  };
  const mount = globalThis.UI_DELIVERY_LISTENING.mount(doc);
  const status = elements[0];
  mount.sync({ mode: "listening", review: true, audioHeard: false }, false);
  assert.equal(status.hidden, false);
  assert.equal(status.textContent, "密封貨箱・聆聽語音");
  mount.sync({ mode: "listening", review: true, audioHeard: true }, false);
  assert.equal(status.textContent, "密封貨箱・前往收件處");
  mount.sync({ mode: "listening", review: false, audioHeard: true, crossRevealed: true }, false);
  assert.equal(status.textContent, "密封貨箱・本次不蓋印");
  mount.sync({ mode: "listening", fallback: "audio", audioHeard: true }, false);
  assert.equal(status.textContent, "一般配送・本次不蓋印");
  mount.sync({ mode: "listening", audioHeard: true }, true);
  assert.equal(status.textContent, "走到符合語音的圖片地墊");
  mount.sync({ mode: "text" }, false);
  assert.equal(status.hidden, true);
  assert.doesNotMatch(status.textContent, /複習|\d+\s*\/\s*4/);
});

test("pickup float draws only the sealed title or cargo name plus four diamonds", () => {
  const vm = require("node:vm");
  const listening = require("../js/delivery-listening.js");
  const ops = { texts: [], fills: [], strokes: [], crates: 0 };
  const gradient = { addColorStop() {} };
  const ctx = {
    fillStyle: "", strokeStyle: "", lineWidth: 1, font: "", textAlign: "start", textBaseline: "alphabetic",
    save() {}, restore() {}, translate() {}, rotate() {}, scale() {},
    measureText: text => ({ width: String(text).length * 10, actualBoundingBoxAscent: 12, actualBoundingBoxDescent: 3 }),
    fillText(text) { ops.texts.push(String(text)); },
    strokeText(text) { ops.texts.push(String(text)); },
    beginPath() { ops.path = []; },
    moveTo(x, y) { ops.path?.push([x, y]); },
    lineTo(x, y) { ops.path?.push([x, y]); },
    closePath() {},
    fill() { ops.fills.push({ style: this.fillStyle, path: [...(ops.path || [])] }); },
    stroke() { ops.strokes.push({ style: this.strokeStyle, width: this.lineWidth, path: [...(ops.path || [])] }); },
    fillRect() {}, strokeRect() {}, arc() {}, roundRect() {}, drawImage() {},
    createLinearGradient: () => gradient, createRadialGradient: () => gradient,
    setTransform() {}, clearRect() {}
  };
  const image = class { set src(value) { this._src = value; this.naturalWidth = 10; this.naturalHeight = 10; } get src() { return this._src; } };
  const window = {
    Image: image, location: { hostname: "127.0.0.1", search: "" }, ART: {}, FX: { glow() {} },
    VIEWPORT: { get: () => ({ scale: 1, width: 900, height: 600, offsetX: 0, offsetY: 0 }), bounds: () => ({ left: 0, top: 0, right: 900, bottom: 600, width: 900, height: 600 }) },
    matchMedia: () => ({ matches: false }), DELIVERY_LISTENING: listening
  };
  const document = {
    fonts: { check: () => true, load: () => Promise.resolve() },
    createElement: () => ({ width: 0, height: 0, getContext: () => ctx }),
    addEventListener() {}
  };
  const env = { window, document, location: window.location, URLSearchParams, Date, Math, console };
  env.globalThis = env;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../js/ui.js"), "utf8"), env);
  const draw = window.UI.drawPickupOrder;
  assert.equal(typeof draw, "function");
  const originalCrate = listening.drawCrate;
  listening.drawCrate = () => { ops.crates++; return true; };
  try {
    for (let marks = 0; marks <= 4; marks++) {
      ops.texts = []; ops.fills = []; ops.strokes = []; ops.crates = 0;
      const sealed = marks >= 2;
      draw(ctx, {
        mode: sealed ? "listening" : "text", marksAtDispatch: marks,
        word: { zh: "測試貨物", jp: "ほん", cue: "text" }
      }, 0, 0);
      const titles = ops.texts.filter(text => text === "密封貨箱" || text === "測試貨物");
      assert.ok(titles.length >= 1, `marks ${marks} keeps its necessary title`);
      assert.ok(ops.texts.every(text => !/複習|目前收藏|第\s*[34]\s*印|\d+\s*\/\s*4/.test(text)),
        `marks ${marks} draws no teaching or score text: ${ops.texts.join(",")}`);
      assert.ok(!ops.texts.includes("ほん"), `marks ${marks} never reveals the sealed word`);
      assert.equal(ops.fills.length, marks, `marks ${marks} filled diamonds`);
      assert.equal(ops.strokes.length, 4 - marks, `marks ${marks} empty diamonds`);
      if (marks < 3) {
        assert.notEqual(ops.strokes[0].width, ops.strokes.at(-1).width,
          `marks ${marks} highlights the next diamond`);
      } else if (marks === 3) {
        assert.equal(ops.strokes[0].width, 1.65, "marks 3 sole empty diamond is the highlighted next mark");
      }
      if (sealed) assert.equal(ops.crates, 1, `marks ${marks} keeps the crate picture`);
    }
  } finally {
    listening.drawCrate = originalCrate;
  }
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
