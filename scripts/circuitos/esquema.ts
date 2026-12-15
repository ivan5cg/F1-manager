// Esquema tipado, coordenadas y validadores puros del contrato CONTRATO-CIRCUITOS-3D.md.
// Compatible con Node y navegador (sin dependencias Node) para compartirlo entre extractor, validador, editor y motor 3D.

export const MATERIALES_ESCAPATORIA = ["asfalto", "asfalto_pintado", "grava", "hierba", "tierra"] as const;
export type MaterialEscapatoria = (typeof MATERIALES_ESCAPATORIA)[number];

export const TIPOS_MURO = ["concrete", "armco", "tecpro", "tyres"] as const;
export type TipoMuro = (typeof TIPOS_MURO)[number];

export const ESTILOS_GRADA = ["principal", "clasica", "moderna", "temporal"] as const;
export type EstiloGrada = (typeof ESTILOS_GRADA)[number];

export const TIPOS_EDIFICIO = ["boxes", "torre", "paddock", "landmark", "edificio"] as const;
export type TipoEdificio = (typeof TIPOS_EDIFICIO)[number];

export const USOS_SUELO = ["prado", "campo", "paddock", "aparcamiento", "camino", "agua", "urbano"] as const;
export type UsoSuelo = (typeof USOS_SUELO)[number];

export const ESTILOS_PIANO = ["flat", "sawtooth", "high"] as const;
export type EstiloPiano = (typeof ESTILOS_PIANO)[number];

export const NODOS_GLB = [
  "PISTA",
  "PITLANE",
  "BOXES_EXPLANADA",
  "PIANOS",
  "ESCAPATORIAS_GRAVA",
  "ESCAPATORIAS_ASFALTO",
  "ESCAPATORIAS_PINTADO",
  "ESCAPATORIAS_HIERBA",
  "MUROS_HORMIGON",
  "MUROS_ARMCO",
  "MUROS_TECPRO",
  "MUROS_NEUMATICOS",
  "VALLAS",
  "PUBLICIDAD",
  "GRADAS_LOD0",
  "GRADAS_LOD1",
  "BOXES_LOD0",
  "BOXES_LOD1",
  "EDIFICIOS_LOD0",
  "EDIFICIOS_LOD1",
  "TERRENO_CERCANO",
  "BOSQUE_MASAS_LOD0",
  "BOSQUE_MASAS_LOD1",
] as const;

export const MATERIALES_CONTRATO = [
  "MAT_PISTA",
  "MAT_PIT",
  "MAT_HORMIGON_BOXES",
  "MAT_PIANO",
  "MAT_GRAVA",
  "MAT_HIERBA",
  "MAT_ASFALTO_ESC",
  "MAT_ASFALTO_PINTADO",
  "MAT_TERRENO",
  "MAT_BOSQUE",
  "MAT_MURO",
  "MAT_ARMCO",
  "MAT_TECPRO",
  "MAT_NEUMATICOS",
  "MAT_VALLA",
  "MAT_PUBLICIDAD",
  "MAT_GRADA",
  "MAT_PUBLICO",
  "MAT_CRISTAL",
  "MAT_LUZ",
  "MAT_EQUIPO",
  "MAT_EQUIPO_2",
  "MAT_HORMIGON_EDIF",
  "MAT_METAL",
] as const;

export const PRESUPUESTOS_CIRCUITO = {
  maxBytesGlb: 5 * 1024 * 1024,
  avisoBytesGlb: Math.round(3.5 * 1024 * 1024),
  maxTrisLod0: 250_000,
  maxTrisLod1: 60_000,
  maxDrawCalls: 35,
} as const;

export interface GeorefCircuito {
  cx: number;
  cy: number;
  hMin: number;
  longitud: number;
  lat0?: number;
  lon0?: number;
}

export interface OverridePistaSrc {
  s0: number;
  s1: number;
  anchoIzq?: number;
  anchoDer?: number;
  peralteRad?: number;
}

export interface CajonPitSrc {
  indice: number;
  u: number;
  gx: number;
  gy: number;
  ang: number;
}

export interface PitlaneSrc {
  lado: -1 | 1;
  invertido: boolean;
  ancho: number;
  anchoExplanada?: number;
  polilinea: [number, number][];
  tramos: {
    entradaFin: number;
    garajesIni: number;
    garajesFin: number;
    salidaIni: number;
  };
  cajones: CajonPitSrc[];
  muro: {
    uIni: number;
    uFin: number;
    altura: number;
    tipo: TipoMuro;
  };
}

export interface PianoSrc {
  s0: number;
  s1: number;
  lado: -1 | 0 | 1;
  ancho?: number;
  estilo?: EstiloPiano;
  colores?: number[];
  astroturf?: boolean | number;
}

export interface EscapatoriaSrc {
  id: string;
  poligono: [number, number][];
  material: MaterialEscapatoria;
  color?: number;
  acento?: number;
  patron?: number;
  prioridad: number;
}

export interface MuroSrc {
  id: string;
  polilinea: [number, number][];
  tipo: TipoMuro;
  colores?: number[];
  valla?: boolean;
  publicidad?: boolean;
  altura?: number;
}

export interface GradaSrc {
  id: string;
  nombre?: string;
  gx: number;
  gy: number;
  ang: number;
  largo: number;
  fondo: number;
  alto: number;
  estilo: EstiloGrada;
  colorIdx?: number;
}

export interface EdificioSrc {
  id: string;
  tipo: TipoEdificio;
  gx: number;
  gy: number;
  ang: number;
  largo: number;
  fondo: number;
  alto: number;
  piezaKit?: string;
}

export interface BosqueSrc {
  poligono: [number, number][];
  alturaMedia: number;
  densidad: number;
}

export interface UsoSueloSrc {
  poligono: [number, number][];
  tipo: UsoSuelo;
}

export interface CamaraTvSrc {
  s0: number;
  s1: number;
  gx: number;
  gy: number;
  h: number;
  fov: number;
}

export interface CircuitoSrc {
  version: 1;
  id: string;
  metadatos: {
    fuentes: string[];
    licencias: string[];
    fechasVuelo?: Record<string, string>;
    calibradoEn?: string;
    errorEstimadoM?: number;
  };
  georef: GeorefCircuito;
  pista: {
    overrides?: OverridePistaSrc[];
  };
  pitlane: PitlaneSrc;
  pianos: PianoSrc[];
  escapatorias: EscapatoriaSrc[];
  muros: MuroSrc[];
  gradas: GradaSrc[];
  edificios: EdificioSrc[];
  entorno: {
    bosques: BosqueSrc[];
    usosSuelo: UsoSueloSrc[];
    especiales?: {
      tuneles?: unknown[];
      puentes?: unknown[];
      arcos?: unknown[];
    };
  };
  camarasTv: CamaraTvSrc[];
}

export interface CircuitoMeta {
  version: 1;
  id: string;
  hashGlb: string;
  bytesGlb: number;
  triangulosLod0: number;
  triangulosLod1: number;
  drawCalls: number;
  georef: {
    cx: number;
    cy: number;
    hMin: number;
    longitud: number;
  };
  pista: {
    pasoM: number;
    cotas: number[];
    peraltes: number[];
  };
  pitlane: {
    longitud: number;
    entradaS: number;
    salidaS: number;
    /** [x, y, z, sCercano] en espacio 3D glTF. */
    puntos: [number, number, number, number][];
    /** [x, y, z, ang] en espacio 3D glTF. */
    cajones: [number, number, number, number][];
  };
  camarasTv: Array<{
    s0: number;
    s1: number;
    pos: [number, number, number];
    fov: number;
  }>;
  bosque?: {
    /** [x, y, z, altura] en espacio 3D glTF: puntos del lindero a menos de 80 m del eje. */
    borde?: [number, number, number, number][];
  };
  licencias: string[];
}

export interface ResultadoValidacion {
  ok: boolean;
  errores: string[];
  avisos: string[];
}

/** Calcula cx, cy a partir de las muestras del trazado exactamente igual que `buildTrackData` en `map3d.ts`. */
export function georefDesdePuntos(
  xs: ArrayLike<number>,
  ys: ArrayLike<number>,
  longitud: number,
  hMin = 0,
  lat0?: number,
  lon0?: number,
): GeorefCircuito {
  let minx = Infinity;
  let maxx = -Infinity;
  let miny = Infinity;
  let maxy = -Infinity;
  for (let i = 0; i < xs.length; i++) {
    if (xs[i] < minx) minx = xs[i];
    if (xs[i] > maxx) maxx = xs[i];
    if (ys[i] < miny) miny = ys[i];
    if (ys[i] > maxy) maxy = ys[i];
  }
  const res: GeorefCircuito = {
    cx: (minx + maxx) / 2,
    cy: (miny + maxy) / 2,
    hMin,
    longitud,
  };
  if (lat0 !== undefined && Number.isFinite(lat0)) res.lat0 = lat0;
  if (lon0 !== undefined && Number.isFinite(lon0)) res.lon0 = lon0;
  return res;
}

/** Convierte coordenadas 2D del juego `(gx, gy)` y cota relativa `y` al espacio 3D glTF `(x, y, z)`. */
export function juegoA3d(gx: number, gy: number, y: number, georef: Pick<GeorefCircuito, "cx" | "cy">): [number, number, number] {
  return [gx - georef.cx, y, -(gy - georef.cy)];
}

/** Convierte coordenadas 3D glTF `(x, z)` de vuelta al plano 2D del juego `(gx, gy)`. */
export function mundo3dAJuego(x: number, z: number, georef: Pick<GeorefCircuito, "cx" | "cy">): [number, number] {
  return [x + georef.cx, georef.cy - z];
}

const FUENTES_PROHIBIDAS_RE = /\b(google|esri|bing)\b/i;

function esObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function esNum(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function esListaPuntos(v: unknown, dim: number, minLen: number): boolean {
  if (!Array.isArray(v) || v.length < minLen) return false;
  for (const p of v) {
    if (!Array.isArray(p) || p.length < dim) return false;
    for (let k = 0; k < dim; k++) if (!esNum(p[k])) return false;
  }
  return true;
}

function contieneFuenteProhibida(textos: unknown): string | null {
  if (!Array.isArray(textos)) return null;
  for (const t of textos) {
    if (typeof t === "string" && FUENTES_PROHIBIDAS_RE.test(t)) return t;
  }
  return null;
}

/** Valida un `data/circuitos-src/<id>.json` contra el contrato v1. */
export function validaCircuitoSrc(src: unknown): ResultadoValidacion {
  const errores: string[] = [];
  const avisos: string[] = [];

  if (!esObj(src)) {
    return { ok: false, errores: ["La raíz del fichero debe ser un objeto JSON."], avisos };
  }
  if (src.version !== 1) errores.push(`version inválida: se esperaba 1 y llegó ${String(src.version)}.`);
  if (typeof src.id !== "string" || !/^[a-z0-9_-]+$/.test(src.id)) {
    errores.push(`id inválido: ${String(src.id)}.`);
  }

  // Metadatos y licencias
  if (!esObj(src.metadatos)) {
    errores.push("Falta el bloque metadatos.");
  } else {
    if (!Array.isArray(src.metadatos.fuentes) || !src.metadatos.fuentes.length) {
      avisos.push("metadatos.fuentes está vacío.");
    }
    if (!Array.isArray(src.metadatos.licencias) || !src.metadatos.licencias.length) {
      avisos.push("metadatos.licencias está vacío.");
    }
    const fProh = contieneFuenteProhibida(src.metadatos.fuentes);
    if (fProh) errores.push(`Fuente prohibida por licencia en metadatos.fuentes: «${fProh}».`);
    const lProh = contieneFuenteProhibida(src.metadatos.licencias);
    if (lProh) errores.push(`Fuente prohibida por licencia en metadatos.licencias: «${lProh}».`);
  }

  // Georreferenciación
  if (!esObj(src.georef)) {
    errores.push("Falta el bloque georef.");
  } else {
    for (const k of ["cx", "cy", "hMin", "longitud"]) {
      if (!esNum(src.georef[k])) errores.push(`georef.${k} debe ser un número finito.`);
    }
    if (esNum(src.georef.longitud) && src.georef.longitud <= 500) {
      errores.push(`georef.longitud (${src.georef.longitud}) es demasiado pequeña.`);
    }
  }

  // Pitlane único
  if (!esObj(src.pitlane)) {
    errores.push("Falta el bloque pitlane.");
  } else {
    const pit = src.pitlane;
    if (pit.lado !== -1 && pit.lado !== 1) errores.push(`pitlane.lado debe ser -1 o 1 (recibido ${String(pit.lado)}).`);
    if (typeof pit.invertido !== "boolean") errores.push("pitlane.invertido debe ser booleano.");
    if (!esNum(pit.ancho) || pit.ancho <= 2 || pit.ancho > 30) errores.push(`pitlane.ancho fuera de rango: ${String(pit.ancho)}.`);
    if (pit.anchoExplanada !== undefined && (!esNum(pit.anchoExplanada) || pit.anchoExplanada < 3 || pit.anchoExplanada > 25)) {
      errores.push(`pitlane.anchoExplanada fuera de rango: ${String(pit.anchoExplanada)}.`);
    }
    if (!esListaPuntos(pit.polilinea, 2, 4)) errores.push("pitlane.polilinea debe tener al menos 4 vértices [gx, gy] finitos.");
    if (!esObj(pit.tramos)) {
      errores.push("Falta pitlane.tramos.");
    } else {
      const { entradaFin, garajesIni, garajesFin, salidaIni } = pit.tramos;
      if (!esNum(entradaFin) || !esNum(garajesIni) || !esNum(garajesFin) || !esNum(salidaIni)) {
        errores.push("pitlane.tramos debe contener números finitos.");
      } else if (!(entradaFin <= garajesIni && garajesIni < garajesFin && garajesFin <= salidaIni)) {
        errores.push("pitlane.tramos incoherente: debe cumplirse entradaFin <= garajesIni < garajesFin <= salidaIni.");
      }
    }
    if (!Array.isArray(pit.cajones) || pit.cajones.length === 0) {
      avisos.push("pitlane.cajones está vacío.");
    } else {
      pit.cajones.forEach((c, idx) => {
        if (!esObj(c) || !esNum(c.indice) || !esNum(c.u) || !esNum(c.gx) || !esNum(c.gy) || !esNum(c.ang)) {
          errores.push(`pitlane.cajones[${idx}] tiene campos inválidos.`);
        }
      });
    }
    if (!esObj(pit.muro) || !esNum(pit.muro.uIni) || !esNum(pit.muro.uFin) || !esNum(pit.muro.altura) || !TIPOS_MURO.includes(pit.muro.tipo as TipoMuro)) {
      errores.push("pitlane.muro inválido.");
    }
  }

  // Pianos
  if (!Array.isArray(src.pianos)) {
    errores.push("pianos debe ser un array.");
  } else {
    src.pianos.forEach((p, idx) => {
      if (!esObj(p) || !esNum(p.s0) || !esNum(p.s1) || (p.lado !== -1 && p.lado !== 0 && p.lado !== 1)) {
        errores.push(`pianos[${idx}] inválido.`);
      }
    });
  }

  // Escapatorias
  if (!Array.isArray(src.escapatorias)) {
    errores.push("escapatorias debe ser un array.");
  } else {
    src.escapatorias.forEach((e, idx) => {
      if (!esObj(e)) { errores.push(`escapatorias[${idx}] no es un objeto.`); return; }
      if (typeof e.id !== "string" || !e.id) errores.push(`escapatorias[${idx}].id vacío.`);
      if (!esListaPuntos(e.poligono, 2, 3)) errores.push(`escapatorias[${idx}].poligono necesita al menos 3 vértices finitos.`);
      if (!MATERIALES_ESCAPATORIA.includes(e.material as MaterialEscapatoria)) {
        errores.push(`escapatorias[${idx}].material inválido: ${String(e.material)}.`);
      }
      if (!esNum(e.prioridad)) errores.push(`escapatorias[${idx}].prioridad debe ser numérica.`);
    });
  }

  // Muros
  if (!Array.isArray(src.muros)) {
    errores.push("muros debe ser un array.");
  } else {
    src.muros.forEach((m, idx) => {
      if (!esObj(m)) { errores.push(`muros[${idx}] no es un objeto.`); return; }
      if (typeof m.id !== "string" || !m.id) errores.push(`muros[${idx}].id vacío.`);
      if (!esListaPuntos(m.polilinea, 2, 2)) errores.push(`muros[${idx}].polilinea necesita al menos 2 vértices finitos.`);
      if (!TIPOS_MURO.includes(m.tipo as TipoMuro)) errores.push(`muros[${idx}].tipo inválido: ${String(m.tipo)}.`);
    });
  }

  // Gradas
  if (!Array.isArray(src.gradas)) {
    errores.push("gradas debe ser un array.");
  } else {
    src.gradas.forEach((g, idx) => {
      if (!esObj(g)) { errores.push(`gradas[${idx}] no es un objeto.`); return; }
      if (typeof g.id !== "string" || !g.id) errores.push(`gradas[${idx}].id vacío.`);
      if (!esNum(g.gx) || !esNum(g.gy) || !esNum(g.ang)) errores.push(`gradas[${idx}] posición/ángulo inválidos.`);
      if (!esNum(g.largo) || g.largo <= 0 || !esNum(g.fondo) || g.fondo <= 0 || !esNum(g.alto) || g.alto <= 0) {
        errores.push(`gradas[${idx}] requiere largo, fondo y alto > 0.`);
      }
      if (!ESTILOS_GRADA.includes(g.estilo as EstiloGrada)) errores.push(`gradas[${idx}].estilo inválido: ${String(g.estilo)}.`);
    });
  }

  // Edificios
  if (!Array.isArray(src.edificios)) {
    errores.push("edificios debe ser un array.");
  } else {
    src.edificios.forEach((ed, idx) => {
      if (!esObj(ed)) { errores.push(`edificios[${idx}] no es un objeto.`); return; }
      if (typeof ed.id !== "string" || !ed.id) errores.push(`edificios[${idx}].id vacío.`);
      if (!TIPOS_EDIFICIO.includes(ed.tipo as TipoEdificio)) errores.push(`edificios[${idx}].tipo inválido: ${String(ed.tipo)}.`);
      if (!esNum(ed.gx) || !esNum(ed.gy) || !esNum(ed.ang)) errores.push(`edificios[${idx}] posición/ángulo inválidos.`);
      if (!esNum(ed.largo) || ed.largo <= 0 || !esNum(ed.fondo) || ed.fondo <= 0 || !esNum(ed.alto) || ed.alto <= 0) {
        errores.push(`edificios[${idx}] requiere largo, fondo y alto > 0.`);
      }
    });
  }

  // Entorno
  if (!esObj(src.entorno)) {
    errores.push("Falta el bloque entorno.");
  } else {
    if (!Array.isArray(src.entorno.bosques)) errores.push("entorno.bosques debe ser un array.");
    else {
      src.entorno.bosques.forEach((b, idx) => {
        if (!esObj(b) || !esListaPuntos(b.poligono, 2, 3) || !esNum(b.alturaMedia) || !esNum(b.densidad)) {
          errores.push(`entorno.bosques[${idx}] inválido.`);
        }
      });
    }
    if (!Array.isArray(src.entorno.usosSuelo)) errores.push("entorno.usosSuelo debe ser un array.");
    else {
      src.entorno.usosSuelo.forEach((u, idx) => {
        if (!esObj(u) || !esListaPuntos(u.poligono, 2, 3) || !USOS_SUELO.includes(u.tipo as UsoSuelo)) {
          errores.push(`entorno.usosSuelo[${idx}] inválido.`);
        }
      });
    }
  }

  // Cámaras TV
  if (!Array.isArray(src.camarasTv)) {
    errores.push("camarasTv debe ser un array.");
  } else {
    src.camarasTv.forEach((c, idx) => {
      if (!esObj(c) || !esNum(c.s0) || !esNum(c.s1) || !esNum(c.gx) || !esNum(c.gy) || !esNum(c.h) || !esNum(c.fov)) {
        errores.push(`camarasTv[${idx}] inválido.`);
      }
    });
  }

  return { ok: errores.length === 0, errores, avisos };
}

/** Valida un `public/assets/circuitos/<id>/meta.json` contra el contrato v1 y los presupuestos. */
export function validaCircuitoMeta(meta: unknown): ResultadoValidacion {
  const errores: string[] = [];
  const avisos: string[] = [];

  if (!esObj(meta)) {
    return { ok: false, errores: ["La raíz de meta.json debe ser un objeto JSON."], avisos };
  }
  if (meta.version !== 1) errores.push(`version inválida en meta.json: ${String(meta.version)}.`);
  if (typeof meta.id !== "string" || !/^[a-z0-9_-]+$/.test(meta.id)) errores.push(`id inválido en meta.json: ${String(meta.id)}.`);
  if (typeof meta.hashGlb !== "string" || meta.hashGlb.length < 6) errores.push("hashGlb inválido.");

  if (!esNum(meta.bytesGlb) || meta.bytesGlb <= 0) errores.push("bytesGlb debe ser > 0.");
  else {
    if (meta.bytesGlb > PRESUPUESTOS_CIRCUITO.maxBytesGlb) {
      errores.push(`bytesGlb (${meta.bytesGlb}) supera el presupuesto máximo (${PRESUPUESTOS_CIRCUITO.maxBytesGlb}).`);
    } else if (meta.bytesGlb > PRESUPUESTOS_CIRCUITO.avisoBytesGlb) {
      avisos.push(`bytesGlb (${meta.bytesGlb}) supera el umbral de aviso (${PRESUPUESTOS_CIRCUITO.avisoBytesGlb}).`);
    }
  }

  if (!esNum(meta.triangulosLod0) || meta.triangulosLod0 <= 0) errores.push("triangulosLod0 inválido.");
  else if (meta.triangulosLod0 > PRESUPUESTOS_CIRCUITO.maxTrisLod0) {
    errores.push(`triangulosLod0 (${meta.triangulosLod0}) supera ${PRESUPUESTOS_CIRCUITO.maxTrisLod0}.`);
  }

  if (!esNum(meta.triangulosLod1) || meta.triangulosLod1 <= 0) errores.push("triangulosLod1 inválido.");
  else if (meta.triangulosLod1 > PRESUPUESTOS_CIRCUITO.maxTrisLod1) {
    errores.push(`triangulosLod1 (${meta.triangulosLod1}) supera ${PRESUPUESTOS_CIRCUITO.maxTrisLod1}.`);
  }

  if (!esNum(meta.drawCalls) || meta.drawCalls <= 0) errores.push("drawCalls inválido.");
  else if (meta.drawCalls > PRESUPUESTOS_CIRCUITO.maxDrawCalls) {
    errores.push(`drawCalls (${meta.drawCalls}) supera ${PRESUPUESTOS_CIRCUITO.maxDrawCalls}.`);
  }

  if (!esObj(meta.georef) || !esNum(meta.georef.cx) || !esNum(meta.georef.cy) || !esNum(meta.georef.hMin) || !esNum(meta.georef.longitud)) {
    errores.push("meta.georef inválido.");
  }

  if (!esObj(meta.pista) || !esNum(meta.pista.pasoM) || meta.pista.pasoM <= 0) {
    errores.push("meta.pista inválido.");
  } else {
    if (!Array.isArray(meta.pista.cotas) || meta.pista.cotas.length < 64 || !meta.pista.cotas.every(esNum)) {
      errores.push("meta.pista.cotas necesita al menos 64 cotas numéricas finitas.");
    }
    if (!Array.isArray(meta.pista.peraltes) || meta.pista.peraltes.length !== (Array.isArray(meta.pista.cotas) ? meta.pista.cotas.length : -1) || !meta.pista.peraltes.every(esNum)) {
      errores.push("meta.pista.peraltes debe coincidir en longitud con meta.pista.cotas.");
    }
  }

  if (!esObj(meta.pitlane) || !esNum(meta.pitlane.longitud) || meta.pitlane.longitud <= 0 || !esNum(meta.pitlane.entradaS) || !esNum(meta.pitlane.salidaS)) {
    errores.push("meta.pitlane inválido.");
  } else {
    if (!esListaPuntos(meta.pitlane.puntos, 4, 4)) {
      errores.push("meta.pitlane.puntos necesita al menos 4 puntos [x, y, z, sCercano].");
    }
    if (!Array.isArray(meta.pitlane.cajones) || !meta.pitlane.cajones.every((c) => Array.isArray(c) && c.length === 4 && c.every(esNum))) {
      errores.push("meta.pitlane.cajones inválido.");
    }
  }

  if (!Array.isArray(meta.camarasTv)) errores.push("meta.camarasTv debe ser un array.");
  if (meta.bosque !== undefined) {
    if (!esObj(meta.bosque)) {
      errores.push("meta.bosque inválido.");
    } else if (meta.bosque.borde !== undefined) {
      const okBorde =
        Array.isArray(meta.bosque.borde) &&
        meta.bosque.borde.every(
          (p) => Array.isArray(p) && p.length === 4 && p.every(esNum) && p[3] > 0,
        );
      if (!okBorde) {
        errores.push("meta.bosque.borde inválido: se esperan puntos [x, y, z, altura] finitos con altura > 0.");
      }
    }
  }
  if (!Array.isArray(meta.licencias) || meta.licencias.length === 0) {
    avisos.push("meta.licencias está vacío.");
  } else {
    const proh = contieneFuenteProhibida(meta.licencias);
    if (proh) errores.push(`Fuente prohibida en meta.licencias: «${proh}».`);
  }

  return { ok: errores.length === 0, errores, avisos };
}
