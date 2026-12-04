// Multigiocatore tra amici (dicembre 2026): giro libero insieme, gratis, senza server ne' account.
//
// Collegamento: WebRTC diretto tra i browser. L'aggancio iniziale (chi c'e' nella stanza, offerte e
// risposte WebRTC) passa da relay Nostr pubblici, tramite la libreria Trystero (MIT, Dan Motzenbecker,
// https://github.com/dmotz/trystero), usata come dipendenza npm. Il codice della stanza fa anche da
// password: i messaggi di aggancio sui relay sono cifrati, e senza codice non si entra.
// Poi i dati del gioco vanno diretti tra i giocatori.
//
// Cosa si scambia: 15 volte al secondo posizione, assetto e velocita' del proprio veicolo e del
// personaggio a piedi; il profilo (nome, veicolo, colore) quando cambia; la chat. Traffico, pedoni,
// polizia e missioni restano di ciascuno.
//
// Gli amici: il loro veicolo (stesso modello e colore) e il personaggio, mostrati 120 ms "nel passato"
// e interpolati tra due pacchetti, con il nome sopra; sulla minimappa come punti verdi. Le loro auto
// sono ostacoli in movimento per la fisica (src/traffic.js resolveCircle): ognuno calcola l'urto per
// la propria auto, quindi l'urto e' simmetrico senza messaggi in piu'.
//
// Passaggi in auto: a piedi vicino all'auto di un amico, F chiede un posto. Il guidatore decide (i
// posti sono suoi: 4 nelle auto grandi, 2 nelle piccole e sportive, nessuno su moto e aerei) e
// risponde; la lista dei passeggeri viaggia nel suo profilo, cosi' tutti vedono chi e' a bordo (i nomi
// impilati sopra l'auto: i vetri delle auto cartoon non sono trasparenti). Il passeggero segue l'auto
// interpolata dell'amico con la telecamera da inseguimento; la sua auto resta parcheggiata dov'era.
// F di nuovo per scendere (ad auto quasi ferma), accanto al proprio posto.
//
// Prova senza rete: ?rete=locale usa un BroadcastChannel tra schede dello stesso browser.
import * as THREE from 'three';
import { CARS, buildCarModel, stripLights } from './cars.js';
import { buildBikeModel } from './bike.js';
import { buildPlaneModel } from './plane.js';
import { buildJetModel } from './jet.js';
import { StylePlayer } from './people3d.js';

const APP_ID = 'brianza-driving-sim/pasticcerie/amici-v1';
const SEND_HZ = 15, DELAY = 0.12, MAX_EXTRA = 0.35, MAX_USERS = 8;
// colpi tra amici: decide chi spara, su quello che vede (l'amico com'era DELAY s fa piu' il ritardo
// di rete: e' gia' la "compensazione del ritardo" degli sparatutto). Chi viene colpito pero'
// controlla: niente colpi su una vista piu' vecchia di REWIND s (sparato dopo essere gia' sparito
// dietro l'angolo) ne' su un punto dove non e' mai stato (l'altro ha tirato a indovinare oltre
// l'ultimo pacchetto). Idea dei server di gioco (Valve, "Lag Compensation"), riscritta
const REWIND = 0.6, HIST = 1.5;
const COLORS = ['#3ddc84', '#ffb020', '#4fc3ff', '#ff5ca8', '#c38bff', '#ffe14d', '#ff7a45', '#8bf0d0'];
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';       // niente 0/O, 1/I: si dettano a voce

export function newCode() { let s = ''; for (let i = 0; i < 6; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]; return s; }
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
const cleanName = (s) => String(s || '').replace(/[<>&"]/g, '').trim().slice(0, 18) || 'Pilota';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ------------------------------------------------------------ trasporti
// Trystero (rete vera): si carica solo quando serve, cosi' chi gioca da solo non scarica nulla in piu'
async function trysteroRoom(code) {
  const { joinRoom } = await import('trystero');
  const room = joinRoom({ appId: APP_ID, password: 'bds-' + code, maxUsers: MAX_USERS, identity: 'none' }, code);
  const acts = {};
  const act = (n) => acts[n] || (acts[n] = room.makeAction(n));
  return {
    send: (n, data, to) => act(n).send(data, to ? { target: to } : undefined).catch(() => {}),
    on: (n, fn) => act(n).onMessage((d, ctx) => fn(d, ctx.peerId)),
    onJoin: (fn) => room.onPeerJoin((c) => fn(c.peerId)),
    onLeave: (fn) => room.onPeerLeave((c) => fn(c.peerId)),
    onError: (fn) => room.onError((e) => fn(e)),
    leave: () => room.leave().catch(() => {}),
    get self() { return room.selfId || null; },
  };
}
// BroadcastChannel tra schede (solo per le prove)
function localRoom(code) {
  const me = Math.random().toString(36).slice(2, 10), ch = new BroadcastChannel('bds-' + code), H = {}, join = [], leave = [], seen = new Map();
  const post = (m) => ch.postMessage({ ...m, from: me });
  ch.onmessage = (e) => {
    const m = e.data;
    if (!m || m.from === me || (m.to && m.to !== me)) return;
    if (!seen.has(m.from)) { seen.set(m.from, performance.now()); join.forEach((f) => f(m.from)); if (m.n !== 'hello') post({ n: 'hello' }); }
    seen.set(m.from, performance.now());
    if (m.n === 'bye') { seen.delete(m.from); leave.forEach((f) => f(m.from)); return; }
    if (H[m.n]) H[m.n](m.d, m.from);
  };
  post({ n: 'hello' });
  // battito ogni secondo (anche se il gioco disegna pochi fotogrammi)
  const tick = setInterval(() => { post({ n: 'ping' }); const now = performance.now(); for (const [id, t] of seen) if (now - t > 20000) { seen.delete(id); leave.forEach((f) => f(id)); } }, 1000);
  return {
    send: (n, d, to) => post({ n, d, to }), on: (n, fn) => { H[n] = fn; },
    onJoin: (fn) => join.push(fn), onLeave: (fn) => leave.push(fn), onError: () => {},
    leave: () => { post({ n: 'bye' }); clearInterval(tick); ch.close(); },
    self: me,
  };
}

// ------------------------------------------------------------ etichetta col nome
function nameSprite(text, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.font = 'bold 34px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = Math.min(248, g.measureText(text).width + 28);
  g.fillStyle = 'rgba(10,14,18,0.72)'; g.beginPath(); g.roundRect((256 - w) / 2, 6, w, 52, 16); g.fill();
  g.fillStyle = color; g.fillText(text, 128, 33);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, toneMapped: false }));
  s.renderOrder = 10; s.scale.set(4, 1, 1);
  return s;
}

// posti (guidatore compreso)
const SMALL = new Set(['city', 'mini', 'sport', 'c8', 'miata', 'camaro', 'mustang']);
export function seatsOf(spec) {
  if (!spec || spec.kind === 'bike' || spec.kind === 'plane') return 1;
  return SMALL.has(spec.id) || (spec.L || 4.5) < 4.0 ? 2 : 4;
}
const SEAT_NAME = ['', 'davanti', 'dietro a sinistra', 'dietro a destra'];

const lerpAng = (a, b, t) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * t; };

export class Multi {
  constructor(G) {
    this.G = G; this.net = null; this.code = ''; this.peers = new Map(); this.sendT = 0; this.profT = 0; this.t0 = performance.now();
    this.name = cleanName(localStorage.getItem('bds-name') || ('Pilota ' + Math.floor(10 + Math.random() * 89)));
    this.status = 'off'; this.lastProf = '';
    this.pax = []; this.paxVeh = null;            // i miei passeggeri (id per posto 1..3, null = libero)
    this.ride = null; this.rideCar = null;        // io passeggero: { id del guidatore, posto }
    this.asking = null; this.rideOf = new Map();  // richiesta in corso; chi viaggia con chi (per il pannello)
    this.kills = new Map(); this.lastBy = null; this.safeT = 0;   // chi ha steso quanti amici; chi mi ha colpito per ultimo
    this.ui();
  }
  get on() { return !!this.net; }
  now() { return (performance.now() - this.t0) / 1000; }

  // ------------------------------------------------------------ stanza
  async join(code, local = /[?&]rete=locale/.test(location.search)) {
    code = cleanCode(code);
    if (code.length < 4) { this.say('Codice stanza non valido (almeno 4 lettere o cifre)'); return; }
    // la cifratura dell'aggancio vuole una pagina sicura (https, come su GitHub Pages, o file locale)
    if (!local && !(window.isSecureContext && window.crypto && crypto.subtle)) { this.say('Il gioco con gli amici funziona solo dalla pagina https (GitHub Pages)'); return; }
    if (this.net) this.leave(true);
    this.code = code; this.status = 'conn'; this.refresh();
    try { this.net = local ? localRoom(code) : await trysteroRoom(code); }
    catch (e) { console.warn('multigiocatore non disponibile', e); this.status = 'off'; this.code = ''; this.say('Collegamento non riuscito: controlla la connessione e riprova'); this.refresh(); return; }
    const N = this.net;
    N.onJoin((id) => { this.peer(id); this.sendProfile(id); });
    N.onLeave((id) => this.drop(id));
    N.onError((e) => { if (e && e.code === 'room-full') this.say('Stanza piena (massimo ' + MAX_USERS + ' giocatori)'); });
    N.on('p', (d, id) => this.onProfile(id, d));
    N.on('s', (d, id) => this.onState(id, d));
    N.on('c', (d, id) => this.onChat(id, d));
    N.on('r', (d, id) => this.onRide(id, d));
    N.on('h', (d, id) => this.onHit(id, d));
    N.on('k', (d, id) => this.onKill(id, d));
    this.kills = new Map(); this.lastBy = null;
    this.status = 'on';
    try { history.replaceState(null, '', this.link()); } catch (e) { /* file:// */ }
    this.say('👥 Stanza ' + code + ': in attesa degli amici… (O per il pannello)');
    this.refresh();
  }
  leave(quiet = false) {
    if (!this.net) return;
    if (this.ride) this.getOff(true, quiet ? '' : null);
    this.pax = []; this.asking = null;
    this.net.leave(); this.net = null;
    for (const id of [...this.peers.keys()]) this.drop(id, true);
    this.status = 'off'; this.code = '';
    try { const u = new URL(location.href); u.searchParams.delete('stanza'); history.replaceState(null, '', u.href); } catch (e) { /* file:// */ }
    if (!quiet) this.say('Sei uscito dalla stanza');
    this.refresh();
  }
  link() { const u = new URL(location.href); u.searchParams.set('stanza', this.code); u.hash = ''; return u.href; }
  setName(n) { this.name = cleanName(n); try { localStorage.setItem('bds-name', this.name); } catch (e) { /* ignore */ } this.lastProf = ''; }

  // ------------------------------------------------------------ messaggi in arrivo
  peer(id) {
    let P = this.peers.get(id);
    if (!P) {
      const used = new Set([...this.peers.values()].map((q) => q.color));
      P = { id, name: 'Amico', color: COLORS.find((c) => !used.has(c)) || COLORS[this.peers.size % COLORS.length], buf: [], off: null, car: null, model: null, person: null, label: null, spin: 0, ob: null, seen: false };
      this.peers.set(id, P);
      this.refresh();
    }
    return P;
  }
  drop(id, quiet = false) {
    const P = this.peers.get(id);
    if (!P) return;
    const k = this.pax.indexOf(id);
    if (k >= 0) { this.pax[k] = null; this.lastProf = ''; }
    if (this.asking && this.asking.id === id) this.asking = null;
    if (this.ride && this.ride.id === id) this.getOff(true, quiet ? '' : '🚗 ' + P.name + ' è uscito: sei sceso dall\'auto');
    this.removeModel(P);
    if (P.person && P.person.root) this.G.scene.remove(P.person.root);
    this.dropLabel(P);
    this.peers.delete(id);
    this.syncObstacles();
    if (!quiet && P.seen) this.say('👋 ' + P.name + ' è uscito');
    this.refresh();
  }
  onProfile(id, d) {
    if (!d || typeof d !== 'object') return;
    const P = this.peer(id), first = !P.seen;
    P.seen = true;
    const name = cleanName(d.name);
    if (name !== P.name || !P.label) { P.name = name; this.dropLabel(P); P.label = nameSprite(name, P.color); this.G.scene.add(P.label); }
    const spec = CARS.find((c) => c.id === d.car) || CARS[0];
    const key = spec.id + '|' + (d.color || '') + '|' + (d.body || '');
    if (key !== P.carKey) { P.carKey = key; this.removeModel(P); P.spec = spec; P.model = this.buildModel(spec, d.color || null, d.body || null); }
    P.pax = Array.isArray(d.pax) ? d.pax.slice(0, 3).map((q) => (typeof q === 'string' ? q.slice(0, 80) : null)) : [];
    if (!P.person) P.person = new StylePlayer(this.G, COLORS.indexOf(P.color) + 1);
    if (first) { this.say('👥 ' + P.name + ' è entrato nella stanza'); if (this.G.audio && this.G.audio.gunMech) this.G.audio.gunMech('draw'); }
    this.refresh();
  }
  onState(id, d) {
    if (!Array.isArray(d) || d.length < 18 || !d.every((q) => typeof q === 'number' && Number.isFinite(q))) return;
    const P = this.peer(id), now = this.now();
    // orologio dell'altro: lo scarto minimo visto (il pacchetto piu' veloce), che risale piano se cambia
    const off = now - d[0];
    P.off = P.off === null ? off : Math.min(off, P.off + 0.002);
    const b = P.buf;
    if (b.length && d[0] <= b[b.length - 1][0]) return;           // fuori ordine
    b.push(d); if (b.length > 40) b.shift();
  }
  onChat(id, d) {
    const P = this.peers.get(id);
    if (!P || typeof d !== 'string') return;
    this.chatLine(P.name, d.slice(0, 120), P.color);
  }

  // ------------------------------------------------------------ messaggi in uscita
  profile() {
    const pc = this.G.playerCar || {}, v = this.G.vehicle;
    return { name: this.name, car: pc.id || (v && v.spec && v.spec.id) || 'city', color: typeof pc.color === 'string' ? pc.color : null, body: typeof pc.body === 'string' ? pc.body : null, pax: this.pax.map((q) => q || null) };
  }
  sendProfile(to) { if (this.net) this.net.send('p', this.profile(), to); }
  chat(text) {
    text = String(text || '').trim().slice(0, 120);
    if (!text || !this.net) return;
    this.net.send('c', text);
    this.chatLine(this.name + ' (tu)', text, '#ffffff');
  }
  // [t, x,y,z, h,pitch,roll, u, steer, kind(0 auto,1 moto,2 aereo), lean, siren, lights, piedi, px,py,pz, ph, aria, passeggero]
  state() {
    const G = this.G, v = G.vehicle, f = G.foot;
    const kind = v.isPlane ? 2 : v.isBike ? 1 : 0;
    const r2 = (q) => Math.round(q * 100) / 100, r3 = (q) => Math.round(q * 1000) / 1000;
    return [r3(this.now()), r2(v.x), r2(v.y), r2(v.z), r3(v.h), r3(-(v.pitch + (v.dynPitch || 0))), r3((v.roll || 0) + (v.dynRoll || 0)), r2(v.u || 0), r3(v.steer || 0), kind, r3(v.lean || 0),
      G.playerSiren ? 1 : 0, G.lightsOn ? 1 : 0, f.on ? 1 : 0, r2(f.x || 0), r2(f.y || 0), r2(f.z || 0), r3(f.h || 0), f.air ? 1 : 0, this.ride ? 1 : 0];
  }

  // ------------------------------------------------------------ modelli
  buildModel(spec, color, body) {
    let M;
    if (spec.kind === 'plane') M = spec.jet ? buildJetModel(spec, { color }) : buildPlaneModel(spec, { color });
    else if (spec.kind === 'bike') M = buildBikeModel(spec, { color });
    else M = stripLights(buildCarModel(spec, { color, body }));
    M.root.visible = false;
    this.G.scene.add(M.root);
    return M;
  }
  dropLabel(P) {
    if (!P.label) return;
    this.G.scene.remove(P.label);
    P.label.material.map.dispose(); P.label.material.dispose();
    P.label = null;
  }
  removeModel(P) { if (P.model) { this.G.scene.remove(P.model.root); P.model = null; } }

  // stato interpolato all'istante (tempo dell'altro) t
  sample(P, t) {
    const b = P.buf;
    if (!b.length) return null;
    let i = b.length - 1;
    while (i > 0 && b[i - 1][0] > t) i--;
    const B = b[i], A = i > 0 ? b[i - 1] : null;
    if (A && t <= B[0]) {
      const k = Math.max(0, Math.min(1, (t - A[0]) / Math.max(1e-3, B[0] - A[0])));
      const o = A.map((q, j) => q + (B[j] - q) * k);
      for (const j of [4, 17]) o[j] = lerpAng(A[j], B[j], k);
      for (const j of [9, 11, 12, 13, 18, 19]) o[j] = B[j];
      return o;
    }
    // oltre l'ultimo pacchetto: si prosegue per poco con la velocita' (poi si resta fermi)
    const dt = Math.max(0, Math.min(MAX_EXTRA, t - B[0])), o = B.slice();
    o[1] += Math.sin(B[4]) * B[7] * dt; o[3] += Math.cos(B[4]) * B[7] * dt;
    return o;
  }

  // ------------------------------------------------------------ ogni fotogramma
  update(dt) {
    if (!this.net) return;
    const G = this.G;
    if (!G.started || !G.vehicle) return;
    this.sendT -= dt;
    if (this.sendT <= 0) { this.sendT = 1 / SEND_HZ; if (this.peers.size) this.net.send('s', this.state()); }
    // profilo: quando cambia (auto nuova, nome; controllato 4 volte al secondo) e comunque ogni 5 s
    // (chi si perde il primo lo riceve)
    this.profT -= dt; this.profCheck = (this.profCheck || 0) - dt;
    if (this.profCheck <= 0 || this.lastProf === '' || this.profT <= 0) {
      this.profCheck = 0.25;
      const pj = JSON.stringify(this.profile());
      if (pj !== this.lastProf || this.profT <= 0) { this.lastProf = pj; this.profT = 5; this.sendProfile(); }
    }
    const now = this.now();
    this.frameDt = dt;
    // dove sono stato nell'ultimo secondo e mezzo (per controllare i colpi degli amici)
    const me = G.foot.on ? G.foot : G.vehicle, hs = this.hist || (this.hist = []);
    hs.push(now, me.x, me.z);
    while (hs.length > 6 && hs[3] < now - HIST) hs.splice(0, 3);     // (ne restano sempre due: a pochi fotogrammi al secondo servono)
    // i miei passeggeri scendono se cambio veicolo (o se il nuovo non ha posti)
    if (this.pax.some(Boolean) && G.vehicle !== this.paxVeh) {
      for (const id of this.pax) if (id) this.net.send('r', { op: 'kick' }, id);
      this.pax = []; this.lastProf = ''; this.say('Hai cambiato veicolo: i passeggeri sono scesi'); this.refresh();
    }
    if (this.asking && now - this.asking.t > 6) { const A = this.peers.get(this.asking.id); this.asking = null; this.say('Nessuna risposta' + (A ? ' da ' + A.name : '')); }
    // teletrasporti e cambi di partita (mappa, nuova partita, "Raggiungi"): il passaggio finisce
    if (this.ride && !G.foot.on) this.endRide();
    for (const P of this.peers.values()) {
      P.st = P.off === null ? 0 : now - P.off - DELAY;              // il suo orologio: quando l'ho visto cosi'
      const s = P.off === null ? null : this.sample(P, P.st);
      const stale = !P.buf.length || now - P.off - P.buf[P.buf.length - 1][0] > 6;
      P.vis = !!s && !stale;
      if (P.model) P.model.root.visible = P.vis;
      if (P.label) P.label.visible = P.vis;
      if (!s || stale) { if (P.person) P.person.update(dt, { on: false }); P.ob = null; continue; }
      const [, x, y, z, h, pitch, roll, u, steer, kind, lean, , , foot, px, py, pz, ph, air, riding] = s;
      P.x = x; P.y = y; P.z = z; P.h = h; P.py = py; P.u = u; P.foot = !!foot; P.px = px; P.pz = pz; P.kind = kind; P.riding = riding === 1;
      const M = P.model;
      if (M) {
        M.root.position.set(x, y, z);
        M.root.rotation.set(pitch, h, roll + (kind === 1 ? lean : 0), 'YXZ');
        P.spin += u / ((P.spec && P.spec.wheelR) || 0.32) * dt;
        for (const w of M.wheels || []) { w.pivot.rotation.x = P.spin; if (w.front) w.pivot.rotation.y = steer; }
        if (M.bars) M.bars.rotation.y = steer;
        if (M.prop) M.prop.rotation.z += u * dt * 2;
      }
      // a piedi: il personaggio (velocita' dalla differenza tra due posizioni)
      if (P.person) {
        const sp = P.lpx === undefined ? 0 : Math.hypot(px - P.lpx, pz - P.lpz) / Math.max(1e-3, dt);
        P.fsp = (P.fsp || 0) + (Math.min(8, sp) - (P.fsp || 0)) * Math.min(1, dt * 6);
        P.lpx = px; P.lpz = pz;
        P.person.update(dt, { on: !!foot && !P.riding, x: px, y: py, z: pz, h: ph, speed: P.fsp, air: !!air, armed: false });
      }
      if (P.label) {
        if (foot) P.label.position.set(px, py + 2.4, pz); else P.label.position.set(x, y + (kind === 2 ? 4.5 : 2.6), z);
        const d = Math.hypot((foot ? px : x) - G.camera.position.x, (foot ? pz : z) - G.camera.position.z);
        const k = Math.max(1, Math.min(14, d / 22));
        P.label.scale.set(4 * k, k, 1);
      }
      // ostacolo per la fisica: l'auto (anche parcheggiata mentre l'amico e' a piedi; in volo no)
      const sp = P.spec || {}, L = sp.L || 4.2, W = sp.W || 1.8;
      P.ob = kind === 2 && y - G.terrain.height(x, z) > 3 ? null : { friend: P, x, z, h, speed: u, type: 'car', box: { halfL: L / 2, halfW: W / 2 } };
    }
    this.seatLabels();
    // io passeggero: il personaggio (nascosto) segue l'auto dell'amico, la telecamera lo insegue
    if (this.ride) {
      const P = this.peers.get(this.ride.id), f = G.foot;
      if (P && P.vis) {
        const sp = P.spec || {}, C = this.rideCar;
        if (C && Math.hypot(P.x - C.x, P.z - C.z) > 150) G.camInit = true;        // l'amico si e' teletrasportato
        this.rideCar = { x: P.x, y: P.y, z: P.z, h: P.h, u: P.u, W: sp.W || 1.8, L: sp.L || 4.2, H: sp.H || 1.5 };
        f.x = P.x; f.y = P.y; f.z = P.z; f.h = P.h; f.u = P.u; f.air = false; f.vy = 0; f.sprint = false;
      }
    }
    this.syncObstacles();
    this.uiT = (this.uiT || 0) - dt;
    if (this.uiT <= 0 && this.panelOpen) { this.uiT = 0.5; this.refreshList(); }
  }
  syncObstacles() {
    const T = this.G.traffic;
    if (!T) return;
    const L = [];
    for (const P of this.peers.values()) if (P.ob) L.push(P.ob);
    T.friends = L;
  }
  blips() {
    const out = [];
    for (const P of this.peers.values()) if (P.model && P.model.root.visible) out.push({ x: P.foot ? P.px : P.x, z: P.foot ? P.pz : P.z, c: P.color, r: 8 });
    return out;
  }

  // raggiungere un amico: dietro di lui sulla strada piu' vicina (a piedi: accanto)
  goTo(id) {
    const G = this.G, P = this.peers.get(id), v = G.vehicle;
    if (!P || P.x === undefined) return;
    if (this.ride) this.endRide();
    const tx = P.foot ? P.px : P.x, tz = P.foot ? P.pz : P.z, h = P.h || 0;
    let x = tx - Math.sin(h) * 12, z = tz - Math.cos(h) * 12, hh = h;
    const nr = G.roads.nearest(x, z, 120, (w) => w.drivable && !(w.flags & 12));
    if (nr && !v.isPlane) { x = nr.px; z = nr.pz; const a = Math.atan2(nr.dx, nr.dz); hh = Math.cos(a - h) >= 0 ? a : a + Math.PI; }
    G.foot.on = false;
    v.place(x, z, hh); v.u = v.v = v.w = 0;
    if (v.isPlane) v.pendingLaunch = true;
    G.traffic.clear(); G.camInit = true; G.loadingWorld = true;
    this.say('📍 Da ' + P.name);
    this.toggle(false);
  }

  // ------------------------------------------------------------ passaggi in auto
  // nomi dei passeggeri impilati sopra l'auto (di un amico o la mia); i loro personaggi restano nascosti
  seatLabels() {
    const G = this.G, rideOf = new Map();
    const stack = (driverName, pax, x, y, z, base) => {
      let j = 0;
      for (const id of pax || []) {
        const Q = id && this.peers.get(id);
        if (!Q) continue;
        rideOf.set(id, driverName);
        if (Q.label) { Q.label.visible = true; Q.label.position.set(x, y + base + 0.95 * j, z); }
        j++;
      }
    };
    for (const P of this.peers.values()) if (P.vis && P.pax && P.pax.length) stack(P.name, P.pax, P.x, P.y, P.z, (P.kind === 2 ? 4.5 : 2.6) + 0.95);
    const v = G.vehicle;
    if (v && this.pax.some(Boolean)) stack('te', this.pax, v.x, v.y, v.z, 2.4);
    if (this.ride) { const D = this.peers.get(this.ride.id); if (D) rideOf.set('me', D.name); }
    this.rideOf = rideOf;
  }
  // l'auto di un amico piu' vicina al personaggio (solo auto con piu' di un posto)
  nearCar(f) {
    let best = null;
    for (const P of this.peers.values()) {
      if (!P.vis || P.kind !== 0 || !P.model || seatsOf(P.spec) < 2) continue;
      const d = Math.hypot(P.x - f.x, P.z - f.z) - ((P.spec && P.spec.W) || 1.8) / 2;
      if (!best || d < best.d) best = { P, d };
    }
    return best;
  }
  hint() {
    const G = this.G;
    if (!this.net) return '';
    if (this.ride) { const D = this.peers.get(this.ride.id); return '🚗 A bordo con ' + (D ? D.name : 'un amico') + ' — F per scendere'; }
    if (!G.foot.on) return '';
    const c = this.nearCar(G.foot);
    if (!c || c.d > 2.6) return '';
    const free = seatsOf(c.P.spec) - 1 - (c.P.pax || []).filter(Boolean).length;
    return free > 0 ? '🚗 F per salire sull\'auto di ' + c.P.name : 'L\'auto di ' + c.P.name + ' è piena';
  }
  board(P) {
    const G = this.G;
    if (!this.net || this.asking) return;
    if (Math.abs(P.u || 0) > 2.5) { this.say('Aspetta che l\'auto di ' + P.name + ' si fermi'); return; }
    if (G.weapons && G.weapons.drawn) G.weapons.holster();
    this.asking = { id: P.id, t: this.now() };
    this.net.send('r', { op: 'in' }, P.id);
    this.say('🚗 Sali sull\'auto di ' + P.name + '…');
  }
  onRide(id, d) {
    if (!d || typeof d !== 'object' || !this.net) return;
    const G = this.G, P = this.peers.get(id), name = P ? P.name : 'Un amico';
    if (d.op === 'in') {                             // un amico chiede un posto: decido io (guido io)
      let k = this.pax.indexOf(id);
      const v = G.vehicle, n = seatsOf(v && v.spec) - 1;
      if (this.ride || !v || v.isPlane || v.isBike || n < 1) { this.net.send('r', { op: 'no', why: 'seats' }, id); return; }
      if (k < 0) {
        if (this.paxVeh !== v) { this.pax = []; this.paxVeh = v; }
        for (let i = 0; i < n && k < 0; i++) if (!this.pax[i]) k = i;
        if (k < 0) { this.net.send('r', { op: 'no', why: 'full' }, id); return; }
        while (this.pax.length < k) this.pax.push(null);
        this.pax[k] = id; this.lastProf = '';
        this.say('🚗 ' + name + ' è salito in auto (' + (this.pax.filter(Boolean).length + 1) + '/' + (n + 1) + ')');
      }
      this.net.send('r', { op: 'ok', seat: k + 1 }, id);
      this.sendProfile();
      this.refresh();
    } else if (d.op === 'out') {
      const k = this.pax.indexOf(id);
      if (k >= 0) { this.pax[k] = null; this.lastProf = ''; this.sendProfile(); this.say('🚗 ' + name + ' è sceso'); this.refresh(); }
    } else if (d.op === 'ok') {
      if (!this.asking || this.asking.id !== id || !P) return;
      this.asking = null;
      if (!G.foot.on) { this.net.send('r', { op: 'out' }, id); return; }   // nel frattempo e' salito altrove: il posto si libera
      this.ride = { id, seat: Math.max(1, Math.min(3, d.seat | 0)) };
      this.rideCar = null;
      // a bordo di un amico la polizia ti perde di vista (il passeggero non e' un bersaglio a piedi)
      if (G.police && (G.police.heat > 0 || G.police.stars > 0)) { G.police.reset(6); if (G.copFire && G.copFire.clearOfficers) G.copFire.clearOfficers(); }
      G.camInit = true; G.orbit.yaw = 0; G.orbit.pitch = 0;
      this.say('🚗 A bordo con ' + name + ' (posto ' + SEAT_NAME[this.ride.seat] + ') — F per scendere');
      this.refresh();
    } else if (d.op === 'no') {
      if (!this.asking || this.asking.id !== id) return;
      this.asking = null;
      this.say(d.why === 'full' ? 'L\'auto di ' + name + ' è piena' : name + ' non può portare passeggeri adesso');
    } else if (d.op === 'kick') {
      if (this.ride && this.ride.id === id) this.getOff(true, '🚗 ' + name + ' ha cambiato veicolo: sei sceso');
    }
  }
  // scendere: accanto al proprio posto (ad auto quasi ferma, salvo force)
  getOff(force = false, msg = null) {
    const R = this.ride;
    if (!R) return;
    const C = this.rideCar, G = this.G, f = G.foot;
    if (!force && C && Math.abs(C.u) > 3) { this.say('Aspetta che l\'auto rallenti per scendere'); return; }
    this.endRide();
    if (C) {
      const side = R.seat === 2 ? 1 : -1, fwd = R.seat === 1 ? 0.3 : -0.8, off = C.W / 2 + 0.75;
      const lx = Math.cos(C.h), lz = -Math.sin(C.h), fx = Math.sin(C.h), fz = Math.cos(C.h);
      f.x = C.x + lx * side * off + fx * fwd; f.z = C.z + lz * side * off + fz * fwd; f.h = C.h;
      f.y = G.roads.surfaceAt(f.x, f.z, C.y + 2).h;
    }
    f.on = true; f.u = 0; f.us = 0; f.air = false; f.vy = 0; f.land = 0; f.vault = 0;
    G.camInit = true; G.orbit.yaw = 0; G.footCamY = undefined;
    if (msg !== '') this.say(msg || '🚗 Sei sceso — F per salire su un veicolo');
  }
  endRide() {
    const R = this.ride;
    if (!R) return;
    this.ride = null; this.rideCar = null;
    if (this.net) this.net.send('r', { op: 'out' }, R.id);
    this.refresh();
  }

  // ------------------------------------------------------------ spari tra amici
  // chi spara decide se ha colpito (sul suo schermo) e manda il danno a chi e' stato colpito: a piedi
  // l'amico, sul veicolo chi e' a bordo (guidatore e passeggeri)
  shotFriend(P, foot, dmg, dir) {
    if (!this.net || !(dmg > 0)) return;
    const ids = foot ? [P.id] : (P.foot ? [] : [P.id]).concat((P.pax || []).filter((q) => q && this.peers.has(q)));
    const r = (q) => Math.round(q * 100) / 100;
    // con la vista che avevo: l'istante (orologio dell'amico) e il punto dove l'ho preso
    const m = { dmg: r(dmg), dx: r(dir.x), dz: r(dir.z), t: Math.round(P.st * 1000) / 1000, x: r(foot ? P.px : P.x), z: r(foot ? P.pz : P.z) };
    for (const id of ids) this.net.send('h', m, id);
  }
  onHit(id, d) {
    const G = this.G, C = G.copFire, P = this.peers.get(id);
    if (!d || typeof d !== 'object' || !P || !C || !G.started || C.pending || this.now() < this.safeT) return;
    const dmg = Math.max(0, Math.min(40, +d.dmg || 0));
    if (!dmg) return;
    if (!this.fair(d, id)) return;
    const dx = Math.max(-1, Math.min(1, +d.dx || 0)), dz = Math.max(-1, Math.min(1, +d.dz || 0));
    const f = G.foot, me = f.on ? f : G.vehicle;
    this.lastBy = id;
    C.hurtPlayer(dmg, new THREE.Vector3(dx, 0, dz), new THREE.Vector3(me.x, me.y + 1.2, me.z), P.name);
  }
  // il colpo e' giusto? Vista non troppo vecchia, e io in quel momento ero davvero li' (a bordo di
  // un amico conta solo il tempo: la mia posizione la decide la sua auto)
  fair(d, id) {
    if (typeof d.t !== 'number') return true;                       // versione vecchia del gioco
    // (su un telefono lento il messaggio puo' aspettare la fine di un fotogramma lungo)
    const now = this.now(), age = now - d.t;
    this.lastAge = age;
    if (!(age < REWIND + Math.min(0.25, this.frameDt || 0) && age > -0.25)) { this.lateHits = (this.lateHits || 0) + 1; return false; }
    if (this.ride || typeof d.x !== 'number' || typeof d.z !== 'number') return true;
    const hs = this.hist || [], v = this.G.vehicle, car = !this.G.foot.on;
    if (!hs.length) return true;
    // dov'ero all'istante t: tra i due fotogrammi che lo comprendono (o l'unico che c'e')
    let i = 0;
    while (i + 3 < hs.length - 3 && hs[i + 3] < d.t) i += 3;
    const j = Math.min(i + 3, hs.length - 3);
    const k = j === i ? 0 : Math.max(0, Math.min(1, (d.t - hs[i]) / Math.max(1e-3, hs[j] - hs[i])));
    const x = hs[i + 1] + (hs[j + 1] - hs[i + 1]) * k, z = hs[i + 2] + (hs[j + 2] - hs[i + 2]) * k;
    const tol = car ? 2.5 + Math.abs(v.u || 0) * 0.12 : 1.6;
    if (Math.hypot(x - d.x, z - d.z) < tol) return true;
    this.wrongHits = (this.wrongHits || 0) + 1;
    return false;
  }
  // io steso da un amico (da src/copfire.js): lo si dice a tutti e per qualche secondo dopo la
  // ripartenza non si viene colpiti
  killed() {
    const by = this.lastBy;
    if (this.ride) this.endRide();
    this.safeT = this.now() + 5;
    if (!this.net || !by) return;
    this.net.send('k', { by });
    this.onKill(null, { by });
  }
  onKill(id, d) {
    if (!d || typeof d.by !== 'string') return;
    const self = this.net && this.net.self, mine = d.by === self;
    const shooter = mine ? null : this.peers.get(d.by), victim = id === null ? null : this.peers.get(id);
    if (id !== null && !victim) return;
    const key = mine ? 'me' : d.by;
    this.kills.set(key, (this.kills.get(key) || 0) + 1);
    const sn = mine ? 'Tu' : shooter ? shooter.name : 'Qualcuno', vn = victim ? victim.name : 'te';
    this.chatLine('💥', victim ? sn + (mine ? ' hai steso ' : ' ha steso ') + vn : sn + ' ti ha steso', mine ? '#ffffff' : shooter ? shooter.color : '#ffffff');
    if (mine && victim) { this.say('💥 Hai steso ' + victim.name + '!'); if (this.G.weapons) this.G.weapons.marker(3); }
    this.refresh();
  }

  // ------------------------------------------------------------ interfaccia
  say(msg) { if (this.G.toast) this.G.toast(msg, 2600); }
  ui() {
    const $ = (id) => document.getElementById(id);
    this.el = $('friends'); this.log = $('chatlog');
    if (!this.el) return;
    $('fr-name').value = this.name;
    $('fr-name').addEventListener('change', (e) => { this.setName(e.target.value); e.target.value = this.name; });
    $('fr-create').onclick = () => { this.setName($('fr-name').value); this.join(newCode()); };
    $('fr-join').onclick = () => { this.setName($('fr-name').value); this.join($('fr-code').value); };
    $('fr-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('fr-join').click(); });
    $('fr-leave').onclick = () => this.leave();
    $('fr-close').onclick = () => this.toggle(false);
    $('fr-copy').onclick = () => {
      const l = this.link();
      const done = () => { $('fr-copy').textContent = '✔ Copiato'; setTimeout(() => { $('fr-copy').textContent = '📋 Copia il link'; }, 1500); };
      if (navigator.share && this.G.touch && this.G.touch.on) navigator.share({ title: 'Brianza Driving Simulator', text: 'Giochiamo insieme! Stanza ' + this.code, url: l }).catch(() => {});
      else if (navigator.clipboard) navigator.clipboard.writeText(l).then(done, () => prompt('Copia il link', l));
      else prompt('Copia il link', l);
    };
    const send = () => { const i = $('fr-msg'); this.chat(i.value); i.value = ''; };
    $('fr-send').onclick = send;
    $('fr-msg').addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); if (e.key === 'Escape') this.toggle(false); });
    // la lista si ridisegna due volte al secondo: il pulsante risponde al primo tocco (un "click"
    // andrebbe perso se la riga viene rifatta tra la pressione e il rilascio)
    $('fr-list').addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-go]'); if (b) { e.preventDefault(); this.goTo(b.dataset.go); } });
    this.refresh();
  }
  toggle(open = !this.panelOpen) {
    if (!this.el) return;
    this.panelOpen = open;
    this.el.classList.toggle('hidden', !open);
    if (open) { this.refresh(); setTimeout(() => { const i = document.getElementById(this.net ? 'fr-msg' : 'fr-code'); if (i && !(this.G.touch && this.G.touch.on)) i.focus(); }, 50); }
    else if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }
  refresh() {
    if (!this.el) return;
    const $ = (id) => document.getElementById(id), on = !!this.net;
    if (document.activeElement !== $('fr-name')) $('fr-name').value = this.name;
    $('fr-off').classList.toggle('hidden', on);
    $('fr-on').classList.toggle('hidden', !on);
    if (on) { $('fr-room').textContent = this.code; $('fr-url').textContent = this.link(); }
    const n = [...this.peers.values()].filter((P) => P.seen).length;
    const hud = $('fr-hud');
    let car = '';
    if (this.ride) { const D = this.peers.get(this.ride.id); car = ' · 🚗 con ' + (D ? D.name : 'un amico'); }
    else if (this.pax.some(Boolean)) car = ' · 🚗 ' + (this.pax.filter(Boolean).length + 1) + '/' + seatsOf(this.G.vehicle && this.G.vehicle.spec);
    if (hud) { hud.classList.toggle('hidden', !on); hud.textContent = '👥 ' + this.code + ' · ' + (n ? n + (n === 1 ? ' amico' : ' amici') : 'in attesa…') + car; }
    this.refreshList();
  }
  refreshList() {
    const el = document.getElementById('fr-list');
    if (!el) return;
    const G = this.G, me = G.foot && G.foot.on ? G.foot : G.vehicle, L = [...this.peers.values()].filter((P) => P.seen);
    if (!L.length) { el.innerHTML = '<div class="fr-empty">Nessun amico collegato. Manda il link: chi lo apre entra qui.</div>'; return; }
    const mine = this.kills.get('me') || 0;
    el.innerHTML = (mine ? `<div class="fr-empty">Hai steso ${mine} ${mine === 1 ? 'amico' : 'amici'} 💥</div>` : '') + L.map((P) => {
      const d = me && P.x !== undefined ? Math.hypot((P.foot ? P.px : P.x) - me.x, (P.foot ? P.pz : P.z) - me.z) : null;
      const dist = d === null ? '…' : d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(1) + ' km';
      const R = this.rideOf.get(P.id);
      const what = R ? '🚗 con ' + R : P.foot ? 'a piedi' : P.spec ? P.spec.name + (P.pax && P.pax.some(Boolean) ? ' · ' + (P.pax.filter(Boolean).length + 1) + '/' + seatsOf(P.spec) : '') : '';
      const k = this.kills.get(P.id) || 0;
      return `<div class="fr-row"><span class="fr-dot" style="background:${P.color}"></span><b>${esc(P.name)}</b><span class="fr-what">${esc(what)} · ${dist}${k ? ' · 💥 ' + k : ''}</span><button data-go="${esc(P.id)}">📍 Raggiungi</button></div>`;
    }).join('');
  }
  chatLine(who, text, color) {
    if (!this.log) return;
    const d = document.createElement('div');
    d.innerHTML = `<b style="color:${color}">${esc(who)}</b> ${esc(text)}`;
    this.log.appendChild(d);
    while (this.log.children.length > 6) this.log.firstChild.remove();
    setTimeout(() => { d.classList.add('old'); }, 12000);
    setTimeout(() => { d.remove(); }, 13000);
  }
}
