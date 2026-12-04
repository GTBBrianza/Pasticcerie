// Razzi del caccia (dicembre 2026). In volo con il caccia: Spazio, A/croce sul gamepad o il tasto 🚀
// sullo schermo touch sparano un razzo alla volta, alternando i due lanciarazzi sotto le ali.
//  - 16 razzi; se ne ricarica uno ogni 2,5 s.
//  - Il razzo parte con la velocita' dell'aereo piu' 230 m/s lungo il muso, cala appena (gravita'
//    ridotta) e lascia una scia di fumo; dopo 5 s (circa 1,5-2 km) si spegne in aria.
//  - Il percorso di ogni fotogramma si controlla con lo stesso raggio delle armi a piedi
//    (src/weapons.js trace: persone, animali, veicoli, edifici, alberi, terreno); sull'acqua scoppia
//    alla superficie.
//  - Scoppio: l'esplosione delle auto di src/fire.js (blast) piu' grande, con danni entro 9 m a
//    pedoni, agenti, animali, auto, volanti e amici; il veicolo colpito in pieno prende fuoco.
//  - Mirino: un cerchio dove punta il muso (600 m avanti).
import * as THREE from 'three';

const SPEED = 230, LIFE = 5, CD = 0.28, AMMO = 16, REGEN = 2.5, DROP = 3;
const POD = [[2.6, 1.88, 0.1], [-2.6, 1.88, 0.1]];       // bocche dei lanciarazzi (src/jet.js)
const rnd = (a, b) => a + Math.random() * (b - a);
const Z = new THREE.Vector3(0, 0, 1);

export class Rockets {
  constructor(G) {
    this.G = G;
    this.list = []; this.pool = [];
    this.ammo = AMMO; this.cd = 0; this.regen = 0; this.side = 0; this.empty = false;
    this.fired = 0; this.booms = 0;      // conti (per le prove)
    const body = new THREE.CylinderGeometry(0.09, 0.09, 1.5, 8); body.rotateX(Math.PI / 2);
    const nose = new THREE.ConeGeometry(0.09, 0.35, 8); nose.rotateX(Math.PI / 2); nose.translate(0, 0, 0.92);
    const fin = new THREE.BoxGeometry(0.42, 0.02, 0.24); fin.translate(0, 0, -0.62);
    const fin2 = fin.clone(); fin2.rotateZ(Math.PI / 2);
    const flame = new THREE.ConeGeometry(0.15, 1.3, 8); flame.rotateX(-Math.PI / 2); flame.translate(0, 0, -1.4);
    this.geo = { body, nose, fin, fin2, flame };
    this.mat = {
      body: new THREE.MeshLambertMaterial({ color: 0xeeeeea }),
      nose: new THREE.MeshLambertMaterial({ color: 0xd33b2c }),
      fin: new THREE.MeshLambertMaterial({ color: 0x3a3d40 }),
      flame: new THREE.MeshBasicMaterial({ color: 0xffa531, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    };
    this.aimEl = document.getElementById('jetaim');
  }
  mesh() {
    let m = this.pool.pop();
    if (!m) {
      const g = this.geo, M = this.mat;
      m = new THREE.Group();
      m.add(new THREE.Mesh(g.body, M.body), new THREE.Mesh(g.nose, M.nose), new THREE.Mesh(g.fin, M.fin), new THREE.Mesh(g.fin2, M.fin), new THREE.Mesh(g.flame, M.flame));
    }
    this.G.scene.add(m);
    return m;
  }
  armed() {
    const G = this.G, v = G.vehicle;
    return !!(G.started && !G.foot.on && v && v.spec && v.spec.jet && !v.onGround && !(v.crashed > 0) && G.carModel);
  }

  fire() {
    const G = this.G, v = G.vehicle, R = G.carModel.root;
    R.updateMatrixWorld();
    const fwd = Z.clone().transformDirection(R.matrixWorld);
    const p = new THREE.Vector3(...POD[this.side]).applyMatrix4(R.matrixWorld);
    this.side ^= 1;
    const vel = new THREE.Vector3(Math.sin(v.h) * v.u, v.vy || 0, Math.cos(v.h) * v.u).addScaledVector(fwd, SPEED);
    const m = this.mesh();
    m.position.copy(p); m.quaternion.setFromUnitVectors(Z, vel.clone().normalize());
    this.list.push({ p, vel, t: 0, m, trail: 0 });
    this.fired++;
    if (G.audio && G.audio.rocket) G.audio.rocket();
    G.shake = Math.max(G.shake || 0, 0.08);
  }

  update(dt, want) {
    const G = this.G, F = G.fire, armed = this.armed();
    this.cd -= dt;
    if (this.ammo < AMMO && (this.regen += dt) >= REGEN) { this.regen = 0; this.ammo++; this.empty = false; }
    if (armed && want && this.cd <= 0) {
      if (this.ammo > 0) { this.fire(); this.ammo--; this.cd = CD; }
      else if (!this.empty) { this.empty = true; if (G.toast) G.toast('🚀 Razzi finiti: se ne ricarica uno ogni 2,5 s', 1600); }
    }
    // volo dei razzi
    const dir = new THREE.Vector3();
    for (const r of this.list.slice()) {
      r.t += dt;
      r.vel.y -= DROP * dt;
      const len = r.vel.length() * dt;
      dir.copy(r.vel).normalize();
      let hit = G.weapons ? G.weapons.trace(r.p, dir, 0.01, len) : null;
      const nx = r.p.x + dir.x * len, ny = r.p.y + dir.y * len, nz = r.p.z + dir.z * len;
      // acqua: scoppia sulla superficie (il terreno sotto e' il fondale)
      const wl = G.terrain.waterLevel(nx, nz);
      if (!hit && wl !== null && ny < wl) hit = { p: new THREE.Vector3(nx, wl, nz), kind: 'water' };
      if (!hit) { const gy = G.terrain.height(nx, nz); if (ny < gy) hit = { p: new THREE.Vector3(nx, gy, nz), kind: 'ground' }; }   // (sicurezza: mai sotto terra)
      if (hit) { this.explode(r, hit, dir); continue; }
      // scia: uno sbuffo di fumo ogni 3 m circa, e la fiamma
      r.trail += len;
      if (F) for (; r.trail > 3; r.trail -= 3) {
        const b = r.trail / len, sx = nx - dir.x * len * b, sy = ny - dir.y * len * b, sz = nz - dir.z * len * b;
        F.smoke.emit(F.t, sx, sy, sz, rnd(-0.3, 0.3), rnd(0.2, 0.6), rnd(-0.3, 0.3), rnd(1.6, 2.6), rnd(0.9, 1.5), 1);
      }
      if (F && Math.random() < 0.5) F.sparks.emit(F.t, nx - dir.x * 1.2, ny - dir.y * 1.2, nz - dir.z * 1.2, -dir.x * 4, -dir.y * 4, -dir.z * 4, 0.12, 0.35, 0);
      r.p.set(nx, ny, nz);
      r.m.position.copy(r.p); r.m.quaternion.setFromUnitVectors(Z, dir);
      r.m.children[4].scale.setScalar(0.8 + Math.random() * 0.4);
      if (r.t > LIFE) {                     // a fine corsa si spegne in aria con uno sbuffo
        if (F) for (let k = 0; k < 8; k++) F.smoke.emit(F.t, nx, ny, nz, rnd(-1, 1), rnd(-1, 1), rnd(-1, 1), rnd(1.5, 2.5), rnd(1.2, 2), 1);
        this.remove(r);
      }
    }
    this.reticle(armed);
  }

  explode(r, hit, dir) {
    const G = this.G, F = G.fire, p = hit.p;
    this.remove(r);
    this.booms++;
    // il veicolo preso in pieno prende fuoco (stessa strada dei colpi d'arma: si ferma, si ammacca)
    if (G.weapons && (hit.kind === 'car' || hit.kind === 'parked' || hit.kind === 'cop')) G.weapons.impact(hit, dir, 320);
    if (!F) return;
    const n = F.blast(p.x, p.y, p.z, { R: 9, size: 2.2, power: 1.6, friends: true });
    if (hit.kind === 'ground') F.scorchAt(p.x, p.z, 3.4);
    this.lastHit = { kind: hit.kind, n };
  }
  remove(r) {
    this.list.splice(this.list.indexOf(r), 1);
    this.G.scene.remove(r.m); this.pool.push(r.m);
  }
  clear() { for (const r of this.list.slice()) this.remove(r); }

  // mirino del caccia: dove punta il muso, 600 m avanti
  reticle(armed) {
    const el = this.aimEl || (this.aimEl = document.getElementById('jetaim'));
    if (!el) return;
    const G = this.G;
    if (!armed || G.mapOpen || G.paused) { el.classList.add('hidden'); return; }
    const R = G.carModel.root, q = new THREE.Vector3(0, 2.2, 600).applyMatrix4(R.matrixWorld).project(G.camera);
    if (q.z > 1 || Math.abs(q.x) > 1.1 || Math.abs(q.y) > 1.1) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    el.style.left = ((q.x + 1) / 2 * innerWidth).toFixed(1) + 'px';
    el.style.top = ((1 - q.y) / 2 * innerHeight).toFixed(1) + 'px';
    el.classList.toggle('empty', this.ammo === 0);
  }
}
