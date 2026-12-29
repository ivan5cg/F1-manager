// Sin importar Three.js en el menú: la red puede avanzar mientras se carga el módulo 3D.
import { getSharedDracoGltfLoader } from "./draco";
import { jsonConReintentos } from "./reintentos";
import type { GrupoPiezas, Manifiesto } from "./kit3d";

export const base = (g: GrupoPiezas) => `${import.meta.env.BASE_URL}assets/${g}/`;
const manCache = new Map<GrupoPiezas, Promise<Manifiesto | null>>();
// Una descarga compartida por lote. slice aísla los búferes que Draco transfiere a sus workers.
const paquetes = new Map<string, Promise<ArrayBuffer | null>>();
export function descargarPaquete(url: string) {
  let p = paquetes.get(url);
  if (!p) {
    p = fetch(url).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null);
    paquetes.set(url, p);
    p.then(datos => { if (!datos) paquetes.delete(url); });
  }
  return p;
}

/** Manifiesto de un grupo (en caché). null si no existe o no se puede leer. */
export function cargaManifiesto(grupo: GrupoPiezas): Promise<Manifiesto | null> {
  let p = manCache.get(grupo);
  if (!p) {
    p = jsonConReintentos<Manifiesto>(`${base(grupo)}manifest.json`, { cache: "no-cache" });
    manCache.set(grupo, p);
    p.then(man => { if (!man) manCache.delete(grupo); });
  }
  return p;
}

// Lanzar en paralelo el cargador, el lote y la escena. La escena reutiliza
// las promesas de cargaPieza, aunque llegue antes de terminar la decodificación.
export function precargarPiezas(grupo: GrupoPiezas) {
  void getSharedDracoGltfLoader().catch(() => {});
  const manifiesto = cargaManifiesto(grupo);
  void manifiesto.then(man => man?.paquete ? descargarPaquete(base(grupo) + man.paquete) : null);
  void Promise.all([manifiesto, import("./kit3d")]).then(([man, kit]) => {
    if (!man?.paquete) return;
    for (const [clave, pieza] of Object.entries(man.piezas)) {
      if (pieza.intervalo) void kit.cargaPieza(grupo, clave);
    }
  }).catch(() => {}); // el panel gestiona el error si falla la importación
}

export function cargarPaddock3d() {
  precargarPiezas("paddock");
  void import("../paddock/escena").catch(() => {});
  // la gente pesa 2,4 MB y la escena la espera para mostrarse
  void import("../paddock/personajesV2").then((m) => m.cargarRecursosV2()).catch(() => {});
  return import("../paddock/prueba");
}
