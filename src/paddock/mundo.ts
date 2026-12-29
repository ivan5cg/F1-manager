// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// Montaje del recinto 3D del paddock (Bloque 3): lee data/paddock.json, ordena garajes y hospitalities
// por clasificación de constructores, instancia las piezas repetidas (garajes, camiones, bancos, farolas,
// maceteros, banderolas y coches en garajes) con InstancedMesh para bajar drásticamente las llamadas de dibujo,
// y extrae las puertas interactivas desde las anclas PUERTA_* / USO_* del contrato (kit3d.ts).
import { esEdificioPropio, montarEdificios, puertaDe, type EdificioMundo } from "./edificios3d";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { plantar } from "./vegetacion3d";
import paddockJson from "../../data/paddock.json";
import { cargaPieza, clonaPieza, equipo2, pintaEquipo, ancla } from "../ui/kit3d";
import type { SalaId } from "../ui/salas/comun";
import { bloquearPieza, type RejillaNav, type Punto2D } from "./navegacion";
import { construirGarajesVivos, type CocheGaraje } from "./garajes3d";
import { montarDetalleGarajes, type ModuloGaraje } from "./garajesDetalle3d";

export interface EquipoMundo {
  id: string;
  nombre: string;
  color: string;
  color2?: string;
  librea?: import("../sim/session").Librea;
}

export type Caja3D = [[number, number, number], [number, number, number]];

export interface ColocacionMundo {
  id: string;
  clave: string;
  x: number;
  z: number;
  rotY: number;
  color?: string;
  color2?: string;
  equipoId?: string;
  equipoNombre?: string;
  esJugador?: boolean;
  cajaFallback: Caja3D;
  sala?: SalaId;
  seccion?: string;
  ancla?: string;
  etiqueta?: string;
  esGaraje?: boolean;
  equipoGaraje?: EquipoMundo;
}

export interface PuertaMundo {
  id: string;
  sala?: SalaId;
  seccion?: string;
  ancla: string;
  etiqueta: string;
  /** Punto exacto de la puerta / ancla en mundo (actualizado al cargar el .glb). */
  pos: Punto2D;
  /** Punto transitable frente a la puerta al que camina el avatar. */
  umbral: Punto2D;
  /** Altura para proyectar el rótulo flotante. */
  alturaRotulo: number;
  /** Punto exacto del rótulo flotante en mundo, si no va sobre `pos` (garajes: encima de su cartel, al frente). */
  rotulo?: { x: number; y: number; z: number };
  color: string;
  esJugador?: boolean;
  esRival?: boolean;
  /** J6: el rincón discreto de detrás de los camiones, donde citas a un piloto rival. */
  reunion?: boolean;
  equipoId?: string;
  equipoNombre?: string;
}

export interface PlanoRecinto {
  ancho: number;
  fondo: number;
  avatarInicio: Punto2D;
  colocaciones: ColocacionMundo[];
  puertas: PuertaMundo[];
  puntosInteres: { id: string; x: number; z: number; radio: number }[];
  puntosCharla: Punto2D[];
  ordenEquipos: EquipoMundo[];
}

export interface RecintoMontado {
  grupo: THREE.Group;
  puertas: PuertaMundo[];
  stats: { piezasTotal: number; piezasCargadas: number; gruposInstanciados: number; cochesGaraje: number };
  fijarSombras: (on: boolean) => void;
  /** M3: movimiento de los mecánicos de los garajes rivales (t en segundos). */
  actualizar?: (t: number) => void;
  dispose: () => void;
}

/**
 * Construye el plano determinista del recinto a partir de data/paddock.json y el orden de constructores.
 * Función pura (sin WebGL), comprobable en tests unitarios.
 */
export function construirPlanoRecinto(
  equipos: EquipoMundo[],
  equipoJugador: string,
  ordenConstructores?: string[],
): PlanoRecinto {
  const baseList: EquipoMundo[] = equipos.length
    ? equipos
    : [{ id: "muro", nombre: "Tu equipo", color: "#e3261c", color2: "#f4f4f4" }];

  // Ordenar equipos según el mundial de constructores del año anterior (como en la F1 real)
  let ordenados: EquipoMundo[];
  if (ordenConstructores?.length) {
    const idx = new Map(ordenConstructores.map((id, i) => [id, i]));
    ordenados = [...baseList].sort((a, b) => (idx.get(a.id) ?? 999) - (idx.get(b.id) ?? 999));
  } else {
    ordenados = [...baseList];
  }

  const jugador = ordenados.find((e) => e.id === equipoJugador) ?? ordenados[0];
  const colocaciones: ColocacionMundo[] = [];
  const puertas: PuertaMundo[] = [];

  // 1. Fila de garajes al norte. J4: tu garaje siempre en el centro, frente a la plaza; los rivales,
  // en orden de constructores, a los lados.
  // R1: como en un circuito de verdad, los portones dan al pit lane (rotY = π, hacia el norte) y la trasera, con las
  // cristaleras, al paddock. Entre dos equipos queda un pasillo de `pasillo` metros para cruzar al pit lane.
  const gCfg = paddockJson.garajes;
  const nGar = Math.min(gCfg.maxEquipos, ordenados.length);
  const ordenGarajes = ordenarConJugadorEnMedio(ordenados, jugador, nGar);
  const girado = Math.abs(Math.cos(gCfg.rotY) + 1) < 1e-3;
  const pasillo = (gCfg as { pasillo?: number }).pasillo ?? 0;
  const frenteZ = Math.cos(gCfg.rotY); // +1: portones al sur (paseo); −1: al norte (pit lane)
  const anchoFila = gCfg.anchoExtremo * 2 + nGar * gCfg.anchoModulo + Math.max(0, nGar - 1) * pasillo;
  const xIni = -anchoFila / 2;
  // Con la pieza girada 180°, su origen local queda en el borde derecho: x de la colocación = borde izquierdo + ancho
  const origenX = (izq: number, ancho: number) => (girado ? izq + ancho : izq);
  const centrosGaraje: number[] = [];

  colocaciones.push({
    id: "garaje_extremo_izq",
    // girada, la pieza del extremo derecho es la que queda a la izquierda
    clave: girado ? gCfg.extremoDer : gCfg.extremoIzq,
    x: origenX(xIni, gCfg.anchoExtremo),
    z: gCfg.z,
    rotY: gCfg.rotY,
    cajaFallback: gCfg.cajaExtremo as Caja3D,
  });

  for (let i = 0; i < nGar; i++) {
    const eq = ordenGarajes[i];
    const esJug = eq.id === jugador.id;
    const izq = xIni + gCfg.anchoExtremo + i * (gCfg.anchoModulo + pasillo);
    const cx = izq + gCfg.anchoModulo / 2;
    centrosGaraje.push(cx);
    colocaciones.push({
      id: `garaje_${eq.id}`,
      clave: gCfg.modulo,
      x: origenX(izq, gCfg.anchoModulo),
      z: gCfg.z,
      rotY: gCfg.rotY,
      color: eq.color,
      color2: eq.color2,
      equipoId: eq.id,
      equipoNombre: eq.nombre,
      esJugador: esJug,
      esGaraje: true,
      equipoGaraje: eq,
      cajaFallback: gCfg.cajaModulo as Caja3D,
      sala: esJug ? (gCfg.sala as SalaId) : undefined,
      ancla: gCfg.anclaPuerta,
      etiqueta: esJug ? `Tu garaje · ${eq.nombre}` : `Garaje · ${eq.nombre}`,
    });
    puertas.push({
      id: `garaje_${eq.id}`,
      sala: esJug ? "garaje" : undefined,
      ancla: gCfg.anclaPuerta,
      etiqueta: esJug ? "Tu garaje" : eq.nombre,
      pos: { x: cx, z: gCfg.z + frenteZ * 10.1 },
      umbral: { x: cx, z: gCfg.z + frenteZ * 12.2 },
      alturaRotulo: 6.8,
      color: eq.color,
      esJugador: esJug,
      esRival: !esJug,
      equipoId: eq.id,
      equipoNombre: eq.nombre,
    });
  }

  colocaciones.push({
    id: "garaje_extremo_der",
    clave: girado ? gCfg.extremoIzq : gCfg.extremoDer,
    x: origenX(xIni + anchoFila - gCfg.anchoExtremo, gCfg.anchoExtremo),
    z: gCfg.z,
    rotY: gCfg.rotY,
    cajaFallback: gCfg.cajaExtremo as Caja3D,
  });

  // 2. Hospitalities al sur. J4: la tuya, en el hueco más cercano a la plaza (el central); los rivales,
  // en orden de constructores, en los demás.
  const hospSlots = paddockJson.hospitalities;
  const slotCentral = hospSlots.reduce((mejor, s, i) => (Math.abs(s.x) < Math.abs(hospSlots[mejor].x) ? i : mejor), 0);
  const rivalesHosp = ordenados.filter((e) => e.id !== jugador.id);
  let rH = 0;
  const equiposHosp = hospSlots.map((_, i) =>
    i === slotCentral ? jugador : (rivalesHosp[rH++ % Math.max(1, rivalesHosp.length)] ?? jugador));
  hospSlots.forEach((slot, i) => {
    const eq = equiposHosp[i];
    const esJug = eq.id === jugador.id;
    colocaciones.push({
      id: `hosp_${eq.id}_${i}`,
      clave: slot.clave,
      x: slot.x,
      z: slot.z,
      rotY: slot.rotY,
      color: eq.color,
      color2: eq.color2,
      equipoId: eq.id,
      equipoNombre: eq.nombre,
      esJugador: esJug,
      cajaFallback: slot.caja as Caja3D,
      sala: esJug ? "hospitality" : undefined,
      ancla: "PUERTA_hospitality_baja",
      etiqueta: esJug ? "Tu hospitality" : `Hospitality · ${eq.nombre}`,
    });
    if (esJug) {
      puertas.push({
        id: `hosp_${eq.id}_${i}`,
        sala: "hospitality",
        ancla: "PUERTA_hospitality_baja",
        etiqueta: "Hospitality",
        pos: { x: slot.x, z: slot.z - 6.8 },
        umbral: { x: slot.x, z: slot.z - 9.0 },
        alturaRotulo: slot.clave.includes("grande") ? 11.4 : slot.clave.includes("mediana") ? 8.0 : 4.8,
        color: eq.color,
        esJugador: true,
        equipoNombre: eq.nombre,
      });
    }
  });

  // 3. Camiones técnicos. J4: el tuyo, que abre la Oficina técnica, junto a tu hospitality y con la puerta
  // hacia ella; los de los rivales, al fondo sur.
  const camTpl = paddockJson.camionPlantilla;
  const camSlots = [paddockJson.camionJugador, ...paddockJson.camiones];
  const jugCamIdx = 0;
  const rivales = ordenados.filter((e) => e.id !== jugador.id);
  let rIdx = 0;
  camSlots.forEach((slot, i) => {
    const esJug = i === jugCamIdx;
    const eq = esJug ? jugador : (rivales[rIdx++ % Math.max(1, rivales.length)] ?? jugador);
    colocaciones.push({
      id: `camion_${i}_${eq.id}`,
      clave: camTpl.clave,
      x: slot.x,
      z: slot.z,
      rotY: slot.rotY,
      color: eq.color,
      color2: eq.color2,
      equipoId: eq.id,
      equipoNombre: eq.nombre,
      esJugador: esJug,
      cajaFallback: camTpl.caja as Caja3D,
      sala: esJug ? (camTpl.sala as SalaId) : undefined,
      ancla: camTpl.anclaPuerta,
      etiqueta: esJug ? "Oficina técnica" : `Camión · ${eq.nombre}`,
    });
    if (esJug) {
      puertas.push({
        id: `camion_${i}_${eq.id}`,
        sala: "oficina",
        ancla: camTpl.anclaPuerta,
        etiqueta: "Oficina técnica",
        // Puerta en la cara +Z local del camión (girada por rotY)
        pos: { x: slot.x + Math.sin(slot.rotY) * 2.3, z: slot.z + Math.cos(slot.rotY) * 2.3 },
        umbral: { x: slot.x + Math.sin(slot.rotY) * 4.4, z: slot.z + Math.cos(slot.rotY) * 4.4 },
        alturaRotulo: 4.8,
        color: eq.color,
        esJugador: true,
        equipoNombre: eq.nombre,
      });
    }
  });

  // 4. Edificios singulares (dirección de carrera, sala de prensa, tablón, pantallas, torniquetes...)
  for (const ed of paddockJson.edificios) {
    colocaciones.push({
      id: ed.id,
      clave: ed.clave,
      x: ed.x,
      z: ed.z,
      rotY: ed.rotY,
      color2: (ed as any).color2,
      cajaFallback: ed.caja as Caja3D,
      sala: ed.sala as SalaId | undefined,
      seccion: (ed as any).seccion,
      ancla: (ed as any).ancla,
      etiqueta: ed.etiqueta,
    });
    if (ed.sala) {
      // Dirección hacia la que mira el frente (+Z local rotado por rotY)
      const fx = Math.sin(ed.rotY);
      const fz = Math.cos(ed.rotY);
      const caja = ed.caja as Caja3D;
      const distFrente = Math.max(1.2, caja[1][2]) + 1.8;
      puertas.push({
        id: ed.id,
        sala: ed.sala as SalaId,
        seccion: (ed as any).seccion,
        ancla: (ed as any).ancla ?? "",
        etiqueta: ed.etiqueta,
        pos: { x: ed.x + fx * Math.max(0.8, caja[1][2]), z: ed.z + fz * Math.max(0.8, caja[1][2]) },
        umbral: { x: ed.x + fx * distFrente, z: ed.z + fz * distFrente },
        alturaRotulo: caja[1][1] + 0.9,
        color: ed.sala === "prensa" ? "#ffd84a" : ed.sala === "direccion" ? "#ff5c5c" : "#7dc4ff",
      });
    }
  }

  // J6 · Rincón discreto para reuniones de mercado (detrás de las hospitalities, entre los camiones)
  const rincon = (paddockJson as { rinconReuniones?: { x: number; z: number } }).rinconReuniones;
  if (rincon) {
    puertas.push({
      id: "rincon_reuniones",
      ancla: "",
      etiqueta: "Rincón discreto",
      pos: { x: rincon.x, z: rincon.z + 1.6 },
      umbral: { x: rincon.x, z: rincon.z },
      alturaRotulo: 2.6,
      color: "#9b8cff",
      reunion: true,
    });
  }

  // 5. Mobiliario repetitivo (bancos, farolas, maceteros, banderolas, carros, torres, terrazas, cámaras) -> se instancian automáticamente
  for (const grupoMob of paddockJson.mobiliario) {
    grupoMob.instancias.forEach((inst, i) => {
      const eqBand = grupoMob.clave === "exterior/banderola" ? ordenados[i % ordenados.length] : null;
      // R1: carros y torres de neumáticos van delante del portón de cada garaje (en el pit lane si están girados)
      const deBox = grupoMob.clave === "muebles/carro_neumaticos" || grupoMob.clave === "muebles/torre_neumaticos";
      if (deBox && i >= nGar) return;
      const eqCarro = grupoMob.clave === "muebles/carro_neumaticos" ? ordenGarajes[i] : null;
      const eq = eqBand ?? eqCarro;
      const x = deBox ? centrosGaraje[i] + (grupoMob.clave === "muebles/carro_neumaticos" ? 3.7 : -3.7) : inst.x;
      const z = deBox ? gCfg.z + frenteZ * (gCfg.cajaModulo[1][2] + 1.4) : inst.z;
      colocaciones.push({
        id: `${grupoMob.clave.replace("/", "_")}_${i}`,
        clave: grupoMob.clave,
        x,
        z,
        rotY: deBox ? inst.rotY + gCfg.rotY : inst.rotY,
        color: eq?.color,
        color2: eq?.color2,
        cajaFallback: grupoMob.caja as Caja3D,
      });
    });
  }

  return {
    ancho: paddockJson.dimensiones[0],
    fondo: paddockJson.dimensiones[1],
    avatarInicio: { x: paddockJson.avatarInicio[0], z: paddockJson.avatarInicio[1] },
    colocaciones,
    puertas,
    puntosInteres: paddockJson.puntosInteres,
    puntosCharla: paddockJson.puntosCharla,
    ordenEquipos: ordenados,
  };
}

/**
 * J4: los `n` primeros equipos para la fila de garajes, con el del jugador en la posición central y los
 * rivales en su orden alternando a izquierda y derecha (el mejor clasificado, más cerca de ti).
 */
export function ordenarConJugadorEnMedio(ordenados: EquipoMundo[], jugador: EquipoMundo, n: number): EquipoMundo[] {
  const rivales = ordenados.filter((e) => e.id !== jugador.id).slice(0, Math.max(0, n - 1));
  const total = rivales.length + 1;
  const centro = Math.floor((total - 1) / 2);
  const fila: EquipoMundo[] = new Array(total);
  fila[centro] = jugador;
  let izq = centro - 1;
  let der = centro + 1;
  for (const r of rivales) {
    if ((der - centro <= centro - izq && der < total) || izq < 0) fila[der++] = r;
    else fila[izq--] = r;
  }
  return fila;
}

/** Carritos de servicio aparcados en el pasillo del paddock (los dibuja edificios3d.ts). */
export const CARRITOS_PADDOCK: readonly { x: number; z: number; rotY: number }[] = [
  { x: -26, z: -4.5, rotY: 0.18 },
  { x: 15.2, z: -5.2, rotY: -0.22 },
  { x: 48, z: -17.5, rotY: 1.52 },
  { x: -48, z: -17.5, rotY: -1.48 },
];

/** Postes de señales de la plaza (calle.ts aparta el resto de objetos de aquí). */
const POSTES_PADDOCK: readonly { x: number; z: number; rotY: number }[] = [
  { x: -15, z: -3.2, rotY: 0.25 },
  { x: 15, z: -3.2, rotY: -0.25 },
  { x: -50, z: -12, rotY: 0.3 },
  { x: 50, z: -12, rotY: -0.3 },
];

const CAJA_CARRITO: Caja3D = [[-1.15, 0, -0.68], [1.15, 1.75, 0.68]];

const CAJA_MURO: Caja3D = [[-6.5, 0, -1.1], [6.5, 3.5, 1.0]];
/** Un tramo de muro de boxes delante de cada garaje, al otro lado del pit lane. */
export function murosDeBoxes(plano: PlanoRecinto): { x: number; z: number; rotY: number; garaje: ColocacionMundo }[] {
  return plano.colocaciones.filter((c) => c.clave === paddockJson.garajes.modulo).map((garaje) => {
    const cos = Math.cos(garaje.rotY), sin = Math.sin(garaje.rotY), lx = paddockJson.garajes.anchoModulo / 2, lz = 23.3;
    return { x: garaje.x + lx * cos + lz * sin, z: garaje.z - lx * sin + lz * cos, rotY: garaje.rotY + Math.PI, garaje };
  });
}

/** Bloquea todas las huellas de edificios y mobiliario del plano en la rejilla A*. */
export function bloquearRecintoEnRejilla(rejilla: RejillaNav, plano: PlanoRecinto) {
  for (const item of plano.colocaciones) {
    bloquearPieza(rejilla, item.x, item.z, item.cajaFallback, item.rotY, 0.6);
  }
  for (const m of murosDeBoxes(plano)) bloquearPieza(rejilla, m.x, m.z, CAJA_MURO, m.rotY, 0.5);
  for (const cart of CARRITOS_PADDOCK) {
    bloquearPieza(rejilla, cart.x, cart.z, CAJA_CARRITO, cart.rotY, 0.55);
  }
}

/** Crea una caja de respaldo si una pieza .glb no está disponible. */
function cajaRespaldo(caja: Caja3D, color?: string): THREE.Mesh {
  const [lo, hi] = caja;
  const geo = new THREE.BoxGeometry(Math.max(0.2, hi[0] - lo[0]), Math.max(0.2, hi[1] - lo[1]), Math.max(0.2, hi[2] - lo[2]));
  const mat = new THREE.MeshStandardMaterial({ color: color ?? "#6c7380", roughness: 0.78, metalness: 0.12 });
  const m = new THREE.Mesh(geo, mat);
  m.position.set((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Materiales del contrato que no se fusionan: llevan color de equipo, cambian de noche o tienen rótulo encima. */
const MATS_SIN_FUSIONAR = new Set(["PLANTA", "EQUIPO", "EQUIPO_2", "LUZ", "CRISTAL", "PANTALLA", "RÓTULO_1"]);

interface SubmallaFusionada {
  nombre: string;
  geometria: THREE.BufferGeometry;
  /** Material original de referencia (para los que no se fusionan) o null si es un grupo fusionado. */
  matOrig: THREE.Material | null;
  /** Sólo en los fusionados: metálico y si lleva el relieve de panel de las fachadas. */
  metal?: boolean;
  rugosidad?: number;
  conRelieve?: boolean;
  /** true si la geometría ya está en el espacio de la pieza (fusionadas) y no hay que aplicar `matriz`. */
  horneada: boolean;
  matriz?: THREE.Matrix4;
}

/**
 * M8 · Junta en una sola geometría, con el color del material pasado a color de vértice, las sub-mallas de
 * una pieza que solo se distinguen por el color (gris, blanco, negro, madera, planta…). Se agrupan por
 * metálico / mate y por si llevan relieve de fachada. Así una hospitality pasa de 8 a 5 draw calls y un
 * módulo de garaje de 11 a 7. Las de equipo, luz, cristal, pantalla y rótulo siguen aparte.
 */
function fusionarSubmallas(subMeshes: THREE.Mesh[], conRelieve: (nombreMat: string) => boolean): SubmallaFusionada[] {
  const salida: SubmallaFusionada[] = [];
  const grupos = new Map<string, { geos: THREE.BufferGeometry[]; metal: boolean; relieve: boolean; rug: number[] }>();
  for (const sm of subMeshes) {
    const mat = (Array.isArray(sm.material) ? sm.material[0] : sm.material) as THREE.MeshStandardMaterial;
    const nombre = mat?.name ?? "";
    const fusionable =
      mat?.isMeshStandardMaterial && !mat.map && !mat.transparent && !MATS_SIN_FUSIONAR.has(nombre) &&
      mat.emissive.getHex() === 0;
    if (!fusionable) {
      salida.push({ nombre: sm.name, geometria: sm.geometry, matOrig: mat, horneada: false, matriz: sm.matrixWorld });
      continue;
    }
    const g = (sm.geometry.index ? sm.geometry.toNonIndexed() : sm.geometry.clone());
    for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal" && k !== "color") g.deleteAttribute(k);
    g.applyMatrix4(sm.matrixWorld);
    const n = g.attributes.position.count;
    const previo = mat.vertexColors ? (g.attributes.color as THREE.BufferAttribute | undefined) : undefined;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const f = previo ? [previo.getX(i), previo.getY(i), previo.getZ(i)] : [1, 1, 1];
      col[i * 3] = mat.color.r * f[0];
      col[i * 3 + 1] = mat.color.g * f[1];
      col[i * 3 + 2] = mat.color.b * f[2];
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    if (!g.attributes.normal) g.computeVertexNormals();
    const metal = mat.metalness > 0.5;
    const relieve = conRelieve(nombre);
    const clave = `${metal}|${relieve}`;
    let gr = grupos.get(clave);
    if (!gr) grupos.set(clave, (gr = { geos: [], metal, relieve, rug: [] }));
    gr.geos.push(g);
    gr.rug.push(mat.roughness);
  }
  for (const [clave, gr] of grupos) {
    const geometria = gr.geos.length === 1 ? gr.geos[0] : mergeGeometries(gr.geos, false);
    if (gr.geos.length > 1) for (const g of gr.geos) g.dispose();
    if (!geometria) continue;
    salida.push({
      nombre: `fusion_${clave}`,
      geometria,
      matOrig: null,
      metal: gr.metal,
      rugosidad: gr.rug.reduce((a, b) => a + b, 0) / gr.rug.length,
      conRelieve: gr.relieve,
      horneada: true,
    });
  }
  return salida;
}

/**
 * El tablón de la plaza: la pieza trae su hueco (RÓTULO_1) en blanco liso, que con el sol se quemaba y parecía un
 * panel vacío. Se le pinta un tablón de anuncios (cabecera, papeles clavados y líneas de texto) en un canvas pequeño.
 */
function crearMaterialTablon(): { material: THREE.MeshStandardMaterial; textura: THREE.CanvasTexture } | null {
  if (typeof document === "undefined") return null;
  const W = 1024, H = 512;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const g = cv.getContext("2d");
  if (!g) return null;
  const pintar = () => {
    g.fillStyle = "#222a36";
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#c8102e";
    g.fillRect(0, 0, W, 78);
    g.fillStyle = "#ffffff";
    g.font = `900 46px "Titillium Web", "Arial Narrow", system-ui, sans-serif`;
    g.textAlign = "left";
    g.textBaseline = "middle";
    g.fillText("TABLÓN DE ANUNCIOS", 32, 41);
    g.textAlign = "right";
    g.font = `700 30px "Titillium Web", "Arial Narrow", system-ui, sans-serif`;
    g.fillText("CALENDARIO · MUNDIALES", W - 32, 41);
    // papeles clavados: tonos apagados, para que no quemen con el sol
    const papeles = [
      [34, 110, 290, 170, "#cfd3d9", -0.012], [350, 104, 300, 150, "#dcd6c2", 0.01], [676, 112, 314, 180, "#c4cbd6", -0.008],
      [58, 306, 250, 164, "#d3cfc6", 0.012], [336, 290, 330, 184, "#c9d0d8", -0.01], [694, 312, 290, 156, "#d8d3c0", 0.008],
    ] as const;
    for (const [x, y, w, h, color, giro] of papeles) {
      g.save();
      g.translate(x + w / 2, y + h / 2);
      g.rotate(giro);
      g.fillStyle = "rgba(0,0,0,0.35)";
      g.fillRect(-w / 2 + 5, -h / 2 + 6, w, h);
      g.fillStyle = color;
      g.fillRect(-w / 2, -h / 2, w, h);
      g.fillStyle = "#3a4452";
      g.fillRect(-w / 2 + 16, -h / 2 + 18, w * 0.55, 14);
      g.fillStyle = "rgba(58,68,82,0.55)";
      for (let l = 0; l < 5; l++) g.fillRect(-w / 2 + 16, -h / 2 + 48 + l * 20, w * (l % 2 ? 0.7 : 0.82), 7);
      g.fillStyle = "#c8102e";
      g.beginPath();
      g.arc(0, -h / 2 + 8, 6, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  };
  pintar();
  const textura = new THREE.CanvasTexture(cv);
  textura.colorSpace = THREE.SRGBColorSpace;
  textura.anisotropy = 4;
  // la fuente del juego puede llegar después: se repinta al cargarse
  document.fonts?.ready.then(() => {
    pintar();
    textura.needsUpdate = true;
  });
  const material = new THREE.MeshStandardMaterial({ name: "TABLON", map: textura, roughness: 0.75, metalness: 0 });
  return { material, textura };
}

/** Construye 1 solo InstancedMesh con los halos luminosos en el suelo frente a las puertas interactivas. */
function construirHalosPuertas(puertas: PuertaMundo[]): THREE.InstancedMesh | null {
  const activas = puertas.filter((p) => p.sala);
  if (!activas.length) return null;

  const geo = new THREE.RingGeometry(0.75, 1.05, 24);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, forceSinglePass: true, transparent: true, opacity: 0.72 });
  const inst = new THREE.InstancedMesh(geo, mat, activas.length);
  inst.name = "halos_puertas";

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  activas.forEach((p, i) => {
    dummy.position.set(p.umbral.x, 0.05, p.umbral.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    col.set(p.color);
    inst.setColorAt(i, col);
  });
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  return inst;
}

/** Textura sutil de panelado arquitectónico (bumpMap) compartida para fachadas exteriores. */
function crearTexturaPaneladoFachada(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const cv = document.createElement("canvas");
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#888888";
  ctx.fillRect(0, 0, 128, 128);
  // Grano sutil de panel compuesto / hormigón visto
  for (let i = 0; i < 480; i++) {
    const px = (i * 47) % 128;
    const py = (i * 83) % 128;
    ctx.fillStyle = i % 2 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.05)";
    ctx.fillRect(px, py, 2, 2);
  }
  // Juntas de panelado arquitectónico
  ctx.strokeStyle = "rgba(0,0,0,0.28)";
  ctx.lineWidth = 2;
  for (let p = 0; p < 128; p += 32) {
    ctx.beginPath(); ctx.moveTo(p + 1, 0); ctx.lineTo(p + 1, 128); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p + 1); ctx.lineTo(128, p + 1); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  return tex;
}

/** Textura procedural de listones de madera para las tarimas frontales de hospitalities y prensa. */
function crearTexturaTarimaMadera(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const cv = document.createElement("canvas");
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#6e4e35";
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 16) {
    ctx.fillStyle = (y / 16) % 2 === 0 ? "#7a583d" : "#684830";
    ctx.fillRect(0, y, 128, 14);
    ctx.fillStyle = "rgba(25, 14, 8, 0.55)";
    ctx.fillRect(0, y + 14, 128, 2);
  }
  for (let i = 0; i < 320; i++) {
    const px = (i * 53) % 128;
    const py = (i * 29) % 128;
    ctx.fillStyle = i % 2 ? "rgba(255,235,205,0.05)" : "rgba(0,0,0,0.06)";
    ctx.fillRect(px, py, 12, 1);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Construye señalética ligera, arbustos, tarimas de madera, cajas de herramientas y carritos de servicio. */
function construirDetallesPlaza(
  maceteros: { x: number; z: number }[],
  tarimas: { x: number; z: number; ancho: number; fondo: number }[],
  sombras: boolean,
): THREE.Group {
  const g = new THREE.Group();
  g.name = "plaza_detalles";
  const dummy = new THREE.Object3D();

  // Jardinera, sustrato y olivo comparten un solo lote en toda la plaza.
  if (maceteros.length) {
    const olivos = plantar("olivo", maceteros.map((m,i) => ({
      ...m, especie:"leaf", escala:1, rot:i*2.4, tono:(i*.618)%1,
    })));
    olivos.castShadow = sombras;
    olivos.receiveShadow = true;
    g.add(olivos);
  }

  // 3. Tarimas de madera frente a hospitalities y sala de prensa (1 draw call)
  if (tarimas.length) {
    const tarGeo = new THREE.BoxGeometry(1, 0.08, 1);
    const texTar = crearTexturaTarimaMadera();
    const tarMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: texTar,
      roughness: 0.82,
      metalness: 0.04,
    });
    const tarInst = new THREE.InstancedMesh(tarGeo, tarMat, tarimas.length);
    tarInst.receiveShadow = true;
    tarimas.forEach((t, i) => {
      dummy.position.set(t.x, 0.04, t.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(t.ancho, 1, t.fondo);
      dummy.updateMatrix();
      tarInst.setMatrixAt(i, dummy.matrix);
    });
    tarInst.instanceMatrix.needsUpdate = true;
    g.add(tarInst);
  }

  // 4. Cajas de herramientas rodantes pegadas a los pilares de garajes (1 draw call)
  const cajasX = [-44.2, -34.2, -24.2, -14.2, -4.2, 14.2, 24.2, 44.2];
  const cajaGeo = new THREE.BoxGeometry(0.95, 0.86, 0.54);
  cajaGeo.translate(0, 0.43, 0);
  const cajaMat = new THREE.MeshStandardMaterial({ color: 0x252b35, roughness: 0.5, metalness: 0.45 });
  const cajaInst = new THREE.InstancedMesh(cajaGeo, cajaMat, cajasX.length);
  cajaInst.castShadow = sombras;
  cajaInst.receiveShadow = true;
  cajasX.forEach((cx, i) => {
    dummy.position.set(cx, 0, -24.3);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    cajaInst.setMatrixAt(i, dummy.matrix);
  });
  cajaInst.instanceMatrix.needsUpdate = true;
  g.add(cajaInst);

  return g;
}

/**
 * Monta todas las piezas del recinto en Three.js usando InstancedMesh para cada clave que se repite (≥ 2 veces)
 * y clonaPieza para piezas únicas. Actualiza las posiciones de puertas y coches desde las anclas reales de los .glb.
 */
export async function montarRecinto3D(
  plano: PlanoRecinto,
  sombrasIniciales: boolean,
  estaVivo: () => boolean,
  onListo?: () => void,
  alMontarEdificios?: (grupo: THREE.Group) => void,
): Promise<RecintoMontado> {
  const grupo = new THREE.Group();
  grupo.name = "paddock_edificios";

  const stats = {
    piezasTotal: plano.colocaciones.length,
    piezasCargadas: 0,
    gruposInstanciados: 0,
    cochesGaraje: 0,
  };
  const materialesPropios: THREE.Material[] = [];
  const geometriasPropias: THREE.BufferGeometry[] = [];
  const texturasPropias: THREE.Texture[] = [];
  const texPanel = crearTexturaPaneladoFachada();
  const liberarPiezas = () => {
    texPanel?.dispose();
    for (const m of materialesPropios) m.dispose();
    for (const t of texturasPropias) t.dispose();
    for (const g of geometriasPropias) g.dispose();
  };
  let sombras = sombrasIniciales;

  // R1: las posiciones del plano ya cuadran los anchos de las piezas y los pasillos entre garajes
  const posAjustadas = new Map<string, { x: number; z: number }>();
  for (const item of plano.colocaciones) posAjustadas.set(item.id, { x: item.x, z: item.z });

  // Agrupar colocaciones por clave para instanciar automáticamente todo lo que se repita ≥ 2 veces
  const porClave = new Map<string, ColocacionMundo[]>();
  for (const item of plano.colocaciones) {
    const arr = porClave.get(item.clave) ?? [];
    arr.push(item);
    porClave.set(item.clave, arr);
  }

  const puertaPorId = new Map(plano.puertas.map((p) => [p.id, p]));
  const propios: EdificioMundo[] = [];
  const cochesGaraje: CocheGaraje[] = [];
  const modulosGaraje: ModuloGaraje[] = [];
  const dummy = new THREE.Object3D();
  const matWorld = new THREE.Matrix4();
  const matItem = new THREE.Matrix4();
  const colTmp = new THREE.Color();
  const vecTmp = new THREE.Vector3();

  // Descargar el mobiliario mientras se generan las fachadas y los garajes.
  const pendientes = [];
  for (const [clave, items] of porClave) {
    if (clave === "exterior/macetero") { stats.piezasCargadas += items.length; continue; }
    if (clave === paddockJson.garajes.modulo) {
      // cada garaje, entero, lo levanta edificios3d.ts: por dentro, el frente al pit lane y la trasera que da al paddock
      for (const item of items) {
        dummy.position.set(item.x, 0, item.z);
        dummy.rotation.set(0, item.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        const color2 = item.color2 ?? `#${equipo2(item.color ?? "#8a909b").getHexString()}`, nombre = item.equipoNombre ?? "", color = item.color ?? "#8a909b";
        const en = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(dummy.matrix);
        const tras = en(5, 0, -10);
        propios.push({ id: `trasera_${item.id}`, clave: "plaza/garaje", x: tras.x, z: tras.z, rotY: item.rotY + Math.PI, equipoId: item.equipoId, nombre, color, color2 });
        modulosGaraje.push({ matriz: dummy.matrix.clone(), color, esJugador: item.esJugador });
        const puerta = puertaPorId.get(item.id);
        if (puerta) {
          const p = en(5, 0, -10.2), r = en(5, 7.36, -10.16);
          puerta.pos = { x: p.x, z: p.z };
          puerta.umbral = { x: p.x + Math.sin(item.rotY) * -2.1, z: p.z + Math.cos(item.rotY) * -2.1 };
          puerta.rotulo = { x: r.x, y: r.y, z: r.z };
        }
        for (const x of [3, 7]) cochesGaraje.push({ equipo: item.equipoGaraje, pos: en(x, 0, 4), rotY: item.rotY, color: item.color ?? "#e3261c", esJugador: item.esJugador });
      }
      stats.piezasCargadas += items.length;
      continue;
    }
    if (esEdificioPropio(clave)) {
      for (const item of items) {
        propios.push({ id: item.id, clave, x: item.x, z: item.z, rotY: item.rotY, equipoId: item.equipoId, nombre: item.equipoNombre ?? item.etiqueta ?? "", color: item.color ?? "#c8ccd0", color2: item.color2 ?? `#${equipo2(item.color ?? "#8a909b").getHexString()}` });
        const puerta = puertaPorId.get(item.id), fx = Math.sin(item.rotY), fz = Math.cos(item.rotY), d = puertaDe(clave);
        if (puerta) {
          const x = item.x + fz * d.x + fx * d.z, z = item.z - fx * d.x + fz * d.z;
          puerta.pos = { x, z };
          puerta.umbral = { x: x + fx * 2.1, z: z + fz * 2.1 };
        }
      }
      stats.piezasCargadas += items.length;
      continue;
    }
    pendientes.push({ clave, items, carga: cargaPieza("paddock", clave) });
  }

  // Hospitalities, sala de prensa, dirección de carrera y lo que hay suelto en la plaza
  const suelto = (clave: string) => (p: { x: number; z: number; rotY: number }, i: number): EdificioMundo => ({ ...p, id: `${clave}_${i}`, clave, nombre: "", color: ["#e8eaec", plano.ordenEquipos[0]?.color ?? "#c8141f", "#2f3b46", "#dfe3e6"][i % 4], color2: "#c8141f" });
  propios.push(...CARRITOS_PADDOCK.map(suelto("plaza/carrito")), ...POSTES_PADDOCK.map(suelto("plaza/poste")));
  propios.push(...murosDeBoxes(plano).map(({ x, z, rotY, garaje: g }) => ({ id: `muro_${g.id}`, clave: "plaza/muro", x, z, rotY, equipoId: g.equipoId, nombre: g.equipoNombre ?? "", color: g.color ?? "#8a909b", color2: g.color2 ?? `#${equipo2(g.color ?? "#8a909b").getHexString()}` })));
  propios.push({ id: "recta", clave: "plaza/recta", x: 0, z: -67.2, rotY: 0, nombre: "", color: "#ffffff", color2: "#ffffff" });
  const edificios = montarEdificios(propios, sombrasIniciales);
  grupo.add(edificios.grupo);

  if (estaVivo()) alMontarEdificios?.(grupo);
  await Promise.all(pendientes.map(p => p.carga));
  if (!estaVivo()) {
    edificios.dispose();
    liberarPiezas();
    return { grupo, puertas: plano.puertas, stats, fijarSombras: () => {}, dispose: () => {} };
  }
  for (const { clave, items, carga } of pendientes) {
    const plantilla = await carga;

    if (!plantilla) {
      for (const item of items) {
        const pos = posAjustadas.get(item.id)!;
        const m = cajaRespaldo(item.cajaFallback, item.color);
        m.position.set(pos.x, m.position.y, pos.z);
        m.rotation.y = item.rotY;
        grupo.add(m);
        geometriasPropias.push(m.geometry);
        materialesPropios.push(m.material as THREE.Material);
        stats.piezasCargadas++;
      }
      continue;
    }

    plantilla.plantilla.updateMatrixWorld(true);

    // Extraer anclas reales (puertas y coches) para cada colocación de esta clave
    for (const item of items) {
      const pos = posAjustadas.get(item.id)!;
      dummy.position.set(pos.x, 0, pos.z);
      dummy.rotation.set(0, item.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();

      // Actualizar posición exacta de puerta/uso desde el ancla del .glb
      const puerta = puertaPorId.get(item.id);
      if (puerta && item.ancla) {
        const anc = ancla(plantilla.plantilla, item.ancla);
        if (anc) {
          anc.getWorldPosition(vecTmp);
          vecTmp.applyMatrix4(dummy.matrix);
          puerta.pos = { x: vecTmp.x, z: vecTmp.z };
          // Umbral 2.1 m delante del ancla en dirección +Z local de la pieza
          const fx = Math.sin(item.rotY);
          const fz = Math.cos(item.rotY);
          puerta.umbral = { x: vecTmp.x + fx * 2.1, z: vecTmp.z + fz * 2.1 };
        }
      }
    }

    if (items.length >= 2) {
      // INSTANCING: 1 InstancedMesh por sub-malla de la plantilla para todas las copias
      const subMeshes: THREE.Mesh[] = [];
      plantilla.plantilla.traverse((o: any) => {
        if (o.isMesh && o.name !== "NAV") subMeshes.push(o);
      });

      const esExterior = clave.startsWith("exterior/");
      const partes = fusionarSubmallas(
        subMeshes,
        (n) => !esExterior && !!texPanel && /BLANCO|HORMIGON|PARED|MURO|FACHADA/i.test(n),
      );
      for (const sm of partes) {
        if (sm.horneada) geometriasPropias.push(sm.geometria);
        const matOrig = sm.matOrig as THREE.MeshStandardMaterial | null;
        const esEquipo1 = matOrig?.name === "EQUIPO";
        const esEquipo2 = matOrig?.name === "EQUIPO_2";
        const esDinamicoNoche = matOrig?.name === "LUZ" || matOrig?.name === "CRISTAL";
        const esFachada = !esExterior && (esEquipo1 || esEquipo2 || /BLANCO|HORMIGON|PARED|MURO|FACHADA/i.test(matOrig?.name ?? ""));
        let matUse: THREE.Material;
        if (!matOrig) {
          const m = new THREE.MeshStandardMaterial({
            name: "FUSION",
            vertexColors: true,
            roughness: sm.rugosidad ?? 0.5,
            metalness: sm.metal ? 1 : 0,
          });
          if (sm.conRelieve && texPanel) {
            m.bumpMap = texPanel;
            m.bumpScale = 0.014;
          }
          matUse = m;
          materialesPropios.push(matUse);
        } else if (esEquipo1 || esEquipo2) {
          // Para que instanceColor multiplique sin oscurecer, el color base debe ser blanco puro
          const m = matOrig.clone();
          m.color?.setHex(0xffffff);
          if (esFachada && texPanel) {
            m.bumpMap = texPanel;
            m.bumpScale = 0.014;
          }
          matUse = m;
          materialesPropios.push(matUse);
        } else if (esDinamicoNoche || (esFachada && texPanel)) {
          // Clonar LUZ/CRISTAL o fachadas con relieve para no mutar la plantilla compartida
          const m = matOrig.clone();
          if (esFachada && texPanel) {
            m.bumpMap = texPanel;
            m.bumpScale = 0.014;
          }
          matUse = m;
          materialesPropios.push(matUse);
        } else {
          matUse = matOrig;
        }

        const inst = new THREE.InstancedMesh(sm.geometria, matUse, items.length);
        inst.name = `inst_${clave}_${sm.nombre}`;
        inst.castShadow = sombras;
        inst.receiveShadow = true;

        items.forEach((item, i) => {
          const pos = posAjustadas.get(item.id)!;
          dummy.position.set(pos.x, 0, pos.z);
          dummy.rotation.set(0, item.rotY, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          matWorld.copy(dummy.matrix);
          if (sm.matriz) matWorld.multiply(sm.matriz);
          inst.setMatrixAt(i, matWorld);
          if (esEquipo1) {
            colTmp.set(item.color ?? "#8a909b");
            inst.setColorAt(i, colTmp);
          } else if (esEquipo2) {
            if (item.color2) colTmp.set(item.color2);
            else equipo2(item.color ?? "#8a909b", colTmp);
            inst.setColorAt(i, colTmp);
          }
        });
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        grupo.add(inst);
      }

      stats.gruposInstanciados++;
      stats.piezasCargadas += items.length;
    } else {
      // Pieza única: clonar normal
      const item = items[0];
      const pos = posAjustadas.get(item.id)!;
      const obj = clonaPieza(plantilla);
      if (item.color || item.color2) pintaEquipo(obj, item.color ?? "#888", item.color2);
      obj.position.set(pos.x, 0, pos.z);
      obj.rotation.y = item.rotY;
      const tablon = clave === "exterior/tablon" ? crearMaterialTablon() : null;
      if (tablon) {
        materialesPropios.push(tablon.material);
        texturasPropias.push(tablon.textura);
      }
      obj.traverse((o: any) => {
        if (o.isMesh && o.name !== "NAV") {
          o.castShadow = sombras;
          o.receiveShadow = true;
          if (tablon && !Array.isArray(o.material) && o.material?.name === "RÓTULO_1") {
            o.material = tablon.material;
            // los UV de la pieza son el desplegado de cubo de Blender: se rehacen planos (x, y) en una copia
            const geo = (o.geometry as THREE.BufferGeometry).clone();
            geo.computeBoundingBox();
            const { min, max } = geo.boundingBox!;
            const pos = geo.attributes.position;
            const uv = new Float32Array(pos.count * 2);
            for (let i = 0; i < pos.count; i++) {
              uv[i * 2] = (pos.getX(i) - min.x) / (max.x - min.x);
              uv[i * 2 + 1] = (pos.getY(i) - min.y) / (max.y - min.y);
            }
            geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
            o.geometry = geo;
            geometriasPropias.push(geo);
            return;
          }
          const procesarMatUnica = (m: any) => {
            const esDin = m?.name === "LUZ" || m?.name === "CRISTAL";
            const esFach = !clave.startsWith("exterior/") && /EQUIPO|BLANCO|HORMIGON|PARED|MURO|FACHADA/i.test(m?.name ?? "");
            if (esDin || (esFach && texPanel)) {
              const cl = m.clone();
              if (esFach && texPanel) {
                cl.bumpMap = texPanel;
                cl.bumpScale = 0.014;
              }
              materialesPropios.push(cl);
              return cl;
            }
            return m;
          };
          if (Array.isArray(o.material)) {
            o.material = o.material.map(procesarMatUnica);
          } else if (o.material) {
            o.material = procesarMatUnica(o.material);
          }
        }
      });
      grupo.add(obj);
      stats.piezasCargadas++;
    }
  }

  // M3 · Monoplazas en todos los garajes (dos lotes) y mecánicos en los rivales (4 draw calls)
  const garajesVivos = construirGarajesVivos(cochesGaraje, plano.colocaciones.length * 7919, sombras);
  grupo.add(garajesVivos.grupo);
  stats.cochesGaraje = cochesGaraje.length;
  const detalleGarajes = montarDetalleGarajes(modulosGaraje);
  if (detalleGarajes) grupo.add(detalleGarajes.grupo);

  // Añadir señalética de la explanada, tarimas, herramientas, carritos y arbustos suaves sobre maceteros
  const posMaceteros = plano.colocaciones
    .filter((c) => c.clave === "exterior/macetero")
    .map((c) => posAjustadas.get(c.id) ?? { x: c.x, z: c.z });
  const tarimas = plano.colocaciones
    .filter((c) => c.clave.startsWith("exterior/hospitality_") || c.clave === "exterior/sala_prensa")
    .map((c) => {
      const [lo, hi] = c.cajaFallback;
      const ancho = Math.max(4, hi[0] - lo[0] - 0.8);
      const frenteZ = c.z - hi[2];
      return { x: c.x, z: frenteZ - 1.35, ancho, fondo: 2.9 };
    });
  const gPlaza = construirDetallesPlaza(posMaceteros, tarimas, sombras);
  grupo.add(gPlaza);

  // Añadir halos de las puertas interactivas (1 draw call para todas las puertas)
  const halos = construirHalosPuertas(plano.puertas);
  if (halos) grupo.add(halos);

  onListo?.();

  return {
    grupo,
    puertas: plano.puertas,
    stats,
    fijarSombras(on: boolean) {
      sombras = on;
      grupo.traverse((o: any) => {
        if ((o.isMesh || o.isInstancedMesh) && o.name !== "NAV" && o.name !== "halos_puertas") {
          o.castShadow = on && !o.userData.sinSombra;
          o.receiveShadow = true;
        }
      });
    },
    actualizar(t: number) {
      garajesVivos.actualizar(t);
      detalleGarajes?.actualizar(t);
    },
    dispose() {
      garajesVivos.dispose();
      detalleGarajes?.dispose();
      edificios.dispose();
      liberarPiezas();
      gPlaza.traverse((o: any) => {
        if (o.isMesh || o.isInstancedMesh) {
          if (o.isInstancedMesh) o.dispose();
          o.geometry?.dispose();
          o.material?.map?.dispose();
          o.material?.dispose();
        }
      });
      if (halos) {
        halos.geometry.dispose();
        (halos.material as THREE.Material).dispose();
      }
    },
  };
}
