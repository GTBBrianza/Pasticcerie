// Treni sui binari (dicembre 2026).
//
// Un treno regionale (3-5 carrozze, stile cartoon, livrea generica) compare ogni tanto, a caso, sui
// binari vicino al giocatore: solo sulle linee gia' caricate attorno a lui (le stesse disegnate da
// src/roads.js buildRails). Parte fuori vista a qualche centinaio di metri, passa e se ne va; il
// percorso si allunga strada facendo man mano che si caricano le tessere davanti.
//  - i treni sono solidi: le carrozze stanno tra gli ostacoli mobili del traffico (traffic.trains),
//    quindi auto, volanti e giocatore a piedi ci sbattono contro come contro un'auto (massa infinita);
//  - un treno che investe un'auto la spinge e la danneggia (urto a due corpi in vehicle.js collide);
//    le auto del traffico prese in pieno diventano relitti spinti via;
//  - chi e' a piedi e viene investito muore (ricovero, src/copfire.js wasted).
// Si segue la linea piu' dritta agli scambi; a un capolinea il treno frena, si ferma e sparisce
// quando si e' lontani.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { deepRail } from './geo.js';

const CAR_L = 22, GAP = 1.2, HALF_W = 1.45;      // carrozza: lunghezza, spazio tra le carrozze, mezza larghezza
const STEP = 2;                                   // passo dei campioni del percorso (m)
const CHECK = [25, 55];                           // ogni quanto si tira a sorte un nuovo treno (s)
const CHANCE = 0.5;
const NEAR = 450;                                 // binari entro questa distanza dal giocatore
const SPAWN_BACK = 650;                           // il treno parte cosi' lontano (lungo il binario)
const ENDTOL = 1.2;                               // tolleranza per unire due tratti di binario (m)

const rand = (a, b) => a + Math.random() * (b - a);

// ------------------------------------------------------------ modello
let MATS = null;
function mats() {
  if (MATS) return MATS;
  const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05, ...o });
  MATS = {
    body: M(0xf1f0ea), band: M(0x2f8f5b), stripe: M(0x1f5fa8), door: M(0xe2a21b),
    glass: M(0x1a2633, { roughness: 0.15, metalness: 0.3 }), roof: M(0xa9adb2), under: M(0x2b2d31),
    wheel: M(0x3b3d41, { metalness: 0.5, roughness: 0.4 }), nose: M(0x2f8f5b),
    lamp: M(0xfff4d6, { emissive: 0xfff1c8, emissiveIntensity: 0.4 }), tail: M(0xff2a12, { emissive: 0xff2a12, emissiveIntensity: 0.6 }),
  };
  return MATS;
}
const GEO = {};
const geo = (k, f) => GEO[k] || (GEO[k] = f());

// una carrozza: origine sul piano del ferro al centro, +Z avanti. cab: 1 cabina davanti, -1 dietro, 0 nessuna
function buildCar(cab, panto) {
  const m = mats(), g = new THREE.Group();
  const add = (gk, gf, mat, x, y, z, ry = 0) => { const o = new THREE.Mesh(geo(gk, gf), mat); o.position.set(x, y, z); o.rotation.y = ry; g.add(o); return o; };
  const L = CAR_L, W = HALF_W * 2;
  add('body', () => new RoundedBoxGeometry(W, 2.95, L, 3, 0.35), m.body, 0, 2.55, 0);
  add('band', () => new THREE.BoxGeometry(W + 0.04, 0.55, L - 0.6), m.band, 0, 1.45, 0);
  add('stripe', () => new THREE.BoxGeometry(W + 0.04, 0.14, L - 0.6), m.stripe, 0, 2.08, 0);
  add('win', () => new THREE.BoxGeometry(W + 0.05, 0.85, L - 2.4), m.glass, 0, 2.75, 0);
  for (const z of [-L * 0.3, L * 0.3]) add('door', () => new THREE.BoxGeometry(W + 0.07, 2.15, 1.35), m.door, 0, 2.15, z);
  add('roof', () => new RoundedBoxGeometry(W - 0.3, 0.4, L - 1.2, 2, 0.15), m.roof, 0, 4.05, 0);
  add('ac', () => new RoundedBoxGeometry(1.6, 0.35, 3.2, 2, 0.12), m.roof, 0, 4.35, L * 0.18);
  add('under', () => new THREE.BoxGeometry(W - 0.6, 0.55, L - 5), m.under, 0, 0.95, 0);
  for (const z of [-L / 2 + 3.2, L / 2 - 3.2]) {
    add('bogie', () => new THREE.BoxGeometry(W - 0.5, 0.45, 2.9), m.under, 0, 0.62, z);
    for (const dz of [-0.95, 0.95]) for (const x of [-0.72, 0.72]) add('wheel', () => new THREE.CylinderGeometry(0.45, 0.45, 0.16, 14).rotateZ(Math.PI / 2), m.wheel, x, 0.45, z + dz);
  }
  if (cab) {
    const z = cab * (L / 2);
    // muso: frontale verde con il parabrezza inclinato, fari e luci di coda
    add('nose', () => new RoundedBoxGeometry(W, 2.2, 1.4, 3, 0.45), m.nose, 0, 1.9, z + cab * 0.35);
    const ws = add('wind', () => new RoundedBoxGeometry(W - 0.25, 1.15, 0.25, 2, 0.1), m.glass, 0, 3.15, z + cab * 0.12);
    ws.rotation.x = -cab * 0.32;
    for (const x of [-0.95, 0.95]) {
      add('lamp', () => new THREE.SphereGeometry(0.16, 10, 8), cab > 0 ? m.lamp : m.tail, x, 1.55, z + cab * 1.05);
    }
  }
  if (panto) {
    // pantografo a rombo sul tetto
    const p = new THREE.Group(); p.position.set(0, 4.25, -L * 0.22); g.add(p);
    const bar = (len, rz, y) => { const o = new THREE.Mesh(geo('pbar', () => new THREE.BoxGeometry(0.07, 1, 0.07)), m.under); o.scale.y = len; o.rotation.x = rz; o.position.y = y; p.add(o); };
    bar(1.3, 0.75, 0.45); bar(1.3, -0.75, 0.45);
    const top = new THREE.Mesh(geo('ptop', () => new THREE.BoxGeometry(1.7, 0.06, 0.12)), m.under); top.position.y = 0.95; p.add(top);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

// ------------------------------------------------------------ percorso lungo i binari
// campioni ogni 2 m: x, z, quota del ferro e distanza progressiva. Si allunga in avanti.
class Path {
  constructor() { this.x = []; this.z = []; this.y = []; this.s = []; this.used = new Set(); this.closed = false; this.tail = null; }
  get L() { return this.s.length ? this.s[this.s.length - 1] : 0; }
  push(x, z, y) {
    const n = this.x.length;
    if (n) { const d = Math.hypot(x - this.x[n - 1], z - this.z[n - 1]); if (d < 0.05) return; this.s.push(this.s[n - 1] + d); } else this.s.push(0);
    this.x.push(x); this.z.push(z); this.y.push(y);
  }
  // punto a distanza s (interpolato); fuori dai capi si allunga in linea retta
  at(s) {
    const S = this.s, n = S.length;
    if (n < 2) return { x: this.x[0] || 0, z: this.z[0] || 0, y: this.y[0] || 0 };
    let i;
    if (s <= 0) i = 0; else if (s >= S[n - 1]) i = n - 2;
    else { let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; } i = lo; }
    const t = (s - S[i]) / ((S[i + 1] - S[i]) || 1);
    return { x: this.x[i] + (this.x[i + 1] - this.x[i]) * t, z: this.z[i] + (this.z[i + 1] - this.z[i]) * t, y: this.y[i] + (this.y[i + 1] - this.y[i]) * t };
  }
}

export class Trains {
  constructor(G) {
    this.G = G; this.list = []; this.checkT = rand(8, 20); this.ends = null; this.endsN = -1;
    this.G.traffic.trains = this.G.traffic.trains || [];
  }

  // quota del ferro lungo un tratto (come in roads.js buildRails, +16 cm del ferro)
  railY(r, k, t, x, z) {
    if (r.bridge && r.cum) { const s = r.cum[k] + t * (r.cum[k + 1] - r.cum[k]); return r.h0 + (r.h1 - r.h0) * s / (r.cum[r.cum.length - 1] || 1) + 0.41; }
    return this.G.terrain.height(x, z) + 0.41;
  }
  // capi dei tratti di binario caricati (per unirli): griglia da 4 m
  endIndex() {
    const rails = this.G.roads.rails;
    if (this.ends && this.endsN === rails.length) return this.ends;
    const E = new Map();
    rails.forEach((r, ri) => {
      if (!r.p || r.p.length < 2) return;
      for (const end of [0, 1]) {
        const q = end ? r.p[r.p.length - 1] : r.p[0], key = Math.round(q[0] / 4) * 100003 + Math.round(q[1] / 4);
        if (!E.has(key)) E.set(key, []);
        E.get(key).push({ ri, end });
      }
    });
    this.ends = E; this.endsN = rails.length;
    return E;
  }
  // aggiunge al percorso il tratto ri (dal capo 'from' o da un punto intermedio k0)
  appendRail(P, ri, rev, k0 = null) {
    const r = this.G.roads.rails[ri], p = r.p, n = p.length;
    P.used.add(ri);
    const idx = [];
    if (k0 === null) { for (let k = 0; k < n - 1; k++) idx.push(rev ? n - 2 - k : k); }
    else if (!rev) { for (let k = k0; k < n - 1; k++) idx.push(k); } else { for (let k = k0; k >= 0; k--) idx.push(k); }
    for (const k of idx) {
      const [ax, az] = p[k], [bx, bz] = p[k + 1], L = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.ceil(L / STEP));
      for (let j = 0; j <= m; j++) {
        const t = rev ? 1 - j / m : j / m, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        P.push(x, z, this.railY(r, k, t, x, z));
      }
    }
    P.tail = { ri, end: rev ? 0 : 1 };
  }
  // prosegue dal capo del percorso sul tratto piu' dritto (agli scambi si va dritti)
  extend(P, maxLen) {
    const rails = this.G.roads.rails, E = this.endIndex();
    const target = P.L + maxLen;
    while (P.L < target && P.tail) {
      const n = P.x.length;
      if (n < 2) return false;
      const ex = P.x[n - 1], ez = P.z[n - 1];
      let dx = ex - P.x[Math.max(0, n - 4)], dz = ez - P.z[Math.max(0, n - 4)]; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
      let best = null, bestDot = 0.8;
      const kx = Math.round(ex / 4), kz = Math.round(ez / 4);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const c of E.get((kx + a) * 100003 + kz + b) || []) {
        if (P.used.has(c.ri) || deepRail(rails[c.ri])) continue;      // gallerie vere: il treno si ferma all'imbocco
        const p = rails[c.ri].p, q = c.end ? p[p.length - 1] : p[0], nq = c.end ? p[p.length - 2] : p[1];
        if (Math.hypot(q[0] - ex, q[1] - ez) > ENDTOL) continue;
        let ox = nq[0] - q[0], oz = nq[1] - q[1]; const ol = Math.hypot(ox, oz) || 1;
        const dot = (ox * dx + oz * dz) / ol;
        if (dot > bestDot) { bestDot = dot; best = c; }
      }
      if (!best) { P.tail = null; P.closed = true; return false; }
      this.appendRail(P, best.ri, best.end === 1);
    }
    return true;
  }

  // ------------------------------------------------------------ comparsa
  trySpawn(px, pz) {
    const G = this.G, rails = G.roads.rails;
    // punto di binario piu' vicino al giocatore
    let best = null, bd = NEAR;
    rails.forEach((r, ri) => {
      if (!r.p || deepRail(r)) return;
      const p = r.p;
      for (let k = 0; k < p.length - 1; k++) {
        const [ax, az] = p[k], [bx, bz] = p[k + 1], vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz || 1;
        const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / l2)), x = ax + vx * t, z = az + vz * t, d = Math.hypot(px - x, pz - z);
        if (d < bd) { bd = d; best = { ri, k }; }
      }
    });
    if (!best) return false;
    // percorso: dal punto vicino si torna indietro per partire lontano, poi si va avanti
    const dirFwd = Math.random() < 0.5;        // true: il treno va verso i capi bassi del tratto
    const back = new Path();
    this.appendRail(back, best.ri, dirFwd, best.k);
    this.extend(back, SPAWN_BACK);
    // 'back' va dal punto vicino all'indietro: lo si rovescia per avere il percorso nel verso di marcia
    const P = new Path();
    for (let i = back.x.length - 1; i >= 0; i--) P.push(back.x[i], back.z[i], back.y[i]);
    P.used = new Set(back.used);
    const sNear = P.L;
    const cars = 3 + Math.floor(Math.random() * 3), len = cars * (CAR_L + GAP);
    if (sNear < len + 60) return false;             // binario troppo corto alle spalle
    // in avanti dal punto vicino (verso opposto al ritorno)
    this.appendRail(P, best.ri, !dirFwd, dirFwd ? best.k + 1 : best.k - 1);
    this.extend(P, 900);
    if (P.L - sNear < 120) return false;
    const train = { P, cars: [], speed: rand(18, 31), vmax: 0, s: Math.max(len + 5, sNear - SPAWN_BACK), stopT: 0, bodies: [] };
    train.vmax = train.speed;
    for (let i = 0; i < cars; i++) {
      const m = buildCar(i === 0 ? 1 : i === cars - 1 ? -1 : 0, i === 0 || i === cars - 1);
      G.scene.add(m);
      const body = { x: 0, z: 0, h: 0, y: 0, box: { halfL: CAR_L / 2, halfW: HALF_W }, speed: 0, type: 'train', train: true };
      train.cars.push(m); train.bodies.push(body); G.traffic.trains.push(body);
    }
    this.list.push(train);
    this.place(train);
    return true;
  }
  remove(T) {
    const G = this.G;
    for (const m of T.cars) G.scene.remove(m);
    G.traffic.trains = G.traffic.trains.filter((b) => !T.bodies.includes(b));
    this.list.splice(this.list.indexOf(T), 1);
  }
  clear() { for (const T of this.list.slice()) this.remove(T); }

  // carrozze lungo il percorso: ogni carrozza sta sui due carrelli (inclinata in salita)
  place(T) {
    const P = T.P;
    for (let i = 0; i < T.cars.length; i++) {
      const sc = T.s - CAR_L / 2 - i * (CAR_L + GAP);
      const a = P.at(sc + CAR_L / 2 - 3.2), b = P.at(sc - CAR_L / 2 + 3.2);
      const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, y = (a.y + b.y) / 2, h = Math.atan2(a.x - b.x, a.z - b.z);
      const m = T.cars[i];
      m.position.set(x, y, z);
      m.rotation.set(-Math.atan2(a.y - b.y, Math.hypot(a.x - b.x, a.z - b.z)), h, 0, 'YXZ');
      const B = T.bodies[i]; B.x = x; B.z = z; B.y = y; B.h = h; B.speed = T.speed;
    }
  }

  // ------------------------------------------------------------ ogni fotogramma
  update(dt) {
    const G = this.G, f = G.foot, v = G.vehicle, p = f.on ? f : v;
    if (!p || !G.roads || !G.roads.rails) return;
    this.checkT -= dt;
    if (this.checkT <= 0) {
      this.checkT = rand(CHECK[0], CHECK[1]);
      if (!this.list.length && !G.loadingWorld && !(v && v.isPlane && !f.on) && Math.random() < CHANCE) this.trySpawn(p.x, p.z);
    }
    for (const T of this.list.slice()) {
      const P = T.P;
      if (!P.closed && P.L - T.s < 500) this.extend(P, 600);
      // capolinea (fine dei binari caricati): frenata dolce fino a fermarsi
      let vt = T.vmax;
      if (P.closed) vt = Math.min(vt, Math.sqrt(Math.max(0, 2 * 0.9 * (P.L - 8 - T.s))));
      T.speed += Math.max(-1.2 * dt, Math.min(0.6 * dt, vt - T.speed));
      if (T.speed < 0.05) { T.speed = 0; T.stopT += dt; } else T.stopT = 0;
      T.s += T.speed * dt;
      this.place(T);
      // lontano dal giocatore (o fermo al capolinea da un po' e non vicino): sparisce
      const head = T.bodies[0], last = T.bodies[T.bodies.length - 1];
      const dHead = Math.hypot(head.x - p.x, head.z - p.z), dLast = Math.hypot(last.x - p.x, last.z - p.z);
      T.minD = Math.min(T.minD || 1e9, dHead);
      if ((Math.min(dHead, dLast) > 1300 && T.minD < 1300 - 50) || Math.min(dHead, dLast) > 2200 || (T.stopT > 25 && Math.min(dHead, dLast) > 250)) { this.remove(T); continue; }
      this.hits(T, dt);
    }
  }

  // investimenti: giocatore a piedi (muore) e auto del traffico (relitti spinti via). Le auto
  // guidate (giocatore, volanti, avversari) urtano le carrozze in vehicle.js come un ostacolo mobile
  hits(T, dt) {
    const G = this.G, f = G.foot;
    T.clock = (T.clock || 0) + dt;
    if (T.speed < 1) return;
    const inBox = (B, x, z, pad) => {
      const fx = Math.sin(B.h), fz = Math.cos(B.h), dx = x - B.x, dz = z - B.z;
      const a = dx * fx + dz * fz, l = dx * fz - dz * fx;
      return Math.abs(a) < B.box.halfL + pad && Math.abs(l) < B.box.halfW + pad ? { a, l } : null;
    };
    // auto guidate (giocatore, volanti, avversari) e traffico: le liste si fanno una volta sola
    const driven = [G.foot.on ? null : G.vehicle, ...(G.police ? G.police.cars.map((c) => c.v) : []), ...(G.career && G.career.mission && G.career.mission.rivals ? G.career.mission.rivals.map((r) => r.v) : [])];
    const TR = G.traffic, CR = G.crash, riding = !!(G.multi && G.multi.ride);   // passeggero di un amico: e' in auto, non a piedi
    for (const B of T.bodies) {
      if (f.on && !riding && !(G.copFire && G.copFire.pending) && Math.abs(f.y - B.y) < 4 && inBox(B, f.x, f.z, 0.45)) {
        G.shake = Math.max(G.shake || 0, 0.8);
        if (G.copFire) { G.copFire.hp = 0; G.copFire.wasted(); }
        G.toast && G.toast('🚆 Investito dal treno! Ricoverato (−10% dei soldi)', 3500);
      }
      // auto guidate: l'urto in vehicle.js le spinge e le danneggia; in piu' si sbalzano di lato, girando,
      // invece di restare incastrate davanti al muso per centinaia di metri
      for (const v of driven) {
        if (!v || v.isPlane || (v.trainKick || 0) > T.clock) continue;
        const q = inBox(B, v.x, v.z, (v.spec ? v.spec.W / 2 : 0.9) + 0.25);
        if (!q || Math.abs(v.y - B.y) > 4) continue;
        const fx = Math.sin(B.h), fz = Math.cos(B.h), side = Math.abs(q.l) > 0.2 ? Math.sign(q.l) : (Math.random() < 0.5 ? -1 : 1), sp = T.speed;
        const wx = fx * sp * 0.75 + fz * side * sp * 0.5, wz = fz * sp * 0.75 - fx * side * sp * 0.5;
        const vf = Math.sin(v.h), vfz = Math.cos(v.h), vl = Math.cos(v.h), vlz = -Math.sin(v.h);
        v.u = wx * vf + wz * vfz; v.v = wx * vl + wz * vlz; v.w = side * 2.5;
        v.x += fz * side * 0.6; v.z -= fx * side * 0.6;
        v.trainKick = T.clock + 1.2;
        if (v === G.vehicle) { G.shake = Math.max(G.shake || 0, 0.7); G.toast && G.toast('🚆 Preso dal treno!', 1800); }
      }
      for (let i = TR.cars.length - 1; i >= 0; i--) {
        const c = TR.cars[i];
        if (c.ext || Math.abs(c.x - B.x) > 30 || Math.abs(c.z - B.z) > 30) continue;
        const q = inBox(B, c.x, c.z, c.box.halfW);
        if (!q) continue;
        // via di lato, nel verso della marcia del treno
        const fx = Math.sin(B.h), fz = Math.cos(B.h), side = q.l >= 0 ? 1 : -1, sp = T.speed;
        const vx = fx * sp * 0.8 + fz * side * sp * 0.35, vz = fz * sp * 0.8 - fx * side * sp * 0.35;
        if (CR && CR.wreckTraffic) CR.wreckTraffic(c, vx, vz, side * 1.5);
        else { TR.release(c); TR.cars.splice(i, 1); }
      }
    }
  }
}
