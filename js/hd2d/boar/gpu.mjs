// Reusable single-atlas GPU skeletal rig renderer (ART05/ART06/ART07 contract).
// Fixed BufferGeometry + affine 2x3 vertex bone uniforms, 1 static atlas texture, 1 draw call/frame, 0 B/frame texture upload.
export function createRig(T, scene, opts = {}) {
  const rigKey = opts.rigKey || 'rig7';
  const diagKey = opts.diagKey || 'M7_BOAR';
  const meshes = new Map();
  let active = null;
  let last = -1;

  function init(r, map) {
    const [W, H] = r.canvas;
    const positions = [];
    const uv = [];
    const slot = [];
    const idx = [];
    for (const { order: i, xy: [x, y], size: [w, h], uv: [u, v, du, dv] } of r.parts) {
      const k = i * 4;
      for (const [a, b] of [[0, 1], [1, 1], [0, 0], [1, 0]]) {
        positions.push(x + a * w, y + b * h, 0);
        uv.push(u + a * du, 1 - v - b * dv);
        slot.push(i);
      }
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
    const geo = new T.BufferGeometry();
    for (const [name, arr, n] of [['position', positions, 3], ['uv', uv, 2], ['slot', slot, 1]]) {
      geo.setAttribute(name, new T.Float32BufferAttribute(arr, n));
    }
    geo.setIndex(idx);

    const uniforms = {
      atlas: { value: map },
      flip: { value: 1 },
      ink: { value: new T.Vector3(1, 1, 1) },
      flash: { value: 0 },
      opacityRig: { value: 1 },
      bones: { value: new Float32Array(r.parts.length * 6) },
    };

    const mat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      premultipliedAlpha: true,
      uniforms,
      side: T.DoubleSide,
      forceSinglePass: true,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      vertexShader: `attribute float slot;
        uniform vec3 bones[${r.parts.length * 2}];
        uniform float flip;
        varying vec2 tex;
        void main(){
          int i = int(slot) * 2;
          vec3 p = vec3(position.xy, 1.0);
          vec2 xy = vec2(dot(bones[i], p), dot(bones[i + 1], p)) / vec2(${W}.0, ${H}.0) - 0.5;
          tex = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(xy.x * flip, -xy.y, 0.0, 1.0);
        }`,
      fragmentShader: `uniform sampler2D atlas;
        uniform vec3 ink;
        uniform float flash, opacityRig;
        varying vec2 tex;
        void main(){
          vec4 c = texture2D(atlas, tex);
          c.a *= opacityRig;
          if(c.a < 0.025) discard;
          gl_FragColor = vec4(mix(c.rgb * ink, vec3(1.0), flash) * c.a, c.a);
          #include <colorspace_fragment>
        }`,
    });

    const mesh = new T.Mesh(geo, mat);
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.onAfterRender = (renderer) => {
      const s = typeof window !== 'undefined' ? window[diagKey] : null;
      if (s) {
        s.draws = (s.draws || 0) + 1;
        s.sceneCalls = renderer.info.render.calls;
      }
    };
    scene.add(mesh);
    const entry = { mesh, uniforms };
    meshes.set(r, entry);
    return entry;
  }

  function applyBones(r, entry, poseMatrices) {
    const bones = entry.uniforms.bones.value;
    for (const l of r.parts) {
      const [a, b, c, d, x, y] = poseMatrices[l.id];
      bones.set([a, c, x, b, d, y], l.order * 6);
    }
  }

  // Runtime HD-2D actor hook (drop-in compatible with pilot-art05 / pilot-art06)
  function update(row, map, matrix, flip, w, palette, seq, frame) {
    const { rig: r, current } = row.image[rigKey];
    let entry = meshes.get(r);
    if (!entry) entry = init(r, map);
    if (active && active !== entry) active.mesh.visible = false;
    active = entry;
    const { mesh, uniforms: u } = entry;
    mesh.visible = true;
    mesh.renderOrder = seq;
    mesh.matrix.copy(matrix);
    mesh.matrixWorldNeedsUpdate = true;
    u.atlas.value = map;
    u.flip.value = flip;
    u.flash.value = row.white || 0;
    u.opacityRig.value = row.alpha ?? 1;
    if (palette?.actorGain && palette?.actorBase) {
      u.ink.value.fromArray(palette.actorGain).multiplyScalar(w).add({
        x: palette.actorBase[0],
        y: palette.actorBase[1],
        z: palette.actorBase[2],
      });
    } else {
      u.ink.value.set(1, 1, 1);
    }
    applyBones(r, entry, current.m);
    const s = typeof window !== 'undefined' ? window[diagKey] : null;
    if (s) {
      if (last !== frame) s.frames = (s.frames || 0) + 1;
      if (current.action) s.moves[current.action] = (s.moves[current.action] || 0) + 1;
      s.phase = current.phase;
      s.last = current.action;
    }
    last = frame;
  }

  // Standalone preview helper (same 1-DC GPU shader & zero texture upload)
  function updateDirect(r, map, poseMatrices, directOpts = {}) {
    let entry = meshes.get(r);
    if (!entry) entry = init(r, map);
    if (active && active !== entry) active.mesh.visible = false;
    active = entry;
    const { mesh, uniforms: u } = entry;
    mesh.visible = true;
    if (directOpts.matrix) {
      mesh.matrix.copy(directOpts.matrix);
    } else {
      mesh.matrix.identity();
    }
    mesh.matrixWorldNeedsUpdate = true;
    u.atlas.value = map;
    u.flip.value = directOpts.flip ?? 1;
    u.flash.value = directOpts.flash ?? 0;
    u.opacityRig.value = directOpts.opacity ?? 1;
    u.ink.value.set(1, 1, 1);
    applyBones(r, entry, poseMatrices);
    return entry;
  }

  function dispose() {
    for (const { mesh } of meshes.values()) {
      scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    meshes.clear();
    active = null;
  }

  return {
    update,
    updateDirect,
    dispose,
    endFrame(frame) {
      if (active) active.mesh.visible = last === frame;
    },
  };
}
