export const K = .60, C = .80;
export const Pass = Object.freeze({ floor:0, decal:1, warning:2, shadow:3, gem:4, actor:5, air:6 });
export const FLOOR_CLEARANCE = .25;

// B1 changes the existing lighting only. The baseline remains the default.
const visualProfiles=Object.freeze({
  original:Object.freeze({sky:0x9fb3d5,ground:0x7b6c50,sun:0xffe3bc,lamp:0xffa64e,courier:0xffc375,
    mist:0x9daab2,ambient:1,key:1,lampGain:1,actorBase:Object.freeze([.88,.92,.98]),actorGain:Object.freeze([.17,.11,.025])}),
  ink:Object.freeze({sky:0x9db5d6,ground:0x74665b,sun:0xd7e0f3,lamp:0xffaf60,courier:0xffc57c,
    mist:0x879eae,ambient:.94,key:.96,lampGain:1.16,actorBase:Object.freeze([.83,.89,1.0]),actorGain:Object.freeze([.28,.17,-.065])})
});
export function visualProfile(id){return id==='ink'?visualProfiles.ink:visualProfiles.original;}
export function visualStyleId(id){return id==='ink'?'ink':'original';}
// Retired B3 bit is masked out even in legacy diagnostic inputs.
export const Visual=Object.freeze({lantern:1,grounding:2,atmosphere:8,approved:11,all:11});
export function visualMask(value){return Number.isInteger(value)&&value>=0&&value<=15?value&Visual.approved:0;}
export function visualPreset(id){return id==='all'||id==='candidate'||id==='space'||id==='space-b'||id==='space-c'?Visual.approved:id==='ink'?Visual.lantern:0;}
// Retired C3 and D1/D2/D4 bits never reactivate rejected effects.
export const Candidate=Object.freeze({terrain:1,layers:2,motion:8,all:11});
export function candidateMask(value){return Number.isInteger(value)&&value>=0&&value<=15?value&Candidate.all:0;}
// Legacy D diagnostics remain zero; no retired D effect can reactivate.
export function spaceMask(){return 0;}
// World-space atmospheric perspective, not texture defocus. Linear RGB.
const depthProfiles=Object.freeze({
  off:Object.freeze({id:'off',far:0,near:0,edge:0,start:.12,end:.48,tint:[0,0,0]}),
  // A's entire far-field wash, C's near/edge contrast.
  'c-lite':Object.freeze({id:'c-lite',far:.72,near:.64,edge:.35,start:.14,end:.52,tint:Object.freeze([.34,.43,.47])})
});
export function depthProfile(id){return Object.hasOwn(depthProfiles,id)?depthProfiles[id]:depthProfiles.off;}
export function depthEntry(id){return ['space','space-b','space-c'].includes(id)?'c-lite':'off';}
export function visualConfiguration(id,locked=false){
  if(locked)return {effects:0,candidate:0,depth:'off'};
  const depth=depthEntry(id);
  return {effects:visualPreset(id),candidate:id==='candidate'||depth!=='off'?Candidate.all:0,depth};
}
export function depthProtection(x,z,px,pz,bx,bz){
  const smooth=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
  return Math.min(smooth(165,300,Math.hypot(x-px,z-pz)),smooth(195,340,Math.hypot(x-bx,z-bz)));
}
export function rainPortReefMist(x,z,bank,px,pz,bx,bz) {
  const offshore=Math.max(bank.minY-z,z-bank.maxY);
  const t=Math.max(0,Math.min(1,(offshore-15)/185));
  return .25*t*t*(3-2*t)*depthProtection(x,z,px,pz,bx,bz);
}
export function sceneDepthCue(z,camZ,height){
  const depth=Math.max(-1,Math.min(1,(z-camZ)/Math.max(1,height/.60*.32)));
  const far=Math.max(0,-depth),near=Math.max(0,depth);
  return {tint:[1-.16*far-.11*near,1-.10*far-.15*near,1-.035*far-.22*near],haze:.30*far};
}
export function sceneDepthTint(z,camZ,height){return sceneDepthCue(z,camZ,height).tint;}
export function lanternPulse(t,x,z){
  return 1+.23*Math.sin(t*3.1+x*.013+z*.007)+.09*Math.sin(t*7.3+x*.019);
}
export function groundingShadow(rx,rz,alpha){
  return {rx:rx*1.10,rz:rz*1.18,alpha:Math.min(.55,alpha*1.23)};
}

const unitBox = {u:0,v:0,uw:1,vh:1,dx:-.5,dy:-.5,dw:1,dh:1};

export function placeSprite(row, out) {
  const box = row.box || unitBox, upright = row.pass >= Pass.gem;
  const upY = upright ? C : 0, upZ = upright ? -K : -1;
  const sx = row.scaleX, sy = row.scaleY;
  const cos = Math.cos(row.angle), sin = Math.sin(row.angle);
  const flipU = sx*box.dw<0 ? -1 : 1, flipV = sy*box.dh<0 ? -1 : 1;
  const rx = cos*sx*box.dw*flipU, ry = -sin*sy*box.dw*flipU;
  const ux = sin*sx*box.dh*flipV, uy = cos*sy*box.dh*flipV;
  const localX = box.dx+box.dw/2, localY = box.dy+box.dh/2;
  const offsetY = sy*(sin*localX+cos*localY);
  out.bxX=rx;out.bxY=ry*upY;out.bxZ=ry*upZ;
  out.byX=ux;out.byY=uy*upY;out.byZ=uy*upZ;
  out.x=row.x+sx*(cos*localX-sin*localY);
  const base = upright ? row.height : FLOOR_CLEARANCE + row.pass*.05;
  out.y=base-offsetY*upY;
  out.z=row.z-offsetY*upZ+(upright?0:base*C/K);
  // Move along the camera ray until every corner clears the floor. This
  // preserves the original projected rectangle and the world-space sort key.
  const cornerDrop=(Math.abs(out.bxY)+Math.abs(out.byY))/2;
  const correction=Math.max(0,FLOOR_CLEARANCE+cornerDrop-out.y);
  out.y+=correction;
  out.z+=correction*C/K;
  out.minY=out.y-cornerDrop;
  out.correction=correction;
  out.orientation=rx*uy-ry*ux;
  const uw=box.uw??1, vh=box.vh??1;
  out.u=(box.u??0)+(flipU<0?uw:0);
  out.v=1-(box.v??0)-(flipV<0?0:vh);
  out.uw=uw*flipU;
  out.vh=vh*flipV;
  return out;
}

export function cameraFrame(cam, shake, bounds, zoom) {
  return {
    x:cam.x-shake.x+450+(bounds.left+bounds.width/2-450)/zoom,
    z:cam.y-shake.y+(300+(bounds.top+bounds.height/2-300)/zoom)/K,
    width:bounds.width/zoom, height:bounds.height/zoom
  };
}

// Two borrowed buffers. The compositor reads them synchronously before the next tick.
export function makePresentation(limit = 8192) {
  const frames = [{rows:[]}, {rows:[]}];
  const ids = new WeakMap();
  let frame, generation = 0, serial = 0;
  return {
    begin(meta) {
      frame = frames[generation++ % 2];
      frame.count = 0;
      frame.tick = generation;
      frame.meta = meta;
    },
    add(pass, owner, x, z, depth) {
      if (frame.count === limit) throw new Error('presentation capacity');
      if (owner && !ids.has(owner)) ids.set(owner, ++serial);
      const i = frame.count++;
      const row = frame.rows[i] ||= {};
      row.pass = pass;
      row.x = x;
      row.z = z;
      row.depth = depth;
      row.id = owner ? ids.get(owner) : 0;
      row.order = i;
      row.height = row.revision = row.angle = 0;
      row.alpha = row.scaleX = row.scaleY = 1;
      row.image = row.box = row.kind = row.phase = row.key = row.blend = null;
      row.white = 0;
      return row;
    },
    finish() {
      // Higher slots can contain art from despawned actors. Release those references.
      for (let i=frame.count; i<frame.previousCount; i++) frame.rows[i].image = null;
      frame.previousCount=frame.count;
      return frame;
    }
  };
}

// R.4 A: the boss motion atlas is 16 MiB and its post-preheat upload costs 32.3 ms.
// Eviction orders general cold textures first and only reaches the atlas when the
// budget is still unmet — a soft preference, not a hard pin.
const BOSS_MOTION_ATLAS_PATH = '/assets/img/enemies/night-town-boss/night-town-boss__motion.webp';
const isBossMotionAtlas = key =>
  typeof key === 'string' && key.split(/[?#]/, 1)[0].endsWith(BOSS_MOTION_ATLAS_PATH);

export function coldTextureCandidates(textures, retained, frame) {
  const general = [], atlas = [];
  for (const [key, entry] of textures)
    if (frame - entry.seen > 120 && !retained.has(key))
      (isBossMotionAtlas(key) ? atlas : general).push([key, entry]);
  const bySeen = (a, b) => a[1].seen - b[1].seen;
  general.sort(bySeen);
  atlas.sort(bySeen);
  return [...general, ...atlas];
}

// Capacity only: preserve sorted draw order and the renderer's actual split guards.
// classify: 0 = opaque solid (does not flush), 1 = sprite, 2 = flush boundary.
export function hintSpriteBatches(rows, classify, keyOf, slots, capacity) {
  const keys = new Set();
  let first = null, count = 0, blend;
  const flush = () => {
    if (first) first.batchCapacityHint = count;
    first = null; count = 0; keys.clear();
  };
  for (const row of rows) {
    const role = classify(row);
    if (role === 0) continue;
    if (role === 2) { flush(); continue; }
    // If runtime texture identity unexpectedly differs, a mid-batch split has
    // a safe small default rather than a stale hint from a recycled row.
    row.batchCapacityHint = 32;
    const key = keyOf(row);
    if (count && (row.blend !== blend || count >= capacity ||
        (!keys.has(key) && keys.size >= slots))) flush();
    if (!first) { first = row; blend = row.blend; }
    keys.add(key); count++;
  }
  flush();
}

// Only an actually broken pillar after all of the native 1.1s debris
// window is static. Keep the original painter for every other state.
export function brokenPillarRevision(pillar, elapsed) {
  if (pillar?.broken !== true || pillar.hits !== 3 ||
      !Number.isFinite(pillar.impactAt) || !Number.isFinite(elapsed) ||
      elapsed - pillar.impactAt < 1.1) return null;
  return 'broken-pillar:' + pillar.impactAt;
}

// Intact pillars after their complete impact/debris window only animate the
// broad halo. Quantize its sine amplitude (not simulation time) to 17 bounded
// phases. At maximum native blur 60px, error is <= 0.525px; the native body,
// text, sharp edge, raster lattice and impact path remain unchanged.
export function pillarGlowSample(pillar, elapsed) {
  if (!pillar || pillar.broken || !Number.isFinite(elapsed) ||
      elapsed-(pillar.impactAt ?? -99)<1.1) return null;
  const bucket=Math.round(Math.sin(elapsed*4)*8);
  const phase=Math.asin(bucket/8), period=2*Math.PI;
  const sampleTime=(phase+period*Math.ceil((elapsed*4-phase)/period))/4;
  return {bucket,sampleTime,revision:`pillar-glow:${bucket}:${pillar.hits||0}`};
}

// Keep the original raster's sampling lattice. Only remove guaranteed clear
// pixels outside the native wide-ribbon clip, with a four-texel safety gutter.
// One crop per old tile: never create additional draw calls or split a stroke.
export function cropIceTrailTile(x,y,w,h,runs,k) {
  const scale=w*h>200000?.55:.78;
  const pw=Math.ceil(w*scale/16)*16, ph=Math.ceil(h*scale/16)*16;
  const sx=pw/w,sy=ph/h;
  const full={x,y,w,h,pw,ph,sx,sy,tx:-x*pw/w,ty:-y*ph/h,ix:0,iy:0};
  if (!Number.isFinite(k)||k<=0 || ![x,y,w,h,pw,ph].every(Number.isFinite)) return full;
  let l=pw,t=ph,r=0,b=0,hit=false;
  for(const run of runs) {
    const width=run.ball?.visualWidth;
    if (![run.x,run.y,run.endX,run.endY,width].every(Number.isFinite)||width<=0) return full;
    // Native painter clips to width/2+1, and permits the lifted ink top.
    const pad=width/2+1,up=(pad+10)/k,down=pad/k;
    const a=(Math.min(run.x,run.endX)-pad-x)*sx-4;
    const c=(Math.max(run.x,run.endX)+pad-x)*sx+4;
    const d=(Math.min(run.y,run.endY)-up-y)*sy-4;
    const e=(Math.max(run.y,run.endY)+down-y)*sy+4;
    if(c<=0||a>=pw||e<=0||d>=ph)continue;
    hit=true;l=Math.min(l,a);r=Math.max(r,c);t=Math.min(t,d);b=Math.max(b,e);
  }
  if(!hit)return null;
  const ix=Math.max(0,Math.floor(l/16)*16),iy=Math.max(0,Math.floor(t/16)*16);
  const ex=Math.min(pw,Math.ceil(r/16)*16),ey=Math.min(ph,Math.ceil(b/16)*16);
  return {x:x+ix/sx,y:y+iy/sy,w:(ex-ix)/sx,h:(ey-iy)/sy,
    pw:ex-ix,ph:ey-iy,sx,sy,tx:full.tx-ix,ty:full.ty-iy,ix,iy};
}

// Keep the painted actor's original anchor, vertical extent and pixel lattice.
// Only reduce the horizontally clear margin for known native motion poses.
export function bossRasterCrop(e,pose,x,z,foot,k,extra) {
  if(extra || !pose?.img?.naturalWidth || e?.trialBoss?.id!=='night-town-oni' ||
      ![x,z,e.x,e.y,foot,k].every(Number.isFinite) || k<=0) return null;
  // Only bounded body / blend / aura poses. Preserve the full raster for
  // wake, sweep, moving trail, and any future unreviewed pose.
  const bounded=/^(idle|run|run_start|run_brake|windup_slam|slam|recover_slam|windup_dash|phase_change|down|exhausted|air_leap|windup_leap|(?:telegraph|active|recovery)_(?:basic|final_slash))$/;
  if(!bounded.test(pose.state))return null;
  // Native atlas body 256px, phase aura 250px, seal <=140px,
  // and shikigami armor mark <=36px. Extra frozen/feared effects excluded.
  const half=128;
  const left=-394,top=-285-foot,w=788,height=370;
  const pw=Math.ceil(w*.55/16)*16,ph=Math.ceil(height*.55/16)*16;
  const sx=pw/w,sy=ph/height;
  const ix=Math.max(0,Math.floor(((-half-left)*sx-4)/16)*16);
  const ex=Math.min(pw,Math.ceil(((half-left)*sx+4)/16)*16);
  if(ex<=ix||ex-ix>=pw)return null;
  return {left:left+ix/sx,top,w:(ex-ix)/sx,h:height,pw:ex-ix,ph,sx,sy:sy*k,
    tx:-left*pw/w-x*pw/w-ix,ty:-top*ph/height-z*ph/height*k,ix,iy:0};
}
