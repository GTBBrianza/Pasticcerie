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
export function makeOfficer(k = 1) {
  if (!lib) return null;
  const P = makePerson(k, 31 + k * 7);
  P.root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (/skin|hair/i.test(m.name)) continue;
      const c = m.color, l = (c.r + c.g + c.b) / 3;
      m.color.setRGB(0.05 + l * 0.05, 0.08 + l * 0.06, 0.2 + l * 0.12);     // divisa blu notte
    }
  });
  const C = lib.clips, m = P.mixer;
  for (const a of Object.values(P.act)) a.setEffectiveWeight(0);
  P.act.Idle.setEffectiveWeight(1);
  const aim = m.clipAction(upperClip(C.Shoot_OneHanded)); aim.play(); aim.paused = true; aim.time = C.Shoot_OneHanded.duration * 0.42; aim.setEffectiveWeight(1);
  const legs = m.clipAction(lowerClip(C.Idle)); legs.play(); legs.setEffectiveWeight(1);
  P.act.Idle.setEffectiveWeight(0);
  for (const n of ['Death', 'RecieveHit']) if (P.act[n]) { P.act[n].setLoop(THREE.LoopOnce, 1); P.act[n].clampWhenFinished = true; }
  P.aim = aim; P.legs = legs;
  P.hand = P.root.getObjectByName('FistR') || P.root.getObjectByName('LowerArmR');
  return P;
}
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
    P.mixer.update(dt);
    // mira in su o in giu': il busto si piega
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
      for (let i = 0; i < n; i++) { const P = makePerson(i * 5 + 3, i + 11); P.root.visible = false; P.ped = -1; scene.add(P.root); this.pool.push(P); }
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
      P.mixer.update(dt);
      hide(P.ped);
    }
  }
}
