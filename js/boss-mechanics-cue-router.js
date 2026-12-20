// S3-S8 bossMechanics final-candidate cue router (DEV candidate, R3-C).
// Pure observer: reads the hazard/stepped snapshots the candidate modules
// already produced, decides which REAL per-boss audio file (if any) owns the
// warning / impact / half-phase cue for this frame, and de-duplicates per
// hazard + beat + shot. It never mutates combat state, damage, or timing:
// callers pass snapshots in, cue descriptors out. When it returns
// handled:false the shipped/legacy cue mapping in game.js is untouched.
// Gate: the host only calls observe() under the existing exact loopback
// DEV gate (?dev=1&bossMechanics=1 via DEV_MODE.bossMechanicsEnabled);
// observe() itself also refuses unless input.gate === true.
// CommonJS + browser global BOSS_MECHANICS_CUE_ROUTER.
(function (root) {
  "use strict";

  // Final-boss candidate media per stage. Ids are the c3a-v2 candidate ids
  // from C3A_V2_SIGNATURE.mediaForStage(stage)[3] (final wave), verified to
  // exist under art/dev-runtime with distinct SHA256 (see receipt).
  // S4: mediaForStage("bamboo-maze")[3] is null — the final bamboo demon has
  // no c3a-v2 media. Its shipped actor files under
  // assets/audio/sfx/enemies/bamboo-warden/ are used instead (cut warning /
  // impact only; there is no distinct shipped phase file, so phase is
  // silent rather than reusing another boss's file). The c3a-v2-bamboo-*
  // files belong to the W1/W2 mini waves and are deliberately NOT used here.
  const FINAL_MEDIA = Object.freeze({
    "sakura-pass": Object.freeze({ candidate: "sakuraTenguLab", mediaId: "c3a-v2-flower-tengu" }),
    "bamboo-maze": Object.freeze({
      candidate: "bambooDemon", mediaId: null,
      shipped: Object.freeze({
        warning: "assets/audio/sfx/enemies/bamboo-warden/bamboo-warden__cut-warning.mp3",
        impact: "assets/audio/sfx/enemies/bamboo-warden/bamboo-warden__cut-impact.mp3",
        phase: null
      })
    }),
    "hyakki-kyoto": Object.freeze({ candidate: "shuten", mediaId: "c3a-v2-shuten-doji" }),
    "snow-temple": Object.freeze({ candidate: "snowLion", mediaId: "c3a-v2-snow-lion" }),
    "spirit-ferry": Object.freeze({ candidate: "ferryman", mediaId: "c3a-v2-ghost-ferryman" }),
    "yomi": Object.freeze({ candidate: "yomiCore", mediaId: "c3a-v2-language-core" })
  });

  // Mirrors BOSS_MECHANICS.CANDIDATE_KINDS (js/boss-mechanics.js). Kept local
  // so the router works before/without the dispatcher in tests; the focused
  // tests assert both tables agree for every kind.
  const CANDIDATE_KINDS = Object.freeze({
    sakuraTenguLab: Object.freeze(["tenguSweep", "tenguCombo", "tenguPhantom", "tenguStorm", "tenguDash"]),
    bambooDemon: Object.freeze(["bambooDemonDraft"]),
    shuten: Object.freeze(["shutenDraft"]),
    snowLion: Object.freeze(["snowTemple"]),
    ferryman: Object.freeze(["ferrySweep", "ferryGuide", "ferryRise", "ferryLantern", "ferryPull", "ferryCrossing"]),
    yomiCore: Object.freeze(["yomiCore"])
  });

  // Volumes mirror game.js c3aCue (warning .40 / phase .48 / impact .58);
  // the shipped bamboo pair keeps its existing .40/.65 pairing.
  const VOLUMES = Object.freeze({ warning: 0.40, phase: 0.48, impact: 0.58 });
  const BAMBOO_VOLUMES = Object.freeze({ warning: 0.40, phase: 0.48, impact: 0.65 });

  // Local replica of BOSS_MECHANICS.inferKey (dispatcher wins when present).
  function inferKey(h) {
    if (!h) return null;
    if (h.bossMechanicsCandidate) return h.bossMechanicsCandidate;
    if (h.tenguLab) return "sakuraTenguLab";
    if (h.tengu && (h.kind === "tenguSweep" || h.kind === "tenguCombo")) return "sakuraTenguLab";
    if (h.kind === "bambooDemonDraft") return "bambooDemon";
    if (h.kind === "shutenDraft") return "shuten";
    if (h.kind === "yomiCore") return "yomiCore";
    if (h.ferry) return "ferryman";
    if (h.kind === "snowTemple" && h.candidate) return "snowLion";
    return null;
  }

  function isCandidateHazard(h) {
    const key = inferKey(h);
    return !!key && CANDIDATE_KINDS[key]?.includes(h.kind) === true;
  }

  function cuePath(entry, role) {
    if (!entry) return null;
    if (entry.shipped) return entry.shipped[role] || null;
    return `art/dev-runtime/audio/sfx/enemies/${entry.mediaId}/${entry.mediaId}__${role}.mp3`;
  }

  // Names must satisfy AUDIO.playOptionalCue's gate:
  // /^(shikigami|bamboo|kyoto|c3a)[A-Z_]/ plus loopback for c3a/kyoto names.
  function cueName(entry, role) {
    if (!entry) return null;
    if (entry.shipped) return "bambooWarden" + role[0].toUpperCase() + role.slice(1);
    return `c3a_${entry.mediaId}_${role}`;
  }

  function createRouter(options = {}) {
    const exists = typeof options.exists === "function" ? options.exists : () => true;
    let hazardState = new WeakMap();
    let enemyState = new WeakMap();

    function stateFor(hazard) {
      let s = hazardState.get(hazard);
      if (!s) {
        s = {
          warnedBeats: new Set(), impactedBeats: new Set(),
          shots: 0, lastImpactT: null,
          lastPhase: null, lastIndex: -1,
          introMoveSeen: false
        };
        hazardState.set(hazard, s);
      }
      return s;
    }

    function enemyFlags(enemy) {
      if (!enemy || (typeof enemy !== "object" && typeof enemy !== "function")) return { halfFired: false };
      let f = enemyState.get(enemy);
      if (!f) { f = { halfFired: false }; enemyState.set(enemy, f); }
      return f;
    }

    function reset(enemy) {
      if (enemy) enemyState.delete(enemy);
      else { hazardState = new WeakMap(); enemyState = new WeakMap(); }
    }

    function moveOf(hazard) {
      return hazard.move || hazard.moveId || hazard.kind || null;
    }

    function beatOf(hazard) {
      const b = hazard.index !== undefined ? hazard.index : hazard.beat;
      return Number.isInteger(b) && b >= 0 ? b : 0;
    }

    // Observe one frame. Input:
    // { gate:true, stageId, enemy, hazard, stepped, oldPhase?, inferKey?, isCandidate? }
    // stepped is the owner's step() result for this frame (may be {}).
    // oldPhase is hazard.phase before the step (game.js already captures it).
    // Returns { handled, cues:[{candidate,stageId,move,kind,beat,shot,role,
    // mediaId,path,name,volume}] }. handled=true means the caller should
    // play these cues and suppress its legacy candidate-cue mapping for this
    // enemy/frame, even if cues is empty after de-duplication. handled=false
    // means: play nothing here, legacy untouched.
    function observe(input) {
      const none = { handled: false, cues: [] };
      if (!input || input.gate !== true) return none;
      const { stageId, enemy, hazard } = input;
      const stepped = input.stepped || {};
      const entry = FINAL_MEDIA[stageId];
      if (!entry || !hazard || enemy?.final !== true || enemy.officialWaveBoss === false ||
          enemy.isClone || enemy.clone || enemy.isSummon || enemy.summon || enemy.dying || (enemy.hp != null && enemy.hp <= 0)) return none;
      // Prefer dispatcher verdicts when the host supplies them; otherwise local inference.
      const key = typeof input.inferKey === "string" ? input.inferKey : inferKey(hazard);
      const candidate = typeof input.isCandidate === "boolean"
        ? input.isCandidate : isCandidateHazard(hazard);
      if (!candidate || key !== entry.candidate || !CANDIDATE_KINDS[key]?.includes(hazard.kind)) return none;
      // Own the entire valid candidate frame, including a silent/deduplicated
      // frame, so a duplicate event cannot fall through to the old cue.
      // If required media is unavailable to the resolver, decline as a unit.
      if (!["warning", "impact"].every(role => { const path = cuePath(entry, role); return path && exists(path); })) return none;

      const cues = [];
      const state = stateFor(hazard);
      const flags = enemyFlags(enemy);
      const move = moveOf(hazard);
      const kind = hazard.kind;
      const beat = beatOf(hazard);
      const volumes = entry.shipped ? BAMBOO_VOLUMES : VOLUMES;

      function emit(role, shot = null) {
        const path = cuePath(entry, role);
        if (!path || !exists(path)) return false;
        cues.push({
          candidate: key, stageId, move, kind, beat,
          shot, role,
          mediaId: entry.mediaId || null,
          path, name: cueName(entry, role),
          volume: volumes[role]
        });
        return true;
      }

      function warnOnce(b) {
        if (state.warnedBeats.has(b)) return;
        state.warnedBeats.add(b);
        emit("warning");
      }
      function impactOnce(b) {
        if (state.impactedBeats.has(b)) return;
        state.impactedBeats.add(b);
        emit("impact");
      }
      function phaseOnce() {
        if (flags.halfFired) return;
        flags.halfFired = true;
        emit("phase");
      }

      // --- half-HP phase (once per enemy latch; modules latch themselves,
      // this only mirrors the latch so heals/re-crossings never re-fire) ---
      if (key === "sakuraTenguLab" && (stepped.enragedNow === true || (enemy && enemy._tenguLabEnraged === true))) phaseOnce();
      if (key === "ferryman" && stepped.halfTriggered === true) phaseOnce();
      if (key === "snowLion" && enemy && enemy._snowLionPhase2 === true) phaseOnce();
      if (key === "yomiCore" && hazard.halfShift === true && beat === 0) phaseOnce();
      // S4/S5 one-time intro casts are the half transition cast itself:
      // bambooSeal (S4) / ommaGreatFestival (S5) first sighting.
      if ((key === "bambooDemon" && move === "bambooSeal") ||
          (key === "shuten" && move === "ommaGreatFestival")) {
        if (!state.introMoveSeen) { state.introMoveSeen = true; phaseOnce(); }
      }

      // --- per-candidate event sources (true module semantics) ---
      const cueList = Array.isArray(stepped.cues) ? stepped.cues : [];
      if (key === "bambooDemon" || key === "shuten") {
        // Owners emit bamboo-warning/bamboo-impact (S4) or
        // shuten-warning/shuten-impact (S5) per beat crossing, plus a
        // one-time counter-window at the intro cast's end. The owners can
        // set the impact cue twice for one beat (transition + contact);
        // impactOnce per beat collapses that to exactly one dispatch.
        for (const c of cueList) {
          if (c === "bamboo-warning" || c === "shuten-warning") warnOnce(beat);
          else if (c === "bamboo-impact" || c === "shuten-impact") impactOnce(beat);
          else if (c === "counter-window") phaseOnce();
        }
        // First sighting in telegraph covers casts started outside step()
        // (direct dispatcher start); in-game the started frame warns anyway
        // and warnOnce collapses both to one dispatch.
        if (hazard.phase === "telegraph") warnOnce(beat);
        if (stepped.started) warnOnce(beat);
      } else if (key === "sakuraTenguLab") {
        // Lab + preserved base share warning/impact booleans. Warning fires
        // once per cast (combo shots 2-5 and phantom wave 2 get NO new
        // warning, per player spec); impact fires once per shot launch.
        if (stepped.warning === true || stepped.started) warnOnce(0);
        else if ((hazard.phase === "telegraph" || hazard.phase === "windup") && state.shots === 0) warnOnce(0);
        if (stepped.impact === true) {
          // Same-frame double-observe guard: launches land on distinct
          // hazard.t values; a repeat call at the same t is a duplicate.
          const t = typeof hazard.t === "number" ? hazard.t : null;
          const cap = kind === "tenguCombo" ? 5 : 8;
          if (state.shots < cap && (state.shots === 0 || t !== state.lastImpactT)) {
            const shot = state.shots;
            if (emit("impact", shot)) state.shots += 1;
            state.lastImpactT = t;
          }
        }
      } else if (key === "ferryman") {
        if (stepped.warning === true) warnOnce(beat);
        if (stepped.impact === true) impactOnce(beat);
        if (hazard.phase === "telegraph") warnOnce(beat);
        if (stepped.started) warnOnce(beat);
      } else if (key === "snowLion" || key === "yomiCore") {
        // These owners expose no cue flags; derive from the phase/index
        // transitions the module itself performed this frame.
        const phase = hazard.phase;
        if (phase === "telegraph" && !state.warnedBeats.has(beat)) warnOnce(beat);
        if (phase === "active" && state.lastPhase === "telegraph" && state.lastIndex === beat) {
          impactOnce(beat);
        } else if (phase === "active" && state.lastPhase === null && !state.impactedBeats.has(beat)) {
          impactOnce(beat); // first sighting already active (missed telegraph)
        }
        if (stepped.started) warnOnce(beat);
      }

      state.lastPhase = hazard.phase;
      state.lastIndex = beat;
      return { handled: true, cues };
    }

    return { observe, reset, FINAL_MEDIA, CANDIDATE_KINDS };
  }

  const singleton = createRouter();
  const api = Object.freeze({
    createRouter,
    observe: singleton.observe,
    reset: singleton.reset,
    FINAL_MEDIA,
    CANDIDATE_KINDS,
    inferKey,
    isCandidateHazard,
    cuePath,
    cueName,
    pathsForStage(stageId) {
      const entry = FINAL_MEDIA[stageId];
      if (!entry) return null;
      return {
        mediaId: entry.mediaId || null,
        warning: cuePath(entry, "warning"),
        impact: cuePath(entry, "impact"),
        phase: cuePath(entry, "phase")
      };
    }
  });

  root.BOSS_MECHANICS_CUE_ROUTER = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  return api;
})(typeof window !== "undefined" ? window : globalThis);
