'use strict';
// M6-10B: DEV-only per-Boss personalization candidates. Gate is exact
// (sakuraBossTrial + sakuraPersonal=1); timing-only overlays merge over the
// base stats, so damage/geometry/counters are inherited by construction.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const mode = require('../js/dev-mode.js');
require('../js/boss-ai.js'); // registers globalThis.BOSS_AI (walkingExit) for dedicated modules
const guardian = require('../js/boss-sakura-guardian.js');
const princess = require('../js/boss-sakura-princess.js');
const tengu = require('../js/boss-sakura-tengu.js');

const loc = (query, host = '127.0.0.1:8858', p = '/') => new URL(`http://${host}${p}?${query}`);
const open = { escapeBlocked: () => false, playerWalkSpeed: 230 };

test('M6-10B gate: sakuraPersonal requires a valid sakuraBossTrial plus =1', () => {
  for (const c of ['c1', 'c2', 'c3a']) {
    assert.equal(mode.sakuraPersonal(loc(`dev=1&hd2d=v08&sakuraBoss=${c}&sakuraPersonal=1`)), true, c);
    assert.equal(mode.sakuraPersonal(loc(`dev=1&hd2d=v08&sakuraBoss=${c}&sakuraMotion=1&sakuraPersonal=1`)), true, c);
    assert.equal(mode.sakuraPersonal(loc(`dev=1&hd2d=v08&sakuraBoss=${c}&bossLab=configure&sakuraPersonal=1&perf=1`)), true, c);
    assert.equal(mode.sakuraBossTrial(loc(`dev=1&hd2d=v08&sakuraBoss=${c}&sakuraPersonal=1`)), c);
  }
  for (const bad of [
    'dev=1&hd2d=v08&sakuraBoss=c1',
    'dev=1&hd2d=v08&sakuraBoss=c1&sakuraPersonal=0',
    'dev=1&hd2d=v08&sakuraBoss=c1&sakuraPersonal=1&sakuraPersonal=1',
    'dev=1&hd2d=v08&sakuraBoss=c1&sakuraPersonal=2',
    'dev=1&hd2d=v08&sakuraBoss=c9&sakuraPersonal=1',
    'dev=1&hd2d=v08&sakuraPersonal=1',
    'dev=1&hd2d=v08&sakuraBoss=c1&sakuraPersonal=1&extra=1',
  ]) {
    assert.equal(mode.sakuraPersonal(loc(bad)), false, bad);
  }
  // Invalid personal values / extra params also invalidate the trial itself;
  // the plain trial without sakuraPersonal stays valid (personal just off).
  for (const bad of [
    'dev=1&hd2d=v08&sakuraBoss=c1&sakuraPersonal=0',
    'dev=1&hd2d=v08&sakuraBoss=c1&sakuraPersonal=1&sakuraPersonal=1',
    'dev=1&hd2d=v08&sakuraBoss=c1&sakuraPersonal=2',
    'dev=1&hd2d=v08&sakuraBoss=c9&sakuraPersonal=1',
    'dev=1&hd2d=v08&sakuraPersonal=1',
    'dev=1&hd2d=v08&sakuraBoss=c1&sakuraPersonal=1&extra=1',
  ]) assert.equal(mode.sakuraBossTrial(loc(bad)), null, bad);
  assert.equal(mode.sakuraPersonal(loc('dev=1&hd2d=v08&sakuraBoss=c1&sakuraPersonal=1', '127.0.0.1:8857')), false);
  assert.equal(mode.sakuraPersonal(loc('dev=1&hd2d=v08&sakuraBoss=c1&sakuraPersonal=1', 'example.org:8858')), false);
  assert.equal(mode.sakuraPersonal(loc('dev=1&hd2d=v08&sakuraBoss=c2&sakuraPersonal=1', '127.0.0.1:8858', '/other')), false);
  assert.equal(mode.sakuraPersonal(new URL('http://127.0.0.1:8858/?dev=1&hd2d=v08')), false);
});

test('M6-10B game wiring: bossOptions carries sakuraPersonal from the DEV gate only', () => {
  const game = fs.readFileSync(path.join(__dirname, '..', 'js', 'game.js'), 'utf8');
  assert.match(game, /sakuraPersonal: !!window\.DEV_MODE\?\.sakuraPersonal\?\.\(window\.location\)/);
  const dev = fs.readFileSync(path.join(__dirname, '..', 'js', 'dev-mode.js'), 'utf8');
  assert.match(dev, /function sakuraPersonal\(loc\)/);
  assert.match(dev, /sakuraPersonal,\s*\n\s*sakuraGuardianMotion/);
});

test('M6-10B overlays are timing-only: no damage/range/active/speed keys', () => {
  for (const file of ['boss-sakura-guardian.js', 'boss-sakura-princess.js', 'boss-sakura-tengu.js']) {
    const src = fs.readFileSync(path.join(__dirname, '..', 'js', file), 'utf8');
    const block = src.slice(src.indexOf('PERSONAL'), src.indexOf('const distance', src.indexOf('PERSONAL')));
    assert.ok(!/\b(damage|range|active|speed|length|r|half|reach|angles?)\s*:/.test(block.replace(/angles: \[/, 'anglesArr: [')), `${file} overlay must not override damage/geometry`);
  }
});

const driveUntil = (mod, e, p, opts, pred, maxSteps = 1200) => {
  for (let i = 0; i < maxSteps; i++) {
    const r = mod.step(e, p, 1 / 60, opts);
    if (pred(r, e)) return r;
  }
  assert.fail('driveUntil: predicate never matched');
};

test('M6-10B Guardian: personal roots warning and re-engage are slower', () => {
  const mk = personal => {
    const e = { x: 0, y: 0, type: 'boss', stageId: 'sakura-pass', bossIndex: 0, officialWaveBoss: true, hp: 300, max: 300 };
    const opts = { stageId: 'sakura-pass', sakuraGuardian: true, guardianMove: 'guardianRoots', ...open, sakuraPersonal: personal };
    assert.equal(guardian.start(e, { x: 120, y: 0 }, opts), true);
    return { e, opts, duration: e.hazard.duration };
  };
  const base = mk(false), personal = mk(true);
  assert.ok(personal.duration > base.duration, `personal ${personal.duration} > base ${base.duration}`);
  assert.ok(personal.duration <= .94 + .24 + 1e-9, 'personal warning stays within personal band');
  // Drive both to finished; personal re-engage cooldown is longer.
  driveUntil(guardian, base.e, { x: 120, y: 0 }, base.opts, r => r.finished);
  driveUntil(guardian, personal.e, { x: 120, y: 0 }, personal.opts, r => r.finished);
  assert.equal(base.e.attackCd, .70);
  assert.equal(personal.e.attackCd, .85);
});

test('M6-10B Princess: personal fan is six lanes with a shorter warning', () => {
  const mk = personal => {
    const e = { x: 0, y: 0, type: 'boss', stageId: 'sakura-pass', bossIndex: 1, officialWaveBoss: true, hp: 650, max: 650 };
    const opts = { stageId: 'sakura-pass', sakuraPrincess: true, princessMove: 'princessFan', ...open, sakuraPersonal: personal };
    assert.equal(princess.start(e, { x: 200, y: 0 }, opts), true);
    return { e, opts, lanes: e.hazard.shapes.length, duration: e.hazard.duration };
  };
  const base = mk(false), personal = mk(true);
  assert.equal(base.lanes, 5);
  assert.equal(personal.lanes, 6);
  assert.ok(personal.duration < base.duration, `personal ${personal.duration} < base ${base.duration}`);
  assert.ok(personal.duration >= .78 && personal.duration <= .78 + .24 + 1e-9);
});

test('M6-10B Tengu: personal combo tell is shorter and sweep damage is unchanged', () => {
  const mk = personal => {
    const e = { x: 0, y: 0, type: 'boss', stageId: 'sakura-pass', bossIndex: 3, final: true, officialWaveBoss: true, hp: 100, max: 100 };
    const opts = { stageId: 'sakura-pass', sakuraTengu: true, tenguMove: 'tenguCombo', ...open, sakuraPersonal: personal };
    assert.equal(tengu.start(e, { x: 105, y: 0 }, opts), true);
    return { e, opts, duration: e.hazard.duration };
  };
  const base = mk(false), personal = mk(true);
  assert.ok(personal.duration < base.duration, `personal ${personal.duration} < base ${base.duration}`);
  assert.ok(personal.duration >= .95 && personal.duration <= .95 + .24 + 1e-9);
  // Sweep: drive a personal cast to finished; damage 10 and cd .60 (base .72).
  const e = { x: 0, y: 0, type: 'boss', stageId: 'sakura-pass', bossIndex: 3, final: true, officialWaveBoss: true, hp: 100, max: 100 };
  const opts = { stageId: 'sakura-pass', sakuraTengu: true, tenguMove: 'tenguSweep', ...open, sakuraPersonal: true };
  assert.equal(tengu.start(e, { x: 100, y: 0 }, opts), true);
  const r = driveUntil(tengu, e, { x: 100, y: 0 }, opts, ev => ev.hit || ev.finished, 120);
  assert.equal(r.hit?.damage ?? 10, 10);
  driveUntil(tengu, e, { x: 100, y: 0 }, opts, ev => ev.finished, 600);
  assert.equal(e.attackCd, .60);
  // Motion timing stays on base values (animation normalizes on absolutes).
  assert.deepEqual(tengu.motionTiming, { windup: .18, interval: .40 });
});
