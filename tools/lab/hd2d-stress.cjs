'use strict';
// HD-2D late-stage (S5-S8) short/180s stress on exact loopback DEV entries.
// Consolidated from scratch/p1-driver.cjs (M6-NIGHT-DEVICE-READINESS P1);
// single home for this lane in tools/lab, reusing preview.cjs + Playwright.
// Fixed ports 8861-8864, exact ?dev=1&hd2d=v09..v12&perf=1, fixed seed,
// overrun preset (81 enemies + Boss), MSAA OFF, driver-side
// window.stressSustainedMs / stressCollectFrames=30 only. No game code
// changes; the panel auto-upload is aborted and this tool writes the single
// report + verdict itself. No screenshots, no LAN, no iPad claims.
//
// Prerequisite: the fixed port for the stage must be FREE. This tool starts
// its own loopback preview (preview.cjs -> serve-tilt.cjs) and stops only
// that child. If the port is already occupied it refuses and reports the
// conflict; it never kills an existing 8861-8864 server and never reuses an
// arbitrary server already listening there.
const fs = require('node:fs/promises');
const net = require('node:net');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { chromium } = require('playwright');
const startPreview = require('./preview.cjs');

const root = path.resolve(__dirname, '..', '..');
const STAGES = Object.freeze({
  'hyakki-kyoto': { port: 8861, version: 'v09' },
  'snow-temple': { port: 8862, version: 'v10' },
  'spirit-ferry': { port: 8863, version: 'v11' },
  yomi: { port: 8864, version: 'v12' },
});
const NUMBERS = Object.freeze({ 5: 'hyakki-kyoto', 6: 'snow-temple', 7: 'spirit-ferry', 8: 'yomi' });
const COLLECT_FRAMES = 30;
// Touch-tier texture budget is a hard contract (96 MiB), not whatever a run
// happens to report; a larger reported budget must fail, not pass wider.
const TEXTURE_BUDGET_EXACT = 100663296;
const BUCKET_SEC = 10;

function expectedBucketCount(durationMs) {
  return Math.ceil(durationMs / 1000 / BUCKET_SEC);
}

// The first expectedBucketCount 10s buckets must exist consecutively
// (fromSec/toSec stepping by 10 from 0) and carry rows; trailing fixed
// slots beyond the sustained window (e.g. buckets 3-6 of a 15s report)
// are expected to be empty and are not counted.
function bucketsOk(buckets, durationMs) {
  const expected = expectedBucketCount(durationMs);
  if (!Array.isArray(buckets) || buckets.length < expected) return false;
  for (let i = 0; i < expected; i++) {
    const b = buckets[i];
    if (!b || b.fromSec !== i * BUCKET_SEC || b.toSec !== (i + 1) * BUCKET_SEC) return false;
    if (b.index !== undefined && b.index !== i) return false;
    if (!(b.hdRows > 0) || !(b.polls > 0)) return false;
  }
  return true;
}

// Sustained heartbeat must cover essentially the full requested duration.
function heartbeatOk(heartbeat, durationMs) {
  return !!heartbeat && Number.isFinite(heartbeat.spanSec) &&
    Math.abs(heartbeat.spanSec - durationMs / 1000) <= 1;
}

// Pure verdict evaluation (unit-tested in tests/hd2d-stress-verdict.test.cjs).
// Fail-closed: any missing field is a failed check, never a pass.
function evaluateChecks({ stage, durationMs, stressTest: st, glAttrs, precheck, pollRows, lastCounters, pageErrors, httpBad, consoleErrors }) {
  const msaaOffOk = precheck?.samples === 0 && precheck?.msaaOff === true &&
    glAttrs?.samples === 0 && glAttrs?.msaaOff === true;
  const budgetExactOk = pollRows?.textureBudget === TEXTURE_BUDGET_EXACT &&
    lastCounters?.textureBudget === TEXTURE_BUDGET_EXACT;
  const checks = {
    stageOk: st?.stage === stage,
    presetOk: st?.preset === 'overrun',
    durationOk: st?.sustainedMs === durationMs,
    backendOk: st?.backend === 'HD-2D',
    completeOk: st?.complete === true,
    stressValid: st?.valid === true,
    samplesOk: msaaOffOk,
    msaaOffOk,
    budgetExactOk,
    peakWithinBudget: budgetExactOk && Number.isFinite(pollRows?.peakTextureBytes) &&
      pollRows.peakTextureBytes <= TEXTURE_BUDGET_EXACT,
    pollRowsUnique: pollRows?.dupes === 0 && (pollRows?.rowsKept || 0) > 0,
    droppedOk: pollRows?.dropped === 0,
    lossesOk: pollRows?.losses === 0,
    enemiesBossOk: st?.loadVerification?.enemiesMax === 81 && st?.loadVerification?.bossSeen === true,
    bucketsCovered: bucketsOk(st?.sustained?.buckets, durationMs),
    heartbeatOk: heartbeatOk(st?.sustained?.heartbeat, durationMs),
    noPageErrors: (pageErrors || []).length === 0,
    httpOk: (httpBad || []).length === 0,
    consoleOk: (consoleErrors || []).every(t => t.includes('ERR_FAILED')), // only the aborted __perf-report POST
  };
  return checks;
}

// Best-effort occupied-port probe; the spawned preview is the real binder,
// this only turns a slow/confusing bind failure into a clear prerequisite.
function isPortOccupied(port, host = '127.0.0.1', timeoutMs = 1500) {
  return new Promise(resolve => {
    const socket = net.connect({ port, host });
    const done = value => { socket.destroy(); resolve(value); };
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
    socket.setTimeout(timeoutMs, () => done(true));
  });
}

async function main() {
  const { values: args } = parseArgs({ options: {
    stage: { type: 'string', default: 'hyakki-kyoto' },
    seed: { type: 'string', default: '543' },
    'duration-ms': { type: 'string', default: '180000' },
    out: { type: 'string' },
    headed: { type: 'boolean' },
    help: { type: 'boolean' },
  }});
  if (args.help) {
    console.log('npm run lab:hd2d-stress -- [--stage hyakki-kyoto|snow-temple|spirit-ferry|yomi|5|6|7|8] [--seed 543] [--duration-ms 15000|180000] [--out DIR] [--headed]');
    console.log('Loopback-only HD-2D overrun stress (81 enemies + Boss, MSAA OFF). Writes report + verdict to scratch/perf-reports by default.');
    console.log('Prerequisite: the stage fixed port (8861-8864) must be free; this tool starts and stops its own preview and refuses an occupied port without killing or reusing the existing server.');
    return;
  }
  const stage = NUMBERS[args.stage] || args.stage;
  const entry = STAGES[stage];
  if (!entry) throw new Error('Unsupported stage: ' + args.stage);
  const { port, version } = entry;
  const duration = Number(args['duration-ms']);
  if (![15000, 180000].includes(duration)) throw new Error('--duration-ms must be 15000 (short) or 180000');
  const seed = Number(args.seed);
  if (!Number.isInteger(seed) || seed < 0) throw new Error('Invalid --seed');
  const outDir = path.resolve(args.out || path.join(root, 'scratch', 'perf-reports'));
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const reportPath = path.join(outDir, `${stamp}-hd2d-stress-${stage}-${duration}ms-msaa0-optimized.json`);
  const verdict = { tool: 'tools/lab/hd2d-stress.cjs', stage, port, version, durationMs: duration, seed, collectFrames: COLLECT_FRAMES, textureBudgetExact: TEXTURE_BUDGET_EXACT, reportPath: path.relative(root, reportPath), startedAt: new Date().toISOString() };

  let tempDir = null;
  let stopPreview = null;
  let browser = null;
  let context = null;
  let pollState = null;
  let pollPromise = null;
  const pageErrors = [], consoleErrors = [], httpBad = [];
  const savedTemp = { TEMP: process.env.TEMP, TMP: process.env.TMP };
  const snapshotPollRows = () => pollState ? {
    ...pollState,
    spanMs: pollState.firstWallAt !== null && pollState.lastWallAt !== null ? pollState.lastWallAt - pollState.firstWallAt : null,
  } : null;
  // The poller must stop before the context closes, on success and timeout
  // alike; verdict keeps the snapshot either way.
  const stopPoller = async () => {
    if (!pollState || !pollPromise) return;
    pollState.stop = true;
    await pollPromise.catch(() => {});
    pollPromise = null;
    verdict.pollRows = snapshotPollRows();
  };

  try {
    await fs.mkdir(outDir, { recursive: true });
    // Private per-run temp inside the project (no shared fixed dir).
    tempDir = await fs.mkdtemp(path.join(root, 'scratch', 'tool-lab-hd2d-stress-temp-'));
    process.env.TEMP = tempDir; process.env.TMP = tempDir;
    if (await isPortOccupied(port)) {
      throw new Error(`Fixed port ${port} (${stage} ${version}) is already occupied by an existing preview. ` +
        'Prerequisite: stop that existing 8861-8864 preview first; this tool starts its own loopback preview, ' +
        'never kills an existing server, and never reuses an arbitrary server on the port.');
    }
    stopPreview = await startPreview({ projects: [{ use: { baseURL: `http://127.0.0.1:${port}` } }] });
    browser = await chromium.launch({ headless: !args.headed });
    context = await browser.newContext({
      viewport: { width: 1194, height: 834 }, deviceScaleFactor: 2, hasTouch: true,
      reducedMotion: 'no-preference', serviceWorkers: 'block',
    });
    const page = context.pages()[0] || await context.newPage();
    page.on('pageerror', e => pageErrors.push(String(e.message || e)));
    page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    page.on('response', r => { if (r.status() >= 400) httpBad.push([r.url(), r.status()]); });
    await page.route('**/__perf-report*', route => route.abort()); // this tool writes the single report itself
    await page.addInitScript(s => {
      let seed = s >>> 0;
      Math.random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    }, seed);
    const url = `http://127.0.0.1:${port}/?dev=1&hd2d=${version}&perf=1`;
    verdict.url = url;
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.YOKAI_PERF && window.HD2D_V04R, null, { timeout: 60000 });
    try {
      await page.getByRole('button', { name: '開發選關', exact: true }).click({ timeout: 30000 });
      await page.getByRole('button', { name: '直接進關', exact: true }).click({ timeout: 30000 });
    } catch (e) { verdict.pickerClick = 'failed: ' + String(e.message || e).slice(0, 120); }
    await page.waitForFunction(s => {
      const r = window.YOKAI_PERF?.report?.() || {};
      return r.state?.stage === s && r.state?.gameState === 'play' && window.HD2D_V04R?.summary?.()?.backend === 'HD-2D';
    }, stage, { timeout: 90000 });
    const pre = await page.evaluate(() => {
      const sum = window.HD2D_V04R.summary();
      const gl = document.createElement('canvas').getContext('webgl2') || document.createElement('canvas').getContext('webgl');
      let renderer = null;
      if (gl) { const ext = gl.getExtension('WEBGL_debug_renderer_info'); renderer = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); }
      return { backend: sum.backend, samples: sum.lastCounters?.glAttrs?.samples ?? null, msaaOff: sum.lastCounters?.glAttrs?.msaaOff ?? null, glRenderer: renderer, sessionKey: window.DEV_MODE?.sessionKey?.(location) ?? null, state: window.YOKAI_PERF.report().state };
    });
    verdict.precheck = pre; verdict.browser = browser.version();
    if (pre.samples !== 0 || pre.msaaOff !== true) throw new Error(`MSAA precheck failed: samples=${pre.samples} msaaOff=${pre.msaaOff}`);
    // Panel cleanup made 效能實驗 a closed <details> summary, not a button.
    // Open that panel directly; clicking the summary can hit 收合/關閉.
    await page.evaluate(() => {
      const panel = document.querySelector('details.yokai-perf-panel');
      if (!panel) throw new Error('perf panel missing');
      panel.open = true;
    });
    await page.waitForSelector('select[aria-label="壓力場景"]', { timeout: 30000 });
    await page.evaluate(([dur, collectFrames]) => {
      window.stressSustainedMs = dur; window.stressCollectFrames = collectFrames;
      const sel = document.querySelector('select[aria-label="壓力場景"]');
      sel.selectedIndex = 5; // overrun
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    }, [duration, COLLECT_FRAMES]);
    const t0 = Date.now();
    await page.getByRole('button', { name: '一鍵壓力測試', exact: true }).click();
    // Concurrent pollRows poller: true per-frame textureBytes peak + cursor uniqueness.
    pollState = { stop: false, polls: 0, rowsKept: 0, dupes: 0, resets: 0, dropped: 0, firstWallAt: null, lastWallAt: null, peakTextureBytes: null, textureBudget: null, losses: null, releases: null };
    pollPromise = (async () => {
      const seen = new Set(); let cursor = null;
      while (!pollState.stop) {
        try {
          const got = await page.evaluate(c => window.HD2D_V04R.pollRows(c), cursor);
          pollState.polls++;
          cursor = got.cursor || cursor;
          if (got.reset) pollState.resets++;
          if (got.dropped) pollState.dropped += got.dropped;
          if (got.lastCounters && got.lastCounters.textureBudget != null) pollState.textureBudget = got.lastCounters.textureBudget;
          if (got.losses != null) pollState.losses = got.losses;
          if (got.releases != null) pollState.releases = got.releases;
          for (const row of got.rows || []) {
            const key = `${got.cursor?.epoch ?? 0}:${row.now}`;
            if (seen.has(key)) pollState.dupes++; else { seen.add(key); pollState.rowsKept++; }
            if (pollState.firstWallAt === null) pollState.firstWallAt = row.wallAt;
            pollState.lastWallAt = row.wallAt;
            if (Number.isFinite(row.textureBytes) && (pollState.peakTextureBytes === null || row.textureBytes > pollState.peakTextureBytes)) pollState.peakTextureBytes = row.textureBytes;
          }
        } catch { /* transient evaluate failure during run; keep polling */ }
        await page.waitForTimeout(250).catch(() => {});
      }
    })();
    try {
      await page.waitForFunction(() => {
        const btn = [...document.querySelectorAll('button')].find(b => b.textContent.includes('一鍵壓力測試'));
        const done = [...document.querySelectorAll('span')].some(s => s.textContent.includes('壓力測試') && (s.textContent.includes('完成') || s.textContent.includes('中斷')));
        return btn && !btn.disabled && done;
      }, null, { timeout: duration + 360000 });
    } catch (e) {
      verdict.stressWaitError = String(e?.message || e).slice(0, 300);
      verdict.pollRows = snapshotPollRows();
      verdict.pageErrors = [...pageErrors]; verdict.consoleErrors = [...consoleErrors]; verdict.httpBad = httpBad.slice(0, 20);
      throw e;
    } finally {
      await stopPoller();
    }
    verdict.wallMs = Date.now() - t0;
    const downloadPromise = page.waitForEvent('download', { timeout: 30000 });
    await page.getByRole('button', { name: '下載診斷 JSON', exact: true }).click();
    const download = await downloadPromise;
    await download.saveAs(reportPath);
    const payload = JSON.parse(await fs.readFile(reportPath, 'utf8'));
    const st = payload.stressTest || null;
    verdict.stressTest = st ? { revision: st.revision, preset: st.preset, sustainedMs: st.sustainedMs, stage: st.stage, backend: st.backend, valid: st.valid, complete: st.complete, invalidReasons: st.invalidReasons, loadVerification: st.loadVerification, device: st.device } : null;
    verdict.baselineTexture = st?.baseline?.texture || null;
    verdict.baseline = st?.baseline ? { valid: st.baseline.valid, invalidReasons: st.baseline.invalidReasons, backend: st.baseline.backend, hdRows: st.baseline.hdRows, samples: st.baseline.samples, peakTextureBytes: st.baseline.texture?.peakTextureBytes, textureBudget: st.baseline.texture?.textureBudget, reuploadBytesDelta: st.baseline.texture?.reuploadBytesDelta, uploadReasons: st.baseline.texture?.uploadReasons } : null;
    verdict.glAttrs = payload.hd?.lastCounters?.glAttrs || null;
    verdict.sustainedBuckets = st?.sustained?.buckets?.map(b => ({ fromSec: b.fromSec, toSec: b.toSec, polls: b.polls, hdRows: b.hdRows, fpsMean: b.fpsMean, textureBytesMean: b.textureBytesMean })) || null;
    verdict.sustainedTrend = st?.sustained?.trend || null;
    verdict.heartbeat = st?.sustained?.heartbeat || null;
    verdict.perfReportRouteAborted = true; // this tool writes the single download itself
    verdict.pageErrors = pageErrors; verdict.consoleErrors = consoleErrors; verdict.httpBad = httpBad.slice(0, 20);
    const checks = evaluateChecks({
      stage, durationMs: duration, stressTest: st, glAttrs: verdict.glAttrs, precheck: pre,
      pollRows: verdict.pollRows, lastCounters: payload.hd?.lastCounters || null,
      pageErrors, httpBad, consoleErrors,
    });
    verdict.checks = checks;
    verdict.pass = Object.values(checks).every(Boolean);
    await fs.writeFile(reportPath + '.verdict.json', JSON.stringify(verdict, null, 2));
    console.log(JSON.stringify({ stage, duration, valid: st?.valid, complete: st?.complete, invalidReasons: st?.invalidReasons, peak: verdict.pollRows?.peakTextureBytes, budget: verdict.pollRows?.textureBudget, rows: verdict.pollRows?.rowsKept, dupes: verdict.pollRows?.dupes, dropped: verdict.pollRows?.dropped, losses: verdict.pollRows?.losses, samples: verdict.glAttrs?.samples, wallMs: verdict.wallMs, pass: verdict.pass, report: verdict.reportPath }));
    process.exitCode = verdict.pass ? 0 : 2;
  } catch (e) {
    verdict.error = String(e?.stack || e);
    if (pollState && !verdict.pollRows) verdict.pollRows = snapshotPollRows();
    if (!verdict.pageErrors) { verdict.pageErrors = [...pageErrors]; verdict.consoleErrors = [...consoleErrors]; verdict.httpBad = httpBad.slice(0, 20); }
    await fs.mkdir(outDir, { recursive: true }).catch(() => {});
    await fs.writeFile(path.join(outDir, `${stamp}-hd2d-stress-${stage}-${duration}ms-FAILED.json`), JSON.stringify(verdict, null, 2)).catch(() => {});
    console.error(e); process.exitCode = 1;
  } finally {
    await stopPoller().catch(() => {});
    await context?.close().catch(() => {});
    await browser?.close().catch(() => {});
    await stopPreview?.().catch(() => {});
    if (tempDir) await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
    for (const key of ['TEMP', 'TMP']) {
      if (savedTemp[key] === undefined) delete process.env[key]; else process.env[key] = savedTemp[key];
    }
  }
}

if (require.main === module) {
  main().catch(e => { console.error(e); process.exitCode = 1; });
}

module.exports = { STAGES, TEXTURE_BUDGET_EXACT, expectedBucketCount, bucketsOk, heartbeatOk, evaluateChecks, isPortOccupied };
