'use strict';
// R3-A2 S5 narrow slice: hyakki-kyoto W1-W3 under DEV bossMiniCandidate (v2),
// plus gate-off fallback and final (non-mini) parity at the kyoto layers.
// Actual canonical modules only; no game.js closure is loaded.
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
for (const name of ['game-combat-math', 'boss-roster-trial', 'kyoto-scene-art', 'kyoto-procession', 'boss-ai', 'c3a-v2-signature']) {
  const file = path.join(ROOT, 'js', name + '.js');
  vm.runInContext(fs.readFileSync(file, 'utf8'), world, { filename: file });
}

const STAGE = 'hyakki-kyoto';
const DT = 0.01;
const WALK = 230; // no shoes: playerWalkSpeed capped at 230 in canonical walkingExit
const REACTION = 0.14;
const J = v => JSON.stringify(v); // vm-realm arrays fail deepStrictEqual prototypes; compare serialized

// Options a bossMiniCandidate boss receives in game.js (oniVersionFor -> "v2",
// game.js:1052-1055/7722-7724): c3aCandidate=true, c3aBossVersion="v2", bossMiniCandidate=true.
// bossMechanics=false isolates the mini layer (mechanics owns no S5 mini here).
function miniOpts(extra = {}) {
  return {
    stageId: STAGE, c3aCandidate: true, c3aBossVersion: 'v2', bossMiniCandidate: true,
    bossMechanics: false, blocked: () => false, escapeBlocked: () => false,
    playerWalkSpeed: WALK, ...extra,
  };
}
function gateOffOpts(extra = {}) {
  return {
    stageId: STAGE, c3aCandidate: false, c3aBossVersion: 'baseline', bossMiniCandidate: false,
    bossMechanics: false, blocked: () => false, escapeBlocked: () => false,
    playerWalkSpeed: WALK, ...extra,
  };
}

// Actual trialBoss identity in game.js (game.js:2596):
// KYOTO_SCENE_ART.bossWave(waveIndex) ?? BOSS_ROSTER_TRIAL.wave(stage,waveIndex).
// For hyakki-kyoto the scene-art roster wins; the trial roster has no entry.
function fight(index, opts, fields = {}) {
  const trialBoss = world.KYOTO_SCENE_ART.bossWave(index) ??
    world.BOSS_ROSTER_TRIAL.wave(STAGE, index);
  assert.ok(trialBoss, `trialBoss wave ${index}`);
  const boss = {
    type: 'boss', stageId: STAGE, bossIndex: index, trialBoss,
    officialWaveBoss: true, final: index === 3, gatekeeper: index === 2,
    x: 0, y: 0, hp: 100, max: 100, speed: 58, attackCd: 0, ...fields,
  };
  const player = { x: 160, y: 0 };
  const tick = (dt = DT) => world.BOSS_AI.step(boss, player, dt, opts);
  return { boss, player, opts, tick, trialBoss };
}

function segDist(q, lane) {
  const dx = lane.endX - lane.x, dy = lane.endY - lane.y;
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

// S4-style signature cast runner. mode 'walk': canonical walkingExit target per
// beat, straight walk at 230 u/s after 0.14s reaction (no dash/teleport).
function runSignatureCast(f, mode) {
  const hits = []; const beats = [];
  let finished = false; let target = null; let beatKey = null; let beatElapsed = 0;
  for (let frame = 0; frame < 4000 && !finished; frame++) {
    const h = f.boss.hazard;
    if (h && h.kind === 'c3aSignature') {
      const key = h.index + ':' + h.moves[h.index].type;
      if (key !== beatKey) {
        beatKey = key; beatElapsed = 0;
        const move = h.moves[h.index];
        beats.push({
          index: h.index, title: move.title, type: move.type, warning: move.warning,
          duration: h.duration, damage: move.damage,
          lanes: (h.lanes || []).map(l => ({ ...l })),
        });
        if (mode === 'walk' && h.phase === 'telegraph') {
          const snap = {
            lanes: (h.lanes || []).map(l => ({ ...l })),
            marks: (h.marks || []).map(m => ({ ...m })),
            shapes: (h.shapes || []).map(s => ({ ...s })),
          };
          const exit = world.BOSS_AI.walkingExit(
            { x: f.player.x, y: f.player.y }, f.opts,
            move.warning, move.warning + 0.25, [outsideFromSnapshot(snap)]);
          assert.ok(exit, `canonical walkingExit exists for ${move.title}`);
          assert.ok(h.duration >= exit.warning - 1e-9,
            `${move.title} telegraph ${h.duration} < escape ${exit.warning}`);
          target = { x: exit.x, y: exit.y };
        } else target = null;
      }
      if (h.phase === 'telegraph') beatElapsed += DT;
      if (mode === 'walk' && target && h.phase === 'telegraph' && beatElapsed > REACTION) {
        const dx = target.x - f.player.x, dy = target.y - f.player.y;
        const d = Math.hypot(dx, dy);
        if (d > 0) {
          const step = Math.min(d, WALK * DT);
          f.player.x += dx / d * step; f.player.y += dy / d * step;
        }
      }
    }
    const r = f.tick();
    if (r?.hit) hits.push({ kind: r.hit.kind, damage: r.hit.damage });
    if (r?.finished) finished = true;
  }
  assert.ok(finished, 'signature cast finished');
  return { hits, beats };
}

// Native kyotoCrossing cast runner (W1 drum echo / gate-off lanes).
// Canonical escape margin for rects is playerRadius+4 (boss-ai lockWalkingRect;
// kyoto echo exit uses 22 = 18+4).
function runKyotoCast(f, mode) {
  const hits = []; const beats = [];
  let finished = false; let target = null; let beatKey = null; let beatElapsed = 0;
  for (let frame = 0; frame < 4000 && !finished; frame++) {
    const h = f.boss.hazard;
    if (h && h.kind === 'kyotoCrossing') {
      const key = h.index;
      if (key !== beatKey) {
        beatKey = key; beatElapsed = 0;
        const lane = h.lanes[h.index];
        const zones = (lane.zones || [lane]).map(z => ({ ...z }));
        beats.push({
          index: h.index, warning: lane.warning, damage: lane.damage ?? 15,
          drumEcho: !!lane.drumEcho, sync: !!lane.sync,
          zones: zones.map(z => ({ x: z.x, y: z.y, rx: z.rx, ry: z.ry })),
          remainingAtBeat: h.remaining,
        });
        if (mode === 'walk' && h.phase === 'telegraph') {
          const outside = q => zones.every(z =>
            !world.BOSS_AI.rectTouchesDisk(z, q, (z.playerRadius || 0) + 4));
          const exit = world.BOSS_AI.walkingExit(
            { x: f.player.x, y: f.player.y }, f.opts,
            lane.warning, lane.warning + 0.25, [outside]);
          assert.ok(exit, `canonical walkingExit exists for kyoto lane ${h.index}`);
          assert.ok(h.remaining >= exit.warning - 1e-9,
            `kyoto lane ${h.index} telegraph ${h.remaining} < escape ${exit.warning}`);
          target = { x: exit.x, y: exit.y };
        } else target = null;
      }
      if (h.phase === 'telegraph') beatElapsed += DT;
      if (mode === 'walk' && target && h.phase === 'telegraph' && beatElapsed > REACTION) {
        const dx = target.x - f.player.x, dy = target.y - f.player.y;
        const d = Math.hypot(dx, dy);
        if (d > 0) {
          const step = Math.min(d, WALK * DT);
          f.player.x += dx / d * step; f.player.y += dy / d * step;
        }
      }
    }
    const r = f.tick();
    if (r?.hit) hits.push({ kind: r.hit.kind, damage: r.hit.damage });
    if (r?.finished) finished = true;
  }
  assert.ok(finished, 'kyoto cast finished');
  return { hits, beats };
}
function runToFinish(f) {
  const hits = []; let finished = false;
  for (let i = 0; i < 4000 && !finished; i++) {
    const r = f.tick();
    if (r?.hit) hits.push({ kind: r.hit.kind, damage: r.hit.damage });
    if (r?.finished) finished = true;
  }
  assert.ok(finished, 'cast finished');
  return hits;
}

test('S5 mini identities: scene-art bossWave roster, trial roster null, media ids', () => {
  assert.deepEqual([0, 1, 2, 3].map(i => world.KYOTO_SCENE_ART.bossWave(i).id),
    ['kyoto-taiko-warden', 'kyoto-brocade-puppeteer', 'kyoto-crossroads-boss', 'kyoto-procession-marshal']);
  // BOSS_ROSTER_TRIAL has no hyakki-kyoto entry (game.js:2596 fallback only)
  assert.deepEqual([0, 1, 2, 3].map(i => world.BOSS_ROSTER_TRIAL.wave(STAGE, i)), [null, null, null, null]);
  assert.deepEqual([...world.C3A_V2_SIGNATURE.mediaForStage(STAGE)],
    ['c3a-v2-drum-warden', 'c3a-v2-brocade-dancer', 'c3a-v2-crossroads-oni', 'c3a-v2-shuten-doji']);
});

test('W1 drum echo (native kyotoCrossing): walking dodge avoids all, cleanup, half-HP same beats', () => {
  const fw = fight(0, miniOpts());
  const esc = runKyotoCast(fw, 'walk');
  assert.deepEqual(esc.hits, [], 'walked out of drum + echo at 230 u/s');
  assert.equal(esc.beats.length, 2);
  assert.equal(esc.beats[0].drumEcho, true);
  assert.equal(esc.beats[0].damage, 15);
  assert.equal(J(esc.beats[0].zones), J([{ x: 160, y: 0, rx: 56, ry: 56 }]));
  assert.equal(esc.beats[1].sync, true);
  assert.equal(esc.beats[1].damage, 15);
  assert.equal(esc.beats[1].zones.length, 4);
  assert.equal(J(esc.beats[1].zones.map(z => [z.x - 160, z.y - 0, z.rx, z.ry])),
    J([[134, 0, 78, 26], [-134, 0, 78, 26], [0, 134, 26, 78], [0, -134, 26, 78]]));
  assert.equal(fw.boss.hazard, undefined);
  assert.equal(fw.boss.attackCd, 1.45);

  // hazard-level identity at cast start (fresh fight, art tag on native hazard)
  const f0 = fight(0, miniOpts());
  assert.equal(f0.tick().started, true);
  assert.equal(f0.boss.hazard.kind, 'kyotoCrossing');
  assert.equal(f0.boss.hazard.c3aV2Art, 'c3a-v2-drum-warden');
  assert.equal(f0.boss.hazard.lanes[0].drumEcho, true);

  // half HP: drum branch ignores halfHp -> same two beats, same damages
  const fh = fight(0, miniOpts(), { hp: 50 });
  const half = runKyotoCast(fh, 'stay');
  assert.deepEqual(half.beats.map(b => [b.drumEcho, b.damage, b.zones.length]),
    [[true, 15, 1], [false, 15, 4]]);
});

test('W1 stationary: hit once by drum beat only (echo ring leaves centre safe by design)', () => {
  const f = fight(0, miniOpts());
  const stay = runKyotoCast(f, 'stay');
  assert.deepEqual(stay.hits, [{ kind: 'kyotoCrossing', damage: 15 }]);
  assert.equal(f.boss.hazard, undefined);
  assert.equal(f.boss.attackCd, 1.45);
});

test('W2 shifting-rail signature: walking dodge, stationary-at-lockpoint safe (rails offset)', () => {
  const fw = fight(1, miniOpts());
  const esc = runSignatureCast(fw, 'walk');
  assert.deepEqual(esc.beats.map(b => [b.title, b.type, b.damage]),
    [['錦幡過街', 'shifting-rail', 16]]);
  assert.equal(esc.beats[0].lanes.length, 2);
  assert.deepEqual(esc.hits, [], 'walked out at 230 u/s');
  assert.equal(fw.boss.hazard, undefined);
  assert.equal(fw.boss.slamT, 0);
  assert.equal(fw.boss.attackCd, 2.3);

  // Stationary at the lock point: both rail centre-lines pass ~61.6u from the
  // player with r=32 heads, so no hit. Characterized, not asserted as a hit.
  const fs2 = fight(1, miniOpts());
  const stay = runSignatureCast(fs2, 'stay');
  assert.deepEqual(stay.hits, []);
  const minLaneDist = Math.min(...stay.beats[0].lanes.map(l => segDist({ x: 160, y: 0 }, l)));
  assert.ok(minLaneDist > 32 + 12, `stationary point ${minLaneDist.toFixed(1)}u from nearest rail centre-line`);
  assert.equal(fs2.boss.hazard, undefined);
  assert.equal(fs2.boss.attackCd, 2.3);
});

test('W3 crosswind/cracks signature: walking dodge avoids all, stationary hit once per beat, half-HP same', () => {
  const fw = fight(2, miniOpts());
  const esc = runSignatureCast(fw, 'walk');
  assert.deepEqual(esc.beats.map(b => [b.title, b.type, b.damage]),
    [['對街返煞', 'crosswind', 17], ['街角裂印', 'cracks', 18]]);
  assert.deepEqual(esc.hits, [], 'walked out of every telegraphed beat at 230 u/s');
  assert.equal(fw.boss.hazard, undefined);
  assert.equal(fw.boss.attackCd, 2.3);

  const fs2 = fight(2, miniOpts());
  const stay = runSignatureCast(fs2, 'stay');
  assert.deepEqual(stay.hits, [
    { kind: 'crosswind', damage: 17 }, { kind: 'cracks', damage: 18 }]);

  const fh = fight(2, miniOpts(), { hp: 50 });
  assert.deepEqual(runSignatureCast(fh, 'stay').beats.map(b => b.type), ['crosswind', 'cracks']);
  const fw2h = fight(1, miniOpts(), { hp: 50 });
  assert.deepEqual(runSignatureCast(fw2h, 'stay').beats.map(b => b.type), ['shifting-rail']);
});

test('gate-off parity: shipped kyotoCrossing shapes for W1/W2/W3, no signature art', () => {
  // W1 gate-off: two sequential street lanes, second shifted (72,72) from lock point
  const f1 = fight(0, gateOffOpts());
  assert.equal(f1.tick().started, true);
  assert.equal(f1.boss.hazard.kind, 'kyotoCrossing');
  assert.equal(f1.boss.hazard.c3aV2Art, undefined);
  assert.equal(f1.boss.hazard.lanes.length, 2);
  assert.equal(J(f1.boss.hazard.lanes.map(l => [l.x, l.y, l.rx, l.ry, l.warning, l.damage])),
    J([[160, 0, 150, 34, 1.08, 15], [232, 72, 150, 34, 0.80, 15]]));
  assert.deepEqual(runToFinish(f1), [{ kind: 'kyotoCrossing', damage: 15 }]);
  assert.equal(f1.boss.hazard, undefined);
  assert.equal(f1.boss.attackCd, 1.45);

  // W2 gate-off: sync twin parallel bands, middle corridor left open
  const f2 = fight(1, gateOffOpts());
  assert.equal(f2.tick().started, true);
  assert.equal(f2.boss.hazard.kind, 'kyotoCrossing');
  assert.equal(f2.boss.hazard.c3aV2Art, undefined);
  const lane2 = f2.boss.hazard.lanes[0];
  assert.equal(lane2.sync, true);
  assert.equal(J(lane2.zones.map(z => [z.x, z.y, z.rx, z.ry])), J([[160, 0, 148, 28], [160, 116, 148, 28]]));
  assert.equal(lane2.warning, 1.08);
  assert.equal(lane2.damage, 15);
  assert.deepEqual(runToFinish(f2), [{ kind: 'kyotoCrossing', damage: 15 }]);

  // W3 gate-off: sync cross (horizontal + vertical bands in one lane)
  const f3 = fight(2, gateOffOpts());
  assert.equal(f3.tick().started, true);
  assert.equal(f3.boss.hazard.kind, 'kyotoCrossing');
  assert.equal(f3.boss.hazard.c3aV2Art, undefined);
  const lane3 = f3.boss.hazard.lanes[0];
  assert.equal(lane3.sync, true);
  assert.equal(J(lane3.zones.map(z => [z.rx, z.ry])), J([[150, 34], [34, 150]]));
  assert.equal(lane3.warning, 1.12);
  assert.deepEqual(runToFinish(f3), [{ kind: 'kyotoCrossing', damage: 16 }]);
  assert.equal(f3.boss.hazard, undefined);
});

test('exclusions: clone/summon/non-official decline candidate paths; enclosed terrain suppresses casts', () => {
  // clone W1 -> drum branch requires officialCandidate -> plain 2-lane native
  const c1 = fight(0, miniOpts(), { isClone: true });
  c1.tick();
  assert.equal(c1.boss.hazard.kind, 'kyotoCrossing');
  assert.equal(c1.boss.hazard.lanes.length, 2);
  assert.equal(c1.boss.hazard.lanes[0].drumEcho, undefined);
  assert.equal(c1.boss.hazard.c3aV2Art, undefined);
  // summon W2 -> signature declines, native brocade sync lane owns the cast
  const c2 = fight(1, miniOpts(), { isSummon: true });
  c2.tick();
  assert.equal(c2.boss.hazard.kind, 'kyotoCrossing');
  assert.equal(c2.boss.hazard.lanes[0].sync, true);
  // non-official W3 -> signature declines, gatekeeper split requires official -> sync cross
  const c3 = fight(2, miniOpts(), { officialWaveBoss: false });
  c3.tick();
  assert.equal(c3.boss.hazard.kind, 'kyotoCrossing');
  assert.equal(c3.boss.hazard.lanes[0].sync, true);
  assert.equal(c3.boss.hazard.lanes.length, 1);

  // enclosed: signature casts suppressed at load (W2/W3), drum suppressed at lock (W1)
  for (const wave of [1, 2]) {
    const f = fight(wave, miniOpts({ escapeBlocked: () => true }));
    const r = f.tick();
    assert.equal(r.started, false);
    assert.equal(f.boss.hazard, undefined);
    assert.equal(f.boss.attackCd, 1.25);
  }
  const boxed = fight(0, miniOpts({ escapeBlocked: () => true }));
  assert.equal(boxed.tick().started, false);
  assert.equal(boxed.boss.hazard, undefined);
  assert.equal(boxed.boss.attackCd, 1.45);
});

test('cleanup on death mid-cast clears native and signature hazards', () => {
  const f1 = fight(0, miniOpts());
  assert.equal(f1.tick().started, true);
  assert.equal(f1.boss.hazard.kind, 'kyotoCrossing');
  f1.boss.hp = 0;
  f1.tick();
  assert.equal(f1.boss.hazard, undefined);

  const f3 = fight(2, miniOpts());
  assert.equal(f3.tick().started, true);
  assert.equal(f3.boss.hazard.kind, 'c3aSignature');
  f3.boss.hp = 0;
  f3.tick();
  assert.equal(f3.boss.hazard, undefined);
});

function finalTrace(opts, fields) {
  const f = fight(3, opts, fields);
  const trace = [];
  let finished = false;
  for (let i = 0; i < 6000 && !finished; i++) {
    const r = f.tick();
    const h = f.boss.hazard;
    if (h) trace.push(JSON.stringify([h.kind, h.phase, h.index, h.remaining, h.lanes, f.boss.x, f.boss.y, r.hit]));
    if (r?.finished) finished = true;
  }
  assert.ok(finished, 'final cast finished');
  assert.equal(f.boss.hazard, undefined);
  return { trace, attackCd: f.boss.attackCd, hp: fields.hp };
}

test('final (W4) parity: bossMiniCandidate flag alone does not change native trace at full/half HP', () => {
  // game.js gives the final boss non-v2 options under the mini duel because
  // isMiniBossCandidate requires !e.final (game.js:1052-1055). The flag alone
  // must be inert: gate-off opts vs gate-off + bossMiniCandidate=true.
  const flagOnly = gateOffOpts({ bossMiniCandidate: true });
  for (const hp of [100, 50]) {
    const a = finalTrace(gateOffOpts(), { hp });
    const b = finalTrace(flagOnly, { hp });
    assert.deepEqual(b.trace, a.trace, `hp=${hp}`);
    assert.equal(b.attackCd, a.attackCd);
    assert.equal(a.attackCd, 1.45);
  }
  // full vs half native shape differs (half adds the cross lane + point shock)
  const full = fight(3, gateOffOpts(), { hp: 100 });
  full.tick();
  assert.equal(full.boss.hazard.kind, 'kyotoCrossing');
  assert.equal(full.boss.hazard.lanes.length, 1);
  assert.equal(J(full.boss.hazard.lanes.map(l => [l.x, l.y, l.rx, l.ry, l.warning, l.damage])),
    J([[160, 0, 150, 34, 1.10, 15]]));
  runToFinish(full);
  const half = fight(3, gateOffOpts(), { hp: 50 });
  half.tick();
  assert.equal(half.boss.hazard.lanes.length, 2);
  assert.equal(J(half.boss.hazard.lanes.map(l => [l.x, l.y, l.rx, l.ry, l.warning, l.damage])),
    J([[160, 0, 150, 34, 1.10, 15], [242, 0, 34, 145, 0.90, 17]]));
  runToFinish(half);
  assert.equal(half.boss.hazard, undefined);
  assert.equal(half.boss.attackCd, 1.45);
});

test('routing note: full v2 opts on the final boss route to shuten signature (version-driven, unreachable via mini flag)', () => {
  // party[hyakki-kyoto][3] exists, so c3aBossVersion=v2 owns W4 in a formal
  // c3a v2 run. This is NOT reachable through bossMiniCandidate (!final gate).
  const f = fight(3, miniOpts());
  assert.equal(f.tick().started, true);
  assert.equal(f.boss.hazard.kind, 'c3aSignature');
  assert.equal(f.boss.hazard.c3aV2Art, 'c3a-v2-shuten-doji');
  assert.equal(J(f.boss.hazard.moves.map(m => m.type)), J(['outward-ring']));
  const fh = fight(3, miniOpts(), { hp: 50 });
  fh.tick();
  assert.equal(J(fh.boss.hazard.moves.map(m => m.type)), J(['outward-ring', 'pincer']));
});
