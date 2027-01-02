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
const boss = (x, y, extra) => ({
  type: "boss", stageId: "sakura-pass", officialWaveBoss: true, final: true,
  bossIndex: 3, sakuraArtId: "sakura-tengu", title: "櫻鬼·花天狗",
  hp: 1000, max: 1000, x, y, speed: 165, attackCd: 0, ...extra
});
const options = (blocked, extra) => ({
  stageId: "sakura-pass", escapeBlocked: blocked, blocked: (x, y, r = 32) => blocked(x, y, r),
  playerWalkSpeed: BASE, playerBaseSpeed: BASE, bossVisualFootOffsetY: FOOT,
  speed: 165, bounds: {minX: 900, maxX: 1800}, now: 0, ...extra
});
const feet = e => ({x: e.x, y: e.y + FOOT});
const turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function mockCanvasEnv() {
  const ctx2d = () => ({
    drawImage() {}, fillRect() {}, strokeRect() {}, beginPath() {}, arc() {},
    moveTo() {}, lineTo() {}, closePath() {}, stroke() {}, fill() {},
    setLineDash() {}, save() {}, restore() {}, translate() {}, rotate() {},
    createRadialGradient() { return {addColorStop() {}}; }
  });
  globalThis.document ||= {
    createElement: () => ({width: 0, height: 0, getContext: ctx2d})
  };
  globalThis.SAKURA_ART = {
    windBlade: {naturalWidth: 720, naturalHeight: 299, sakuraSourceRect: {sx: 0, sy: 0, sw: 720, sh: 299}},
    rootWarning: {naturalWidth: 496, naturalHeight: 496, sakuraSourceRect: {sx: 0, sy: 0, sw: 496, sh: 496}}
  };
}

// Scripted walking player: walks into dash Wind Wakes to borrow wind, loops around the real tengu,
// and either suppresses or backs away from the escape blast.
function simulateV3({hp = 1000, speed = BASE, seconds = 55, blocked = road(), turn = 1, x = 1350, hold = true, mode = "full"} = {}) {
  const e = boss(x, 760, {hp}), p = {x, y: 1020}, enemies = [e];
  const allEvents = [];
  let maxJump = 0, maxMoveSpeed = 0, stuckCloseFrames = 0;
  for (let t = 0; t < seconds; t += DT) {
    const f = feet(e), h = e.hazard;
    let v = {x: 0, y: 0};
    if (mode === "idle") {
      v = {x: 0, y: 0};
    } else if (mode === "away") {
      v = {x: 0, y: 1};
    } else if (mode === "chase") {
      v = {x: f.x - p.x, y: f.y - p.y};
    } else if (h?.kind === "trialEnso") {
      if (h.phase === "strain") {
        if (hold && h.t > .2) v = {x: h.post.x - p.x, y: h.post.y - p.y};
        else if (!hold && h.blastWarned) v = {x: p.x - h.x, y: p.y - h.y};
      }
    } else if (e.enso) {
      // Orbit around real Hanatengu to close the Enso circle.
      const dx = p.x - f.x, dy = p.y - f.y, d = Math.hypot(dx, dy) || 1;
      v = {x: -dy / d * turn + dx / d * (105 - d) / 40, y: dx / d * turn + dy / d * (105 - d) / 40};
    } else if (e.v3Wakes?.length) {
      // Actively walk into the Wind Wake left by Hanatengu's dash!
      const w = e.v3Wakes[0], mx = (w.ax + w.bx) / 2, my = (w.ay + w.by) / 2;
      v = {x: mx - p.x, y: my - p.y};
    } else if (h?.kind === "v3GaleDash" && h.phase === "telegraph") {
      // Sidestep the dash lane.
      v = {x: -Math.sin(h.angle) * turn, y: Math.cos(h.angle) * turn};
    } else {
      const dx = p.x - f.x, dy = p.y - f.y, d = Math.hypot(dx, dy) || 1;
      v = {x: -dy / d * turn + dx / d * (210 - d) / 60, y: dx / d * turn + dy / d * (210 - d) / 60};
    }
    const n = Math.hypot(v.x, v.y);
    if (n > 1e-4) {
      const nx = p.x + (v.x / n) * speed * DT, ny = p.y + (v.y / n) * speed * DT;
      if (!blocked(nx, p.y)) p.x = nx;
      if (!blocked(p.x, ny)) p.y = ny;
    }
    const old = {x: e.x, y: e.y}, bound = h?.kind === "trialEnso";
    const o = options(blocked, {playerWalkSpeed: speed, now: t, enemies});
    const res = T.step(e, p, DT, o, {id: "enso"}, () => assert.fail("V3 應接管花天狗戰鬥"));
    allEvents.push(...res.events);
    const moved = Math.hypot(e.x - old.x, e.y - old.y);
    if (!h && !e.hazard) maxMoveSpeed = Math.max(maxMoveSpeed, moved / DT);
    if (bound && e.hazard?.kind === "trialEnso") maxJump = Math.max(maxJump, moved);
    if (!e.hazard && dist(feet(e), p) < 42) stuckCloseFrames++;
  }
  return {e, p, enemies, events: allEvents, maxJump, maxMoveSpeed, stuckCloseFrames, stats: e.trialStats};
}

test("V3 需求 1 & 2：只有主動接觸天狗短衝風痕才會借風，且全程無文字教學提示", () => {
  mockCanvasEnv();
  // Idle or fleeing away without touching a wind wake NEVER grants wind.
  for (const mode of ["idle", "away"]) {
    const run = simulateV3({mode, seconds: 12});
    assert.equal(run.stats.casts, 0, `${mode} 不得憑時間或遠離突然借風`);
    assert.equal(run.e.enso, undefined);
  }
  // Explicitly dodging a feather fan without touching a wake does NOT grant wind.
  const e = boss(1350, 760, {attackCd: 0, v3Turn: 1}), p = {x: 1350, y: 1020}, enemies = [e];
  const o = options(road(), {enemies});
  T.step(e, p, DT, o, {id: "enso"}, () => ({}));
  assert.equal(e.hazard?.kind, "v3FeatherFan");
  for (let i = 0; i < 120 && e.hazard; i++) {
    p.x += 1;
    T.step(e, p, DT, {...o, now: i * DT}, {id: "enso"}, () => ({}));
  }
  assert.equal(e.enso, undefined, "單純閃過羽扇攻擊不應自動借風");
  assert.equal(e.trialStats.casts, 0);

  // Gale dash leaves a Wind Wake; walking into it grants Borrowed Wind with audio & zero text banner.
  const dBoss = boss(1350, 760, {attackCd: 0, v3Turn: 0}), dp = {x: 1350, y: 1000};
  const dEvents = [];
  for (let i = 0; i < 140 && !(dBoss.v3Wakes?.length); i++) {
    // Sidestep during dash so we don't get hit.
    if (dBoss.hazard?.kind === "v3GaleDash") dp.x = 1480;
    const r = T.step(dBoss, dp, DT, options(road(), {now: i * DT, enemies: [dBoss]}), {id: "enso"}, () => ({}));
    dEvents.push(...r.events);
  }
  assert.ok(dBoss.v3Wakes?.length >= 1, "疾風短衝必須在地面留下風痕");
  assert.equal(dBoss.enso, undefined, "未接觸風痕前不可借到風");
  const wake = dBoss.v3Wakes[0];
  let catchRes = null;
  const tx = (wake.ax + wake.bx) / 2, ty = (wake.ay + wake.by) / 2;
  for (let i = 0; i < 40 && !dBoss.enso; i++) {
    const dx = tx - dp.x, dy = ty - dp.y, dn = Math.hypot(dx, dy) || 1;
    dp.x += (dx / dn) * Math.min(dn, BASE * DT);
    dp.y += (dy / dn) * Math.min(dn, BASE * DT);
    catchRes = T.step(dBoss, dp, DT, options(road(), {now: 3 + i * DT, enemies: [dBoss]}), {id: "enso"}, () => ({}));
  }
  assert.ok(dBoss.enso, "主動走入風痕後立即借風");
  assert.equal(dBoss.v3Wakes.length, 0, "風痕吸收後應清除");
  assert.ok(catchRes.events.some(ev => ev.sound === "sakuraWindCatch"), "借風應播放專屬音效");
  assert.ok([...dEvents, ...catchRes.events].every(ev => !ev.banner), "禁止任何文字教學橫幅");
});

test("V3 需求 3 & 7：動作最快（~2倍移速）、快速變向不黏人抖動，徒步就能借風畫圓封印並壓制", () => {
  for (const speed of [MUD, BASE, 340]) {
    const run = simulateV3({speed, seconds: 50, turn: 1, hold: true});
    assert.ok(run.maxMoveSpeed >= 300, `普通移速應接近現行兩倍(~330)，實測 ${run.maxMoveSpeed.toFixed(1)}`);
    assert.ok(run.stats.casts >= 1, `speed=${speed} 應能踩風痕借風`);
    assert.ok(run.stats.breaks >= 1, `speed=${speed} 應能徒步繞圓封印`);
    assert.ok(run.stats.holds >= 1, `speed=${speed} 應能走向壓制點壓回`);
    assert.ok(run.maxJump < 8, "封印與掙扎不得瞬移");
    assert.ok(run.events.every(ev => !ev.banner), "全程不得出現任何教學文字橫幅");
  }
  // Running straight into Hanatengu must not cause sticking/jittering overlap.
  const chase = simulateV3({mode: "chase", seconds: 10});
  assert.ok(chase.stuckCloseFrames < 30, `不得黏住玩家抖動，實測過近幀=${chase.stuckCloseFrames}`);
  // Half HP enraged speed rises and short dash chains a zig-zag second dash.
  const rage = boss(1350, 760, {hp: 400, attackCd: 0, v3Turn: 0}), rp = {x: 1470, y: 980};
  let sawSecondLeg = false;
  for (let i = 0; i < 200; i++) {
    T.step(rage, rp, DT, options(road(), {now: i * DT, enemies: [rage]}), {id: "enso"}, () => ({}));
    if (rage.hazard?.kind === "v3GaleDash" && rage.hazard.leg === 1) sawSecondLeg = true;
  }
  assert.equal(sawSecondLeg, true, "半血後短衝應銜接二段變向短衝");
});

test("V3 需求 4、5、6：綁縛播繩索音、壓制只畫方向箭頭無文字、掙脫有明確預警與範圍傷害並播護盾破裂音", () => {
  mockCanvasEnv();
  // Create a direct bound state via a valid closed circle around real Hanatengu.
  const makeSealed = () => {
    const e = boss(1350, 1000 - FOOT, {attackCd: 9}), p = {x: 1350, y: 1100}, events = [];
    e.enso = {left: 8, wake: {x: 1350, y: 1000, t: 1}, trail: [{x: p.x, y: p.y, s: 0}], ready: false};
    const tick = (oExtra = {}) => {
      const r = T.step(e, p, DT, options(road(), {enemies: [e], speed: 0, ...oExtra}), {id: "enso"}, () => ({}));
      events.push(...r.events);
      return r;
    };
    for (let a = Math.PI / 2; a < Math.PI * 2.6 && e.hazard?.kind !== "trialEnso"; a += .05) {
      const f = feet(e);
      p.x = f.x + 100 * Math.cos(a); p.y = f.y + 100 * Math.sin(a);
      tick();
    }
    return {e, p, events, tick};
  };

  // Case A: Bind plays rope sound (NOT breakShield); strain shows arrows (NO text); staying inside takes escape AoE + breakShield!
  const a = makeSealed();
  assert.equal(a.e.hazard?.kind, "trialEnso");
  assert.ok(a.events.some(ev => ev.sound === "sakuraRopeBind"), "封印束縛必須播放繩索拉緊音效");
  assert.ok(a.events.every(ev => ev.sound !== "breakShield"), "封印瞬間不可播放護盾破裂音");

  let sawBlastWarn = false, sawArrows = false, escapeHit = null;
  for (let i = 0; i < 360 && a.e.hazard; i++) {
    const r = a.tick({now: i * DT});
    if (a.e.hazard?.phase === "strain") {
      // Stand close to boss (inside blastRadius, away from post) to test escape blast damage.
      const opp = a.e.hazard.pull + Math.PI;
      a.p.x = a.e.hazard.x + Math.cos(opp) * 90;
      a.p.y = a.e.hazard.y + Math.sin(opp) * 90;
      const st = T.stamps(a.e, i * DT, a.p);
      assert.ok(st.every(s => !s.label), "壓制與圓相不得渲染任何文字標籤");
      if (st.length >= 5) sawArrows = true;
      if (a.e.hazard.blastWarned) sawBlastWarn = true;
    }
    if (r.hit?.kind === "trialEnsoEscape") escapeHit = r.hit;
  }
  assert.equal(sawArrows, true, "壓制階段應渲染方向箭頭與目標印記");
  assert.equal(sawBlastWarn, true, "掙脫前應有明確爆發預警");
  assert.ok(a.events.some(ev => ev.sound === "sakuraEscapeWarn"), "掙脫爆發預警應有聽覺提示");
  assert.ok(a.events.some(ev => ev.sound === "breakShield"), "掙脫成功才播放護盾破裂音效");
  assert.ok(escapeHit && escapeHit.damage === T.ENSO.blastDamage && escapeHit.knock, "未撤離時掙脫應造成範圍傷害與擊退");
  assert.equal(a.e.trialStats.escapes, 1);

  // Case B: Walking away during the 0.85s telegraph safely avoids the escape blast even at mud speed!
  const b = makeSealed();
  let bHit = null;
  for (let i = 0; i < 360 && b.e.hazard; i++) {
    const h = b.e.hazard;
    if (h.phase === "strain" && !h.blastWarned) {
      b.p.x = h.post.x; b.p.y = h.post.y;
      h.hold = 0; // simulate arriving late just before warning starts
    } else if (h.phase === "strain" && h.blastWarned) {
      // Walk straight outward from boss at mud speed (no dash!) to verify fair escape window.
      const ang = Math.atan2(b.p.y - h.y, b.p.x - h.x);
      b.p.x += Math.cos(ang) * MUD * DT;
      b.p.y += Math.sin(ang) * MUD * DT;
    }
    const r = b.tick({now: i * DT, playerWalkSpeed: MUD});
    if (r.hit) bHit = r.hit;
  }
  assert.equal(bHit, null, "泥地步速於預警期及時撤離必須可無傷躲開掙脫爆發");

  // Case C: Committing to suppress cancels the escape blast completely and never plays breakShield!
  const c = makeSealed();
  for (let i = 0; i < 540 && c.e.hazard; i++) {
    if (c.e.hazard.phase === "strain") Object.assign(c.p, c.e.hazard.post);
    const r = c.tick({now: i * DT});
    assert.equal(r.hit, null);
  }
  assert.equal(c.e.trialStats.holds, 2);
  assert.equal(c.e.trialStats.escapes, 0);
  assert.ok(c.events.every(ev => ev.sound !== "breakShield"), "壓制成功不應播護盾破裂音");
});

test("V3 需求 8 & 9：幻櫻分身 3 個外觀相同天狗各移 ~5 秒、發動兩波三方向攻擊，三者皆可傷玩家", () => {
  const e = boss(1350, 760, {attackCd: 0, v3Turn: 3}), p = {x: 1350, y: 1020};
  const enemies = [e];
  const o = options(road(), {enemies, rng: () => 0.1}); // realIndex = 0
  T.step(e, p, DT, o, {id: "enso"}, () => ({}));
  assert.equal(e.hazard?.kind, "v3PhantomTriad");
  assert.equal(enemies.length, 3, "場上應共有 3 個天狗（1 本體 + 2 分身）");
  const clones = enemies.filter(x => x.trialClone);
  assert.equal(clones.length, 2);
  for (const c of clones) {
    assert.equal(c.type, e.type);
    assert.equal(c.sakuraArtId, e.sakuraArtId);
    assert.equal(c.bossIndex, e.bossIndex);
    assert.equal(c.officialWaveBoss, false);
    assert.equal(c.isClone, true);
    assert.equal(c.shield, false);
    assert.equal(c.vanish, undefined, "不可用半透明等明顯外觀差異揭露分身");
  }

  // Track active triad duration, independent movement of all 3, and 2 waves of 3-direction blades (9 per wave).
  const moved = [0, 0, 0];
  let activeTime = 0, waveLaunches = 0, maxSimultaneousShots = 0;
  let fakeBladeHit = false, realBladeHit = false;
  const prevPos = enemies.map(a => ({x: a.x, y: a.y}));
  for (let i = 0; i < 480 && e.hazard?.kind === "v3PhantomTriad"; i++) {
    const beforeShots = e.hazard.shots?.length || 0;
    const h = e.hazard;
    if (h.phase === "active") activeTime += DT;
    // On wave 1, step into a fake clone's blade path to verify fake clone attacks deal real damage;
    // on wave 2, step into the real body's blade path to verify real body attacks deal real damage.
    if (h.phase === "active" && h.shots.length) {
      const sample = h.waveIndex === 1 ? h.shots[4] : h.shots[1];
      if (sample && !sample.dead) { p.x = sample.x + Math.cos(sample.angle) * 6; p.y = sample.y + Math.sin(sample.angle) * 6; }
    }
    const r = T.step(e, p, DT, {...o, now: i * DT}, {id: "enso"}, () => ({}));
    if (h.phase === "active") {
      for (let k = 0; k < 3; k++) {
        moved[k] += Math.hypot(h.actors[k].x - prevPos[k].x, h.actors[k].y - prevPos[k].y);
        prevPos[k] = {x: h.actors[k].x, y: h.actors[k].y};
      }
      if (beforeShots === 0 && h.shots.length > 0) {
        waveLaunches++;
        maxSimultaneousShots = Math.max(maxSimultaneousShots, h.shots.length);
      }
      if (r.hit?.kind === "v3PhantomTriad") {
        if (h.waveIndex === 1) fakeBladeHit = true;
        if (h.waveIndex === 2) realBladeHit = true;
      }
    } else {
      for (let k = 0; k < 3; k++) prevPos[k] = {x: h.actors[k].x, y: h.actors[k].y};
    }
  }
  assert.ok(activeTime >= 4.9 && activeTime <= 6.5, `三者應各自移動約 5 秒，實測 ${activeTime.toFixed(2)}s`);
  assert.equal(waveLaunches, 2, "期間應發動兩波攻擊");
  assert.equal(maxSimultaneousShots, 9, "每波應為三者各發三方向共 9 道風刃");
  assert.ok(moved.every(m => m > 250), `三個天狗皆須各自大範圍移動，實測 ${moved.map(m => m.toFixed(0))}`);
  assert.equal(fakeBladeHit, true, "假分身的攻擊也必須能對玩家造成傷害");
  assert.equal(realBladeHit, true, "本體的攻擊必須能對玩家造成傷害");
  assert.equal(enemies.length, 1, "分身結束後應清除所有假身");
});

test("V3 實機整合：自動攻擊支援假身鎖定且揮空不扣血、不掉落、不影響 Boss 血條與存檔，本體正常受傷", () => {
  const {loadGame} = require("./helpers/game-runtime.cjs");
  const gameSource = ["dev-boss-trials", "game"].map(id => fs.readFileSync(path.join(root, `js/${id}.js`), "utf8")).join("\n");
  const g = loadGame({gameSource, location: {hostname: "127.0.0.1", search: "?dev=1&bossLab=configure"}});
  g.startRun("sakura-pass");
  const snap0 = g.snapshot();
  const real = boss(snap0.x + 260, snap0.y, {hp: 1000, max: 1000, speed: 0, attackCd: 99, shield: false});
  const fake = {
    type: "boss", stageId: "sakura-pass", bossIndex: 3, sakuraArtId: "sakura-tengu", title: "櫻鬼·花天狗",
    x: snap0.x + 48, y: snap0.y, hp: 1000, max: 1000, r: 38, speed: 0,
    officialWaveBoss: false, final: false, isClone: true, clone: true, trialClone: true, trialOwner: real,
    shield: false, dying: false, flash: 0, slowT: 0, freezeT: 0
  };
  real.v3Clones = [fake];
  // Place fake clone directly in katana/barrier/needle/boom range while real boss is farther away.
  g.combatScene("katana", [real, fake], [], 3);
  const setup = g.snapshot();
  const setupReal = setup.enemies.find(x => !x.trialClone);
  const setupFake = setup.enemies.find(x => x.trialClone);
  setupFake.trialOwner = setupReal;
  setupReal.v3Clones = [setupFake];
  for (let i = 0; i < 40; i++) g.update(DT);
  const afterFake = g.snapshot();
  const liveReal = afterFake.enemies.find(x => !x.trialClone);
  const liveFake = afterFake.enemies.find(x => x.trialClone);
  assert.ok(liveFake && liveReal);
  assert.equal(liveFake.hp, 1000, "假身不可被玩家扣血");
  assert.equal(liveFake.flash, 0, "打假身揮空不應有受擊閃白");
  assert.ok((liveReal.trialStats?.whiffs || 0) >= 1, "自動攻擊應有對假身揮空紀錄");
  assert.equal(afterFake.gems.length, 0, "假身不可產生任何靈玉掉落");

  // Also test boom & needle auto-attacks on the fake clone: boom must NOT stick, clone takes 0 damage.
  g.combatScene("boom", [real, fake], [], 5);
  const boomSetup = g.snapshot();
  const bReal = boomSetup.enemies.find(x => !x.trialClone);
  const bFake = boomSetup.enemies.find(x => x.trialClone);
  bFake.trialOwner = bReal;
  bReal.v3Clones = [bFake];
  for (let i = 0; i < 30; i++) g.update(DT);
  assert.equal(bFake.hp, 1000, "陰陽符對假身不可造成傷害");
  assert.ok((bReal.trialStats?.whiffs || 0) >= 1, "陰陽符穿過假身應記錄揮空");

  // Now place the real body directly in katana range and confirm it takes normal damage.
  g.combatScene("katana", [real, fake], [], 3);
  const realSetup = g.snapshot();
  const rReal = realSetup.enemies.find(x => !x.trialClone);
  const rFake = realSetup.enemies.find(x => x.trialClone);
  rReal.x = realSetup.x + 48; rReal.y = realSetup.y;
  rFake.x = realSetup.x + 360; rFake.y = realSetup.y;
  rFake.trialOwner = rReal;
  rReal.v3Clones = [rFake];
  for (let i = 0; i < 40; i++) g.update(DT);
  const afterReal = g.snapshot();
  const hitReal = afterReal.enemies.find(x => !x.trialClone);
  assert.ok(hitReal.hp < 1000, "本體必須正常受到玩家攻擊傷害");

  // Resetting/killing the owner immediately cleans up all clones.
  T.reset(hitReal, afterReal.enemies);
  assert.equal(afterReal.enemies.filter(x => x.trialClone).length, 0);
});

test("V3 需求 6：Boss Lab 混音降噪且不影響正式版，繩索與揮空合成音可正常播放並節流", async () => {
  const played = [], stopped = [], gains = [], tones = [];
  let now = 10;
  const param = () => ({value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}});
  const node = () => ({connect() {}, disconnect() {}, start() {}, stop() {}});
  class AudioContext {
    constructor() { this.state = "running"; this.destination = {}; this.sampleRate = 44100; }
    get currentTime() { return now; }
    createGain() { return {...node(), context: this, gain: param()}; }
    createOscillator() { return {...node(), type: "sine", frequency: param()}; }
    createBuffer(c, l) { return {sampleRate: this.sampleRate, getChannelData: () => new Float32Array(l)}; }
    createBiquadFilter() {
      const f = {...node(), type: "lowpass", frequency: param(), Q: param()};
      tones.push(f);
      return f;
    }
    createBufferSource() {
      return {
        ...node(), playbackRate: {value: 1},
        connect(target) { this.target = target; },
        start() { played.push(this.buffer); gains.push(this.target.gain?.value); },
        stop() { stopped.push(this.buffer); }
      };
    }
    decodeAudioData(b) { return Promise.resolve(b); }
    resume() { return Promise.resolve(); }
  }
  const window = {AudioContext};
  const env = {
    window, AudioContext, console, setTimeout: () => 0, clearTimeout() {},
    Audio: class { addEventListener() {} pause() {} play() { return Promise.resolve(); } },
    fetch: async url => ({ok: true, arrayBuffer: async () => path.basename(url)})
  };
  vm.runInNewContext(fs.readFileSync(path.join(root, "js/audio.js"), "utf8"), env);
  const flush = () => new Promise(r => setImmediate(r));

  // Formal mode untouched.
  window.AUDIO.sakuraRushWarn(); await flush();
  assert.equal(gains[0], .62);

  // Boss Lab mode: tamed mix, <=2400Hz lowpass on feather/rush, per-cue gap, and fades prior tell.
  window.DEV_BOSS_LAB = {};
  played.length = 0; gains.length = 0; stopped.length = 0; tones.length = 0;
  window.AUDIO.sakuraFanWarn(); await flush();
  assert.equal(gains.at(-1), undefined); // routed through lowpass tone filter before gain
  assert.equal(tones.at(-1).frequency.value, 1800);
  now += .9;
  window.AUDIO.sakuraFanCast(); await flush();
  assert.deepEqual(stopped, ["sakura-tengu__feather-warn.mp3"]);
  assert.equal(tones.at(-1).frequency.value, 2200);

  // New V3 cues execute cleanly and sakuraWhiff is rate-limited.
  const beforeSynth = played.length;
  window.AUDIO.sakuraRopeBind();
  window.AUDIO.sakuraRopeStrain();
  window.AUDIO.sakuraEscapeWarn();
  window.AUDIO.sakuraWindCatch();
  window.AUDIO.sakuraCloneSplit();
  assert.ok(played.length >= beforeSynth + 5, "所有 V3 繩索／借風／分身合成音應正常觸發");
  const beforeWhiff = played.length;
  window.AUDIO.sakuraWhiff();
  window.AUDIO.sakuraWhiff(); // within 0.24s -> throttled
  assert.equal(played.length - beforeWhiff, 1, "假身揮空音應有節流防吵雜");
  now += .30;
  window.AUDIO.sakuraWhiff();
  assert.equal(played.length - beforeWhiff, 2);
});

test("正式 V4 接入；Boss Lab 比較與存檔維持隔離", () => {
  assert.deepEqual(Object.keys(T.TRIALS), ["enso", "ensoV4"]);
  const gate = require("../js/dev-mode.js");
  const lab = fs.readFileSync(path.join(root, "js/dev-boss-lab.js"), "utf8");
  for (const [url, enabled, key] of [
    ["https://example.com/?dev=1&bossLab=configure", false, "yokai-delivery-v1"],
    ["http://127.0.0.1:8858/", false, "yokai-delivery-v1"],
    ["http://127.0.0.1:8858/?dev=1", false, "yokai-delivery-dev-v1"],
    ["http://127.0.0.1:8858/?dev=1&bossLab=configure", true, "yokai-delivery-dev-v1"],
    ["http://127.0.0.1:8858/?dev=1&bossLab=configure&hd2d=v08", true, "yokai-hd2d-v08-sakura-pass-v1"]
  ]) {
    const location = new URL(url), window = {DEV_MODE: gate};
    vm.runInNewContext(lab, {window, location});
    assert.equal(!!window.DEV_BOSS_LAB, enabled, url);
    assert.equal(gate.sessionKey(location), key, url);
  }
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.match(html, /<script src="js\/dev-boss-trials\.js\?v=20261227-m7-formal-s3-m7-class-20270102"><\/script>/);
  assert.equal(html.match(/dev-boss-trials/g).length, 1);
  const game = fs.readFileSync(path.join(root, "js/game.js"), "utf8");
  assert.match(game, /const bossTrials = window\.DEV_BOSS_TRIALS;/); assert.equal(T.FORMAL.id, "ensoV4");
  assert.equal(game.match(/DEV_BOSS_TRIALS/g).length, 1);
  assert.match(game, /trials:bossMechanicsGate \? null : bossTrials\?\.TRIALS \|\| null/);
});

test("V4 需求 1：共用和風水墨 WebP 預警圖集存在且各招預警幾何與傷害範圍一致、無文字與紅塊", () => {
  mockCanvasEnv();
  const atlasAbs = path.join(root, T.V4_ATLAS_PATH);
  assert.ok(fs.existsSync(atlasAbs), `缺少共用 WebP 圖集: ${T.V4_ATLAS_PATH}`);
  const buf = fs.readFileSync(atlasAbs);
  assert.equal(buf.subarray(0, 4).toString("ascii"), "RIFF");
  assert.equal(buf.subarray(8, 12).toString("ascii"), "WEBP");
  for (const [name, c] of Object.entries(T.V4_CELLS)) {
    assert.ok(c.sx >= 0 && c.sy >= 0 && c.sw > 0 && c.sh > 0 && c.sx + c.sw <= 1024 && c.sy + c.sh <= 512,
      `V4_CELLS.${name} 超出 1024x512 圖集範圍`);
  }

  // 1) V4 Gale Dash telegraph matches exact capsule corridor width (2 * D.r * 256/216) & length.
  const eDash = boss(1350, 760, {attackCd: 0, v3Turn: 0}), p = {x: 1350, y: 1000};
  T.step(eDash, p, DT, options(road(), {enemies: [eDash]}), {id: "ensoV4"}, () => ({}));
  assert.equal(eDash.hazard?.kind, "v3GaleDash");
  assert.equal(eDash.hazard?.v4, true);
  const dashStamps = T.stamps(eDash, .2, p);
  const body = dashStamps.find(s => s.cell === "laneBody");
  const caps = dashStamps.filter(s => s.cell === "laneCap");
  const chevs = dashStamps.filter(s => s.cell === "chevron");
  assert.ok(body && caps.length === 2 && chevs.length >= 2, "衝刺預警應具備細緻邊界膠囊走廊與方向符號");
  assert.ok(Math.abs(body.h - eDash.hazard.r * 2 * (256 / 216)) < .5, "衝刺預警寬度須與實際傷害半徑一致");
  assert.ok(Math.abs(body.w - eDash.hazard.length) < .5, "衝刺預警長度須與實際衝刺距離一致");
  assert.ok(dashStamps.every(s => !s.label), "預警不得包含文字標籤");

  // 2) V4 Feather Fan telegraph uses exact-width rayRibbon + >=2 chevrons per ray + late-charge additive glow.
  const eFan = boss(1350, 760, {attackCd: 0, v3Turn: 1});
  T.step(eFan, p, DT, options(road(), {enemies: [eFan]}), {id: "ensoV4"}, () => ({}));
  assert.equal(eFan.hazard?.kind, "v3FeatherFan");
  eFan.hazard.t = eFan.hazard.duration * .88; // late-charge phase
  const fanStamps = T.stamps(eFan, .2, p);
  const fanRays = fanStamps.filter(s => s.cell === "rayRibbon");
  const fanChevs = fanStamps.filter(s => s.cell === "chevron");
  assert.ok(fanRays.length >= eFan.hazard.shots.length, "羽扇每道風刃皆應有細緻水墨軌跡預警");
  assert.ok(Math.abs(fanRays[0].h - eFan.hazard.r * 2 * (256 / 192)) < .5, "羽扇預警寬度須與實際風刃半徑一致");
  assert.ok(fanChevs.length >= eFan.hazard.shots.length * 2, "羽扇每道軌跡應具清晰方向符號");
  assert.ok(fanStamps.some(s => s.blend === "lighter" && s.white > 0), "蓄力末段應提升高亮光度");

  // 3) V4 Enso Escape Blast uses airy exact-radius aoeRing + expanding aoeCharge + late-charge gleam (zero solid red disc).
  const eSeal = boss(1350, 1000 - FOOT, {attackCd: 9, trialMode: "ensoV4"});
  eSeal.hazard = {
    trial: "enso", v4: true, kind: "trialEnso", phase: "strain", t: 1.85, duration: 2.0,
    x: 1350, y: 1000, reach: 260, home: {x: 1350, y: 1000 - FOOT},
    loop: [{x: 1250, y: 900}, {x: 1450, y: 900}, {x: 1450, y: 1100}, {x: 1250, y: 1100}],
    pull: 0, post: {x: 1455, y: 1000}, turn: 0, hold: 0, held: false,
    blastWarned: true, blastRadius: T.ENSO.blastRadius, blastHit: false
  };
  const blastStamps = T.stamps(eSeal, .5, {x: 1350, y: 1120});
  const aoeRing = blastStamps.find(s => s.cell === "aoeRing");
  const aoeCharge = blastStamps.find(s => s.cell === "aoeCharge");
  assert.ok(aoeRing && aoeCharge, "V4 束縛掙脫爆發應使用和風水墨邊界環與蓄力擴張環");
  assert.ok(Math.abs(aoeRing.w - T.ENSO.blastRadius * 2 * (256 / 216)) < .5, "爆發邊界環須與實際 205u 範圍一致");
  assert.ok(aoeCharge.w < aoeRing.w, "爆發蓄力環於引爆前應由內向外擴張");
  assert.ok(blastStamps.some(s => s.blend === "lighter" && s.white > 0), "掙脫爆發蓄力末段應有高亮光暈");
});

test("V4 需求 4：每次完整衝刺招式結束後只掉落一根羽毛；踩風痕不借風，必須實拾羽毛，全程無文字", () => {
  mockCanvasEnv();
  // Normal Gale Dash: drops 1 feather at end, wind wake is visual-only (stepping on wake does NOT grant wind).
  const e = boss(1350, 760, {attackCd: 0, v3Turn: 0}), p = {x: 1490, y: 980};
  const events = [];
  for (let i = 0; i < 160 && !(e.v4Feathers?.length); i++) {
    const r = T.step(e, p, DT, options(road(), {now: i * DT, enemies: [e]}), {id: "ensoV4"}, () => ({}));
    events.push(...r.events);
  }
  assert.equal(e.v4Feathers?.length, 1, "普通短衝結束後必須只掉落 1 根羽毛");
  assert.equal(e.trialStats.feathersDropped, 1);
  assert.ok(e.v3Wakes?.length >= 1 && e.v3Wakes[0].visualOnly === true, "風痕僅保留為純視覺效果");

  // Walk right onto the middle of the visual wind wake (away from the feather): must NOT grant wind!
  const wake = e.v3Wakes[0];
  const feather = e.v4Feathers[0];
  p.x = wake.ax + (wake.bx - wake.ax) * .25;
  p.y = wake.ay + (wake.by - wake.ay) * .25;
  assert.ok(dist(p, feather) > T.V4.feather.pickupR + 25);
  for (let i = 0; i < 30; i++) {
    p.x += 1;
    T.step(e, p, DT, options(road(), {now: 3 + i * DT, enemies: [e]}), {id: "ensoV4"}, () => ({}));
  }
  assert.equal(e.enso, undefined, "V4 踩踏風痕不可獲得妖風");

  // Now walk directly onto the single fallen feather: grants Borrowed Wind with zero text banner!
  p.x = feather.x; p.y = feather.y;
  let picked = null;
  for (let i = 0; i < 15 && !e.enso; i++) {
    picked = T.step(e, p, DT, options(road(), {now: 4 + i * DT, enemies: [e]}), {id: "ensoV4"}, () => ({}));
    events.push(...picked.events);
  }
  assert.ok(e.enso, "實際拾取羽毛後必須獲得妖風");
  assert.equal(e.v4Feathers.length, 0, "拾取後應移除該羽毛");
  assert.equal(e.trialStats.feathersPicked, 1);
  assert.ok(picked.events.some(ev => ev.sound === "sakuraWindCatch"));
  assert.ok(events.every(ev => !ev.banner), "單一羽毛機制全程不得新增文字提示");

  // Enraged 2-leg Gale Dash: must still drop ONLY ONE feather after the ENTIRE 2-leg move finishes!
  const rageE = boss(1350, 760, {hp: 400, attackCd: 0, v3Turn: 0}), rp = {x: 1520, y: 980};
  let sawLeg1 = false, droppedMidCombo = false;
  for (let i = 0; i < 240; i++) {
    T.step(rageE, rp, DT, options(road(), {now: i * DT, enemies: [rageE]}), {id: "ensoV4"}, () => ({}));
    if (rageE.hazard?.kind === "v3GaleDash" && rageE.hazard.leg === 1 && rageE.hazard.phase !== "recovery") {
      sawLeg1 = true;
      if (rageE.trialStats.feathersDropped > 0) droppedMidCombo = true;
    }
    if (sawLeg1 && rageE.hazard?.phase === "recovery") break;
  }
  assert.equal(sawLeg1, true, "半血短衝應有二段");
  assert.equal(droppedMidCombo, false, "二段短衝中途不可提前掉羽");
  assert.equal(rageE.trialStats.feathersDropped, 1, "完整二段短衝結束後只可掉落 1 根羽毛");
});

test("V4.1 需求 5：招牌技「疾風連影」實戰每段 380～550u 跨屏突襲、4/6 連、鎖向無追蹤、殘像不傷人、不穿牆且連畢有反擊窗與單羽", () => {
  mockCanvasEnv();
  // Normal phase: 4 legs of real 380..550u cross-screen displacement + punish recovery window + single feather drop.
  const e4 = boss(1350, 760, {attackCd: 0, v3Turn: 2}), p4 = {x: 1350, y: 1020};
  const enemies4 = [e4];
  let sawRecovery = false, recoveryDur = 0, lockedAngleDrift = 0, maxEnemiesCount = 0;
  let prevLegIdx = -1, lockedAngle = null, legStartPos = null;
  const actualDisplacements = [];
  for (let i = 0; i < 480; i++) {
    // Player walks perpendicularly at mud speed (no dash!) to verify fair dodgeability & no homing.
    if (e4.hazard?.kind === "v4PhantomChain" && e4.hazard.leg) {
      const a = e4.hazard.leg.angle;
      p4.x = Math.max(940, Math.min(1760, p4.x - Math.sin(a) * MUD * DT));
      p4.y += Math.cos(a) * MUD * DT;
    }
    const r = T.step(e4, p4, DT, options(road(), {playerWalkSpeed: MUD, now: i * DT, enemies: enemies4}), {id: "ensoV4"}, () => ({}));
    maxEnemiesCount = Math.max(maxEnemiesCount, enemies4.length);
    const h = e4.hazard;
    if (h?.kind === "v4PhantomChain" && (h.phase === "legWarn" || h.phase === "legDash")) {
      if (h.legIndex !== prevLegIdx) {
        if (legStartPos) actualDisplacements.push(Math.hypot(e4.x - legStartPos.x, e4.y - legStartPos.y));
        prevLegIdx = h.legIndex; lockedAngle = h.leg.angle;
        legStartPos = {x: e4.x, y: e4.y};
      } else {
        lockedAngleDrift = Math.max(lockedAngleDrift, Math.abs(h.leg.angle - lockedAngle));
      }
    }
    if (h?.kind === "v4PhantomChain" && h.phase === "recovery") {
      if (!sawRecovery && legStartPos) {
        actualDisplacements.push(Math.hypot(e4.x - legStartPos.x, e4.y - legStartPos.y));
        legStartPos = null;
      }
      sawRecovery = true;
      recoveryDur = Math.max(recoveryDur, h.duration);
    }
    if (r.finished) break;
  }
  assert.equal(e4.trialStats.chains, 1);
  assert.equal(e4.trialStats.chainLegs, 4, "普通階段疾風連影應為 4 連");
  assert.equal(actualDisplacements.length, 4, "應完整記錄 4 段實際位移");
  for (const d of actualDisplacements) {
    assert.ok(d >= 375 && d <= 555, `實戰每段位移須落於跨屏 380~550u 級距，實測 ${actualDisplacements.map(v => v.toFixed(1))}`);
  }
  assert.equal(lockedAngleDrift, 0, "每段鎖定後不得追蹤旋轉方向");
  assert.equal(maxEnemiesCount, 1, "疾風連影殘像不可進入 enemies[] 搶鎖或偽裝成敵體");
  assert.equal(sawRecovery, true, "連擊結束後應進入反擊窗口");
  assert.ok(recoveryDur >= 1.25, `連畢反擊窗口應足夠充裕，實測 ${recoveryDur}s`);
  assert.equal(e4.trialStats.feathersDropped, 1, "完整 4 連結束後只掉落 1 根羽毛");

  // Half-HP enraged phase: 6 legs with real cross-screen displacements + single feather drop.
  const e6 = boss(1350, 760, {hp: 400, attackCd: 0, v3Turn: 2}), p6 = {x: 1350, y: 1020};
  const rageLengths = [];
  let lastIdx6 = -1;
  for (let i = 0; i < 660; i++) {
    if (e6.hazard?.kind === "v4PhantomChain" && e6.hazard.leg) {
      if (e6.hazard.legIndex !== lastIdx6 && e6.hazard.phase === "legWarn") {
        lastIdx6 = e6.hazard.legIndex;
        rageLengths.push(e6.hazard.leg.length);
      }
      const a = e6.hazard.leg.angle;
      p6.x = Math.max(940, Math.min(1760, p6.x - Math.sin(a) * BASE * DT));
      p6.y += Math.cos(a) * BASE * DT;
    }
    const r = T.step(e6, p6, DT, options(road(), {now: i * DT, enemies: [e6]}), {id: "ensoV4"}, () => ({}));
    if (r.finished) break;
  }
  assert.equal(e6.trialStats.chainLegs, 6, "半血階段疾風連影應為 6 連");
  assert.ok(rageLengths.every(l => l >= 380 && l <= 550), `半血 6 連各段須維持 380~550u，實測 ${rageLengths.map(v => v.toFixed(0))}`);
  assert.equal(e6.trialStats.feathersDropped, 1, "完整 6 連結束後同樣只掉落 1 根羽毛");

  // Afterimage non-damage & obstacle fairness: place a solid house right between boss and player.
  // Smart corridor selection must pick a sweeping clear flanking angle (>=380u) instead of bonking into the house!
  const wallHouse = [{x0: 1290, x1: 1410, y0: 840, y1: 920}];
  const blockedWithHouse = road(wallHouse);
  const ew = boss(1350, 740, {attackCd: 0, v3Turn: 2}), pw = {x: 1350, y: 980};
  let wallClippedHit = false, crossedHouse = false, firstLegLen = 0;
  for (let i = 0; i < 480; i++) {
    const r = T.step(ew, pw, DT, options(blockedWithHouse, {now: i * DT, enemies: [ew]}), {id: "ensoV4"}, () => ({}));
    if (!firstLegLen && ew.hazard?.kind === "v4PhantomChain" && ew.hazard.leg) firstLegLen = ew.hazard.leg.length;
    if (ew.x > 1290 && ew.x < 1410 && ew.y > 840 && ew.y < 920) crossedHouse = true;
    if (r.hit && blockedWithHouse(ew.x, ew.y, 18)) wallClippedHit = true;
    if (ew.v4Afterimages?.length && ew.hazard?.phase === "recovery") {
      const ai = ew.v4Afterimages[0];
      pw.x = ai.x; pw.y = ai.y + ai.footY;
      assert.equal(r.hit, null, "殘像不可造成任何傷害");
    }
    if (r.finished) break;
  }
  assert.ok(firstLegLen >= 380, `遇屋阻擋應繞開選取 ≥380u 開闊突襲線而非短撞牆，實測 ${firstLegLen.toFixed(1)}`);
  assert.equal(crossedHouse, false, "疾風連影不得穿越障礙物");
  assert.equal(wallClippedHit, false, "不可在障礙內觸發不公平傷害");
});

test("V4 需求 2 & 3：八關共用玩家輕傷／重傷單一來源、防無敵誤播與防疊音爆音，並保留核准束縛／掙脫音", async () => {
  const oscPlayed = [], stopped = [], buffersPlayed = [], rates = [];
  let now = 10;
  const param = () => ({value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}});
  const node = () => ({connect() {}, disconnect() {}, start() {}, stop() {}});
  class AudioContext {
    constructor() { this.state = "running"; this.destination = {}; this.sampleRate = 44100; }
    get currentTime() { return now; }
    createGain() { return {...node(), context: this, gain: param()}; }
    createOscillator() {
      const o = {
        ...node(), type: "sine", frequency: param(),
        start() { oscPlayed.push(o); },
        stop() { stopped.push(o); }
      };
      return o;
    }
    createBuffer(c, l) { return {sampleRate: this.sampleRate, getChannelData: () => new Float32Array(l)}; }
    createBiquadFilter() { return {...node(), type: "lowpass", frequency: param(), Q: param()}; }
    createBufferSource() {
      const s = {
        ...node(), playbackRate: {value: 1},
        start() { buffersPlayed.push(this.buffer); rates.push(this.playbackRate.value); },
        stop() { stopped.push(this.buffer); }
      };
      return s;
    }
    decodeAudioData(b) { return Promise.resolve(b); }
    resume() { return Promise.resolve(); }
  }
  const window = {AudioContext, DEV_BOSS_LAB: {}};
  const env = {
    window, AudioContext, console, setTimeout: () => 0, clearTimeout() {},
    Audio: class { addEventListener() {} pause() {} play() { return Promise.resolve(); } },
    fetch: async url => ({ok: true, arrayBuffer: async () => path.basename(url)})
  };
  vm.runInNewContext(fs.readFileSync(path.join(root, "js/audio.js"), "utf8"), env);
  const A = window.AUDIO;
  const flush = () => new Promise(r => setImmediate(r));

  // Severity classification checks (actual damage & maxOil ratio & knock).
  assert.equal(A.classifyPlayerHurt(0, 100), null);
  assert.equal(A.classifyPlayerHurt(8, 100), "light");
  assert.equal(A.classifyPlayerHurt(10, 100), "light");
  assert.equal(A.classifyPlayerHurt(14, 100), "light");
  assert.equal(A.classifyPlayerHurt(15, 100), "heavy");
  assert.equal(A.classifyPlayerHurt(18, 100), "heavy");
  assert.equal(A.classifyPlayerHurt(12, 100, {remaining: 110}), "heavy");
  assert.equal(A.classifyPlayerHurt(12, 80), "heavy"); // 15% of maxOil=80

  // Anti-stacking cooldown: two hits within 0.18s only play ONCE (no clipping!).
  assert.equal(A.playerHurt("light"), true);
  assert.equal(A.playerHurt("heavy"), false, "冷卻窗內連播必須被節流防爆音");
  await flush();
  assert.equal(buffersPlayed.at(-1), "player__hurt-light.mp3");
  assert.equal(oscPlayed.length, 0, "authored light cue must not synthesize");
  now += .25;
  assert.equal(A.playerHurt("heavy"), true);
  await flush();
  assert.equal(buffersPlayed.at(-1), "player__hurt-heavy.mp3");
  assert.equal(oscPlayed.length, 0, "authored heavy cue must not synthesize");

  // Codex replacement hooks & rate progression on V4 chain dash; approved bind/break untouched.
  assert.deepEqual(Object.keys(A.CODEX_SFX_SLOTS).sort(), [
    "hitHeavy", "hitNormal", "playerHurtHeavy", "playerHurtLight", "sakuraV4CloneSplit",
    "sakuraV4DashCast", "sakuraV4FeatherCast", "spiritGem"
  ]);
  for (const slot of Object.values(A.CODEX_SFX_SLOTS)) {
    assert.equal(slot.provided, true);
    assert.ok(fs.statSync(path.join(root, slot.path)).size > 0);
  }
  A.sakuraV4FeatherCast(); await flush();
  assert.equal(buffersPlayed.at(-1), "sakura-tengu__feather-volley.mp3");
  now += .25;
  A.sakuraV4DashCast(0); await flush();
  assert.equal(buffersPlayed.at(-1), "sakura-tengu__gale-dash.mp3");
  const rate0 = rates.at(-1);
  now += .20;
  A.sakuraV4DashCast(3); await flush();
  assert.ok(rates.at(-1) > rate0, "疾風連影連續衝刺應具平滑音高遞進且不疊音");
  now += .25;
  const countBeforeSplit = buffersPlayed.length;
  A.sakuraV4CloneSplit(); A.sakuraV4CloneSplit(); await flush();
  assert.equal(buffersPlayed.length, countBeforeSplit + 1, "one split event, no duplicate sound");
  assert.equal(buffersPlayed.at(-1), "sakura-tengu__clone-split.mp3");
  assert.equal(typeof A.sakuraRopeBind, "function");
  assert.equal(typeof A.sakuraRopeStrain, "function");
  assert.equal(typeof A.sakuraEscapeWarn, "function");

  // Game runtime integration: hurtPlayer dispatches light vs heavy cleanly and NEVER plays during invulnerability or shield block!
  const {loadGame} = require("./helpers/game-runtime.cjs");
  const hurtCalls = [];
  const g = loadGame({
    gameSource: ["dev-boss-trials", "game"].map(id => fs.readFileSync(path.join(root, `js/${id}.js`), "utf8")).join("\n")
  });
  const baseAudio = g.env.AUDIO;
  g.env.AUDIO = new Proxy(baseAudio, {
    get(target, prop) {
      if (prop === "classifyPlayerHurt") return A.classifyPlayerHurt;
      if (prop === "hurt") return sev => { hurtCalls.push(sev); return true; };
      return target[prop];
    }
  });
  g.startRun("night-town");
  g.setShield(0);
  g.setInvulnerability(0);
  const s0 = g.snapshot();
  // 1) Normal ghost contact (10 dmg) -> light; immediate 2nd hit during i-frame -> 0 additional audio!
  g.combatScene("katana", [
    {type: "ghost", x: s0.x + 2, y: s0.y, hp: 500, max: 500, speed: 0},
    {type: "tank", x: s0.x + 2, y: s0.y, hp: 500, max: 500, speed: 0}
  ], [], 1);
  g.setInvulnerability(0);
  g.update(DT);
  assert.deepEqual(hurtCalls, ["light"], "10 點普通受創應只播 1 次輕傷，且同幀另一怪不得重播");
  // Still invulnerable on next frame -> must NOT fire again!
  g.update(DT);
  assert.deepEqual(hurtCalls, ["light"], "無敵期間不可誤播受傷音效");

  // Shield absorbs hit -> breakShield only, NEVER hurt audio!
  hurtCalls.length = 0;
  g.setInvulnerability(0);
  g.setShield(1);
  g.update(DT);
  assert.deepEqual(hurtCalls, [], "護盾抵擋不可誤播玩家受傷音效");

  // Clear shield & i-frames, put a tank (18 dmg) in contact -> heavy!
  hurtCalls.length = 0;
  const s1 = g.snapshot();
  g.combatScene("katana", [
    {type: "tank", x: s1.x + 2, y: s1.y, hp: 500, max: 500, speed: 0}
  ], [], 1);
  g.setShield(0);
  g.setInvulnerability(0);
  g.update(DT);
  assert.deepEqual(hurtCalls, ["heavy"], "18 點重創應觸發重傷音效");
});

test("V4.2 障礙物脫困：花天狗於神社右側、窄縫與 U 型死角皆能自然脫困，不穿牆、不瞬移、不降速", () => {
  const makeRealBlocked = (solids, bounds = {minX: 900, maxX: 1800}) => (x, y, r = 18, fx = x, fy = y) => {
    const left = Math.min(x, fx), right = Math.max(x, fx), top = Math.min(y, fy), bottom = Math.max(y, fy);
    if (bounds && (left - r < bounds.minX || right + r > bounds.maxX || top - r < bounds.minY || bottom + r > bounds.maxY)) return true;
    for (const s of solids) {
      const dx = Math.max(s.x0 - right, left - s.x1, 0);
      if (dx >= r) continue;
      const dy = Math.max(s.y0 - bottom, top - s.y1, 0);
      if (dy < r && Math.hypot(dx, dy) < r) return true;
    }
    return false;
  };

  // 1) Exact right-shrine pocket (36u corridor between shrine x1 and right rock boundary x=1800),
  //    plus a 6u ultra-narrow crack and a 260u deep 3-wall U-pocket.
  const scenarios = [
    {
      name: "神社右側 36u 夾道（玩家左上）",
      solids: [{x0: 1611.8 - 88, x1: 1611.8 + 88, y0: 975, y1: 1045}],
      bx: 1740, by: 960, px: 1400, py: 1120,
      escaped: e => e.x < 1525
    },
    {
      name: "神社正後方對峙（玩家正左）",
      solids: [{x0: 1597.7 - 88, x1: 1597.7 + 88, y0: 975, y1: 1045}],
      bx: 1735, by: 1010, px: 1380, py: 1010,
      escaped: e => e.x < 1515
    },
    {
      name: "建築邊角 6u 極窄夾縫",
      solids: [{x0: 1642 - 88, x1: 1642 + 88, y0: 975, y1: 1045}],
      bx: 1765, by: 1010, px: 1400, py: 1010,
      escaped: e => e.x < 1550
    },
    {
      name: "260u 深 U 型三面障礙死角",
      solids: [
        {x0: 1520, x1: 1700, y0: 960, y1: 1220},
        {x0: 1640, x1: 1800, y0: 900, y1: 955}
      ],
      bx: 1745, by: 1000, px: 1400, py: 920,
      escaped: e => e.x < 1520
    }
  ];

  for (const sc of scenarios) {
    const blocked = makeRealBlocked(sc.solids);
    const e = boss(sc.bx, sc.by, {attackCd: 99});
    const p = {x: sc.px, y: sc.py};
    let consecStuck = 0, maxConsecStuck = 0, maxStep = 0, maxSpd = 0, didEscape = false;
    let prev = {x: e.x, y: e.y};
    for (let i = 0; i < 360; i++) {
      T.step(e, p, DT, options(blocked, {now: i * DT, enemies: [e]}), {id: "ensoV4"}, () => assert.fail());
      assert.equal(blocked(e.x, e.y, 32), false, `${sc.name} 不得穿牆或落入障礙內部`);
      const stepD = Math.hypot(e.x - prev.x, e.y - prev.y);
      maxStep = Math.max(maxStep, stepD);
      maxSpd = Math.max(maxSpd, stepD / DT);
      if (stepD < 0.8) { consecStuck++; maxConsecStuck = Math.max(maxConsecStuck, consecStuck); }
      else consecStuck = 0;
      if (sc.escaped(e)) didEscape = true;
      prev = {x: e.x, y: e.y};
    }
    assert.equal(didEscape, true, `${sc.name} 必須能自然繞出障礙回到開闊區`);
    assert.ok(maxConsecStuck < 15, `${sc.name} 不得持續卡頓，實測最長連卡=${maxConsecStuck} 幀`);
    assert.ok(maxStep <= 6.5, `${sc.name} 不得無預警瞬移，實測單幀最大位移=${maxStep.toFixed(2)}`);
    assert.ok(maxSpd >= 300, `${sc.name} 不得降低高速移動規格，實測最高移速=${maxSpd.toFixed(1)}`);
  }
});

test("正式第三關第 4 波自動接入 V4，Boss Lab 無指定時仍為舊基準，封印及前波不啟用", () => {
  const {loadGame} = require("./helpers/game-runtime.cjs");
  const gameSource = ["dev-boss-trials", "game"].map(id => fs.readFileSync(path.join(root, "js/"+id+".js"), "utf8")).join("\n");
  for (const [search, expected] of [["", "ensoV4"], ["?dev=1&bossLab=configure", undefined]]) {
    const g = loadGame({gameSource, location:{hostname:"127.0.0.1",search}});
    g.startRun("sakura-pass");
    const p=g.snapshot();
    const real=boss(p.x+180,p.y,{attackCd:0,shield:false,v3Turn:3});
    g.combatScene("katana",[real],[],1);
    g.update(DT);
    const e=g.snapshot().enemies.find(x=>x.officialWaveBoss);
    assert.equal(e.trialMode,expected,search);
    if(expected) assert.equal(e.hazard?.kind,"v3PhantomTriad");
    for(const other of [{bossIndex:2,final:false},{shield:true,word:{jp:"test",zh:"test"}}]) {
      g.combatScene("katana",[{...real,...other}],[],1);
      g.update(DT);
      assert.equal(g.snapshot().enemies[0].trialMode,undefined);
    }
  }
});

test("V4 幻櫻分身專屬音效只在成功分身時發出一次，V3 維持原音", () => {
  for (const [id, cue] of [["enso", "sakuraCloneSplit"], ["ensoV4", "sakuraV4CloneSplit"]]) {
    const e = boss(1350, 760, {attackCd: 0, v3Turn: 3});
    const p = {x: 1350, y: 1020}, enemies = [e];
    const o = options(road(), {enemies, rng: () => .1});
    const start = T.step(e, p, DT, o, {id}, () => ({}));
    assert.equal(e.hazard?.kind, "v3PhantomTriad");
    assert.equal(enemies.length, 3);
    const isSplit = ev => ["sakuraCloneSplit", "sakuraV4CloneSplit"].includes(ev.sound);
    assert.deepEqual(start.events.filter(isSplit).map(ev => ev.sound), [cue]);
    for (let i=1; i<20; i++) {
      const r = T.step(e, p, DT, {...o, now: i*DT}, {id}, () => ({}));
      assert.equal(r.events.filter(isSplit).length, 0);
    }
  }
});

test("V4.2 分身防重疊與全招式高風險地形：神社右側施放幻櫻分身／短衝／疾風連影皆不卡死、不長時間重疊", () => {
  const {loadGame} = require("./helpers/game-runtime.cjs");
  const g = loadGame();
  const st = g.env.CONTENT.STAGES["sakura-pass"];
  const world = g.env.WORLD.createStageWorld(st, g.env.CONTENT, {spacingScaleY: 1.25});
  const makeWorldBlocked = (solids, bounds) => (x, y, r = 18, fx = x, fy = y) => {
    const left = Math.min(x, fx), right = Math.max(x, fx), top = Math.min(y, fy), bottom = Math.max(y, fy);
    if (bounds && (left - r < bounds.minX || right + r > bounds.maxX || top - r < bounds.minY || bottom + r > bounds.maxY)) return true;
    for (const s of solids) {
      const dx = Math.max(s.x0 - right, left - s.x1, 0);
      if (dx >= r) continue;
      const dy = Math.max(s.y0 - bottom, top - s.y1, 0);
      if (dy < r && Math.hypot(dx, dy) < r) return true;
    }
    return false;
  };

  // Test across real sakura-pass right-side shrines/houses (cy=2 tight 36u, cy=8 shrine 50u, cy=11 left shrine 53u).
  for (const cy of [1, 2, 8, 11]) {
    const chunk = world.getChunk(1, cy);
    const h = chunk.houses[0];
    const snap = world.update(1350, h.y, []);
    const blocked = makeWorldBlocked(snap.solids, snap.bounds);
    const solid = snap.solids.find(s => s.houseId === h.id);
    const rightSide = h.x > 1350;
    const bx = rightSide ? Math.min(1766, solid.x1 + 36) : Math.max(934, solid.x0 - 36);
    const by = h.y + 10;
    const px = rightSide ? h.x - 190 : h.x + 190;
    const py = h.y - 120;
    if (blocked(bx, by, 32) || blocked(px, py, 18)) continue;

    for (const mode of ["enso", "ensoV4"]) {
      const e = boss(bx, by, {hp: 400, max: 1000, attackCd: 0, v3Turn: 3});
      const p = {x: px, y: py}, enemies = [e];
      let walkConsec = 0, maxWalkConsec = 0, overlapConsec = 0, maxOverlapConsec = 0;
      let prev = {x: e.x, y: e.y};
      const seenKinds = new Set();
      for (let i = 0; i < 900; i++) {
        T.step(e, p, DT, options(blocked, {now: i * DT, enemies, rng: () => ((i * 31 + cy * 7) & 255) / 256}), {id: mode}, () => assert.fail());
        assert.equal(blocked(e.x, e.y, 32), false, `cy=${cy} ${mode} 本體不得穿牆`);
        if (e.hazard?.kind) seenKinds.add(e.hazard.kind);
        const stepD = Math.hypot(e.x - prev.x, e.y - prev.y);
        if (!e.hazard && stepD < 0.8) { walkConsec++; maxWalkConsec = Math.max(maxWalkConsec, walkConsec); }
        else walkConsec = 0;
        if (e.hazard?.kind === "v3PhantomTriad" && e.hazard.phase === "active") {
          const actors = e.hazard.actors;
          let frameMin = 999;
          for (let u = 0; u < 3; u++) {
            assert.equal(blocked(actors[u].x, actors[u].y, 32), false, `cy=${cy} ${mode} 分身不得穿牆`);
            for (let v = u + 1; v < 3; v++) frameMin = Math.min(frameMin, dist(actors[u], actors[v]));
          }
          if (frameMin < 64) { overlapConsec++; maxOverlapConsec = Math.max(maxOverlapConsec, overlapConsec); }
          else overlapConsec = 0;
        } else {
          overlapConsec = 0;
        }
        prev = {x: e.x, y: e.y};
      }
      assert.ok(maxWalkConsec < 15, `cy=${cy} ${mode} 全招式實戰步行不得卡死，實測連卡=${maxWalkConsec}`);
      assert.ok(maxOverlapConsec < 18, `cy=${cy} ${mode} 分身不得長時間重疊，實測重疊=${maxOverlapConsec} 幀`);
      assert.ok(seenKinds.has("v3GaleDash"), `cy=${cy} ${mode} 應正常施放疾風短衝`);
      if (mode === "ensoV4") assert.ok(seenKinds.has("v4PhantomChain"), `cy=${cy} V4 應正常施放疾風連影`);
    }
  }

  // Forced zero-distance overlap inside a 36u shrine alley must separate cleanly without wall clipping.
  const alleyBlocked = road([{x0: 1611.8 - 88, x1: 1611.8 + 88, y0: 975, y1: 1045}]);
  const eOv = boss(1400, 800, {attackCd: 0, v3Turn: 3});
  const enemiesOv = [eOv];
  T.step(eOv, {x: 1400, y: 950}, DT, options(alleyBlocked, {now: 0, enemies: enemiesOv, rng: () => 0.1}), {id: "ensoV4"}, () => assert.fail());
  assert.equal(eOv.hazard?.kind, "v3PhantomTriad");
  eOv.hazard.phase = "active"; eOv.hazard.t = 0; eOv.hazard.duration = 5.0;
  for (const a of eOv.hazard.actors) { a.x = 1745; a.y = 1010; }
  let sepFrame = -1, minAfter = 999;
  for (let i = 1; i <= 120; i++) {
    T.step(eOv, {x: 1400, y: 950}, DT, options(alleyBlocked, {now: i * DT, enemies: enemiesOv}), {id: "ensoV4"}, () => assert.fail());
    const actors = eOv.hazard.actors;
    let fm = 999;
    for (let u = 0; u < 3; u++) {
      assert.equal(alleyBlocked(actors[u].x, actors[u].y, 32), false, "分離過程不可穿牆");
      for (let v = u + 1; v < 3; v++) fm = Math.min(fm, dist(actors[u], actors[v]));
    }
    if (sepFrame < 0 && fm >= 70) sepFrame = i;
    if (i >= 35) minAfter = Math.min(minAfter, fm);
  }
  assert.ok(sepFrame > 0 && sepFrame <= 35, `強制重疊於窄巷內須在 0.6s 內分離，實測 ${sepFrame} 幀`);
  assert.ok(minAfter >= 64, `分離後不得再次重疊，實測最小距=${minAfter.toFixed(1)}`);
});

test("S3 W1–3 atlas on the floor matches real swept hits, clipped lanes and delayed marks", () => {
  const ai = require("../js/boss-sakura.js");
  const atlas = {naturalWidth:1024, naturalHeight:512};
  const window = {Image:class { constructor() { return atlas; } }};
  vm.runInNewContext(fs.readFileSync(path.join(root,"js/dev-boss-trials.js"),"utf8"), window);
  const draw = window.DEV_BOSS_TRIALS.drawSakuraWarning;
  const rows = [], sink = {Pass:{warning:2},sprite(owner,x,y,z,image,box,attr) {
    assert.equal(image, atlas);
    assert.equal(attr.pass, 2);
    assert.equal(attr.kind, "sakura-warning");
    rows.push({x,y,box,attr});
  }};
  const cells = key => rows.filter(({box}) => box.u*1024 === T.V4_CELLS[key].sx && box.v*512 === T.V4_CELLS[key].sy);
  const paint = e => {
    rows.length = 0;
    const prior = structuredClone(e);
    assert.equal(draw(e,null,sink),true);
    assert.deepEqual(e,prior);
  };
  const p = {x:1330,y:1000}, opts = options(road([{x0:1500,x1:1520,y0:930,y1:1070}]));
  for (let wave=0;wave<3;wave++) for (let turn=0;turn<3;turn++) {
    const e = boss(1100,1000-FOOT,{final:false,bossIndex:wave,_sakuraAttackStep:turn});
    assert.ok(ai.start(e,p,opts));
    const h = e.hazard, bloom = h.kind==="sakuraBloom", fan = h.kind==="sakuraFan";
    const r = bloom ? 92 : fan ? 35 : 64;
    paint(e);
    const outside = structuredClone(e);
    outside.bossIndex = 3;
    assert.equal(draw(outside,null,sink),false);
    if (bloom) {
      assert.deepEqual(cells("aoeRing").map(s=>[s.x,s.y]),h.marks.map(s=>[s.x,s.y]));
      assert.ok(cells("aoeRing").every(s=>Math.abs(s.box.dw*216/512-r)<1e-6));
    } else {
      const lengths = fan ? h.shots.map(s=>s.limit) : [h.length];
      assert.deepEqual(cells("laneBody").map(s=>s.box.dw), lengths);
      assert.ok(cells("laneBody").every(s=>Math.abs(s.box.dh*216/512-r)<1e-6));
      assert.equal(cells("laneCap").length, lengths.length*2);
      for (const [i,d] of lengths.entries()) {
        const a = fan ? h.shots[i].angle : h.angle, end = cells("laneCap")[2*i+1];
        assert.ok(Math.hypot(end.x-h.x-d*Math.cos(a),end.y-h.y-d*Math.sin(a))<1e-6);
      }
    }
    assert.equal(ai.step(e,p,h.duration,opts).hit,null);
    if (bloom) {
      for (const t of [0,.24,.48]) {
        const copy = structuredClone(e);
        copy.hazard.activeTime=t;
        paint(copy);
        assert.equal(cells("aoeRing").length,h.marks.filter(m=>m.delay>t).length);
      }
    } else assert.equal(draw(e,null,sink),false);
    for (const delta of [-.01,.01]) {
      const point = bloom ? {x:p.x+r+delta,y:p.y} : {x:1300,y:1000+r+delta};
      assert.equal(!!ai.step(structuredClone(e),point,.3,opts).hit,delta<0,h.kind);
    }
  }
  for (const [bossIndex,kind,type,r] of [[0,"guardianRoots","circle",62],[2,"guardianSpread","lane",29],
    [2,"guardianSweep","circle",288],[1,"princessFan","lane",24],[1,"princessReturn","lane",26],[1,"princessBlink","lane",24]]) {
    const e = {bossIndex,hazard:{kind,sakura:true,guardian:bossIndex!==1,princess:bossIndex===1,
      phase:"telegraph",duration:1,t:.4,shapes:[{x:100,y:125,type,r,angle:.5,length:180}]}};
    paint(e);
    assert.ok(Math.abs(rows[0].box.dh*216/512-r)<1e-6);
    const calls = [];
    const ctx = {globalAlpha:1,save(){},restore(){},translate(){},rotate(){},drawImage(...args){calls.push(args)}};
    assert.ok(draw(e,ctx,null));
    assert.equal(calls.length, rows.length);
    assert.ok(calls.every(a=>a[0]===atlas));
  }
});

test("classroom Tengu locks the new landing, hits separately and clears rain", () => {
  const cues = new Set();
  const env = { M7: { paint:{}, need(){} }, AUDIO:{ playOptionalCue(key){ cues.add(key); } } };
  env.window = env;
  vm.runInNewContext(fs.readFileSync(path.join(root, "js/boss-tengu-rain.js"),"utf8"), env);
  const e = boss(1300, 900, {v3Turn:4}), p = {x:1210,y:920};
  const h = e.hazard = env.TENGU_RAIN.build(e, p, {escapeBlocked:()=>false,bossVisualFootOffsetY:FOOT});
  assert.equal(h.waves.length, 3);
  assert.equal(h.marks.length, 78);
  assert.equal(h.spinR, 276);
  p.x += 130;
  const hits = [];
  for (let i=0; i<900 && e.hazard; i++) {
    const out={events:[]};
    env.TENGU_RAIN.step(e,h,p,DT,out);
    if (out.hit && ["v4FeatherRainLand","r5SkyCut"].includes(out.hit.kind))
      hits.push([out.hit.kind, out.hit.damage, i]);
  }
  assert.equal(h.land.x,p.x);
  assert.deepEqual(hits.map(hit=>hit.slice(0,2)), [["v4FeatherRainLand",7],["r5SkyCut",8]]);
  assert.equal(hits[1][2]-hits[0][2], Math.ceil(h.braceDur/DT)+Math.ceil(h.windDur/DT));
  assert.equal(cues.size,8);
  assert.equal(e.hazard,undefined);
  assert.equal(e.invulnerable,undefined);
});
