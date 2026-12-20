'use strict';
// Perf results auto-return to the preview server (scratch/perf-reports)
// so iPad runs need no manual download/rename; manual export stays as fallback.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

test('client uploads each completed suite result with mode label', () => {
  const src = read('js/port-performance.js');
  assert.match(src, /\/__perf-report\?label=/);
  assert.match(src, /reportUploaded\(\(isoTest\.revision\|\|"m5-51"\)\+"-iso"/);
  assert.match(src, /reportUploaded\("m5-45-render"/);
  assert.match(src, /reportUploaded\("stress-"\+presetName/);
  assert.match(src, /reportUploaded\("barrier-aba"/);
  assert.match(src, /自動匯回失敗（\$\{result\.status\}），請手動下載 JSON/);
  assert.match(src, /下載診斷 JSON/); // manual fallback retained
});

test('server accepts only capped JSON perf reports into scratch/perf-reports', () => {
  const src = read('tools/serve-tilt.cjs');
  assert.match(src, /req\.method==='POST'&&req\.url\.startsWith\('\/__perf-report'\)/);
  assert.match(src, /8\*1024\*1024/);
  assert.match(src, /JSON\.parse\(body\.toString\('utf8'\)\)/);
  assert.match(src, /'scratch','perf-reports'/);
  assert.match(src, /replace\(\/\[\^a-zA-Z0-9_-\]\/g,''\)/); // label sanitized
});

test('collision, capacity prune and DEV gate', () => {
  const server = read('tools/serve-tilt.cjs');
  assert.match(server, /flag:'wx'/);
  assert.match(server, /rows\.slice\(50\)/);
  assert.match(server, /Name collision/);
  assert.match(server, /DEV perf entry required/); // server-side gate
  assert.match(server, /64\*1024\*1024/); // total capacity cap
  const client = read('js/port-performance.js');
  // DEV gate exists (port-performance.js panel entry): unescaped parens in
  // the old regex made it a capture group that could never match literally.
  assert.match(client, /get\("perf"\) !== "1"/);
});
