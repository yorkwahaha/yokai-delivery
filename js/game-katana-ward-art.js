"use strict";

const createKatanaWardArt = (base, impactPath) => {
  const slashDuration = .40, contactDuration = .14, slashFade = .08;
  // Reference radii of the first cutting edge and the full painted sweep, in source pixels.
  const slashRims = [197, 236, 236, 236, 236, 236];
  const contactOpacity = [1, 1, .72, .82];
  const innerInkScale = 1 - .15 * .40;
  const nearWidthScale = 1.24, nearHeightScale = 1.08;
  let slash, contacts, audioProbe, audioAvailable = false;

  function frames(role, count) {
    return Array.from({length:count}, (_, i) => {
      const image = new window.Image();
      image.fetchPriority = "low";
      image.decoding = "async";
      image.src = `${base}katana__${role}__lv05__f0${i + 1}.webp`;
      if(window.HD2D_V04R)window.HD2D_V04R.decode(image,"katana");
      else image.decode?.().catch(() => {});
      return image;
    });
  }

  function prepare() {
    if (typeof window.Image !== "function") return;
    slash ??= frames("ward-slash", 6);
    contacts ??= frames("ward-contact", 4);
  }

  function prepareAudio(audio) {
    if (!impactPath || typeof fetch !== "function") return;
    audioProbe ??= fetch(impactPath, {method:"HEAD"}).then(response => {
      audioAvailable = response.status === 200;
    }).catch(() => {});
    return audioProbe.then(() => { if (audioAvailable) audio.preloadOptionalCue?.(impactPath); });
  }

  function paintAt(ctx, image, x, y, angle, size, opacity, widthScale=1, heightScale=1) {
    // The caller already applied the camera and world tilt, including Y compression.
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.globalAlpha = opacity;
    const w = size * widthScale, h = size * heightScale;
    ctx.drawImage(image, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  function create(thickNear = false, nearScale = 1) {
    prepare();
    const enlarged = nearScale > 1;
    let active;
    return {
      swing(x, y, angle, reach, started) {
        if (!slash?.every(frameReady)) return false;
        active = {x,y,angle,reach,started,hits:[]};
        return true;
      },
      contact(x, y) {
        if (active.hits.length >= 2 || active.hits.some(hit => Math.hypot(hit.x - x, hit.y - y) < 48)) return;
        active.hits.push({x,y});
      },
      paint(ctx, now, bossWarning = false, emit) {
        if (!active || now < active.started) return;
        const age = now - active.started;
        if (age >= slashDuration) { active = null; return; }
        // A render can follow several simulation steps. Show the cutting edge on first presentation.
        const firstPaint = !active.presented;
        active.presented = true;
        const slashFrame = firstPaint ? 0 : Math.floor(age / slashDuration * slash.length);
        const {x,y,angle,reach,hits} = active;
        const size = reach * 512 / slashRims[slashFrame] * nearScale;
        const contactAlpha = thickNear && bossWarning ? .58 : 1;
        const slashAlpha = enlarged ? (bossWarning ? .42 : .90) : contactAlpha;
        const tail = Math.min(1, (slashDuration - age) / slashFade);
        const widthScale = thickNear ? nearWidthScale : 1, heightScale = thickNear ? nearHeightScale : 1;
        const draw=emit || ((...args)=>paintAt(ctx,...args));
        if (thickNear && !bossWarning)
          draw(slash[slashFrame], x, y, angle, size * innerInkScale, (enlarged ? .24 : .32) * tail, widthScale, heightScale);
        draw(slash[slashFrame], x, y, angle, size, slashAlpha * tail, widthScale, heightScale);
        if (age >= contactDuration || !hits.length || !contacts?.every(frameReady)) return;
        const contactFrame = firstPaint ? 0 : Math.floor(age / contactDuration * contacts.length);
        for (const hit of hits) draw(contacts[contactFrame], hit.x, hit.y, angle, 96, contactOpacity[contactFrame]*contactAlpha);
      },
      sounds(audio) {
        let heavyUsed = false;
        function impact(tier, near) {
          const heavy = near || tier !== "normal";
          if (heavy && heavyUsed) return audio.impact?.("normal");
          if (heavy) heavyUsed = true;
          if (!near || !audioAvailable) return audio.impact?.(tier);
          let fellBack = false;
          const fallback = () => {
            if (fellBack) return;
            fellBack = true;
            audio.impact?.(tier);
          };
          if (!audio.playExpansionCue?.({path:impactPath,key:"katana:ward-impact",volume:.65},fallback)) fallback();
        }
        return {near:tier=>impact(tier,true),wind:tier=>impact(tier,false)};
      }
    };
  }

  function frameReady(image) { return image.complete && image.naturalWidth > 0; }
  return Object.freeze({prepare,prepareAudio,create});
};

window.GAME_KATANA_WARD_ART = createKatanaWardArt("assets/img/vfx/skills/katana/");
