// Boss mechanics lab common runtime (S3-S8 DEV candidates, integrated 2026-12-14).
// One dispatcher over the six gated candidate modules. Normal entry is
// unchanged: when the DEV gate (bossMechanics=1, mapped by game.js to
// options.bossMechanics===true) is off, every entry point here declines
// (start -> undefined fallthrough, step -> null fallthrough) and stamps no
// hazard. World-coordinate judgements are owned by each candidate module;
// this file only routes, stamps ownership, and normalizes render/snapshot
// zones so Canvas and HD-2D draw the same shapes through one projection.
(function (root) {
  "use strict";

  const FILES = {
    sakuraTenguLab: ["SAKURA_TENGU_LAB", "./boss-mechanics-s3-tengu.js"],
    bambooDemon: ["BAMBOO_DEMON_DRAFT", "./boss-mechanics-s4-bamboo.js"],
    shuten: ["SHUTEN_BOSS_DRAFT", "./boss-mechanics-s5-shuten.js"],
    snowLion: ["SNOW_LION_BOSS_MECHANICS", "./boss-mechanics-s6-snow-lion.js"],
    ferryman: ["FERRYMAN_COMBAT", "./boss-mechanics-s7-ferry.js"],
    yomiCore: ["YOMI_CORE_COMBAT", "./boss-mechanics-s8-yomi-core.js"]
  };
  const cache = {};
  function mod(key) {
    const [globalName, file] = FILES[key];
    if (root[globalName]) return root[globalName];
    if (cache[key]) return cache[key];
    if (typeof require === "function" && typeof module !== "undefined") {
      try { cache[key] = require(file); return cache[key]; } catch { return null; }
    }
    return null;
  }

  const CANDIDATE_KINDS = Object.freeze({
    sakuraTenguLab: Object.freeze(["tenguSweep", "tenguCombo", "tenguPhantom", "tenguStorm", "tenguDash"]),
    bambooDemon: Object.freeze(["bambooDemonDraft"]),
    shuten: Object.freeze(["shutenDraft"]),
    snowLion: Object.freeze(["snowTemple"]),
    ferryman: Object.freeze(["ferrySweep", "ferryGuide", "ferryRise", "ferryLantern", "ferryPull", "ferryCrossing"]),
    yomiCore: Object.freeze(["yomiCore"])
  });

  function gateEnabled(options) {
    if (!options || typeof options !== "object") return false;
    if (options.bossMechanics === true || options.bossMechanics === 1 || options.bossMechanics === "1") return true;
    return typeof options.search === "string" && /(?:^|[?&])bossMechanics=1(?:&|$)/.test(options.search);
  }

  function stamp(e, key) {
    const h = e && e.hazard;
    if (h && !h.bossMechanicsCandidate) h.bossMechanicsCandidate = key;
    return h || null;
  }

  function inferKey(h) {
    if (!h) return null;
    if (h.bossMechanicsCandidate) return h.bossMechanicsCandidate;
    if (h.tenguLab) return "sakuraTenguLab";
    if (h.kind === "bambooDemonDraft") return "bambooDemon";
    if (h.kind === "shutenDraft") return "shuten";
    if (h.kind === "yomiCore") return "yomiCore";
    if (h.ferry) return "ferryman";
    if (h.kind === "snowTemple" && h.candidate) return "snowLion";
    return null;
  }

  function isCandidateHazard(h) {
    const key = inferKey(h);
    return !!key && CANDIDATE_KINDS[key].includes(h.kind);
  }

  // S8 candidate has no forced-move option; the lab forces a move by aiming
  // the cast counter at that move's pool slot (pending half-shift untouched).
  function applyYomiForcedMove(e, options) {
    const m = mod("yomiCore");
    const move = options && options.yomiMove;
    if (!m || !move || !m.MOVES || !Object.hasOwn(m.MOVES, move) || e._yomiHalfPending) return;
    const pool = e._yomiHalfShifted ? m.HALF_POOL : m.BASE_POOL;
    const index = Array.isArray(pool) ? pool.indexOf(move) : -1;
    if (index >= 0) e._yomiCoreCast = index;
  }

  // Returns undefined when no candidate owns this enemy (caller falls
  // through to the shipped path unchanged). Otherwise returns the owner's
  // start result verbatim (hazard object, boolean, or null/false safe-skip);
  // a safe-skip never falls through into a shipped cast.
  function start(e, p, options = {}) {
    if (!e || !p || e.hazard || (e.hp || 0) <= 0) return undefined;
    let m = mod("bambooDemon");
    if (m && gateEnabled(options) && m.isBambooDemon(e, options)) {
      const r = m.start(e, p, options); stamp(e, "bambooDemon"); return r;
    }
    m = mod("shuten");
    if (m && gateEnabled(options) && m.isShuten(e, options)) {
      const r = m.start(e, p, options); stamp(e, "shuten"); return r;
    }
    m = mod("snowLion");
    if (m && m.isCandidate(e, options)) {
      const r = m.start(e, p, options); stamp(e, "snowLion"); return r;
    }
    m = mod("ferryman");
    if (m && m.enabled(e, options)) {
      const ok = m.start(e, p, options);
      if (ok) stamp(e, "ferryman");
      return ok ? e.hazard : ok;
    }
    m = mod("yomiCore");
    if (m && m.isCandidate(e, options)) {
      applyYomiForcedMove(e, options);
      const r = m.start(e, p, options); stamp(e, "yomiCore"); return r;
    }
    return undefined;
  }

  function ownStep(key, e, p, dt, options) {
    const m = mod(key);
    if (!m || typeof m.step !== "function") return null;
    if (key === "bambooDemon" && e.hazard?.kind !== "bambooDemonDraft") return null;
    if (key === "shuten" && e.hazard?.kind !== "shutenDraft") return null;
    if (key === "yomiCore" && e.hazard?.kind !== "yomiCore") return null;
    if (key === "ferryman" && !e.hazard?.ferry) return null;
    if (key === "snowLion" && e.hazard?.candidate !== m.TAG) return null;
    const r = m.step(e, p, dt, options);
    if (r) { stamp(e, key); if (key === "snowLion") r.fromSnowLion = true; }
    return r;
  }

  // Auto-start routing mirrors ownStep: the owner's step() starts casts
  // itself, so the host only has to call step on the candidate enemy.
  function step(e, p, dt, options = {}) {
    if (!e) return null;
    const owned = inferKey(e.hazard);
    if (owned && owned !== "sakuraTenguLab") return ownStep(owned, e, p, dt, options);
    if (e.hazard) return null; // foreign hazard: shipped owner keeps it
    let m = mod("bambooDemon");
    if (m && gateEnabled(options) && m.isBambooDemon(e, options)) {
      const r = m.step(e, p, dt, options); if (r) stamp(e, "bambooDemon"); return r;
    }
    m = mod("shuten");
    if (m && gateEnabled(options) && m.isShuten(e, options)) {
      const r = m.step(e, p, dt, options); if (r) stamp(e, "shuten"); return r;
    }
    m = mod("snowLion");
    if (m && m.isCandidate(e, options)) {
      const r = m.step(e, p, dt, options);
      if (r) { stamp(e, "snowLion"); r.fromSnowLion = true; }
      return r; // null = fall through to shipped snow path this frame
    }
    m = mod("ferryman");
    if (m && m.enabled(e, options)) {
      const r = m.step(e, p, dt, options); if (r) stamp(e, "ferryman"); return r;
    }
    m = mod("yomiCore");
    if (m && m.isCandidate(e, options)) {
      applyYomiForcedMove(e, options);
      const r = m.step(e, p, dt, options); if (r) stamp(e, "yomiCore"); return r;
    }
    return null;
  }

  function resetEnemy(e) {
    if (!e) return false;
    const key = inferKey(e.hazard);
    if (!key) return false;
    const m = mod(key);
    if (key === "bambooDemon" || key === "shuten") m?.reset?.(e);
    else if (key === "snowLion") m?.reset?.(e, null);
    else if (key === "ferryman") m?.clear?.(e);
    else if (key === "sakuraTenguLab") m?.resetLabState?.(e);
    else if (key === "yomiCore") {
      delete e.hazard; e.slamT = 0; e.slamRecoverT = 0;
      delete e._yomiCoreCast; delete e._yomiHalfShifted; delete e._yomiHalfPending;
    }
    return true;
  }

  function resetPlayer(player) {
    if (!player) return;
    mod("snowLion")?.reset?.(null, player);
  }

  function resetAll(e, player) {
    resetEnemy(e);
    resetPlayer(player);
  }

  // S4 bamboo prison: walls are visualOnly for damage but solid for
  // movement while the lane is active (candidate handoff F11).
  function wallBlocked(e, x, y, r = 18) {
    const h = e && e.hazard;
    if (!h || inferKey(h) !== "bambooDemon" || h.phase !== "active") return false;
    const lane = h.lanes && h.lanes[h.index];
    for (const w of lane?.walls || []) {
      if (Math.abs(x - w.x) <= (w.rx || 0) + r && Math.abs(y - w.y) <= (w.ry || 0) + r) return true;
    }
    return false;
  }

  const copy = z => (z && typeof z === "object" ? { ...z } : z);

  // Complete world-space zones for one candidate hazard (copies, never live
  // zone aliases). Recovery returns [] for lane-based candidates.
  function renderZones(h) {
    if (!h) return [];
    const key = inferKey(h);
    if (!key) return [];
    const m = mod(key);
    if (!m) return [];
    if (key === "bambooDemon") return (m.snapshotZones ? m.snapshotZones(h) : m.getRenderZones(h)).map(copy);
    if (key === "shuten") return m.getRenderZones(h).map(copy);
    if (key === "snowLion") {
      const lane = h.lanes && h.lanes[h.index];
      const zones = lane ? (Array.isArray(lane.zones) && lane.zones.length ? lane.zones : [lane]) : [];
      return zones.map(z => ({ ...copy(z), phase: h.phase, moveId: h.moveId }));
    }
    if (key === "ferryman") {
      const d = m.diagnosticShapes(h);
      return [
        ...d.shapes.map(s => ({ ...copy(s), preview: false })),
        ...d.preview.map(s => ({ ...copy(s), preview: true, safe: false }))
      ];
    }
    if (key === "yomiCore") return (h.shapes || []).map(z => ({ ...copy(z), phase: h.phase }));
    if (key === "sakuraTenguLab") return (h.shapes || []).map(z => ({ ...copy(z), phase: h.phase }));
    return [];
  }

  function spatialPoints(h) {
    const key = inferKey(h);
    if (key === "snowLion") {
      const m = mod("snowLion");
      if (m?.spatialBoundsPoints) return m.spatialBoundsPoints(h);
    }
    const points = [];
    for (const z of renderZones(h)) {
      if (!Number.isFinite(z.x) || !Number.isFinite(z.y)) continue;
      const r = Math.max(60, z.r || 0, z.paintR || 0, z.rx || 0, z.ry || 0, z.reach || 0);
      points.push({ x: z.x, y: z.y, r });
      if (Number.isFinite(z.endX) && Number.isFinite(z.endY)) points.push({ x: z.endX, y: z.endY, r });
    }
    return points;
  }

  const moveName = (value, id) => typeof value === "string" ? value : (value?.title || value?.name || id);
  function movesByStage() {
    const out = {};
    const lab = mod("sakuraTenguLab");
    if (lab?.MOVES) out["sakura-pass"] = Object.fromEntries(Object.entries(lab.MOVES).map(([id, v]) => [id, moveName(v, id)]));
    const bamboo = mod("bambooDemon");
    if (bamboo?.MOVES) out["bamboo-maze"] = Object.fromEntries(Object.entries(bamboo.MOVES).map(([id, v]) => [id, moveName(v, id)]));
    const shuten = mod("shuten");
    if (shuten?.MOVES) out["hyakki-kyoto"] = Object.fromEntries(Object.entries(shuten.MOVES).map(([id, v]) => [id, moveName(v, id)]));
    const lion = mod("snowLion");
    if (lion?.MOVES) out["snow-temple"] = Object.fromEntries(Object.entries(lion.MOVES).map(([id, v]) => [id, moveName(v, id)]));
    const ferry = mod("ferryman");
    if (ferry?.moves) out["spirit-ferry"] = Object.fromEntries(Object.entries(ferry.moves).map(([id, v]) => [id, moveName(v, id)]));
    const yomi = mod("yomiCore");
    if (yomi?.MOVES) out.yomi = Object.fromEntries(Object.entries(yomi.MOVES).map(([id, v]) => [id, moveName(v, id)]));
    return out;
  }

  const api = Object.freeze({
    gateEnabled, start, step, resetEnemy, resetPlayer, resetAll,
    wallBlocked, renderZones, spatialPoints, movesByStage,
    isCandidateHazard, inferKey, CANDIDATE_KINDS,
    modulesLoaded: () => Object.fromEntries(Object.keys(FILES).map(key => [key, !!mod(key)]))
  });

  root.BOSS_MECHANICS = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  return api;
})(typeof window !== "undefined" ? window : globalThis);
