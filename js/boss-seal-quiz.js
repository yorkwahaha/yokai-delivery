"use strict";

((root) => {
  function create(word,ans,level,audioPath,intro) {
    const meanings = ans.map(w=>w.zh?.normalize("NFKC").trim());
    const listening = level >= 3 && !!audioPath && meanings.every(Boolean) &&
      new Set(meanings).size === meanings.length;
    return {word,ans,wrong:[],lock:.4,mode:listening?"listening":"text",
      audioPath:listening?audioPath:null,audioState:"idle",intro:!listening && intro};
  }

  function present(quiz,reading,audio,introduce) {
    if (!reading) return;
    if (quiz.mode === "text") {
      if (quiz.intro) { quiz.intro = false; introduce(); }
      return;
    }
    if (quiz.audioState !== "idle") return;
    quiz.audioState = "playing";
    const cancel = audio.speakRecorded(quiz.audioPath,status=>{
      if (quiz.audioState !== "playing") return;
      quiz.audioState = status === "heard" ? "heard" : "fallback";
      delete quiz.cancelAudio;
      if (status !== "heard") quiz.mode = "text";
    });
    if (quiz.audioState === "playing") quiz.cancelAudio = cancel;
  }

  function hide(quiz,expired = false) {
    if (quiz?.mode !== "listening" || quiz.audioState === "heard" ||
        (quiz.audioState === "idle" && !expired)) return;
    quiz.mode = "text";
    quiz.audioState = "fallback";
    quiz.cancelAudio?.();
    delete quiz.cancelAudio;
  }

  const canAnswer = quiz => !!quiz && (quiz.mode !== "listening" || quiz.audioState === "heard");
  function feedback(quiz,correct,audio) {
    if (correct && quiz.mode === "listening" && canAnswer(quiz)) audio.speak(quiz.word.jp,{duck:false});
  }

  const api = {create,present,hide,canAnswer,feedback};
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.BOSS_SEAL_QUIZ = api;
})(globalThis);
