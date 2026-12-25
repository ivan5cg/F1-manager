// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// Interiores completos del paddock (Bloque 4 de PLAN-PADDOCK-3D.md):
// carga bajo demanda cada sala con cargaPieza("paddock", "interiores/<sala>"), construye la rejilla A*
// desde la malla NAV descontando los muebles fijos, oculta MURO_frente cuando la cámara está fuera,
// coloca los dos monoplazas en COCHE_1 y COCHE_2 del garaje, sienta/coloca al personal en los SITIO_*
// y expone los puntos interactivos USO_* y PUERTA_* (paddock, hospitality_terraza, hospitality_baja).
import { TABURETES_BARRA, decorarSala } from "./decoradoSalas3d";
import { cargarRecursosV2 } from "./personajesV2";
import { puestosReaccion, semblante, type ReaccionEquipo } from "./reacciones";
import * as THREE from "three";
import interioresJson from "../../data/interiores.json";
import { montarPantallasSala, type InfoPantallasSala } from "./pantallasSala3d";
import escenasJson from "../../data/escenas.json";
import { cargaPieza, clonaPieza, pintaEquipo, anclas, ancla, navDe } from "../ui/kit3d";
import {
  SECOND,
  carGeometry,
  wheelGeometry,
  makeCarMaterial,
  makeWheelMaterial,
  llantasEstaticas,
  liveryTexture,
  loadCarAssets,
} from "../ui/car3d";
import type { SalaId } from "../ui/salas/comun";
import {
  crearRejillaDesdeNav,
  celdaTransitableCercana,
  aMundo,
  type RejillaNav,
  type Punto2D,
  type Triangulo2D,
  type Obstaculo2D,
} from "./navegacion";
import {
  GestorPersonajes,
  opcionesDeJefe,
  type AnimacionPersonaje,
  type RolPersonaje,
  type GeneroPersonaje,
  type OpcionesPersonaje,
} from "./personajes";
import { opcionesDePiloto, pilotosDeEquipo } from "./pilotos";
import type { FichaVisualJefe } from "./jefes";
import type { CalidadPaddock, EquipoPaddock } from "./escena";

export type InteriorId =
  | "garaje"
  | "hospitality_baja"
  | "hospitality_terraza"
  | "oficina_tecnica"
  | "sala_prensa"
  | "direccion_carrera";

/** Escenas de fuera de temporada y del GP (bloque 8 y PLAN-PADDOCK-GP): se montan con el mismo motor que los interiores. */
export type EscenaId = "gala" | "mercado" | "presentacion" | "zona_mixta" | "fabrica";

/** Cualquier sala cerrada del paddock que se monta con montarInterior3D: interior o escena. */
export type SalaPaddockId = InteriorId | EscenaId;

/** Un ancla SITIO_* ya colocada en el mundo (para que quien monta la escena ponga a la gente a su manera). */
export interface SitioMundo {
  nombre: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface UsoInteriorConfig {
  etiqueta: string;
  icono: string;
  sala: SalaId;
  seccion: string;
  altura: number;
}

export interface PuertaInteriorConfig {
  /** "salida": sale de una escena de fuera de temporada (lo resuelve quien la abre). */
  destino: "paddock" | "salida" | InteriorId;
  etiqueta: string;
  icono: string;
  altura: number;
}

export interface ConfigInterior {
  clave: string;
  titulo: string;
  subtitulo: string;
  salaBase: SalaId;
  tieneMuroFrente: boolean;
  puertaEntrada: string;
  umbralEntrada: [number, number];
  camara: {
    objetivo: [number, number];
    distancia: number;
    minDist: number;
    maxDist: number;
    azimut: number;
    inclinacion: number;
  };
  maxNpcsPorCalidad: [number, number, number];
  usos: Record<string, UsoInteriorConfig>;
  puertas: Record<string, PuertaInteriorConfig>;
  obstaculos: Obstaculo2D[];
}

export interface PuntoInteractivoInterior {
  id: string;
  tipo: "uso" | "puerta";
  ancla: string;
  etiqueta: string;
  icono: string;
  pos: Punto2D;
  umbral: Punto2D;
  altura: number;
  color: string;
  sala?: SalaId;
  seccion?: string;
  destino?: "paddock" | "salida" | InteriorId;
}

export interface InteriorMontado {
  id: SalaPaddockId;
  config: ConfigInterior;
  scene: THREE.Scene;
  rejilla: RejillaNav;
  personajes: GestorPersonajes;
  puntos: PuntoInteractivoInterior[];
  limites: { minX: number; maxX: number; minZ: number; maxZ: number };
  camaraInicial: {
    objetivo: Punto2D;
    distancia: number;
    minDist: number;
    maxDist: number;
    azimut: number;
    inclinacion: number;
  };
  /** Oculta MURO_frente cuando la cámara queda en el exterior (+Z) de la sala. */
  actualizarMuroFrente: (camPos: THREE.Vector3) => void;
  /** Ajusta sombras y HDR de la escena interior según la calidad activa. */
  aplicarCalidad: (q: CalidadPaddock, envTex: THREE.Texture | null) => void;
  /** Recoloca al avatar en el umbral de la puerta desde la que se entra. */
  situarEnEntrada: (desde?: "paddock" | InteriorId) => void;
  /** Acaba el recibimiento del garaje: cada uno vuelve andando a su trabajo. */
  terminarReaccion: () => void;
  /** Los coches colocados en las anclas COCHE_* (null si la sala no tiene). */
  grupoCoches: THREE.Group | null;
  /** Cambia la librea (y el segundo color) de esos coches al momento: la presentación del coche. */
  cambiarLibrea: (librea: EquipoPaddock["librea"], color2?: string) => void;
  /** Las anclas SITIO_* de la sala en coordenadas de mundo, en orden. */
  sitios: SitioMundo[];
  /** Un ancla cualquiera de la sala en coordenadas de mundo (con su giro), o null. */
  anclaMundo: (nombre: string) => SitioMundo | null;
  /** Actualiza el aspecto 3D del avatar si cambia el jefe del equipo. */
  actualizarJefeAvatar: (ficha: FichaVisualJefe, color?: string, color2?: string) => void;
  dispose: () => void;
}

const PUERTA_MAP = interioresJson.puertaAInterior as Record<string, InteriorId>;
const SALAS_CFG = interioresJson.salas as unknown as Record<InteriorId, ConfigInterior>;
const ESCENAS_CFG = escenasJson.escenas as unknown as Record<EscenaId, ConfigInterior>;

export const TODOS_LOS_INTERIORES: readonly InteriorId[] = [
  "garaje",
  "hospitality_baja",
  "hospitality_terraza",
  "oficina_tecnica",
  "sala_prensa",
  "direccion_carrera",
] as const;

/** Devuelve el interior asociado a un ancla PUERTA_* (o null si no lleva a un interior 3D). */
export function interiorDesdePuerta(nombreAncla?: string): InteriorId | null {
  if (!nombreAncla) return null;
  return PUERTA_MAP[nombreAncla] ?? null;
}

/** Devuelve la configuración de un interior. */
export function configInterior(id: SalaPaddockId): ConfigInterior {
  return (SALAS_CFG as Record<string, ConfigInterior>)[id] ?? (ESCENAS_CFG as Record<string, ConfigInterior>)[id];
}

/** Determina el rol y la animación adecuados para un ancla SITIO_* dentro de cada sala. */
export function rolYAnimacionDeSitio(
  nombreSitio: string,
  interiorId: SalaPaddockId,
  indice: number,
): { rol: RolPersonaje; animacion: AnimacionPersonaje } {
  // escenas de fuera de temporada (bloque 8)
  if (nombreSitio.startsWith("SITIO_presentador")) return { rol: "fia", animacion: "hablar" };
  if (nombreSitio.startsWith("SITIO_premiado")) return { rol: "piloto", animacion: "celebrar" };
  if (nombreSitio.startsWith("SITIO_piloto")) return { rol: "piloto", animacion: indice % 2 === 0 ? "hablar" : "parado" };
  if (nombreSitio.startsWith("SITIO_mecanico")) {
    return { rol: "mecanico", animacion: indice % 2 === 0 ? "mecanico" : "agachado" };
  }
  if (nombreSitio.startsWith("SITIO_ingeniero")) {
    return { rol: "ingeniero", animacion: indice % 2 === 0 ? "interactuar" : "parado" };
  }
  if (nombreSitio.startsWith("SITIO_director_tecnico")) {
    return { rol: "ingeniero", animacion: "sentado_hablar" };
  }
  if (nombreSitio.startsWith("SITIO_comisario")) {
    return { rol: "fia", animacion: indice === 1 ? "sentado_hablar" : "sentado" };
  }
  if (nombreSitio.startsWith("SITIO_periodista")) {
    return { rol: "periodista", animacion: indice % 4 === 0 ? "sentado_hablar" : "sentado" };
  }
  if (nombreSitio.startsWith("SITIO_ponente")) {
    return { rol: indice === 1 ? "piloto" : "jefe", animacion: "sentado_hablar" };
  }
  if (nombreSitio.startsWith("SITIO_camarero")) {
    return { rol: "vip", animacion: "parado" };
  }
  if (nombreSitio.startsWith("SITIO_de_pie")) {
    if (interiorId === "hospitality_baja") {
      return { rol: indice === 0 ? "piloto" : "vip", animacion: indice === 0 ? "sentado_hablar" : "sentado" };
    }
    if (interiorId === "hospitality_terraza") {
      return { rol: indice === 0 ? "piloto" : "vip", animacion: "parado" };
    }
    const esPiloto = interiorId.startsWith("hospitality") && indice === 0;
    return { rol: esPiloto ? "piloto" : "vip", animacion: indice % 2 === 0 ? "hablar" : "parado" };
  }
  // SITIO_sentado_*
  if (interiorId === "garaje" || interiorId === "oficina_tecnica") {
    return { rol: "ingeniero", animacion: "sentado" };
  }
  if (interiorId.startsWith("hospitality") && indice < 2) {
    return { rol: "piloto", animacion: indice === 0 ? "sentado_hablar" : "sentado" };
  }
  return { rol: "vip", animacion: indice % 3 === 0 ? "sentado_hablar" : "sentado" };
}

/** Dónde trabaja cada mecánico del garaje: metros a lo largo del coche (hacia el morro) y a un lado. */
const PUESTOS_MECANICOS: Record<string, { coche: number; largo: number; lado: number; animacion: AnimacionPersonaje }> = {
  SITIO_mecanico_1: { coche: 0, largo: -1.7, lado: -1.85, animacion: "agachado" },
  SITIO_mecanico_2: { coche: 0, largo: -0.5, lado: 1.3, animacion: "mecanico" },
  SITIO_mecanico_3: { coche: 1, largo: -1.7, lado: -1.85, animacion: "agachado" },
  SITIO_mecanico_4: { coche: 1, largo: -0.5, lado: 1.3, animacion: "mecanico" },
  SITIO_mecanico_5: { coche: 0, largo: 1.8, lado: -1.8, animacion: "agachado" },
  SITIO_mecanico_6: { coche: 1, largo: 1.8, lado: -1.8, animacion: "agachado" },
};

/** Extrae los triángulos proyectados en el plano XZ de la malla NAV en coordenadas de mundo. */
export function extraerTriangulosNav(navMesh: THREE.Mesh): Triangulo2D[] {
  navMesh.updateWorldMatrix(true, false);
  const geo = navMesh.geometry as THREE.BufferGeometry;
  const pos = geo.attributes.position;
  if (!pos) return [];
  const idx = geo.index;
  const mat = navMesh.matrixWorld;
  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const out: Triangulo2D[] = [];

  if (idx) {
    for (let i = 0; i < idx.count; i += 3) {
      v0.fromBufferAttribute(pos, idx.getX(i)).applyMatrix4(mat);
      v1.fromBufferAttribute(pos, idx.getX(i + 1)).applyMatrix4(mat);
      v2.fromBufferAttribute(pos, idx.getX(i + 2)).applyMatrix4(mat);
      out.push([v0.x, v0.z, v1.x, v1.z, v2.x, v2.z]);
    }
  } else {
    for (let i = 0; i < pos.count; i += 3) {
      v0.fromBufferAttribute(pos, i).applyMatrix4(mat);
      v1.fromBufferAttribute(pos, i + 1).applyMatrix4(mat);
      v2.fromBufferAttribute(pos, i + 2).applyMatrix4(mat);
      out.push([v0.x, v0.z, v1.x, v1.z, v2.x, v2.z]);
    }
  }
  return out;
}

/** Extrae el yaw (en radianes) del eje +Z mundial de un ancla del contrato. */
function yawDeAncla(obj: THREE.Object3D): number {
  const q = new THREE.Quaternion();
  obj.getWorldQuaternion(q);
  const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
  return Math.atan2(dir.x, dir.z);
}

/** Lo más que espera una sala a los modelos de la gente (ms). */
const ESPERA_GENTE_MS = 8000;

/** Quita de una sala los triángulos que caen enteros dentro de alguna caja [x0, y0, z0, x1, y1, z1]. */
function quitaTrozos(obj: THREE.Object3D, cajas: number[][]): { dispose(): void } {
  const nuevas: THREE.BufferGeometry[] = [], zonas = cajas.map((c) => new THREE.Box3(new THREE.Vector3(c[0], c[1], c[2]), new THREE.Vector3(c[3], c[4], c[5]))), v = new THREE.Vector3();
  obj.updateMatrixWorld(true);
  obj.traverse((m: any) => {
    if (!m.isMesh || m.isInstancedMesh || m.name === "NAV") return;
    const p = m.geometry.attributes.position, idx = m.geometry.index, n = idx ? idx.count : p.count, i = (k: number) => (idx ? idx.getX(k) : k);
    const dentro = Array.from({ length: p.count }, (_, k) => { v.fromBufferAttribute(p, k).applyMatrix4(m.matrixWorld); return zonas.reduce((a, z, j) => (z.containsPoint(v) ? a | (1 << j) : a), 0); });
    const queda: number[] = [];
    for (let k = 0; k < n; k += 3) if (!(dentro[i(k)] & dentro[i(k + 1)] & dentro[i(k + 2)])) queda.push(i(k), i(k + 1), i(k + 2));
    if (queda.length === n) return;
    m.geometry = m.geometry.clone();
    m.geometry.setIndex(queda);
    nuevas.push(m.geometry);
  });
  return { dispose: () => nuevas.forEach((g) => g.dispose()) };
}

/** Construye los dos monoplazas reales del equipo del jugador en COCHE_1 y COCHE_2 (usando car3d.ts). */
function montarCochesEnGaraje(
  equipo: EquipoPaddock,
  anclasCoches: THREE.Object3D[],
  calidad: CalidadPaddock,
  estaVivo: () => boolean,
): { grupo: THREE.Group; fijarSombras: (on: boolean) => void; cambiarLibrea: (l: EquipoPaddock["librea"], color2?: string) => void; dispose: () => void } {
  const sombras = calidad > 0;
  const texSize = calidad <= 1 ? 512 : 1024;
  const grupo = new THREE.Group();
  grupo.name = "garaje_coches";
  if (!anclasCoches.length) return { grupo, fijarSombras: () => {}, cambiarLibrea: () => {}, dispose: () => {} };

  const color2 = equipo.librea?.color2 ?? equipo.color2 ?? (SECOND as Record<string, string>)[equipo.id] ?? "#f4f4f4";
  const U = { uFlood: { value: 0 }, uLight: { value: 0 } };
  let tex = liveryTexture([{ id: equipo.id, nombre: equipo.nombre, color: equipo.color, librea: equipo.librea }], texSize);
  const mat = makeCarMaterial(tex, U);
  const wmat = makeWheelMaterial();

  let geo = carGeometry(true);
  let wgeo = wheelGeometry(true);
  const col = new THREE.Color();
  const col2 = new THREE.Color(color2);
  const colHelm1 = new THREE.Color("#eceef2");
  const colHelm2 = new THREE.Color(equipo.color);

  const prepararGeo = (g: THREE.BufferGeometry) => {
    const n = anclasCoches.length;
    const aCol2 = new Float32Array(n * 3);
    const aCarData = new Float32Array(n * 4);
    const aHelm = new Float32Array(n * 3);
    const aHelm2 = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      aCol2.set([col2.r, col2.g, col2.b], i * 3);
      // [liveryIdx, damage, ...]: índice 0 usa la primera franja de liveryTexture([equipo])
      aCarData.set([(equipo.id === "ferrari" || equipo.id === "mclaren") && i % 2 ? 0.25 : 0, 0, 0, 0], i * 4);
      aHelm.set([colHelm1.r, colHelm1.g, colHelm1.b], i * 3);
      aHelm2.set([colHelm2.r, colHelm2.g, colHelm2.b], i * 3);
    }
    g.setAttribute("aCol2", new THREE.InstancedBufferAttribute(aCol2, 3));
    g.setAttribute("aCarData", new THREE.InstancedBufferAttribute(aCarData, 4));
    g.setAttribute("aHelm", new THREE.InstancedBufferAttribute(aHelm, 3));
    g.setAttribute("aHelm2", new THREE.InstancedBufferAttribute(aHelm2, 3));
  };
  prepararGeo(geo);

  const cars = new THREE.InstancedMesh(geo, mat, anclasCoches.length);
  cars.castShadow = sombras;
  cars.receiveShadow = true;

  llantasEstaticas(wgeo, anclasCoches.map(() => equipo));
  const wheels = new THREE.InstancedMesh(wgeo, wmat, anclasCoches.length * 4);
  wheels.castShadow = sombras;
  wheels.receiveShadow = true;

  const wheelOffsets: [number, number, number][] = [
    [1.8, 0.83, 0.92],
    [1.8, -0.83, 0.92],
    [-1.7, 0.82, 1.18],
    [-1.7, -0.82, 1.18],
  ];

  const pos = new THREE.Vector3();
  const carMat4 = new THREE.Matrix4();
  const whlLocal = new THREE.Matrix4();
  const whlWorld = new THREE.Matrix4();
  const rotY = new THREE.Matrix4();
  const tr = new THREE.Matrix4();

  anclasCoches.forEach((anc, i) => {
    anc.getWorldPosition(pos);
    // En car3d.ts el morro apunta a +X; giramos -PI/2 para alinearlo con el +Z del ancla
    const yaw = yawDeAncla(anc) - Math.PI / 2;
    tr.makeTranslation(pos.x, pos.y, pos.z);
    rotY.makeRotationY(yaw);
    carMat4.multiplyMatrices(tr, rotY).scale(anc.scale);

    cars.setMatrixAt(i, carMat4);
    cars.setColorAt(i, col.set(equipo.color));

    wheelOffsets.forEach(([wx, wz, ww], j) => {
      whlLocal.makeScale(1, 1, ww).setPosition(wx, 0.36, wz);
      whlWorld.multiplyMatrices(carMat4, whlLocal);
      wheels.setMatrixAt(i * 4 + j, whlWorld);
      // Banda roja (neumático blando) en el coche 1, amarilla (medio) en el coche 2
      wheels.setColorAt(i * 4 + j, col.set(i === 0 ? "#e8452c" : "#f0c830"));
    });
  });

  cars.instanceMatrix.needsUpdate = true;
  if (cars.instanceColor) cars.instanceColor.needsUpdate = true;
  wheels.instanceMatrix.needsUpdate = true;
  if (wheels.instanceColor) wheels.instanceColor.needsUpdate = true;

  grupo.add(cars, wheels);

  // Actualizar al .glb de alta calidad si está disponible en public/assets/models/
  loadCarAssets(({ carGeo, wheelGeo, carLoGeo }) => {
    carLoGeo?.dispose();
    if (!estaVivo()) {
      carGeo?.dispose();
      wheelGeo?.dispose();
      return;
    }
    if (carGeo) {
      prepararGeo(carGeo);
      cars.geometry = carGeo;
      geo.dispose();
      geo = carGeo;
    }
    if (wheelGeo) {
      llantasEstaticas(wheelGeo, anclasCoches.map(() => equipo));
      wheels.geometry = wheelGeo;
      wgeo.dispose();
      wgeo = wheelGeo;
    }
  });

  return {
    grupo,
    fijarSombras(on: boolean) {
      cars.castShadow = on;
      wheels.castShadow = on;
    },
    cambiarLibrea(librea, c2) {
      const nueva = liveryTexture([{ id: equipo.id, nombre: equipo.nombre, color: equipo.color, librea }], texSize);
      const u = mat.userData?.uLiv;
      if (u) u.value = nueva;
      tex.dispose();
      tex = nueva;
      if (c2) {
        col2.set(c2);
        const a = cars.geometry.getAttribute("aCol2");
        for (let i = 0; i < a.count; i++) a.setXYZ(i, col2.r, col2.g, col2.b);
        a.needsUpdate = true;
      }
    },
    dispose() {
      tex.dispose();
      geo.dispose();
      wgeo.dispose();
      mat.dispose();
      wmat.dispose();
    },
  };
}

/** Construye halos discretos en el suelo para marcar las anclas USO_ y PUERTA_ (1 solo draw call). */
function construirHalosInterior(puntos: PuntoInteractivoInterior[]): THREE.InstancedMesh | null {
  if (!puntos.length) return null;
  const geo = new THREE.RingGeometry(0.45, 0.68, 24);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.72,
  });
  const inst = new THREE.InstancedMesh(geo, mat, puntos.length);
  inst.name = "interior_halos";
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  puntos.forEach((p, i) => {
    dummy.position.set(p.umbral.x, 0.035, p.umbral.z);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    col.set(p.color);
    inst.setColorAt(i, col);
  });
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  return inst;
}

/**
 * Monta un interior completo en su propia THREE.Scene (el exterior queda congelado en memoria).
 * Devuelve null si la pieza no existe en el manifiesto.
 */
export async function montarInterior3D(opts: {
  id: SalaPaddockId;
  equipoJugador: EquipoPaddock;
  fichaAvatar?: FichaVisualJefe;
  ropaExterior?: import("./atuendos").PrendaEquipo;
  calidad: CalidadPaddock;
  envTex: THREE.Texture | null;
  semilla: number;
  desde?: "paddock" | InteriorId;
  estaVivo: () => boolean;
  /** Jefes de otros equipos que comparten contigo la mesa de la sala de prensa. */
  rivales?: { ficha: FichaVisualJefe; equipo: EquipoPaddock }[];
  /** De qué equipo son los coches expuestos, si no son del tuyo (el campeón, en la gala). */
  equipoCoches?: EquipoPaddock;
  /** Los demás equipos: sus puestos del pit lane y sus garajes se ven desde el tuyo y desde la terraza. */
  vecinos?: EquipoPaddock[];
  /** Momento del día, para la terraza. */
  fase?: "dia" | "tarde" | "noche";
  /** Datos del gran premio para las pantallas de la sala. */
  pantallas?: Pick<InfoPantallasSala, "crono" | "trazado">;
  /** Nombre del gran premio, si no viene en `pantallas`. */
  gp?: string;
  /** Cómo recibe tu equipo en el garaje tu último resultado (reacciones.ts). */
  reaccion?: ReaccionEquipo | null;
  /** No colocar a nadie en los SITIO_* (lo hace quien monta la sala con personajes.colocarEnSitios). */
  sinPoblar?: boolean;
}): Promise<InteriorMontado | null> {
  const cfg = configInterior(opts.id);
  // la sala espera a los modelos de la gente: si no, se abre con los muñecos de respaldo a la vista (con mala conexión, a los 8 s sigue sin ellos)
  const [pieza] = await Promise.all([
    cargaPieza("paddock", cfg.clave),
    Promise.race([cargarRecursosV2(), new Promise((r) => setTimeout(r, ESPERA_GENTE_MS))]),
  ]);
  if (!pieza || !opts.estaVivo()) return null;

  const scene = new THREE.Scene();
  const esTerraza = opts.id === "hospitality_terraza";
  const esGala = opts.id === "gala";
  // la terraza está al aire libre: cielo y luz de la hora del paddock
  const fase = esTerraza ? opts.fase ?? "dia" : "dia", deNoche = fase === "noche";
  scene.background = new THREE.Color(esTerraza ? (deNoche ? 0x0a101d : fase === "tarde" ? 0xc99a78 : 0x82b4e4) : esGala ? 0x1c2233 : 0x11151d);
  const INTENSIDAD_ENTORNO = esTerraza ? 0.52 : esGala || opts.id === "presentacion" ? 0.5 : 0.62;
  scene.environmentIntensity = INTENSIDAD_ENTORNO;

  const extraDisposables: { dispose: () => void }[] = [];

  // Fondo exterior luminoso para hospitality_terraza (evita el vacío gris oscuro tras la barandilla)
  if (esTerraza) {
    const cieloGeo = new THREE.SphereGeometry(75, 20, 12);
    const cieloMat = new THREE.MeshBasicMaterial({
      color: deNoche ? 0x0d1526 : fase === "tarde" ? 0xd9a988 : 0x9ec6ec,
      side: THREE.BackSide,
      fog: false,
    });
    const cieloDome = new THREE.Mesh(cieloGeo, cieloMat);
    cieloDome.name = "terraza_cielo";
    scene.add(cieloDome);
    const horizGeo = new THREE.CylinderGeometry(64, 64, 14, 24, 1, true);
    const horizMat = new THREE.MeshBasicMaterial({
      color: deNoche ? 0x2a3550 : fase === "tarde" ? 0xf0c9a0 : 0xc8ddf0,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.65,
    });
    const horizMesh = new THREE.Mesh(horizGeo, horizMat);
    horizMesh.position.y = 4;
    scene.add(horizMesh);
    extraDisposables.push(cieloGeo, cieloMat, horizGeo, horizMat);
  }

  // J5 · En primera persona se ve por la abertura del garaje hacia la calle de boxes: cielo y asfalto fuera,
  // en vez del vacío oscuro (desde arriba no se veía).
  if (opts.id === "zona_mixta") scene.background = new THREE.Color(0x8fb3d9);
  if (opts.id === "garaje") {
    scene.background = new THREE.Color(0x8fb3d9);
    const asfaltoGeo = new THREE.PlaneGeometry(160, 160);
    const asfaltoMat = new THREE.MeshStandardMaterial({ color: 0x3b3e45, roughness: 0.95, metalness: 0 });
    const asfalto = new THREE.Mesh(asfaltoGeo, asfaltoMat);
    asfalto.name = "garaje_asfalto_exterior";
    asfalto.rotation.x = -Math.PI / 2;
    asfalto.position.y = -0.03;
    asfalto.receiveShadow = true;
    scene.add(asfalto);
    extraDisposables.push(asfaltoGeo, asfaltoMat);
  }

  // Iluminación interior limpia (sin techo, pensada para cámara cenital estilo Los Sims)
  const HEMI = esGala ? 1.05 : esTerraza ? (deNoche ? 0.75 : 1.3) : 1.15;
  const hemi = new THREE.HemisphereLight(
    esTerraza ? 0xe8f3ff : 0xf2f6ff,
    esTerraza ? 0x5c685a : 0x3b404c,
    HEMI,
  );
  scene.add(hemi);
  // en calidad 0 no hay entorno: lo suple la luz de relleno
  const ponerEntorno = (tex: THREE.Texture | null) => { scene.environment = tex; hemi.intensity = tex ? HEMI : HEMI * 2; };
  ponerEntorno(opts.calidad >= 1 ? opts.envTex : null);

  const [cMin, cMax] = pieza.entrada.caja;
  const limites = { minX: cMin[0], maxX: cMax[0], minZ: cMin[2], maxZ: cMax[2] };
  const sLim = Math.max(14, Math.hypot(limites.maxX - limites.minX, limites.maxZ - limites.minZ) * 0.62);

  // de noche, la luz de los focos de la terraza
  const luz = new THREE.DirectionalLight(deNoche ? 0xffdcae : fase === "tarde" ? 0xffcf9a : 0xfff9ee, esGala ? 1.25 : deNoche ? 0.95 : 1.35);
  luz.position.set(9, 18, 11);
  luz.castShadow = opts.calidad > 0;
  luz.shadow.camera.near = 2;
  luz.shadow.camera.far = Math.max(48, sLim * 3.2);
  luz.shadow.camera.left = -sLim;
  luz.shadow.camera.right = sLim;
  luz.shadow.camera.top = sLim;
  luz.shadow.camera.bottom = -sLim;
  luz.shadow.bias = -0.0003;
  luz.shadow.normalBias = 0.02;
  const sz = opts.calidad === 2 ? 2048 : 1024;
  luz.shadow.mapSize.set(sz, sz);
  scene.add(luz);
  scene.add(luz.target);

  if (esGala) {
    const focoEscenario = new THREE.PointLight(0xffe8c2, 16, 32, 1.5);
    focoEscenario.position.set(0, 6.5, -6.5);
    scene.add(focoEscenario);
  }

  // Clonar sala y teñir EQUIPO / EQUIPO_2 (pintaEquipo conserva vertexColors con las sombras horneadas)
  const obj = clonaPieza(pieza);
  pintaEquipo(obj, opts.equipoJugador.color, opts.equipoJugador.color2);
  obj.traverse((o: any) => {
    if (o.isMesh && o.name !== "NAV") {
      o.castShadow = opts.calidad > 0;
      o.receiveShadow = true;
    }
  });
  const decorado = decorarSala(opts.id, opts.equipoJugador, { fino: opts.calidad > 0, gp: opts.pantallas?.crono?.gp ?? opts.gp, vecinos: opts.vecinos });
  if (decorado) {
    scene.add(decorado.grupo);
    if (opts.calidad === 0) decorado.grupo.traverse((m: any) => { m.castShadow = false; });
    extraDisposables.push(decorado);
    if (decorado.quitar.length) extraDisposables.push(quitaTrozos(obj, decorado.quitar));
    for (const p of decorado.pantallas) obj.add(p);
    decorado.coches.forEach((p, i) => {
      const a = new THREE.Object3D();
      a.name = `COCHE_${i + 1}`; a.position.set(p.x, p.y, p.z); a.rotation.y = p.yaw; a.scale.setScalar(p.escala);
      obj.add(a);
    });
    for (const p of decorado.sitios) {
      const a = new THREE.Object3D();
      a.name = p.nombre; a.position.set(p.x, 0, p.z); a.rotation.y = p.yaw;
      obj.add(a);
    }
  }
  extraDisposables.push(montarPantallasSala(
    obj, opts.id, { equipo: opts.equipoJugador, gp: opts.gp, ...opts.pantallas },
    opts.id === "mercado" || opts.id === "gala" || opts.id === "presentacion",
  ));
  scene.add(obj);
  obj.updateMatrixWorld(true);

  // Pared delantera (MURO_frente): se oculta cuando la cámara queda fuera de la sala (+Z)
  const muroFrente = obj.getObjectByName("MURO_frente") ?? null;
  const muroZUmbral = limites.maxZ - 0.15;
  const actualizarMuroFrente = (camPos: THREE.Vector3) => {
    if (!muroFrente) return;
    muroFrente.visible = camPos.z <= muroZUmbral;
  };

  // Recopilar puntos libres (puertas y USO_) para garantizar que el margen de muebles no los sella
  const v3 = new THREE.Vector3();
  const puntosLibres: Punto2D[] = [{ x: cfg.umbralEntrada[0], z: cfg.umbralEntrada[1] }];
  const anclasUso = anclas(obj, "USO_");
  const anclasPuerta = anclas(obj, "PUERTA_");
  for (const a of [...anclasUso, ...anclasPuerta]) {
    a.getWorldPosition(v3);
    puntosLibres.push({ x: v3.x, z: v3.z });
  }

  // Rejilla A* a partir de la malla NAV (navDe) descontando los muebles fijos
  const navMesh = navDe(obj);
  const trisNav = navMesh ? extraerTriangulosNav(navMesh) : [];
  const rejilla: RejillaNav = crearRejillaDesdeNav(trisNav, 0.5, cfg.obstaculos, 0.2, puntosLibres);

  // Construir lista de puntos interactivos (USO_ y PUERTA_) con umbral transitable
  const puntos: PuntoInteractivoInterior[] = [];
  const haciaUmbral = (px: number, pz: number): Punto2D => {
    // Acercar ligeramente hacia el centro de la sala si el ancla está pegada a una pared
    const c = celdaTransitableCercana(rejilla, px, pz, 8);
    if (c) return aMundo(rejilla, c[0], c[1]);
    return { x: px * 0.85, z: pz * 0.85 };
  };

  for (const a of anclasUso) {
    const info = cfg.usos[a.name];
    if (!info) continue;
    a.getWorldPosition(v3);
    puntos.push({
      id: a.name,
      tipo: "uso",
      ancla: a.name,
      etiqueta: info.etiqueta,
      icono: info.icono,
      pos: { x: v3.x, z: v3.z },
      umbral: haciaUmbral(v3.x, v3.z),
      altura: info.altura,
      color: opts.equipoJugador.color,
      sala: info.sala,
      seccion: info.seccion,
    });
  }

  for (const a of anclasPuerta) {
    const info = cfg.puertas[a.name];
    if (!info) continue;
    a.getWorldPosition(v3);
    puntos.push({
      id: a.name,
      tipo: "puerta",
      ancla: a.name,
      etiqueta: info.etiqueta,
      icono: info.icono,
      pos: { x: v3.x, z: v3.z },
      umbral: haciaUmbral(v3.x, v3.z),
      altura: info.altura,
      color: info.destino === "paddock" ? "#ffd84a" : "#7dc4ff",
      destino: info.destino,
    });
  }

  // Halos visuales en el suelo para los puntos interactivos
  const halos = construirHalosInterior(puntos);
  if (halos) scene.add(halos);

  // Coches en COCHE_1 y COCHE_2 (garaje)
  const anclasCoches = anclas(obj, "COCHE_");
  let vivoLocal = true;
  const coches = montarCochesEnGaraje(
    opts.equipoCoches ?? opts.equipoJugador,
    anclasCoches,
    opts.calidad,
    () => vivoLocal && opts.estaVivo(),
  );
  if (anclasCoches.length) scene.add(coches.grupo);

  // Personajes: avatar del jugador (con su ficha visual de jefe) + gente colocada en los anclas SITIO_*
  const inicio = haciaUmbral(cfg.umbralEntrada[0], cfg.umbralEntrada[1]);
  const avatarOpts = opts.fichaAvatar
    ? opcionesDeJefe(opts.fichaAvatar, opts.equipoJugador.color, opts.equipoJugador.color2 ?? "#ffd84a", {
        esJugador: true,
        equipoId: opts.equipoJugador.id,
      })
    : {
        color: opts.equipoJugador.color,
        color2: opts.equipoJugador.color2 ?? "#ffd84a",
        rol: "jefe" as const,
        esJugador: true,
        equipoId: opts.equipoJugador.id,
      };
  const personajes = new GestorPersonajes(
    rejilla,
    avatarOpts,
    [],
    opts.semilla + opts.id.length * 31,
    inicio,
    esTerraza ? opts.ropaExterior : opts.id === "hospitality_baja" || opts.id === "oficina_tecnica" ? "camiseta" : undefined,
    new Map([opts.equipoJugador, ...(opts.rivales ?? []).map((r) => r.equipo)].map((e) => [e.id, e.nombre])),
  );
  personajes.fijarSombras(opts.calidad > 0);
  scene.add(personajes.raiz);

  const sitiosAnclas = anclas(obj, "SITIO_");
  /** Quién está en el recibimiento y a dónde vuelve (índice del puesto). */
  let recibiendo: { indice: number; vuelve: { x: number; y: number; z: number; yaw: number; animacion: AnimacionPersonaje } }[] = [], recibido = false;
  const poblarSitios = (q: CalidadPaddock) => {
    const limite = cfg.maxNpcsPorCalidad[q];
    // Priorizar roles protagonistas (ponente, director_tecnico, mecanico, ingeniero, comisario, camarero, de_pie) antes de rellenar sillas
    const ordenados = [...sitiosAnclas].sort((a, b) => {
      const prio = (n: string) =>
        n.startsWith("SITIO_ponente") || n.startsWith("SITIO_director_tecnico") || n.startsWith("SITIO_comisario") ? 0 :
        n.startsWith("SITIO_mecanico") || n.startsWith("SITIO_ingeniero") || n.startsWith("SITIO_camarero") ? 1 :
        n.startsWith("SITIO_de_pie") ? 2 : 3;
      const d = prio(a.name) - prio(b.name);
      return d !== 0 ? d : a.name.localeCompare(b.name, "es", { numeric: true });
    });

    const elegidos = ordenados.slice(0, limite);
    let pilotoSitio = 0, rivalSitio = 0;
    const vCoche = new THREE.Vector3();
    const puestos = elegidos.map((anc, i) => {
      anc.getWorldPosition(v3);
      let px = v3.x;
      let py = v3.y;
      let pz = v3.z;
      let yaw = yawDeAncla(anc);
      let { rol, animacion } = rolYAnimacionDeSitio(anc.name, opts.id, i);
      const puesto = opts.id === "garaje" ? PUESTOS_MECANICOS[anc.name] : undefined, coche = puesto && anclasCoches[puesto.coche];
      // Ajustes de anclas conflictivas por sala
      if (puesto && coche) {
        // Cada mecánico junto a la rueda o al motor en que trabaja, de cara al coche
        coche.getWorldPosition(vCoche);
        const giroCoche = yawDeAncla(coche), sx = Math.sin(giroCoche), cz = Math.cos(giroCoche);
        px = vCoche.x + sx * puesto.largo + cz * puesto.lado;
        pz = vCoche.z + cz * puesto.largo - sx * puesto.lado;
        yaw = Math.atan2(-cz * puesto.lado, sx * puesto.lado);
        animacion = puesto.animacion;
      } else if (opts.id === "hospitality_baja" && anc.name.startsWith("SITIO_de_pie")) {
        // en su taburete alto
        py += TABURETES_BARRA.alto - 0.46;
        pz = TABURETES_BARRA.z;
      } else if (opts.id === "sala_prensa" && anc.name.startsWith("SITIO_ponente")) {
        // Asegurar visibilidad clara en el estrado FIA mirando hacia los periodistas
        py = Math.max(py, 0.42);
        yaw = 0;
      }
      // Altura hasta la cara superior del asiento según scripts/blender/muebles.py.
      const numero = Number(anc.name.split("_").pop());
      let alturaAsiento = .5;
      if (opts.id === "oficina_tecnica" || opts.id === "garaje" || opts.id === "direccion_carrera") alturaAsiento = .52;
      if (opts.id === "hospitality_baja") {
        if (anc.name.startsWith("SITIO_de_pie") || numero <= 12) alturaAsiento = .44;
        else if (numero <= 16) alturaAsiento = .52;
      }
      if (opts.id === "hospitality_terraza" && (numero <= 20 || numero > 24)) alturaAsiento = .44;
      const genero: GeneroPersonaje = i % 3 === 1 ? "mujer" : "hombre";
      // los pilotos del sitio son los de tu equipo, con su aspecto y su mono (el 1.º y el 2.º que aparezcan)
      let opciones: Partial<OpcionesPersonaje> | undefined;
      if (rol === "piloto") {
        const nombre = pilotosDeEquipo(opts.equipoJugador.id)[pilotoSitio++];
        if (nombre) opciones = opcionesDePiloto(nombre, opts.equipoJugador.color, opts.equipoJugador.color2 ?? "#f4f4f4", { equipoId: opts.equipoJugador.id });
      }
      const rival = anc.name.startsWith("SITIO_ponente") && rol === "jefe" ? opts.rivales?.[rivalSitio++] : undefined;
      if (rival) opciones = opcionesDeJefe(rival.ficha, rival.equipo.color, rival.equipo.color2 ?? "#f4f4f4", { equipoId: rival.equipo.id });
      return {
        x: px,
        y: py,
        z: pz,
        yaw,
        rol,
        animacion,
        alturaAsiento,
        color: opts.equipoJugador.color,
        color2: opts.equipoJugador.color2 ?? "#f4f4f4",
        genero,
        opciones,
      };
    });
    recibiendo = [];
    if (opts.id === "garaje" && opts.reaccion && !recibido && anclasCoches.length >= 2) {
      const plan = puestosReaccion(opts.reaccion.tono), a = new THREE.Vector3(), b = new THREE.Vector3();
      anclasCoches[0].getWorldPosition(a); anclasCoches[1].getWorldPosition(b);
      const cx = (a.x + b.x) / 2, cz = (a.z + b.z) / 2;
      puestos.map((p, i) => ({ p, i })).filter(({ p }) => p.rol === "mecanico").slice(0, plan.mecanicos.length).forEach(({ p, i }, k) => {
        const m = plan.mecanicos[k];
        recibiendo.push({ indice: i, vuelve: { x: p.x, y: p.y, z: p.z, yaw: p.yaw, animacion: p.animacion } });
        Object.assign(p, { x: cx + m.x, z: cz + m.z, y: 0, yaw: m.giro, animacion: m.gesto });
      });
      // el piloto del resultado baja a compartirlo; luego se queda charlando junto a su coche
      if (plan.piloto && opts.reaccion.piloto) {
        const m = plan.piloto, c2 = opts.equipoJugador.color2 ?? "#f4f4f4";
        recibiendo.push({ indice: puestos.length, vuelve: { x: cx - 0.7, y: 0, z: cz + 1.6, yaw: 0, animacion: "parado" } });
        puestos.push({ x: cx + m.x, y: 0, z: cz + m.z, yaw: m.giro, rol: "piloto", animacion: m.gesto, alturaAsiento: .5, color: opts.equipoJugador.color, color2: c2, genero: "hombre",
          opciones: opcionesDePiloto(opts.reaccion.piloto, opts.equipoJugador.color, c2, { equipoId: opts.equipoJugador.id }) });
      }
    }
    personajes.colocarEnSitios(puestos);
    if (opts.id === "garaje" && opts.reaccion) {
      const { emocion, cabizbajo } = semblante(opts.reaccion.tono);
      // los gestos del recibimiento ya llevan su postura de cabeza
      const enCorro = new Set(recibiendo.map((x) => x.indice));
      puestos.forEach((_, i) => personajes.expresionDeSitio(i, emocion, enCorro.has(i) ? 0 : cabizbajo * 0.5));
    }
    personajes.fijarSombras(q > 0);
  };
  if (!opts.sinPoblar) poblarSitios(opts.calidad);
  const sitios: SitioMundo[] = sitiosAnclas.map((a) => {
    a.getWorldPosition(v3);
    return { nombre: a.name, x: v3.x, y: v3.y, z: v3.z, yaw: yawDeAncla(a) };
  });
  const anclaMundo = (nombre: string): SitioMundo | null => {
    const a = ancla(obj, nombre);
    if (!a) return null;
    a.getWorldPosition(v3);
    return { nombre, x: v3.x, y: v3.y, z: v3.z, yaw: yawDeAncla(a) };
  };

  // Posicionar al avatar en el umbral correcto según desde qué puerta entramos
  const situarEnEntrada = (desde?: "paddock" | InteriorId) => {
    let posIni = inicio;
    if (desde && desde !== "paddock") {
      const pOrigen = puntos.find((p) => p.tipo === "puerta" && p.destino === desde);
      if (pOrigen) posIni = pOrigen.umbral;
    } else {
      const pPad = puntos.find((p) => p.tipo === "puerta" && (p.destino === "paddock" || p.destino === "salida"));
      if (pPad) posIni = pPad.umbral;
    }
    const yawCentro = Math.atan2(-posIni.x, -posIni.z);
    personajes.situarAvatar(posIni, yawCentro);
  };
  situarEnEntrada(opts.desde);

  // Calcular cámara inicial apoyándonos en CAM_entrada si existe
  let camInicial = {
    objetivo: { x: cfg.camara.objetivo[0], z: cfg.camara.objetivo[1] },
    distancia: cfg.camara.distancia,
    minDist: cfg.camara.minDist,
    maxDist: cfg.camara.maxDist,
    azimut: cfg.camara.azimut,
    inclinacion: cfg.camara.inclinacion,
  };
  const camAnc = ancla(obj, "CAM_entrada");
  if (camAnc) {
    camAnc.getWorldPosition(v3);
    const dx = v3.x - camInicial.objetivo.x;
    const dz = v3.z - camInicial.objetivo.z;
    const dist = Math.hypot(dx, v3.y, dz);
    if (dist >= 6 && dist <= 30) {
      camInicial = {
        ...camInicial,
        distancia: Math.max(cfg.camara.minDist, Math.min(cfg.camara.maxDist, dist * 0.95)),
        azimut: Math.atan2(dx, dz),
        inclinacion: Math.max(0.55, Math.min(1.08, Math.asin(Math.min(0.95, v3.y / dist)))),
      };
    }
  }

  let calidadActual = opts.calidad;

  return {
    id: opts.id,
    config: cfg,
    scene,
    rejilla,
    personajes,
    puntos,
    limites,
    camaraInicial: camInicial,
    terminarReaccion() {
      recibido = true;
      for (const { indice, vuelve } of recibiendo) personajes.llevarNpc(indice, { x: vuelve.x, z: vuelve.z }, vuelve);
      recibiendo = [];
    },
    actualizarMuroFrente,
    aplicarCalidad(q: CalidadPaddock, envTex: THREE.Texture | null) {
      const shadows = q > 0;
      luz.castShadow = shadows;
      if (shadows) {
        const s = q === 2 ? 2048 : 1024;
        if (luz.shadow.mapSize.width !== s) {
          luz.shadow.mapSize.set(s, s);
          if (luz.shadow.map) { luz.shadow.map.dispose(); luz.shadow.map = null; }
        }
      }
      obj.traverse((o: any) => {
        if (o.isMesh && o.name !== "NAV") o.castShadow = shadows;
      });
      coches.fijarSombras(shadows);
      ponerEntorno(q >= 1 ? envTex : null);
      if (q !== calidadActual) {
        calidadActual = q;
        if (!opts.sinPoblar) poblarSitios(q);
      } else {
        personajes.fijarSombras(shadows);
      }
    },
    situarEnEntrada,
    grupoCoches: anclasCoches.length ? coches.grupo : null,
    cambiarLibrea: (l, c2) => coches.cambiarLibrea(l, c2),
    sitios,
    anclaMundo,
    actualizarJefeAvatar(ficha: FichaVisualJefe, color?: string, color2?: string) {
      personajes.actualizarAvatar(
        opcionesDeJefe(
          ficha,
          color ?? opts.equipoJugador.color,
          color2 ?? opts.equipoJugador.color2 ?? "#ffd84a",
          { esJugador: true, equipoId: opts.equipoJugador.id },
        ),
      );
    },
    dispose() {
      vivoLocal = false;
      personajes.dispose();
      coches.dispose();
      for (const d of extraDisposables) d.dispose();
      if (halos) {
        halos.geometry.dispose();
        (halos.material as THREE.Material).dispose();
      }
      if (luz.shadow.map) luz.shadow.map.dispose();
    },
  };
}
