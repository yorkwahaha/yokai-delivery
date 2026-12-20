// Pure Japanese answer-choice construction extracted from game.js (Phase 1).
// No access to player state, stage runtime, localStorage, DOM, or globals beyond window export.
window.GAME_QUIZ_LOGIC = (() => {
  const writtenLength = text => Array.from(String(text || "").normalize("NFC")).length;
  const kanaScript = text => {
    const chars = Array.from(String(text || "").normalize("NFC"));
    if (chars.length && chars.every(ch => /[ぁ-ゖー]/u.test(ch))) return "hiragana";
    if (chars.length && chars.every(ch => /[ァ-ヺー]/u.test(ch))) return "katakana";
    return "mixed";
  };
  const kanaMarks = text => [
    /ー/u.test(text),
    /[ぁぃぅぇぉっゃゅょゎゕゖァィゥェォッャュョヮヵヶ]/u.test(text),
    /[\u3099\u309a]/u.test(text.normalize("NFD"))
  ].join("/");
  function answerChoices(word, { districtWords, allWords, extraWords, shuffle, previous, avoidConsecutiveRepeat = false }) {
    const seen = new Set([word.jp.normalize("NFC")]);
    const distractors = [];
    const targetLength = writtenLength(word.jp);
    const targetScript = kanaScript(word.jp);
    const targetMarks = kanaMarks(word.jp);
    const sameMarks = [], differentMarks = [], sameScript = [], sameLength = [], other = [];
    for (const w of [...districtWords,...allWords,...extraWords]) {
      if (!w?.jp || (word.zh && w.zh === word.zh)) continue;
      const jp = w.jp.normalize("NFC");
      if (seen.has(jp)) continue;
      seen.add(jp);
      const matchingLength = writtenLength(jp) === targetLength;
      if (kanaScript(jp) === targetScript) {
        if (!matchingLength) sameScript.push(w);
        else (kanaMarks(jp) === targetMarks ? sameMarks : differentMarks).push(w);
      } else {
        (matchingLength ? sameLength : other).push(w);
      }
    }
    const pools = [sameMarks,differentMarks,sameScript,sameLength,other];
    const prevSet = avoidConsecutiveRepeat && Array.isArray(previous) && previous.length >= 2
      ? new Set(previous.map(p => String(p || "").normalize("NFC")))
      : null;
    const isPrev = w => !!prevSet && prevSet.has(w.jp.normalize("NFC"));
    const hasNonPrevLater = idx => {
      for (let j = idx + 1; j < pools.length; j++) {
        if (pools[j].some(w => !isPrev(w))) return true;
      }
      return false;
    };
    // All released prompts have enough exact matches. Sparse future packs
    // still get real, unique choices with same-script words used first.
    for (let idx = 0; idx < pools.length; idx++) {
      if (distractors.length === 2) break;
      const pool = pools[idx];
      if (!pool.length) continue;
      const draw = shuffle(pool);
      if (prevSet) {
        if (distractors.length === 0) {
          if (draw.length >= 2 && isPrev(draw[0]) && isPrev(draw[1])) {
            const altIdx = draw.findIndex((w, i) => i >= 2 && !isPrev(w));
            if (altIdx >= 2) {
              draw[1] = draw[altIdx];
            } else if (hasNonPrevLater(idx)) {
              distractors.push(draw[0]);
              continue;
            }
          }
          distractors.push(...draw.slice(0, 2));
        } else {
          if (isPrev(distractors[0])) {
            const alt = draw.find(w => !isPrev(w));
            if (alt) { distractors.push(alt); continue; }
            if (hasNonPrevLater(idx)) continue;
          }
          distractors.push(draw[0]);
        }
        continue;
      }
      if (!distractors.length && draw.length >= 3 && previous?.includes(draw[0].jp) && previous.includes(draw[1].jp)) {
        draw[1] = draw[2];
      }
      distractors.push(...draw.slice(0,2-distractors.length));
    }
    if (prevSet && distractors.length < 2) {
      for (const pool of pools) {
        for (const w of pool) {
          if (distractors.length === 2) break;
          if (!distractors.includes(w)) distractors.push(w);
        }
      }
    }
    return shuffle([word, ...distractors]);
  }
  return Object.freeze({ writtenLength, kanaScript, answerChoices });
})();
