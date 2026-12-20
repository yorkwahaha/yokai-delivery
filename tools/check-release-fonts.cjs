'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const publicFonts = [
  'YokaiCargoTC',
  'YokaiNightTownKai-Bold',
  'YokaiNotoSansJP',
  'YokaiTrialMoonStarsKaiT-Bold',
  'YokaiTrialMoonStarsKaiT-Regular',
  'YokaiYujiSyukuJP'
].map(name => `assets/fonts/${name}.woff2`);

function assertReleaseFonts(root) {
  assert.ok(fs.statSync(path.join(root, 'assets/fonts')).isDirectory(), 'release tree must have assets/fonts');
  const found = [];
  function visit(relative = '') {
    for (const item of fs.readdirSync(path.join(root, relative), { withFileTypes: true })) {
      if (!relative && (item.name === '.git' || item.name === 'node_modules')) continue;
      const file = relative ? `${relative}/${item.name}` : item.name;
      assert.ok(!item.isSymbolicLink(), `release tree contains linked path: ${file}`);
      if (item.isDirectory()) visit(file);
      else if (/\.(?:woff2?|ttf|otf|ttc|otc|eot)$/i.test(item.name)) found.push(file);
    }
  }
  visit();
  assert.deepEqual(found.sort(), publicFonts, 'release font paths differ from the allowlist');
  return found.length;
}

module.exports = { assertReleaseFonts };
if (require.main === module) {
  assert.equal(process.argv.length, 3, 'Usage: node tools/check-release-fonts.cjs <assembled-release-root>');
  console.log(`Release fonts: ${assertReleaseFonts(path.resolve(process.argv[2]))} allowed paths.`);
}
