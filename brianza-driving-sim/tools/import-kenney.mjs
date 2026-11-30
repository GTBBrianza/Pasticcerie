// Auto dello stile "Stilizzato": "Car Kit" di Kenney (kenney.nl, licenza CC0), dalla copia pubblica in
// github.com/kidscancode/3d_car_sphere (assets/kenney_car_kit). Per ogni auto del gioco (stesse schede
// tecniche e misure delle auto vere, src/realcars-data.js) si prende il modello Kenney piu' simile
// (berlina, SUV, furgone, pick-up), lo si gira nel verso del gioco (avanti = +Z, sinistra = +X),
// lo si porta alle misure dell'auto vera e si scrivono gli stessi due file delle auto vere:
//   data/cars_soft/<id>.js        modello per il giocatore (scocca per ruoli + 4 ruote con perno)
//   data/cars_soft/<id>_fleet.js  versioni per il traffico (vernice, finiture, vetri, fanali, ruota)
// I ruoli vengono dai nomi dei materiali Kenney (paint*, window, lightFront, lightBack, il resto finiture).
// Uso: node tools/import-kenney.mjs [cartella con i .glb]
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import os from 'node:os';
import { REAL_INDEX } from '../src/realcars-data.js';

const OUT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'data', 'cars_soft');
fs.mkdirSync(OUT, { recursive: true });
const SRC = 'https://raw.githubusercontent.com/kidscancode/3d_car_sphere/main/assets/kenney_car_kit/';
// il modello Kenney piu' vicino per forma: sportive basse, hatchback, berline, SUV, furgone, pick-up
const MAP = { odyssey: 'van', grandcherokee: 'suvLuxury', camaro: 'sedanSports', f150: 'truck', crv: 'suv', tahoe: 'suvLuxury', model3: 'sedan', mustang: 'sedanSports', accord: 'sedan', c8: 'sedanSports', mini: 'hatchbackSports', miata: 'sedanSports' };
const dir = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'kenney-'));
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

const roleOf = (n) => (/^paint/i.test(n) ? 'paint' : /window|glass/i.test(n) ? 'glass' : /lightfront/i.test(n) ? 'lamp_front' : /lightback/i.test(n) ? 'lamp_rear' : 'trim');

// geometria nel sistema del modello: per primitiva posizioni, normali, indici, materiale; ruote a parte
async function readKenney(name) {
  const f = path.join(dir, name + '.glb');
  if (!fs.existsSync(f)) fs.writeFileSync(f, Buffer.from(await (await fetch(SRC + name + '.glb')).arrayBuffer()));
  const doc = await io.read(f);
  const parts = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh(); if (!mesh) continue;
    const M = node.getWorldMatrix(), wheel = /wheel/i.test(node.getName());
    for (const p of mesh.listPrimitives()) {
      const pos = p.getAttribute('POSITION').getArray(), nor = p.getAttribute('NORMAL') ? p.getAttribute('NORMAL').getArray() : null;
      const idx = p.getIndices() ? Array.from(p.getIndices().getArray()) : [...Array(pos.length / 3).keys()];
      const P = new Float32Array(pos.length), N = new Float32Array(pos.length);
      for (let i = 0; i < pos.length; i += 3) {
        const x = pos[i], y = pos[i + 1], z = pos[i + 2];
        P[i] = M[0] * x + M[4] * y + M[8] * z + M[12]; P[i + 1] = M[1] * x + M[5] * y + M[9] * z + M[13]; P[i + 2] = M[2] * x + M[6] * y + M[10] * z + M[14];
        if (nor) { const a = nor[i], b = nor[i + 1], c = nor[i + 2]; N[i] = M[0] * a + M[4] * b + M[8] * c; N[i + 1] = M[1] * a + M[5] * b + M[9] * c; N[i + 2] = M[2] * a + M[6] * b + M[10] * c; }
      }
      const mat = p.getMaterial(), mname = mat ? mat.getName() : 'trim';
      parts.push({ P, N, I: idx, name: mname, role: roleOf(mname), color: mat ? mat.getBaseColorFactor().slice(0, 3) : [0.5, 0.5, 0.5], wheel: wheel ? node.getName() : null });
    }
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
      for (let i = 0; i < g.P.length; i += 3) { P.push(g.P[i] - (hub ? hub[0] : 0), g.P[i + 1] - (hub ? hub[1] : 0), g.P[i + 2] - (hub ? hub[2] : 0)); N.push(g.N[i], g.N[i + 1], g.N[i + 2]); if (coloured) C.push(...g.color); }
      for (const k of g.I) I.push(k + base);
      base += g.P.length / 3;
    }
    return { P: new Float32Array(P), N: new Float32Array(N), I, C: coloured ? new Float32Array(C) : null };
  };
  const mats = new Map();
  const material = (g) => {
    if (!mats.has(g.name)) {
      const M = doc.createMaterial(g.name).setBaseColorFactor([...g.color, g.role === 'glass' ? 0.5 : 1]).setMetallicFactor(0).setRoughnessFactor(g.role === 'glass' ? 0.1 : 0.6);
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
    for (const gs of Object.values(byMat)) { const m = merge(gs, false); body.addPrimitive(prim(m.P, m.N, m.I, null, material(gs[0]))); }
    heroN.addChild(doc.createNode('body').setMesh(body));
    ['wheelFL', 'wheelFR', 'wheelRL', 'wheelRR'].forEach((n, k) => {
      const w = W[k], node = doc.createNode(n).setTranslation(w.hub), mesh = doc.createMesh(n);
      const byM = {}; for (const g of w.gs) (byM[g.name] = byM[g.name] || []).push(g);
      for (const gs of Object.values(byM)) { const m = merge(gs, false, w.hub); mesh.addPrimitive(prim(m.P, m.N, m.I, null, material(gs[0]))); }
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
    paintable: true, style: 'kenney',
  });
  return io.writeBinary(doc);
}

for (const [id, kn] of Object.entries(MAP)) {
  const r = REAL_INDEX[id];
  if (!r) continue;
  const prep = prepare(await readKenney(kn), { length: r.length, width: r.width * 0.92, height: r.height });
  for (const [suffix, mode] of [['', 'hero'], ['_fleet', 'fleet']]) {
    const glb = await writeGlb(id, prep, mode);
    const gz = zlib.gzipSync(Buffer.from(glb), { level: 9 });
    fs.writeFileSync(path.join(OUT, id + suffix + '.js'), `BDS_DATA('carS_${id}${suffix}','bin','${gz.toString('base64')}');\n`);
  }
  console.log(id, '<-', kn, 'fanali davanti z', centroid(prep.body.filter((g) => g.role === 'lamp_front'))[1].toFixed(2), 'ruote', prep.wheels.map((w) => w.hub.map((v) => v.toFixed(2)).join('/')).join(' '), 'r', prep.wheels[0].r.toFixed(2));
}
fs.writeFileSync(path.join(OUT, 'CREDITS.md'), '# Auto dello stile Stilizzato\n\n"Car Kit" di Kenney (https://kenney.nl), licenza **CC0** (pubblico dominio), dalla copia pubblica in\nhttps://github.com/kidscancode/3d_car_sphere (assets/kenney_car_kit). Adattati alle misure delle auto del\ngioco da `tools/import-kenney.mjs`.\n');
