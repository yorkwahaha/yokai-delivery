"use strict";

// 本機 ?dev=1 選關。未接到 index.html / store.js / game.js 之前，頁面不會出現。
const OFFICIAL_KEY = "yokai-delivery-v1";
const DEV_KEY = "yokai-delivery-dev-v1";
const NOTE = "開發測試，不寫入正式進度";
const BUILD_ID = "20261211-v07-rain-port-tidefix";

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
  return (isLoopback(loc) || isHd2dLab(loc) || isSakuraPlaytest(loc) || isNightTownOniB4Lan(loc) || !!nightTownOniTest(loc)) &&
    searchParams(loc).get("dev") === "1";
}

// Public rendering preference only; never grants DEV permissions.
function isPublicHD2D(loc) {
  const p=searchParams(loc);
  // Tracking, cache-busting and ordinary share parameters cannot disable HD-2D.
  // Reject any DEV/lab request or ambiguous/unknown renderer override.
  const renderers=p.getAll('renderer');
  return !isDevMode(loc) && !p.has('dev') && !p.has('hd2d') &&
    (renderers.length===0 || (renderers.length===1 && renderers[0]==='hd2d'));
}

function isDeliveryTrial(loc) {
  return isDevMode(loc) && !isFusionLab(loc) && searchParams(loc).get("deliveryTrial") === "1";
}

function usesStandardRules(loc) {
  return !isDevMode(loc) || isDeliveryTrial(loc) || isMetaTrial(loc) || !!c3aFullRunVersion(loc) ||
    !!nightTownOniTest(loc) || isUniversalBossLab(loc) || isHd2dLab(loc);
}

function usesStandardSkillPool(loc) {
  if (usesStandardRules(loc)) return true;
  const p = searchParams(loc);
  return isLoopback(loc) && !["stageLab","bossLab","bambooBossLab","skillLab","fusionlab","s3play","shikigami"]
    .some(key => p.has(key));
}

function presentationParam(key) {
  return ["tilt","spacing","perf","diagnostics","draftAudit"].includes(key) || /^utm_[a-z_]+$/i.test(key);
}

function isUniversalBossLab(loc) {
  const p = searchParams(loc);
  const waveArt=p.getAll("harborWaveArt");
  const move=p.getAll("harborMove");
  return isLoopback(loc) && p.get("dev") === "1" && p.get("bossLab") === "configure" &&
    waveArt.length<=1 && (!waveArt.length || ["grok","agy"].includes(waveArt[0])) &&
    move.length<=1 && (!move.length || ["dive","pillars","chase","tsunami"].includes(move[0])) &&
    (!p.has("hd2d") || (p.getAll("hd2d").length===1 && p.get("hd2d")==="v07" && String(loc?.port)==="8857")) &&
    [...p.keys()].every(key => key === "dev" || key === "bossLab" || key === "harborWaveArt" || key === "harborMove" || key === "hd2d" || presentationParam(key));
}

function nightTownOniTest(loc) {
  if (!isLoopback(loc) && !isPrivateIPv4(loc)) return null;
  const p = searchParams(loc);
  if (p.get("dev") !== "1" || p.getAll("dev").length !== 1 || p.getAll("oniTest").length !== 1 ||
      [...p.keys()].some(key => !["dev","oniTest","oniArmor"].includes(key) && !(isLoopback(loc) && presentationParam(key)))) return null;
  const test = p.get("oniTest");
  if (p.has("oniArmor") && (!isLoopback(loc) || test !== "boss" ||
      p.getAll("oniArmor").length !== 1 || !["50","80","90"].includes(p.get("oniArmor")))) return null;
  return ["run","boss","chase","pillar"].includes(test) ? test : null;
}

function nightTownOniArmor(loc) {
  return nightTownOniTest(loc) === "boss" ? Number(searchParams(loc).get("oniArmor")) || null : null;
}

function c3aFullRunVersion(loc) {
  if (!isLoopback(loc) || !isStageLab(loc)) return null;
  const params = searchParams(loc);
  if (params.get("c3aRun") !== "1" ||
      ["bossLab", "bambooBossLab", "skillLab", "meta", "deliveryTrial", "bossStagger"].some(key => params.has(key))) return null;
  const version = params.get("c3a");
  return ["baseline", "1", "v2"].includes(version) ? version : null;
}

function nightTownBossMotion(loc) {
  if ((!isLoopback(loc) && !isNightTownOniB4Lan(loc)) || !isStageLab(loc)) return false;
  const p = searchParams(loc);
  if (p.get("bossMotion") !== "1" || p.get("c3a") !== "v2" || p.get("stage") !== "night-town") return false;
  return c3aFullRunVersion(loc) === "v2" || (p.get("bossLab") === "1" && p.get("bossWave") === "4" &&
    !["c3aRun","bambooBossLab","skillLab","meta","deliveryTrial","bossStagger"].some(key => p.has(key)));
}

function nightTownOniMoves(loc) {
  return nightTownBossMotion(loc) && searchParams(loc).get("oniMoves") === "1";
}

function nightTownOniCombat(loc) {
  if (!nightTownOniMoves(loc)) return null;
  const mode = searchParams(loc).get("c3b");
  return ["0", "1", "2"].includes(mode) ? mode : null;
}

function nightTownOniDuel(loc) {
  return nightTownOniCombat(loc) === "2" && searchParams(loc).get("oniDuel") === "1";
}

function nightTownOniFinale(loc) {
  return nightTownOniDuel(loc) && searchParams(loc).get("oniFinale") === "1";
}

function nightTownOniR2(loc) {
  if (!nightTownOniDuel(loc)) return null;
  const params = searchParams(loc);
  const density = params.get("oniRing");
  const ring = ["16","24","32"].includes(density) ? Number(density) : 0;
  const smash = params.get("oniSmash") === "1";
  const pick = params.get("oniPhase");
  const phase = smash && params.get("bossLab") === "1" && ["2","3"].includes(pick) ? Number(pick) : 0;
  return ring || smash ? {ring,smash,phase} : null;
}

function nightTownOniR3(loc) {
  if (!nightTownOniDuel(loc)) return null;
  const params = searchParams(loc);
  if (params.get("oniR3") !== "1") return null;
  const pick = params.get("oniPhase");
  return {phase:params.get("bossLab") === "1" && ["2","3"].includes(pick) ? Number(pick) : 0};
}

function nightTownOniR4(loc) {
  if (!nightTownOniDuel(loc)) return null;
  const params = searchParams(loc);
  if (params.get("oniR4") !== "1") return null;
  const direct = params.get("bossLab") === "1";
  const pick = params.get("oniPhase");
  return {phase:direct && ["2","3"].includes(pick) ? Number(pick) : 0,
    refill:params.get("oniRefill") === "2" ? 2 : 1,
    pillarQuick:direct && params.get("oniPillarQuick") === "1"};
}

function nightTownOniR41(loc) {
  if (!nightTownOniR4(loc)) return null;
  const params = searchParams(loc);
  if (params.get("oniR41") !== "1") return null;
  return {refill:params.get("oniRefill") === "3" ? 3 : 2,
    recoveryArt:params.get("oniRecoveryArt") === "1"};
}

function nightTownOniB3(loc) {
  if (!nightTownOniR41(loc)) return null;
  const params = searchParams(loc);
  const clip = params.get("oniB3");
  if (clip === "all") return clip;
  return params.get("bossLab") === "1" && ["exhaust","down","sweep","cleave"].includes(clip) ? clip : null;
}

function nightTownOniB4(loc) {
  if (nightTownOniB3(loc) !== "all" || nightTownOniR41(loc)?.refill !== 3) return null;
  const mode = searchParams(loc).get("oniB4");
  return ["all","chase","radar"].includes(mode) ? mode : null;
}

function isStageLab(loc) {
  if (!isLoopback(loc) && !isSakuraPlaytest(loc) && !isNightTownOniB4Lan(loc)) return false;
  const params = searchParams(loc);
  return params.get("dev") === "1" && params.get("stageLab") === "1" && params.get("fusionlab") !== "1";
}

function isFusionLab(loc) {
  if (!isLoopback(loc)) return false;
  const params = searchParams(loc);
  return params.get("dev") === "1" && params.get("fusionlab") === "1" && params.get("nofusion") !== "1";
}

function isPrivateIPv4(loc) {
  const host = hostnameOf(loc);
  const parts = host.split(".").map(Number);
  const ipv4 = /^\d+\.\d+\.\d+\.\d+$/.test(host) && parts.every(n => n >= 0 && n <= 255);
  return ipv4 && (parts[0] === 10 ||
    (parts[0] === 192 && parts[1] === 168) ||
    (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31));
}

function hd2dLabVersion(loc) {
  if (!isLoopback(loc) && !isPrivateIPv4(loc)) return null;
  const params = searchParams(loc);
  const mode = params.get('hd2d'), port = String(loc?.port);
  if (mode==='v07' && port==='8857' && params.getAll('dev').length===1 &&
      params.getAll('bossLab').length===1 && isUniversalBossLab(loc)) return mode;
  if (params.size !== 2 || params.get('dev') !== '1') return null;
  if (mode === 'a2' && port === '8854') return mode;
  if (mode === 'v04r' && port === '8855') return mode;
  if (mode === 'v07' && port === '8857') return mode;
  return null;
}
function isHd2dLab(loc) { return hd2dLabVersion(loc) !== null; }

// The preview server separately gates the assets used by this exact LAN review.
function isNightTownOniB4Lan(loc) {
  if (!isPrivateIPv4(loc)) return false;
  const params = searchParams(loc);
  const keys = ["dev","stageLab","stage","c3a","bossMotion","oniMoves","c3b","oniDuel","bossLab",
    "bossWave","bossHp","oniR4","oniR41","oniRefill","oniB3","oniB4","oniPhase","oniPillarQuick","diagnostics"];
  if (!params.has("oniB4") || [...params.keys()].some(key => !keys.includes(key))) return false;
  // Apply the same B4 rules as loopback, including the stage, wave and B3/D3 baseline.
  return nightTownOniB4({hostname:"127.0.0.1",search:loc.search}) !== null;
}

// Explicit Stage3 review on a home LAN also uses the isolated DEV save.
function isSakuraPlaytest(loc) {
  return (isLoopback(loc) || isPrivateIPv4(loc)) && searchParams(loc).get("s3play") === "1";
}

function isBambooEnabled(loc) {
  return globalThis.CONTENT?.getStage?.("bamboo-maze")?.mapReleased === true || isStageLab(loc);
}

// V3 player candidate animation: exact DEV opt-in (?dev=1&playerV3=1 on
// loopback). Visual selection only (js/player-v3-anim.js); grants no
// rules/save/balance change and uses its own isolated DEV save key below.
// Off everywhere else: zero candidate requests, current V2 path unchanged.
function playerV3Motion(loc) {
  if (!isLoopback(loc) || !isDevMode(loc)) return false;
  const p = searchParams(loc);
  return p.getAll("playerV3").length === 1 && p.get("playerV3") === "1";
}

// Student-trial formal boss motion: the public classroom entry (no DEV
// mode and no dev parameter at all) enables the nine trial-boss clips
// from formal assets/img/enemies paths. Every DEV/lab route keeps its
// existing exact gates, so DEV previews/A-B are unchanged and
// sessionKey/isDevMode save isolation is never affected by this flag.
function bossTrialFormalMotion(loc) {
  if (!loc || isDevMode(loc)) return false;
  return !searchParams(loc).has("dev");
}

function isShikigamiEnabled(loc) {
  return isStageLab(loc) || (!isFusionLab(loc) &&
    (usesStandardSkillPool(loc) || globalThis.CONTENT?.getStage?.("bamboo-maze")?.mapReleased === true));
}

function sessionKey(loc) {
  if (playerV3Motion(loc)) return 'yokai-delivery-dev-playerv3-v1';
  if (hd2dLabVersion(loc) === 'v04r') return loc.pathname==='/fixed-lab.html'?(/^#profile(?:\/|$)/.test(loc.hash)?'yokai-hd2d-profile-v1':/^#stress(?:\/[ABCD])?$/.test(loc.hash)?'yokai-hd2d-stress-v1':'yokai-hd2d-fixed-v1'):'yokai-hd2d-v04r-v1';
  if (hd2dLabVersion(loc) === 'v07') return 'yokai-hd2d-v07-rain-port-v1';
  if (isHd2dLab(loc)) return 'yokai-hd2d-a2-v1';
  if (c3aFullRunVersion(loc)) return "yokai-delivery-dev-c3a-full-v1";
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
  const id = hd2dLabVersion(loc) === "v07" ? "rain-port" : nightTownOniTest(loc) ? "night-town" : searchParams(loc).get("stage");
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
  BUILD_ID,
  isLoopback,
  isDevMode,
  isPublicHD2D,
  isHd2dLab,
  hd2dLabVersion,
  isDeliveryTrial,
  usesStandardRules,
  usesStandardSkillPool,
  isUniversalBossLab,
  c3aFullRunVersion,
  nightTownBossMotion,
  nightTownOniMoves,
  nightTownOniCombat,
  nightTownOniDuel,
  nightTownOniFinale,
  nightTownOniR2,
  nightTownOniR3,
  nightTownOniR4,
  nightTownOniR41,
  nightTownOniB3,
  nightTownOniB4,
  nightTownOniTest,
  nightTownOniArmor,
  isNightTownOniB4Lan,
  isStageLab,
  isMetaTrial,
  isFusionLab,
  isSakuraPlaytest,
  isBambooEnabled,
  playerV3Motion,
  bossTrialFormalMotion,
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
