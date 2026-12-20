// V0.8 loopback body art. The current C3A-R1 hazard owns the cast clock.
(() => {
  const root = typeof window !== "undefined" ? window : globalThis;
  const id = "sakura-tengu";
  const base = `art/dev-runtime/img/enemies/${id}/`;
  const loopSeconds = {idle:3.2,chase:1.55};
  const exclusions = {idle:[],chase:[4,5],fan:[3,5]};
  const impact = 6, recovery = 7;
  const clips = new Map();
  let loading = null;
  let loadGeneration = 0; // bumped by unload(); stale decode batches check it
  let loadGateSeen = false; // a gated load() ran once: frame() may re-lazy-load after unload

  function validate(manifest, row) {
    const layout = manifest?.layout;
    const cell = layout?.cell, anchor = layout?.anchor;
    const openingHeight = manifest?.openingHeight;
    if (manifest?.schema !== 1 || manifest.status !== "IN_GAME_TRIAL_PENDING_USER_REVIEW" ||
        cell !== 320 || layout.columns !== 2 || layout.atlas?.[0] !== cell*2 || layout.atlas?.[1] !== cell*4 ||
        !Array.isArray(anchor) || anchor.length !== 2 || anchor[0] !== cell/2 ||
        !Number.isInteger(anchor[1]) || !(openingHeight > 0 && openingHeight < anchor[1] && anchor[1] < cell) ||
        !Object.hasOwn(exclusions,row?.move)) return null;
    const file = `${id}__motion__${row.move}.webp`;
    const {frameTimes:times,sourceDuration:duration,excludedFrames:skipped} = row;
    const expected = exclusions[row.move];
    if (row.path !== base+file || !/^[a-f0-9]{64}$/.test(row.sha256) ||
        !Array.isArray(times) || times.length !== 8 || times[0] !== 0 ||
        times.some((t,i) => !Number.isFinite(t) || (i > 0 && t <= times[i-1])) ||
        !Number.isFinite(duration) || duration <= times.at(-1) ||
        !Array.isArray(skipped) || skipped.length !== expected.length || expected.some((n,i) => n !== skipped[i]) ||
        (row.move === "fan" && (row.sourceImpactFrame !== impact || row.sourceRecoveryFrame !== recovery))) return null;

    // Keep the remaining source intervals in order after removing a cell.
    const timing = [0];
    for (let i = 0; i < times.length; i++)
      timing.push(timing[i]+(skipped.includes(i) ? 0 : (times[i+1] ?? duration)-times[i]));
    return {file,move:row.move,cell,anchor,openingHeight,skipped,timing,revision:row.sha256.slice(0,12)};
  }

  function load() {
    if (!root.DEV_MODE?.sakuraTenguMotion?.(root.location)) return Promise.resolve(0);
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
    const tengu = root.SAKURA_TENGU;
    if (!tengu?.supports(e) || e.hp <= 0 || e.revealT > 0 || e.freezeT > 0) return null;
    // Sealed: candidate locomotion only, no attack clips (A16 slice 36).
    if (e.shield) return {move:e.walking ? "chase" : "idle",time:elapsed};
    const h = e.hazard;
    if (!h) return {move:e.walking ? "chase" : "idle",time:elapsed};
    if (!h.tengu || !Object.hasOwn(tengu.moves,h.kind)) return null;
    const {windup,interval} = tengu.motionTiming;
    let untilRelease;
    switch (h.phase) {
      case "windup":
      case "telegraph":
        untilRelease = h.duration-h.t;
        break;
      case "active":
        // nextBeat advances at launch. A blade already in flight cannot start
        // another windup, and the last launch holds until native recovery.
        if (h.kind === "tenguSweep" || h.nextBeat === h.count) return {move:"fan",index:impact};
        untilRelease = h.nextBeat*interval-h.t;
        if (untilRelease >= windup) return {move:"fan",index:impact};
        break;
      case "recovery":
        return {move:"fan",index:recovery};
      default:
        return null;
    }
    return {move:"fan",u:Math.max(0,Math.min(1,1-untilRelease/windup))};
  }

  function sample(clip, pose) {
    if (pose.index !== undefined) return pose.index;
    const {move,skipped,timing} = clip;
    const loop = move !== "fan";
    const end = loop ? 8 : impact;
    const period = loopSeconds[move];
    const progress = loop ? Math.max(0,pose.time)%period/period : pose.u;
    const time = timing[end]*progress;
    for (let i = end-1; i > 0; i--)
      if (time >= timing[i] && !skipped.includes(i)) return i;
    return 0;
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
  root.SAKURA_TENGU_MOTION = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
