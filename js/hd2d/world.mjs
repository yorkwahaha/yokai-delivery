import {createRig as crab} from './crab/gpu.mjs?v=20270102';import {createRig as catRig} from './cat/gpu.mjs?v=20270102';
import {createRig} from './boar/gpu.mjs?v=20270102';
import * as T from './vendor/three.module.js';
import { makeBatch, flushBatch } from './batches.mjs';
import { K, C, Pass, FLOOR_CLEARANCE, placeSprite, alphaWindow, windowUV, stripAtlas, sceneryStripQuads, coldTextureCandidates, hintSpriteBatches, visualProfile, visualStyleId, Visual, visualMask, Candidate, candidateMask, sceneDepthCue, lanternPulse, depthProfile, depthProtection, rainPortReefMist, sakuraDepthBreath, spriteOutsideView, solidOutsideView, solidOutsideMainView, spriteCropEligible, subrectCropEligible, staticSubrectCropEligible } from './contract.mjs?v=m7-class-20270102';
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
  const flatProtect=air.flatProtect===true;
  if(flatProtect){
    shader.vertexShader='varying vec3 drWorld; flat varying float vProtect; uniform vec2 drPlayer; uniform vec2 drBoss; uniform vec3 drAnchor;\n'+
      shader.vertexShader.replace('#include <project_vertex>',`drWorld=(modelMatrix*vec4(transformed,1.)).xyz;
    vProtect=${fightProtection('drAnchor.xy')};
    #include <project_vertex>`);
    shader.fragmentShader='varying vec3 drWorld; flat varying float vProtect; uniform vec3 drStrength; uniform vec3 drTint; uniform vec2 drBand; uniform vec4 drCamera; uniform vec2 drPlayer; uniform vec2 drBoss; uniform vec3 drAnchor;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    if(drStrength.x>0.){
      vec2 p=drWorld.xz;
      float protect=vProtect;
      float depth=(p.y-drCamera.y)*.60/max(1.,drCamera.w);
      float far=smoothstep(drBand.x,drBand.y,-depth);
      float near=smoothstep(.24,.54,depth);
      float edge=smoothstep(.32,.53,abs(p.x-drCamera.x)/max(1.,drCamera.z));
      float veil=drStrength.x*far*protect;
      outgoingLight=mix(outgoingLight,drTint,veil);
      outgoingLight*=1.-protect*(drStrength.y*near+drStrength.z*edge*(.25+.75*near))*(1.-far);
    }
    #include <opaque_fragment>`);
    return;
  }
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
      // covers all samples. Keep all walkable land stationary (skip sea trig on land).
      shader.fragmentShader='uniform float portWater; uniform float portTime;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
        #ifdef USE_MAP
          if(portWater>0.){
            float portD0=max(portBank.x-drWorld.z,drWorld.z-portBank.y);
            if(portD0>8.){
              float moving=smoothstep(8.,42.,portD0);
              vec2 p=drWorld.xz;
              vec2 offset=vec2(sin(p.y*.017+portTime*1.85+sin(p.x*.006)*.6)*7.5,sin(p.x*.012-p.y*.007-portTime*1.55)*5.5);
              diffuseColor*=texture2D(map,vMapUv+offset*vec2(1.,-1.)*moving/vec2(textureSize(map,0)));
            }else{
              diffuseColor*=texture2D(map,vMapUv);
            }
          }else{
            #include <map_fragment>
          }
        #endif`);
      // Keep the entire walkable surface untouched. The underwater side of
      // the quay receives a soft contact shade, while distant sea recedes.
      // Use the existing illustrated texture as the wetness mask. No extra
      // surface, reflection target, synthetic puddle shapes or texture uploads.
      shader.fragmentShader='uniform float portWet; uniform vec3 portBank; uniform float portLamp; uniform float portNight; uniform float portMist; uniform float portMistTime; uniform vec3 portMistTint;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        float portD=max(portBank.x-drWorld.z,drWorld.z-portBank.y);
        if(portWater>0. && portD>0.){
          float sea=smoothstep(0.,5.,portD);
          float shore=1.-smoothstep(0.,44.,portD);
          float farWater=smoothstep(90.,470.,portD);
          outgoingLight*=1.-sea*(.20*shore+.12*farWater);
          outgoingLight+=sea*(1.-shore)*smoothstep(.08,.38,dot(diffuseColor.rgb,vec3(.2126,.7152,.0722)))*vec3(.004,.012,.022);
        }
        if(portWet>0. && portD<0.){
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
        if(portNight>0. && portD<=0. && portD>-35.){
          outgoingLight*=1.-.13*(1.-smoothstep(0.,35.,-portD));
        }
        if(portMist>0. && portD>14.){
          vec2 p=drWorld.xz;
          float edge=smoothstep(14.,105.,portD);
          float far=smoothstep(60.,430.,portD);
          float wisps=.77+.15*sin(p.x*.005+p.y*.021-portMistTime*.30)+.08*sin(p.x*.011-p.y*.008+portMistTime*.14);
          float veil=edge*(.08+.23*far)*wisps*${fightProtection('p')};
          outgoingLight=mix(outgoingLight,portMistTint,veil);
        }
        #include <opaque_fragment>`);
    }
    atmosphereMaterial(shader,{...air,anchor:{value:new T.Vector3()}});
  };
  material.customProgramCacheKey=()=>wet?'v07-port-water-mist':'v05dr-terrain';return material;
}
function sceneryMaterial(material,air){
  const haze={value:0},anchor={value:new T.Vector3(0,0,1)},localFade={value:new T.Vector4(0.5,0.5,0.2,0)},localFadeAspect={value:1};
  Object.assign(material.userData,{depthHaze:haze,drAnchor:anchor,localFade,localFadeAspect,c2HazeAfter:false,c2ProtectFlat:false});
  material.onBeforeCompile=shader=>{
    shader.uniforms.depthHaze=haze;
    shader.uniforms.localFade=localFade;
    shader.uniforms.localFadeAspect=localFadeAspect;
    const fade=`if(localFade.w>0.){
        vec2 lfDelta=vec2(vMapUv.x-localFade.x,(vMapUv.y-localFade.y)*localFadeAspect)/max(0.001,localFade.z);
        float lfMask=smoothstep(1.,0.,dot(lfDelta,lfDelta));
        diffuseColor.a*=1.-localFade.w*lfMask;
      }`;
    const hazeMix='if(depthHaze>0.) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.25,.33,.40),depthHaze);';
    // C2 haze: RGB-only mix. localFade still writes alpha before alphatest.
    // Default path keeps both in map_fragment; candidate moves only haze after discard.
    if(material.userData.c2HazeAfter===true){
      shader.fragmentShader='uniform float depthHaze; uniform vec4 localFade; uniform float localFadeAspect;\n'+
        shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      ${fade}`).replace('#include <alphatest_fragment>',`#include <alphatest_fragment>
      ${hazeMix}`);
    }else{
      shader.fragmentShader='uniform float depthHaze; uniform vec4 localFade; uniform float localFadeAspect;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      ${hazeMix}
      ${fade}`);
    }
    atmosphereMaterial(shader,{...air,anchor,flatProtect:material.userData.c2ProtectFlat===true});
  };
  material.customProgramCacheKey=()=> 'v05dr-scenery-c1'
    +(material.userData.c2HazeAfter===true?'-c2haze':'')
    +(material.userData.c2ProtectFlat===true?'-c2prot':'');
  return material;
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

function spriteMaterial(empty, lighting, port, sakuraAir, constantColor=false, groveTone=false, sharedMaps=null) {
  const material = new T.MeshBasicMaterial({map:empty,transparent:true,alphaTest:.025,
    depthWrite:false,side:T.FrontSide,premultipliedAlpha:true});
  const maps = sharedMaps || Array.from({length:SLOTS},()=>({value:empty}));
  material.onBeforeCompile = shader => {
    maps.forEach((map,i)=>{shader.uniforms['spriteMap'+i]=map;});
    shader.uniforms.inkBase=lighting.base;
    shader.uniforms.inkGain=lighting.gain;
    if(port)shader.uniforms.portMistTint=port.mistTint;
    if(sakuraAir)shader.uniforms.sakuraHazeTint=sakuraAir.tint;
    const stampType=groveTone?'vec3':'vec2';
    shader.vertexShader =
      `attribute vec4 atlasRect; attribute vec4 spriteUV; attribute vec3 spriteStyle; flat varying ${stampType} stamp; varying vec3 style;\n`+
      (sakuraAir?'attribute float spriteHaze; varying float haze;\n':'')+
      (groveTone?'attribute vec3 groveMul; attribute vec3 groveAdd; flat varying vec3 vGroveMul; flat varying vec3 vGroveAdd;\n':'')+
      shader.vertexShader.replace('#include <uv_vertex>',
        `#include <uv_vertex>\nstamp=${groveTone?'atlasRect.xyz':'atlasRect.xy'}; style=spriteStyle; vMapUv=spriteUV.xy+vMapUv*spriteUV.zw;`+
        (sakuraAir?' haze=spriteHaze;':'')+
        (groveTone?' vGroveMul=groveMul; vGroveAdd=groveAdd;':''));
    const declarations = maps.map((_,i)=>'uniform sampler2D spriteMap'+i+';').join('\n');
    const sample = maps.map((_,i)=>(i?'else ':'')+'if(slot<'+(i+.5)+') diffuseColor*=textureGrad(spriteMap'+i+',vMapUv,dx,dy);').join('\n');
    const spriteBody =
      'if(style.z>=0.) diffuseColor.rgb*=inkBase+style.z*inkGain; ' +
      (port?`if(style.z < -1.5) {
        if(style.z > -3.5) diffuseColor.rgb*=style.z < -2.5 ? vec3(.78,.87,.95) : vec3(.86,.93,.99);
        else if(style.z < -4.5) diffuseColor.rgb*=vec3(.62,.72,.84);
        diffuseColor.rgb=mix(diffuseColor.rgb,portMistTint,style.y);
      }else `:'')+
      'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.),style.y);'+
      (sakuraAir?' diffuseColor.rgb=mix(diffuseColor.rgb,sakuraHazeTint,haze);':'');
    // ONE, ONE_MINUS_SRC_ALPHA: premultiplied ordinary sprites and additive
    // sprites (RGB already multiplied, output alpha zero) can interleave.
    shader.fragmentShader = `flat varying ${stampType} stamp; varying vec3 style; uniform vec3 inkBase; uniform vec3 inkGain;\n`+
      (port?'uniform vec3 portMistTint;\n':'')+
      (sakuraAir?'uniform vec3 sakuraHazeTint; varying float haze;\n':'')+
      (groveTone?'flat varying vec3 vGroveMul; flat varying vec3 vGroveAdd;\n':'')+declarations+'\n'+
      shader.fragmentShader.replace('#include <premultiplied_alpha_fragment>',
        '#include <premultiplied_alpha_fragment>\nif(stamp.y>1.5){vec3 c=gl_FragColor.rgb;float y=dot(c,vec3(.2126,.7152,.0722));gl_FragColor.rgb=mix(c,vec3(y),.24)*(stamp.y<2.5?.48:.74);gl_FragColor.a*=.87*(stamp.y-2.);}else gl_FragColor.a*=stamp.y;')
      .replace('#include <map_fragment>', constantColor
        // M5-54 E1: constant-color isolation. Sampling/textureGrad removed;
        // alphaTest/transparent/depthWrite/blending flags unchanged, but
        // discard rarely triggers at alpha~1, so gains cannot be attributed
        // to sampling alone (discard/blending behaviour also changes).
        ? 'diffuseColor=vec4(1.,0.,1.,1.); diffuseColor.a*=style.x;'
        : 'vec2 dx=dFdx(vMapUv),dy=dFdy(vMapUv);float slot=stamp.x;\n'+sample+
        '\ndiffuseColor.a*=style.x; '+
        (groveTone
          ? 'if(stamp.z>.5){if(diffuseColor.a<.12)discard; diffuseColor.rgb=diffuseColor.rgb*vGroveMul+vGroveAdd;}else{'+spriteBody+'}'
          : spriteBody));
  };
  material.customProgramCacheKey = () => (constantColor?'m554-sprite-constant':sakuraAir?'v08-sakura-sprites-haze':port?'v07-port-sprites-8-mist':'v05c-sprites-8')+(groveTone&&!constantColor?'-grove':'');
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

// S4 LAN only. A sample owns at most one sync until the very next rAF.
// All stamps are performance.now() except raf/nextRaf (browser timestamps).
export function createCriticalPath(gl, startAt, clock = () => performance.now()) {
  const rows = [];
  const until = startAt + 180000;
  let sync = null, seq = 0, next = 5, seed = 543, stopped = false;
  let fence = ['fenceSync','clientWaitSync','deleteSync'].every(k=>typeof gl?.[k]==='function') &&
    [gl.SYNC_GPU_COMMANDS_COMPLETE,gl.ALREADY_SIGNALED,gl.CONDITION_SATISFIED,gl.TIMEOUT_EXPIRED].every(Number.isInteger);
  const report = {revision:'s4-critical-r2',startAt,rows,frames:0,dropped:0,reason:null,
    fenceSupported:fence,fenceFailures:0,issued:0,deleted:0,lost:0};
  function failed() { fence=false; report.fenceFailures++; }
  function release() {
    if (!sync) return;
    try {
      if (gl.isContextLost()) report.lost++;
      else { gl.deleteSync(sync); report.deleted++; }
    } catch { failed(); }
    sync=null;
  }
  return {
    current:null,
    begin(raf,entry) {
      if (stopped) return;
      const prev=this.current;
      if (entry>until) { this.stop(); return; }
      if (prev) {
        prev.nextRaf=raf; prev.nextEntry=entry;
        if (sync) {
          try {
            if (gl.isContextLost()) { this.stop('context-lost'); return; }
            const status=gl.clientWaitSync(sync,0,0);
            if (status===gl.ALREADY_SIGNALED || status===gl.CONDITION_SATISFIED) prev.queue='signaled';
            else if (status===gl.TIMEOUT_EXPIRED) prev.queue='pending';
            else failed();
          } catch { failed(); }
          finally { release(); }
          prev.pollEnd=clock();
        }
        rows.push(prev);
        this.current=null;
      }
      report.frames=++seq;
      if (seq!==next) return;
      if (rows.length>=2048) { this.stop('capacity'); return; }
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      next+=9+seed%7;
      if (this.select && !this.select(seq,entry)) return;
      this.current={seq,raf,entry,queue:null,fenceAt:null,pollEnd:null,
        passes:[0,0,0,0,0,0,0],visibleSprites:0,portraits:0};
    },
    submitted() {
      const row=this.current;
      if (!row || !fence || sync) return;
      try {
        sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
        if (!sync) failed();
        else { report.issued++; row.fenceAt=clock(); }
      } catch { failed(); }
    },
    stop(reason=null) {
      if (!stopped) {
        stopped=true;
        if (this.current) report.dropped++;
        this.current=null;
        release();
        report.reason=reason;
      }
      return report;
    }
  };
}

// Only the three moving world planes. The S4 default follows the rendered
// stage, independent of the LAN comparison gate, MSAA and visual profile.
export function createWorldMistPolicy(gate) {
  let bamboo = false, showForComparison = false;
  return {
    forStage(stage) {
      bamboo = stage === 'bamboo-maze';
      if (!bamboo) showForComparison = false;
      return this.off;
    },
    get off() { return bamboo && !showForComparison; },
    setOff(off) {
      if (!gate || !bamboo) return {ok:false, reason:'v1-mist-gate', off:this.off};
      // Only an explicit DEV A arm opts in. B and normal resets clear it.
      showForComparison = off === false;
      return {ok:true, off:this.off};
    }
  };
}

// Fast path for repeated images in a pass. Snapshot the crop, never the
// borrowed box. Extra cells of an atlas share the same per-frame lifetime.
export function makeFrameLookup(textures,resolve) {
  const sources=new WeakMap();
  return function lookup(frame,source,revision,kind,phase,box){
    const first=sources.get(source);
    const u=box?.u,v=box?.v,w=box?.uw,h=box?.vh;
    if(first?.frame===frame){
      for(let hit=first;hit;hit=hit.next){
        if(hit.revision===revision && hit.kind===kind && hit.phase===phase &&
            hit.box===!!box && hit.u===u && hit.v===v && hit.w===w && hit.h===h){
          if(textures.get(hit.key)?.map===hit.map)return hit.map;
          const map=resolve(source,revision,kind,phase,box);
          hit.map=map;hit.key=map.userData._texKey;
          return map;
        }
      }
    }
    const map=resolve(source,revision,kind,phase,box);
    const extra=first?.frame===frame;
    const hit=extra || !first ? {} : first;
    hit.frame=frame;hit.revision=revision;hit.kind=kind;hit.phase=phase;
    hit.box=!!box;hit.u=u;hit.v=v;hit.w=w;hit.h=h;
    hit.key=map.userData._texKey;hit.map=map;
    hit.next=extra?first.next:null;
    if(extra)first.next=hit;
    else if(!first)sources.set(source,hit);
    return map;
  };
}

// Pass order is fixed. Only sort the streams that actually backtrack in depth.
export function orderPasses(view,passes,ordered){
  let dirty=0;
  for(let i=0;i<view.count;i++){
    const row=view.rows[i], pass=passes[row.pass];
    if(pass.length && order(pass[pass.length-1],row)>0)dirty|=1<<row.pass;
    pass.push(row);
  }
  for(let i=0;i<passes.length;i++){
    const pass=passes[i];
    if(dirty & (1<<i))pass.sort(order);
    for(let j=0;j<pass.length;j++)ordered.push(pass[j]);
    pass.length=0;
  }
}

// Only the sun depth pass is order independent. Main-view meshes retain
// their individual Lambert materials, opacity, depth order and shadow lookup.
export function makeDepthGroups(scene, sun, plane) {
  const pools=new Map(), byGeo=new Map(), active=[], originals=[];
  const mv=new T.Matrix4();
  const layer=3, capacity=128;
  function useLightSpace(){this.modelViewMatrix.identity();}
  function begin(solids) {
    // Mirror the renderer's update before projecting each caster. Rounding
    // a world matrix to float *before* the view transform shifts thin edges.
    sun.updateMatrixWorld();
    sun.target.updateMatrixWorld();
    sun.shadow.updateMatrices(sun);
    const camera=sun.shadow.camera, frustum=sun.shadow.getFrustum();
    let allocated=0;
    camera.layers.enable(layer);
    for (const {mesh,lastKind} of solids.values()) {
      const geo=mesh.geometry;
      if(lastKind!=='scenery'|| !mesh.visible || !mesh.castShadow || (geo!==plane && !geo?.userData?.stripQuads))continue;
      const material=mesh.material, map=material.map;
      const sideOk=(material.side===T.DoubleSide && material.shadowSide===null) ||
        (material.side===T.FrontSide && material.shadowSide===T.DoubleSide);
      if(!map || !sideOk || material.alphaTest!==.12)continue;
      mesh.updateMatrixWorld();
      if(mesh.frustumCulled && !mesh.intersectsFrustum(frustum))continue;
      let byMap=byGeo.get(geo);
      if(!byMap){byMap=new Map();byGeo.set(geo,byMap);}
      let group=byMap.get(map);
      if(!group){
        let groups=pools.get(geo);
        if(!groups){groups=[];pools.set(geo,groups);}
        const i=byMap.size;
        group=groups[i];
        if(!group){
          group=makeBatch(scene,geo,material,capacity);
          group.layers.set(layer);
          group.castShadow=true;
          group.onBeforeShadow=useLightSpace;
          groups.push(group);
          allocated+=capacity;
        }
        group.material=material;group.count=0;group.visible=true;
        byMap.set(map,group);
        active.push(group);
      }
      if(group.count===capacity)continue;
      group.setMatrixAt(group.count++,mv.multiplyMatrices(camera.matrixWorldInverse,mesh.matrixWorld));
      originals.push(mesh);
      mesh.castShadow=false;
    }
    for(const group of active)flushBatch(group,group.count);
    return allocated;
  }
  function end(){
    sun.shadow.camera.layers.disable(layer);
    for(const mesh of originals)mesh.castShadow=true;
    for(const group of active){group.visible=false;group.material=null;}
    active.length=0;byGeo.clear();originals.length=0;
  }
  function dispose(){
    for(const groups of pools.values())for(const group of groups){group.removeFromParent();group.dispose();}
    pools.clear();
  }
  return {begin,end,dispose,get count(){return originals.length;}};
}

export function createWorld(canvas,{layered=false,portReview=false,sakuraReview=false,bambooSharpPlayer=false,sceneryIsoDev=false,gpuOpt=false,playerHalfRes=null,msaa=null,movingMist=true,mistMode='texture'}={}) {
  // DEV opt-in only (runtime gpuOpt gate): keep dynamic canvas textures
  // resident while under the existing byte budget instead of evicting them
  // purely for age (>360 frames). Over-budget LRU eviction is unchanged.
  let gpuOptEnabled=gpuOpt===true;
  // M5-64: shared 8-stage HD-2D renderer disables MSAA by default (unified
  // desktop/tablet/mobile). DEV routes may opt in with ?msaa=1 or setMsaa(true).
  const msaaAllowed = typeof window==='undefined' ||
    window.DEV_MODE?.isV06LanExport?.(location)===true ||
    window.DEV_MODE?.isDevMode?.(location)===true;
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
  // M6-S4-SCENERY-PROOF: DEV scenery isolation state — sceneryIsoDev is the
  // precise 8857 s4br LAN entry with perf=1 (runtime.mjs); this side adds the
  // MSAA-off half. Default off, no work when off.
  const sceneryIsoGate = sceneryIsoDev===true && msaaOff===true;
  const sceneryIso = { shadow:false, solid:false, castersOff:0, meshesHidden:0, scenerySeen:0, forcedRefreshes:0, lastShadowRefreshFrame:-1 };
  // C1a: same precise s4br+perf+MSAA-off gate. Default OFF. When on, solids
  // with zero main-view pixels skip batch breaks and the main pass, but stay
  // shadow casters on layer 2.
  const c1aGate = sceneryIsoGate;
  let c1aOn = false;
  const C1A_SHADOW_LAYER = 2;
  // C1b: same gate, default OFF, independent of C1a. Canonical order-free
  // shadowKey so caster traversal order cannot flicker the 256-grid shadow.
  const c1bGate = sceneryIsoGate;
  let c1bOn = false;
  // C2 haze: same s4br+perf+MSAA-off gate, default OFF, independent of C1a/b.
  // Moves RGB-only depthHaze after alphatest on kind===scenery only.
  const c2HazeGate = sceneryIsoGate;
  let c2HazeOn = false;
  function applyC2Haze(entry) {
    if (!entry || entry.lastKind!=='scenery' || !entry.baseMaterial?.userData) return;
    const next = c2HazeOn===true;
    if (entry.baseMaterial.userData.c2HazeAfter===next) return;
    entry.baseMaterial.userData.c2HazeAfter = next;
    entry.baseMaterial.needsUpdate = true;
  }
  const c2ProtectGate = sceneryIsoGate;
  let c2ProtectOn = false;
  function applyC2Protect(entry) {
    if (!entry || entry.lastKind!=='scenery' || !entry.baseMaterial?.userData) return;
    const next = c2ProtectOn===true;
    if (entry.baseMaterial.userData.c2ProtectFlat===next) return;
    entry.baseMaterial.userData.c2ProtectFlat = next;
    entry.baseMaterial.needsUpdate = true;
  }
  const c2FrontGate = sceneryIsoGate;
  let c2FrontOn = false;
  function applyC2Front(entry) {
    if (!entry || entry.lastKind!=='scenery' || !entry.baseMaterial) return;
    const mat = entry.baseMaterial;
    if (c2FrontOn) {
      if (mat.side===T.FrontSide && mat.shadowSide===T.DoubleSide) return;
      mat.side = T.FrontSide;
      mat.shadowSide = T.DoubleSide;
    } else {
      if (mat.side===T.DoubleSide && mat.shadowSide==null) return;
      mat.side = T.DoubleSide;
      mat.shadowSide = null;
    }
    mat.needsUpdate = true;
  }
  const v1MistGate = sceneryIsoGate;
  const worldMist = createWorldMistPolicy(v1MistGate);
  let critical = null, sampledSprites = null;
  const spriteAir = () => sakuraReview ? air : null;
  const scene = new T.Scene();
  scene.background = new T.Color(0x171d2d);
  scene.fog = new T.Fog(0x717e90,1850,3040);
  const camera = new T.OrthographicCamera(-450,450,300,-300,.1,6000);
  const plane = new T.PlaneGeometry();
  const sky = new T.HemisphereLight(0x9fb3d5,0x7b6c50,1.05);
  const sun = new T.DirectionalLight(0xffe3bc,1.52);
  const depthGroups=layered && msaaOff ? makeDepthGroups(scene,sun,plane) : null;
  const passes=depthGroups ? Object.values(Pass).map(()=>[]) : null;
  const groveBatching=!!depthGroups;
  const stripGeos=new WeakMap(), stripQuadsCache=new WeakMap(), groveStripQuadsCache=new WeakMap(), ownedStripGeos=new Set();
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-1050,right:1050,top:1050,bottom:-1050,near:10,far:2000});
  sun.shadow.bias = -.0004;
  sun.shadow.normalBias = 1;
  if (c1aGate) sun.shadow.camera.layers.enable(C1A_SHADOW_LAYER);
  if (depthGroups) sun.shadow.camera.layers.enable(C1A_SHADOW_LAYER);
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
  const sakuraTouch=touchDevice&&window.M7?.index===3;const portTouch=sakuraTouch||touchDevice&&window.M7?.port2;if(window.M7)M7.portTouch=portTouch;const textureBudget=(touchDevice ? 96 : 160)*MiB;
  // M5-38: touch devices upload player frames at half resolution (the
  // M5-34 candidate proven on iPad: -95% player reupload bytes, visual
  // PASS by the player). Source frames/frames count are unchanged; the
  // GPU texture is downscaled once at creation. Desktop stays full.
  let playerHalfResEnabled = playerHalfRes===null ? touchDevice : playerHalfRes===true;
  const solids = new Map(), portraits = new Map(), batches = [], ordered = [];
  // M5-54 E1: DEV-only constant-color sprite material, created lazily.
  let spriteShaderIso=false, constantMaterial=null, subSeg=null, diagPrev=null, texCacheOff=false;
  const constantSpriteMaterial=()=>constantMaterial??=spriteMaterial(empty,lighting,wet,spriteAir(),true).material;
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
  // M6-S4-NIGHT-LEDGER: resident bytes/entries per profiled kind, kept in
  // step at create/discard/re-kind for entries in the textures map.
  // Residency mirror of uploadReasons; the per-kind byte sum plus the
  // non-ledger reservations (mistTextureBytes + floorBytes) equals
  // textureBytes.
  const residentKinds={};
  const residentAdd=(kind,bytes)=>{const cur=residentKinds[kind]||(residentKinds[kind]={bytes:0,count:0});cur.bytes+=bytes;cur.count++;};
  const residentRemove=(kind,bytes)=>{const cur=residentKinds[kind];if(!cur)return;cur.bytes-=bytes;cur.count--;if(cur.count<=0)delete residentKinds[kind];};
  const uploadEvents = [];
  // Public worlds never allocate or compile the three comparison planes.
  // Scene fog and the static offshore tint use separate uniforms.
  const mist=movingMist ? environment(scene,{},null) : null;
  let deliveryRingMesh=null;const rig6=crab(T,scene),catMesh=catRig(T,scene);const rig7=createRig(T,scene,{rigKey:'rig7',diagKey:'M7_BOAR'});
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
    residentRemove(entry.kind,entry.bytes);
    textures.delete(key);
  }
  let traffic=null;
  // M6-CROSS-STAGE-ROOT-CAUSE-HIGH: DEV opt-in port-hazard attribution
  // (hazardAttribution panel toggle, default off). Instance-scoped: dies with
  // the world (dispose clears), stops counting when tags stop flowing (>60
  // frames without a tag clears tags and freezes the ledger), resets on
  // re-activation. The runtime registers the ACTUAL sheet canvas + revision +
  // the game's per-tile tag; the REAL uploaded bytes are attributed at the
  // existing upload point. Estimated causes stay separate from actual
  // reason/bytes; per-reason matched/unmatched reconcile with uploadReasons.
  const hazardTags = new Map(); // canvas -> {tag, sheetRevision, prevOwnSig, prevRect}
  let hazardTagFrame = -1, hazardAttrActive = false;
  const hazardLedger = {
    updates: 0, updateBytes: 0, cold: 0, coldBytes: 0, resize: 0, resizeBytes: 0,
    reupload: 0, reuploadBytes: 0,
    matched: { updates: 0, updateBytes: 0, cold: 0, coldBytes: 0, resize: 0, resizeBytes: 0, reupload: 0, reuploadBytes: 0 },
    unmatched: { updates: 0, updateBytes: 0, cold: 0, coldBytes: 0, resize: 0, resizeBytes: 0, reupload: 0, reuploadBytes: 0 },
    firstPaint: 0, rectChangedEstimated: 0, wasted: 0, estimatedWastedBytes: 0,
    justified: 0, estimatedJustifiedBytes: 0, byHitSet: new Map(),
  };
  const HAZARD_HITSET_CAP = 32;
  function resetHazardLedger() {
    for (const key of Object.keys(hazardLedger)) {
      const v = hazardLedger[key];
      if (v instanceof Map) v.clear();
      else if (typeof v === 'number') hazardLedger[key] = 0;
      else if (v && typeof v === 'object') { for (const k of Object.keys(v)) v[k] = 0; }
    }
  }
  function registerHazardTag(canvas, entry) {
    if (hazardTags.size > 64) hazardTags.clear(); // bounded; clearing only produces unmatched rows (conservative)
    if (!hazardAttrActive) { hazardAttrActive = true; resetHazardLedger(); } // re-activation starts a clean window
    hazardTagFrame = frame;
    const prev = hazardTags.get(canvas);
    // fresh: the record was lost (bounded clear / >60-frame inactivity).
    // The sheet texture still holds the previous cast's texels, so the next
    // upload must be a FULL one — a partial keyed to the new bounds alone
    // would leave old-cast ghosts outside them.
    hazardTags.set(canvas, { ...entry, frame, fresh: !prev,
      lastDirty: prev?.lastDirty ?? entry.tag?.contentBounds ?? null,
      tr: prev?.tr ?? entry.tag?.tileRect ?? null,
      prevOwnSig: prev?.tag?.ownSig ?? null, prevRect: prev?.tag?.tileRect ?? null });
  }
  function attributeHazardUpload(image, revision, reason, bytes) {
    if (!hazardAttrActive) return; // toggle off / idle: 停計
    const entry = hazardTags.get(image);
    const tag = entry && entry.sheetRevision === revision ? entry : null;
    const bucket = tag ? hazardLedger.matched : hazardLedger.unmatched;
    bucket[reason] = (bucket[reason] || 0) + 1;
    bucket[reason + 'Bytes'] = (bucket[reason + 'Bytes'] || 0) + bytes;
    if (!tag) return; // unmatched → unattributed (conservative)
    const t = tag.tag;
    if (reason === 'update') {
      hazardLedger.updates++; hazardLedger.updateBytes += bytes;
      let row = null;
      if (hazardLedger.byHitSet.size < HAZARD_HITSET_CAP || hazardLedger.byHitSet.has(t.hitSetKey))
        row = hazardLedger.byHitSet.get(t.hitSetKey)
          || (hazardLedger.byHitSet.set(t.hitSetKey, { repaints: 0, updateBytes: 0, wasted: 0, estimatedWastedBytes: 0 }), hazardLedger.byHitSet.get(t.hitSetKey));
      const rectChanged = tag.prevRect && (tag.prevRect[0] !== t.tileRect[0] || tag.prevRect[1] !== t.tileRect[1]
        || tag.prevRect[2] !== t.tileRect[2] || tag.prevRect[3] !== t.tileRect[3]);
      const ownChanged = tag.prevOwnSig !== null && tag.prevOwnSig !== t.ownSig;
      const firstPaint = tag.prevOwnSig === null;
      // cause class: rectChanged/firstPaint are estimated causes (position is
      // not a GPU resize); wasted requires identical content inputs + no pulse.
      if (firstPaint) { hazardLedger.firstPaint++; }
      else if (rectChanged) { hazardLedger.rectChangedEstimated++; }
      else if (ownChanged || t.pulseDep) { hazardLedger.justified++; hazardLedger.estimatedJustifiedBytes += bytes; }
      else { hazardLedger.wasted++; hazardLedger.estimatedWastedBytes += bytes; if (row) { row.wasted++; row.estimatedWastedBytes = (row.estimatedWastedBytes || 0) + bytes; } }
    } else if (reason === 'cold') { hazardLedger.cold++; hazardLedger.coldBytes += bytes; }
    else if (reason === 'resize') { hazardLedger.resize++; hazardLedger.resizeBytes += bytes; }
    else if (reason === 'reupload') { hazardLedger.reupload++; hazardLedger.reuploadBytes += bytes; }
  }
  // M6-S2-RASTER-LOSSLESS-R1: DEV 'portsub' partial update for the rain-port
  // port-hazard sheet (isoCase 'portsub', default off; the panel config is
  // the single source game.js already reads). The sheet quad, canvas dims
  // and texel grid stay exactly formal — only the UPLOAD narrows to the
  // union of the previous and current painted-content bounds carried on the
  // hazard tag. Every texel is then either freshly repainted this revision
  // or alpha-0 margin, so the result is bit-identical to the formal full
  // upload while transferring fewer bytes. Any repaint gap (cast end, tag
  // loss, fallback) falls back to the formal full upload, so stale texels
  // from an older cast can never survive.
  const portSubScratch = document.createElement('canvas');
  const portSubCtx = portSubScratch.getContext('2d', { willReadFrequently: true });
  // S4 DEV only. Observe the actual local painter, after the original full
  // clear. Store bounds in sheet texels, independent of camera and shake.
  const bambooPaints = sceneryIsoGate ? new WeakMap() : null;
  let bambooSub = null;
  function paintBambooSheet(ctx, draw, owner, revision, kind) {
    if (!bambooPaints) return draw(ctx);
    const canvas=ctx.canvas, w=canvas.width, h=canvas.height;
    let x0=w, y0=h, x1=0, y1=0, known=!!owner && typeof ctx.getTransform==='function';
    const start=performance.now();
    const trace=new Proxy(ctx,{
      get(g,key) {
        if (key==='drawImage') return (...args)=>{
          if ((args.length!==5 && args.length!==9) || g.filter && g.filter!=='none' ||
              g.shadowBlur || g.shadowOffsetX || g.shadowOffsetY ||
              g.globalCompositeOperation!=='source-over') known=false;
          if (known) {
            const [x,y,dw,dh]=args.slice(-4);
            const {a,b,c,d,e,f}=g.getTransform();
            // Include all four transformed corners, including rotations and
            // reversed sweeps. Pad two texels for filtering and raster edges.
            for (const u of [x,x+dw]) for (const v of [y,y+dh]) {
              const X=a*u+c*v+e, Y=b*u+d*v+f;
              x0=Math.min(x0,Math.floor(X)-2); x1=Math.max(x1,Math.ceil(X)+2);
              y0=Math.min(y0,Math.floor(Y)-2); y1=Math.max(y1,Math.ceil(Y)+2);
            }
          }
          return g.drawImage(...args);
        };
        if (!['save','restore','translate','rotate','scale','globalAlpha'].includes(key)) known=false;
        return typeof g[key]==='function' ? g[key].bind(g) : g[key];
      },
      set(g,key,value) {
        if (key!=='globalAlpha') known=false;
        g[key]=value;
        return true;
      }
    });
    draw(trace);
    if (![x0,y0,x1,y1].every(Number.isFinite)) known=false;
    bambooPaints.set(canvas,known ? {owner,kind,revision,w,h,
      x0:Math.max(0,x0),y0:Math.max(0,y0),x1:Math.min(w,x1),y1:Math.min(h,y1),
      paintMs:performance.now()-start} : null);
  }

  function uploadBamboo(image,entry,kind,revision,reason) {
    const prev=entry.bambooPaint, next=bambooPaints?.get(image);
    entry.bambooPaint=null;
    if (!bambooSub || !next || next.kind!==kind || next.revision!==revision ||
        next.w!==entry.w || next.h!==entry.h || entry.map.image!==image ||
        !entry.map.flipY || entry.map.premultiplyAlpha || entry.map.generateMipmaps) return 0;
    bambooSub.paintMs+=next.paintMs;
    // Only a resident upload establishes history. A skipped paint, missing
    // record, owner change or new allocation must first re-anchor in full.
    entry.bambooPaint=next;
    if (reason!=='update' || !prev || prev.revision+1!==revision ||
        prev.owner!==next.owner || prev.kind!==kind || prev.w!==next.w || prev.h!==next.h) return 0;
    // An empty frame contributes no extent. Two empties use the original full upload.
    const x=Math.min(prev.x0,next.x0), y=Math.min(prev.y0,next.y0);
    const w=Math.max(prev.x1,next.x1)-x, bottom=Math.max(prev.y1,next.y1);
    const h=bottom-y, row=next.h-bottom;
    if (w<=0 || h<=0 || w*h*4>=entry.bytes) return 0;
    const tex=renderer.properties.get(entry.map)?.__webglTexture;
    if (!tex || gl.isContextLost()) return 0;
    const state=renderer.state, t=performance.now();
    try {
      state.bindTexture(gl.TEXTURE_2D,tex);
      state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
      state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
      state.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
      state.pixelStorei(gl.UNPACK_ALIGNMENT,4);
      state.pixelStorei(gl.UNPACK_ROW_LENGTH,0);
      // WebGL2 TexImageSource sub-rectangle, in flipped rows. No readback,
      // second canvas, resampling or UV change. Reset skips before Three.
      try {
        state.pixelStorei(gl.UNPACK_SKIP_PIXELS,x);
        state.pixelStorei(gl.UNPACK_SKIP_ROWS,row);
        gl.texSubImage2D(gl.TEXTURE_2D,0,x,row,w,h,gl.RGBA,gl.UNSIGNED_BYTE,image);
      } finally {
        state.pixelStorei(gl.UNPACK_SKIP_PIXELS,0);
        state.pixelStorei(gl.UNPACK_SKIP_ROWS,0);
      }
      const sent=performance.now();
      bambooSub.submitMs+=sent-t;
      const err=gl.getError();
      bambooSub.checkMs+=performance.now()-sent;
      if (err!==gl.NO_ERROR) throw new Error('bamboo subimage '+err);
      bambooSub[kind]++;
      bambooSub.saved+=entry.bytes-w*h*4;
      return w*h*4;
    } catch {
      bambooSub.errors++;
      entry.bambooPaint=null;
      return 0;
    }
  }

  function portSubUpload(image, entry) {
    try {
      if (entry.map.flipY !== true || entry.map.premultiplyAlpha === true) return 0;
      const rec = hazardTags.get(image);
      const tag = rec?.tag;
      const tr = tag?.tileRect, cb = tag?.contentBounds;
      if (!tr || !cb || !(tr[2] > 0) || !(tr[3] > 0)) return 0;
      if (rec.fresh) {
        // Lost record: the texture still holds an older cast's texels —
        // refresh everything and re-anchor before any partial is trusted.
        rec.fresh = false;
        rec.lastDirty = { x0: cb.x0, y0: cb.y0, x1: cb.x1, y1: cb.y1 };
        rec.tr = tr;
        return 0;
      }
      // The tile's world anchor moves with the camera (camera + view + shake
      // are all baked into tileRect): once it shifts, every texel maps to a
      // different world region and the accumulated union is invalid —
      // refresh everything and re-anchor (the formal full upload). Live
      // measurement: this fires on essentially every frame the camera or
      // storm shake moves, so portsub's saving only exists while the camera
      // is perfectly still.
      if (rec.tr && (rec.tr[0] !== tr[0] || rec.tr[1] !== tr[1] ||
          rec.tr[2] !== tr[2] || rec.tr[3] !== tr[3])) {
        rec.lastDirty = { x0: cb.x0, y0: cb.y0, x1: cb.x1, y1: cb.y1 };
        rec.tr = tr;
        return 0;
      }
      if (frame - (rec.frame ?? -Infinity) > 4) {
        // Repaint gap: the sheet may hold texels from an older cast outside
        // the current bounds — refresh everything and re-anchor the union.
        rec.lastDirty = { x0: cb.x0, y0: cb.y0, x1: cb.x1, y1: cb.y1 };
        rec.tr = tr;
        return 0;
      }
      const W = image.width, H = image.height;
      if (!(W > 0) || !(H > 0)) return 0;
      // Monotone world-space union: content that MOVED (e.g. an advancing
      // tide band) leaves a vacated region between the old and new bounds —
      // the union keeps re-uploading it (as the canvas's alpha-0) so no
      // stale band fragments survive.
      const last = rec.lastDirty;
      const union = last
        ? { x0: Math.min(last.x0, cb.x0), y0: Math.min(last.y0, cb.y0),
            x1: Math.max(last.x1, cb.x1), y1: Math.max(last.y1, cb.y1) }
        : { x0: cb.x0, y0: cb.y0, x1: cb.x1, y1: cb.y1 };
      // Pure dirty-rect computation shared with the GPU oracle.
      const rect = window.GAME_GEOMETRY?.portSubTexelRect?.(union, cb, tr, W, H);
      if (!rect) return 0;
      const { x0, sw, sh, y1 } = rect;
      const gl = renderer.getContext();
      const tex = renderer.properties.get(entry.map)?.__webglTexture;
      if (!tex) return 0;
      if (portSubScratch.width !== sw) portSubScratch.width = sw;
      if (portSubScratch.height !== sh) portSubScratch.height = sh;
      portSubCtx.setTransform(1, 0, 0, 1, 0, 0);
      portSubCtx.clearRect(0, 0, sw, sh);
      portSubCtx.drawImage(image, x0, y0, sw, sh, 0, 0, sw, sh);
      // Bind and set unpack state EXCLUSIVELY through renderer.state so
      // Three's texture-unit and pixelStorei caches stay consistent with the
      // real GL state (R2: the former raw getParameter(TEXTURE_2D)
      // capture/restore raised INVALID_ENUM and unbound the unit). Three
      // re-binds per draw and re-sets unpack state per upload, so no restore
      // is needed or performed.
      const state = renderer.state;
      state.bindTexture(gl.TEXTURE_2D, tex);
      state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); // matches texture.flipY
      state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      state.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      state.pixelStorei(gl.UNPACK_ALIGNMENT, 4); // RGBA rows are 4-byte aligned
      state.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
      state.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
      state.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
      // Canvas rows [y0,y1) live at GPU rows [H-y1,H-y0) under flipY upload.
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, H - y1, gl.RGBA, gl.UNSIGNED_BYTE, portSubScratch);
      // GL error gate: any failure voids the partial (the caller falls back
      // to the formal full upload) and is recorded for the acceptance gate.
      const err = gl.getError();
      if (err !== gl.NO_ERROR) {
        const sub = window.__PORT_HAZARD_SUB ||= { uploads: 0, bytes: 0, savedBytes: 0, lastTexels: null, glErrors: [] };
        if (sub.glErrors.length < 8) sub.glErrors.push({ frame, code: err });
        return 0;
      }
      rec.lastDirty = union;
      rec.tr = tr;
      const sub = window.__PORT_HAZARD_SUB ||= { uploads: 0, bytes: 0, savedBytes: 0, lastTexels: null, glErrors: [] };
      sub.uploads++; sub.bytes += sw * sh * 4;
      sub.savedBytes += Math.max(0, entry.bytes - sw * sh * 4);
      sub.lastTexels = [sw, sh];
      return sw * sh * 4; // bytes actually transferred
    } catch {
      // Any failure voids the partial; the caller performs the formal full
      // upload, so no saving is reported and the texture stays correct.
      return 0;
    }
  }
  let trafficStart=0,peakTextureBytes=0;
  const startup={};
  function transfer(kind) {return traffic[kind] ||= [0,0,0,0,0,0,0];}
  const profileKind=(kind,phase)=>phase && (kind==='skill-art' || kind==='spider_silk')?kind+'/'+phase:kind;
  let signSampler=null;
  // A large motion sheet need not be resident just to show a single pose.
  // Crop on CPU only on a cache miss, never read pixels from the WebGL canvas.
  const scratch=document.createElement('canvas');
  const raster=scratch.getContext('2d',{willReadFrequently:true});
  function compactFrame(image,w,h,cell,pack,half=false) {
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
    if (!cell && !half && crop.w===cw && crop.h===ch) return {data:image, uv:null, strips:null};
    if(crop.w!==cw || crop.h!==ch){
      data=new ImageData(crop.w,crop.h);
      for(let i=0;i<crop.h;i++){
        const at=((i+crop.y)*cw+crop.x)*4;
        data.data.set(pixels.data.subarray(at,at+crop.w*4),i*crop.w*4);
      }
    }
    return {data,uv:{u:(x+crop.x)/w,v:1-(y+crop.y+crop.h)/h,uw:crop.w/w,vh:crop.h/h}};
  }
  const lookup=layered && msaaOff ? makeFrameLookup(textures,textureInner) : null;
  const texCache=lookup ? null : new WeakMap();
  function texture(source, revision = 0, kind = 'preload',phase,box) {
    if(!texCacheOff && source && typeof source==='object'){
      if(lookup)return lookup(frame,source,revision,kind,phase,box);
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
    const sakuraCell=sakuraTouch&&w===640&&h===1280&&box?.uw===.5&&box?.vh===.25;
    const bossCell = kind==='boss' && typeof key==='string' && w*h>=1024*1024 &&
      box?.uw>0 && box.vh>0 && box.uw*box.vh<=.25;
    // Per-cell 2x4 grid cache for the 1536x2048 8-frame port-wave loop atlas
    // (1.50 MiB/cell instead of one atomic 12.00 MiB texture): prevents a 12 MiB
    // eviction blast from wiping boss/player frames while keeping simultaneous
    // waves isolated by cell index and 0 B/s upload when cells stay resident.
    let waveGridCell = null;
    if (kind==='port-wave' && typeof key==='string' && w===1536 && h===2048 &&
        box?.uw>0 && box.vh>0 && box.uw<=.5+1e-5 && box.vh<=.25+1e-5) {
      const col = box.u >= .5 - 1e-6 ? 1 : 0;
      const row = Math.min(3, Math.max(0, Math.floor((box.v + 1e-6) * 4)));
      const u0 = col * .5, v0 = row * .25;
      if (box.u >= u0 - 1e-5 && box.u + box.uw <= u0 + .5 + 1e-5 &&
          box.v >= v0 - 1e-5 && box.v + box.vh <= v0 + .25 + 1e-5) {
        waveGridCell = { u: u0, v: v0, uw: .5, vh: .25 };
      }
    }
    let playerCell=null;
    if(portTouch && spriteOpt && kind==='player' && revision===0 &&
       image instanceof HTMLImageElement && (w===5120 || w===6400) && h===640 &&
       box?.v===0 && box.vh===1 && box.uw===640/w && Number.isInteger(box.u*w/640) &&
       box.u>=0 && box.u+box.uw<=1){
      const left=Math.max(0,box.u*w-1), right=Math.min(w,box.u*w+641);
      playerCell={u:left/w,v:0,uw:(right-left)/w,vh:1};
    }
    const cell = playerCell || waveGridCell || ((bossCell || (sakuraCell && kind==='boss' && typeof key==='string') || (spriteOpt && subrectCropEligible(kind,box,w*h,revision))) ? box : null);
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

    const portPose=(sakuraCell && kind==='boss' && typeof key==='string')||portTouch&&bossCell&&key.includes('/ikari-umibozu/')&&box.uw===.5&&box.vh===.25;
    if(!full && !portPose && entry?.map.userData.strips){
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
      const staticSubrectEligibleNow = !cell && staticSubrectCropEligible(kind,box,staticSource,w*h,revision);
      const staticSubrectCrop = spriteOpt && staticSubrectEligibleNow;
      // R1 proof counters: eligible creations under the mode actually in
      // effect when this entry was created (boss/player pre-existing
      // clauses are not counted as extended; gem cells count via cell).
      if (cropEligibleNow || staticSubrectEligibleNow || subrectCropEligible(kind,box,w*h,revision)) {
        spriteCropEligibleCreations++;
        if (extendedCrop || staticSubrectCrop || cell) spriteCropExtendedCreations++;
      }
      if (!image?.rig6 && !image?.rig8 && !image?.rig7 && (half || cell || compactArt || extendedCrop || staticSubrectCrop)) {
        const cut=compactFrame(image,uw,uh,cell,portPose || (touchDevice && full && (compactArt || extendedCrop)),half);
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
      residentAdd(entry.kind,entry.bytes);
      if(traffic)peakTextureBytes=Math.max(peakTextureBytes,textureBytes);
    }
    entry.seen = frame;
    if(entry.kind.startsWith('warm/') && !kind.startsWith('warm/')){residentRemove(entry.kind,entry.bytes);entry.kind=profileKind(kind,phase);residentAdd(entry.kind,entry.bytes);}
    if(kind==='sakura-sign'||kind==='bamboo-sign') signSampler={w:entry.w,h:entry.h,minFilter:entry.map.minFilter,magFilter:entry.map.magFilter,generateMipmaps:entry.map.generateMipmaps===true,linear:entry.map.minFilter===T.LinearFilter&&entry.map.magFilter===T.LinearFilter};
    if (entry.revision !== revision) {
      entry.revision = revision;
      const start = performance.now();
      // M6-S2-RASTER-LOSSLESS-R1: DEV portsub partial upload (default off) —
      // narrows the transferred bytes to the painted-content union while the
      // resident texture and its texels stay exactly formal. 0 = full path.
      const rainSubBytes = kind === 'port-hazard' && reason === 'update' &&
        window.PORT_PERF?.config?.isoCase === 'portsub'
        ? portSubUpload(image, entry) : 0;
      // Both DEV lanes share the existing partial-transfer ledger.
      const portSubBytes = rainSubBytes || ((bambooSub || entry.bambooPaint) &&
        (kind==='bambooCut' || kind==='bambooShoots') ? uploadBamboo(image,entry,kind,revision,reason) : 0);
      if (!portSubBytes) {
        entry.map.needsUpdate = true;
        renderer.initTexture(entry.map);
      }
      const ms = performance.now()-start;
      const bytes = portSubBytes || entry.bytes;
      uploaded++;
      totalUploads++;
      // M6-CROSS-STAGE-ROOT-CAUSE-HIGH: attribute the REAL bytes at the
      // existing upload point (port-hazard only; no-op when no tags flow).
      if (kind === 'port-hazard') attributeHazardUpload(image, revision, reason, bytes);
      const ledger=uploadReasons[profileKind(kind,phase)] ||= {};
      ledger[reason]=(ledger[reason]||0)+bytes;
      uploadBytes += bytes;
      lifetimeUploadBytes += bytes;
      if(traffic){
        const t=transfer(profileKind(kind,phase));t[0]+=bytes;t[5]+=Math.round(ms*1000);t[6]++;
      }
      uploadByKind[kind]=(uploadByKind[kind]||0)+bytes;
      if ((revision === 0 || ms > 8) && uploadEvents.length < 512)
        uploadEvents.push({frame,at:start,kind,source:image.src || 'raster',bytes,ms});
      // M6-S2-PORTSUB-R2: a full (non-update) upload refreshes every texel —
      // re-anchor the portsub union to the current bounds so the next partial
      // isn't degraded by a stale larger union.
      if (kind === 'port-hazard' && reason !== 'update') {
        const rec = hazardTags.get(image);
        if (rec) {
          rec.lastDirty = rec.tag?.contentBounds ?? rec.lastDirty;
          rec.tr = rec.tag?.tileRect ?? rec.tr;
          rec.fresh = false;
        }
      }
    }
    entry.map.userData._texKey=key;
    return entry.map;
  }

  const warmMeshes=[];
  async function preload() {
    // Limit upload work in each menu frame. The source pose and normalized crops are shared.
    // Compile the same material variants while loading. Retain the linked programs
    // until the first world render acquires them, including on a restored context.
    mist?.makeMist();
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
        if(name==='ground' && !portTouch)texture(image,0,'preload');
      }
    } finally {
      for(const mesh of warmMeshes)mesh.visible=false;
      batch.mesh.visible=false;
    }
    startup.preloadMs=performance.now()-preloadAt;
    return replacements.get('ground');
  }

  function sceneryStripsFor(image, step=48, gap=16, cache=stripQuadsCache) {
    if (!(image instanceof HTMLImageElement) || !image.naturalWidth || !image.naturalHeight) return null;
    if (cache.has(image)) return cache.get(image);
    const w=image.naturalWidth, h=image.naturalHeight;
    if (w*h>2048*2048) { cache.set(image,null); return null; }
    if (scratch.width!==w) scratch.width=w;
    if (scratch.height!==h) scratch.height=h;
    raster.clearRect(0,0,w,h);
    raster.drawImage(image,0,0,w,h);
    const res=sceneryStripQuads(raster.getImageData(0,0,w,h).data,w,h,step,gap);
    cache.set(image,res);
    return res;
  }
  const sceneryGroveStripsFor = image => sceneryStripsFor(image, 128, 32, groveStripQuadsCache);
  function sceneryStripGeometry(image) {
    if (!groveBatching) return plane;
    if (stripGeos.has(image)) return stripGeos.get(image);
    const res=sceneryStripsFor(image);
    if (!res) { stripGeos.set(image,plane); return plane; }
    const q=res.quads, n=q.length;
    const pos=new Float32Array(n*12), norm=new Float32Array(n*12), uv=new Float32Array(n*8);
    const idx=new Uint16Array(n*6);
    for (let i=0; i<n; i++) {
      const {x0,x1,y0,y1,u0,u1,v0,v1}=q[i];
      const p=i*12, t=i*8, k=i*6, v=i*4;
      pos[p]=x0; pos[p+1]=y0; pos[p+2]=0;
      pos[p+3]=x1; pos[p+4]=y0; pos[p+5]=0;
      pos[p+6]=x0; pos[p+7]=y1; pos[p+8]=0;
      pos[p+9]=x1; pos[p+10]=y1; pos[p+11]=0;
      norm[p+2]=1; norm[p+5]=1; norm[p+8]=1; norm[p+11]=1;
      uv[t]=u0; uv[t+1]=v0; uv[t+2]=u1; uv[t+3]=v0;
      uv[t+4]=u0; uv[t+5]=v1; uv[t+6]=u1; uv[t+7]=v1;
      idx[k]=v; idx[k+1]=v+1; idx[k+2]=v+2;
      idx[k+3]=v+1; idx[k+4]=v+3; idx[k+5]=v+2;
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.BufferAttribute(pos,3));
    geo.setAttribute('normal',new T.BufferAttribute(norm,3));
    geo.setAttribute('uv',new T.BufferAttribute(uv,2));
    geo.setIndex(new T.BufferAttribute(idx,1));
    geo.computeBoundingSphere();
    geo.userData.stripQuads=q;
    stripGeos.set(image,geo);
    ownedStripGeos.add(geo);
    return geo;
  }
  const FULL_STRIP_QUAD=Object.freeze([Object.freeze({x0:-.5,x1:.5,y0:-.5,y1:.5,u0:0,u1:1,v0:0,v1:1})]);
  const SUN_LEN=Math.hypot(380,700,230);
  const SUN_DOT_N=Math.max(0,K*(700/SUN_LEN)+C*(230/SUN_LEN));
  const INV_PI=1/Math.PI;
  const smoothstep01=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
  function prepareGroveLight() {
    const hemiW=0.5*K+0.5;
    const skyI=sky.intensity, sunI=sun.intensity;
    const baseR=(sky.groundColor.r*(1-hemiW)+sky.color.r*hemiW)*skyI + SUN_DOT_N*sun.color.r*sunI;
    const baseG=(sky.groundColor.g*(1-hemiW)+sky.color.g*hemiW)*skyI + SUN_DOT_N*sun.color.g*sunI;
    const baseB=(sky.groundColor.b*(1-hemiW)+sky.color.b*hemiW)*skyI + SUN_DOT_N*sun.color.b*sunI;
    const pts=[];
    for (const pl of [courier,...lamps]) {
      if (pl.intensity>0 && pl.distance>0)
        pts.push({x:pl.position.x,y:pl.position.y,z:pl.position.z,d:pl.distance,d2:pl.distance*pl.distance,
          r:pl.color.r*pl.intensity,g:pl.color.g*pl.intensity,b:pl.color.b*pl.intensity});
    }
    return {baseR,baseG,baseB,pts};
  }
  function ensureGroveBatch(batch) {
    if (!batch.mul) {
      batch.mul = new T.InstancedBufferAttribute(new Float32Array(batch.capacity*3),3).setUsage(T.DynamicDrawUsage);
      batch.add = new T.InstancedBufferAttribute(new Float32Array(batch.capacity*3),3).setUsage(T.DynamicDrawUsage);
      batch.mesh.geometry.setAttribute('groveMul',batch.mul);
      batch.mesh.geometry.setAttribute('groveAdd',batch.add);
    }
    if (!batch.groveMaterial) {
      batch.groveMaterial = spriteMaterial(empty,lighting,wet,spriteAir(),false,true,batch.maps).material;
    }
    batch.hasGrove = true;
    if (!spriteShaderIso) batch.mesh.material = batch.groveMaterial;
  }
  function writeGrove(batch, row, startIndex, slot, meta, candidate, groveLight) {
    ensureGroveBatch(batch);
    const strips=sceneryGroveStripsFor(row.image)?.quads || FULL_STRIP_QUAD;
    const dw=row.box.dw, dh=row.box.dh;
    const cx0=row.x, cy0=dh*C/2+FLOOR_CLEARANCE, cz0=row.z-dh*K/2+FLOOR_CLEARANCE*C/K;
    const cam=meta.camera;
    let tintR=1, tintG=1, tintB=1, haze=0;
    if (candidate&Candidate.layers) {
      const cue=sceneDepthCue(row.z,cam.z,cam.height);
      tintR=cue.tint[0]; tintG=cue.tint[1]; tintB=cue.tint[2]; haze=cue.haze;
    }
    const keepHaze=1-haze;
    const str=air.strength.value, useAir=str.x>0;
    const guard=useAir ? depthProtection(row.x,row.z,meta.playerX,meta.playerZ,meta.bossX??meta.playerX,meta.bossZ??meta.playerZ) : 0;
    if (useAir && meta.depthProfile!=='off') {
      meta.spaceStats.protected+=+(guard===0); meta.spaceStats.atmospheric+=+(guard>0);
    }
    const invCamH=K/Math.max(1,cam.height), invCamW=1/Math.max(1,cam.width);
    const bandX=air.band.value.x, bandY=air.band.value.y;
    const airTR=air.tint.value.x, airTG=air.tint.value.y, airTB=air.tint.value.z;
    const pts=groveLight.pts, hasPts=pts.length>0;
    const matArr=batch.mesh.instanceMatrix.array, uvArr=batch.uv.array,
      styleArr=batch.style.array, stampArr=batch.mesh.geometry.attributes.atlasRect.array,
      mulArr=batch.mul.array, addArr=batch.add.array;
    let i=startIndex;
    for (const s of strips) {
      const sx=s.x1-s.x0, sy=s.y1-s.y0, mx=(s.x0+s.x1)*.5, my=(s.y0+s.y1)*.5;
      const qx=cx0+dw*mx, qy=cy0+dh*C*my, qz=cz0-dh*K*my;
      let irrR=groveLight.baseR, irrG=groveLight.baseG, irrB=groveLight.baseB;
      if (hasPts) {
        for (let pi=0; pi<pts.length; pi++) {
          const pl=pts[pi];
          const dx=pl.x-qx, dy=pl.y-qy, dz=pl.z-qz;
          const d2=dx*dx+dy*dy+dz*dz;
          if (d2>=pl.d2) continue;
          const d=Math.sqrt(d2);
          const dotNL=(K*dy+C*dz)/Math.max(d,1e-4);
          if (dotNL<=0) continue;
          const r=d/pl.d, r4=r*r*r*r, fall=Math.max(0,1-r4);
          const atten=(fall*fall)/Math.max(d2,0.01)*dotNL;
          irrR+=pl.r*atten; irrG+=pl.g*atten; irrB+=pl.b*atten;
        }
      }
      const litR=irrR*INV_PI, litG=irrG*INV_PI, litB=irrB*INV_PI;
      let mulR=tintR*keepHaze*litR, mulG=tintG*keepHaze*litG, mulB=tintB*keepHaze*litB;
      let addR=.25*haze*litR, addG=.33*haze*litG, addB=.40*haze*litB;
      if (useAir) {
        const depth=(qz-cam.z)*invCamH;
        const far=smoothstep01(bandX,bandY,-depth);
        const near=smoothstep01(.24,.54,depth);
        const edge=smoothstep01(.32,.53,Math.abs(qx-cam.x)*invCamW);
        const veil=str.x*far*guard;
        const dim=1-guard*(str.y*near+str.z*edge*(.25+.75*near))*(1-far);
        const keep=(1-veil)*dim, vt=veil*dim;
        mulR*=keep; mulG*=keep; mulB*=keep;
        addR=addR*keep+airTR*vt; addG=addG*keep+airTG*vt; addB=addB*keep+airTB*vt;
      }
      const o=i*16;
      matArr[o]=dw*sx; matArr[o+1]=0; matArr[o+2]=0; matArr[o+3]=0;
      matArr[o+4]=0; matArr[o+5]=dh*C*sy; matArr[o+6]=-dh*K*sy; matArr[o+7]=0;
      matArr[o+8]=0; matArr[o+9]=K; matArr[o+10]=C; matArr[o+11]=0;
      matArr[o+12]=qx; matArr[o+13]=qy; matArr[o+14]=qz; matArr[o+15]=1;
      const uo=i*4;
      uvArr[uo]=s.u0; uvArr[uo+1]=s.v0; uvArr[uo+2]=s.u1-s.u0; uvArr[uo+3]=s.v1-s.v0;
      stampArr[uo]=slot; stampArr[uo+1]=1; stampArr[uo+2]=1; stampArr[uo+3]=0;
      const so=i*3;
      styleArr[so]=row.alpha; styleArr[so+1]=0; styleArr[so+2]=-1;
      mulArr[so]=mulR; mulArr[so+1]=mulG; mulArr[so+2]=mulB;
      addArr[so]=addR; addArr[so+1]=addG; addArr[so+2]=addB;
      i++;
    }
    const entry=placement[row.kind] ||= {count:0,minY:Infinity,maxCorrection:0,mirrored:0};
    entry.count++; entry.minY=Math.min(entry.minY,FLOOR_CLEARANCE);
    return strips.length;
  }

  function putSolid(row,candidate,meta,skipMain=false) {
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
        const solidGeo = row.kind==='scenery' ? sceneryStripGeometry(row.image) : plane;
        mesh = new T.Mesh(solidGeo,new T.MeshLambertMaterial({map,alphaTest:row.kind==='terrain'?0:.12,side:T.DoubleSide}));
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
        if (row.kind==='scenery' && c2HazeOn) mesh.material.userData.c2HazeAfter = true;
        if (row.kind==='scenery' && c2ProtectOn) mesh.material.userData.c2ProtectFlat = true;
        if (row.kind==='scenery' && c2FrontOn) { mesh.material.side = T.FrontSide; mesh.material.shadowSide = T.DoubleSide; }
        if (row.kind==='scenery' && groveBatching) {
          mesh.material.userData.c2HazeAfter = true;
          mesh.material.userData.c2ProtectFlat = true;
          if (row.box.dw > 0 && row.box.dh > 0) {
            mesh.material.side = T.FrontSide;
            mesh.material.shadowSide = T.DoubleSide;
          }
          if (meta.stage === 'bamboo-maze') mesh.receiveShadow = false;
        }
        mesh.position.y+=FLOOR_CLEARANCE;
        mesh.position.z+=FLOOR_CLEARANCE*C/K;
      }
      entry = {mesh,image:row.image,seen:frame,baseGeometry:mesh.geometry,baseMaterial:mesh.material,lastKind:row.kind};
      mesh.userData.solidEntry=entry;
      solids.set(row.key,entry);
    } else meshTexture(entry,row);
    entry.seen = frame;
    entry.lastKind = row.kind; // per-frame kind at the real putSolid point
    const mesh = entry.mesh;
    mesh.visible = true;
    // M6-S4-SCENERY-PROOF: scenery isolation applies per-frame at the real
    // row.kind point; shadow off/restore here (castShadow is only written
    // here, and the shadowKey below then uses the effective casters), solid
    // visibility in the seen-frame cleanup (the authority for visible).
    if (sceneryIsoGate && row.kind==='scenery') {
      sceneryIso.scenerySeen++;
      if (sceneryIso.shadow) { if (mesh.castShadow) { mesh.castShadow=false; sceneryIso.castersOff++; } }
      else if (!mesh.castShadow) mesh.castShadow = true;
    }
    const base=entry.baseMaterial;
    mesh.geometry=entry.baseGeometry;mesh.material=base;
    if (!skipMain) {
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
          base.color.setRGB(cue.tint[0],cue.tint[1],cue.tint[2]);base.userData.depthHaze.value=cue.haze;
        }else{base.color.setRGB(1,1,1);base.userData.depthHaze.value=0;}
        if(meta.depthProfile!=='off'){
          const guard=depthProtection(row.x,row.z,meta.playerX,meta.playerZ,meta.bossX??meta.playerX,meta.bossZ??meta.playerZ);
          meta.spaceStats.protected+=+(guard===0);meta.spaceStats.atmospheric+=+(guard>0);
        }
      }
      base.transparent=row.kind!=='terrain';base.depthWrite=row.kind==='terrain';base.forceSinglePass=true;
    }
    return mesh;
  }
  function meshTexture(entry,row) {
    const map=texture(row.image,row.revision,row.kind,row.phase);
    if(entry.baseMaterial.map!==map){
      if(row.kind==='terrain'&&row.box?.u!=null){map.offset.set(row.box.u,1-row.box.v-row.box.vh);map.repeat.set(row.box.uw,row.box.vh);}
      entry.baseMaterial.map=map;
    }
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
    const lampsList=meta.lamps;
    for (let li=0; li<lampsList.length; li++) {
      const lamp=lampsList[li], dx=row.x-lamp.x, dz=row.z-lamp.z;
      const d=Math.sqrt(dx*dx+dz*dz);
      if (d<320) warmth+=1-d/320;
    }
    const pdx=row.x-meta.playerX, pdz=row.z-meta.playerZ, pd=Math.sqrt(pdx*pdx+pdz*pdz);
    if (pd<285) warmth+=.25*meta.oil*(1-pd/285);
    return warmth>1?1:warmth;
  }
  function copyMatrix(matArr, idx, m) {
    const o=idx*16;
    matArr[o]=m[0]; matArr[o+1]=m[1]; matArr[o+2]=m[2]; matArr[o+3]=m[3];
    matArr[o+4]=m[4]; matArr[o+5]=m[5]; matArr[o+6]=m[6]; matArr[o+7]=m[7];
    matArr[o+8]=m[8]; matArr[o+9]=m[9]; matArr[o+10]=m[10]; matArr[o+11]=m[11];
    matArr[o+12]=m[12]; matArr[o+13]=m[13]; matArr[o+14]=m[14]; matArr[o+15]=m[15];
  }
  function write(batch, row, i, slot, meta, lit) {
    const p=subSeg?placementFor(row):placementForInner(row);
    if (sampledSprites && row.alpha>0 &&
        !spriteOutsideView(p.x,p.y,p.z,p.bxX,p.bxY,p.bxZ,p.byX,p.byY,p.byZ,meta.camera))
      sampledSprites.visibleSprites++;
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
    // setXYZW/setXYZ/setXY, without per-instance method-call or array overhead).
    const matArr=batch.mesh.instanceMatrix.array, uvArr=batch.uv.array,
      styleArr=batch.style.array, stampArr=stamps.array,
      hazeArr=batch.haze?.array, m=matrix.elements;
    if(strips){
      const warmth=lit?(subSeg?lightAt(row,meta):lightAtInner(row,meta)):-1;
      const flipX=Math.sign(p.uw),flipY=Math.sign(p.vh);
      const blendFlag=stampBlend(row), white=row.white||0, alpha=row.alpha;
      let haze=0;
      if(hazeArr && air.strength.value.x>0 && sakuraSceneryKinds.has(row.kind)){
        const cam=meta.camera;
        const depth=(cam.z-row.z)*K/Math.max(1,cam.height);
        const {x:start,y:end}=air.band.value;
        const t=Math.max(0,Math.min(1,(depth-start)/(end-start)));
        const guard=depthProtection(row.x,row.z,meta.playerX,meta.playerZ,meta.bossX??meta.playerX,meta.bossZ??meta.playerZ);
        haze=air.strength.value.x*t*t*(3-2*t)*guard;
        meta.spaceStats.protected+=+(guard===0);
        meta.spaceStats.atmospheric+=+(guard>0);
      }
      for(let si=0;si<strips.length;si++){
        const s=strips[si], dx=s.cx*flipX, dy=s.cy*flipY;
        m[0]=p.bxX*s.sx;m[1]=p.bxY*s.sx;m[2]=p.bxZ*s.sx;
        m[4]=p.byX*s.sy;m[5]=p.byY*s.sy;m[6]=p.byZ*s.sy;
        m[12]=p.x+p.bxX*dx+p.byX*dy;
        m[13]=p.y+p.bxY*dx+p.byY*dy;
        m[14]=p.z+p.bxZ*dx+p.byZ*dy;
        copyMatrix(matArr,i,m);
        const u4=i*4, s3=i*3;
        uvArr[u4]=s.u+(flipX<0?s.uw:0); uvArr[u4+1]=s.v+(flipY<0?s.vh:0); uvArr[u4+2]=s.uw*flipX; uvArr[u4+3]=s.vh*flipY;
        styleArr[s3]=alpha; styleArr[s3+1]=white; styleArr[s3+2]=warmth;
        if(hazeArr)hazeArr[i]=haze;
        stampArr[u4]=slot; stampArr[u4+1]=blendFlag; stampArr[u4+2]=0; i++;
      }
      return;
    }
    if(window){
      windowUV(p,window);
      // Clip the projected plane along each axis to the cropped texture's
      // [0,1] UV domain without expanding beyond the caller's subrect box.
      const tu0=-p.u/p.uw, tu1=(1-p.u)/p.uw;
      const u0=Math.max(0,Math.min(tu0,tu1)), u1=Math.min(1,Math.max(tu0,tu1));
      const tv0=-p.v/p.vh, tv1=(1-p.v)/p.vh;
      const v0=Math.max(0,Math.min(tv0,tv1)), v1=Math.min(1,Math.max(tv0,tv1));
      const sw=Math.max(0,u1-u0), sh=Math.max(0,v1-v0);
      if(sw<.999999 || sh<.999999){
        center.addScaledVector(bx,(u0+u1)*.5-.5).addScaledVector(by,(v0+v1)*.5-.5);
        matrix.makeBasis(bx.multiplyScalar(sw),by.multiplyScalar(sh),normal).setPosition(center);
        p.u+=p.uw*u0; p.v+=p.vh*v0;
        p.uw*=sw; p.vh*=sh;
      }
    }
    copyMatrix(matArr,i,m);
    const u4=i*4;
    if(batch.ember){
      stampArr[u4]=row.box.sway; stampArr[u4+1]=row.box.rise; stampArr[u4+2]=row.box.radius; stampArr[u4+3]=row.alpha;
      return;
    }
    uvArr[u4]=p.u; uvArr[u4+1]=p.v; uvArr[u4+2]=p.uw; uvArr[u4+3]=p.vh;
    const reef=wet&&row.kind==='port-coast-rock';
    const reefMist=reef&&wet.mist.value?rainPortReefMist(row.x,row.z,meta.portBank,
      meta.playerX,meta.playerZ,meta.bossX??meta.playerX,meta.bossZ??meta.playerZ):0;
    const warmth=reef?(wet.night.value?(row.portHighReef?-3:-2):-4):(row.kind==='port-shore-splash'&&row.mutedSplash?-5:(lit?(subSeg?lightAt(row,meta):lightAtInner(row,meta)):-1));
    const alpha=row.kind==='lantern-glow'&&(meta.candidateMask&Candidate.motion)?row.alpha*lanternPulse(meta.ambientTime,row.x,row.z):row.alpha;
    const s3=i*3;
    styleArr[s3]=alpha; styleArr[s3+1]=reef?reefMist:row.white||0; styleArr[s3+2]=warmth;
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
    stampArr[u4]=slot; stampArr[u4+1]=stampBlend(row); stampArr[u4+2]=0;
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
  function stageAttr(attr, range, count) {
    range.count = count*attr.itemSize;
    attr.clearUpdateRanges();
    attr.updateRanges.push(range);
    attr.needsUpdate = true;
  }
  function nextBatch(index, needed = 32, ember=false) {
    let batch = batches[index];
    if (!batch || needed > batch.capacity) {
      const capacity = Math.min(CAPACITY, 2 ** Math.ceil(Math.log2(Math.max(32, needed))));
      const airNow = spriteAir();
      const {material,maps} = batch || spriteMaterial(empty,lighting,wet,airNow,false,false);
      const groveMaterial = batch?.groveMaterial || null;
      if (batch) {
        batch.mesh.removeFromParent();
        batch.mesh.geometry.dispose();
        batch.mesh.dispose();
      }
      const mesh = makeBatch(scene,plane,material,capacity,true);
      allocatedSlots += capacity;
      const uv = new T.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage);
      const style = new T.InstancedBufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage);
      const haze = airNow ? new T.InstancedBufferAttribute(new Float32Array(capacity),1).setUsage(T.DynamicDrawUsage) : null;
      mesh.geometry.setAttribute('spriteUV',uv);
      mesh.geometry.setAttribute('spriteStyle',style);
      if(haze)mesh.geometry.setAttribute('spriteHaze',haze);
      batch = {mesh,material,groveMaterial,uv,style,haze,mul:null,add:null,hasGrove:false,maps,capacity,sources:[],count:0,
        rUv:{start:0,count:0},rStyle:{start:0,count:0},rHaze:{start:0,count:0},rMul:{start:0,count:0},rAdd:{start:0,count:0}};
      batches[index] = batch;
    }
    batch.count = 0;
    batch.ember=ember;
    batch.hasGrove=false;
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
    stageAttr(batch.uv, batch.rUv, batch.count);
    stageAttr(batch.style, batch.rStyle, batch.count);
    if (batch.haze) stageAttr(batch.haze, batch.rHaze, batch.count);
    if (batch.hasGrove) {
      stageAttr(batch.mul, batch.rMul, batch.count);
      stageAttr(batch.add, batch.rAdd, batch.count);
    }
    bufferBytes += batch.count*(batch.haze?32:batch.hasGrove?52:28);
  }
  function removeBatch(batch) {
    batch.mesh.material=batch.material;
    batch.groveMaterial?.dispose();
    remove(batch.mesh);
  }
  function remove(mesh) {
    mesh.removeFromParent();
    const solid=mesh.userData.solidEntry;
    if(solid){
      if(solid.baseGeometry&&solid.baseGeometry!==plane&&!ownedStripGeos.has(solid.baseGeometry))solid.baseGeometry.dispose();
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
  function stampBlend(row) {
    const flag=row.blend==='lighter'?0:1;
    if(row.phase!=='jade5')return flag;
    return flag+2;
  }
  const keepOracle=!globalThis.M7 || globalThis.DEV_MODE?.isDevMode?.(globalThis.location);
  let lastOracle = null, oracleAmbientFreeze = null, oracleSuppressShadowRefresh = false, oracleReverseShadowOrder = false;
  function readCanvasPixels() {
    const w = canvas.width, h = canvas.height;
    const buf = new Uint8Array(w * h * 4);
    renderer.setRenderTarget(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.finish();
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    return { w, h, buf };
  }
  function diffPixels(a, b) {
    let diffPx = 0, maxDelta = 0;
    const hits = [];
    const n = Math.min(a.buf.length, b.buf.length);
    for (let i = 0, p = 0; i < n; i += 4, p++) {
      let d = 0;
      for (let c = 0; c < 4; c++) d = Math.max(d, Math.abs(a.buf[i+c] - b.buf[i+c]));
      if (d) {
        diffPx++;
        if (d > maxDelta) maxDelta = d;
        if (hits.length < 8) hits.push({ x: p % a.w, y: Math.floor(p / a.w), d,
          a: [a.buf[i], a.buf[i+1], a.buf[i+2], a.buf[i+3]],
          b: [b.buf[i], b.buf[i+1], b.buf[i+2], b.buf[i+3]] });
      }
    }
    let minX = a.w, maxX = -1, minY = a.h, maxY = -1;
    for (let i = 0, p = 0; i < n; i += 4, p++) {
      let d = 0;
      for (let c = 0; c < 4; c++) d = Math.max(d, Math.abs(a.buf[i+c] - b.buf[i+c]));
      if (!d) continue;
      const x = p % a.w, y = Math.floor(p / a.w);
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    return { diffPx, maxDelta, w: a.w, h: a.h, hits, bounds: diffPx ? { minX, maxX, minY, maxY } : null };
  }
  function render(view, physicalWidth, physicalHeight, renderCase=null, isoCase=null) {
    if (gl.isContextLost()) throw new Error('WebGL context lost');
    bambooSub=sceneryIsoGate && isoCase==='bamboosub'
      ? {bambooCut:0,bambooShoots:0,saved:0,errors:0,paintMs:0,submitMs:0,checkMs:0} : null;
    if(keepOracle) lastOracle = { view, physicalWidth, physicalHeight, renderCase, isoCase };
    frame++;catMesh.hide();
    for(let i=0;i<view.count;i++){
      const row=view.rows[i];
      if(row.kind!=='boss'||!(row.image?.rig7||row.image?.rig6||row.image?.rig8))continue;
      const active=textures.get(textureKey(row.image));
      if(active)active.seen=frame;
    }
    // 驗收修正 (ROOT-CAUSE-HIGH): toggle off / idle → 清標籤並停計（帳本保留
    // 供匯出；>60 幀無新 tag 視為 off，attributeHazardUpload 即不再計數）。
    if (hazardTags.size && frame - hazardTagFrame > 60) { hazardTags.clear(); hazardAttrActive = false; }
    allocatedSlots = uploaded = uploadBytes = bufferBytes = instanceCount = 0;placement={};uploadByKind={};
    sceneryIso.castersOff=0;sceneryIso.meshesHidden=0;sceneryIso.scenerySeen=0; // M6-S4-SCENERY-PROOF per-frame recount
    spriteOptMode = typeof window === 'undefined' || window.PORT_PERF?.config?.spriteOpt !== 'original'
      ? 'optimized' : 'original';
    // M5-51 logic-only control (perf panel only): the presentation is empty
    // and no GL draw happens; counters stay zero so the run proves itself.
    if (isoCase==='logic') return {prepareMs:0,submitMs:0,calls:0,triangles:0,batches:0,instances:0,
      bufferBytes:0,allocatedSlots:0,uploaded:0,uploadBytes:0,uploadByKind:{},totalUploads,uploadReasons,
      textureFirstCreations,textureSwitchCreations,textureCreations,textureRequests,spriteCropEligibleCreations,spriteCropExtendedCreations,textureCount:textures.size,
      textureBytes,textureBudget,textureEvictions,reuploads,reuploadBytes,gpuOpt:gpuOptEnabled,reuploadByKind,evictionBytesByKind,
      renderCase,isoCase,logicOnly:true,culledSolids:0,spriteOpt:spriteOptMode,
      mistLayers:0,shadowRefresh:false,shadowWouldRefresh:false,
      spriteCoverage:0,spritesDrawn:false,sortSkipped:false,bufferFrozen:false,floorTarget:null,floorBytes:0,floorCalls:0,
      solids:solids.size,shadowMap:!!sun.shadow.map,placement:{},visualStyle:styleId,visualMask:0,candidateMask:0,spaceMask:0,depthProfile:'off'};
    const start = performance.now(), meta = view.meta, cam = meta.camera;
    const sample = critical?.current;
    if (sample) {
      sample.tick=view.tick; sample.worldFrame=frame; sample.prepareStart=start;
      sample.x=cam.x; sample.z=cam.z; sample.width=cam.width; sample.height=cam.height;
      sample.objects=view.count;
    }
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
    const v1MistOff = worldMist.forStage(meta.stage);
    const sakuraStage=meta.stage==='sakura-pass'&&sakuraReview===true;
    const sakura=sakuraStage?meta.sakura:null;
    const sakuraMist=sakura?.mist===true;
    meta.spaceStats={atmospheric:0,protected:0};
    meta.candidateMask=candidate;
    meta.ambientTime=oracleAmbientFreeze??performance.now()/1000;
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
      // M6-AWAY-PERF-PREP B1: DEV S2 same-run isolation arm — terrain wet/
      // water/night/mist shader uniforms off for this frame only (runtime
      // gate restricts isoCase to the exact v06 LAN perf entry). Lamp and
      // bank uniforms stay untouched; formal path (isoCase null) unchanged.
      if(isoCase==='portterrain'){wet.strength.value=0;wet.water.value=0;wet.night.value=0;wet.mist.value=0;}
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
    if (mist && !mist.mistLayers.length) mist.makeMist();
    let actualMistMode='off', visibleMistLayers=0;
    if (mist) for (const [i,layer] of mist.mistLayers.entries()) {
      // M5-51 mist isolation: hide the 3 mist planes only (scene.fog stays).
      layer.visible = isoCase==='mist' ? false : sakuraStage ? sakuraMist && meta.fog > 0 : meta.fog > 0;
      if (v1MistOff) layer.visible = false;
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
    if (sample) sample.sortStart=performance.now();
    ordered.length = 0;
    if(passes && !isoCase && !renderCase)orderPasses(view,passes,ordered);
    else {
      for (let i=0;i<view.count;i++) ordered.push(view.rows[i]);
      if (isoCase!=='sort') ordered.sort(order);
    }
    if (sample) sample.sortEnd=performance.now();
    if (segSample) { const t=performance.now(); segSort=t-segT; segT=t; }
    // A painted portrait ends a draw batch. Count an upper bound
    // on its instances so a one-sprite draw need not allocate 2,048 matrix/UV slots.
    const fastScenery = groveBatching && !isoCase && !c1aOn && !c1bOn && !c2HazeOn && !c2ProtectOn && !c2FrontOn;
    const isBambooStage = meta.stage === 'bamboo-maze';
    const isInstancedGrove = row => fastScenery && isBambooStage && row.kind==='scenery' && row.background===true &&
      !row.localFade && row.box && row.image instanceof HTMLImageElement;
    const groveLight = fastScenery && isBambooStage ? prepareGroveLight() : null;
    if (touchDevice) {
      hintSpriteBatches(ordered,row=>isInstancedGrove(row)?(sceneryIso.solid||solidOutsideMainView(row,cam)?0:1):
        isSolid(row)?(row.kind==='terrain'||((c1aOn||fastScenery)&&solidOutsideMainView(row,cam))?0:2):
        row.kind==='delivery-ring'||(paintedActors.has(row.kind) && row.id && row.box.u==null)?2:1,
        row=>row.image,SLOTS,CAPACITY,true);
    } else {
      let run = 0;
      for (let i=ordered.length-1;i>=0;i--) {
        const row = ordered[i];
        if (isSolid(row) && !isInstancedGrove(row)) continue;
        if (paintedActors.has(row.kind) && row.id && row.box.u==null) { run=0; continue; }
        run = Math.min(CAPACITY,run+1);
        row.batchCapacityHint=run;
      }
    }
    if (segSample) { const t=performance.now(); segHint=t-segT; segT=t; }
    if (sample) { sample.hintEnd=performance.now(); sampledSprites=sample; }
    let batch = null, index = 0, sequence=SPRITE_PASS, shadowKey = '0', shadowKeyOrder = '0', culledSolids = 0;
    const shadowKeys = [];
    let offscreenSolids = 0, onscreenSolids = 0, offscreenBatchBreaks = 0, onscreenBatchBreaks = 0;
    if (isoCase!=='buffer') bufferFrozen=false;
    const freezeBuffer = isoCase==='buffer' && bufferFrozen;
    if (deliveryRingMesh) deliveryRingMesh.visible = false;
    for (const row of ordered) {
      if (sample) sample.passes[row.pass]++;
      if (isInstancedGrove(row)) {
        if (sceneryIso.solid) { sceneryIso.meshesHidden++; continue; }
        if (solidOutsideMainView(row, cam)) { offscreenSolids++; continue; }
        onscreenSolids++;
        const map = texture(row.image,row.revision,row.kind,row.phase);
        const count = sceneryGroveStripsFor(row.image)?.quads?.length || 1;
        let slot = batch ? batch.sources.indexOf(map) : -1;
        if (!batch || batch.ember || batch.count+count>batch.capacity || (slot<0 && batch.sources.length===SLOTS)) {
          flush(batch,freezeBuffer);
          batch = nextBatch(index++,Math.max(row.batchCapacityHint||32,count,64),false);
          slot = -1;
          batch.mesh.renderOrder = sequence++;
        }
        if (slot<0) slot = batch.sources.push(map)-1;
        if (!freezeBuffer) writeGrove(batch,row,batch.count,slot,meta,candidate,groveLight);
        batch.count += count;
        continue;
      }
      if (isSolid(row)) {
        // Shared frustum cull: skip solids fully outside the ortho view
        // (plus the shadow safety margin). Their cached mesh goes stale
        // via the seen-frame cleanup below, so no visual state is kept.
        // M6-NIGHT-GPU-P1 default-off (iPad S4 A/B/A m6cul-v1: cull ON
        // 39.58 vs off 44.15/42.17 FPS, 8.29% below the off-A mean, never
        // device-approved): the formal path (isoCase null) keeps the
        // pre-cull M5 render path; only the DEV-only A/B/A isoCase pair
        // 'cull-on'/'cull-on-final' engages the cull.
        if ((isoCase === 'cull-on' || isoCase === 'cull-on-final') &&
            solidOutsideView(row, cam)) { culledSolids++; continue; }
        const outsideMain = row.kind!=='terrain' && solidOutsideMainView(row, cam);
        const skipMain = c1aOn && outsideMain;
        const skipSolidMain = skipMain || (fastScenery && outsideMain);
        const mesh = putSolid(row,candidate,meta,skipSolidMain);
        if(row.kind==='terrain')mesh.layers.set(floorTarget?1:0);
        if (mesh.castShadow) {
          shadowKeyOrder += '|'+row.key;
          if (c1bOn) shadowKeys.push(row.key);
          else shadowKey += '|'+row.key;
        }
        if (row.kind!=='terrain') {
          if (outsideMain) offscreenSolids++; else onscreenSolids++;
          if (skipSolidMain) mesh.layers.set(C1A_SHADOW_LAYER);
          else mesh.layers.set(0);
          if (!skipMain) {
            if (!skipSolidMain) {
              if (batch) { if (outsideMain) offscreenBatchBreaks++; else onscreenBatchBreaks++; }
              flush(batch,freezeBuffer); batch = null;
              mesh.renderOrder = sequence++;
            }
          }
        }
        continue;
      }
      if(paintedActors.has(row.kind) && row.id && row.box.u==null) {
        flush(batch,freezeBuffer);batch=null;
        if (sample) sample.portraits++;
        putPortrait(row,meta,sequence++);
        continue;
      }
      if(row.image?.rig6){
   flush(batch,freezeBuffer);batch=null;
   const atlas=texture(row.image,0,'boss','art06');
   const flip=placementFor(row).uw<0?-1:1;
   rig6.update(row,atlas,matrix,flip,lightAt(row,meta),palette,sequence++,frame);
   continue;
 }
if(row.image?.rig7){
   flush(batch,freezeBuffer);batch=null;
   const atlas=texture(row.image,0,'boss','M7_BOAR');
   const flip=placementFor(row).uw<0?-1:1;
   rig7.update(row,atlas,matrix,flip,lightAt(row,meta),palette,sequence++,frame);
   continue;
 }
      if(row.image?.rig8){
        flush(batch,freezeBuffer);batch=null;
        const map=texture(row.image,0,'boss','M7_CAT');
        const {rig,current,flip}=row.image.rig8;
        placementFor(row);
        const light=lightAt(row,meta);
        const ink=palette.actorGain?.map((v,i)=>v*light+palette.actorBase[i]);
        catMesh.update(rig,current,map,{matrix,flip,ink,flash:row.white,alpha:row.alpha,seq:sequence++,frame});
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
    if (sample) { sample.traversalEnd=performance.now(); sampledSprites=null; }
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
    rig6.endFrame(frame);rig7.endFrame(frame);
for (const [key,entry] of portraits) {
      entry.mesh.visible=entry.seen===frame;
      if(frame-entry.seen>180){remove(entry.mesh);portraits.delete(key);}
    }
    if (isoCase==='overdraw') for (const entry of portraits.values()) entry.mesh.visible=false;
    if (batches.length>index+12) for (const stale of batches.splice(index+12)) removeBatch(stale);
    for (const [key,entry] of solids) {
      // M6-S4-SCENERY-PROOF: solid isolation hides only scenery meshes and
      // restores automatically when the flag clears (this loop owns visible);
      // shadow isolation also normalizes out-of-view casters here (putSolid
      // covers in-view rows before the shadowKey is built).
      if (sceneryIsoGate && entry.lastKind==='scenery') {
        if (sceneryIso.shadow) { if (entry.mesh.castShadow) { entry.mesh.castShadow=false; sceneryIso.castersOff++; } }
        else if (!entry.mesh.castShadow) entry.mesh.castShadow=true;
      }
      entry.mesh.visible = entry.seen===frame && !(sceneryIso.solid && entry.lastKind==='scenery');
      if (sceneryIso.solid && entry.lastKind==='scenery' && entry.seen===frame) sceneryIso.meshesHidden++;
      if (!c1aOn && !fastScenery && entry.mesh.layers.mask !== 1 && entry.lastKind !== 'terrain') entry.mesh.layers.set(0);
      if (frame-entry.seen>180) {remove(entry.mesh);solids.delete(key);}
    }
    if (c1bOn) {
      if (oracleReverseShadowOrder) shadowKeys.reverse();
      shadowKeyOrder = '0';
      for (const key of shadowKeys) shadowKeyOrder += '|'+key;
      shadowKeys.sort();
      shadowKey = '0';
      for (const key of shadowKeys) shadowKey += '|'+key;
    }
    const shadowWouldRefresh=sx!==shadowX || sz!==shadowZ || shadowKey!==shadows;
    // M5-51 shadow isolation: the 1024 shadow map is never re-rendered;
    // `shadowRefresh` in the counters is the refresh actually performed.
    // oracleSuppressShadowRefresh is DEV oracle-only: keep the cached map
    // untouched so a stale-shadow negative control can be observed.
    const shadowRefresh=shadowWouldRefresh && isoCase!=='shadow' && !oracleSuppressShadowRefresh;
    if (shadowRefresh) {
      shadowX=sx; shadowZ=sz; shadows=shadowKey;
      renderer.shadowMap.needsUpdate = true;
      sceneryIso.lastShadowRefreshFrame = frame; // M6-S4-SCENERY-PROOF refresh evidence
    } else if (oracleSuppressShadowRefresh) {
      renderer.shadowMap.needsUpdate = false;
    }
    trimToReserve();
    if (frame%120===0 || (textureBytes>textureBudget && frame%30===0)) trimTextures();
    if (gpuQuery && gl.getQueryParameter(gpuQuery,gl.QUERY_RESULT_AVAILABLE)) {
      if (gl.getParameter(extension.GPU_DISJOINT_EXT)) disjoint++;
      else {gpu.push(gl.getQueryParameter(gpuQuery,gl.QUERY_RESULT)/1e6); if (gpu.length>3000) gpu.shift();}
      gl.deleteQuery(gpuQuery);gpuQuery=null;
    }
    const timed = extension && !gpuQuery && frame%10===0;
    let floorCalls=0,floorTriangles=0;
    const grouped=depthGroups && renderer.shadowMap.needsUpdate && !isoCase && !renderCase &&
      !c1aOn && !c1bOn && !c2HazeOn && !c2ProtectOn && !c2FrontOn && !sceneryIso.shadow && !sceneryIso.solid;
    let ready;
    try {
      if(grouped){
        allocatedSlots+=depthGroups.begin(solids);
        bufferBytes+=depthGroups.count*64;
      }
      if (timed) {gpuQuery=gl.createQuery();gl.beginQuery(extension.TIME_ELAPSED_EXT,gpuQuery);}
      ready=performance.now();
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
    finally {
      if(grouped)depthGroups.end();
      if (timed && gpuQuery) gl.endQuery(extension.TIME_ELAPSED_EXT);
    }
    if (gl.isContextLost()) throw new Error('WebGL context lost');
    for(const mesh of warmMeshes.splice(0)) remove(mesh);
    const submitEnd=performance.now();
    if (sample) {
      sample.ready=ready; sample.submitEnd=submitEnd;
      critical.submitted();
      sample.tileX=sx; sample.tileZ=sz; sample.refresh=shadowRefresh;
      sample.visibleSolids=onscreenSolids; sample.outsideSolids=offscreenSolids;
      sample.calls=renderer.info.render.calls+floorCalls; sample.batches=index;
      sample.instances=instanceCount; sample.uploadBytes=uploadBytes; sample.textureBytes=textureBytes;
    }
    return {layered:!!depthGroups,...(bambooSub && {bambooSub}),prepareMs:ready-start,submitMs:submitEnd-ready,calls:renderer.info.render.calls+floorCalls,
      // playerHalfRes is the effective touch/desktop scale after the panel's
      // "auto" resolution, so reports can prove what actually ran instead of
      // re-deriving it from the requested config.
      glAttrs:{...glContextInfo,backing:[canvas.width,canvas.height],playerHalfRes:playerHalfResEnabled},
      ...((renderCase||isoCase)&&{renderCase,isoCase,spriteOpt:spriteOptMode,shadowRefresh,shadowWouldRefresh,
        spritesDrawn:isoCase!=='overdraw',sortSkipped:isoCase==='sort',bufferFrozen,
        spriteShaderIso,texCacheMode:texCacheOff?'off':'on',prepareSegments:segSample?(()=>{subSeg.diag.textureUnique=subSeg.diag._keys.size;diagPrev=subSeg.diag._cur;delete subSeg.diag._keys;delete subSeg.diag._cur;return {sortMs:segSort,hintMs:segHint,traversalMs:segTraversal,otherMs:Math.max(0,(ready-start)-segSort-segHint-segTraversal),sub:subSeg};})():null,
        mistLayers:visibleMistLayers,
        mistMode:actualMistMode,mistTextureBytes,
        spriteCoverage:frame%30===0?spriteCoverage(index,cam):null,
        quadSample:quadSampling?{byKind:quadByKind,...quadStats}:null,
        floorTarget:floorTarget?[floorTarget.width,floorTarget.height]:null,floorBytes,floorCalls}),
      triangles:renderer.info.render.triangles+floorTriangles,batches:index,instances:instanceCount,culledSolids,offscreenSolids,onscreenSolids,offscreenBatchBreaks,onscreenBatchBreaks,c1aOn,c1bOn,c2On:c2HazeOn&&c2ProtectOn&&c2FrontOn,v1MistOff,mistLayers:visibleMistLayers,shadowRefresh,shadowWouldRefresh,shadowKey,shadowKeyOrder,shadowTile:[sx,sz],bufferBytes,allocatedSlots,uploaded,uploadBytes,uploadByKind,totalUploads,uploadReasons,residentKinds,mistTextureBytes,floorBytes,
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
      if((entry.kind==='player' || entry.kind==='boss') && frame-entry.seen<=1200) continue;
      if(entry.kind==='port-wave' && frame-entry.seen<=180) continue;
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
      const priority = (entry.kind.startsWith('warm/') || (entry.kind==='preload' && age>60)) ? -2
        : entry.dynamic && age>60 ? -1
        : entry.kind==='port-wave' && age>180 ? 0
        : !entry.dynamic && cls==='scene' && age>360 ? 1
        : (cls==='boss' || cls==='player') && age>1200 ? 2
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
    critical?.stop('world-released');
    disposed=true;
    hazardTags.clear(); hazardLedger.byHitSet.clear(); hazardAttrActive = false; // 無留存
    if(floorTarget)setFloorTarget(false);
    rig6.dispose();catMesh.dispose();rig7.dispose();
if (deliveryRingMesh) { remove(deliveryRingMesh); deliveryRingMesh=null; }
    for(const mesh of warmMeshes.splice(0)) remove(mesh);
    for (const batch of batches) removeBatch(batch);
    depthGroups?.dispose();
    embers.dispose();
    for (const entry of solids.values()) remove(entry.mesh);
    for (const geo of ownedStripGeos) geo.dispose();
    ownedStripGeos.clear();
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
    if(portTouch && kind==='warm/fire_dragon_l5')return 0;
    if(kind==='warm/boss-motion' && (sakuraTouch||bytes>=4*MiB))return 0;
    if(!gpuOptEnabled && (kind==='warm/player-blade' || kind==='warm/barrier'))return 0;
    const before=textureBytes;
    texture(source,0,kind);return textureBytes-before;
  }
  return {render,preload,dispose,warm,releaseTexturesForSourceSubstring,
    startCriticalPath(startAt) {
      if (!sceneryIsoGate || !worldMist.off || critical || !Number.isFinite(startAt)) return null;
      return critical=createCriticalPath(gl,startAt);
    },
    stopCriticalPath(reason) {
      const report=critical?.stop(reason);
      critical=sampledSprites=null;
      return report;
    },
    registerHazardTag,paintBambooSheet,
    // M6-S4-SCENERY-PROOF-GATE: DEV diagnostic — per-kind solid composition
    // from the actual solids map at the current visible/castShadow point.
    solidComposition() {
      const kinds = {}, visible = {};
      let casters = 0;
      for (const entry of solids.values()) {
        const kind = entry.lastKind || 'unknown';
        kinds[kind] = (kinds[kind] || 0) + 1;
        if (entry.mesh.visible) visible[kind] = (visible[kind] || 0) + 1;
        if (entry.mesh.castShadow) casters++;
      }
      return { kinds, visible, casters, total: solids.size };
    },
    // M6-S4-SCENERY-PROOF: DEV scenery isolation — flag flip only; the
    // per-frame putSolid/cleanup application does the real work next frame.
    // Gate: precise s4br DEV lane + MSAA off; fail-closed no-op otherwise.
    // Null/undefined argument means "isolation off" (both flags false).
    setC1bSkip(on) {
      if (!c1bGate) return { ok:false, reason:'c1b-gate', on:false };
      const next = on===true;
      if (next && c1aOn) c1aOn = false;
      if (next === c1bOn) return { ok:true, on:c1bOn };
      c1bOn = next;
      renderer.shadowMap.needsUpdate = true;
      return { ok:true, on:c1bOn };
    },
    c1bEvidence() {
      return { gate:c1bGate, on:c1bOn };
    },
    oracleC1b() {
      // Cache-hit oracle: C1b must already be on from a live frame. Do not
      // toggle the arm or flush the shadow map before the natural candidate
      // redraw; only then force a same-scene same-frame refresh and compare.
      if (!c1bGate) return { ok:false, reason:'c1b-gate' };
      if (!lastOracle) return { ok:false, reason:'no-frame' };
      if (!c1bOn) return { ok:false, reason:'c1b-not-on' };
      const prevA = c1aOn, prevB = c1bOn;
      const prevIsoShadow = sceneryIso.shadow, prevIsoSolid = sceneryIso.solid;
      const snap = lastOracle;
      oracleAmbientFreeze = snap.view?.meta?.ambientTime ?? performance.now()/1000;
      const draw = () => render(snap.view, snap.physicalWidth, snap.physicalHeight, snap.renderCase, snap.isoCase);
      const hitCounters = draw();
      const cachePixels = readCanvasPixels();
      const cacheHit = hitCounters?.shadowRefresh !== true;
      renderer.shadowMap.needsUpdate = true;
      const forcedCounters = draw();
      const forcedPixels = readCanvasPixels();
      const cacheVsForced = diffPixels(cachePixels, forcedPixels);
      const orderBefore = hitCounters?.shadowKeyOrder ?? null;
      oracleReverseShadowOrder = true;
      const orderCounters = draw();
      const orderPixels = readCanvasPixels();
      const orderCacheHit = orderCounters?.shadowRefresh !== true;
      renderer.shadowMap.needsUpdate = true;
      draw();
      const orderForcedPixels = readCanvasPixels();
      const orderChange = { reversed:true, cacheHit:orderCacheHit,
        orderChanged:!!(orderBefore && orderCounters?.shadowKeyOrder && orderBefore !== orderCounters.shadowKeyOrder),
        sameSortedKey:orderCounters?.shadowKey === hitCounters?.shadowKey,
        cacheVsForced:diffPixels(orderPixels, orderForcedPixels) };
      oracleReverseShadowOrder = false;
      sceneryIso.shadow = true;
      oracleSuppressShadowRefresh = true;
      renderer.shadowMap.needsUpdate = false;
      draw();
      const stalePixels = readCanvasPixels();
      oracleSuppressShadowRefresh = false;
      renderer.shadowMap.needsUpdate = true;
      draw();
      const staleForcedPixels = readCanvasPixels();
      const stale = diffPixels(stalePixels, staleForcedPixels);
      sceneryIso.shadow = prevIsoShadow;
      sceneryIso.solid = prevIsoSolid;
      c1aOn = prevA; c1bOn = prevB;
      renderer.shadowMap.needsUpdate = true;
      draw();
      oracleAmbientFreeze = null;
      return { ok:true, cacheHit, cacheHitRefresh:hitCounters?.shadowRefresh===true,
        forcedRefresh:forcedCounters?.shadowRefresh===true, cacheVsForced, orderChange, stale,
        shadowKey:hitCounters?.shadowKey ?? null, shadowKeyOrder:hitCounters?.shadowKeyOrder ?? null,
        shadowTile:hitCounters?.shadowTile ?? null,
        camera:snap.view?.meta?.camera ? { x:snap.view.meta.camera.x, z:snap.view.meta.camera.z } : null,
        c1bOn:prevB, gate:c1bGate };
    },
    setC1aSkip(on) {
      if (!c1aGate) return { ok:false, reason:'c1a-gate', on:false };
      const next = on===true;
      if (next && c1bOn) c1bOn = false;
      if (next === c1aOn) return { ok:true, on:c1aOn };
      c1aOn = next;
      renderer.shadowMap.needsUpdate = true;
      return { ok:true, on:c1aOn };
    },
    c1aEvidence() {
      return { gate:c1aGate, on:c1aOn };
    },
    // C2 read-only proof: live S4 scenery lights, haze, side, and AABB vs
    // point-light cutoff. Does not toggle any candidate.
    setC2Haze(on) {
      if (!c2HazeGate) return { ok:false, reason:'c2-haze-gate', on:false };
      const next = on===true;
      if (next === c2HazeOn) return { ok:true, on:c2HazeOn };
      c2HazeOn = next;
      for (const entry of solids.values()) applyC2Haze(entry);
      return { ok:true, on:c2HazeOn };
    },
    c2HazeEvidence() {
      let scenery=0, after=0;
      for (const entry of solids.values()) {
        if (entry.lastKind!=='scenery') continue;
        scenery++;
        if (entry.baseMaterial?.userData?.c2HazeAfter===true) after++;
      }
      return { gate:c2HazeGate, on:c2HazeOn, scenery, after };
    },
    oracleC2Haze() {
      if (!c2HazeGate) return { ok:false, reason:'c2-haze-gate' };
      if (!lastOracle) return { ok:false, reason:'no-frame' };
      const prev = c2HazeOn;
      const snap = lastOracle;
      oracleAmbientFreeze = snap.view?.meta?.ambientTime ?? performance.now()/1000;
      const redraw = () => {
        renderer.shadowMap.needsUpdate = true;
        render(snap.view, snap.physicalWidth, snap.physicalHeight, snap.renderCase, snap.isoCase);
      };
      const setHaze = on => {
        c2HazeOn = on===true;
        for (const entry of solids.values()) applyC2Haze(entry);
      };
      setHaze(false);
      redraw();
      redraw();
      const a1 = readCanvasPixels();
      redraw();
      const a2 = readCanvasPixels();
      const aa = diffPixels(a1, a2);
      setHaze(true);
      redraw();
      const b = readCanvasPixels();
      const ab = diffPixels(a1, b);
      setHaze(false);
      redraw();
      const a3 = readCanvasPixels();
      const aba = diffPixels(a1, a3);
      const prevIsoSolid = sceneryIso.solid;
      sceneryIso.solid = true;
      redraw();
      const hidden = readCanvasPixels();
      const neg = diffPixels(a1, hidden);
      sceneryIso.solid = prevIsoSolid;
      setHaze(prev);
      redraw();
      oracleAmbientFreeze = null;
      return { ok:true, aa, ab, aba, neg, c2HazeOn:prev, gate:c2HazeGate };
    },
    setC2Protect(on) {
      if (!c2ProtectGate) return { ok:false, reason:'c2-protect-gate', on:false };
      const next = on===true;
      if (next === c2ProtectOn) return { ok:true, on:c2ProtectOn };
      c2ProtectOn = next;
      for (const entry of solids.values()) applyC2Protect(entry);
      return { ok:true, on:c2ProtectOn };
    },
    c2ProtectEvidence() {
      let scenery=0, flat=0;
      for (const entry of solids.values()) {
        if (entry.lastKind!=='scenery') continue;
        scenery++;
        if (entry.baseMaterial?.userData?.c2ProtectFlat===true) flat++;
      }
      return { gate:c2ProtectGate, on:c2ProtectOn, scenery, flat };
    },
    oracleC2Protect() {
      if (!c2ProtectGate) return { ok:false, reason:'c2-protect-gate' };
      if (!lastOracle) return { ok:false, reason:'no-frame' };
      const prev = c2ProtectOn;
      const snap = lastOracle;
      oracleAmbientFreeze = snap.view?.meta?.ambientTime ?? performance.now()/1000;
      const redraw = () => {
        renderer.shadowMap.needsUpdate = true;
        render(snap.view, snap.physicalWidth, snap.physicalHeight, snap.renderCase, snap.isoCase);
      };
      const setProt = on => {
        c2ProtectOn = on===true;
        for (const entry of solids.values()) applyC2Protect(entry);
      };
      setProt(false);
      redraw();
      redraw();
      const a1 = readCanvasPixels();
      redraw();
      const a2 = readCanvasPixels();
      const aa = diffPixels(a1, a2);
      setProt(true);
      redraw();
      const b = readCanvasPixels();
      const ab = diffPixels(a1, b);
      setProt(false);
      redraw();
      const a3 = readCanvasPixels();
      const aba = diffPixels(a1, a3);
      const prevIsoSolid = sceneryIso.solid;
      sceneryIso.solid = true;
      redraw();
      const hidden = readCanvasPixels();
      const neg = diffPixels(a1, hidden);
      sceneryIso.solid = prevIsoSolid;
      setProt(prev);
      redraw();
      oracleAmbientFreeze = null;
      return { ok:true, aa, ab, aba, neg, c2ProtectOn:prev, gate:c2ProtectGate };
    },
    setC2Front(on) {
      if (!c2FrontGate) return { ok:false, reason:'c2-front-gate', on:false };
      const next = on===true;
      if (next === c2FrontOn) return { ok:true, on:c2FrontOn };
      c2FrontOn = next;
      for (const entry of solids.values()) applyC2Front(entry);
      renderer.shadowMap.needsUpdate = true;
      return { ok:true, on:c2FrontOn };
    },
    c2FrontEvidence() {
      let scenery=0, front=0, shadowDouble=0;
      for (const entry of solids.values()) {
        if (entry.lastKind!=='scenery') continue;
        scenery++;
        if (entry.baseMaterial?.side===T.FrontSide) front++;
        if (entry.baseMaterial?.shadowSide===T.DoubleSide) shadowDouble++;
      }
      return { gate:c2FrontGate, on:c2FrontOn, scenery, front, shadowDouble };
    },
    oracleC2Front() {
      if (!c2FrontGate) return { ok:false, reason:'c2-front-gate' };
      if (!lastOracle) return { ok:false, reason:'no-frame' };
      const prev = c2FrontOn;
      const snap = lastOracle;
      oracleAmbientFreeze = snap.view?.meta?.ambientTime ?? performance.now()/1000;
      const redraw = () => {
        renderer.shadowMap.needsUpdate = true;
        render(snap.view, snap.physicalWidth, snap.physicalHeight, snap.renderCase, snap.isoCase);
      };
      const setFront = on => {
        c2FrontOn = on===true;
        for (const entry of solids.values()) applyC2Front(entry);
      };
      setFront(false);
      redraw();
      redraw();
      const a1 = readCanvasPixels();
      redraw();
      const a2 = readCanvasPixels();
      const aa = diffPixels(a1, a2);
      setFront(true);
      redraw();
      const b = readCanvasPixels();
      const ab = diffPixels(a1, b);
      setFront(false);
      redraw();
      const a3 = readCanvasPixels();
      const aba = diffPixels(a1, a3);
      const prevIsoSolid = sceneryIso.solid;
      sceneryIso.solid = true;
      redraw();
      const hidden = readCanvasPixels();
      const neg = diffPixels(a1, hidden);
      sceneryIso.solid = prevIsoSolid;
      setFront(prev);
      redraw();
      oracleAmbientFreeze = null;
      return { ok:true, aa, ab, aba, neg, c2FrontOn:prev, gate:c2FrontGate };
    },
    setC2Combo(on) {
      if (!c2HazeGate) return { ok:false, reason:'c2-combo-gate', on:false };
      const next = on===true;
      c2HazeOn = next; c2ProtectOn = next; c2FrontOn = next;
      for (const entry of solids.values()) {
        applyC2Haze(entry); applyC2Protect(entry); applyC2Front(entry);
      }
      renderer.shadowMap.needsUpdate = true;
      return { ok:true, on:next };
    },
    c2ComboEvidence() {
      return { gate:c2HazeGate, haze:c2HazeOn, protect:c2ProtectOn, front:c2FrontOn,
        on:c2HazeOn&&c2ProtectOn&&c2FrontOn };
    },
    oracleC2Combo() {
      if (!c2HazeGate) return { ok:false, reason:'c2-combo-gate' };
      if (!lastOracle) return { ok:false, reason:'no-frame' };
      const prev = { haze:c2HazeOn, protect:c2ProtectOn, front:c2FrontOn };
      const snap = lastOracle;
      oracleAmbientFreeze = snap.view?.meta?.ambientTime ?? performance.now()/1000;
      const redraw = () => {
        renderer.shadowMap.needsUpdate = true;
        render(snap.view, snap.physicalWidth, snap.physicalHeight, snap.renderCase, snap.isoCase);
      };
      const setCombo = on => {
        c2HazeOn = on===true; c2ProtectOn = on===true; c2FrontOn = on===true;
        for (const entry of solids.values()) {
          applyC2Haze(entry); applyC2Protect(entry); applyC2Front(entry);
        }
      };
      setCombo(false);
      redraw();
      redraw();
      const a1 = readCanvasPixels();
      redraw();
      const a2 = readCanvasPixels();
      const aa = diffPixels(a1, a2);
      setCombo(true);
      redraw();
      const b = readCanvasPixels();
      const ab = diffPixels(a1, b);
      setCombo(false);
      redraw();
      const a3 = readCanvasPixels();
      const aba = diffPixels(a1, a3);
      const prevIsoSolid = sceneryIso.solid;
      sceneryIso.solid = true;
      redraw();
      const hidden = readCanvasPixels();
      const neg = diffPixels(a1, hidden);
      sceneryIso.solid = prevIsoSolid;
      c2HazeOn = prev.haze; c2ProtectOn = prev.protect; c2FrontOn = prev.front;
      for (const entry of solids.values()) {
        applyC2Haze(entry); applyC2Protect(entry); applyC2Front(entry);
      }
      redraw();
      oracleAmbientFreeze = null;
      return { ok:true, aa, ab, aba, neg, gate:c2HazeGate };
    },
    c2Proof() {
      if (!c1aGate) return { ok:false, reason:'c2-gate' };
      const pad = 4;
      const lights = [
        { id:'courier', x:courier.position.x, y:courier.position.y, z:courier.position.z,
          intensity:courier.intensity, distance:courier.distance, decay:courier.decay },
        ...lamps.map((lamp,i)=>({ id:'lamp'+i, x:lamp.position.x, y:lamp.position.y, z:lamp.position.z,
          intensity:lamp.intensity, distance:lamp.distance, decay:lamp.decay }))
      ];
      const box = new T.Box3();
      let scenery=0, visible=0, hazeOn=0, hazeOff=0, drZ1=0, doubleSide=0, frontSide=0, singlePass=0;
      let anySkip=0, allSkip=0, zeroIntensityLights=0;
      const skipHist = [0,0,0,0,0,0];
      for (const light of lights) if (!(light.intensity>0)) zeroIntensityLights++;
      for (const entry of solids.values()) {
        if (entry.lastKind!=='scenery') continue;
        scenery++;
        const mesh = entry.mesh, mat = entry.baseMaterial;
        if (!mesh.visible) continue;
        visible++;
        const haze = mat.userData?.depthHaze?.value ?? 0;
        if (haze>0) hazeOn++; else hazeOff++;
        if (mat.userData?.drAnchor?.value?.z===1) drZ1++;
        if (mat.side===T.DoubleSide) doubleSide++;
        if (mat.side===T.FrontSide) frontSide++;
        if (mat.forceSinglePass===true) singlePass++;
        mesh.updateMatrixWorld(true);
        box.setFromObject(mesh);
        let skip=0;
        for (const light of lights) {
          if (!(light.intensity>0)) { skip++; continue; }
          const cx=Math.max(box.min.x, Math.min(light.x, box.max.x));
          const cy=Math.max(box.min.y, Math.min(light.y, box.max.y));
          const cz=Math.max(box.min.z, Math.min(light.z, box.max.z));
          const dist=Math.hypot(light.x-cx, light.y-cy, light.z-cz);
          if (dist >= light.distance + pad) skip++;
        }
        skipHist[skip]++;
        if (skip>0) anySkip++;
        if (skip===5) allSkip++;
      }
      return { ok:true, gate:c1aGate, pad, lights, scenery, visible, hazeOn, hazeOff, drZ1,
        doubleSide, frontSide, singlePass, zeroIntensityLights, anySkip, allSkip, skipHist,
        c1aOn, c1bOn };
    },
    oracleC1a() {
      if (!c1aGate) return { ok:false, reason:'c1a-gate' };
      if (!lastOracle) return { ok:false, reason:'no-frame' };
      const prev = c1aOn;
      const snap = lastOracle;
      oracleAmbientFreeze = snap.view?.meta?.ambientTime ?? performance.now()/1000;
      const redraw = () => {
        renderer.shadowMap.needsUpdate = true;
        render(snap.view, snap.physicalWidth, snap.physicalHeight, snap.renderCase, snap.isoCase);
      };
      c1aOn = false;
      redraw();
      redraw();
      const a1 = readCanvasPixels();
      redraw();
      const a2 = readCanvasPixels();
      const aa = diffPixels(a1, a2);
      c1aOn = true;
      redraw();
      const b = readCanvasPixels();
      const ab = diffPixels(a1, b);
      c1aOn = false;
      redraw();
      const a3 = readCanvasPixels();
      const aba = diffPixels(a1, a3);
      c1aOn = prev;
      redraw();
      oracleAmbientFreeze = null;
      return { ok:true, aa, ab, aba, c1aOn:prev, gate:c1aGate };
    },
    setV1MistOff(on) {
      return worldMist.setOff(on);
    },
    v1MistEvidence() {
      return { gate:v1MistGate, off:worldMist.off };
    },
    oracleV1Mist() {
      if (!v1MistGate) return { ok:false, reason:'v1-mist-gate' };
      if (!lastOracle) return { ok:false, reason:'no-frame' };
      const prev = worldMist.off;
      const snap = lastOracle;
      const player0 = [snap.view?.meta?.playerX??null, snap.view?.meta?.playerZ??null];
      const solids0 = solids.size;
      const fog0 = snap.view?.meta?.fog ?? null;
      const depth0 = snap.view?.meta?.depthProfile ?? null;
      oracleAmbientFreeze = snap.view?.meta?.ambientTime ?? performance.now()/1000;
      const redraw = () => {
        renderer.shadowMap.needsUpdate = true;
        return render(snap.view, snap.physicalWidth, snap.physicalHeight, snap.renderCase, snap.isoCase);
      };
      worldMist.setOff(false);
      redraw();
      redraw();
      const a1 = readCanvasPixels();
      const aCounters = redraw();
      const a2 = readCanvasPixels();
      const aa = diffPixels(a1, a2);
      worldMist.setOff(true);
      const bCounters = redraw();
      const b = readCanvasPixels();
      const ab = diffPixels(a1, b);
      worldMist.setOff(false);
      redraw();
      const a3 = readCanvasPixels();
      const aba = diffPixels(a1, a3);
      const prevIsoSolid = sceneryIso.solid;
      sceneryIso.solid = true;
      redraw();
      const hidden = readCanvasPixels();
      const neg = diffPixels(a1, hidden);
      sceneryIso.solid = prevIsoSolid;
      worldMist.setOff(prev);
      redraw();
      oracleAmbientFreeze = null;
      const player1 = [snap.view?.meta?.playerX??null, snap.view?.meta?.playerZ??null];
      return { ok:true, aa, ab, aba, neg, gate:v1MistGate,
        mistLayersA:aCounters?.mistLayers??null, mistLayersB:bCounters?.mistLayers??null,
        playerUnchanged:player0[0]===player1[0]&&player0[1]===player1[1],
        solidsUnchanged:solids.size===solids0, solids:solids.size,
        fog:fog0, depthProfile:depth0, sceneFog:!!scene.fog };
    },
    setSceneryIso(iso) {
      if (!sceneryIsoGate) return { ok:false, reason:'sceneryIso-gate' };
      const next = { shadow: iso?.shadow===true, solid: iso?.solid===true };
      const shadowChanged = next.shadow !== sceneryIso.shadow;
      if (!shadowChanged && next.solid === sceneryIso.solid) return { ok:true };
      sceneryIso.shadow = next.shadow; sceneryIso.solid = next.solid;
      if (shadowChanged) { renderer.shadowMap.needsUpdate = true; sceneryIso.forcedRefreshes++; }
      return { ok:true };
    },
    sceneryIsoEvidence() {
      let scenery=0, casters=0, visible=0;
      for (const entry of solids.values()) {
        if (entry.lastKind!=='scenery') continue;
        scenery++;
        if (entry.mesh.castShadow) casters++;
        if (entry.mesh.visible) visible++;
      }
      return { gate:sceneryIsoGate, shadow:sceneryIso.shadow, solid:sceneryIso.solid,
        scenery, casters, visible, castersOff:sceneryIso.castersOff, meshesHidden:sceneryIso.meshesHidden,
        scenerySeen:sceneryIso.scenerySeen, shadowNeedsUpdate:renderer.shadowMap.needsUpdate,
        forcedRefreshes:sceneryIso.forcedRefreshes, lastShadowRefreshFrame:sceneryIso.lastShadowRefreshFrame };
    },
    hazardAttributionTelemetry() {
      return { estimated: true, // rect/row/signature 推估：rect 位置變化不等於 GPU resize，實際 upload cause 以 uploadReasons 帳本為準
        active: hazardAttrActive,
        ...hazardLedger,
        byHitSet: [...hazardLedger.byHitSet.entries()].map(([set, v]) => ({ set, ...v })),
        pendingTags: hazardTags.size };
    },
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
      for(const k in residentKinds)delete residentKinds[k];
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
