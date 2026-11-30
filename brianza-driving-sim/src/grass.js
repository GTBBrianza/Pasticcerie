import * as THREE from 'three';

// Prati stilizzati: ciuffi d'erba veri attorno alla telecamera (stile "Stilizzato").
// Idee prese da progetti three.js open source di erba stilizzata (three-stylized, MIT;
// threejs-grass-water-shaders, MIT), qui riscritte per il gioco:
//  - ciuffi di 3 fili ripetuti con un solo disegno (InstancedMesh), solo dove la mappa del suolo dice
//    prato, parco, giardino, campo sportivo, pascolo o campo coltivato, e mai su strade e marciapiedi;
//  - colore che sfuma dalla base scura alla punta chiara, tinta per tipo di prato e per ciuffo;
//  - luce "appiattita" verso l'alto (niente sfarfallio da filo a filo), ombre del sole, luce che
//    passa attraverso i fili guardando verso il sole (controluce);
//  - vento coerente in tutto il prato (raffiche che scorrono), piu' forte in punta;
//  - verso il bordo del raggio i fili si abbassano fino a sparire: nessun taglio netto.
// Il suolo e' diviso in celle da 6 m calcolate una volta (poche per fotogramma) e riusate.
const CELL = 6;
const KIND = {
  grass: [1.0, 1.0, 1.0, 1.4], meadow: [1.12, 1.0, 0.8, 1.2], park: [0.95, 1.05, 1.0, 1.5], garden: [0.95, 1.05, 1.0, 1.3],
  recreation_ground: [0.9, 1.08, 1.0, 1.4], village_green: [0.95, 1.05, 1.0, 1.4], cemetery: [0.95, 1.0, 1.0, 0.8],
  flowerbed: [0.95, 1.05, 0.95, 1.5], farmland: [1.3, 1.08, 0.6, 0.9], orchard: [1.05, 1.0, 0.85, 1.0], scrub: [1.0, 0.95, 0.8, 0.9],
};

function tuftGeometry() {
  // 3 fili incrociati, 3 tratti ciascuno, che si assottigliano fino alla punta (uv.y = altezza)
  const pos = [], uv = [], nor = [], idx = [];
  for (let b = 0; b < 3; b++) {
    const a = b * Math.PI / 3 + 0.3, ca = Math.cos(a), sa = Math.sin(a), lean = (b - 1) * 0.12, base = pos.length / 3;
    const off = [[0.05, 0.03], [-0.04, 0.05], [0.0, -0.05]][b];
    const H = [0, 0.35, 0.7, 1], W = [0.05, 0.042, 0.026, 0];
    for (let k = 0; k < 4; k++) {
      const y = H[k], w = W[k], dz = lean * y * y;
      const cx = off[0] - sa * dz, cz = off[1] + ca * dz;
      if (k < 3) { pos.push(cx - ca * w, y, cz - sa * w, cx + ca * w, y, cz + sa * w); uv.push(0, y, 1, y); nor.push(sa, 0.5, -ca, sa, 0.5, -ca); }
      else { pos.push(cx, y, cz); uv.push(0.5, 1); nor.push(sa, 0.5, -ca); }
    }
    for (let k = 0; k < 2; k++) { const i = base + k * 2; idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); }
    idx.push(base + 4, base + 5, base + 6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

const VERT = `
  #include <common>
  #include <fog_pars_vertex>
  #include <shadowmap_pars_vertex>
  uniform float uTime; uniform vec3 uCenter; uniform float uRadius; uniform vec2 uWind;
  varying float vH; varying vec3 vTint; varying vec3 vWorld;
  void main() {
    vH = uv.y; vTint = instanceColor;
    mat4 im = modelMatrix * instanceMatrix;
    vec3 base = (im * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    float fade = 1.0 - smoothstep(uRadius * 0.62, uRadius, distance(base.xz, uCenter.xz));
    vec3 p = position; p.y *= fade; p.xz *= mix(0.5, 1.0, fade);
    vec4 wp = im * vec4(p, 1.0);
    // raffiche che scorrono sul prato (due onde), piu' forti in punta
    float g = sin(dot(base.xz, vec2(0.11, 0.07)) + uTime * 1.6) * 0.6 + sin(dot(base.xz, vec2(-0.05, 0.13)) * 1.9 + uTime * 2.7) * 0.4;
    float bend = (0.3 + 0.7 * (0.5 + 0.5 * g)) * uv.y * uv.y * fade;
    wp.xz += uWind * bend * 0.32; wp.y -= length(uWind) * bend * 0.05;
    vWorld = wp.xyz;
    vec4 mvPosition = viewMatrix * wp;
    gl_Position = projectionMatrix * mvPosition;
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
      #pragma unroll_loop_start
      for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) { vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * wp; }
      #pragma unroll_loop_end
    #endif
    #include <fog_vertex>
  }`;
const FRAG = `
  #include <common>
  #include <packing>
  #include <fog_pars_fragment>
  #include <shadowmap_pars_fragment>
  uniform vec3 uSunDir; uniform vec3 uSun; uniform vec3 uSky; uniform vec3 uGround; uniform vec3 uBottom; uniform vec3 uTop;
  varying float vH; varying vec3 vTint; varying vec3 vWorld;
  void main() {
    float t = smoothstep(0.0, 1.0, vH);
    vec3 col = mix(uBottom, uTop, t) * vTint;
    float shadow = 1.0;
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
      DirectionalLightShadow ds = directionalLightShadows[ 0 ];
      shadow = getShadow( directionalShadowMap[ 0 ], ds.shadowMapSize, ds.shadowIntensity, ds.shadowBias, ds.shadowRadius, vDirectionalShadowCoord[ 0 ] );
    #endif
    // luce verso l'alto (come il suolo sotto), un po' piu' chiara in punta; controluce
    float ndl = max(uSunDir.y, 0.0) * 0.75 + 0.25;
    vec3 light = uSun * ndl * mix(0.35, 1.0, shadow) + mix(uGround, uSky, 0.35 + 0.65 * t);
    vec3 V = normalize(cameraPosition - vWorld);
    float back = pow(max(dot(V, -uSunDir), 0.0), 3.0) * t * shadow;
    gl_FragColor = vec4(col * light * RECIPROCAL_PI + uSun * col * back * 0.35, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

export class GrassField {
  constructor(scene, terrain, roads, { radius = 50, density = 1.3, cap = 14000 } = {}) {
    this.T = terrain; this.R = roads; this.radius = radius; this.density = density; this.cap = cap;
    this.cells = new Map(); this.queue = []; this.last = null; this.dirty = true;
    this.uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.lights, THREE.UniformsLib.fog, {
      uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uRadius: { value: radius }, uWind: { value: new THREE.Vector2(0.6, 0.3) },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSun: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uGround: { value: new THREE.Color() },
      uBottom: { value: new THREE.Color(0.035, 0.11, 0.02) }, uTop: { value: new THREE.Color(0.3, 0.58, 0.1) },
    }]);
    const mat = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, lights: true, fog: true, side: THREE.DoubleSide });
    this.mesh = new THREE.InstancedMesh(tuftGeometry(), mat, cap);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.castShadow = false;
    scene.add(this.mesh);
  }

  // ciuffi di una cella: [x, y, z, rotazione, altezza, r, g, b] per ciuffo
  buildCell(ci, cj) {
    const T = this.T, R = this.R, x0 = ci * CELL, z0 = cj * CELL;
    let seed = (ci * 73856093) ^ (cj * 19349663);
    const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    // strade vicine alla cella (con marciapiedi e cordoli): i ciuffi li evitano
    const segs = [];
    R.segmentsNear(x0 + CELL / 2, z0 + CELL / 2, CELL * 0.75 + 12, (wi, k) => segs.push([wi, k]));
    const out = [], n = Math.round(CELL * CELL * this.density);
    for (let q = 0; q < n; q++) {
      const x = x0 + rnd() * CELL, z = z0 + rnd() * CELL, r1 = rnd(), r2 = rnd(), r3 = rnd();
      const kind = KIND[T.landClass(x, z)];
      if (!kind || r1 > kind[3] / 1.5) continue;
      let ok = true;
      for (const [wi, k] of segs) { const pr = R.projectOnSeg(wi, k, x, z); if (pr.d < R.ways[wi].width / 2 + 3.4) { ok = false; break; } }
      if (!ok) continue;
      const v = 0.85 + r3 * 0.3;
      out.push(x, T.height(x, z) - 0.02, z, r2 * 6.283, 0.28 + r2 * 0.3 + (kind === KIND.meadow ? 0.12 : 0), kind[0] * v, kind[1] * v, kind[2] * v);
    }
    return new Float32Array(out);
  }

  // sun: luce del sole, hemi: cielo; ogni fotogramma
  update(dt, cam, sky, windT) {
    const U = this.uniforms;
    U.uTime.value += dt;
    U.uSunDir.value.copy(sky.sunDir);
    U.uSun.value.copy(sky.sun.color).multiplyScalar(sky.sun.intensity);
    U.uSky.value.copy(sky.hemi.color).multiplyScalar(sky.hemi.intensity);
    U.uGround.value.copy(sky.hemi.groundColor).multiplyScalar(sky.hemi.intensity);
    const w = 0.45 + 0.55 * (windT || 0); U.uWind.value.set(0.8 * w, 0.45 * w);
    // celle mancanti attorno alla telecamera: poche per fotogramma
    const rad = this.radius, c0 = Math.floor((cam.x - rad) / CELL), c1 = Math.floor((cam.x + rad) / CELL), r0 = Math.floor((cam.z - rad) / CELL), r1 = Math.floor((cam.z + rad) / CELL);
    let built = 0;
    for (let j = r0; j <= r1 && built < 30; j++) for (let i = c0; i <= c1 && built < 30; i++) {
      const key = i + ',' + j;
      if (this.cells.has(key)) continue;
      if (Math.hypot((i + 0.5) * CELL - cam.x, (j + 0.5) * CELL - cam.z) > rad + CELL) continue;
      if (!this.T.tileAt || !this.T.tileAt((i + 0.5) * CELL, (j + 0.5) * CELL)) continue;   // tessera del suolo non ancora caricata
      this.cells.set(key, { i, j, d: this.buildCell(i, j) }); built++; this.dirty = true;
    }
    const moved = !this.last || Math.hypot(cam.x - this.last.x, cam.z - this.last.z) > 4;
    if (!moved && !this.dirty) return;
    this.last = { x: cam.x, z: cam.z }; this.dirty = false;
    U.uCenter.value.set(cam.x, 0, cam.z);
    // ciuffi delle celle nel raggio
    const M = this.mesh, A = M.instanceMatrix.array, C = M.instanceColor.array;
    let n = 0;
    for (let j = r0; j <= r1; j++) for (let i = c0; i <= c1; i++) {
      const cc = this.cells.get(i + ',' + j);
      if (!cc) continue;
      const cell = cc.d;
      for (let q = 0; q < cell.length && n < this.cap; q += 8) {
        const dx = cell[q] - cam.x, dz = cell[q + 2] - cam.z;
        if (dx * dx + dz * dz > rad * rad) continue;
        const h = cell[q + 4], s = 1.9, c = Math.cos(cell[q + 3]), si = Math.sin(cell[q + 3]), o = n * 16;
        A[o] = c * s; A[o + 1] = 0; A[o + 2] = -si * s; A[o + 3] = 0;
        A[o + 4] = 0; A[o + 5] = h; A[o + 6] = 0; A[o + 7] = 0;
        A[o + 8] = si * s; A[o + 9] = 0; A[o + 10] = c * s; A[o + 11] = 0;
        A[o + 12] = cell[q]; A[o + 13] = cell[q + 1]; A[o + 14] = cell[q + 2]; A[o + 15] = 1;
        C[n * 3] = cell[q + 5]; C[n * 3 + 1] = cell[q + 6]; C[n * 3 + 2] = cell[q + 7];
        n++;
      }
    }
    M.count = n; M.instanceMatrix.needsUpdate = true; M.instanceColor.needsUpdate = true;
    // celle lontane: si dimenticano
    if (this.cells.size > 1800) for (const [k, c] of this.cells) if (Math.hypot((c.i + 0.5) * CELL - cam.x, (c.j + 0.5) * CELL - cam.z) > rad * 2.5) this.cells.delete(k);
  }
}
