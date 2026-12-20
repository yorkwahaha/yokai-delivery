'use strict';
// R4 B12 omamori candidate: DEV gate, shared loader wiring and the six
// pending-review cards. Formal B11 art and public paths must stay default.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');
const sharp = require('sharp');
const mode = require('../js/dev-mode.js');

const ROOT = path.join(__dirname, '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const loc = (q, host = '127.0.0.1:8899') => new URL(`http://${host}/?${q}`);
const IDS = ['power', 'step', 'gather', 'cadence', 'reach', 'guard'];
const B12_DIR = 'art/dev-runtime/img/ui/charm-passive/b12';
const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

async function cardAssets() {
  if (fs.existsSync(path.join(ROOT, 'art/dev-runtime'))) {
    return {
      manifest: JSON.parse(read(`${B12_DIR}/manifest.json`)),
      source: JSON.parse(read('art/dev-runtime/img/ui/charm-passive/b12-source/manifest.json')),
      readCard: file => fs.readFileSync(path.join(ROOT, B12_DIR, file))
    };
  }

  // Reproducible, non-art stand-ins. Compare the candidate labels with the
  // public catalog, and exercise the same manifest, hash and RGBA checks.
  const window = {};
  vm.runInNewContext(read('js/game-catalog.js'), { window });
  const source = { items: IDS.map(id => ({ name: window.GAME_CATALOG.CHARM_CONFIG[`charm_${id}`].n })) };
  const names = ['力紋守', '風步守', '招靈守', '疾奏守', '遠霞守', '紙甲守'];
  const files = new Map();
  const items = [];
  const width = 320, height = 768, channels = 4;
  for (const [index, id] of IDS.entries()) {
    const pixels = Buffer.alloc(width * height * channels);
    pixels.set([16 + 32 * index, 64, 128, 255], (384 * width + 160) * channels);
    const bytes = await sharp(pixels, { raw: { width, height, channels } }).webp({ lossless: true }).toBuffer();
    const file = `omamori_${id}.webp`;
    files.set(file, bytes);
    items.push({ id, name: names[index], file, sha256: digest(bytes) });
  }
  const manifest = {
    status: 'DEV_CANDIDATE_PENDING_PLAYER_REVIEW', canvas: [width, height],
    gate: '?dev=1&omamori=b12', font: { font_body_included: false, fallback_chars: [] }, items
  };
  return { manifest, source, readCard: file => files.get(file) };
}

test('omamori B12 gate is loopback DEV only and isolates its save', () => {
  assert.equal(mode.omamoriB12(loc('dev=1&omamori=b12')), true);
  assert.equal(mode.omamoriB12(loc('dev=1&omamori=b12', 'localhost:8899')), true);
  assert.equal(mode.omamoriB12(loc('dev=1&omamori=b12', 'example.org:8899')), false);
  assert.equal(mode.omamoriB12(loc('omamori=b12')), false);
  assert.equal(mode.omamoriB12(loc('dev=1')), false);
  assert.equal(mode.omamoriB12(loc('dev=1&omamori=b11')), false);
  assert.equal(mode.omamoriB12(loc('dev=1&omamori=b12&omamori=b12')), false);
  assert.equal(mode.sessionKey(loc('dev=1&omamori=b12')), 'yokai-delivery-dev-omamori-b12-v1');
  assert.equal(mode.sessionKey(loc('dev=1')), mode.DEV_KEY);
  assert.equal(mode.sessionKey(loc('', 'example.org')), mode.OFFICIAL_KEY);
  assert.equal(mode.usesStandardRules(loc('dev=1&omamori=b12')), true, 'visual gate must not change rules');
});

test('shared charm loader switches all surfaces only behind the gate', () => {
  const ui = read('js/ui.js');
  for (const [query, host, candidate] of [
    ['dev=1&omamori=b12', '127.0.0.1:8899', true],
    ['omamori=b12&dev=1', 'localhost:8899', true],
    ['dev=1&omamori=b12', 'example.org', false],
    ['dev=1&omamori=b12', '192.168.1.5:8899', false],
    ['dev=1&omamori=b12&omamori=b12', '127.0.0.1:8899', false],
    ['dev=1&omamori=b11', '127.0.0.1:8899', false],
    ['omamori=b12', '127.0.0.1:8899', false],
    ['', '127.0.0.1:8899', false]
  ]) {
    const env = { location: loc(query, host), DEV_MODE: mode, URLSearchParams };
    env.window = env;
    vm.runInNewContext(ui, env);
    const dir = candidate ? B12_DIR : 'assets/img/ui/charm-passive/b11';
    const version = candidate ? '20261214-b12' : '20261101-b10';
    for (const id of IDS) {
      const expected = `${dir}/omamori_${id}.webp?v=${version}`;
      assert.equal(env.UI.charmCardSrc(id), expected, String(env.location));
      assert.equal(env.UI.charmCardSrc('charm_' + id), expected, String(env.location));
    }
  }
  assert.match(ui, /window\.DEV_MODE\?\.\omamoriB12\?\.\(window\.location\) === true/);
  assert.match(ui, /art\/dev-runtime\/img\/ui\/charm-passive\/b12\/omamori_\$\{id\}\.webp\?v=20261214-b12/);
  assert.match(ui, /assets\/img\/ui\/charm-passive\/b11\/omamori_\$\{id\}\.webp\?v=20261101-b10/);
  assert.match(ui, /img\.src = charmCardSrc\(id\);/, 'HUD/compendium charm loader uses the shared resolver');
  assert.match(ui, /key\.startsWith\("card_"\)\?charmCardSrc\(key\.slice\(5\)\)/, 'swap-screen card loader uses the shared resolver');
  assert.match(ui, /charmCardSrc: id => charmCardSrc\(/, 'upgrade trial reuses the shared resolver');
  const trial = read('js/ui-upgrade-trial.js');
  assert.match(trial, /window\.UI\?\.charmCardSrc\?\.\(c\.id\)/);
  const serve = read('tools/serve-tilt.cjs');
  assert.match(serve, /omamoriB12Art=localRequest && !!ref && devGate\.omamoriB12\?\.\(ref\)/);
  assert.ok(serve.includes('charm-passive\\/b12\\/omamori_(?:power|step|gather|cadence|reach|guard)'), 'serve whitelist names only the six B12 cards');
  assert.match(serve, /\|\|omamoriB12Art/, 'preview server whitelist is gated by the DEV referer');
  const sw = read('service-worker.js');
  assert.doesNotMatch(sw, /charm-passive\/b12/, 'B12 candidate art must never enter the public cache');
});

test('six B12 cards are 320x768 RGBA with transparent corners and match their manifest', async () => {
  const { manifest, source, readCard } = await cardAssets();
  assert.equal(manifest.status, 'DEV_CANDIDATE_PENDING_PLAYER_REVIEW');
  assert.deepEqual(manifest.canvas, [320, 768]);
  assert.equal(manifest.gate, '?dev=1&omamori=b12');
  assert.equal(manifest.font.font_body_included, false);
  assert.ok(Array.isArray(manifest.font.fallback_chars));
  assert.deepEqual(manifest.items.map(i => i.id), IDS);
  assert.deepEqual(manifest.items.map(i => i.name), source.items.map(i => i.name));
  assert.equal(new Set(manifest.items.map(i => i.sha256)).size, IDS.length);
  for (const item of manifest.items) {
    assert.equal(item.file, `omamori_${item.id}.webp`);
    const bytes = readCard(item.file);
    assert.equal(digest(bytes), item.sha256, item.id);
    const meta = await sharp(bytes).metadata();
    assert.equal(meta.width, 320, item.id);
    assert.equal(meta.height, 768, item.id);
    assert.equal(meta.hasAlpha, true, item.id);
    const {data, info} = await sharp(bytes).raw().toBuffer({resolveWithObject: true});
    const alphaAt = (x, y) => data[(y * info.width + x) * info.channels + 3];
    assert.deepEqual([alphaAt(0, 0), alphaAt(319, 0), alphaAt(0, 767), alphaAt(319, 767)], [0, 0, 0, 0], item.id + ' transparent corners');
  }
  const inventory = JSON.parse(read('docs/ASSET_INVENTORY.json'));
  for (const id of IDS) {
    const file = `assets/img/ui/charm-passive/b11/omamori_${id}.webp`;
    assert.ok(fs.existsSync(path.join(ROOT, file)), 'formal B11 fallback retained: ' + id);
    const row = inventory.files.find(item => item.path === file);
    assert.ok(row, file);
    assert.equal(digest(fs.readFileSync(path.join(ROOT, file))), row.sha256, file);
  }
});
