"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
require("../js/boss-ai.js");
globalThis.BOSS_AI ||= require("../js/boss-ai.js");
const T = require("../js/dev-boss-trials.js");

const FOOT = 44 / .6, DT = 1 / 60, BASE = 230, MUD = BASE * .78;
const road = (houses = []) => (x, y, r = 18) => x - r < 900 || x + r > 1800 ||
  houses.some(s => x + r > s.x0 && x - r < s.x1 && y + r > s.y0 && y - r < s.y1);
const boss = (x, y, extra) => ({type: "boss", stageId: "sakura-pass", officialWaveBoss: true, final: true,
  bossIndex: 3, hp: 1000, max: 1000, x, y, attackCd: 0, ...extra});

// Real step, scripted feet. The walker never dashes and never leaves walkable ground.
function run({id, e, p, walker, speed = BASE, blocked = road(), seconds = 14, dt = DT, base = () => ({}), only = true}) {
  const log = {hits: 0, breaks: 0, damage: 0, phases: new Set(), reach: null, spot: null};
  for (let t = 0; t < seconds; t += dt) {
    const v = walker(e.hazard, p, t) || {x: 0, y: 0}, n = Math.hypot(v.x, v.y) || 1;
    const nx = p.x + v.x / n * speed * dt * (v.x || v.y ? 1 : 0), ny = p.y + v.y / n * speed * dt * (v.x || v.y ? 1 : 0);
    if (!blocked(nx, p.y)) p.x = nx;
    if (!blocked(p.x, ny)) p.y = ny;
    const r = T.step(e, p, dt, {stageId: "sakura-pass", escapeBlocked: blocked, playerWalkSpeed: speed,
      bossVisualFootOffsetY: FOOT}, {id, only}, base);
    if (e.hazard) log.phases.add(e.hazard.phase);
    if (r.hit) { log.hits++; log.damage += r.hit.damage; }
    if (e.hazard?.broken && log.breaks < e.trialStats.breaks) {
      log.breaks = e.trialStats.breaks; log.reach = Math.hypot(e.x - p.x, e.y - p.y);
      log.spot = {x: e.x, y: e.y};
      log.vulnerable = T.vulnerability(e);
    }
    if (r.finished) break;
  }
  return log;
}
const circle = (radius, turn = 1) => {
  let a = 0;
  return (h, p) => {
    if (!h || h.phase === "bind" || h.phase === "recovery") return null;
    const v = {x: Math.cos(a), y: Math.sin(a)};
    a += turn * DT * BASE / radius;
    return v;
  };
};

test("圓相：最低步速、不衝刺、不同起始距離與方向都能以走圓破解且零受傷", () => {
  for (const speed of [MUD, BASE, 370]) for (const hp of [1000, 400]) for (const gap of [40, 96, 240, 400]) for (const turn of [1, -1]) {
    let a = 0;
    const walker = h => {
      if (!h || h.phase === "bind" || h.phase === "recovery") return null;
      const v = {x: Math.cos(a), y: Math.sin(a)};
      a += turn * DT * speed / 85;
      return v;
    };
    const log = run({id: "enso", e: boss(1350, 1000 - gap, {hp}), p: {x: 1350, y: 1000}, walker, speed});
    assert.equal(log.breaks, 1, JSON.stringify({speed, hp, gap, turn}));
    assert.equal(log.hits, 0);
    assert.equal(log.vulnerable, 1.3);
    assert.ok(log.reach >= 40 && log.reach <= 180, "反擊位可立即近戰：" + log.reach);
  }
});

test("圓相：八方向按鍵走方形、低幀率也成立", () => {
  const legs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  for (const dt of [1 / 60, 1 / 20]) {
    const walker = (h, p, t) => {
      if (!h || h.phase === "bind" || h.phase === "recovery") return null;
      const [x, y] = legs[Math.floor(t / .6) % 4];
      return {x, y};
    };
    const log = run({id: "enso", e: boss(1350, 880), p: {x: 1350, y: 1000}, walker, dt});
    assert.deepEqual([log.breaks, log.hits], [1, 0]);
  }
});

test("圓相：貼牆與房屋旁不會把 Boss 塞進建物，落點與玩家無隔牆", () => {
  const house = {x0: 1500, x1: 1660, y0: 900, y1: 1020};
  const blocked = road([house]);
  // Walk a full lap around the house: a delivery block is itself a valid circle.
  const lap = [[1690, 870], [1690, 1050], [1470, 1050], [1470, 870]];
  let leg = 0;
  const walker = (h, p) => {
    if (!h || h.phase === "bind" || h.phase === "recovery") return null;
    const [x, y] = lap[leg % 4];
    if (Math.hypot(x - p.x, y - p.y) < 5) leg++;
    return {x: x - p.x, y: y - p.y};
  };
  const log = run({id: "enso", e: boss(1350, 760), p: {x: 1470, y: 870}, walker, blocked});
  assert.deepEqual([log.breaks, log.hits], [1, 0]);
  assert.equal(blocked(log.spot.x, log.spot.y, 52), false);
  const edge = run({id: "enso", e: boss(1000, 700), p: {x: 925, y: 800}, walker: circle(75, -1), blocked: road()});
  assert.equal(edge.hits, 0);
  assert.ok(!edge.spot || !road()(edge.spot.x, edge.spot.y, 52));
});

test("圓相：天狗畫面上的腳點碰到玩家才扣油", () => {
  const e = boss(1350, 750), p = {x: 1350, y: 1000};
  const options = {stageId: "sakura-pass", escapeBlocked: road(), playerWalkSpeed: BASE, bossVisualFootOffsetY: FOOT};
  for (let i = 0; i < 900; i++) if (T.step(e, p, DT, options, {id: "enso", only: true}, () => ({})).hit) {
    assert.ok(Math.hypot(e.x - p.x, e.y + FOOT - p.y) <= T.ENSO.contact);
    return;
  }
  assert.fail("站著不動應被追上");
});

test("圓相：站著不動會被追上一次；來回踱步不算圓；直線遠離只是沒有破綻", () => {
  const start = () => ({id: "enso", e: boss(1350, 850), p: {x: 1350, y: 1000}});
  const idle = run({...start(), walker: () => null});
  assert.deepEqual([idle.breaks, idle.hits, idle.damage], [0, 1, 10]);
  const pacing = run({...start(), walker: (h, p, t) => ({x: Math.floor(t / .9) % 2 ? -1 : 1, y: 0})});
  assert.equal(pacing.breaks, 0);
  const away = run({...start(), walker: () => ({x: 0, y: 1})});
  assert.deepEqual([away.breaks, away.hits], [0, 0]);
  assert.ok(away.phases.has("recovery"));
});

test("寫風：最低步速穿過任一側都改寫扇向，站在出口零受傷並換得破綻", () => {
  for (const speed of [MUD, BASE]) for (const side of [-1, 1]) for (const gap of [90, 180, 260])
    for (const angle of [0, .3, Math.PI / 4, 1.2, Math.PI / 2, Math.PI]) {
      const p = {x: 1350, y: 1000};
      const e = boss(p.x - Math.cos(angle) * gap, p.y - Math.sin(angle) * gap - FOOT);
      const seen = {};
      const walker = h => {
        if (h?.phase !== "telegraph") { if (h?.phase === "lock") seen.h = h; return null; }
        const g = h.gates[side < 0 ? 0 : 1];
        const eighth = Math.atan2(g.n.y, g.n.x) / (Math.PI / 4);
        assert.ok(Math.abs(eighth - Math.round(eighth)) < 1e-9, "門向須對齊八方向按鍵");
        return g.n;
      };
      const log = run({id: "windWrite", e, p, walker, speed});
      assert.deepEqual([log.breaks, log.hits], [1, 0], JSON.stringify({speed, side, gap, angle}));
      const {n} = seen.h.choice;
      assert.ok(Math.cos(seen.h.angle) * n.x + Math.sin(seen.h.angle) * n.y < -.99, "扇向與選擇側相反");
      assert.ok(log.reach <= 230, "出口可到達反擊位：" + log.reach);
    }
});

test("寫風：不選口仍可步行避開，但沒有破綻；穿到一半折返不算承諾", () => {
  const dodge = run({id: "windWrite", e: boss(1350, 800 - FOOT), p: {x: 1350, y: 1000}, speed: MUD,
    walker: (h, p) => h?.phase === "lock" ? {x: h.escapePoint.x - p.x, y: h.escapePoint.y - p.y} : null});
  assert.deepEqual([dodge.breaks, dodge.hits], [0, 0]);
  const half = run({id: "windWrite", e: boss(1350, 800 - FOOT), p: {x: 1350, y: 1000},
    walker: (h, p) => h?.phase === "telegraph" ? {x: h.t < .55 ? 1 : 1350 - p.x, y: 0} : null});
  assert.equal(half.breaks, 0);
});

test("寫風：任一林口走不通就不出招，交回正式招式", () => {
  const cast = (only, y) => {
    let called = 0;
    const e = boss(950, y);
    T.step(e, {x: 950, y: 900}, DT, {stageId: "sakura-pass", escapeBlocked: road(), playerWalkSpeed: BASE,
      bossVisualFootOffsetY: FOOT}, {id: "windWrite", only}, () => { called++; return {}; });
    assert.equal(e.hazard, undefined);
    return called;
  };
  assert.equal(cast(false, 700), 1);
  assert.equal(cast(true, 700), 1, "只練模式也不能停招");
  assert.equal(cast(true, 100), 0, "只是太遠時，只練模式等 Boss 靠近");
});

test("寫風：房屋擋在天狗與出口之間時，天狗仍落在玩家可直達處；首選落點被佔則換邊", () => {
  const start = house => ({id: "windWrite", e: boss(1350, 760 - FOOT), p: {x: 1350, y: 1000}, blocked: road([house]),
    walker: h => h?.phase === "telegraph" ? h.gates.find(g => g.n.x > 0).n : null});
  const between = run(start({x0: 1400, x1: 1440, y0: 660, y1: 780}));
  assert.deepEqual([between.breaks, between.hits], [1, 0]);
  assert.ok(between.reach <= 230);
  const occupied = run(start({x0: 1500, x1: 1560, y0: 800, y1: 860}));
  assert.deepEqual([occupied.breaks, occupied.hits], [1, 0]);
  assert.ok(occupied.reach <= 230);
});

test("寫風：出口周圍任一處被房屋佔住，只要出招，站在出口就不會被扇中", () => {
  const spots = new Set();
  for (let x = 1390; x <= 1690; x += 30) for (let y = 790; y <= 1150; y += 30) {
    const seen = run({id: "windWrite", e: boss(1350, 760 - FOOT), p: {x: 1350, y: 1000},
      blocked: road([{x0: x, x1: x + 30, y0: y, y1: y + 30}]),
      walker: h => h?.phase === "telegraph" ? h.gates.find(g => g.n.x > 0).n : null});
    if (!seen.phases.size) continue;
    assert.deepEqual([seen.breaks, seen.hits], [1, 0], `${x},${y}`);
    assert.ok(seen.reach <= 230, `${x},${y}`);
    spots.add(`${x},${y}`);
  }
  assert.ok(spots.size > 40, String(spots.size));
});

test("完整戰鬥輪替：候選每三招一次，其餘原封交給正式 AI；非尾王與結界中一律走正式 AI", () => {
  const e = boss(1350, 850), order = [];
  const base = () => { e.attackCd = Math.max(0, e.attackCd - DT); if (e.attackCd) return {}; if (!e.hazard) { e.hazard = {kind: "formal"}; order.push("formal"); } else delete e.hazard; return {}; };
  for (let i = 0; i < 4000 && order.length < 6; i++) {
    const r = T.step(e, {x: 1350, y: 1000}, DT, {stageId: "sakura-pass", escapeBlocked: road(), playerWalkSpeed: BASE},
      {id: "enso", only: false}, base);
    if (r.started) order.push("trial");
  }
  assert.deepEqual(order, ["trial", "formal", "formal", "trial", "formal", "formal"]);
  for (const extra of [{shield: true}, {final: false}, {bossIndex: 1}, {stageId: "yomi"}])
    assert.equal(T.step(boss(1350, 850, extra), {x: 1350, y: 1000}, DT, {}, {id: "enso"}, () => "base"), "base");
});

test("完整戰鬥輪替：輪到寫風卻被地形拒絕時，下一招就再試，不必多等三招", () => {
  const e = boss(1350, 800 - FOOT), order = [];
  let tight = true;
  const base = () => { if (!e.hazard) { e.hazard = {kind: "formal"}; order.push("formal"); } else { delete e.hazard; tight = false; } return {}; };
  for (let i = 0; i < 5 && !order.includes("trial"); i++) {
    const r = T.step(e, {x: 1350, y: 1000}, DT, {stageId: "sakura-pass", playerWalkSpeed: BASE, bossVisualFootOffsetY: FOOT,
      escapeBlocked: (...a) => tight || road()(...a)}, {id: "windWrite", only: false}, base);
    if (r.started) order.push("trial");
  }
  assert.deepEqual(order, ["formal", "trial"]);
});

test("暫停不前進；死亡清除機制與倍率", () => {
  const e = boss(1350, 850), p = {x: 1350, y: 1000};
  const options = {stageId: "sakura-pass", escapeBlocked: road(), playerWalkSpeed: BASE};
  T.step(e, p, DT, options, {id: "enso", only: true}, () => ({}));
  const t = e.hazard.t;
  T.step(e, p, DT, {...options, paused: true}, {id: "enso", only: true}, () => ({}));
  assert.equal(e.hazard.t, t);
  e.hp = 0;
  T.step(e, p, DT, options, {id: "enso", only: true}, () => ({}));
  assert.equal(e.hazard, undefined);
  assert.equal(T.vulnerability(e), 1);
});

test("候選只在 Boss Lab 載入；正式入口不下載也不接線", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.match(html, /if \(window\.DEV_BOSS_LAB\) \{\s*document\.write\('<script src="js\/dev-boss-trials\.js">/);
  assert.equal(html.match(/dev-boss-trials/g).length, 1);
  const game = fs.readFileSync(path.join(root, "js/game.js"), "utf8");
  assert.match(game, /const bossTrials = unifiedLabEnabled \? window\.DEV_BOSS_TRIALS : null;/);
  assert.equal(game.match(/DEV_BOSS_TRIALS/g).length, 1);
  assert.match(game, /trials:bossMechanicsGate \? null : bossTrials\?\.TRIALS \|\| null/);
});
