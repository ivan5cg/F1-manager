// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// Bloque 7 · Carácter por circuito, hora local, bioma, monumentos, focos nocturnos y lluvia en el paddock.
// Reutiliza en solo lectura trackVisuals.ts, landmarks.ts, visual.ts y weather.ts sin modificarlos.
import * as THREE from "three";
import { createDracoGltfLoader } from "../ui/car3d";
import { cargaPieza, clonaPieza, pintaMaterial } from "../ui/kit3d";
import { LANDMARKS, buildLandmarkPlaceholder, type LandmarkSpec } from "../ui/landmarks";
import { getTrackVisual, type BiomeId } from "../ui/trackVisuals";
import { lightAt, reducedMotion, type Light } from "../ui/visual";
import { rainAt, type WeatherState } from "../sim/weather";
import { FONDOS_PADDOCK, enElMar, planificarFondo } from "./fondo";
import { montarFondo } from "./fondo3d";
import { montarLucesNoche } from "./noche3d";
import { montarNubes } from "./cielo3d";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Copa de palmera: 10 hojas largas, estrechas y caídas en abanico, más un penacho central.
 * Origen en la punta del tronco (y = 3,2 en el tronco sin escalar). Una sola geometría para instanciar.
 */
function geometriaCopaPalmera(): THREE.BufferGeometry {
  const hojas: THREE.BufferGeometry[] = [];
  const N = 10;
  const LARGO = 2.9;
  for (let i = 0; i < N; i++) {
    // Caja fina segmentada a lo largo (+Z), que se estrecha hacia la punta y se curva hacia abajo.
    const g = new THREE.BoxGeometry(0.82, 0.07, LARGO, 1, 1, 4);
    g.translate(0, 0, LARGO / 2);
    const pos = g.attributes.position;
    const subida = i % 2 ? 0.55 : 0.25; // hojas altas y bajas alternas
    for (let v = 0; v < pos.count; v++) {
      const t = pos.getZ(v) / LARGO;
      const ancho = t < 0.25 ? 0.45 + t * 2.2 : 1 - (t - 0.25) * 1.15;
      pos.setX(v, pos.getX(v) * Math.max(0.12, ancho));
      pos.setY(v, pos.getY(v) + subida * t - 1.7 * t * t);
    }
    g.computeVertexNormals();
    g.rotateY((i / N) * Math.PI * 2 + (i % 2) * 0.2);
    hojas.push(g.index ? g.toNonIndexed() : g);
  }
  const penacho = new THREE.DodecahedronGeometry(0.42, 0);
  penacho.translate(0, 0.08, 0);
  hojas.push(penacho.index ? penacho.toNonIndexed() : penacho);
  for (const h of hojas) {
    h.deleteAttribute("uv");
  }
  const geo = mergeGeometries(hojas, false);
  for (const h of hojas) h.dispose();
  geo.translate(0, 3.2, 0);
  return geo;
}

export type CalidadEntorno = 0 | 1 | 2;

export interface EstadoTiempoPaddock {
  /** Intensidad de lluvia activa en el paddock (0 = seco, 1 = aguacero). */
  lluviaIntensidad: number;
  /** Humedad acumulada en el suelo (0 = seco, 1 = empapado con charcos). */
  humedadSuelo: number;
  /** Cobertura nubosa (0 = despejado, 1 = cubierto). */
  nubosidad: number;
  /** Viento en superficie (km/h). */
  vientoKmh: number;
  /** ¿Está lloviendo lo suficiente como para sacar paraguas y gotas? */
  llueve: boolean;
}

export interface ParametrosLuzPaddock {
  fase: Light;
  horaMin: number;
  esNoche: boolean;
  /** 0 de día, rampa suave al atardecer, 1 de noche. */
  intensidadFocos: number;
  cieloZenit: number;
  cieloHorizonte: number;
  nieblaColor: number;
  solPos: [number, number, number];
  solColor: number;
  solIntensidad: number;
  hemiCielo: number;
  hemiSuelo: number;
  hemiIntensidad: number;
  exposicion: number;
}

export interface PerfilBiomaPaddock {
  bioma: BiomeId;
  terrenoColor: number;
  terrenoAcento: number;
  asfaltoColor: number;
  plazaColor: number;
  bordeColor: number;
  arbolColorA: number;
  arbolColorB: number;
  especies: readonly (readonly ["pine" | "leaf" | "palm", number])[];
  conFocos: boolean;
  conMar: boolean;
  marColor: number;
}

export interface PosicionCharco {
  x: number;
  z: number;
  rx: number;
  rz: number;
  rot: number;
}

export interface PosicionArbol {
  x: number;
  z: number;
  escala: number;
  rot: number;
  especie: "pine" | "leaf" | "palm";
  tono: number;
}

// ------------------------------------------------------------------ funciones puras (testeables sin WebGL)

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function mixHex(a: number, b: number, t: number): number {
  const k = clamp01(t);
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  const r = Math.round(ar + (br - ar) * k);
  const g = Math.round(ag + (bg - ag) * k);
  const bl = Math.round(ab + (bb - ab) * k);
  return (r << 16) | (g << 8) | bl;
}

function rngMulberry(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Convierte una hora nominal ("dia" | "tarde" | "noche") a minutos locales cuando no se pasa hora exacta. */
export function horaMinPorDefecto(hora?: Light): number {
  if (hora === "noche") return 20 * 60 + 30;
  if (hora === "tarde") return 17 * 60 + 45;
  return 13 * 60 + 30;
}

/**
 * Deriva el estado meteorológico visual del paddock a partir del WeatherState real de `src/sim/weather.ts`
 * (o de valores directos en modo prueba). Función pura y determinista.
 */
export function derivarTiempoPaddock(entrada: {
  weather?: WeatherState | null;
  aguaPista?: number;
  lluvia?: boolean;
  lluviaIntensidad?: number;
  nubosidad?: number;
  vientoKmh?: number;
}): EstadoTiempoPaddock {
  if (entrada.weather) {
    const w = entrada.weather;
    const mmh = Math.max(0, rainAt(w, 0, 0));
    const lluviaInt = clamp01(mmh / 5.5);
    const agua = clamp01((entrada.aguaPista ?? 0) / 1.4);
    const humedad = clamp01(Math.max(lluviaInt * 0.95, agua, w.drizzle > 0.15 ? 0.35 : 0));
    const nubosidad = clamp01(w.cloud);
    const llueve = mmh > 0.25 || w.drizzle > 0.22 || !!entrada.lluvia;
    return {
      lluviaIntensidad: llueve ? Math.max(lluviaInt, 0.25) : lluviaInt,
      humedadSuelo: llueve ? Math.max(humedad, 0.55) : humedad,
      nubosidad: llueve ? Math.max(nubosidad, 0.65) : nubosidad,
      vientoKmh: Math.max(2, Math.round(w.surfaceWind)),
      llueve,
    };
  }

  const llueve = !!entrada.lluvia || (entrada.lluviaIntensidad ?? 0) >= 0.2;
  const lluviaIntensidad = clamp01(
    entrada.lluviaIntensidad ?? (llueve ? 0.65 : 0),
  );
  const humedadSuelo = clamp01(
    llueve ? Math.max(0.68, lluviaIntensidad) : (entrada.aguaPista ?? 0),
  );
  const nubosidad = clamp01(
    entrada.nubosidad ?? (llueve ? 0.82 : 0.18),
  );
  return {
    lluviaIntensidad,
    humedadSuelo,
    nubosidad,
    vientoKmh: Math.max(2, Math.round(entrada.vientoKmh ?? (llueve ? 22 : 11))),
    llueve,
  };
}

/**
 * Calcula iluminación, dirección solar, cielo y encendido de focos según la hora local (min desde 00:00)
 * y la nubosidad (0..1). Coherente con `lightAt()` y `skyGradient()` de `visual.ts`.
 */
export function calcularLuzSolar(
  horaMin: number,
  nubosidad = 0,
  conFocosCircuito = false,
): ParametrosLuzPaddock {
  const m = ((horaMin % 1440) + 1440) % 1440;
  const fase = lightAt(m);
  const gloom = clamp01(nubosidad);
  const esNoche = fase === "noche";

  // Intensidad de focos: 0 de día, sube suavemente desde las 17:45 (o 17:15 en circuitos con focos) hasta 1 en noche
  let intensidadFocos = 0;
  if (esNoche) {
    intensidadFocos = 1;
  } else if (fase === "tarde") {
    const inicio = conFocosCircuito ? 17 * 60 + 10 : 17 * 60 + 45;
    intensidadFocos = clamp01((m - inicio) / (19.25 * 60 - inicio));
  }

  // Paleta de cielo por hora local
  let zenitBase: number;
  let horizBase: number;
  let solColor: number;
  let solInt: number;
  let hemiCielo: number;
  let hemiSuelo: number;
  let hemiInt: number;
  let exposicion: number;

  if (esNoche) {
    zenitBase = 0x050914;
    horizBase = conFocosCircuito ? 0x162440 : 0x0e172a;
    solColor = 0x8fb0e0;
    solInt = conFocosCircuito ? 0.58 : 0.42;
    hemiCielo = 0x2d426c;
    hemiSuelo = 0x161922;
    hemiInt = conFocosCircuito ? 0.38 : 0.28;
    exposicion = conFocosCircuito ? 1.06 : 0.94;
  } else if (fase === "tarde") {
    const kTarde = clamp01((m - 17 * 60) / (2.25 * 60));
    zenitBase = mixHex(0x2d5894, 0x262138, kTarde);
    horizBase = mixHex(0xd48a54, 0xb85232, kTarde);
    solColor = mixHex(0xffd296, 0xff8a3d, kTarde);
    solInt = 2.1 - 0.55 * kTarde;
    hemiCielo = mixHex(0xb4c4dc, 0x735f78, kTarde);
    hemiSuelo = 0x2b2428;
    hemiInt = 0.52 - 0.14 * kTarde;
    exposicion = 1.06;
  } else {
    // Día (7:00 a 17:00): sol cálido lateral con contraste nítido y hemisférica contenida
    const kMed = clamp01(1 - Math.abs(m - 13 * 60) / (6 * 60));
    zenitBase = mixHex(0x3a6fa8, 0x2962a6, kMed);
    horizBase = mixHex(0xa8c8e4, 0x8bb8e0, kMed);
    solColor = mixHex(0xffe6c2, 0xfff3de, kMed);
    solInt = 2.05 + 0.35 * kMed;
    hemiCielo = 0xc2dcf8;
    hemiSuelo = 0x2b2e36;
    hemiInt = 0.56;
    exposicion = 1.04;
  }

  // Mezcla con cielo nublado / lluvioso
  const zenitGris = esNoche ? 0x0b0e15 : 0x3e4754;
  const horizGris = esNoche ? 0x161b26 : 0x76808d;
  const cieloZenit = mixHex(zenitBase, zenitGris, gloom * 0.85);
  const cieloHorizonte = mixHex(horizBase, horizGris, gloom * 0.88);
  const nieblaColor = mixHex(cieloHorizonte, cieloZenit, 0.18);

  if (!esNoche) {
    solInt *= 1 - 0.52 * gloom;
    hemiCielo = mixHex(hemiCielo, 0x9ca6b3, gloom * 0.7);
    hemiInt *= 1 - 0.16 * gloom;
  }

  // Posición solar según la hora local (de este a oeste), más rasante para proyectar sombras con volumen
  let solPos: [number, number, number];
  if (esNoche) {
    solPos = [-45, 78, 52];
  } else {
    const fracDia = clamp01((m - 6.5 * 60) / (13 * 60)); // 0 alba, 0.5 mediodía, 1 ocaso
    const elev = Math.max(0.2, Math.sin(fracDia * Math.PI));
    const az = (fracDia - 0.5) * Math.PI * 0.85;
    const dist = 110;
    const y = Math.max(22, elev * dist * 0.56);
    const r = Math.sqrt(Math.max(1, dist * dist - y * y));
    solPos = [Math.sin(az) * r, y, Math.cos(az) * r * 0.72];
  }

  return {
    fase,
    horaMin: m,
    esNoche,
    intensidadFocos,
    cieloZenit,
    cieloHorizonte,
    nieblaColor,
    solPos,
    solColor,
    solIntensidad: solInt,
    hemiCielo,
    hemiSuelo,
    hemiIntensidad: hemiInt,
    exposicion,
  };
}

const BIOMA_PALETA: Record<
  BiomeId,
  {
    terreno: number;
    acento: number;
    plaza: number;
    borde: number;
    arbolA: number;
    arbolB: number;
    especies: readonly (readonly ["pine" | "leaf" | "palm", number])[];
    mar: number;
  }
> = {
  alpino: {
    terreno: 0x3b6932, acento: 0x4f7f42, plaza: 0x464e5a, borde: 0x344638,
    arbolA: 0x1d4725, arbolB: 0x3b6e35, especies: [["pine", 0.78], ["leaf", 0.22]], mar: 0x0b2b36,
  },
  bosque: {
    terreno: 0x3f6635, acento: 0x4e7941, plaza: 0x454c58, borde: 0x3b4440,
    arbolA: 0x28512c, arbolB: 0x4e8042, especies: [["leaf", 0.58], ["pine", 0.42]], mar: 0x0b2b36,
  },
  tropical: {
    terreno: 0x36652f, acento: 0x48783b, plaza: 0x464e59, borde: 0x36483a,
    arbolA: 0x225429, arbolB: 0x47823f, especies: [["leaf", 0.52], ["palm", 0.48]], mar: 0x092838,
  },
  seco: {
    terreno: 0x7a764a, acento: 0x948758, plaza: 0x515054, borde: 0x5c5546,
    arbolA: 0x3a5930, arbolB: 0x62753d, especies: [["leaf", 0.65], ["pine", 0.35]], mar: 0x0c3448,
  },
  mediterraneo: {
    terreno: 0x6f744c, acento: 0x8e8b6f, plaza: 0x54565e, borde: 0x666258,
    arbolA: 0x2f5932, arbolB: 0x557a44, especies: [["leaf", 0.42], ["pine", 0.30], ["palm", 0.28]], mar: 0x0f4c6c,
  },
  dunas: {
    terreno: 0x9b926c, acento: 0xbda982, plaza: 0x4e5258, borde: 0x7c745c,
    arbolA: 0x345835, arbolB: 0x547444, especies: [["pine", 0.58], ["leaf", 0.42]], mar: 0x103c52,
  },
  desierto: {
    terreno: 0xb39a74, acento: 0xc9b088, plaza: 0x524f4e, borde: 0x7d6d56,
    arbolA: 0x3c5c31, arbolB: 0x5a7642, especies: [["palm", 1.0]], mar: 0x0e425a,
  },
};

/** Obtiene el perfil de bioma del paddock para un circuito dado, leyendo `trackVisuals.ts`. */
export function perfilBiomaPaddock(circuitoId?: string): PerfilBiomaPaddock {
  const vis = getTrackVisual(circuitoId ?? "silverstone");
  const p = BIOMA_PALETA[vis.biome] ?? BIOMA_PALETA.bosque;
  return {
    bioma: vis.biome,
    terrenoColor: p.terreno,
    terrenoAcento: p.acento,
    asfaltoColor: vis.asphaltColor ?? 0x4c515a,
    plazaColor: p.plaza,
    bordeColor: p.borde,
    arbolColorA: p.arbolA,
    arbolColorB: p.arbolB,
    especies: p.especies,
    conFocos: !!vis.floodlights,
    conMar: !!vis.yachts,
    marColor: p.mar,
  };
}

/** Genera posiciones deterministas de charcos en las zonas abiertas del pasillo compacto. */
export function posicionesCharcos(semilla: number, cantidad: number): PosicionCharco[] {
  const rnd = rngMulberry(semilla ^ 0x5a3c91d);
  const out: PosicionCharco[] = [];
  // Zonas abiertas: franja norte junto a garajes (z: -21..-13), centro del pasillo (z: -13..-4) y callejón trasero (z: 15..19)
  for (let i = 0; i < cantidad; i++) {
    let x: number;
    let z: number;
    const zona = i % 3;
    if (zona === 0) {
      x = (rnd() * 2 - 1) * 84;
      z = -21 + rnd() * 8;
    } else if (zona === 1) {
      x = (rnd() * 2 - 1) * 44;
      z = -13 + rnd() * 9;
    } else {
      x = (rnd() * 2 - 1) * 68;
      z = 15 + rnd() * 4;
    }
    const base = 0.85 + rnd() * 1.45;
    out.push({
      x: Math.round(x * 10) / 10,
      z: Math.round(z * 10) / 10,
      rx: Math.round(base * (0.85 + rnd() * 0.55) * 10) / 10,
      rz: Math.round(base * (0.6 + rnd() * 0.45) * 10) / 10,
      rot: rnd() * Math.PI * 2,
    });
  }
  return out;
}

/** Genera posiciones deterministas de árboles/palmeras fuera de los muros del paddock sin tapar los monumentos. */
export function posicionesVegetacion(
  semilla: number,
  cantidad: number,
  especies: readonly (readonly ["pine" | "leaf" | "palm", number])[],
): PosicionArbol[] {
  const rnd = rngMulberry(semilla ^ 0x1b873593);
  const out: PosicionArbol[] = [];
  const pickEspecie = (): "pine" | "leaf" | "palm" => {
    const r = rnd();
    let acc = 0;
    for (const [sp, w] of especies) {
      acc += w;
      if (r <= acc) return sp;
    }
    return especies[0]?.[0] ?? "leaf";
  };

  let intentos = 0;
  while (out.length < cantidad && intentos < cantidad * 8) {
    intentos++;
    const lado = rnd();
    let x = 0;
    let z = 0;
    if (lado < 0.36) {
      // Fondo norte (dejando pasillo visual libre delante de los monumentos en |x| < 58, z < -85)
      x = (rnd() * 2 - 1) * 185;
      z = -68 - rnd() * 75;
      if (Math.abs(x) < 58 && z < -82) continue;
    } else if (lado < 0.62) {
      // Lado oeste
      x = -132 - rnd() * 58;
      z = (rnd() * 2 - 1) * 95;
    } else if (lado < 0.88) {
      // Lado este
      x = 132 + rnd() * 58;
      z = (rnd() * 2 - 1) * 95;
    } else {
      // Fondo sur
      x = (rnd() * 2 - 1) * 165;
      z = 66 + rnd() * 45;
    }
    out.push({
      x: Math.round(x * 10) / 10,
      z: Math.round(z * 10) / 10,
      escala: 0.78 + rnd() * 0.65,
      rot: rnd() * Math.PI * 2,
      especie: pickEspecie(),
      tono: rnd(),
    });
  }
  return out;
}

// ------------------------------------------------------------------ texturas y geometrías 3D

function hexCss(n: number): string {
  return `#${(n & 0xffffff).toString(16).padStart(6, "0")}`;
}

/** Genera la textura tileable de asfalto oscuro del paddock teñida según circuito y bioma. */
export function crearTexturaSueloPaddock(
  perfil: PerfilBiomaPaddock,
  ancho = 250,
  fondo = 120,
): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = 512;
  cv.height = 512;
  const g = cv.getContext("2d")!;

  const baseAsf = mixHex(perfil.asfaltoColor, 0x161920, 0.56);
  g.fillStyle = hexCss(baseAsf);
  g.fillRect(0, 0, cv.width, cv.height);

  // Variación orgánica de parcheado de asfalto (tileable)
  for (let i = 0; i < 24; i++) {
    const px = (i * 197) % cv.width;
    const py = (i * 313) % cv.height;
    const r = 28 + (i % 5) * 14;
    const claro = i % 2 === 0;
    const grad = g.createRadialGradient(px, py, 2, px, py, r);
    grad.addColorStop(0, claro ? "rgba(255,255,255,0.025)" : "rgba(0,0,0,0.05)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grad;
    g.beginPath();
    g.arc(px, py, r, 0, Math.PI * 2);
    g.fill();
  }

  // Grano fino de árido del asfalto + polvo sutil en biomas secos/desierto
  const esSeco = perfil.bioma === "desierto" || perfil.bioma === "dunas";
  for (let i = 0; i < 6500; i++) {
    const x = (i * 7919) % cv.width;
    const y = (i * 104729) % cv.height;
    if (i % 3 === 0) g.fillStyle = "rgba(0,0,0,0.12)";
    else if (esSeco && i % 5 === 0) g.fillStyle = "rgba(218,195,152,0.08)";
    else g.fillStyle = "rgba(255,255,255,0.04)";
    g.fillRect(x, y, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(Math.max(1, Math.round(ancho / 8)), Math.max(1, Math.round(fondo / 8)));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Genera el roughnessMap tileable del asfalto (variación sutil de rugosidad seco/húmedo). */
export function crearRoughnessSueloPaddock(ancho = 250, fondo = 120): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = 256;
  cv.height = 256;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#e6e6e6";
  g.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 2200; i++) {
    const x = (i * 4999) % 256;
    const y = (i * 8191) % 256;
    const v = 210 + (i % 46);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(Math.max(1, Math.round(ancho / 8)), Math.max(1, Math.round(fondo / 8)));
  return tex;
}

/** Crea las líneas viales del paddock (amarillas y blancas) en 2 InstancedMesh sobre el suelo. */
export function crearMarcasVialesPaddock(): { grupo: THREE.Group; dispose: () => void } {
  const grupo = new THREE.Group();
  grupo.name = "paddock_marcas_viales";

  const geo = new THREE.PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2);

  const amarillas: [number, number, number, number][] = [
    [0, -21.2, 124, 0.22], // franja junto a los garajes
    [0, -2.4, 214, 0.22], // franja junto a las tarimas de hospitalities/prensa
  ];
  const blancas: [number, number, number, number][] = [
    [0, -52, 240, 0.28], // R1: línea entre el carril de trabajo (delante de los boxes) y el carril rápido
  ];

  // Línea discontinua central del pasillo
  for (let x = -96; x <= 96; x += 7) {
    if (Math.abs(x) < 28) continue; // V2: la plaza es de losas de piedra, sin pintura de calzada
    blancas.push([x, -11.8, 3.2, 0.14]);
  }
  // Línea discontinua peatonal junto a las hospitalities
  for (let x = -102; x <= 102; x += 4.5) {
    blancas.push([x, -3.1, 2.2, 0.12]);
  }
  // Pasos de peatones frente a tu plaza (x = 0) y en el acceso sur
  for (let i = -2; i <= 2; i++) {
    blancas.push([i * 1.1, -18.5, 0.5, 2.4]);
    blancas.push([i * 1.1, 36.5, 0.5, 2.4]);
  }

  const mkMat = (color: number) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: 0.78,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

  const matAm = mkMat(0xe4b82c);
  const matBl = mkMat(0xdde2eb);

  const poblar = (lista: [number, number, number, number][], mat: THREE.Material, nombre: string) => {
    const inst = new THREE.InstancedMesh(geo, mat, lista.length);
    inst.name = nombre;
    inst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    lista.forEach(([x, z, w, d], i) => {
      dummy.position.set(x, 0.02, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(w, 1, d);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    grupo.add(inst);
  };

  poblar(amarillas, matAm, "marcas_amarillas");
  poblar(blancas, matBl, "marcas_blancas");

  return {
    grupo,
    dispose() {
      geo.dispose();
      matAm.dispose();
      matBl.dispose();
    },
  };
}

/** Aplica el encendido nocturno de materiales `LUZ` y `CRISTAL` sobre un objeto/recinto sin mutar plantillas compartidas. */
export function aplicarMaterialesNoche(raiz: THREE.Object3D, intensidadFocos: number): void {
  const k = clamp01(intensidadFocos);
  raiz.traverse((o: any) => {
    if (!o.isMesh && !o.isInstancedMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m || !m.emissive) continue;
      if (m.name === "LUZ") {
        if (/garaje/.test(o.name ?? "")) {
          // V3: dentro del garaje las luces del techo están encendidas también de día
          m.emissive.setHex(0xf4f8ff);
          m.emissiveIntensity = 1.6 + k * 1.2;
        } else if (k > 0.02) {
          m.emissive.setHex(0xfff1c9);
          m.emissiveIntensity = 0.25 + k * 2.35;
        } else {
          m.emissive.setHex(0x000000);
          m.emissiveIntensity = 0;
        }
      } else if (m.name === "CRISTAL") {
        if (k > 0.02) {
          m.emissive.setHex(0xffd084);
          m.emissiveIntensity = k * 0.52;
        } else {
          m.emissive.setHex(0x000000);
          m.emissiveIntensity = 0;
        }
      }
    }
  });
}

// ------------------------------------------------------------------ cargador de monumentos (public/assets/landmarks)

let landmarkManP: Promise<{ glb?: Record<string, boolean> } | null> | null = null;
let landmarkLoaderP: Promise<any> | null = null;

function cargarManifiestoLandmarks() {
  if (!landmarkManP) {
    landmarkManP = fetch(`${import.meta.env.BASE_URL}assets/landmarks/manifest.json`)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
  }
  return landmarkManP;
}

async function cargarMonumento3D(circuitoId: string, spec: LandmarkSpec, alturaObjetivo: number): Promise<THREE.Group> {
  const grp = new THREE.Group();
  grp.name = `landmark_${circuitoId}_${spec.id}`;
  const key = `${circuitoId}/${spec.id}`;

  // Monumento rehecho en Blender (PLAN-BLENDER.md, bloque 6), si lo hay: kit/hitos/<circuito>_<id> (y su pantalla)
  const ph = await cargaPieza("kit", `hitos/${circuitoId}_${spec.id}`).catch(() => null);
  if (ph) {
    const sc = alturaObjetivo / Math.max(1, Number(ph.entrada.datos?.alto) || spec.height);
    const obj = clonaPieza(ph);
    pintaMaterial(obj, "ACENTO", spec.accent);
    obj.scale.setScalar(sc);
    grp.add(obj);
    const pp = await cargaPieza("kit", `hitos/${circuitoId}_${spec.id}_pantalla`).catch(() => null);
    if (pp) { const o2 = clonaPieza(pp); o2.scale.setScalar(sc); grp.add(o2); }
    grp.userData.kit = true;
    grp.userData.glow = spec.glow ?? 0;
    return grp;
  }

  // Norias (bloque 5 de PLAN-BLENDER.md): la base y la rueda de kit/especiales/, la rueda en su eje para que gire
  if (spec.shape === "ferris") {
    const fl = spec.id === "singapore_flyer" ? "flyer" : "noria";
    const [pb, pr] = await Promise.all([cargaPieza("kit", `especiales/${fl}_base`), cargaPieza("kit", `especiales/${fl}_rueda`)]).catch(() => [null, null]);
    if (pb && pr) {
      const sc = alturaObjetivo / Math.max(1, Number(pr.entrada.datos?.alto) || spec.height);
      const base = clonaPieza(pb), rueda = clonaPieza(pr);
      pintaMaterial(base, "ACENTO", spec.accent);
      pintaMaterial(rueda, "ACENTO", spec.accent);
      base.scale.setScalar(sc);
      rueda.scale.setScalar(sc);
      rueda.position.y = (Number(pr.entrada.datos?.eje) || 0) * sc;
      grp.add(base, rueda);
      grp.userData.rueda = rueda;
      grp.userData.kit = true;
      grp.userData.glow = spec.glow ?? 0;
      return grp;
    }
  }

  const man = await cargarManifiestoLandmarks();

  if (man?.glb?.[key]) {
    try {
      if (!landmarkLoaderP) landmarkLoaderP = createDracoGltfLoader().then(({ loader }) => loader);
      const loader = await landmarkLoaderP;
      const gltf = await loader.loadAsync(`${import.meta.env.BASE_URL}assets/landmarks/${key}.glb`);
      gltf.scene.updateWorldMatrix(true, true);
      const bb = new THREE.Box3().setFromObject(gltf.scene);
      if (!bb.isEmpty()) {
        const sz = bb.getSize(new THREE.Vector3());
        const ctr = bb.getCenter(new THREE.Vector3());
        const sc = alturaObjetivo / Math.max(0.5, sz.y);
        gltf.scene.scale.setScalar(sc);
        gltf.scene.position.set(-ctr.x * sc, -bb.min.y * sc, -ctr.z * sc);
        gltf.scene.traverse((o: any) => {
          if (!o.isMesh) return;
          o.castShadow = false;
          o.receiveShadow = false;
          const m = o.material;
          if (m) {
            if ("envMapIntensity" in m) m.envMapIntensity = 1.35;
            if ("metalness" in m && typeof m.metalness === "number") m.metalness = Math.min(m.metalness, 0.45);
            if ("roughness" in m && typeof m.roughness === "number") m.roughness = Math.max(0.32, m.roughness);
          }
        });
        grp.add(gltf.scene);
        grp.userData.glow = spec.glow ?? 0;
        return grp;
      }
    } catch {
      // Respaldo procedural debajo
    }
  }

  // Respaldo procedural desde src/ui/landmarks.ts
  const geo = buildLandmarkPlaceholder(THREE, spec);
  const sc = alturaObjetivo / Math.max(1, spec.height);
  geo.scale(sc, sc, sc);
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.14,
  });
  const mesh = new THREE.Mesh(geo, mat);
  grp.add(mesh);
  grp.userData.glow = spec.glow ?? 0;
  return grp;
}

// ------------------------------------------------------------------ controlador 3D del entorno

export interface OpcionesEntorno3D {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  sol: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  sueloMat: THREE.MeshStandardMaterial;
  circuitoId: string;
  horaMin: number;
  tiempo: EstadoTiempoPaddock;
  calidad: CalidadEntorno;
  semilla: number;
  estaVivo: () => boolean;
}

export interface ControlEntorno3D {
  perfil: PerfilBiomaPaddock;
  luz: ParametrosLuzPaddock;
  tiempo: EstadoTiempoPaddock;
  actualizar(dt: number, focoCam: { x: number; z: number }, now: number): void;
  fijarCalidad(q: CalidadEntorno): void;
  fijarEstado(horaMin: number, tiempo: EstadoTiempoPaddock, raizRecinto?: THREE.Object3D | null): void;
  aplicarSobreRecinto(raizRecinto: THREE.Object3D): void;
  dispose(): void;
}

export function crearEntornoPaddock(opts: OpcionesEntorno3D): ControlEntorno3D {
  const { scene, renderer, sol, hemi, sueloMat, circuitoId, semilla, estaVivo } = opts;
  const perfil = perfilBiomaPaddock(circuitoId);
  let calidad: CalidadEntorno = opts.calidad;
  let tiempo: EstadoTiempoPaddock = { ...opts.tiempo };
  let luz: ParametrosLuzPaddock = calcularLuzSolar(opts.horaMin, tiempo.nubosidad, perfil.conFocos);

  const grupo = new THREE.Group();
  grupo.name = "paddock_entorno";
  scene.add(grupo);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  // 1. Cúpula de cielo con gradiente zenit-horizonte (1 draw call) + estrellas nocturnas (1 draw call)
  const skyGeo = new THREE.SphereGeometry(460, 20, 12);
  const posAttr = skyGeo.attributes.position;
  const skyCols = new Float32Array(posAttr.count * 3);
  skyGeo.setAttribute("color", new THREE.BufferAttribute(skyCols, 3));
  const skyMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.name = "paddock_cielo";
  grupo.add(skyDome);
  geos.push(skyGeo);
  mats.push(skyMat);

  // V4: capa de nubes que se mueve con el viento
  const nubes = montarNubes(semilla);
  if (nubes) grupo.add(nubes.malla);

  const actualizarCielo = (l: ParametrosLuzPaddock) => {
    const cZen = new THREE.Color(l.cieloZenit);
    const cHor = new THREE.Color(l.cieloHorizonte);
    const cTmp = new THREE.Color();
    const colAttr = skyGeo.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      const y = posAttr.getY(i) / 460;
      const t = clamp01(Math.pow(Math.max(0, y), 0.58));
      cTmp.copy(cHor).lerp(cZen, t);
      colAttr.setXYZ(i, cTmp.r, cTmp.g, cTmp.b);
    }
    colAttr.needsUpdate = true;
    scene.background = new THREE.Color(l.nieblaColor);
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.setHex(l.nieblaColor);
      scene.fog.near = tiempo.llueve ? 95 : 155;
      scene.fog.far = tiempo.llueve ? 340 : 460;
    }
  };

  // Estrellas discretas en cielo nocturno despejado
  const nStars = 140;
  const starPos = new Float32Array(nStars * 3);
  const rndStar = rngMulberry(semilla ^ 0x9e3779b9);
  for (let i = 0; i < nStars; i++) {
    const th = rndStar() * Math.PI * 2;
    const ph = 0.18 + rndStar() * 0.72;
    const r = 410;
    starPos[i * 3] = Math.cos(th) * Math.cos(ph) * r;
    starPos[i * 3 + 1] = Math.sin(ph) * r;
    starPos[i * 3 + 2] = Math.sin(th) * Math.cos(ph) * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xeaf2ff, size: 1.8, sizeAttenuation: false, transparent: true, opacity: 0.7, fog: false });
  const stars = new THREE.Points(starGeo, starMat);
  stars.visible = false;
  grupo.add(stars);
  geos.push(starGeo);
  mats.push(starMat);

  // 2. Terreno exterior del bioma (1 draw call) + franja de mar si el circuito tiene puerto deportivo
  const terGeo = new THREE.PlaneGeometry(820, 620);
  // D4: textura de césped/terreno (manchas, matas y tierra) que se repite cada 12 m; tiñe el color del bioma
  let texTerreno: THREE.CanvasTexture | null = null;
  if (typeof document !== "undefined") {
    const N = 256;
    const cvT = document.createElement("canvas");
    cvT.width = cvT.height = N;
    const gT = cvT.getContext("2d")!;
    gT.fillStyle = "#c8c8c8";
    gT.fillRect(0, 0, N, N);
    const rT = rngMulberry(semilla ^ 0x51f15e);
    for (let i = 0; i < 60; i++) {
      const x = rT() * N, y = rT() * N, r = 10 + rT() * 40;
      const claro = rT() < 0.5;
      for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) {
        const gr = gT.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        gr.addColorStop(0, claro ? "rgba(255,255,255,0.22)" : "rgba(0,0,0,0.2)");
        gr.addColorStop(1, "rgba(0,0,0,0)");
        gT.fillStyle = gr;
        gT.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
      }
    }
    for (let i = 0; i < 5000; i++) {
      const v = Math.floor(150 + rT() * 105);
      gT.fillStyle = `rgba(${v},${v},${v},0.5)`;
      gT.fillRect(Math.floor(rT() * N), Math.floor(rT() * N), 1, 2 + Math.floor(rT() * 2));
    }
    texTerreno = new THREE.CanvasTexture(cvT);
    texTerreno.wrapS = texTerreno.wrapT = THREE.RepeatWrapping;
    texTerreno.repeat.set(820 / 12, 620 / 12);
    texTerreno.colorSpace = THREE.SRGBColorSpace;
    texTerreno.anisotropy = 4;
  }
  const terMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(perfil.terrenoColor).multiplyScalar(1.22), map: texTerreno, roughness: 0.96, metalness: 0.02 });
  const terreno = new THREE.Mesh(terGeo, terMat);
  terreno.rotation.x = -Math.PI / 2;
  terreno.position.y = -0.18;
  terreno.receiveShadow = false;
  terreno.name = "paddock_terreno_bioma";
  grupo.add(terreno);
  geos.push(terGeo);
  mats.push(terMat);

  // M2: si el horizonte del circuito ya tiene su mar (fondo.ts), no se pone esta franja al norte.
  if (perfil.conMar && !FONDOS_PADDOCK[circuitoId]?.mar) {
    const marGeo = new THREE.PlaneGeometry(820, 260);
    const marMat = new THREE.MeshStandardMaterial({ color: perfil.marColor, roughness: 0.22, metalness: 0.35 });
    const mar = new THREE.Mesh(marGeo, marMat);
    mar.rotation.x = -Math.PI / 2;
    mar.position.set(0, -0.12, -210);
    grupo.add(mar);
    geos.push(marGeo);
    mats.push(marMat);
  }

  // 3. Vegetación perimetral por bioma (2-3 InstancedMesh, sin invadir el recinto)
  const MAX_ARBOLES = 90;
  // M2: en los circuitos con puerto no crecen árboles en el mar.
  const arbolesData = posicionesVegetacion(semilla, MAX_ARBOLES, perfil.especies).filter((a) => !enElMar(circuitoId, a.x, a.z));
  const vegGrupo = new THREE.Group();
  vegGrupo.name = "paddock_vegetacion";
  grupo.add(vegGrupo);

  const troncoGeo = new THREE.CylinderGeometry(0.18, 0.32, 3.2, 6);
  troncoGeo.translate(0, 1.6, 0);
  const troncoMat = new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.92 });
  const pineGeo = new THREE.ConeGeometry(2.1, 6.4, 7);
  pineGeo.translate(0, 5.2, 0);
  const leafGeo = new THREE.DodecahedronGeometry(2.3, 0);
  leafGeo.translate(0, 4.4, 0);
  const palmGeo = geometriaCopaPalmera();
  const copaMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 });
  geos.push(troncoGeo, pineGeo, leafGeo, palmGeo);
  mats.push(troncoMat, copaMat);

  const pineList = arbolesData.filter((a) => a.especie === "pine");
  const leafList = arbolesData.filter((a) => a.especie === "leaf");
  const palmList = arbolesData.filter((a) => a.especie === "palm");

  const instTronco = new THREE.InstancedMesh(troncoGeo, troncoMat, arbolesData.length);
  const instPine = pineList.length ? new THREE.InstancedMesh(pineGeo, copaMat, pineList.length) : null;
  const instLeaf = leafList.length ? new THREE.InstancedMesh(leafGeo, copaMat, leafList.length) : null;
  const instPalm = palmList.length ? new THREE.InstancedMesh(palmGeo, copaMat, palmList.length) : null;

  const dummy = new THREE.Object3D();
  const cA = new THREE.Color(perfil.arbolColorA);
  const cB = new THREE.Color(perfil.arbolColorB);
  const cTmp = new THREE.Color();

  arbolesData.forEach((a, i) => {
    dummy.position.set(a.x, -0.15, a.z);
    dummy.rotation.set(0, a.rot, 0);
    const sy = a.especie === "palm" ? a.escala * 1.45 : a.escala;
    dummy.scale.set(a.escala, sy, a.escala);
    dummy.updateMatrix();
    instTronco.setMatrixAt(i, dummy.matrix);
  });
  instTronco.instanceMatrix.needsUpdate = true;
  vegGrupo.add(instTronco);

  const poblarCopas = (inst: THREE.InstancedMesh | null, list: PosicionArbol[], palm = false) => {
    if (!inst) return;
    list.forEach((a, i) => {
      dummy.position.set(a.x, -0.15, a.z);
      dummy.rotation.set(0, a.rot, 0);
      // La copa de palmera va en la punta del tronco, que en las palmeras se estira ×1,45.
      if (palm) dummy.position.y += 3.2 * a.escala * 0.45;
      dummy.scale.set(a.escala, a.escala, a.escala);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      cTmp.copy(cA).lerp(cB, a.tono);
      inst.setColorAt(i, cTmp);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    vegGrupo.add(inst);
  };
  poblarCopas(instPine, pineList);
  poblarCopas(instLeaf, leafList);
  poblarCopas(instPalm, palmList, true);

  const aplicarLimiteArboles = (q: CalidadEntorno) => {
    const ratio = q === 0 ? 0.3 : q === 1 ? 0.65 : 1;
    instTronco.count = Math.max(1, Math.round(arbolesData.length * ratio));
    if (instPine) instPine.count = Math.round(pineList.length * ratio);
    if (instLeaf) instLeaf.count = Math.round(leafList.length * ratio);
    if (instPalm) instPalm.count = Math.round(palmList.length * ratio);
  };

  // 4. Torres de focos de estadio (noche / atardecer) -> 2 InstancedMesh + 0/2/4 PointLights según calidad
  const focosCoords: [number, number, number][] = [
    [-85, -58, 0],
    [0, -60, 0],
    [85, -58, 0],
    [-95, 56, Math.PI],
    [0, 58, Math.PI],
    [95, 56, Math.PI],
  ];
  const posteGeo = new THREE.CylinderGeometry(0.22, 0.38, 22, 6);
  posteGeo.translate(0, 11, 0);
  const posteMat = new THREE.MeshStandardMaterial({ color: 0x2a303a, roughness: 0.7, metalness: 0.45 });
  const focoCabGeo = new THREE.BoxGeometry(4.4, 1.4, 0.7);
  focoCabGeo.translate(0, 22.1, 0.35);
  const focoCabMat = new THREE.MeshStandardMaterial({
    color: 0xdce4ee,
    emissive: 0xfff3d1,
    emissiveIntensity: 0,
    roughness: 0.3,
  });
  const instPostes = new THREE.InstancedMesh(posteGeo, posteMat, focosCoords.length);
  const instCabs = new THREE.InstancedMesh(focoCabGeo, focoCabMat, focosCoords.length);
  focosCoords.forEach(([x, z, ry], i) => {
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    instPostes.setMatrixAt(i, dummy.matrix);
    instCabs.setMatrixAt(i, dummy.matrix);
  });
  instPostes.instanceMatrix.needsUpdate = true;
  instCabs.instanceMatrix.needsUpdate = true;
  const focosGrupo = new THREE.Group();
  focosGrupo.name = "paddock_focos";
  focosGrupo.add(instPostes, instCabs);
  grupo.add(focosGrupo);
  geos.push(posteGeo, focoCabGeo);
  mats.push(posteMat, focoCabMat);

  // Luces puntuales de estadio (solo activas de noche en q1/q2; en q0 = 0 para mantener 30+ fps)
  // V2: con la luz de entorno rebajada de noche, los focos son la luz principal del recinto (decaimiento suave)
  const focosLuces: THREE.PointLight[] = [
    new THREE.PointLight(0xfff1d4, 0, 150, 1.25),
    new THREE.PointLight(0xfff1d4, 0, 150, 1.25),
    new THREE.PointLight(0xeef4ff, 0, 140, 1.25),
    new THREE.PointLight(0xeef4ff, 0, 140, 1.25),
  ];
  const lucesPos: [number, number, number][] = [
    [-48, 22, -24],
    [48, 22, -24],
    [-42, 20, 18],
    [42, 20, 18],
  ];
  focosLuces.forEach((pt, i) => {
    pt.position.set(lucesPos[i][0], lucesPos[i][1], lucesPos[i][2]);
    grupo.add(pt);
  });

  // V2: charcos de luz bajo las farolas y halo en la lámpara
  const lucesNoche = montarLucesNoche();
  if (lucesNoche) grupo.add(lucesNoche.grupo);

  // 5. Monumentos del circuito de fondo (desde public/assets/landmarks + src/ui/landmarks.ts)
  const landmarksGrupo = new THREE.Group();
  landmarksGrupo.name = "paddock_landmarks";
  grupo.add(landmarksGrupo);
  const specs = LANDMARKS[circuitoId] ?? [];
  const lmSlots: { x: number; z: number; rotY: number; maxH: number }[] = [
    { x: -64, z: -102, rotY: 0.45, maxH: 56 },
    { x: -12, z: -124, rotY: 0.15, maxH: 52 },
  ];
  specs.slice(0, 2).forEach((spec, idx) => {
    const slot = lmSlots[idx];
    const esWing = spec.shape === "wing_pavilion";
    const hObj = esWing
      ? Math.max(15, Math.min(20, spec.height * 0.62))
      : Math.max(24, Math.min(slot.maxH, spec.height * 0.65));
    void cargarMonumento3D(circuitoId, spec, hObj).then((obj) => {
      if (!estaVivo()) {
        obj.traverse((o: any) => { if (o.isMesh) { o.geometry?.dispose(); o.material?.dispose?.(); } });
        return;
      }
      if (esWing) {
        // Pabellones alargados (The Wing, Voestalpine Wing): centrados, paralelos al fondo y asentados en el suelo
        obj.position.set(idx === 0 ? -40 : 12, -0.45, -126);
        obj.rotation.y = 0.06;
      } else {
        obj.position.set(slot.x, -0.15, slot.z);
        // (las piezas de Blender ya miran al frente: el giro de la ficha era para el .glb de IA)
        obj.rotation.y = slot.rotY + (obj.userData.kit ? 0 : spec.rot ?? 0);
      }
      landmarksGrupo.add(obj);
      aplicarBrilloLandmarks(luz.intensidadFocos);
    });
  });

  // 5b. M2 · Horizonte del circuito: ciudad, puerto con yates o casinos (0-4 draw calls, sin sombras).
  const planFondo = planificarFondo(circuitoId, semilla);
  const fondo = planFondo ? montarFondo(planFondo, semilla) : null;
  if (fondo) grupo.add(fondo.grupo);

  const aplicarBrilloLandmarks = (kFocos: number) => {
    landmarksGrupo.children.forEach((lm) => {
      const glowHex = lm.userData.glow as number;
      if (!glowHex) return;
      lm.traverse((o: any) => {
        if (!o.isMesh || !o.material?.emissive) return;
        if (kFocos > 0.08) {
          o.material.emissive.setHex(glowHex);
          o.material.emissiveIntensity = kFocos * 0.42;
        } else {
          o.material.emissive.setHex(0x000000);
          o.material.emissiveIntensity = 0;
        }
      });
    });
  };

  // 6. Charcos en el paddock (1 solo InstancedMesh con máscara radial suave) + lluvia cayendo (1 LineSegments)
  const MAX_CHARCOS = 28;
  const charcosData = posicionesCharcos(semilla, MAX_CHARCOS);
  const charcoGeo = new THREE.CircleGeometry(1, 18);
  charcoGeo.rotateX(-Math.PI / 2);
  let charcoAlphaTex: THREE.CanvasTexture | null = null;
  if (typeof document !== "undefined") {
    const cv = document.createElement("canvas");
    cv.width = 64;
    cv.height = 64;
    const ctx = cv.getContext("2d");
    if (ctx) {
      const g = ctx.createRadialGradient(32, 32, 6, 32, 32, 31);
      g.addColorStop(0.0, "rgba(255,255,255,1)");
      g.addColorStop(0.55, "rgba(255,255,255,0.82)");
      g.addColorStop(0.82, "rgba(255,255,255,0.28)");
      g.addColorStop(1.0, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
      charcoAlphaTex = new THREE.CanvasTexture(cv);
    }
  }
  const charcoMat = new THREE.MeshStandardMaterial({
    color: 0x263447,
    roughness: 0.14,
    metalness: 0.32,
    envMapIntensity: 0.95,
    alphaMap: charcoAlphaTex,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  const instCharcos = new THREE.InstancedMesh(charcoGeo, charcoMat, MAX_CHARCOS);
  instCharcos.name = "paddock_charcos";
  instCharcos.receiveShadow = true;
  charcosData.forEach((c, i) => {
    dummy.position.set(c.x, 0.028, c.z);
    dummy.rotation.set(0, c.rot, 0);
    dummy.scale.set(c.rx, 1, c.rz);
    dummy.updateMatrix();
    instCharcos.setMatrixAt(i, dummy.matrix);
  });
  instCharcos.instanceMatrix.needsUpdate = true;
  instCharcos.visible = false;
  grupo.add(instCharcos);
  geos.push(charcoGeo);
  mats.push(charcoMat);

  // Gotas de lluvia (1 LineSegments alrededor del objetivo de cámara)
  const MAX_GOTAS = 640;
  const gotasPos = new Float32Array(MAX_GOTAS * 6);
  const gotasVel = new Float32Array(MAX_GOTAS);
  const gotasRel = new Float32Array(MAX_GOTAS * 3);
  const rndGota = rngMulberry(semilla ^ 0x243f6a88);
  const RAIN_W = 84;
  const RAIN_H = 34;
  for (let i = 0; i < MAX_GOTAS; i++) {
    gotasRel[i * 3] = (rndGota() - 0.5) * RAIN_W;
    gotasRel[i * 3 + 1] = rndGota() * RAIN_H;
    gotasRel[i * 3 + 2] = (rndGota() - 0.5) * RAIN_W;
    gotasVel[i] = 20 + rndGota() * 10;
  }
  const gotasGeo = new THREE.BufferGeometry();
  gotasGeo.setAttribute("position", new THREE.BufferAttribute(gotasPos, 3));
  const gotasMat = new THREE.LineBasicMaterial({
    color: 0xc8ddf4,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });
  const lluviaMesh = new THREE.LineSegments(gotasGeo, gotasMat);
  lluviaMesh.name = "paddock_lluvia";
  lluviaMesh.frustumCulled = false;
  lluviaMesh.visible = false;
  grupo.add(lluviaMesh);
  geos.push(gotasGeo);
  mats.push(gotasMat);

  const gotasParaCalidad = (q: CalidadEntorno) => (q === 0 ? 150 : q === 1 ? 360 : MAX_GOTAS);

  const actualizarGeometriaLluvia = (dt: number, foco: { x: number; z: number }, estatico: boolean) => {
    const n = gotasParaCalidad(calidad);
    const attr = gotasGeo.attributes.position as THREE.BufferAttribute;
    const inclinX = Math.min(0.45, tiempo.vientoKmh / 65) * 0.9;
    const largo = 0.75 + tiempo.lluviaIntensidad * 0.85;
    for (let i = 0; i < n; i++) {
      if (!estatico) {
        gotasRel[i * 3 + 1] -= gotasVel[i] * dt;
        gotasRel[i * 3] += inclinX * gotasVel[i] * dt * 0.22;
        if (gotasRel[i * 3 + 1] < 0) {
          gotasRel[i * 3 + 1] += RAIN_H;
          gotasRel[i * 3] = ((gotasRel[i * 3] + RAIN_W * 1.5) % RAIN_W) - RAIN_W * 0.5;
        }
      }
      const x = foco.x + gotasRel[i * 3];
      const y = gotasRel[i * 3 + 1];
      const z = foco.z + gotasRel[i * 3 + 2];
      const idx = i * 6;
      gotasPos[idx] = x;
      gotasPos[idx + 1] = y;
      gotasPos[idx + 2] = z;
      gotasPos[idx + 3] = x + inclinX * largo;
      gotasPos[idx + 4] = y - largo;
      gotasPos[idx + 5] = z;
    }
    gotasGeo.setDrawRange(0, n * 2);
    attr.needsUpdate = true;
  };

  // Aplicar todo el estado visual (luz, cielo, focos, suelo mojado, charcos, lluvia)
  const aplicarTodo = (raizRecinto?: THREE.Object3D | null) => {
    luz = calcularLuzSolar(luz.horaMin, tiempo.nubosidad, perfil.conFocos);
    actualizarCielo(luz);
    nubes?.aplicar({
      nubosidad: tiempo.nubosidad,
      llueve: tiempo.llueve,
      esNoche: luz.esNoche,
      atardecer: luz.fase === "tarde",
      horizonte: luz.cieloHorizonte,
    });

    // Sol y hemisférica
    sol.color.setHex(luz.solColor);
    sol.intensity = luz.solIntensidad;
    sol.position.set(luz.solPos[0], luz.solPos[1], luz.solPos[2]);
    hemi.color.setHex(luz.hemiCielo);
    hemi.groundColor.setHex(luz.hemiSuelo);
    // M5: algo más de luz de cielo de día para levantar las zonas en sombra (de noche, la de siempre).
    hemi.intensity = luz.hemiIntensidad * (luz.esNoche ? 1 : 1.12);
    sol.shadow.intensity = luz.esNoche ? 0.62 : 0.74;
    renderer.toneMappingExposure = luz.exposicion;

    // Estrellas
    stars.visible = luz.esNoche && tiempo.nubosidad < 0.72;
    starMat.opacity = clamp01((0.75 - tiempo.nubosidad) * 1.1);

    // Focos del paddock (torres visibles si el circuito tiene focos o si es de noche/atardecer)
    focosGrupo.visible = perfil.conFocos || luz.intensidadFocos > 0.05;
    focoCabMat.emissiveIntensity = luz.intensidadFocos * 2.4;
    fondo?.aplicarNoche(luz.intensidadFocos);
    lucesNoche?.aplicar(luz.intensidadFocos, tiempo.humedadSuelo);
    const maxLuces = calidad === 0 ? 0 : calidad === 1 ? 2 : 4;
    focosLuces.forEach((pt, i) => {
      pt.intensity = i < maxLuces ? luz.intensidadFocos * 160 : 0;
    });

    // Suelo mojado (roughness >= 0.35, envMapIntensity <= 1.2 y color oscurecido para evitar brillos cegadores de noche)
    const hum = tiempo.humedadSuelo;
    sueloMat.roughness = Math.max(0.35, 0.92 - hum * 0.56);
    sueloMat.metalness = 0.04 + hum * 0.12;
    // De noche el cielo HDR reflejado en el asfalto lo aclara de más: el brillo lo ponen los focos, no el cielo
    sueloMat.envMapIntensity = Math.min(1.2, 0.95 + hum * 0.25) * (luz.esNoche ? 0.22 : 1);
    sueloMat.color.setHex(mixHex(0xffffff, 0x454c54, hum * 0.88));

    // Charcos
    instCharcos.visible = hum > 0.18;
    instCharcos.count = calidad === 0 ? Math.min(16, MAX_CHARCOS) : MAX_CHARCOS;
    charcoMat.opacity = clamp01(0.22 + hum * 0.34);
    charcoMat.color.setHex(luz.esNoche ? 0x1a2944 : mixHex(luz.cieloHorizonte, 0x1f2b3b, 0.65));

    // Lluvia cayendo
    lluviaMesh.visible = tiempo.llueve && tiempo.lluviaIntensidad > 0.08;
    const rm = reducedMotion();
    gotasMat.opacity = rm ? 0.18 : 0.26 + tiempo.lluviaIntensidad * 0.26;
    if (lluviaMesh.visible) {
      actualizarGeometriaLluvia(0, { x: 0, z: 0 }, true);
    }

    aplicarBrilloLandmarks(luz.intensidadFocos);
    if (raizRecinto) aplicarMaterialesNoche(raizRecinto, luz.intensidadFocos);
  };

  aplicarLimiteArboles(calidad);
  aplicarTodo(null);

  return {
    perfil,
    get luz() { return luz; },
    get tiempo() { return tiempo; },
    actualizar(dt, focoCam, now) {
      if (nubes && !reducedMotion()) nubes.actualizar(dt, tiempo.vientoKmh);
      // la rueda de la noria gira despacio (como en el circuito)
      if (!reducedMotion()) for (const lm of landmarksGrupo.children) if (lm.userData.rueda) lm.userData.rueda.rotation.z += Math.min(0.05, dt) * 0.06;
      if (lluviaMesh.visible) {
        const rm = reducedMotion();
        if (!rm) {
          actualizarGeometriaLluvia(dt, focoCam, false);
        }
      }
      // Sutil brillo de ondas sobre los charcos en q2 cuando llueve (desactivado con reducedMotion)
      if (instCharcos.visible && tiempo.llueve && calidad === 2 && !reducedMotion()) {
        charcoMat.roughness = 0.12 + 0.03 * Math.sin(now * 0.008);
      }
    },
    fijarCalidad(q) {
      calidad = q;
      aplicarLimiteArboles(q);
      aplicarTodo(null);
    },
    fijarEstado(horaMin, nuevoTiempo, raizRecinto) {
      luz = calcularLuzSolar(horaMin, nuevoTiempo.nubosidad, perfil.conFocos);
      tiempo = { ...nuevoTiempo };
      aplicarTodo(raizRecinto);
    },
    aplicarSobreRecinto(raizRecinto) {
      aplicarMaterialesNoche(raizRecinto, luz.intensidadFocos);
    },
    dispose() {
      charcoAlphaTex?.dispose();
      fondo?.dispose();
      lucesNoche?.dispose();
      texTerreno?.dispose();
      nubes?.dispose();
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      landmarksGrupo.traverse((o: any) => {
        if (o.isMesh) {
          o.geometry?.dispose();
          if (Array.isArray(o.material)) o.material.forEach((m: any) => m?.dispose?.());
          else o.material?.dispose?.();
        }
      });
      scene.remove(grupo);
    },
  };
}
