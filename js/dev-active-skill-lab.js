"use strict";

window.DEV_ACTIVE_SKILL_LAB = {
  mount(api, actions, catalog) {
    api.loadArt();
    const params = new URLSearchParams(location.search);
    const stylesheet = document.createElement("link");
    stylesheet.rel = "stylesheet";
    stylesheet.href = "js/dev-active-skill-lab.css?v=20261204-c2";
    document.head.append(stylesheet);

    const skillOptions = catalog.ids.map(id => `<option value="${id}">${catalog.cards[id].zh}</option>`).join("");
    const panel = document.createElement("details");
    panel.id = "active-skill-lab";
    panel.open = true;
    panel.innerHTML = `
      <summary><span id="skill-lab-title">DEV 技能演練</span> <small id="katana-lab-hits" hidden></small></summary>
      <form aria-labelledby="skill-lab-title">
        <nav><a href="?dev=1&amp;stageLab=1&amp;meta=1">秘傳奧義商城與收藏</a></nav>
        <div class="lab-config">
          <label>關卡 <select name="stage">
            <option value="">依敵群選擇</option>${catalog.stages.map(({id,name}) => `<option value="${id}">${name}</option>`).join("")}
          </select></label>
          <label>技能 <select name="reviewSkill">${skillOptions}</select></label>
          <label>敵群 <select name="scene">
            <option value="normal">普通妖怪</option><option value="solo">單隻小怪</option>
            <option value="tank">重甲妖怪</option><option value="boss">單首領</option>
            <option value="bosses">三首領</option><option value="crowd">高密度怪群</option>
            <option value="kyoto">百鬼京都街口</option>
            <option value="closeBoss">貼身單王（100）</option><option value="midBoss">中距單王（240）</option>
            <option value="farBoss">遠距單王（360）</option><option value="empty">無敵人</option>
          </select></label>
          <label>種子 <input name="seed" type="number" min="0" max="4294967295" value="1201" inputmode="numeric" required></label>
          <label>視角 <select name="tilt"><option value=".6">2.5D</option><option value="1">2D</option></select></label>
          <label><input name="stationary" type="checkbox">固定敵人位置</label>
          <label><input name="diagnostics" type="checkbox" checked>顯示碰撞診斷</label>
        </div>
        <fieldset class="lab-config"><legend>搭配</legend>${[1,2,3].map(i => `
          <label>搭配 ${i}<select name="ally${i}"><option value="">無</option>${skillOptions}</select></label>`).join("")}
        </fieldset>
        <div class="lab-loadouts"></div>
        <p class="lab-balance-stats"></p>
        <p class="lab-message" role="status"></p>
        <div class="lab-buttons">
          <button type="submit">開始／重置</button>
          <button type="button" data-action="pause">暫停／繼續</button>
          <button type="button" data-action="draw">測試抽卡</button>
          <button type="button" data-action="late">測試後期發卡</button>
          <button type="button" data-action="build">本局構築</button>
        </div>
      </form>`;
    const form = panel.querySelector("form"), fields = form.elements;
    const title = panel.querySelector("#skill-lab-title"), hitsLabel = panel.querySelector("#katana-lab-hits");
    const message = panel.querySelector(".lab-message"), statsLabel = panel.querySelector(".lab-balance-stats");
    const loadouts = panel.querySelector(".lab-loadouts"), skillFields = new Map();
    for (const id of catalog.ids) {
      const field = document.createElement("fieldset");
      const name = catalog.cards[id].zh;
      field.innerHTML = `<legend>${name}</legend>
        <label>等級 <select aria-label="${name}等級">
          ${catalog.upgrades[id].map((_,i) => `<option value="${i+1}">Lv${i+1}</option>`).join("")}
        </select></label>
        <div class="lab-variants">${Object.values(catalog.mutations).filter(card => card.skillId === id && card.inPool === true).map(card =>
          `<label><input type="checkbox" value="${card.id}"> ${card.n}</label>`).join("")}</div>`;
      const rank = field.querySelector("select");
      rank.value = "5";
      const variants = [...field.querySelectorAll("input")];
      skillFields.set(id, {field,rank,variants});
      loadouts.append(field);
    }
    fields.reviewSkill.value = skillFields.has(params.get("skill")) ? params.get("skill") : "hamaya";
    if (catalog.stages.some(({id}) => id === params.get("stage"))) fields.stage.value = params.get("stage");
    if ([...fields.scene.options].some(option => option.value === params.get("scene"))) fields.scene.value = params.get("scene");
    const equipped = () => [fields.reviewSkill,fields.ally1,fields.ally2,fields.ally3].map(select => select.value).filter(Boolean);
    function refresh() {
      const active = new Set(equipped());
      for (const [id,{field,variants}] of skillFields) {
        field.hidden = !active.has(id);
        const atLimit = variants.filter(box => box.checked).length >= 2;
        for (const box of variants) box.disabled = !box.checked && atLimit;
      }
    }
    refresh();
    form.addEventListener("change", event => {
      refresh();
      if (event.target === fields.tilt) actions.tilt(Number(fields.tilt.value));
      if (event.target === fields.diagnostics) actions.diagnostics(fields.diagnostics.checked);
    });
    form.addEventListener("submit", event => {
      event.preventDefault();
      const ids = equipped();
      if (new Set(ids).size !== ids.length) {
        message.textContent = "同招技能只能裝備一次。";
        return;
      }
      if (ids.length === 4 && !ids.includes("katana")) {
        message.textContent = "四技能構築須包含妖刀。";
        return;
      }
      const loadout = ids.map(id => {
        const {rank,variants} = skillFields.get(id);
        return {id,rank:Number(rank.value),mutations:variants.filter(box => box.checked).map(box => box.value)};
      });
      actions.start({loadout,stage:fields.stage.value,scene:fields.scene.value,seed:Number(fields.seed.value),
        tilt:Number(fields.tilt.value),stationary:fields.stationary.checked,diagnostics:fields.diagnostics.checked});
      title.textContent = `DEV 技能演練 · ${catalog.cards[ids[0]].zh} Lv${loadout[0].rank}`;
      message.textContent = "";
      panel.open = false;
    });
    for (const button of form.querySelectorAll("[data-action]")) button.addEventListener("click", () => {
      actions[button.dataset.action](Number(fields.seed.value),Number(fields.tilt.value));
      panel.open = false;
    });
    panel.addEventListener("toggle", () => {
      if (!panel.open && panel.contains(document.activeElement)) actions.focusGame();
      if (!panel.open) return;
      const stats = actions.snapshot().balanceStats;
      statsLabel.textContent = stats ? `命中 ${stats.hits} · 有效傷害 ${stats.damage.toFixed(1)} · 擊倒 ${stats.kills} · 受擊扣油 ${stats.oilLoss}` : "";
    });
    for (const name of ["keydown","keyup"]) panel.addEventListener(name, event => event.stopPropagation());
    document.body.append(panel);
    window.ACTIVE_SKILL_LAB = Object.freeze({snapshot:actions.snapshot});
    return hits => {
      hitsLabel.hidden = !hits;
      if (hits) {
        const label = `近刃 ${hits.near} · 主風刃 ${hits.wind} · 雙段 ${hits.both} · 十字 ${hits.crosscut}`;
        if (hitsLabel.textContent !== label) hitsLabel.textContent = label;
      }
    };
  }
};
