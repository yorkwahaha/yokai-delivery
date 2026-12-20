// V0.8 loopback body art. Read the C2R1 phases without advancing combat.
(() => {
  const root = typeof window !== "undefined" ? window : globalThis;
  const id = "night-sakura-princess";
  const base = `art/dev-runtime/img/enemies/${id}/`;
  const loopSeconds = {idle:3.2,drift:1.65};
  const segments = {
    fan:{telegraph:[0,5],active:[5,7],return:[6,7],recovery:[7,8]},
    blink:{telegraph:[0,4],active:[4,5],recovery:[7,8]}
  };
  const exclusions = {idle:[],drift:[2,3,4],fan:[],blink:[1,2,5,6]};
  const clips = new Map();
  let loading = null;
  let loadGeneration = 0; // bumped by unload(); stale decode batches check it
  let loadGateSeen = false; // a gated load() ran once: frame() may re-lazy-load after unload

  function validate(manifest, row) {
    const layout = manifest?.layout;
    const cell = layout?.cell, anchor = layout?.anchor;
    const openingHeight = manifest?.openingHeight * manifest?.sourceScale;
    if (manifest?.schema !== 1 || manifest.status !== "IN_GAME_TRIAL_PENDING_USER_REVIEW" ||
        cell !== 320 || layout.columns !== 2 || layout.atlas?.[0] !== cell*2 || layout.atlas?.[1] !== cell*4 ||
        !Array.isArray(anchor) || anchor.length !== 2 || !anchor.every(n => Number.isInteger(n) && n > 0 && n < cell) ||
        !(openingHeight > 0 && openingHeight < anchor[1]) || !Object.hasOwn(exclusions,row?.move)) return null;
    const file = `${id}__motion__${row.move}.webp`;
    const {frameTimes:times,sourceDuration:duration,excludedFrames:skipped} = row;
    const expected = exclusions[row.move];
    if (row.path !== base+file || !/^[a-f0-9]{64}$/.test(row.sha256) ||
        !Array.isArray(times) || times.length !== 8 || times[0] !== 0 ||
        times.some((t,i) => !Number.isFinite(t) || (i > 0 && t <= times[i-1])) ||
        !Number.isFinite(duration) || duration <= times.at(-1) ||
        !Array.isArray(skipped) || skipped.length !== expected.length || expected.some((n,i) => n !== skipped[i])) return null;

    // Strip excluded intervals while preserving the relative source timing.
    const timing = [0];
    for (let i = 0; i < times.length; i++) {
      const span = skipped.includes(i) ? 0 : (times[i+1] ?? duration)-times[i];
      timing.push(timing[i]+span);
    }
    return {file,move:row.move,cell,anchor,openingHeight,skipped,timing,revision:row.sha256.slice(0,12)};
  }

  function load() {
    if (!root.DEV_MODE?.sakuraPrincessMotion?.(root.location)) return Promise.resolve(0);
    if (loading) return loading;
    if (typeof root.fetch !== "function" || typeof root.Image !== "function") return Promise.resolve(0);
    loadGateSeen = true;
    const gen = loadGeneration;
    loading = root.fetch(base+"motion-manifest.json",{cache:"no-store"})
      .then(response => response.status === 200 ? response.json() : null)
      .then(async manifest => {
        if (gen !== loadGeneration) return 0; // unloaded while fetching
        if (!Array.isArray(manifest?.clips)) return 0;
        const unique = new Map();
        for (const row of manifest.clips) {
          const clip = validate(manifest,row);
          if (clip && !unique.has(clip.move)) unique.set(clip.move,clip);
        }
        await Promise.all([...unique.values()].map(async clip => {
          const img = new root.Image();
          img.decoding = "async";
          img.src = base+clip.file+"?v="+clip.revision;
          try { await img.decode(); } catch { return; }
          if (gen !== loadGeneration) return; // unloaded mid-decode: drop late clip
          if (img.naturalWidth === clip.cell*2 && img.naturalHeight === clip.cell*4)
            clips.set(clip.move,{...clip,img});
        }));
        return gen === loadGeneration ? clips.size : 0;
      }).catch(() => 0);
    return loading;
  }

  // True stage exit releases decoded atlases. Bumping the generation
  // isolates any in-flight load; the next gated load()/frame() re-loads.
  function unload() {
    loadGeneration++;
    clips.clear();
    loading = null;
  }

  function select(e, elapsed) {
    if (!root.SAKURA_PRINCESS?.supports(e) || e.hp <= 0 || e.dying || e.revealT > 0 || e.freezeT > 0) return null;
    // Sealed: candidate locomotion only, no attack clips (A16 slice 36).
    if (e.shield) return {move:e.walking ? "drift" : "idle",time:elapsed};
    const h = e.hazard;
    if (!h) return {move:e.walking ? "drift" : "idle",time:elapsed};
    if (!h.princess || !(h.duration > 0) || !["telegraph","active","recovery"].includes(h.phase)) return null;
    if (h.kind === "princessBlink") {
      // An invalidated destination goes directly to recovery at the departure point.
      if (!h.arrived) return h.phase === "recovery" ? {move:"idle",time:0} : null;
      return {move:"blink",phase:h.phase,u:h.t/h.duration};
    }
    if (h.kind !== "princessFan" && h.kind !== "princessReturn") return null;
    const phase = h.kind === "princessReturn" && h.leg === "return" && h.phase === "active" ? "return" : h.phase;
    return {move:"fan",phase,u:h.t/h.duration};
  }

  function sample(clip, pose) {
    const {move,skipped,timing} = clip;
    let start, end, progress;
    if (Number.isFinite(pose.time)) {
      [start,end] = [0,8];
      const period = loopSeconds[move];
      progress = Math.max(0,pose.time)%period/period;
    } else {
      [start,end] = segments[move][pose.phase];
      progress = Math.max(0,Math.min(1,pose.u || 0));
    }
    const time = timing[start]+(timing[end]-timing[start])*progress;
    for (let i = end-1; i > start; i--)
      if (time >= timing[i] && !skipped.includes(i)) return i;
    return start;
  }

  function frame(e, elapsed) {
    // Re-entry after unload: a gated load ran once this session, so the
    // first supported frame restarts it (load() itself re-checks the gate).
    if (!clips.size && !loading && loadGateSeen && select(e,elapsed)) load();
    if (!clips.size) return null;
    const pose = select(e,elapsed), clip = clips.get(pose?.move);
    return clip ? {img:clip.img,index:sample(clip,pose),clip} : null;
  }

  const api = Object.freeze({load,unload,release:unload,validate,select,sample,frame});
  root.SAKURA_PRINCESS_MOTION = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
