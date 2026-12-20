'use strict';
// R3-A2 S7 (spirit-ferry) mini fairness, W1-W3 under DEV bossMiniCandidate (v2),
// plus gate-off native parity and final (non-mini) parity at the late-stage layer.
// Actual canonical modules only (boss-ai + late-stage-combat + c3a-v2-signature);
// no game.js closure is loaded. Open-field only: no terrain/browser/player claim.
// ROOT is found by walking up to the project root, so this file works both in
// scratch/.../A/ and after migration to tests/.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

let ROOT = __dirname;
while (!fs.existsSync(path.join(ROOT, 'js', 'boss-ai.js'))) {
  const parent = path.dirname(ROOT);
  assert.notEqual(parent, ROOT, 'project root not found from ' + __dirname);
  ROOT = parent;
}
const world = { URLSearchParams };
world.window = world;
world.globalThis = world;
vm.createContext(world);
for (const name of ['game-combat-math', 'boss-roster-trial', 'late-stage-art', 'late-stage-combat', 'boss-ai', 'c3a-v2-signature']) {
  const file = path.join(ROOT, 'js', name + '.js');
  vm.runInContext(fs.readFileSync(file, 'utf8'), world, { filename: file });
}

const STAGE = 'spirit-ferry';
const DT = 0.01;
const WALK = 230; // no shoes: playerWalkSpeed capped at 230 in canonical walkingExit
const REACTION = 0.14;
const J = v => JSON.stringify(v);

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

// Actual trialBoss identity in game.js (game.js:2589/2596):
// LATE_STAGE_ART.forStage(stage).bossWave(wave) (trial roster has no ferry entry).
function fight(index, opts, fields = {}) {
  const trialBoss = world.LATE_STAGE_ART.forStage(STAGE).bossWave(index);
  assert.ok(trialBoss, `trialBoss wave ${index}`);
  const boss = {
    type: 'boss', stageId: STAGE, bossIndex: index, trialBoss,
    officialWaveBoss: true, final: index === 3, gatekeeper: index === 2,
    x: 0, y: 0, hp: 100, max: 100, speed: 58, attackCd: 0, ...fields,
  };
  const player = { x: 160, y: 0 };
  const tick = (dt = DT, o = opts) => world.BOSS_AI.step(boss, player, dt, o);
  return { boss, player, opts, tick, trialBoss };
}

function segDist(q, lane) {
  const dx = lane.endX - lane.x, dy = lane.endY - lane.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((q.x - lane.x) * dx + (q.y - lane.y) * dy) / len2)) : 0;
  return Math.hypot(q.x - (lane.x + dx * t), q.y - (lane.y + dy * t));
}
// Mirror late-stage-combat zoneHit / roundTouchesDisk so the walking target is
// outside the real hitbox (including the canonical playerRadius on locked lanes).
function zoneTouches(z, q) {
  const pr = z.playerRadius || 0;
  if (z.round) {
    const d = Math.hypot(q.x - z.x, q.y - z.y);
    return pr ? (d <= z.rx + pr && d + pr >= (z.inner || 0)) : (d <= z.rx && d >= (z.inner || 0));
  }
  if (pr) return world.BOSS_AI.rectTouchesDisk(z, q, pr);
  return Math.abs(q.x - z.x) <= z.rx && Math.abs(q.y - z.y) <= z.ry;
}
function laneTouches(lane, q) {
  return (lane.zones || [lane]).some(z => zoneTouches(z, q));
}
function outsideFor(snap) {
  return q => {
    if (snap.kind === 'c3aSignature') {
      return !snap.marks.some(m => Math.hypot(q.x - m.x, q.y - m.y) <= m.r + 12) &&
        !snap.lanes.some(l => segDist(q, l) <= l.r + 12) &&
        !snap.shapes.some(m => Math.hypot(q.x - m.x, q.y - m.y) <= m.r + 12);
    }
    return !snap.lanes.some(l => laneTouches(l, q));
  };
}
const clone = v => JSON.parse(JSON.stringify(v ?? null));

// Run one cast. mode 'stay': never move. mode 'walk': after 0.14s reaction walk at
// 230 u/s (no dash/teleport) toward the canonical walkingExit target computed from
// the beat snapshot; signature beats keep the same heading through the active
// phase (chasing lanterns / closing rings are fled continuously, snapshot-stop
// is not enough), native beats stop at the exit point. When the exit is the lock
// point itself and the beat has moving shapes, flee along the heading with the
// best snapshot clearance at +300u.
function runCast(f, mode) {
  const hits = []; const beats = [];
  let finished = false; let target = null; let dir = null;
  let beatKey = null; let beatElapsed = 0;
  for (let frame = 0; frame < 6000 && !finished; frame++) {
    const h = f.boss.hazard;
    if (h) {
      const move = h.kind === 'c3aSignature' ? h.moves[h.index] : null;
      const lane = h.lanes?.[h.index];
      const key = h.kind + ':' + h.index + ':' + (move?.type || '');
      if (key !== beatKey) {
        beatKey = key; beatElapsed = 0;
        const rec = {
          kind: h.kind, index: h.index, type: move?.type, title: move?.title,
          attack: h.attack, art: h.art || lane?.art, c3aV2Art: h.c3aV2Art,
          warning: move?.warning ?? lane?.warning,
          duration: h.kind === 'c3aSignature' ? h.duration : h.remaining,
          damage: move?.damage ?? lane?.damage,
          lanes: clone(h.lanes || []), lane: clone(lane || null),
          marks: (h.marks || []).length, shapes: (h.shapes || []).length,
          exitDist: null, exitWarning: null,
        };
        beats.push(rec);
        target = null; dir = null;
        if (mode === 'walk' && h.phase === 'telegraph') {
          const snap = {
            kind: h.kind,
            lanes: h.kind === 'c3aSignature' ? clone(h.lanes || []) : clone(lane ? [lane] : []),
            marks: clone(h.marks || []), shapes: clone(h.shapes || []),
          };
          const warn = rec.warning;
          const exit = world.BOSS_AI.walkingExit(
            { x: f.player.x, y: f.player.y }, f.opts, warn, warn + 0.25, [outsideFor(snap)]);
          assert.ok(exit, `canonical walkingExit exists for beat ${key}`);
          assert.ok(rec.duration >= exit.warning - DT - 1e-9,
            `${key} telegraph ${rec.duration} < escape ${exit.warning}`);
          rec.exitDist = exit.distance; rec.exitWarning = exit.warning;
          target = { x: exit.x, y: exit.y };
          const dx = target.x - f.player.x, dy = target.y - f.player.y;
          const d = Math.hypot(dx, dy);
          if (d > 0) dir = { x: dx / d, y: dy / d };
          if (h.kind === 'c3aSignature' && !dir && snap.shapes.length) {
            let best = -Infinity;
            for (const [cx, cy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
              const cl = Math.hypot(cx, cy), ux = cx / cl, uy = cy / cl;
              const px = f.player.x + ux * 300, py = f.player.y + uy * 300;
              let score = Infinity;
              for (const s of snap.shapes) score = Math.min(score, Math.hypot(px - s.x, py - s.y) - s.r);
              if (score > best) { best = score; dir = { x: ux, y: uy }; }
            }
          }
        }
      }
      if (h.phase === 'telegraph') beatElapsed += DT;
      if (mode === 'walk' && beatElapsed > REACTION) {
        if (h.kind === 'c3aSignature') {
          if (dir && h.phase !== 'recovery') {
            f.player.x += dir.x * WALK * DT;
            f.player.y += dir.y * WALK * DT;
          }
        } else if (h.phase === 'telegraph' && target) {
          const dx = target.x - f.player.x, dy = target.y - f.player.y;
          const d = Math.hypot(dx, dy);
          if (d > 0) {
            const step = Math.min(d, WALK * DT);
            f.player.x += dx / d * step; f.player.y += dy / d * step;
          }
        }
      }
    }
    const r = f.tick();
    if (r?.hit) hits.push({ kind: r.hit.kind, damage: r.hit.damage });
    if (r?.finished) finished = true;
  }
  assert.ok(finished, 'cast finished');
  return { hits, beats };
}
function runToFinish(f) {
  const hits = []; let finished = false;
  for (let i = 0; i < 6000 && !finished; i++) {
    const r = f.tick();
    if (r?.hit) hits.push({ kind: r.hit.kind, damage: r.hit.damage });
    if (r?.finished) finished = true;
  }
  assert.ok(finished, 'cast finished');
  return hits;
}

test('S7 mini identities: late-stage-art ferry roster, trial roster null, media ids', () => {
  assert.deepEqual([0, 1, 2, 3].map(i => world.LATE_STAGE_ART.forStage(STAGE).bossWave(i).id),
    ['ferry-shore-lion', 'ferry-drowned-maiden', 'ferry-bell-oni', 'ferry-ferryman']);
  assert.deepEqual([0, 1, 2, 3].map(i => world.LATE_STAGE_ART.forStage(STAGE).bossWave(i).attack),
    ['soul-splash', 'spirit-tide', 'soul-splash', 'oar-sweep']);
  assert.deepEqual([0, 1, 2, 3].map(i => world.BOSS_ROSTER_TRIAL.wave(STAGE, i)), [null, null, null, null]);
  assert.deepEqual([...world.C3A_V2_SIGNATURE.mediaForStage(STAGE)],
    ['c3a-v2-river-lion', 'c3a-v2-mirror-priestess', 'c3a-v2-sunken-bell', 'c3a-v2-ghost-ferryman']);
});

test('W1 mini river-sweep signature: walking dodge avoids, stationary hit once, half-HP same', () => {
  const fw = fight(0, miniOpts());
  const esc = runCast(fw, 'walk');
  assert.deepEqual(esc.beats.map(b => [b.title, b.type, b.warning, b.damage]),
    [['鎮岸驅浪', 'river-sweep', 1.12, 16]]);
  assert.equal(esc.beats[0].kind, 'c3aSignature');
  assert.equal(esc.beats[0].c3aV2Art, 'c3a-v2-river-lion');
  assert.equal(esc.beats[0].lanes.length, 2);
  assert.deepEqual(esc.hits, [], 'walked out between the two river banks at 230 u/s');
  assert.equal(fw.boss.hazard, undefined);
  assert.equal(fw.boss.attackCd, 2.3);

  const fs2 = fight(0, miniOpts());
  assert.deepEqual(runCast(fs2, 'stay').hits, [{ kind: 'river-sweep', damage: 16 }]);
  assert.equal(fs2.boss.attackCd, 2.3);

  const fh = fight(0, miniOpts(), { hp: 50 });
  const half = runCast(fh, 'stay');
  assert.deepEqual(half.beats.map(b => b.type), ['river-sweep']);
  assert.deepEqual(half.hits, [{ kind: 'river-sweep', damage: 16 }]);
});

test('W2 mini ghost-lantern/crosswind signature: walking dodge avoids all, stationary hit per beat, half-HP same', () => {
  const fw = fight(1, miniOpts());
  const esc = runCast(fw, 'walk');
  assert.deepEqual(esc.beats.map(b => [b.title, b.type, b.warning, b.damage]),
    [['三鏡魂引', 'ghost-lantern', 1.1, 15], ['鏡面反潮', 'crosswind', 1.03, 15]]);
  assert.equal(esc.beats[0].c3aV2Art, 'c3a-v2-mirror-priestess');
  assert.equal(esc.beats[0].shapes, 3, 'three chasing lanterns (exit is the lock point; flee continues through active)');
  assert.equal(esc.beats[1].lanes.length, 2);
  assert.deepEqual(esc.hits, [], 'outran the 133 u/s lantern chase and walked out of the crosswind at 230 u/s');
  assert.equal(fw.boss.hazard, undefined);
  assert.equal(fw.boss.attackCd, 2.3);

  const fs2 = fight(1, miniOpts());
  assert.deepEqual(runCast(fs2, 'stay').hits,
    [{ kind: 'ghost-lantern', damage: 15 }, { kind: 'crosswind', damage: 15 }]);

  const fh = fight(1, miniOpts(), { hp: 50 });
  assert.deepEqual(runCast(fh, 'stay').beats.map(b => b.type), ['ghost-lantern', 'crosswind']);
});

test('W3 mini inward-ring/pound signature: walking dodge avoids all, stationary hit per beat, half-HP same', () => {
  const fw = fight(2, miniOpts());
  const esc = runCast(fw, 'walk');
  assert.deepEqual(esc.beats.map(b => [b.title, b.type, b.warning, b.damage]),
    [['沉鐘回聲', 'inward-ring', 1.16, 17], ['回聲墜泥', 'pound', 0.95, 18]]);
  assert.equal(esc.beats[0].c3aV2Art, 'c3a-v2-sunken-bell');
  assert.equal(esc.beats[0].shapes, 7);
  assert.equal(esc.beats[1].marks, 1);
  assert.deepEqual(esc.hits, [], 'fled the closing ring and walked out of the pound mark at 230 u/s');
  assert.equal(fw.boss.hazard, undefined);
  assert.equal(fw.boss.attackCd, 2.3);

  const fs2 = fight(2, miniOpts());
  assert.deepEqual(runCast(fs2, 'stay').hits,
    [{ kind: 'inward-ring', damage: 17 }, { kind: 'pound', damage: 18 }]);

  const fh = fight(2, miniOpts(), { hp: 50 });
  assert.deepEqual(runCast(fh, 'stay').beats.map(b => b.type), ['inward-ring', 'pound']);
});

test('gate-off parity: shipped lateStage shapes for W1/W2/W3, no signature art', () => {
  // W1 gate-off: three soul-splash points (centre, west, east)
  const f1 = fight(0, gateOffOpts());
  assert.equal(f1.tick().started, true);
  assert.equal(f1.boss.hazard.kind, 'lateStage');
  assert.equal(f1.boss.hazard.c3aV2Art, undefined);
  assert.equal(J(f1.boss.hazard.lanes.map(l => [l.art, l.x - 160, l.y, l.rx, l.ry, l.warning, l.damage])),
    J([['soul-splash', 0, 0, 96, 96, 1.04, 15], ['soul-splash', -110, 0, 82, 82, 0.76, 15], ['soul-splash', 110, 0, 82, 82, 0.76, 15]]));
  assert.deepEqual(runToFinish(f1), [{ kind: 'lateStage', damage: 15 }]);
  const f1w = fight(0, gateOffOpts());
  assert.deepEqual(runCast(f1w, 'walk').hits, []);

  // W2 gate-off: sync twin tide bands with a safe seam between them
  const f2 = fight(1, gateOffOpts());
  assert.equal(f2.tick().started, true);
  assert.equal(f2.boss.hazard.c3aV2Art, undefined);
  const lane2 = f2.boss.hazard.lanes[0];
  assert.equal(lane2.art, 'spirit-tide');
  assert.equal(lane2.sync, true);
  assert.equal(J(lane2.zones.map(z => [z.x, z.y, z.rx, z.ry])),
    J([[160, 0, 218, 34], [160, 122, 218, 34]]));
  assert.equal(lane2.warning, 1.15);
  assert.equal(lane2.damage, 16);
  assert.deepEqual(runToFinish(f2), [{ kind: 'lateStage', damage: 16 }]);
  const f2w = fight(1, gateOffOpts());
  assert.deepEqual(runCast(f2w, 'walk').hits, [], 'walked into the seam between the twin bands');

  // W3 gatekeeper gate-off: big mud burst then outer echo ring (centre safe on beat 2)
  const f3 = fight(2, gateOffOpts());
  assert.equal(f3.tick().started, true);
  assert.equal(f3.boss.hazard.c3aV2Art, undefined);
  assert.equal(J(f3.boss.hazard.lanes.map(l => [l.rx, l.ry, l.inner || 0, l.warning, l.damage])),
    J([[130, 130, 0, 1.16, 17], [180, 180, 108, 0.88, 15]]));
  assert.equal(J(f3.boss.hazard.lanes[0].mudSlow), J({ r: 122, duration: 2.5 }));
  assert.deepEqual(runToFinish(f3), [{ kind: 'lateStage', damage: 17 }]);
  const f3w = fight(2, gateOffOpts());
  const esc3 = runCast(f3w, 'walk');
  assert.deepEqual(esc3.hits, []);
  assert.equal(f3w.boss.hazard, undefined);
  assert.equal(f3w.boss.attackCd, 1.45);
});

test('exclusions: clone/summon/non-official decline candidate paths; enclosed terrain suppresses all mini signatures', () => {
  const c1 = fight(0, miniOpts(), { isClone: true });
  c1.tick();
  assert.equal(c1.boss.hazard.kind, 'lateStage');
  assert.equal(c1.boss.hazard.lanes.length, 3);
  assert.equal(c1.boss.hazard.c3aV2Art, undefined);
  const c2 = fight(1, miniOpts(), { isSummon: true });
  c2.tick();
  assert.equal(c2.boss.hazard.kind, 'lateStage');
  assert.equal(c2.boss.hazard.lanes.length, 1);
  assert.equal(c2.boss.hazard.lanes[0].zones.length, 2);
  const c3 = fight(2, miniOpts(), { officialWaveBoss: false });
  c3.tick();
  assert.equal(c3.boss.hazard.kind, 'lateStage');
  assert.equal(c3.boss.hazard.lanes.length, 2);
  assert.equal(c3.boss.hazard.c3aV2Art, undefined);

  for (const wave of [0, 1, 2]) {
    const f = fight(wave, miniOpts({ escapeBlocked: () => true }));
    const r = f.tick();
    assert.equal(r.started, false, `W${wave + 1} boxed signature suppressed`);
    assert.equal(f.boss.hazard, undefined);
    assert.equal(f.boss.attackCd, 1.25);
  }
});

test('pause freezes signature and native hazards; death mid-cast clears both', () => {
  const fp = fight(1, miniOpts());
  assert.equal(fp.tick().started, true);
  const t0 = fp.boss.hazard.t;
  for (let i = 0; i < 20; i++) fp.tick(DT, { ...fp.opts, paused: true });
  assert.equal(fp.boss.hazard.kind, 'c3aSignature');
  assert.equal(fp.boss.hazard.t, t0, 'signature clock frozen while paused');
  assert.deepEqual(runCast(fight(1, miniOpts()), 'stay').hits,
    [{ kind: 'ghost-lantern', damage: 15 }, { kind: 'crosswind', damage: 15 }],
    'unpaused control still hits');

  const fn = fight(0, gateOffOpts());
  assert.equal(fn.tick().started, true);
  const rem0 = fn.boss.hazard.remaining;
  for (let i = 0; i < 20; i++) fn.tick(DT, { ...fn.opts, paused: true });
  assert.equal(fn.boss.hazard.remaining, rem0, 'lateStage clock frozen while paused');

  const fd = fight(2, miniOpts());
  assert.equal(fd.tick().started, true);
  assert.equal(fd.boss.hazard.kind, 'c3aSignature');
  fd.boss.hp = 0;
  fd.tick();
  assert.equal(fd.boss.hazard, undefined);

  const fd2 = fight(1, gateOffOpts());
  assert.equal(fd2.tick().started, true);
  assert.equal(fd2.boss.hazard.kind, 'lateStage');
  fd2.boss.hp = 0;
  fd2.tick();
  assert.equal(fd2.boss.hazard, undefined);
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
  return { trace, attackCd: f.boss.attackCd };
}

test('final (W4) parity: bossMiniCandidate flag alone does not change native trace at full/half HP', () => {
  const flagOnly = gateOffOpts({ bossMiniCandidate: true });
  for (const hp of [100, 50]) {
    const a = finalTrace(gateOffOpts(), { hp });
    const b = finalTrace(flagOnly, { hp });
    assert.deepEqual(b.trace, a.trace, `hp=${hp}`);
    assert.equal(b.attackCd, a.attackCd);
    assert.equal(a.attackCd, 1.45);
  }
  const full = fight(3, gateOffOpts(), { hp: 100 });
  full.tick();
  assert.equal(full.boss.hazard.kind, 'lateStage');
  assert.equal(full.boss.hazard.lanes.length, 1);
  assert.equal(J(full.boss.hazard.lanes.map(l => [l.art, l.rx, l.ry, l.warning, l.damage])),
    J([['oar-sweep', 194, 46, 1.12, 18]]));
  assert.deepEqual(runToFinish(full), [{ kind: 'lateStage', damage: 18 }]);

  const half = fight(3, gateOffOpts(), { hp: 50 });
  half.tick();
  assert.equal(J(half.boss.hazard.lanes.map(l => [l.art, l.y, l.rx, l.ry, l.warning, l.damage])),
    J([['oar-sweep', 0, 194, 46, 1.12, 18], ['spirit-tide', 106, 218, 39, 1.02, 16], ['spirit-tide', -106, 218, 39, 0.92, 16]]));
  assert.deepEqual(runToFinish(half), [{ kind: 'lateStage', damage: 18 }],
    'offset tide lanes miss the stationary lock point');
});

test('routing note: full v2 opts on the final boss stay native lateStage with ghost-ferryman ford lanes (party[3] is null)', () => {
  // spirit-ferry party[3] is null, so the signature layer declines even at v2;
  // the lateStage v2 branch owns the final instead. NOT reachable via the mini
  // flag (!final gate in game.js gives the final baseline options).
  const f = fight(3, miniOpts());
  assert.equal(f.tick().started, true);
  assert.equal(f.boss.hazard.kind, 'lateStage');
  assert.equal(f.boss.hazard.c3aV2Art, 'c3a-v2-ghost-ferryman');
  assert.equal(J(f.boss.hazard.lanes.map(l => l.art)), J(['oar-sweep', 'spirit-tide']));
  assert.equal(f.boss.hazard.lanes[1].fordY, 64);
  assert.equal(f.boss.hazard.lanes[1].zones.length, 2);
  const fh = fight(3, miniOpts(), { hp: 50 });
  fh.tick();
  assert.equal(J(fh.boss.hazard.lanes.map(l => l.fordY ?? null)), J([null, 64, -64]),
    'half-HP ford moves to the opposite bank on the second crossing');
});
