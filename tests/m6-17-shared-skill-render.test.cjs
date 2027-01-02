const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const read = p => fs.readFileSync(p, 'utf8');
const game = read('js/game.js');
const skillfx = read('js/skillfx.js');
const expansion = read('js/game-skill-expansion.js');
const shikigami = read('js/game-shikigami.js');

// The 13 active skills: one combat entry each, no per-stage rendering fork.
const SKILLS = ['katana', 'barrier', 'fire', 'boom', 'thunder', 'needle',
  'ink_trail', 'seal_nail', 'shikigami', 'hamaya', 'spider_silk', 'ice_ball', 'wind_hole'];

test('M6-17: all 13 skills have a single shared definition / paint entry', () => {
  for (const id of SKILLS) assert.ok(game.includes(`"${id}"`), `${id} missing from game.js`);
  for (const id of ['katana', 'barrier', 'needle', 'boom', 'fire', 'thunder'])
    assert.match(skillfx, new RegExp(`define\\("${id}"`), `${id} missing from SKILLFX`);
  for (const id of ['hamaya', 'spider_silk', 'ice_ball', 'wind_hole'])
    assert.match(expansion, new RegExp(`define\\("${id}"`), `${id} missing from expansion catalog`);
});

test('M6-17: parameterized GPU reuse is stage-independent, fallbacks preserved', () => {
  // Keyed on the HD-2D sink, never on STAGE.id / version / stage name.
  assert.match(game, /const reuseSkillSprites = !!spatial;/);
  assert.doesNotMatch(game, /reuseSkillSprites = STAGE\.id/);
  // One flag, three consumers, each still null-guarded to the local paint path.
  for (const helper of ['ofudaProjectileSpec', 'ofudaDebrisAtlas', 'needleSprite'])
    assert.equal(game.split(`reuseSkillSprites&&SKILLFX.${helper}`).length - 1, 1, helper);
  // Thunder / ofuda-impact artFx use the shared present callbacks; thunder is
  // already stage-independent, ofuda impact must not re-exclude a stage.
  assert.match(game, /thunder\(p,image,data\) \{/);
  assert.match(game, /ofuda: \(p,image,data\) => \{/);
  assert.doesNotMatch(game, /ofuda:\s*!/);
  // Helpers return null when art is missing; callers fall back to paint().
  assert.match(skillfx, /function ofudaProjectileSpec[\s\S]*?if\(!image\?\.naturalWidth/);
  assert.match(skillfx, /function needleSprite[\s\S]*?if\(!image\?\.naturalWidth/);
  // Expansion skills paint through the shared publish callback when spatial.
  assert.match(game, /expansionApi\.paint\(null,effect[\s\S]*?spatial\.sprite\(null,s\.x,s\.y/);
});

test('M6-17: shikigami formal loaders use assets/ only (historical dev-runtime branch retired)', () => {
  assert.match(shikigami, /function loadMeteorArt\(art\)/);
  assert.match(shikigami, /function loadRoleArt\(art,waveHowl=false\)/);
  assert.doesNotMatch(shikigami, /art\/dev-runtime/);
  assert.match(shikigami, /const root = "assets\/img\/vfx\/shikigami\/shikigami__sprite__black-awakened-"/);
});

test('M7-R: stage promotion is separate from batch candidates and late-stage DEV adapters', () => {
  const entry = read('js/hd2d-entry.mjs');
  assert.doesNotMatch(entry, /isPublicHD2D|hd2dLabVersion|renderer=/);
  const dev = read('js/dev-mode.js');
  assert.match(dev, /const BATCH_B_STAGES = new Set\(\["night-town", "rain-port"\]\)/);
  assert.match(dev, /HD2D_LATE_STAGE_ADAPTERS/);
  assert.match(dev, /function isPublicHD2D/);
});
