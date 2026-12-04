// Auto "vere": modelli 3D di OSDS (https://github.com/simcruisegame/osds), Sketchfab e CARLA sotto
// licenza CC BY 4.0, preparati da tools/import-cars.mjs (raddrizzati, ruote staccate, triangoli e
// texture ridotti). Per ogni auto due file:
//   data/cars/<id>_fleet.js  versioni compatte per traffico e parcheggi (si caricano all'avvio)
//   data/cars/<id>.js        il modello completo con le texture (si carica quando lo si guida)
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loadData } from './data.js';
import { registerRealBody, contactShadowTexture } from './vendor/city/car.js';
import { REAL_INDEX } from './realcars-data.js';

export const REAL_IDS = Object.keys(REAL_INDEX);
// cartella dei modelli: le auto vere (stile realistico) o quelle Kenney adattate (stile stilizzato,
// tools/import-kenney.mjs); si sceglie all'avvio, prima di caricare il traffico
// toon: auto vere con i materiali cartoon (vernice laccata a tinta piena, vetri chiari), scelta
// predefinita negli stili cartoon; i veicoli Kenney in piu' (k-...) stanno sempre in data/cars_soft
export const CAR_SET = { dir: 'data/cars/', key: 'car_', extra: [], toon: false };
const srcOf = (id) => (id.startsWith('k-') ? ['data/cars_soft/', 'carS_'] : [CAR_SET.dir, CAR_SET.key]);
// veicoli in piu' degli stili cartoon (Kenney, tools/import-kenney.mjs): furgoni, cassonati, taxi,
// ambulanza, camion dei rifiuti. Nello stile realistico non ci sono.
export const KENNEY_EXTRA = ['k-van', 'k-delivery', 'k-deliveryflat', 'k-truckflat', 'k-taxi', 'k-ambulance', 'k-garbage'];
const loader = new GLTFLoader();
const heroes = new Map();     // id -> gltf scene (modello completo)
const pendingHero = new Map();

async function parse(key, src) {
  const buf = await loadData(key, src);
  const gltf = await loader.parseAsync(buf, '');
  return gltf.scene;
}
// auto cartoon (Kenney): normali ammorbidite sugli smussi (angoli sotto ~50 gradi), spigoli veri netti:
// la scocca a pochi poligoni sembra arrotondata come un giocattolo di plastica stampata
const softened = new WeakMap();
function soften(g) {
  if (!g || !g.attributes.position) return g;
  if (softened.has(g)) return softened.get(g);
  let out = g;
  try { out = toCreasedNormals(g, 0.9); } catch (e) { out = g; }
  softened.set(g, out); softened.set(out, out);
  return out;
}
// ruota del traffico raddrizzata: alcuni modelli (il Tahoe del SUV Patrol) avevano le ruote anteriori
// sterzate e la ruota presa da li' restava girata di ~18 gradi: su tutte e quattro le ruote sporgeva
// di sbieco dalla carrozzeria. Si cerca l'angolo (attorno all'asse verticale) che rende la ruota piu'
// stretta e la si gira di quello.
function straightenWheel(g) {
  const p = g.attributes.position, n = p.count;
  const width = (a) => { const c = Math.cos(a), s = Math.sin(a); let mn = 1e9, mx = -1e9; for (let i = 0; i < n; i += 2) { const x = p.getX(i) * c - p.getZ(i) * s; if (x < mn) mn = x; if (x > mx) mx = x; } return mx - mn; };
  let best = 0, bw = width(0);
  for (let d = -35; d <= 35; d += 1) { const w = width(d * Math.PI / 180); if (w < bw - 1e-4) { bw = w; best = d; } }
  if (Math.abs(best) < 3 || bw > width(0) * 0.9) return g;
  const out = g.clone(); out.rotateY(-best * Math.PI / 180);
  return out;
}
// pezzi di gomma rimasti nella scocca: semplificando il modello, alcuni pneumatici (il posteriore del
// Tahoe, cioe' del SUV Patrol) non si staccavano del tutto e restavano schegge nere che sporgevano dal
// passaruota, accanto alla ruota vera. Si tolgono i triangoli della scocca dentro il cilindro della
// ruota, sul lato esterno (freni e mozzi, piu' all'interno, restano).
export function clearWheelWells(g, M) {
  if (!M.wheelX || !M.wheelR || !M.wheelZ) return g;
  const p = g.attributes.position, idx = g.index ? g.index.array : null, n = idx ? idx.length : p.count;
  const keep = [];
  let removed = 0;
  for (let t = 0; t < n; t += 3) {
    const a = idx ? idx[t] : t, b = idx ? idx[t + 1] : t + 1, c = idx ? idx[t + 2] : t + 2;
    const x = Math.abs(p.getX(a) + p.getX(b) + p.getX(c)) / 3, y = (p.getY(a) + p.getY(b) + p.getY(c)) / 3, z = (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3;
    let inside = false;
    if (x > M.wheelX - 0.1) for (const wz of M.wheelZ) if (Math.hypot(y - M.wheelR, z - wz) < M.wheelR * 0.97) inside = true;
    if (inside) removed++; else keep.push(a, b, c);
  }
  if (!removed) return g;
  const out = g.clone();
  out.setIndex(keep);
  return out;
}
const carNode = (scene) => scene.children.find((c) => c.userData && c.userData.wheelZ) || scene;
const meshOf = (n) => (n ? (n.isMesh ? n : n.children.find((c) => c.isMesh)) : null);

// Tahoe (SUV Patrol) e F-150: la ruota della versione semplificata e' sbriciolata (schegge nere attorno al
// cerchio); si usa quella del Grand Cherokee, cerchio simile, riscalata
const WHEEL_FROM = { tahoe: 'grandcherokee', f150: 'grandcherokee' };
// carica le versioni per il traffico e registra le carrozzerie 'rc-<id>'
export async function loadRealFleet(onProgress) {
  let done = 0;
  const ids = [...REAL_IDS, ...CAR_SET.extra], loaded = new Map();
  await Promise.all(ids.map(async (id) => {
    try {
      const [dir, key] = srcOf(id), scene = await parse(key + id + '_fleet', dir + id + '_fleet.js');
      const meta = carNode(scene).userData;
      const geo = {};
      for (const lod of ['fleetHi', 'fleetLo']) {
        const set = scene.getObjectByName(lod), g = {};
        // il caricatore rende unici i nomi ripetuti (paint, paint_1...): si cerca tra i figli del livello
        for (const part of ['paint', 'trim', 'glass', 'lamps', 'wheel']) { const m = meshOf(set && set.children.find((c) => c.name === part || c.name.startsWith(part + '_'))); g[part] = m ? m.geometry : null; }
        geo[lod === 'fleetHi' ? 'hi' : 'lo'] = g;
      }
      for (const k of ['hi', 'lo']) if (geo[k].wheel) geo[k].wheel = straightenWheel(geo[k].wheel);
      if (meta.style !== 'kenney') for (const k of ['hi', 'lo']) for (const part of ['trim', 'paint']) if (geo[k][part]) geo[k][part] = clearWheelWells(geo[k][part], meta);
      if (meta.style === 'kenney') for (const k of ['hi', 'lo']) for (const part of ['paint', 'trim', 'glass', 'lamps', 'wheel']) geo[k][part] = soften(geo[k][part]);
      registerRealBody('rc-' + id, { id, meta, geo });
      loaded.set(id, { meta, geo });
    } catch (e) { console.warn('auto ' + id + ' non caricata', e); }
    done++;
    if (onProgress) onProgress(done, ids.length);
  }));
  // ruote prese in prestito (riscalate al raggio giusto) dove quelle del modello semplificato sono rovinate
  for (const [id, src] of Object.entries(WHEEL_FROM)) {
    const a = loaded.get(id), b = loaded.get(src);
    if (!a || !b || a.meta.style === 'kenney' || b.meta.style === 'kenney') continue;
    for (const k of ['hi', 'lo']) if (b.geo[k].wheel) { const g = b.geo[k].wheel.clone(), sc = a.meta.wheelR / b.meta.wheelR; g.scale(sc, sc, sc); a.geo[k].wheel = g; }
  }
}

// In alcuni modelli completi (SUV Patrol, Grand Cherokee) il perno della ruota non sta al centro del
// cerchio: girando, la ruota "ballava" e usciva dal passaruota. Si porta il perno al centro del
// cerchio (centro del riquadro della ruota nel piano verticale), lasciando la ruota dov'era.
const _inv = new THREE.Matrix4(), _m = new THREE.Matrix4(), _bb = new THREE.Box3(), _box = new THREE.Box3();
function centerWheel(p) {
  p.updateWorldMatrix(true, true);
  _inv.copy(p.matrixWorld).invert(); _box.makeEmpty();
  p.traverse((o) => {
    if (!o.isMesh) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    _bb.copy(o.geometry.boundingBox).applyMatrix4(_m.multiplyMatrices(_inv, o.matrixWorld)); _box.union(_bb);
  });
  if (_box.isEmpty()) return;
  const c = _box.getCenter(new THREE.Vector3()); c.x = 0;          // l'asse resta dov'e'
  if (c.length() < 0.004) return;
  for (const ch of p.children) ch.position.sub(c);
  p.position.add(c.multiply(p.scale).applyQuaternion(p.quaternion));
}

// vetri quasi pieni dove il tetto e' di vetro (Camaro IROC-Z con il tetto "T-top": da sopra sembrava aperta)
const GLASS_OPACITY = { camaro: 0.88 };

// sostituisce le ruote di un modello completo con quelle di un altro (stessi nomi wheelFL..RR),
// riscalate al raggio giusto: il perno resta quello del modello, la ruota va centrata sul perno
function borrowWheels(dst, src) {
  const a = carNode(dst).userData, b = carNode(src).userData;
  if (!a.wheelR || !b.wheelR) return;
  const sc = a.wheelR / b.wheelR;
  for (const n of ['wheelFL', 'wheelFR', 'wheelRL', 'wheelRR']) {
    const d = dst.getObjectByName(n), s = src.getObjectByName(n);
    if (!d || !s) continue;
    const parts = s.isMesh ? [s] : s.children.filter((c) => c.isMesh);
    if (!parts.length) continue;
    if (d.isMesh) { d.geometry = new THREE.BufferGeometry(); d.material = new THREE.MeshBasicMaterial({ visible: false }); }
    for (const c of [...d.children]) if (c.isMesh) d.remove(c);
    for (const m of parts) {
      const c = new THREE.Mesh(m.geometry, m.material);
      if (m !== s) { c.position.copy(m.position); c.quaternion.copy(m.quaternion); c.scale.copy(m.scale); }
      c.position.multiplyScalar(sc); c.scale.multiplyScalar(sc);
      d.add(c);
    }
  }
}

export const heroReady = (id) => heroes.has(id);
export function loadHero(id) {
  if (heroes.has(id)) return Promise.resolve(heroes.get(id));
  if (!pendingHero.has(id)) {
    const [dir, key] = srcOf(id);
    pendingHero.set(id, parse(key + id, dir + id + '.js').then(async (s) => {
      // anche nel modello completo le ruote del Pick-up sono rotte (pezzi di gomma mancanti, cerchio
      // fuori centro): si prendono quelle del modello da cui le prende il traffico, riscalate
      const from = WHEEL_FROM[id];
      if (from && id === 'f150') {
        const src = await loadHero(from).catch(() => null);
        if (src) borrowWheels(s, src);
      }
      heroes.set(id, s); return s;
    }).catch((e) => { console.warn('modello completo ' + id + ' non caricato', e); return null; }));
  }
  return pendingHero.get(id);
}

// proxy: main.js e police.js regolano lamps.head/tail/rev.emissiveIntensity come per un materiale solo
function lampGroup(mats) {
  return { set emissiveIntensity(v) { for (const m of mats) m.emissiveIntensity = v; }, get emissiveIntensity() { return mats.length ? mats[0].emissiveIntensity : 0; } };
}

const shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
let shadowMatC = null;

// Modello per il giocatore, la polizia o un'auto lasciata: completo se gia' caricato, altrimenti
// costruito dalla versione "vicina" del traffico (subito disponibile).
export function buildRealCar(spec, colour, { police = false } = {}) {
  const R = spec.real, M = R.meta, car = new THREE.Group();
  const toy = M.style === 'kenney' || CAR_SET.toon;      // auto cartoon: vernice da giocattolo, vetri azzurri
  // giocattolo: vernice laccata (lucido trasparente sopra il colore pieno), come un modellino
  // vernice su entrambi i lati: in alcuni modelli (Camaro) tetto e cofano hanno le facce girate verso
  // l'interno e da fuori sparivano, lasciando vedere abitacolo e motore (dicembre 2026)
  const paint = toy ? new THREE.MeshPhysicalMaterial({ color: colour, metalness: 0.05, roughness: 0.5, clearcoat: 0.8, clearcoatRoughness: 0.18, envMapIntensity: 1.1, side: THREE.DoubleSide })
    : new THREE.MeshPhysicalMaterial({ color: colour, metalness: 0.45, roughness: 0.34, clearcoat: 1.0, clearcoatRoughness: 0.06, envMapIntensity: 1.6, side: THREE.DoubleSide });
  const head = [], tail = [], rev = [];
  const full = heroes.get(R.id);
  const wheelPivots = [];
  if (full) {
    const hero = full.getObjectByName('hero').clone(true);
    // vetri azzurri solo sui giocattoli Kenney; le auto vere tengono i vetri scuri anche nel cartoon
    const glassM = M.style === 'kenney' ? new THREE.MeshStandardMaterial({ color: 0x8fc3e6, metalness: 0, roughness: 0.15, envMapIntensity: 1.2 })
      : new THREE.MeshPhysicalMaterial({ color: 0x0d1318, metalness: 0.1, roughness: 0.03, transparent: true, opacity: GLASS_OPACITY[R.id] || 0.42, depthWrite: false, clearcoat: 1, envMapIntensity: 1.5, side: THREE.DoubleSide });
    const cache = new Map();
    hero.traverse((o) => {
      if (!o.isMesh) return;
      if (M.style === 'kenney') o.geometry = soften(o.geometry);          // anche le gomme: piu' tonde
      const m = o.material, role = m.userData && m.userData.role;
      if (role === 'paint') { o.material = M.paintable === false ? m : paint; return; }
      if (role === 'glass') { o.material = glassM; o.renderOrder = 2; return; }
      if (role === 'lamp_front' || role === 'lamp_rear') {
        let c = cache.get(m);
        if (!c) {
          c = m.clone(); cache.set(m, c);
          c.emissive = new THREE.Color(role === 'lamp_front' ? 0xfff2d8 : 0xff1a0a);
          if (c.map && !c.emissiveMap) c.emissiveMap = c.map;
          c.emissiveIntensity = role === 'lamp_front' ? 0.15 : 0.4;
          c.transparent = false; c.opacity = 1; c.depthWrite = true;
          (role === 'lamp_front' ? head : tail).push(c);
        }
        o.material = c;
        return;
      }
      // modelli con un'unica texture "cotta" (es. la Accord): il materiale importato e' metallico (0,64)
      // senza mappa del metallo, e sulla lamiera irregolare riflette cielo e palazzi a chiazze bianche e
      // grigie. Nel cartoon diventa una vernice opaca (dicembre 2026)
      if (m.map && !m.metalnessMap && m.metalness > 0.3 && !(m.transparent && m.opacity < 0.98)) {
        let c = cache.get(m);
        if (!c) { c = m.clone(); c.metalness = 0.04; c.roughness = Math.max(0.6, m.roughness); c.envMapIntensity = 0.6; cache.set(m, c); }
        o.material = c;
        return;
      }
      if (m.transparent && m.opacity < 0.98) { m.depthWrite = false; o.renderOrder = 2; }
    });
    car.add(hero);
    for (const n of ['wheelFL', 'wheelFR', 'wheelRL', 'wheelRR']) { const p = hero.getObjectByName(n); if (p) { centerWheel(p); wheelPivots.push(p); } }
  } else {
    const G = R.geo.hi;
    const trimM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.2, side: THREE.DoubleSide });
    const glassM = new THREE.MeshPhysicalMaterial({ color: 0x121a22, metalness: 0.1, roughness: 0.04, clearcoat: 1.0, side: THREE.DoubleSide, envMapIntensity: 1.5 });
    const lampM = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0.15, roughness: 0.3 });
    head.push(lampM);
    if (G.paint) car.add(new THREE.Mesh(G.paint, paint));
    if (G.trim) car.add(new THREE.Mesh(G.trim, trimM));
    if (G.glass) car.add(new THREE.Mesh(G.glass, glassM));
    if (G.lamps) car.add(new THREE.Mesh(G.lamps, lampM));
    const wheelM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.35 });
    ['wheelFL', 'wheelFR', 'wheelRL', 'wheelRR'].forEach((n, k) => {
      const p = new THREE.Group(); p.name = n;
      p.position.set(k % 2 ? -M.wheelX : M.wheelX, M.wheelR, k < 2 ? M.wheelZ[0] : M.wheelZ[1]);
      if (G.wheel) { const w = new THREE.Mesh(G.wheel, wheelM); if (k % 2) w.rotation.y = Math.PI; p.add(w); }
      car.add(p); wheelPivots.push(p);
    });
  }
  // ombra di contatto
  if (!shadowMatC) shadowMatC = new THREE.MeshBasicMaterial({ map: contactShadowTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const sh = new THREE.Mesh(shadowGeo, shadowMatC);
  sh.scale.set(M.width + 0.5, 1, M.length + 0.6); sh.position.set(0, 0.035, (M.noseZ + M.tailZ) / 2); sh.renderOrder = 1; sh.userData.noShadow = true;
  car.add(sh);
  // barra luminosa della polizia
  if (police) {
    const top = M.height;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.05, 0.3), new THREE.MeshStandardMaterial({ color: 0x111216 }));
    bar.position.set(0, top + 0.03, -0.1); car.add(bar);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.3), new THREE.MeshStandardMaterial({ color: 0x2244cc, emissive: 0x2255ff, emissiveIntensity: 1.6 }));
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.3), new THREE.MeshStandardMaterial({ color: 0xcc2222, emissive: 0xff2222, emissiveIntensity: 1.6 }));
    b.position.set(-0.17, top + 0.09, -0.1); r.position.set(0.17, top + 0.09, -0.1); car.add(b, r);
    car.userData.lightbar = { blue: b.material, red: r.material };
  }
  for (const p of wheelPivots) p.rotation.order = 'YXZ';
  const hl = new THREE.SpotLight(0xfff1cf, 0, 80, 0.62, 0.5, 1.2);
  hl.position.set(0, M.wheelR * 2 + 0.1, M.noseZ - 0.05); hl.target.position.set(0, 0.2, M.noseZ + 10);
  car.add(hl, hl.target);
  const tl = new THREE.PointLight(0xff2a12, 0, 1.4, 3.4);
  tl.position.set(0, M.wheelR * 2 + 0.2, M.tailZ - 0.05); car.add(tl);
  car.userData.headlight = hl; car.userData.tailGlow = tl;
  car.userData.lamps = { head: lampGroup(head), tail: lampGroup(tail), rev: lampGroup(rev) };
  car.userData.full = !!full;
  car.traverse((o) => { if (o.isMesh && !o.userData.noShadow && !(o.material && o.material.transparent)) o.castShadow = true; });
  return { car, wheelPivots };
}

// crediti da mostrare nel menu
export function realCredits() {
  return REAL_IDS.map((id) => { const c = REAL_INDEX[id]; return `"${c.title}" di ${c.author} (${c.licence})`; });
}
