import * as THREE from './vendor/three.module.js';
import { K, C as cos } from './contract.mjs';

// The V0.3 approved relief bands and three world mist sheets.
export const MIST_NOISE_SIZE=256, MIST_NOISE_PERIOD=32;
export const MIST_NOISE_BYTES=MIST_NOISE_SIZE**2;
let noiseData;
export function makeMistNoiseData(){
 const size=MIST_NOISE_SIZE, period=MIST_NOISE_PERIOD, data=new Uint8Array(MIST_NOISE_BYTES);
 const hash=(x,y)=>{const v=Math.sin(x*127.1+y*311.7)*43758.5453;return v-Math.floor(v);};
 const grid=Float64Array.from({length:period**2},(_,i)=>hash(i%period,Math.floor(i/period)));
 const h=(x,y)=>grid[(y%period)*period+x%period];
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=x*period/size,v=y*period/size,i=Math.floor(u),j=Math.floor(v);
  const fx=u-i,fy=v-j,sx=fx*fx*(3-2*fx),sy=fy*fy*(3-2*fy);
  data[y*size+x]=Math.round(255*(h(i,j)*(1-sx)*(1-sy)+h(i+1,j)*sx*(1-sy)+h(i,j+1)*(1-sx)*sy+h(i+1,j+1)*sx*sy));
 }
 return data;
}
export function environment(scene, images, tex) {
 const mistLayers=[];
 const profiles={
  shop:{xs:[0,.14,.46,.76,.84,1],ys:[0,.12,.38,.47,.57,.76,1],depth:[
  [-.53,-.53,-.53,-.53,-.66,-.78],[-.44,-.44,-.44,-.44,-.58,-.72],
  [-.17,-.17,-.17,-.17,-.34,-.56],[-.08,-.08,-.08,-.08,-.23,-.48],
  [0,0,0,0,-.16,-.40],[0,0,0,0,-.14,-.36],[0,0,0,0,-.12,-.30]]},
  shrine:{xs:[0,.16,.40,.62,.84,1],ys:[0,.15,.39,.50,.59,.79,1],depth:[
  [-.67,-.63,-.55,-.55,-.55,-.55],[-.57,-.52,-.46,-.46,-.46,-.46],
  [-.34,-.30,-.19,-.16,-.16,-.16],[-.24,-.19,-.07,-.06,-.06,-.06],
  [-.34,-.23,-.08,0,0,0],[-.28,-.17,-.05,0,0,0],[-.22,-.12,0,0,0,0]]}
 };
 function makeRelief(p){
  const {xs,ys,depth}=profiles[p.key],h=p.h,w=h*images[p.key].width/images[p.key].height;
  const pos=[],uv=[],indices=[];
  for(let j=0;j<ys.length;j++)for(let i=0;i<xs.length;i++){
    const screenY=h*(1-ys[j]),z=Math.max(depth[j][i]*w,-screenY/K);const y=Math.max(0,(screenY+K*z)/cos);
   pos.push((xs[i]-.5)*w,y,z);uv.push(xs[i],1-ys[j]);
  }
  for(let j=0;j<ys.length-1;j++)for(let i=0;i<xs.length-1;i++){let a=j*xs.length+i,b=a+1,c=a+xs.length,d=c+1;indices.push(a,c,b,b,c,d)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
  const mat=new THREE.MeshLambertMaterial({map:tex(p.key),alphaTest:.12,side:THREE.DoubleSide});
  const mesh=new THREE.Mesh(g,mat);mesh.position.set(p.x,0,p.z);mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);
  return mesh;
 }
 let noiseTex=null;
 function initMistTexture(upload){
  if(noiseTex)return;
  noiseTex=new THREE.DataTexture(noiseData??=makeMistNoiseData(),MIST_NOISE_SIZE,MIST_NOISE_SIZE,THREE.RedFormat);
  noiseTex.wrapS=noiseTex.wrapT=THREE.RepeatWrapping;
  noiseTex.magFilter=noiseTex.minFilter=THREE.LinearFilter;
  noiseTex.needsUpdate=true;
  upload(noiseTex);
  for(const layer of mistLayers)layer.material.uniforms.noiseTex.value=noiseTex;
 }
 function disposeMistTexture(){
  noiseTex?.dispose();
  noiseTex=null;
  for(const layer of mistLayers)layer.material.uniforms.noiseTex.value=null;
 }
 function makeMist(){
  // Soft, low-altitude atmospheric wash: three world-space sheets, no hard geometry,
  // no high-cost volumetric raymarch and no blur over player or attack art.
  const vertexShader=`varying vec3 vWorld;varying vec2 vUv;void main(){vUv=uv;vWorld=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.);}`;
  const fragmentShader=`varying vec3 vWorld;varying vec2 vUv;uniform float time;uniform float strength;uniform vec3 tint;uniform vec2 actor;uniform vec2 bossPos;uniform float phase;uniform sampler2D noiseTex;uniform float useTex;
  float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
  void main(){vec2 p=vWorld.xz*vec2(.0034,.0072)+vec2(time*.022,phase);float n=useTex>.5?texture2D(noiseTex,p/32.+vec2(.5/256.)).r*.66+texture2D(noiseTex,p*2.1/32.+vec2(.5/256.)).r*.34:noise(p)*.66+noise(p*2.1)*.34;float band=smoothstep(.32,.79,n);float edge=smoothstep(0.,.13,vUv.x)*smoothstep(0.,.13,1.-vUv.x)*smoothstep(0.,.22,vUv.y)*smoothstep(0.,.22,1.-vUv.y);float clearA=smoothstep(75.,245.,distance(vWorld.xz,actor));float clearB=smoothstep(100.,285.,distance(vWorld.xz,bossPos));gl_FragColor=vec4(tint,edge*band*strength*(.32+.68*min(clearA,clearB)));}`;
  for(let i=0;i<3;i++){const mat=new THREE.ShaderMaterial({vertexShader,fragmentShader,transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:{time:{value:0},strength:{value:.1},tint:{value:new THREE.Color(0x9daab2)},actor:{value:new THREE.Vector2()},bossPos:{value:new THREE.Vector2()},phase:{value:i*3.4},noiseTex:{value:null},useTex:{value:0}}});
   const m=new THREE.Mesh(new THREE.PlaneGeometry(2320,760),mat);m.rotation.x=-Math.PI/2;m.position.set(0,8+i*14,-650+i*650);m.renderOrder=20+i;scene.add(m);mistLayers.push(m);}
 }
 return {makeRelief,makeMist,mistLayers,initMistTexture,disposeMistTexture};
}
