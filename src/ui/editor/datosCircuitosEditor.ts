import type { Track } from "../../sim/track";

export interface FuenteFondo2D {
  id: string;
  nombre: string;
  atribucion: string;
  url: (z: number, x: number, y: number) => string;
  maxZoom: number;
}

export interface CurvaEditor {
  nombre: string;
  inicio: number;
  vertice: number;
  salida: number;
  lado: -1 | 1;
}

/** Coordenadas y ajuste precalculado del centro del trazado respecto a OSM y ortofotos. */
export const GEOREF_BASE: Record<string, { lat: number; lon: number; rot?: number; scale?: number }> = {
  melbourne: { lat: -37.8459809, lon: 144.9703815, rot: 0.03, scale: 0.9996 },
  shanghai: { lat: 31.3406241, lon: 121.2213806, rot: -0.84, scale: 0.9964 },
  suzuka: { lat: 34.843673, lon: 136.532685, rot: 0.96, scale: 1.0000 },
  sepang: { lat: 2.7608824, lon: 101.7378051, rot: 0.22, scale: 1.0000 },
  singapur: { lat: 1.2907245, lon: 103.8579684, rot: 0.36, scale: 0.999 },
  bahrein: { lat: 26.0314720, lon: 50.5143137, rot: -0.19, scale: 0.9992 },
  lusail: { lat: 25.490486, lon: 51.453762, rot: -0.07, scale: 1.0002 },
  yasmarina: { lat: 24.470905, lon: 54.605560, rot: -0.04, scale: 0.9970 },
  monaco: { lat: 43.7367425, lon: 7.4257765, rot: -0.024, scale: 0.99842 },
  barcelona: { lat: 41.569469, lon: 2.257901, rot: -0.04, scale: 0.9972 },
  spielberg: { lat: 47.222827, lon: 14.762339, rot: -0.07, scale: 1.0009 },
  silverstone: { lat: 52.071259, lon: -1.016682, rot: 1.49, scale: 1.0003 },
  spa: { lat: 50.436945, lon: 5.968940, rot: 2.33, scale: 1.0009 },
  hungaroring: { lat: 47.582973, lon: 19.249380, rot: -1.15, scale: 1.0013 },
  zandvoort: { lat: 52.388087, lon: 4.545901, rot: 0.0, scale: 0.9999 },
  monza: { lat: 45.621608, lon: 9.288791, rot: 0.03, scale: 0.9992 },
  madrid: { lat: 40.4724807, lon: -3.6186597, rot: 0.02, scale: 1.0068 },
  baku: { lat: 40.3693555, lon: 49.8430387, rot: -0.04, scale: 1.0019 },
  miami: { lat: 25.957902, lon: -80.237269, rot: -0.04, scale: 0.9999 },
  montreal: { lat: 45.505679, lon: -73.525832, rot: 1.07, scale: 0.9978 },
  austin: { lat: 30.134786, lon: -97.634000, rot: 0.60, scale: 1.0015 },
  mexico: { lat: 19.4017365, lon: -99.0899709, rot: -0.15, scale: 0.9956 },
  interlagos: { lat: -23.7017104, lon: -46.6973356, rot: 0.78, scale: 0.9988 },
  lasvegas: { lat: 36.1167564, lon: -115.1666538, rot: 0.01, scale: 0.9956 },
  jeddah: { lat: 21.637740, lon: 39.103707, rot: 0.02, scale: 0.9966 },
  portimao: { lat: 37.231277, lon: -8.628210, rot: -0.04, scale: 1.0017 },
  estambul: { lat: 40.9572041, lon: 29.4086722, rot: -0.01, scale: 1.0053 },
  imola: { lat: 44.340781, lon: 11.713593, rot: -0.03, scale: 1.0012 },
  nurburgring: { lat: 50.3308319, lon: 6.9420697, rot: -1.68, scale: 1.0045 },
  mugello: { lat: 43.997405, lon: 11.371527, rot: -0.04, scale: 0.9995 },
  fuji: { lat: 35.3705194, lon: 138.9269147, rot: 0.10, scale: 1.0015 },
};

const FUENTE_OSM: FuenteFondo2D = {
  id: "osm",
  nombre: "OpenStreetMap",
  atribucion: "© Colaboradores de OpenStreetMap",
  maxZoom: 19,
  url: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
};

const FUENTE_SATELITE: FuenteFondo2D = {
  id: "satelite",
  nombre: "Ortofoto global (ESRI)",
  atribucion: "ESRI World Imagery",
  maxZoom: 19,
  url: (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
};

const ORTOFOTOS_PAIS: Record<string, FuenteFondo2D> = {
  barcelona: {
    id: "ortofoto",
    nombre: "Ortofoto PNOA (España · IGN)",
    atribucion: "PNOA © Instituto Geográfico Nacional",
    maxZoom: 19,
    url: (z, x, y) =>
      `https://www.ign.es/wmts/pnoa-ma?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=OI.OrthoimageCoverage&STYLE=default&TILEMATRIXSET=GoogleMapsCompatible&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}&FORMAT=image/jpeg`,
  },
  madrid: {
    id: "ortofoto",
    nombre: "Ortofoto PNOA (España · IGN)",
    atribucion: "PNOA © Instituto Geográfico Nacional",
    maxZoom: 19,
    url: (z, x, y) =>
      `https://www.ign.es/wmts/pnoa-ma?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=OI.OrthoimageCoverage&STYLE=default&TILEMATRIXSET=GoogleMapsCompatible&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}&FORMAT=image/jpeg`,
  },
  zandvoort: {
    id: "ortofoto",
    nombre: "Ortofoto PDOK (Países Bajos)",
    atribucion: "PDOK Luchtfoto CC0",
    maxZoom: 19,
    url: (z, x, y) =>
      `https://service.pdok.nl/hwh/luchtfotorgb/wmts/v1_0/Actueel_orthoHR/EPSG:3857/${z}/${x}/${y}.jpeg`,
  },
  spielberg: {
    id: "ortofoto",
    nombre: "Ortofoto BEV / basemap.at (Austria)",
    atribucion: "basemap.at Orthofoto (CC BY 4.0)",
    maxZoom: 19,
    url: (z, x, y) =>
      `https://mapsneu.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/${z}/${y}/${x}.jpeg`,
  },
  austin: {
    id: "ortofoto",
    nombre: "Ortofoto USGS (EE. UU.)",
    atribucion: "USGS The National Map",
    maxZoom: 18,
    url: (z, x, y) =>
      `https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/${z}/${y}/${x}`,
  },
  miami: {
    id: "ortofoto",
    nombre: "Ortofoto USGS (EE. UU.)",
    atribucion: "USGS The National Map",
    maxZoom: 18,
    url: (z, x, y) =>
      `https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/${z}/${y}/${x}`,
  },
  lasvegas: {
    id: "ortofoto",
    nombre: "Ortofoto USGS (EE. UU.)",
    atribucion: "USGS The National Map",
    maxZoom: 18,
    url: (z, x, y) =>
      `https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/${z}/${y}/${x}`,
  },
  suzuka: {
    id: "ortofoto",
    nombre: "Ortofoto GSI (Japón)",
    atribucion: "GSI Seamlessphoto",
    maxZoom: 18,
    url: (z, x, y) =>
      `https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/${z}/${x}/${y}.jpg`,
  },
  fuji: {
    id: "ortofoto",
    nombre: "Ortofoto GSI (Japón)",
    atribucion: "GSI Seamlessphoto",
    maxZoom: 18,
    url: (z, x, y) =>
      `https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/${z}/${x}/${y}.jpg`,
  },
};

/** Devuelve las fuentes de fondo disponibles para un circuito (ortofoto nacional si existe, OSM y satélite). */
export function fuentesFondoPara(id: string): FuenteFondo2D[] {
  const lista: FuenteFondo2D[] = [];
  if (ORTOFOTOS_PAIS[id]) lista.push(ORTOFOTOS_PAIS[id]);
  lista.push(FUENTE_OSM, FUENTE_SATELITE);
  return lista;
}

/** Nombres reales conocidos de las curvas por circuito (ordenados por `s` aproximada a lo largo de la vuelta). */
export const NOMBRES_CURVAS: Record<string, { s: number; nombre: string }[]> = {
  monza: [
    { s: 945, nombre: "Rettifilo (T1-T2)" },
    { s: 1450, nombre: "Curva Grande (T3)" },
    { s: 2170, nombre: "Variante della Roggia (T4-T5)" },
    { s: 2770, nombre: "Lesmo 1 (T6)" },
    { s: 3180, nombre: "Lesmo 2 (T7)" },
    { s: 3650, nombre: "Serraglio" },
    { s: 4160, nombre: "Variante Ascari (T8-T10)" },
    { s: 5210, nombre: "Parabolica / Alboreto (T11)" },
  ],
  silverstone: [
    { s: 360, nombre: "Abbey" },
    { s: 580, nombre: "Farm" },
    { s: 780, nombre: "Village" },
    { s: 940, nombre: "The Loop" },
    { s: 1120, nombre: "Aintree" },
    { s: 1750, nombre: "Brooklands" },
    { s: 1960, nombre: "Luffield" },
    { s: 2290, nombre: "Woodcote" },
    { s: 2790, nombre: "Copse" },
    { s: 3560, nombre: "Maggotts-Becketts" },
    { s: 4120, nombre: "Chapel" },
    { s: 4950, nombre: "Stowe" },
    { s: 5520, nombre: "Vale / Club" },
  ],
  spa: [
    { s: 270, nombre: "La Source" },
    { s: 960, nombre: "Eau Rouge / Raidillon" },
    { s: 2150, nombre: "Les Combes" },
    { s: 2560, nombre: "Malmedy" },
    { s: 3000, nombre: "Bruxelles" },
    { s: 3620, nombre: "Pouhon" },
    { s: 4480, nombre: "Campus / Stavelot" },
    { s: 5650, nombre: "Blanchimont" },
    { s: 6590, nombre: "Parada del Autobús" },
  ],
  monaco: [
    { s: 219, nombre: "Sainte-Dévote" },
    { s: 771, nombre: "Massenet" },
    { s: 900, nombre: "Casino" },
    { s: 1137, nombre: "Mirabeau Alto" },
    { s: 1272, nombre: "Horquilla Fairmont" },
    { s: 1443, nombre: "Portier" },
    { s: 1726, nombre: "Túnel" },
    { s: 2116, nombre: "Nouvelle Chicane" },
    { s: 2388, nombre: "Tabac" },
    { s: 2644, nombre: "Piscina" },
    { s: 2928, nombre: "Rascasse" },
    { s: 3018, nombre: "Anthony Noghès" },
  ],
  hungaroring: [
    { s: 636, nombre: "Piquet (T1)" },
    { s: 1116, nombre: "Hamilton (T2)" },
    { s: 1341, nombre: "Spring (T3)" },
    { s: 1818, nombre: "Mansell (T4)" },
    { s: 2072, nombre: "Mogyoród (T5)" },
    { s: 2414, nombre: "Driving Center (T6-T7)" },
    { s: 2675, nombre: "Buda / Pest (T8-T9)" },
    { s: 2943, nombre: "Danube (T10)" },
    { s: 3111, nombre: "Alesi (T11)" },
    { s: 3540, nombre: "Schumacher (T12)" },
    { s: 3813, nombre: "Senna (T13)" },
    { s: 4074, nombre: "Szisz (T14)" },
  ],
  barcelona: [
    { s: 590, nombre: "Elf (T1-T2)" },
    { s: 1050, nombre: "Curva Renault (T3)" },
    { s: 1580, nombre: "Repsol (T4)" },
    { s: 1930, nombre: "Seat (T5)" },
    { s: 2450, nombre: "Wurth (T7-T8)" },
    { s: 2890, nombre: "Campsa (T9)" },
    { s: 3480, nombre: "La Caixa (T10)" },
    { s: 3820, nombre: "Banc Sabadell (T12)" },
    { s: 4160, nombre: "RACC / Nueva (T13-T14)" },
  ],
  suzuka: [
    { s: 560, nombre: "Primera Curva" },
    { s: 1150, nombre: "Eses" },
    { s: 1950, nombre: "Dunlop" },
    { s: 2550, nombre: "Degner 1-2" },
    { s: 3150, nombre: "Horquilla" },
    { s: 4120, nombre: "Spoon" },
    { s: 5020, nombre: "130R" },
    { s: 5400, nombre: "Chicane Casio" },
  ],
  interlagos: [
    { s: 442, nombre: "S de Senna" },
    { s: 762, nombre: "Curva do Sol" },
    { s: 1560, nombre: "Descida do Lago" },
    { s: 2152, nombre: "Ferradura" },
    { s: 2560, nombre: "Laranjinha" },
    { s: 2918, nombre: "Pinheirinho" },
    { s: 3249, nombre: "Bico de Pato" },
    { s: 3556, nombre: "Mergulho" },
    { s: 3815, nombre: "Junção" },
  ],
  spielberg: [
    { s: 430, nombre: "Niki Lauda (T1)" },
    { s: 1380, nombre: "Remus (T3)" },
    { s: 2160, nombre: "Schlossgold (T4)" },
    { s: 2960, nombre: "Rauch (T6)" },
    { s: 3250, nombre: "Würth (T7)" },
    { s: 3680, nombre: "Rindt (T9)" },
    { s: 4050, nombre: "Red Bull Mobile (T10)" },
  ],
  zandvoort: [
    { s: 470, nombre: "Tarzanbocht (T1)" },
    { s: 940, nombre: "Hugenholtzbocht (T3)" },
    { s: 1540, nombre: "Scheivlak (T7)" },
    { s: 2450, nombre: "Hans Ernst (T11-T12)" },
    { s: 3200, nombre: "Kumho (T13)" },
    { s: 3650, nombre: "Arie Luyendyk (T14)" },
  ],
};

const mod = (a: number, n: number) => ((a % n) + n) % n;
const dCirc = (a: number, b: number, L: number) => Math.min(mod(a - b, L), mod(b - a, L));

/**
 * Detecta las curvas del trazado (inicio, vértice y salida) combinando `track.curvas` (frenadas)
 * y picos significativos de curvatura para curvas rápidas, asociando los nombres reales si existen.
 */
export function detectarCurvas(track: Track, id: string): CurvaEditor[] {
  const L = track.length;
  const ds = track.ds;
  const n = track.curv.length;
  const out: CurvaEditor[] = [];

  for (const c of track.curvas) {
    out.push({
      nombre: "",
      inicio: Math.round(c.frena),
      vertice: Math.round(c.vertice),
      salida: Math.round(c.salida),
      lado: c.interior >= 0 ? 1 : -1,
    });
  }

  // Añadir curvas rápidas sin frenada fuerte usando curvatura sostenida (> 0.0045 rad/m)
  const kAbs = Array.from(track.curv, (v) => Math.abs(v));
  const win = Math.max(2, Math.round(28 / ds));
  for (let i = 0; i < n; i++) {
    if (kAbs[i] < 0.0045) continue;
    let esPico = true;
    for (let d = 1; d <= win; d++) {
      if (kAbs[(i - d + n) % n] > kAbs[i] || kAbs[(i + d) % n] > kAbs[i]) {
        esPico = false;
        break;
      }
    }
    if (!esPico) continue;
    const sV = i * ds;
    if (out.some((c) => dCirc(c.vertice, sV, L) < 65)) continue;
    let i0 = i;
    let steps = 0;
    while (steps < n / 4 && kAbs[(i0 - 1 + n) % n] > 0.0018) { i0 = (i0 - 1 + n) % n; steps++; }
    let i1 = i;
    steps = 0;
    while (steps < n / 4 && kAbs[(i1 + 1) % n] > 0.0018) { i1 = (i1 + 1) % n; steps++; }
    out.push({
      nombre: "",
      inicio: Math.round(i0 * ds),
      vertice: Math.round(sV),
      salida: Math.round(i1 * ds),
      lado: track.curv[i] > 0 ? -1 : 1,
    });
  }

  out.sort((a, b) => a.vertice - b.vertice);

  // Asignar nombres reales conocidos al pico más cercano (o numeración C1, C2…)
  const catalogo = NOMBRES_CURVAS[id] ?? [];
  const usados = new Set<number>();
  for (const nc of catalogo) {
    let bestIdx = -1;
    let bestD = 160;
    for (let i = 0; i < out.length; i++) {
      if (usados.has(i)) continue;
      const d = dCirc(out[i].vertice, nc.s, L);
      if (d < bestD) { bestD = d; bestIdx = i; }
    }
    if (bestIdx >= 0) {
      out[bestIdx].nombre = nc.nombre;
      usados.add(bestIdx);
    } else {
      out.push({
        nombre: nc.nombre,
        inicio: Math.round(mod(nc.s - 35, L)),
        vertice: Math.round(mod(nc.s, L)),
        salida: Math.round(mod(nc.s + 40, L)),
        lado: 1,
      });
    }
  }
  out.sort((a, b) => a.vertice - b.vertice);

  let nAuto = 1;
  for (const c of out) {
    if (!c.nombre) c.nombre = `C${nAuto}`;
    nAuto++;
  }
  return out;
}
