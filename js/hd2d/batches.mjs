import * as THREE from './vendor/three.module.js';

export const MAX_ENEMIES = 500;
export const MAX_GEMS = 512;

export function enemyFrames(images) {
  const keys = ['ghost', 'runner'];
  const motion = {
    ghost: [[247,50,550,742], [1032,148,690,660]],
    runner: [[26,198,820,492], [904,239,848,442]],
  };
  for (const type of keys.slice()) {
    const sheet = images[`${type}Motion`];
    motion[type].forEach(([x,y,w,h], i) => {
      const frame = document.createElement('canvas');
      const sx = sheet.width/1774, sy = sheet.height/887;
      frame.width = Math.ceil(w*sx);
      frame.height = Math.ceil(h*sy);
      frame.getContext('2d').drawImage(sheet, x*sx, y*sy, w*sx, h*sy, 0, 0, frame.width, frame.height);
      const key = `${type}${i+1}`;
      images[key] = frame;
      keys.push(key);
    });
  }
  return keys;
}

export function makeAtlas(images, keys) {
  const atlas = document.createElement('canvas');
  atlas.width = 1536;
  atlas.height = 1024;
  const padding = 16;
  const ctx = atlas.getContext('2d');
  const frames = {};
  let x = padding, y = padding, rowHeight = 0;
  for (const key of keys) {
    const img = images[key], w = img.width, h = img.height;
    if (x+w+padding > atlas.width) {
      x = padding;
      y += rowHeight+2*padding;
      rowHeight = 0;
    }
    if (y+h+padding > atlas.height) throw new Error('Enemy atlas capacity exceeded');
    // Clamp each tile independently when bilinear filtering samples past its edge.
    for (const [sx, sw, dx, dw] of [[0,1,x-padding,padding],[0,w,x,w],[w-1,1,x+w,padding]]) {
      for (const [sy, sh, dy, dh] of [[0,1,y-padding,padding],[0,h,y,h],[h-1,1,y+h,padding]]) {
        ctx.drawImage(img,sx,sy,sw,sh,dx,dy,dw,dh);
      }
    }
    frames[key] = [x/atlas.width, 1-(y+h)/atlas.height, w/atlas.width, h/atlas.height];
    rowHeight = Math.max(rowHeight,h);
    x += w+2*padding;
  }
  const texture = new THREE.CanvasTexture(atlas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return {texture,frames};
}

export function atlasMaterial(Material, map) {
  const material = new Material({map, transparent:true, alphaTest:.035, depthWrite:false,
    side:THREE.DoubleSide, forceSinglePass:true});
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec4 atlasRect;\n'+shader.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\nvMapUv = atlasRect.xy + vMapUv * atlasRect.zw;');
  };
  return material;
}

export function originalTexturesMaterial(Material, maps) {
  const material = new Material({map:maps[0],transparent:true,alphaTest:.035,depthWrite:false,
    side:THREE.DoubleSide,forceSinglePass:true});
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec4 atlasRect;\nflat varying float spriteFrame;\n'+shader.vertexShader
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nspriteFrame = atlasRect.x;\n'
        +'if (atlasRect.z < 0.0) vMapUv.x = 1.0 - vMapUv.x;');
    const declarations = maps.map((map,i) => {
      shader.uniforms['spriteMap'+i] = {value:map};
      return 'uniform sampler2D spriteMap'+i+';';
    }).join('\n');
    const choices = maps.map((_,i) => (i?'else ':'')+'if (spriteFrame < '+(i+.5)+') '
      +'diffuseColor *= textureGrad(spriteMap'+i+', vMapUv, spriteDx, spriteDy);').join('\n');
    shader.fragmentShader = 'flat varying float spriteFrame;\n'+declarations+'\n'+shader.fragmentShader
      .replace('#include <map_fragment>', 'vec2 spriteDx = dFdx(vMapUv), spriteDy = dFdy(vMapUv);\n'+choices);
  };
  return material;
}

export function makeBatch(scene, plane, material, capacity, usesAtlas = false) {
  const geometry = usesAtlas ? plane.clone() : plane;
  if (usesAtlas) geometry.setAttribute('atlasRect', new THREE.InstancedBufferAttribute(
    new Float32Array(capacity*4), 4).setUsage(THREE.DynamicDrawUsage));
  const mesh = new THREE.InstancedMesh(geometry,material,capacity);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.userData.matrixRange = {start:0,count:0};
  if (usesAtlas) mesh.userData.atlasRange = {start:0,count:0};
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.visible = false;
  scene.add(mesh);
  return mesh;
}

function stageRange(attribute, range, count) {
  range.count = count*attribute.itemSize;
  attribute.clearUpdateRanges();
  attribute.updateRanges.push(range);
  attribute.needsUpdate = true;
  return range.count*Float32Array.BYTES_PER_ELEMENT;
}

export function flushBatch(mesh, count) {
  mesh.count = count;
  mesh.visible = count > 0;
  if (!count) return 0;
  let bytes = stageRange(mesh.instanceMatrix,mesh.userData.matrixRange,count);
  if (mesh.userData.atlasRange) bytes += stageRange(mesh.geometry.attributes.atlasRect,mesh.userData.atlasRange,count);
  return bytes;
}

export function gemArt(paint) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(2,0,0,2,48,48);
  paint(ctx,9,.9);
  return canvas;
}
