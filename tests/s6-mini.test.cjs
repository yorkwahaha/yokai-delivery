'use strict';
// R3-A2 S6 (snow-temple) mini fairness, W1-W3 under DEV bossMiniCandidate (v2),
// plus gate-off native parity and final (non-mini) parity at the snow layer.
// Actual canonical modules only (boss-ai + snow-temple-combat + c3a-v2-signature);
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
for (const name of ['game-combat-math', 'boss-roster-trial', 'snow-temple-art', 'snow-temple-combat', 'boss-ai', 'c3a-v2-signature']) {
  const file = path.join(ROOT, 'js', name + '.js');
  vm.runInContext(fs.readFileSync(file, 'utf8'), world, { filename: file });
}

const STAGE = 'snow-temple';
const DT = 0.01;
const WALK = 230; // no shoes: playerWalkSpeed capped at 230 in canonical walkingExit
const REACTION = 0.14;
const J = v => JSON.stringify(v);

// Options a bossMiniCandidate boss receives in game.js (oniVersionFor -> "v2",
// isMiniBossCandidate requires !final and bossIndex 0..2, game.js:1051-1055/7722-7724).
// bossMechanics=false isolates the mini layer (mechanics owns no S6 mini here).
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

// Actual trialBoss identity in game.js (game.js:2596): SNOW_TEMPLE_ART.bossWave(wave)
// (BOSS_ROSTER_TRIAL has no snow-temple entry).
function fight(index, opts, fields = {}) {
  const trialBoss = world.SNOW_TEMPLE_ART.bossWave(index);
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
// Mirror snow-temple-combat zoneHit so the walking target is outside the real hitbox.
function zoneTouches(z, q) {
  const pr = z.playerRadius || 0;
  if (z.round) {
    const d = Math.hypot(q.x - z.x, q.y - z.y);
    return d <= z.rx + pr && d + pr >= (z.inner || 0);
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
// phase (moving rings/orbits are outrun/fled, snapshot-stop is not enough), native
// beats stop at the exit point. When the exit is the lock point itself and the
// beat has moving shapes, flee along the heading with best snapshot clearance.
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
// Prime snow-temple-combat's own velocity estimate by actually walking east
// (166.7 u/s = 1.667u/tick) until the cast starts on a moving tick.
function primeEast(f, boxed = false) {
  f.boss.attackCd = 0.4;
  let guard = 0;
  while (!f.boss.hazard && guard++ < 90) {
    f.player.x += 1.667;
    f.tick();
  }
  return f.boss.hazard;
}

test('S6 mini identities: snow-temple-art roster, trial roster null, media ids', () => {
  assert.deepEqual([0, 1, 2, 3].map(i => world.SNOW_TEMPLE_ART.bossWave(i).id),
    ['snow-frost-bell-guardian', 'snow-white-kimono', 'snow-ice-pillar-boss', 'snow-mountain-lion']);
  assert.deepEqual([0, 1, 2, 3].map(i => world.SNOW_TEMPLE_ART.bossWave(i).attack),
    ['frost-bell', 'ice-gale', 'frost-bell', 'blizzard-claws']);
  assert.deepEqual([0, 1, 2, 3].map(i => world.BOSS_ROSTER_TRIAL.wave(STAGE, i)), [null, null, null, null]);
  assert.deepEqual([...world.C3A_V2_SIGNATURE.mediaForStage(STAGE)],
    ['c3a-v2-frost-bell', 'c3a-v2-snow-maiden', 'c3a-v2-ice-monk', 'c3a-v2-snow-lion']);
});

test('W1 mini outward-ring signature: walking dodge avoids, stationary hit once, half-HP same', () => {
  const fw = fight(0, miniOpts());
  const esc = runCast(fw, 'walk');
  assert.deepEqual(esc.beats.map(b => [b.title, b.type, b.warning, b.damage]),
    [['霜鐘雪輪', 'outward-ring', 1.14, 16]]);
  assert.equal(esc.beats[0].kind, 'c3aSignature');
  assert.equal(esc.beats[0].c3aV2Art, 'c3a-v2-frost-bell');
  assert.equal(esc.beats[0].shapes, 7);
  assert.deepEqual(esc.hits, [], 'walked out of the expanding ring at 230 u/s');
  assert.equal(fw.boss.hazard, undefined);
  assert.equal(fw.boss.attackCd, 2.3);

  const fs2 = fight(0, miniOpts());
  const stay = runCast(fs2, 'stay');
  assert.deepEqual(stay.hits, [{ kind: 'outward-ring', damage: 16 }]);
  assert.equal(fs2.boss.hazard, undefined);
  assert.equal(fs2.boss.attackCd, 2.3);

  const fh = fight(0, miniOpts(), { hp: 50 });
  const half = runCast(fh, 'stay');
  assert.deepEqual(half.beats.map(b => b.type), ['outward-ring']);
  assert.deepEqual(half.hits, [{ kind: 'outward-ring', damage: 16 }]);
});

test('W2 mini wind-eye (native snowTemple): stillness leaves calm centre safe; moving gale, boxed suppression', () => {
  // Still player: windEye ring with inner safe eye at the lock point.
  const f1 = fight(1, miniOpts());
  assert.equal(f1.tick().started, true);
  const h1 = f1.boss.hazard;
  assert.equal(h1.kind, 'snowTemple');
  assert.equal(h1.attack, 'ice-gale');
  assert.equal(h1.c3aV2Art, 'c3a-v2-snow-maiden');
  assert.equal(h1.lanes.length, 1);
  assert.deepEqual(
    (({ x, y, rx, ry, round, inner, playerRadius, warning, damage }) =>
      ({ x, y, rx, ry, round, inner, playerRadius, warning, damage }))(h1.lanes[0]),
    { x: 160, y: 0, rx: 148, ry: 148, round: true, inner: 64, playerRadius: 18, warning: 1.14, damage: 16 });
  assert.deepEqual(runToFinish(fight(1, miniOpts())), [], 'stationary centre is the designed safe spot');
  const fw = fight(1, miniOpts());
  const esc = runCast(fw, 'walk');
  assert.deepEqual(esc.hits, []);
  assert.equal(esc.beats[0].exitDist, 0, 'exit is staying in the calm eye');
  assert.equal(fw.boss.hazard, undefined);
  assert.equal(fw.boss.attackCd, 1.42);

  // Half HP: same stillness ring (no half branch in the windEye code).
  const fh = fight(1, miniOpts(), { hp: 50 });
  fh.tick();
  assert.equal(fh.boss.hazard.lanes[0].rx, 148);
  assert.equal(fh.boss.hazard.lanes[0].inner, 64);
  runToFinish(fh);

  // Moving courier (primed by actual eastward walking): projected-path gale band
  // ahead of the lock point; stop/turn-back is safe, boxed terrain suppresses it.
  const fm = fight(1, miniOpts());
  const hm = primeEast(fm);
  assert.ok(hm, 'moving-gale cast started');
  assert.equal(hm.c3aV2Art, 'c3a-v2-snow-maiden');
  assert.equal(hm.lanes[0].rx, 38);
  assert.equal(hm.lanes[0].ry, 174);
  assert.equal(hm.lanes[0].warning, 1.08);
  assert.equal(hm.lanes[0].damage, 16);
  assert.deepEqual(runToFinish(fm), [], 'stopped behind the projected gale band: safe spot');
  const fe = fight(1, miniOpts());
  primeEast(fe);
  assert.deepEqual(runCast(fe, 'walk').hits, [], 'walking exit from the moving gale');
  const fb = fight(1, miniOpts({ escapeBlocked: () => true }));
  assert.equal(primeEast(fb, true), undefined, 'boxed moving gale is suppressed at lock');
  assert.equal(fb.boss.hazard, undefined);
});

test('W3 mini pincer/root-field signature: walking dodge avoids all, stationary hit once per beat, half-HP same', () => {
  const fw = fight(2, miniOpts());
  const esc = runCast(fw, 'walk');
  assert.deepEqual(esc.beats.map(b => [b.title, b.type, b.warning, b.damage]),
    [['冰柱夾殿', 'pincer', 1.12, 17], ['折冰連崩', 'root-field', 1.05, 16]]);
  assert.equal(esc.beats[0].c3aV2Art, 'c3a-v2-ice-monk');
  assert.equal(esc.beats[0].lanes.length, 2);
  assert.equal(esc.beats[1].marks, 4);
  assert.deepEqual(esc.hits, [], 'walked out of every telegraphed beat at 230 u/s');
  assert.equal(fw.boss.hazard, undefined);
  assert.equal(fw.boss.attackCd, 2.3);

  const fs2 = fight(2, miniOpts());
  assert.deepEqual(runCast(fs2, 'stay').hits,
    [{ kind: 'pincer', damage: 17 }, { kind: 'root-field', damage: 16 }]);

  const fh = fight(2, miniOpts(), { hp: 50 });
  assert.deepEqual(runCast(fh, 'stay').beats.map(b => b.type), ['pincer', 'root-field']);
});

test('gate-off parity: shipped snowTemple shapes for W1/W2/W3, no signature art', () => {
  // W1 gate-off: inner burst then outer ring (centre safe on beat 2 by design)
  const f1 = fight(0, gateOffOpts());
  const w1 = runCast(f1, 'walk');
  assert.deepEqual(w1.beats.map(b => [b.warning, b.damage]),
    [[1.06, 15], [0.84, 16]]);
  assert.equal(w1.beats[0].c3aV2Art, undefined);
  assert.deepEqual(w1.hits, []);
  assert.equal(f1.boss.attackCd, 1.42);
  const f1s = fight(0, gateOffOpts());
  assert.deepEqual(runCast(f1s, 'stay').hits, [{ kind: 'snowTemple', damage: 15 }]);

  // W2 gate-off: single horizontal ice-gale rect (first cast, beat 0)
  const f2 = fight(1, gateOffOpts());
  assert.equal(f2.tick().started, true);
  assert.equal(f2.boss.hazard.kind, 'snowTemple');
  assert.equal(f2.boss.hazard.c3aV2Art, undefined);
  assert.deepEqual(
    (({ rx, ry, warning, damage }) => ({ rx, ry, warning, damage }))(f2.boss.hazard.lanes[0]),
    { rx: 174, ry: 38, warning: 1.14, damage: 16 });
  assert.deepEqual(runToFinish(f2), [{ kind: 'snowTemple', damage: 16 }]);
  const f2w = fight(1, gateOffOpts());
  assert.deepEqual(runCast(f2w, 'walk').hits, []);

  // W3 gatekeeper gate-off: three advancing frost-bell rounds from the lock point
  const f3 = fight(2, gateOffOpts());
  assert.equal(f3.tick().started, true);
  assert.equal(f3.boss.hazard.c3aV2Art, undefined);
  assert.equal(J(f3.boss.hazard.lanes.map(l => [l.x - 160, l.y, l.rx, l.warning, l.damage])),
    J([[0, 0, 78, 0.98, 15], [92, 0, 76, 0.74, 15], [184, 0, 74, 0.74, 16]]));
  assert.deepEqual(runToFinish(f3), [{ kind: 'snowTemple', damage: 15 }]);
  const f3w = fight(2, gateOffOpts());
  assert.deepEqual(runCast(f3w, 'walk').hits, []);
  assert.equal(f3w.boss.hazard, undefined);
});

test('exclusions: clone/summon/non-official decline candidate paths; boxed signature suppressed (W2 stillness centre stays safe)', () => {
  // clone W1 -> signature declines, native frost-bell owns the cast
  const c1 = fight(0, miniOpts(), { isClone: true });
  c1.tick();
  assert.equal(c1.boss.hazard.kind, 'snowTemple');
  assert.equal(c1.boss.hazard.lanes.length, 2);
  assert.equal(c1.boss.hazard.c3aV2Art, undefined);
  // summon W3 -> signature declines, gatekeeper frost-bell owns the cast
  const c3 = fight(2, miniOpts(), { isSummon: true });
  c3.tick();
  assert.equal(c3.boss.hazard.kind, 'snowTemple');
  assert.equal(c3.boss.hazard.lanes.length, 3);
  assert.equal(c3.boss.hazard.c3aV2Art, undefined);
  // non-official W2 -> windEye requires officialCandidate, plain ice-gale owns it
  const c2 = fight(1, miniOpts(), { officialWaveBoss: false });
  c2.tick();
  assert.equal(c2.boss.hazard.kind, 'snowTemple');
  assert.deepEqual(
    (({ rx, ry }) => ({ rx, ry }))(c2.boss.hazard.lanes[0]), { rx: 174, ry: 38 });
  assert.equal(c2.boss.hazard.c3aV2Art, undefined);

  // enclosed: signature casts suppressed at loadBeat (W1/W3)
  for (const wave of [0, 2]) {
    const f = fight(wave, miniOpts({ escapeBlocked: () => true }));
    const r = f.tick();
    assert.equal(r.started, false);
    assert.equal(f.boss.hazard, undefined);
    assert.equal(f.boss.attackCd, 1.25);
  }
  // enclosed W2 stillness: cast starts (no lock check on the calm-eye branch)
  // but the lock point itself is the safe spot, so a still player is not hit.
  const boxed = fight(1, miniOpts({ escapeBlocked: () => true }));
  assert.equal(boxed.tick().started, true);
  assert.equal(boxed.boss.hazard.lanes[0].inner, 64);
  assert.deepEqual(runToFinish(boxed), []);
});

test('pause freezes signature and native hazards; death mid-cast clears both', () => {
  const fp = fight(0, miniOpts());
  assert.equal(fp.tick().started, true);
  const t0 = fp.boss.hazard.t;
  for (let i = 0; i < 20; i++) fp.tick(DT, { ...fp.opts, paused: true });
  assert.equal(fp.boss.hazard.kind, 'c3aSignature');
  assert.equal(fp.boss.hazard.t, t0, 'signature clock frozen while paused');
  assert.ok(runCast(fight(0, miniOpts()), 'stay').hits.length === 1, 'unpaused control still hits');

  const fn = fight(1, miniOpts());
  assert.equal(fn.tick().started, true);
  const rem0 = fn.boss.hazard.remaining;
  for (let i = 0; i < 20; i++) fn.tick(DT, { ...fn.opts, paused: true });
  assert.equal(fn.boss.hazard.remaining, rem0, 'snowTemple clock frozen while paused');

  const fd = fight(2, miniOpts());
  assert.equal(fd.tick().started, true);
  assert.equal(fd.boss.hazard.kind, 'c3aSignature');
  fd.boss.hp = 0;
  fd.tick();
  assert.equal(fd.boss.hazard, undefined);

  const fd2 = fight(1, miniOpts());
  assert.equal(fd2.tick().started, true);
  assert.equal(fd2.boss.hazard.kind, 'snowTemple');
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
  // game.js gives the final boss non-v2 options under the mini duel because
  // isMiniBossCandidate requires !e.final (game.js:1052-1055). The flag alone
  // must be inert: gate-off opts vs gate-off + bossMiniCandidate=true.
  const flagOnly = gateOffOpts({ bossMiniCandidate: true });
  for (const hp of [100, 50]) {
    const a = finalTrace(gateOffOpts(), { hp });
    const b = finalTrace(flagOnly, { hp });
    assert.deepEqual(b.trace, a.trace, `hp=${hp}`);
    assert.equal(b.attackCd, a.attackCd);
    assert.equal(a.attackCd, 1.42);
  }
  // full native: one blizzard-claws round; half: second offset round + chained third at the player
  const full = fight(3, gateOffOpts(), { hp: 100 });
  full.tick();
  assert.equal(full.boss.hazard.kind, 'snowTemple');
  assert.equal(full.boss.hazard.lanes.length, 1);
  assert.deepEqual(
    (({ rx, ry, round, warning, damage }) => ({ rx, ry, round, warning, damage }))(full.boss.hazard.lanes[0]),
    { rx: 116, ry: 116, round: true, warning: 1.19, damage: 18 });
  assert.deepEqual(runToFinish(full), [{ kind: 'snowTemple', damage: 18 }]);
  const half = fight(3, gateOffOpts(), { hp: 50 });
  half.tick();
  assert.equal(half.boss.hazard.lanes.length, 2);
  assert.equal(J(half.boss.hazard.lanes.map(l => [l.x - 160, l.y, l.rx, l.warning, l.damage])),
    J([[0, 0, 116, 1.19, 18], [148, 0, 96, 0.91, 18]]));
  assert.deepEqual(runToFinish(half), [
    { kind: 'snowTemple', damage: 18 }, { kind: 'snowTemple', damage: 18 }],
    'half: first round + chained third claw (appended at the player) hit; the +148 offset second round misses the lock point');
});

test('routing note: full v2 opts on the final boss route to snow-lion signature (version-driven, unreachable via mini flag)', () => {
  const f = fight(3, miniOpts());
  assert.equal(f.tick().started, true);
  assert.equal(f.boss.hazard.kind, 'c3aSignature');
  assert.equal(f.boss.hazard.c3aV2Art, 'c3a-v2-snow-lion');
  assert.equal(J(f.boss.hazard.moves.map(m => m.type)), J(['body-rush']));
  const fh = fight(3, miniOpts(), { hp: 50 });
  fh.tick();
  assert.equal(J(fh.boss.hazard.moves.map(m => m.type)), J(['body-rush', 'shifting-rail']));
});
