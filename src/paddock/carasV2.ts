// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// Caras de los personajes v2 que no tienen foto: pieles fotográficas de MakeHuman, ocho formas de cara, cejas, pestañas y
// peinados. Los datos los saca scripts/blender/caras.py. Si no se pueden cargar, queda el rostro dibujado de antes.
import * as THREE from "three";
import { getSharedDracoGltfLoader } from "../ui/car3d";
import type { GeneroPersonaje } from "./personajes";

interface FichaPiel { genero: GeneroPersonaje; origen: "claro" | "asia" | "oscuro"; edad: string; barba: boolean; tono: string }
interface IndiceCaras {
  formas: string[];
  zona: [number, number, number, number];
  cabezas: Record<GeneroPersonaje, { puntos: number; desde: number; alto: number; escalas: number[] }>;
  pieles: Record<string, FichaPiel>;
}
export interface DatosCaras {
  indice: IndiceCaras;
  formas: Record<GeneroPersonaje, { puntos: Int16Array; difs: Int8Array[] }>;
  /** Peinados, cejas, pestañas y gorra: en coordenadas del cuerpo en reposo. */
  complementos: Map<string, THREE.Mesh>;
  /** Peinados de pelo.py (y su versión `_lo`) y dónde nace el pelo. */
  peinados: Map<string, THREE.Mesh>;
  cuero: THREE.Texture;
}
/** Cara de un personaje sin foto. */
export interface CaraElegida { piel: string; tono: string; forma: number; fuerza: number; cejas: string; pestanas: string }

let datos: DatosCaras | null = null;
export const carasListas = () => datos;

/** Lee las posiciones y los desplazamientos de formas.bin. */
export function leeFormas(indice: IndiceCaras, bin: ArrayBuffer): DatosCaras["formas"] {
  const de = (g: GeneroPersonaje) => {
    const { puntos: n, desde } = indice.cabezas[g];
    return {
      puntos: new Int16Array(bin, desde, n * 3),
      difs: indice.formas.map((_, k) => new Int8Array(bin, desde + n * 6 + k * n * 3, n * 3)),
    };
  };
  return { hombre: de("hombre"), mujer: de("mujer") };
}

export async function cargaCaras(base: string): Promise<DatosCaras | null> {
  if (datos) return datos;
  try {
    const loader = await getSharedDracoGltfLoader();
    const [indice, bin, glb, glbPelo, cuero] = await Promise.all([
      fetch(`${base}caras.json`).then((r) => { if (!r.ok) throw new Error(`caras.json ${r.status}`); return r.json(); }),
      fetch(`${base}formas.bin`).then((r) => { if (!r.ok) throw new Error(`formas.bin ${r.status}`); return r.arrayBuffer(); }),
      loader.loadAsync(`${base}complementos.glb`),
      loader.loadAsync(`${base}pelo.glb`),
      new THREE.TextureLoader().loadAsync(`${base}cuero.webp`),
    ]);
    const complementos = new Map<string, THREE.Mesh>();
    glb.scene.updateMatrixWorld(true);
    glb.scene.traverse((m) => { if (m.isMesh) complementos.set(m.name.replace(/_\d$/, "").replace(/^Mesh_/, ""), m); });
    const peinados = new Map<string, THREE.Mesh>();
    glbPelo.scene.updateMatrixWorld(true);
    glbPelo.scene.traverse((m) => { if (m.isMesh) peinados.set(m.name, m); });
    datos = { peinados, cuero, indice, formas: leeFormas(indice, bin), complementos };
  } catch (e) {
    console.warn("caras v2 (se usan las dibujadas):", e);
  }
  return datos;
}

const mezcla = (n: number) => { let h = (n | 0) ^ 0x9e3779b9; h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); h = Math.imul(h ^ (h >>> 13), 0x45d9f3b); return (h ^ (h >>> 16)) >>> 0; };

/** Elige una cara fija para cada semilla, acorde con el tono de piel, el género y la barba que pide la ficha. */
export function eligeCara(indice: IndiceCaras, o: { genero: GeneroPersonaje; piel?: string; barba?: boolean; semilla: number }): CaraElegida {
  const h = mezcla(o.semilla), c = parseInt((o.piel ?? "#e3b28b").slice(1), 16);
  const claridad = (((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11) / 255;
  const origen = claridad < 0.52 ? "oscuro" : (h >>> 3) % (claridad < 0.68 ? 3 : 7) === 0 ? "asia" : "claro";
  const todas = Object.entries(indice.pieles).filter(([, p]) => p.genero === o.genero);
  let lista = todas.filter(([, p]) => p.origen === origen && p.barba === (!!o.barba && origen === "claro"));
  if (!lista.length) lista = todas;
  const [piel, ficha] = lista[(h >>> 7) % lista.length];
  const m = o.genero === "mujer";
  return {
    piel, tono: ficha.tono, forma: (h >>> 11) % indice.formas.length, fuerza: 0.65 + ((h >>> 15) % 3) * 0.2,
    cejas: m ? `Cejas_m${1 + ((h >>> 18) % 2)}` : `Cejas_h${1 + ((h >>> 18) % 3)}`, pestanas: m ? "Pestanas_m" : "Pestanas_h",
  };
}

// ------------------------------------------------------------------ geometría
const vecinos = new WeakMap<THREE.BufferGeometry, Int32Array>();
const deformadas = new Map<string, THREE.BufferGeometry>();

/** Punto de formas.bin más cercano a cada vértice (-1 si no hay ninguno al lado: no se mueve). `dy`: ver `desnivel`. */
function vecinosDe(geo: THREE.BufferGeometry, puntos: Int16Array, dy: number): Int32Array {
  const hit = vecinos.get(geo);
  if (hit) return hit;
  const p = geo.attributes.position, out = new Int32Array(p.count), max = 0.007 ** 2;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i) - dy, z = p.getZ(i);
    let mejor = max, cual = -1;
    for (let k = 0; k < puntos.length; k += 3) {
      const a = puntos[k] / 10000 - x; if (a * a > mejor) continue;
      const b = puntos[k + 1] / 10000 - y, c = puntos[k + 2] / 10000 - z, d = a * a + b * b + c * c;
      if (d < mejor) { mejor = d; cual = k / 3; }
    }
    out[i] = cual;
  }
  vecinos.set(geo, out);
  return out;
}

/** Normales suavizadas también entre los vértices repetidos en los cortes del mapa de texturas. */
export function normalesUnidas(g: THREE.BufferGeometry) {
  g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, suma = new Map<string, number[]>();
  const clave = (i: number) => `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`;
  for (let i = 0; i < p.count; i++) {
    const s = suma.get(clave(i)) ?? suma.set(clave(i), [0, 0, 0]).get(clave(i));
    s[0] += n.getX(i); s[1] += n.getY(i); s[2] += n.getZ(i);
  }
  for (let i = 0; i < p.count; i++) { const s = suma.get(clave(i)), l = Math.hypot(...s) || 1; n.setXYZ(i, s[0] / l, s[1] / l, s[2] / l); }
}

/** Cuánto más alta está la cabeza del personaje que la de los datos (los cuerpos se apoyan en la suela del zapato). */
const desnivel = (cabeza: THREE.BufferGeometry, alto: number) => {
  if (cabeza.userData.desnivel === undefined) {
    let m = -Infinity;
    for (let i = 0, p = cabeza.attributes.position; i < p.count; i++) m = Math.max(m, p.getY(i));
    cabeza.userData.desnivel = m - alto;
  }
  return cabeza.userData.desnivel as number;
};

/** Coordenadas del mapa de MakeHuman del vértice, llevadas al recorte de la cabeza. */
function uvPiel(geo: THREE.BufferGeometry, zona: IndiceCaras["zona"]): THREE.BufferAttribute {
  const uv = geo.userData.origUv ?? geo.attributes.uv, out = new Float32Array(uv.count * 2);
  for (let i = 0; i < uv.count; i++) {
    out[i * 2] = (uv.getX(i) - zona[0]) / (zona[2] - zona[0]);
    out[i * 2 + 1] = (1 - uv.getY(i) - zona[1]) / (zona[3] - zona[1]);
  }
  return new THREE.BufferAttribute(out, 2);
}

/** Copia de la geometría con la forma de cara aplicada; se comparte entre los que tienen la misma. */
function conForma(geo: THREE.BufferGeometry, d: DatosCaras, sexo: GeneroPersonaje, cara: CaraElegida, dy: number, esCabeza: boolean): THREE.BufferGeometry {
  const clave = `${geo.uuid}|${cara.forma}|${cara.fuerza}`;
  const hit = deformadas.get(clave);
  if (hit) return hit;
  const g = geo.clone(), { puntos, difs } = d.formas[sexo], cerca = vecinosDe(geo, puntos, dy), dif = difs[cara.forma];
  const k = (d.indice.cabezas[sexo].escalas[cara.forma] / 127) * cara.fuerza, p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const c = cerca[i] * 3;
    if (c >= 0) p.setXYZ(i, p.getX(i) + dif[c] * k, p.getY(i) + dif[c + 1] * k, p.getZ(i) + dif[c + 2] * k);
  }
  p.needsUpdate = true;
  if (esCabeza) { normalesUnidas(g); g.setAttribute("uv", uvPiel(geo, d.indice.zona)); }
  deformadas.set(clave, g);
  return g;
}

// ------------------------------------------------------------------ materiales
const texturas = new Map<string, THREE.Texture>();
export function texturaPiel(base: string, piel: string): THREE.Texture {
  let t = texturas.get(piel);
  if (!t) {
    t = new THREE.TextureLoader().load(`${base}pieles/${piel}.webp`);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    texturas.set(piel, t);
  }
  return t;
}

/** Piel de detalle (orejas, cuello y nuca) para una cabeza con foto: la más parecida a su tono. */
export function detallePiel(geo: THREE.BufferGeometry, base: string, tono: string, mujer: boolean): { mapa: THREE.Texture; tono: THREE.Color } | null {
  if (!datos) return null;
  const c = new THREE.Color(tono), oscura = c.r * 0.3 + c.g * 0.59 + c.b * 0.11 < 0.11;
  const piel = `${mujer ? "m" : "h"}_${oscura ? "oscuro" : "claro"}_1`;
  geo.setAttribute("uvPiel", uvPiel(geo, datos.indice.zona));
  return { mapa: texturaPiel(base, piel), tono: new THREE.Color(datos.indice.pieles[piel].tono) };
}

/** Peinado de MakeHuman teñido: la textura solo aporta el dibujo de los mechones. */
function materialPelo(m: THREE.MeshStandardMaterial, tinte: string, claridad: number, suave = false): THREE.MeshStandardMaterial {
  const mat = m.clone();
  Object.assign(mat, { side: THREE.DoubleSide, alphaTest: 0.35, transparent: false, depthWrite: true, roughness: 0.78, metalness: 0 });
  mat.color.set(tinte);
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", `
      #ifdef USE_MAP
        vec4 mechon = texture2D(map, vMapUv);
        float claroPelo = dot(mechon.rgb, vec3(0.3, 0.59, 0.11));
        diffuseColor.rgb *= mix(0.62, 1.25, smoothstep(0.0, 2.4, claroPelo / ${claridad.toFixed(3)}));
        diffuseColor.a *= mechon.a;
      #endif`);
  };
  if (suave) Object.assign(mat, { alphaTest: 0.02, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  mat.customProgramCacheKey = () => `pelo_tenido_${claridad.toFixed(3)}`;
  return mat;
}

/** Claridad media (lineal) de cada peinado, para que el tinte salga igual en todos. */
const claridades = new Map<string, number>();
function claridadDe(nombre: string, imagen: CanvasImageSource & { width: number }): number {
  const hit = claridades.get(nombre);
  if (hit) return hit;
  let v = 0.06;
  const g = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (g && imagen?.width) {
    g.canvas.width = g.canvas.height = 32;
    g.drawImage(imagen, 0, 0, 32, 32);
    const d = g.getImageData(0, 0, 32, 32).data, px = new THREE.Color();
    let s = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 90) { px.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace); s += px.r * 0.3 + px.g * 0.59 + px.b * 0.11; n++; }
    if (n) v = Math.max(0.015, s / n);
  }
  claridades.set(nombre, v);
  return v;
}

/** Las fotos claras se queman con la luz del juego: se bajan, más cuanto más claras. Las oscuras se quedan igual. */
export function matizPiel(tono: string): THREE.Color {
  const c = new THREE.Color(tono), k = THREE.MathUtils.smoothstep(c.r, 0.12, 0.6);
  return new THREE.Color(1 - 0.30 * k, 1 - 0.40 * k, 1 - 0.46 * k);
}
/** Tono de las manos a juego con la cara ya matizada. */
export const tonoManos = (cara: CaraElegida) => `#${new THREE.Color(cara.tono).multiply(matizPiel(cara.tono)).getHexString()}`;

// ------------------------------------------------------------------ montaje
/** Matriz que cuelga del hueso de la cabeza algo escrito en coordenadas del cuerpo en reposo. */
function matrizCabeza(modelo: THREE.Object3D): { hueso: THREE.Object3D; inversa: THREE.Matrix4 } | null {
  let malla = null;
  modelo.traverse((m) => { if (m.isSkinnedMesh && !malla) malla = m; });
  const k = malla?.skeleton.bones.findIndex((b) => b.name === "head") ?? -1;
  return k < 0 ? null : { hueso: malla.skeleton.bones[k], inversa: malla.skeleton.boneInverses[k] };
}

/** Cuelga un complemento de la cabeza. `prepara` puede cambiarle la geometría o el material. */
export function ponComplemento(modelo: THREE.Object3D, nombre: string, sexo: GeneroPersonaje, prepara: (m: THREE.Mesh, dy: number) => void, otra?: THREE.Mesh): THREE.Mesh | null {
  const d = datos, plantilla = otra ?? d?.complementos.get(nombre), sitio = plantilla && matrizCabeza(modelo);
  let cabeza: THREE.BufferGeometry | null = null;
  modelo.traverse((m) => { if (m.isMesh && /^Cabeza_base/.test(m.name + "|") || (m.isMesh && m.parent?.name === "Cabeza_base")) cabeza ??= m.geometry; });
  if (!d || !plantilla || !sitio || !cabeza) return null;
  const dy = desnivel(cabeza, d.indice.cabezas[sexo].alto);
  const m = new THREE.Mesh(plantilla.geometry, plantilla.material);
  m.name = nombre;
  m.matrixAutoUpdate = false;
  m.matrix.copy(sitio.inversa).multiply(new THREE.Matrix4().makeTranslation(0, dy, 0)).multiply(plantilla.matrixWorld);
  prepara(m, dy);
  sitio.hueso.add(m);
  return m;
}

export type Peinado = "Pelo_corto" | "Pelo_ondas" | "Pelo_rizos" | "Pelo_raya" | "Pelo_melena" | "Pelo_trenzas" | "Pelo_recogido" | "rapado" | "calvo" | "melena";
/** Color del pelo de una cabeza: lo comparten los mechones y la sombra de la raíz, y puede llegar tarde (sale de la foto). */
export type TintePelo = { value: THREE.Color };

/** Peinado de un personaje sin foto. */
export function eligePeinado(sexo: GeneroPersonaje, piel: string, semilla: number, largo: boolean): Peinado | null {
  const h = mezcla(semilla * 7 + 3) >>> 5;
  if (sexo === "mujer") return largo && h % 3 === 0 ? "Pelo_recogido" : null; // las otras melenas son las de MakeHuman
  const lista: Peinado[] = /_oscuro/.test(piel) ? ["Pelo_corto", "rapado", "Pelo_rizos", "Pelo_trenzas", "rapado"] : ["Pelo_corto", "Pelo_ondas", "Pelo_raya", "Pelo_corto", "Pelo_ondas", "Pelo_rizos", "rapado", "Pelo_melena"];
  return lista[h % lista.length];
}

/** Material de los mechones. `fleco`: la segunda pasada, solo las puntas finas, fundidas con lo de detrás. */
function materialMechones(m: THREE.MeshStandardMaterial, tinte: TintePelo, fleco: boolean): THREE.MeshStandardMaterial {
  const mat = m.clone();
  Object.assign(mat, { side: THREE.DoubleSide, vertexColors: true, roughness: 0.66, metalness: 0, alphaTest: fleco ? 0.03 : 0.5, transparent: fleco, depthWrite: !fleco, envMapIntensity: 0.7 });
  mat.color.set(0xffffff);
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTinte = tinte;
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uTinte;")
      .replace("#include <color_fragment>", `
        // el mechón más claro y más oscuro, y la raíz en sombra (COLOR_0)
        float hebra = diffuseColor.r;
        diffuseColor.rgb = uTinte * mix(0.45, 1.5, smoothstep(0.12, 0.85, hebra)) * vColor.r;`)
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        {
          // brillo alargado a lo largo del mechón (Kajiya-Kay), con la luz principal
          vec3 dpx = dFdx(vViewPosition), dpy = dFdy(vViewPosition); vec2 dtx = dFdx(vMapUv), dty = dFdy(vMapUv);
          vec3 T = dpy * dtx.x - dpx * dty.x; float lt = length(T);
          if (lt > 1e-9) {
            T = normalize(T / lt + normal * (hebra - 0.6) * 0.35);
            vec3 L = directionalLights[0].direction, H = normalize(L + normalize(vViewPosition));
            float th = dot(T, H), s = sqrt(max(0.0, 1.0 - th * th));
            float luz = smoothstep(-0.1, 0.5, dot(normal, L)) * vColor.r;
            reflectedLight.directSpecular += directionalLights[0].color * luz * (pow(s, 70.0) * 0.035 + pow(s, 18.0) * uTinte * 0.30);
          }
        }
        #endif`);
  };
  mat.customProgramCacheKey = () => "mechones_v1";
  return mat;
}

/** Pone un peinado de pelo.glb. En la malla de cerca lleva una segunda pasada con las puntas finas. */
export function ponPeinado(modelo: THREE.Object3D, peinado: Peinado, sexo: GeneroPersonaje, tinte: TintePelo, sombras: boolean, cerca: boolean): boolean {
  if (peinado === "rapado" || peinado === "calvo") return true;
  const plantilla = datos?.peinados.get(cerca ? peinado : `${peinado}_lo`);
  if (!plantilla) return false;
  for (const fleco of cerca ? [false, true] : [false]) {
    const puesto = ponComplemento(modelo, peinado, sexo, (m) => {
      m.material = materialMechones(plantilla.material, tinte, fleco);
      if (!cerca) m.material.alphaTest = 0.32;
      m.castShadow = sombras && !fleco; m.receiveShadow = true;
      if (fleco) m.renderOrder = 1;
    }, plantilla);
    if (!puesto) return false;
    if (fleco) modelo.userData.fleco = puesto;
  }
  return true;
}

/** Cuánto pinta la raíz del pelo sobre la piel con cada peinado. */
const RAIZ: Partial<Record<Peinado, number>> = { rapado: 0.82, calvo: 0.10, Pelo_trenzas: 0.45 };

/** GLSL que pinta la sombra de la raíz sobre la piel; `uv` son las coordenadas de la zona de la cabeza. */
export function sombraRaiz(sh: any, peinado: Peinado | null, tinte: TintePelo, uv: string) {
  if (!datos || !peinado) return;
  Object.assign(sh.uniforms, { uCuero: { value: datos.cuero }, uTinteRaiz: tinte });
  const fuerza = RAIZ[peinado] ?? 0.9;
  sh.fragmentShader = sh.fragmentShader
    .replace("#include <common>", "#include <common>\nuniform sampler2D uCuero; uniform vec3 uTinteRaiz;")
    .replace("#include <color_fragment>", `#include <color_fragment>
      { vec2 q = ${uv}; float c = q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0 ? texture2D(uCuero, q).g : 0.0;
        diffuseColor.rgb = mix(diffuseColor.rgb, uTinteRaiz * 0.95, smoothstep(0.08, 0.85, c) * ${fuerza.toFixed(2)}); }`);
}

/** Cejas sueltas sobre una cara con foto. */
export function ponCejas(modelo: THREE.Object3D, nombre: string, sexo: GeneroPersonaje, tinte: string) {
  ponComplemento(modelo, nombre, sexo, (m) => {
    m.material = materialPelo(m.material, tinte, claridadDe(nombre, m.material.map?.image), true);
    m.material.opacity = 0.85;
    m.matrix.multiply(new THREE.Matrix4().makeTranslation(0, 0.002, 0.0006));
  });
}

/** Viste `Cabeza_base` con la cara elegida. Las cejas y las pestañas, solo en la malla de cerca. */
export function ponCara(modelo: THREE.Object3D, malla: THREE.Mesh, base: string, sexo: GeneroPersonaje, cara: CaraElegida, tintePelo: TintePelo, cerca: boolean, peinado: Peinado | null) {
  const d = datos!, dy = desnivel(malla.geometry, d.indice.cabezas[sexo].alto);
  if (cerca) {
    const pelillos = tintePelo.value.clone().lerp(new THREE.Color(0x1a120d), 0.35);
    for (const [nombre, tinte] of [[cara.cejas, `#${pelillos.getHexString()}`], [cara.pestanas, "#120d0a"]] as const)
      ponComplemento(modelo, nombre, sexo, (m) => {
        m.geometry = conForma(m.geometry, d, sexo, cara, 0, false);
        // las cejas, un pelo más altas: tan pegadas al ojo daban cara de enfado
        if (nombre === cara.cejas) m.matrix.multiply(new THREE.Matrix4().makeTranslation(0, sexo === "mujer" ? 0.0022 : 0.0035, 0.0004));
        m.material = materialPelo(m.material, tinte, claridadDe(nombre, m.material.map?.image), true);
        m.material.opacity = nombre === cara.cejas ? 0.9 : 1;
      });
  }
  malla.geometry = conForma(malla.geometry, d, sexo, cara, dy, true);
  malla.material = new THREE.MeshStandardMaterial({ map: texturaPiel(base, cara.piel), color: matizPiel(cara.tono), roughness: 0.58, metalness: 0 });
  if (peinado) {
    malla.material.onBeforeCompile = (sh) => sombraRaiz(sh, peinado, tintePelo, "vMapUv");
    malla.material.customProgramCacheKey = () => `piel_raiz_${peinado}`;
  }
}
