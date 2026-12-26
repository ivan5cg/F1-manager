// Equipaciones realistas de los 11 equipos de la parrilla (2026/2027) y derivación automática para equipos propios.
// Es puro (sin Three.js) para poder probarlo con node --test y reutilizarlo en personajes v2, podio, garajes y pista.
// Todos los patrocinadores y emblemas geométricos son originales del juego (coherentes con `libreasReales.ts`), sin marcas registradas.
import { BRANDS } from "../ui/livery";
import { hashNombre } from "./jefes";

/** Corte geométrico principal del mono y de la ropa técnica del equipo. */
export type PatronEquipacion = "yugo" | "hombro_rayas" | "flancos" | "diagonal" | "ola" | "partido";

export const PATRON_ID: Record<PatronEquipacion, number> = {
  yugo: 0,
  hombro_rayas: 1,
  flancos: 2,
  diagonal: 3,
  ola: 4,
  partido: 5,
};

/** Prenda técnica que se dibuja en el shader de personajes v2 (`civil` para prensa, VIP y ropa de calle). */
export type TipoPrendaV2 = "mono" | "polo" | "chaqueta" | "chaleco" | "camisa" | "mecanico" | "civil";

export const PRENDA_ID: Record<TipoPrendaV2, number> = {
  mono: 0,
  polo: 1,
  chaqueta: 2,
  chaleco: 3,
  camisa: 4,
  mecanico: 5,
  civil: 6,
};

export interface PaletaMono {
  base: string;
  panel: string;
  acento: string;
  cuello: string;
  cinturon: string;
  puno: string;
  bota: string;
  botaAcento: string;
  patron: PatronEquipacion;
}

export interface PaletaRopaEquipo {
  base: string;
  panel: string;
  acento: string;
  /** Color de la camisa ejecutiva de paddock (jefes con `ropaJefe: "camisa"`). */
  camisa: string;
  pantalon: string;
  gorra: string;
  gorraAcento: string;
  patron: PatronEquipacion;
}

/** Estilo tipográfico corporativo del nombre del equipo en la ropa (siempre recto y limpio, sin falsas cursivas). */
export type TipografiaEquipo = "editorial" | "geometrica" | "escuderia" | "tecnica";

export interface EquipacionEquipo {
  id: string;
  nombre: string;
  emblema: string;
  tipografia: TipografiaEquipo;
  /** Seis patrocinadores ficticios (coherentes con las libreas 3D del coche). */
  marcas: [string, string, string, string, string, string];
  /** Proveedor técnico ficticio de vestuario/ignífugo (pecho derecho/cuello). */
  proveedor: string;
  mono: PaletaMono;
  ropa: PaletaRopaEquipo;
}

const EQUIPACIONES_REALES: Record<string, EquipacionEquipo> = {
  mercedes: {
    id: "mercedes",
    nombre: "Mercedes",
    emblema: "mercedes",
    tipografia: "editorial",
    marcas: ["AEROLIQ", "VANTA", "EONIX", "SOLVANE", "NORDEN", "KRYON"],
    proveedor: "STRATA",
    mono: {
      base: "#171a20",
      panel: "#b9c2ca",
      acento: "#00cdb8",
      cuello: "#171a20",
      cinturon: "#101318",
      puno: "#11141a",
      bota: "#14171d",
      botaAcento: "#00cdb8",
      patron: "hombro_rayas",
    },
    ropa: {
      base: "#181c22",
      panel: "#2b313b",
      acento: "#00cdb8",
      camisa: "#eef1f5",
      pantalon: "#1a1e25",
      gorra: "#161a20",
      gorraAcento: "#00cdb8",
      patron: "hombro_rayas",
    },
  },
  ferrari: {
    id: "ferrari",
    nombre: "Ferrari",
    emblema: "ferrari",
    tipografia: "escuderia",
    marcas: ["VELTRA", "NIMBO", "KORU", "TAIGA", "ORVANE", "SELNA"],
    proveedor: "VELOCITA",
    mono: {
      base: "#d80a1f",
      panel: "#f3f2ed",
      acento: "#f5c814",
      cuello: "#f3f2ed",
      cinturon: "#17181d",
      puno: "#18191e",
      bota: "#18191e",
      botaAcento: "#e2081c",
      patron: "yugo",
    },
    ropa: {
      base: "#d20c20",
      panel: "#f3f2ed",
      acento: "#f5c814",
      camisa: "#f4f3ee",
      pantalon: "#1a1d24",
      gorra: "#d80a1f",
      gorraAcento: "#f3f2ed",
      patron: "yugo",
    },
  },
  mclaren: {
    id: "mclaren",
    nombre: "McLaren",
    emblema: "mclaren",
    tipografia: "escuderia",
    marcas: ["ZEFIR", "KAIVO", "QORA", "OSTRA", "TRUMEO", "BRISKA"],
    proveedor: "KINETIX",
    mono: {
      base: "#f47a08",
      panel: "#1c1f26",
      acento: "#ff8814",
      cuello: "#1c1f26",
      cinturon: "#14161b",
      puno: "#181b21",
      bota: "#16181e",
      botaAcento: "#f47a08",
      patron: "diagonal",
    },
    ropa: {
      base: "#1d2027",
      panel: "#f47a08",
      acento: "#ff8c1a",
      camisa: "#242830",
      pantalon: "#191c22",
      gorra: "#f47a08",
      gorraAcento: "#1c1f26",
      patron: "diagonal",
    },
  },
  redbull: {
    id: "redbull",
    nombre: "Red Bull Racing",
    emblema: "redbull",
    tipografia: "tecnica",
    marcas: ["VORTEX", "NAVYX", "KILOX", "TORVA", "SCANDRA", "AXION"],
    proveedor: "APEX-LAB",
    mono: {
      base: "#0f205a",
      panel: "#dc1434",
      acento: "#f6be0e",
      cuello: "#0f205a",
      cinturon: "#0c1535",
      puno: "#0d183f",
      bota: "#0f1736",
      botaAcento: "#dc1434",
      patron: "flancos",
    },
    ropa: {
      base: "#102158",
      panel: "#dc1434",
      acento: "#f6be0e",
      camisa: "#142662",
      pantalon: "#141b30",
      gorra: "#0f205a",
      gorraAcento: "#dc1434",
      patron: "flancos",
    },
  },
  racingbulls: {
    id: "racingbulls",
    nombre: "Racing Bulls",
    emblema: "racingbulls",
    tipografia: "tecnica",
    marcas: ["NUVIA", "PAYLO", "KORDA", "TORVA", "FINTRA", "HELIX"],
    proveedor: "KINETIX",
    mono: {
      base: "#e9ecf0",
      panel: "#1533a8",
      acento: "#e41d34",
      cuello: "#1533a8",
      cinturon: "#141a2b",
      puno: "#1533a8",
      bota: "#181d2c",
      botaAcento: "#e41d34",
      patron: "ola",
    },
    ropa: {
      base: "#142b74",
      panel: "#e9ecf0",
      acento: "#e41d34",
      camisa: "#eef1f5",
      pantalon: "#151d30",
      gorra: "#e9ecf0",
      gorraAcento: "#1533a8",
      patron: "ola",
    },
  },
  alpine: {
    id: "alpine",
    nombre: "Alpine",
    emblema: "alpine",
    tipografia: "geometrica",
    marcas: ["LYMA", "ARVEN", "OSMO", "CIRRUS", "VELIA", "MARE"],
    proveedor: "STRATA",
    mono: {
      base: "#0f4ec8",
      panel: "#12192e",
      acento: "#ff5fae",
      cuello: "#12192e",
      cinturon: "#101522",
      puno: "#12192e",
      bota: "#141824",
      botaAcento: "#ff5fae",
      patron: "diagonal",
    },
    ropa: {
      base: "#131f42",
      panel: "#0f4ec8",
      acento: "#ff5fae",
      camisa: "#eff2f7",
      pantalon: "#161b26",
      gorra: "#0f4ec8",
      gorraAcento: "#ff5fae",
      patron: "diagonal",
    },
  },
  haas: {
    id: "haas",
    nombre: "Haas",
    emblema: "haas",
    tipografia: "tecnica",
    marcas: ["GRANTEK", "RUVO", "MODEX", "TAIRO", "CASTELL", "ORBIS"],
    proveedor: "PRO-SPEC",
    mono: {
      base: "#ebedf0",
      panel: "#17191e",
      acento: "#e00e1c",
      cuello: "#17191e",
      cinturon: "#14161a",
      puno: "#17191e",
      bota: "#15171c",
      botaAcento: "#e00e1c",
      patron: "yugo",
    },
    ropa: {
      base: "#1a1d24",
      panel: "#ebedf0",
      acento: "#e00e1c",
      camisa: "#ebedf0",
      pantalon: "#181b21",
      gorra: "#181b21",
      gorraAcento: "#e00e1c",
      patron: "yugo",
    },
  },
  audi: {
    id: "audi",
    nombre: "Audi",
    emblema: "audi",
    tipografia: "geometrica",
    marcas: ["REVANT", "KINO", "QUARZ", "OLMEC", "FERRUM", "NEXIA"],
    proveedor: "STRATA",
    mono: {
      base: "#b2b2ad",
      panel: "#15171b",
      acento: "#ff3a12",
      cuello: "#15171b",
      cinturon: "#121418",
      puno: "#15171b",
      bota: "#14161a",
      botaAcento: "#ff3a12",
      patron: "diagonal",
    },
    ropa: {
      base: "#24262c",
      panel: "#14161a",
      acento: "#ff3a12",
      camisa: "#dbdcd8",
      pantalon: "#181a1f",
      gorra: "#1c1e24",
      gorraAcento: "#ff3a12",
      patron: "diagonal",
    },
  },
  williams: {
    id: "williams",
    nombre: "Williams",
    emblema: "williams",
    tipografia: "escuderia",
    marcas: ["KOMETA", "VOLTIA", "BARLEN", "ATLYS", "KRONA", "STENMAR"],
    proveedor: "APEX-LAB",
    mono: {
      base: "#103396",
      panel: "#38b6f5",
      acento: "#f2f5f8",
      cuello: "#0d2366",
      cinturon: "#0e1b44",
      puno: "#0d2366",
      bota: "#121b38",
      botaAcento: "#38b6f5",
      patron: "ola",
    },
    ropa: {
      base: "#0f286e",
      panel: "#1c4fd6",
      acento: "#38b6f5",
      camisa: "#eef2f8",
      pantalon: "#141c30",
      gorra: "#0f286e",
      gorraAcento: "#38b6f5",
      patron: "ola",
    },
  },
  astonmartin: {
    id: "astonmartin",
    nombre: "Aston Martin",
    emblema: "astonmartin",
    tipografia: "geometrica",
    marcas: ["ARGENTO", "COREA", "NEXUM", "MADERA", "COBALT", "BASTION"],
    proveedor: "VELOCITA",
    mono: {
      base: "#005f50",
      panel: "#0c221e",
      acento: "#d3ea1f",
      cuello: "#004b3f",
      cinturon: "#101716",
      puno: "#0c221e",
      bota: "#111816",
      botaAcento: "#d3ea1f",
      patron: "flancos",
    },
    ropa: {
      base: "#00594b",
      panel: "#0d2621",
      acento: "#d3ea1f",
      camisa: "#eff2ee",
      pantalon: "#171d1c",
      gorra: "#00594b",
      gorraAcento: "#d3ea1f",
      patron: "flancos",
    },
  },
  cadillac: {
    id: "cadillac",
    nombre: "Cadillac",
    emblema: "cadillac",
    tipografia: "editorial",
    marcas: ["TRIGON", "HUDSON", "SIERRA", "COREVA", "IVERS", "LARKIN"],
    proveedor: "PRO-SPEC",
    mono: {
      base: "#16181e",
      panel: "#e8eaee",
      acento: "#cfb26e",
      cuello: "#16181e",
      cinturon: "#111318",
      puno: "#16181e",
      bota: "#14161b",
      botaAcento: "#e8eaee",
      patron: "partido",
    },
    ropa: {
      base: "#17191f",
      panel: "#e6e8ec",
      acento: "#cfb26e",
      camisa: "#eceef2",
      pantalon: "#17191f",
      gorra: "#16181d",
      gorraAcento: "#e8eaee",
      patron: "partido",
    },
  },
};

export const IDS_EQUIPACIONES_REALES = Object.keys(EQUIPACIONES_REALES) as readonly string[];

const PATRONES: readonly PatronEquipacion[] = ["yugo", "hombro_rayas", "flancos", "diagonal", "ola", "partido"];
const PROVEEDORES = ["STRATA", "VELOCITA", "KINETIX", "APEX-LAB", "PRO-SPEC"] as const;

/** Luminancia perceptual sRGB (0..1) de un color hex. */
export function luminanciaHex(hex: string): number {
  const n = parseInt(hex.replace("#", ""), 16);
  if (!Number.isFinite(n)) return 0.2;
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

/** Distancia cromática simple en sRGB (0..3) para evitar paneles o acentos invisibles sobre el fondo. */
function distanciaHex(a: string, b: string): number {
  const na = parseInt(a.replace("#", ""), 16), nb = parseInt(b.replace("#", ""), 16);
  if (!Number.isFinite(na) || !Number.isFinite(nb)) return 1;
  return (
    Math.abs(((na >> 16) & 255) - ((nb >> 16) & 255)) +
    Math.abs(((na >> 8) & 255) - ((nb >> 8) & 255)) +
    Math.abs((na & 255) - (nb & 255))
  ) / 255;
}

/** Oscurece (f < 1) o aclara (f > 1) un color hex. */
function escalarHex(hex: string, f: number): string {
  const n = parseInt(hex.replace("#", ""), 16);
  if (!Number.isFinite(n)) return "#22262e";
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) =>
    Math.max(0, Math.min(255, Math.round(f <= 1 ? v * f : v + (255 - v) * (f - 1)))),
  );
  return "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
}

/** Color de tinta (blanco o grafito oscuro) con mayor contraste sobre un fondo dado. */
export function tintaSobre(fondoHex: string): string {
  return luminanciaHex(fondoHex) > 0.36 ? "#12161e" : "#f7f9fc";
}

/** Resuelve un id de equipo a partir de `equipoId` o del nombre visible. */
export function idEquipoDe(equipoId?: string, nombre?: string): string | undefined {
  if (equipoId) {
    const k = equipoId.trim().toLowerCase();
    if (k in EQUIPACIONES_REALES) return k;
  }
  if (nombre) {
    const n = nombre.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
    for (const id of IDS_EQUIPACIONES_REALES) {
      if (n === id || n.includes(id)) return id;
    }
  }
  return undefined;
}

/**
 * Devuelve la equipación completa (mono + ropa de equipo + patrocinadores ficticios) para un equipo real o propio.
 * Para equipos reales de la parrilla usa su vestuario auténtico; para equipos creados deriva uno coherente con sus colores.
 */
export function equipacionDe(
  equipoId?: string,
  colorHex = "#e3261c",
  color2Hex?: string,
  nombre?: string,
): EquipacionEquipo {
  const realId = idEquipoDe(equipoId, nombre);
  if (realId) return EQUIPACIONES_REALES[realId];

  const base = /^#[0-9a-f]{6}$/i.test(colorHex) ? colorHex : "#e3261c";
  const claro = luminanciaHex(base) > 0.42;
  const cand2 = color2Hex && /^#[0-9a-f]{6}$/i.test(color2Hex) ? color2Hex : claro ? "#181c24" : "#f2f4f8";
  const panel = distanciaHex(base, cand2) < 0.32 ? (claro ? "#181c24" : "#f2f4f8") : cand2;
  const acento = distanciaHex(panel, base) > 0.6 && !claro ? panel : (claro ? "#e0202c" : "#f4f6fa");
  const nom = (nombre || equipoId || "Racing").trim();
  const h = hashNombre(nom);
  const patron = PATRONES[h % PATRONES.length];
  const marcas = Array.from({ length: 6 }, (_, i) => BRANDS[(h + i * 3) % BRANDS.length][0]) as [
    string, string, string, string, string, string,
  ];
  const oscuro = claro ? "#181c24" : escalarHex(base, 0.32);

  return {
    id: equipoId || "propio",
    nombre: nom,
    emblema: "propio",
    tipografia: (["escuderia", "geometrica", "tecnica", "editorial"] as const)[h % 4],
    marcas,
    proveedor: PROVEEDORES[h % PROVEEDORES.length],
    mono: {
      base,
      panel,
      acento,
      cuello: oscuro,
      cinturon: "#14171e",
      puno: oscuro,
      bota: "#15181f",
      botaAcento: claro ? panel : base,
      patron,
    },
    ropa: {
      base: claro ? "#1a1e26" : base,
      panel: claro ? base : panel,
      acento: claro ? base : acento,
      camisa: "#eef1f6",
      pantalon: "#1b1f27",
      gorra: base,
      gorraAcento: panel,
      patron,
    },
  };
}

/** Apellido o código corto que se borda en el cinturón del mono del piloto (p. ej. "Fernando Alonso" -> "ALONSO"). */
export function etiquetaCinturon(nombre?: string): string {
  if (!nombre) return "";
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return "";
  const ultimo = partes[partes.length - 1]
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "");
  return ultimo.slice(0, 12);
}
