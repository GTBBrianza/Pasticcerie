// La polizia spara (da 3 stelle), come in GTA:
//  - dalle volanti in corsa: l'agente spara dal finestrino quando ti vede entro ~60 m;
//  - a piedi: quando una volante si ferma vicino a te (entro ~45 m) scendono gli agenti (uno, due dal SUV
//    Patrol), in divisa blu, e sparano in piedi accanto all'auto; tornano a bordo quando l'auto riparte.
// I colpi seguono la linea di tiro vera: muri, auto e alberi riparano (src/weapons.js, trace). La mira
// sbaglia di piu' da lontano e se ti muovi veloce. Gli agenti si possono colpire (cadono).
// Salute del giocatore: 100; i colpi a piedi tolgono 5-8, in auto la carrozzeria ne ferma una parte.
// Dopo 7 s senza colpi la salute torna su piano. A zero: "Ricoverato" (ricompari lontano, perdi il
// 10% dei soldi, le stelle si azzerano).
import * as THREE from 'three';
import { makeOfficer, peopleReady, loadPeople } from './people3d.js';
import { gunModel, rayCyl } from './weapons.js';

const rand = (a, b) => a + Math.random() * (b - a);

export class CopFire {
  constructor(G) {
    this.G = G; this.officers = []; this.hp = 100; this.lastHit = -99; this.t = 0;
    this.flashes = [];
    loadPeople();
    this.hud();
  }
  hud() {
    const css = document.createElement('style');
    css.textContent = `#hpbar{position:absolute;left:50%;bottom:118px;transform:translateX(-50%);width:220px;height:9px;border-radius:5px;background:rgba(0,0,0,.45);overflow:hidden;transition:opacity .4s;pointer-events:none}
      #hpbar i{display:block;height:100%;width:100%;background:linear-gradient(90deg,#3fd16a,#7be08f);transition:width .15s}
      #hpbar.low i{background:linear-gradient(90deg,#e0413a,#ff7a62)}
      #hurt{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .25s;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 45%,rgba(190,0,0,.55) 100%)}`;
    document.head.appendChild(css);
    this.bar = document.createElement('div'); this.bar.id = 'hpbar'; this.bar.innerHTML = '<i></i>'; this.bar.style.opacity = 0;
    this.hurt = document.createElement('div'); this.hurt.id = 'hurt';
    document.body.append(this.hurt, this.bar);
  }
  // un lampo alla bocca dell'arma (sprite additivo, riusa la texture delle armi del giocatore)
  flash(p) {
    const W = this.G.weapons;
    if (!W || !W.flash) return;
    let f = this.flashes.find((q) => q.t <= 0);
    if (!f) { if (this.flashes.length > 8) return; f = { s: new THREE.Sprite(W.flash.material), t: 0 }; f.s.renderOrder = 5; this.G.scene.add(f.s); this.flashes.push(f); }
    f.s.position.copy(p); f.s.scale.setScalar(rand(0.3, 0.45)); f.s.visible = true; f.t = 0.05;
  }
  target() {
    const G = this.G, f = G.foot, v = G.vehicle;
    return f.on ? { x: f.x, y: f.y, z: f.z, h: 1.2, foot: true, speed: Math.abs(f.u || 0) } : { x: v.x, y: v.y, z: v.z, h: 0.9, foot: false, speed: Math.abs(v.u) };
  }
  // uno sparo da o verso il giocatore
  shoot(o, shooterSpeed) {
    const G = this.G, W = G.weapons, T = this.target();
    if (!W) return;
    const tp = new THREE.Vector3(T.x, T.y + T.h, T.z), d = tp.clone().sub(o), dist = d.length();
    d.normalize();
    // mira: sbaglia di piu' da lontano, se il bersaglio corre e se chi spara e' in movimento
    const sig = 0.035 + dist * 0.0012 + Math.min(40, T.speed) * 0.0018 + shooterSpeed * 0.002;
    d.x += rand(-1, 1) * sig; d.y += rand(-1, 1) * sig * 0.6; d.z += rand(-1, 1) * sig; d.normalize();
    const h = W.trace(o, d, 1.6, dist + 25);
    // il giocatore a piedi: cilindro (non e' tra i pedoni che trace guarda)
    let tPl = null;
    if (T.foot) tPl = rayCyl(o, d, T.x, T.y, T.z, 0.34, 1.8);
    const hitPlayer = T.foot ? tPl !== null && (!h || tPl < h.t) : !!(h && h.kind === 'parked' && h.obj === G.vehicle);
    const end = hitPlayer && T.foot ? o.clone().addScaledVector(d, tPl) : h ? h.p : o.clone().addScaledVector(d, dist + 25);
    W.tracer(o, end);
    this.flash(o.clone().addScaledVector(d, 0.3));
    if (G.audio && G.audio.gunShot) G.audio.gunShot('pistol', 0.85 / (1 + Math.hypot(o.x - G.camera.position.x, o.z - G.camera.position.z) / 30));
    if (hitPlayer) this.hurtPlayer(T.foot ? rand(5, 8) : rand(2, 4), d, end);
    else if (h) W.impact(h, d, 18);
  }
  hurtPlayer(dmg, d, p) {
    const G = this.G, W = G.weapons;
    this.hp = Math.max(0, this.hp - dmg); this.lastHit = this.t;
    this.hurt.style.opacity = 1; this.hurtT = 0.35;
    G.shake = Math.max(G.shake || 0, 0.25);
    if (W && W.emit) for (let k = 0; k < 6; k++) W.emit(W.parts[1], p.x, p.y, p.z, d.x * rand(0.5, 2), rand(0, 1), d.z * rand(0.5, 2), 0.5, 0.02, 0.02, rand(0.3, 0.5));
    if (G.audio && G.audio.gunMech) G.audio.gunMech('hit');
    if (this.hp <= 0) this.wasted();
  }
  wasted() {
    const G = this.G;
    G.toast && G.toast('🏥 Ricoverato! Ti sei ripreso in ospedale (−10% dei soldi, stelle azzerate)', 3500);
    if (G.career) { const lost = Math.round(Math.max(0, G.career.money) * 0.1); G.career.pay(lost); }
    if (G.police) { G.police.clear(); G.police.heat = 0; }
    this.clearOfficers();
    // si ricompare lontano dal posto, su una strada
    if (G.respawnFar) G.respawnFar();
    this.hp = 100; this.lastHit = this.t;
  }
  hitOfficer(a, dmg) {
    if (!a.alive) return;
    a.hp -= dmg;
    const P = a.P;
    if (a.hp <= 0) {
      a.alive = false; a.deadT = 8;
      if (P.act.Death) { P.aim.setEffectiveWeight(0); P.legs.setEffectiveWeight(0); P.act.Death.reset().play(); P.act.Death.setEffectiveWeight(1); }
    } else if (P.act.RecieveHit) { P.act.RecieveHit.reset().play(); P.act.RecieveHit.setEffectiveWeight(0.7); a.cd = Math.max(a.cd, 0.8); }
  }
  spawnOfficers(c) {
    if (!peopleReady()) return;
    const G = this.G, v = c.v, T = this.target(), n = c.suv ? 2 : 1;
    // il lato dell'auto verso il giocatore
    const lx = Math.cos(v.h), lz = -Math.sin(v.h), fx = Math.sin(v.h), fz = Math.cos(v.h);
    const side = (T.x - v.x) * lx + (T.z - v.z) * lz > 0 ? 1 : -1;
    c.officers = [];
    for (let k = 0; k < n; k++) {
      const P = makeOfficer(3 + k * 5 + (c.id.charCodeAt(4) % 4));
      if (!P) return;
      const gun = gunModel('pistol'); gun.scale.setScalar(1 / P.root.scale.x);
      if (P.hand) P.hand.add(gun);
      const o = (k ? -1.6 : 0.4) + rand(-0.3, 0.3);
      const a = { P, x: v.x + lx * side * 1.5 + fx * o, z: v.z + lz * side * 1.5 + fz * o, y: v.y, hp: 60, alive: true, cd: rand(0.6, 1.4), car: c, deadT: 0 };
      a.y = G.roads.surfaceAt(a.x, a.z, v.y + 1, -1).h;
      P.root.position.set(a.x, a.y, a.z);
      G.scene.add(P.root);
      c.officers.push(a); this.officers.push(a);
    }
  }
  removeOfficers(c) {
    for (const a of c.officers || []) { this.G.scene.remove(a.P.root); const i = this.officers.indexOf(a); if (i >= 0) this.officers.splice(i, 1); }
    c.officers = null;
  }
  clearOfficers() {
    for (const a of this.officers) this.G.scene.remove(a.P.root);
    this.officers = [];
    if (this.G.police) for (const c of this.G.police.cars) c.officers = null;
  }

  update(dt) {
    const G = this.G, P = G.police;
    this.t += dt;
    for (const f of this.flashes) if (f.t > 0 && (f.t -= dt) <= 0) f.s.visible = false;
    if (this.hurtT > 0 && (this.hurtT -= dt) <= 0) this.hurt.style.opacity = 0;
    // salute: torna su piano dopo 7 s senza colpi
    if (this.t - this.lastHit > 7 && this.hp < 100) this.hp = Math.min(100, this.hp + dt * 6);
    this.bar.style.opacity = this.hp < 100 || (P && P.stars >= 3) ? 1 : 0;
    this.bar.firstChild.style.width = this.hp + '%';
    this.bar.classList.toggle('low', this.hp < 35);
    if (!P) return;
    const T = this.target(), armed = P.stars >= 3 && !G.loadingWorld && !(G.vehicle && G.vehicle.isPlane);
    // le volanti sparite si portano via i loro agenti
    for (const a of this.officers.slice()) if (!P.cars.includes(a.car)) { G.scene.remove(a.P.root); this.officers.splice(this.officers.indexOf(a), 1); }
    for (const c of P.cars) {
      if (c.mode === 'runner' || c.mode === 'caught') continue;
      const v = c.v, d = Math.hypot(v.x - T.x, v.z - T.z);
      const stopped = Math.abs(v.u) < 1.2;
      // agenti: scendono se l'auto e' ferma vicino a te (a piedi), risalgono se riparte o se le stelle calano
      if (armed && T.foot && stopped && d < 45 && !c.officers && P.los(v, T.x, T.z)) this.spawnOfficers(c);
      if (c.officers && (!stopped || !armed || d > 80)) this.removeOfficers(c);
      // dal finestrino, in corsa (non quando ci sono gli agenti a terra)
      if (armed && !c.officers && d < 60 && d > 6 && P.seen && P.los(v, T.x, T.z)) {
        c.fireCd = (c.fireCd === undefined ? rand(0.5, 1.5) : c.fireCd) - dt;
        if (c.fireCd <= 0) {
          c.fireCd = rand(0.9, 1.6);
          const lx = Math.cos(v.h), lz = -Math.sin(v.h), side = (T.x - v.x) * lx + (T.z - v.z) * lz > 0 ? 1 : -1;
          const o = new THREE.Vector3(v.x + lx * side * (v.spec.W / 2 + 0.15), v.y + v.spec.H * 0.75, v.z - Math.sin(v.h) * 0 + lz * side * (v.spec.W / 2 + 0.15));
          this.shoot(o, Math.abs(v.u));
        }
      }
    }
    // agenti a terra: si girano verso di te, mirano, sparano a raffiche corte
    for (const a of this.officers) {
      const R = a.P.root;
      if (!a.alive) { a.deadT -= dt; a.P.mixer.update(dt); if (a.deadT <= 0) R.visible = false; continue; }
      const yaw = Math.atan2(T.x - a.x, T.z - a.z);
      R.rotation.set(0, yaw, 0);
      a.P.mixer.update(dt);
      if (!armed) continue;
      a.cd -= dt;
      if (a.cd <= 0) {
        a.cd = Math.random() < 0.35 ? rand(1.5, 2.6) : rand(0.5, 0.8);
        R.updateMatrixWorld(true);
        const o = new THREE.Vector3();
        if (a.P.hand) a.P.hand.getWorldPosition(o); else o.set(a.x, a.y + 1.35, a.z);
        o.x += Math.sin(yaw) * 0.35; o.z += Math.cos(yaw) * 0.35; o.y += 0.05;
        if (P.los({ x: a.x, z: a.z, y: a.y }, T.x, T.z)) this.shoot(o, 0);
      }
    }
  }
}
