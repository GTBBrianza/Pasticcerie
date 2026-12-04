// Fuoco ed esplosioni (dicembre 2026).
//  - Fiamme cartoon: quadrati rivolti alla telecamera (attorno all'asse verticale) colorati da uno shader.
//    Tecnica dei "Toon Fire Shaders" di Emma Prats (github.com/EmmaPrats/Toon-Fire-Shaders), qui riscritta:
//    due rumori che scorrono verso l'alto (mediati) piu' un rumore frattale, moltiplicati per una
//    sfumatura che si stringe in alto e ai lati, e dipinti a fasce piatte con tre colori.
//  - Scintille, fiammate e fumo: particelle calcolate sulla scheda video, idea del sistema di particelle
//    di "threejs-vfx" (github.com/majidmanzarpour/threejs-vfx, MIT), qui riscritta: il processore scrive solo
//    i dati di nascita (punto, velocita', inizio, durata, dimensione, tipo) in un buffer circolare; moto,
//    dimensione, colore e dissolvenza li calcola lo shader. Niente lavoro per particella sul processore.
// Auto: colpite fino a zero prendono fuoco dal vano motore, dopo 8-12 s esplodono (vampata, fumo, rottami,
// danni attorno, altre auto a catena) e restano carbonizzate, con un fuoco che si spegne piano.
// Vegetazione: il fuoco di un'auto si attacca ad alberi ed erba entro 3 m, e li' si ferma.
import * as THREE from 'three';

const rnd = (a, b) => a + Math.random() * (b - a);
const NOISE = `
  float fhash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float fnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(fhash(i), fhash(i + vec2(1.0, 0.0)), f.x), mix(fhash(i + vec2(0.0, 1.0)), fhash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float ffbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * fnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return v; }
`;

// ------------------------------------------------------------------ fiamme cartoon (billboard verticali)
function flameMaterial(U) {
  return new THREE.ShaderMaterial({
    uniforms: U, transparent: false, depthWrite: true, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: `
      attribute vec2 aFire;            // seme, intensita'
      varying vec2 vUv; varying vec2 vF;
      void main() {
        vUv = uv; vF = aFire;
        vec3 c = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float sx = length(instanceMatrix[0].xyz), sy = length(instanceMatrix[1].xyz);
        vec3 tc = cameraPosition - c; tc.y = 0.0;
        vec3 right = normalize(vec3(tc.z, 0.0, -tc.x) + 1e-5);
        vec3 wp = c + right * position.x * sx + vec3(0.0, position.y * sy, 0.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: `
      uniform float uTime; uniform float uGain;
      varying vec2 vUv; varying vec2 vF;
      ${NOISE}
      void main() {
        float s = vF.x * 13.7, t = uTime;
        float n1 = fnoise(vec2(vUv.x * 3.0 + s, vUv.y * 3.4 - t * 1.8));
        float n2 = fnoise(vec2(vUv.x * 3.6 - s, vUv.y * 4.0 - t * 2.3 + 3.7));
        float f = ffbm(vec2(vUv.x * 2.2 + s * 1.3, vUv.y * 2.4 - t * 1.25));
        float shape = (n1 + n2) * 0.28 + f * 0.48;
        float side = 1.0 - pow(abs(vUv.x - 0.5) * 2.0, 1.5);
        float bot = smoothstep(0.0, 0.2, vUv.y + (n1 - 0.5) * 0.22);     // base frastagliata, non un taglio dritto
        float v = shape * side * bot * (1.3 - vUv.y * 1.2) * vF.y - vUv.y * 0.2;
        if (v < 0.27) discard;
        vec3 c = v > 0.6 ? vec3(1.0, 0.86, 0.3) : v > 0.43 ? vec3(1.0, 0.52, 0.08) : vec3(0.86, 0.18, 0.05);
        gl_FragColor = vec4(c * uGain, 1.0);
      }`,
  });
}

// ------------------------------------------------------------------ particelle sulla scheda video
class Particles {
  constructor(scene, cap, additive, U) {
    this.cap = cap; this.i = 0;
    const g = new THREE.InstancedBufferGeometry();
    const base = new THREE.PlaneGeometry(1, 1);
    g.index = base.index; g.attributes.position = base.attributes.position; g.attributes.uv = base.attributes.uv;
    this.a0 = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);    // punto di nascita
    this.a1 = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);    // velocita'
    this.a2 = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4).fill(-1e4), 4);   // inizio, durata, dimensione, tipo
    for (const a of [this.a0, this.a1, this.a2]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aP', this.a0); g.setAttribute('aV', this.a1); g.setAttribute('aI', this.a2);
    g.instanceCount = cap;
    const m = new THREE.ShaderMaterial({
      uniforms: U, transparent: true, depthWrite: false, toneMapped: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `
        uniform float uTime;
        attribute vec3 aP; attribute vec3 aV; attribute vec4 aI;
        varying vec2 vUv; varying float vT; varying float vK;
        void main() {
          float age = uTime - aI.x, tt = age / aI.y;
          vUv = uv; vT = tt; vK = aI.w;
          if (tt < 0.0 || tt > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          float sd = aP.x * 1.7 + aP.z * 2.3;
          // spinta verso l'alto (fuoco, fumo), attrito, vortici leggeri
          float lift = aI.w < 0.5 ? 1.6 : aI.w < 1.5 ? 0.9 : 0.5;
          vec3 p = aP + aV * (age * (1.0 - min(tt, 1.0) * 0.45)) + vec3(0.0, lift * age * age * 0.5, 0.0)
                 + vec3(sin(age * 3.1 + sd) * 0.35, 0.0, cos(age * 2.7 + sd) * 0.35) * age;
          float sz = aI.z * (aI.w < 0.5 ? (1.0 - tt) : aI.w < 1.5 ? (0.5 + tt * 2.0) : (1.0 - tt * 0.6));
          vec4 mv = viewMatrix * vec4(p, 1.0);
          mv.xy += position.xy * sz;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uGain;
        varying vec2 vUv; varying float vT; varying float vK;
        ${NOISE}
        void main() {
          vec2 q = vUv - 0.5; float d = length(q) * 2.0;
          if (d > 1.0) discard;
          if (vK < 0.5) {            // scintilla: punto caldo
            float a = (1.0 - d * d) * (1.0 - vT);
            gl_FragColor = vec4(mix(vec3(1.0, 0.85, 0.35), vec3(1.0, 0.25, 0.05), vT) * a * 1.3 * uGain, a);
          } else if (vK < 1.5) {     // fumo: sbuffo eroso dal rumore
            float e = ffbm(vUv * 3.0 + vT * 1.5);
            float a = smoothstep(1.0, 0.35, d + e * 0.35) * (1.0 - vT) * 0.62;
            if (a < 0.01) discard;
            gl_FragColor = vec4(mix(vec3(0.13, 0.12, 0.12), vec3(0.42, 0.41, 0.4), vT), a);
          } else {                   // fiammata dell'esplosione: fasce cartoon
            float e = ffbm(vUv * 2.5 + vT * 2.0);
            float v = (1.0 - d) * (1.25 - vT) + e * 0.35;
            if (v < 0.35) discard;
            vec3 c = v > 0.85 ? vec3(1.0, 0.95, 0.6) : v > 0.6 ? vec3(1.0, 0.6, 0.15) : vec3(0.85, 0.22, 0.06);
            gl_FragColor = vec4(c * uGain, 1.0);
          }
        }`,
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 3 : 2;
    scene.add(this.mesh);
    this.dirty = false;
  }
  emit(t, x, y, z, vx, vy, vz, life, size, kind) {
    const i = this.i; this.i = (this.i + 1) % this.cap;
    this.a0.setXYZ(i, x, y, z); this.a1.setXYZ(i, vx, vy, vz); this.a2.setXYZW(i, t, life, size, kind);
    this.dirty = true;
  }
  flush() { if (this.dirty) { this.a0.needsUpdate = this.a1.needsUpdate = this.a2.needsUpdate = true; this.dirty = false; } }
}

const GRASSY = new Set(['grass', 'meadow', 'park', 'garden', 'recreation_ground', 'village_green', 'default', 'grassland', 'heath', 'scrub', 'farmland', 'orchard', 'allotments', 'bank', 'flowerbed', 'cemetery']);

export class FireFX {
  constructor(G) {
    this.G = G; this.t = 0; this.fires = []; this.scorch = [];
    this.U = { uTime: { value: 0 }, uGain: { value: 1 } };
    this.flames = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), flameMaterial(this.U), 96);
    this.flames.geometry.setAttribute('aFire', new THREE.InstancedBufferAttribute(new Float32Array(96 * 2), 2));
    this.flames.count = 0; this.flames.frustumCulled = false; this.flames.renderOrder = 2;
    G.scene.add(this.flames);
    this.sparks = new Particles(G.scene, 900, true, this.U);       // scintille e fiammate (additive)
    this.smoke = new Particles(G.scene, 700, false, this.U);       // fumo
    this.burst = this.sparks;
    // due luci fisse (niente luci che compaiono e spariscono: farebbero ricompilare gli shader)
    this.lights = [0, 1].map(() => { const l = new THREE.PointLight(0xff8a3a, 0, 15, 2); G.scene.add(l); return l; });
    this.scorchMat = new THREE.MeshBasicMaterial({ color: 0x14110f, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
    this.scorchGeo = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2);
  }

  // ------------------------------------------------------------ bersagli
  // auto del traffico (c), stallo parcheggiato (s), auto ferma o relitto (static), auto del giocatore
  posOf(f) {
    const o = f.obj;
    if (f.kind === 'veg') return f.p;
    if (f.kind === 'police') return [o.v.x, o.v.y, o.v.z, o.v.h];
    if (f.kind === 'static') return [o.x, o.model ? o.model.root.position.y : o.y || 0, o.z, o.h];
    return [o.x, o.y || this.G.terrain.height(o.x, o.z), o.z, o.h || 0];
  }
  ignite(obj, kind) {
    if (!obj || obj.burning) return;
    obj.burning = true;
    const f = { obj, kind, t: 0, boomAt: rnd(8, 12), boomed: false, end: 1e9, seed: Math.random() };
    this.fires.push(f);
    if (kind === 'car' && this.G.traffic) { obj.wreck = true; obj.bumped = 1e9; }       // il traffico si ferma
    if (kind === 'player' && this.G.toast) this.G.toast('🔥 La tua auto sta bruciando: allontanati!', 2500);
    this.spreadFrom(f);
  }
  // alberi ed erba entro 3 m dall'auto (solo da un'auto: i fuochi della vegetazione non si allargano)
  spreadFrom(f) {
    const G = this.G, [x, y, z] = this.posOf(f), T = G.terrain;
    let n = 0;
    for (const t of G.world.tiles.values()) {
      const tr = t.parts && t.parts.veg && t.parts.veg.userData.trees;
      if (!tr) continue;
      for (let i = 0; i < tr.length && n < 3; i += 10) {
        const d = Math.hypot(tr[i] - x, tr[i + 2] - z) - tr[i + 4] * 0.4;
        if (d > 3) continue;
        n++;
        this.fires.push({ kind: 'veg', p: [tr[i], tr[i + 1] + tr[i + 3] * 0.55, tr[i + 2], 0], w: Math.max(1.4, tr[i + 4] * 1.1), hgt: tr[i + 3] * 0.75, t: -rnd(1.5, 4), end: rnd(16, 26), seed: Math.random() });
      }
    }
    for (let k = 0, g = 0; k < 8 && g < 3; k++) {
      const a = k / 8 * 6.283 + rnd(-0.2, 0.2), r = rnd(2, 3), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (!GRASSY.has(T.landClass(px, pz)) || G.roads.inCarriageway(px, pz, T)) continue;
      g++;
      this.fires.push({ kind: 'veg', p: [px, T.height(px, pz), pz, 0], w: 1.3, hgt: 0.9, t: -rnd(2, 5), end: rnd(10, 16), seed: Math.random(), ground: true });
    }
  }

  explode(f) {
    const G = this.G, [x, y, z] = this.posOf(f);
    f.boomed = true; f.end = f.t + 35;
    f.flash = 0.6;
    // aspetto carbonizzato
    const o = f.obj;
    if (f.kind === 'car' || f.kind === 'spot') o.colour = -1;
    if ((f.kind === 'static' && o.model) || f.kind === 'player' || f.kind === 'police') this.char(f.kind === 'player' ? G.carModel : o.model);
    if (f.kind === 'police') { o.v.dmgPower = 0; o.wreck = true; }
    if (f.kind === 'static') { o.charred = true; o.driver = false; }
    if (f.kind === 'player') { G.vehicle.dmgPower = 0; G.vehicle.burnt = true; G.toast && G.toast('💥 La tua auto è esplosa — R per farla riparare', 3500); }
    this.blast(x, y, z, { skip: o });
  }
  // esplosione in un punto (auto che salta, razzo del caccia: src/rockets.js): vampata, fumo, rottami,
  // botta e danni entro R metri (piu' vicino piu' forte), a pedoni, agenti, animali, auto, volanti,
  // giocatore e amici. size ingrandisce le particelle (visto dall'alto un razzo deve farsi notare).
  // Restituisce quanti ne ha presi
  blast(x, y, z, { R = 6, size = 1, skip = null, friends = false, power = 1 } = {}) {
    const G = this.G, t = this.t, S = size;
    for (let k = 0; k < 70; k++) { const a = Math.random() * 6.283, e = Math.random() * 1.2, s = rnd(4, 11) * S; this.smoke.emit(t, x, y + 0.9, z, Math.cos(a) * Math.cos(e) * s, Math.sin(e) * s * 0.8 + 1, Math.sin(a) * Math.cos(e) * s, rnd(0.45, 0.9), rnd(1.2, 2.6) * S, 2); }
    for (let k = 0; k < 40; k++) { const a = Math.random() * 6.283; this.sparks.emit(t, x, y + 1, z, Math.cos(a) * rnd(3, 9) * S, rnd(4, 12) * S, Math.sin(a) * rnd(3, 9) * S, rnd(0.8, 1.8), rnd(0.12, 0.25) * S, 0); }
    for (let k = 0; k < 34; k++) { const a = Math.random() * 6.283; this.smoke.emit(t + rnd(0, 0.4), x + rnd(-1, 1) * S, y + 1, z + rnd(-1, 1) * S, Math.cos(a) * rnd(1, 3.5) * S, rnd(1.5, 4) * S, Math.sin(a) * rnd(1, 3.5) * S, rnd(3, 6), rnd(1.8, 3.4) * S, 1); }
    if (G.crash && G.crash.debris) G.crash.debris.spawn(x, y + 0.8, z, 0, 0, 16, 0x262422, true);
    const cam = G.camera.position, dc = Math.hypot(cam.x - x, cam.y - y, cam.z - z);
    G.shake = Math.max(G.shake || 0, 0.9 * Math.max(0, 1 - dc / (45 * S)));
    if (G.audio) { if (G.audio.crash) G.audio.crash(1, 1, dc * 0.5); if (G.audio.gunShot) G.audio.gunShot('shotgun', 1.8 / (1 + dc / 40)); }
    this.boom = { x, y, z, k: 0.6 };      // lampo di luce (update)
    let hits = 0;
    const o = skip;
    const hurt = (px, pz, py = y) => Math.abs(py - y) > R ? 0 : Math.max(0, 1 - Math.hypot(px - x, pz - z) / R);
    if (G.peds) for (const p of G.peds.peds) if (p.alive && !p.rag && hurt(p.x, p.z, p.y) > 0) { hits++; G.peds.shoot && G.peds.shoot(p, p.x - x, p.z - z, 200, false); }
    if (G.copFire) for (const a of G.copFire.officers) if (a.alive && hurt(a.x, a.z, a.y) > 0) { hits++; G.copFire.hitOfficer(a, 200); }
    if (G.fauna) for (const a of G.fauna.list) if (a.alive && hurt(a.x, a.z, a.y) > 0) { hits++; G.fauna.hit(a, { x: a.x - x, z: a.z - z }); }
    const T = G.traffic, CR = G.crash;
    if (T) {
      for (const c of T.cars.slice()) {
        const k = hurt(c.x, c.z, c.y); if (k <= 0 || c === o) continue;
        hits++;
        const l = Math.hypot(c.x - x, c.z - z) || 1, push = 6 * k;
        const w = CR ? CR.wreckTraffic(c, (c.x - x) / l * push, (c.z - z) / l * push, (Math.random() - 0.5) * 2 * k) : null;
        const t2 = w || c; t2.hp = (c.hp === undefined ? 100 : c.hp) - 90 * k * power;
        if (t2.hp <= 0) this.ignite(t2, w ? 'static' : 'car');
      }
      for (const q of T.statics.slice()) {
        const k = hurt(q.x, q.z, q.model ? q.model.root.position.y : q.y); if (k <= 0 || q === o || !q.model) continue;
        hits++;
        q.hp = (q.hp === undefined ? 100 : q.hp) - 90 * k * power;
        if (q.hp <= 0) this.ignite(q, 'static');
      }
    }
    // volanti (solo per i razzi: l'esplosione di un'auto non le tocca, come prima)
    if (friends && G.police) for (const c of G.police.cars.slice()) {
      const k = hurt(c.v.x, c.v.z, c.v.y); if (k <= 0 || c === o || c.burning) continue;
      hits++;
      c.hp = (c.hp === undefined ? 100 : c.hp) - 70 * k * power;
      if (c.hp <= 0) this.ignite(c, 'police');
    }
    const pl = G.foot.on ? G.foot : G.vehicle, kp = hurt(pl.x, pl.z, pl.y);
    if (kp > 0 && G.copFire && pl !== skip) G.copFire.hurtPlayer((G.foot.on ? 70 : 30) * kp, new THREE.Vector3(pl.x - x, 0.5, pl.z - z).normalize(), new THREE.Vector3(pl.x, (pl.y || y) + 1, pl.z));
    // amici (gioco con gli amici): il danno lo applica chi viene preso (src/multi.js)
    if (friends && G.multi && G.multi.on) for (const P of G.multi.peers.values()) {
      if (!P.vis || P.x === undefined) continue;
      const foot = P.foot && !P.riding, k = foot ? hurt(P.px, P.pz, P.py) : hurt(P.x, P.z, P.y);
      if (k <= 0 || (!foot && P.kind === 2)) continue;
      hits++;
      const dx = (foot ? P.px : P.x) - x, dz = (foot ? P.pz : P.z) - z, l = Math.hypot(dx, dz) || 1;
      G.multi.shotFriend(P, foot, (foot ? 70 : 35) * k, { x: dx / l, z: dz / l });
    }
    if (G.police && G.police.crime) G.police.crime('shots', x, z);
    return hits;
  }
  char(model) {
    if (!model) return;
    model.root.traverse((m) => {
      if (!m.isMesh || !m.material) return;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      if (!m.userData.preChar) m.userData.preChar = m.material;
      m.material = mats.map((q) => { const c = q.clone(); if (c.color) c.color.multiplyScalar(0.14); if (c.emissive) c.emissive.setScalar(0); if (c.map && c.color) c.color.setScalar(0.12); return c; });
      if (m.material.length === 1) m.material = m.material[0];
    });
  }

  // dal carrozziere: materiali originali
  unchar(model) {
    if (model) model.root.traverse((m) => { if (m.userData.preChar) { m.material = m.userData.preChar; delete m.userData.preChar; } });
  }

  update(dt) {
    const G = this.G;
    this.t += dt; this.U.uTime.value = this.t;
    // di notte un po' meno: sopra la soglia del bagliore la fiamma grande diventava una macchia bianca
    this.U.uGain.value = (1.1 - 0.45 * (G.sky ? G.sky.night : 0)) / Math.max(1, G.look ? G.look.exposure : 1.2);
    if (!this.fires.length && !this.scorch.length && !(this.boom && this.boom.k > 0)) { this.flames.count = 0; for (const l of this.lights) l.intensity = 0; this.sparks.flush(); this.smoke.flush(); return; }
    const cam = G.camera.position, t = this.t, M = new THREE.Matrix4(), A = this.flames.geometry.attributes.aFire;
    let n = 0;
    const put = (x, y, z, w, h, seed, k) => {
      if (n >= 96) return;
      M.makeScale(w, h, 1).setPosition(x, y, z); this.flames.setMatrixAt(n, M); A.setXY(n, seed, k); n++;
    };
    const near = [];
    for (const f of this.fires.slice()) {
      f.t += dt;
      if (f.t < 0) continue;                     // la vegetazione prende fuoco con un po' di ritardo
      // auto parcheggiata presa dal giocatore, relitto tolto dal mondo: il fuoco finisce li'
      if ((f.kind === 'spot' && f.obj.taken) || (f.kind === 'static' && G.traffic && !G.traffic.statics.includes(f.obj)) || (f.kind === 'player' && !f.obj.burning) || (f.kind === 'car' && G.traffic && !G.traffic.cars.includes(f.obj)) || (f.kind === 'police' && G.police && !G.police.cars.includes(f.obj))) { f.end = Math.min(f.end, f.t); }
      if (f.t > f.end) { this.fires.splice(this.fires.indexOf(f), 1); this.addScorch(f); continue; }
      const [x, y, z, h] = this.posOf(f);
      if (Math.hypot(x - cam.x, z - cam.z) > 400) continue;
      if (f.kind === 'veg') {
        const k = Math.min(1, f.t / 2) * Math.min(1, (f.end - f.t) / 4);
        // sull'albero la fiamma sta sul lato della chioma rivolto alla telecamera (dentro, la chioma la taglierebbe)
        const dc = Math.hypot(cam.x - x, cam.z - z) || 1, off = f.ground ? 0 : Math.min(f.w * 0.55, dc * 0.5);
        const ox = x + (cam.x - x) / dc * off, oz = z + (cam.z - z) / dc * off, oy = y - (f.ground ? 0 : f.hgt * 0.35);
        if (f.ground) put(ox, oy, oz, f.w * k, f.hgt * (0.7 + k * 0.6), f.seed, 0.9 + k * 0.5);
        else {     // chioma: due lingue di fuoco affiancate, sfalsate in altezza
          const sx = -(cam.z - z) / dc * f.w * 0.24, sz = (cam.x - x) / dc * f.w * 0.24;
          put(ox + sx, oy, oz + sz, f.w * 0.68 * k, f.hgt * (0.7 + k * 0.6), f.seed, 0.9 + k * 0.5);
          put(ox - sx, oy + f.hgt * 0.12, oz - sz, f.w * 0.6 * k, f.hgt * (0.55 + k * 0.5), f.seed + 0.37, 0.9 + k * 0.5);
        }
        if (Math.random() < dt * 6 * k) this.sparks.emit(t, x + rnd(-0.5, 0.5), y + f.hgt * 0.5, z + rnd(-0.5, 0.5), rnd(-0.6, 0.6), rnd(1, 2.5), rnd(-0.6, 0.6), rnd(0.8, 1.6), rnd(0.08, 0.16), 0);
        if (Math.random() < dt * 3 * k) this.smoke.emit(t, x, y + f.hgt, z, rnd(-0.3, 0.3), rnd(1, 2), rnd(-0.3, 0.3), rnd(3, 5), rnd(1, 2), 1);
        near.push([Math.hypot(x - cam.x, z - cam.z), x, y + f.hgt * 0.6 + 0.4, z, k, 9, 0.6]);
        continue;
      }
      // auto: dal vano motore all'abitacolo, poi tutta l'auto dopo l'esplosione, poi si spegne piano
      if (!f.boomed && f.t > f.boomAt) this.explode(f);
      const fx = Math.sin(h), fz = Math.cos(h), grow = f.boomed ? Math.max(0.25, 1 - (f.t - f.boomAt) / 35) : Math.min(1, 0.35 + f.t / f.boomAt);
      const pts = f.boomed ? [1.2, 0, -1.2] : f.t > f.boomAt * 0.5 ? [1.4, 0.2] : [1.5];
      pts.forEach((o, i) => put(x + fx * o, y + 0.55, z + fz * o, 1.5 * grow + 0.3, (1.1 + (f.boomed ? 1.6 : 0.8)) * grow + 0.4, f.seed + i * 0.31, 1.0 + grow * 0.4));
      if (Math.random() < dt * 14 * grow) this.sparks.emit(t, x + fx * 1.3 + rnd(-0.5, 0.5), y + 1.1, z + fz * 1.3 + rnd(-0.5, 0.5), rnd(-0.8, 0.8), rnd(1.5, 3.5), rnd(-0.8, 0.8), rnd(0.7, 1.4), rnd(0.08, 0.18), 0);
      if (Math.random() < dt * 7 * grow) this.smoke.emit(t, x + fx * rnd(-1, 1.4), y + 1.6, z + fz * rnd(-1, 1.4), rnd(-0.4, 0.4), rnd(1.2, 2.4), rnd(-0.4, 0.4), rnd(4, 7), rnd(1.4, 2.6), 1);
      // chi e' troppo vicino si scotta
      if (G.foot.on && G.copFire && Math.hypot(G.foot.x - x, G.foot.z - z) < 2.2 && Math.random() < dt * 3) G.copFire.hurtPlayer(4, new THREE.Vector3(G.foot.x - x, 0.3, G.foot.z - z).normalize(), new THREE.Vector3(G.foot.x, G.foot.y + 1, G.foot.z));
      if (f.flash > 0) f.flash -= dt;
      near.push([Math.hypot(x - cam.x, z - cam.z), x, y + 1.6, z, grow, 15, 1, f.flash > 0 ? f.flash / 0.6 : 0]);
    }
    this.flames.count = n; this.flames.instanceMatrix.needsUpdate = true; A.needsUpdate = true;
    this.sparks.flush(); this.smoke.flush();
    const B = this.boom;
    if (B && B.k > 0) { near.push([Math.hypot(B.x - cam.x, B.z - cam.z), B.x, B.y + 1.6, B.z, 0, 15, 1, B.k / 0.6]); B.k -= dt; }
    // luci: i due fuochi piu' vicini, tremolanti
    near.sort((a, b) => a[0] - b[0]);
    const night = G.sky ? G.sky.night : 0;
    this.lights.forEach((l, i) => {
      const q = near[i];
      if (!q) { l.intensity = 0; return; }
      // raggio della luce (dicembre 2026): con il calo fisico (inverso del quadrato) un'auto in fiamme
      // illumina bene fino a 6-8 m e si spegne del tutto a 15 m; la vegetazione a 9 m; il botto a 30 m
      const fl = q[7] || 0;
      l.position.set(q[1], q[2], q[3]);
      l.distance = fl > 0 ? 30 : q[5];
      l.intensity = ((8 + 14 * night) * q[4] * q[6] * (0.82 + 0.18 * Math.sin(t * 23 + i * 2) * Math.sin(t * 7.3 + i)) + fl * (60 + 90 * night));
    });
    // macchie bruciate: svaniscono dopo un minuto
    for (const s of this.scorch.slice()) { s.t -= dt; s.m.material.opacity = Math.min(0.75, s.t / 10); if (s.t <= 0) { G.scene.remove(s.m); this.scorch.splice(this.scorch.indexOf(s), 1); } }
  }
  // macchia bruciata in un punto qualsiasi (razzi a terra)
  scorchAt(x, z, r) { this.addScorch({ kind: 'veg', p: [x, 0, z, 0], w: r / 0.6 }); }
  addScorch(f) {
    const [x, , z] = this.posOf(f), T = this.G.terrain;
    const m = new THREE.Mesh(this.scorchGeo, this.scorchMat.clone());
    const r = f.kind === 'veg' ? f.w * 0.6 : 2.6;
    m.scale.setScalar(r); m.position.set(x, this.G.roads.surfaceAt(x, z, T.height(x, z) + 1).h + 0.04, z);
    this.G.scene.add(m);
    this.scorch.push({ m, t: 60 });
    if (this.scorch.length > 24) { const s = this.scorch.shift(); this.G.scene.remove(s.m); }
  }
}
