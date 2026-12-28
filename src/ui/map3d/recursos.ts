// @ts-nocheck
// Carga y caché de activos compartidos del mapa 3D: entornos, kits de Blender, hitos, vehículos, árboles y texturas.
import * as THREE from "three";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { collect, getSharedDracoGltfLoader } from "../car3d";
import { jsonConReintentos } from "../reintentos";
import { getTrackVisual, ENV_TRACK_IDS } from "../trackVisuals";
import { LANDMARKS } from "../landmarks";
import { cargaManifiesto, cargaPieza } from "../kit3d";

export const ASSET = (p) => `${import.meta.env.BASE_URL}assets/${p}`;

// Entornos 3D cargados bajo demanda (rejilla real de altitud y agua de cada circuito)
const envTrackCache = new Map();

export let KIT_TPL = new Map();
let kitTplP = null;
export const CITY_TPL = new Map();
export const CITY_FAR = new Map();
const cityTplP = new Map();
export const HITO_TPL = new Map();
const hitoTplP = new Map();

const especialesP = new Map();
function especialesNecesarias(id, vis) {
  const pref = [];
  if (vis.tunnel) pref.push("especiales/tunel_");
  if (vis.overpass) pref.push("especiales/puente8_");
  if (vis.overArch) pref.push("especiales/hotel_");
  const lms = LANDMARKS[id] || [];
  if (lms.some((l) => l.shape === "ferris" && l.id === "singapore_flyer")) pref.push("especiales/flyer_");
  if (lms.some((l) => l.shape === "ferris" && l.id !== "singapore_flyer")) pref.push("especiales/noria_");
  return pref;
}
function loadEspecialesTemplates(id, vis) {
  const pref = especialesNecesarias(id, vis);
  if (!pref.length) return Promise.resolve();
  if (!especialesP.has(id)) especialesP.set(id, (async () => {
    try {
      const man = await cargaManifiesto("kit");
      const claves = Object.keys(man?.piezas ?? {}).filter((k) => pref.some((p) => k.startsWith(p)));
      await Promise.all(claves.map(async (k) => {
        if (KIT_TPL.has(k)) return;
        const pz = await cargaPieza("kit", k);
        if (pz) KIT_TPL.set(k, kitTemplate(pz.plantilla, pz.entrada));
      }));
    } catch (e) { console.warn("piezas especiales de Blender:", e); }
  })());
  return especialesP.get(id);
}

/** Descarga y cachea el entorno 3D de un circuito si existe (null si no está o falla). De paso deja cargadas las
 *  piezas de Blender que el decorado necesita al montarse (gradas), sin esperar más de unos segundos por ellas. */
export async function loadTrackEnv(id) {
  const vis = getTrackVisual(id);
  const urb = vis.urban;
  // El relieve y el agua se esperan siempre. En móvil se usan las alternativas
  // procedurales si el decorado tarda demasiado. Las plantillas quedan para la siguiente sesión.
  const limite = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches ? 2000 : 6000;
  let reloj;
  const kit = Promise.race([
    Promise.all([loadKitTemplates(), loadEspecialesTemplates(id, vis), urb ? loadCityTemplates(urb) : null, loadHitoTemplates(id)]),
    new Promise((r) => { reloj = setTimeout(r, limite); }),
  ]).finally(() => clearTimeout(reloj));
  if (!ENV_TRACK_IDS.has(id)) {
    await kit;
    return null;
  }
  if (!envTrackCache.has(id)) {
    envTrackCache.set(
      id,
      jsonConReintentos(ASSET(`env-tracks/${id}.json`)).then((env) => { if (!env) envTrackCache.delete(id); return env; }),
    );
  }
  const [env] = await Promise.all([envTrackCache.get(id), kit]);
  return env;
}

// ---- Piezas de Blender (PLAN-BLENDER.md, bloques 1 y 2). Las gradas y el edificio de boxes entran por el propBuilder
// como triángulos, así que heredan el público, los rótulos, el detalle por distancia, la escala de maqueta y las sombras
// del decorado de siempre.
export function loadKitTemplates() {
  if (!kitTplP) kitTplP = (async () => {
    try {
      const man = await cargaManifiesto("kit");
      const claves = Object.keys(man?.piezas ?? {}).filter((k) => k.startsWith("gradas/") || k.startsWith("boxes/") || k.startsWith("pista/"));
      let faltan = !man;
      await Promise.all(claves.map(async (k) => {
        if (KIT_TPL.has(k)) return;
        const pz = await cargaPieza("kit", k);
        if (pz) KIT_TPL.set(k, kitTemplate(pz.plantilla, pz.entrada));
        else faltan = true;
      }));
      if (faltan) kitTplP = null; // la próxima vez se piden las que faltan
    } catch (e) { console.warn("piezas de Blender:", e); }
    return KIT_TPL;
  })();
  return kitTplP;
}

/** Geometría de una silueta lejana, normalizada a la caja de 1 × 1 × 1 con el suelo en y = 0 (como los cubos). */
function cityFarGeo(root, e) {
  root.updateWorldMatrix(true, true);
  const d = e.datos || {}, L = d.L || 20, H = d.H || 20, D = d.D || 20, pos = [], v = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position, idx = o.geometry.index, n = idx ? idx.count : p.count;
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, idx ? idx.getX(i) : i).applyMatrix4(o.matrixWorld); pos.push(v.x / L, v.y / H, v.z / D); }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

export function loadCityTemplates(style) {
  if (!cityTplP.has(style)) cityTplP.set(style, (async () => {
    try {
      const man = await cargaManifiesto("kit");
      const claves = Object.keys(man?.piezas ?? {}).filter((k) => k.startsWith(`ciudad/${style}_`));
      const lejanas = [], out = [];
      const fondo = Object.keys(man?.piezas ?? {}).filter(k => k.startsWith(`ciudad/lejana_${style}_`));
      await Promise.all([...claves, ...fondo].map(async (k) => {
        const pz = await cargaPieza("kit", k);
        if (!pz) return;
        if (k.startsWith("ciudad/lejana_")) lejanas.push({ k, geo: cityFarGeo(pz.plantilla, pz.entrada), alta: !!pz.entrada.datos?.alta });
        else out.push({ k, tpl: kitTemplate(pz.plantilla, pz.entrada), torre: !!pz.entrada.datos?.torre });
      }));
      out.sort((a, b) => a.k.localeCompare(b.k));
      CITY_TPL.set(style, out);
      lejanas.sort((a, b) => a.k.localeCompare(b.k));
      CITY_FAR.set(style, lejanas);
    } catch (e) { console.warn("edificios de Blender:", e); }
    return CITY_TPL.get(style) || [];
  })());
  return cityTplP.get(style);
}

export function loadHitoTemplates(id) {
  if (!hitoTplP.has(id)) hitoTplP.set(id, (async () => {
    try {
      const man = await cargaManifiesto("kit");
      await Promise.all(Object.keys(man?.piezas ?? {}).filter((k) => k.startsWith(`hitos/${id}_`)).map(async (k) => {
        if (HITO_TPL.has(k.slice(6))) return;
        const pz = await cargaPieza("kit", k);
        if (pz) HITO_TPL.set(k.slice(6), kitTemplate(pz.plantilla, pz.entrada));
        else hitoTplP.delete(id);
      }));
      if (!man) hitoTplP.delete(id);
    } catch (e) { console.warn("monumentos de Blender:", e); }
  })());
  return hitoTplP.get(id);
}

/**
 * Pantalla de LED de la Esfera de Las Vegas: cambia de imagen cada 14 s (un ojo que mira alrededor, la Tierra
 * girando, una bandera a cuadros que ondea y ondas de colores), con los puntos de LED de cerca y más brillo de noche.
 * c: centro de la esfera en las coordenadas de la pieza; uTime y uFlood, los uniformes de la escena (U).
 */
export function esferaMat(c, uTime, uFlood) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime, uFlood, uC: { value: new THREE.Vector3(...c) } },
    vertexShader: `varying vec3 vD; varying vec3 vP; uniform vec3 uC;
      void main(){ vD = normalize(position - uC); vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uTime, uFlood; varying vec3 vD; varying vec3 vP;
      float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
      vec3 escena(float k, vec3 d, float t){
        float lon = atan(d.z, d.x), lat = asin(clamp(d.y, -1.0, 1.0));
        if (k < 0.5) { // ojo que mira alrededor y parpadea
          vec3 mira = normalize(vec3(sin(t * 0.4) * 0.5, 0.1 + 0.15 * sin(t * 0.27), 1.0));
          float a = acos(clamp(dot(d, mira), -1.0, 1.0));
          vec3 c = vec3(0.92, 0.9, 0.86) * (1.0 - 0.5 * smoothstep(0.6, 1.4, a));
          c = mix(c, mix(vec3(0.05, 0.45, 0.6), vec3(0.3, 0.75, 0.45), smoothstep(0.1, 0.45, a)), step(a, 0.5));
          c = mix(c, vec3(0.02), step(a, 0.2));
          c += vec3(1.0) * step(length(vec2(a * cos(lon), a) - vec2(0.12, 0.12)), 0.05) * step(a, 0.3);
          float lid = 1.0 - step(0.97, fract(t / 4.0)) * step(abs(lat - 0.1), 0.9); // parpadeo
          return c * lid;
        }
        if (k < 1.5) { // la Tierra girando
          float ca = cos(t * 0.25), sa = sin(t * 0.25); vec3 q = vec3(ca * d.x + sa * d.z, d.y, -sa * d.x + ca * d.z);
          float tierra = step(0.55, n3(q * 2.2) * 0.65 + n3(q * 5.0) * 0.35);
          vec3 c = mix(vec3(0.03, 0.18, 0.55), mix(vec3(0.15, 0.5, 0.18), vec3(0.75, 0.65, 0.45), n3(q * 8.0)), tierra);
          c = mix(c, vec3(0.95), step(0.86, abs(q.y)));
          c = mix(c, vec3(1.0), smoothstep(0.62, 0.8, n3(q * 3.0 + vec3(t * 0.05, 0.0, 0.0))) * 0.7);
          return c;
        }
        if (k < 2.5) { // bandera a cuadros que ondea
          vec2 uv = vec2(lon * 2.5, lat * 5.0 + 0.6 * sin(lon * 3.0 - t * 2.0));
          float ch = mod(floor(uv.x) + floor(uv.y), 2.0);
          return mix(vec3(0.05), vec3(0.95), ch) * (0.75 + 0.25 * sin(lon * 3.0 - t * 2.0));
        }
        // ondas de colores que suben
        float w = sin(lat * 9.0 - t * 1.6 + sin(lon * 2.0 + t * 0.5) * 1.5);
        return 0.55 + 0.45 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + w * 0.25 + t * 0.05));
      }
      void main(){
        vec3 d = normalize(vD);
        float T = uTime / 14.0, k = mod(floor(T), 4.0), f = fract(T);
        vec3 c = escena(k, d, uTime);
        if (f > 0.93) c = mix(c, escena(mod(k + 1.0, 4.0), d, uTime), smoothstep(0.93, 1.0, f));
        // puntos de LED: de cerca se ve la rejilla
        vec2 g = vec2(atan(d.z, d.x) * 180.0, asin(clamp(d.y, -1.0, 1.0)) * 180.0);
        float px = fwidth(g.x) + fwidth(g.y), dot_ = smoothstep(0.5, 0.3, length(fract(g) - 0.5));
        c *= mix(1.0, 0.35 + 0.65 * dot_, 1.0 - smoothstep(0.3, 0.9, px));
        gl_FragColor = vec4(c * (0.85 + 1.6 * uFlood), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/**
 * Fachadas de las Flame Towers de Bakú: de día, cristal azul con las plantas marcadas y el reflejo del cielo arriba;
 * de noche (uFlood), las pantallas de LED muestran llamas que suben por las torres.
 */
export function llamasMat(uTime, uFlood) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime, uFlood },
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uTime, uFlood; varying vec3 vP;
      float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
      void main(){
        float t = clamp(vP.y / 182.0, 0.0, 1.0);
        float piso = step(0.12, fract(vP.y / 3.6));
        vec3 dia = mix(vec3(0.10, 0.20, 0.32), vec3(0.50, 0.66, 0.82), smoothstep(0.2, 1.0, t)) * (0.75 + 0.25 * piso);
        vec3 q = vec3(vP.x * 0.05, vP.y * 0.018 - uTime * 0.7, vP.z * 0.05);
        float n = n3(q) * 0.55 + n3(q * 2.3 + 4.0) * 0.3 + n3(q * 5.1 + 9.0) * 0.15;
        float llama = smoothstep(0.25, 0.75, n + 0.35 - t * 0.55);
        vec3 fuego = mix(vec3(0.55, 0.04, 0.0), mix(vec3(1.0, 0.45, 0.02), vec3(1.0, 0.85, 0.35), smoothstep(0.7, 1.0, llama)), llama) * (0.2 + 1.8 * llama);
        vec3 c = mix(dia, fuego * (0.7 + 0.3 * piso), smoothstep(0.15, 0.6, uFlood));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

export function kitTemplate(root, e) {
  root.updateWorldMatrix(true, true);
  const lv = [0, 1, 2].map(() => ({ P: [], C: [], K: [], A: [], R: [], RX: [] })), v = new THREE.Vector3();
  const rotY = new Map(), rotX = new Map();
  const tris = [];
  root.traverse((o) => {
    if (!o.isMesh || o.name === "NAV") return;
    const g = o.geometry, pos = g.attributes.position, pat = g.attributes._pat, lod = g.attributes._lod, idx = g.index;
    const m = Array.isArray(o.material) ? o.material[0] : o.material, name = m?.name || "";
    const kind = name === "PÚBLICO" ? 1 : name.startsWith("RÓTULO") ? 2 : name === "ACENTO" ? 3 : name === "EQUIPO" ? 4 : name === "EQUIPO_2" ? 5 : 0;
    const rot = kind === 2 ? parseInt(name.split("_")[1] || "1", 10) || 1 : 0;
    const n = idx ? idx.count : pos.count;
    for (let i = 0; i + 2 < n; i += 3) {
      const P = [];
      let lvl = 0, pt = 0;
      for (let j = 0; j < 3; j++) {
        const q = idx ? idx.getX(i + j) : i + j;
        v.fromBufferAttribute(pos, q).applyMatrix4(o.matrixWorld);
        P.push(v.x, v.y, v.z);
        if (lod) lvl = Math.max(lvl, Math.round(lod.getX(q)));
        if (pat) pt = Math.round(pat.getX(q));
        if (rot) {
          const r = rotY.get(rot) || [1e9, -1e9]; r[0] = Math.min(r[0], v.y); r[1] = Math.max(r[1], v.y); rotY.set(rot, r);
          const rx = rotX.get(rot) || [1e9, -1e9]; rx[0] = Math.min(rx[0], v.x); rx[1] = Math.max(rx[1], v.x); rotX.set(rot, rx);
        }
      }
      tris.push({ P, lvl: Math.min(2, lvl), kind, pt, rot, c: m.color });
    }
  });
  for (const t of tris) {
    const L = lv[t.lvl];
    L.P.push(...t.P);
    for (let j = 0; j < 3; j++) L.C.push(t.c.r, t.c.g, t.c.b);
    L.K.push(t.kind); L.A.push(t.pt);
    const r = t.rot ? rotY.get(t.rot) : null, rx = t.rot ? rotX.get(t.rot) : null;
    L.R.push(t.rot, r ? r[0] : 0, r ? r[1] : 1);
    L.RX.push(rx ? rx[0] : 0, rx ? rx[1] : 1);
  }
  const d = e.datos || {};
  let zv = 0;
  for (const t of tris) for (let j = 2; j < 9; j += 3) zv = Math.max(zv, t.P[j] - (d.zf || 0));
  return { L: d.L || 10, D: d.D || 14, H: d.H || 10, zf: d.zf || 0, zv, datos: d, lv: lv.map((L) => ({ P: new Float32Array(L.P), C: new Float32Array(L.C), K: L.K, A: L.A, R: L.R, RX: L.RX })) };
}

/** Malla suelta (con colores de vértice, en luz lineal) de una plantilla del kit, con los tres niveles de detalle. */
export function kitGeo(tpl, acento = 0xc81e1e, mz = null) {
  const pos = [], col = [], ca = new THREE.Color(acento);
  for (const L of tpl.lv) for (let t = 0; t < L.K.length; t++) for (let j = 0; j < 3; j++) {
    const b = t * 9 + j * 3, z = L.P[b + 2];
    pos.push(L.P[b], L.P[b + 1], mz ? mz(z) : z);
    if (L.K[t] === 3) col.push(ca.r, ca.g, ca.b); else col.push(L.C[b], L.C[b + 1], L.C[b + 2]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

const SC_COLORS = {
  pintura: [0.72, 0.74, 0.78], negro: [0.025, 0.025, 0.03], carbono: [0.05, 0.052, 0.058], metal: [0.55, 0.57, 0.6],
  llanta: [0.09, 0.095, 0.1], goma: [0.018, 0.018, 0.018], cristal: [0.02, 0.026, 0.034], rojo: [0.45, 0.015, 0.015],
  ambar: [0.9, 0.35, 0.02], acento: [0.6, 0.03, 0.03],
};
let modManifestCache = null, modLandmarkManCache = null, modGltfLoaderP = null, modScCache = null, modCrewCache = null, modYachtCache = null;
const modEnvTreeCache = new Map();
const modLandmarkCache = new Map();
const modKitCache = new Map();
const modTexImgCache = new Map();
const modHdriRawCache = new Map();
const modHdrLoader = new HDRLoader();

export function modLoadManifest() {
  if (!modManifestCache) modManifestCache = jsonConReintentos(`${ASSET("models/")}manifest.json`).then((m) => { if (!m) modManifestCache = null; return m; });
  return modManifestCache;
}

export function modLoadLandmarkManifest() {
  if (!modLandmarkManCache) modLandmarkManCache = jsonConReintentos(`${ASSET("landmarks/")}manifest.json`).then((m) => { if (!m) modLandmarkManCache = null; return m; });
  return modLandmarkManCache;
}

export function modLoadKitGlb(key) {
  if (!modKitCache.has(key)) modKitCache.set(key, (async () => {
    try {
      const man = await modLoadManifest();
      const file = man?.kit?.[key];
      if (!file) return null;
      const loader = await getSharedGltfLoader();
      const gltf = await loader.loadAsync(`${ASSET("models/")}${file}`);
      gltf.scene.updateWorldMatrix(true, true);
      const bb = new THREE.Box3().setFromObject(gltf.scene);
      if (bb.isEmpty()) return null;
      const sz = bb.getSize(new THREE.Vector3()), ctr = bb.getCenter(new THREE.Vector3());
      const targetH = key === "crane" ? 6.5 : key === "heli" ? 3.8 : 1.72;
      const sc = targetH / Math.max(0.05, sz.y);
      gltf.scene.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = key !== "heli";
        o.receiveShadow = true;
        const m = o.material;
        if (m) {
          if ("envMapIntensity" in m) m.envMapIntensity = 1.45;
          if ("metalness" in m && typeof m.metalness === "number") m.metalness = Math.min(m.metalness, 0.55);
        }
      });
      const grp = new THREE.Group();
      gltf.scene.scale.setScalar(sc);
      gltf.scene.position.set(-ctr.x * sc, -bb.min.y * sc, -ctr.z * sc);
      grp.add(gltf.scene);
      return grp;
    } catch (e) { console.warn("kit .glb:", key, e); modKitCache.delete(key); return null; }
  })());
  return modKitCache.get(key);
}

export function modLoadLandmarkGlb(trackId, lmId) {
  const key = `${trackId}/${lmId}`;
  if (!modLandmarkCache.has(key)) modLandmarkCache.set(key, (async () => {
    try {
      const man = await modLoadLandmarkManifest();
      if (!man?.glb?.[key]) return null;
      const loader = await getSharedGltfLoader();
      const gltf = await loader.loadAsync(`${ASSET("landmarks/")}${key}.glb`);
      gltf.scene.updateWorldMatrix(true, true);
      const raw = [], bb = new THREE.Box3();
      gltf.scene.traverse((o) => {
        if (!o.isMesh || !o.geometry) return;
        const g = o.geometry.clone();
        g.applyMatrix4(o.matrixWorld);
        g.computeBoundingBox();
        if (g.boundingBox) bb.union(g.boundingBox);
        const m = Array.isArray(o.material) ? o.material[0].clone() : o.material.clone();
        if ("envMapIntensity" in m) m.envMapIntensity = 1.55;
        if ("metalness" in m && typeof m.metalness === "number") m.metalness = Math.min(m.metalness, 0.45);
        if ("roughness" in m && typeof m.roughness === "number") m.roughness = Math.max(0.32, m.roughness);
        if ("color" in m && m.color?.isColor && !m.map) {
          const lum = m.color.r * 0.299 + m.color.g * 0.587 + m.color.b * 0.114;
          if (lum < 0.18) m.color.lerp(new THREE.Color(0xd8dde4), 0.35);
        }
        raw.push({ geo: g, mat: m });
      });
      if (!raw.length || bb.isEmpty()) return null;
      const sz = bb.getSize(new THREE.Vector3()), ctr = bb.getCenter(new THREE.Vector3());
      const invH = 1 / Math.max(0.01, sz.y);
      const norm = new THREE.Matrix4().makeScale(invH, invH, invH).multiply(new THREE.Matrix4().makeTranslation(-ctr.x, -bb.min.y, -ctr.z));
      for (const p of raw) { p.geo.applyMatrix4(norm); p.geo.computeBoundingSphere(); }
      return { parts: raw };
    } catch (e) { console.warn("hito .glb:", key, e); modLandmarkCache.delete(key); return null; }
  })());
  return modLandmarkCache.get(key);
}

export function getSharedGltfLoader() {
  return getSharedDracoGltfLoader();
}

export function modLoadSafetyCar() {
  if (!modScCache) modScCache = (async () => {
    try {
      const base = ASSET("models/");
      const man = await modLoadManifest();
      if (!man?.safety) return null;
      const loader = await getSharedGltfLoader();
      const build = async (file) => {
        const gltf = await loader.loadAsync(base + file);
        const body = collect(), bar = collect();
        let nBar = 0;
        gltf.scene.updateWorldMatrix(true, true);
        gltf.scene.traverse((o) => {
          if (!o.isMesh) return;
          const q = o.geometry.attributes.position, f = new Float32Array(q.count * 3);
          for (let i = 0; i < q.count; i++) f.set([q.getX(i), q.getY(i), q.getZ(i)], i * 3);
          let g = new THREE.BufferGeometry();
          g.setAttribute("position", new THREE.BufferAttribute(f, 3));
          if (o.geometry.index) g.setIndex(o.geometry.index.clone());
          g.applyMatrix4(o.matrixWorld);
          g = toCreasedNormals(g, 0.6);
          if (o.name === "luz") { bar.keep(g, [1, 1, 1]); nBar++; } else body.keep(g, SC_COLORS[o.name] ?? SC_COLORS.negro);
        });
        if (!nBar) return { car: body.done(), bar: null };
        const lb = bar.done(), p = lb.attributes.position, bb = new THREE.Box3(), v = new THREE.Vector3();
        for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (v.x > -1.2) bb.expandByPoint(v); }
        if (!bb.isEmpty()) {
          const sz = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3());
          bar.keep(new THREE.BoxGeometry(Math.max(0.1, sz.x + 0.04), Math.max(0.05, sz.y + 0.03), sz.z + 0.04).translate(c.x, c.y + 0.01, c.z).toNonIndexed(), [1, 1, 1]);
        }
        lb.dispose();
        return { car: body.done(), bar: bar.done() };
      };
      const [hi, lo] = await Promise.all([build(man.safety), man.safetyLo ? build(man.safetyLo) : null]);
      return { hi, lo: lo ?? hi };
    } catch (e) { console.warn("coche de seguridad .glb:", e); modScCache = null; return null; }
  })();
  return modScCache;
}

export function modLoadEnvTree(key) {
  if (!modEnvTreeCache.has(key)) modEnvTreeCache.set(key, (async () => {
    try {
      const base = ASSET("models/"), man = await modLoadManifest(), file = man?.trees?.[key];
      if (!file) return null;
      const loader = await getSharedGltfLoader();
      const parse = async (f) => {
        const gltf = await loader.loadAsync(base + f);
        const parts = [];
        gltf.scene.updateWorldMatrix(true, true);
        gltf.scene.traverse((o) => {
          if (!o.isMesh) return;
          const geo = o.geometry.clone();
          geo.applyMatrix4(o.matrixWorld);
          const m = o.material.clone();
          if (m.alphaTest > 0) { m.transparent = false; m.depthWrite = true; m.side = THREE.DoubleSide; m.alphaTest = Math.min(m.alphaTest, 0.35); }
          m.roughness = Math.max(m.roughness ?? 0.85, 0.85);
          m.metalness = 0;
          parts.push({ geo, mat: m, tintable: o.name !== "trunk" });
        });
        return parts.length ? parts : null;
      };
      const hi = await parse(file);
      if (!hi) return null;
      const loFile = key === "leaf" ? man?.trees?.leafLo : null;
      let lo = loFile ? await parse(loFile) : null;
      if (key === "palm" && !lo) {
        const bb = new THREE.Box3();
        for (const pt of hi) { pt.geo.computeBoundingBox(); if (pt.geo.boundingBox) bb.union(pt.geo.boundingBox); }
        const hTot = Math.max(0.5, bb.max.y - bb.min.y), rMax = Math.max(0.25, Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) * 0.5);
        const hTr = hTot * 0.82;
        const trGeo = new THREE.CylinderGeometry(rMax * 0.055, rMax * 0.11, hTr, 5, 1).translate(0, bb.min.y + hTr * 0.5, 0);
        const trMat = new THREE.MeshStandardMaterial({ color: 0x6b5842, roughness: 0.92, metalness: 0 });
        const fPos = [], fNrm = [];
        const nFronds = 7, yTop = bb.min.y + hTr;
        for (let f = 0; f < nFronds; f++) {
          const ang = (f / nFronds) * Math.PI * 2 + (f % 2) * 0.18;
          const ca = Math.cos(ang), sa = Math.sin(ang), px = -sa, pz = ca;
          const r1 = rMax * 0.48, r2 = rMax * 0.96, y1 = yTop + hTot * 0.16, y2 = yTop - hTot * 0.05;
          const w0 = rMax * 0.10, w1 = rMax * 0.22;
          const p0L = [px * w0, yTop, pz * w0], p0R = [-px * w0, yTop, -pz * w0];
          const p1L = [ca * r1 + px * w1, y1, sa * r1 + pz * w1], p1R = [ca * r1 - px * w1, y1, sa * r1 - pz * w1];
          const p2 = [ca * r2, y2, sa * r2];
          for (const v of [p0L, p1L, p1R, p0L, p1R, p0R, p1L, p2, p1R]) { fPos.push(v[0], v[1], v[2]); fNrm.push(ca * 0.3, 0.92, sa * 0.3); }
        }
        const fGeo = new THREE.BufferGeometry();
        fGeo.setAttribute("position", new THREE.Float32BufferAttribute(fPos, 3));
        fGeo.setAttribute("normal", new THREE.Float32BufferAttribute(fNrm, 3));
        const fMat = new THREE.MeshStandardMaterial({ color: 0x3b6e34, roughness: 0.88, metalness: 0, side: THREE.DoubleSide });
        lo = [{ geo: trGeo, mat: trMat, tintable: false }, { geo: fGeo, mat: fMat, tintable: true }];
      }
      return { hi, lo };
    } catch (e) { console.warn("árbol .glb:", key, e); modEnvTreeCache.delete(key); return null; }
  })());
  return modEnvTreeCache.get(key);
}

export function modLoadCrewModels() {
  if (!modCrewCache) modCrewCache = (async () => {
    try {
      const base = ASSET("models/"), man = await modLoadManifest();
      if (!man?.crew?.stand || !man?.crew?.crouch) return null;
      const loader = await getSharedGltfLoader();
      const parse = async (f) => {
        const gltf = await loader.loadAsync(base + f);
        let geo = null;
        gltf.scene.updateWorldMatrix(true, true);
        gltf.scene.traverse((o) => {
          if (!o.isMesh || geo) return;
          const g = o.geometry.clone();
          g.applyMatrix4(o.matrixWorld);
          const cAttr = g.attributes.color;
          if (cAttr && cAttr.itemSize !== 3) {
            const arr = new Float32Array(cAttr.count * 3);
            for (let i = 0; i < cAttr.count; i++) { arr[i * 3] = cAttr.getX(i); arr[i * 3 + 1] = cAttr.getY(i); arr[i * 3 + 2] = cAttr.getZ(i); }
            g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
          }
          geo = g;
        });
        return geo;
      };
      const [stand, crouch] = await Promise.all([parse(man.crew.stand), parse(man.crew.crouch)]);
      return stand && crouch ? { stand, crouch } : null;
    } catch (e) { console.warn("mecánicos .glb:", e); modCrewCache = null; return null; }
  })();
  return modCrewCache;
}

export function modLoadYachtModel() {
  if (!modYachtCache) modYachtCache = (async () => {
    try {
      const base = ASSET("models/"), man = await modLoadManifest();
      if (!man?.yacht) return null;
      const loader = await getSharedGltfLoader();
      const gltf = await loader.loadAsync(base + man.yacht);
      let res = null;
      gltf.scene.updateWorldMatrix(true, true);
      gltf.scene.traverse((o) => {
        if (!o.isMesh || res) return;
        const geo = o.geometry.clone();
        geo.applyMatrix4(o.matrixWorld);
        const mat = o.material.clone();
        mat.roughness = 0.40; mat.metalness = 0.08; mat.side = THREE.DoubleSide; mat.vertexColors = false;
        res = { geo, mat };
      });
      return res;
    } catch (e) { console.warn("yate .glb:", e); modYachtCache = null; return null; }
  })();
  return modYachtCache;
}

export function modLoadTexImage(kind) {
  if (!modTexImgCache.has(kind)) {
    modTexImgCache.set(kind, new Promise((resolve) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = ASSET(`tex/${kind}.webp`);
    }));
  }
  return modTexImgCache.get(kind);
}

export function modLoadHdriRaw(preset) {
  if (!modHdriRawCache.has(preset)) {
    modHdriRawCache.set(preset, new Promise((resolve) => {
      modHdrLoader.load(ASSET(`env/${preset}.hdr`), (hdr) => resolve(hdr), undefined, () => { modHdriRawCache.delete(preset); resolve(null); });
    }));
  }
  return modHdriRawCache.get(preset);
}

export function cloneTemplateTex(srcTex, maxAniso, disposeBag) {
  if (!srcTex?.image) return null;
  const tex = new THREE.Texture(srcTex.image);
  tex.flipY = srcTex.flipY;
  tex.colorSpace = srcTex.colorSpace;
  tex.wrapS = srcTex.wrapS;
  tex.wrapT = srcTex.wrapT;
  tex.magFilter = srcTex.magFilter;
  tex.minFilter = srcTex.minFilter;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  disposeBag.push(tex);
  return tex;
}
