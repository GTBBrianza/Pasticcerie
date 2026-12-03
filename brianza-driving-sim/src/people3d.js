// Personaggi dello stile "Stilizzato": "Ultimate Animated Character Pack" di Quaternius (CC0,
// tools/import-people.mjs, data/char/people.js). 16 persone vestite (casual, completo, operai, cuochi,
// medici, anziani eleganti), stesso scheletro e stesse animazioni (Idle, Walk, Run, Jump, Roll,
// Shoot_OneHanded...). Si usano per:
//  - il giocatore a piedi (StylePlayer: stessa interfaccia di PlayerModel, src/player3d.js);
//  - i pedoni vicini (StyleCrowd: fino a 24 persone animate entro ~60 m al posto delle figure
//    semplici; piu' in la' restano quelle, leggere, di src/vendor/city/figure.js).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { loadData } from './data.js';

const SKIN = [0xf2d0b1, 0xe9bf98, 0xd9a577, 0xbf8456, 0x93603d, 0x6a432b];
const HAIR = [0x2a1d16, 0x4a3323, 0x7a5432, 0xc99a55, 0x1c1a19, 0x8e8b86, 0xb5562f];
const UPPER = /^(Abdomen|Torso|Neck|Head|Shoulder|UpperArm|LowerArm|Fist)/;
const HEIGHT = 1.78;          // altezza in metri (testa grande: proporzioni da cartone)

let lib = null, loading = null;
export function loadPeople() {
  if (!loading) loading = (async () => {
    const parts = await loadData('char_people', 'data/char/people.js');
    const H = parts[0], L = new GLTFLoader(), models = [];
    let clips = [];
    for (let k = 0; k < H.names.length; k++) {
      const g = await L.parseAsync(parts[1 + k], '');
      if (k === 0) clips = g.animations;
      const root = g.scene;
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      root.userData.scale = HEIGHT / Math.max(0.5, box.max.y - box.min.y);
      root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
      models.push({ name: H.names[k], root });
    }
    lib = { models, clips: Object.fromEntries(clips.map((c) => [c.name, c])) };
    return lib;
  })().catch((e) => { console.warn('personaggi stilizzati non caricati', e); return null; });
  return loading;
}

// una persona: copia del modello k con il suo mixer e i colori di pelle e capelli
function makePerson(k, seed) {
  const M = lib.models[k % lib.models.length];
  const root = skClone(M.root);
  const s = M.root.userData.scale;
  root.scale.setScalar(s);
  const pick = (a, n) => a[Math.floor(((seed * 9301 + n * 49297) % 233280) / 233280 * a.length)];
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (/skin/i.test(m.name)) m.color.setHex(pick(SKIN, 1));
      else if (/hair/i.test(m.name)) m.color.setHex(pick(HAIR, 2));
      else { const c = m.color, l = Math.max(c.r, c.g, c.b); if (l > 0 && l < 0.25) c.multiplyScalar(Math.min(2.2, 0.25 / l)); }   // vestiti scuri un po' piu' vivi
    }
  });
  const mixer = new THREE.AnimationMixer(root);
  const act = {};
  for (const n of Object.keys(lib.clips)) { const a = mixer.clipAction(lib.clips[n]); a.enabled = true; a.setEffectiveWeight(0); a.play(); act[n] = a; }
  return { root, mixer, act, k };
}
const upperClip = (c) => new THREE.AnimationClip(c.name + '_up', c.duration, c.tracks.filter((t) => UPPER.test(t.name.split('.')[0])));
const lowerClip = (c) => new THREE.AnimationClip(c.name + '_low', c.duration, c.tracks.filter((t) => !UPPER.test(t.name.split('.')[0])));

// pesi della locomozione: fermo / camminata (1,4 m/s) / corsa (oltre 3 m/s, piu' veloce scattando)
function locoWeights(sp) {
  if (sp < 0.15) return { Idle: 1, Walk: 0, Run: 0 };
  if (sp < 2.2) { const k = Math.min(1, (sp - 0.15) / 0.8); return { Idle: 1 - k, Walk: k, Run: 0 }; }
  const k = Math.min(1, (sp - 2.2) / 1.4); return { Idle: 0, Walk: 1 - k, Run: k };
}

// agente di polizia (src/copfire.js): una persona con la divisa blu scuro, la pistola in mano, posa di mira
// (busto dallo sparo, gambe ferme), e le clip per lo sparo, il colpo ricevuto e la caduta
// suit: abito nero (equipaggio del SUV Patrol); altrimenti divisa blu notte
function dress(P, suit) {
  P.root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (/skin|hair/i.test(m.name)) continue;
      const c = m.color, l = (c.r + c.g + c.b) / 3;
      if (suit) m.color.setRGB(0.025 + l * 0.04, 0.025 + l * 0.04, 0.03 + l * 0.045);   // abito nero
      else m.color.setRGB(0.05 + l * 0.05, 0.08 + l * 0.06, 0.2 + l * 0.12);          // divisa blu notte
    }
  });
}
// ragazza a bordo strada (src/escort.js): un modello femminile vestito, abiti in un colore acceso
export function makeWoman(seed = 1, color = 0xd4148a) {
  if (!lib) return null;
  const fem = lib.models.map((m, i) => (/female/i.test(m.name) && !/doctor|suit|old/i.test(m.name) ? i : -1)).filter((i) => i >= 0);
  if (!fem.length) return null;
  const P = makePerson(fem[seed % fem.length], 17 + seed * 13);
  const tint = new THREE.Color(color);
  P.root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (/skin|hair|eye|shoe/i.test(m.name)) continue;
      const l = (m.color.r + m.color.g + m.color.b) / 3;
      m.color.copy(tint).multiplyScalar(0.55 + l * 0.6);
    }
  });
  for (const a of Object.values(P.act)) a.setEffectiveWeight(0);
  P.act.Idle.setEffectiveWeight(1);
  return P;
}

export function makeOfficer(k = 1, suit = false) {
  if (!lib) return null;
  const P = makePerson(k, 31 + k * 7);
  dress(P, suit);
  const C = lib.clips, m = P.mixer;
  for (const a of Object.values(P.act)) a.setEffectiveWeight(0);
  P.act.Idle.setEffectiveWeight(1);
  const aim = m.clipAction(upperClip(C.Shoot_OneHanded)); aim.play(); aim.paused = true; aim.time = C.Shoot_OneHanded.duration * 0.42; aim.setEffectiveWeight(1);
  const legs = m.clipAction(lowerClip(C.Idle)); legs.play(); legs.setEffectiveWeight(1);
  const run = m.clipAction(lowerClip(C.Run)); run.play(); run.setEffectiveWeight(0);       // corsa (inseguimento a piedi)
  P.act.Idle.setEffectiveWeight(0);
  P.run = run;
  for (const n of ['Death', 'RecieveHit']) if (P.act[n]) { P.act[n].setLoop(THREE.LoopOnce, 1); P.act[n].clampWhenFinished = true; }
  P.aim = aim; P.legs = legs;
  P.hand = P.root.getObjectByName('FistR') || P.root.getObjectByName('LowerArmR');
  return P;
}
// lo stesso agente seduto al volante (o accanto). Le animazioni non hanno una posa seduta: si parte da
// Idle e si girano le ossa (cosce in avanti, stinchi giu', braccia verso il volante)
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _bq = new THREE.Quaternion();
function aimBone(bone, child, dir) {
  if (!bone || !child) return;
  bone.updateWorldMatrix(true, true);
  bone.getWorldPosition(_a); child.getWorldPosition(_b);
  const cur = _b.sub(_a).normalize();
  _q.setFromUnitVectors(cur, dir.clone().normalize());
  bone.parent.getWorldQuaternion(_pq); bone.getWorldQuaternion(_bq);
  bone.quaternion.copy(_pq.invert().multiply(_q).multiply(_bq));
  bone.updateWorldMatrix(false, true);
}
export function makeSeated(k = 1, suit = false) {
  if (!lib) return null;
  const P = makePerson(k, 31 + k * 7);
  dress(P, suit);
  for (const a of Object.values(P.act)) a.setEffectiveWeight(0);
  P.act.Idle.setEffectiveWeight(1); P.act.Idle.time = 0; P.act.Idle.paused = true;
  P.mixer.update(0);
  const R = P.root, B = (n) => R.getObjectByName(n);
  R.updateMatrixWorld(true);
  // direzioni nel sistema del modello (guarda verso +Z), portate nel mondo dalla rotazione della radice
  const rq = R.getWorldQuaternion(new THREE.Quaternion()), d = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(rq);
  for (const sd of ['L', 'R']) {
    const sx = sd === 'L' ? 1 : -1;
    aimBone(B('UpperLeg' + sd), B('LowerLeg' + sd), d(sx * 0.12, -0.12, 1));        // cosce avanti
    aimBone(B('LowerLeg' + sd), B('Foot' + sd), d(0, -1, 0.25));                     // stinchi giu'
    aimBone(B('UpperArm' + sd), B('LowerArm' + sd), d(sx * 0.15, -0.55, 0.8));       // braccia avanti
    aimBone(B('LowerArm' + sd), B('Fist' + sd), d(-sx * 0.25, 0.15, 1));             // mani al volante
  }
  R.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  P.seatBones = { head: B('Head'), hips: B('Hips') };
  return P;
}
export function clipNames() { return lib ? Object.keys(lib.clips) : []; }
export function peopleReady() { return !!lib; }

// ------------------------------------------------------------------ giocatore
export class StylePlayer {
  constructor(G, k = 0) {
    this.G = G; this.ready = false; this.hand = new THREE.Vector3(); this.k = k;
    loadPeople().then((L) => { if (L) this.init(); });
  }
  init() {
    const P = makePerson(this.k, 7);
    this.P = P; this.root = P.root; this.root.visible = false;
    this.G.scene.add(this.root);
    this.handBone = this.root.getObjectByName('FistR') || this.root.getObjectByName('Fist.R') || this.root.getObjectByName('LowerArmR');
    this.torso = this.root.getObjectByName('Torso');
    this.torsoRest = this.torso ? this.torso.quaternion.clone() : null;      // posa di riposo del busto
    // armato: gambe dalla locomozione, busto dalla posa dello sparo (tenuta a meta' gesto)
    const m = P.mixer, C = lib.clips;
    this.low = {}; for (const n of ['Idle', 'Walk', 'Run']) { const a = m.clipAction(lowerClip(C[n])); a.play(); a.setEffectiveWeight(0); this.low[n] = a; }
    this.aimPose = m.clipAction(upperClip(C.Shoot_OneHanded)); this.aimPose.play(); this.aimPose.paused = true; this.aimPose.time = C.Shoot_OneHanded.duration * 0.42; this.aimPose.setEffectiveWeight(0);
    this.shoot = m.clipAction(upperClip(C.Shoot_OneHanded)); this.shoot.setLoop(THREE.LoopOnce, 1); this.shoot.clampWhenFinished = true; this.shoot.setEffectiveWeight(0);
    for (const n of ['Jump', 'Roll']) { const a = P.act[n]; a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    this.S = { air: false, rolling: false, shotT: 0, jumpT: 0 };
    this.ready = true;
  }
  setCharacter(k) { if (!this.ready || k === this.k) return; this.G.scene.remove(this.root); this.k = k; this.init(); }

  update(dt, st) {
    if (!this.ready) return false;
    const R = this.root, P = this.P, A = P.act, S = this.S;
    R.visible = st.on;
    if (!st.on) return true;
    // accovacciato: niente animazione apposta, il corpo si abbassa un po'
    R.position.set(st.x, st.y - (st.sneak && !st.air ? 0.22 : 0), st.z);
    R.rotation.set(0, st.h + (st.roll > 0 && st.rollSide ? st.rollSide * Math.PI / 2 : 0), 0);
    const sp = Math.abs(st.speed), w = locoWeights(sp * (st.sneak ? 0.6 : 1));
    if (st.air && !S.air) { A.Jump.reset().play(); A.Jump.timeScale = 1.25; S.jumpT = 0; }
    S.air = st.air; S.jumpT += dt;
    const airK = st.air ? 1 : 0;
    if (st.roll > 0 && !S.rolling) { A.Roll.reset().play(); A.Roll.timeScale = A.Roll.getClip().duration / 0.75; }
    S.rolling = st.roll > 0;
    const rollK = S.rolling ? 1 : 0, keep = (1 - airK) * (1 - rollK), armed = !!st.armed;
    const ts = { Idle: 1, Walk: Math.max(0.5, sp / 1.45), Run: Math.max(0.6, sp / 4.2) };
    for (const n of ['Idle', 'Walk', 'Run']) {
      A[n].setEffectiveWeight(armed ? 0 : w[n] * keep); A[n].timeScale = ts[n] * (st.speed < 0 ? -1 : 1);
      this.low[n].setEffectiveWeight(armed ? w[n] * keep : 0); this.low[n].timeScale = A[n].timeScale;
    }
    A.Jump.setEffectiveWeight(airK * (1 - rollK)); A.Roll.setEffectiveWeight(rollK);
    if (st.shot) { this.shoot.reset().play(); this.shoot.timeScale = 2; S.shotT = 0.3; }
    if (S.shotT > 0) S.shotT -= dt;
    const shotK = armed && S.shotT > 0 ? 1 : 0;
    this.aimPose.setEffectiveWeight(armed ? (1 - shotK) * (1 - rollK) : 0);
    this.shoot.setEffectiveWeight(shotK * (1 - rollK));
    // il busto torna in posa prima delle animazioni: con l'arma in mano nessuna animazione attiva lo
    // muove (gambe e posa di mira non hanno quell'osso), e la piega della mira qui sotto si sommava
    // fotogramma dopo fotogramma: mirando il personaggio si chiudeva a libro, testa sui piedi
    if (this.torso && this.torsoRest) this.torso.quaternion.copy(this.torsoRest);
    P.mixer.update(dt);
    // mira in su o in giu': il busto si piega (una volta sola per fotogramma)
    if (this.torso && armed) this.torso.rotation.x -= Math.max(-0.7, Math.min(0.7, st.aimPitch || 0)) * 0.8;
    R.updateMatrixWorld(true);
    if (this.handBone) this.handBone.getWorldPosition(this.hand);
    return true;
  }
}

// ------------------------------------------------------------------ pedoni vicini
export class StyleCrowd {
  constructor(scene, n = 24, radius = 60) {
    this.scene = scene; this.n = n; this.radius = radius; this.pool = []; this.ready = false;
    loadPeople().then((L) => {
      if (!L) return;
      for (let i = 0; i < n; i++) {
        const P = makePerson(i * 5 + 3, i + 11); P.root.visible = false; P.ped = -1; scene.add(P.root); this.pool.push(P);
        // gesti di chi sta fermo (solo il busto): saluto/esultanza, un colpo di braccia mentre parla
        P.gest = ['Victory', 'Punch'].filter((c) => L.clips[c]).map((c) => { const a = P.mixer.clipAction(upperClip(L.clips[c])); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = false; a.setEffectiveWeight(0); return a; });
        P.still = 0; P.gT = 2 + Math.random() * 8;
      }
      this.ready = true;
    });
  }
  // peds: i pedoni (x, y, z, h, alive, rag); hide(i): nasconde la figura semplice dell'indice i
  sync(dt, peds, cx, cz, skip, hide) {
    if (!this.ready) return;
    const near = [];
    for (let i = 0; i < peds.length; i++) {
      const p = peds[i];
      if (!p.alive || p.rag || i === skip) continue;
      const d = Math.hypot(p.x - cx, p.z - cz);
      if (d < this.radius) near.push([d, i]);
    }
    near.sort((a, b) => a[0] - b[0]);
    const want = new Set(near.slice(0, this.n).map((x) => x[1]));
    // chi esce dal gruppo libera la sua persona; chi entra ne prende una libera
    for (const P of this.pool) if (P.ped >= 0 && !want.has(P.ped)) { P.ped = -1; P.root.visible = false; }
    const used = new Set(this.pool.filter((P) => P.ped >= 0).map((P) => P.ped));
    for (const i of want) if (!used.has(i)) { const P = this.pool.find((q) => q.ped < 0); if (!P) break; P.ped = i; P.px = null; for (const a of Object.values(P.act)) a.time = Math.random() * a.getClip().duration; }
    for (const P of this.pool) {
      if (P.ped < 0) continue;
      const p = peds[P.ped];
      const sp = P.px === null ? 1.3 : Math.hypot(p.x - P.px, p.z - P.pz) / Math.max(1e-3, dt);
      P.sp = P.px === null ? sp : P.sp + (Math.min(6, sp) - P.sp) * Math.min(1, dt * 4);
      P.px = p.x; P.pz = p.z;
      const h = p.fdx !== undefined ? Math.atan2(p.fdx, p.fdz) : p.h;
      P.root.position.set(p.x, p.y, p.z); P.root.rotation.set(0, h, 0); P.root.visible = true;
      const w = locoWeights(P.sp);
      for (const n of ['Idle', 'Walk', 'Run']) P.act[n].setEffectiveWeight(w[n]);
      P.act.Walk.timeScale = Math.max(0.5, P.sp / 1.45); P.act.Run.timeScale = Math.max(0.6, P.sp / 4.2);
      // fermi da un po': ogni 5-14 s un gesto (busto), che sfuma dentro e fuori
      P.still = P.sp < 0.3 ? P.still + dt : 0;
      if (P.gest && P.gest.length) {
        if (P.still > 1.5 && (P.gT -= dt) <= 0) {
          P.gT = 5 + Math.random() * 9;
          const g = P.gest[Math.random() < 0.7 ? 0 : P.gest.length - 1];
          g.reset(); g.timeScale = 0.8 + Math.random() * 0.3; g.play(); P.gA = g;
        }
        for (const g of P.gest) {
          const on = g === P.gA && g.isRunning() && P.still > 0, d = g.getClip().duration, t = g.time;
          g.setEffectiveWeight(on ? Math.min(1, t / 0.25, (d - t) / 0.3) * 0.85 : 0);
        }
      }
      P.mixer.update(dt);
      hide(P.ped);
    }
  }
}
