// Ragazze a bordo strada (dicembre 2026), come nei GTA in 3D: di sera e di notte, sul bordo di strade
// secondarie e di periferia (mai vicino a scuole e chiese). Ti fermi accanto, premi G (o il clacson,
// o "Fai salire" sul telefono) e lei sale. Appena ti fermi di nuovo l'auto accosta da sola al bordo
// strada e per una decina di secondi ondeggia sulle sospensioni; si paga 20 euro ogni 2 secondi (al
// massimo 100: senza soldi si smette prima). Poi lei scende sul marciapiede e se ne va.
// Niente di esplicito: si vede solo l'auto che dondola.
import * as THREE from 'three';
import { makeWoman, peopleReady, loadPeople } from './people3d.js';

const MAX = 3, R_SPAWN = [90, 230], R_KEEP = 360;
const COLORS = [0xd4148a, 0xe8361e, 0x8e44ff, 0xff5fb2, 0x19b5fe, 0xffcc00];
const PRICE = 20, STEP = 2, SESSION = 10;
const LINES = {
  hello: ['Ciao tesoro, ti va un po\' di compagnia?', 'Ehi bello, facciamo un giro?', 'Ciao, cerchi qualcuno?'],
  inside: ['Accosta in un posto tranquillo.', 'Fermati quando vuoi, io ci sono.', 'Andiamo dove non ci vede nessuno.'],
  bye: ['È stato un piacere. Alla prossima!', 'Ciao bello, torna a trovarmi.', 'Grazie del passaggio, tesoro.'],
  broke: ['Niente soldi, niente compagnia. Ciao!'],
};
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export class Escorts {
  constructor(G) {
    this.G = G; this.list = []; this.t = 0; this.scanT = 0; this.seed = 1;
    this.rider = null;           // quella in auto
    this.session = null;         // {phase: 'park'|'rock'|'out', t, paid, from, to}
    if (!peopleReady()) loadPeople();
  }
  active() { const h = this.G.sky ? this.G.sky.hours : 12; return h >= 19 || h < 6; }
  // tieni fermi i comandi dell'auto (main.js): durante l'accostata e il "dondolio"
  get hold() { return !!(this.session && this.session.phase !== 'out'); }

  // punto a bordo strada vicino al giocatore: strade secondarie e locali, non su ponti e gallerie
  findSpot(px, pz) {
    const G = this.G, R = G.roads, T = G.terrain, lm = G.meta && G.meta.landmarks || [];
    for (let k = 0; k < 10; k++) {
      const a = Math.random() * Math.PI * 2, d = R_SPAWN[0] + Math.random() * (R_SPAWN[1] - R_SPAWN[0]);
      const nr = R.nearest(px + Math.cos(a) * d, pz + Math.sin(a) * d, 40, (w) => w.drivable && w.cls >= 3 && w.cls <= 7 && !(w.flags & 12) && w.width >= 5);
      if (!nr) continue;
      const w = R.ways[nr.wi], l = Math.hypot(nr.dx, nr.dz) || 1, nx = -nr.dz / l, nz = nr.dx / l, sd = Math.random() < 0.5 ? 1 : -1;
      const x = nr.px + nx * sd * (w.width / 2 + 1.2), z = nr.pz + nz * sd * (w.width / 2 + 1.2);
      if (lm.some((q) => (q[0] === 1 || q[0] === 11) && Math.hypot(q[1] - x, q[2] - z) < 160)) continue;   // chiese e scuole
      if (this.list.some((q) => Math.hypot(q.x - x, q.z - z) < 120)) continue;
      const y = R.surfaceAt(x, z, T.height(x, z) + 2).h;
      if (G.world.collision.resolveCircle(x, z, 0.45, y + 0.1, (o) => !!o.park)) continue;   // dentro un muro, una recinzione, una casa
      return { x, z, y, h: Math.atan2(-nx * sd, -nz * sd) };       // guarda la strada
    }
    return null;
  }
  spawn(p) {
    const s = this.findSpot(p.x, p.z);
    if (!s) return;
    const P = makeWoman(this.seed++, COLORS[this.seed % COLORS.length]);
    if (!P) return;
    P.root.position.set(s.x, s.y, s.z); P.root.rotation.y = s.h;
    this.G.scene.add(P.root);
    this.list.push({ P, x: s.x, z: s.z, y: s.y, h: s.h, state: 'wait', t: Math.random() * 3, said: false });
  }
  remove(e) { this.G.scene.remove(e.P.root); e.P.mixer.stopAllAction(); this.list.splice(this.list.indexOf(e), 1); }

  // vicina all'auto del giocatore, ferma: si puo' far salire (src/career.js: G, croce, "Fai salire")
  nearPlayer() {
    const G = this.G, v = G.vehicle;
    if (this.rider || G.foot.on || !v || v.isPlane || v.isBike || Math.abs(v.u) > 2.2) return null;
    for (const e of this.list) if (e.state === 'wait' && Math.hypot(e.x - v.x, e.z - v.z) < 7) return e;
    return null;
  }
  pickup(e) {
    const G = this.G;
    e = e || this.nearPlayer();
    if (!e) return false;
    e.state = 'walk'; e.t = 0; e.from = [e.x, e.z];
    G.dialog && G.dialog('cliente', pick(LINES.inside));
    return true;
  }

  update(dt) {
    const G = this.G, v = G.vehicle, p = G.foot.on ? G.foot : v;
    if (!p || !peopleReady()) return;
    this.t += dt;
    // comparsa e scomparsa (solo di sera e di notte, mai mentre una e' in auto)
    this.scanT -= dt;
    if (this.scanT <= 0) {
      this.scanT = 2;
      for (const e of this.list.slice()) if (e.state === 'wait' && (Math.hypot(e.x - p.x, e.z - p.z) > R_KEEP || !this.active())) this.remove(e);
      if (this.active() && this.list.filter((e) => e.state === 'wait').length < MAX && !G.loadingWorld) this.spawn(p);
    }
    for (const e of this.list.slice()) {
      const P = e.P;
      e.t += dt;
      if (e.state === 'wait') {
        // si gira verso l'auto che rallenta vicino e la saluta con una battuta
        const d = Math.hypot(v.x - e.x, v.z - e.z);
        if (!G.foot.on && d < 14 && Math.abs(v.u) < 4) {
          const want = Math.atan2(v.x - e.x, v.z - e.z); let dh = want - P.root.rotation.y;
          while (dh > Math.PI) dh -= Math.PI * 2; while (dh < -Math.PI) dh += Math.PI * 2;
          P.root.rotation.y += dh * Math.min(1, dt * 4);
          if (!e.said && G.dialog) { e.said = true; G.dialog('cliente', pick(LINES.hello) + ' (G per farla salire)'); }
        } else if (d > 40) e.said = false;
        this.weights(P, 1, 0);
      } else if (e.state === 'walk') {
        // va alla portiera del passeggero, poi sale (sparisce dentro l'auto)
        const sx = v.x + Math.cos(v.h) * -1.3, sz = v.z - Math.sin(v.h) * -1.3;
        const dx = sx - P.root.position.x, dz = sz - P.root.position.z, d = Math.hypot(dx, dz);
        if (d < 0.5 || e.t > 4) { P.root.visible = false; e.state = 'car'; this.rider = e; G.toast && G.toast('💋 Fermati in un posto tranquillo: l\'auto accosta da sola', 2600); }
        else { const sp = Math.min(d, 1.5 * dt); P.root.position.x += dx / d * sp; P.root.position.z += dz / d * sp; P.root.rotation.y = Math.atan2(dx, dz); P.root.position.y = G.roads.surfaceAt(P.root.position.x, P.root.position.z, P.root.position.y + 1).h; }
        this.weights(P, 0, 1);
      } else if (e.state === 'leave') {
        // scende e se ne va sul marciapiede, poi sparisce
        const sp = 1.3 * dt; P.root.position.x += Math.sin(P.root.rotation.y) * sp; P.root.position.z += Math.cos(P.root.rotation.y) * sp;
        P.root.position.y = G.roads.surfaceAt(P.root.position.x, P.root.position.z, P.root.position.y + 1).h;
        this.weights(P, 0, 1);
        if (e.t > 6) this.remove(e);
      }
      if (P.root.visible) P.mixer.update(dt);
    }
    this.updateSession(dt);
  }
  weights(P, idle, walk) { P.act.Idle.setEffectiveWeight(idle); P.act.Walk.setEffectiveWeight(walk); }

  updateSession(dt) {
    const G = this.G, v = G.vehicle, e = this.rider;
    if (!e) return;
    // si e' scesi o cambiata auto: lei se ne va
    if (G.foot.on) { this.dropOff(!!(this.session && this.session.paid)); return; }
    if (!this.session) {
      e.stopT = Math.abs(v.u) < 0.8 ? (e.stopT || 0) + dt : 0;
      if (e.stopT > 0.8) {
        // accostata: dal centro della corsia al bordo della carreggiata, in 1,5 s
        const R = G.roads, nr = R.nearest(v.x, v.z, 12);
        let to = [v.x, v.z];
        if (nr) {
          const w = R.ways[nr.wi], l = Math.hypot(nr.dx, nr.dz) || 1, nx = -nr.dz / l, nz = nr.dx / l;
          const sd = (v.x - nr.px) * nx + (v.z - nr.pz) * nz >= 0 ? 1 : -1;
          const off = Math.max(0, w.width / 2 - 1.1);
          to = [nr.px + nx * sd * off, nr.pz + nz * sd * off];
        }
        this.session = { phase: 'park', t: 0, from: [v.x, v.z], to, paid: 0, h: v.h };
        G.career && G.career.save();
      }
      return;
    }
    const S = this.session;
    S.t += dt;
    v.u = v.v = v.w = 0;
    if (S.phase === 'park') {
      const k = Math.min(1, S.t / 1.5), q = k * k * (3 - 2 * k);
      v.x = S.from[0] + (S.to[0] - S.from[0]) * q; v.z = S.from[1] + (S.to[1] - S.from[1]) * q;
      if (k >= 1) { S.phase = 'rock'; S.t = 0; S.next = 0; }
    } else if (S.phase === 'rock') {
      v.x = S.to[0]; v.z = S.to[1];
      // si paga a rate; senza soldi si smette
      if (S.t >= S.next) {
        const C = G.career;
        if (!C || C.money < PRICE) { G.dialog && G.dialog('cliente', pick(LINES.broke)); this.dropOff(true); return; }
        C.pay(PRICE); S.paid += PRICE; S.next += STEP;
        G.toast && G.toast(`💶 −€ ${PRICE}`, 900);
      }
      if (S.t >= SESSION) this.dropOff(true);
    }
  }
  // dondolio dell'auto: dopo che main.js ha messo il modello al suo posto, prima del disegno
  late(dt) {
    const S = this.session, M = this.G.carModel;
    if (!S || S.phase !== 'rock' || !M) return;
    const t = S.t, a = Math.min(1, t / 1.2) * Math.min(1, (SESSION - t) / 1.2);
    M.root.position.y += Math.abs(Math.sin(t * 7.5)) * 0.07 * a;
    M.root.rotation.z += Math.sin(t * 7.5) * 0.035 * a;
    M.root.rotation.x += Math.sin(t * 3.7) * 0.02 * a;
  }
  dropOff(paidSession) {
    const G = this.G, v = G.vehicle, e = this.rider;
    if (!e) return;
    const S = this.session;
    this.session = null; this.rider = null;
    // scende dal lato del marciapiede e se ne va
    const sx = v.x + Math.cos(v.h) * -1.6, sz = v.z - Math.sin(v.h) * -1.6;
    e.P.root.position.set(sx, G.roads.surfaceAt(sx, sz, (v.y || 0) + 1).h, sz);
    e.P.root.rotation.y = v.h + Math.PI / 2 * (Math.random() < 0.5 ? 1 : -1);
    e.P.root.visible = true; e.state = 'leave'; e.t = 0;
    if (paidSession && S && S.paid > 0) { G.dialog && G.dialog('cliente', pick(LINES.bye)); G.toast && G.toast(`💋 Pagato € ${S.paid}`, 1800); }
  }
  clear() { for (const e of this.list.slice()) this.remove(e); this.rider = null; this.session = null; }
}
