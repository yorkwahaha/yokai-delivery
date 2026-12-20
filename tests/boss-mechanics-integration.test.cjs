'use strict';
// S3-S8 boss mechanics lab integration: DEV gate routing through the shared
// BOSS_MECHANICS runtime into BOSS_AI / SAKURA_BOSS_AI, candidate hazard
// stamps, complete render zones, half-HP one-time transitions, restart
// resets, and gate-off fallthrough to the shipped paths.
const test = require('node:test');
const assert = require('node:assert/strict');

const ai = require('../js/boss-ai.js');
require('../js/boss-mechanics-s3-tengu.js');
require('../js/boss-mechanics-s4-bamboo.js');
require('../js/boss-mechanics-s5-shuten.js');
require('../js/boss-mechanics-s6-snow-lion.js');
require('../js/boss-mechanics-s7-ferry.js');
require('../js/boss-mechanics-s8-yomi-core.js');
const mech = require('../js/boss-mechanics.js');
const gate = require('../js/dev-mode.js');

const openOpts = (extra = {}) => ({
  escapeBlocked: () => false, blocked: () => false,
  playerWalkSpeed: 230, stagger: {}, now: 0, ...extra
});

function simulate(e, p, opts, seconds = 30) {
  const hits = [];
  let started = false, finished = false;
  for (let i = 0; i < seconds * 60; i++) {
    opts.now = i / 60; // stagger clocks read options.now; it must advance
    const r = ai.step(e, p, 1 / 60, opts);
    if (!r) continue;
    if (r.started) started = true;
    if (r.hit) hits.push(r.hit);
    if (r.hits) hits.push(...r.hits);
    if (r.finished) { finished = true; break; }
  }
  return { hits, started, finished };
}

test('DEV gate: bossMechanicsEnabled is loopback+dev+exact param, isolated save, never public HD-2D', () => {
  const loc = (host, port, q) => ({ hostname: host, port: String(port), search: '?' + q, pathname: '/' });
  const on = loc('127.0.0.1', 8914, 'dev=1&stage=bamboo-maze&bossMechanics=1');
  assert.equal(gate.bossMechanicsEnabled(on), true);
  assert.equal(gate.sessionKey(on), 'yokai-delivery-dev-bossmechanics-v1');
  assert.notEqual(gate.sessionKey(on), gate.OFFICIAL_KEY);
  assert.equal(gate.isPublicHD2D(on), false);
  assert.equal(gate.bossMechanicsEnabled(loc('127.0.0.1', 8914, 'dev=1&stage=bamboo-maze')), false);
  assert.equal(gate.bossMechanicsEnabled(loc('example.org', 8914, 'dev=1&bossMechanics=1')), false);
  assert.equal(gate.bossMechanicsEnabled(loc('127.0.0.1', 8914, 'dev=1&bossMechanics=2')), false);
  assert.equal(gate.bossMechanicsEnabled(loc('127.0.0.1', 8914, 'dev=1&bossMechanics=1&bossMechanics=1')), false);
  // Exact HD lab entries tolerate the one extra gate parameter only.
  const kyoto = loc('127.0.0.1', 8861, 'dev=1&hd2d=v09&bossMechanics=1');
  assert.equal(gate.hd2dLateStage(kyoto).stage, 'hyakki-kyoto');
  assert.equal(gate.hd2dLabVersion(kyoto), 'v09');
  assert.equal(gate.hd2dLateStage(loc('127.0.0.1', 8861, 'dev=1&hd2d=v09&x=1')), null);
  const tengu = loc('127.0.0.1', 8858, 'dev=1&hd2d=v08&sakuraBoss=c3a&bossMechanics=1');
  assert.equal(gate.sakuraBossTrial(tengu), 'c3a');
  assert.equal(gate.hd2dLabVersion(tengu), 'v08');
  assert.equal(gate.isUniversalBossLab(loc('127.0.0.1', 8914, 'dev=1&bossLab=configure&bossMechanics=1')), true);
  assert.equal(gate.isUniversalBossLab(loc('127.0.0.1', 8914, 'dev=1&bossLab=configure&bossMechanics=2')), false);
});

test('shared runtime: gate off declines (undefined start / null step), gate on stamps every stage', () => {
  assert.equal(mech.gateEnabled({ bossMechanics: true }), true);
  assert.equal(mech.gateEnabled({ bossMechanics: false }), false);
  assert.equal(mech.gateEnabled({}), false);
  const moves = mech.movesByStage();
  assert.deepEqual(Object.keys(moves).sort(), ['bamboo-maze', 'hyakki-kyoto', 'sakura-pass', 'snow-temple', 'spirit-ferry', 'yomi']);
  assert.equal(moves['sakura-pass'].tenguPhantom, '幻櫻分身・真假妖斬');
  assert.equal(moves['snow-temple']['ice-claw'], '冰爪');
  assert.equal(moves.yomi.judgment, '黃泉審判');
  assert.deepEqual(Object.values(mech.modulesLoaded()).every(Boolean), true);
});

test('S3: lab dispatch outranks shipped tengu, phantom/storm hazards are stamped, half snapshot latches once', () => {
  const boss = (hp = 100) => ({ type: 'boss', stageId: 'sakura-pass', officialWaveBoss: true, bossIndex: 3, final: true, hp, max: 100, x: 0, y: 0 });
  const opts = move => openOpts({
    stageId: 'sakura-pass', sakuraTengu: true, bossMechanics: true, tenguLabMove: move,
    bossVisualFootOffsetY: 0, strikeClear: () => true, bounds: { minX: -2000, maxX: 2000, minY: -2000, maxY: 2000 }
  });
  const e = boss();
  assert.equal(ai.start(e, { x: 200, y: 0 }, opts('tenguPhantom')), true);
  assert.equal(e.hazard.kind, 'tenguPhantom');
  assert.equal(e.hazard.tenguLab, true);
  assert.equal(e.hazard.bossMechanicsCandidate, 'sakuraTenguLab');
  assert.equal(e.hazard.tengu, undefined);
  const zones = mech.renderZones(e.hazard);
  assert.equal(zones.filter(z => z.type === 'sector').length, 3);
  assert.equal(zones.filter(z => z.live).length, 1);
  // Same-object restart clears lab turn + half latch via the shared reset.
  assert.equal(mech.resetEnemy(e), true);
  assert.equal(e.hazard, undefined);
  assert.equal(e.tenguLabTurn, 0);

  const half = boss(50);
  assert.equal(ai.start(half, { x: 200, y: 0 }, opts('tenguStorm')), true);
  assert.equal(half.hazard.kind, 'tenguStorm');
  assert.equal(half.hazard.enragedAtStart, true);
  const storm = mech.renderZones(half.hazard)[0];
  assert.equal(storm.type, 'storm');
  assert.equal(storm.stepped, true);
  assert.equal(storm.samples, 16);
  assert.equal(storm.limits.length, 16);
  const run = simulate(half, { x: 0, y: 0 }, opts('tenguStorm'), 20);
  assert.equal(run.finished, true);
});

test('S4: bamboo demon candidate routes ahead of BAMBOO_COMBAT, prison walls block movement while active', () => {
  const boss = () => ({ type: 'boss', stageId: 'bamboo-maze', final: true, bossIndex: 3, trialBoss: { id: 'bamboo-warden' }, hp: 100, max: 100, x: 0, y: 0 });
  const off = boss();
  assert.equal(mech.start(off, { x: 150, y: 0 }, openOpts({ stageId: 'bamboo-maze', bossMechanics: false })), undefined);

  const e = boss();
  const opts = openOpts({ stageId: 'bamboo-maze', bossMechanics: true, forceMove: 'bambooPrison' });
  const started = ai.start(e, { x: 150, y: 0 }, opts);
  assert.ok(started);
  assert.equal(e.hazard.kind, 'bambooDemonDraft');
  assert.equal(e.hazard.bossMechanicsCandidate, 'bambooDemon');
  const zones = mech.renderZones(e.hazard);
  assert.ok(zones.some(z => z.paintShape === 'wallRect' && z.visualOnly === true));
  // Run the telegraph out with a stationary courier: walls rise, then the
  // active lane must be solid for movement but the corridor stays open.
  let wall = null;
  for (let i = 0; i < 60 * 4 && !wall; i++) {
    ai.step(e, { x: 150, y: 0 }, 1 / 60, opts);
    if (e.hazard?.phase === 'active') wall = mech.renderZones(e.hazard).find(z => z.paintShape === 'wallRect');
  }
  assert.ok(wall, 'prison walls render during active');
  assert.equal(mech.wallBlocked(e, wall.x, wall.y, 18), true);
  assert.equal(mech.wallBlocked(e, wall.x + 5000, wall.y + 5000, 18), false);
  assert.equal(mech.resetEnemy(e), true);
  assert.equal(e.hazard, undefined);
});

test('S5: shuten candidate routes ahead of kyoto procession, capsule zones keep both ends', () => {
  const e = { type: 'boss', stageId: 'hyakki-kyoto', final: true, bossIndex: 3, trialBoss: { id: 'shuten-doji' }, hp: 100, max: 100, x: 0, y: 0 };
  const opts = openOpts({ stageId: 'hyakki-kyoto', bossMechanics: true, forceMove: 'drunkenDance' });
  assert.ok(ai.start(e, { x: 180, y: 0 }, opts));
  assert.equal(e.hazard.kind, 'shutenDraft');
  assert.equal(e.hazard.bossMechanicsCandidate, 'shuten');
  const capsule = mech.renderZones(e.hazard).find(z => z.paintShape === 'capsule');
  assert.ok(capsule && Number.isFinite(capsule.endX) && Number.isFinite(capsule.endY) && capsule.paintR > 0);
  const run = simulate(e, { x: 180, y: 0 }, opts, 25);
  assert.ok(run.hits.length + Number(run.finished) > 0, 'dance resolves with a hit or a clean finish');

  const half = { ...e, hp: 50, hazard: undefined, shutenDraft: undefined };
  const festival = ai.start(half, { x: 180, y: 0 }, openOpts({ stageId: 'hyakki-kyoto', bossMechanics: true }));
  assert.ok(festival);
  assert.equal(half.hazard.move, 'ommaGreatFestival');
});

test('S6: snow lion candidate keeps snowTemple kind, forcing applies once, reset clears the slip tail', () => {
  const e = { type: 'boss', stageId: 'snow-temple', final: true, bossIndex: 3, trialBoss: { id: 'snow-mountain-lion', attack: 'blizzard-claws' }, hp: 100, max: 100, x: 0, y: 0 };
  const p = { x: 200, y: 0 };
  const opts = openOpts({ stageId: 'snow-temple', bossMechanics: true, lionMove: 'white-night-storm' });
  assert.ok(ai.start(e, p, opts));
  assert.equal(e.hazard.kind, 'snowTemple');
  assert.equal(e.hazard.bossMechanicsCandidate, 'snowLion');
  assert.equal(mech.isCandidateHazard(e.hazard), true);
  const points = mech.spatialPoints(e.hazard);
  assert.ok(points.length >= 2 && points.every(pt => Number.isFinite(pt.x) && pt.r >= 110));

  // Step into the storm active phase; the stored forcing must push P.
  let pushed = false;
  for (let i = 0; i < 60 * 6 && !pushed; i++) {
    const r = ai.step(e, p, 1 / 60, opts);
    if (r?.fromSnowLion) {
      const before = { x: p.x, y: p.y };
      window_applyStorm(p, opts);
      if (Math.hypot(p.x - before.x, p.y - before.y) > 0.01) pushed = true;
    }
  }
  function window_applyStorm(player, o) { require('../js/boss-mechanics-s6-snow-lion.js').applyPlayerForcing(player, 1 / 60, o); }
  assert.equal(pushed, true);

  p._snowLionSlipT = 0.9; p._snowLionSlipDir = { x: 1, y: 0 };
  mech.resetPlayer(p);
  assert.equal(p._snowLionSlipT, 0);
  assert.equal(p._snowLionSlipDir, null);
  assert.equal(mech.resetEnemy(e), true);
  assert.equal(e.hazard, undefined);
  assert.equal(e._snowLionCast, undefined);
});

test('S7: ferryman candidate owns its hazard, safe lantern + preview zones stay distinct, pull is exclusive-applied', () => {
  const mk = () => ({ type: 'boss', stageId: 'spirit-ferry', officialWaveBoss: true, bossIndex: 3, final: true, hp: 100, max: 100, x: 0, y: 0 });
  const e = mk();
  const opts = openOpts({ stageId: 'spirit-ferry', bossMechanics: true, ferryMove: 'ferryLantern', applyPull: true, bossVisualFootOffsetY: 0 });
  assert.ok(ai.start(e, { x: 220, y: 0 }, opts));
  assert.equal(e.hazard.ferry, true);
  assert.equal(e.hazard.bossMechanicsCandidate, 'ferryman');
  const zones = mech.renderZones(e.hazard);
  assert.ok(zones.some(z => z.safe === true && !z.preview), 'current beat carries the genuinely safe lantern');
  assert.ok(zones.some(z => z.preview === true && z.safe === false), 'future lantern is preview-only, never safe');

  const pullBoss = mk();
  const pullOpts = openOpts({ stageId: 'spirit-ferry', bossMechanics: true, ferryMove: 'ferryPull', applyPull: true, bossVisualFootOffsetY: 0 });
  const courier = { x: 260, y: 40 };
  assert.ok(ai.start(pullBoss, courier, pullOpts));
  const before = Math.hypot(courier.x - pullBoss.x, courier.y - pullBoss.y);
  for (let i = 0; i < 40; i++) ai.step(pullBoss, courier, 1 / 60, pullOpts);
  const after = Math.hypot(courier.x - pullBoss.x, courier.y - pullBoss.y);
  assert.ok(after < before, `applyPull drew the courier closer (${before.toFixed(1)} -> ${after.toFixed(1)})`);
  assert.equal(mech.resetEnemy(pullBoss), true);
});

test('S8: yomi core routes before the v2 signature path, phantom carries visual real/decoy, half shifts once', () => {
  const mk = (hp = 100) => ({ type: 'boss', stageId: 'yomi', final: true, bossIndex: 3, trialBoss: { id: 'language-core' }, hp, max: 100, x: 0, y: 0 });
  const e = mk();
  assert.equal(mech.start(e, { x: 180, y: 0 }, openOpts({ stageId: 'yomi', bossMechanics: false })), undefined);
  const opts = openOpts({ stageId: 'yomi', bossMechanics: true, yomiMove: 'phantom', bossVisualFootOffsetY: 0 });
  assert.ok(ai.start(e, { x: 180, y: 0 }, opts));
  assert.equal(e.hazard.kind, 'yomiCore');
  assert.equal(e.hazard.bossMechanicsCandidate, 'yomiCore');
  const zones = mech.renderZones(e.hazard);
  assert.ok(zones.length >= 2);
  for (const z of zones) {
    if (z.visual) assert.equal(z.visual === 'real', z.damage > 0);
  }
  assert.ok(zones.some(z => z.visual === 'real') && zones.some(z => z.visual === 'decoy'));

  // Lab forcing covers half-pool-only moves at full HP (judgment/bloodMoon),
  // without disturbing the one-time half shift below.
  const forced = mk(100);
  const forcedOpts = openOpts({ stageId: 'yomi', bossMechanics: true, yomiMove: 'judgment', bossVisualFootOffsetY: 0 });
  assert.ok(ai.start(forced, { x: 180, y: 0 }, forcedOpts));
  assert.equal(forced.hazard.move, 'judgment');
  assert.equal(forced.hazard.halfShift, false);
  assert.equal(mech.resetEnemy(forced), true);

  // Half-HP: first cast at full HP, then cross half; the next cast is the
  // single halfShift cast and healing does not re-arm it.
  const half = mk(100);
  const plain = openOpts({ stageId: 'yomi', bossMechanics: true, bossVisualFootOffsetY: 0 });
  assert.ok(ai.start(half, { x: 180, y: 0 }, plain));
  assert.equal(half.hazard.halfShift, false);
  simulate(half, { x: 180, y: 0 }, plain, 20);
  half.hp = 40;
  assert.ok(ai.start(half, { x: 180, y: 0 }, plain));
  assert.equal(half.hazard.halfShift, true);
  simulate(half, { x: 180, y: 0 }, plain, 25);
  half.hp = 90;
  assert.ok(ai.start(half, { x: 180, y: 0 }, plain));
  assert.equal(half.hazard.halfShift, false);
  // Same-object restart: shared reset clears cast/half state.
  assert.equal(mech.resetEnemy(half), true);
  assert.equal(half._yomiCoreCast, undefined);
  assert.equal(half._yomiHalfShifted, undefined);
});

test('every candidate move starts through BOSS_AI routing and resolves (hit or clean finish)', () => {
  const fixtures = {
    'sakura-pass': {
      boss: hp => ({ type: 'boss', stageId: 'sakura-pass', officialWaveBoss: true, bossIndex: 3, final: true, hp, max: 100, x: 0, y: 0 }),
      opts: move => openOpts({ stageId: 'sakura-pass', sakuraTengu: true, bossMechanics: true, tenguLabMove: move, tenguMove: move, bossVisualFootOffsetY: 0, strikeClear: () => true, bounds: { minX: -3000, maxX: 3000, minY: -3000, maxY: 3000 } })
    },
    'bamboo-maze': {
      boss: hp => ({ type: 'boss', stageId: 'bamboo-maze', final: true, bossIndex: 3, trialBoss: { id: 'bamboo-warden' }, hp, max: 100, x: 0, y: 0 }),
      opts: move => openOpts({ stageId: 'bamboo-maze', bossMechanics: true, forceMove: move })
    },
    'hyakki-kyoto': {
      boss: hp => ({ type: 'boss', stageId: 'hyakki-kyoto', final: true, bossIndex: 3, trialBoss: { id: 'shuten-doji' }, hp, max: 100, x: 0, y: 0 }),
      opts: move => openOpts({ stageId: 'hyakki-kyoto', bossMechanics: true, forceMove: move })
    },
    'snow-temple': {
      boss: hp => ({ type: 'boss', stageId: 'snow-temple', final: true, bossIndex: 3, trialBoss: { id: 'snow-mountain-lion', attack: 'blizzard-claws' }, hp, max: 100, x: 0, y: 0 }),
      opts: move => openOpts({ stageId: 'snow-temple', bossMechanics: true, lionMove: move })
    },
    'spirit-ferry': {
      boss: hp => ({ type: 'boss', stageId: 'spirit-ferry', officialWaveBoss: true, bossIndex: 3, final: true, hp, max: 100, x: 0, y: 0 }),
      opts: move => openOpts({ stageId: 'spirit-ferry', bossMechanics: true, ferryMove: move, applyPull: true, bossVisualFootOffsetY: 0 })
    },
    yomi: {
      boss: hp => ({ type: 'boss', stageId: 'yomi', final: true, bossIndex: 3, trialBoss: { id: 'yomi-word-soul-core' }, hp, max: 100, x: 0, y: 0 }),
      opts: move => openOpts({ stageId: 'yomi', bossMechanics: true, yomiMove: move, bossVisualFootOffsetY: 0 })
    }
  };
  const allowed = {
    'sakura-pass': ['tenguSweep', 'tenguCombo', 'tenguPhantom', 'tenguStorm', 'tenguDash'],
    'bamboo-maze': ['bambooDemonDraft'], 'hyakki-kyoto': ['shutenDraft'],
    'snow-temple': ['snowTemple'],
    'spirit-ferry': ['ferrySweep', 'ferryGuide', 'ferryRise', 'ferryLantern', 'ferryPull', 'ferryCrossing'],
    yomi: ['yomiCore']
  };
  for (const [stage, fx] of Object.entries(fixtures)) {
    for (const move of Object.keys(mech.movesByStage()[stage])) {
      let started = null;
      for (const hp of [100, 50]) {
        for (const at of [{ x: 110, y: 0 }, { x: 200, y: 0 }, { x: 0, y: 220 }, { x: -180, y: 60 }]) {
          const e = fx.boss(hp);
          const opts = fx.opts(move);
          const r = ai.start(e, at, opts);
          if (r && e.hazard && mech.isCandidateHazard(e.hazard)) { started = { e, at, opts }; break; }
          if (r && stage === 'sakura-pass' && ['tenguSweep', 'tenguCombo'].includes(move)) { started = { e, at, opts }; break; }
        }
        if (started) break;
      }
      assert.ok(started, `${stage}/${move} should start a candidate hazard`);
      assert.ok(allowed[stage].includes(started.e.hazard.kind), `${stage}/${move} kind ${started.e.hazard.kind}`);
      const run = simulate(started.e, started.at, started.opts, 60);
      assert.ok(run.hits.length > 0 || run.finished, `${stage}/${move} resolves (hits=${run.hits.length} finished=${run.finished})`);
    }
  }
});

test('gate off: shipped paths still own S4/S8 bosses (no candidate stamp, no kind hijack)', () => {
  const bamboo = { type: 'boss', stageId: 'bamboo-maze', final: true, bossIndex: 3, trialBoss: { id: 'bamboo-warden' }, hp: 100, max: 100, x: 0, y: 0 };
  const bambooOpts = openOpts({ stageId: 'bamboo-maze', bossMechanics: false, bambooC3a: true });
  ai.start(bamboo, { x: 150, y: 0 }, bambooOpts);
  assert.notEqual(bamboo.hazard?.bossMechanicsCandidate, 'bambooDemon');
  assert.notEqual(bamboo.hazard?.kind, 'bambooDemonDraft');

  const yomi = { type: 'boss', stageId: 'yomi', final: true, bossIndex: 3, trialBoss: { id: 'language-core' }, hp: 100, max: 100, x: 0, y: 0 };
  const yomiOpts = openOpts({ stageId: 'yomi', bossMechanics: false });
  ai.start(yomi, { x: 180, y: 0 }, yomiOpts);
  assert.notEqual(yomi.hazard?.kind, 'yomiCore');
  assert.equal(mech.isCandidateHazard(yomi.hazard), false);
});

test('eight-stage solo entry is exact loopback, isolated, and does not widen legacy motion gates', () => {
  const l=(search,hostname='127.0.0.1',pathname='/')=>({hostname,port:'8961',search,pathname});
  const q='?dev=1&bossLab=configure&bossMechanics=1&bossDuel=1';
  assert.equal(gate.isAllBossDuel(l(q)),true);
  assert.equal(gate.isUniversalBossLab(l(q)),true);
  assert.equal(gate.sessionKey(l(q)),'yokai-delivery-dev-bossduel-v1');
  assert.equal(gate.hd2dLabVersion(l(q)),null);
  assert.equal(gate.sakuraGuardianMotion(l(q)),true);
  assert.equal(gate.sakuraPrincessMotion(l(q)),true);
  assert.equal(gate.sakuraTenguMotion(l(q)),true);
  for (const off of [l(q,'example.org'),l(q,'127.0.0.1','/other.html'),l(q+'&extra=1'),
      l(q+'&bossDuel=1'),l(q.replace('bossDuel=1','bossDuel=2')),l(q.replace('bossMechanics=1','bossMechanics=2'))]) {
    assert.equal(gate.isAllBossDuel(off),false);
    assert.equal(gate.sakuraGuardianMotion(off),false);
  }
  assert.equal(gate.isAllBossDuel(l('?dev=1&bossLab=configure&bossMechanics=1')),false);
});

test('mini-boss duel is an exact opt-in with a separate save namespace', () => {
  const l=(search,hostname='127.0.0.1',pathname='/')=>({hostname,port:'8964',search,pathname});
  const legacy='?dev=1&bossLab=configure&bossMechanics=1&bossDuel=1';
  const q=legacy+'&bossMini=1';
  assert.equal(gate.isMiniBossDuel(l(q)),true);
  assert.equal(gate.isAllBossDuel(l(q)),true);
  assert.equal(gate.isUniversalBossLab(l(q)),true);
  assert.equal(gate.sessionKey(l(q)),'yokai-delivery-dev-bossmini-v1');
  assert.equal(gate.isMiniBossDuel(l(legacy)),false);
  assert.equal(gate.sessionKey(l(legacy)),'yokai-delivery-dev-bossduel-v1');
  for (const off of [l(q,'example.org'),l(q,'127.0.0.1','/other.html'),
      l(q+'&extra=1'),l(q+'&bossMini=1'),l(q+'&dev=1'),
      l(q.replace('bossMini=1','bossMini=0')),l(q.replace('bossDuel=1','bossDuel=0')),
      l(q.replace('bossMechanics=1','bossMechanics=0'))]) {
    assert.equal(gate.isMiniBossDuel(off),false);
    assert.equal(gate.isAllBossDuel(off),false);
    assert.notEqual(gate.sessionKey(off),'yokai-delivery-dev-bossmini-v1');
  }
});

test('S3 natural auto-start stamps delegated sweep/combo on the same tick, while gate-off retains original owner', () => {
  const boss=()=>({type:'boss',stageId:'sakura-pass',officialWaveBoss:true,bossIndex:3,final:true,hp:100,max:100,x:0,y:0,attackCd:0});
  const player={x:100,y:0};
  const opts=move=>openOpts({stageId:'sakura-pass',sakuraTengu:true,bossMechanics:true,tenguLabMove:move,bossVisualFootOffsetY:0,strikeClear:()=>true,bounds:{minX:-2000,maxX:2000,minY:-2000,maxY:2000}});
  for(const move of ['tenguSweep','tenguCombo']){
    const e=boss();
    const stepped=ai.step(e,player,1/60,opts(move));
    assert.equal(stepped.started,true,move);
    assert.equal(e.hazard.kind,move);
    assert.equal(e.hazard.tengu,true,'original attack behavior retained');
    assert.equal(e.hazard.bossMechanicsCandidate,'sakuraTenguLab');
    assert.equal(mech.isCandidateHazard(e.hazard),true);
  }
  const off=boss();
  const result=ai.step(off,player,1/60,{...opts('tenguSweep'),bossMechanics:false,tenguMove:'tenguSweep'});
  assert.equal(result.started,true);
  assert.equal(off.hazard.kind,'tenguSweep');
  assert.equal(off.hazard.bossMechanicsCandidate,undefined);
});
