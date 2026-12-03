// Incidenti: urti tra veicoli a due corpi, carrozzerie che si deformano, danni meccanici, detriti.
//
// Idee prese (e riscritte da zero) da progetti aperti su GitHub:
//  - open-road (daranjacquet, MIT): la deformazione e' un campo di spostamenti nel riferimento
//    dell'auto, che si allarga attorno al punto d'urto con un decadimento morbido, con pieghe da
//    lamiera compressa; l'energia assorbita per zona (davanti, dietro, fianchi) diventa danno
//    meccanico (motore, ruote storte che tirano da un lato);
//  - nodeng / crush-stream (soft-body nel browser): detriti che restano sull'asfalto, fumo dal
//    cofano, auto incidentate che restano in strada con il traffico che si ferma dietro;
//  - Rigs of Rods: la lamiera ha una soglia (sotto non resta il segno) e un limite oltre cui non si
//    schiaccia piu' (l'abitacolo).
// Qui non c'e' un motore soft-body: l'auto resta un corpo rigido (src/vehicle.js) e la deformazione
// e' solo del disegno, calcolata dall'energia dell'urto (1/2 m_ridotta vn^2).
import * as THREE from 'three';
import { MASS } from './vehicle.js';
import { heroReady, loadHero } from './realcars.js';
export { MASS };
// energia (J) che la carrozzeria assorbe senza segni (paraurti), e forza media di schiacciamento (N,
// piu bassa del vero perche si veda: a 30 km/h contro un muro il muso rientra di circa 35 cm):
// a 50 km/h contro un muro un'auto si accorcia di circa mezzo metro
// (dicembre 2026: carrozzerie piu' robuste, circa il 40% di schiacciamento in meno a parita' d'urto)
const E0 = 3000, CRUSH_F = 180000, MAX_DENT = 0.42;
// fori dei proiettili: dischetti scuri appoggiati sulla lamiera
const HOLE_GEO = new THREE.CircleGeometry(0.035, 8), HOLE_MAT = new THREE.MeshBasicMaterial({ color: 0x0c0c0d, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
const _ray = new THREE.Raycaster(), _o = new THREE.Vector3(), _q = new THREE.Quaternion(), _Z = new THREE.Vector3(0, 0, 1);

// ------------------------------------------------------------------ deformazione della carrozzeria
export class Deformer {
  constructor(model) { this.model = model; this.items = null; this.total = 0; }
  init() {
    const M = this.model, root = M.root;
    root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const skip = new Set((M.wheels || []).map((w) => w.pivot).filter(Boolean));
    if (M.interior) skip.add(M.interior);
    if (M.steeringWheel) skip.add(M.steeringWheel);
    this.items = [];
    const walk = (o) => {
      if (skip.has(o)) return;
      if (o.isMesh && !o.isInstancedMesh && !o.userData.noShadow && o.geometry && o.geometry.attributes.position) {
        const g0 = o.geometry, g = g0.clone();       // la geometria e' condivisa con le altre auto uguali
        o.geometry = g;
        // posizioni compresse (interi a 16 bit dei glTF quantizzati) o interlacciate: si passa a
        // numeri decimali semplici, altrimenti scrivendoci sopra si strappa la carrozzeria
        const P0 = g.attributes.position;
        if (P0.normalized || P0.isInterleavedBufferAttribute || !(P0.array instanceof Float32Array)) {
          const f = new Float32Array(P0.count * 3);
          for (let i = 0; i < P0.count; i++) { f[i * 3] = P0.getX(i); f[i * 3 + 1] = P0.getY(i); f[i * 3 + 2] = P0.getZ(i); }
          g.setAttribute('position', new THREE.BufferAttribute(f, 3));
          const N0 = g.attributes.normal;
          if (N0 && (N0.normalized || N0.isInterleavedBufferAttribute || !(N0.array instanceof Float32Array))) {
            const fn = new Float32Array(N0.count * 3);
            for (let i = 0; i < N0.count; i++) { fn[i * 3] = N0.getX(i); fn[i * 3 + 1] = N0.getY(i); fn[i * 3 + 2] = N0.getZ(i); }
            g.setAttribute('normal', new THREE.BufferAttribute(fn, 3));
          }
        }
        const P = g.attributes.position, n = P.count;
        const rel = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
        const back = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().copy(rel).invert());
        const rest = new Float32Array(P.array.length), car = new Float32Array(n * 3), v = new THREE.Vector3();
        rest.set(P.array);
        let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
        for (let i = 0; i < n; i++) {
          v.fromBufferAttribute(P, i).applyMatrix4(rel);
          car[i * 3] = v.x; car[i * 3 + 1] = v.y; car[i * 3 + 2] = v.z;
          x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z);
        }
        // l'ombra di contatto (piano scuro sotto l'auto) non si ammacca
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        const flat = y1 - y0 < 0.03 && y0 < 0.15;
        if (flat || mats.some((m) => m && m.isMeshBasicMaterial && m.transparent)) { o.geometry = g0; }
        else this.items.push({ mesh: o, g, rest, car, disp: new Float32Array(n * 3), back: back.elements, box: [x0, x1, y0, y1, z0, z1] });
      }
      for (const c of o.children) walk(c);
    };
    walk(M.ext || root);
    // ingombro dell'auto (per l'abitacolo, che si schiaccia meno)
    let x1 = 0.8, z0 = -2, z1 = 2, y1 = 1.4;
    for (const it of this.items) { x1 = Math.max(x1, Math.abs(it.box[0]), Math.abs(it.box[1])); z0 = Math.min(z0, it.box[4]); z1 = Math.max(z1, it.box[5]); y1 = Math.max(y1, it.box[3]); }
    this.size = { hw: x1, z0, z1, h: y1 };
  }
  reset() {
    this.total = 0;
    if (!this.items) return;
    for (const it of this.items) { it.disp.fill(0); it.g.attributes.position.array.set(it.rest); it.g.attributes.position.needsUpdate = true; if (it.g.attributes.normal) it.g.computeVertexNormals(); }
  }
  // urto nel punto (cx, cy, cz) del riferimento dell'auto, spinta verso (dx, dz) (verso l'interno)
  dent(cx, cy, cz, dx, dz, depth, rs = 1) {
    if (!this.items) this.init();
    if (depth < 0.004) return;
    this.total += depth;
    const R = (0.45 + depth * 1.6) * rs, Ry = (0.42 + depth * 0.8) * rs, S = this.size;
    for (const it of this.items) {
      const b = it.box;
      if (cx + 2 * R < b[0] || cx - 2 * R > b[1] || cz + 2 * R < b[4] || cz - 2 * R > b[5] || cy + 2 * Ry < b[2] || cy - 2 * Ry > b[3]) continue;
      const C = it.car, D = it.disp, n = C.length / 3;
      let touched = false;
      for (let i = 0; i < n; i++) {
        const x = C[i * 3], y = C[i * 3 + 1], z = C[i * 3 + 2];
        const hx = x - cx, hy = y - cy, hz = z - cz;
        const q = (hx * hx + hz * hz) / (R * R) + (hy * hy) / (Ry * Ry);
        if (q > 4) continue;
        // l'abitacolo (tra i montanti, sopra la cintura) cede meno del cofano e del bagagliaio
        const cab = z > S.z0 + (S.z1 - S.z0) * 0.3 && z < S.z0 + (S.z1 - S.z0) * 0.72 && y > S.h * 0.45 ? 0.45 : 1;
        // pieghe della lamiera: l'ammaccatura non e' liscia
        const wr = 1 + 0.35 * Math.sin(x * 23.1 + y * 17.3) * Math.sin(z * 19.7 - y * 11.9);
        const low = y < 0.25 ? Math.max(0.15, y / 0.25) : 1;       // in basso (gomme, sottoscocca) cede poco
        const k = depth * Math.exp(-q) * cab * wr * low;
        let ex = D[i * 3] + dx * k, ey = D[i * 3 + 1] - k * 0.18 * Math.max(0, 1 - Math.abs(hy) / Ry), ez = D[i * 3 + 2] + dz * k;
        const m = Math.hypot(ex, ey, ez);
        if (m > MAX_DENT) { ex *= MAX_DENT / m; ey *= MAX_DENT / m; ez *= MAX_DENT / m; }
        D[i * 3] = ex; D[i * 3 + 1] = ey; D[i * 3 + 2] = ez;
        touched = true;
      }
      if (!touched) continue;
      const P = it.g.attributes.position, A = P.array, rest = it.rest, e = it.back;
      for (let i = 0; i < n; i++) {
        const ex = D[i * 3], ey = D[i * 3 + 1], ez = D[i * 3 + 2];
        if (ex === 0 && ey === 0 && ez === 0) continue;
        A[i * 3] = rest[i * 3] + e[0] * ex + e[3] * ey + e[6] * ez;
        A[i * 3 + 1] = rest[i * 3 + 1] + e[1] * ex + e[4] * ey + e[7] * ez;
        A[i * 3 + 2] = rest[i * 3 + 2] + e[2] * ex + e[5] * ey + e[8] * ez;
      }
      P.needsUpdate = true;
      if (it.g.attributes.normal) it.g.computeVertexNormals();
      it.g.computeBoundingSphere();
    }
  }
}

// ------------------------------------------------------------------ detriti
const N_DEBRIS = 220;
class Debris {
  constructor(scene) {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.2 }), N_DEBRIS);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.castShadow = false;
    scene.add(this.mesh);
    this.p = []; this.next = 0;
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.s = new THREE.Vector3(); this.v = new THREE.Vector3(); this.c = new THREE.Color();
    this.mesh.setColorAt(0, this.c.set(0xffffff));
  }
  spawn(x, y, z, vx, vz, n, colour, glass) {
    for (let k = 0; k < n; k++) {
      const isGlass = glass && k % 2 === 0;
      const a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 3.5;
      const d = { x, y, z, vx: vx * 0.5 + Math.cos(a) * sp, vz: vz * 0.5 + Math.sin(a) * sp, vy: 1 + Math.random() * 3, gy: y - 0.45,
        rx: Math.random() * 6, ry: Math.random() * 6, wr: (Math.random() - 0.5) * 20, t: 0,
        sx: isGlass ? 0.05 + Math.random() * 0.05 : 0.08 + Math.random() * 0.16, sy: isGlass ? 0.01 : 0.02 + Math.random() * 0.03, sz: isGlass ? 0.05 + Math.random() * 0.05 : 0.06 + Math.random() * 0.12,
        col: isGlass ? 0xcfe6f2 : Math.random() < 0.25 ? colour : Math.random() < 0.6 ? 0x1b1c1f : 0x3c3e44 };
      const i = this.next; this.next = (this.next + 1) % N_DEBRIS;
      this.p[i] = d; this.mesh.setColorAt(i, this.c.set(d.col));
    }
    this.mesh.instanceColor.needsUpdate = true;
  }
  update(dt) {
    let n = 0;
    for (let i = 0; i < N_DEBRIS; i++) {
      const d = this.p[i];
      if (!d) continue;
      d.t += dt;
      if (d.y > d.gy || d.vy > 0) {
        d.vy -= 9.81 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.rx += d.wr * dt; d.ry += d.wr * 0.7 * dt;
        if (d.y < d.gy) { d.y = d.gy; d.vy = Math.abs(d.vy) > 1.5 ? -d.vy * 0.3 : 0; d.vx *= 0.5; d.vz *= 0.5; d.wr *= 0.4; }
      } else { d.vx *= Math.max(0, 1 - 6 * dt); d.vz *= Math.max(0, 1 - 6 * dt); d.x += d.vx * dt; d.z += d.vz * dt; d.rx = Math.round(d.rx / Math.PI) * Math.PI; }
      const fade = d.t > 15 ? Math.max(0, 1 - (d.t - 15) / 3) : 1;
      if (fade <= 0) { this.p[i] = null; continue; }
      this.e.set(d.rx, d.ry, 0); this.q.setFromEuler(this.e); this.s.set(d.sx * fade, d.sy * fade, d.sz * fade);
      this.m.compose(this.v.set(d.x, d.y + d.sy / 2, d.z), this.q, this.s);
      this.mesh.setMatrixAt(i, this.m); n = i + 1;
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  clear() { this.p = []; this.mesh.count = 0; }
}

// ------------------------------------------------------------------ danno meccanico di un veicolo
// zone in metri di schiacciamento: davanti, dietro, sinistra, destra
export function resetDamage(v) {
  v.damage = { front: 0, rear: 0, left: 0, right: 0, fl: 0, fr: 0 };
  v.dmgPower = 1; v.steerBias = 0; v.dents = [];
}
// (dicembre 2026) i danni restano solo estetici: ammaccature, detriti e fumo dal cofano, ma potenza e sterzo
// non peggiorano mai. Fuori uso solo dopo l'esplosione (src/fire.js)
const MECHANICAL_DAMAGE = false;
function applyDamage(v) {
  if (!MECHANICAL_DAMAGE) { v.dmgPower = v.burnt ? 0 : 1; v.steerBias = 0; return; }
  const D = v.damage;
  // motore e radiatore stanno davanti: oltre 15 cm si perde potenza, oltre 35 cm resta poco
  v.dmgPower = 1 - 0.65 * Math.min(1, Math.max(0, D.front - 0.12) / 0.28);
  // una ruota anteriore colpita resta storta: l'auto tira da quel lato (convergenza sbagliata)
  v.steerBias = Math.max(-0.035, Math.min(0.035, (D.fr - D.fl) * 0.09));
}

// ------------------------------------------------------------------ sistema
export class CrashSystem {
  // build(got) -> {model, spec}: modello e dati di un'auto del traffico (main.js)
  constructor(G, build) {
    this.G = G; this.build = build;
    this.debris = new Debris(G.scene);
    this.models = new Map();      // veicolo -> {model, def}
    this.blink = 0;
  }
  clear() {
    this.debris.clear();
    this.models.clear();
  }
  // il modello che disegna un veicolo (giocatore, volanti): se cambia, si rifanno le ammaccature
  bind(v, model) {
    if (!v || !model) return;
    let b = this.models.get(v);
    if (b && b.model === model) return;
    b = { model, def: new Deformer(model) };
    this.models.set(v, b);
    if (!v.damage) resetDamage(v);
    for (const d of v.dents) b.def.dent(...d);
  }
  // ogni fotogramma: i veicoli con il loro modello (giocatore, volanti); gli altri si dimenticano
  sync(pairs, dt) {
    const keep = new Set();
    for (const [v, m] of pairs) { if (!v || !m || v.isPlane) continue; this.bind(v, m); keep.add(v); }
    for (const v of this.models.keys()) if (!keep.has(v)) this.models.delete(v);
    // fumo dal cofano: grigio con il radiatore rotto, nero con il motore sfondato
    const fx = this.G.fx;
    for (const v of keep) {
      const D = v.damage;
      if (!D || D.front < 0.22 || !fx || !fx.puff || Math.random() > dt * (1 + D.front * 3)) continue;
      const f = v.spec.L * 0.36;
      fx.puff(v.x + Math.sin(v.h) * f, v.y + 1.0, v.z + Math.cos(v.h) * f, Math.sin(v.h) * v.u * 0.8, Math.cos(v.h) * v.u * 0.8, Math.min(0.6, D.front * 1.2));
    }
  }
  // carro attrezzi / meccanico: carrozzeria e motore come nuovi
  repair(v) {
    resetDamage(v);
    if (v.burnt) { v.burnt = false; v.burning = false; v.hp = 100; const G = this.G; if (G && G.fire) G.fire.unchar(G.carModel); }
    const b = this.models.get(v);
    if (b) { b.def.reset(); const r = b.model.root, H = r.userData.holes; if (H) { for (const m of H) r.remove(m); H.length = 0; } }
  }

  // un'ammaccatura su un corpo (veicolo o relitto), dal punto d'urto in coordinate del mondo
  dentBody(body, wx, wy, wz, nx, nz, E, colour, speed) {
    const depth = Math.min(MAX_DENT, Math.max(0, E - E0) / CRUSH_F);
    if (depth <= 0.003) return 0;
    const h = body.h, s = Math.sin(h), c = Math.cos(h);
    // nel riferimento dell'auto: x a sinistra (+x = lato sinistro del modello), z avanti
    const rx = wx - body.x, rz = wz - body.z;
    const lz = rx * s + rz * c, lx = rx * c - rz * s;
    const dx = nx * c - nz * s, dz = nx * s + nz * c;
    const ly = Math.max(0.35, Math.min(1.0, (wy - (body.y || 0)) || 0.55));
    const d = [lx, ly, lz, dx, dz, depth];
    const target = body.isVehicle ? this.models.get(body) : body.def ? { def: body.def } : null;
    if (body.isVehicle) {
      if (!body.damage) resetDamage(body);
      body.dents.push(d); if (body.dents.length > 60) body.dents.shift();
      const D = body.damage, half = body.spec ? body.spec.L / 2 : 2.2;
      if (lz > half * 0.45) { D.front += depth; if (lx > 0.3) D.fl += depth; else if (lx < -0.3) D.fr += depth; }
      else if (lz < -half * 0.45) D.rear += depth;
      else if (lx > 0) D.left += depth; else D.right += depth;
      applyDamage(body);
    } else if (body.box && lz > body.box.halfL * 0.45) body.frontDmg = (body.frontDmg || 0) + depth;
    if (!body.isVehicle) (body.dentLog || (body.dentLog = [])).push(d);
    if (target && target.def) target.def.dent(...d);
    // detriti: plastica, vernice, vetri (oltre ~12 cm di schiacciamento)
    const n = Math.min(12, Math.round(depth * 30));
    if (n > 0) this.debris.spawn(wx, (body.y || 0) + 0.6, wz, -nx * speed * 0.3, -nz * speed * 0.3, n, colour, depth > 0.12);
    return depth;
  }

  // colpo d'arma (dicembre 2026): una piccola ammaccatura e un foro nel punto vero della carrozzeria.
  // body: veicolo (giocatore, volante) o auto ferma/relitto; p: punto sulla scatola; dir: direzione del colpo
  bullet(body, model, p, dir, dmg) {
    if (!model || !model.root) return;
    const root = model.root, pick = () => {
      root.updateMatrixWorld(true);
      _ray.set(_o.copy(p).addScaledVector(dir, -3), dir); _ray.far = 6;
      return _ray.intersectObject(root, true).find((q) => q.object.isMesh && !q.object.userData.noShadow && !q.object.userData.hole && q.object.visible);
    };
    let q = pick();
    const hp = q ? q.point : p, h = body.h, s = Math.sin(h), c = Math.cos(h);
    const rx = hp.x - body.x, rz = hp.z - body.z;
    const lz = rx * s + rz * c, lx = rx * c - rz * s;
    const dx = dir.x * c - dir.z * s, dz = dir.x * s + dir.z * c;
    const depth = Math.min(0.09, 0.03 + dmg * 0.0012);
    const d = [lx, Math.max(0.15, Math.min(1.9, hp.y - root.position.y)), lz, dx, dz, depth, 0.4];
    if (body.isVehicle) {
      if (!body.damage) resetDamage(body);
      body.dents.push(d); if (body.dents.length > 60) body.dents.shift();
      const b = this.models.get(body); if (b) b.def.dent(...d);
    } else { body.def = body.def || new Deformer(model); body.def.dent(...d); (body.dentLog || (body.dentLog = [])).push(d); }
    // il foro va sulla lamiera gia' ammaccata
    q = pick();
    if (!q || !q.face) return;
    const n = q.face.normal.clone().transformDirection(q.object.matrixWorld);
    if (n.dot(dir) > 0) n.negate();
    const m = new THREE.Mesh(HOLE_GEO, HOLE_MAT); m.userData.hole = true; m.userData.noShadow = true;
    root.getWorldQuaternion(_q).invert();
    m.position.copy(q.point).addScaledVector(n, 0.008); root.worldToLocal(m.position);
    m.quaternion.setFromUnitVectors(_Z, n.applyQuaternion(_q));
    m.scale.setScalar(0.8 + Math.min(1.2, dmg / 40));
    root.add(m);
    const holes = root.userData.holes || (root.userData.holes = []);
    holes.push(m); if (holes.length > 40) root.remove(holes.shift());
  }

  // urto: chiamato da Vehicle.collide e dalla fisica dei relitti.
  // a: corpo che urta, ob: l'altro (null per un ostacolo fisso), w*: punto, n: normale verso a,
  // vn: velocita' relativa normale (<0), mEff: massa ridotta
  impact(a, ob, wx, wy, wz, nx, nz, vn, mEff) {
    const E = 0.5 * mEff * vn * vn * (1 - 0.18 * 0.18);
    const G = this.G, share = ob ? 0.5 : 1;
    const da = this.dentBody(a, wx, wy, wz, nx, nz, E * share, a.colourHex || 0x8a8f99, -vn);
    let db = 0;
    if (ob) db = this.dentBody(ob, wx, wy, wz, -nx, -nz, E * share, ob.colourHex || 0x8a8f99, -vn);
    const k = Math.min(1, Math.sqrt(E) / 450);
    if (G.audio && G.audio.crash && k > 0.05) {
      const cam = G.camera.position;
      G.audio.crash(k, Math.max(da, db) > 0.12 ? Math.min(1, k * 1.5) : 0, Math.hypot(wx - cam.x, wz - cam.z));
    }
    if (a === G.vehicle || ob === G.vehicle) G.shake = Math.max(G.shake || 0, k * 0.5);
  }

  // guardrail sfondato: si tolgono le collisioni del tratto colpito (e dei vicini entro ~4,5 m) e la
  // lama si piega verso l'esterno e si abbassa, di piu' dove e' stata colpita. true = ha ceduto.
  breakGuard(o, px, pz, nx, nz, speed) {
    const seg = o.grSeg, G = this.G;
    if (!seg) return false;
    const C = G.world.collision, list = seg.list || [seg];
    const near = list.filter((q) => q === seg || (!q.broken && q.cos.some((co) => Math.hypot((co.minx + co.maxx) / 2 - px, (co.minz + co.maxz) / 2 - pz) < 4.5)));
    const mesh = list.mesh, P = mesh && mesh.geometry.attributes.position, push = Math.min(1.4, 0.4 + speed * 0.08);
    for (const q of near) {
      q.broken = true;
      for (const co of q.cos) C.remove(co);
      if (!P) continue;
      for (let i = q.v0; i < q.v1; i++) {
        const x = P.getX(i), z = P.getZ(i), d = Math.hypot(x - px, z - pz), k = Math.max(0.15, 1 - d / 6);
        P.setXYZ(i, x - nx * push * k, P.getY(i) - 0.35 * k, z - nz * push * k);
      }
    }
    if (P) { P.needsUpdate = true; mesh.geometry.computeVertexNormals(); }
    this.debris.spawn(px, G.terrain.height(px, pz) + 0.7, pz, -nx * speed * 0.4, -nz * speed * 0.4, 8, 0xc8ccd0, false);
    if (G.audio && G.audio.crash) { const cam = G.camera.position; G.audio.crash(Math.min(1, speed / 14), 0, Math.hypot(px - cam.x, pz - cam.z)); }
    return true;
  }

  // un'auto del traffico colpita forte esce dalla corsia: diventa un relitto libero
  wreckTraffic(c, vx, vz, w) {
    const T = this.G.traffic, got = T.take(c);
    if (!got) return null;
    return this.addWreck(got, c.y, vx, vz, w);
  }
  wreckParked(spot, vx, vz, w) {
    const got = this.G.traffic.takeParked(spot);
    return this.addWreck(got, spot.y, vx, vz, w, true);
  }
  addWreck(got, y, vx, vz, w, parked = false) {
    const G = this.G, T = G.traffic;
    const { model, spec, colour } = this.build(got);
    const s = { x: got.x, z: got.z, h: got.h, y: y || G.terrain.height(got.x, got.z), box: { halfL: spec.L / 2, halfW: spec.W / 2 }, model,
      mass: MASS[got.type] || 1300, vx, vz, w: w || 0, wreck: true, driver: !parked, t: 0, colourHex: colour, def: new Deformer(model), smoke: 0, got };
    if (model.realId && !model.root.userData.full) loadHero(model.realId);       // poi upgrade()
    model.root.position.set(s.x, s.y, s.z); model.root.rotation.set(0, s.h, 0);
    G.scene.add(model.root);
    T.statics.push(s);
    // non piu' di 8 relitti: si toglie il piu' lontano dal giocatore
    const wrecks = T.statics.filter((q) => q.wreck);
    if (wrecks.length > 8) {
      const v = G.vehicle; let far = null, fd = -1;
      for (const q of wrecks) { const d = Math.hypot(q.x - v.x, q.z - v.z); if (q !== s && d > fd) { fd = d; far = q; } }
      if (far) this.removeStatic(far);
    }
    return s;
  }
  // (dicembre 2026) un'auto ferma nasce con il modello semplificato del traffico (subito disponibile);
  // appena il modello completo e' caricato lo si mette al suo posto, con ammaccature, fori e bruciature
  upgrade(s) {
    const G = this.G, m = s.model;
    if (!s.got || !m || !m.realId || m.root.userData.full || !heroReady(m.realId)) return;
    const nm = this.build(s.got).model;
    if (!nm.root.userData.full) { s.got = null; return; }
    nm.root.position.copy(m.root.position); nm.root.rotation.copy(m.root.rotation);
    const H = m.root.userData.holes;
    if (H) { for (const h of H) nm.root.add(h); nm.root.userData.holes = H; }
    s.def = new Deformer(nm);
    for (const d of s.dentLog || []) s.def.dent(...d);
    if (s.charred && G.fire) G.fire.char(nm);
    G.scene.remove(m.root); G.scene.add(nm.root);
    s.model = nm;
  }
  removeStatic(s) {
    const T = this.G.traffic, i = T.statics.indexOf(s);
    if (i >= 0) T.statics.splice(i, 1);
    if (s.model) this.G.scene.remove(s.model.root);
  }

  // ------------------------------------------------------------ fisica dei relitti
  // corpo rigido in pianta: attrito delle gomme (in avanti frena chi guida, di lato strisciano),
  // urti contro muri e alberi, contro il traffico (tamponamenti a catena) e contro gli altri relitti
  update(dt) {
    const G = this.G, T = G.traffic, W = G.world, pv = G.vehicle;
    this.debris.update(dt);
    this.blink += dt;
    const on = (this.blink % 0.8) < 0.4;
    for (const s of T.statics.slice()) {
      if (s.got) this.upgrade(s);
      if (!s.wreck) continue;
      s.t += dt;
      // quattro frecce (chi era alla guida le accende)
      const L = s.model && s.model.lamps;
      if (L && s.driver) { L.tail.emissiveIntensity = on ? 3.2 : 0.3; L.head.emissiveIntensity = on ? 1.4 : 0.15; }
      // fumo dal cofano se il davanti e' sfondato
      if (s.def && s.frontDmg > 0.22 && G.fx && G.fx.puff && Math.random() < dt * 1.2) {
        const f = s.box.halfL * 0.75;
        G.fx.puff(s.x + Math.sin(s.h) * f, s.y + 0.9, s.z + Math.cos(s.h) * f, 0.3, 0.3, Math.min(0.6, s.frontDmg * 1.2));
      }
      // sparisce dopo un po', quando il giocatore e' lontano
      if (!s.parkedOwn && s.t > 50 && Math.hypot(s.x - pv.x, s.z - pv.z) > 140) { this.removeStatic(s); continue; }
      const sp = Math.hypot(s.vx, s.vz);
      if (sp < 0.03 && Math.abs(s.w) < 0.02) { s.vx = s.vz = s.w = 0; continue; }
      const fx = Math.sin(s.h), fz = Math.cos(s.h), lx = Math.cos(s.h), lz = -Math.sin(s.h);
      let u = s.vx * fx + s.vz * fz, lat = s.vx * lx + s.vz * lz;
      const aU = s.driver ? 5.5 : 7.5, aL = 7.5;
      u -= Math.sign(u) * Math.min(Math.abs(u), aU * dt);
      lat -= Math.sign(lat) * Math.min(Math.abs(lat), aL * dt);
      s.w -= Math.sign(s.w) * Math.min(Math.abs(s.w), (2.5 + Math.abs(s.w) * 0.8) * dt);
      s.vx = fx * u + lx * lat; s.vz = fz * u + lz * lat;
      s.x += s.vx * dt; s.z += s.vz * dt; s.h += s.w * dt;
      const sf = G.roads.surfaceAt(s.x, s.z, s.y + 1, -1);
      s.y = sf.h;
      this.collideWreck(s, W, T);
      s.model.root.position.set(s.x, s.y, s.z); s.model.root.rotation.set(0, s.h, 0);
    }
  }
  collideWreck(s, W, T) {
    const r = s.box.halfW, span = Math.max(0, s.box.halfL - r), fx = Math.sin(s.h), fz = Math.cos(s.h);
    const I = s.mass * (4 * s.box.halfL * s.box.halfL + 4 * r * r) / 12;
    for (const o of [span, 0, -span]) {
      const cx = s.x + fx * o, cz = s.z + fz * o;
      let hit = W.collision.resolveCircle(cx, cz, r, s.y);
      const hc = T.resolveCircle(cx, cz, r, s);
      if (hc && (!hit || hc.depth > hit.depth)) hit = hc;
      if (!hit) continue;
      s.x += hit.nx * hit.depth; s.z += hit.nz * hit.depth;
      // velocita' del punto di contatto (compresa la rotazione) e dell'altro corpo
      const ox = cx - hit.nx * r - s.x, oz = cz - hit.nz * r - s.z;
      const pvx = s.vx - s.w * oz, pvz = s.vz + s.w * ox;
      const other = hit.car || hit.st || null;
      let V2x = 0, V2z = 0, m2 = Infinity;
      if (hit.car) { V2x = Math.sin(hit.car.h) * hit.car.speed; V2z = Math.cos(hit.car.h) * hit.car.speed; m2 = MASS[hit.car.type] || 1300; }
      else if (hit.st) { V2x = hit.st.vx || 0; V2z = hit.st.vz || 0; m2 = hit.st.mass || 1300; }
      else if (hit.o && hit.o.park) m2 = MASS[hit.o.park.type] || 1300;
      const vn = (pvx - V2x) * hit.nx + (pvz - V2z) * hit.nz;
      if (vn >= 0) continue;
      const rn = ox * hit.nz - oz * hit.nx;
      const inv2 = Number.isFinite(m2) ? 1 / m2 : 0;
      const sfonda = !!(hit.o && hit.o.grSeg && Math.hypot(s.vx, s.vz) * 3.6 > 35 && -vn > 2.5 && this.breakGuard(hit.o, cx - hit.nx * r, cz - hit.nz * r, hit.nx, hit.nz, -vn));
      const jn = -(sfonda ? 1 : 1.18) * vn / (1 / s.mass + rn * rn / I + inv2) * (sfonda ? 0.3 : 1);
      s.vx += jn * hit.nx / s.mass; s.vz += jn * hit.nz / s.mass; s.w += jn * rn / I;
      s.w = Math.max(-3, Math.min(3, s.w));
      const mEff = 1 / (1 / s.mass + inv2);
      const ob = this.pushOther(hit, -jn * hit.nx, -jn * hit.nz, cx - hit.nx * r, cz - hit.nz * r) || (hit.st && hit.st.model ? hit.st : null);
      this.impact(s, ob, cx - hit.nx * r, s.y + 0.55, cz - hit.nz * r, hit.nx, hit.nz, vn, mEff);
    }
  }
  // l'impulso (jx, jz) applicato all'altro corpo nel punto (px, pz): un'auto del traffico rallenta o,
  // se il colpo e' forte, diventa un relitto anche lei; un'auto parcheggiata si sposta
  pushOther(hit, jx, jz, px, pz) {
    if (hit.car && hit.car.train) return null;             // il treno non si sposta
    if (hit.car && hit.car.friend) return null;            // l'auto di un amico: la sposta il suo gioco (src/multi.js)
    if (hit.car) {
      const c = hit.car, m2 = MASS[c.type] || 1300;
      const vx = Math.sin(c.h) * c.speed + jx / m2, vz = Math.cos(c.h) * c.speed + jz / m2;
      const dv = Math.hypot(jx, jz) / m2;
      if (dv > 2.2 && c.type !== 'bus' && !c.ext) {
        const ox = px - c.x, oz = pz - c.z, I = m2 * (4 * c.box.halfL * c.box.halfL + 4 * c.box.halfW * c.box.halfW) / 12;
        return this.wreckTraffic(c, vx, vz, (ox * jz - oz * jx) / I);
      }
      c.speed = Math.max(0, vx * Math.sin(c.h) + vz * Math.cos(c.h)); c.bumped = 3;
      return null;
    }
    if (hit.st) {
      const s = hit.st, m2 = s.mass || 1300;
      const ox = px - s.x, oz = pz - s.z, I = m2 * (4 * s.box.halfL * s.box.halfL + 4 * s.box.halfW * s.box.halfW) / 12;
      if (s.model && !s.wreck) { s.wreck = true; s.driver = false; s.t = 0; s.mass = m2; s.vx = s.vz = s.w = 0; s.def = s.def || new Deformer(s.model); s.parkedOwn = true; }
      s.vx = (s.vx || 0) + jx / m2; s.vz = (s.vz || 0) + jz / m2; s.w = Math.max(-3, Math.min(3, (s.w || 0) + (ox * jz - oz * jx) / I));
      return s;
    }
    if (hit.o && hit.o.park && !hit.o.park.taken) {
      const sp = hit.o.park, m2 = MASS[sp.type] || 1300;
      const dv = Math.hypot(jx, jz) / m2;
      if (dv > 0.6) {
        const ox = px - sp.x, oz = pz - sp.z, I = m2 * (4 * sp.box.halfL * sp.box.halfL + 4 * sp.box.halfW * sp.box.halfW) / 12;
        return this.wreckParked(sp, jx / m2, jz / m2, (ox * jz - oz * jx) / I);
      }
    }
    return null;
  }
}
