export const K = .60, C = .80;
export const Pass = Object.freeze({ floor:0, decal:1, warning:2, shadow:3, gem:4, actor:5, air:6 });
export const FLOOR_CLEARANCE = .25;

// B1 changes the existing lighting only. The baseline remains the default.
const visualProfiles=Object.freeze({
  original:Object.freeze({sky:0x9fb3d5,ground:0x7b6c50,sun:0xffe3bc,lamp:0xffa64e,courier:0xffc375,
    mist:0x9daab2,ambient:1,key:1,lampGain:1,actorBase:Object.freeze([.88,.92,.98]),actorGain:Object.freeze([.17,.11,.025])}),
  ink:Object.freeze({sky:0x9db5d6,ground:0x74665b,sun:0xd7e0f3,lamp:0xffaf60,courier:0xffc57c,
    mist:0x879eae,ambient:.94,key:.96,lampGain:1.16,actorBase:Object.freeze([.83,.89,1.0]),actorGain:Object.freeze([.28,.17,-.065])}),
  // V0.8-B3 sakura only: lavender moonlight with warmer lantern pools. The
  // acoustic night-town and rain-port palettes remain untouched.
  sakura:Object.freeze({sky:0xa7b7d8,ground:0x7a6a60,sun:0xe2e8ff,lamp:0xffb47a,courier:0xffcf98,
    mist:0xb4a2ad,ambient:.96,key:1.02,lampGain:1.2,actorBase:Object.freeze([.84,.88,.98]),actorGain:Object.freeze([.3,.19,.01])}),
  // V0.9 S5 hyakki-kyoto profile A: dusk-indigo sky with warmer paper-lantern
  // pools over the night-market tiles. Other stages keep their own profiles.
  kyoto:Object.freeze({sky:0x8ea2c9,ground:0x77624c,sun:0xffe0b4,lamp:0xffb45e,courier:0xffcf8a,
    mist:0xa79a9c,ambient:.98,key:1,lampGain:1.28,actorBase:Object.freeze([.86,.9,.98]),actorGain:Object.freeze([.3,.19,.02])}),
  // S5 R2 DEV candidate only (panel opt-in, default off): cooler/dimmer key and
  // lower lamp gain move HD luminance toward the Canvas baseline while keeping
  // paper-lantern pools and sign readability. Original kyoto profile unchanged.
  'kyoto-r2':Object.freeze({sky:0x7e93bd,ground:0x6b5a48,sun:0xf2d9b0,lamp:0xffaa52,courier:0xffc98a,
    mist:0x9a8f98,ambient:.94,key:.94,lampGain:1.12,actorBase:Object.freeze([.84,.88,.97]),actorGain:Object.freeze([.26,.17,.01])}),
  // V0.10 S6 snow-temple profile A: cool blue-grey daylight over bright snow
  // tiles (slightly dimmer key so white skill sprites stay legible), warm
  // amber stone/paper lanterns pulled forward by a higher lamp gain.
  snow:Object.freeze({sky:0x9fb4cf,ground:0x71809a,sun:0xeaf2ff,lamp:0xffb45e,courier:0xffd09a,
    mist:0xb9c8d8,ambient:.92,key:.94,lampGain:1.35,actorBase:Object.freeze([.8,.86,.96]),actorGain:Object.freeze([.3,.2,0])}),
  // S6 R2 DEV candidate only (panel opt-in, default off): deeper blue-grey
  // ground and dimmer key/ambient separate white ice raster and snowflakes
  // from bright snow tiles; warmer amber lamp keeps stone-lantern pools.
  // Original snow profile unchanged.
  // Muse A candidate refinement (still opt-in): R2 measured only halfway to
  // the Canvas luminance on snow (audit HD 120.4 vs Canvas 93.9; R2 spawn
  // 114.5), so the candidate deepens ground/key/ambient one further step.
  // Unlit white skill sprites keep full raster brightness while the lit
  // snow ground darkens, raising white-on-snow contrast. lampGain and
  // actorBase are unchanged, so lantern pools and actors keep R2 tone.
  'snow-r2':Object.freeze({sky:0x8fa6c4,ground:0x506482,sun:0xdfeaff,lamp:0xffab52,courier:0xffc98a,
    mist:0xa9bcd2,ambient:.80,key:.82,lampGain:1.22,actorBase:Object.freeze([.76,.83,.95]),actorGain:Object.freeze([.3,.2,0])}),
  // V0.11 S7 spirit-ferry profile A: grey-cyan dusk over the riverbank with
  // pale teal local ghost-mist sheets (shared HD-2D mist, ferry tint) and
  // warm spirit-lantern pools. Rain-port sea/wave machinery is not reused.
  ferry:Object.freeze({sky:0x8fa8b8,ground:0x5f6f66,sun:0xd8e8e0,lamp:0xffc06a,courier:0xffd09a,
    mist:0xa8c4bc,ambient:.94,key:.97,lampGain:1.3,actorBase:Object.freeze([.84,.9,.95]),actorGain:Object.freeze([.28,.18,-.02])}),
  // S7 R2 DEV candidate only (panel opt-in, default off): cooler/dimmer key with
  // a blue-grey ground moves the painted river corners from vivid teal toward
  // the Canvas navy while keeping warm spirit-lantern pools. The original
  // art/path/terrain tiles are untouched; no rain-port sea/wave machinery.
  'ferry-r2':Object.freeze({sky:0x7f97a8,ground:0x46545c,sun:0xc9dcee,lamp:0xffb45e,courier:0xffc98a,
    mist:0x9db4b8,ambient:.88,key:.90,lampGain:1.18,actorBase:Object.freeze([.80,.86,.94]),actorGain:Object.freeze([.26,.17,-.02])}),
  // V0.12 S8 yomi profile A: dark-ink cold light. Dim indigo sky/ground and a
  // cooler key keep the basalt ground dark, while pale cold lantern gain and
  // a blue-leaning actor base keep actors and boss warnings readable on it.
  yomi:Object.freeze({sky:0x64779e,ground:0x3d4356,sun:0xcfe0ff,lamp:0x9fd4ff,courier:0xd6e8ff,
    mist:0x7e93b8,ambient:.88,key:.9,lampGain:1.35,actorBase:Object.freeze([.78,.84,.98]),actorGain:Object.freeze([.3,.22,.06])}),
  // S8 R2 DEV candidate only (panel opt-in, default off): deeper dark-ink ground
  // with a brighter cold actor base so silhouettes separate from basalt; cold
  // lamp posts keep their blue pools (lower gain, less wash) while the courier
  // light turns warm, restoring the cold/warm contrast around the player.
  // Original yomi profile unchanged.
  'yomi-r2':Object.freeze({sky:0x54688e,ground:0x333a4c,sun:0xdceaff,lamp:0x9fd4ff,courier:0xffd9a0,
    mist:0x6e84a9,ambient:.85,key:.88,lampGain:1.18,actorBase:Object.freeze([.84,.9,1.0]),actorGain:Object.freeze([.3,.22,.05])}),
  // S4 V0.9-AB bamboo-maze DEV only: muted grove-green daylight (A 幽靜墨竹
  // tokens) with warm amber stone-lantern pools; other stages untouched.
  bamboo:Object.freeze({sky:0x93a58f,ground:0x4a5a3e,sun:0xe8e4c0,lamp:0xffb45e,courier:0xffcf8a,
    mist:0x9aa88e,ambient:.96,key:.98,lampGain:1.18,actorBase:Object.freeze([.86,.92,.96]),actorGain:Object.freeze([.28,.18,.02])}),
  // S4 V0.9-D (brcde full mode only): modestly brighter cold-green grove light
  // with warmer lantern pools; the AB bamboo profile above stays untouched.
  'bamboo-r2':Object.freeze({sky:0xa3b89b,ground:0x55684a,sun:0xf2ecc8,lamp:0xffbe6e,courier:0xffd69a,
    mist:0xaab9a0,ambient:1.02,key:1.04,lampGain:1.32,actorBase:Object.freeze([.90,.95,.98]),actorGain:Object.freeze([.30,.19,.02])})
});
export function visualProfile(id){return id==='sakura'?visualProfiles.sakura:id==='kyoto'?visualProfiles.kyoto:id==='kyoto-r2'?visualProfiles['kyoto-r2']:id==='snow'?visualProfiles.snow:id==='snow-r2'?visualProfiles['snow-r2']:id==='ferry'?visualProfiles.ferry:id==='ferry-r2'?visualProfiles['ferry-r2']:id==='yomi'?visualProfiles.yomi:id==='yomi-r2'?visualProfiles['yomi-r2']:id==='bamboo'?visualProfiles.bamboo:id==='bamboo-r2'?visualProfiles['bamboo-r2']:id==='ink'?visualProfiles.ink:visualProfiles.original;}
export function visualStyleId(id){return id==='sakura'?'sakura':id==='kyoto'?'kyoto':id==='kyoto-r2'?'kyoto-r2':id==='snow'?'snow':id==='snow-r2'?'snow-r2':id==='ferry'?'ferry':id==='ferry-r2'?'ferry-r2':id==='yomi'?'yomi':id==='yomi-r2'?'yomi-r2':id==='bamboo'?'bamboo':id==='bamboo-r2'?'bamboo-r2':id==='ink'?'ink':'original';}
// B3R: depth and petals start on. Light and mist stay optional and start off:
// desktop frame time was vsync-locked, so their GPU time is not a zero-cost claim.
export const SakuraDefaults=Object.freeze({light:false,mist:false,motion:true,dof:true});
export function sakuraOptions(values={}){
  return Object.freeze({
    light:values.light===true,mist:values.mist===true,motion:values.motion!==false,dof:values.dof!==false
  });
}
// Match the framebuffer. The shared actor pass stays at 0.9 and is not used here.
export function sakuraSignPixels(worldW, worldH, backingW, viewW) {
  const ratio = backingW > 0 && viewW > 0 ? backingW / viewW : 1;
  const scale = Math.min(3, Math.max(1, ratio));
  return {
    scale,
    pw: Math.ceil(worldW * scale / 16) * 16,
    ph: Math.ceil(worldH * scale / 16) * 16
  };
}
// Far-veil fraction of c-lite. Peak stays under 1, so the top wash is dimmer than a constant 0.72.
export const SAKURA_VEIL_LOW = 0.20;
export const SAKURA_VEIL_HIGH = 0.48;
function sakuraVeilHash(i) {
  const x = Math.sin((i + 1) * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}
export function sakuraDepthBreath(time) {
  const t = Number.isFinite(time) ? Math.max(0, time) : 0;
  let start = 0, from = (SAKURA_VEIL_LOW + SAKURA_VEIL_HIGH) / 2;
  for (let index = 0; index < 400; index++) {
    const span = 3.4 + sakuraVeilHash(index) * 4.2;
    const to = SAKURA_VEIL_LOW + sakuraVeilHash(index + 409) * (SAKURA_VEIL_HIGH - SAKURA_VEIL_LOW);
    const end = start + span;
    if (t < end) {
      const fade = Math.min(span * 0.38, 1.6);
      const f = Math.max(0, Math.min(1, (t - start) / fade));
      const s = f * f * (3 - 2 * f);
      return from + (to - from) * s;
    }
    from = to;
    start = end;
  }
  return from;
}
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
  'c-lite':Object.freeze({id:'c-lite',far:.72,near:.64,edge:.35,start:.14,end:.52,tint:Object.freeze([.34,.43,.47])}),
  // S4 V0.9-C/D bamboo-lite: gentler than sakura c-lite (no heavy veil) —
  // far grove pales toward cyan-green, near stays deep ink-green. Player and
  // boss neighbourhoods keep depthProtection in the shader path.
  'bamboo-lite':Object.freeze({id:'bamboo-lite',far:.32,near:.28,edge:.18,start:.16,end:.55,tint:Object.freeze([.52,.66,.60])})
});
export function depthProfile(id){return Object.hasOwn(depthProfiles,id)?depthProfiles[id]:depthProfiles.off;}
export function depthEntry(id){return ['space','space-b','space-c'].includes(id)?'c-lite':'off';}
// Single authoritative per-stage HD-2D render profile across all 8 stages.
// Shared by public HD-2D, unified LAN DEV (?dev=1&hd2d=lan), and per-stage labs.
export const STAGE_RENDER_PROFILES=Object.freeze({
  'night-town':Object.freeze({effects:Visual.approved,candidate:Candidate.all,depth:'c-lite',fog:'light',visualStyle:'ink',portLab:false,sakuraAir:false}),
  'rain-port':Object.freeze({effects:0,candidate:0,depth:'off',fog:'off',visualStyle:'original',portLab:true,sakuraAir:false}),
  'sakura-pass':Object.freeze({effects:Visual.approved,candidate:Candidate.all,depth:'c-lite',fog:'light',visualStyle:'ink',portLab:false,sakuraAir:true}),
  'bamboo-maze':Object.freeze({effects:Visual.approved,candidate:Candidate.all,depth:'bamboo-lite',fog:'light',visualStyle:'bamboo-r2',portLab:false,sakuraAir:false}),
  'hyakki-kyoto':Object.freeze({effects:Visual.approved,candidate:Candidate.all,depth:'off',fog:'light',visualStyle:'kyoto',portLab:false,sakuraAir:false}),
  'snow-temple':Object.freeze({effects:Visual.approved,candidate:Candidate.all,depth:'off',fog:'light',visualStyle:'snow',portLab:false,sakuraAir:false}),
  'spirit-ferry':Object.freeze({effects:Visual.approved,candidate:Candidate.all,depth:'off',fog:'light',visualStyle:'ferry',portLab:false,sakuraAir:false}),
  yomi:Object.freeze({effects:Visual.approved,candidate:Candidate.all,depth:'off',fog:'light',visualStyle:'yomi',portLab:false,sakuraAir:false})
});
export function stageRenderProfile(stage){return Object.hasOwn(STAGE_RENDER_PROFILES,stage)?STAGE_RENDER_PROFILES[stage]:STAGE_RENDER_PROFILES['night-town'];}
export function visualConfiguration(id,locked=false){
  if(locked)return {effects:0,candidate:0,depth:'off'};
  const depth=depthEntry(id);
  return {effects:visualPreset(id),candidate:id==='candidate'||depth!=='off'?Candidate.all:0,depth};
}
export function depthProtection(x,z,px,pz,bx,bz){
  const dxp=x-px, dzp=z-pz, dp=Math.sqrt(dxp*dxp+dzp*dzp);
  const tp=dp<=165?0:dp>=300?1:(dp-165)/135;
  const sp=tp*tp*(3-2*tp);
  const dxb=x-bx, dzb=z-bz, db=Math.sqrt(dxb*dxb+dzb*dzb);
  const tb=db<=195?0:db>=340?1:(db-195)/145;
  const sb=tb*tb*(3-2*tb);
  return sp<sb?sp:sb;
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

// Delivery-ring keep test. u/v are decal plane UVs; v=1 is the canvas top.
// Canvas angle 0 is +x and +y runs down the texture; the arc ends at the top.
export function deliveryRingKeeps(u, v, cut, aspectX, aspectY) {
  if (!(cut < 0.999)) return true;
  if (cut <= 0.001) return false;
  const ny = ((1 - v) - 0.5) * aspectY, nx = (u - 0.5) * aspectX;
  let ang = Math.atan2(ny, nx);
  const start = -Math.PI / 2 + Math.PI * 2 * (1 - cut);
  if (ang < start) ang += Math.PI * 2;
  if (ang >= start + Math.PI * 2) ang -= Math.PI * 2;
  return ang <= start + Math.PI * 2 * cut;
}

export function placeSprite(row, out) {
  const box = row.box || unitBox, upright = row.billboard === true || row.pass >= Pass.gem;
  const upY = upright ? C : 0, upZ = upright ? -K : -1;
  const sx = row.scaleX, sy = row.scaleY;
  const angle = row.angle, cos = angle ? Math.cos(angle) : 1, sin = angle ? Math.sin(angle) : 0;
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

// M5-52: exact screen-space AABB test for one sprite quad. The camera is
// orthographic at (cam.x, *, cam.z) looking along -Z tilted by K/C, so
// screen-x = worldX-cam.x and screen-up = C*worldY-K*(worldZ-cam.z).
// bx/by are the quad's full edge vectors (corners are center ± bx/2 ± by/2).
// A quad failing this test cannot contribute any visible pixel.
export function spriteOutsideView(cx, cy, cz, bxX, bxY, bxZ, byX, byY, byZ, cam) {
  if (Math.abs(cx-cam.x) - (Math.abs(bxX)+Math.abs(byX))/2 > cam.width/2 + 1) return true;
  const up = C*cy - K*(cz-cam.z);
  const extent = (Math.abs(C*bxY-K*bxZ) + Math.abs(C*byY-K*byZ))/2;
  return Math.abs(up) - extent > cam.height/2 + 1;
}

// Solids are tilted planes (rotation -asin(K), scale dw x dh, centred at
// (row.x, dh*C/2, row.z - dh*K/2) plus FLOOR_CLEARANCE), so their full
// edge vectors are bx=(dw,0,0) and by=(0, dh*C, -dh*K). Culled only when
// the whole plane sits beyond a 320px safety margin: tall casters off
// screen can still throw a shadow into the view edge, and the margin
// covers the sun's horizontal throw for the tallest scenery. Terrain,
// shop/shrine relief meshes and malformed boxes are never culled.
export const SOLID_CULL_MARGIN = 320;
export function solidOutsideView(row, cam) {
  if (!row || row.pass === Pass.floor || row.kind === 'terrain' ||
      row.kind === 'shop' || row.kind === 'shrine' || !cam) return false;
  const box = row.box;
  if (!box || !Number.isFinite(box.dw) || !Number.isFinite(box.dh) ||
      box.dw <= 0 || box.dh <= 0 || !Number.isFinite(row.x) || !Number.isFinite(row.z)) return false;
  const dh = box.dh;
  return spriteOutsideView(row.x, dh * C / 2 + FLOOR_CLEARANCE,
    row.z - dh * K / 2 + FLOOR_CLEARANCE * C / K,
    box.dw, 0, 0, 0, dh * C, -dh * K,
    { x: cam.x, z: cam.z, width: cam.width + SOLID_CULL_MARGIN * 2, height: cam.height + SOLID_CULL_MARGIN * 2 });
}

// C1a: exact main-viewport projection of a tilted solid, including full dh
// and a conservative 2-unit pad. True only when the plane cannot contribute
// any main-view pixel. This is not the 320px shadow-margin cull, and it does
// not shrink routePropMargin. Terrain and malformed boxes stay in view.
export const SOLID_MAIN_VIEW_PAD = 2;
export function solidOutsideMainView(row, cam) {
  if (!row || row.pass === Pass.floor || row.kind === 'terrain' || !cam) return false;
  const box = row.box;
  if (!box || !Number.isFinite(box.dw) || !Number.isFinite(box.dh) ||
      box.dw <= 0 || box.dh <= 0 || !Number.isFinite(row.x) || !Number.isFinite(row.z)) return false;
  const dh = box.dh;
  const cx = row.x, cy = dh * C / 2 + FLOOR_CLEARANCE;
  const cz = row.z - dh * K / 2 + FLOOR_CLEARANCE * C / K;
  const bxX = box.dw, byY = dh * C, byZ = -dh * K;
  const pad = SOLID_MAIN_VIEW_PAD;
  if (Math.abs(cx - cam.x) - (Math.abs(bxX) + 0) / 2 > cam.width / 2 + pad) return true;
  const up = C * cy - K * (cz - cam.z);
  const extent = (Math.abs(C * 0 - K * 0) + Math.abs(C * byY - K * byZ)) / 2;
  return Math.abs(up) - extent > cam.height / 2 + pad;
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
      row.image = row.box = row.kind = row.phase = row.key = row.blend = row.localFade = null;
      row.white = 0; row.mutedSplash = false; row.background = false; row.billboard = false;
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
const BOSS_MOTION_ATLAS_PATH = 'assets/img/stages/night-town/bosses/night-town-boss/night-town-boss__motion.webp';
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
export function hintSpriteBatches(rows, classify, keyOf, slots, capacity, mixedBlend=false) {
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
    if (count && ((!mixedBlend && row.blend !== blend) || count >= capacity ||
        (!keys.has(key) && keys.size >= slots))) flush();
    if (!first) { first = row; blend = row.blend; }
    keys.add(key); count++;
  }
  flush();
}

// M5-52: kinds whose textures also serve solid or painted-portrait meshes
// (those paths sample the map full-frame and never apply the sprite
// windowUV clip), plus one-shot warm/preload entries. Extended alpha
// cropping must never touch them; the pre-existing player/boss/effect
// clauses in world.mjs keep their own proven conditions.
export const SPRITE_CROP_EXCLUDED_KINDS = new Set(['terrain','building','shop','shrine','scenery',
  'boss','cargo','player-detail','actor-detail','port-house-art','delivery-ring','preload']);

// Full-frame extended crop: immutable sources only (decoded images, or
// canvas/bitmap sources still at revision 0 = never repainted). Repainted
// offscreen sheets always carry revision >= 1 and stay uncropped.
export function spriteCropEligible(kind, full, staticSource, pixels) {
  return full===true && staticSource===true && pixels>=128*128 && pixels<=4096*1024 &&
    !SPRITE_CROP_EXCLUDED_KINDS.has(kind) && !(typeof kind==='string' && kind.startsWith('warm/'));
}

// Subrect (cell) crop for the gem tiles: static 96x96 canvases whose
// painter boxes are exact top-based subrects (see publishSpiritGems).
export function subrectCropEligible(kind, box, pixels, revision) {
  return (kind==='gem' || kind==='gem-shadow') && revision===0 && pixels>=64*64 &&
    box?.uw>0 && box.vh>0 && box.uw*box.vh<=.75;
}

// Static full-image alphaWindow crop for immutable sprite images sampled
// through a subrect box (e.g. sakuraSourceRect, stageFrame, FRAME_BOUNDS).
// Keeps one cropped texture with a 1-texel linear filter gutter; write()
// clips each axis independently without expanding past the caller's subrect.
export function staticSubrectCropEligible(kind, box, staticSource, pixels, revision) {
  return staticSource===true && revision===0 && pixels>=128*128 && pixels<=4096*1024 &&
    box?.uw>0 && box.vh>0 && (box.u>0 || box.v>0 || box.uw<1 || box.vh<1) &&
    !SPRITE_CROP_EXCLUDED_KINDS.has(kind) && !(typeof kind==='string' && kind.startsWith('warm/'));
}

// Only trim fully transparent margins. Keep a filter gutter so clamp-to-edge
// remains transparent even when the original UV extends beyond the new map.
export function alphaWindow(rgba,w,h) {
  let l=w,t=h,r=-1,b=-1;
  for(let y=0;y<h;y++) {
    const start=y*w*4+3;
    let x=0;
    while(x<w && !rgba[start+4*x])x++;
    if(x===w)continue;
    l=Math.min(l,x);t=Math.min(t,y);b=y;
    x=w-1;
    while(!rgba[start+4*x])x--;
    r=Math.max(r,x);
  }
  if(r<0)return null;
  l=Math.max(0,l-1);t=Math.max(0,t-1);
  return {x:l,y:t,w:Math.min(w,r+2)-l,h:Math.min(h,b+2)-t};
}

// The quad, pivot, lighting, mirroring and draw depth stay in source space.
export function windowUV(p,window) {
  p.u=(p.u-window.u)/window.uw;
  p.v=(p.v-window.v)/window.vh;
  p.uw/=window.uw;
  p.vh/=window.vh;
}

// Sparse animation frames often have a large empty interior even after a
// rectangular trim. Pack nonempty horizontal runs into equal-height shelves.
// Each strip samples the original rows immediately above/below its boundary.
export function stripAtlas(pixels,w,h,crop) {
  const step=20, strips=[], used=[], active=new Uint8Array(w);
  for(let y=crop.y;y<crop.y+crop.h;y+=step){
    const end=Math.min(y+step,crop.y+crop.h);
    const top=Math.max(0,y-1),bottom=Math.min(h,end+1);
    active.fill(0);
    for(let row=top;row<bottom;row++){
      let i=(row*w+crop.x)*4+3;
      for(let x=crop.x;x<crop.x+crop.w;x++,i+=4)active[x]|=pixels[i];
    }
    let last=-1;
    for(let x=crop.x;x<crop.x+crop.w;x++){
      if(!active[x])continue;
      if(last<0 || x-last>24)strips.push({x:Math.max(0,x-1),y,top,bottom,end});
      const part=strips[strips.length-1];
      part.width=Math.min(w,x+2)-part.x;
      last=x;
    }
  }
  if(!strips.length || strips.length>256)return null;
  strips.sort((a,b)=>b.width-a.width);
  let limit=Math.max(1024,strips[0].width);
  // First-fit decreasing, identical sorted strips. Try tighter shelf widths
  // before allocating. Commit only a smaller area, retaining the 10% rule.
  if(globalThis.M7?.portTouch && strips.length<=64){
    const widths=[], max=limit;
    let best=Infinity;
    for(let cap=max;cap>=strips[0].width;cap-=32){
      widths.length=0;
      let widest=0;
      for(const part of strips){
        let i=0;
        while(i<widths.length && widths[i]+part.width>cap)i++;
        const n=(widths[i]||0)+part.width;
        widths[i]=n;
        if(n>widest)widest=n;
      }
      const area=widest*widths.length;
      if(area<best && widths.length*(step+2)<=2048){best=area;limit=cap;}
    }
  }
  for(const part of strips){
    let shelf=used.findIndex(n=>n+part.width<=limit);
    if(shelf<0){shelf=used.length;used.push(0);}
    part.left=used[shelf];part.base=shelf*(step+2);
    used[shelf]+=part.width;
  }
  const aw=Math.max(...used),ah=used.length*(step+2);
  if(aw*ah>=crop.w*crop.h*.9 || ah>2048)return null;
  const data=new Uint8ClampedArray(aw*ah*4);
  for(const part of strips){
    const {top,bottom,left,base,x,y,end,width}=part;
    for(let row=top;row<bottom;row++){
      const start=(row*w+x)*4;
      data.set(pixels.subarray(start,start+width*4),((base+row-top)*aw+left)*4);
    }
    part.u=left/aw;part.v=1-(base+end-top)/ah;
    part.uw=width/aw;part.vh=(end-y)/ah;
    part.cx=(x+width/2)/w-.5;part.cy=.5-(y+end)/2/h;
    part.sx=width/w;part.sy=(end-y)/h;
  }
  return {data,width:aw,height:ah,strips};
}

// Sparse upright scenery (bamboo stalks, fences, lanterns) wastes 45-60% of
// rasterized fragments on alpha-0 margins. Partition the alphaWindow into
// disjoint horizontal strip quads with a 1-texel bilinear gutter so every
// non-zero pixel samples identically without changing the texture or UV grid.
export function sceneryStripQuads(rgba,w,h,step=48,gap=16) {
  if (!rgba || !(w>0) || !(h>0)) return null;
  const crop=alphaWindow(rgba,w,h);
  if (!crop) return null;
  const quads=[], active=new Uint8Array(w);
  let area=0;
  for (let y=crop.y; y<crop.y+crop.h; y+=step) {
    const end=Math.min(y+step,crop.y+crop.h);
    const top=Math.max(0,y-1), bottom=Math.min(h,end+1);
    active.fill(0);
    for (let row=top; row<bottom; row++) {
      let i=(row*w+crop.x)*4+3;
      for (let x=crop.x; x<crop.x+crop.w; x++, i+=4) active[x]|=rgba[i];
    }
    let last=-1, run=null;
    for (let x=crop.x; x<crop.x+crop.w; x++) {
      if (!active[x]) continue;
      if (last<0 || x-last>gap) {
        if (run) { area+=(run.px1-run.px0)*(end-y); quads.push(run); }
        run={px0:Math.max(0,x-1), px1:Math.min(w,x+2), py0:y, py1:end};
      } else {
        run.px1=Math.min(w,x+2);
      }
      last=x;
    }
    if (run) { area+=(run.px1-run.px0)*(end-y); quads.push(run); }
  }
  if (!quads.length || quads.length>128 || area>=w*h*.85) return null;
  return {
    areaRatio: area/(w*h),
    quads: quads.map(({px0,px1,py0,py1}) => {
      const u0=px0/w, u1=px1/w, v0=1-py1/h, v1=1-py0/h;
      return {u0,u1,v0,v1, x0:u0-.5, x1:u1-.5, y0:v0-.5, y1:v1-.5};
    })
  };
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
