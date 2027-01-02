// Single-atlas, 1-draw-call Three.js GPU skeletal rig for S1 Dual-Lantern Nekomata.
// Matches ART05/ART06/ART07 actor shader contract (0 B/frame texture upload, supports hit-flash).
export function createRig(T, scene, opts = {}) {
  const diagKey = opts.diagKey || 'M7_CAT';
  const meshes = new Map();
  let active = null, last = -1;

  function init(r, map) {
    const [W, H] = r.canvas, positions = [], uv = [], slot = [], idx = [];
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
      opacity8: { value: 1 },
      bones: { value: new Float32Array(r.parts.length * 6) },
    };
    const mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, premultipliedAlpha: true, uniforms,
      side: T.DoubleSide, forceSinglePass: true,
      blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
      vertexShader: `attribute float slot;
        uniform vec3 bones[${r.parts.length * 2}];
        uniform float flip;
        varying vec2 tex;
        void main(){
          int i = int(slot) * 2;
          vec3 p = vec3(position.xy, 1.);
          vec2 xy = vec2(dot(bones[i], p), dot(bones[i + 1], p)) / vec2(${W}., ${H}.) - .5;
          tex = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(xy.x * flip, -xy.y, 0., 1.);
        }`,
      fragmentShader: `uniform sampler2D atlas;
        uniform vec3 ink;
        uniform float flash, opacity8;
        varying vec2 tex;
        void main(){
          vec4 c = texture2D(atlas, tex);
          c.a *= opacity8;
          if (c.a < .025) discard;
          gl_FragColor = vec4(mix(c.rgb * ink, vec3(1.), flash), c.a);
          #include <colorspace_fragment>
          gl_FragColor.rgb *= gl_FragColor.a;
        }`,
    });
    const mesh = new T.Mesh(geo, mat);
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.onAfterRender = (renderer) => {
      const s = window[diagKey];
      if (s) { s.draws++; s.sceneCalls = renderer.info.render.calls; }
    };
    scene.add(mesh);
    const entry = { mesh, uniforms };
    meshes.set(r, entry);
    return entry;
  }

  function update(r, pose, map, optsIn = {}) {
    let entry = meshes.get(r);
    if (!entry) entry = init(r, map);
    if (active && active !== entry) active.mesh.visible = false;
    active = entry;
    const { mesh, uniforms: u } = entry;
    mesh.visible = true;mesh.renderOrder=optsIn.seq;
    if (optsIn.matrix) { mesh.matrix.copy(optsIn.matrix); mesh.matrixWorldNeedsUpdate = true; }
    else { mesh.matrix.identity(); mesh.matrixWorldNeedsUpdate = true; }
    u.atlas.value = map;
    u.flip.value = optsIn.flip ?? 1;
    u.flash.value = optsIn.flash ?? 0;
    u.opacity8.value = optsIn.alpha ?? 1;
    if (optsIn.ink) u.ink.value.set(optsIn.ink[0], optsIn.ink[1], optsIn.ink[2]);
    else u.ink.value.set(1, 1, 1);
    for (const l of r.parts) {
      const [a, b, c, d, x, y] = pose.m[l.id];
      u.bones.value.set([a, c, x, b, d, y], l.order * 6);
    }
    const s = window[diagKey];
    if (s) {
      const frame = optsIn.frame ?? (last + 1);
      if (last !== frame) s.frames++;
      s.last = pose.action;
      s.phase = pose.phase;
      last = frame;
    }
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

  return { update, dispose, hide(){if(active)active.mesh.visible=false} };
}
