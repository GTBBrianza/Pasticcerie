// Gallerie sotto le strade che le attraversano (dicembre 2026).
//
// La pipeline fissa la quota di una galleria agli imbocchi e la interpola in linea retta: in pianura
// (Monza, Milano, i sottopassi delle tangenziali) la strada in galleria resta quasi in superficie e le
// vie e le ferrovie che le passano sopra tagliano la volta. Questo passo, sulle tessere gia' pronte
// (data/ground), abbassa le gallerie dove serve:
//  - dove una strada o una ferrovia passa sopra, la carreggiata in galleria scende a CLR metri sotto
//    di lei (la volta e' alta 6,1 m), con rampe al massimo del 7% verso il resto della galleria;
//  - se la galleria e' troppo corta per scendere tanto, si abbassano anche l'imbocco e le strade che vi
//    arrivano: corrono in trincea, con i muri di sostegno disegnati dal gioco (flag CUT);
//  - le strade sopra (e i ponti) non si muovono; vicino a loro le rampe non possono scendere oltre la
//    pendenza massima, cosi' gli incroci restano raccordati;
//  - il terreno sopra le gallerie si apre (colore riservato) dove la copertura e' sotto i 7 m e si
//    richiude dove la galleria ora e' piu' profonda; sulle trincee si apre.
// Le gallerie toccate ricevono un profilo di quota proprio (prima: una retta tra gli estremi).
//
// Uso: node tools/fix-tunnels.mjs [cartella dati] [--dry]
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const DRY = args.includes('--dry');
const DATA = args.find((a) => !a.startsWith('--')) || path.join(HERE, '..', 'data');
const F = { BRIDGE: 4, TUNNEL: 8, NOCAR: 128, CUT: 1024, LOW: 2048 };
const CLR = 7.2;         // dislivello minimo tra la strada in galleria e chi le passa sopra
const CLR_LOW = 5.6;     // sottopassi corti (volta bassa, 4,5 m, flag LOW): soletta sottile
const LOW_LEN = 120;     // lunghezza massima di un sottopasso corto (tutta la catena di vie)
const G = +(process.env.BDS_G || 0.10);          // pendenza massima delle rampe
const TSTEP = 4;         // passo del profilo delle gallerie (m)
const COVER = 7;         // copertura sotto la quale il terreno si apre (come tools/build_data.py)
const log = (...a) => console.log('[gallerie]', ...a);

// ------------------------------------------------------------------ lettura
const readData = (file) => {
  const txt = fs.readFileSync(file, 'utf8');
  const m = txt.match(/^BDS_DATA\("([^"]+)","([^"]+)","([^"]*)"\);?\s*$/);
  if (!m) throw new Error('formato non riconosciuto: ' + file);
  return { key: m[1], fmt: m[2], buf: zlib.gunzipSync(Buffer.from(m[3], 'base64')) };
};
const meta = JSON.parse(readData(path.join(DATA, 'meta.js')).buf.toString());
const P = meta.proj, TILE = meta.tile, LC = meta.landcover;
const LN = Math.round(TILE / LC.mpp);

function decodePNG(buf) {
  let o = 8, w, h, pal = null; const idat = [];
  while (o < buf.length) {
    const len = buf.readUInt32BE(o), type = buf.toString('ascii', o + 4, o + 8), d = buf.subarray(o + 8, o + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); if (d[9] !== 3 || d[8] !== 8 || d[12]) throw new Error('PNG non supportato'); }
    else if (type === 'PLTE') pal = Buffer.from(d);
    else if (type === 'IDAT') idat.push(d);
    o += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat)), px = new Uint8Array(w * h);
  let prev = new Uint8Array(w), cur = new Uint8Array(w);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (w + 1)], row = raw.subarray(y * (w + 1) + 1, (y + 1) * (w + 1));
    for (let x = 0; x < w; x++) {
      const a = x ? cur[x - 1] : 0, b = prev[x], c = x ? prev[x - 1] : 0;
      let v = row[x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      cur[x] = v & 255;
    }
    px.set(cur, y * w);
    [prev, cur] = [cur, prev];
  }
  return { w, h, px, pal };
}
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = (b) => { let c = -1; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (type, data) => { const t = Buffer.from(type, 'ascii'), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(data.length); c.writeUInt32BE(crc32(Buffer.concat([t, data]))); return Buffer.concat([l, t, data, c]); };
function encodePNG(w, h, px, pal) {
  const raw = Buffer.alloc((w + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w + 1)] = 0; raw.set(px.subarray(y * w, (y + 1) * w), y * (w + 1) + 1); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 3;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('PLTE', pal), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const tiles = new Map();            // tk -> { i, j, file, key, head, q, png, parts }
const nodes = new Map();            // id globale -> [x, z]
const ways = new Map();             // id -> via
const rails = new Map();
const gdir = path.join(DATA, 'ground');
for (const f of fs.readdirSync(gdir)) {
  const m = f.match(/^g_(\d+)_(\d+)\.js$/); if (!m) continue;
  const i = +m[1], j = +m[2], file = path.join(gdir, f);
  const { key, buf } = readData(file);
  const parts = []; for (let o = 0; o < buf.length;) { const n = buf.readUInt32LE(o); parts.push(buf.subarray(o + 4, o + 4 + n)); o += 4 + n; }
  const head = JSON.parse(parts[0].toString()), d = head.r;
  const qb = parts[1], q = new Uint16Array(qb.buffer.slice(qb.byteOffset, qb.byteOffset + qb.length));
  const t = { i, j, file, key, head, q, pngBuf: parts[2], png: null, dirty: false };
  tiles.set(j * 1000 + i, t);
  const ox = P.xmin + i * TILE, oz = P.zmin + j * TILE, loc = [];
  for (let k = 0, g = 0, x = 0, z = 0; k < d.ni.length; k++) { g += d.ni[k]; x += d.nx[k]; z += d.nz[k]; loc.push(g); if (!nodes.has(g)) nodes.set(g, [ox + x / 100, oz + z / 100]); }
  t.loc = loc;
  const H = d.wh, hd = d.w; let on = 0, op = 0;
  for (let o = 0; o < hd.length; o += H) {
    const nN = hd[o + 27], nP = hd[o + 28];
    if (!ways.has(hd[o])) {
      const w = { id: hd[o], name: d.s[hd[o + 1]], ref: d.s[hd[o + 2]], cls: hd[o + 3], flags: hd[o + 4], width: hd[o + 19] / 100, h0: hd[o + 25] / 100, h1: hd[o + 26] / 100, nodes: [], prof: [] };
      for (let k = 0, v = 0; k < nN; k++) { v += d.wn[on + k]; w.nodes.push(loc[v]); }
      for (let k = 0, acc = 0; k < nP; k++) { acc += d.wp[op + k]; w.prof.push(acc / 100); }
      ways.set(w.id, w);
    }
    on += nN; op += nP;
  }
  for (const r of d.rl) {
    if (rails.has(r.id) || r.t) continue;
    const pts = []; for (let k = 0; k < r.p.length; k += 2) pts.push([ox + r.p[k] / 100, oz + r.p[k + 1] / 100]);
    rails.set(r.id, { pts, bridge: !!r.b, h0: r.h0 / 100, h1: r.h1 / 100 });
  }
}
log('tessere', tiles.size, 'vie', ways.size, 'nodi', nodes.size, 'ferrovie', rails.size);

// terreno (bilineare sulla griglia della tessera; il gioco usa i triangoli, differenza di centimetri)
function terrainH(x, z) {
  const i = Math.floor((x - P.xmin) / TILE), j = Math.floor((z - P.zmin) / TILE), t = tiles.get(j * 1000 + i);
  if (!t) return 0;
  const n = t.head.hn, st = TILE / (n - 1), fx = (x - P.xmin - i * TILE) / st, fz = (z - P.zmin - j * TILE) / st;
  const a = Math.max(0, Math.min(n - 2, Math.floor(fx))), b = Math.max(0, Math.min(n - 2, Math.floor(fz))), u = fx - a, v = fz - b;
  const g = (aa, bb) => (t.head.hb + t.q[bb * n + aa] * t.head.hs) / 100;
  return g(a, b) * (1 - u) * (1 - v) + g(a + 1, b) * u * (1 - v) + g(a, b + 1) * (1 - u) * v + g(a + 1, b + 1) * u * v;
}

// geometria e quote attuali
for (const w of ways.values()) {
  w.cum = [0];
  for (let k = 1; k < w.nodes.length; k++) { const a = nodes.get(w.nodes[k - 1]), b = nodes.get(w.nodes[k]); w.cum.push(w.cum[k - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  w.len = w.cum[w.cum.length - 1];
  w.abs = !!(w.flags & (F.BRIDGE | F.TUNNEL));
  w.tunnel = !!(w.flags & F.TUNNEL);
  w.pstep = w.prof.length > 1 ? w.len / (w.prof.length - 1) || 1 : 1;
}
// catene di gallerie (vie collegate): sotto LOW_LEN m sono sottopassi con la volta bassa
{
  const par = new Map(); const find = (x) => { while (par.get(x) !== x) { par.set(x, par.get(par.get(x))); x = par.get(x); } return x; };
  const tw = [...ways.values()].filter((w) => w.tunnel), atNode = new Map();
  for (const w of tw) { par.set(w, w); for (const n of w.nodes) { const o = atNode.get(n); if (o) par.set(find(w), find(o)); else atNode.set(n, w); } }
  const len = new Map(); for (const w of tw) len.set(find(w), (len.get(find(w)) || 0) + w.len);
  let nLow = 0; for (const w of tw) if (len.get(find(w)) < LOW_LEN) { w.low = true; nLow++; }
  log('vie in sottopassi corti', nLow, 'di', tw.length);
}
const profH = (Pp, step, s) => {
  if (Pp.length < 2) return Pp[0];
  const f = Math.min(Pp.length - 1, Math.max(0, s / step)), i = Math.min(Pp.length - 2, Math.floor(f));
  return Pp[i] + (Pp[i + 1] - Pp[i]) * (f - i);
};
const oldH = (w, s) => (w.abs && w.prof.length < 2 ? w.h0 + (w.h1 - w.h0) * (w.len > 0 ? s / w.len : 0) : profH(w.prof, w.pstep, s));
const pointAt = (w, s) => {
  let k = 0; while (k < w.cum.length - 2 && w.cum[k + 1] < s) k++;
  const a = nodes.get(w.nodes[k]), b = nodes.get(w.nodes[k + 1]), L = w.cum[k + 1] - w.cum[k] || 1, t = Math.max(0, Math.min(1, (s - w.cum[k]) / L));
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
};

// ------------------------------------------------------------------ grafo dei campioni di quota
// vertici: campioni dei profili (vie normali: quelli esistenti; gallerie: ogni ~4 m) e nodi d'incrocio
const VX = [], VO = [], VW = [];     // quota attuale, via (o -1 per i nodi)
const adj = [];
const addV = (h, wid) => { VO.push(h); VW.push(wid); adj.push([]); return VO.length - 1; };
const link = (a, b, L) => { adj[a].push(b, L); adj[b].push(a, L); };
const nodeV = new Map();
const degree = new Map();
for (const w of ways.values()) for (const n of w.nodes) degree.set(n, (degree.get(n) || 0) + 1);
for (const w of ways.values()) {
  if (w.abs && !w.tunnel) continue;          // ponti: fermi (i loro estremi diventano vincoli)
  if (w.tunnel) { const n = Math.max(1, Math.ceil(w.len / TSTEP)); w.sstep = w.len / n || 1; w.ns = n + 1; }
  else { w.sstep = w.pstep; w.ns = Math.max(1, w.prof.length); }
  w.v0 = VO.length;
  for (let k = 0; k < w.ns; k++) { addV(oldH(w, k * w.sstep), w.id); if (k) link(w.v0 + k - 1, w.v0 + k, w.sstep); }
}
// nodi condivisi: legano i campioni delle vie che vi passano
for (const w of ways.values()) {
  for (let k = 0; k < w.nodes.length; k++) {
    const n = w.nodes[k];
    if ((degree.get(n) || 0) < 2) continue;
    let nv = nodeV.get(n);
    if (nv === undefined) { nv = addV(Infinity, -1); nodeV.set(n, nv); }
    if (w.abs && !w.tunnel) {                  // estremo di un ponte: quota fissa
      if (k === 0 || k === w.nodes.length - 1) { VO[nv] = Math.min(VO[nv], k === 0 ? w.h0 : w.h1); (w.fixedNodes ||= []).push(nv); }
      continue;
    }
    const s = w.cum[k], j = Math.max(0, Math.min(w.ns - 1, Math.round(s / w.sstep)));
    link(nv, w.v0 + j, Math.abs(s - j * w.sstep));
  }
}
const NV = VO.length;
// chi puo' muoversi: le gallerie e, dagli imbocchi, la loro continuazione per al massimo RAMP m: la via
// che prosegue dove non ci sono altre strade carrabili, oppure quella con lo stesso nome o numero.
// Tutto il resto resta fermo (e dove una via ferma si innesta, la rampa torna a zero).
const RAMP = 200;
const byNode = new Map();
for (const w of ways.values()) w.nodes.forEach((n, k) => { let l = byNode.get(n); if (!l) byNode.set(n, l = []); l.push([w, k]); });
const mobile = new Set();
for (const w of ways.values()) if (w.tunnel) mobile.add(w);
{
  const same = (a, b) => (a.ref && a.ref === b.ref) || (a.name && a.name === b.name);
  const stack = [];
  for (const w of ways.values()) if (w.tunnel) for (const n of [w.nodes[0], w.nodes[w.nodes.length - 1]]) stack.push([n, w, 0]);
  const best = new Map();
  while (stack.length) {
    const [n, from, dist] = stack.pop();
    if (dist > RAMP) continue;
    const here = (byNode.get(n) || []).filter(([o]) => o !== from && !o.tunnel && !(o.abs));
    const drivable = here.filter(([o]) => !(o.flags & F.NOCAR));
    for (const [o, k] of here) {
      const ok = (o.flags & F.NOCAR) ? false : drivable.length === 1 || same(o, from);
      if (!ok) continue;
      // si percorre la via dal nodo d'ingresso verso l'altro estremo
      const end = k === 0 ? o.nodes[o.nodes.length - 1] : k === o.nodes.length - 1 ? o.nodes[0] : null;
      const d2 = dist + (k === 0 || k === o.nodes.length - 1 ? o.len : Math.max(o.cum[k], o.len - o.cum[k]));
      if ((best.get(o) ?? Infinity) <= dist) continue;
      best.set(o, dist); mobile.add(o);
      if (end !== null) stack.push([end, o, d2]);
    }
  }
}
const frozen = new Uint8Array(NV);
for (const w of ways.values()) {
  if (w.v0 === undefined || mobile.has(w)) continue;
  for (let q = 0; q < w.ns; q++) frozen[w.v0 + q] = 1;
}
for (const w of ways.values()) if (w.fixedNodes) for (const v of w.fixedNodes) frozen[v] = 1;
// un nodo d'incrocio e' fermo se vi passa una via ferma
for (const [n, v] of nodeV) if ((byNode.get(n) || []).some(([o]) => !mobile.has(o) && !(o.flags & F.NOCAR))) frozen[v] = 1;
log('vie che possono scendere', mobile.size);
log('campioni di quota', NV);

// ------------------------------------------------------------------ incroci sopra le gallerie
const C = 50, grid = new Map();
const cellsOf = (a, b, cb) => {
  for (let cx = Math.floor(Math.min(a[0], b[0]) / C); cx <= Math.floor(Math.max(a[0], b[0]) / C); cx++)
    for (let cz = Math.floor(Math.min(a[1], b[1]) / C); cz <= Math.floor(Math.max(a[1], b[1]) / C); cz++) cb(cx * 100003 + cz);
};
const put = (key, e) => { let l = grid.get(key); if (!l) grid.set(key, l = []); l.push(e); };
for (const w of ways.values()) if (!w.tunnel) for (let k = 0; k + 1 < w.nodes.length; k++) { const a = nodes.get(w.nodes[k]), b = nodes.get(w.nodes[k + 1]); cellsOf(a, b, (key) => put(key, { w, k })); }
for (const [id, r] of rails) for (let k = 0; k + 1 < r.pts.length; k++) cellsOf(r.pts[k], r.pts[k + 1], (key) => put(key, { r, k }));
const inter = (a, b, c, d) => {
  const r1x = b[0] - a[0], r1z = b[1] - a[1], r2x = d[0] - c[0], r2z = d[1] - c[1], den = r1x * r2z - r1z * r2x;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * r2z - (c[1] - a[1]) * r2x) / den, u = ((c[0] - a[0]) * r1z - (c[1] - a[1]) * r1x) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  const sin = Math.abs(den) / (Math.hypot(r1x, r1z) * Math.hypot(r2x, r2z) || 1);
  return { t, u, sin };
};
const DROP = new Float64Array(VO.length);     // di quanto deve scendere ogni campione
let nCross = 0, nConf = 0;
const conflicts = [];
for (const w of ways.values()) {
  if (!w.tunnel) continue;
  for (let k = 0; k + 1 < w.nodes.length; k++) {
    const a = nodes.get(w.nodes[k]), b = nodes.get(w.nodes[k + 1]);
    const seen = new Set();
    cellsOf(a, b, (key) => {
      for (const e of grid.get(key) || []) {
        if (seen.has(e)) continue; seen.add(e);
        let c, d, hUp, width;
        if (e.w) {
          const o = e.w;
          if (w.nodes[k] === o.nodes[e.k] || w.nodes[k] === o.nodes[e.k + 1] || w.nodes[k + 1] === o.nodes[e.k] || w.nodes[k + 1] === o.nodes[e.k + 1]) continue;
          c = nodes.get(o.nodes[e.k]); d = nodes.get(o.nodes[e.k + 1]);
          const r = inter(a, b, c, d); if (!r) continue;
          hUp = oldH(o, o.cum[e.k] + r.u * (o.cum[e.k + 1] - o.cum[e.k])); width = o.width; e.r_ = r;
        } else {
          const rr = e.r; c = rr.pts[e.k]; d = rr.pts[e.k + 1];
          const r = inter(a, b, c, d); if (!r) continue;
          const x = c[0] + (d[0] - c[0]) * r.u, z = c[1] + (d[1] - c[1]) * r.u;
          if (rr.bridge) { let L = 0, Lk = 0; for (let q = 0; q + 1 < rr.pts.length; q++) { const l = Math.hypot(rr.pts[q + 1][0] - rr.pts[q][0], rr.pts[q + 1][1] - rr.pts[q][1]); if (q < e.k) Lk += l; L += l; } const s = Lk + r.u * Math.hypot(d[0] - c[0], d[1] - c[1]); hUp = rr.h0 + (rr.h1 - rr.h0) * s / (L || 1); }
          else hUp = terrainH(x, z);
          width = 6; e.r_ = r;
        }
        const r = e.r_;
        nCross++;
        const st = w.cum[k] + r.t * (w.cum[k + 1] - w.cum[k]), ht = oldH(w, st), gap = hUp - ht;
        const clr = w.low ? CLR_LOW : CLR;
        if (gap <= -2 || gap >= clr) continue;        // gia' abbastanza sotto, o l'altra passa sotto
        nConf++;
        const x = a[0] + (b[0] - a[0]) * r.t, z = a[1] + (b[1] - a[1]) * r.t;
        conflicts.push({ w, st, hUp, clr, x, z, other: e.w ? e.w.name || '(senza nome)' : 'ferrovia', gap });
        // la galleria scende sotto tutta l'impronta dell'altra strada (allargata dall'angolo)
        const R = Math.min(40, (width / 2 + w.width / 2 + 2.5) / Math.max(0.35, r.sin));
        for (let q = 0; q < w.ns; q++) if (Math.abs(q * w.sstep - st) <= R + w.sstep / 2) DROP[w.v0 + q] = Math.max(DROP[w.v0 + q], VO[w.v0 + q] - (hUp - clr));
        if (e.w && e.w.v0 !== undefined) for (let q = 0; q < e.w.ns; q++) frozen[e.w.v0 + q] = 1;   // la strada sopra non si muove
      }
    });
  }
}
log('incroci con gallerie', nCross, 'troppo vicini', nConf);

// ------------------------------------------------------------------ propagazione
// l'abbassamento si smorza del 7% per metro allontanandosi dal vincolo (la via tiene la sua forma),
// e non puo' superare il 7% della distanza da chi resta fermo (gli innesti restano raccordati)
class Heap {
  constructor(less) { this.a = []; this.less = less; }
  push(x) { const a = this.a; a.push(x); let i = a.length - 1; while (i) { const p = (i - 1) >> 1; if (!this.less(a[i], a[p])) break; [a[i], a[p]] = [a[p], a[i]]; i = p; } }
  pop() { const a = this.a, top = a[0], last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && this.less(a[l], a[m])) m = l; if (r < a.length && this.less(a[r], a[m])) m = r; if (m === i) break; [a[i], a[m]] = [a[m], a[i]]; i = m; } } return top; }
  get size() { return this.a.length; }
}
{
  const h = new Heap((p, q) => p[0] > q[0]);
  for (let v = 0; v < NV; v++) if (DROP[v] > 0) h.push([DROP[v], v]);
  while (h.size) {
    const [dr, u] = h.pop();
    if (dr < DROP[u] - 1e-9) continue;
    const A = adj[u];
    for (let i = 0; i < A.length; i += 2) {
      const v = A[i], nd = dr - G * A[i + 1];
      if (frozen[v] || nd <= DROP[v] + 1e-6) continue;
      DROP[v] = nd; h.push([nd, v]);
    }
  }
}
const LIM = new Float64Array(NV).fill(Infinity);
{
  // distanza dalla cosa ferma piu' vicina, solo dove serve (vicino ai campioni da abbassare)
  const h = new Heap((p, q) => p[0] < q[0]);
  const seed = new Set();
  for (let v = 0; v < NV; v++) if (DROP[v] > 0) { const A = adj[v]; for (let i = 0; i < A.length; i += 2) if (frozen[A[i]]) seed.add(A[i]); }
  // anche i fermi raggiungibili piu' lontano: si parte da tutti i fermi adiacenti a vie mobili
  for (let v = 0; v < NV; v++) if (frozen[v]) { const A = adj[v]; for (let i = 0; i < A.length; i += 2) if (!frozen[A[i]]) { seed.add(v); break; } }
  for (const v of seed) { LIM[v] = 0; h.push([0, v]); }
  while (h.size) {
    const [l, u] = h.pop();
    if (l > LIM[u] + 1e-9 || l > 30) continue;
    const A = adj[u];
    for (let i = 0; i < A.length; i += 2) {
      const v = A[i], nl = l + G * A[i + 1];
      if (frozen[v] || nl >= LIM[v] - 1e-6) continue;
      LIM[v] = nl; h.push([nl, v]);
    }
  }
}
const NEW = new Float64Array(NV);
for (let v = 0; v < NV; v++) NEW[v] = frozen[v] ? VO[v] : VO[v] - Math.min(DROP[v], LIM[v]);

// ------------------------------------------------------------------ risultati per via
const changed = [];
let maxDrop = 0, nCut = 0;
for (const w of ways.values()) {
  if (w.v0 === undefined) continue;
  let drop = 0;
  for (let q = 0; q < w.ns; q++) drop = Math.max(drop, VO[w.v0 + q] - NEW[w.v0 + q]);
  if (drop < 0.05) continue;
  w.newProf = Array.from({ length: w.ns }, (_, q) => NEW[w.v0 + q]);
  w.drop = drop; maxDrop = Math.max(maxDrop, drop);
  if (!w.tunnel) {
    // in trincea dove la strada scende sotto il terreno
    for (let q = 0; q < w.ns; q++) { const [x, z] = pointAt(w, q * w.sstep); if (terrainH(x, z) - w.newProf[q] > 0.4) { w.cut = true; break; } }
    if (w.cut) nCut++;
  }
  changed.push(w);
}
const newH = (w, s) => (w.newProf ? profH(w.newProf, w.sstep, s) : oldH(w, s));
let unresolved = 0; const hist = {};
const worst = [];
for (const c of conflicts) { const g = c.hUp - newH(c.w, c.st); hist[Math.floor(g)] = (hist[Math.floor(g)] || 0) + 1; if (g < c.clr - 0.3) { unresolved++; worst.push({ g: +g.toFixed(1), via: c.w.name, sopra: c.other, x: Math.round(c.x), z: Math.round(c.z), why: (() => {
  const q = Math.round(c.st / c.w.sstep), v = c.w.v0 + q;
  // fermi vicini: quali vie
  const near = [];
  const seen = new Set([v]); let fr = [[v, 0]];
  for (let it = 0; it < 400 && fr.length; it++) {
    const nf = [];
    for (const [u, d] of fr) { const A = adj[u]; for (let i = 0; i < A.length; i += 2) { const x = A[i]; if (seen.has(x)) continue; seen.add(x); const dd = d + A[i + 1]; if (dd > 120) continue; if (frozen[x]) { const wid = VW[x]; const ww = wid >= 0 ? ways.get(wid) : null; near.push((ww ? (ww.name || '?') + '/c' + ww.cls + (ww.tunnel ? 'T' : '') : 'nodo') + '@' + Math.round(dd)); } else nf.push([x, dd]); } }
    fr = nf;
  }
  return 'drop ' + DROP[v].toFixed(1) + ' lim ' + LIM[v].toFixed(1) + ' len ' + Math.round(c.w.len) + ' fermi: ' + [...new Set(near)].slice(0, 5).join(', ');
})() }); } }
worst.sort((a, b) => a.g - b.g); log('dislivello dopo la correzione (m: incroci)', JSON.stringify(hist));
log('gallerie abbassate', changed.filter((w) => w.tunnel).length, 'strade d\'accesso abbassate', changed.filter((w) => !w.tunnel).length,
  '(in trincea', nCut + ')', 'abbassamento massimo', maxDrop.toFixed(1), 'm');
log('incroci ancora sotto il dislivello minimo:', unresolved, 'di', conflicts.length);
if (process.env.BDS_DEBUG) for (const e of worst.filter((e, i, A) => i % Math.ceil(A.length / 25) === 0)) log(`  ${e.via} / ${e.sopra} ${e.g} m (${(P.lat0 - e.z / P.kz).toFixed(5)}, ${(P.lon0 + e.x / P.kx).toFixed(5)}) ${e.why}`);
if (DRY) process.exit(0);

// ------------------------------------------------------------------ aperture nel terreno
// stato voluto dei pixel nei corridoi delle vie cambiate; gli altri pixel restano come sono
const want = new Map();               // pixel globale -> 1 aperto / 0 chiuso
const keepHole = new Set();           // pixel di gallerie non toccate che devono restare aperti
const pix = (x, z) => [Math.floor((x - P.xmin) / LC.mpp), Math.floor((z - P.zmin) / LC.mpp)];
const PW = Math.round((P.xmax - P.xmin) / LC.mpp) + 4;
function corridor(w, halfW, wantAt) {
  for (let k = 0; k + 1 < w.nodes.length; k++) {
    const a = nodes.get(w.nodes[k]), b = nodes.get(w.nodes[k + 1]), L = w.cum[k + 1] - w.cum[k];
    if (L < 1e-6) continue;
    const dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
    const [p0x, p0z] = pix(Math.min(a[0], b[0]) - halfW, Math.min(a[1], b[1]) - halfW), [p1x, p1z] = pix(Math.max(a[0], b[0]) + halfW, Math.max(a[1], b[1]) + halfW);
    for (let pz = p0z; pz <= p1z; pz++) for (let px = p0x; px <= p1x; px++) {
      const cx = P.xmin + (px + 0.5) * LC.mpp, cz = P.zmin + (pz + 0.5) * LC.mpp;
      const t = Math.max(0, Math.min(L, (cx - a[0]) * dx + (cz - a[1]) * dz));
      const d = Math.hypot(cx - a[0] - dx * t, cz - a[1] - dz * t);
      if (d > halfW) continue;
      wantAt(pz * PW + px, w.cum[k] + t, a[0] + dx * t, a[1] + dz * t);
    }
  }
}
const coverHole = (cover) => cover > -1.5 && cover < COVER;
for (const w of ways.values()) {
  if (!w.tunnel) continue;
  const half = Math.max(12, w.width + 7) / 2;
  if (w.newProf) corridor(w, half, (p, s, x, z) => { const h = coverHole(terrainH(x, z) - newH(w, s)); want.set(p, (want.get(p) || 0) | (h ? 1 : 0)); });
  else corridor(w, half, (p, s, x, z) => { if (coverHole(terrainH(x, z) - oldH(w, s))) keepHole.add(p); });
}
for (const w of changed) {
  if (w.tunnel || !w.cut) continue;
  corridor(w, w.width / 2 + 2.2, (p, s, x, z) => { if (terrainH(x, z) - newH(w, s) > 0.4) want.set(p, 1); });
}

// applica alle tessere (ogni tessera ha un pixel di bordo preso dalle vicine)
let nOpen = 0, nClose = 0;
for (const t of tiles.values()) {
  const lw = t.head.lw, gx0 = t.i * LN - 1, gz0 = t.j * LN - 1;
  let png = null, HOLE = -1;
  for (let b = 0; b < lw; b++) for (let a = 0; a < lw; a++) {
    const p = (gz0 + b) * PW + (gx0 + a), st = want.get(p);
    if (st === undefined) continue;
    if (!png) {
      png = decodePNG(t.pngBuf);
      for (let c = 0; c < png.pal.length / 3; c++) if (png.pal[c * 3] === 255 && png.pal[c * 3 + 1] === 0 && png.pal[c * 3 + 2] === 255) HOLE = c;
      if (HOLE < 0) throw new Error('colore delle aperture non trovato in ' + t.file);
      t.orig = Uint8Array.from(png.px);
    }
    const o = b * lw + a, cur = png.px[o];
    if (st && cur !== HOLE) { png.px[o] = HOLE; nOpen++; t.dirty = true; }
    else if (!st && cur === HOLE && !keepHole.has(p)) {
      // richiudi con il colore del pixel non aperto piu' vicino
      let col = -1;
      for (let r = 1; r < 10 && col < 0; r++) for (let db = -r; db <= r && col < 0; db++) for (let da = -r; da <= r; da++) {
        if (Math.max(Math.abs(da), Math.abs(db)) !== r) continue;
        const aa = a + da, bb = b + db; if (aa < 0 || bb < 0 || aa >= lw || bb >= lw) continue;
        const c2 = t.orig[bb * lw + aa]; if (c2 !== HOLE) { col = c2; break; }
      }
      if (col >= 0) { png.px[o] = col; nClose++; t.dirty = true; }
    }
  }
  if (png && t.dirty) t.newPng = encodePNG(lw, lw, png.px, png.pal);
}
log('pixel di terreno aperti', nOpen, 'richiusi', nClose);

// ------------------------------------------------------------------ scrittura
const cm = (v) => Math.round(v * 100);
const byId = new Map(changed.map((w) => [w.id, w]));
const lowIds = new Set([...ways.values()].filter((w) => w.low).map((w) => w.id));
let nWritten = 0;
for (const t of tiles.values()) {
  const d = t.head.r, H = d.wh, hd = d.w;
  let touch = false;
  for (let o = 0; o < hd.length; o += H) {
    if (lowIds.has(hd[o]) && !(hd[o + 4] & F.LOW)) { hd[o + 4] |= F.LOW; t.dirty = true; }
    if (byId.has(hd[o])) touch = true;
  }
  if (touch) {
    const wp = []; let op = 0;
    for (let o = 0; o < hd.length; o += H) {
      const nP = hd[o + 28], w = byId.get(hd[o]);
      if (w) {
        const prof = w.newProf.map(cm);
        for (let q = prof.length - 1; q > 0; q--) prof[q] -= prof[q - 1];
        wp.push(...prof); hd[o + 28] = prof.length;
        if (w.cut) hd[o + 4] |= F.CUT;
      } else for (let q = 0; q < nP; q++) wp.push(d.wp[op + q]);
      op += nP;
    }
    d.wp = wp; t.dirty = true;
  }
  if (!t.dirty) continue;
  const parts = [Buffer.from(JSON.stringify(t.head)), Buffer.from(t.q.buffer), t.newPng || t.pngBuf];
  const bufs = []; for (const p of parts) { const h = Buffer.alloc(4); h.writeUInt32LE(p.length); bufs.push(h, p); }
  const b64 = zlib.gzipSync(Buffer.concat(bufs), { level: 9 }).toString('base64');
  fs.writeFileSync(t.file, `BDS_DATA(${JSON.stringify(t.key)},"multi","${b64}");\n`);
  nWritten++;
}
log('tessere riscritte', nWritten);
