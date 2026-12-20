'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function loadQuizEnv() {
  const env = { window: {}, globalThis: {}, URLSearchParams };
  env.window = env; env.globalThis = env;
  vm.createContext(env);
  for (const f of ['js/dev-mode.js', 'js/delivery-lexicon.js', 'js/words.js', 'js/game-quiz-logic.js']) {
    vm.runInContext(fs.readFileSync(f, 'utf8'), env);
  }
  return env;
}

test('E2: batchE candidate gate is strictly loopback DEV and excludes Stage 3 v08 and public', () => {
  const gate = require('../js/dev-mode.js');
  assert.equal(gate.isBatchECandidate({ hostname: '127.0.0.1', port: '8857', search: '?dev=1&bossLab=configure&batchE=1', pathname: '/' }), true);
  assert.equal(gate.isBatchECandidate({ hostname: '127.0.0.1', port: '8857', search: '?dev=1&stageLab=1&stage=night-town&batchE=1', pathname: '/' }), true);
  assert.equal(gate.isBatchECandidate({ hostname: '127.0.0.1', port: '8857', search: '?dev=1&bossLab=configure&batchE=0', pathname: '/' }), false);
  assert.equal(gate.isBatchECandidate({ hostname: '127.0.0.1', port: '8857', search: '?renderer=hd2d&batchE=1', pathname: '/' }), false);
  assert.equal(gate.isBatchECandidate({ hostname: 'school.example', port: '443', search: '?dev=1&batchE=1', pathname: '/' }), false);
  assert.equal(gate.isBatchECandidate({ hostname: '127.0.0.1', port: '8858', search: '?dev=1&hd2d=v08&batchE=1', pathname: '/' }), false);
  assert.equal(gate.isBatchECandidate({ hostname: '127.0.0.1', port: '8857', search: '?dev=1&stageLab=1&stage=sakura-pass&batchE=1', pathname: '/' }), false);
});

test('E2: fixed seed 123 benchmark eliminates consecutive distractor pair repeats while keeping 3 unique choices & difficulty order', () => {
  const env = loadQuizEnv();
  const stages = env.DELIVERY_LEXICON.stages;
  const all = stages.flatMap(s => s.words);
  const extra = env.CONTENT.getAnswerCandidates();

  const run = (avoidConsecutiveRepeat, useExtra) => {
    let seed = 123 >>> 0;
    const rnd = () => { seed = (Math.imul(1664525, seed) + 1013904223) >>> 0; return seed / 4294967296; };
    const shuffle = a => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
    let repeats = 0;
    for (const st of stages) {
      const prevMap = new Map();
      for (let i = 0; i < 500; i++) {
        const w = st.words[i % st.words.length];
        const prev = prevMap.get(w.jp);
        const ans = env.GAME_QUIZ_LOGIC.answerChoices(w, {
          districtWords: st.words, allWords: all, extraWords: useExtra ? extra : [],
          shuffle, previous: prev, avoidConsecutiveRepeat
        });
        assert.equal(ans.length, 3);
        assert.ok(ans.includes(w));
        assert.equal(new Set(ans.map(x => x.jp.normalize('NFC'))).size, 3);
        const dist = ans.filter(x => x !== w).map(x => x.jp).sort();
        if (prev && prev.slice().sort().join('|') === dist.join('|')) repeats++;
        prevMap.set(w.jp, dist);
      }
    }
    return repeats;
  };

  assert.ok(run(false, true) > 0);
  assert.equal(run(true, true), 0);
  assert.ok(run(false, false) > 0);
  assert.equal(run(true, false), 0);
});

test('E2: preserves difficulty tiers and allows repeat when no legal alternative exists', () => {
  const env = loadQuizEnv();
  const q = env.GAME_QUIZ_LOGIC;
  const target = { jp: 'はこ', zh: '盒子' };

  // When sameMarks has only 2 items and differentMarks has 1 item, keep 1 from sameMarks + 1 from differentMarks
  const mixed = q.answerChoices(target, {
    districtWords: [],
    allWords: [{ jp: 'いぬ', zh: '狗' }, { jp: 'ねこ', zh: '貓' }, { jp: 'がま', zh: '蝦蟆' }],
    extraWords: [],
    shuffle: a => a.slice(),
    previous: ['いぬ', 'ねこ'],
    avoidConsecutiveRepeat: true
  });
  assert.equal(mixed.length, 3);
  assert.ok(mixed.includes(target));
  assert.ok(mixed.some(w => w.jp === 'いぬ') && mixed.some(w => w.jp === 'がま'));

  // When ONLY 2 distractors exist in total, allow repeat cleanly instead of crashing or dropping choices
  const sparse = q.answerChoices(target, {
    districtWords: [],
    allWords: [{ jp: 'いぬ', zh: '狗' }, { jp: 'ねこ', zh: '貓' }],
    extraWords: [],
    shuffle: a => a.slice(),
    previous: ['いぬ', 'ねこ'],
    avoidConsecutiveRepeat: true
  });
  assert.equal(sparse.length, 3);
  assert.equal(new Set(sparse.map(w => w.jp)).size, 3);
  assert.ok(sparse.includes(target));

  // game.js passes avoidConsecutiveRepeat gated by isBatchECandidate
  const gameSrc = fs.readFileSync('js/game.js', 'utf8');
  assert.match(gameSrc, /avoidConsecutiveRepeat:\s*window\.DEV_MODE\?\.isBatchECandidate\?\.\(window\.location\)\s*===\s*true/);
});
