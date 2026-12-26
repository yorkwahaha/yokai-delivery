// Windows desktop GPU oracle. Run from the project root. All requests are
// fulfilled from the worktree. Expose private helpers in memory only.
const path = require('node:path'), fs = require('node:fs');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../..');
if (process.cwd() !== root || fs.realpathSync('scratch') !== path.join(root, 'scratch')) {
  throw Error('Expected local project scratch');
}
process.env.TMP = process.env.TEMP = path.join(root, 'scratch');
(async () => {
  const b = await chromium.launch({
    channel: 'chromium',
    headless: true,
    args: ['--enable-gpu', '--use-angle=d3d11', '--disable-software-rasterizer'],
  });
  try {
    const p = await b.newPage({ hasTouch: true });
    p.on('pageerror', (e) => console.error(e.message));
    await p.route('**/*', async (r) => {
      const f = new URL(r.request().url()).pathname.slice(1);
      if (!f) return r.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' });
      if (!/^(js|assets)\//.test(f) || !fs.existsSync(f)) return r.abort();
      let body;
      if (f === 'js/hd2d/world.mjs') {
        body = fs.readFileSync(f, 'utf8').replace(
          'return {render,preload,dispose,',
          `return {renderer,textureInner,uploadReasons,bambooPaints,
   mode(on){bambooSub=on?{bambooCut:0,bambooShoots:0,saved:0,errors:0,paintMs:0,submitMs:0,checkMs:0}:null;return bambooSub},
   drop(c,sw){discardTexture(c,textures.get(c));if(sw)switchPending.add(c);else evictedKeys(c).add(c)},
   stale(c){const prev=textures.get(c).bambooPaint;Object.assign(prev,{x0:c.width,y0:c.height,x1:0,y1:0})},
   render,preload,dispose,`,
        );
      }
      if (f === 'js/bamboo-art.js') {
        body = fs.readFileSync(f, 'utf8').replace(
          'return Object.freeze({ load,',
          'return Object.freeze({ images, load,',
        );
      }
      if (f === 'js/bamboo-combat.js') {
        body = fs.readFileSync(f, 'utf8').replace(
          'return Object.freeze({ isBamboo',
          'return Object.freeze({ contains, isBamboo',
        );
      }
      return r.fulfill(body ? { body, contentType: 'text/javascript' } : { path: f });
    });
    await p.goto('http://127.0.0.1:18973/');
    for (const f of ['bamboo-combat', 'bamboo-art']) await p.addScriptTag({ url: 'js/' + f + '.js' });
    console.log(JSON.stringify(
      await p.evaluate(async () => {
        const T = await import('/js/hd2d/vendor/three.module.js');
        const { createWorld } = await import('/js/hd2d/world.mjs');
        const world = createWorld(document.createElement('canvas'), { sceneryIsoDev: true, msaa: false });
        const renderer = world.renderer, gl = renderer.getContext();
        const gpu = gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
        if (
          !/NVIDIA|AMD|Radeon|Intel/i.test(gpu) || /SwiftShader|software|WARP|llvmpipe/i.test(gpu) ||
          gl.getContextAttributes().antialias
        ) throw Error(gpu);
        const art = BAMBOO_ART, combat = BAMBOO_COMBAT;
        const paths = {
          'earth-track': 'stages/bamboo-maze/scenery/terrain/bamboo-maze__earth-track',
          'bambooShoots:soil': 'vfx/enemies/sakura-tengu/sakura-tengu__earth-break',
        };
        for (const [kind, id] of [['bambooCut', 'bamboo-cut'], ['bambooShoots', 'bamboo-shoots']]) {
          for (const phase of ['warning', 'impact']) {
            paths[kind + ':' + phase] = 'vfx/enemies/' + id + '/' + id + '__' + phase;
          }
        }
        for (const [key, file] of Object.entries(paths)) {
          const im = art.images[key] = new Image();
          im.src = 'assets/img/' + file + '.webp';
          await im.decode();
        }
        const W = 304, H = 288, c = document.createElement('canvas');
        c.width = W;
        c.height = H;
        const g = c.getContext('2d', { willReadFrequently: true });
        function sheetClear(h) {
          g.resetTransform();
          g.clearRect(0, 0, c.width, c.height);
          g.setTransform(
            c.width / 374,
            0,
            0,
            c.height / 363,
            (187 - h.x) * c.width / 374,
            (198 - h.y) * c.height / 363,
          );
        }
        function paint(h, ctx, pass) {
          ctx.save();
          if (h.phase !== 'recovery' || pass === 'ground') art.paintHazard(ctx, h, pass);
          ctx.restore();
        }
        function fixture(i) {
          const e = {
              x: 2200,
              y: 1800,
              hp: i % 4 === 3 ? 40 : 100,
              max: 100,
              final: true,
              bambooAttack: i === 2 ? 1 : 0,
            },
            p = { x: 2300.17, y: 1810.4 };
          if (i === 1 || i === 3) {
            p.x = 2200.7;
            p.y = 1620.13;
          }
          return combat.start(e, p);
        }
        function tex() {
          const m = new T.Texture(c);
          m.colorSpace = T.SRGBColorSpace;
          m.generateMipmaps = false;
          m.minFilter = T.LinearFilter;
          return m;
        }
        function full(m) {
          m.needsUpdate = true;
          renderer.initTexture(m);
        }
        const report = { gpu };
        // Read only in this oracle. Compare unfiltered RGBA as well as a linearly
        // sampled, subpixel-translated quad on the same frame.
        const fb = gl.createFramebuffer();
        function texels(m) {
          const old = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
          gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb);
          gl.framebufferTexture2D(
            gl.READ_FRAMEBUFFER,
            gl.COLOR_ATTACHMENT0,
            gl.TEXTURE_2D,
            renderer.properties.get(m).__webglTexture,
            0,
          );
          const buf = new Uint32Array(c.width * c.height);
          gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(buf.buffer));
          gl.bindFramebuffer(gl.READ_FRAMEBUFFER, old);
          return buf;
        }
        const scene = new T.Scene(), camera = new T.OrthographicCamera(-190, 190, 190, -190, 0.01, 20);
        camera.position.z = 4;
        const plane = new T.Mesh(new T.PlaneGeometry(374, 363), new T.MeshBasicMaterial({ transparent: true }));
        scene.add(plane);
        const rt = new T.WebGLRenderTarget(380, 380, { colorSpace: T.SRGBColorSpace });
        function read(m, shake) {
          plane.material.map = m;
          plane.position.set(2 * Math.sin(shake), 3 * Math.cos(shake), 0);
          renderer.setRenderTarget(rt);
          renderer.render(scene, camera);
          const pixels = new Uint32Array(380 * 380);
          renderer.readRenderTargetPixels(rt, 0, 0, 380, 380, new Uint8Array(pixels.buffer));
          renderer.setRenderTarget(null);
          return pixels;
        }
        const diff = (a, b) => a.reduce((n, x, i) => n + (x !== b[i]), 0);
        let A = tex(), AA = tex();
        const owner = {}, stat = world.mode(true);
        let refWidth = c.width, rev = 0, n = 0, negative = 0, nonzero = 0, fullChecks = 0;
        const assert = (x, why) => {
          if (!x) throw Error(why);
        };
        let modes = stat;
        function check(h, opt = {}) {
          const { pass, stale, drop, loss, skip, who = owner, restore, unknown, expectFull } = opt;
          if (drop) world.drop(c, drop === 'switch');
          rev += skip ? 2 : 1;
          if (restore) world.mode(false);
          const before = modes.saved;
          if (c.width !== refWidth) {
            refWidth = c.width;
            A.dispose();
            AA.dispose();
            A = tex();
            AA = tex();
          }
          sheetClear(h);
          paint(h, g, pass);
          full(A);
          full(AA);
          const a = read(A, n), aa = read(AA, n), ref = texels(A);
          assert(!diff(ref, texels(AA)) && !diff(a, aa), 'A/A ' + n);
          if (ref.some((x) => x)) nonzero++;
          if (stale) world.stale(c);
          if (!restore) sheetClear(h);
          if (!restore) {
            world.paintBambooSheet(
              g,
              (ctx) => {
                // runtime clears before tracing
                if (unknown) ctx.beginPath();
                paint(h, ctx, pass);
              },
              who,
              rev,
              h.kind,
            );
          }
          if (loss) world.bambooPaints.delete(c);
          const map = world.textureInner(c, rev, h.kind, h.phase);
          const b = read(map, n);
          const d = diff(a, b), raw = diff(ref, texels(map));
          if (!stale) assert(!raw, 'texels ' + n);
          else report.staleTexels = raw;
          if (stale) {
            negative = d;
            assert(d > 0, 'negative control missed');
          }
          if (!stale && d) throw Error(JSON.stringify({ n, d, opt, h }));
          if (expectFull) {
            assert(before === modes.saved, 'unsafe partial ' + n);
            fullChecks++;
          }
          assert(gl.getError() === gl.NO_ERROR, 'GL state');
          n++;
        }
        const horiz = fixture(0), vert = fixture(1);
        check(horiz, { expectFull: true });
        check(vert);
        check(horiz);
        check(vert, { stale: true });
        check(horiz, { restore: true, expectFull: true });
        modes = world.mode(true);
        check(vert, { expectFull: true });
        check(horiz, { who: {}, expectFull: true });
        check(vert, { loss: true, expectFull: true });
        check(horiz, { expectFull: true });
        check(vert, { skip: true, expectFull: true });
        check(horiz, { unknown: true, expectFull: true });
        check(vert, { expectFull: true });
        for (const drop of ['reupload', 'switch']) check(horiz, { drop, expectFull: true });
        c.width = 320;
        check(vert, { expectFull: true });
        c.width = 304;
        check(horiz, { expectFull: true });
        for (const pass of [undefined, 'ground']) {
          for (const i of [0, 1, 3, 2]) {
            const h = fixture(i);
            for (const dir of [1, -1]) {
              for (const phase of ['telegraph', 'active', 'recovery']) {
                for (const t of [.01, .21, .51, .76, .99]) {
                  h.phase = phase;
                  h.direction = dir;
                  h.remaining = (phase === 'telegraph'
                    ? h.warningDuration
                    : (i === 2 ? combat.shootsTiming : combat.cutTiming)[phase]) * (1 - t);
                  check(h, { pass });
                }
              }
            }
          }
        }
        // Replay combat on independent states. Only one state is painted.
        const roles = {};
        let ticks = 0, contains = 0, hits = [], starts = 0, relocks = 0;
        for (const i of [0, 1, 2, 3]) {
          const e = { x: 2200, y: 1800, hp: i === 3 ? 40 : 100, max: 100, final: true, bambooAttack: i === 2 ? 1 : 0 };
          const ref = structuredClone(e), p = { x: i % 2 ? 2200 : 2350, y: i % 2 ? 1650 : 1800 };
          let key;
          for (let tick = 0; tick < 750; tick++) {
            if (i === 2) {
              p.x = 2350 + tick * .02;
              p.y = 1800 + 3 * Math.sin(tick / 60);
            }
            const ra = combat.step(ref, p, 1 / 60), rb = combat.step(e, p, 1 / 60), h = e.hazard;
            ticks++;
            if (rb.hit) hits.push([i, tick, rb.hit.damage]);
            if (rb.started) starts++;
            if (h) {
              for (const z of h.zones) {
                for (const dx of [0, z.rx, z.rx + .01]) {
                  let pt = { x: z.x + dx, y: z.y };
                  assert(
                    combat.contains(ref.hazard, ref.hazard.zones[h.zones.indexOf(z)], pt) === combat.contains(h, z, pt),
                    'contains',
                  );
                  contains++;
                }
              }
              const next = [
                h.kind,
                h.phase,
                h.strike || 0,
                Math.round(h.remaining * (h.phase === 'active' ? 30 : 10)),
                h.zones.map((z) => [Math.round(z.x / 4), Math.round(z.y / 4), z.rx, z.ry].join(',')).join('|'),
                h.direction || 0,
              ].join(':');
              if (next !== key && (h.kind === 'bambooCut' || h.phase === 'telegraph')) {
                key = next;
                if (h.strike > 1 && rb.started) relocks++;
                check(h, { who: roles[i] ??= {} });
              }
            }
            assert(JSON.stringify([ref, ra]) === JSON.stringify([e, rb]), 'combat ' + tick);
            if (rb.finished) break;
          }
        }
        check({ ...horiz, phase: 'gap', zones: [] });
        check(vert);
        check(horiz, { restore: true });
        check(vert, { restore: true });
        for (const k of ['cold', 'update', 'resize', 'switch', 'reupload']) {
          assert(world.uploadReasons.bambooCut[k] > 0, k);
        }
        assert(hits.map((x) => x[2]).join(',') === '16,16,18,18,18,18,18,16', 'damage');
        assert(stat.bambooCut === 3 && stat.errors === 0 && nonzero < n && report.staleTexels > 0, 'controls');
        assert(
          nonzero && modes.bambooCut && modes.bambooShoots && relocks === 4 && hits.length === 8 && !modes.errors,
          'engagement ' + JSON.stringify({ hits, relocks, modes }),
        );
        return {
          ...report,
          n,
          nonzero,
          zeroDiff: n - 1,
          negative,
          fullChecks,
          modes,
          reasons: world.uploadReasons,
          ticks,
          starts,
          relocks,
          hits,
          contains,
        };
      }),
    ));
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
