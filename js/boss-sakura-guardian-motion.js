// V0.8 loopback preview. Samples the existing Guardian simulation; never advances it.
(() => {
  const root = typeof window !== "undefined" ? window : globalThis;
  const id = "ancient-sakura-guardian";
  const base = `art/dev-runtime/img/enemies/${id}/`;
  const attackMoves = Object.freeze({guardianRoots:"root-burst",guardianSpread:"root-spread",guardianSweep:"wood-slam"});
  const moves = ["idle","walk",...Object.values(attackMoves)];
  const loopSeconds = {idle:3.2,walk:1.55};
  const frameCount = 8;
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
        !(openingHeight > 0 && openingHeight < cell) || !moves.includes(row?.move)) return null;
    const file = `${id}__motion__${row.move}.webp`;
    const {frameTimes:times, sourceDuration:duration, impactFrame:impact, recoveryFrame:recovery} = row;
    const skipped = row.move === "wood-slam" ? [6] : [];
    if (row.path !== base+file || !/^[a-f0-9]{64}$/.test(row.sha256) ||
        !Array.isArray(times) || times.length !== frameCount || times[0] !== 0 ||
        times.some((t,i) => !Number.isFinite(t) || (i > 0 && t <= times[i-1])) ||
        !Number.isFinite(duration) || duration <= times.at(-1) ||
        !Number.isInteger(impact) || impact < 1 ||
        !Number.isInteger(recovery) || recovery <= impact || recovery >= frameCount ||
        (row.move === "root-burst" && (impact !== 3 || recovery !== 7)) ||
        (row.move === "wood-slam" && (impact !== 5 || recovery !== 6)) ||
        !Array.isArray(row.excludedFrames ?? []) ||
        (row.excludedFrames ?? []).length !== skipped.length || skipped.some((n,i) => n !== row.excludedFrames[i])) return null;
    return {file,move:row.move,cell,anchor,openingHeight,times,duration,impact,recovery,skipped,revision:row.sha256.slice(0,12)};
  }

  function load() {
    if (!root.DEV_MODE?.sakuraGuardianMotion?.(root.location)) return Promise.resolve(0);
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
    if (!root.SAKURA_GUARDIAN?.supports(e) || e.hp <= 0 || e.revealT > 0 || e.freezeT > 0) return null;
    // Sealed: candidate locomotion only, no attack clips (A16 slice 36).
    if (e.shield) return {move:e.walking ? "walk" : "idle",time:elapsed};
    const h = e.hazard;
    if (!h) return {move:e.walking ? "walk" : "idle",time:elapsed};
    const move = h.guardian && attackMoves[h.kind];
    if (!move || !(h.duration > 0) || !["telegraph","active","recovery"].includes(h.phase)) return null;
    return {move,phase:h.phase,beat:h.beat,u:h.t/h.duration};
  }

  function sample(clip, pose) {
    const {times,duration,impact,recovery,skipped} = clip;
    let start = 0, end = times.length, time;
    if (Number.isFinite(pose.time)) {
      const period = loopSeconds[pose.move];
      time = Math.max(0,pose.time)%period/period*duration;
    } else {
      // The root source contains two clean pushes. A returning Guardian's
      // third beat reuses the first push, independently of the prior warning.
      const second = pose.move === "root-burst" && pose.beat === 1;
      const hit = second ? 6 : impact;
      const afterHit = pose.move === "root-burst" && !second ? 4 : recovery;
      if (pose.phase === "telegraph") { start = second ? 4 : 0; end = hit; }
      else if (pose.phase === "active") { start = hit; end = afterHit; }
      else { start = recovery; }
      while (skipped.includes(start)) start++;
      const u = Math.max(0,Math.min(1,pose.u || 0));
      time = times[start]+((times[end] ?? duration)-times[start])*u;
    }
    for (let i = end-1; i > start; i--)
      if (time >= times[i] && !skipped.includes(i)) return i;
    return start;
  }

  function frame(e, elapsed) {
    // Re-entry after unload: a gated load ran once this session, so the
    // first supported frame restarts it (load() itself re-checks the gate).
    if (!clips.size && !loading && loadGateSeen && select(e,elapsed)) load();
    if (!clips.size) return null;
    const pose = select(e,elapsed), clip = clips.get(pose?.move);
    if (!clip) return null;
    return {img:clip.img,index:sample(clip,pose),clip};
  }

  function box({index,clip}, height, foot = 0) {
    const {cell,anchor,openingHeight} = clip;
    const scale = height/openingHeight;
    return {sx:index%2*cell,sy:Math.floor(index/2)*cell,sw:cell,sh:cell,
      dx:-anchor[0]*scale,dy:foot-anchor[1]*scale,dw:cell*scale,dh:cell*scale};
  }

  const api = Object.freeze({load,unload,release:unload,validate,select,sample,frame,box});
  root.SAKURA_GUARDIAN_MOTION = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
