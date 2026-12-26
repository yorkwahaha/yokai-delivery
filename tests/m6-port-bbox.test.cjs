"use strict";
// M6-S2-RASTER-LOSSLESS-R1: DEV portsub candidate for the rain-port
// port-hazard sheet. The sheet quad, canvas dims and texel grid stay exactly
// formal; world.mjs narrows only the UPLOAD to the union of the previous and
// current painted-content bounds carried on the hazard tag, so every texel
// is either freshly repainted this revision or alpha-0 margin — bit-identical
// to the formal full upload while transferring fewer bytes. These tests pin
// the conservative bounds geometry and the wiring/ledger contract.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = rel => fs.readFileSync(path.join(__dirname, "..", rel), "utf8");
const context = vm.createContext({ window: {} });
vm.runInContext(read("js/game-geometry.js"), context, { filename: "js/game-geometry.js" });
const GEO = context.window.GAME_GEOMETRY;
const gameSrc = read("js/game.js");
const perfSrc = read("js/port-performance.js");
const worldSrc = read("js/hd2d/world.mjs");

const TILT = 0.6; // formal tilt (viewport.js initialTiltScale)
const RIPPLE_W = 128; // assets/img/stages/rain-port/scenery/terrain/rain-port__rain-splash-ripple.webp

// A full-view tile like the measured iPad run (~900x1018 world units).
const bigTile = (x = 2000, y = 1000) => ({ x, y, w: 900, h: 1018 });

test("content bounds: tidalFan covers reach + stroke/shadow pad and nothing wider", () => {
  const h = { kind: "tidalFan", x: 2450, y: 1500, r: 225, phase: "telegraph" };
  const b = GEO.portHazardContentBounds([{ h }], bigTile(), RIPPLE_W, TILT);
  const reach = 225 + 30 + 40; // r+30 sector + pad
  assert.ok(b, "bounds present");
  assert.ok(Math.abs(b.x0 - (h.x - reach)) < 1e-9 && Math.abs(b.x1 - (h.x + reach)) < 1e-9, "x extent");
  assert.ok(Math.abs(b.y0 - (h.y - reach)) < 1e-9 && Math.abs(b.y1 - (h.y + reach)) < 1e-9, "y extent");
});

test("content bounds: rainVortex covers the erupting water column extended by 1/tilt and the unclipped ripple halo", () => {
  // Anchored low enough that the column stays inside the tile (the sheet
  // cannot cover outside the tile — the formal sheet clips there too).
  const v = { x: 2400, y: 1900, r: 35, hitRadius: 55, fallProgress: 0.5 };
  const h = { kind: "rainVortex", x: v.x, y: v.y, phase: "active", vortexes: [v] };
  const tile = bigTile();
  const b = GEO.portHazardContentBounds([{ h }], tile, RIPPLE_W, TILT);
  const hitR = 55, visualR = hitR * 1.2;
  const columnH = Math.max(350, visualR * 5.7);
  const expectedTop = v.y - columnH / TILT - 80; // column + spray headroom (pad*2)
  const halo = hitR * 1.05 * (RIPPLE_W / 97);
  const expectedBottom = v.y + Math.max(hitR, halo) + 40;
  const expectedHalfW = visualR * 1.3 + 40;
  assert.ok(expectedTop >= tile.y, "test setup: column fits inside the tile");
  assert.ok(b.y0 <= expectedTop + 1e-9, "column top covered");
  assert.ok(b.y1 >= expectedBottom - 1e-9, "ripple halo bottom covered");
  assert.ok(b.x0 <= v.x - expectedHalfW + 1e-9 && b.x1 >= v.x + expectedHalfW - 1e-9, "column width covered");
});

test("content bounds: tide covers rotated bank strips plus telegraph rails", () => {
  const angle = Math.PI / 4;
  const h = { kind: "tide", x: 2450, y: 1500, angle, phase: "telegraph",
    progress: -120, safeOffset: 100, safeWidth: 130, presentationLateral: [0, 800] };
  const b = GEO.portHazardContentBounds([{ h }], bigTile(), RIPPLE_W, TILT);
  const pad = 40;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const tile = bigTile();
  // Independently rotate the extreme corners of the covered region; corners
  // outside the tile are clipped by the sheet exactly like the formal path.
  const along = [Math.min(-120 - 60, -280) - pad, Math.max(-120 + 60, 280) + pad];
  const lat = [0 - pad, 800 + pad];
  for (const a of along) for (const l of lat) {
    const wx = h.x + cos * a - sin * l, wy = h.y + sin * a + cos * l;
    if (wx < tile.x || wx > tile.x + tile.w || wy < tile.y || wy > tile.y + tile.h) continue;
    assert.ok(wx >= b.x0 - 1e-9 && wx <= b.x1 + 1e-9, `rotated corner x ${wx} inside`);
    assert.ok(wy >= b.y0 - 1e-9 && wy <= b.y1 + 1e-9, `rotated corner y ${wy} inside`);
  }
});

test("content bounds: harbor wave fallback bounds the picture strip; unknown kinds fall back to the full tile", () => {
  const strip = { x0: 2100, x1: 2600, y0: 1200, y1: 1700 };
  const wave = { kind: "harborChase", x: 2350, y: 1450, phase: "active" };
  const b = GEO.portHazardContentBounds([{ h: wave, picture: { strip } }], bigTile(), RIPPLE_W, TILT);
  assert.ok(b.x0 <= strip.x0 - 40 + 1e-9 && b.x1 >= strip.x1 + 40 - 1e-9, "strip covered");
  const unknown = { kind: "mysteryHazard", x: 2400, y: 1450, phase: "active" };
  const tile = bigTile();
  const c = GEO.portHazardContentBounds([{ h: unknown }], tile, RIPPLE_W, TILT);
  assert.deepEqual([c.x0, c.y0, c.x1, c.y1], [tile.x, tile.y, tile.x + tile.w, tile.y + tile.h],
    "unknown kind keeps the full tile");
});

test("content bounds: clamped to the tile and null when nothing paints", () => {
  const tile = bigTile();
  const outside = { kind: "tidalFan", x: tile.x - 4000, y: tile.y - 4000, r: 100, phase: "telegraph" };
  assert.equal(GEO.portHazardContentBounds([{ h: outside }], tile, RIPPLE_W, TILT), null,
    "content fully outside the tile");
  assert.equal(GEO.portHazardContentBounds([], tile, RIPPLE_W, TILT), null, "empty batch");
  const edge = { kind: "tidalFan", x: tile.x - 100, y: tile.y + 500, r: 225, phase: "telegraph" };
  const b = GEO.portHazardContentBounds([{ h: edge }], tile, RIPPLE_W, TILT);
  assert.equal(b.x0, tile.x, "clamped to the tile left edge");
});

test("game.js wiring: portsub carries bounds on the tag and the local() call shape is unchanged", () => {
  assert.match(gameSrc, /const portSubOn = portPerf\?\.config\?\.isoCase === 'portsub';/);
  assert.match(gameSrc, /window\.GAME_GEOMETRY\.portHazardContentBounds\(batch,\{x,y,w:tw,h:th\},/);
  assert.match(gameSrc, /if \(!contentBounds\) continue;/);
  assert.match(gameSrc, /attrTag = \{ tileRect: \[x,y,tw,th\] \};/);
  assert.match(gameSrc, /if \(portSubOn\) attrTag\.contentBounds = contentBounds;/);
  // The formal call shape is untouched (formal rect, formal tag slot).
  assert.match(gameSrc, /local\('port-hazard',pass\.warning,null,x,y,0,\[0,0,tw,th\]/);
  assert.match(gameSrc, /if \(hazardAttributionOn \|\| portSubOn\) \{/);
  // The failed bbox-sheet candidate is fully reverted.
  assert.ok(!gameSrc.includes("portBboxState"), "no bbox hysteresis state");
  assert.ok(!gameSrc.includes("portHazardLockedRect"), "no bbox rect lock");
  assert.ok(!gameSrc.includes("__PORT_HAZARD_BBOX"), "no bbox probe");
});

test("world.mjs wiring: the partial upload is DEV-gated, gap-safe, and honest in the ledger", () => {
  assert.match(worldSrc, /function portSubUpload\(image, entry\) \{/);
  assert.match(worldSrc, /window\.PORT_PERF\?\.config\?\.isoCase === 'portsub'/);
  // The gate only fires for same-size updates of the port-hazard sheet.
  assert.match(worldSrc, /kind === 'port-hazard' && reason === 'update' &&/);
  assert.match(worldSrc, /\? portSubUpload\(image, entry\) : 0;/);
  assert.match(worldSrc, /if \(!portSubBytes\) \{\r?\n        entry\.map\.needsUpdate = true;\r?\n        renderer\.initTexture\(entry\.map\);\r?\n      \}/);
  // Gap safety: any repaint gap forces the formal full upload and re-anchors.
  assert.match(worldSrc, /frame - \(rec\.frame \?\? -Infinity\) > 4/);
  assert.match(worldSrc, /refresh everything and re-anchor the union/);
  // Camera-move safety: a shifted tile world anchor forces a full upload.
  assert.match(worldSrc, /rec\.tr\[0\] !== tr\[0\] \|\| rec\.tr\[1\] !== tr\[1\]/);
  assert.match(worldSrc, /every texel maps to a\s*\r?\n\s*\/\/ different world region/);
  // Flip/premultiply guards match how the texture was created.
  assert.match(worldSrc, /entry\.map\.flipY !== true \|\| entry\.map\.premultiplyAlpha === true/);
  // R2: binding and unpack state go EXCLUSIVELY through renderer.state (the
  // former raw getParameter(TEXTURE_2D) raised INVALID_ENUM and its null
  // "restore" unbound the unit, desyncing Three's GL state cache).
  assert.match(worldSrc, /const state = renderer\.state;/);
  assert.match(worldSrc, /state\.bindTexture\(gl\.TEXTURE_2D, tex\);/);
  assert.match(worldSrc, /state\.pixelStorei\(gl\.UNPACK_FLIP_Y_WEBGL, true\);/);
  assert.match(worldSrc, /state\.pixelStorei\(gl\.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false\);/);
  assert.match(worldSrc, /state\.pixelStorei\(gl\.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl\.NONE\);/);
  // Full unpack discipline: alignment / row length / skips are set explicitly.
  assert.match(worldSrc, /state\.pixelStorei\(gl\.UNPACK_ALIGNMENT, 4\);/);
  assert.match(worldSrc, /state\.pixelStorei\(gl\.UNPACK_ROW_LENGTH, 0\);/);
  assert.match(worldSrc, /state\.pixelStorei\(gl\.UNPACK_SKIP_PIXELS, 0\);/);
  assert.match(worldSrc, /state\.pixelStorei\(gl\.UNPACK_SKIP_ROWS, 0\);/);
  // No raw capture/restore: the buggy pattern must stay gone.
  assert.ok(!worldSrc.includes("getParameter(gl.TEXTURE_2D)"), "no invalid binding pname");
  assert.ok(!/gl\.pixelStorei\(/.test(worldSrc.split("function portSubUpload")[1] || ""), "unpack state only via renderer.state");
  assert.match(worldSrc, /gl\.texSubImage2D\(gl\.TEXTURE_2D, 0, x0, H - y1, gl\.RGBA, gl\.UNSIGNED_BYTE, portSubScratch\);/);
  // GL error gate + failure honesty: errors void the partial and are recorded.
  assert.match(worldSrc, /const err = gl\.getError\(\);/);
  assert.match(worldSrc, /if \(err !== gl\.NO_ERROR\) \{/);
  assert.match(worldSrc, /glErrors: \[\]/);
  // try/catch: any exception voids the partial (caller does the full upload).
  assert.match(worldSrc, /\} catch \{\r?\n      \/\/ Any failure voids the partial/);
  // Honest ledger: transferred bytes, resident bytes untouched.
  assert.match(worldSrc, /const bytes = portSubBytes \|\| entry\.bytes;/);
  assert.match(worldSrc, /const sub = window\.__PORT_HAZARD_SUB \|\|= \{ uploads: 0, bytes: 0, savedBytes: 0, lastTexels: null, glErrors: \[\] \};/);
  // The tag record carries the accumulated dirty union and its frame.
  assert.match(worldSrc, /lastDirty: prev\?\.lastDirty \?\? entry\.tag\?\.contentBounds \?\? null/);
  // The dirty-rect computation is a pure GAME_GEOMETRY helper shared with
  // the GPU oracle (single source).
  assert.match(worldSrc, /portSubTexelRect\?\.\(union, cb, tr, W, H\)/);
  assert.match(gameSrc, /window\.GAME_GEOMETRY\.portHazardContentBounds\(batch,\{x,y,w:tw,h:th\},/);
});

test("panel: portsub is registered as an isolation arm value and portbbox is gone", () => {
  assert.match(perfSrc, /"cull-on","cull-on-final","portterrain","portsub"\]/);
  assert.ok(!perfSrc.includes("portbbox"), "the failed bbox arm is fully removed");
  const { createDiagnostics } = require("../js/port-performance.js");
  const p = createDiagnostics();
  p.configure({ isoCase: "portsub" });
  assert.equal(p.report().config.isoCase, "portsub");
});
