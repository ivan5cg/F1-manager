// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// Personajes del paddock: personajes vestidos de los paquetes modulares CC0 de Quaternius (PLAN-PERSONAJES.md, P6).
// ropa_hombre.glb y ropa_mujer.glb traen las piezas (cabeza, torso, piernas y pies) y los 13 clips del juego; cada
// persona funde las 3 prendas y añade una cabeza propia. Las prendas se combinan (atuendos.ts) en 1 SkinnedMesh pintado con una paleta de 128x1 (1 llamada de dibujo),
// con accesorios por rol, colores de equipo, recorte por frustum y LOD de animación por distancia.
import type { TonoPartida } from "./partida";
import { semblante } from "./reacciones";
import { constitucionDe } from "./constitucionV2";
import { animarRetrato } from "./primerosPlanos3d";
import { CacheRostrosPaddock, cercaDelRostro, modeloRostro, type RostroVisible } from "./rostrosPaddock";
import { materialCara, prepararManos, decorarMono, apoyoSentado, apoyoSentadoV2, modelarCuerpo, perfilCuerpo, rostro, sinBoca } from "./figura3d";
import { cabezaAlHablar, lineaDe, lineaDeCharla, type Linea } from "./hablaV2";
import { aperturaBoca, asentirEscucha, atencionLateral, destelloFlash, giroCabeza, giroOjos, golpeHabla, ojeada, turnoCorrillo, varianteClip, type ClipGesto } from "./gestos";
import * as THREE from "three";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { getSharedDracoGltfLoader } from "../ui/car3d";
import { jsonConReintentos } from "../ui/reintentos";
import type { AccesorioV2 } from "./animacionesV2";
import {
  cargarRecursosV2,
  recursosV2Listos,
  construirPersonajeV2,
  elegirLodPersonajeV2,
  type LodPersonajeV2,
  type RecursosV2,
} from "./personajesV2";
import {
  aplicarExpresionMPFB2,
  calcularEstadoFacialV2,
  type EmocionFacialV2,
} from "./expresionesV2";
import { decorarEquipo, insignias } from "./ropaEquipo3d";
import { atuendoDelDia, visteEquipo, type PrendaEquipo, coloresPaleta, type CasillaPaleta } from "./atuendos";
import { reducedMotion } from "../ui/visual";
import {
  RejillaNav,
  Punto2D,
  buscarCamino,
  esTransitable,
  esquivarVecinos,
  tieneLineaLibre,
  puntoAleatorioTransitable,
} from "./navegacion";
import type { EstadoRutina, PlanificadorAgenda } from "./agenda";
import {
  hashNombre,
  ESCALA_COMPLEXION,
  type ComplexionJefe,
  type FichaVisualJefe,
  type GafasJefe,
  type RopaJefe,
} from "./jefes";

export type RolPersonaje =
  | "jefe"
  | "piloto"
  | "ingeniero"
  | "mecanico"
  | "periodista"
  | "fotografo"
  | "vip"
  | "comisario"
  | "fia"
  | "aficionado";

export type GeneroPersonaje = "hombre" | "mujer";

/** Una persona en una conversación, para revisarla (ver `GestorPersonajes.conversaciones`). */
export interface MiembroConversacion { id: number; x: number; z: number; habla: boolean; cabeza: number; ojos: number; aFoco: number }
export type PeloPersonaje = "corto" | "rapado" | "largo" | "ninguno";

export type AnimacionPersonaje =
  | "parado"
  | "andar"
  | "andar_formal"
  | "trotar"
  | "hablar"
  | "sentado"
  | "sentado_hablar"
  | "sentarse"
  | "levantarse"
  | "mecanico"
  | "agachado"
  | "interactuar"
  | "celebrar"
  // solo los personajes v2 (podio); los demás se quedan en «parado» (ver tieneClip)
  | "trofeo"
  | "champan"
  | "festeja"
  | "festeja_puno"
  | "trofeo_una"
  | "trofeo_pecho"
  | "puno"
  | "saluda_publico"
  // reacciones a tu resultado (reacciones.ts)
  | "abrazo"
  | "abatido"
  | "manos_cabeza"
  | "brazos_cruzados";

export const TODOS_LOS_ROLES: readonly RolPersonaje[] = [
  "jefe",
  "piloto",
  "ingeniero",
  "mecanico",
  "periodista",
  "fotografo",
  "vip",
  "comisario",
  "fia",
  "aficionado",
] as const;

export const ETIQUETA_ROL: Record<RolPersonaje, string> = {
  jefe: "Jefe de equipo",
  piloto: "Piloto",
  ingeniero: "Ingeniero",
  mecanico: "Mecánico",
  periodista: "Periodista",
  fotografo: "Fotógrafo",
  vip: "Invitado VIP",
  comisario: "Comisario",
  fia: "Personal FIA",
  aficionado: "Aficionado",
};

export interface OpcionesPersonaje {
  color: string;
  color2?: string;
  equipoId?: string;
  nombre?: string;
  piel?: string;
  pantalon?: string;
  peloColor?: string;
  pelo?: PeloPersonaje;
  barba?: boolean;
  gafas?: GafasJefe;
  complexion?: ComplexionJefe;
  ropaJefe?: RopaJefe;
  /** Fuera del circuito: traje, camisa o chaqueta en vez del mono o la ropa del equipo. */
  deCalle?: boolean;
  /** P3: acompaña al NPC anterior del reparto (el fisio que va con su piloto). */
  acompana?: boolean;
  genero?: GeneroPersonaje;
  rol?: RolPersonaje;
  esJugador?: boolean;
  semilla?: number;
}

/** Convierte una FichaVisualJefe en OpcionesPersonaje listas para crear o actualizar un jefe 3D. */
export function opcionesDeJefe(
  ficha: FichaVisualJefe,
  color: string,
  color2?: string,
  extra: Partial<OpcionesPersonaje> = {},
): OpcionesPersonaje {
  return {
    color,
    color2,
    rol: "jefe",
    nombre: ficha.nombre,
    piel: ficha.piel,
    pelo: ficha.pelo,
    peloColor: ficha.peloColor,
    barba: ficha.barba,
    gafas: ficha.gafas,
    complexion: ficha.complexion,
    ropaJefe: ficha.ropa,
    genero: ficha.genero,
    ...extra,
  };
}

export interface EstadisticasPersonajes {
  activos: number;
  visibles: number;
  animados: number;
  modeloReal: boolean;
}

export interface PersonajeInstancia {
  readonly id: number;
  readonly esJugador: boolean;
  readonly rol: RolPersonaje;
  readonly equipoId?: string;
  opciones: OpcionesPersonaje;
  readonly grupo: THREE.Group;
  pos: Punto2D;
  posY: number;
  alturaAsiento?: number;
  yaw: number;
  /** Puesto fijo en un interior (ancla SITIO_*): no deambula y mantiene su animación. */
  fijo?: boolean;
  /** Al acabar su camino, el NPC se queda fijo aquí (bloque 8: el premiado que sube al escenario de la gala). */
  alLlegar?: { x: number; y: number; z: number; yaw: number; animacion: AnimacionPersonaje };
  camino: Punto2D[];
  velocidad: number;
  espera: number;
  estado: AnimacionPersonaje;
  rutinaEstado: EstadoRutina;
  animDestino: AnimacionPersonaje;
  mirarA?: Punto2D;
  saludoRestante: number;
  turnoSaludo?: number;
  llevaParaguas: boolean;
  paraguas?: THREE.Mesh;
  mixer: THREE.AnimationMixer;
  acciones: Partial<Record<AnimacionPersonaje | ClipGesto, THREE.AnimationAction>>;
  /** Clip que suena de verdad: `estado` o su variante con gestos (paraguas, micro, brazos cruzados…). */
  clip?: AnimacionPersonaje | ClipGesto;
  /** Hasta cuándo (reloj de la escena) dice su frase en un encuentro. */
  hablaHasta?: number;
  /** Lo que está diciendo y desde cuándo; `n`, cuántas frases de relleno lleva. */
  voz?: { linea: Linea; desde: number; n: number; propia?: boolean };
  /** A quién atiende en una conversación de escena (hacia él giran la cabeza y los ojos). */
  atiende?: PersonajeInstancia;
  /** Postura a la que vuelve cuando acaba su frase. */
  trasHablar?: AnimacionPersonaje;
  /** Apertura actual de la boca (0-1), suavizada. */
  boca?: number;
  /** En un corrillo de la plaza, ya en su sitio: si tiene el turno de palabra y a quién mira (se calcula cada fotograma). */
  corrillo?: { habla: boolean; foco: Punto2D; centro: Punto2D; grupo: number };
  /** Ya se ha acercado a alguien para charlar en este destino de la agenda (no lo vuelve a intentar). */
  buscoCharla?: boolean;
  acumDt: number;
  visible: boolean;
  /** Estado cacheado de proyección de sombra del personaje para culling por distancia/frustum. */
  sombraActiva?: boolean;
  modelo: THREE.Object3D;
  usaGlb: boolean;
  /** Nivel de detalle activo de personajes v2 (`hi` < 10 m / fijo, `lo` >= 10 m o calidad baja). */
  lodV2?: LodPersonajeV2;
  /** Emoción facial activa en personajes v2 HI (Fase 6: neutra, sonrisa, seriedad, enfado). */
  emocionV2?: EmocionFacialV2;
  /** Cuánto lleva la cabeza agachada (rad): el ánimo tras un mal resultado. */
  cabizbajo?: number;
  /** Texto actual del diálogo para sincronizar visemas básicos A/E/O/M/F en personajes v2 HI. */
  textoHablaV2?: string;
  /** Si este NPC tiene un encuentro pendiente asignado (Bloque 5). */
  encuentroId?: string;
  /** J1: el NPC viene a buscar al avatar (abordaje) y lo sigue hasta pararlo. */
  persigue?: boolean;
  /** Segundos hasta recalcular el camino hacia el avatar mientras lo persigue. */
  repath?: number;
  /** Velocidad que tenía antes de salir a buscar al avatar. */
  velocidadPrevia?: number;
  /** Está hablando con el avatar (diálogo abierto). */
  charlando?: boolean;
  /** Aspecto de figurante que tenía antes de «ser» un piloto o jefe concreto en un encuentro (se restaura al soltarlo). */
  opcionesBase?: OpcionesPersonaje;
  /** P1: velocidad real en este momento (acelera y frena hacia `velocidad`). */
  velActual?: number;
  /** P4: al llegar, se sienta aquí (banco). */
  asiento?: { x: number; z: number; yaw: number };
}


/**
 * M4: estatura y complexión de cada figurante, a partir de su id (sin tocar el generador aleatorio).
 * Devuelve [ancho, alto, fondo] entre 0,96 y 1,04 de alto, y algo más de margen en la complexión.
 */
export function escalaFigurante(id: number): [number, number, number] {
  const h1 = (Math.imul(id + 1, 2654435761) >>> 0) / 4294967296;
  const h2 = (Math.imul(id + 7, 1597334677) >>> 0) / 4294967296;
  const alto = 0.96 + h1 * 0.08;
  const complexion = 0.95 + h2 * 0.1;
  return [alto * complexion, alto, alto * complexion];
}

function escalaPersonaje(o: OpcionesPersonaje, id: number, v2: boolean): [number, number, number] {
  const perfil = v2 && o.genero !== "mujer" && constitucionDe(o.nombre);
  if (!perfil) return escalaFigurante(o.nombre ? hashNombre(o.nombre) : id);
  const ancho = 1 + (perfil.talla - 1) * 0.46;
  return [ancho, perfil.talla, ancho];
}

/** J2: velocidad del avatar andando (m/s) y corriendo con el joystick al borde. */
export const VEL_AVATAR = 2.05;
export const VEL_AVATAR_CORRER = 4.25;
/** J2: a partir de esta intensidad del joystick, el avatar corre. */
const UMBRAL_CORRER = 0.92;

/** J1: distancia a la que el NPC que te busca se queda parado delante del avatar. */
// Distancia de charla: entre 1,2 y 1,5 m (a 1,9 m parecía que hablaban a gritos).
const DIST_PARADA_ABORDAJE = 1.4;
/** J1: velocidad del NPC que sale a buscarte (trote corto). */
const VEL_ABORDAJE = 3.1;

/** 8 colores de la paleta UV del cuerpo (en el orden exacto de scripts/prepara_personajes.py). */
export interface PaletaCuerpo {
  piel: string;
  equipo: string;
  equipo2: string;
  mangaBaja: string;
  pantalon: string;
  zapatos: string;
  ojos: string;
  cejas: string;
}

const PIELES = ["#f2c9a5", "#e3b28b", "#c99268", "#9c6b49", "#f6d7bd"];
const PANTALONES = ["#1b1e24", "#242934", "#2f333b", "#17191f"];
const COLORES_PELO = ["#1f1916", "#3d2a1d", "#6e4c2e", "#b58b4c", "#4b4b52", "#8a8e94"];

/** Calcula la paleta de 8 zonas de color para un rol y colores de equipo dados. */
export function paletaParaRol(o: OpcionesPersonaje): PaletaCuerpo {
  const rol: RolPersonaje = o.rol ?? "piloto";
  const piel = o.piel ?? PIELES[0];
  const eq1 = o.color || "#e3261c";
  const eq2 = o.color2 ?? "#f4f4f4";
  const pant = o.pantalon ?? PANTALONES[0];
  const pelo = o.peloColor ?? COLORES_PELO[0];

  switch (rol) {
    case "piloto":
      // Mono completo de manga larga del equipo con hombros en color secundario
      return { piel, equipo: eq1, equipo2: eq2, mangaBaja: eq1, pantalon: eq1, zapatos: "#16181d", ojos: "#231c17", cejas: pelo };
    case "mecanico":
      // Mono técnico de boxes (manga larga + pantalón oscuro o de equipo)
      return { piel, equipo: eq1, equipo2: eq2, mangaBaja: eq1, pantalon: "#181b21", zapatos: "#14161a", ojos: "#231c17", cejas: pelo };
    case "ingeniero":
      // Polo del equipo de manga corta + pantalón técnico oscuro
      return { piel, equipo: eq1, equipo2: eq2, mangaBaja: piel, pantalon: pant, zapatos: "#17191f", ojos: "#231c17", cejas: pelo };
    case "jefe": {
      // Ropa diferenciada por jefe (chaqueta, polo, chaleco o camisa elegante con detalle del equipo)
      const ropa: RopaJefe = o.ropaJefe ?? "chaqueta";
      if (ropa === "polo") {
        return { piel, equipo: eq1, equipo2: eq2, mangaBaja: piel, pantalon: "#1d222b", zapatos: "#181a20", ojos: "#231c17", cejas: pelo };
      }
      if (ropa === "chaleco") {
        return { piel, equipo: eq1, equipo2: eq2, mangaBaja: "#1e232c", pantalon: "#1a1e26", zapatos: "#15171d", ojos: "#231c17", cejas: pelo };
      }
      if (ropa === "camisa") {
        return { piel, equipo: "#e9edf2", equipo2: eq1, mangaBaja: "#e9edf2", pantalon: "#171b24", zapatos: "#221c18", ojos: "#231c17", cejas: pelo };
      }
      return { piel, equipo: eq1, equipo2: eq2, mangaBaja: eq1, pantalon: "#161920", zapatos: "#141518", ojos: "#231c17", cejas: pelo };
    }
    case "periodista":
      // Chaqueta neutra de prensa con franja amarilla acreditada
      return { piel, equipo: "#2b323e", equipo2: "#ffd84a", mangaBaja: "#2b323e", pantalon: "#1e222b", zapatos: "#181a1f", ojos: "#231c17", cejas: pelo };
    case "fotografo":
      // Chaleco de fotógrafo verde prensa con banda reflectante
      return { piel, equipo: "#276942", equipo2: "#d8ef4c", mangaBaja: piel, pantalon: "#23262e", zapatos: "#181a1f", ojos: "#231c17", cejas: pelo };
    case "vip":
      // Ropa elegante clara/oscura con toque del equipo anfitrión
      return { piel, equipo: "#e5e0d5", equipo2: eq1, mangaBaja: "#e5e0d5", pantalon: "#222733", zapatos: "#2a201b", ojos: "#231c17", cejas: pelo };
    case "comisario":
      // Mono de alta visibilidad naranja flúor + bandas reflectantes
      return { piel, equipo: "#f26419", equipo2: "#e8ff3b", mangaBaja: "#f26419", pantalon: "#1b2845", zapatos: "#15171c", ojos: "#231c17", cejas: pelo };
    case "fia":
      // Chaqueta azul marino FIA con detalle celeste/blanco
      return { piel, equipo: "#14316b", equipo2: "#d8e6ff", mangaBaja: "#14316b", pantalon: "#171b24", zapatos: "#14161a", ojos: "#231c17", cejas: pelo };
    case "aficionado":
      // Camiseta del equipo al que anima, de manga corta, y vaqueros
      return { piel, equipo: eq1, equipo2: eq2, mangaBaja: piel, pantalon: "#2c3e57", zapatos: "#e8e8e8", ojos: "#231c17", cejas: pelo };
  }
}

// =========================================================================
// Cargador asíncrono de los recursos CC0 de Quaternius (caché de módulo)
// =========================================================================

/** ropa.json (scripts/prepara_personajes_modulares.py). */
interface RopaJson {
  anchoPaleta: number;
  hombre: { glb: string; hash: string; paleta: CasillaPaleta[] };
  mujer: { glb: string; hash: string; paleta: CasillaPaleta[] };
  /** Clips de gestos hechos con Blender (scripts/blender/gestos.py) y dónde va cada accesorio. */
  gestos?: {
    clips: string[];
    hombre: { glb: string; hash: string };
    mujer: { glb: string; hash: string };
    accesorios: Record<GeneroPersonaje, Record<string, AccesorioJson>>;
  };
}

/** Accesorio en la mano: punto de agarre y ejes (+Y arriba, +Z frente) en el espacio del modelo, en un instante de un clip. */
interface AccesorioJson {
  clip: string;
  t: number;
  hueso: string;
  punto: [number, number, number];
  arriba: [number, number, number];
  frente: [number, number, number];
}

/** Piezas, paleta y clips de un sexo. */
interface RopaSexo {
  mallas: Map<string, THREE.BufferGeometry>;
  escena: THREE.Object3D;
  paleta: CasillaPaleta[];
  clips: Map<AnimacionPersonaje | ClipGesto, THREE.AnimationClip>;
  /** Transformación de cada accesorio respecto al hueso de la mano (gestos de Blender). */
  accesorios: Map<string, { hueso: string; matriz: THREE.Matrix4 }>;
}

/** Escala de las manos que aplica prepararManos (figura3d.ts); los accesorios se calculan con ella puesta. */
const ESCALA_MANO: [number, number, number] = [0.93, 0.79, 0.94];

/** Pone un clip en el instante de referencia y guarda dónde queda cada accesorio respecto a su hueso. */
function sitiosAccesorios(r: RopaSexo, acc: Record<string, AccesorioJson>) {
  for (const [nombre, a] of Object.entries(acc ?? {})) {
    const clip = r.clips.get(a.clip as ClipGesto);
    if (!clip) continue;
    const clon = cloneSkinned(r.escena);
    for (const l of ["L", "R"]) clon.getObjectByName("Wrist" + l)?.scale.set(...ESCALA_MANO);
    const mixer = new THREE.AnimationMixer(clon);
    mixer.clipAction(clip).play();
    mixer.update(a.t);
    clon.updateMatrixWorld(true);
    const hueso = clon.getObjectByName(a.hueso);
    if (!hueso) continue;
    const y = new THREE.Vector3(...a.arriba).normalize();
    const z = new THREE.Vector3(...a.frente);
    z.addScaledVector(y, -z.dot(y)).normalize();
    const x = new THREE.Vector3().crossVectors(y, z);
    const m = new THREE.Matrix4().makeBasis(x, y, z).setPosition(...a.punto);
    r.accesorios.set(nombre, { hueso: a.hueso, matriz: hueso.matrixWorld.clone().invert().multiply(m) });
    mixer.stopAllAction();
  }
}

interface RecursosPersonajes {
  anchoPaleta: number;
  ropa: Record<GeneroPersonaje, RopaSexo>;
}

/** Huesos del esqueleto modular de los que cuelgan los accesorios. */
const HUESO_CABEZA = "Head";
/** Orientación del hueso de la cabeza de un personaje v2 respecto a su cuerpo, en la postura de reposo. */
function ejesCabezaV2(modelo: THREE.Object3D): THREE.Quaternion | null {
  let malla: any = null;
  modelo.traverse((m: any) => { if (m.isSkinnedMesh && !malla) malla = m; });
  const k = malla?.skeleton.bones.findIndex((b: any) => b.name === "head") ?? -1;
  return k < 0 ? null : new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(malla.skeleton.boneInverses[k].clone().invert()));
}
const HUESO_PECHO = "Chest";
const HUESO_MANO_D = THREE.PropertyBinding.sanitizeNodeName("Wrist.R"); // GLTFLoader quita el punto: «WristR»
/** Las mujeres del paquete miden lo mismo que los hombres; se encogen un poco para que no sean igual de altas. */
const ESCALA_MUJER = 0.95;
/** Geometrías fundidas por combinación de piezas («sexo|perfil|torso|piernas|pies»), compartidas entre personas. */
const geoFundidas = new Map<string, THREE.BufferGeometry>();

let recursosPromise: Promise<RecursosPersonajes | null> | null = null;
let recursosCacheados: RecursosPersonajes | null = null;

function basePersonajes(): string {
  const b = (import.meta as any).env?.BASE_URL ?? "/";
  return `${b}assets/paddock/personajes/`;
}

/** Carga una sola vez las piezas de ropa y los 13 clips CC0 de Quaternius (ropa.json y ropa_<sexo>.glb). */
export function cargarRecursosPersonajes(): Promise<RecursosPersonajes | null> {
  if (recursosCacheados) return Promise.resolve(recursosCacheados);
  if (!recursosPromise) {
    recursosPromise = (async () => {
      try {
        if (typeof fetch !== "function") return null;
        const base = basePersonajes();
        const ropa = await jsonConReintentos<RopaJson>(`${base}ropa.json`, { cache: "no-cache" });
        if (!ropa) { recursosPromise = null; return null; }
        const loader = await getSharedDracoGltfLoader();

        // Descargar modelos base y gestos en paralelo (si fallan los gestos, se juega con los 13 clips básicos)
        const gestosP = ropa.gestos
          ? Promise.all([
              loader.loadAsync(`${base}${ropa.gestos.hombre.glb}?v=${ropa.gestos.hombre.hash}`),
              loader.loadAsync(`${base}${ropa.gestos.mujer.glb}?v=${ropa.gestos.mujer.hash}`),
            ]).catch((err) => { console.warn("gestos de personajes:", err); return null; })
          : Promise.resolve(null);
        const [gHombre, gMujer, gestos] = await Promise.all([
          loader.loadAsync(`${base}${ropa.hombre.glb}?v=${ropa.hombre.hash}`),
          loader.loadAsync(`${base}${ropa.mujer.glb}?v=${ropa.mujer.hash}`),
          gestosP,
        ]);
        const sexo = (g: any, datos: RopaJson["hombre"], extra: any, gen: GeneroPersonaje): RopaSexo => {
          const clips = new Map<AnimacionPersonaje | ClipGesto, THREE.AnimationClip>();
          for (const clip of [...(g.animations ?? []), ...(extra?.animations ?? [])] as THREE.AnimationClip[]) {
            clips.set(clip.name as AnimacionPersonaje, clip);
          }
          const mallas = new Map<string, THREE.BufferGeometry>();
          g.scene.traverse(obj => { if (obj.isSkinnedMesh) mallas.set(obj.name, obj.geometry); });
          const r: RopaSexo = { escena: g.scene, paleta: datos.paleta, clips, mallas, accesorios: new Map() };
          if (extra) sitiosAccesorios(r, ropa.gestos!.accesorios?.[gen]);
          return r;
        };
        recursosCacheados = {
          anchoPaleta: ropa.anchoPaleta,
          ropa: { hombre: sexo(gHombre, ropa.hombre, gestos?.[0], "hombre"), mujer: sexo(gMujer, ropa.mujer, gestos?.[1], "mujer") },
        };
        return recursosCacheados;
      } catch (err) {
        console.warn("personajes .glb (se usa respaldo procedural):", err);
        recursosPromise = null; // la próxima vez que se entre se vuelve a intentar
        return null;
      }
    })();
  }
  return recursosPromise;
}

// =========================================================================
// Accesorios ligeros por rol (geometrías combinadas con colores de vértice)
// =========================================================================

function combinarPartes(
  partes: { geo: THREE.BufferGeometry; x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; color: string }[],
): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const tmpC = new THREE.Color();

  for (const p of partes) {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo;
    if (p.rx) g.rotateX(p.rx);
    if (p.ry) g.rotateY(p.ry);
    if (p.rz) g.rotateZ(p.rz);
    if (p.x || p.y || p.z) g.translate(p.x ?? 0, p.y ?? 0, p.z ?? 0);
    g.computeVertexNormals();
    tmpC.set(p.color);
    const pa = g.attributes.position.array;
    const na = g.attributes.normal.array;
    const count = g.attributes.position.count;
    for (let i = 0; i < count; i++) {
      const k = i * 3;
      pos.push(pa[k], pa[k + 1], pa[k + 2]);
      nor.push(na[k], na[k + 1], na[k + 2]);
      col.push(tmpC.r, tmpC.g, tmpC.b);
    }
    g.dispose();
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return out;
}

// Medidas de las cabezas modulares respecto al hueso `Head` (P6): ±0,115 m de ancho, coronilla a 0,24-0,29 m,
// ojos a 0,11 m de alto y la cara a 0,12-0,13 m por delante.

/** Gorra de equipo en espacio local del hueso de la cabeza (origen en base de cabeza, +Y arriba, +Z frente). */
function geoGorra(color1: string, color2: string): THREE.BufferGeometry {
  return combinarPartes([
    { geo: new THREE.SphereGeometry(1, 18, 7, 0, Math.PI*2, 0, Math.PI/2).scale(.117,.097,.142), y: .176, z: -0.005, color: color1 },
    { geo: new THREE.CylinderGeometry(.115,.116,.018,24).scale(1,1,1.22),y:.174,z:-.005,color:color1 },
    { geo: new THREE.CylinderGeometry(.01,.012,.008,10),y:.273,z:-.005,color:color2 },
    ...[-1,0,1].map(i=>({geo:new THREE.BoxGeometry(.012,.026,.004),x:.016*i,y:.208,z:.129,rx:-.44,rz:-.28,color:color2})),
    { geo: new THREE.SphereGeometry(1,16,5).scale(.102,.009,.092), y: .174, z: .126, rx: 0.12, color: color1 },
  ]);
}

/** Auriculares de ingeniero/mecánico con micrófono en espacio local del hueso de la cabeza. */
function geoAuriculares(color: string): THREE.BufferGeometry {
  return combinarPartes([
    { geo: new THREE.TorusGeometry(.124, .011, 6, 18, Math.PI).scale(1, 1.18, 1), y: .13, color: "#222831" },
    ...[-1, 1].flatMap(lado => [
      { geo: new THREE.SphereGeometry(1, 10, 7).scale(.028,.059,.046), x: lado*.112, y:.102, color:"#171a20" },
      { geo: new THREE.SphereGeometry(1, 10, 7).scale(.018,.049,.039), x: lado*.134, y:.102, color },
      { geo: new THREE.CylinderGeometry(.019,.019,.008,12), x:lado*.152, y:.102, rz:Math.PI/2, color:"#292e37" }
    ]),
    { geo: new THREE.SphereGeometry(.014,8,6), x:.072,y:.05,z:.142,color:"#181b21" },
    // Varilla de micrófono hacia la boca
    { geo: new THREE.BoxGeometry(0.012, 0.012, 0.15), x: 0.105, y: 0.05, z: 0.075, ry: -0.45, color: "#262a33" },
  ]);
}

/** Gafas de sol estilizadas en espacio local del hueso de la cabeza. */
function geoGafas(): THREE.BufferGeometry {
  return combinarPartes([
    { geo: new THREE.BoxGeometry(0.2, 0.038, 0.022), y: 0.112, z: 0.14, color: "#111318" },
    { geo: new THREE.BoxGeometry(0.012, 0.012, 0.13), x: -0.104, y: 0.116, z: 0.075, color: "#1f232c" },
    { geo: new THREE.BoxGeometry(0.012, 0.012, 0.13), x: 0.104, y: 0.116, z: 0.075, color: "#1f232c" },
  ]);
}

/** Gafas graduadas (montura fina y cristales claros) en espacio local del hueso de la cabeza. */
function geoGafasVista(): THREE.BufferGeometry {
  return combinarPartes([
    { geo: new THREE.BoxGeometry(.025,.005,.006), y:.115,z:.131,color:"#252a33" },
    ...[-1,1].flatMap(lado => [
      {geo:new THREE.TorusGeometry(.032,.0035,5,14).scale(1,.69,1),x:lado*.041,y:.111,z:.13,color:"#292c31"},
      {geo:new THREE.BoxGeometry(.006,.007,.13),x:lado*.089,y:.115,z:.065,ry:-lado*.24,color:"#292c31"}
    ]),
  ]);
}

/** Acreditación / pase de paddock colgando del pecho (espacio local del hueso `Chest`). */
function geoPase(colorCordon: string, colorTarjeta: string): THREE.BufferGeometry {
  return combinarPartes([
    { geo: new THREE.BoxGeometry(.079,.107,.008), y:-.033,z:.147,rx:-.2,color:colorTarjeta },
    { geo: new THREE.BoxGeometry(.08,.017,.009), y:.007,z:.14,rx:-.2,color:colorCordon },
    { geo: new THREE.BoxGeometry(.027,.032,.009), x:-.017,y:-.023,z:.147,rx:-.2,color:"#344156" },
    ...[0,1,2].map(i=>({geo:new THREE.BoxGeometry(.055,.004,.009),y:-.053-i*.009,z:.154+i*.002,color:"#222831"})),
    ...[-1,1].map(lado=>({geo:new THREE.BoxGeometry(.013,.158,.008),x:lado*.052,y:.083,z:.113,rx:-.31,rz:-lado*.48,color:colorCordon})),
  ]);
}

/** Cámara réflex colgando en el pecho del fotógrafo (espacio local del hueso `Chest`). */
function geoCamara(): THREE.BufferGeometry {
  return combinarPartes([
    { geo: new THREE.BoxGeometry(0.13, 0.085, 0.065), y: 0.01, z: 0.15, color: "#1a1c22" },
    { geo: new THREE.CylinderGeometry(0.034, 0.036, 0.11, 8), y: 0.005, z: 0.21, rx: Math.PI / 2, color: "#2d323c" },
    { geo: new THREE.CylinderGeometry(0.026, 0.026, 0.015, 8), y: 0.005, z: 0.268, rx: Math.PI / 2, color: "#5c88b8" },
  ]);
}

/** La mitad de los periodistas son cámaras de TV (por semilla, siempre los mismos). */
export function esCamarografo(o: { rol?: RolPersonaje; semilla?: number }): boolean {
  return o.rol === "periodista" && (o.semilla ?? 0) % 2 === 1;
}

/** Cámara de TV al hombro derecho (espacio local del hueso `Chest`): cuerpo, objetivo, visor y asa. */
function geoCamaraTv(): THREE.BufferGeometry {
  return combinarPartes([
    {geo:new THREE.BoxGeometry(.033,.116,.044),x:-.251,y:.073,z:.16,color:"#181a1f"},
    {geo:new THREE.BoxGeometry(.118,.132,.304),x:-.187,y:.132,z:.037,color:"#2d323b"},
    {geo:new THREE.BoxGeometry(.105,.114,.079),x:-.187,y:.13,z:-.146,color:"#18191c"},
    {geo:new THREE.BoxGeometry(.026,.026,.186),x:-.187,y:.229,z:.065,color:"#17181a"},
    ...[-.012,.133].map(z=>({geo:new THREE.BoxGeometry(.018,.042,.022),x:-.187,y:.21,z,color:"#414753"})),
    ...[0,1,2,3].map(i=>({geo:new THREE.CylinderGeometry(.055,.055,.034,14),rx:Math.PI/2,x:-.187,y:.136,z:.205+i*.034,color:i%2?"#15181a":"#32363c"})),
    {geo:new THREE.CylinderGeometry(.047,.047,.01,16),x:-.187,y:.136,z:.327,rx:Math.PI/2,color:"#294264"},
    {geo:new THREE.BoxGeometry(.006,.048,.077),x:-.248,y:.138,z:.086,color:"#15171c"},
    {geo:new THREE.BoxGeometry(.009,.013,.024),x:-.248,y:.174,z:.085,color:"#ec3030"},
  ]);
}

/** P4: objeto en la mano derecha según el rol (espacio local del hueso `Wrist.R`), o null. Por semilla. */
export function objetoEnMano(o: { rol?: RolPersonaje; semilla?: number; esJugador?: boolean }): "movil" | "cafe" | "tableta" | "carpeta" | null {
  if (o.esJugador) return null;
  const k = ((o.semilla ?? 0) * 2654435761) >>> 0;
  const t = (k % 100) / 100;
  switch (o.rol) {
    case "vip":
      return t < 0.4 ? "movil" : t < 0.7 ? "cafe" : null;
    case "jefe":
      return t < 0.3 ? "movil" : null;
    case "aficionado":
      return t < 0.45 ? "movil" : t < 0.6 ? "cafe" : null;
    case "ingeniero":
      return t < 0.45 ? "tableta" : t < 0.65 ? "cafe" : null;
    case "comisario":
    case "fia":
      return t < 0.5 ? "carpeta" : null;
    case "mecanico":
      return t < 0.15 ? "cafe" : null;
    default:
      return null;
  }
}

// Ejes del hueso Wrist.R con el brazo colgando: +Y hacia las yemas (abajo), +Z hacia fuera del cuerpo, +X hacia atrás.
// Los objetos van paralelos a la palma (grosor en Z), a lo largo de los dedos y algo hacia dentro (−Z).
function geoObjetoMano(tipo: "movil" | "cafe" | "tableta" | "carpeta"): THREE.BufferGeometry {
  switch (tipo) {
    case "movil":
      return combinarPartes([
        { geo: new THREE.BoxGeometry(0.075, 0.15, 0.012), x: 0.0, y: 0.09, z: -0.03, color: "#15171c" },
        { geo: new THREE.BoxGeometry(0.065, 0.135, 0.004), x: 0.0, y: 0.09, z: -0.038, color: "#5d86c8" },
      ]);
    case "cafe":
      return combinarPartes([
        { geo: new THREE.CylinderGeometry(0.034, 0.042, 0.11, 10), x: 0.0, y: 0.075, z: -0.035, color: "#f2efe8" },
        { geo: new THREE.CylinderGeometry(0.044, 0.044, 0.018, 10), x: 0.0, y: 0.017, z: -0.035, color: "#2b2522" },
      ]);
    case "tableta":
      return combinarPartes([
        { geo: new THREE.BoxGeometry(0.19, 0.26, 0.012), x: 0.0, y: 0.13, z: -0.03, color: "#1a1d23" },
        { geo: new THREE.BoxGeometry(0.17, 0.24, 0.004), x: 0.0, y: 0.13, z: -0.038, color: "#3cb07a" },
      ]);
    case "carpeta":
      return combinarPartes([
        { geo: new THREE.BoxGeometry(0.24, 0.32, 0.015), x: 0.0, y: 0.15, z: -0.03, color: "#8a6a44" },
        { geo: new THREE.BoxGeometry(0.2, 0.26, 0.004), x: 0.0, y: 0.15, z: -0.039, color: "#f4f4f0" },
      ]);
  }
}

let matFlash: THREE.SpriteMaterial | null = null;
/** Destello del flash: mancha blanca con halo, aditiva y sin niebla ni tono (se ve a pleno día). */
function materialFlash(): THREE.SpriteMaterial {
  if (matFlash) return matFlash;
  let mapa: THREE.Texture | null = null;
  if (typeof document !== "undefined") {
    const lienzo = document.createElement("canvas");
    lienzo.width = lienzo.height = 64;
    const g = lienzo.getContext("2d");
    if (g) {
      const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, "rgba(255,255,255,1)");
      grad.addColorStop(0.18, "rgba(240,246,255,0.95)");
      grad.addColorStop(0.45, "rgba(190,215,255,0.35)");
      grad.addColorStop(1, "rgba(180,205,255,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
      mapa = new THREE.CanvasTexture(lienzo);
      mapa.colorSpace = THREE.SRGBColorSpace;
    }
  }
  matFlash = new THREE.SpriteMaterial({
    map: mapa, color: 0xffffff, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, fog: false, toneMapped: false,
  });
  return matFlash;
}

/** Micrófono de prensa en la mano derecha (espacio local del hueso `Wrist.R`). */
function geoMicrofono(): THREE.BufferGeometry {
  return combinarPartes([
    { geo: new THREE.CylinderGeometry(0.014, 0.012, 0.16, 6), x: 0.02, y: 0.07, z: 0.04, rx: 0.4, color: "#1b1e24" },
    { geo: new THREE.SphereGeometry(0.028, 7, 6), x: 0.02, y: 0.13, z: 0.075, color: "#e3261c" },
  ]);
}

/** Paraguas ligero (Bloque 6: lluvia en el paddock) en el espacio del grupo del personaje. */
function geoParaguas(colorTela: string): THREE.BufferGeometry {
  return combinarPartes([
    // Mango y mástil desplazado al hombro izquierdo
    { geo: new THREE.CylinderGeometry(0.012, 0.012, 0.92, 6), x: -0.24, y: 1.56, z: 0.08, color: "#1f232c" },
    // Copa cónica baja
    { geo: new THREE.ConeGeometry(0.62, 0.22, 10), x: -0.24, y: 2.04, z: 0.08, color: colorTela },
  ]);
}

// Accesorios que van en la mano con los gestos de Blender: origen en el punto de agarre (el puño),
// +Y hacia arriba del objeto y +Z hacia su frente (scripts/blender/gestos.py, ACCESORIOS).

/** Paraguas de golf con los colores del equipo: 8 gajos alternos, varillas, puntera y puño en J. */
function geoParaguasMano(c1: string, c2: string): THREE.BufferGeometry {
  const gajos = Array.from({ length: 8 }, (_, i) => ({
    geo: new THREE.SphereGeometry(0.62, 4, 5, (i * Math.PI) / 4, Math.PI / 4, 0, 0.95),
    y: 0.4,
    color: i % 2 ? c2 : c1,
  }));
  const puntas = Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4;
    return { geo: new THREE.SphereGeometry(0.012, 5, 4), x: Math.sin(a) * 0.505, y: 0.76, z: Math.cos(a) * 0.505, color: "#1c1f26" };
  });
  return combinarPartes([
    ...gajos,
    ...puntas,
    { geo: new THREE.CylinderGeometry(0.0085, 0.0085, 1.1, 6), y: 0.47, color: "#2a2e36" },
    { geo: new THREE.CylinderGeometry(0.004, 0.007, 0.07, 6), y: 1.05, color: "#c9ccd2" },
    { geo: new THREE.CylinderGeometry(0.017, 0.017, 0.13, 8), y: -0.02, color: "#1a1b1f" },
    { geo: new THREE.TorusGeometry(0.035, 0.012, 5, 8, Math.PI), y: -0.085, x: 0.035, rz: Math.PI, color: "#1a1b1f" },
  ]);
}

/** Micro de mano con el cubo de la cadena (color de la televisión). */
function geoMicroMano(color: string): THREE.BufferGeometry {
  return combinarPartes([
    { geo: new THREE.CylinderGeometry(0.015, 0.012, 0.17, 8), y: 0.0, color: "#1b1e24" },
    { geo: new THREE.BoxGeometry(0.05, 0.045, 0.05), y: 0.085, color },
    { geo: new THREE.CylinderGeometry(0.02, 0.016, 0.03, 8), y: 0.115, color: "#2b2f37" },
    { geo: new THREE.SphereGeometry(0.03, 9, 7), y: 0.145, color: "#3a3e46" },
  ]);
}

/** Pistola de ruedas: empuñadura en el origen, cuerpo encima y boca hacia +Z. */
function geoPistola(): THREE.BufferGeometry {
  return combinarPartes([
    { geo: new THREE.BoxGeometry(0.036, 0.13, 0.045), color: "#17191e" },
    { geo: new THREE.CylinderGeometry(0.05, 0.055, 0.2, 12), y: 0.1, z: 0.045, rx: Math.PI / 2, color: "#c9ccd2" },
    { geo: new THREE.CylinderGeometry(0.036, 0.05, 0.05, 12), y: 0.1, z: 0.165, rx: Math.PI / 2, color: "#2b2f37" },
    { geo: new THREE.CylinderGeometry(0.03, 0.03, 0.07, 12), y: 0.1, z: 0.215, rx: Math.PI / 2, color: "#e3261c" },
  ]);
}

/** Réflex con teleobjetivo corto: el centro del cuerpo en el origen y el objetivo hacia +Z. */
function geoCamaraFoto(): THREE.BufferGeometry {
  return combinarPartes([
    { geo: new THREE.BoxGeometry(0.14, 0.095, 0.07), color: "#1a1c22" },
    { geo: new THREE.BoxGeometry(0.06, 0.035, 0.05), y: 0.06, color: "#22252c" },
    { geo: new THREE.BoxGeometry(0.035, 0.085, 0.06), x: -0.06, z: 0.012, color: "#121317" },
    { geo: new THREE.CylinderGeometry(0.036, 0.038, 0.14, 12), z: 0.105, rx: Math.PI / 2, color: "#2d323c" },
    { geo: new THREE.CylinderGeometry(0.039, 0.039, 0.02, 12), z: 0.15, rx: Math.PI / 2, color: "#cfd2d8" },
    { geo: new THREE.CylinderGeometry(0.029, 0.029, 0.006, 12), z: 0.177, rx: Math.PI / 2, color: "#4f7fb4" },
    // Flash de zapata: cuerpo y ventana clara hacia delante
    { geo: new THREE.BoxGeometry(0.05, 0.05, 0.04), y: 0.1, z: 0.005, color: "#16181d" },
    { geo: new THREE.BoxGeometry(0.044, 0.024, 0.004), y: 0.112, z: 0.026, color: "#e8ecf2" },
  ]);
}

/** Móvil: centro en el origen, largo en +Y y pantalla por las dos caras. */
function geoMovilMano(): THREE.BufferGeometry {
  return combinarPartes([
    { geo: new THREE.BoxGeometry(0.072, 0.15, 0.009), color: "#15171c" },
    { geo: new THREE.BoxGeometry(0.064, 0.136, 0.0105), color: "#3b5f9a" },
  ]);
}

// =========================================================================
// Respaldo procedural ligero (bloque 1) mientras cargan los .glb o en Node
// =========================================================================

const B_RAIZ = 0;
const B_CADERA = 1;
const B_TORSO = 2;
const B_CABEZA = 3;
const B_BRAZO_I = 4;
const B_BRAZO_D = 5;
const B_PIERNA_I = 6;
const B_PIERNA_D = 7;

function crearHuesosRespaldo(): THREE.Bone[] {
  const raiz = new THREE.Bone(); raiz.name = "raiz"; raiz.position.set(0, 0, 0);
  const cadera = new THREE.Bone(); cadera.name = "cadera"; cadera.position.set(0, 0.90, 0);
  const torso = new THREE.Bone(); torso.name = "torso"; torso.position.set(0, 0.14, 0);
  const cabeza = new THREE.Bone(); cabeza.name = "cabeza"; cabeza.position.set(0, 0.44, 0);
  const brazoI = new THREE.Bone(); brazoI.name = "brazoI"; brazoI.position.set(-0.26, 0.36, 0);
  const brazoD = new THREE.Bone(); brazoD.name = "brazoD"; brazoD.position.set(0.26, 0.36, 0);
  const piernaI = new THREE.Bone(); piernaI.name = "piernaI"; piernaI.position.set(-0.11, -0.02, 0);
  const piernaD = new THREE.Bone(); piernaD.name = "piernaD"; piernaD.position.set(0.11, -0.02, 0);
  raiz.add(cadera);
  cadera.add(torso, piernaI, piernaD);
  torso.add(cabeza, brazoI, brazoD);
  return [raiz, cadera, torso, cabeza, brazoI, brazoD, piernaI, piernaD];
}

function construirGeometriaRespaldo(
  pal: PaletaCuerpo,
  conGorra: boolean,
  pelo: PeloPersonaje = "corto",
  gafas: GafasJefe = "ninguna",
  barba = false,
): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const sIdx: number[] = [];
  const sWgt: number[] = [];
  const tmpC = new THREE.Color();

  const parte = (geo: THREE.BufferGeometry, x: number, y: number, z: number, hex: string, hueso: number) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.translate(x, y, z);
    g.computeVertexNormals();
    tmpC.set(hex);
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    const count = g.attributes.position.count;
    for (let i = 0; i < count; i++) {
      const k = i * 3;
      pos.push(p[k], p[k + 1], p[k + 2]);
      nor.push(n[k], n[k + 1], n[k + 2]);
      col.push(tmpC.r, tmpC.g, tmpC.b);
      sIdx.push(hueso, 0, 0, 0);
      sWgt.push(1, 0, 0, 0);
    }
    g.dispose();
  };

  parte(new THREE.BoxGeometry(0.34, 0.16, 0.21), 0, 0.90, 0, pal.pantalon, B_CADERA);
  parte(new THREE.BoxGeometry(0.40, 0.44, 0.23), 0, 1.22, 0, pal.equipo, B_TORSO);
  parte(new THREE.BoxGeometry(0.42, 0.08, 0.24), 0, 1.40, 0, pal.equipo2, B_TORSO);
  parte(new THREE.CylinderGeometry(0.06, 0.07, 0.10, 6), 0, 1.48, 0, pal.piel, B_CABEZA);
  parte(new THREE.BoxGeometry(0.24, 0.26, 0.24), 0, 1.64, 0, pal.piel, B_CABEZA);
  if (conGorra) {
    parte(new THREE.BoxGeometry(0.255, 0.10, 0.255), 0, 1.75, 0, pal.equipo, B_CABEZA);
    parte(new THREE.BoxGeometry(0.22, 0.03, 0.12), 0, 1.71, 0.15, pal.equipo2, B_CABEZA);
  } else if (pelo !== "ninguno") {
    const hPelo = pelo === "rapado" ? 0.045 : pelo === "largo" ? 0.14 : 0.09;
    parte(new THREE.BoxGeometry(0.255, hPelo, 0.255), 0, 1.74 + hPelo * 0.2, -0.01, pal.cejas, B_CABEZA);
  }
  if (gafas !== "ninguna") {
    parte(new THREE.BoxGeometry(0.22, 0.05, 0.03), 0, 1.66, 0.13, gafas === "sol" ? "#111318" : "#c9dff5", B_CABEZA);
  }
  if (barba) {
    parte(new THREE.BoxGeometry(0.21, 0.07, 0.08), 0, 1.54, 0.10, pal.cejas, B_CABEZA);
  }
  for (const [lado, hueso] of [[-1, B_BRAZO_I], [1, B_BRAZO_D]] as const) {
    const bx = lado * 0.27;
    parte(new THREE.BoxGeometry(0.12, 0.30, 0.13), bx, 1.26, 0, pal.equipo, hueso);
    parte(new THREE.BoxGeometry(0.10, 0.28, 0.11), bx, 0.98, 0, pal.mangaBaja, hueso);
  }
  for (const [lado, hueso] of [[-1, B_PIERNA_I], [1, B_PIERNA_D]] as const) {
    const px = lado * 0.11;
    parte(new THREE.BoxGeometry(0.14, 0.78, 0.15), px, 0.49, 0, pal.pantalon, hueso);
    parte(new THREE.BoxGeometry(0.14, 0.10, 0.24), px, 0.05, 0.04, pal.zapatos, hueso);
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  out.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(sIdx, 4));
  out.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sWgt, 4));
  out.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.35);
  return out;
}

function quatTrack(nombre: string, tiempos: number[], eulers: [number, number, number][]): THREE.QuaternionKeyframeTrack {
  const vals: number[] = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(0, 0, 0, "XYZ");
  for (const [rx, ry, rz] of eulers) {
    e.set(rx, ry, rz);
    q.setFromEuler(e);
    vals.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${nombre}.quaternion`, tiempos, vals);
}

function crearClipsRespaldo(): { parado: THREE.AnimationClip; andar: THREE.AnimationClip } {
  const parado = new THREE.AnimationClip("parado", 2.4, [
    new THREE.VectorKeyframeTrack("cadera.position", [0, 1.2, 2.4], [0, 0.90, 0, 0, 0.92, 0, 0, 0.90, 0]),
    quatTrack("torso", [0, 1.2, 2.4], [[0, -0.02, 0], [0.02, 0.02, 0], [0, -0.02, 0]]),
    quatTrack("cabeza", [0, 0.8, 1.6, 2.4], [[0, 0, 0], [0.02, 0.07, 0], [-0.01, -0.06, 0], [0, 0, 0]]),
    quatTrack("brazoI", [0, 1.2, 2.4], [[0.04, 0, 0.05], [-0.02, 0, 0.08], [0.04, 0, 0.05]]),
    quatTrack("brazoD", [0, 1.2, 2.4], [[-0.02, 0, -0.05], [0.04, 0, -0.08], [-0.02, 0, -0.05]]),
    quatTrack("piernaI", [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
    quatTrack("piernaD", [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
  ]);
  const T = [0, 0.18, 0.36, 0.54, 0.72];
  const andar = new THREE.AnimationClip("andar", 0.72, [
    new THREE.VectorKeyframeTrack("cadera.position", T, [0, 0.90, 0, 0, 0.945, 0, 0, 0.90, 0, 0, 0.945, 0, 0, 0.90, 0]),
    quatTrack("torso", T, [[0.06, 0.06, 0], [0.04, 0, 0], [0.06, -0.06, 0], [0.04, 0, 0], [0.06, 0.06, 0]]),
    quatTrack("cabeza", T, [[-0.03, -0.04, 0], [-0.02, 0, 0], [-0.03, 0.04, 0], [-0.02, 0, 0], [-0.03, -0.04, 0]]),
    quatTrack("piernaI", T, [[0.52, 0, 0], [0, 0, 0], [-0.52, 0, 0], [0, 0, 0], [0.52, 0, 0]]),
    quatTrack("piernaD", T, [[-0.52, 0, 0], [0, 0, 0], [0.52, 0, 0], [0, 0, 0], [-0.52, 0, 0]]),
    quatTrack("brazoI", T, [[-0.42, 0, 0.06], [0, 0, 0.05], [0.42, 0, 0.06], [0, 0, 0.05], [-0.42, 0, 0.06]]),
    quatTrack("brazoD", T, [[0.42, 0, -0.06], [0, 0, -0.05], [-0.42, 0, -0.06], [0, 0, -0.05], [0.42, 0, -0.06]]),
  ]);
  return { parado, andar };
}

function crearMarcaJugador(_color: string): THREE.Group {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.46, 0.60, 32),
    new THREE.MeshBasicMaterial({ color: 0xffd84a, side: THREE.DoubleSide, forceSinglePass: true, transparent: true, opacity: 0.78 }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.035;
  ring.name = "anillo_jugador";

  g.add(ring);
  return g;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Gestiona el avatar del jugador y hasta 40 personajes con animación de esqueleto en el paddock.
 * Carga las prendas y animaciones CC0 de Quaternius en segundo plano y sustituye
 * el respaldo procedural al instante. Aplica recorte por frustum y LOD de animación (15 / 10 fps).
 */
export class GestorPersonajes {
  readonly raiz = new THREE.Group();
  readonly avatar: PersonajeInstancia;
  private todos: PersonajeInstancia[] = [];
  private activos = 1;
  private geoRespaldoCache = new Map<string, THREE.BufferGeometry>();
  private geoAccesorioCache = new Map<string, THREE.BufferGeometry>();
  private matPaletaCache = new Map<string, { mat: THREE.MeshStandardMaterial; tex: THREE.DataTexture }>();
  private camisetas = new Map<string, THREE.Texture>();
  private cambiarPrenda = new WeakMap<THREE.Object3D, () => void>();
  private relojCara = { value: 0 };
  /** Sala con mucha gente (gala, prensa, presentación): el detalle alto, solo de cerca. */
  private multitud = false;
  private cacheRostros = new CacheRostrosPaddock();
  private retratos = new WeakMap<THREE.Object3D, RostroVisible & { cerca: boolean }>();
  private rostrosVisibles: RostroVisible[] = [];
  private matCara = materialCara(this.relojCara);
  private matVertexColor: THREE.MeshStandardMaterial;
  private clipsRespaldo: { parado: THREE.AnimationClip; andar: THREE.AnimationClip };
  private recursos: RecursosPersonajes | null = recursosCacheados;
  private recursosV2: RecursosV2 | null = null;
  private calidadBaja = false;
  private sombras = true;
  private rng: () => number;
  private rejilla: RejillaNav;
  private paletas: (Partial<OpcionesPersonaje> & { color: string; color2: string; rol: RolPersonaje; equipoId?: string })[];
  private agenda: PlanificadorAgenda | null = null;
  private stats: EstadisticasPersonajes = { activos: 1, visibles: 1, animados: 1, modeloReal: false };
  private tiempo = 0;
  private proximoSaludo = 0;
  private posiciones: Punto2D[] = [];
  private brazosCamara = new WeakMap<THREE.Object3D, () => void>();
  /** Malla de la cara procedural de cada modelo (su morph 0 abre la boca). */
  private caras = new WeakMap<THREE.Object3D, THREE.Mesh>();
  private matParaguas = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.05, side: THREE.DoubleSide });
  private miradas = new WeakMap<THREE.Object3D, { cabeza?: THREE.Object3D; giro: number; destino: number; ojos: number; gesto: THREE.Quaternion; ejes?: THREE.Quaternion | null }>();
  private ejeMirada = new THREE.Euler();
  /** Micro de mano de cada periodista y su sitio en el puño según el clip de referencia. */
  private micros = new WeakMap<THREE.Object3D, { malla: THREE.Object3D; base: THREE.Matrix4; desvio?: [number, number] }>();
  private tmpM1 = new THREE.Matrix4();
  private tmpM2 = new THREE.Matrix4();
  private tmpV1 = new THREE.Vector3();
  private tmpV2 = new THREE.Vector3();
  private tmpQ = new THREE.Quaternion();

  /**
   * Periodista con el brazo estirado en micro_entrevista: gira el micro desde el puño para que su cabeza apunte a
   * la boca de quien tiene delante (el clip lo deja apuntando hacia arriba). Sin interlocutor, como sale del clip.
   */
  private apuntarMicro(p: PersonajeInstancia, foco: Punto2D | null) {
    const mic = this.micros.get(p.modelo);
    if (!mic) return;
    const a = p.clip === "micro_entrevista" ? p.acciones.micro_entrevista : undefined;
    const dur = a?.getClip().duration ?? 0;
    // Brazo estirado entre los fotogramas 44 y 126 de 144 (pregunta con el micro en la boca al principio)
    const f = a && dur > 0 ? (a.time % dur) / dur : 0;
    const suave = (x: number, e0: number, e1: number) => {
      const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };
    const peso = foco && a && p.lodV2 ? Math.min(1, a.getEffectiveWeight()) : foco && a ? suave(f, 30 / 144, 44 / 144) * (1 - suave(f, 126 / 144, 140 / 144)) * Math.min(1, a.getEffectiveWeight()) : 0;
    mic.malla.matrix.copy(mic.base);
    mic.desvio = undefined;
    if (peso <= 0.001 || !foco || !mic.malla.parent) return;
    const mano = mic.malla.parent;
    p.grupo.updateMatrixWorld(true);
    // Micro en el mundo tal como lo deja el clip: punto de agarre y eje del micro (+Y hacia la cabeza)
    const actual = this.tmpM1.multiplyMatrices(mano.matrixWorld, mic.base);
    const agarre = this.tmpV1.setFromMatrixPosition(actual);
    const eje = this.tmpV2.set(0, 1, 0).transformDirection(actual);
    const boca = new THREE.Vector3(foco.x, 1.5, foco.z).sub(agarre);
    if (boca.lengthSq() < 0.01) return;
    boca.normalize();
    const q = this.tmpQ.setFromUnitVectors(eje, boca);
    // Como mucho unos 55° desde la postura del clip, y repartido según lo estirado que esté el brazo
    const angulo = 2 * Math.acos(Math.min(1, Math.abs(q.w)));
    const k = peso * Math.min(1, 0.96 / Math.max(angulo, 1e-6));
    q.slerp(new THREE.Quaternion(), 1 - k);
    // Para revisarlo: cuánto se desvía el micro de la boca con la postura del clip y después de girarlo
    mic.desvio = [angulo, Math.max(0, angulo - 2 * Math.acos(Math.min(1, Math.abs(q.w))))];
    // Giro alrededor del agarre, en el mundo, y vuelta al espacio de la mano
    const giro = this.tmpM2.makeRotationFromQuaternion(q);
    const centro = agarre.clone().sub(agarre.clone().applyQuaternion(q));
    giro.setPosition(centro);
    giro.multiply(actual);
    mic.malla.matrix.copy(this.tmpM1.copy(mano.matrixWorld).invert().multiply(giro));
  }

  /** Destello del flash de cada fotógrafo con la cámara en la mano. */
  private flashes = new WeakMap<THREE.Object3D, THREE.Sprite>();
  /** NPC que habla ahora con el avatar (para que el avatar lo mire). */
  private interlocutorAvatar: PersonajeInstancia | null = null;

  /**
   * Hacia dónde mira (con la cabeza) alguien que está en una conversación: en un corrillo, a quien habla (y quien
   * habla, a uno de los que escuchan); en un encuentro, el NPC al avatar y el avatar al NPC. Si no, null.
   */
  private focoMirada(p: PersonajeInstancia): Punto2D | null {
    if (p.esJugador) return this.interlocutorAvatar?.pos ?? null;
    if (p.corrillo) return p.corrillo.foco;
    if (p.charlando || (p.persigue && p.camino.length === 0)) return this.avatar.pos;
    return p.atiende?.pos ?? null;
  }

  /**
   * Turnos de palabra de los corrillos de la plaza: de los miembros que ya están en su sitio habla uno a la vez,
   * los demás lo miran y giran algo el cuerpo hacia él. Quien habla mira a uno de los que escuchan.
   */
  private dirigirCorrillos() {
    for (let i = 0; i < this.activos; i++) this.todos[i].corrillo = undefined;
    if (!this.agenda) return;
    for (const c of this.agenda.obtenerCorrillos()) {
      const presentes: PersonajeInstancia[] = [];
      for (const m of c.miembros) {
        const p = this.todos[m.npcId];
        if (!p || p.esJugador || p.id >= this.activos || p.camino.length > 0 || p.persigue || p.charlando) continue;
        if (p.rutinaEstado !== "hablar_con" || p.saludoRestante > 0) continue;
        if (Math.hypot(p.pos.x - m.pos.x, p.pos.z - m.pos.z) > 1.5) continue;
        presentes.push(p);
      }
      if (presentes.length < 2) continue;
      this.repartirTurnos(presentes, c.id, c.centro);
    }
    // Charlas improvisadas: quien se para a hablar con gente parada a su lado (toldos, prensa, garajes…)
    // charla con ellos por turnos en vez de hablar al aire a la vez que los demás.
    const libre = (p: PersonajeInstancia) => !p.esJugador && !p.corrillo && p.camino.length === 0 && !p.fijo && !p.asiento
      && !p.persigue && !p.charlando && p.saludoRestante <= 0 && !p.opciones.acompana
      && (p.animDestino === "hablar" || p.animDestino === "parado");
    for (let i = 0; i < this.activos; i++) {
      const p = this.todos[i];
      if (p.animDestino !== "hablar" || !libre(p)) continue;
      const grupo = [p];
      for (let j = 0; j < this.activos && grupo.length < 4; j++) {
        const q = this.todos[j];
        if (q === p || !libre(q)) continue;
        const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z;
        if (dx * dx + dz * dz < 2.4 * 2.4) grupo.push(q);
      }
      if (grupo.length < 2) {
        this.acercarseACharlar(p, libre);
        continue;
      }
      let cx = 0, cz = 0;
      for (const q of grupo) { cx += q.pos.x; cz += q.pos.z; }
      this.repartirTurnos(grupo, 1000 + p.id, { x: cx / grupo.length, z: cz / grupo.length });
    }
  }

  /**
   * Quien se ha parado a hablar y está solo se acerca a la persona parada más cercana (a menos de 3,8 m) hasta
   * quedar a 1,3 m, para no hablar al aire. Una vez por destino y solo si le queda tiempo de charla.
   */
  private acercarseACharlar(p: PersonajeInstancia, libre: (q: PersonajeInstancia) => boolean) {
    if (p.buscoCharla || p.espera < 4 || !this.agenda) return;
    p.buscoCharla = true;
    let mejor: PersonajeInstancia | null = null;
    let dMejor = 3.8;
    for (let j = 0; j < this.activos; j++) {
      const q = this.todos[j];
      if (q === p || !libre(q)) continue;
      const d = Math.hypot(q.pos.x - p.pos.x, q.pos.z - p.pos.z);
      if (d < dMejor) { dMejor = d; mejor = q; }
    }
    if (!mejor) return;
    const k = 1.3 / dMejor;
    const meta = { x: mejor.pos.x + (p.pos.x - mejor.pos.x) * k, z: mejor.pos.z + (p.pos.z - mejor.pos.z) * k };
    if (!esTransitable(this.rejilla, meta.x, meta.z)) return;
    const camino = buscarCamino(this.rejilla, p.pos, meta);
    if (!camino.length || camino.length > 6) return;
    p.camino = camino;
    p.mirarA = { x: mejor.pos.x, z: mejor.pos.z };
  }

  /** Reparte el turno de palabra en un grupo: uno habla y mira a otro; los demás miran a quien habla. */
  private repartirTurnos(grupo: PersonajeInstancia[], id: number, centro: Punto2D) {
    // Orden estable (por id) para que el turno no salte si el grupo se recorre en otro orden
    grupo.sort((a, b) => a.id - b.id);
    const { habla, mira } = turnoCorrillo(this.tiempo, id, grupo.length);
    grupo.forEach((p, i) => {
      const otro = grupo[i === habla ? mira : habla];
      p.corrillo = { habla: i === habla, foco: otro.pos, centro, grupo: id };
    });
  }

  private animarCerca(p: PersonajeInstancia, dt: number, gestos: boolean) {
    let m = this.miradas.get(p.modelo);
    if (!m && gestos) {
      m = { cabeza: p.modelo.getObjectByName(HUESO_CABEZA) ?? p.modelo.getObjectByName("head"), giro: 0, destino: 0, ojos: 0, gesto: new THREE.Quaternion(), ejes: p.lodV2 ? ejesCabezaV2(p.modelo) : null };
      this.miradas.set(p.modelo, m);
    }
    const cabeza = m?.cabeza;
    // Quitar el gesto anterior antes de mezclar clips que no animen el cuello.
    if (cabeza) cabeza.quaternion.multiply(m.gesto.invert());
    p.mixer.update(dt);
    this.brazosCamara.get(p.modelo)?.();
    if (!cabeza) return;
    const cara = this.caras.get(p.modelo);
    if (!gestos) {
      m.destino = m.giro = 0;
      m.ojos = 0;
      m.gesto.identity();
      if (cara?.morphTargetInfluences && cara.morphTargetInfluences.length > 1) cara.morphTargetInfluences[1] = 0;
      this.apuntarMicro(p, null);
      return;
    }
    let objetivo = 0;
    // Hacia dónde queda (respecto al cuerpo) lo que mira, o null si no mira a nada en concreto
    let angulo: number | null = null;
    const foco = this.focoMirada(p);
    if (foco) {
      // En una conversación: la cabeza busca al interlocutor (el cuerpo ya está girado hacia él en parte)
      angulo = Math.atan2(foco.x - p.pos.x, foco.z - p.pos.z) - p.grupo.rotation.y;
      objetivo = giroCabeza(angulo);
    } else if (!p.esJugador && p.estado !== "agachado" && p.estado !== "mecanico") {
      const dx = this.avatar.pos.x - p.pos.x;
      const dz = this.avatar.pos.z - p.pos.z;
      if (p.saludoRestante <= 0 && dx * dx + dz * dz < 9) {
        const delta = Math.atan2(dx, dz) - p.grupo.rotation.y;
        const a = Math.atan2(Math.sin(delta), Math.cos(delta));
        if (Math.abs(a) < 1.33) {
          objetivo = a * .4;
          angulo = a;
        }
      }
    }
    // Dos etapas para que el cuello arranque y frene sin tirones al cambiar de hablante.
    const mezcla = 1 - Math.exp(-dt * 7);
    m.destino += (objetivo - m.destino) * mezcla;
    m.giro += (m.destino - m.giro) * mezcla;
    // Ojos: van por delante de la cabeza hacia lo que mira; si no mira a nada, vistazos sueltos
    const ojos = angulo !== null ? atencionLateral(angulo) * giroOjos(angulo - m.giro) : ojeada(this.tiempo, (p.opciones.semilla ?? p.id) + p.id);
    m.ojos += (ojos - m.ojos) * (1 - Math.exp(-dt * 22));
    if (cara?.morphTargetInfluences && cara.morphTargetInfluences.length > 1) cara.morphTargetInfluences[1] = m.ojos;
    const semilla = p.opciones.semilla ?? p.id;
    const pesar = p.cabizbajo ?? (this.animo && p.equipoId === this.animo.equipoId ? this.animo.cabizbajo : 0);
    let asentir = pesar * (p.boca ? 0.7 : 1) + (p.saludoRestante > 0 && p.estado === "parado" ? .105 * Math.sin(p.saludoRestante * 8) : 0);
    // Quien habla marca las sílabas fuertes con la cabeza; quien escucha en una charla asiente de vez en cuando
    let vaiven = 0, ladeo = 0;
    if (p.voz && this.hablaAhora(p)) {
      const c = cabezaAlHablar(this.tiempo, semilla);
      asentir += c.cabeceo + golpeHabla(this.tiempo, semilla); vaiven = c.giro; ladeo = c.ladeo;
    } else if ((p.boca ?? 0) > 0.02) asentir += golpeHabla(this.tiempo, semilla);
    else if (p.atiende || p.charlando || p.corrillo || p.estado === "hablar") asentir += asentirEscucha(this.tiempo, semilla);
    m.gesto.setFromEuler(this.ejeMirada.set(asentir, m.giro + vaiven, ladeo));
    // el hueso de los personajes v2 no está alineado con el cuerpo: se pasa el giro a sus ejes
    if (m.ejes) m.gesto.premultiply(this.tmpEjes.copy(m.ejes).invert()).multiply(m.ejes);
    cabeza.quaternion.multiply(m.gesto);
    this.apuntarMicro(p, foco);
  }
  private tmpPos = new THREE.Vector3();
  private tmpEjes = new THREE.Quaternion();
  private tmpSphere = new THREE.Sphere(new THREE.Vector3(), 1.5);
  private marcasExtra: THREE.Group | null = null;
  private vivo = true;
  private movDirectoFrame = false;
  /** J2: primera persona: se oculta la cabeza del avatar (encogiendo su hueso) para no verla desde dentro. */
  private cabezaAvatarOculta = false;

  constructor(
    rejilla: RejillaNav,
    private avatarOpts: OpcionesPersonaje,
    paletas: (Partial<OpcionesPersonaje> & { color: string; color2: string; rol: RolPersonaje; equipoId?: string })[],
    semilla = 2026,
    inicioAvatar: Punto2D = { x: 0, z: -11 },
    private prenda?: PrendaEquipo,
    private nombresEquipo: ReadonlyMap<string, string> = new Map(),
  ) {
    this.rejilla = rejilla;
    this.paletas = paletas.length ? paletas : [{ color: "#e3261c", color2: "#ffffff", rol: "piloto" }];
    this.rng = mulberry32(semilla);
    this.clipsRespaldo = crearClipsRespaldo();
    this.matVertexColor = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.72,
      metalness: 0.08,
    });
    this.raiz.name = "paddock_personajes";
    this.raiz.userData.preparaOculto = true; // ver compila en post3d.ts
    this.recursosV2 = recursosV2Listos(); // si ya están, nadie pasa por el muñeco de respaldo
    this.avatar = this.crearInstancia(0, { ...avatarOpts, esJugador: true, rol: avatarOpts.rol ?? "jefe" }, inicioAvatar);
    this.todos.push(this.avatar);
    this.raiz.add(this.avatar.grupo);

    // Cargar personajes v2 (MPFB2 + 2 LODs HI/LO + 21 clips mocap/IK) en segundo plano;
    // si no están disponibles (p. ej. tests Node sin DOM), se mantiene el respaldo.
    void cargarRecursosV2().then((recV2) => {
      if (!this.vivo) return;
      if (recV2) {
        this.recursosV2 = recV2;
        for (const p of this.todos) this.actualizarAModeloReal(p);
        return;
      }
      if (!this.recursos) {
        void cargarRecursosPersonajes().then((rec) => {
          if (!rec || !this.vivo) return;
          this.recursos = rec;
          for (const p of this.todos) this.actualizarAModeloReal(p);
        });
      }
    });
  }

  /** Crea o reutiliza un MeshStandardMaterial con textura de paleta 8×1 (32 bytes) para 1 draw call. */
  private materialPaleta(pal: PaletaCuerpo): THREE.MeshStandardMaterial {
    const key = `${pal.piel}|${pal.equipo}|${pal.equipo2}|${pal.mangaBaja}|${pal.pantalon}|${pal.zapatos}|${pal.ojos}|${pal.cejas}`;
    const hit = this.matPaletaCache.get(key);
    if (hit) return hit.mat;

    const hexes = [pal.piel, pal.equipo, pal.equipo2, pal.mangaBaja, pal.pantalon, pal.zapatos, pal.ojos, pal.cejas];
    const bandW = 8;
    const width = hexes.length * bandW;
    const data = new Uint8Array(width * 4);
    const cols = hexes.map((h) => {
      const c = new THREE.Color(h);
      return [
        Math.round(Math.pow(c.r, 1 / 2.2) * 255),
        Math.round(Math.pow(c.g, 1 / 2.2) * 255),
        Math.round(Math.pow(c.b, 1 / 2.2) * 255),
      ];
    });
    for (let i = 0; i < hexes.length; i++) {
      const cur = cols[i];
      const prev = i > 0 ? cols[i - 1] : cur;
      const next = i + 1 < hexes.length ? cols[i + 1] : cur;
      for (let bx = 0; bx < bandW; bx++) {
        const px = i * bandW + bx;
        let r = cur[0], g = cur[1], b = cur[2];
        // Suavizado sutil en el borde de transición entre zonas adyacentes de ropa/piel
        if (bx === 0 && i > 0 && i <= 4) {
          r = Math.round(cur[0] * 0.72 + prev[0] * 0.28);
          g = Math.round(cur[1] * 0.72 + prev[1] * 0.28);
          b = Math.round(cur[2] * 0.72 + prev[2] * 0.28);
        } else if (bx === bandW - 1 && i < 4) {
          r = Math.round(cur[0] * 0.72 + next[0] * 0.28);
          g = Math.round(cur[1] * 0.72 + next[1] * 0.28);
          b = Math.round(cur[2] * 0.72 + next[2] * 0.28);
        }
        data[px * 4] = r;
        data[px * 4 + 1] = g;
        data[px * 4 + 2] = b;
        data[px * 4 + 3] = 255;
      }
    }
    const tex = new THREE.DataTexture(data, width, 1, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;

    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.74,
      metalness: 0.05,
    });
    this.matPaletaCache.set(key, { mat, tex });
    return mat;
  }

  /** Material con la paleta de ropa (128x1, un texel por casilla, sin filtrar) de una combinación de colores. */
  private materialRopa(sexo: GeneroPersonaje, colores: string[], mono = "", uniforme?: OpcionesPersonaje): THREE.MeshStandardMaterial {
    const nombre = uniforme && (this.nombresEquipo.get(uniforme.equipoId) || uniforme.equipoId ||
      (this.nombresEquipo.size === 1 ? this.nombresEquipo.values().next().value : "Racing"));
    const key = `ropa|${sexo}|${mono}|${nombre}|${uniforme ? this.prenda : ""}|${uniforme?.color2}|${colores.join("")}`;
    const hit = this.matPaletaCache.get(key);
    if (hit) return hit.mat;
    const ancho = this.recursos!.anchoPaleta;
    const data = new Uint8Array(ancho * 4);
    colores.forEach((hex, i) => {
      const n = parseInt(hex.slice(1), 16); // sRGB tal cual: la textura es de color
      data.set([(n >> 16) & 255, (n >> 8) & 255, n & 255, 255], i * 4);
    });
    const tex = new THREE.DataTexture(data, ancho, 1, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72, metalness: 0.08 });
    if (mono) decorarMono(mat, mono);
    if (uniforme && this.prenda) {
      if (!this.camisetas.has(nombre)) this.camisetas.set(nombre, insignias(nombre));
      decorarEquipo(mat, this.prenda, this.camisetas.get(nombre), uniforme.color, uniforme.color2 ?? "#ffffff");
    }
    this.matPaletaCache.set(key, { mat, tex });
    return mat;
  }

  private geoAccesorio(key: string, build: () => THREE.BufferGeometry): THREE.BufferGeometry {
    let g = this.geoAccesorioCache.get(key);
    if (!g) {
      g = build();
      this.geoAccesorioCache.set(key, g);
    }
    return g;
  }

  /** Cuelga los accesorios del rol de los huesos del esqueleto modular (el pelo y la barba ya van en la cabeza). */
  private equiparAccesorios(raizGlb: THREE.Object3D, o: OpcionesPersonaje, pal: PaletaCuerpo) {
    const rec = this.recursos;
    if (!rec) return;

    const head = raizGlb.getObjectByName(HUESO_CABEZA);
    const chest = raizGlb.getObjectByName(HUESO_PECHO);
    const handR = raizGlb.getObjectByName(HUESO_MANO_D);
    const rol: RolPersonaje = o.rol ?? "piloto";

    const addMesh = (padre: THREE.Object3D | undefined, geo: THREE.BufferGeometry, mat: THREE.Material, nombre: string) => {
      if (!padre) return null;
      const m = new THREE.Mesh(geo, mat);
      m.name = nombre;
      m.castShadow = this.sombras;
      m.receiveShadow = true;
      padre.add(m);
      return m;
    };
    // Con los gestos de Blender, el accesorio va en el puño con la postura de su clip de referencia
    const sitios = rec.ropa[o.genero === "mujer" ? "mujer" : "hombre"].accesorios;
    const enMano = (acc: string, geo: () => THREE.BufferGeometry, nombre: string) => {
      const s = sitios.get(acc);
      const m = s && addMesh(raizGlb.getObjectByName(s.hueso), this.geoAccesorio(nombre, geo), this.matVertexColor, nombre);
      if (!m) return false;
      m.matrixAutoUpdate = false;
      m.matrix.copy(s.matriz);
      return true;
    };

    // La cámara de TV la sujetan los clips de Blender; sin ellos, se fija el brazo a mano
    const sujetar = prepararManos(raizGlb, esCamarografo(o) && !sitios.size, !!objetoEnMano(o) || rol === "periodista");
    if (sujetar) this.brazosCamara.set(raizGlb, sujetar);

    const retrato = modeloRostro(rol, o.nombre);
    if (head && retrato) {
      const rostro = this.cacheRostros.crear(retrato);
      rostro.malla.castShadow = this.sombras;
      head.add(rostro.malla);
      this.retratos.set(raizGlb, { ...rostro, distancia: Infinity, cerca: false });
    } else {
      // Gorra de equipo (el pelo de la cabeza queda debajo)
      const llevaGorra = rol === "piloto" || rol === "fotografo" || rol === "comisario" || (rol === "aficionado" && (o.semilla ?? 0) % 3 !== 0);
      const tipoGafas: GafasJefe =
        o.gafas ?? (rol === "vip" ? "sol" : rol === "jefe" && (o.semilla ?? 0) % 3 === 0 ? "sol" : "ninguna");
      const claveCara = ["cara", rol, o.nombre, o.genero, o.semilla, o.piel, o.peloColor, o.pelo, o.barba, tipoGafas, pal.equipo, pal.equipo2].join("|");
      // Una sola llamada para la cara y todo lo que se mueve junto a la cabeza.
      const cabeza = this.geoAccesorio(claveCara, () => {
        const partes = [rostro(o, llevaGorra)];
        if (llevaGorra) partes.push(sinBoca(rol === "fotografo" ? geoGorra("#1d222b", "#d8ef4c") : geoGorra(pal.equipo, pal.equipo2)));
        if (rol === "ingeniero" || rol === "mecanico") partes.push(sinBoca(geoAuriculares(pal.equipo)));
        if (tipoGafas === "sol") partes.push(sinBoca(geoGafas()));
        if (tipoGafas === "vista") partes.push(sinBoca(geoGafasVista()));
        if (partes.length === 1) return partes[0];
        for (const g of partes) {
          const n = g.attributes.position.count;
          if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i));
          if (!g.attributes.parpado) g.setAttribute("parpado", new THREE.BufferAttribute(new Uint8Array(n), 1, true));
        }
        const unida = mergeGeometries(partes);
        partes.forEach(g => g.dispose());
        return unida;
      });
      const cara = addMesh(head, cabeza, this.matCara, "rostro");
      if (cara) this.caras.set(raizGlb, cara);
    }

    // Acreditación y cinta según oficio
    if (rol === "periodista" || rol === "vip" || rol === "fia" || rol === "aficionado" || rol === "jefe" || rol === "ingeniero") {
      const cCord = rol === "periodista" ? "#ffd84a" : rol === "fia" ? "#1c56b8" : rol === "aficionado" ? "#2fbf71" : pal.equipo2;
      const cTarj = rol === "periodista" ? "#ffffff" : rol === "fia" ? "#d8e6ff" : rol === "aficionado" ? "#ffffff" : "#ffd84a";
      addMesh(chest, this.geoAccesorio(`pase|${cCord}|${cTarj}`, () => geoPase(cCord, cTarj)), this.matVertexColor, "acc_pase");
    }

    // Cámara réflex para fotógrafo
    if (rol === "fotografo") {
      if (enMano("camara_foto", geoCamaraFoto, "acc_camara_foto")) {
        // Destello del flash al disparar (clip foto_disparar), delante de la ventana del flash
        const flash = new THREE.Sprite(materialFlash());
        flash.name = "flash";
        flash.position.set(0, 0.112, 0.06);
        flash.visible = false;
        raizGlb.getObjectByName("acc_camara_foto")?.add(flash);
        this.flashes.set(raizGlb, flash);
      } else addMesh(chest, this.geoAccesorio("camara", () => geoCamara()), this.matVertexColor, "acc_camara");
    }

    // Periodista: la mitad lleva micrófono y la otra mitad, cámara de TV al hombro
    if (rol === "periodista") {
      if (esCamarografo(o)) addMesh(chest, this.geoAccesorio("camara_tv", () => geoCamaraTv()), this.matVertexColor, "acc_camara_tv");
      else if (enMano("micro", () => geoMicroMano(["#e3261c", "#1f6fd1", "#f2b705", "#13a36b"][(o.semilla ?? 0) % 4]), `acc_micro_${(o.semilla ?? 0) % 4}`)) {
        const malla = raizGlb.getObjectByName(`acc_micro_${(o.semilla ?? 0) % 4}`);
        if (malla?.parent) this.micros.set(raizGlb, { malla, base: malla.matrix.clone() });
      } else {
        addMesh(handR, this.geoAccesorio("micro", () => geoMicrofono()), this.matVertexColor, "acc_micro");
      }
    }

    // P4: móvil, café, tableta o carpeta en la mano según el rol
    const obj = objetoEnMano(o);
    if (obj && !(obj === "movil" && enMano("movil", geoMovilMano, "acc_movil"))) {
      addMesh(handR, this.geoAccesorio(`mano|${obj}`, () => geoObjetoMano(obj)), this.matVertexColor, `acc_${obj}`);
    }
  }

  /** Cada accesorio se ve solo con los clips que lo sujetan; con el paraguas abierto, la mano ya está ocupada. */
  private muestraEnMano(p: PersonajeInstancia) {
    const clip = p.clip ?? p.estado;
    for (const m of (p.modelo.userData.enMano ?? []) as THREE.Mesh[]) m.visible = (m.userData.clips as RegExp).test(clip);
    if (p.paraguas) p.paraguas.visible = p.llevaParaguas && clip.startsWith("paraguas");
  }

  /** Accesorios de los personajes v2: en la mano o en el pecho, según el oficio. Cada uno dice con qué clips se ve. */
  private equiparV2(modelo: THREE.Object3D, o: OpcionesPersonaje, pal: PaletaCuerpo) {
    const sitios = this.recursosV2!.accesorios[o.genero === "mujer" ? "mujer" : "hombre"], rol = o.rol ?? "piloto";
    const pon = (acc: AccesorioV2, geo: () => THREE.BufferGeometry, clave: string, clips: RegExp) => {
      const s = sitios.get(acc), hueso = s && modelo.getObjectByName(s.hueso);
      if (!s || !hueso) return null;
      const m = new THREE.Mesh(this.geoAccesorio(clave, geo), this.matVertexColor);
      m.name = clave;
      m.castShadow = this.sombras;
      m.matrixAutoUpdate = false;
      m.matrix.copy(s.matriz);
      m.userData.clips = clips;
      hueso.add(m);
      (modelo.userData.enMano ??= []).push(m);
      return m;
    };
    if (rol === "periodista" && esCamarografo(o)) pon("camara_tv", geoCamaraTv, "camara_tv", /^camara_tv/);
    else if (rol === "periodista") {
      const k = (o.semilla ?? 0) % 4, malla = pon("micro", () => geoMicroMano(["#e3261c", "#1f6fd1", "#f2b705", "#13a36b"][k]), `acc_micro_${k}`, /^micro/);
      if (malla) this.micros.set(modelo, { malla, base: malla.matrix.clone() });
    } else if (rol === "fotografo") {
      const camara = pon("camara_foto", geoCamaraFoto, "acc_camara_foto", /^foto/);
      if (camara) {
        const flash = new THREE.Sprite(materialFlash());
        flash.name = "flash";
        flash.position.set(0, 0.112, 0.06);
        flash.visible = false;
        camara.add(flash);
        this.flashes.set(modelo, flash);
      }
    }
    if (rol === "mecanico") pon("pistola", geoPistola, "acc_pistola", /^agachado/);
    const obj = objetoEnMano(o);
    if (obj === "movil") pon("movil", geoMovilMano, "acc_movil", /movil/);
    else if (obj === "tableta" || obj === "carpeta") pon("plano", () => geoObjetoMano(obj), `mano|${obj}`, /^(parado|andar|escuchar|hablar$)/);
    if (rol === "periodista" || rol === "vip" || rol === "fia" || rol === "aficionado" || rol === "fotografo") {
      const cordon = rol === "periodista" || rol === "fotografo" ? "#ffd84a" : rol === "fia" ? "#1c56b8" : rol === "aficionado" ? "#2fbf71" : pal.equipo2;
      pon("pase", () => geoPase(cordon, "#ffffff"), `pase|${cordon}|#ffffff`, /./);
    }
  }

  /** El equipo que lleva escrito en la ropa. En las salas los figurantes no traen equipo: son del tuyo si visten tu color. */
  private nombreEnRopa(o: OpcionesPersonaje): string | undefined {
    return this.nombresEquipo.get(o.equipoId ?? (o.color === this.avatarOpts.color ? this.avatarOpts.equipoId ?? "" : ""));
  }

  /** Construye el modelo 3D (MPFB2 v2 con LOD HI/LO, Quaternius CC0 o respaldo procedural) y sus acciones. */
  private construirModelo(o: OpcionesPersonaje, lodDeseado?: LodPersonajeV2): {
    modelo: THREE.Object3D;
    mixer: THREE.AnimationMixer;
    acciones: Partial<Record<AnimacionPersonaje, THREE.AnimationAction>>;
    usaGlb: boolean;
    lodV2?: LodPersonajeV2;
  } {
    const pal = paletaParaRol(o);
    const escComp = o.complexion ? ESCALA_COMPLEXION[o.complexion] : null;

    if (this.recursosV2) {
      const lod: LodPersonajeV2 = lodDeseado ?? (this.calidadBaja || (this.multitud && !o.esJugador) ? "lo" : "hi");
      const { modelo, mixer, acciones } = construirPersonajeV2(o, lod, this.recursosV2, this.sombras, this.nombreEnRopa(o), this.prenda);
      if (escComp && (o.genero === "mujer" || !constitucionDe(o.nombre))) modelo.scale.multiply(new THREE.Vector3(...escComp));
      this.equiparV2(modelo, o, pal);
      return { modelo, mixer, acciones: acciones as Partial<Record<AnimacionPersonaje, THREE.AnimationAction>>, usaGlb: true, lodV2: lod };
    }

    if (this.recursos) {
      const aspecto = o.nombre ? { ...o, semilla: o.rol === "periodista" ? o.semilla : hashNombre(o.nombre) }
        : o.rol === "jefe" || o.esJugador ? o : { ...o, peloColor: undefined };
      const tono = modeloRostro(o.rol ?? "piloto", o.nombre)?.ficha?.tono;
      if (tono) aspecto.piel = tono;
      const a = atuendoDelDia(aspecto, this.prenda);
      const ropa = this.recursos.ropa[a.sexo];
      const clon = cloneSkinned(ropa.escena);
      const mallas = new Map<string, THREE.SkinnedMesh>();
      clon.traverse((obj: any) => { if (obj.isSkinnedMesh) mallas.set(obj.name, obj); });
      const cuerpo = mallas.get(a.piezas[1])!;
      for (const m of mallas.values()) if (m !== cuerpo) m.removeFromParent();
      const perfil = perfilCuerpo(aspecto);
      const vestir = (traje = atuendoDelDia(aspecto, this.prenda)) => {
        const prendas = traje.piezas.slice(1);
        const clave = `${a.sexo}|${perfil}|${prendas.join("|")}`;
        let geo = geoFundidas.get(clave);
        if (!geo) {
          const piezas = prendas.map(n => ropa.mallas.get(n)!);
          geo = mergeGeometries(piezas);
          const tela = new Uint8Array(geo.attributes.position.count);
          const uv = piezas[0].attributes.uv;
          for (let i = 0; i < uv.count; i++) {
            const casilla = ropa.paleta[Math.floor(uv.getX(i) * this.recursos.anchoPaleta)];
            if (casilla && !casilla.material.startsWith("Skin")) tela[i] = 1;
          }
          geo.setAttribute("tela", new THREE.BufferAttribute(tela, 1));
          modelarCuerpo(geo, perfil);
          geo.computeBoundingSphere();
          geo.boundingSphere.radius *= 1.25;
          geoFundidas.set(clave, geo);
        }
        cuerpo.geometry = geo;
        const equipo = this.prenda && visteEquipo(o.rol);
        cuerpo.material = this.materialRopa(a.sexo, coloresPaleta(ropa.paleta, traje),
          !equipo && o.rol === "piloto" ? pal.equipo2 : "", equipo ? o : undefined);
      };
      vestir(a);
      if (visteEquipo(o.rol)) this.cambiarPrenda.set(clon, vestir);
      cuerpo.castShadow = this.sombras;
      cuerpo.receiveShadow = true;
      cuerpo.frustumCulled = true;
      const eSexo = a.sexo === "mujer" ? ESCALA_MUJER : 1;
      if (escComp) clon.scale.set(escComp[0] * eSexo, escComp[1] * eSexo, escComp[2] * eSexo);
      else clon.scale.setScalar(eSexo);
      this.equiparAccesorios(clon, {
        ...aspecto, genero: a.sexo, piel: a.colores.Skin, peloColor: a.colores["Head:Hair"],
      }, pal);

      const mixer = new THREE.AnimationMixer(clon);
      const acciones: Partial<Record<AnimacionPersonaje, THREE.AnimationAction>> = {};
      for (const [nombre, clip] of ropa.clips.entries()) {
        acciones[nombre] = mixer.clipAction(clip);
      }
      return { modelo: clon, mixer, acciones, usaGlb: true };
    }

    // Respaldo procedural síncrono
    const gorra = o.rol === "piloto" || o.rol === "mecanico" || o.rol === "comisario";
    const peloResp = o.pelo ?? "corto";
    const gafasResp: GafasJefe = o.gafas ?? (o.rol === "vip" ? "sol" : "ninguna");
    const barbaResp = !!o.barba;
    const key = `${pal.equipo}|${pal.equipo2}|${pal.piel}|${pal.pantalon}|${pal.mangaBaja}|${pal.cejas}|${gorra ? 1 : 0}|${peloResp}|${gafasResp}|${barbaResp ? 1 : 0}`;
    let geo = this.geoRespaldoCache.get(key);
    if (!geo) {
      geo = construirGeometriaRespaldo(pal, gorra, peloResp, gafasResp, barbaResp);
      this.geoRespaldoCache.set(key, geo);
    }
    const huesos = crearHuesosRespaldo();
    const mesh = new THREE.SkinnedMesh(geo, this.matVertexColor);
    if (escComp) mesh.scale.set(escComp[0], escComp[1], escComp[2]);
    mesh.castShadow = this.sombras;
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;
    mesh.add(huesos[B_RAIZ]);
    mesh.bind(new THREE.Skeleton(huesos));
    const mixer = new THREE.AnimationMixer(mesh);
    const acciones: Partial<Record<AnimacionPersonaje, THREE.AnimationAction>> = {
      parado: mixer.clipAction(this.clipsRespaldo.parado),
      andar: mixer.clipAction(this.clipsRespaldo.andar),
    };
    return { modelo: mesh, mixer, acciones, usaGlb: false };
  }

  /** Sustituye el respaldo procedural (o cambia de LOD HI/LO en v2) sin perder posición ni estado. */
  private actualizarAModeloReal(p: PersonajeInstancia, lodForzado?: LodPersonajeV2) {
    if (!lodForzado && p.usaGlb && (!this.recursosV2 || p.lodV2)) return;
    if (!this.recursosV2 && !this.recursos) return;
    const prevClip = p.clip ?? (p.fijo ? p.animDestino : p.estado);
    const prevAcc = p.acciones[prevClip];
    const prevTime = prevAcc ? prevAcc.time : this.rng() * 2.0;
    p.mixer.stopAllAction();
    p.grupo.remove(p.modelo);
    const lodIni = lodForzado ?? (this.calidadBaja || (this.multitud && !p.esJugador) ? "lo" : (p.fijo || p.esJugador ? "hi" : "lo"));
    const { modelo, mixer, acciones, usaGlb, lodV2 } = this.construirModelo(p.opciones, lodIni);
    if (!p.esJugador) p.grupo.scale.set(...escalaPersonaje(p.opciones, p.id, !!lodV2));
    p.grupo.add(modelo);
    p.modelo = modelo;
    p.mixer = mixer;
    p.acciones = acciones;
    p.usaGlb = usaGlb;
    p.lodV2 = lodV2;
    p.clip = undefined;
    this.recolgarParaguas(p);
    const animObjetivo = p.fijo ? p.animDestino : p.estado;
    const accion = p.acciones[prevClip] ?? p.acciones[animObjetivo] ?? p.acciones.parado;
    if (accion) {
      p.estado = animObjetivo;
      accion.reset().setEffectiveWeight(1).play();
      p.mixer.update(prevTime);
    }
  }

  private crearInstancia(id: number, o: OpcionesPersonaje, inicio: Punto2D): PersonajeInstancia {
    const rol: RolPersonaje = o.rol ?? "piloto";
    const optsCompletas: OpcionesPersonaje = {
      ...o,
      rol,
      // los pilotos de la parrilla son todos hombres; en el resto de oficios se reparte
      genero: o.genero ?? (id % 3 === 1 && !o.esJugador && rol !== "piloto" ? "mujer" : "hombre"),
      piel: o.piel ?? PIELES[id % PIELES.length],
      pantalon: o.pantalon ?? PANTALONES[id % PANTALONES.length],
      peloColor: o.peloColor ?? COLORES_PELO[id % COLORES_PELO.length],
      pelo: o.pelo ?? (o.genero === "mujer" || (id % 3 === 1 && !o.esJugador && rol !== "piloto") ? "largo" : id % 2 === 0 ? "corto" : "rapado"),
      barba: o.barba ?? (id % 5 === 0 && !o.esJugador),
      semilla: o.semilla ?? id,
    };

    const grupo = new THREE.Group();
    grupo.name = optsCompletas.esJugador ? "avatar_jugador" : `npc_${id}_${rol}`;
    grupo.position.set(inicio.x, 0, inicio.z);

    // lodV2 dice si es de los nuevos: sin él no cambian de detalle, ni gesticulan con la cara, ni esconden lo de las manos
    const { modelo, mixer, acciones, usaGlb, lodV2 } = this.construirModelo(optsCompletas);
    if (!optsCompletas.esJugador) grupo.scale.set(...escalaPersonaje(optsCompletas, id, !!lodV2));
    grupo.add(modelo);

    if (optsCompletas.esJugador) {
      this.marcasExtra = crearMarcaJugador(optsCompletas.color);
      grupo.add(this.marcasExtra);
    }

    const parado = acciones.parado;
    if (parado) {
      parado.play();
      mixer.update(this.rng() * 2.4);
    }

    return {
      id,
      esJugador: !!optsCompletas.esJugador,
      rol,
      equipoId: optsCompletas.equipoId,
      opciones: optsCompletas,
      grupo,
      pos: { x: inicio.x, z: inicio.z },
      posY: 0,
      yaw: this.rng() * Math.PI * 2,
      camino: [],
      velocidad: optsCompletas.esJugador ? VEL_AVATAR : 1.28 + this.rng() * .52,
      espera: optsCompletas.esJugador ? 0 : this.rng() * 2.2,
      estado: "parado",
      rutinaEstado: "quedarse",
      animDestino: "parado",
      saludoRestante: 0,
      llevaParaguas: false,
      mixer,
      acciones,
      acumDt: 0,
      visible: true,
      modelo,
      usaGlb,
      lodV2,
    };
  }

  /** Crea una fila de muestra con los 9 roles del paddock (para inspección visual del Bloque 2). */
  crearMuestraRoles(
    colorEquipo: string,
    color2: string,
    centro: Punto2D = { x: 0, z: 0 },
  ): PersonajeInstancia[] {
    const out: PersonajeInstancia[] = [];
    const esp = 2.1;
    const x0 = centro.x - ((TODOS_LOS_ROLES.length - 1) * esp) / 2;
    TODOS_LOS_ROLES.forEach((rol, i) => {
      const inst = this.crearInstancia(
        100 + i,
        {
          color: colorEquipo,
          color2,
          rol,
          genero: i % 3 === 1 ? "mujer" : "hombre",
          piel: PIELES[i % PIELES.length],
          peloColor: COLORES_PELO[i % COLORES_PELO.length],
          barba: rol === "jefe" || rol === "comisario",
          semilla: i,
        },
        { x: x0 + i * esp, z: centro.z },
      );
      inst.yaw = 0; // mirando hacia +Z (cámara)
      inst.grupo.rotation.y = 0;
      inst.espera = 99999; // quietos en la muestra
      this.todos.push(inst);
      this.raiz.add(inst.grupo);
      out.push(inst);
    });
    this.activos = this.todos.length;
    return out;
  }

  /** Sustituye el aspecto y modelo 3D del avatar del jugador (p. ej. al cambiar de jefe de equipo). */
  actualizarAvatar(nuevasOpts: Partial<OpcionesPersonaje>) {
    const p = this.avatar;
    const combinadas: OpcionesPersonaje = {
      ...p.opciones,
      ...nuevasOpts,
      esJugador: true,
      rol: nuevasOpts.rol ?? p.opciones.rol ?? "jefe",
    };
    p.opciones = combinadas;
    p.mixer.stopAllAction();
    p.grupo.remove(p.modelo);
    const { modelo, mixer, acciones, usaGlb } = this.construirModelo(combinadas);
    p.grupo.add(modelo);
    p.modelo = modelo;
    p.mixer = mixer;
    p.acciones = acciones;
    p.usaGlb = usaGlb;

    const accion = p.acciones[p.estado] ?? p.acciones.parado;
    if (accion) {
      accion.reset().setEffectiveWeight(1).play();
      p.mixer.update(0.01);
    }
  }

  /** Crea una fila de muestra con varios jefes distintos (Bloque 9) para inspección visual. */
  crearMuestraJefes(
    jefes: { nombre: string; color: string; color2?: string; ficha: FichaVisualJefe }[],
    centro: Punto2D = { x: 0, z: 0 },
  ): PersonajeInstancia[] {
    const out: PersonajeInstancia[] = [];
    const esp = 1.85;
    const x0 = centro.x - ((jefes.length - 1) * esp) / 2;
    jefes.forEach((j, i) => {
      const inst = this.crearInstancia(
        300 + i,
        opcionesDeJefe(j.ficha, j.color, j.color2 ?? "#f4f4f4", { semilla: 300 + i }),
        { x: x0 + i * esp, z: centro.z },
      );
      inst.yaw = 0;
      inst.grupo.rotation.y = 0;
      inst.espera = 99999;
      this.todos.push(inst);
      this.raiz.add(inst.grupo);
      out.push(inst);
    });
    this.activos = this.todos.length;
    return out;
  }

  /**
   * Mueve directamente al avatar (modo a pie / GTA) respetando la rejilla navegable (NAV / A*).
   * Aplica deslizamiento por paredes si una componente está bloqueada y actualiza animación y orientación.
   */
  moverAvatarDirecto(dirX: number, dirZ: number, dt: number, intensidad = 1): boolean {
    const p = this.avatar;
    const len = Math.hypot(dirX, dirZ);
    if (len < 0.05 || intensidad < 0.05) {
      if (p.camino.length === 0) this.fijarEstadoMovimiento(p, false);
      return false;
    }

    const nxDir = dirX / len;
    const nzDir = dirZ / len;
    const mag = Math.min(1, Math.max(0, intensidad));
    const vel = mag >= UMBRAL_CORRER
      ? Math.max(p.velocidad, VEL_AVATAR_CORRER)
      : p.velocidad * (0.4 + 0.6 * (mag / UMBRAL_CORRER));
    const anterior = p.velActual ?? 0;
    const rapidez = anterior + (vel - anterior) * (1 - Math.exp(-dt * 13));
    const paso = rapidez * Math.min(.1, Math.max(0, dt));
    const inicioX = p.pos.x, inicioZ = p.pos.z;

    // Al usar control directo se cancela el camino A* previo
    p.camino = [];

    const cx = p.pos.x + nxDir * paso;
    const cz = p.pos.z + nzDir * paso;
    let movio = false;
    if (esTransitable(this.rejilla, cx, cz)) {
      p.pos.x = cx;
      p.pos.z = cz;
      movio = true;
    } else {
      // Deslizamiento suave contra paredes o muebles
      if (Math.abs(nxDir) > 0.05 && esTransitable(this.rejilla, cx, p.pos.z)) {
        p.pos.x = cx;
        movio = true;
      }
      if (Math.abs(nzDir) > 0.05 && esTransitable(this.rejilla, p.pos.x, cz)) {
        p.pos.z = cz;
        movio = true;
      }
    }

    const targetYaw = Math.atan2(nxDir, nzDir);
    if (reducedMotion()) {
      p.yaw = targetYaw;
    } else {
      let diff = targetYaw - p.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      p.yaw += diff * Math.min(1, dt * 14);
    }

    p.grupo.position.set(p.pos.x, p.posY ?? 0, p.pos.z);
    p.grupo.rotation.y = p.yaw;
    p.velActual = Math.hypot(p.pos.x - inicioX, p.pos.z - inicioZ) / Math.max(dt,.001);
    this.movDirectoFrame = movio;
    this.fijarEstadoMovimiento(p, movio);
    return movio;
  }

  /** Cambia la animación activa de un personaje concreto (con transición suave crossFadeTo). */
  reproducirAnimacion(p: PersonajeInstancia, anim: AnimacionPersonaje, escalaTiempo = 1) {
    // Trabajar en el coche solo tiene sentido en un puesto fijo del garaje: por el paddock sería hacerlo en el aire
    if (p.lodV2 && !p.fijo && p.rol === "mecanico" && (anim === "mecanico" || anim === "agachado")) anim = "parado";
    if (!p.acciones[anim]) anim = "parado";
    // Variante con gestos: paraguas, cámaras, micro, brazos cruzados, gesticular al hablar…
    const real = p.usaGlb ? varianteClip(anim, this.contextoGesto(p), (c) => !!p.acciones[c]) as AnimacionPersonaje | ClipGesto : anim;
    const next = p.acciones[real] ?? p.acciones[anim];
    if (!next) return;
    if ((p.clip ?? p.estado) === real && next.isRunning()) {
      // P1: el paso de la animación sigue a la velocidad real (sin patinar al acelerar o frenar)
      if (Math.abs(next.getEffectiveTimeScale() - escalaTiempo) > 0.02) next.setEffectiveTimeScale(escalaTiempo);
      p.estado = anim;
      return;
    }
    const prev = p.acciones[p.clip ?? p.estado];
    next.reset().setEffectiveTimeScale(escalaTiempo).setEffectiveWeight(1).play();
    if (prev && prev !== next) {
      const paso = (a: string) => a === "andar" || a === "andar_formal" || a === "trotar";
      // Mantener el pie de apoyo cuando la marcha pasa a trote.
      if (paso(p.estado) && paso(anim)) next.time = prev.time / prev.getClip().duration * next.getClip().duration;
      if (reducedMotion()) prev.stop();
      else {
        // El apoyo debe acompañar la aceleración desde el primer paso.
        const duracion = paso(anim) ? (paso(p.estado) ? .14 : .18) : paso(p.estado) ? .22 : .32;
        prev.crossFadeTo(next, duracion, false);
      }
    }
    p.estado = anim;
    p.clip = real;
  }

  /** Fija la emoción facial y texto de diálogo de un NPC (personajes v2 HI: parpadeo, visemas y expresiones). */
  setExpresionNpc(id: number, emocion: EmocionFacialV2 = "neutra", texto?: string) {
    const p = this.todos.find((x) => x.id === id);
    if (!p) return;
    p.emocionV2 = emocion;
    p.textoHablaV2 = texto;
  }

  /** Se conserva el esqueleto, la fase de marcha y la postura de cada personaje. */
  fijarPrenda(prenda: PrendaEquipo) {
    if (this.prenda === prenda) return;
    this.prenda = prenda;
    for (const p of this.todos) {
      this.cambiarPrenda.get(p.modelo)?.();
      p.modelo.userData?.actualizaPrendaV2?.(prenda);
    }
  }

  /** Ajusta cuántos personajes (avatar incluido) están activos en escena (entre 1 y 40). */
  fijarCantidad(n: number) {
    const objetivo = Math.max(1, Math.min(40, Math.round(n)));
    while (this.todos.length < objetivo) {
      const idx = this.todos.length;
      const pal = this.paletas[(idx - 1) % this.paletas.length];
      const p = puntoAleatorioTransitable(this.rejilla, this.rng, 6) ?? { x: (this.rng() - 0.5) * 40, z: (this.rng() - 0.5) * 20 };
      const inst = this.crearInstancia(idx, {
        ...pal,
        color: pal.color,
        color2: pal.color2,
        rol: pal.rol,
        equipoId: pal.equipoId,
      }, p);
      this.todos.push(inst);
      this.raiz.add(inst.grupo);
    }
    this.activos = objetivo;
    for (let i = 0; i < this.todos.length; i++) {
      this.todos[i].grupo.visible = i < objetivo;
    }
    if (this.agenda) this.fijarAgenda(this.agenda);
  }

  private actualizarParaguas(p: PersonajeInstancia, activo: boolean) {
    // El cámara de TV lleva las dos manos en la cámara (y la funda de lluvia): sin paraguas
    if (p.rol === "periodista" && esCamarografo(p.opciones)) activo = false;
    p.llevaParaguas = activo;
    const sitio = p.lodV2 ? this.recursosV2?.accesorios[p.opciones.genero === "mujer" ? "mujer" : "hombre"].get("paraguas") : p.usaGlb ? this.recursos?.ropa[p.opciones.genero === "mujer" ? "mujer" : "hombre"].accesorios.get("paraguas") : undefined;
    const mano = sitio && p.modelo.getObjectByName(sitio.hueso);
    if (activo && !p.paraguas && mano) {
      // Con los gestos de Blender: paraguas de golf del equipo en el puño izquierdo (clips paraguas_*)
      const c1 = p.opciones.color || "#22304a";
      const c2 = p.opciones.color2 && p.opciones.color2.toLowerCase() !== c1.toLowerCase() ? p.opciones.color2 : "#f2f2f0";
      const m = new THREE.Mesh(this.geoAccesorio(`paraguas_mano|${c1}|${c2}`, () => geoParaguasMano(c1, c2)), this.matParaguas);
      m.name = "acc_paraguas";
      m.castShadow = this.sombras;
      m.matrixAutoUpdate = false;
      m.matrix.copy(sitio.matriz);
      mano.add(m);
      p.paraguas = m;
    } else if (activo && !p.paraguas) {
      const col = p.opciones.color || "#22304a";
      const geo = this.geoAccesorio(`paraguas|${col}`, () => geoParaguas(col));
      const m = new THREE.Mesh(geo, this.matVertexColor);
      m.name = "acc_paraguas";
      m.castShadow = this.sombras;
      p.grupo.add(m);
      p.paraguas = m;
    }
    if (p.paraguas) p.paraguas.visible = activo;
  }

  /** El paraguas cuelga de la mano del modelo: al cambiar de modelo se vuelve a poner en el nuevo. */
  private recolgarParaguas(p: PersonajeInstancia) {
    if (!p.paraguas) return;
    p.paraguas.removeFromParent();
    p.paraguas = undefined;
    if (p.llevaParaguas) this.actualizarParaguas(p, true);
  }

  /** Lo que la persona lleva o hace para elegir el clip (gestos.ts). */
  private contextoGesto(p: PersonajeInstancia) {
    const o = p.opciones;
    const periodista = p.rol === "periodista";
    return {
      rol: p.rol,
      semilla: (o.semilla ?? p.id) + p.id * 7,
      tiempo: this.tiempo,
      paraguas: p.llevaParaguas && !!p.paraguas?.parent,
      micro: periodista && !esCamarografo(o),
      camarografo: periodista && esCamarografo(o),
      objeto: objetoEnMano(o),
      // el avatar no: lo llevas tú, y se ponía a celebrar solo
      animo: this.animo && !p.fijo && !p.esJugador && p.equipoId === this.animo.equipoId ? this.animo.tono : undefined,
      // El periodista también tiende el micro cuando escucha en un corrillo
      // y en las escenas fijas (zona mixta), donde siempre hay alguien delante
      charlando: !!p.charlando || (periodista && (!!p.corrillo || (!!p.fijo && p.animDestino === "hablar"))),
    };
  }

  /** Asigna el planificador de rutinas del momento del fin de semana (Bloque 6). */
  fijarAgenda(agenda: PlanificadorAgenda | null) {
    const primeraVisita = !this.agenda;
    this.agenda = agenda;
    const npcs = this.todos.slice(1, this.activos);
    if (!agenda) {
      for (const p of this.todos) this.actualizarParaguas(p, false);
      return;
    }
    agenda.prepararCorrillos(npcs.map((p) => ({ id: p.id, rol: p.rol, equipoId: p.equipoId })));
    this.actualizarParaguas(this.avatar, agenda.ctx.lluvia);
    for (const p of npcs) {
      if (p.opciones.acompana) continue;
      // Empezar con personal ya en el paseo de servicio, repartido entre
      // los dos sentidos. Desde aquí sigue su ruta normal al destino del día.
      if (primeraVisita && p.id <= 10 && !p.fijo) {
        const x = (p.id % 2 ? 1 : -1) * (2.6 + Math.floor((p.id-1)/2) * 3.7);
        const z = p.id % 2 ? -15.3 : -21.2;
        if (esTransitable(this.rejilla, x, z)) {
          p.pos.x = x; p.pos.z = z;
        }
      }
      const dest = agenda.siguienteDestino(p.id, p.rol, p.equipoId);
      this.aplicarDestino(p, dest, true);
    }
  }

  private proximoPaseo = 0;
  private rngPaseo = mulberry32(7331);
  /**
   * 40 personas en 250 × 120 m dejan casi vacío lo que tienes delante. A los figurantes que están lejos y fuera de
   * cámara se les trae, uno cada segundo, a cruzar por tu zona: aparecen también fuera de cámara y luego siguen su rutina.
   */
  private traePaseantes(step: number, frustum: THREE.Frustum) {
    this.proximoPaseo -= step;
    if (this.proximoPaseo > 0 || !this.agenda) return;
    this.proximoPaseo = 1;
    const av = this.avatar.pos, lejos: PersonajeInstancia[] = [];
    let cerca = 0;
    for (let i = 1; i < this.activos; i++) {
      const p = this.todos[i], d = Math.hypot(p.pos.x - av.x, p.pos.z - av.z);
      if (d < 26) { cerca++; continue; }
      if (d < 45 || p.visible || p.fijo || p.asiento || p.corrillo || p.charlando || p.persigue || p.opciones.nombre || p.opciones.acompana) continue;
      if (p.rol === "jefe" || p.rol === "piloto" || p.rol === "mecanico") continue;
      lejos.push(p);
    }
    if (cerca >= 9 || !lejos.length) return;
    const p = lejos[Math.floor(this.rngPaseo() * lejos.length) % lejos.length];
    for (let k = 0; k < 6; k++) {
      const a = this.rngPaseo() * Math.PI * 2, r = 17 + this.rngPaseo() * 12;
      const x = av.x + Math.cos(a) * r, z = av.z + Math.sin(a) * r;
      if (!esTransitable(this.rejilla, x, z)) continue;
      this.tmpSphere.center.set(x, 0.95, z);
      if (frustum.intersectsSphere(this.tmpSphere)) continue;
      const b = a + Math.PI + (this.rngPaseo() - 0.5) * 1.5, r2 = 10 + this.rngPaseo() * 14;
      const pos = { x: av.x + Math.cos(b) * r2, z: av.z + Math.sin(b) * r2 };
      if (!esTransitable(this.rejilla, pos.x, pos.z)) continue;
      p.pos.x = x; p.pos.z = z;
      this.aplicarDestino(p, { estado: "ir_a", pos, animacion: "parado", duracion: 1.5 + this.rngPaseo() * 4, zona: "paseo", llevaParaguas: this.agenda.ctx.lluvia });
      return;
    }
  }

  /**
   * Pone en marcha a un NPC hacia un destino de la agenda. Con `inicial`, si no hay camino lo deja ya en el destino.
   * P4: si el destino tiene asiento, el último tramo va hasta él; sin camino, no se sienta en el suelo.
   */
  private aplicarDestino(p: PersonajeInstancia, dest: import("./agenda").DestinoAgenda, inicial = false) {
    p.rutinaEstado = dest.estado;
    p.animDestino = dest.animacion;
    p.mirarA = dest.mirarA;
    p.asiento = dest.asiento;
    p.buscoCharla = false;
    p.espera = dest.duracion;
    this.actualizarParaguas(p, dest.llevaParaguas);
    p.camino = buscarCamino(this.rejilla, p.pos, dest.pos);
    if (!p.camino.length && inicial && esTransitable(this.rejilla, dest.pos.x, dest.pos.z)) {
      p.pos.x = dest.pos.x;
      p.pos.z = dest.pos.z;
    }
    if (p.asiento) {
      if (p.camino.length) p.camino.push({ x: p.asiento.x, z: p.asiento.z });
      else p.asiento = undefined;
    }
    if (!p.camino.length) {
      if (!inicial) p.espera = 2.0;
      if (p.animDestino === "sentado" || p.animDestino === "sentado_hablar") p.animDestino = "parado";
    }
  }

  /** Activa o desactiva la proyección de sombras en todos los personajes (q0 sin sombras). */
  fijarSombras(on: boolean) {
    this.sombras = on;
    for (const p of this.todos) {
      p.sombraActiva = on;
      p.grupo.traverse((o: any) => { if (o.isMesh || o.isSkinnedMesh) o.castShadow = on; });
    }
  }

  private actualizarSombraPersonaje(p: PersonajeInstancia, on: boolean) {
    if (p.sombraActiva === on) return;
    p.sombraActiva = on;
    p.grupo.traverse((o: any) => { if (o.isMesh || o.isSkinnedMesh) o.castShadow = on; });
  }

  /** Sitúa al avatar en un punto concreto (p. ej. al cruzar una puerta) y limpia su camino. */
  situarAvatar(pos: Punto2D, yaw?: number) {
    this.avatar.pos.x = pos.x;
    this.avatar.pos.z = pos.z;
    this.avatar.posY = 0;
    this.avatar.camino = [];
    if (yaw !== undefined) this.avatar.yaw = yaw;
    this.avatar.grupo.position.set(pos.x, 0, pos.z);
    this.avatar.grupo.rotation.y = this.avatar.yaw;
    this.fijarEstadoMovimiento(this.avatar, false);
  }

  /** Coloca NPCs en anclas SITIO_* fijas de un interior (sentados, trabajando, hablando, etc.). */
  colocarEnSitios(
    sitios: {
      x: number;
      y: number;
      z: number;
      yaw: number;
      rol: RolPersonaje;
      animacion: AnimacionPersonaje;
      color: string;
      color2?: string;
      genero?: GeneroPersonaje;
      alturaAsiento?: number;
      /** Aspecto concreto (piloto o jefe con nombre): manda sobre el de figurante. */
      opciones?: Partial<OpcionesPersonaje>;
    }[],
  ) {
    // Limpiar NPCs anteriores (conservando solo el avatar en índice 0)
    for (let i = 1; i < this.todos.length; i++) {
      this.todos[i].mixer.stopAllAction();
      this.raiz.remove(this.todos[i].grupo);
    }
    this.todos.length = 1;
    this.multitud = sitios.length > 18;

    sitios.forEach((s, idx) => {
      const id = idx + 1;
      const inst = this.crearInstancia(
        id,
        {
          color: s.color,
          color2: s.color2,
          rol: s.rol,
          // pilotos y jefes de la parrilla: siempre hombres (no dependen del reparto de figurantes)
          genero: s.rol === "piloto" || s.rol === "jefe" ? "hombre" : s.genero,
          semilla: id * 17,
          ...s.opciones,
        },
        { x: s.x, z: s.z },
      );
      inst.posY = s.y;
      inst.alturaAsiento = s.alturaAsiento;
      inst.yaw = s.yaw;
      inst.fijo = true;
      inst.animDestino = s.animacion;
      inst.espera = 999999;
      inst.grupo.position.set(s.x, s.y, s.z);
      inst.grupo.rotation.y = s.yaw;
      // Los puestos ya están ocupados al abrir la sala. Evitar que durante
      // el primer fundido aparezca una persona de pie dentro del respaldo.
      if (inst.usaGlb && inst.acciones[s.animacion]) {
        inst.mixer.stopAllAction();
        inst.estado = s.animacion;
        const accion = inst.acciones[s.animacion].reset().play();
        inst.mixer.update((id * .618 % 1) * accion.getClip().duration);
      } else this.reproducirAnimacion(inst, s.animacion, 1);
      this.todos.push(inst);
      this.raiz.add(inst.grupo);
    });
    this.activos = this.todos.length;
  }

  /** Deja un NPC fijo en un punto (con altura y giro) haciendo una animación, como los de colocarEnSitios. */
  private fijarEn(p: PersonajeInstancia, f: { x: number; y: number; z: number; yaw: number; animacion: AnimacionPersonaje }) {
    p.camino = [];
    p.pos.x = f.x;
    p.pos.z = f.z;
    p.posY = f.y;
    p.yaw = f.yaw;
    p.fijo = true;
    p.animDestino = f.animacion;
    p.espera = 999999;
    p.grupo.position.set(f.x, f.y, f.z);
    p.grupo.rotation.y = f.yaw;
    this.reproducirAnimacion(p, f.animacion, 1);
  }

  /**
   * Lleva andando al NPC del sitio `indiceSitio` (el orden de colocarEnSitios) hasta `paso` por A* y lo deja fijo en
   * `final`. Si no hay camino, aparece directamente en `final`. Devuelve si va andando.
   */
  llevarNpc(
    indiceSitio: number,
    paso: Punto2D,
    final: { x: number; y: number; z: number; yaw: number; animacion: AnimacionPersonaje },
  ): boolean {
    const p = this.todos[indiceSitio + 1];
    if (!p || p.esJugador) return false;
    p.posY = 0;
    const camino = buscarCamino(this.rejilla, p.pos, paso);
    if (!camino.length) {
      this.fijarEn(p, final);
      return false;
    }
    p.fijo = false;
    p.saludoRestante = 0;
    p.camino = camino;
    p.alLlegar = final;
    p.velocidad = Math.max(p.velocidad, 1.6);
    return true;
  }

  /** Devuelve un NPC a un sitio fijo al momento (sin andar), p. ej. el premiado anterior a su silla. */
  devolverNpc(indiceSitio: number, sitio: { x: number; y: number; z: number; yaw: number; animacion: AnimacionPersonaje }) {
    const p = this.todos[indiceSitio + 1];
    if (!p || p.esJugador) return;
    p.alLlegar = undefined;
    this.fijarEn(p, sitio);
  }

  /** Si el NPC del sitio tiene ese clip (los antiguos no tienen los del podio). */
  tieneClip(indiceSitio: number, clip: AnimacionPersonaje): boolean {
    return !!this.todos[indiceSitio + 1]?.acciones[clip];
  }

  /** Expresión de la cara del NPC de un sitio y cuánto agacha la cabeza. */
  expresionDeSitio(indiceSitio: number, emocion: EmocionFacialV2, cabizbajo?: number) {
    const p = this.todos[indiceSitio + 1];
    if (p) { p.emocionV2 = emocion; p.cabizbajo = cabizbajo; }
  }

  private animo: { equipoId: string; tono: TonoPartida; emocion: EmocionFacialV2; cabizbajo: number } | null = null;
  /** Ánimo de la gente de un equipo: se nota en la cara y en lo que hace mientras espera. */
  fijarAnimo(equipoId: string, tono: TonoPartida) {
    this.animo = tono === "normal" ? null : { equipoId, tono, ...semblante(tono) };
  }

  /** El modelo del NPC de un sitio, para colgarle algo (el trofeo en la mano). */
  modeloDeSitio(indiceSitio: number): THREE.Object3D | undefined {
    return this.todos[indiceSitio + 1]?.modelo;
  }

  /** Cambia la animación de un NPC fijo (aplausos de una mesa, el presentador que habla). */
  animarNpc(indiceSitio: number, animacion: AnimacionPersonaje) {
    const p = this.todos[indiceSitio + 1];
    if (!p || !p.fijo) return;
    p.animDestino = animacion;
    this.reproducirAnimacion(p, animacion, 1);
  }

  /**
   * El NPC de un sitio dice `texto`: mueve los labios lo que dura la frase y luego vuelve a `reposo`. Los demás le miran,
   * y él, a quien habló antes. Sin texto, habla hasta que se le calle con `callaSitios`.
   */
  diceSitio(indiceSitio: number, texto: string | undefined, charla: AnimacionPersonaje, reposo: AnimacionPersonaje) {
    const p = this.todos[indiceSitio + 1];
    if (!p) return;
    const antes = this.todos.find((q) => q !== p && q.trasHablar !== undefined) ?? p.atiende;
    this.callaSitios();
    if (texto) p.voz = { linea: lineaDe(texto), desde: this.tiempo + 0.15, n: 0, propia: true };
    p.trasHablar = reposo;
    p.atiende = antes === p ? undefined : antes;
    for (const q of this.todos) if (q !== p && !q.esJugador) q.atiende = p;
    this.animarNpc(indiceSitio, charla);
  }

  /** Quien estuviera hablando en una escena se calla y vuelve a su postura. */
  callaSitios() {
    for (const q of this.todos) {
      if (q.voz?.propia) q.voz = undefined;
      if (q.trasHablar !== undefined) { const r = q.trasHablar; q.trasHablar = undefined; if (q.fijo && q.animDestino !== r) { q.animDestino = r; this.reproducirAnimacion(q, r, 1); } }
    }
  }

  /**
   * J5: los NPC activos a menos de `radio` metros de `pos`, con su rol y su orden dentro de ese rol
   * (el primer piloto de la sala es el 0, el segundo el 1...).
   */
  npcsCerca(pos: Punto2D, radio: number): { indice: number; rol: RolPersonaje; ordenRol: number; pos: Punto2D; equipoId?: string }[] {
    const out: { indice: number; rol: RolPersonaje; ordenRol: number; pos: Punto2D; equipoId?: string }[] = [];
    const cuenta = new Map<RolPersonaje, number>();
    for (let i = 1; i < this.activos; i++) {
      const p = this.todos[i];
      if (!p || !p.grupo.visible) continue;
      const orden = cuenta.get(p.rol) ?? 0;
      cuenta.set(p.rol, orden + 1);
      if (Math.hypot(p.pos.x - pos.x, p.pos.z - pos.z) > radio) continue;
      out.push({ indice: i, rol: p.rol, ordenRol: orden, pos: { x: p.pos.x, z: p.pos.z }, equipoId: p.equipoId });
    }
    return out;
  }

  /** J5: corrillos de la plaza con su centro y el equipo de cada miembro que sigue allí charlando. */
  corrillosActuales(): { centro: Punto2D; equipos: string[] }[] {
    if (!this.agenda) return [];
    return this.agenda.obtenerCorrillos().map((c) => {
      const equipos: string[] = [];
      for (const m of c.miembros) {
        const p = this.todos[m.npcId];
        if (!p || p.id >= this.activos || p.camino.length > 0 || p.persigue) continue;
        if (Math.hypot(p.pos.x - m.pos.x, p.pos.z - m.pos.z) > 1.5) continue;
        if (p.equipoId) equipos.push(p.equipoId);
      }
      return { centro: c.centro, equipos };
    });
  }

  /**
   * Personas activas con su rol, posición, el clip que suena y si su flash está encendido (para revisar gestos).
   * `microDesvio`: ángulo (rad) entre el micro y la boca del interlocutor con la postura del clip y tras girarlo.
   */
  listado(): { id: number; rol?: string; x: number; z: number; clip?: string; flash: boolean; microDesvio?: [number, number] }[] {
    const r = [];
    for (let i = 0; i < this.activos; i++) {
      const p = this.todos[i];
      const d = this.micros.get(p.modelo)?.desvio;
      r.push({
        id: p.id, rol: p.rol, x: +p.pos.x.toFixed(2), z: +p.pos.z.toFixed(2), clip: p.clip ?? p.estado,
        flash: !!this.flashes.get(p.modelo)?.visible, microDesvio: d && [+d[0].toFixed(2), +d[1].toFixed(2)],
      });
    }
    return r;
  }

  /**
   * Corrillos con al menos dos personas en su sitio: centro, quién habla y dónde está cada uno. `cabeza` es el giro
   * de su cabeza ahora, `ojos` el de sus ojos (morph «mirar», −1 a 1) y `aFoco`, hacia dónde queda su interlocutor respecto a su cuerpo (radianes, + a su izquierda).
   */
  conversaciones(): { centro: Punto2D; miembros: MiembroConversacion[] }[] {
    const grupos = new Map<number, { centro: Punto2D; miembros: MiembroConversacion[] }>();
    for (let i = 0; i < this.activos; i++) {
      const p = this.todos[i];
      if (!p.corrillo) continue;
      let g = grupos.get(p.corrillo.grupo);
      if (!g) grupos.set(p.corrillo.grupo, (g = { centro: p.corrillo.centro, miembros: [] }));
      const f = p.corrillo.foco;
      const aFoco = Math.atan2(f.x - p.pos.x, f.z - p.pos.z) - p.grupo.rotation.y;
      g.miembros.push({
        id: p.id, x: +p.pos.x.toFixed(2), z: +p.pos.z.toFixed(2), habla: p.corrillo.habla,
        cabeza: +(this.miradas.get(p.modelo)?.giro ?? 0).toFixed(2), ojos: +(this.miradas.get(p.modelo)?.ojos ?? 0).toFixed(2), aFoco: +Math.atan2(Math.sin(aFoco), Math.cos(aFoco)).toFixed(2),
      });
    }
    return [...grupos.values()];
  }

  /** J2: si la cabeza del avatar está oculta (primera persona). */
  cabezaOculta(): boolean {
    return this.cabezaAvatarOculta;
  }

  /** J2: oculta (o vuelve a mostrar) la cabeza del avatar, con su pelo, gorra y gafas. */
  fijarCabezaAvatarOculta(oculta: boolean) {
    this.cabezaAvatarOculta = oculta;
    this.aplicarCabezaOculta(this.avatar);
  }

  private cacheCabeza: { modelo: unknown; hueso: THREE.Object3D | null; anillo: THREE.Object3D | null } | null = null;

  /** Encoge el hueso de la cabeza y oculta el anillo de los pies en primera persona (tras cada paso de animación). */
  private aplicarCabezaOculta(p: PersonajeInstancia) {
    if (!this.cacheCabeza || this.cacheCabeza.modelo !== p.modelo) {
      this.cacheCabeza = {
        modelo: p.modelo,
        hueso: p.modelo.getObjectByName(HUESO_CABEZA) ?? p.modelo.getObjectByName("head") ?? p.modelo.getObjectByName("cabeza") ?? null,
        anillo: p.grupo.getObjectByName("anillo_jugador") ?? null,
      };
    }
    const { hueso, anillo } = this.cacheCabeza;
    if (hueso) hueso.scale.setScalar(this.cabezaAvatarOculta ? 0.001 : 1);
    if (anillo) anillo.visible = !this.cabezaAvatarOculta;
  }

  /** J2: gira el cuerpo del avatar hacia `yaw` (en primera persona, hacia donde miras). */
  orientarAvatar(yaw: number) {
    const a = this.avatar;
    a.yaw = yaw;
    a.grupo.rotation.y = yaw;
  }

  /** J3: pone al avatar en `destino` al instante (viaje rápido), mirando hacia `mirarA` si se da. */
  teletransportarAvatar(destino: Punto2D, mirarA?: Punto2D) {
    const a = this.avatar;
    a.camino = [];
    if (mirarA) a.yaw = Math.atan2(mirarA.x - destino.x, mirarA.z - destino.z);
    a.pos.x = destino.x;
    a.pos.z = destino.z;
    a.grupo.position.set(a.pos.x, a.posY ?? 0, a.pos.z);
    a.grupo.rotation.y = a.yaw;
  }

  /** J3: si el punto es transitable en la rejilla exterior. */
  transitable(p: Punto2D): boolean {
    return esTransitable(this.rejilla, p.x, p.z);
  }

  /** Ordena al avatar del jugador caminar hasta `destino` por A*. Devuelve el camino calculado. */
  irA(destino: Punto2D): Punto2D[] {
    const camino = buscarCamino(this.rejilla, this.avatar.pos, destino);
    this.avatar.camino = camino;
    return camino;
  }

  /**
   * Asigna los encuentros activos a NPCs cercanos a la plaza/zona acorde a su rol. Los NPC que ya tenían
   * un encuentro que sigue en la lista lo conservan (no se recolocan): así quien viene a buscarte no cambia.
   */
  asignarEncuentros(lista: { id: string; rol: RolPersonaje; posSugerida?: Punto2D; aspecto?: Partial<OpcionesPersonaje> }[]) {
    const ids = new Set(lista.map((x) => x.id));
    const usados = new Set<number>();
    const yaAsignados = new Set<string>();
    for (const p of this.todos) {
      if (!p.encuentroId) continue;
      if (ids.has(p.encuentroId) && p.id < this.activos) {
        usados.add(p.id);
        yaAsignados.add(p.encuentroId);
      } else {
        this.liberarNpc(p);
      }
    }
    const libres = this.todos.slice(1, this.activos).filter((p) => !p.fijo);
    for (const item of lista) {
      if (yaAsignados.has(item.id)) continue;
      // si el jefe rival ya está paseando por el paddock, es él quien te aborda (no se clona)
      const eq = item.aspecto?.equipoId;
      let cand = (eq && libres.find((p) => !usados.has(p.id) && p.rol === item.rol && p.equipoId === eq))
        || libres.find((p) => !usados.has(p.id) && p.rol === item.rol);
      if (!cand) cand = libres.find((p) => !usados.has(p.id));
      if (!cand) break;
      usados.add(cand.id);
      cand.encuentroId = item.id;
      // un piloto o jefe con nombre sale con SU cara, su pelo y los colores de SU equipo, no con los de un figurante
      if (item.aspecto) this.vestirComo(cand, item.aspecto);
      if (item.posSugerida && esTransitable(this.rejilla, item.posSugerida.x, item.posSugerida.z)) {
        cand.pos.x = item.posSugerida.x;
        cand.pos.z = item.posSugerida.z;
        cand.camino = [];
        cand.espera = 14;
      }
    }
  }

  /** Devuelve la posición 2D actual del NPC asignado a un encuentro, o null si no está activo. */
  posicionDeEncuentro(encId: string): Punto2D | null {
    const p = this.todos.find((x) => x.encuentroId === encId && x.grupo.visible);
    return p ? { x: p.pos.x, z: p.pos.z } : null;
  }

  /**
   * Si esta persona está diciendo algo ahora mismo: en un encuentro, mientras dura su frase; con el micro,
   * cuando lo tiene en la boca (al principio del clip micro_entrevista); en un corrillo, a turnos.
   */
  private hablaAhora(p: PersonajeInstancia): boolean {
    if (p.voz?.propia) return true;
    if (p.esJugador) return false;
    if (p.charlando) return this.tiempo < (p.hablaHasta ?? 0);
    if (p.corrillo) return p.corrillo.habla;
    if (p.clip === "micro_entrevista") {
      const a = p.acciones.micro_entrevista;
      return !!a && a.time % a.getClip().duration < 1.3;
    }
    if (p.estado === "hablar" || p.estado === "sentado_hablar") return Math.sin(this.tiempo * 0.37 + p.id * 1.7) > -0.15;
    return false;
  }

  /** El NPC de un encuentro dice `texto` (la boca se mueve lo que tarda en decirlo, ~14 letras por segundo). */
  decirEncuentro(encId: string, texto: string) {
    const p = this.todos.find((x) => x.encuentroId === encId);
    if (!p) return;
    p.voz = { linea: lineaDe(texto), desde: this.tiempo + 0.12, n: 0, propia: true };
    p.hablaHasta = this.tiempo + p.voz.linea.dur;
  }

  /** Gira el NPC de un encuentro hacia el avatar y activa la animación de hablar. */
  iniciarCharlaEncuentro(encId: string) {
    const p = this.todos.find((x) => x.encuentroId === encId);
    if (!p) return;
    p.camino = [];
    p.espera = 12;
    p.charlando = true;
    p.hablaHasta = this.tiempo + 2.5;
    p.yaw = Math.atan2(this.avatar.pos.x - p.pos.x, this.avatar.pos.z - p.pos.z);
    this.reproducirAnimacion(p, "hablar", 1);
  }

  /** J1: el NPC del encuentro sale a buscar al avatar y lo sigue hasta tenerlo delante. */
  perseguirAvatar(encId: string): boolean {
    const p = this.todos.find((x) => x.encuentroId === encId);
    if (!p || p.esJugador) return false;
    if (!p.persigue) p.velocidadPrevia = p.velocidad;
    p.persigue = true;
    p.charlando = false;
    p.repath = 0;
    p.fijo = false;
    p.alLlegar = undefined;
    p.saludoRestante = 0;
    p.velocidad = VEL_ABORDAJE;
    return true;
  }

  /** J1: el NPC deja de hablar con el avatar pero sigue a su lado (le has dicho «Ahora no»). */
  terminarCharlaEncuentro(encId: string) {
    const p = this.todos.find((x) => x.encuentroId === encId);
    if (p) p.charlando = false;
  }

  /** J1: suelta al NPC del encuentro (atendido o perdido) y lo devuelve a su rutina. */
  soltarEncuentro(encId: string) {
    const p = this.todos.find((x) => x.encuentroId === encId);
    if (p) this.liberarNpc(p);
  }

  /** Cambia el aspecto de un NPC (guarda el de figurante para devolvérselo luego) y rehace su modelo sin mover nada. */
  private vestirComo(p: PersonajeInstancia, aspecto: Partial<OpcionesPersonaje>) {
    p.opcionesBase ??= p.opciones;
    this.reconstruirModelo(p, { ...p.opcionesBase, ...aspecto, esJugador: false });
  }

  private reconstruirModelo(p: PersonajeInstancia, opciones: OpcionesPersonaje) {
    p.opciones = opciones;
    p.mixer.stopAllAction();
    p.grupo.remove(p.modelo);
    const { modelo, mixer, acciones, usaGlb, lodV2 } = this.construirModelo(opciones);
    if (!p.esJugador) p.grupo.scale.set(...escalaPersonaje(opciones, p.id, !!lodV2));
    p.lodV2 = lodV2;
    p.grupo.add(modelo);
    p.modelo = modelo;
    p.mixer = mixer;
    p.acciones = acciones;
    p.usaGlb = usaGlb;
    p.clip = undefined;
    this.recolgarParaguas(p);
    const accion = p.acciones[p.fijo ? p.animDestino : p.estado] ?? p.acciones.parado;
    if (accion) {
      p.estado = p.fijo ? p.animDestino : p.estado;
      accion.reset().setEffectiveWeight(1).play();
      p.mixer.update(this.rng() * 2.0);
    }
  }

  private liberarNpc(p: PersonajeInstancia) {
    if (p.opcionesBase) {
      const base = p.opcionesBase;
      p.opcionesBase = undefined;
      this.reconstruirModelo(p, base);
    }
    p.encuentroId = undefined;
    if (p.persigue && p.velocidadPrevia !== undefined) p.velocidad = p.velocidadPrevia;
    p.persigue = false;
    p.charlando = false;
    p.velocidadPrevia = undefined;
    p.espera = Math.min(p.espera, 1.5);
  }

  /** J1: distancia en el suelo entre el NPC de un encuentro y el avatar (null si no hay NPC). */
  distanciaEncuentroAvatar(encId: string): number | null {
    const p = this.todos.find((x) => x.encuentroId === encId);
    if (!p || p.id >= this.activos) return null;
    return Math.hypot(p.pos.x - this.avatar.pos.x, p.pos.z - this.avatar.pos.z);
  }

  /** J1: para al avatar y lo gira hacia el NPC de un encuentro. */
  detenerAvatarHacia(encId: string) {
    const a = this.avatar;
    a.camino = [];
    const p = this.todos.find((x) => x.encuentroId === encId);
    if (p) a.yaw = Math.atan2(p.pos.x - a.pos.x, p.pos.z - a.pos.z);
  }

  /** J1: recalcula el camino del NPC que persigue al avatar. Devuelve true si ya está delante y debe esperar. */
  private pasoPersecucion(p: PersonajeInstancia, step: number): boolean {
    const a = this.avatar.pos;
    const dx = a.x - p.pos.x;
    const dz = a.z - p.pos.z;
    const d = Math.hypot(dx, dz);
    if (d <= DIST_PARADA_ABORDAJE) {
      p.camino = [];
      p.yaw = Math.atan2(dx, dz);
      return true;
    }
    p.repath = (p.repath ?? 0) - step;
    if (p.repath <= 0 || p.camino.length === 0) {
      p.repath = 0.7;
      const k = (d - DIST_PARADA_ABORDAJE * 0.8) / d;
      const meta = { x: p.pos.x + dx * k, z: p.pos.z + dz * k };
      const camino = esTransitable(this.rejilla, meta.x, meta.z)
        ? buscarCamino(this.rejilla, p.pos, meta)
        : buscarCamino(this.rejilla, p.pos, a);
      p.camino = camino;
    }
    return p.camino.length === 0;
  }

  private fijarEstadoMovimiento(p: PersonajeInstancia, andando: boolean) {
    if (!andando) {
      p.velActual = 0;
      this.reproducirAnimacion(p, "parado", 1);
      return;
    }
    const v = p.velActual ?? p.velocidad;
    const formal = ["jefe","vip","fia"].includes(p.rol);
    const trote = v > (p.estado === "trotar" ? 2.25 : 2.65);
    const clipAndar = trote && p.acciones.trotar ? "trotar"
      : formal && p.acciones.andar_formal ? "andar_formal" : "andar";
    const scale = Math.max(.32, Math.min(1.6, v / (!p.lodV2 ? (clipAndar === "trotar" ? 3.45 : clipAndar === "andar_formal" ? 1.48 : 1.65)
      // a lo que avanza de verdad cada clip (medido en el pie de apoyo), para que no patine
      : clipAndar === "trotar" ? 3.1 : 1.26)));
    this.reproducirAnimacion(p, clipAndar, scale);
  }

  /** Avanza movimiento, A* de NPCs, esquiva y mezcla de animaciones con LOD por distancia y frustum. */
  actualizar(dt: number, camara: THREE.Camera, frustum: THREE.Frustum, modoMuestra = false) {
    const step = Math.min(0.1, Math.max(0, dt));
    this.tiempo += step;
    let swapsLodFrame = 0;

    if (!modoMuestra) this.traePaseantes(step, frustum);
    const sinMovimiento = reducedMotion();
    this.relojCara.value = sinMovimiento ? 0 : this.tiempo;
    const posiciones = this.posiciones;
    posiciones.length = this.activos;
    for (let i = 0; i < this.activos; i++) posiciones[i] = this.todos[i].pos;

    // Bloque 6: detectar saludos breves entre NPCs que se cruzan sin chocar
    if (!modoMuestra && this.agenda && this.activos > 2 && this.tiempo >= this.proximoSaludo) {
      this.proximoSaludo = this.tiempo + .2;
      const info = [];
      for (let i = 1; i < this.activos; i++) {
        const p = this.todos[i];
        info.push({
          id: p.id,
          rol: p.rol,
          equipoId: p.equipoId,
          pos: p.pos,
          estado: p.rutinaEstado,
          enCamino: p.camino.length > 0,
          enSaludo: p.saludoRestante > 0,
        });
      }
      const parejas = this.agenda.detectarSaludos(info, this.tiempo);
      for (const par of parejas) {
        const pa = this.todos[par.a];
        const pb = this.todos[par.b];
        if (!pa || !pb) continue;
        pa.turnoSaludo = par.duracion / 2;
        pb.turnoSaludo = -par.duracion / 2;
        pa.saludoRestante = par.duracion;
        pb.saludoRestante = par.duracion;
        pa.yaw = Math.atan2(pb.pos.x - pa.pos.x, pb.pos.z - pa.pos.z);
        pb.yaw = Math.atan2(pa.pos.x - pb.pos.x, pa.pos.z - pb.pos.z);
      }
    }

    this.dirigirCorrillos();
    this.interlocutorAvatar = null;
    for (let i = 0; i < this.activos; i++) {
      const q = this.todos[i];
      if (!q.esJugador && (q.charlando || (q.persigue && q.camino.length === 0))) { this.interlocutorAvatar = q; break; }
    }

    let visibles = 0;
    let animados = 0;
    const camPos = camara.position;
    this.rostrosVisibles.length = 0;

    for (let i = 0; i < this.activos; i++) {
      const p = this.todos[i];

      if (!modoMuestra && p.opciones.acompana && !p.persigue && !p.charlando) this.pasoAcompanante(p, step);
      if (!modoMuestra) {
        const esperandoAvatar = !p.esJugador && p.persigue ? this.pasoPersecucion(p, step) : false;
        if (esperandoAvatar || (p.charlando && p.camino.length === 0)) {
          this.reproducirAnimacion(p, p.charlando ? "hablar" : "parado", 1);
        } else if (p.fijo) {
          this.reproducirAnimacion(p, p.animDestino, 1);
        } else if (!p.esJugador && p.saludoRestante > 0) {
          p.saludoRestante -= step;
          const turno = p.turnoSaludo ?? 0;
          const habla = (turno >= 0) === (p.saludoRestante > Math.abs(turno));
          this.reproducirAnimacion(p, habla ? "hablar" : "parado", 1);
        } else if (p.camino.length > 0) {
          // P1: andar natural. Acelera y frena, gira con velocidad limitada (traza curvas en vez de quiebros),
          // recorta las esquinas, frena antes de llegar y esquiva con antelación hacia su derecha.
          // Esquina: cerca de un punto intermedio con vista libre al siguiente, se pasa ya al siguiente
          while (
            p.camino.length > 1 &&
            Math.hypot(p.camino[0].x - p.pos.x, p.camino[0].z - p.pos.z) < 0.9 &&
            tieneLineaLibre(this.rejilla, p.pos, p.camino[1])
          ) p.camino.shift();
          const meta = p.camino[0];
          const final = p.camino.length === 1;
          const dx = meta.x - p.pos.x;
          const dz = meta.z - p.pos.z;
          const dist = Math.hypot(dx, dz);
          let vAct = p.velActual ?? 0;
          if (dist <= Math.max(final ? 0.12 : 0.3, vAct * step)) {
            p.pos.x = meta.x;
            p.pos.z = meta.z;
            p.camino.shift();
            if (p.camino.length === 0) {
              p.velActual = 0;
              if (p.alLlegar) {
                this.fijarEn(p, p.alLlegar);
                p.alLlegar = undefined;
              } else if (!p.esJugador && this.agenda) {
                if (p.asiento) {
                  // P4: se sienta en el banco (el asiento queda fuera de la rejilla transitable)
                  p.pos.x = p.asiento.x;
                  p.pos.z = p.asiento.z;
                  p.yaw = p.asiento.yaw;
                } else if (p.mirarA) p.yaw = Math.atan2(p.mirarA.x - p.pos.x, p.mirarA.z - p.pos.z);
                this.reproducirAnimacion(p, p.animDestino, 1);
              } else {
                this.fijarEstadoMovimiento(p, false);
                if (!p.esJugador) p.espera = 1.2 + this.rng() * 3.0;
              }
            }
          } else {
            let vx = dx / dist;
            let vz = dz / dist;
            // Esquiva anticipada: si alguien viene de frente o está delante cerca, se abre hacia la derecha
            const fx = Math.sin(p.yaw);
            const fz = Math.cos(p.yaw);
            let lateral = 0;
            for (let k = 0; k < posiciones.length; k++) {
              if (k === i) continue;
              const o = posiciones[k];
              const ox = o.x - p.pos.x;
              const oz = o.z - p.pos.z;
              const d2 = ox * ox + oz * oz;
              if (d2 > 9 || d2 < 1e-4) continue;
              const delante = ox * fx + oz * fz;
              if (delante <= 0) continue;
              const lado = ox * fz - oz * fx; // > 0: el otro está a la izquierda
              if (Math.abs(lado) > 1.0) continue;
              const peso = (1 - Math.sqrt(d2) / 3) * (1 - Math.abs(lado));
              lateral += (lado >= 0 ? 1 : 0.6) * peso;
            }
            if (lateral > 0) {
              // a su derecha: (-fz, fx) gira hacia la derecha del que camina (yaw medido desde +Z)
              vx += -fz * lateral * 0.9;
              vz += fx * lateral * 0.9;
            }
            const sep = esquivarVecinos(p.pos, posiciones, 0.8);
            vx += sep.x * 0.45;
            vz += sep.z * 0.45;
            const vlen = Math.hypot(vx, vz) || 1;
            vx /= vlen;
            vz /= vlen;

            // Giro con velocidad limitada; en un giro cerrado frena (no camina de lado)
            const targetYaw = Math.atan2(vx, vz);
            let diff = targetYaw - p.yaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            const giroMax = (p.esJugador ? 9 : 4.2) * step;
            p.yaw += Math.max(-giroMax, Math.min(giroMax, diff));
            const alineado = Math.max(0.25, Math.cos(Math.min(Math.PI / 2, Math.abs(diff))));

            // Acelera hasta su velocidad y frena en los últimos metros del camino
            let vObjetivo = p.velocidad * alineado;
            if (final) vObjetivo = Math.min(vObjetivo, Math.max(0.45, dist * 1.1));
            const acel = p.esJugador ? 8 : 2.4;
            vAct += Math.max(-acel * 1.6 * step, Math.min(acel * step, vObjetivo - vAct));
            p.velActual = vAct;
            const paso = vAct * step;

            // Avanza hacia donde mira (mezclado con la dirección deseada para no salirse en las curvas)
            const mx = Math.sin(p.yaw) * 0.7 + vx * 0.3;
            const mz = Math.cos(p.yaw) * 0.7 + vz * 0.3;
            const ml = Math.hypot(mx, mz) || 1;
            const nx = p.pos.x + (mx / ml) * paso;
            const nz = p.pos.z + (mz / ml) * paso;
            if (esTransitable(this.rejilla, nx, nz)) {
              p.pos.x = nx;
              p.pos.z = nz;
            } else {
              p.pos.x += (dx / dist) * paso;
              p.pos.z += (dz / dist) * paso;
            }
            this.fijarEstadoMovimiento(p, true);
          }
        } else if (!p.esJugador) {
          if (this.agenda) {
            const c = p.corrillo;
            if (c) {
              // Corrillo: habla quien tiene el turno; los demás escuchan con el cuerpo algo girado hacia él
              const base = Math.atan2(c.centro.x - p.pos.x, c.centro.z - p.pos.z);
              const haciaFoco = Math.atan2(c.foco.x - p.pos.x, c.foco.z - p.pos.z) - base;
              p.yaw = base + Math.atan2(Math.sin(haciaFoco), Math.cos(haciaFoco)) * 0.45;
            }
            this.reproducirAnimacion(p, c ? (c.habla ? "hablar" : "parado") : p.animDestino, 1);
          } else {
            this.fijarEstadoMovimiento(p, false);
          }
          p.espera -= step;
          if (p.espera <= 0) {
            if (this.agenda) {
              if (p.opciones.acompana) p.espera = 1;
              else this.aplicarDestino(p, this.agenda.siguienteDestino(p.id, p.rol, p.equipoId));
            } else {
              const dest = puntoAleatorioTransitable(this.rejilla, this.rng, 6);
              if (dest) p.camino = buscarCamino(this.rejilla, p.pos, dest);
              if (!p.camino.length) p.espera = 1.5;
            }
          }
        } else {
          if (this.movDirectoFrame) {
            this.movDirectoFrame = false;
          } else {
            this.fijarEstadoMovimiento(p, false);
          }
        }
      }

      p.grupo.position.set(p.pos.x, p.posY ?? 0, p.pos.z);
      // Amortiguar la orientación visual al saludar o cambiar de interlocutor.
      const giro = p.yaw - p.grupo.rotation.y;
      if (p.esJugador || p.fijo || p.asiento || modoMuestra || sinMovimiento) p.grupo.rotation.y = p.yaw;
      else p.grupo.rotation.y += Math.atan2(Math.sin(giro), Math.cos(giro)) * (1 - Math.exp(-step * (p.camino.length ? 18 : 7)));

      // Recorte por frustum + LOD de frecuencia de animación y sombras por distancia
      this.tmpSphere.center.set(p.pos.x, (p.posY ?? 0) + 0.95, p.pos.z);
      const enCamara = frustum.intersectsSphere(this.tmpSphere);
      p.visible = enCamara;
      p.modelo.visible = enCamara || p.esJugador;
      if (!enCamara) {
        if (this.sombras && !p.esJugador) this.actualizarSombraPersonaje(p, false);
        p.acumDt = 0;
        continue;
      }
      visibles++;

      this.tmpPos.set(p.pos.x, 0.95, p.pos.z);
      const dCam = camPos.distanceTo(this.tmpPos);
      if (p.lodV2) this.muestraEnMano(p);
      // las puntas finas del pelo solo se aprecian de cerca (con teleobjetivo, desde más lejos)
      const fleco = p.modelo.userData.fleco;
      if (fleco) fleco.visible = dCam * Math.tan(((camara as any).fov ?? 45) * Math.PI / 360) < 2.2;
      // Conmutación automática de LOD HI/LO en personajes v2 (máximo 1 cambio por fotograma para no rascar en móvil)
      if (this.recursosV2 && p.lodV2 && swapsLodFrame < 1) {
        const lodDeseado = elegirLodPersonajeV2(this.multitud ? dCam * 0.65 : dCam, (!!p.fijo && !this.multitud) || p.esJugador || modoMuestra, this.calidadBaja || !this.sombras, p.lodV2);
        if (lodDeseado !== p.lodV2) {
          this.actualizarAModeloReal(p, lodDeseado);
          swapsLodFrame++;
        }
      }
      // Boca: sílabas mientras habla (de cerca; de lejos no se ve y se queda cerrada)
      const habla = !sinMovimiento && dCam < 22 && this.hablaAhora(p);
      if (p.voz?.propia && this.tiempo - p.voz.desde > p.voz.linea.dur + 0.1) {
        p.voz = undefined;
        // acabó su frase: baja las manos y se queda escuchando
        if (p.trasHablar !== undefined && p.fijo) { p.animDestino = p.trasHablar; this.reproducirAnimacion(p, p.trasHablar, 1); }
      }
      if (habla && (!p.voz || this.tiempo - p.voz.desde > p.voz.linea.dur + 0.35)) {
        const n = (p.voz?.n ?? 0) + 1;
        p.voz = { linea: lineaDeCharla((p.opciones.semilla ?? 0) + p.id, n), desde: this.tiempo, n };
      }
      const boca = habla && p.voz ? p.voz.linea.en(this.tiempo - p.voz.desde) : undefined;
      const abre = !habla ? 0 : p.lodV2 && boca ? Math.min(1, boca.A * 1.4) : aperturaBoca(this.tiempo, (p.opciones.semilla ?? p.id) + p.id);
      p.boca = (p.boca ?? 0) + (abre - (p.boca ?? 0)) * Math.min(1, step * 24);
      if (p.boca < 0.003) p.boca = 0;
      const cara = this.caras.get(p.modelo);
      if (cara?.morphTargetInfluences) cara.morphTargetInfluences[0] = p.boca;
      // Fase 6 (personajes v2 HI): parpadeo natural, visemas básicos y expresiones faciales en Cabeza_base
      if (p.lodV2 === "hi" && dCam < 22) {
        let cabV2 = p.modelo.userData?.cabezaV2 as THREE.Mesh | null | undefined;
        if (cabV2 === undefined) {
          cabV2 = (p.modelo.getObjectByName("Cabeza_base") as THREE.Mesh | undefined) ?? null;
          if (p.modelo.userData) p.modelo.userData.cabezaV2 = cabV2;
        }
        if (cabV2?.morphTargetInfluences) {
          const estadoFacial = calcularEstadoFacialV2({
            tiempo: this.tiempo,
            semilla: (p.opciones.semilla ?? p.id) + p.id,
            habla,
            apertura: p.boca ?? 0,
            texto: p.textoHablaV2,
            boca,
            emocion: p.emocionV2 ?? (this.animo && p.equipoId === this.animo.equipoId && !p.esJugador ? this.animo.emocion : undefined) ?? (p.estado === "celebrar" ? "sonrisa" : "neutra"),
          });
          aplicarExpresionMPFB2(cabV2, estadoFacial, Math.min(1, step * 30));
          const w = (k: string) => cabV2!.morphTargetInfluences![cabV2!.morphTargetDictionary![k]] ?? 0;
          p.modelo.userData.mueveBoca?.(w("visema_A"), w("visema_A") + w("visema_E") * 0.4 + w("visema_O") * 0.4 + w("visema_F") * 0.4 > 0.05);
        }
      }
      const retrato = this.retratos.get(p.modelo);
      if (retrato) {
        retrato.cerca = cercaDelRostro(dCam, retrato.cerca);
        retrato.distancia = retrato.cerca ? dCam : Infinity;
        this.rostrosVisibles.push(retrato);
        animarRetrato(retrato.malla, this.relojCara.value, habla ? p.boca : p.charlando || p.estado === "hablar");
      }
      if (this.sombras && !p.esJugador) {
        this.actualizarSombraPersonaje(p, modoMuestra || dCam <= 35);
      }
      const intervalo = p.esJugador || modoMuestra || dCam < 18 ? 0 : dCam < 36 ? 1 / 24 : dCam < 60 ? 1 / 15 : 1 / 8;
      p.acumDt += step;
      if (p.acumDt >= intervalo) {
        if (p.esJugador) {
          // El avatar gira la cabeza hacia quien le habla (en primera persona la cabeza va oculta)
          this.animarCerca(p, p.acumDt, !sinMovimiento && !modoMuestra && !this.cabezaAvatarOculta);
          this.aplicarCabezaOculta(p);
        } else {
          this.animarCerca(p, p.acumDt, !sinMovimiento && !modoMuestra && ((!p.fijo && !p.asiento) || !!p.cabizbajo || !!p.atiende || !!p.voz) && dCam < 16);
        }
        const flash = this.flashes.get(p.modelo);
        if (flash) {
          const a = p.clip === "foto_disparar" ? p.acciones.foto_disparar : undefined;
          const v = a && !sinMovimiento && dCam < 45 ? destelloFlash(a.time, a.getClip().duration) : 0;
          flash.visible = v > 0;
          if (v > 0) flash.scale.setScalar(0.25 + 0.55 * v);
        }
        if (p.lodV2 && !p.esJugador && (p.fijo || p.asiento || p.modelo.position.y)) {
          const peso = (a?: THREE.AnimationAction) => a?.isRunning() ? a.getEffectiveWeight() : 0;
          const mezcla = Math.min(1, peso(p.acciones.sentado) + peso(p.acciones.sentado_hablar)), escala = p.grupo.scale.y;
          const apoyo = apoyoSentadoV2(p.opciones.genero === "mujer", escala, p.alturaAsiento ?? (p.asiento ? .5 : .47), mezcla);
          p.modelo.position.set(0, mezcla ? apoyo.y / escala : 0, mezcla ? apoyo.z / escala : 0);
        }
        if (p.usaGlb && !p.lodV2 && !p.esJugador && (p.fijo || p.asiento || p.modelo.position.z)) {
          const peso = (a?: THREE.AnimationAction) => a?.isRunning() ? a.getEffectiveWeight() : 0;
          const mezcla = Math.min(1, peso(p.acciones.sentado) + peso(p.acciones.sentado_hablar));
          if (mezcla || p.modelo.position.z) {
            const escala = p.grupo.scale;
            const apoyo = apoyoSentado(p.opciones.genero === "mujer", p.modelo.scale.y * escala.y,
              p.modelo.scale.z, p.alturaAsiento ?? (p.asiento ? .5 : .47), mezcla);
            p.modelo.position.set(0, apoyo.y / escala.y, apoyo.z);
          }
        }
        p.acumDt = 0;
        animados++;
      }
    }

    this.cacheRostros.actualizar(this.rostrosVisibles);
    this.stats = { activos: this.activos, visibles, animados, modeloReal: !!(this.recursosV2 || this.recursos) };
  }

  estadisticas(): EstadisticasPersonajes {
    return this.stats;
  }

  /**
   * P3: el acompañante (fisio) va al lado de su piloto, un paso por detrás y a su derecha; cuando el piloto se para,
   * se queda junto a él mirándolo. No sigue la agenda.
   */
  private pasoAcompanante(p: PersonajeInstancia, step: number) {
    const lider = this.todos[p.id - 1];
    if (!lider || lider === p || !lider.grupo.visible) return;
    const fx = Math.sin(lider.yaw);
    const fz = Math.cos(lider.yaw);
    const mueve = lider.camino.length > 0 && (lider.velActual ?? 0) > 0.2;
    // a la derecha del piloto (−fz, fx) y algo por detrás si anda
    const tx = lider.pos.x - fz * 0.95 - (mueve ? fx * 0.5 : 0);
    const tz = lider.pos.z + fx * 0.95 - (mueve ? fz * 0.5 : 0);
    const d = Math.hypot(tx - p.pos.x, tz - p.pos.z);
    p.espera = 1;
    p.velocidad = Math.max(1.7, (lider.velocidad ?? 1.8) * (d > 3 ? 1.35 : 1.05));
    p.repath = (p.repath ?? 0) - step;
    if (d > 0.45) {
      if (p.repath <= 0 || !p.camino.length) {
        p.repath = 0.8;
        p.camino = tieneLineaLibre(this.rejilla, p.pos, { x: tx, z: tz }) ? [{ x: tx, z: tz }] : buscarCamino(this.rejilla, p.pos, { x: tx, z: tz });
      } else {
        // Ajusta el punto final al sitio actual del piloto
        p.camino[p.camino.length - 1] = { x: tx, z: tz };
      }
      p.animDestino = "parado";
      p.mirarA = { x: lider.pos.x + fx * 3, z: lider.pos.z + fz * 3 };
    } else if (!p.camino.length) {
      // Parados: mira al piloto y, a ratos, habla con él
      p.yaw = Math.atan2(lider.pos.x - p.pos.x, lider.pos.z - p.pos.z);
      p.animDestino = Math.sin(this.tiempo * 0.4 + p.id) > 0.2 ? "hablar" : "parado";
    }
  }

  /** P3: personas activas a menos de `radio` m de `pos` que pueden decir algo al pasar (ni el avatar ni quien ya habla). */
  cercanosPara(pos: Punto2D, radio: number): { id: number; pos: Punto2D; alto: number; rol: RolPersonaje; equipoId?: string }[] {
    const out = [];
    const r2 = radio * radio;
    for (let i = 1; i < this.activos; i++) {
      const p = this.todos[i];
      if (p.charlando || p.persigue || !p.grupo.visible) continue;
      const dx = p.pos.x - pos.x;
      const dz = p.pos.z - pos.z;
      if (dx * dx + dz * dz > r2) continue;
      out.push({ id: p.id, pos: p.pos, alto: (p.posY ?? 0) + 1.85 * p.grupo.scale.y, rol: p.opciones.rol ?? p.rol, equipoId: p.equipoId });
    }
    return out;
  }

  /** Posiciones de todas las personas activas, el avatar incluido (D3: los carritos frenan ante cualquiera). */
  posicionesActivas(): Punto2D[] {
    const out: Punto2D[] = [];
    for (let i = 0; i < this.activos; i++) out.push(this.todos[i].pos);
    return out;
  }

  dispose() {
    this.vivo = false;
    for (const p of this.todos) p.mixer.stopAllAction();
    for (const g of this.geoRespaldoCache.values()) g.dispose();
    this.geoRespaldoCache.clear();
    for (const g of this.geoAccesorioCache.values()) g.dispose();
    this.geoAccesorioCache.clear();
    for (const { mat, tex } of this.matPaletaCache.values()) {
      mat.dispose();
      tex.dispose();
    }
    this.matPaletaCache.clear();
    for (const t of this.camisetas.values()) t.dispose();
    this.camisetas.clear();
    this.matVertexColor.dispose();
    this.cacheRostros.dispose();
    this.rostrosVisibles.length = 0;
    this.matCara.dispose();
    if (this.marcasExtra) {
      this.marcasExtra.traverse((o: any) => {
        if (o.isMesh) {
          o.geometry?.dispose();
          o.material?.dispose();
        }
      });
    }
  }
}
