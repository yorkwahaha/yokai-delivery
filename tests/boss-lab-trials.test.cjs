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

test("候選只在 Boss Lab 載入；正式入口不下載也不接線，現行基準保留供比較", () => {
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
    const location = new URL(url), window = {DEV_MODE: gate};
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
