import type {
  BarrierType,
  KerbStyle,
  TrackBarrierZone,
  TrackBridge,
  TrackGrandstandSpec,
  TrackGravelStrip,
  TrackGravelZone,
  TrackKerbZone,
  TrackPaintZone,
  TrackSausageKerb,
  TrackVisualGeoref,
  TrackVisualProfile,
  TrackWallMargin,
} from "../trackVisualsSchema";

export type CapaEditor =
  | "pianos"
  | "salchichas"
  | "grava"
  | "tirasGrava"
  | "pintura"
  | "escapatorias"
  | "barreras"
  | "margenMuro"
  | "vallas"
  | "gradas"
  | "boxes";

export interface RefElemento {
  capa: CapaEditor;
  indice: number;
}

export interface InfoCapa {
  id: CapaEditor;
  nombre: string;
  color: string;
  esLista: boolean;
  ayuda: string;
}

export const CAPAS_EDITOR: InfoCapa[] = [
  { id: "pianos", nombre: "Pianos", color: "#ef4444", esLista: true, ayuda: "Tramos de piano (s0, s1, lado, estilo, ancho, astroturf)" },
  { id: "salchichas", nombre: "Salchichas / Bolardos", color: "#f59e0b", esLista: true, ayuda: "Salchichas disuasorias y bolardos FIA puntuales" },
  { id: "grava", nombre: "Grava", color: "#d6b37c", esLista: true, ayuda: "Trampas de grava (gravelZones)" },
  { id: "tirasGrava", nombre: "Tiras de grava", color: "#fbbf24", esLista: true, ayuda: "Tiras estrechas de grava FIA tras el piano (gravelStrips)" },
  { id: "pintura", nombre: "Asfalto pintado", color: "#38bdf8", esLista: true, ayuda: "Zonas localizadas de pintura sobre escapatoria (paintZones)" },
  { id: "escapatorias", nombre: "Escapatorias", color: "#2dd4bf", esLista: true, ayuda: "Escapatorias explícitas [s0, s1, lado, ancho] (runoffZones)" },
  { id: "barreras", nombre: "Barreras", color: "#a78bfa", esLista: true, ayuda: "Tipo de barrera por tramo y lado (concrete, armco, tecpro, tyres)" },
  { id: "margenMuro", nombre: "Distancia muro", color: "#c084fc", esLista: true, ayuda: "Ajuste local de distancia al muro en metros (wallMargins)" },
  { id: "vallas", nombre: "Vallas y pórticos", color: "#94a3b8", esLista: true, ayuda: "Pórticos/puentes con marca sobre la pista y vallas de publicidad" },
  { id: "gradas", nombre: "Gradas", color: "#60a5fa", esLista: true, ayuda: "Gradas declarativas (s0, s1, lado, profundidad, altura)" },
  { id: "boxes", nombre: "Pit-lane y boxes", color: "#f472b6", esLista: false, ayuda: "Parámetros visuales de entrada/salida y edificio de boxes" },
];

export const CAPAS_MAP: Record<CapaEditor, InfoCapa> = Object.fromEntries(
  CAPAS_EDITOR.map((c) => [c.id, c]),
) as Record<CapaEditor, InfoCapa>;

export function clonarPerfil(p: TrackVisualProfile): TrackVisualProfile {
  return JSON.parse(JSON.stringify(p)) as TrackVisualProfile;
}

export function normalizarGrava(g: readonly [number, number] | TrackGravelZone): TrackGravelZone {
  if (Array.isArray(g)) {
    const t = g as readonly [number, number];
    return { s0: t[0], s1: t[1], side: 0, startOffset: 0 };
  }
  return { side: 0, startOffset: 0, ...(g as TrackGravelZone) };
}

export function normalizarTiraGrava(g: readonly [number, number] | TrackGravelStrip): TrackGravelStrip {
  if (Array.isArray(g)) {
    const t = g as readonly [number, number];
    return { s0: t[0], s1: t[1], side: 0, width: 2.8 };
  }
  return { side: 0, width: 2.8, ...(g as TrackGravelStrip) };
}

export function formatearSide(side: number | undefined): string {
  if (side === -1) return "Izq (-1)";
  if (side === 1) return "Der (+1)";
  return "Ambos (0)";
}

export function obtenerListaCapa(p: TrackVisualProfile, capa: CapaEditor): unknown[] {
  switch (capa) {
    case "pianos": return [...(p.kerbZones ?? [])];
    case "salchichas": return [...(p.sausageKerbs ?? [])];
    case "grava": return [...(p.gravelZones ?? [])];
    case "tirasGrava": return [...(p.gravelStrips ?? [])];
    case "pintura": return [...(p.paintZones ?? [])];
    case "escapatorias": return [...(p.runoffZones ?? [])];
    case "barreras": return [...(p.barrierZones ?? [])];
    case "margenMuro": return [...(p.wallMargins ?? [])];
    case "vallas": return [...(p.bridges ?? [])];
    case "gradas": return [...(p.grandstands ?? [])];
    case "boxes": return [];
  }
}

export function guardarListaCapa(p: TrackVisualProfile, capa: CapaEditor, lista: unknown[]): TrackVisualProfile {
  const n = clonarPerfil(p);
  const limpia = lista.length ? lista : undefined;
  switch (capa) {
    case "pianos": n.kerbZones = limpia as TrackKerbZone[] | undefined; break;
    case "salchichas": n.sausageKerbs = limpia as TrackSausageKerb[] | undefined; break;
    case "grava": n.gravelZones = limpia as (readonly [number, number] | TrackGravelZone)[] | undefined; break;
    case "tirasGrava": n.gravelStrips = limpia as (readonly [number, number] | TrackGravelStrip)[] | undefined; break;
    case "pintura": n.paintZones = limpia as TrackPaintZone[] | undefined; break;
    case "escapatorias": n.runoffZones = limpia as (readonly [number, number, -1 | 0 | 1, number])[] | undefined; break;
    case "barreras": n.barrierZones = limpia as TrackBarrierZone[] | undefined; break;
    case "margenMuro": n.wallMargins = limpia as TrackWallMargin[] | undefined; break;
    case "vallas": n.bridges = limpia as TrackBridge[] | undefined; break;
    case "gradas": n.grandstands = limpia as TrackGrandstandSpec[] | undefined; break;
    case "boxes": break;
  }
  return n;
}

export interface RangoElemento {
  s0: number;
  s1: number;
  side: -1 | 0 | 1;
  esPuntual: boolean;
  /** Distancia desde el borde o ancho del elemento en metros (para tirador lateral 2D). */
  lateralM?: number;
  /** Distancia opcional al borde del asfalto en metros (p. ej. gradas manuales). */
  offsetM?: number;
}

export function leerRangoElemento(p: TrackVisualProfile, ref: RefElemento): RangoElemento | null {
  const lista = obtenerListaCapa(p, ref.capa);
  const el = lista[ref.indice];
  if (el === undefined) return null;

  switch (ref.capa) {
    case "pianos": {
      const k = el as TrackKerbZone;
      return { s0: k.s0, s1: k.s1, side: k.side, esPuntual: false, lateralM: k.width ?? p.kerbWidth ?? 1.3 };
    }
    case "salchichas": {
      const s = el as TrackSausageKerb;
      return { s0: s.s, s1: s.s, side: s.side, esPuntual: true, lateralM: s.offset ?? 0.9 };
    }
    case "grava": {
      const g = normalizarGrava(el as readonly [number, number] | TrackGravelZone);
      return { s0: g.s0, s1: g.s1, side: g.side ?? 0, esPuntual: false, lateralM: g.startOffset ?? 0 };
    }
    case "tirasGrava": {
      const g = normalizarTiraGrava(el as readonly [number, number] | TrackGravelStrip);
      return { s0: g.s0, s1: g.s1, side: g.side ?? 0, esPuntual: false, lateralM: g.width ?? 2.8 };
    }
    case "pintura": {
      const z = el as TrackPaintZone;
      return { s0: z.s0, s1: z.s1, side: z.side, esPuntual: false };
    }
    case "escapatorias": {
      const r = el as readonly [number, number, -1 | 0 | 1, number];
      return { s0: r[0], s1: r[1], side: r[2], esPuntual: false, lateralM: r[3] };
    }
    case "barreras": {
      const b = el as TrackBarrierZone;
      return { s0: b.s0, s1: b.s1, side: b.side, esPuntual: false };
    }
    case "margenMuro": {
      const m = el as TrackWallMargin;
      return { s0: m.s0, s1: m.s1, side: m.side, esPuntual: false, lateralM: m.margin };
    }
    case "vallas": {
      const b = el as TrackBridge;
      return { s0: b.s, s1: b.s, side: 0, esPuntual: true };
    }
    case "gradas": {
      const g = el as TrackGrandstandSpec;
      return { s0: g.s0, s1: g.s1, side: g.side, esPuntual: false, lateralM: g.depth ?? (g.main ? 22 : 16), offsetM: g.offset };
    }
    default:
      return null;
  }
}

export function describirElemento(p: TrackVisualProfile, ref: RefElemento): string {
  const lista = obtenerListaCapa(p, ref.capa);
  const el = lista[ref.indice];
  if (el === undefined) return "—";
  const r = leerRangoElemento(p, ref);
  if (!r) return "—";
  const pos = r.esPuntual ? `s=${Math.round(r.s0)} m` : `${Math.round(r.s0)}–${Math.round(r.s1)} m`;
  if (ref.capa === "pianos") {
    const k = el as TrackKerbZone;
    return `${pos} · ${formatearSide(k.side)} · ${k.style ?? "sawtooth"}`;
  }
  if (ref.capa === "barreras") {
    const b = el as TrackBarrierZone;
    return `${pos} · ${formatearSide(b.side)} · ${b.type}`;
  }
  if (ref.capa === "margenMuro") {
    const m = el as TrackWallMargin;
    return `${pos} · ${formatearSide(m.side)} · ${m.margin >= 0 ? "+" : ""}${m.margin.toFixed(1)} m`;
  }
  if (ref.capa === "escapatorias") {
    const e = el as readonly [number, number, -1 | 0 | 1, number];
    return `${pos} · ${formatearSide(e[2])} · ${e[3].toFixed(1)} m`;
  }
  if (ref.capa === "gradas") {
    const g = el as TrackGrandstandSpec;
    const offTxt = g.offset !== undefined ? ` · +${g.offset.toFixed(1)} m` : "";
    return `${pos} · ${formatearSide(g.side)}${offTxt}${g.main ? " ★" : ""}`;
  }
  if (ref.capa === "vallas") {
    const b = el as TrackBridge;
    return `${pos} · marca #${b.brand ?? 0}`;
  }
  return `${pos} · ${formatearSide(r.side)}`;
}

export function actualizarRangoElemento(
  p: TrackVisualProfile,
  ref: RefElemento,
  cambios: { s0?: number; s1?: number; side?: -1 | 0 | 1; lateralM?: number; offsetM?: number | null },
): TrackVisualProfile {
  const lista = obtenerListaCapa(p, ref.capa);
  const el = lista[ref.indice];
  if (el === undefined) return p;

  const rd = (v: number) => Math.round(v * 10) / 10;
  let nuevo: unknown = el;

  switch (ref.capa) {
    case "pianos": {
      const k = { ...(el as TrackKerbZone) };
      if (cambios.s0 !== undefined) k.s0 = rd(cambios.s0);
      if (cambios.s1 !== undefined) k.s1 = rd(cambios.s1);
      if (cambios.side !== undefined) k.side = cambios.side;
      if (cambios.lateralM !== undefined) k.width = Math.max(0.4, Math.min(3.5, rd(cambios.lateralM)));
      nuevo = k;
      break;
    }
    case "salchichas": {
      const s = { ...(el as TrackSausageKerb) };
      if (cambios.s0 !== undefined) s.s = rd(cambios.s0);
      if (cambios.side !== undefined && (cambios.side === -1 || cambios.side === 1)) s.side = cambios.side;
      if (cambios.lateralM !== undefined) s.offset = Math.max(0.2, Math.min(5, rd(cambios.lateralM)));
      nuevo = s;
      break;
    }
    case "grava": {
      const g = normalizarGrava(el as readonly [number, number] | TrackGravelZone);
      if (cambios.s0 !== undefined) g.s0 = rd(cambios.s0);
      if (cambios.s1 !== undefined) g.s1 = rd(cambios.s1);
      if (cambios.side !== undefined) g.side = cambios.side;
      if (cambios.lateralM !== undefined) g.startOffset = Math.max(0, Math.min(40, rd(cambios.lateralM)));
      nuevo = g;
      break;
    }
    case "tirasGrava": {
      const g = normalizarTiraGrava(el as readonly [number, number] | TrackGravelStrip);
      if (cambios.s0 !== undefined) g.s0 = rd(cambios.s0);
      if (cambios.s1 !== undefined) g.s1 = rd(cambios.s1);
      if (cambios.side !== undefined) g.side = cambios.side;
      if (cambios.lateralM !== undefined) g.width = Math.max(0.5, Math.min(12, rd(cambios.lateralM)));
      nuevo = g;
      break;
    }
    case "pintura": {
      const z = { ...(el as TrackPaintZone) };
      if (cambios.s0 !== undefined) z.s0 = rd(cambios.s0);
      if (cambios.s1 !== undefined) z.s1 = rd(cambios.s1);
      if (cambios.side !== undefined) z.side = cambios.side;
      nuevo = z;
      break;
    }
    case "escapatorias": {
      const r = [...(el as readonly [number, number, -1 | 0 | 1, number])] as [number, number, -1 | 0 | 1, number];
      if (cambios.s0 !== undefined) r[0] = rd(cambios.s0);
      if (cambios.s1 !== undefined) r[1] = rd(cambios.s1);
      if (cambios.side !== undefined) r[2] = cambios.side;
      if (cambios.lateralM !== undefined) r[3] = Math.max(1, Math.min(80, rd(cambios.lateralM)));
      nuevo = r;
      break;
    }
    case "barreras": {
      const b = { ...(el as TrackBarrierZone) };
      if (cambios.s0 !== undefined) b.s0 = rd(cambios.s0);
      if (cambios.s1 !== undefined) b.s1 = rd(cambios.s1);
      if (cambios.side !== undefined) b.side = cambios.side;
      nuevo = b;
      break;
    }
    case "margenMuro": {
      const m = { ...(el as TrackWallMargin) };
      if (cambios.s0 !== undefined) m.s0 = rd(cambios.s0);
      if (cambios.s1 !== undefined) m.s1 = rd(cambios.s1);
      if (cambios.side !== undefined) m.side = cambios.side;
      if (cambios.lateralM !== undefined) m.margin = Math.max(-15, Math.min(60, rd(cambios.lateralM)));
      nuevo = m;
      break;
    }
    case "vallas": {
      const b = { ...(el as TrackBridge) };
      if (cambios.s0 !== undefined) b.s = rd(cambios.s0);
      nuevo = b;
      break;
    }
    case "gradas": {
      const g = { ...(el as TrackGrandstandSpec) };
      if (cambios.s0 !== undefined) g.s0 = rd(cambios.s0);
      if (cambios.s1 !== undefined) g.s1 = rd(cambios.s1);
      if (cambios.side !== undefined && (cambios.side === -1 || cambios.side === 1)) g.side = cambios.side;
      if (cambios.lateralM !== undefined) g.depth = Math.max(4, Math.min(45, rd(cambios.lateralM)));
      if (cambios.offsetM === null) delete g.offset;
      else if (cambios.offsetM !== undefined) g.offset = Math.max(0, Math.min(150, rd(cambios.offsetM)));
      nuevo = g;
      break;
    }
  }
  lista[ref.indice] = nuevo;
  return guardarListaCapa(p, ref.capa, lista);
}

export function invertirLado(side: -1 | 0 | 1): -1 | 0 | 1 {
  if (side === -1) return 1;
  if (side === 1) return -1;
  return 0;
}

/** Desplaza un elemento completo a lo largo de la pista sin variar su longitud (opcionalmente cambiando de lado). */
export function moverElemento(
  p: TrackVisualProfile,
  ref: RefElemento,
  deltaS: number,
  trackLength: number,
  nuevoSide?: -1 | 0 | 1,
): TrackVisualProfile {
  const r = leerRangoElemento(p, ref);
  if (!r) return p;
  const modL = (v: number) => ((v % trackLength) + trackLength) % trackLength;
  const cambios: { s0?: number; s1?: number; side?: -1 | 0 | 1 } = {
    s0: modL(r.s0 + deltaS),
  };
  if (!r.esPuntual) cambios.s1 = modL(r.s1 + deltaS);
  if (nuevoSide !== undefined && r.side !== 0) cambios.side = nuevoSide;
  return actualizarRangoElemento(p, ref, cambios);
}

export function crearElementoPorDefecto(
  capa: CapaEditor,
  s0: number,
  s1: number,
  side: -1 | 1,
): unknown {
  const a = Math.round(Math.min(s0, s1));
  const b = Math.round(Math.max(s0, s1));
  const sEnd = b - a < 6 ? a + 40 : b;
  switch (capa) {
    case "pianos":
      return { s0: a, s1: sEnd, side, style: "sawtooth" as KerbStyle, width: 1.35 };
    case "salchichas":
      return { s: Math.round(s0), side, offset: 0.95, bollard: true };
    case "grava":
      return { s0: a, s1: sEnd, side, startOffset: 0 };
    case "tirasGrava":
      return { s0: a, s1: sEnd, side, width: 2.8 };
    case "pintura":
      return { s0: a, s1: sEnd, side, color: 0x1a56b8, accent: 0xffffff, pattern: 1 };
    case "escapatorias":
      return [a, sEnd, side, 18] as const;
    case "barreras":
      return { s0: a, s1: sEnd, side, type: "tecpro" as BarrierType };
    case "margenMuro":
      return { s0: a, s1: sEnd, side, margin: 4 };
    case "vallas":
      return { s: Math.round(s0), brand: 0 };
    case "gradas":
      return { s0: a, s1: sEnd, side, depth: 16, height: 12 };
    default:
      return null;
  }
}

export function duplicarElementos(
  p: TrackVisualProfile,
  refs: RefElemento[],
  espejo = false,
  offsetS = 0,
): { perfil: TrackVisualProfile; nuevos: RefElemento[] } {
  let actual = clonarPerfil(p);
  const nuevos: RefElemento[] = [];
  for (const ref of refs) {
    const lista = obtenerListaCapa(actual, ref.capa);
    const orig = lista[ref.indice];
    if (orig === undefined) continue;
    const copia = JSON.parse(JSON.stringify(orig));
    if (Array.isArray(copia)) {
      if (ref.capa === "escapatorias") {
        copia[0] += offsetS;
        copia[1] += offsetS;
        if (espejo && (copia[2] === -1 || copia[2] === 1)) copia[2] = -copia[2];
      } else {
        copia[0] += offsetS;
        copia[1] += offsetS;
      }
    } else if (copia && typeof copia === "object") {
      const obj = copia as Record<string, unknown>;
      if (typeof obj.s0 === "number") obj.s0 += offsetS;
      if (typeof obj.s1 === "number") obj.s1 += offsetS;
      if (typeof obj.s === "number") obj.s += offsetS;
      if (espejo) {
        const s = obj.side as number | undefined;
        if (s === -1 || s === 1) obj.side = -s;
        else if (s === undefined) obj.side = 1;
      }
    }
    const idxNuevo = lista.length;
    lista.push(copia);
    actual = guardarListaCapa(actual, ref.capa, lista);
    nuevos.push({ capa: ref.capa, indice: idxNuevo });
  }
  return { perfil: actual, nuevos };
}

export function borrarElementos(p: TrackVisualProfile, refs: RefElemento[]): TrackVisualProfile {
  let actual = clonarPerfil(p);
  const porCapa = new Map<CapaEditor, number[]>();
  for (const r of refs) {
    const arr = porCapa.get(r.capa) ?? [];
    arr.push(r.indice);
    porCapa.set(r.capa, arr);
  }
  for (const [capa, idxs] of porCapa.entries()) {
    const lista = obtenerListaCapa(actual, capa);
    const borrar = new Set(idxs);
    const filtrada = lista.filter((_, i) => !borrar.has(i));
    actual = guardarListaCapa(actual, capa, filtrada);
  }
  return actual;
}

export function aplicarCambioEnLote(
  p: TrackVisualProfile,
  refs: RefElemento[],
  patch: Record<string, unknown>,
): TrackVisualProfile {
  let actual = clonarPerfil(p);
  for (const ref of refs) {
    const lista = obtenerListaCapa(actual, ref.capa);
    const el = lista[ref.indice];
    if (el === undefined) continue;
    if (ref.capa === "grava" && Array.isArray(el)) {
      const norm = normalizarGrava(el as unknown as readonly [number, number]);
      lista[ref.indice] = { ...norm, ...patch };
    } else if (ref.capa === "tirasGrava" && Array.isArray(el)) {
      const norm = normalizarTiraGrava(el as unknown as readonly [number, number]);
      lista[ref.indice] = { ...norm, ...patch };
    } else if (ref.capa === "escapatorias" && Array.isArray(el)) {
      const arr = [...el];
      if (patch.side !== undefined) arr[2] = patch.side;
      if (patch.width !== undefined) arr[3] = patch.width;
      lista[ref.indice] = arr;
    } else if (el && typeof el === "object") {
      lista[ref.indice] = { ...(el as Record<string, unknown>), ...patch };
    }
    actual = guardarListaCapa(actual, ref.capa, lista);
  }
  return actual;
}

export interface CambioResumen {
  seccion: string;
  detalle: string;
}

/** Calcula un resumen legible de las diferencias entre el perfil guardado y el editado. */
export function resumenCambios(base: TrackVisualProfile, actual: TrackVisualProfile): CambioResumen[] {
  const cambios: CambioResumen[] = [];
  const listaClaves: { clave: keyof TrackVisualProfile; nombre: string }[] = [
    { clave: "kerbZones", nombre: "Pianos" },
    { clave: "sausageKerbs", nombre: "Salchichas / bolardos" },
    { clave: "gravelZones", nombre: "Grava" },
    { clave: "gravelStrips", nombre: "Tiras de grava" },
    { clave: "paintZones", nombre: "Asfalto pintado" },
    { clave: "runoffZones", nombre: "Escapatorias" },
    { clave: "barrierZones", nombre: "Barreras" },
    { clave: "wallMargins", nombre: "Distancia muro" },
    { clave: "bridges", nombre: "Pórticos" },
    { clave: "grandstands", nombre: "Gradas" },
  ];

  for (const { clave, nombre } of listaClaves) {
    const a = (base[clave] as unknown[] | undefined) ?? [];
    const b = (actual[clave] as unknown[] | undefined) ?? [];
    if (JSON.stringify(a) === JSON.stringify(b)) continue;
    const minL = Math.min(a.length, b.length);
    let mod = 0;
    for (let i = 0; i < minL; i++) {
      if (JSON.stringify(a[i]) !== JSON.stringify(b[i])) mod++;
    }
    const add = Math.max(0, b.length - a.length);
    const del = Math.max(0, a.length - b.length);
    const partes: string[] = [];
    if (mod > 0) partes.push(`${mod} modificado(s)`);
    if (add > 0) partes.push(`${add} añadido(s)`);
    if (del > 0) partes.push(`${del} eliminado(s)`);
    cambios.push({ seccion: nombre, detalle: partes.join(", ") || `${a.length} → ${b.length}` });
  }

  const camposSimples: { clave: keyof TrackVisualProfile; nombre: string }[] = [
    { clave: "biome", nombre: "Bioma" },
    { clave: "kerbs", nombre: "Paleta de pianos" },
    { clave: "kerbWidth", nombre: "Ancho base de piano" },
    { clave: "kerbAstroturf", nombre: "Astroturf" },
    { clave: "runoff", nombre: "Escapatoria base" },
    { clave: "asphaltColor", nombre: "Color de asfalto" },
    { clave: "adBrands", nombre: "Marcas de vallas" },
    { clave: "barrier", nombre: "Colores de barrera" },
    { clave: "gradas", nombre: "Estilo de gradas" },
    { clave: "boxes", nombre: "Estilo de boxes" },
    { clave: "porticoSalida", nombre: "Pórtico de salida" },
    { clave: "pitEntryLead", nombre: "Avance entrada pit-lane" },
    { clave: "pitExitExtend", nombre: "Prolongación salida pit-lane" },
    { clave: "pitRampIn", nombre: "Rampa entrada boxes" },
    { clave: "pitRampOut", nombre: "Rampa salida boxes" },
    { clave: "pitLimites", nombre: "Líneas de limitación" },
    { clave: "pitInterior", nombre: "Salida por el interior" },
    { clave: "pitBoxVisual", nombre: "Garajes solo visuales" },
    { clave: "pitBoxRange", nombre: "Tramo edificio de boxes" },
    { clave: "useOsmPit", nombre: "Polilínea OSM de boxes" },
    { clave: "ignoreOsmGradas", nombre: "Ignorar gradas OSM" },
    { clave: "georef", nombre: "Georreferencia y alineación 2D" },
  ];

  for (const { clave, nombre } of camposSimples) {
    if (JSON.stringify(base[clave]) !== JSON.stringify(actual[clave])) {
      cambios.push({
        seccion: nombre,
        detalle: `${JSON.stringify(base[clave] ?? "—")} → ${JSON.stringify(actual[clave] ?? "—")}`,
      });
    }
  }
  return cambios;
}

export interface ParAlineacion {
  /** Coordenadas del punto en la referencia sin transformar (relativas a cx, cy en metros). */
  srcX: number;
  srcY: number;
  /** Coordenadas reales sobre la pista en el juego (relativas a cx, cy en metros). */
  dstX: number;
  dstY: number;
}

/**
 * Calcula escala, rotación (grados) y desplazamiento (dx, dy en metros) mediante ajuste
 * de similitud por mínimos cuadrados a partir de 2 o más pares de puntos de control.
 * Con `fijarEscala = true`, realiza un ajuste rígido (rotación + traslación con `scale = 1`).
 */
export function calcularAlineacionSimilitud(
  pares: ParAlineacion[],
  fijarEscala = false,
): Required<Pick<TrackVisualGeoref, "scale" | "rot" | "dx" | "dy">> | null {
  if (pares.length < 2) return null;
  const n = pares.length;
  let uxMean = 0, uyMean = 0, wxMean = 0, wyMean = 0;
  for (const p of pares) {
    uxMean += p.srcX; uyMean += p.srcY;
    wxMean += p.dstX; wyMean += p.dstY;
  }
  uxMean /= n; uyMean /= n;
  wxMean /= n; wyMean /= n;

  let A = 0, B = 0, D = 0;
  for (const p of pares) {
    const ux = p.srcX - uxMean, uy = p.srcY - uyMean;
    const wx = p.dstX - wxMean, wy = p.dstY - wyMean;
    A += ux * wx + uy * wy;
    B += ux * wy - uy * wx;
    D += ux * ux + uy * uy;
  }
  if (D < 1e-6) return null;
  const theta = Math.atan2(B, A);
  const scale = fijarEscala ? 1 : Math.hypot(A, B) / D;
  if (!Number.isFinite(scale) || scale <= 0.01 || scale > 100) return null;

  const cosT = Math.cos(theta), sinT = Math.sin(theta);
  const rx = scale * (uxMean * cosT - uyMean * sinT);
  const ry = scale * (uxMean * sinT + uyMean * cosT);
  const dx = wxMean - rx;
  const dy = wyMean - ry;
  const rot = (theta * 180) / Math.PI;

  return {
    scale: Math.round(scale * 10000) / 10000,
    rot: Math.round(rot * 100) / 100,
    dx: Math.round(dx * 100) / 100,
    dy: Math.round(dy * 100) / 100,
  };
}

export class PilaHistorial {
  private undoStack: string[] = [];
  private redoStack: string[] = [];
  private readonly limite = 80;

  limpiar(): void {
    this.undoStack.length = 0;
    this.redoStack.length = 0;
  }

  registrar(actual: TrackVisualProfile): void {
    const snap = JSON.stringify(actual);
    if (this.undoStack[this.undoStack.length - 1] === snap) return;
    this.undoStack.push(snap);
    if (this.undoStack.length > this.limite) this.undoStack.shift();
    this.redoStack.length = 0;
  }

  puedeDeshacer(): boolean { return this.undoStack.length > 0; }
  puedeRehacer(): boolean { return this.redoStack.length > 0; }

  deshacer(actual: TrackVisualProfile): TrackVisualProfile | null {
    const prev = this.undoStack.pop();
    if (!prev) return null;
    this.redoStack.push(JSON.stringify(actual));
    return JSON.parse(prev) as TrackVisualProfile;
  }

  rehacer(actual: TrackVisualProfile): TrackVisualProfile | null {
    const next = this.redoStack.pop();
    if (!next) return null;
    this.undoStack.push(JSON.stringify(actual));
    return JSON.parse(next) as TrackVisualProfile;
  }
}
