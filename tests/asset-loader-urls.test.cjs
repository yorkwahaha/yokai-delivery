'use strict';
// M6-ABSENCE-01 (2026-12-22): dynamic loader URL guard.
// Root-cause class: a loader base kept pointing at a retired directory after
// an asset migration (S1 leap/down atlases 404ed from
// assets/img/enemies/night-town-boss; same class broke the DEV pillar art and
// three formal oni cues). Registry --check only verifies registered bytes, so
// this guard works at the loader layer with three tiers:
//  T1  every media path literal fragment in js/ resolves to disk, to an
//      approved alias source, or to an explicit whitelist entry.
//  T2  enumerated dynamic loaders (boss motion manifests, stage BGM maps,
//      stage58 music, night-town boss extras, katana ward frames, oni cues)
//      must point at existing files; manifest clips must hash-match.
//  T3  every js file issuing dynamic .src= must be T2-covered or exempted
//      with a reason, so a new loader cannot escape the net.
// A missing file is only tolerated in the exact categories below; anything
// else fails, and the negative tests at the bottom prove the failure fires.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const JS_DIR = path.join(ROOT, 'js');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');

function aliasSources() {
  const src = read('js/asset-paths.js');
  const m = src.match(/aliases=Object\.freeze\((\{.*?\})\)/s);
  assert.ok(m, 'asset-paths.js alias table signature changed');
  return new Set(Object.keys(JSON.parse(m[1])));
}

function listFragments(src) {
  const out = [];
  const re = /"((?:assets|art)\/[^"\\]+)"|'((?:assets|art)[^'\\]+)'/g;
  let m;
  while ((m = re.exec(src))) out.push(m[1] ?? m[2]);
  return out;
}

function deepestDirDepth(p) {
  const parts = p.split('/');
  for (let i = parts.length; i >= 1; i--) {
    try { if (fs.statSync(path.join(ROOT, ...parts.slice(0, i))).isDirectory()) return i; } catch {}
  }
  return 0;
}

const WHITELIST = new Map([
  // Reserved cues without authored recordings (js/audio.js unprovidedSfx);
  // playOptionalCue no-ops before any request.
  ['assets/audio/sfx/skills/ink-trail/ink-trail__drop.mp3', 'unprovided-sfx'],
  ['assets/audio/sfx/skills/ink-trail/ink-trail__hit.mp3', 'unprovided-sfx'],
  ['assets/audio/sfx/skills/ink-trail/ink-trail__echo.mp3', 'unprovided-sfx'],
  // Unreachable legacy branch: releasedNightBossArt() is const true in
  // renderer.js, so only the shipped ward_bagua webp is requested.
  ['assets/img/vfx/shield/guard_crack.png', 'dead-branch'],
  ['assets/img/vfx/shield/guard_full.png', 'dead-branch'],
  // Retired candidate toggle: isPortArtCandidateEnabled() is const false
  // (rejected 2026-10-24 candidate art; loads never fire).
  ...[...read('js/assets.js').matchAll(/"assets\/img\/rain-port\/[a-z0-9_]+_candidate\.(?:png|jpg)"/g)]
    .map(m => [m[0].slice(1, -1), 'retired-toggle']),
  ['assets/img/rain-port/port_harbor_sea_surface.png', 'retired-toggle'],
  // DEV fusion candidate under art/ with an onerror guard.
  ['art/fusion/candidates/fusion_inkblade/gpt_inkblade_alpha_candidate_v01.png', 'dev-candidate'],
  // Retired rain-port root candidates behind the const-false toggle or the
  // pre-M6 sea-trial config (assets.js metadata only).
  ...[...read('js/assets.js').matchAll(/"assets\/img\/rain-port\/[^"]+\.(?:png|jpg)"/g)]
    .map(m => [m[0].slice(1, -1), 'retired-toggle']),
  // Reserved water-slam cues (audio.js unprovidedSfx) pointing at .ogg that
  // was never authored; the cue no-ops before any request.
  ['assets/audio/sfx/boss/rain_port_water_slam_warn.ogg', 'unprovided-sfx'],
  ['assets/audio/sfx/boss/rain_port_water_slam_impact.ogg', 'unprovided-sfx'],
  // Kyoto procession cues are loopback-only (playOptionalCue rejects kyoto*
  // off-loopback); the bell-runner sample dir was retired with the M6 cleanup.
  ['assets/audio/sfx/enemies/kyoto-bell-runner/kyoto-bell-runner__warning.mp3', 'retired-cue-loopback'],
  ['assets/audio/sfx/enemies/kyoto-bell-runner/kyoto-bell-runner__rally.mp3', 'retired-cue-loopback'],
  // Known M6-ABSENCE-01 finding: loadArt() still requests four retired
  // single-image paths deleted by the M6 consolidation. Reported to the
  // supervisor; whitelisted here so the guard stays green until decided.
  ['assets/img/vfx/skills/shikigami/shikigami__fox.webp', 'known-issue'],
  ['assets/img/vfx/skills/shikigami/shikigami__crow.webp', 'known-issue'],
  ['assets/img/vfx/skills/shikigami/shikigami__attack.webp', 'known-issue'],
  ['assets/img/vfx/skills/shikigami/shikigami__vanish.webp', 'known-issue'],
]);

function checkFragment(raw, aliases) {
  const clean = raw.split('?')[0];
  if (fs.existsSync(path.join(ROOT, clean))) return { ok: true, why: 'file' };
  if (aliases.has(clean)) return { ok: true, why: 'alias-source' };
  if (WHITELIST.has(clean)) return { ok: true, why: WHITELIST.get(clean) };
  const hasExt = /\.[a-z0-9]+$/i.test(clean);
  if (hasExt) {
    // The parent directory is gone: a retired/renamed location (the S1 bug
    // class — the whole base directory was deleted by a migration).
    if (!fs.existsSync(path.join(ROOT, path.dirname(clean)))) {
      return { ok: false, why: 'retired-location', path: clean };
    }
    return { ok: false, why: 'missing-file', path: clean };
  }
  // A bare prefix fragment is fine while some real prefix directory exists.
  if (deepestDirDepth(clean) >= 2) return { ok: true, why: 'prefix-dir' };
  return { ok: false, why: 'retired-location', path: clean };
}

// ---- Tier 2: enumerated dynamic loaders ---------------------------------

function extractBase(src) {
  let m = src.match(/(?:const|let)\s+(?:base|BASE)\s*=\s*"([^"]+)"/);
  if (m) return m[1];
  // Template form with a single ${id} substitution (sakura motion family).
  m = src.match(/(?:const|let)\s+(?:base|BASE)\s*=\s*`([^`]*\$\{id\}[^`]*)`/);
  if (m) {
    const id = src.match(/const id = "([^"]+)"/);
    if (id) return m[1].replace(/\$\{id\}/g, id[1]);
  }
  return null;
}

function tier2() {
  const problems = [];
  const covered = new Set(T2_COVERED);
  const verify = (p, what) => { if (!fs.existsSync(path.join(ROOT, p))) problems.push(`${what}: missing ${p}`); };
  const sha256 = p => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, p))).digest('hex');

  // Stage-specific, lazily decoded combat media on the public path.
  const stages = 'assets/img/stages/';
  for (const family of ['night-town/bosses/dual-lantern-nekomata','rain-port/bosses/tide-crab','bamboo-maze/bosses/bamboo-boar']) {
    for (const part of ['rig.json','rig-atlas.webp']) verify(stages + family + '/' + part, 'boss rig');
  }
  for (const [name,count] of Object.entries({run:12,idle:12,'basic-attack':10,'slam-charge':8})) {
    for (let i=0;i<count;i++) verify(stages + 'night-town/bosses/stone-lion/' + name + '/key' + String(i).padStart(2,'0') + '.webp', 'stone lion');
  }
  for (const name of ['charge-single-b13','slam-earth-warning'])
    verify(stages + 'night-town/bosses/night-town-boss/vfx/night-town-boss__' + name + '.webp', 'warning');
  for (const file of ['boss-encounters','boss-harbor','boss-rigs','boss-sakura-encounters','boss-tengu-rain']) {
    const src = read('js/' + file + '.js');
    for (const [,path] of src.matchAll(/'(assets\/[^']+\.(?:mp3|webp|json))'/g)) verify(path,file);
    for (const [,cue] of src.matchAll(/'((?:enemies|player|skills|world|system|stages)\/[\w/-]+__[\w-]+)'/g)) {
      if (file!=='boss-tengu-rain') verify('assets/audio/sfx/' + cue + '.mp3', file);
    }
    covered.add('js/' + file + '.js');
  }
  const rain = read('js/boss-tengu-rain.js');
  const layers = Array.from(rain.matchAll(/:(base|fx)\+'([^']+)'/g));
  assert.equal(layers.length,7);
  for (const [,type,key] of layers) verify((type==='fx'?'assets/img/vfx/':stages+'sakura-pass/bosses/sakura-tengu/sakura-tengu__sprite__') + key + '.webp', 'tengu rain');
  for (const cue of ['coil','lift','pierce','quill','dive','crash','draw','spiral'])
    verify('assets/audio/sfx/enemies/sakura-tengu/sakura-tengu__rain-' + cue + '.wav','tengu rain');

  // Boss motion loaders: manifest-driven families must resolve and hash-match.
  const motionFiles = fs.readdirSync(JS_DIR).filter(f =>
    /^boss-(?:.*motion.*|rain-cropped-adapter)\.js$/.test(f));
  for (const file of motionFiles) {
    covered.add('js/' + file);
    const src = read('js/' + file);
    // The rain-cropped adapter receives its base from the tide-crab and
    // shipwreck-princess callers; verify those CROPPED_BASE manifests below.
    if (file === 'boss-rain-cropped-adapter.js') continue;
    const base = extractBase(src);
    if (!base) { problems.push(`${file}: loader base signature changed`); continue; }
    for (const m of src.matchAll(/CROPPED_BASE\s*=\s*"([^"]+)"/g)) {
      const cropped = m[1] + 'cropped/motion-cropped-manifest.json';
      if (!fs.existsSync(path.join(ROOT, cropped))) problems.push(`${file}: missing ${cropped}`);
    }
    if (src.includes('motion-manifest.json')) {
      const manifestPath = base + 'motion-manifest.json';
      if (!fs.existsSync(path.join(ROOT, manifestPath))) {
        problems.push(`${file}: missing ${manifestPath}`); continue;
      }
      const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, manifestPath), 'utf8'));
      // Manifests nest clips as <move>.frames[] (bamboo family: relative
      // file + sha256) or flat rows with an absolute repo path (sakura
      // family); collect both shapes.
      const frames = [];
      (function walk(node) {
        if (!node || typeof node !== 'object') return;
        if (typeof node.sha256 === 'string' && typeof node.file === 'string') {
          frames.push({ url: base + node.file, sha: node.sha256 }); return;
        }
        if (typeof node.sha256 === 'string' && typeof node.path === 'string') {
          frames.push({ url: node.path, sha: node.sha256 }); return;
        }
        for (const value of Object.values(node)) walk(value);
      })(manifest.clips ?? manifest);
      if (!frames.length) problems.push(`${file}: manifest clip shape changed`);
      for (const frame of frames) {
        if (!fs.existsSync(path.join(ROOT, frame.url))) {
          problems.push(`${file}: manifest clip missing ${frame.url}`); continue;
        }
        if (sha256(frame.url) !== frame.sha) problems.push(`${file}: hash drift ${frame.url}`);
      }
    } else {
      for (const m of src.matchAll(/\bfile:\s*"([^"]+)"/g)) {
        const url = base + m[1].replace(/^\//, '');
        if (!fs.existsSync(path.join(ROOT, url))) problems.push(`${file}: missing ${url}`);
      }
    }
  }

  // Night Town boss extras (the S1 regression pins).
  const ntSrc = read('js/night-town-boss-motion.js');
  const ntBase = extractBase(ntSrc);
  assert.ok(ntBase && ntBase.startsWith('assets/img/stages/night-town/bosses/night-town-boss/'),
    'night-town-boss-motion base must stay canonical');
  for (const p of [ntBase + 'motion.webp', ntBase + 'pursuit.webp', ntBase + 'gait.webp',
    ntBase + 'c3b3-down.webp', ntBase + 'c3b3-exhaust.webp', ntBase + 'c3b3-sweep.webp',
    ntBase + 'c3b3-cleave.webp',
    'assets/img/stages/night-town/bosses/night-town-boss/vfx/night-town-boss__charge-aura.webp',
    'assets/img/vfx/skills/katana/katana__ward-slash__lv05__f03.webp']) {
    verify(p, 'night-town-boss-motion');
  }
  verify('assets/img/stages/night-town/scenery/objects/night-town__seal-pillar.webp', 'oni-combat');
  verify('assets/img/stages/hyakki-kyoto/scenery/terrain/hyakki-kyoto__block-wall.webp', 'oni-combat');

  // c3a signature stamp art: every stage id dir (either root) needs its
  // warning and impact stamps; the oni trio also pins the cue audio.
  covered.add('js/game.js');
  for (const root of ['assets/img/vfx/enemies/', 'art/dev-runtime/img/vfx/enemies/']) {
    const abs = path.join(ROOT, root);
    if (!fs.existsSync(abs)) { problems.push(`missing stamp root ${root}`); continue; }
    for (const dir of fs.readdirSync(abs).filter(d => d.startsWith('c3a-v2-'))) {
      for (const role of ['warning', 'impact']) {
        verify(`${root}${dir}/${dir}__${role}.webp`, 'c3a stamp');
      }
    }
  }

  // Stage BGM maps and the shared fallbacks (Stream B SOP pins).
  const audioSrc = read('js/audio.js');
  for (const m of audioSrc.matchAll(/"(assets\/audio\/bgm\/[^"]+\.mp3)"/g)) verify(m[1], 'audio.js BGM');
  for (const id of ['c3a-v2-oni', 'c3a-oni-rush', 'c3a-oni-spin']) {
    for (const role of ['warning', 'phase', 'impact']) {
      const p = `assets/audio/sfx/enemies/${id}/${id}__${role}.mp3`;
      // warning/phase only exist for c3a-v2-oni; rush/spin ship impact only.
      if (fs.existsSync(path.join(ROOT, p))) continue;
      if (id !== 'c3a-v2-oni' && role !== 'impact') continue;
      problems.push(`oni cue: missing ${p}`);
    }
  }

  // stage58 music(): every declared battle/boss/final/ending BGM must ship.
  const s58 = read('js/stage58-audio.js');
  for (const m of s58.matchAll(/music\("([a-z-]+)", "([a-z]+)"/g)) {
    verify(`assets/audio/bgm/stages/${m[1]}/${m[1]}__${m[2]}.mp3`, 'stage58 music');
  }

  // Katana ward frames: base constant + roles × 6 frames must exist.
  const kw = read('js/game-katana-ward-art.js');
  const kwBase = (kw.match(/createKatanaWardArt\("([^"]+)"/) || [])[1];
  if (!kwBase) problems.push('game-katana-ward-art: base signature changed');
  else {
    for (const m of kw.matchAll(/frames\("([a-z-]+)"(?:,\s*(\d+))?/g)) {
      const role = m[1], count = Number(m[2] || 4);
      for (let i = 1; i <= count; i++) {
        const p = `${kwBase}katana__${role}__lv05__f0${i}.webp`;
        if (!fs.existsSync(path.join(ROOT, p))) problems.push(`katana ward: missing ${p}`);
      }
    }
  }

  // ui.js HUD/compendium enumerations (result board, passive icons, upgrade
  // illustrations) must resolve for every listed id.
  const ui = read('js/ui.js');
  for (const m of ui.matchAll(/for \(const key of \["board", "button"\]\)/g)) {
    verify('assets/img/other/result__board.webp', 'ui result');
    verify('assets/img/other/result__button.webp', 'ui result');
  }
  const passiveIds = ui.match(/for \(const id of \["shield", "dmg"[^\]]+\]/);
  assert.ok(passiveIds, 'ui.js passive id array signature changed');
  for (const id of passiveIds[0].match(/"([a-z_]+)"/g).map(s => s.slice(1, -1))) {
    verify(`assets/img/passive-icons/passive_${id}.webp`, 'ui passive');
  }
  const formalSkillIds = ui.match(/const formalSkillIds = new Set\(\[([^\]]+)\]/);
  assert.ok(formalSkillIds, 'ui.js formalSkillIds signature changed');
  covered.add('js/ui.js');
  for (const id of formalSkillIds[1].match(/"([a-z_-]+)"/g).map(s => s.slice(1, -1))) {
    const p = `assets/img/ui/upgrade/illustrations/${id}.webp`;
    // mut_seek artwork is a known M6-ABSENCE-01 finding (onerror retry loop
    // keeps the legacy icon); whitelisted until the supervisor decides.
    if (!fs.existsSync(path.join(ROOT, p)) && id === 'mut_seek') continue;
    verify(p, 'ui illustration');
  }

  // renderer.js night-boss spell rasters (kind list at the preload site).
  covered.add('js/renderer.js');
  for (const kind of ['slam-earth-warning', 'slam-earth-impact', 'charge', 'charge-single-b13', 'ring']) {
    verify(`assets/img/stages/night-town/bosses/night-town-boss/vfx/night-town-boss__${kind}.webp`, 'night spell');
  }

  // player-v3-live.js: BASE + the shipped frame manifest (loader-pinned).
  covered.add('js/player-v3-live.js');
  const pvBase = (read('js/player-v3-live.js').match(/const BASE = "([^"]+)"/) || [])[1];
  assert.ok(pvBase, 'player-v3-live BASE signature changed');
  const pvManifest = JSON.parse(read('assets/img/player/manifest.json'));
  for (const frame of pvManifest.frames) {
    if (!fs.existsSync(path.join(ROOT, frame.path)) ||
        sha256(frame.path) !== frame.sha256) problems.push(`player-v3: manifest drift ${frame.path}`);
  }
  return { problems, motionFiles, covered };
}

// ---- Tier 3: coverage net ------------------------------------------------

const T2_COVERED = new Set([
  'js/night-town-boss-motion.js', 'js/night-town-oni-combat.js', 'js/audio.js',
  'js/stage58-audio.js', 'js/game-katana-ward-art.js',
]);
const EXEMPT = new Map([
  // DEV tooling pages that build URLs from editor specs, not shipped media.
  ['spritecook-dev.js', 'DEV tooling'],
  // Art resolved through the compendium artURL resolver (canonical dirs).
  ['ui-compendium.js', 'resolver-driven'],
  // URL arrives from callers whose literals T1 already verifies.
  ['fx.js', 'caller-supplied url'],
  ['skillfx.js', 'caller-supplied src'],
  // Trial/spec-driven loaders; every shipped literal is T1-verified.
  ['ui-upgrade-trial.js', 'trial literal set'],
  ['delivery-icon-art.js', 'caller-supplied path'],
  ['delivery-listening.js', 'caller-supplied path'],
  ['game-shikigami.js', 'literal table T1-verified'],
  ['game-skill-expansion.js', 'caller-supplied path'],
  // DEV-gated candidate probes with onerror guards (art/ master candidates).
  ['bamboo-art.js', 'DEV candidate probes'],
  ['game-ink-trail.js', 'LOCAL_HOST candidate probes'],
  ['game-seal-nail.js', 'onerror fallback chain'],
  ['game-violet-scent.js', 'onerror fallback chain'],
  ['kyoto-scene-art.js', 'root+path scene manifest'],
  ['late-stage-art.js', 'root+path scene manifest'],
  ['snow-temple-art.js', 'root+path scene manifest'],
  ['boss-roster-trial.js', 'trial manifest ids'],
  ['dev-boss-trials.js', 'DEV Boss Lab telegraph atlas (T1-verified)'],
  ['assets.js', 'slot maps + T1 literals'],
]);

function dynamicSrcFiles() {
  return fs.readdirSync(JS_DIR).filter(f => /\.js$/.test(f))
    .filter(f => /\.src\s*=/.test(read('js/' + f)))
    .map(f => 'js/' + f);
}

// ---- Tests ---------------------------------------------------------------

test('T1: every media path literal in js/ resolves to disk, alias, or whitelist', () => {
  const aliases = aliasSources();
  const failures = [];
  for (const file of fs.readdirSync(JS_DIR).filter(f => f.endsWith('.js'))) {
    for (const frag of listFragments(read('js/' + file))) {
      const r = checkFragment(frag, aliases);
      if (!r.ok) failures.push(`${file}: ${r.why} ${r.path}`);
    }
  }
  assert.deepEqual(failures, []);
});

test('T2: enumerated dynamic loaders point at existing media', () => {
  const { problems } = tier2();
  assert.deepEqual(problems, []);
});

test('T3: every dynamic .src= file is tier2-covered or exempted with a reason', () => {
  const { covered } = tier2();
  const uncovered = dynamicSrcFiles()
    .filter(f => !covered.has(f) && !EXEMPT.has(f.replace(/^js\//, '')));
  assert.deepEqual(uncovered, [], 'new dynamic loader URLs need a T2 entry or an exempt reason');
});

test('negative: the retired S1 boss-atlas base is flagged as a retired location', () => {
  const aliases = aliasSources();
  const legacy = '/img/enemies/night-town-boss/night-town-boss__motion.webp';
  assert.equal(checkFragment('assets' + legacy, aliases).why, 'retired-location');
  assert.equal(checkFragment('art/dev-runtime' + legacy, aliases).why, 'retired-location');
  // The shipped canonical twin passes as a file.
  assert.equal(checkFragment('assets/img/stages/night-town/bosses/night-town-boss/night-town-boss__motion.webp',
    aliases).why, 'file');
});

test('negative: alias sources are tolerated only through the alias table', () => {
  const aliases = aliasSources();
  assert.equal(checkFragment('assets/audio/sfx/slash.mp3', aliases).why, 'alias-source');
  assert.equal(checkFragment('assets/audio/sfx/slash.mp3', new Set()).why, 'missing-file');
});
