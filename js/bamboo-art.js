// Shared Bamboo Maze art. Keep editable sources in art/.
window.BAMBOO_ART = (() => {
  const stage = "bamboo-maze";
  const scene = {
    tiles: ["forest-duff", "earth-track"],
    objects: ["tea-house", "produce-house"],
    props: ["bamboo-column", "bamboo-thicket", "bamboo-fork", "bamboo-fence", "stone-lantern", "shoot-baskets", "moss-rocks"]
  };
  // S4 V0.9-AB DEV candidate (art/dev-runtime/img/stages/bamboo-maze/, see
  // manifest-s4ab.json there). Equal-ratio display only: the three bamboo
  // kinds restore the formal subject height by widening (old processed
  // canvas shrank them 24-32%); anchors align the measured foot centre to
  // the unchanged prop/obstacle centre. Collision geometry never changes.
  const candidateBuildings = ["tea-house", "wagashi-shop", "bamboo-craft-workshop", "mountain-shrine", "bamboo-inn"];
  // M6-04B formal pool (assets/img/stages/bamboo-maze/scenery/houses/):
  // tea-house and produce-house are the first two roles; the other four are
  // the new formal buildings. All use foot_anchor [0.5, 1.0].
  const formalBuildings = ["tea-house", "shop", "storehouse", "pavilion", "shrine", "workshop"];
  const buildingAnchors = {
    "tea-house": [.4088, .9847], "wagashi-shop": [.5031, .9858],
    "bamboo-craft-workshop": [.4989, .9849], "mountain-shrine": [.4696, .9856],
    "bamboo-inn": [.5333, .9846]
  };
  const propSpecs = {
    "bamboo-column": { widthFactor: 1.476575, bottomRatio: .497033, anchorY: .9595 },
    "bamboo-thicket": { widthFactor: 1.316017, bottomRatio: .442568, anchorY: .9587 },
    "bamboo-fork": { widthFactor: 1.397572, bottomRatio: .482097, anchorY: .9595 },
    "bamboo-fence": { widthFactor: 1, bottomRatio: .252358, anchorY: .9705 },
    "stone-lantern": { widthFactor: 1, bottomRatio: .503509, anchorY: .9794 },
    "shoot-baskets": { widthFactor: 1, bottomRatio: .719194, anchorY: .9774 },
    "moss-rocks": { widthFactor: 1, bottomRatio: .570297, anchorY: .9705 }
  };
  let candidateCache;
  function candidateActive() {
    if (candidateCache === undefined) {
      try { candidateCache = !!window.DEV_MODE?.isBambooAB?.(window.location); }
      catch { candidateCache = false; }
    }
    return candidateCache;
  }
  // Formal HD candidate (8857 LAN acceptance entry; public entry only
  // after the isBambooFormalHD promotion flag flips): formal assets only
  // and the six-building formal pool, but with the approved S4BR full look
  // (grounding, forest, light, depth). Read live so a backend switch
  // never leaves a stale feature set behind.
  // Share the result within one synchronous HD collection.
  // Mode overrides stay live. Never retain a decision across frames or errors.
  let collectingFormal;
  function collectHd(collect, sink) {
    if (collectingFormal !== undefined) return collect(sink);
    collectingFormal = formalHd();
    try {
      return collect(sink);
    } finally {
      collectingFormal = undefined;
    }
  }
  function formalHd() {
    if (collectingFormal !== undefined) return collectingFormal;
    try {
      return !candidateActive() &&
        (!!window.DEV_MODE?.isBambooFormalHD?.(window.location) ||
         !!window.DEV_MODE?.isBambooLanHd?.(window.location) ||
         !!window.DEV_MODE?.isHd2dLanDev?.(window.location));
    } catch { return false; }
  }
  // V0.9-BR/C/D/E revision (s4br): the s4ab entry keeps the exact AB look.
  // Mode is read live so the HD-2D panel can one-key compare ab/br/brc/full
  // without reload; ab is forced outside the brcde revision.
  const BAMBOO_MODES = ["ab", "br", "brc", "full"];
  function revision() {
    if (formalHd()) return "formal";
    try { return window.DEV_MODE?.bambooRevision?.(window.location) || (candidateActive() ? "ab" : null); }
    catch { return candidateActive() ? "ab" : null; }
  }
  function mode() {
    if (revision() === "formal") return "full";
    if (revision() !== "brcde") return "ab";
    const override = window.__YOKAI_S4_MODE__;
    return BAMBOO_MODES.includes(override) ? override : "full";
  }
  function modeFeatures(value = mode()) {
    return Object.freeze({
      grounding: value !== "ab",
      forest: value === "brc" || value === "full",
      light: value === "full",
      depth: value === "brc" || value === "full"
    });
  }
  function groundingActive() { return (candidateActive() || formalHd()) && modeFeatures().grounding; }
  function forestActive() { return (candidateActive() || formalHd()) && modeFeatures().forest; }
  // C: deterministic no-collision background bamboo for one chunk. Pure
  // function of chunk coords (own hash, not the stage seed): candidates on a
  // jittered grid are rejected near trails (trail half-width + margin) and
  // near stations (same exclusion shape as real obstacles, widened), so a
  // cluster can never block a path, pad or delivery target. Visual only:
  // returned routeProps carry no collider (obstacles stay in chunk.obstacles).
  const backgroundCache = new Map();
  function backgroundForChunk(cx, cy, chunk) {
    if (!forestActive() || !Number.isInteger(cx) || !Number.isInteger(cy) || !chunk) return [];
    const cacheKey = `${cx},${cy},${chunk.h || 600}`;
    const cached = backgroundCache.get(cacheKey);
    if (cached) return cached;
    const layout = window.STAGE_ROUTE_LAYOUTS?.[stage];
    if (!layout?.trails?.length || !layout.stations?.length) return [];
    const spacing = (chunk.h || 600) / 600;
    const baseX = chunk.x ?? cx * 900, baseY = chunk.y ?? cy * 600;
    const hash = (cx * 374761393 + cy * 668265263) >>> 0;
    const rnd = salt => {
      let h = (hash ^ Math.imul(salt + 1, 2246822519)) >>> 0;
      h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0;
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    };
    const { minX, maxX, minY, maxY } = layout.bounds;
    const clearOfTrail = (x, y) => layout.trails.every(({ points, width }) =>
      points.every(([px, py]) => (x - px) ** 2 + (y - py) ** 2 >= (width / 2 + 58) ** 2));
    const clearOfStation = (x, y) => layout.stations.every(([sx, sy]) =>
      !(Math.abs(x - sx) < 210 && y > sy - 95 && y < sy + 285));
    const out = [];
    // R2: denser staggered grove, capped per chunk; preserve route/station clearance.
    for (let i = 0; i < 15 && out.length < 7; i++) {
      const x = 95 + (i % 5) * 175 + (rnd(i * 2) - .5) * 84;
      const y = 95 + Math.floor(i / 5) * 190 + (rnd(i * 2 + 1) - .5) * 82;
      const wx = baseX + x, wyLogical = (baseY + y) / spacing;
      if (wx < minX + 46 || wx > maxX - 46 || wyLogical < minY + 40 || wyLogical > maxY - 40) continue;
      if (!clearOfTrail(wx, wyLogical) || !clearOfStation(wx, wyLogical)) continue;
      const kind = ["bamboo-column", "bamboo-thicket", "bamboo-fork", "bamboo-thicket"][(hash + i) % 4];
      out.push({ kind, x: wx, y: baseY + y, width: Math.round(96 + rnd(i * 3 + 7) * 38), background: true });
      if (out.length === 2 && i % 2 === 0) {
        const dx = wx + 56, dyLogical = wyLogical + 14 / spacing;
        if (clearOfTrail(dx, dyLogical) && clearOfStation(dx, dyLogical))
          out.push({ kind: "moss-rocks", x: dx, y: baseY + y + 14, width: 56, background: true });
      }
    }
    if (backgroundCache.size > 64) backgroundCache.clear();
    backgroundCache.set(cacheKey, out);
    return out;
  }
  function houseLayout(house) {
    if (!house || (house.bType !== "bamboo_tea_house" && house.bType !== "bamboo_produce_house")) return null;
    const stations = window.STAGE_ROUTE_LAYOUTS?.[stage]?.stations;
    if (!stations?.length) return null;
    let best = -1, bestDist = Infinity;
    stations.forEach(([x], index) => {
      const dist = Math.abs(house.x - x);
      if (dist < bestDist) { bestDist = dist; best = index; }
    });
    if (best < 0 || bestDist > 6) return null;
    const width = house.bType === "bamboo_tea_house" ? 178 : 170;
    if (candidateActive()) {
      const role = candidateBuildings[best % candidateBuildings.length];
      const img = image(role === "tea-house" ? "tea-house" : `building:${role}`);
      if (!img) return null;
      const [anchorX, anchorY] = buildingAnchors[role];
      return { image: img, role, stationIndex: best, width, dx: (.5 - anchorX) * width, anchorY };
    }
    const role = formalBuildings[best % formalBuildings.length];
    const img = image(role === "tea-house" ? "tea-house" : `building:${role}`);
    if (!img) return null;
    return { image: img, role, stationIndex: best, width, dx: 0, anchorY: 1 };
  }
  function propLayout(kind, width) {
    if (!candidateActive() && !formalHd()) return null;
    const spec = propSpecs[kind];
    if (!spec || !(width > 0)) return null;
    const displayWidth = width * spec.widthFactor;
    return { width: displayWidth, dx: (.5 - spec.bottomRatio) * displayWidth, anchorY: spec.anchorY };
  }
  const walks = ["walk__f01", "walk__f02", "walk__f03", "walk__f04"];
  const enemies = {
    runner: ["bamboo-shoot", 62, 376, ["idle", "windup", "rush", "recover", ...walks]],
    ghost: ["bamboo-hat-imp", 66, 376, ["idle", "attack"]],
    tank: ["bamboo-basket-crab", 74, 317, ["idle", "attack"]],
    shooter: ["reed-whistle-weasel", 69, 376, ["idle", "attack"]],
    boss: ["bamboo-warden", 154, 290, ["idle", "sealed", "cut", "shoots"]]
  };
  const frame = [0, 0, 512, 472, 256];
  const images = {};
  const effects = { bambooCut: "bamboo-cut", bambooShoots: "bamboo-shoots" };
  const shootsPeakTime = .082;
  const shootsLifetime = 4, shootsFade = .5, maxShootBursts = 20;
  const shootBursts = [];
  // Crops of painted clods and bamboo leaf tips, with outward range and arc height.
  const shootsFragments = [
    { soil: true, crop: [101, 175, 38, 40], side: -.76, lift: .22, width: .13 },
    { soil: true, crop: [317, 99, 64, 63], side: .86, lift: .16, width: .16 },
    { crop: [8, 327, 120, 40], side: -1.08, lift: .36, width: .20 },
    { crop: [435, 382, 77, 49], side: .99, lift: .29, width: .16 }
  ];
  const cutFragments = [
    { soil: true, crop: [101, 175, 38, 40], along: -.42, side: -1, size: 12 },
    { crop: [245, 8, 81, 46], along: -.16, side: 1, size: 19 },
    { soil: true, crop: [317, 99, 64, 63], along: .26, side: 1, size: 14 },
    { crop: [245, 8, 81, 46], along: .49, side: -1, size: 17 }
  ];
  let cutLayers;
  let requested = false;

  function load() {
    if (requested) return;
    requested = true;
    function loadImage(key, path, height) {
      const image = new Image();
      image.decoding = "async";
      if (height) {
        image.stageFrame = frame;
        image.bambooHeight = height;
      }
      images[key] = image;
      // produce-house has no candidate copy (the five buildings replace it
      // visually via houseLayout); keep loading the formal file directly.
      // Tiles/props are canonical assets since R2: the S4BR versions live in
      // assets/img/, so every entry point reads the single source.
      const canonicalScene = path.includes("/scenery/terrain/") || path.includes("/scenery/objects/");
      const formalBuildingKey = key.startsWith("building:") && formalBuildings.includes(key.slice(9));
      if (candidateActive() && !formalBuildingKey && !canonicalScene && path.startsWith(`stages/${stage}/scenery/`) && !path.endsWith("__produce-house")) {
        // DEV candidate copy; a missing candidate file falls back to the
        // formal asset at the same canonical path (never blocks play).
        // brcde revision: the five buildings use the S4-only equal-ratio
        // downscaled copies in objects/br/ (E texture budget; originals stay
        // byte-identical for the s4ab AB entry and as sources). A missing
        // br copy falls back to the full-size candidate, then formal.
        const devPath = path.replace("/scenery/terrain/", "/tiles/").replace("/scenery/objects/", "/props/").replace("/scenery/houses/", "/objects/").replace(new RegExp("^stages/" + stage + "/(enemies|bosses)/"), "enemies/");
        image.onerror = () => {
          if (image.src.includes("objects/br/")) image.src = `art/dev-runtime/img/${devPath}.webp`;
          else if (image.src.includes("art/dev-runtime"))
            image.src = "assets/img/" + path + ".webp";
        };
        const buildingRole = candidateBuildings.includes(key) || key.startsWith("building:");
        image.src = revision() === "brcde" && buildingRole
          ? `art/dev-runtime/img/stages/${stage}/objects/br/${stage}__${key.replace("building:", "")}.webp`
          : `art/dev-runtime/img/${devPath}.webp`;
      } else image.src = "assets/img/" + path + ".webp";
    }
    const SCENERY = { tiles: "scenery/terrain", objects: "scenery/houses", props: "scenery/objects" };
    for (const [folder, roles] of Object.entries(scene))
      for (const role of roles) loadImage(role, `stages/${stage}/${SCENERY[folder]}/${stage}__${role}`);
    if (candidateActive())
      for (const role of candidateBuildings.slice(1))
        loadImage(`building:${role}`, `stages/${stage}/scenery/houses/${stage}__${role}`);
    for (const role of formalBuildings.slice(1))
      if (role !== "shop") loadImage(`building:${role}`, `stages/${stage}/scenery/houses/${stage}__${role}`);
    // The shop role reuses the produce-house file already loaded as a scene object.
    images["building:shop"] = images["produce-house"];
    for (const [slot, [id, visibleHeight, sourceHeight, poses]] of Object.entries(enemies))
      for (const pose of poses)
        loadImage(id + ":" + pose, `stages/bamboo-maze/${slot === "boss" ? "bosses" : "enemies"}/${id}/${id}__sprite__${pose}`, visibleHeight * frame[3] / sourceHeight);
    for (const [kind, id] of Object.entries(effects))
      for (const phase of ["warning", "impact"]) loadImage(kind + ":" + phase, `vfx/enemies/${id}/${id}__${phase}`);
    if (window.DEV_MODE?.isStageLab?.(window.location)) {
      for (const [kind, id] of Object.entries(effects)) loadImage(kind + ":ink", `vfx/enemies/${id}/${id}__warning-ink`);
    }
    loadImage("bambooShoots:soil", "vfx/enemies/sakura-tengu/sakura-tengu__earth-break");
  }

  function unload() {
    for (const key of Object.keys(images)) delete images[key];
    cutLayers = null;
    requested = false;
    resetShootBursts();
  }

  function image(role) {
    return images[role]?.naturalWidth ? images[role] : null;
  }

  function monster(enemy, elapsed = 0, motion = false) {
    const type = enemy.bambooSkirmisher ? "runner" : enemy.type;
    const id = enemies[type]?.[0];
    if (!id) return null;
    let pose = "idle";
    if (type === "boss") {
      if (enemy.shield) pose = "sealed";
      else if (!enemy.dying && ["telegraph", "active"].includes(enemy.hazard?.phase))
        pose = enemy.hazard.kind === "bambooCut" ? "cut" : "shoots";
    } else if (type === "runner") {
      const rushPose = { telegraph: "windup", active: "rush", recovery: "recover" }[enemy.bambooRush?.phase];
      if (rushPose) pose = rushPose;
      else if (motion && enemy.walking && !enemy.dying && !enemy.revealT && !enemy.burning)
        pose = walks[Math.floor(elapsed * 8 + (enemy.wob || 0)) % walks.length];
    } else if (!enemy.dying && enemy.attackT > 0) pose = "attack";
    return image(id + ":" + pose) || image(id + ":idle");
  }

  function paintShoots(ctx, hazard, zone, sprite, warning) {
    const duration = (warning && hazard.warningDuration) || window.BAMBOO_COMBAT.shootsTiming[hazard.phase];
    const age = Number.isFinite(hazard.remaining)
      ? Math.max(0, Math.min(duration, duration - hazard.remaining))
      : warning ? 0 : shootsPeakTime;
    const progress = age / duration;
    const alpha = ctx.globalAlpha;
    const diameter = zone.rx * 2;
    const tail = warning ? 1 : Math.min(1, (duration - age) / .085);
    const ring = warning ? sprite : image("bambooShoots:warning");
    if (ring) {
      ctx.globalAlpha = alpha * (warning ? 1 : (.88 - .22 * progress) * tail);
      ctx.drawImage(ring, 8, 8, ring.naturalWidth - 16, ring.naturalHeight - 16,
        -zone.rx, -zone.rx, diameter, diameter);
    }

    const soil = image("bambooShoots:soil");
    if (soil && warning) {
      const charge = progress ** 2;
      const width = diameter * (.38 + .37 * charge);
      const height = diameter * (.13 + .13 * charge);
      ctx.globalAlpha = alpha * (.16 + .31 * charge);
      ctx.drawImage(soil, 24, 24, 720, 474, -width / 2, -height / 2, width, height);
    }
  }

  function addShootBurst({ x, y, rx }, born) {
    liveShootBursts(born);
    if (shootBursts.length >= maxShootBursts) shootBursts.shift();
    const shoot = { x, y, rx, born };
    shootBursts.push(shoot);
    return shoot;
  }

  function liveShootBursts(now) {
    while (shootBursts.length && now - shootBursts[0].born >= shootsLifetime) shootBursts.shift();
    return shootBursts;
  }

  function resetShootBursts() { shootBursts.length = 0; }

  function paintShootBurst(ctx, zone, now) {
    const sprite = image("bambooShoots:impact");
    const age = now - zone.born;
    if (!sprite || age < 0 || age >= shootsLifetime) return;
    const diameter = zone.rx * 2, alpha = ctx.globalAlpha;
    const tail = Math.min(1, (shootsLifetime - age) / shootsFade);
    const soil = image("bambooShoots:soil");
    const duration = window.BAMBOO_COMBAT.shootsTiming.active;
    ctx.save();
    ctx.translate(zone.x, zone.y);
    if (soil && age < duration) {
      const burst = Math.max(0, 1 - Math.abs(age - shootsPeakTime) / .085);
      const width = diameter * (.76 + .39 * age / duration);
      const height = diameter * (.27 + .08 * burst);
      ctx.globalAlpha = alpha * (.43 + .41 * burst) * Math.min(1, (duration - age) / .085);
      ctx.drawImage(soil, 24, 24, 720, 474, -width / 2, -height / 2, width, height);
    }

    const paint = () => {
      const sw = sprite.naturalWidth - 16, sh = sprite.naturalHeight - 16;
      const rise = Math.min(1, age / shootsPeakTime);
      const ease = 1 - (1 - rise) ** 2;
      const root = sh * .94;
      // Reveal the tip first and keep the visible base at ground level as the raster rises.
      const visible = root * (.05 + .95 * ease) + (sh - root) * Math.max(0, (rise - .75) * 4);
      const stretch = 1 + .075 * Math.max(0, 1 - Math.abs(age - shootsPeakTime) / .057);
      const scaleY = diameter / sw * stretch;
      const width = diameter * (.75 + .25 * ease);
      ctx.globalAlpha = alpha * tail;
      ctx.drawImage(sprite, 8, 8, sw, visible, -width / 2, -Math.min(visible, root) * scaleY,
        width, visible * scaleY);

      // Fixed raster fragments share this strike's clock and leave no particle state behind.
      const flight = (age - .018) / .167;
      if (flight <= 0 || flight >= 1) return;
      const arc = 4 * flight * (1 - flight);
      ctx.globalAlpha = alpha * Math.min(1, (1 - flight) * 2.5);
      for (const fragment of shootsFragments) {
        const source = fragment.soil ? soil : sprite;
        if (!source) continue;
        const [sx, sy, w, h] = fragment.crop;
        const size = diameter * fragment.width;
        const x = diameter * fragment.side * (.16 + .48 * flight);
        const y = diameter * (.04 - fragment.lift * arc);
        const height = size * h / w;
        ctx.drawImage(source, sx, sy, w, h, x - size / 2, y - height / 2, size, height);
      }
    };
    if (window.VIEWPORT?.upright) window.VIEWPORT.upright(ctx, 0, 0, paint);
    else paint();
    ctx.restore();
  }

  // Reuse the painted path and ink rails. Bake the color and end caps once.
  function bambooCutLayers(warning) {
    if (cutLayers) return cutLayers;
    const track = image("earth-track");
    if (!track || !warning || !window.document?.createElement) return null;
    const band = document.createElement("canvas"), outline = document.createElement("canvas");
    const w = band.width = outline.width = 384, h = band.height = outline.height = 96;
    const ground = band.getContext("2d"), ink = outline.getContext("2d");
    if (!ground || !ink) return null;
    ground.drawImage(track, 0, track.naturalHeight * .32, track.naturalWidth, track.naturalHeight * .36, 0, 0, w, h);
    ground.globalCompositeOperation = "source-atop";
    ground.fillStyle = "rgba(133,45,35,.78)";
    ground.fillRect(0, 0, w, h);
    ink.drawImage(warning, 8, 8, 640, 38, 0, 0, w, 23);
    ink.drawImage(warning, 8, 61, 640, 38, 0, h - 23, w, 23);
    for (const x of [10, w - 10]) {
      ink.save();
      ink.translate(x, 0);
      ink.rotate(Math.PI / 2);
      ink.drawImage(warning, 125, 8, 406, 38, 0, -10, h, 20);
      ink.restore();
    }
    return cutLayers = { band, outline };
  }

  function paintCut(ctx, hazard, zone, sprite, pass, layers) {
    const timing = window.BAMBOO_COMBAT.cutTiming;
    const duration = (hazard.phase === "telegraph" && hazard.warningDuration) || timing[hazard.phase];
    const age = Number.isFinite(hazard.remaining) ? Math.max(0, Math.min(duration, duration - hazard.remaining)) : 0;
    const warning = hazard.phase === "telegraph", recovery = hazard.phase === "recovery";
    const vertical = zone.ry > zone.rx;
    const long = vertical ? zone.ry : zone.rx, short = vertical ? zone.rx : zone.ry;
    const dir = hazard.direction === -1 ? -1 : 1;
    const alpha = ctx.globalAlpha;
    if (vertical) ctx.rotate(Math.PI / 2);

    if (pass === "ground") {
      if (!recovery && layers) {
        ctx.globalAlpha = alpha * (warning ? .49 + .18 * age / duration : .58 - .26 * age / duration);
        ctx.drawImage(layers.band, -long, -short, long * 2, short * 2);
      }
      if (!recovery && warning) {
        // Telegraph ink/rails are ground cues: paint them in this ground
        // pass (below every actor) with the foreground alpha, so the
        // active-only sweep stays the sole foreground cut layer.
        const ink = image("bambooCut:ink");
        const outline = ink || layers?.outline || image("bambooCut:warning");
        if (outline) {
          ctx.save();
          ctx.globalAlpha = alpha * (.79 + .21 * age / duration);
          if (ink || outline === layers?.outline) ctx.drawImage(outline, -long, -short, long * 2, short * 2);
          else ctx.drawImage(outline, 8, 8, 640, 91, -long, -short, long * 2, short * 2);
          ctx.restore();
        }
      }
      if (recovery && age < .16) {
        ctx.scale(dir, 1);
        ctx.globalAlpha = alpha * .25 * (1 - age / .16);
        ctx.drawImage(sprite, 8, 8, sprite.naturalWidth - 16, sprite.naturalHeight - 16,
          -long, -short * .31, long * 2, short * .62);
      }
      return;
    }
    if (recovery) return;

    const rails = layers?.outline;
    const warningArt = image("bambooCut:warning");
    ctx.globalAlpha = alpha * (warning ? .79 + .21 * age / duration : .60);
    const ink = warning && image("bambooCut:ink");
    if (ink) ctx.drawImage(ink, -long, -short, long * 2, short * 2);
    else if (rails) ctx.drawImage(rails, -long, -short, long * 2, short * 2);
    else if (warningArt) ctx.drawImage(warningArt, 8, 8, 640, 91, -long, -short, long * 2, short * 2);
    if (warning) return;

    const sweep = Math.min(1, age / .085);
    const reveal = .18 + .82 * (1 - (1 - sweep) ** 2);
    const stretch = .56 + .44 * Math.max(0, 1 - Math.abs(age - .075) / .12);
    const fade = Math.min(1, (duration - age) / .12);
    ctx.scale(dir, 1);
    ctx.globalAlpha = alpha * fade;
    ctx.drawImage(sprite, 8, 8, (sprite.naturalWidth - 16) * reveal, sprite.naturalHeight - 16,
      -long, -short * stretch, long * 2 * reveal, short * 2 * stretch);
    const flight = (age - .02) / .20;
    if (flight <= 0 || flight >= 1) return;
    const soil = image("bambooShoots:soil");
    ctx.globalAlpha = alpha * Math.min(1, (1 - flight) * 2.5);
    for (const fragment of cutFragments) {
      const source = fragment.soil ? soil : sprite;
      if (!source) continue;
      const [sx, sy, sw, sh] = fragment.crop;
      const width = fragment.size, height = width * sh / sw;
      const x = long * (fragment.along + .34 * flight), y = short * fragment.side * (.22 + flight * .65);
      ctx.drawImage(source, sx, sy, sw, sh, x - width / 2, y - height / 2, width, height);
    }
  }

  function paintHazard(ctx, hazard, pass = "foreground") {
    const cut = hazard.kind === "bambooCut";
    if (!effects[hazard.kind] || (!cut && hazard.phase === "recovery")) return false;
    if (!hazard.zones.length) return true;
    const warning = hazard.phase === "telegraph";
    const sprite = (!cut && warning && image(hazard.kind + ":ink")) ||
      image(hazard.kind + (warning ? ":warning" : ":impact"));
    if (!sprite) return false;
    const layers = cut && hazard.phase !== "recovery" ? bambooCutLayers(image("bambooCut:warning")) : null;
    for (const zone of hazard.zones) {
      ctx.save();
      ctx.translate(zone.x, zone.y);
      if (cut) paintCut(ctx, hazard, zone, sprite, pass, layers);
      else paintShoots(ctx, hazard, zone, sprite, warning);
      ctx.restore();
    }
    return true;
  }

  return Object.freeze({ load, unload, image, monster, paintHazard,
    addShootBurst, liveShootBursts, resetShootBursts, paintShootBurst,
    candidateActive, formalHd, collectHd, houseLayout, propLayout, revision, mode, modeFeatures,
    groundingActive, forestActive, backgroundForChunk,
    candidateBuildings: Object.freeze([...candidateBuildings]) });
})();
