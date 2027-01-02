(() => {
  const root = typeof window !== 'undefined' ? window : globalThis;
  function calculate(width, height) {
    const sw = Math.max(1, Number(width) || 900);
    const sh = Math.max(1, Number(height) || 600);
    const scale = Math.min(sw / 900, sh / 600);
    const w = sw / scale, h = sh / scale;
    return { width: w, height: h, scale, offsetX: (w - 900) / 2, offsetY: (h - 600) / 2 };
  }
  let lastWidth, lastHeight, viewport, area, hud;
  const get = () => {
    const width=root.innerWidth||900,height=root.innerHeight||600;
    if(width!==lastWidth||height!==lastHeight){
      lastWidth=width;lastHeight=height;viewport=calculate(width,height);
      const v=viewport,inset=20/v.scale;
      area={left:-v.offsetX,top:-v.offsetY,right:900+v.offsetX,bottom:600+v.offsetY,width:v.width,height:v.height};
      hud={left:area.left+inset,top:area.top+inset,right:area.right-inset,bottom:area.bottom-inset,width:area.width-inset*2,height:area.height-inset*2};
    }
    return viewport;
  };
  const bounds = () => { get();return area; };
  const hudBounds = () => { get();return hud; };
  const tiltScale = () => 0.6;
  const spacingScaleY = () => 1.2;
  let zoomStageId = "";
  let nightRecoveryZoom = 1;
  const setZoomStage = id => { zoomStageId = id || ""; nightRecoveryZoom = 1; };
  const setNightRecoveryZoom = zoom => { nightRecoveryZoom = zoom; };
  let zoomCacheKey = null, zoomCacheVal = 1;
  function zoomChoice(loc) {
    const place = loc || root.location;
    const host = String(place && place.hostname || "").trim().toLowerCase().replace(/^\[|\]$/g, "");
    const raw = String(place && place.search || "");
    const key = host + "\0" + raw;
    if (key === zoomCacheKey) return zoomCacheVal;
    const loop = host === "localhost" || host === "127.0.0.1" || host === "::1";
    let val = 1;
    if (loop) {
      const query = new URLSearchParams(raw.charAt(0) === "?" ? raw.slice(1) : raw).get("zoom");
      const choices = { "1": 1, "1.1": 1.1, "1.10": 1.1, "1.15": 1.15 };
      val = Object.hasOwn(choices, query) ? choices[query] : 1;
    }
    zoomCacheKey = key;
    zoomCacheVal = val;
    return val;
  }
  const selectedWorldZoom = () => zoomStageId === "sakura-pass" ? zoomChoice() : 1;
  const worldZoom = () => zoomStageId === "night-town" ? nightRecoveryZoom : selectedWorldZoom();
  const projectPoint = (x, y, cam = { x: 0, y: 0 }, shake = { x: 0, y: 0 }, k = tiltScale(), z = worldZoom()) => {
    const ax = 450, ay = 300;
    return {
      x: ax + z * (x - cam.x + shake.x - ax),
      y: ay + z * (k * (y - cam.y + shake.y) - ay)
    };
  };
  const unprojectPoint = (x, y, cam = { x: 0, y: 0 }, shake = { x: 0, y: 0 }, k = tiltScale(), z = worldZoom()) => {
    const ax = 450, ay = 300;
    return {
      x: cam.x - shake.x + ax + (x - ax) / z,
      y: cam.y - shake.y + (ay + (y - ay) / z) / k
    };
  };
  let depthCacheKey = null, depthCacheVal = "default";
  function depthMode(loc) {
    const place = loc || root.location;
    const host = String(place && place.hostname || "").trim().toLowerCase().replace(/^\[|\]$/g, "");
    const raw = String(place && place.search || "");
    const key = host + "\0" + raw;
    if (key === depthCacheKey) return depthCacheVal;
    const loop = host === "localhost" || host === "127.0.0.1" || host === "::1";
    let val = "default";
    if (loop) {
      const query = new URLSearchParams(raw.charAt(0) === "?" ? raw.slice(1) : raw).get("depth");
      val = query === "off" || query === "enhanced" ? query : "default";
    }
    depthCacheKey = key;
    depthCacheVal = val;
    return val;
  }
  const boundsAtZoom = z => {
    const a = bounds();
    const p = unprojectPoint(a.left, a.top, { x: 0, y: 0 }, { x: 0, y: 0 }, tiltScale(), z);
    const q = unprojectPoint(a.right, a.bottom, { x: 0, y: 0 }, { x: 0, y: 0 }, tiltScale(), z);
    return { left: p.x, top: p.y, right: q.x, bottom: q.y, width: q.x - p.x, height: q.y - p.y };
  };
  const worldBounds = () => boundsAtZoom(worldZoom());
  const worldBoundsAtZoom = z => boundsAtZoom(z);
  const worldToScreen = (x, y, cam = { x: 0, y: 0 }, shake = { x: 0, y: 0 }) => projectPoint(x, y, cam, shake);
  const screenToWorld = (x, y, cam = { x: 0, y: 0 }, shake = { x: 0, y: 0 }) => unprojectPoint(x, y, cam, shake);
  function drawBounds(cam = { x: 0, y: 0 }, shake = { x: 0, y: 0 }, overhang = {}, halo = 0) {
    const k = tiltScale();
    const a = bounds();
    const p = unprojectPoint(a.left - halo, a.top - halo, cam, shake);
    const q = unprojectPoint(a.right + halo, a.bottom + halo, cam, shake);
    const leftOver = overhang.left || 0, rightOver = overhang.right || 0;
    const topOver = overhang.top || 0, bottomOver = overhang.bottom || 0;
    const left = p.x - rightOver, right = q.x + leftOver;
    const top = p.y - bottomOver / k, bottom = q.y + topOver / k;
    return { left, right, top, bottom, width: right - left, height: bottom - top };
  }
  function reanchor(player, cam, prevK, prevZ, nextK, nextZ) {
    const s = projectPoint(player.x, player.y, cam, { x: 0, y: 0 }, prevK, prevZ);
    const q = unprojectPoint(s.x, s.y, { x: 0, y: 0 }, { x: 0, y: 0 }, nextK, nextZ);
    return { x: player.x - q.x, y: player.y - q.y };
  }
  const upright = (ctx,x,y,draw) => {
    const k=tiltScale();
    ctx.save();ctx.translate(x,y);ctx.scale(1,1/k);ctx.translate(-x,-y);
    try{return draw();}finally{ctx.restore();}
  };
  const is2D = () => tiltScale() >= 0.999;
  root.VIEWPORT = {calculate,get,bounds,hudBounds,tiltScale,spacingScaleY,depthMode,
    setZoomStage,setNightRecoveryZoom,selectedWorldZoom,worldZoom,worldBounds,worldBoundsAtZoom,drawBounds,reanchor,worldToScreen,screenToWorld,upright,is2D};
  if (typeof module !== 'undefined') module.exports = root.VIEWPORT;
})();
