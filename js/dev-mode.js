"use strict";

// 本機 ?dev=1 選關。未接到 index.html / store.js / game.js 之前，頁面不會出現。
const OFFICIAL_KEY = "yokai-delivery-v1";
const DEV_KEY = "yokai-delivery-dev-v1";
const NOTE = "開發測試，不寫入正式進度";

function hostnameOf(loc) {
  return String(loc && loc.hostname || "").trim().toLowerCase().replace(/^\[|\]$/g, "");
}

function isLoopback(loc) {
  const host = hostnameOf(loc);
  return host === "localhost" || host === "127.0.0.1" || host === "::1";
}

function searchParams(loc) {
  const raw = String(loc && loc.search || "");
  return new URLSearchParams(raw.charAt(0) === "?" ? raw.slice(1) : raw);
}

function isDevMode(loc) {
  return (isLoopback(loc) || isSakuraPlaytest(loc)) && searchParams(loc).get("dev") === "1";
}

function isDeliveryTrial(loc) {
  return isDevMode(loc) && !isFusionLab(loc) && searchParams(loc).get("deliveryTrial") === "1";
}

function usesStandardRules(loc) {
  return !isDevMode(loc) || isDeliveryTrial(loc) || isMetaTrial(loc);
}

function isShikigamiTrial(loc) {
  if (!isLoopback(loc)) return false;
  const params = searchParams(loc);
  return params.get("dev") === "1" && params.get("fusionlab") !== "1" &&
    (params.get("shikigami") === "1" || params.get("stageLab") === "1");
}

function isStageLab(loc) {
  if (!isLoopback(loc) && !isSakuraPlaytest(loc)) return false;
  const params = searchParams(loc);
  return params.get("dev") === "1" && params.get("stageLab") === "1" && params.get("fusionlab") !== "1";
}

function isFusionLab(loc) {
  if (!isLoopback(loc)) return false;
  const params = searchParams(loc);
  return params.get("dev") === "1" && params.get("fusionlab") === "1" && params.get("nofusion") !== "1";
}

// Explicit Stage3 review on a home LAN also uses the isolated DEV save.
// Public hosts cannot enable the unfinished stage or its candidate media.
function isSakuraPlaytest(loc) {
  const host = hostnameOf(loc);
  const parts = host.split(".").map(Number);
  const ipv4 = /^\d+\.\d+\.\d+\.\d+$/.test(host) && parts.every(n => n >= 0 && n <= 255);
  const privateHost = ipv4 && (parts[0] === 10 ||
    (parts[0] === 192 && parts[1] === 168) ||
    (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31));
  return (isLoopback(loc) || privateHost) && searchParams(loc).get("s3play") === "1";
}

function isBambooEnabled(loc) {
  return globalThis.CONTENT?.getStage?.("bamboo-maze")?.mapReleased === true || isStageLab(loc);
}

function isShikigamiEnabled(loc) {
  return isShikigamiTrial(loc) || (!isFusionLab(loc) &&
    globalThis.CONTENT?.getStage?.("bamboo-maze")?.mapReleased === true);
}

function sessionKey(loc) {
  if (isMetaTrial(loc)) return "yokai-delivery-dev-meta-v1";
  return isDevMode(loc) ? DEV_KEY : OFFICIAL_KEY;
}

function isMetaTrial(loc) {
  const params = searchParams(loc);
  return isLoopback(loc) && isStageLab(loc) && !isDeliveryTrial(loc)
    && params.get("meta") === "1" && !params.has("skillLab");
}

function stageNodes(nodes) {
  return (nodes || []).filter(node => node && (node.stageId || node.type === "stage"));
}

function acceptStage(id, nodes, getStage) {
  if (typeof id !== "string" || !id) return null;
  const known = stageNodes(nodes).some(node => (node.stageId || node.id) === id);
  if (!known) return null;
  if (typeof getStage === "function") {
    const stage = getStage(id);
    if (!stage || stage.id !== id || stage.implemented === false) return null;
  }
  return id;
}

function requestedStage(loc, nodes, getStage) {
  if (!isDevMode(loc)) return null;
  const id = searchParams(loc).get("stage");
  if (!id) return null;
  return acceptStage(id, nodes, getStage);
}

function canStart(id, opts) {
  const o = opts || {};
  const accepted = acceptStage(id, o.nodes, o.getStage);
  if (!accepted) return false;
  if (o.dev) return true;
  return o.unlocked === true;
}

function freshProgress() {
  return {
    m: {},
    best: 0,
    bestDel: 0,
    progress: { unlocked: { "night-town": true }, completed: {}, stages: {} }
  };
}

function readProgress(storage, loc) {
  try {
    const raw = JSON.parse(storage.getItem(sessionKey(loc)) || "null");
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return freshProgress();
    return raw;
  } catch {
    return freshProgress();
  }
}

function writeProgress(storage, loc, data) {
  const key = sessionKey(loc);
  if (isDevMode(loc) && key === OFFICIAL_KEY) throw new Error("dev mode refused the official save");
  storage.setItem(key, JSON.stringify(data));
  return key;
}

function remember(storage, loc, jp) {
  const data = readProgress(storage, loc);
  data.m = data.m || {};
  const row = data.m[jp] && typeof data.m[jp] === "object" ? data.m[jp] : { ok: 0 };
  row.ok = (row.ok | 0) + 1;
  data.m[jp] = row;
  writeProgress(storage, loc, data);
  return data;
}

function finish(storage, loc, stageId) {
  const data = readProgress(storage, loc);
  const p = data.progress && typeof data.progress === "object" ? data.progress : {};
  for (const k of ["unlocked", "completed", "stages"]) if (!p[k] || typeof p[k] !== "object") p[k] = {};
  data.progress = p;
  data.progress.completed[stageId] = true;
  data.progress.unlocked[stageId] = true;
  writeProgress(storage, loc, data);
  return data;
}

function createDeliveryDiagnostics(doc) {
  const capacity = 64;
  const rows = new Array(capacity);
  let issued = 0;
  function snapshot() {
    const count = Math.min(issued, capacity);
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      dropped: issued - count,
      scripts: Array.from(doc.scripts || [], script => script.getAttribute("src") || "").filter(src =>
        /^js\/(?:game|dev-mode|card-collection|card-delivery-bridge|delivery-listening|delivery-lexicon|words|ui)\.js\b/.test(src)),
      serviceWorker: doc.defaultView?.navigator?.serviceWorker?.controller?.scriptURL || null,
      orders: Array.from({ length: count }, (_, i) => rows[(issued - count + i) % capacity])
    };
  }
  return {
    dispatch(stageId, word, order, source, namespace, standardRules) {
      const { id, jp, packId } = word;
      const marks = order.marksAtDispatch;
      const row = {
        issuedAt: new Date().toISOString(), stageId, orderId: order.cardEventId,
        wordId: id ?? null, jp, packId: packId ?? null,
        marksAtDispatch: marks, challengeMark: marks < 4 ? marks + 1 : null,
        mode: order.mode, source, namespace, standardRules,
        pickupMode: null, fallback: null, outcome: "issued", completion: null
      };
      rows[issued++ % capacity] = row;
      return row;
    },
    download() {
      const url = URL.createObjectURL(new Blob([JSON.stringify(snapshot(), null, 2)], { type: "application/json" }));
      const link = doc.createElement("a");
      link.href = url;
      link.download = "yokai-delivery-diagnostics.json";
      doc.body.appendChild(link);
      try { link.click(); }
      finally {
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30_000);
      }
    }
  };
}

function mountDevPanel(doc, opts) {
  const o = opts || {};
  if (!o.dev || !doc || typeof doc.createElement !== "function") return null;
  const nodes = stageNodes(o.nodes);
  const host = doc.createElement("div");
  host.id = "dev-stage-picker";
  host.setAttribute("data-dev-note", NOTE);
  if (host.style) host.style.cssText = "position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:20;max-width:240px;font:14px/1.3 sans-serif;color:#24180f;pointer-events:auto;";
  const toggle = doc.createElement("button");
  toggle.type = "button";
  toggle.textContent = "開發選關";
  const panel = doc.createElement("div");
  panel.hidden = true;
  const note = doc.createElement("p");
  note.textContent = NOTE;
  const select = doc.createElement("select");
  select.setAttribute("aria-label", "開發者選關");
  nodes.forEach((node, index) => {
    const id = node.stageId || node.id;
    const option = doc.createElement("option");
    option.value = id;
    option.textContent = `第${index + 1}關 ${node.label || id}`;
    if (id === o.preselect) option.selected = true;
    select.appendChild(option);
  });
  let urlRejected = !!(o.preselect && !acceptStage(o.preselect, nodes, o.getStage));
  if (urlRejected) {
    const warn = doc.createElement("p");
    warn.textContent = "這個關卡代號不能進";
    panel.appendChild(warn);
  } else if (acceptStage(o.preselect, nodes, o.getStage)) {
    select.value = o.preselect;
  }
  const go = doc.createElement("button");
  go.type = "button";
  go.textContent = "直接進關";
  select.addEventListener("change", () => { urlRejected = false; });
  go.addEventListener("click", () => {
    if (urlRejected) return;
    const id = acceptStage(select.value, nodes, o.getStage);
    if (id && typeof o.onEnter === "function") o.onEnter(id);
  });
  toggle.addEventListener("click", () => { panel.hidden = !panel.hidden; });
  panel.appendChild(note);
  panel.appendChild(select);
  const lab = o.listeningLab?.(panel, select);
  if (!lab) panel.appendChild(go);
  if (o.deliveryDiagnostics) {
    const download = doc.createElement("button");
    download.type = "button";
    download.textContent = "下載配送診斷 JSON";
    download.addEventListener("click", o.deliveryDiagnostics.download);
    panel.appendChild(download);
  }
  host.appendChild(toggle);
  host.appendChild(panel);
  if (lab) {
    host.dataset.listeningLab = "true";
    host.appendChild(lab);
  }
  const styleId = "dev-stage-picker-screen";
  if (typeof doc.getElementById !== "function" || !doc.getElementById(styleId)) {
    const style = doc.createElement("style");
    style.id = styleId;
    style.textContent = 'body[data-game-screen="other"] #dev-stage-picker{display:none}';
    const parent = doc.head || doc.body || doc.documentElement;
    if (parent && typeof parent.appendChild === "function") parent.appendChild(style);
  }
  (doc.body || doc.documentElement).appendChild(host);
  return host;
}

const api = {
  OFFICIAL_KEY,
  DEV_KEY,
  NOTE,
  isLoopback,
  isDevMode,
  isDeliveryTrial,
  usesStandardRules,
  isShikigamiTrial,
  isStageLab,
  isMetaTrial,
  isFusionLab,
  isSakuraPlaytest,
  isBambooEnabled,
  isShikigamiEnabled,
  sessionKey,
  acceptStage,
  requestedStage,
  canStart,
  freshProgress,
  readProgress,
  writeProgress,
  remember,
  finish,
  createDeliveryDiagnostics,
  mountDevPanel
};

if (typeof module === "object" && module.exports) module.exports = api;
if (typeof globalThis !== "undefined") globalThis.DEV_MODE = api;
