// Vita nel mondo: stormi di uccelli, pulviscolo che brilla nel sole, foglie che cadono dagli alberi.
// Tutto attorno alla telecamera, leggero (poche centinaia di istanze) e legato a ora e meteo:
// di notte niente uccelli, con la pioggia niente pulviscolo, piu' foglie con il vento.
import * as THREE from 'three';
import { WIND } from './vegetation.js';

const rnd = (a, b) => a + Math.random() * (b - a);

// ------------------------------------------------------------------ uccelli
// corpo e due ali (triangoli); le ali battono nello shader: aWing = 0 sul corpo, 1 in punta d'ala
function birdGeometry() {
  const P = [
    // corpo (affusolato, lungo z)
    0, 0, 0.32, -0.06, 0, -0.05, 0.06, 0, -0.05,
    0, 0, 0.32, 0.06, 0, -0.05, 0, 0.05, -0.02,
    0, 0, 0.32, 0, 0.05, -0.02, -0.06, 0, -0.05,
    -0.06, 0, -0.05, 0.06, 0, -0.05, 0, 0, -0.3,
    // ala sinistra e destra
    -0.04, 0.01, 0.1, -0.5, 0.0, -0.02, -0.04, 0.01, -0.08,
    0.04, 0.01, 0.1, 0.04, 0.01, -0.08, 0.5, 0.0, -0.02,
  ];
  const W = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('aWing', new THREE.Float32BufferAttribute(W, 1));
  g.computeVertexNormals();
  return g;
}

class Birds {
  constructor(scene) {
    this.flocks = [];
    this.n = 70;
    const mat = new THREE.MeshLambertMaterial({ color: 0x2f3036, side: THREE.DoubleSide });
    this.t = { value: 0 };
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uBirdT = this.t;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aWing;\nuniform float uBirdT;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float bPh = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.23;
          // battito con pause di planata
          float glide = smoothstep(-0.2, 0.4, sin(uBirdT * 0.7 + bPh));
          float flap = sin(uBirdT * 11.0 + bPh * 5.0) * mix(0.15, 1.0, glide);
          transformed.y += aWing * flap * 0.32;
          transformed.x *= 1.0 - aWing * abs(flap) * 0.15;`);
    };
    mat.customProgramCacheKey = () => 'birds';
    this.mesh = new THREE.InstancedMesh(birdGeometry(), mat, this.n);
    this.mesh.count = 0; this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.mesh);
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(0, 0, 0, 'YXZ'); this.v = new THREE.Vector3(); this.s = new THREE.Vector3();
  }
  spawnFlock(cam, groundY) {
    const a = rnd(0, Math.PI * 2), d = rnd(120, 320), size = Math.round(rnd(5, 14));
    const F = { cx: cam.x + Math.cos(a) * d, cz: cam.z + Math.sin(a) * d, y: groundY + rnd(25, 70), h: rnd(0, Math.PI * 2), sp: rnd(9, 14), turn: rnd(-0.15, 0.15), t: 0, life: rnd(35, 80), birds: [] };
    for (let i = 0; i < size; i++) F.birds.push({ ox: rnd(-9, 9), oy: rnd(-3, 3), oz: rnd(-12, 4), ph: rnd(0, 6), sc: rnd(0.85, 1.25) });
    this.flocks.push(F);
  }
  update(dt, cam, groundY, want) {
    this.t.value = (this.t.value + dt) % 1000;
    // tanti stormi quanti ne vuole l'ora/meteo; lontani o vecchi si lasciano andare
    for (let i = this.flocks.length - 1; i >= 0; i--) {
      const F = this.flocks[i];
      if ((F.t > F.life && Math.hypot(F.cx - cam.x, F.cz - cam.z) > 250) || Math.hypot(F.cx - cam.x, F.cz - cam.z) > 700) this.flocks.splice(i, 1);
    }
    if (this.flocks.length < want && Math.random() < dt * 0.5) this.spawnFlock(cam, groundY);
    let k = 0;
    for (const F of this.flocks) {
      F.t += dt;
      // lo stormo vira piano e cambia idea ogni tanto
      if (Math.random() < dt * 0.15) F.turn = rnd(-0.25, 0.25);
      F.h += F.turn * dt;
      F.cx += Math.sin(F.h) * F.sp * dt; F.cz += Math.cos(F.h) * F.sp * dt;
      F.y += Math.sin(F.t * 0.3) * 0.8 * dt;
      const fx = Math.sin(F.h), fz = Math.cos(F.h), lx = Math.cos(F.h), lz = -Math.sin(F.h);
      for (const b of F.birds) {
        if (k >= this.n) break;
        // formazione che "respira": ogni uccello oscilla attorno al suo posto
        const wx = b.ox + Math.sin(F.t * 0.8 + b.ph) * 1.5, wy = b.oy + Math.sin(F.t * 1.1 + b.ph * 2) * 0.8, wz = b.oz + Math.cos(F.t * 0.6 + b.ph) * 1.5;
        this.v.set(F.cx + lx * wx + fx * wz, F.y + wy, F.cz + lz * wx + fz * wz);
        this.e.set(Math.sin(F.t + b.ph) * 0.08, F.h, -F.turn * 1.5);
        this.q.setFromEuler(this.e); this.s.setScalar(b.sc * 2.1);
        this.m.compose(this.v, this.q, this.s);
        this.mesh.setMatrixAt(k++, this.m);
      }
    }
    this.mesh.count = k;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ------------------------------------------------------------------ pulviscolo e foglie
const N_MOTES = 260, N_LEAVES = 90, BOX = 26;
class Air {
  constructor(scene) {
    // pulviscolo: punti piccoli, luminosi controsole (additivi)
    const g = new THREE.BufferGeometry();
    this.mp = new Float32Array(N_MOTES * 3); this.mph = new Float32Array(N_MOTES);
    for (let i = 0; i < N_MOTES; i++) { this.mp[i * 3] = rnd(-BOX, BOX); this.mp[i * 3 + 1] = rnd(0.3, 9); this.mp[i * 3 + 2] = rnd(-BOX, BOX); this.mph[i] = rnd(0, 6.28); }
    g.setAttribute('position', new THREE.BufferAttribute(this.mp, 3));
    this.motesMat = new THREE.PointsMaterial({ color: 0xfff3d0, size: 0.07, transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: true });
    this.motes = new THREE.Points(g, this.motesMat);
    this.motes.frustumCulled = false;
    scene.add(this.motes);
    this.origin = new THREE.Vector3();
    // foglie: quadrati sottili che cadono girando, colori d'autunno
    const lg = new THREE.PlaneGeometry(0.22, 0.15);
    this.leaves = new THREE.InstancedMesh(lg, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), N_LEAVES);
    this.leaves.count = 0; this.leaves.frustumCulled = false; this.leaves.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const C = [0xd9822b, 0xc8512a, 0xe6b23a, 0x9c6b2e, 0xb8442b, 0xd6a24a], col = new THREE.Color();
    for (let i = 0; i < N_LEAVES; i++) this.leaves.setColorAt(i, col.set(C[i % C.length]));
    scene.add(this.leaves);
    this.L = [];
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.v = new THREE.Vector3(); this.one = new THREE.Vector3(1, 1, 1);
  }
  // treesNear: quanti alberi veri ci sono attorno (le foglie cadono solo vicino agli alberi)
  update(dt, cam, groundAt, day, rain, treesNear) {
    const W = WIND.dir.value, ws = WIND.s.value, t = WIND.t.value;
    // pulviscolo: la nuvola segue la telecamera (si riavvolge ai bordi), deriva col vento e ondeggia
    this.motesMat.opacity += ((rain > 0.2 ? 0 : 0.55 * day) - this.motesMat.opacity) * Math.min(1, dt);
    this.motes.visible = this.motesMat.opacity > 0.02;
    if (this.motes.visible) {
      const P = this.mp;
      this.origin.set(cam.x, groundAt(cam.x, cam.z), cam.z);
      for (let i = 0; i < N_MOTES; i++) {
        let x = P[i * 3] + (W.x * ws * 0.6 + Math.sin(t * 0.7 + this.mph[i]) * 0.15) * dt;
        let y = P[i * 3 + 1] + Math.sin(t * 0.9 + this.mph[i] * 2) * 0.12 * dt;
        let z = P[i * 3 + 2] + (W.y * ws * 0.6 + Math.cos(t * 0.6 + this.mph[i]) * 0.15) * dt;
        if (x > BOX) x -= 2 * BOX; else if (x < -BOX) x += 2 * BOX;
        if (z > BOX) z -= 2 * BOX; else if (z < -BOX) z += 2 * BOX;
        if (y > 9) y = 0.3; else if (y < 0.3) y = 9;
        P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z;
      }
      this.motes.position.copy(this.origin);
      this.motes.geometry.attributes.position.needsUpdate = true;
    }
    // foglie: nascono in alto attorno alla telecamera se ci sono alberi, cadono a zig-zag, restano a
    // terra qualche secondo e poi spariscono
    const want = treesNear > 0 ? Math.min(N_LEAVES, Math.round(15 + treesNear * 0.6 + ws * 30)) : 0;
    if (this.L.length < want && Math.random() < dt * (3 + ws * 8)) {
      const a = rnd(0, 6.28), d = rnd(2, 22), x = cam.x + Math.cos(a) * d, z = cam.z + Math.sin(a) * d, g = groundAt(x, z);
      this.L.push({ x, z, y: g + rnd(5, 10), g, ph: rnd(0, 6.28), spin: rnd(2, 5), t: 0, rest: 0 });
    }
    let k = 0;
    for (let i = this.L.length - 1; i >= 0; i--) {
      const f = this.L[i];
      f.t += dt;
      if (f.y > f.g + 0.02) {
        const sw = Math.sin(f.t * 2.2 + f.ph);
        f.x += (W.x * ws * 1.6 + sw * 0.7) * dt; f.z += (W.y * ws * 1.6 + Math.cos(f.t * 1.7 + f.ph) * 0.5) * dt;
        f.y -= (0.75 + Math.abs(sw) * 0.35) * dt;
        if (f.y < f.g + 0.02) f.y = f.g + 0.02;
      } else if ((f.rest += dt) > 8) { this.L.splice(i, 1); continue; }
      if (Math.hypot(f.x - cam.x, f.z - cam.z) > 45) { this.L.splice(i, 1); continue; }
    }
    for (const f of this.L) {
      const ground = f.y <= f.g + 0.021;
      this.e.set(ground ? -Math.PI / 2 : f.t * f.spin, f.ph + f.t * 0.7, ground ? 0 : Math.sin(f.t * 3 + f.ph) * 0.9);
      this.q.setFromEuler(this.e);
      this.m.compose(this.v.set(f.x, f.y, f.z), this.q, this.one);
      this.leaves.setMatrixAt(k++, this.m);
    }
    this.leaves.count = k;
    this.leaves.instanceMatrix.needsUpdate = true;
  }
}

export class Life {
  constructor(scene) { this.birds = new Birds(scene); this.air = new Air(scene); }
  // sky: ora (night, golden); rain 0..1; groundAt(x, z): quota del suolo
  update(dt, cam, sky, rain, groundAt, treesNear) {
    const day = 1 - sky.night;
    // piu' uccelli al mattino e verso sera, nessuno di notte o con la pioggia forte
    const golden = sky.uniforms && sky.uniforms.golden ? sky.uniforms.golden.value : 0;
    const want = day < 0.3 || rain > 0.6 ? 0 : Math.round((2 + 2 * golden) * (1 - rain));
    this.birds.update(dt, cam, groundAt(cam.x, cam.z), want);
    this.air.update(dt, cam, groundAt, day, rain, treesNear);
  }
}
