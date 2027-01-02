// 音訊系統：和風傳統樂器合成器（三味線、太鼓、拍子木、神樂鈴）與衝擊音效
window.AUDIO = (() => {
  let ctx = null;
  let muted = false;
  try { muted = localStorage.getItem("yokai-muted-v1") === "true"; } catch {}
  let suspended = false;
  let bgmStep = 0;
  let bgmTimer = 0;
  let wordClip = null;
  let cancelRecordedWord = null;
  let wordSpeechNonce = 0;
  let wordDucking = false;
  let pauseDucking = false;
  let modalDucking = false;
  let fadeToken = 0;
  let fadePending = false;
  let activeBgm = null;
  let preparedBgm = null;
  let musicShouldPlay = false;
  let bossMusic = false, bossMix = 0;
  const bgmAttempts = new WeakMap();
  const bgmRetryAt = new WeakMap();
  let musicBlockedByPolicy = false;
  function playMusic(audio, retry = false) {
    if (!audio || muted || suspended) return;
    ensureMusicNode(audio);
    if (!audio.paused || bgmAttempts.has(audio) || (!retry && (bgmRetryAt.get(audio) || 0) > Date.now())) return;
    const attempt = {};
    bgmAttempts.set(audio, attempt);
    const failed = error => {
      if (bgmAttempts.get(audio) !== attempt) return;
      if (error?.name === "NotAllowedError" && (audio === activeBgm || audio === preparedBgm))
        musicBlockedByPolicy = true;
      bgmAttempts.delete(audio);
      bgmRetryAt.set(audio, Date.now() + 1200);
    };
    const started = () => {
      if (bgmAttempts.get(audio) !== attempt) return;
      bgmAttempts.delete(audio);
      if (audio === activeBgm || audio === preparedBgm) musicBlockedByPolicy = false;
    };
    try {
      const playback = audio.play();
      if (playback?.then) playback.then(started, failed);
      else started();
    } catch (error) { failed(error); }
  }

  function pauseMusic(track) {
    bgmAttempts.delete(track);
    track.pause();
  }
  const BGM_NORMAL_VOLUME = 0.27;
  const BGM_DUCK_VOLUME = 0.10;
  const BGM_MODAL_VOLUME = 0.16;
  const BGM_PAUSE_VOLUME = 0.055;
  // Each stage selects its own lazy HTMLAudioElement. Keep the original battle
  // track as a fallback, and never fetch four ~4 MB MP3s on the home screen.
  const STAGE_BGM_FILES = Object.freeze({
    "night-town": "assets/audio/bgm/stages/night-town/night-town__parade.mp3",
    "rain-port": "assets/audio/bgm/stages/rain-port/rain-port__battle.mp3",
    "sakura-pass": "assets/audio/bgm/stages/sakura-pass/sakura-pass__battle.mp3",
    "bamboo-maze": "assets/audio/bgm/stages/bamboo-maze/bamboo-maze__battle.mp3"
  });
  // Independent final-Boss BGM slots for Stages 1-4. Drop an authored MP3 at
  // the exact path to override the shared boss__encounter.mp3 fallback.
  const STAGE_BOSS_BGM_FILES = Object.freeze({
    "night-town": "assets/audio/bgm/stages/night-town/night-town__boss.mp3",
    "rain-port": "assets/audio/bgm/stages/rain-port/rain-port__boss.mp3",
    "sakura-pass": "assets/audio/bgm/stages/sakura-pass/sakura-pass__boss.mp3",
    "bamboo-maze": "assets/audio/bgm/stages/bamboo-maze/bamboo-maze__boss.mp3"
  });
  // Shipped Stage 1-4 independent Boss BGMs. Keep empty until each authored MP3
  // ships so public builds never request missing files; local DEV auto-detects
  // dropped files via stage-audio-review/files.json.
  const STAGE_BOSS_BGM_PROVIDED = new Set(window.CONTENT ? Object.keys(STAGE_BOSS_BGM_FILES) : []);
  // Match source loudness first, then intentionally give encounter music
  // a 4.5 dB lead over ordinary battle music. Keep SFX and ending gains intact.
  const BOSS_MUSIC_LIFT_DB = 4.5;
  const BOSS_MUSIC_LIFT = 10 ** (BOSS_MUSIC_LIFT_DB / 20);
  const STAGE_BOSS_TRIM_DB = Object.freeze({
    // S1-S4 recalibrated 2026-12-22 for the six replacement BGM (all
    // normalized near -14.5 LUFS); S5-S8 unchanged. Boss lead stays 4.5 LU.
    "night-town": -.1, "rain-port": -.1, "sakura-pass": -.2, "bamboo-maze": .4,
    "hyakki-kyoto": -1.7, "snow-temple": -.1, "spirit-ferry": -.2, yomi: -.6
  });
  const bossTrackGain = (stageId, event = "boss") =>
    10 ** ((BOSS_MUSIC_LIFT_DB + (event === "final" && stageId === "yomi" ? .5 : STAGE_BOSS_TRIM_DB[stageId] ?? 0)) / 20);
  const musicTrims = new WeakMap();
  const stageBgmTracks = new Map(), failedStageBgm = new Set();
  const stageBossBgmTracks = new Map(), failedStageBossBgm = new Set();
  let originalBattleBgm = null, originalBossBgm = null, currentStageId = null;
  function hasStageBossBgm(stageId) {
    const path = STAGE_BOSS_BGM_FILES[stageId];
    if (!path || failedStageBossBgm.has(stageId)) return false;
    if (STAGE_BOSS_BGM_PROVIDED.has(stageId)) return true;
    if (stageFiles.has(path)) return true;
    const ext = window.STAGE_BOSS_BGM_AVAILABLE;
    if (ext instanceof Set) return ext.has(stageId) || ext.has(path);
    if (Array.isArray(ext)) return ext.includes(stageId) || ext.includes(path);
    return false;
  }
  function selectStageBossBgm(stageId) {
    if (!originalBossBgm && window.BOSS_BGM && ![...stageBossBgmTracks.values()].includes(window.BOSS_BGM))
      originalBossBgm = window.BOSS_BGM;
    if (!hasStageBossBgm(stageId)) {
      window.BOSS_BGM = originalBossBgm;
      return;
    }
    const path = STAGE_BOSS_BGM_FILES[stageId];
    let track = stageBossBgmTracks.get(stageId);
    if (!track) {
      try {
        track = new Audio(window.audioAsset?.(path) || path);
        track.loop = true;
        track.preload = "none";
        musicTrims.set(track, bossTrackGain(stageId));
        trackVolume(track, 0);
        track.addEventListener?.("error", () => {
          failedStageBossBgm.add(stageId);
          if (window.BOSS_BGM === track) window.BOSS_BGM = originalBossBgm;
          if (activeBgm === track) {
            activeBgm = null;
            if (bossMusic && originalBossBgm && !muted && !suspended) {
              bgmAttempts.delete(originalBossBgm);
              playMusic(originalBossBgm, true);
            }
          }
          stageBossBgmTracks.delete(stageId);
          releaseStageTrack(track);
        }, { once: true });
        stageBossBgmTracks.set(stageId, track);
      } catch {
        failedStageBossBgm.add(stageId);
        window.BOSS_BGM = originalBossBgm;
        return;
      }
    }
    window.BOSS_BGM = track;
  }
  function selectStageBgm(stageId) {
    currentStageId = stageId || null;
    // assets.js defines window.BGM before audio.js. Capture that approved
    // fallback exactly once, before replacing the current-stage pointer.
    if (!originalBattleBgm && window.BGM && ![...stageBgmTracks.values()].includes(window.BGM))
      originalBattleBgm = window.BGM;
    selectStageBossBgm(stageId);
    const path = STAGE_BGM_FILES[stageId];
    if (!path || failedStageBgm.has(stageId)) {
      window.BGM = originalBattleBgm;
      return;
    }
    let track = stageBgmTracks.get(stageId);
    if (!track) {
      try {
        track = new Audio(window.audioAsset?.(path) || path);
        track.loop = true;
        track.preload = "none";
        trackVolume(track, BGM_NORMAL_VOLUME);
        track.addEventListener?.("error", () => {
          failedStageBgm.add(stageId);
          if (window.BGM === track) window.BGM = originalBattleBgm;
          if (preparedBgm === track) preparedBgm = originalBattleBgm;
          // updateBgm will switch to the fallback (or synthesized music)
          // on the next frame, without restarting a different stage's song.
          if (activeBgm === track) activeBgm = null;
          stageBgmTracks.delete(stageId);
          releaseStageTrack(track);
        }, { once: true });
        stageBgmTracks.set(stageId, track);
      } catch {
        failedStageBgm.add(stageId);
        window.BGM = originalBattleBgm;
        return;
      }
    }
    window.BGM = track;
  }
  const bgmRamps = new Map();
  const clipBuffers = new Map(), wordBuffers = new Map(), bufferSources = new Set();
  const MAX_WORD_BUFFERS = 32;
  let audioEpoch = 0, wordSource = null;
  let masterBus = null, effectsBus = null;
  const sfxVoices = new Map(), sfxRequests = new Map();
  const localStageAudio = window.DEV_MODE?.isStageLab?.(window.location) === true;
  const stageAudioSource = window.STAGE58_AUDIO;
  const publicStageAudio = !localStageAudio && !!stageAudioSource?.publicByStage &&
    window.CONTENT?.getStage?.("hyakki-kyoto")?.mapReleased === true;
  const stageCatalog = localStageAudio ? stageAudioSource : publicStageAudio ? {byStage:stageAudioSource.publicByStage} : null;
  const stageFiles = new Set(publicStageAudio ? stageAudioSource.publicEntries.map(row=>row.path) : []), stageBadFiles = new Set();
  const stageTracks = new Map(), stageMediaNodes = new WeakMap();
  const musicLevels = new WeakMap();
  const stageReady = new Set(), stageVoices = new Set(), stageCueLast = new Map();
  const expansionVoices = new Map(), expansionBadFiles = new Set();
  let stageAudioId = null, stageMode = "battle", stagePreload = null;
  let stageMusicCurrent = null, stageMusicIncoming = null, stageBlend = 0;
  let stageMusicLevel = BGM_NORMAL_VOLUME;
  let stageEndingComplete = false;
  if ((localStageAudio || (window.DEV_MODE?.isLoopback?.(window.location) && window.DEV_MODE?.isDevMode?.(window.location))) && typeof fetch === "function") {
    fetch("stage-audio-review/files.json")
      .then(response => response.ok ? response.json() : null)
      .then(result => {
        for (const path of result?.files || []) stageFiles.add(path);
        if (currentStageId && !stageAudioId && !bossMusic) selectStageBossBgm(currentStageId);
      })
      .catch(() => {});
  }

  function stageRow(event) {
    return stageCatalog?.byStage?.[stageAudioId]?.[event];
  }

  function hasStageFile(row) {
    return row && stageFiles.has(row.path) && !stageBadFiles.has(row.path);
  }

  function ensureMusicNode(track) {
    if (stageMediaNodes.has(track) || ctx?.state !== "running" || !ctx.createMediaElementSource) return;
    let gain;
    try {
      const level = trackVolume(track);
      gain = ctx.createGain();
      const destination = output(ctx, true);
      gain.connect(destination);
      const source = ctx.createMediaElementSource(track);
      stageMediaNodes.set(track, { source, gain });
      source.connect(gain);
      track.volume = 1;
      trackVolume(track, level);
    } catch {
      if (!stageMediaNodes.has(track)) {
        gain?.disconnect?.();
        stageMediaNodes.set(track, null);
      }
    }
  }

  function trackVolume(track, value) {
    if (value === undefined) return musicLevels.get(track) ?? track.volume;
    musicLevels.set(track, value);
    const level = value * (musicTrims.get(track) ?? (track === window.BOSS_BGM ? BOSS_MUSIC_LIFT : 1));
    const gain = stageMediaNodes.get(track)?.gain.gain;
    if (gain) gain.value = level;
    else track.volume = Math.min(1, level);
  }

  function releaseStageTrack(track) {
    pauseMusic(track);
    track.removeAttribute?.("src");
    track.load?.();
    const nodes = stageMediaNodes.get(track);
    nodes?.source.disconnect?.();
    nodes?.gain.disconnect?.();
    const ramp = bgmRamps.get(track);
    if (ramp && typeof cancelAnimationFrame === "function") cancelAnimationFrame(ramp);
    bgmRamps.delete(track);
  }

  function stageTrack(event) {
    if (stageTracks.has(event)) return stageTracks.get(event);
    const row = stageRow(event);
    if (!hasStageFile(row)) return null;
    try {
      const track = new Audio();
      track.preload = "none";
      track.loop = row.loop;
      if (event === "boss" || event === "final") musicTrims.set(track, bossTrackGain(stageAudioId, event));
      trackVolume(track, 0);
      track.addEventListener("error", () => {
        if (stageTracks.get(event) !== track) return;
        stageBadFiles.add(row.path);
        stageTracks.delete(event);
        if (stageMusicCurrent === track) stageMusicCurrent = null;
        if (stageMusicIncoming === track) stageMusicIncoming = null;
        if (activeBgm === track) activeBgm = null;
        if (preparedBgm === track) preparedBgm = null;
        releaseStageTrack(track);
      }, { once: true });
      if (event === "ending") track.addEventListener("ended", () => { stageEndingComplete = true; }, { once: true });
      stageTracks.set(event, track);
      track.src = row.path;
      return track;
    } catch {
      stageBadFiles.add(row.path);
      return null;
    }
  }

  function clearStageEffects() {
    stagePreload?.abort();
    stagePreload = null;
    for (const row of Object.values(stageCatalog?.byStage?.[stageAudioId] || {})) clipBuffers.delete(row.path);
    for (const voice of stageVoices) {
      try { voice.source?.stop(); } catch {}
    }
    stageReady.clear();
    stageVoices.clear();
    stageCueLast.clear();
  }

  function leaveStageAudio() {
    if (!currentStageId && !stageAudioId) return;
    api.stopSpeech();
    clearStageEffects();
    const leaving = [...stageTracks.values(), ...stageBgmTracks.values(), ...stageBossBgmTracks.values()];
    if (leaving.includes(preparedBgm)) preparedBgm = null;
    for (const track of leaving) releaseStageTrack(track);
    for (const track of [stageMusicCurrent, stageMusicIncoming, activeBgm])
      if (track && track !== preparedBgm) pauseMusic(track);
    if (activeBgm !== preparedBgm) activeBgm = null;
    stageTracks.clear();
    stageBgmTracks.clear();
    stageBossBgmTracks.clear();
    window.BGM = originalBattleBgm;
    window.BOSS_BGM = originalBossBgm;
    currentStageId = stageAudioId = null;
    bossMusic = false;
    bossMix = 0;
    stageMode = "battle";
    stageMusicCurrent = stageMusicIncoming = null;
    stageEndingComplete = false;
    stageBlend = 0;
  }

  function warmStageEffects(ac) {
    if (stagePreload || !stageFiles.size || !ac?.decodeAudioData || typeof AbortController === "undefined") return;
    const rows = Object.values(stageCatalog?.byStage?.[stageAudioId] || {})
      .filter(row => row.kind === "effect" && hasStageFile(row))
      .sort((a, b) => a.priority.localeCompare(b.priority));
    const { signal } = stagePreload = new AbortController();
    let next = 0;
    async function worker() {
      while (!signal.aborted && next < rows.length) {
        const { path } = rows[next++];
        try {
          await loadBuffer(path, ac, signal);
          if (!signal.aborted) stageReady.add(path);
        } catch {
          if (!signal.aborted) stageBadFiles.add(path);
        }
      }
    }
    for (let i = 0; i < 4; i++) worker();
  }

  function playStageCue(event, fallback) {
    const row = stageRow(event);
    if (!row) return fallback();
    const ac = getCtx();
    if (!ac || ac.state !== "running") return;
    warmStageEffects(ac);
    const interval = event === "spawn" ? 3.8 : event === "shot" ? .5 : .12;
    if (ac.currentTime - (stageCueLast.get(event) ?? -Infinity) < interval) return;
    stageCueLast.set(event, ac.currentTime);
    if (stageVoices.size >= 6 ||
        (row.priority === "P1" && [...stageVoices].filter(voice => voice.priority === "P1").length >= 3)) return;
    if (!stageReady.has(row.path)) return fallback();
    const voice = { priority: row.priority };
    stageVoices.add(voice);
    const epoch = stagePreload;
    const done = () => stageVoices.delete(voice);
    if (!playBuffer(row.path, row.volume, {
      isCurrent: () => stagePreload === epoch && stageVoices.has(voice),
      onstart: source => { voice.source = source; },
      onended: done,
      onerror: () => { done(); stageBadFiles.add(row.path); stageReady.delete(row.path); fallback(); }
    })) { done(); fallback(); }
  }

  function updateStageMusic(dt, state) {
    if (state === "won" && (stageEndingComplete || !stageTrack("ending"))) return false;
    if (!stagePreload && stageFiles.size && state !== "won" && state !== "victory") warmStageEffects(getCtx());
    const ambience = state !== "won" && stageTrack("ambience");
    if (ambience) {
      const volume = stageRow("ambience").volume * musicVolume() / BGM_NORMAL_VOLUME;
      trackVolume(ambience, trackVolume(ambience) + (volume - trackVolume(ambience)) * Math.min(1, dt / .22));
      playMusic(ambience);
    }
    const desired = stageTrack(stageMode) ||
      (stageMode === "final" || stageMode === "ending" ? stageTrack("boss") : null) ||
      (stageMode !== "battle" ? window.BOSS_BGM : null) || stageTrack("battle") || window.BGM;
    if (!desired) return false;
    if (stageMusicIncoming !== desired) {
      if (stageMusicIncoming && stageMusicIncoming !== stageMusicCurrent) stageMusicIncoming.pause();
      stageMusicIncoming = desired;
      stageBlend = stageMusicCurrent === desired || !stageMusicCurrent ? 1 : 0;
      bgmAttempts.delete(desired);
    }
    activeBgm = desired;
    const audible = () => !desired.paused && desired.readyState >= 2;
    if (stageMusicCurrent !== desired && stageMusicCurrent && !audible()) playMusic(stageMusicCurrent);
    stageMusicLevel += (musicVolume() - stageMusicLevel) * Math.min(1, dt / .16);
    const level = stageMusicLevel;
    if (desired.paused) trackVolume(desired, level * stageBlend);
    playMusic(desired);
    if (audible()) stageBlend = Math.min(1, stageBlend + dt / 1.1);
    trackVolume(desired, level * stageBlend);
    if (stageMusicCurrent && stageMusicCurrent !== desired) {
      trackVolume(stageMusicCurrent, level * (1 - stageBlend));
      if (stageBlend >= 1) stageMusicCurrent.pause();
    }
    if (stageBlend >= 1 && audible()) stageMusicCurrent = desired;
    if (state === "won" && stageMusicCurrent === desired) {
      for (const [key, track] of stageTracks) if (track !== desired) {
        stageTracks.delete(key);
        releaseStageTrack(track);
      }
    }
    return true;
  }

  function output(ac, speech = false) {
    if (!ac.createDynamicsCompressor) return ac.destination;
    if (!masterBus) {
      masterBus = ac.createGain();
      const compressor = ac.createDynamicsCompressor();
      compressor.threshold.value = -6;
      compressor.knee.value = 3;
      compressor.ratio.value = 12;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.18;
      masterBus.connect(compressor); compressor.connect(ac.destination);
      effectsBus = ac.createGain(); effectsBus.connect(masterBus);
    }
    effectsBus.gain.value = wordDucking ? 0.3 : 1;
    return speech ? masterBus : effectsBus;
  }

  function replaceSfx(name, voice) {
    const old = sfxVoices.get(name);
    if (old) { try { old.stop ? old.stop() : old.pause(); } catch {} }
    sfxVoices.set(name, voice);
  }

  function loadBuffer(path, ac, signal) {
    const isWord = /^assets\/audio\/(?:delivery|words)\//.test(path);
    const cache = isWord ? wordBuffers : clipBuffers;
    let pending = cache.get(path);
    if (pending) {
      if (isWord) { cache.delete(path); cache.set(path, pending); }
      return pending;
    }
    pending = fetch(window.audioAsset?.(path) || path, signal ? { signal } : undefined)
      .then(response => { if (!response.ok) throw new Error(`Audio HTTP ${response.status}`); return response.arrayBuffer(); })
      .then(bytes => ac.decodeAudioData(bytes));
    cache.set(path, pending);
    if (isWord && cache.size > MAX_WORD_BUFFERS) cache.delete(cache.keys().next().value);
    pending.catch(() => { if (cache.get(path) === pending) cache.delete(path); });
    return pending;
  }

  function playBuffer(path, volume, options = {}) {
    if (typeof fetch !== 'function' || (!window.AudioContext && !window.webkitAudioContext)) return false;
    const ac = getCtx();
    if (!ac || !ac.decodeAudioData || !ac.createBufferSource) return false;
    const epoch = audioEpoch;
    const current = () => !muted && !suspended && epoch===audioEpoch && (!options.isCurrent || options.isCurrent());
    loadBuffer(path,ac).then(buffer=>{
      if (!current()) return;
      const source = ac.createBufferSource(), gain = ac.createGain();
      if (options.rate && source.playbackRate) source.playbackRate.value = options.rate;
      source.buffer = buffer;gain.gain.value = volume;
      let tone = null;
      if (options.tone && ac.createBiquadFilter) {
        tone = ac.createBiquadFilter();
        tone.type = "lowpass"; tone.frequency.value = options.tone;
        source.connect(tone);tone.connect(gain);
      } else source.connect(gain);
      gain.connect(output(ac, options.speech));
      bufferSources.add(source);
      source.onended = () => {
        bufferSources.delete(source);
        source.disconnect?.();
        tone?.disconnect?.();
        gain.disconnect?.();
        options.onended?.(source);
      };
      options.onstart?.(source,gain);
      if (options.clipSeconds) source.start(0, options.offset || 0, options.clipSeconds);
      else if (options.offset) source.start(0, options.offset); else source.start();
    }).catch(()=>{ if (current()) options.onerror?.(); });
    return true;
  }

  function stopBuffers() {
    audioEpoch++;
    bufferSources.forEach(source=>{try {source.stop();} catch(e) {}});
    bufferSources.clear();wordSource=null;
    sakuraBossVoice = null;
    sakuraGapAt.clear();
    if (playerHurtVoice) { try { playerHurtVoice.stop ? playerHurtVoice.stop() : playerHurtVoice.pause(); } catch {} playerHurtVoice = null; }
    lastPlayerHurtAt = -Infinity;
    stageVoices.clear();
    expansionVoices.clear();
  }

  function scheduleNote(callback, delay) {
    const epoch = audioEpoch;
    if (muted || suspended) return;
    setTimeout(() => { if (!muted && !suspended && epoch === audioEpoch) callback(); }, delay);
  }

  function musicTracks() {
    return [...new Set([
      window.BGM, window.MAP_BGM, window.BOSS_BGM, originalBattleBgm, originalBossBgm,
      activeBgm, preparedBgm, ...stageBgmTracks.values(), ...stageBossBgmTracks.values(), ...stageTracks.values()
    ].filter(Boolean))];
  }

  function rampMusicVolume(audio, target, duration = 180) {
    if (!audio) return;
    const old = bgmRamps.get(audio);
    if (old && typeof cancelAnimationFrame === "function") cancelAnimationFrame(old);
    bgmRamps.delete(audio);

    const safeTarget = Math.max(0, Math.min(1, target));
    if (audio.paused || typeof requestAnimationFrame !== "function" || typeof performance === "undefined") {
      trackVolume(audio, safeTarget);
      return;
    }

    const start = trackVolume(audio);
    const startedAt = performance.now();
    const step = now => {
      const t = Math.min(1, (now - startedAt) / duration);
      trackVolume(audio, start + (safeTarget - start) * t);
      if (t < 1) {
        bgmRamps.set(audio, requestAnimationFrame(step));
      } else {
        bgmRamps.delete(audio);
      }
    };
    bgmRamps.set(audio, requestAnimationFrame(step));
  }

  function setWordDucking(enabled) {
    wordDucking = enabled;
    if (effectsBus) effectsBus.gain.value = enabled ? 0.3 : 1;
    activeSfx.forEach(audio => {
      const baseVol = Number.isFinite(audio.sfxVolume) ? audio.sfxVolume : 1;
      audio.volume = Math.max(0, Math.min(1, baseVol * (enabled ? 0.3 : 1)));
    });
    const duration = enabled ? 140 : 220;
    musicTracks().forEach(audio => rampMusicVolume(audio, musicTarget(audio), duration));
  }

  function musicVolume() {
    if (pauseDucking) return BGM_PAUSE_VOLUME;
    if (wordDucking) return BGM_DUCK_VOLUME;
    if (modalDucking) return BGM_MODAL_VOLUME;
    return BGM_NORMAL_VOLUME;
  }

  function cancelRamps() {
    for (const id of bgmRamps.values()) {
      if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(id);
    }
    bgmRamps.clear();
  }

  // 死亡淡出的暫停計時必須能作廢，否則重開後會把已經恢復的 BGM 再次停掉。
  function endMusicFade() {
    fadePending = false;
    fadeToken++;
    cancelRamps();
  }

  function restorePlayingVolume() {
    musicTracks().forEach(audio => {
      if (!audio.paused) trackVolume(audio, musicTarget(audio));
    });
  }

  function musicTarget(audio) {
    const level=musicVolume();
    if (audio === stageTracks.get("ambience")) return stageRow("ambience").volume * level / BGM_NORMAL_VOLUME;
    if (stageAudioId && audio === stageMusicIncoming) return level * stageBlend;
    if (stageAudioId && audio === stageMusicCurrent) return level * (stageMusicIncoming ? 1 - stageBlend : 1);
    if(bossMusic && window.BOSS_BGM) {
      if(audio===window.BOSS_BGM)return level*bossMix;
      if(audio===window.BGM)return level*(1-bossMix);
    }
    return level;
  }

  function beginWordSpeech(duck = true) {
    if(portShoreVoice)api.stopPortShoreWave();
    stopWord(!duck);
    const nonce = ++wordSpeechNonce;
    if (duck) setWordDucking(true);
    return nonce;
  }

  function endWordSpeech(nonce) {
    if (nonce !== wordSpeechNonce) return;
    wordClip = null;
    if (wordDucking) setWordDucking(false);
  }

  // 可替換的實體 MP3 音效。檔案不存在／解碼或播放失敗時，會自動退回下方既有 Web Audio 合成音效。
  // 只列出實際提供的檔案；其餘音效直接使用既有合成器，避免首次播放請求缺檔。
  const SFX_FILES = {
    slash: "assets/audio/sfx/slash.mp3",
    boomerang: "assets/audio/sfx/boomerang.mp3",
    ofudaLaunch: "assets/audio/sfx/ofuda.mp3",
    dash: "assets/audio/sfx/dash.mp3",
    needle: "assets/audio/sfx/needle.mp3",
    sanctuary: "assets/audio/sfx/sanctuary.mp3",
    deliverSuccess: "assets/audio/sfx/delivery-success.mp3",
    deliverWrong: "assets/audio/sfx/delivery-wrong.mp3",
    breakShield: "assets/audio/sfx/break-shield.mp3",
    levelUp: "assets/audio/sfx/level-up.mp3",
    skillLv5: "assets/audio/sfx/skilllv5.mp3",
    charmPickup: "assets/audio/sfx/charm-pickup.mp3",
    warningPulse: "assets/audio/sfx/warning-pulse.mp3",
    bossDeath: "assets/audio/sfx/boss-death.mp3",
    // Dedicated final Boss explosion. User drops this MP3 into the path;
    // failure is SILENT (never synthesized) until the real file exists.
    finalBossDeath: "assets/audio/sfx/final-boss-death.mp3",
    // Reserved for the player-supplied slam burst clip; no dummy MP3 required.
    bossSlamImpact: "assets/audio/sfx/boss-slam-impact.mp3",
    // Future rain-port recordings: drop the named OGG files here later.
    rainPortWaterSlamWarn: "assets/audio/sfx/boss/rain_port_water_slam_warn.ogg",
    rainPortWaterSlamImpact: "assets/audio/sfx/boss/rain_port_water_slam_impact.ogg",
    inkTrailDrop: "assets/audio/sfx/skills/ink-trail/ink-trail__drop.mp3",
    inkTrailHit: "assets/audio/sfx/skills/ink-trail/ink-trail__hit.mp3",
    inkTrailAwaken: "assets/audio/sfx/skills/ink-trail/ink-trail__awaken__lv05.mp3",
    inkTrailEcho: "assets/audio/sfx/skills/ink-trail/ink-trail__echo.mp3",
    sealNailDrop: "assets/audio/sfx/skills/seal-nail/seal-nail__drop.mp3",
    sealNailBurst: "assets/audio/sfx/skills/seal-nail/seal-nail__burst.mp3",
    sealNailAwaken: "assets/audio/sfx/skills/seal-nail/seal-nail__awaken__lv05.mp3",
    rainPortTideWarn: "assets/audio/sfx/enemies/ikari-umibozu/ikari-umibozu__tsunami-warn.mp3",
    rainPortTideImpact: "assets/audio/sfx/enemies/ikari-umibozu/ikari-umibozu__tsunami-impact.mp3",
    rainPortFanWarn: "assets/audio/sfx/enemies/ikari-umibozu/ikari-umibozu__fan-warn.mp3",
    rainPortFanSweep: "assets/audio/sfx/enemies/ikari-umibozu/ikari-umibozu__fan-sweep.mp3",
    rainPortVortexWarn: "assets/audio/sfx/enemies/ikari-umibozu/ikari-umibozu__vortex-warn.mp3",
    rainPortVortexPillar: "assets/audio/sfx/enemies/ikari-umibozu/ikari-umibozu__vortex-pillar.mp3",
    rainPortHeavyRain: "assets/audio/sfx/world/rain-port__heavy-rain.mp3",
    sakuraRushWarn: "assets/audio/sfx/enemies/sakura-tengu/sakura-tengu__rush-warn.mp3",
    sakuraRushCast: "assets/audio/sfx/enemies/sakura-tengu/sakura-tengu__rush-cast.mp3",
    sakuraFanWarn: "assets/audio/sfx/enemies/sakura-tengu/sakura-tengu__feather-warn.mp3",
    sakuraFanCast: "assets/audio/sfx/enemies/sakura-tengu/sakura-tengu__feather-cast.mp3",
    sakuraBloomWarn: "assets/audio/sfx/enemies/sakura-tengu/sakura-tengu__root-warn.mp3",
    sakuraBloomImpact: "assets/audio/sfx/enemies/sakura-tengu/sakura-tengu__root-impact.mp3",
    // Codex drop-in replacement slots (8-stage shared player hurt + M7-S3 V4 feather/dash).
    // Remove key from unprovidedSfx once the original MP3 lands at its path.
    playerHurtLight: "assets/audio/sfx/player/player__hurt-light.mp3",
    playerHurtHeavy: "assets/audio/sfx/player/player__hurt-heavy.mp3",
    sakuraV4FeatherCast: "assets/audio/sfx/enemies/sakura-tengu/sakura-tengu__feather-volley.mp3",
    sakuraV4DashCast: "assets/audio/sfx/enemies/sakura-tengu/sakura-tengu__gale-dash.mp3",
    sakuraV4CloneSplit: "assets/audio/sfx/enemies/sakura-tengu/sakura-tengu__clone-split.mp3",
    fanfare: "assets/audio/sfx/fanfare.mp3",
    lose: "assets/audio/sfx/lose.mp3"
  };
  const SFX_VOLUME = {
    slash: 0.72, boomerang: 0.62, fireball: 0.66, thunder: 0.82,
    ofudaLaunch: 0.62,
    dash: 0.68, barrier: 0.72, needle: 0.62, hurt: 0.72,
    gem: 0.42, pickup: 0.62, sanctuary: 0.74, deliverSuccess: 0.78,
    deliverWrong: 0.72, breakShield: 0.82, levelUp: 0.76, warningPulse: 0.78,
    bossDeath: 0.78, finalBossDeath: 0.9, bossSlamImpact: 0.85,
    rainPortWaterSlamWarn: 0.66, rainPortWaterSlamImpact: 0.86,
    inkTrailDrop: .28, inkTrailHit: .58, inkTrailAwaken: .16,
    inkTrailEcho: .48, sealNailDrop: .34, sealNailBurst: .72, sealNailAwaken: .84,
    rainPortTideWarn: .60, rainPortTideImpact: .85, rainPortFanWarn: .55,
    rainPortFanSweep: .73, rainPortVortexWarn: .62, rainPortVortexPillar: .78,
    rainPortHeavyRain: .45,
    sakuraRushWarn:.62,sakuraRushCast:.80,sakuraFanWarn:.58,
    sakuraFanCast:.74,sakuraBloomWarn:.62,sakuraBloomImpact:.82,
    playerHurtLight:.68,playerHurtHeavy:.78,
    sakuraV4FeatherCast:.62,sakuraV4DashCast:.60,sakuraV4CloneSplit:.82,
    skillLv5: 0.88, charmPickup: 0.70, fanfare: 0.75, lose: 0.7
  };
  // Lab only: tame >2kHz sibilance on feather/rush clips, fade prior tell, and rate-limit retriggers.
  const sakuraLabMix = {
    sakuraRushWarn:{volume:.38,rate:1.08}, sakuraRushCast:{volume:.34,rate:1.04,tone:2400,gap:.20},
    sakuraFanWarn:{volume:.34,rate:.96,tone:1800,gap:.20}, sakuraFanCast:{volume:.32,rate:.96,tone:2200,gap:.20},
    sakuraBloomWarn:{volume:.32,rate:1.04}, sakuraBloomImpact:{volume:.38,rate:.98,tone:2400,gap:.45}
  };
  let sakuraBossVoice = null;
  const sakuraGapAt = new Map();
  let playerHurtVoice = null, lastPlayerHurtAt = -Infinity;
  const PLAYER_HURT_HEAVY_OIL = 15, PLAYER_HURT_HEAVY_RATIO = .15, PLAYER_HURT_COOLDOWN = .18;
  function classifyPlayerHurt(actualDamage, maxOil = 100, knock = null) {
    if (typeof actualDamage !== "number" || !Number.isFinite(actualDamage) || actualDamage <= 0) return null;
    const ratio = maxOil > 0 ? actualDamage / maxOil : 0;
    const hasHeavyKnock = !!(knock && ((knock.remaining || 0) >= 90 || (knock.initial || 0) >= 90) && actualDamage >= 12);
    return (actualDamage >= PLAYER_HURT_HEAVY_OIL || ratio >= PLAYER_HURT_HEAVY_RATIO || hasHeavyKnock) ? "heavy" : "light";
  }
  function claimPlayerHurtVoice(voice) {
    if (playerHurtVoice) {
      try { playerHurtVoice.stop ? playerHurtVoice.stop() : playerHurtVoice.pause(); } catch {}
    }
    playerHurtVoice = voice;
  }
  function claimSakuraVoice(source, gain) {
    if (sakuraBossVoice) {
      const old = sakuraBossVoice;
      try {
        if (old.gain) {
          const now = old.gain.context.currentTime;
          old.gain.gain.setTargetAtTime(0, now, .03);
          old.source.stop(now + .15);
        } else {
          old.source.pause();
          activeSfx.delete(old.source);
        }
      } catch {}
    }
    sakuraBossVoice = {source, gain};
  }
  // 預留兩組素材；沒有檔案時退回目前音效，不需放空白 MP3。
  const RANKED_SFX = {slash:'katana',barrier:'barrier',needle:'needle',boomerang:'boom',fireball:'fire',thunder:'thunder'};
  // Reserved cues without recordings. Remove the key when its file ships.
  const unprovidedSfx = new Set([
    'slashBase','needleBase','needleMax',
    'inkTrailDrop','inkTrailHit','inkTrailEcho',
    'rainPortWaterSlamWarn','rainPortWaterSlamImpact'
  ]);
  for(const [name,id] of Object.entries(RANKED_SFX)) for(const rank of ['Base','Max']) {
    if(name==='fireball' && rank==='Max')continue;
    const key=name+rank;
    SFX_FILES[key]=`assets/audio/sfx/${id}-${rank==='Max'?'lv5':'lv1-4'}.mp3`;
    SFX_VOLUME[key]=SFX_VOLUME[name];
  }
  SFX_FILES.fireDragon='assets/audio/sfx/fire-lv5-dragon.mp3';
  SFX_FILES.fireDragonBall='assets/audio/sfx/fire-lv5-ball.mp3';
  SFX_FILES.fireGround='assets/audio/sfx/fire-lv5.mp3';
  SFX_VOLUME.fireDragon=.78;SFX_VOLUME.fireDragonBall=.68;SFX_VOLUME.fireGround=.54;
  // Files are placeholders, not synthesized sounds. A missing cue fails once
  // and remains silent; no fallback taiko, placeholder waveform or repeat 404.
  const SILENT_OPTIONAL_SFX = new Set([
    'inkTrailDrop','inkTrailHit','inkTrailAwaken',
    'inkTrailEcho','sealNailDrop','sealNailBurst','sealNailAwaken',
    'rainPortWaterSlamWarn','rainPortWaterSlamImpact',
    'rainPortTideWarn','rainPortTideImpact','rainPortFanWarn',
    'rainPortFanSweep','rainPortVortexWarn','rainPortVortexPillar',
    'rainPortHeavyRain',
    'sakuraRushWarn','sakuraRushCast','sakuraFanWarn','sakuraFanCast','sakuraBloomWarn','sakuraBloomImpact'
  ]);
  const unavailableSfx = new Set();
  const activeSfx = new Set();

  function playExternalSfx(name, fallback, args, buffered = true, tenguMix = false) {
    if (muted || suspended) return;
    if (unprovidedSfx.has(name)) {
      if (!SILENT_OPTIONAL_SFX.has(name)) fallback(...args);
      return;
    }
    const mix = (tenguMix || window.DEV_BOSS_LAB) && sakuraLabMix[name];
    if (mix?.gap) {
      const now = getCtx()?.currentTime ?? performance.now() / 1000;
      const last = sakuraGapAt.get(name) ?? -Infinity;
      if (now >= last && now - last < mix.gap) return;
      sakuraGapAt.set(name, now);
    }
    const src = SFX_FILES[name];
    const volume = mix?.volume ?? SFX_VOLUME[name] ?? 0.7;
    const channel = mix ? "sakuraLab" : name;
    const request = (sfxRequests.get(channel) || 0) + 1;
    sfxRequests.set(channel, request);
    const release = source => {
      if (mix && sakuraBossVoice?.source === source) sakuraBossVoice = null;
      if (sfxVoices.get(name) === source) sfxVoices.delete(name);
    };
    if (src && buffered && !unavailableSfx.has(name) && playBuffer(src,volume,{
      isCurrent:()=>sfxRequests.get(channel)===request,
      rate:mix?.rate ?? 1,
      tone:mix?.tone,
      onstart:(source,gain)=>mix ? claimSakuraVoice(source,gain) : replaceSfx(name,source),
      onended:release,
      onerror:()=>{
        // Optional cue failures are silent and are never retried through HTMLAudio.
        if (SILENT_OPTIONAL_SFX.has(name)) {
          unavailableSfx.add(name);
        } else playExternalSfx(name,fallback,args,false);
      }
    })) return;
    if (!src || unavailableSfx.has(name)) {
      if (!SILENT_OPTIONAL_SFX.has(name)) fallback(...args);
      return;
    }

    let audio;
    try {
      audio = new Audio(window.audioAsset?.(src) || src);
    } catch (e) {
      unavailableSfx.add(name);
      if (!SILENT_OPTIONAL_SFX.has(name)) fallback(...args);
      return;
    }

    audio.preload = "auto";
    audio.sfxVolume = volume;
    audio.playbackRate = mix?.rate ?? 1;
    audio.volume = audio.sfxVolume * (wordDucking ? 0.3 : 1);
    if (mix) claimSakuraVoice(audio);
    else replaceSfx(name, audio);
    activeSfx.add(audio);
    let fellBack = false;
    const cleanup = () => { activeSfx.delete(audio); release(audio); };
    const useFallback = reason => {
      cleanup();
      if (fellBack || muted || suspended) return;
      // 背景取消不補播；政策拒絕改走已解鎖合成器，但不把 MP3 標成壞檔。
      if (reason?.name === "AbortError") return;
      // Two future water cues are intentionally optional. Even browsers
      // without WebAudio (whose HTMLAudio 404s can report network code 2)
      // must avoid fetching the same missing OGG on every ground slam.
      if (SILENT_OPTIONAL_SFX.has(name)
          || reason?.name === "NotSupportedError" || [3, 4].includes(audio.error?.code)) {
        unavailableSfx.add(name);
      }
      fellBack = true;
      audio.pause();
      if (!SILENT_OPTIONAL_SFX.has(name)) fallback(...args);
    };
    audio.addEventListener("ended", cleanup, { once: true });
    audio.addEventListener("error", useFallback, { once: true });

    try {
      const playResult = audio.play();
      if (playResult && typeof playResult.catch === "function") playResult.catch(useFallback);
    } catch (e) {
      useFallback(e);
    }
  }

  // 接單、提示、送達與誤配都念同一個單字。
  // 164 個正規詞鍵對 ASCII 檔名。下面 11 個長音鍵只是同一詞的別名檔，避免被當成缺檔。
  const WORD_FILES = {
    "ねこ": "neko",
    "いぬ": "inu",
    "うさぎ": "usagi",
    "さかな": "sakana",
    "うみ": "umi",
    "たこ": "tako",
    "つき": "tsuki",
    "ほし": "hoshi",
    "にじ": "niji",
    "りんご": "ringo",
    "おにぎり": "onigiri",
    "ケーキ": "keeki",
    "えき": "eki",
    "ほん": "hon",
    "かさ": "kasa",
    "くるま": "kuruma",
    "ふね": "fune",
    "ひこうき": "hikouki",
    "さくら": "sakura",
    "やま": "yama",
    "はな": "hana",
    "おちゃ": "ocha",
    "ラーメン": "ramen",
    "パン": "pan",
    "とり": "tori",
    "かめ": "kame",
    "かえる": "kaeru",
    "あめ": "ame",
    "かぜ": "kaze",
    "くも": "kumo",
    "きり": "kiri",
    "かみなり": "kaminari",
    "ゆき": "yuki",
    "みぎ": "migi",
    "ひだり": "hidari",
    "まえ": "mae",
    "うしろ": "ushiro",
    "きた": "kita",
    "みなみ": "minami",
    "ひと": "hito",
    "ともだち": "tomodachi",
    "こども": "kodomo",
    "おんなのこ": "onnanoko",
    "おとこのこ": "otokonoko",
    "いえ": "ie",
    "まど": "mado",
    "つくえ": "tsukue",
    "いす": "isu",
    "でんき": "denki",
    "かぞく": "kazoku",
    "へや": "heya",
    "にわ": "niwa",
    "まち": "machi",
    "みち": "michi",
    "はし": "hashi",
    "こうえん": "kouen",
    "がっこう": "gakkou",
    "うえ": "ue",
    "した": "shita",
    "なか": "naka",
    "そと": "soto",
    "ちかく": "chikaku",
    "とおく": "tooku",
    "でんしゃ": "densha",
    "じてんしゃ": "jitensha",
    "えきいん": "ekiin",
    "はる": "haru",
    "なつ": "natsu",
    "あき": "aki",
    "ふゆ": "fuyu",
    "もり": "mori",
    "かわ": "kawa",
    "きょう": "kyou",
    "あした": "ashita",
    "きのう": "kinou",
    "いま": "ima",
    "あさ": "asa",
    "よる": "yoru",
    "ひる": "hiru",
    "じかん": "jikan",
    "ぷん": "pun",
    "いちにち": "ichinichi",
    "あか": "aka",
    "あお": "ao",
    "しろ": "shiro",
    "くろ": "kuro",
    "みどり": "midori",
    "きいろ": "kiiro",
    "おおきい": "ookii",
    "ちいさい": "chiisai",
    "たかい": "takai",
    "ひくい": "hikui",
    "ながい": "nagai",
    "みじかい": "mijikai",
    "あたらしい": "atarashii",
    "ふるい": "furui",
    "おおい": "ooi",
    "すくない": "sukunai",
    "いい": "ii",
    "ひとつ": "hitotsu",
    "ふたつ": "futatsu",
    "みっつ": "mittsu",
    "たくさん": "takusan",
    "すこし": "sukoshi",
    "みず": "mizu",
    "ごはん": "gohan",
    "にく": "niku",
    "やさい": "yasai",
    "たまご": "tamago",
    "くだもの": "kudamono",
    "さけ": "sake",
    "さら": "sara",
    "ちゃわん": "chawan",
    "すし": "sushi",
    "みせ": "mise",
    "おかね": "okane",
    "かいもの": "kaimono",
    "えん": "en",
    "ねだん": "nedan",
    "て": "te",
    "あし": "ashi",
    "め": "me",
    "みみ": "mimi",
    "くち": "kuchi",
    "あたま": "atama",
    "からだ": "karada",
    "は": "ha",
    "いく": "iku",
    "くる": "kuru",
    "もどる": "modoru",
    "はしる": "hashiru",
    "あるく": "aruku",
    "とまる": "tomaru",
    "はいる": "hairu",
    "でる": "deru",
    "みる": "miru",
    "きく": "kiku",
    "たべる": "taberu",
    "のむ": "nomu",
    "いう": "iu",
    "まつ": "matsu",
    "おきる": "okiru",
    "ねる": "neru",
    "うれしい": "ureshii",
    "たのしい": "tanoshii",
    "かなしい": "kanashii",
    "さむい": "samui",
    "あつい": "atsui",
    "すずしい": "suzushii",
    "あたたかい": "atatakai",
    "すき": "suki",
    "きらい": "kirai",
    "じょうず": "jouzu",
    "へた": "heta",
    "しずか": "shizuka",
    "にぎやか": "nigiyaka",
    "ありがとう": "arigatou",
    "すみません": "sumimasen",
    "おはよう": "ohayou",
    "こんにちは": "konnichiwa",
    "こんばんは": "konbanwa",
    "さようなら": "sayounara",
    "はい": "hai",
    "いいえ": "iie",
    // 長音檔名別名。鍵是磁碟上的 Unicode 檔名，對應上面的 ASCII 詞，不是另外 11 個詞。
    "arigatō": "arigatō",
    "gakkō": "gakkō",
    "jōzu": "jōzu",
    "kinō": "kinō",
    "kyō": "kyō",
    "kōen": "kōen",
    "ohayō": "ohayō",
    "sayōnara": "sayōnara",
    "tōku": "tōku",
    "ōi": "ōi",
    "ōkii": "ōkii"
  };
  function stopWord(restoreMusic = true) {
    ++wordSpeechNonce;
    cancelRecordedWord?.();
    if (wordSource) { try { wordSource.stop(); } catch(e) {} wordSource=null; }
    if (wordClip) {
      wordClip.pause();
      try { wordClip.currentTime = 0; } catch (e) {}
      wordClip = null;
    }
    if (restoreMusic && wordDucking) setWordDucking(false);
  }

  // 日本傳統五音音階 (平調子 / 陰旋律)
  // Hirajoshi: Root, +2, +1, +4, +1 -> C, D, Eb, G, Ab
  const SCALE = [0, 2, 3, 7, 8, 12, 14, 15, 19, 20];
  const BASS_SCALE = [-12, -8, -5, 0, 2];

  let contextUnavailable = false, resuming = false;
  function getCtx(fromInput = false) {
    if (muted || suspended) return null;
    if (!ctx) {
      if (contextUnavailable && !fromInput) return null;
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        contextUnavailable = true;
        return null;
      }
    }
    if ((ctx.state === "suspended" || ctx.state === "interrupted") && (!resuming || fromInput)) {
      resuming = true;
      ctx.resume().then(() => {
        if (!muted && !suspended && ctx.state === "running")
          musicTracks().filter(track => !track.paused).forEach(ensureMusicNode);
      }).catch(() => {}).finally(() => { resuming = false; });
    }
    return ctx;
  }

  function noteFreq(semitone, root = 220) {
    return root * Math.pow(2, semitone / 12);
  }

  // 1. 三味線 / 琵琶撥弦音
  function playShamisen(freq, duration = 0.45, vol = 0.12) {
    const ac = getCtx();
    if (!ac || muted) return;
    const now = ac.currentTime;

    // 雙振盪器模擬琴弦泛音
    const osc1 = ac.createOscillator();
    const osc2 = ac.createOscillator();
    const gain = ac.createGain();
    const filter = ac.createBiquadFilter();

    osc1.type = "sawtooth";
    osc2.type = "triangle";

    osc1.frequency.setValueAtTime(freq, now);
    // 撥弦時帶有微幅滑音（撥子按壓效果）
    osc1.frequency.exponentialRampToValueAtTime(freq * 0.995, now + duration);
    osc2.frequency.setValueAtTime(freq * 2, now);

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(2800, now);
    filter.frequency.exponentialRampToValueAtTime(600, now + duration);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(output(ac));

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration);
    osc2.stop(now + duration);
  }

  const taikoNoiseCache = new WeakMap();
  // 2. 和太鼓 (Taiko Bass Drum)
  function playTaiko(pitch = 90, vol = 0.22) {
    const ac = getCtx();
    if (!ac || muted) return;
    const now = ac.currentTime;

    const osc = ac.createOscillator();
    const gain = ac.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.35);

    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    // 拍擊雜訊脈衝 (Stick hit slap) — per-context cached noise buffer
    const noise = ac.createBufferSource();
    let buf = taikoNoiseCache.get(ac);
    if (!buf) {
      buf = ac.createBuffer(1, Math.max(1, Math.floor(ac.sampleRate * 0.04)), ac.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / 300);
      taikoNoiseCache.set(ac, buf);
    }
    noise.buffer = buf;
    const noiseGain = ac.createGain();
    noiseGain.gain.setValueAtTime(vol * 0.7, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    noise.connect(noiseGain);
    noiseGain.connect(output(ac));
    noise.start(now);

    osc.connect(gain);
    gain.connect(output(ac));
    osc.start(now);
    osc.stop(now + 0.4);
  }

  // 3. 拍子木 (Hyoshigi / 劇目開場木塊清脆聲)
  function playHyoshigi(vol = 0.15) {
    const ac = getCtx();
    if (!ac || muted) return;
    const now = ac.currentTime;

    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(1420, now);
    osc.frequency.exponentialRampToValueAtTime(900, now + 0.08);

    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    osc.connect(gain);
    gain.connect(output(ac));
    osc.start(now);
    osc.stop(now + 0.1);
  }

  // 8861 serves this script to the Sound Lab's original-sound buttons.
  // The existing 8872 A/B uses the same isolated DEV save for both arms.
  const originalSfx = (window.location?.origin === "http://127.0.0.1:8861" &&
    globalThis.document?.currentScript?.src === "http://127.0.0.1:8861/legacy/audio.js") ||
    (window.DEV_MODE?.isGemAudioHDReview?.(window.location) &&
      !window.DEV_MODE.spiritGemSfxTrial(window.location));
  const HIT_NORMAL = "assets/audio/sfx/player/player__hit-normal.mp3";
  const HIT_HEAVY = "assets/audio/sfx/player/player__hit-heavy.mp3";
  const GEM_PATH = "assets/audio/sfx/world/world__spirit-gem.mp3";
  // The authored clip peaks at -7.3 dBFS, but its attack is delayed.
  // Lift the transient (+14 dB vs V3) and skip the quiet lead-in.
  const GEM_VOLUME = 1.8;
  const GEM_OFFSET = 0.065;
  const GEM_COOLDOWN = 0.09;
  // Player feedback (M7-AUDIO V3): the fixed-pitch MP3 lacks the old scale
  // movement, so consecutive effective pickups walk a bounded major-pentatonic
  // ladder through the playBuffer rate (same MP3, no new synth).
  // The ladder bounces up/down (never rises forever, top stays moderate) and
  // silence longer than GEM_SCALE_RESET restarts it at the authored base pitch.
  const GEM_SCALE_STEPS = [0, 2, 4, 7, 9]; // major pentatonic, semitones above base
  const GEM_SCALE_RESET = 2;               // seconds of silence before a reset
  let gemVoice = null, lastGemAt = -Infinity;
  let gemScaleIndex = 0, gemScaleDir = 1;
  // gap = seconds since the previous effective trigger (read before lastGemAt updates).
  function gemScaleStep(gap) {
    if (!(gap < GEM_SCALE_RESET)) { gemScaleIndex = 0; gemScaleDir = 1; return GEM_SCALE_STEPS[0]; }
    let next = gemScaleIndex + gemScaleDir;
    if (next > GEM_SCALE_STEPS.length - 1 || next < 0) { gemScaleDir = -gemScaleDir; next = gemScaleIndex + gemScaleDir; }
    gemScaleIndex = next;
    return GEM_SCALE_STEPS[gemScaleIndex];
  }
  function playGemSynth() {
    playSuzu(1320 + Math.random() * 200, 0.04);
  }
  function claimGemVoice(source, gain) {
    if (gemVoice) {
      try {
        const prev = gemVoice;
        const now = prev.gain?.context?.currentTime ?? 0;
        if (prev.gain?.gain?.setTargetAtTime) {
          prev.gain.gain.setTargetAtTime(0, now, 0.02);
          prev.source.stop(now + 0.08);
        } else prev.source.stop?.();
      } catch {}
    }
    gemVoice = { source, gain };
  }
  function warmContactSounds() {
    if (originalSfx || muted || suspended) return;
    const ac = getCtx();
    if (!ac?.decodeAudioData || typeof fetch !== "function") return;
    for (const path of [HIT_NORMAL, HIT_HEAVY, GEM_PATH]) {
      if (!unavailableSfx.has(path)) loadBuffer(path, ac).catch(() => unavailableSfx.add(path));
    }
  }
  function playGemSample() {
    if (muted || suspended) return;
    const ac = getCtx();
    if (!ac) return;
    const now = ac.currentTime;
    if (now >= lastGemAt && now - lastGemAt < GEM_COOLDOWN) return;
    const gapSinceLast = now - lastGemAt;
    lastGemAt = now;
    if (unavailableSfx.has(GEM_PATH)) { playGemSynth(); return; }
    const req = (sfxRequests.get("gem") || 0) + 1;
    sfxRequests.set("gem", req);
    const scaleSemis = gemScaleStep(gapSinceLast); // advance on this effective trigger only
    if (playBuffer(GEM_PATH, GEM_VOLUME, {
      offset: GEM_OFFSET,
      rate: 2 ** (scaleSemis / 12),
      isCurrent: () => sfxRequests.get("gem") === req,
      onstart: (source, gain) => claimGemVoice(source, gain),
      onended: source => { if (gemVoice?.source === source) gemVoice = null; },
      onerror: () => { unavailableSfx.add(GEM_PATH); playGemSynth(); }
    })) return;
    playGemSynth();
  }

  // 4. 神樂鈴 / 仙境金幣叮鈴聲 (Suzu Chime)
  function playSuzu(freq = 1760, vol = 0.08) {
    const ac = getCtx();
    if (!ac || muted) return;
    const now = ac.currentTime;

    [freq, freq * 1.5, freq * 2.05].forEach((f, idx) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f, now + idx * 0.015);
      gain.gain.setValueAtTime(vol, now + idx * 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35 + idx * 0.02);

      osc.connect(gain);
      gain.connect(output(ac));
      osc.start(now + idx * 0.015);
      osc.stop(now + 0.4);
    });
  }

  // Temporary W4 Lab mixes. One short envelope per layer; all source files
  // already ship. Replace the individual event rows when approved takes land.
  let parryCharge=null, parryEpoch=0;
  const parryPreview = {
    charge: [[SFX_FILES.sealNailAwaken,.46,.64,0,.72]],
    burst: [
      ["assets/audio/sfx/enemies/kyoto-box-bellows/kyoto-box-bellows__shot.mp3",.78,1.07,0,.29],
      [SFX_FILES.bossSlamImpact,.63,.93,.06,.32]
    ],
    "boss-wall": [[SFX_FILES.sealNailBurst,.54,.74,0,.36],[SFX_FILES.bossSlamImpact,.64,.79,.04,.43]],
    fire: [
      ["assets/audio/sfx/enemies/kyoto-box-bellows/kyoto-box-bellows__shot.mp3", .62, 1.24, 0, .13],
      [SFX_FILES.bossSlamImpact, .40, 1.38, .075, .14]
    ],
    deflect: [
      [SFX_FILES.sealNailDrop, .74, 1.18, 0, .17],
      ["assets/audio/sfx/enemies/snow-frost-bell-guardian/snow-frost-bell-guardian__frost-bell-impact.mp3",
        .35, 1.53, .045, .24]
    ],
    "boss-hit": [
      [SFX_FILES.sealNailBurst, .48, .86, 0, .33],
      [SFX_FILES.bossSlamImpact, .55, .91, .065, .42]
    ],
    "seal-cast": [
      [SFX_FILES.sealNailAwaken, .44, .78, 0, .58],
      [SFX_FILES.sealNailDrop, .56, .88, .18, .26]
    ],
    "seal-crack": [
      [SFX_FILES.sealNailDrop, .48, .92, 0, .16],
      [SFX_FILES.bossSlamImpact, .30, 1.48, .02, .14]
    ],
    unseal: [
      [SFX_FILES.breakShield, .62, 1.06, 0, .48],
      ["assets/audio/sfx/enemies/snow-frost-bell-guardian/snow-frost-bell-guardian__frost-bell-impact.mp3",
        .36, 1.34, .12, .34]
    ]
  };
  // Original comparison and decode fallback share one cached noise buffer.
  function synthImpact(ac, strong) {
    const now = ac.currentTime;
    try {
      const bus = output(ac);
      const low = ac.createOscillator(), body = ac.createGain();
      low.type = "sine";
      low.frequency.setValueAtTime(strong ? 165 : 205, now);
      low.frequency.exponentialRampToValueAtTime(strong ? 59 : 83, now + (strong ? 0.16 : 0.11));
      body.gain.setValueAtTime(strong ? 0.19 : 0.12, now);
      body.gain.exponentialRampToValueAtTime(0.001, now + (strong ? 0.17 : 0.12));
      low.connect(body); body.connect(bus);
      low.start(now); low.stop(now + (strong ? 0.18 : 0.13));

      if (!impactNoise || impactNoise.sampleRate !== ac.sampleRate) {
        const frames = Math.ceil(ac.sampleRate * 0.07);
        impactNoise = ac.createBuffer(1, frames, ac.sampleRate);
        const samples = impactNoise.getChannelData(0);
        for (let i = 0; i < frames; i++) samples[i] = Math.random() * 2 - 1;
      }
      const attack = ac.createBufferSource(), filter = ac.createBiquadFilter(), bright = ac.createGain();
      attack.buffer = impactNoise;
      filter.type = "bandpass";
      filter.frequency.value = tier === "crit" ? 3400 : 2050;
      filter.Q.value = 0.9;
      bright.gain.setValueAtTime(strong ? 0.17 : 0.11, now);
      bright.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      attack.connect(filter); filter.connect(bright); bright.connect(bus);
      attack.start(now); attack.stop(now + 0.065);
    } catch (_) { /* Unsupported audio device: visual hit feedback still works. */ }
  }
  let impactNoise = null, lastImpactAudioAt = -10;
  let portShoreVoice=null,portShoreUnavailable=false;
  function portShoreCanStart() {
    return !portShoreUnavailable && !muted && !suspended && !wordDucking && !pauseDucking && !modalDucking &&
      !wordSource && !wordClip && !window.speechSynthesis?.speaking &&
      ctx?.state==="running" && ctx.currentTime-lastImpactAudioAt>=.32;
  }
  const legacyStageCueLast = new Map();
  const stageCuePitch = { "hyakki-kyoto": 650, "snow-temple": 1000, "spirit-ferry": 415, yomi: 315 };
  // 5. 戰鬥打擊音效
  const api = {
    playPortShoreWave(volume,canPlay) {
      if(!portShoreCanStart()||portShoreVoice)return false;
      return playBuffer('assets/audio/sfx/stages/rain-port/rain-port__shore-impact.mp3',volume,{
        isCurrent:()=>portShoreCanStart()&&canPlay(),
        onstart:(source,gain)=>{portShoreVoice={source,gain};},
        onended:source=>{if(portShoreVoice?.source===source)portShoreVoice=null;},
        onerror:()=>{portShoreUnavailable=true;}
      });
    },
    stopPortShoreWave() {
      if(!portShoreVoice)return;
      const {source,gain}=portShoreVoice;
      portShoreVoice=null;
      const now=ctx.currentTime;
      gain.gain.setTargetAtTime(0,now,.012);
      try {source.stop(now+.06);} catch {}
    },
    stageEncounterCue(stageId, event, actor) {
      const pitch = stageCuePitch[stageId];
      if (!pitch) return;
      playStageCue(event === "boss" ? "arrival." + actor : event, () => {
        const ac = getCtx();
        if (!ac || ac.state !== "running") return;
        const intervals = { spawn: 3.8, shot: .5, boss: .65 };
        const key = stageId + event;
        if (ac.currentTime - (legacyStageCueLast.get(key) ?? -Infinity) < intervals[event]) return;
        legacyStageCueLast.set(key, ac.currentTime);
        if (event === "boss") playTaiko(48, .18);
        playSuzu(pitch * (event === "shot" ? 1.7 : 1), event === "boss" ? .12 : .035);
      });
    },
    stageLabCue(kind, impact, actor) {
      const event = kind === "kyoto-crossing" ? actor + "-crossing" : kind === "kyoto-rally" ? "rally" : kind;
      const phase=impact ? ".impact" : ".warning";
      if(kind==="mud-pool") return playStageCue(event,()=>{});
      if(kind==="heavy-slash") return playStageCue(event+phase,
        ()=>playStageCue("cinder-burst"+phase,()=>this.synthesizeStageCue("cinder-burst",impact)));
      playStageCue(event + phase, () => this.synthesizeStageCue(kind, impact));
    },
    synthesizeStageCue(kind, impact) {
      if (kind === "soul-splash" || kind === "spirit-tide" || kind === "oar-sweep") {
        if (impact) playTaiko(kind === "spirit-tide" ? 56 : 76, .17);
        playSuzu(kind === "oar-sweep" ? 640 : 890, impact ? .12 : .075);
      } else if (kind === "cinder-burst" || kind === "fault-line" || kind === "eclipse") {
        if (impact) playTaiko(kind === "eclipse" ? 43 : 63, .23);
        else if (kind === "fault-line") playHyoshigi(.16);
        else playSuzu(kind === "eclipse" ? 495 : 1110, .105);
      } else if (kind === "kyoto-rally") {
        playSuzu(impact ? 1120 : 790, .065);
      } else if (kind === "kyoto-crossing") {
        if (impact) playTaiko(72, .21);
        else playHyoshigi(.12);
      } else if (impact) {
        playTaiko(kind === "blizzard-claws" ? 58 : 87, .18);
        playSuzu(kind === "ice-gale" ? 1600 : 1080, .055);
      } else {
        playSuzu(kind === "frost-bell" ? 1010 : 1310, .08);
      }
    },
    stageDefeatCue(final) {
      if (!stageAudioId) return false;
      const core = final && stageAudioId === "yomi";
      playStageCue(core ? "core-collapse" : "death", () => final ? api.finalBossDeath() : api.bossDeath());
      return true;
    },
    startStageEnding() {
      if (stageAudioId !== "yomi" || !stageTrack("ending")) return false;
      stageMode = "ending";
      return true;
    },
    stageEndingActive() {
      return stageMode === "ending" && !!stageTrack("ending");
    },
    leaveStageAudio,
    playExpansionCue(spec, fallback) {
      if (muted || suspended || !spec?.path) return false;
      if (expansionBadFiles.has(spec.path)) {
        fallback?.();
        return false;
      }
      const key = spec.key || (spec.id + ":" + spec.event);
      const priority = spec.priority || "P1";
      const prev = expansionVoices.get(key);
      if (prev) {
        try { prev.source?.stop(); } catch {}
        expansionVoices.delete(key);
      }
      if (expansionVoices.size >= 6 ||
          (priority === "P1" && [...expansionVoices.values()].filter(v => v.priority === "P1").length >= 3)) {
        return false;
      }
      const voice = { key, priority, source: null };
      expansionVoices.set(key, voice);
      const done = () => { if (expansionVoices.get(key) === voice) expansionVoices.delete(key); };
      if (!playBuffer(spec.path, spec.volume ?? 0.65, {
        isCurrent: () => expansionVoices.get(key) === voice,
        onstart: source => { voice.source = source; },
        onended: done,
        onerror: () => { done(); expansionBadFiles.add(spec.path); fallback?.(); }
      })) {
        done();
        fallback?.();
        return false;
      }
      return true;
    },
    activeVoiceCount() {
      return bufferSources.size + activeSfx.size;
    },

    preloadOptionalCue(path) {
      if(!path || muted || suspended || typeof fetch!=="function")return;
      const ac=getCtx();
      if(ac?.decodeAudioData)loadBuffer(path,ac).catch(()=>{});
    },
    bambooParryCue(event) {
      if (muted || suspended || (!window.M7 && !window.DEV_MODE?.isBambooBRBossLabHD2D?.(window.location))) return;
      if (["cancel","charge","burst"].includes(event)) {
        parryEpoch++;
        if(parryCharge) {
          parryCharge.stop();
          parryCharge=null;
        }
        if(event==="cancel") return;
      }
      if (event==="warm") {
        for(const [path] of Object.values(parryPreview).flat()) this.preloadOptionalCue(path);
        return;
      }
      for (const [path,volume,rate,offset,tail] of parryPreview[event] || []) {
        const charge=event==="charge", epoch=parryEpoch;
        playBuffer(path,volume,{rate,offset,clipSeconds:charge ? .83 : (tail+.01)*rate,
          isCurrent:()=>!charge || epoch===parryEpoch,
          onended(source){ if(source===parryCharge) parryCharge=null; },
          onstart(source,gain) {
          const now=gain.context.currentTime;
          if(charge) {
            parryCharge=source;
            source.playbackRate.setValueAtTime(rate,now);
            source.playbackRate.exponentialRampToValueAtTime(1.62,now+.70);
            gain.gain.setValueAtTime(.024,now);
            gain.gain.exponentialRampToValueAtTime(volume,now+.66);
            gain.gain.exponentialRampToValueAtTime(.0001,now+tail);
            return;
          }
          gain.gain.setValueAtTime(volume,now+tail*.38);
          gain.gain.exponentialRampToValueAtTime(.0001,now+tail);
        }});
      }
    },
    playOptionalCue(name, path, volume) {
      // Public Kyoto cues use the stage audio catalog. Keep the legacy
      // optional cue hook available for loopback review only.
      if (!path || unprovidedSfx.has(name) || !/^(M7|shikigami|bamboo|kyoto|c3a)[A-Z_]/.test(name)) return;
      // Only approved canonical Night Town cues may play outside loopback.
      const formalOniCue = /^c3a_(c3a-v2-oni|c3a-oni-rush|c3a-oni-spin)_(warning|phase|impact)$/.exec(name);
      const formalOniPath = formalOniCue && path === `assets/audio/sfx/enemies/${formalOniCue[1]}/${formalOniCue[1]}__${formalOniCue[2]}.mp3`;
      if (/^(kyoto|c3a)/.test(name) && !formalOniPath && !window.DEV_MODE?.isLoopback?.(window.location)) return;
      SFX_FILES[name] ??= path;
      SFX_VOLUME[name] = volume;
      SILENT_OPTIONAL_SFX.add(name);
      playExternalSfx(name, () => {}, []);
    },
    bossDeath() {
      playTaiko(48, 0.3);
      playHyoshigi(0.18);
      [520, 390, 260].forEach((freq, i) => scheduleNote(() => playSuzu(freq, 0.1), i * 140));
    },
    finalBossDeath() {
      // Intentionally empty when the authored MP3 has not yet been supplied.
      // No taiko, noise burst or oscillator may replace the requested sound.
    },
    fanfare() {
      [261.63, 329.63, 392, 523.25].forEach((freq, i) => scheduleNote(() => playShamisen(freq, 0.5, 0.12), i * 180));
      scheduleNote(() => playSuzu(1046.5, 0.12), 600);
    },
    lose() {
      [392, 329.63, 261.63, 196].forEach((freq, i) => scheduleNote(() => playShamisen(freq, 0.6, 0.1), i * 240));
    },
    // 燈油耗盡：BGM 淡出後停止（updateBgm 在 lampout 狀態不再重新啟動音樂）。
    fadeOutMusic(duration = 700) {
      musicShouldPlay = false;
      fadePending = true;
      const token = ++fadeToken;
      musicTracks().forEach(audio => { if (!audio.paused) rampMusicVolume(audio, 0, duration); });
      setTimeout(() => {
        if (token !== fadeToken || !fadePending) return;
        fadePending = false;
        if (musicShouldPlay) return;
        musicTracks().forEach(audio => { if (!audio.paused) pauseMusic(audio); });
      }, duration + 30);
    },
    // Stop only on entry to results, not on the boss death cinematic.
    stopBossMusic() {
      if (stageAudioId) {
        clearStageEffects();
        if (api.stageEndingActive()) {
          const ambience = stageTracks.get("ambience");
          if (ambience) {
            stageTracks.delete("ambience");
            releaseStageTrack(ambience);
          }
          return;
        }
        leaveStageAudio();
      }
      bossMusic = false; bossMix = 0; musicShouldPlay = false;
      musicTracks().forEach(audio => { if (!audio.paused) pauseMusic(audio); });
      activeBgm = null;
    },
    // 重玩或回到地圖時，音樂從頭開始，不接著上一局的進度。
    restartMusic() {
      endMusicFade();
      pauseDucking = false;
      modalDucking = false;
      bossMusic = false; bossMix = 0;
      musicTracks().forEach(audio => {
        if (audio !== preparedBgm) {
          audio.pause();
          try { audio.currentTime = 0; } catch {}
        }
        bgmAttempts.delete(audio);
      });
      activeBgm = preparedBgm;
      preparedBgm = null;
      if (stageAudioId) {
        clearStageEffects();
        stageMode = "battle";
        stageEndingComplete = false;
        stageMusicCurrent = activeBgm;
        stageMusicIncoming = null;
        stageBlend = 0;
        stageMusicLevel = musicVolume();
      }
      if (activeBgm) trackVolume(activeBgm, musicVolume());
      bgmStep = 0;
      bgmTimer = 0;
      musicShouldPlay = !!activeBgm;
    },
    init(fromInput = false) {
      const ac = getCtx(fromInput);
      if (musicShouldPlay && !muted && !suspended) playMusic(activeBgm, true);
      return ac;
    },
    // Invoked only from player keyboard/touch/controller actions.
    // A visible game that was muted by a blur/focus transition must not
    // remain silent indefinitely; keep intentional mute and hidden-tab rules.
    warmContactSounds,
    unlockFromInput() {
      if (typeof document !== "undefined" && document.hidden) return false;
      if (suspended) this.setSuspended(false);
      if (muted) return false;
      this.init(true);
      const desired = activeBgm || preparedBgm || (musicShouldPlay ? window.BGM : null);
      if (desired) playMusic(desired, true);
      const ambience = stageTracks.get("ambience");
      if (ambience?.paused && musicShouldPlay) playMusic(ambience, true);
      return true;
    },
    needsAudioGesture: () => !muted && musicBlockedByPolicy,
    isSuspended: () => suspended,
    prepareMusic(state, stageId) {
      if (state === "play" && stageId) {
        if (currentStageId !== stageId) leaveStageAudio();
        if (stageCatalog?.byStage?.[stageId]) stageAudioId = stageId;
        selectStageBgm(stageId);
      }
      if (muted || suspended) return;
      preparedBgm = state === 'overworld' ? (window.MAP_BGM || window.BGM) : stageTrack("battle") || window.BGM;
      if (preparedBgm) {
        try { preparedBgm.currentTime = 0; } catch {}
        trackVolume(preparedBgm, musicVolume());
        playMusic(preparedBgm, true);
      }
    },
    dropPrepared() {
      const audio = preparedBgm;
      preparedBgm = null;
      if (audio && !audio.paused) pauseMusic(audio);
    },
    preloadWords(words) {
      const ac = getCtx();
      if (!ac || typeof fetch !== 'function' || !ac.decodeAudioData) return;
      // 一次只收呼叫端點名的詞。不把別名檔或整包 175 首拉進來。
      if (!Array.isArray(words) || words.length > 40) return;
      // Lv5 dragon clips load at first use, never with the initial vocabulary.
      const standardSfx=Object.entries(SFX_FILES)
        // This player-supplied file isn't available yet; load only on slam.
        .filter(([key])=>!['fireDragon','fireDragonBall','fireGround','bossSlamImpact','charmPickup','finalBossDeath',
          ...SILENT_OPTIONAL_SFX,...unprovidedSfx].includes(key))
        .map(([,file])=>file);
      const paths = [
        ...words.map(w => {
          if (window.DELIVERY_FISH_AUDIO?.forceJapaneseTTS?.(w.jp)) return null;
          const fishPath = window.DELIVERY_FISH_AUDIO?.pathFor?.(w.jp);
          const file = WORD_FILES[w.jp];
          return fishPath || (file ? `assets/audio/words/${file}.mp3` : null);
        }).filter(Boolean),
        ...new Set(standardSfx)
      ];
      let next = 0;
      const worker = async()=>{while(next<paths.length){const path=paths[next++];try {await loadBuffer(path,ac);}catch(e){}}};
      for(let i=0;i<4;i++) worker();
    },
    setSuspended(value) {
      suspended = value;
      if (!suspended) {
        getCtx();
        musicTracks().forEach(track => bgmRetryAt.delete(track));
        return;
      }
      stopBuffers();
      musicShouldPlay = false;
      for (const id of bgmRamps.values()) {
        if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(id);
      }
      bgmRamps.clear();
      musicTracks().forEach(pauseMusic);
      stopWord(false);
      wordDucking = false;
      window.speechSynthesis?.cancel();
      activeSfx.forEach(audio => audio.pause());
      activeSfx.clear();
      if (ctx?.state === "running") ctx.suspend?.().catch(() => {});
    },
    isMuted: () => muted,
    stopSpeech() {
      stopWord();
      window.speechSynthesis?.cancel();
    },
    toggleMute() {
      muted = !muted;
      try { localStorage.setItem("yokai-muted-v1", String(muted)); } catch {}
      for (const id of bgmRamps.values()) {
        if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id);
      }
      bgmRamps.clear();
      musicTracks().forEach(audio => { trackVolume(audio, musicTarget(audio)); });
      if (muted) musicTracks().forEach(pauseMusic);
      else {
        getCtx(true);
        if (musicShouldPlay && activeBgm) playMusic(activeBgm, true);
      }
      if (muted) {
        stopBuffers();
        stopWord();
        if (window.speechSynthesis) window.speechSynthesis.cancel();
        activeSfx.forEach(audio => {
          try { audio.pause(); } catch (e) {}
        });
        activeSfx.clear();
      }
      return muted;
    },

    // 揮刀斬擊
    slash() {
      const ac = getCtx();
      if (!ac || muted) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(580, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.12);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(gain);
      gain.connect(output(ac));
      osc.start(now);
      osc.stop(now + 0.14);
    },

    // Approved spirit-blade pair. The swing keeps its own cue.
    // Limited to one voice per 90ms even if many opponents were hit together.
    impact(tier = "normal") {
      const ac = getCtx();
      if (!ac || muted || suspended) return;
      const now = ac.currentTime;
      if (now < lastImpactAudioAt + 0.09) return;
      lastImpactAudioAt = now;
      const strong = tier === "crit" || tier === "heavy";
      const path = strong ? HIT_HEAVY : HIT_NORMAL;
      if (!originalSfx && !unavailableSfx.has(path) && playBuffer(path, 1, {
        isCurrent: () => lastImpactAudioAt === now,
        onerror: () => { unavailableSfx.add(path); synthImpact(ac, strong); }
      })) return;
      synthImpact(ac, strong);
    },

    // 符咒發射（既有上升音）。爆炸另走 ofudaBurst，不共用這段。
    boomerang() {
      const ac = getCtx();
      if (!ac || muted) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(380, now);
      osc.frequency.exponentialRampToValueAtTime(740, now + 0.14);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(gain);
      gain.connect(output(ac));
      osc.start(now);
      osc.stop(now + 0.16);
    },

    // 符咒爆炸。合成音，不登記缺檔路徑，避免每次爆破去要尚未提供的 MP3。
    ofudaBurst() {
      const ac = getCtx();
      if (!ac || muted) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.2);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(output(ac));
      osc.start(now);
      osc.stop(now + 0.24);
    },

    // 狐火燃燒
    fireball() {
      const ac = getCtx();
      if (!ac || muted) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.2);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(output(ac));
      osc.start(now);
      osc.stop(now + 0.23);
    },

    // 落雷轟擊
    thunder() {
      const ac = getCtx();
      if (!ac || muted) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(35, now + 0.35);
      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      osc.connect(gain);
      gain.connect(output(ac));
      osc.start(now);
      osc.stop(now + 0.4);
      playTaiko(75, 0.25);
    },

    // 衝刺風鳴
    dash() {
      const ac = getCtx();
      if (!ac || muted) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.16);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      osc.connect(gain);
      gain.connect(output(ac));
      osc.start(now);
      osc.stop(now + 0.18);
    },

    // 淨化靈陣（深層除魔震波）
    barrier() {
      const ac = getCtx();
      if (!ac || muted) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.32);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.connect(gain);
      gain.connect(output(ac));
      osc.start(now);
      osc.stop(now + 0.36);
    },

    // 破魔靈針（清脆高速穿雲嘯音）
    needle() {
      const ac = getCtx();
      if (!ac || muted) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(1420, now + 0.08);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain);
      gain.connect(output(ac));
      osc.start(now);
      osc.stop(now + 0.1);
    },

    // 擊中受傷（單一聲道、防爆音／防重疊，輕傷與重傷共用）
    hurt(severityOrDamage) {
      const sev = severityOrDamage === "heavy" || severityOrDamage === "light"
        ? severityOrDamage
        : typeof severityOrDamage === "number"
          ? (classifyPlayerHurt(severityOrDamage) || "light")
          : "light";
      return playPlayerHurt(sev);
    },

    // 拾取靈玉 / 經驗
    gem() {
      if (!originalSfx) return playGemSample();
      playGemSynth();
    },

    // 接取委託音效（輕快和紙與鈴鐺音，區別於送達大吉）
    pickup() {
      playSuzu(1560, 0.08);
      scheduleNote(() => playShamisen(noteFreq(2, 260), 0.22, 0.08), 40);
    },

    // Tail-kill cut-in: short low sweep; the authored death sound follows the image.
    finisherCue() {
      const ac=getCtx();if(!ac||muted||suspended||ac.state!=="running")return;
      const t=ac.currentTime, osc=ac.createOscillator(), gain=ac.createGain();
      osc.type="sine";osc.frequency.setValueAtTime(220,t);osc.frequency.exponentialRampToValueAtTime(42,t+1.45);
      gain.gain.setValueAtTime(.001,t);gain.gain.exponentialRampToValueAtTime(.14,t+.1);gain.gain.exponentialRampToValueAtTime(.001,t+1.7);
      osc.connect(gain);gain.connect(output(ac));osc.start(t);osc.stop(t+1.75);
      playTaiko(60,.14);
    },
    // 續命燈油：短上行鈴音，與普通靈玉及委託拾取區分。
    oilRecover() {
      playSuzu(980, 0.12);
      scheduleNote(() => playSuzu(1470, 0.10), 65);
      scheduleNote(() => playSuzu(1960, 0.07), 130);
    },

    // 結界啟動音效（神道清聖結界）
    sanctuary() {
      playSuzu(2100, 0.2);
      playHyoshigi(0.18);
    },

    // 第一關：Fish Audio 兩組聲線（query fishVoice=a/b/google 切換）；檔案失敗退回 Google 日語／系統日語 TTS。
    // 其他關卡保留舊 MP3，若無檔案或失敗也走日語 TTS。
    speakRecorded(path, done) {
      if (muted || suspended) { done("gesture"); return; }
      if (!path) { done("failed"); return; }
      window.speechSynthesis?.cancel();
      const nonce = beginWordSpeech(false);
      let timeout;
      let settled = false;
      const current = () => nonce === wordSpeechNonce && !settled;
      const finish = status => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        cancelRecordedWord = null;
        if (nonce === wordSpeechNonce) {
          if (status !== "heard") stopWord();
          else endWordSpeech(nonce);
        }
        done(status);
      };
      cancelRecordedWord = () => finish("interrupted");
      timeout = setTimeout(() => finish("failed"), 6500);
      const playMedia = () => {
        if (!current()) return;
        try {
          const audio = wordClip = new Audio(window.audioAsset?.(path) || path);
          audio.onended = () => { if (current()) finish("heard"); };
          audio.onerror = () => { if (current()) finish("failed"); };
          Promise.resolve(audio.play()).catch(error => {
            if (current()) finish(error?.name === "NotAllowedError" ? "gesture" : "failed");
          });
        } catch { finish("failed"); }
      };
      if (getCtx()?.state !== "running" || !playBuffer(path, 1, {
        speech: true,
        isCurrent: current,
        onstart: source => { wordSource = source; },
        onended: () => {
          if (!current() || muted || suspended) return;
          wordSource = null;
          finish("heard");
        },
        onerror: playMedia
      })) playMedia();
      return () => { if (current()) stopWord(); };
    },
    speak(text, { duck = true } = {}) {
      if (muted || suspended) return;
      const forceGoogle = window.DELIVERY_FISH_AUDIO?.forceJapaneseTTS?.(text) || false;
      const fishPath = !forceGoogle ? window.DELIVERY_FISH_AUDIO?.pathFor?.(text) : null;
      const file = WORD_FILES[text];
      const path = forceGoogle ? null : fishPath || (file ? `assets/audio/words/${file}.mp3` : null);
      const sayFallback = nonce => {
        if (nonce !== wordSpeechNonce) return;
        if (wordClip) {
          try { wordClip.pause(); } catch (e) {}
          wordClip = null;
        }
        if (!(window.speechSynthesis && window.SpeechSynthesisUtterance)) {
          endWordSpeech(nonce);
          return;
        }
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = "ja-JP";
        u.rate = 0.92;
        // Chrome 有 Google 日本語聲線時優先使用，否則使用瀏覽器提供的日語聲線。
        try {
          const japanese = (window.speechSynthesis.getVoices?.() || [])
            .filter(voice => /^ja(?:-|_|$)/i.test(voice.lang || ""));
          u.voice = japanese.find(voice => /google/i.test(voice.name || "")) || japanese[0] || null;
        } catch (_) {}
        let speechGuard = null;
        const finishSpeech = () => {
          if (speechGuard !== null && typeof clearTimeout === "function") {
            clearTimeout(speechGuard);
            speechGuard = null;
          }
          endWordSpeech(nonce);
        };
        u.onend = finishSpeech;
        u.onerror = finishSpeech;
        if (typeof setTimeout === "function") {
          speechGuard = setTimeout(finishSpeech, Math.max(4500, String(text || "").length * 450 + 2500));
        }
        window.speechSynthesis.speak(u);
      };
      if (path) {
        if (window.speechSynthesis) window.speechSynthesis.cancel();
        const nonce = beginWordSpeech(duck);
        let fell = false;
        const failToSpeech = () => {
          if (fell || nonce !== wordSpeechNonce) return;
          fell = true;
          sayFallback(nonce);
        };
        const playMedia = () => {
          if (nonce !== wordSpeechNonce) return;
          try {
            const audio = wordClip = new Audio(window.audioAsset?.(path) || path);
            audio.onended = () => endWordSpeech(nonce);
            audio.onerror = failToSpeech;
            const result = audio.play();
            if (result && typeof result.catch === "function") result.catch(() => failToSpeech());
          } catch (e) { failToSpeech(); }
        };
        if (playBuffer(path,1,{
          speech:true,
          isCurrent:()=>nonce===wordSpeechNonce,
          onstart:source=>{wordSource=source;},
          onended:()=>{if(nonce===wordSpeechNonce)wordSource=null;endWordSpeech(nonce);},
          onerror:playMedia
        })) return;
        playMedia();
        return;
      }
      const nonce = beginWordSpeech(duck);
      sayFallback(nonce);
    },

    // 送達正確（拍子木 + 神樂鈴大吉）
    deliverSuccess() {
      playHyoshigi(0.2);
      scheduleNote(() => playSuzu(1760, 0.14), 60);
      scheduleNote(() => playShamisen(noteFreq(7, 260), 0.4, 0.15), 140);
    },

    // 送達錯誤 / 誤配妖怪召喚
    deliverWrong() {
      const ac = getCtx();
      if (!ac || muted) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.exponentialRampToValueAtTime(65, now + 0.3);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(gain);
      gain.connect(output(ac));
      osc.start(now);
      osc.stop(now + 0.35);
    },

    // 破防成功
    breakShield() {
      playHyoshigi(0.25);
      playSuzu(2200, 0.16);
      playTaiko(110, 0.2);
    },

    // 升級音效
    levelUp() {
      [0, 4, 7, 12].forEach((s, idx) => {
        scheduleNote(() => playShamisen(noteFreq(s, 293), 0.5, 0.13), idx * 80);
      });
      scheduleNote(() => playSuzu(1980, 0.15), 320);
    },

    // 單次、固定音調的百鬼夜行預警。
    warningPulse() {
      playTaiko(70, 0.26);
      playHyoshigi(0.22);
    },

    // Prepare the final encounter music before requesting playback.
    prepareBossMusic() {
      if (stageAudioId) return;
      if (currentStageId) selectStageBossBgm(currentStageId);
      const boss = window.BOSS_BGM;
      if (!boss) return;
      if (boss.preload !== "auto") {
        boss.preload = "auto";
        try { boss.load(); } catch {}
      }
    },
    // Latch the final encounter music until victory/results or a new run.
    startBossMusic() {
      if (stageAudioId) {
        if (stageMode === "battle") stageMode = "boss";
        return;
      }
      if (bossMusic) return;
      if (currentStageId) selectStageBossBgm(currentStageId);
      bossMusic = true; bossMix = 0;
      const boss = window.BOSS_BGM;
      if (boss && !muted && !suspended) {
        trackVolume(boss, 0);
        bgmAttempts.delete(boss);
        playMusic(boss, true);
      }
    },

    // 背景音樂：MAP 地圖、依關卡選曲、最終 Boss 登場後切換決戰曲。
    // 外部檔不存在時才退回日式五音程序化循環。
    updateBgm(dt, state, elapsed, dawnTime) {
      if (suspended || state === "lampout") return;
      // 手勢裡 prepareMusic 已經 play() 的那一軌，在場景真正切過去之前不要被選單幀暫停。
      if (preparedBgm && !muted) {
        if (fadePending) {
          endMusicFade();
          trackVolume(preparedBgm, musicVolume());
        }
        musicShouldPlay = true;
        musicTracks().forEach(audio => { if (audio !== preparedBgm && !audio.paused) pauseMusic(audio); });
        activeBgm = preparedBgm;
        playMusic(preparedBgm);
        return;
      }
      const paused = state === "pause";
      const modal = state === "fusion" || state === "charmswap";
      if (pauseDucking !== paused || modalDucking !== modal) {
        pauseDucking = paused;
        modalDucking = modal;
        musicTracks().forEach(audio => rampMusicVolume(audio, musicTarget(audio), 220));
      }
      // 融合確認與御守替換維持同一條 BGM，只輕度 duck。暫停音軌會在關閉時重播並和 Boss 交叉淡出重疊。
      // Keep boss music through the final death/victory cinematic; end at results.
      const isMusicActive = (state === "play" || state === "levelup" || state === "charmswap" || state === "fusion" || state === "pause" || state === "overworld" || state === "victory" ||
        (state === "won" && stageMode === "ending" && !stageEndingComplete && api.stageEndingActive()));
      musicShouldPlay = isMusicActive && !muted;
      if (muted || !isMusicActive) {
        musicTracks().forEach(audio => {
          if (!audio.paused) pauseMusic(audio);
        });
        activeBgm = null;
        return;
      }
      if (fadePending) {
        endMusicFade();
        restorePlayingVolume();
      }
      if (stageAudioId && state !== "overworld" && updateStageMusic(dt, state)) return;

      const boss = state !== 'overworld' && bossMusic && window.BOSS_BGM;
      if (boss) {
        const crossfading = activeBgm !== boss || bossMix < 1;
        if (crossfading) cancelRamps();
        if (activeBgm !== boss) {
          activeBgm = boss;
          bgmAttempts.delete(boss);
          trackVolume(boss, 0);
        }
        playMusic(boss);
        if (bossMix < 1 && window.BGM) playMusic(window.BGM);
        // Never fade the normal BGM to silence before the new track actually
        // starts and has decoded enough data for audible playback.
        const bossAudible = !boss.paused && boss.readyState >= 2;
        if (bossAudible) bossMix = Math.min(1, bossMix + Math.max(0, dt) / 1.1);
        if (crossfading || !bgmRamps.has(boss)) {
          trackVolume(boss, musicVolume() * bossMix);
        }
        if (window.BGM) {
          if (crossfading) trackVolume(window.BGM, musicVolume() * (1 - bossMix));
          if (bossMix >= 1 && !window.BGM.paused) pauseMusic(window.BGM);
        }
        if (window.MAP_BGM && !window.MAP_BGM.paused) pauseMusic(window.MAP_BGM);
        return;
      }
      const desiredBgm = state === "overworld"
        ? (window.MAP_BGM || window.BGM)
        : window.BGM;
      if (desiredBgm) {
        if (activeBgm !== desiredBgm) {
          musicTracks().forEach(audio => {
            if (audio !== desiredBgm && !audio.paused) pauseMusic(audio);
          });
          activeBgm = desiredBgm;
          bgmAttempts.delete(activeBgm);
          trackVolume(activeBgm, musicVolume());
        }
        playMusic(activeBgm);
        return;
      }

      bgmTimer -= dt;
      if (bgmTimer > 0) return;
      bgmTimer = 0.36;

      const progress = Math.min(1, elapsed / dawnTime);
      const musicGain = musicVolume() / BGM_NORMAL_VOLUME;
      const melIdx = bgmStep % 16;
      const melodyNotes = [0, 2, 4, 7, 9, 7, 4, 2, 0, 4, 7, 11, 9, 7, 4, 2];
      const pitchOffset = progress > 0.6 ? 7 : progress > 0.3 ? 2 : 0;

      // 拍點三味線主奏
      if (melIdx % 2 === 0 || progress > 0.7) {
        const note = melodyNotes[melIdx] + pitchOffset;
        playShamisen(noteFreq(note, 220), 0.32, (0.05 + progress * 0.03) * musicGain);
      }

      // 太鼓節奏（每 4 拍一擊，天色將明時加速）
      if (bgmStep % 4 === 0) {
        playTaiko(80, (0.12 + progress * 0.08) * musicGain);
      } else if (progress > 0.5 && bgmStep % 4 === 2) {
        playTaiko(95, 0.08 * musicGain);
      }

      // 神樂鈴點綴
      if (bgmStep % 8 === 0 && Math.random() < 0.6) {
        playSuzu(1500, 0.04 * musicGain);
      }

      bgmStep++;
    }
  };

  // Separate dragon cues with normal foxfire as their missing-audio fallback.
  api.fireDragon=()=>api.fireball(1);
  api.fireDragonBall=()=>api.fireball(1);
  api.fireGround=()=>api.fireball(1);
  api.skillLv5=()=>api.levelUp();
  api.charmPickup=()=>api.pickup();
  // Future real impact MP3 overrides this temporary low taiko fallback.
  api.bossSlamImpact=()=>playTaiko(66,0.22);
  // User-supplied files only. Absence of a file must remain completely silent.
  for (const key of SILENT_OPTIONAL_SFX) api[key]=()=>{};
  const ofudaLaunchFallback = api.boomerang;
  const ofudaBurstFallback = api.ofudaBurst;
  // 對外 API 保持不變；只替 SFX 方法加上一層「MP3 優先、合成音 fallback」。
  [...new Set([...Object.keys(SFX_FILES),...Object.keys(RANKED_SFX)])].forEach(name => {
    const fallback = api[name];
    if (typeof fallback !== "function") return;
    api[name] = (...args) => {
      const level=args[0];
      if(RANKED_SFX[name] && Number.isInteger(level) && level>=1 && level<=5) {
        const key=name+(name==='fireball'||level!==5?'Base':'Max');
        return playExternalSfx(key,()=>playExternalSfx(name,fallback,[]),[]);
      }
      return playExternalSfx(name, fallback, args);
    };
  });

  // Single short UI warning, called by the simulation clock (no wall-clock timers).
  api.harborTsunamiBeep = (index=0) => {
    if(muted||suspended)return;
    const ac=getCtx();if(!ac||ac.state==="suspended")return;
    const now=ac.currentTime,osc=ac.createOscillator(),gain=ac.createGain();
    osc.type="triangle";osc.frequency.setValueAtTime(index===2?1175:880,now);
    gain.gain.setValueAtTime(.001,now);
    gain.gain.exponentialRampToValueAtTime(.19,now+.012);
    gain.gain.exponentialRampToValueAtTime(.001,now+.19);
    osc.connect(gain);gain.connect(output(ac));osc.start(now);osc.stop(now+.2);
    osc.onended=()=>{osc.disconnect();gain.disconnect();};
  };

  // Shared 8-stage light/heavy player hurt dispatcher (single voice, cooldown-guarded, Codex MP3 drop-in ready).
  function playPlayerHurtSynth(severity) {
    const ac = getCtx();
    if (!ac || muted || suspended || ac.state === "suspended") return;
    try {
      const now = ac.currentTime, bus = output(ac);
      const heavy = severity === "heavy";
      const osc = ac.createOscillator(), gain = ac.createGain();
      osc.type = heavy ? "sawtooth" : "triangle";
      osc.frequency.setValueAtTime(heavy ? 138 : 210, now);
      osc.frequency.exponentialRampToValueAtTime(heavy ? 44 : 84, now + (heavy ? .23 : .13));
      gain.gain.setValueAtTime(.001, now);
      gain.gain.linearRampToValueAtTime(heavy ? .15 : .10, now + .012);
      gain.gain.exponentialRampToValueAtTime(.001, now + (heavy ? .25 : .14));
      if (heavy && ac.createBiquadFilter) {
        const lp = ac.createBiquadFilter();
        lp.type = "lowpass"; lp.frequency.value = 520;
        osc.connect(lp); lp.connect(gain);
        osc.onended = () => { osc.disconnect?.(); lp.disconnect?.(); gain.disconnect?.(); if (playerHurtVoice === osc) playerHurtVoice = null; };
      } else {
        osc.connect(gain);
        osc.onended = () => { osc.disconnect?.(); gain.disconnect?.(); if (playerHurtVoice === osc) playerHurtVoice = null; };
      }
      gain.connect(bus);
      claimPlayerHurtVoice(osc);
      osc.start(now);
      osc.stop(now + (heavy ? .27 : .16));
    } catch {}
  }
  function playPlayerHurt(severity = "light") {
    if (muted || suspended) return false;
    const sev = severity === "heavy" ? "heavy" : "light";
    const now = getCtx()?.currentTime ?? (typeof performance !== "undefined" ? performance.now() / 1000 : Date.now() / 1000);
    if (now >= lastPlayerHurtAt && now - lastPlayerHurtAt < PLAYER_HURT_COOLDOWN) return false;
    lastPlayerHurtAt = now;
    const key = sev === "heavy" ? "playerHurtHeavy" : "playerHurtLight";
    if (unprovidedSfx.has(key) || unavailableSfx.has(key)) {
      playPlayerHurtSynth(sev);
      return true;
    }
    const src = SFX_FILES[key], volume = SFX_VOLUME[key] ?? (sev === "heavy" ? .78 : .68);
    const req = (sfxRequests.get("playerHurt") || 0) + 1;
    sfxRequests.set("playerHurt", req);
    if (src && playBuffer(src, volume, {
      isCurrent: () => sfxRequests.get("playerHurt") === req,
      onstart: source => claimPlayerHurtVoice(source),
      onended: source => { if (playerHurtVoice === source) playerHurtVoice = null; },
      onerror: () => { unavailableSfx.add(key); playPlayerHurtSynth(sev); }
    })) return true;
    playPlayerHurtSynth(sev);
    return true;
  }
  api.classifyPlayerHurt = classifyPlayerHurt;
  api.playerHurt = severity => playPlayerHurt(severity === "heavy" ? "heavy" : "light");
  api.hurtLight = () => playPlayerHurt("light");
  api.hurtHeavy = () => playPlayerHurt("heavy");

  // Codex-ready M7-S3 V4 replacement hooks for Feather Cast & High-Speed Dash.
  // Preserves approved bind/strain/escapeWarn/breakShield cues untouched.
  api.sakuraV4FeatherCast = () => {
    if (muted || suspended) return;
    if (unprovidedSfx.has("sakuraV4FeatherCast") || unavailableSfx.has("sakuraV4FeatherCast")) {
      return api.sakuraFanCast();
    }
    const now = getCtx()?.currentTime ?? (typeof performance !== "undefined" ? performance.now() / 1000 : 0);
    const last = sakuraGapAt.get("sakuraV4FeatherCast") ?? -Infinity;
    if (now >= last && now - last < .14) return;
    sakuraGapAt.set("sakuraV4FeatherCast", now);
    const req = (sfxRequests.get("sakuraLab") || 0) + 1;
    sfxRequests.set("sakuraLab", req);
    if (!playBuffer(SFX_FILES.sakuraV4FeatherCast, SFX_VOLUME.sakuraV4FeatherCast, {
      isCurrent: () => sfxRequests.get("sakuraLab") === req,
      onstart: (source, gain) => claimSakuraVoice(source, gain),
      onended: source => { if (sakuraBossVoice?.source === source) sakuraBossVoice = null; },
      onerror: () => { unavailableSfx.add("sakuraV4FeatherCast"); api.sakuraFanCast(); }
    })) api.sakuraFanCast();
  };
  api.sakuraV4DashCast = (chainIndex = 0) => {
    if (muted || suspended) return;
    const rate = Math.max(.96, Math.min(1.22, 1 + (Number.isFinite(chainIndex) ? chainIndex : 0) * .045));
    const now = getCtx()?.currentTime ?? (typeof performance !== "undefined" ? performance.now() / 1000 : 0);
    const last = sakuraGapAt.get("sakuraV4DashCast") ?? -Infinity;
    if (now >= last && now - last < .12) return;
    sakuraGapAt.set("sakuraV4DashCast", now);
    const useCodex = !unprovidedSfx.has("sakuraV4DashCast") && !unavailableSfx.has("sakuraV4DashCast");
    const src = useCodex ? SFX_FILES.sakuraV4DashCast : SFX_FILES.sakuraRushCast;
    const volume = useCodex ? SFX_VOLUME.sakuraV4DashCast : (sakuraLabMix.sakuraRushCast?.volume ?? .34);
    const tone = useCodex ? undefined : sakuraLabMix.sakuraRushCast?.tone;
    const req = (sfxRequests.get("sakuraLab") || 0) + 1;
    sfxRequests.set("sakuraLab", req);
    if (!playBuffer(src, volume, {
      isCurrent: () => sfxRequests.get("sakuraLab") === req,
      rate, tone,
      onstart: (source, gain) => claimSakuraVoice(source, gain),
      onended: source => { if (sakuraBossVoice?.source === source) sakuraBossVoice = null; },
      onerror: () => { if (useCodex) { unavailableSfx.add("sakuraV4DashCast"); api.sakuraRushCast(); } }
    })) api.sakuraRushCast();
  };
  api.sakuraV4CloneSplit = () => {
    if (muted || suspended) return;
    const now = getCtx()?.currentTime ?? (typeof performance !== "undefined" ? performance.now() / 1000 : 0);
    const last = sakuraGapAt.get("sakuraV4CloneSplit") ?? -Infinity;
    if (now >= last && now - last < .25) return;
    sakuraGapAt.set("sakuraV4CloneSplit", now);
    if (unprovidedSfx.has("sakuraV4CloneSplit") || unavailableSfx.has("sakuraV4CloneSplit")) return api.sakuraCloneSplit();
    const req = (sfxRequests.get("sakuraLab") || 0) + 1;
    sfxRequests.set("sakuraLab", req);
    if (!playBuffer(SFX_FILES.sakuraV4CloneSplit, SFX_VOLUME.sakuraV4CloneSplit, {
      isCurrent: () => sfxRequests.get("sakuraLab") === req,
      onstart: (source, gain) => claimSakuraVoice(source, gain),
      onended: source => { if (sakuraBossVoice?.source === source) sakuraBossVoice = null; },
      onerror: () => { unavailableSfx.add("sakuraV4CloneSplit"); api.sakuraCloneSplit(); }
    })) api.sakuraCloneSplit();
  };
  api.sakuraV4RushWarn = () => playExternalSfx("sakuraRushWarn", () => {}, [], true, true);
  api.sakuraV4FanWarn = () => playExternalSfx("sakuraFanWarn", () => {}, [], true, true);
  api.sakuraV4ChainWarn = api.sakuraV4RushWarn;
  api.CODEX_SFX_SLOTS = Object.freeze({
    hitNormal: Object.freeze({path: HIT_NORMAL, scope: "all-stages", provided: true}),
    hitHeavy: Object.freeze({path: HIT_HEAVY, scope: "all-stages", provided: true}),
    spiritGem: Object.freeze({path: GEM_PATH, scope: "all-stages", provided: true}),
    playerHurtLight: Object.freeze({path: SFX_FILES.playerHurtLight, scope: "all-stages", provided: !unprovidedSfx.has("playerHurtLight")}),
    playerHurtHeavy: Object.freeze({path: SFX_FILES.playerHurtHeavy, scope: "all-stages", provided: !unprovidedSfx.has("playerHurtHeavy")}),
    sakuraV4FeatherCast: Object.freeze({path: SFX_FILES.sakuraV4FeatherCast, scope: "s3-formal", provided: !unprovidedSfx.has("sakuraV4FeatherCast")}),
    sakuraV4DashCast: Object.freeze({path: SFX_FILES.sakuraV4DashCast, scope: "s3-formal", provided: !unprovidedSfx.has("sakuraV4DashCast")}),
    sakuraV4CloneSplit: Object.freeze({path: SFX_FILES.sakuraV4CloneSplit, scope: "s3-formal", provided: !unprovidedSfx.has("sakuraV4CloneSplit")})
  });

  // M7-S3 V3 Hanatengu trial cues: warm midrange rope/wind/whiff synthesis (no harsh treble).
  let v3NoiseBuf = null, lastSakuraWhiff = -Infinity;
  function getV3Noise(ac) {
    if (!v3NoiseBuf || v3NoiseBuf.sampleRate !== ac.sampleRate) {
      const len = Math.ceil(ac.sampleRate * 0.65);
      v3NoiseBuf = ac.createBuffer(1, len, ac.sampleRate);
      const ch = v3NoiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    }
    return v3NoiseBuf;
  }
  api.sakuraRopeBind = () => {
    if (muted || suspended) return;
    const ac = getCtx(); if (!ac || ac.state === "suspended") return;
    try {
      const now = ac.currentTime, bus = output(ac);
      // Braided hemp rope cinching taut: sweeping resonant noise + braided micro-creak + knot lock.
      const noise = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain();
      noise.buffer = getV3Noise(ac);
      bp.type = "bandpass"; bp.Q.value = 4.6;
      bp.frequency.setValueAtTime(360, now);
      bp.frequency.exponentialRampToValueAtTime(1240, now + .26);
      g.gain.setValueAtTime(.001, now);
      g.gain.linearRampToValueAtTime(.16, now + .04);
      g.gain.setValueAtTime(.09, now + .10);
      g.gain.linearRampToValueAtTime(.18, now + .17);
      g.gain.exponentialRampToValueAtTime(.001, now + .34);
      noise.connect(bp); bp.connect(g); g.connect(bus);
      noise.start(now); noise.stop(now + .36);
      const knot = ac.createOscillator(), kg = ac.createGain();
      knot.type = "triangle";
      knot.frequency.setValueAtTime(240, now + .20);
      knot.frequency.exponentialRampToValueAtTime(98, now + .34);
      kg.gain.setValueAtTime(.001, now + .19);
      kg.gain.linearRampToValueAtTime(.17, now + .21);
      kg.gain.exponentialRampToValueAtTime(.001, now + .36);
      knot.connect(kg); kg.connect(bus);
      knot.start(now + .19); knot.stop(now + .38);
    } catch {}
  };
  api.sakuraRopeStrain = () => {
    if (muted || suspended) return;
    const ac = getCtx(); if (!ac || ac.state === "suspended") return;
    try {
      const now = ac.currentTime, bus = output(ac);
      const noise = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain();
      noise.buffer = getV3Noise(ac);
      bp.type = "bandpass"; bp.Q.value = 5.2;
      bp.frequency.setValueAtTime(290, now);
      bp.frequency.exponentialRampToValueAtTime(560, now + .24);
      g.gain.setValueAtTime(.001, now);
      g.gain.linearRampToValueAtTime(.13, now + .05);
      g.gain.exponentialRampToValueAtTime(.001, now + .28);
      noise.connect(bp); bp.connect(g); g.connect(bus);
      noise.start(now); noise.stop(now + .30);
    } catch {}
  };
  api.sakuraEscapeWarn = () => {
    if (muted || suspended) return;
    const ac = getCtx(); if (!ac || ac.state === "suspended") return;
    try {
      const now = ac.currentTime, bus = output(ac);
      const noise = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain();
      noise.buffer = getV3Noise(ac);
      bp.type = "bandpass"; bp.Q.value = 3.0;
      bp.frequency.setValueAtTime(320, now);
      bp.frequency.exponentialRampToValueAtTime(980, now + .56);
      g.gain.setValueAtTime(.001, now);
      g.gain.linearRampToValueAtTime(.14, now + .46);
      g.gain.exponentialRampToValueAtTime(.001, now + .60);
      noise.connect(bp); bp.connect(g); g.connect(bus);
      noise.start(now); noise.stop(now + .62);
      const osc = ac.createOscillator(), og = ac.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(390, now + .55);
      og.gain.setValueAtTime(.001, now);
      og.gain.linearRampToValueAtTime(.11, now + .45);
      og.gain.exponentialRampToValueAtTime(.001, now + .60);
      osc.connect(og); og.connect(bus);
      osc.start(now); osc.stop(now + .62);
    } catch {}
  };
  api.sakuraWindCatch = () => {
    if (muted || suspended) return;
    const ac = getCtx(); if (!ac || ac.state === "suspended") return;
    try {
      const now = ac.currentTime, bus = output(ac);
      const noise = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain();
      noise.buffer = getV3Noise(ac);
      bp.type = "bandpass"; bp.Q.value = 2.4;
      bp.frequency.setValueAtTime(520, now);
      bp.frequency.exponentialRampToValueAtTime(1380, now + .20);
      g.gain.setValueAtTime(.001, now);
      g.gain.linearRampToValueAtTime(.11, now + .05);
      g.gain.exponentialRampToValueAtTime(.001, now + .24);
      noise.connect(bp); bp.connect(g); g.connect(bus);
      noise.start(now); noise.stop(now + .26);
      playSuzu(1175, .07);
      scheduleNote(() => playSuzu(1568, .06), 55);
    } catch {}
  };
  api.sakuraCloneSplit = () => {
    if (muted || suspended) return;
    const ac = getCtx(); if (!ac || ac.state === "suspended") return;
    try {
      const now = ac.currentTime, bus = output(ac);
      playHyoshigi(.10);
      const noise = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain();
      noise.buffer = getV3Noise(ac);
      bp.type = "bandpass"; bp.Q.value = 2.2;
      bp.frequency.setValueAtTime(680, now);
      bp.frequency.exponentialRampToValueAtTime(1120, now + .12);
      bp.frequency.exponentialRampToValueAtTime(480, now + .28);
      g.gain.setValueAtTime(.001, now);
      g.gain.linearRampToValueAtTime(.10, now + .05);
      g.gain.exponentialRampToValueAtTime(.001, now + .30);
      noise.connect(bp); bp.connect(g); g.connect(bus);
      noise.start(now); noise.stop(now + .32);
    } catch {}
  };
  api.sakuraWhiff = () => {
    if (muted || suspended) return;
    const ac = getCtx(); if (!ac || ac.state === "suspended") return;
    const now = ac.currentTime;
    if (now >= lastSakuraWhiff && now - lastSakuraWhiff < .24) return;
    lastSakuraWhiff = now;
    try {
      const bus = output(ac);
      const noise = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain();
      noise.buffer = getV3Noise(ac);
      bp.type = "bandpass"; bp.Q.value = 1.6;
      bp.frequency.setValueAtTime(460, now);
      bp.frequency.exponentialRampToValueAtTime(250, now + .10);
      g.gain.setValueAtTime(.001, now);
      g.gain.linearRampToValueAtTime(.075, now + .02);
      g.gain.exponentialRampToValueAtTime(.001, now + .12);
      noise.connect(bp); bp.connect(g); g.connect(bus);
      noise.start(now); noise.stop(now + .13);
    } catch {}
  };
  const needleBurstPath = "assets/audio/sfx/skills/needle/needle__burst__lv05.mp3";
  let lastNeedleBurst = -Infinity;
  let needleBurstUnavailable = false;
  api.needleBurst = () => {
    if (muted || suspended) return;
    const now = performance.now();
    if (now - lastNeedleBurst < 550) return;
    lastNeedleBurst = now;
    const fallback = () => api.needle(5);
    if (!needleBurstPath || needleBurstUnavailable || !playBuffer(needleBurstPath, .56, {
      isCurrent: () => lastNeedleBurst === now,
      onstart: source => replaceSfx("needleBurst", source),
      onended: source => { if (sfxVoices.get("needleBurst") === source) sfxVoices.delete("needleBurst"); },
      onerror: () => { needleBurstUnavailable = true; fallback(); }
    })) fallback();
  };

  // A final-Boss collapse is a string of overlapping explosions, not a
  // single voice. Ordinary SFX intentionally replace their previous voice;
  // this one uses independent buffer sources (or HTMLAudio instances).
  function finalBossHtmlVoice(volume) {
    if (unavailableSfx.has("finalBossDeath")) return;
    let voice;
    try { voice=new Audio(window.audioAsset?.(SFX_FILES.finalBossDeath)||SFX_FILES.finalBossDeath); }
    catch { return; }
    voice.sfxVolume = volume;
    voice.volume=Math.max(0, Math.min(1, volume*(wordDucking ? 0.3 : 1)));
    activeSfx.add(voice);
    const done=()=>activeSfx.delete(voice);
    voice.addEventListener('ended',done,{once:true});
    voice.addEventListener('error',()=>{ unavailableSfx.add("finalBossDeath"); done(); },{once:true});
    try { const result=voice.play(); result?.catch?.(done); } catch { done(); }
  }
  api.finalBossDeath=(volumeScale=1)=>{
    if(muted||suspended||unavailableSfx.has("finalBossDeath"))return;
    const volume=(SFX_VOLUME.finalBossDeath??.9)*Math.max(0,Math.min(1,Number(volumeScale)||0));
    if(!playBuffer(SFX_FILES.finalBossDeath,volume,{onerror:()=>finalBossHtmlVoice(volume)}))
      finalBossHtmlVoice(volume);
  };

  // Prepare three Lv5 cues only after the player acquires the dragon skill.
  api.preloadDragon=()=>{
    if(muted||suspended||typeof fetch!=='function')return;
    const ac=getCtx();if(!ac?.decodeAudioData)return;
    for(const key of ['fireDragon','fireDragonBall','fireGround'])
      loadBuffer(SFX_FILES[key],ac).catch(()=>{});
  };
  // 發射與爆炸分聲道；爆炸沿用既有 Lv1–4／Lv5 分級，失敗各自回落原合成音。
  api.ofudaLaunch = rank => playExternalSfx("ofudaLaunch", ofudaLaunchFallback, [rank]);
  api.ofudaBurst = rank => playExternalSfx(rank === 5 ? "boomerangMax" : "boomerangBase", ofudaBurstFallback, [rank]);
  api.STAGE_BGM_FILES = STAGE_BGM_FILES;
  api.STAGE_BOSS_BGM_FILES = STAGE_BOSS_BGM_FILES;
  return api;
})();
