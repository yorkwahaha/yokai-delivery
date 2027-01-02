'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
// Camera from cameraFrame: width/height are ortho view units; a world z
// offset maps to screen-up by -K*dz, so the visible world-z span is
// height/K around cam.z.
const cam = { x: 1000, z: 1000, width: 900, height: 600 };
const row = (over = {}) => ({ x: 1000, z: 1000, pass: 5, kind: 'scenery',
  box: { dw: 100, dh: 100 }, ...over });

test('solidOutsideView keeps in-view solids and culls only beyond the shadow margin', async () => {
  const { solidOutsideView, SOLID_CULL_MARGIN } = await import('../js/hd2d/contract.mjs');
  assert.equal(SOLID_CULL_MARGIN, 320);
  assert.equal(solidOutsideView(row(), cam), false, 'centred solid');
  // Foot 320 screen units past the left edge: inside the safety margin.
  assert.equal(solidOutsideView(row({ x: 1000 - 450 - 320 + 50 }), cam), false);
  // Foot far past the right edge (margin + half width beyond the edge).
  assert.equal(solidOutsideView(row({ x: 1000 + 450 + 320 + 100 }), cam), true);
  // Foot far below the view in world z: screen-up drops by K*dz, and the
  // tall plane (dh 564) must survive until its top clears the margin.
  assert.equal(solidOutsideView(row({ z: 1000 + 800, box: { dw: 198, dh: 564 } }), cam), false);
  assert.equal(solidOutsideView(row({ z: 1000 + 2600, box: { dw: 198, dh: 564 } }), cam), true);
  // Foot above the view: the foot is the lowest screen point of the plane.
  assert.equal(solidOutsideView(row({ z: 1000 - 2000 }), cam), true);
});

test('solidOutsideView never culls terrain, relief meshes or malformed rows', async () => {
  const { solidOutsideView } = await import('../js/hd2d/contract.mjs');
  const far = { x: 10000, z: 10000 };
  assert.equal(solidOutsideView(row({ ...far, pass: 0, kind: 'terrain' }), cam), false);
  assert.equal(solidOutsideView(row({ ...far, kind: 'shop' }), cam), false);
  assert.equal(solidOutsideView(row({ ...far, kind: 'shrine' }), cam), false);
  assert.equal(solidOutsideView(row({ ...far, box: { dw: 0, dh: 100 } }), cam), false);
  assert.equal(solidOutsideView(row({ ...far, box: null }), cam), false);
  assert.equal(solidOutsideView(null, cam), false);
});

test('m6-solid-cull is registered in the current regression lane, not legacy', () => {
  const runner = read('tools/run-tests.cjs');
  assert.match(runner, /'m6-solid-cull\.test\.cjs',/);
});

test('world gates the solid cull behind the DEV-only cull-on isoCase pair', () => {
  const world = read('js/hd2d/world.mjs');
  assert.match(world, /import \{[^}]*solidOutsideView[^}]*\} from '\.\/contract\.mjs\?v=m7-class-20270102'/);
  // M6-NIGHT-GPU-P1 default-off: the formal path (isoCase null) keeps the
  // pre-cull M5 render path; only 'cull-on'/'cull-on-final' engage the cull.
  assert.match(world, /if \(\(isoCase === 'cull-on' \|\| isoCase === 'cull-on-final'\) &&\s*\n\s*solidOutsideView\(row, cam\)\) \{ culledSolids\+\+; continue; \}/);
  assert.match(world, /culledSolids,/);
  assert.match(world, /culledSolids:0/);
});

test('perf panel cull A/B/A runs baseline→cull-on→baseline-final at revision m6cul-v2', () => {
  const panel = read('js/port-performance.js');
  assert.match(panel, /m6cul\.addEventListener\("click",\(\)=>startIso\(\["baseline","cull-on","baseline-final"\],m6cul,"fresh",45000\)\)/);
  assert.match(panel, /sequence\.includes\("cull-on"\) \? "m6cul-v2"/);
  assert.match(panel, /"cull-on":\{label:"Solid 視域剔除開（DEV 對照）"/);
  assert.match(panel, /if \(caseId==="baseline" \|\| caseId==="baseline-final"\)\s*\n\s*verify\(frac\(row=>row\.culledSolids>0\)===0,"feature-not-verified:solidCullOff"\);/);
  assert.match(panel, /if \(caseId==="cull-on" \|\| caseId==="cull-on-final"\)\s*\n\s*verify\(frac\(row=>row\.culledSolids>0\)>0,"feature-not-verified:solidCullOn"\);/);
});

test('perf panel counterbalanced B/A/B runs cull-on→baseline→cull-on-final at revision m6cul-v3-bab', () => {
  const panel = read('js/port-performance.js');
  assert.match(panel, /m6culFlip\.addEventListener\("click",\(\)=>startIso\(\["cull-on","baseline","cull-on-final"\],m6culFlip,"fresh",45000\)\)/);
  assert.match(panel, /sequence\[0\]==="cull-on" \? "m6cul-v3-bab"/);
  assert.match(panel, /cullflip: Object\.freeze\(\{baseline: "cull-on", final: "cull-on-final"\}\)/);
  assert.match(panel, /ISO_CULL_STATE\[sequence\[0\]\] === "on" \? ISO_BASELINE_PAIRS\.cullflip/);
});
