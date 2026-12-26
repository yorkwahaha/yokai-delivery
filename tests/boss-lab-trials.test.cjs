"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.join(__dirname, "..");
require("../js/boss-ai.js");
globalThis.BOSS_AI ||= require("../js/boss-ai.js");
const T = require("../js/dev-boss-trials.js");

const FOOT = 44 / .6, DT = 1 / 60, BASE = 230, MUD = BASE * .78;
const road = (houses = []) => (x, y, r = 18) => x - r < 900 || x + r > 1800 ||
  houses.some(s => x + r > s.x0 && x - r < s.x1 && y + r > s.y0 && y - r < s.y1);
const boss = (x, y, extra) => ({type: "boss", stageId: "sakura-pass", officialWaveBoss: true, final: true,
  bossIndex: 3, hp: 1000, max: 1000, x, y, attackCd: 0, ...extra});

const options = (blocked, extra) => ({stageId: "sakura-pass", escapeBlocked: blocked, blocked: (x, y, r = 32) => blocked(x, y, r),
  playerWalkSpeed: BASE, playerBaseSpeed: BASE, bossVisualFootOffsetY: FOOT, speed: 165, bounds: {minX: 900, maxX: 1800}, ...extra});
const feet = e => ({x: e.x, y: e.y + FOOT});
const turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

// The shipped AI drives the boss; the scripted player only walks: keep a ring around him, then go to the side he strains at.
function fight({hp = 1000, R = 95, speed = BASE, seconds = 60, blocked = road(), walk = "circle", turn = 1, x = 1350, first = 0, hold = true} = {}) {
  const e = boss(x, 760, {hp, speed: 165, _sakuraAttackStep: first}), p = {x, y: 1000};
  const log = {jump: 0};
  for (let t = 0; t < seconds; t += DT) {
    const f = feet(e), dx = p.x - f.x, dy = p.y - f.y, d = Math.hypot(dx, dy) || 1, h = e.hazard;
    const orbit = (side, r) => ({x: -dy / d * side + dx / d * (r - d) / 40, y: dx / d * side + dy / d * (r - d) / 40});
    let v = {x: 0, y: 0};
    if (walk === "pace") v = {x: Math.floor(t / .9) % 2 ? -1 : 1, y: 0};
    else if (walk === "away") v = {x: 0, y: 1};
    else if (walk === "circle" && !h?.trial) v = orbit(turn, R);
    else if (walk === "circle" && hold && h.phase === "strain" && h.t > .3) {
      const off = turnTo(Math.atan2(dy, dx), h.pull);
      if (Math.abs(off) > .2) v = orbit(Math.sign(off), 110);
    }
    const n = Math.hypot(v.x, v.y) || 1, nx = p.x + v.x / n * speed * DT, ny = p.y + v.y / n * speed * DT;
    if (!blocked(nx, p.y)) p.x = nx;
    if (!blocked(p.x, ny)) p.y = ny;
    const o = options(blocked, {playerWalkSpeed: speed}), old = {x: e.x, y: e.y}, bound = !!h?.trial;
    T.step(e, p, DT, o, {id: "enso"}, () => BOSS_AI.step(e, p, DT, o));
    if (bound || e.hazard?.trial) {
      log.jump = Math.max(log.jump, Math.hypot(e.x - old.x, e.y - old.y));
    }
    if (!e.hazard) BOSS_AI.footwork(e, p, DT, {blocked: (a, b) => blocked(a, b, 24), speed: 165});
  }
  return {...log, ...e.trialStats};
}

test("圓相：正式 AI 照打，只靠最低步速躲招並繞行就能封印並壓住掙脫", () => {
  for (const speed of [MUD, BASE, 370]) for (const turn of [1, -1]) for (const first of [0, 1, 2]) {
    const log = fight({speed, turn, first, R: 100});
    assert.ok(log.breaks >= 1 && log.holds >= 1, JSON.stringify({speed, turn, first, log}));
  }
});

test("圓相：站著不動、左右踱步、一路逃跑都不會得到封印", () => {
  for (const walk of ["idle", "pace", "away"]) for (const hp of [1000, 400])
    assert.equal(fight({walk, hp}).breaks, 0, walk);
});

test("圓相：封印與掙扎全程沒有瞬移，貼牆與房屋旁也一樣", () => {
  for (const [x, houses] of [[1350, []], [1000, []], [1700, []], [1350, [{x0: 1420, x1: 1580, y0: 820, y1: 940}]]])
    for (const hp of [1000, 400]) for (const turn of [1, -1])
      assert.ok(fight({x, hp, turn, blocked: road(houses)}).jump < 6);
});

// Lend the wind directly, then walk an exact path.
function bound({at = {x: 1350, y: 1000}, blocked = road(), cast} = {}) {
  const e = boss(at.x, at.y - FOOT, {attackCd: 9}), p = {x: at.x, y: at.y + 100}, o = options(blocked), events = [];
  const tick = (base = () => ({})) => { const r = T.step(e, p, DT, o, {id: "enso"}, base); events.push(...r.events || []); return r; };
  e.hazard = {kind: "sakuraRush", phase: "telegraph", ensoStart: 100,
    ensoLast: {x: p.x, y: p.y}, ensoWalk: 0};
  p.x += T.ENSO.evade + 5;
  tick(() => { delete e.hazard; return {}; });
  assert.ok(e.enso, "躲過一招就借到風");
  const ring = centre => { for (let a = Math.PI / 2; a < Math.PI * 2.6 && !e.hazard?.trial; a += .04) {
    if (cast && a > 3) e.hazard = cast;
    p.x = centre.x + 100 * Math.cos(a); p.y = centre.y + 100 * Math.sin(a); tick();
  } };
  return {e, p, o, tick, ring, events};
}

test("圓相：圈空不算，圈住本人才成立；原地封住並打斷他正要出的招", () => {
  const empty = bound();
  empty.p.x = 1600; empty.e.enso.trail = [{x: 1600, y: 1100, s: 0}];
  empty.ring({x: 1600, y: 1000});
  assert.equal(empty.e.hazard, undefined);
  const real = bound({cast: {kind: "sakuraFan", phase: "telegraph"}}), was = {x: real.e.x, y: real.e.y};
  real.ring({x: 1350, y: 1000});
  assert.equal(real.e.hazard.trial, "enso");
  assert.deepEqual({x: real.e.x, y: real.e.y}, was);
  assert.equal(T.vulnerability(real.e), 1);
});

test("圓相：走到掙脫側才拉得回來；不壓就提早掙脫，收益也較少", () => {
  const play = hold => {
    const s = bound(); s.ring({x: 1350, y: 1000});
    let gain = 0;
    for (let i = 0; i < 900 && s.e.hazard; i++) {
      const h = s.e.hazard;
      if (hold && h.phase === "strain") Object.assign(s.p, h.post);
      s.tick(); gain += (T.vulnerability(s.e) - 1) * DT;
    }
    assert.equal(s.e.hazard, undefined, "一定會結束");
    assert.equal(s.e.trialPose, undefined);
    return {gain, holds: s.e.trialStats.holds};
  };
  const good = play(true), idle = play(false);
  assert.deepEqual([good.holds, idle.holds], [2, 0]);
  assert.ok(good.gain > idle.gain * 1.8 && idle.gain > .4, JSON.stringify({good, idle}));
});

test("圓相：掙脫側被牆擋住時改拉可走到的一側", () => {
  for (const x of [990, 1710]) {
    const s = bound({at: {x, y: 1000}, blocked: road()}); s.e.enso.trail = [{x: s.p.x, y: s.p.y, s: 0}];
    s.ring({x, y: 1000});
    for (let i = 0; i < 180 && s.e.hazard.phase !== "strain"; i++) s.tick();
    assert.equal(s.e.hazard.phase, "strain");
    const {post} = s.e.hazard;
    assert.equal(road()(post.x, post.y), false);
  }
});

test("圓相：玩家背後是牆時，掙脫提示也必須在能站的位置", () => {
  const wall = (x, y, r) => y + r > 1110;
  const e = boss(1350, 1000 - FOOT), p = {x:1350, y:1080};
  e.hazard = {trial:"enso", phase:"fall", turn:0, t:T.ENSO.fall - .01, duration:T.ENSO.fall,
    x:1350, y:1000, home:{x:e.x, y:e.y}, from:0};
  T.step(e, p, DT, options(wall), {id:"enso"}, () => assert.fail("封印中不可出招"));
  assert.equal(e.hazard.phase, "strain");
  const {post} = e.hazard;
  assert.equal(wall(post.x, post.y, 18), false);
});

test("圓相：只有走位躲過威脅才借到風；中招散風；遠離 Boss 沒風", () => {
  const s = bound();
  s.tick(() => ({hit: {damage: 1}})); assert.equal(s.e.enso, undefined);
  assert.equal(s.e.trialStats.hits, 1);
  const dodge = (motion, start = 100) => {
    s.e.hazard = {phase: "telegraph", ensoStart: start, ensoLast: {x: s.p.x, y: s.p.y}, ensoWalk: 0};
    s.p.x += motion;
    s.tick(() => { delete s.e.hazard; return {}; });
  };
  dodge(0); assert.equal(s.e.enso, undefined, "原地等招結束不借風");
  dodge(10); assert.equal(s.e.enso, undefined, "走太少不借風");
  dodge(40, 500); assert.equal(s.e.enso, undefined, "遠處安全走位不借風");
  s.o.playerDashing = true;
  dodge(40); assert.equal(s.e.enso, undefined, "衝刺位移不算閃避");
  s.o.playerDashing = false;
  dodge(40); assert.ok(s.e.enso, "有效閃避仍能借風，不需要等固定施放週期");
  s.e.enso.left = .01; s.tick(); assert.equal(s.e.enso, undefined, "風會散去");
});

test("圓相：收招當幀中招、被擊退或暫停中的移動不算閃避", () => {
  for (const reason of ["hit", "playerForcedMove", "paused", "walk"]) {
    const e = boss(1350, 900), p = {x:1350, y:1000}, o = options(road());
    const tick = base => T.step(e, p, DT, o, {id:"enso"}, base);
    tick(() => { e.hazard = {phase:"active"}; return {started:true}; });
    o.playerForcedMove = reason === "playerForcedMove";
    o.paused = reason === "paused";
    for (let i = 0; i < 10; i++) { p.x += 3; tick(() => ({})); }
    o.paused = o.playerForcedMove = false;
    const result = tick(() => {
      e.hazard.phase = "recovery";
      return {hit:reason === "hit" ? {damage:10} : null};
    });
    tick(() => ({}));
    assert.equal(e.trialStats.casts, reason === "walk" ? 1 : 0, reason);
    assert.equal(e.trialStats.hits, 0, "沒借風就不能記為散風");
    if (reason !== "walk") assert.deepEqual(result.events, []);
  }
});

test("圓相：收招後天狗碰撞扣油會散風，無敵擋下則保留", () => {
  const {loadGame} = require("./helpers/game-runtime.cjs");
  const gameSource = ["dev-boss-trials", "game"].map(id => fs.readFileSync(path.join(root, `js/${id}.js`), "utf8")).join("\n");
  const g = loadGame({gameSource, location:{hostname:"127.0.0.1", search:"?dev=1&bossLab=configure"}});
  g.startRun("sakura-pass");
  const {x, y} = g.snapshot();
  g.combatScene("katana", [boss(x + 25, y, {speed:0, attackCd:.5, shield:false,
    enso:{left:7}, trialStats:{casts:1, breaks:0, hits:0, holds:0}})], [], 0);
  for (const inv of [1, 0]) {
    g.setInvulnerability(inv);
    const before = g.snapshot().oil;
    g.update(.01);
    const {oil, enemies} = g.snapshot();
    assert.equal(before - oil > 9, !inv);
    assert.equal(!!enemies[0].enso, !!inv);
    assert.equal(enemies[0].trialStats.hits, inv ? 0 : 1);
  }
});

test("非尾王、結界與死亡一律交回正式 AI，不留機制狀態", () => {
  for (const extra of [{bossIndex: 2}, {shield: true}, {clone: true}]) {
    let called = 0;
    T.step(boss(1350, 850, extra), {x: 1350, y: 1000}, DT, options(road()), {id: "enso"}, () => { called++; return {}; });
    assert.equal(called, 1);
  }
  const s = bound(); s.ring({x: 1350, y: 1000});
  s.o.paused = true; const t = s.e.hazard.t; s.tick(); assert.equal(s.e.hazard.t, t);
  s.e.hp = 0; s.tick();
  assert.deepEqual([s.e.hazard, s.e.enso, s.e.trialPose], [undefined, undefined, undefined]);
});

test("第三關 Boss 音效：只有 Lab 會降音量、淡出預警、限制花根重播", async () => {
  const played = [], stopped = [], gains = [];
  let now = 10;
  const node = () => ({connect() {}, disconnect() {}});
  class AudioContext {
    constructor() { this.state = "running"; this.destination = {}; }
    get currentTime() { return now; }
    createGain() { return {...node(), context: this, gain: {value: 1, setTargetAtTime() {}}}; }
    createBiquadFilter() { return {...node(), frequency: {value: 0}}; }
    createBufferSource() { return {...node(), playbackRate: {value: 1}, connect(target) { this.target = target; },
      start() { played.push(this.buffer); gains.push(this.target.gain?.value); }, stop() { stopped.push(this.buffer); }}; }
    decodeAudioData(b) { return Promise.resolve(b); }
    resume() { return Promise.resolve(); }
  }
  const window = {AudioContext};
  const env = {window, AudioContext, console, setTimeout: () => 0, clearTimeout() {}, Audio: class { addEventListener() {} pause() {} play() { return Promise.resolve(); } },
    fetch: async url => ({ok: true, arrayBuffer: async () => path.basename(url)})};
  vm.runInNewContext(fs.readFileSync(path.join(root, "js/audio.js"), "utf8"), env);
  const flush = () => new Promise(r => setImmediate(r));
  window.AUDIO.sakuraRushWarn(); await flush();
  window.AUDIO.sakuraRushCast(); await flush();
  assert.equal(gains[0], .62);
  assert.deepEqual(stopped, []);
  for (let i = 0; i < 5; i++) { window.AUDIO.sakuraBloomImpact(); await flush(); now += .24; }
  assert.equal(played.length, 7);
  stopped.length = 0;
  window.DEV_BOSS_LAB = {};
  window.AUDIO.sakuraRushWarn(); await flush();
  assert.equal(gains.at(-1), .52);
  now += .9; window.AUDIO.sakuraRushCast(); await flush();
  assert.deepEqual(stopped, ["sakura-tengu__rush-warn.mp3"]);
  played.length = 0;
  for (let i = 0; i < 5; i++) { window.AUDIO.sakuraBloomImpact(); await flush(); now += .24; }
  assert.equal(played.length, 3);
});

test("候選只在 Boss Lab 載入；正式入口不下載也不接線", () => {
  assert.deepEqual(Object.keys(T.TRIALS), ["enso"]);
  const gate = require("../js/dev-mode.js");
  const lab = fs.readFileSync(path.join(root, "js/dev-boss-lab.js"), "utf8");
  for (const [url, enabled, key] of [
    ["https://example.com/?dev=1&bossLab=configure", false, "yokai-delivery-v1"],
    ["http://127.0.0.1:8858/", false, "yokai-delivery-v1"],
    ["http://127.0.0.1:8858/?dev=1", false, "yokai-delivery-dev-v1"],
    ["http://127.0.0.1:8858/?dev=1&bossLab=configure", true, "yokai-delivery-dev-v1"],
    ["http://127.0.0.1:8858/?dev=1&bossLab=configure&hd2d=v08", true, "yokai-hd2d-v08-sakura-pass-v1"]
  ]) {
    const location = new URL(url), window = {DEV_MODE:gate};
    vm.runInNewContext(lab, {window, location});
    assert.equal(!!window.DEV_BOSS_LAB, enabled, url);
    assert.equal(gate.sessionKey(location), key, url);
  }
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.match(html, /if \(window\.DEV_BOSS_LAB\) \{\s*document\.write\('<script src="js\/dev-boss-trials\.js">/);
  assert.equal(html.match(/dev-boss-trials/g).length, 1);
  const game = fs.readFileSync(path.join(root, "js/game.js"), "utf8");
  assert.match(game, /const bossTrials = unifiedLabEnabled \? window\.DEV_BOSS_TRIALS : null;/);
  assert.equal(game.match(/DEV_BOSS_TRIALS/g).length, 1);
  assert.match(game, /trials:bossMechanicsGate \? null : bossTrials\?\.TRIALS \|\| null/);
});
