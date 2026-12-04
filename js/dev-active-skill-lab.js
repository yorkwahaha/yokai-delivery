"use strict";

window.DEV_ACTIVE_SKILL_LAB = {
  mount(api, actions, catalog) {
    api.loadArt();
    const {review,katanaReview,needleReview,balanceReview}=catalog;
    // Keep this roster aligned with the recorded experimental build matrix.
    const balanceRecommended={needle:"b3",seal_nail:"c",wind_hole:"a",fire:"a",ink_trail:"b",barrier:"a",
      thunder:"b",boom:"a",hamaya:"b",spider_silk:"b"};
    const combatSkills=new Set(["wind_hole","spider_silk","ice_ball"]);
    const params=new URLSearchParams(location.search);
    const silkTrial=params.get("skill")==="spider_silk";
    const stylesheet=document.createElement("link");
    stylesheet.rel="stylesheet";
    stylesheet.href="js/dev-active-skill-lab.css?v=20261203-balance2";
    document.head.append(stylesheet);

    const panel=document.createElement("details");
    panel.id="active-skill-lab";
    if(needleReview)panel.dataset.review="c2c";
    if(balanceReview)panel.dataset.review="balance";
    panel.open=true;
    panel.innerHTML=`
      <summary aria-labelledby="skill-lab-title"><span id="skill-lab-title">${balanceReview ? "DEV 全技能驗收" : `DEV 秘術演練${needleReview ? " · C2-C 靈針" : katanaReview ? " · C2-B 妖刀" : review ? " · C1 技能驗收" : ""}`}</span>${katanaReview ? ' <small id="katana-lab-hits" hidden aria-live="off"></small>' : ""}</summary>
      <form aria-labelledby="skill-lab-title">
        ${balanceReview ? '<a href="?dev=1&stageLab=1&meta=1">秘傳奧義商城試玩</a>' : ""}
        ${katanaReview || catalog.meteorReview ? `<nav aria-label="追加候選比較">
          <a href="?dev=1&stageLab=1&skillLab=expansion&review=c2a-v31">黑狼 V3.1</a> ·
          <a href="?dev=1&stageLab=1&skillLab=expansion&review=c2a-v32">黑狼 V3.2</a> ·
          <a href="?dev=1&stageLab=1&skillLab=expansion&review=c2b&katanaArt=1">妖刀原比例</a> ·
          <a href="?dev=1&stageLab=1&skillLab=expansion&review=c2b&katanaArt=1&katanaRatio=new">妖刀新比例</a>
        </nav>` : ""}
        <p>${balanceReview ? "切換方案後用同一種子重置。選滿三招搭配可試四技能構築。" : needleReview ? "切換方案時保留種子、敵群、等級與構築，再按開始／重置比較。移動試玩請取消固定敵人位置。" : katanaReview ? "用相同敵群、種子與構築重置比較。開始後可站定或用 WASD 移動，空白鍵衝刺。"
          : catalog.wolfGrowthReview ? "式神可選 Lv1～Lv5。新版 Lv3 召喚黑狼，Lv5 雙狼覺醒 V3.2；原版可另選 Lv5 方案。用同一種子與敵群按開始／重置比較。"
          : review ? "單招隔離測試。選同一種子、敵群與站位切換 Lv4／Lv5。毒香和封印釘請移動並讓敵人追擊。"
          : "妖刀固定起手。七招秘術任選一至三招。毒香與封印釘須移動布置，測試時建議取消固定敵人位置。"}</p>
        <div class="lab-config">
          ${balanceReview ? `<label for="balance-stage">關卡</label><select id="balance-stage" name="balanceStage">
            <option value="">依敵群選擇</option>${catalog.balanceStages.map(({id,name})=>`<option value="${id}">${name}</option>`).join("")}
          </select>` : ""}
          ${katanaReview ? `
            <div><label for="katana-lab-mode">妖刀方案</label> <select id="katana-lab-mode" name="katanaMode">
              <option value="lv4">Lv4 近身斬</option><option value="lv5">現行 Lv5</option>
              <option value="c1">C1 近刃護身</option><option value="ward">C2-B 近刃護身 V1</option>
              ${Object.entries(catalog.katanaV2Scales).map(([id,scale])=>`<option value="${id}">雙段斬擊 V2 · ${Math.round(scale*100)}%</option>`).join("")}
            </select></div>
            ${catalog.katanaArtTrial ? `<div><label for="katana-ratio">刀光比例</label> <select id="katana-ratio" name="katanaRatio">
              <option value="original">原比例</option><option value="new">目前新版／窄風刃</option><option value="large">紅色近刃 ×1.5／窄風刃</option>
            </select></div>` : ""}
            <div><label for="katana-lab-build">構築</label> <select id="katana-lab-build" name="katanaBuild">
              <option value="">單招妖刀</option>
              ${catalog.katanaBuilds.map((build,index)=>`<option value="${index}">${["katana",...build].map(id=>catalog.cards[id].zh).join("＋")}</option>`).join("")}
            </select></div>` : balanceReview ? `<div><label for="balance-skill">技能</label> <select id="balance-skill" name="reviewSkill">
            ${catalog.ids.map(id=>`<option value="${id}">${catalog.cards[id].zh}</option>`).join("")}
          </select></div>` : review ? `<label>技能 <select name="reviewSkill">
            ${needleReview ? "" : '<option value="baseline">妖刀 Lv1 基線</option>'}
            ${catalog.ids.map(id=>`<option value="${id}">${catalog.cards[id].zh}</option>`).join("")}
          </select></label>` : ""}
          ${needleReview ? `<div><label for="needle-lab-mode">靈針方案</label>
            <select id="needle-lab-mode" name="needleMode">
              <option value="b3">B3 疾輪聚針 · 35%</option>
              <option value="b2-35">B2 雙段聚針 · 35%</option>
              <option value="current">現行</option><option value="c1">C1 八方補針</option>
              <option value="a">A 八方疾輪</option><option value="b">B 疾針・雙段輪射</option>
            </select></div>
            <label>構築 <select name="needleBuild"><option value="">單招靈針</option>${catalog.needleBuilds.map((build,index)=>`<option value="${index}">${["needle",...build].map(id=>catalog.cards[id].zh).join("＋")}</option>`).join("")}</select></label>` : ""}
          ${catalog.meteorReview ? `<label data-wolf-build>構築 <select name="wolfBuild">
            <option value="">單招式神</option>
            ${catalog.wolfBuilds.map((build,index)=>`<option value="${index}">${[build[0],"shikigami",...build.slice(1)].map(id=>catalog.cards[id].zh).join("＋")}</option>`).join("")}
          </select></label>` : ""}
          <label>敵群 <select name="scene">
            <option value="normal">普通妖怪</option><option value="solo">單隻小怪</option>
            <option value="tank">重甲妖怪</option>
            <option value="boss">單首領</option><option value="bosses">三首領</option>
            <option value="crowd">高密度怪群</option>
            ${review ? '<option value="kyoto">百鬼京都街口</option>' : ''}
            ${catalog.meteorReview ? '<option value="empty">無敵人（護衛跟隨）</option>' : ''}
            ${needleReview || balanceReview ? '<option value="closeBoss">貼身單王（100）</option><option value="midBoss">中距單王（240）</option><option value="farBoss">遠距單王（360）</option><option value="empty">無敵人</option>' : ""}
            ${katanaReview ? '<option value="closeBoss">貼身單王（100）</option><option value="farBoss">遠距單王（360）</option><option value="empty">無敵人</option>' : ''}
          </select></label>
          <label>種子 <input name="seed" type="number" min="0" max="4294967295" value="${review ? 1201 : 101}" inputmode="numeric" required></label>
          <label>視角 <select name="tilt"><option value=".6">2.5D</option><option value="1">2D</option></select></label>
          <label><input name="stationary" type="checkbox"> 固定敵人位置</label>
          <label><input name="diagnostics" type="checkbox" checked> ${katanaReview ? "顯示斬擊範圍、刀氣軌跡及命中數" : "顯示碰撞診斷"}</label>
        </div>
        <div class="lab-loadouts"></div>
        ${balanceReview ? `<fieldset class="lab-config"><legend>搭配（可留空）</legend>${[1,2,3].map(i=>`
          <label for="balance-ally-${i}">搭配 ${i}</label><select id="balance-ally-${i}" name="balanceAlly${i}">
            <option value="">無</option>${catalog.ids.map(id=>`<option value="${id}">${catalog.cards[id].zh}</option>`).join("")}
          </select>`).join("")}
          <label><input type="checkbox" name="balanceAll"> 搭配也採推薦候選</label></fieldset>
          <p class="lab-balance-stats"></p><nav aria-label="專項比較"><a href="?dev=1&amp;stageLab=1&amp;skillLab=expansion&amp;review=c2c">靈針歷史方案</a> · <a href="?dev=1&amp;stageLab=1&amp;skillLab=expansion&amp;review=c1">C1 歷史驗收</a></nav>` : ""}
        <p class="lab-message" role="status"></p>
        <div class="lab-buttons">
          <button type="submit">開始／重置</button>
          <button type="button" data-action="pause">暫停／繼續</button>
          ${review ? "" : '<button type="button" data-action="draw">測試抽卡</button><button type="button" data-action="late">測試後期發卡</button>'}
          <button type="button" data-action="build">本局構築</button>
        </div>
      </form>`;
    const form=panel.querySelector("form"), fields=form.elements;
    const title=panel.querySelector("#skill-lab-title");
    const katanaHits=panel.querySelector("#katana-lab-hits");
    const loadouts=panel.querySelector(".lab-loadouts"), message=panel.querySelector(".lab-message");
    const balanceStats=panel.querySelector(".lab-balance-stats");
    const sets=new Map();
    for (const id of catalog.ids) {
      const field=document.createElement("fieldset");
      const name=catalog.cards[id].zh;
      field.innerHTML=`<legend>${name}</legend>
        ${katanaReview ? "" : `<label>等級 <select aria-label="${name}等級">
          ${review ? "" : '<option value="0">未裝備</option>'}${catalog.upgrades[id].map((_,i)=>`<option value="${i+1}">Lv${i+1}</option>`).join("")}
        </select></label>`}
        ${id==="shikigami" && catalog.wolfGrowthReview ? `<div><label for="wolf-growth">成長方案</label>
          <select id="wolf-growth" name="wolfGrowth">
            <option value="new">新版 · Lv3 雙狼</option><option value="original">原版 · Lv3～Lv4 單狼</option>
          </select></div>` : ""}
        ${balanceReview && catalog.balanceModes[id] ? `<label for="balance-mode-${id}">方案</label> <select id="balance-mode-${id}" data-balance-mode>
          ${combatSkills.has(id) ? "" : '<option value="">現行</option>'}${Object.entries(catalog.balanceModes[id])
            .sort(([a],[b])=>Number(b.startsWith("combat-"))-Number(a.startsWith("combat-")))
            .map(([mode,label])=>`<option value="${mode}">${combatSkills.has(id) && !mode.startsWith("combat-") ? "前輪・" : ""}${label}${!combatSkills.has(id) && balanceRecommended[id]===mode ? "（推薦）" : ""}</option>`).join("")}
        </select>` : ""}
        ${review && !katanaReview && !needleReview && !balanceReview && catalog.candidates[id] ? `<label>方案 <select data-candidate>
          <option value="">現行</option><option value="1">${catalog.candidates[id]}（Lv5 候選）</option>
          ${id==="shikigami" && catalog.meteorReview ? '<option value="2">流星穿梭 V2（Lv5 候選）</option><option value="3">迅雷・冥牙 V3（Lv5 候選）</option><option value="3.1">迅雷・冥牙 V3.1（狼嚎波前）</option><option value="3.2">迅雷・冥牙 V3.2（三波長嘯）</option>' : ""}
        </select></label>` : ""}
        ${id==="shikigami" && catalog.wolfGrowthReview ? `<div><label for="howl-visual">V3.2 聲浪</label>
          <select id="howl-visual" name="howlVisual">
            <option value="expanded">放大修正版</option><option value="original">原聲浪</option>
          </select></div>` : ""}
        <div class="lab-variants">${Object.values(catalog.mutations).filter(card=>card.skillId===id && card.inPool===true).map(card=>
          `<label><input type="checkbox" value="${card.id}"> ${card.n}</label>`).join("")}</div>`;
      loadouts.append(field);
      sets.set(id,field);
    }
    if (katanaReview) {
      fields.scene.value="crowd";
      fields.diagnostics.checked=false;
      if (catalog.katanaArtTrial) {
        fields.katanaMode.value="v2-82";
        const ratio=params.get("katanaRatio");
        fields.katanaRatio.value=["new","large"].includes(ratio) ? ratio : "original";
      }
    } else if (review) {
      const balanceSkill=params.get("skill");
      fields.reviewSkill.value=balanceReview ? combatSkills.has(balanceSkill) ? balanceSkill : "seal_nail"
        : needleReview ? "needle" : catalog.meteorReview ? "shikigami" : "katana";
      fields.diagnostics.checked=false;
      for (const field of sets.values()) field.querySelector("select").value="4";
      if(balanceReview){
        const requestedMode=params.get("mode");
        for(const [id,field] of sets){
          field.querySelector("select").value="5";
          const mode=field.querySelector("[data-balance-mode]");
          if(mode)mode.value=id===balanceSkill && Object.hasOwn(catalog.balanceModes[id],requestedMode)
            ? requestedMode : combatSkills.has(id) ? "combat-a" : balanceRecommended[id]??"";
        }
        fields.scene.value="crowd";
      }
      if(needleReview){sets.get("needle").querySelector("select").value="5";fields.scene.value="farBoss";fields.stationary.checked=true;}
      if(catalog.meteorReview){
        const wolves=sets.get("shikigami");
        wolves.querySelector("select").value="5";
        wolves.querySelector("[data-candidate]").value=String(catalog.wolfDefault);
        if(fields.howlVisual)fields.howlVisual.value=params.get("howlVisual")==="original" ? "original" : "expanded";
        fields.scene.value="crowd";
        title.textContent="DEV 秘術演練 · C2-A 流星雙狼 V"+catalog.wolfDefault;
      }
    } else {
      sets.get(silkTrial ? "spider_silk" : "hamaya").querySelector("select").value=silkTrial ? "1" : "5";
    }
    if (silkTrial && !review) {
      fields.scene.value="solo";
      fields.diagnostics.checked=false;
    }
    function refresh() {
      if(fields.katanaRatio)fields.katanaRatio.disabled=fields.katanaMode.value!=="v2-82";
      if(catalog.meteorReview){
        const wolves=fields.reviewSkill.value==="shikigami";
        fields.wolfBuild.disabled=!wolves || (!catalog.wolfGrowthReview && sets.get("shikigami").querySelector("select").value!=="5");
        fields.wolfBuild.closest("label").hidden=!wolves;
      }
      const equipped=[...sets.values()].filter(field=>Number(field.querySelector("select")?.value)>0);
      for (const [id,field] of sets) {
        const level=field.querySelector("select");
        const active=katanaReview || (review ? fields.reviewSkill.value===id : Number(level.value)>0);
        if (review) {
          field.hidden=!active;
          const candidate=field.querySelector("[data-candidate]");
          if (candidate) {
            const newGrowth = id==="shikigami" && fields.wolfGrowth?.value==="new";
            if(newGrowth)candidate.value="3.2";
            candidate.disabled=level.value!=="5" || newGrowth;
            if(id==="shikigami" && fields.howlVisual)
              fields.howlVisual.disabled=!active || level.value!=="5" || candidate.value!=="3.2";
          }
        }
        // Keep existing ranks editable when three candidate slots are occupied.
        if (!review) for (const option of [...level.options].slice(1)) option.disabled=!active && equipped.length===3;
        const boxes=[...field.querySelectorAll("input")];
        const selected=boxes.filter(box=>box.checked);
        for (const box of boxes) box.disabled=!active || (!box.checked && selected.length>=2);
      }
    }
    refresh();
    form.addEventListener("change",event=>{
      refresh();
      if(catalog.meteorReview && fields.reviewSkill.value==="shikigami" && event.target.matches("[data-candidate]")){
        const version=Number(event.target.value);
        if(actions.switchWolves(version))title.textContent=version ? `DEV C2-A · 式神 Lv5 · V${version}` : "DEV C2-A · 式神 Lv5 · 現行";
      }
      if (event.target===fields.tilt) actions.tilt(Number(fields.tilt.value));
      if (event.target===fields.diagnostics) actions.diagnostics(fields.diagnostics.checked);
    });
    form.addEventListener("submit",event=>{
      event.preventDefault();
      const loadout=[];
      let candidate=false, wolfVersion=0;
      const katanaMode=fields.katanaMode?.value;
      if (review && fields.reviewSkill?.value==="baseline") loadout.push({id:"katana",rank:1,mutations:[]});
      for (const [id,field] of sets) {
        if (review && !katanaReview && id!==fields.reviewSkill.value) continue;
        const rank=katanaReview ? katanaMode==="lv4" ? 4 : 5 : Number(field.querySelector("select").value);
        if (rank) loadout.push({id,rank,mutations:[...field.querySelectorAll("input:checked")].map(box=>box.value)});
        const version=Number(field.querySelector("[data-candidate]")?.value);
        candidate=review && rank===5 && !!version;
        if(id==="shikigami")wolfVersion=version;
      }
      if(fields.wolfBuild && !fields.wolfBuild.disabled && fields.wolfBuild.value!==""){
        for(const id of catalog.wolfBuilds[Number(fields.wolfBuild.value)])
          loadout.push({id,rank:5,mutations:[]});
      }
      if (fields.katanaBuild && fields.katanaBuild.value!=="") {
        for (const id of catalog.katanaBuilds[Number(fields.katanaBuild.value)]) loadout.push({id,rank:5,mutations:[]});
      }
      if(fields.needleBuild && fields.needleBuild.value!=="")for(const id of catalog.needleBuilds[Number(fields.needleBuild.value)])loadout.push({id,rank:5,mutations:[]});
      const modes={};
      if(balanceReview){
        const [primary]=loadout;
        const mode=sets.get(primary.id).querySelector("[data-balance-mode]")?.value;
        if(mode)modes[primary.id]=mode;
        for(const n of [1,2,3]){
          const id=fields[`balanceAlly${n}`].value;
          if(!id)continue;
          if(loadout.some(skill=>skill.id===id)){message.textContent="同招技能只能裝備一次。";return;}
          loadout.push({id,rank:5,mutations:[]});
          const recommended=balanceRecommended[id];
          if(fields.balanceAll.checked&&recommended)modes[id]=recommended;
        }
        if(loadout.length===4&&!loadout.some(skill=>skill.id==="katana")){
          message.textContent="四技能構築須包含妖刀。";
          return;
        }
      }
      const limit=balanceReview || needleReview || katanaReview || (catalog.meteorReview && fields.reviewSkill.value==="shikigami") ? 4 : 3;
      if (!loadout.length || loadout.length>limit || loadout.some(row=>row.mutations.length>2)) {
        message.textContent=`請選一至${limit===4 ? "四" : "三"}招，每招最多兩張變異。`;
        return;
      }
      actions.start({loadout,scene:fields.scene.value,seed:Number(fields.seed.value),
        tilt:Number(fields.tilt.value),stationary:fields.stationary.checked,diagnostics:fields.diagnostics.checked,candidate,wolfVersion,katanaMode,
        stage:fields.balanceStage?.value,modes,
        needleMode:fields.needleMode?.value,katanaRatio:fields.katanaRatio?.value,wolfGrowth:fields.wolfGrowth?.value,howlVisual:fields.howlVisual?.value});
      if (balanceReview) {
        const {id,rank}=loadout[0];
        title.textContent=`DEV · ${catalog.cards[id].zh} Lv${rank} · ${catalog.balanceModes[id]?.[modes[id]]??"現行"}`;
      } else if (needleReview) {
        title.textContent=`DEV C2-C · 靈針 Lv${loadout[0].rank} · ${fields.needleMode.selectedOptions[0].textContent}`;
      } else if (katanaReview) {
        const artLabel = catalog.katanaArtTrial && katanaMode === "v2-82" ? " · "+fields.katanaRatio.selectedOptions[0].textContent : "";
        title.textContent=`DEV C2-B 妖刀 · ${fields.katanaMode.selectedOptions[0].textContent}${artLabel}`;
      } else if (review) {
        const {id,rank}=loadout[0];
        if(id==="shikigami" && catalog.meteorReview){
          const growth=fields.wolfGrowth ? (fields.wolfGrowth.value==="new" ? " · 新版" : " · 原版") : "";
          title.textContent=`DEV C2-A · 式神 Lv${rank}${growth}${candidate ? ` · V${wolfVersion}` : ""}`;
        }else{
          const label=fields.reviewSkill.selectedOptions[0].textContent;
          const mode=candidate ? ` · ${sets.get(id).querySelector("[data-candidate]").selectedOptions[0].textContent}` : "";
          title.textContent=`DEV 秘術演練 · ${label}${fields.reviewSkill.value==="baseline"?"":` Lv${rank}`}${mode}`;
        }
      }
      message.textContent="";
      panel.open=false;
    });
    for (const button of form.querySelectorAll("[data-action]")) button.addEventListener("click",()=>{
      actions[button.dataset.action](Number(fields.seed.value),Number(fields.tilt.value));
      panel.open=false;
    });
    // A collapsed DEV panel must not keep focus on its summary or hidden controls.
    panel.addEventListener("toggle",()=>{
      if (!panel.open && panel.contains(document.activeElement)) actions.focusGame?.();
      if (panel.open && balanceStats) {
        const stats=actions.snapshot().balanceStats;
        balanceStats.textContent=stats ? `命中 ${stats.hits} · 有效傷害 ${stats.damage.toFixed(1)} · 擊倒 ${stats.kills} · 受擊扣油 ${stats.oilLoss}` : "";
      }
    });
    for (const name of ["keydown","keyup"]) panel.addEventListener(name,event=>event.stopPropagation());
    document.body.append(panel);
    window.ACTIVE_SKILL_LAB=Object.freeze({snapshot:actions.snapshot});
    if (!katanaHits) return;
    const summary=title.closest("summary");
    let lastTotal = -1;
    return hits => {
      if (!hits) {
        katanaHits.hidden = true;
        summary.removeAttribute("aria-describedby");
        lastTotal = -1;
        return;
      }
      const total = hits.near + hits.wind + hits.crosscut;
      if (total === lastTotal) return;
      lastTotal = total;
      katanaHits.textContent = `累計　近刃 ${hits.near} · 主風刃 ${hits.wind} · 雙段 ${hits.both} · 十字 ${hits.crosscut}`;
      katanaHits.hidden = false;
      summary.setAttribute("aria-describedby", katanaHits.id);
    };
  }
};
