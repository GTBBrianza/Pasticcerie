// Gare clandestine (dicembre 2026): sfide su strade vere, al massimo 2 km in tutto, 4 partecipanti.
//  - Sprint: dalla linea di partenza a un traguardo a 1-2 km (percorso consigliato sul GPS, scorciatoie ammesse).
//  - Circuito: un anello di vie attorno al ritrovo (450 m - 1 km), 2 o 3 giri, porte di controllo da
//    attraversare in ordine (niente tagli).
// Partenza da una griglia 2x2 con conto alla rovescia; tre avversari della stessa categoria (auto o moto)
// guidati da un pilota che segue la linea di gara (velocita' dalle curve davanti, un leggero "elastico").
// Archi ben visibili: PARTENZA a scacchi, porte di controllo numerate (la prossima accesa in azzurro),
// ARRIVO a scacchi. Polizia: se una volante vede la gara arriva una stella. Nessuna iscrizione, premio
// da 300 a 1000 euro secondo la difficolta' (al secondo un quarto del premio).
import * as THREE from 'three';
import { Vehicle } from './vehicle.js';
import { CARS, buildCarModel, stripLights } from './cars.js';
import { buildBikeModel } from './bike.js';

const PRIZE = [0, 300, 600, 1000];
const RIVAL_COLORS = ['#e8361e', '#ffcc00', '#19b5fe', '#8e44ff', '#2ee86b', '#ff5fb2'];
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

// ------------------------------------------------------------------ linea di gara
// punti ricampionati ogni 4 m: [x, z], distanza cumulata
function resample(pts, step = 4) {
  const out = [[pts[0][0], pts[0][1]]];
  let carry = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az);
    if (L < 1e-3) continue;
    let d = step - carry;
    while (d <= L) { out.push([ax + (bx - ax) * d / L, az + (bz - az) * d / L]); d += step; }
    carry = L - (d - step);
  }
  const last = pts[pts.length - 1];
  if (Math.hypot(last[0] - out[out.length - 1][0], last[1] - out[out.length - 1][1]) > 0.5) out.push([last[0], last[1]]);
  const S = [0];
  for (let i = 1; i < out.length; i++) S.push(S[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
  return { P: out, S, L: S[S.length - 1] };
}
// tratti percorsi due volte in versi opposti (strade senza uscita, inversioni): non e' un anello
function overlap(P) {
  let bad = 0;
  for (let i = 0; i < P.length; i += 3) for (let j = i + 25; j < P.length; j += 3) if (Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1]) < 7) { bad++; break; }
  return bad / Math.max(1, P.length / 3);
}

// ------------------------------------------------------------------ archi e linee a scacchi
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const checker = (g, w, h, n) => { const s = h / 2; for (let x = 0; x * s < w; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(x * s, y * s, s, s); } };
function banner(text, kind) {
  return canvasTex(1024, 192, (g, w, h) => {
    if (kind === 'gate') { g.fillStyle = '#ff7a00'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffe1a8'; g.fillRect(0, 0, w, 14); g.fillRect(0, h - 14, w, 14); }
    else { checker(g, w, 56, 0); g.save(); g.translate(0, h - 56); checker(g, w, 56, 0); g.restore(); g.fillStyle = kind === 'start' ? '#1f9d4c' : '#d7261e'; g.fillRect(0, 56, w, h - 112); }
    g.fillStyle = '#fff'; g.font = 'bold 88px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 8; g.strokeStyle = 'rgba(0,0,0,.55)'; g.strokeText(text, w / 2, h / 2 + 4); g.fillText(text, w / 2, h / 2 + 4);
  });
}
function buildArch(kind, text, width) {
  const grp = new THREE.Group(), half = width / 2 + 0.9, H = kind === 'gate' ? 4.6 : 5.4;
  const postM = new THREE.MeshBasicMaterial({ color: kind === 'gate' ? 0xff8a1a : 0xf2f2f2, toneMapped: false });
  const post = new THREE.CylinderGeometry(0.2, 0.24, H, 10);
  for (const s of [-1, 1]) { const m = new THREE.Mesh(post, postM); m.position.set(s * half, H / 2, 0); grp.add(m); }
  // due cartelli schiena contro schiena: la scritta si legge diritta da tutti e due i lati
  const barM = new THREE.MeshBasicMaterial({ map: banner(text, kind), toneMapped: false });
  const barG = new THREE.PlaneGeometry(half * 2 + 0.6, (half * 2 + 0.6) * 0.19);
  for (const r of [0, Math.PI]) { const bar = new THREE.Mesh(barG, barM); bar.position.set(0, H - 0.2, r ? 0.03 : -0.03); bar.rotation.y = r + Math.PI; grp.add(bar); }
  // linea a scacchi a terra (partenza e arrivo) o striscia arancione (porte)
  const lineT = kind === 'gate' ? null : canvasTex(512, 64, (g, w, h) => checker(g, w, h, 0));
  const lineM = new THREE.MeshBasicMaterial({ map: lineT, color: kind === 'gate' ? 0xff8a1a : 0xffffff, transparent: kind === 'gate', opacity: kind === 'gate' ? 0.55 : 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, depthWrite: false });
  const line = new THREE.Mesh(new THREE.PlaneGeometry(half * 2 - 1.2, kind === 'gate' ? 0.5 : 1.4).rotateX(-Math.PI / 2), lineM);
  line.position.y = 0.06; line.renderOrder = 1; grp.add(line);
  grp.userData = { postM, barM, kind, half };
  return grp;
}

// ------------------------------------------------------------------ la gara
export class Race {
  constructor(C, offer) {
    this.C = C; this.icon = '🏁'; this.stat = 'races';
    this.diff = offer.diff || 1; this.kind = offer.kind || 'sprint';
    this.reward = PRIZE[this.diff];
    this.title = `Sfida: ${this.kind === 'circuit' ? 'circuito' : 'sprint'} ${'★'.repeat(this.diff)}`;
    this.desc = this.kind === 'circuit' ? '2-3 giri di un anello di vie, porte di controllo in ordine' : 'da qui a un traguardo a 1-2 km, scorciatoie ammesse';
  }

  begin() {
    const C = this.C, G = C.G, v = G.vehicle;
    if (G.foot.on || !v || v.isPlane) { C.end(false, 'Per le sfide serve un\'auto o una moto'); return; }
    this.bike = !!v.isBike;
    if (!this.build(v)) { C.end(false, 'Nessun percorso adatto qui: prova da una strada più grande'); return; }
    this.makeScenery();
    this.makeRivals();
    this.gridPlace();
    { const p0 = this.at(-8); G.traffic.keepOut = { x: p0.x, z: p0.z, r: 75 }; }
    this.state = 'grid'; this.t = 0; this.count = 4; this.gate = 0; this.lap = 0; this.finished = []; this.copT = 0;
    const el = this.cd = document.createElement('div'); el.id = 'racecount'; document.getElementById('hud').appendChild(el);
    G.maps.raceLine = this.track.P; G.maps.raceLoop = this.kind === 'circuit';
    G.setDest(null, true);
    G.dialog('biondo', this.kind === 'circuit' ? `Circuito di ${Math.round(this.track.L)} metri, ${this.laps} giri. Passa da tutte le porte, niente furbate.` : `Si arriva sotto l'arco a scacchi, a ${(this.track.L / 1000).toFixed(1).replace('.', ',')} km. Strade libere, vince chi arriva primo.`);
  }

  // percorso: sprint verso un punto a 0,9-1,5 km in linea d'aria (1-2 km di strada), o anello di 3 tappe
  build(v) {
    const G = this.C.G, R = G.router, N = G.net;
    const s0 = N.nearest(v.x, v.z, 60, (w) => w.drivable && w.cls >= 2 && w.cls <= 7);
    if (!s0) return false;
    const sx = s0.px, sz = s0.pz, h0 = v.h;
    const pts = (r) => r.pts.map((p) => [p[0], p[1]]);
    if (this.kind === 'circuit') {
      for (let k = 0; k < 14 && !this.track; k++) {
        const rad = 80 + Math.random() * 120, side = Math.random() < 0.5 ? 1 : -1;
        const cx = sx + Math.sin(h0) * rad * 0.6 + Math.cos(h0) * rad * side, cz = sz + Math.cos(h0) * rad * 0.6 - Math.sin(h0) * rad * side;
        const a0 = Math.atan2(sx - cx, sz - cz), way = [];
        for (const da of [1, 2, 3]) way.push([cx + Math.sin(a0 + side * da * Math.PI / 2) * rad, cz + Math.cos(a0 + side * da * Math.PI / 2) * rad]);
        way.push([sx, sz]);
        let all = [[sx, sz]], hx = sx, hz = sz, hh = h0, ok = true;
        for (const [tx, tz] of way) {
          const r = R.route(hx, hz, hh, tx, tz);
          if (!r || r.pts.length < 2) { ok = false; break; }
          const p = pts(r); all = all.concat(p.slice(1));
          const n = p.length; hx = p[n - 1][0]; hz = p[n - 1][1]; hh = Math.atan2(p[n - 1][0] - p[n - 2][0], p[n - 1][1] - p[n - 2][1]);
        }
        if (!ok) continue;
        const T = resample(all);
        if (T.L < 450 || T.L > 1000 || overlap(T.P) > 0.12) continue;
        this.track = T; this.laps = T.L * 3 <= 2000 ? 3 : 2;
      }
      if (!this.track) this.kind = 'sprint';
    }
    if (this.kind === 'sprint') {
      for (let k = 0; k < 14 && !this.track; k++) {
        const a = h0 + (Math.random() - 0.5) * 2.2, d = 900 + Math.random() * 600;
        const r = R.route(sx, sz, h0, sx + Math.sin(a) * d, sz + Math.cos(a) * d);
        if (!r || r.length < 1000 || r.length > 2000) continue;
        const T = resample([[sx, sz], ...pts(r)]);
        if (T.L > 2000) continue;
        this.track = T; this.laps = 1;
      }
      this.title = `Sfida: sprint ${'★'.repeat(this.diff)}`;
    }
    if (!this.track) return false;
    // porte di controllo ogni ~170 m (non nei primi 60 m); l'ultima e' il traguardo
    const L = this.track.L, n = Math.max(2, Math.round(L / 170)), gates = [];
    for (let i = 1; i < n; i++) gates.push(this.track.L * i / n);
    gates.push(this.kind === 'circuit' ? L : L - 2);
    this.gateS = gates.filter((s, i) => i === gates.length - 1 || s > 60);
    this.total = L * this.laps;
    return true;
  }

  // punto e direzione della linea a distanza s (dentro il giro)
  at(s) {
    const T = this.track, L = T.L;
    // sprint: prima della partenza e dopo l'arrivo la linea continua dritta
    if (this.kind !== 'circuit' && (s < 0 || s > L)) {
      const e = s < 0 ? this.at(0) : this.at(L - 0.01), k = s < 0 ? s : s - L;
      return { x: e.x + e.dx * k, z: e.z + e.dz * k, dx: e.dx, dz: e.dz, i: e.i };
    }
    s = ((s % L) + L) % L;
    let lo = 0, hi = T.S.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T.S[m] <= s) lo = m; else hi = m; }
    const a = T.P[lo], b = T.P[Math.min(hi, T.P.length - 1)], seg = (T.S[hi] - T.S[lo]) || 1, f = (s - T.S[lo]) / seg;
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    return { x: a[0] + dx * f, z: a[1] + dz * f, dx: dx / l, dz: dz / l, i: lo };
  }
  // proiezione sulla linea vicino all'indice precedente
  project(x, z, i0) {
    const P = this.track.P, n = P.length;
    let best = 1e9, bi = i0 || 0;
    const from = i0 === undefined ? 0 : i0 - 8, to = i0 === undefined ? n - 1 : i0 + 45;
    for (let j = from; j <= to; j++) {
      const i = ((j % n) + n) % n, d = Math.hypot(P[i][0] - x, P[i][1] - z);
      if (d < best) { best = d; bi = i; }
    }
    return { i: bi, d: best, s: this.track.S[bi] };
  }

  makeScenery() {
    const G = this.C.G, R = G.roads, T = G.terrain, grp = this.scene = new THREE.Group();
    const put = (arch, s) => {
      const p = this.at(s), w = R.nearest(p.x, p.z, 15), width = w ? Math.min(16, R.ways[w.wi].width + 1) : 9;
      const y = R.surfaceAt(p.x, p.z, T.height(p.x, p.z) + 3).h;
      const a = buildArch(arch[0], arch[1], width);
      a.position.set(p.x, y, p.z); a.rotation.y = Math.atan2(p.dx, p.dz);
      grp.add(a); return a;
    };
    const circ = this.kind === 'circuit';
    this.startArch = put(['start', circ ? 'PARTENZA · ARRIVO' : 'PARTENZA'], 0);
    this.gates = this.gateS.map((s, i) => (i === this.gateS.length - 1 ? (circ ? this.startArch : put(['finish', 'ARRIVO'], s)) : put(['gate', `${i + 1}`], s)));
    G.scene.add(grp);
  }

  makeRivals() {
    const G = this.C.G;
    const pool = this.bike ? CARS.filter((c) => c.kind === 'bike') : CARS.filter((c) => c.real && !c.isPlane && c.kind !== 'bike' && c.kind !== 'plane' && !c.jet && c.base !== 'bus' && c.base !== 'van');
    this.rivals = [];
    const names = ['Il Biondo', 'Saetta', 'Mirko', 'La Volpe', 'Tano', 'Ruggine'];
    for (let k = 0; k < 3; k++) {
      const spec = pool[Math.floor(Math.random() * pool.length)], color = RIVAL_COLORS[(k * 2 + Math.floor(Math.random() * 2)) % RIVAL_COLORS.length];
      const v = new Vehicle(spec, G.world);
      if (this.bike) { v.isBike = true; v.lean = 0; }
      v.player = this.diff >= 3;          // difficile: anche loro con la fisica "da gioco"
      if (this.diff === 2) v.gripMul = 1.12;
      const model = this.bike ? buildBikeModel(spec, { color }) : stripLights(buildCarModel(spec, { color }));
      G.scene.add(model.root);
      this.rivals.push({ v, model, name: names[(k + Math.floor(Math.random() * 3)) % names.length], off: [-1.4, 1.4, 0][k], i: 0, lap: 0, s: 0, done: false, stuck: 0, id: 'race' + k });
    }
  }

  // griglia 2x2 dietro la linea: il giocatore dietro a sinistra
  gridPlace() {
    const G = this.C.G, R = G.roads, T = G.terrain;
    const slots = [[-6, 1.35], [-6, -1.35], [-13, -1.35], [-13, 1.35]];     // [metri prima della linea, a sinistra +]
    // posto libero: nessun cerchio della scocca dentro edifici, muri, recinzioni, pali dell'arco o
    // nelle auto gia' messe in griglia. Se il posto e' occupato si stringe verso il centro e poi si
    // arretra lungo il percorso (prima nelle vie strette due auto finivano dentro le case)
    const C = G.world.collision, placed = [];
    const circles = (x, z, h, v) => { const r = v.spec.W / 2, o = v.spec.L / 2 - r, fx = Math.sin(h), fz = Math.cos(h); return [[x + fx * o, z + fz * o], [x, z], [x - fx * o, z - fz * o]].map(([cx, cz]) => ({ x: cx, z: cz, r })); };
    const blocked = (x, z, h, v) => {
      const y = R.surfaceAt(x, z, T.height(x, z) + 3).h;
      for (const c of circles(x, z, h, v)) {
        if (C.resolveCircle(c.x, c.z, c.r + 0.15, y + 0.3)) return true;
        for (const q of placed) for (const d of q) if (Math.hypot(d.x - c.x, d.z - c.z) < d.r + c.r + 0.35) return true;
      }
      return false;
    };
    const place = (v, [b, l]) => {
      let best = null;
      for (let db = 0; db <= 90 && !best; db += 3) {      // (fino a 90 m indietro: mai dentro una casa)
        const p = this.at(b - db), lx = p.dz, lz = -p.dx, h = Math.atan2(p.dx, p.dz);
        // nelle vie strette le file si stringono: le auto restano sulla carreggiata
        const w = R.nearest(p.x, p.z, 12), half = w ? R.ways[w.wi].width / 2 : 3.5;
        const l0 = Math.sign(l) * Math.min(Math.abs(l), Math.max(0.5, half - 1.1));
        for (const k of [1, 0.6, 0.25, 0]) {
          const lk = l0 * k, x = p.x + lx * lk, z = p.z + lz * lk;
          if (!blocked(x, z, h, v)) { best = { x, z, h, l: lk }; break; }
        }
      }
      if (!best) { const p = this.at(b - 93); best = { x: p.x, z: p.z, h: Math.atan2(p.dx, p.dz), l: 0 }; }
      placed.push(circles(best.x, best.z, best.h, v));
      v.place(best.x, best.z, best.h); v.u = v.v = v.w = 0;
      v.y = R.surfaceAt(best.x, best.z, T.height(best.x, best.z) + 3).h;
      return best;
    };
    this.rivals.forEach((r, k) => { r.grid = place(r.v, slots[k]); r.off = r.grid.l; r.off0 = r.grid.l; r.delay = slots[k][0] < -10 ? 0.7 : 0; const pr = this.project(r.v.x, r.v.z); r.i = pr.i; if (this.kind === 'circuit' && pr.s > this.track.L / 2) r.lap = -1; });
    this.pGrid = place(G.vehicle, slots[3]);
    G.camInit = true;
    this.pi = this.project(G.vehicle.x, G.vehicle.z).i;
  }

  // ------------------------------------------------------------ pilota degli avversari
  drive(r, dt) {
    const v = r.v, T = this.track;
    const pr = this.project(v.x, v.z, r.i);
    if (this.kind === 'circuit' && pr.i < r.i - T.P.length / 2) r.lap++;          // passato dalla fine all'inizio dell'anello
    r.i = pr.i; r.s = r.lap * T.L + pr.s;
    // punto da inseguire: piu' lontano in velocita', spostato di lato per non andare in fila indiana
    const look = 7 + Math.abs(v.u) * 0.75, tp = this.at(pr.s + look);
    const tx = tp.x + tp.dz * r.off, tz = tp.z - tp.dx * r.off;
    const err = wrap(Math.atan2(tx - v.x, tz - v.z) - v.h);
    const steer = Math.max(-1, Math.min(1, err * 2.6));
    // velocita': limite dalle curve davanti (raggio stimato), con lo spazio di frenata
    const aLat = [0, 6.5, 8, 9.5][this.diff] * (this.bike ? 0.85 : 1), dec = 7;
    const here = this.at(pr.s);
    let vt = [0, 30, 36, 42][this.diff];
    for (let d = 10; d <= 90; d += 10) {
      const q = this.at(pr.s + d), dth = Math.abs(wrap(Math.atan2(q.dx, q.dz) - Math.atan2(here.dx, here.dz)));
      if (dth < 0.05) continue;
      const vmax = Math.sqrt(aLat * d / dth);
      vt = Math.min(vt, Math.sqrt(vmax * vmax + 2 * dec * Math.max(0, d - 8)));
    }
    // elastico leggero: chi e' troppo avanti rallenta un po', chi e' indietro spinge
    const gap = r.s - this.pProg;
    if (gap > 70) vt *= 0.86; else if (gap < -70) vt *= 1.12;
    // distanza di sicurezza: un altro concorrente (o il giocatore) poco davanti nella stessa traiettoria
    // non si tampona, si resta dietro alla sua velocita' finche' non si libera il varco
    const fx = Math.sin(v.h), fz = Math.cos(v.h);
    for (const o of [...this.rivals.map((q) => q.v), this.C.G.vehicle]) {
      if (o === v) continue;
      const dx = o.x - v.x, dz = o.z - v.z, ahead = dx * fx + dz * fz, lat = Math.abs(dx * fz - dz * fx);
      if (ahead > 0 && ahead < 16 + v.u * 0.6 && lat < 2.3) vt = Math.min(vt, Math.max(0, o.u + (ahead - 7) * 0.9));
    }
    let thr = 0, brk = 0;
    if (v.u < vt - 1) thr = 1; else if (v.u > vt + 2) brk = Math.min(1, (v.u - vt) / 6); else thr = 0.35;
    // partenza scaglionata: la seconda fila parte un attimo dopo, cosi' non tampona la prima
    const go = this.state === 'race' && !r.done && this.t - this.t0 >= r.delay;
    // ognuno resta nella sua corsia (dopo 150 m un po' piu' verso il centro)
    if (go && pr.s > 150 && !r.offSet) { r.offSet = true; r.off = r.off0 * 0.75; }
    if (!go) {
      v.update(dt, { throttle: 0, brake: 1, steer: 0, handbrake: 1, pitch: 0, park: true });
      if (this.state === 'grid' && r.grid) { v.x = r.grid.x; v.z = r.grid.z; v.h = r.grid.h; v.u = v.v = v.w = 0; }
      return;
    }
    // bloccato dietro a qualcuno: fermo col freno (mai in retro)
    const hold = vt < 0.6 && v.u < 1.5;
    v.update(dt, hold ? { throttle: 0, brake: 1, steer, handbrake: 0, pitch: 0, park: true } : { throttle: thr, brake: brk, steer, handbrake: 0, pitch: 0 });
    if (hold) r.stuck = 0;
    // fermo o lontano dalla linea: rimesso in strada poco piu' avanti
    if (this.state === 'race' && !r.done) {
      if (!hold) r.stuck = Math.abs(v.u) < 1.5 || pr.d > 22 ? r.stuck + dt : 0;
      if (r.stuck > 3) {
        const q = this.at(pr.s + 12), G = this.C.G;
        v.place(q.x + q.dz * r.off, q.z - q.dx * r.off, Math.atan2(q.dx, q.dz)); v.u = 8;
        v.y = G.roads.surfaceAt(v.x, v.z, G.terrain.height(v.x, v.z) + 3).h; r.stuck = 0;
      }
    }
  }
  placeModel(r, dt) {
    const v = r.v, m = r.model;
    m.root.position.set(v.x, v.y, v.z);
    if (this.bike) {
      const target = Math.max(-0.95, Math.min(0.95, -Math.atan(v.u * v.w / 9.81)));
      v.lean += (target - v.lean) * Math.min(1, dt * 7);
      m.root.rotation.set(-(v.pitch + (v.dynPitch || 0) * 0.5), v.h, (v.roll || 0) * 0.2 + v.lean, 'YXZ');
      if (m.bars) m.bars.rotation.y = v.steer;
    } else {
      m.root.rotation.set(-(v.pitch + (v.dynPitch || 0)), v.h, (v.roll || 0) + (v.dynRoll || 0), 'YXZ');
      for (const w of m.wheels || []) { w.pivot.rotation.x = v.wheelSpinAngle || 0; if (w.front) w.pivot.rotation.y = v.steer; }
    }
  }

  // ------------------------------------------------------------ ogni fotogramma
  update(dt) {
    const C = this.C, G = C.G, v = G.vehicle, T = this.track;
    if (!this.track) return;
    this.t += dt;
    // giocatore: avanzamento sulla linea (non oltre la prossima porta + 30 m: niente tagli nei circuiti)
    const pp = this.project(v.x, v.z, this.pi);
    this.pi = pp.i;
    // avanzamento: tra la porta passata e la prossima (dietro la linea di partenza conta come negativo)
    const prevS = this.gate > 0 ? this.gateS[this.gate - 1] : 0, nextS = this.gateS[this.gate];
    let sp = pp.s;
    if (this.kind === 'circuit' && this.gate === 0 && sp > T.L - 80) sp -= T.L;
    this.pProg = this.lap * T.L + Math.max(prevS - 60, Math.min(nextS + 5, sp));
    // conto alla rovescia: tutti fermi in griglia
    if (this.state === 'grid') {
      v.place(this.pGrid.x, this.pGrid.z, this.pGrid.h); v.u = v.v = v.w = 0;
      const c = Math.ceil(3.5 - this.t);
      if (this.t > 0.5 && c !== this.count) {
        this.count = c;
        this.cd.textContent = c > 0 ? String(c) : 'VIA!'; this.cd.className = c > 0 ? 'show' : 'show go';
        if (G.audio && G.audio.gunMech) G.audio.gunMech(c > 0 ? 'draw' : 'pump');
        if (c <= 0) { this.state = 'race'; this.t0 = this.t; setTimeout(() => { this.cd.className = ''; }, 900); }
      }
    }
    if (G.traffic.keepOut && this.state === 'race' && this.t - this.t0 > 8) G.traffic.keepOut = null;
    for (const r of this.rivals) { this.drive(r, dt); this.placeModel(r, dt); }
    // urti tra giocatore e avversari e tra avversari
    if (G.police && G.police.bump) {
      for (const r of this.rivals) G.police.bump({ v: r.v }, v, true);
      const n = this.rivals.length; for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) G.police.bump({ v: this.rivals[a].v }, this.rivals[b].v, true);
    }
    this.updateGates();
    if (this.state !== 'race') { this.panel(); return; }
    const time = this.t - this.t0;
    // porte del giocatore, in ordine
    let hitGate = -1;
    for (let k = this.gate; k < (this.kind === 'circuit' ? this.gate + 1 : this.gateS.length); k++) {
      const gp = this.at(this.gateS[k]), gw = Math.max(10, (this.gates[k].userData.half || 8) + 4);
      if (Math.hypot(v.x - gp.x, v.z - gp.z) < gw) { hitGate = k; break; }
    }
    if (hitGate >= 0) {
      this.gate = hitGate + 1;
      if (G.audio && G.audio.gunMech) G.audio.gunMech('shell');
      if (this.gate >= this.gateS.length) {
        this.gate = 0; this.lap++;
        if (this.lap >= this.laps) { this.finish(time); return; }
        G.toast(`🏁 Giro ${this.lap + 1} di ${this.laps}`, 1500);
      }
    }
    // avversari al traguardo
    for (const r of this.rivals) if (!r.done && r.s >= this.total - 3) { r.done = true; r.time = time; this.finished.push(r); }
    // fallimenti: auto esplosa, troppo lontano dal percorso, a piedi troppo a lungo, tempo scaduto
    if (v.burnt) { C.end(false, 'Auto distrutta: gara persa'); return; }
    if (pp.d > 300) { C.end(false, 'Troppo lontano dal percorso: gara persa'); return; }
    this.footT = G.foot.on ? (this.footT || 0) + dt : 0;
    if (this.footT > 20) { C.end(false, 'Hai abbandonato la gara'); return; }
    if (time > this.total / 8 + 60) { C.end(false, 'Tempo scaduto: gara persa'); return; }
    // polizia: se una volante vi vede correre, una stella
    this.copT -= dt;
    if (this.copT <= 0 && G.police && G.police.enabled) { this.copT = 3; G.police.crime('speed', v.x, v.z); }
    this.panel(time);
  }

  // la prossima porta accesa e pulsante, le altre spente; quelle passate (in questo giro) nascoste
  updateGates() {
    const pulse = 0.75 + 0.25 * Math.sin(this.t * 7);
    this.gates.forEach((a, i) => {
      const U = a.userData, next = i === this.gate, done = i < this.gate;
      a.visible = !done || (a === this.startArch && this.kind === 'circuit');
      if (U.kind === 'gate') { U.postM.color.setHex(next ? 0x29d7ff : 0xff8a1a); a.scale.setScalar(next ? 1 + 0.06 * pulse : 1); }
    });
  }

  position() {
    const mine = this.pProg || 0;
    let ahead = this.finished.length;
    for (const r of this.rivals) if (!r.done && r.s > mine) ahead++;
    return ahead + 1;
  }
  panel(time) {
    const C = this.C, pos = this.position(), g = this.gate, n = this.gateS.length;
    const gp = this.at(this.gateS[g]), v = C.G.vehicle, d = Math.round(Math.hypot(gp.x - v.x, gp.z - v.z));
    const what = g === n - 1 && this.lap === this.laps - 1 ? 'Arrivo' : `Porta ${g + 1}/${n}`;
    C.panelText(this.title, this.state !== 'race' ? 'Pronti in griglia…' : `<b style="font-size:20px">${pos}°</b> su 4 · ${this.laps > 1 ? `giro ${this.lap + 1}/${this.laps} · ` : ''}${what} a ${d} m`, time !== undefined ? Math.max(0, this.total / 8 + 60 - time) : undefined);
  }

  finish(time) {
    const C = this.C, G = C.G, pos = this.finished.length + 1;
    const fmtT = (t) => `${Math.floor(t / 60)}:${String((t % 60).toFixed(1)).padStart(4, '0')}`;
    G.toast(`🏁 Arrivato ${pos}° in ${fmtT(time)}`, 3500);
    if (pos === 1) { G.dialog('biondo', 'Primo! Questi sono tuoi. La prossima volta ti aspettiamo con qualcosa di più veloce.'); C.end(true, `sfida vinta (${fmtT(time)})`, this.reward); }
    else if (pos === 2) { G.dialog('biondo', 'Secondo. Non male, ma il piatto lo prende un altro. Tieni, per la benzina.'); C.end(true, `sfida: 2° posto (${fmtT(time)})`, Math.round(this.reward / 4)); }
    else { G.dialog('biondo', 'Troppo lento. Torna quando avrai imparato a frenare dopo.'); C.end(false, `Sfida persa: ${pos}° posto`); }
  }

  marks() {
    if (!this.track) return [];
    const g = this.gate, n = this.gateS.length, last = g === n - 1 && this.lap === this.laps - 1;
    const gp = this.at(this.gateS[g]);
    const out = [{ x: gp.x, z: gp.z, icon: last ? '🏁' : '🔷', label: last ? 'Arrivo' : `Porta ${g + 1}`, c: last ? '#111' : '#29d7ff', main: true }];
    for (const r of this.rivals) out.push({ x: r.v.x, z: r.v.z, icon: this.bike ? '🏍' : '🏎', label: r.name, c: '#ff5a36', offer: 'rival' });
    return out;
  }

  cleanup() {
    const G = this.C.G;
    if (this.scene) { G.scene.remove(this.scene); this.scene.traverse((o) => { if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } if (o.geometry) o.geometry.dispose(); }); }
    for (const r of this.rivals || []) G.scene.remove(r.model.root);
    if (this.cd) this.cd.remove();
    G.maps.raceLine = null; G.traffic.keepOut = null;
  }
}
