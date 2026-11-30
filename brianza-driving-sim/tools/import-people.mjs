// Personaggi stilizzati (stile grafico "Stilizzato", src/people3d.js): "Ultimate Animated Character
// Pack" di Quaternius (quaternius.com, licenza CC0), dalla copia pubblica in
// github.com/BMOxOMB/Proyecto_ProgramacionConPatrones (Assets/Characters/...). Persone vestite in
// abiti di tutti i giorni, tutte con lo stesso scheletro: le animazioni (camminata, corsa, salto,
// capriola, sparo...) si tengono una volta sola, nel primo modello; gli altri hanno solo la mesh.
// Materiali opachi (la pelle e' tinta nel gioco, persona per persona). Senza texture: colori pieni.
// Uscita: data/char/people.js (BDS_DATA 'multi': intestazione JSON + un GLB per personaggio).
// Uso: node tools/import-people.mjs [cartella con i .gltf gia' scaricati]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, resample, quantize } from '@gltf-transform/functions';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import os from 'node:os';

const OUT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'data', 'char');
const SRC = 'https://media.githubusercontent.com/media/BMOxOMB/Proyecto_ProgramacionConPatrones/main/Assets/Characters/Ultimate%20Animated%20Character%20Pack%20-%20Nov%202019/glTF/';
// il primo porta le animazioni
const NAMES = ['Casual_Male', 'Casual_Female', 'Casual2_Male', 'Casual2_Female', 'Casual3_Male', 'Casual3_Female', 'Casual_Bald',
  'Suit_Male', 'Suit_Female', 'Worker_Male', 'Worker_Female', 'OldClassy_Male', 'OldClassy_Female', 'Chef_Male', 'Doctor_Male_Young', 'Doctor_Female_Young'];
const ANIMS = ['Idle', 'Walk', 'Run', 'Jump', 'Roll', 'Shoot_OneHanded', 'Punch', 'RecieveHit', 'Death', 'Victory'];

const dir = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'uacp-'));
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const header = { names: NAMES, anims: ANIMS, licence: 'CC0 1.0 (Quaternius)' }, glbs = [];
for (const [k, name] of NAMES.entries()) {
  const f = path.join(dir, name + '.gltf');
  if (!fs.existsSync(f)) fs.writeFileSync(f, Buffer.from(await (await fetch(SRC + name + '.gltf')).arrayBuffer()));
  const doc = await io.read(f);
  const root = doc.getRoot();
  for (const m of root.listMaterials()) { m.setMetallicFactor(0); m.setRoughnessFactor(0.75); }
  for (const a of [...root.listAnimations()]) if (k > 0 || !ANIMS.includes(a.getName())) {
    for (const s of a.listSamplers()) s.dispose();
    for (const c of a.listChannels()) c.dispose();
    a.dispose();
  }
  await doc.transform(resample(), prune(), dedup(), quantize({ quantizePosition: 14, quantizeNormal: 10 }));
  const glb = Buffer.from(await io.writeBinary(doc));
  glbs.push(glb);
  console.log(name, glb.length, 'byte', k === 0 ? '(con le animazioni: ' + root.listAnimations().map((a) => a.getName()).join(', ') + ')' : '');
}
const parts = [Buffer.from(JSON.stringify(header)), ...glbs];
const chunks = [];
for (const p of parts) { const len = Buffer.alloc(4); len.writeUInt32LE(p.length); chunks.push(len, p); }
const gz = zlib.gzipSync(Buffer.concat(chunks), { level: 9 });
fs.writeFileSync(path.join(OUT, 'people.js'), `BDS_DATA('char_people','multi','${gz.toString('base64')}');\n`);
fs.writeFileSync(path.join(OUT, 'LICENSE-Quaternius-UACP.txt'), 'Ultimate Animated Character Pack (Nov 2019) by Quaternius - https://quaternius.com\nLicense: CC0 1.0 Universal (Public Domain Dedication) - https://creativecommons.org/publicdomain/zero/1.0/\nObtained from the public copy in https://github.com/BMOxOMB/Proyecto_ProgramacionConPatrones (Assets/Characters).\nModels: ' + NAMES.join(', ') + '\n');
console.log('people.js', gz.length, 'byte');
