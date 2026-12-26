"use strict";
// M6-AWAY-3H A2: inexpensive deterministic screen-health classifier for the
// HD AutoPlay lane. Pure pixel math only (no files, no screenshots on disk):
// callers pass an in-memory downsampled RGB(A) buffer. The same classifier
// runs a synthetic visible positive control and a synthetic all-black
// negative control per run, so a pass proves the detector can tell a real
// varied frame from a black one. It detects blank/black frames only; it
// cannot judge layout, text, art quality or iPad rendering.

function analyzePixels(data, width, height, channels) {
  const pixels = width * height;
  if (!data || pixels <= 0 || data.length < pixels * channels) throw new Error("Invalid pixel sample");
  let black = 0, sum = 0, sumSq = 0;
  const buckets = new Set();
  let min = 255, max = 0;
  const luma = new Array(pixels);
  for (let i = 0; i < pixels; i++) {
    const o = i * channels;
    const r = data[o], g = data[o + 1], b = data[o + 2];
    const y = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
    luma[i] = y;
    if (r <= 4 && g <= 4 && b <= 4) black++;
    sum += y; sumSq += y * y;
    if (y < min) min = y;
    if (y > max) max = y;
    buckets.add((r >> 5) << 6 | (g >> 5) << 3 | (b >> 5));
  }
  const mean = sum / pixels;
  const variance = Math.max(0, sumSq / pixels - mean * mean);
  const blackFraction = black / pixels;
  const distinctBuckets = buckets.size;
  const luminanceStd = Math.sqrt(variance);
  const reasons = [];
  if (blackFraction > 0.95) reasons.push("mostly-black");
  if (distinctBuckets < 8) reasons.push("low-color-variety");
  if (luminanceStd < 5) reasons.push("flat-luminance");
  const rounded = value => Number(value.toFixed(4));
  return {
    pixels, meanLuminance: rounded(mean), luminanceStd: rounded(luminanceStd),
    minLuminance: min, maxLuminance: max,
    blackFraction: rounded(blackFraction), distinctBuckets,
    pass: reasons.length === 0, reasons
  };
}

function syntheticBlack(width = 48, height = 32, channels = 3) {
  return { data: Buffer.alloc(width * height * channels, 0), width, height, channels };
}

function syntheticVisible(width = 48, height = 32, channels = 3) {
  const data = Buffer.alloc(width * height * channels);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * channels;
    data[i] = (x * 255) / Math.max(1, width - 1);
    data[i + 1] = (y * 255) / Math.max(1, height - 1);
    data[i + 2] = ((x + y) % 2) ? 220 : 30;
  }
  return { data, width, height, channels };
}

// A2R world ROI: the central 40% x 40% of the mounted #hd2d-world rect.
// HUD occupies the screen edges/corners, so this region samples the game
// world itself; it is shared by the autoplay sampler and the controls.
const WORLD_ROI_FRACTIONS = Object.freeze({ left: 0.30, top: 0.35, width: 0.40, height: 0.40 });

function worldRoi(rect) {
  const width = Number(rect?.width) || 0, height = Number(rect?.height) || 0;
  const x = Number(rect?.x) || 0, y = Number(rect?.y) || 0;
  return {
    x: Math.max(0, Math.round(x + width * WORLD_ROI_FRACTIONS.left)),
    y: Math.max(0, Math.round(y + height * WORLD_ROI_FRACTIONS.top)),
    width: Math.max(1, Math.round(width * WORLD_ROI_FRACTIONS.width)),
    height: Math.max(1, Math.round(height * WORLD_ROI_FRACTIONS.height))
  };
}

function cropPixels(data, width, height, channels, roi) {
  if (!data || width <= 0 || height <= 0 || channels < 3) throw new Error("Invalid pixel crop");
  const x0 = Math.max(0, Math.min(width - 1, Math.round(roi.x)));
  const y0 = Math.max(0, Math.min(height - 1, Math.round(roi.y)));
  const w = Math.max(1, Math.min(width - x0, Math.round(roi.width)));
  const h = Math.max(1, Math.min(height - y0, Math.round(roi.height)));
  const out = Buffer.alloc(w * h * channels);
  for (let row = 0; row < h; row++) {
    const src = ((y0 + row) * width + x0) * channels;
    data.copy ? data.copy(out, row * w * channels, src, src + w * channels)
      : out.set(data.subarray(src, src + w * channels), row * w * channels);
  }
  return { data: out, width: w, height: h, channels };
}

// Colourful everywhere (a live HUD / full frame) except a black world ROI:
// a full-viewport sample passes this, a world-ROI sample must fail.
function syntheticHudOnlyBlackWorld(width = 48, height = 32, channels = 3) {
  const sample = syntheticVisible(width, height, channels);
  const roi = worldRoi({ x: 0, y: 0, width, height });
  for (let y = roi.y; y < roi.y + roi.height; y++) for (let x = roi.x; x < roi.x + roi.width; x++) {
    const i = (y * width + x) * channels;
    sample.data[i] = 0; sample.data[i + 1] = 0; sample.data[i + 2] = 0;
  }
  return { ...sample, roi };
}

function evaluateControls(width = 48, height = 32, channels = 3) {
  const blackSample = syntheticBlack(width, height, channels);
  const visibleSample = syntheticVisible(width, height, channels);
  const blackNegativeControl = analyzePixels(blackSample.data, width, height, channels);
  const visiblePositiveControl = analyzePixels(visibleSample.data, width, height, channels);
  const hudOnlySample = syntheticHudOnlyBlackWorld(width, height, channels);
  const hudOnlyFullFrame = analyzePixels(hudOnlySample.data, width, height, channels);
  const hudOnlyCrop = cropPixels(hudOnlySample.data, width, height, channels, hudOnlySample.roi);
  const hudOnlyWorldRoi = analyzePixels(hudOnlyCrop.data, hudOnlyCrop.width, hudOnlyCrop.height, channels);
  const hudOnlyBlackWorldNegativeControl = {
    roi: hudOnlySample.roi, fullFrame: hudOnlyFullFrame, worldRoi: hudOnlyWorldRoi,
    expectedFullFramePass: true, expectedWorldRoiPass: false,
    ok: hudOnlyFullFrame.pass === true && hudOnlyWorldRoi.pass === false
  };
  return {
    blackNegativeControl: { ...blackNegativeControl, expectedPass: false, ok: blackNegativeControl.pass === false },
    visiblePositiveControl: { ...visiblePositiveControl, expectedPass: true, ok: visiblePositiveControl.pass === true },
    hudOnlyBlackWorldNegativeControl,
    ok: blackNegativeControl.pass === false && visiblePositiveControl.pass === true &&
      hudOnlyBlackWorldNegativeControl.ok
  };
}

module.exports = { analyzePixels, syntheticBlack, syntheticVisible, evaluateControls,
  WORLD_ROI_FRACTIONS, worldRoi, cropPixels, syntheticHudOnlyBlackWorld };
