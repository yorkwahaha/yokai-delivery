'use strict';
// R3-C focused tests: candidate cue router against the REAL S3-S8
// boss-mechanics state machines (canonical modules, read-only) plus the
// candidate overlay integration points. Run:
//   node --test scratch/muse-recovery-20261214/polish/A/tests/boss-mechanics-cue-router.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

// Works in both seats: scratch overlay (tests/ under polish/A) and, after
// integration, canonical tests/ at the repo root.
const CANDIDATE_ROOT = path.resolve(__dirname, '..', '..', '..', '..', '..');
const ROOT = fs.existsSync(path.join(CANDIDATE_ROOT, 'js', 'boss-ai.js'))
  ? CANDIDATE_ROOT : path.resolve(__dirname, '..');
const R = rel => path.join(ROOT, rel);
const ROUTER_PATH = fs.existsSync(path.join(__dirname, '..', 'candidate', 'js', 'boss-mechanics-cue-router.js'))
  ? '../candidate/js/boss-mechanics-cue-router.js' : '../js/boss-mechanics-cue-router.js';
const routerApi = require(ROUTER_PATH);
const ai = require(R('js/boss-ai.js'));
require(R('js/boss-sakura-tengu.js'));
require(R('js/boss-mechanics-s3-tengu.js'));
require(R('js/boss-mechanics-s4-bamboo.js'));
require(R('js/boss-mechanics-s5-shuten.js'));
require(R('js/boss-mechanics-s6-snow-lion.js'));
require(R('js/boss-mechanics-s7-ferry.js'));
require(R('js/boss-mechanics-s8-yomi-core.js'));
const mech = require(R('js/boss-mechanics.js'));
const gate = require(R('js/dev-mode.js'));
const signature = require(R('js/c3a-v2-signature.js'));

const openOpts = (extra = {}) => ({
  escapeBlocked: () => false, blocked: () => false,
  playerWalkSpeed: 230, stagger: {}, now: 0, ...extra
});

const SERVE_C3A_AUDIO = /^\/art\/dev-runtime\/audio\/sfx\/enemies\/(c3a-[a-z0-9-]+)\/\1__(?:warning|impact|phase)\.mp3$/;
const AUDIO_NAME_GATE = /^(shikigami|bamboo|kyoto|c3a)[A-Z_]/;
const HAS_DEV_ASSETS = fs.existsSync(R('art/dev-runtime'));
const DEV_CUE_IDS = [
  'c3a-v2-flower-tengu', 'c3a-v2-shuten-doji', 'c3a-v2-snow-lion',
  'c3a-v2-ghost-ferryman', 'c3a-v2-language-core'
];
const CUE_ROLES = ['warning', 'impact', 'phase'];
const devCue = (id, role) => `art/dev-runtime/audio/sfx/enemies/${id}/${id}__${role}.mp3`;
// A virtual media bundle backed by distinct public MP3 files. Its URL set is
// independent of FINAL_MEDIA so an invented or cross-routed cue still fails.
const CUE_FIXTURE = new Map(DEV_CUE_IDS
  .flatMap(id => CUE_ROLES.map(role => devCue(id, role)))
  .map((url, i) => [url, `assets/audio/delivery/night-town/${String(i + 1).padStart(2, '0')}.mp3`]));

function readCue(mediaPath, label) {
  if (!HAS_DEV_ASSETS && mediaPath.startsWith('art/dev-runtime/')) {
    assert.ok(CUE_FIXTURE.has(mediaPath), `fixture cue exists: ${mediaPath}`);
    assert.match('/' + mediaPath, SERVE_C3A_AUDIO);
    mediaPath = CUE_FIXTURE.get(mediaPath);
  }
  assert.ok(fs.existsSync(R(mediaPath)), label);
  return fs.readFileSync(R(mediaPath));
}

function assertCueFiles(cues) {
  for (const cue of cues) {
    assert.match(cue.name, AUDIO_NAME_GATE, `audio name gate: ${cue.name}`);
    if (cue.path.startsWith('art/dev-runtime/')) {
      assert.match('/' + cue.path, SERVE_C3A_AUDIO, `serve allowlist: ${cue.path}`);
    } else {
      assert.match(cue.path, /^assets\/audio\/sfx\/enemies\/bamboo-warden\//, `shipped bamboo path: ${cue.path}`);
    }
    assert.ok(readCue(cue.path, `file exists: ${cue.path}`).length > 0, cue.path);
    const expected = cue.role === 'warning' ? 0.40 : cue.role === 'phase' ? 0.48 : (cue.mediaId ? 0.58 : 0.65);
    assert.equal(cue.volume, expected, `volume ${cue.role} (${cue.path})`);
  }
}

// Drive one forced cast through BOSS_AI routing (dispatcher -> owner module),
// feeding every stepped snapshot to a fresh router instance.
function driveCast(stageId, boss, optsFor, move, hp = 100, router = routerApi.createRouter()) {
  const positions = [{ x: 110, y: 0 }, { x: 200, y: 0 }, { x: 0, y: 220 }, { x: -180, y: 60 }];
  for (const pos of positions) {
    const e = boss(hp);
    const p = { ...pos };
    const opts = optsFor(move);
    if (!ai.start(e, p, opts)) continue;
    assert.equal(mech.isCandidateHazard(e.hazard), true, `${stageId}/${move} candidate hazard`);
    const cues = [];
    const seenMoves = new Set();
    let finished = false;
    // ai.start already consumed the started frame; first step doubles as it.
    for (let i = 0; i < 60 * 45; i++) {
      opts.now = i / 60;
      const oldPhase = e.hazard?.phase;
      const stepped = ai.step(e, p, 1 / 60, opts) || {};
      const out = router.observe({
        gate: true, stageId, enemy: e, hazard: e.hazard, stepped, oldPhase,
        inferKey: mech.inferKey(e.hazard), isCandidate: mech.isCandidateHazard(e.hazard)
      });
      cues.push(...out.cues);
      if (e.hazard?.move || e.hazard?.moveId || e.hazard?.kind) seenMoves.add(e.hazard.move || e.hazard.moveId || e.hazard.kind);
      if (stepped.finished) { finished = true; break; }
    }
    return { cues, finished, enemy: e, moves: seenMoves };
  }
  return null;
}

const FIXTURES = {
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

test('media table matches signature final ids, dispatcher kinds, and distinct cue bytes', () => {
  assert.deepEqual(routerApi.CANDIDATE_KINDS, mech.CANDIDATE_KINDS);
  const hashes = new Set();
  for (const [stage, entry] of Object.entries(routerApi.FINAL_MEDIA)) {
    const sigId = signature.mediaForStage(stage)[3];
    if (stage === 'bamboo-maze') {
      assert.equal(sigId, null, 'S4 final has no c3a-v2 media');
      assert.equal(entry.mediaId, null);
    } else {
      assert.equal(entry.mediaId, sigId, `${stage} final media`);
    }
    const paths = routerApi.pathsForStage(stage);
    if (sigId) assert.deepEqual(paths, { mediaId: sigId,
      ...Object.fromEntries(CUE_ROLES.map(role => [role, devCue(sigId, role)])) });
    for (const role of CUE_ROLES) {
      if (!paths[role]) continue;
      const h = crypto.createHash('sha256').update(readCue(paths[role], `${stage}/${role} exists`)).digest('hex');
      assert.ok(!hashes.has(h), `distinct file ${paths[role]}`);
      hashes.add(h);
    }
  }
});

test('gate: exact loopback DEV route only; router refuses gate-off and non-candidates', () => {
  const loc = (host, q) => ({ hostname: host, port: '8914', search: '?' + q, pathname: '/' });
  assert.equal(gate.bossMechanicsEnabled(loc('127.0.0.1', 'dev=1&bossMechanics=1')), true);
  assert.equal(gate.bossMechanicsEnabled(loc('example.org', 'dev=1&bossMechanics=1')), false);
  assert.equal(gate.bossMechanicsEnabled(loc('127.0.0.1', 'dev=1')), false);
  assert.equal(gate.bossMechanicsEnabled(loc('127.0.0.1', 'dev=1&bossMechanics=1&bossMechanics=1')), false);
  const rt = routerApi.createRouter();
  const hazard = { kind: 'yomiCore', move: 'yinYang', phase: 'telegraph', index: 0 };
  assert.equal(rt.observe({ gate: false, stageId: 'yomi', enemy: {}, hazard, stepped: { started: true } }).handled, false);
  assert.equal(rt.observe({ gate: true, stageId: 'yomi', enemy: {}, hazard: { kind: 'lateStage', phase: 'telegraph' }, stepped: { started: true } }).handled, false);
  // S1/S2 stages have no entry: never handled (preserved shipped cues).
  assert.equal(rt.observe({ gate: true, stageId: 'night-town', enemy: {}, hazard, stepped: { started: true } }).handled, false);
  // Mini waves: signature hazards are not bossMechanics candidates.
  assert.equal(rt.observe({ gate: true, stageId: 'bamboo-maze', enemy: {}, hazard: { kind: 'c3aSignature', phase: 'telegraph', index: 0 }, stepped: { started: true } }).handled, false);
});

test('every S3-S8 final move: warning per beat, impact per beat/shot, each exactly once', () => {
  const counts = {};
  for (const [stage, fx] of Object.entries(FIXTURES)) {
    for (const move of Object.keys(mech.movesByStage()[stage])) {
      const run = driveCast(stage, fx.boss, fx.opts, move);
      assert.ok(run, `${stage}/${move} starts in open field`);
      assert.equal(run.finished, true, `${stage}/${move} finished`);
      assert.ok(run.moves.has(move), `${stage}/${move} actual move observed: ${[...run.moves]}`);
      const { cues } = run;
      counts[`${stage}/${move}`] = cues.length;
      assertCueFiles(cues);
      const warnings = cues.filter(c => c.role === 'warning');
      const impacts = cues.filter(c => c.role === 'impact');
      assert.ok(warnings.length >= 1, `${stage}/${move} warning dispatched (${JSON.stringify(cues.map(c => c.role))})`);
      assert.ok(impacts.length >= 1, `${stage}/${move} impact dispatched`);
      // No per-frame repeats: warning keys (beat) unique; impacts unique by
      // (beat) except S3 shots which are unique by shot index.
      assert.equal(new Set(warnings.map(c => c.beat)).size, warnings.length, `${stage}/${move} warning dedupe`);
      if (stage === 'sakura-pass') {
        assert.equal(warnings.length, 1, `${stage}/${move} single warning per cast`);
        assert.equal(new Set(impacts.map(c => c.shot)).size, impacts.length, `${stage}/${move} shot dedupe`);
        assert.ok(impacts.every(c => c.shot !== null), 'S3 impacts carry shot index');
        if (move === 'tenguCombo') assert.ok(impacts.length <= 5, 'combo capped at 5 shots');
      } else {
        assert.equal(new Set(impacts.map(c => c.beat)).size, impacts.length, `${stage}/${move} impact dedupe`);
      }
      // Warning always precedes its beat impact.
      for (const imp of impacts) {
        if (stage === 'sakura-pass') continue;
        const wi = cues.findIndex(c => c.role === 'warning' && c.beat === imp.beat);
        assert.ok(wi >= 0 && wi < cues.indexOf(imp), `${stage}/${move} warning before impact beat ${imp.beat}`);
      }
    }
  }
  // S3 combo at half HP fires the full five-shot pattern exactly once each.
  const combo = driveCast('sakura-pass', FIXTURES['sakura-pass'].boss, FIXTURES['sakura-pass'].opts, 'tenguCombo', 50);
  assert.ok(combo, 'half-HP combo starts');
  assert.deepEqual(combo.cues.filter(c => c.role === 'impact').map(c => c.shot), [0, 1, 2, 3, 4]);
  assert.equal(combo.cues.filter(c => c.role === 'warning').length, 1);
});

test('half/phase: exactly once per enemy latch, heal + re-cross never re-fires', () => {
  // S3 enragedNow
  {
    const rt = routerApi.createRouter();
    const fx = FIXTURES['sakura-pass'];
    const first = driveCast('sakura-pass', fx.boss, fx.opts, 'tenguStorm', 50, rt);
    assert.equal(first.cues.filter(c => c.role === 'phase').length, 1, 'S3 phase once');
    first.enemy.hp = 100; first.enemy.attackCd = 0;
    const second = driveCast('sakura-pass', hp => first.enemy, fx.opts, 'tenguStorm', 100, rt);
    assert.ok(second);
    first.enemy.hp = 50;
    const third = driveCast('sakura-pass', hp => first.enemy, fx.opts, 'tenguPhantom', 50, rt);
    assert.equal(third.cues.filter(c => c.role === 'phase').length, 0, 'S3 no re-fire after heal');
  }
  // S5 festival intro
  {
    const run = driveCast('hyakki-kyoto', FIXTURES['hyakki-kyoto'].boss, FIXTURES['hyakki-kyoto'].opts, 'ommaGreatFestival', 50);
    assert.ok(run);
    assert.equal(run.cues.filter(c => c.role === 'phase').length, 1, 'S5 phase once');
    assertCueFiles(run.cues);
  }
  // S6 phase2 latch
  {
    const run = driveCast('snow-temple', FIXTURES['snow-temple'].boss, FIXTURES['snow-temple'].opts, 'ice-claw', 50);
    assert.ok(run);
    assert.equal(run.cues.filter(c => c.role === 'phase').length, 1, 'S6 phase once');
  }
  // S7 halfTriggered
  {
    const run = driveCast('spirit-ferry', FIXTURES['spirit-ferry'].boss, FIXTURES['spirit-ferry'].opts, 'ferrySweep', 50);
    assert.ok(run);
    assert.equal(run.cues.filter(c => c.role === 'phase').length, 1, 'S7 phase once');
  }
  // S8 halfShift cast
  {
    const fx = FIXTURES.yomi;
    const e = fx.boss(100);
    const opts = fx.opts('yinYang');
    assert.ok(ai.start(e, { x: 180, y: 0 }, opts));
    for (let i = 0; i < 60 * 20 && e.hazard; i++) ai.step(e, { x: 180, y: 0 }, 1 / 60, { ...opts, now: i / 60 });
    e.hp = 40; e.attackCd = 0;
    const run = driveCast('yomi', hp => e, fx.opts, 'bloodMoon', 40);
    assert.ok(run);
    assert.equal(run.cues.filter(c => c.role === 'phase').length, 1, 'S8 phase once on halfShift');
  }
  // S4 seal intro: deliberate silence on phase (no distinct shipped file),
  // but warning/impact still owned via shipped bamboo-warden files.
  {
    const run = driveCast('bamboo-maze', FIXTURES['bamboo-maze'].boss, FIXTURES['bamboo-maze'].opts, 'bambooSeal', 50);
    assert.ok(run);
    assert.equal(run.cues.filter(c => c.role === 'phase').length, 0, 'S4 phase silent (no file)');
    assert.ok(run.cues.some(c => c.role === 'warning') && run.cues.some(c => c.role === 'impact'), 'S4 shipped cues owned');
    assert.ok(run.cues.every(c => c.mediaId === null && c.path.startsWith('assets/audio/sfx/enemies/bamboo-warden/')), 'S4 shipped actor files only');
  }
});

test('fallback: missing file drops the cue and handled=false lets legacy mapping run', () => {
  const rt = routerApi.createRouter({ exists: () => false });
  const hazard = { kind: 'shutenDraft', move: 'oniWineFlame', phase: 'telegraph', index: 0, lanes: [] };
  const out = rt.observe({ gate: true, stageId: 'hyakki-kyoto', enemy: { final: true }, hazard, stepped: { started: true, cues: ['shuten-warning'] } });
  assert.equal(out.handled, false);
  assert.deepEqual(out.cues, []);
  // Per-frame repeat guard: identical observations never re-dispatch.
  const rt2 = routerApi.createRouter();
  const h2 = { kind: 'yomiCore', move: 'yinYang', phase: 'telegraph', t: 0, duration: 1, index: 0 };
  const e2 = { final: true };
  let total = 0;
  for (let i = 0; i < 30; i++) {
    const out = rt2.observe({ gate: true, stageId: 'yomi', enemy: e2, hazard: h2, stepped: {} });
    assert.equal(out.handled, true, 'legacy fallback must stay suppressed even after dedupe');
    total += out.cues.length;
  }
  assert.equal(total, 1, '30 identical telegraph frames -> 1 warning');
});

test('overlay: game.js/index.html carry the exact integration anchors; canonical untouched', () => {
  const overlayGame = path.join(__dirname, '..', 'candidate', 'js', 'game.js');
  const integrated = !fs.existsSync(overlayGame);
  const game = fs.readFileSync(integrated ? R('js/game.js') : overlayGame, 'utf8');
  const index = fs.readFileSync(integrated ? R('index.html') : path.join(__dirname, '..', 'candidate', 'index.html'), 'utf8');
  const must = [
    'window.BOSS_MECHANICS_CUE_ROUTER?.observe({',
    'const bossMechanicsCueHandled = bossMechanicsCue?.handled === true;',
    'AUDIO.playOptionalCue?.(cue.name, cue.path, cue.volume);',
    'const finalCuePaths = window.BOSS_MECHANICS_CUE_ROUTER?.pathsForStage(stageId);',
    'e.hazard?.bossMechanicsCandidate === "shuten" && stepped?.cues?.length) {',
    'if (soundHazard?.tenguLab) {',
    'if (!bossMechanicsCueHandled) AUDIO.sakuraFanWarn?.();'
  ];
  for (const s of must) assert.ok(game.includes(s), `overlay game.js contains: ${s}`);
  for (const s of [
    'if (bossMechanicsGate && e.hazard?.bossMechanicsCandidate === "shuten" && stepped?.cues?.length) {',
    'if (soundHazard?.tenguLab && !bossMechanicsCueHandled) {'
  ]) assert.ok(!game.includes(s), `legacy unguarded form replaced: ${s}`);
  assert.equal((game.match(/bossMechanicsCueHandled/g) || []).length >= 8, true, 'all legacy candidate branches guarded');
  const routerTag = '<script src="js/boss-mechanics-cue-router.js?v=20261214-cuerouter1"></script>';
  assert.equal(index.split(routerTag).length - 1, 1, 'router script tag once');
  assert.ok(index.indexOf('js/boss-mechanics.js') < index.indexOf(routerTag), 'router loads after dispatcher');
  if (integrated) {
    assert.ok(fs.existsSync(R('js/boss-mechanics-cue-router.js')), 'router integrated at canonical path');
    return;
  }
  // Scratch seat: canonical files must still hash to the recorded baseline.
  const sha = p => crypto.createHash('sha256').update(fs.readFileSync(R(p))).digest('hex');
  assert.equal(sha('js/game.js'), '35886517ecd540319a7fb38be86f7f8f22432a359213573a4e583d227776a503');
  assert.equal(sha('index.html'), 'a596dcf6f6ef163f99d4411034361eaba6a5e615df8feb274ea5e48c02f92ba6');
});

test('candidate ownership excludes minis, clones, summons, dying and invalid kinds; partial asset failure declines atomically', () => {
  const hazard = { kind: 'yomiCore', move: 'yinYang', phase: 'telegraph', index: 0 };
  for (const enemy of [{final:false},{final:true,officialWaveBoss:false},{final:true,isClone:true},{final:true,summon:true},{final:true,dying:true},{final:true,hp:0}]) {
    const rt = routerApi.createRouter();
    assert.equal(rt.observe({gate:true,stageId:'yomi',enemy,hazard,isCandidate:true,inferKey:'yomiCore',stepped:{started:true}}).handled,false);
  }
  const rt = routerApi.createRouter({exists:p=>!p.endsWith('__impact.mp3')});
  assert.deepEqual(rt.observe({gate:true,stageId:'yomi',enemy:{final:true},hazard,stepped:{started:true}}),{handled:false,cues:[]});
  assert.equal(routerApi.createRouter().observe({gate:true,stageId:'yomi',enemy:{final:true},hazard:{kind:'bogus'},isCandidate:true,inferKey:'yomiCore',stepped:{started:true}}).handled,false);
});

