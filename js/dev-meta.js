(() => {
  'use strict';
  const key = 'yokai-delivery-dev-meta-v1:shop';
  const catalog = Object.freeze({
    ward: Object.freeze({ name: '破曉斬', price: 60, description: '斬擊附近妖怪，首領承受半傷。' }),
    lamp: Object.freeze({ name: '續燈印', price: 50, description: '恢復最多 30 點燈油。' })
  });
  const known = id => Object.hasOwn(catalog, id);
  const collectionReward = 40, title = '夜町識語';
  function createProfile({ read, write, lock, collection = () => ({ complete:false }) }) {
    function snapshot() {
      const raw = read();
      const data = raw == null ? {} : JSON.parse(raw);
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('invalid Meta save');
      const owned = Array.isArray(data.owned) ? [...new Set(data.owned.filter(known))] : [];
      return {
        coins: Number.isSafeInteger(data.coins) && data.coins >= 0 ? data.coins : raw == null ? 100 : 0,
        owned,
        equipped: owned.includes(data.equipped) ? data.equipped : null,
        collectionClaimed: data.collectionClaimed === true,
        titleEquipped: data.collectionClaimed === true && data.titleEquipped === true
      };
    }
    async function transact(change) {
      try {
        return await lock(() => {
          const data = snapshot();
          if (!change(data)) return false;
          write(JSON.stringify(data));
          return true;
        });
      } catch { return false; }
    }
    return {
      read: snapshot,
      buy: id => transact(data => {
        if (!known(id) || data.owned.includes(id) || data.coins < catalog[id].price) return false;
        data.coins -= catalog[id].price;
        data.owned.push(id);
        return true;
      }),
      equip: id => transact(data => {
        if (id !== null && !data.owned.includes(id)) return false;
        data.equipped = id;
        return true;
      }),
      earn: amount => transact(data => {
        if (!Number.isSafeInteger(amount) || amount <= 0 || !Number.isSafeInteger(data.coins + amount)) return false;
        data.coins += amount;
        return true;
      }),
      claimCollection: () => transact(data => {
        if (data.collectionClaimed || !collection().complete || !Number.isSafeInteger(data.coins + collectionReward)) return false;
        data.coins += collectionReward;
        data.collectionClaimed = true;
        return true;
      }),
      chooseTitle: equip => transact(data => {
        if (!data.collectionClaimed) return false;
        data.titleEquipped = equip === true;
        return true;
      })
    };
  }
  function createGauge() {
    let equipped = null, amount = 0;
    return {
      get equipped() { return equipped; },
      get amount() { return amount; },
      reset(id) { equipped = known(id) ? id : null; amount = 0; },
      earn(value) {
        if (equipped && Number.isFinite(value) && value > 0) amount = Math.min(100, amount + value);
      },
      cast(effect) {
        if (!equipped || amount < 100) return false;
        amount = 0;
        if (effect(equipped)) return true;
        amount = 100;
        return false;
      }
    };
  }
  function mount(doc, actions) {
    function collection() {
      const stage = CONTENT.getStage('night-town');
      const words = CONTENT.getStageWords(stage);
      const { marks } = CARD_DELIVERY.openCards(localStorage, location).snapshot();
      return CARD_COLLECTION.completeSets([{ id:stage.id, name:stage.name, words }], marks)[0];
    }
    const profile = createProfile({
      read: () => localStorage.getItem(key),
      write: value => localStorage.setItem(key, value),
      lock: action => navigator.locks.request(key, action),
      collection
    });
    const shop = doc.createElement('section');
    shop.id = 'dev-meta-shop';
    shop.className = 'dev-meta';
    shop.innerHTML = `
      <h2>秘傳奧義</h2>
      <p>DEV 金幣 <output id="dev-meta-coins"></output></p>
      <div class="meta-items">${Object.entries(catalog).map(([id, item]) => `
        <div><strong>${item.name}</strong><p>${item.description}</p>
        <button type="button" data-buy="${id}">購買 ${item.name} · ${item.price} 金幣</button></div>`).join('')}</div>
      <label for="dev-meta-equip">出戰奧義</label>
      <select id="dev-meta-equip"><option value="">不裝備</option></select>
      <button type="button" id="dev-meta-start">出戰</button>
      <details><summary>夜行町收藏獎勵</summary>
        <p id="dev-meta-collection"></p>
        <button type="button" id="dev-meta-claim">領取 ${collectionReward} 金幣與稱號</button>
        <button type="button" id="dev-meta-title" aria-pressed="false">佩戴 ${title}</button>
      </details>
      <p role="status"></p>
      <a href="?dev=1&stageLab=1&skillLab=expansion&review=balance">回技能驗收中心</a>`;
    const hud = doc.createElement('section');
    hud.id = 'dev-meta-hud';
    hud.className = 'dev-meta';
    hud.hidden = true;
    hud.innerHTML = '<label for="dev-meta-charge">奧義量表</label> <progress id="dev-meta-charge" max="100" value="0"></progress> <button type="button" disabled>施放奧義</button> <span>U／手把 Y</span><output class="meta-status" role="status"></output>';
    const titlePlate = doc.createElement('p');
    titlePlate.id = 'dev-meta-result-title';
    titlePlate.className = 'dev-meta';
    titlePlate.textContent = title;
    titlePlate.hidden = true;
    doc.body.append(shop, hud, titlePlate);
    const style = doc.createElement('link');
    style.rel = 'stylesheet';
    style.href = 'js/dev-meta.css';
    doc.head.append(style);
    const buttons = [...shop.querySelectorAll('[data-buy]')];
    const equip = shop.querySelector('select');
    const start = shop.querySelector('#dev-meta-start');
    const claim = shop.querySelector('#dev-meta-claim');
    const titleButton = shop.querySelector('#dev-meta-title');
    const notice = shop.querySelector('[role=status]');
    const meter = hud.querySelector('progress');
    const cast = hud.querySelector('button');
    const readyStatus = hud.querySelector('output');
    let pending = false, menuVisible;
    function refresh(message = '') {
      let data;
      let progress;
      try { data = profile.read(); }
      catch { message = 'DEV 存檔讀取失敗。'; }
      try { progress = collection(); } catch {}
      if (!navigator.locks) message = '此瀏覽器無法安全儲存商城交易。';
      shop.querySelector('output').textContent = data?.coins ?? '—';
      const writable = !!data && !!navigator.locks && !pending;
      for (const button of buttons) {
        const id = button.dataset.buy;
        const item = catalog[id];
        const owned = data?.owned.includes(id);
        button.disabled = !writable || owned || data.coins < item.price;
        button.textContent = owned ? `已擁有 ${item.name}` : `購買 ${item.name} · ${item.price} 金幣`;
      }
      for (const option of [...equip.options].slice(1)) option.remove();
      for (const id of data?.owned ?? []) {
        const option = doc.createElement('option');
        option.value = id;
        option.textContent = catalog[id].name;
        equip.append(option);
      }
      equip.value = data?.equipped ?? '';
      equip.disabled = !writable;
      start.disabled = pending || !data;
      shop.querySelector('#dev-meta-collection').textContent = progress
        ? `四印收藏 ${progress.full}／${progress.total}`
        : '無法讀取收藏進度';
      claim.disabled = !writable || data.collectionClaimed || !progress?.complete;
      claim.textContent = data?.collectionClaimed ? '已領取收藏獎勵' : `領取 ${collectionReward} 金幣與稱號`;
      titleButton.disabled = !writable || !data?.collectionClaimed;
      titleButton.setAttribute('aria-pressed', data?.titleEquipped ? 'true' : 'false');
      titlePlate.hidden = !data?.titleEquipped || !menuVisible;
      notice.textContent = message;
    }
    async function change(action, control) {
      if (pending) return;
      const hadFocus = doc.activeElement === control;
      pending = true;
      refresh();
      const ok = await action();
      pending = false;
      refresh(ok ? '' : '交易未完成，請核對餘額或存檔狀態。');
      if (hadFocus && (doc.activeElement === doc.body || doc.activeElement === control)) {
        (control.disabled ? equip : control).focus();
      }
    }
    for (const button of buttons) button.onclick = () => change(() => profile.buy(button.dataset.buy), button);
    equip.onchange = () => {
      const id = equip.value || null;
      return change(() => profile.equip(id), equip);
    };
    start.onclick = actions.start;
    claim.onclick = () => change(() => profile.claimCollection(), claim);
    titleButton.onclick = () => change(() => profile.chooseTitle(titleButton.getAttribute('aria-pressed') !== 'true'), titleButton);
    cast.onclick = () => {
      actions.cast();
      actions.focusGame();
    };
    shop.addEventListener('keydown', event => event.stopPropagation());
    window.addEventListener('storage', event => { if (event.key === key && menuVisible && !pending) refresh(); });
    return {
      profile,
      ownsCastControl: control => control === cast,
      pad(pressed) {
        const controls = [...shop.querySelectorAll('button:not(:disabled), select:not(:disabled), a, summary')]
          .filter(control => control.getClientRects().length);
        const current = controls.indexOf(doc.activeElement);
        if (pressed(12) || pressed(13)) {
          const next = current < 0 ? 0 : (current + (pressed(13) ? 1 : -1) + controls.length) % controls.length;
          controls[next]?.focus();
        } else if (doc.activeElement === equip && (pressed(14) || pressed(15))) {
          equip.selectedIndex = (equip.selectedIndex + (pressed(15) ? 1 : -1) + equip.length) % equip.length;
          equip.onchange();
        } else if (pressed(0) && doc.activeElement !== equip) controls[Math.max(0, current)]?.click();
      },
      sync(isMenu, inBattle, gauge, canCast, result) {
        if (menuVisible !== isMenu || titlePlate.dataset.result !== String(result)) {
          menuVisible = isMenu;
          titlePlate.dataset.result = String(result);
          shop.hidden = !isMenu;
          if (isMenu) refresh();
          else {
            titlePlate.hidden = true;
            try { if (result) titlePlate.hidden = !profile.read().titleEquipped; } catch {}
          }
        }
        const id = gauge.equipped;
        hud.hidden = !inBattle || !id;
        if (hud.hidden) return;
        const value = Math.floor(gauge.amount);
        if (meter.value !== value) meter.value = value;
        const title = `施放 ${catalog[id].name}`;
        if (cast.textContent !== title) cast.textContent = title;
        cast.disabled = !canCast || value !== 100;
        const status = cast.disabled ? '' : `${catalog[id].name}已可施放`;
        if (readyStatus.textContent !== status) readyStatus.textContent = status;
      }
    };
  }
  const api = { catalog, createProfile, createGauge, mount };
  if (typeof module !== 'undefined') module.exports = api;
  else window.DEV_META = api;
})();
