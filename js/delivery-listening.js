(() => {
"use strict";

// This wrapped parcel is excluded from picture questions (おみやげ).
const CRATE_PATH = "assets/img/delivery/spirit-ferry/20.webp";
const modeFor = marks => marks >= 2 ? "listening" : "text";
const pickupLabels = ["", "", "聽辨貨箱・第 3 印", "聽辨貨箱・第 4 印", "聽辨貨箱・複習"];
const pickupSteps = pickupLabels.map((title, marks) => Object.freeze({
  title, collected: `目前收藏 ${marks}/4`, marks, attempt: marks < 4 ? marks + 1 : null
}));
const pickupProgress = marks => pickupSteps[marks] || pickupSteps[0];
const redraw = new Set(["くすり", "はみがきこ", "おみやげ"]);
// These pairs can describe the same subject, or are hard to tell apart at card size.
const conflicts = [
  ["ほん", "ノート"], ["はな", "さくら"], ["かみ", "てがみ"],
  ["さかな", "さけ", "まぐろ", "さば", "たい", "うなぎ", "やきざかな"],
  ["まぐろ", "さしみ"], ["さけ", "すし"], ["えび", "てんぷら"],
  ["しお", "さとう"], ["もち", "だいふく", "だんご"], ["まんじゅう", "だいふく"],
  ["おちゃ", "まっちゃ"], ["さつまいも", "やきいも"], ["やさい", "にんじん", "トマト", "なす"],
  ["ふくろ", "かばん", "にもつ"], ["はがき", "しゃしん"], ["タオル", "もうふ", "ふとん"]
].map(words => new Set(words));
const canonicalMeaning = word => (word.zh || "").normalize("NFKC").trim();
function compatible(a, b) {
  return a.path !== b.path && a.word.jp !== b.word.jp &&
    canonicalMeaning(a.word) !== canonicalMeaning(b.word) &&
    !conflicts.some(group => group.has(a.word.jp) && group.has(b.word.jp));
}

function shuffle(items, random) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function createQuestion(word, pool, media, random = Math.random, excluded = new Set()) {
  const picture = w => media?.pathForWord("image", w.jp);
  if (redraw.has(word.jp)) return { reason: "art-review" };
  const answer = { word, path: picture(word) };
  const audioPath = media?.pathForWord("audio", word.jp);
  if (!answer.path || excluded.has(answer.path)) return { reason: "answer-image" };
  if (!audioPath) return { reason: "audio" };
  const stage = w => media.entryFor(w.jp)?.stage;
  const answerStage = stage(word);
  const candidates = shuffle(pool.filter(w => !w.decoy && !redraw.has(w.jp)).map(w => ({
    word: w, path: picture(w)
  })).filter(option => option.path && !excluded.has(option.path) && compatible(answer, option)), random);
  candidates.sort((a, b) => rank(a.word) - rank(b.word));
  function rank(w) {
    if (w.packId && w.packId === word.packId) return 0;
    return stage(w) === answerStage ? 1 : 2;
  }
  for (const first of candidates) {
    const second = candidates.find(option => compatible(first, option));
    if (second) return { audioPath, options: shuffle([answer, first, second], random) };
  }
  return { reason: "distractor-images" };
}

function loadImage(path) {
  return new Promise(resolve => {
    const image = new Image();
    const timeout = setTimeout(() => finish(null), 4500);
    function finish(value) {
      clearTimeout(timeout);
      image.onload = image.onerror = null;
      resolve(value);
    }
    image.onload = () => {
      if (!image.naturalWidth) finish(null);
      else if (typeof image.decode === "function") image.decode().then(() => finish(image), () => finish(null));
      else finish(image);
    };
    image.onerror = () => finish(null);
    image.alt = "";
    image.decoding = "async";
    image.src = path;
  });
}

const hidden = parcel => parcel?.mode === "listening" && !parcel.fallback;
const ready = parcel => hidden(parcel) && !!parcel.options && parcel.audioHeard === true;
const report = new Set();
function downgrade(parcel, word, reason, paths) {
  parcel.fallback = reason;
  const key = word.jp + "|" + reason;
  if (!report.has(key)) {
    report.add(key);
    console.warn("[delivery-listening]", word.jp, reason, paths);
  }
}

function prepare(parcel, word, pool, media, current, load = loadImage) {
  const invalid = new Set();
  const loaded = new Map();
  const run = async () => {
    for (let attempt = 0; attempt < 3 && current(); attempt++) {
      const question = createQuestion(word, pool, media, Math.random, invalid);
      if (question.reason) {
        downgrade(parcel, word, question.reason, [
          media?.pathForWord("image", word.jp), media?.pathForWord("audio", word.jp), ...invalid
        ]);
        return;
      }
      const images = await Promise.all(question.options.map(({ path }) => loaded.get(path) || load(path)));
      if (!current() || parcel.fallback) return;
      question.options.forEach(({ path }, i) => {
        if (images[i]) loaded.set(path, images[i]);
        else invalid.add(path);
      });
      if (images.every(Boolean)) {
        parcel.options = question.options.map((option, i) => ({ ...option, image: images[i] }));
        return;
      }
    }
    if (current() && !parcel.fallback) downgrade(parcel, word, "distractor-images", [...invalid]);
  };
  return run();
}

function stampProof(parcel) {
  return {
    mode: parcel?.mode || "text",
    fallback: Boolean(parcel?.fallback),
    revealed: parcel?.crossRevealed === true,
    audioHeard: parcel?.audioHeard === true
  };
}

let crate;
function drawPicture(ctx, picture, x, y, size) {
  if (!(picture?.naturalWidth > 0) || !(picture.naturalHeight > 0)) return false;
  const width = size * Math.min(1, picture.naturalWidth / picture.naturalHeight);
  const height = size * Math.min(1, picture.naturalHeight / picture.naturalWidth);
  ctx.drawImage(picture, x - width / 2, y - height / 2, width, height);
  return true;
}
function drawCrate(ctx, x, y, size) {
  if (!crate && typeof Image === "function") {
    crate = new Image();
    crate.src = CRATE_PATH;
  }
  return drawPicture(ctx, crate, x, y, size);
}

const api = { CRATE_PATH, modeFor, pickupProgress, createQuestion, hidden, ready, prepare, downgrade, stampProof, drawCrate, drawPicture };
if (typeof module === "object" && module.exports) module.exports = api;
if (typeof globalThis !== "undefined") globalThis.DELIVERY_LISTENING = api;
})();
