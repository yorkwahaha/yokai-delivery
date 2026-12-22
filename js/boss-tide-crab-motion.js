// DEV-only tide-crab candidate motion. Real extracted frames only (slice 01
// A10 manifest); never advances simulation, never changes gameplay. Any
// missing/invalid clip fails closed to the approved runtime idle (return null).
// Slice19: rainVortex alone uses a wider logical canvas (1024x576, anchorX512;
// symmetric +128px pad from the 768x576 master cutouts — master subject intact,
// only faint rembg fringe touched the old right edge). All other clips stay
// 768x576/anchor384. Per-clip spec is strict: a mismatched manifest or decoded
// size fails that clip closed, never a mixed-size load.
(() => {
  const root = typeof window !== "undefined" ? window : globalThis;
  const BASE = "assets/img/stages/rain-port/bosses/tide-crab/";
  const CROPPED_BASE = "art/dev-runtime/img/enemies/tide-crab/";
  const CANVAS_W = 768, CANVAS_H = 576, ANCHOR_X = 384;
  const REF_VISIBLE_H = 450.75; // mean alpha height of usable idle loop frames
  const CLIPS = Object.freeze(["idle", "walk", "tidalFan", "tidalFan-reverse", "rainVortex", "tide", "hurt", "death"]);
  // Playback plan: exact usable-frame counts per clip/phase in motion-manifest.json.
  const FRAME_PLAN = Object.freeze({
    idle: Object.freeze({ loop: 4 }),
    walk: Object.freeze({ loop: 6 }),
    tidalFan: Object.freeze({ windup: 3, active: 4, recovery: 2 }),
    "tidalFan-reverse": Object.freeze({ windup: 3, active: 4, recovery: 2 }), // active02/03 + recovery00 recovered from neighboring master frames (see runtime manifest)
    rainVortex: Object.freeze({ windup: 3, active: 3, recovery: 2 }),
    tide: Object.freeze({ windup: 3, active: 3, recovery: 2 }), // active01 recovered from src58 (src54/56 peak chopped in source)
    hurt: Object.freeze({ hurt: 2 }),
    death: Object.freeze({ collapse: 5 })
  });
  const LOOP_SECONDS = Object.freeze({ idle: 4.0, walk: 1.6 });
  const DEFAULT_CLIP_CANVAS = Object.freeze({ width: CANVAS_W, height: CANVAS_H, anchorX: ANCHOR_X });
  const CLIP_CANVAS = Object.freeze({
    ...Object.fromEntries(CLIPS.map(m => [m, DEFAULT_CLIP_CANVAS])),
    rainVortex: Object.freeze({ width: 1024, height: 576, anchorX: 512 }),
  });
  const loaded = new Map(); // move -> {phases: {phase: [{img,bottom_y,file}]}}
  const loadedCanvas = new Map(); // move -> CLIP_CANVAS[move] of the loaded clip
  let loading = null;
  let loadGeneration = 0; // bumped by unload(); stale decode batches check it
  let loadGateSeen = false; // a gated load() ran once: frame() may re-lazy-load after unload
  const clamp01 = v => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));

  function validateManifest(manifest) {
    if (!manifest || manifest.schema !== 1 || !["DEV_CANDIDATE_NOT_PROMOTED", "STUDENT_TRIAL_NOT_PLAYER_APPROVED"].includes(manifest.status) ||
        manifest.id !== "tide-crab" || manifest.stage !== "rain-port") return null;
    const c = manifest.canvas || {};
    if (c.width !== CANVAS_W || c.height !== CANVAS_H || c.anchorX !== ANCHOR_X ||
        Math.abs(c.referenceVisibleHeight - REF_VISIBLE_H) > 0.01) return null;
    const clips = {};
    for (const move of CLIPS) {
      const row = manifest.clips?.[move], plan = FRAME_PLAN[move];
      if (!row || !plan) return null;
      // Per-clip logical canvas (slice19): rainVortex must declare its wide
      // spec exactly; any other clip may declare the default spec or none.
      const want = CLIP_CANVAS[move], spec = row.canvas;
      if (move === "rainVortex") {
        if (!spec || spec.width !== want.width || spec.height !== want.height || spec.anchorX !== want.anchorX) return null;
      } else if (spec && (spec.width !== want.width || spec.height !== want.height || spec.anchorX !== want.anchorX)) return null;
      const phases = {};
      for (const [phase, count] of Object.entries(plan)) {
        const frames = row.phases?.[phase];
        if (!Array.isArray(frames) || frames.length !== count) return null;
        for (const f of frames) {
          if (!/^tide-crab__[a-zA-Z-]+__(loop|windup|active|recovery|hurt|collapse)\d\d\.webp$/.test(f.file || "") ||
              !/^[a-f0-9]{64}$/.test(f.sha256 || "") ||
              !Number.isInteger(f.bottom_y) || f.bottom_y < 400 || f.bottom_y > CANVAS_H) return null;
        }
        phases[phase] = frames;
      }
      clips[move] = phases;
    }
    return clips;
  }

  function load() {
    const devOn = root.DEV_MODE?.tideCrabMotion?.(root.location) === true;
    const formalOn = !devOn && root.DEV_MODE?.bossTrialFormalMotion?.(root.location) === true;
    if (!devOn && !formalOn) return Promise.resolve(0);
    const base = formalOn ? "assets/img/stages/rain-port/bosses/tide-crab/" : BASE;
    if (loading) return loading;
    if (typeof root.fetch !== "function" || typeof root.Image !== "function") return Promise.resolve(0);
    loadGateSeen = true;
    const gen = loadGeneration;
    loading = root.fetch(base + "motion-manifest.json", { cache: "no-store" })
      .then(r => r.status === 200 ? r.json() : null)
      .then(async manifest => {
        if (gen !== loadGeneration) return 0; // unloaded while fetching
        const clips = validateManifest(manifest);
        if (!clips) return 0;
        await Promise.all(Object.entries(clips).map(async ([move, phases]) => {
          const want = CLIP_CANVAS[move];
          const ready = {};
          for (const [phase, frames] of Object.entries(phases)) {
            ready[phase] = [];
            for (const f of frames) {
              const img = new root.Image();
              img.decoding = "async";
              img.src = base + f.file + "?v=" + f.sha256.slice(0, 12);
              try { await img.decode(); } catch { continue; }
              if (img.naturalWidth === want.width && img.naturalHeight === want.height)
                ready[phase].push({ img, bottom_y: f.bottom_y, file: f.file });
            }
            if (ready[phase].length !== frames.length) return; // fail closed for this clip
          }
          if (gen !== loadGeneration) return; // unloaded mid-decode: drop late clip
          loaded.set(move, ready);
          loadedCanvas.set(move, want);
        }));
        // A17 slice40: exact rainCrop opt-in loads the A15 cropped
        // sub-rects through the shared adapter; any failure leaves the
        // original frames above as the (only) fallback.
        if (gen === loadGeneration && root.DEV_MODE?.rainCropMotion?.(root.location)) {
          try { await root.RAIN_CROPPED_ADAPTER?.loadBoss("tide-crab", CROPPED_BASE, REF_VISIBLE_H); } catch { /* originals stay */ }
        }
        return gen === loadGeneration ? loaded.size : 0;
      }).catch(() => 0);
    return loading;
  }

  // L1-04: true stage exit releases decoded frames. Bumping the generation
  // isolates any in-flight load; the next gated load()/frame() re-loads.
  function unload() {
    loadGeneration++;
    loaded.clear();
    loadedCanvas.clear();
    loading = null;
  }

  function supports(e) {
    if (!e || e.type !== "boss" || e.trialBoss?.id !== "tide-crab") return false;
    // Victory-sequence pose (game.js startVictorySequence clones the real
    // boss with isClone:true, dying:true, hp:1): the only genuine dying
    // state in the game, and the one the death/collapse clip is for.
    if (e.dying) return true;
    return !e.isClone && !e.clone && !e.isSummon && !e.summon;
  }

  function select(e, elapsed) {
    if (!supports(e)) return null;
    if (e.dying) return { move: "death", phase: "collapse", u: clamp01(1 - (e.vanish ?? 1)) };
    if (e.revealT > 0 || e.freezeT > 0 || e.hp <= 0) return null;
    // Sealed (quiz shield): same sharp candidate locomotion only — no
    // attack/hurt clips and no gameplay change (A16 slice 36).
    if (e.shield) return { move: e.walking ? "walk" : "idle", phase: "loop", time: Number.isFinite(elapsed) ? elapsed : 0 };
    const h = e.hazard;
    if (h && ["tidalFan", "tide", "rainVortex"].includes(h.kind) &&
        ["telegraph", "active", "recovery"].includes(h.phase) && h.duration > 0) {
      const phase = h.phase === "telegraph" ? "windup" : h.phase;
      const reverse = h.kind === "tidalFan" && (h.sweepPass === 2 || h.sweepReverse);
      return { move: reverse ? "tidalFan-reverse" : h.kind, phase, u: clamp01(h.t / h.duration) };
    }
    if (h) return null; // foreign hazard kinds keep the shipped pose
    // Slice 45: generic-basic strike reuses the forward tidalFan body
    // clip (claw-snap pose; frames carry no water VFX — hazard art is
    // drawn separately). Cropped swap in frame() applies unchanged.
    if (e.genericBasicVisual) return { move: "tidalFan", phase: e.genericBasicVisual.phase, u: e.genericBasicVisual.u, basic: true };
    if (e.flash > 0) return { move: "hurt", phase: "hurt", u: clamp01(1 - e.flash / 0.22) };
    const move = e.walking ? "walk" : "idle";
    return { move, phase: "loop", time: Number.isFinite(elapsed) ? elapsed : 0 };
  }

  function sampleIndex(move, phase, pose) {
    const count = FRAME_PLAN[move]?.[phase];
    if (!count) return -1;
    if (Number.isFinite(pose.time)) {
      const period = LOOP_SECONDS[move] || 4;
      return Math.floor(Math.max(0, pose.time) % period / period * count) % count;
    }
    return Math.min(count - 1, Math.floor(clamp01(pose.u) * count));
  }

  function frame(e, elapsed) {
    // Slice11 formal: first sight of a supported trial boss starts the
    // one-time formal-assets load; until decoded this returns null and
    // the shipped formal idle stays on screen (fail-closed, no retry).
    if (!loaded.size && !loading && (loadGateSeen || root.DEV_MODE?.bossTrialFormalMotion?.(root.location) === true) && supports(e)) load();
    if (!loaded.size) return null;
    const pose = select(e, elapsed);
    if (!pose) return null;
    const clip = loaded.get(pose.move);
    const frames = clip?.[pose.phase];
    if (!frames?.length) return null;
    const index = sampleIndex(pose.move, pose.phase, pose);
    const row = frames[index];
    if (!row) return null;
    // Slice40: swap in the cropped file only together with its validated
    // crop entry (same bottom_y); otherwise the original row is returned
    // untouched, so image and box can never carry mixed offsets.
    const spec = loadedCanvas.get(pose.move) || CLIP_CANVAS[pose.move] || DEFAULT_CLIP_CANVAS;
    const cropped = root.RAIN_CROPPED_ADAPTER?.croppedBox &&
      root.RAIN_CROPPED_ADAPTER.croppedFor?.("tide-crab", row.file);
    if (cropped && cropped.entry.bottom_y === row.bottom_y)
      return { ...pose, img: cropped.img, index, file: row.file, bottom_y: row.bottom_y,
        cropped: true, cropEntry: cropped.entry };
    return { ...pose, img: row.img, index, file: row.file, bottom_y: row.bottom_y,
      canvasWidth: spec.width, canvasHeight: spec.height, anchorX: spec.anchorX };
  }

  // Full-canvas box: global scale from the neutral reference height only;
  // per-frame bottom_y aligns feet by translation (never resized per frame).
  // Cropped poses delegate to the shared adapter, which keeps the same
  // scale/pivot and only changes the source rect + translation.
  // Slice19: non-cropped poses carry their clip's logical canvas (frame());
  // the wide rainVortex canvas keeps the same height/scale/anchor-relative
  // subject position, only sw/dw and the centre offset grow by the pad.
  function box(pose, height = 208, foot = 0) {
    if (pose?.cropped && pose.cropEntry && root.RAIN_CROPPED_ADAPTER?.croppedBox)
      return root.RAIN_CROPPED_ADAPTER.croppedBox(pose.cropEntry, height, foot);
    const canvasW = pose?.canvasWidth || CANVAS_W, canvasH = pose?.canvasHeight || CANVAS_H;
    const anchorX = pose?.anchorX || ANCHOR_X;
    const scale = height / REF_VISIBLE_H;
    return {
      sx: 0, sy: 0, sw: canvasW, sh: canvasH,
      dx: -anchorX * scale, dy: foot - pose.bottom_y * scale,
      dw: canvasW * scale, dh: canvasH * scale, scale
    };
  }

  const api = Object.freeze({ load, unload, release: unload, validateManifest, select, sampleIndex, frame, box, FRAME_PLAN, CLIPS, REF_VISIBLE_H, CLIP_CANVAS, CANVAS_W, CANVAS_H, ANCHOR_X });
  root.TIDE_CRAB_MOTION = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
