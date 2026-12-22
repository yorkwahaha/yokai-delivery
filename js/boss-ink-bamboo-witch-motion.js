// DEV-only ink-bamboo-witch candidate motion. Real extracted frames only
// (A11 slice07 manifest, flat clips[].frames[]); neutral/hurt-recovery
// staged frames are unused (idle covers neutral). Never advances
// simulation, never changes gameplay. Any missing/invalid clip fails
// closed to the approved runtime idle (return null).
(() => {
  const root = typeof window !== "undefined" ? window : globalThis;
  const BASE = "assets/img/stages/bamboo-maze/bosses/ink-bamboo-witch/";
  const CANVAS_W = 768, CANVAS_H = 576, ANCHOR_X = 384;
  const REF_VISIBLE_H = 406.75; // mean alpha height (bottom-top) of the 4 idle loop frames
  const CLIPS = Object.freeze(["idle", "walk", "bambooCut", "bambooShoots", "basicSlash", "hurt", "death"]);
  const FRAME_PLAN = Object.freeze({
    idle: Object.freeze({ loop: 4 }),
    walk: Object.freeze({ loop: 6 }),
    bambooCut: Object.freeze({ windup: 3, active: 4, recovery: 2 }),
    bambooShoots: Object.freeze({ windup: 3, active: 3, recovery: 2 }),
    basicSlash: Object.freeze({ windup: 3, active: 3, recovery: 2 }),
    hurt: Object.freeze({ hurt: 2 }),
    death: Object.freeze({ collapse: 5 })
  });
  const LOOP_SECONDS = Object.freeze({ idle: 4.0, walk: 1.6 });
  const loaded = new Map();
  let loading = null;
  let loadGeneration = 0; // bumped by unload(); stale decode batches check it
  let loadGateSeen = false; // a gated load() ran once: frame() may re-lazy-load after unload
  const clamp01 = v => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));

  function validateManifest(manifest) {
    if (!manifest || manifest.boss !== "ink-bamboo-witch" ||
        !Array.isArray(manifest.canvas) || manifest.canvas[0] !== CANVAS_W || manifest.canvas[1] !== CANVAS_H ||
        !(String(manifest.status || "").includes("DEV candidate") || String(manifest.status || "").includes("STUDENT_TRIAL"))) return null;
    const clips = {};
    for (const move of CLIPS) {
      const row = manifest.clips?.[move], plan = FRAME_PLAN[move];
      if (!row || !Array.isArray(row.frames) || !plan) return null;
      const phases = {};
      for (const [phase, count] of Object.entries(plan)) {
        const frames = row.frames.filter(f => f.phase === phase)
          .sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
        if (frames.length !== count) return null;
        for (const f of frames) {
          if (!/^ink-bamboo-witch__[a-zA-Z-]+__(loop|windup|active|recovery|hurt|collapse)\d\d\.webp$/.test(f.file || "") ||
              !/^[a-f0-9]{64}$/.test(f.sha256 || "") ||
              f.touches_edge !== false ||
              !Number.isInteger(f.bottom_y) || f.bottom_y < 400 || f.bottom_y > CANVAS_H) return null;
        }
        phases[phase] = frames;
      }
      clips[move] = phases;
    }
    return clips;
  }

  function load() {
    const devOn = root.DEV_MODE?.inkBambooWitchMotion?.(root.location) === true;
    const formalOn = !devOn && root.DEV_MODE?.bossTrialFormalMotion?.(root.location) === true;
    if (!devOn && !formalOn) return Promise.resolve(0);
    const base = formalOn ? "assets/img/stages/bamboo-maze/bosses/ink-bamboo-witch/" : BASE;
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
          const ready = {};
          for (const [phase, frames] of Object.entries(phases)) {
            ready[phase] = [];
            for (const f of frames) {
              const img = new root.Image();
              img.decoding = "async";
              img.src = base + f.file + "?v=" + f.sha256.slice(0, 12);
              try { await img.decode(); } catch { continue; }
              if (img.naturalWidth === CANVAS_W && img.naturalHeight === CANVAS_H)
                ready[phase].push({ img, bottom_y: f.bottom_y, file: f.file });
            }
            if (ready[phase].length !== frames.length) return;
          }
          if (gen !== loadGeneration) return; // unloaded mid-decode: drop late clip
          loaded.set(move, ready);
        }));
        return gen === loadGeneration ? loaded.size : 0;
      }).catch(() => 0);
    return loading;
  }

  // L1-04: true stage exit releases decoded frames. Bumping the generation
  // isolates any in-flight load; the next gated load()/frame() re-loads.
  function unload() {
    loadGeneration++;
    loaded.clear();
    loading = null;
  }

  function supports(e) {
    if (!e || e.type !== "boss" || e.trialBoss?.id !== "ink-bamboo-witch") return false;
    // Victory-sequence pose (game.js startVictorySequence clones the real
    // boss with isClone:true, dying:true, hp:1): the only genuine dying
    // state in the game, and the one the death/collapse clip is for.
    if (e.dying) return true;
    return !e.isClone && !e.clone && !e.isSummon && !e.summon;
  }

  // Shipped BAMBOO_COMBAT hazards are remaining-based (js/bamboo-combat.js:
  // telegraph=h.warningDuration, active cut .28 / shoots .22, recovery .72,
  // c3a shoots recovery 1.20); they carry no t/duration. Slice16 HD probe
  // showed frame() returning null for every official cast under the old
  // duration requirement, so attack candidate frames never drew.
  const PHASE_TOTAL = Object.freeze({
    bambooCut: Object.freeze({ telegraph: 1.05, active: 0.28, recovery: 0.72 }),
    bambooShoots: Object.freeze({ telegraph: 0.34, active: 0.22, recovery: 0.72 })
  });
  function phaseTotal(h) {
    let total = PHASE_TOTAL[h.kind]?.[h.phase];
    if (h.phase === "telegraph" && Number.isFinite(h.warningDuration) && h.warningDuration > 0)
      total = h.warningDuration;
    if (h.phase === "recovery" && h.kind === "bambooShoots" && h.c3a) total = 1.20;
    return total;
  }

  function select(e, elapsed) {
    if (!supports(e)) return null;
    if (e.dying) return { move: "death", phase: "collapse", u: clamp01(1 - (e.vanish ?? 1)) };
    if (e.revealT > 0 || e.freezeT > 0 || e.hp <= 0) return null;
    // Sealed (quiz shield): same sharp candidate locomotion only — no
    // attack/hurt clips and no gameplay change (A16 slice 36).
    if (e.shield) return { move: e.walking ? "walk" : "idle", phase: "loop", time: Number.isFinite(elapsed) ? elapsed : 0 };
    const h = e.hazard;
    if (h && ["bambooCut", "bambooShoots"].includes(h.kind) &&
        ["telegraph", "active", "recovery"].includes(h.phase)) {
      const phase = h.phase === "telegraph" ? "windup" : h.phase;
      if (Number.isFinite(h.remaining) && phaseTotal(h) > 0)
        return { move: h.kind, phase, u: clamp01(1 - h.remaining / phaseTotal(h)) };
      if (h.duration > 0) return { move: h.kind, phase, u: clamp01(h.t / h.duration) };
      return null;
    }
    if (h) return null;
    // V3-I slice10: basic strike wired to the dedicated basicSlash
    // clip (one directed local H3 clip: sleeve cocked back -> single
    // horizontal claw-sleeve sweep -> recovery; no spin, no cast
    // swirl). bambooCut remains the special-hazard clip only.
    if (e.genericBasicVisual) return { move: "basicSlash", phase: e.genericBasicVisual.phase, u: e.genericBasicVisual.u, basic: true };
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
    return { ...pose, img: row.img, index, file: row.file, bottom_y: row.bottom_y };
  }

  function box(pose, height = 220, foot = 0) {
    const scale = height / REF_VISIBLE_H;
    return {
      sx: 0, sy: 0, sw: CANVAS_W, sh: CANVAS_H,
      dx: -ANCHOR_X * scale, dy: foot - pose.bottom_y * scale,
      dw: CANVAS_W * scale, dh: CANVAS_H * scale, scale
    };
  }

  const api = Object.freeze({ load, unload, release: unload, validateManifest, select, sampleIndex, frame, box, FRAME_PLAN, CLIPS, REF_VISIBLE_H });
  root.INK_BAMBOO_WITCH_MOTION = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
