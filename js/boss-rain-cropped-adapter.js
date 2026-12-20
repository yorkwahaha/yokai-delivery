// DEV-only shared adapter for the A15 rain-port cropped frames (slice 40).
// Opt-in is exact: loopback DEV + ?rainCrop=1 (see DEV_MODE.rainCropMotion),
// layered on the per-boss tideCrab / shipwreckPrincess gates. The cropped
// files are sub-rectangles of the original 768x576 frames; the logical
// canvas, the global scale (height / original referenceVisibleHeight) and
// the (ANCHOR_X, bottom_y) pivot never change — only the source rect and
// the per-frame translation do. Any missing/invalid cropped frame simply
// is not registered, so motion.frame() keeps the original image and the
// original full-frame box (never a mixed offset pairing).
(() => {
  const root = typeof window !== "undefined" ? window : globalThis;
  const CANVAS_W = 768, CANVAS_H = 576, ANCHOR_X = 384;
  const loaded = new Map(); // bossId -> Map(file -> {img, entry})
  let loading = null; // bossId -> Promise<number>
  const generations = new Map(); // bossId -> unload counter isolating late loads (L1-04)

  function validateManifest(manifest, bossId, refVisibleH) {
    if (!manifest || manifest.schema !== 1 || manifest.status !== "DEV_CROPPED_CANDIDATE_NOT_PROMOTED" ||
        manifest.boss !== bossId || manifest.stage !== "rain-port") return null;
    if (!Array.isArray(manifest.canvas) || manifest.canvas[0] !== CANVAS_W || manifest.canvas[1] !== CANVAS_H ||
        manifest.anchorX !== ANCHOR_X || Math.abs(manifest.referenceVisibleHeight - refVisibleH) > 0.01) return null;
    if (!Array.isArray(manifest.frames) || !manifest.frames.length) return null;
    const byFile = new Map();
    for (const f of manifest.frames) {
      const c = f.crop || {}, cand = f.candidate || {}, aic = f.anchorInCrop || {};
      if (!new RegExp("^" + bossId + "__[a-zA-Z-]+__(loop|windup|active|recovery|hurt|collapse)\\d\\d\\.webp$").test(f.file || "") ||
          byFile.has(f.file) ||
          !Number.isInteger(c.x) || !Number.isInteger(c.y) || !Number.isInteger(c.width) || !Number.isInteger(c.height) ||
          c.x < 0 || c.y < 0 || c.width <= 0 || c.height <= 0 || c.x + c.width > CANVAS_W || c.y + c.height > CANVAS_H ||
          cand.width !== c.width || cand.height !== c.height ||
          !/^[a-f0-9]{64}$/.test(cand.sha256 || "") || !/^[a-f0-9]{64}$/.test(f.originalSha256 || "") ||
          !Number.isInteger(f.bottom_y) || f.bottom_y < 400 || f.bottom_y > CANVAS_H ||
          aic.x !== ANCHOR_X - c.x || aic.y !== f.bottom_y - c.y) return null;
      byFile.set(f.file, {
        file: f.file, bottom_y: f.bottom_y,
        crop: { x: c.x, y: c.y, width: c.width, height: c.height },
        anchorInCrop: { x: aic.x, y: aic.y },
        candidate: { width: cand.width, height: cand.height, sha256: cand.sha256 },
        originalSha256: f.originalSha256,
        referenceVisibleHeight: manifest.referenceVisibleHeight
      });
    }
    return byFile;
  }

  // Full-frame box for reference (identical to the motion modules' box()).
  function originalBox(bottomY, height, foot = 0, refVisibleH) {
    const scale = height / refVisibleH;
    return {
      sx: 0, sy: 0, sw: CANVAS_W, sh: CANVAS_H,
      dx: -ANCHOR_X * scale, dy: foot - bottomY * scale,
      dw: CANVAS_W * scale, dh: CANVAS_H * scale, scale
    };
  }

  // Cropped-FILE box: the candidate image already is the sub-rect, so the
  // source rect is its full frame (sx=sy=0). Scale comes from the ORIGINAL
  // reference height only — never renormalized by the crop dimensions.
  function croppedBox(entry, height, foot = 0) {
    const scale = height / entry.referenceVisibleHeight;
    return {
      sx: 0, sy: 0, sw: entry.crop.width, sh: entry.crop.height,
      dx: -entry.anchorInCrop.x * scale, dy: foot - entry.anchorInCrop.y * scale,
      dw: entry.crop.width * scale, dh: entry.crop.height * scale, scale,
      cropped: true, bottom_y: entry.bottom_y,
      srcAnchorX: entry.crop.x, srcAnchorY: entry.crop.y
    };
  }

  // World position (relative to the draw origin) of the shared source
  // anchor (ANCHOR_X, bottom_y). Canvas mirrors via ctx.scale(-1,1) with
  // the same dx; HD mirrors via a single scaleX flip with dx unchanged.
  // Both facings must land on this same point for original/crop boxes.
  function anchorPoint(entry, box, mirrored) {
    const inRectX = (ANCHOR_X - (box.srcAnchorX || 0) - box.sx) * box.scale;
    const inRectY = (entry.bottom_y - (box.srcAnchorY || 0) - box.sy) * box.scale;
    const x = box.dx + inRectX;
    return { x: mirrored ? -x : x, y: box.dy + inRectY };
  }

  function register(bossId, file, entry, img) {
    if (!loaded.has(bossId)) loaded.set(bossId, new Map());
    loaded.get(bossId).set(file, { img, entry });
  }
  function forget(bossId, file) {
    loaded.get(bossId)?.delete(file);
  }
  function croppedFor(bossId, file) {
    return loaded.get(bossId)?.get(file) || null;
  }
  // L1-04: stage exit drops this boss's cropped frames; the generation bump
  // makes any in-flight loadBoss() register nothing when it resolves.
  function unloadBoss(bossId) {
    generations.set(bossId, (generations.get(bossId) || 0) + 1);
    loaded.delete(bossId);
    loading?.delete(bossId);
  }
  function unload() {
    for (const bossId of new Set([...loaded.keys(), ...(loading ? loading.keys() : [])]))
      unloadBoss(bossId);
  }

  // Load one boss's cropped set under the exact DEV gate. Per-frame decode
  // or dimension failures skip only that frame (original stays fallback);
  // a failed manifest registers nothing at all.
  function loadBoss(bossId, base, refVisibleH) {
    const gate = root.DEV_MODE?.rainCropMotion;
    if (typeof gate !== "function" || !gate(root.location)) return Promise.resolve(0);
    if (!loading) loading = new Map();
    if (loading.has(bossId)) return loading.get(bossId);
    if (typeof root.fetch !== "function" || typeof root.Image !== "function") return Promise.resolve(0);
    const gen = generations.get(bossId) || 0;
    const promise = root.fetch(base + "cropped/motion-cropped-manifest.json", { cache: "no-store" })
      .then(r => r.status === 200 ? r.json() : null)
      .then(async manifest => {
        if (gen !== (generations.get(bossId) || 0)) return 0; // unloaded while fetching
        const byFile = validateManifest(manifest, bossId, refVisibleH);
        if (!byFile) return 0;
        let count = 0;
        for (const entry of byFile.values()) {
          const img = new root.Image();
          img.decoding = "async";
          img.src = base + "cropped/" + entry.file + "?v=" + entry.candidate.sha256.slice(0, 12);
          try { await img.decode(); } catch { continue; }
          if (gen !== (generations.get(bossId) || 0)) return 0; // unloaded mid-decode
          if (img.naturalWidth === entry.candidate.width && img.naturalHeight === entry.candidate.height) {
            register(bossId, entry.file, entry, img);
            count++;
          }
        }
        return count;
      }).catch(() => 0);
    loading.set(bossId, promise);
    return promise;
  }

  const api = Object.freeze({
    CANVAS_W, CANVAS_H, ANCHOR_X,
    validateManifest, originalBox, croppedBox, anchorPoint,
    register, forget, croppedFor, loadBoss, unloadBoss, unload
  });
  root.RAIN_CROPPED_ADAPTER = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
