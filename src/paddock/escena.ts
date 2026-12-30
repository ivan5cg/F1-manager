// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// Escena 3D del paddock (bloque 1): recinto de 250 × 120 m, piezas provisionales cargadas con kit3d.ts,
// cámara orbital de estilo Los Sims, tocar para ir por A* con indicador de destino, calidades q0/q1/q2
// y telemetría en vivo para la prueba de carga con hasta 40 personajes animados.
import * as THREE from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import type { SalaId } from "../ui/salas/comun";
import type { Encuentro } from "../sim/encuentros";
import type { WeatherState } from "../sim/weather";
import { reducedMotion, type Light } from "../ui/visual";
import { crearRejilla, bloquearCaja, bloquearPieza, type RejillaNav, type Punto2D } from "./navegacion";
import { CAJAS_CALLE, planificarCalle } from "./calle";
import { montarCalle } from "./calle3d";
import { montarLonasGP } from "./fondo3d";
import { montarPantallasCrono, type InfoPantallaCrono } from "./pantallas3d";
import { CIRCUITS } from "../ui/data";
import {
  GestorPersonajes,
  TODOS_LOS_ROLES,
  opcionesDeJefe,
  type OpcionesPersonaje,
  type AnimacionPersonaje,
  type PersonajeInstancia,
  type RolPersonaje,
} from "./personajes";
import {
  fichaVisualJefe,
  jefeDeEquipo,
  jefesDeParrilla,
  type JefeResuelto,
} from "./jefes";
import { opcionesDePeriodista } from "./periodistas";
import { opcionesDePiloto, pilotosDeEquipo } from "./pilotos";
import {
  crearJoystickVirtual,
  calcularDireccionMundo,
  calcularCamaraAPie,
  calcularCamaraPrimeraPersona,
  calcularEncuadreEncuentro,
  fovEncuentro,
  adelanteDe,
  elegirObjetivoMirada,
  encuadreSubjetivo,
  yawDeAzimut,
  FOV_PRIMERA,
  FOV_SUBJETIVO,
  PITCH_MAX,
  PITCH_MIN,
  type CandidatoMirada,
  type ControlJoystick,
  type VistaPaddock,
} from "./modoApie";
import {
  construirPlanoRecinto,
  bloquearRecintoEnRejilla,
  montarRecinto3D,
  type PuertaMundo,
  type RecintoMontado,
} from "./mundo";
import { crearInteraccionPaddock, type AvisoSala3D, type ControlInteraccion } from "./interaccion";
import { PlanificadorAgenda, type MomentoFinDeSemana } from "./agenda";
import { esc } from "../ui/common";
import {
  interiorDesdePuerta,
  montarInterior3D,
  type InteriorId,
  type InteriorMontado,
  type PuntoInteractivoInterior,
} from "./interiores";
import {
  crearEntornoPaddock,
  crearMarcasVialesPaddock,
  crearRoughnessSueloPaddock,
  crearTexturaSueloPaddock,
  derivarTiempoPaddock,
  horaMinPorDefecto,
  perfilBiomaPaddock,
  type ControlEntorno3D,
} from "./entorno";
import { crearSonidoPaddock, type ControlSonidoPaddock } from "./sonido";
import { prendaExterior } from "./atuendos";
import { densidadPaddock } from "./rendimiento";
import { crearPostPaddock } from "./post3d";
import { esperaGpu, esperaShaders } from "../ui/precompila";
import type { FaseCarga } from "../ui/tiemposCarga";
import { completar } from "../ui/map3d/tandas";
import { cargarRecursosV2 } from "./personajesV2";
import { entornoDeSala, sueltaEntornoDeSala } from "./luzSala3d";
import { acabadoSuelo, crearTexturasSuelo } from "./suelo3d";
import { montarDetalles } from "./detalles3d";
import { crearComentarios } from "./comentarios";
import { fraseAlPasar } from "./frases";
import { rngDe } from "./calle";

/** 0: básica · 1: sombras · 2: + resplandor y gradación de color · 3: + oclusión ambiental (V1). */
export type CalidadPaddock = 0 | 1 | 2 | 3;

export const RECINTO_ANCHO = 250;
export const RECINTO_FONDO = 120;
export const LIMITE_POR_CALIDAD: Record<CalidadPaddock, number> = { 0: 12, 1: 25, 2: 40, 3: 40 };
/** J3: más allá de esta distancia (m), tocar un rótulo, una puerta o una burbuja te lleva con viaje rápido. */
export const DIST_VIAJE_RAPIDO = 14;

export interface EquipoPaddock {
  id: string;
  nombre: string;
  color: string;
  color2?: string;
  /** Librea del equipo (dibujo, segundo color y patrocinadores) para el coche en 3D. */
  librea?: import("../sim/session").Librea;
}

export interface MetricasPaddock {
  fps: number;
  fpsMedio: number;
  fpsMin: number;
  llamadas: number;
  triangulos: number;
  geometrias: number;
  texturas: number;
  memoriaMb: number | null;
  personajesActivos: number;
  personajesVisibles: number;
  personajesAnimados: number;
  calidad: CalidadPaddock;
  piezasCargadas: number;
  piezasTotal: number;
}

export interface OpcionesEscena {
  contenedor: HTMLElement;
  capaRotulos?: HTMLElement;
  equipos: EquipoPaddock[];
  equipoJugador: string;
  /** Nombre del jefe actual del jugador (si se omite, se deduce de mercado-2026.json / equipoPropio). */
  jefeJugador?: string;
  /** En «crear equipo», el jefe fichado (para resolver el avatar del jugador y los interinos rivales). */
  equipoPropio?: { jefe?: string } | null;
  /** Sobrescritura opcional de jefes por equipoId. */
  jefesPorEquipo?: Record<string, string>;
  /** Activar de inicio el modo a pie opcional estilo GTA (por defecto: false, cámara orbital Los Sims). */
  modoAPieInicial?: boolean;
  /** J2: vista inicial (manda sobre modoAPieInicial si se da). */
  vistaInicial?: VistaPaddock;
  /** J2: sensibilidad al arrastrar para mirar (1 = normal). */
  sensibilidad?: number;
  ordenConstructores?: string[];
  /** P2: resumen de la partida (mundial, última carrera, moral, tono). */
  partida?: import("./partida").ContextoPartida;
  calidadInicial?: CalidadPaddock;
  cantidadInicial?: number;
  circuitoId?: string;
  circuitoNombre?: string;
  hora?: "dia" | "tarde" | "noche";
  horaMin?: number;
  momento?: MomentoFinDeSemana;
  sesionSiguiente?: string;
  lluvia?: boolean;
  lluviaIntensidad?: number;
  nubosidad?: number;
  vientoKmh?: number;
  aguaPista?: number;
  weather?: WeatherState | null;
  equipoGanador?: string;
  semilla?: number;
  onMetricas?: (m: MetricasPaddock) => void;
  obtenerAvisos?: () => Partial<Record<SalaId, AvisoSala3D>>;
  encuentros?: Encuentro[];
  /** Montarla sin enseñarla (detrás del menú): callada y parada en cuanto tiene la primera imagen, hasta `mostrar`. */
  enEspera?: boolean;
  /** Se llama con lo que suelta la tarjeta gráfica, para abandonar un montaje a medias. */
  alCrearLienzo?: (soltar: () => void) => void;
  alAcabarFase?: (fase: FaseCarga, calidad: CalidadPaddock) => void;
  /** Ya hay imagen: quitar el aviso de carga. */
  onListo?: () => void;
  onAbrirPuerta?: (puerta: PuertaMundo) => void;
  onAbrirUso?: (sala: SalaId, seccion: string, etiqueta: string) => void;
  onCambioEscena?: (interiorId: InteriorId | null, titulo: string | null) => void;
  onAbrirEncuentro?: (enc: Encuentro) => void;
  onAsomarseGaraje?: (equipoId: string, equipoNombre: string) => void;
  onAviso?: (texto: string) => void;
  onAnuncioMegafonia?: (texto: string) => void;
  onCambioModoAPie?: (activo: boolean) => void;
  /** J5: charla con tu gente en tu garaje o tu hospitality (piloto: 0 o 1). */
  onCharla?: (tipo: "ingeniero" | "mecanicos" | "piloto", indicePiloto: number) => void;
  /** J6: en el rincón discreto, citar a un piloto rival para tantear su fichaje. */
  onReunion?: () => void;
  /** J5: escuchar un corrillo en el que hay gente de un equipo rival. */
  onEspiarCorrillo?: (equipoId: string, equipoNombre: string) => void;
  /** J2: se llama al cambiar de vista (primera, tercera o desde arriba). */
  onCambioVista?: (vista: VistaPaddock) => void;
  onCambioJefe?: (jefe: JefeResuelto) => void;
}

export interface ControlEscena {
  /** Enseña una escena montada con `enEspera`. */
  mostrar(): void;
  fijarCalidad(q: CalidadPaddock, ajustarLimite?: boolean): void;
  fijarCantidad(n: number): void;
  centrarAvatar(): void;
  irA(destino: Punto2D): Punto2D[];
  entrarInterior(id: InteriorId): Promise<void>;
  salirAlPaddock(): Promise<void>;
  interiorActual(): InteriorId | null;
  fijarModoMuestra(on: boolean, anim?: AnimacionPersonaje): void;
  fijarModoMuestraJefes(on: boolean): void;
  fijarAnimacionMuestra(anim: AnimacionPersonaje): void;
  fijarModoAPie(on: boolean): void;
  estaEnModoAPie(): boolean;
  /** J2: cambia la vista: primera persona, tercera persona o desde arriba. */
  fijarVista(vista: VistaPaddock): void;
  vistaActual(): VistaPaddock;
  fijarSensibilidad(s: number): void;
  fijarJefeAvatar(nombre: string, color?: string, color2?: string): JefeResuelto;
  jefeActual(): JefeResuelto;
  fijarAmbiente(momento: MomentoFinDeSemana, lluvia: boolean, equipoGanador?: string, horaMin?: number): void;
  fijarSilencioSonido(silenciado: boolean): void;
  estaSilenciado(): boolean;
  anunciarMegafonia(): string;
  fijarEncuentros(encuentros: Encuentro[]): void;
  /** J3: viaje rápido hasta el NPC de un encuentro. Devuelve false si no está en el paddock exterior. */
  viajarAEncuentro(encId: string, alLlegar?: () => void): boolean;
  /** J1: el NPC del encuentro sale a buscar al avatar. */
  perseguirConEncuentro(encId: string): boolean;
  /** J1: distancia entre el NPC del encuentro y el avatar (null si no está en el paddock exterior). */
  distanciaEncuentro(encId: string): number | null;
  /** J1: el NPC del encuentro te para: el avatar se detiene y ambos se miran. */
  abordarConEncuentro(encId: string): void;
  /** J1: le has dicho «Ahora no»: deja de hablar pero te sigue. */
  aplazarEncuentro(encId: string): void;
  /** J1: el encuentro se ha atendido o perdido: el NPC vuelve a su rutina. */
  soltarEncuentro(encId: string): void;
  /** Enfoca la cámara en un plano medio 3/4 sobre el encuentro activo (o vuelve a la cámara normal con null). */
  enfocarEncuentro(encId: string | null): void;
  /** El NPC de un encuentro dice una frase: mueve la boca lo que tarda en decirla. */
  decirEncuentro(encId: string, texto: string): void;
  /** M7: lo que tapa el panel de diálogo (abajo o a la derecha), para encuadrar el encuentro en la zona libre. */
  fijarHuecoPanel(lado: "abajo" | "derecha", px: number): void;
  refrescarAvisos(): void;
  alCerrarSala(): void;
  /** Corrillos de la plaza ahora mismo: quién está y quién habla (para revisar con Playwright o la consola). */
  conversaciones(): ReturnType<GestorPersonajes["conversaciones"]>;
  /** Personas del paddock exterior con su rol, posición y clip (para revisar gestos con Playwright o la consola). */
  personas(): ReturnType<GestorPersonajes["listado"]>;
  /** En las vistas a pie, gira la cámara hacia un punto (para revisar una charla de cerca). */
  mirarHacia(pt: Punto2D): void;
  estado(): { calidad: CalidadPaddock; cantidad: number; seguir: boolean; avatar: Punto2D; interior: InteriorId | null; modoAPie: boolean; jefe: string; camara?: number[]; limites?: { minX: number; maxX: number; minZ: number; maxZ: number } | null };
  dispose(): void;
}

/** Comprueba si el navegador soporta WebGL2 (necesario para el paddock 3D; sin él se usa respaldo 2D). */
export function soportaWebGL2(): boolean {
  try {
    const cv = document.createElement("canvas");
    return !!cv.getContext("webgl2");
  } catch {
    return false;
  }
}

const hdrLoaderPdk = new HDRLoader();
const hdrCachePdk = new Map<string, Promise<any>>();
const ficheroHdr = (fase: Light) => (fase === "noche" ? "noche.hdr" : fase === "tarde" ? "tarde.hdr" : "dia.hdr");
function cargarHdrPaddock(hdrFile: string): Promise<any> {
  let p = hdrCachePdk.get(hdrFile);
  if (!p) {
    p = new Promise((resolve) => {
      hdrLoaderPdk.load(
        `${import.meta.env.BASE_URL}assets/env/${hdrFile}`,
        (tex: any) => resolve(tex),
        undefined,
        () => { hdrCachePdk.delete(hdrFile); resolve(null); },
      );
    });
    hdrCachePdk.set(hdrFile, p);
  }
  return p;
}

/** Monta la escena 3D interactiva del paddock en `opts.contenedor`. */
export const crearEscenaPaddock = (opts: OpcionesEscena): ControlEscena => completar(montarEscenaPaddock(opts));

/** El mismo montaje por pasos, para repartirlo sin parar la página. */
export function* montarEscenaPaddock(opts: OpcionesEscena): Generator<unknown, ControlEscena> {
  const acabaFase = (f: FaseCarga) => opts.alAcabarFase?.(f, calidad);
  const { contenedor, equipos, equipoJugador } = opts;
  let calidad: CalidadPaddock = opts.calidadInicial ?? 2;
  acabaFase("Código");
  let enEspera = !!opts.enEspera;
  /** Ya tiene la primera imagen. */
  let listo = false;
  let cantidad = opts.cantidadInicial ?? LIMITE_POR_CALIDAD[calidad];
  let vivo = true;
  const circuitoId = opts.circuitoId ?? "silverstone";
  const semillaEscena = opts.semilla ?? 2026;
  let horaMinActual = opts.horaMin ?? horaMinPorDefecto(opts.hora);
  let tiempoActual = derivarTiempoPaddock({
    weather: opts.weather,
    aguaPista: opts.aguaPista,
    lluvia: opts.lluvia,
    lluviaIntensidad: opts.lluviaIntensidad,
    nubosidad: opts.nubosidad,
    vientoKmh: opts.vientoKmh,
  });

  // 1. Renderizador WebGL
  const renderer = new THREE.WebGLRenderer({ antialias: calidad > 0, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // Buscar errores en cada shader obliga a esperar tres veces a la GPU: solo al programar.
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  renderer.domElement.className = "pdk-canvas";
  renderer.domElement.style.touchAction = "none";
  contenedor.appendChild(renderer.domElement);
  opts.alCrearLienzo?.(() => { vivo = false; renderer.dispose(); renderer.forceContextLoss(); });
  const esEscritorio = typeof matchMedia === "function" && !matchMedia("(pointer: coarse)").matches;
  const post = crearPostPaddock(renderer, esEscritorio);
  renderer.domElement.style.opacity = "0"; // hasta el primer dibujo (ver el arranque del bucle)
  /** Mientras se compilan los shaders la escena avanza pero no se dibuja. */
  let preparando = 1;
  /** Se están pidiendo los shaders del paddock: lo que llegue ahora puede pedir ya los suyos. */
  let compilando = false;
  /** `soloVisible`: deja lo oculto para después (ver el arranque del bucle). */
  const prepararShaders = async (soloVisible = false) => {
    preparando++;
    // un fotograma para que las luces y la cámara queden como en el dibujo de verdad
    await new Promise<void>((r) => requestAnimationFrame(() => r()));
    compilando = soloVisible;
    try {
      await esperaShaders(renderer, () => post.compila(interiorActivo ? interiorActivo.scene : scene, camera, soloVisible), () => vivo, 8000);
    } finally { preparando--; compilando = false; }
  };

  const scene = new THREE.Scene();
  const skyHex = opts.hora === "noche" ? 0x0c111c : opts.hora === "tarde" ? 0x6f82a3 : 0x7da9d9;
  scene.background = new THREE.Color(skyHex);
  scene.fog = new THREE.Fog(skyHex, 155, 460);

  // 2. Cámara orbital estilo Los Sims + cámara en tercera persona detrás del avatar (modo a pie opcional)
  const camera = new THREE.PerspectiveCamera(44, 1, 0.35, 680);
  // Banco de pruebas: con ?bench=1 en desarrollo deja la escena a mano para medir draw calls por grupo.
  if (import.meta.env.DEV) (window as unknown as { __pdkEscena?: unknown }).__pdkEscena = { scene, renderer, camera, post };
  const FOV_NORMAL = 44;
  const NEAR_NORMAL = 0.35;
  const camState = {
    objetivo: new THREE.Vector3(0, 0, 4),
    distancia: 26,
    azimut: 0.78,
    inclinacion: 0.34,
    seguir: true,
  };
  let modoAPie = opts.vistaInicial ? opts.vistaInicial !== "arriba" : !!opts.modoAPieInicial;
  /** J2: con modoAPie, primera persona (true) o tercera (false). */
  let primera = opts.vistaInicial === "primera";
  let sensibilidad = Math.max(0.3, Math.min(3, opts.sensibilidad ?? 1));
  const vistaDe = (): VistaPaddock => (!modoAPie ? "arriba" : primera ? "primera" : "tercera");
  /** Ajusta campo de visión y plano cercano: en primera persona, amplio y muy cerca para verte el cuerpo. */
  // M7 · Lo que tapa el panel del diálogo: en un encuentro el centro óptico se desplaza a la zona libre.
  let huecoPanel: { lado: "abajo" | "derecha"; px: number } = { lado: "abajo", px: 0 };
  const aplicarProyeccion = () => {
    const pp = !camEncuentro && modoAPie && primera;
    const w = Math.max(1, contenedor.clientWidth);
    const h = Math.max(1, contenedor.clientHeight);
    const abajo = camEncuentro && huecoPanel.lado === "abajo" ? Math.min(h * 0.7, huecoPanel.px) : 0;
    const derecha = camEncuentro && huecoPanel.lado === "derecha" ? Math.min(w * 0.6, huecoPanel.px) : 0;
    const anchoTotal = w + derecha;
    const altoTotal = h + abajo;
    // En primera persona la charla se ve en plano subjetivo, algo más cerrado que la vista normal
    camera.fov = camEncuentro?.subjetiva ? FOV_SUBJETIVO : camEncuentro ? fovEncuentro(w - derecha, h - abajo, altoTotal) : pp ? FOV_PRIMERA : FOV_NORMAL;
    camera.near = camEncuentro?.subjetiva || pp ? 0.06 : camEncuentro ? 0.2 : NEAR_NORMAL;
    camera.aspect = anchoTotal / altoTotal;
    // Imagen virtual más grande que la pantalla de la que solo se pinta una parte: así el punto al que
    // mira la cámara queda centrado en la zona que el panel deja libre.
    if (abajo > 0 || derecha > 0) camera.setViewOffset(anchoTotal, altoTotal, derecha, abajo, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  };
  let camEncuentro: {
    encId: string;
    posDest: THREE.Vector3;
    miraDest: THREE.Vector3;
    posActual: THREE.Vector3;
    miraActual: THREE.Vector3;
    iniciada: boolean;
    /** Primera persona: plano subjetivo desde los ojos del avatar hacia la cara del interlocutor. */
    subjetiva?: boolean;
  } | null = null;
  const camAPie = {
    /** J2: cabeceo en primera persona (negativo, mirar abajo). */
    pitch: -0.1,
    azimut: 0, // mirando hacia la plaza y los garajes (-Z)
    inclinacion: 0.28,
    posActual: new THREE.Vector3(0, 2.8, 9.4),
    miraActual: new THREE.Vector3(0, 1.48, 4),
    iniciada: false,
  };
  interface CajaColisionCam {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    maxY: number;
  }
  const cajasColisionCam: CajaColisionCam[] = [];
  const recortarCamaraContraEdificios = (
    ox: number,
    oy: number,
    oz: number,
    cx: number,
    cy: number,
    cz: number,
  ): [number, number, number] => {
    const dx = cx - ox;
    const dy = cy - oy;
    const dz = cz - oz;
    let tBest = 1.0;
    for (let i = 0; i < cajasColisionCam.length; i++) {
      const b = cajasColisionCam[i];
      if (oy > b.maxY && cy > b.maxY) continue;
      let tmin = 0.0;
      let tmax = 1.0;
      if (Math.abs(dx) < 1e-6) {
        if (ox < b.minX || ox > b.maxX) continue;
      } else {
        const inv = 1 / dx;
        let t1 = (b.minX - ox) * inv;
        let t2 = (b.maxX - ox) * inv;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }
      if (Math.abs(dy) < 1e-6) {
        if (oy < 0 || oy > b.maxY) continue;
      } else {
        const inv = 1 / dy;
        let t1 = (0 - oy) * inv;
        let t2 = (b.maxY - oy) * inv;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }
      if (Math.abs(dz) < 1e-6) {
        if (oz < b.minZ || oz > b.maxZ) continue;
      } else {
        const inv = 1 / dz;
        let t1 = (b.minZ - oz) * inv;
        let t2 = (b.maxZ - oz) * inv;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }
      if (tmax >= 0.05 && tmin > 0.04 && tmin < tBest) {
        tBest = tmin;
      }
    }
    if (tBest < 1.0) {
      const tSafe = Math.max(0.24, tBest - 0.05);
      return [ox + dx * tSafe, Math.max(1.15, oy + dy * tSafe), oz + dz * tSafe];
    }
    return [cx, cy, cz];
  };

  const actualizarCamara = (dt = 0.016) => {
    if (camEncuentro) {
      if (camEncuentro.subjetiva) {
        // Si el avatar o el interlocutor se recolocan (fin del viaje rápido), el plano los sigue
        const npc = personajes.posicionDeEncuentro(camEncuentro.encId);
        if (npc) {
          const sub = encuadreSubjetivo(personajes.avatar.pos, npc);
          camEncuentro.posDest.set(...sub.pos);
          camEncuentro.miraDest.set(...sub.mira);
        }
      }
      if (!camEncuentro.iniciada) {
        camEncuentro.posActual.copy(camera.position);
        const dirActual = new THREE.Vector3();
        camera.getWorldDirection(dirActual);
        camEncuentro.miraActual.copy(camera.position).addScaledVector(dirActual, 3);
        camEncuentro.iniciada = true;
      }
      if (reducedMotion()) {
        camEncuentro.posActual.copy(camEncuentro.posDest);
        camEncuentro.miraActual.copy(camEncuentro.miraDest);
      } else {
        const k = 1 - Math.exp(-dt * 8);
        camEncuentro.posActual.lerp(camEncuentro.posDest, k);
        camEncuentro.miraActual.lerp(camEncuentro.miraDest, k);
      }
      camera.position.copy(camEncuentro.posActual);
      camera.lookAt(camEncuentro.miraActual);
      return;
    }
    if (modoAPie && primera) {
      const av = (interiorActivo ? interiorActivo.personajes : personajes).avatar.pos;
      const dest = calcularCamaraPrimeraPersona(av, camAPie.azimut, camAPie.pitch);
      // Dentro de una sala, los ojos (que van algo por delante del cuerpo) no atraviesan las paredes.
      const lim = interiorActivo?.limites;
      if (lim) {
        const m = 0.3;
        const ex = Math.max(lim.minX + m, Math.min(lim.maxX - m, dest.pos[0]));
        const ez = Math.max(lim.minZ + m, Math.min(lim.maxZ - m, dest.pos[2]));
        dest.mira[0] += ex - dest.pos[0];
        dest.mira[2] += ez - dest.pos[2];
        dest.pos[0] = ex;
        dest.pos[2] = ez;
      }
      camera.position.set(dest.pos[0], dest.pos[1], dest.pos[2]);
      camera.lookAt(dest.mira[0], dest.mira[1], dest.mira[2]);
      camAPie.posActual.copy(camera.position);
      camAPie.miraActual.set(dest.mira[0], dest.mira[1], dest.mira[2]);
      return;
    }
    if (modoAPie) {
      const av = (interiorActivo ? interiorActivo.personajes : personajes).avatar.pos;
      const dest = calcularCamaraAPie(
        av,
        camAPie.azimut,
        camAPie.inclinacion,
        !!interiorActivo,
        interiorActivo?.limites,
      );
      if (!interiorActivo && cajasColisionCam.length) {
        const [rx, ry, rz] = recortarCamaraContraEdificios(
          av.x,
          1.52,
          av.z,
          dest.pos[0],
          dest.pos[1],
          dest.pos[2],
        );
        dest.pos[0] = rx;
        dest.pos[1] = ry;
        dest.pos[2] = rz;
      }
      if (!camAPie.iniciada || reducedMotion()) {
        camAPie.posActual.set(dest.pos[0], dest.pos[1], dest.pos[2]);
        camAPie.miraActual.set(dest.mira[0], dest.mira[1], dest.mira[2]);
        camAPie.iniciada = true;
      } else {
        const k = 1 - Math.exp(-dt * 10);
        camAPie.posActual.x += (dest.pos[0] - camAPie.posActual.x) * k;
        camAPie.posActual.y += (dest.pos[1] - camAPie.posActual.y) * k;
        camAPie.posActual.z += (dest.pos[2] - camAPie.posActual.z) * k;
        camAPie.miraActual.x += (dest.mira[0] - camAPie.miraActual.x) * k;
        camAPie.miraActual.y += (dest.mira[1] - camAPie.miraActual.y) * k;
        camAPie.miraActual.z += (dest.mira[2] - camAPie.miraActual.z) * k;
      }
      camera.position.copy(camAPie.posActual);
      camera.lookAt(camAPie.miraActual);
      return;
    }
    const d = camState.distancia;
    const h = d * Math.sin(camState.inclinacion);
    const r = d * Math.cos(camState.inclinacion);
    let cx = camState.objetivo.x + r * Math.sin(camState.azimut);
    let cy = h;
    let cz = camState.objetivo.z + r * Math.cos(camState.azimut);
    const lookY = interiorActivo ? 1.0 : 2.6;
    if (!interiorActivo && cajasColisionCam.length) {
      [cx, cy, cz] = recortarCamaraContraEdificios(
        camState.objetivo.x,
        lookY,
        camState.objetivo.z,
        cx,
        cy,
        cz,
      );
    }
    camera.position.set(cx, cy, cz);
    camera.lookAt(camState.objetivo.x, lookY, camState.objetivo.z);
  };

  // 3. Iluminación (cielo + sol direccional + HDR opcional en q1/q2)
  const hemi = new THREE.HemisphereLight(0xddeeff, 0x3b3d42, 0.95);
  scene.add(hemi);

  const sol = new THREE.DirectionalLight(0xfff8ec, 1.75);
  sol.position.set(55, 82, 48);
  sol.shadow.camera.near = 10;
  sol.shadow.camera.far = 260;
  const sLim = 52;
  sol.shadow.camera.left = -sLim;
  sol.shadow.camera.right = sLim;
  sol.shadow.camera.top = sLim;
  sol.shadow.camera.bottom = -sLim;
  sol.shadow.bias = -0.0005;
  // sin desplazamiento por la normal, las caras verticales de los garajes se rayaban (acné de sombra) al moverse
  sol.shadow.normalBias = 0.04;
  // M5 · Sombras menos negras y con el borde suavizado (radio de PCF); la luz del cielo rellena el resto.
  sol.shadow.intensity = 0.74;
  sol.shadow.radius = 3;
  scene.add(sol);
  scene.add(sol.target);

  let envRT: THREE.WebGLRenderTarget | null = null;
  let envFaseCargada: Light | null = null;
  let envCargando = false;
  let pmremGen: THREE.PMREMGenerator | null = null;
  const envRTCache = new Map<Light, THREE.WebGLRenderTarget>();
  /** La terraza está al aire libre y recibe el cielo del paddock; las demás salas, su propia luz. */
  const entornoInterior = (id: InteriorId): THREE.Texture | null =>
    calidad < 1 ? null : id === "hospitality_terraza" ? envRT?.texture ?? null : entornoDeSala(renderer);
  const aplicarEnvRT = (fase: Light, rt: THREE.WebGLRenderTarget) => {
    envRT = rt;
    envFaseCargada = fase;
    if (calidad >= 1) {
      scene.environment = rt.texture;
      scene.environmentIntensity = 0.52;
    }
    if (interiorActivo && calidad >= 1) interiorActivo.aplicarCalidad(Math.min(2, calidad) as CalidadPaddock, entornoInterior(interiorActivo.id));
  };
  const asegurarEnvHdr = (faseForzada?: Light) => {
    const fase = faseForzada ?? entorno.luz.fase;
    if ((envRT && envFaseCargada === fase) || envCargando || !vivo) return;
    const hit = envRTCache.get(fase);
    if (hit) { aplicarEnvRT(fase, hit); return; }
    envCargando = true;
    cargarHdrPaddock(ficheroHdr(fase)).then((tex: any) => {
      envCargando = false;
      if (!vivo || !tex) return;
      if (!pmremGen) pmremGen = new THREE.PMREMGenerator(renderer);
      const rt = pmremGen.fromEquirectangular(tex);
      envRTCache.set(fase, rt);
      aplicarEnvRT(fase, rt);
    });
  };

  // 4. Suelo 250 × 120 m teñido según circuito/bioma y borde del recinto
  const perfilBioma = perfilBiomaPaddock(circuitoId);
  // V2: suelo pintado por zonas (macro sin repeticiones) + árido en relieve que se repite cada 4 m
  const texSuelo = crearTexturasSuelo({
    asfalto: perfilBioma.asfaltoColor,
    seco: perfilBioma.bioma === "desierto" || perfilBioma.bioma === "dunas",
    ancho: RECINTO_ANCHO,
    fondo: RECINTO_FONDO,
    semilla: semillaEscena,
    baja: calidad === 0,
    nEquipos: equipos.length,
  });
  const sueloGeo = new THREE.PlaneGeometry(RECINTO_ANCHO, RECINTO_FONDO);
  const sueloMat = new THREE.MeshStandardMaterial({
    map: texSuelo.map,
    bumpMap: texSuelo.bump,
    bumpScale: 0.065,
    roughnessMap: texSuelo.rough,
    roughness: 0.92,
    metalness: 0.04,
  });
  acabadoSuelo(sueloMat);
  const suelo = new THREE.Mesh(sueloGeo, sueloMat);
  suelo.rotation.x = -Math.PI / 2;
  suelo.receiveShadow = true;
  suelo.name = "paddock_suelo";
  scene.add(suelo);

  const marcasViales = crearMarcasVialesPaddock();
  scene.add(marcasViales.grupo);

  // Perímetro discreto en 1 solo InstancedMesh (1 draw call para los 4 muros) con textura sutil de hormigón/panelado
  let texMuro: THREE.CanvasTexture | null = null;
  if (typeof document !== "undefined") {
    const cvM = document.createElement("canvas");
    cvM.width = 128;
    cvM.height = 64;
    const ctxM = cvM.getContext("2d");
    if (ctxM) {
      ctxM.fillStyle = "#c8cdd4";
      ctxM.fillRect(0, 0, 128, 64);
      for (let i = 0; i < 420; i++) {
        const px = (i * 53) % 128;
        const py = (i * 29) % 64;
        ctxM.fillStyle = i % 2 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.06)";
        ctxM.fillRect(px, py, 2, 2);
      }
      ctxM.strokeStyle = "rgba(0,0,0,0.16)";
      ctxM.lineWidth = 1;
      for (let x = 0; x < 128; x += 32) {
        ctxM.beginPath(); ctxM.moveTo(x + 0.5, 0); ctxM.lineTo(x + 0.5, 64); ctxM.stroke();
      }
      ctxM.fillStyle = "rgba(0,0,0,0.12)";
      ctxM.fillRect(0, 56, 128, 8);
      ctxM.fillStyle = "rgba(255,255,255,0.14)";
      ctxM.fillRect(0, 0, 128, 3);
      texMuro = new THREE.CanvasTexture(cvM);
      texMuro.wrapS = THREE.RepeatWrapping;
      texMuro.wrapT = THREE.ClampToEdgeWrapping;
      texMuro.repeat.set(36, 1);
      texMuro.colorSpace = THREE.SRGBColorSpace;
    }
  }
  const muroGeo = new THREE.BoxGeometry(1, 1, 1);
  const muroMat = new THREE.MeshStandardMaterial({
    color: perfilBioma.bordeColor,
    map: texMuro,
    roughness: 0.84,
    metalness: 0.06,
  });
  const muros = new THREE.InstancedMesh(muroGeo, muroMat, 4);
  muros.receiveShadow = true;
  const muroDummy = new THREE.Object3D();
  const murosSpecs: [number, number, number, number, number][] = [
    [RECINTO_ANCHO, 1.1, 0.5, 0, -RECINTO_FONDO / 2],
    [RECINTO_ANCHO, 1.1, 0.5, 0, RECINTO_FONDO / 2],
    [0.5, 1.1, RECINTO_FONDO, -RECINTO_ANCHO / 2, 0],
    [0.5, 1.1, RECINTO_FONDO, RECINTO_ANCHO / 2, 0],
  ];
  murosSpecs.forEach(([w, h, d, x, z], i) => {
    muroDummy.position.set(x, h / 2, z);
    muroDummy.scale.set(w, h, d);
    muroDummy.updateMatrix();
    muros.setMatrixAt(i, muroDummy.matrix);
  });
  muros.instanceMatrix.needsUpdate = true;
  scene.add(muros);
  // M2 · El nombre del GP en lonas por la cara interior de los muros.
  const lonas = montarLonasGP(opts.circuitoNombre ?? "Gran Premio", RECINTO_ANCHO, RECINTO_FONDO);
  if (lonas) scene.add(lonas.malla);
  yield;

  // 4b. Entorno por circuito (Bloque 7): cielo/hora local, focos, monumentos, bioma/vegetación, charcos y lluvia
  const entorno: ControlEntorno3D = crearEntornoPaddock({
    scene,
    renderer,
    sol,
    hemi,
    sueloMat,
    circuitoId,
    horaMin: horaMinActual,
    tiempo: tiempoActual,
    calidad,
    semilla: semillaEscena,
    estaVivo: () => vivo,
  });

  // 4c. Ambiente sonoro y altavoz del circuito (Bloque 7)
  const sonido: ControlSonidoPaddock = crearSonidoPaddock({
    contexto: {
      momento: opts.momento ?? "jueves",
      circuitoNombre: opts.circuitoNombre ?? "el circuito",
      sesionSiguiente: opts.sesionSiguiente,
      lluviaIntensidad: tiempoActual.lluviaIntensidad,
      vientoKmh: tiempoActual.vientoKmh,
      esNoche: entorno.luz.esNoche,
      enInterior: false,
    },
    enEspera,
    onAnuncio: (texto) => {
      if (opts.onAnuncioMegafonia) opts.onAnuncioMegafonia(texto);
      else opts.onAviso?.(`📢 ${texto}`);
    },
  });

  yield;
  // 5. Rejilla A* (1 m) + montaje del recinto desde data/paddock.json con InstancedMesh
  const rejilla: RejillaNav = crearRejilla(RECINTO_ANCHO, RECINTO_FONDO, 1);
  bloquearCaja(rejilla, -RECINTO_ANCHO / 2, -RECINTO_FONDO / 2, RECINTO_ANCHO / 2, -RECINTO_FONDO / 2 + 2, 0);
  bloquearCaja(rejilla, -RECINTO_ANCHO / 2, RECINTO_FONDO / 2 - 2, RECINTO_ANCHO / 2, RECINTO_FONDO / 2, 0);
  bloquearCaja(rejilla, -RECINTO_ANCHO / 2, -RECINTO_FONDO / 2, -RECINTO_ANCHO / 2 + 2, RECINTO_FONDO / 2, 0);
  bloquearCaja(rejilla, RECINTO_ANCHO / 2 - 2, -RECINTO_FONDO / 2, RECINTO_ANCHO / 2, RECINTO_FONDO / 2, 0);

  const plano = construirPlanoRecinto(equipos, equipoJugador, opts.ordenConstructores);
  camState.objetivo.set(plano.avatarInicio.x, 0, plano.avatarInicio.z);
  camAPie.posActual.set(plano.avatarInicio.x, 2.8, plano.avatarInicio.z + 5.4);
  camAPie.miraActual.set(plano.avatarInicio.x, 1.48, plano.avatarInicio.z);
  bloquearRecintoEnRejilla(rejilla, plano);
  // M1 · Vida en la calle: maletas, carros, cables, conos, vallas, palés, scooters y marcas en el asfalto.
  const planCalle = planificarCalle(plano, semillaEscena);
  for (const o of planCalle.objetos) {
    const caja = CAJAS_CALLE[o.tipo];
    if (caja && o.y === 0) bloquearPieza(rejilla, o.x, o.z, caja, o.rotY, 0.3);
  }
  yield;
  const calle = montarCalle(planCalle, calidad, calidad > 0);
  scene.add(calle.grupo);
  yield;
  // Precalcular AABBs de edificios altos para colisión de cámara orbital y modo a pie
  for (const item of plano.colocaciones) {
    const [lo, hi] = item.cajaFallback;
    if (hi[1] <= 1.8) continue;
    const c = Math.cos(item.rotY);
    const s = Math.sin(item.rotY);
    const xs = [lo[0], hi[0]];
    const zs = [lo[2], hi[2]];
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const lx of xs) {
      for (const lz of zs) {
        const wx = item.x + lx * c + lz * s;
        const wz = item.z - lx * s + lz * c;
        if (wx < minX) minX = wx;
        if (wx > maxX) maxX = wx;
        if (wz < minZ) minZ = wz;
        if (wz > maxZ) maxZ = wz;
      }
    }
    const margen = 0.55;
    cajasColisionCam.push({
      minX: minX - margen,
      maxX: maxX + margen,
      minZ: minZ - margen,
      maxZ: maxZ + margen,
      maxY: hi[1] + 0.4,
    });
  }

  let recinto: RecintoMontado | null = null;
  let pantallas: { dispose(): void } | null = null;
  const piezasTotal = plano.colocaciones.length;
  let interaccion: ControlInteraccion | null = null;

  /** Lo que enseñan las pantallas del paddock y de las salas. */
  const infoCrono = (): InfoPantallaCrono => {
    const porId = new Map(equipos.map((e) => [e.id, e]));
    return {
      gp: opts.circuitoNombre ?? "Gran Premio",
      sesion: opts.sesionSiguiente,
      horaMin: horaMinActual,
      lluvia: tiempoActual.lluviaIntensidad,
      vientoKmh: tiempoActual.vientoKmh,
      constructores: opts.partida?.rondas
        ? opts.partida.constructores.map((e) => ({ nombre: e.nombre, color: e.color, puntos: e.puntos }))
        : opts.ordenConstructores
          ?.map((id) => porId.get(id))
          .filter((e) => !!e)
          .map((e) => ({ nombre: e.nombre, color: e.color })),
      pilotos: opts.partida?.rondas
        ? opts.partida.pilotos.slice(0, 5).map((p) => ({ nombre: p.nombre, color: porId.get(p.equipoId)?.color ?? "#8a909b", puntos: p.puntos }))
        : undefined,
      ultimoGanador: opts.partida?.ultimaCarrera
        ? { nombre: opts.partida.ultimaCarrera.ganador, color: porId.get(opts.partida.ultimaCarrera.ganadorEquipoId)?.color ?? "#ffffff" }
        : undefined,
      equipoJugador: miEquipo.nombre,
      posicionPropia: opts.partida?.posicionPropia,
    };
  };

  // Montando por pasos, el recinto puede llegar antes de que esté definido lo que usa
  let acabaMontaje = () => {};
  const montada = new Promise<void>((r) => { acabaMontaje = r; });
  void montarRecinto3D(plano, calidad > 0, () => vivo, () => {
    interaccion?.fijarPuertas(plano.puertas);
  }, grupo => scene.add(grupo)).then(async (montado) => {
    await montada;
    if (!vivo) { montado.dispose(); return; }
    recinto = montado;
    if (!montado.grupo.parent) scene.add(montado.grupo);
    // M5 · Contenido de las pantallas de crono (GP, próxima sesión, hora, pista y constructores).
    pantallas = montarPantallasCrono(montado.grupo, infoCrono());
    montado.fijarSombras(calidad > 0);
    entorno.aplicarSobreRecinto(montado.grupo);
    if (compilando && !interiorActivo) post.compila(scene, camera, true); // a la vez que los demás, no detrás
  });

  const aplicarSombrasEdificios = (on: boolean) => {
    recinto?.fijarSombras(on);
  };

  yield;
  // 6. Indicador visual de destino (anillo pulsante + línea del camino A*)
  const destinoGrupo = new THREE.Group();
  destinoGrupo.visible = false;
  const destAro = new THREE.Mesh(
    new THREE.RingGeometry(0.35, 0.56, 28),
    new THREE.MeshBasicMaterial({ color: 0xffd84a, side: THREE.DoubleSide, forceSinglePass: true, transparent: true, opacity: 0.92 }),
  );
  destAro.rotation.x = -Math.PI / 2;
  destAro.position.y = 0.06;
  const destPulso = new THREE.Mesh(
    new THREE.RingGeometry(0.58, 0.72, 28),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, forceSinglePass: true, transparent: true, opacity: 0.65 }),
  );
  destPulso.rotation.x = -Math.PI / 2;
  destPulso.position.y = 0.05;
  destinoGrupo.add(destAro, destPulso);
  scene.add(destinoGrupo);

  const lineaMat = new THREE.LineBasicMaterial({ color: 0xffd84a, transparent: true, opacity: 0.55 });
  const lineaGeo = new THREE.BufferGeometry();
  const lineaCamino = new THREE.Line(lineaGeo, lineaMat);
  lineaCamino.visible = false;
  scene.add(lineaCamino);

  const mostrarCamino = (camino: Punto2D[]) => {
    if (!camino.length) {
      destinoGrupo.visible = false;
      lineaCamino.visible = false;
      return;
    }
    const avatarAct = interiorActivo ? interiorActivo.personajes.avatar : personajes.avatar;
    const fin = camino[camino.length - 1];
    destinoGrupo.position.set(fin.x, 0, fin.z);
    destinoGrupo.visible = true;
    const pts = [new THREE.Vector3(avatarAct.pos.x, 0.12, avatarAct.pos.z)];
    for (const p of camino) pts.push(new THREE.Vector3(p.x, 0.12, p.z));
    lineaCamino.geometry.dispose();
    lineaCamino.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    lineaCamino.visible = true;
  };

  // 7. Personajes (avatar = jefe real del equipo + jefes rivales con su ficha + resto de roles)
  const miEquipo = equipos.find((e) => e.id === equipoJugador) ?? equipos[0] ?? { id: "muro", nombre: "Equipo", color: "#e3261c", color2: "#ffffff" };
  // D1-D4: coche de exposición, banderas de los equipos, carritos eléctricos y arco de entrada
  const detalles = montarDetalles({
    equipos,
    equipoJugador: miEquipo,
    gpNombre: opts.circuitoNombre ?? "Gran Premio",
    rejilla,
    sombras: calidad > 0,
  });
  if (detalles) scene.add(detalles.grupo);

  // P3: lo que dice la gente al pasar a tu lado (según su rol, su equipo y cómo va la partida)
  const comentarios = crearComentarios(contenedor);
  const rngFrases = rngDe(semillaEscena * 97 + 13);
  const nombrePorEquipo = new Map(equipos.map((e) => [e.id, e.nombre]));
  const estadoFrases = {
    tono: opts.partida?.tono ?? "normal",
    tuEquipo: miEquipo.nombre,
    lider: opts.partida?.pilotos[0]?.nombre,
    ganador: opts.partida?.ultimaCarrera?.ganador,
    moral: opts.partida?.moral.length ? opts.partida.moral.reduce((s, m) => s + m.moral, 0) / opts.partida.moral.length : undefined,
  } as const;
  const pantallaPaddock = contenedor.closest(".pdk-screen");
  let jefeJugadorActual: JefeResuelto = jefeDeEquipo(miEquipo.id, {
    equipoPropio: opts.equipoPropio,
    jefeOverride: opts.jefeJugador,
  });
  const mapaJefes = jefesDeParrilla(equipos, {
    equipoPropio: opts.equipoPropio,
    jefesPorEquipo: opts.jefesPorEquipo,
  });

  // Con quién compartes la mesa de la sala de prensa: dos jefes rivales, los mismos todo el fin de semana
  const rivalesPrensa = equipos.filter((e) => e.id !== miEquipo.id && mapaJefes.has(e.id))
    .map((equipo, i) => ({ equipo, ficha: mapaJefes.get(equipo.id)!.ficha, orden: ((semillaEscena + 1) * (i + 3) * 7919) % 97 }))
    .sort((a, b) => a.orden - b.orden).slice(0, 2);

  // Los aficionados van aparte, uno por equipo al final: solo salen con la carga alta (25-40 personas).
  const rolesSinJefe: readonly RolPersonaje[] = TODOS_LOS_ROLES.filter((r) => r !== "jefe" && r !== "aficionado");
  const paletas: (Partial<import("./personajes").OpcionesPersonaje> & { color: string; color2: string; rol: RolPersonaje; equipoId?: string })[] = [];
  // P3: primero tus dos pilotos, cada uno con su fisio al lado (salen incluso con poca gente)
  for (const nombre of pilotosDeEquipo(miEquipo.id).slice(0, 2)) {
    const c2 = miEquipo.color2 ?? "#f4f4f4";
    paletas.push(
      { ...opcionesDePiloto(nombre, miEquipo.color, c2, { equipoId: miEquipo.id }), color: miEquipo.color, color2: c2, rol: "piloto", equipoId: miEquipo.id },
      { color: miEquipo.color, color2: c2, rol: "ingeniero", equipoId: miEquipo.id, acompana: true },
    );
  }
  // Primero los jefes rivales con su ficha visual real (para que se distingan en el paddock)
  for (const e of equipos) {
    if (e.id === miEquipo.id) continue;
    const jRival = mapaJefes.get(e.id);
    if (jRival) {
      paletas.push({
        ...opcionesDeJefe(jRival.ficha, e.color, e.color2 ?? "#f4f4f4", { equipoId: e.id }),
        color: e.color,
        color2: e.color2 ?? "#f4f4f4",
        rol: "jefe",
        equipoId: e.id,
      });
    }
  }
  // Resto de roles del paddock repartidos por los equipos
  equipos.forEach((e, i) => {
    paletas.push(
      { color: e.color, color2: e.color2 ?? "#f4f4f4", rol: rolesSinJefe[i % rolesSinJefe.length], equipoId: e.id },
      { color: e.color, color2: e.color2 ?? "#ffffff", rol: rolesSinJefe[(i + 3) % rolesSinJefe.length], equipoId: e.id },
    );
  });
  // M1: aficionados con la camiseta de su equipo y pase de invitado
  for (const e of equipos) paletas.push({ color: e.color, color2: e.color2 ?? "#ffffff", rol: "aficionado", equipoId: e.id });

  const prendaActual = () => prendaExterior({
    aire: opts.weather?.airT ?? (horaMinActual < 540 || horaMinActual > 1140 ? 16 : 23),
    vientoKmh: tiempoActual.vientoKmh,
    llueve: tiempoActual.llueve,
  });
  const personajes = new GestorPersonajes(
    rejilla,
    opcionesDeJefe(jefeJugadorActual.ficha, miEquipo.color, miEquipo.color2 ?? "#ffd84a", {
      esJugador: true,
      equipoId: miEquipo.id,
    }),
    paletas,
    semillaEscena,
    plano.avatarInicio,
    prendaActual(),
    nombrePorEquipo,
  );
  scene.add(personajes.raiz);
  // En pantallas táctiles repartir la creación de figurantes entre fotogramas.
  // Los encuentros con personajes concretos necesitan la plantilla completa al asignarse.
  let objetivoInicial = cantidad;
  if (!enEspera && !esEscritorio && !opts.encuentros?.length) cantidad = Math.min(12, cantidad);
  if (opts.partida?.reaccion) personajes.fijarAnimo(miEquipo.id, opts.partida.reaccion.tono);
  yield;
  if (enEspera) for (let n = 2; n < cantidad; n += 2) { personajes.fijarCantidad(n); yield; }
  personajes.fijarCantidad(cantidad);
  if (import.meta.env.DEV) Object.assign((window as unknown as { __pdkEscena: object }).__pdkEscena, { personajes });

  // Joystick virtual + botón contextual de interacción para el modo a pie (estilo GTA)
  const joystickHost = contenedor.parentElement ?? contenedor;
  const joystick: ControlJoystick = crearJoystickVirtual(joystickHost);
  joystick.fijarVisible(modoAPie && !enEspera);

  // J2: punto de mira en el centro (solo en primera persona)
  const miraEl = document.createElement("div");
  miraEl.className = "pdk-mira";
  miraEl.hidden = true;
  miraEl.setAttribute("aria-hidden", "true");
  contenedor.appendChild(miraEl);

  const actBtn = document.createElement("button");
  actBtn.type = "button";
  actBtn.className = "pdk-act-btn";
  actBtn.hidden = true;
  let accionCercana: (() => void) | null = null;
  actBtn.onclick = (ev) => {
    ev.stopPropagation();
    accionCercana?.();
  };
  joystickHost.appendChild(actBtn);

  const aplicarAgenda = (momento: MomentoFinDeSemana, lluvia: boolean, equipoGanador?: string) => {
    const agenda = new PlanificadorAgenda({
      momento,
      semilla: semillaEscena,
      lluvia,
      equipoGanador,
      plano,
      // P2: la prensa y la afición van donde hay noticia (tu garaje según cómo llegas, el líder del mundial)
      equipoJugador: miEquipo.id,
      tono: opts.partida?.tono,
      liderEquipoId: opts.partida?.liderEquipoId,
    });
    personajes.fijarAgenda(agenda);
  };
  yield;
  aplicarAgenda(opts.momento ?? "jueves", tiempoActual.llueve, opts.equipoGanador);
  yield;

  let modoMuestra = false;
  let muestraRoles: PersonajeInstancia[] = [];
  let muestraJefes: PersonajeInstancia[] = [];
  let animMuestra: AnimacionPersonaje = "parado";

  let encuentrosActuales: Encuentro[] = opts.encuentros ?? [];
  // Pilotos y jefes con nombre: salen con su aspecto y los colores de su equipo (no con los de un figurante cualquiera)
  const aspectoDeEncuentro = (e: Encuentro): Partial<OpcionesPersonaje> | undefined => {
    if (e.rolNpc === "periodista") return opcionesDePeriodista(e.quien);
    const eq = e.equipoId ? equipos.find((x) => x.id === e.equipoId) : undefined;
    if (!eq) return undefined;
    const c2 = eq.color2 ?? "#f4f4f4";
    if (e.tipo === "mi_piloto" || e.tipo === "piloto_rival") return opcionesDePiloto(e.quien, eq.color, c2, { equipoId: eq.id });
    if (e.tipo === "jefe_rival") return opcionesDeJefe(fichaVisualJefe(e.quien), eq.color, c2, { equipoId: eq.id });
    return undefined;
  };
  const asignarEncuentrosEscena = (lista: Encuentro[]) => {
    encuentrosActuales = lista;
    const pendientes = lista.filter((e) => e.resuelto === undefined);
    // J7: el invitado VIP sale de tu hospitality
    const hospPropia = plano.puertas.find((p) => p.sala === "hospitality")?.umbral;
    personajes.asignarEncuentros(
      pendientes.map((e, i) => ({
        id: e.id,
        rol: e.rolNpc,
        aspecto: aspectoDeEncuentro(e),
        posSugerida: e.rolNpc === "vip" && hospPropia ? hospPropia : plano.puntosCharla[i % Math.max(1, plano.puntosCharla.length)],
      })),
    );
    interaccion?.fijarEncuentros(lista);
  };

  // 7b. Gestor de interiores 3D (Bloque 4): carga bajo demanda, exterior congelado en memoria y fundido < 1 s
  let interiorActivo: InteriorMontado | null = null;
  const interioresCache = new Map<InteriorId, InteriorMontado>();
  let enTransicion = false;
  let recibimientoVisto = false;
  /** Segundos de recibimiento por ver: solo cuentan los que se está en el garaje. */
  let recibimientoQueda = 0;
  let camExteriorGuardada: { objetivo: Punto2D; distancia: number; azimut: number; inclinacion: number; seguir: boolean } | null = null;
  let puntoInteriorObjetivo: PuntoInteractivoInterior | null = null;
  let interiorBloqueadoHasta = 0;
  const ultimoToqueInt = new Map<string, number>();
  const chipsInterior = new Map<string, HTMLButtonElement>();
  const v3Int = new THREE.Vector3();

  const fadeEl = document.createElement("div");
  fadeEl.className = "pdk-fade";
  contenedor.appendChild(fadeEl);

  let capaInteriorPins: HTMLDivElement | null = null;
  if (opts.capaRotulos) {
    capaInteriorPins = document.createElement("div");
    capaInteriorPins.className = "pdk-pins-int";
    capaInteriorPins.hidden = true;
    opts.capaRotulos.parentElement?.insertBefore(capaInteriorPins, opts.capaRotulos.nextSibling);
  }

  const esperarMs = (ms: number) => new Promise<void>((res) => window.setTimeout(res, ms));

  const activarPuntoInterior = (p: PuntoInteractivoInterior) => {
    if (performance.now() < interiorBloqueadoHasta) return;
    interiorBloqueadoHasta = performance.now() + 600;
    puntoInteriorObjetivo = null;
    mostrarCamino([]);
    if (p.tipo === "puerta" && p.destino) {
      if (p.destino === "paddock") void salirAlPaddock();
      else void entrarInterior(p.destino, interiorActivo?.id ?? "paddock");
    } else if (p.tipo === "uso" && p.sala && p.seccion) {
      if (opts.onAbrirUso) {
        opts.onAbrirUso(p.sala, p.seccion, p.etiqueta);
      } else {
        opts.onAviso?.(`${p.icono} ${p.etiqueta}`);
      }
    }
  };

  const reconstruirChipsInterior = (montado: InteriorMontado | null) => {
    if (!capaInteriorPins) return;
    capaInteriorPins.innerHTML = "";
    chipsInterior.clear();
    if (!montado) {
      capaInteriorPins.hidden = true;
      return;
    }
    capaInteriorPins.hidden = false;
    for (const p of montado.puntos) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = p.tipo === "puerta" ? "pdk-pin puerta-int" : "pdk-pin uso";
      btn.style.setProperty("--pin-col", p.color);
      btn.dataset.intPin = p.id;
      btn.innerHTML = `<span class="ico">${p.icono}</span><span class="nm">${esc(p.etiqueta)}</span>`;
      btn.onclick = (ev) => {
        ev.stopPropagation();
        const ahora = performance.now();
        const prev = ultimoToqueInt.get(p.id) ?? 0;
        ultimoToqueInt.set(p.id, ahora);
        if (ahora - prev < 420) {
          activarPuntoInterior(p);
          return;
        }
        const av = montado.personajes.avatar.pos;
        if (Math.hypot(av.x - p.umbral.x, av.z - p.umbral.z) <= 1.8) {
          activarPuntoInterior(p);
          return;
        }
        puntoInteriorObjetivo = p;
        const c = montado.personajes.irA(p.umbral);
        mostrarCamino(c);
        camState.seguir = true;
      };
      capaInteriorPins.appendChild(btn);
      chipsInterior.set(p.id, btn);
    }
  };

  const entrarInterior = async (id: InteriorId, desde: "paddock" | InteriorId = "paddock") => {
    if (!vivo || enTransicion) return;
    if (camEncuentro) enfocarEncuentro(null);
    enTransicion = true;
    puntoInteriorObjetivo = null;
    mostrarCamino([]);
    const sinMov = reducedMotion();
    if (!sinMov) fadeEl.classList.add("on");

    const MAX_INTERIORES_CACHE = 2;
    const fadeP = sinMov ? Promise.resolve() : esperarMs(220);
    let montado = interioresCache.get(id) ?? null;
    if (montado) {
      // Refrescar orden LRU al volver a entrar
      interioresCache.delete(id);
      interioresCache.set(id, montado);
    } else {
      montado = await montarInterior3D({
        id,
        equipoJugador: miEquipo,
        fichaAvatar: jefeJugadorActual.ficha,
        ropaExterior: prendaActual(),
        calidad: Math.min(2, calidad) as CalidadPaddock,
        envTex: entornoInterior(id),
        rivales: rivalesPrensa,
        vecinos: equipos,
        reaccion: opts.partida?.reaccion,
        fase: entorno.luz.fase,
        pantallas: { crono: infoCrono(), trazado: CIRCUITS[circuitoId]?.puntos },
        semilla: semillaEscena,
        desde,
        estaVivo: () => vivo,
      });
      if (montado && vivo) {
        interioresCache.set(id, montado);
        // Desalojar LRU si se supera el límite de salas en VRAM móvil
        while (interioresCache.size > MAX_INTERIORES_CACHE) {
          let desalojado = false;
          for (const [claveAnt, salaAnt] of interioresCache.entries()) {
            if (claveAnt !== id && claveAnt !== interiorActivo?.id) {
              interioresCache.delete(claveAnt);
              salaAnt.dispose();
              desalojado = true;
              break;
            }
          }
          if (!desalojado) break;
        }
      }
    }
    await fadeP;

    if (!vivo) return;
    if (!montado) {
      fadeEl.classList.remove("on");
      enTransicion = false;
      opts.onAviso?.("No se pudo cargar el interior de la sala.");
      return;
    }

    if (!interiorActivo) {
      // Congelar estado de cámara exterior al entrar por primera vez
      camExteriorGuardada = {
        objetivo: { x: camState.objetivo.x, z: camState.objetivo.z },
        distancia: camState.distancia,
        azimut: camState.azimut,
        inclinacion: camState.inclinacion,
        seguir: camState.seguir,
      };
    }

    montado.situarEnEntrada(desde);
    montado.aplicarCalidad(Math.min(2, calidad) as CalidadPaddock, entornoInterior(id));

    // Mover indicadores de destino a la escena interior (el exterior queda congelado)
    montado.scene.add(destinoGrupo);
    montado.scene.add(lineaCamino);

    interiorActivo = montado;
    const factorPortrait = camera.aspect < 1 ? Math.min(2.25, 1.08 / Math.max(0.45, camera.aspect)) : 1;
    camState.objetivo.set(montado.camaraInicial.objetivo.x, 0, montado.camaraInicial.objetivo.z);
    camState.distancia = montado.camaraInicial.distancia * factorPortrait;
    camState.azimut = montado.camaraInicial.azimut;
    camState.inclinacion = montado.camaraInicial.inclinacion;
    camState.seguir = false;
    camAPie.azimut = montado.personajes.avatar.yaw + Math.PI;
    camAPie.iniciada = false;
    actualizarCamara(0.016);
    montado.actualizarMuroFrente(camera.position);

    if (opts.capaRotulos) opts.capaRotulos.hidden = true;
    reconstruirChipsInterior(montado);
    interiorBloqueadoHasta = performance.now() + 400;
    sonido.fijarEnInterior(true);
    opts.onCambioEscena?.(id, montado.config.titulo);
    // la pantalla sigue en negro: compilar ahora la sala en vez de dar el tirón al descubrirla
    await prepararShaders();
    if (!vivo) return;

    requestAnimationFrame(() => {
      fadeEl.classList.remove("on");
      enTransicion = false;
    });
    // el recibimiento dura un rato; después, cada uno a lo suyo
    const reaccion = opts.partida?.reaccion;
    if (id === "garaje" && reaccion && !recibimientoVisto) {
      recibimientoVisto = true;
      opts.onAviso?.(reaccion.aviso);
      recibimientoQueda = 18;
    }
  };

  const salirAlPaddock = async () => {
    if (!vivo || enTransicion || !interiorActivo) return;
    enTransicion = true;
    puntoInteriorObjetivo = null;
    mostrarCamino([]);
    const sinMov = reducedMotion();
    if (!sinMov) {
      fadeEl.classList.add("on");
      await esperarMs(220);
    }
    if (!vivo) return;

    scene.add(destinoGrupo);
    scene.add(lineaCamino);
    interiorActivo = null;

    reconstruirChipsInterior(null);
    if (opts.capaRotulos) opts.capaRotulos.hidden = false;
    if (camExteriorGuardada) {
      camState.objetivo.set(camExteriorGuardada.objetivo.x, 0, camExteriorGuardada.objetivo.z);
      camState.distancia = camExteriorGuardada.distancia;
      camState.azimut = camExteriorGuardada.azimut;
      camState.inclinacion = camExteriorGuardada.inclinacion;
      camState.seguir = camExteriorGuardada.seguir;
      camExteriorGuardada = null;
    }
    camAPie.azimut = personajes.avatar.yaw + Math.PI;
    camAPie.iniciada = false;
    actualizarCamara(0.016);
    interaccion?.alCerrarSala();
    sonido.fijarEnInterior(false);
    opts.onCambioEscena?.(null, null);

    requestAnimationFrame(() => {
      fadeEl.classList.remove("on");
      enTransicion = false;
    });
  };

  /** J2: en las vistas a pie, gira la cámara hacia un punto (quien te aborda, el sitio al que llegas). */
  const mirarHacia = (pt: Punto2D) => {
    if (!modoAPie) return;
    const av = personajes.avatar.pos;
    const dx = pt.x - av.x;
    const dz = pt.z - av.z;
    if (Math.hypot(dx, dz) < 0.05) return;
    camAPie.azimut = Math.atan2(-dx, -dz);
    camAPie.pitch = -0.08;
    camAPie.iniciada = false;
  };

  /** Enfoca la cámara en un plano medio 3/4 sobre un encuentro activo o devuelve el control normal. */
  const enfocarEncuentro = (encId: string | null) => {
    if (!encId || interiorActivo) {
      if (!camEncuentro) return;
      camEncuentro = null;
      aplicarProyeccion();
      if (opts.capaRotulos) opts.capaRotulos.style.visibility = "";
      joystick.fijarVisible(modoAPie);
      if (modoAPie) camAPie.iniciada = false;
      return;
    }
    const npcPos = personajes.posicionDeEncuentro(encId);
    if (!npcPos) {
      enfocarEncuentro(null);
      return;
    }
    const avPos = personajes.avatar.pos;
    if (modoAPie && primera) {
      // Primera persona: no se sale del cuerpo; se mira a la cara del interlocutor y la vista se cierra un poco.
      // Al terminar la charla se sigue mirándole (el azimut y el cabeceo quedan apuntando a él).
      // El cuerpo del avatar se encara con él (si no, el hombro propio tapa el plano)
      personajes.detenerAvatarHacia(encId);
      const sub = encuadreSubjetivo(avPos, npcPos);
      camAPie.azimut = sub.azimut;
      camAPie.pitch = sub.pitch;
      camEncuentro = {
        encId,
        posDest: new THREE.Vector3(...sub.pos),
        miraDest: new THREE.Vector3(...sub.mira),
        posActual: camera.position.clone(),
        miraActual: new THREE.Vector3(...sub.mira),
        iniciada: false,
        subjetiva: true,
      };
      punteros.clear();
      tapCandidato = null;
      if (opts.capaRotulos) opts.capaRotulos.style.visibility = "hidden";
      joystick.fijarVisible(false);
      actBtn.hidden = true;
      miraEl.hidden = true;
      aplicarProyeccion();
      return;
    }
    const { pos, mira } = calcularEncuadreEncuentro(
      avPos,
      npcPos,
      huecoPanel.lado === "derecha" ? 16 / 9 : Math.max(1, contenedor.clientWidth) / Math.max(1, contenedor.clientHeight),
    );
    const [rx, ry, rz] = cajasColisionCam.length
      ? recortarCamaraContraEdificios(mira[0], mira[1], mira[2], pos[0], pos[1], pos[2])
      : pos;
    camEncuentro = {
      encId,
      posDest: new THREE.Vector3(rx, ry, rz),
      miraDest: new THREE.Vector3(mira[0], mira[1], mira[2]),
      posActual: camera.position.clone(),
      miraActual: new THREE.Vector3(mira[0], mira[1], mira[2]),
      iniciada: false,
    };
    punteros.clear();
    tapCandidato = null;
    if (opts.capaRotulos) opts.capaRotulos.style.visibility = "hidden";
    joystick.fijarVisible(false);
    actBtn.hidden = true;
    miraEl.hidden = true;
    aplicarProyeccion();
  };

  // J3 · Viaje rápido con fundido corto (corte directo con reducedMotion). Te deja a 1,2 m del destino,
  // del lado por el que venías, mirándolo: así no apareces encima de una persona ni dentro de una puerta.
  let viajando = false;
  const viajarA = (destino: Punto2D, alLlegar?: () => void) => {
    if (viajando || enTransicion || interiorActivo) return;
    const av = personajes.avatar.pos;
    const d = Math.hypot(destino.x - av.x, destino.z - av.z) || 1;
    const k = Math.min(1.2, d) / d;
    const cerca = { x: destino.x + (av.x - destino.x) * k, z: destino.z + (av.z - destino.z) * k };
    const llegada = personajes.transitable(cerca) ? cerca : destino;
    const hacer = () => {
      personajes.teletransportarAvatar(llegada, destino);
      mirarHacia(destino);
      mostrarCamino([]);
      camState.seguir = true;
      camState.objetivo.set(llegada.x, 0, llegada.z);
      alLlegar?.();
    };
    if (reducedMotion()) {
      hacer();
      return;
    }
    viajando = true;
    fadeEl.classList.add("on");
    window.setTimeout(() => {
      if (!vivo) return;
      hacer();
      requestAnimationFrame(() => {
        fadeEl.classList.remove("on");
        viajando = false;
      });
    }, 230);
  };

  if (opts.capaRotulos) {
    interaccion = crearInteraccionPaddock({
      capaRotulos: opts.capaRotulos,
      capaEscena: contenedor,
      puertas: plano.puertas,
      encuentros: opts.encuentros,
      obtenerAvisos: opts.obtenerAvisos,
      obtenerPosEncuentro: (id) => personajes.posicionDeEncuentro(id),
      onIrA: (destino) => {
        // J3 · Viaje rápido: si el sitio queda lejos, fundido y apareces allí en vez de ir andando.
        const av = personajes.avatar.pos;
        if (Math.hypot(destino.x - av.x, destino.z - av.z) > DIST_VIAJE_RAPIDO) {
          viajarA(destino);
          return;
        }
        const camino = personajes.irA(destino);
        mostrarCamino(camino);
        camState.seguir = true;
      },
      onAbrirPuerta: (puerta) => {
        const destInt = interiorDesdePuerta(puerta.ancla);
        if (destInt) {
          interaccion?.alCerrarSala();
          void entrarInterior(destInt, "paddock");
          return;
        }
        opts.onAbrirPuerta?.(puerta);
      },
      onAbrirEncuentro: (enc) => {
        personajes.iniciarCharlaEncuentro(enc.id);
        opts.onAbrirEncuentro?.(enc);
      },
      onAsomarseGaraje: opts.onAsomarseGaraje,
      onAbrirReunion: () => opts.onReunion?.(),
      onAviso: opts.onAviso,
    });
  }
  if (opts.encuentros?.length) asignarEncuentrosEscena(opts.encuentros);
  yield;

  // 8. Calidad q0 / q1 / q2
  let escalaMovil = 1;
  const aplicarCalidad = (q: CalidadPaddock, automatica = false) => {
    calidad = q;
    const qBase = Math.min(2, q) as CalidadPaddock; // los módulos de escenario solo distinguen 0-2
    if (!automatica || q === 0) escalaMovil = 1;
    const shadows = q > 0;
    renderer.shadowMap.enabled = shadows;
    sol.castShadow = shadows;
    if (shadows) {
      const sz = q >= 2 ? 2048 : 1024;
      if (sol.shadow.mapSize.width !== sz) {
        sol.shadow.mapSize.set(sz, sz);
        if (sol.shadow.map) { sol.shadow.map.dispose(); sol.shadow.map = null; }
      }
    }
    personajes.fijarSombras(shadows);
    aplicarSombrasEdificios(shadows);
    calle.fijarCalidad(qBase);
    calle.fijarSombras(shadows);
    detalles?.fijarSombras(shadows);
    entorno.fijarCalidad(qBase);
    post.fijarCalidad(q);
    if (q >= 1) asegurarEnvHdr();
    else scene.environment = null;
    if (interiorActivo) interiorActivo.aplicarCalidad(qBase, entornoInterior(interiorActivo.id));
    redimensionar();
  };

  // 9. Redimensionado adaptable (móvil vertical, horizontal y escritorio)
  const redimensionar = () => {
    if (!vivo) return;
    const w = Math.max(1, contenedor.clientWidth);
    const h = Math.max(1, contenedor.clientHeight);
    aplicarProyeccion();
    const densidad = densidadPaddock(calidad, w, h, window.devicePixelRatio || 1, !esEscritorio, escalaMovil);
    if (renderer.getPixelRatio() !== densidad) renderer.setPixelRatio(densidad);
    renderer.setSize(w, h, false);
    const pr = renderer.getPixelRatio();
    post.fijarTamano(w * pr, h * pr);
  };
  const ro = new ResizeObserver(redimensionar);
  ro.observe(contenedor);
  aplicarCalidad(calidad);
  aplicarProyeccion();
  actualizarCamara();

  // 10. Interacción táctil y de ratón (estilo Los Sims)
  const raycaster = new THREE.Raycaster();
  const planoSuelo = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const ndc = new THREE.Vector2();
  const hitPt = new THREE.Vector3();

  const punteros = new Map<number, { x: number; y: number }>();
  let tapCandidato: { id: number; x0: number; y0: number; t0: number; boton: number } | null = null;
  let lastPinchDist = 0;
  let lastPinchAngle = 0;
  let lastMidX = 0;
  let lastMidY = 0;

  const clampObjetivo = () => {
    if (interiorActivo) {
      const lim = interiorActivo.limites;
      camState.objetivo.x = Math.max(lim.minX + 1, Math.min(lim.maxX - 1, camState.objetivo.x));
      camState.objetivo.z = Math.max(lim.minZ + 1, Math.min(lim.maxZ - 1, camState.objetivo.z));
      return;
    }
    const mx = RECINTO_ANCHO / 2 - 8;
    const mz = RECINTO_FONDO / 2 - 8;
    camState.objetivo.x = Math.max(-mx, Math.min(mx, camState.objetivo.x));
    camState.objetivo.z = Math.max(-mz, Math.min(mz, camState.objetivo.z));
  };

  const clampDistancia = (d: number) => {
    if (interiorActivo) {
      const fp = camera.aspect < 1 ? Math.min(2.25, 1.08 / Math.max(0.45, camera.aspect)) : 1;
      return Math.max(interiorActivo.camaraInicial.minDist, Math.min(interiorActivo.camaraInicial.maxDist * fp, d));
    }
    return Math.max(13, Math.min(95, d));
  };

  const panPantalla = (dxPx: number, dyPx: number) => {
    const escala = (camState.distancia * 1.15) / Math.max(300, contenedor.clientHeight);
    const cos = Math.cos(camState.azimut), sin = Math.sin(camState.azimut);
    // Derecha en pantalla = (cos, -sin); Arriba en pantalla = (-sin, -cos)
    camState.objetivo.x -= (dxPx * cos + dyPx * sin) * escala;
    camState.objetivo.z -= (-dxPx * sin + dyPx * cos) * escala;
    clampObjetivo();
    camState.seguir = false;
  };

  const dom = renderer.domElement;

  const onPointerDown = (e: PointerEvent) => {
    sonido.desbloquear();
    if (camEncuentro) return;
    dom.setPointerCapture?.(e.pointerId);
    punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (punteros.size === 1) {
      tapCandidato = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: performance.now(), boton: e.button };
    } else if (punteros.size === 2) {
      tapCandidato = null;
      const [a, b] = [...punteros.values()];
      lastPinchDist = Math.hypot(b.x - a.x, b.y - a.y);
      lastPinchAngle = Math.atan2(b.y - a.y, b.x - a.x);
      lastMidX = (a.x + b.x) / 2;
      lastMidY = (a.y + b.y) / 2;
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    if (camEncuentro) return;
    const prev = punteros.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    prev.x = e.clientX;
    prev.y = e.clientY;

    if (punteros.size === 1) {
      if (tapCandidato && Math.hypot(e.clientX - tapCandidato.x0, e.clientY - tapCandidato.y0) > 10) {
        tapCandidato = null;
      }
      if (!tapCandidato) {
        if (modoAPie && primera) {
          camAPie.azimut -= dx * 0.0055 * sensibilidad;
          camAPie.pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, camAPie.pitch - dy * 0.0042 * sensibilidad));
        } else if (modoAPie) {
          camAPie.azimut -= dx * 0.0075;
          camAPie.inclinacion = Math.max(0.16, Math.min(0.68, camAPie.inclinacion + dy * 0.0045));
        } else if (e.buttons === 2 || e.shiftKey) {
          camState.azimut -= dx * 0.007;
          camState.inclinacion = Math.max(0.24, Math.min(1.18, camState.inclinacion + dy * 0.005));
        } else {
          panPantalla(dx, dy);
        }
      }
    } else if (punteros.size === 2) {
      const [a, b] = [...punteros.values()];
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      if (lastPinchDist > 10 && dist > 10) {
        camState.distancia = clampDistancia(camState.distancia * (lastPinchDist / dist));
      }
      let dAng = ang - lastPinchAngle;
      while (dAng > Math.PI) dAng -= Math.PI * 2;
      while (dAng < -Math.PI) dAng += Math.PI * 2;
      if (Math.abs(dAng) < 0.4) camState.azimut -= dAng * 0.8;
      panPantalla(midX - lastMidX, midY - lastMidY);
      lastPinchDist = dist;
      lastPinchAngle = ang;
      lastMidX = midX;
      lastMidY = midY;
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    punteros.delete(e.pointerId);
    if (camEncuentro) return;
    if (tapCandidato && tapCandidato.id === e.pointerId && tapCandidato.boton === 0 && performance.now() - tapCandidato.t0 < 380) {
      const rect = dom.getBoundingClientRect();
      ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      if (raycaster.ray.intersectPlane(planoSuelo, hitPt)) {
        const pt = { x: hitPt.x, z: hitPt.z };
        if (interiorActivo) {
          // Comprobar si tocó cerca de un USO_ o PUERTA_ interior
          const av = interiorActivo.personajes.avatar.pos;
          let tocado: PuntoInteractivoInterior | null = null;
          for (const p of interiorActivo.puntos) {
            if (Math.hypot(pt.x - p.pos.x, pt.z - p.pos.z) < 1.7 || Math.hypot(pt.x - p.umbral.x, pt.z - p.umbral.z) < 1.4) {
              tocado = p;
              break;
            }
          }
          if (tocado) {
            if (Math.hypot(av.x - tocado.umbral.x, av.z - tocado.umbral.z) <= 2.2) {
              activarPuntoInterior(tocado);
            } else {
              puntoInteriorObjetivo = tocado;
              mostrarCamino(interiorActivo.personajes.irA(tocado.umbral));
              camState.seguir = true;
            }
          } else {
            puntoInteriorObjetivo = null;
            const camino = interiorActivo.personajes.irA(pt);
            mostrarCamino(camino);
            camState.seguir = true;
          }
        } else if (!interaccion?.probarToqueEnSuelo(pt, personajes.avatar.pos)) {
          const camino = personajes.irA(pt);
          mostrarCamino(camino);
          camState.seguir = true;
        }
      }
    }
    if (punteros.size < 2) lastPinchDist = 0;
    if (punteros.size === 0) tapCandidato = null;
  };

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    if (camEncuentro) return;
    const k = e.deltaY > 0 ? 1.1 : 0.91;
    camState.distancia = clampDistancia(camState.distancia * k);
  };

  const onContext = (e: MouseEvent) => e.preventDefault();

  dom.addEventListener("pointerdown", onPointerDown);
  dom.addEventListener("pointermove", onPointerMove);
  dom.addEventListener("pointerup", onPointerUp);
  dom.addEventListener("pointercancel", onPointerUp);
  dom.addEventListener("wheel", onWheel, { passive: false });
  dom.addEventListener("contextmenu", onContext);

  // 11. Bucle de animación + telemetría de rendimiento (FPS, draws, triángulos, memoria)
  const frustum = new THREE.Frustum();
  const projScreen = new THREE.Matrix4();
  const dts: number[] = [];
  let tiempoBajoFps = 0, tiempoFluido = 0;
  let prevT = performance.now();
  let lastReport = prevT;
  let raf = 0;

  const dispose = () => {
    if (!vivo) return;
    vivo = false;
    cancelAnimationFrame(raf);
    ro.disconnect();
    dom.removeEventListener("pointerdown", onPointerDown);
    dom.removeEventListener("pointermove", onPointerMove);
    dom.removeEventListener("pointerup", onPointerUp);
    dom.removeEventListener("pointercancel", onPointerUp);
    dom.removeEventListener("wheel", onWheel);
    dom.removeEventListener("contextmenu", onContext);
    if (opts.capaRotulos) opts.capaRotulos.style.visibility = "";
    camEncuentro = null;
    interaccion?.dispose();
    joystick.dispose();
    actBtn.remove();
    miraEl.remove();
    sonido.dispose();
    entorno.dispose();
    marcasViales.dispose();
    for (const m of interioresCache.values()) m.dispose();
    interioresCache.clear();
    capaInteriorPins?.remove();
    fadeEl.remove();
    recinto?.dispose();
    calle.dispose();
    detalles?.dispose();
    comentarios.dispose();
    lonas?.dispose();
    pantallas?.dispose();
    personajes.dispose();
    sueloGeo.dispose();
    sueloMat.dispose();
    texSuelo.dispose();
    texMuro?.dispose();
    muroGeo.dispose();
    muroMat.dispose();
    destAro.geometry.dispose();
    destAro.material.dispose();
    destPulso.geometry.dispose();
    destPulso.material.dispose();
    lineaCamino.geometry.dispose();
    lineaMat.dispose();
    for (const rt of envRTCache.values()) rt.dispose();
    envRTCache.clear();
    envRT = null;
    pmremGen?.dispose();
    pmremGen = null;
    post.dispose();
    sueltaEntornoDeSala(renderer);
    renderer.dispose();
    dom.remove();
  };

  const bucle = (now: number) => {
    if (!vivo) return;
    if (!contenedor.isConnected) { dispose(); return; }
    raf = requestAnimationFrame(bucle);
    const dt = Math.min(0.1, Math.max(0.001, (now - prevT) / 1000));
    prevT = now;

    if (preparando) dts.length = 0; // compilando: estos parones no cuentan para bajar la calidad
    dts.push(dt);
    if (dts.length > 60) dts.shift();

    // Control directo del modo a pie (estilo GTA) respetando la rejilla A* exterior y el NAV interior
    const gestorActivo = interiorActivo ? interiorActivo.personajes : personajes;
    if (modoAPie && !modoMuestra && !camEncuentro) {
      const entrada = joystick.leer();
      if (entrada.magnitud >= 0.05) {
        const dir = calcularDireccionMundo(entrada, camAPie.azimut);
        gestorActivo.moverAvatarDirecto(dir.vx, dir.vz, dt, dir.magnitud);
        if (destinoGrupo.visible) mostrarCamino([]);
        puntoInteriorObjetivo = null;
      }
      // J2: en primera persona el cuerpo mira siempre hacia donde miras (al bajar la vista ves tu frente).
      if (primera && camEncuentro?.subjetiva) {
        // Plano subjetivo de una charla: la vista (y con ella el cuerpo) sigue apuntando al interlocutor
        const av = gestorActivo.avatar.pos;
        const dx = camEncuentro.miraDest.x - av.x;
        const dz = camEncuentro.miraDest.z - av.z;
        if (dx * dx + dz * dz > 1e-4) camAPie.azimut = Math.atan2(-dx, -dz);
      }
      if (primera && gestorActivo.avatar.camino.length === 0) gestorActivo.orientarAvatar(yawDeAzimut(camAPie.azimut));
    } else if (!camEncuentro && camState.seguir) {
      if (reducedMotion()) {
        camState.objetivo.x = gestorActivo.avatar.pos.x;
        camState.objetivo.z = gestorActivo.avatar.pos.z;
      } else {
        const k = 1 - Math.exp(-dt * 4.5);
        camState.objetivo.x += (gestorActivo.avatar.pos.x - camState.objetivo.x) * k;
        camState.objetivo.z += (gestorActivo.avatar.pos.z - camState.objetivo.z) * k;
      }
      clampObjetivo();
    }
    // En el plano subjetivo de una charla la cámara sigue en los ojos: cabeza oculta, pero sin punto de mira
    const quiereCabezaOculta = modoAPie && primera && (!camEncuentro || !!camEncuentro.subjetiva);
    if (gestorActivo.cabezaOculta() !== quiereCabezaOculta) gestorActivo.fijarCabezaAvatarOculta(quiereCabezaOculta);
    const quiereMira = modoAPie && primera && !camEncuentro;
    if (miraEl.hidden === quiereMira) miraEl.hidden = !quiereMira;
    actualizarCamara(dt);

    // Botón contextual de acción cercana en modo a pie (puertas, objetos USO_ o garajes)
    if (modoAPie && !modoMuestra && !enTransicion && !camEncuentro) {
      const av = gestorActivo.avatar.pos;
      let etiquetaAct: string | null = null;
      let fnAct: (() => void) | null = null;
      // J2: lo que tienes delante (primera persona) o lo más cercano (tercera): puertas, objetos y personas.
      const cands: (CandidatoMirada & { etiqueta: string; fn: () => void })[] = [];
      if (interiorActivo) {
        for (const p of interiorActivo.puntos) {
          cands.push({ pos: p.umbral, alcance: 2.6, etiqueta: `${p.icono} ${p.etiqueta}`, fn: () => activarPuntoInterior(p) });
        }
        // J5: tu gente en tu garaje y tu hospitality
        const deTuEquipo = interiorActivo.id === "garaje" || interiorActivo.id.startsWith("hospitality");
        if (deTuEquipo && opts.onCharla) {
          for (const n of interiorActivo.personajes.npcsCerca(av, 3.2)) {
            if (n.rol === "ingeniero") {
              cands.push({ pos: n.pos, alcance: 3, etiqueta: "🎧 Charlar con tu ingeniero", fn: () => opts.onCharla?.("ingeniero", 0) });
            } else if (n.rol === "mecanico") {
              cands.push({ pos: n.pos, alcance: 3, etiqueta: "🔧 Animar a los mecánicos", fn: () => opts.onCharla?.("mecanicos", 0) });
            } else if (n.rol === "piloto") {
              cands.push({ pos: n.pos, alcance: 3, etiqueta: "🏎 Hablar con tu piloto", fn: () => opts.onCharla?.("piloto", n.ordenRol % 2) });
            }
          }
        }
      } else {
        for (const p of plano.puertas) {
          if (p.sala) {
            cands.push({
              pos: p.umbral,
              alcance: 3.6,
              etiqueta: `🚪 ${p.etiqueta}`,
              fn: () => {
                const destInt = interiorDesdePuerta(p.ancla);
                if (destInt) void entrarInterior(destInt, "paddock");
                else opts.onAbrirPuerta?.(p);
              },
            });
          } else if (p.reunion && opts.onReunion) {
            cands.push({ pos: p.umbral, alcance: 3.6, etiqueta: "🤫 Citar a alguien en secreto", fn: () => opts.onReunion?.() });
          } else if (p.esRival && p.equipoId && opts.onAsomarseGaraje) {
            cands.push({
              pos: p.umbral,
              alcance: 3.6,
              etiqueta: `👀 ${p.etiqueta}`,
              fn: () => opts.onAsomarseGaraje?.(p.equipoId!, p.equipoNombre ?? p.etiqueta),
            });
          }
        }
        // J5: corrillos con gente de un equipo rival: «Escuchar»
        if (opts.onEspiarCorrillo) {
          for (const c of personajes.corrillosActuales()) {
            const rival = c.equipos.find((id) => id !== equipoJugador);
            if (!rival) continue;
            const eq = equipos.find((e) => e.id === rival);
            if (!eq) continue;
            cands.push({
              pos: c.centro,
              alcance: 4,
              etiqueta: `👂 Escuchar a los de ${eq.nombre}`,
              fn: () => opts.onEspiarCorrillo?.(eq.id, eq.nombre),
            });
          }
        }
        if (opts.onAbrirEncuentro) {
          for (const enc of encuentrosActuales) {
            if (enc.resuelto !== undefined) continue;
            const pos = personajes.posicionDeEncuentro(enc.id);
            if (!pos) continue;
            cands.push({
              pos,
              alcance: 4,
              etiqueta: `${enc.icono} Hablar con ${enc.quien}`,
              fn: () => {
                personajes.iniciarCharlaEncuentro(enc.id);
                opts.onAbrirEncuentro?.(enc);
              },
            });
          }
        }
      }
      const idx = elegirObjetivoMirada(cands, av, primera ? adelanteDe(camAPie.azimut) : undefined);
      if (idx >= 0) {
        etiquetaAct = cands[idx].etiqueta;
        fnAct = cands[idx].fn;
      }
      if (etiquetaAct && fnAct) {
        accionCercana = fnAct;
        if (actBtn.textContent !== etiquetaAct) actBtn.textContent = etiquetaAct;
        actBtn.hidden = false;
      } else {
        accionCercana = null;
        actBtn.hidden = true;
      }
    } else if (!actBtn.hidden) {
      accionCercana = null;
      actBtn.hidden = true;
    }

    camera.updateMatrixWorld();
    projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projScreen);

    if (interiorActivo) {
      if (recibimientoQueda > 0 && interiorActivo.id === "garaje" && !enTransicion && (recibimientoQueda -= dt) <= 0) interiorActivo.terminarReaccion();
      interiorActivo.actualizarMuroFrente(camera.position);
      interiorActivo.personajes.actualizar(dt, camera, frustum, false);

      // Comprobar llegada a USO_ o PUERTA_ interior
      if (puntoInteriorObjetivo && now >= interiorBloqueadoHasta) {
        const av = interiorActivo.personajes.avatar.pos;
        if (Math.hypot(av.x - puntoInteriorObjetivo.umbral.x, av.z - puntoInteriorObjetivo.umbral.z) <= 1.8) {
          activarPuntoInterior(puntoInteriorObjetivo);
        }
      }

      // Proyectar rótulos de USO_ y PUERTA_ del interior
      if (capaInteriorPins && interiorActivo) {
        const ancho = contenedor.clientWidth;
        const alto = contenedor.clientHeight;
        for (const p of interiorActivo.puntos) {
          const btn = chipsInterior.get(p.id);
          if (!btn) continue;
          v3Int.set(p.pos.x, p.altura, p.pos.z);
          v3Int.project(camera);
          if (v3Int.z < -1 || v3Int.z > 1) {
            btn.style.display = "none";
            continue;
          }
          const sx = (v3Int.x * 0.5 + 0.5) * ancho;
          const sy = (-v3Int.y * 0.5 + 0.5) * alto;
          if (sx < -60 || sx > ancho + 60 || sy < 52 || sy > alto - 40) {
            btn.style.display = "none";
            continue;
          }
          const sxClamped = Math.max(72, Math.min(ancho - 72, sx));
          const syClamped = Math.max(80, sy);
          btn.style.display = "";
          btn.style.transform = `translate3d(${sxClamped.toFixed(1)}px, ${syClamped.toFixed(1)}px, 0) translate(-50%, -100%)`;
        }
      }
      comentarios.actualizar(now / 1000, camera, personajes.avatar.pos, 0, [], false);
    } else {
      // Centrar el volumen de sombras cerca del jugador/encuentro con texel-snapping para evitar shadow shimmering
      const focoSombras = camEncuentro
        ? { x: camEncuentro.miraDest.x, z: camEncuentro.miraDest.z }
        : modoAPie
          ? gestorActivo.avatar.pos
          : camState.objetivo;
      if (sol.castShadow) {
        const [sx, sy, sz] = entorno.luz.solPos;
        const mapSize = sol.shadow.mapSize.width || 1024;
        const texel = (2 * sLim) / mapSize;
        const snapX = Math.round(focoSombras.x / texel) * texel;
        const snapZ = Math.round(focoSombras.z / texel) * texel;
        sol.target.position.set(snapX, 0, snapZ);
        sol.position.set(snapX + sx, sy, snapZ + sz);
      }
      entorno.actualizar(dt, focoSombras, now);
      personajes.actualizar(dt, camera, frustum, modoMuestra);
      if (!reducedMotion()) recinto?.actualizar?.(now / 1000);
      detalles?.actualizar(now / 1000, dt, personajes.posicionesActivas(), tiempoActual.vientoKmh, !reducedMotion());
      {
        const av = personajes.avatar;
        const dialogo = !!pantallaPaddock?.querySelector(".pdk-dlg-wrap:not([hidden])");
        const cerca = modoAPie && !dialogo
          ? personajes.cercanosPara(av.pos, 5).map((c) => ({
            id: c.id,
            pos: c.pos,
            alto: c.alto,
            frase: () => fraseAlPasar(
              {
                rol: c.rol,
                propio: c.equipoId === miEquipo.id,
                rival: !!c.equipoId && c.equipoId === opts.partida?.rivalEquipoId,
                equipo: c.equipoId ? nombrePorEquipo.get(c.equipoId) : undefined,
              },
              estadoFrases,
              rngFrases,
            ),
          }))
          : [];
        comentarios.actualizar(now / 1000, camera, av.pos, av.yaw, cerca, modoAPie && !dialogo);
      }
      interaccion?.actualizar(camera, personajes.avatar.pos, contenedor.clientWidth, contenedor.clientHeight);
    }

    // Animar el marcador de destino (respetando reducedMotion) y ocultarlo cuando el avatar llega
    if (destinoGrupo.visible) {
      if (gestorActivo.avatar.camino.length === 0) {
        destinoGrupo.visible = false;
        lineaCamino.visible = false;
      } else if (!reducedMotion()) {
        const s = 1 + 0.28 * Math.sin(now * 0.007);
        destPulso.scale.set(s, s, 1);
        (destPulso.material as THREE.MeshBasicMaterial).opacity = 0.65 - 0.35 * Math.sin(now * 0.007);
      } else {
        destPulso.scale.set(1, 1, 1);
        (destPulso.material as THREE.MeshBasicMaterial).opacity = 0.55;
      }
    }

    {
      const l = entorno.luz;
      // V2: de noche la luz de entorno (cielo HDR) ilumina como una tarde: la luz la ponen focos y farolas
      if (scene.environment) scene.environmentIntensity = l.esNoche ? 0.2 : l.fase === "tarde" ? 0.45 : 0.52;
      post.fijarAmbiente({
        calido: l.fase === "tarde" ? 0.8 : 0,
        gris: tiempoActual.llueve ? 1 : Math.max(0, (tiempoActual.nubosidad - 0.5) * 1.6),
        noche: l.esNoche ? 1 : 0,
      });
    }
    if (!preparando) post.render(interiorActivo ? interiorActivo.scene : scene, camera);

    if (!modoMuestra && !interiorActivo && cantidad < objetivoInicial) {
      cantidad = Math.min(objetivoInicial, cantidad + 4);
      personajes.fijarCantidad(cantidad);
    }

    // Auto-degradación de calidad si fpsMedio < 28 durante 3 s consecutivos (presupuesto PWA móvil)
    if (dts.length >= 30 && calidad > 0) {
      let sumFps = 0;
      for (let i = 0; i < dts.length; i++) sumFps += dts[i];
      const fpsMedioAct = dts.length / Math.max(0.001, sumFps);
      // Antes de retirar gente, reducir el coste de los efectos de pantalla.
      // Dos umbrales y una recuperación lenta evitan oscilar entre resoluciones.
      tiempoFluido = fpsMedioAct > 52 && escalaMovil < 1 ? tiempoFluido + dt : 0;
      if (tiempoFluido > 9) {
        escalaMovil = Math.min(1, escalaMovil + .12);
        tiempoFluido = 0;
        redimensionar();
      }
      if (fpsMedioAct < 28 || (!esEscritorio && escalaMovil > .77 && fpsMedioAct < 42)) {
        tiempoBajoFps += dt;
        if (tiempoBajoFps >= 3.0) {
          tiempoBajoFps = 0;
          if (!esEscritorio && escalaMovil > .77) {
            escalaMovil -= .12;
            redimensionar();
          } else {
            const nuevaQ = (calidad - 1) as CalidadPaddock;
            aplicarCalidad(nuevaQ, true);
            const topeGente = LIMITE_POR_CALIDAD[nuevaQ];
            if (!modoMuestra && cantidad > topeGente) {
              objetivoInicial = cantidad = topeGente;
              personajes.fijarCantidad(cantidad);
            }
          }
        }
      } else {
        tiempoBajoFps = 0;
      }
    }

    if (opts.onMetricas && now - lastReport >= 250) {
      lastReport = now;
      const sum = dts.reduce((a, b) => a + b, 0);
      const avgDt = sum / dts.length;
      const maxDt = Math.max(...dts);
      const st = gestorActivo.estadisticas();
      const mem = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
      opts.onMetricas({
        fps: Math.round(1 / dt),
        fpsMedio: Math.round(1 / avgDt),
        fpsMin: Math.round(1 / maxDt),
        // Con posprocesado, renderer.info solo guarda la última pasada: se cuenta el dibujo de la escena
        llamadas: post.infoEscena().llamadas,
        triangulos: post.infoEscena().triangulos,
        geometrias: renderer.info.memory.geometries,
        texturas: renderer.info.memory.textures,
        memoriaMb: mem ? Math.round((mem.usedJSHeapSize / 1048576) * 10) / 10 : null,
        personajesActivos: st.activos,
        personajesVisibles: st.visibles,
        personajesAnimados: st.animados,
        calidad,
        piezasCargadas: recinto?.stats.piezasCargadas ?? 0,
        piezasTotal,
      });
    }
  };
  raf = requestAnimationFrame(bucle);
  acabaMontaje();
  acabaFase("Escenario");
  // Con el lienzo tapado: esperar un poco al cielo y a la gente, que cambian los shaders, y compilarlos sin parar la página.
  void Promise.race([Promise.all([calidad >= 1 ? cargarHdrPaddock(ficheroHdr(entorno.luz.fase)) : null, cargarRecursosV2()]), esperarMs(4000)])
    .then(() => { if (vivo) acabaFase("Personajes"); return prepararShaders(true); })
    .then(async () => {
      if (!vivo) return;
      acabaFase("Shaders");
      // Un solo dibujo y esperar a que acabe. Tapado, el navegador no frena el bucle y los fotogramas se amontonarían en la GPU.
      post.render(interiorActivo ? interiorActivo.scene : scene, camera);
      await esperaGpu(renderer, () => vivo, 5000);
      if (vivo) acabaFase("Primera imagen");
    })
    .finally(() => {
      preparando--;
      if (!vivo) return;
      listo = true;
      dom.style.opacity = "";
      if (enEspera) cancelAnimationFrame(raf);
      else opts.onListo?.();
      // La lluvia, los charcos y lo demás que estaba oculto, con el paddock ya a la vista y antes de que haga falta
      window.setTimeout(() => { if (vivo && !preparando && !interiorActivo) post.compila(scene, camera); }, 1000);
    });

  return {
    mostrar() {
      if (!enEspera || !vivo) return;
      enEspera = false;
      sonido.empezar();
      joystick.fijarVisible(modoAPie);
      if (!listo) return; // sigue la carga de siempre, con su aviso
      prevT = performance.now();
      dts.length = 0;
      post.render(scene, camera);
      raf = requestAnimationFrame(bucle);
      opts.onListo?.();
    },
    fijarCalidad(q, ajustarLimite = false) {
      aplicarCalidad(q);
      if (ajustarLimite) {
        objetivoInicial = cantidad = LIMITE_POR_CALIDAD[q];
        personajes.fijarCantidad(cantidad);
      }
    },
    fijarCantidad(n) {
      objetivoInicial = cantidad = Math.max(1, Math.min(40, Math.round(n)));
      personajes.fijarCantidad(cantidad);
    },
    centrarAvatar() {
      camState.seguir = true;
    },
    irA(destino) {
      const g = interiorActivo ? interiorActivo.personajes : personajes;
      const c = g.irA(destino);
      mostrarCamino(c);
      camState.seguir = true;
      return c;
    },
    entrarInterior(id) {
      return entrarInterior(id, interiorActivo?.id ?? "paddock");
    },
    salirAlPaddock() {
      return salirAlPaddock();
    },
    interiorActual() {
      return interiorActivo?.id ?? null;
    },
    fijarModoMuestra(on, anim) {
      modoMuestra = on;
      for (const j of muestraJefes) j.grupo.visible = false;
      if (on) {
        if (modoAPie) {
          modoAPie = false;
          aplicarProyeccion();
          joystick.fijarVisible(false);
          opts.onCambioModoAPie?.(false);
          opts.onCambioVista?.("arriba");
        }
        if (!muestraRoles.length) {
          muestraRoles = personajes.crearMuestraRoles(miEquipo.color, miEquipo.color2 ?? "#f4f4f4", { x: 0, z: -11 });
        }
        for (const m of muestraRoles) m.grupo.visible = true;
        if (anim) animMuestra = anim;
        for (const m of muestraRoles) personajes.reproducirAnimacion(m, animMuestra);
        camState.seguir = false;
        camState.objetivo.set(0, 0, -11);
        camState.distancia = 14;
        camState.azimut = 0;
        camState.inclinacion = 0.32;
      } else {
        for (const m of muestraRoles) m.grupo.visible = false;
        personajes.fijarCantidad(cantidad);
        camState.seguir = true;
        camState.distancia = 26;
        camState.azimut = 0.78;
        camState.inclinacion = 0.34;
      }
    },
    fijarModoMuestraJefes(on) {
      modoMuestra = on;
      for (const m of muestraRoles) m.grupo.visible = false;
      if (on) {
        if (modoAPie) {
          modoAPie = false;
          aplicarProyeccion();
          joystick.fijarVisible(false);
          opts.onCambioModoAPie?.(false);
          opts.onCambioVista?.("arriba");
        }
        if (!muestraJefes.length) {
          const lista = equipos.slice(0, 6).map((e) => {
            const j = mapaJefes.get(e.id) ?? jefeDeEquipo(e.id);
            return { nombre: j.nombre, color: e.color, color2: e.color2 ?? "#f4f4f4", ficha: j.ficha };
          });
          muestraJefes = personajes.crearMuestraJefes(lista, { x: 0, z: -11 });
        }
        for (const j of muestraJefes) {
          j.grupo.visible = true;
          personajes.reproducirAnimacion(j, "parado");
        }
        camState.seguir = false;
        camState.objetivo.set(0, 0, -11);
        camState.distancia = 9.5;
        camState.azimut = 0;
        camState.inclinacion = 0.16;
      } else {
        for (const j of muestraJefes) j.grupo.visible = false;
        personajes.fijarCantidad(cantidad);
        camState.seguir = true;
        camState.distancia = 26;
        camState.azimut = 0.78;
        camState.inclinacion = 0.34;
      }
    },
    fijarAnimacionMuestra(anim) {
      animMuestra = anim;
      for (const m of muestraRoles) personajes.reproducirAnimacion(m, anim);
    },
    fijarVista(vista) {
      const antes = vistaDe();
      if (antes === vista) return;
      const nuevaPrimera = vista === "primera";
      if (vista !== "arriba" && modoAPie) {
        // Entre primera y tercera: solo cambia la cámara.
        primera = nuevaPrimera;
        camAPie.iniciada = false;
        if (primera) camAPie.pitch = -0.1;
        aplicarProyeccion();
        opts.onCambioVista?.(vistaDe());
        return;
      }
      primera = nuevaPrimera;
      this.fijarModoAPie(vista !== "arriba");
    },
    vistaActual() {
      return vistaDe();
    },
    fijarSensibilidad(v) {
      sensibilidad = Math.max(0.3, Math.min(3, v));
    },
    fijarModoAPie(on) {
      if (modoAPie === on) return;
      modoAPie = on;
      aplicarProyeccion();
      joystick.fijarVisible(on);
      if (on) {
        if (modoMuestra) {
          modoMuestra = false;
          for (const m of muestraRoles) m.grupo.visible = false;
          for (const j of muestraJefes) j.grupo.visible = false;
          personajes.fijarCantidad(cantidad);
        }
        const av = (interiorActivo ? interiorActivo.personajes : personajes).avatar;
        camAPie.azimut = av.yaw + Math.PI;
        camAPie.inclinacion = interiorActivo ? 0.30 : 0.26;
        camAPie.pitch = -0.1;
        camAPie.iniciada = false;
      } else {
        camState.seguir = true;
        actBtn.hidden = true;
        accionCercana = null;
      }
      opts.onCambioModoAPie?.(on);
      opts.onCambioVista?.(vistaDe());
    },
    estaEnModoAPie() {
      return modoAPie;
    },
    fijarJefeAvatar(nombre, color, color2) {
      const ficha = fichaVisualJefe(nombre);
      jefeJugadorActual = {
        nombre: ficha.nombre,
        equipoId: miEquipo.id,
        esInterino: /interin/i.test(ficha.nombre),
        ficha,
      };
      const col1 = color ?? miEquipo.color;
      const col2 = color2 ?? miEquipo.color2 ?? "#ffd84a";
      personajes.actualizarAvatar(
        opcionesDeJefe(ficha, col1, col2, { esJugador: true, equipoId: miEquipo.id }),
      );
      for (const m of interioresCache.values()) {
        m.actualizarJefeAvatar(ficha, col1, col2);
      }
      opts.onCambioJefe?.(jefeJugadorActual);
      return jefeJugadorActual;
    },
    jefeActual() {
      return jefeJugadorActual;
    },
    fijarAmbiente(momento, lluvia, equipoGanador, horaMin) {
      if (typeof horaMin === "number") horaMinActual = horaMin;
      tiempoActual = derivarTiempoPaddock({
        lluvia,
        lluviaIntensidad: lluvia ? Math.max(0.65, tiempoActual.lluviaIntensidad) : 0,
        nubosidad: lluvia ? 0.82 : 0.18,
      });
      personajes.fijarPrenda(prendaActual());
      interioresCache.get("hospitality_terraza")?.personajes.fijarPrenda(prendaActual());
      entorno.fijarEstado(horaMinActual, tiempoActual, recinto?.grupo ?? null);
      if (calidad >= 1) asegurarEnvHdr(entorno.luz.fase);
      sonido.actualizarContexto({
        momento,
        lluviaIntensidad: tiempoActual.lluviaIntensidad,
        vientoKmh: tiempoActual.vientoKmh,
        esNoche: entorno.luz.esNoche,
      });
      aplicarAgenda(momento, tiempoActual.llueve, equipoGanador);
    },
    fijarSilencioSonido(silenciado) {
      sonido.fijarSilencio(silenciado);
    },
    estaSilenciado() {
      return sonido.estaSilenciado();
    },
    anunciarMegafonia() {
      return sonido.anunciarAhora();
    },
    viajarAEncuentro(encId, alLlegar) {
      if (interiorActivo) return false;
      const pos = personajes.posicionDeEncuentro(encId);
      if (!pos) return false;
      viajarA(pos, alLlegar);
      return true;
    },
    perseguirConEncuentro(encId) {
      return personajes.perseguirAvatar(encId);
    },
    distanciaEncuentro(encId) {
      if (interiorActivo) return null;
      return personajes.distanciaEncuentroAvatar(encId);
    },
    abordarConEncuentro(encId) {
      personajes.detenerAvatarHacia(encId);
      personajes.iniciarCharlaEncuentro(encId);
      const pos = personajes.posicionDeEncuentro(encId);
      if (pos) mirarHacia(pos);
    },
    aplazarEncuentro(encId) {
      personajes.terminarCharlaEncuentro(encId);
    },
    soltarEncuentro(encId) {
      personajes.soltarEncuentro(encId);
    },
    fijarHuecoPanel(lado, px) {
      huecoPanel = { lado, px: Math.max(0, px) };
      if (camEncuentro) aplicarProyeccion();
    },
    decirEncuentro(encId, texto) {
      personajes.decirEncuentro(encId, texto);
    },
    enfocarEncuentro(encId) {
      enfocarEncuentro(encId);
    },
    fijarEncuentros(lista) {
      asignarEncuentrosEscena(lista);
    },
    refrescarAvisos() {
      interaccion?.refrescarAvisos();
    },
    alCerrarSala() {
      interaccion?.alCerrarSala();
      interiorBloqueadoHasta = performance.now() + 500;
    },
    conversaciones() {
      return personajes.conversaciones();
    },
    personas() {
      return personajes.listado();
    },
    mirarHacia(pt) {
      mirarHacia(pt);
    },
    estado() {
      const av = interiorActivo ? interiorActivo.personajes.avatar.pos : personajes.avatar.pos;
      return {
        calidad,
        cantidad,
        seguir: camState.seguir,
        avatar: { x: av.x, z: av.z },
        interior: interiorActivo?.id ?? null,
        modoAPie,
        jefe: jefeJugadorActual.nombre,
        camara: [camera.position.x, camera.position.y, camera.position.z],
        limites: interiorActivo?.limites ?? null,
      };
    },
    dispose,
  };
}
