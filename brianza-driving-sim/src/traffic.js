import * as THREE from 'three';
import { makeCarFleet, registerBody, bodySpec, FLEET_STYLE } from './vendor/city/car.js';

// Carrozzerie del traffico: oltre alle quattro di base, quelle delle auto guidabili (bds-*, registrate
// in cars.js) e sei sagome in piu' solo per il traffico. Ogni posto della flotta ne ha una fissa.
registerBody('tr-hatch', 'wagon', { sz: 0.86, sy: 1.0, sx: 0.93, wheelR: 0.29 });
registerBody('tr-estate', 'wagon', { sz: 1.07, sy: 0.97, sx: 1.0 });
registerBody('tr-mpv', 'wagon', { sz: 1.0, sy: 1.13, sx: 1.0, wheelR: 0.33 });
registerBody('tr-coupe', 'car', { sz: 0.97, sy: 0.9, sx: 1.02 });
registerBody('tr-limo', 'car', { sz: 1.1, sy: 1.02, sx: 1.03 });
registerBody('tr-minivan', 'van', { sz: 0.88, sy: 0.86, sx: 0.95, wheelR: 0.32 });
// Con le auto vere (src/realcars.js, caricate all'avvio) il traffico usa i loro modelli: le berline e le
// sportive al posto delle "auto", SUV, monovolume e citycar al posto delle "familiari" (le piu' comuni
// ripetute). Se i modelli non ci sono restano le carrozzerie disegnate.
const FLEET_DRAWN = {
  car: ['car', 'bds-sedan', 'bds-sport', 'tr-coupe', 'tr-limo'],
  wagon: ['wagon', 'bds-city', 'bds-compact', 'bds-suv', 'tr-hatch', 'tr-estate', 'tr-mpv'],
  van: ['van', 'bds-van', 'tr-minivan'],
  bus: ['bus'],
};
const FLEET_REAL = {
  car: ['rc-accord', 'rc-accord', 'rc-model3', 'rc-model3', 'rc-camaro', 'rc-mustang', 'rc-c8', 'rc-miata', 'rc-k-taxi'],
  wagon: ['rc-crv', 'rc-crv', 'rc-mini', 'rc-odyssey', 'rc-grandcherokee', 'rc-tahoe'],
  van: ['van', 'bds-van', 'tr-minivan', 'rc-f150', 'rc-k-van', 'rc-k-delivery', 'rc-k-deliveryflat', 'rc-k-truckflat', 'rc-k-ambulance'],
  bus: ['bus', 'rc-k-garbage'],
};
// negli stili cartoon (FLEET_STYLE.toy) solo i modelli 3D (rc-...: auto vere o Kenney): niente carrozzerie disegnate a scatole
// (l'autobus resta: il kit non ne ha uno; si alterna al camion dei rifiuti)
export const FLEET_VARIANTS = new Proxy({}, { get: (_, t) => {
  const r = (FLEET_REAL[t] || []).filter((n) => bodySpec(n));
  if (FLEET_STYLE.toy) { const k = r.filter((n) => n.startsWith('rc-')); if (k.length) return t === 'bus' ? ['bus', ...k] : k; }
  return r.some((n) => n.startsWith('rc-')) ? r : FLEET_DRAWN[t];
} });
// a quale veicolo guidabile corrisponde una carrozzeria (salendo su un'auto del traffico)
export const BODY_SPEC = { car: 'sedan', wagon: 'compact', van: 'van', bus: 'bus', 'tr-hatch': 'city', 'tr-estate': 'compact', 'tr-mpv': 'suv', 'tr-coupe': 'sport', 'tr-limo': 'sedan', 'tr-minivan': 'van' };
import { VEHICLE_BOX, fleetTypeFor } from './vendor/city/vehicles.js';
import { nextNormal } from './vendor/city/terrain-shim.js';
import { CLS, F, NT } from './roads.js';
import { signalState } from './signs.js';

// Traffico AI sulla rete reale: rispetta sensi unici, limiti, semafori, distanze (modello IDM),
// da' la precedenza in rotatoria e nelle immissioni, si ferma per i pedoni. I veicoli (auto,
// familiari, furgoni, autobus) sono la flotta istanziata del progetto "city".
// Qui vivono anche le auto parcheggiate nei parcheggi reali e quelle lasciate dal giocatore.
const SLOTS = 72, FAR = 1e6, PALETTE = 14;

// ingombro: quello misurato sul modello vero, se la carrozzeria e' una delle auto vere
const boxOf = (fleet, slot, type) => {
  const b = fleet.bodyOf ? bodySpec(fleet.bodyOf(slot)) : null;
  return b && b.real ? { halfL: b.real.meta.length / 2, halfW: b.real.meta.width * 0.45 } : VEHICLE_BOX[type];
};

// alberi dei dati di un blocco in celle da 10 m: (x, z, r) => c'e' un tronco entro r?
function treeIndex(tile) {
  const trees = new Map(), tr = (tile && tile.tr) || [];
  for (let i = 0; i < tr.length; i += 2) { const x = tr[i] / 10, z = tr[i + 1] / 10, k = Math.floor(x / 10) + ',' + Math.floor(z / 10); (trees.get(k) || trees.set(k, []).get(k)).push(x, z); }
  return (x, z, r) => {
    for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) { const L = trees.get((Math.floor(x / 10) + a) + ',' + (Math.floor(z / 10) + c)); if (L) for (let i = 0; i < L.length; i += 2) if (Math.hypot(L[i] - x, L[i + 1] - z) < r) return true; }
    return false;
  };
}

export class Traffic {
  constructor(world) {
    this.world = world; this.R = world.roads;
    this.cars = [];
    this.target = 35;
    this.group = new THREE.Group();
    this.fleet = makeCarFleet(SLOTS, { variants: FLEET_VARIANTS });
    const PARK_SLOTS = (world.settings && world.settings.parked) || 288;   // auto parcheggiate visibili insieme
    this.parkFleet = makeCarFleet(PARK_SLOTS, { variants: FLEET_VARIANTS });
    this.group.add(this.fleet.group, this.parkFleet.group);
    this.free = [];
    for (let i = SLOTS - 1; i >= 0; i--) { this.free.push(i); this.fleet.setAt(i, FAR, FAR, 0, 0, -100); }
    // posti delle auto parcheggiate per tipo e per carrozzeria (bodyOf: il modello e' legato al posto)
    this.parkPools = { car: [], wagon: [], van: [] };
    this.parkBodies = { car: {}, wagon: {}, van: {} };
    this.parkOwner = new Array(PARK_SLOTS).fill(null);      // posto -> stallo che lo usa
    for (let i = 0; i < PARK_SLOTS; i++) {
      this.parkFleet.setAt(i, FAR, FAR, 0, 0, -100);
      const t = fleetTypeFor(i);
      if (!this.parkPools[t]) continue;
      this.parkPools[t].push(i);
      const b = this.parkFleet.bodyOf ? this.parkFleet.bodyOf(i) : t;
      (this.parkBodies[t][b] || (this.parkBodies[t][b] = [])).push(i);
    }
    // fascio dei fari a terra (solo di notte)
    const bc = document.createElement('canvas'); bc.width = 32; bc.height = 64;
    const bx = bc.getContext('2d'), bg = bx.createRadialGradient(16, 60, 2, 16, 40, 44);
    bg.addColorStop(0, 'rgba(255,240,200,0.9)'); bg.addColorStop(0.5, 'rgba(255,235,190,0.28)'); bg.addColorStop(1, 'rgba(255,230,180,0)');
    bx.fillStyle = bg; bx.fillRect(0, 0, 32, 64);
    this.beamMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(bc), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, fog: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12 });
    const beamGeo = new THREE.PlaneGeometry(5, 16); beamGeo.rotateX(-Math.PI / 2); beamGeo.rotateY(Math.PI); beamGeo.translate(0, 0.12, 10.5);
    this.beams = new THREE.InstancedMesh(beamGeo, this.beamMat, SLOTS);
    this.beams.frustumCulled = false; this.beams.visible = false;
    this.group.add(this.beams);
    this.statics = [];       // auto ferme lasciate dal giocatore: {x, z, h, box}
    this.trains = []; this.friends = [];        // carrozze dei treni (src/trains.js): ostacoli mobili a massa infinita
    this.obstacles = [];     // punti da non investire: [x, z] (pedoni in strada, giocatore a piedi)
    this.parkSpots = new Map();
    this.parkTimer = 0;
    this.spawnTimer = 0;
    this.time = 0;
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._up = new THREE.Vector3(0, 1, 0); this._p = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1);
  }

  setNight(f) {
    this.beamMat.opacity = Math.max(0, f - 0.3) * 0.8; this.beams.visible = f > 0.31;
    if (this.fleet.setNight) this.fleet.setNight(f);                  // fari e fanali accesi
    if (this.parkFleet.setNight) this.parkFleet.setNight(f, 0.05);    // le parcheggiate restano spente
  }

  release(c) { if (c.ext) return; this.fleet.setAt(c.slot, FAR, FAR, 0, 0, -100); this.free.push(c.slot); }
  clear() { for (const c of this.cars) this.release(c); this.cars = this.cars.filter((c) => c.ext); }
  // zona libera dal traffico ({x, z, r}): es. la griglia di partenza delle gare. Chi c'e' dentro sparisce
  // e li' non nasce nessuno finche' la zona resta impostata
  inKeepOut(x, z) { const k = this.keepOut; return !!k && Math.hypot(x - k.x, z - k.z) < k.r; }

  // Veicoli "esterni" che circolano con le stesse regole del traffico (corsia, limiti, semafori,
  // precedenze, distanza di sicurezza) ma con un modello proprio: le volanti di pattuglia.
  // Chi li aggiunge li disegna e li toglie; il traffico li muove e li vede come ostacoli.
  addAgent(x, z, h, box, opt = {}) {
    const R = this.R;
    const nr = R.nearest(x, z, opt.radius || 30, (w) => w.drivable && w.cls <= CLS.LIVING && !(w.flags & F.PRIVATE));
    if (!nr) return null;
    const w = R.ways[nr.wi], A = w.nodes[nr.k], B = w.nodes[nr.k + 1];
    const segH = Math.atan2(R.nx[B] - R.nx[A], R.nz[B] - R.nz[A]);
    const dir = w.oneway || Math.cos(segH - h) >= 0 ? 1 : -1;
    const segLen = w.cum[nr.k + 1] - w.cum[nr.k];
    const c = { ext: true, slot: -1, type: 'car', box, colour: 0, wi: nr.wi, k: nr.k, dir, s: (dir > 0 ? nr.t : 1 - nr.t) * segLen,
      speed: opt.speed || 0, x: nr.px, z: nr.pz, y: 0, h, slope: 0, mood: opt.mood || 1, next: null, yield: false, bumped: 0, stuck: 0 };
    this.chooseNext(c);
    this.cars.push(c);
    this.place(c, opt.speed ? 0.016 : 0);
    return c;
  }
  removeAgent(c) { const i = this.cars.indexOf(c); if (i >= 0) this.cars.splice(i, 1); }

  segEnds(c) {
    const w = this.R.ways[c.wi];
    return c.dir > 0 ? [w.nodes[c.k], w.nodes[c.k + 1]] : [w.nodes[c.k + 1], w.nodes[c.k]];
  }

  spawn(px, pz) {
    const R = this.R;
    if (!this.free.length) return;
    for (let attempt = 0; attempt < 6; attempt++) {
      const ang = Math.random() * Math.PI * 2, dist = 180 + Math.random() * 480;
      const x = px + Math.cos(ang) * dist, z = pz + Math.sin(ang) * dist;
      const nr = R.nearest(x, z, 70, (w) => w.drivable && w.cls <= CLS.LIVING && !(w.flags & F.PRIVATE));
      if (!nr) continue;
      const w = R.ways[nr.wi];
      // gli autobus solo sulle strade principali
      let si = this.free.length - 1 - Math.floor(Math.random() * Math.min(6, this.free.length));
      if (fleetTypeFor(this.free[si]) === 'bus' && w.cls > CLS.TERTIARY) { si = this.free.findIndex((s) => fleetTypeFor(s) !== 'bus'); if (si < 0) return; }
      const dir = w.oneway ? 1 : (Math.random() < 0.5 ? 1 : -1);
      const segLen = w.cum[nr.k + 1] - w.cum[nr.k];
      const s = (dir > 0 ? nr.t : 1 - nr.t) * segLen;
      if (this.cars.some((c) => Math.hypot(c.x - nr.px, c.z - nr.pz) < 25) || this.inKeepOut(nr.px, nr.pz)) continue;
      const slot = this.free.splice(si, 1)[0], type = fleetTypeFor(slot);
      const car = { slot, type, box: boxOf(this.fleet, slot, type), colour: Math.floor(Math.random() * PALETTE), wi: nr.wi, k: nr.k, dir, s,
        speed: Math.min(w.limit, 50) / 3.6 * 0.7, x: nr.px, z: nr.pz, y: 0, h: 0, slope: 0,
        mood: (type === 'bus' ? 0.74 : 0.86) + Math.random() * 0.2, next: null, yield: false, bumped: 0, stuck: 0 };
      this.chooseNext(car);
      this.cars.push(car);
      this.place(car, 0);
      return;
    }
  }

  // sceglie il prossimo tratto all'arrivo nel nodo finale del segmento corrente
  chooseNext(c) {
    const R = this.R;
    const w = R.ways[c.wi];
    const [A, B] = this.segEnds(c);
    const nextK = c.k + c.dir;
    const atEnd = c.dir > 0 ? c.k + 1 === w.nodes.length - 1 : c.k === 0;
    c.yield = false;
    if (!atEnd && R.degree[B] < 3) { c.next = { wi: c.wi, k: nextK, dir: c.dir, turn: 0 }; return; }
    const opts = [];
    const inAng = Math.atan2(R.nx[B] - R.nx[A], R.nz[B] - R.nz[A]);
    for (let o = R.adjHead[B]; o >= 0; o = R.adjNext[o]) {
      const wi = R.adjWay[o], p = R.adjPos[o], w2 = R.ways[wi];
      if (!w2.drivable || w2.cls > CLS.LIVING || (w2.flags & F.PRIVATE)) continue;
      if (c.type === 'bus' && w2.cls > CLS.UNCLASSIFIED) continue;
      const cand = [];
      if (p < w2.nodes.length - 1) cand.push({ wi, k: p, dir: 1, to: w2.nodes[p + 1] });
      if (p > 0 && !w2.oneway) cand.push({ wi, k: p - 1, dir: -1, to: w2.nodes[p - 1] });
      for (const cd of cand) {
        if (cd.wi === c.wi && cd.k === c.k && cd.dir === -c.dir) continue; // inversione
        const outAng = Math.atan2(R.nx[cd.to] - R.nx[B], R.nz[cd.to] - R.nz[B]);
        let turn = outAng - inAng;
        while (turn > Math.PI) turn -= 2 * Math.PI; while (turn < -Math.PI) turn += 2 * Math.PI;
        let wgt = 1 + Math.max(0, 6 - w2.cls) * 0.5;
        if (Math.abs(turn) < 0.4) wgt *= 2.5;
        if (Math.abs(turn) > 2.6) wgt *= 0.05;
        opts.push({ ...cd, turn, wgt });
      }
    }
    if (!opts.length) { c.next = { wi: c.wi, k: c.k, dir: -c.dir, turn: Math.PI }; return; }
    let r = Math.random() * opts.reduce((s, o) => s + o.wgt, 0);
    c.next = opts[opts.length - 1];
    for (const o of opts) { r -= o.wgt; if (r <= 0) { c.next = o; break; } }
    // precedenza: ingresso in rotatoria, immissione da rampa, sbocco su strada piu' importante
    const nw = R.ways[c.next.wi];
    c.yield = c.next.wi !== c.wi && (((nw.flags & F.ROUNDABOUT) && !(w.flags & F.ROUNDABOUT)) || ((w.flags & F.LINK) && !(nw.flags & F.LINK)) || nw.cls < w.cls);
  }

  place(c, dt) {
    const R = this.R, w = R.ways[c.wi];
    const [A, B] = this.segEnds(c);
    const ax = R.nx[A], az = R.nz[A], bx = R.nx[B], bz = R.nz[B];
    const L = Math.hypot(bx - ax, bz - az) || 0.01;
    const f = Math.min(1, c.s / L);
    const dx = (bx - ax) / L, dz = (bz - az) / L;
    const lane = R.laneCenter(w, c.dir);
    const x = ax + dx * c.s - dz * lane, z = az + dz * c.s + dx * lane;
    const t = c.dir > 0 ? f : 1 - f;
    const y = R.heightOn(c.wi, c.k, t, x, z);
    // pendenza lungo la marcia (per inclinare la carrozzeria)
    const f2 = Math.min(1, (c.s + 2) / L), t2 = c.dir > 0 ? f2 : 1 - f2;
    const y2 = R.heightOn(c.wi, c.k, t2, x + dx * (f2 - f) * L, z + dz * (f2 - f) * L);
    const slope = f2 > f ? (y2 - y) / ((f2 - f) * L) : c.slope;
    c.slope += (slope - c.slope) * Math.min(1, (dt || 1) * 5);
    c.x = x; c.z = z; c.y = y;
    const th = Math.atan2(dx, dz);
    if (dt === 0) c.h = th;
    let dh = th - c.h; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
    c.h += dh * Math.min(1, dt * 6);
  }

  draw(c) {
    const fx = Math.sin(c.h), fz = Math.cos(c.h);
    const n = Math.hypot(c.slope, 1);
    nextNormal.x = -fx * c.slope / n; nextNormal.y = 1 / n; nextNormal.z = -fz * c.slope / n;
    this.fleet.setAt(c.slot, c.x, c.z, c.h, c.colour, c.y);
    if (this.beams.visible) {
      this._q.setFromAxisAngle(this._up, c.h); this._p.set(c.x + fx * (c.box.halfL - 2.2), c.y, c.z + fz * (c.box.halfL - 2.2));
      this._m.compose(this._p, this._q, this._s); this.beams.setMatrixAt(c.slot, this._m);
    }
  }

  // player: { x, z, h, u, wi } (wi = via su cui si trova, -1 se nessuna)
  update(dt, player, time) {
    this.time = time;
    const R = this.R;
    const px = player.x, pz = player.z;
    if (this.fleet.setViewer) this.fleet.setViewer(px, pz);    // dettaglio delle auto in base alla distanza
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i];
      if (c.ext) continue;
      if (Math.hypot(c.x - px, c.z - pz) > 800 || c.stuck > 40 || this.inKeepOut(c.x, c.z)) { this.release(c); this.cars.splice(i, 1); }
    }
    this.spawnTimer -= dt;
    if (this.cars.length - this.cars.filter((c) => c.ext).length < this.target && this.spawnTimer <= 0) { this.spawn(px, pz); this.spawnTimer = 0.15; }
    this.parkTimer -= dt;
    if (this.parkTimer <= 0) { this.parkTimer = 1.5; this.refreshParked(px, pz); }

    const pfx = Math.sin(player.h), pfz = Math.cos(player.h);
    const pu = Math.max(0, player.u);
    for (const c of this.cars) {
      const w = R.ways[c.wi];
      const [A, B] = this.segEnds(c);
      const L = Math.hypot(R.nx[B] - R.nx[A], R.nz[B] - R.nz[A]);
      const remain = L - c.s;
      const fx = Math.sin(c.h), fz = Math.cos(c.h);
      let v0 = w.limit / 3.6 * c.mood;
      if (c.next && Math.abs(c.next.turn) > 0.35) {
        const vt = Math.abs(c.next.turn) > 1.0 ? 5.5 : 9;
        v0 = Math.min(v0, Math.sqrt(vt * vt + 2 * 2.2 * Math.max(0, remain - 3)));
      }
      // ostacolo piu' vicino davanti (veicoli, giocatore, pedoni)
      let gap = 1e9, lead = 0;
      const check = (ox, oz, ov, ofx, ofz, olen) => {
        const rx = ox - c.x, rz = oz - c.z;
        const along = rx * fx + rz * fz;
        if (along <= 0 || along > 60) return;
        const lat = Math.abs(rx * fz - rz * fx);
        const same = ofx * fx + ofz * fz;
        if (lat > (same > 0.3 ? 2.0 : 1.4)) return;
        const g = along - c.box.halfL - olen - 0.4;
        if (g < gap) { gap = g; lead = ov * Math.max(0, same); }
      };
      for (const o of this.cars) if (o !== c) check(o.x, o.z, o.speed, Math.sin(o.h), Math.cos(o.h), o.box.halfL);
      if (player.active !== false) check(px, pz, pu, pfx, pfz, 2.2);
      for (const s of this.statics) check(s.x, s.z, 0, Math.sin(s.h), Math.cos(s.h), s.box.halfL);
      for (const o of this.obstacles) check(o[0], o[1], 0, 0, 0, 0.6);
      // semafori sul nodo finale del segmento
      const sigNode = R.ntag[B] === NT.SIGNALS ? B : (c.next && R.ntag[this.nodeAfter(c)] === NT.SIGNALS && remain < 35 ? -2 : -1);
      if (sigNode !== -1) {
        const dist = sigNode === B ? remain : remain + 20;
        const group = Math.abs(fx) > Math.abs(fz) ? 1 : 0;
        const st = signalState(group, time);
        if ((st === 'R' || (st === 'Y' && dist > 14)) && dist > 1.5) { const g = dist - 3.5 - c.box.halfL + 2.2; if (g < gap) { gap = Math.max(0.1, g); lead = 0; } }
      }
      // precedenza: si ferma prima del nodo se arriva qualcuno sulla strada in cui si immette
      if (c.yield && remain < 18 && remain > 0.3) {
        const nxB = R.nx[B], nzB = R.nz[B];
        let conflict = false;
        const test = (ox, oz, ov, ofx, ofz, owi) => {
          if (conflict || ov < 1.5 || owi === c.wi) return;
          const dx = nxB - ox, dz = nzB - oz, d = Math.hypot(dx, dz);
          if (d > 10 + ov * 3.2 || d < 0.5) return;
          if ((dx * ofx + dz * ofz) / d < 0.6) return;
          conflict = true;
        };
        for (const o of this.cars) if (o !== c) test(o.x, o.z, o.speed, Math.sin(o.h), Math.cos(o.h), o.wi);
        if (player.active !== false) test(px, pz, pu, pfx, pfz, player.wi);
        if (conflict) { const g = remain - 2.2 - c.box.halfL + 2.2; if (g < gap) { gap = Math.max(0.1, g); lead = 0; } }
      }
      if (c.bumped > 0) { c.bumped -= dt; v0 = 0; }
      // IDM
      const a0 = c.type === 'bus' ? 1.1 : 1.6, b0 = 2.4, s0 = 2.2, T = 1.25;
      const v = c.speed;
      let acc = a0 * (1 - Math.pow(Math.max(0, v) / Math.max(0.1, v0), 4));
      if (gap < 1e8) {
        const ss = s0 + v * T + v * (v - lead) / (2 * Math.sqrt(a0 * b0));
        acc -= a0 * Math.pow(Math.max(0, ss) / Math.max(0.3, gap), 2);
      }
      acc = Math.max(-9, acc);
      c.speed = Math.max(0, v + acc * dt);
      if (c.speed < 0.1) c.stuck += dt; else c.stuck = 0;
      c.s += c.speed * dt;
      let guard = 0;
      while (guard++ < 8) {
        const [A2, B2] = this.segEnds(c);
        const L2 = Math.hypot(R.nx[B2] - R.nx[A2], R.nz[B2] - R.nz[A2]);
        if (c.s < L2) break;
        c.s -= L2;
        const n = c.next || { wi: c.wi, k: c.k, dir: -c.dir };
        c.wi = n.wi; c.k = n.k; c.dir = n.dir;
        this.chooseNext(c);
      }
      this.place(c, dt);
      if (!c.ext) this.draw(c);
    }
    if (this.beams.visible) this.beams.instanceMatrix.needsUpdate = true;
  }

  nodeAfter(c) {
    const n = c.next, w = this.R.ways[n.wi];
    return n.dir > 0 ? w.nodes[n.k + 1] : w.nodes[n.k];
  }

  // il giocatore prende un veicolo del traffico: lo toglie dalla circolazione
  take(c) {
    const i = this.cars.indexOf(c);
    if (i < 0) return null;
    const body = this.fleet.bodyOf ? this.fleet.bodyOf(c.slot) : c.type;
    this.cars.splice(i, 1); this.release(c);
    return { type: c.type, body, colour: c.colour, x: c.x, z: c.z, h: c.h };
  }

  nearestCar(x, z, r, maxSpeed = 2.5) {
    let best = null, bd = r;
    for (const c of this.cars) { if (c.ext) continue; const d = Math.hypot(c.x - x, c.z - z) - c.box.halfW; if (d < bd && c.speed <= maxSpeed) { bd = d; best = c; } }
    return best;
  }

  // ------------------------------------------------------------ auto parcheggiate
  // Auto nei posti reali calcolati dalla pipeline (stalli mappati, corsie, lungo strada, piazzali).
  // L'occupazione varia da un parcheggio all'altro ed e' stabile tra una partita e l'altra.
  computeParkSpots(tileKey, tile) {
    const T = this.world.terrain, col = this.world.collision;
    const pk = (tile && tile.pk) || [], spots = [];
    const hash = (a, b) => { let n = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
    const nearTree = treeIndex(tile);
    for (let i = 0; i < pk.length; i += 5) {
      let x = pk[i] / 10, z = pk[i + 1] / 10; const wd = pk[i + 3] / 10, ln = (pk[i + 4] >> 1) / 10, typ = pk[i + 4] & 1;
      // riempimento del parcheggio (blocchi di 70 m): dal 55% al 95%
      const fill = 0.55 + 0.4 * hash(Math.floor(x / 70), Math.floor(z / 70));
      if (hash(pk[i], pk[i + 1]) > fill) continue;
      let h = pk[i + 2] / 10 * Math.PI / 180;
      if (typ === 0 && hash(pk[i + 1], pk[i]) < 0.45) h += Math.PI;       // a pettine: muso avanti o indietro
      const r2 = hash(pk[i] + 7, pk[i + 1] + 13);
      const type = r2 < 0.7 || wd < 2.35 ? 'car' : r2 < 0.9 ? 'wagon' : (ln >= 5 ? 'van' : 'wagon');
      const box = VEHICLE_BOX[type];
      // fuori dalla carreggiata: gli stalli lungo strada calcolati dai dati finivano spesso in corsia
      const fit = this.fitSpot(x, z, h, box);
      if (!fit) continue;
      const [x2, z2] = fit;
      if (x2 !== x || z2 !== z) { x = x2; z = z2; }
      // niente auto dentro muri, recinzioni, edifici o alberi (controllo dei volumi, dicembre 2026):
      // si scosta fino a 0,8 m dall'ostacolo, senza rientrare in carreggiata; altrimenti niente auto
      const clr = this.clearSpot(x, z, h, box, nearTree);
      if (!clr) continue;
      x = clr[0]; z = clr[1];
      const fx = Math.sin(h), fz = Math.cos(h);
      // niente auto compenetrate: stalli dei dati piu' stretti dell'auto o doppi si scartano
      const cA = [[x + fx * 1.1, z + fz * 1.1], [x - fx * 1.1, z - fz * 1.1]];
      if (spots.some((o) => { const ofx = Math.sin(o.h), ofz = Math.cos(o.h), rr = box.halfW + o.box.halfW - 0.12;
        return cA.some(([ax, az]) => [[o.x + ofx * 1.1, o.z + ofz * 1.1], [o.x - ofx * 1.1, o.z - ofz * 1.1]].some(([bx, bz]) => (ax - bx) ** 2 + (az - bz) ** 2 < rr * rr)); })) continue;
      const objs = [col.addCircle(tileKey, cA[0][0], cA[0][1], box.halfW - 0.08), col.addCircle(tileKey, cA[1][0], cA[1][1], box.halfW - 0.08)];
      // quota: la superficie sotto l'auto (asfalto del parcheggio o della via, che sta 18 cm sopra il
      // terreno, oppure il terreno): prima le auto sugli stalli asfaltati affondavano con le ruote
      const th = T.height(x, z), sf = this.world.roads.surfaceAt(x, z, th + 1.5, -1);
      const spot = { x, z, y: Math.max(th, Math.abs(sf.h - th) < 1.2 ? sf.h : th) + 0.03, h, type, box, colour: Math.floor(hash(pk[i] + 3, pk[i + 1] + 5) * PALETTE), taken: false, objs };
      for (const o of objs) o.park = spot;     // un urto forte la sposta (src/crash.js)
      spots.push(spot);
    }
    this.addPrivateSpots(tileKey, tile, spots, hash, nearTree);
    this.parkSpots.set(tileKey, spots);
    this.parkTimer = 0;
  }

  // Posti privati davanti alle case (dicembre 2026): in circa una casa su tre (villette, case, palazzine
  // piccole) un'auto nel cortile tra la facciata e la strada, perpendicolare alla strada, muso verso casa
  // (ogni tanto entrata in retromarcia). Si scarta se tocca carreggiata o marciapiede, edifici, muri,
  // recinzioni (gia' costruiti: World li fa prima), alberi (dai dati del blocco) o un'altra auto.
  addPrivateSpots(tileKey, tile, spots, hash, nearTree) {
    const B = (tile && tile.b) || [];
    if (!B.length) return;
    const R = this.R, T = this.world.terrain, col = this.world.collision;
    const box = VEHICLE_BOX.car;
    for (const rec of B) {
      const kind = rec[0];
      if (kind !== 1 && kind !== 2 && kind !== 0) continue;
      const ring = []; let x = 0, z = 0;
      for (let i = 8; i < rec.length - 1; i += 2) { x += rec[i]; z += rec[i + 1]; ring.push([x / 10, z / 10]); }
      if (ring.length < 3) continue;
      let cx = 0, cz = 0, area = 0;
      for (let i = 0; i < ring.length; i++) { const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length]; area += ax * bz - bx * az; cx += ax; cz += az; }
      area = Math.abs(area) / 2; cx /= ring.length; cz /= ring.length;
      if (area < 50 || area > (kind === 2 ? 600 : 450)) continue;
      if (hash(Math.round(cx * 10), Math.round(cz * 10)) > 0.34) continue;
      const nr = R.nearest(cx, cz, 45, (w) => w.drivable && w.cls >= 3 && w.cls <= 8 && !(w.flags & (F.BRIDGE | F.TUNNEL)));
      if (!nr) continue;
      const w = R.ways[nr.wi];
      let nx = nr.px - cx, nz = nr.pz - cz; const L = Math.hypot(nx, nz); if (L < 4) continue; nx /= L; nz /= L;
      // la facciata verso la strada: proiezione massima dei vertici su n
      let e = -1e9; for (const [px, pz] of ring) e = Math.max(e, (px - cx) * nx + (pz - cz) * nz);
      const off = e + 1.5 + box.halfL;                      // 1,5 m tra la facciata e il muso (fuori dalla gronda)
      const sx = cx + nx * off, sz = cz + nz * off;
      // spazio fino alla strada: carreggiata + marciapiede + l'auto + un po' di cortile
      const room = L - off;
      if (room < w.width / 2 + 1.6 + box.halfL + 0.8) continue;
      if (R.inCarriageway(sx, sz, T) || R.inCarriageway(sx + nx * box.halfL, sz + nz * box.halfL, T)) continue;
      const fx = -nx, fz = -nz;      // muso verso casa
      const cA = [[sx + fx * 1.1, sz + fz * 1.1], [sx - fx * 1.1, sz - fz * 1.1]];
      if (cA.some(([ax, az]) => col.resolveCircle(ax, az, box.halfW + 0.15, T.height(ax, az) + 0.3))) continue;   // case, muri, recinzioni
      if (cA.some(([ax, az]) => nearTree(ax, az, 1.6))) continue;
      if (spots.some((o) => Math.hypot(o.x - sx, o.z - sz) < 4.2)) continue;
      const th = T.height(sx, sz), sf = R.surfaceAt(sx, sz, th + 1.5, -1);
      const rev = hash(Math.round(sx * 10) + 11, Math.round(sz * 10) + 3) < 0.3;
      const h = Math.atan2(fx, fz) + (rev ? Math.PI : 0);
      const r2 = hash(Math.round(sx * 10) + 5, Math.round(sz * 10) + 9), type = r2 < 0.75 ? 'car' : 'wagon';
      const bx2 = VEHICLE_BOX[type];
      const objs = [col.addCircle(tileKey, cA[0][0], cA[0][1], bx2.halfW - 0.08), col.addCircle(tileKey, cA[1][0], cA[1][1], bx2.halfW - 0.08)];
      const spot = { x: sx, z: sz, y: Math.max(th, Math.abs(sf.h - th) < 1.2 ? sf.h : th) + 0.03, h, type, box: bx2, colour: Math.floor(hash(Math.round(sx * 7), Math.round(sz * 7)) * PALETTE), taken: false, objs, priv: true };
      for (const o of objs) o.park = spot;
      spots.push(spot);
    }
  }

  // Stallo che invade una carreggiata: lo si sposta oltre il bordo (fino a 1,6 m, a cavallo del
  // marciapiede come succede davvero); se non basta, o se finirebbe contro un edificio, niente auto
  fitSpot(x, z, h, box) {
    const R = this.R, T = this.world.terrain, fx = Math.sin(h), fz = Math.cos(h);
    let moved = 0;
    for (let it = 0; it < 3; it++) {
      let worst = null;
      for (const o of [1.1, -1.1]) {
        const cx = x + fx * o, cz = z + fz * o;
        R.segmentsNear(cx, cz, 14, (wi, k) => {
          const w = R.ways[wi];
          if (!w.drivable || (w.flags & (F.BRIDGE | F.TUNNEL))) return;
          const pr = R.projectOnSeg(wi, k, cx, cz), need = w.width / 2 + box.halfW - 0.2 - pr.d;
          if (need <= 0 || Math.abs(R.heightOn(wi, k, pr.t, cx, cz) - T.height(cx, cz)) > 2.5) return;
          if (!worst || need > worst.need) worst = { need, pr, cx, cz };
        });
      }
      if (!worst) break;
      let ox = worst.cx - worst.pr.px, oz = worst.cz - worst.pr.pz;
      const L = Math.hypot(ox, oz);
      if (L < 0.05 || moved + worst.need > 1.6) return null;
      x += ox / L * (worst.need + 0.05); z += oz / L * (worst.need + 0.05); moved += worst.need + 0.05;
      if (it === 2) return null;
    }
    if (moved > 0 && this.world.wallDist) { const d = this.world.wallDist(x, z, 1.5); if (d !== null && d < 1.0) return null; }
    return [x, z];
  }

  // Auto ferma in (x, z, h): tre cerchi lungo la scocca contro edifici, muri e recinzioni (gia' nella
  // griglia delle collisioni) e contro gli alberi dei dati (la vegetazione si costruisce dopo).
  // Se tocca, la si scosta lungo la normale del contatto, fino a 0,8 m in tutto, purche' non serva poi
  // spostarla di nuovo fuori da una carreggiata. Restituisce [x, z] o null.
  clearSpot(x, z, h, box, nearTree) {
    const col = this.world.collision, T = this.world.terrain, fx = Math.sin(h), fz = Math.cos(h);
    const o = Math.max(0, box.halfL - box.halfW), r = box.halfW - 0.05, skip = (q) => !!q.park;
    let moved = 0;
    for (let it = 0; it < 4; it++) {
      const y = T.height(x, z) + 0.3;
      let worst = null;
      for (const k of [1, 0, -1]) {
        const cx = x + fx * o * k, cz = z + fz * o * k, hit = col.resolveCircle(cx, cz, r, y, skip);
        if (hit && hit.depth > 0.05 && (!worst || hit.depth > worst.depth)) worst = hit;
      }
      if (!worst) return nearTree && [1, 0, -1].some((k) => nearTree(x + fx * o * k, z + fz * o * k, box.halfW + 0.35)) ? null : [x, z];
      const d = worst.depth + 0.05;
      if (moved + d > 0.8) return null;
      x += worst.nx * d; z += worst.nz * d; moved += d;
      const f = this.fitSpot(x, z, h, box);
      if (!f || Math.hypot(f[0] - x, f[1] - z) > 0.01) return null;
    }
    return null;
  }

  removeTile(tileKey) { this.parkSpots.delete(tileKey); this.parkTimer = 0; }

  // Auto parcheggiate da disegnare: le piu' vicine, quante ce ne stanno. Ogni stallo sceglie una
  // volta la sua carrozzeria (dalla posizione, stabile tra una partita e l'altra) e tiene il suo
  // posto finche' resta tra quelle visibili. Prima a ogni aggiornamento (1,5 s) i posti si
  // riassegnavano da capo in ordine di distanza: avvicinandosi, lo stesso stallo poteva passare a un
  // altro posto e quindi a un altro modello (una berlina diventava un taxi, un furgone...).
  refreshParked(px, pz) {
    if (this.parkFleet.setViewer) this.parkFleet.setViewer(px, pz);
    const byType = { car: [], wagon: [], van: [] };
    // muri e recinzioni dei blocchi vicini arrivano anche dopo il calcolo dei posti: chi ci finisce
    // dentro si toglie (si ricontrolla solo quando la griglia delle collisioni e' cambiata)
    const col = this.world.collision, skip = (o) => !!o.park;
    for (const spots of this.parkSpots.values()) for (const s of spots) {
      if (s.taken) continue;
      const d = Math.hypot(s.x - px, s.z - pz);
      if (d < 520 && s.colVer !== col.ver) {
        s.colVer = col.ver;
        const fx = Math.sin(s.h), fz = Math.cos(s.h), o = Math.max(0, s.box.halfL - s.box.halfW);
        if ([1, 0, -1].some((k) => { const h = col.resolveCircle(s.x + fx * o * k, s.z + fz * o * k, s.box.halfW - 0.1, s.y + 0.3, skip); return h && h.depth > 0.15; })) {
          s.taken = true; for (const q of s.objs) col.remove(q); continue;     // (non ha ancora un posto: lo libera il giro qui sotto)
        }
      }
      if (d < 520) { s._d = d; byType[s.type].push(s); }
    }
    nextNormal.x = 0; nextNormal.y = 1; nextNormal.z = 0;
    const owner = this.parkOwner;
    for (const t of Object.keys(byType)) {
      const pool = this.parkPools[t], bodies = this.parkBodies[t], names = Object.keys(bodies);
      if (!pool.length) continue;
      const want = byType[t].sort((a, b) => a._d - b._d).slice(0, pool.length), wantSet = new Set(want);
      // chi esce dalle visibili libera il posto
      for (const i of pool) { const o = owner[i]; if (o && (!wantSet.has(o) || o.taken)) { o.slot = undefined; owner[i] = null; } }
      const free = new Set(pool.filter((i) => !owner[i]));
      for (const s of want) {
        if (s.slot !== undefined && owner[s.slot] === s) continue;           // tiene il suo
        if (!s.body && names.length) {
          // scelta pesata come i posti (i modelli piu' comuni hanno piu' posti), fissa per lo stallo
          let h = (Math.imul(Math.round(s.x * 10) | 0, 374761393) + Math.imul(Math.round(s.z * 10) | 0, 668265263)) | 0;
          h = Math.imul(h ^ (h >>> 13), 1274126177); h = ((h ^ (h >>> 16)) >>> 0) / 4294967296;
          s.body = this.parkFleet.bodyOf ? this.parkFleet.bodyOf(pool[Math.floor(h * pool.length)]) : names[0];
        }
        // un posto della sua carrozzeria; se sono finiti, uno qualsiasi del tipo
        let slot = (bodies[s.body] || []).find((i) => free.has(i));
        if (slot === undefined) slot = free.values().next().value;
        if (slot === undefined) break;
        free.delete(slot); owner[slot] = s; s.slot = slot;
      }
      for (const i of pool) {
        const o = owner[i];
        if (o) this.parkFleet.setAt(i, o.x, o.z, o.h, o.colour, o.y); else this.parkFleet.setAt(i, FAR, FAR, 0, 0, -100);
      }
    }
  }

  nearestParked(x, z, r) {
    let best = null, bd = r;
    for (const spots of this.parkSpots.values()) for (const s of spots) { if (s.taken) continue; const d = Math.hypot(s.x - x, s.z - z) - s.box.halfW; if (d < bd) { bd = d; best = s; } }
    return best;
  }

  takeParked(s) {
    s.taken = true;
    if (s.slot !== undefined && this.parkOwner[s.slot] === s) { this.parkOwner[s.slot] = null; this.parkFleet.setAt(s.slot, FAR, FAR, 0, 0, -100); }
    for (const o of s.objs) this.world.collision.remove(o);
    this.parkTimer = 0;
    const body = s.slot !== undefined && this.parkFleet.bodyOf ? this.parkFleet.bodyOf(s.slot) : s.type;
    return { type: s.type, body, colour: s.colour, x: s.x, z: s.z, h: s.h };
  }

  // collisione di un cerchio con traffico e auto ferme
  resolveCircle(x, z, r, ignore = null) {
    let best = null;
    const test = (c, moving) => {
      if (c === ignore) return;
      const fx = Math.sin(c.h), fz = Math.cos(c.h), cr = c.box.halfW, span = Math.max(0, c.box.halfL - cr);
      if (Math.abs(c.x - x) > span + cr + r || Math.abs(c.z - z) > span + cr + r) return;
      const n = Math.max(1, Math.ceil(span / cr));
      for (let i = -n; i <= n; i++) {
        const o = span * i / n, cx = c.x + fx * o, cz = c.z + fz * o;
        const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
        if (d < r + cr && (!best || r + cr - d > best.depth)) best = { nx: d > 1e-6 ? dx / d : 1, nz: d > 1e-6 ? dz / d : 0, depth: r + cr - d, car: moving ? c : null, st: moving ? null : c };
      }
    };
    for (const c of this.cars) test(c, true);
    for (const c of this.trains) test(c, true);          // carrozze dei treni (src/trains.js)
    for (const c of this.friends) test(c, true);         // auto degli amici (src/multi.js)
    for (const s of this.statics) test(s, false);
    return best;
  }
}
