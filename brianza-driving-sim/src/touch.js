// Comandi touch per smartphone e tablet (dicembre 2026).
//
// Si comportano come un gamepad in piu': ogni fotogramma Input.read() chiama apply(), che scrive gli
// stessi valori del gamepad (sterzo, gas, freno, stick, azioni). Il resto del gioco quindi non deve
// distinguere tra tastiera, gamepad e dita.
//  - meta' sinistra dello schermo: levetta che compare dove si appoggia il pollice
//    (in auto sterza, a piedi cammina e gira, in aereo inclina e cabra);
//  - resto dello schermo: trascinando si gira la telecamera (con l'arma in mano si mira);
//  - pulsanti a destra, diversi in auto, a piedi (con e senza arma) e in aereo;
//  - fila in alto: pausa, mappa, lavori, visuale, e "Entra" vicino a un negozio.
// Si accende da solo sui dispositivi touch (o con ?touch=1 nell'indirizzo) e anche al primo tocco
// sullo schermo di un portatile con il touch.

const BTN = {
  // id: [etichetta, tipo ('hold' tenuto, 'tap' a scatto, 'toggle'), classe di posizione]
  gas: ['▲<small>GAS</small>', 'hold', 'b-gas'],
  brake: ['▼<small>FRENO</small>', 'hold', 'b-brake'],
  handbrake: ['<small>FRENO A MANO</small>', 'hold', 'b-hand'],
  exit: ['🚪<small>SCENDI</small>', 'tap', 'b-exit'],
  horn: ['📯', 'hold', 'b-horn'],
  reset: ['🔧', 'tap', 'b-reset'],
  enter: ['🚗<small>SALI</small>', 'tap', 'b-exit'],
  jump: ['⤴<small>SALTA</small>', 'hold', 'b-brake'],
  sprint: ['🏃<small>CORRI</small>', 'hold', 'b-gas'],
  weapon: ['🔫', 'tap', 'b-horn'],
  aim: ['🎯<small>MIRA</small>', 'toggle', 'b-hand'],
  fire: ['💥<small>SPARA</small>', 'hold', 'b-gas'],
  reload: ['🔄', 'tap', 'b-reset'],
  pgas: ['▲<small>MOTORE</small>', 'hold', 'b-gas'],
  pbrake: ['▼<small>MOTORE</small>', 'hold', 'b-brake'],
  rocket: ['🚀<small>RAZZI</small>', 'hold', 'b-hand'],
};
const MODES = {
  car: ['gas', 'brake', 'handbrake', 'exit', 'horn', 'reset'],
  foot: ['sprint', 'jump', 'enter', 'weapon'],
  armed: ['fire', 'jump', 'aim', 'weapon', 'reload', 'enter'],
  plane: ['pgas', 'pbrake', 'exit', 'reset'],
  jet: ['pgas', 'pbrake', 'rocket', 'exit', 'reset'],
};
const TOP = [['pause', '⏸'], ['map', '🗺'], ['jobs', '📱'], ['camera', '🎥'], ['near', '🛒 Entra']];
const R = 58;            // raggio della levetta (px)

export const touchWanted = () => /[?&]touch=1/.test(location.search) || (navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches);

export class TouchControls {
  constructor(G) {
    this.G = G;
    this.on = false;
    this.stick = null;        // {id, ox, oy, x, y}
    this.look = null;         // {id, x, y}
    this.lookDX = 0; this.lookDY = 0;
    this.held = new Set(); this.taps = new Set(); this.aimOn = false;
    this.mode = '';
    const el = this.el = document.createElement('div');
    el.id = 'touch'; el.className = 'hidden';
    el.innerHTML = `<div class="t-stick hidden"><i></i></div><div class="t-btns"></div><div class="t-top"></div>`;
    document.body.appendChild(el);
    this.stickEl = el.querySelector('.t-stick'); this.knob = this.stickEl.firstChild;
    this.btnsEl = el.querySelector('.t-btns'); this.topEl = el.querySelector('.t-top');
    for (const [id, label] of TOP) {
      const b = document.createElement('button'); b.className = 't-tb t-' + id; b.innerHTML = label; b.dataset.id = id;
      this.bindButton(b, id, 'tap'); this.topEl.appendChild(b);
    }
    // levetta e sguardo: sull'intero strato (i pulsanti fermano i loro tocchi)
    el.addEventListener('pointerdown', (e) => this.down(e));
    el.addEventListener('pointermove', (e) => this.move(e));
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, (e) => this.up(e));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    // iOS: niente zoom con due dita o doppio tocco
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    // portatile con il touch: si accende al primo tocco sul gioco
    addEventListener('touchstart', () => { if (!this.on && G.started) this.enable(); }, { passive: true });
    if (touchWanted()) this.enable();
  }

  enable() {
    this.on = true;
    document.body.classList.add('touch');
    this.el.classList.toggle('hidden', !this.G.started);
  }
  // in partita lo strato e' visibile; nel menu, nella mappa e in pausa no (lo coprono comunque)
  show(v) { if (this.on) this.el.classList.toggle('hidden', !v); if (!v) this.release(); }
  release() { this.stick = null; this.look = null; this.held.clear(); this.stickEl.classList.add('hidden'); for (const b of this.el.querySelectorAll('.down')) b.classList.remove('down'); }

  bindButton(b, id, kind) {
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      try { b.setPointerCapture(e.pointerId); } catch (er) { /* niente cattura */ }
      b.classList.add('down');
      if (kind === 'hold') this.held.add(id);
      else if (kind === 'toggle') { this.aimOn = !this.aimOn; b.classList.toggle('on', this.aimOn); }
      else this.taps.add(id);
      if (navigator.vibrate) try { navigator.vibrate(8); } catch (er) { /* niente vibrazione */ }
    });
    const off = (e) => { e.stopPropagation(); b.classList.remove('down'); if (kind === 'hold') this.held.delete(id); };
    b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off);
  }

  down(e) {
    e.preventDefault();
    try { this.el.setPointerCapture(e.pointerId); } catch (er) { /* niente cattura */ }
    if (!this.stick && e.clientX < innerWidth * 0.45 && e.clientY > innerHeight * 0.3) {
      this.stick = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 };
      this.stickEl.style.left = e.clientX + 'px'; this.stickEl.style.top = e.clientY + 'px';
      this.stickEl.classList.remove('hidden'); this.knob.style.transform = 'translate(-50%,-50%)';
    } else if (!this.look) this.look = { id: e.pointerId, x: e.clientX, y: e.clientY };
  }
  move(e) {
    const s = this.stick;
    if (s && e.pointerId === s.id) {
      let dx = e.clientX - s.ox, dy = e.clientY - s.oy;
      const d = Math.hypot(dx, dy);
      if (d > R) { dx *= R / d; dy *= R / d; }
      s.x = dx / R; s.y = dy / R;
      this.knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      return;
    }
    const l = this.look;
    if (l && e.pointerId === l.id) { this.lookDX += e.clientX - l.x; this.lookDY += e.clientY - l.y; l.x = e.clientX; l.y = e.clientY; }
  }
  up(e) {
    if (this.stick && e.pointerId === this.stick.id) { this.stick = null; this.stickEl.classList.add('hidden'); }
    if (this.look && e.pointerId === this.look.id) this.look = null;
  }

  // pulsanti giusti per quello che si sta facendo
  layout() {
    const G = this.G, f = G.foot, v = G.vehicle;
    const mode = f && f.on ? (G.weapons && G.weapons.drawn ? 'armed' : 'foot') : v && v.isPlane ? (v.spec && v.spec.jet ? 'jet' : 'plane') : 'car';
    if (mode !== this.mode) {
      this.mode = mode; this.held.clear(); if (mode !== 'armed') this.aimOn = false;
      this.btnsEl.innerHTML = '';
      for (const id of MODES[mode]) {
        const [label, kind, cls] = BTN[id];
        const b = document.createElement('button'); b.className = 't-b ' + cls; b.innerHTML = label;
        this.bindButton(b, id, kind); this.btnsEl.appendChild(b);
      }
    }
    // "Entra" solo vicino a distributori, officine e concessionari
    const near = G.career && G.career.near && !G.career.panel;
    this.topEl.querySelector('.t-near').classList.toggle('hidden', !near);
    if (near) this.topEl.querySelector('.t-near').innerHTML = { fuel: '⛽ Entra', garage: '🔧 Entra', dealer: '🚗 Entra', job: '▶ Inizia ' + (G.career.near.offer ? G.career.near.offer.icon : ''), escort: '💋 Fai salire' }[G.career.near.kind] || '🛒 Entra';
  }

  // valori del gamepad virtuale dentro l'uscita di Input.read()
  apply(out) {
    if (!this.on || !this.G.started) { this.taps.clear(); this.lookDX = this.lookDY = 0; return; }
    this.layout();
    const s = this.stick, h = this.held, m = this.mode;
    const sx = s ? s.x : 0, sy = s ? s.y : 0;
    const curve = (a) => Math.sign(a) * Math.min(1, Math.pow(Math.abs(a), 1.4) * 1.08);
    if (m === 'car' || m === 'plane' || m === 'jet') {
      if (Math.abs(sx) > 0.05) out.steer = -curve(sx);
      if (m === 'plane' || m === 'jet') { if (Math.abs(sy) > 0.08) out.padPitch = sy; if (h.has('pgas')) out.padThr = 1; if (h.has('pbrake')) out.padBrk = 1; if (h.has('rocket')) out.jump = true; }
      else {
        if (h.has('gas')) out.throttle = 1;
        if (h.has('brake')) out.brake = 1;
        if (h.has('handbrake')) { out.handbrake = 1; out.padR1 = true; }
        if (h.has('horn')) out.horn = true;
      }
    } else {
      // a piedi: levetta avanti/indietro cammina, di lato gira (con l'arma si sposta di lato)
      if (Math.abs(sy) > 0.25) out.padPitch = sy;
      if (Math.abs(sx) > 0.2) out.steer = -curve(sx) * 0.9;
      if (h.has('sprint') || (sy < -0.97 && m === 'foot')) out.sprint = true;
      if (h.has('jump')) out.jump = true;
      if (m === 'armed') { if (this.aimOn) out.padBrk = 1; if (h.has('fire')) out.padThr = 1; }
    }
    // tocchi: azioni a scatto
    const T = this.taps;
    if (T.has('exit') || T.has('enter')) out.actions.add('exit');
    if (T.has('reset')) out.actions.add('reset');
    if (T.has('reload')) out.actions.add('reload');
    if (T.has('pause')) out.actions.add('pause');
    if (T.has('map')) out.actions.add('map');
    if (T.has('jobs')) { if (this.G.career && this.G.career.panel) this.G.career.close(); else out.actions.add('jobs'); }
    if (T.has('camera')) out.actions.add('camera');
    if (T.has('near')) out.actions.add('lights');
    // arma: un tocco breve come LB/L1 (estrae, passa alla successiva, dopo l'ultima rinfodera)
    if (T.has('weapon')) out.weaponHeld = true;
    T.clear();
    // sguardo: pixel trascinati da questo fotogramma (telecamera o mira)
    out.lookDX = this.lookDX; out.lookDY = this.lookDY; this.lookDX = this.lookDY = 0;
    out.touch = true;
  }
}
