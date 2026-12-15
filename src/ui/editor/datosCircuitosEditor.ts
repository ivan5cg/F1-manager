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

/** Coordenadas aproximadas del centro del trazado (lat, lon) para centrar OSM y ortofotos. */
export const GEOREF_BASE: Record<string, { lat: number; lon: number; rot?: number }> = {
  melbourne: { lat: -37.8497, lon: 144.968 },
  shanghai: { lat: 31.3389, lon: 121.2206 },
  suzuka: { lat: 34.8431, lon: 136.5407 },
  sepang: { lat: 2.7608, lon: 101.7383 },
  singapur: { lat: 1.2914, lon: 103.864 },
  bahrein: { lat: 26.0325, lon: 50.5106 },
  lusail: { lat: 25.49, lon: 51.4542 },
  yasmarina: { lat: 24.4672, lon: 54.6031 },
  monaco: { lat: 43.7347, lon: 7.4206 },
  barcelona: { lat: 41.57, lon: 2.2611 },
  spielberg: { lat: 47.2197, lon: 14.7647 },
  silverstone: { lat: 52.0733, lon: -1.0147 },
  spa: { lat: 50.4372, lon: 5.9714 },
  hungaroring: { lat: 47.5789, lon: 19.2486 },
  zandvoort: { lat: 52.3888, lon: 4.5409 },
  monza: { lat: 45.6206, lon: 9.2849 },
  madrid: { lat: 40.4648, lon: -3.6168 },
  baku: { lat: 40.3725, lon: 49.8533 },
  miami: { lat: 25.9581, lon: -80.2389 },
  montreal: { lat: 45.5006, lon: -73.5228 },
  austin: { lat: 30.1328, lon: -97.6411 },
  mexico: { lat: 19.4042, lon: -99.0907 },
  interlagos: { lat: -23.7036, lon: -46.6997 },
  lasvegas: { lat: 36.1147, lon: -115.1728 },
  jeddah: { lat: 21.6319, lon: 39.1044 },
  portimao: { lat: 37.227, lon: -8.6267 },
  estambul: { lat: 40.9517, lon: 29.405 },
  imola: { lat: 44.3439, lon: 11.7167 },
  nurburgring: { lat: 50.3356, lon: 6.9475 },
  mugello: { lat: 43.9975, lon: 11.3719 },
  fuji: { lat: 35.3717, lon: 138.9267 },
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
    { s: 180, nombre: "Sainte-Dévote" },
    { s: 650, nombre: "Massenet" },
    { s: 820, nombre: "Casino" },
    { s: 1160, nombre: "Mirabeau Alto" },
    { s: 1320, nombre: "Horquilla Fairmont" },
    { s: 1570, nombre: "Portier" },
    { s: 1880, nombre: "Túnel" },
    { s: 2210, nombre: "Nouvelle Chicane" },
    { s: 2550, nombre: "Tabac" },
    { s: 2790, nombre: "Piscina" },
    { s: 3070, nombre: "Rascasse" },
    { s: 3240, nombre: "Anthony Noghès" },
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
    { s: 440, nombre: "S de Senna" },
    { s: 760, nombre: "Curva do Sol" },
    { s: 1560, nombre: "Descida do Lago" },
    { s: 2150, nombre: "Ferradura" },
    { s: 2560, nombre: "Laranjinha" },
    { s: 2920, nombre: "Pinheirinho" },
    { s: 3250, nombre: "Bico de Pato" },
    { s: 3560, nombre: "Mergulho" },
    { s: 3820, nombre: "Junção" },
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
