import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const f of process.argv.slice(2)) {
  const doc = await io.read(f);
  const out = {};
  for (const n of doc.getRoot().listNodes()) {
    const m = n.getMesh(); if (!m || /wheel/.test(n.getName())) continue;
    for (const p of m.listPrimitives()) {
      const uv = p.getAttribute('TEXCOORD_0').getArray(), pos = p.getAttribute('POSITION').getArray(), I = p.getIndices().getArray();
      for (let t = 0; t < I.length; t += 3) {
        let u = 0, v = 0, z = 0; for (let k = 0; k < 3; k++) { u += uv[I[t + k] * 2] / 3; v += uv[I[t + k] * 2 + 1] / 3; z += pos[I[t + k] * 3 + 2] / 3; }
        const key = Math.floor(u * 8) + ',' + Math.floor(v * 4);
        const o = out[key] || (out[key] = { n: 0, zmin: 9, zmax: -9 }); o.n++; o.zmin = Math.min(o.zmin, z); o.zmax = Math.max(o.zmax, z);
      }
    }
  }
  console.log(f.split('/').pop().padEnd(22), Object.entries(out).sort((a, b) => b[1].n - a[1].n).map(([k, o]) => `${k}:${o.n}[${o.zmin.toFixed(1)}..${o.zmax.toFixed(1)}]`).join(' '));
}
