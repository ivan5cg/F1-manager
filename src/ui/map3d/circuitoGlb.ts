// Cargador y utilidades del paquete de circuito compilado (CONTRATO-CIRCUITOS-3D.md).
// Si un circuito aún no tiene paquete GLB o falla la descarga, devuelve null para caer limpiamente al motor procedural.
import { type CircuitoMeta, validaCircuitoMeta } from "../../../scripts/circuitos/esquema";
import { fraccionBoxes } from "../geometriaVisual";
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
  geometry?: {
    attributes?: {
      position?: { count: number; getX(i: number): number; getZ(i: number): number };
      uv?: { count: number; getX(i: number): number; getY(i: number): number };
    };
  };
  traverse(cb: (o: Objeto3D) => void): void;
}

const metaCache = new Map<string, Promise<CircuitoMeta | null>>();
const paqueteCache = new Map<string, Promise<PaqueteCircuito | null>>();
const paqueteListo = new Map<string, PaqueteCircuito | null>();

const PREFIJOS_SIN_SOMBRA_PROPIA = [
  "PISTA",
  "PITLANE",
  "BOXES_EXPLANADA",
  "PIANOS",
  "ESCAPATORIAS",
  "TERRENO",
];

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
        if (!meta) {
          paqueteListo.set(id, null);
          return null;
        }
        const loader = await getSharedGltfLoader();
        const gltf = await loader.loadAsync(ASSET(`circuitos/${id}/circuito.glb?v=${meta.hashGlb}`));
        const escena = gltf.scene as Objeto3D;
        escena.traverse((o) => {
          if (!o.isMesh) return;
          o.castShadow = !PREFIJOS_SIN_SOMBRA_PROPIA.some((pref) => o.name.startsWith(pref));
          o.receiveShadow = true;
        });
        const paquete = { meta, escena };
        paqueteListo.set(id, paquete);
        return paquete;
      } catch (err) {
        console.warn(`circuito.glb (${id}):`, err);
        paqueteListo.set(id, null);
        return null;
      }
    })();
    paqueteCache.set(id, p);
  }
  return p;
}

/** Devuelve el paquete ya resuelto en caché para acceso síncrono dentro de buildWorld() (o null si no existe). */
export function paqueteCircuitoCargado(id: string): PaqueteCircuito | null {
  return paqueteListo.get(id) ?? null;
}

/** Escala del monoplaza en circuito 1:1: 1.0 de cerca y crecimiento comedido en vista aérea sin ensanchar la calzada. */
export function escalaMonoplazaAerea1a1(visualW: number, wReal: number, wOv: number): number {
  const denom = wOv - wReal;
  if (!(denom > 1e-6)) return 1;
  const t = Math.max(0, Math.min(1, (visualW - wReal) / denom));
  return 1 + t * Math.max(0, wOv / 3.1 - 1);
}

export interface MuestraPitReal {
  x: number;
  y: number;
  z: number;
  tx: number;
  tz: number;
  rx: number;
  rz: number;
  ty: number;
  s: number;
}

export interface CajonPitReal {
  x: number;
  y: number;
  z: number;
  tx: number;
  tz: number;
  rx: number;
  rz: number;
  ang: number;
  u: number;
  dist: number;
  s: number;
  lat: number;
}

export interface PitRealAdaptador {
  sample: (u: number, w: number, out: MuestraPitReal) => MuestraPitReal;
  uOfS: (s: number) => number;
  sEntry: number;
  sExit: number;
  totL: number;
  pitNear: Uint8Array;
  dist: (x: number, z: number) => number;
  cajones: number[][];
  cajonesReal: CajonPitReal[];
  cajonU: number[];
  cajonDist: number[];
  cajonS: number[];
  boxIniDist: number;
  boxSpanDist: number;
  boxSlotDist: number;
  asignaEquipos: (teamIds: string[]) => void;
  uDeEquipo: (teamId: string) => number | null;
  cajonDeEquipo: (teamId: string) => CajonPitReal | null;
}

/** Construye un adaptador compatible con `world.realPit` a partir de `meta.pitlane` (a escala 1:1). */
export function construyeRealPitDesdeMeta(
  meta: CircuitoMeta,
  opts: { L: number; X: Float32Array; Z: Float32Array; n: number; W_REAL: number; wr: Float32Array },
): PitRealAdaptador {
  const pts = meta.pitlane.puntos;
  const m = pts.length;
  const nearS = new Float32Array(Math.max(1, m));
  const distTr = new Float32Array(Math.max(1, m));
  const cumDist = new Float32Array(Math.max(1, m));
  const pitNear = new Uint8Array(opts.n);

  for (let k = 0; k < m; k++) {
    const px = pts[k][0];
    const pz = pts[k][2];
    nearS[k] = pts[k][3];
    if (k > 0) {
      cumDist[k] = cumDist[k - 1] + Math.hypot(px - pts[k - 1][0], pz - pts[k - 1][2]);
    }
    let minD2 = Infinity;
    for (let i = 0; i < opts.n; i++) {
      const dx = opts.X[i] - px;
      const dz = opts.Z[i] - pz;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD2) minD2 = d2;
      const thr = opts.W_REAL * opts.wr[i] + 8.5;
      if (d2 < thr * thr) pitNear[i] = 1;
    }
    distTr[k] = Math.sqrt(minD2);
  }

  // Proyecta cada cajón de meta.json sobre la polilínea del pit-lane para alinear coches, mecánicos, cámara y marcas pintadas.
  const cajonesReal: CajonPitReal[] = [];
  const cajonU: number[] = [];
  const cajonDist: number[] = [];
  const cajonS: number[] = [];
  if (m >= 2) {
    for (const c of meta.pitlane.cajones) {
      let bestD2 = Infinity;
      let bestK = 0;
      let bestT = 0;
      for (let k = 0; k < m - 1; k++) {
        const ax = pts[k][0], az = pts[k][2];
        const bx = pts[k + 1][0], bz = pts[k + 1][2];
        const dx = bx - ax, dz = bz - az;
        const l2 = dx * dx + dz * dz;
        const t = l2 > 1e-9 ? Math.max(0, Math.min(1, ((c[0] - ax) * dx + (c[2] - az) * dz) / l2)) : 0;
        const px = ax + dx * t, pz = az + dz * t;
        const d2 = (c[0] - px) ** 2 + (c[2] - pz) ** 2;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestK = k;
          bestT = t;
        }
      }
      const ax = pts[bestK][0], az = pts[bestK][2];
      const bx = pts[bestK + 1][0], bz = pts[bestK + 1][2];
      const sdx = bx - ax, sdz = bz - az;
      const sh = Math.hypot(sdx, sdz) || 1;
      const px = ax + sdx * bestT, pz = az + sdz * bestT;
      const srx = -sdz / sh, srz = sdx / sh;
      const lat = (c[0] - px) * srx + (c[2] - pz) * srz;
      const ang = c[3] ?? 0;
      const tx = Math.cos(ang), tz = -Math.sin(ang);
      const rx = -tz, rz = tx;
      const u = (bestK + bestT) / (m - 1);
      const d = cumDist[bestK] + bestT * (cumDist[bestK + 1] - cumDist[bestK]);
      const sc = muestreaPitMeta(meta, u).sCercano;
      cajonU.push(u);
      cajonDist.push(d);
      cajonS.push(sc);
      cajonesReal.push({ x: c[0], y: c[1], z: c[2], tx, tz, rx, rz, ang, u, dist: d, s: sc, lat });
    }
  } else if (m === 1) {
    for (const c of meta.pitlane.cajones) {
      const ang = c[3] ?? 0;
      const tx = Math.cos(ang), tz = -Math.sin(ang);
      const rx = -tz, rz = tx;
      cajonU.push(0);
      cajonDist.push(0);
      cajonS.push(pts[0][3]);
      cajonesReal.push({ x: c[0], y: c[1], z: c[2], tx, tz, rx, rz, ang, u: 0, dist: 0, s: pts[0][3], lat: 0 });
    }
  }

  let boxIniDist = 0;
  let boxSpanDist = 0;
  let boxSlotDist = 0;
  if (cajonDist.length >= 2) {
    const first = cajonDist[0];
    const last = cajonDist[cajonDist.length - 1];
    boxSlotDist = Math.abs(last - first) / (cajonDist.length - 1);
    boxIniDist = Math.min(first, last) - boxSlotDist * 0.5;
    boxSpanDist = boxSlotDist * cajonDist.length;
  } else if (cajonDist.length === 1) {
    boxSlotDist = 24;
    boxIniDist = cajonDist[0] - 12;
    boxSpanDist = 24;
  }

  const uEquipo = new Map<string, number>();
  const cajonEquipo = new Map<string, CajonPitReal>();
  const asignaEquipos = (teamIds: string[]): void => {
    uEquipo.clear();
    cajonEquipo.clear();
    if (!cajonU.length) return;
    teamIds.forEach((tid, k) => {
      const idx = Math.min(cajonU.length - 1, k);
      uEquipo.set(tid, cajonU[idx]);
      cajonEquipo.set(tid, cajonesReal[idx]);
    });
  };
  const uDeEquipo = (teamId: string): number | null => uEquipo.get(teamId) ?? null;
  const cajonDeEquipo = (teamId: string): CajonPitReal | null => cajonEquipo.get(teamId) ?? null;

  const sample = (u: number, _w: number, out: MuestraPitReal): MuestraPitReal => {
    const res = muestreaPitMeta(meta, u);
    let ty = 0;
    if (m >= 2) {
      const uc = Math.max(0, Math.min(1, u));
      const f = uc * (m - 1);
      const i0 = Math.min(m - 2, Math.floor(f));
      const p0 = pts[i0];
      const p1 = pts[i0 + 1];
      const dh = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]);
      ty = (p1[1] - p0[1]) / Math.max(0.1, dh);
    }
    out.x = res.x;
    out.y = res.y + 0.04;
    out.z = res.z;
    out.tx = res.tx;
    out.tz = res.tz;
    out.rx = -res.tz;
    out.rz = res.tx;
    out.ty = ty;
    out.s = res.sCercano;
    return out;
  };

  const uOfS = (s: number): number => {
    if (m < 2) return 0;
    return fraccionBoxes(s, opts.L, nearS, distTr);
  };

  const dist = (x: number, z: number): number => {
    if (!m) return Infinity;
    let d2 = Infinity;
    for (let k = 0; k < m; k++) {
      const dx = x - pts[k][0];
      const dz = z - pts[k][2];
      const q = dx * dx + dz * dz;
      if (q < d2) d2 = q;
    }
    return Math.sqrt(d2);
  };

  return {
    sample,
    uOfS,
    sEntry: meta.pitlane.entradaS,
    sExit: meta.pitlane.salidaS,
    totL: meta.pitlane.longitud,
    pitNear,
    dist,
    cajones: meta.pitlane.cajones,
    cajonesReal,
    cajonU,
    cajonDist,
    cajonS,
    boxIniDist,
    boxSpanDist,
    boxSlotDist,
    asignaEquipos,
    uDeEquipo,
    cajonDeEquipo,
  };
}

/**
 * Mide la anchura métrica real de `BOXES_EXPLANADA` en el GLB y calcula la coordenada
 * transversal normalizada `cajonU` en `[0, 1]` de los cajones de `meta.pitlane.cajones`.
 */
export function mideExplanadaGlb(escena: Objeto3D, meta: CircuitoMeta): { anchoExp: number; cajonU: number } {
  const ins: Array<{ x: number; z: number; v: number }> = [];
  const outs: Array<{ x: number; z: number; v: number }> = [];
  escena.traverse((o) => {
    if (!o.isMesh || o.name !== "BOXES_EXPLANADA") return;
    const pos = o.geometry?.attributes?.position;
    const uv = o.geometry?.attributes?.uv;
    if (!pos || !uv) return;
    const n = Math.min(pos.count, uv.count);
    for (let i = 0; i < n; i++) {
      const u = uv.getX(i);
      const v = uv.getY(i);
      const x = pos.getX(i);
      const z = pos.getZ(i);
      if (u <= 0.05) ins.push({ x, z, v });
      else if (u >= 0.95) outs.push({ x, z, v });
    }
  });

  if (!ins.length || !outs.length) return { anchoExp: 8.0, cajonU: 0.5 };

  let vMin = Infinity;
  let vMax = -Infinity;
  for (const p of ins) {
    if (p.v < vMin) vMin = p.v;
    if (p.v > vMax) vMax = p.v;
  }
  const vLo = vMin + (vMax - vMin) * 0.2;
  const vHi = vMin + (vMax - vMin) * 0.8;
  const anchos: number[] = [];
  for (const pi of ins) {
    if (pi.v < vLo || pi.v > vHi) continue;
    let bestDv = 0.8;
    let bestD = Infinity;
    for (const po of outs) {
      const dv = Math.abs(po.v - pi.v);
      if (dv < bestDv) {
        bestDv = dv;
        bestD = Math.hypot(po.x - pi.x, po.z - pi.z);
      }
    }
    if (Number.isFinite(bestD) && bestD > 0.5) anchos.push(bestD);
  }
  if (!anchos.length) return { anchoExp: 8.0, cajonU: 0.5 };
  anchos.sort((a, b) => a - b);
  const anchoExp = anchos[anchos.length >> 1];

  // Distancia del borde u=0 de BOXES_EXPLANADA al eje del pit-lane (= ancho rápido / 2).
  const pts = meta.pitlane.puntos;
  const distEjePit = (x: number, z: number): number => {
    if (pts.length < 2) return pts.length ? Math.hypot(x - pts[0][0], z - pts[0][2]) : 4.75;
    let bestD2 = Infinity;
    for (let k = 0; k < pts.length - 1; k++) {
      const ax = pts[k][0], az = pts[k][2];
      const bx = pts[k + 1][0], bz = pts[k + 1][2];
      const dx = bx - ax, dz = bz - az;
      const l2 = dx * dx + dz * dz;
      const t = l2 > 1e-9 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
      const d2 = (x - (ax + dx * t)) ** 2 + (z - (az + dz * t)) ** 2;
      if (d2 < bestD2) bestD2 = d2;
    }
    return Math.sqrt(bestD2);
  };

  let sumW = 0;
  let cntW = 0;
  for (const pi of ins) {
    if (pi.v < vLo || pi.v > vHi) continue;
    sumW += distEjePit(pi.x, pi.z);
    cntW++;
  }
  const wFast = cntW ? sumW / cntW : 4.75;

  let cajonU = 0.5;
  if (meta.pitlane.cajones.length) {
    let sumC = 0;
    for (const c of meta.pitlane.cajones) sumC += distEjePit(c[0], c[2]);
    const distC = sumC / meta.pitlane.cajones.length;
    cajonU = Math.max(0.18, Math.min(0.82, (distC - wFast) / Math.max(1, anchoExp)));
  }
  return { anchoExp, cajonU };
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
