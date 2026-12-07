"use strict";

((root) => {
  const family = "Yokai Night Town Kai";
  const fontPath = "assets/fonts/YokaiNightTownKai-Bold.woff2";
  const messages = {
    regen:"妖力再生",
    pillar:"妖力石柱",
    hits:"石柱受擊",
    lure:"回血中・誘敵重擊",
    pillarReady:"妖力石柱正在回血！引大妖鬼重擊三次",
    pillarBroken:"妖力石柱碎裂！回血停止・大妖鬼破防",
    lureAgain:"再次誘敵！",
    down:"破防！傷害 ×",
    counter:"大妖鬼收勢・反擊時機",
    second:"鬼踏連震・第二階段",
    third:"鬼神五落・第三階段",
    firstWrong:"首次答錯禁攻 10 秒｜再錯 30 秒",
    againWrong:"已受反噬｜再錯禁攻 30 秒",
    seal:"封印問答",
    curse:"反噬禁攻",
    waitAnswer:"暫停作答",
    listen:"聽日語・選詞義",
    playing:"題音播放中",
    pierce:"結界破除！"
  };
  const hits = count => `${messages.hits} ${count || 0}/3`;
  const armorText = (reduction, healing = true) =>
    `妖力護甲・減傷 ${reduction}%${healing ? "・回血中" : ""}`;
  const armor = (count,duel,reduction,broken = false) => broken ? armorText(reduction,false)
    : `${duel ? armorText(reduction) : messages.regen}・${hits(count)}`;
  const recovery = (multiplier,seconds) => `${multiplier ? messages.down+multiplier : messages.counter}　${seconds} 秒`;
  const groups = {
    "必殺與普攻":["飛鬼墜地","狼牙旋狩","鬼神踏進","狼牙橫掃","狼牙直劈",
      "1/3　飛鬼墜地","5/5　飛鬼墜地","獅爪裂地","鬼燈巡狩","雙拍鎮門","回身重擊","裂門餘震"],
    "登場與階段":["狛犬石將出現！","燈籠法師出現！","大妖出現！把言靈留下！",
      "終王  大妖鬼","第 3 王  狛犬石將","擊敗任一位前王，終王才會現身",
      messages.second,messages.third,"百鬼圍觀・引大妖鬼重擊石柱","百鬼圍觀・前波首領仍在場",
      "大妖鬼已倒下・送達最後一單"],
    "石柱與反擊":[messages.pillar,armor(0,true,50),armor(1,true,80),armor(2,true,90),armor(3,true,50,true),
      `${hits(2)}・${messages.lureAgain}`,messages.pillarReady,messages.pillarBroken,messages.lure,
      recovery(1.3,"7.0"),recovery(null,"2.5")],
    "雷達與封印":["妖","東 西 南 北","10:00","封印 10s・"+messages.firstWrong,
      messages.seal+"・"+messages.againWrong,messages.curse+" 10s・"+messages.waitAnswer,
      messages.playing,messages.listen,messages.pierce,"LB　RB　Y　？","× 1"]
  };
  let status = "loading";
  if (root.document?.fonts && typeof FontFace === "function") {
    const face = new FontFace(family,`url(${fontPath})`,{weight:"700"});
    root.document.fonts.add(face);
    face.load().then(()=>{ status = "ready"; },()=>{ status = "fallback"; });
  } else status = "fallback";
  const font = size => `700 ${size}px ${status === "ready" ? '"'+family+'"' : "system-ui"}`;
  const api = {messages,hits,armorText,armor,recovery,groups,font,fontPath,status:()=>status};
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.NIGHT_TOWN_BOSS_HUD = api;
})(globalThis);
