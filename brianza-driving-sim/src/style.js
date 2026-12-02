import * as THREE from 'three';

// Stile grafico (menu iniziale): realistico, cartoon o stilizzato.
//  - cartoon: luce a fasce piatte (ombra / luce piena, senza sfumature), contorni scuri attorno agli
//    oggetti e sugli spigoli (dalla profondita', src/post.js), colori pieni e saturi, cielo azzurro
//    acceso, niente grana fotografica su facciate e strade;
//  - stilizzato: luce morbida che "avvolge" gli oggetti (le zone in ombra non diventano nere), bordo
//    luminoso in controluce, colori vivi e caldi, ombre azzurrine, cielo saturo, bagliore piu' forte;
//  - animazione 3D (predefinito): come un film d'animazione. Sopra lo stilizzato: il passaggio tra
//    luce e ombra si scalda (arancio-rosato, come la luce che filtra nella materia nei film Pixar),
//    luce di rimbalzo calda dal suolo e cielo che riempie le ombre, ombre e pieghe viola-blu invece
//    che nere, toni separati (ombre fredde, luci calde), sfondo lontano appena sfocato (profondita' di
//    campo), bagliore morbido sulle luci.
// Gli shader della luce si cambiano una volta sola, prima che si compilino i materiali.
export const STYLES = {
  real: { name: 'Realistico' },
  toon: { name: 'Cartoon', outline: 1, photo: false, sat: 0.32, contrast: 0.1, vignette: -0.2, bloom: 0.05, fogFar: 1.35 },
  soft: { name: 'Stilizzato', outline: 0, photo: false, sat: 0.14, contrast: 0.02, vignette: -0.1, bloom: 0.08, warm: 1, fogFar: 1.2 },
  anim: { name: 'Animazione 3D', outline: 0, photo: false, sat: 0.03, contrast: 0.04, vignette: -0.04, bloom: 0.16, warm: 1, fogFar: 0.8, split: 0.9, dof: 2.2, aoTint: [0.16, 0.1, 0.26] },
};

const DOT = 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );';
const IRR = 'vec3 irradiance = dotNL * directLight.color;';
export function applyStyleShaders(style) {
  if (style === 'real' || !STYLES[style]) return;
  const C = THREE.ShaderChunk;
  let rep;
  if (style === 'toon') {
    // due fasce: ombra piatta e luce piena, con un bordo stretto tra le due
    rep = `float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
      dotNL = 0.38 * smoothstep( 0.0, 0.04, dotNL ) + 0.62 * smoothstep( 0.32, 0.38, dotNL );`;
  } else if (style === 'anim') {
    // luce avvolgente piu' morbida, bordo luminoso, e il passaggio luce/ombra che si scalda
    rep = `float nlRaw = dot( geometryNormal, directLight.direction );
      float dotNL = saturate( ( nlRaw + 0.5 ) / 1.5 );
      dotNL = dotNL * dotNL * ( 3.0 - 2.0 * dotNL );
      dotNL += pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 3.0 ) * 0.14 * saturate( dot( geometryViewDir, -directLight.direction ) + 0.4 );
      float termBand = smoothstep( -0.35, 0.05, nlRaw ) * ( 1.0 - smoothstep( 0.05, 0.55, nlRaw ) );`;
  } else {
    // luce avvolgente (wrap) e bordo luminoso in controluce
    rep = `float dotNL = saturate( ( dot( geometryNormal, directLight.direction ) + 0.45 ) / 1.45 );
      dotNL = dotNL * dotNL * ( 3.0 - 2.0 * dotNL );
      dotNL += pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 4.0 ) * 0.1 * saturate( dot( geometryViewDir, -directLight.direction ) + 0.3 );`;
  }
  // stilizzato: le carrozzerie (materiali fisici, lucidi) restano con la luce normale, altrimenti i
  // riflessi della vernice si accendevano anche dal lato in ombra e le auto diventavano bianche
  const keys = style === 'soft' || style === 'anim' ? ['lights_lambert_pars_fragment', 'lights_phong_pars_fragment'] : ['lights_lambert_pars_fragment', 'lights_phong_pars_fragment', 'lights_physical_pars_fragment'];
  for (const k of keys) {
    if (C[k].includes(DOT)) C[k] = C[k].replace(DOT, rep);
    if (style === 'anim' && C[k].includes(IRR)) C[k] = C[k].replace(IRR, 'vec3 irradiance = dotNL * directLight.color * mix( vec3( 1.0 ), vec3( 1.35, 0.92, 0.78 ), termBand );');
  }
}

// colore finale: si parte da quello dell'ora e del meteo (src/main.js) e si spinge verso lo stile
export function stylizeLook(look, style, night) {
  const S = STYLES[style];
  if (!S || style === 'real') return look;
  look.saturation += S.sat * (1 - 0.5 * night);
  look.contrast += S.contrast;
  look.vignette = Math.max(0, look.vignette + S.vignette);
  if (S.warm) { look.wb.x *= 1.03; look.wb.z *= 0.97; look.lift.set(0.02, 0.03, 0.06).multiplyScalar(1 - 0.5 * night); }
  look.split = (S.split || 0) * (1 - 0.6 * night);
  look.dof = S.dof || 0;
  if (S.aoTint) { look.aoTint = look.aoTint || new THREE.Vector3(); look.aoTint.set(...S.aoTint); } else look.aoTint = null;
  // animazione: ombre sollevate (niente zone cupe), un po' piu' di luce, contrasto morbido
  if (style === 'anim') { look.lift.set(0.035, 0.035, 0.07).multiplyScalar(1 - 0.5 * night); look.ao = Math.min(1.15, look.ao * 1.1); look.exposure *= 1 + 0.03 * (1 - night); }
  return look;
}

// cielo: piu' azzurro e pulito di giorno
const TOP = { toon: new THREE.Color(0x2f86ff), soft: new THREE.Color(0x3d8fff), anim: new THREE.Color(0x4a92f5) };
const HOR = { toon: new THREE.Color(0xa9dcff), soft: new THREE.Color(0xbfe4ff), anim: new THREE.Color(0xd6ecff) };
const BOUNCE = new THREE.Color(0xc79a6a);      // luce che rimbalza dal suolo (caldo)
const HAZE = new THREE.Color(0xc8d2f2);        // foschia lavanda in lontananza: i piani si separano come in un film
export function stylizeSky(sky, style) {
  if (style === 'real' || !TOP[style]) return;
  const day = 1 - sky.night, U = sky.uniforms, k = day * 0.75;
  U.stylized.value = style === 'soft' || style === 'anim' ? 1 : 0;
  if (style === 'soft' || style === 'anim') sky.cover = Math.max(sky.cover, 0.42);   // qualche batuffolo anche col sereno
  U.top.value.lerp(TOP[style], k);
  U.horizon.value.lerp(HOR[style], k * 0.8);
  U.cloudCol.value.lerp(new THREE.Color(1.05, 1.05, 1.08), day * 0.6);
  sky.scene.fog.color.lerp(style === 'anim' ? HAZE : HOR[style], k * (style === 'anim' ? 0.8 : 0.6));
  sky.scene.fog.far *= STYLES[style].fogFar; sky.scene.fog.near *= STYLES[style].fogFar;
  sky.hemi.intensity *= style === 'anim' ? 1.3 : style === 'soft' ? 1.25 : 1.1;
  if (style === 'anim') { sky.hemi.groundColor.lerp(BOUNCE, day * 0.7); sky.sun.intensity *= 1.18; }
}
