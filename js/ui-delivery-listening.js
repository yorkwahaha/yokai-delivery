(() => {
"use strict";

function mount(doc) {
  const status = doc.createElement("p");
  status.id = "delivery-listening";
  status.hidden = true;
  status.setAttribute("role", "status");
  doc.body.appendChild(status);
  return {
    sync(parcel, reading) {
      const hidden = parcel?.mode !== "listening";
      if (status.hidden !== hidden) status.hidden = hidden;
      if (hidden) return;
      const mode = parcel.review ? "聽辨複習" : "聽辨配送";
      let topic = mode + (parcel.audioHeard ? "・前往收件處" : "・聆聽語音");
      if (parcel.fallback) topic = "一般配送・本次不蓋印";
      else if (parcel.crossRevealed) topic = mode + "・本次不蓋印";
      else if (reading) topic = "走到符合語音的圖片地墊";
      if (status.textContent !== topic) status.textContent = topic;
    }
  };
}

function labSettings(doc, params, wordsFor, actions) {
  let result;
  return {
    showResult(message) { result.textContent = message; },
    mount(panel, stage) {
      const word = doc.createElement("select");
      const marks = doc.createElement("select");
      const fault = doc.createElement("select");
      function options(select, label, entries, initial) {
        select.setAttribute("aria-label", label);
        select.replaceChildren(...entries.map(([value, caption]) => {
          const item = doc.createElement("option");
          item.value = value;
          item.textContent = caption;
          return item;
        }));
        if (entries.some(([value]) => value === initial)) select.value = initial;
      }
      function stageWords(initial) {
        options(word, "測試單字", wordsFor(stage.value).map(w => [w.jp, w.jp + " " + w.zh]), initial);
      }
      stageWords(params.get("word"));
      stage.addEventListener("change", () => stageWords());
      options(marks, "起始印記", Array.from({ length: 5 }, (_, i) => [String(i), i + "/4"]), params.get("marks") || "2");
      options(fault, "素材測試", [["", "正常素材"], ["audio", "語音缺失"], ["image", "圖片缺失"]], params.get("fault"));
      const start = doc.createElement("button");
      start.type = "button";
      start.textContent = "開始配送測試";
      start.addEventListener("click", () => {
        panel.hidden = true;
        actions.start(stage.value, word.value, Number(marks.value), fault.value);
      });
      const instructions = doc.createElement("p");
      instructions.textContent = "聽辨題取貨時播放一次。踩圖提交後會顯示正解並播放發音。";
      panel.hidden = false;
      panel.append(word, marks, fault, start, instructions);
      const quick = doc.createElement("div");
      const arrive = doc.createElement("button");
      arrive.type = "button";
      arrive.textContent = "到收件處";
      arrive.addEventListener("click", actions.arrive);
      const pickup = doc.createElement("button");
      pickup.type = "button";
      pickup.textContent = "取測試貨物";
      pickup.addEventListener("click", actions.pickup);
      result = doc.createElement("span");
      result.className = "delivery-lab-result";
      result.setAttribute("aria-live", "polite");
      quick.append(pickup, arrive, result);
      return quick;
    }
  };
}

globalThis.UI_DELIVERY_LISTENING = { mount, labSettings };
})();
