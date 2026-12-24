// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// Fase 5 de PLAN-PERSONAJES-V2.md:
// Adaptador de personajes v2 (MPFB2 + 2 LODs HI/LO + 21 clips mocap/IK + proyección facial + props en palma)
// para `GestorPersonajes` (`src/paddock/personajes.ts`) y todas las escenas fijas del paddock.
import { aspectoDe } from "./aspectosV2";
import { montaBoca } from "./bocaV2";
import { hazCascos, hazGafas } from "./gafasV2";
import { corteDe, type CortePelo, type TintePelo } from "./peloV2";
import { caraAMedida, irisDe, materialOjos, medidasOjos } from "./rasgosV2";
import { retratoDe } from "./retratos";
import { carasListas, cargaCaras, eligeCara, cuelgaDeCabeza, eligeCorte, ponCara, ponPelo, tonoManos } from "./carasV2";
import * as THREE from "three";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import { getSharedDracoGltfLoader } from "../ui/car3d";
import type { AnimacionPersonaje, GeneroPersonaje, OpcionesPersonaje, RolPersonaje } from "./personajes";
import { visteEquipo } from "./atuendos";
import { genteNueva } from "./gente";
import { marcasEquipo } from "./marcasV2";
import { paletaParaRol } from "./personajes";
import type { ClipGesto } from "./gestos";
import type { RopaJefe } from "./jefes";
import { HITOS_MPFB2, pielNatural, sinTrapecios, cuelloMono,
  aplicarTinteEquipoPBR,
  estiloPeloMPFB2,
  listarRostrosV2,
  proyectarRostroGenericoMPFB2,
  proyectarRostroMPFB2,
  type OpcionRostroV2,
} from "./rostroMPFB2";
import { cargarAnimacionesV2, prepararClipsV2, sitiosAccesoriosV2, type SitiosAccesoriosV2 } from "./animacionesV2";

export type LodPersonajeV2 = "hi" | "lo";

export interface RecursosV2 {
  mallas: Record<GeneroPersonaje, Record<LodPersonajeV2, THREE.Group>>;
  /** Clips preparados para cada cuerpo (prepararClipsV2). */
  clips: Record<GeneroPersonaje, Map<string, THREE.AnimationClip>>;
  accesorios: Record<GeneroPersonaje, SitiosAccesoriosV2>;
}

/** El modelo de mujer mide 1,48 m: se lleva a 1,68. */
export const ESCALA_V2: Record<GeneroPersonaje, number> = { hombre: 1, mujer: 1.135 };

const ROSTROS_POR_NOMBRE = new Map<string, OpcionRostroV2>(
  listarRostrosV2().map((r) => [r.ficha.nombre.trim().toLowerCase(), r]),
);

const PELOS_GENERICOS: Record<GeneroPersonaje, string[]> = {
  hombre: ["Pelo_corto", "Pelo_medio", "Pelo_despeinado", "Pelo_corto", "Pelo_medio", "Pelo_despeinado", "Pelo_corto", "Pelo_calvo"],
  mujer: ["Pelo_corto", "Pelo_coleta", "Pelo_largo"],
};

let cacheRecursosV2: RecursosV2 | null = null;
let promesaRecursosV2: Promise<RecursosV2 | null> | null = null;
const texLoaderV2 = new THREE.TextureLoader();

/**
 * Decide el nivel de detalle (`hi` ~11k tris vs `lo` ~4k tris) con histéresis en 9,5–11,5 m:
 * - En calidad baja móvil (`q0`/`q1`), usa siempre `lo` para mantener 60 FPS.
 * - En escenas fijas (reunión, rueda de prensa, zona mixta) o a menos de 9,5 m usa `hi`.
 * - A más de 11,5 m baja a `lo`.
 */
export function elegirLodPersonajeV2(
  dCam: number,
  fijo: boolean,
  calidadBaja: boolean,
  actual?: LodPersonajeV2,
): LodPersonajeV2 {
  if (calidadBaja) return "lo";
  if (fijo) return "hi";
  if (actual === "hi") return dCam > 11.5 ? "lo" : "hi";
  if (actual === "lo") return dCam < 9.5 ? "hi" : "lo";
  return dCam < 10.0 ? "hi" : "lo";
}

export interface ConfigTrajeV2 {
  traje: string;
  calzado: string;
  todoMono: boolean;
  usarColorEquipo: boolean;
  mangaCorta: boolean;
  cinturaY: number;
}

/** Prensa: tonos de calle, para que una sala llena no parezca de uniforme. */
const ROPA_PRENSA = ["#2b323e", "#4a3f38", "#39463c", "#5a5f69", "#6b5a45", "#27364f"];
/** Camisas y chaquetas de quien va de paisano. */
const ROPA_CALLE = ["#26344d", "#e4e6ea", "#3b3f46", "#5b2f36", "#8fa3b8", "#2f4238"];
const ROPA_INVITADAS = ["#7a2f3b", "#2f4a5f", "#4b3a57", "#8a7a66", "#26443d"];

/**
 * Los tonos de piel de los figurantes se eligieron para los personajes antiguos y con la luz del paddock salían casi
 * blancos. Se llevan a la escala de los tonos de las caras con foto (ROSTROS_PILOTOS: de #a86f55 a #d09a80).
 */
function pielV2(hex: string): string {
  const c = new THREE.Color(hex), k = 0.35 + 0.65 * Math.min(1, c.r / 0.9); // las pieles oscuras casi no cambian
  c.r *= 1 - 0.42 * k; c.g *= 1 - 0.59 * k; c.b *= 1 - 0.67 * k;
  return `#${c.getHexString()}`;
}

/** La caña del calzado asomaba a través del pantalón: por encima del bajo no se dibuja. */
function recortaCana(m: any) {
  m.onBeforeCompile = (sh: any) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying float vAltura;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvAltura = position.y;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vAltura;")
      .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\nif (vAltura > 0.115) discard;");
  };
  m.customProgramCacheKey = () => "calzado_recortado";
}

const mediosPelo = new Map<string, THREE.Color>();
/** Color medio de la textura de un peinado, sin contar lo transparente. */
function colorMedioPelo(modelo: THREE.Object3D, peinado: string): THREE.Color {
  const hit = mediosPelo.get(peinado);
  if (hit) return hit;
  let imagen: any = null;
  modelo.traverse((o: any) => { if (!imagen && o.isMesh) imagen = [].concat(o.material).find((m: any) => m?.name === `Mat_${peinado}`)?.map?.image ?? null; });
  const medio = new THREE.Color(0.05, 0.045, 0.04);
  const g = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (g && imagen?.width) {
    g.canvas.width = g.canvas.height = 32;
    g.drawImage(imagen, 0, 0, 32, 32);
    const d = g.getImageData(0, 0, 32, 32).data, px = new THREE.Color();
    let r = 0, v = 0, a = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 90) continue;
      px.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace);
      r += px.r; v += px.g; a += px.b; n++;
    }
    if (n) medio.setRGB(r / n, v / n, a / n);
  }
  mediosPelo.set(peinado, medio);
  return medio;
}

/** Color de la prenda de arriba. Solo la gente del equipo (y sus aficionados) lleva el color del equipo. */
export function colorPrendaV2(o: OpcionesPersonaje): string {
  const k = Math.floor(Math.abs(o.semilla ?? 0) / 17);
  if (o.deCalle) return ROPA_CALLE[k % ROPA_CALLE.length];
  switch (o.rol) {
    case "periodista": return ROPA_PRENSA[k % ROPA_PRENSA.length];
    case "vip": return ROPA_INVITADAS[k % ROPA_INVITADAS.length];
    case "fotografo": case "fia": case "comisario": return paletaParaRol(o).equipo;
    default: return o.color || "#3b4252";
  }
}

/** Asigna prenda, calzado y reglas de tinte de MPFB2 según rol, sexo y estilo de jefe. */
export function trajeParaRolV2(
  rol: RolPersonaje,
  sexo: GeneroPersonaje,
  ropaJefe?: RopaJefe,
): ConfigTrajeV2 {
  const esMujer = sexo === "mujer";
  let traje = esMujer ? "Traje_chaqueta" : "Traje_casual";
  let calzado = "Calzado_zapatilla";
  let todoMono = false;
  let usarColorEquipo = true;

  switch (rol) {
    case "piloto":
      // La malla «Traje_mono» es una chaqueta acolchada: el mono se pinta sobre la prenda ceñida (aplicarTinteEquipoPBR)
      traje = "Traje_casual";
      calzado = "Calzado_bota";
      todoMono = true;
      break;
    case "jefe":
      if (ropaJefe === "traje") {
        traje = esMujer ? "Traje_chaqueta" : "Traje_elegante";
        calzado = "Calzado_zapato";
        usarColorEquipo = esMujer;
      } else if (ropaJefe === "chaqueta") {
        traje = "Traje_chaqueta";
        calzado = "Calzado_zapato";
      } else {
        traje = esMujer ? "Traje_chaqueta" : "Traje_casual";
        calzado = "Calzado_zapato";
      }
      break;
    case "ingeniero":
    case "mecanico":
      traje = esMujer ? "Traje_chaqueta" : "Traje_casual";
      calzado = "Calzado_zapatilla";
      break;
    case "periodista":
    case "fotografo":
      traje = "Traje_chaqueta";
      calzado = "Calzado_zapatilla";
      break;
    case "vip":
    case "fia":
      traje = esMujer ? "Traje_chaqueta" : "Traje_elegante";
      calzado = "Calzado_zapato";
      usarColorEquipo = esMujer;
      break;
    default:
      traje = esMujer ? "Traje_chaqueta" : "Traje_casual";
      calzado = "Calzado_zapatilla";
      break;
  }

  const mangaCorta = false;
  const cinturaY = traje === "Traje_chaqueta" ? (esMujer ? 0.68 : 0.84) : (esMujer ? 0.96 : 1.045);
  return { traje, calzado, todoMono, usarColorEquipo, mangaCorta, cinturaY };
}

function baseV2(): string {
  const b = (import.meta as any).env?.BASE_URL ?? "/";
  return `${b}assets/paddock/personajes/v2/`;
}

/** Los modelos de la gente si ya están cargados; null si aún no. */
export const recursosV2Listos = (): RecursosV2 | null => cacheRecursosV2;

/** Carga y cachea las 4 mallas MPFB2 (`hombre/mujer` × `hi/lo`) y los 21 clips mocap/IK. */
export function cargarRecursosV2(): Promise<RecursosV2 | null> {
  if (cacheRecursosV2) return Promise.resolve(cacheRecursosV2);
  if (!promesaRecursosV2) {
    promesaRecursosV2 = (async () => {
      try {
        if (typeof fetch !== "function" || typeof document === "undefined" || !genteNueva()) return null;
        const loader = await getSharedDracoGltfLoader();
        const base = baseV2();
        const [hHi, hLo, mHi, mLo, clips] = await Promise.all([
          loader.loadAsync(`${base}hombre_hi.glb`),
          loader.loadAsync(`${base}hombre_lo.glb`),
          loader.loadAsync(`${base}mujer_hi.glb`),
          loader.loadAsync(`${base}mujer_lo.glb`),
          cargarAnimacionesV2(),
          cargaCaras(base),
        ]);
        // sentada, la pelvis queda casi a la misma altura del asiento que la del hombre
        const deHombre = prepararClipsV2(clips, hHi.scene), deMujer = prepararClipsV2(clips, mHi.scene, 0.67 / ESCALA_V2.mujer);
        cacheRecursosV2 = {
          mallas: {
            hombre: { hi: hHi.scene, lo: hLo.scene },
            mujer: { hi: mHi.scene, lo: mLo.scene },
          },
          clips: { hombre: deHombre, mujer: deMujer },
          accesorios: { hombre: sitiosAccesoriosV2(deHombre, hHi.scene), mujer: sitiosAccesoriosV2(deMujer, mHi.scene) },
        };
        return cacheRecursosV2;
      } catch (err) {
        console.warn("personajes v2 (fallback):", err);
        return null;
      }
    })();
  }
  return promesaRecursosV2;
}

/** Alias de clips heredados de Quaternius hacia los 21 clips reales de MPFB2. */
const ALIAS_CLIPS_V2: Partial<Record<AnimacionPersonaje | ClipGesto, string>> = {
  sentarse: "sentado",
  levantarse: "parado",
  interactuar: "hablar_explica",
  celebrar: "aplaudir",
  manos_atras: "parado_formal",
  manos_cintura: "parado_formal",
  mirar_reloj: "parado",
  mirar_movil: "movil_mirar",
  movil_llamada: "movil_mirar", // el clip de llamar deja la mano en la frente
  paraguas_andar_formal: "paraguas_andar",
};

/** Construye una instancia completa de personaje v2 (malla HI o LO, rostro real o genérico y 21+ acciones). */
export function construirPersonajeV2(
  o: OpcionesPersonaje,
  lod: LodPersonajeV2,
  rec: RecursosV2,
  sombras: boolean,
  /** Nombre del equipo que lleva en la ropa, si lo lleva. */
  nombreEquipo?: string,
): {
  modelo: THREE.Group;
  mixer: THREE.AnimationMixer;
  acciones: Partial<Record<AnimacionPersonaje | ClipGesto, THREE.AnimationAction>>;
} {
  const rol: RolPersonaje = o.rol ?? "piloto";
  const sexo: GeneroPersonaje = o.genero ?? "hombre";
  const plantilla = rec.mallas[sexo][lod];
  const clon = cloneSkinned(plantilla) as THREE.Group;

  const rostroReal = o.nombre ? ROSTROS_POR_NOMBRE.get(o.nombre.trim().toLowerCase()) : undefined;
  const usarFoto = !!rostroReal;
  const cfg = o.deCalle ? trajeParaRolV2("jefe", sexo, ([undefined, "traje", "chaqueta"] as const)[Math.abs(o.semilla ?? 0) % 3]) : trajeParaRolV2(rol, sexo, o.ropaJefe);

  let peloActivo = "Pelo_corto";
  let mostrarCasquete = true;
  let tintePelo = o.peloColor ?? "#261e1a";

  if (rostroReal) {
    const ep = estiloPeloMPFB2(rostroReal.ficha);
    peloActivo = ep.malla;
    mostrarCasquete = ep.mostrarCasquete;
    tintePelo = ep.tintePelo;
  } else if (o.pelo === "ninguno") {
    peloActivo = "Pelo_calvo";
    mostrarCasquete = false;
  } else if (o.pelo === "rapado") {
    peloActivo = "Pelo_corto";
    mostrarCasquete = true;
  } else if (o.pelo === "largo" && sexo === "mujer") {
    const largos = carasListas() ? ["Pelo_largo", "Pelo_coleta"] : ["Pelo_largo"];
    peloActivo = largos[Math.abs(o.semilla ?? 0) % largos.length];
  } else {
    const lista = PELOS_GENERICOS[sexo];
    peloActivo = lista[Math.abs(o.semilla ?? 0) % lista.length];
    mostrarCasquete = peloActivo !== "Pelo_calvo";
  }

  // sin foto: una de las caras de carasV2, con las manos de su mismo tono
  const caras = rostroReal ? null : carasListas();
  const cara = caras && eligeCara(caras.indice, { genero: sexo, piel: o.piel, barba: o.barba, semilla: o.semilla ?? 0 });
  const medida = cara ? caraAMedida(o.nombre) : undefined;
  if (cara && medida) {
    Object.assign(cara, { piel: medida.piel, tono: caras.indice.pieles[medida.piel].tono, forma: caras.indice.formas.indexOf(medida.forma), fuerza: medida.fuerza, cejas: medida.cejas });
    tintePelo = medida.pelo;
  }
  // el rubio y el pelirrojo, solo con las pieles claras
  if (cara && !/_claro|_barba/.test(cara.piel) && new THREE.Color(tintePelo).getHSL({ h: 0, s: 0, l: 0 }).l > 0.03) tintePelo = "#1a1412";
  const tonoPiel = (rostroReal ? pielNatural(rostroReal.ficha.tono) : null) ?? (cara ? tonoManos(cara) : null) ?? pielV2(o.piel ?? "#e3b28b");
  // corte de pelo: con foto, el suyo; sin foto, uno por persona. Sustituyen a los de MakeHuman y al casquete
  const aspecto = rostroReal ? aspectoDe(rostroReal.ficha, HITOS_MPFB2.dxIris) : null;
  const corte: CortePelo | null = !carasListas() ? null : aspecto ? aspecto.corte : medida ? medida.corte
    : cara && o.pelo === "ninguno" ? corteDe("calvo") : cara && o.pelo === "rapado" ? corteDe("rapado")
      : cara ? eligeCorte(sexo, cara.piel, o.semilla ?? 0, o.pelo === "largo") : null;
  const tinte: TintePelo = { value: new THREE.Color(aspecto?.pelo ?? tintePelo) };
  // las melenas de MakeHuman se quedan, con la raíz pintada en vez del casquete, que tenía el borde a picos
  const deMakeHuman = !!cara && !corte && peloActivo !== "Pelo_calvo";
  if (deMakeHuman) mostrarCasquete = false;
  if (corte) { peloActivo = "Pelo_calvo"; mostrarCasquete = false; }
  const colorEquipo = colorPrendaV2(o);
  const colorPant = o.pantalon ?? "#23272f";

  // Clonar materiales por instancia para permitir tintes distintos por equipo/personaje
  const matsClon = new Map<any, any>();
  const clonarMat = (m: any) => {
    if (!m) return m;
    if (!matsClon.has(m)) matsClon.set(m, m.clone());
    return matsClon.get(m);
  };

  let cabeza: any = null, cabezaComun: any = null, ojos: any = null;
  clon.traverse((obj: any) => {
    if (!obj.isMesh) return;
    obj.frustumCulled = false;
    obj.castShadow = sombras;
    obj.receiveShadow = true;

    const pName: string = obj.parent?.name ?? "";
    const n: string = /^(Cuerpo_|Brazos_|Cabeza_|Ojos_|Casquete_|Traje_|Calzado_|Pelo_)/.test(pName)
      ? pName
      : String(obj.name).replace(/_\d+$/, "");

    const vis =
      n === "Cuerpo_base" ||
      (cfg.mangaCorta && n === "Brazos_corta") ||
      n === "Cabeza_base" ||
      n === "Ojos_base" ||
      (mostrarCasquete && n === "Casquete_pelo") ||
      (peloActivo !== "Pelo_calvo" && n === peloActivo) ||
      n === cfg.traje ||
      n === cfg.calzado;

    obj.visible = vis;
    if (!vis) return;

    // el .glb guarda todas las formas de la cara al máximo: ojos cerrados y todos los visemas a la vez
    obj.morphTargetInfluences?.fill(0);

    if (n === "Ojos_base" && carasListas()) {
      const iris = medida?.iris ?? (rostroReal ? retratoDe(rostroReal.ficha.rol, rostroReal.ficha.nombre)?.iris : undefined) ?? irisDe(cara?.piel ?? "_claro", o.semilla ?? 0);
      obj.material = materialOjos(obj.geometry, iris);
      ojos = obj.geometry;
      return;
    }
    if (n === "Cabeza_base") cabezaComun = obj.geometry;
    if (n === "Cabeza_base" && cara) { cabeza = obj; return; }
    if (n === "Cabeza_base") {
      obj.geometry = obj.geometry.clone();
      if (usarFoto && rostroReal) {
        cabeza = obj;
        proyectarRostroMPFB2(obj, rostroReal.ficha, texLoaderV2, aspecto!, tinte);
      } else {
        proyectarRostroGenericoMPFB2(obj, {
          tonoPiel,
          peloColor: tintePelo,
          barba: o.barba,
          genero: sexo,
        });
      }
      return;
    }

    if (Array.isArray(obj.material)) obj.material = obj.material.map(clonarMat);
    else obj.material = clonarMat(obj.material);

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (!m?.name) continue;
      if (m.name.startsWith("Piel")) {
        m.color.set(tonoPiel);
        m.roughness = 0.74;
        m.transparent = false;
        m.depthWrite = true;
        m.needsUpdate = true;
      } else if (m.name.startsWith("Mat_Traje_") || m.name.startsWith("Mat_Calzado_")) {
        m.transparent = false;
        m.depthWrite = true;
        m.depthTest = true;
        m.opacity = 1;
        // las texturas del calzado son muy claras: cuero naranja y zapatilla casi blanca
        if (m.name === "Mat_Calzado_zapato") m.color.setScalar(0.22);
        else if (m.name === "Mat_Calzado_zapatilla") m.color.setScalar(0.3);
        if (m.name.startsWith("Mat_Calzado_") && cfg.traje === "Traje_casual") recortaCana(m);
        if (m.name.startsWith("Mat_Traje_") && cfg.usarColorEquipo && m.name !== "Mat_Traje_elegante") {
          aplicarTinteEquipoPBR(m, colorEquipo, {
            todoMono: cfg.todoMono,
            colorPantalonHex: colorPant,
            cinturaY: cfg.cinturaY,
            escala: sexo === "mujer" ? 0.808 : 1,
            color2Hex: o.color2,
            marcas: nombreEquipo && !o.deCalle && visteEquipo(rol) ? marcasEquipo(nombreEquipo, cfg.todoMono) : null,
          });
        } else {
          m.needsUpdate = true;
        }
      } else if (m.name.startsWith("Mat_Pelo_")) {
        m.side = THREE.DoubleSide;
        m.alphaTest = 0.35;
        m.transparent = false;
        m.depthWrite = true;
        m.color.set(tintePelo);
        m.needsUpdate = true;
      } else if (m.name === "Pelo_base") {
        m.transparent = false;
        m.depthWrite = true;
        // asoma por los huecos del pelo: tiene que verse como él, que lleva su textura encima del tinte
        m.color.set(tintePelo).multiply(colorMedioPelo(clon, peloActivo));
        m.needsUpdate = true;
      } else if (m.name === "Mat_Ojos") {
        m.transparent = false;
        m.depthWrite = true;
        m.opacity = 1;
        m.needsUpdate = true;
      }
    }
  });

  if (cabeza && cara) ponCara(clon, cabeza, baseV2(), sexo, cara, tinte, lod === "hi", corte ?? (deMakeHuman ? corteDe("melena", { linea: 0.064, entradas: 0 }) : null));
  if (cabeza && corte) ponPelo(clon, cabeza.geometry, corte, sexo, tinte, sombras, lod === "hi", rostroReal ? rostroReal.ficha.id : `${cara!.forma}:${cara!.fuerza}`);
  if (cabeza && ojos && (aspecto?.gafas || aspecto?.cascos)) {
    const k = sexo === "mujer" ? 0.886 : 1, { centro, radio } = medidasOjos(ojos);
    if (aspecto.gafas) cuelgaDeCabeza(clon, hazGafas(aspecto.gafas, { x: centro.x, y: centro.y, z: centro.z + radio }, k, lod === "hi"));
    if (aspecto.cascos) cuelgaDeCabeza(clon, hazCascos(centro.y, k, lod === "hi"));
  }

  if (cfg.todoMono) clon.traverse((m: any) => { if (m.isMesh && (m.name.startsWith("Cabeza_base") || m.parent?.name === "Cabeza_base")) m.geometry = sinTrapecios(m.geometry, sexo === "mujer" ? 1.266 : 1.566); });
  if (cfg.todoMono) {
    let malla: any = null;
    clon.traverse((m: any) => { if (m.isSkinnedMesh && !malla) malla = m; });
    const k = malla?.skeleton.bones.findIndex((b: any) => b.name === "spine_03") ?? -1;
    if (k >= 0) {
      const cuello = cuelloMono(o.color2 ?? "#f4f4f4"), s = sexo === "mujer" ? 0.808 : 1;
      cuello.castShadow = sombras; cuello.receiveShadow = true;
      cuello.matrixAutoUpdate = false;
      cuello.matrix.copy(malla.skeleton.boneInverses[k]).multiply(new THREE.Matrix4().makeScale(s, s, s));
      malla.skeleton.bones[k].add(cuello);
    }
  }

  if (cabeza && lod === "hi") montaBoca(clon, cabeza, sexo, cabezaComun);

  clon.scale.setScalar(ESCALA_V2[sexo]);
  const mixer = new THREE.AnimationMixer(clon);
  const acciones: Partial<Record<AnimacionPersonaje | ClipGesto, THREE.AnimationAction>> = {};
  for (const [nombre, clip] of rec.clips[sexo]) {
    acciones[nombre as AnimacionPersonaje | ClipGesto] = mixer.clipAction(clip);
  }
  for (const [alias, destino] of Object.entries(ALIAS_CLIPS_V2)) {
    if (!acciones[alias as AnimacionPersonaje] && acciones[destino as AnimacionPersonaje]) {
      acciones[alias as AnimacionPersonaje] = acciones[destino as AnimacionPersonaje];
    }
  }

  return { modelo: clon, mixer, acciones };
}
