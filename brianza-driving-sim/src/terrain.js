import * as THREE from 'three';

// Modello altimetrico reale e copertura del suolo, a tessere da 1 km caricate attorno al
// giocatore (data/ground/g_i_j.js). Dove una tessera non c'e' ancora si usa la panoramica a bassa
// risoluzione (data/overview.js): serve all'orizzonte e come ripiego. La memoria dipende dalla
// zona caricata, non dalla dimensione della mappa.
const WATER_CLS = new Set(['water', 'reservoir', 'basin', 'riverbank']);
const SHORE_R = [4, 8, 12, 16, 24, 32, 48, 64, 96, 128, 192, 256];
export class Terrain {
  constructor(meta, overview) {
    const hm = meta.height;
    this.step = hm.step;
    this.proj = meta.proj; this.meta = meta;
    this.xmin = meta.proj.xmin; this.zmin = meta.proj.zmin;
    this.tileSize = meta.tile;
    this.tilesX = meta.tilesX; this.tilesZ = meta.tilesZ;
    this.tiles = new Map();
    this._ck = -1; this._ct = null;
    // panoramica: quote (minimo locale, in decimetri) e colori a bassa risoluzione
    const [oh, hbuf, png] = overview;
    this.ov = oh;
    this.oh = new Float32Array(new Uint16Array(hbuf).length);
    { const u = new Uint16Array(hbuf); for (let i = 0; i < u.length; i++) this.oh[i] = u[i] * oh.hscale; }
    // classi di copertura: colore -> nome (tavolozza comune a tutte le tessere)
    const lc = meta.landcover;
    this.mpp = lc.mpp;
    this.palette = Object.entries(lc.palette).map(([k, c]) => ({ k, c }));
    this.palette.push({ k: 'default', c: lc.default });
    this.keyIdx = new Map(); this.lcKeys = []; this.classOf = [];
    this.ovPng = png;
  }

  // la panoramica dei colori (immagine) si decodifica a parte, prima di partire
  async init() {
    const { img, idx } = await this.decodePNG(this.ovPng);
    this.ovLc = idx;
    this.ovTex = this.makeTexture(img);
    this.ovPng = null;
  }

  async decodePNG(bytes) {
    const url = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
    const img = new Image();
    img.src = url;
    try { await img.decode(); } finally { URL.revokeObjectURL(url); }
    const cv = document.createElement('canvas');
    cv.width = img.width; cv.height = img.height;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const px = new Uint32Array(ctx.getImageData(0, 0, cv.width, cv.height).data.buffer);
    const idx = new Uint8Array(px.length);
    let lastK = -1, lastI = 0;
    for (let i = 0; i < px.length; i++) {
      const k = px[i];
      if (k !== lastK) { lastK = k; lastI = this.colorIndex(k); }
      idx[i] = lastI;
    }
    return { img: cv, idx };
  }

  // indice comune di un colore RGBA e sua classe (colore noto piu' vicino)
  colorIndex(k) {
    let i = this.keyIdx.get(k);
    if (i !== undefined) return i;
    i = this.lcKeys.length;
    this.keyIdx.set(k, i); this.lcKeys.push(k);
    const r = k & 255, g = (k >>> 8) & 255, b = (k >>> 16) & 255;   // RGBA little endian
    let best = 1e9, cls = 'default';
    for (const p of this.palette) {
      const e = (p.c[0] - r) ** 2 + (p.c[1] - g) ** 2 + (p.c[2] - b) ** 2;
      if (e < best) { best = e; cls = p.k; }
    }
    this.classOf.push(cls);
    return i;
  }

  makeTexture(cv) {
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  }

  // dati di una tessera: [intestazione+strade, quote u16, PNG dei colori]
  async addTile(tk, parts) {
    const [head, hbuf, png] = parts;
    const n = head.hn, u = new Uint16Array(hbuf), h = new Float32Array(n * n);
    for (let i = 0; i < h.length; i++) h[i] = (head.hb + u[i] * head.hs) / 100;
    const { img, idx } = await this.decodePNG(png);
    const i = tk % 1000, j = Math.floor(tk / 1000);
    const t = { h, n, cell: this.tileSize / (n - 1), x0: this.xmin + i * this.tileSize, z0: this.zmin + j * this.tileSize, lc: idx, lw: head.lw, img, tex: null, mat: null };
    this.carveWater(t, head);
    this.tiles.set(tk, t);
    this._ck = -1;
    return t;
  }

  dropTile(tk) {
    const t = this.tiles.get(tk);
    if (!t) return;
    if (t.tex) t.tex.dispose();
    if (t.mat) t.mat.dispose();
    this.tiles.delete(tk);
    this._ck = -1;
  }

  hasTile(tk) { return this.tiles.has(tk); }

  tileAt(x, z) {
    const i = Math.floor((x - this.xmin) / this.tileSize), j = Math.floor((z - this.zmin) / this.tileSize);
    const k = j * 1000 + i;
    if (k === this._ck && i >= 0) return this._ct;
    const t = i >= 0 && j >= 0 ? this.tiles.get(k) || null : null;
    this._ck = i >= 0 ? k : -1; this._ct = t;
    return t;
  }

  // stessa triangolazione della mesh (diagonale da (0,1) a (1,0))
  static tri(h, nx, nz, gx, gz) {
    let ix = Math.floor(gx), iz = Math.floor(gz);
    if (ix < 0) ix = 0; else if (ix > nx - 2) ix = nx - 2;
    if (iz < 0) iz = 0; else if (iz > nz - 2) iz = nz - 2;
    let fx = gx - ix, fz = gz - iz;
    fx = fx < 0 ? 0 : fx > 1 ? 1 : fx; fz = fz < 0 ? 0 : fz > 1 ? 1 : fz;
    const i = iz * nx + ix;
    if (fx + fz <= 1) return h[i] + (h[i + 1] - h[i]) * fx + (h[i + nx] - h[i]) * fz;
    const h11 = h[i + nx + 1];
    return h11 + (h[i + nx] - h11) * (1 - fx) + (h[i + 1] - h11) * (1 - fz);
  }

  // ---------------------------------------------------------------- fondali di laghi e fiumi
  // Le quote del terreno (modello digitale) sotto l'acqua sono quelle della superficie: l'acqua era uno
  // strato senza spessore. Qui, al caricamento di ogni tessera, si scava il fondale:
  //  - laghi e fiumi larghi (zone d'acqua della mappa del suolo, a 4 m, la stessa per tutte le tessere:
  //    i bordi tra tessere combaciano): profondita' 0,5 m + 12 cm per metro di distanza dalla riva, fino
  //    a 20 m (un fiume largo 30 m arriva a ~2,3 m al centro, il centro dei laghi a 20 m);
  //  - corsi d'acqua disegnati come nastri (larghi almeno 5 m): al centro fino a 0,4 m + 15% della
  //    larghezza (massimo 3,5 m), a zero sulle rive; non sul bordo della tessera (il nastro della tessera
  //    vicina non si conosce: niente gradini tra tessere).
  // La superficie dell'acqua resta quella di prima (t.ws, per sapere chi e' sott'acqua).
  isWaterOv(x, z) {
    const o = this.ov, px = Math.floor((x - this.xmin) / o.lmpp), py = Math.floor((z - this.zmin) / o.lmpp);
    if (px < 0 || py < 0 || px >= o.lw || py >= o.lh) return false;
    return WATER_CLS.has(this.classOf[this.ovLc[py * o.lw + px]]);
  }
  shoreDist(x, z) {
    for (const r of SHORE_R) for (let k = 0; k < 12; k++) {
      const a = k * Math.PI / 6;
      if (!this.isWaterOv(x + Math.cos(a) * r, z + Math.sin(a) * r)) return r;
    }
    return 400;
  }
  // specchi d'acqua (meta.waters) che toccano un riquadro, con la quota della superficie com'e' disegnata
  // (src/world.js buildWaters): laghi a quota unica, fiumi e canali con la quota di ogni vertice
  watersNear(x0, z0, x1, z1) {
    if (!this.wIdx) {
      this.wIdx = [];
      for (const wt of this.meta.waters || []) wt.o.forEach((ring, oi) => {
        if (ring.length < 4) return;
        let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
        for (const [x, z] of ring) { if (x < a) a = x; if (x > b) b = x; if (z < c) c = z; if (z > d) d = z; }
        const lv = wt.lv ? wt.lv[oi] : null, lvo = wt.lvo ? wt.lvo[oi] : null;
        if (lv == null && !lvo) return;
        this.wIdx.push({ ring, lv, lvo, bb: [a, b, c, d] });
      });
    }
    return this.wIdx.filter((w) => w.bb[0] <= x1 && w.bb[1] >= x0 && w.bb[2] <= z1 && w.bb[3] >= z0);
  }
  carveWater(t, head) {
    const n = t.n, h = t.h, cell = t.cell;
    // quota dell'acqua disegnata: dei laghi (quota unica) o del vertice di riva piu' vicino (fiumi);
    // tra piu' specchi sovrapposti quello con la quota piu' vicina al terreno. Il modello del terreno
    // sotto i laghi sta gia' piu' in basso della superficie (1-2 m): prima si usava quello.
    const W0 = this.watersNear(t.x0 - 50, t.z0 - 50, t.x0 + this.tileSize + 50, t.z0 + this.tileSize + 50).map((w) => {
      if (w.lvo == null) return w;
      const pts = [];        // vertici dei fiumi vicini alla tessera (quota in metri)
      w.ring.forEach(([x, z], i) => { if (x > t.x0 - 300 && x < t.x0 + this.tileSize + 300 && z > t.z0 - 300 && z < t.z0 + this.tileSize + 300) pts.push(x, z, w.lvo[i] / 100); });
      return { ...w, pts };
    });
    const levelAt = (x, z, hh) => {
      let best = null, bd = 1e9;
      for (const w of W0) {
        if (x < w.bb[0] || x > w.bb[1] || z < w.bb[2] || z > w.bb[3]) continue;
        let lv = w.lv;
        if (lv == null) {
          let md = 1e18; for (let i = 0; i < w.pts.length; i += 3) { const d = (w.pts[i] - x) ** 2 + (w.pts[i + 1] - z) ** 2; if (d < md) { md = d; lv = w.pts[i + 2]; } }
          if (lv == null) continue;
        }
        const d = Math.abs(lv - hh);
        if (d < bd && d < 8) { bd = d; best = lv; }
      }
      return best === null ? hh : Math.max(hh, best);
    };
    let ws = null;
    const W = () => ws || (ws = new Float32Array(n * n).fill(NaN));
    // laghi e fiumi larghi (solo se nella tessera c'e' acqua)
    let any = false;
    for (let q = 0; q < t.lc.length && !any; q += 7) if (WATER_CLS.has(this.classOf[t.lc[q]])) any = true;
    if (any) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = t.x0 + i * cell, z = t.z0 + j * cell;
      if (!this.isWaterOv(x, z)) continue;
      const k = j * n + i, dep = Math.min(20, 0.5 + 0.12 * this.shoreDist(x, z));
      W()[k] = levelAt(x, z, h[k]); h[k] -= dep;
    }
    // nastri dei corsi d'acqua: [meta' larghezza x20, n, poi (dx, dz, dh) in cm dall'origine della tessera]
    const d = head.wr;
    if (d && d.length) for (let o = 0; o < d.length;) {
      const hw = d[o] / 20, m = d[o + 1]; o += 2;
      const pts = [];
      for (let k = 0, x = 0, z = 0, y = 0; k < m; k++, o += 3) { x += d[o]; z += d[o + 1]; y += d[o + 2]; pts.push([t.x0 + x / 100, t.z0 + z / 100, y / 100]); }
      if (hw < 2.5) continue;
      const maxD = Math.min(3.5, 0.4 + hw * 2 * 0.15);
      for (let k = 0; k < m - 1; k++) {
        const [ax, az, ay] = pts[k], [bx, bz, by] = pts[k + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9;
        const i0 = Math.max(1, Math.floor((Math.min(ax, bx) - hw - t.x0) / cell)), i1 = Math.min(n - 2, Math.ceil((Math.max(ax, bx) + hw - t.x0) / cell));
        const j0 = Math.max(1, Math.floor((Math.min(az, bz) - hw - t.z0) / cell)), j1 = Math.min(n - 2, Math.ceil((Math.max(az, bz) + hw - t.z0) / cell));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const x = t.x0 + i * cell, z = t.z0 + j * cell;
          let u = ((x - ax) * dx + (z - az) * dz) / L2; u = u < 0 ? 0 : u > 1 ? 1 : u;
          const dd = Math.hypot(x - ax - dx * u, z - az - dz * u);
          if (dd >= hw) continue;
          const lvl = ay + (by - ay) * u, bed = lvl - maxD * Math.pow(1 - dd / hw, 0.7), kk = j * n + i;
          if (bed < h[kk]) { if (isNaN(W()[kk]) || ws[kk] < lvl) ws[kk] = lvl; h[kk] = bed; }
        }
      }
    }
    t.ws = ws;
  }
  // quota della superficie dell'acqua sopra (x, z), o null se li' non c'e' acqua
  waterLevel(x, z) {
    const t = this.tileAt(x, z);
    if (!t || !t.ws) return null;
    const gx = (x - t.x0) / t.cell, gz = (z - t.z0) / t.cell, i = Math.min(t.n - 2, Math.max(0, Math.floor(gx))), j = Math.min(t.n - 2, Math.max(0, Math.floor(gz)));
    let s = 0, c = 0;
    for (const k of [j * t.n + i, j * t.n + i + 1, (j + 1) * t.n + i, (j + 1) * t.n + i + 1]) if (!isNaN(t.ws[k])) { s += t.ws[k]; c++; }
    if (c < 2) return null;
    const lvl = s / c;
    return lvl > this.height(x, z) + 0.05 ? lvl : null;
  }

  height(x, z) {
    const t = this.tileAt(x, z);
    if (t) return Terrain.tri(t.h, t.n, t.n, (x - t.x0) / t.cell, (z - t.z0) / t.cell);
    return this.heightCoarse(x, z);
  }

  // panoramica (minimo locale: sta sempre un po' sotto il terreno vero)
  heightCoarse(x, z) {
    const o = this.ov;
    return Terrain.tri(this.oh, o.hnx, o.hnz, (x - o.hx0) / o.hstep, (z - o.hz0) / o.hstep);
  }

  inside(x, z) {
    const p = this.proj;
    return x >= p.xmin && z >= p.zmin && x <= p.xmax && z <= p.zmax;
  }

  landClass(x, z) {
    const t = this.tileAt(x, z);
    if (t) {
      const px = Math.floor((x - t.x0) / this.mpp) + 1, py = Math.floor((z - t.z0) / this.mpp) + 1;
      return this.classOf[t.lc[Math.min(t.lw - 1, py) * t.lw + Math.min(t.lw - 1, px)]];
    }
    const o = this.ov, px = Math.floor((x - this.xmin) / o.lmpp), py = Math.floor((z - this.zmin) / o.lmpp);
    if (px < 0 || py < 0 || px >= o.lw || py >= o.lh) return 'default';
    return this.classOf[this.ovLc[py * o.lw + px]];
  }

  isUrban(x, z) {
    const k = this.landClass(x, z);
    return k === 'residential' || k === 'commercial' || k === 'retail' || k === 'industrial' || k === 'parking' || k === 'construction' || k === 'yard' || k === 'asphalt';
  }

  makeMaterial(detailTex, map) {
    const mat = new THREE.MeshLambertMaterial({ map });
    // stile stilizzato (src/style.js): zone del suolo a bordi netti (lettura "sharp bilinear" della
    // mappa dei colori a 4 m per pixel invece della sfumatura), colori piu' saturi, poca grana
    const soft = this.style === 'soft';
    const sharpMap = soft ? `#ifdef USE_MAP
          vec2 tsz = vec2(textureSize(map, 0)), tc = vMapUv * tsz - 0.5, ff = clamp((fract(tc) - 0.5) * 3.2 + 0.5, 0.0, 1.0);
          diffuseColor *= texture2D(map, (floor(tc) + ff + 0.5) / tsz);
        #endif` : '#include <map_fragment>';
    const grain = soft ? '0.93 + 0.1 * d1 + 0.08 * (d2 - 0.5)' : '0.72 + 0.32 * d1 + 0.22 * (d2 - 0.5)';
    const vivid = soft ? `float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          diffuseColor.rgb = max(mix(vec3(lum), diffuseColor.rgb, 1.28), 0.0) * 1.03;
          diffuseColor.r = min(diffuseColor.r, max(diffuseColor.g * 1.15, lum * 1.1));   // niente campi arancio
          // prati: macchie di due verdi (zolle e ombre delle nuvole basse) e sfumature morbide
          float greenK = smoothstep(0.01, 0.06, diffuseColor.g - max(diffuseColor.r, diffuseColor.b));
          float gm = texture2D(detailMap, vWPos.xz * 0.031).g * 0.6 + texture2D(detailMap, vWPos.xz * 0.0071 + 0.3).r * 0.4;
          diffuseColor.rgb *= 1.0 + greenK * (smoothstep(0.38, 0.62, gm) - 0.5) * 0.28;
          // verdi meno fluo: piu' profondi e un po' gialli, come l'erba dei ciuffi
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.15, 0.34, 0.06) * (0.75 + 0.6 * gm), greenK * 0.75);` : '';
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.detailMap = { value: detailTex };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying float vUp;')
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvUp = normalize(mat3(modelMatrix) * objectNormal).y;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying float vUp;\nuniform sampler2D detailMap;')
        .replace('#include <map_fragment>', `${sharpMap}
          // imbocchi delle gallerie: il colore riservato (magenta) apre il terreno; sul bordo, dove
          // il filtro lo mescola ai colori vicini, lo si toglie per non lasciare aloni
          float hole = min(diffuseColor.r, diffuseColor.b) - diffuseColor.g;
          if (hole > 0.5) discard;
          if (hole > 0.04) diffuseColor.rgb = clamp((diffuseColor.rgb - hole * vec3(1.0, 0.0, 1.0)) / (1.0 - hole), 0.0, 1.0);
          float d1 = texture2D(detailMap, vWPos.xz * 0.11).r;
          float d2 = texture2D(detailMap, vWPos.xz * 0.013).g;
          ${vivid}
          diffuseColor.rgb *= ${grain};
          // sui pendii molto ripidi (oltre ~45 gradi) affiora la roccia
          float steep = smoothstep(0.26, 0.46, 1.0 - vUp);
          vec3 rock = vec3(0.47, 0.45, 0.42) * (0.75 + 0.5 * d1) * (0.9 + 0.3 * d2);
          diffuseColor.rgb = mix(diffuseColor.rgb, rock, steep * 0.85);`);
    };
    // stesso programma per tutte le tessere (cambia solo la tessitura)
    mat.customProgramCacheKey = () => 'bds-terrain' + (soft ? '-soft' : '');
    return mat;
  }

  // materiale della tessera caricata tk (la tessitura dei colori si crea alla prima richiesta)
  tileMaterial(tk, detailTex) {
    const t = this.tiles.get(tk);
    if (!t.mat) { t.tex = this.makeTexture(t.img); t.img = null; t.mat = this.makeMaterial(detailTex, t.tex); }
    return t.mat;
  }

  overviewMaterial(detailTex) { return this.makeMaterial(detailTex, this.ovTex); }

  // mesh della tessera caricata tk con passo step
  buildTile(tk, step, material) {
    const t = this.tiles.get(tk), lw = t.lw, m = this.mpp;
    return this.buildChunk(t.x0, t.z0, this.tileSize, step, material, 0,
      (x, z) => [(1 + (x - t.x0) / m) / lw, 1 - (1 + (z - t.z0) / m) / lw], (x, z) => Terrain.tri(t.h, t.n, t.n, (x - t.x0) / t.cell, (z - t.z0) / t.cell));
  }

  // pezzo di terreno lontano dalla panoramica, sempre sotto quello vicino (minimo attorno al
  // vertice), cosi' non spunta nelle trincee e nelle valli strette
  buildFarChunk(x0, z0, size, step, material, drop) {
    const o = this.ov, W = o.lw * o.lmpp, H = o.lh * o.lmpp;
    return this.buildChunk(x0, z0, size, step, material, drop,
      (x, z) => [(x - this.xmin) / W, 1 - (z - this.zmin) / H], (x, z) => this.heightCoarse(x, z));
  }

  buildChunk(x0, z0, size, step, material, drop, uvf, hf) {
    const n = Math.round(size / step) + 1;
    const pos = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = x0 + i * step, z = z0 + j * step, k = j * n + i;
      let y = hf(x, z);
      if (drop > 0) for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) y = Math.min(y, hf(x + a * step / 2, z + b * step / 2));
      pos[k * 3] = x; pos[k * 3 + 1] = y - drop; pos[k * 3 + 2] = z;
      const [u, v] = uvf(x, z);
      uv[k * 2] = u; uv[k * 2 + 1] = v;
    }
    const idx = new Uint32Array((n - 1) * (n - 1) * 6);
    let t = 0;
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      idx[t++] = a; idx[t++] = c; idx[t++] = b; idx[t++] = b; idx[t++] = c; idx[t++] = d;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, material);
    m.receiveShadow = true;
    return m;
  }
}
