// Vita nel mondo: stormi di uccelli attorno alla telecamera, legati a ora e meteo (di notte e con
// la pioggia forte niente uccelli). Pulviscolo e foglie che cadevano sono stati tolti: sembravano coriandoli.
import * as THREE from 'three';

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

export class Life {
  constructor(scene) { this.birds = new Birds(scene); }
  // sky: ora (night, golden); rain 0..1; groundAt(x, z): quota del suolo
  update(dt, cam, sky, rain, groundAt, treesNear) {
    const day = 1 - sky.night;
    // piu' uccelli al mattino e verso sera, nessuno di notte o con la pioggia forte
    const golden = sky.uniforms && sky.uniforms.golden ? sky.uniforms.golden.value : 0;
    const want = day < 0.3 || rain > 0.6 ? 0 : Math.round((2 + 2 * golden) * (1 - rain));
    this.birds.update(dt, cam, groundAt(cam.x, cam.z), want);
  }
}
