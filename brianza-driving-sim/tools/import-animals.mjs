// Animali del gioco (gatto, "volpino", uccello) dal campione gratuito "Free Low-Poly Animals" di Vuena
// (github.com/Vuena/free-low-poly-animals-cc0, licenza CC0 1.0: pubblico dominio).
//
//   node tools/import-animals.mjs <cartella GLB del repository>
//
// Per ogni animale: solo il modello leggero (LOD1, ~1.600 vertici: a terra e sugli alberi sono piccoli),
// scheletro e le 12 animazioni; la texture colore ridotta a 512 px (la mappa ORM non serve: il gioco
// usa materiali cartoon). Uscita: data/animals/<nome>.js (glb compresso, come le auto).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';

const dir = process.argv[2];
if (!dir) { console.error('serve la cartella GLB del repository free-low-poly-animals-cc0'); process.exit(1); }
const OUT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'data', 'animals');
fs.mkdirSync(OUT, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const name of ['cat', 'fox', 'owl']) {
  const doc = await io.read(path.join(dir, `animal_${name}.glb`));
  const R = doc.getRoot();
  // via il modello dettagliato (LOD0)
  for (const n of R.listNodes()) if (/LOD0$/.test(n.getName())) n.dispose();
  for (const m of R.listMeshes()) if (/LOD0$/.test(m.getName())) m.dispose();
  // texture: colore a 512 px, niente ORM
  for (const mat of R.listMaterials()) { mat.setMetallicRoughnessTexture(null); mat.setOcclusionTexture(null); }
  for (const t of R.listTextures()) {
    if (/orm/i.test(t.getName())) { t.dispose(); continue; }
    t.setImage(new Uint8Array(await sharp(Buffer.from(t.getImage())).resize(512, 512).png({ compressionLevel: 9 }).toBuffer()));
  }
  await doc.transform(prune());
  const glb = await io.writeBinary(doc);
  const gz = zlib.gzipSync(Buffer.from(glb), { level: 9 });
  fs.writeFileSync(path.join(OUT, name + '.js'), `BDS_DATA('animal_${name}','bin','${gz.toString('base64')}');\n`);
  console.log(name, (glb.length / 1024).toFixed(0), 'KB glb ->', (gz.length / 1024).toFixed(0), 'KB');
}
fs.writeFileSync(path.join(OUT, 'CREDITS.md'), '# Animali\n\nGatto, volpe (il "volpino") e gufo (gli uccelli): campione gratuito "Free Low-Poly Animals" di **Vuena**\n(https://github.com/Vuena/free-low-poly-animals-cc0, https://vuena.itch.io), licenza **CC0 1.0** (pubblico dominio).\nRidotti (solo il modello leggero, texture a 512 px) da `tools/import-animals.mjs`; i colori dei cani e degli\nuccelli sono variazioni fatte nel gioco (src/fauna.js).\n');
