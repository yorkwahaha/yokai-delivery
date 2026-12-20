'use strict';
// R3-C continuation A: S4 W2 inkGate GENUINE walking escape (no teleport; the
// integrated s4-boar-mini test only teleports the player onto the seam),
// plus exact final-candidate parity with bossMechanics ENABLED (the
// integrated test only proves final parity with bossMechanics=false).
// Actual canonical modules only; open-field. Does not duplicate W1/W3 tests.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

let ROOT = __dirname;
while (!fs.existsSync(path.join(ROOT, 'js', 'boss-ai.js'))) {
  const parent = path.dirname(ROOT);
  assert.notEqual(parent, ROOT, 'project root not found');
  ROOT = parent;
}
const world = { URLSearchParams };
world.window = world;
world.globalThis = world;
vm.createContext(world);
for (const name of ['game-combat-math', 'boss-roster-trial', 'boss-sakura', 'bamboo-combat',
                    'boss-mechanics-s4-bamboo', 'boss-mechanics', 'c3a-v2-signature', 'boss-ai']) {
  const file = path.join(ROOT, 'js', name + '.js');
  vm.runInContext(fs.readFileSync(file, 'utf8'), world, { filename: file });
}

const STAGE = 'bamboo-maze';
const DT = 0.01, WALK = 230, REACTION = 0.14, PR = 18;
const J = v => JSON.stringify(v);

function opts(extra = {}) {
  return {
    stageId: STAGE, c3aCandidate: true, c3aBossVersion: 'v2', bossMiniCandidate: true,
    bambooC3a: true, bossMechanics: false,
    blocked: () => false, escapeBlocked: () => false,
    playerWalkSpeed: WALK, speed: 58, ...extra,
  };
}
function fight(index, o, fields = {}, playerPos = { x: 160, y: 0 }) {
  const roster = world.BOSS_ROSTER_TRIAL.wave(STAGE, index);
  const boss = {
    type: 'boss', stageId: STAGE, bossIndex: index, trialBoss: roster,
    officialWaveBoss: true, final: index === 3, gatekeeper: index === 2,
    x: 0, y: 0, hp: 100, max: 100, speed: 58, attackCd: 0, ...fields,
  };
  const player = { ...playerPos };
  return { boss, player, opts: o, tick: () => world.BOSS_AI.step(boss, player, DT, o) };
}
// bamboo-combat contains() for inkGate/boarCut (rect-disk with player radius)
const inZone = (z, q, m = 0) =>
  Math.hypot(Math.max(0, Math.abs(q.x - z.x) - z.rx), Math.max(0, Math.abs(q.y - z.y) - z.ry)) <= PR + m;

// Run a full W2 cast. mode 'walk': during every telegraph, after REACTION,
// walk straight at 230 u/s toward the canonical walkingExit target (no dash,
// no teleport). mode 'stay': never move. mode 'seamCamp': escape the first
// telegraph into the seam strip, then stop (documents seam-lane punishment).
function runW2(f, mode) {
  const hits = []; let finished = false, sawInkGate = false, sawSeamLane = false;
  let target = null, teleElapsed = 0, teleKey = null, escapes = 0;
  for (let frame = 0; frame < 4000 && !finished; frame++) {
    const h = f.boss.hazard;
    if (h && h.kind === 'bambooCut' && h.inkGate === true || h && h.c3aV2Art === 'c3a-v2-bamboo-princess') sawInkGate = true;
    if (h && h.phase === 'telegraph') {
      const key = (h.zones || []).length + ':' + (h.zones?.[0]?.x ?? '') + ':' + (h.zones?.[0]?.y ?? '');
      if (key !== teleKey) {
        teleKey = key; teleElapsed = 0; target = null;
        const shouldWalk = mode === 'walk' || (mode === 'seamCamp' && !!h.seam);
        if (shouldWalk) {
          let pred;
          if (h.seam) { // initial 2-zone layout: target = seam strip rect (as in bamboo-combat start)
            const s = h.seam, vert = s.rx < s.ry;
            pred = q => Math.abs(q.x - s.x) <= (vert ? 14 : 100) && Math.abs(q.y - s.y) <= (vert ? 100 : 14);
          } else { // seam lane: target = outside the single lane zone (escape margin 4)
            sawSeamLane = true;
            const zones = (h.zones || []).map(z => ({ ...z }));
            pred = q => !zones.some(z => inZone(z, q, 4));
          }
          const exit = world.BOSS_AI.walkingExit(
            { x: f.player.x, y: f.player.y }, f.opts, h.remaining, h.remaining + 0.25, [pred]);
          assert.ok(exit, `canonical walkingExit exists (zones=${(h.zones||[]).length}, seam=${!!h.seam})`);
          target = { x: exit.x, y: exit.y }; escapes++;
        } else if (!h.seam) sawSeamLane = true;
      }
      teleElapsed += DT;
      if (target) {
        // reaction: stand still for REACTION seconds of this telegraph
        // (teleElapsed accumulates only while viewing this telegraph; the
        // target was computed at its start on the first frame).
        if (teleElapsed > REACTION) {
          const dx = target.x - f.player.x, dy = target.y - f.player.y, d = Math.hypot(dx, dy);
          if (d > 0) { const s = Math.min(d, WALK * DT); f.player.x += dx / d * s; f.player.y += dy / d * s; }
        }
      }
    }
    const zonesBefore = f.boss.hazard?.zones?.length;
    const r = f.tick();
    if (r.hit) hits.push({ damage: r.hit.damage, zones: zonesBefore, x: r.hit.x, y: r.hit.y });
    if (r.finished) finished = true;
  }
  assert.ok(finished, 'W2 cast finished');
  return { hits, sawInkGate, sawSeamLane, escapes };
}

test('S4 W2 inkGate: genuine 230u/s walking (0.14s reaction, no teleport) escapes both phases', () => {
  for (const [label, pos] of [['east', { x: 160, y: 0 }], ['north', { x: 0, y: 160 }]]) {
    const f = fight(1, opts(), {}, pos);
    const r = runW2(f, 'walk');
    assert.ok(r.sawInkGate, `${label}: inkGate cast engaged`);
    assert.ok(r.sawSeamLane, `${label}: seam lane phase engaged (walking escape must happen twice)`);
    assert.ok(r.escapes >= 2, `${label}: walked in both telegraphs (escapes=${r.escapes})`);
    assert.deepEqual(r.hits, [], `${label}: no hits when genuinely walking`);
    assert.equal(f.boss.hazard, undefined);
    assert.equal(f.boss.attackCd, 1.75);
  }
  // half HP does not change the escape requirement/result
  const half = fight(1, opts(), { hp: 50 });
  assert.deepEqual(runW2(half, 'walk').hits, [], 'half-HP: walking still escapes');
});

test('S4 W2 inkGate: staying at lock point is hit once by the first zones; camping the seam is hit by the seam lane', () => {
  const stay = fight(1, opts());
  const rs = runW2(stay, 'stay');
  assert.deepEqual(rs.hits.map(h => h.damage), [16], 'stationary: exactly one 16-dmg hit');
  assert.equal(rs.hits[0].zones, 2, 'stationary hit comes from the initial 2-zone layout');

  const camp = fight(1, opts());
  const rc = runW2(camp, 'seamCamp');
  assert.ok(rc.sawSeamLane, 'seam lane engaged');
  assert.deepEqual(rc.hits.map(h => h.damage), [16], 'seam camper: exactly one 16-dmg hit');
  assert.equal(rc.hits[0].zones, 1, 'seam-camp hit comes from the 1-zone seam lane (strip is not a safe camp)');
});

test('S4 W2 inkGate: fully boxed terrain suppresses the cast (no hazard, cd set)', () => {
  const boxed = fight(1, opts({ escapeBlocked: () => true }));
  const r = boxed.tick();
  assert.equal(r.started, false);
  assert.equal(boxed.boss.hazard, undefined);
  assert.equal(boxed.boss.attackCd, 1.75);
});

function finalTrace(o, fields) {
  const f = fight(3, o, fields);
  const trace = []; let finished = false;
  for (let i = 0; i < 6000 && !finished; i++) {
    const r = f.tick(); const h = f.boss.hazard;
    if (h) trace.push(J([h.kind, h.phase, h.zones, h.remaining, f.boss.x, f.boss.y, r.hit]));
    if (r.finished) finished = true;
  }
  assert.ok(finished, 'final cast finished');
  assert.equal(f.boss.hazard, undefined);
  return trace;
}

test('S4 final exact parity WITH bossMechanics enabled: mini flag on/off traces identical, candidate engaged', () => {
  assert.ok(world.BOSS_MECHANICS, 'dispatcher loaded');
  assert.equal(world.BOSS_MECHANICS.modulesLoaded().bambooDemon, true, 'bamboo demon module loaded');
  for (const hp of [100, 50]) {
    const miniOn = opts({ bossMechanics: true, bossMiniCandidate: true });
    const miniOff = opts({ bossMechanics: true, bossMiniCandidate: false, c3aBossVersion: 'baseline' });
    const tOn = finalTrace(miniOn, { hp });
    const tOff = finalTrace(miniOff, { hp });
    assert.ok(tOn.length > 0, `hp=${hp}: trace non-empty`);
    assert.equal(JSON.parse(tOn[0])[0], 'bambooDemonDraft', `hp=${hp}: candidate module actually engaged (not shipped fallback)`);
    assert.equal(J(tOn), J(tOff), `hp=${hp}: bossMiniCandidate flag does not alter the bossMechanics final trace`);
  }
  // control: with the gate OFF the shipped bamboo layer owns the final (different kind)
  const control = fight(3, opts({ bossMechanics: false }), { hp: 100 });
  assert.equal(control.tick().started, true);
  assert.notEqual(control.boss.hazard?.kind, 'bambooDemonDraft', 'gate-off control is shipped bamboo, proving the parity test engaged the candidate');
});
