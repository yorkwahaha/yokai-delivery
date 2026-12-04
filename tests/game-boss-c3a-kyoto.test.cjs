'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

const stageId = 'hyakki-kyoto';
const query = '?dev=1&stage=hyakki-kyoto&bossLab=1&c3a=1';
const scripts = ['dev-mode', 'game-combat-math', 'kyoto-procession'].map(name =>
  new vm.Script(readFileSync(require.resolve('../js/' + name + '.js'), 'utf8'), { filename: name }));

function run({ hostname = '127.0.0.1', search = query, fields, blocked = () => false, dt = .016,
  currentStage = stageId } = {}) {
  const env = { location: { hostname, search }, URLSearchParams };
  env.window = env;
  vm.createContext(env);
  for (const script of scripts) script.runInContext(env);
  const boss = { type: 'boss', x: 0, y: 0, hp: 100, max: 200, stageId, officialWaveBoss: true,
    final: true, bossIndex: 3, trialBoss: { id: 'kyoto-procession-marshal' }, ...fields };
  const player = { x: 0, y: 0 };
  const options = { stageId: currentStage, blocked };
  const tick = (extra = {}) => env.KYOTO_PROCESSION.stepBoss(boss, player, dt, { ...options, ...extra });
  const until = predicate => {
    for (let i = 0; i < 1000; ++i) {
      const result = tick();
      if (predicate(result)) return result;
    }
    assert.fail('未在一輪出招內抵達指定階段');
  };
  assert.equal(tick().cue, 'crossingWarning');
  const hazard = boss.hazard;
  const nextWarningOrEnd = () => until(r => r.cue === 'crossingWarning' || r.finished);
  return { boss, player, hazard, tick, until, nextWarningOrEnd };
}

for (const dt of [.008, .016, .030]) {
  test(`開地原點震、鎖點後移動、圓形邊界及收招（${dt * 1000} ms）`, () => {
    let probes = 0;
    const fight = run({ dt, blocked(x, y, r) { assert.equal(r, 18); ++probes; return false; } });
    const { boss, player, hazard, tick, until, nextWarningOrEnd } = fight;
    assert.deepEqual(Array.from(hazard.lanes, l => [l.x, l.y, l.rx, l.ry, l.warning, l.damage]),
      [[0, 0, 150, 34, 1.1, 15], [82, 0, 34, 145, .9, 17]]);
    assert.equal(nextWarningOrEnd().cue, 'crossingWarning');
    Object.assign(player, { x: 61, y: -27 });
    assert.equal(probes, 0);
    assert.equal(nextWarningOrEnd().cue, 'crossingWarning');
    const atLock = probes;
    assert.ok(atLock > 0 && atLock <= 545);
    const lane = hazard.lanes[2];
    assert.deepEqual([hazard.x, hazard.y, lane.x, lane.y, lane.rx, lane.ry, lane.round, hazard.remaining],
      [61, -27, 61, -27, 86, 86, true, .85]);
    Object.assign(player, { x: lane.x + 64, y: lane.y + 64 });
    assert.equal(until(r => r.cue === 'crossingImpact').hit, null);
    assert.equal(tick().hit, null);
    Object.assign(player, { x: lane.x, y: lane.y + 86 });
    assert.deepEqual({ ...tick().hit }, { kind: 'kyotoCrossing', damage: 17, x: 61, y: -27 });
    assert.equal(tick().hit, null);
    until(() => hazard.phase === 'recovery');
    assert.ok(hazard.remaining > .50);
    until(r => r.finished);
    assert.equal(boss.hazard, undefined);
    assert.equal(boss.attackCd, 1.45);
    assert.equal(probes, atLock);
  });
}

test('牆角可轉進相鄰街道，原點無出口時才改用可走到的鄰點鎖定', () => {
  // 先向右再向下的街面。碰撞函式收到的是玩家中心與實體半徑。
  for (const [blocked, keepsCenter] of [
    [(x, y, r) => !(Math.abs(y) + r <= 24 && x >= 0 && x <= 48 ||
      Math.abs(x - 48) + r <= 24 && y >= 0 && y <= 128), true],
    [(x, y, r) => Math.abs(x) + r > 82 || Math.abs(y) + r > 22, false]
  ]) {
    const { hazard, nextWarningOrEnd } = run({ blocked });
    nextWarningOrEnd();
    assert.equal(nextWarningOrEnd().cue, 'crossingWarning');
    const lane = hazard.lanes[2];
    assert.equal(lane.x === 0 && lane.y === 0, keepsCenter);
    assert.equal(blocked(lane.x, lane.y, 18), false);
    if (!keepsCenter) assert.ok(Math.max(Math.abs(64 - lane.x), Math.abs(-64 - lane.x)) > lane.rx);
  }
});

test('出口在薄牆後、窄縫僅容中心或缺少碰撞回呼時，只省略第三拍', () => {
  for (const terrain of [
    (x, y, r) => Math.abs(Math.hypot(x, y) - 52) <= r,
    (x, y, r) => Math.abs(x) + r > 40 || Math.abs(y) > 24 && r > 12,
    null
  ]) {
    let probes = 0;
    const blocked = terrain && ((x, y, r) => { ++probes; assert.equal(r, 18); return terrain(x, y, r); });
    const { boss, hazard, nextWarningOrEnd } = run({ blocked });
    assert.equal(nextWarningOrEnd().cue, 'crossingWarning');
    const result = nextWarningOrEnd();
    assert.equal(result.finished, true);
    assert.equal(result.cue, null);
    assert.equal(result.hit, null);
    assert.equal(hazard.lanes.length, 2);
    assert.equal(boss.hazard, undefined);
    assert.ok(boss.attackCd > 1.45);
    assert.ok(probes <= 545);
  }
});

test('正式入口、區網 DEV、缺任一旗標、錯關或非正式尾王皆沿用原末拍', () => {
  const cases = [
    { search: '' }, { hostname: '192.168.1.2', search: query + '&s3play=1' },
    ...['dev=1', 'bossLab=1', 'c3a=1', 'stage=hyakki-kyoto'].map(flag => ({ search: query.replace(flag, '') })),
    { search: query.replace(stageId, 'rain-port') }, { currentStage: 'rain-port' },
    { fields: { stageId: 'rain-port' } }, { fields: { officialWaveBoss: false } },
    { fields: { bossIndex: 1 } }, { fields: { isClone: true } }, { fields: { summon: true } }
  ];
  for (const entry of cases) {
    const { hazard, boss, until, nextWarningOrEnd } = run({ ...entry, blocked: () => assert.fail('不應取樣') });
    nextWarningOrEnd();
    assert.equal(nextWarningOrEnd().cue, 'crossingWarning');
    assert.equal(hazard.lanes.length, 3);
    until(() => hazard.phase === 'recovery');
    assert.equal(hazard.remaining, .50);
    until(r => r.finished);
    assert.equal(boss.attackCd, 1.45);
  }
});

test('其餘三波、高於半血及其他尾王維持原拍數和時序', () => {
  const waves = [
    { final: false, bossIndex: 0, trialBoss: { id: 'kyoto-taiko-warden' } },
    { final: false, bossIndex: 1, trialBoss: { id: 'kyoto-brocade-puppeteer' } },
    { final: false, bossIndex: 2, gatekeeper: true, trialBoss: { id: 'kyoto-crossroads-boss' } },
    { hp: 101 }, { trialBoss: { id: 'another-boss' } }
  ];
  for (const fields of waves) {
    const trace = search => {
      const { hazard, boss, until } = run({ fields, search, blocked: () => assert.fail('不應取樣') });
      let ticks = 0;
      until(r => { ++ticks; return r.finished; });
      return JSON.stringify([hazard.lanes, ticks, boss.attackCd]);
    };
    assert.equal(trace(query), trace(''));
  }
});

test('暫停凍結末拍，讀題護盾清掉鎖點與命中', () => {
  const { boss, hazard, tick, nextWarningOrEnd } = run();
  nextWarningOrEnd();
  nextWarningOrEnd();
  const remaining = hazard.remaining;
  for (let i = 0; i < 65; ++i) assert.equal(tick({ paused: true }).cue, null);
  assert.equal(hazard.remaining, remaining);
  boss.shield = true;
  assert.equal(tick({ paused: true }).hit, null);
  assert.equal(boss.hazard, undefined);
  boss.shield = false;
  assert.equal(tick().cue, 'crossingWarning');
  assert.equal(boss.hazard.index, 0);
});
