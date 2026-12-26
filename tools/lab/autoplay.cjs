"use strict";

const fs = require("node:fs/promises");
const { createHash } = require("node:crypto");
const path = require("node:path");
const { setTimeout: sleep } = require("node:timers/promises");
const { parseArgs } = require("node:util");
const { chromium } = require("playwright");
const startPreview = require("./preview.cjs");
const { createPolicy, presets } = require("./autoplay-policy.cjs");
const { createV2, createV2Gems, createV11 } = require("./autoplay-v2.cjs");
const { createA6 } = require("./autoplay-a6.cjs");
const { createBatchState, runKey, checkpoints: batchCheckpoints } = require("./batch-state.cjs");
const { analyzePixels, evaluateControls, worldRoi } = require("./screen-health.cjs");
const stages = require("../../docs/STAGE_PATHS.json").stages.map(stage => stage.id);
const replaySources = ["index.html", "js/game.js", "js/config.js", "js/world.js", "js/stage-route-layouts.js",
  "js/game-combat-math.js", "js/game-skill-expansion.js", "js/game-delivery-rules.js", "js/dev-mode.js", "js/card-delivery-bridge.js", "docs/ASSET_INVENTORY.json",
  "tools/lab/autoplay-policy.cjs", "tools/lab/autoplay-v2.cjs", "tools/lab/autoplay-a6.cjs", "tools/lab/screen-health.cjs", "tools/lab/autoplay.cjs"];
// M6-AWAY-3H A2/A2R: exact HTTP loopback:8892-only S1/S2 HD lane. The matching
// DEV gate is js/dev-mode.js isHdAutoplay (5 params:
// dev/deliveryTrial/autoplay/hd2d/stage); a mistyped env port is rejected
// before any page loads, so an invalid route is never playable here.
const HD_AUTO_PORT = 8892;
const HD_AUTO_VERSIONS = Object.freeze({ "night-town": "v06", "rain-port": "v07" });
const HD_TEXTURE_BUDGET = 96 * 1024 * 1024;
const HD_SCREEN_CADENCE_SECONDS = 10;

// B-phase lab-only response overlays. Production js/config.js stays untouched.
const portHpExperiments = {
  "v1-port-core-b1": [900, .8666666666666667], // 3:00 93.3%, 4:00 86.7%
  "v1-port-core-b2": [800, .85] // 3:00 92.5%, 4:00 85%
};
function portHpExperimentSource(source, variant) {
  const [slope, floor] = portHpExperiments[variant];
  const original = /if \(t <= 240\) return 1 - \(t - 120\) \/ 1200;\r?\n    if \(t <= 360\) return \.9;\r?\n    return Math\.min\(\.95, \.9 \+ \(t - 360\) \/ 2400\);/g;
  if ([...source.matchAll(original)].length !== 1) throw new Error("Rain-port HP overlay source mismatch");
  return source.replace(original, () => [
    "if (t <= 240) return 1 - (t - 120) / " + slope + ";",
    "    if (t <= 360) return " + floor + ";",
    "    return Math.min(.95, " + floor + " + (t - 360) * (.95 - " + floor + ") / 120);"
  ].join("\n"));
}

// D-phase: only rain-port Normal wave 4 HP; keep the game source on disk unchanged.
const portFinalBossExperiments = {
  "v1-port-core-d0": 1,
  "v1-port-core-d1": 1.25,
  "v1-port-core-d2": 1.5
};
function portFinalBossExperimentSource(source, variant) {
  const original = "const harborNormalBossHps = [300, 650, 900, 1400];";
  if (source.split(original).length !== 2) throw new Error("Rain-port final boss overlay source mismatch");
  const hp = Math.round(1400 * portFinalBossExperiments[variant]);
  return source.replace(original, "const harborNormalBossHps = [300, 650, 900, " + hp + "];");
}

const options = {
  stage: { type: "string", default: "1" },
  seed: { type: "string", default: "1201" },
  runs: { type: "string", default: "1" },
  jobs: { type: "string", default: "1" },
  strategy: { type: "string", default: "expert" },
  variant: { type: "string", default: "v1" },
  config: { type: "string" },
  headed: { type: "boolean" },
  hd: { type: "boolean" },
  smoke: { type: "boolean" },
  "boss-mechanics": { type: "boolean" },
  ordered: { type: "boolean" },
  resume: { type: "boolean" },
  quiet: { type: "boolean" },
  screenshots: { type: "boolean" },
  "timeout-seconds": { type: "string" },
  "game-seconds": { type: "string" },
  out: { type: "string" },
  help: { type: "boolean" }
};

function browserSetup(seed) {
  // Seed the page, including existing game collaborators. Keep native rAF,
  // the game clock and every combat/scoring function untouched.
  let s = seed >>> 0;
  Math.random = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ s >>> 15, s | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const perf = window.__autoplayPerf = { active: false, count: 0, total: 0, peak: 0, histogram: Array(201).fill(0), loaf: 0, loafMax: 0 };
  if (window.PerformanceObserver?.supportedEntryTypes?.includes("long-animation-frame")) {
    const observer = new PerformanceObserver(list => {
      if (!perf.active) return;
      for (const { duration } of list.getEntries()) {
        perf.loaf++;
        perf.loafMax = Math.max(perf.loafMax, duration);
      }
    });
    observer.observe({ type: "long-animation-frame" });
  }
  let previous;
  function measure(now) {
    if (previous !== undefined && perf.active && !document.hidden) {
      const delta = now - previous;
      perf.count++;
      perf.total += delta;
      perf.peak = Math.max(perf.peak, delta);
      perf.histogram[Math.min(200, Math.floor(delta))]++;
    }
    previous = now;
    requestAnimationFrame(measure);
  }
  requestAnimationFrame(measure);
}

function integer(value, name, min, max) {
  if (!/^\d+$/.test(value) || Number(value) < min || Number(value) > max) throw new Error("Invalid --" + name);
  return Number(value);
}

function validateConfig(config) {
  for (const key of Object.keys(config)) {
    if (!Object.hasOwn(presets.expert, key)) throw new Error("Unknown strategy setting " + key);
  }
  for (const [key, [min, max]] of Object.entries({
    accuracy: [0, 1], learnedBonus: [0, 1], reactionMs: [35, 400], caution: [.2, 3], deliveryOil: [0, 1]
  })) {
    if (!Number.isFinite(config[key]) || config[key] < min || config[key] > max) throw new Error("Invalid strategy setting " + key);
  }
  if (typeof config.reserveDash !== "boolean") throw new Error("Invalid reserveDash");
  return config;
}

function planRun(args) {
  const requested = args.stage === "all" ? stages : args.stage.split(",").map(stage => /^\d+$/.test(stage) ? stages[Number(stage) - 1] : stage);
  if (requested.some(stage => !stages.includes(stage)) || new Set(requested).size !== requested.length) throw new Error("Invalid or duplicate --stage");
  const seed = integer(args.seed, "seed", 0, 0xffffffff);
  const runs = integer(args.runs, "runs", 1, 100);
  const groups = { "v072-d-boss": ["v1-port-core-d0","v1-port-core-d1","v1-port-core-d2"], "v072-b-hp": ["v1-port-core","v1-port-core-b1","v1-port-core-b2"], "v072-strategies": ["v1","v2","v1-port-core"], both: ["v1","v2"], a5: ["v1","v1.1"], "a6-kyoto": ["v1","v1-range","v1-retreat","v1-build"],
    "a6-core": ["v1","v1-retreat","v1-build","v1-core"], "a6-kyoto-recheck": ["v1","v1-retreat","v1-build"], "a6-ferry": ["v1","v1-gems"] };
  const variants = Object.hasOwn(groups, args.variant) ? groups[args.variant] : [args.variant];
  if (variants.some(v => !["v1","v1.1","v2","v2-gems","v1-range","v1-retreat","v1-build","v1-gems","v1-core","v1-port-core",...Object.keys(portHpExperiments),...Object.keys(portFinalBossExperiments)].includes(v))) throw new Error("Invalid --variant");
  // Interleave stages for a partial batch to cover the full stage panel.
  return Array.from({ length: runs }, (_, index) =>
    requested.flatMap(stage => variants.map(variant => ({ stage, seed: (seed + index) >>> 0, index, variant, paired: variants.length > 1 })))).flat();
}

const rounded = value => Number(value.toFixed(3));
function summarizePerf(perf, heap) {
  if (!perf?.count) return null;
  let cumulative = 0;
  const p95 = perf.histogram.findIndex(count => (cumulative += count) >= .95 * perf.count);
  return {
    fps: rounded(perf.count * 1000 / perf.total), meanFrameMs: rounded(perf.total / perf.count),
    p95FrameMsBucket: p95, maxFrameMs: rounded(perf.peak), frames: perf.count,
    longAnimationFrames: perf.loaf, maxLongAnimationFrameMs: rounded(perf.loafMax), jsHeapBytes: heap
  };
}

function summarizeStage(rows) {
  const wins = rows.filter(row => row.outcome === "won").length;
  const builds = {};
  const mutationFrequency = {};
  for (const row of rows) {
    const active = Object.entries(row.weaponLevels || {}).filter(([, rank]) => rank > 0)
      .map(([id, rank]) => id + ":" + rank).sort().join(", ");
    if (active) builds[active] = (builds[active] || 0) + 1;
    for (const mutation of row.build?.mutations || []) {
      mutationFrequency[mutation] = (mutationFrequency[mutation] || 0) + 1;
    }
  }
  return { runs: rows.length, wins, winRate: wins / rows.length,
    smokePasses: rows.filter(row => row.outcome === "smoke-pass").length, builds, mutationFrequency };
}

const officialKeys = /^(?:yokai-delivery-(?:v1|cards-v1)(?::|$)|yokai\.overworld\.lastNode$)/;
async function play(browser, origin, output, config, task, args, maxSeconds, sources, batch) {
  const dir = path.join(output, runKey(task));
  await fs.mkdir(dir);
  const hdVersion = args.hd ? HD_AUTO_VERSIONS[task.stage] : null;
  if (args.hd && !hdVersion) throw new Error("HD AutoPlay lane supports only S1/S2: " + task.stage);
  // hasTouch selects the coarse-pointer touch budget in the shared renderer
  // (96 MiB); keyboard input below is unchanged.
  const context = await browser.newContext({ viewport: args.headed ? { width: 1280, height: 800 } : { width: 960, height: 640 },
    deviceScaleFactor: 1, locale: "zh-TW", serviceWorkers: "block", ...(args.hd ? { hasTouch: true } : {}) });
  const errors = [], operations = [], checkpoints = [], images = [];
  const problems = new Set();
  const trackError = error => problems.add(String(error).slice(0, 1500));
  const hpVariant = Object.hasOwn(portHpExperiments, task.variant);
  const hpSource = hpVariant ? portHpExperimentSource(await fs.readFile("js/config.js", "utf8"), task.variant) : null;
  const bossVariant = Object.hasOwn(portFinalBossExperiments, task.variant);
  const bossSource = bossVariant ? portFinalBossExperimentSource(await fs.readFile("js/game.js", "utf8"), task.variant) : null;
  let bossOverlayServed = 0;
  if ((hpVariant || bossVariant) && task.stage !== "rain-port") throw new Error("Rain-port HP experiment requires stage 2");
  const policy = task.variant.startsWith("v1-") ? createA6(task.seed, config, hpVariant || bossVariant ? "v1-port-core" : task.variant) :
    { v1: createPolicy, "v1.1": createV11, v2: createV2, "v2-gems": createV2Gems }[task.variant](task.seed, config);
  let page, snapshot, outcome = "error", cause = null, perf = null, keys = [], tail = [];
  let lastClock = null, clockChange = 0, dashes = 0, dashObserved = false, startPoint = null, displacement = 0, lastStatus = 0;
  let firstLv5 = null, exploration = null;
  let progress = null;
  const lateWindow = [], pace = [], diagnosis = [], growth = [];
  const bossMechanicsEvidence = args["boss-mechanics"] ? {
    requested: true, gateInPage: null, labGateInPage: null, modules: null,
    hazardKindsSeen: [], candidateHazardsSeen: 0, candidateKindsAsserted: false,
    candidateVerified: false, finalBossSeen: false, finalBossHazardsSeen: 0,
    candidateCasts: 0, candidateContacts: 0, candidateOilHits: 0,
    shieldBlocked: 0, invulnerableBlocked: 0, blockedNoDamage: 0, oilDamage: 0,
    labSeen: null
  } : null;
  const bossMechanicsAllowedKinds = {
    "sakura-pass": ["tenguSweep", "tenguCombo", "tenguPhantom", "tenguStorm", "tenguDash"],
    "bamboo-maze": ["bambooDemonDraft"],
    "hyakki-kyoto": ["shutenDraft"],
    "snow-temple": ["snowTemple"],
    "spirit-ferry": ["ferrySweep", "ferryGuide", "ferryRise", "ferryLantern", "ferryPull", "ferryCrossing"],
    "yomi": ["yomiCore"]
  };
  let lastTrace = -Infinity, lastDetail = -Infinity;
  const hdTelemetry = [];
  const screenHealth = args.hd ? {
    cadenceSeconds: HD_SCREEN_CADENCE_SECONDS, sampleSize: [48, 32], controls: evaluateControls(), samples: [],
    limitations: "48x32 in-memory downsample of the mounted #hd2d-world centre ROI only (no screenshot files, HUD excluded by ROI); detects sustained black/blank world frames only, not layout/text/art correctness or iPad rendering"
  } : null;
  let lastHealthWall = -Infinity, lastHdProbeWall = -Infinity;
  const start = performance.now();
  const wall = () => rounded((performance.now() - start) / 1000);
  async function screenshot(event) {
    if (!args.screenshots) return;
    try {
      const file = event + ".png";
      await page.screenshot({ path: path.join(dir, file), timeout: 5000 });
      images.push(file);
    } catch (error) { errors.push("Screenshot " + event + ": " + error.message); }
  }
  async function setKeys(next) {
    for (const key of keys) if (!next.includes(key)) await page.keyboard.up(key);
    for (const key of next) if (!keys.includes(key)) await page.keyboard.down(key);
    keys = next;
  }
  async function sample() {
    let timer;
    try {
      return await Promise.race([
        page.evaluate(() => window.YOKAI_AUTOPLAY?.snapshot(false)),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("Telemetry read exceeded 12 seconds")), 12_000); })
      ]);
    } finally { clearTimeout(timer); }
  }
  async function hdProbe(label) {
    const probe = await page.evaluate((labelText) => {
      const summary = window.HD2D_V04R?.summary?.() || null;
      const counters = summary?.lastCounters || {};
      return {
        label: labelText, backend: summary?.backend ?? null, requested: summary?.requested ?? null,
        phase: summary?.phase ?? null, samples: counters.glAttrs?.samples ?? null,
        msaaOff: counters.glAttrs?.msaaOff ?? null, antialias: counters.glAttrs?.antialias ?? null,
        textureBudget: counters.textureBudget ?? summary?.gpu?.textureBudget ?? null,
        textureBytes: counters.textureBytes ?? null,
        sessionKey: window.DEV_MODE?.sessionKey?.(location) ?? null,
        hd2dLabVersion: window.DEV_MODE?.hd2dLabVersion?.(location) ?? null,
        hdAutoplayStage: window.DEV_MODE?.isHdAutoplay?.(location) ?? null,
        protocol: location.protocol, port: location.port, hostname: location.hostname,
        cardKey: window.CARD_DELIVERY?.cardKey?.(location) ?? null,
        coarsePointer: typeof matchMedia === "function" ? matchMedia("(any-pointer: coarse)").matches : null
      };
    }, label);
    probe.expectedVersion = hdVersion;
    probe.expectedSessionKey = "yokai-delivery-dev-hdautoplay-" + task.stage + "-v1";
    probe.expectedCardKey = "yokai-delivery-dev-hdautoplay-" + task.stage + "-cards-v1";
    probe.ok = probe.backend === "HD-2D" && probe.samples === 0 && probe.msaaOff === true &&
      probe.textureBudget === HD_TEXTURE_BUDGET && probe.sessionKey === probe.expectedSessionKey &&
      probe.cardKey === probe.expectedCardKey &&
      probe.protocol === "http:" && probe.port === String(HD_AUTO_PORT) &&
      ["127.0.0.1", "localhost", "::1"].includes(probe.hostname) &&
      probe.hdAutoplayStage === task.stage && probe.hd2dLabVersion === hdVersion;
    hdTelemetry.push(probe);
    lastHdProbeWall = wall();
    return probe;
  }
  async function sampleScreen(label, elapsedValue) {
    // A2R: sample only the game world. Confirm the real #hd2d-world canvas is
    // actually mounted/visible, then screenshot just its centre ROI (HUD at
    // the edges/corners is excluded by construction; no UI state is changed).
    // In-memory buffer only (no path): no screenshot file is written for HD.
    const worldMount = await page.evaluate(() => {
      const el = document.getElementById("hd2d-world");
      if (!el) return { mounted: false, reason: "missing", tag: null, rect: null };
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      const mounted = el.isConnected && !el.hidden && style.display !== "none" &&
        style.visibility !== "hidden" && Number(style.opacity) > 0 &&
        rect.width >= 200 && rect.height >= 150 && rect.x < innerWidth && rect.y < innerHeight &&
        rect.x + rect.width > 0 && rect.y + rect.height > 0;
      return { mounted, reason: mounted ? null : "not-mounted-or-not-visible", tag: el.tagName,
        hidden: !!el.hidden, display: style.display, visibility: style.visibility, opacity: style.opacity,
        rect: [rect.x, rect.y, rect.width, rect.height].map(value => Math.round(value)) };
    });
    if (!worldMount.mounted) {
      const sampleRow = { label, elapsed: rounded(elapsedValue), wall: wall(), pass: false,
        reasons: ["hd2d-world-not-mounted"], worldMount, roiClip: null,
        visibleControl: { canvasVisible: false, worldMounted: false } };
      screenHealth.samples.push(sampleRow);
      lastHealthWall = wall();
      return sampleRow;
    }
    const [rx, ry, rw, rh] = worldMount.rect;
    const roiClip = worldRoi({ x: rx, y: ry, width: rw, height: rh });
    const shot = await page.screenshot({ clip: roiClip, timeout: 5000 });
    const sharp = require("sharp");
    const { data, info } = await sharp(shot).resize(48, 32, { fit: "fill" }).raw().toBuffer({ resolveWithObject: true });
    const analysis = analyzePixels(data, info.width, info.height, info.channels);
    const visibleControl = { canvasVisible: true, worldMounted: true, worldRect: worldMount.rect,
      worldTag: worldMount.tag, roiClip };
    const sampleRow = { label, elapsed: rounded(elapsedValue), wall: wall(), ...analysis, worldMount, roiClip, visibleControl,
      pass: analysis.pass === true };
    screenHealth.samples.push(sampleRow);
    lastHealthWall = wall();
    return sampleRow;
  }
  try {
    await context.addInitScript(browserSetup, task.seed);
    await context.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin === origin && hpSource !== null && url.pathname === "/js/config.js")
        return route.fulfill({ contentType: "application/javascript; charset=utf-8", body: hpSource });
      if (url.origin === origin && bossSource !== null && url.pathname === "/js/game.js") {
        bossOverlayServed++;
        return route.fulfill({ contentType: "application/javascript; charset=utf-8", body: bossSource });
      }
      if (url.origin === origin) return route.continue();
      if (url.hostname === "fonts.googleapis.com") return route.fulfill({ contentType: "text/css", body: "" });
      return route.abort("blockedbyclient");
    });
    page = await context.newPage();
    page.on("pageerror", error => trackError(error.stack || error.message));
    page.on("console", message => { if (message.type() === "error") trackError(message.text() + " " + message.location().url); });
    page.on("response", response => { if (response.status() >= 400 && response.url().startsWith(origin)) trackError(response.status() + " " + response.url()); });
    page.on("requestfailed", request => {
      const { errorText } = request.failure() || {};
      if (request.url().startsWith(origin) && errorText !== "net::ERR_ABORTED") trackError(errorText + " " + request.url());
    });
    await page.goto(origin + "/?dev=1&deliveryTrial=1&autoplay=1&stage=" + task.stage +
      (args.hd ? "&hd2d=" + hdVersion : "") +
      (args["boss-mechanics"] ? "&bossMechanics=1" : ""), { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => !!window.YOKAI_AUTOPLAY, { timeout: 15_000 });
    if (bossMechanicsEvidence) {
      const probe = await page.evaluate(() => ({
        gate: window.DEV_MODE?.bossMechanicsEnabled?.(location) === true,
        modules: window.BOSS_MECHANICS?.modulesLoaded?.() || null,
        labGate: window.BOSS_MECHANICS_LAB?.gate === true
      }));
      bossMechanicsEvidence.gateInPage = probe.gate;
      bossMechanicsEvidence.modules = probe.modules;
      bossMechanicsEvidence.labGateInPage = probe.labGate;
      if (!probe.gate || !probe.labGate || !probe.modules || !Object.values(probe.modules).every(Boolean))
        throw new Error("boss-mechanics gate/modules not active in page");
    }
    if (bossVariant && bossOverlayServed !== 1) throw new Error("Expected exactly one final-boss overlay response");
    const picker = page.locator("#dev-stage-picker");
    await picker.getByRole("button", { name: "開發選關" }).click();
    await picker.getByRole("combobox").selectOption(task.stage);
    await picker.getByRole("button", { name: "直接進關" }).click();
    operations.push({ t: 0, wall: wall(), press: "dev-stage-picker", stage: task.stage });
    if (args.hd) {
      if (!screenHealth.controls.ok) throw new Error("HD screen-health controls failed: " + JSON.stringify(screenHealth.controls));
      await page.waitForFunction(() => window.HD2D_V04R?.summary?.()?.backend === "HD-2D", null, { timeout: 45_000 });
      const entered = await hdProbe("entered");
      if (!entered.ok) throw new Error("HD AutoPlay telemetry gate failed at entered: " + JSON.stringify(entered));
    }
    let lastOperation = "";
    let nextCheckpoint = 20;
    let lastBossCount = 0, lastBossKilled = 0;
    while (wall() < maxSeconds) {
      const tick = performance.now();
      snapshot = await sample();
      if (!snapshot?.standardRun || snapshot.stage !== task.stage) throw new Error("Expected isolated standard run for " + task.stage);
      const { state, player, elapsed, stats } = snapshot;
      if (args.hd && state === "play" && snapshot.ready && elapsed >= 3) {
        if (wall() - lastHealthWall >= HD_SCREEN_CADENCE_SECONDS) {
          const healthRow = await sampleScreen("periodic", elapsed);
          if (!healthRow.pass) { outcome = "error"; cause = "screen-health-failed"; break; }
        }
        if (wall() - lastHdProbeWall >= 60) {
          const periodic = await hdProbe("periodic");
          if (!periodic.ok) { outcome = "error"; cause = "hd-telemetry-gate-failed"; break; }
        }
      }
      if (bossMechanicsEvidence) {
        if (Array.isArray(snapshot.enemies) && snapshot.enemies.some(e => e.type === "boss" && e.final))
          bossMechanicsEvidence.finalBossSeen = true;
        if (Array.isArray(snapshot.hazards)) {
          for (const hz of snapshot.hazards) {
            // Verification is by final-boss ownership: a shipped (non-
            // candidate) hazard from the final boss while the gate is on
            // is a routing failure, never a pass. Short samples that never
            // reach the final boss simply leave the flags false.
            if (hz.final) {
              bossMechanicsEvidence.finalBossHazardsSeen++;
              if (!hz.candidate)
                throw new Error("final boss hazard without candidate mark while boss-mechanics on: " + hz.kind + " (" + task.stage + ")");
            }
            if (!hz.candidate) continue;
            bossMechanicsEvidence.candidateHazardsSeen++;
            if (!bossMechanicsEvidence.hazardKindsSeen.includes(hz.kind)) bossMechanicsEvidence.hazardKindsSeen.push(hz.kind);
            if (!bossMechanicsAllowedKinds[task.stage]?.includes(hz.kind)) {
              bossMechanicsEvidence.candidateKindsAsserted = false;
              throw new Error("non-candidate hazard kind while boss-mechanics on: " + hz.kind + " (" + task.stage + ")");
            }
            bossMechanicsEvidence.candidateKindsAsserted = true;
          }
        }
      }
      if (firstLv5 === null && Object.values(snapshot.weaponLevels).some(rank => rank >= 5)) firstLv5 = rounded(elapsed);
      if (player && Number.isFinite(player.x) && Number.isFinite(player.y)) {
        if (!exploration) exploration = {minX:player.x,maxX:player.x,minY:player.y,maxY:player.y};
        exploration.minX = Math.min(exploration.minX,player.x); exploration.maxX = Math.max(exploration.maxX,player.x);
        exploration.minY = Math.min(exploration.minY,player.y); exploration.maxY = Math.max(exploration.maxY,player.y);
      }
      if (stats.gems && elapsed >= (growth.at(-1)?.elapsed ?? -1) + 1) {
        growth.push({ elapsed, oil: snapshot.oil, gemsXP: stats.gems.xp, hits: stats.hitCount, skills: stats.skills });
      }
      if (elapsed >= nextCheckpoint && nextCheckpoint % 60 === 0) {
        const { gems, combat, rally, xpSpent, inMudTime } = stats;
        checkpoints.push({ target: nextCheckpoint, elapsed: rounded(elapsed), wall: wall(), oil: rounded(snapshot.oil),
          level: snapshot.level, xp: snapshot.xp, xpSpent, weaponLevels: snapshot.weaponLevels, delivered: snapshot.delivered,
          gems, combat, rally, inMudTime, position: player, bosses: snapshot.enemies.filter(e => e.required) });
        nextCheckpoint += 20;
      }
      if (wall() - lastDetail >= 1) { batch.active(task, snapshot); lastDetail = wall(); }
      if (snapshot.frameError || problems.size) { outcome = "error"; cause = "browser-error"; break; }
      if (state === "won") { outcome = "won"; break; }
      if (state === "lost") { outcome = "died"; cause = stats.death?.reason; break; }
      if (batch.stopping) { outcome = "stopped"; cause = "operator stop"; break; }
      if (args.sampleGameSeconds && elapsed >= args.sampleGameSeconds) { outcome = "sample-complete"; break; }
      if (state === "play" && snapshot.ready) {
        if (!startPoint) {
          startPoint = player;
          await page.evaluate(() => { window.__autoplayPerf.active = true; });
        }
        displacement = Math.max(displacement, Math.hypot(player.x - startPoint.x, player.y - startPoint.y));
        dashObserved ||= snapshot.dashT > 0;
      }
      if (args.smoke && elapsed >= 26 && displacement > 110 && dashObserved && snapshot.delivered > 0 && snapshot.level > 1) {
        outcome = "smoke-pass";
        break;
      }
      const clock = state + ":" + elapsed.toFixed(2);
      if (clock !== lastClock) { lastClock = clock; clockChange = wall(); }
      if (wall() - clockChange > 34) { outcome = "stuck"; cause = "state/time unchanged: " + clock; break; }
      if (elapsed >= nextCheckpoint) {
        checkpoints.push({ elapsed: rounded(elapsed), wall: wall(), oil: rounded(snapshot.oil), level: snapshot.level,
          delivered: snapshot.delivered, score: snapshot.score, position: player, bosses: snapshot.enemies.filter(e => e.type === "boss") });
        nextCheckpoint += 20;
      }
      const killed = stats.bosses.filter(boss => boss.defeatedAt !== null).length;
      if (stats.bosses.length !== lastBossCount || killed !== lastBossKilled || wall() - lastStatus >= 75) {
        if (stats.bosses.length > lastBossCount && task.index === 0 && (lastBossCount === 0 || stats.bosses.at(-1).final)) {
          await screenshot("boss-" + stats.bosses.at(-1).wave);
        }
        lastBossCount = stats.bosses.length;
        lastBossKilled = killed;
        lastStatus = wall();
        if (!args.quiet) console.log(task.stage + "/" + task.seed + " t=" + Math.round(elapsed) + " oil=" + Math.round(snapshot.oil) +
          " Lv" + snapshot.level + " delivery=" + snapshot.delivered + " boss=" + killed + "/" + lastBossCount);
      }
      let action = policy.decide(snapshot);
      const traceClock = args.sampleGameSeconds ? elapsed : wall();
      if (state !== "victory" && state !== "lampout" && traceClock - lastTrace >= .48) {
        const near = snapshot.enemies.map(e => [e, Math.hypot(e.x - player.x, e.y - player.y)]).filter(([,d]) => d < 320);
        const terrain = snapshot.solids.filter(s => Math.hypot(Math.max(s.x0-player.x, player.x-s.x1, 0),
          Math.max(s.y0-player.y, player.y-s.y1, 0)) < 250);
        const sampleRow = { elapsed: rounded(elapsed), wall: wall(), position: player, oil: rounded(snapshot.oil), maxOil: snapshot.maxOil,
          reason: action.reason, keys: action.keys, dash: action.dash, level: snapshot.level, delivered: snapshot.delivered,
          weaponLevels: Object.fromEntries(Object.entries(snapshot.weaponLevels).filter(([,rank]) => rank > 0)),
          enemies100: near.filter(([,d]) => d < 100).length, enemies220: near.filter(([,d]) => d < 220).length,
          nearbyTypes: near.reduce((types, [e,d]) => { if (d < 220) types[e.type] = (types[e.type] || 0) + 1; return types; }, {}),
          terrain, bounds: snapshot.bounds, hazards: snapshot.hazards,
          job: snapshot.job && { word: snapshot.job.word, to: snapshot.job.to, reading: snapshot.job.reading, timeLeft: snapshot.job.timeLeft } };
        lateWindow.push(sampleRow);
        if (["hyakki-kyoto", "spirit-ferry"].includes(task.stage)) {
          const sectors = Array(8).fill(0);
          for (const [e, d] of near) {
            if (e.type === "boss" || d >= 150) continue;
            const angle = Math.atan2(e.y - player.y, e.x - player.x);
            sectors[(Math.round(angle / (Math.PI / 4)) + 8) % 8]++;
          }
          diagnosis.push({ elapsed: sampleRow.elapsed, wall: sampleRow.wall, position: player, keys: [...keys],
            state, reason: action.reason, oil: sampleRow.oil, enemies100: sampleRow.enemies100, enemies220: sampleRow.enemies220,
            sectors, movement: snapshot.stats.movement, bosses: snapshot.enemies.filter(e => e.required),
            reading: !!snapshot.job?.reading, delivered: snapshot.delivered, terrain, bounds: snapshot.bounds });
        }
        while (lateWindow[0].elapsed < elapsed - 31) lateWindow.shift();
        if (!pace.length || elapsed - pace.at(-1).elapsed >= 30) {
          pace.push({ elapsed: rounded(elapsed), level: snapshot.level, oil: rounded(snapshot.oil), delivered: snapshot.delivered,
            enemies220: sampleRow.enemies220, peakThreat100: sampleRow.enemies100 });
        }
        lastTrace = traceClock;
      }
      if (args.smoke && !dashObserved && displacement > 40 && action.keys.length && snapshot.dashCd <= 0) action = { ...action, dash: true };
      if (action.target && Math.hypot(player.x - action.target.x, player.y - action.target.y) > 85 && state === "play") {
        if (!progress || progress.reason !== action.reason || Math.hypot(player.x - progress.position.x, player.y - progress.position.y) > 32) {
          progress = { reason: action.reason, position: player, wall: wall() };
        } else if (wall() - progress.wall > 38) {
          outcome = "stuck";
          cause = "no movement toward " + action.reason + " in 38 seconds";
          break;
        }
      } else progress = null;
      await setKeys(action.keys);
      if (action.dash) {
        await page.keyboard.down("Space");
        await sleep(36);
        await page.keyboard.up("Space");
        dashes++;
      }
      if (action.press) await page.keyboard.press(action.press);
      const identity = [action.keys.join(""), action.dash, action.press, action.reason].join("|");
      if (lastOperation !== identity || action.dash || action.press) {
        operations.push({ t: rounded(elapsed), wall: wall(), keys: action.keys,
          ...(action.dash ? { dash: "Space" } : {}), ...(action.press ? { press: action.press } : {}), reason: action.reason });
        lastOperation = identity;
      }
      if (state !== "victory" && state !== "lampout") {
        if (tail.length >= 12) tail.shift();
        tail.push({ t: rounded(elapsed), wall: wall(), position: player, oil: rounded(snapshot.oil), reason: action.reason, target: action.target, job: snapshot.job && { to: snapshot.job.to, pads: snapshot.job.pads, index: snapshot.job.index } });
      }
      await sleep(Math.max(0, config.reactionMs - (performance.now() - tick)));
    }
    if (!cause && outcome === "error") {
      outcome = "timeout";
      cause = args.smoke ? "smoke criteria not met before wall timeout" : "wall timeout";
    }
    await setKeys([]);
    if (args.hd && hdTelemetry.length) {
      const finalProbe = await hdProbe("final").catch(error => ({ label: "final", ok: false, error: String(error.message || error) }));
      if (!finalProbe.ok && outcome !== "error") { outcome = "error"; cause = "hd-telemetry-gate-failed"; }
    }
    const storage = await page.evaluate(() => {
      window.__autoplayPerf.active = false;
      return Object.keys(localStorage);
    });
    if (storage.some(key => officialKeys.test(key))) {
      outcome = "error";
      cause = "official storage keys detected";
    }
    if (args.hd && outcome !== "error") {
      // A2R isolation proof: the generic DEV save/cards namespaces must not
      // appear at all; only the per-stage hdautoplay keys may be written.
      const genericDevKeys = storage.filter(key =>
        key === "yokai-delivery-dev-v1" || key.startsWith("yokai-delivery-dev-v1:") ||
        key === "yokai-delivery-dev-cards-v1" || key.startsWith("yokai-delivery-dev-cards-v1:"));
      if (genericDevKeys.length) {
        outcome = "error";
        cause = "hd generic DEV storage keys detected: " + genericDevKeys[0];
      }
    }
    task.storageKeys = storage.sort();
    if (snapshot) snapshot.stats = await page.evaluate(() => window.YOKAI_AUTOPLAY.snapshot().stats);
    const session = await context.newCDPSession(page);
    const heap = await session.send("Runtime.getHeapUsage").catch(() => null);
    await session.detach();
    perf = summarizePerf(await page.evaluate(() => window.__autoplayPerf), heap);
    if (bossMechanicsEvidence) {
      bossMechanicsEvidence.labSeen = await page.evaluate(() => window.BOSS_MECHANICS_LAB?.seen?.() ?? null).catch(() => null);
      const rows = Array.isArray(bossMechanicsEvidence.labSeen) ? bossMechanicsEvidence.labSeen : [];
      const sum = field => rows.reduce((total, row) => total + (Number(row?.[field]) || 0), 0);
      bossMechanicsEvidence.candidateCasts = sum("casts");
      bossMechanicsEvidence.candidateContacts = sum("contacts");
      bossMechanicsEvidence.candidateOilHits = sum("hits");
      bossMechanicsEvidence.shieldBlocked = sum("shieldBlocked");
      bossMechanicsEvidence.invulnerableBlocked = sum("invulnerableBlocked");
      bossMechanicsEvidence.blockedNoDamage = sum("blockedNoDamage");
      bossMechanicsEvidence.oilDamage = sum("oilDamage");
      const kindsAllowed = rows.every(row => bossMechanicsAllowedKinds[task.stage]?.includes(row.kind));
      // Verified only by an actual candidate cast event (lab seen), with
      // every observed kind inside the stage whitelist. Never having
      // reached the final boss leaves both flags false, honestly.
      bossMechanicsEvidence.candidateVerified = bossMechanicsEvidence.candidateCasts > 0 && kindsAllowed;
      if (bossMechanicsEvidence.candidateVerified) bossMechanicsEvidence.candidateKindsAsserted = true;
      if (!kindsAllowed) bossMechanicsEvidence.candidateKindsAsserted = false;
      if (bossMechanicsEvidence.finalBossSeen && bossMechanicsEvidence.candidateCasts === 0)
        bossMechanicsEvidence.candidateKindsAsserted = false;
    }
  } catch (error) {
    errors.push(error.stack || error.message);
    outcome = "error";
    cause = "runner-error";
  } finally {
    if (page && !["stopped", "sample-complete"].includes(outcome) && (outcome !== "won" || task.index === 0)) {
      if (outcome === "won" || outcome === "died") await sleep(500);
      await screenshot(outcome);
    }
    await context.close();
  }
  const stats = snapshot?.stats;
  const attempts = stats?.answers && Object.values(stats.answers.delivery).reduce((sum, count) => sum + count, 0);
  const bossAttempts = stats?.answers && stats.answers.boss.correct + stats.answers.boss.wrong;
  const result = { ...task, outcome, cause, wallSeconds: wall(), gameSeconds: snapshot?.elapsed,
    level: snapshot?.level, oil: snapshot?.oil, score: snapshot?.score, build: snapshot?.build,
    weaponLevels: snapshot?.weaponLevels, passives: snapshot?.passives, late: snapshot?.late,
    delivered: snapshot?.delivered, goal: snapshot?.goal, deliveryAccuracy: attempts ? stats.answers.delivery.correct / attempts : null,
    deliveryDistance: stats?.deliveryRoutes?.reduce((sum, row) => sum + row.distance, 0),
    bossQuizAccuracy: bossAttempts ? stats.answers.boss.correct / bossAttempts : null,
    strategy: args.strategy, benchmark: args.sampleGameSeconds || null,
    ...(bossVariant ? { finalBossHpMultiplier: portFinalBossExperiments[task.variant], finalBossBaseHp: Math.round(1400 * portFinalBossExperiments[task.variant]), bossOverlayServed } : {}),
    ...(bossMechanicsEvidence ? { bossMechanics: bossMechanicsEvidence } : {}),
    ...(args.hd ? { hd: { version: hdVersion, textureBudgetExpected: HD_TEXTURE_BUDGET, telemetry: hdTelemetry, screenHealth } } : {}),
    stats, perf, errors: [...problems, ...errors], images, displacement, firstLv5, exploration, dashCommands: dashes, dashObserved, checkpoints, tail,
    last30: lateWindow.filter(row => row.elapsed >= (snapshot?.elapsed ?? 0) - 30.01), pace, diagnosis, growth,
    artifacts: path.basename(dir) };
  await fs.writeFile(path.join(dir, "inputs.json"), JSON.stringify({ seed: task.seed, stage: task.stage, variant: task.variant, config, sources, operations, bossMechanics: !!args["boss-mechanics"], hd: !!args.hd }));
  await fs.writeFile(path.join(dir, "result.tmp"), JSON.stringify(result, null, 2));
  await fs.rename(path.join(dir, "result.tmp"), path.join(dir, "result.json"));
  if (!args.quiet || outcome === "error") console.log(task.stage + "/" + task.seed + " " + outcome + " game=" + Math.round(snapshot?.elapsed ?? 0) +
    "s Lv" + snapshot?.level + " delivery=" + snapshot?.delivered + " wall=" + result.wallSeconds + "s" + (cause ? " " + cause : ""));
  return result;
}

async function main() {
  const { values: args } = parseArgs({ options });
  if (args.help) {
    console.log("npm run lab:autoplay -- [--stage 1|all|2,3] [--seed 1201] [--runs 1] [--jobs 1] [--variant v1|v1.1|v2|v2-gems|both|a5] [--strategy beginner|normal|expert] [--config FILE] [--headed] [--hd] [--smoke] [--boss-mechanics] [--ordered] [--game-seconds N] [--timeout-seconds 1080] [--quiet] [--screenshots] [--out PATH] [--resume]");
    console.log("--hd: loopback-only S1/S2 HD-2D lane (jobs=1, no screenshot files); MSAA OFF + 96 MiB texture budget must be confirmed by per-run HD telemetry, otherwise the run errors without intervention.");
    console.log("A6 variants: v1-gems, v1-range, v1-retreat, v1-build, v1-core. Rain-port: v1-port-core. Paired groups: a6-ferry, a6-kyoto, a6-core, v072-strategies, v072-b-hp, v072-d-boss. v2-gems: LAB-only V2 with a boss-present short gem detour (pre-Lv5, healthy oil); V1/V2 unchanged.");
    return;
  }
  if (!Object.hasOwn(presets, args.strategy)) throw new Error("Unknown strategy " + args.strategy);
  const config = validateConfig({ ...presets[args.strategy], ...(args.config ? JSON.parse(await fs.readFile(args.config, "utf8")) : {}) });
  const tasks = planRun(args);
  args.sampleGameSeconds = args["game-seconds"] && integer(args["game-seconds"], "game-seconds", 5, 3000);
  if (args.smoke && args.sampleGameSeconds) throw new Error("Choose --smoke or --game-seconds");
  const maxSeconds = integer(args["timeout-seconds"] ?? (args.smoke ? "100" : "1080"), "timeout-seconds", 5, 3600);
  const jobs = integer(args.jobs, "jobs", 1, 16);
  if (args.headed && jobs !== 1) throw new Error("The headed mode accepts one bot at a time");
  if (args.hd) {
    if (tasks.some(task => !HD_AUTO_VERSIONS[task.stage])) throw new Error("HD AutoPlay lane supports only stage 1/2 (night-town, rain-port)");
    if (jobs !== 1) throw new Error("HD AutoPlay lane accepts one bot at a time (--jobs 1)");
    if (args.screenshots) throw new Error("HD AutoPlay lane writes no screenshot files; --screenshots is rejected");
    if (args["boss-mechanics"]) throw new Error("HD AutoPlay lane does not combine with --boss-mechanics (exact DEV route)");
    if (process.env.YOKAI_LAB_PORT !== undefined && String(process.env.YOKAI_LAB_PORT) !== String(HD_AUTO_PORT))
      throw new Error("HD AutoPlay lane requires the exact HTTP loopback port 8892; YOKAI_LAB_PORT=" + process.env.YOKAI_LAB_PORT + " is rejected");
  }
  const port = integer(process.env.YOKAI_LAB_PORT || (args.hd ? String(HD_AUTO_PORT) : "8792"), "port", 1024, 65535);
  if (args.hd && port !== HD_AUTO_PORT) throw new Error("HD AutoPlay lane requires the exact HTTP loopback port 8892");
  const origin = "http://127.0.0.1:" + port;
  const root = path.resolve("scratch/tool-lab-autoplay");
  if (args.resume && !args.out) throw new Error("--resume requires --out");
  const output = path.resolve(args.out || path.join(root, new Date().toISOString().replaceAll(":", "-")));
  if (!args.resume) {
    await fs.mkdir(path.dirname(output), { recursive: true });
    await fs.mkdir(output);
  }
  const sources = Object.fromEntries(await Promise.all(replaySources.map(async file =>
    [file, createHash("sha256").update(await fs.readFile(file)).digest("hex")])));
  const plan = { tasks, strategy: args.strategy, config, headed: !!args.headed, smoke: !!args.smoke, hd: !!args.hd, bossMechanics: !!args["boss-mechanics"],
    sampleGameSeconds: args.sampleGameSeconds ?? null, maxSeconds, sources, port,
    chrome: process.env.YOKAI_LAB_CHROME ?? null };
  if (!args.resume) await batchCheckpoints(output, plan, false);
  // Project-bounded TEMP for the HD browser profile, removed with the batch.
  const hdTempDir = args.hd ? path.resolve("scratch/tool-lab-autoplay-hd-temp") : null;
  if (hdTempDir) {
    await fs.mkdir(hdTempDir, { recursive: true });
    process.env.TEMP = hdTempDir;
    process.env.TMP = hdTempDir;
  }
  const stop = await startPreview({ projects: [{ use: { baseURL: origin } }] });
  let results;
  try {
    results = args.resume ? await batchCheckpoints(output, plan, true) : [];
    if (args.resume) await fs.unlink(path.join(output, "stop-request")).catch(error => {
      if (error.code !== "ENOENT") throw error;
    });
  } catch (error) {
    await stop();
    throw error;
  }
  const done = new Set(results.map(row => row.artifacts));
  const pending = tasks.filter(task => !done.has(runKey(task)));
  const startedAt = performance.now();
  const batch = createBatchState(output, { total: tasks.length, jobs, variant: args.variant, strategy: args.strategy });
  process.on("SIGINT", batch.requestStop);
  for (const row of results) batch.finish(row, row);
  let browserVersion = results.find(row => row.browserVersion)?.browserVersion;
  async function runGroup(group) {
    let index = 0;
    const settled = await Promise.allSettled(Array.from({ length: Math.min(group.length, jobs) }, async () => {
      const browser = await chromium.launch({
        headless: !args.headed,
        ...(process.env.YOKAI_LAB_CHROME ? { executablePath: process.env.YOKAI_LAB_CHROME } : { channel: "chrome" })
      });
      try {
        browserVersion = browser.version();
        while (index < group.length && !batch.stopping) {
          const task = group[index++];
          batch.active(task);
          const result = await play(browser, origin, output, config, { ...task, browserVersion }, args, maxSeconds, sources, batch);
          results.push(result);
          batch.finish(task, result);
        }
      } finally { await browser.close(); }
    }));
    const failures = settled.filter(row => row.status === "rejected");
    if (failures.length) throw new AggregateError(failures.map(row => row.reason), "AutoPlay worker failed");
  }
  let runError;
  try {
    if (args.ordered) {
      for (const stage of new Set(tasks.map(task => task.stage))) {
        if (batch.stopping) break;
        await runGroup(pending.filter(task => task.stage === stage));
      }
    } else await runGroup(pending);
  } catch (error) { runError = error; }
  finally {
    await stop();
    process.off("SIGINT", batch.requestStop);
    await batch.close(runError);
    if (hdTempDir) await fs.rm(hdTempDir, { recursive: true, force: true }).catch(() => {});
  }
  if (runError) throw runError;
  results.sort((a, b) => stages.indexOf(a.stage) - stages.indexOf(b.stage) || a.index - b.index);
  const totals = Object.fromEntries(["won", "died", "smoke-pass", "stuck", "timeout", "error", "stopped", "sample-complete"]
    .map(key => [key, results.filter(row => row.outcome === key).length]));
  const byStage = Object.fromEntries([...new Set(results.map(row => row.stage))].map(stage =>
    [stage, summarizeStage(results.filter(row => row.stage === stage))]));
  const rows = results.map(({ stage, seed, outcome, gameSeconds, level, delivered, perf, cause, artifacts }) =>
    "| " + [stage, "[" + seed + "](" + artifacts + "/result.json)", outcome, Math.round(gameSeconds || 0),
      level ?? "—", delivered ?? "—", perf?.fps ?? "—", cause || "—"].join(" | ") + " |");
  await fs.writeFile(path.join(output, "summary.json"), JSON.stringify({ schema: 2, mode: args.headed ? "headed" : "headless",
    browserVersion, jobs, planned: tasks.length, reused: done.size, wallSeconds: rounded((performance.now() - startedAt) / 1000),
    sampleGameSeconds: args.sampleGameSeconds || null, variant: args.variant, smoke: !!args.smoke, hd: !!args.hd, strategy: args.strategy, config, sources, totals, byStage,
    runs: results.map(({ stage, seed, variant, outcome, gameSeconds, wallSeconds, level, delivered, stats, errors, artifacts, perf, bossMechanics, hd, firstLv5, cause }) => ({
      stage, seed, variant, outcome, gameSeconds, wallSeconds, level, delivered, bosses: stats?.bosses, errors: errors.length, artifacts, perf,
      firstLv5: firstLv5 ?? null, cause: cause ?? null,
      ...(bossMechanics ? { bossMechanics } : {}),
      ...(hd ? { hd } : {})
    })) }, null, 2));
  await fs.writeFile(path.join(output, "report.md"), "# Yokai AutoPlay Lab\n\n" + (args.headed ? "顯示視窗" : "無頭 Chrome") +
    " " + browserVersion + " · " + args.strategy + " · " + jobs + " Bot\n\n" +
    "共 " + results.length + " 局，勝利 " + totals.won + "，死亡 " + totals.died + "，短測通過 " + totals["smoke-pass"] +
    "，卡死 " + totals.stuck + "，超時 " + totals.timeout + "，執行錯誤 " + totals.error + "。\n\n" +
    (args.hd ? "HD lane: loopback S1/S2 only, per-run HD-2D telemetry gate (MSAA OFF, 96 MiB), in-memory screen-health samples; sample-complete is not a victory.\n\n" : "") +
    "| 關卡 | Seed | 結果 | 遊戲秒數 | 等級 | 配送 | FPS | 原因 |\n" +
    "| --- | --- | --- | --- | --- | --- | --- | --- |\n" + rows.join("\n") + "\n");
  console.log(output, JSON.stringify(totals));
  if (results.some(row => row.errors.length || row.outcome === "error") ||
      args.smoke && totals["smoke-pass"] !== results.length ||
      args.sampleGameSeconds && totals["sample-complete"] !== results.length ||
      !args.smoke && !args.sampleGameSeconds && tasks.length === 1 && totals.won !== 1 && totals.stopped !== 1) process.exitCode = 1;
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
