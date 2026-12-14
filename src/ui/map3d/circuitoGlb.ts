// Cargador y utilidades del paquete de circuito compilado (CONTRATO-CIRCUITOS-3D.md).
// Si un circuito aún no tiene paquete GLB o falla la descarga, devuelve null para caer limpiamente al motor procedural.
import { type CircuitoMeta, validaCircuitoMeta } from "../../../scripts/circuitos/esquema";
import { getSharedGltfLoader } from "./recursos";

const ASSET = (p: string) => `${(import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "./"}assets/${p}`;

export interface Material3D {
  name: string;
}

export interface Objeto3D {
  name: string;
  visible: boolean;
  isMesh?: boolean;
  castShadow?: boolean;
  receiveShadow?: boolean;
  material?: Material3D | Material3D[];
  traverse(cb: (o: Objeto3D) => void): void;
}

const metaCache = new Map<string, Promise<CircuitoMeta | null>>();
const paqueteCache = new Map<string, Promise<PaqueteCircuito | null>>();

export interface PaqueteCircuito {
  meta: CircuitoMeta;
  escena: Objeto3D;
}

/** Descarga y valida `public/assets/circuitos/<id>/meta.json` (cacheado). Devuelve null si no existe o falla. */
export function cargaMetaCircuito(id: string): Promise<CircuitoMeta | null> {
  let p = metaCache.get(id);
  if (!p) {
    p = fetch(ASSET(`circuitos/${id}/meta.json`))
      .then((r) => (r.ok ? r.json() : null))
      .then((raw) => {
        if (!raw) return null;
        const val = validaCircuitoMeta(raw);
        if (!val.ok) {
          console.warn(`meta.json inválido (${id}):`, val.errores);
          return null;
        }
        return raw as CircuitoMeta;
      })
      .catch(() => null);
    metaCache.set(id, p);
  }
  return p;
}

/** Descarga y cachea el paquete completo (`meta.json` + `circuito.glb` con Draco). Devuelve null si falta alguno. */
export function cargaPaqueteCircuito(id: string): Promise<PaqueteCircuito | null> {
  let p = paqueteCache.get(id);
  if (!p) {
    p = (async () => {
      try {
        const meta = await cargaMetaCircuito(id);
        if (!meta) return null;
        const loader = await getSharedGltfLoader();
        const gltf = await loader.loadAsync(ASSET(`circuitos/${id}/circuito.glb?v=${meta.hashGlb}`));
        const escena = gltf.scene as Objeto3D;
        escena.traverse((o) => {
          if (!o.isMesh) return;
          o.castShadow = !o.name.startsWith("PISTA") && !o.name.startsWith("PITLANE") && !o.name.startsWith("TERRENO");
          o.receiveShadow = true;
        });
        return { meta, escena };
      } catch (err) {
        console.warn(`circuito.glb (${id}):`, err);
        return null;
      }
    })();
    paqueteCache.set(id, p);
  }
  return p;
}

/** Conmuta la visibilidad de los nodos `_LOD0` (cerca/TV/a bordo) y `_LOD1` (vista aérea/lejana). */
export function aplicaLodCircuito(escena: Objeto3D, esAerea: boolean): void {
  escena.traverse((o) => {
    if (o.name.endsWith("_LOD0")) o.visible = !esAerea;
    else if (o.name.endsWith("_LOD1")) o.visible = esAerea;
  });
}

/** Sustituye los materiales de contrato (`MAT_*`) del GLB por los shaders/materiales vivos del motor. */
export function enlazaMaterialesCircuito(
  escena: Objeto3D,
  mapaMateriales: Record<string, Material3D | undefined>,
): void {
  escena.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    if (Array.isArray(o.material)) {
      o.material = o.material.map((m) => mapaMateriales[m.name] ?? m);
    } else {
      const reemplazo = mapaMateriales[o.material.name];
      if (reemplazo) o.material = reemplazo;
    }
  });
}

/** Interpola circularmente la cota Y y el peralte (rad) a la distancia `s` desde `meta.pista`. */
export function cotaYPeralteMeta(meta: CircuitoMeta, s: number): { y: number; peralte: number } {
  const cotas = meta.pista.cotas;
  const peraltes = meta.pista.peraltes;
  const n = cotas.length;
  const L = meta.georef.longitud;
  if (!n || L <= 0) return { y: 0, peralte: 0 };
  const sm = ((s % L) + L) % L;
  const f = (sm / L) * n;
  const i0 = Math.floor(f) % n;
  const i1 = (i0 + 1) % n;
  const t = f - Math.floor(f);
  return {
    y: cotas[i0] + (cotas[i1] - cotas[i0]) * t,
    peralte: peraltes[i0] + (peraltes[i1] - peraltes[i0]) * t,
  };
}

/** Muestrea posición 3D, tangente en planta y `sCercano` a lo largo del pit-lane (`u` en `[0, 1]`). */
export function muestreaPitMeta(
  meta: CircuitoMeta,
  u: number,
): { x: number; y: number; z: number; tx: number; tz: number; sCercano: number } {
  const pts = meta.pitlane.puntos;
  const m = pts.length;
  if (!m) return { x: 0, y: 0, z: 0, tx: 1, tz: 0, sCercano: 0 };
  if (m === 1) return { x: pts[0][0], y: pts[0][1], z: pts[0][2], tx: 1, tz: 0, sCercano: pts[0][3] };
  const uc = Math.max(0, Math.min(1, u));
  const f = uc * (m - 1);
  const i0 = Math.min(m - 2, Math.floor(f));
  const t = f - i0;
  const p0 = pts[i0];
  const p1 = pts[i0 + 1];
  const dx = p1[0] - p0[0];
  const dz = p1[2] - p0[2];
  const h = Math.hypot(dx, dz) || 1;
  const L = meta.georef.longitud;
  let ds = p1[3] - p0[3];
  if (L > 0) {
    if (ds > L * 0.5) ds -= L;
    else if (ds < -L * 0.5) ds += L;
  }
  const sCercano = L > 0 ? (((p0[3] + ds * t) % L) + L) % L : p0[3] + ds * t;
  return {
    x: p0[0] + dx * t,
    y: p0[1] + (p1[1] - p0[1]) * t,
    z: p0[2] + dz * t,
    tx: dx / h,
    tz: dz / h,
    sCercano,
  };
}
