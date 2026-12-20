'use strict';
// R3-A2 S4 narrow slice: W1/W3 bamboo-boar under DEV bossMiniCandidate (v2 signature),
// plus W2 identity, gate-off and final parity at the shipped bamboo layer.
// Imports actual canonical modules only; no game.js closure is loaded.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const world = { URLSearchParams };
world.window = world;
world.globalThis = world;
vm.createContext(world);
for (const name of ['game-combat-math', 'boss-roster-trial', 'boss-sakura', 'bamboo-combat', 'boss-ai', 'c3a-v2-signature']) {
  const file = path.join(ROOT, 'js', name + '.js');
  vm.runInContext(fs.readFileSync(file, 'utf8'), world, { filename: file });
}
// boss-ai is an IIFE that captures root=world; bamboo-combat uses window.BOSS_AI.
// Signature is exported on world.C3A_V2_SIGNATURE and module.exports inside vm is undefined-safe.

const STAGE = 'bamboo-maze';
const DT = 0.01;
const WALK = 230; // no shoes: b.spd=0 base; walkingExit also caps at 230 internally
const REACTION = 0.14;

// Options a bossMiniCandidate boss receives in game.js (oniVersionFor -> "v2"):
// c3aCandidate = bossVersion==="v2", c3aBossVersion="v2", bossMiniCandidate=true.
// bossMechanics=false here isolates the mini/signature layer: the S4 mechanics
// demon owns only the final boss (bossIndex 3), never W1-W3.
function miniOpts(extra = {}) {
  return {
    stageId: STAGE, c3aCandidate: true, c3aBossVersion: 'v2', bossMiniCandidate: true,
    bambooC3a: true, bossMechanics: false,
    blocked: () => false, escapeBlocked: () => false,
    playerWalkSpeed: WALK, speed: 58, ...extra,
  };
}
function gateOffOpts(extra = {}) {
  return {
    stageId: STAGE, c3aCandidate: false, c3aBossVersion: 'baseline', bossMiniCandidate: false,
    bambooC3a: true, bossMechanics: false,
    blocked: () => false, escapeBlocked: () => false,
    playerWalkSpeed: WALK, speed: 58, ...extra,
  };
}

function fight(index, opts, fields = {}) {
  const roster = world.BOSS_ROSTER_TRIAL.wave(STAGE, index);
  assert.ok(roster, `roster wave ${index}`);
  const boss = {
    type: 'boss', stageId: STAGE, bossIndex: index, trialBoss: roster,
    officialWaveBoss: true, final: index === 3, gatekeeper: index === 2,
    x: 0, y: 0, hp: 100, max: 100, speed: index === 2 ? 70 : 58, attackCd: 0, ...fields,
  };
  const player = { x: 160, y: 0 };
  const tick = (dt = DT) => world.BOSS_AI.step(boss, player, dt, opts);
  return { boss, player, opts, tick, roster };
}

// distance from point to a lane segment (test-side geometry for choosing a walking target)
function segDist(q, lane) {
  const ex = lane.endX, ey = lane.endY;
  const dx = ex - lane.x, dy = ey - lane.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((q.x - lane.x) * dx + (q.y - lane.y) * dy) / len2)) : 0;
  return Math.hypot(q.x - (lane.x + dx * t), q.y - (lane.y + dy * t));
}
function outsideFromSnapshot(snap) {
  return q =>
    !snap.marks.some(m => Math.hypot(q.x - m.x, q.y - m.y) <= m.r + 12) &&
    !snap.lanes.some(l => segDist(q, l) <= l.r + 12) &&
    !snap.shapes.some(m => Math.hypot(q.x - m.x, q.y - m.y) <= m.r + 12);
}

// Run one full signature cast. mode: 'stay' | 'walk' (walk to canonical walkingExit
// target at 230 u/s after 0.14s reaction, no dash, no teleport).
function runCast(f, mode) {
  const hits = [];
  const beats = [];       // {index,title,type,warning,duration}
  const bossAtBeatEnd = [];
  let finished = false;
  let started = false;
  let target = null;
  let beatKey = null;
  let beatElapsed = 0;
  let prevIndex = -1;
  for (let frame = 0; frame < 2000 && !finished; frame++) {
    const h = f.boss.hazard;
    if (h && h.kind === 'c3aSignature') {
      const key = h.index + ':' + h.moves[h.index].type;
      if (key !== beatKey) {
        beatKey = key;
        beatElapsed = 0;
        prevIndex = h.index;
        beats.push({
          index: h.index, title: h.moves[h.index].title, type: h.moves[h.index].type,
          warning: h.moves[h.index].warning, duration: h.duration, damage: h.moves[h.index].damage,
        });
        if (mode === 'walk' && h.phase === 'telegraph') {
          const snap = {
            lanes: (h.lanes || []).map(l => ({ ...l })),
            marks: (h.marks || []).map(m => ({ ...m })),
            shapes: (h.shapes || []).map(s => ({ ...s })),
          };
          const exit = world.BOSS_AI.walkingExit(
            { x: f.player.x, y: f.player.y }, f.opts,
            h.moves[h.index].warning, h.moves[h.index].warning + 0.25,
            [outsideFromSnapshot(snap)]);
          assert.ok(exit, `canonical walkingExit exists for ${h.moves[h.index].title}`);
          assert.ok(exit.warning <= h.moves[h.index].warning + 0.25 + 1e-9);
          // the telegraph the player actually sees must cover the escape time
          assert.ok(h.duration >= exit.warning - 1e-9,
            `${h.moves[h.index].title} telegraph ${h.duration} < escape ${exit.warning}`);
          target = { x: exit.x, y: exit.y };
        } else {
          target = null;
        }
      } else if (h.index !== prevIndex) {
        prevIndex = h.index;
      }
      if (h.phase === 'telegraph') beatElapsed += DT;
      if (mode === 'walk' && target && h.phase === 'telegraph' && beatElapsed > REACTION) {
        const dx = target.x - f.player.x, dy = target.y - f.player.y;
        const d = Math.hypot(dx, dy);
        if (d > 0) {
          const step = Math.min(d, WALK * DT);
          f.player.x += dx / d * step;
          f.player.y += dy / d * step;
        }
      }
    }
    const beforePhase = f.boss.hazard?.phase;
    const beforeIndex = f.boss.hazard?.index;
    const r = f.tick();
    if (r.started) started = true;
    if (r.hit) hits.push({ kind: r.hit.kind, damage: r.hit.damage });
    const h2 = f.boss.hazard;
    if (beforePhase === 'recovery' && (!h2 || h2.index !== beforeIndex || h2.phase === 'telegraph')) {
      bossAtBeatEnd.push({ x: f.boss.x, y: f.boss.y });
    }
    if (r.finished) finished = true;
  }
  assert.ok(finished, 'cast finished');
  return { hits, beats, started, bossAtBeatEnd };
}

test('S4 mini identities: roster wave order and trialBoss ids', () => {
  const ids = [0, 1, 2, 3].map(i => world.BOSS_ROSTER_TRIAL.wave(STAGE, i).id);
  assert.deepEqual(ids, ['bamboo-boar', 'ink-bamboo-witch', 'bamboo-boar', 'bamboo-warden']);
  assert.equal(world.BOSS_ROSTER_TRIAL.wave(STAGE, 0), world.BOSS_ROSTER_TRIAL.wave(STAGE, 2),
    'W3 returns the same roster entry as W1 (gatekeeper return)');
  assert.deepEqual([...world.BOSS_ROSTER_TRIAL.wave(STAGE, 0).attacks], ['bambooShoots', 'bambooCut']);
  assert.deepEqual([...world.BOSS_ROSTER_TRIAL.wave(STAGE, 1).attacks], ['bambooCut', 'bambooShoots', 'bambooCut']);
  // signature media ids per wave index (S4: boar, princess(alias), boar, final null)
  assert.deepEqual([...world.C3A_V2_SIGNATURE.mediaForStage(STAGE)],
    ['c3a-v2-bamboo-boar', 'c3a-v2-bamboo-princess', 'c3a-v2-bamboo-boar', null]);
});

for (const [wave, titles, types, damages] of [
  [0, ['踏竹破陣', '蹄印爆筍'], ['body-rush', 'root-field'], [18, 15]],
  [2, ['竹牆側合', '破縫衝撞'], ['pincer', 'body-rush'], [17, 18]],
]) {
  test(`W${wave + 1} boar mini cast: walking escape avoids all hits, stationary is hit once per beat`, () => {
    // walking escape (no shoes, no dash: 230 cap, 0.14 reaction)
    const fw = fight(wave, miniOpts());
    const esc = runCast(fw, 'walk');
    assert.deepEqual(esc.beats.map(b => b.title), titles);
    assert.deepEqual(esc.beats.map(b => b.type), types);
    assert.deepEqual(esc.beats.map(b => b.damage), damages);
    assert.deepEqual(esc.hits, [], 'walked out of every telegraphed beat');
    // cleanup after finish
    assert.equal(fw.boss.hazard, undefined);
    assert.equal(fw.boss.attackCd, 2.3);
    assert.equal(fw.boss.slamT, 0);

    // stationary: actual hit on failure to move, exactly once per beat
    const fs2 = fight(wave, miniOpts());
    const stay = runCast(fs2, 'stay');
    assert.deepEqual(stay.beats.map(b => b.type), types);
    assert.deepEqual(stay.hits, types.map((t, i) => ({ kind: t, damage: damages[i] })));
    assert.equal(fs2.boss.hazard, undefined);
    assert.equal(fs2.boss.attackCd, 2.3);
  });
}

test('W1/W3 boar differentiation: beat order, boss dash displacement, same art id', () => {
  const w1 = fight(0, miniOpts());
  const r1 = runCast(w1, 'stay');
  const w3 = fight(2, miniOpts());
  const r3 = runCast(w3, 'stay');
  assert.equal(r1.beats[0].type, 'body-rush');   // W1 opens with the dash
  assert.equal(r3.beats[0].type, 'pincer');      // W3 opens with flank pincer
  assert.equal(r1.beats[1].type, 'root-field');
  assert.equal(r3.beats[1].type, 'body-rush');   // W3 dash is the finisher beat
  // boss displacement over the whole cast (stay mode): both dash 288 from origin along +x
  assert.ok(Math.abs(w1.boss.x - 288) < 0.01 && Math.abs(w1.boss.y) < 0.01, `W1 boss end ${w1.boss.x},${w1.boss.y}`);
  assert.ok(Math.abs(w3.boss.x - 288) < 0.01 && Math.abs(w3.boss.y) < 0.01, `W3 boss end ${w3.boss.x},${w3.boss.y}`);
  // half HP does not change boar move list (no halfCombos entry for bamboo-boar)
  const w1Half = fight(0, miniOpts(), { hp: 50 });
  assert.deepEqual(runCast(w1Half, 'stay').beats.map(b => b.type), ['body-rush', 'root-field']);
  const w3Half = fight(2, miniOpts(), { hp: 50 });
  assert.deepEqual(runCast(w3Half, 'stay').beats.map(b => b.type), ['pincer', 'body-rush']);
});

test('W2 mini differentiation: ink-gate (not signature), stationary seam hit, cleanup', () => {
  const f = fight(1, miniOpts());
  assert.equal(f.tick().started, true);
  const h = f.boss.hazard;
  assert.equal(h.kind, 'bambooCut');
  assert.equal(h.inkGate, true);
  assert.equal(h.zones.length, 2);
  assert.ok(h.seam, 'seam lane follows the gate');
  assert.equal(h.c3aV2Art, 'c3a-v2-bamboo-princess');
  // stand on the seam: the closing lane locks the player's current spot and hits
  f.player.y = h.seam.y;
  let hit = null; let finished = false;
  for (let i = 0; i < 2000 && !finished; i++) {
    const r = f.tick();
    if (r.hit && !hit) hit = r.hit;
    if (r.finished) finished = true;
  }
  assert.ok(finished);
  assert.equal(hit?.damage, 16);
  assert.equal(f.boss.hazard, undefined);
  assert.equal(f.boss.attackCd, 1.75);
});

test('gate-off parity: mini off falls back to shipped bamboo casts for W1/W3', () => {
  // W1/W3 shipped first cast is bambooShoots (roster attacks[0]), no signature art
  for (const wave of [0, 2]) {
    const f = fight(wave, gateOffOpts());
    assert.equal(f.tick().started, true);
    assert.equal(f.boss.hazard.kind, 'bambooShoots');
    assert.equal(f.boss.hazard.c3aV2Art, undefined);
    assert.equal(f.boss.hazard.remaining, 0.34);
    assert.equal(f.boss.hazard.zones[0].rx, 50);
  }
  // clone/summon exclusion mirrors officialCandidate: signature declines, shipped owns cast
  for (const fields of [{ isClone: true }, { isSummon: true }, { officialWaveBoss: false }]) {
    const f = fight(0, miniOpts(), fields);
    f.tick();
    assert.equal(f.boss.hazard.kind, 'bambooShoots');
    assert.equal(f.boss.hazard.c3aV2Art, undefined);
  }
  // enclosed terrain (no walking exit) suppresses the mini signature cast entirely
  const boxed = fight(0, miniOpts({ escapeBlocked: () => true }));
  assert.equal(boxed.tick().started, false);
  assert.equal(boxed.boss.hazard, undefined);
  assert.ok(boxed.boss.attackCd > 0);
});

function finalTrace(opts, fields) {
  const f = fight(3, opts, fields);
  const trace = [];
  let finished = false;
  for (let i = 0; i < 4000 && !finished; i++) {
    const r = f.tick();
    const h = f.boss.hazard;
    if (h) trace.push(JSON.stringify([h.kind, h.phase, h.strike, h.zones, h.remaining, f.boss.x, f.boss.y, r.hit]));
    if (r.finished) finished = true;
  }
  assert.ok(finished, 'final cast finished');
  assert.equal(f.boss.hazard, undefined);
  return trace;
}

test('cleanup on death mid-cast clears the signature hazard', () => {
  const f = fight(0, miniOpts());
  assert.equal(f.tick().started, true);
  assert.equal(f.boss.hazard.kind, 'c3aSignature');
  f.boss.hp = 0;
  f.tick();
  assert.equal(f.boss.hazard, undefined);
});

test('final (W4) parity: mini v2 options do not change shipped bamboo final trace', () => {
  for (const hp of [100, 50]) for (const bambooAttack of [0, 1]) {
    const fields = { hp, bambooAttack };
    assert.deepEqual(finalTrace(miniOpts(), fields), finalTrace(gateOffOpts(), fields),
      `hp=${hp} bambooAttack=${bambooAttack}`);
  }
});
