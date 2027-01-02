"use strict";

// 本機 ?dev=1 選關。未接到 index.html / store.js / game.js 之前，頁面不會出現。
const OFFICIAL_KEY = "yokai-delivery-v1";
const DEV_KEY = "yokai-delivery-dev-v1";
const NOTE = "開發測試，不寫入正式進度";
const BUILD_ID = "20261211-v072";

function hostnameOf(loc) {
  return String(loc && loc.hostname || "").trim().toLowerCase().replace(/^\[|\]$/g, "");
}

function isLoopback(loc) {
  const host = hostnameOf(loc);
  return host === "localhost" || host === "127.0.0.1" || host === "::1";
}

function searchParams(loc) {
  const raw = String(loc && loc.search || "");
  const params = new URLSearchParams(raw.charAt(0) === "?" ? raw.slice(1) : raw);
  // Strip only standard attribution metadata on local/private review origins.
  // Route allowlists, duplicate gameplay parameters, ports and hosts remain strict.
  if (isLoopback(loc) || isPrivateIPv4(loc)) {
    for (const key of ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"]) params.delete(key);
  }
  return params;
}

function isDevMode(loc) {
  const p = searchParams(loc);
  return !p.has("v06Export") && p.get("dev") === "1" &&
    (isLoopback(loc) || isHd2dLab(loc) || isSakuraPlaytest(loc) || isNightTownOniB4Lan(loc) || !!nightTownOniTest(loc));
}

// Keep the original 8872 comparison links. Production uses the approved samples.
function spiritGemSfxTrial(loc) {
  if (!isLoopback(loc) || !isDevMode(loc)) return false;
  if (loc?.pathname && !["/", "/index.html"].includes(loc.pathname)) return false;
  const p = searchParams(loc);
  return p.getAll("gemSfx").length === 1 && p.get("gemSfx") === "trial";
}

// Describes the session only. URL parameters cannot select a scene backend.
function isPublicHD2D(loc) {
  return !isDevMode(loc);
}

function isDeliveryTrial(loc) {
  return isDevMode(loc) && !isFusionLab(loc) && searchParams(loc).get("deliveryTrial") === "1";
}

function usesStandardRules(loc) {
  return !isDevMode(loc) || isDeliveryTrial(loc) || isMetaTrial(loc) || !!c3aFullRunVersion(loc) ||
    !!nightTownOniTest(loc) || isUniversalBossLab(loc) || isHd2dLab(loc) || bambooABCandidate(loc) ||
    bambooBRCDECandidate(loc) || omamoriB12(loc) || bossMechanicsEnabled(loc);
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

const BATCH_B_STAGES = new Set(["night-town", "rain-port"]);
function batchParamAllowed(loc, p, key) {
  return isLoopback(loc) && p.getAll(key).length <= 1 && (!p.has(key) || ["0","1"].includes(p.get(key)));
}
function isStage12BatchCandidate(loc, stageId, key) {
  if (!isLoopback(loc) || !isDevMode(loc)) return false;
  if (sakuraBossTrial(loc) || hd2dLabVersion(loc) === "v08" || hd2dLabVersion(loc) === "v09" || hd2dLabVersion(loc) === "v10" || hd2dLabVersion(loc) === "v11" || hd2dLabVersion(loc) === "v12" || isSakuraPlaytest(loc)) return false;
  if (stageId != null && !BATCH_B_STAGES.has(stageId)) return false;
  const p = searchParams(loc);
  if (p.get("hd2d") === "v08" || p.get("hd2d") === "v09" || p.get("hd2d") === "v10" || p.get("hd2d") === "v11" || p.get("hd2d") === "v12" || p.get("stage") === "sakura-pass") return false;
  return p.getAll(key).length === 1 && p.get(key) === "1";
}
function isBatchBCandidate(loc, stageId = null) {
  return isStage12BatchCandidate(loc, stageId, "batchB");
}
function isBatchCCandidate(loc, stageId = null) {
  return isStage12BatchCandidate(loc, stageId, "batchC");
}
function isBatchECandidate(loc) {
  if (!isLoopback(loc) || !isDevMode(loc)) return false;
  if (sakuraBossTrial(loc) || hd2dLabVersion(loc) === "v08" || hd2dLabVersion(loc) === "v09" || hd2dLabVersion(loc) === "v10" || hd2dLabVersion(loc) === "v11" || hd2dLabVersion(loc) === "v12" || isSakuraPlaytest(loc)) return false;
  const p = searchParams(loc);
  if (p.get("hd2d") === "v08" || p.get("hd2d") === "v09" || p.get("hd2d") === "v10" || p.get("hd2d") === "v11" || p.get("hd2d") === "v12" || p.get("stage") === "sakura-pass") return false;
  return p.getAll("batchE").length === 1 && p.get("batchE") === "1";
}

// Dedicated eight-stage, single-opponent review: exact local route only.
function isMiniBossDuel(loc) {
  if (!isLoopback(loc) || (loc?.pathname && !["/","/index.html"].includes(loc.pathname))) return false;
  const p = searchParams(loc);
  const expected = {dev:"1",bossLab:"configure",bossMechanics:"1",bossDuel:"1",bossMini:"1"};
  return p.size === Object.keys(expected).length &&
    Object.entries(expected).every(([key,value]) => p.getAll(key).length === 1 && p.get(key) === value);
}
function isAllBossDuel(loc) {
  if (isMiniBossDuel(loc)) return true;
  if (!isLoopback(loc) || (loc?.pathname && !["/","/index.html"].includes(loc.pathname))) return false;
  const p = searchParams(loc);
  const expected = {dev:"1",bossLab:"configure",bossMechanics:"1",bossDuel:"1"};
  return p.size === Object.keys(expected).length &&
    Object.entries(expected).every(([key,value]) => p.getAll(key).length === 1 && p.get(key) === value);
}

function isUniversalBossLab(loc) {
  if (isAllBossDuel(loc)) return true;
  const p = searchParams(loc);
  if (isNightTownHdReview(loc) && p.get('bossLab') === 'configure') return true;
  if (isBambooBRBossLabHD2D(loc)) return true;
  if (p.get("hd2d") === "v08") return isLoopback(loc) && String(loc?.port) === "8858" &&
    ((p.size === 3 && p.get("dev") === "1" && p.get("bossLab") === "configure") ||
      (p.size === 4 && p.has("bossMechanics") && bossMechanicsParamOk(p) && p.get("dev") === "1" && p.get("bossLab") === "configure") ||
      (p.size === 4 && exactPerf(p) && p.get("dev") === "1" && p.get("bossLab") === "configure") ||
      (!!sakuraBossTrial(loc) && p.has("bossLab")));
  const waveArt=p.getAll("harborWaveArt");
  const move=p.getAll("harborMove");
  return isLoopback(loc) && p.get("dev") === "1" && p.get("bossLab") === "configure" &&
    waveArt.length<=1 && (!waveArt.length || ["grok","agy"].includes(waveArt[0])) &&
    move.length<=1 && (!move.length || ["dive","pillars","chase","tsunami"].includes(move[0])) &&
    (!p.has("hd2d") || (p.getAll("hd2d").length===1 && p.get("hd2d")==="v07" && String(loc?.port)==="8857") ||
      (p.getAll("hd2d").length===1 && ["v09","v10","v11","v12"].includes(p.get("hd2d")) &&
        ((p.get("bossMechanics")==="1" && p.getAll("bossMechanics").length===1) || !!lateStageShippedReview(loc)))) &&
    (!p.has("batchB") || batchParamAllowed(loc, p, "batchB")) &&
    (!p.has("batchC") || batchParamAllowed(loc, p, "batchC")) &&
    (!p.has("batchE") || batchParamAllowed(loc, p, "batchE")) &&
    (!p.has("rainCrop") || batchParamAllowed(loc, p, "rainCrop")) &&
    (!p.has("tideCrab") || batchParamAllowed(loc, p, "tideCrab")) &&
    (!p.has("shipwreckPrincess") || batchParamAllowed(loc, p, "shipwreckPrincess")) &&
    (!p.has("bambooBoar") || batchParamAllowed(loc, p, "bambooBoar")) &&
    (!p.has("inkBambooWitch") || batchParamAllowed(loc, p, "inkBambooWitch")) &&
    (!p.has("kyotoCrossroads") || batchParamAllowed(loc, p, "kyotoCrossroads")) &&
    (!p.has("snowBear") || batchParamAllowed(loc, p, "snowBear")) &&
    (!p.has("ferryLion") || batchParamAllowed(loc, p, "ferryLion")) &&
    (!p.has("yomiLantern") || batchParamAllowed(loc, p, "yomiLantern")) &&
    (!p.has("yomiFinalLord") || batchParamAllowed(loc, p, "yomiFinalLord")) &&
    (!p.has("genericBasic") || batchParamAllowed(loc, p, "genericBasic")) &&
    (!p.has("hdShippedReview") || !!lateStageShippedReview(loc)) &&
    bossMechanicsParamOk(p) &&
    [...p.keys()].every(key => key === "dev" || key === "bossLab" || key === "bossMechanics" || key === "harborWaveArt" || key === "harborMove" || key === "hd2d" || key === "hdShippedReview" || key === "batchB" || key === "batchC" || key === "batchE" || key === "rainCrop" || key === "tideCrab" || key === "shipwreckPrincess" || key === "bambooBoar" || key === "inkBambooWitch" || key === "kyotoCrossroads" || key === "snowBear" || key === "ferryLion" || key === "yomiLantern" || key === "yomiFinalLord" || key === "genericBasic" || presentationParam(key));
}

// M1: exact loopback-only S1 boss review using the shipped HD pipeline.
function isNightTownHdReview(loc) {
  if (!isLoopback(loc) || (loc?.pathname && !["/","/index.html"].includes(loc.pathname))) return false;
  const p = searchParams(loc);
  return p.size === 3 && p.getAll("dev").length === 1 && p.get("dev") === "1" &&
    ((p.getAll("oniTest").length === 1 && p.get("oniTest") === "boss") ||
      (p.getAll("bossLab").length === 1 && p.get("bossLab") === "configure")) &&
    p.getAll("hd2d").length === 1 && p.get("hd2d") === "v06";
}

function nightTownOniTest(loc) {
  if (isNightTownHdReview(loc) && searchParams(loc).get("oniTest") === "boss") return "boss";
  if (!isLoopback(loc) && !isPrivateIPv4(loc)) return null;
  const p = searchParams(loc);
  if (p.get("dev") !== "1" || p.getAll("dev").length !== 1 || p.getAll("oniTest").length !== 1 ||
      (p.has("batchB") && !batchParamAllowed(loc, p, "batchB")) ||
      (p.has("batchC") && !batchParamAllowed(loc, p, "batchC")) ||
      (p.has("batchE") && !batchParamAllowed(loc, p, "batchE")) ||
      [...p.keys()].some(key => !["dev","oniTest","oniArmor"].includes(key) && !(isLoopback(loc) && (key === "batchB" || key === "batchC" || key === "batchE" || presentationParam(key))))) return null;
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
  return !params.has("v06Export") && params.get("dev") === "1" && params.get("stageLab") === "1" && params.get("fusionlab") !== "1";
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

// LAN diagnostics have their own storage and UI. They never grant DEV mode.
// M5-37-R1: the single iPad test entrance adds perf=1 to the same exact
// v06Export route, so natural play, the v06 export button and the
// Performance Lab A/B/A all live on one URL.
// M5-62/M5-63/M5-64/M5-66/M5-69F: when perf=1 is present on the LAN test route, also
// admit the exact diagnostic flags msaa=0|1, autorun=m562|m563|m566|m567|m568|m569f,
// compare=msaa, and misttex=0 (never granting DEV mode).
function isV06LanExport(loc) {
  const p = searchParams(loc);
  const v06Ok = p.getAll("v06Export").length === 1 && p.get("v06Export") === "1";
  const hasPerf = p.has("perf");
  const perfOk = hasPerf && p.getAll("perf").length === 1 && p.get("perf") === "1";
  let expected = 1;
  if (perfOk) {
    expected++;
    if (p.has("msaa")) {
      const mv = p.get("msaa");
      if (p.getAll("msaa").length !== 1 || (mv !== "0" && mv !== "1")) return false;
      expected++;
    }
    if (p.has("autorun")) {
      const ar = p.get("autorun");
      if (p.getAll("autorun").length !== 1 || !["m562","m563","m566","m567","m568","m569f"].includes(ar)) return false;
      expected++;
    }
    if (p.has("compare")) {
      if (p.getAll("compare").length !== 1 || p.get("compare") !== "msaa") return false;
      expected++;
    }
    if (p.has("misttex")) {
      if (p.getAll("misttex").length !== 1 || p.get("misttex") !== "0") return false;
      expected++;
    }
    // M6-S2-DIRECT-LAN-FIX: exact direct-to-S2 selection is admitted only
    // alongside perf=1 on this same LAN test route. It never grants DEV
    // mode, never touches the official save, and selects no other stage.
    if (p.has("stage")) {
      if (p.getAll("stage").length !== 1 || p.get("stage") !== "rain-port") return false;
      expected++;
    }
  }
  const combo = v06Ok && (!hasPerf || perfOk) && p.size === expected;
  return isPrivateIPv4(loc) && loc.protocol === "http:" && String(loc.port) === "8857" &&
    (loc.pathname === "/" || loc.pathname === "/index.html") && combo && !loc.hash;
}

// M6-S2-DIRECT-LAN-FIX: the one exact stage this LAN test route may select
// directly. Null on every other route (including the unchanged S1 entry).
function v06LanDirectStage(loc) {
  if (!isV06LanExport(loc)) return null;
  const p = searchParams(loc);
  return p.getAll("stage").length === 1 && p.get("stage") === "rain-port" ? "rain-port" : null;
}

function sakuraBossTrial(loc) {
  if (!isLoopback(loc) || String(loc?.port) !== "8858") return null;
  const p = searchParams(loc);
  const candidate = p.get("sakuraBoss");
  if (p.has("sakuraMotion")) {
    const expected = {dev:"1",hd2d:"v08",sakuraBoss:candidate,sakuraMotion:"1"};
    if (p.has("bossLab")) expected.bossLab = "configure";
    if (p.has("bossMechanics")) expected.bossMechanics = "1";
    if (p.has("perf")) expected.perf = "1"; // M6-08B diagnostic-only opt-in
    if (p.has("sakuraPersonal")) expected.sakuraPersonal = "1"; // M6-10B DEV personalization candidate
    if ((loc.pathname && !["/","/index.html"].includes(loc.pathname)) ||
        !["c1","c2","c3a"].includes(candidate) || p.size !== Object.keys(expected).length ||
        Object.entries(expected).some(([key,value]) => p.getAll(key).length !== 1 || p.get(key) !== value)) return null;
    return candidate;
  }
  if ((candidate === "c2" || candidate === "c3a") && loc.pathname && !["/","/index.html"].includes(loc.pathname)) return null;
  const bmExtra = p.has("bossMechanics") ? 1 : 0;
  const perfN = p.has("perf") ? (exactPerf(p) ? 1 : -1) : 0; // M6-08B
  const personalN = p.has("sakuraPersonal") ? (p.get("sakuraPersonal") === "1" && p.getAll("sakuraPersonal").length === 1 ? 1 : -1) : 0; // M6-10B
  return bossMechanicsParamOk(p) && perfN >= 0 && personalN >= 0 && p.get("dev") === "1" && p.get("hd2d") === "v08" && ["c1","c2","c3a"].includes(candidate) &&
    (p.size === 3 + bmExtra + perfN + personalN || (p.size === 4 + bmExtra + perfN + personalN && p.get("bossLab") === "configure")) ? candidate : null;
}

function sakuraGuardianTrial(loc) { return sakuraBossTrial(loc) === "c1"; }

// M6-10B: DEV-only per-Boss personalization candidate. Requires a valid
// sakuraBossTrial entry plus sakuraPersonal=1; never true on formal routes.
function sakuraPersonal(loc) {
  return searchParams(loc).get("sakuraPersonal") === "1" && !!sakuraBossTrial(loc);
}

// M6-16: iPad stage-3 HD-2D acceptance entry. Private LAN (or loopback) with
// an exact parameter set only; natural run plus the perf panel, never
// personalization or boss lab. Own isolated save key; never official/dev.
function isSakuraLanHd(loc) {
  if (!loc || loc.protocol !== "http:" || loc.hash) return false;
  if (String(loc?.port) !== "8858") return false;
  if (loc.pathname && !["/", "/index.html"].includes(loc.pathname)) return false;
  if (!isLoopback(loc) && !isPrivateIPv4(loc)) return false;
  const p = searchParams(loc);
  const expected = { dev: "1", hd2d: "v08", sakuraLan: "1" };
  if (p.has("perf")) {
    if (!exactPerf(p)) return false;
    expected.perf = "1";
  }
  if (p.size !== Object.keys(expected).length ||
      Object.entries(expected).some(([key, value]) => p.getAll(key).length !== 1 || p.get(key) !== value)) return false;
  return true;
}

function sakuraGuardianMotion(loc) {
  return isAllBossDuel(loc) || isSakuraLanHd(loc) || isHd2dLanDev(loc) ||
    searchParams(loc).has("sakuraMotion") && !!sakuraBossTrial(loc);
}

function sakuraPrincessMotion(loc) {
  if (isAllBossDuel(loc) || isSakuraLanHd(loc) || isHd2dLanDev(loc)) return true;
  if (!searchParams(loc).has("sakuraMotion")) return false;
  const trial = sakuraBossTrial(loc);
  return trial === "c2" || trial === "c3a";
}

function sakuraTenguMotion(loc) {
  return isAllBossDuel(loc) || isSakuraLanHd(loc) || isHd2dLanDev(loc) ||
    searchParams(loc).has("sakuraMotion") && sakuraBossTrial(loc) === "c3a";
}

// S5-S8 late-stage HD-2D adapters: one exact DEV entry (version+port+own
// storage) per stage. Only an explicitly enabled adapter may resolve; the
// others stay frozen descriptors so a later slice cannot widen this gate by
// accident. Public HD-2D (stages 1–4) and the v07/v08 labs are unaffected.
const HD2D_LATE_STAGE_ADAPTERS = Object.freeze({
  "hyakki-kyoto": Object.freeze({stage:"hyakki-kyoto",version:"v09",port:"8861",
    storageKey:"yokai-hd2d-v09-hyakki-kyoto-v1",enabled:true}),
  "snow-temple": Object.freeze({stage:"snow-temple",version:"v10",port:"8862",
    storageKey:"yokai-hd2d-v10-snow-temple-v1",enabled:true}),
  "spirit-ferry": Object.freeze({stage:"spirit-ferry",version:"v11",port:"8863",
    storageKey:"yokai-hd2d-v11-spirit-ferry-v1",enabled:true}),
  yomi: Object.freeze({stage:"yomi",version:"v12",port:"8864",
    storageKey:"yokai-hd2d-v12-yomi-v1",enabled:true})
});
function hd2dLateStage(loc) {
  if (!isLoopback(loc)) return null;
  const params = searchParams(loc);
  // M6-NIGHT-DEVICE P1: exact perf=1 (3-param dev+hd2d+perf) is tolerated
  // like the v08 lane, so the shared stress panel can run on the exact
  // loopback DEV entry. Session key still comes from the adapter below.
  if ((params.size !== 2 && !(params.size === 3 && ((params.has("bossMechanics") && bossMechanicsParamOk(params)) || exactPerf(params)))) ||
      params.get('dev') !== '1' || params.getAll('dev').length !== 1 ||
      params.getAll('hd2d').length !== 1) return null;
  const mode = params.get('hd2d'), port = String(loc?.port);
  for (const adapter of Object.values(HD2D_LATE_STAGE_ADAPTERS))
    if (adapter.enabled && adapter.version === mode && adapter.port === port) return adapter;
  return null;
}
// M7-HD58 isolated S5-S8 review entry on loopback 8873: exact
// {dev:1, hd2d:v09..v12, review:A|B} plus optional exact perf=1, reusing
// the adapters above with its own per-review storage key. The old
// 8861-8864 gates are unchanged. A = original HD appearance, B = the
// existing R2 candidate (the panel select still defaults from the URL
// and may toggle in-page). The per-boss motion gates below admit this
// entry exactly like the plain lab entries, so boss motion loads.
function isLateReviewRequest(loc) {
  if (String(loc?.port) !== '8873') return false;
  const p = searchParams(loc);
  return p.has('hd2d') && p.has('review');
}
function lateStageReview(loc) {
  if (!isLoopback(loc) || String(loc?.port) !== '8873' || loc?.hash ||
      (loc?.protocol && loc.protocol !== 'http:') ||
      (loc?.pathname && !['/', '/index.html'].includes(loc.pathname))) return null;
  const params = searchParams(loc);
  if (params.getAll('dev').length !== 1 || params.get('dev') !== '1' ||
      params.getAll('hd2d').length !== 1 ||
      params.getAll('review').length !== 1) return null;
  const review = params.get('review');
  if (review !== 'A' && review !== 'B') return null;
  if (params.size !== 3 && !(params.size === 4 && exactPerf(params))) return null;
  const adapter = Object.values(HD2D_LATE_STAGE_ADAPTERS)
    .find(a => a.enabled && a.version === params.get('hd2d'));
  if (!adapter) return null;
  return Object.freeze({ stage: adapter.stage, version: adapter.version, port: '8873', review,
    storageKey: `yokai-hd2d-${adapter.version}-${adapter.stage}-review-${review.toLowerCase()}-v1` });
}
// Slice17 shipped-review route (snowBear / yomiFinalLord only): those two
// are stage finals, so under bossMechanics=1 their HD Boss Lab attacks are
// candidate-mechanics hazards (moveId) and the shipped attack frames fail
// closed by design. This exact loopback combo (no bossMechanics) runs the
// shipped mechanics in the HD Boss Lab so shipped attacks can be drawn and
// reviewed. Ferry-lion / yomi-lantern (non-finals) already draw shipped
// attacks under the bossMechanics entry and get no review route here.
// Mechanics, timings and default/production routes are unchanged; the
// route resolves only as the exact 5-param combo below and uses its own
// isolated DEV save key (see sessionKey).
function lateStageShippedReview(loc) {
  if (!isLoopback(loc)) return null;
  if (loc?.pathname && !["/", "/index.html"].includes(loc.pathname)) return null;
  const p = searchParams(loc);
  if (p.size !== 5 || p.has("bossMechanics")) return null;
  if (p.getAll("dev").length !== 1 || p.get("dev") !== "1" ||
      p.getAll("bossLab").length !== 1 || p.get("bossLab") !== "configure" ||
      p.getAll("hd2d").length !== 1 ||
      p.getAll("hdShippedReview").length !== 1 || p.get("hdShippedReview") !== "1") return null;
  const motionByVersion = { v10: "snowBear", v12: "yomiFinalLord" };
  const motion = motionByVersion[p.get("hd2d")];
  if (!motion || p.getAll(motion).length !== 1 || p.get(motion) !== "1") return null;
  return Object.values(HD2D_LATE_STAGE_ADAPTERS)
    .find(a => a.enabled && a.version === p.get("hd2d") && a.port === String(loc?.port)) || null;
}
// Isolated normal S1 gameplay for the approved player animation review.
function isPlayerV3HdReview(loc) {
  if (!isLoopback(loc) || (loc?.pathname && !['/','/index.html'].includes(loc.pathname))) return false;
  const p = searchParams(loc);
  return p.size === 3 && p.getAll('dev').length === 1 && p.get('dev') === '1' &&
    p.getAll('playerV3').length === 1 && p.get('playerV3') === '1' &&
    p.getAll('hd2d').length === 1 && p.get('hd2d') === 'v06';
}
// M6-AWAY-3H A2/A2R: exact HTTP loopback:8892-only S1/S2 HD AutoPlay lane
// (no LAN, no https, no wrong port, no bossLab). Five params exactly;
// stage/hd2d pairing is pinned (S1=v06, S2=v07) so a mismatched or fuzzy
// route resolves to no HD lane.
function isHdAutoplay(loc) {
  if (!isLoopback(loc) || loc?.protocol !== "http:" || String(loc?.port) !== "8892" || loc?.hash) return null;
  if (loc?.pathname && !["/", "/index.html"].includes(loc.pathname)) return null;
  const p = searchParams(loc);
  if (p.size !== 5) return null;
  const fixed = { dev: "1", deliveryTrial: "1", autoplay: "1" };
  if (Object.entries(fixed).some(([key, value]) => p.getAll(key).length !== 1 || p.get(key) !== value)) return null;
  if (p.getAll("hd2d").length !== 1 || p.getAll("stage").length !== 1) return null;
  if (p.get("stage") === "night-town" && p.get("hd2d") === "v06") return "night-town";
  if (p.get("stage") === "rain-port" && p.get("hd2d") === "v07") return "rain-port";
  return null;
}
function hd2dLabVersion(loc) {
  const hdAutoplayStage = isHdAutoplay(loc);
  if (hdAutoplayStage) return hdAutoplayStage === "night-town" ? 'v06' : 'v07';
  if (isNightTownHdReview(loc) || isPlayerV3HdReview(loc)) return 'v06';
  if (!isLoopback(loc) && !isPrivateIPv4(loc)) return null;
  if (sakuraBossTrial(loc)) return "v08";
  if (isSakuraLanHd(loc)) return "v08"; // M6-16: iPad stage-3 HD acceptance entry
  if (isBambooLanHd(loc)) return "s4br"; // S4 formal-HD acceptance entry (8857)
  if (isHd2dLanDev(loc)) return "lan"; // Unified multi-stage HD-2D LAN DEV entry (8857)
  const lateReview = lateStageReview(loc);
  if (lateReview) return lateReview.version; // M7-HD58 isolated 8873 review entry
  const params = searchParams(loc);
  const mode = params.get('hd2d'), port = String(loc?.port);
  if ((mode==='v07' && port==='8857' || mode==='v08' && port==='8858') && params.getAll('dev').length===1 &&
      params.getAll('bossLab').length===1 && isUniversalBossLab(loc)) return mode;
  if ((mode==='v09' && port==='8861' || mode==='v10' && port==='8862' ||
       mode==='v11' && port==='8863' || mode==='v12' && port==='8864') &&
      params.getAll('dev').length===1 && params.getAll('bossLab').length===1 &&
      (params.get('bossMechanics')==='1' || !!lateStageShippedReview(loc)) && isUniversalBossLab(loc)) return mode;
  if (mode === 's4br' && isBambooBRBossLabHD2D(loc)) return mode;
  if ((params.size !== 2 && !(params.size === 3 && ((params.has("bossMechanics") && bossMechanicsParamOk(params)) ||
      (exactPerf(params) && ["v08","v09","v10","v11","v12"].includes(mode))))) ||
      params.get('dev') !== '1') return null;
  // Keep legacy local URLs on their isolated saves. Both use the shared scene.
  if (mode === 'a2' && port === '8854') return mode;
  if (mode === 'v04r' && port === '8855') return mode;
  if (mode === 'v07' && port === '8857') return mode;
  // M6-AWAY-PERF-PREP B3: plain v08 is loopback-only. Private-LAN S3 HD must
  // go through the exact isSakuraLanHd entry above (sakuraLan=1, isolated
  // key); without it the lane fails closed instead of silently loading HD
  // with the loopback session key.
  if (mode === 'v08' && port === '8858' && isLoopback(loc)) return mode;
  if (mode === 's4ab' && port === '8860' && isLoopback(loc)) return mode;
  if (mode === 's4br' && port === '8860' && isLoopback(loc)) return mode;
  const late = hd2dLateStage(loc);
  if (late) return late.version;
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
  const p = searchParams(loc);
  return (isLoopback(loc) || isPrivateIPv4(loc)) && !p.has("v06Export") && p.get("s3play") === "1";
}

function isBambooEnabled(loc) {
  return globalThis.CONTENT?.getStage?.("bamboo-maze")?.mapReleased === true || isStageLab(loc);
}

// Unified HD-2D LAN DEV acceptance entry: single 8857 preview server,
// private LAN or loopback, exact {dev:1, hd2d:lan} plus optional perf=1.
// Renders the standard home screen + #dev-stage-picker (direct access to any
// stage without sequential unlocks), isolated save key, naturally extensible
// across S1-S8 without parallel home screens or per-stage ports.
// Local audio A/B uses the same eight-stage renderer as LAN acceptance,
// not its LAN host permissions or its save key.
function isGemAudioHDReview(loc) {
  if (!loc || !isLoopback(loc) || loc.protocol !== "http:" || loc.hash ||
      String(loc.port) !== "8872" || (loc.pathname && !["/", "/index.html"].includes(loc.pathname))) return false;
  const p = searchParams(loc);
  if (p.getAll("dev").length !== 1 || p.get("dev") !== "1") return false;
  return p.size === 1 || (p.size === 2 && p.getAll("gemSfx").length === 1 &&
    ["trial", "synth"].includes(p.get("gemSfx")));
}
function isHd2dLanDev(loc) {
  if (isGemAudioHDReview(loc)) return true;
  if (!loc || loc.protocol !== "http:" || loc.hash) return false;
  if (String(loc?.port) !== "8857") return false;
  if (loc.pathname && !["/", "/index.html"].includes(loc.pathname)) return false;
  if (!isLoopback(loc) && !isPrivateIPv4(loc)) return false;
  const p = searchParams(loc);
  const expected = { dev: "1", hd2d: "lan" };
  if (p.has("perf")) {
    if (!exactPerf(p)) return false;
    expected.perf = "1";
  }
  if (p.size !== Object.keys(expected).length ||
      Object.entries(expected).some(([key, value]) => p.getAll(key).length !== 1 || p.get(key) !== value)) return false;
  return true;
}

// iPad acceptance entry for formal S4 HD-2D: private LAN (or loopback) on
// 8857, exact {dev:1, hd2d:s4br} plus optional exact perf=1 / bossMechanics=1.
// It renders through the same formal-HD path (formal assets, six buildings,
// full features) but with its own isolated save key; never official/dev.
// No bossLab and no other parameters: the 8860/8960 DEV Boss Lab gates stay
// loopback-only and untouched.
function isBambooLanHd(loc) {
  if (!loc || loc.protocol !== "http:" || loc.hash) return false;
  if (String(loc?.port) !== "8857") return false;
  if (loc.pathname && !["/", "/index.html"].includes(loc.pathname)) return false;
  if (!isLoopback(loc) && !isPrivateIPv4(loc)) return false;
  const p = searchParams(loc);
  const expected = { dev: "1", hd2d: "s4br" };
  if (p.has("perf")) {
    if (!exactPerf(p)) return false;
    expected.perf = "1";
  }
  if (p.has("bossMechanics")) {
    if (!bossMechanicsParamOk(p)) return false;
    expected.bossMechanics = "1";
  }
  if (p.size !== Object.keys(expected).length ||
      Object.entries(expected).some(([key, value]) => p.getAll(key).length !== 1 || p.get(key) !== value)) return false;
  return true;
}

// S4 V0.9-AB art candidate (A 幽靜墨竹): DEV-only visual gate. Short entry is
// ?dev=1&stage=bamboo-maze&s4ab=1; the HD-2D entry is the exact
// ?dev=1&hd2d=s4ab on port 8860 with its own isolated save. Neither gate
// grants public access, unlocks formal progress, or changes delivery/balance.
function bambooABCandidate(loc) {
  if (!isLoopback(loc) || !isDevMode(loc)) return false;
  const p = searchParams(loc);
  return p.getAll("s4ab").length === 1 && p.get("s4ab") === "1";
}
function isBambooABHD2D(loc) {
  if (!isLoopback(loc)) return false;
  const p = searchParams(loc);
  return (p.size === 2 || (p.size === 3 && p.has("bossMechanics") && bossMechanicsParamOk(p))) &&
    p.getAll("dev").length === 1 && p.get("dev") === "1" &&
    p.getAll("hd2d").length === 1 && p.get("hd2d") === "s4ab" && String(loc?.port) === "8860";
}
function isBambooAB(loc) {
  return bambooABCandidate(loc) || isBambooABHD2D(loc) || isBambooBRCDE(loc);
}

// S4 V0.9-BR/C/D/E merged candidate: same isolated DEV family on port 8860,
// new revision so the player-tested s4ab AB entry above stays one-key
// comparable. ?dev=1&stage=bamboo-maze&s4br=1 (never combined with
// s4ab), HD-2D the exact ?dev=1&hd2d=s4br. Modes ab/br/brc/full are chosen
// in bamboo-art.js (HD panel overrides without reload); default is full.
function bambooBRCDECandidate(loc) {
  if (!isLoopback(loc) || !isDevMode(loc)) return false;
  const p = searchParams(loc);
  return p.getAll("s4br").length === 1 && p.get("s4br") === "1" && !p.has("s4ab");
}
// Exact S4 HD-2D Boss Lab test entry: the s4br HD entry plus the DEV boss
// mechanics gate and Boss Lab configure, on the existing 8860 preview or on
// the dedicated loopback test port 8960 (independent preview process). No
// other port or parameter combination widens the s4br gate, and the plain
// s4br entries above stay exactly as they were.
function isBambooBRBossLabHD2D(loc) {
  if (!isLoopback(loc)) return false;
  const p = searchParams(loc);
  // Slice14 gap-check: tolerate exactly one DEV motion opt-in
  // (bambooBoar=1 xor inkBambooWitch=1), mirroring the motion-param
  // toleration the v07/v09-v12 Boss Lab entries already had. Without
  // this the S4 HD spatial pose branches were unreachable: any motion
  // param made the exact size-4 combo (and HD mount) fail closed.
  const motionKeys = ["bambooBoar", "inkBambooWitch"].filter(k => p.has(k));
  const motionOk = motionKeys.length === 0 ||
    (motionKeys.length === 1 && p.getAll(motionKeys[0]).length === 1 && p.get(motionKeys[0]) === "1");
  return ["8860", "8960"].includes(String(loc?.port)) && (p.size === 4 || (p.size === 5 && motionOk)) &&
    p.getAll("dev").length === 1 && p.get("dev") === "1" &&
    p.getAll("hd2d").length === 1 && p.get("hd2d") === "s4br" &&
    p.getAll("bossLab").length === 1 && p.get("bossLab") === "configure" &&
    p.getAll("bossMechanics").length === 1 && p.get("bossMechanics") === "1" &&
    motionOk &&
    [...p.keys()].every(k => ["dev", "hd2d", "bossLab", "bossMechanics", "bambooBoar", "inkBambooWitch"].includes(k));
}
function isBambooBRHD2D(loc) {
  if (isBambooBRBossLabHD2D(loc)) return true;
  if (!isLoopback(loc)) return false;
  const p = searchParams(loc);
  return (p.size === 2 || (p.size === 3 && p.has("bossMechanics") && bossMechanicsParamOk(p))) &&
    p.getAll("dev").length === 1 && p.get("dev") === "1" &&
    p.getAll("hd2d").length === 1 && p.get("hd2d") === "s4br" && String(loc?.port) === "8860";
}
function isBambooBRCDE(loc) {
  return bambooBRCDECandidate(loc) || isBambooBRHD2D(loc);
}
function bambooRevision(loc) {
  if (isBambooBRCDE(loc)) return "brcde";
  if (isBambooAB(loc)) return "ab";
  return null;
}

// R4 B12 omamori candidate: DEV-only visual gate (?dev=1&omamori=b12 on
// loopback) swapping the six charm cards to pending-review B12 art under
// art/dev-runtime. It grants no public access and changes no rules; the
// formal B11 art stays default everywhere the gate is off. The preview
// server separately gates those files on this exact referer.
function omamoriB12(loc) {
  if (!isLoopback(loc) || !isDevMode(loc)) return false;
  const p = searchParams(loc);
  return p.getAll("omamori").length === 1 && p.get("omamori") === "b12";
}

// Tide-crab candidate motion: DEV-only visual gate (?dev=1&tideCrab=1 on
// loopback). No rules/save/balance change; formal approved idle stays the
// default everywhere the gate is off. The preview server separately gates
// the candidate files under art/dev-runtime on this exact referer.
function tideCrabMotion(loc) {
  if (isHd2dLanDev(loc)) return true;
  if (!isLoopback(loc) || !isDevMode(loc)) return false;
  const p = searchParams(loc);
  return p.getAll("tideCrab").length === 1 && p.get("tideCrab") === "1";
}

// Shipwreck-princess candidate motion: same DEV-only pattern
// (?dev=1&shipwreckPrincess=1 on loopback); formal approved idle stays
// the default everywhere the gate is off.
function shipwreckPrincessMotion(loc) {
  if (isHd2dLanDev(loc)) return true;
  if (!isLoopback(loc) || !isDevMode(loc)) return false;
  const p = searchParams(loc);
  return p.getAll("shipwreckPrincess").length === 1 && p.get("shipwreckPrincess") === "1";
}

// A15 rain-port cropped frames (A17 slice 40): separate exact opt-in
// (?dev=1&rainCrop=1 on loopback) layered on tideCrab/shipwreckPrincess.
// It only swaps each frame file for its cropped sub-rect (same logical
// 768x576 box/pivot/scale via js/boss-rain-cropped-adapter.js); without it
// the original full-frame DEV motion path is used unchanged, and in
// public mode this never resolves. The preview server separately gates
// the cropped files on this exact referer plus the per-boss gate.
function rainCropMotion(loc) {
  if (!isLoopback(loc) || !isDevMode(loc)) return false;
  const p = searchParams(loc);
  return p.getAll("rainCrop").length === 1 && p.get("rainCrop") === "1";
}

// Bamboo-boar candidate motion: same DEV-only pattern
// (?dev=1&bambooBoar=1 on loopback); formal approved idle stays
// the default everywhere the gate is off. The s4br HD entries (8857 LAN
// acceptance and 8860 loopback, incl. Boss Lab) admit it without a motion
// parameter: their exact parameter sets cannot carry one, so without this
// the two kings never loaded motion on the only HD routes and repainted
// the full boss raster every frame (M6-S4-PERF-01).
function bambooBoarMotion(loc) {
  if (isBambooLanHd(loc) || isBambooBRHD2D(loc) || isHd2dLanDev(loc)) return true;
  if (!isLoopback(loc) || !isDevMode(loc)) return false;
  const p = searchParams(loc);
  return p.getAll("bambooBoar").length === 1 && p.get("bambooBoar") === "1";
}

// Ink-bamboo-witch candidate motion: same DEV-only pattern
// (?dev=1&inkBambooWitch=1 on loopback); formal approved idle stays
// the default everywhere the gate is off. Same s4br HD admission as
// bambooBoarMotion (M6-S4-PERF-01).
function inkBambooWitchMotion(loc) {
  if (isBambooLanHd(loc) || isBambooBRHD2D(loc) || isHd2dLanDev(loc)) return true;
  if (!isLoopback(loc) || !isDevMode(loc)) return false;
  const p = searchParams(loc);
  return p.getAll("inkBambooWitch").length === 1 && p.get("inkBambooWitch") === "1";
}

// Kyoto-crossroads-boss (earth spider) candidate motion: same DEV-only
// pattern (?dev=1&kyotoCrossroads=1 on loopback); formal approved idle
// stays the default everywhere the gate is off. The plain v09 HD lab entry
// (loopback dev+hd2d=v09, incl. exact perf=1) admits it without a motion
// parameter: its exact parameter set cannot carry one, so without this the
// king never loaded motion on the stress entry and repainted the full
// boss raster every frame (M6-S5H-RESUME R3, same class as M6-S4-PERF-01).
function kyotoCrossroadsMotion(loc) {
  if (isHd2dLanDev(loc)) return true;
  const late = hd2dLateStage(loc) || lateStageReview(loc);
  if (late && late.stage === "hyakki-kyoto") return true;
  if (!isLoopback(loc) || !isDevMode(loc)) return false;
  const p = searchParams(loc);
  return p.getAll("kyotoCrossroads").length === 1 && p.get("kyotoCrossroads") === "1";
}

// Snow-mountain-lion (white biped bear) candidate motion: same DEV-only
// pattern (?dev=1&snowBear=1 on loopback); formal approved idle stays
// the default everywhere the gate is off. Plain v10 HD lab entry admits
// it without a motion parameter (exact set cannot carry one); see
// kyotoCrossroadsMotion (M6-S5H-RESUME R3).
function snowBearMotion(loc) {
  if (isHd2dLanDev(loc)) return true;
  const late = hd2dLateStage(loc) || lateStageReview(loc);
  if (late && late.stage === "snow-temple") return true;
  if (!isLoopback(loc) || !isDevMode(loc)) return false;
  const p = searchParams(loc);
  return p.getAll("snowBear").length === 1 && p.get("snowBear") === "1";
}

// Ferry-shore-lion (river turtle-lion) candidate motion: same DEV-only
// pattern (?dev=1&ferryLion=1 on loopback); formal approved idle stays
// the default everywhere the gate is off. Plain v11 HD lab entry admits
// it without a motion parameter (exact set cannot carry one); see
// kyotoCrossroadsMotion (M6-S5H-RESUME R3).
function ferryLionMotion(loc) {
  if (isHd2dLanDev(loc)) return true;
  const late = hd2dLateStage(loc) || lateStageReview(loc);
  if (late && late.stage === "spirit-ferry") return true;
  if (!isLoopback(loc) || !isDevMode(loc)) return false;
  const p = searchParams(loc);
  return p.getAll("ferryLion").length === 1 && p.get("ferryLion") === "1";
}

// Yomi-grave-samurai (underworld lantern warrior) candidate motion: same
// DEV-only pattern (?dev=1&yomiLantern=1 on loopback); formal approved
// idle stays the default everywhere the gate is off. Plain v12 HD lab entry
// admits it without a motion parameter (exact set cannot carry one); see
// kyotoCrossroadsMotion (M6-S5H-RESUME R3).
function yomiLanternMotion(loc) {
  if (isHd2dLanDev(loc)) return true;
  const late = hd2dLateStage(loc) || lateStageReview(loc);
  if (late && late.stage === "yomi") return true;
  if (!isLoopback(loc) || !isDevMode(loc)) return false;
  const p = searchParams(loc);
  return p.getAll("yomiLantern").length === 1 && p.get("yomiLantern") === "1";
}

// Yomi-word-soul-core (underworld final lord) candidate motion: same
// DEV-only pattern (?dev=1&yomiFinalLord=1 on loopback); formal approved
// idle stays the default everywhere the gate is off. Plain v12 HD lab
// entry admits it without a motion parameter (exact set cannot carry
// one); see kyotoCrossroadsMotion (M6-S5H-RESUME R3).
function yomiFinalLordMotion(loc) {
  if (isHd2dLanDev(loc)) return true;
  const late = hd2dLateStage(loc) || lateStageReview(loc);
  if (late && late.stage === "yomi") return true;
  if (!isLoopback(loc) || !isDevMode(loc)) return false;
  const p = searchParams(loc);
  return p.getAll("yomiFinalLord").length === 1 && p.get("yomiFinalLord") === "1";
}

// S3-S8 boss mechanics lab candidate: DEV-only gate (?dev=1&bossMechanics=1 on
// loopback). It only routes the final boss of stages 3-8 to the candidate
// modules under js/boss-mechanics*.js; the public entry never sets it, the
// exact HD-2D lab gates above merely tolerate this one extra parameter, and
// progress uses its own isolated save slot below.
function bossMechanicsParamOk(p) {
  return !p.has("bossMechanics") ||
    (p.getAll("bossMechanics").length === 1 && p.get("bossMechanics") === "1");
}
// M6-08B (diagnostic-only, single condition, revertible): the v08 gates
// below may carry one exact perf=1 so the existing PORT_PERF fixture and
// panel diagnostics load on loopback 8858. Any other perf value, a
// duplicate, or the flag on another version/port stays rejected, and the
// v08 sessionKey isolation is unchanged (hd2dLabVersion still returns v08).
function exactPerf(p) {
  return p.has("perf") && p.getAll("perf").length === 1 && p.get("perf") === "1";
}
function bossMechanicsEnabled(loc) {
  if (!isLoopback(loc) || !isDevMode(loc)) return false;
  return bossMechanicsParamOk(searchParams(loc)) && searchParams(loc).has("bossMechanics");
}

// V3-I slice11 student-trial formal boss motion: the public classroom
// entry (no DEV mode and no dev parameter at all) enables the nine
// trial-boss candidate clips from formal assets/img/enemies paths.
// Every DEV/lab route (isDevMode true, or any dev parameter) keeps the
// exact per-boss DEV gates above, so DEV previews/A-B are unchanged and
// sessionKey/isDevMode save isolation is never affected by this flag.
function bossTrialFormalMotion(loc) {
  if (!loc || isDevMode(loc)) return false;
  return !searchParams(loc).has("dev");
}

// Slice 44 generic-boss basic attack candidate: exact DEV opt-in
// (?dev=1&genericBasic=1 on loopback, layered on the Boss Lab route).
// Off everywhere else; default game and ordinary mobs are unchanged.
function genericBasicAttack(loc) {
  if (!isLoopback(loc) || !isDevMode(loc)) return false;
  const p = searchParams(loc);
  return p.getAll("genericBasic").length === 1 && p.get("genericBasic") === "1";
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

function isShikigamiEnabled(loc) {
  return isStageLab(loc) || (!isFusionLab(loc) &&
    (usesStandardSkillPool(loc) || globalThis.CONTENT?.getStage?.("bamboo-maze")?.mapReleased === true));
}

function sessionKey(loc) {
  if (isV06LanExport(loc)) return "yokai-delivery-v06-lan-export-v1";
  if (isPlayerV3HdReview(loc)) return 'yokai-delivery-dev-playerv3-hd-v1';
  if (isNightTownHdReview(loc)) return 'yokai-hd2d-v06-oni-review-v1';
  const hdAutoplayStage = isHdAutoplay(loc);
  if (hdAutoplayStage) return 'yokai-delivery-dev-hdautoplay-' + hdAutoplayStage + '-v1';
  // The boss-mechanics candidate gate outranks every other DEV family key
  // (v08 trials, s4ab/s4br, late-stage HD adapters, omamori B12): enabling
  // it must never share progress with the entry it was layered on.
  if (isMiniBossDuel(loc)) return 'yokai-delivery-dev-bossmini-v1';
  if (isAllBossDuel(loc)) return 'yokai-delivery-dev-bossduel-v1';
  if (bossMechanicsEnabled(loc)) return 'yokai-delivery-dev-bossmechanics-v1';
  if (genericBasicAttack(loc)) return 'yokai-delivery-dev-genericbasic-v1';
  if (playerV3Motion(loc)) return 'yokai-delivery-dev-playerv3-v1';
  if (hd2dLabVersion(loc) === 'v04r') return loc.pathname==='/fixed-lab.html'?(/^#profile(?:\/|$)/.test(loc.hash)?'yokai-hd2d-profile-v1':/^#stress(?:\/[ABCD])?$/.test(loc.hash)?'yokai-hd2d-stress-v1':'yokai-hd2d-fixed-v1'):'yokai-hd2d-v04r-v1';
  if (hd2dLabVersion(loc) === 'v07') return 'yokai-hd2d-v07-rain-port-v1';
  if (isSakuraLanHd(loc)) return 'yokai-hd2d-v08-sakura-pass-lan-v1'; // M6-16: isolated LAN key, never official/dev
  if (isBambooLanHd(loc)) return 'yokai-hd2d-s4br-bamboo-maze-lan-v1'; // S4 formal-HD acceptance, isolated
  if (isGemAudioHDReview(loc)) return DEV_KEY; // Keep existing isolated audio test progress.
  if (isHd2dLanDev(loc)) return 'yokai-hd2d-lan-dev-v1'; // Unified HD-2D LAN DEV acceptance, isolated
  if (hd2dLabVersion(loc) === 'v08') {
    const trial = sakuraBossTrial(loc);
    return trial === 'c2' || trial === 'c3a'
      ? 'yokai-hd2d-v08-sakura-pass-'+trial+'-v1' : 'yokai-hd2d-v08-sakura-pass-v1';
  }
  if (hd2dLabVersion(loc) === 's4ab') return 'yokai-hd2d-s4ab-bamboo-maze-v1';
  if (bambooABCandidate(loc)) return 'yokai-delivery-dev-s4ab-v1';
  if (hd2dLabVersion(loc) === 's4br') return 'yokai-hd2d-s4br-bamboo-maze-v1';
  if (bambooBRCDECandidate(loc)) return 'yokai-delivery-dev-s4br-v1';
  if (omamoriB12(loc)) return 'yokai-delivery-dev-omamori-b12-v1';
  const shippedReview = lateStageShippedReview(loc);
  if (shippedReview) return shippedReview.version === "v10"
    ? 'yokai-hd2d-v10-snow-temple-shipped-review-v1'
    : 'yokai-hd2d-v12-yomi-shipped-review-v1';
  const hd58Review = lateStageReview(loc);
  if (hd58Review) return hd58Review.storageKey;
  const lateStage = hd2dLateStage(loc);
  if (lateStage) return lateStage.storageKey;
  if (isHd2dLab(loc)) return 'yokai-hd2d-a2-v1';
  if (c3aFullRunVersion(loc)) return "yokai-delivery-dev-c3a-full-v1";
  if (isMetaTrial(loc)) return "yokai-delivery-dev-meta-v1";
  // Rejected review links on the dedicated preview origin must never use
  // a classroom save. Do not change storage routing on other ports.
  if (isLateReviewRequest(loc)) return DEV_KEY + ':hd58-invalid';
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
  const lanDirect = v06LanDirectStage(loc);
  if (lanDirect) return acceptStage(lanDirect, nodes, getStage);
  if (!isDevMode(loc)) return null;
  const version = hd2dLabVersion(loc);
  const lateStage = hd2dLateStage(loc);
  const lateReview = lateStageReview(loc);
  const id = lateReview ? lateReview.stage : lateStage ? lateStage.stage : version === "v06" ? "night-town" : version === "v07" ? "rain-port" : version === "v08" ? "sakura-pass" :
    version === "v09" ? "hyakki-kyoto" : version === "v10" ? "snow-temple" :
    version === "v11" ? "spirit-ferry" : version === "v12" ? "yomi" :
    (version === "s4ab" || version === "s4br") ? "bamboo-maze" : nightTownOniTest(loc) ? "night-town" : searchParams(loc).get("stage");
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
  searchParams,
  isLoopback,
  isDevMode,
  spiritGemSfxTrial,
  isGemAudioHDReview,
  isBatchBCandidate,
  isBatchCCandidate,
  isBatchECandidate,
  isPublicHD2D,
  isHdAutoplay,
  isHd2dLab,
  hd2dLabVersion,
  HD2D_LATE_STAGE_ADAPTERS,
  hd2dLateStage,
  lateStageReview, isLateReviewRequest,
  lateStageShippedReview,
  sakuraBossTrial,
  sakuraGuardianTrial,
  sakuraPersonal,
  sakuraGuardianMotion,
  sakuraPrincessMotion,
  sakuraTenguMotion,
  isSakuraLanHd,
  isDeliveryTrial,
  usesStandardRules,
  usesStandardSkillPool,
  isUniversalBossLab,
  isAllBossDuel,
  isMiniBossDuel,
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
  isV06LanExport,
  v06LanDirectStage,
  isStageLab,
  isMetaTrial,
  isFusionLab,
  isSakuraPlaytest,
  isBambooEnabled,
  isBambooLanHd,
  isHd2dLanDev,
  bambooABCandidate,
  isBambooABHD2D,
  isBambooAB,
  bambooBRCDECandidate,
  isBambooBRHD2D,
  isBambooBRBossLabHD2D,
  isBambooBRCDE,
  bambooRevision,
  omamoriB12,
  tideCrabMotion,
  shipwreckPrincessMotion,
  rainCropMotion,
  bambooBoarMotion,
  inkBambooWitchMotion,
  kyotoCrossroadsMotion,
  snowBearMotion,
  ferryLionMotion,
  yomiLanternMotion,
  yomiFinalLordMotion,
  bossMechanicsEnabled,
  bossMechanicsParamOk,
  genericBasicAttack,
  bossTrialFormalMotion,
  playerV3Motion,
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
