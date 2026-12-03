// Fisica del veicolo: modello a bicicletta con pneumatici a saturazione, motore con curva di coppia,
// cambio automatico, resistenza aerodinamica e di rotolamento, controllo di stabilita'.
// Sospensioni per ruota (idea dei "raycast vehicle" dei giochi: ogni ruota sonda il suolo sotto di se'
// e fa da molla e ammortizzatore, vedi README): la scocca ha sobbalzo, beccheggio e rollio propri,
// i carichi sulle ruote (e quindi l'aderenza) vengono dalle molle; su cordoli, dossi e isole delle
// rotatorie l'auto sobbalza, in frenata si abbassa davanti, in curva si inclina; se il suolo sparisce
// vola, gira su se stessa in aria e atterra. Gli urti sono da corpo rigido: impulso nel punto di
// contatto, con rotazione e rimbalzo.
const G = 9.81;
// massa delle auto del traffico (kg), per gli urti a due corpi (anche src/crash.js)
export const MASS = { car: 1250, wagon: 1500, van: 2300, bus: 12000, train: Infinity };   // il treno: massa infinita
const SKIP_IN_ROAD = /^(edificio|muro|recinzione|albero)/;

export class Vehicle {
  constructor(spec, world) {
    this.spec = spec; this.world = world;
    this.m = spec.mass;
    this.L = spec.wb;
    this.a = spec.wb * (spec.drive === 'R' ? 0.48 : spec.drive === 'A' ? 0.45 : 0.42); // CG -> asse anteriore
    this.b = spec.wb - this.a;
    this.I = this.m * (this.a * this.a + this.b * this.b) * 0.55;
    // baricentro: la moto con il pilota in carena sta bassa (meno trasferimento di carico in frenata)
    this.hcg = spec.H * (spec.kind === 'bike' ? 0.27 : 0.36);
    this.x = 0; this.z = 0; this.y = 0; this.h = 0; // h: rotta (rad), avanti = (sin h, cos h)
    this.u = 0; this.v = 0; this.w = 0; // velocita' longitudinale, laterale (sinistra +), imbardata
    this.vy = 0; this.airborne = false;
    this.steer = 0; this.gear = 1; this.rpm = 850; this.shiftT = 0;
    this.pitch = 0; this.roll = 0; this.dynPitch = 0; this.dynRoll = 0;
    this.throttle = 0; this.brake = 0; this.handbrake = 0;
    this.ax = 0; this.ay = 0;
    this.surface = null; this.mu = 1;
    this.wheelSpin = 0;
    this.revHold = 0;
    this.impact = 0;
    this.slip = 0;
    this.isVehicle = true; this.dmgPower = 1; this.steerBias = 0;   // danni da incidente (src/crash.js)
    // sospensioni: frequenza propria ~1,6 Hz (auto), smorzamento ~0,45 del critico, corsa 12 cm
    const f = spec.kind === 'bike' ? 2.0 : 1.6;
    this.kS = this.m * (2 * Math.PI * f) ** 2 / 4;
    this.cS = 2 * 0.45 * Math.sqrt(this.kS * this.m / 4);
    this.c0 = this.m * G / 4 / this.kS;          // compressione statica
    // molle piu' rigide sull'asse piu' carico: da ferma l'auto sta in piano
    this.kW = [0, 1, 2, 3].map((i) => this.kS * 2 * (i < 2 ? this.b : this.a) / this.L);
    this.cW = this.kW.map((k) => 2 * 0.45 * Math.sqrt(k * this.m / 4));
    this.travel = 0.12;
    this.Ip = this.m * (spec.wb * spec.wb + 1) / 12 * 1.3;   // inerzia in beccheggio
    this.Ir = this.m * (spec.W * spec.W + 0.6) / 12 * 1.4;   // inerzia in rollio
    this.bp = 0; this.br = 0; this.pr = 0; this.rr = 0;      // beccheggio e rollio della scocca, e loro velocita'
    this.cPrev = [0, 0, 0, 0]; this.wheelLoad = [0, 0, 0, 0]; this.grounded = true;
  }

  place(x, z, h) {
    this.x = x; this.z = z; this.h = h; this.u = this.v = this.w = 0; this.vy = 0; this.gear = 1; this.steer = 0;
    const s = this.world.roads.surfaceAt(x, z, 1e9);
    this.y = s.h; this.surface = s;
    this.bp = this.br = this.pr = this.rr = 0; this.cPrev = [this.c0, this.c0, this.c0, this.c0]; this.airborne = false; this.grounded = true;
    this.pitch = this.roll = this.dynPitch = this.dynRoll = 0;
  }

  get speed() { return Math.hypot(this.u, this.v); }
  get kmh() { return this.u * 3.6; }

  torque(rpm) {
    const s = this.spec;
    const x = Math.min(1.05, rpm / s.rpmMax);
    let t = s.nm * Math.max(0.45, 0.6 + 1.1 * x - 0.95 * x * x);
    const wEng = rpm * Math.PI / 30;
    t = Math.min(t, s.kw * 1000 / Math.max(wEng, 1));
    return t;
  }

  update(dt, input) {
    const N = 4;
    const h = dt / N;
    for (let i = 0; i < N; i++) this.step(h, input);
  }

  step(dt, inp) {
    const s = this.spec, W = this.world;
    // posa cambiata da fuori (volanti lontane fatte scorrere sul percorso, piazzamenti): si riparte da li'
    if (this.pitch !== this.bp || this.roll !== this.br) { this.bp = this.pitch; this.br = this.roll; this.pr = this.rr = 0; this.vy = 0; this.cPrev = [this.c0, this.c0, this.c0, this.c0]; }
    // --- comandi e marcia
    let thr = inp.throttle, brk = inp.brake;
    // freno di stazionamento (inp.park): auto lasciata dal giocatore, avversari in griglia. Frena senza
    // mai inserire la retromarcia e, da quasi fermi, tiene l'auto immobile anche in pendenza
    if (inp.park) { thr = 0; brk = 1; if (this.gear < 0) this.gear = 1; this.revHold = 0; }
    else if (this.gear > 0 && brk > 0.1 && thr < 0.05 && this.u < 0.4) {
      this.revHold += dt;
      if (this.revHold > 0.35) { this.gear = -1; this.revHold = 0; }
    } else if (this.gear < 0 && thr > 0.1 && this.u > -0.4) {
      this.revHold += dt;
      if (this.revHold > 0.2) { this.gear = 1; this.revHold = 0; }
    } else this.revHold = 0;
    if (this.gear < 0) { const t = thr; thr = brk; brk = t; }
    this.throttle = thr; this.brake = brk; this.handbrake = inp.park ? 1 : inp.handbrake;

    // --- sterzo (riduzione con la velocita' per tastiera/gamepad)
    const spd = Math.abs(this.u);
    // tastiera/gamepad: sterzata massima commisurata all'aderenza disponibile
    // auto del giocatore (dicembre 2026): sterzo piu' ampio (+15%), piu' sterzata concessa in velocita'
    // (+30%) e volante piu' rapido. Traffico e volanti restano come prima (i piloti addestrati sono
    // tarati su questa fisica)
    // (dicembre 2026, guida piu' arcade) sterzata +30%, il doppio di sterzata concessa in velocita', volante
    // ancora piu' rapido
    const pl = this.player && !this.isBike ? 1 : 0;
    const gripSteer = (pl ? 2.1 : 1.15) * this.L * s.grip * G / Math.max(1, spd * spd);
    const maxSteer = inp.analogWheel ? s.steer : Math.min(s.steer * (pl ? 1.3 : 1), Math.max(0.035, gripSteer));
    const target = inp.steer * maxSteer + (this.steerBias || 0);   // ruota storta dopo un urto: tira da un lato
    const rate = inp.analogWheel ? 20 : (Math.abs(target) < Math.abs(this.steer) ? (pl ? 5.5 : 3.2) : (pl ? 3.8 : 2.0));
    this.steer += Math.max(-rate * dt, Math.min(rate * dt, target - this.steer));

    // --- superficie e pendenza
    const fx = Math.sin(this.h), fz = Math.cos(this.h);
    const lx = Math.cos(this.h), lz = -Math.sin(this.h); // sinistra
    const surf = W.roads.surfaceAt(this.x, this.z, this.y, this.surface && this.surface.road ? this.surface.road.wi : -1);
    this.surface = surf;
    const onRoad = !!surf.road;
    const way = onRoad ? W.roads.ways[surf.road.wi] : null;
    // fuori dalla carreggiata: piazzali e parcheggi asfaltati tengono come la strada, l'erba no
    let paved = false;
    if (!onRoad) { const lc = W.terrain.landClass(this.x, this.z); paved = lc === 'parking' || lc === 'parking_space' || lc === 'pedestrian' || lc === 'asphalt' || lc === 'yard' || lc === 'cycleway' || lc === 'running_track'; }
    // aderenza: un po' piu' di tenuta sull'asfalto rispetto ai valori nominali (guida piu' sicura
    // con la tastiera); sterrato e prato restano scivolosi
    let mu = s.grip * (onRoad ? ((way.flags & 64) ? 0.82 : 1.1) : paved ? 1.02 : 0.7);
    let crr = onRoad ? ((way.flags & 64) ? 0.03 : 0.013) : paved ? 0.016 : 0.06;
    if (s.drive === 'A' && !onRoad) { mu *= 1.12; crr *= 0.7; }
    mu *= (this.gripMul || 1) * (this.gripBonus || 1);   // meteo (asfalto bagnato) e gomme sportive
    if (pl) mu *= 1.15;                                     // giocatore: gomme da gioco (+15% di tenuta)
    this.mu = mu;
    // --- sospensioni: ogni ruota sonda il suolo sotto di se'
    const tw = s.W * 0.8, hw = tw / 2;
    const WX = [hw, -hw, hw, -hw], WZ = [this.a, this.a, -this.b, -this.b];   // sinistra, avanti
    const g = this._g || (this._g = [0, 0, 0, 0]), Fs = this.wheelLoad;
    let sumF = 0, mP = 0, mR = 0, deficit = -1e9, contact = 0;
    for (let i = 0; i < 4; i++) {
      const px = this.x + fx * WZ[i] + lx * WX[i], pz = this.z + fz * WZ[i] + lz * WX[i];
      // impronta della gomma: il suolo un po' avanti (nel verso di marcia) conta gia', cosi' uno
      // scalino diventa una rampa corta invece di un colpo secco
      const ah = this.u >= 0 ? 0.3 : -0.3;
      g[i] = Math.max(W.roads.surfaceAt(px, pz, this.y + 0.5).h, W.roads.surfaceAt(px + fx * ah, pz + fz * ah, this.y + 0.5).h);
      const yb = this.y + this.bp * WZ[i] + this.br * WX[i];
      // (velocita' di compressione limitata: i gradini del suolo non danno colpi all'ammortizzatore)
      const c = g[i] - yb + this.c0, dc = Math.max(-1.2, Math.min(1.2, (c - this.cPrev[i]) / dt));
      this.cPrev[i] = c;
      let F = 0;
      if (c > 0) {
        F = Math.max(0, this.kW[i] * c + this.cW[i] * dc);
        const over = c - this.c0 - this.travel;
        if (over > 0) F += this.kS * 8 * over;            // tampone di fine corsa
        contact++;
      }
      Fs[i] = F; sumF += F; mP += F * WZ[i]; mR += F * WX[i];
      deficit = Math.max(deficit, c - this.c0 - this.travel - 0.06);   // oltre il tampone: la scocca non entra nel suolo
    }
    this.grounded = contact > 0;
    const slope = Math.atan2((g[0] + g[1]) / 2 - (g[2] + g[3]) / 2, this.L);
    const bank = Math.atan2((g[0] + g[2]) / 2 - (g[1] + g[3]) / 2, tw);

    // --- carichi sulle ruote dalle molle (trasferimento di carico compreso)
    const Wt = this.m * G * Math.cos(slope);
    let Nf = Fs[0] + Fs[1], Nr = Fs[2] + Fs[3];
    if (this.grounded) { const tot = Math.max(1, Nf + Nr), k = Math.min(2.5, Math.max(0.5, tot / Wt)); Nf = Math.max(Nf, Wt * 0.22 * k); Nr = Math.max(Nr, Wt * 0.22 * k); }
    this.airborne = !this.grounded;
    if (this.airborne) { Nf = Nr = 0; }

    // --- motore e cambio automatico
    const ratio = this.gear > 0 ? s.gears[this.gear - 1] : 3.6;
    const wheelRpm = Math.abs(this.u) / s.wheelR * 30 / Math.PI;
    let rpm = wheelRpm * ratio * s.final;
    const clutchRpm = 900 + thr * 2600;
    if ((this.gear === 1 || this.gear === -1) && rpm < clutchRpm) rpm = rpm * 0.4 + clutchRpm * 0.6; // frizione / convertitore
    rpm = Math.max(800, rpm);
    this.rpm += (rpm - this.rpm) * Math.min(1, dt * 12);
    if (this.shiftT > 0) this.shiftT -= dt;
    if (this.gear > 0 && this.shiftT <= 0) {
      const up = s.rpmMax * (0.55 + 0.37 * thr);
      if (this.rpm > up && this.gear < s.gears.length) { this.gear++; this.shiftT = 0.3; }
      else if (this.gear > 1) {
        const lower = wheelRpm * s.gears[this.gear - 2] * s.final;
        const down = s.rpmMax * (0.28 + 0.3 * thr);
        if (this.rpm < down && lower < s.rpmMax * 0.85) { this.gear--; this.shiftT = 0.25; }
      }
    }
    let Fdrive = 0;
    if (this.shiftT <= 0 && this.rpm < s.rpmMax * 1.02) Fdrive = this.torque(this.rpm) * ratio * s.final * 0.88 / s.wheelR * thr;
    Fdrive *= (this.powerMul ?? 1) * (this.dmgPower ?? 1) * (this.player && !this.isBike ? 1.45 : 1);   // giocatore: +45% di spinta (arcade)                // elaborazioni, danni, serbatoio vuoto
    if (this.gear < 0) Fdrive = this.u < -7 ? 0 : -Fdrive * 0.6; // retromarcia limitata a ~25 km/h
    // freno motore
    if (thr < 0.05 && Math.abs(this.u) > 1 && this.gear > 0) Fdrive -= Math.sign(this.u) * this.torque(this.rpm) * 0.12 * ratio * s.final / s.wheelR * (this.rpm / s.rpmMax);
    // limite di aderenza in trazione
    const Ndrive = s.drive === 'F' ? Nf : s.drive === 'R' ? Nr : Nf + Nr;
    const tracMax = mu * Ndrive;
    const excess = Math.abs(Fdrive) > tracMax ? Math.min(1, (Math.abs(Fdrive) - tracMax) / tracMax) : 0;
    // controllo di trazione: la spinta si ferma al limite dell'aderenza, la ruota non pattina e non
    // perde tenuta laterale (prima la moto, 150 kW su 280 kg, pattinava sempre e partiva di coda).
    // Col freno a mano tirato si spegne: derapate e sgommate restano possibili.
    const tc = !this.handbrake && this.tc !== false;
    const cap = tc ? tracMax * 0.95 * Math.min(1, 0.6 + Math.abs(this.u) / 25 + (1 - Math.min(1, Math.abs(this.steer) / Math.max(0.05, s.steer * 0.5))) * 0.4) : tracMax;
    this.wheelSpin = tc ? Math.min(0.3, excess * 0.3) * (Math.abs(this.u) < 12 ? 1 : 0) : excess;   // solo un filo di fumo in partenza
    Fdrive = Math.max(-cap, Math.min(cap, Fdrive));

    // --- freni
    let Fbrake = 0;
    // freni piu' potenti del 30% rispetto ai dati di base (da 100 km/h ~36 m invece di ~42 per le auto
    // comuni); oltre il limite delle gomme non si va comunque (vedi sotto)
    // auto del giocatore (dicembre 2026): frenata da gioco, +60% di forza e limite delle gomme in frenata
    // alzato del 45%. Traffico e volanti restano come prima.
    const bkP = this.player && !this.isBike ? 1.6 : 1, gripB = this.player && !this.isBike ? 1.45 : 1;
    const brakeF = s.brake * 1.3 * bkP * brk * (this.brakeMul || 1);
    if (Math.abs(this.u) > 0.05) Fbrake = -Math.sign(this.u) * Math.min(brakeF, mu * gripB * (Nf + Nr));
    let handF = 0;
    if (this.handbrake > 0 && Math.abs(this.u) > 0.05) handF = -Math.sign(this.u) * mu * Nr * 0.8 * this.handbrake;

    // --- forze laterali (angoli di deriva)
    const absU = Math.max(Math.abs(this.u), 0.5);
    const signU = this.u >= 0 ? 1 : -1;
    const alphaF = Math.atan2(this.v + this.a * this.w, absU) - this.steer * signU;
    const alphaR = Math.atan2(this.v - this.b * this.w, absU);
    const tyre = (alpha, N, muL) => {
      const C = 12 * N; // rigidezza di deriva proporzionale al carico (picco a ~5 gradi)
      let F = -C * alpha;
      const lim = muL * N;
      if (Math.abs(F) > lim) F = Math.sign(F) * lim * Math.max(0.88, 1 - 0.12 * (Math.abs(F) / lim - 1));   // oltre il limite cala poco: perdita di aderenza progressiva
      return F;
    };
    let rearMu = mu * (this.handbrake > 0 ? 0.45 : 1);
    if (this.wheelSpin > 0 && s.drive === 'R') rearMu *= 1 - 0.35 * this.wheelSpin;
    // giocatore (arcade): piu' presa laterale, davanti un po' di piu' (l'auto entra in curva, la coda resta)
    const Fyf = tyre(alphaF, Nf, mu * (pl ? 1.2 : 1));
    const Fyr = tyre(alphaR, Nr, rearMu * (pl ? 1.12 : 1));
    this.slip = Math.max(Math.abs(alphaR), Math.abs(alphaF) - Math.abs(this.steer) * 0.0) * (Math.abs(this.u) > 5 ? 1 : 0);

    // --- resistenze e gravita'
    const drag = -0.5 * 1.2 * s.cda * this.u * Math.abs(this.u);
    const roll = Math.abs(this.u) > 0.05 ? -Math.sign(this.u) * crr * (Nf + Nr) : 0;
    const grade = -this.m * G * Math.sin(slope);
    const sideGrade = this.m * G * Math.sin(bank) * 0.5;

    // --- integrazione nel riferimento del veicolo
    const cosd = Math.cos(this.steer), sind = Math.sin(this.steer);
    let Fx = Fdrive + Fbrake + handF + drag + roll + grade - Fyf * sind;
    let Fy = Fyr + Fyf * cosd + sideGrade;
    if (this.airborne) { Fx = drag + grade * 0; Fy = 0; }
    const du = Fx / this.m + this.v * this.w;
    const dv = Fy / this.m - this.u * this.w;
    const dw = this.airborne ? 0 : (this.a * Fyf * cosd - this.b * Fyr) / this.I;
    const prevU = this.u;
    // controllo di stabilita' (ESC), come quello vero: confronta l'imbardata con quella chiesta dallo
    // sterzo (limitata dall'aderenza) e, se la coda parte (sovrasterzo) o la rotazione va oltre il
    // limite, riporta l'auto sulla traiettoria e smorza la deriva. Il controsterzo funziona.
    if (!this.airborne && this.handbrake === 0 && this.esc !== false && Math.abs(this.u) > 4) {
      const au = Math.abs(this.u), wLim = (pl ? 1.12 : 0.95) * mu * G / au;
      const wDes = Math.max(-wLim, Math.min(wLim, this.u * Math.tan(this.steer) / this.L));
      const over = Math.abs(this.w) > Math.abs(wDes) + 0.04 || Math.sign(this.w) !== Math.sign(wDes) && Math.abs(this.w) > 0.06;
      const k = s.kind === 'bike' ? 7 : 4.5;
      if (over) this.w += (wDes - this.w) * Math.min(1, dt * k);
      if (Math.abs(this.w) > wLim * 1.05) this.w = Math.sign(this.w) * wLim * 1.05;
      const beta = Math.atan2(this.v, au);
      this.v *= 1 - Math.min(0.5, dt * (Math.abs(beta) > 0.06 ? (s.kind === 'bike' ? 6 : 3.5) : 1.2));
    }
    this.u += du * dt;
    this.v += dv * dt;
    this.w += dw * dt;
    // i freni non invertono il moto
    if (Math.sign(prevU) !== Math.sign(this.u) && Math.abs(Fdrive) < 1 && prevU !== 0) this.u = 0;
    if (Math.abs(this.u) < 0.05 && thr < 0.02 && Math.abs(grade) < brakeF + crr * Wt + 1500) { this.u = 0; }
    // bassa velocita': modello cinematico
    const k = Math.min(1, Math.abs(this.u) / 4);
    const wKin = this.u * Math.tan(this.steer) / this.L;
    this.w = this.w * k + wKin * (1 - k);
    this.v *= 1 - (1 - k) * Math.min(1, dt * 8);
    this.ax = this.ax + ((Fx / this.m) - this.ax) * Math.min(1, dt * 6);
    this.ay = this.ay + ((Fy / this.m) - this.ay) * Math.min(1, dt * 6);

    if (inp.park && !this.airborne && Math.abs(this.u) < 0.8) { this.u = this.v = this.w = 0; }
    // --- moto nel mondo
    this.h += this.w * dt;
    const vx = fx * this.u + lx * this.v, vz = fz * this.u + lz * this.v;
    this.x += vx * dt; this.z += vz * dt;

    // --- collisioni (3 cerchi lungo la scocca)
    this.collide();

    // --- scocca: sobbalzo, beccheggio e rollio (molle + inerzia dell'accelerazione)
    const vyPrev = this.vy;
    this.vy += (sumF / this.m - G) * dt;
    this.pr += (mP + this.m * this.ax * this.hcg) / this.Ip * dt;
    this.rr += (mR + this.m * this.ay * this.hcg) / this.Ir * dt;
    const angD = this.grounded ? 0 : Math.min(1, dt * 0.6);      // in aria gira quasi libera
    this.pr *= 1 - angD; this.rr *= 1 - angD;
    this.pr = Math.max(-1.5, Math.min(1.5, this.pr)); this.rr = Math.max(-1.5, Math.min(1.5, this.rr));
    if (this.vy > 4) this.vy = 4;                                  // niente lanci dalle molle
    this.y += this.vy * dt; this.bp += this.pr * dt; this.br += this.rr * dt;
    // niente ribaltamenti: a terra la scocca resta entro limiti da gioco
    const lim = this.grounded ? 0.5 : 0.9;
    if (Math.abs(this.bp) > lim) { this.bp = Math.sign(this.bp) * lim; this.pr = 0; }
    if (Math.abs(this.br) > lim) { this.br = Math.sign(this.br) * lim; this.rr = 0; }
    // oltre il fine corsa (salita di un gradino, atterraggio pesante): la scocca sale sul suolo
    if (deficit > 0) { this.y += deficit; if (this.vy < 0) { if (this.vy < -3) this.impact = Math.max(this.impact, Math.min(1, -this.vy / 8)); this.vy = 0; } }
    if (this.grounded && vyPrev < -4 && this.vy > vyPrev) this.impact = Math.max(this.impact, Math.min(1, -vyPrev / 10));
    this.pitch = this.bp; this.roll = this.br; this.dynPitch = 0; this.dynRoll = 0;
    this.wheelSpinAngle = (this.wheelSpinAngle || 0) + this.u / s.wheelR * dt;
  }

  collide() {
    const s = this.spec, W = this.world;
    const fx = Math.sin(this.h), fz = Math.cos(this.h);
    const r = s.W / 2;
    const offs = [s.L / 2 - r, 0, -(s.L / 2 - r)];
    // in galleria (o comunque sotto terra) gli ostacoli in superficie (alberi, recinzioni, case sul
    // monte sopra la galleria) non si toccano: le collisioni sono in pianta
    const rd = this.surface && this.surface.road ? W.roads.ways[this.surface.road.wi] : null;
    const under = (rd && rd.flags & 8) || (W.terrain && W.terrain.height(this.x, this.z) - this.y > 3);
    // un edificio che nei dati invade la carreggiata (asse della via disegnato rasente ai muri nei
    // paesi vecchi) non ferma l'auto nel punto dove la invade: li' l'errore e' dei dati. Oltre il bordo
    // della strada gli edifici restano solidi come sempre
    // (lo stesso per muri, siepi, recinzioni e alberi: dove la carreggiata dei dati li attraversa)
    const skip = this._skip || (this._skip = (ob, px, pz) => !!(ob.src && SKIP_IN_ROAD.test(ob.src) && W.roads.inCarriageway(px, pz, W.terrain, false, -0.1)));
    const lx = Math.cos(this.h), lz = -Math.sin(this.h);
    for (const o of offs) {
      const cx = this.x + fx * o, cz = this.z + fz * o;
      let hit = under ? null : W.collision.resolveCircle(cx, cz, r, this.y, skip);
      const hitCar = W.traffic ? W.traffic.resolveCircle(cx, cz, r) : null;
      if (hitCar && (!hit || hitCar.depth > hit.depth)) hit = hitCar;
      if (!hit) continue;
      this.x += hit.nx * hit.depth; this.z += hit.nz * hit.depth;
      // urto da corpo rigido nel punto di contatto (cerchio a distanza o dal baricentro, lungo l'asse):
      // la velocita' del punto comprende la rotazione; impulso normale con un po' di rimbalzo e
      // attrito lungo l'ostacolo. Un colpo d'angolo fa girare l'auto, uno pieno la ferma e la rimanda
      // indietro, strisciando su un guardrail si continua a scorrere.
      let vx = fx * this.u + lx * this.v, vz = fz * this.u + lz * this.v;
      // l'altro corpo: un'auto del traffico, un relitto o un'auto ferma si muovono anche loro
      // (urto a due corpi: quantita' di moto scambiata secondo le masse); muri e alberi no
      let V2x = 0, V2z = 0, m2 = Infinity;
      if (hit.car) { V2x = Math.sin(hit.car.h) * hit.car.speed; V2z = Math.cos(hit.car.h) * hit.car.speed; m2 = MASS[hit.car.type] || 1300; }
      else if (hit.st && hit.st.model) { V2x = hit.st.vx || 0; V2z = hit.st.vz || 0; m2 = hit.st.mass || 1300; }
      else if (hit.o && hit.o.park) m2 = MASS[hit.o.park.type] || 1300;
      const inv2 = Number.isFinite(m2) ? 1 / m2 : 0;
      const px = vx + this.w * o * lx - V2x, pz = vz + this.w * o * lz - V2z;      // velocita' relativa del punto di contatto
      const vn = px * hit.nx + pz * hit.nz;
      if (vn >= 0) continue;
      // guardrail preso forte (oltre 35 km/h, e non di striscio): cede, si piega e lo si sfonda;
      // l'auto perde molta meno velocita' che contro un muro
      const sfonda = !!(hit.o && hit.o.grSeg && W.crash && Math.hypot(this.u, this.v) * 3.6 > 35 && -vn > 2.5 &&
        W.crash.breakGuard(hit.o, cx - hit.nx * r, cz - hit.nz * r, hit.nx, hit.nz, -vn));
      const e = sfonda ? 0 : 0.18, mu = 0.35;
      const rn = o * (lx * hit.nx + lz * hit.nz);
      const jn = -(1 + e) * vn / (1 / this.m + rn * rn / this.I + inv2) * (sfonda ? 0.3 : 1);
      let tx = px - vn * hit.nx, tz = pz - vn * hit.nz;
      const vt = Math.hypot(tx, tz);
      let jt = 0;
      if (vt > 1e-3) {
        tx /= vt; tz /= vt;
        const rt = o * (lx * tx + lz * tz);
        jt = -Math.min(mu * jn, vt / (1 / this.m + rt * rt / this.I + inv2));
        this.w += jt * rt / this.I;
      } else { tx = tz = 0; }
      if (W.crash) {
        const qx = cx - hit.nx * r, qz = cz - hit.nz * r;
        const ob = W.crash.pushOther(hit, -(jn * hit.nx + jt * tx), -(jn * hit.nz + jt * tz), qx, qz) || (hit.st && hit.st.model ? hit.st : null);
        W.crash.impact(this, ob, qx, this.y + 0.55, qz, hit.nx, hit.nz, sfonda ? vn * 0.55 : vn, 1 / (1 / this.m + inv2));
      }
      vx += (jn * hit.nx + jt * tx) / this.m; vz += (jn * hit.nz + jt * tz) / this.m;
      this.w += jn * rn / this.I;
      this.w = Math.max(-4, Math.min(4, this.w));
      this.impact = Math.max(this.impact, Math.min(1, -vn / 12));
      this.lastHit = { vn, o, src: hit.src || (hitCar ? 'auto' : '') };
      this.u = vx * fx + vz * fz; this.v = vx * lx + vz * lz;
      // strisciando a fondo lungo un muro o un guardrail il muso si allinea un poco (si scorre invece di piantarsi)
      const along = Math.atan2(vx, vz), spd = Math.hypot(vx, vz);
      let dh = along - this.h; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
      const al = Math.min(0.15, 0.04 + (-vn) * 0.015);
      if (spd > 3 && Math.abs(dh) < 1.0) this.h += dh * al;
    }
  }
}
