// Pure barrier geometry, extracted without touching game state or controls.
// Caller supplies the current ground-plane Y compression factor.
window.GAME_GEOMETRY = (() => {
  function deliveryBarrierContains(point, house, tilt, padding = 0) {
    if (!point || !house) return false;
    const rx = 245 + padding;
    const ry = 165 / tilt + padding;
    if (rx <= 0 || ry <= 0) return false;
    const dx = (point.x - house.x) / rx;
    const dy = (point.y - (house.y + 70)) / ry;
    return dx * dx + dy * dy <= 1;
  }
  // Strictly filter both endpoints before rounding. In particular, houses
  // at x=191 and x=1610 must not leak into interior 50px columns.
  function countInteriorHouseColumns(houseXs, x1, x2) {
    const lo = Math.min(x1, x2), hi = Math.max(x1, x2);
    const columns = new Set();
    for (const x of houseXs) {
      if (x > lo && x < hi) columns.add(Math.round(x / 50) * 50);
    }
    return columns.size;
  }
  // All hit tests are in canvas/world coordinates. UI layout and actions
  // stay owned by game.js; keep strict edges and minimum touch dimensions.
  function pointerWorld(event, rect, viewport) {
    return {
      x: (event.clientX - rect.left) * viewport.width / rect.width - viewport.offsetX,
      y: (event.clientY - rect.top) * viewport.height / rect.height - viewport.offsetY
    };
  }
  function hitCircle(point, button) {
    return Math.hypot(point.x - button.x, point.y - button.y) < button.r + 10;
  }
  function hitButton(point, button, scale) {
    const minimum = 44 / (scale || 1);
    const px = Math.max(0, (minimum - button.w) / 2), py = Math.max(0, (minimum - button.h) / 2);
    return point.x >= button.x - px && point.x <= button.x + button.w + px &&
      point.y >= button.y - py && point.y <= button.y + button.h + py;
  }
  function levelUpCardIndex(point, cards, card, count) {
    for (let i = 0; i < count; i++) {
      const rect = cards?.[i] || {x:card.x,y:card.y+i*(card.h+card.gap),w:card.w,h:card.h};
      if (point.x >= rect.x && point.x <= rect.x + rect.w &&
          point.y >= rect.y && point.y <= rect.y + rect.h) {
        return i;
      }
    }
    return -1;
  }
  // M6-S2-RASTER-LOSSLESS-R1 (DEV portbbox candidate): conservative painted
  // extent of one port-hazard flush tile, derived from the same painter
  // geometry renderer.js draws (paintTide / paintTidalFan / paintRainVortex /
  // drawPortBossTelegraphOverlay / harbor wave fallback). Bounds must cover
  // every non-transparent pixel the painters can emit for this batch —
  // anything outside is alpha-0 in the formal full-view sheet, so clipping
  // it is invisible. Inputs that change per frame are the caller's problem
  // (the caller applies grow-only hysteresis so the rect stays stable
  // between 30Hz revision ticks, matching the formal repaint cadence).
  // batch: [{h, picture}] exactly as the flush draw callback iterates;
  // tile: {x,y,w,h} world rect the sheet covers; rippleW: naturalWidth of
  // window.PORT_ART.ripple (its faint alpha<=16 halo extends beyond the
  // alpha>16 RIPPLE_BOX by (rippleW/97 - 1) * diameter); tilt: tiltScale().
  function portHazardContentBounds(batch, tile, rippleW, tilt) {
    if (!tile || !(tile.w > 0) || !(tile.h > 0)) return null;
    // stroke lineWidth 13 (half 6.5) + shadowBlur 14 ≈ 20.5 sheet px ≈ 37
    // world units at the .55 sheet scale; 40 keeps integer headroom.
    const pad = 40;
    const invTilt = Number.isFinite(tilt) && tilt > 0 ? 1 / tilt : 1;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const grow = (ax0, ay0, ax1, ay1) => {
      x0 = Math.min(x0, ax0); y0 = Math.min(y0, ay0);
      x1 = Math.max(x1, ax1); y1 = Math.max(y1, ay1);
    };
    for (const { h, picture } of batch || []) {
      if (!h || !Number.isFinite(h.x) || !Number.isFinite(h.y)) continue;
      if (h.kind === "harborChase" || h.kind === "harborTsunami") {
        // Fallback raster only (GPU atlas path bypasses the flush). The
        // strip is already camera-overscanned; bound it as-is.
        if (!picture?.strip) continue;
        grow(picture.strip.x0 - pad, picture.strip.y0 - pad,
          picture.strip.x1 + pad, picture.strip.y1 + pad);
        continue;
      }
      if (h.kind === "tide") {
        // Bank strips [progress-60, progress+60] x lateral, plus telegraph
        // rails spanning along -280..+280 at safe±half — all in the frame
        // rotated by h.angle around (h.x,h.y). Bound the rotated corners.
        const angle = Number.isFinite(h.angle) ? h.angle : 0;
        const cos = Math.cos(angle), sin = Math.sin(angle);
        const progress = Number.isFinite(h.progress) ? h.progress : -280;
        const half = (h.safeWidth > 0 ? h.safeWidth : 130) / 2;
        const lateral = Array.isArray(h.presentationLateral) ? h.presentationLateral : [-8192, 8192];
        const along0 = Math.min(progress - 60, -280) - pad;
        const along1 = Math.max(progress + 60, 280) + pad;
        const lat0 = lateral[0] - pad, lat1 = lateral[1] + pad;
        for (const [a, l] of [[along0, lat0], [along1, lat0], [along0, lat1], [along1, lat1]]) {
          const wx = h.x + cos * a - sin * l, wy = h.y + sin * a + cos * l;
          grow(wx, wy, wx, wy);
        }
        continue;
      }
      if (h.kind === "tidalFan") {
        // Sector reach (h.r+30) plus the unclipped sector-path stroke and
        // its shadow. The ripple circle is clipped to the sector, and the
        // source image draw is clipped too, so reach+pad bounds them all.
        const reach = (h.r > 0 ? h.r : 225) + 30 + pad;
        grow(h.x - reach, h.y - reach, h.x + reach, h.y + reach);
        continue;
      }
      if (h.kind === "rainVortex") {
        const list = Array.isArray(h.vortexes) && h.vortexes.length
          ? h.vortexes : [{ x: h.x, y: h.y, r: h.r || 32 }];
        for (const v of list) {
          if (!v || !Number.isFinite(v.x) || !Number.isFinite(v.y)) continue;
          const hitR = (Number(v.r) > 0 ? Number(v.r) : 32) + 20;
          const visualR = hitR * 1.2;
          // Telegraph ripple rings are NOT clipped: diameter hitR*2.1 with
          // the whole 128px image mapped through the 97px alpha box, so the
          // faint halo reaches hitR*1.05*(rippleW/97).
          const halo = hitR * 1.05 * ((Number(rippleW) > 0 ? rippleW : 128) / 97);
          // Erupting water column: billboard width visualR*2.6, height up to
          // max(350, visualR*5.7), extended vertically by 1/tilt in sheet
          // space; spray tops out 62 sheet units above the column.
          const columnH = Math.max(350, visualR * 5.7);
          const columnHalfW = visualR * 1.3 + pad;
          const top = v.y - columnH * invTilt - pad * 2;
          const bottom = v.y + Math.max(hitR, halo) + pad;
          grow(v.x - columnHalfW, top, v.x + columnHalfW, bottom);
        }
        continue;
      }
      // Unknown kind paints through drawBossHazard with unbounded effects:
      // fall back to the full tile (correct, just no saving).
      grow(tile.x, tile.y, tile.x + tile.w, tile.y + tile.h);
    }
    if (!(x1 > x0 && y1 > y0)) return null;
    x0 = Math.max(x0, tile.x); y0 = Math.max(y0, tile.y);
    x1 = Math.min(x1, tile.x + tile.w); y1 = Math.min(y1, tile.y + tile.h);
    if (!(x1 > x0 && y1 > y0)) return null;
    return { x0, y0, x1, y1 };
  }

  // M6-S2-PORTSUB-R2: pure dirty-rect computation shared by world.mjs's
  // portsub partial upload and the GPU oracle. Maps the world-space union of
  // the previous and current painted-content bounds through the sheet's
  // world rect (tileRect) into canvas texels, pads two texels so edge
  // clamping or a bound underestimate never cuts content, and clamps to the
  // canvas. Returns {x0,y0,sw,sh} or null when nothing would transfer.
  // The caller owns the guards that invalidate the union (repaint gaps,
  // tile-anchor moves, tag loss) and always falls back to the full upload.
  function portSubTexelRect(lastDirty, bounds, tileRect, canvasW, canvasH) {
    if (!tileRect || !(tileRect[2] > 0) || !(tileRect[3] > 0)) return null;
    if (!bounds || !Number.isFinite(bounds.x0) || !Number.isFinite(bounds.y0) ||
        !Number.isFinite(bounds.x1) || !Number.isFinite(bounds.y1)) return null;
    if (!(canvasW > 0) || !(canvasH > 0)) return null;
    const sx = canvasW / tileRect[2], sy = canvasH / tileRect[3];
    if (!(sx > 0) || !(sy > 0) || !Number.isFinite(sx) || !Number.isFinite(sy)) return null;
    const last = lastDirty ?? bounds;
    const ux0 = Math.min(last.x0, bounds.x0), uy0 = Math.min(last.y0, bounds.y0);
    const ux1 = Math.max(last.x1, bounds.x1), uy1 = Math.max(last.y1, bounds.y1);
    let x0 = Math.floor((ux0 - tileRect[0]) * sx) - 2;
    let y0 = Math.floor((uy0 - tileRect[1]) * sy) - 2;
    let x1 = Math.ceil((ux1 - tileRect[0]) * sx) + 2;
    let y1 = Math.ceil((uy1 - tileRect[1]) * sy) + 2;
    x0 = Math.max(0, Math.min(x0, canvasW)); x1 = Math.max(x0, Math.min(x1, canvasW));
    y0 = Math.max(0, Math.min(y0, canvasH)); y1 = Math.max(y0, Math.min(y1, canvasH));
    const sw = x1 - x0, sh = y1 - y0;
    if (!(sw > 0 && sh > 0)) return null;
    // y1 is the exclusive bottom row: the flipY upload destination is
    // H - y1 (canvas rows [y0,y1) live at GPU rows [H-y1,H-y0)).
    return { x0, y0, x1, y1, sw, sh };
  }

  return Object.freeze({
    deliveryBarrierContains, countInteriorHouseColumns,
    pointerWorld, hitCircle, hitButton, levelUpCardIndex,
    portHazardContentBounds, portSubTexelRect
  });
})();
