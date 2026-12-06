"use strict";

// 言靈圖鑑 C1/C2 正式路徑。載入現行 js/game.js 的 makeOrder / resolve。
// 沙箱鉤子（不是玩家十分鐘通關）：
// - 不載入 js/audio.js，AUDIO 只記錄呼叫名稱，不讀 MP3。
// - location.search 附 tilt=1，讓 VM 維持 2D 世界間距；dev=1 仍只決定存檔鍵。
// - usePool 只替換這局詞池；installJob 用同一張委託重放，檢查 event id 冪等。

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "..");
const read = name => fs.readFileSync(path.join(ROOT, name), "utf8");

function element(tag) {
  return {
    tag,
    style: {},
    hidden: false,
    children: [],
    dataset: {},
    value: "",
    textContent: "",
    setAttribute() {},
    appendChild(child) { this.children.push(child); return child; },
    addEventListener() {},
    querySelectorAll() { return []; }
  };
}

function createStorage() {
  const box = new Map([["yokai-tutorial-v1", '"skip"']]);
  const gate = { throwOnSet: false };
  return {
    gate,
    getItem(key) { return box.has(key) ? box.get(key) : null; },
    setItem(key, value) {
      if (gate.throwOnSet) throw new Error("quota");
      box.set(key, String(value));
    },
    raw: box
  };
}

function loadGame(options = {}) {
  const storage = options.storage || createStorage();
  const location = options.location || { hostname: "127.0.0.1", search: "?tilt=1" };
  const events = {};
  const canvas = {
    addEventListener() {},
    setPointerCapture() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }),
    focus() {}
  };
  const ctx = new Proxy({
    setTransform() {},
    fillText() {},
    measureText: () => ({ width: 40 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} })
  }, { get: (target, key) => target[key] || (() => {}) });
  const env = {
    console,
    Set,
    Map,
    Math,
    Date,
    JSON,
    Object,
    Array,
    Number,
    String,
    Error,
    URLSearchParams,
    performance: { now: () => 0 },
    navigator: {},
    innerWidth: 1280,
    innerHeight: 800,
    devicePixelRatio: 1,
    requestAnimationFrame() {},
    ...(options.classroom ? {
      setTimeout, clearTimeout,
      Image: class {
        naturalWidth = 1;
        set src(value) { this.onload?.(); }
      }
    } : {}),
    localStorage: storage,
    location,
    document: {
      hidden: false,
      body: element("body"),
      documentElement: element("html"),
      getElementById: id => id === "controls-open" ? { click() {} } : canvas,
      createElement: element,
      addEventListener() {}
    },
    addEventListener(name, fn) { events[name] = fn; }
  };
  env.window = env;
  const context = vm.createContext(env);
  const loaded = [];
  const run = file => {
    loaded.push(file);
    // 瀏覽器每個 script 有自己的詞法範圍；vm 共用一個 global，外層函式把 const api 隔開。
    vm.runInContext(`(() => {\n${read(file)}\n})()`, context, { filename: path.join(ROOT, file) });
  };
  for (const file of [
    ...(options.classroom ? ["js/delivery-lexicon.js", "js/delivery-media.js"] : []),
    "js/boss-seal-quiz.js",
    "js/words.js",
    "js/world.js",
    "js/dev-mode.js",
    "js/store.js",
    "js/config.js",
    "js/viewport.js",
    "js/controls.js",
    "js/overworld-layout.js",
    "js/overworld.js",
    "js/card-collection.js",
    "js/card-delivery-bridge.js",
    "js/delivery-listening.js"
  ]) run(file);
  context.CONTROLS.mount = () => {};
  const audioCalls = [];
  context.AUDIO = new Proxy({}, { get: (target, name) => () => { audioCalls.push(String(name)); return target; } });
  context.RENDERER = new Proxy({
    getCtx: () => ctx,
    getDpr: () => 1,
    getCam: () => ({ x: 0, y: 0 }),
    getShakeOffset: () => ({ x: 0, y: 0 })
  }, { get: (target, key) => target[key] || (() => {}) });
  context.FX = new Proxy({}, { get: () => () => {} });
  context.SKILLFX = { reset() {} };
  context.UI = new Proxy({ readableFont: () => "20px sans-serif" }, { get: (target, key) => target[key] || (() => {}) });
  let chooseCalls = 0;
  const originalChoose = context.CARD_DELIVERY.choose;
  context.CARD_DELIVERY.choose = function chooseCounter(...args) {
    chooseCalls += 1;
    return originalChoose.apply(this, args);
  };
  vm.runInContext(read("js/game-quiz-logic.js"), context, { filename: "js/game-quiz-logic.js" });
  vm.runInContext(read("js/game-geometry.js"), context, { filename: "js/game-geometry.js" });
    vm.runInContext(read("js/game-charm-math.js"), context, { filename: "js/game-charm-math.js" });
  vm.runInContext(read("js/game-spawn-math.js"), context, { filename: "js/game-spawn-math.js" });
  vm.runInContext(read("js/game-build-rules.js"), context, { filename: "js/game-build-rules.js" });
  vm.runInContext(read("js/game-delivery-rules.js"), context, { filename: "js/game-delivery-rules.js" });
  vm.runInContext(read("js/game-ink-trail.js"), context, { filename: "js/game-ink-trail.js" });
  vm.runInContext(read("js/game-violet-scent.js"), context, { filename: "js/game-violet-scent.js" });
  vm.runInContext(read("js/game-confusion.js"), context, { filename: "js/game-confusion.js" });
  vm.runInContext(read("js/game-seal-nail.js"), context, { filename: "js/game-seal-nail.js" });
  vm.runInContext(read("js/game-attack-specs.js"), context, { filename: "js/game-attack-specs.js" });
  vm.runInContext(read("js/game-catalog.js"), context, { filename: "js/game-catalog.js" });
  vm.runInContext(read("js/game-combat-math.js"), context, { filename: "js/game-combat-math.js" });
  vm.runInContext(read("js/game-weather.js"), context, { filename: "js/game-weather.js" });
  vm.runInContext(read("js/game-upgrade-choices.js"), context, { filename: "js/game-upgrade-choices.js" });
  vm.runInContext(read("js/game-run-summary.js"), context, { filename: "js/game-run-summary.js" });
  vm.runInContext(read("js/game-tutorial-rules.js"), context, { filename: "js/game-tutorial-rules.js" });
  const source = read("js/game.js");
  const end = source.lastIndexOf("})();");
  const hook = `window.fixture = {
    start, update, makeOrder, resolve, answerBoss,
    prepareBoss: word => { const bs = { x: P.x + 200, y: P.y, type: "boss", word: word || ALL[0], hp: 999, max: 999, shield: true }; enemies.push(bs); bossQ = mkQ(bs); bossQ.lock = 0; return bossQ; },
    bossQuestion: () => bossQ,
    prepareOrder: () => { if (!orders.length) makeOrder(); inter = orders[0] || null; if (!inter) return null; interact(); if (job) job.lock = 0; return job; },
    completeListeningMedia: () => {
      // These legacy fixtures use a synthetic word pool with no image/audio assets.
      if (!job?.parcel) return;
      Object.assign(job.parcel, {fallback:false,audioHeard:true,options:job.ans.map(word=>({word,image:{jp:word.jp}}))});
      job.reading=true;
      job.barrierTimer=10;
      tutorial=null;
      Object.assign(P,{x:job.to.x,y:job.to.y+70});
    },
    clearOrders: () => { orders = []; job = null; inter = null; },
    orders: () => orders.slice(),
    job: () => job,
    pool: () => ALL.slice(),
    houses: () => houses.slice(),
    state: () => state,
    delivered: () => delivered,
    usePool: words => replaceList(ALL, words),
    fillMis: () => { enemies = ALL.map((w, i) => ({ hp: 5, max: 5, type: "mis", w, x: P.x + 40 + i, y: P.y })); },
    setDelivered: value => { delivered = value; },
    setElapsed: value => { elapsed = value; },
    bindStudy: fn => { window.__studyPickCalls = 0; if (!study) return false; study.pick = (...args) => { window.__studyPickCalls += 1; return fn(...args); }; return true; },
    studyPickCalls: () => window.__studyPickCalls || 0,
    installJob: saved => { job = saved; state = "play"; },
    floats: () => texts.map(t => t.v),
    feedback: () => texts.find(t => t.feedback),
    clearFloats: () => { texts.splice(0); },
    writeMarks: marks => {
      const key = CARD_DELIVERY.cardKey(location);
      let prev = { v: 1, marks: {}, events: {} };
      try { const raw = JSON.parse(localStorage.getItem(key) || "null"); if (raw && raw.v === 1) prev = raw; } catch {}
      prev.marks = marks;
      prev.events = prev.events || {};
      localStorage.setItem(key, JSON.stringify(prev));
    },
    markOf: jp => CARD_DELIVERY.openCards(localStorage, location).marks(jp),
    cardDoc: () => { try { return JSON.parse(localStorage.getItem(CARD_DELIVERY.cardKey(location)) || "null"); } catch { return null; } },
    learningDoc: key => { try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; } }
  };`;
  runHook(source, end, hook, context);
  loaded.push("js/game.js");
  return {
    ...context.fixture,
    env: context,
    storage,
    location,
    audioCalls,
    loaded,
    events,
    resetChooseCount: () => { chooseCalls = 0; },
    chooseCalls: () => chooseCalls,
    armQuota: () => { storage.gate.throwOnSet = true; }
  };
}

function runHook(source, end, hook, context) {
  vm.runInContext(source.slice(0, end) + hook + source.slice(end), context, {
    filename: path.join(ROOT, "js/game.js")
  });
}

function words(n) {
  return ["あ", "い", "う", "え", "お", "か"].slice(0, n).map(jp => ({ jp, zh: "字" + jp }));
}

function boot(options) {
  const game = loadGame(options);
  game.useRandom = roll => { game.env.Math.random = () => roll; };
  return game;
}

function deliver(game) {
  const job = game.prepareOrder();
  assert.ok(job && job.word, "makeOrder 沒有產生委託");
  if (job.parcel) game.completeListeningMedia();
  const index = job.ans.indexOf(job.word);
  assert.ok(index >= 0);
  game.resolve(index);
  return job;
}

function chooseAt(game, pool, exclude, roll) {
  return game.env.CARD_DELIVERY.openCards(game.storage, game.location).choose(pool, exclude, () => roll);
}

test("old rain-port rain stamps do not qualify Kyoto candy for listening", () => {
  const storage = createStorage();
  const game = boot({ storage, classroom: true });
  const key = game.env.CARD_DELIVERY.OFFICIAL_KEY;
  const oldIds = [1, 2].map(n => `delivery:rain-port:mh4nyms0x:あめ:${n}`);
  const doc = { v: 1, marks: { あめ: 2 }, events: Object.fromEntries(oldIds.map(id => [id, true])) };
  storage.setItem(key, JSON.stringify(doc));
  game.useRandom(0);
  game.start("hyakki-kyoto");
  const candy = game.pool().find(word => word.jp === "あめ");
  assert.equal(candy.zh, "糖果");
  game.usePool([candy]);
  game.clearOrders();
  game.makeOrder();
  assert.equal(game.orders()[0].marksAtDispatch, 0);
  assert.equal(game.orders()[0].mode, "text");
  assert.equal(JSON.parse(storage.getItem(key)).marks.あめ, 2, "only reading the save must never rewrite it");
  deliver(game);
  assert.equal(game.markOf("あめ"), 1);
  assert.equal(game.markOf("legacy:あめ"), 2);
});

test("historical journal replays old bridge and new chopsticks as distinct cards", () => {
  const storage = createStorage();
  storage.key = index => [...storage.raw.keys()][index] ?? null;
  Object.defineProperty(storage, "length", { get: () => storage.raw.size });
  const game = boot({ storage, classroom: true });
  const key = game.env.CARD_DELIVERY.OFFICIAL_KEY;
  const oldSession = Date.UTC(2026, 9, 25).toString(36) + "abc";
  const newSession = Date.UTC(2026, 10, 21).toString(36) + "abc";
  storage.setItem(`${key}:journal-base`, JSON.stringify({ v: 1, marks: {}, events: {} }));
  for (const [session, n] of [[oldSession, 1], [oldSession, 2], [newSession, 1]]) {
    const id = `delivery:night-town:${session}:はし:${n}`;
    storage.setItem(`${key}:journal-event:${encodeURIComponent(id)}`, JSON.stringify({ id, jp: "はし", kind: "delivery", ok: true }));
  }
  assert.equal(game.markOf("はし"), 1);
  assert.equal(game.markOf("legacy:はし"), 2);
});

test("older unambiguous current marks and unattributed aggregates are preserved", () => {
  const game = boot({ classroom: true });
  const key = game.env.CARD_DELIVERY.OFFICIAL_KEY;
  game.storage.setItem(key, JSON.stringify({ v: 1, marks: { さけ: 2, あめ: 2, はし: 3, は: 2 }, events: {
    "delivery:rain-port:mj0ft0a0:さけ:1": true,
    "delivery:rain-port:mj0ft0a0:さけ:2": true,
    "delivery:rain-port:mj0ft0a0:あめ:1": true,
    "delivery:hyakki-kyoto:mj0ft0a0:あめ:2": true
  } }));
  assert.equal(game.markOf("さけ"), 2);
  assert.equal(game.markOf("あめ"), 1);
  assert.equal(game.markOf("legacy:あめ"), 1);
  assert.equal(game.markOf("はし"), 3);
  assert.equal(game.markOf("は"), 2);
});

test("the full eight-stage dispatch draws every catalog word with its own persisted marks", () => {
  const game = boot({ classroom: true, location: { hostname: "yorkwahaha.github.io", search: "" } });
  const seen = new Map();
  let verified = 0;
  for (const stage of Object.values(game.env.CONTENT.STAGES)) {
    game.useRandom(0);
    game.start(stage.id);
    const pool = game.pool();
    assert.equal(pool.length, stage.id === "yomi" ? 140 : 20);
    for (const word of pool) {
      const key = game.env.CARD_COLLECTION.wordKey(word.jp);
      if (seen.has(key)) assert.equal(seen.get(key), word.id, "only the same canonical word may share progress");
      seen.set(key, word.id);
    }
    for (let step = 0; step <= 4; step++) {
      const saved = Object.fromEntries(pool.map((word, i) => [word.jp, (i + step) % 5]));
      game.writeMarks(saved);
      const table = chooseAt(game, pool, [], 0).weights;
      let cumulative = 0;
      for (const entry of table.entries) {
        game.useRandom((cumulative + entry.weight / 2) / table.sum);
        cumulative += entry.weight;
        game.clearOrders();
        game.makeOrder();
        const order = game.orders()[0];
        assert.equal(order?.word.jp, entry.jp, stage.id);
        assert.equal(order.marksAtDispatch, saved[entry.jp]);
        assert.equal(order.mode, saved[entry.jp] >= 2 ? "listening" : "text");
        const label = game.env.DELIVERY_LISTENING.pickupProgress(order.marksAtDispatch);
        assert.equal(label.marks, saved[entry.jp]);
        assert.equal(label.attempt, label.marks === 4 ? null : label.marks + 1);
        verified++;
      }
    }
  }
  assert.equal(seen.size, 140);
  assert.equal(verified, 1400);
});

test("rain-port starts with text for a fresh or mastery-only save and listening only from two saved marks", () => {
  const storage = createStorage();
  const game = boot({ storage, classroom: true });
  game.useRandom(0);
  game.start("rain-port");
  const first = game.orders()[0];
  assert.ok(first?.word);
  assert.equal(game.pool().length, 20);
  assert.equal(first.marksAtDispatch, 0);
  assert.equal(first.mode, "text");
  storage.setItem(game.env.CARD_DELIVERY.LEARNING_KEY, JSON.stringify({ v: 1, m: {
    [first.word.jp]: { ok: 100, box: 5 }
  } }));
  game.start("rain-port");
  assert.equal(game.orders()[0].mode, "text");
  for (const marks of [0, 1, 2, 3, 4]) {
    game.writeMarks({ [first.word.jp]: marks });
    game.start("rain-port");
    const order = game.orders()[0];
    assert.equal(order.word.jp, first.word.jp);
    assert.equal(order.marksAtDispatch, marks);
    assert.equal(order.mode, marks < 2 ? "text" : "listening");
    game.writeMarks({ [first.word.jp]: marks < 2 ? 4 : 0 });
    const job = game.prepareOrder();
    assert.equal(job.marksAtDispatch, marks);
    assert.equal(Boolean(job.parcel), marks >= 2);
    if (job.parcel) assert.equal(job.parcel.review, marks === 4);
  }
});

test("a new word earns four marks across runs and shares its rain-port progress in yomi", () => {
  const storage = createStorage();
  let jp;
  for (let marks = 0; marks <= 4; marks++) {
    const game = boot({ storage, classroom: true });
    game.useRandom(0);
    game.start(marks % 2 ? "yomi" : "rain-port");
    jp ||= game.pool()[0].jp;
    const word = game.pool().find(row => row.jp === jp);
    assert.ok(word);
    game.usePool([word]);
    game.clearOrders();
    game.makeOrder();
    const order = game.orders()[0];
    assert.equal(order.marksAtDispatch, marks);
    assert.equal(order.mode, marks < 2 ? "text" : "listening");
    deliver(game);
    assert.equal(game.markOf(jp), Math.min(marks + 1, 4));
  }
});

test("makeOrder asks CARD_DELIVERY.choose for the delivery word", () => {
  const src = read("js/game.js");
  const body = src.slice(src.indexOf("function makeOrder"), src.indexOf("function togglePause"));
  const chooseAt = body.indexOf("CARD_DELIVERY.choose");
  const legacyAt = body.indexOf("study?.pick");
  assert.match(body, /CARD_DELIVERY\.choose\(/);
  assert.match(body, /if \(!picked \|\| !picked\.word\) return/);
  assert.ok(chooseAt >= 0 && legacyAt > chooseAt);
});

test("sandbox boots the real makeOrder path without loading audio files", () => {
  const game = boot();
  assert.ok(!game.loaded.includes("js/audio.js"));
  game.useRandom(0);
  game.start("night-town");
  assert.ok(game.houses().length > 0);
  assert.ok(game.orders().length >= 1);
  assert.equal(typeof game.orders()[0].word, "object");
  assert.equal(game.audioCalls.filter(name => name === "speak").length, 0);
});

test("delivery ignores study.pick and missBoost", () => {
  const game = boot();
  game.useRandom(0);
  game.start("night-town");
  game.clearOrders();
  const pool = game.pool();
  const boosted = pool[pool.length - 1];
  game.env.STORE.rec(boosted.jp, false);
  assert.ok(game.env.STORE.get(boosted.jp).missBoost > 1);
  assert.equal(game.bindStudy(() => boosted), true);
  game.makeOrder();
  assert.equal(game.studyPickCalls(), 0);
  assert.equal(game.orders()[0].word, pool[0]);
  game.clearOrders();
  game.bindStudy(() => null);
  game.makeOrder();
  assert.equal(game.orders().length, 1);
  assert.equal(game.studyPickCalls(), 0);
  assert.equal(game.orders()[0].word, pool[0]);
});

test("an excluded or empty pool does not invent an order", () => {
  const game = boot();
  game.useRandom(0);
  game.start("night-town");
  game.usePool(words(1));
  game.clearOrders();
  game.makeOrder();
  assert.equal(game.orders().length, 1);
  game.setDelivered(1);
  assert.doesNotThrow(() => game.makeOrder());
  assert.equal(game.orders().length, 1);
  game.clearOrders();
  game.usePool(game.env.CONTENT.getStageWords("night-town"));
  game.fillMis();
  assert.doesNotThrow(() => game.makeOrder());
  assert.equal(game.orders().length, 0);
});

test("active orders stay put while the next order uses the remaining weights", () => {
  const game = boot();
  const pool = words(4);
  game.useRandom(0);
  game.start("night-town");
  game.usePool(pool);
  game.clearOrders();
  game.makeOrder();
  const open = game.orders()[0];
  game.setDelivered(1);
  game.writeMarks({ い: 4, う: 4, え: 4 });
  game.useRandom(0.99);
  game.makeOrder();
  assert.equal(game.orders()[0], open);
  assert.equal(open.word, pool[0]);
  assert.equal(open.life, 110);
  const oracle = chooseAt(game, pool, [pool[0].jp], 0.99);
  assert.equal(game.orders()[1].word, oracle.word);
  assert.notEqual(game.orders()[1].word, open.word);
  assert.ok(Math.abs(oracle.weights.sum - 100) < 1e-6);
});

test("a successful delivery refreshes only the next new order", () => {
  const game = boot();
  const pool = words(4);
  game.start("night-town");
  game.usePool(pool);
  game.clearOrders();
  game.writeMarks({ あ: 3 });
  const before = chooseAt(game, pool, [], 0.3);
  game.useRandom(0);
  game.makeOrder();
  assert.equal(game.orders()[0].word.jp, "あ");
  deliver(game);
  assert.equal(game.markOf("あ"), 4);
  assert.equal(game.orders().length, 0);
  game.useRandom(0.3);
  game.makeOrder();
  const after = chooseAt(game, pool, [], 0.3);
  assert.equal(game.orders()[0].word, after.word);
  assert.notEqual(after.word.jp, before.word.jp);
});

test("independent success stamps once and does not copy learning box into the card", () => {
  const game = boot();
  game.useRandom(0);
  game.start("night-town");
  game.clearOrders();
  game.makeOrder();
  const jp = game.orders()[0].word.jp;
  const learning = game.env.STORE.get(jp);
  learning.ok = 9;
  learning.box = 2;
  const job = deliver(game);
  assert.equal(game.markOf(jp), 1);
  assert.equal(learning.ok, 10);
  assert.equal(learning.box, 3);
  assert.equal(game.cardDoc().marks[jp], 1);
  assert.equal(Object.keys(game.cardDoc().events).length, 1);
  assert.equal(game.cardDoc().events[job.cardEventId], true);
  assert.equal(game.learningDoc("yokai-delivery-v1").marks, undefined);
});

test("failed delivery does not earn a mark; a later successful order earns one", () => {
  const game = boot();
  game.useRandom(0);
  game.start("night-town");
  game.clearOrders();
  const job = game.prepareOrder();
  const wrong = job.ans.findIndex(word => word !== job.word);
  game.resolve(wrong);
  assert.equal(game.markOf(job.word.jp), 0);
  assert.equal(game.cardDoc(), null);
  assert.equal(game.env.STORE.get(job.word.jp).missBoost, 2.5);
  assert.equal(game.env.STORE.get(job.word.jp).ng, 1);
  // Under the immediate-failure contract, the failed job has closed.
  game.resolve(job.ans.indexOf(job.word));
  assert.equal(game.markOf(job.word.jp), 0);
  game.clearOrders();
  const later = game.prepareOrder();
  game.resolve(later.ans.indexOf(later.word));
  assert.equal(game.markOf(later.word.jp), 1);
  assert.equal(Object.keys(game.cardDoc().events).length, 1);
  assert.equal(game.env.STORE.get(job.word.jp).ng >= 1,true);
});

test("listening failure teaches the correct word and closes the unstamped parcel", () => {
  const game = boot();
  game.useRandom(0);
  game.start("night-town");
  game.clearOrders();
  game.writeMarks({ "ねこ": 2 });
  const job = game.prepareOrder();
  game.completeListeningMedia();
  assert.equal(job.parcel.mode, "listening");
  const voices = game.audioCalls.filter(name => name === "speak").length;
  const wrong = job.ans.findIndex(word => word !== job.word);
  game.resolve(wrong);
  const result = game.feedback();
  assert.equal(result?.feedback.word, job.word);
  assert.equal(result.feedback.image.jp, job.word.jp);
  assert.ok(result.lines[0].includes(job.word.kana));
  assert.ok(result.lines[1].includes(job.word.zh));
  assert.equal(game.audioCalls.filter(name => name === "speak").length, voices + 1);
  assert.equal(game.job(), null);
  game.resolve(job.ans.indexOf(job.word));
  assert.equal(game.markOf(job.word.jp), 2);
});

test("boss answers do not stamp a delivery mark", () => {
  const game = boot();
  game.useRandom(0);
  game.start("night-town");
  game.clearOrders();
  const job = game.prepareOrder();
  const before = game.env.STORE.get(job.word.jp).box;
  assert.equal(game.markOf(job.word.jp), 0);
  assert.equal(game.state(), "play");
  assert.equal(game.env.STORE.get(job.word.jp).box, before,
    'pickup alone cannot advance the learning box');
  game.resolve(job.ans.indexOf(job.word));
  assert.equal(game.markOf(job.word.jp), 1);
  assert.equal(game.env.STORE.get(job.word.jp).box, before + 1,
    'independent delivery recall can advance the learning box');
  game.resetChooseCount();
  const bossWord = game.pool()[1];
  const bossMarksBefore = game.markOf(bossWord.jp);
  const boss = game.prepareBoss(bossWord);
  game.answerBoss(boss.ans.indexOf(boss.word));
  assert.equal(game.markOf(boss.word.jp), bossMarksBefore,
    'Boss quiz must not add delivery marks even if its word was delivered earlier');
  assert.equal(game.chooseCalls(), 0);
  assert.ok(game.env.STORE.get(boss.word.jp).ok >= 1);
});

test("the same delivery event does not stamp twice", () => {
  const game = boot();
  game.useRandom(0);
  game.start("night-town");
  game.clearOrders();
  const job = game.prepareOrder();
  const index = job.ans.indexOf(job.word);
  game.resolve(index);
  game.installJob(job);
  game.resolve(index);
  assert.equal(game.markOf(job.word.jp), 1);
  assert.deepEqual(Object.keys(game.cardDoc().events), [job.cardEventId]);
});

test("four marks cap the card and the crossing toast does not pause play", () => {
  const game = boot();
  game.useRandom(0);
  game.start("night-town");
  game.clearOrders();
  game.writeMarks({ ねこ: 3 });
  deliver(game);
  assert.equal(game.markOf("ねこ"), 4);
  assert.equal(game.state(), "play");
  assert.ok(game.floats().some(text => String(text).includes("言靈齊印 4/4")));
  game.clearFloats();
  game.useRandom(0);
  deliver(game);
  assert.equal(game.markOf("ねこ"), 4);
  assert.equal(game.floats().some(text => String(text).includes("言靈齊印 4/4")), false);
});

test("the same nfc word keeps one card across stages", () => {
  const game = boot();
  game.useRandom(0);
  game.start("night-town");
  const first = deliver(game);
  assert.equal(first.word.jp, "ねこ");
  assert.equal(game.markOf("ねこ"), 1);
  game.start("yomi");
  const second = deliver(game);
  assert.equal(second.word.jp, "ねこ");
  assert.notEqual(second.cardEventId, first.cardEventId);
  assert.equal(game.markOf("ねこ"), 2);
  assert.equal(game.cardDoc().marks["ねこ"], 2);
});

test("a decomposed kana key is stored once as nfc", () => {
  const game = boot();
  const decomposed = "か\u3099";
  game.useRandom(0);
  game.start("night-town");
  game.usePool([{ jp: decomposed, zh: "が" }, { jp: "あ", zh: "あ" }, { jp: "い", zh: "い" }]);
  game.clearOrders();
  const job = deliver(game);
  assert.equal(job.word.jp, decomposed);
  assert.equal(game.markOf(decomposed), 1);
  assert.equal(game.markOf("が"), 1);
  assert.equal(game.cardDoc().marks["が"], 1);
  assert.equal(game.cardDoc().marks[decomposed], undefined);
});

test("corrupt card json and a failed save still leave the run playable", () => {
  const storage = createStorage();
  storage.setItem("yokai-delivery-cards-v1", "{");
  storage.setItem("yokai-delivery-v1", JSON.stringify({
    m: { "ねこ": { ok: 9, ng: 0, box: 4, missBoost: 1 } },
    best: 1,
    progress: { unlocked: { "night-town": true }, completed: {}, stages: {} }
  }));
  const game = boot({ storage });
  game.useRandom(0);
  assert.doesNotThrow(() => game.start("night-town"));
  game.clearOrders();
  const job = game.prepareOrder();
  game.armQuota();
  assert.doesNotThrow(() => game.resolve(job.ans.indexOf(job.word)));
  assert.equal(game.delivered(), 1);
  assert.equal(game.state(), "play");
  assert.equal(game.job(), null);
  assert.equal(game.env.STORE.canSave(), false);
  const learning = JSON.parse(storage.raw.get("yokai-delivery-v1"));
  assert.equal(learning.marks, undefined);
  assert.equal(learning.m["ねこ"].box, 4);
});

test("loopback dev cards stay off the official card key and the learning save", () => {
  const storage = createStorage();
  const official = boot({ storage, location: { hostname: "127.0.0.1", search: "?tilt=1" } });
  official.useRandom(0);
  official.start("night-town");
  official.clearOrders();
  deliver(official);
  assert.equal(official.markOf("ねこ"), 1);
  assert.equal(JSON.parse(storage.raw.get("yokai-delivery-cards-v1")).marks["ねこ"], 1);
  assert.equal(storage.raw.has("yokai-delivery-dev-cards-v1"), false);

  const dev = boot({ storage, location: { hostname: "127.0.0.1", search: "?dev=1&tilt=1" } });
  dev.useRandom(0);
  dev.start("night-town");
  dev.clearOrders();
  assert.equal(dev.markOf("ねこ"), 0);
  deliver(dev);
  assert.equal(dev.markOf("ねこ"), 1);
  assert.equal(JSON.parse(storage.raw.get("yokai-delivery-cards-v1")).marks["ねこ"], 1);
  assert.equal(JSON.parse(storage.raw.get("yokai-delivery-dev-cards-v1")).marks["ねこ"], 1);
  assert.equal(storage.raw.has("yokai-delivery-dev-v1"), true);
  const officialLearning = JSON.parse(storage.raw.get("yokai-delivery-v1"));
  assert.equal(officialLearning.m["ねこ"].ok, 1);
  assert.equal(officialLearning.marks, undefined);

  const publicDev = boot({ storage, location: { hostname: "play.example", search: "?dev=1&tilt=1" } });
  publicDev.useRandom(0);
  publicDev.start("night-town");
  publicDev.clearOrders();
  assert.equal(publicDev.markOf("ねこ"), 1);
  assert.equal(publicDev.env.CARD_DELIVERY.cardKey(publicDev.location), "yokai-delivery-cards-v1");
});
