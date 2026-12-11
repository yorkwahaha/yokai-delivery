import * as T from './vendor/three.module.js';
import { makeBatch, flushBatch } from './batches.mjs';
import { K, C, Pass, FLOOR_CLEARANCE, placeSprite, coldTextureCandidates, hintSpriteBatches, visualProfile, visualStyleId, Visual, visualMask, Candidate, candidateMask, sceneDepthCue, lanternPulse, depthProfile, depthProtection, rainPortReefMist } from './contract.mjs';
import { environment } from './environment.mjs';

const SLOTS = 8, CAPACITY = 2048;
const SPRITE_PASS = 100;
const MiB = 1024 * 1024;
const order = (a,b) => a.pass-b.pass || a.depth-b.depth || a.order-b.order;
const isSolid = row => row.key && (row.pass===Pass.floor || row.kind==='building' || row.kind==='shop' || row.kind==='shrine' || row.kind==='scenery');
const characterKinds = new Set(['player','enemy','boss','actor-detail','player-detail','shikigami']);
const paintedActors = new Set(['boss','cargo','player-detail','actor-detail','port-house-art']);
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
  const haze={value:0},anchor={value:new T.Vector3(0,0,1)};
  Object.assign(material.userData,{depthHaze:haze,drAnchor:anchor});
  material.onBeforeCompile=shader=>{
    shader.uniforms.depthHaze=haze;
    shader.fragmentShader='uniform float depthHaze;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      if(depthHaze>0.) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.25,.33,.40),depthHaze);`);
    atmosphereMaterial(shader,{...air,anchor});
  };
  material.customProgramCacheKey=()=> 'v05dr-scenery';return material;
}
function spriteMaterial(empty, lighting, port) {
  const material = new T.MeshBasicMaterial({map:empty,transparent:true,alphaTest:.025,
    depthWrite:false,side:T.FrontSide});
  const maps = Array.from({length:SLOTS},()=>({value:empty}));
  material.onBeforeCompile = shader => {
    maps.forEach((map,i)=>{shader.uniforms['spriteMap'+i]=map;});
    shader.uniforms.inkBase=lighting.base;
    shader.uniforms.inkGain=lighting.gain;
    if(port)shader.uniforms.portMistTint=port.mistTint;
    shader.vertexShader =
      'attribute vec4 atlasRect; attribute vec4 spriteUV; attribute vec3 spriteStyle; flat varying float slot; varying vec3 style;\n'+
      shader.vertexShader.replace('#include <uv_vertex>',
        '#include <uv_vertex>\nslot=atlasRect.x; style=spriteStyle; vMapUv=spriteUV.xy+vMapUv*spriteUV.zw;');
    const declarations = maps.map((_,i)=>'uniform sampler2D spriteMap'+i+';').join('\n');
    const sample = maps.map((_,i)=>(i?'else ':'')+'if(slot<'+(i+.5)+') diffuseColor*=textureGrad(spriteMap'+i+',vMapUv,dx,dy);').join('\n');
    shader.fragmentShader = 'flat varying float slot; varying vec3 style; uniform vec3 inkBase; uniform vec3 inkGain;\n'+
      (port?'uniform vec3 portMistTint;\n':'')+declarations+'\n'+
      shader.fragmentShader.replace('#include <map_fragment>',
        'vec2 dx=dFdx(vMapUv),dy=dFdy(vMapUv);\n'+sample+
        '\ndiffuseColor.a*=style.x; '+
        'if(style.z>=0.) diffuseColor.rgb*=inkBase+style.z*inkGain; ' +
        (port?`if(style.z < -1.5) {
          if(style.z > -3.5) diffuseColor.rgb*=style.z < -2.5 ? vec3(.78,.87,.95) : vec3(.86,.93,.99);
          diffuseColor.rgb=mix(diffuseColor.rgb,portMistTint,style.y);
        }else `:'')+
        'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.),style.y);');
  };
  material.customProgramCacheKey = () => port?'v07-port-sprites-8-mist':'v05c-sprites-8';
  return {material,maps};
}

// B2.5R1 only: shade the original painted pixels, never the separate sign.
function portHouseMaterial(material,port){
  const tone={value:new T.Vector3()};
  material.userData.portHouseTone=tone;
  material.onBeforeCompile=shader=>{
    shader.uniforms.portHouseTone=tone;
    shader.uniforms.portMistTint=port.mistTint;
    shader.fragmentShader='uniform vec3 portHouseTone; uniform vec3 portMistTint;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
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
      diffuseColor.rgb=clamp(ink,0.,1.);`);
  };
  material.customProgramCacheKey=()=> 'v07-port-house-mist';
  return material;
}

export function createWorld(canvas,{portReview=false}={}) {
  const renderer = new T.WebGLRenderer({canvas,alpha:false,antialias:true,powerPreference:'high-performance'});
  const gl = renderer.getContext();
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
  const solids = new Map(), portraits = new Map(), batches = [], ordered = [];
  const empty = new T.DataTexture(new Uint8Array([255,255,255,255]),1,1);
  empty.needsUpdate = true;
  const imageFor = image => {
    const match = /\/player-actions\/(idle|run|attack)\.webp(?:[?#]|$)/.exec(image.src || '');
    return match ? replacements.get(match[1]) || image : image;
  };
  let frame = 0, shadowX, shadowZ, shadows = '', width = 0, height = 0;
  let allocatedSlots = 0;
  let uploaded = 0, uploadBytes = 0, bufferBytes = 0, instanceCount = 0, placement={};
  let textureBytes=0, textureEvictions=0, uploadByKind={};
  let lifetimeUploadBytes=0;
  const uploadEvents = [];
  let mist;
  const evictedImages=new WeakSet(), evictedUrls=new Set();
  let reuploadBytes=0, reuploads=0;
  const evictedKeys=key=>typeof key==="string"?evictedUrls:evictedImages;
  const textureKey = image => image instanceof HTMLImageElement ? image.currentSrc || image.src || image : image;
  function discardTexture(key,entry) {
    entry.map.dispose();
    textureBytes-=entry.bytes;
    textures.delete(key);
  }
  let traffic=null;
  const startup={};
  function transfer(kind) {return traffic[kind] ||= [0,0,0,0,0,0];}
  const profileKind=(kind,phase)=>phase && (kind==='skill-art' || kind==='spider_silk')?kind+'/'+phase:kind;
  function texture(source, revision = 0, kind = 'preload',phase) {
    const image = imageFor(source);
    const key = textureKey(image);
    const w = image.naturalWidth || image.width, h = image.naturalHeight || image.height;
    let entry = textures.get(key);
    // WebGL2 storage is immutable. A resized Canvas needs a new allocation,
    // otherwise a subimage upload can leave the previous tile's texels behind.
    if (entry && (entry.w!==w || entry.h!==h)) {
      discardTexture(key,entry);
      entry=null;
    }
    if (!entry) {
      if(evictedKeys(key).delete(key)){
        reuploads++;reuploadBytes+=w*h*4;
        if(traffic){const t=transfer(profileKind(kind,phase));t[2]++;t[3]+=w*h*4;}
      }
      const map = new T.Texture(image);
      map.colorSpace = T.SRGBColorSpace;
      map.generateMipmaps = false;
      map.minFilter = T.LinearFilter;
      entry = {map,w,h,bytes:w*h*4,revision:-1,seen:frame,dynamic:typeof key!=='string',kind:profileKind(kind,phase)};
      textures.set(key, entry);
      textureBytes+=entry.bytes;
    }
    entry.seen = frame;
    if (entry.revision !== revision) {
      entry.revision = revision;
      entry.map.needsUpdate = true;
      const start = performance.now();
      renderer.initTexture(entry.map);
      const ms = performance.now()-start;
      uploaded++;
      uploadBytes += entry.bytes;
      lifetimeUploadBytes += entry.bytes;
      if(traffic){
        const t=transfer(profileKind(kind,phase));t[0]+=entry.bytes;t[5]+=Math.round(ms*1000);
      }
      uploadByKind[kind]=(uploadByKind[kind]||0)+entry.bytes;
      if ((revision === 0 || ms > 8) && uploadEvents.length < 512)
        uploadEvents.push({frame,at:start,kind,source:image.src || 'raster',bytes:entry.bytes,ms});
    }
    return entry.map;
  }

  const warmMeshes=[];
  async function preload() {
    // Limit upload work in each menu frame. The source pose and normalized crops are shared.
    // Compile the same material variants while loading. Retain the linked programs
    // until the first world render acquires them, including on a restored context.
    mist=environment(scene,{},null);mist.makeMist();
    const batch=nextBatch(0,null);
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
        image.src = new URL(name==='ground'?'../../assets/img/stages/night-town/tiles/night-town__ground-dirt.webp':
          '../../assets/img/player-actions/player__hd2d-'+name+'.webp',import.meta.url).href;
        const decodeAt=performance.now();
        await image.decode();
        (startup.decodeMs ||= {})[name]=performance.now()-decodeAt;
        return [name,image];
      }));
      const [,assets]=await Promise.all([compile,images]);
      for (const [name,image] of assets) {
        await new Promise(requestAnimationFrame);
        if (disposed || gl.isContextLost()) return;
        replacements.set(name,image);
        texture(image);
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
  function placementFor(row) {
    if(traffic && (row.kind==='spider_silk'||row.kind==='ink_trail'||row.kind==='violet-impact'||
        row.kind==='skill-art'||row.kind==='sanctuary'||row.kind==='sanctuary-canopy'))
      transfer(profileKind(row.kind,row.phase))[4]++;
    const p=placeSprite(row,built);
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
  function lightAt(row,meta) {
    let warmth=0;
    for (const lamp of meta.lamps)
      warmth+=Math.max(0,1-Math.hypot(row.x-lamp.x,row.z-lamp.z)/320);
    return Math.min(1,warmth+.25*meta.oil*Math.max(0,1-Math.hypot(row.x-meta.playerX,row.z-meta.playerZ)/285));
  }
  function write(batch, row, i, slot, meta, lit) {
    const p=placementFor(row);
    batch.mesh.setMatrixAt(i,matrix);
    batch.uv.setXYZW(i,p.u,p.v,p.uw,p.vh);
    const reef=wet&&row.kind==='port-coast-rock';
    const reefMist=reef&&wet.mist.value?rainPortReefMist(row.x,row.z,meta.portBank,
      meta.playerX,meta.playerZ,meta.bossX??meta.playerX,meta.bossZ??meta.playerZ):0;
    const warmth=reef?(wet.night.value?(row.portHighReef?-3:-2):-4):(lit?lightAt(row,meta):-1);
    const alpha=row.kind==='lantern-glow'&&(meta.candidateMask&Candidate.motion)?row.alpha*lanternPulse(meta.ambientTime,row.x,row.z):row.alpha;
    batch.style.setXYZ(i,alpha,reef?reefMist:row.white||0,warmth);
    batch.mesh.geometry.attributes.atlasRect.setX(i,slot);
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
    }
    mesh.renderOrder=sequence;
    mesh.visible=true;
  }
  function nextBatch(index, blend, needed = 32) {
    let batch = batches[index];
    if (!batch || needed > batch.capacity) {
      const capacity = Math.min(CAPACITY, 2 ** Math.ceil(Math.log2(Math.max(32, needed))));
      const {material,maps} = batch ? {material:batch.mesh.material,maps:batch.maps} : spriteMaterial(empty,lighting,wet);
      if (batch) {
        batch.mesh.removeFromParent();
        batch.mesh.geometry.dispose();
        batch.mesh.dispose();
      }
      const mesh = makeBatch(scene,plane,material,capacity,true);
      allocatedSlots += capacity;
      const uv = new T.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage);
      const style = new T.InstancedBufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage);
      mesh.geometry.setAttribute('spriteUV',uv);
      mesh.geometry.setAttribute('spriteStyle',style);
      batch = {mesh,uv,style,maps,capacity,sources:[],count:0};
      batches[index] = batch;
    }
    batch.count = 0;
    batch.sources.length = 0;
    batch.blend = blend;
    batch.mesh.material.blending = blend==='lighter'?T.AdditiveBlending:T.NormalBlending;
    batch.mesh.renderOrder = SPRITE_PASS+index*2;
    return batch;
  }
  function flush(batch) {
    if (!batch) return;
    for (let i=0;i<SLOTS;i++) batch.maps[i].value=batch.sources[i] || empty;
    for (const attr of [batch.uv,batch.style]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0,batch.count*attr.itemSize);
      attr.needsUpdate = true;
    }
    bufferBytes += flushBatch(batch.mesh,batch.count) + batch.count*28;
    instanceCount += batch.count;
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

  const extension = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  let gpuQuery, disjoint = 0, disposed = false;
  const gpu = [];
  function render(view, physicalWidth, physicalHeight) {
    if (gl.isContextLost()) throw new Error('WebGL context lost');
    frame++;
    allocatedSlots = uploaded = uploadBytes = bufferBytes = instanceCount = 0;placement={};uploadByKind={};
    const start = performance.now(), meta = view.meta, cam = meta.camera;
    const mask=visualMask(meta.visualMask),candidate=candidateMask(meta.candidateMask);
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
    air.camera.value.set(cam.x,cam.z,cam.width,cam.height);air.player.value.set(meta.playerX,meta.playerZ);air.boss.value.set(meta.bossX??meta.playerX,meta.bossZ??meta.playerZ);
    setStyle(meta.visualStyle);
    if (physicalWidth!==width || physicalHeight!==height) {
      width=physicalWidth; height=physicalHeight;
      renderer.setSize(width,height,false);
    }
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
        lamp.position.set(point.x,64,point.z+10);
        if(candidate&Candidate.motion)lamp.intensity*=1+.45*(lanternPulse(meta.ambientTime,point.x,point.z)-1);
      }
    }
    if (!mist) {mist=environment(scene,{},null);mist.makeMist();for(const layer of mist.mistLayers)layer.material.uniforms.tint.value.setHex(palette.mist);}
    for (const [i,layer] of mist.mistLayers.entries()) {
      layer.visible = meta.fog > 0;
      layer.position.x = cam.x;
      layer.position.z = cam.z-650+i*650;
      const u = layer.material.uniforms;
      u.time.value = meta.time;
      u.strength.value = meta.fog * (mask&Visual.atmosphere?[1.35,.83,.48][i]:(i===0?1.15:.8));
      u.tint.value.setHex(mask&Visual.atmosphere?0x879eae:palette.mist);
      u.actor.value.set(meta.playerX,meta.playerZ);
      u.bossPos.value.set(meta.bossX??meta.playerX,meta.bossZ??meta.playerZ);
      layer.renderOrder = (mask&Visual.atmosphere?20:10000)+i;
    }
    ordered.length = 0;
    for (let i=0;i<view.count;i++) ordered.push(view.rows[i]);
    ordered.sort(order);
    // A blend change or a painted portrait ends a draw batch. Count an upper bound
    // on its instances so a one-sprite draw need not allocate 2,048 matrix/UV slots.
    if (touchDevice) {
      hintSpriteBatches(ordered,row=>isSolid(row)?(row.kind==='terrain'?0:2):
        paintedActors.has(row.kind) && row.id && row.box.u==null?2:1,
        row=>textureKey(imageFor(row.image)),SLOTS,CAPACITY);
    } else {
      let run = 0, followingBlend;
      for (let i=ordered.length-1;i>=0;i--) {
        const row = ordered[i];
        if (isSolid(row)) continue;
        if (paintedActors.has(row.kind) && row.id && row.box.u==null) { run=0; continue; }
        run = run && row.blend===followingBlend ? Math.min(CAPACITY,run+1) : 1;
        row.batchCapacityHint=run;
        followingBlend=row.blend;
      }
    }
    let batch = null, index = 0, sequence=SPRITE_PASS, shadowKey = '0';
    for (const row of ordered) {
      if (isSolid(row)) {
        const mesh = putSolid(row,candidate,meta);
        if (mesh.castShadow) shadowKey += '|'+row.key;
        if (row.kind!=='terrain') {
          flush(batch); batch = null;
          mesh.renderOrder = sequence++;
        }
        continue;
      }
      if(paintedActors.has(row.kind) && row.id && row.box.u==null) {
        flush(batch);batch=null;
        putPortrait(row,meta,sequence++);
        continue;
      }
      const map = texture(row.image,row.revision,row.kind,row.phase);
      const lit = row.pass===Pass.actor && characterKinds.has(row.kind);
      if (!batch || batch.blend!==row.blend || batch.count===batch.capacity ||
          (!batch.sources.includes(map) && batch.sources.length===SLOTS)) {
        flush(batch);
        batch = nextBatch(index++,row.blend,row.batchCapacityHint);
        batch.mesh.renderOrder=sequence++;
      }
      let slot = batch.sources.indexOf(map);
      if (slot<0) slot = batch.sources.push(map)-1;
      write(batch,row,batch.count++,slot,meta,lit);
    }
    flush(batch);
    for (let i=index;i<batches.length;i++) batches[i].mesh.visible = false;
    for (const [key,entry] of portraits) {
      entry.mesh.visible=entry.seen===frame;
      if(frame-entry.seen>180){remove(entry.mesh);portraits.delete(key);}
    }
    if (batches.length>index+12) for (const stale of batches.splice(index+12)) remove(stale.mesh);
    for (const [key,entry] of solids) {
      entry.mesh.visible = entry.seen===frame;
      if (frame-entry.seen>180) {remove(entry.mesh);solids.delete(key);}
    }
    if (sx!==shadowX || sz!==shadowZ || shadowKey!==shadows) {
      shadowX=sx; shadowZ=sz; shadows=shadowKey;
      renderer.shadowMap.needsUpdate = true;
    }
    if (frame%120===0 || (textureBytes>textureBudget && frame%30===0)) trimTextures();
    if (gpuQuery && gl.getQueryParameter(gpuQuery,gl.QUERY_RESULT_AVAILABLE)) {
      if (gl.getParameter(extension.GPU_DISJOINT_EXT)) disjoint++;
      else {gpu.push(gl.getQueryParameter(gpuQuery,gl.QUERY_RESULT)/1e6); if (gpu.length>3000) gpu.shift();}
      gl.deleteQuery(gpuQuery);gpuQuery=null;
    }
    const timed = extension && !gpuQuery && frame%10===0;
    if (timed) {gpuQuery=gl.createQuery();gl.beginQuery(extension.TIME_ELAPSED_EXT,gpuQuery);}
    const ready = performance.now();
    try {renderer.render(scene,camera);}
    finally {if (timed) gl.endQuery(extension.TIME_ELAPSED_EXT);}
    if (gl.isContextLost()) throw new Error('WebGL context lost');
    for(const mesh of warmMeshes.splice(0)) remove(mesh);
    return {prepareMs:ready-start,submitMs:performance.now()-ready,calls:renderer.info.render.calls,
      triangles:renderer.info.render.triangles,batches:index,instances:instanceCount,bufferBytes,allocatedSlots,uploaded,uploadBytes,uploadByKind,
      textureCount:textures.size,textureBytes,textureBudget,textureEvictions,reuploads,reuploadBytes,
      solids:solids.size,shadowMap:!!sun.shadow.map,placement,visualStyle:styleId,visualMask:mask,candidateMask:candidate,spaceMask:0,depthProfile:profile.id,spaceStats:meta.spaceStats,...(wet&&{portWet:wet.strength.value,portWater:wet.water.value,portNight:wet.night.value,portMist:wet.mist.value,portSeaTime:wet.time.value,portBank:wet.bank.value.toArray()})};
  }
  function trimTextures() {
    const retained=new Set([...replacements.values(),...[...solids.values()].map(row=>row.image)]
      .map(image=>textureKey(imageFor(image))));
    const cold=coldTextureCandidates(textures,retained,frame);
    for(const [key,entry] of cold) {
      if(textureBytes<=textureBudget && !(entry.dynamic && frame-entry.seen>360)) continue;
      discardTexture(key,entry);
      evictedKeys(key).add(key);
      textureEvictions++;
      if(traffic)transfer(entry.kind)[1]++;
    }
  }
  function dispose() {
    disposed=true;
    for(const mesh of warmMeshes.splice(0)) remove(mesh);
    for (const batch of batches) remove(batch.mesh);
    for (const entry of solids.values()) remove(entry.mesh);
    for (const entry of portraits.values()) remove(entry.mesh);
    for (const layer of mist?.mistLayers||[]) remove(layer);
    for (const entry of textures.values()) entry.map.dispose();
    if (gpuQuery) gl.deleteQuery(gpuQuery);
    sun.shadow.dispose();plane.dispose();empty.dispose();renderer.dispose();renderer.forceContextLoss();
  }
  function warm(image,kind){
    if(disposed||gl.isContextLost())return 0;
    const source=imageFor(image),bytes=(source.naturalWidth||source.width)*(source.naturalHeight||source.height)*4;
    if(!bytes || textures.has(textureKey(source)) || textureBytes+bytes>textureBudget)return 0;
    texture(source,0,kind);return bytes;
  }
  return {render,preload,dispose,warm,
    profile(active){traffic=active?{}:null;},
    readTraffic(){const result=traffic;traffic={};return result;},
    get startup(){return startup;},get programs(){return renderer.info.programs.length;},
    get uploadedBytes(){return lifetimeUploadBytes;}, get evictions(){return textureEvictions;},
    diagnostics:()=>({gpu:[...gpu],disjoint,uploadEvents:[...uploadEvents]})};
}
