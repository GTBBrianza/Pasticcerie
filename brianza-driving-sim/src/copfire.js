// La polizia a piedi e che spara, come in GTA:
//  - equipaggio: ogni volante ha a bordo un agente in divisa blu (al volante, si vede dai vetri), il
//    SUV Patrol due agenti in abito nero. Con qualsiasi livello di ricerca, quando la volante si ferma
//    vicino a te (entro ~45 m) e sei a piedi, scendono proprio loro, ognuno dalla sua portiera, pistola
//    in mano; la volante resta ferma finche' non risalgono (tornano alla portiera e si siedono). Con 1-2 stelle ti corrono addosso per bloccarti (corrono a 5 m/s: camminando ti prendono,
//    scattando li semini finche' hai fiato); quando ti raggiungono ti tengono e dopo ~1,5 s sei
//    arrestato (src/police.js). Da 3 stelle restano a distanza e sparano; se sei a 2-3 m ti bloccano.
//  - dalle volanti in corsa (da 3 stelle): l'agente spara dal finestrino quando ti vede entro ~60 m.
// I colpi seguono la linea di tiro vera: muri, auto e alberi riparano (src/weapons.js, trace). La mira
// sbaglia di piu' da lontano e se ti muovi veloce. Gli agenti si possono colpire (cadono).
// Salute del giocatore: 100; i colpi a piedi tolgono 5-8, in auto la carrozzeria ne ferma una parte.
// Dopo 7 s senza colpi la salute torna su piano.
// Arrestato: riparti dalla caserma piu' vicina (carabinieri, polizia, polizia locale); a salute zero
// ("Ricoverato"): dall'ospedale piu' vicino, preferendo quelli con pronto soccorso. Dati OpenStreetMap
// (tools/build_emergency.py -> src/emergency-data.js).
import * as THREE from 'three';
import { makeOfficer, makeSeated, peopleReady, loadPeople } from './people3d.js';
import { gunModel, rayCyl } from './weapons.js';

const rand = (a, b) => a + Math.random() * (b - a);
const RUN = 5.0, GRAB = 1.3;

export class CopFire {
  constructor(G) {
    this.G = G; this.officers = []; this.hp = 100; this.lastHit = -99; this.t = 0;
    this.flashes = []; this.grab = null; this.pending = null;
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
    this.fade = document.createElement('div');
    this.fade.style.cssText = 'position:absolute;inset:0;background:#000;opacity:0;transition:opacity .6s;pointer-events:none;z-index:40';
    document.body.append(this.hurt, this.bar, this.fade);
  }
  // un lampo alla bocca dell'arma (sprite additivo, riusa la texture delle armi del giocatore)
  flash(p) {
    const W = this.G.weapons;
    if (!W || !W.flash) return;
    let f = this.flashes.find((q) => q.t <= 0);
    if (!f) { if (this.flashes.length > 8) return; f = { s: new THREE.Sprite(W.flash.material), t: 0 }; f.s.renderOrder = 5; this.G.scene.add(f.s); this.flashes.push(f); }
    f.s.position.copy(p); f.s.scale.setScalar(rand(0.3, 0.45)); f.s.visible = true; f.t = 0.05;
  }
  ready() { return peopleReady(); }
  // dopo l'arresto o il ricovero: schermo nero e si riparte dalla caserma o dall'ospedale
  after(kind, delay) {
    if (this.pending) return;
    this.pending = { kind, t: delay };
    setTimeout(() => { this.fade.style.opacity = 1; }, Math.max(0, delay - 0.7) * 1000);
  }
  held() { return !!this.grab || !!this.pending; }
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
  hurtPlayer(dmg, d, p, by = null) {
    const G = this.G, W = G.weapons;
    this.hp = Math.max(0, this.hp - dmg); this.lastHit = this.t;
    this.hurt.style.opacity = 1; this.hurtT = 0.35;
    G.shake = Math.max(G.shake || 0, 0.25);
    if (W && W.emit) for (let k = 0; k < 6; k++) W.emit(W.parts[1], p.x, p.y, p.z, d.x * rand(0.5, 2), rand(0, 1), d.z * rand(0.5, 2), 0.5, 0.02, 0.02, rand(0.3, 0.5));
    if (G.audio && G.audio.gunMech) G.audio.gunMech('hit');
    if (this.hp <= 0) this.wasted(by);
  }
  // by: nome dell'amico che ha sparato (gioco con gli amici): si riparte dall'ospedale come sempre,
  // ma senza perdere soldi e senza toccare le stelle
  wasted(by = null) {
    const G = this.G;
    if (this.pending) return;
    if (by) {
      G.toast && G.toast('💥 Ti ha steso ' + by + ' — si riparte dall\'ospedale', 3500);
      if (G.multi) G.multi.killed();
      this.after('hospital', 1.8); this.pending.friend = true;
      return;
    }
    G.toast && G.toast('🏥 Ricoverato! (−10% dei soldi, stelle azzerate)', 3500);
    if (G.career) { const lost = Math.round(Math.max(0, G.career.money) * 0.1); G.career.pay(lost); }
    if (G.police) { G.police.clear(); G.police.reset(10); G.police.events.push({ type: 'wasted' }); }
    this.after('hospital', 1.8);
  }
  // fine del fermo o del ricovero: si riparte dalla caserma o dall'ospedale piu' vicini
  finish() {
    const G = this.G, kind = this.pending.kind, friend = this.pending.friend;
    this.pending = null; this.grab = null;
    this.clearOfficers();
    const where = G.respawnAt ? G.respawnAt(kind) : null;
    if (!where && G.respawnFar) G.respawnFar();
    this.hp = 100; this.lastHit = this.t;
    if (G.police && !friend) { G.police.reset(6); G.police.freeze = 0; }
    setTimeout(() => { this.fade.style.opacity = 0; }, 400);
    if (where) G.toast && G.toast(kind === 'hospital' ? `🏥 Dimesso: ${where}` : `🚔 Rilasciato: ${where}`, 4000);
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
  // equipaggio seduto (si crea quando i modelli dei personaggi sono pronti): al volante e, nel SUV,
  // accanto. Posizioni nel sistema dell'auto (+X lato guida, +Z avanti)
  seat(c, i) {
    const s = c.v.spec, side = i ? -1 : 1;
    return { x: side * s.W * 0.22, z: -s.L * 0.06, y: c.suv ? 0.66 : 0.46 };
  }
  crew(c) {
    if (c.crew || !peopleReady() || c.mode === 'runner' || c.mode === 'caught') return;
    const n = c.suv ? 2 : 1, base = c.id.charCodeAt(4) % 4;
    c.crew = [];
    for (let i = 0; i < n; i++) {
      const k = 3 + i * 5 + base, P = makeSeated(k, c.suv);
      if (!P) { c.crew = null; return; }
      const sp = this.seat(c, i), sc = c.suv ? 0.9 : 0.84;
      // piu' piccolo del vero (le auto cartoon sono basse); il bacino sul sedile, la testa sotto il tetto
      P.root.scale.multiplyScalar(sc);
      P.root.position.set(sp.x, 0, sp.z);
      c.model.root.add(P.root);
      const fit = () => {
        c.model.root.updateMatrixWorld(true);
        const inv = new THREE.Matrix4().copy(c.model.root.matrixWorld).invert(), Bn = P.seatBones;
        const at = (o) => o.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
        return { hip: Bn.hips ? at(Bn.hips) : new THREE.Vector3(), head: Bn.head ? at(Bn.head) : new THREE.Vector3(0, 1.2, 0) };
      };
      let f = fit();
      const roof = (c.topY || c.v.spec.H) - 0.2, headR = 0.36 * sc;              // testa grande da cartone
      if (f.head.y - f.hip.y + headR > roof - sp.y) { P.root.scale.multiplyScalar((roof - sp.y) / (f.head.y - f.hip.y + headR)); f = fit(); }
      P.root.position.x += sp.x - f.hip.x; P.root.position.z += sp.z - f.hip.z; P.root.position.y += sp.y - f.hip.y;
      c.crew.push({ P, k, inCar: true, alive: true });
    }
  }
  // scendono dalla propria portiera (non a caso): l'agente i dal lato del suo posto
  spawnOfficers(c) {
    this.crew(c);
    if (!c.crew) return;
    const G = this.G, v = c.v;
    const lx = Math.cos(v.h), lz = -Math.sin(v.h), fx = Math.sin(v.h), fz = Math.cos(v.h);
    c.officers = [];
    c.crew.forEach((m, i) => {
      if (!m.alive) return;
      const P = makeOfficer(m.k, c.suv);
      if (!P) return;
      const gun = gunModel('pistol'); gun.scale.setScalar(1 / P.root.scale.x);
      if (P.hand) P.hand.add(gun);
      const sp = this.seat(c, i), side = i ? -1 : 1, out = v.spec.W / 2 + 0.55;
      const a = { P, x: v.x + lx * side * out + fx * sp.z, z: v.z + lz * side * out + fz * sp.z, y: v.y, hp: c.suv ? 80 : 60, alive: true, cd: rand(0.8, 1.6), car: c, seat: i, deadT: 0, mv: 0, sp: RUN * rand(0.92, 1.05) };
      a.y = G.roads.surfaceAt(a.x, a.z, v.y + 1, -1).h;
      P.root.position.set(a.x, a.y, a.z);
      G.scene.add(P.root);
      m.inCar = false; m.P.root.visible = false;
      c.officers.push(a); this.officers.push(a);
    });
    if (!c.officers.length) c.officers = null;
  }
  // l'agente torna al suo posto (o, se e' caduto, il posto resta vuoto)
  board(a) {
    const c = a.car, m = c.crew && c.crew[a.seat];
    this.G.scene.remove(a.P.root);
    const i = this.officers.indexOf(a); if (i >= 0) this.officers.splice(i, 1);
    if (c.officers) { c.officers.splice(c.officers.indexOf(a), 1); if (!c.officers.length) c.officers = null; }
    if (m) { m.inCar = a.alive; m.alive = a.alive; m.P.root.visible = a.alive; }
  }
  removeOfficers(c) {
    for (const a of (c.officers || []).slice()) this.board(a);
    c.officers = null;
  }
  clearOfficers() {
    for (const a of this.officers.slice()) this.board(a);
    this.officers = [];
    if (this.G.police) for (const c of this.G.police.cars) c.officers = null;
  }
  // la volante resta ferma con l'equipaggio a terra (src/police.js)
  crewOut(c) { return !!(c.officers && c.officers.length) || !!(c.crew && c.crew.length && c.crew.every((m) => !m.alive)); }

  update(dt) {
    const G = this.G, P = G.police;
    this.t += dt;
    for (const f of this.flashes) if (f.t > 0 && (f.t -= dt) <= 0) f.s.visible = false;
    if (this.hurtT > 0 && (this.hurtT -= dt) <= 0) this.hurt.style.opacity = 0;
    // salute: torna su piano dopo 7 s senza colpi
    if (this.t - this.lastHit > 7 && this.hp < 100 && !this.pending) this.hp = Math.min(100, this.hp + dt * 6);
    this.bar.style.opacity = this.hp < 100 || (P && P.stars >= 3) ? 1 : 0;
    this.bar.firstChild.style.width = this.hp + '%';
    this.bar.classList.toggle('low', this.hp < 35);
    if (this.pending && (this.pending.t -= dt) <= 0) { this.finish(); return; }
    if (!P) return;
    const T = this.target(), busy = !!this.pending;
    const wanted = P.stars >= 1 && !busy && !G.loadingWorld && !(G.vehicle && G.vehicle.isPlane);
    const armed = wanted && P.stars >= 3;
    // le volanti sparite si portano via i loro agenti
    for (const a of this.officers.slice()) if (!P.cars.includes(a.car) && !a.orphan) { G.scene.remove(a.P.root); this.officers.splice(this.officers.indexOf(a), 1); }
    // agenti rimasti a piedi (volante rubata): niente auto a cui tornare; spariscono finita la ricerca o lontani
    for (const a of this.officers.slice()) if (a.orphan && (!wanted || Math.hypot(a.x - T.x, a.z - T.z) > 120)) { G.scene.remove(a.P.root); this.officers.splice(this.officers.indexOf(a), 1); }
    // caduti: dopo qualche secondo spariscono, il loro posto in auto resta vuoto
    for (const a of this.officers.slice()) if (!a.alive && a.deadT <= 0) this.board(a);
    for (const c of P.cars) {
      if (c.mode === 'runner' || c.mode === 'caught') continue;
      const v = c.v, d = Math.hypot(v.x - T.x, v.z - T.z);
      const stopped = Math.abs(v.u) < 1.2;
      // agenti: scendono se l'auto e' ferma vicino a te (a piedi), con qualsiasi livello di ricerca
      this.crew(c);
      if (wanted && T.foot && stopped && d < 45 && !c.officers && P.los(v, T.x, T.z)) this.spawnOfficers(c);
      // tornano a bordo quando la ricerca finisce o sei lontano (anche in auto), non durante il fermo
      if (c.officers && !busy) {
        const far = c.officers.every((a) => Math.hypot(a.x - T.x, a.z - T.z) > (T.foot ? 90 : 40));
        const back = !wanted || far || (!T.foot && !armed);
        for (const a of c.officers) a.back = back;
        // lontanissimi dalla telecamera: risalgono subito
        if (back && d > 160) this.removeOfficers(c);
      }
      // dal finestrino, in corsa (non quando ci sono gli agenti a terra)
      if (armed && !c.officers && d < 60 && d > 6 && P.seen && P.los(v, T.x, T.z)) {
        c.fireCd = (c.fireCd === undefined ? rand(0.5, 1.5) : c.fireCd) - dt;
        if (c.fireCd <= 0) {
          c.fireCd = rand(0.9, 1.6);
          const lx = Math.cos(v.h), lz = -Math.sin(v.h), side = (T.x - v.x) * lx + (T.z - v.z) * lz > 0 ? 1 : -1;
          const o = new THREE.Vector3(v.x + lx * side * (v.spec.W / 2 + 0.15), v.y + v.spec.H * 0.75, v.z + lz * side * (v.spec.W / 2 + 0.15));
          this.shoot(o, Math.abs(v.u));
        }
      }
    }
    // agenti a terra: ti corrono incontro per bloccarti (1-2 stelle) o restano a distanza e sparano
    // (da 3 stelle); vicinissimi ti tengono fermo
    let grab = null;
    for (const a of this.officers) {
      const R = a.P.root;
      if (!a.alive) { a.deadT -= dt; a.P.mixer.update(dt); continue; }
      // ritorno all'auto: corre alla sua portiera e risale
      let gx = T.x, gz = T.z;
      if (a.back && !busy && !a.orphan) {
        const v = a.car.v, side = a.seat ? -1 : 1, out = v.spec.W / 2 + 0.55, sz = this.seat(a.car, a.seat).z;
        gx = v.x + Math.cos(v.h) * side * out + Math.sin(v.h) * sz; gz = v.z - Math.sin(v.h) * side * out + Math.cos(v.h) * sz;
        if (Math.hypot(gx - a.x, gz - a.z) < 0.7) { this.board(a); continue; }
      }
      const dx = gx - a.x, dz = gz - a.z, da = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz);
      R.rotation.set(0, yaw, 0);
      // si muove? verso di te finche' non ti tiene (da 3 stelle solo se lontano o se sei a due passi)
      let want = 0;
      if (a.stun > 0) a.stun -= dt;
      else if (a.back && !busy) want = a.sp * 0.8;
      else if (wanted && T.foot) {
        if (!armed) want = da > GRAB * 0.8 ? a.sp : 0;
        else want = da > 16 ? a.sp : da < 3 && T.speed < 3 ? a.sp * 0.7 : 0;
      }
      a.mv += (want - a.mv) * Math.min(1, dt * 6);
      if (a.mv > 0.05 && da > (a.back ? 0.05 : 0.6)) {
        const st = Math.min(a.mv * dt, da - (a.back ? 0 : 0.6));
        let nx = a.x + dx / da * st, nz = a.z + dz / da * st;
        const hit = G.world && G.world.collision.resolveCircle(nx, nz, 0.35, a.y);
        if (hit) { nx += hit.nx * hit.depth; nz += hit.nz * hit.depth; }
        a.x = nx; a.z = nz;
        a.y = G.roads.surfaceAt(a.x, a.z, a.y + 1, -1).h;
        R.position.set(a.x, a.y, a.z);
      }
      const run = Math.min(1, a.mv / 3);
      if (a.P.run) { a.P.run.setEffectiveWeight(run); a.P.legs.setEffectiveWeight(1 - run); }
      a.P.mixer.update(dt);
      if (!a.back && wanted && T.foot && !(a.stun > 0) && da < GRAB && Math.abs(a.y - T.y) < 1.5) grab = a;
      if (!armed || a.back || da < 3) continue;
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
    // divincolarsi: scattando per ~0,7 s mentre ti tengono, l'agente perde la presa e barcolla
    if (grab && G.foot.sprintHeld) {
      this.struggle = (this.struggle || 0) + dt;
      if (this.struggle > 0.7) { grab.stun = 1.6; grab.mv = 0; grab = null; this.struggle = 0; if (G.police) G.police.bust = Math.max(0, G.police.bust - 1.5); }
    } else this.struggle = Math.max(0, (this.struggle || 0) - dt);
    if (!busy) this.grab = grab;
    if (grab && !this.saidGrab) { this.saidGrab = true; G.toast && G.toast('👮 Ti hanno preso! Scappa scattando (Shift) o ti arrestano', 1500); }
    if (!grab) this.saidGrab = false;
  }
}
