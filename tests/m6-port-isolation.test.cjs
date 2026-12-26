"use strict";
// M6-AWAY-PERF-PREP B1: S2 same-run interleaved isolation panel.
// Gate: exact existing v06 LAN entry (?v06Export=1&perf=1, 8857) only;
// no restartOverrun for rain-port; warning-art arm skipped (not approved).
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createDiagnostics } = require("../js/port-performance.js");

const read = rel => fs.readFileSync(path.join(__dirname, "..", rel), "utf8");
const perfSrc = read("js/port-performance.js");
const runtimeSrc = read("js/hd2d/runtime.mjs");
const worldSrc = read("js/hd2d/world.mjs");

test("B1: panel button is appended only on the exact v06 LAN perf entry", () => {
  assert.match(perfSrc, /const portLanPerf = platform\.DEV_MODE\?\.\s*isV06LanExport\?\.\(platform\.location\) === true/);
  assert.match(perfSrc, /if \(rainPortEntry\) panelBody\.append\(m6port\)/);
  assert.match(perfSrc, /S2 雨港隔離（同局 50s 暖機＋15s×10/);
});

test("B1: runner never restarts the run and always restores the initial config", () => {
  const start = perfSrc.indexOf('m6port.addEventListener("click"');
  const end = perfSrc.indexOf('m6cul.addEventListener("click"', start);
  assert.ok(start > 0 && end > start, "m6port handler located");
  const handler = perfSrc.slice(start, end);
  assert.ok(!handler.includes("restartOverrun()"), "S2 panel must not call restartOverrun");
  assert.match(handler, /restartUsed:false/);
  assert.match(handler, /api\.configure\(initialConfig\)/, "finally restores initial config");
  assert.match(handler, /reportUploaded\("m6port-v3"/);
  assert.match(handler, /skipped-not-approved/, "warning-art arm explicitly skipped");
  assert.match(handler, /legacy_unmigrated/);
  assert.ok(!/HARBOR_WARNING_ART\s*=/.test(handler), "panel never assigns warning art");
});

test("M6-S2-RASTER-LOSSLESS-R1: m6port-v3 interleaves the DEV portsub arm and verifies it via the world probe", () => {
  const start = perfSrc.indexOf('m6port.addEventListener("click"');
  const end = perfSrc.indexOf('m6cul.addEventListener("click"', start);
  const handler = perfSrc.slice(start, end);
  assert.match(handler, /\["portsub",\{isoCase:"portsub"\}\]/, "portsub arm interleaved after rain-off");
  assert.match(handler, /subUploads0=window\.__PORT_HAZARD_SUB\?\.uploads\?\?0/, "probe snapshot at window start");
  assert.match(handler, /sawSubActive/);
  assert.match(handler, /startsWith\("portsub"\)\) return \{label:w\.label,ok:w\.sampled&&w\.sawSubActive===true&&w\.cfg\?\.isoCase==="portsub"\}/);
  // The probe only increments while the DEV path uploads; OFF windows never assert on it.
  assert.match(handler, /\(window\.__PORT_HAZARD_SUB\?\.uploads\?\?0\)>subUploads0/);
});

test("M6-S2-RASTER-LOSSLESS-R1: portsub is a registered isoCase arm value", () => {
  const p = createDiagnostics();
  p.configure({ isoCase: "portsub" });
  assert.equal(p.report().config.isoCase, "portsub");
  assert.throws(() => p.configure({ isoCase: "portsub-typo" }), RangeError);
  assert.throws(() => p.configure({ isoCase: "portbbox" }), RangeError);
});

test("B1: runtime isoCase gate admits only raster/portterrain on the exact S2 entry", () => {
  assert.match(runtimeSrc, /portIsoAllowed=stage==='rain-port'&&window\.DEV_MODE\?\.\s*isV06LanExport\?\.\(location\)===true/);
  assert.match(runtimeSrc, /getAll\('perf'\)\.length===1/);
  assert.match(runtimeSrc, /get\('msaa'\)!=='1'/);
  assert.match(runtimeSrc, /requestedIsoCase==='raster'\|\|requestedIsoCase==='portterrain'/);
  // Formal paths stay null: the S1/S4 lane still requires perfStageAllowed.
  assert.match(runtimeSrc, /perfStageAllowed \? requestedIsoCase : null/);
});

test("B1: world portterrain arm zeroes only the wet terrain uniforms", () => {
  assert.match(worldSrc, /isoCase==='portterrain'\)\{wet\.strength\.value=0;wet\.water\.value=0;wet\.night\.value=0;wet\.mist\.value=0;\}/);
});

test("B1: configure accepts the panel arm values and rejects unknown isoCase", () => {
  const p = createDiagnostics();
  p.configure({ isoCase: "portterrain" });
  assert.equal(p.report().config.isoCase, "portterrain");
  p.configure({ isoCase: "raster", rain: false });
  assert.equal(p.report().config.isoCase, "raster");
  assert.equal(p.report().config.rain, false);
  p.configure({ isoCase: "baseline", hazardAttribution: "on" });
  assert.equal(p.report().config.hazardAttribution, "on");
  assert.throws(() => p.configure({ isoCase: "bogus" }), RangeError);
});

test("Wave2 S2: direct GPU port boss hazards, 2x4 port-wave cell cache, eviction priorities and terrain guards stay wired", () => {
  const gameSrc = read("js/game.js");
  const rendererSrc = read("js/renderer.js");
  assert.match(rendererSrc, /function publishPortBossHazard\(sink, h, elapsed = 0, owner = null, beforePublish = null\)/);
  assert.match(rendererSrc, /publishPortBossHazard,/);
  // Direct path keeps DEV attribution and portsub diagnostic lanes untouched.
  assert.match(gameSrc, /const directPortHazards = portPerf\?\.config\?\.hazardAttribution !== "on" &&\r?\n\s*portPerf\?\.config\?\.isoCase !== "portsub";/);
  assert.match(gameSrc, /RENDERER\.publishPortBossHazard\?\.\(spatial,h,visualElapsed,e,flush\)/);
  // Per-cell 2x4 grid cache for 1536x2048 port-wave atlas + protected boss/player lifecycle.
  assert.match(worldSrc, /kind==='port-wave' && typeof key==='string' && w===1536 && h===2048/);
  assert.match(worldSrc, /if\(\(entry\.kind==='player' \|\| entry\.kind==='boss'\) && frame-entry\.seen<=1200\) continue;/);
  assert.match(worldSrc, /if\(entry\.kind==='port-wave' && frame-entry\.seen<=180\) continue;/);
  assert.match(worldSrc, /entry\.kind\.startsWith\('warm\/'\) \|\| \(entry\.kind==='preload' && age>60\)/);
  assert.match(worldSrc, /entry\.kind==='port-wave' && age>180 \? 0/);
  // Terrain shader skips sea trig on land and wet/exp calculations on sea.
  assert.match(worldSrc, /if\(portD0>8\.\)/);
  assert.match(worldSrc, /if\(portWater>0\. && portD>0\.\)/);
  assert.match(worldSrc, /if\(portWet>0\. && portD<0\.\)/);
  assert.match(worldSrc, /if\(portNight>0\. && portD<=0\. && portD>-35\.\)/);
});
