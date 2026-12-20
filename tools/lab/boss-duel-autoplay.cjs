"use strict";
// Boss Duel AutoPlay (isolated, reusable): drives the existing dedicated
// duel route ?dev=1&bossLab=configure&bossMechanics=1&bossDuel=1 through its
// real UI (preset/stage/wave/HP/boss-move) with real keyboard input, reading
// only the game's existing DEV diagnostic window.BOSS_MECHANICS_LAB
// (world/seen/current). No game files are modified, no source overlays are
// served (except empty Google-Fonts CSS), no gameplay state is mutated:
// the bot only sends keyboard events. Separate browser context per run,
// service workers blocked, exact DEV gate + storage namespace verified,
// official saves never touched (fresh contexts; official-key detection is a
// global stop).
//
// Port is restricted to 8963 by design. Do not point this at other previews.
//
// Usage:
//   node boss-duel-autoplay.cjs --stage sakura-pass --wave 4 --boss-move tenguSweep \
//     --hp 100 --build no-shoes --seed 20261214 --seconds 45 --jobs 1 \
//     --out runs/probe-s3-sweep [--retry-check] [--screenshots] [--no-screenshots] [--quiet]
//   node boss-duel-autoplay.cjs --resume --out runs/probe-s3-sweep
//   --overlay is a legacy alias: BOSS_DUEL_TELEMETRY is integrated into
//     canonical js/game.js (exact allBossDuel gate only) and is required on
//     every run; no route interception and no scratch overlay file remain.
// Resume reruns only missing/invalid-once receipts; valid completed results
// are never rerun. Source-hash mismatch or gate mismatch stops the batch.

const fs = require("node:fs/promises");
const path = require("node:path");
const net = require("node:net");
const { setTimeout: sleep } = require("node:timers/promises");
const { parseArgs } = require("node:util");
const { randomUUID } = require("node:crypto");
const { chromium } = require("playwright");
const core = require("./boss-duel-core.cjs");

const ROOT = path.resolve(__dirname, "../..");
const startPreview = require(path.join(ROOT, "tools/lab/preview.cjs"));
const ORIGIN = "http://127.0.0.1:" + core.PORT;
const DUEL_URL = ORIGIN + "/" + core.DUEL_QUERY;

const options = {
  stage: { type: "string", default: "all" },
  wave: { type: "string", default: "all" },
  boss: { type: "string" },
  "boss-move": { type: "string" },
  hp: { type: "string", default: "100" },
  build: { type: "string", default: "no-shoes" },
  seed: { type: "string", default: "20261214" },
  runs: { type: "string", default: "1" },
  strategy: { type: "string", default: "orbit" },
  jobs: { type: "string", default: "1" },
  seconds: { type: "string", default: "60" },
  "timeout-seconds": { type: "string", default: "1800" },
  port: { type: "string", default: String(core.PORT) },
  out: { type: "string" },
  resume: { type: "boolean" },
  overlay: { type: "boolean" },
  "retry-check": { type: "boolean" },
  screenshots: { type: "boolean" },
  "no-screenshots": { type: "boolean" },
  quiet: { type: "boolean" },
  help: { type: "boolean" }
};

class GateMismatch extends Error {}
class GlobalStop extends Error {}

const rounded = v => (Number.isFinite(v) ? Number(v.toFixed(3)) : null);

async function hashAll() {
  const sources = await core.hashFiles(ROOT, core.SOURCE_FILES);
  const self = await core.hashFiles(__dirname, core.SELF_FILES.concat(["boss-duel-autoplay.cjs"]));
  return { ...sources, ...Object.fromEntries(Object.entries(self).map(([k, v]) => ["tools/lab/" + k, v])) };
}

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return Number(sorted[Math.floor(sorted.length / 2)].toFixed(3));
}

function portFree(port) {
  return new Promise(resolve => {
    const s = net.createServer();
    s.once("error", () => resolve(false));
    s.listen(port, "127.0.0.1", () => s.close(() => resolve(true)));
  });
}

// Single readonly observation: LAB world/seen/current + gate probes.
const OBSERVE = () => ({
  duel: window.DEV_MODE?.isAllBossDuel?.(location) === true,
  bmGate: window.DEV_MODE?.bossMechanicsEnabled?.(location) === true,
  sessionKey: window.DEV_MODE?.sessionKey?.(location) || null,
  labGate: window.BOSS_MECHANICS_LAB?.gate === true,
  modules: window.BOSS_MECHANICS?.modulesLoaded?.() || null,
  swController: navigator.serviceWorker?.controller?.scriptURL || null,
  world: window.BOSS_MECHANICS_LAB?.world?.() || null,
  seen: window.BOSS_MECHANICS_LAB?.seen?.() || null,
  current: window.BOSS_MECHANICS_LAB?.current?.() || null,
  resets: window.BOSS_MECHANICS_LAB?.resets?.() ?? null,
  duelTelemetry: (() => {
    const t = window.BOSS_DUEL_TELEMETRY;
    if (!t) return null;
    try {
      return {
        gate: t.gate === true, keys: Object.keys(t).sort(),
        frozen: Object.isFrozen(t), snapshot: t.snapshot?.() || null
      };
    } catch (e) { return { gate: false, keys: [], frozen: false, snapshot: null, error: String(e) }; }
  })()
});

function gatePassed(obs) {
  const base = obs && obs.duel === true && obs.bmGate === true &&
    obs.sessionKey === core.SESSION_KEY && obs.labGate === true &&
    obs.modules && Object.values(obs.modules).every(Boolean) && !obs.swController;
  if (!base) return false;
  // Integrated telemetry: the read-only BOSS_DUEL_TELEMETRY API must exist,
  // be frozen with exactly {gate,resets,snapshot}, and its snapshot must
  // report the duel gate. Any other shape = stop (never silently degrade).
  const t = obs.duelTelemetry;
  return !!t && t.gate === true && t.frozen === true &&
    JSON.stringify(t.keys) === JSON.stringify(["gate", "resets", "snapshot"]) &&
    !!t.snapshot && t.snapshot.gate === true;
}

async function play(browser, task, plan, ctx) {
  const key = core.runKey(task);
  const dir = path.join(ctx.output, key);
  await fs.mkdir(dir, { recursive: true });
  const startedAt = new Date().toISOString();
  const wallStart = performance.now();
  const wall = () => (performance.now() - wallStart) / 1000;
  const errors = [], operations = [], images = [];
  const problems = new Set();
  let context = null, page = null, keys = [];
  let outcome = "infra-error", infraCode = null;
  let gate = { duel: null, bmGate: null, sessionKey: null, labGate: null, modules: null, swController: null, allPassed: null };
  let entry = null, entryVerified = false, entered = false;
  let sawLostOrLampout = false, sawVictoryOrWon = false, bossDefeatedObserved = false;
  let lastSeenTotals = core.aggregateSeen(null);
  let hazardKindsObserved = [], candidateCurrentObserved = false;
  let bossMinHp = null, bossMaxHp = null, bossTitle = null;
  let entryElapsed = null, lastElapsed = null, lastPlayer = null, displacement = 0;
  let dashAttempts = 0, lastDashAt = -Infinity, retryVerified = null;
  let officialKeyDetected = false, storageKeys = [];
  let seenTimeline = []; // {tWall, casts, oilDamage} sparse, for death-cause association
  // Integrated duel telemetry (required; gate makes it null off-route).
  let duelFinal = null, duelEntryResets = null, duelSamples = 0;
  let sampleIntervals = [], lastSampleNow = null, prevDashT = 0, dashObserved = 0;
  let sawTerminal = false, terminalInfo = null;
  let encounterCompleteLast = null, bossSeenAlive = false, bossGoneObserved = false;
  // M4-09: schedule-level target-wave defeat from telemetry.schedule.
  let targetDefeatedLast = false, targetBossDefeatedObserved = false;
  // Final-snapshot presence derivation (P2-1): gone != defeated; see
  // core.deriveBossPresence. Mid-fight bossGoneObserved only feeds the
  // loop break / classifyOutcome corroboration, unchanged.
  let bossPresenceFinal = null;
  let duelHazardObservations = [];
  // M4 P1-1: bounded ~0.5s series from existing LAB world + duel telemetry.
  const observationRecorder = core.createObservationRecorder();
  let moveDistance = 0;
  const botState = { orbitDir: (task.seed % 2 ? 1 : -1), lastKeys: "" };
  let lastPos = null, stuckSince = null, contactHoldSince = null;

  const track = e => problems.add(String(e).slice(0, 1200));
  async function setKeys(next) {
    if (!page) return;
    for (const k of keys) if (!next.includes(k)) await page.keyboard.up(k).catch(() => {});
    for (const k of next) if (!keys.includes(k)) await page.keyboard.down(k).catch(() => {});
    keys = next;
  }
  async function releaseKeys() {
    if (!page) return;
    for (const k of keys) await page.keyboard.up(k).catch(() => {});
    keys = [];
  }
  async function observe() {
    return page.evaluate(OBSERVE);
  }

  try {
    context = await browser.newContext({
      viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1,
      locale: "zh-TW", serviceWorkers: "block"
    });
    await context.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin === ORIGIN) {
        // Canonical preview serves every file untouched (telemetry is
        // integrated in js/game.js); only external requests are stubbed.
        return route.continue();
      }
      if (url.hostname === "fonts.googleapis.com")
        return route.fulfill({ contentType: "text/css", body: "" });
      return route.abort("blockedbyclient");
    });
    page = await context.newPage();
    page.on("pageerror", e => track(e.stack || e.message));
    page.on("console", m => { if (m.type() === "error") track(m.text() + " " + (m.location()?.url || "")); });
    page.on("response", r => { if (r.status() >= 400 && r.url().startsWith(ORIGIN)) track(r.status() + " " + r.url()); });
    page.on("requestfailed", req => {
      const t = req.failure()?.errorText;
      if (req.url().startsWith(ORIGIN) && t !== "net::ERR_ABORTED") track(t + " " + req.url());
    });

    await page.goto(DUEL_URL, { waitUntil: "domcontentloaded", timeout: 30000 });
    const dialog = page.locator("#boss-lab-config");
    await dialog.waitFor({ state: "visible", timeout: 30000 });
    operations.push({ t: 0, wall: rounded(wall()), ui: "open-config" });

    // Exact gate verification before any configuration.
    const probe = await observe();
    gate = {
      duel: probe.duel, bmGate: probe.bmGate, sessionKey: probe.sessionKey,
      labGate: probe.labGate, modules: probe.modules,
      swController: probe.swController, allPassed: gatePassed(probe),
      duelTelemetry: probe.duelTelemetry
        ? { gate: probe.duelTelemetry.gate, keys: probe.duelTelemetry.keys, frozen: probe.duelTelemetry.frozen }
        : null
    };
    if (!gate.allPassed)
      throw new GateMismatch("DEV gate mismatch: " + JSON.stringify(gate));

    // --- actual UI configuration -------------------------------------------
    const presetSel = dialog.locator('select[aria-label="快速配置"]');
    await presetSel.selectOption(task.preset);
    operations.push({ t: 0, wall: rounded(wall()), ui: "preset", value: task.preset });
    const stageSel = dialog.locator('select[aria-label="關卡"]');
    await stageSel.selectOption(task.stage);
    operations.push({ t: 0, wall: rounded(wall()), ui: "stage", value: task.stage });
    const waveSel = dialog.locator('select[aria-label="Boss 波次"]');
    if (ctx.bossToken) {
      const labels = await waveSel.locator("option").evaluateAll(ns => ns.map(n => n.value + "|" + n.textContent));
      const hit = labels.find(l => l.split("|")[1].includes(ctx.bossToken));
      if (!hit) throw new Error("boss token not in wave options: " + ctx.bossToken + " [" + labels.join("; ") + "]");
      await waveSel.selectOption(hit.split("|")[0]);
    } else {
      await waveSel.selectOption(String(task.wave));
    }
    operations.push({ t: 0, wall: rounded(wall()), ui: "wave", value: task.wave, boss: task.boss });
    const hpInput = dialog.locator('input[aria-label="Boss 初始血量 %"]');
    await hpInput.fill(String(task.hp));
    operations.push({ t: 0, wall: rounded(wall()), ui: "bossHpPercent", value: task.hp });
    if (task.bossMove) {
      const moveSel = dialog.locator('select[aria-label="Boss 機制候選招式"]');
      const present = await moveSel.locator('option[value="' + task.bossMove + '"]').count();
      if (!present) throw new Error("boss-move option absent for " + task.stage + " w" + task.wave + ": " + task.bossMove);
      await moveSel.selectOption(task.bossMove);
      operations.push({ t: 0, wall: rounded(wall()), ui: "bossMove", value: task.bossMove });
    }
    await dialog.locator('button[type="submit"]').click();
    operations.push({ t: 0, wall: rounded(wall()), ui: "start-duel" });

    // Entry verification (same invariants as the 32-wave entry verifier,
    // plus title check against the plan's expected boss).
    await page.waitForFunction(({ stage, wave }) => {
      const w = window.BOSS_MECHANICS_LAB?.world?.();
      return w?.stage === stage && w.bosses?.length === 1 && w.bosses[0].index === wave - 1;
    }, { stage: task.stage, wave: task.wave }, { timeout: 18000 });
    await page.waitForTimeout(300);
    const entryObs = await observe();
    entry = entryObs.world;
    duelEntryResets = entryObs.duelTelemetry?.snapshot?.resets ?? null;
    if (entryObs.duelTelemetry?.snapshot) duelFinal = entryObs.duelTelemetry.snapshot;
    entered = true;
    observationRecorder.push({
      wallSeconds: wall(), timestamp: new Date().toISOString(),
      world: entry, telemetry: entryObs.duelTelemetry?.snapshot || null,
      expectedBossIndex: task.wave - 1
    }, { force: true });
    entryElapsed = entry?.elapsed ?? null;
    const b0 = entry?.bosses?.[0];
    bossTitle = b0?.title || null;
    bossMaxHp = b0?.max ?? null; bossMinHp = b0?.hp ?? null;
    entryVerified = !!(
      entry?.stage === task.stage && entry.state === "play" &&
      entry.bosses.length === 1 && entry.bosses[0].index === task.wave - 1 &&
      entry.bosses[0].final === (task.wave === 4) && entry.bosses[0].shield === false &&
      entry.nonBossEnemies === 0 && entry.orders === 0 && entry.deliveryActive === false &&
      (!bossTitle || bossTitle === task.boss)
    );
    operations.push({ t: 0, wall: rounded(wall()), ui: "entered", entryVerified, boss: b0 });
    if (!ctx.noScreenshots) {
      await page.screenshot({ path: path.join(dir, "entry.png"), timeout: 5000 }).then(() => images.push("entry.png")).catch(() => {});
    }
    if (!entryVerified) { infraCode = "entry-invariant-failed"; throw new Error("entry invariants failed: " + JSON.stringify(entry)); }

    // --- fight loop: real keyboard only ------------------------------------
    let lastOp = "";
    while (wall() < plan.options.seconds) {
      if (ctx.stopping()) { outcome = "stopped"; break; }
      if (ctx.globalStop) throw new GlobalStop(ctx.globalStopReason);
      const obs = await observe();
      const w = obs.world;
      if (!w) { infraCode = "no-world"; throw new Error("LAB world unavailable mid-fight"); }
      if (w.state === "lampout" || w.state === "lost") sawLostOrLampout = true;
      if (w.state === "victory" || w.state === "won") sawVictoryOrWon = true;
      // Duel telemetry (overlay): real terminal / encounter completeness /
      // dash sampling. "roam" only follows a victory sequence, and needs the
      // schedule-complete corroboration before it counts as victory evidence.
      const tel = obs.duelTelemetry?.snapshot || null;
      if (tel) {
        duelFinal = tel;
        duelSamples++;
        if (Number.isFinite(tel.timing?.now)) {
          if (lastSampleNow !== null) sampleIntervals.push(tel.timing.now - lastSampleNow);
          if (sampleIntervals.length > 300) sampleIntervals.splice(0, sampleIntervals.length - 300);
          lastSampleNow = tel.timing.now;
        }
        if (tel.encounterComplete !== null && tel.encounterComplete !== undefined)
          encounterCompleteLast = !!tel.encounterComplete;
        if (Array.isArray(tel.schedule?.defeated))
          targetDefeatedLast = tel.schedule.defeated.includes(task.wave - 1);
        if (tel.terminal) { sawTerminal = true; terminalInfo = tel.terminal; }
        const dashTNow = tel.player?.dashT || 0;
        if (dashTNow > 0 && prevDashT <= 0) dashObserved++;
        prevDashT = dashTNow;
        for (const bh of tel.bossHazards || []) {
          const h = bh.hazard;
          if (!h) continue;
          const sig = [h.kind, h.phase, h.owner, h.shapesKnown].join("|");
          if (!duelHazardObservations.some(o => o.sig === sig) && duelHazardObservations.length < 32)
            duelHazardObservations.push({
              sig, kind: h.kind, phase: h.phase, owner: h.owner, candidate: h.candidate,
              move: h.move, shapesKnown: h.shapesKnown, shapeSource: h.shapeSource,
              shapes: (h.shapes || []).slice(0, 3), title: bh.title, index: bh.index
            });
        }
      }
      if (w.state === "roam" && encounterCompleteLast && bossSeenAlive) sawVictoryOrWon = true;
      lastElapsed = w.elapsed ?? lastElapsed;
      if (w.player) {
        if (lastPos) moveDistance += Math.hypot(w.player.x - lastPos.x, w.player.y - lastPos.y);
        lastPos = w.player; lastPlayer = w.player;
      }
      const boss = w.bosses?.[0] || null;
      if (boss) {
        bossSeenAlive = true; bossGoneObserved = false;
        bossMinHp = Math.min(bossMinHp ?? Infinity, boss.hp);
        if (boss.hazard && !hazardKindsObserved.includes(boss.hazard)) hazardKindsObserved.push(boss.hazard);
      } else if (entered && bossSeenAlive) {
        // Boss gone is recorded only; it never ends the fight by itself (B v2).
        bossGoneObserved = true;
      }
      observationRecorder.push({
        wallSeconds: wall(), timestamp: new Date().toISOString(),
        world: w, telemetry: tel, expectedBossIndex: task.wave - 1
      });
      const seenTotals = core.aggregateSeen(obs.seen);
      if (seenTotals.casts !== lastSeenTotals.casts || seenTotals.oilDamage !== lastSeenTotals.oilDamage)
        seenTimeline.push({ t: rounded(wall()), casts: seenTotals.casts, oilDamage: rounded(seenTotals.oilDamage) });
      if (seenTimeline.length > 200) seenTimeline.splice(0, seenTimeline.length - 200);
      lastSeenTotals = seenTotals;
      const zones = (obs.current || []).flatMap(c => c.zones || []);
      if ((obs.current || []).length) candidateCurrentObserved = true;
      if (problems.size) { infraCode = "browser-error"; break; }
      if (sawLostOrLampout || sawVictoryOrWon || sawTerminal) break;
      if (bossGoneObserved && (encounterCompleteLast || targetDefeatedLast)) break;

      // Stuck detection: keys held but position barely moved -> flip orbit.
      // Telemetry enriches the same pure decision with real solids/bounds,
      // dash cooldown, oil/shield/inv, katana reach and shipped shapes.
      const telPlayer = tel?.player || {};
      const action = core.chooseAction(
        {
          player: w.player ? {
            ...w.player,
            oil: telPlayer.oil ?? undefined, maxOil: telPlayer.maxOil ?? undefined,
            inv: telPlayer.inv ?? undefined, shield: telPlayer.shield ?? undefined,
            dashCd: telPlayer.dashCd ?? undefined, dashT: telPlayer.dashT ?? undefined,
            dashReady: telPlayer.dashReady, speed: telPlayer.speed ?? undefined
          } : null,
          boss, zones,
          bossHazards: tel?.bossHazards || [],
          solidsNear: tel?.solidsNear || [], bounds: tel?.bounds || null,
          katana: telPlayer.katana || null,
          bossHazardKind: boss?.hazard || tel?.bossHazards?.find(h => h.hazard)?.hazard?.kind || null
        },
        task.strategy, botState);
      if (action.keys.length && lastPlayer && wall() - (stuckSince || wall()) > 1.6) {
        /* displacement checked below via moveDistance delta */
      }
      const beforeMove = moveDistance;
      await setKeys(action.keys);
      botState.lastKeys = action.keys.join("");
      if (action.dash && wall() - lastDashAt >= 0.9) {
        await page.keyboard.down("Space");
        await sleep(40);
        await page.keyboard.up("Space");
        dashAttempts++; lastDashAt = wall();
      }
      const identity = action.keys.join("") + "|" + action.reason;
      if (identity !== lastOp || action.dash) {
        operations.push({ t: rounded(lastElapsed), wall: rounded(wall()), keys: action.keys,
          ...(action.dash ? { dash: "Space" } : {}), reason: action.reason });
        lastOp = identity;
      }
      if (action.keys.length && lastPos) {
        if (stuckSince === null) stuckSince = wall();
        else if (wall() - stuckSince > 1.8 && moveDistance - beforeMove < 4) {
          botState.orbitDir *= -1; stuckSince = wall();
          operations.push({ t: rounded(lastElapsed), wall: rounded(wall()), note: "stuck-flip-orbit" });
        }
      } else stuckSince = null;
      // Contact hold (P1-1): empty keys while inside the boss pressure
      // radius can never trigger the stuck-flip above. Flip the orbit
      // tangent after a sustained hold so the next decision re-aims; the
      // core still owns whether any escape/dash exists at all.
      if (!action.keys.length && boss && w.player &&
          Math.hypot(w.player.x - boss.x, w.player.y - boss.y) < core.CONTACT_DASH_DIST) {
        if (contactHoldSince === null) contactHoldSince = wall();
        else if (wall() - contactHoldSince > 1.8) {
          botState.orbitDir *= -1; contactHoldSince = wall();
          operations.push({ t: rounded(lastElapsed), wall: rounded(wall()), note: "contact-hold-flip-orbit" });
        }
      } else contactHoldSince = null;
      await sleep(120);
    }
    await releaseKeys();

    // Final readonly capture before any retry/rematch UI action.
    try {
      const fin = await observe();
      lastSeenTotals = core.aggregateSeen(fin.seen);
      lastElapsed = fin.world?.elapsed ?? lastElapsed;
      if (fin.world?.state === "lampout" || fin.world?.state === "lost") sawLostOrLampout = true;
      if (fin.world?.state === "victory" || fin.world?.state === "won") sawVictoryOrWon = true;
      const finTel = fin.duelTelemetry?.snapshot || null;
      if (finTel) {
        duelFinal = finTel;
        if (finTel.encounterComplete !== null && finTel.encounterComplete !== undefined)
          encounterCompleteLast = !!finTel.encounterComplete;
        if (Array.isArray(finTel.schedule?.defeated))
          targetDefeatedLast = finTel.schedule.defeated.includes(task.wave - 1);
        if (finTel.terminal) { sawTerminal = true; terminalInfo = finTel.terminal; }
      }
      if (fin.world?.state === "roam" && encounterCompleteLast && bossSeenAlive) sawVictoryOrWon = true;
      observationRecorder.finish({
        wallSeconds: wall(), timestamp: new Date().toISOString(),
        world: fin.world || null, telemetry: finTel, expectedBossIndex: task.wave - 1
      });
      const fb = fin.world?.bosses?.[0];
      if (fb?.hazard && !hazardKindsObserved.includes(fb.hazard)) hazardKindsObserved.push(fb.hazard);
      if (fb) { bossSeenAlive = true; bossMinHp = Math.min(bossMinHp ?? Infinity, fb.hp); }
      // P2-1: derive final presence from this snapshot explicitly. A boss
      // present in the final snapshot resets "gone" even if an earlier
      // dying/seam poll emptied the list; absent + schedule-complete is
      // the only defeated combination (classifyOutcome unchanged).
      if (fin.world) {
        bossPresenceFinal = core.deriveBossPresence({
          entered, bossSeenAlive, bossPresentAtFinal: !!fb,
          encounterComplete: encounterCompleteLast,
          scheduleDefeated: duelFinal?.schedule?.defeated,
          expectedBossIndex: task.wave - 1
        });
        bossGoneObserved = bossPresenceFinal.bossGoneObserved;
        bossDefeatedObserved = bossPresenceFinal.bossDefeatedObserved;
        targetBossDefeatedObserved = bossPresenceFinal.targetBossDefeatedObserved;
      } else {
        bossDefeatedObserved = bossGoneObserved && !!encounterCompleteLast;
        targetBossDefeatedObserved = bossGoneObserved && targetDefeatedLast;
      }
    } catch { /* recorded via problems below if fatal */ }

    if (!ctx.noScreenshots) {
      await page.screenshot({ path: path.join(dir, "final.png"), timeout: 5000 }).then(() => images.push("final.png")).catch(() => {});
    }

    if (infraCode !== "browser-error") {
      outcome = core.classifyOutcome({
        sawLostOrLampout, sawVictoryOrWon, bossDefeatedObserved, entered,
        bossGoneObserved, encounterComplete: encounterCompleteLast,
        targetBossDefeatedObserved,
        telemetryTerminal: sawTerminal ? terminalInfo : null,
        stopped: outcome === "stopped" || ctx.stopping(),
        wallLimitReached: true, infraError: false
      });
    } else outcome = "infra-error";

    // Retry/rematch check through the real battle-panel button. Telemetry
    // above is final; LAB seen() accumulates across rematches in one page,
    // so post-retry totals are recorded separately and never merged.
    if (ctx.retryCheck && !problems.size && outcome !== "infra-error") {
      try {
        await page.getByRole("button", { name: "相同配置重新挑戰", exact: true }).click({ timeout: 5000 });
        await page.waitForFunction(({ stage, wave }) => {
          const w = window.BOSS_MECHANICS_LAB?.world?.();
          return w?.stage === stage && w.bosses?.length === 1 && w.bosses[0].index === wave - 1 && (w.bosses[0].hp || 0) > 0;
        }, { stage: task.stage, wave: task.wave }, { timeout: 18000 });
        const re = await observe();
        retryVerified = !!(re.world?.bosses?.[0]?.hp > 0);
        operations.push({ t: rounded(lastElapsed), wall: rounded(wall()), ui: "retry-same-config", verified: retryVerified,
          seenAfterRetry: core.aggregateSeen(re.seen),
          duelResetsAfterRetry: re.duelTelemetry?.snapshot?.resets ?? null,
          duelHitsAfterRetry: re.duelTelemetry?.snapshot?.hits?.length ?? null });
        await page.getByRole("button", { name: "返回配置", exact: true }).click({ timeout: 5000 }).catch(() => {});
      } catch (e) { retryVerified = false; track("retry-check: " + e.message); }
    }

    storageKeys = await page.evaluate(() => Object.keys(localStorage)).catch(() => []);
    if (storageKeys.some(k => core.OFFICIAL_KEY_RE.test(k))) {
      officialKeyDetected = true;
      throw new GlobalStop("official storage key detected: " + storageKeys.filter(k => core.OFFICIAL_KEY_RE.test(k)).join(","));
    }
  } catch (error) {
    await releaseKeys().catch(() => {});
    if (error instanceof GateMismatch) {
      outcome = "gate-mismatch"; infraCode = "gate-mismatch";
      ctx.requestGlobalStop(error.message);
    } else if (error instanceof GlobalStop) {
      outcome = "infra-error"; infraCode = "global-stop";
      ctx.requestGlobalStop(error.message);
    } else {
      errors.push(error.stack || String(error));
      outcome = outcome === "stopped" ? "stopped" : "infra-error";
      infraCode = infraCode || "runner-error";
    }
  } finally {
    await releaseKeys().catch(() => {});
    if (context) await context.close().catch(() => {});
  }

  const errorsAll = [...problems, ...errors];
  if (outcome !== "infra-error" && outcome !== "gate-mismatch" && errorsAll.length && !infraCode) {
    // Browser problems during an otherwise-finished fight invalidate speed delta.
    outcome = "infra-error"; infraCode = "browser-error";
  }
  // P2-2: kinds attributed to a candidate owner by telemetry decide
  // candidate-kind observation; shared shipped/candidate kind strings
  // (snowTemple) seen only as shipped no longer masquerade as candidate.
  const candidateHazardKindsObserved = [...new Set(
    duelHazardObservations.filter(o => o.candidate).map(o => o.kind).filter(Boolean))];
  const coverage = core.classifyCoverage({
    entered, entryVerified, seenTotals: lastSeenTotals,
    hazardKindsObserved, candidateCurrentObserved,
    candidateHazardKindsObserved, fightWallSeconds: wall()
  });
  // Death-cause honesty: with duel telemetry the actual loseRun terminal is
  // recorded. Without it (base mode) LAB exposes no cause: report only the
  // temporal association of candidate oil damage near the lampout transition.
  let deathCause = null;
  if (outcome === "died") {
    if (terminalInfo) {
      deathCause = {
        value: terminalInfo.reason, label: "loseRun-terminal",
        lastHit: terminalInfo.lastHit || null,
        terminalElapsed: terminalInfo.elapsed ?? null, terminalOil: terminalInfo.oil ?? null,
        note: "Actual loseRun(reason) recorded by BOSS_DUEL_TELEMETRY with the last resolved hurtPlayer event; source may still be unknown when the call site passed none."
      };
    } else {
      const recent = seenTimeline.filter(s => wall() - s.t <= 6 && s.oilDamage > 0);
      deathCause = {
        value: null, label: "unknown-not-exposed-by-BOSS_MECHANICS_LAB",
        candidateOilDamageInFinal6s: recent.length ? recent[recent.length - 1].oilDamage : 0,
        note: "Candidate oil damage is aggregated by LAB seen(); shipped boss / mob / oil-drain damage is not separated, so no killing-blow attribution is made."
      };
    }
  }
  const fightGameSeconds = (entryElapsed != null && lastElapsed != null)
    ? rounded(Math.max(0, lastElapsed - entryElapsed)) : null;
  const result = {
    schema: 1, runKey: key, attempt: task.attempt || 1,
    task: { stage: task.stage, wave: task.wave, boss: task.boss, hp: task.hp,
      build: task.build, preset: task.preset, bossMove: task.bossMove || null,
      seed: task.seed, strategy: task.strategy },
    outcome, infraCode, cause: infraCode,
    coverage,
    telemetry: {
      seenTotals: lastSeenTotals,
      hazardKindsObserved, candidateCurrentObserved,
      boss: { title: bossTitle, minHp: rounded(bossMinHp), maxHpInitial: bossMaxHp },
      fightGameSeconds, entryElapsed: rounded(entryElapsed), lastElapsed: rounded(lastElapsed),
      elapsedRate: fightGameSeconds && wall() > 0 ? rounded(fightGameSeconds / wall()) : null,
      fps: null,
      fpsNote: "game FPS is not exposed in the duel gate; runner snapshot sampling interval is reported instead (not game FPS)",
      moveDistance: rounded(moveDistance), dashAttempts, dashObserved,
      seenTimeline,
      duelHitSummary: duelFinal?.hitSummary || null,
      duelTerminal: duelFinal?.terminal || terminalInfo || null,
      encounterComplete: encounterCompleteLast,
      // P2-1 semantics: bossGoneObserved is the legacy alias of
      // bossAbsentAtFinal (absent from final LAB snapshot, NOT defeated).
      // bossDefeatedObserved is the only defeated flag and additionally
      // requires encounterComplete. Outcome classification is unchanged.
      bossGoneObserved,
      bossAbsentAtFinal: bossPresenceFinal?.bossAbsentAtFinal ?? bossGoneObserved,
      bossDefeatedObserved,
      targetBossDefeatedObserved,
      bossPresenceSemantics: bossPresenceFinal?.semantics ||
        "bossAbsentAtFinal/bossGoneObserved = boss absent from final LAB world snapshot (gone != defeated); bossDefeatedObserved requires bossAbsentAtFinal && encounterComplete",
      telemetrySamples: duelSamples,
      sampleIntervalMsMedian: median(sampleIntervals),
      observationSeries: observationRecorder.summary(),
      overlay: {
        enabled: true,
        mode: "integrated",
        gameJsHash: ctx.planSources?.["js/game.js"] || null
      },
      duel: duelFinal ? {
        resetsAtEntry: duelEntryResets, resetsAtFinal: duelFinal.resets ?? null,
        playerFinal: duelFinal.player ? {
          oil: duelFinal.player.oil, maxOil: duelFinal.player.maxOil,
          inv: duelFinal.player.inv, shield: duelFinal.player.shield,
          dashCd: duelFinal.player.dashCd, dashT: duelFinal.player.dashT,
          speed: duelFinal.player.speed, katana: duelFinal.player.katana,
          weaponLevels: duelFinal.player.weaponLevels
        } : null,
        boundsKnown: duelFinal.boundsKnown ?? null,
        bounds: duelFinal.bounds || null,
        solidsNearCountLast: duelFinal.solidsNearCount ?? null,
        solidsTotalKnown: duelFinal.solidsTotalKnown ?? null,
        solidsNearLast: duelFinal.solidsNear || [],
        bossHazardsLast: duelFinal.bossHazards || [],
        hazardObservations: duelHazardObservations,
        hits: duelFinal.hits || [],
        timing: duelFinal.timing || null
      } : null
    },
    deathCause,
    retryVerified,
    gate, storageKeys: [...storageKeys].sort(), officialKeyDetected,
    errors: errorsAll, images,
    wallSeconds: rounded(wall()), startedAt, endedAt: new Date().toISOString(),
    url: DUEL_URL, port: core.PORT,
    sourceHashes: ctx.planSources,
    browserVersion: browser.version()
  };
  await fs.writeFile(path.join(dir, "inputs.json"), JSON.stringify({ task, operations, planOptions: plan.options }, null, 2));
  await core.atomicWriteJson(path.join(dir, "result.json"), result);
  if (!ctx.quiet || outcome === "infra-error" || outcome === "gate-mismatch")
    console.log(key, outcome, coverage.classification, "casts=" + lastSeenTotals.casts,
      "wall=" + result.wallSeconds + "s" + (infraCode ? " " + infraCode : ""));
  return result;
}

async function main() {
  const { values: args } = parseArgs({ options });
  if (args.help) {
    console.log("node boss-duel-autoplay.cjs --stage <1-8|id|all> --wave <1-4|all> [--boss <title-token>] [--boss-move <id>] --hp <100|50> --build <no-shoes|realistic|melee|...> --seed N --runs N --strategy <orbit|aggressive|kite> --jobs 1-4 --seconds N --timeout-seconds N --out DIR [--resume] [--overlay] [--retry-check] [--screenshots] [--no-screenshots] [--quiet]");
    console.log("Port fixed at " + core.PORT + ". Route: " + DUEL_URL);
    return;
  }
  const { tasks, options: planOptions } = core.expandPlan(args);
  const output = path.resolve(args.out || path.join(__dirname, "runs", new Date().toISOString().replaceAll(":", "-")));
  const planSources = await hashAll();
  const plan = {
    schema: 1, createdAt: new Date().toISOString(), tasks, options: planOptions,
    url: DUEL_URL, sources: planSources,
    chrome: process.env.YOKAI_LAB_CHROME || null
  };

  if (!args.resume) {
    await fs.mkdir(path.dirname(output), { recursive: true });
    await fs.mkdir(output); // EEXIST fails loudly: fresh batches need a fresh --out
  }
  const releaseLock = await core.acquireLock(output);
  let stopPreview = null;
  const batch = {
    stopping: false, globalStop: false, globalStopReason: null,
    requestGlobalStop(reason) { if (!this.globalStop) { this.globalStop = true; this.globalStopReason = reason; } this.stopping = true; }
  };
  const onSignal = () => { batch.stopping = true; };
  process.on("SIGINT", onSignal);
  process.on("SIGTERM", onSignal);
  const startedAt = performance.now();
  const results = [];
  try {
    if (!args.resume) {
      await core.atomicWriteJson(path.join(output, "plan.json"), plan);
      for (const t of tasks) t.attempt = 1;
    } else {
      const saved = JSON.parse(await fs.readFile(path.join(output, "plan.json"), "utf8"));
      if (JSON.stringify(saved.tasks) !== JSON.stringify(tasks) ||
          JSON.stringify(saved.options) !== JSON.stringify(planOptions))
        throw new Error("Resume plan differs from saved plan (tasks/options)");
      const planned = core.SOURCE_FILES.concat(core.SELF_FILES.map(f => "tools/lab/" + f));
      const diffs = planned.filter(f => saved.sources?.[f] !== planSources[f]);
      if (diffs.length) throw new GlobalStop("source hashes changed since plan: " + diffs.join(", "));
      plan.sources = saved.sources;
      // Decide per task; valid -> skip, missing/invalid-once -> run, invalid-twice -> keep.
      for (const t of tasks) {
        const key = core.runKey(t);
        let existing = null;
        try { existing = JSON.parse(await fs.readFile(path.join(output, key, "result.json"), "utf8")); }
        catch (e) { if (e.code !== "ENOENT" && !(e instanceof SyntaxError)) throw e; }
        const decision = core.decideResume({ existing, task: t, planSources: saved.sources, currentHashesMatch: !diffs.length });
        t.attempt = decision.attempt;
        if (decision.action === "skip-valid") { t._skip = existing; results.push(existing); }
        else if (decision.action === "keep-invalid") { t._skip = existing; results.push(existing); }
        else if (decision.action === "run" && decision.archive) {
          const archive = path.join(output, ".attempts", key + "-" + randomUUID());
          await fs.mkdir(path.dirname(archive), { recursive: true });
          await fs.rename(path.join(output, key), archive).catch(e => { if (e.code !== "ENOENT") throw e; });
        }
      }
    }
    const pending = tasks.filter(t => !t._skip);
    const finished = new Set(results.map(r => r.runKey));

    if (!(await portFree(core.PORT))) throw new Error("Port " + core.PORT + " is not free; refusing to touch another preview");
    stopPreview = await startPreview({ projects: [{ use: { baseURL: ORIGIN } }] });

    async function writeSummary() {
      const summary = { schema: 1, updatedAt: new Date().toISOString(),
        planned: tasks.length, finished: results.length,
        globalStop: batch.globalStop, globalStopReason: batch.globalStopReason,
        stopping: batch.stopping,
        wallSeconds: Number(((performance.now() - startedAt) / 1000).toFixed(3)),
        ...core.summarize(results),
        runs: results.map(r => ({ runKey: r.runKey, stage: r.task.stage, wave: r.task.wave,
          hp: r.task.hp, build: r.task.build, bossMove: r.task.bossMove, seed: r.task.seed,
          outcome: r.outcome, coverage: r.coverage?.classification,
          casts: r.telemetry?.seenTotals?.casts, wallSeconds: r.wallSeconds })) };
      await core.atomicWriteJson(path.join(output, "summary.json"), summary);
      return summary;
    }
    await writeSummary();

    let cursor = 0;
    const ctxBase = {
      output, planSources: plan.sources, bossToken: planOptions.bossToken,
      retryCheck: !!args["retry-check"], noScreenshots: !args.screenshots || !!args["no-screenshots"],
      quiet: !!args.quiet,
      stopping: () => batch.stopping || batch.globalStop,
      get globalStop() { return batch.globalStop; },
      get globalStopReason() { return batch.globalStopReason; },
      requestGlobalStop: r => batch.requestGlobalStop(r)
    };
    async function worker() {
      const browser = await chromium.launch({
        headless: true,
        ...(process.env.YOKAI_LAB_CHROME ? { executablePath: process.env.YOKAI_LAB_CHROME } : { channel: "chrome" })
      });
      try {
        while (cursor < pending.length && !batch.stopping) {
          if ((performance.now() - startedAt) / 1000 > planOptions.timeoutSeconds) {
            batch.stopping = true; break;
          }
          // Source drift mid-batch = global stop (checked between runs).
          const now = await hashAll();
          const drift = Object.keys(plan.sources).filter(f => now[f] !== plan.sources[f]);
          if (drift.length) { batch.requestGlobalStop("source hashes changed mid-batch: " + drift.join(", ")); break; }
          const task = pending[cursor++];
          const result = await play(browser, task, plan, ctxBase);
          results.push(result);
          finished.add(result.runKey);
          await writeSummary();
          if (batch.globalStop) break;
        }
      } finally { await browser.close().catch(() => {}); }
    }
    const settled = await Promise.allSettled(
      Array.from({ length: Math.min(planOptions.jobs, Math.max(1, pending.length)) }, () => worker()));
    const failures = settled.filter(s => s.status === "rejected");
    await writeSummary();
    if (failures.length) throw new AggregateError(failures.map(f => f.reason), "boss-duel worker failed");
    if (batch.globalStop) throw new GlobalStop(batch.globalStopReason);
    const summary = core.summarize(results);
    const invalid = results.filter(r => !core.isValidResult(r, tasks.find(t => core.runKey(t) === r.runKey), plan.sources));
    console.log(output, JSON.stringify(summary));
    if (invalid.length) process.exitCode = 1;
    if (results.length !== tasks.length) process.exitCode = 1;
  } finally {
    process.off("SIGINT", onSignal);
    process.off("SIGTERM", onSignal);
    if (stopPreview) await stopPreview().catch(() => {});
    await releaseLock().catch(() => {});
  }
}

main().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
