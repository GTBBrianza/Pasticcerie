// Auto dello stile "Stilizzato" / "Animazione 3D": "Car Kit" 3.1 di Kenney (kenney.nl, licenza CC0).
// Per ogni auto del gioco (stesse schede tecniche e misure delle auto vere, src/realcars-data.js) si
// prende il modello Kenney piu' simile (berlina, sportiva, hatchback, SUV, furgone, pick-up), lo si gira
// nel verso del gioco (avanti = +Z, sinistra = +X), lo si porta alle misure dell'auto vera con
// proporzioni da giocattolo e si scrivono gli stessi due file delle auto vere:
//   data/cars_soft/<id>.js        modello per il giocatore (scocca per ruoli + 4 ruote con perno)
//   data/cars_soft/<id>_fleet.js  versioni per il traffico (vernice, finiture, vetri, fanali, ruota)
// I ruoli vengono dalle caselle della tavolozza colormap.png (vedi readKenney3).
// Uso: node tools/import-kenney.mjs "<cartella Models/GLB format dello zip di kenney.nl/assets/car-kit>"
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import os from 'node:os';
import sharp from 'sharp';
import { REAL_INDEX } from '../src/realcars-data.js';

const OUT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'data', 'cars_soft');
fs.mkdirSync(OUT, { recursive: true });
// il modello Kenney piu' vicino per forma: sportive basse, hatchback, berline, SUV, furgone, pick-up
// (nomi del Car Kit 3.x, scaricato da kenney.nl: cartella "Models/GLB format")
const MAP = { odyssey: 'van', grandcherokee: 'suv-luxury', camaro: 'sedan-sports', f150: 'truck', crv: 'suv', tahoe: 'suv-luxury', model3: 'sedan', mustang: 'sedan-sports', accord: 'sedan', c8: 'sedan-sports', mini: 'hatchback-sports', miata: 'sedan-sports' };
const dir = process.argv[2];
if (!dir) { console.error('serve la cartella "Models/GLB format" del Car Kit di Kenney'); process.exit(1); }
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);


// Car Kit 3.x: un solo materiale con una tavolozza (colormap.png, 8 x 4 caselle di 64 px, meta' tinta
// unita e meta' sfumata). Le parti si riconoscono dalla casella:
//   riga 1 (colori vivi): la casella piu' usata dalla scocca e' la vernice;
//   (0,3) azzurro chiaro: vetri; (1,3) giallo sul muso: fari; (2,3) rosso dietro: stop;
//   il resto (grigi, scuri, bianchi, lampeggianti) sono finiture, con i colori della tavolozza nei vertici.
const srgb2lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
async function readKenney3(file, keepColors = false) {
  const doc = await io.read(file);
  const tex = doc.getRoot().listTextures()[0];
  const img = await sharp(Buffer.from(tex.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = img.info.width, H = img.info.height, px = img.data;
  const sample = (u, v) => { const x = Math.min(W - 1, Math.max(0, Math.floor(u * W))), y = Math.min(H - 1, Math.max(0, Math.floor(v * H))), o = (y * W + x) * 3; return [srgb2lin(px[o] / 255), srgb2lin(px[o + 1] / 255), srgb2lin(px[o + 2] / 255)]; };
  const tris = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh(); if (!mesh) continue;
    const M = node.getWorldMatrix(), wheel = /wheel/i.test(node.getName()) ? node.getName() : null;
    for (const p of mesh.listPrimitives()) {
      const pos = p.getAttribute('POSITION').getArray(), nor = p.getAttribute('NORMAL').getArray(), uv = p.getAttribute('TEXCOORD_0').getArray();
      const I = p.getIndices() ? Array.from(p.getIndices().getArray()) : [...Array(pos.length / 3).keys()];
      const V = (i) => { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], a = nor[i * 3], b = nor[i * 3 + 1], c = nor[i * 3 + 2];
        return { p: [M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]], n: [M[0] * a + M[4] * b + M[8] * c, M[1] * a + M[5] * b + M[9] * c, M[2] * a + M[6] * b + M[10] * c], c: sample(uv[i * 2], uv[i * 2 + 1]) }; };
      for (let t = 0; t < I.length; t += 3) {
        const v = [V(I[t]), V(I[t + 1]), V(I[t + 2])];
        const u = (uv[I[t] * 2] + uv[I[t + 1] * 2] + uv[I[t + 2] * 2]) / 3, w = (uv[I[t] * 2 + 1] + uv[I[t + 1] * 2 + 1] + uv[I[t + 2] * 2 + 1]) / 3;
        tris.push({ v, cell: Math.floor(u * 8) + ',' + Math.floor(w * 4), z: (v[0].p[2] + v[1].p[2] + v[2].p[2]) / 3, y: (v[0].p[1] + v[1].p[1] + v[2].p[1]) / 3, wheel });
      }
    }
  }
  // vernice: la casella della riga dei colori vivi piu' usata dalla scocca (le volanti bianche non ne hanno)
  const count = {};
  for (const t of tris) if (!t.wheel && /,1$/.test(t.cell)) count[t.cell] = (count[t.cell] || 0) + 1;
  let paintCell = keepColors ? null : Object.entries(count).sort((a, b) => b[1] - a[1])[0];   // taxi e ambulanza: colori propri
  // modelli senza colori vivi (il pianale bianco): vernice = la casella chiara piu' usata dalla scocca
  if (!keepColors && (!paintCell || paintCell[1] <= 20)) {
    const all = {};
    for (const t of tris) if (!t.wheel && !/^(0,3|0,0|1,3|2,3)$/.test(t.cell)) all[t.cell] = (all[t.cell] || 0) + 1;
    paintCell = Object.entries(all).sort((a, b) => b[1] - a[1])[0];
  }
  if (process.env.KDEBUG) console.log(file, 'vernice', paintCell);
  const zs = tris.map((t) => t.z), zmax = Math.max(...zs), zmin = Math.min(...zs), ys = tris.map((t) => t.y), ymax = Math.max(...ys);
  const roleOfTri = (t) => {
    if (t.wheel) return 'trim';
    if (paintCell && t.cell === paintCell[0] && paintCell[1] > 20) return 'paint';
    if (t.cell === '0,3' || t.cell === '0,0') return 'glass';
    if (t.cell === '1,3' && t.z > zmax * 0.6) return 'lamp_front';
    if (t.cell === '2,3' && t.z < zmin * 0.6 && t.y < ymax * 0.8) return 'lamp_rear';
    return 'trim';
  };
  // una parte per (ruota o scocca, ruolo); i colori della tavolozza restano nei vertici (sfumature comprese)
  const groups = new Map();
  for (const t of tris) {
    const role = roleOfTri(t), key = (t.wheel || 'body') + '|' + role;
    if (!groups.has(key)) groups.set(key, { role, wheel: t.wheel, tris: [] });
    groups.get(key).tris.push(t);
  }
  const parts = [];
  for (const g of groups.values()) {
    const n = g.tris.length * 3, P = new Float32Array(n * 3), N = new Float32Array(n * 3), VC = new Float32Array(n * 3), I = [];
    let k = 0, avg = [0, 0, 0];
    for (const t of g.tris) for (const v of t.v) { P.set(v.p, k * 3); N.set(v.n, k * 3); VC.set(v.c, k * 3); for (let j = 0; j < 3; j++) avg[j] += v.c[j] / n; I.push(k); k++; }
    // vernice e vetri hanno un colore solo (si cambia nel gioco): niente colori nei vertici
    parts.push({ P, N, I, VC: g.role === 'paint' || g.role === 'glass' ? null : VC, name: (g.wheel ? 'w_' : '') + g.role, role: g.role, color: avg, wheel: g.wheel });
  }
  return parts;
}

const bbox = (parts) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const g of parts) for (let i = 0; i < g.P.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], g.P[i + k]); hi[k] = Math.max(hi[k], g.P[i + k]); } return { lo, hi }; };
const centroid = (gs) => { let x = 0, z = 0, n = 0; for (const g of gs) for (let i = 0; i < g.P.length; i += 3) { x += g.P[i]; z += g.P[i + 2]; n++; } return [x / Math.max(1, n), z / Math.max(1, n)]; };

function prepare(parts, target) {
  // verso: i fanali anteriori davanti (+Z); se sono dietro si gira di 180 gradi
  // (dai nomi delle ruote, wheel_front* / wheel_back*; se mancano, dai fanali)
  let fz = centroid(parts.filter((g) => g.wheel && /front/i.test(g.wheel)))[1], rz = centroid(parts.filter((g) => g.wheel && /back|rear/i.test(g.wheel)))[1];
  if (!Number.isFinite(fz + rz)) { fz = centroid(parts.filter((g) => g.role === 'lamp_front'))[1]; rz = centroid(parts.filter((g) => g.role === 'lamp_rear'))[1]; }
  if (fz < rz) for (const g of parts) for (let i = 0; i < g.P.length; i += 3) { g.P[i] = -g.P[i]; g.P[i + 2] = -g.P[i + 2]; g.N[i] = -g.N[i]; g.N[i + 2] = -g.N[i + 2]; }
  // misure: si scala sulla lunghezza dell'auto vera e si corregge poco larghezza e altezza (al massimo
  // 10-15%): prima ogni asse aveva la sua scala e le sportive basse venivano schiacciate, con le
  // ruote ovali che uscivano dalla carrozzeria. Le ruote si scalano uguali in tutte le direzioni
  // (restano tonde) e poi si rimettono a terra e dentro la sagoma della scocca.
  // la ruota di scorta appesa dietro ai SUV non e' una ruota: resta nella scocca
  {
    const b0 = bbox(parts), wg = {};
    for (const g of parts) if (g.wheel) (wg[g.wheel] = wg[g.wheel] || []).push(g);
    for (const gs of Object.values(wg)) { const bb = bbox(gs); if (bb.lo[1] - b0.lo[1] > (b0.hi[1] - b0.lo[1]) * 0.2) for (const g of gs) g.wheel = null; }   // non tocca terra
  }
  const b = bbox(parts), s0 = target.length / (b.hi[2] - b.lo[2]);
  const clamp = (x, a, c) => Math.max(a, Math.min(c, x));
  const s = [s0 * clamp(target.width / ((b.hi[0] - b.lo[0]) * s0), 0.9, 1.1), s0 * clamp(target.height / ((b.hi[1] - b.lo[1]) * s0), 0.88, 1.12), s0];
  const c = [(b.hi[0] + b.lo[0]) / 2, b.lo[1], (b.hi[2] + b.lo[2]) / 2];
  // ruote: gruppi per nodo, perno e raggio prima della scala
  const isWheel = (g) => !!g.wheel;
  const hubs = {};
  for (const g of parts) if (isWheel(g)) (hubs[g.wheel] = hubs[g.wheel] || []).push(g);
  const ws = Math.min(s[0], s[1], s[2]);
  for (const gs of Object.values(hubs)) {
    const bb = bbox(gs), h = [(bb.hi[0] + bb.lo[0]) / 2, (bb.hi[1] + bb.lo[1]) / 2, (bb.hi[2] + bb.lo[2]) / 2];
    const nh = [(h[0] - c[0]) * s[0], (h[1] - c[1]) * s[1], (h[2] - c[2]) * s[2]];
    for (const g of gs) for (let i = 0; i < g.P.length; i += 3) for (let k = 0; k < 3; k++) g.P[i + k] = nh[k] + (g.P[i + k] - h[k]) * ws;
    gs.done = true;
  }
  const doneSet = new Set(Object.values(hubs).flat());
  for (const g of parts) {
    if (doneSet.has(g)) continue;
    for (let i = 0; i < g.P.length; i += 3) {
      for (let k = 0; k < 3; k++) g.P[i + k] = (g.P[i + k] - c[k]) * s[k];
      const nx = g.N[i] / s[0], ny = g.N[i + 1] / s[1], nz = g.N[i + 2] / s[2], l = Math.hypot(nx, ny, nz) || 1;
      g.N[i] = nx / l; g.N[i + 1] = ny / l; g.N[i + 2] = nz / l;
    }
  }
  // sagoma della scocca (senza ruote) per ogni ruota: a terra e non oltre il fianco
  const bodyB = bbox(parts.filter((g) => !doneSet.has(g)));
  for (const gs of Object.values(hubs)) {
    const bb = bbox(gs);
    let dy = -bb.lo[1];                                   // la gomma tocca terra
    let dx = 0;
    const out = bb.hi[0] > 0 ? bb.hi[0] - (bodyB.hi[0] - 0.015) : (bodyB.lo[0] + 0.015) - bb.lo[0];
    if (out > 0) dx = bb.hi[0] > 0 ? -out : out;           // dentro il fianco
    for (const g of gs) for (let i = 0; i < g.P.length; i += 3) { g.P[i] += dx; g.P[i + 1] += dy; }
  }
  // ruote: perno al centro di ciascuna; FL = davanti (z>0) a sinistra (x>0)
  // (la ruota di scorta appesa dietro ai SUV resta nella scocca: e' troppo alta per essere una ruota)
  const wheelGroups = {};
  for (const g of parts) if (g.wheel) (wheelGroups[g.wheel] = wheelGroups[g.wheel] || []).push(g);
  const wheels = Object.values(wheelGroups).map((gs) => { const bb = bbox(gs); return { gs, hub: [(bb.hi[0] + bb.lo[0]) / 2, (bb.hi[1] + bb.lo[1]) / 2, (bb.hi[2] + bb.lo[2]) / 2], r: (bb.hi[1] - bb.lo[1]) / 2 }; });
  const order = ['FL', 'FR', 'RL', 'RR'].map((n) => wheels.find((w) => (n[0] === 'F') === (w.hub[2] > 0) && (n[1] === 'L') === (w.hub[0] > 0)));
  return { body: parts.filter((g) => !g.wheel), wheels: order, box: bbox(parts) };
}

function writeGlb(id, prep, mode) {
  const doc = new Document(), buf = doc.createBuffer();
  const scene = doc.createScene('scene'), rootN = doc.createNode('car'); scene.addChild(rootN);
  const acc = (arr, type) => doc.createAccessor().setArray(arr).setType(type).setBuffer(buf);
  const prim = (P, N, I, C, M) => {
    const p = doc.createPrimitive().setAttribute('POSITION', acc(P, 'VEC3')).setAttribute('NORMAL', acc(N, 'VEC3'));
    if (C) p.setAttribute('COLOR_0', acc(C, 'VEC3'));
    p.setIndices(acc(P.length / 3 < 65536 ? Uint16Array.from(I) : Uint32Array.from(I), 'SCALAR'));
    if (M) p.setMaterial(M);
    return p;
  };
  // geometrie unite (con o senza colori nei vertici), eventualmente riportate al perno
  const merge = (gs, coloured, hub) => {
    if (!gs.length) return null;
    const P = [], N = [], I = [], C = []; let base = 0;
    for (const g of gs) {
      for (let i = 0; i < g.P.length; i += 3) { P.push(g.P[i] - (hub ? hub[0] : 0), g.P[i + 1] - (hub ? hub[1] : 0), g.P[i + 2] - (hub ? hub[2] : 0)); N.push(g.N[i], g.N[i + 1], g.N[i + 2]); if (coloured) { if (g.VC) C.push(g.VC[i], g.VC[i + 1], g.VC[i + 2]); else C.push(...g.color); } }
      for (const k of g.I) I.push(k + base);
      base += g.P.length / 3;
    }
    return { P: new Float32Array(P), N: new Float32Array(N), I, C: coloured ? new Float32Array(C) : null };
  };
  const mats = new Map();
  const material = (g) => {
    if (!mats.has(g.name)) {
      const M = doc.createMaterial(g.name).setBaseColorFactor([...(g.VC ? [1, 1, 1] : g.color), g.role === 'glass' ? 0.5 : 1]).setMetallicFactor(0).setRoughnessFactor(g.role === 'glass' ? 0.1 : 0.6);
      M.setExtras({ role: g.role }); if (g.role === 'glass') M.setAlphaMode('BLEND');
      mats.set(g.name, M);
    }
    return mats.get(g.name);
  };
  const W = prep.wheels;
  if (mode === 'hero') {
    const heroN = doc.createNode('hero'); rootN.addChild(heroN);
    const body = doc.createMesh('body');
    const byMat = {}; for (const g of prep.body) (byMat[g.name] = byMat[g.name] || []).push(g);
    for (const gs of Object.values(byMat)) { const vc = !!gs[0].VC, m = merge(gs, vc); body.addPrimitive(prim(m.P, m.N, m.I, vc ? m.C : null, material(gs[0]))); }
    heroN.addChild(doc.createNode('body').setMesh(body));
    ['wheelFL', 'wheelFR', 'wheelRL', 'wheelRR'].forEach((n, k) => {
      const w = W[k], node = doc.createNode(n).setTranslation(w.hub), mesh = doc.createMesh(n);
      const byM = {}; for (const g of w.gs) (byM[g.name] = byM[g.name] || []).push(g);
      for (const gs of Object.values(byM)) { const vc = !!gs[0].VC, m = merge(gs, vc, w.hub); mesh.addPrimitive(prim(m.P, m.N, m.I, vc ? m.C : null, material(gs[0]))); }
      heroN.addChild(node.setMesh(mesh));
    });
  } else {
    for (const lod of ['fleetHi', 'fleetLo']) {
      const n = doc.createNode(lod); rootN.addChild(n);
      const sets = {
        paint: merge(prep.body.filter((g) => g.role === 'paint'), false), trim: merge(prep.body.filter((g) => g.role === 'trim'), true),
        glass: merge(prep.body.filter((g) => g.role === 'glass'), false), lamps: merge(prep.body.filter((g) => g.role.startsWith('lamp')), true),
        wheel: merge(W[0].gs, true, W[0].hub),
      };
      for (const [part, g] of Object.entries(sets)) if (g) n.addChild(doc.createNode(part).setMesh(doc.createMesh(part).addPrimitive(prim(g.P, g.N, g.I, g.C, null))));
    }
  }
  const b = prep.box;
  rootN.setExtras({
    id, length: +(b.hi[2] - b.lo[2]).toFixed(3), width: +(b.hi[0] - b.lo[0]).toFixed(3), height: +b.hi[1].toFixed(3),
    noseZ: +b.hi[2].toFixed(3), tailZ: +b.lo[2].toFixed(3), halfW: +b.hi[0].toFixed(3),
    wheelR: +((W[0].r + W[2].r) / 2).toFixed(3), wheelX: +((W[0].hub[0] + W[2].hub[0]) / 2).toFixed(3), wheelZ: [+W[0].hub[2].toFixed(3), +W[2].hub[2].toFixed(3)],
    paintable: !prep.keepColors, style: 'kenney',
  });
  return io.writeBinary(doc);
}

// veicoli in piu' (solo negli stili cartoon): furgoni, cassonati, taxi, ambulanza, camion dei rifiuti.
// Misure tipiche dei veicoli veri; keep: colori propri (non si riverniciano)
export const EXTRA = {
  'k-van': ['van', 5.1, 1.95, 2.15], 'k-delivery': ['delivery', 5.6, 2.05, 2.6], 'k-deliveryflat': ['delivery-flat', 5.6, 2.05, 2.3],
  'k-truckflat': ['truck-flat', 5.3, 1.95, 1.9], 'k-taxi': ['taxi', 4.6, 1.8, 1.55, true], 'k-ambulance': ['ambulance', 5.9, 2.1, 2.65, true],
  'k-garbage': ['garbage-truck', 7.6, 2.45, 3.1, true],
};
const jobs = [...Object.entries(MAP).map(([id, kn]) => [id, kn, REAL_INDEX[id], false]),
  ...Object.entries(EXTRA).map(([id, [kn, length, width, height, keep]]) => [id, kn, { length, width, height }, !!keep])];
for (const [id, kn, r, keep] of jobs) {
  if (!r) continue;
  const prep = prepare(await readKenney3(path.join(dir, kn + '.glb'), keep), { length: r.length, width: r.width * 0.92, height: r.height });
  prep.keepColors = keep;
  for (const [suffix, mode] of [['', 'hero'], ['_fleet', 'fleet']]) {
    const glb = await writeGlb(id, prep, mode);
    const gz = zlib.gzipSync(Buffer.from(glb), { level: 9 });
    fs.writeFileSync(path.join(OUT, id + suffix + '.js'), `BDS_DATA('carS_${id}${suffix}','bin','${gz.toString('base64')}');\n`);
  }
  console.log(id, '<-', kn, 'fanali davanti z', centroid(prep.body.filter((g) => g.role === 'lamp_front'))[1].toFixed(2), 'ruote', prep.wheels.map((w) => w.hub.map((v) => v.toFixed(2)).join('/')).join(' '), 'r', prep.wheels[0].r.toFixed(2));
}
fs.writeFileSync(path.join(OUT, 'CREDITS.md'), '# Auto degli stili Stilizzato e Animazione 3D\n\n"Car Kit" 3.1 di Kenney (https://kenney.nl/assets/car-kit), licenza **CC0** (pubblico dominio).\nAdattati alle misure delle auto del gioco da `tools/import-kenney.mjs`.\n');
