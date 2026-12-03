// Armi e munizioni da raccogliere in giro, come in GTA: sopra un anello luminoso a terra l'arma gira
// e ondeggia; passandoci sopra (a piedi o in auto) la si prende. I posti sono fissi: per ogni
// quadrato di 220 m un numero ricavato dalle coordinate decide se c'e' qualcosa, cosa e dove
// (su un marciapiede, un sentiero o il bordo di una strada di quartiere, mai in carreggiata).
// Presa, ricompare dopo 4 minuti. Il fucile d'assalto e il fucile a pompa si trovano solo cosi'
// (o al negozio), pistola e mitraglietta sono nel pacchetto iniziale.
import * as THREE from 'three';
import { gunModel, WEAPONS } from './weapons.js';

const CELL = 220, RADIUS = 260, RESPAWN = 240;
// cosa si trova (pesi)
const KINDS = [['ammo', 34], ['pistol', 14], ['smg', 16], ['shotgun', 18], ['rifle', 18]];
const COL = { ammo: 0x4fd06a, pistol: 0x6ab8ff, smg: 0x6ab8ff, shotgun: 0xffb347, rifle: 0xff6a5a };
const hash = (i, j, s) => { let h = (i * 374761393 + j * 668265263 + s * 2246822519) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

function ammoModel() {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.22), new THREE.MeshStandardMaterial({ color: 0x4d5a2c, roughness: 0.7 }));
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.05, 0.225), new THREE.MeshStandardMaterial({ color: 0xd8b84a, roughness: 0.5, metalness: 0.4 }));
  band.position.y = 0.04; g.add(box, band);
  return g;
}
function ringTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 20, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.15)'); gr.addColorStop(0.75, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.85, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export class Pickups {
  constructor(G) {
    this.G = G; this.active = new Map(); this.taken = new Map(); this.t = 0;
    this.ringTex = ringTexture();
  }
  // il punto (se c'e') del quadrato i,j
  spotOf(i, j) {
    if (hash(i, j, 1) > 0.42) return null;                // circa 4 quadrati su 10
    const R = this.G.roads, T = this.G.terrain;
    let x = R.xmin + (i + 0.2 + 0.6 * hash(i, j, 2)) * CELL, z = R.zmin + (j + 0.2 + 0.6 * hash(i, j, 3)) * CELL;
    // sul bordo di un marciapiede, sentiero o strada di quartiere vicina (fuori dalla carreggiata)
    const nr = R.nearest(x, z, 90, (w) => !w.drivable || w.cls >= 5);
    if (!nr) return null;
    const w = R.ways[nr.wi], a = w.nodes[nr.k], b = w.nodes[nr.k + 1], dx = R.nx[b] - R.nx[a], dz = R.nz[b] - R.nz[a], L = Math.hypot(dx, dz) || 1;
    const side = hash(i, j, 4) < 0.5 ? 1 : -1, off = w.drivable ? w.width / 2 + 1.4 : 0;
    x = nr.px - dz / L * off * side; z = nr.pz + dx / L * off * side;
    if (this.G.world.collision.resolveCircle(x, z, 0.6, T.height(x, z))) return null;   // non dentro case o muri
    let r = hash(i, j, 5) * KINDS.reduce((s, k) => s + k[1], 0), kind = KINDS[0][0];
    for (const [k, wgt] of KINDS) { if (r < wgt) { kind = k; break; } r -= wgt; }
    const sf = R.surfaceAt(x, z, T.height(x, z) + 2, nr.wi);
    return { x, z, y: sf.h, kind };
  }
  make(key, sp) {
    const G = this.G, g = new THREE.Group();
    const item = sp.kind === 'ammo' ? ammoModel() : gunModel(sp.kind);
    item.scale.setScalar(sp.kind === 'ammo' ? 1.4 : 2.2);
    const holder = new THREE.Group(); holder.add(item); holder.position.y = 0.75; g.add(holder);
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), new THREE.MeshBasicMaterial({ map: this.ringTex, color: COL[sp.kind], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; g.add(ring);
    // colonna di luce leggera (si vede da lontano, come in GTA)
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.25, 2.2, 10, 1, true), new THREE.MeshBasicMaterial({ color: COL[sp.kind], transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }));
    beam.position.y = 1.1; g.add(beam);
    g.position.set(sp.x, sp.y, sp.z);
    G.scene.add(g);
    return { key, ...sp, g, holder, ring, ph: Math.random() * 6 };
  }
  update(dt) {
    const G = this.G, R = G.roads;
    if (!R || !G.world) return;
    this.t += dt;
    const p = G.foot.on ? G.foot : G.vehicle, onFoot = G.foot.on;
    // ogni tanto: quali quadrati sono vicini (si creano e si tolgono le armi)
    this.scanT = (this.scanT || 0) - dt;
    if (this.scanT <= 0) {
      this.scanT = 1.2;
      const i0 = Math.floor((p.x - RADIUS - R.xmin) / CELL), i1 = Math.floor((p.x + RADIUS - R.xmin) / CELL);
      const j0 = Math.floor((p.z - RADIUS - R.zmin) / CELL), j1 = Math.floor((p.z + RADIUS - R.zmin) / CELL);
      const want = new Set();
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const key = i + ',' + j;
        if (this.taken.has(key) && this.t - this.taken.get(key) < RESPAWN) continue;
        want.add(key);
        if (!this.active.has(key)) {
          const sp = this.spotOf(i, j);
          this.active.set(key, sp ? this.make(key, sp) : null);
        }
      }
      for (const [key, it] of this.active) if (!want.has(key)) { if (it) G.scene.remove(it.g); this.active.delete(key); }
      // muri e recinzioni arrivano dopo, a blocco caricato: un'arma finita dentro si toglie
      for (const [key, it] of this.active) if (it && G.world.collision.resolveCircle(it.x, it.z, 0.5, it.y + 0.1, (o) => !!o.park)) { G.scene.remove(it.g); this.active.set(key, null); }
    }
    // animazione e raccolta
    for (const [key, it] of this.active) {
      if (!it) continue;
      it.holder.rotation.y += dt * 1.6;
      it.holder.position.y = 0.75 + Math.sin(this.t * 2.2 + it.ph) * 0.08;
      it.ring.material.opacity = 0.7 + Math.sin(this.t * 3 + it.ph) * 0.25;
      const d = Math.hypot(it.x - p.x, it.z - p.z);
      if (d < (onFoot ? 1.4 : 2.6) && Math.abs((onFoot ? G.foot.y : G.vehicle.y) - it.y) < 2.5) this.take(key, it);
    }
  }
  take(key, it) {
    const G = this.G, W = G.weapons;
    if (!W) return;
    G.scene.remove(it.g);
    this.active.set(key, null);
    this.taken.set(key, this.t);
    if (it.kind === 'ammo') { W.ammoBox(); G.toast && G.toast('🟩 Munizioni raccolte', 1400); }
    else {
      const fresh = W.give(it.kind), name = WEAPONS.find((d) => d.id === it.kind).name;
      G.toast && G.toast(fresh ? `🔫 Hai trovato: ${name}!` : `🔫 ${name}: munizioni in più`, 1800);
    }
    if (G.audio && G.audio.gunMech) G.audio.gunMech(it.kind === 'ammo' ? 'mag' : 'pump');
  }
  // per la minimappa: le armi vicine
  list() { return [...this.active.values()].filter(Boolean); }
}
