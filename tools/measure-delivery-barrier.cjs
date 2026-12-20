'use strict';
// Local A/B/A for the delivery-barrier raster. Not an iPad result.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const sharp = require('sharp');

const root = path.resolve(__dirname, '..');
const types = {'.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css',
  '.json':'application/json', '.webp':'image/webp', '.png':'image/png', '.svg':'image/svg+xml',
  '.woff2':'font/woff2', '.mp3':'audio/mpeg', '.ico':'image/x-icon'};
const outDir = path.join(root, 'scratch', 'm537-delivery-barrier');

function listen() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const rel = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname).replace(/^\/+/, '');
    const file = path.resolve(root, rel);
    if (!file.startsWith(root + path.sep) && file !== root) { res.writeHead(403).end(); return; }
    fs.stat(file, (error, stat) => {
      if (error || !stat.isFile()) { res.writeHead(404).end(); return; }
      res.writeHead(200, {'content-type': types[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control':'no-store'});
      fs.createReadStream(file).pipe(res);
    });
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

function quantile(values, q) {
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted[Math.ceil(sorted.length * q) - 1];
}
function mean(values) { return values.reduce((sum, value) => sum + value, 0) / values.length; }

function summarize(rows) {
  const used = rows.slice(30);
  const world = used.map(row => row.worldMs).filter(value => value > 0);
  const upload = used.map(row => row.uploadBytes || 0);
  const kinds = {};
  for (const row of used) for (const [kind, bytes] of Object.entries(row.uploadByKind || {}))
    kinds[kind] = (kinds[kind] || 0) + bytes;
  const frames = used.length;
  return {frames, worldMean: mean(world), worldP95: quantile(world, .95),
    uploadMean: mean(upload),
    kinds: Object.fromEntries(Object.entries(kinds).map(([kind, bytes]) => [kind, bytes / frames]))};
}

async function cropDiff(before, after) {
  const meta = await sharp(before).metadata();
  const width = Math.round(meta.width * .46), height = Math.round(meta.height * .46);
  const left = Math.round((meta.width - width) / 2), top = Math.round(meta.height * .28);
  async function raw(image) {
    return sharp(image).extract({left, top, width, height}).removeAlpha().raw().toBuffer();
  }
  const a = await raw(before), b = await raw(after);
  let changed = 0, sum = 0;
  for (let i = 0; i < a.length; i++) {
    const diff = Math.abs(a[i] - b[i]);
    sum += diff;
    if (diff > 12) changed++;
  }
  return {pixels: a.length / 3, changed, mean: sum / a.length};
}

async function main() {
  fs.mkdirSync(outDir, {recursive:true});
  const server = await listen();
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({headless:true, ...(process.env.YOKAI_BENCH_CHROME ? {executablePath:process.env.YOKAI_BENCH_CHROME} : {})});
  const errors = [];
  try {
    const page = await browser.newPage({viewport:{width:1194, height:834}, deviceScaleFactor:2, hasTouch:true, serviceWorkers:'block'});
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await page.addInitScript(() => {
      localStorage.setItem('yokai-tutorial-v1', JSON.stringify('skip'));
      localStorage.setItem('yokai.overworld.lastNode', 'night-town');
      localStorage.setItem('yokai-delivery-v1', JSON.stringify({best:1, coins:0, progress:{unlocked:{'night-town':true}, completed:{}, stages:{}}}));
    });
    await page.goto(origin + '/?perf=1', {waitUntil:'domcontentloaded'});
    await page.waitForFunction(() => window.HD2D_V04R && document.body.dataset.gameScreen === 'menu', null, {timeout:20000});
    await page.locator('#game').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.body.dataset.gameScreen === 'map', null, {timeout:20000});
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.body.dataset.gameScreen === 'other' && window.__ACTIVE_STAGE === 'night-town' && HD2D_V04R.summary().backend === 'HD-2D', null, {timeout:45000});
    await page.waitForTimeout(4200);

    async function shot(mode, name) {
      await page.evaluate(value => {
        YOKAI_PERF.configure({hold:true, deliveryReading:true, deliveryBarrier:value});
        YOKAI_PERF.freezeDeliveryBarrier(6.5);
      }, mode);
      await page.waitForTimeout(700);
      const file = path.join(outDir, name + '.png');
      await page.screenshot({path:file, type:'png'});
      return file;
    }
    const originalShot = await shot('original', 'original');
    const layeredShot = await shot('layered', 'layered');
    const diff = await cropDiff(originalShot, layeredShot);

    async function sample(mode) {
      await page.evaluate(value => {
        YOKAI_PERF.configure({hold:true, deliveryReading:true, deliveryBarrier:value});
        YOKAI_PERF.armDeliveryBarrier();
      }, mode);
      await page.waitForTimeout(1200);
      await page.evaluate(value => {
        YOKAI_PERF.configure({hold:true, deliveryReading:true, deliveryBarrier:value});
        YOKAI_PERF.armDeliveryBarrier();
        HD2D_V04R.resetMetrics();
      }, mode);
      await page.waitForFunction(() => HD2D_V04R.summary(true).rows.length >= 180, null, {timeout:20000});
      return page.evaluate(() => {
        const raw = HD2D_V04R.summary(true);
        const perf = YOKAI_PERF.report().frame;
        return {rows: raw.rows.map(row => ({worldMs:row.worldMs, uploadBytes:row.uploadBytes, uploadByKind:row.uploadByKind, dt:row.dt})), perf};
      });
    }
    const order = ['original', 'layered', 'original', 'off'];
    const runs = [];
    for (const mode of order) {
      const data = await sample(mode);
      runs.push({mode, ...summarize(data.rows), fps: data.perf.fps, p95: data.perf.intervalMs?.p95, samples: data.perf.samples});
    }
    const off = runs.find(run => run.mode === 'off');
    const originals = runs.filter(run => run.mode === 'original');
    const layered = runs.find(run => run.mode === 'layered');
    const base = originals.reduce((sum, run) => sum + run.worldMean, 0) / originals.length;
    const extraBase = base - off.worldMean;
    const extraLayered = layered.worldMean - off.worldMean;
    const report = {diff, runs, extraBase, extraLayered, reduction: extraBase > 0 ? 1 - extraLayered / extraBase : null,
      errors: errors.filter(error => !/favicon|net::ERR_/.test(error)).slice(0, 8)};
    console.log(JSON.stringify(report, null, 2));
    if (!(report.reduction >= 0.7)) return 1;
    return 0;
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}

main().then(code => process.exit(code), error => { console.error(error); process.exit(1); });
