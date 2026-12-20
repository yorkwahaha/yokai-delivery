"use strict";
// Pure helpers for boss-duel-autoplay.cjs: plan expansion, coverage/outcome
// classification, hazard scoring, resume decisions, atomic writes, hashing.
// No browser, no game mutation. Mirrors (does not modify) canonical facts:
// candidate kinds from js/boss-mechanics.js CANDIDATE_KINDS, preserved S3
// kinds tenguSweep/tenguCombo, session key yokai-delivery-dev-bossduel-v1.

const { createHash, randomUUID } = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");

const PORT = 8963; // this runner's only permitted preview port (session reservation)
const DUEL_QUERY = "?dev=1&bossLab=configure&bossMechanics=1&bossDuel=1";
const SESSION_KEY = "yokai-delivery-dev-bossduel-v1";
const OFFICIAL_KEY = "yokai-delivery-v1";
const OFFICIAL_KEY_RE = /^(?:yokai-delivery-(?:v1|cards-v1)(?::|$)|yokai\.overworld\.lastNode$)/;

const STAGES = ["night-town", "rain-port", "sakura-pass", "bamboo-maze",
  "hyakki-kyoto", "snow-temple", "spirit-ferry", "yomi"];
// Boss titles per wave, verified in scratch/boss-duel-20261214/receipt-run2.json (32/32).
const BOSS_TITLES = {
  "night-town": ["狛犬石將", "燈籠法師", "狛犬石將", "大妖鬼"],
  "rain-port": ["潮甲蟹將", "沉舟幽姬", "潮甲蟹將", "港霧大妖"],
  "sakura-pass": ["千年櫻守", "夜櫻鬼姬", "千年櫻守", "櫻鬼·花天狗"],
  "bamboo-maze": ["竹甲山豬", "墨竹鬼姬", "竹甲山豬", "竹影魅妖"],
  "hyakki-kyoto": ["太鼓門將", "錦幡伶", "十字街鬼將", "百鬼夜行主宰・酒吞"],
  "snow-temple": ["霜鐘石將", "雪衣姬", "冰柱法僧", "雪嶺獅王"],
  "spirit-ferry": ["靈河鎮岸獅", "水鏡巫女", "沉鐘鬼將", "幽冥渡船使"],
  "yomi": ["冥門骸武者", "灰火祭姬", "玄巖墓蛇", "黃泉邪神・言靈之核"]
};
const CANDIDATE_STAGES = new Set(["sakura-pass", "bamboo-maze", "hyakki-kyoto",
  "snow-temple", "spirit-ferry", "yomi"]);
// js/boss-mechanics.js CANDIDATE_KINDS (hazard `kind` values stamped candidate).
const CANDIDATE_KINDS = {
  sakuraTenguLab: ["tenguSweep", "tenguCombo", "tenguPhantom", "tenguStorm", "tenguDash"],
  bambooDemon: ["bambooDemonDraft"],
  shuten: ["shutenDraft"],
  snowLion: ["snowTemple"],
  ferryman: ["ferrySweep", "ferryGuide", "ferryRise", "ferryLantern", "ferryPull", "ferryCrossing"],
  yomiCore: ["yomiCore"]
};
const ALL_CANDIDATE_KINDS = new Set(Object.values(CANDIDATE_KINDS).flat());
// S3 preserved (shipped, delegated) moves: hazard kinds may be observed in the
// world even when LAB `seen()` never counts them as candidate casts.
const PRESERVED_KINDS = new Set(["tenguSweep", "tenguCombo"]);

const SOURCE_FILES = [
  "index.html", "js/game.js", "js/dev-mode.js", "js/dev-boss-lab.js",
  "js/boss-mechanics.js", "js/boss-mechanics-s3-tengu.js", "js/boss-mechanics-s4-bamboo.js",
  "js/boss-mechanics-s5-shuten.js", "js/boss-mechanics-s6-snow-lion.js",
  "js/boss-mechanics-s7-ferry.js", "js/boss-mechanics-s8-yomi-core.js",
  "js/boss-ai.js", "js/config.js", "tools/lab/preview.cjs", "tools/serve-tilt.cjs"
];
// Runner's own files are hashed separately by the caller (paths relative to B/).
const SELF_FILES = ["boss-duel-autoplay.cjs", "boss-duel-core.cjs"];

const BUILDS = {
  "no-shoes": { preset: "noShoes", label: "無鞋基準 (spd 0)" },
  "realistic": { preset: "melee", label: "melee (katana/needle/barrier/boom Lv5, spd 2)" },
  melee: { preset: "melee", label: "melee" },
  bow: { preset: "bow", label: "神弓遠距" },
  summons: { preset: "summons", label: "式神召喚" },
  poison: { preset: "poison", label: "紫藤毒香持續傷害" },
  control: { preset: "control", label: "妖絲／妖毬／風穴" }
};

const STRATEGIES = {
  orbit: { range: 190, hazardWeight: 26, dashWindow: 0.9 },
  aggressive: { range: 125, hazardWeight: 15, dashWindow: 0.9 },
  kite: { range: 270, hazardWeight: 34, dashWindow: 0.9 }
};

const DIRS = [
  [[], 0, 0], [["d"], 1, 0], [["d", "s"], 1, 1], [["s"], 0, 1], [["a", "s"], -1, 1],
  [["a"], -1, 0], [["a", "w"], -1, -1], [["w"], 0, -1], [["d", "w"], 1, -1]
].map(([keys, x, y]) => {
  const m = Math.hypot(x, y) || 1;
  return { keys, x: x / m, y: y / m };
});

function sanitize(part) {
  return String(part).replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "x";
}

function runKey(task) {
  return [task.stage, "w" + task.wave, "hp" + task.hp, task.build,
    task.bossMove || "rotate", "s" + task.seed, task.strategy].map(sanitize).join("-");
}

function parseStages(value) {
  if (value === "all") return [...STAGES];
  const out = value.split(",").map(v => v.trim()).filter(Boolean)
    .map(v => /^\d+$/.test(v) ? STAGES[Number(v) - 1] : v);
  if (!out.length || out.some(s => !STAGES.includes(s)) || new Set(out).size !== out.length)
    throw new Error("Invalid or duplicate --stage: " + value);
  return out;
}

function parseWaves(value) {
  if (value === "all") return [1, 2, 3, 4];
  const out = value.split(",").map(v => v.trim()).filter(Boolean).map(Number);
  if (!out.length || out.some(n => !Number.isInteger(n) || n < 1 || n > 4) ||
      new Set(out).size !== out.length) throw new Error("Invalid --wave: " + value);
  return out;
}

function parseIntCsv(value, name, min, max) {
  const out = value.split(",").map(v => v.trim()).filter(Boolean).map(Number);
  if (!out.length || out.some(n => !Number.isInteger(n) || n < min || n > max) ||
      new Set(out).size !== out.length) throw new Error("Invalid --" + name + ": " + value);
  return out;
}

function parseBoundedInt(value, name, min, max) {
  if (!/^\d+$/.test(String(value)) || Number(value) < min || Number(value) > max)
    throw new Error("Invalid --" + name + ": " + value);
  return Number(value);
}

// Pure plan expansion. args: string-valued CLI options (see runner parseArgs).
function expandPlan(args) {
  const stages = parseStages(args.stage ?? "all");
  let waves = parseWaves(args.wave ?? "all");
  const hps = parseIntCsv(args.hp ?? "100", "hp", 1, 100);
  const builds = String(args.build ?? "no-shoes").split(",").map(v => v.trim()).filter(Boolean);
  if (!builds.length || builds.some(b => !Object.hasOwn(BUILDS, b)) ||
      new Set(builds).size !== builds.length)
    throw new Error("Invalid --build (no-shoes|realistic|melee|bow|summons|poison|control): " + args.build);
  const runs = parseBoundedInt(args.runs ?? "1", "runs", 1, 20);
  const seed = parseBoundedInt(args.seed ?? "20261214", "seed", 0, 0xffffffff);
  const jobs = parseBoundedInt(args.jobs ?? "1", "jobs", 1, 4);
  const seconds = parseBoundedInt(args.seconds ?? "60", "seconds", 5, 900);
  const timeoutSeconds = parseBoundedInt(args["timeout-seconds"] ?? "1800", "timeout-seconds", 30, 14400);
  const strategy = args.strategy ?? "orbit";
  if (!Object.hasOwn(STRATEGIES, strategy)) throw new Error("Invalid --strategy: " + strategy);
  const bossMove = args["boss-move"] || null;
  if (bossMove && !/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(bossMove))
    throw new Error("Invalid --boss-move: " + bossMove);
  const bossToken = args.boss || null;
  if (bossToken) {
    const matched = waves.filter(w => stages.some(s => BOSS_TITLES[s][w - 1].includes(bossToken)));
    if (!matched.length) throw new Error("--boss token matches no selected stage/wave: " + bossToken);
    waves = matched;
  }
  // Integrated (2026-12-14): BOSS_DUEL_TELEMETRY now lives in canonical
  // js/game.js behind the exact allBossDuel gate, so every run requires it.
  // --overlay remains accepted as a legacy alias (no route interception).
  const overlayGame = true;
  const telemetryMode = "integrated";
  const port = parseBoundedInt(args.port ?? String(PORT), "port", 1, 65535);
  if (port !== PORT) throw new Error("This runner is restricted to port " + PORT + " (got " + port + ")");
  const tasks = [];
  for (let i = 0; i < runs; i++) {
    for (const stage of stages) for (const wave of waves) for (const hp of hps) for (const build of builds) {
      if (bossToken && !BOSS_TITLES[stage][wave - 1].includes(bossToken)) continue;
      const applicable = bossMove && wave === 4 && CANDIDATE_STAGES.has(stage);
      tasks.push({
        stage, wave, boss: BOSS_TITLES[stage][wave - 1], hp, build,
        preset: BUILDS[build].preset,
        bossMove: applicable ? bossMove : null,
        seed: (seed + i) >>> 0, runIndex: i, strategy
      });
    }
  }
  if (!tasks.length) throw new Error("Plan has no tasks");
  const options = {
    port, jobs, seconds, timeoutSeconds, strategy, overlayGame, telemetryMode,
    bossMoveRequested: bossMove, bossToken: bossToken || null,
    exactQuery: DUEL_QUERY, sessionKey: SESSION_KEY
  };
  return { tasks, options };
}

// --- seen() aggregation -----------------------------------------------------
function aggregateSeen(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const sum = f => list.reduce((t, r) => t + (Number(r?.[f]) || 0), 0);
  return {
    rows: list.map(r => ({
      candidate: r.candidate ?? null, kind: r.kind ?? null, move: r.move ?? null,
      casts: Number(r.casts) || 0, contacts: Number(r.contacts) || 0,
      oilHits: Number(r.hits) || 0, shieldBlocked: Number(r.shieldBlocked) || 0,
      invulnerableBlocked: Number(r.invulnerableBlocked) || 0,
      blockedNoDamage: Number(r.blockedNoDamage) || 0,
      oilDamage: Number(r.oilDamage) || 0, half: !!r.half
    })),
    casts: sum("casts"), contacts: sum("contacts"), oilHits: sum("hits"),
    shieldBlocked: sum("shieldBlocked"), invulnerableBlocked: sum("invulnerableBlocked"),
    blockedNoDamage: sum("blockedNoDamage"), oilDamage: sum("oilDamage")
  };
}

// --- coverage classification ------------------------------------------------
// entered/entryVerified: duel entry + solo invariants at entry.
// seenTotals: aggregateSeen() output. hazardKindsObserved: kinds seen via
// world.bosses[].hazard during the fight. candidateCurrentObserved: LAB
// current() candidate hazards observed at least once.
// candidateHazardKindsObserved (optional): kinds attributed to a candidate
// owner by duel telemetry (hazard.candidate truthy). Some kind strings are
// shared by shipped and candidate hazards (e.g. snowTemple: shipped waves
// in M2 snow w1-w3 had owner="shipped", candidate=null, seen=[], casts=0,
// while w4 snowLion casts verified). When the attributed list is supplied
// it decides candidate-kind observation; a shared kind seen only as
// shipped counts as shipped, never as candidate. When omitted (legacy
// callers) the old kind-string inference is kept and reported as such.
function classifyCoverage(input) {
  const { entered, entryVerified, seenTotals, hazardKindsObserved,
    candidateCurrentObserved, fightWallSeconds, candidateHazardKindsObserved } = input;
  const kinds = [...new Set(hazardKindsObserved || [])];
  const preserved = kinds.filter(k => PRESERVED_KINDS.has(k));
  const attributed = candidateHazardKindsObserved === undefined ? null :
    [...new Set(candidateHazardKindsObserved || [])];
  const candidateKindSeen = (attributed || kinds).filter(k =>
    ALL_CANDIDATE_KINDS.has(k) && !PRESERVED_KINDS.has(k));
  const shipped = attributed ?
    kinds.filter(k => !candidateKindSeen.includes(k) && !PRESERVED_KINDS.has(k)) :
    kinds.filter(k => !ALL_CANDIDATE_KINDS.has(k));
  const casts = seenTotals?.casts || 0;
  let classification;
  if (!entered) classification = "no-entry";
  else if (!entryVerified) classification = "entered-invariant-failed";
  else if (casts > 0) classification = "verified-candidate-cast";
  else if (preserved.length) classification = "preserved-hazard-observed";
  else if (candidateCurrentObserved) classification = "candidate-hazard-observed-no-cast-count";
  else if (candidateKindSeen.length) classification = "candidate-kind-observed-no-cast-count";
  else if (shipped.length) classification = "shipped-hazard-observed-no-candidate";
  else if ((fightWallSeconds ?? 0) < 10) classification = "short-entry-only";
  else classification = "entry-only-no-cast";
  return {
    classification, entered: !!entered, entryVerified: !!entryVerified,
    candidateCasts: casts, preservedKindsObserved: preserved,
    candidateKindsObserved: candidateKindSeen, shippedKindsObserved: shipped,
    candidateCurrentObserved: !!candidateCurrentObserved,
    kindObservationSource: attributed ? "candidate-owner-attributed" : "kind-string-only-legacy"
  };
}

// Boss presence semantics (P2-1): "gone" only means the boss was absent
// from the final LAB world snapshot (dying/seam frames and timeouts also
// empty the list in M2: 20/20 timeouts had bossGoneObserved=true with
// encounterComplete=false). Defeated requires the schedule-complete
// corroboration. bossGoneObserved is kept as a legacy alias of
// bossAbsentAtFinal so old/new receipts stay comparable; outcome
// classification (classifyOutcome) is unchanged by this derivation.
function deriveBossPresence(input = {}) {
  const present = input.bossPresentAtFinal;
  const bossAbsentAtFinal = !!(input.entered && input.bossSeenAlive && present === false);
  // M4-09: schedule-level target defeat (lab single-wave duels jump to a
  // wave and fake-defeat priors, so encounterComplete stays false until
  // every later wave is also killed — unreachable in one duel window for
  // waves 1-3). Additive only: bossDefeatedObserved keeps its
  // encounterComplete semantics for old receipts.
  const scheduleDefeated = Array.isArray(input.scheduleDefeated) ? input.scheduleDefeated : null;
  const targetBossDefeatedObserved = bossAbsentAtFinal && scheduleDefeated !== null &&
    Number.isFinite(input.expectedBossIndex) && scheduleDefeated.includes(input.expectedBossIndex);
  return {
    bossPresentAtFinal: present ?? null,
    bossAbsentAtFinal,
    bossGoneObserved: bossAbsentAtFinal,
    bossDefeatedObserved: bossAbsentAtFinal && !!input.encounterComplete,
    targetBossDefeatedObserved,
    semantics: "bossAbsentAtFinal/bossGoneObserved = boss absent from final LAB world snapshot (gone != defeated); bossDefeatedObserved requires bossAbsentAtFinal && encounterComplete; targetBossDefeatedObserved requires bossAbsentAtFinal && schedule.defeated includes the expected wave index (lab single-wave corroboration)"
  };
}

// --- bounded duel observation series (M4 P1-1) --------------------------------
// Blind spot fixed: a final bossAbsentAtFinal + minHp could not distinguish a
// near-zero HP plateau (boss present, HP flat) from the boss leaving the LAB
// snapshot. The recorder samples the EXISTING sources at ~0.5s:
//   LAB world() bosses  -> labBossPresent (hp>0 && !dying filter upstream)
//   duel telemetry bossHazards -> encounterBossPresent (gate-scoped: the
//     snapshot only exists under the exact allBossDuel gate)
//   telemetry encounterComplete/terminal -> defeated corroboration only.
// bossState is explicit: "present" (found), "absent" (observable but not
// found, NOT defeated), "defeated" (absent && encounterComplete===true),
// "unobservable" (neither source available; flags/XY/HP are null, never
// false/0). Unobserved player/boss XY and HP are null, never last-known.
// fps stays null unless a finite source value is actually supplied.
const OBSERVATION_INTERVAL_SECONDS = 0.5;
const OBSERVATION_LIMIT = 400;

function finiteOrNull(v) {
  return Number.isFinite(v) ? Number(Number(v).toFixed(3)) : null;
}
function xyOrNull(o) {
  return o && Number.isFinite(o.x) && Number.isFinite(o.y)
    ? { x: finiteOrNull(o.x), y: finiteOrNull(o.y) } : null;
}
function findBossInList(list, expectedIndex) {
  if (!Array.isArray(list)) return { known: false, boss: null };
  if (Number.isFinite(expectedIndex)) {
    const hit = list.find(b => b && b.index === expectedIndex);
    if (hit) return { known: true, boss: hit };
    // Single unindexed entry (legacy shapes): cannot prove it is another
    // wave, so treat the sole entry as the encounter boss.
    if (list.length === 1 && list[0] && (list[0].index === null || list[0].index === undefined))
      return { known: true, boss: list[0] };
    return { known: true, boss: null };
  }
  return { known: true, boss: list[0] || null };
}

function makeObservationSample(input = {}) {
  const world = input.world || null;
  // Gated-off telemetry snapshot ({gate:false, unknown:[...]}) carries no
  // boss/encounter fields: treat as unobservable, never as absent.
  const telemetry = input.telemetry && input.telemetry.gate !== false ? input.telemetry : null;
  const expected = input.expectedBossIndex;
  const lab = findBossInList(world?.bosses, expected);
  const tel = findBossInList(telemetry?.bossHazards, expected);
  const labBoss = lab.boss, telBoss = tel.boss;
  const boss = labBoss || telBoss;
  const encounterComplete = telemetry && typeof telemetry.encounterComplete === "boolean"
    ? telemetry.encounterComplete : null;
  const observable = lab.known || tel.known;
  let bossState;
  if (!observable) bossState = "unobservable";
  else if (boss) bossState = "present";
  else if (encounterComplete === true) bossState = "defeated";
  else bossState = "absent";
  const hazard = telBoss?.hazard || null;
  const candidateId = hazard?.candidate ||
    (hazard?.owner && hazard.owner !== "shipped" ? hazard.owner : null);
  const term = telemetry?.terminal || null;
  const fpsSource = Number.isFinite(input.fps) ? input.fps
    : (Number.isFinite(telemetry?.timing?.fps) ? telemetry.timing.fps : null);
  return {
    seq: null,
    timestamp: typeof input.timestamp === "string" ? input.timestamp : null,
    wallSeconds: finiteOrNull(input.wallSeconds),
    gameSeconds: finiteOrNull(input.gameSeconds ?? input.elapsed ??
      telemetry?.timing?.elapsed ?? telemetry?.elapsed ?? world?.elapsed),
    bossState,
    bossHp: boss ? finiteOrNull(boss.hp) : null,
    bossMaxHp: boss ? finiteOrNull(boss.max) : null,
    bossIndex: boss && Number.isFinite(boss.index) ? boss.index
      : (Number.isFinite(expected) ? expected : null),
    bossTitle: boss?.title || null,
    candidateId: candidateId || null,
    labBossPresent: lab.known ? !!labBoss : null,
    encounterBossPresent: tel.known ? !!telBoss : null,
    player: xyOrNull(world?.player) || xyOrNull(telemetry?.player),
    boss: boss ? xyOrNull(boss) : null,
    encounterComplete,
    terminal: term ? {
      reason: typeof term.reason === "string" ? term.reason : null,
      elapsed: finiteOrNull(term.elapsed), oil: finiteOrNull(term.oil)
    } : null,
    fps: fpsSource === null ? null : finiteOrNull(fpsSource),
    transition: null
  };
}

function summarizeObservationSeries(samples, meta = {}) {
  const list = Array.isArray(samples) ? samples : [];
  const transitions = list.filter(s => s?.transition).map(s => {
    const [from, to] = String(s.transition).split("->");
    return { seq: s.seq ?? null, wallSeconds: s.wallSeconds ?? null,
      gameSeconds: s.gameSeconds ?? null, from, to };
  });
  const byBossState = { present: 0, absent: 0, defeated: 0, unobservable: 0 };
  let minBossHp = null, lastPresentBossHp = null;
  for (const s of list) {
    if (s && Object.hasOwn(byBossState, s.bossState)) byBossState[s.bossState]++;
    if (s && Number.isFinite(s.bossHp)) {
      minBossHp = minBossHp === null ? s.bossHp : Math.min(minBossHp, s.bossHp);
      lastPresentBossHp = s.bossHp;
    }
  }
  const absent = transitions.filter(t => t.to === "absent");
  const at = t => t ? { seq: t.seq, wallSeconds: t.wallSeconds, gameSeconds: t.gameSeconds } : null;
  return {
    intervalSeconds: meta.intervalSeconds ?? OBSERVATION_INTERVAL_SECONDS,
    limit: meta.limit ?? OBSERVATION_LIMIT,
    count: list.length,
    droppedSamples: meta.droppedSamples ?? 0,
    firstSample: list[0] || null,
    lastSample: list[list.length - 1] || null,
    transitions,
    absentTransitions: absent,
    firstAbsentAt: at(absent[0]), lastAbsentAt: at(absent[absent.length - 1]),
    byBossState, minBossHpObserved: minBossHp, lastPresentBossHp,
    samples: list
  };
}

// Bounded recorder: ~intervalSec spacing, raw bossState/encounterComplete/
// terminal changes always force a sample (transient absences are kept), the
// first and last samples are never evicted, and absence-transition samples
// are evicted only when no non-transition middle sample remains.
function createObservationRecorder(options = {}) {
  const limit = Number.isInteger(options.limit) && options.limit >= 2
    ? options.limit : OBSERVATION_LIMIT;
  const intervalSeconds = Number.isFinite(options.intervalSeconds) && options.intervalSeconds > 0
    ? options.intervalSeconds : OBSERVATION_INTERVAL_SECONDS;
  const samples = [];
  let droppedSamples = 0, nextSeq = 0, lastSampleWall = null, lastRawSig = null;
  function evictOverflow() {
    while (samples.length > limit) {
      let idx = -1;
      for (let i = 1; i < samples.length - 1; i++) if (!samples[i].transition) { idx = i; break; }
      if (idx < 0) idx = 1;
      samples.splice(idx, 1); droppedSamples++;
    }
  }
  return {
    push(input = {}, pushOpts = {}) {
      const sample = makeObservationSample(input);
      const sig = sample.bossState + "|" + sample.encounterComplete + "|" + (sample.terminal ? 1 : 0);
      const rawChanged = lastRawSig !== null && sig !== lastRawSig;
      lastRawSig = sig;
      const timed = Number.isFinite(sample.wallSeconds) && lastSampleWall !== null;
      const due = !timed || sample.wallSeconds - lastSampleWall >= intervalSeconds - 1e-9;
      if (!due && pushOpts.force !== true && !rawChanged) return null;
      const prev = samples[samples.length - 1] || null;
      sample.transition = prev && prev.bossState !== sample.bossState
        ? prev.bossState + "->" + sample.bossState : null;
      sample.seq = nextSeq++;
      samples.push(sample);
      evictOverflow();
      if (Number.isFinite(sample.wallSeconds)) lastSampleWall = sample.wallSeconds;
      return sample;
    },
    finish(input = {}) { return this.push(input, { force: true }); },
    samples() { return [...samples]; },
    summary() {
      return summarizeObservationSeries(samples, { limit, intervalSeconds, droppedSamples });
    }
  };
}

// Outcome from observed world states. Caller supplies booleans gathered during
// the fight; this function never invents a death cause.
// B v2 correction: a boss merely disappearing from LAB world() is NOT a win
// (dying/seam frames and non-final waves also empty the list). Victory needs
// a terminal state (victory/won, or roam after victory) OR schedule-complete
// (encounterComplete) corroborated by the boss being gone. A telemetry
// loseRun terminal counts as death even if the lampout poll was missed.
function classifyOutcome(input) {
  const { sawLostOrLampout, sawVictoryOrWon, bossDefeatedObserved, entered,
    stopped, wallLimitReached, infraError, encounterComplete,
    bossGoneObserved, telemetryTerminal, targetBossDefeatedObserved } = input || {};
  if (infraError) return "infra-error";
  if (sawLostOrLampout || telemetryTerminal) return "died";
  const gone = !!(bossGoneObserved || bossDefeatedObserved);
  // M4-09: lab single-wave win = target wave in schedule.defeated while
  // the boss is gone (encounterComplete alone needs every wave).
  if (entered && (sawVictoryOrWon || (encounterComplete && gone) ||
      (targetBossDefeatedObserved && gone))) return "won";
  if (stopped) return "stopped";
  if (wallLimitReached) return "timeout";
  return "timeout";
}

// --- hazard scoring (candidate zones from LAB current()/renderZones) --------
// Mirrors tools/lab/autoplay-policy.cjs hazardRisk candidate semantics:
// safe/preview/decoy/phantom zones are never danger; capsule endpoints and
// paint shapes are first-class; unknown shapes fall back to origin distance.
function hazardRisk(p, h) {
  if (!h || !Number.isFinite(h.x) || !Number.isFinite(h.y)) return 0;
  if (h.safe === true || h.preview === true || h.visualOnly === true ||
      h.visual === "decoy" || h.phantom === true) return 0;
  const x = p.x - h.x, y = p.y - h.y;
  const radial = Math.hypot(x, y);
  const angle = h.angle || 0;
  if ((h.type === "lane" || h.type === "strip" || h.type === "capsule" ||
       h.paintShape === "capsule" || h.shape === "capsule") &&
      Number.isFinite(h.endX) && Number.isFinite(h.endY)) {
    const r = h.paintR || h.r || 18;
    const dx = h.endX - h.x, dy = h.endY - h.y;
    const len2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, (x * dx + y * dy) / len2));
    const d = Math.hypot(x - dx * t, y - dy * t);
    return d <= r ? 0.95 : Math.max(0, 1 - (d - r) / 70) * 0.5;
  }
  if (h.type === "sector" && Number.isFinite(h.r)) {
    const inner = Number.isFinite(h.inner) ? h.inner : 0;
    if (radial < inner || radial > h.r) return 0;
    const diff = Math.abs(Math.atan2(Math.sin(Math.atan2(y, x) - angle),
      Math.cos(Math.atan2(y, x) - angle)));
    return diff <= (h.half ?? Math.PI) ? 0.85 : 0;
  }
  if (h.type === "storm") {
    if (radial <= (h.inner || 0) || radial > (h.reach || Infinity)) return 0;
    const diff = Math.abs(Math.atan2(Math.sin(Math.atan2(y, x) - (h.gapAngle || 0)),
      Math.cos(Math.atan2(y, x) - (h.gapAngle || 0))));
    return diff < (h.gapHalf || 0) ? 0 : 0.75;
  }
  if (h.paintShape === "roundedRect" && Number.isFinite(h.paintRx) && Number.isFinite(h.paintRy)) {
    const cr = Math.min(h.paintCornerR || 18, h.paintRx, h.paintRy);
    const qx = Math.max(0, Math.abs(x) - (h.paintRx - cr));
    const qy = Math.max(0, Math.abs(y) - (h.paintRy - cr));
    const d = Math.hypot(qx, qy) - cr;
    return d <= 0 ? 0.9 : Math.max(0, 1 - d / 50) * 0.45;
  }
  if (h.paintShape === "disc" && Number.isFinite(h.paintR))
    return radial <= h.paintR ? 0.9 : Math.max(0, 1 - (radial - h.paintR) / 50) * 0.45;
  if (h.type === "circle" && Number.isFinite(h.r)) {
    const r = h.r + 18;
    return radial <= r ? 0.9 : Math.max(0, 1 - (radial - r) / 50) * 0.45;
  }
  if (h.type === "rect" && Number.isFinite(h.rx) && Number.isFinite(h.ry)) {
    const ahead = x * Math.cos(angle) + y * Math.sin(angle);
    const side = y * Math.cos(angle) - x * Math.sin(angle);
    const d = Math.hypot(Math.max(0, Math.abs(ahead) - h.rx), Math.max(0, Math.abs(side) - h.ry));
    return d <= 18 ? 0.9 : Math.max(0, 1 - (d - 18) / 50) * 0.45;
  }
  // Unknown shape: distance to origin minus best-known extent (conservative).
  const extent = Math.max(0, h.paintR || 0, h.r || 0, h.reach || 0, h.rx || 0, h.ry || 0);
  const d = radial - extent;
  return d <= 0 ? 0.9 : Math.max(0, 1 - d / 70) * 0.5;
}

function zoneRisk(p, zones) {
  let score = 0;
  for (const z of zones || []) score += hazardRisk(p, z);
  return score;
}

// --- swept collision / clearance (real solids + bounds from telemetry) ------
// Player disk radius used by the game's blocked() default.
const PLAYER_RADIUS = 18;
// Game dash: dashT=0.22s at speed 780 (js/game.js dash()/steppers) => ~172u.
const DASH_DISTANCE = 172;
const DASH_COOLDOWN_UNKNOWN = null;

function segmentHitsBox(x0, y0, x1, y1, minX, minY, maxX, maxY) {
  let tMin = 0, tMax = 1;
  const dx = x1 - x0, dy = y1 - y0;
  if (Math.abs(dx) < 1e-12) { if (x0 < minX || x0 > maxX) return false; }
  else {
    let t1 = (minX - x0) / dx, t2 = (maxX - x0) / dx;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1); tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }
  if (Math.abs(dy) < 1e-12) { if (y0 < minY || y0 > maxY) return false; }
  else {
    let t1 = (minY - y0) / dy, t2 = (maxY - y0) / dy;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1); tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }
  return true;
}

function pointOutsideBounds(x, y, bounds, r) {
  if (!bounds) return false;
  if (Number.isFinite(bounds.minX) && x - r < bounds.minX) return true;
  if (Number.isFinite(bounds.maxX) && x + r > bounds.maxX) return true;
  if (Number.isFinite(bounds.minY) && y - r < bounds.minY) return true;
  if (Number.isFinite(bounds.maxY) && y + r > bounds.maxY) return true;
  return false;
}

// Swept disk test: segment from->to (expanded boxes) plus bounds endpoints.
// Bounds are convex, so endpoint checks suffice there; solids need the sweep.
function segmentBlocked(from, to, solids, bounds, r = PLAYER_RADIUS) {
  if (pointOutsideBounds(from.x, from.y, bounds, r) || pointOutsideBounds(to.x, to.y, bounds, r)) return true;
  for (const s of solids || []) {
    if (![s.x0, s.y0, s.x1, s.y1].every(Number.isFinite)) continue;
    if (segmentHitsBox(from.x, from.y, to.x, to.y, s.x0 - r, s.y0 - r, s.x1 + r, s.y1 + r)) return true;
  }
  return false;
}

function distToBox(x, y, s) {
  const dx = Math.max(s.x0 - x, 0, x - s.x1), dy = Math.max(s.y0 - y, 0, y - s.y1);
  return Math.hypot(dx, dy);
}

// Free-space clearance around a point: distance to nearest solid surface and
// to each bounds edge. Infinity when no geometry is known (legacy obs).
function clearanceAt(p, solids, bounds) {
  let best = Infinity;
  for (const s of solids || []) {
    if (![s.x0, s.y0, s.x1, s.y1].every(Number.isFinite)) continue;
    best = Math.min(best, distToBox(p.x, p.y, s));
  }
  if (bounds) {
    if (Number.isFinite(bounds.minX)) best = Math.min(best, p.x - bounds.minX);
    if (Number.isFinite(bounds.maxX)) best = Math.min(best, bounds.maxX - p.x);
    if (Number.isFinite(bounds.minY)) best = Math.min(best, p.y - bounds.minY);
    if (Number.isFinite(bounds.maxY)) best = Math.min(best, bounds.maxY - p.y);
  }
  return best;
}

// Zones for scoring: LAB current() zones win; telemetry bossHazards shapes
// fill in when LAB zones are absent (shipped geometry) without double-counting
// candidate zones that LAB already reports.
function mergedZones(obs) {
  const zones = [...(obs.zones || [])];
  const hazards = obs.bossHazards || [];
  for (const bh of hazards) {
    const h = bh?.hazard;
    if (!h?.shapesKnown || !Array.isArray(h.shapes)) continue;
    if (h.owner === "shipped" || !zones.length) zones.push(...h.shapes);
  }
  return zones;
}

// Desired boss range: strategy default, pulled inside exposed katana reach
// when known (telemetry only; never invented), pushed out at low oil.
function effectiveRange(strat, obs) {
  let range = strat.range;
  const reach = obs.katana?.reach ?? obs.skillRange ?? obs.player?.katanaReach;
  if (Number.isFinite(reach) && reach > 0) range = Math.max(100, Math.min(range, reach * 0.85));
  const oil = obs.player?.oil, maxOil = obs.player?.maxOil;
  if (Number.isFinite(oil) && Number.isFinite(maxOil) && maxOil > 0 && oil < maxOil * 0.25) range += 40;
  return range;
}

// Boss-contact pressure radius for the bot: matches the danger minima the
// lab policies already use for bosses (autoplay-policy danger boss=72,
// autoplay-v2 exposure boss radius=78), so contact dash triggers only
// inside the boss body pressure zone, never at normal orbit range (>=100).
const CONTACT_DASH_DIST = 72;
const CONTACT_PROXIMITY_DIST = 90;

// One movement decision from LAB + (optional) telemetry observations. When
// telemetry fields are absent the legacy behaviour is preserved (fixed step,
// dash allowed, no wall knowledge). state: {orbitDir, lastKeys, lastUx?, lastUy?}.
// Returns keys + dash recommendation; runner owns actual keyboard timing.
function chooseAction(obs, strategyName, state) {
  const strat = STRATEGIES[strategyName] || STRATEGIES.orbit;
  const p = obs.player, b = obs.boss;
  if (!p || !b) return { keys: [], dash: false, reason: "no-target" };
  const zones = mergedZones(obs);
  const solids = obs.solidsNear || obs.solids || [];
  const bounds = obs.bounds || null;
  const range = effectiveRange(strat, obs);
  // Actual dash cooldown when telemetry provides it; unknown only in legacy obs.
  const dashCd = Number.isFinite(obs.player?.dashCd) ? obs.player.dashCd
    : (Number.isFinite(obs.dashCd) ? obs.dashCd : DASH_COOLDOWN_UNKNOWN);
  const dashReady = obs.player?.dashReady === true || dashCd === null || dashCd <= 0;
  // Walk step feasibility: exposed speed over one poll interval, else legacy 46.
  const speed = Number.isFinite(obs.player?.speed) ? obs.player.speed
    : (Number.isFinite(obs.speed) ? obs.speed : null);
  const dt = Number.isFinite(obs.dt) ? obs.dt : 0.12;
  const step = speed ? Math.max(18, Math.min(96, speed * dt)) : 46;
  // Invulnerable/shielded players are briefly safer: discount hazard panic
  // (real hurtPlayer resolves invulnerable/shield first), never fully ignore.
  let hazardFactor = 1;
  if (Number.isFinite(obs.player?.inv) && obs.player.inv > 0) hazardFactor = obs.player.inv >= 0.5 ? 0.35 : 0.7;
  else if (Number.isFinite(obs.player?.shield) && obs.player.shield > 0) hazardFactor = 0.65;
  const dx = p.x - b.x, dy = p.y - b.y;
  const dist = Math.hypot(dx, dy);
  // Degenerate vector (P1-1): when the player coincides with the boss the
  // unit vector is 0/0 and the orbit target collapses onto the boss, so
  // "stay" always wins and the bot is ground down by contact ticks.
  // Reuse the last valid unit heading (state persists across polls in the
  // runner); with no history fall back to a deterministic east heading --
  // the orbit tangent term still separates the escape target by orbitDir.
  let ux, uy;
  if (dist >= 1) {
    ux = dx / dist; uy = dy / dist;
    state.lastUx = ux; state.lastUy = uy;
  } else if (Number.isFinite(state.lastUx) && Number.isFinite(state.lastUy) &&
             (state.lastUx || state.lastUy)) {
    const m = Math.hypot(state.lastUx, state.lastUy) || 1;
    ux = state.lastUx / m; uy = state.lastUy / m;
  } else { ux = 1; uy = 0; }
  const orbitDir = state.orbitDir || 1;
  const target = {
    x: b.x + range * ux - uy * orbitDir * 64,
    y: b.y + range * uy + ux * orbitDir * 64
  };
  const shippedHazardActive = !!obs.bossHazardKind && !zones.length;
  const riskAt = pt => zoneRisk(pt, zones) * hazardFactor;
  // Same proximity penalty for every candidate, stay included (P1-1):
  // previously only move destinations were penalised, so holding on the
  // boss body scored better than any escape step.
  const proximityPenalty = bd => bd < CONTACT_PROXIMITY_DIST ? (CONTACT_PROXIMITY_DIST - bd) * 0.35 : 0;
  const scorePoint = (move, point, segTo, blocked) => {
    const mid = { x: (p.x + segTo.x) / 2, y: (p.y + segTo.y) / 2 };
    const bd = Math.hypot(point.x - b.x, point.y - b.y);
    let score = Math.hypot(target.x - p.x, target.y - p.y) - Math.hypot(target.x - point.x, target.y - point.y);
    score -= strat.hazardWeight * (riskAt(point) + 0.6 * riskAt(mid));
    score -= proximityPenalty(bd);
    if (shippedHazardActive) score += bd * 0.04;
    const clear = clearanceAt(point, solids, bounds);
    if (Number.isFinite(clear) && clear < 70) score -= (70 - clear) * 0.35;
    if (blocked) score -= 500;
    if (move.keys.join("") === state.lastKeys && move.keys.length && !blocked) score += 2;
    return { score, bd, risk: riskAt(point) };
  };
  // Stay candidate: never forced to walk into a wall/hazard when holding wins.
  let best = {
    keys: [], point: { x: p.x, y: p.y },
    score: -strat.hazardWeight * riskAt(p) - proximityPenalty(dist),
    blocked: false, stay: true
  };
  let bestDash = null;
  for (const move of DIRS) {
    if (!move.keys.length) continue;
    const point = { x: p.x + move.x * step, y: p.y + move.y * step };
    const blocked = segmentBlocked(p, point, solids, bounds);
    const scored = scorePoint(move, point, point, blocked);
    if (scored.score > best.score) best = { ...move, point, ...scored, blocked };
    if (dashReady) {
      const dashPoint = { x: p.x + move.x * DASH_DISTANCE, y: p.y + move.y * DASH_DISTANCE };
      const dashBlocked = segmentBlocked(p, dashPoint, solids, bounds);
      const dScored = scorePoint(move, dashPoint, dashPoint, dashBlocked);
      // Dash scoring favours low risk at the landing point over target progress.
      const dashScore2 = dScored.score - strat.hazardWeight * dScored.risk;
      if (!dashBlocked && (!bestDash || dashScore2 > bestDash.dashScore))
        bestDash = { ...move, point: dashPoint, risk: dScored.risk, bd: dScored.bd, dashScore: dashScore2 };
    }
  }
  const hereRisk = riskAt(p);
  // Boss-body contact is its own urgency channel (P1-1): it is not a zone,
  // so zone-risk-only dash logic never fired while standing on the boss.
  // A contact dash must land materially farther from the boss without a
  // meaningfully worse zone risk than staying.
  const contactUrgent = dist < CONTACT_DASH_DIST;
  const hazardDash = !!bestDash && hereRisk > 0.55 && bestDash.risk + 0.15 < hereRisk;
  const contactDash = !!bestDash && contactUrgent &&
    bestDash.bd > dist + 40 && bestDash.risk <= hereRisk + 0.15;
  if (hazardDash || contactDash) return {
    keys: bestDash.keys, dash: true,
    reason: hazardDash ? "dash-from-hazard" : "dash-from-boss-contact",
    target, rangeUsed: range, dashReady, dashCd, bossDistance: dist, contactUrgent
  };
  return {
    keys: best.keys, dash: false,
    reason: best.stay ? "hold-position" : (dist > range + 60 ? "approach-boss" : "orbit-boss"),
    target, rangeUsed: range, dashReady, dashCd, bossDistance: dist, contactUrgent
  };
}

// --- resume / validity --------------------------------------------------------
const VALID_OUTCOMES = new Set(["won", "died", "timeout"]);
function isValidResult(row, task, planSources) {
  if (!row || row.schema !== 1 || row.runKey !== runKey(task)) return false;
  if (row.task?.stage !== task.stage || row.task?.wave !== task.wave ||
      row.task?.hp !== task.hp || row.task?.build !== task.build ||
      row.task?.seed !== task.seed || row.task?.strategy !== task.strategy ||
      (row.task?.bossMove || null) !== (task.bossMove || null)) return false;
  if (!VALID_OUTCOMES.has(row.outcome)) return false;
  if (!row.coverage?.classification || row.coverage.classification === "no-entry") return false;
  if (row.gate?.allPassed !== true || row.officialKeyDetected) return false;
  if (!Array.isArray(row.errors) || row.errors.length) return false;
  if (JSON.stringify(row.sourceHashes) !== JSON.stringify(planSources)) return false;
  return true;
}

// Pure resume decision for one task given its existing result (or null).
// currentHashesMatch: recomputed source hashes equal the plan's hashes.
// Hash mismatch is a global stop, never a per-run retry.
function decideResume({ existing, task, planSources, currentHashesMatch }) {
  if (!currentHashesMatch) return { action: "global-stop", reason: "source-hash-mismatch", attempt: existing?.attempt || 1 };
  if (!existing) return { action: "run", attempt: 1, archive: false };
  if (isValidResult(existing, task, planSources)) return { action: "skip-valid", attempt: existing.attempt, archive: false };
  const attempt = Number(existing.attempt) || 1;
  if (attempt < 2) return { action: "run", attempt: attempt + 1, archive: true };
  return { action: "keep-invalid", attempt, archive: false };
}

function summarize(results) {
  const byOutcome = {}, byCoverage = {};
  for (const r of results) {
    byOutcome[r.outcome] = (byOutcome[r.outcome] || 0) + 1;
    const c = r.coverage?.classification || "unclassified";
    byCoverage[c] = (byCoverage[c] || 0) + 1;
  }
  const agg = { casts: 0, contacts: 0, oilHits: 0, shieldBlocked: 0,
    invulnerableBlocked: 0, blockedNoDamage: 0, oilDamage: 0 };
  const duelBySourceOil = {};
  let duelOilDamageTotal = 0;
  for (const r of results) {
    const t = r.telemetry?.seenTotals;
    if (t) for (const k of Object.keys(agg)) agg[k] += Number(t[k]) || 0;
    const hs = r.telemetry?.duelHitSummary;
    if (hs) {
      duelOilDamageTotal += Number(hs.oilDamageTotal) || 0;
      for (const [src, v] of Object.entries(hs.bySourceOil || {}))
        duelBySourceOil[src] = (duelBySourceOil[src] || 0) + (Number(v) || 0);
    }
  }
  return { total: results.length, byOutcome, byCoverage, seenTotals: agg,
    duelTelemetry: { oilDamageTotal: duelOilDamageTotal, bySourceOil: duelBySourceOil } };
}

// --- filesystem helpers -------------------------------------------------------
async function atomicWriteJson(file, data) {
  const tmp = file + ".tmp-" + process.pid + "-" + randomUUID();
  await fs.writeFile(tmp, JSON.stringify(data, null, 2));
  await fs.rename(tmp, file);
}

async function hashFiles(root, files) {
  const out = {};
  for (const f of files) {
    const buf = await fs.readFile(path.join(root, f));
    out[f] = createHash("sha256").update(buf).digest("hex");
  }
  return out;
}

async function acquireLock(dir) {
  const file = path.join(dir, ".writer.lock");
  const payload = JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() });
  try {
    await fs.writeFile(file, payload, { flag: "wx" });
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    let pid = null;
    try { pid = JSON.parse(await fs.readFile(file, "utf8")).pid; } catch { /* unreadable */ }
    let alive = false;
    if (Number.isInteger(pid)) { try { process.kill(pid, 0); alive = true; } catch { alive = false; } }
    if (alive) throw new Error("Another writer holds " + file + " (pid " + pid + ")");
    await fs.rm(file, { force: true });
    await fs.writeFile(file, payload, { flag: "wx" });
  }
  return async () => { await fs.rm(file, { force: true }).catch(() => {}); };
}

function mulberry(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ s >>> 15, s | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

module.exports = {
  PORT, DUEL_QUERY, SESSION_KEY, OFFICIAL_KEY, OFFICIAL_KEY_RE, STAGES, BOSS_TITLES,
  CANDIDATE_STAGES, CANDIDATE_KINDS, ALL_CANDIDATE_KINDS, PRESERVED_KINDS,
  SOURCE_FILES, SELF_FILES, BUILDS, STRATEGIES,
  runKey, sanitize, expandPlan, parseStages, parseWaves, parseIntCsv, parseBoundedInt,
  aggregateSeen, classifyCoverage, classifyOutcome, deriveBossPresence,
  OBSERVATION_INTERVAL_SECONDS, OBSERVATION_LIMIT, makeObservationSample,
  createObservationRecorder, summarizeObservationSeries,
  hazardRisk, zoneRisk, chooseAction,
  segmentHitsBox, segmentBlocked, clearanceAt, distToBox, mergedZones, effectiveRange,
  PLAYER_RADIUS, DASH_DISTANCE, CONTACT_DASH_DIST, CONTACT_PROXIMITY_DIST,
  isValidResult, decideResume, summarize, atomicWriteJson, hashFiles, acquireLock, mulberry
};
