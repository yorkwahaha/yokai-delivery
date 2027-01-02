'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const GATE = require('../js/dev-mode.js');
const GEM_REL = 'assets/audio/sfx/world/world__spirit-gem.mp3';
const GEM_SHA = '1EA80D91EB3ACC7416632D0F1AB2A5509847C3B1B3A4FE00CF8389B760F0228C';
const SOURCE = 'C:/Users/York/Documents/Codex/2026-12-27/new-chat/M7-AUDIO-03-spirit-gem.mp3';

const loc = (hostname, port, search, pathname = '/') => ({
  hostname, port: String(port), protocol: 'http:', pathname, search, hash: ''
});

function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').toUpperCase();
}

function gemAudioFixture(location) {
  const requested = [], sources = [], oscStarts = [], contexts = [];
  let finishLoad, failLoad = false;
  class Audio { constructor(src) { this.src = src; } addEventListener() {} pause() {} play() { return Promise.resolve(); } }
  class Context {
    constructor() { this.currentTime = 0; this.state = 'running'; contexts.push(this); }
    resume() { this.state = 'running'; return Promise.resolve(); }
    createOscillator() {
      const param = { setValueAtTime() {}, exponentialRampToValueAtTime() {} };
      return { type: '', frequency: param, connect() {}, start() { oscStarts.push(1); }, stop() {} };
    }
    createGain() {
      const gain = {
        value: 1,
        setValueAtTime() {},
        exponentialRampToValueAtTime() {},
        setTargetAtTime() {}
      };
      return { gain, context: this, connect() {} };
    }
    createBufferSource() {
      const source = {
        playbackRate: { value: 1 },
        connect(node) { this.output = node; },
        start(...args) { this.startArgs = args; sources.push(this); },
        stop() { this.stopped = true; this.onended?.(); }
      };
      return source;
    }
    decodeAudioData() { return Promise.resolve({ duration: 0.4 }); }
    createDynamicsCompressor() {
      return { connect() {}, threshold: {}, knee: {}, ratio: {}, attack: {}, release: {} };
    }
  }
  const env = {
    window: { location, DEV_MODE: GATE, AudioContext: Context },
    Audio, console, setTimeout, clearTimeout, performance: { now: () => 0 },
    fetch: src => {
      requested.push(String(src));
      if (failLoad) return Promise.resolve({ ok: false, status: 403, arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) });
      return new Promise(resolve => {
        finishLoad = () => resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) });
      });
    }
  };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'js/audio.js'), 'utf8'), env);
  return {
    audio: env.window.AUDIO,
    requested, sources, oscStarts,
    load: () => finishLoad?.(),
    fail: () => { failLoad = true; },
    advance(seconds) { if (contexts[0]) contexts[0].currentTime += seconds; }
  };
}

const drain = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const gemFetches = requested => requested.filter(src => src.includes('world__spirit-gem.mp3'));

test('approved gem matches the supplied MP3, replacing the trial copy', () => {
  const dest = path.join(ROOT, GEM_REL);
  assert.equal(fs.existsSync(dest), true);
  assert.equal(fs.statSync(dest).size, 10028);
  assert.equal(sha256(dest), GEM_SHA);
  if (fs.existsSync(SOURCE)) assert.equal(sha256(SOURCE), GEM_SHA);
  assert.equal(fs.existsSync(path.join(ROOT, 'art/dev-runtime/audio/sfx/world/world__spirit-gem.mp3')), false);
  const audio = fs.readFileSync(path.join(ROOT, 'js/audio.js'), 'utf8');
  assert.match(audio, /GEM_PATH = "assets\/audio\/sfx\/world\/world__spirit-gem\.mp3"/);
  assert.match(audio, /GEM_VOLUME = 1\.8/);
  assert.match(audio, /GEM_COOLDOWN = 0\.09/);
  assert.doesNotMatch(audio, /SFX_FILES\.[A-Za-z]+ = "art\/dev-runtime\/audio\/sfx\/world\/world__spirit-gem/);
  assert.match(fs.readFileSync(path.join(ROOT, 'js/game.js'), 'utf8'), /AUDIO\.gem\(\);/);
});

test('opt-in gate is loopback DEV gemSfx=trial only; official, LAN, synth A/B and S4 Lab stay closed', () => {
  assert.equal(GATE.spiritGemSfxTrial(loc('127.0.0.1', 8872, '?dev=1&gemSfx=trial')), true);
  assert.equal(GATE.spiritGemSfxTrial(loc('localhost', 8872, '?dev=1&gemSfx=trial&stage=night-town')), true);
  assert.equal(GATE.spiritGemSfxTrial(loc('127.0.0.1', 8872, '?dev=1')), false);
  assert.equal(GATE.spiritGemSfxTrial(loc('127.0.0.1', 8872, '?dev=1&gemSfx=synth')), false);
  assert.equal(GATE.spiritGemSfxTrial(loc('127.0.0.1', 8872, '?gemSfx=trial')), false);
  assert.equal(GATE.spiritGemSfxTrial(loc('yorkwahaha.github.io', 443, '?dev=1&gemSfx=trial')), false);
  assert.equal(GATE.spiritGemSfxTrial(loc('192.168.50.107', 8857, '?dev=1&hd2d=lan')), false);
  assert.equal(GATE.spiritGemSfxTrial(loc('192.168.50.107', 8857, '?dev=1&hd2d=lan&gemSfx=trial')), false);
  assert.equal(GATE.isHd2dLanDev(loc('192.168.50.107', 8857, '?dev=1&hd2d=lan&gemSfx=trial')), false);
  assert.equal(GATE.spiritGemSfxTrial(loc('127.0.0.1', 8860, '?dev=1&hd2d=s4br&bossLab=configure&bossMechanics=1')), false);
  assert.equal(GATE.isBambooBRBossLabHD2D(loc('127.0.0.1', 8860, '?dev=1&hd2d=s4br&bossLab=configure&bossMechanics=1')), true);
  assert.equal(GATE.isBambooBRBossLabHD2D(loc('127.0.0.1', 8860, '?dev=1&hd2d=s4br&bossLab=configure&bossMechanics=1&gemSfx=trial')), false);
  const trial = loc('127.0.0.1', 8872, '?dev=1&gemSfx=trial');
  const synth = loc('127.0.0.1', 8872, '?dev=1');
  assert.equal(GATE.isDevMode(trial), true);
  for (const entry of [trial, synth, loc('localhost', 8872, '?dev=1&gemSfx=synth'), loc('127.0.0.1', 8872, '?dev=1&gemSfx=trial&utm_source=chatgpt.com')]) {
    assert.equal(GATE.isGemAudioHDReview(entry), true);
    assert.equal(GATE.isHd2dLanDev(entry), true);
    assert.equal(GATE.hd2dLabVersion(entry), 'lan');
    assert.equal(GATE.usesStandardRules(entry), true);
    assert.equal(GATE.sessionKey(entry), GATE.DEV_KEY);
  }
  for (const entry of [loc('192.168.50.107', 8872, '?dev=1&gemSfx=trial'), loc('127.0.0.1', 8860, '?dev=1&gemSfx=trial'), loc('127.0.0.1', 8872, '?dev=1&gemSfx=trial&gemSfx=synth'), loc('127.0.0.1', 8872, '?dev=1&gemSfx=trial&bossLab=configure')]) {
    assert.equal(GATE.isGemAudioHDReview(entry), false);
    assert.equal(GATE.isHd2dLanDev(entry), false);
  }
  assert.equal(GATE.sessionKey(trial), GATE.DEV_KEY);
  assert.equal(GATE.sessionKey(synth), GATE.DEV_KEY);
  assert.notEqual(GATE.sessionKey(trial), GATE.OFFICIAL_KEY);
  assert.equal(GATE.sessionKey(loc('127.0.0.1', 8872, '')), GATE.OFFICIAL_KEY);
});

test('AUDIO.gem defaults to the approved sample and keeps the isolated synth comparison', async () => {
  const official = gemAudioFixture(loc('yorkwahaha.github.io', 443, ''));
  assert.equal(official.audio.CODEX_SFX_SLOTS.spiritGem.path, GEM_REL);
  official.audio.gem();
  assert.equal(gemFetches(official.requested).length, 1);
  official.load();
  await drain();
  assert.equal(official.oscStarts.length, 0);
  assert.equal(official.sources[0].output.gain.value, 1.8);
  assert.deepEqual(official.sources[0].startArgs, [0, 0.065]);

  const synth = gemAudioFixture(loc('127.0.0.1', 8872, '?dev=1'));
  synth.audio.gem();
  assert.equal(gemFetches(synth.requested).length, 0);
  assert.ok(synth.oscStarts.length >= 3);

  const trial = gemAudioFixture(loc('127.0.0.1', 8872, '?dev=1&gemSfx=trial'));
  trial.audio.gem();
  assert.equal(gemFetches(trial.requested).length, 1);
  assert.match(gemFetches(trial.requested)[0], /assets\/audio\/sfx\/world\/world__spirit-gem\.mp3/);
  trial.load();
  await drain();
  assert.equal(trial.sources.length, 1);
  assert.equal(trial.sources[0].output.gain.value, 1.8);
  assert.deepEqual(trial.sources[0].startArgs, [0, 0.065]);
  assert.equal(trial.oscStarts.length, 0);
});

test('approved C pair is byte-pinned, plays once per 90 ms, and keeps its synth fallback', async () => {
  for (const [tier, hash] of Object.entries({
    normal: '3f380c41a45a4cd172bd3105b9afc42be8df4538e334c81786af1f8511c6df98',
    heavy: '298bd7957d071e6eb4972c77573f755f3a44c3aff6e9c0292dc66c5d2d29448e'
  })) {
    const file = 'assets/audio/sfx/player/player__hit-' + tier + '.mp3';
    assert.equal(sha256(path.join(ROOT, file)), hash.toUpperCase());
    const f = gemAudioFixture(loc('example.org', 443, ''));
    assert.equal(f.audio.CODEX_SFX_SLOTS[tier === 'normal' ? 'hitNormal' : 'hitHeavy'].path, file);
    f.audio.impact(tier);
    f.audio.impact(tier);
    assert.deepEqual(f.requested, [file]);
    f.load();
    await drain();
    assert.equal(f.sources.length, 1);
    assert.equal(f.sources[0].output.gain.value, 1);
    f.advance(.091);
    f.audio.impact(tier === 'heavy' ? 'crit' : tier);
    await drain();
    assert.equal(f.sources.length, 2);
    const fallback = gemAudioFixture(loc('example.org', 443, ''));
    fallback.fail();
    fallback.audio.impact(tier);
    await drain();
    assert.ok(fallback.oscStarts.length);
    const original = gemAudioFixture(loc('127.0.0.1', 8872, '?dev=1&gemSfx=synth'));
    const before = original.requested.slice(); // DEV already requests the stage audio review index.
    original.audio.impact(tier);
    assert.deepEqual(original.requested, before);
    assert.ok(original.oscStarts.length);
  }
});

test('trial gem pickups throttle, keep a single voice, and fall back to synth on HTTP failure', async () => {
  const trial = gemAudioFixture(loc('127.0.0.1', 8872, '?dev=1&gemSfx=trial'));
  trial.audio.gem();
  trial.audio.gem();
  trial.audio.gem();
  assert.equal(gemFetches(trial.requested).length, 1);
  trial.load();
  await drain();
  assert.equal(trial.sources.length, 1);

  trial.advance(0.10);
  trial.audio.gem();
  await drain();
  assert.equal(trial.sources.length, 2);
  assert.equal(trial.sources[0].stopped, true);

  const failed = gemAudioFixture(loc('127.0.0.1', 8872, '?dev=1&gemSfx=trial'));
  failed.fail();
  failed.audio.gem();
  await drain();
  assert.ok(failed.oscStarts.length >= 3);
});

test('trial gem ladder: pentatonic pingpong rates, pause reset, throttle intact', async () => {
  const step = semis => 2 ** (semis / 12);
  // Same MP3, same volume path: every trigger walks the bounded major-pentatonic
  // ladder up then down (never rising forever), one step per effective trigger.
  const trial = gemAudioFixture(loc('127.0.0.1', 8872, '?dev=1&gemSfx=trial'));
  const expected = [0, 2, 4, 7, 9, 7, 4, 2, 0].map(step);
  for (let i = 0; i < expected.length; i++) {
    if (i) trial.advance(0.10); // past the 0.09s throttle, inside the 2s ladder window
    trial.audio.gem();
    trial.load();
    await drain();
  }
  assert.equal(trial.sources.length, expected.length);
  trial.sources.forEach((source, i) =>
    assert.ok(Math.abs(source.playbackRate.value - expected[i]) < 1e-6,
      `step ${i}: ${source.playbackRate.value} != ${expected[i]}`));
  // Silence >= 2s restarts the ladder at the authored base pitch (rate 1)…
  trial.advance(2.1);
  trial.audio.gem();
  trial.load();
  await drain();
  assert.equal(trial.sources.at(-1).playbackRate.value, 1);
  // …and the next quick pickup climbs from the base again.
  trial.advance(0.10);
  trial.audio.gem();
  trial.load();
  await drain();
  assert.ok(Math.abs(trial.sources.at(-1).playbackRate.value - step(2)) < 1e-6);
  // Sub-cooldown pickups stay throttled: no new voice, no ladder step consumed.
  const before = trial.sources.length;
  trial.audio.gem();
  trial.audio.gem();
  await drain();
  assert.equal(trial.sources.length, before);
  assert.ok(Math.abs(trial.sources.at(-1).playbackRate.value - step(2)) < 1e-6);
  // The throttle constants and ladder bounds stay source-pinned.
  const audio = fs.readFileSync(path.join(ROOT, 'js/audio.js'), 'utf8');
  assert.match(audio, /GEM_COOLDOWN = 0\.09/);
  assert.match(audio, /GEM_SCALE_STEPS = \[0, 2, 4, 7, 9\]/);
  assert.match(audio, /GEM_SCALE_RESET = 2/);
  assert.match(audio, /rate: 2 \*\* \(scaleSemis \/ 12\)/);
});

test('approved S3/player SFX stay wired and parcel/finisher/old hit/oil remakes stay unwired', () => {
  const audio = fs.readFileSync(path.join(ROOT, 'js/audio.js'), 'utf8');
  for (const rel of [
    'assets/audio/sfx/player/player__hurt-light.mp3',
    'assets/audio/sfx/player/player__hurt-heavy.mp3',
    'assets/audio/sfx/enemies/sakura-tengu/sakura-tengu__feather-volley.mp3',
    'assets/audio/sfx/enemies/sakura-tengu/sakura-tengu__gale-dash.mp3',
    'assets/audio/sfx/enemies/sakura-tengu/sakura-tengu__clone-split.mp3'
  ]) {
    assert.equal(fs.existsSync(path.join(ROOT, rel)), true, rel);
    assert.match(audio, new RegExp(rel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  for (const banned of [
    'M7-AUDIO-01-hit-normal',
    'M7-AUDIO-02-hit-heavy',
    'M7-AUDIO-04-parcel-pickup',
    'M7-AUDIO-05-oil-recover',
    'M7-AUDIO-06-boss-finisher'
  ]) {
    assert.equal(audio.includes(banned), false, banned);
  }
});

function request(port, urlPath, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.get({ hostname: '127.0.0.1', port, path: urlPath, headers }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
  });
}

async function waitReady(port, child) {
  const started = Date.now();
  while (Date.now() - started < 8000) {
    if (child.exitCode != null) throw new Error('preview exited ' + child.exitCode);
    try {
      const res = await request(port, '/');
      if (res.status === 200) return;
    } catch {}
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error('preview not ready');
}

test('approved public MP3 decodes and the retired trial route stays inaccessible', async () => {
  const port = 8874;
  const child = spawn(process.execPath, ['tools/serve-tilt.cjs'], {
    cwd: ROOT,
    env: { ...process.env, YOKAI_PREVIEW_PORT: String(port), YOKAI_PREVIEW_HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  try {
    await waitReady(port, child);
    const trialPath = '/' + GEM_REL;
    const noRef = await request(port, trialPath);
    const synthRef = await request(port, trialPath, { referer: `http://127.0.0.1:${port}/?dev=1` });
    const officialRef = await request(port, trialPath, { referer: `http://127.0.0.1:${port}/` });
    const lanRef = await request(port, trialPath, { referer: `http://127.0.0.1:${port}/?dev=1&hd2d=lan` });
    const trialRef = await request(port, trialPath + '?v=20261228-m7-audio-v4', {
      referer: `http://127.0.0.1:${port}/?dev=1&gemSfx=trial`
    });
    assert.equal(noRef.status, 200);
    assert.equal(synthRef.status, 200);
    assert.equal(officialRef.status, 200);
    assert.equal(lanRef.status, 200);
    assert.equal(trialRef.status, 200);
    const retired = await request(port, '/art/dev-runtime/audio/sfx/world/world__spirit-gem.mp3', {
      referer: 'http://127.0.0.1:' + port + '/?dev=1&gemSfx=trial'
    });
    assert.ok([403, 404].includes(retired.status));
    assert.equal(trialRef.body.length, 10028);
    assert.equal(crypto.createHash('sha256').update(trialRef.body).digest('hex').toUpperCase(), GEM_SHA);
    assert.match(String(trialRef.headers['content-type'] || ''), /audio\/mpeg/);

    const probe = spawnSync('ffprobe', [
      '-v', 'error', '-show_entries', 'stream=codec_name,sample_rate,channels',
      '-of', 'default=noprint_wrappers=1', path.join(ROOT, GEM_REL)
    ], { encoding: 'utf8' });
    assert.equal(probe.status, 0, probe.stderr);
    assert.match(probe.stdout, /codec_name=mp3/);
    assert.match(probe.stdout, /sample_rate=48000/);
    assert.match(probe.stdout, /channels=2/);
    const decoded = spawnSync('ffmpeg', ['-v', 'error', '-i', 'pipe:0', '-f', 'null', '-'], {
      input: trialRef.body, encoding: 'utf8'
    });
    assert.equal(decoded.status, 0, decoded.stderr);

    const pageTrial = await request(port, '/?dev=1&gemSfx=trial');
    const pageSynth = await request(port, '/?dev=1');
    const pageOfficial = await request(port, '/');
    assert.equal(pageTrial.status, 200);
    assert.equal(pageSynth.status, 200);
    assert.equal(pageOfficial.status, 200);
    assert.match(pageTrial.body.toString('utf8'), /js\/audio\.js\?v=20261228-m7-audio-v4/);
  } finally {
    child.kill();
  }
});
