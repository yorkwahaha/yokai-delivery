'use strict';
// Focused regression for the 2026-12-14 Codex-friend Sol High review of the
// S3-S8 boss mechanics integration (accepted-review.json): S3 HD warning
// bounds, candidate save/lab isolation, S4 prison wall movement wiring,
// S5 dance relock exit proof, S6 reading/frozen freeze, S7 paint==hit
// extents, S4 HD Boss Lab combo gate, and autoplay candidate evidence.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const ai = require('../js/boss-ai.js');
require('../js/boss-mechanics-s3-tengu.js');
require('../js/boss-mechanics-s4-bamboo.js');
require('../js/boss-mechanics-s5-shuten.js');
const lion = require('../js/boss-mechanics-s6-snow-lion.js');
const ferry = require('../js/boss-mechanics-s7-ferry.js');
require('../js/boss-mechanics-s8-yomi-core.js');
const mech = require('../js/boss-mechanics.js');
const gate = require('../js/dev-mode.js');
const shuten = require('../js/boss-mechanics-s5-shuten.js');
const { hazardRisk } = require('../tools/lab/autoplay-policy.cjs');

const L = (hostname, port, search) => ({ hostname, port: String(port), search, pathname: '/' });
const openOpts = (extra = {}) => ({
  escapeBlocked: () => false, blocked: () => false,
  playerWalkSpeed: 230, stagger: {}, now: 0, ...extra
});

function loadRenderer() {
  const canvas = () => {
    const ctx = new Proxy({ globalAlpha: 1, drawImage() {}, createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }), createPattern: () => ({}), measureText: () => ({ width: 40 }) },
      { get: (o, k) => k === 'isContextLost' ? o[k] : o[k] ?? (() => {}) });
    return { width: 0, height: 0, getContext: () => ctx, addEventListener() {}, ctx };
  };
  const main = canvas();
  const env = { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, ART: {},
    UI: { readableFont: () => '21px serif' }, document: { createElement: canvas, addEventListener() {} },
    matchMedia: () => ({ matches: false, addEventListener() {} }) };
  env.window = env;
  vm.createContext(env);
  for (const name of ['viewport', 'stage-route-layouts', 'renderer'])
    vm.runInContext(fs.readFileSync(`js/${name}.js`, 'utf8'), env);
  env.RENDERER.init(main);
  return env.RENDERER;
}

test('F1: sakuraWarningBounds is finite and covers every S3 lab shape (HD sheet never rejects)', () => {
  const RENDERER = loadRenderer();
  const boss = hp => ({ type: 'boss', stageId: 'sakura-pass', officialWaveBoss: true, bossIndex: 3, final: true, hp, max: 100, x: 0, y: 0 });
  const opts = move => openOpts({
    stageId: 'sakura-pass', sakuraTengu: true, bossMechanics: true, tenguLabMove: move,
    bossVisualFootOffsetY: 0, strikeClear: () => true, bounds: { minX: -3000, maxX: 3000, minY: -3000, maxY: 3000 }
  });
  for (const move of ['tenguPhantom', 'tenguStorm', 'tenguDash']) {
    const e = boss(move === 'tenguStorm' ? 50 : 100);
    assert.equal(ai.start(e, { x: 200, y: 0 }, opts(move)), true, move);
    const h = e.hazard;
    assert.equal(h.tenguLab, true, move);
    const b = RENDERER.sakuraWarningBounds(h);
    assert.ok(b.every(Number.isFinite), `${move} bounds finite: ${b}`);
    assert.ok(b[2] > 0 && b[3] > 0, `${move} bounds positive: ${b}`);
    for (const s of h.shapes) {
      const reach = Number.isFinite(s.r) ? s.r : (s.reach || 0);
      const ex = Number.isFinite(s.endX) ? s.endX : s.x, ey = Number.isFinite(s.endY) ? s.endY : s.y;
      assert.ok(b[0] <= Math.min(s.x, ex) - h.x && b[1] <= Math.min(s.y, ey) - h.y &&
        b[0] + b[2] >= Math.max(s.x, ex) - h.x && b[1] + b[3] >= Math.max(s.y, ey) - h.y,
        `${move} bounds cover shape endpoints ${JSON.stringify(b)}`);
      assert.ok(b[2] >= reach || b[3] >= reach, `${move} bounds span the shape reach`);
    }
  }
  // Fallback path without h.r must not produce NaN padding either.
  const bare = RENDERER.sakuraWarningBounds({ kind: 'sakuraFan', x: 0, y: 0, angle: 0, shots: [{ angle: 0, length: 120 }] });
  assert.ok(bare.every(Number.isFinite) && bare[2] > 0 && bare[3] > 0, `bare bounds finite: ${bare}`);
});

test('F2: bossMechanics gate outranks every layered DEV save key; lab config shares the gate namespace', () => {
  const combos = [
    [L('127.0.0.1', 8858, '?dev=1&hd2d=v08&sakuraBoss=c3a'), L('127.0.0.1', 8858, '?dev=1&hd2d=v08&sakuraBoss=c3a&bossMechanics=1')],
    [L('127.0.0.1', 8860, '?dev=1&hd2d=s4br'), L('127.0.0.1', 8860, '?dev=1&hd2d=s4br&bossMechanics=1')],
    [L('127.0.0.1', 8861, '?dev=1&hd2d=v09'), L('127.0.0.1', 8861, '?dev=1&hd2d=v09&bossMechanics=1')],
    [L('127.0.0.1', 8940, '?dev=1&omamori=b12'), L('127.0.0.1', 8940, '?dev=1&omamori=b12&bossMechanics=1')],
    [L('127.0.0.1', 8940, '?dev=1&stage=bamboo-maze&s4br=1'), L('127.0.0.1', 8940, '?dev=1&stage=bamboo-maze&s4br=1&bossMechanics=1')]
  ];
  for (const [plain, gated] of combos) {
    assert.notEqual(gate.sessionKey(gated), gate.sessionKey(plain), JSON.stringify(gated));
    assert.equal(gate.sessionKey(gated), 'yokai-delivery-dev-bossmechanics-v1');
    assert.notEqual(gate.sessionKey(gated), gate.OFFICIAL_KEY);
  }
  assert.equal(gate.sessionKey(L('127.0.0.1', 8860, '?dev=1&hd2d=s4br')), 'yokai-hd2d-s4br-bamboo-maze-v1');
  const lab = fs.readFileSync('js/dev-boss-lab.js', 'utf8');
  assert.match(lab, /bossMechanicsEnabled\?\.\(location\) === true/);
  assert.match(lab, /sessionKey\(location\)\+":boss-lab-v1"/);
});

test('F7: exact S4 HD Boss Lab combo accepted on 8860/8960 only; plain s4br gate unchanged', () => {
  const combo = port => L('127.0.0.1', port, '?dev=1&hd2d=s4br&bossLab=configure&bossMechanics=1');
  for (const port of [8860, 8960]) {
    const loc = combo(port);
    assert.equal(gate.hd2dLabVersion(loc), 's4br', `port ${port}`);
    assert.equal(gate.isBambooBRHD2D(loc), true);
    assert.equal(gate.isBambooBRCDE(loc), true);
    assert.equal(gate.bambooRevision(loc), 'brcde');
    assert.equal(gate.isUniversalBossLab(loc), true);
    assert.equal(gate.requestedStage(loc, [{ id: 'bamboo-maze', type: 'stage' }]), 'bamboo-maze');
    assert.equal(gate.isPublicHD2D(loc), false);
    assert.equal(gate.sessionKey(loc), 'yokai-delivery-dev-bossmechanics-v1');
  }
  const negatives = [
    combo(8861),
    L('127.0.0.1', 8960, '?dev=1&hd2d=s4br'),
    L('127.0.0.1', 8960, '?dev=1&hd2d=s4br&bossMechanics=1'),
    L('127.0.0.1', 8960, '?dev=1&hd2d=s4br&bossLab=configure'),
    L('127.0.0.1', 8960, '?dev=1&hd2d=s4br&bossLab=configure&bossMechanics=2'),
    L('127.0.0.1', 8960, '?dev=1&hd2d=s4br&bossLab=1&bossMechanics=1'),
    L('127.0.0.1', 8960, '?dev=1&hd2d=s4br&bossLab=configure&bossMechanics=1&x=1'),
    L('127.0.0.1', 8960, '?dev=1&hd2d=s4br&bossLab=configure&bossMechanics=1&bossMechanics=1'),
    L('192.168.50.107', 8960, '?dev=1&hd2d=s4br&bossLab=configure&bossMechanics=1')
  ];
  for (const loc of negatives) {
    assert.notEqual(gate.hd2dLabVersion(loc), 's4br', JSON.stringify(loc));
    assert.equal(gate.isUniversalBossLab(loc), false, JSON.stringify(loc));
  }
  // serve-tilt private bamboo art follows the same referer gate.
  assert.match(fs.readFileSync('tools/serve-tilt.cjs', 'utf8'), /isBambooBRCDE\?\.\(ref\)/);
});

test('F3: S4 prison walls block via the shared helper and the player movement paths use it', () => {
  const e = { type: 'boss', stageId: 'bamboo-maze', final: true, bossIndex: 3, trialBoss: { id: 'bamboo-warden' }, hp: 100, max: 100, x: 0, y: 0 };
  const opts = openOpts({ stageId: 'bamboo-maze', bossMechanics: true, forceMove: 'bambooPrison' });
  assert.ok(ai.start(e, { x: 150, y: 0 }, opts));
  let wall = null;
  for (let i = 0; i < 60 * 4 && !wall; i++) {
    ai.step(e, { x: 150, y: 0 }, 1 / 60, opts);
    if (e.hazard?.phase === 'active')
      wall = mech.renderZones(e.hazard).find(z => z.paintShape === 'wallRect');
  }
  assert.ok(wall, 'active prison walls exist');
  assert.equal(mech.wallBlocked(e, wall.x, wall.y, 18), true);
  assert.equal(mech.wallBlocked(e, wall.x + 5000, wall.y + 5000, 18), false);
  // The courier's walk/dash loop and knockback both consult the same check.
  const game = fs.readFileSync('js/game.js', 'utf8');
  assert.match(game, /!bambooPlayerWallBlocked\(nx, P\.y, 18\)/);
  assert.match(game, /!bambooPlayerWallBlocked\(P\.x, ny, 18\)/);
  assert.match(game, /player && bambooPlayerWallBlocked\(e\.x\+dx, e\.y\+dy, radius\)/);
  assert.match(game, /mech\.wallBlocked\(e, x, y, r\) === true/);
});

test('F4: drunkenDance relock without a remaining-time walking exit keeps the verified telegraph lane', () => {
  const boss = () => ({ type: 'boss', stageId: 'hyakki-kyoto', final: true, bossIndex: 3, trialBoss: { id: 'shuten-doji' }, hp: 100, max: 100, x: 0, y: 0 });
  const wall = x => x > 250;
  const e = boss(), p = { x: 200, y: 0 };
  const opts = openOpts({ stageId: 'hyakki-kyoto', bossMechanics: true, forceMove: 'drunkenDance', blocked: wall, escapeBlocked: wall });
  assert.ok(ai.start(e, p, opts));
  const lane = e.hazard.lanes[0];
  const original = { x: lane.x, y: lane.y, zones: lane.zones.map(z => ({ ...z })), escapePoint: { ...lane.escapePoint } };
  e.x = 50;            // boss travelled since the cast
  p.x = 300;           // inside the blocked region: no walking exit exists
  ai.step(e, p, 1 / 60, opts);
  assert.equal(lane.x, original.x, 'unverified re-aim must not replace the telegraphed lane');
  assert.deepEqual(lane.zones, original.zones);
  assert.deepEqual(lane.escapePoint, original.escapePoint);
  assert.ok(!lane.zones.some(z => z._fallback), 'no fallback capsule became a hitbox');

  // Positive control: in open ground a relock with a verified exit applies.
  const e2 = boss(), p2 = { x: 200, y: 0 };
  const open = openOpts({ stageId: 'hyakki-kyoto', bossMechanics: true, forceMove: 'drunkenDance' });
  assert.ok(ai.start(e2, p2, open));
  const before = { ...e2.hazard.lanes[0].zones[0] };
  p2.x = 120; p2.y = 160;
  for (let i = 0; i < 6 && e2.hazard?.phase === 'telegraph'; i++) ai.step(e2, p2, 1 / 60, open);
  const zone = e2.hazard.lanes[0].zones[0];
  assert.ok(Math.abs(zone.endX - before.endX) + Math.abs(zone.endY - before.endY) > 1,
    'verified relock re-aims the capsule');
  assert.ok(Number.isFinite(e2.hazard.lanes[0].escapePoint?.warning), 'relocked lane keeps a verified exit warning');
  assert.equal(shuten.MOVES.drunkenDance, '醉鬼亂舞');
});

test('F5: snow lion step and forcing consumption both freeze on reading/frozen', () => {
  const e = { type: 'boss', stageId: 'snow-temple', final: true, bossIndex: 3, trialBoss: { id: 'snow-mountain-lion', attack: 'blizzard-claws' }, hp: 100, max: 100, x: 0, y: 0 };
  const p = { x: 200, y: 0 };
  const opts = openOpts({ stageId: 'snow-temple', bossMechanics: true, lionMove: 'white-night-storm' });
  assert.ok(ai.start(e, p, opts));
  const h = e.hazard;
  assert.equal(h.moveId, 'white-night-storm');
  const before = { t: h.t, remaining: h.remaining };
  for (const freeze of [{ reading: true }, { frozen: true }]) {
    const r = lion.step(e, p, 1 / 60, { ...opts, ...freeze });
    assert.ok(r, 'frozen step still returns a result object');
    assert.equal(h.t, before.t, JSON.stringify(freeze));
    assert.equal(h.remaining, before.remaining, JSON.stringify(freeze));
    assert.deepEqual([r.forcing.vx, r.forcing.vy], [0, 0]);
  }
  const walker = { x: 100, y: 100, _snowLionForcing: { vx: 120, vy: 0, slip: true, wind: true } };
  for (const freeze of [{ reading: true }, { frozen: true }, { paused: true }]) {
    assert.deepEqual(lion.applyPlayerForcing(walker, 1 / 60, { blocked: () => false, ...freeze }),
      { applied: false, movedX: 0, movedY: 0 }, JSON.stringify(freeze));
    assert.deepEqual([walker.x, walker.y], [100, 100]);
    assert.ok(walker._snowLionForcing, 'forcing not consumed while frozen');
  }
  const applied = lion.applyPlayerForcing(walker, 0.5, { blocked: () => false });
  assert.equal(applied.applied, true);
  assert.equal(walker.x, 160);
});

test('F6: ferry diagnostic paint extents equal the disk-expanded hit shapes', () => {
  const mk = () => ({ type: 'boss', stageId: 'spirit-ferry', officialWaveBoss: true, bossIndex: 3, final: true, hp: 100, max: 100, x: 0, y: 0 });
  const opts = openOpts({ stageId: 'spirit-ferry', bossMechanics: true, ferryMove: 'ferryRise', applyPull: true, bossVisualFootOffsetY: 0 });
  const e = mk();
  assert.ok(ai.start(e, { x: 220, y: 0 }, opts));
  const h = e.hazard;
  assert.equal(h.kind, 'ferryRise');
  const zones = mech.renderZones(h);
  const banks = zones.filter(z => z.type === 'rect' && !z.safe);
  assert.ok(banks.length >= 2);
  for (const z of banks) {
    assert.equal(z.paintShape, 'roundedRect');
    assert.equal(z.paintCornerR, 18);
    assert.equal(z.paintRx, z.rx + 18);
    assert.equal(z.paintRy, z.ry + 18);
  }
  const bank = banks[0];
  // Riverbank ry=52: a centre 62 out is hit (52+18) and inside the paint.
  assert.equal(ferry.hitsPlayer(h.shapes, { x: bank.x, y: bank.y + 62 }), true);
  // 71 out is neither hit nor painted.
  assert.equal(ferry.hitsPlayer(h.shapes, { x: bank.x, y: bank.y + 71 }), false);
  const ford = zones.find(z => z.safe === true);
  assert.ok(ford && ford.paintShape === undefined, 'safe ford keeps raw extents');

  const pull = mk();
  assert.ok(ai.start(pull, { x: 220, y: 0 }, openOpts({ stageId: 'spirit-ferry', bossMechanics: true, ferryMove: 'ferryPull', applyPull: true, bossVisualFootOffsetY: 0 })));
  const grip = mech.renderZones(pull.hazard).find(z => !z.safe);
  assert.ok(grip, 'ferryPull harmful zone exists');
  if (grip.type === 'circle') {
    assert.equal(grip.paintShape, 'disc');
    assert.equal(grip.paintR, grip.r + 18);
  }
});

test('F9: autoplay hazardRisk honours safe/preview/decoy/wall markers and capsule endpoints', () => {
  const at = (x, y) => ({ x, y });
  assert.equal(hazardRisk(at(100, 0), { candidate: 'ferryman', type: 'circle', x: 100, y: 0, r: 34, safe: true }), 0);
  assert.equal(hazardRisk(at(100, 0), { candidate: 'ferryman', type: 'circle', x: 100, y: 0, r: 34, safe: false, preview: true }), 0);
  assert.equal(hazardRisk(at(0, 0), { candidate: 'bambooDemon', type: 'rect', x: 0, y: 0, rx: 100, ry: 20, visualOnly: true }), 0);
  assert.equal(hazardRisk(at(0, 0), { candidate: 'yomiCore', type: 'circle', x: 0, y: 0, r: 42, visual: 'decoy' }), 0);
  assert.equal(hazardRisk(at(0, 0), { candidate: 'sakuraTenguLab', type: 'sector', x: 0, y: 0, r: 100, angle: 0, half: 1, phantom: true }), 0);
  const dash = { candidate: 'sakuraTenguLab', type: 'lane', x: 0, y: 0, endX: 380, endY: 0, r: 58 };
  assert.ok(hazardRisk(at(380, 0), dash) > 0.9, 'dash far endpoint is dangerous');
  assert.equal(hazardRisk(at(380, 260), dash), 0);
  const capsule = { candidate: 'shuten', paintShape: 'capsule', x: 0, y: 0, endX: 200, endY: 0, paintR: 60 };
  assert.ok(hazardRisk(at(200, 0), capsule) > 0.9, 'capsule far endpoint is dangerous');
  const painted = { candidate: 'ferryman', paintShape: 'roundedRect', x: 0, y: 0, paintRx: 220, paintRy: 70, paintCornerR: 18 };
  assert.ok(hazardRisk(at(0, 62), painted) >= 0.9, 'inside painted ferry rect (hit area) is dangerous');
  assert.equal(hazardRisk(at(0, 120), painted), 0);
  // Shipped (non-candidate) hazards keep the legacy risk branch.
  assert.ok(hazardRisk(at(0, 0), { x: 72, y: 0, rx: 62, ry: 50, remaining: .3 }) > 0);
});

test('F8 wiring: lab hit accounting is contact vs resolved oil/shield/invuln; autoplay verifies by final-boss owner', () => {
  const game = fs.readFileSync('js/game.js', 'utf8');
  assert.match(game, /row\.contacts \+= 1/);
  assert.match(game, /bossMechanicsResolveHit\(e, harborHitHazard \|\| e\.hazard, mechHitBefore\)/);
  assert.match(game, /final: !!enemy\.final, bossIndex: enemy\.bossIndex/);
  const autoplay = fs.readFileSync('tools/lab/autoplay.cjs', 'utf8');
  assert.match(autoplay, /final boss hazard without candidate mark/);
  assert.match(autoplay, /candidateVerified = bossMechanicsEvidence\.candidateCasts > 0/);
  assert.match(autoplay, /candidateContacts = sum\("contacts"\)/);
  assert.match(autoplay, /candidateOilHits = sum\("hits"\)/);
});
