// Animali: uccelli posati su alberi, recinzioni e marciapiedi; gatti e cani nei cortili e per strada.
// Modelli e animazioni: campione gratuito "Free Low-Poly Animals" di Vuena (CC0, data/animals/, vedi
// tools/import-animals.mjs): gatto, volpe (qui un cane tipo volpino, ricolorato) e gufo (gli uccelli:
// piccoli, in colori da piccione, passero, merlo o gufo).
// Comportamento semplice:
//  - uccelli: becchettano e si guardano attorno; volano via se ti avvicini, se passa un'auto veloce o
//    se si spara vicino, e spariscono; colpiti cadono a terra;
//  - gatti e cani: girano attorno a casa (cortile) o lungo il marciapiede, si siedono, annusano;
//    scappano di corsa da auto e spari; colpiti o investiti muoiono e restano a terra un po'.
// Si possono colpire con le armi (src/weapons.js: trace e impact, tipo 'animal').
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { loadData } from './data.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const KINDS = {
  // scala, raggio e altezza per i colpi, velocita' (passo, corsa)
  cat: { file: 'cat', scale: 0.85, r: 0.24, h: 0.45, walk: 0.9, run: 4.2 },
  dog: { file: 'fox', scale: 1.0, r: 0.27, h: 0.6, walk: 1.2, run: 5.0 },
  bird: { file: 'owl', scale: 0.42, r: 0.2, h: 0.32, walk: 0.3, run: 0 },
};
// varianti di colore (filtri sulla texture dipinta)
const TINTS = {
  cat: ['none', 'saturate(0) brightness(0.85)', 'saturate(0) brightness(0.32)', 'saturate(0.45) brightness(1.25)', 'sepia(0.4) saturate(0.6) brightness(0.75)'],
  // cani: niente arancione da volpe (marrone scuro, dorato, nero, bianco-grigio, cioccolato)
  dog: ['saturate(0.35) brightness(0.55) hue-rotate(-12deg)', 'saturate(0.8) brightness(1.15) hue-rotate(22deg)', 'saturate(0) brightness(0.3)', 'saturate(0.08) brightness(1.45)', 'saturate(0.45) brightness(0.4) hue-rotate(-20deg)'],
  bird: ['saturate(0.1) brightness(0.95) hue-rotate(190deg)', 'saturate(0.6) brightness(0.85)', 'saturate(0) brightness(0.3)', 'none', 'saturate(0.15) brightness(1.15)'],
};
const N_BIRDS = 18, N_PETS = 10, R_BIRDS = 75, R_PETS = 95;

export class Fauna {
  constructor(G) {
    this.G = G; this.list = []; this.t = 0; this.scanT = 0; this.lib = null; this.mats = {};
    const L = new GLTFLoader();
    Promise.all(['cat', 'fox', 'owl'].map(async (f) => { const buf = await loadData('animal_' + f, `data/animals/${f}.js`); return [f, await L.parseAsync(buf, '')]; }))
      .then((res) => { this.lib = Object.fromEntries(res.map(([f, g]) => [f, { scene: g.scene, clips: Object.fromEntries(g.animations.map((c) => [c.name, c])) }])); })
      .catch((e) => console.warn('animali non caricati', e));
  }
  // materiale cartoon con la texture ricolorata (uno per variante)
  material(kind, ti) {
    const key = kind + ti;
    if (this.mats[key]) return this.mats[key];
    const src = this.lib[KINDS[kind].file].scene; let base = null;
    src.traverse((o) => { if (o.isMesh && !base) base = o.material; });
    let map = base.map;
    const f = TINTS[kind][ti];
    if (map && map.image && f !== 'none') {
      const im = map.image, c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
      const x = c.getContext('2d'); x.filter = f; x.drawImage(im, 0, 0);
      map = new THREE.CanvasTexture(c); map.flipY = base.map.flipY; map.colorSpace = THREE.SRGBColorSpace;
    }
    return (this.mats[key] = new THREE.MeshLambertMaterial({ map }));
  }
  make(kind, x, y, z, h, home) {
    const K = KINDS[kind], L = this.lib[K.file], ti = Math.floor(Math.random() * TINTS[kind].length);
    const root = skClone(L.scene);
    root.scale.setScalar(K.scale * (kind === 'dog' ? rnd(0.9, 1.25) : kind === 'cat' ? rnd(0.9, 1.08) : rnd(0.8, 1.15)));
    const mat = this.material(kind, ti);
    root.traverse((o) => { if (o.isMesh) { o.material = mat; o.castShadow = kind !== 'bird'; o.frustumCulled = false; } });
    root.position.set(x, y, z); root.rotation.y = h;
    this.G.scene.add(root);
    const mixer = new THREE.AnimationMixer(root), act = {};
    for (const [n, c] of Object.entries(L.clips)) act[n] = mixer.clipAction(c);
    for (const n of ['death', 'hit', 'jump']) if (act[n]) { act[n].setLoop(THREE.LoopOnce, 1); act[n].clampWhenFinished = true; }
    const a = { kind, root, mixer, act, cur: null, x, y, z, h, home: home || [x, z], state: 'idle', t: rnd(1, 4), alive: true, r: K.r * root.scale.x / K.scale, hgt: K.h * root.scale.x / K.scale, vy: 0, perch: kind === 'bird' && home && home.perch };
    this.play(a, kind === 'bird' ? 'idle' : pick(['idle', 'sit', 'idle_alt']));
    a.mixer.update(Math.random() * 2);
    this.list.push(a);
    return a;
  }
  play(a, name, fade = 0.25) {
    const n = a.act[name] ? name : 'idle';
    if (a.cur === n) return;
    const next = a.act[n];
    next.reset().play();
    if (a.cur && a.act[a.cur]) a.act[a.cur].crossFadeTo(next, fade, false);
    a.cur = n;
  }
  remove(a) { this.G.scene.remove(a.root); a.mixer.stopAllAction(); this.list.splice(this.list.indexOf(a), 1); }

  // per i colpi (src/weapons.js)
  targets() { return this.list; }
  hit(a, dir) {
    if (!a.alive) return;
    a.alive = false; a.state = 'dead'; a.t = 25;
    if (a.kind === 'bird' && a.y > this.ground(a.x, a.z) + 0.3) a.vy = 0;   // dall'albero o in volo: cade
    this.play(a, 'death', 0.1);
    if (dir) { a.h = Math.atan2(-dir.x, -dir.z); a.root.rotation.y = a.h; }
    this.alarm(a.x, a.z, 25);
  }
  // spari e botti: uccelli in volo, cani e gatti in fuga
  alarm(x, z, r = 45) {
    for (const a of this.list) {
      if (!a.alive || Math.hypot(a.x - x, a.z - z) > r) continue;
      if (a.kind === 'bird') this.fly(a, x, z); else this.flee(a, x, z);
    }
  }
  fly(a, fx, fz) {
    if (a.state === 'fly') return;
    a.state = 'fly'; a.t = 6; const ang = Math.atan2(a.x - fx, a.z - fz) + rnd(-0.6, 0.6);
    a.vx = Math.sin(ang) * rnd(4, 6); a.vz = Math.cos(ang) * rnd(4, 6); a.vy = rnd(2.2, 3.4); a.h = ang;
    this.play(a, 'fly', 0.1);
  }
  flee(a, fx, fz) {
    a.state = 'flee'; a.t = rnd(2.5, 4); a.h = Math.atan2(a.x - fx, a.z - fz) + rnd(-0.5, 0.5);
    this.play(a, 'run', 0.15);
  }
  ground(x, z) { const T = this.G.terrain; return this.G.roads.surfaceAt(x, z, T.height(x, z) + 1.2).h; }

  // ------------------------------------------------------------ dove metterli
  spotBird(px, pz) {
    const W = this.G.world, T = this.G.terrain, cands = [];
    for (const t of W.tiles.values()) {
      const veg = t.parts && t.parts.veg, tr = veg && veg.userData.trees;
      if (tr) for (let i = 0; i < tr.length; i += 10) { const d = Math.hypot(tr[i] - px, tr[i + 2] - pz); if (d > 25 && d < R_BIRDS) cands.push(['tree', tr, i]); }
      const ba = t.data && t.data.ba;
      if (ba && t.parts && 'paths' in t.parts) for (let r = 0; r < ba.length; r += 7) {   // recinzioni gia' costruite; una su sette basta come scelta
        const rec = ba[r]; if (rec[0] === 1 || rec[0] === 3 || rec.length < 6) continue;
        const x = rec[2] / 10, z = rec[3] / 10, d = Math.hypot(x - px, z - pz);
        if (d > 25 && d < R_BIRDS) cands.push(['fence', rec]);
      }
    }
    if (!cands.length) return null;
    const c = pick(cands);
    if (c[0] === 'tree') {
      const tr = c[1], i = c[2], a = Math.random() * 6.283, rr = tr[i + 4] * rnd(0.05, 0.3);
      // sulla cima della chioma (il modello dell'albero e' alto 1,15 volte la quota del dato)
      return { x: tr[i] + Math.cos(a) * rr, y: tr[i + 1] + tr[i + 3] * 1.15 - 0.05, z: tr[i + 2] + Math.sin(a) * rr, perch: true };
    }
    // un punto lungo la recinzione, in cima (cancellate, reti, staccionate, muretti)
    const rec = c[1], H = rec[1] / 10, pts = []; let x = 0, z = 0;
    for (let i = 2; i < rec.length - 1; i += 2) { x += rec[i]; z += rec[i + 1]; pts.push([x / 10, z / 10]); }
    const k = Math.floor(Math.random() * (pts.length - 1)), u = Math.random(), [ax, az] = pts[k], [bx, bz] = pts[k + 1];
    const fx = ax + (bx - ax) * u, fz = az + (bz - az) * u;
    if (this.G.roads.inCarriageway(fx, fz, T)) return null;
    return { x: fx, y: T.height(fx, fz) + H + 0.02, z: fz, perch: true, h: Math.atan2(bx - ax, bz - az) + (Math.random() < 0.5 ? Math.PI / 2 : -Math.PI / 2) };
  }
  // cortile di una casa (tra la facciata e la strada) o marciapiede di una via residenziale
  spotPet(px, pz) {
    const G = this.G, W = G.world, R = G.roads, T = G.terrain, col = W.collision;
    for (let tries = 0; tries < 6; tries++) {
      const a = Math.random() * 6.283, d = rnd(30, R_PETS), x0 = px + Math.cos(a) * d, z0 = pz + Math.sin(a) * d;
      const nr = R.nearest(x0, z0, 50, (w) => w.drivable && w.cls >= 4 && w.cls <= 7 && !(w.flags & 12));
      if (!nr) continue;
      const w = R.ways[nr.wi], L = Math.hypot(nr.dx, nr.dz) || 1, side = Math.random() < 0.5 ? 1 : -1;
      const off = w.width / 2 + (Math.random() < 0.6 ? rnd(4, 9) : rnd(0.6, 1.4));      // cortile o marciapiede
      const x = nr.px - nr.dz / L * off * side, z = nr.pz + nr.dx / L * off * side;
      if (R.inCarriageway(x, z, T) || col.resolveCircle(x, z, 0.5, T.height(x, z) + 0.2)) continue;
      return { x, z, y: this.ground(x, z), street: off < w.width / 2 + 2 };
    }
    return null;
  }

  update(dt) {
    const G = this.G;
    if (!this.lib || !G.world || G.loadingWorld) return;
    this.t += dt;
    const p = G.foot.on ? G.foot : G.vehicle, px = p.x, pz = p.z;
    const night = G.sky && G.sky.night > 0.6;
    // popolazione: ogni secondo si tolgono i lontani e si aggiunge qualcuno fuori vista
    if ((this.scanT -= dt) <= 0) {
      this.scanT = 1;
      for (const a of this.list.slice()) if (Math.hypot(a.x - px, a.z - pz) > (a.kind === 'bird' ? R_BIRDS : R_PETS) + 40) this.remove(a);
      const nb = this.list.filter((a) => a.kind === 'bird').length, np = this.list.length - nb;
      if (nb < (night ? N_BIRDS / 3 : N_BIRDS)) {
        const s = Math.random() < 0.8 ? this.spotBird(px, pz) : (() => { const q = this.spotPet(px, pz); return q && { ...q, perch: false }; })();
        if (s) this.make('bird', s.x, s.y, s.z, s.h !== undefined ? s.h : Math.random() * 6.283, { perch: s.perch, 0: s.x, 1: s.z });
      }
      if (np < N_PETS) {
        const s = this.spotPet(px, pz);
        if (s) this.make(Math.random() < 0.5 ? 'cat' : 'dog', s.x, s.y, s.z, Math.random() * 6.283, [s.x, s.z]);
      }
    }
    // chi spaventa: tu a piedi vicino, un veicolo veloce vicino
    const v = G.vehicle, vFast = !G.foot.on && Math.abs(v.u) > 4;
    for (const a of this.list.slice()) {
      const dp = Math.hypot(a.x - px, a.z - pz);
      if (dp > 140) continue;
      if (a.alive) {
        if (a.kind === 'bird' && a.state !== 'fly' && ((G.foot.on && dp < 5) || (vFast && dp < 14))) this.fly(a, px, pz);
        if (a.kind !== 'bird' && a.state !== 'flee' && ((G.foot.on && dp < 2.2) || (vFast && dp < 9))) this.flee(a, px, pz);
        // investiti
        if (a.kind !== 'bird' && !G.foot.on && Math.abs(v.u) > 3) {
          const dx = a.x - v.x, dz = a.z - v.z, al = dx * Math.sin(v.h) + dz * Math.cos(v.h), la = dx * Math.cos(v.h) - dz * Math.sin(v.h);
          if (Math.abs(al) < v.spec.L / 2 + 0.2 && Math.abs(la) < v.spec.W / 2 + 0.2 && Math.abs(a.y - v.y) < 1.5) this.hit(a, { x: Math.sin(v.h), z: Math.cos(v.h) });
        }
      }
      this.step(a, dt);
      if (dp < 90) a.mixer.update(dt); else a.mixer.update(0);
      a.root.position.set(a.x, a.y, a.z); a.root.rotation.y = a.h;
    }
  }

  step(a, dt) {
    const K = KINDS[a.kind];
    a.t -= dt;
    if (a.state === 'dead') {
      if (a.y > this.ground(a.x, a.z) + 0.02) { a.vy -= 9.8 * dt; a.y = Math.max(this.ground(a.x, a.z), a.y + a.vy * dt); }
      if (a.t <= 0) this.remove(a);
      return;
    }
    if (a.state === 'fly') {
      a.x += a.vx * dt; a.z += a.vz * dt; a.y += a.vy * dt; a.vy = Math.max(0.6, a.vy - dt * 0.4);
      if (a.t <= 0) this.remove(a);
      return;
    }
    if (a.kind === 'bird') {
      // posati: becchettano, si guardano attorno, si girano
      if (a.t <= 0) { a.t = rnd(1.5, 4); this.play(a, pick(a.perch ? ['idle', 'idle_alt', 'eat'] : ['eat', 'eat', 'idle', 'idle_alt'])); if (Math.random() < 0.3) a.h += rnd(-1, 1); }
      return;
    }
    // cani e gatti
    if (a.state === 'flee') {
      this.move(a, K.run, dt);
      if (a.t <= 0) { a.state = 'idle'; a.t = rnd(2, 5); this.play(a, pick(['idle', 'sit'])); a.home = [a.x, a.z]; }
      return;
    }
    if (a.state === 'walk') {
      const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
      let dh = Math.atan2(dx, dz) - a.h; while (dh > Math.PI) dh -= 6.283; while (dh < -Math.PI) dh += 6.283;
      a.h += dh * Math.min(1, dt * 4);
      if (d < 0.3 || a.t <= 0 || !this.move(a, K.walk, dt)) { a.state = 'idle'; a.t = rnd(2, 6); this.play(a, pick(['idle', 'sit', 'idle_alt', 'eat'])); }
      return;
    }
    if (a.t <= 0) {      // a riposo: ogni tanto due passi attorno a casa
      const an = Math.random() * 6.283, r = rnd(1.5, 6);
      a.tx = a.home[0] + Math.cos(an) * r; a.tz = a.home[1] + Math.sin(an) * r; a.state = 'walk'; a.t = 8;
      this.play(a, 'walk');
    }
  }
  // un passo in avanti; contro edifici e muri ci si ferma (false), mai in mezzo alla carreggiata di corsa
  move(a, sp, dt) {
    const G = this.G, T = G.terrain;
    const nx = a.x + Math.sin(a.h) * sp * dt, nz = a.z + Math.cos(a.h) * sp * dt;
    const hitW = G.world.collision.resolveCircle(nx, nz, a.r, a.y + 0.2);
    if (hitW) { a.h += Math.PI * rnd(0.5, 1); return false; }
    a.x = nx; a.z = nz;
    const g = this.ground(a.x, a.z);
    a.y += (g - a.y) * Math.min(1, dt * 10);
    const wl = T.waterLevel && T.waterLevel(a.x, a.z);
    if (wl !== null && wl !== undefined && wl > a.y + 0.2) { a.h += Math.PI; }      // niente bagni
    return true;
  }
}
