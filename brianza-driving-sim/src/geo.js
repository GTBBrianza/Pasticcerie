import * as THREE from 'three';

// Accumulatore di geometria: tutte le mesh di una tessera vengono unite in
// pochi BufferGeometry (una per materiale) per ridurre le draw call.
export class GeoBuilder {
  constructor(withColor = true, withUV = true) {
    this.p = []; this.c = withColor ? [] : null; this.u = withUV ? [] : null; this.i = []; this.n = 0;
  }
  v(x, y, z, r = 1, g = 1, b = 1, u = 0, w = 0) {
    this.p.push(x, y, z);
    if (this.c) this.c.push(r, g, b);
    if (this.u) this.u.push(u, w);
    return this.n++;
  }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  get empty() { return this.i.length === 0; }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    if (this.c) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (this.u) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeVertexNormals();     // fixNormals applicato dall'aggancio qui sotto
    g.computeBoundingSphere();
    return g;
  }
  mesh(mat, shadows = false) {
    const m = new THREE.Mesh(this.build(), mat);
    m.castShadow = shadows; m.receiveShadow = true;
    return m;
  }

  // Come build(), ma a passi (per i generatori di costruzione delle tessere: `yield* gb.meshGen(...)`).
  // Le normali si calcolano a blocchi di triangoli con una pausa tra un blocco e l'altro: su una
  // tessera fitta la sola unione dei tetti richiedeva decine di millisecondi tutta insieme.
  // Stesso risultato di computeVertexNormals (normali pesate per area) + fixNormals.
  *buildGen() {
    const P = new Float32Array(this.p);
    yield;
    const I = this.n > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i);
    const N = new Float32Array(P.length);
    const CH = 30000 * 3;
    for (let t0 = 0; t0 < I.length; t0 += CH) {
      const t1 = Math.min(I.length, t0 + CH);
      for (let t = t0; t < t1; t += 3) {
        const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
        const abx = P[a] - P[b], aby = P[a + 1] - P[b + 1], abz = P[a + 2] - P[b + 2];
        const cbx = P[c] - P[b], cby = P[c + 1] - P[b + 1], cbz = P[c + 2] - P[b + 2];
        const nx = cby * abz - cbz * aby, ny = cbz * abx - cbx * abz, nz = cbx * aby - cby * abx;
        N[a] += nx; N[a + 1] += ny; N[a + 2] += nz; N[b] += nx; N[b + 1] += ny; N[b + 2] += nz; N[c] += nx; N[c + 1] += ny; N[c + 2] += nz;
      }
      yield;
    }
    for (let i = 0; i < N.length; i += 3) {
      const l = N[i] * N[i] + N[i + 1] * N[i + 1] + N[i + 2] * N[i + 2];
      if (l > 1e-8) { const k = 1 / Math.sqrt(l); N[i] *= k; N[i + 1] *= k; N[i + 2] *= k; } else { N[i] = 0; N[i + 1] = 1; N[i + 2] = 0; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    if (this.c) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.c), 3));
    if (this.u) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.u), 2));
    g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    g.setIndex(new THREE.BufferAttribute(I, 1));
    yield;
    g.computeBoundingSphere();
    return g;
  }
  *meshGen(mat, shadows = false) {
    const m = new THREE.Mesh(yield* this.buildGen(), mat);
    m.castShadow = shadows; m.receiveShadow = true;
    return m;
  }
}

// Normali nulle (vertici di soli triangoli degeneri, o condivisi da facce opposte che si annullano):
// nello shader normalize(0) da' NaN, e di notte il bloom allarga quei pixel in quadrati neri.
// Le sostituiamo con la verticale.
export function fixNormals(g) {
  const n = g.attributes.normal;
  if (!n) return 0;
  const a = n.array;
  let bad = 0;
  for (let i = 0; i < a.length; i += 3) {
    const l = a[i] * a[i] + a[i + 1] * a[i + 1] + a[i + 2] * a[i + 2];
    if (!(l > 1e-8)) { a[i] = 0; a[i + 1] = 1; a[i + 2] = 0; bad++; }
  }
  if (bad) n.needsUpdate = true;
  return bad;
}

// aggancio globale: ogni computeVertexNormals (anche nei modelli importati) ripulisce le normali nulle
const _cvn = THREE.BufferGeometry.prototype.computeVertexNormals;
THREE.BufferGeometry.prototype.computeVertexNormals = function () { _cvn.call(this); fixNormals(this); };

// numero pseudo-casuale deterministico da un intero
// binario in galleria vera (oltre 600 m): sotto terra, niente treni e niente edifici svuotati sopra.
// I tratti "in galleria" piu' corti sono di solito coperture (stazioni, pensiline, sottopassi) al suolo
export function deepRail(r) {
  if (!r.tunnel) return false;
  if (r.len === undefined) { r.len = 0; for (let q = 1; q < r.p.length; q++) r.len += Math.hypot(r.p[q][0] - r.p[q - 1][0], r.p[q][1] - r.p[q - 1][1]); }
  return r.len > 600;
}

export function hash(n) {
  n = (n ^ 61) ^ (n >>> 16); n = (n + (n << 3)) | 0; n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); n ^= n >>> 15;
  return (n >>> 0) / 4294967296;
}

export function pointInRing(x, z, r) { // r: [[x,z],...]
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const xi = r[i][0], zi = r[i][1], xj = r[j][0], zj = r[j][1];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

export function pointInFlat(x, z, f) { // f: Float32Array [x0,z0,x1,z1,...]
  let inside = false;
  const n = f.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = f[i * 2], zi = f[i * 2 + 1], xj = f[j * 2], zj = f[j * 2 + 1];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

export function canvasTexture(w, h, draw, repeat = true) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

export function noiseTexture(size = 256) {
  // rumore a due ottave (canali R e G) per il dettaglio di terreno e asfalto
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(size, size);
  const lowRes = 16, low = new Float32Array(lowRes * lowRes);
  for (let i = 0; i < low.length; i++) low[i] = Math.random();
  const sampleLow = (x, y) => {
    const gx = x / size * lowRes, gy = y / size * lowRes;
    const ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy;
    const g = (a, b) => low[((b + lowRes) % lowRes) * lowRes + ((a + lowRes) % lowRes)];
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    return (g(ix, iy) * (1 - sx) + g(ix + 1, iy) * sx) * (1 - sy) + (g(ix, iy + 1) * (1 - sx) + g(ix + 1, iy + 1) * sx) * sy;
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const o = (y * size + x) * 4;
    img.data[o] = 140 + Math.random() * 115 * 0.9;
    img.data[o + 1] = sampleLow(x, y) * 255;
    img.data[o + 2] = 128;
    img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// ---- muri continui (muretti, muri di cinta e di sostegno, siepi) ----
// Prima ogni tratto di 6-8 m era un blocco a se': sui pendii salivano a gradini, nelle curve
// restavano fessure da una parte e sovrapposizioni dall'altra, e ogni blocco aveva le sue teste.
// Ora una spezzata diventa un solo nastro: vertici in comune tra i tratti, spigoli a mitra nelle
// curve, teste solo alle due estremita' (o nessuna, se il muro si chiude ad anello).

// pts: [[x, z, h?], ...] -> { v: [[x, z, nx, nz, h], ...], closed }; (nx, nz) e' la normale a
// sinistra del verso di percorrenza, gia' allungata per la mitra (spessore costante nelle curve)
export function sweepPath(pts, step = 4) {
  const P = [];
  for (const p of pts) { const q = P[P.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.05) P.push(p); }
  let closed = false;
  if (P.length > 3 && Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]) < 0.3) { P.pop(); closed = true; }
  if (P.length < 2) return null;
  const n = P.length, segN = closed ? n : n - 1, sn = [];
  for (let i = 0; i < segN; i++) {
    const a = P[i], b = P[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6;
    sn.push([-(b[1] - a[1]) / L, (b[0] - a[0]) / L, L]);
  }
  const miter = (i) => {
    if (!closed && (i === 0 || i === n - 1)) return i === 0 ? sn[0] : sn[segN - 1];
    const p = sn[(i - 1 + segN) % segN], c = sn[i % segN];
    let mx = p[0] + c[0], mz = p[1] + c[1]; const l = Math.hypot(mx, mz);
    if (l < 1e-3) return c;                    // inversione a U: niente mitra
    mx /= l; mz /= l;
    const k = 1 / Math.max(0.4, mx * c[0] + mz * c[1]);   // spigoli molto acuti: mitra accorciata
    return [mx * k, mz * k];
  };
  const v = [], hOf = (p) => (p.length > 2 ? p[2] : 0);
  for (let i = 0; i < segN; i++) {
    const a = P[i], b = P[(i + 1) % n], s = sn[i], k = Math.max(1, Math.ceil(s[2] / step)), m = miter(i);
    for (let q = 0; q < k; q++) {
      const t = q / k;
      v.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, q ? s[0] : m[0], q ? s[1] : m[1], hOf(a) + (hOf(b) - hOf(a)) * t]);
    }
  }
  if (!closed) { const m = miter(n - 1), b = P[n - 1]; v.push([b[0], b[1], m[0], m[1], hOf(b)]); }
  return { v, closed };
}

// muro a sezione rettangolare lungo un percorso di sweepPath: hw meta' spessore, yAt(x, z) quota del
// terreno, H altezza (o, se nulla, l'altezza di ogni punto del percorso), yb piede sotto terra.
// Stesse facce e stesso verso di box() (vale anche con i materiali a una faccia)
export function wallStrip(g, path, hw, yAt, H, yb, colTop, colSide, sideShade = 0.8, endShade = 0.72) {
  if (!path) return;
  const V = path.v, N = V.length, ct = colTop, cs = colSide.map((c) => c * sideShade), ce = colSide.map((c) => c * endShade);
  const TL = [], TR = [], SL = [], SR = [], BL = [], BR = [], LP = [], RP = [];
  for (const [x, z, nx, nz, h] of V) {
    const lx = x - nx * hw, lz = z - nz * hw, rx = x + nx * hw, rz = z + nz * hw;
    const y = yAt(x, z), yl = yAt(lx, lz), yr = yAt(rx, rz), top = y + (H || h);
    const bl = Math.min(y, yl) + yb, br = Math.min(y, yr) + yb;      // il piede segue il terreno di ogni lato
    LP.push([lx, lz, top, bl]); RP.push([rx, rz, top, br]);
    TL.push(g.v(lx, top, lz, ct[0], ct[1], ct[2])); TR.push(g.v(rx, top, rz, ct[0], ct[1], ct[2]));
    SL.push(g.v(lx, top, lz, cs[0], cs[1], cs[2])); BL.push(g.v(lx, bl, lz, cs[0], cs[1], cs[2]));
    SR.push(g.v(rx, top, rz, cs[0], cs[1], cs[2])); BR.push(g.v(rx, br, rz, cs[0], cs[1], cs[2]));
  }
  const M = path.closed ? N : N - 1;
  for (let i = 0; i < M; i++) {
    const j = (i + 1) % N;
    g.quad(TL[i], TR[i], TR[j], TL[j]);
    g.quad(BR[i], BR[j], SR[j], SR[i]);
    g.quad(BL[j], BL[i], SL[i], SL[j]);
  }
  if (path.closed) return;
  const cap = (A, B) => {      // da A a B guardando la testa da fuori
    const a = g.v(A[0], A[3], A[1], ce[0], ce[1], ce[2]); g.v(B[0], B[3], B[1], ce[0], ce[1], ce[2]);
    g.v(B[0], B[2], B[1], ce[0], ce[1], ce[2]); g.v(A[0], A[2], A[1], ce[0], ce[1], ce[2]);
    g.quad(a, a + 1, a + 2, a + 3);
  };
  cap(LP[0], RP[0]);
  cap(RP[N - 1], LP[N - 1]);
}

// unisce le spezzate che si toccano (estremi a meno di tol): una sola entita' invece di pezzi
// accostati. items: [{ pts, key }] con pts [[x, z, ...]]; si uniscono solo quelle con la stessa chiave
// e solo dove due estremi si incontrano (a un incrocio di tre o piu' muri restano separati)
export function joinPolylines(items, tol = 0.8) {
  const cell = (x, z) => Math.floor(x / tol) + ',' + Math.floor(z / tol);
  const ends = new Map();
  const live = items.map((it) => ({ pts: it.pts.slice(), key: it.key, data: it.data, dead: false, cells: [] }));
  const reg = (c, e) => {
    const p = e ? c.pts[c.pts.length - 1] : c.pts[0], k = cell(p[0], p[1]);
    let a = ends.get(k); if (!a) ends.set(k, a = []); a.push([c, e]); c.cells.push(a);
  };
  for (const c of live) { reg(c, 0); reg(c, 1); }
  const near = (c, e) => {
    const p = e ? c.pts[c.pts.length - 1] : c.pts[0], fx = Math.floor(p[0] / tol), fz = Math.floor(p[1] / tol), res = [];
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const a = ends.get((fx + dx) + ',' + (fz + dz));
      if (a) for (const [o, oe] of a) {
        if (o.dead || (o === c && oe === e)) continue;
        const q = oe ? o.pts[o.pts.length - 1] : o.pts[0];
        if (Math.hypot(q[0] - p[0], q[1] - p[1]) < tol) res.push([o, oe]);
      }
    }
    return res;
  };
  for (let changed = true; changed;) {
    changed = false;
    for (const c of live) {
      if (c.dead) continue;
      for (let e = 0; e < 2; e++) {
        const nb = near(c, e);
        if (nb.length !== 1) continue;
        const [o, oe] = nb[0];
        if (o === c || o.key !== c.key || near(o, oe).length !== 1) continue;
        // c...fine(e) + o: orienta in modo che l'estremo e di c tocchi l'inizio di o
        let A = e ? c.pts : c.pts.slice().reverse(), B = oe ? o.pts.slice().reverse() : o.pts;
        // i due estremi vicini diventano un punto solo, a meta' strada
        const pa = A[A.length - 1], pb = B[0], mid = pa.map((v, i) => (v + pb[i]) / 2);
        c.pts = A.slice(0, -1).concat([mid], B.slice(1)); o.dead = true;
        // registra di nuovo gli estremi di c (o e' morto: le sue voci si saltano)
        for (const a of c.cells) for (let i = a.length - 1; i >= 0; i--) if (a[i][0] === c) a.splice(i, 1);
        c.cells = []; reg(c, 0); reg(c, 1);
        changed = true; break;
      }
    }
  }
  return live.filter((c) => !c.dead);
}
