"use strict";

if (window.DEV_MODE?.isUniversalBossLab(location)) window.DEV_BOSS_LAB = (() => {
  // With the boss-mechanics gate on, the lab config/summary live under the
  // gate's own isolated progress key, never the layered entry's namespace.
  const baseStorageKey = window.DEV_MODE.bossMechanicsEnabled?.(location) === true
    ? window.DEV_MODE.sessionKey(location)+":boss-lab-v1"
    : window.DEV_MODE.hd2dLabVersion?.(location) === "v08"
      ? "yokai-hd2d-v08-sakura-pass-v1:boss-lab-v1" : "yokai-delivery-dev-v1:boss-lab-v1";
  const sakuraTrial = window.DEV_MODE.sakuraBossTrial?.(location);
  const storageKey = sakuraTrial ? baseStorageKey+":"+sakuraTrial : baseStorageKey;
  const armors = [50,80,90];
  const presets = {
    melee: ["妖刀／靈針／靈陣／符咒 Lv5", ["katana","needle","barrier","boom"], 2],
    bow: ["神弓遠距", ["katana","hamaya","needle","thunder"], 2],
    summons: ["式神召喚", ["katana","shikigami","seal_nail","barrier"], 2],
    poison: ["紫藤毒香持續傷害", ["katana","ink_trail","barrier","wind_hole"], 2],
    control: ["妖絲／妖毬／風穴", ["katana","spider_silk","ice_ball","wind_hole"], 2],
    noShoes: ["無鞋基準", ["katana","needle","barrier","boom"], 0]
  };
  function mount(doc, model, actions) {
    const defaults = {
      schema:1, armorRules:2, stage:model.defaultStage || "night-town", wave:4, level:20, oil:100, hp:100, armor:model.armor.intact,
      pillar:0, crowd:!model.solo, quiz:!model.solo, phase:0, skills:{katana:5,needle:5,barrier:5,boom:5},
      mutations:[], passives:{spd:2}, late:{}
    };
    const e = (tag, text) => {
      const node = doc.createElement(tag);
      if (text !== undefined) node.textContent = text;
      return node;
    };
    const button = (text, handler) => {
      const node = e("button",text);
      node.type = "button";
      if (handler) node.addEventListener("click",handler);
      return node;
    };
    const select = options => {
      const node = e("select");
      for (const [value, name] of options) {
        const option = e("option",name);
        option.value = value;
        node.append(option);
      }
      return node;
    };
    const number = (min,max) => Object.assign(e("input"),{type:"number",min,max,required:true});
    const check = () => Object.assign(e("input"),{type:"checkbox"});
    const ranks = max => Array.from({length:max+1},(_,n)=>[n,n ? "Lv"+n : "無"]);
    const label = (name, control) => {
      const node = e("label");
      control.setAttribute("aria-label",name);
      node.append(e("span",name),control);
      return node;
    };
    const group = (title, parent) => {
      const node = e("fieldset");
      node.append(e("legend",title));
      parent.append(node);
      return node;
    };
    const validInt = (value,min,max) => Number.isInteger(value) && value >= min && value <= max;
    const bossMechanicsMoves = model.bossMechanicsMoves || null;
    const bossMoveApplicable = (stage,wave) => !!(bossMechanicsMoves && +wave === 4 && bossMechanicsMoves[stage]);
    const guardianWave = (stage,wave) => model.guardianMoves && stage === "sakura-pass" && [1,3].includes(wave);
    const princessWave = (stage,wave) => model.princessMoves && stage === "sakura-pass" && wave === 2;
    const tenguWave = (stage,wave) => model.tenguMoves && stage === "sakura-pass" && wave === 4;
    const sakuraTrialWave = (stage,wave) => model.trials && stage === "sakura-pass" && wave === 4;
    const bambooTrialWave = (stage,wave) => model.bambooParryTrial && stage === "bamboo-maze" && wave === 4;
    const bambooTrials = model.bambooParryTrial ? {
      bambooParry:model.bambooParryTrial,
      bambooParryV4:"竹筍彈刀 V4・三重封技",
      bambooParryV5:"竹筍彈刀 V5・最終封技精修",
      bambooParryV6:"竹筍彈刀 V6・主動迎擊與全圖石碑"
    } : null;
    const trialWave = (stage,wave) => sakuraTrialWave(stage,wave) || bambooTrialWave(stage,wave);
    const trialOptionsFor = (stage,wave) => bambooTrialWave(stage,wave)
      ? bambooTrials : sakuraTrialWave(stage,wave) ? model.trials : null;
    function validate(config) {
      const record = data => !!data && typeof data === "object" && !Array.isArray(data);
      const c = config;
      if (!record(c) || c.schema !== 1 || !Object.hasOwn(model.stages,c.stage) ||
          !validInt(c.wave,1,model.stages[c.stage].waves) || !validInt(c.level,1,1000) ||
          !validInt(c.hp,1,100) || !armors.includes(c.armor) || !validInt(c.pillar,0,3) ||
          ![0,2,3].includes(c.phase) || typeof c.quiz !== "boolean" || typeof c.crowd !== "boolean") {
        throw new Error("請檢查關卡、波次、等級與戰鬥設定。");
      }
      if (!record(c.skills) || Object.keys(c.skills).length > model.slots ||
          Object.entries(c.skills).some(([id, rank]) => !Object.hasOwn(model.skills,id) || !validInt(rank,1,5))) {
        throw new Error(`最多可帶 ${model.slots} 招主動技能，各招 Lv1–Lv5。`);
      }
      if (!record(c.passives) || Object.entries(c.passives).some(([id,rank]) =>
          !Object.hasOwn(model.passives,id) || !validInt(rank,1,model.passives[id].max)) ||
          !record(c.late) || Object.entries(c.late).some(([id,rank]) =>
          !Object.hasOwn(model.late,id) || !validInt(rank,1,200))) {
        throw new Error("被動或精進等級超出配置範圍。");
      }
      if (!Array.isArray(c.mutations)) throw new Error("變異必須是清單。");
      const accepted = [];
      for (const id of c.mutations) {
        if (!Object.hasOwn(model.mutations,id) || !model.canMutate(id,accepted,c.skills))
          throw new Error("變異需要對應技能，且須遵守共用家族及每招上限。");
        accepted.push(id);
      }
      const capacity = model.oilCapacity(c);
      if (!validInt(c.oil,1,capacity)) throw new Error(`玩家起始油量須介於 1 至 ${capacity}。`);
      const {sakuraMove,bossMove,trial,...rest} = c;
      const sanitized = {...rest,...(model.solo ? {crowd:false,quiz:false} : {}),armorRules:defaults.armorRules,phase:c.stage === "night-town" && c.wave === 4 ? c.phase : 0};
      const moves = guardianWave(c.stage,c.wave) ? model.guardianMoves :
        princessWave(c.stage,c.wave) ? model.princessMoves : tenguWave(c.stage,c.wave) ? model.tenguMoves : null;
      if (moves && sakuraMove) {
        if (!Object.hasOwn(moves,sakuraMove)) throw new Error("請選擇此波 Boss 的招式。");
        sanitized.sakuraMove = sakuraMove;
      }
      if (trial && trialWave(c.stage,c.wave)) {
        if (!record(trial)) throw new Error("請選擇有效的戰鬥機制候選。");
        const options = trialOptionsFor(c.stage,c.wave);
        if (options && Object.hasOwn(options,trial.id)) sanitized.trial = {id:trial.id};
      }
      if (bossMove) {
        const mechMoves = bossMoveApplicable(c.stage,c.wave) ? bossMechanicsMoves[c.stage] : null;
        if (!mechMoves || !Object.hasOwn(mechMoves,bossMove)) throw new Error("請選擇此波 Boss 機制候選招式。");
        sanitized.bossMove = bossMove;
      }
      if((sanitized.trial?.id==="bambooParryV4" || sanitized.trial?.id==="bambooParryV5" || sanitized.trial?.id==="bambooParryV6") && (!c.skills.katana || bossMove))
        throw new Error("三重封技須裝備妖刀，並將候選招式留空。");
      return sanitized;
    }
    function readLocal(key,fallback) {
      try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
    }
    function writeLocal(key,value) {
      try { localStorage.setItem(key,JSON.stringify(value)); return true; } catch { return false; }
    }
    let current;
    try {
      const saved = readLocal(storageKey,defaults);
      // Existing saves could not distinguish the previous default from a chosen 50%.
      if (saved.armorRules === undefined && saved.armor === 50) saved.armor = defaults.armor;
      current = validate(saved);
    } catch { current = defaults; }
    if(bambooTrials && ["#v3","#v4","#v5","#v6"].includes(location.hash)) {
      current=validate({...defaults,stage:"bamboo-maze",quiz:false,crowd:false,
        skills:{katana:5,needle:4,barrier:3,boom:3},
        trial:{id:location.hash==="#v6"?"bambooParryV6":location.hash==="#v5"?"bambooParryV5":location.hash==="#v4"?"bambooParryV4":"bambooParry"}});
    }
    let summaryRows = readLocal(storageKey+":summary",[]);
    if (!Array.isArray(summaryRows)) summaryRows = [];
    const style = e("style",`
      #boss-lab-config{box-sizing:border-box;width:min(940px,calc(100% - 24px));max-height:calc(100dvh - 24px);margin:auto;overflow:auto;padding:clamp(12px,3vw,26px);background:#fff8e8;color:#25150f;border:2px solid #8e5b40;border-radius:12px;font:15px/1.5 system-ui}
      #boss-lab-config::backdrop{background:#21120dd9}
      #boss-lab-config form{display:grid;gap:12px}
      #boss-lab-config fieldset{min-width:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,185px),1fr));gap:10px;border:1px solid #c8a991;border-radius:8px}
      #boss-lab-config label{display:grid;align-content:start;gap:4px}
      #boss-lab-config input:not([type=checkbox]),#boss-lab-config select,#boss-lab-config textarea{box-sizing:border-box;width:100%;min-height:36px;font:inherit;background:#fffdf7;color:inherit}
      #boss-lab-config textarea{min-height:70px}
      #boss-lab-config button,#boss-lab-battle button{min-height:34px;padding:4px 8px;font:inherit}
      #boss-lab-config :focus-visible,#boss-lab-battle :focus-visible{outline:3px solid #87651c;outline-offset:2px}
      #boss-lab-config [hidden],#boss-lab-battle[hidden],#boss-lab-battle button[hidden]{display:none}
      #boss-lab-config h2,#boss-lab-config p{margin:0}
      #boss-lab-config .actions,#boss-lab-battle .actions{display:flex;flex-wrap:wrap;gap:5px}
      #boss-lab-battle{position:fixed;z-index:22;bottom:8px;left:8px;max-width:min(550px,calc(100vw - 16px));background:#fff8e8;color:#25150f;border:1px solid #8e5b40;border-radius:8px;padding:6px;font:13px/1.35 system-ui}
      #boss-lab-battle details{max-height:36vh;overflow:auto}
      #boss-lab-battle pre{white-space:pre-wrap;margin:6px 0;font:inherit}
    `);
    const dialog = e("dialog");
    dialog.id = "boss-lab-config";
    dialog.setAttribute("aria-labelledby","boss-lab-title");
    const title = Object.assign(e("h2",model.solo ? "八關 Boss 單挑驗收" : "Boss Lab"),{id:"boss-lab-title",tabIndex:-1});
    const form = e("form");
    form.setAttribute("aria-labelledby",title.id);
    const notice = e("p");
    notice.setAttribute("aria-live","polite");
    const error = e("p");
    error.setAttribute("role","alert");
    const preset = select([["custom","自訂配置"],...Object.entries(presets).map(([id,row])=>[id,row[0]])]);
    form.append(title);
    if (model.solo) form.append(e("p","任選小王或尾王，直接開始一對一決戰。不配送、不答題、不生成一般小怪。第三至八關尾王候選招式仍為 DEV 原型。"));
    form.append(label("快速配置",preset));
    const basic = group("戰鬥設定",form);
    const stage = select(Object.entries(model.stages).map(([id,s])=>[id,s.name]));
    const wave = select([]);
    const playerLevel = number(1,1000), oil = number(1,100), hp = number(1,100);
    const armor = select(armors.map(n=>[n,n+"%"]));
    const pillar = select([[0,"0/3"],[1,"1/3"],[2,"2/3"],[3,"已破壞"]]);
    const crowd = check(), quiz = check();
    basic.append(label("關卡",stage),label("Boss 波次",wave),label("玩家等級",playerLevel),
      label("玩家初始油量",oil),label("Boss 初始血量 %",hp));
    if (!model.solo) basic.append(label("先回答封印題",quiz));
    const sakuraMove = model.guardianMoves && select([["","輪替"],...Object.entries(model.guardianMoves)]);
    const sakuraMoveLabel = sakuraMove && label("千年櫻守招式",sakuraMove);
    if (sakuraMoveLabel) basic.append(sakuraMoveLabel);
    const princessMove = model.princessMoves && select([["","輪替"],...Object.entries(model.princessMoves)]);
    const princessMoveLabel = princessMove && label("夜櫻鬼姬招式",princessMove);
    if (princessMoveLabel) basic.append(princessMoveLabel);
    const tenguMove = model.tenguMoves && select([["","輪替"],...Object.entries(model.tenguMoves)]);
    const tenguMoveLabel = tenguMove && label("花天狗招式",tenguMove);
    if (tenguMoveLabel) basic.append(tenguMoveLabel);
    const trialPick = (model.trials || model.bambooParryTrial) && select([["","舊版戰鬥（基準）"],...Object.entries(model.trials || {})]);
    const trialLabels = trialPick ? [label("戰鬥機制",trialPick)] : [];
    basic.append(...trialLabels);
    const bossMove = bossMechanicsMoves && select([["","輪替"]]);
    const bossMoveLabel = bossMove && label("Boss 機制候選招式",bossMove);
    if (bossMoveLabel) basic.append(bossMoveLabel);
    function fillTrialOptions(stageId,wave) {
      if (!trialPick) return;
      const keep = trialPick.value;
      const options = trialOptionsFor(stageId,wave);
      trialPick.replaceChildren(...select([["","舊版戰鬥（基準）"],...Object.entries(options || {})]).children);
      trialPick.value = options && Object.hasOwn(options,keep) ? keep : "";
    }
    function fillBossMoves(stageId,wave) {
      if (!bossMove) return;
      const keep = bossMove.value;
      const moves = bossMoveApplicable(stageId,wave) ? bossMechanicsMoves[stageId] : null;
      bossMove.replaceChildren(...select([["","輪替"],...Object.entries(moves || {})]).children);
      bossMove.value = moves && Object.hasOwn(moves,keep) ? keep : "";
    }
    const oni = group("夜行町第四波",form);
    const armorNote = e("p",`石柱完整時使用所選減傷。石柱破壞後減傷 ${model.armor.broken}%，永久停止回血。`);
    armorNote.id = "boss-lab-armor-note";
    armor.setAttribute("aria-describedby",armorNote.id);
    const armorLabel=label("石柱減傷",armor),pillarLabel=label("石柱受擊",pillar);
    oni.append(armorLabel,pillarLabel);
    if (!model.solo) oni.append(label("百鬼圍觀 D3",crowd));
    oni.append(armorNote);
    const skills = group(`主動技能（${model.slots} 槽）`,form);
    const skillRows = Array.from({length:model.slots},(_,i)=>{
      const skill = select([["","空槽"],...Object.entries(model.skills)]);
      const rank = select(ranks(5).slice(1));
      const slot = group(`第 ${i+1} 槽`,skills);
      slot.append(label(`技能 ${i+1}`,skill),label(`技能 ${i+1} 等級`,rank));
      return {skill,rank};
    });
    const mutations = group("合法變異",form);
    const passiveGroup = group("被動能力",form);
    const passives = Object.fromEntries(Object.entries(model.passives).map(([id,p])=>{
      const control = select(ranks(p.max));
      passiveGroup.append(label(p.name,control));
      return [id,control];
    }));
    const lateGroup = group("後期精進（已選層數）",form);
    const late = Object.fromEntries(Object.entries(model.late).map(([id,name])=>{
      const control = number(0,200);
      lateGroup.append(label(name,control));
      return [id,control];
    }));
    const json = e("textarea");
    const transfer = e("details");
    transfer.append(e("summary","配置 JSON"),label("匯入或匯出配置 JSON",json),
      button("匯入 JSON",()=>{
        try {
          setFields(validate(JSON.parse(json.value)));
          preset.value = "custom";
          error.textContent = "";
        } catch (err) { error.textContent = err.message; }
      }),
      button("匯出 JSON",()=>{
        try {
          json.value = JSON.stringify(validate(readFields()),null,2);
          json.focus();
          json.select();
          error.textContent = "";
        } catch (err) { error.textContent = err.message; }
      }));
    const launch = button(model.solo ? "開始單挑" : "開始戰鬥");
    launch.type = "submit";
    form.append(notice,error,transfer,launch);
    dialog.append(form);
    dialog.addEventListener("cancel",event=>event.preventDefault());
    const battle = e("aside");
    battle.id = "boss-lab-battle";
    battle.hidden = true;
    const buttons = e("div");
    buttons.className = "actions";
    buttons.append(button("相同配置重新挑戰",()=>start(current)),
      button("返回配置",()=>{
        actions.leave();
        battle.hidden = true;
        show();
      }));
    function quick(labelText, values) {
      const control = button(labelText,()=>start({...current,...values}));
      control.dataset.oni = "1";
      buttons.append(control);
    }
    for (const pct of armors) quick(`護甲 ${pct}%`,{armor:pct});
    quick("50% 三連",{hp:50,phase:2});
    quick("25% 五連",{hp:25,phase:3});
    quick("破柱快測",{pillar:2});
    for (const [id,name] of Object.entries(model.trials ? {"":"舊版基準",...model.trials}
      : model.bambooParryTrial ? {"":"舊版基準",...bambooTrials} : {})) {
      const control = button("換："+name,()=>start({...current,trial:id ? {id} : undefined}));
      control.dataset.trial = id;
      buttons.append(control);
    }
    const detail = e("details");
    detail.open = true;
    const metrics = e("pre"), history = e("select");
    history.setAttribute("aria-label","歷次戰鬥摘要");
    const previous = e("pre");
    detail.append(e("summary","即時戰鬥診斷"),metrics,label("歷次戰鬥摘要",history),previous);
    battle.append(buttons,detail);
    doc.head.append(style);
    doc.body.append(dialog,battle);
    let chosen = [], configuredPhase = 0;
    function skillValues() {
      return Object.fromEntries(skillRows.filter(r=>r.skill.value).map(r=>[r.skill.value,+r.rank.value]));
    }
    function readFields() {
      const values = fields => Object.fromEntries(Object.entries(fields)
        .filter(([,node])=>+node.value > 0).map(([id,node])=>[id,+node.value]));
      const move = guardianWave(stage.value,+wave.value) ? sakuraMove.value
        : princessWave(stage.value,+wave.value) ? princessMove.value
        : tenguWave(stage.value,+wave.value) ? tenguMove.value : "";
      const mechMove = bossMove && bossMoveApplicable(stage.value,+wave.value) &&
        Object.hasOwn(bossMechanicsMoves[stage.value],bossMove.value) ? bossMove.value : "";
      return {schema:1,armorRules:defaults.armorRules,stage:stage.value,wave:+wave.value,level:+playerLevel.value,oil:+oil.value,
        hp:+hp.value,armor:+armor.value,pillar:+pillar.value,crowd:!model.solo && crowd.checked,quiz:!model.solo && quiz.checked,
        phase:configuredPhase,skills:skillValues(),passives:values(passives),late:values(late),mutations:[...chosen],
        ...(trialPick?.value && trialWave(stage.value,+wave.value) ? {trial:{id:trialPick.value}} : {}),
        ...(move ? {sakuraMove:move} : {}),...(mechMove ? {bossMove:mechMove} : {})};
    }
    function setWaves(next) {
      const count = model.stages[stage.value].waves;
      const options = select(Array.from({length:count},(_,i)=>[i+1, model.solo
        ? `${i===count-1?"尾王":`小王 ${i+1}`}・${model.stages[stage.value].bossNames?.[i] || ""}`
        : `第 ${i+1} 波`]));
      wave.replaceChildren(...options.children);
      wave.value = Math.min(next,count);
    }
    function refresh() {
      fillTrialOptions(stage.value,+wave.value);
      const c = readFields();
      if (sakuraMoveLabel) sakuraMoveLabel.hidden = !guardianWave(c.stage,c.wave);
      if (princessMoveLabel) princessMoveLabel.hidden = !princessWave(c.stage,c.wave);
      if (tenguMoveLabel) tenguMoveLabel.hidden = !tenguWave(c.stage,c.wave);
      for (const node of trialLabels) node.hidden = !trialWave(c.stage,c.wave);
      if (bossMoveLabel) { fillBossMoves(c.stage,c.wave); bossMoveLabel.hidden = !bossMoveApplicable(c.stage,c.wave); }
      const harbor=c.stage==="rain-port"&&c.wave===4;
      oni.hidden = !harbor && (c.stage !== "night-town" || c.wave !== 4);
      oni.querySelector("legend").textContent=harbor?"雨夜港町第四波・C4-B1":"夜行町第四波";
      armorLabel.firstChild.textContent=harbor?"固定減傷":"石柱減傷";
      armor.setAttribute("aria-label",harbor?"固定減傷":"石柱減傷");
      pillarLabel.hidden=harbor;
      armorNote.textContent=harbor?"四方海嘯原型：固定減傷，無石柱、無額外回血。建議先比較 50%。":`石柱完整時使用所選減傷。石柱破壞後減傷 ${model.armor.broken}%，永久停止回血。`;
      oil.max = model.oilCapacity(c);
      const options = Object.entries(model.mutations).filter(([,m])=>c.skills[m.skill]);
      const valid = [];
      for (const id of chosen) if (model.canMutate(id,valid,c.skills)) valid.push(id);
      chosen = valid;
      mutations.replaceChildren(e("legend","合法變異"));
      if (!options.length) mutations.append(e("p","目前技能組沒有可選變異。"));
      for (const [id,m] of options) {
        const tick = check();
        tick.checked = chosen.includes(id);
        tick.disabled = !tick.checked && !model.canMutate(id,chosen,c.skills);
        tick.addEventListener("change",()=>{
          chosen = tick.checked ? [...chosen,id] : chosen.filter(key=>key!==id);
          refresh();
          [...mutations.querySelectorAll("input")].find(node=>node.value===id)?.focus();
        });
        tick.value = id;
        mutations.append(label(`${model.skills[m.skill]}｜${m.name}`,tick));
      }
      for (const row of skillRows) {
        row.rank.disabled = !row.skill.value;
        for (const option of row.skill.options) option.disabled = !!option.value && option.value !== row.skill.value &&
          skillRows.some(other=>other!==row && other.skill.value===option.value);
      }
      const spent = Object.values(c.skills).reduce((sum,n)=>sum+n,0) - (c.skills.katana ? 1 : 0)
        + chosen.length + Object.values(c.passives).reduce((sum,n)=>sum+n,0)
        + Object.values(c.late).reduce((sum,n)=>sum+n,0);
      notice.textContent = `玩家 Lv${c.level} · 構築至少需 ${spent} 次升級 · 油量上限 ${oil.max}` +
        (spent > c.level-1 || !c.skills.katana ? " · 此構築超出自然跑關條件" : "") +
        (Object.keys(c.late).length ? " · 自然跑關須先耗盡一般候選才會發精進" : "");
    }
    function setFields(c) {
      stage.value=c.stage; setWaves(c.wave); playerLevel.value=c.level;
      oil.value=c.oil; hp.value=c.hp; armor.value=c.armor; pillar.value=c.pillar;
      crowd.checked=c.crowd; quiz.checked=c.quiz; chosen=[...c.mutations]; configuredPhase=c.phase;
      if (sakuraMove) sakuraMove.value=guardianWave(c.stage,c.wave) ? c.sakuraMove || "" : "";
      if (princessMove) princessMove.value=princessWave(c.stage,c.wave) ? c.sakuraMove || "" : "";
      if (tenguMove) tenguMove.value=tenguWave(c.stage,c.wave) ? c.sakuraMove || "" : "";
      if (trialPick) {
        fillTrialOptions(c.stage,c.wave);
        trialPick.value=trialWave(c.stage,c.wave) ? c.trial?.id || "" : "";
      }
      if (bossMove) {
        fillBossMoves(c.stage,c.wave);
        bossMove.value = bossMoveApplicable(c.stage,c.wave) && Object.hasOwn(bossMechanicsMoves[c.stage],c.bossMove || "") ? c.bossMove : "";
      }
      const selected = Object.entries(c.skills);
      skillRows.forEach(({skill,rank},i)=>{
        skill.value=selected[i]?.[0] || "";
        rank.value=selected[i]?.[1] || 1;
      });
      for (const [id,node] of Object.entries(passives)) node.value=c.passives[id] || 0;
      for (const [id,node] of Object.entries(late)) node.value=c.late[id] || 0;
      refresh();
    }
    function show() {
      setFields(current);
      if (!dialog.open) dialog.showModal();
      title.focus();
    }
    function start(config) {
      try { config=validate(config); } catch (err) {
        error.textContent=err.message;
        if (!dialog.open) dialog.showModal();
        return;
      }
      current=config;
      error.textContent="";
      const saved=writeLocal(storageKey,current);
      for (const control of buttons.querySelectorAll("[data-oni]"))
        control.hidden=current.wave!==4||(current.stage!=="night-town"&&
          !(current.stage==="rain-port"&&control.textContent.startsWith("護甲 ")));
      for (const control of buttons.querySelectorAll("[data-trial]")) {
        const trialId = control.dataset.trial;
        control.hidden = trialId === "bambooParryV6" || trialId === "bambooParryV5" || trialId === "bambooParryV4" || trialId === "bambooParry" ? !bambooTrialWave(current.stage,current.wave)
          : trialId === "" ? !trialWave(current.stage,current.wave) : !sakuraTrialWave(current.stage,current.wave);
        control.disabled = trialId === (current.trial?.id || "");
      }
      dialog.close();
      battle.hidden=false;
      actions.start(config);
      if (!saved) metrics.textContent="瀏覽器目前無法保存配置。";
    }
    form.addEventListener("submit",event=>{ event.preventDefault(); start(readFields()); });
    stage.addEventListener("change",()=>{setWaves(1); configuredPhase=0;});
    wave.addEventListener("change",()=>{configuredPhase=0;if(stage.value==="rain-port"&&+wave.value===4)armor.value="50";});
    hp.addEventListener("change",()=>{configuredPhase=0;});
    preset.addEventListener("change",()=>{
      const row=presets[preset.value];
      if (row) setFields({...readFields(),skills:Object.fromEntries(row[1].map(id=>[id,5])),
        mutations:[],passives:row[2] ? {spd:row[2]} : {},late:{},oil:100});
    });
    form.addEventListener("change",event=>{
      if (event.target!==preset && !mutations.contains(event.target)) {
        preset.value="custom";
        refresh();
      }
    });
    form.addEventListener("input",event=>{
      if (event.target===playerLevel || lateGroup.contains(event.target)) refresh();
    });
    const fmt = value => Number.isFinite(value) ? Number(value.toFixed(2)) : "—";
    function report(s) {
      return [`${s.title || "等候 Boss"}　HP ${fmt(s.hp)} / ${fmt(s.max)}　${s.result || ""}`,
        `減傷 ${s.armor}%　石柱 ${s.pillar}${s.healing ? "・回血中" : ""}　戰鬥 ${fmt(s.seconds)} 秒　破柱 ${fmt(s.breakSeconds)} 秒`,
        s.oil != null ? `玩家剩餘油量 ${fmt(s.oil)}` : "",
        s.trial ? `借風 ${s.trial.casts} 次　封印 ${s.trial.breaks} 次　壓住 ${s.trial.holds} 次　掙脫爆 ${s.trial.escapes || 0} 次　分身 ${s.trial.clones || 0} 次${s.trial.chains ? `　連影 ${s.trial.chains} 次` : ""}${s.trial.feathersDropped ? `　掉羽 ${s.trial.feathersDropped}／拾羽 ${s.trial.feathersPicked || 0}` : ""}　散風 ${s.trial.hits} 次` : "",
        s.parry?.version>=5 ? `V${s.parry.version} 結界・${s.parry.stones.length ? `妖刀有效 Lv${s.parry.katanaLevel ?? 1}・剩 ${s.parry.stones.length} 座（HP ${s.parry.stones.map(st=>fmt(st.hp)).join("／")}）` : "已破解・全技能恢復"}` : "",
        s.parry?.version===4 ? `V4 結界・${s.parry.stones.length ? "剩 "+s.parry.stones.length+" 座" : "已破解"}` : "",
        s.parry ? `彈刀 ${({launch:"擊飛",down:"倒地",rise:"起身"})[s.parry.playerPhase] || s.parry.phase}　發射 ${s.parry.round}/${s.parry.volley}　在途 ${s.parry.shots}　回擊命中 ${s.parry.returns}　末次扣血 ${fmt(s.parry.lastDamage)}　事件 ${(s.parry.events||[]).join("／")}` : "",
        s.intactArmor != null ? `完整／破柱減傷 ${s.intactArmor}%／${s.brokenArmor}%` : "",
        s.downSeconds > 0 ? `破防！傷害 ×${s.downMultiplier}　剩餘 ${fmt(s.downSeconds)} 秒` : "",
        `原始傷害 ${fmt(s.raw)}　實扣 ${fmt(s.damage)}　護甲吸收 ${fmt(s.absorbed)}　回血 ${fmt(s.healed)}`,
        `七秒破防輸出 ${fmt(s.vulnerabilityDamage)}`,s.buildMessage,
        ...Object.entries(s.skills).map(([id,n])=>`${model.skills[id] || model.passives[id.replace("passive:","")]?.name || id}　${fmt(n)}`)].filter(Boolean).join("\n");
    }
    function refreshHistory() {
      const options=select([["","選擇摘要"],...summaryRows.map((row,i)=>[i,
        `${model.stages[row.config?.stage]?.name || ""} #${row.config?.wave}${row.config?.trial ? "｜"+(model.trials?.[row.config.trial.id] || bambooTrials?.[row.config.trial.id] || row.config.trial.id) : ""}｜${row.config?.armor}%${row.brokenArmor == null ? "" : "/"+row.brokenArmor+"%"}｜${row.result}｜${fmt(row.seconds)}s`])]);
      history.replaceChildren(...options.children);
    }
    history.addEventListener("change",()=>{
      const row=history.value==="" ? null : summaryRows[+history.value];
      previous.textContent=row ? report(row)+"\n"+JSON.stringify(row.config) : "";
    });
    refreshHistory();
    show();
    return {
      refresh(s) { if (detail.open && !battle.hidden) metrics.textContent=report(s); },
      complete(s) {
        summaryRows=[s,...summaryRows].slice(0,12);
        writeLocal(storageKey+":summary",summaryRows);
        refreshHistory();
      }
    };
  }
  return {mount};
})();
