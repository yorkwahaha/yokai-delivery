import * as T from './vendor/three.module.js';
import { makeBatch, flushBatch } from './batches.mjs';
import { K, C, Pass, FLOOR_CLEARANCE, placeSprite, alphaWindow, windowUV, stripAtlas, coldTextureCandidates, hintSpriteBatches, visualProfile, visualStyleId, Visual, visualMask, Candidate, candidateMask, sceneDepthCue, lanternPulse, depthProfile, depthProtection, rainPortReefMist, sakuraDepthBreath, spriteOutsideView, spriteCropEligible, subrectCropEligible } from './contract.mjs';
import { environment, MIST_NOISE_BYTES } from './environment.mjs';

const SLOTS = 8, CAPACITY = 2048;
const SPRITE_PASS = 100;
const MiB = 1024 * 1024;
const order = (a,b) => a.pass-b.pass || a.depth-b.depth || a.order-b.order;
const isSolid = row => row.key && (row.pass===Pass.floor || row.kind==='building' || row.kind==='shop' || row.kind==='shrine' || row.kind==='scenery');
const characterKinds = new Set(['player','enemy','boss','actor-detail','player-detail','shikigami']);
const paintedActors = new Set(['boss','cargo','player-detail','actor-detail','port-house-art']);
const sakuraSceneryKinds = new Set(['sakura-house','sakura-forest','sakura-ancient','sakura-prop','scenery']);
const fightProtection=(point)=>`min(smoothstep(165.,300.,distance(${point},drPlayer)),smoothstep(195.,340.,distance(${point},drBoss)))`;

// The same world-position wash is applied to floor and scenery only.
function atmosphereMaterial(shader,air){
  Object.assign(shader.uniforms,{drStrength:air.strength,drTint:air.tint,drBand:air.band,drCamera:air.camera,drPlayer:air.player,drBoss:air.boss,drAnchor:air.anchor});
  shader.vertexShader='varying vec3 drWorld;\n'+shader.vertexShader.replace('#include <project_vertex>',`drWorld=(modelMatrix*vec4(transformed,1.)).xyz;
    #include <project_vertex>`);
  shader.fragmentShader='varying vec3 drWorld; uniform vec3 drStrength; uniform vec3 drTint; uniform vec2 drBand; uniform vec4 drCamera; uniform vec2 drPlayer; uniform vec2 drBoss; uniform vec3 drAnchor;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    if(drStrength.x>0.){
      vec2 p=drWorld.xz;
      vec2 protectedPoint=mix(p,drAnchor.xy,drAnchor.z);
      float protect=${fightProtection('protectedPoint')};
      float depth=(p.y-drCamera.y)*.60/max(1.,drCamera.w);
      float far=smoothstep(drBand.x,drBand.y,-depth);
      float near=smoothstep(.24,.54,depth);
      float edge=smoothstep(.32,.53,abs(p.x-drCamera.x)/max(1.,drCamera.z));
      float veil=drStrength.x*far*protect;
      outgoingLight=mix(outgoingLight,drTint,veil);
      outgoingLight*=1.-protect*(drStrength.y*near+drStrength.z*edge*(.25+.75*near))*(1.-far);
    }
    #include <opaque_fragment>`);
}
function terrainMaterial(material,strength,air,wet=null){
  material.onBeforeCompile=shader=>{
    shader.uniforms.reliefStrength=strength;
    shader.fragmentShader='uniform float reliefStrength;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      if(reliefStrength>0.){
        vec2 d=vec2(.004,-.004);
        vec3 a=texture2D(map,clamp(vMapUv+d,vec2(.002),vec2(.998))).rgb;
        vec3 b=texture2D(map,clamp(vMapUv-d,vec2(.002),vec2(.998))).rgb;
        float slope=dot(a-b,vec3(.2126,.7152,.0722));
        diffuseColor.rgb*=1.+clamp(slope*2.3,-.27,.32)*reliefStrength;
      }`);
    if(wet){
      Object.assign(shader.uniforms,{portWet:wet.strength,portBank:wet.bank,portLamp:wet.lamp,portWater:wet.water,portTime:wet.time,portNight:wet.night,
        portMist:wet.mist,portMistTime:wet.mistTime,portMistTint:wet.mistTint});
      // Larger rolling swells in world coordinates; the 12px gutter
      // covers all samples. Keep all walkable land stationary.
      shader.fragmentShader='uniform float portWater; uniform float portTime;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
        #ifdef USE_MAP
          if(portWater>0.){
            float distanceToBank=max(portBank.x-drWorld.z,drWorld.z-portBank.y);
            float moving=smoothstep(8.,42.,distanceToBank);
            vec2 p=drWorld.xz;
            vec2 offset=vec2(sin(p.y*.017+portTime*1.85+sin(p.x*.006)*.6)*7.5,sin(p.x*.012-p.y*.007-portTime*1.55)*5.5);
            diffuseColor*=texture2D(map,vMapUv+offset*vec2(1.,-1.)*moving/vec2(textureSize(map,0)));
          }else{
            #include <map_fragment>
          }
        #endif`);
      // Keep the entire walkable surface untouched. The underwater side of
      // the quay receives a soft contact shade, while distant sea recedes.
      // Use the existing illustrated texture as the wetness mask. No extra
      // surface, reflection target, synthetic puddle shapes or texture uploads.
      shader.fragmentShader='uniform float portWet; uniform vec3 portBank; uniform float portLamp; uniform float portNight; uniform float portMist; uniform float portMistTime; uniform vec3 portMistTint;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        if(portWater>0.){
          float distanceToBank=max(portBank.x-drWorld.z,drWorld.z-portBank.y);
          float sea=smoothstep(0.,5.,distanceToBank);
          float shore=1.-smoothstep(0.,44.,distanceToBank);
          float farWater=smoothstep(90.,470.,distanceToBank);
          outgoingLight*=1.-sea*(.20*shore+.12*farWater);
          outgoingLight+=sea*(1.-shore)*smoothstep(.08,.38,dot(diffuseColor.rgb,vec3(.2126,.7152,.0722)))*vec3(.004,.012,.022);
        }
        if(portWet>0.){
          float z=drWorld.z;
          float land=smoothstep(portBank.x,portBank.x+14.,z)*(1.-smoothstep(portBank.y-12.,portBank.y,z));
          float wood=smoothstep(portBank.z-18.,portBank.z+18.,z);
          float value=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
          float glaze=smoothstep(.035,.32,value);
          vec2 delta=(drWorld.xz-drPlayer)/vec2(135.,210.);
          float lamp=exp(-dot(delta,delta)*1.8)*portLamp;
          float amount=land*portWet;
          outgoingLight*=1.-amount*(.15+.07*wood)*(1.-glaze);
          outgoingLight+=amount*glaze*(vec3(.034,.050,.070)*(1.-.35*wood)+vec3(.115,.066,.023)*lamp*(1.-.42*portNight));
          if(portNight>0.){
            outgoingLight*=1.-amount*(.11-.07*glaze);
            outgoingLight+=amount*glaze*glaze*vec3(.004,.014,.023);
          }
        }
        if(portNight>0.){
          float landEdge=min(drWorld.z-portBank.x,portBank.y-drWorld.z);
          if(landEdge>=0.)outgoingLight*=1.-.13*(1.-smoothstep(0.,35.,landEdge));
        }
        if(portMist>0.){
          vec2 p=drWorld.xz;
          float offshore=max(portBank.x-p.y,p.y-portBank.y);
          if(offshore>14.){
            float edge=smoothstep(14.,105.,offshore);
            float far=smoothstep(60.,430.,offshore);
            float wisps=.77+.15*sin(p.x*.005+p.y*.021-portMistTime*.30)+.08*sin(p.x*.011-p.y*.008+portMistTime*.14);
            float veil=edge*(.08+.23*far)*wisps*${fightProtection('p')};
            outgoingLight=mix(outgoingLight,portMistTint,veil);
          }
        }
        #include <opaque_fragment>`);
    }
    atmosphereMaterial(shader,{...air,anchor:{value:new T.Vector3()}});
  };
  material.customProgramCacheKey=()=>wet?'v07-port-water-mist':'v05dr-terrain';return material;
}
function sceneryMaterial(material,air){
  const haze={value:0},anchor={value:new T.Vector3(0,0,1)},localFade={value:new T.Vector4(0.5,0.5,0.2,0)},localFadeAspect={value:1};
  Object.assign(material.userData,{depthHaze:haze,drAnchor:anchor,localFade,localFadeAspect});
  material.onBeforeCompile=shader=>{
    shader.uniforms.depthHaze=haze;
    shader.uniforms.localFade=localFade;
    shader.uniforms.localFadeAspect=localFadeAspect;
    shader.fragmentShader='uniform float depthHaze; uniform vec4 localFade; uniform float localFadeAspect;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      if(depthHaze>0.) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.25,.33,.40),depthHaze);
      if(localFade.w>0.){
        vec2 lfDelta=vec2(vMapUv.x-localFade.x,(vMapUv.y-localFade.y)*localFadeAspect)/max(0.001,localFade.z);
        float lfMask=smoothstep(1.,0.,dot(lfDelta,lfDelta));
        diffuseColor.a*=1.-localFade.w*lfMask;
      }`);
    atmosphereMaterial(shader,{...air,anchor});
  };
  material.customProgramCacheKey=()=> 'v05dr-scenery-c1';return material;
}
// Same quadratic stroke and rising spark as the Canvas particle. Invert
// the monotone Y first, then refine the nearest point on the curve.
const emberShader=`
vec4 ember(vec2 uv,vec3 param,float fade){
  vec2 p=vec2(uv.x*32.-12.,9.-uv.y*48.);
  vec2 a=vec2(-7.,4.),b=vec2(param.x,-8.-.3*param.y),c=vec2(7.+.7*param.x,-19.-.6*param.y);
  vec2 d=2.*(b-a),e=a-2.*b+c;
  float t=clamp((p.y-a.y)/(c.y-a.y),0.,1.);
  for(int i=0;i<3;i++){
    vec2 tangent=d+2.*t*e;
    t=clamp(t+dot(p-a-t*(d+t*e),tangent)/dot(tangent,tangent),0.,1.);
  }
  vec2 q=p-a-t*(d+t*e);
  float dist=max(length(q)-1.25,max(-dot(p-a,normalize(d)),dot(p-c,normalize(c-b))));
  float aa=max(.001,length(fwidth(p))*.5);
  float line=.28*fade*(1.-smoothstep(-aa,aa,dist));
  float dotDist=length(p-vec2(param.x*.45,-4.-param.y))-param.z;
  float spark=.42*fade*(1.-smoothstep(-aa,aa,dotDist));
  float alpha=spark+line*(1.-spark);
  vec3 rgb=mix(vec3(252.,164.,64.),vec3(255.,201.,114.),spark/max(.00001,alpha))/255.;
  return sRGBTransferEOTF(vec4(rgb,alpha));
}`;

// Keep curve evaluation out of the fragment program used by the entire
// screen. Only consecutive embers share this program; never reorder decals.
function emberMaterial(empty) {
  const material=new T.MeshBasicMaterial({map:empty,transparent:true,alphaTest:.025,depthWrite:false});
  material.onBeforeCompile=shader=>{
    const vary='flat varying vec4 particle;\n';
    shader.vertexShader=vary+'attribute vec4 atlasRect;\n'+shader.vertexShader.replace(
      '#include <uv_vertex>','#include <uv_vertex>\nparticle=atlasRect;');
    shader.fragmentShader=vary+emberShader+'\n'+shader.fragmentShader.replace(
      '#include <map_fragment>','diffuseColor=ember(vMapUv,particle.xyz,particle.w);');
  };
  return material;
}

function spriteMaterial(empty, lighting, port, sakuraAir, constantColor=false) {
  const material = new T.MeshBasicMaterial({map:empty,transparent:true,alphaTest:.025,
    depthWrite:false,side:T.FrontSide,premultipliedAlpha:true});
  const maps = Array.from({length:SLOTS},()=>({value:empty}));
  material.onBeforeCompile = shader => {
    maps.forEach((map,i)=>{shader.uniforms['spriteMap'+i]=map;});
    shader.uniforms.inkBase=lighting.base;
    shader.uniforms.inkGain=lighting.gain;
    if(port)shader.uniforms.portMistTint=port.mistTint;
    if(sakuraAir)shader.uniforms.sakuraHazeTint=sakuraAir.tint;
    shader.vertexShader =
      'attribute vec4 atlasRect; attribute vec4 spriteUV; attribute vec3 spriteStyle; flat varying vec2 stamp; varying vec3 style;\n'+
      (sakuraAir?'attribute float spriteHaze; varying float haze;\n':'')+
      shader.vertexShader.replace('#include <uv_vertex>',
        '#include <uv_vertex>\nstamp=atlasRect.xy; style=spriteStyle; vMapUv=spriteUV.xy+vMapUv*spriteUV.zw;'+
        (sakuraAir?' haze=spriteHaze;':''));
    const declarations = maps.map((_,i)=>'uniform sampler2D spriteMap'+i+';').join('\n');
    const sample = maps.map((_,i)=>(i?'else ':'')+'if(slot<'+(i+.5)+') diffuseColor*=textureGrad(spriteMap'+i+',vMapUv,dx,dy);').join('\n');
    // ONE, ONE_MINUS_SRC_ALPHA: premultiplied ordinary sprites and additive
    // sprites (RGB already multiplied, output alpha zero) can interleave.
    shader.fragmentShader = 'flat varying vec2 stamp; varying vec3 style; uniform vec3 inkBase; uniform vec3 inkGain;\n'+
      (port?'uniform vec3 portMistTint;\n':'')+
      (sakuraAir?'uniform vec3 sakuraHazeTint; varying float haze;\n':'')+declarations+'\n'+
      shader.fragmentShader.replace('#include <premultiplied_alpha_fragment>',
        '#include <premultiplied_alpha_fragment>\ngl_FragColor.a*=stamp.y;')
      .replace('#include <map_fragment>', constantColor
        // M5-54 E1: constant-color isolation. Sampling/textureGrad removed;
        // alphaTest/transparent/depthWrite/blending flags unchanged, but
        // discard rarely triggers at alpha~1, so gains cannot be attributed
        // to sampling alone (discard/blending behaviour also changes).
        ? 'diffuseColor=vec4(1.,0.,1.,1.); diffuseColor.a*=style.x;'
        : 'vec2 dx=dFdx(vMapUv),dy=dFdy(vMapUv);float slot=stamp.x;\n'+sample+
        '\ndiffuseColor.a*=style.x; '+
        'if(style.z>=0.) diffuseColor.rgb*=inkBase+style.z*inkGain; ' +
        (port?`if(style.z < -1.5) {
          if(style.z > -3.5) diffuseColor.rgb*=style.z < -2.5 ? vec3(.78,.87,.95) : vec3(.86,.93,.99);
          else if(style.z < -4.5) diffuseColor.rgb*=vec3(.62,.72,.84);
          diffuseColor.rgb=mix(diffuseColor.rgb,portMistTint,style.y);
        }else `:'')+
        'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.),style.y);'+
        (sakuraAir?' diffuseColor.rgb=mix(diffuseColor.rgb,sakuraHazeTint,haze);':''));
  };
  material.customProgramCacheKey = () => constantColor?'m554-sprite-constant':sakuraAir?'v08-sakura-sprites-haze':port?'v07-port-sprites-8-mist':'v05c-sprites-8';
  return {material,maps};
}

// B2.5R1 only: shade the original painted pixels, never the separate sign.
function portHouseMaterial(material,port){
  const tone={value:new T.Vector3()},localFade={value:new T.Vector4(0.5,0.5,0.2,0)},localFadeAspect={value:1};
  material.userData.portHouseTone=tone;
  material.userData.localFade=localFade;
  material.userData.localFadeAspect=localFadeAspect;
  material.onBeforeCompile=shader=>{
    shader.uniforms.portHouseTone=tone;
    shader.uniforms.portMistTint=port.mistTint;
    shader.uniforms.localFade=localFade;
    shader.uniforms.localFadeAspect=localFadeAspect;
    shader.fragmentShader='uniform vec3 portHouseTone; uniform vec3 portMistTint; uniform vec4 localFade; uniform float localFadeAspect;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      vec3 ink=diffuseColor.rgb;
      float luma=dot(ink,vec3(.2126,.7152,.0722));
      vec2 texel=1./vec2(textureSize(map,0));
      vec4 adj=texture2D(map,clamp(vMapUv+texel,vec2(0.),vec2(1.)));
      float paper=clamp(luma-dot(adj.rgb,vec3(.2126,.7152,.0722)),-.055,.055)*adj.a;
      // Retain the raster's own grain and ink, without synthetic noise or blur.
      ink+=paper*.20;
      float dark=1.-smoothstep(.025,.30,luma);
      ink*=mix(vec3(.83,.89,1.01),vec3(.94,.97,1.02),1.-dark);
      float baseShade=(1.-smoothstep(.015,.22,vMapUv.y))*.19;
      ink*=1.-baseShade;
      float warm=portHouseTone.x;
      float warmPigment=smoothstep(.015,.19,ink.r-ink.b)*smoothstep(.08,.48,luma);
      ink+=vec3(.115,.063,.018)*warmPigment*(.40+.60*warm);
      ink+=vec3(.055,.031,.010)*warm*smoothstep(.08,.65,luma);
      ink=mix(ink,vec3(.20,.28,.36),portHouseTone.y*.12);
      ink=mix(ink,portMistTint,portHouseTone.z*smoothstep(.30,.75,vMapUv.y)*(1.-warmPigment));
      diffuseColor.rgb=clamp(ink,0.,1.);
      if(localFade.w>0.){
        vec2 lfDelta=vec2(vMapUv.x-localFade.x,(vMapUv.y-localFade.y)*localFadeAspect)/max(0.001,localFade.z);
        float lfMask=smoothstep(1.,0.,dot(lfDelta,lfDelta));
        diffuseColor.a*=1.-localFade.w*lfMask;
      }`);
  };
  material.customProgramCacheKey=()=> 'v07-port-house-mist-c1';
  return material;
}

export function createWorld(canvas,{portReview=false,sakuraReview=false,bambooSharpPlayer=false,gpuOpt=false,playerHalfRes=null,msaa=null,mistMode='texture'}={}) {
  // DEV opt-in only (runtime gpuOpt gate): keep dynamic canvas textures
  // resident while under the existing byte budget instead of evicting them
  // purely for age (>360 frames). Over-budget LRU eviction is unchanged.
  let gpuOptEnabled=gpuOpt===true;
  // M5-64: shared 8-stage HD-2D renderer disables MSAA by default (unified
  // desktop/tablet/mobile). DEV routes may opt in with ?msaa=1 or setMsaa(true).
  const msaaAllowed = typeof window==='undefined' ||
    window.DEV_MODE?.isV06LanExport?.(location)===true ||
    window.DEV_MODE?.isDevMode?.(location)===true ||
    !!window.PORT_PERF;
  const msaaOnRequested = typeof msaa==='boolean' ? msaa
    : (typeof location!=='undefined' && new URLSearchParams(location.search).get('msaa')==='1');
  const msaaOff = !(msaaAllowed && msaaOnRequested);
  const renderer = new T.WebGLRenderer({canvas,alpha:false,antialias:!msaaOff,powerPreference:'high-performance'});
  const gl = renderer.getContext();
  const glContextInfo = (() => {
    try {
      const attrs = gl?.getContextAttributes?.() || {};
      return {...attrs, samples: gl?.getParameter?.(gl.SAMPLES) ?? null,
        sampleBuffers: gl?.getParameter?.(gl.SAMPLE_BUFFERS) ?? null, msaaOff};
    } catch { return {msaaOff}; }
  })();
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const scene = new T.Scene();
  scene.background = new T.Color(0x171d2d);
  scene.fog = new T.Fog(0x717e90,1850,3040);
  const camera = new T.OrthographicCamera(-450,450,300,-300,.1,6000);
  const plane = new T.PlaneGeometry();
  const sky = new T.HemisphereLight(0x9fb3d5,0x7b6c50,1.05);
  const sun = new T.DirectionalLight(0xffe3bc,1.52);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-1050,right:1050,top:1050,bottom:-1050,near:10,far:2000});
  sun.shadow.bias = -.0004;
  sun.shadow.normalBias = 1;
  const lamps = Array.from({length:4},()=>new T.PointLight(0xffa64e,26000,320,2));
  const courier = new T.PointLight(0xffc375,26500,375,2);
  scene.add(sky,sun,sun.target,courier,...lamps);
  let styleId='original',palette=visualProfile(styleId);
  const lighting={base:{value:new T.Vector3(...palette.actorBase)},gain:{value:new T.Vector3(...palette.actorGain)}};
  const terrainRelief={value:0};
  const wet=portReview?{strength:{value:0},bank:{value:new T.Vector3()},lamp:{value:0},water:{value:0},time:{value:0},night:{value:0},
    mist:{value:0},mistTime:{value:0},mistTint:{value:new T.Vector3(.105,.154,.213)}}:null;
  const air={strength:{value:new T.Vector3()},tint:{value:new T.Vector3()},band:{value:new T.Vector2()},camera:{value:new T.Vector4()},player:{value:new T.Vector2()},boss:{value:new T.Vector2()}};
  function setStyle(id) {
    const next=visualStyleId(id);
    if(next===styleId)return;
    styleId=next;palette=visualProfile(next);
    sky.color.setHex(palette.sky);sky.groundColor.setHex(palette.ground);
    sun.color.setHex(palette.sun);courier.color.setHex(palette.courier);
    for(const lamp of lamps)lamp.color.setHex(palette.lamp);
    lighting.base.value.set(...palette.actorBase);lighting.gain.value.set(...palette.actorGain);
    if(mist)for(const layer of mist.mistLayers)layer.material.uniforms.tint.value.setHex(palette.mist);
  }
  const textures = new Map(), replacements = new Map();
  const touchDevice=matchMedia('(any-pointer: coarse)').matches;
  const textureBudget=(touchDevice ? 96 : 160)*MiB;
  // M5-38: touch devices upload player frames at half resolution (the
  // M5-34 candidate proven on iPad: -95% player reupload bytes, visual
  // PASS by the player). Source frames/frames count are unchanged; the
  // GPU texture is downscaled once at creation. Desktop stays full.
  let playerHalfResEnabled = playerHalfRes===null ? touchDevice : playerHalfRes===true;
  const solids = new Map(), portraits = new Map(), batches = [], ordered = [];
  // M5-54 E1: DEV-only constant-color sprite material, created lazily.
  let spriteShaderIso=false, constantMaterial=null, subSeg=null, diagPrev=null, texCacheOff=false;
  const constantSpriteMaterial=()=>constantMaterial??=spriteMaterial(empty,lighting,wet,sakuraReview?air:null,true).material;
  const empty = new T.DataTexture(new Uint8Array([255,255,255,255]),1,1);
  empty.needsUpdate = true;
  const embers=emberMaterial(empty);
  const imageFor = image => {
    if(!(image instanceof HTMLImageElement))return image;
    const match = /\/player-actions\/(idle|run|attack)\.webp(?:[?#]|$)/.exec(image.src || '');
    return match ? replacements.get(match[1]) || image : image;
  };
  let frame = 0, shadowX, shadowZ, shadows = '', width = 0, height = 0;
  // M5-52-R1: cumulative creation counters proving which crop path actually
  // ran, plus the per-frame effective spriteOpt mode reaching the world.
  let spriteCropEligibleCreations = 0, spriteCropExtendedCreations = 0, spriteOptMode = 'optimized';
  // M5-51 buffer isolation: true once the isoCase==='buffer' capture frame
  // has written its instance buffers; later frames reuse them untouched.
  let bufferFrozen = false;
  // M5-52 sampled diagnostics (renderCase/isoCase frames only): full-quad
  // area in screen units per kind plus offscreen/alpha-zero row counts.
  let quadSampling = false, quadByKind = null, quadStats = null;
  let allocatedSlots = 0;
  let uploaded = 0, uploadBytes = 0, bufferBytes = 0, instanceCount = 0, placement={};
  let textureRequests = 0, textureCreations = 0, textureFirstCreations = 0, textureSwitchCreations = 0;
  const switchPending = new Set();
  let textureBytes=0, textureEvictions=0, uploadByKind={};
  const reuploadByKind={};
  const evictionBytesByKind={};
  const textureClassOf=(key,entry)=>{
    if(entry.kind==='player'||(typeof key==='string'&&key.includes('/characters/player/')))return'player';
    if(entry.kind==='boss')return'boss';
    if(entry.dynamic)return'dynamic';
    return'scene';
  };
  let lifetimeUploadBytes=0, totalUploads=0;
  const uploadReasons={};
  const uploadEvents = [];
  let mist, deliveryRingMesh=null;
  let mistTextureBytes=0;
  const deliveryRingCut={value:1}, deliveryRingAspect={value:new T.Vector2(1,1)};
  const evictedImages=new WeakSet(), evictedUrls=new Set();
  let reuploadBytes=0, reuploads=0;
  const evictedKeys=key=>typeof key==="string"?evictedUrls:evictedImages;
  const textureKey = image => image instanceof HTMLImageElement ? image.currentSrc || image.src || image : image;
  // M5-52: stable string ids for canvas sources so subrect (cell) entries
  // can be keyed per rect without disturbing object-keyed full entries.
  const canvasIds = new WeakMap();
  let canvasIdSeq = 0;
  const canvasKeyFor = image => {
    let id = canvasIds.get(image);
    if (!id) { id = ++canvasIdSeq; canvasIds.set(image, id); }
    return 'canvas:' + id;
  };
  function discardTexture(key,entry) {
    entry.map.dispose();
    textureBytes-=entry.bytes;
    textures.delete(key);
  }
  let traffic=null;
  let trafficStart=0,peakTextureBytes=0;
  const startup={};
  function transfer(kind) {return traffic[kind] ||= [0,0,0,0,0,0,0];}
  const profileKind=(kind,phase)=>phase && (kind==='skill-art' || kind==='spider_silk')?kind+'/'+phase:kind;
  let signSampler=null;
  // A large motion sheet need not be resident just to show a single pose.
  // Crop on CPU only on a cache miss, never read pixels from the WebGL canvas.
  const scratch=document.createElement('canvas');
  const raster=scratch.getContext('2d',{willReadFrequently:true});
  function compactFrame(image,w,h,cell,pack) {
    const x=cell?Math.round(cell.u*w):0, y=cell?Math.round(cell.v*h):0;
    const cw=cell?Math.round(cell.uw*w):w,ch=cell?Math.round(cell.vh*h):h;
    if(scratch.width!==cw)scratch.width=cw;
    if(scratch.height!==ch)scratch.height=ch;
    raster.clearRect(0,0,cw,ch);
    raster.imageSmoothingQuality='high';
    raster.drawImage(image,-x,-y,w,h);
    const pixels=raster.getImageData(0,0,cw,ch);
    const crop=alphaWindow(pixels.data,cw,ch) || {x:0,y:0,w:cw,h:ch};
    if(pack && crop.w*crop.h>=65536){
      const atlas=stripAtlas(pixels.data,cw,ch,crop);
      if(atlas)return {data:new ImageData(atlas.data,atlas.width,atlas.height),strips:atlas.strips};
    }
    let data=pixels;
    if(crop.w!==cw || crop.h!==ch){
      data=new ImageData(crop.w,crop.h);
      for(let i=0;i<crop.h;i++){
        const at=((i+crop.y)*cw+crop.x)*4;
        data.data.set(pixels.data.subarray(at,at+crop.w*4),i*crop.w*4);
      }
    }
    return {data,uv:{u:(x+crop.x)/w,v:1-(y+crop.y+crop.h)/h,uw:crop.w/w,vh:crop.h/h}};
  }
  // M5-59 single-frame texture lookup cache: same (image,revision,kind,
  // phase,box) within one frame returns the same map. Verified against the
  // live textures registry so evicted/disposed entries are never reused.
  let texFrame=-1; const texCache=new WeakMap();
  function texture(source, revision = 0, kind = 'preload',phase,box) {
    if(!texCacheOff && source && typeof source==='object'){
      if(texFrame!==frame){texFrame=frame;}
      let bySig=texCache.get(source);
      const sig=revision+'|'+kind+'|'+phase+'|'+(box?box.u+','+box.v+','+box.uw+','+box.vh:'');
      const hit=bySig?.get(sig);
      if(hit && hit.frame===frame && textures.get(hit.key)?.map===hit.map) return hit.map;
      const map=textureInner(source,revision,kind,phase,box);
      if(!bySig){bySig=new Map();texCache.set(source,bySig);}
      bySig.set(sig,{frame,map,key:map.userData._texKey});
      return map;
    }
    return textureInner(source,revision,kind,phase,box);
  }
  function textureInner(source, revision = 0, kind = 'preload',phase,box) {
    textureRequests++;
    const image = imageFor(source);
    let key = textureKey(image);
    const w = image.naturalWidth || image.width, h = image.naturalHeight || image.height;
    // M5-52 A/B switch (perf panel; optimized is the formal default).
    const spriteOpt = typeof window === 'undefined' || window.PORT_PERF?.config?.spriteOpt !== 'original';
    const bossCell = kind==='boss' && typeof key==='string' && w*h>=1024*1024 &&
      box?.uw>0 && box.vh>0 && box.uw*box.vh<=.25;
    const cell = bossCell || (spriteOpt && subrectCropEligible(kind,box,w*h,revision)) ? box : null;
    let entryDynamic = typeof key!=='string';
    if(cell) {
      const baseKey = typeof key==='string' ? key : canvasKeyFor(image);
      key = `${baseKey}|${cell.u},${cell.v},${cell.uw},${cell.vh}`;
    }
    const half = playerHalfResEnabled && kind==='player' && image instanceof HTMLImageElement && w>=832 && h>=832;
    const uw = half ? Math.floor(w/2) : w, uh = half ? Math.floor(h/2) : h;
    let entry = textures.get(key);
    const full=!box?.u && !box?.v && (box?.uw??1)===1 && (box?.vh??1)===1;
    // A full-frame strip layout is not a valid sampler for a source subrect.
    if(!full && entry?.map.userData.strips){
      key+='|subrect';
      entry=textures.get(key);
    }
    let reason='update';
    // WebGL2 storage is immutable. A resized Canvas needs a new allocation,
    // otherwise a subimage upload can leave the previous tile's texels behind.
    if (entry && (entry.sourceW!==uw || entry.sourceH!==uh)) {
      reason='resize';
      if (kind==='player') switchPending.add(key);
      discardTexture(key,entry);
      entry=null;
    }
    if (!entry) {
      textureCreations++;
      if (switchPending.delete(key)) {textureSwitchCreations++;reason='switch';}
      else if (evictedKeys(key).delete(key)) reason='reupload';
      else if(reason!=='resize'){textureFirstCreations++;reason='cold';}
      let uploadSource = image;
      let uv,strips;
      const compactArt=typeof key==='string' && (kind==='player' && key.includes('/characters/player/') ||
        kind==='boss' && full && box?.u===0 && box.v===0 ||
        w*h>=512*512 && /^(katana-ward|katana-wind|charge-light|slam-floor|ofuda|ofuda-impact|thunder|warm\/katana|warm\/thunder\/.+|port-fixture-barrier)$/.test(kind));
      // M5-52 extended crop: immutable full-frame sprite sources only.
      // Repainted sheets (revision >= 1 canvases) and solid/portrait/warm
      // kinds are excluded by spriteCropEligible; the crop itself only
      // removes alpha-0 texels (see alphaWindow) and write() clips the
      // plane to the same window, so output pixels are unchanged.
      const staticSource = image instanceof HTMLImageElement ||
        (revision===0 && (image instanceof HTMLCanvasElement ||
          (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap)));
      const cropEligibleNow = spriteCropEligible(kind,full,staticSource,w*h);
      const extendedCrop = spriteOpt && cropEligibleNow;
      // R1 proof counters: eligible creations under the mode actually in
      // effect when this entry was created (boss/player pre-existing
      // clauses are not counted as extended; gem cells count via cell).
      if (cropEligibleNow || subrectCropEligible(kind,box,w*h,revision)) {
        spriteCropEligibleCreations++;
        if (extendedCrop || cell) spriteCropExtendedCreations++;
      }
      if (half || cell || compactArt || extendedCrop) {
        const cut=compactFrame(image,uw,uh,cell,touchDevice && full && (compactArt || extendedCrop));
        uploadSource=cut.data;uv=cut.uv;strips=cut.strips;
      }
      const tw=uploadSource.naturalWidth||uploadSource.width, th=uploadSource.naturalHeight||uploadSource.height, bytes=tw*th*4;
      // Reserve for the actual incoming map *before* allocating storage.
      // Speculative warmup still leaves the full 10 MiB margin.
      if(textureBytes+bytes>textureBudget)trimToReserve(bytes);
      if(reason==='reupload'){
        reuploads++;reuploadBytes+=bytes;
        reuploadByKind[kind]=(reuploadByKind[kind]||0)+bytes;
        if(traffic){const t=transfer(profileKind(kind,phase));t[2]++;t[3]+=bytes;}
      }
      const map = new T.Texture(uploadSource);
      if(uv)map.userData.window=uv;
      if(strips)map.userData.strips=strips;
      map.colorSpace = T.SRGBColorSpace;
      map.generateMipmaps = false;
      map.minFilter = T.LinearFilter;
      entry = {map,w:tw,h:th,sourceW:uw,sourceH:uh,bytes,revision:-1,seen:frame,dynamic:entryDynamic,kind:profileKind(kind,phase)};
      textures.set(key, entry);
      textureBytes+=entry.bytes;
      if(traffic)peakTextureBytes=Math.max(peakTextureBytes,textureBytes);
    }
    entry.seen = frame;
    if(entry.kind.startsWith('warm/') && !kind.startsWith('warm/'))entry.kind=profileKind(kind,phase);
    if(kind==='sakura-sign'||kind==='bamboo-sign') signSampler={w:entry.w,h:entry.h,minFilter:entry.map.minFilter,magFilter:entry.map.magFilter,generateMipmaps:entry.map.generateMipmaps===true,linear:entry.map.minFilter===T.LinearFilter&&entry.map.magFilter===T.LinearFilter};
    if (entry.revision !== revision) {
      entry.revision = revision;
      entry.map.needsUpdate = true;
      const start = performance.now();
      renderer.initTexture(entry.map);
      const ms = performance.now()-start;
      uploaded++;
      totalUploads++;
      const ledger=uploadReasons[profileKind(kind,phase)] ||= {};
      ledger[reason]=(ledger[reason]||0)+entry.bytes;
      uploadBytes += entry.bytes;
      lifetimeUploadBytes += entry.bytes;
      if(traffic){
        const t=transfer(profileKind(kind,phase));t[0]+=entry.bytes;t[5]+=Math.round(ms*1000);t[6]++;
      }
      uploadByKind[kind]=(uploadByKind[kind]||0)+entry.bytes;
      if ((revision === 0 || ms > 8) && uploadEvents.length < 512)
        uploadEvents.push({frame,at:start,kind,source:image.src || 'raster',bytes:entry.bytes,ms});
    }
    entry.map.userData._texKey=key;
    return entry.map;
  }

  const warmMeshes=[];
  async function preload() {
    // Limit upload work in each menu frame. The source pose and normalized crops are shared.
    // Compile the same material variants while loading. Retain the linked programs
    // until the first world render acquires them, including on a restored context.
    mist=environment(scene,{},null);mist.makeMist();
    const batch=nextBatch(0);
    batch.mesh.visible=true;
    for(const [alphaTest,transparent] of [[0,false],[.12,true]]) {
      const material=new T.MeshLambertMaterial({map:empty,alphaTest,transparent,side:T.DoubleSide});
      if(!transparent)terrainMaterial(material,terrainRelief,air,wet);else sceneryMaterial(material,air);
      material.forceSinglePass=true;
      const mesh=new T.Mesh(plane,material);
      mesh.castShadow=transparent;mesh.receiveShadow=true;scene.add(mesh);warmMeshes.push(mesh);
    }
    const portraitsMaterial=new T.MeshBasicMaterial({map:empty,transparent:true,depthWrite:false,alphaTest:.025});
    const portrait=new T.Mesh(plane,portraitsMaterial);
    scene.add(portrait);warmMeshes.push(portrait);
    const preloadAt=performance.now();
    const compile=renderer.compileAsync(scene,camera).then(()=>{startup.compileAsyncMs=performance.now()-preloadAt;});
    try {
      const images = Promise.all(['idle','run','attack','ground'].map(async name=>{
        const image = new Image();
        const original = name==='ground'?'../../assets/img/stages/night-town/scenery/terrain/night-town__ground-dirt.webp':
          '../../assets/img/player/player__hd2d-'+name+'.webp';
        const candidate = bambooSharpPlayer && name!=='ground'
          ? '../../art/dev-runtime/img/stages/bamboo-maze/scene-br/bamboo-maze__player-hd2d-'+name+'.webp' : original;
        image.src = new URL(candidate,import.meta.url).href;
        const decodeAt=performance.now();
        try { await image.decode(); }
        catch(error) {
          if(candidate===original) throw error;
          image.src=new URL(original,import.meta.url).href;
          await image.decode();
        }
        (startup.decodeMs ||= {})[name]=performance.now()-decodeAt;
        return [name,image];
      }));
      const [,assets]=await Promise.all([compile,images]);
      for (const [name,image] of assets) {
        await new Promise(requestAnimationFrame);
        if (disposed || gl.isContextLost()) return;
        replacements.set(name,image);
        // The legacy player atlases remain decoded for fallback. Do not pin
        // three unused GPU copies while the canonical animation is active.
        if(name==='ground')texture(image,0,'preload');
      }
    } finally {
      for(const mesh of warmMeshes)mesh.visible=false;
      batch.mesh.visible=false;
    }
    startup.preloadMs=performance.now()-preloadAt;
    return replacements.get('ground');
  }

  function putSolid(row,candidate,meta) {
    const cam=meta.camera;
    let entry = solids.get(row.key);
    if (!entry || entry.image !== row.image) {
      if (entry) remove(entry.mesh);
      const map = texture(row.image,row.revision,row.kind,row.phase);
      let mesh;
      if (row.kind === 'shop' || row.kind === 'shrine') {
        const shape = environment(scene,{[row.kind]:row.image},()=>map);
        mesh = shape.makeRelief({key:row.kind,x:row.x,z:row.z,h:row.box.dh});
        const paintedWidth = row.box.dh*row.image.naturalWidth/row.image.naturalHeight;
        mesh.scale.x = row.box.dw/paintedWidth;
      } else {
        mesh = new T.Mesh(plane,new T.MeshLambertMaterial({map,alphaTest:row.kind==='terrain'?0:.12,side:T.DoubleSide}));
        mesh.receiveShadow = true;
        mesh.castShadow = row.kind !== 'terrain';
        scene.add(mesh);
        if (row.kind === 'terrain') {
          // Crop the real neighboring texels in the gutter, not the geometry.
          // Linear filtering now samples across the shared world edge.
          if(row.box.u!=null){map.offset.set(row.box.u,1-row.box.v-row.box.vh);map.repeat.set(row.box.uw,row.box.vh);}
          terrainMaterial(mesh.material,terrainRelief,air,wet);
          mesh.rotation.x = -Math.PI/2;
          mesh.position.set(row.x,0,row.z);
        } else {
          mesh.rotation.x = -Math.asin(K);
          mesh.position.set(row.x,row.box.dh*C/2,row.z-row.box.dh*K/2);
        }
        mesh.scale.set(row.box.dw,row.box.dh,1);
      }
      if (row.kind!=='terrain') {
        sceneryMaterial(mesh.material,air);
        mesh.position.y+=FLOOR_CLEARANCE;
        mesh.position.z+=FLOOR_CLEARANCE*C/K;
      }
      entry = {mesh,image:row.image,seen:frame,baseGeometry:mesh.geometry,baseMaterial:mesh.material};
      mesh.userData.solidEntry=entry;
      solids.set(row.key,entry);
    } else meshTexture(entry,row);
    entry.seen = frame;
    const mesh = entry.mesh;
    mesh.visible = true;
    const base=entry.baseMaterial;
    mesh.geometry=entry.baseGeometry;mesh.material=base;
    base.opacity=row.alpha;
    if(row.kind!=='terrain'){
      base.userData.drAnchor.value.set(row.x,row.z,1);
      const lf=row.localFade;
      if(lf&&lf.strength>0){
        base.userData.localFade.value.set(lf.u,lf.v,lf.ru,lf.strength);
        base.userData.localFadeAspect.value=lf.aspect||1;
      }else base.userData.localFade.value.set(0.5,0.5,0.2,0);
      if(candidate&Candidate.layers){
        const cue=sceneDepthCue(row.z,cam.z,cam.height);
        base.color.setRGB(...cue.tint);base.userData.depthHaze.value=cue.haze;
      }else{base.color.setRGB(1,1,1);base.userData.depthHaze.value=0;}
      if(meta.depthProfile!=='off'){
        const guard=depthProtection(row.x,row.z,meta.playerX,meta.playerZ,meta.bossX??meta.playerX,meta.bossZ??meta.playerZ);
        meta.spaceStats.protected+=+(guard===0);meta.spaceStats.atmospheric+=+(guard>0);
      }
    }
    base.transparent=row.kind!=='terrain';base.depthWrite=row.kind==='terrain';base.forceSinglePass=true;
    return mesh;
  }
  function meshTexture(entry,row) {
    const map=texture(row.image,row.revision,row.kind,row.phase);
    if(entry.baseMaterial.map!==map)entry.baseMaterial.map=map;
  }

  const bx = new T.Vector3(), by = new T.Vector3(), normal = new T.Vector3(), center = new T.Vector3();
  const matrix = new T.Matrix4(), built={};
  function placementFor(row) { const _t=subSeg?performance.now():0; const _r=placementForInner(row); if(subSeg)subSeg.placementMs+=performance.now()-_t; return _r; }
  function placementForInner(row) {
    placeSprite(row,built);
    const p=built;
    if(traffic && (row.kind==='spider_silk'||row.kind==='ink_trail'||row.kind==='violet-impact'||
        row.kind==='skill-art'||row.kind==='sanctuary'||row.kind==='sanctuary-canopy'))
      transfer(profileKind(row.kind,row.phase))[4]++;
    bx.set(p.bxX,p.bxY,p.bxZ);
    by.set(p.byX,p.byY,p.byZ);
    center.set(p.x,p.y,p.z);
    normal.crossVectors(bx,by).normalize();
    matrix.makeBasis(bx,by,normal).setPosition(center);
    const entry=placement[row.kind] ||= {count:0,minY:Infinity,maxCorrection:0,mirrored:0};
    entry.count++;entry.minY=Math.min(entry.minY,p.minY);entry.maxCorrection=Math.max(entry.maxCorrection,p.correction);
    entry.mirrored+=+(p.uw<0);
    return p;
  }
  function lightAt(row,meta) { const _t=subSeg?performance.now():0; const _r=lightAtInner(row,meta); if(subSeg)subSeg.lightMs+=performance.now()-_t; return _r; }
  function lightAtInner(row,meta) {
    let warmth=0;
    for (const lamp of meta.lamps)
      warmth+=Math.max(0,1-Math.hypot(row.x-lamp.x,row.z-lamp.z)/320);
    return Math.min(1,warmth+.25*meta.oil*Math.max(0,1-Math.hypot(row.x-meta.playerX,row.z-meta.playerZ)/285));
  }
  function write(batch, row, i, slot, meta, lit) {
    const p=placementFor(row);
    if (quadSampling) {
      const cam=meta.camera;
      const area=Math.abs(p.bxX*(C*p.byY-K*p.byZ)-p.byX*(C*p.bxY-K*p.bxZ))/(cam.width*cam.height);
      quadByKind[row.kind]=(quadByKind[row.kind]||0)+area;
      quadStats.instances++;
      if (row.alpha<=0) quadStats.alphaZero++;
      if (spriteOutsideView(p.x,p.y,p.z,p.bxX,p.bxY,p.bxZ,p.byX,p.byY,p.byZ,cam)) quadStats.outside++;
    }
    const {window,strips}=batch.sources[slot].userData;
    const stamps=batch.mesh.geometry.attributes.atlasRect;
    // M5-55: direct TypedArray writes (identical values to setMatrixAt/
    // setXYZW/setXYZ/setXY, without per-instance method-call overhead).
    const matArr=batch.mesh.instanceMatrix.array, uvArr=batch.uv.array,
      styleArr=batch.style.array, stampArr=stamps.array,
      hazeArr=batch.haze?.array;
    const putMatrix=(idx)=>{const m=matrix.elements,o=idx*16;
      for(let k=0;k<16;k++)matArr[o+k]=m[k];};
    if(strips){
      const warmth=lit?lightAt(row,meta):-1;
      const flipX=Math.sign(p.uw),flipY=Math.sign(p.vh);
      const m=matrix.elements;
      for(const s of strips){
        const dx=s.cx*flipX,dy=s.cy*flipY;
        m[0]=p.bxX*s.sx;m[1]=p.bxY*s.sx;m[2]=p.bxZ*s.sx;
        m[4]=p.byX*s.sy;m[5]=p.byY*s.sy;m[6]=p.byZ*s.sy;
        m[12]=p.x+p.bxX*dx+p.byX*dy;
        m[13]=p.y+p.bxY*dx+p.byY*dy;
        m[14]=p.z+p.bxZ*dx+p.byZ*dy;
        putMatrix(i);
        uvArr.set([s.u+(flipX<0?s.uw:0),s.v+(flipY<0?s.vh:0),s.uw*flipX,s.vh*flipY],i*4);
        styleArr.set([row.alpha,row.white||0,warmth],i*3);
        if(hazeArr)hazeArr[i]=0;
        stampArr[i*4]=slot;stampArr[i*4+1]=row.blend==='lighter'?0:1;i++;
      }
      return;
    }
    if(window){
      windowUV(p,window);
      // Clip the projected plane as well as the upload. Move its centre
      // along the original rotated axes, including negative atlas spans.
      const w=1/Math.abs(p.uw),h=1/Math.abs(p.vh);
      if(w<=1 && h<=1){
        center.addScaledVector(bx,(.5-p.u)/p.uw-.5).addScaledVector(by,(.5-p.v)/p.vh-.5);
        matrix.makeBasis(bx.multiplyScalar(w),by.multiplyScalar(h),normal).setPosition(center);
        p.u=p.uw<0?1:0;p.v=p.vh<0?1:0;
        p.uw=Math.sign(p.uw);p.vh=Math.sign(p.vh);
      }
    }
    putMatrix(i);
    if(batch.ember){
      stampArr.set([row.box.sway,row.box.rise,row.box.radius,row.alpha],i*4);
      return;
    }
    uvArr.set([p.u,p.v,p.uw,p.vh],i*4);
    const reef=wet&&row.kind==='port-coast-rock';
    const reefMist=reef&&wet.mist.value?rainPortReefMist(row.x,row.z,meta.portBank,
      meta.playerX,meta.playerZ,meta.bossX??meta.playerX,meta.bossZ??meta.playerZ):0;
    const warmth=reef?(wet.night.value?(row.portHighReef?-3:-2):-4):(row.kind==='port-shore-splash'&&row.mutedSplash?-5:(lit?lightAt(row,meta):-1));
    const alpha=row.kind==='lantern-glow'&&(meta.candidateMask&Candidate.motion)?row.alpha*lanternPulse(meta.ambientTime,row.x,row.z):row.alpha;
    styleArr.set([alpha,reef?reefMist:row.white||0,warmth],i*3);
    if(batch.haze) {
      let haze=0;
      if(air.strength.value.x>0 && sakuraSceneryKinds.has(row.kind)){
        // Match the terrain shader at the sprite's contact point. The same
        // transmittance applies to the canopy and trunk of this painted plane.
        const cam=meta.camera;
        const depth=(cam.z-row.z)*K/Math.max(1,cam.height);
        const {x:start,y:end}=air.band.value;
        const t=Math.max(0,Math.min(1,(depth-start)/(end-start)));
        const guard=depthProtection(row.x,row.z,meta.playerX,meta.playerZ,meta.bossX??meta.playerX,meta.bossZ??meta.playerZ);
        haze=air.strength.value.x*t*t*(3-2*t)*guard;
        meta.spaceStats.protected+=+(guard===0);
        meta.spaceStats.atmospheric+=+(guard>0);
      }
      hazeArr[i]=haze;
    }
    stampArr[i*4]=slot;stampArr[i*4+1]=row.blend==='lighter'?0:1;
  }
  function putPortrait(row,meta,sequence) {
    const key=row.kind+':'+row.id;
    let entry=portraits.get(key);
    if(!entry) {
      const material=new T.MeshBasicMaterial({map:empty,transparent:true,depthWrite:false,alphaTest:.025});
      if(wet&&row.kind==='port-house-art')portHouseMaterial(material,wet);
      const mesh=new T.Mesh(plane,material);
      mesh.matrixAutoUpdate=false;
      scene.add(mesh);
      entry={mesh,seen:frame};portraits.set(key,entry);
    }
    const mesh=entry.mesh;
    entry.seen=frame;
    placementFor(row);
    mesh.matrix.copy(matrix);
    mesh.matrixWorldNeedsUpdate=true;
    mesh.material.map=texture(row.image,row.revision,row.kind,row.phase);
    mesh.material.opacity=row.alpha;
    const w=lightAt(row,meta);
    if(characterKinds.has(row.kind))mesh.material.color.setRGB(palette.actorBase[0]+palette.actorGain[0]*w,palette.actorBase[1]+palette.actorGain[1]*w,palette.actorBase[2]+palette.actorGain[2]*w);
    const houseTone=mesh.material.userData.portHouseTone;
    if(houseTone){
      const warm=Math.min(1,w*(1-meta.lampOut)*2.2);
      const far=Math.max(0,Math.min(1,(meta.camera.z-row.z-110)/380));
      const guard=depthProtection(row.x,row.z,meta.playerX,meta.playerZ,meta.bossX??meta.playerX,meta.bossZ??meta.playerZ);
      houseTone.value.set(warm,far*guard,wet.mist.value*far*guard*.16);
      const lf=row.localFade;
      if(lf&&lf.strength>0){
        mesh.material.userData.localFade.value.set(lf.u,lf.v,lf.ru,lf.strength);
        mesh.material.userData.localFadeAspect.value=lf.aspect||1;
      }else mesh.material.userData.localFade.value.set(0.5,0.5,0.2,0);
    }
    mesh.renderOrder=sequence;
    mesh.visible=true;
  }
  function nextBatch(index, needed = 32, ember=false) {
    let batch = batches[index];
    if (!batch || needed > batch.capacity) {
      const capacity = Math.min(CAPACITY, 2 ** Math.ceil(Math.log2(Math.max(32, needed))));
      const {material,maps} = batch || spriteMaterial(empty,lighting,wet,sakuraReview?air:null);
      if (batch) {
        batch.mesh.removeFromParent();
        batch.mesh.geometry.dispose();
        batch.mesh.dispose();
      }
      const mesh = makeBatch(scene,plane,material,capacity,true);
      allocatedSlots += capacity;
      const uv = new T.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage);
      const style = new T.InstancedBufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage);
      const haze = sakuraReview ? new T.InstancedBufferAttribute(new Float32Array(capacity),1).setUsage(T.DynamicDrawUsage) : null;
      mesh.geometry.setAttribute('spriteUV',uv);
      mesh.geometry.setAttribute('spriteStyle',style);
      if(haze)mesh.geometry.setAttribute('spriteHaze',haze);
      batch = {mesh,material,uv,style,haze,maps,capacity,sources:[],count:0};
      batches[index] = batch;
    }
    batch.count = 0;
    batch.ember=ember;
    batch.mesh.material=ember?embers:(spriteShaderIso?constantSpriteMaterial():batch.material);
    batch.sources.length = 0;
    batch.mesh.renderOrder = SPRITE_PASS+index*2;
    return batch;
  }
  function flush(batch, frozen=false) { const _t=subSeg?performance.now():0; const _r=flushInner(batch,frozen); if(subSeg)subSeg.flushMs+=performance.now()-_t; return _r; }
  function flushInner(batch, frozen=false) {
    if (!batch) return;
    // M5-51 frozen frame: counts/instance totals still track this frame's
    // traversal, but no buffer staging or needsUpdate upload is staged.
    if (frozen) {
      batch.mesh.count = batch.count;
      batch.mesh.visible = batch.count > 0;
      instanceCount += batch.count;
      return;
    }
    bufferBytes += flushBatch(batch.mesh,batch.count);
    instanceCount += batch.count;
    if(batch.ember)return;
    for (let i=0;i<SLOTS;i++) batch.maps[i].value=batch.sources[i] || empty;
    for (const attr of batch.haze?[batch.uv,batch.style,batch.haze]:[batch.uv,batch.style]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0,batch.count*attr.itemSize);
      attr.needsUpdate = true;
    }
    bufferBytes += batch.count*(batch.haze?32:28);
  }
  function removeBatch(batch) {
    batch.mesh.material=batch.material;
    remove(batch.mesh);
  }
  function remove(mesh) {
    mesh.removeFromParent();
    const solid=mesh.userData.solidEntry;
    if(solid){
      if(solid.baseGeometry&&solid.baseGeometry!==plane)solid.baseGeometry.dispose();
      solid.baseMaterial.dispose();
    }else{
      if(mesh.geometry!==plane)mesh.geometry.dispose();
      mesh.material.dispose();
    }
    mesh.dispose?.();
  }

  function putDeliveryRing(row, sequence) {
    if (!deliveryRingMesh) {
      const material = new T.MeshBasicMaterial({map:empty,transparent:true,depthWrite:false,alphaTest:.025,side:T.DoubleSide});
      material.onBeforeCompile = shader => {
        shader.uniforms.deliveryCut = deliveryRingCut;
        shader.uniforms.deliveryAspect = deliveryRingAspect;
        shader.fragmentShader = 'uniform float deliveryCut;\nuniform vec2 deliveryAspect;\n'+shader.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
           if(deliveryCut<0.999){
             vec2 p=vec2(vMapUv.x-0.5,(1.0-vMapUv.y)-0.5)*deliveryAspect;
             float ang=atan(p.y,p.x);
             float start=-1.57079633+6.28318531*(1.0-deliveryCut);
             if(ang<start) ang+=6.28318531;
             if(ang>=start+6.28318531) ang-=6.28318531;
             float feather=0.012;
             float end=start+6.28318531*deliveryCut;
             diffuseColor.a*=smoothstep(start-feather,start+feather,ang)*(1.0-smoothstep(end-feather,end+feather,ang));
           }`);
      };
      material.customProgramCacheKey = () => 'delivery-ring-cut-v1';
      deliveryRingMesh = new T.Mesh(plane, material);
      deliveryRingMesh.matrixAutoUpdate = false;
      deliveryRingMesh.frustumCulled = false;
      scene.add(deliveryRingMesh);
    }
    placementFor(row);
    deliveryRingMesh.matrix.copy(matrix);
    deliveryRingMesh.matrixWorldNeedsUpdate = true;
    const map = texture(row.image, row.revision, 'delivery-ring', null);
    if (deliveryRingMesh.material.map !== map) deliveryRingMesh.material.map = map;
    const cut = Number(row.phase);
    deliveryRingCut.value = Number.isFinite(cut) ? cut : 1;
    deliveryRingAspect.value.set((row.box?.dw || 490) / 245, (row.box?.dh || 550) / (165 / K));
    deliveryRingMesh.renderOrder = sequence;
    deliveryRingMesh.visible = true;
  }
  const extension = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  let gpuQuery, disjoint = 0, disposed = false;
  const gpu = [];
  // F: only the opaque floor receives the smaller lighting pass. All other
  // geometry stays above it, in the original foreground order and depth buffer.
  let floorTarget=null, floorBytes=0;
  function setFloorTarget(enabled) {
    const w=Math.round(width*.75), h=Math.round(height*.75);
    if(floorTarget && (!enabled || floorTarget.width!==w || floorTarget.height!==h)){
      floorTarget.dispose();floorTarget=null;
      textureBytes-=floorBytes;floorBytes=0;
      for(const light of [sky,sun,courier,...lamps])light.layers.disable(1);
      sun.shadow.camera.layers.disable(1);
    }
    if(!enabled || floorTarget)return;
    const bytes=w*h*4;
    trimToReserve(bytes);
    if(textureBytes+bytes>textureBudget)return;
    floorTarget=new T.WebGLRenderTarget(w,h,{depthBuffer:false,colorSpace:T.SRGBColorSpace});
    floorBytes=bytes;textureBytes+=bytes;
    if(traffic)peakTextureBytes=Math.max(peakTextureBytes,textureBytes);
    for(const light of [sky,sun,courier,...lamps])light.layers.enable(1);
    // Three otherwise filters shadow casters by the floor-only camera mask.
    sun.shadow.camera.layers.enable(1);
  }
  // Projected quad area, not a GPU fragment counter. Sample after alpha
  // cropping / strip packing; offscreen portions and transparent texels remain.
  function spriteCoverage(index,cam) {
    let area=0;
    for(let i=0;i<index;i++){
      const mesh=batches[i].mesh, m=mesh.instanceMatrix.array;
      for(let j=0;j<mesh.count*16;j+=16)
        area+=Math.abs(m[j]*(C*m[j+5]-K*m[j+6])-m[j+4]*(C*m[j+1]-K*m[j+2]));
    }
    return area/(cam.width*cam.height);
  }
  function render(view, physicalWidth, physicalHeight, renderCase=null, isoCase=null) {
    if (gl.isContextLost()) throw new Error('WebGL context lost');
    frame++;
    allocatedSlots = uploaded = uploadBytes = bufferBytes = instanceCount = 0;placement={};uploadByKind={};
    spriteOptMode = typeof window === 'undefined' || window.PORT_PERF?.config?.spriteOpt !== 'original'
      ? 'optimized' : 'original';
    // M5-51 logic-only control (perf panel only): the presentation is empty
    // and no GL draw happens; counters stay zero so the run proves itself.
    if (isoCase==='logic') return {prepareMs:0,submitMs:0,calls:0,triangles:0,batches:0,instances:0,
      bufferBytes:0,allocatedSlots:0,uploaded:0,uploadBytes:0,uploadByKind:{},totalUploads,uploadReasons,
      textureFirstCreations,textureSwitchCreations,textureCreations,textureRequests,spriteCropEligibleCreations,spriteCropExtendedCreations,textureCount:textures.size,
      textureBytes,textureBudget,textureEvictions,reuploads,reuploadBytes,gpuOpt:gpuOptEnabled,reuploadByKind,evictionBytesByKind,
      renderCase,isoCase,logicOnly:true,spriteOpt:spriteOptMode,
      mistLayers:0,shadowRefresh:false,shadowWouldRefresh:false,
      spriteCoverage:0,spritesDrawn:false,sortSkipped:false,bufferFrozen:false,floorTarget:null,floorBytes:0,floorCalls:0,
      solids:solids.size,shadowMap:!!sun.shadow.map,placement:{},visualStyle:styleId,visualMask:0,candidateMask:0,spaceMask:0,depthProfile:'off'};
    const start = performance.now(), meta = view.meta, cam = meta.camera;
    quadSampling = !!(renderCase || isoCase) && frame % 30 === 0;
    spriteShaderIso = isoCase==='shader';
    texCacheOff = isoCase==='texcache-off' || isoCase==='texcache-off-final';
    // M5-54 E5: prepare segment timing, sampled 1/10 frames in DEV cases
    // only (extra now() calls on sampled frames; formal path untouched).
    const segSample = !!(renderCase || isoCase) && frame % 10 === 0;
    subSeg = segSample ? {placementMs:0,lightMs:0,textureMs:0,writeMs:0,flushMs:0,staticInstances:0,dynamicInstances:0,diag:{idCovered:0,idMissing:0,indexStable:0,indexMoved:0,textureCalls:0,textureUnique:0,_keys:new Set(),_cur:new Map()}} : null;
    let segT = segSample ? performance.now() : 0, segSort=0, segHint=0, segTraversal=0;
    quadByKind = quadSampling ? {} : null;
    quadStats = quadSampling ? {instances:0,outside:0,alphaZero:0} : null;
    const mask=visualMask(meta.visualMask),candidate=candidateMask(meta.candidateMask);
    const sakuraStage=meta.stage==='sakura-pass'&&sakuraReview===true;
    const sakura=sakuraStage?meta.sakura:null;
    const sakuraMist=sakura?.mist===true;
    meta.spaceStats={atmospheric:0,protected:0};
    meta.candidateMask=candidate;meta.ambientTime=performance.now()/1000;
    terrainRelief.value=candidate&Candidate.terrain?1:0;
    if(wet){
      const bank=meta.portBank;
      wet.strength.value=meta.stage==='rain-port'&&bank&&meta.portWet===true?1:0;
      if(bank)wet.bank.value.set(bank.minY,bank.maxY,bank.maxY-Math.min(220,Math.max(120,Math.round((bank.maxY-bank.minY)*.30))));
      wet.lamp.value=Math.max(0,Math.min(1,meta.oil))*(1-meta.lampOut);
      wet.water.value=meta.stage==='rain-port'&&bank&&meta.portWater===true?1:0;
      wet.night.value=meta.stage==='rain-port'&&bank&&meta.portNight===true?1:0;
      wet.time.value=meta.portSeaTime??meta.time??0;
      wet.mist.value=meta.stage==='rain-port'&&bank&&meta.portMist===true?1:0;
      wet.mistTime.value=meta.portMistMotion===false?0:wet.time.value;
    }
    const profile=depthProfile(meta.depthProfile);meta.depthProfile=profile.id;
    air.strength.value.set(profile.far,profile.near,profile.edge);air.tint.value.set(...profile.tint);air.band.value.set(profile.start,profile.end);
    let sakuraVeil=null;
    if(sakuraStage && sakura?.dof===true){
      sakuraVeil=sakuraDepthBreath(meta.time);
      air.strength.value.x=profile.far*sakuraVeil;
    }
    air.camera.value.set(cam.x,cam.z,cam.width,cam.height);air.player.value.set(meta.playerX,meta.playerZ);air.boss.value.set(meta.bossX??meta.playerX,meta.bossZ??meta.playerZ);
    setStyle(meta.visualStyle);
    if (physicalWidth!==width || physicalHeight!==height) {
      width=physicalWidth; height=physicalHeight;
      renderer.setSize(width,height,false);
    }
    if(renderCase==='F'||floorTarget)setFloorTarget(renderCase==='F');
    camera.left = -cam.width/2; camera.right = cam.width/2;
    camera.top = cam.height/2; camera.bottom = -cam.height/2;
    camera.position.set(cam.x,1200,cam.z+1600);
    camera.lookAt(cam.x,0,cam.z);
    camera.updateProjectionMatrix();
    const sx = Math.round(cam.x/256)*256, sz = Math.round(cam.z/256)*256;
    sun.position.set(sx-380,700,sz+230);
    sun.target.position.set(sx,0,sz);
    const night = 1-meta.dawn;
    sky.intensity = (1.29-.36*night)*palette.ambient;
    sun.intensity = (1.46-.25*night)*palette.key;
    courier.position.set(meta.playerX,54,meta.playerZ+8);
    courier.intensity = (12500+21000*meta.oil)*(1-meta.lampOut)*palette.lampGain;
    for (const [i,lamp] of lamps.entries()) {
      const point = meta.lamps[i];
      lamp.intensity = point ? (25000+Math.sin(meta.time*5+i)*1900)*palette.lampGain : 0;
      lamp.distance=mask&Visual.lantern?350:320;
      if(point){
        // S8 R3 candidate only: a warm-flagged point (yomi brazier under the
        // R2 candidate) takes the candidate's warm courier hue; every other
        // lamp keeps the stage palette lamp color set in setStyle.
        lamp.color.setHex(point.warm===true ? palette.courier : palette.lamp);
        // Muse A candidate refinement (yomi-r2 only): R3 separated hue only,
        // so cold posts and warm braziers pooled at the same strength and
        // both washed toward the pale blood-moon disc. Under the candidate
        // profile, warm brazier points burn stronger; cold posts keep their
        // R2 strength (dimming them also dimmed the moon disc, which shares
        // the same point lights, so that direction was measured and dropped).
        if(styleId==='yomi-r2'&&point.warm===true)lamp.intensity*=1.45;
        lamp.position.set(point.x,64,point.z+10);
        if(candidate&Candidate.motion)lamp.intensity*=1+.45*(lanternPulse(meta.ambientTime,point.x,point.z)-1);
      }
    }
    if (!mist) {mist=environment(scene,{},null);mist.makeMist();for(const layer of mist.mistLayers)layer.material.uniforms.tint.value.setHex(palette.mist);}
    let actualMistMode='off', visibleMistLayers=0;
    for (const [i,layer] of mist.mistLayers.entries()) {
      // M5-51 mist isolation: hide the 3 mist planes only (scene.fog stays).
      layer.visible = isoCase==='mist' ? false : sakuraStage ? sakuraMist && meta.fog > 0 : meta.fog > 0;
      if (layer.visible && ++visibleMistLayers===1 && mistMode==='texture' && !mistTextureBytes) {
        if (textureBytes+MIST_NOISE_BYTES>textureBudget) trimToReserve(MIST_NOISE_BYTES);
        if (textureBytes+MIST_NOISE_BYTES<=textureBudget) {
          mist.initMistTexture(map=>renderer.initTexture(map));
          mistTextureBytes=MIST_NOISE_BYTES;
          textureBytes+=mistTextureBytes;
          uploaded++; totalUploads++;
          uploadBytes+=mistTextureBytes; lifetimeUploadBytes+=mistTextureBytes;
          uploadByKind['mist-noise']=mistTextureBytes;
          uploadReasons['mist-noise']={cold:mistTextureBytes};
          if(traffic){
            peakTextureBytes=Math.max(peakTextureBytes,textureBytes);
            const t=transfer('mist-noise');t[0]+=mistTextureBytes;t[6]++;
          }
        }
      }
      if (layer.visible) actualMistMode=mistMode==='texture' && mistTextureBytes ? 'texture' : 'procedural';
      layer.position.x = cam.x;
      layer.position.z = cam.z-650+i*650;
      const u = layer.material.uniforms;
      u.useTex.value = actualMistMode==='texture' ? 1 : 0;
      u.time.value = meta.time;
      u.strength.value = meta.fog * (sakuraMist?[1.6,1.05,.62][i]:mask&Visual.atmosphere?[1.35,.83,.48][i]:(i===0?1.15:.8));
      u.tint.value.setHex(sakuraMist?0xb4a2ad:mask&Visual.atmosphere?0x879eae:palette.mist);
      u.actor.value.set(meta.playerX,meta.playerZ);
      u.bossPos.value.set(meta.bossX??meta.playerX,meta.bossZ??meta.playerZ);
      layer.renderOrder = (sakuraMist||mask&Visual.atmosphere?20:10000)+i;
    }
    if(sakura?.motion===true)for(let i=0;i<view.count;i++){
      const row=view.rows[i];
      if(row.kind==='sakura-forest')row.angle=(row.angle||0)+Math.sin(meta.time*1.15+row.x*.013+row.z*.009)*.014;
      else if(row.kind==='sakura-ancient')row.angle=(row.angle||0)+Math.sin(meta.time*.75+row.x*.011+row.z*.007)*.005;
    }
    ordered.length = 0;
    for (let i=0;i<view.count;i++) ordered.push(view.rows[i]);
    // M5-51 sort isolation: traversal still builds the presentation, only
    // the depth sort is skipped (draw order becomes submission order).
    if (isoCase!=='sort') ordered.sort(order);
    if (segSample) { const t=performance.now(); segSort=t-segT; segT=t; }
    // A painted portrait ends a draw batch. Count an upper bound
    // on its instances so a one-sprite draw need not allocate 2,048 matrix/UV slots.
    if (touchDevice) {
      hintSpriteBatches(ordered,row=>isSolid(row)?(row.kind==='terrain'?0:2):
        row.kind==='delivery-ring'||(paintedActors.has(row.kind) && row.id && row.box.u==null)?2:1,
        row=>row.image,SLOTS,CAPACITY,true);
    } else {
      let run = 0;
      for (let i=ordered.length-1;i>=0;i--) {
        const row = ordered[i];
        if (isSolid(row)) continue;
        if (paintedActors.has(row.kind) && row.id && row.box.u==null) { run=0; continue; }
        run = Math.min(CAPACITY,run+1);
        row.batchCapacityHint=run;
      }
    }
    if (segSample) { const t=performance.now(); segHint=t-segT; segT=t; }
    let batch = null, index = 0, sequence=SPRITE_PASS, shadowKey = '0';
    if (isoCase!=='buffer') bufferFrozen=false;
    const freezeBuffer = isoCase==='buffer' && bufferFrozen;
    if (deliveryRingMesh) deliveryRingMesh.visible = false;
    for (const row of ordered) {
      if (isSolid(row)) {
        const mesh = putSolid(row,candidate,meta);
        if(row.kind==='terrain')mesh.layers.set(floorTarget?1:0);
        if (mesh.castShadow) shadowKey += '|'+row.key;
        if (row.kind!=='terrain') {
          flush(batch,freezeBuffer); batch = null;
          mesh.renderOrder = sequence++;
        }
        continue;
      }
      if(paintedActors.has(row.kind) && row.id && row.box.u==null) {
        flush(batch,freezeBuffer);batch=null;
        putPortrait(row,meta,sequence++);
        continue;
      }
      if (row.kind==='delivery-ring') {
        flush(batch,freezeBuffer);batch=null;
        putDeliveryRing(row,sequence++);
        continue;
      }
      const ember=row.kind==='scorch-ember';
      const _tt=subSeg?performance.now():0; const map = ember?empty:texture(row.image,row.revision,row.kind,row.phase,row.box); if(subSeg)subSeg.textureMs+=performance.now()-_tt;
      const lit = row.pass===Pass.actor && characterKinds.has(row.kind);
      const count=map.userData.strips?.length||1;
      let slot=batch?batch.sources.indexOf(map):-1;
      if (!batch || batch.ember!==ember || batch.count+count>batch.capacity || (slot<0 && batch.sources.length===SLOTS)) {
        flush(batch,freezeBuffer);
        batch = nextBatch(index++,Math.max(row.batchCapacityHint,count),ember);
        slot=-1;
        batch.mesh.renderOrder=sequence++;
      }
      if (slot<0) slot = batch.sources.push(map)-1;
      if(subSeg){ const d=subSeg.diag; d.textureCalls++; d._keys.add(map);
        if(row.id){d.idCovered++; const prev=diagPrev?.get(row.id);
          if(prev!==undefined){ if(prev===index*100000+batch.count)d.indexStable++; else d.indexMoved++; }
          d._cur.set(row.id,index*100000+batch.count);} else d.idMissing++;
        if(characterKinds.has(row.kind)||row.kind==='projectile'||row.kind==='gem')subSeg.dynamicInstances+=count; else subSeg.staticInstances+=count; }
      if (!freezeBuffer) { const _wt=subSeg?performance.now():0; write(batch,row,batch.count,slot,meta,lit); if(subSeg)subSeg.writeMs+=performance.now()-_wt; }
      batch.count+=count;
    }
    flush(batch,freezeBuffer);
    if (segSample) { const t=performance.now(); segTraversal=t-segT; segT=t; }
    if (isoCase==='buffer') bufferFrozen=true;
    for (let i=index;i<batches.length;i++) {
      const stale=batches[i];
      if(!stale.mesh.visible)continue;
      stale.mesh.visible=false;
      stale.sources.length=0;
      for(const sampler of stale.maps)sampler.value=empty;
    }
    // M5-51 overdraw isolation: traversal, texture upload and instance
    // writes above are untouched; only the transparent sprite draws
    // (batches, painted portraits, delivery ring) are hidden. Solid
    // terrain/buildings and mist/shadow draws remain.
    if (isoCase==='overdraw') {
      for (let i=0;i<index;i++) batches[i].mesh.visible=false;
      if (deliveryRingMesh) deliveryRingMesh.visible=false;
    }
    for (const [key,entry] of portraits) {
      entry.mesh.visible=entry.seen===frame;
      if(frame-entry.seen>180){remove(entry.mesh);portraits.delete(key);}
    }
    if (isoCase==='overdraw') for (const entry of portraits.values()) entry.mesh.visible=false;
    if (batches.length>index+12) for (const stale of batches.splice(index+12)) removeBatch(stale);
    for (const [key,entry] of solids) {
      entry.mesh.visible = entry.seen===frame;
      if (frame-entry.seen>180) {remove(entry.mesh);solids.delete(key);}
    }
    const shadowWouldRefresh=sx!==shadowX || sz!==shadowZ || shadowKey!==shadows;
    // M5-51 shadow isolation: the 1024 shadow map is never re-rendered;
    // `shadowRefresh` in the counters is the refresh actually performed.
    const shadowRefresh=shadowWouldRefresh && isoCase!=='shadow';
    if (shadowRefresh) {
      shadowX=sx; shadowZ=sz; shadows=shadowKey;
      renderer.shadowMap.needsUpdate = true;
    }
    trimToReserve();
    if (frame%120===0 || (textureBytes>textureBudget && frame%30===0)) trimTextures();
    if (gpuQuery && gl.getQueryParameter(gpuQuery,gl.QUERY_RESULT_AVAILABLE)) {
      if (gl.getParameter(extension.GPU_DISJOINT_EXT)) disjoint++;
      else {gpu.push(gl.getQueryParameter(gpuQuery,gl.QUERY_RESULT)/1e6); if (gpu.length>3000) gpu.shift();}
      gl.deleteQuery(gpuQuery);gpuQuery=null;
    }
    const timed = extension && !gpuQuery && frame%10===0;
    if (timed) {gpuQuery=gl.createQuery();gl.beginQuery(extension.TIME_ELAPSED_EXT,gpuQuery);}
    let floorCalls=0,floorTriangles=0;
    const ready = performance.now();
    try {
      if(floorTarget){
        const background=scene.background;
        try {
          camera.layers.set(1);
          renderer.setRenderTarget(floorTarget);
          renderer.render(scene,camera);
          floorCalls=renderer.info.render.calls;
          floorTriangles=renderer.info.render.triangles;
          renderer.setRenderTarget(null);
          camera.layers.set(0);
          scene.background=floorTarget.texture;
          renderer.render(scene,camera);
        } finally {
          scene.background=background;
          camera.layers.set(0);
          renderer.setRenderTarget(null);
        }
      } else renderer.render(scene,camera);
    }
    finally {if (timed) gl.endQuery(extension.TIME_ELAPSED_EXT);}
    if (gl.isContextLost()) throw new Error('WebGL context lost');
    for(const mesh of warmMeshes.splice(0)) remove(mesh);
    return {prepareMs:ready-start,submitMs:performance.now()-ready,calls:renderer.info.render.calls+floorCalls,
      glAttrs:{...glContextInfo,backing:[canvas.width,canvas.height]},
      ...((renderCase||isoCase)&&{renderCase,isoCase,spriteOpt:spriteOptMode,shadowRefresh,shadowWouldRefresh,
        spritesDrawn:isoCase!=='overdraw',sortSkipped:isoCase==='sort',bufferFrozen,
        spriteShaderIso,texCacheMode:texCacheOff?'off':'on',prepareSegments:segSample?(()=>{subSeg.diag.textureUnique=subSeg.diag._keys.size;diagPrev=subSeg.diag._cur;delete subSeg.diag._keys;delete subSeg.diag._cur;return {sortMs:segSort,hintMs:segHint,traversalMs:segTraversal,otherMs:Math.max(0,(ready-start)-segSort-segHint-segTraversal),sub:subSeg};})():null,
        mistLayers:visibleMistLayers,
        mistMode:actualMistMode,mistTextureBytes,
        spriteCoverage:frame%30===0?spriteCoverage(index,cam):null,
        quadSample:quadSampling?{byKind:quadByKind,...quadStats}:null,
        floorTarget:floorTarget?[floorTarget.width,floorTarget.height]:null,floorBytes,floorCalls}),
      triangles:renderer.info.render.triangles+floorTriangles,batches:index,instances:instanceCount,bufferBytes,allocatedSlots,uploaded,uploadBytes,uploadByKind,totalUploads,uploadReasons,
      textureFirstCreations,textureSwitchCreations,textureCreations,textureRequests,spriteCropEligibleCreations,spriteCropExtendedCreations,textureCount:textures.size,textureBytes,textureBudget,textureEvictions,reuploads,reuploadBytes,gpuOpt:gpuOptEnabled,reuploadByKind,evictionBytesByKind,
      ...(sakuraVeil!=null&&{sakuraVeil}),signSampler,
      solids:solids.size,shadowMap:!!sun.shadow.map,placement,visualStyle:styleId,visualMask:mask,candidateMask:candidate,spaceMask:0,depthProfile:profile.id,spaceStats:meta.spaceStats,...(wet&&{portWet:wet.strength.value,portWater:wet.water.value,portNight:wet.night.value,portMist:wet.mist.value,portSeaTime:wet.time.value,portBank:wet.bank.value.toArray()})};
  }
  function trimTextures() {
    if(textureBytes<=textureBudget)return;
    const retained=new Set([...replacements.values(),...[...solids.values()].map(row=>row.image)]
      .map(image=>textureKey(imageFor(image))));
    const cold=coldTextureCandidates(textures,retained,frame);
    for(const [key,entry] of cold) {
      // M5-38: trim only until back under budget. Discarding every cold
      // entry whenever over budget evicted soon-to-cycle animation
      // frames (player/kind effects) that then re-uploaded a few frames
      // later. Player frames also keep a 360-frame grace.
      if(textureBytes<=textureBudget) break;
      if((entry.kind==='player' || entry.kind==='boss') && frame-entry.seen<=360) continue;
      if(textureBytes<=textureBudget && !(!gpuOptEnabled && entry.dynamic && frame-entry.seen>360)) continue;
      discardTexture(key,entry);
      evictedKeys(key).add(key);
      textureEvictions++;
      evictionBytesByKind[entry.kind]=(evictionBytesByKind[entry.kind]||0)+entry.bytes;
      if(traffic)transfer(entry.kind)[1]++;
    }
  }
  // Free unused prefetches and stale sheets before recurring animation
  // frames. Never dispose a texture referenced by this draw or a solid.
  function trimToReserve(incoming=0) {
    const target = textureBudget-incoming;
    if (textureBytes <= target) return;
    const retained = new Set([...replacements.values(), ...[...solids.values()].map(row => row.image)]
      .map(image => textureKey(imageFor(image))));
    const candidates = [];
    for (const [key, entry] of textures) {
      if (entry.seen >= frame || retained.has(key)) continue;
      const cls = textureClassOf(key, entry);
      const age=frame-entry.seen;
      const priority = entry.kind.startsWith('warm/') ? -1 : age>360 ? 0
        : entry.dynamic && age>60 ? 1
        : entry.kind==='port-wave' ? 5
        : cls === 'boss' ? 3 : 4;
      candidates.push({ key, entry, priority, seen: entry.seen });
    }
    candidates.sort((a, b) => a.priority - b.priority || a.seen - b.seen);
    for (const { key, entry } of candidates) {
      if (textureBytes <= target) break;
      discardTexture(key, entry);
      evictedKeys(key).add(key);
      textureEvictions++;
      evictionBytesByKind[entry.kind]=(evictionBytesByKind[entry.kind]||0)+entry.bytes;
      if (traffic) transfer(entry.kind)[1]++;
    }
  }
  // Shared lifecycle release: discard only entries whose key contains the
  // needle (e.g. a Boss motion atlas filename stem) and are not being drawn
  // this frame. Marked evicted so a later request is honestly counted as
  // reupload, never as cold. Returns the number of entries discarded.
  function releaseTexturesForSourceSubstring(needle) {
    if (!needle || disposed) return 0;
    let released = 0;
    for (const [key, entry] of [...textures]) {
      if (typeof key !== 'string' || !key.includes(needle) || entry.seen >= frame) continue;
      discardTexture(key, entry);
      evictedKeys(key).add(key);
      textureEvictions++;
      evictionBytesByKind[entry.kind] = (evictionBytesByKind[entry.kind] || 0) + entry.bytes;
      if (traffic) transfer(entry.kind)[1]++;
      released++;
    }
    return released;
  }
  function dispose() {
    disposed=true;
    if(floorTarget)setFloorTarget(false);
    if (deliveryRingMesh) { remove(deliveryRingMesh); deliveryRingMesh=null; }
    for(const mesh of warmMeshes.splice(0)) remove(mesh);
    for (const batch of batches) removeBatch(batch);
    embers.dispose();
    for (const entry of solids.values()) remove(entry.mesh);
    for (const entry of portraits.values()) remove(entry.mesh);
    for (const layer of mist?.mistLayers||[]) remove(layer);
    mist?.disposeMistTexture();
    for (const entry of textures.values()) entry.map.dispose();
    if (gpuQuery) gl.deleteQuery(gpuQuery);
    sun.shadow.dispose();plane.dispose();empty.dispose();renderer.dispose();renderer.forceContextLoss();
  }
  function warm(image,kind){
    if(disposed||gl.isContextLost())return 0;
    const source=imageFor(image);
    const halfBytes=playerHalfResEnabled&&kind==='player'&&(source.naturalWidth||source.width)>=832;
    const bytes=(source.naturalWidth||source.width)*(source.naturalHeight||source.height)*4/(halfBytes?4:1);
    if(!bytes || textures.has(textureKey(source)) || textureBytes+bytes>textureBudget-10*MiB)return 0;
    if(kind==='warm/boss-motion' && bytes>=4*MiB)return 0;
    if(!gpuOptEnabled && (kind==='warm/player-blade' || kind==='warm/barrier'))return 0;
    const before=textureBytes;
    texture(source,0,kind);return textureBytes-before;
  }
  return {render,preload,dispose,warm,releaseTexturesForSourceSubstring,
    setMistMode(mode){mistMode=mode;},
    resetGpuTiming(){
      if(gpuQuery)gl.deleteQuery(gpuQuery);
      gpuQuery=null;gpu.length=0;disjoint=0;
    },
    setGpuOpt(value){gpuOptEnabled=value===true;},
    // M5-52: panel spriteOpt toggle. Resident entries keep their
    // creation-time crop decision, so a mode switch explicitly retires
    // them; recreation is counted as cold (never as reupload) and the
    // next warmup absorbs the cost. Floor target bytes stay accounted.
    invalidateTextures(){
      for (const [key,entry] of textures) { entry.map.dispose(); switchPending.add(key); }
      textures.clear();
      textureBytes = floorBytes;
      // The per-world fog sampler stays resident through sprite cache resets.
      textureBytes += mistTextureBytes;
    },
    setPlayerHalfRes(value){
      const next=value===true;
      if (next===playerHalfResEnabled) return;
      playerHalfResEnabled=next;
      // Flush player entries at toggle time so the switch cost is paid
      // (and counted) here, not smeared across the next collect window
      // as animation frames cycle back and mismatch-discard lazily.
      for (const [key,entry] of [...textures]) {
        if (entry.kind!=='player') continue;
        switchPending.add(key);
        discardTexture(key,entry);
      }
    },
    profile(active){
      traffic=active?Object.create(null):null;
      trafficStart=frame;peakTextureBytes=textureBytes;
    },
    readTraffic(){const result=traffic;traffic={};return result;},
    textureTelemetry(){
      if(!traffic)return null;
      const byKind=Object.fromEntries(Object.entries(traffic).map(([kind,t])=>[kind,{
        uploadBytes:t[0],evictions:t[1],reuploads:t[2],reuploadBytes:t[3],uploads:t[6],initTextureMs:t[5]/1000
      }]));
      return {scope:'latest-world-segment',gpuBackend:'WebGL2',frames:frame-trafficStart,
        textureBudget,textureBytes,peakTextureBytes,byKind,worldLifetimeReasons:uploadReasons};
    },
    get startup(){return startup;},get programs(){return renderer.info.programs.length;},
    get uploadedBytes(){return lifetimeUploadBytes;}, get evictions(){return textureEvictions;},
    textureClassBytes(){const out={player:0,boss:0,dynamic:0,scene:mistTextureBytes};for(const [key,entry] of textures)out[textureClassOf(key,entry)]+=entry.bytes;return out;},
    diagnostics:()=>({gpu:[...gpu],disjoint,gpuTimerSupported:!!extension,uploadEvents:[...uploadEvents]})};
}
