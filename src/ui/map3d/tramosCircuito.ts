// Datos de los circuitos reconstruidos (data/tramos). Solo se descargan los del circuito que se pide en la URL con
// ?tramos=ID, en un único fichero: vite.config.ts agrupa los tramos de cada circuito.
import { crearTramo, type Perfil } from "../editor/tramoLocal";

type Plan = Record<string, unknown>;
const enVite = !!import.meta.env?.MODE; // en los tests de Node no existe import.meta.glob
const planes = enVite ? import.meta.glob<Plan>("../../../data/tramos/vueltas/*.json", { import: "default" }) : {};
const perfiles = enVite ? import.meta.glob<Perfil>("../../../data/tramos/*.json", { import: "default" }) : {};

type Tramo = ReturnType<typeof crearTramo>;
const cargados = new Map<string, Tramo[]>();

/** Circuito pedido con ?tramos=ID, si es este. */
export const pideTramos = (id: string) => new URLSearchParams(globalThis.location?.search).get("tramos") === id;

/** Descarga los tramos del circuito si la URL los pide. Si falla la descarga, avisa y se corre con el circuito normal. */
export async function cargaTramos(id: string): Promise<void> {
  if (!pideTramos(id) || cargados.has(id)) return;
  try {
    if (id === "monza") { cargados.set(id, (await import("../editor/monza")).tramosMonza()); return; }
    const plan = await planes[`../../../data/tramos/vueltas/${id}.json`]?.();
    if (!plan) return;
    cargados.set(id, (await Promise.all(Object.keys(plan).map((n) => perfiles[`../../../data/tramos/${n}.json`]()))).map(crearTramo));
  } catch (e) { console.warn("tramos del circuito:", e); }
}

/** Los tramos ya descargados por cargaTramos, en orden de vuelta. */
export const tramosCargados = (id: string): Tramo[] | undefined => (pideTramos(id) ? cargados.get(id) : undefined);
