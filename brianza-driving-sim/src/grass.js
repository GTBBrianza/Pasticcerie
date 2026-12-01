import * as THREE from 'three';
import { WIND } from './vegetation.js';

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
  flowerbed: [0.95, 1.05, 0.95, 0.45], farmland: [1.3, 1.08, 0.6, 0.9], orchard: [1.05, 1.0, 0.85, 1.0], scrub: [1.0, 0.95, 0.8, 0.9],
  // dicembre 2026: erba anche nel terreno non classificato (prati e incolti senza nome in OSM), nei
  // giardini delle zone residenziali (piu' rada, mai dentro le case), sulle rive, nei boschi (sottobosco
  // rado) e negli impianti sportivi
  default: [1.05, 1.0, 0.85, 1.1], grassland: [1.1, 1.0, 0.82, 1.2], heath: [1.15, 0.98, 0.78, 1.0], allotments: [1.0, 1.05, 0.9, 0.9],
  bank: [1.0, 1.0, 0.85, 1.0], golf_course: [0.9, 1.08, 1.0, 1.5], pitch: [0.88, 1.1, 1.0, 1.1], sports_centre: [0.92, 1.06, 1.0, 1.0],
  wetland: [1.05, 1.0, 0.85, 1.1], forest: [0.85, 0.95, 0.8, 0.45], wood: [0.85, 0.95, 0.8, 0.45], residential: [0.95, 1.05, 0.95, 0.55],
  island: [0.95, 1.05, 0.95, 0.8],
};
// classi in cui l'erba puo' finire dentro case e cortili: si controllano gli edifici
const CHECK_BUILD = new Set(['default', 'residential']);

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
  varying float vH; varying vec3 vTint; varying vec3 vWorld; varying float vGust;
  void main() {
    vH = uv.y; vTint = instanceColor;
    mat4 im = modelMatrix * instanceMatrix;
    vec3 base = (im * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    float fade = 1.0 - smoothstep(uRadius * 0.62, uRadius, distance(base.xz, uCenter.xz));
    vec3 p = position; p.y *= fade; p.xz *= mix(0.5, 1.0, fade);
    vec4 wp = im * vec4(p, 1.0);
    // raffiche che scorrono sul prato (due onde), piu' forti in punta
    float g = sin(dot(base.xz, vec2(0.11, 0.07)) + uTime * 1.6) * 0.6 + sin(dot(base.xz, vec2(-0.05, 0.13)) * 1.9 + uTime * 2.7) * 0.4;
    // raffica larga che attraversa il prato nella direzione del vento (si vede come un'onda chiara)
    float wl = length(uWind) + 1e-4;
    float gust = pow(0.5 + 0.5 * sin(dot(base.xz, uWind / wl) * 0.18 - uTime * 2.2), 3.0);
    vGust = gust;
    float bend = (0.3 + 0.7 * (0.5 + 0.5 * g) + gust * 1.1) * uv.y * uv.y * fade;
    wp.xz += uWind * bend * 0.45; wp.y -= wl * bend * 0.09;
    // fremito dei fili
    wp.x += sin(uTime * 7.0 + base.z * 3.1) * 0.012 * uv.y; wp.z += cos(uTime * 6.3 + base.x * 2.7) * 0.012 * uv.y;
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
  varying float vH; varying vec3 vTint; varying vec3 vWorld; varying float vGust;
  void main() {
    float t = smoothstep(0.0, 1.0, vH);
    vec3 col = mix(uBottom, uTop, t) * vTint;
    col *= 1.0 + vGust * 0.35 * t;          // i fili piegati dalla raffica mostrano il lato chiaro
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

// Fiori: stelo (due quadrati incrociati) e corolla di 6 petali con il centro; aPart: 0 stelo, 1 petali,
// 2 centro. Si muovono con lo stesso vento dell'erba (la corolla piu' dello stelo).
function flowerGeometry() {
  const pos = [], uv = [], nor = [], part = [], idx = [];
  const v = (x, y, z, nx, ny, nz, p) => { pos.push(x, y, z); uv.push(0.5, y / 0.55); nor.push(nx, ny, nz); part.push(p); return pos.length / 3 - 1; };
  for (const a of [0, Math.PI / 2]) {       // stelo
    const c = Math.cos(a) * 0.007, sn = Math.sin(a) * 0.007;
    const i0 = v(-c, 0, -sn, sn, 0.4, -c, 0), i1 = v(c, 0, sn, sn, 0.4, -c, 0), i2 = v(c * 0.7, 0.52, sn * 0.7, sn, 0.4, -c, 0), i3 = v(-c * 0.7, 0.52, -sn * 0.7, sn, 0.4, -c, 0);
    idx.push(i0, i1, i2, i0, i2, i3);
    // due foglioline lungo lo stelo
    const l0 = v(0, 0.15, 0, 0, 1, 0, 0), l1 = v(Math.cos(a) * 0.07, 0.24, Math.sin(a) * 0.07, 0, 1, 0, 0), l2 = v(Math.cos(a + 0.5) * 0.03, 0.21, Math.sin(a + 0.5) * 0.03, 0, 1, 0, 0);
    idx.push(l0, l1, l2);
  }
  const cy = 0.52, ctr = v(0, cy + 0.015, 0, 0, 1, 0, 2);
  for (let k = 0; k < 6; k++) {         // petali (leggermente a coppa)
    const a0 = k / 6 * Math.PI * 2, a1 = a0 + 0.9, am = a0 + 0.45;      // petali larghi, a coppa
    const b0 = v(Math.cos(a0) * 0.025, cy, Math.sin(a0) * 0.025, 0, 1, 0, 1), b1 = v(Math.cos(am) * 0.11, cy + 0.07, Math.sin(am) * 0.11, Math.cos(am) * 0.5, 0.8, Math.sin(am) * 0.5, 1), b2 = v(Math.cos(a1) * 0.025, cy, Math.sin(a1) * 0.025, 0, 1, 0, 1);
    idx.push(b0, b1, b2, b0, b2, b1);
    const c0 = v(Math.cos(a0) * 0.024, cy + 0.015, Math.sin(a0) * 0.024, 0, 1, 0, 2), c1 = v(Math.cos(a0 + 1.047) * 0.024, cy + 0.015, Math.sin(a0 + 1.047) * 0.024, 0, 1, 0, 2);
    idx.push(ctr, c1, c0, ctr, c0, c1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
  g.setIndex(idx);
  return g;
}
const FLOWER_VERT = VERT.replace('varying float vH;', 'attribute float aPart; varying float vPart; varying float vH;').replace('vH = uv.y;', 'vH = uv.y; vPart = aPart;');
const FLOWER_FRAG = FRAG.replace('varying float vH;', 'varying float vPart; varying float vH;')
  .replace('vec3 col = mix(uBottom, uTop, t) * vTint;', `vec3 col = vPart < 0.5 ? mix(uBottom, uTop, t) * vec3(0.9, 1.05, 0.8) : vPart < 1.5 ? vTint : (vTint.r > 0.8 && vTint.g > 0.8 && vTint.b > 0.8 ? vec3(1.0, 0.72, 0.08) : vTint * 0.35 + vec3(0.25, 0.18, 0.02));`)
  .replace('col *= 1.0 + vGust * 0.35 * t;', 'col *= 1.0 + vGust * 0.15 * t;');
// specie: margherita, papavero, tarassaco, lavanda, fiordaliso, rosa (colori lineari)
const SPECIES = [[0.95, 0.95, 0.93], [0.85, 0.06, 0.04], [1.0, 0.75, 0.05], [0.42, 0.25, 0.75], [0.2, 0.35, 0.95], [1.0, 0.45, 0.65]];
// quanti fiori al m2 per tipo di suolo (a macchie, tranne le aiuole)
const FLOWER_D = { flowerbed: 2.2, meadow: 0.35, park: 0.12, garden: 0.25, village_green: 0.15, grass: 0.06, recreation_ground: 0.03, cemetery: 0.18, orchard: 0.15 };

// Cespugli: palla di foglie irregolare (icosaedro deformato, normali tonde), schiacciata; ondeggia piano
function bushGeometry() {
  const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.16 * Math.sin(x * 5.1 + z * 3.7) * Math.cos(y * 4.3 + x * 2.1);
    p.setXYZ(i, x * k, Math.max(-0.2, y) * k * 0.72 + 0.55, z * k);
  }
  g.computeVertexNormals();
  return g;
}
const BUSH_D = { garden: 0.5, park: 0.35, cemetery: 0.45, flowerbed: 0.3, scrub: 0.8, village_green: 0.15, residential: 0.12 };

export class GrassField {
  constructor(scene, terrain, roads, { radius = 50, density = 1.3, cap = 14000, collision = null } = {}) {
    this.T = terrain; this.R = roads; this.C = collision; this.radius = radius; this.density = density; this.cap = cap;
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
    // fiori
    this.fcap = Math.round(cap * 0.35);
    const fu = { ...this.uniforms, uTime: { value: 0 }, uWind: { value: new THREE.Vector2() } };
    const fmat = new THREE.ShaderMaterial({ uniforms: fu, vertexShader: FLOWER_VERT, fragmentShader: FLOWER_FRAG, lights: true, fog: true, side: THREE.DoubleSide });
    this.flowers = new THREE.InstancedMesh(flowerGeometry(), fmat, this.fcap);
    this.flowers.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.fcap * 3), 3);
    this.flowers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.flowers.count = 0; this.flowers.frustumCulled = false; this.flowers.receiveShadow = true;
    scene.add(this.flowers);
    // cespugli (con ombra, si muovono piano col vento)
    this.bcap = 900;
    const bmat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.bushT = { value: 0 }; this.bushW = { value: new THREE.Vector2() };
    bmat.onBeforeCompile = (sh) => {
      sh.uniforms.uBT = this.bushT; sh.uniforms.uBW = this.bushW;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uBT; uniform vec2 uBW;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float bph = instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.17, bk = max(0.0, position.y - 0.3);
          transformed.xz += (uBW * (0.6 + 0.4 * sin(uBT * 1.7 + bph)) * 0.06 + vec2(sin(uBT * 6.0 + position.x * 7.0 + bph), cos(uBT * 5.3 + position.z * 6.0)) * 0.015) * bk;`);
    };
    bmat.customProgramCacheKey = () => 'bush';
    this.bushes = new THREE.InstancedMesh(bushGeometry(), bmat, this.bcap);
    this.bushes.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.bcap * 3), 3);
    this.bushes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.bushes.count = 0; this.bushes.frustumCulled = false; this.bushes.castShadow = true; this.bushes.receiveShadow = true;
    scene.add(this.bushes);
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
      if (this.C && CHECK_BUILD.has(T.landClass(x, z)) && this.C.resolveCircle(x, z, 0.4, T.height(x, z) + 0.3)) continue;
      const v = 0.85 + r3 * 0.3;
      // nei prati incolti e nei campi qualche ciuffo alto con le punte dorate
      const tall = (kind === KIND.meadow || kind === KIND.farmland || kind === KIND.scrub) && r3 > 0.8;
      out.push(x, T.height(x, z) - 0.02, z, r2 * 6.283, tall ? 0.7 + r2 * 0.35 : 0.28 + r2 * 0.3 + (kind === KIND.meadow ? 0.12 : 0), kind[0] * v * (tall ? 1.35 : 1), kind[1] * v * (tall ? 1.15 : 1), kind[2] * v * (tall ? 0.7 : 1));
    }
    // fiori: a macchie (quadrati di 3 m con una specie sola), fitti nelle aiuole
    const fl = [];
    for (let pi = 0; pi < 2; pi++) for (let pj = 0; pj < 2; pj++) {
      const px0 = x0 + pi * 3, pz0 = z0 + pj * 3, cls = T.landClass(px0 + 1.5, pz0 + 1.5), dens = FLOWER_D[cls];
      if (!dens) continue;
      const patch = rnd();
      if (cls !== 'flowerbed' && patch > 0.35) continue;            // macchie, non dappertutto
      const sp = SPECIES[Math.floor(rnd() * SPECIES.length)], sp2 = SPECIES[Math.floor(rnd() * SPECIES.length)];
      const nf = Math.round(9 * dens * (cls === 'flowerbed' ? 1 : 2.6) * (0.5 + rnd()));
      for (let q = 0; q < nf; q++) {
        const x = px0 + rnd() * 3, z = pz0 + rnd() * 3, rr = rnd();
        if (T.landClass(x, z) !== cls) continue;
        let ok = true;
        for (const [wi, k] of segs) { const pr = R.projectOnSeg(wi, k, x, z); if (pr.d < R.ways[wi].width / 2 + 3.2) { ok = false; break; } }
        if (!ok) continue;
        const c = rr < 0.8 ? sp : sp2, vv = 0.85 + rnd() * 0.3;
        fl.push(x, T.height(x, z) - 0.02, z, rnd() * 6.283, (cls === 'flowerbed' ? 0.9 : 1.1) + rnd() * 0.5, c[0] * vv, c[1] * vv, c[2] * vv);
      }
    }
    // cespugli: pochi per cella, fuori da strade, case e muri
    const bu = [], bcls = T.landClass(x0 + CELL / 2, z0 + CELL / 2), bd = BUSH_D[bcls] || 0;
    if (bd && rnd() < bd) {
      const nb = 1 + (rnd() < 0.35 ? 1 : 0);
      for (let q = 0; q < nb; q++) {
        const x = x0 + 0.8 + rnd() * (CELL - 1.6), z = z0 + 0.8 + rnd() * (CELL - 1.6), r = 0.45 + rnd() * 0.55;
        let ok = true;
        for (const [wi, k] of segs) { const pr = R.projectOnSeg(wi, k, x, z); if (pr.d < R.ways[wi].width / 2 + 3.5 + r) { ok = false; break; } }
        if (!ok) continue;
        const y = T.height(x, z);
        if (this.C && this.C.resolveCircle(x, z, r + 0.3, y + 0.5)) continue;
        const v = 0.8 + rnd() * 0.35, hue = rnd();
        bu.push(x, y - 0.05, z, rnd() * 6.283, r, 0.16 * v * (hue < 0.2 ? 1.6 : 1), 0.36 * v, 0.1 * v);
      }
    }
    return { g: new Float32Array(out), f: new Float32Array(fl), b: new Float32Array(bu) };
  }

  // sun: luce del sole, hemi: cielo; ogni fotogramma
  update(dt, cam, sky, windT) {
    const U = this.uniforms;
    U.uTime.value += dt;
    U.uSunDir.value.copy(sky.sunDir);
    U.uSun.value.copy(sky.sun.color).multiplyScalar(sky.sun.intensity);
    U.uSky.value.copy(sky.hemi.color).multiplyScalar(sky.hemi.intensity);
    U.uGround.value.copy(sky.hemi.groundColor).multiplyScalar(sky.hemi.intensity);
    // vento: stessa direzione e forza degli alberi (src/vegetation.js)
    const w = 0.55 + 0.75 * WIND.s.value; U.uWind.value.set(WIND.dir.value.x * w, WIND.dir.value.y * w);
    if (this.flowers) { this.flowers.material.uniforms.uTime.value = U.uTime.value; this.flowers.material.uniforms.uWind.value.copy(U.uWind.value); }
    this.bushT.value = U.uTime.value; this.bushW.value.copy(U.uWind.value);
    // celle mancanti attorno alla telecamera: poche per fotogramma
    const rad = this.radius, rb = rad * 1.6;
    const c0 = Math.floor((cam.x - rad) / CELL), c1 = Math.floor((cam.x + rad) / CELL), r0 = Math.floor((cam.z - rad) / CELL), r1 = Math.floor((cam.z + rad) / CELL);
    const b0 = Math.floor((cam.x - rb) / CELL), b1 = Math.floor((cam.x + rb) / CELL), d0 = Math.floor((cam.z - rb) / CELL), d1 = Math.floor((cam.z + rb) / CELL);
    // si costruiscono prima le piu' vicine (lista rifatta quando la telecamera cambia cella)
    const ck = Math.floor(cam.x / CELL) + ',' + Math.floor(cam.z / CELL);
    if (ck !== this.todoKey || !this.todo) {
      this.todoKey = ck; this.todo = [];
      for (let j = d0; j <= d1; j++) for (let i = b0; i <= b1; i++) {
        if (this.cells.has(i + ',' + j)) continue;
        const d = Math.hypot((i + 0.5) * CELL - cam.x, (j + 0.5) * CELL - cam.z);
        if (d <= rb + CELL) this.todo.push([d, i, j]);
      }
      this.todo.sort((a, b) => b[0] - a[0]);         // dalla fine: la piu' vicina
    }
    let built = 0;
    const skipped = [];
    while (this.todo.length && built < 30) {
      const [d, i, j] = this.todo.pop(), key = i + ',' + j;
      if (this.cells.has(key)) continue;
      if (!this.T.tileAt || !this.T.tileAt((i + 0.5) * CELL, (j + 0.5) * CELL)) { skipped.push([d, i, j]); continue; }   // tessera del suolo non ancora caricata
      const cd = this.buildCell(i, j);
      this.cells.set(key, { i, j, d: cd }); built++;
      // si ridisegna solo se la cella nuova cambia qualcosa: erba e fiori dentro il raggio, cespugli
      // (fino a 1,6 volte il raggio). Prima ogni cella della fascia di scorta, costruita di continuo
      // mentre si va, faceva ricaricare sulla scheda tutte le istanze a ogni fotogramma (~8 MB)
      if (d < rad + CELL && (cd.g.length || cd.f.length)) this.dirty = true;
      if (cd.b.length) this.dirtyB = true;
    }
    if (skipped.length) this.todo = null;           // si riprova al prossimo fotogramma
    const moved = !this.last || Math.hypot(cam.x - this.last.x, cam.z - this.last.z) > 4;
    if (!moved && !this.dirty && !this.dirtyB) return;
    const doGrass = moved || this.dirty, doBush = moved || this.dirtyB;
    if (moved) this.last = { x: cam.x, z: cam.z };
    this.dirty = false; this.dirtyB = false;
    if (doGrass) U.uCenter.value.set(this.last.x, 0, this.last.z);
    const up = (m, n) => {     // sulla scheda solo le istanze usate
      m.count = n;
      m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true;
      m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, n * 3); m.instanceColor.needsUpdate = true;
    };
    const cx = this.last.x, cz = this.last.z;
    if (doGrass) {
    // ciuffi delle celle nel raggio
    const M = this.mesh, A = M.instanceMatrix.array, C = M.instanceColor.array;
    let n = 0;
    for (let j = r0; j <= r1; j++) for (let i = c0; i <= c1; i++) {
      const cc = this.cells.get(i + ',' + j);
      if (!cc) continue;
      const cell = cc.d.g;
      for (let q = 0; q < cell.length && n < this.cap; q += 8) {
        const dx = cell[q] - cx, dz = cell[q + 2] - cz, d2 = dx * dx + dz * dz;
        if (d2 > rad * rad) continue;
        // diradamento con la distanza: tutti fino al 55% del raggio, poi uno su due, oltre l'80% uno
        // su tre (piu' larghi, cosi' il prato resta pieno). Prima con il raggio a 100 m l'erba arrivava
        // a quasi un milione di triangoli nei campi, piu' di tutto il resto della scena
        const k = q >> 3, f2 = d2 / (rad * rad);
        let s = 1.9;
        if (f2 > 0.64) { if (k % 3) continue; s = 2.9; } else if (f2 > 0.3) { if (k & 1) continue; s = 2.45; }
        const h = cell[q + 4], c = Math.cos(cell[q + 3]), si = Math.sin(cell[q + 3]), o = n * 16;
        A[o] = c * s; A[o + 1] = 0; A[o + 2] = -si * s; A[o + 3] = 0;
        A[o + 4] = 0; A[o + 5] = h; A[o + 6] = 0; A[o + 7] = 0;
        A[o + 8] = si * s; A[o + 9] = 0; A[o + 10] = c * s; A[o + 11] = 0;
        A[o + 12] = cell[q]; A[o + 13] = cell[q + 1]; A[o + 14] = cell[q + 2]; A[o + 15] = 1;
        C[n * 3] = cell[q + 5]; C[n * 3 + 1] = cell[q + 6]; C[n * 3 + 2] = cell[q + 7];
        n++;
      }
    }
    up(M, n);
    // fiori delle stesse celle
    const F = this.flowers, FA = F.instanceMatrix.array, FC = F.instanceColor.array;
    let nf = 0;
    for (let j = r0; j <= r1; j++) for (let i = c0; i <= c1; i++) {
      const cc = this.cells.get(i + ',' + j);
      if (!cc) continue;
      const cell = cc.d.f;
      for (let q = 0; q < cell.length && nf < this.fcap; q += 8) {
        const dx = cell[q] - cx, dz = cell[q + 2] - cz, d2 = dx * dx + dz * dz;
        if (d2 > rad * rad) continue;
        if (d2 > rad * rad * 0.42 && ((q >> 3) & 1)) continue;          // fiori: la meta' oltre il 65% del raggio
        const s = cell[q + 4], c = Math.cos(cell[q + 3]), si = Math.sin(cell[q + 3]), o = nf * 16;
        FA[o] = c * s; FA[o + 1] = 0; FA[o + 2] = -si * s; FA[o + 3] = 0;
        FA[o + 4] = 0; FA[o + 5] = s; FA[o + 6] = 0; FA[o + 7] = 0;
        FA[o + 8] = si * s; FA[o + 9] = 0; FA[o + 10] = c * s; FA[o + 11] = 0;
        FA[o + 12] = cell[q]; FA[o + 13] = cell[q + 1]; FA[o + 14] = cell[q + 2]; FA[o + 15] = 1;
        FC[nf * 3] = cell[q + 5]; FC[nf * 3 + 1] = cell[q + 6]; FC[nf * 3 + 2] = cell[q + 7];
        nf++;
      }
    }
    up(F, nf);
    }
    if (!doBush) return;
    // cespugli (fino a 1,6 volte il raggio dell'erba: sono piu' grandi e si vedono di piu')
    const B = this.bushes, BA = B.instanceMatrix.array, BC = B.instanceColor.array, br = rad * 1.6;
    let nb = 0;
    for (const cc of this.cells.values()) {
      const cell = cc.d.b;
      for (let q = 0; q < cell.length && nb < this.bcap; q += 8) {
        const dx = cell[q] - cx, dz = cell[q + 2] - cz;
        if (dx * dx + dz * dz > br * br) continue;
        const s = cell[q + 4], c = Math.cos(cell[q + 3]), si = Math.sin(cell[q + 3]), o = nb * 16;
        BA[o] = c * s; BA[o + 1] = 0; BA[o + 2] = -si * s; BA[o + 3] = 0;
        BA[o + 4] = 0; BA[o + 5] = s; BA[o + 6] = 0; BA[o + 7] = 0;
        BA[o + 8] = si * s; BA[o + 9] = 0; BA[o + 10] = c * s; BA[o + 11] = 0;
        BA[o + 12] = cell[q]; BA[o + 13] = cell[q + 1]; BA[o + 14] = cell[q + 2]; BA[o + 15] = 1;
        BC[nb * 3] = cell[q + 5]; BC[nb * 3 + 1] = cell[q + 6]; BC[nb * 3 + 2] = cell[q + 7];
        nb++;
      }
    }
    up(B, nb);
    // celle lontane: si dimenticano
    if (this.cells.size > 4500) for (const [k, c] of this.cells) if (Math.hypot((c.i + 0.5) * CELL - cam.x, (c.j + 0.5) * CELL - cam.z) > rad * 2.5) this.cells.delete(k);
  }
}
